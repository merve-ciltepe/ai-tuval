const SESSION_KEY = 'tuval:session';

/**
 * Kullanıcı adını normalize eder ve boşsa hata fırlatır.
 * @param {string} username
 * @returns {string}
 */
function normalizeUsername(username) {
  const trimmed = typeof username === 'string' ? username.trim() : '';
  if (!trimmed) {
    throw new Error('Kullanıcı adı boş olamaz.');
  }
  return trimmed;
}

/**
 * Kullanıcıya özel localStorage tuval anahtarını döndürür.
 * @param {string} username
 * @returns {string}
 */
export function getCanvasKey(username) {
  return `tuval:${normalizeUsername(username)}`;
}

/**
 * Aktif oturumdaki kullanıcı adını döndürür; oturum yoksa null döner.
 * @returns {string | null}
 */
export function getSessionUser() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const trimmed = raw.trim();
    return trimmed || null;
  } catch {
    return null;
  }
}

/**
 * Kullanıcı adıyla yerel oturum açar.
 * @param {string} username
 * @returns {string}
 */
export function loginUser(username) {
  const clean = normalizeUsername(username);
  localStorage.setItem(SESSION_KEY, clean);
  return clean;
}

/**
 * Aktif oturumu kapatır; kullanıcının kayıtlı tuvaline dokunmaz.
 */
export function logoutUser() {
  localStorage.removeItem(SESSION_KEY);
}

/**
 * Kullanıcının kayıtlı kutularını localStorage'dan yükler.
 * Bozuk veri veya eksik kayıt durumunda çökmeden boş dizi döner.
 * @param {string} username
 * @returns {Array<object>}
 */
export function loadWidgets(username) {
  try {
    const raw = localStorage.getItem(getCanvasKey(username));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Kullanıcının kutularını localStorage'a kaydeder.
 * @param {string} username
 * @param {Array<object>} widgets
 */
export function saveWidgets(username, widgets) {
  const safeList = Array.isArray(widgets) ? widgets : [];
  localStorage.setItem(getCanvasKey(username), JSON.stringify(safeList));
}

/**
 * GridStack konum/boyut değişikliklerini kayıtlı kutulara uygular ve kaydeder.
 * @param {string} username
 * @param {Array<{ id: string, x: number, y: number, w: number, h: number }>} layoutItems
 * @returns {Array<object>}
 */
export function updateWidgetLayout(username, layoutItems) {
  const widgets = loadWidgets(username);
  const byId = new Map(layoutItems.map((item) => [item.id, item]));

  const updated = widgets.map((w) => {
    const next = byId.get(w.id);
    if (!next) return w;
    return {
      ...w,
      x: Number.isFinite(next.x) ? next.x : w.x,
      y: Number.isFinite(next.y) ? next.y : w.y,
      w: Number.isFinite(next.w) ? next.w : w.w,
      h: Number.isFinite(next.h) ? next.h : w.h,
    };
  });

  saveWidgets(username, updated);
  return updated;
}
