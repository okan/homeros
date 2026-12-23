import { test, expect } from './fixtures/base';

test.describe('Settings', () => {
  test('can open and close settings modal', async ({ page }) => {
    await page.goto('/');

    await page.getByTitle('Settings').click();

    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Theme' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Data' })).toBeVisible();

    await page.getByLabel('Close modal').click();

    await expect(page.getByRole('dialog')).not.toBeVisible();
  });

  test('can select a preset theme', async ({ page }) => {
    await page.goto('/');

    await page.getByTitle('Settings').click();

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'stone');

    await page.getByRole('radio', { name: 'Midnight' }).click();

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'midnight');
    await expect(page.getByRole('radio', { name: 'Midnight' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  test('theme persists across reload', async ({ page }) => {
    await page.goto('/');

    await page.getByTitle('Settings').click();
    await page.getByRole('radio', { name: 'Ocean' }).click();

    await page.reload();

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'ocean');
  });

  test('migrates legacy dark mode preference to midnight theme', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'homeros-theme',
        JSON.stringify({ state: { isDarkMode: true }, version: 0 }),
      );
    });

    await page.goto('/');

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'midnight');
  });

  test('can switch toolbar to icon-only mode', async ({ page }) => {
    await page.goto('/');

    const toolbar = page.getByRole('toolbar', { name: 'Toolbar' });
    await expect(toolbar.getByText('TODOs')).toBeVisible();

    await page.getByTitle('Settings').click();
    await page.getByRole('tab', { name: 'Toolbar' }).click();
    await page.getByRole('button', { name: 'Icon only' }).click();
    await page.getByLabel('Close modal').click();

    await expect(toolbar.getByText('TODOs')).not.toBeVisible();
    await expect(toolbar.getByTitle('TODOs (⌘T)')).toBeVisible();
  });

  test('can hide a toolbar button', async ({ page }) => {
    await page.goto('/');

    const toolbar = page.getByRole('toolbar', { name: 'Toolbar' });
    await expect(toolbar.getByTitle('Search (⌘K)')).toBeVisible();

    await page.getByTitle('Settings').click();
    await page.getByRole('tab', { name: 'Toolbar' }).click();
    await page.getByRole('checkbox', { name: 'Search' }).uncheck();
    await page.getByLabel('Close modal').click();

    await expect(toolbar.getByTitle('Search (⌘K)')).not.toBeVisible();
    await expect(toolbar.getByTitle('Settings')).toBeVisible();
  });

  test('shows current data summary', async ({ page }) => {
    await page.goto('/');

    await page.getByTitle('Settings').click();
    await page.getByRole('tab', { name: 'Data' }).click();

    await expect(page.getByText(/Current data:/)).toBeVisible();
  });

  test('hides snippet backup note when snippets are disabled', async ({ page }) => {
    await page.goto('/');

    await page.getByTitle('Settings').click();
    await page.getByRole('tab', { name: 'Data' }).click();

    await expect(page.getByText('Snippets are not included in backups.')).not.toBeVisible();
  });

  test.describe('with snippets enabled', () => {
    test.use({
      storageOverride: {
        homeros_onboarding_completed: true,
        homeros_snippet_settings: { enabled: true },
      },
    });

    test('shows snippet backup note', async ({ page }) => {
      await page.goto('/');

      await page.getByTitle('Settings').click();
      await page.getByRole('tab', { name: 'Data' }).click();

      await expect(page.getByText('Snippets are not included in backups.')).toBeVisible();
    });
  });

  test('shows export button', async ({ page }) => {
    await page.goto('/');

    await page.getByTitle('Settings').click();
    await page.getByRole('tab', { name: 'Data' }).click();

    await expect(page.getByText('Export All Data')).toBeVisible();
  });

  test('shows import option', async ({ page }) => {
    await page.goto('/');

    await page.getByTitle('Settings').click();
    await page.getByRole('tab', { name: 'Data' }).click();

    await expect(page.getByText('Import Data')).toBeVisible();
  });

  test('imports a backup and says which links it left out', async ({ page }) => {
    await page.goto('/');

    await page.getByTitle('Settings').click();
    await page.getByRole('tab', { name: 'Data' }).click();

    const backup = {
      version: 1,
      exportedAt: '2026-01-01T00:00:00.000Z',
      data: {
        bookmarks: [
          {
            id: 's1',
            name: 'Imported',
            icon: 'Folder',
            order: 0,
            links: [
              { id: 'l1', title: 'Kept link', url: 'https://example.com/', order: 0 },
              { id: 'l2', title: 'Old mail link', url: 'mailto:someone@example.com', order: 1 },
            ],
          },
        ],
        todos: [],
        habits: [],
      },
    };
    await page.locator('input[type="file"]').setInputFiles({
      name: 'homeros-backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(backup)),
    });

    await expect(page.getByText('1 slots with 1 links')).toBeVisible();
    await expect(page.getByText(/1 link left out/)).toBeVisible();

    await page.getByRole('button', { name: 'Import', exact: true }).click();
    await expect(page.getByText('Import successful!')).toBeVisible();
    await page.getByRole('button', { name: 'Done' }).click();

    await expect(page.getByText('Kept link')).toBeVisible();
    await expect(page.getByText('Old mail link')).toHaveCount(0);
  });

  test('can toggle snippets feature', async ({ page }) => {
    await page.goto('/');

    await page.getByTitle('Settings').click();
    await page.getByRole('tab', { name: 'Features' }).click();

    await expect(page.getByText('Text Snippets')).toBeVisible();

    await page.getByText('Text Snippets').locator('..').locator('..').click();

    await page.getByLabel('Close modal').click();

    await expect(page.getByText('Snippets')).toBeVisible();
  });
});
