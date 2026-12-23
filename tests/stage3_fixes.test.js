import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { mountApp } from '../src/app.js';
import { loginUser } from '../src/storage.js';
import { renderWidgetContent } from '../src/widgets/index.js';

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

describe('Aşama 3 Düzeltmeleri (TDD)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '<div id="app"></div>';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('1. Düzenleme/önizleme yokken #edit-banner gizlidir ve CSS [hidden] kuralı display:flex i ezer', () => {
    loginUser('merve');
    const root = document.getElementById('app');
    mountApp(root);

    const editBanner = root.querySelector('#edit-banner');
    expect(editBanner).not.toBeNull();
    expect(editBanner.hidden).toBe(true);

    const css = readFileSync(resolve('src/style.css'), 'utf8');
    expect(css).toMatch(/\[hidden\]\s*\{[^}]*display:\s*none\s*!important/);
  });

  it('2. Hava durumu kutusunda başlık şehir adını içeriyorsa alt şehir satırı gösterilmez', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ results: [{ name: 'İstanbul', latitude: 41.01, longitude: 28.97 }] }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ current: { temperature_2m: 15, weather_code: 1, wind_speed_10m: 10 } }),
        })
    );

    const { element } = renderWidgetContent({
      id: 'w-istanbul',
      type: 'weather',
      title: 'İstanbul Hava Durumu',
      props: { city: 'İstanbul', unit: 'celsius' },
    });

    await vi.waitFor(() => {
      expect(element.querySelector('.weather-temp')).not.toBeNull();
    });

    expect(element.querySelector('.weather-city')).toBeNull();
  });

  it('3. Boş tuvalde 4 öğrenci öneri butonu vardır ve tıklanınca isteği gönderir', async () => {
    loginUser('merve');
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        supported: true,
        widget: {
          type: 'countdown',
          title: 'Final Sınavı',
          props: { targetDate: '2026-12-24', showProgress: false },
          w: 3,
          h: 2,
        },
        message: null,
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const root = document.getElementById('app');
    mountApp(root);

    const chips = Array.from(root.querySelectorAll('.empty-suggestion-btn'));
    expect(chips.map((b) => b.textContent)).toEqual([
      'Final sınavıma geri sayım',
      'Bugünkü ödevlerim',
      'Ders programım notu',
      'İstanbul hava durumu',
    ]);

    chips[0].click();

    expect(root.querySelector('#intent-input').value).toBe('Final sınavıma geri sayım');
    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});
