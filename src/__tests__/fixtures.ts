import type {
  StudentProfile,
  TeacherProfile,
} from '@/api/account/AccountProfile.dto.ts';
import type { TaughtCourse } from '@/api/teaching/TaughtCourse.dto.ts';
import type { Semester } from '@/api/semesters/Semester.dto.ts';
import type { CourseLabs } from '@/api/labs/CourseLabs.dto.ts';
import type { CourseGradebook } from '@/api/gradebook/CourseGradebook.dto.ts';
import type { LabSubmission } from '@/api/labs/LabSubmission.dto.ts';
import type { User } from '@/api/users/User.dto.ts';
import type { LabReview } from '@/api/labs/LabReview.dto.ts';
import type { ReviewQueueItem } from '@/api/labs/ReviewQueue.dto.ts';
import { UserRole } from '@/types/UserRole.ts';
import { AttemptResult } from '@/types/AttemptResult.ts';
import { BarsSection } from '@/types/BarsSection.ts';
import { LabStatus } from '@/types/LabStatus.ts';
import { toIsoDateTime } from '@/utils/IsoDateTime.ts';

// тестовые данные. не зависят от src/mocks/
export const studentFixture: User = {
  id: 100,
  name: 'Тестовый Студент',
  group: 'P0000',
  role: UserRole.Student,
};

export const teacherFixture: User = {
  id: 200,
  name: 'Тестовый Преподаватель',
  group: null,
  role: UserRole.Teacher,
};

export const studentProfileFixture: StudentProfile = {
  role: UserRole.Student,
  email: 'student@test.ru',
  direction: 'Тестовое направление',
  courseYear: 2,
  stream: '2025/26',
};

export const teacherProfileFixture: TeacherProfile = {
  role: UserRole.Teacher,
  email: 'teacher@test.ru',
  department: 'Тестовая кафедра',
  position: 'Доцент',
};

export const taughtCoursesFixture: TaughtCourse[] = [
  {
    id: 31,
    title: 'Дисциплина Г',
    groups: ['P1111', 'P1112'],
    pendingReviews: 4,
  },
  {
    id: 32,
    title: 'Дисциплина Д',
    groups: ['P1111'],
    pendingReviews: 0,
  },
];

export const semestersFixture: Semester[] = [
  {
    id: 10,
    title: 'Осень 2026',
    isCurrent: true,
    averageGrade: 4.5,
    courses: [
      {
        id: 11,
        title: 'Курс А',
        teacher: 'Преподаватель А',
        completedLabs: 1,
        totalLabs: 3,
        earnedScore: 4.2,
        maxScore: 30,
      },
      {
        id: 12,
        title: 'Курс Б',
        teacher: 'Преподаватель Б',
        completedLabs: 2,
        totalLabs: 2,
        earnedScore: 4.2,
        maxScore: 20,
      },
    ],
  },
  {
    id: 20,
    title: 'Весна 2026',
    isCurrent: false,
    averageGrade: 4,
    courses: [
      {
        id: 21,
        title: 'Курс В',
        teacher: 'Преподаватель В',
        completedLabs: 4,
        totalLabs: 4,
        earnedScore: 4.2,
        maxScore: 40,
      },
    ],
  },
];

export const courseLabsFixture: CourseLabs = {
  course: {
    id: 11,
    title: 'Курс А',
    teacher: 'Преподаватель А',
    completedLabs: 1,
    totalLabs: 3,
    earnedScore: 4.2,
    maxScore: 30,
  },
  labs: [
    {
      id: 1,
      number: 1,
      title: 'Работа А',
      status: LabStatus.Submitted,
      maxGrade: 10,
      deadline: toIsoDateTime('2026-10-05T23:59:00+03:00'),
      variant: 7,
      grade: 4.2,
      submittedAt: toIsoDateTime('2026-10-12T18:30:00+03:00'),
    },
    {
      id: 2,
      number: 2,
      title: 'Работа Б',
      status: LabStatus.NotSubmitted,
      maxGrade: 10,
      deadline: toIsoDateTime('2026-10-15T23:59:00+03:00'),
      variant: 42,
    },
    {
      id: 3,
      number: 3,
      title: 'Работа В',
      status: LabStatus.Locked,
      maxGrade: 10,
      deadline: toIsoDateTime('2026-10-29T23:59:00+03:00'),
    },
  ],
};

