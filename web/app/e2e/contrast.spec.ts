// Copyright (c) 2026 Jeremy Hahn
// Copyright (c) 2026 Automate The Things, LLC
//
// This file is part of go-xkms.
//
// go-xkms is dual-licensed:
//
// 1. GNU Affero General Public License v3.0 (AGPL-3.0)
//    See LICENSE file or visit https://www.gnu.org/licenses/agpl-3.0.html
//
// 2. Commercial License
//    Contact licensing@automatethethings.com for commercial licensing options.

// Rendered contrast on every screen, in both themes, against the mocked API.
// The page measures each visible text run against the backgrounds behind it,
// with a canvas to resolve oklch, color-mix and alpha to sRGB, and fails on any
// ratio below 4.5. Hovered links, buttons and tabs, input placeholders and
// toasts are measured too, and the selected tab of each tab list must differ
// from the others by more than its text colour. No package beyond
// @playwright/test is used.

import { test, expect, type Page } from '@playwright/test';
import { installDefaultApiMocks, mockError, mockOnce } from './support/mockApi.ts';
import { defaultAuthMe, mockLoginCapabilities, seedAuthenticated } from './support/mockAuth.ts';

const MIN_RATIO = 4.5;
const THEMES = ['xkms-light', 'xkms-dark'] as const;
type Theme = (typeof THEMES)[number];

const SIGNED_IN_SCREENS = [
  '/dashboard',
  '/backends',
  '/keys',
  '/keys/e2e-ec',
  '/certs',
  '/certs/web-1/overview',
  '/certs/web-1/chain',
  '/ca',
  '/pin',
  '/piv',
  '/ssh',
  '/tpm/policies',
  '/users',
  '/users/alice',
  '/frost',
  '/tenants',
  '/tenants/t-1',
  '/passwords',
  '/oidc/credentials',
  '/platform',
  '/settings',
  '/signing-keys',
  '/no-such-screen',
];

const SIGNED_OUT_SCREENS = ['/login', '/register'];

const TABBED_SCREENS = ['/ca', '/keys/e2e-ec', '/users/alice', '/tenants/t-1'];

const PEM = '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n';
const WHEN = '2026-09-30T00:00:00Z';

/** Failure is one text run, placeholder or tab list that falls short. */
interface Failure {
  what: string;
  text: string;
  ratio?: number;
  fg?: string;
  bg?: string;
}

async function useTheme(page: Page, theme: Theme): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript((t) => window.localStorage.setItem('xkms_theme', t), theme);
}

