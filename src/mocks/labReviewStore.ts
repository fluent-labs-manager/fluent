import type { ReviewHistoryItem } from '@/api/labs/ReviewHistory.dto.ts';
import { toIsoDateTime } from '@/utils/IsoDateTime.ts';
import { normalizeSubmissionLinks } from '@/utils/SubmissionLinks.ts';
import type { Lab } from '@/api/labs/Lab.dto.ts';
import type { LabAttempt } from '@/api/labs/LabAttempt.dto.ts';
import type { LabReview, LabReviewDecision } from '@/api/labs/LabReview.dto.ts';
import type { ReviewQueueItem } from '@/api/labs/ReviewQueue.dto.ts';
import type { SubmittedFile } from '@/api/labs/SubmittedFile.dto.ts';
import type { IsoDateTime } from '@/types/IsoDateTime.ts';
import { semesterCatalog } from '@/mocks/courses.ts';
import { taughtCourses } from '@/mocks/teaching.ts';
import type { Course } from '@/api/courses/Course.dto.ts';
import type { Semester } from '@/api/semesters/Semester.dto.ts';
import type {
  TaughtCourse,
  TaughtCourseScope,
} from '@/api/teaching/TaughtCourse.dto.ts';
import type { CourseLabs } from '@/api/labs/CourseLabs.dto.ts';
import type { LabSubmission } from '@/api/labs/LabSubmission.dto.ts';
import { courseLabs } from '@/mocks/labs.ts';
import { labAttempts } from '@/mocks/labAttempts.ts';
import { currentUser } from '@/mocks/user.ts';
import { AttemptResult } from '@/types/AttemptResult.ts';
import { LabStatus } from '@/types/LabStatus.ts';
import { ApiRequestError } from '@/utils/ApiResolver.ts';

// Единственное изменяемое состояние сдач. labs.ts и labAttempts.ts — фикстуры.
// Синхронная модель; IndexedDB-репозиторий сохраняет её снимок в транзакции.
export interface StudentLab {
  student: typeof currentUser;
  courseId: number;
  courseTitle: string;
  lab: Lab;
  attempts: LabAttempt[];
}

export interface LabReviewStore {
  snapshot: () => StudentLab[];
  withdraw: (
    courseId: number,
    labId: number,
    attemptId: number,
  ) => LabSubmission;
  getCourse: (courseId: number) => Course;
  getCourseLabs: (courseId: number) => CourseLabs;
  getSubmission: (courseId: number, labId: number) => LabSubmission;
  getSemesters: () => Semester[];
  getTaughtCourses: (scope?: TaughtCourseScope) => TaughtCourse[];
  getLab: (courseId: number, labId: number, studentId?: number) => StudentLab;
  getLabs: (courseId: number, studentId?: number) => Lab[];
  submit: (
    courseId: number,
    labId: number,
    file: SubmittedFile | null,
    comment: string | null,
    submittedAt: IsoDateTime,
    studentId?: number,
    links?: string[],
  ) => StudentLab;
  getReview: (attemptId: number) => LabReview;
  getQueue: () => ReviewQueueItem[];
  getHistory: () => ReviewHistoryItem[];
  review: (attemptId: number, decision: LabReviewDecision) => LabReview;
}

export function createLabReviewSeed(): StudentLab[] {
  const records: StudentLab[] = semesterCatalog.flatMap((semester) =>
    semester.courses.flatMap((course) =>
      (courseLabs[course.id] ?? []).map((lab) => ({
        student: structuredClone(currentUser),
        courseId: course.id,
        courseTitle: course.title,
        lab: structuredClone(lab),
        attempts: structuredClone(labAttempts[lab.id] ?? []),
      })),
    ),
  );

  // Старые фикстуры содержат оценённые работы без истории сдач.
  for (const record of records) {
    if (record.lab.status === LabStatus.Submitted) {
      if (record.attempts.length === 0) {
        record.attempts.push({
          id: record.lab.id * 10 + 1,
          number: 1,
          submittedAt: record.lab.submittedAt,
          file: { name: `lab-${String(record.lab.id)}.pdf`, size: 0 },
          comment: null,
          teacherComment: null,
          result: AttemptResult.Accepted,
          grade: record.lab.grade,
        });
      } else {
        const latest = record.attempts[record.attempts.length - 1];
        if (latest !== undefined) {
          latest.grade = record.lab.grade;
        }
      }
    }
  }

  return records;
}

