import { isSafeHttpUrl } from '../schema.js';

const WMO_TR = {
  0: 'Açık',
  1: 'Çoğunlukla açık',
  2: 'Parçalı bulutlu',
  3: 'Kapalı',
  45: 'Sisli',
  48: 'Kırağılı sis',
  51: 'Hafif çiseleme',
  53: 'Çiseleme',
  55: 'Yoğun çiseleme',
  61: 'Hafif yağmur',
  63: 'Yağmurlu',
  65: 'Şiddetli yağmur',
  71: 'Hafif kar',
  73: 'Kar yağışlı',
  75: 'Yoğun kar',
  80: 'Sağanak yağış',
  95: 'Gök gürültülü fırtına',
};

function renderNote(widget) {
  const el = document.createElement('div');
  const color = widget.props?.color || 'default';
  el.className = `widget-note note-${color}`;

  const p = document.createElement('p');
  p.className = 'note-text';
  p.textContent = widget.props?.content ?? '';

  el.append(p);
  return { element: el, cleanup: () => {} };
}

function renderTodo(widget, { onChange } = {}) {
  const el = document.createElement('div');
  el.className = 'widget-todo';

  const list = document.createElement('ul');
  list.className = 'todo-list';

  const items = Array.isArray(widget.props?.items) ? widget.props.items : [];
  items.forEach((item, index) => {
    const li = document.createElement('li');
    li.className = item.done ? 'todo-item done' : 'todo-item';

    const label = document.createElement('label');
    label.className = 'todo-label';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = Boolean(item.done);

    const text = document.createElement('span');
    text.className = 'todo-text';
    text.textContent = item.text;

    checkbox.addEventListener('change', () => {
      const nextItems = items.map((it, idx) => (idx === index ? { ...it, done: checkbox.checked } : it));
      li.className = checkbox.checked ? 'todo-item done' : 'todo-item';
      if (typeof onChange === 'function') {
        onChange({
          ...widget,
          props: { ...widget.props, items: nextItems },
        });
      }
    });

    label.append(checkbox, text);
    li.append(label);
    list.append(li);
  });

  el.append(list);
  return { element: el, cleanup: () => {} };
}

