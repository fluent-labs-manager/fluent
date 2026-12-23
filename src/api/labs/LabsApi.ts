import {
  labReviewRepository,
  resetLabReviewFixtures,
} from '@/mocks/labReviewRepository.ts';
import type { LabReview, LabReviewDecision } from '@/api/labs/LabReview.dto.ts';
import { getMockMode, MOCK_DELAY_MS, mockDelay } from '@/mocks/mockMode.ts';
import type { CourseLabs } from '@/api/labs/CourseLabs.dto.ts';
import type { LabSubmission } from '@/api/labs/LabSubmission.dto.ts';
import type { ReviewQueueItem } from '@/api/labs/ReviewQueue.dto.ts';
import { LabStatus } from '@/types/LabStatus.ts';
import { ApiRequestError } from '@/utils/ApiResolver.ts';
import { toIsoDateTime } from '@/utils/IsoDateTime.ts';

/**
 * временная заглушка: лабораторные работы дисциплины
 * TODO: заменить на запрос через ApiResolver, когда появится контракт API
 */
export async function getCourseLabsStub(courseId: number): Promise<CourseLabs> {
  await mockDelay();

  const mode = getMockMode();

  if (mode === 'error') {
    throw new ApiRequestError(503, 'Сервис временно недоступен');
  }

  const result = await labReviewRepository.getCourseLabs(courseId);
  return mode === 'empty'
    ? { course: { ...result.course, completedLabs: 0, totalLabs: 0 }, labs: [] }
    : result;
}

/**
 * временная заглушка: работа дисциплины со всеми попытками сдачи
 * TODO: заменить на запрос через ApiResolver, когда появится контракт API
 */
export async function getLabSubmissionStub(
  courseId: number,
  labId: number,
): Promise<LabSubmission> {
  await mockDelay();

  if (getMockMode() === 'error') {
    throw new ApiRequestError(503, 'Сервис временно недоступен');
  }

  return labReviewRepository.getSubmission(courseId, labId);
}

// на сколько шагов делится имитация загрузки файла
const UPLOAD_STEPS = 5;

// в режиме upload-error обрывается только первая загрузка: так виден повтор
let hasUploadFailed = false;

/**
 * временная заглушка: отправка работы на проверку. Имитирует загрузку файла
 * и сообщает её ход в onProgress (от 0 до 100). Попытка и новый статус
 * сохраняются вместе с файлом в IndexedDB и доступны после перезагрузки.
 * Через signal загрузку можно отменить: тогда бросается AbortError, а попытка
 * не создаётся
 * TODO: заменить на запрос через ApiResolver, когда появится контракт API
 */
export async function submitLabAttemptStub(
  courseId: number,
  labId: number,
  file: File | null,
  comment: string | null,
  onProgress: (percent: number) => void = () => undefined,
  signal?: AbortSignal,
  links: string[] = [],
): Promise<LabSubmission> {
  if (getMockMode() === 'error') {
    await mockDelay();
    throw new ApiRequestError(503, 'Сервис временно недоступен');
  }

  const { lab } = await labReviewRepository.getSubmission(courseId, labId);

  // отправить можно только несданную работу, в том числе возвращённую
  if (lab.status !== LabStatus.NotSubmitted) {
    await mockDelay();
    throw new ApiRequestError(409, 'Работу сейчас нельзя отправить');
  }

  const failsAtStep =
    getMockMode() === 'upload-error' && !hasUploadFailed ? 3 : null;

  for (let step = 1; step <= UPLOAD_STEPS; step += 1) {
    await mockDelay(MOCK_DELAY_MS / UPLOAD_STEPS);
    // как fetch с отменённым signal: прерванная загрузка ничего не создаёт
    signal?.throwIfAborted();
    if (step === failsAtStep) {
      hasUploadFailed = true;
      throw new ApiRequestError(500, 'Загрузка файла прервалась');
    }
    onProgress((step * 100) / UPLOAD_STEPS);
  }

  // Статус проверяется повторно при завершении: другая загрузка могла
  // уже создать попытку. Работа и история изменяются вместе.
  signal?.throwIfAborted();
  const result = await labReviewRepository.submit(
    courseId,
    labId,
    file,
    comment,
    toIsoDateTime(new Date().toISOString()),
    signal,
    links,
  );
  return result;
}

/**
 * Очередь работ на проверку для преподавателя
 */
export async function getReviewQueueStub(
  courseId?: number,
): Promise<ReviewQueueItem[]> {
  await mockDelay();
  const mode = getMockMode();

  if (mode === 'error') {
    throw new ApiRequestError(503, 'Сервис временно недоступен');
  }

  if (mode === 'empty') {
    return [];
  }

  return labReviewRepository.getQueue(courseId);
}

// В review-error падает только первое сохранение решения в этой вкладке.
let hasReviewFailed = false;

async function reviewRequestDelay(): Promise<void> {
  await mockDelay();
  if (getMockMode() === 'error') {
    throw new ApiRequestError(503, 'Сервис временно недоступен');
  }
}

export async function getLabReviewStub(attemptId: number): Promise<LabReview> {
  await reviewRequestDelay();
  return labReviewRepository.getReview(attemptId);
}

export async function getLabAttemptFileStub(attemptId: number): Promise<Blob> {
  await reviewRequestDelay();
  return labReviewRepository.getFile(attemptId);
}

export async function saveLabReviewStub(
  attemptId: number,
  decision: LabReviewDecision,
): Promise<LabReview> {
  await reviewRequestDelay();
  if (getMockMode() === 'review-error' && !hasReviewFailed) {
    hasReviewFailed = true;
    throw new ApiRequestError(
      500,
      'Не удалось сохранить решение. Повторите запрос.',
    );
  }
  return labReviewRepository.review(attemptId, decision);
}

export async function resetLabsMockStub(): Promise<void> {
  await resetLabReviewFixtures();
  hasUploadFailed = false;
  hasReviewFailed = false;
}

export async function withdrawLabAttemptStub(
  courseId: number,
  labId: number,
  attemptId: number,
): Promise<LabSubmission> {
  await reviewRequestDelay();
  return labReviewRepository.withdraw(courseId, labId, attemptId);
}

export async function getReviewHistoryStub(): Promise<
  import('@/api/labs/ReviewHistory.dto.ts').ReviewHistoryItem[]
> {
  await reviewRequestDelay();
  if (getMockMode() === 'empty') {
    return [];
  }
  return labReviewRepository.getHistory();
}
