import { TWELVE_CONSENT_TEMPLATES } from '@/data/consentTemplates';

export type ConsentStatus = 'VERIFIED' | 'PENDING_REVIEW' | 'WITNESS_PENDING' | 'REVOKED';
export type ConsentSignedBy = 'PATIENT' | 'GUARDIAN' | 'SPOUSE_RELATIVE' | 'REPRESENTATIVE';
export type ConsentLanguage = 'Gujarati' | 'Hindi' | 'English' | 'Bilingual';
export type ConsentCaptureMethod = 'FILE_UPLOAD' | 'CAMERA_SCAN' | 'DRAG_DROP';
export type ConsentFileKind = 'IMAGE' | 'PDF';

export interface ConsentUploadRecord {
  id: string;
  patientId: string;
  patientName: string;
  mrdNumber: string;
  patientMobile?: string;
  caseNumber?: string;
  doctorId?: string;
  doctorName: string;
  consentTypeId: string;
  consentTypeTitle: string;
  title: string;
  procedureName?: string;
  bodyPart?: string;
  language: ConsentLanguage;
  signedBy: ConsentSignedBy;
  signatoryName?: string;
  witnessName?: string;
  signedDate: string;
  status: ConsentStatus;
  captureMethod: ConsentCaptureMethod;
  notes?: string;
  storedFileName: string;
  originalFileName: string;
  fileExt: 'jpg' | 'png' | 'webp' | 'pdf';
  mimeType: string;
  fileKind: ConsentFileKind;
  fileSizeBytes: number;
  fileUrl: string;
  downloadUrl: string;
  uploadedBy: string;
  uploadedAt: string;
  updatedAt: string;
}

export interface ConsentUploadStats {
  total: number;
  verified: number;
  pendingReview: number;
  witnessPending: number;
  revoked: number;
  uploadedToday: number;
  imageCount: number;
  pdfCount: number;
}

export interface ConsentUploadListResponse {
  success: boolean;
  records: ConsentUploadRecord[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  stats: ConsentUploadStats;
  error?: string;
}

export interface ConsentTypeOption {
  id: string;
  title: string;
  procedureName: string;
  group: 'Standard Procedure Consents' | 'General & Clinic Consents';
}

export const GENERAL_CONSENT_TYPES: ConsentTypeOption[] = [
  {
    id: 'general-opd',
    title: 'General OPD Consultation & Treatment Consent',
    procedureName: 'GENERAL OPD EXAMINATION & TREATMENT',
    group: 'General & Clinic Consents',
  },
  {
    id: 'clinical-photography',
    title: 'Clinical Photography & Case Documentation Consent',
    procedureName: 'BEFORE / AFTER CLINICAL PHOTOGRAPHY',
    group: 'General & Clinic Consents',
  },
  {
    id: 'local-anesthesia',
    title: 'Local / Topical Anesthesia Consent',
    procedureName: 'LOCAL / TOPICAL ANESTHESIA ADMINISTRATION',
    group: 'General & Clinic Consents',
  },
  {
    id: 'minor-procedure',
    title: 'Minor OPD Surgical Procedure & Biopsy Consent',
    procedureName: 'MINOR OPD SURGERY / BIOPSY',
    group: 'General & Clinic Consents',
  },
  {
    id: 'guardian-minor',
    title: 'Minor / Pediatric Guardian Consent',
    procedureName: 'GUARDIAN AUTHORIZATION FOR MINOR PATIENT',
    group: 'General & Clinic Consents',
  },
  {
    id: 'custom',
    title: 'Other / Custom Signed Consent Form',
    procedureName: 'CUSTOM CLINICAL CONSENT',
    group: 'General & Clinic Consents',
  },
];

export const CONSENT_TYPE_OPTIONS: ConsentTypeOption[] = [
  ...TWELVE_CONSENT_TEMPLATES.map((t) => ({
    id: t.id,
    title: `${t.templateNo}. ${t.title}`,
    procedureName: t.procedureName,
    group: 'Standard Procedure Consents' as const,
  })),
  ...GENERAL_CONSENT_TYPES,
];

export const CONSENT_STATUS_META: Record<
  ConsentStatus,
  { label: string; badgeClass: string; dotColor: string; description: string }
> = {
  VERIFIED: {
    label: 'Verified & Signed',
    badgeClass: 'badge-success',
    dotColor: '#059669',
    description: 'Signed consent checked and filed to patient chart',
  },
  PENDING_REVIEW: {
    label: 'Pending Review',
    badgeClass: 'badge-warning',
    dotColor: '#D97706',
    description: 'Uploaded at reception; awaiting clinician verification',
  },
  WITNESS_PENDING: {
    label: 'Witness Pending',
    badgeClass: 'badge-orange',
    dotColor: '#EA580C',
    description: 'Patient signed; witness countersignature still needed',
  },
  REVOKED: {
    label: 'Revoked / Replaced',
    badgeClass: 'badge-danger',
    dotColor: '#DC2626',
    description: 'Superseded by a newer consent or withdrawn by patient',
  },
};

export const SIGNED_BY_LABELS: Record<ConsentSignedBy, string> = {
  PATIENT: 'Patient (Self)',
  GUARDIAN: 'Parent / Legal Guardian',
  SPOUSE_RELATIVE: 'Spouse / Next of Kin',
  REPRESENTATIVE: 'Authorized Representative',
};

export const LANGUAGE_OPTIONS: ConsentLanguage[] = ['Gujarati', 'Hindi', 'English', 'Bilingual'];

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_FILES_PER_BATCH = 10;

export const ACCEPTED_FILE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.pdf'];
export const ACCEPTED_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
];

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDisplayDate(isoOrYmd?: string): string {
  if (!isoOrYmd) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrYmd)) {
    const [y, m, d] = isoOrYmd.split('-');
    return `${d}/${m}/${y}`;
  }
  const dt = new Date(isoOrYmd);
  if (Number.isNaN(dt.getTime())) return isoOrYmd;
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDisplayDateTime(iso?: string): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function getTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function findConsentTypeOption(id?: string): ConsentTypeOption {
  return (
    CONSENT_TYPE_OPTIONS.find((opt) => opt.id === id) ||
    GENERAL_CONSENT_TYPES[0]
  );
}
