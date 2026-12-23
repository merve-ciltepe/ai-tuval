import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import handler from '../api/intent.js';
import { validateIntentResponse, ACTIONS, MOVE_POSITIONS, RESIZE_DIRECTIONS } from '../src/schema.js';
import { mountApp } from '../src/app.js';
import { loginUser, loadWidgets, saveWidgets } from '../src/storage.js';

vi.mock('gridstack', () => {
  const mockGrid = {
    on: vi.fn(),
    removeAll: vi.fn(),
    makeWidget: vi.fn(),
    removeWidget: vi.fn(),
    update: vi.fn(),
    destroy: vi.fn(),
    getGridItems: vi.fn(() => []),
  };
  return {
    GridStack: {
      init: vi.fn(() => mockGrid),
    },
  };
});

function createMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    setHeader(k, v) {
      this.headers[k] = v;
    },
    json(data) {
      this.body = data;
      return this;
    },
  };
}

const SAMPLE_WIDGETS = [
  {
    id: 'w-weather-1',
    type: 'weather',
    title: 'İstanbul Hava Durumu',
    props: { city: 'İstanbul', unit: 'celsius' },
    x: 0,
    y: 0,
    w: 3,
    h: 2,
  },
  {
    id: 'w-countdown-1',
    type: 'countdown',
    title: 'Final Sınavı',
    props: { targetDate: '2026-12-28T09:00:00', showProgress: false },
    x: 3,
    y: 0,
    w: 3,
    h: 2,
  },
  {
    id: 'w-note-1',
    type: 'note',
    title: 'Ders Programı',
    props: { content: 'Pazartesi YZM301', color: 'yellow' },
    x: 6,
    y: 0,
    w: 3,
    h: 2,
  },
];

function stubIntentFetch(...responses) {
  let idx = 0;
  const mockFn = vi.fn(async (url) => {
    if (typeof url === 'string' && url.includes('/api/intent')) {
      const payload = responses[Math.min(idx, responses.length - 1)];
      idx += 1;
      return { ok: true, json: async () => payload };
    }
    if (typeof url === 'string' && url.includes('geocoding-api')) {
      return { ok: true, json: async () => ({ results: [{ name: 'İstanbul', latitude: 41.01, longitude: 28.97 }] }) };
    }
    return { ok: true, json: async () => ({ current: { temperature_2m: 14, weather_code: 1, wind_speed_10m: 8 } }) };
  });
  vi.stubGlobal('fetch', mockFn);
  return mockFn;
}

