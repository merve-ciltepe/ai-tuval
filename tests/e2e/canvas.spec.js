import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const FIXED_WIDGETS = [
  {
    id: 'e2e-note-1',
    type: 'note',
    title: 'Ders Notu',
    props: { content: 'YZM301 bonus ödevi: AI-Native Tuval sunumu 24 Aralık.', color: 'yellow' },
    x: 0,
    y: 0,
    w: 4,
    h: 2,
    createdAt: '2026-12-18T09:00:00.000Z',
  },
  {
    id: 'e2e-todo-1',
    type: 'todo',
    title: 'Bugünkü Yapılacaklarım',
    props: {
      items: [
        { text: 'Şema doğrulamasını test et', done: true },
        { text: 'Playwright ekran görüntüsü al', done: false },
        { text: 'Vercel ile canlıya al', done: false },
      ],
    },
    x: 4,
    y: 0,
    w: 4,
    h: 2,
    createdAt: '2026-12-18T09:00:00.000Z',
  },
  {
    id: 'e2e-countdown-1',
    type: 'countdown',
    title: 'Final Teslimi',
    props: {
      targetDate: '2026-12-24T23:59:00',
      showProgress: true,
      startDate: '2026-12-14T00:00:00',
    },
    x: 8,
    y: 0,
    w: 4,
    h: 2,
    createdAt: '2026-12-18T09:00:00.000Z',
  },
  {
    id: 'e2e-link-1',
    type: 'link',
    title: 'Kaynaklar',
    props: {
      links: [
        { label: 'Vite Dokümantasyonu', url: 'https://vite.dev' },
        { label: 'GridStack.js', url: 'https://gridstackjs.com' },
      ],
    },
    x: 0,
    y: 2,
    w: 4,
    h: 2,
    createdAt: '2026-12-18T09:00:00.000Z',
  },
];

test.describe('AI-Native Tuval Görsel Regresyon Testleri', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.install({ time: new Date('2026-12-17T12:00:00.000Z') });
  });

  test('boş tuval görünümü sabit ve tutarlıdır', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.clear();
      localStorage.setItem('tuval:session', 'merve');
    });

    await page.goto('/');
    await expect(page.locator('#empty-canvas-msg')).toBeVisible();

    mkdirSync('docs', { recursive: true });
    await page.screenshot({ path: 'docs/empty-canvas.png', fullPage: true, animations: 'disabled' });
    await expect(page).toHaveScreenshot('empty-canvas.png', { fullPage: true, animations: 'disabled' });
  });

  test('en az 4 kutulu açık tema (gündüz) tuval görünümü toHaveScreenshot ile eşleşir', async ({ page }) => {
    await page.addInitScript((widgets) => {
      localStorage.clear();
      localStorage.setItem('tuval:session', 'merve');
      localStorage.setItem('tuval:theme:merve', 'gündüz');
      localStorage.setItem('tuval:merve', JSON.stringify(widgets));
    }, FIXED_WIDGETS);

    await page.goto('/');
    await expect(page.locator('.grid-stack-item')).toHaveCount(4);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'gündüz');

    mkdirSync('docs', { recursive: true });
    await page.screenshot({ path: 'docs/filled-canvas.png', fullPage: true, animations: 'disabled' });
    await expect(page).toHaveScreenshot('filled-canvas.png', { fullPage: true, animations: 'disabled' });
  });

  test('en az 4 kutulu koyu tema (gece) tuval görünümü toHaveScreenshot ile eşleşir', async ({ page }) => {
    await page.addInitScript((widgets) => {
      localStorage.clear();
      localStorage.setItem('tuval:session', 'merve');
      localStorage.setItem('tuval:theme:merve', 'gece');
      localStorage.setItem('tuval:merve', JSON.stringify(widgets));
    }, FIXED_WIDGETS);

    await page.goto('/');
    await expect(page.locator('.grid-stack-item')).toHaveCount(4);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'gece');

    mkdirSync('docs', { recursive: true });
    await page.screenshot({ path: 'docs/filled-canvas-dark.png', fullPage: true, animations: 'disabled' });
    await expect(page).toHaveScreenshot('filled-canvas-dark.png', { fullPage: true, animations: 'disabled' });
  });

  test('konuşarak düzenleme komut önizlemesi görünümü toHaveScreenshot ile eşleşir', async ({ page }) => {
    await page.addInitScript((widgets) => {
      localStorage.clear();
      localStorage.setItem('tuval:session', 'merve');
      localStorage.setItem('tuval:theme:merve', 'gündüz');
      localStorage.setItem('tuval:merve', JSON.stringify(widgets));
    }, FIXED_WIDGETS);

    await page.route('**/api/intent', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          supported: true,
          action: 'move',
          targetId: 'e2e-note-1',
          ambiguous: false,
          position: 'sağ-üst',
        }),
      });
    });

    await page.goto('/');
    await expect(page.locator('.grid-stack-item')).toHaveCount(4);

    await page.fill('#intent-input', 'Ders Notu kutusunu sağ üste taşı');
    await page.click('#intent-submit-btn');

    await expect(page.locator('#preview-panel')).toBeVisible();
    mkdirSync('docs', { recursive: true });
    await page.screenshot({ path: 'docs/command-preview.png', fullPage: true, animations: 'disabled' });
    await expect(page).toHaveScreenshot('command-preview.png', { fullPage: true, animations: 'disabled' });
  });
});