/** signIn grants every permission and fills each list with one row. */
async function signIn(page: Page): Promise<void> {
  await installDefaultApiMocks(page);
  const me = defaultAuthMe({ tenant_id: 'system' } as Partial<ReturnType<typeof defaultAuthMe>>);
  await seedAuthenticated(page, {
    ...me,
    permissions: {
      ...me.permissions,
      'backends:read': true,
      'piv:delete': true,
      'tpm_policy:list': true,
      'tpm_policy:read': true,
      'tpm_policy:create': true,
      'tpm_policy:delete': true,
      'tenants:read': true,
      'tenants:read:cross': true,
      'tenants:set_tpm_mode': true,
      'attestation_signing_keys:list': true,
      'attestation_signing_keys:set': true,
      'attestation_signing_keys:delete': true,
    },
  });

  const key = {
    key_id: 'e2e-ec',
    key_type: 'ecdsa',
    algorithm: 'ecdsa-p256',
    backend: 'software',
    key_version: 2,
    public_key_pem: '-----BEGIN PUBLIC KEY-----\nMFkw\n-----END PUBLIC KEY-----\n',
  };
  await mockOnce(page, 'GET', '/api/v1/keys', { keys: [key], pagination: { total: 1 } });
  await mockOnce(page, 'GET', '/api/v1/keys/e2e-ec', key);
  await mockOnce(page, 'GET', '/api/v1/keys/e2e-ec/versions', {
    key_id: 'e2e-ec',
    backend: 'software',
    current_version: 2,
    versions: [
      { version: 1, state: 'disabled', created_at: WHEN },
      { version: 2, state: 'enabled', current: true, created_at: WHEN },
    ],
  });

  const cert = {
    key_id: 'web-1',
    subject: 'CN=web-1',
    issuer: 'CN=Test CA',
    not_before: WHEN,
    not_after: '2027-09-30T00:00:00Z',
    serial_number: '01',
    certificate_pem: PEM,
  };
  await mockOnce(page, 'GET', '/api/v1/certs', { certificates: [cert], pagination: { total: 1 } });
  await mockOnce(page, 'GET', '/api/v1/certs/web-1', cert);
  await mockOnce(page, 'GET', '/api/v1/certs/web-1/chain', { key_id: 'web-1', cert_chain_pem: [PEM] });
  await mockOnce(page, 'GET', '/api/v1/ca/certificate', {
    certificate_pem: btoa(PEM),
    subject: 'CN=Test CA',
    issuer: 'CN=Test CA',
    serial_number: '01',
    not_before: WHEN,
    not_after: '2036-09-30T00:00:00Z',
    is_ca: true,
  });

  const user = {
    id: '1',
    username: 'alice',
    display_name: 'Alice',
    roles: ['operator'],
    enabled: true,
    created_at: WHEN,
  };
  await mockOnce(page, 'GET', '/api/v1/users/', { users: [user], page: 1, page_size: 20, total: 1 });
  await mockOnce(page, 'GET', '/api/v1/users/alice', user);
  await mockOnce(page, 'GET', '/api/v1/users/alice/credentials', { credentials: [{ id: 'c1', name: 'Laptop' }] });

  await mockOnce(page, 'GET', '/api/v1/tenants/', {
    tenants: [{ id: 't-1', name: 'Acme', sealed: false }],
    pagination: { total: 1 },
  });
  await mockOnce(page, 'GET', '/api/v1/tenants/t-1', {
    tenant: { id: 't-1', name: 'Acme', sealed: true, isolation_type: 'dedicated' },
  });
  await mockOnce(page, 'GET', '/api/v1/tenants/t-1/tpm', { tenant_id: 't-1', mode: 'vtpm' });

  await mockOnce(page, 'GET', '/api/v1/tpm/policies', {
    policies: [
      {
        name: 'boot',
        description: 'Measured boot',
        branches: [{ conditions: [{ type: 'pcr', bank: 'sha256', pcrs: [0, 7] }], approved: true }],
        index: 1,
        approved: true,
        auto_unseal: false,
        created_at: WHEN,
      },
    ],
  });
  await mockOnce(page, 'GET', '/api/v1/oidc/credentials', {
    credentials: [
      {
        tenant_id: 'acme',
        scope: 'tenant',
        name: 'assistant',
        config: { template: 'openai' },
        status: 'active',
        refreshable: true,
        created_at: WHEN,
        updated_at: WHEN,
      },
      {
        tenant_id: 'acme',
        scope: 'tenant',
        name: 'stale',
        config: { template: 'openai' },
        status: 'relogin_required',
        refreshable: false,
        created_at: WHEN,
        updated_at: WHEN,
      },
    ],
  });
  await mockOnce(page, 'GET', '/xkms/v1/ssh/keys', {
    items: [{ scope: 'user', owner: 'operator', name: 'laptop', algorithm: 'ed25519', fingerprint: 'SHA256:abc' }],
  });
  await mockOnce(page, 'GET', '/api/v1/passwords/', {
    passwords: [
      { id: 'p1', name: 'router', username: 'admin', url: 'https://router.example', created_at: WHEN, updated_at: WHEN },
    ],
    total: 1,
  });
  await mockOnce(page, 'GET', '/api/v1/platform/status', { available: true, names: ['db-password'], total: 1 });
}

async function goTo(page: Page, route: string): Promise<void> {
  await page.goto(`/#${route}`);
  await page.waitForLoadState('networkidle');
  await expect(page.locator('h1').first()).toBeVisible();
}

/**
 * measure runs in the page. It lists every visible, enabled text run under
 * the root selector whose contrast is below min, and with placeholders set,
 * every input placeholder too.
 */
