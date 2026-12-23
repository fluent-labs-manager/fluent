import type { ReviewQueueItem } from '@/api/labs/ReviewQueue.dto.ts';
import type { IsoDateTime } from '@/types/IsoDateTime.ts';
export interface ReviewHistoryItem extends ReviewQueueItem {
  attemptNumber: number;
  result: 'accepted' | 'rejected';
  grade: number | null;
  maxGrade: number;
  reviewedAt: IsoDateTime | null;
}
