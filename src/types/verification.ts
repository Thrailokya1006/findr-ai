export interface VerificationQuestionPrompt {
  id: string;
  prompt: string;
  hint?: string;
}

export interface VerificationQuestionSecret extends VerificationQuestionPrompt {
  expectedAnswer: string;
}

/**
 * Stored exclusively in `privateVerifications/{reportId}` with Firestore rules
 * restricting read/write access strictly to `finderId`.
 */
export interface PrivateVerificationRecord {
  reportId: string;
  finderId: string;
  questions: VerificationQuestionSecret[];
  createdAt: string;
  updatedAt: string;
}

export type ClaimStatus =
  | 'submitted'
  | 'under_review'
  | 'additional_info_needed'
  | 'approved'
  | 'rejected'
  | 'returned';

export interface ClaimAnswer {
  questionId: string;
  prompt: string;
  answerText: string;
}

export interface ClaimRecord {
  id: string;
  reportId: string;
  finderId: string;
  claimantId: string;
  claimantDisplayName: string;
  status: ClaimStatus;
  answers: ClaimAnswer[];
  claimantNote: string;
  followUpNote?: string | null;
  reviewerNote: string | null;
  reviewMode: 'manual_finder_review';
  createdAt: string;
  updatedAt: string;
}
