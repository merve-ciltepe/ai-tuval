import { GridStack } from 'gridstack';
import {
  getSessionUser,
  loginUser,
  logoutUser,
  loadWidgets,
  saveWidgets,
  updateWidgetLayout,
  loadTheme,
  saveTheme,
} from './storage.js';
import { createClientWidget, THEMES, THEME_IDS } from './schema.js';
import { renderWidgetContent } from './widgets/index.js';
import { requestIntent } from './intentClient.js';

const APP_TITLE = 'AI-Native Tuval · Öğrenci Komuta Merkezi';
const STUDENT_SUGGESTIONS = [
  'Final sınavıma geri sayım',
  'Bugünkü ödevlerim',
  'Ders programım notu',
  'İstanbul hava durumu',
];
const WIDGET_TYPE_ICONS = {
  note: '📝',
  todo: '✅',
  countdown: '⏳',
  clock: '🕒',
  link: '🔗',
  weather: '🌤️',
};

function applyThemeToDocument(themeId) {
  const safeTheme = THEME_IDS.includes(themeId) ? themeId : 'gündüz';
  document.documentElement.setAttribute('data-theme', safeTheme);
  return safeTheme;
}

/**
 * Hedef konum adına göre 12 sütunlu ızgara üzerinde (x, y) hesaplar.
 * @param {object} widget
 * @param {string} position
 * @param {Array<object>} allWidgets
 * @returns {{ x: number, y: number }}
 */
export function computeMovedPosition(widget, position, allWidgets = []) {
  const w = Number.isInteger(widget?.w) ? widget.w : 3;
  const h = Number.isInteger(widget?.h) ? widget.h : 2;
  const others = allWidgets.filter((item) => item.id !== widget.id);
  const maxOtherBottom = others.length > 0
    ? Math.max(...others.map((o) => (o.y ?? 0) + (o.h ?? 2)))
    : 3;
  const maxAllBottom = allWidgets.length > 0
    ? Math.max(4, ...allWidgets.map((o) => (o.y ?? 0) + (o.h ?? 2)))
    : 4;

  switch (position) {
    case 'sol-üst':
      return { x: 0, y: 0 };
    case 'sağ-üst':
      return { x: Math.max(0, 12 - w), y: 0 };
    case 'en-üst':
      return { x: widget.x ?? 0, y: 0 };
    case 'sol-alt':
      return { x: 0, y: Math.max(1, maxOtherBottom) };
    case 'sağ-alt':
      return { x: Math.max(0, 12 - w), y: Math.max(1, maxOtherBottom) };
    case 'en-alt':
      return { x: widget.x ?? 0, y: Math.max(1, maxOtherBottom) };
    case 'orta':
      return {
        x: Math.max(0, Math.floor((12 - w) / 2)),
        y: Math.max(0, Math.floor((maxAllBottom - h) / 2)),
      };
    default:
      return { x: widget.x ?? 0, y: widget.y ?? 0 };
  }
}

/**
 * Boyutlandırma yönüne göre (w, h, x) değerini 1 adım değiştirir.
 * @param {object} widget
 * @param {string} direction
 * @returns {{ x: number, w: number, h: number }}
 */
export function computeResizedSize(widget, direction) {
  let w = Number.isInteger(widget?.w) ? widget.w : 3;
  let h = Number.isInteger(widget?.h) ? widget.h : 2;
  let x = Number.isInteger(widget?.x) ? widget.x : 0;

  switch (direction) {
    case 'büyüt':
      w = Math.min(12, w + 1);
      h = Math.min(8, h + 1);
      break;
    case 'küçült':
      w = Math.max(1, w - 1);
      h = Math.max(1, h - 1);
      break;
    case 'genişlet':
      w = Math.min(12, w + 1);
      break;
    case 'daralt':
      w = Math.max(1, w - 1);
      break;
    default:
      break;
  }

  if (x + w > 12) {
    x = Math.max(0, 12 - w);
  }
  return { x, w, h };
}

/**
 * Uygulamayı verilen kök DOM elemanına bağlar.
 * @param {HTMLElement} root
 */
