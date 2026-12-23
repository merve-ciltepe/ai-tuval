import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  ACTIONS,
  WIDGET_TYPES,
  MOVE_POSITIONS,
  RESIZE_DIRECTIONS,
  THEME_IDS,
  validateIntentResponse,
} from '../src/schema.js';

function buildSyntheticResponse(c) {
  const exp = c.expected;
  const action = exp.action;

  if (!exp.supported || action === 'unsupported') {
    return {
      supported: false,
      action: 'unsupported',
      widget: null,
      message: 'Bunu henüz yapamıyorum.',
    };
  }

  if (action === 'create' || action === 'edit') {
    const samplePropsByType = {
      note: { content: 'Örnek not', color: 'default' },
      todo: { items: [{ text: 'Örnek görev', done: false }] },
      countdown: { targetDate: '2026-12-21T09:00:00', showProgress: true },
      clock: { timezone: 'Europe/Istanbul', format24h: true },
      link: { links: [{ label: 'Vite', url: 'https://vite.dev' }] },
      weather: { city: 'İstanbul', unit: 'celsius' },
    };
    return {
      supported: true,
      action,
      targetId: action === 'edit' ? exp.targetId ?? c.existingWidget?.id ?? null : null,
      widget: {
        type: exp.type,
        title: 'Örnek Başlık',
        props: samplePropsByType[exp.type],
        w: 3,
        h: 2,
      },
    };
  }

  if (action === 'move') {
    return {
      supported: true,
      action: 'move',
      targetId: exp.ambiguous ? null : exp.targetId ?? null,
      ambiguous: Boolean(exp.ambiguous),
      position: exp.position,
    };
  }

  if (action === 'resize') {
    return {
      supported: true,
      action: 'resize',
      targetId: exp.ambiguous ? null : exp.targetId ?? null,
      ambiguous: Boolean(exp.ambiguous),
      resizeDirection: exp.resizeDirection,
    };
  }

  if (action === 'delete') {
    return {
      supported: true,
      action: 'delete',
      targetId: exp.ambiguous ? null : exp.targetId ?? null,
      ambiguous: Boolean(exp.ambiguous),
    };
  }

  if (action === 'theme') {
    return {
      supported: true,
      action: 'theme',
      theme: exp.theme,
    };
  }

  return {};
}

describe('Aşama C: golden.json Şema ve Action/Type Doğrulaması (API Çağırmadan)', () => {
  const cases = JSON.parse(readFileSync(resolve('tests/golden.json'), 'utf8'));

  it('golden.json en az 16 örnek içerir ve 6 komut örneğini (move, resize, delete, theme, belirsiz, olmayan) kapsar', () => {
    expect(cases.length).toBeGreaterThanOrEqual(16);
    const actions = new Set(cases.map((c) => c.expected?.action));
    expect(actions.has('move')).toBe(true);
    expect(actions.has('resize')).toBe(true);
    expect(actions.has('delete')).toBe(true);
    expect(actions.has('theme')).toBe(true);
    expect(cases.some((c) => c.expected?.ambiguous === true)).toBe(true);
    expect(cases.some((c) => c.expected?.action === 'delete' && c.expected?.targetId === null && !c.expected?.ambiguous)).toBe(true);
  });

  it('tüm golden.json beklenen tanımları şemaya uygundur ve type/action alanları geçerlidir', () => {
    for (const c of cases) {
      expect(typeof c.id).toBe('string');
      expect(typeof c.prompt).toBe('string');
      expect(typeof c.expected?.supported).toBe('boolean');
      expect(ACTIONS).toContain(c.expected?.action);

      if (c.expected.type !== undefined && c.expected.type !== null) {
        expect(WIDGET_TYPES).toContain(c.expected.type);
      }
      if (c.expected.position !== undefined && c.expected.position !== null) {
        expect(MOVE_POSITIONS).toContain(c.expected.position);
      }
      if (c.expected.resizeDirection !== undefined && c.expected.resizeDirection !== null) {
        expect(RESIZE_DIRECTIONS).toContain(c.expected.resizeDirection);
      }
      if (c.expected.theme !== undefined && c.expected.theme !== null) {
        expect(THEME_IDS).toContain(c.expected.theme);
      }

      const allowedWidgetIds = Array.isArray(c.widgets) ? c.widgets.map((w) => w.id) : undefined;
      const synthetic = buildSyntheticResponse(c);
      const validation = validateIntentResponse(synthetic, allowedWidgetIds ? { allowedWidgetIds } : {});
      expect(validation.valid, `Case ${c.id} şema doğrulamasından geçemedi: ${validation.error}`).toBe(true);
    }
  });
});