describe('Aşama A: Konuşarak Düzenleme (TDD)', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '<div id="app"></div>';
    process.env = { ...origEnv, GEMINI_API_KEY: 'test-key-mock', GEMINI_MODEL: 'gemini-3.5-flash-lite' };
  });

  afterEach(() => {
    process.env = origEnv;
    vi.restoreAllMocks();
  });

  describe('Şema Doğrulama (src/schema.js)', () => {
    it('desteklenen action, position ve resize enum sabitlerini dışa aktarır', () => {
      expect(ACTIONS).toEqual(['create', 'edit', 'move', 'resize', 'delete', 'theme', 'unsupported']);
      expect(MOVE_POSITIONS).toEqual(['sol-üst', 'sağ-üst', 'sol-alt', 'sağ-alt', 'orta', 'en-üst', 'en-alt']);
      expect(RESIZE_DIRECTIONS).toEqual(['büyüt', 'küçült', 'genişlet', 'daralt']);
    });

    it('geçerli move, resize ve delete komutlarını doğrular', () => {
      const allowed = ['w-weather-1', 'w-countdown-1'];

      const moveRes = validateIntentResponse(
        { supported: true, action: 'move', targetId: 'w-weather-1', position: 'sağ-üst', ambiguous: false },
        { allowedWidgetIds: allowed }
      );
      expect(moveRes.valid).toBe(true);
      expect(moveRes.action).toBe('move');
      expect(moveRes.targetId).toBe('w-weather-1');
      expect(moveRes.position).toBe('sağ-üst');

      const resizeRes = validateIntentResponse(
        { supported: true, action: 'resize', targetId: 'w-countdown-1', resizeDirection: 'büyüt', ambiguous: false },
        { allowedWidgetIds: allowed }
      );
      expect(resizeRes.valid).toBe(true);
      expect(resizeRes.action).toBe('resize');
      expect(resizeRes.resizeDirection).toBe('büyüt');

      const deleteRes = validateIntentResponse(
        { supported: true, action: 'delete', targetId: 'w-weather-1', ambiguous: false },
        { allowedWidgetIds: allowed }
      );
      expect(deleteRes.valid).toBe(true);
      expect(deleteRes.action).toBe('delete');
      expect(deleteRes.targetId).toBe('w-weather-1');
    });

    it('uydurma targetId değerini reddeder ve Türkçe hata döner', () => {
      const res = validateIntentResponse(
        { supported: true, action: 'delete', targetId: 'uydurma-id-999', ambiguous: false },
        { allowedWidgetIds: ['w-weather-1'] }
      );
      expect(res.valid).toBe(false);
      expect(res.error).toMatch(/kutu|hedef|bulunamadı|formata/i);
    });

    it('belirsiz hedef yanıtını (ambiguous: true) doğrular', () => {
      const res = validateIntentResponse(
        {
          supported: true,
          action: 'delete',
          targetId: null,
          ambiguous: true,
          candidateIds: ['w-weather-1', 'w-countdown-1'],
        },
        { allowedWidgetIds: ['w-weather-1', 'w-countdown-1'] }
      );
      expect(res.valid).toBe(true);
      expect(res.ambiguous).toBe(true);
      expect(res.candidateIds).toEqual(['w-weather-1', 'w-countdown-1']);
    });
  });

  describe('Sunucu: api/intent.js (Mock LLM)', () => {
    it('mevcut kutuların id listesini responseSchema targetId enumuna ekler ve move yanıtı döner', async () => {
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
                      action: 'move',
                      targetId: 'w-weather-1',
                      position: 'sağ-üst',
                      ambiguous: false,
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

      const req = {
        method: 'POST',
        body: {
          prompt: 'hava durumunu sağ üste taşı',
          today: '2026-12-23',
          widgets: SAMPLE_WIDGETS.map(({ id, type, title, x, y, w, h }) => ({ id, type, title, x, y, w, h })),
        },
      };
      const res = createMockRes();
      await handler(req, res);

      expect(res.statusCode).toBe(200);
      expect(res.body.action).toBe('move');
      expect(res.body.targetId).toBe('w-weather-1');
      expect(res.body.position).toBe('sağ-üst');

      const sentPayload = JSON.parse(fetchMock.mock.calls[0][1].body);
      expect(sentPayload.generationConfig.responseSchema.properties.targetId.enum).toEqual([
        'w-weather-1',
        'w-countdown-1',
        'w-note-1',
      ]);
    });

    it('LLM mevcut olmayan bir targetId uydurursa sunucu 502 ile reddeder', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        supported: true,
                        action: 'delete',
                        targetId: 'non-existent-id',
                        ambiguous: false,
                      }),
                    },
                  ],
                },
              },
            ],
          }),
        })
      );

      const req = {
        method: 'POST',
        body: {
          prompt: 'notu sil',
          today: '2026-12-23',
          widgets: [{ id: 'w-note-1', type: 'note', title: 'Ders Programı', x: 0, y: 0, w: 3, h: 2 }],
        },
      };
      const res = createMockRes();
      await handler(req, res);

      expect(res.statusCode).toBe(502);
      expect(typeof res.body.error).toBe('string');
      expect(res.body.error.length).toBeGreaterThan(0);
    });
  });

  describe('İstemci: Komut Önizleme, Vurgulama, Onay, Taşıma, Boyutlandırma, Silme ve Belirsiz Hedef', () => {
    it('move komutunda hedef kutuyu vurgular, Bunu yapayım mı? sorar ve Evet ile x/y konumunu kalıcı günceller', async () => {
      loginUser('merve');
      saveWidgets('merve', SAMPLE_WIDGETS);

      const fetchMock = stubIntentFetch({
        supported: true,
        action: 'move',
        targetId: 'w-weather-1',
        position: 'sağ-üst',
        ambiguous: false,
        message: null,
      });

      const root = document.getElementById('app');
      mountApp(root);

      root.querySelector('#intent-input').value = 'hava durumunu sağ üste taşı';
      root.querySelector('#intent-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

      await vi.waitFor(() => {
        expect(root.querySelector('#preview-panel')).not.toBeNull();
      });

      const intentCall = fetchMock.mock.calls.find(([url]) => typeof url === 'string' && url.includes('/api/intent'));
      const sentBody = JSON.parse(intentCall[1].body);
      expect(sentBody.widgets).toHaveLength(3);
      expect(sentBody.widgets[0]).toMatchObject({ id: 'w-weather-1', type: 'weather', title: 'İstanbul Hava Durumu' });

      expect(root.querySelector('#preview-panel').textContent).toContain('Bunu yapayım mı?');
      const targetEl = root.querySelector('[gs-id="w-weather-1"]');
      expect(targetEl.classList.contains('widget-highlight')).toBe(true);

      root.querySelector('#preview-accept-btn').click();

      const updated = loadWidgets('merve').find((w) => w.id === 'w-weather-1');
      expect(updated.x).toBe(9);
      expect(updated.y).toBe(0);
      expect(root.querySelector('#preview-panel')).toBeNull();
    });

    it('resize komutunda boyut 1 adım değişir ve sınırlar içinde kalır', async () => {
      loginUser('merve');
      saveWidgets('merve', SAMPLE_WIDGETS);

      stubIntentFetch({
        supported: true,
        action: 'resize',
        targetId: 'w-countdown-1',
        resizeDirection: 'büyüt',
        ambiguous: false,
        message: null,
      });

      const root = document.getElementById('app');
      mountApp(root);

      root.querySelector('#intent-input').value = 'geri sayımı büyüt';
      root.querySelector('#intent-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

      await vi.waitFor(() => {
        expect(root.querySelector('#preview-accept-btn')).not.toBeNull();
      });
      root.querySelector('#preview-accept-btn').click();

      const updated = loadWidgets('merve').find((w) => w.id === 'w-countdown-1');
      expect(updated.w).toBe(4);
      expect(updated.h).toBe(3);
    });

    it('delete komutunda Hayır silmez, Evet kalıcı olarak siler', async () => {
      loginUser('merve');
      saveWidgets('merve', SAMPLE_WIDGETS);

      stubIntentFetch(
        {
          supported: true,
          action: 'delete',
          targetId: 'w-note-1',
          ambiguous: false,
          message: null,
        },
        {
          supported: true,
          action: 'delete',
          targetId: 'w-note-1',
          ambiguous: false,
          message: null,
        }
      );

      const root = document.getElementById('app');
      mountApp(root);

      root.querySelector('#intent-input').value = 'notu sil';
      root.querySelector('#intent-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

      await vi.waitFor(() => {
        expect(root.querySelector('#preview-panel')).not.toBeNull();
      });
      expect(root.querySelector('#preview-panel').textContent).toContain('Bunu yapayım mı?');

      root.querySelector('#preview-reject-btn').click();
      expect(loadWidgets('merve')).toHaveLength(3);

      root.querySelector('#intent-input').value = 'notu sil';
      root.querySelector('#intent-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await vi.waitFor(() => {
        expect(root.querySelector('#preview-accept-btn')).not.toBeNull();
      });
      root.querySelector('#preview-accept-btn').click();
      expect(loadWidgets('merve').find((w) => w.id === 'w-note-1')).toBeUndefined();
      expect(loadWidgets('merve')).toHaveLength(2);
    });

    it('belirsiz hedefte Hangi kutuyu kastettin? sorar ve kutu adlarını düğme olarak gösterir', async () => {
      loginUser('merve');
      saveWidgets('merve', SAMPLE_WIDGETS);

      stubIntentFetch({
        supported: true,
        action: 'delete',
        targetId: null,
        ambiguous: true,
        candidateIds: ['w-weather-1', 'w-countdown-1', 'w-note-1'],
        message: null,
      });

      const root = document.getElementById('app');
      mountApp(root);

      root.querySelector('#intent-input').value = 'kutuyu sil';
      root.querySelector('#intent-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

      await vi.waitFor(() => {
        expect(root.querySelector('#disambiguation-panel')).not.toBeNull();
      });

      const panel = root.querySelector('#disambiguation-panel');
      expect(panel.textContent).toContain('Hangi kutuyu kastettin?');
      const buttons = Array.from(panel.querySelectorAll('.disambiguation-btn'));
      expect(buttons.map((b) => b.textContent)).toEqual([
        'İstanbul Hava Durumu',
        'Final Sınavı',
        'Ders Programı',
      ]);

      buttons[2].click();
      expect(root.querySelector('#preview-panel')).not.toBeNull();
      expect(root.querySelector('#preview-panel').textContent).toContain('Bunu yapayım mı?');
      expect(root.querySelector('[gs-id="w-note-1"]').classList.contains('widget-highlight')).toBe(true);

      root.querySelector('#preview-accept-btn').click();
      expect(loadWidgets('merve').find((w) => w.id === 'w-note-1')).toBeUndefined();
    });
  });
});
