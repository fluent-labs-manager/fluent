import { test, expect } from '@playwright/test';
type LabsApi = typeof import('../src/api/labs/LabsApi.ts');

test('сдача студента появляется в очереди, фильтр ведёт к выбранной попытке', async ({
  page,
}) => {
  await page.goto('/courses/1/labs/102?role=student');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'new.py',
    mimeType: 'text/plain',
    buffer: Buffer.from('print(42)'),
  });
  await page
    .getByRole('button', { name: 'Отправить работу на проверку' })
    .click();
  await expect(
    page
      .getByRole('region', { name: 'Файлы' })
      .getByText('На проверке', { exact: true }),
  ).toBeVisible();
  await page.goto('/review-queue?role=teacher');
  await expect(
    page.getByRole('heading', { name: 'Очередь проверок' }),
  ).toBeVisible();
  await expect(page.locator('.student-item')).toHaveCount(2);
  await page.getByRole('combobox', { name: 'Дисциплина' }).click();
  await page
    .getByRole('option', { name: 'Разработка веб-приложений', exact: true })
    .click();
  await expect(page.locator('.student-item')).toHaveCount(1);
  await expect(page.locator('.p-select-overlay')).toHaveCount(0);
  await expect(page.locator('.student-item')).toContainText(
    'Создание пользовательских интерфейсов',
  );
  await page.screenshot({
    path: test.info().outputPath('queue.png'),
    animations: 'disabled',
    fullPage: true,
  });
  await page.locator('.student-item').focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/grading\/\d+$/);
  await expect(page.locator('.student-name')).toHaveText('Горелова Ульяна');
  await expect(page.locator('.course-title')).toContainText(
    'Создание пользовательских интерфейсов',
  );
  await expect(page.getByText('new.py', { exact: true })).toBeVisible();
  await expect(page.locator('.grade-input')).toHaveAttribute('max', '10');
});

test('пустая очередь и ошибка с успешным повтором', async ({ page }) => {
  await page.goto('/review-queue?role=teacher&mock=empty');
  await expect(
    page.getByText('Нет работ на проверке', { exact: true }),
  ).toBeVisible();
  await page.goto('/review-queue?role=teacher&mock=error');
  await expect(
    page.getByText('Не удалось загрузить очередь: Сервис временно недоступен'),
  ).toBeVisible();
  await page.evaluate(() => {
    window.history.replaceState(null, '', '/review-queue?role=teacher');
  });
  await page.getByRole('button', { name: 'Повторить загрузку' }).click();
  await expect(page.locator('.student-item')).toHaveCount(1);
});

test('прямые ссылки: роль студента, отсутствующая и уже проверенная попытка', async ({
  page,
}) => {
  for (const path of [
    '/review-queue?role=student',
    '/grading/2021?role=student',
  ]) {
    await page.goto(path);
    await expect(
      page.getByRole('heading', { name: 'Панель учебы', exact: true }),
    ).toBeVisible();
    await expect(page.locator('.student-item')).toHaveCount(0);
    await expect(page.locator('.grading-workspace')).toHaveCount(0);
  }
  await page.goto('/grading?role=teacher');
  await expect(
    page.getByRole('heading', { name: 'История проверок' }),
  ).toBeVisible();
  await page.goto('/grading/999999?role=teacher');
  await expect(page.getByText('Попытка не найдена')).toBeVisible();
  await expect(page.locator('.grading-workspace')).toHaveCount(0);
  await page.evaluate(async () => {
    const path = '/src/api/labs/LabsApi.ts';
    const api = (await import(path)) as LabsApi;
    await api.saveLabReviewStub(2021, {
      result: 'accepted',
      grade: 8,
      comment: null,
    });
  });
  await page.goto('/grading/2021?role=teacher');
  await expect(
    page.getByText('Сохранённая проверка', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Принять с оценкой' }),
  ).toHaveCount(0);
});
