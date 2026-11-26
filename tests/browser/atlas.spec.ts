import { expect, test } from '@playwright/test';

test('search finds a mineral and the lens and language switches preserve its identity', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Поиск по названию' }).fill('Примерит');
  await page.getByRole('option', { name: /Примерит/ }).click();
  await expect(page.getByRole('heading', { name: 'Примерит', exact: true })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Минералогический адрес' })).toContainText('Тестовый подраздел');
  await expect(page.locator('.ma-stage')).toHaveAttribute('data-camera-focus', 'exampleite');
  for (const [button, mode] of [['Дерево', 'tree'], ['Вселенная', 'universe'], ['Глобус', 'globe'], ['Карта', 'map']]) {
    await page.getByRole('button', { name: button, exact: true }).click();
    await expect(page.locator('.ma-stage')).toHaveAttribute('data-mode', mode!);
    await expect(page.getByRole('heading', { name: 'Примерит', exact: true })).toBeVisible();
  }
  await page.getByRole('combobox', { name: 'Система координат' }).selectOption('ima');
  await expect(page.getByRole('navigation', { name: 'Минералогический адрес' })).toContainText('Тестовая подгруппа');
  await page.getByRole('button', { name: 'English', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Exampleite', exact: true })).toBeVisible();
  await expect(page.locator('.ma-stage')).toHaveAttribute('data-camera-focus', 'exampleite');
});

test('a point can be selected directly and zooming reveals the next address level', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const stage = page.locator('.ma-stage');
  await expect(stage.locator('canvas')).toBeVisible();
  await stage.getByRole('button', { name: /Тестовый класс/ }).click();
  const address = page.getByRole('navigation', { name: 'Минералогический адрес' });
  await expect(address).toContainText('Тестовый класс');
  const plus = page.getByRole('button', { name: 'Приблизить', exact: true });
  await plus.click();
  await plus.click();
  await plus.click();
  await expect(address).toContainText('Тестовый раздел');
});

test('scientific relationships expose their explicitly linked minerals', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Поиск по названию' }).fill('Примерит');
  await page.getByRole('option', { name: /Примерит/ }).click();
  await page.getByRole('button', { name: 'Научные связи', exact: true }).click();
  await page.getByRole('button', { name: /Тестовый ряд/ }).click();
  await page.getByRole('button', { name: /Образцит/ }).last().click();
  await expect(page.getByRole('heading', { name: 'Образцит', exact: true })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Минералогический адрес' })).toContainText('Без позиции');
});

test('wheel zoom also drills down while the pointer is over a scene label', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const label = page.locator('.ma-stage').getByRole('button', { name: /Тестовый класс/ });
  await label.hover();
  await page.mouse.wheel(0, -650);
  await expect(page.getByRole('navigation', { name: 'Минералогический адрес' })).toContainText('Тестовый класс');
});

test('zooming into a focused leaf opens its supplied viewer and displays a supplied credited photo', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // Simulate media provided by the host while using the actual search, address and camera.
  await page.route('**/api/mineralia-atlas/v1/detail?*id=sampleite', route => route.fulfill({
    json: {
      photo: { src: '/host-photo.png', alt: 'Тестовое фото', credit: 'Тестовая атрибуция' },
      crystal: { viewerUrl: '/host-structure', cifUrl: '/host-structure.cif' },
    },
  }));
  await page.route('**/host-photo.png', route => route.fulfill({
    contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=', 'base64'),
  }));
  await page.route('**/host-structure', route => route.fulfill({ body: 'Test viewer' }));
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Поиск по названию' }).fill('Образцит');
  await page.getByRole('option', { name: /Образцит/ }).click();
  await expect(page.locator('.ma-stage')).toHaveAttribute('data-camera-focus', 'sampleite');
  await expect(page.getByRole('img', { name: 'Тестовое фото' })).toBeVisible();
  await expect(page.getByText('Тестовая атрибуция')).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
  const plus = page.getByRole('button', { name: 'Приблизить', exact: true });
  await plus.click();
  await plus.click();
  await expect(page.locator('iframe')).toHaveAttribute('src', '/host-structure');
  await expect(page.getByRole('link', { name: 'Скачать CIF' })).toHaveAttribute('href', '/host-structure.cif');
  await expect(page.getByRole('heading', { name: 'Образцит', exact: true })).toBeVisible();
});

