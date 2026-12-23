import {
  validateIntentResponse,
  ACTIONS,
  MOVE_POSITIONS,
  RESIZE_DIRECTIONS,
  THEME_IDS,
  UNSUPPORTED_MESSAGE,
  SCHEMA_ERROR_MESSAGE,
} from '../src/schema.js';

const TIMEOUT_MS = 8000;
const MIN_RETRY_BUDGET_MS = 1500;
const RETRY_DELAY_MS = 250;
const RETRYABLE_STATUSES = new Set([429, 502, 503]);
const BUSY_STATUSES = new Set([429, 503]);
const BUSY_ERROR_MESSAGE = 'Yapay zekâ servisi şu an yoğun. Birkaç saniye sonra tekrar dener misin?';

function buildResponseSchema(allowedWidgetIds) {
  const targetIdSchema =
    allowedWidgetIds.length > 0
      ? { type: 'STRING', nullable: true, enum: allowedWidgetIds }
      : { type: 'STRING', nullable: true };

  const candidateItemSchema =
    allowedWidgetIds.length > 0
      ? { type: 'STRING', enum: allowedWidgetIds }
      : { type: 'STRING' };

  return {
    type: 'OBJECT',
    properties: {
      supported: { type: 'BOOLEAN' },
      action: { type: 'STRING', enum: ACTIONS },
      targetId: targetIdSchema,
      ambiguous: { type: 'BOOLEAN', nullable: true },
      candidateIds: { type: 'ARRAY', nullable: true, items: candidateItemSchema },
      position: { type: 'STRING', nullable: true, enum: MOVE_POSITIONS },
      resizeDirection: { type: 'STRING', nullable: true, enum: RESIZE_DIRECTIONS },
      theme: { type: 'STRING', nullable: true, enum: THEME_IDS },
      message: { type: 'STRING', nullable: true },
      widget: {
        type: 'OBJECT',
        nullable: true,
        properties: {
          type: { type: 'STRING', enum: ['note', 'todo', 'countdown', 'clock', 'link', 'weather'] },
          title: { type: 'STRING' },
          w: { type: 'INTEGER' },
          h: { type: 'INTEGER' },
          props: {
            type: 'OBJECT',
            properties: {
              content: { type: 'STRING', nullable: true },
              color: { type: 'STRING', nullable: true },
              items: {
                type: 'ARRAY',
                nullable: true,
                items: {
                  type: 'OBJECT',
                  properties: { text: { type: 'STRING' }, done: { type: 'BOOLEAN' } },
                  required: ['text', 'done'],
                },
              },
              targetDate: { type: 'STRING', nullable: true },
              showProgress: { type: 'BOOLEAN', nullable: true },
              startDate: { type: 'STRING', nullable: true },
              timezone: { type: 'STRING', nullable: true },
              label: { type: 'STRING', nullable: true },
              format24h: { type: 'BOOLEAN', nullable: true },
              links: {
                type: 'ARRAY',
                nullable: true,
                items: {
                  type: 'OBJECT',
                  properties: { label: { type: 'STRING' }, url: { type: 'STRING' } },
                  required: ['label', 'url'],
                },
              },
              city: { type: 'STRING', nullable: true },
              unit: { type: 'STRING', nullable: true },
            },
          },
        },
        required: ['type', 'title', 'props', 'w', 'h'],
      },
    },
    required: ['supported', 'action'],
  };
}

function sanitizeWidgetsList(rawWidgets) {
  if (!Array.isArray(rawWidgets)) return [];
  return rawWidgets
    .filter((w) => w && typeof w === 'object' && typeof w.id === 'string' && w.id.trim())
    .slice(0, 50)
    .map((w) => ({
      id: w.id.trim(),
      type: typeof w.type === 'string' ? w.type : '',
      title: typeof w.title === 'string' ? w.title : '',
      x: Number.isFinite(w.x) ? w.x : 0,
      y: Number.isFinite(w.y) ? w.y : 0,
      w: Number.isFinite(w.w) ? w.w : 3,
      h: Number.isFinite(w.h) ? w.h : 2,
    }));
}

