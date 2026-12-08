import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  CONSENT_TYPE_OPTIONS,
  MAX_FILES_PER_BATCH,
  MAX_IMAGE_BYTES,
  MAX_PDF_BYTES,
  type ConsentCaptureMethod,
  type ConsentFileKind,
  type ConsentLanguage,
  type ConsentSignedBy,
  type ConsentStatus,
  type ConsentUploadRecord,
  type ConsentUploadStats,
} from '@/lib/consentUploads';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Stored outside frontend/ (when running in monorepo) and outside public/ so patient consent
// files are never statically exposed and mutations never trigger Next.js dev file watchers
const PARENT_DATA_DIR = path.resolve(process.cwd(), '..', 'data');
const STORAGE_ROOT = fs.existsSync(PARENT_DATA_DIR)
  ? path.resolve(PARENT_DATA_DIR, 'consent-uploads')
  : path.resolve(process.cwd(), 'data', 'consent-uploads');
const FILES_DIR = path.resolve(STORAGE_ROOT, 'files');
const MANIFEST_PATH = path.resolve(STORAGE_ROOT, 'records.json');

const ALLOWED_STATUSES = new Set<ConsentStatus>([
  'VERIFIED',
  'PENDING_REVIEW',
  'WITNESS_PENDING',
  'REVOKED',
]);

const ALLOWED_SIGNED_BY = new Set<ConsentSignedBy>([
  'PATIENT',
  'GUARDIAN',
  'SPOUSE_RELATIVE',
  'REPRESENTATIVE',
]);

const ALLOWED_LANGUAGES = new Set<ConsentLanguage>([
  'Gujarati',
  'Hindi',
  'English',
  'Bilingual',
]);

const ALLOWED_CAPTURE_METHODS = new Set<ConsentCaptureMethod>([
  'FILE_UPLOAD',
  'CAMERA_SCAN',
  'DRAG_DROP',
]);

const ALLOWED_SORT_KEYS = new Set(['newest', 'oldest', 'patient_asc', 'title_asc']);

const ALLOWED_MIME_EXT: Record<string, 'jpg' | 'png' | 'webp' | 'pdf'> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

const EXT_TO_CANONICAL_MIME: Record<'jpg' | 'png' | 'webp' | 'pdf', string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

const EXT_LOOKUP: Record<string, 'jpg' | 'png' | 'webp' | 'pdf'> = {
  '.jpg': 'jpg',
  '.jpeg': 'jpg',
  '.png': 'png',
  '.webp': 'webp',
  '.pdf': 'pdf',
};

function ensureStorageDirs() {
  if (!fs.existsSync(STORAGE_ROOT)) {
    fs.mkdirSync(STORAGE_ROOT, { recursive: true });
  }
  if (!fs.existsSync(FILES_DIR)) {
    fs.mkdirSync(FILES_DIR, { recursive: true });
  }
}