function renderCountdown(widget) {
  const el = document.createElement('div');
  el.className = 'widget-countdown';

  const mainText = document.createElement('div');
  mainText.className = 'countdown-main';

  const targetLabel = document.createElement('div');
  targetLabel.className = 'countdown-target';

  const targetMs = Date.parse(widget.props?.targetDate);
  const startMs = widget.props?.startDate
    ? Date.parse(widget.props.startDate)
    : widget.createdAt
      ? Date.parse(widget.createdAt)
      : Date.now();

  if (!Number.isNaN(targetMs)) {
    targetLabel.textContent = new Date(targetMs).toLocaleDateString('tr-TR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }

  let fillEl = null;
  let progressEl = null;
  if (widget.props?.showProgress) {
    progressEl = document.createElement('div');
    progressEl.className = 'countdown-progress';
    const track = document.createElement('div');
    track.className = 'progress-track';
    fillEl = document.createElement('div');
    fillEl.className = 'progress-fill';
    track.append(fillEl);
    progressEl.append(track);
  }

  function update() {
    if (Number.isNaN(targetMs)) {
      mainText.textContent = 'Geçersiz tarih';
      return;
    }
    const diff = targetMs - Date.now();
    if (diff <= 0) {
      mainText.textContent = 'Süre doldu!';
      if (fillEl) fillEl.style.width = '100%';
      return;
    }
    const totalMinutes = Math.floor(diff / 60000);
    const days = Math.floor(totalMinutes / (60 * 24));
    const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
    const minutes = totalMinutes % 60;
    mainText.textContent = `${days} gün ${hours} saat ${minutes} dk`;

    if (fillEl && !Number.isNaN(startMs) && targetMs > startMs) {
      const pct = Math.max(0, Math.min(100, ((Date.now() - startMs) / (targetMs - startMs)) * 100));
      fillEl.style.width = `${Math.round(pct)}%`;
    }
  }

  update();
  const timer = setInterval(update, 30000);

  el.append(mainText, targetLabel);
  if (progressEl) el.append(progressEl);

  return {
    element: el,
    cleanup: () => clearInterval(timer),
  };
}

function renderClock(widget) {
  const el = document.createElement('div');
  el.className = 'widget-clock';

  const timeEl = document.createElement('div');
  timeEl.className = 'clock-time';

  const dateEl = document.createElement('div');
  dateEl.className = 'clock-date';

  const labelEl = document.createElement('div');
  labelEl.className = 'clock-label';
  labelEl.textContent = widget.props?.label || widget.props?.timezone || '';

  const tz = widget.props?.timezone || 'Europe/Istanbul';
  const hour12 = widget.props?.format24h === false;

  function update() {
    const now = new Date();
    try {
      timeEl.textContent = new Intl.DateTimeFormat('tr-TR', {
        timeZone: tz,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12,
      }).format(now);
      dateEl.textContent = new Intl.DateTimeFormat('tr-TR', {
        timeZone: tz,
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      }).format(now);
    } catch {
      timeEl.textContent = '--:--';
    }
  }

  update();
  const timer = setInterval(update, 1000);

  el.append(timeEl, dateEl, labelEl);
  return {
    element: el,
    cleanup: () => clearInterval(timer),
  };
}

function renderLink(widget) {
  const el = document.createElement('div');
  el.className = 'widget-link';

  const ul = document.createElement('ul');
  ul.className = 'link-list';

  const links = Array.isArray(widget.props?.links) ? widget.props.links : [];
  links.forEach((link) => {
    if (!isSafeHttpUrl(link.url)) return;
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = link.url.trim();
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = link.label;
    li.append(a);
    ul.append(li);
  });

  el.append(ul);
  return { element: el, cleanup: () => {} };
}

function renderWeather(widget) {
  const el = document.createElement('div');
  el.className = 'widget-weather';

  const statusEl = document.createElement('div');
  statusEl.className = 'weather-status';
  statusEl.textContent = 'Hava durumu yükleniyor...';
  el.append(statusEl);

  const city = widget.props?.city || '';
  const unit = widget.props?.unit === 'fahrenheit' ? 'fahrenheit' : 'celsius';
  const unitSymbol = unit === 'fahrenheit' ? '°F' : '°C';
  const controller = new AbortController();

  (async () => {
    try {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=tr&format=json`;
      const geoRes = await fetch(geoUrl, { signal: controller.signal });
      if (!geoRes.ok) throw new Error('Geo error');
      const geoData = await geoRes.json();
      const place = geoData?.results?.[0];
      if (!place) throw new Error('City not found');

      const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code,wind_speed_10m&temperature_unit=${unit}`;
      const wxRes = await fetch(forecastUrl, { signal: controller.signal });
      if (!wxRes.ok) throw new Error('Forecast error');
      const wxData = await wxRes.json();
      const current = wxData?.current;
      if (!current) throw new Error('No current weather');

      el.innerHTML = '';

      const displayCity = place.name || city;
      const normalizedTitle = (widget.title || '').toLocaleLowerCase('tr-TR');
      const normalizedCity = displayCity.toLocaleLowerCase('tr-TR');
      const normalizedInputCity = city.toLocaleLowerCase('tr-TR');
      const titleHasCity =
        (normalizedCity && normalizedTitle.includes(normalizedCity)) ||
        (normalizedInputCity && normalizedTitle.includes(normalizedInputCity));

      if (!titleHasCity) {
        const cityEl = document.createElement('div');
        cityEl.className = 'weather-city';
        cityEl.textContent = displayCity;
        el.append(cityEl);
      }

      const tempEl = document.createElement('div');
      tempEl.className = 'weather-temp';
      tempEl.textContent = `${current.temperature_2m}${unitSymbol}`;

      const descEl = document.createElement('div');
      descEl.className = 'weather-desc';
      const desc = WMO_TR[current.weather_code] || 'Güncel durum';
      descEl.textContent = `${desc} · Rüzgar ${current.wind_speed_10m} km/s`;

      el.append(tempEl, descEl);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      el.innerHTML = '';
      const errEl = document.createElement('p');
      errEl.className = 'weather-error';
      errEl.textContent = 'Hava durumu bilgisi alınamadı. Şehir adını kontrol edip tekrar deneyin.';
      el.append(errEl);
    }
  })();

  return {
    element: el,
    cleanup: () => controller.abort(),
  };
}

/**
 * Kutu tipine göre hazır bileşeni DOM elemanı olarak çizer.
 * Tüm kullanıcı/LLM metinleri textContent ile basılır.
 * @param {object} widget
 * @param {{ onChange?: (updatedWidget: object) => void }} options
 * @returns {{ element: HTMLElement, cleanup: () => void }}
 */
export function renderWidgetContent(widget, options = {}) {
  switch (widget?.type) {
    case 'note':
      return renderNote(widget);
    case 'todo':
      return renderTodo(widget, options);
    case 'countdown':
      return renderCountdown(widget);
    case 'clock':
      return renderClock(widget);
    case 'link':
      return renderLink(widget);
    case 'weather':
      return renderWeather(widget);
    default: {
      const fallback = document.createElement('p');
      fallback.textContent = 'Desteklenmeyen kutu tipi.';
      return { element: fallback, cleanup: () => {} };
    }
  }
}
