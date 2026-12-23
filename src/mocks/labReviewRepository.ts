import type { LabReviewStore, StudentLab } from '@/mocks/labReviewStore.ts';
import type { LabReview, LabReviewDecision } from '@/api/labs/LabReview.dto.ts';
import type { Lab } from '@/api/labs/Lab.dto.ts';
import type { ReviewQueueItem } from '@/api/labs/ReviewQueue.dto.ts';
import type { IsoDateTime } from '@/types/IsoDateTime.ts';
import type { CourseLabs } from '@/api/labs/CourseLabs.dto.ts';
import type { LabSubmission } from '@/api/labs/LabSubmission.dto.ts';
import type { Semester } from '@/api/semesters/Semester.dto.ts';
import type {
  TaughtCourse,
  TaughtCourseScope,
} from '@/api/teaching/TaughtCourse.dto.ts';
import {
  createLabReviewSeed,
  createLabReviewStore,
} from '@/mocks/labReviewStore.ts';
import { createLabReviewFiles } from '@/mocks/labReviewFiles.ts';
import type { StoredLabFile } from '@/mocks/labReviewFiles.ts';
import { ApiRequestError } from '@/utils/ApiResolver.ts';

const DATABASE_NAME = 'fluent-lab-review';
const DATABASE_VERSION = 1;
const STATE_KEY = 'state';

function storageError(): ApiRequestError {
  return new ApiRequestError(
    503,
    'Не удалось сохранить или прочитать лабораторные работы. Проверьте доступ к хранилищу браузера и повторите запрос.',
  );
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(storageError());
      return;
    }
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = (): void => {
      request.result.createObjectStore('data');
      request.result.createObjectStore('files');
    };
    request.onsuccess = (): void => {
      const db = request.result;
      db.onversionchange = (): void => {
        db.close();
      };
      resolve(db);
    };
    request.onerror = (): void => {
      reject(storageError());
    };
    request.onblocked = (): void => {
      reject(storageError());
    };
  });
}

// Callback выполняется синхронно внутри активной транзакции. Решение/сдача,
// история и Blob либо сохраняются целиком, либо откатываются вместе.
async function transact<T>(
  mutate: boolean,
  operation: (
    store: LabReviewStore,
    files: IDBObjectStore,
  ) => T | IDBRequest<T>,
  signal?: AbortSignal,
): Promise<T> {
  signal?.throwIfAborted();
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(['data', 'files'], 'readwrite');
    const data = transaction.objectStore('data');
    const files = transaction.objectStore('files');
    const request = data.get(STATE_KEY) as IDBRequest<StudentLab[] | undefined>;
    let value: T;
    let failure: unknown;
    const abort = (): void => {
      failure = new DOMException('Загрузка отменена', 'AbortError');
      transaction.abort();
    };
    signal?.addEventListener('abort', abort, { once: true });
    request.onsuccess = (): void => {
      try {
        signal?.throwIfAborted();
        const initial = request.result === undefined;
        const records = request.result ?? createLabReviewSeed();
        if (initial) {
          for (const [id, blob] of createLabReviewFiles(records)) {
            files.put(blob, id);
          }
        }
        const store = createLabReviewStore(records);
        const result = operation(store, files);
        if (result instanceof IDBRequest) {
          result.onsuccess = (): void => {
            value = result.result;
          };
        } else {
          value = result;
        }
        if (initial || mutate) {
          data.put(store.snapshot(), STATE_KEY);
        }
      } catch (error: unknown) {
        failure = error;
        transaction.abort();
      }
    };
    transaction.oncomplete = (): void => {
      signal?.removeEventListener('abort', abort);
      db.close();
      resolve(value);
    };
    transaction.onabort = (): void => {
      signal?.removeEventListener('abort', abort);
      db.close();
      reject(
        failure instanceof ApiRequestError ||
          (failure instanceof DOMException && failure.name === 'AbortError')
          ? failure
          : storageError(),
      );
    };
  });
}

