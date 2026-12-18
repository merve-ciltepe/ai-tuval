import { GridStack } from 'gridstack';
import {
  getSessionUser,
  loginUser,
  logoutUser,
  loadWidgets,
  saveWidgets,
  updateWidgetLayout,
} from './storage.js';
import { renderWidgetContent } from './widgets/index.js';

/**
 * Uygulamayı verilen kök DOM elemanına bağlar.
 * @param {HTMLElement} root
 */
export function mountApp(root) {
  if (!root) return;

  let activeGrid = null;
  let widgetCleanups = [];

  function destroyGrid() {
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

  function createGridItemElement(widget, username) {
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

    header.append(title);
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

    const widgets = loadWidgets(username);

    if (widgets.length === 0) {
      const emptyBox = document.createElement('div');
      emptyBox.id = 'empty-canvas-msg';
      emptyBox.className = 'empty-state';

      const emptyTitle = document.createElement('p');
      emptyTitle.className = 'empty-title';
      emptyTitle.textContent = 'Tuvalin şu an bomboş.';

      const emptyHint = document.createElement('p');
      emptyHint.className = 'empty-hint';
      emptyHint.textContent = 'Burada henüz hiç kutu yok. Sonraki aşamalarda niyetinle kutular ekleyebileceksin.';

      emptyBox.append(emptyTitle, emptyHint);
      main.append(emptyBox);
    }

    const gridEl = document.createElement('div');
    gridEl.className = 'grid-stack';
    main.append(gridEl);

    shell.append(header, main);
    root.append(shell);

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
      const el = createGridItemElement(widget, username);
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

  if (getSessionUser()) {
    renderCanvas();
  } else {
    renderLogin();
  }
}
