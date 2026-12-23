import type { SubmittedFile } from '@/api/labs/SubmittedFile.dto.ts';
import type { AttemptResult } from '@/types/AttemptResult.ts';
import type { IsoDateTime } from '@/types/IsoDateTime.ts';

// одна сдача работы: файл необязателен при наличии ссылок
export interface LabAttempt {
  id: number;
  number: number;
  submittedAt: IsoDateTime;
  file: SubmittedFile | null;
  links?: string[];
  // комментарий студента к сдаче
  comment: string | null;
  teacherComment: string | null;
  result: AttemptResult;
  // сохраняется у принятой попытки, в том числе после следующих пересдач
  grade?: number;
  reviewedAt?: IsoDateTime;
  questions?: string[];
}
