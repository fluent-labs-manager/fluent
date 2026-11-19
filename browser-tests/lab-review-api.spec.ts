import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

type LabsApi = typeof import('../src/api/labs/LabsApi.ts');
type Repository = typeof import('../src/mocks/labReviewRepository.ts');
type FileUtils = typeof import('../src/utils/LabFile.ts');

test.beforeEach(async ({ page }) => {
  await page.goto('/auth');
});

test('файл и попытка переживают reload и смену роли, решение сохраняется', async ({
  page,
}) => {
  const attemptId = await page.evaluate(async () => {
    const path = '/src/api/labs/LabsApi.ts';
    const api = (await import(path)) as LabsApi;
    await api.resetLabsMockStub();
    const sent = await api.submitLabAttemptStub(
      1,
      102,
      new File(['print("<script>hi</script>")\n'], 'solution.py', {
        type: 'text/plain',
      }),
      'Новая сдача',
    );
    return sent.attempts.at(-1)?.id ?? -1;
  });
  await page.goto('/auth?role=teacher');
  const result = await page.evaluate(async (id) => {
    const path = '/src/api/labs/LabsApi.ts';
    const api = (await import(path)) as LabsApi;
    const queue = await api.getReviewQueueStub(1);
    const file = await api.getLabAttemptFileStub(id);
    const utilsPath = '/src/utils/LabFile.ts';
    const utils = (await import(utilsPath)) as FileUtils;
    const preview = await utils.createLabFilePreview(file, 'solution.py');
    const review = await api.saveLabReviewStub(id, {
      result: 'accepted',
      grade: 10,
      comment: 'Принято',
    });
    return {
      queue,
      content: await file.text(),
      preview:
        preview?.kind === 'text'
          ? { kind: preview.kind, text: preview.text }
          : null,
      review,
    };
  }, attemptId);
  expect(result.queue.map((item) => item.id)).toContain(attemptId);
  expect(result.queue.every((item) => item.courseId === 1)).toBe(true);
  expect(result.content).toBe('print("<script>hi</script>")\n');
  // Не сериализуем dispose-функцию: проверяем текстовые данные.
  expect(result.preview).toMatchObject({ kind: 'text', text: result.content });
  expect(result.review.lab).toMatchObject({
    status: 'submitted',
    maxGrade: 10,
    grade: 10,
  });
  await page.goto('/auth?role=student');
  const restored = await page.evaluate(async (id) => {
    const path = '/src/api/labs/LabsApi.ts';
    const api = (await import(path)) as LabsApi;
    return {
      review: await api.getLabReviewStub(id),
      queue: await api.getReviewQueueStub(),
    };
  }, attemptId);
  expect(restored.review.attempt).toMatchObject({
    result: 'accepted',
    grade: 10,
    teacherComment: 'Принято',
  });
  expect(restored.queue.map((item) => item.id)).not.toContain(attemptId);
});

test('сбой решения ничего не меняет, повтор и возврат с пересдачей сохраняют историю', async ({
  page,
}) => {
  await page.goto('/auth?mock=review-error');
  const result = await page.evaluate(async () => {
    const path = '/src/api/labs/LabsApi.ts';
    const api = (await import(path)) as LabsApi;
    await api.resetLabsMockStub();
    const before = await api.getLabReviewStub(2021);
    let status = 0;
    try {
      await api.saveLabReviewStub(2021, {
        result: 'rejected',
        comment: 'Исправить',
      });
    } catch (error) {
      status = (error as { status: number }).status;
    }
    const afterFailure = await api.getLabReviewStub(2021);
    await api.saveLabReviewStub(2021, {
      result: 'rejected',
      comment: 'Исправить',
    });
    const sent = await api.submitLabAttemptStub(
      2,
      202,
      new File(['new bytes'], 'new.zip', { type: 'application/zip' }),
      null,
    );
    return { before, afterFailure, status, sent };
  });
  expect(result.status).toBe(500);
  expect(result.afterFailure).toEqual(result.before);
  expect(result.sent.attempts).toHaveLength(2);
  expect(result.sent.attempts[0]).toMatchObject({
    result: 'rejected',
    teacherComment: 'Исправить',
  });
  await page.reload();
  const restored = await page.evaluate(async () => {
    const path = '/src/api/labs/LabsApi.ts';
    const api = (await import(path)) as LabsApi;
    return api.getLabSubmissionStub(2, 202);
  });
  expect(restored.attempts).toEqual(result.sent.attempts);
});

test('две вкладки не перезаписывают решения и не создают двойную сдачу', async ({
  page,
  context,
}) => {
  await page.evaluate(async () => {
    const path = '/src/api/labs/LabsApi.ts';
    const api = (await import(path)) as LabsApi;
    await api.resetLabsMockStub();
  });
  const other = await context.newPage();
  await other.goto('/auth');
  const decisions = await Promise.all(
    [page, other].map((tab) =>
      tab.evaluate(async () => {
        const path = '/src/mocks/labReviewRepository.ts';
        const { labReviewRepository: repository } = (await import(
          path
        )) as Repository;
        try {
          await repository.review(2021, {
            result: 'accepted',
            grade: 7,
            comment: null,
          });
          return 200;
        } catch (error) {
          return (error as { status: number }).status;
        }
      }),
    ),
  );
  expect(decisions.sort()).toEqual([200, 409]);
  const submissions = await Promise.all(
    [page, other].map((tab) =>
      tab.evaluate(async () => {
        const path = '/src/api/labs/LabsApi.ts';
        const api = (await import(path)) as LabsApi;
        try {
          await api.submitLabAttemptStub(
            1,
            102,
            new File(['one'], 'one.py'),
            null,
          );
          return 200;
        } catch (error) {
          return (error as { status: number }).status;
        }
      }),
    ),
  );
  expect(submissions.sort()).toEqual([200, 409]);
  const history = await page.evaluate(async () => {
    const path = '/src/api/labs/LabsApi.ts';
    const api = (await import(path)) as LabsApi;
    return (await api.getLabSubmissionStub(1, 102)).attempts;
  });
  expect(history).toHaveLength(3);
});

