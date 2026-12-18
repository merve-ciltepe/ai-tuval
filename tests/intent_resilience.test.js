import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import handler from '../api/intent.js';

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
  };
}

describe('api/intent.js Dayanıklılık, Retry ve Yedek Model (TDD)', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    process.env = {
      ...origEnv,
      GEMINI_API_KEY: 'test-key-mock',
      GEMINI_MODEL: 'gemini-3.5-flash-lite',
    };
  });

  afterEach(() => {
    process.env = origEnv;
    vi.restoreAllMocks();
  });

  it('thinkingConfig.thinkingLevel = MINIMAL ayarını gönderir', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    supported: true,
                    widget: { type: 'note', title: 'Not', props: { content: 'Merhaba', color: 'default' }, w: 3, h: 2 },
                    message: null,
                  }),
                },
              ],
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const req = { method: 'POST', body: { prompt: 'Not ekle: Merhaba', today: '2026-12-18' } };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(sentBody.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'MINIMAL' });
  });

  it('Gemini 503 döndürdüğünde süre bütçesi içinde 1 kez yeniden dener ve 200 ile kurtarır', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503, text: async () => 'UNAVAILABLE' })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      supported: true,
                      widget: { type: 'clock', title: 'Tokyo Saati', props: { timezone: 'Asia/Tokyo', format24h: true }, w: 2, h: 2 },
                      message: null,
                    }),
                  },
                ],
              },
            },
          ],
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const req = { method: 'POST', body: { prompt: 'Tokyo saati', today: '2026-12-18' } };
    const res = createMockRes();
    await handler(req, res);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(res.statusCode).toBe(200);
    expect(res.body.widget.type).toBe('clock');
  });

  it('retry sonrası hâlâ 503 gelirse GEMINI_FALLBACK_MODEL e geçer, model adını yanıta yazmaz ama loglar', async () => {
    process.env.GEMINI_FALLBACK_MODEL = 'gemini-3.1-flash-lite';
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503, text: async () => 'UNAVAILABLE' })
      .mockResolvedValueOnce({ ok: false, status: 503, text: async () => 'UNAVAILABLE' })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      supported: true,
                      widget: { type: 'note', title: 'Yedek Not', props: { content: 'Çalıştı', color: 'default' }, w: 3, h: 2 },
                      message: null,
                    }),
                  },
                ],
              },
            },
          ],
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const req = { method: 'POST', body: { prompt: 'Not ekle', today: '2026-12-18' } };
    const res = createMockRes();
    await handler(req, res);

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2][0]).toContain('gemini-3.1-flash-lite');
    expect(res.statusCode).toBe(200);
    expect(res.body.model).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain('gemini-3.1-flash-lite');
    expect(infoSpy).toHaveBeenCalled();
  });

  it('tüm denemeler 503/429 ile biterse yoğunluk mesajını döner', async () => {
    process.env.GEMINI_FALLBACK_MODEL = 'gemini-3.1-flash-lite';
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      text: async () => 'RESOURCE_EXHAUSTED',
    });
    vi.stubGlobal('fetch', fetchMock);

    const req = { method: 'POST', body: { prompt: 'Not ekle', today: '2026-12-18' } };
    const res = createMockRes();
    await handler(req, res);

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(res.statusCode).toBe(503);
    expect(res.body.error).toBe('Yapay zekâ servisi şu an yoğun. Birkaç saniye sonra tekrar dener misin?');
  });
});
