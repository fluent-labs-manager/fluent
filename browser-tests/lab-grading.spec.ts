import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
type LabsApi = typeof import('../src/api/labs/LabsApi.ts');

test('просмотр кода, скачивание, принятие и результат у студента', async ({
  page,
}) => {
  const content =
    '<script>document.body.dataset.executed = "yes"</script>\nprint(42)';
  await page.goto('/courses/1/labs/102?role=student');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'answer.py',
    mimeType: 'text/plain',
    buffer: Buffer.from(content),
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
  await page
    .getByRole('link')
    .filter({ hasText: 'Создание пользовательских интерфейсов' })
    .click();
  await expect(page.getByText('answer.py', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'История сдач' }),
  ).toContainText('Отклонено');
  await page.getByRole('button', { name: 'Просмотреть файл' }).click();
  await expect(page.locator('.file-code')).toHaveText(content);
  expect(
    await page.evaluate(() => document.body.dataset.executed),
  ).toBeUndefined();
  await page.screenshot({
    path: test.info().outputPath('grading-preview.png'),
    animations: 'disabled',
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Закрыть просмотр' }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Скачать файл', exact: true }).click();
  const downloaded = await downloadPromise;
  expect(downloaded.suggestedFilename()).toBe('answer.py');
  expect(await readFile(await downloaded.path(), 'utf8')).toBe(content);
  await page.getByLabel('Итоговый балл').fill('10');
  await page.getByLabel('Комментарий преподавателя').fill('Работа принята');
  await page.getByRole('button', { name: 'Принять с оценкой' }).click();
  await expect(page).toHaveURL(/\/review-queue$/);
  await expect(
    page
      .locator('.student-item')
      .filter({ hasText: 'Создание пользовательских интерфейсов' }),
  ).toHaveCount(0);
  await page.goto('/courses/1/labs/102?role=student');
  await expect(page.getByRole('region', { name: 'Файлы' })).toContainText(
    'Сдано',
  );
  await expect(page.getByRole('region', { name: 'История' })).toContainText(
    'Работа принята',
  );
});

