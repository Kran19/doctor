import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

export interface WaitingScreenImage {
  id: string;
  url: string;
  fileName: string;
  uploadedAt: string;
}

export interface WaitingScreenManifest {
  images: WaitingScreenImage[];
  slideIntervalSeconds: number;
  announcement: string;
  updatedAt: string;
}

const UPLOAD_DIR = path.resolve(process.cwd(), 'public', 'uploads', 'waiting-screen');
const MANIFEST_PATH = path.resolve(UPLOAD_DIR, 'manifest.json');
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const DEFAULT_ANNOUNCEMENT =
  'Please keep your Token Slip and previous prescriptions ready when your token is called.  •  OPD Timings: Morning 09:00 AM – 01:00 PM | Evening 04:00 PM – 08:00 PM.';

function ensureDir() {
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
}

function extractFilenameFromUrl(url: string): string | null {
  if (!url) return null;
  if (url.startsWith('/api/waiting-screen-media?file=')) {
    const raw = decodeURIComponent(url.split('file=')[1] || '');
    return raw ? path.basename(raw) : null;
  }
  if (url.startsWith('/uploads/waiting-screen/')) {
    return path.basename(url);
  }
  return null;
}

function readManifest(): WaitingScreenManifest {
  ensureDir();
  if (fs.existsSync(MANIFEST_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
      const validImages = Array.isArray(parsed.images)
        ? parsed.images
            .map((img: WaitingScreenImage) => {
              const fileName = extractFilenameFromUrl(img?.url || '');
              if (!fileName) return null;
              const fullPath = path.resolve(UPLOAD_DIR, fileName);
              if (!fullPath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(fullPath)) return null;
              return {
                ...img,
                url: `/api/waiting-screen-media?file=${encodeURIComponent(fileName)}`,
              };
            })
            .filter(Boolean) as WaitingScreenImage[]
        : [];
      return {
        images: validImages,
        slideIntervalSeconds:
          typeof parsed.slideIntervalSeconds === 'number' && parsed.slideIntervalSeconds >= 3
            ? parsed.slideIntervalSeconds
            : 6,
        announcement:
          typeof parsed.announcement === 'string' && parsed.announcement.trim()
            ? parsed.announcement
            : DEFAULT_ANNOUNCEMENT,
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    } catch {}
  }
  return {
    images: [],
    slideIntervalSeconds: 6,
    announcement: DEFAULT_ANNOUNCEMENT,
    updatedAt: new Date().toISOString(),
  };
}

function writeManifest(manifest: WaitingScreenManifest) {
  ensureDir();
  const next: WaitingScreenManifest = {
    ...manifest,
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(next, null, 2), 'utf8');
  return next;
}

function verifyMagicBytes(buffer: Buffer, ext: string): boolean {
  if (buffer.length < 4) return false;
  if (ext === 'jpg') return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (ext === 'png') return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  if (ext === 'webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const requestedFile = searchParams.get('file');
    if (requestedFile) {
      ensureDir();
      const safeName = path.basename(requestedFile);
      const filePath = path.resolve(UPLOAD_DIR, safeName);
      if (!filePath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(filePath)) {
        return NextResponse.json({ success: false, error: 'Image not found' }, { status: 404 });
      }
      const ext = path.extname(safeName).toLowerCase();
      const contentType =
        ext === '.png' ? 'image/png' :
        ext === '.webp' ? 'image/webp' : 'image/jpeg';
      const fileBuffer = fs.readFileSync(filePath);
      return new NextResponse(fileBuffer, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Cache-Control': 'public, max-age=31536000, immutable',
        },
      });
    }

    const manifest = readManifest();
    return NextResponse.json(
      { success: true, data: manifest },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to read waiting screen media' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    ensureDir();
    const formData = await request.formData();
    const uploadedEntries = formData.getAll('files');
    const singleFile = formData.get('file');
    const files: File[] = [];

    uploadedEntries.forEach(entry => {
      if (entry instanceof File) files.push(entry);
    });
    if (singleFile instanceof File) {
      files.push(singleFile);
    }

    if (files.length === 0) {
      return NextResponse.json({ success: false, error: 'No image files provided.' }, { status: 400 });
    }

    const manifest = readManifest();
    const added: WaitingScreenImage[] = [];

    for (const file of files) {
      if (file.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { success: false, error: `"${file.name}" exceeds the 10 MB limit.` },
          { status: 413 }
        );
      }

      const normalizedMime = (file.type || '').toLowerCase();
      const ext = ALLOWED_MIME_EXT[normalizedMime];
      if (!ext) {
        return NextResponse.json(
          { success: false, error: `Unsupported file type for "${file.name}". Allowed: JPEG, PNG, WebP.` },
          { status: 400 }
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      if (!verifyMagicBytes(buffer, ext)) {
        return NextResponse.json(
          { success: false, error: `Invalid image signature for "${file.name}".` },
          { status: 400 }
        );
      }

      const safeFilename = `tv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const destinationPath = path.resolve(UPLOAD_DIR, safeFilename);
      if (!destinationPath.startsWith(UPLOAD_DIR + path.sep)) {
        return NextResponse.json({ success: false, error: 'Invalid upload destination.' }, { status: 400 });
      }

      fs.writeFileSync(destinationPath, buffer);

      added.push({
        id: `ws-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        url: `/api/waiting-screen-media?file=${encodeURIComponent(safeFilename)}`,
        fileName: file.name,
        uploadedAt: new Date().toISOString(),
      });
    }

    const updated = writeManifest({
      ...manifest,
      images: [...manifest.images, ...added],
    });

    return NextResponse.json({ success: true, added, data: updated });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to upload waiting screen image.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const manifest = readManifest();

    const nextInterval =
      typeof body.slideIntervalSeconds === 'number'
        ? Math.max(3, Math.min(60, Math.round(body.slideIntervalSeconds)))
        : manifest.slideIntervalSeconds;

    const nextAnnouncement =
      typeof body.announcement === 'string' && body.announcement.trim()
        ? body.announcement.trim()
        : manifest.announcement;

    let nextImages = manifest.images;
    if (Array.isArray(body.imageIds)) {
      const byId = new Map(manifest.images.map(img => [img.id, img]));
      const reordered = body.imageIds
        .map((id: string) => byId.get(id))
        .filter(Boolean) as WaitingScreenImage[];
      if (reordered.length === manifest.images.length) {
        nextImages = reordered;
      }
    }

    const updated = writeManifest({
      ...manifest,
      images: nextImages,
      slideIntervalSeconds: nextInterval,
      announcement: nextAnnouncement,
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update waiting screen settings.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ success: false, error: 'Image id is required.' }, { status: 400 });
    }

    const manifest = readManifest();
    const target = manifest.images.find(img => img.id === id);
    const targetFileName = target ? extractFilenameFromUrl(target.url) : null;
    if (targetFileName) {
      const filePath = path.resolve(UPLOAD_DIR, targetFileName);
      if (filePath.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch {}
      }
    }

    const updated = writeManifest({
      ...manifest,
      images: manifest.images.filter(img => img.id !== id),
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to delete image.' },
      { status: 500 }
    );
  }
}
