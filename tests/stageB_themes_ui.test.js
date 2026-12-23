import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import handler from '../api/intent.js';
import { validateIntentResponse, THEME_IDS } from '../src/schema.js';
import { loginUser, loadTheme, saveTheme, saveWidgets } from '../src/storage.js';
import { mountApp } from '../src/app.js';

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

describe('Aşama B: Tasarım, Tema Kataloğu, İskelet Yükleme ve Erişilebilirlik (TDD)', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.body.innerHTML = '<div id="app"></div>';
    process.env = { ...origEnv, GEMINI_API_KEY: 'test-key-mock', GEMINI_MODEL: 'gemini-3.5-flash-lite' };
  });

  afterEach(() => {
    process.env = origEnv;
    vi.restoreAllMocks();
  });

  describe('Tema Kataloğu ve Şema Doğrulama', () => {
    it('6 sabit tema kimliğini dışa aktarır', () => {
      expect(THEME_IDS).toEqual(['gündüz', 'gece', 'pastel', 'okyanus', 'gün-batımı', 'odak']);
    });

    it('geçerli theme komutunu doğrular, katalog dışı temayı reddeder', () => {
      const ok = validateIntentResponse({
        supported: true,
        action: 'theme',
        theme: 'pastel',
      });
      expect(ok.valid).toBe(true);
      expect(ok.action).toBe('theme');
      expect(ok.theme).toBe('pastel');

      const bad = validateIntentResponse({
        supported: true,
        action: 'theme',
        theme: 'neon-matrix',
      });
      expect(bad.valid).toBe(false);
    });

    it('api/intent.js responseSchema içinde theme enumunu gönderir ve theme yanıtı döner', async () => {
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
                      action: 'theme',
                      theme: 'gece',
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
        body: { prompt: 'tuvali karanlık yap', today: '2026-12-23', widgets: [] },
      };
      const res = createMockRes();
      await handler(req, res);

      expect(res.statusCode).toBe(200);
      expect(res.body.action).toBe('theme');
      expect(res.body.theme).toBe('gece');

      const sentPayload = JSON.parse(fetchMock.mock.calls[0][1].body);
      expect(sentPayload.generationConfig.responseSchema.properties.theme.enum).toEqual(THEME_IDS);
    });
  });

  describe('Kullanıcı Bazlı Tema Kalıcılığı ve Seçici', () => {
    it('saveTheme ve loadTheme kullanıcıya göre kalıcıdır', () => {
      saveTheme('merve', 'okyanus');
      saveTheme('ali', 'gece');

      expect(loadTheme('merve')).toBe('okyanus');
      expect(loadTheme('ali')).toBe('gece');
      expect(loadTheme('yeni_kullanici')).toBe('gündüz');
    });

    it('köşedeki tema seçiciden tema değiştirilince data-theme güncellenir ve yeniden açılışta korunur', () => {
      loginUser('merve');
      const root = document.getElementById('app');
      mountApp(root);

      const select = root.querySelector('#theme-select');
      expect(select).not.toBeNull();
      expect(Array.from(select.options).map((o) => o.value)).toEqual(THEME_IDS);

      select.value = 'pastel';
      select.dispatchEvent(new Event('change', { bubbles: true }));

      expect(document.documentElement.getAttribute('data-theme')).toBe('pastel');
      expect(loadTheme('merve')).toBe('pastel');

      document.body.innerHTML = '<div id="app"></div>';
      document.documentElement.removeAttribute('data-theme');
      mountApp(document.getElementById('app'));
      expect(document.documentElement.getAttribute('data-theme')).toBe('pastel');
    });

    it('konuşarak tema komutunda önizler, Hayır ile eski temaya döner, Evet ile kalıcı uygular', async () => {
      loginUser('merve');
      saveTheme('merve', 'gündüz');

      vi.stubGlobal(
        'fetch',
        vi.fn()
          .mockResolvedValueOnce({
            ok: true,
            json: async () => ({ supported: true, action: 'theme', theme: 'gece', message: null }),
          })
          .mockResolvedValueOnce({
            ok: true,
            json: async () => ({ supported: true, action: 'theme', theme: 'odak', message: null }),
          })
      );

      const root = document.getElementById('app');
      mountApp(root);

      root.querySelector('#intent-input').value = 'tuvali karanlık yap';
      root.querySelector('#intent-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

      await vi.waitFor(() => {
        expect(root.querySelector('#preview-panel')).not.toBeNull();
      });
      expect(root.querySelector('#preview-panel').textContent).toContain('Bunu yapayım mı?');
      expect(document.documentElement.getAttribute('data-theme')).toBe('gece');

      root.querySelector('#preview-reject-btn').click();
      expect(document.documentElement.getAttribute('data-theme')).toBe('gündüz');
      expect(loadTheme('merve')).toBe('gündüz');

      root.querySelector('#intent-input').value = 'gözümü yormayan bir tema';
      root.querySelector('#intent-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

      await vi.waitFor(() => {
        expect(root.querySelector('#preview-accept-btn')).not.toBeNull();
      });
      root.querySelector('#preview-accept-btn').click();
      expect(document.documentElement.getAttribute('data-theme')).toBe('odak');
      expect(loadTheme('merve')).toBe('odak');
    });
  });

  describe('Görsel Kalite: İskelet Yükleyici, Kutu Simgesi, CSS Temaları, Reduced Motion ve Mobil', () => {
    it('istek sırasında Yapay zekâ kutunu hazırlıyor... iskelet göstergesini gösterir', async () => {
      loginUser('merve');
      let resolveFetch;
      vi.stubGlobal(
        'fetch',
        vi.fn(
          () =>
            new Promise((resolve) => {
              resolveFetch = resolve;
            })
        )
      );

      const root = document.getElementById('app');
      mountApp(root);

      root.querySelector('#intent-input').value = 'ders programı notu';
      root.querySelector('#intent-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

      await vi.waitFor(() => {
        const skel = root.querySelector('#loading-skeleton');
        expect(skel).not.toBeNull();
        expect(skel.hidden).toBe(false);
        expect(skel.textContent).toContain('Yapay zekâ kutunu hazırlıyor...');
      });

      resolveFetch({
        ok: true,
        json: async () => ({
          supported: true,
          action: 'create',
          widget: { type: 'note', title: 'Ders Programı', props: { content: 'Matematik', color: 'default' }, w: 3, h: 2 },
          message: null,
        }),
      });

      await vi.waitFor(() => {
        expect(root.querySelector('#preview-panel')).not.toBeNull();
      });
      expect(root.querySelector('#loading-skeleton').hidden).toBe(true);
    });

    it('kutu türüne göre simge ve data-widget-type vurgusu ekler', () => {
      loginUser('merve');
      saveWidgets('merve', [
        { id: 'w1', type: 'countdown', title: 'Final', props: { targetDate: '2026-12-30' }, x: 0, y: 0, w: 3, h: 2 },
      ]);

      const root = document.getElementById('app');
      mountApp(root);

      const card = root.querySelector('[gs-id="w1"] .widget-card');
      expect(card.getAttribute('data-widget-type')).toBe('countdown');
      const icon = card.querySelector('.widget-type-icon');
      expect(icon).not.toBeNull();
      expect(icon.textContent.trim().length).toBeGreaterThan(0);
    });

    it('style.css tüm temaları, prefers-reduced-motion ve mobil kurallarını içerir', () => {
      const css = readFileSync(resolve('src/style.css'), 'utf8');
      for (const themeId of THEME_IDS) {
        expect(css).toContain(`[data-theme="${themeId}"]`);
      }
      expect(css).toContain('prefers-reduced-motion: reduce');
      expect(css).toMatch(/@media\s*\(\s*max-width:\s*640px\s*\)/);
    });
  });
});