export const labReviewRepository = {
  getCourseLabs(courseId: number): Promise<CourseLabs> {
    return transact(false, (store) => store.getCourseLabs(courseId));
  },
  getSubmission(courseId: number, labId: number): Promise<LabSubmission> {
    return transact(false, (store) => store.getSubmission(courseId, labId));
  },
  getSemesters(): Promise<Semester[]> {
    return transact(false, (store) => store.getSemesters());
  },
  getTaughtCourses(
    scope: TaughtCourseScope = 'teaching',
  ): Promise<TaughtCourse[]> {
    return transact(false, (store) => store.getTaughtCourses(scope));
  },
  getLabs(courseId: number): Promise<Lab[]> {
    return transact(false, (store) => store.getLabs(courseId));
  },
  getLab(courseId: number, labId: number): Promise<StudentLab> {
    return transact(false, (store) => store.getLab(courseId, labId));
  },
  getQueue(courseId?: number): Promise<ReviewQueueItem[]> {
    return transact(false, (store) =>
      store
        .getQueue()
        .filter((item) => courseId === undefined || item.courseId === courseId),
    );
  },
  getHistory(): Promise<
    import('@/api/labs/ReviewHistory.dto.ts').ReviewHistoryItem[]
  > {
    return transact(false, (store) => store.getHistory());
  },
  getReview(attemptId: number): Promise<LabReview> {
    return transact(false, (store) => store.getReview(attemptId));
  },
  async submit(
    courseId: number,
    labId: number,
    file: File | null,
    comment: string | null,
    submittedAt: IsoDateTime,
    signal?: AbortSignal,
    links: string[] = [],
  ): Promise<LabSubmission> {
    signal?.throwIfAborted();
    // Чтение байтов завершается до открытия транзакции: await внутри активной
    // транзакции может сделать её неактивной. Запись остаётся атомарной.
    const stored: StoredLabFile | null =
      file === null
        ? null
        : { bytes: await file.arrayBuffer(), type: file.type };
    return transact(
      true,
      (store, files) => {
        signal?.throwIfAborted();
        const record = store.submit(
          courseId,
          labId,
          file === null ? null : { name: file.name, size: file.size },
          comment,
          submittedAt,
          undefined,
          links,
        );
        const attempt = record.attempts[record.attempts.length - 1];
        if (attempt === undefined) {
          throw new ApiRequestError(500, 'Не удалось создать попытку');
        }
        if (stored !== null) {
          files.put(stored, attempt.id);
        }
        return {
          course: store.getCourse(courseId),
          lab: record.lab,
          attempts: record.attempts,
        };
      },
      signal,
    );
  },
  withdraw(
    courseId: number,
    labId: number,
    attemptId: number,
  ): Promise<LabSubmission> {
    return transact(true, (store) =>
      store.withdraw(courseId, labId, attemptId),
    );
  },
  review(attemptId: number, decision: LabReviewDecision): Promise<LabReview> {
    return transact(true, (store) => store.review(attemptId, decision));
  },
  async getFile(attemptId: number): Promise<Blob> {
    const file = await transact<StoredLabFile | Blob | undefined>(
      false,
      (store, files) => {
        store.getReview(attemptId);
        return files.get(attemptId) as IDBRequest<
          StoredLabFile | Blob | undefined
        >;
      },
    );
    if (file === undefined) {
      throw new ApiRequestError(404, 'Файл не найден');
    }
    // Поддерживаем и Blob, записанные ранней версией моков. Наружу отдаём
    // независимые байты, чтобы сброс IndexedDB не прерывал чтение в Firefox.
    return file instanceof Blob
      ? new Blob([await file.arrayBuffer()], { type: file.type })
      : new Blob([file.bytes], { type: file.type });
  },
};

// Явный сброс демонстрационных данных для тестов и ручных сценариев.
export async function resetLabReviewFixtures(): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(['data', 'files'], 'readwrite');
    transaction.objectStore('data').clear();
    transaction.objectStore('files').clear();
    transaction.oncomplete = (): void => {
      db.close();
      resolve();
    };
    transaction.onabort = (): void => {
      db.close();
      reject(storageError());
    };
  });
}
