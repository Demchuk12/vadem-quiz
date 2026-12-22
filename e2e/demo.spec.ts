import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('a visitor plays the demo alone: the host in one tab, a player in another', async ({
  page,
}) => {
  await page.goto('/join');
  await page.getByRole('button', { name: 'Спробувати демо' }).click();
  await page.waitForURL(/\/host\/[A-Z0-9]{5}$/);
  await expect(page.getByRole('note')).toContainText('Це демо');
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);

  const [player] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Відкрити гравця' }).click(),
  ]);
  await expect(player.getByRole('button', { name: 'Спробувати демо' })).toHaveCount(0);
  await player.getByLabel('Нікнейм').fill('Гість');
  await player.getByRole('button', { name: 'Приєднатися' }).click();
  await player.waitForURL(/\/play\//);

  await page.getByRole('button', { name: 'Почати гру' }).click();
  const tile = page.getByRole('group', { name: 'Географія' }).getByRole('button', { name: '200' });
  await tile.click();
  await expect(player.getByText('Найвища гора України?')).toBeVisible();
  await page.getByRole('button', { name: 'Відкрити відповіді' }).click();
  const buzzer = player.locator('button.vd-buzzer');
  await expect(buzzer).toHaveAttribute('data-state', 'ready');
  await buzzer.click({ force: true });
  await page.getByRole('button', { name: 'Правильно', exact: true }).click();
  await expect(player.getByLabel('Ваш рахунок')).toHaveText('200');

  // Another demo in this browser is a new room with the same quiz.
  await page.goto('/join');
  await page.getByRole('button', { name: 'Спробувати демо' }).click();
  await page.waitForURL(/\/host\/[A-Z0-9]{5}$/);
  await page.goto('/quizzes');
  await expect(page.getByRole('listitem').filter({ hasText: 'Демо: трохи про все' })).toHaveCount(
    1,
  );
});
