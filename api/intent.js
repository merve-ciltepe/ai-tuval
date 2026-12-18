import {
  validateIntentResponse,
  UNSUPPORTED_MESSAGE,
  SCHEMA_ERROR_MESSAGE,
} from '../src/schema.js';

const TIMEOUT_MS = 8000;

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    supported: { type: 'BOOLEAN' },
    message: { type: 'STRING', nullable: true },
    widget: {
      type: 'OBJECT',
      nullable: true,
      properties: {
        type: {
          type: 'STRING',
          enum: ['note', 'todo', 'countdown', 'clock', 'link', 'weather'],
        },
        title: { type: 'STRING' },
        w: { type: 'INTEGER' },
        h: { type: 'INTEGER' },
        props: {
          type: 'OBJECT',
          properties: {
            content: { type: 'STRING', nullable: true },
            color: {
              type: 'STRING',
              enum: ['default', 'yellow', 'blue', 'green', 'pink'],
              nullable: true,
            },
            items: {
              type: 'ARRAY',
              nullable: true,
              items: {
                type: 'OBJECT',
                properties: {
                  text: { type: 'STRING' },
                  done: { type: 'BOOLEAN' },
                },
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
                properties: {
                  label: { type: 'STRING' },
                  url: { type: 'STRING' },
                },
                required: ['label', 'url'],
              },
            },
            city: { type: 'STRING', nullable: true },
            unit: {
              type: 'STRING',
              enum: ['celsius', 'fahrenheit'],
              nullable: true,
            },
          },
        },
      },
      required: ['type', 'title', 'props', 'w', 'h'],
    },
  },
  required: ['supported'],
};

function buildPromptText({ prompt, today, existingWidget }) {
  const parts = [
    'Sen "AI-Native Tuval" uygulaması için yalnızca JSON kutu tanımı üreten bir asistansın.',
    'Asla HTML veya JavaScript üretme. Kutu için id alanı üretme.',
    `Bugünün tarihi: ${today}. "3 gün sonra", "yarın" gibi göreli tarihleri bu tarihe göre ISO 8601 formatına çevir.`,
    'Desteklenen 6 bileşen tipi:',
    '1. note: props={ content, color?: "default"|"yellow"|"blue"|"green"|"pink" } (w:3, h:2)',
    '2. todo: props={ items: [{ text, done: false }] } (w:3, h:3)',
    '3. countdown: props={ targetDate (ISO), showProgress?: boolean, startDate?: string } (w:3, h:2)',
    '4. clock: props={ timezone (geçerli IANA, örn Europe/Istanbul), label?: string, format24h?: boolean } (w:2, h:2)',
    '5. link: props={ links: [{ label, url (http/https) }] } (w:3, h:2)',
    '6. weather: props={ city, unit?: "celsius"|"fahrenheit" } (w:3, h:2)',
    `Kullanıcı isteği bu 6 tipten hiçbirine uymuyorsa supported=false, widget=null ve message="${UNSUPPORTED_MESSAGE}" döndür.`,
  ];

  if (existingWidget) {
    parts.push(
      `DÜZENLEME MODU: Kullanıcının mevcut kutusu: ${JSON.stringify({
        type: existingWidget.type,
        title: existingWidget.title,
        props: existingWidget.props,
        w: existingWidget.w,
        h: existingWidget.h,
      })}. Kullanıcının yeni isteğine göre bu kutuyu güncelle (mevcut öğeleri koruyarak istenen değişikliği uygula).`
    );
  }

  parts.push(`Kullanıcı isteği: ${prompt}`);
  return parts.join('\n');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Yalnızca POST istekleri desteklenir.' });
  }

  const body = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body); } catch { return null; } })() : req.body;
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  const today = typeof body?.today === 'string' && body.today.trim()
    ? body.today.trim()
    : new Date().toISOString().slice(0, 10);
  const existingWidget = body?.existingWidget && typeof body.existingWidget === 'object' ? body.existingWidget : null;

  if (!prompt || prompt.length > 500) {
    return res.status(400).json({ error: 'Lütfen ne eklemek istediğinizi yazın.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Yapay zekâ servisi yapılandırılmamış (GEMINI_API_KEY eksik).' });
  }

  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const geminiRes = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: buildPromptText({ prompt, today, existingWidget }) }] }],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
        },
      }),
    });

    if (!geminiRes.ok) {
      return res.status(502).json({
        error: 'Yapay zekâ servisine şu anda ulaşılamıyor. Lütfen biraz sonra tekrar deneyin.',
      });
    }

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

    const validated = validateIntentResponse(parsed);
    if (!validated.valid) {
      return res.status(502).json({ error: validated.error });
    }

    return res.status(200).json({
      supported: validated.supported,
      widget: validated.widget,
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
  } finally {
    clearTimeout(timer);
  }
}
