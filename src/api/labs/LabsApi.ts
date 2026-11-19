import { semesters } from '@/mocks/courses.ts';
import { labReviewStore } from '@/mocks/labReviewStore.ts';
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

  const course = semesters
    .flatMap((semester) => semester.courses)
    .find((item) => item.id === courseId);

  if (course === undefined) {
    throw new ApiRequestError(404, 'Дисциплина не найдена');
  }

  const labs = mode === 'empty' ? [] : labReviewStore.getLabs(courseId);

  return structuredClone({ course, labs });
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

  const course = semesters
    .flatMap((semester) => semester.courses)
    .find((item) => item.id === courseId);

  if (course === undefined) {
    throw new ApiRequestError(404, 'Дисциплина не найдена');
  }

  const lab = labReviewStore
    .getLabs(courseId)
    .find((item) => item.id === labId);

  if (lab === undefined) {
    throw new ApiRequestError(404, 'Работа не найдена');
  }

  return structuredClone({
    course,
    lab,
    attempts: labReviewStore.getLab(courseId, labId).attempts,
  });
}

// на сколько шагов делится имитация загрузки файла
const UPLOAD_STEPS = 5;

// в режиме upload-error обрывается только первая загрузка: так виден повтор
let hasUploadFailed = false;

/**
 * временная заглушка: отправка работы на проверку. Имитирует загрузку файла
 * и сообщает её ход в onProgress (от 0 до 100). Попытка и новый статус
 * сохраняются в моках, поэтому до перезагрузки вкладки их видно на всех страницах.
 * Через signal загрузку можно отменить: тогда бросается AbortError, а попытка
 * не создаётся
 * TODO: заменить на запрос через ApiResolver, когда появится контракт API
 */
export async function submitLabAttemptStub(
  courseId: number,
  labId: number,
  file: File,
  comment: string | null,
  onProgress: (percent: number) => void = () => undefined,
  signal?: AbortSignal,
): Promise<LabSubmission> {
  if (getMockMode() === 'error') {
    await mockDelay();
    throw new ApiRequestError(503, 'Сервис временно недоступен');
  }

  const course = semesters
    .flatMap((semester) => semester.courses)
    .find((item) => item.id === courseId);
  const labs = labReviewStore.getLabs(courseId);
  const labIndex = labs.findIndex((item) => item.id === labId);
  const lab = labs[labIndex];

  if (course === undefined || lab === undefined) {
    await mockDelay();
    throw new ApiRequestError(404, 'Работа не найдена');
  }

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
  const result = labReviewStore.submit(
    courseId,
    labId,
    { name: file.name, size: file.size },
    comment,
    toIsoDateTime(new Date().toISOString()),
  );
  return structuredClone({
    course,
    lab: result.lab,
    attempts: result.attempts,
  });
}

/**
 * Очередь работ на проверку для преподавателя
 */
export async function getReviewQueueStub(): Promise<ReviewQueueItem[]> {
  await mockDelay();
  const mode = getMockMode();

  if (mode === 'error') {
    throw new ApiRequestError(503, 'Сервис временно недоступен');
  }

  if (mode === 'empty') {
    return [];
  }

  return labReviewStore.getQueue();
}
