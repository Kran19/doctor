import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

// Store photography documents by caseId (in-memory + filesystem backed)
const photographyStore = new Map<string, any>();

const DATA_DIR = path.resolve(process.cwd(), 'public', 'uploads', 'consultation');
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function verifyMagicBytes(buffer: Buffer, ext: string): boolean {
  if (buffer.length < 4) return false;
  if (ext === 'jpg') return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (ext === 'png') return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  if (ext === 'webp') return buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  return false;
}

function normalizeLesionMediaUrls(doc: any) {
  if (!doc || !Array.isArray(doc.images)) return doc;
  for (const img of doc.images) {
    if (img?.src && typeof img.src === 'string' && img.src.startsWith('/uploads/consultation/')) {
      const rel = img.src.slice('/uploads/consultation/'.length);
      if (rel && !rel.includes('..')) {
        img.src = `/api/consultation-media?file=${encodeURIComponent(rel)}`;
      }
    }
  }
  return doc;
}

function ensureUploadDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function getDefaultDocument(caseId: string) {
  return {
    consultationId: caseId,
    images: [
      {
        id: 'img-demo-before',
        assetId: 'asset-demo-before',
        src: '/samples/lesion-before.jpg',
        name: 'Dermoscopy-PreTreatment-Plaque.jpg',
        type: 'image/jpeg',
        size: 688883,
        width: 1024,
        height: 768,
        uploadedAt: '2026-09-24T10:00:00.000Z',
        source: 'UPLOAD',
        uploadStatus: 'uploaded',
        uploadProgress: 100
      },
      {
        id: 'img-demo-after',
        assetId: 'asset-demo-after',
        src: '/samples/lesion-after.jpg',
        name: 'Dermoscopy-PostTreatment-Clearance.jpg',
        type: 'image/jpeg',
        size: 768467,
        width: 1024,
        height: 768,
        uploadedAt: '2026-09-24T10:05:00.000Z',
        source: 'UPLOAD',
        uploadStatus: 'uploaded',
        uploadProgress: 100
      }
    ],
    markers: [
      {
        id: 'mkr-1',
        imageId: 'img-demo-before',
        type: 'ERYTHEMA_MARGIN',
        x: 0.52,
        y: 0.48,
        note: 'Central erythematous plaque with mild irregular margin',
        label: '1',
        createdAt: '2026-09-24T10:01:00.000Z',
        updatedAt: '2026-09-24T10:01:00.000Z'
      },
      {
        id: 'mkr-2',
        imageId: 'img-demo-before',
        type: 'ACTIVE_INDURATION',
        x: 0.44,
        y: 0.53,
        note: 'Mild palpable induration and erythema perimeter',
        label: '2',
        createdAt: '2026-09-24T10:02:00.000Z',
        updatedAt: '2026-09-24T10:02:00.000Z'
      }
    ],
    selectedImageId: 'img-demo-before',
    beforeImageId: 'img-demo-before',
    afterImageId: 'img-demo-after',
    comparisonPosition: 50,
    efficacyPercentage: 85,
    efficacySource: 'MANUAL'
  };
}

function getDocFilePath(caseId: string) {
  const safeId = caseId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) throw new Error('Invalid caseId');
  const root = path.resolve(DATA_DIR);
  const resolved = path.resolve(root, `doc-${safeId}.json`);
  if (!resolved.startsWith(root + path.sep)) {
    throw new Error('Path traversal attempt blocked');
  }
  return resolved;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ caseId: string }> }
) {
  try {
    const { caseId } = await context.params;
    ensureUploadDir();

    let doc = photographyStore.get(caseId);

    // Also check local json file persistence if available
    const docFilePath = getDocFilePath(caseId);
    if (!doc && fs.existsSync(docFilePath)) {
      try {
        const fileContent = fs.readFileSync(docFilePath, 'utf8');
        doc = JSON.parse(fileContent);
        photographyStore.set(caseId, doc);
      } catch {
        // Fallback to default
      }
    }

    if (!doc || !Array.isArray(doc.images) || doc.images.length === 0) {
      doc = getDefaultDocument(caseId);
      photographyStore.set(caseId, doc);
    } else {
      normalizeLesionMediaUrls(doc);
    }

    return NextResponse.json(
      { photography: doc },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to load consultation photography.' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ caseId: string }> }
) {
  try {
    const { caseId } = await context.params;
    ensureUploadDir();

    const body = await request.json();
    if (!body || body.consultationId !== caseId) {
      return NextResponse.json(
        { error: 'Invalid photography payload: consultation ID mismatch.' },
        { status: 400 }
      );
    }

    photographyStore.set(caseId, body);

    // Persist to disk
    const docFilePath = getDocFilePath(caseId);
    fs.writeFileSync(docFilePath, JSON.stringify(body, null, 2), 'utf8');

    return NextResponse.json(
      { success: true, photography: body },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to save consultation photography.' },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ caseId: string }> }
) {
  try {
    const { caseId } = await context.params;
    ensureUploadDir();

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const imageId = (formData.get('imageId') as string) || crypto.randomUUID();

    if (!file) {
      return NextResponse.json(
        { error: 'No image file uploaded.' },
        { status: 400 }
      );
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: 'File exceeds maximum allowed size of 10 MB.' },
        { status: 413 }
      );
    }

    const normalizedMime = (file.type || '').toLowerCase();
    const ext = ALLOWED_MIME_EXT[normalizedMime];
    if (!ext) {
      return NextResponse.json(
        { error: 'Unsupported image type. Allowed: JPEG, PNG, WebP.' },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (!verifyMagicBytes(buffer, ext)) {
      return NextResponse.json(
        { error: 'Image signature does not match declared file type.' },
        { status: 400 }
      );
    }

    const safeFilename = `lesion-${Date.now()}-${imageId.replace(/[^a-zA-Z0-9_-]/g, '')}.${ext}`;
    const destinationPath = path.resolve(DATA_DIR, safeFilename);
    if (!destinationPath.startsWith(DATA_DIR + path.sep)) {
      return NextResponse.json({ error: 'Invalid upload destination.' }, { status: 400 });
    }
    fs.writeFileSync(destinationPath, buffer);

    const publicUrl = `/api/consultation-media?file=${encodeURIComponent(safeFilename)}`;

    return NextResponse.json(
      {
        assetId: `asset-${imageId}`,
        src: publicUrl
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to upload consultation photo.' },
      { status: 500 }
    );
  }
}
