import type { IsoDateTime } from '@/types/IsoDateTime.ts';

export interface ReviewQueueItem {
  // ID конкретной попытки, по нему открывается проверка
  id: number;
  studentId: number;
  labId: number;
  studentName: string;
  studentGroup: string;
  courseId: number;
  courseTitle: string;
  labNumber: number;
  labTitle: string;
  submittedAt: IsoDateTime;
}
