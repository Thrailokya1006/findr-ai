import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { requireFirebaseServices } from '../config/firebase';
import type { AppNotification, NotificationType } from '../types';

const NOTIFICATIONS_COLLECTION = 'notifications';
const MAX_NOTIFICATIONS_LIMIT = 30;

const VALID_TYPES: readonly NotificationType[] = [
  'potential_match',
  'claim_received',
  'verification_status',
  'recovery_confirmed',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

export function mapFirestoreNotificationDoc(
  id: string,
  raw: unknown,
): AppNotification | null {
  if (!isRecord(raw)) {
    return null;
  }

  const rawType = asString(raw.type);
  if (!VALID_TYPES.includes(rawType as NotificationType)) {
    return null;
  }

  return {
    id,
    recipientId: asString(raw.recipientId),
    actorId: asString(raw.actorId),
    type: rawType as NotificationType,
    title: asString(raw.title, 'Notification'),
    message: asString(raw.message),
    reportId: asString(raw.reportId),
    claimId: typeof raw.claimId === 'string' ? raw.claimId : null,
    read: Boolean(raw.read),
    createdAt: asString(raw.createdAt),
  };
}

export async function fetchUserNotifications(userId: string): Promise<AppNotification[]> {
  const { db } = requireFirebaseServices();
  const snapshot = await getDocs(
    query(
      collection(db, NOTIFICATIONS_COLLECTION),
      where('recipientId', '==', userId),
      orderBy('createdAt', 'desc'),
      limit(MAX_NOTIFICATIONS_LIMIT),
    ),
  );

  const items: AppNotification[] = [];
  for (const docSnap of snapshot.docs) {
    const mapped = mapFirestoreNotificationDoc(docSnap.id, docSnap.data());
    if (mapped) {
      items.push(mapped);
    }
  }
  return items;
}

export async function createNotificationRecord(
  notification: AppNotification,
): Promise<void> {
  const { db } = requireFirebaseServices();
  await setDoc(doc(db, NOTIFICATIONS_COLLECTION, notification.id), {
    recipientId: notification.recipientId,
    actorId: notification.actorId,
    type: notification.type,
    title: notification.title,
    message: notification.message,
    reportId: notification.reportId,
    claimId: notification.claimId,
    read: false,
    createdAt: notification.createdAt,
  });
}

export async function markNotificationRead(
  notificationId: string,
  expectedRecipientId: string,
  actualRecipientId: string,
): Promise<void> {
  if (expectedRecipientId !== actualRecipientId) {
    throw new Error('Unauthorized: cannot update another user notification.');
  }

  const { db } = requireFirebaseServices();
  await updateDoc(doc(db, NOTIFICATIONS_COLLECTION, notificationId), {
    read: true,
  });
}
