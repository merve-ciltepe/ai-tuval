import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  WIDGET_TYPES,
  validateWidgetDefinition,
  validateIntentResponse,
  createClientWidget,
} from '../src/schema.js';
import { renderWidgetContent } from '../src/widgets/index.js';

describe('Aşama 2: Şema Doğrulama ve 6 Bileşen', () => {
  describe('Şema Doğrulama (src/schema.js)', () => {
    it('6 desteklenen bileşen tipini tanır', () => {
      expect(WIDGET_TYPES).toEqual(['note', 'todo', 'countdown', 'clock', 'link', 'weather']);
    });

    it('geçerli bir countdown tanımını doğrular ve LLM id alanını yok sayar', () => {
      const res = validateWidgetDefinition({
        id: 'llm-tarafindan-uydurulan-id',
        type: 'countdown',
        title: 'Final Sınavı',
        props: { targetDate: '2026-12-24T09:00:00', showProgress: true },
        w: 3,
        h: 2,
      });

      expect(res.valid).toBe(true);
      expect(res.widget.id).toBeUndefined();
      expect(res.widget.type).toBe('countdown');
      expect(res.widget.props.showProgress).toBe(true);

      const clientWidget = createClientWidget(res.widget);
      expect(clientWidget.id).toMatch(/^[0-9a-f-]{36}$/i);
      expect(clientWidget.id).not.toBe('llm-tarafindan-uydurulan-id');
    });

    it('bilinmeyen type, geçersiz saat dilimi ve javascript: URL şemasını reddeder', () => {
      expect(validateWidgetDefinition({ type: 'chart', title: 'X', props: {}, w: 2, h: 2 }).valid).toBe(false);

      expect(
        validateWidgetDefinition({
          type: 'clock',
          title: 'Saat',
          props: { timezone: 'Mars/Olympus' },
          w: 2,
          h: 2,
        }).valid
      ).toBe(false);

      expect(
        validateWidgetDefinition({
          type: 'link',
          title: 'Linkler',
          props: { links: [{ label: 'Kötü', url: 'javascript:alert(1)' }] },
          w: 3,
          h: 2,
        }).valid
      ).toBe(false);
    });

    it('desteklenmeyen niyet yanıtını doğru işler', () => {
      const res = validateIntentResponse({
        supported: false,
        widget: null,
        message: 'Bunu henüz yapamıyorum, şunları yapabilirim: not, yapılacaklar listesi, geri sayım, saat, bağlantı listesi ve hava durumu.',
      });
      expect(res.valid).toBe(true);
      expect(res.supported).toBe(false);
    });
  });

  describe('Bileşen Render ve XSS Koruması (textContent)', () => {
    beforeEach(() => {
      vi.restoreAllMocks();
    });

    it('note bileşenini metni HTML olarak yorumlamadan (XSS olmadan) çizer', () => {
      const payload = '<img src=x onerror=alert(1)>';
      const { element } = renderWidgetContent({
        id: '1',
        type: 'note',
        title: 'Notum',
        props: { content: payload, color: 'yellow' },
      });

      expect(element.querySelector('img')).toBeNull();
      expect(element.textContent).toContain(payload);
      expect(element.classList.contains('note-yellow')).toBe(true);
    });

    it('todo bileşeninde görevler işaretlenebilir ve onChange tetiklenir', () => {
      const onChange = vi.fn();
      const widget = {
        id: '2',
        type: 'todo',
        title: 'Bugün',
        props: {
          items: [
            { text: 'Raporu yaz', done: false },
            { text: 'Sunum hazırla', done: true },
          ],
        },
      };

      const { element } = renderWidgetContent(widget, { onChange });
      const checkboxes = element.querySelectorAll('input[type="checkbox"]');
      expect(checkboxes).toHaveLength(2);
      expect(checkboxes[0].checked).toBe(false);
      expect(checkboxes[1].checked).toBe(true);

      checkboxes[0].checked = true;
      checkboxes[0].dispatchEvent(new Event('change', { bubbles: true }));

      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange.mock.calls[0][0].props.items[0].done).toBe(true);
    });

    it('countdown bileşeni kalan süreyi ve isteğe bağlı ilerleme çubuğunu gösterir', () => {
      const future = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
      const past = new Date(Date.now() - 10 * 60 * 1000).toISOString();

      const { element: el1, cleanup: c1 } = renderWidgetContent({
        id: '3',
        type: 'countdown',
        title: 'Final',
        props: { targetDate: future, showProgress: true, startDate: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString() },
      });
      expect(el1.querySelector('.countdown-progress')).not.toBeNull();
      expect(el1.textContent).toMatch(/gün|saat|dk/i);
      c1();

      const { element: el2, cleanup: c2 } = renderWidgetContent({
        id: '4',
        type: 'countdown',
        title: 'Geçmiş',
        props: { targetDate: past, showProgress: false },
      });
      expect(el2.textContent).toContain('Süre doldu');
      c2();
    });

    it('clock bileşeni saat dilimine göre zamanı gösterir', () => {
      const { element, cleanup } = renderWidgetContent({
        id: '5',
        type: 'clock',
        title: 'İstanbul',
        props: { timezone: 'Europe/Istanbul', label: 'İstanbul', format24h: true },
      });

      expect(element.textContent).toContain('İstanbul');
      expect(element.querySelector('.clock-time').textContent).toMatch(/\d{2}:\d{2}/);
      cleanup();
    });

    it('link bileşeni yalnızca güvenli http/https bağlantıları çizer', () => {
      const { element } = renderWidgetContent({
        id: '6',
        type: 'link',
        title: 'Kaynaklar',
        props: {
          links: [
            { label: 'Vite', url: 'https://vite.dev' },
            { label: 'Kötü', url: 'javascript:alert(1)' },
          ],
        },
      });

      const anchors = element.querySelectorAll('a');
      expect(anchors).toHaveLength(1);
      expect(anchors[0].getAttribute('href')).toBe('https://vite.dev');
      expect(anchors[0].textContent).toBe('Vite');
    });

    it('weather bileşeni Open-Meteo verisini gösterir ve hata durumunda çökmez', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ results: [{ name: 'İstanbul', latitude: 41.01, longitude: 28.97 }] }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ current: { temperature_2m: 14.5, weather_code: 2, wind_speed_10m: 12 } }),
        });

      vi.stubGlobal('fetch', fetchMock);

      const { element } = renderWidgetContent({
        id: '7',
        type: 'weather',
        title: 'Hava Durumu',
        props: { city: 'İstanbul', unit: 'celsius' },
      });

      await vi.waitFor(() => {
        expect(element.textContent).toContain('14.5');
        expect(element.textContent).toContain('İstanbul');
      });

      vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('Network error')));
      const { element: errEl } = renderWidgetContent({
        id: '8',
        type: 'weather',
        title: 'Hava Durumu',
        props: { city: 'Bilinmeyen', unit: 'celsius' },
      });

      await vi.waitFor(() => {
        expect(errEl.textContent).toContain('Hava durumu bilgisi alınamadı');
      });
    });
  });
});