// ведомость дисциплины «Курс А»: две группы, одна работа разложена, две — нет.
// Экзамен на 25 баллов нарочно больше лимита раздела — для проверок превышения
export const courseGradebookFixture: CourseGradebook = {
  courseId: 11,
  courseTitle: 'Курс А',
  groups: [
    {
      name: 'P0001',
      students: [
        { id: 1, fullName: 'Студент Первый', isuId: 100001, stream: 'Поток 1' },
        { id: 2, fullName: 'Студент Второй', isuId: 100002, stream: 'Поток 1' },
      ],
    },
    {
      name: 'P0002',
      students: [
        { id: 3, fullName: 'Студент Третий', isuId: 100003, stream: 'Поток 1' },
      ],
    },
  ],
  sectionLimits: [
    { section: BarsSection.ClassWork, limit: 20 },
    { section: BarsSection.Labs, limit: 30 },
    { section: BarsSection.Tests, limit: 20 },
    { section: BarsSection.Midterm, limit: 10 },
    { section: BarsSection.Exam, limit: 20 },
  ],
  works: [
    { id: 1, title: 'Работа А', maxScore: 15, section: BarsSection.Labs },
    { id: 2, title: 'Работа Б', maxScore: 10, section: null },
    { id: 3, title: 'Экзамен', maxScore: 25, section: null },
  ],
};

// несданная работа «Работа Б» из courseLabsFixture: две попытки вернули
export const labSubmissionFixture: LabSubmission = {
  course: courseLabsFixture.course,
  lab: {
    id: 2,
    number: 2,
    title: 'Работа Б',
    status: LabStatus.NotSubmitted,
    maxGrade: 10,
    deadline: toIsoDateTime('2026-10-15T23:59:00+03:00'),
    variant: 42,
  },
  attempts: [
    {
      id: 21,
      number: 1,
      submittedAt: toIsoDateTime('2026-09-18T20:10:00+03:00'),
      file: { name: 'otchet_v1.pdf', size: 1_992_294 },
      comment: 'Первая версия.',
      teacherComment: 'Нет выводов.',
      result: AttemptResult.Rejected,
    },
    {
      id: 22,
      number: 2,
      submittedAt: toIsoDateTime('2026-10-08T09:30:00+03:00'),
      file: { name: 'otchet_v2.pdf', size: 2_516_582 },
      comment: null,
      teacherComment: 'Графики без подписей.',
      result: AttemptResult.Rejected,
    },
  ],
};

export const reviewQueueFixture: ReviewQueueItem[] = [
  {
    id: 501,
    studentId: 100,
    studentName: 'Тестовый Студент',
    studentGroup: 'P0000',
    courseId: 11,
    courseTitle: 'Курс А',
    labId: 2,
    labNumber: 2,
    labTitle: 'Работа Б',
    submittedAt: toIsoDateTime('2026-11-19T12:00:00+03:00'),
  },
  {
    id: 502,
    studentId: 101,
    studentName: 'Другой Студент',
    studentGroup: 'P0001',
    courseId: 12,
    courseTitle: 'Курс Б',
    labId: 3,
    labNumber: 1,
    labTitle: 'Работа В',
    submittedAt: toIsoDateTime('2026-11-18T10:00:00+03:00'),
  },
];

export const labReviewFixture: LabReview = {
  courseId: 11,
  courseTitle: 'Курс А',
  student: studentFixture,
  lab: {
    id: 2,
    number: 2,
    title: 'Работа Б',
    deadline: toIsoDateTime('2026-11-20T23:59:00+03:00'),
    variant: 42,
    maxGrade: 10,
    status: LabStatus.PendingReview,
    submittedAt: toIsoDateTime('2026-11-19T12:00:00+03:00'),
  },
  attempt: {
    id: 501,
    number: 3,
    submittedAt: toIsoDateTime('2026-11-19T12:00:00+03:00'),
    file: { name: 'otchet.pdf', size: 1000 },
    comment: 'Исправлено',
    teacherComment: null,
    result: AttemptResult.Pending,
  },
  attempts: [],
  maxGrade: 10,
};