function readRecords(): ConsentUploadRecord[] {
  ensureStorageDirs();
  if (!fs.existsSync(MANIFEST_PATH)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(MANIFEST_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((rec): rec is ConsentUploadRecord => {
      if (!rec || typeof rec !== 'object' || !rec.id || !rec.storedFileName) return false;
      const safeName = path.basename(String(rec.storedFileName));
      const fullPath = path.resolve(FILES_DIR, safeName);
      return fullPath.startsWith(FILES_DIR + path.sep) && fs.existsSync(fullPath);
    });
  } catch {
    return [];
  }
}

function writeRecordsAtomic(records: ConsentUploadRecord[]) {
  ensureStorageDirs();
  const tmpPath = path.resolve(STORAGE_ROOT, `records.${crypto.randomUUID()}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(records, null, 2), 'utf8');
  fs.renameSync(tmpPath, MANIFEST_PATH);
}

function detectVerifiedFormat(buffer: Buffer): 'jpg' | 'png' | 'webp' | 'pdf' | null {
  if (buffer.length < 5) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }
  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  // PDF: %PDF-
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'pdf';
  }
  return null;
}

function sanitizeDisplayFileName(rawName: string, fallbackExt: string): string {
  const base = path.basename(rawName || `consent.${fallbackExt}`);
  const cleaned = base
    .replace(/[\r\n\t\0"\\/:*?<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
  return cleaned || `consent.${fallbackExt}`;
}

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\0/g, '').trim().slice(0, maxLen);
}

function isValidYmd(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function computeStats(records: ConsentUploadRecord[]): ConsentUploadStats {
  const now = new Date();
  const todayYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  let verified = 0;
  let pendingReview = 0;
  let witnessPending = 0;
  let revoked = 0;
  let uploadedToday = 0;
  let imageCount = 0;
  let pdfCount = 0;

  for (const r of records) {
    if (r.status === 'VERIFIED') verified += 1;
    else if (r.status === 'PENDING_REVIEW') pendingReview += 1;
    else if (r.status === 'WITNESS_PENDING') witnessPending += 1;
    else if (r.status === 'REVOKED') revoked += 1;

    if (r.fileKind === 'PDF') pdfCount += 1;
    else imageCount += 1;

    const uploadedYmd = (r.uploadedAt || '').slice(0, 10);
    if (uploadedYmd === todayYmd || r.signedDate === todayYmd) {
      uploadedToday += 1;
    }
  }

  return {
    total: records.length,
    verified,
    pendingReview,
    witnessPending,
    revoked,
    uploadedToday,
    imageCount,
    pdfCount,
  };
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const requestedFile = searchParams.get('file');

    // Mode 1: Serve a stored consent image or PDF securely
    if (requestedFile) {
      ensureStorageDirs();
      const safeName = path.basename(requestedFile);
      if (
        safeName !== requestedFile ||
        !/^consent-[a-f0-9-]+\.(jpg|png|webp|pdf)$/i.test(safeName)
      ) {
        return NextResponse.json(
          { success: false, error: 'Invalid file identifier.' },
          { status: 400 }
        );
      }

      const fullPath = path.resolve(FILES_DIR, safeName);
      if (!fullPath.startsWith(FILES_DIR + path.sep) || !fs.existsSync(fullPath)) {
        return NextResponse.json(
          { success: false, error: 'Consent document file not found.' },
          { status: 404 }
        );
      }

      const ext = path.extname(safeName).toLowerCase().slice(1) as 'jpg' | 'png' | 'webp' | 'pdf';
      const contentType = EXT_TO_CANONICAL_MIME[ext] || 'application/octet-stream';
      const buffer = fs.readFileSync(fullPath);

      const records = readRecords();
      const matched = records.find((r) => r.storedFileName === safeName);
      const downloadName = sanitizeDisplayFileName(
        matched?.originalFileName || safeName,
        ext
      );
      const isDownload = searchParams.get('download') === '1';

      return new NextResponse(buffer, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Content-Length': String(buffer.length),
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'private, no-store, no-cache, must-revalidate',
          'Content-Disposition': `${isDownload ? 'attachment' : 'inline'}; filename="${downloadName}"`,
        },
      });
    }

    // Mode 2: Query consent upload records with server-side filters, allowlisted sort, and pagination
    const allRecords = readRecords();
    const patientId = cleanText(searchParams.get('patientId') || '', 120);
    const search = cleanText(searchParams.get('search') || '', 160).toLowerCase();
    const statusParam = cleanText(searchParams.get('status') || '', 40);
    const fileKindParam = cleanText(searchParams.get('fileKind') || '', 20).toUpperCase();
    const consentTypeId = cleanText(searchParams.get('consentTypeId') || '', 80);
    const dateFilter = cleanText(searchParams.get('dateFilter') || '', 20).toUpperCase();
    const exactDate = cleanText(searchParams.get('date') || '', 20);
    const sortParam = cleanText(searchParams.get('sort') || 'newest', 30);
    const sortKey = ALLOWED_SORT_KEYS.has(sortParam) ? sortParam : 'newest';

    const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);
    const rawLimit = Number.parseInt(searchParams.get('limit') || '10', 10) || 10;
    const limit = Math.min(50, Math.max(1, rawLimit));

    const statsBase = patientId
      ? allRecords.filter((r) => r.patientId === patientId)
      : allRecords;
    const stats = computeStats(statsBase);

    const now = new Date();
    const todayYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const filtered = allRecords.filter((r) => {
      if (patientId && r.patientId !== patientId) return false;
      if (
        statusParam &&
        statusParam !== 'ALL' &&
        ALLOWED_STATUSES.has(statusParam as ConsentStatus) &&
        r.status !== statusParam
      ) {
        return false;
      }
      if ((fileKindParam === 'IMAGE' || fileKindParam === 'PDF') && r.fileKind !== fileKindParam) {
        return false;
      }
      if (consentTypeId && consentTypeId !== 'ALL' && r.consentTypeId !== consentTypeId) {
        return false;
      }
      if (dateFilter === 'TODAY') {
        const uploadedYmd = (r.uploadedAt || '').slice(0, 10);
        if (uploadedYmd !== todayYmd && r.signedDate !== todayYmd) return false;
      }
      if (exactDate && isValidYmd(exactDate) && r.signedDate !== exactDate) {
        return false;
      }
      if (search) {
        const haystack = [
          r.title,
          r.consentTypeTitle,
          r.patientName,
          r.mrdNumber,
          r.patientMobile || '',
          r.caseNumber || '',
          r.doctorName,
          r.procedureName || '',
          r.originalFileName,
          r.signatoryName || '',
          r.witnessName || '',
          r.notes || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (sortKey === 'oldest') {
        return new Date(a.uploadedAt).getTime() - new Date(b.uploadedAt).getTime();
      }
      if (sortKey === 'patient_asc') {
        return a.patientName.localeCompare(b.patientName);
      }
      if (sortKey === 'title_asc') {
        return a.title.localeCompare(b.title);
      }
      return new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime();
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * limit;
    const paginated = filtered.slice(start, start + limit);

    return NextResponse.json(
      {
        success: true,
        records: paginated,
        total,
        page: safePage,
        limit,
        totalPages,
        stats,
      },
      {
        headers: {
          'Cache-Control': 'private, no-store, max-age=0',
        },
      }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to load consent records.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    ensureStorageDirs();
    const formData = await request.formData();

    const patientId = cleanText(formData.get('patientId'), 120);
    const patientName = cleanText(formData.get('patientName'), 160);
    const mrdNumber = cleanText(formData.get('mrdNumber'), 80);
    const patientMobile = cleanText(formData.get('patientMobile'), 40);
    const caseNumber = cleanText(formData.get('caseNumber'), 80);
    const doctorId = cleanText(formData.get('doctorId'), 80);
    const doctorName = cleanText(formData.get('doctorName'), 160) || 'Attending Doctor';
    const consentTypeId = cleanText(formData.get('consentTypeId'), 80) || 'general-opd';
    const matchedType = CONSENT_TYPE_OPTIONS.find((t) => t.id === consentTypeId);
    const consentTypeTitle =
      cleanText(formData.get('consentTypeTitle'), 200) ||
      matchedType?.title ||
      'Signed Consent Form';
    const explicitTitle = cleanText(formData.get('title'), 200);
    const procedureName =
      cleanText(formData.get('procedureName'), 200) || matchedType?.procedureName || '';
    const bodyPart = cleanText(formData.get('bodyPart'), 120);

    const rawLang = cleanText(formData.get('language'), 30) as ConsentLanguage;
    const language: ConsentLanguage = ALLOWED_LANGUAGES.has(rawLang) ? rawLang : 'Gujarati';

    const rawSignedBy = cleanText(formData.get('signedBy'), 30) as ConsentSignedBy;
    const signedBy: ConsentSignedBy = ALLOWED_SIGNED_BY.has(rawSignedBy) ? rawSignedBy : 'PATIENT';

    const signatoryName = cleanText(formData.get('signatoryName'), 160);
    const witnessName = cleanText(formData.get('witnessName'), 160);

    const rawSignedDate = cleanText(formData.get('signedDate'), 20);
    const now = new Date();
    const todayYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const signedDate = isValidYmd(rawSignedDate) ? rawSignedDate : todayYmd;

    const rawStatus = cleanText(formData.get('status'), 30) as ConsentStatus;
    const status: ConsentStatus = ALLOWED_STATUSES.has(rawStatus) ? rawStatus : 'VERIFIED';

    const rawCapture = cleanText(formData.get('captureMethod'), 30) as ConsentCaptureMethod;
    const captureMethod: ConsentCaptureMethod = ALLOWED_CAPTURE_METHODS.has(rawCapture)
      ? rawCapture
      : 'FILE_UPLOAD';

    const notes = cleanText(formData.get('notes'), 1000);
    const uploadedBy = cleanText(formData.get('uploadedBy'), 120) || 'Reception Desk';

    if (!patientId || !patientName) {
      return NextResponse.json(
        { success: false, error: 'Please select a registered patient before uploading.' },
        { status: 400 }
      );
    }

    const rawFiles: File[] = [];
    for (const entry of formData.getAll('files')) {
      if (entry instanceof File && entry.size >= 0) rawFiles.push(entry);
    }
    const singleFile = formData.get('file');
    if (singleFile instanceof File) {
      rawFiles.push(singleFile);
    }

    if (rawFiles.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Please attach at least one image or PDF consent file.' },
        { status: 400 }
      );
    }

    if (rawFiles.length > MAX_FILES_PER_BATCH) {
      return NextResponse.json(
        {
          success: false,
          error: `You can upload at most ${MAX_FILES_PER_BATCH} files in a single batch.`,
        },
        { status: 400 }
      );
    }

    // Validate all files BEFORE writing any file to disk (all-or-nothing batch integrity)
    interface ValidatedFile {
      buffer: Buffer;
      verifiedExt: 'jpg' | 'png' | 'webp' | 'pdf';
      canonicalMime: string;
      fileKind: ConsentFileKind;
      originalFileName: string;
      fileSizeBytes: number;
    }

    const validatedFiles: ValidatedFile[] = [];

    for (const file of rawFiles) {
      if (file.size === 0) {
        return NextResponse.json(
          { success: false, error: `"${file.name}" is empty (0 bytes).` },
          { status: 400 }
        );
      }

      const declaredMime = (file.type || '').toLowerCase();
      const declaredExt = path.extname(file.name || '').toLowerCase();
      const expectedFromMime = declaredMime ? ALLOWED_MIME_EXT[declaredMime] : undefined;
      const expectedFromExt = declaredExt ? EXT_LOOKUP[declaredExt] : undefined;

      if (declaredMime && !expectedFromMime) {
        return NextResponse.json(
          {
            success: false,
            error: `Unsupported file type for "${file.name}". Allowed formats: JPG, PNG, WebP, and PDF.`,
          },
          { status: 400 }
        );
      }

      if (declaredExt && !expectedFromExt) {
        return NextResponse.json(
          {
            success: false,
            error: `Unsupported file extension for "${file.name}". Allowed formats: .jpg, .jpeg, .png, .webp, .pdf.`,
          },
          { status: 400 }
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const verifiedExt = detectVerifiedFormat(buffer);

      if (!verifiedExt) {
        return NextResponse.json(
          {
            success: false,
            error: `"${file.name}" is not a valid JPG, PNG, WebP image or PDF document.`,
          },
          { status: 400 }
        );
      }

      // Guard against MIME/extension spoofing (e.g. a PDF renamed to .jpg or vice versa)
      if (expectedFromMime && expectedFromMime !== verifiedExt) {
        return NextResponse.json(
          {
            success: false,
            error: `"${file.name}" content does not match its declared file type.`,
          },
          { status: 400 }
        );
      }
      if (expectedFromExt && expectedFromExt !== verifiedExt) {
        return NextResponse.json(
          {
            success: false,
            error: `"${file.name}" content does not match its file extension.`,
          },
          { status: 400 }
        );
      }

      const isPdf = verifiedExt === 'pdf';
      const maxAllowed = isPdf ? MAX_PDF_BYTES : MAX_IMAGE_BYTES;
      if (buffer.length > maxAllowed) {
        return NextResponse.json(
          {
            success: false,
            error: `"${file.name}" exceeds the ${isPdf ? '15 MB PDF' : '10 MB image'} size limit.`,
          },
          { status: 413 }
        );
      }

      validatedFiles.push({
        buffer,
        verifiedExt,
        canonicalMime: EXT_TO_CANONICAL_MIME[verifiedExt],
        fileKind: isPdf ? 'PDF' : 'IMAGE',
        originalFileName: sanitizeDisplayFileName(file.name, verifiedExt),
        fileSizeBytes: buffer.length,
      });
    }

    const existingRecords = readRecords();
    const createdRecords: ConsentUploadRecord[] = [];
    const writtenPaths: string[] = [];

    try {
      validatedFiles.forEach((vf, index) => {
        const recordUuid = crypto.randomUUID();
        const storedFileName = `consent-${recordUuid}.${vf.verifiedExt}`;
        const destinationPath = path.resolve(FILES_DIR, storedFileName);
        if (!destinationPath.startsWith(FILES_DIR + path.sep)) {
          throw new Error('Invalid upload destination path.');
        }

        fs.writeFileSync(destinationPath, vf.buffer);
        writtenPaths.push(destinationPath);

        const timestamp = new Date().toISOString();
        const derivedFileLabel = vf.originalFileName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
        const resolvedBaseTitle = explicitTitle || derivedFileLabel || 'Signed Consent Form';
        const titleWithPage =
          explicitTitle && validatedFiles.length > 1
            ? `${resolvedBaseTitle} (Page ${index + 1} of ${validatedFiles.length})`
            : resolvedBaseTitle;

        const record: ConsentUploadRecord = {
          id: `cuf-${recordUuid}`,
          patientId,
          patientName,
          mrdNumber: mrdNumber || `MRD-${patientId}`,
          patientMobile: patientMobile || undefined,
          caseNumber: caseNumber || undefined,
          doctorId: doctorId || undefined,
          doctorName,
          consentTypeId,
          consentTypeTitle,
          title: titleWithPage,
          procedureName: procedureName || undefined,
          bodyPart: bodyPart || undefined,
          language,
          signedBy,
          signatoryName: signatoryName || undefined,
          witnessName: witnessName || undefined,
          signedDate,
          status,
          captureMethod,
          notes: notes || undefined,
          storedFileName,
          originalFileName: vf.originalFileName,
          fileExt: vf.verifiedExt,
          mimeType: vf.canonicalMime,
          fileKind: vf.fileKind,
          fileSizeBytes: vf.fileSizeBytes,
          fileUrl: `/api/consent-uploads?file=${encodeURIComponent(storedFileName)}`,
          downloadUrl: `/api/consent-uploads?file=${encodeURIComponent(storedFileName)}&download=1`,
          uploadedBy,
          uploadedAt: timestamp,
          updatedAt: timestamp,
        };

        createdRecords.push(record);
      });

      const nextRecords = [...createdRecords, ...existingRecords];
      writeRecordsAtomic(nextRecords);

      return NextResponse.json(
        {
          success: true,
          created: createdRecords,
          stats: computeStats(nextRecords),
        },
        { status: 201 }
      );
    } catch (writeErr) {
      // Roll back any written files if manifest save fails
      for (const fp of writtenPaths) {
        try {
          if (fs.existsSync(fp)) fs.unlinkSync(fp);
        } catch {}
      }
      throw writeErr;
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to upload consent form.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const id = cleanText(body?.id, 120);
    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Consent record id is required.' },
        { status: 400 }
      );
    }

    const records = readRecords();
    const idx = records.findIndex((r) => r.id === id);
    if (idx === -1) {
      return NextResponse.json(
        { success: false, error: 'Consent record not found.' },
        { status: 404 }
      );
    }

    const current = records[idx];
    const nextStatus =
      body.status && ALLOWED_STATUSES.has(body.status) ? body.status : current.status;
    const nextSignedBy =
      body.signedBy && ALLOWED_SIGNED_BY.has(body.signedBy) ? body.signedBy : current.signedBy;
    const nextLanguage =
      body.language && ALLOWED_LANGUAGES.has(body.language) ? body.language : current.language;
    const nextSignedDate =
      typeof body.signedDate === 'string' && isValidYmd(body.signedDate)
        ? body.signedDate
        : current.signedDate;

    const nextConsentTypeId =
      typeof body.consentTypeId === 'string' && body.consentTypeId.trim()
        ? cleanText(body.consentTypeId, 80)
        : current.consentTypeId;
    const matchedType = CONSENT_TYPE_OPTIONS.find((t) => t.id === nextConsentTypeId);

    const updated: ConsentUploadRecord = {
      ...current,
      title:
        typeof body.title === 'string' && body.title.trim()
          ? cleanText(body.title, 200)
          : current.title,
      consentTypeId: nextConsentTypeId,
      consentTypeTitle:
        typeof body.consentTypeTitle === 'string' && body.consentTypeTitle.trim()
          ? cleanText(body.consentTypeTitle, 200)
          : matchedType?.title || current.consentTypeTitle,
      doctorName:
        typeof body.doctorName === 'string' && body.doctorName.trim()
          ? cleanText(body.doctorName, 160)
          : current.doctorName,
      caseNumber:
        body.caseNumber !== undefined
          ? cleanText(body.caseNumber, 80) || undefined
          : current.caseNumber,
      procedureName:
        body.procedureName !== undefined
          ? cleanText(body.procedureName, 200) || undefined
          : current.procedureName,
      bodyPart:
        body.bodyPart !== undefined
          ? cleanText(body.bodyPart, 120) || undefined
          : current.bodyPart,
      language: nextLanguage,
      signedBy: nextSignedBy,
      signatoryName:
        body.signatoryName !== undefined
          ? cleanText(body.signatoryName, 160) || undefined
          : current.signatoryName,
      witnessName:
        body.witnessName !== undefined
          ? cleanText(body.witnessName, 160) || undefined
          : current.witnessName,
      signedDate: nextSignedDate,
      status: nextStatus,
      notes:
        body.notes !== undefined
          ? cleanText(body.notes, 1000) || undefined
          : current.notes,
      updatedAt: new Date().toISOString(),
    };

    const nextRecords = records.map((r) => (r.id === id ? updated : r));
    writeRecordsAtomic(nextRecords);

    return NextResponse.json({
      success: true,
      record: updated,
      stats: computeStats(nextRecords),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to update consent record.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const id = cleanText(request.nextUrl.searchParams.get('id') || '', 120);
    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Consent record id is required.' },
        { status: 400 }
      );
    }

    const records = readRecords();
    const target = records.find((r) => r.id === id);
    if (!target) {
      return NextResponse.json(
        { success: false, error: 'Consent record not found.' },
        { status: 404 }
      );
    }

    const safeName = path.basename(target.storedFileName);
    const fullPath = path.resolve(FILES_DIR, safeName);
    if (fullPath.startsWith(FILES_DIR + path.sep) && fs.existsSync(fullPath)) {
      try {
        fs.unlinkSync(fullPath);
      } catch {}
    }

    const nextRecords = records.filter((r) => r.id !== id);
    writeRecordsAtomic(nextRecords);

    return NextResponse.json({
      success: true,
      deletedId: id,
      stats: computeStats(nextRecords),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to delete consent record.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
