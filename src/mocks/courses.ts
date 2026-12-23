import type { Course } from '@/api/courses/Course.dto.ts';
import type { Semester } from '@/api/semesters/Semester.dto.ts';

export interface SemesterDefinition extends Omit<
  Semester,
  'courses' | 'averageGrade'
> {
  courses: Omit<
    Course,
    'completedLabs' | 'totalLabs' | 'earnedScore' | 'maxScore'
  >[];
}
// Только каталог. Счётчики вычисляются из текущего снимка labReviewStore.
// данные для заглушек из src/api/
export const semesterCatalog: SemesterDefinition[] = [
  {
    id: 1,
    title: 'Осень 2026',
    isCurrent: true,
    courses: [
      {
        id: 1,
        title: 'Разработка веб-приложений',
        teacher: 'Михайлюк Степан',
      },
      {
        id: 2,
        title: 'Нейроинформатика',
        teacher: 'Орлов Андрей',
      },
      {
        id: 3,
        title: 'Операционные системы',
        teacher: 'Иванова Мария',
      },
      {
        id: 4,
        title: 'Базы данных',
        teacher: 'Николаев Игорь',
      },
    ],
  },
  {
    id: 2,
    title: 'Весна 2026',
    isCurrent: false,
    courses: [
      {
        id: 5,
        title: 'Компьютерные сети',
        teacher: 'Смирнова Ольга',
      },
    ],
  },
];
