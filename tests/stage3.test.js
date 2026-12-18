import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import handler from '../api/intent.js';
import { mountApp } from '../src/app.js';
import { loginUser, loadWidgets, saveWidgets } from '../src/storage.js';

vi.mock('gridstack', () => {
  const mockGrid = {
    on: vi.fn(),
    removeAll: vi.fn(),
    makeWidget: vi.fn(),
    removeWidget: vi.fn(),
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
  const res = {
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
  return res;
}

describe('Aşama 3: api/intent.js, Önizleme, Onay, Düzenleme, Silme ve Hata Yönetimi', () => {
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

  describe('Sunucu: api/intent.js (Mock LLM)', () => {
    it('boş istekte 400 ve Türkçe hata mesajı döner', async () => {
      const req = { method: 'POST', body: { prompt: '   ', today: '2026-12-18' } };
      const res = createMockRes();
      await handler(req, res);

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toContain('Lütfen ne eklemek istediğinizi yazın');
    });

    it('geçerli Gemini JSON yanıtını doğrular ve kutu tanımı döner', async () => {
      const llmJson = {
        supported: true,
        widget: {
          id: 'llm-ignored-id',
          type: 'countdown',
          title: 'Final Sınavı',
          props: { targetDate: '2026-12-21T09:00:00', showProgress: false },
          w: 3,
          h: 2,
        },
        message: null,
      };

      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: JSON.stringify(llmJson) }] } }],
          }),
        })
      );

      const req = {
        method: 'POST',
        body: { prompt: '3 gün sonraki final sınavıma geri sayım koy', today: '2026-12-18', existingWidget: null },
      };
      const res = createMockRes();
      await handler(req, res);

      expect(res.statusCode).toBe(200);
      expect(res.body.supported).toBe(true);
      expect(res.body.widget.type).toBe('countdown');
      expect(res.body.widget.id).toBeUndefined();
    });

    it('LLM şemaya uymayan çıktı döndürürse sunucu reddeder (502)', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [{ text: JSON.stringify({ supported: true, widget: { type: 'chart', title: 'X', props: {} } }) }],
                },
              },
            ],
          }),
        })
      );

      const req = { method: 'POST', body: { prompt: 'Bana grafik çiz', today: '2026-12-18' } };
      const res = createMockRes();
      await handler(req, res);

      expect(res.statusCode).toBe(502);
      expect(res.body.error).toContain('beklenen formata uymuyor');
    });

    it('Gemini API zaman aşımında 504 ve Türkçe mesaj döner', async () => {
      const abortErr = new Error('The operation was aborted');
      abortErr.name = 'AbortError';
      vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(abortErr));

      const req = { method: 'POST', body: { prompt: 'Not ekle', today: '2026-12-18' } };
      const res = createMockRes();
      await handler(req, res);

      expect(res.statusCode).toBe(504);
      expect(res.body.error).toContain('zaman aşımına');
    });

    it('Gemini API hata verirse 502 ve güvenli Türkçe mesaj döner', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValueOnce({
          ok: false,
          status: 500,
          text: async () => 'Internal Error',
        })
      );

      const req = { method: 'POST', body: { prompt: 'Not ekle', today: '2026-12-18' } };
      const res = createMockRes();
      await handler(req, res);

      expect(res.statusCode).toBe(502);
      expect(res.body.error).toContain('ulaşılamıyor');
    });
  });

  describe('İstemci: Önizleme, Saklayayım mı?, Düzenle ve Sil', () => {
    it('niyetten önizleme üretir, Evet ile sabitler, Hayır ile iptal eder', async () => {
      loginUser('merve');
      vi.stubGlobal(
        'fetch',
        vi.fn()
          .mockResolvedValueOnce({
            ok: true,
            json: async () => ({
              supported: true,
              widget: { type: 'note', title: 'Alışveriş', props: { content: 'Süt ve ekmek', color: 'yellow' }, w: 3, h: 2 },
              message: null,
            }),
          })
          .mockResolvedValueOnce({
            ok: true,
            json: async () => ({
              supported: true,
              widget: { type: 'note', title: 'İptal Notu', props: { content: 'Kaybolacak', color: 'default' }, w: 3, h: 2 },
              message: null,
            }),
          })
      );

      const root = document.getElementById('app');
      mountApp(root);

      const input = root.querySelector('#intent-input');
      const form = root.querySelector('#intent-form');
      input.value = 'Alışveriş notu ekle';
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

      await vi.waitFor(() => {
        expect(root.querySelector('#preview-panel')).not.toBeNull();
      });
      expect(root.querySelector('#preview-panel').textContent).toContain('Saklayayım mı?');

      root.querySelector('#preview-accept-btn').click();
      expect(loadWidgets('merve')).toHaveLength(1);
      expect(root.querySelector('#preview-panel')).toBeNull();

      root.querySelector('#intent-input').value = 'Başka bir not';
      root.querySelector('#intent-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await vi.waitFor(() => {
        expect(root.querySelector('#preview-panel')).not.toBeNull();
      });
      root.querySelector('#preview-reject-btn').click();
      expect(loadWidgets('merve')).toHaveLength(1);
      expect(root.querySelector('#preview-panel')).toBeNull();
    });

    it('düzenleme isteğinde mevcut kutu id sini korur ve silme butonu kutuyu kaldırır', async () => {
      loginUser('merve');
      saveWidgets('merve', [
        {
          id: 'fixed-id-123',
          type: 'countdown',
          title: 'Final',
          props: { targetDate: '2026-12-24', showProgress: false },
          x: 2,
          y: 1,
          w: 3,
          h: 2,
        },
      ]);

      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            supported: true,
            widget: {
              type: 'countdown',
              title: 'Final',
              props: { targetDate: '2026-12-24', showProgress: true },
              w: 3,
              h: 2,
            },
            message: null,
          }),
        })
      );

      const root = document.getElementById('app');
      mountApp(root);

      const editBtn = root.querySelector('[data-action="edit"]');
      editBtn.click();

      const input = root.querySelector('#intent-input');
      input.value = 'geri sayıma ilerleme çubuğu ekle';
      root.querySelector('#intent-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

      await vi.waitFor(() => {
        expect(root.querySelector('#preview-accept-btn')).not.toBeNull();
      });
      root.querySelector('#preview-accept-btn').click();

      const updated = loadWidgets('merve');
      expect(updated).toHaveLength(1);
      expect(updated[0].id).toBe('fixed-id-123');
      expect(updated[0].x).toBe(2);
      expect(updated[0].y).toBe(1);
      expect(updated[0].props.showProgress).toBe(true);

      const deleteBtn = root.querySelector('[data-action="delete"]');
      deleteBtn.click();
      expect(loadWidgets('merve')).toHaveLength(0);
    });
  });
});