test('ошибки записи IndexedDB откатывают и метаданные и файл', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const path = '/src/mocks/labReviewRepository.ts';
    const { labReviewRepository: repository, resetLabReviewFixtures } =
      (await import(path)) as Repository;
    await resetLabReviewFixtures();
    const before = await repository.getLab(1, 102);
    async function fileKeys(): Promise<IDBValidKey[]> {
      const db = await new Promise<IDBDatabase>((resolve) => {
        const request = indexedDB.open('fluent-lab-review', 1);
        request.onsuccess = (): void => {
          resolve(request.result);
        };
      });
      const keys = await new Promise<IDBValidKey[]>((resolve) => {
        const transaction = db.transaction('files');
        const request = transaction.objectStore('files').getAllKeys();
        request.onsuccess = (): void => {
          resolve(request.result);
        };
      });
      db.close();
      return keys;
    }
    const beforeFiles = await fileKeys();
    // Сохраняем метод для восстановления; вызываем ниже через apply(this).
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (
      ...args: Parameters<IDBObjectStore['put']>
    ): IDBRequest<IDBValidKey> {
      if (this.name === 'data') {
        throw new DOMException('Storage quota exceeded', 'QuotaExceededError');
      }
      return original.apply(this, args);
    };
    let failed = false;
    try {
      await repository.submit(
        1,
        102,
        new File(['not saved'], 'not-saved.py'),
        null,
        before.lab.deadline,
      );
    } catch {
      failed = true;
    } finally {
      IDBObjectStore.prototype.put = original;
    }
    const after = await repository.getLab(1, 102);
    const files = await fileKeys();
    return { before, after, failed, files, beforeFiles };
  });
  expect(result.failed).toBe(true);
  expect(result.after).toEqual(result.before);
  expect(result.files).toEqual(result.beforeFiles);
});

test('начальные файлы настоящие, сброс удаляет новые попытки и файлы', async ({
  page,
}) => {
  const downloadPromise = page.waitForEvent('download');
  const result = await page.evaluate(async () => {
    const path = '/src/api/labs/LabsApi.ts';
    const api = (await import(path)) as LabsApi;
    await api.resetLabsMockStub();
    const initialFile = await api.getLabAttemptFileStub(1011);
    const sent = await api.submitLabAttemptStub(
      1,
      102,
      new File([new Uint8Array([0, 255, 1, 128, 13, 10])], 'archive.zip', {
        type: 'application/zip',
      }),
      null,
    );
    const id = sent.attempts.at(-1)?.id ?? -1;
    const utilsPath = '/src/utils/LabFile.ts';
    const utils = (await import(utilsPath)) as FileUtils;
    utils.downloadLabFile(await api.getLabAttemptFileStub(id), 'archive.zip');
    const unsupported = await utils.createLabFilePreview(
      await api.getLabAttemptFileStub(id),
      'archive.zip',
    );
    await api.resetLabsMockStub();
    let status = 0;
    try {
      await api.getLabAttemptFileStub(id);
    } catch (error) {
      status = (error as { status: number }).status;
    }
    return {
      header: (await initialFile.text()).slice(0, 8),
      size: initialFile.size,
      status,
      unsupported,
    };
  });
  expect(result.header).toBe('%PDF-1.4');
  expect(result.size).toBeGreaterThan(0);
  expect(result.status).toBe(404);
  expect(result.unsupported).toBeNull();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('archive.zip');
  const downloadedPath = await download.path();
  expect(await readFile(downloadedPath)).toEqual(
    Buffer.from([0, 255, 1, 128, 13, 10]),
  );
});

test('неизвестная попытка и ошибка в решении возвращаются через API без изменения данных', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const path = '/src/api/labs/LabsApi.ts';
    const api = (await import(path)) as LabsApi;
    await api.resetLabsMockStub();
    const before = await api.getLabReviewStub(2021);
    const statuses: number[] = [];
    for (const operation of [
      (): Promise<unknown> => api.getLabReviewStub(-1),
      (): Promise<unknown> => api.getLabAttemptFileStub(-1),
      (): Promise<unknown> =>
        api.saveLabReviewStub(2021, {
          result: 'accepted',
          grade: 999,
          comment: null,
        }),
    ]) {
      try {
        await operation();
      } catch (error) {
        statuses.push((error as { status: number }).status);
      }
    }
    return { statuses, before, after: await api.getLabReviewStub(2021) };
  });
  expect(result.statuses).toEqual([404, 404, 400]);
  expect(result.after).toEqual(result.before);
});
