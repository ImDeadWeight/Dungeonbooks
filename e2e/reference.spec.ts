import { expect, test } from '@playwright/test';
import { failOnPageErrors, showTab, startApp } from './support/app';

test("open a spell from an SRD creature's stat block", async ({ page }) => {
  const noErrors = failOnPageErrors(page);
  await startApp(page, { tab: 'encounters' });
  await showTab(page, 'Encounters');
  await page.getByRole('button', { name: 'Characters' }).click();
  await page.getByRole('button', { name: 'From the SRD' }).click();
  await page.locator('.compendium').getByPlaceholder('Search by name').fill('mage');
  const mage = page.locator('.compendium-row').filter({ has: page.locator('.name', { hasText: /^Mage$/ }) });
  await mage.getByTitle('Show stat block').click();

  // Every spell in the Spellcasting entry links; the entry's own name doesn't.
  await mage.locator('button.ref-link', { hasText: /^fireball$/ }).click();
  const popup = page.locator('.modal', { has: page.locator('.reference-popup') });
  await expect(popup).toContainText('3rd-level evocation');
  await expect(popup).toContainText('8d6 fire damage');
  await expect(mage.locator('button.ref-link', { hasText: /^Spellcasting$/ })).toHaveCount(0);
  noErrors();
});

test('look up a class feature with Ctrl+K and add a custom spell', async ({ page }) => {
  const noErrors = failOnPageErrors(page);
  await startApp(page, { tab: 'encounters' });
  await showTab(page, 'Encounters');
  await page.keyboard.press('Control+k');
  const library = page.locator('.reference-library');
  await library.getByRole('tab', { name: /Class features/ }).click();
  await library.getByPlaceholder('Find a class feature…').fill('sneak attack');
  // Typing a name exactly opens it.
  await expect(library).toContainText('Rogue 1');
  await expect(library).toContainText('strike subtly');

  await library.getByRole('tab', { name: /Spells/ }).click();
  await library.getByRole('button', { name: 'New spell' }).click();
  await page.locator('.reference-editor').getByLabel('Name').fill('Hex Bolt');
  await page.getByRole('button', { name: /^Save/ }).click();
  await library.getByPlaceholder('Find a spell or cantrip…').fill('hex bolt');
  await expect(library.locator('.reference-list')).toContainText('Hex Bolt');
  noErrors();
});
