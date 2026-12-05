import { NextRequest, NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

const UPLOADS_DIR = path.join(process.cwd(), 'public', 'uploads');
const ORDER_FILE = path.join(UPLOADS_DIR, 'doctor-queue-order.json');

async function readOrder(): Promise<string[]> {
  try {
    const raw = await fs.readFile(ORDER_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.order)) {
      return parsed.order.filter((x: unknown) => typeof x === 'string');
    }
    return [];
  } catch {
    return [];
  }
}

export async function GET() {
  const order = await readOrder();
  return NextResponse.json({ success: true, order });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const order = Array.isArray(body?.order)
      ? body.order.filter((x: unknown) => typeof x === 'string')
      : [];
    await fs.mkdir(UPLOADS_DIR, { recursive: true });
    await fs.writeFile(
      ORDER_FILE,
      JSON.stringify({ order, updatedAt: new Date().toISOString() }, null, 2),
      'utf-8'
    );
    return NextResponse.json({ success: true, order });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to save queue order' },
      { status: 500 }
    );
  }
}
