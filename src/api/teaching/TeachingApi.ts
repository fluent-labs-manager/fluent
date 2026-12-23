import { getMockMode, mockDelay } from '@/mocks/mockMode.ts';
import { labReviewRepository } from '@/mocks/labReviewRepository.ts';
import type {
  TaughtCourse,
  TaughtCourseScope,
} from '@/api/teaching/TaughtCourse.dto.ts';
import { ApiRequestError } from '@/utils/ApiResolver.ts';

/**
 * TODO: заменить на запрос через ApiResolver, когда появится контракт API
 */
export async function getTaughtCoursesStub(
  scope: TaughtCourseScope = 'teaching',
): Promise<TaughtCourse[]> {
  await mockDelay();

  const mode = getMockMode();

  if (mode === 'error') {
    throw new ApiRequestError(503, 'Сервис временно недоступен');
  }

  if (mode === 'empty') {
    return [];
  }

  return labReviewRepository.getTaughtCourses(scope);
}
