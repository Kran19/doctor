import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { ClinicalProcedure, ClinicalImage } from '../route';

const DATA_DIR = path.resolve(process.cwd(), 'public', 'uploads', 'consultation');
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function getFilePath(caseId: string) {
  const safeId = caseId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) throw new Error('Invalid caseId');
  const resolved = path.resolve(DATA_DIR, `procedures-${safeId}.json`);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Path traversal attempt blocked');
  }
  return resolved;
}

function verifyMagicBytes(buffer: Buffer, ext: string): boolean {
  if (buffer.length < 4) return false;
  if (ext === 'jpg') return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (ext === 'png') return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  if (ext === 'webp') return buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  if (ext === 'pdf') return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  return false;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ caseId: string }> }
) {
  try {
    const { caseId } = await context.params;
    ensureDir();

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const procedureId = formData.get('procedureId') as string;
    const sessionId = formData.get('sessionId') as string;
    const sectionId = formData.get('sectionId') as string;
    const subSectionId = (formData.get('subSectionId') as string) || undefined;
    const targetType = ((formData.get('targetType') as string) || 'BEFORE') as 'BEFORE' | 'AFTER' | 'OTHER' | 'GENERAL';
    const source = ((formData.get('source') as string) || 'UPLOAD') as 'UPLOAD' | 'CAMERA' | 'DERMASCOPE' | 'FACE_SCANNER' | 'PDF';

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json({ error: 'File exceeds maximum allowed size of 10 MB' }, { status: 413 });
    }

    const normalizedMime = (file.type || '').toLowerCase();
    const ext = ALLOWED_MIME_EXT[normalizedMime];
    if (!ext) {
      return NextResponse.json(
        { error: 'Unsupported file type. Allowed: JPEG, PNG, WebP, PDF.' },
        { status: 400 }
      );
    }

    const isPdf = ext === 'pdf';
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (!verifyMagicBytes(buffer, ext)) {
      return NextResponse.json(
        { error: 'File signature does not match declared file type.' },
        { status: 400 }
      );
    }

    const safeFilename = `proc-${Date.now()}-${Math.random().toString(36).substring(2, 8)}.${ext}`;
    const destinationPath = path.resolve(DATA_DIR, safeFilename);
    if (!destinationPath.startsWith(DATA_DIR + path.sep)) {
      return NextResponse.json({ error: 'Invalid upload destination' }, { status: 400 });
    }
    fs.writeFileSync(destinationPath, buffer);

    const publicUrl = `/api/consultation-media?file=${encodeURIComponent(safeFilename)}`;

    const now = new Date();
    const d = String(now.getDate()).padStart(2, '0');
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const y = now.getFullYear();
    const dateStr = `${d}/${m}/${y}`;
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const newImage: ClinicalImage = {
      id: `img-${Date.now()}`,
      url: publicUrl,
      type: targetType,
      date: dateStr,
      time: timeStr,
      fileName: file.name,
      fileType: isPdf ? 'application/pdf' : 'image/jpeg',
      fileSize: `${(file.size / 1024).toFixed(0)} KB`,
      source,
      notes: isPdf ? `Clinical diagnostic PDF document uploaded on ${dateStr}` : `Clinical photograph captured on ${dateStr} at ${timeStr}`,
      originalCapturedAt: `${dateStr} ${timeStr}`,
      displayCapturedAt: `${dateStr} ${timeStr}`,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString()
    };

    // Load existing procedures
    const filePath = getFilePath(caseId);
    let procs: ClinicalProcedure[] = [];
    if (fs.existsSync(filePath)) {
      try {
        procs = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      } catch {}
    }

    if (procedureId && procs.length > 0) {
      const targetProc = procs.find(p => p.id === procedureId);
      if (targetProc) {
        const sess = targetProc.sessions.find(s => s.id === sessionId);
        if (sess) {
          const sec = sess.sections.find(sc => sc.id === sectionId);
          if (sec) {
            if (subSectionId && subSectionId !== 'main') {
              const sub = sec.subSections.find(sb => sb.id === subSectionId);
              if (sub) {
                sub.images = [newImage, ...sub.images];
              }
            } else if (targetType === 'BEFORE') {
              sec.beforeImages = [newImage, ...sec.beforeImages];
            } else {
              sec.afterImages = [newImage, ...sec.afterImages];
            }
          }
        }
      }
      fs.writeFileSync(filePath, JSON.stringify(procs, null, 2), 'utf8');
    }

    return NextResponse.json({
      success: true,
      image: newImage,
      procedures: procs
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to upload clinical procedure file.' },
      { status: 500 }
    );
  }
}
