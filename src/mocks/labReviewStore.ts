import type { Lab } from '@/api/labs/Lab.dto.ts';
import type { LabAttempt } from '@/api/labs/LabAttempt.dto.ts';
import type { LabReview, LabReviewDecision } from '@/api/labs/LabReview.dto.ts';
import type { ReviewQueueItem } from '@/api/labs/ReviewQueue.dto.ts';
import type { SubmittedFile } from '@/api/labs/SubmittedFile.dto.ts';
import type { IsoDateTime } from '@/types/IsoDateTime.ts';
import { semesters } from '@/mocks/courses.ts';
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
  getLab: (courseId: number, labId: number, studentId?: number) => StudentLab;
  getLabs: (courseId: number, studentId?: number) => Lab[];
  submit: (
    courseId: number,
    labId: number,
    file: SubmittedFile,
    comment: string | null,
    submittedAt: IsoDateTime,
    studentId?: number,
  ) => StudentLab;
  getReview: (attemptId: number) => LabReview;
  getQueue: () => ReviewQueueItem[];
  review: (attemptId: number, decision: LabReviewDecision) => LabReview;
}

export function createLabReviewSeed(): StudentLab[] {
  const records: StudentLab[] = semesters.flatMap((semester) =>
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

  function submit(
    courseId: number,
    labId: number,
    file: SubmittedFile,
    comment: string | null,
    submittedAt: IsoDateTime,
    studentId = currentUser.id,
  ): StudentLab {
    const record = findLab(courseId, labId, studentId);
    const lab = record.lab;
    if (lab.status !== LabStatus.NotSubmitted) {
      throw new ApiRequestError(409, 'Работу сейчас нельзя отправить');
    }
    const attempt: LabAttempt = {
      id: nextAttemptId++,
      number: (record.attempts[record.attempts.length - 1]?.number ?? 0) + 1,
      submittedAt,
      file: structuredClone(file),
      comment,
      teacherComment: null,
      result: AttemptResult.Pending,
    };
    record.attempts.push(attempt);
    record.lab = { ...lab, status: LabStatus.PendingReview, submittedAt };
    return structuredClone(record);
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
    latest.result = decision.result;
    latest.teacherComment = comment;
    return getReview(attemptId);
  }

  return {
    getLab,
    getLabs,
    submit,
    getQueue,
    getReview,
    review,
    snapshot: () => structuredClone(records),
  };
}
