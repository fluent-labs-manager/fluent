import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
type LabsApi = typeof import('../src/api/labs/LabsApi.ts');

function stat(page: Page, name: string): Locator {
  return page
    .locator('.account-page__stat')
    .filter({ has: page.getByText(name, { exact: true }) })
    .locator('.account-page__stat-value');
}
function courseRow(page: Page, title: string): Locator {
  return page
    .locator('.account-page__course')
    .filter({ hasText: title })
    .locator('.account-page__course-value');
}

test('принятие обновляет карточки, семестр, кабинет студента и ожидания преподавателя', async ({
  page,
}) => {
  await page.goto('/courses?role=student');
  const card = page
    .locator('.course-card')
    .filter({ hasText: 'Разработка веб-приложений' });
  await expect(card).toContainText('1 из 3');
  const id = await page.evaluate(async () => {
    const path = '/src/api/labs/LabsApi.ts';
    const api = (await import(path)) as LabsApi;
    const result = await api.submitLabAttemptStub(
      1,
      102,
      new File(['code'], 'answer.py', { type: 'text/plain' }),
      null,
    );
    return result.attempts.at(-1)?.id ?? -1;
  });
  await page.goto('/account?role=teacher');
  await expect(stat(page, 'Ждут проверки')).toHaveText('2');
  await expect(courseRow(page, 'Разработка веб-приложений')).toHaveText('1');
  await page.goto(`/grading/${String(id)}`);
  await page.getByLabel('Итоговый балл').fill('10');
  await page.getByRole('button', { name: 'Принять с оценкой' }).click();
  await expect(page).toHaveURL(/\/review-queue$/);
  await expect(page.locator('.student-item')).toHaveCount(1);
  await page.goto('/account');
  await expect(stat(page, 'Ждут проверки')).toHaveText('1');
  await expect(courseRow(page, 'Разработка веб-приложений')).toHaveText('0');
  await page.goto('/courses?role=student');
  await expect(card).toContainText('2 из 3');
  await expect(page.locator('.semester-progress__details')).toContainText(
    '8 из 15',
  );
  await expect(card).toContainText('Баллы: 14,2 / 30');
  await page.goto('/account');
  await expect(stat(page, 'Сдано работ')).toHaveText('8 из 15');
  await expect(stat(page, 'Средний балл')).toHaveCount(0);
  await page.goto('/courses/1');
  await expect(
    page.getByText('2 из 3 выполнено', { exact: true }),
  ).toBeVisible();
});

test('возврат и повторная сдача не увеличивают прогресс и баллы', async ({
  page,
}) => {
  await page.goto('/grading/2021?role=teacher');
  await page.getByLabel('Комментарий преподавателя').fill('Нужна доработка');
  await page.getByRole('button', { name: 'Вернуть на доработку' }).click();
  await expect(page).toHaveURL(/\/review-queue$/);
  await page.goto('/account');
  await expect(stat(page, 'Ждут проверки')).toHaveText('0');
  await expect(courseRow(page, 'Нейроинформатика')).toHaveText('0');
  await page.goto('/account?role=student');
  await expect(stat(page, 'Сдано работ')).toHaveText('7 из 15');
  await expect(stat(page, 'Средний балл')).toHaveCount(0);
  await page.goto('/courses/2/labs/202');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'fixed.py',
    mimeType: 'text/plain',
    buffer: Buffer.from('code'),
  });
  await page
    .getByRole('button', { name: 'Отправить работу на проверку' })
    .click();
  await expect(
    page
      .getByRole('region', { name: 'Файлы' })
      .getByText('На проверке', { exact: true }),
  ).toBeVisible();
  await page.goto('/account');
  await expect(stat(page, 'Сдано работ')).toHaveText('7 из 15');
  await expect(stat(page, 'Средний балл')).toHaveCount(0);
  await page.goto('/account?role=teacher');
  await expect(stat(page, 'Ждут проверки')).toHaveText('1');
  await expect(courseRow(page, 'Нейроинформатика')).toHaveText('1');
});

test('открытые вкладки кабинета и работы перечитывают нулевую оценку при возвращении', async ({
  page,
  context,
}) => {
  await page.goto('/account?role=student');
  await expect(stat(page, 'Сдано работ')).toHaveText('7 из 15');
  const lab = await context.newPage();
  await lab.goto('/courses/2/labs/202?role=student');
  await expect(
    lab
      .getByRole('region', { name: 'Файлы' })
      .getByText('На проверке', { exact: true }),
  ).toBeVisible();
  const teacher = await context.newPage();
  await teacher.goto('/grading/2021?role=teacher');
  await teacher.getByLabel('Итоговый балл').fill('0');
  await teacher.getByRole('button', { name: 'Принять с оценкой' }).click();
  await expect(teacher).toHaveURL(/\/review-queue$/);
  await page.bringToFront();
  await page.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
  });
  await expect(stat(page, 'Сдано работ')).toHaveText('8 из 15');
  await expect(stat(page, 'Средний балл')).toHaveCount(0);
  await lab.bringToFront();
  await lab.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
  });
  await expect(lab.getByRole('region', { name: 'Файлы' })).toContainText(
    'Сдано',
  );
  await expect(lab.getByRole('region', { name: 'История' })).toContainText(
    'Принято',
  );
});

test('фоновое обновление сохраняет выбранный файл и комментарий студента', async ({
  page,
  context,
}) => {
  await page.goto('/courses/1/labs/102?role=student');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'draft.py',
    mimeType: 'text/plain',
    buffer: Buffer.from('draft'),
  });
  await page
    .locator('.lab-submission-page__comment')
    .fill('Не потерять черновик');
  const other = await context.newPage();
  await other.goto('/auth');
  await page.bringToFront();
  await page.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
  });
  await expect(page.getByText('draft.py', { exact: true })).toBeVisible();
  await expect(page.locator('.lab-submission-page__comment')).toHaveValue(
    'Не потерять черновик',
  );
  await page
    .getByRole('button', { name: 'Отправить работу на проверку' })
    .click();
  await expect(
    page
      .getByRole('region', { name: 'Файлы' })
      .getByText('На проверке', { exact: true }),
  ).toBeVisible();
});
