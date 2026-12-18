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
    await page.clock.install({ time: new Date('2026-12-18T12:00:00.000Z') });
  });

  test('boş tuval görünümü sabit ve tutarlıdır', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.clear();
      localStorage.setItem('tuval:session', 'merve');
    });

    await page.goto('/');
    await expect(page.locator('#empty-canvas-msg')).toBeVisible();

    mkdirSync('docs', { recursive: true });
    await page.screenshot({ path: 'docs/empty-canvas.png', fullPage: true });
    await expect(page).toHaveScreenshot('empty-canvas.png', { fullPage: true });
  });

  test('en az 4 kutulu sabit tuval görünümü toHaveScreenshot ile eşleşir', async ({ page }) => {
    await page.addInitScript((widgets) => {
      localStorage.clear();
      localStorage.setItem('tuval:session', 'merve');
      localStorage.setItem('tuval:merve', JSON.stringify(widgets));
    }, FIXED_WIDGETS);

    await page.goto('/');
    await expect(page.locator('.grid-stack-item')).toHaveCount(4);

    mkdirSync('docs', { recursive: true });
    await page.screenshot({ path: 'docs/filled-canvas.png', fullPage: true });
    await expect(page).toHaveScreenshot('filled-canvas.png', { fullPage: true });
  });
});
