import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const STORAGE_ROOT = path.resolve(process.cwd(), 'public', 'uploads', 'patient-reports');
const FILES_DIR = path.resolve(STORAGE_ROOT, 'files');
const MANIFEST_PATH = path.resolve(STORAGE_ROOT, 'records.json');
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_EXT_MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

export interface PatientReportRecord {
  id: string;
  patientId: string;
  patientName: string;
  mrdNumber: string;
  caseId?: string;
  title: string;
  category: string;
  reportNumber?: string;
  labName?: string;
  reportDate: string;
  doctorName: string;
  fileName: string;
  storedFileName?: string;
  fileSize: string;
  fileSizeBytes: number;
  mimeType: string;
  fileKind: 'PDF' | 'IMAGE' | 'OTHER';
  fileUrl?: string;
  downloadUrl?: string;
  uploadedAt: string;
  status: string;
}

function ensureStorageDirs() {
  if (!fs.existsSync(STORAGE_ROOT)) fs.mkdirSync(STORAGE_ROOT, { recursive: true });
  if (!fs.existsSync(FILES_DIR)) fs.mkdirSync(FILES_DIR, { recursive: true });
}

function readRecords(): PatientReportRecord[] {
  ensureStorageDirs();
  if (!fs.existsSync(MANIFEST_PATH)) return [];
  try {
    const raw = fs.readFileSync(MANIFEST_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeRecordsAtomic(records: PatientReportRecord[]) {
  ensureStorageDirs();
  const tmpPath = path.resolve(STORAGE_ROOT, `records.${crypto.randomUUID()}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(records, null, 2), 'utf8');
  fs.renameSync(tmpPath, MANIFEST_PATH);
}

function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function GET(request: NextRequest) {
  try {
    const fileParam = request.nextUrl.searchParams.get('file');
    if (fileParam) {
      const safeName = path.basename(fileParam);
      if (!/^[a-zA-Z0-9._-]+$/.test(safeName)) {
        return NextResponse.json({ success: false, error: 'Invalid file parameter' }, { status: 400 });
      }
      const fullPath = path.resolve(FILES_DIR, safeName);
      if (!fullPath.startsWith(FILES_DIR + path.sep) || !fs.existsSync(fullPath)) {
        return NextResponse.json({ success: false, error: 'File not found' }, { status: 404 });
      }
      const ext = path.extname(fullPath).toLowerCase();
      const contentType = ALLOWED_EXT_MIME[ext] || 'application/octet-stream';
      const buf = fs.readFileSync(fullPath);
      const isDownload = request.nextUrl.searchParams.get('download') === '1';
      return new NextResponse(buf, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Content-Length': String(buf.length),
          'Content-Disposition': `${isDownload ? 'attachment' : 'inline'}; filename="${safeName}"`,
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    const patientId = (request.nextUrl.searchParams.get('patientId') || '').trim();
    let records = readRecords();
    if (patientId) {
      records = records.filter(r => r.patientId === patientId);
    }
    records.sort((a, b) => new Date(b.uploadedAt || 0).getTime() - new Date(a.uploadedAt || 0).getTime());

    return NextResponse.json({ success: true, count: records.length, records });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to read patient reports' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    ensureStorageDirs();
    const formData = await request.formData();

    const patientId = String(formData.get('patientId') || '').trim();
    const title = String(formData.get('title') || '').trim();
    if (!patientId || !title) {
      return NextResponse.json(
        { success: false, error: 'patientId and title are required' },
        { status: 400 }
      );
    }

    const patientName = String(formData.get('patientName') || 'Patient').trim();
    const mrdNumber = String(formData.get('mrdNumber') || '').trim();
    const caseId = String(formData.get('caseId') || '').trim();
    const category = String(formData.get('category') || 'Lab Report').trim();
    const reportNumber = String(formData.get('reportNumber') || '').trim();
    const labName = String(formData.get('labName') || '').trim();
    const reportDate = String(formData.get('reportDate') || new Date().toISOString().split('T')[0]).trim();
    const doctorName = String(formData.get('doctorName') || '').trim();

    const fileEntry = formData.get('file');
    let fileName = String(formData.get('fileName') || '').trim();
    let storedFileName: string | undefined;
    let fileSizeBytes = 0;
    let mimeType = 'application/pdf';
    let fileKind: 'PDF' | 'IMAGE' | 'OTHER' = 'OTHER';

    if (fileEntry && typeof fileEntry !== 'string' && fileEntry.size > 0) {
      if (fileEntry.size > MAX_FILE_BYTES) {
        return NextResponse.json(
          { success: false, error: 'File exceeds maximum 10 MB limit' },
          { status: 400 }
        );
      }
      const origName = fileEntry.name || 'report.pdf';
      const ext = path.extname(origName).toLowerCase() || (fileEntry.type === 'application/pdf' ? '.pdf' : '.png');
      if (!ALLOWED_EXT_MIME[ext]) {
        return NextResponse.json(
          { success: false, error: 'Unsupported file type. Allowed: PDF, PNG, JPG, WEBP' },
          { status: 400 }
        );
      }
      const buffer = Buffer.from(await fileEntry.arrayBuffer());
      storedFileName = `rep-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
      const targetPath = path.resolve(FILES_DIR, storedFileName);
      fs.writeFileSync(targetPath, buffer);

      fileName = origName;
      fileSizeBytes = buffer.length;
      mimeType = ALLOWED_EXT_MIME[ext];
      fileKind = ext === '.pdf' ? 'PDF' : 'IMAGE';
    } else if (!fileName) {
      fileName = `${title.replace(/[^a-zA-Z0-9_-]+/g, '_')}.pdf`;
    }

    const record: PatientReportRecord = {
      id: `rep-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      patientId,
      patientName,
      mrdNumber,
      caseId: caseId || undefined,
      title,
      category,
      reportNumber: reportNumber || undefined,
      labName: labName || undefined,
      reportDate,
      doctorName: doctorName || 'Consulting Doctor',
      fileName,
      storedFileName,
      fileSize: fileSizeBytes > 0 ? formatSize(fileSizeBytes) : 'Record Only',
      fileSizeBytes,
      mimeType,
      fileKind,
      fileUrl: storedFileName ? `/api/patient-reports?file=${encodeURIComponent(storedFileName)}` : undefined,
      downloadUrl: storedFileName ? `/api/patient-reports?file=${encodeURIComponent(storedFileName)}&download=1` : undefined,
      uploadedAt: new Date().toISOString(),
      status: 'Attached to EHR',
    };

    const records = readRecords();
    records.unshift(record);
    writeRecordsAtomic(records);

    return NextResponse.json({ success: true, record }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to upload report' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const id = (request.nextUrl.searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json({ success: false, error: 'Missing id' }, { status: 400 });
    }
    const records = readRecords();
    const target = records.find(r => r.id === id);
    if (!target) {
      return NextResponse.json({ success: false, error: 'Report not found' }, { status: 404 });
    }
    if (target.storedFileName) {
      const safeName = path.basename(target.storedFileName);
      const fullPath = path.resolve(FILES_DIR, safeName);
      if (fullPath.startsWith(FILES_DIR + path.sep) && fs.existsSync(fullPath)) {
        try { fs.unlinkSync(fullPath); } catch {}
      }
    }
    const next = records.filter(r => r.id !== id);
    writeRecordsAtomic(next);
    return NextResponse.json({ success: true, deletedId: id });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to delete report' },
      { status: 500 }
    );
  }
}
