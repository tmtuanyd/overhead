import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Page } from '@playwright/test';

/** A fixed moment close to the snapshot, so the expected passes never change. */
const EVENING = '2026-12-22T17:00:00Z';

/** Fails the test on any error in the console, unless the test expects one and clears it. */
const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') problems.push(message.text());
      });
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

const isPhone = (page: Page): boolean => (page.viewportSize()?.width ?? 0) < 1024;

test('find a satellite, choose a place, and watch a pass', async ({ page }) => {
  await page.goto(`/?t=${EVENING}`);
  await expect(page.getByText(/^1\d,\d{3} satellites, at the time you chose/)).toBeVisible();
  await expect(page.getByText(/Saved data from 22 Dec 2026/).first()).toBeVisible();
  await expect(page.getByText(/^Not live/)).toBeVisible();

  if (isPhone(page)) await page.getByRole('button', { name: 'Explore' }).click();
  await page.getByRole('combobox', { name: 'Find a satellite' }).fill('hubble');
  await page.getByRole('option', { name: /Hubble Space Telescope/ }).click();
  const details = page.getByRole('article', { name: 'HST' });
  await expect(details.getByText(/^4\d\d km$/).first()).toBeVisible();
  await expect(page).toHaveURL(/sat=20580&t=2026-12-22T17:0/);
  await details.getByRole('button', { name: 'Close details' }).click();
  await expect(page).not.toHaveURL(/sat=/);

  await page.getByRole('button', { name: 'Over you' }).click();
  await page.getByRole('combobox', { name: 'Choose a place' }).fill('london');
  await page.getByRole('option', { name: /London.*United Kingdom/ }).click();
  await expect(page.getByRole('heading', { name: 'Tonight over London' })).toBeVisible();
  const first = page.locator('button[aria-expanded]', { hasText: /High|straight up/ }).first();
  await first.click();
  await expect(page.getByText(/Look out from/)).toBeVisible();
  await expect(page.getByRole('img', { name: /^Rises in the/ })).toBeVisible();
  await page.getByRole('button', { name: 'Watch this pass on the globe' }).click();
  await expect(page.getByText('10× speed')).toBeVisible();
  await expect(page).toHaveURL(/sat=\d+&t=/);
  // The visitor's place must never appear in a link they might share.
  expect(page.url().toLowerCase()).not.toMatch(/london|51\.5/);

  await page.getByRole('button', { name: 'Back to live' }).click();
  await expect(page.getByText('Live', { exact: true })).toBeVisible();
});

test('choose a satellite on the globe itself', async ({ page }) => {
  test.skip(isPhone(page), 'Same code path; the phone run covers the layout');
  await page.goto(`/?sat=25544&t=${EVENING}`);
  await expect(page.locator('.label-selected > span')).toBeVisible();
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('article')).toHaveCount(0);
  await page.waitForTimeout(1500); // let the camera and the panel settle

  // The name sits 12 px to the right of the dot, centred on it.
  const name = await page.locator('.label-landmark > span', { hasText: 'Space Station' }).boundingBox();
  if (!name) throw new Error('The station has no label');
  await page.mouse.move(name.x - 12, name.y + name.height / 2);
  await expect(page.locator('.label-hovered')).toContainText(/4[12]\d km up at 7\.\d km\/s, low orbit/);
  await page.mouse.down();
  await page.mouse.up();
  // Visiting craft are docked, so whichever of them is picked is in the same place.
  await expect(page.getByRole('article')).toContainText(/4[12]\d km/);
});

test('warns when the time is too far from the data', async ({ page }) => {
  await page.goto('/?t=2027-06-01T00:00:00Z');
  await expect(page.getByText(/Too far for reliable positions/)).toBeVisible();
});

test('still lists passes without WebGL', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto(`/?t=${EVENING}`);
  await expect(page.getByText('The 3D globe can’t run here')).toBeVisible();
  if (isPhone(page)) await page.getByRole('button', { name: 'Over you' }).click();
  await page.getByRole('button', { name: 'Sydney' }).click();
  await expect(page.getByRole('heading', { name: 'Tonight over Sydney' })).toBeVisible();
});

test('explains a failure to load, and recovers', async ({ page, problems }) => {
  await page.route('/api/elements', (route) => route.fulfill({ status: 503, body: '{}' }), { times: 1 });
  await page.goto('/');
  await expect(page.getByText(/orbital data could not be loaded/)).toBeVisible();
  problems.splice(0);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText(/satellites, where they are right now/)).toBeVisible();
});

test('has no accessibility faults that axe can find', async ({ page }) => {
  await page.goto(`/?sat=20580&t=${EVENING}`);
  await expect(page.getByText(/^1\d,\d{3} satellites/)).toBeVisible();
  const withDetails = await new AxeBuilder({ page }).analyze();
  expect(withDetails.violations).toEqual([]);

  await page.getByRole('button', { name: 'Over you' }).click();
  await page.getByRole('button', { name: 'Sydney' }).click();
  await expect(page.getByRole('heading', { name: 'Tonight over Sydney' })).toBeVisible();
  const withPasses = await new AxeBuilder({ page }).analyze();
  expect(withPasses.violations).toEqual([]);
});
