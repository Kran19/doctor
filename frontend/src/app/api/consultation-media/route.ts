import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ROOT_DIR = path.resolve(process.cwd(), 'public', 'uploads', 'consultation');

const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.pdf': 'application/pdf',
};

export async function GET(request: NextRequest) {
  try {
    const rawFile = request.nextUrl.searchParams.get('file') || '';
    if (!rawFile || rawFile.includes('..') || rawFile.startsWith('/') || rawFile.startsWith('\\')) {
      return NextResponse.json({ error: 'Invalid file parameter' }, { status: 400 });
    }

    // Allow either `<filename>` or `photos/<filename>`
    const normalized = rawFile.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!/^(photos\/)?[a-zA-Z0-9._-]+$/.test(normalized)) {
      return NextResponse.json({ error: 'Invalid file name' }, { status: 400 });
    }

    const fullPath = path.resolve(ROOT_DIR, normalized);
    if (!fullPath.startsWith(ROOT_DIR + path.sep)) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    if (!fs.existsSync(fullPath)) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }

    const ext = path.extname(fullPath).toLowerCase();
    const contentType = MIME_BY_EXT[ext] || 'application/octet-stream';
    const buffer = fs.readFileSync(fullPath);

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(buffer.length),
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to serve consultation media' },
      { status: 500 }
    );
  }
}
