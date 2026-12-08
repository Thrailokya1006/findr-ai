export type ReportType = 'lost' | 'found';

export type ItemCategory =
  | 'electronics'
  | 'wallet_id'
  | 'keys'
  | 'bag_luggage'
  | 'jewelry_watch'
  | 'clothing_accessories'
  | 'documents'
  | 'pets'
  | 'other';

export type ItemStatus = 'open' | 'claim_pending' | 'returned' | 'archived';

/**
 * Visual assessment of how an image appears.
 * Must always be treated as an uncertain visual signal, never proof of
 * authenticity or AI generation.
 */
export type ImageOriginAssessment =
  'photograph' | 'drawing_or_sketch' | 'synthetic_looking' | 'uncertain';

export type AnalysisConfidence = 'high' | 'medium' | 'low';

export interface ExtractedCharacteristics {
  likelyCategory: ItemCategory | 'unknown';
  colors: string[];
  brandOrText: string | null;
  shape: string | null;
  material: string | null;
  distinctiveMarks: string[];
  accessories: string[];
  imageOrigin: ImageOriginAssessment;
  imageOriginNote: string;
  confidenceNote: string;
  summary: string;
  tags: string[];
  analysisConfidence: AnalysisConfidence;
}

/**
 * Public-safe lost or found report stored in Firestore `reports/{reportId}`.
 * Private verification answers and personal contact details are intentionally excluded.
 */
export interface ItemReport {
  id: string;
  type: ReportType;
  status: ItemStatus;
  title: string;
  description: string;
  category: ItemCategory;
  locationText: string;
  eventDate: string; // ISO date YYYY-MM-DD
  colors: string[];
  brand: string | null;
  tags: string[];
  imageUrl: string | null;
  imageStoragePath: string | null;
  imageHash: string | null;
  aiCharacteristics: ExtractedCharacteristics | null;
  reporterId: string;
  reporterDisplayName: string;
  hasVerificationQuestions: boolean;
  verificationPrompts: Array<{ id: string; prompt: string; hint?: string }>;
  activeClaimId: string | null;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

export interface SearchFilters {
  query: string;
  type: ReportType | 'all';
  category: ItemCategory | 'all';
  location: string;
  dateFrom: string;
  dateTo: string;
  includeReturned: boolean;
}
