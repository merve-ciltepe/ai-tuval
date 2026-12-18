import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  getSessionUser,
  loginUser,
  logoutUser,
  getCanvasKey,
  loadWidgets,
  saveWidgets,
  updateWidgetLayout,
} from '../src/storage.js';
import { mountApp } from '../src/app.js';

vi.mock('gridstack', () => {
  const mockGrid = {
    on: vi.fn(),
    removeAll: vi.fn(),
    makeWidget: vi.fn(),
    destroy: vi.fn(),
    getGridItems: vi.fn(() => []),
  };
  return {
    GridStack: {
      init: vi.fn(() => mockGrid),
    },
  };
});

describe('Aşama 1: Oturum, Boş Tuval ve Kalıcılık', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '<div id="app"></div>';
  });

  describe('Z1: Giriş ve Kullanıcı Ayrımı', () => {
    it('başlangıçta aktif oturum yoktur', () => {
      expect(getSessionUser()).toBeNull();
    });

    it('boş kullanıcı adı ile girişi reddeder', () => {
      expect(() => loginUser('   ')).toThrow();
      expect(getSessionUser()).toBeNull();
    });

    it('kullanıcı adıyla oturum açar ve çıkışta tuvali silmeden oturumu kapatır', () => {
      const user = loginUser('  merve  ');
      expect(user).toBe('merve');
      expect(getSessionUser()).toBe('merve');

      saveWidgets('merve', [{ id: 'w1', type: 'note', title: 'Not', props: { content: 'Test' }, x: 0, y: 0, w: 3, h: 2 }]);
      logoutUser();

      expect(getSessionUser()).toBeNull();
      expect(loadWidgets('merve')).toHaveLength(1);
    });

    it('her kullanıcının tuvalini ayrı localStorage anahtarında saklar', () => {
      expect(getCanvasKey('merve')).toBe('tuval:merve');
      expect(getCanvasKey('ali')).toBe('tuval:ali');

      saveWidgets('merve', [{ id: 'm1', type: 'note', title: 'Merve Notu', props: { content: 'A' }, x: 0, y: 0, w: 3, h: 2 }]);
      saveWidgets('ali', [{ id: 'a1', type: 'note', title: 'Ali Notu', props: { content: 'B' }, x: 1, y: 1, w: 2, h: 2 }]);

      expect(loadWidgets('merve').map((w) => w.id)).toEqual(['m1']);
      expect(loadWidgets('ali').map((w) => w.id)).toEqual(['a1']);
    });
  });

  describe('Z2 & Z7: Boş Tuval ve Kalıcılık', () => {
    it('ilk girişte kutu listesi boştur', () => {
      loginUser('yeni_kullanici');
      expect(loadWidgets('yeni_kullanici')).toEqual([]);
    });

    it('bozuk JSON verisinde çökmez, boş dizi döner', () => {
      localStorage.setItem('tuval:merve', '{bozuk_json');
      expect(loadWidgets('merve')).toEqual([]);
    });

    it('kutu konum ve boyutlarını (x, y, w, h) günceller ve kalıcı olarak saklar', () => {
      saveWidgets('merve', [
        { id: 'w1', type: 'note', title: 'Not', props: { content: 'Merhaba' }, x: 0, y: 0, w: 3, h: 2 },
      ]);

      updateWidgetLayout('merve', [{ id: 'w1', x: 4, y: 2, w: 5, h: 3 }]);
      const reloaded = loadWidgets('merve');

      expect(reloaded[0]).toMatchObject({ id: 'w1', x: 4, y: 2, w: 5, h: 3 });
    });
  });

  describe('Arayüz: Giriş Ekranı, Boş Tuval ve Çıkış', () => {
    it('oturum yoksa giriş formunu gösterir, giriş yapınca boş tuvali açar ve çıkış butonu çalışır', () => {
      const root = document.getElementById('app');
      mountApp(root);

      const input = root.querySelector('#username-input');
      const form = root.querySelector('#login-form');
      expect(input).not.toBeNull();
      expect(form).not.toBeNull();

      input.value = 'merve';
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

      expect(getSessionUser()).toBe('merve');
      expect(root.querySelector('#canvas-view')).not.toBeNull();
      expect(root.querySelector('#empty-canvas-msg')).not.toBeNull();
      expect(root.querySelectorAll('.grid-stack-item')).toHaveLength(0);

      const logoutBtn = root.querySelector('#logout-btn');
      expect(logoutBtn).not.toBeNull();
      logoutBtn.click();

      expect(getSessionUser()).toBeNull();
      expect(root.querySelector('#login-form')).not.toBeNull();
    });
  });
});
