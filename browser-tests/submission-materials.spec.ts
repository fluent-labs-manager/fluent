import { test, expect } from '@playwright/test';
test('ссылки без файла, отзыв и повторная сдача сохраняются после перезагрузки', async ({
  page,
}) => {
  await page.goto('/courses/1/labs/102?role=student');
  await page.locator('.lab-submission-page__links').fill('javascript:alert(1)');
  await page
    .getByRole('button', { name: 'Отправить работу на проверку' })
    .click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page
    .locator('.lab-submission-page__links')
    .fill('https://github.com/user/repo');
  await page
    .getByRole('button', { name: 'Отправить работу на проверку' })
    .click();
  await expect(
    page.getByRole('button', { name: 'Отозвать работу' }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Отозвать работу' }).click();
  await expect(
    page.getByRole('region', { name: 'История', exact: true }),
  ).toContainText('Отозвано');
  await expect(page.locator('.lab-submission-page__links')).toHaveValue(
    'https://github.com/user/repo',
  );
  await page
    .locator('.lab-submission-page__links')
    .fill('https://colab.research.google.com/');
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
    page.getByRole('link', {
      name: 'https://colab.research.google.com/',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Скачать файл', exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Просмотреть файл' }),
  ).toHaveCount(0);
  await page.screenshot({
    path: test.info().outputPath('links-review.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await page.getByLabel('Итоговый балл').fill('10');
  await page.getByRole('button', { name: 'Принять с оценкой' }).click();
  await expect(page).toHaveURL(/\/review-queue$/);
  await page.goto('/courses?role=student');
  await expect(
    page
      .locator('.course-card')
      .filter({ hasText: 'Разработка веб-приложений' }),
  ).toContainText('Баллы: 14,2 / 30');
});

type LabsApi = typeof import('../src/api/labs/LabsApi.ts');
test('одновременные отзыв и оценка сохраняют только одно действие', async ({
  page,
}) => {
  await page.goto('/courses/2/labs/202?role=student');
  const result = await page.evaluate(async () => {
    const path = '/src/api/labs/LabsApi.ts';
    const api = (await import(path)) as LabsApi;
    const actions = await Promise.allSettled([
      api.withdrawLabAttemptStub(2, 202, 2021),
      api.saveLabReviewStub(2021, {
        result: 'accepted',
        grade: 9,
        comment: null,
      }),
    ]);
    const review = await api.getLabReviewStub(2021);
    return {
      outcomes: actions.map((action) => action.status),
      attempt: review.attempt.result,
      status: review.lab.status,
    };
  });
  expect(
    result.outcomes.filter((outcome) => outcome === 'fulfilled'),
  ).toHaveLength(1);
  expect(
    result.outcomes.filter((outcome) => outcome === 'rejected'),
  ).toHaveLength(1);
  expect(
    result.attempt === 'withdrawn'
      ? result.status === 'not-submitted'
      : result.attempt === 'accepted' && result.status === 'submitted',
  ).toBe(true);
});
