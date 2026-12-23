import type { Lab } from '@/api/labs/Lab.dto.ts';
import type { LabAttempt } from '@/api/labs/LabAttempt.dto.ts';
import type { User } from '@/api/users/User.dto.ts';

export interface LabReview {
  courseId: number;
  courseTitle: string;
  student: User;
  lab: Lab;
  attempt: LabAttempt;
  attempts: LabAttempt[];
  maxGrade: number;
}

export type LabReviewDecision = { questions?: string[] } & (
  | { result: 'accepted'; grade: number; comment: string | null }
  | { result: 'rejected'; comment: string }
);
