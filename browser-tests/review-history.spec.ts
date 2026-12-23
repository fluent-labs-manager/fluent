import { test, expect } from '@playwright/test';
type LabsApi = typeof import('../src/api/labs/LabsApi.ts');
test('оценка попадает в историю, поиск открывает сохранённую проверку и старую попытку', async ({
  page,
}) => {
  await page.goto('/courses/1/labs/102?role=student');
  await page
    .locator('.lab-submission-page__links')
    .fill('https://github.com/user/repo');
  await page
    .getByRole('button', { name: 'Отправить работу на проверку' })
    .click();
  await expect(
    page.getByRole('button', { name: 'Отозвать работу' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Отозвать работу' }).click();
  await expect(
    page.getByRole('region', { name: 'История', exact: true }),
  ).toContainText('Отозвано');
  await page
    .getByRole('button', { name: 'Отправить работу на проверку' })
    .click();
  await expect(
    page.getByRole('button', { name: 'Отозвать работу' }),
  ).toBeVisible();
  await page.goto('/review-queue?role=teacher');
  await page
    .locator('.student-item')
    .filter({ hasText: 'Создание пользовательских интерфейсов' })
    .click();
  await expect(
    page.getByRole('region', { name: 'История сдач' }),
  ).not.toContainText('Отозвано');
  await page.locator('.question-input').fill('Почему выбран этот алгоритм?');
  await page.getByRole('button', { name: '+ Добавить вопрос...' }).click();
  await page.locator('.question-input').nth(1).fill('Объясните сложность');
  await page.getByLabel('Итоговый балл').fill('0');
  await page
    .getByLabel('Комментарий преподавателя')
    .fill('Принято с нулевой оценкой');
  await page.getByRole('button', { name: 'Принять с оценкой' }).click();
  await expect(page).toHaveURL(/\/review-queue$/);
  await page
    .getByRole('link', { name: 'История проверок', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'История проверок' }),
  ).toBeVisible();
  const search = page.getByRole('searchbox');
  await search.fill('p3322 ГОРЕЛОВА Создание');
  await expect(page.locator('.history-item')).toHaveCount(3);
  await page.screenshot({
    path: test.info().outputPath('history.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await page.locator('.history-item').filter({ hasText: '0,00 / 10' }).click();
  await expect(
    page.getByText('Сохранённая проверка', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Принято с нулевой оценкой', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', {
      name: 'https://github.com/user/repo',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Принять с оценкой' }),
  ).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole('article', { name: 'Вопросы к защите' }),
  ).toContainText('Почему выбран этот алгоритм?');
  await expect(page.locator('.saved-questions li')).toHaveCount(2);
  await expect(
    page.locator('.saved-result.attempt-result--accepted'),
  ).toHaveText('Принято');
  const styles = await page.evaluate(() => {
    const comment = document.querySelector('.saved-feedback h2');
    const title = document.querySelector('.grade-card h2');
    const badge = document.querySelector('.saved-result');
    return {
      commentFont: comment ? getComputedStyle(comment).fontSize : null,
      titleFont: title ? getComputedStyle(title).fontSize : null,
      badgeBackground: badge ? getComputedStyle(badge).backgroundColor : null,
    };
  });
  expect(styles.commentFont).toBe(styles.titleFont);
  expect(styles.badgeBackground).not.toBe('rgba(0, 0, 0, 0)');
  await page.screenshot({
    path: test.info().outputPath('saved-defense.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await expect(
    page.getByText('Итоговый балл: 0,00 / 10', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Назад в историю' }).click();
  await expect(page.getByRole('searchbox')).toHaveValue(
    'p3322 ГОРЕЛОВА Создание',
  );
  await page.getByRole('searchbox').fill('Создание');
  await page.locator('.history-item').filter({ hasText: 'Попытка 2' }).click();
  await expect(
    page.getByText('Возвращено на доработку', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Формы не проверяют ввод, ошибки не показываются.', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.locator('.saved-grade')).toHaveCount(0);
  await expect(
    page.getByRole('region', { name: 'История сдач' }),
  ).not.toContainText('Принято с нулевой оценкой');
});
test('пустая история, ошибка с повтором и доступ только преподавателю', async ({
  page,
}) => {
  await page.goto('/grading?role=student');
  await expect(
    page.getByRole('heading', { name: 'Панель учебы', exact: true }),
  ).toBeVisible();
  await page.goto('/grading?role=teacher&mock=empty');
  await expect(page.getByText('Проверенных работ пока нет')).toBeVisible();
  await page.goto('/grading?role=teacher&mock=error');
  await expect(
    page.getByText('Не удалось загрузить историю: Сервис временно недоступен'),
  ).toBeVisible();
  await page.evaluate(() => {
    window.history.replaceState(null, '', '/grading?role=teacher');
  });
  await page.getByRole('button', { name: 'Повторить загрузку' }).click();
  await expect(page.locator('.history-item').first()).toBeVisible();
  await page.getByRole('searchbox').fill('Неизвестный студент');
  await expect(
    page.getByText('По вашему запросу ничего не найдено'),
  ).toBeVisible();
});
test('история обновляется после решения в другой вкладке и сохраняет поиск', async ({
  page,
  context,
}) => {
  await page.goto('/grading?role=teacher');
  await page.getByRole('searchbox').fill('Нейроинформатика');
  await expect(page.locator('.history-item')).toHaveCount(1);
  const other = await context.newPage();
  await other.goto('/grading/2021?role=teacher');
  await other.locator('.question-input').fill('Объясните градиент');
  await other.getByLabel('Комментарий преподавателя').fill('На доработку');
  await other.getByRole('button', { name: 'Вернуть на доработку' }).click();
  await expect(other).toHaveURL(/\/review-queue$/);
  await page.bringToFront();
  await page.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
  });
  await expect(page.locator('.history-item')).toHaveCount(2);
  await expect(page.getByRole('searchbox')).toHaveValue('Нейроинформатика');
  const history = await page.evaluate(async () => {
    const path = '/src/api/labs/LabsApi.ts';
    const api = (await import(path)) as LabsApi;
    return api.getReviewHistoryStub();
  });
  expect(history[0]).toMatchObject({
    id: 2021,
    result: 'rejected',
    grade: null,
  });
  expect(history[0]?.reviewedAt).toBeTruthy();
  await page
    .locator('.history-item')
    .filter({ hasText: 'Попытка 1' })
    .filter({ hasText: 'ЛР 2' })
    .click();
  await expect(
    page.getByRole('article', { name: 'Вопросы к защите' }),
  ).toContainText('Объясните градиент');
  await expect(
    page.locator('.saved-result.attempt-result--rejected'),
  ).toHaveText('Возвращено на доработку');
});
