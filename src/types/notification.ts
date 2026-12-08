export type NotificationType =
  'potential_match' | 'claim_received' | 'verification_status' | 'recovery_confirmed';

export interface AppNotification {
  id: string;
  recipientId: string;
  actorId: string;
  type: NotificationType;
  title: string;
  message: string;
  reportId: string;
  claimId: string | null;
  read: boolean;
  createdAt: string;
}
