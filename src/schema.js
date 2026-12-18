export const WIDGET_TYPES = ['note', 'todo', 'countdown', 'clock', 'link', 'weather'];

export const UNSUPPORTED_MESSAGE =
  'Bunu henüz yapamıyorum, şunları yapabilirim: not, yapılacaklar listesi, geri sayım, saat, bağlantı listesi ve hava durumu.';

export const SCHEMA_ERROR_MESSAGE =
  'Üretilen kutu tanımı beklenen formata uymuyor. İsteğinizi biraz daha açık yazarak tekrar deneyin.';

const DEFAULT_SIZES = {
  note: { w: 3, h: 2 },
  todo: { w: 3, h: 3 },
  countdown: { w: 3, h: 2 },
  clock: { w: 2, h: 2 },
  link: { w: 3, h: 2 },
  weather: { w: 3, h: 2 },
};

const NOTE_COLORS = new Set(['default', 'yellow', 'blue', 'green', 'pink']);
const WEATHER_UNITS = new Set(['celsius', 'fahrenheit']);

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function isNonEmptyString(val, maxLen) {
  return typeof val === 'string' && val.trim().length > 0 && val.trim().length <= maxLen;
}

export function isSafeHttpUrl(raw) {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidTimezone(tz) {
  if (typeof tz !== 'string' || !tz.trim()) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
}

function validateProps(type, props) {
  if (!isPlainObject(props)) return null;

  switch (type) {
    case 'note': {
      if (!isNonEmptyString(props.content, 2000)) return null;
      const color = props.color === undefined ? 'default' : props.color;
      if (!NOTE_COLORS.has(color)) return null;
      return { content: props.content.trim(), color };
    }

    case 'todo': {
      if (!Array.isArray(props.items) || props.items.length < 1 || props.items.length > 30) {
        return null;
      }
      const items = [];
      for (const item of props.items) {
        if (!isPlainObject(item) || !isNonEmptyString(item.text, 200) || typeof item.done !== 'boolean') {
          return null;
        }
        items.push({ text: item.text.trim(), done: item.done });
      }
      return { items };
    }

    case 'countdown': {
      if (!isNonEmptyString(props.targetDate, 64) || Number.isNaN(Date.parse(props.targetDate))) {
        return null;
      }
      const showProgress = props.showProgress === undefined ? false : props.showProgress;
      if (typeof showProgress !== 'boolean') return null;

      const out = {
        targetDate: props.targetDate.trim(),
        showProgress,
      };
      if (props.startDate !== undefined && props.startDate !== null && props.startDate !== '') {
        if (typeof props.startDate !== 'string' || Number.isNaN(Date.parse(props.startDate))) {
          return null;
        }
        out.startDate = props.startDate.trim();
      }
      return out;
    }

    case 'clock': {
      if (!isValidTimezone(props.timezone)) return null;
      const format24h = props.format24h === undefined ? true : props.format24h;
      if (typeof format24h !== 'boolean') return null;
      if (props.label !== undefined && props.label !== null && (typeof props.label !== 'string' || props.label.trim().length > 60)) {
        return null;
      }
      const out = {
        timezone: props.timezone.trim(),
        format24h,
      };
      if (typeof props.label === 'string' && props.label.trim()) {
        out.label = props.label.trim();
      }
      return out;
    }

    case 'link': {
      if (!Array.isArray(props.links) || props.links.length < 1 || props.links.length > 20) {
        return null;
      }
      const links = [];
      for (const link of props.links) {
        if (!isPlainObject(link) || !isNonEmptyString(link.label, 80) || !isSafeHttpUrl(link.url)) {
          return null;
        }
        links.push({ label: link.label.trim(), url: link.url.trim() });
      }
      return { links };
    }

    case 'weather': {
      if (!isNonEmptyString(props.city, 100)) return null;
      const unit = props.unit === undefined ? 'celsius' : props.unit;
      if (!WEATHER_UNITS.has(unit)) return null;
      return { city: props.city.trim(), unit };
    }

    default:
      return null;
  }
}

/**
 * LLM'den gelen ham kutu tanımını doğrular; id alanını yok sayar.
 * @param {unknown} raw
 * @returns {{ valid: true, widget: object } | { valid: false, error: string }}
 */
export function validateWidgetDefinition(raw) {
  if (!isPlainObject(raw)) {
    return { valid: false, error: SCHEMA_ERROR_MESSAGE };
  }
  if (!WIDGET_TYPES.includes(raw.type)) {
    return { valid: false, error: SCHEMA_ERROR_MESSAGE };
  }
  if (!isNonEmptyString(raw.title, 80)) {
    return { valid: false, error: SCHEMA_ERROR_MESSAGE };
  }

  const defaults = DEFAULT_SIZES[raw.type];
  const w = raw.w === undefined ? defaults.w : raw.w;
  const h = raw.h === undefined ? defaults.h : raw.h;

  if (!Number.isInteger(w) || w < 1 || w > 12 || !Number.isInteger(h) || h < 1 || h > 8) {
    return { valid: false, error: SCHEMA_ERROR_MESSAGE };
  }

  const cleanProps = validateProps(raw.type, raw.props);
  if (!cleanProps) {
    return { valid: false, error: SCHEMA_ERROR_MESSAGE };
  }

  return {
    valid: true,
    widget: {
      type: raw.type,
      title: raw.title.trim(),
      props: cleanProps,
      w,
      h,
    },
  };
}

/**
 * /api/intent yanıtını doğrular.
 * @param {unknown} raw
 * @returns {{ valid: true, supported: boolean, widget: object | null, message: string | null } | { valid: false, error: string }}
 */
export function validateIntentResponse(raw) {
  if (!isPlainObject(raw) || typeof raw.supported !== 'boolean') {
    return { valid: false, error: SCHEMA_ERROR_MESSAGE };
  }

  if (!raw.supported) {
    const message = isNonEmptyString(raw.message, 400) ? raw.message.trim() : UNSUPPORTED_MESSAGE;
    return {
      valid: true,
      supported: false,
      widget: null,
      message,
    };
  }

  const check = validateWidgetDefinition(raw.widget);
  if (!check.valid) {
    return { valid: false, error: SCHEMA_ERROR_MESSAGE };
  }

  return {
    valid: true,
    supported: true,
    widget: check.widget,
    message: null,
  };
}

/**
 * Doğrulanmış kutu tanımından istemci tarafı kutu nesnesi oluşturur.
 * Kutu id'sini yalnızca istemci üretir (crypto.randomUUID).
 * @param {object} validatedWidget
 * @param {object | null} existingWidget
 * @returns {object}
 */
export function createClientWidget(validatedWidget, existingWidget = null) {
  const id =
    existingWidget && typeof existingWidget.id === 'string' && existingWidget.id
      ? existingWidget.id
      : crypto.randomUUID();

  return {
    id,
    type: validatedWidget.type,
    title: validatedWidget.title,
    props: validatedWidget.props,
    x: existingWidget && Number.isFinite(existingWidget.x) ? existingWidget.x : 0,
    y: existingWidget && Number.isFinite(existingWidget.y) ? existingWidget.y : 0,
    w: validatedWidget.w,
    h: validatedWidget.h,
    createdAt: existingWidget?.createdAt || new Date().toISOString(),
  };
}
