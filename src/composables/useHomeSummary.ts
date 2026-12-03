import { computed, ref, watch } from 'vue';
import type { Ref } from 'vue';
import { getSemestersStub } from '@/api/semesters/SemestersApi.ts';
import { getTaughtCoursesStub } from '@/api/teaching/TeachingApi.ts';
import {
  getCourseLabsStub,
  getLabSubmissionStub,
  getReviewQueueStub,
} from '@/api/labs/LabsApi.ts';
import type { LabSubmission } from '@/api/labs/LabSubmission.dto.ts';
import type { Semester } from '@/api/semesters/Semester.dto.ts';
import type { TaughtCourse } from '@/api/teaching/TaughtCourse.dto.ts';
import type { ReviewQueueItem } from '@/api/labs/ReviewQueue.dto.ts';
import { useUserStore } from '@/stores/user.ts';
import { useNow } from '@/composables/useNow.ts';
import { UserRole } from '@/types/UserRole.ts';
import { LabStatus } from '@/types/LabStatus.ts';
import { AttemptResult } from '@/types/AttemptResult.ts';
import { ApiRequestError } from '@/utils/ApiResolver.ts';

interface HomeSummary {
  now: Ref<Date>;
  semester: Ref<Semester | undefined>;
  courses: Ref<TaughtCourse[]>;
  queue: Ref<ReviewQueueItem[]>;
  deadlines: Ref<LabSubmission[]>;
  pending: Ref<LabSubmission[]>;
  returned: Ref<LabSubmission[]>;
  dueSoon: Ref<number>;
  groups: Ref<number>;
  isTeacher: Ref<boolean>;
  isLoading: Ref<boolean>;
  error: Ref<string | null>;
  reload: () => Promise<void>;
}

export function useHomeSummary(): HomeSummary {
  const userStore = useUserStore();
  const now = useNow();
  const semesters = ref<Semester[]>([]);
  const courses = ref<TaughtCourse[]>([]);
  const queue = ref<ReviewQueueItem[]>([]);
  const submissions = ref<LabSubmission[]>([]);
  const isLoading = ref(true);
  const error = ref<string | null>(null);
  const isTeacher = computed(() => userStore.user?.role === UserRole.Teacher);

  async function reload(): Promise<void> {
    isLoading.value = true;
    error.value = null;
    try {
      if (isTeacher.value) {
        [courses.value, queue.value] = await Promise.all([
          getTaughtCoursesStub(),
          getReviewQueueStub(),
        ]);
      } else {
        semesters.value = await getSemestersStub();
        const courseLabs = await Promise.all(
          semesters.value.flatMap((semester) =>
            semester.courses.map((course) => getCourseLabsStub(course.id)),
          ),
        );
        submissions.value = await Promise.all(
          courseLabs.flatMap(({ course, labs }) =>
            labs
              .filter((lab) => lab.status !== LabStatus.Locked)
              .map(async (lab) => {
                // Только у несданных работ нужна история: возврат — статус последней попытки.
                return lab.status === LabStatus.NotSubmitted
                  ? getLabSubmissionStub(course.id, lab.id)
                  : { course, lab, attempts: [] };
              }),
          ),
        );
      }
    } catch (loadError: unknown) {
      error.value =
        loadError instanceof ApiRequestError
          ? loadError.message
          : 'Не удалось загрузить главную страницу';
    } finally {
      isLoading.value = false;
    }
  }

  watch(
    () => userStore.user?.role,
    (role) => {
      if (role !== undefined) {
        void reload();
      }
    },
    { immediate: true },
  );

  const semester = computed(() =>
    semesters.value.find((item) => item.isCurrent),
  );
  const deadlines = computed(() =>
    submissions.value
      .filter(({ lab }) => lab.status === LabStatus.NotSubmitted)
      .sort((a, b) => Date.parse(a.lab.deadline) - Date.parse(b.lab.deadline)),
  );
  const pending = computed(() =>
    submissions.value.filter(
      ({ lab }) => lab.status === LabStatus.PendingReview,
    ),
  );
  const returned = computed(() =>
    deadlines.value.filter(
      ({ attempts }) =>
        attempts[attempts.length - 1]?.result === AttemptResult.Rejected,
    ),
  );
  const dueSoon = computed(
    () =>
      deadlines.value.filter(({ lab }) => {
        const left = Date.parse(lab.deadline) - now.value.getTime();
        return left >= 0 && left <= 7 * 24 * 60 * 60 * 1000;
      }).length,
  );
  const groups = computed(
    () => new Set(courses.value.flatMap((course) => course.groups)).size,
  );

  return {
    now,
    semester,
    courses,
    queue,
    deadlines,
    pending,
    returned,
    dueSoon,
    groups,
    isTeacher,
    isLoading,
    error,
    reload,
  };
}
