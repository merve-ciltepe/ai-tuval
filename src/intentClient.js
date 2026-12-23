import { validateIntentResponse } from './schema.js';

const CLIENT_TIMEOUT_MS = 8500;

/**
 * Yerel tarihi YYYY-MM-DD biçiminde döndürür.
 * @returns {string}
 */
export function getLocalTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * /api/intent endpoint'ine istek gönderir ve yanıtı istemci tarafında da doğrular.
 * @param {{ prompt: string, existingWidget?: object | null }} params
 * @returns {Promise<{ supported: boolean, widget: object | null, message: string | null }>}
 */
export async function requestIntent({ prompt, existingWidget = null, widgets = [] }) {
  const cleanPrompt = typeof prompt === 'string' ? prompt.trim() : '';
  if (!cleanPrompt) {
    throw new Error('Lütfen ne eklemek istediğinizi yazın.');
  }

  const sanitizedWidgets = Array.isArray(widgets)
    ? widgets.map((w) => ({
        id: w.id,
        type: w.type,
        title: w.title,
        x: w.x ?? 0,
        y: w.y ?? 0,
        w: w.w ?? 3,
        h: w.h ?? 2,
      }))
    : [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

  try {
    const res = await fetch('/api/intent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        prompt: cleanPrompt,
        today: getLocalTodayISO(),
        existingWidget,
        widgets: sanitizedWidgets,
      }),
    });

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(
        data?.error || 'Yapay zekâ servisine şu anda ulaşılamıyor. Lütfen biraz sonra tekrar deneyin.'
      );
    }

    const validated = validateIntentResponse(data, {
      allowedWidgetIds: sanitizedWidgets.map((w) => w.id),
    });
    if (!validated.valid) {
      throw new Error(validated.error);
    }

    return {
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
    };
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('İstek zaman aşımına uğradı (8 sn). Lütfen tekrar deneyin.');
    }
    if (err instanceof Error) {
      throw err;
    }
    throw new Error('Yapay zekâ servisine şu anda ulaşılamıyor. Lütfen biraz sonra tekrar deneyin.');
  } finally {
    clearTimeout(timer);
  }
}