export function mountApp(root) {
  if (!root) return;

  let activeGrid = null;
  let widgetCleanups = [];
  let previewCleanup = () => {};

  function destroyGrid() {
    previewCleanup();
    previewCleanup = () => {};
    widgetCleanups.forEach((fn) => fn());
    widgetCleanups = [];
    if (activeGrid && typeof activeGrid.destroy === 'function') {
      activeGrid.destroy(false);
    }
    activeGrid = null;
  }

  function renderLogin() {
    destroyGrid();
    root.innerHTML = '';

    const wrapper = document.createElement('main');
    wrapper.className = 'login-shell';

    const card = document.createElement('section');
    card.className = 'login-card';

    const title = document.createElement('h1');
    title.className = 'brand-title';
    title.textContent = APP_TITLE;

    const subtitle = document.createElement('p');
    subtitle.className = 'login-subtitle';
    subtitle.textContent = 'Kişisel tuvalini açmak için kullanıcı adını gir.';

    const form = document.createElement('form');
    form.id = 'login-form';
    form.className = 'login-form';

    const label = document.createElement('label');
    label.htmlFor = 'username-input';
    label.className = 'sr-only';
    label.textContent = 'Kullanıcı adı';

    const input = document.createElement('input');
    input.id = 'username-input';
    input.type = 'text';
    input.placeholder = 'Örn: merve';
    input.autocomplete = 'username';
    input.maxLength = 40;
    input.required = true;

    const errorEl = document.createElement('p');
    errorEl.id = 'login-error';
    errorEl.className = 'form-error';
    errorEl.hidden = true;

    const submitBtn = document.createElement('button');
    submitBtn.type = 'submit';
    submitBtn.className = 'btn btn-primary';
    submitBtn.textContent = 'Tuvali Aç';

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      try {
        loginUser(input.value);
        renderCanvas();
      } catch (err) {
        errorEl.textContent = err.message || 'Geçerli bir kullanıcı adı girin.';
        errorEl.hidden = false;
      }
    });

    form.append(label, input, errorEl, submitBtn);
    card.append(title, subtitle, form);
    wrapper.append(card);
    root.append(wrapper);
  }

  function createGridItemElement(widget, username, onEdit, onDelete) {
    const item = document.createElement('div');
    item.className = 'grid-stack-item';
    item.setAttribute('gs-id', widget.id);
    item.setAttribute('gs-x', String(widget.x ?? 0));
    item.setAttribute('gs-y', String(widget.y ?? 0));
    item.setAttribute('gs-w', String(widget.w ?? 3));
    item.setAttribute('gs-h', String(widget.h ?? 2));

    const content = document.createElement('div');
    content.className = 'grid-stack-item-content widget-card';
    content.setAttribute('data-widget-type', widget.type || 'note');

    const header = document.createElement('div');
    header.className = 'widget-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'widget-title-wrap';

    const typeIcon = document.createElement('span');
    typeIcon.className = 'widget-type-icon';
    typeIcon.setAttribute('aria-hidden', 'true');
    typeIcon.textContent = WIDGET_TYPE_ICONS[widget.type] || '📌';

    const title = document.createElement('h2');
    title.className = 'widget-title';
    title.textContent = widget.title || 'Kutu';

    titleWrap.append(typeIcon, title);

    const actions = document.createElement('div');
    actions.className = 'widget-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn-icon';
    editBtn.dataset.action = 'edit';
    editBtn.title = 'Kutuyu düzenle';
    editBtn.textContent = 'Düzenle';
    editBtn.addEventListener('click', () => onEdit(widget));

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'btn-icon btn-icon-danger';
    deleteBtn.dataset.action = 'delete';
    deleteBtn.title = 'Kutuyu sil';
    deleteBtn.textContent = 'Sil';
    deleteBtn.addEventListener('click', () => onDelete(widget.id));

    actions.append(editBtn, deleteBtn);

    const body = document.createElement('div');
    body.className = 'widget-body';

    const { element, cleanup } = renderWidgetContent(widget, {
      onChange: (updatedWidget) => {
        const list = loadWidgets(username);
        const next = list.map((w) => (w.id === updatedWidget.id ? updatedWidget : w));
        saveWidgets(username, next);
      },
    });
    widgetCleanups.push(cleanup);
    body.append(element);

    header.append(titleWrap, actions);
    content.append(header, body);
    item.append(content);
    return item;
  }

  function renderCanvas() {
    destroyGrid();
    const username = getSessionUser();
    if (!username) {
      renderLogin();
      return;
    }

    let editingWidget = null;
    let pendingPreview = null;
    let savedTheme = applyThemeToDocument(loadTheme(username));

    root.innerHTML = '';

    const shell = document.createElement('div');
    shell.id = 'canvas-view';
    shell.className = 'canvas-shell';

    const header = document.createElement('header');
    header.className = 'topbar';

    const brand = document.createElement('div');
    brand.className = 'topbar-brand';

    const logo = document.createElement('span');
    logo.className = 'brand-name';
    logo.textContent = APP_TITLE;

    const userBadge = document.createElement('span');
    userBadge.id = 'active-user';
    userBadge.className = 'user-badge';
    userBadge.textContent = `@${username}`;

    brand.append(logo, userBadge);

    const topbarActions = document.createElement('div');
    topbarActions.className = 'topbar-actions';

    const themeSelect = document.createElement('select');
    themeSelect.id = 'theme-select';
    themeSelect.className = 'theme-select';
    themeSelect.setAttribute('aria-label', 'Tema seçici');
    THEMES.forEach((t) => {
      const opt = document.createElement('option');
      opt.value = t.id;
      opt.textContent = t.label;
      themeSelect.append(opt);
    });
    themeSelect.value = savedTheme;
    themeSelect.addEventListener('change', () => {
      savedTheme = applyThemeToDocument(themeSelect.value);
      saveTheme(username, savedTheme);
    });

    const logoutBtn = document.createElement('button');
    logoutBtn.id = 'logout-btn';
    logoutBtn.type = 'button';
    logoutBtn.className = 'btn btn-ghost';
    logoutBtn.textContent = 'Çıkış';
    logoutBtn.addEventListener('click', () => {
      logoutUser();
      renderLogin();
    });

    topbarActions.append(themeSelect, logoutBtn);
    header.append(brand, topbarActions);

    const main = document.createElement('main');
    main.className = 'canvas-main';

    // Prompt bar
    const promptSection = document.createElement('section');
    promptSection.className = 'prompt-section';

    const editBanner = document.createElement('div');
    editBanner.id = 'edit-banner';
    editBanner.className = 'edit-banner';
    editBanner.hidden = true;

    const editBannerText = document.createElement('span');
    const cancelEditBtn = document.createElement('button');
    cancelEditBtn.type = 'button';
    cancelEditBtn.className = 'btn-link';
    cancelEditBtn.textContent = 'İptal';
    editBanner.append(editBannerText, cancelEditBtn);

    const intentForm = document.createElement('form');
    intentForm.id = 'intent-form';
    intentForm.className = 'intent-form';

    const intentInput = document.createElement('input');
    intentInput.id = 'intent-input';
    intentInput.type = 'text';
    intentInput.placeholder = 'Ne eklemek veya düzenlemek istersin? (Örn: "Final sınavıma geri sayım", "notu sağ üste taşı")';
    intentInput.maxLength = 500;

    const micBtn = document.createElement('button');
    micBtn.id = 'mic-btn';
    micBtn.type = 'button';
    micBtn.className = 'btn btn-ghost';
    micBtn.title = 'Sesli giriş (tr-TR)';
    micBtn.textContent = 'Sesli';

    const submitBtn = document.createElement('button');
    submitBtn.id = 'intent-submit-btn';
    submitBtn.type = 'submit';
    submitBtn.className = 'btn btn-primary';
    submitBtn.textContent = 'Oluştur';

    intentForm.append(intentInput, micBtn, submitBtn);

    const statusBanner = document.createElement('div');
    statusBanner.id = 'status-banner';
    statusBanner.className = 'status-banner';
    statusBanner.hidden = true;

    const loadingSkeleton = document.createElement('div');
    loadingSkeleton.id = 'loading-skeleton';
    loadingSkeleton.className = 'loading-skeleton';
    loadingSkeleton.hidden = true;

    const skeletonLabel = document.createElement('p');
    skeletonLabel.className = 'skeleton-label';
    skeletonLabel.textContent = 'Yapay zekâ kutunu hazırlıyor...';

    const skeletonLine1 = document.createElement('div');
    skeletonLine1.className = 'skeleton-bar skeleton-bar-lg';

    const skeletonLine2 = document.createElement('div');
    skeletonLine2.className = 'skeleton-bar skeleton-bar-md';

    loadingSkeleton.append(skeletonLabel, skeletonLine1, skeletonLine2);

    const previewSlot = document.createElement('div');
    previewSlot.id = 'preview-slot';

    promptSection.append(editBanner, intentForm, statusBanner, loadingSkeleton, previewSlot);

    const emptySlot = document.createElement('div');
    const gridEl = document.createElement('div');
    gridEl.className = 'grid-stack';

    main.append(promptSection, emptySlot, gridEl);
    shell.append(header, main);
    root.append(shell);

    function showStatus(message, type = 'error') {
      statusBanner.textContent = message;
      statusBanner.className = `status-banner status-${type}`;
      statusBanner.hidden = false;
    }

    function clearStatus() {
      statusBanner.hidden = true;
      statusBanner.textContent = '';
    }

    function setEditing(widget) {
      editingWidget = widget;
      if (widget) {
        editBannerText.textContent = `Düzenleniyor: ${widget.title}`;
        editBanner.hidden = false;
        submitBtn.textContent = 'Güncelle';
        intentInput.placeholder = 'Bu kutuda neyi değiştirmek istersin?';
        intentInput.focus();
      } else {
        editBanner.hidden = true;
        submitBtn.textContent = 'Oluştur';
        intentInput.placeholder = 'Ne eklemek veya düzenlemek istersin? (Örn: "Final sınavıma geri sayım", "notu sağ üste taşı")';
      }
    }

    cancelEditBtn.addEventListener('click', () => setEditing(null));

    function clearHighlights() {
      gridEl.querySelectorAll('.widget-highlight').forEach((el) => {
        el.classList.remove('widget-highlight');
      });
    }

    function highlightWidget(widgetId) {
      clearHighlights();
      if (!widgetId) return;
      const targetEl = gridEl.querySelector(`[gs-id="${CSS.escape ? CSS.escape(widgetId) : widgetId}"]`);
      if (targetEl) {
        targetEl.classList.add('widget-highlight');
      }
    }

    function clearPreview() {
      previewCleanup();
      previewCleanup = () => {};
      pendingPreview = null;
      previewSlot.innerHTML = '';
      clearHighlights();
    }

    function renderPreview(widgetDef, customTargetWidget = null) {
      clearPreview();
      const baseWidget = customTargetWidget || editingWidget;
      pendingPreview = createClientWidget(widgetDef, baseWidget);
      if (baseWidget?.id) {
        highlightWidget(baseWidget.id);
      }

      const panel = document.createElement('div');
      panel.id = 'preview-panel';
      panel.className = 'preview-panel';

      const top = document.createElement('div');
      top.className = 'preview-header';

      const question = document.createElement('strong');
      question.textContent = customTargetWidget ? 'Bunu yapayım mı?' : 'Saklayayım mı?';

      const btns = document.createElement('div');
      btns.className = 'preview-actions';

      const acceptBtn = document.createElement('button');
      acceptBtn.id = 'preview-accept-btn';
      acceptBtn.type = 'button';
      acceptBtn.className = 'btn btn-primary';
      acceptBtn.textContent = 'Evet';

      const rejectBtn = document.createElement('button');
      rejectBtn.id = 'preview-reject-btn';
      rejectBtn.type = 'button';
      rejectBtn.className = 'btn btn-ghost';
      rejectBtn.textContent = 'Hayır';

      acceptBtn.addEventListener('click', () => {
        const current = loadWidgets(username);
        const exists = current.some((w) => w.id === pendingPreview.id);
        const next = exists
          ? current.map((w) => (w.id === pendingPreview.id ? pendingPreview : w))
          : [...current, pendingPreview];
        saveWidgets(username, next);
        clearPreview();
        setEditing(null);
        intentInput.value = '';
        renderCanvas();
      });

      rejectBtn.addEventListener('click', () => {
        clearPreview();
      });

      btns.append(acceptBtn, rejectBtn);
      top.append(question, btns);

      const card = document.createElement('div');
      card.className = 'widget-card preview-card';
      card.setAttribute('data-widget-type', pendingPreview.type || 'note');

      const cardTitleWrap = document.createElement('div');
      cardTitleWrap.className = 'widget-title-wrap';

      const cardIcon = document.createElement('span');
      cardIcon.className = 'widget-type-icon';
      cardIcon.setAttribute('aria-hidden', 'true');
      cardIcon.textContent = WIDGET_TYPE_ICONS[pendingPreview.type] || '📌';

      const cardTitle = document.createElement('h2');
      cardTitle.className = 'widget-title';
      cardTitle.textContent = pendingPreview.title;

      cardTitleWrap.append(cardIcon, cardTitle);

      const { element, cleanup } = renderWidgetContent(pendingPreview);
      previewCleanup = cleanup;

      card.append(cardTitleWrap, element);
      panel.append(top, card);
      previewSlot.append(panel);
    }

    function renderThemePreview(themeId) {
      clearPreview();
      const themeMeta = THEMES.find((t) => t.id === themeId);
      const label = themeMeta ? themeMeta.label : themeId;
      applyThemeToDocument(themeId);

      const panel = document.createElement('div');
      panel.id = 'preview-panel';
      panel.className = 'preview-panel';

      const top = document.createElement('div');
      top.className = 'preview-header';

      const question = document.createElement('strong');
      question.textContent = 'Bunu yapayım mı?';

      const btns = document.createElement('div');
      btns.className = 'preview-actions';

      const acceptBtn = document.createElement('button');
      acceptBtn.id = 'preview-accept-btn';
      acceptBtn.type = 'button';
      acceptBtn.className = 'btn btn-primary';
      acceptBtn.textContent = 'Evet';

      const rejectBtn = document.createElement('button');
      rejectBtn.id = 'preview-reject-btn';
      rejectBtn.type = 'button';
      rejectBtn.className = 'btn btn-ghost';
      rejectBtn.textContent = 'Hayır';

      acceptBtn.addEventListener('click', () => {
        savedTheme = applyThemeToDocument(themeId);
        saveTheme(username, savedTheme);
        themeSelect.value = savedTheme;
        clearPreview();
        intentInput.value = '';
      });

      rejectBtn.addEventListener('click', () => {
        applyThemeToDocument(savedTheme);
        themeSelect.value = savedTheme;
        clearPreview();
      });

      btns.append(acceptBtn, rejectBtn);
      top.append(question, btns);

      const summary = document.createElement('p');
      summary.className = 'command-summary';
      summary.textContent = `Tuval teması "${label}" olarak değiştirilecek.`;

      panel.append(top, summary);
      previewSlot.append(panel);
    }

    function describeCommand(result, targetWidget, allWidgets) {
      const title = targetWidget?.title || 'Kutu';
      if (result.action === 'move') {
        const pos = computeMovedPosition(targetWidget, result.position, allWidgets);
        return `"${title}" kutusu "${result.position}" konumuna taşınacak (x: ${pos.x}, y: ${pos.y}).`;
      }
      if (result.action === 'resize') {
        const nextSize = computeResizedSize(targetWidget, result.resizeDirection);
        return `"${title}" kutusu (${result.resizeDirection}) güncellenecek (${nextSize.w}x${nextSize.h}).`;
      }
      if (result.action === 'delete') {
        return `"${title}" kutusu tuvalden kalıcı olarak silinecek.`;
      }
      return `"${title}" kutusu güncellenecek.`;
    }

    function renderCommandPreview(result, targetWidget) {
      clearPreview();
      const allWidgets = loadWidgets(username);
      highlightWidget(targetWidget.id);

      const panel = document.createElement('div');
      panel.id = 'preview-panel';
      panel.className = 'preview-panel';

      const top = document.createElement('div');
      top.className = 'preview-header';

      const question = document.createElement('strong');
      question.textContent = 'Bunu yapayım mı?';

      const btns = document.createElement('div');
      btns.className = 'preview-actions';

      const acceptBtn = document.createElement('button');
      acceptBtn.id = 'preview-accept-btn';
      acceptBtn.type = 'button';
      acceptBtn.className = 'btn btn-primary';
      acceptBtn.textContent = 'Evet';

      const rejectBtn = document.createElement('button');
      rejectBtn.id = 'preview-reject-btn';
      rejectBtn.type = 'button';
      rejectBtn.className = 'btn btn-ghost';
      rejectBtn.textContent = 'Hayır';

      acceptBtn.addEventListener('click', () => {
        const current = loadWidgets(username);
        let next = current;

        if (result.action === 'move') {
          const pos = computeMovedPosition(targetWidget, result.position, current);
          next = current.map((w) => (w.id === targetWidget.id ? { ...w, x: pos.x, y: pos.y } : w));
          const el = gridEl.querySelector(`[gs-id="${CSS.escape ? CSS.escape(targetWidget.id) : targetWidget.id}"]`);
          if (el && activeGrid && typeof activeGrid.update === 'function') {
            activeGrid.update(el, { x: pos.x, y: pos.y });
          }
        } else if (result.action === 'resize') {
          const nextSize = computeResizedSize(targetWidget, result.resizeDirection);
          next = current.map((w) =>
            w.id === targetWidget.id ? { ...w, x: nextSize.x, w: nextSize.w, h: nextSize.h } : w
          );
          const el = gridEl.querySelector(`[gs-id="${CSS.escape ? CSS.escape(targetWidget.id) : targetWidget.id}"]`);
          if (el && activeGrid && typeof activeGrid.update === 'function') {
            activeGrid.update(el, { x: nextSize.x, w: nextSize.w, h: nextSize.h });
          }
        } else if (result.action === 'delete') {
          next = current.filter((w) => w.id !== targetWidget.id);
          if (editingWidget?.id === targetWidget.id) {
            setEditing(null);
          }
        }

        saveWidgets(username, next);
        clearPreview();
        intentInput.value = '';
        renderCanvas();
      });

      rejectBtn.addEventListener('click', () => {
        clearPreview();
      });

      btns.append(acceptBtn, rejectBtn);
      top.append(question, btns);

      const summary = document.createElement('p');
      summary.className = 'command-summary';
      summary.textContent = describeCommand(result, targetWidget, allWidgets);

      panel.append(top, summary);
      previewSlot.append(panel);
    }

    function renderDisambiguation(result, allWidgets) {
      clearPreview();
      const candidateSet = new Set(result.candidateIds || []);
      const candidates =
        candidateSet.size > 0
          ? allWidgets.filter((w) => candidateSet.has(w.id))
          : allWidgets;

      if (candidates.length === 0) {
        showStatus('Tuvalde henüz işlem yapılabilecek bir kutu yok.', 'info');
        return;
      }

      const panel = document.createElement('div');
      panel.id = 'disambiguation-panel';
      panel.className = 'preview-panel disambiguation-panel';

      const top = document.createElement('div');
      top.className = 'preview-header';

      const question = document.createElement('strong');
      question.textContent = 'Hangi kutuyu kastettin?';

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn btn-ghost';
      cancelBtn.textContent = 'İptal';
      cancelBtn.addEventListener('click', () => clearPreview());

      top.append(question, cancelBtn);

      const list = document.createElement('div');
      list.className = 'disambiguation-list';

      candidates.forEach((widget) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'disambiguation-btn';
        btn.dataset.widgetId = widget.id;
        btn.textContent = widget.title || 'Kutu';
        btn.addEventListener('click', () => {
          if (result.action === 'edit') {
            setEditing(widget);
            clearPreview();
            showStatus(`"${widget.title}" düzenleme için seçildi. Değişikliği yazıp Güncelle'ye basın.`, 'info');
            return;
          }
          renderCommandPreview({ ...result, targetId: widget.id, ambiguous: false }, widget);
        });
        list.append(btn);
      });

      panel.append(top, list);
      previewSlot.append(panel);
    }

    micBtn.addEventListener('click', () => {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec) {
        showStatus('Tarayıcınız sesli girişi desteklemiyor. Yazarak devam edebilirsiniz.', 'info');
        return;
      }
      clearStatus();
      const rec = new SpeechRec();
      rec.lang = 'tr-TR';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      micBtn.disabled = true;
      micBtn.textContent = 'Dinliyor...';

      rec.onresult = (event) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          intentInput.value = transcript;
        }
      };
      rec.onerror = () => {
        showStatus('Sesli giriş sırasında bir sorun oluştu. Yazarak deneyebilirsiniz.', 'error');
      };
      rec.onend = () => {
        micBtn.disabled = false;
        micBtn.textContent = 'Sesli';
      };
      rec.start();
    });

    intentForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      clearStatus();
      clearPreview();

      submitBtn.disabled = true;
      const prevLabel = submitBtn.textContent;
      submitBtn.textContent = 'Düşünüyor...';
      loadingSkeleton.hidden = false;

      try {
        const currentWidgets = loadWidgets(username);
        const result = await requestIntent({
          prompt: intentInput.value,
          existingWidget: editingWidget,
          widgets: currentWidgets,
        });

        if (!result.supported) {
          showStatus(result.message, 'info');
        } else if (result.action === 'create') {
          renderPreview(result.widget);
        } else if (result.ambiguous) {
          renderDisambiguation(result, currentWidgets);
        } else if (result.action === 'edit') {
          const target =
            editingWidget ||
            currentWidgets.find((w) => w.id === result.targetId) ||
            null;
          if (!target) {
            showStatus(result.message || 'Belirtilen kutu tuvalde bulunamadı.', 'error');
          } else {
            renderPreview(result.widget, editingWidget ? null : target);
          }
        } else if (result.action === 'move' || result.action === 'resize' || result.action === 'delete') {
          const target = currentWidgets.find((w) => w.id === result.targetId);
          if (!target) {
            showStatus(result.message || 'Belirtilen kutu tuvalde bulunamadı.', 'error');
          } else {
            renderCommandPreview(result, target);
          }
        } else if (result.action === 'theme') {
          renderThemePreview(result.theme);
        }
      } catch (err) {
        showStatus(err.message || 'Bir hata oluştu. Lütfen tekrar deneyin.', 'error');
      } finally {
        loadingSkeleton.hidden = true;
        submitBtn.disabled = false;
        submitBtn.textContent = editingWidget ? 'Güncelle' : prevLabel === 'Düşünüyor...' ? 'Oluştur' : prevLabel;
      }
    });

    function renderEmptyOrWidgets() {
      const widgets = loadWidgets(username);
      emptySlot.innerHTML = '';

      if (widgets.length === 0) {
        const emptyBox = document.createElement('div');
        emptyBox.id = 'empty-canvas-msg';
        emptyBox.className = 'empty-state';

        const emptyTitle = document.createElement('p');
        emptyTitle.className = 'empty-title';
        emptyTitle.textContent = 'Tuvalin şu an bomboş.';

        const emptyHint = document.createElement('p');
        emptyHint.className = 'empty-hint';
        emptyHint.textContent = 'Yukarıdaki kutuya ne istediğini yaz; yapay zekâ senin için kutuyu hazırlasın.';

        const suggestionsWrap = document.createElement('div');
        suggestionsWrap.className = 'empty-suggestions';
        STUDENT_SUGGESTIONS.forEach((text) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'empty-suggestion-btn';
          btn.textContent = text;
          btn.addEventListener('click', () => {
            intentInput.value = text;
            intentForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
          });
          suggestionsWrap.append(btn);
        });

        emptyBox.append(emptyTitle, emptyHint, suggestionsWrap);
        emptySlot.append(emptyBox);
      }

      activeGrid = GridStack.init(
        {
          column: 12,
          cellHeight: 96,
          margin: 12,
          float: true,
          minRow: 1,
        },
        gridEl
      );

      widgets.forEach((widget) => {
        const el = createGridItemElement(
          widget,
          username,
          (w) => setEditing(w),
          (widgetId) => {
            const next = loadWidgets(username).filter((w) => w.id !== widgetId);
            saveWidgets(username, next);
            if (editingWidget?.id === widgetId) {
              setEditing(null);
            }
            renderCanvas();
          }
        );
        gridEl.append(el);
        activeGrid.makeWidget(el);
      });

      activeGrid.on('change', (_event, changedItems) => {
        if (!Array.isArray(changedItems) || changedItems.length === 0) return;
        const layoutUpdates = changedItems
          .filter((item) => item.id)
          .map((item) => ({
            id: item.id,
            x: item.x,
            y: item.y,
            w: item.w,
            h: item.h,
          }));
        if (layoutUpdates.length > 0) {
          updateWidgetLayout(username, layoutUpdates);
        }
      });
    }

    renderEmptyOrWidgets();
  }

  if (getSessionUser()) {
    renderCanvas();
  } else {
    renderLogin();
  }
}
