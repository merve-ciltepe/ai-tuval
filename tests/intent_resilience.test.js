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

describe('api/intent.js Dayanıklılık ve Performans (TDD)', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...origEnv, GEMINI_API_KEY: 'test-key-mock', GEMINI_MODEL: 'gemini-3.5-flash-lite' };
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
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        text: async () => 'UNAVAILABLE',
      })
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

  it('iki deneme de 503 döndürürse en fazla 2 kez çağırır ve 502 Türkçe hata döner', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      text: async () => 'UNAVAILABLE',
    });
    vi.stubGlobal('fetch', fetchMock);

    const req = { method: 'POST', body: { prompt: 'Not ekle', today: '2026-12-18' } };
    const res = createMockRes();
    await handler(req, res);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(res.statusCode).toBe(502);
    expect(res.body.error).toContain('ulaşılamıyor');
  });
});