test('mobile list navigation works without WebGL or horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const native = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value(this: HTMLCanvasElement, kind: string, ...args: unknown[]) {
        if (kind === 'webgl2') return null;
        return Reflect.apply(native, this, [kind, ...args]);
      },
    });
  });
  await page.goto('/');
  await expect(page.getByText('3D недоступно. Откройте нужный раздел в списке.')).toBeVisible();
  await page.locator('.ma-panel').getByRole('button', { name: /Тестовый класс/ }).click();
  await expect(page.getByRole('heading', { name: 'Тестовый класс', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('preview endpoint bounds replies and rejects a repeated argument', async ({ request }) => {
  const api = '/api/mineralia-atlas/v1/';
  const overview = await request.get(api + 'overview?locale=ru');
  expect(overview.ok()).toBe(true);
  expect((await overview.json()).pendingCount).toBe(1);
  expect((await request.get(api + 'search?locale=ru&layer=ima&q=a&q=b')).status()).toBe(400);
  const nodes = Array.from({ length: 51 }, (_, index) => 'node-' + index).join('/');
  expect((await request.get(api + 'ima-coverage?locale=ru&group=supergroup-a&nodes=' + nodes)).status()).toBe(400);
});

test('the same IMA group highlights two Strunz cells without moving them and reaches a card with both addresses', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Карта', exact: true }).click();
  const stage = page.locator('.ma-stage');
  await expect(stage).toHaveAttribute('data-mode', 'map');
  const first = stage.locator('[data-node-id="class-a"]');
  const second = stage.locator('[data-node-id="class-b"]');
  await expect(first).toBeVisible();
  await expect(second).toBeVisible();
  const formerPosition = await first.getAttribute('style');
  await page.getByRole('button', { name: 'Подсветка IMA', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Группа IMA или минерал' }).fill('Примерит');
  await page.getByRole('button', { name: /Тестовая супергруппа/ }).click();
  await expect(first).toHaveAttribute('data-ima-count', '1');
  await expect(second).toHaveAttribute('data-ima-count', '1');
  await expect(first).toHaveAttribute('style', formerPosition!);
  await expect(stage.locator('[data-node-id="@unplaced"]')).toHaveAttribute('data-ima-count', '0');
  await second.click();
  await expect(stage.locator('[data-node-id="crossite"]')).toHaveAttribute('data-ima-member', 'true');
  await page.locator('.ma-panel').getByRole('button', { name: /Перекрёстит/ }).click();
  const addresses = page.getByRole('region', { name: 'Адреса минерала' });
  await expect(addresses).toContainText('Второй класс');
  await expect(addresses).toContainText('Тестовая подгруппа');
  const subgroup = addresses.getByRole('button', { name: 'Тестовая подгруппа' });
  await subgroup.click();
  await expect(subgroup).toHaveAttribute('aria-pressed', 'true');
  await expect(stage).toHaveAttribute('data-camera-focus', 'crossite');
  await page.getByRole('button', { name: 'Снять подсветку IMA', exact: true }).click();
  await expect(stage.locator('[data-node-id="crossite"]')).not.toHaveAttribute('data-ima-member', 'true');
});

test('the default tree keeps ten main branches and opens the full class to group to mineral route', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const stage = page.locator('.ma-stage');
  const list = page.locator('.ma-branch');
  await expect(stage).toHaveAttribute('data-mode', 'tree');
  await expect(stage.locator('.ma-node[data-kind="class"]')).toHaveCount(10);
  for (const [label, child, parent] of [
    ['Тестовый класс', 'division-a', 'class-a'],
    ['Тестовый раздел', 'subdivision-a', 'division-a'],
    ['Тестовый подраздел', 'subgroup-a', 'subdivision-a'],
    ['Тестовая подгруппа', 'exampleite', 'subgroup-a'],
  ] as const) {
    await list.getByRole('button', { name: new RegExp(label) }).click();
    await expect(stage.locator('[data-node-id="' + child + '"]')).toHaveAttribute('data-tree-parent', parent);
  }
  await list.getByRole('button', { name: /Примерит/ }).click();
  await expect(page.getByRole('heading', { name: 'Примерит', exact: true })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Минералогический адрес' })).toContainText('Тестовая подгруппа');
  const addresses = page.getByRole('region', { name: 'Адреса минерала' });
  await expect(addresses).toContainText('1.AA.01');
  await expect(addresses).toContainText('Тестовая подгруппа');
  await expect(stage.locator('.ma-node[data-kind="class"]')).toHaveCount(10);
});

for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 620 }]) {
  test(`all ten tree labels are reachable above the camera controls at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const stage = page.locator('.ma-stage');
    const labels = stage.locator('.ma-node[data-kind="class"][data-visible="true"]');
    await expect(labels).toHaveCount(10);
    const camera = await stage.locator('.ma-camera').boundingBox();
    expect(camera).not.toBeNull();
    const labelBottoms = await labels.evaluateAll(elements => elements.map(label => label.getBoundingClientRect().bottom));
    expect(Math.max(...labelBottoms)).toBeLessThan(camera!.y);
    const name = await labels.last().getAttribute('title');
    await labels.last().click();
    await expect(page.getByRole('navigation', { name: 'Минералогический адрес' })).toContainText(name!);
  });
}