function measure(args: { root: string; min: number; placeholders: boolean }): Failure[] {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  type RGBA = [number, number, number, number];

  const toRGBA = (color: string): RGBA => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#000';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  };
  const over = (top: RGBA, under: RGBA): RGBA => {
    const a = top[3];
    return [
      top[0] * a + under[0] * (1 - a),
      top[1] * a + under[1] * (1 - a),
      top[2] * a + under[2] * (1 - a),
      1,
    ];
  };
  const luminance = (c: RGBA): number => {
    const lin = (v: number) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  };
  const ratio = (a: RGBA, b: RGBA): number => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const css = (c: RGBA) => `rgb(${c.slice(0, 3).map(Math.round).join(' ')})`;

  // background composites every background colour from the page down to el;
  // null when an image or gradient lies behind it, which a colour cannot stand for.
  const background = (el: Element): RGBA | null => {
    const chain: Element[] = [];
    for (let e: Element | null = el; e; e = e.parentElement) chain.unshift(e);
    let bg: RGBA = [255, 255, 255, 1];
    for (const e of chain) {
      const style = getComputedStyle(e);
      if (style.backgroundImage !== 'none') return null;
      const layer = toRGBA(style.backgroundColor);
      if (layer[3] > 0) bg = over(layer, bg);
    }
    return bg;
  };
  const opacity = (el: Element): number => {
    let o = 1;
    for (let e: Element | null = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
    return o;
  };
  const hidden = (el: Element): boolean => {
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return true;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 1 || rect.height <= 1) return true;
    return el.closest('.sr-only, [aria-hidden="true"]') !== null;
  };
  const disabled = (el: Element): boolean =>
    el.closest(':disabled, [aria-disabled="true"], [inert]') !== null;
  const ownText = (el: Element): string =>
    Array.from(el.childNodes)
      .filter((n) => n.nodeType === Node.TEXT_NODE)
      .map((n) => n.textContent ?? '')
      .join('')
      .trim();

  const failures: Failure[] = [];
  const root = document.querySelector(args.root) ?? document.body;
  const check = (el: Element, what: string, text: string, color: string, alpha: number) => {
    const bg = background(el);
    if (!bg) return;
    const fg = toRGBA(color);
    fg[3] *= alpha;
    const value = ratio(over(fg, bg), bg);
    if (value < args.min) {
      failures.push({ what, text: text.slice(0, 60), ratio: Math.round(value * 100) / 100, fg: css(fg), bg: css(bg) });
    }
  };

  for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
    if (['SCRIPT', 'STYLE', 'SVG', 'svg'].includes(el.tagName)) continue;
    const text = ownText(el);
    if (!text || hidden(el) || disabled(el)) continue;
    check(el, el.tagName.toLowerCase(), text, getComputedStyle(el).color, opacity(el));
  }

  if (args.placeholders) {
    for (const el of Array.from(root.querySelectorAll('input[placeholder], textarea[placeholder]'))) {
      const placeholder = el.getAttribute('placeholder') ?? '';
      if (!placeholder || hidden(el) || disabled(el) || (el as HTMLInputElement).value) continue;
      const style = getComputedStyle(el, '::placeholder');
      check(el, 'placeholder', placeholder, style.color, Number(style.opacity) * opacity(el));
    }
  }
  return failures;
}

/**
 * tabMarkers runs in the page. For every tab list it compares the selected
 * tab with an unselected one on everything but the text colour, and lists
 * each list where they look the same.
 */
function tabMarkers(): Failure[] {
  // A computed colour ends in its alpha: rgba(0, 0, 0, 0), oklab(0.5 0 0 / 0), color(srgb 0 0 0 / 0).
  const visible = (c: string) => !/^(transparent|rgba\(.*,\s*0\)|.*\/\s*0\))$/.test(c);
  const side = (s: CSSStyleDeclaration, edge: 'Top' | 'Bottom' | 'Left' | 'Right') => {
    const width = s.getPropertyValue(`border-${edge.toLowerCase()}-width`);
    const style = s.getPropertyValue(`border-${edge.toLowerCase()}-style`);
    const color = s.getPropertyValue(`border-${edge.toLowerCase()}-color`);
    return style !== 'none' && width !== '0px' && visible(color) ? `${edge}:${width}` : '';
  };
  const marks = (el: Element): string => {
    const parts: string[] = [];
    for (const pseudo of [null, '::before', '::after']) {
      const s = getComputedStyle(el, pseudo);
      if (pseudo && (s.content === 'none' || s.display === 'none')) continue;
      parts.push(
        pseudo ?? 'self',
        ...(['Top', 'Bottom', 'Left', 'Right'] as const).map((edge) => side(s, edge)),
        visible(s.backgroundColor) ? `bg:${s.backgroundColor}` : '',
        s.boxShadow === 'none' ? '' : `shadow:${s.boxShadow}`,
        s.textDecorationLine === 'none' ? '' : `decoration:${s.textDecorationLine}`,
        `weight:${s.fontWeight}`,
      );
    }
    return parts.filter(Boolean).join('|');
  };

  const failures: Failure[] = [];
  for (const list of Array.from(document.querySelectorAll('.tabs, [role="tablist"]'))) {
    const tabs = Array.from(list.querySelectorAll(':scope > .tab, :scope > [role="tab"]'));
    const isSelected = (t: Element) => t.classList.contains('tab-active') || t.getAttribute('aria-selected') === 'true';
    const selected = tabs.find(isSelected);
    const other = tabs.find((t) => !isSelected(t));
    const name = list.getAttribute('aria-label') ?? (list.textContent ?? '').trim();
    if (!selected || !other) {
      failures.push({ what: 'tab list without a selected and an unselected tab', text: name.slice(0, 60) });
      continue;
    }
    if (marks(selected) === marks(other)) {
      failures.push({ what: 'selected tab marked by its text colour only', text: name.slice(0, 60) });
    }
  }
  return failures;
}