test('возврат с комментарием и повторная сдача создают новую попытку', async ({
  page,
}) => {
  await page.goto('/grading/2021?role=teacher');
  await page.getByRole('button', { name: 'Вернуть на доработку' }).click();
  await expect(page.getByText('Укажите причину возврата')).toBeVisible();
  await page
    .getByLabel('Комментарий преподавателя')
    .fill('Добавьте график сходимости');
  await page.getByRole('button', { name: 'Вернуть на доработку' }).click();
  await expect(page).toHaveURL(/\/review-queue$/);
  await expect(
    page.getByText('Нет работ на проверке', { exact: true }),
  ).toBeVisible();
  await page.goto('/courses/2/labs/202?role=student');
  await expect(page.getByRole('region', { name: 'История' })).toContainText(
    'Добавьте график сходимости',
  );
  await page.locator('input[type="file"]').setInputFiles({
    name: 'fixed.py',
    mimeType: 'text/plain',
    buffer: Buffer.from('print("fixed")'),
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
  await page.locator('.student-item').click();
  await expect(page.getByText('fixed.py', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'История сдач' }),
  ).toContainText('Добавьте график сходимости');
  await expect(page).not.toHaveURL(/\/grading\/2021$/);
});

test('ошибка сохранения сохраняет форму, повтор меняет решение один раз', async ({
  page,
}) => {
  await page.goto('/grading/2021?role=teacher&mock=review-error');
  await page.getByLabel('Итоговый балл').fill('8.5');
  await page
    .getByLabel('Комментарий преподавателя')
    .fill('Сохранить этот комментарий');
  await page.getByRole('button', { name: 'Принять с оценкой' }).click();
  await expect(
    page.getByText('Не удалось сохранить решение. Повторите запрос.'),
  ).toBeVisible();
  await expect(page.getByLabel('Итоговый балл')).toHaveValue('8.5');
  await expect(page.getByLabel('Комментарий преподавателя')).toHaveValue(
    'Сохранить этот комментарий',
  );
  const pending = await page.evaluate(async () => {
    const path = '/src/api/labs/LabsApi.ts';
    const api = (await import(path)) as LabsApi;
    return api.getLabReviewStub(2021);
  });
  expect(pending.attempt.result).toBe('pending');
  await page.getByRole('button', { name: 'Повторить сохранение' }).click();
  await expect(page).toHaveURL(/\/review-queue$/);
  await expect(
    page.getByText('Нет работ на проверке', { exact: true }),
  ).toBeVisible();
  await page.goto('/grading/2021?role=teacher');
  await expect(
    page.getByText(
      'Эта попытка уже проверена. Выберите актуальную работу в очереди.',
    ),
  ).toBeVisible();
  expect(
    await page.evaluate(async () => {
      const path = '/src/api/labs/LabsApi.ts';
      const api = (await import(path)) as LabsApi;
      return (await api.getLabReviewStub(2021)).attempt;
    }),
  ).toMatchObject({
    result: 'accepted',
    grade: 8.5,
    teacherComment: 'Сохранить этот комментарий',
  });
});

test('решение из другой вкладки запрещает устаревшую проверку', async ({
  page,
  context,
}) => {
  await page.goto('/grading/2021?role=teacher');
  await expect(page.getByLabel('Итоговый балл')).toBeVisible();
  const other = await context.newPage();
  await other.goto('/grading/2021?role=teacher');
  await other.getByLabel('Итоговый балл').fill('9');
  await other.getByRole('button', { name: 'Принять с оценкой' }).click();
  await expect(other).toHaveURL(/\/review-queue$/);
  await page.getByLabel('Комментарий преподавателя').fill('Устаревшее решение');
  await page.getByRole('button', { name: 'Вернуть на доработку' }).click();
  await expect(
    page.getByText('Попытка уже проверена или устарела'),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Вернуть на доработку' }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Обновить работу' }).click();
  await expect(
    page.getByText(
      'Эта попытка уже проверена. Выберите актуальную работу в очереди.',
    ),
  ).toBeVisible();
});

test('PDF открывается, ZIP доступен для скачивания', async ({ page }) => {
  await page.goto('/auth');
  const id = await page.evaluate(async () => {
    const path = '/src/api/labs/LabsApi.ts';
    const api = (await import(path)) as LabsApi;
    const pdf = await api.getLabAttemptFileStub(1011);
    const sent = await api.submitLabAttemptStub(
      1,
      102,
      new File([pdf], 'report.pdf', { type: 'application/pdf' }),
      null,
    );
    return sent.attempts.at(-1)?.id ?? -1;
  });
  await page.goto(`/grading/${String(id)}?role=teacher`);
  await page.getByRole('button', { name: 'Просмотреть файл' }).click();
  await expect(page.locator('iframe[title="Отчёт студента"]')).toHaveAttribute(
    'src',
    /^blob:/,
  );
  await page.getByRole('button', { name: 'Закрыть просмотр' }).click();
  await expect(page.locator('iframe')).toHaveCount(0);
  await page.getByLabel('Комментарий преподавателя').fill('Нужен архив');
  await page.getByRole('button', { name: 'Вернуть на доработку' }).click();
  await expect(page).toHaveURL(/\/review-queue$/);
  const zipId = await page.evaluate(async () => {
    const path = '/src/api/labs/LabsApi.ts';
    const api = (await import(path)) as LabsApi;
    const sent = await api.submitLabAttemptStub(
      1,
      102,
      new File(['archive'], 'report.zip', { type: 'application/zip' }),
      null,
    );
    return sent.attempts.at(-1)?.id ?? -1;
  });
  await page.goto(`/grading/${String(zipId)}?role=teacher`);
  await page.getByRole('button', { name: 'Просмотреть файл' }).click();
  await expect(
    page.getByText(
      'Для этого формата предпросмотр недоступен. Скачайте файл, чтобы открыть его.',
    ),
  ).toBeVisible();
});
