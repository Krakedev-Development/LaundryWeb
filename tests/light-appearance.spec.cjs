const { test, expect } = require('./support/fixtures.cjs');
test('el mapa operativo permanece claro con sistema oscuro y preferencia anterior guardada', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => localStorage.setItem('lw_map_theme_v1', 'tactical'));
  await page.goto('/logistics/map');
  await expect(page.getByRole('region', { name: 'Filtros del mapa' })).toBeVisible({ timeout: 60000 });
  await expect(page.getByRole('button', { name: /Modo Táctico|Modo Claro|Táctico/, exact: true })).toHaveCount(0);
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('lw_map_theme_v1'))).toBeNull();
  await expect(page.getByRole('combobox', { name: 'Zona', exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/light-operational-map.png' });
});
