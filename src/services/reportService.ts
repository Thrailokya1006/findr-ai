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
  type QueryConstraint,
} from 'firebase/firestore';
import { requireFirebaseServices } from '../config/firebase';
import { QUERY_LIMITS } from '../config/scoring';
import type {
  ItemReport,
  ItemStatus,
  ReportType,
  VerificationQuestionSecret,
} from '../types';
import { toPublicVerificationPrompts } from '../lib/verificationWorkflow';
import { mapFirestoreReportDoc, type ValidatedReportPayload } from '../utils/validation';
import type { AuthUserSummary } from './authService';
import { uploadReportImage } from './storageService';
import { savePrivateVerificationQuestions } from './verificationService';
import { canTransitionReportStatus } from '../lib/verificationWorkflow';

const REPORTS_COLLECTION = 'reports';

export interface CreateReportInput {
  payload: ValidatedReportPayload;
  imageFile: File | null;
  user: AuthUserSummary;
  clientSubmissionId?: string;
  privateQuestions?: readonly VerificationQuestionSecret[];
}

export async function createReport(input: CreateReportInput): Promise<ItemReport> {
  const { db } = requireFirebaseServices();
  const reportsCol = collection(db, REPORTS_COLLECTION);

  // Use a caller-provided idempotency doc ID when supplied, or generate a fresh one
  const reportRef = input.clientSubmissionId
    ? doc(reportsCol, input.clientSubmissionId)
    : doc(reportsCol);

  const uploadedImage = input.imageFile ? await uploadReportImage(input.imageFile) : null;

  const privateQuestions =
    input.payload.type === 'found' ? (input.privateQuestions ?? []) : [];
  const publicPrompts = toPublicVerificationPrompts(privateQuestions);

  const now = new Date().toISOString();
  const reportDocument = {
    type: input.payload.type,
    status: 'open' as const,
    title: input.payload.title,
    description: input.payload.description,
    category: input.payload.category,
    locationText: input.payload.locationText,
    eventDate: input.payload.eventDate,
    colors: input.payload.colors,
    brand: input.payload.brand,
    tags: input.payload.tags,
    imageUrl: uploadedImage?.imageUrl ?? null,
    imageStoragePath: null,
    imageHash: uploadedImage?.imageHash ?? null,
    aiCharacteristics: input.payload.aiCharacteristics ?? null,
    reporterId: input.user.uid,
    reporterDisplayName: input.user.displayName,
    hasVerificationQuestions: publicPrompts.length > 0,
    verificationPrompts: publicPrompts,
    activeClaimId: null,
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(reportRef, reportDocument);
  if (privateQuestions.length > 0) {
    await savePrivateVerificationQuestions(
      reportRef.id,
      input.user.uid,
      privateQuestions,
    );
  }

  return {
    id: reportRef.id,
    ...reportDocument,
  };
}

export interface FetchReportsOptions {
  type?: ReportType | 'all';
  pageSize?: number;
}

export async function fetchReports(
  options: FetchReportsOptions = {},
): Promise<ItemReport[]> {
  const { db } = requireFirebaseServices();
  const pageSize = options.pageSize ?? QUERY_LIMITS.defaultReportPageSize;
  const constraints: QueryConstraint[] = [];

  if (options.type && options.type !== 'all') {
    constraints.push(where('type', '==', options.type));
  }

  constraints.push(orderBy('createdAt', 'desc'), limit(pageSize));

  const snapshot = await getDocs(
    query(collection(db, REPORTS_COLLECTION), ...constraints),
  );

  const items: ItemReport[] = [];
  for (const docSnap of snapshot.docs) {
    const mapped = mapFirestoreReportDoc(docSnap.id, docSnap.data());
    if (mapped) {
      items.push(mapped);
    }
  }
  return items;
}

export async function fetchUserReports(
  userId: string,
  pageSize: number = QUERY_LIMITS.defaultReportPageSize,
): Promise<ItemReport[]> {
  const { db } = requireFirebaseServices();
  const snapshot = await getDocs(
    query(
      collection(db, REPORTS_COLLECTION),
      where('reporterId', '==', userId),
      orderBy('createdAt', 'desc'),
      limit(pageSize),
    ),
  );

  const items: ItemReport[] = [];
  for (const docSnap of snapshot.docs) {
    const mapped = mapFirestoreReportDoc(docSnap.id, docSnap.data());
    if (mapped) {
      items.push(mapped);
    }
  }
  return items;
}

export async function updateReportStatus(
  reportId: string,
  status: ItemStatus,
  userId: string,
  expectedOwnerId: string,
  currentStatus?: ItemStatus,
): Promise<void> {
  if (userId !== expectedOwnerId) {
    throw new Error('Only the report creator can update this report status.');
  }

  if (currentStatus && !canTransitionReportStatus(currentStatus, status)) {
    throw new Error(`Invalid status transition from "${currentStatus}" to "${status}".`);
  }

  const { db } = requireFirebaseServices();
  await updateDoc(doc(db, REPORTS_COLLECTION, reportId), {
    status,
    updatedAt: new Date().toISOString(),
  });
}