function buildPromptText({ prompt, today, existingWidget, widgets }) {
  const lines = [
    'Yalnızca JSON yanıt üret (HTML/JS/yeni id yok).',
    `Bugün: ${today}. Göreli tarihleri ISO 8601'e çevir.`,
    'Eylemler (action):',
    '- create: Yeni kutu oluştur (supported=true, widget dolu).',
    '- edit: Mevcut kutuyu güncelle (supported=true, targetId + widget dolu).',
    `- move: Mevcut kutuyu taşı (supported=true, targetId, position: ${MOVE_POSITIONS.join('|')}).`,
    `- resize: Mevcut kutuyu boyutlandır (supported=true, targetId, resizeDirection: ${RESIZE_DIRECTIONS.join('|')}).`,
    '- delete: Mevcut kutuyu sil (supported=true, targetId).',
    '- theme: Tema değiştir (supported=true, theme: gündüz | gece (karanlık) | pastel | okyanus | gün-batımı | odak (sade, düşük kontrast, göz yormayan)).',
    `- unsupported: Desteklenmeyen istek (supported=false, widget=null, message="${UNSUPPORTED_MESSAGE}").`,
    'Yeni kutu tipleri:',
    '- note: { content, color?: default|yellow|blue|green|pink } (3x2)',
    '- todo: { items: [{ text, done: false }] } (3x3)',
    '- countdown: { targetDate, showProgress?: bool, startDate? } (3x2)',
    '- clock: { timezone (IANA), label?, format24h?: bool } (2x2)',
    '- link: { links: [{ label, url (http/https) }] } (3x2)',
    '- weather: { city, unit?: celsius|fahrenheit } (3x2)',
    'Hedef kuralı: targetId SADECE mevcut kutuların id değerlerinden seçilebilir. Asla id uydurma.',
    'Birden fazla kutu uyuyorsa veya hedef belirsizse (örn. "kutuyu sil" ama birden fazla kutu varsa) ambiguous=true, targetId=null, candidateIds=[uygun id ler] döndür.',
    'İstenen kutu tuvalde yoksa targetId=null, ambiguous=false, message="Belirtilen kutu tuvalde bulunamadı." döndür.',
  ];

  if (widgets && widgets.length > 0) {
    lines.push(`Mevcut kutular: ${JSON.stringify(widgets)}`);
  } else {
    lines.push('Mevcut kutular: [] (tuval şu an boş).');
  }

  if (existingWidget) {
    lines.push(
      `DÜZENLEME: Seçili kutu ${JSON.stringify({
        id: existingWidget.id,
        type: existingWidget.type,
        title: existingWidget.title,
        props: existingWidget.props,
        w: existingWidget.w,
        h: existingWidget.h,
      })}. action="edit" ile isteğe göre güncelle.`
    );
  }

  lines.push(`İstek: ${prompt}`);
  return lines.join('\n');
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function callGeminiWithBudget(endpoint, payload, deadline) {
  const remaining = deadline - Date.now();
  if (remaining <= 0) {
    const timeoutErr = new Error('Timeout');
    timeoutErr.name = 'AbortError';
    throw timeoutErr;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), remaining);

  try {
    return await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify(payload),
    });
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Yalnızca POST istekleri desteklenir.' });
  }

  const body =
    typeof req.body === 'string'
      ? (() => {
          try {
            return JSON.parse(req.body);
          } catch {
            return null;
          }
        })()
      : req.body;

  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  const today =
    typeof body?.today === 'string' && body.today.trim()
      ? body.today.trim()
      : new Date().toISOString().slice(0, 10);
  const existingWidget =
    body?.existingWidget && typeof body.existingWidget === 'object' ? body.existingWidget : null;
  const hasWidgetsArray = Array.isArray(body?.widgets);
  const widgets = sanitizeWidgetsList(body?.widgets);
  const allowedWidgetIds = widgets.map((w) => w.id);

  if (!prompt || prompt.length > 500) {
    return res.status(400).json({ error: 'Lütfen ne eklemek istediğinizi yazın.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Yapay zekâ servisi yapılandırılmamış (GEMINI_API_KEY eksik).' });
  }

  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const fallbackModel = (process.env.GEMINI_FALLBACK_MODEL || '').trim();
  const makeEndpoint = (m) =>
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const payload = {
    contents: [{ role: 'user', parts: [{ text: buildPromptText({ prompt, today, existingWidget, widgets }) }] }],
    generationConfig: {
      temperature: 0,
      responseMimeType: 'application/json',
      responseSchema: buildResponseSchema(allowedWidgetIds),
      thinkingConfig: { thinkingLevel: 'MINIMAL' },
    },
  };

  const deadline = Date.now() + TIMEOUT_MS;

  try {
    let usedModel = model;
    let geminiRes = await callGeminiWithBudget(makeEndpoint(model), payload, deadline);

    if (!geminiRes.ok && RETRYABLE_STATUSES.has(geminiRes.status)) {
      if (deadline - Date.now() >= MIN_RETRY_BUDGET_MS) {
        await sleep(RETRY_DELAY_MS);
        geminiRes = await callGeminiWithBudget(makeEndpoint(model), payload, deadline);
      }
    }

    if (!geminiRes.ok && BUSY_STATUSES.has(geminiRes.status) && fallbackModel && fallbackModel !== model) {
      if (deadline - Date.now() >= MIN_RETRY_BUDGET_MS) {
        usedModel = fallbackModel;
        geminiRes = await callGeminiWithBudget(makeEndpoint(fallbackModel), payload, deadline);
      }
    }

    if (!geminiRes.ok) {
      if (BUSY_STATUSES.has(geminiRes.status)) {
        return res.status(503).json({ error: BUSY_ERROR_MESSAGE });
      }
      return res.status(502).json({
        error: 'Yapay zekâ servisine şu anda ulaşılamıyor. Lütfen biraz sonra tekrar deneyin.',
      });
    }

    console.info(`[intent] model=${usedModel} status=200`);

    const data = await geminiRes.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return res.status(502).json({ error: SCHEMA_ERROR_MESSAGE });
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return res.status(502).json({ error: SCHEMA_ERROR_MESSAGE });
    }

    const validated = validateIntentResponse(
      parsed,
      hasWidgetsArray ? { allowedWidgetIds } : {}
    );
    if (!validated.valid) {
      return res.status(502).json({ error: validated.error });
    }

    return res.status(200).json({
      supported: validated.supported,
      action: validated.action,
      widget: validated.widget,
      targetId: validated.targetId,
      ambiguous: validated.ambiguous,
      candidateIds: validated.candidateIds,
      position: validated.position,
      resizeDirection: validated.resizeDirection,
      theme: validated.theme,
      message: validated.message,
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      return res.status(504).json({
        error: 'İstek zaman aşımına uğradı (8 sn). Lütfen tekrar deneyin.',
      });
    }
    return res.status(502).json({
      error: 'Yapay zekâ servisine şu anda ulaşılamıyor. Lütfen biraz sonra tekrar deneyin.',
    });
  }
}