export function createLabReviewStore(
  initialRecords = createLabReviewSeed(),
): LabReviewStore {
  const records = structuredClone(initialRecords);
  let nextAttemptId =
    Math.max(0, ...records.flatMap((r) => r.attempts.map((a) => a.id))) + 1;

  function findLab(
    courseId: number,
    labId: number,
    studentId: number,
  ): StudentLab {
    const record = records.find(
      (r) =>
        r.courseId === courseId &&
        r.lab.id === labId &&
        r.student.id === studentId,
    );
    if (record === undefined) {
      throw new ApiRequestError(404, 'Работа не найдена');
    }
    return record;
  }

  function getLab(
    courseId: number,
    labId: number,
    studentId = currentUser.id,
  ): StudentLab {
    return structuredClone(findLab(courseId, labId, studentId));
  }

  function getLabs(courseId: number, studentId = currentUser.id): Lab[] {
    return structuredClone(
      records
        .filter((r) => r.courseId === courseId && r.student.id === studentId)
        .map((r) => r.lab),
    );
  }

  function getCourse(courseId: number): Course {
    const definition = semesterCatalog
      .flatMap((semester) => semester.courses)
      .find((course) => course.id === courseId);
    if (definition === undefined) {
      throw new ApiRequestError(404, 'Дисциплина не найдена');
    }
    const labs = getLabs(courseId);
    return {
      ...definition,
      earnedScore: labs.reduce(
        (sum, lab) =>
          sum + (lab.status === LabStatus.Submitted ? lab.grade : 0),
        0,
      ),
      maxScore: labs.reduce((sum, lab) => sum + lab.maxGrade, 0),
      totalLabs: labs.length,
      completedLabs: labs.filter((lab) => lab.status === LabStatus.Submitted)
        .length,
    };
  }

  function getCourseLabs(courseId: number): CourseLabs {
    return { course: getCourse(courseId), labs: getLabs(courseId) };
  }

  function getSubmission(courseId: number, labId: number): LabSubmission {
    const course = getCourse(courseId);
    const record = getLab(courseId, labId);
    return { course, lab: record.lab, attempts: record.attempts };
  }

  function getSemesters(): Semester[] {
    return semesterCatalog.map((semester) => {
      const courses = semester.courses.map((course) => getCourse(course.id));
      const grades = courses
        .flatMap((course) => getLabs(course.id))
        .flatMap((lab) =>
          lab.status === LabStatus.Submitted ? [lab.grade] : [],
        );
      return {
        ...semester,
        courses,
        averageGrade:
          grades.length === 0
            ? null
            : grades.reduce((sum, grade) => sum + grade, 0) / grades.length,
      };
    });
  }

  function getTaughtCourses(
    scope: TaughtCourseScope = 'teaching',
  ): TaughtCourse[] {
    const catalog = new Map(
      taughtCourses.map((course) => [
        course.id,
        { ...course, groups: [...course.groups] },
      ]),
    );
    // Кабинет проверяющего охватывает все дисциплины очереди. Конструктор
    // ведомостей сохраняет свой каталог и не получает неподготовленные шаблоны.
    if (scope === 'review') {
      for (const record of records) {
        let course = catalog.get(record.courseId);
        if (course === undefined) {
          course = {
            id: record.courseId,
            title: record.courseTitle,
            groups: [],
          };
          catalog.set(record.courseId, course);
        }
        if (
          record.student.group !== null &&
          !course.groups.includes(record.student.group)
        ) {
          course.groups.push(record.student.group);
        }
      }
    }
    const queue = getQueue();
    return Array.from(catalog.values(), (course) => ({
      ...course,
      pendingReviews: queue.filter((item) => item.courseId === course.id)
        .length,
    }));
  }

  function submit(
    courseId: number,
    labId: number,
    file: SubmittedFile | null,
    comment: string | null,
    submittedAt: IsoDateTime,
    studentId = currentUser.id,
    links: string[] = [],
  ): StudentLab {
    const record = findLab(courseId, labId, studentId);
    const lab = record.lab;
    if (lab.status !== LabStatus.NotSubmitted) {
      throw new ApiRequestError(409, 'Работу сейчас нельзя отправить');
    }
    let normalized: string[];
    try {
      normalized = normalizeSubmissionLinks(links);
    } catch (error) {
      throw new ApiRequestError(
        400,
        error instanceof Error ? error.message : 'Некорректные ссылки',
      );
    }
    if (file === null && normalized.length === 0) {
      throw new ApiRequestError(400, 'Прикрепите файл или добавьте ссылку');
    }
    const attempt: LabAttempt = {
      id: nextAttemptId++,
      number: (record.attempts[record.attempts.length - 1]?.number ?? 0) + 1,
      submittedAt,
      file: structuredClone(file),
      links: normalized,
      comment,
      teacherComment: null,
      result: AttemptResult.Pending,
    };
    record.attempts.push(attempt);
    record.lab = { ...lab, status: LabStatus.PendingReview, submittedAt };
    return structuredClone(record);
  }

  function withdraw(
    courseId: number,
    labId: number,
    attemptId: number,
  ): LabSubmission {
    const record = findLab(courseId, labId, currentUser.id);
    const latest = record.attempts[record.attempts.length - 1];
    if (
      record.lab.status !== LabStatus.PendingReview ||
      latest?.id !== attemptId ||
      latest.result !== AttemptResult.Pending
    ) {
      throw new ApiRequestError(
        409,
        'Работа уже проверена, отозвана или появилась новая попытка',
      );
    }
    const { id, number, title, deadline, variant, maxGrade } = record.lab;
    record.lab = {
      id,
      number,
      title,
      deadline,
      variant,
      maxGrade,
      status: LabStatus.NotSubmitted,
    };
    latest.result = AttemptResult.Withdrawn;
    return getSubmission(courseId, labId);
  }

  function getReview(attemptId: number): LabReview {
    const record = records.find((r) =>
      r.attempts.some((a) => a.id === attemptId),
    );
    const attempt = record?.attempts.find((a) => a.id === attemptId);
    if (record === undefined || attempt === undefined) {
      throw new ApiRequestError(404, 'Попытка не найдена');
    }
    return structuredClone({
      ...record,
      attempt,
      maxGrade: record.lab.maxGrade,
    });
  }

  function getQueue(): ReviewQueueItem[] {
    return records
      .flatMap((record) => {
        const attempt = record.attempts[record.attempts.length - 1];
        if (
          record.lab.status !== LabStatus.PendingReview ||
          attempt?.result !== AttemptResult.Pending
        ) {
          return [];
        }
        return [
          {
            id: attempt.id,
            studentId: record.student.id,
            studentName: record.student.name,
            studentGroup: record.student.group ?? '',
            courseId: record.courseId,
            courseTitle: record.courseTitle,
            labId: record.lab.id,
            labNumber: record.lab.number,
            labTitle: record.lab.title,
            submittedAt: attempt.submittedAt,
          },
        ];
      })
      .sort((a, b) => Date.parse(a.submittedAt) - Date.parse(b.submittedAt));
  }

  function getHistory(): ReviewHistoryItem[] {
    return records
      .flatMap((record) =>
        record.attempts.flatMap((attempt) => {
          if (
            attempt.result !== AttemptResult.Accepted &&
            attempt.result !== AttemptResult.Rejected
          ) {
            return [];
          }
          return [
            {
              id: attempt.id,
              studentId: record.student.id,
              studentName: record.student.name,
              studentGroup: record.student.group ?? '',
              courseId: record.courseId,
              courseTitle: record.courseTitle,
              labId: record.lab.id,
              labNumber: record.lab.number,
              labTitle: record.lab.title,
              submittedAt: attempt.submittedAt,
              attemptNumber: attempt.number,
              result: attempt.result,
              grade: attempt.grade ?? null,
              maxGrade: record.lab.maxGrade,
              reviewedAt: attempt.reviewedAt ?? null,
            },
          ];
        }),
      )
      .sort(
        (a, b) =>
          Date.parse(b.reviewedAt ?? b.submittedAt) -
            Date.parse(a.reviewedAt ?? a.submittedAt) || b.id - a.id,
      );
  }

  function review(attemptId: number, decision: LabReviewDecision): LabReview {
    const snapshot = getReview(attemptId);
    const record = findLab(
      snapshot.courseId,
      snapshot.lab.id,
      snapshot.student.id,
    );
    const latest = record.attempts[record.attempts.length - 1];
    const lab = record.lab;
    if (
      lab.status !== LabStatus.PendingReview ||
      latest?.id !== attemptId ||
      latest.result !== AttemptResult.Pending
    ) {
      throw new ApiRequestError(409, 'Попытка уже проверена или устарела');
    }
    const trimmedComment = decision.comment?.trim() ?? '';
    const comment = trimmedComment === '' ? null : trimmedComment;
    if (decision.result === AttemptResult.Accepted) {
      if (
        !Number.isFinite(decision.grade) ||
        decision.grade < 0 ||
        decision.grade > lab.maxGrade
      ) {
        throw new ApiRequestError(400, 'Оценка вне допустимого диапазона');
      }
      record.lab = {
        ...lab,
        status: LabStatus.Submitted,
        grade: decision.grade,
      };
      latest.grade = decision.grade;
    } else if (comment !== null) {
      const { id, number, title, deadline, variant, maxGrade } = lab;
      record.lab = {
        id,
        number,
        title,
        deadline,
        variant,
        maxGrade,
        status: LabStatus.NotSubmitted,
      };
    } else {
      throw new ApiRequestError(400, 'Для возврата нужен комментарий');
    }
    latest.questions = (decision.questions ?? [])
      .map((question) => question.trim())
      .filter(Boolean);
    latest.reviewedAt = toIsoDateTime(new Date().toISOString());
    latest.result = decision.result;
    latest.teacherComment = comment;
    return getReview(attemptId);
  }

  return {
    withdraw,
    getLab,
    getLabs,
    getCourse,
    getCourseLabs,
    getSubmission,
    getSemesters,
    getTaughtCourses,
    submit,
    getQueue,
    getHistory,
    getReview,
    review,
    snapshot: () => structuredClone(records),
  };
}