/**
 * check measures the screen at rest, then with each control hovered. A control
 * that cannot be hovered is not measured again: the test output and a
 * "not hovered" annotation in the report name it.
 */
async function check(page: Page, root = 'body'): Promise<Failure[]> {
  const failures = await page.evaluate(measure, { root, min: MIN_RATIO, placeholders: true });
  const controls = page.locator(
    `${root} :is(a[href], button, [role="tab"], .tab, .btn):visible:not(:disabled, [aria-disabled="true"])`,
  );
  const count = await controls.count();
  for (let i = 0; i < count; i++) {
    const control = controls.nth(i);
    if (!(await control.isVisible())) continue;
    const handle = await control.elementHandle();
    if (!handle) continue;
    const hovered = await handle.hover({ timeout: 2_000 }).then(
      () => true,
      () => false,
    );
    if (!hovered) {
      const name = await handle.evaluate((el) =>
        (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 60),
      );
      test.info().annotations.push({ type: 'not hovered', description: name });
      console.warn(`not hovered, so not measured as hovered: ${name}`);
      continue;
    }
    const found = await handle.evaluate((el, args) => {
      el.setAttribute('data-contrast-hovered', '');
      return (window as unknown as { __measure: typeof measure }).__measure({
        root: '[data-contrast-hovered]',
        min: args.min,
        placeholders: false,
      });
    }, { min: MIN_RATIO });
    await handle.evaluate((el) => el.removeAttribute('data-contrast-hovered'));
    failures.push(...found.map((f) => ({ ...f, what: `hovered ${f.what}` })));
  }
  await page.mouse.move(0, 0);
  return failures;
}

/** exposeMeasure puts measure on window so a hovered element can call it. */
async function exposeMeasure(page: Page): Promise<void> {
  await page.addInitScript(`window.__measure = ${measure.toString()};`);
}

for (const theme of THEMES) {
  test.describe(`Contrast in ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      test.setTimeout(120_000);
      await useTheme(page, theme);
      await exposeMeasure(page);
    });

    for (const route of SIGNED_IN_SCREENS) {
      test(`${route} text, hovered controls and placeholders reach ${MIN_RATIO}`, async ({ page }) => {
        await signIn(page);
        await goTo(page, route);
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        expect(await check(page)).toEqual([]);
      });
    }

    for (const route of SIGNED_OUT_SCREENS) {
      test(`${route} text, hovered controls and placeholders reach ${MIN_RATIO}`, async ({ page }) => {
        await installDefaultApiMocks(page);
        await mockLoginCapabilities(page);
        await page.goto(`/#${route}`);
        await page.waitForLoadState('networkidle');
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        expect(await check(page)).toEqual([]);
      });
    }

    for (const route of TABBED_SCREENS) {
      test(`${route} marks the selected tab by more than its text colour`, async ({ page }) => {
        await signIn(page);
        await goTo(page, route);
        await expect(page.locator('.tabs, [role="tablist"]').first()).toBeVisible();
        expect(await page.evaluate(tabMarkers)).toEqual([]);
      });
    }

    test('info toast reaches the ratio', async ({ page }) => {
      await signIn(page);
      await goTo(page, '/dashboard');
      await page.getByRole('button', { name: 'Sign out' }).click();
      const toast = page.getByText('Signed out.');
      await expect(toast).toBeVisible();
      expect(await check(page)).toEqual([]);
    });

    test('success toast reaches the ratio', async ({ page }) => {
      await signIn(page);
      await mockOnce(page, 'POST', '/api/v1/pin/so/change', { message: 'changed' });
      await goTo(page, '/pin');
      await page.getByLabel('Current SO PIN').fill('old-so');
      await page.getByLabel('New SO PIN').fill('new-so');
      await page.getByRole('button', { name: 'Change SO PIN' }).click();
      await expect(page.getByText('SO PIN changed.')).toBeVisible();
      expect(await check(page)).toEqual([]);
    });

    test('error toast and alert reach the ratio', async ({ page }) => {
      await signIn(page);
      await mockError(page, 'POST', '/api/v1/pin/so/change', 500, 'PIN change refused');
      await goTo(page, '/pin');
      await page.getByLabel('Current SO PIN').fill('old-so');
      await page.getByLabel('New SO PIN').fill('new-so');
      await page.getByRole('button', { name: 'Change SO PIN' }).click();
      await expect(page.getByText('PIN change refused').first()).toBeVisible();
      expect(await check(page)).toEqual([]);
    });
  });
}
