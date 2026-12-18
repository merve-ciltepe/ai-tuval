import { GridStack } from 'gridstack';
import {
  getSessionUser,
  loginUser,
  logoutUser,
  loadWidgets,
  saveWidgets,
  updateWidgetLayout,
} from './storage.js';
import { createClientWidget } from './schema.js';
import { renderWidgetContent } from './widgets/index.js';
import { requestIntent } from './intentClient.js';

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
    title.textContent = 'AI-Native Tuval';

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

    const header = document.createElement('div');
    header.className = 'widget-header';

    const title = document.createElement('h2');
    title.className = 'widget-title';
    title.textContent = widget.title || 'Kutu';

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

    header.append(title, actions);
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
    logo.textContent = 'AI-Native Tuval';

    const userBadge = document.createElement('span');
    userBadge.id = 'active-user';
    userBadge.className = 'user-badge';
    userBadge.textContent = `@${username}`;

    brand.append(logo, userBadge);

    const logoutBtn = document.createElement('button');
    logoutBtn.id = 'logout-btn';
    logoutBtn.type = 'button';
    logoutBtn.className = 'btn btn-ghost';
    logoutBtn.textContent = 'Çıkış';
    logoutBtn.addEventListener('click', () => {
      logoutUser();
      renderLogin();
    });

    header.append(brand, logoutBtn);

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
    intentInput.placeholder = 'Ne eklemek istersin? (Örn: "Final sınavıma geri sayım koy")';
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

    const previewSlot = document.createElement('div');
    previewSlot.id = 'preview-slot';

    promptSection.append(editBanner, intentForm, statusBanner, previewSlot);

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
        intentInput.placeholder = 'Ne eklemek istersin? (Örn: "Final sınavıma geri sayım koy")';
      }
    }

    cancelEditBtn.addEventListener('click', () => setEditing(null));

    function clearPreview() {
      previewCleanup();
      previewCleanup = () => {};
      pendingPreview = null;
      previewSlot.innerHTML = '';
    }

    function renderPreview(widgetDef) {
      clearPreview();
      pendingPreview = createClientWidget(widgetDef, editingWidget);

      const panel = document.createElement('div');
      panel.id = 'preview-panel';
      panel.className = 'preview-panel';

      const top = document.createElement('div');
      top.className = 'preview-header';

      const question = document.createElement('strong');
      question.textContent = 'Saklayayım mı?';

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

      const cardTitle = document.createElement('h2');
      cardTitle.className = 'widget-title';
      cardTitle.textContent = pendingPreview.title;

      const { element, cleanup } = renderWidgetContent(pendingPreview);
      previewCleanup = cleanup;

      card.append(cardTitle, element);
      panel.append(top, card);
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

      try {
        const result = await requestIntent({
          prompt: intentInput.value,
          existingWidget: editingWidget,
        });

        if (!result.supported) {
          showStatus(result.message, 'info');
        } else {
          renderPreview(result.widget);
        }
      } catch (err) {
        showStatus(err.message || 'Bir hata oluştu. Lütfen tekrar deneyin.', 'error');
      } finally {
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
        const suggestions = [
          'Final sınavıma geri sayım',
          'Bugünkü yapılacaklarım',
          'İstanbul hava durumu',
        ];
        suggestions.forEach((text) => {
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
