import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const DATA_DIR = path.resolve(process.cwd(), 'public', 'uploads');
const DATA_FILE = path.join(DATA_DIR, 'doctor-schedules.json');

function readSchedules(): Record<string, any> {
  try {
    if (!fs.existsSync(DATA_FILE)) return {};
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeSchedules(data: Record<string, any>) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, DATA_FILE);
}

export async function GET() {
  const schedules = readSchedules();
  return NextResponse.json(
    { success: true, schedules },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { doctorId, slotDurationMins, weeklySchedule, schedule } = body || {};
    if (!doctorId || typeof doctorId !== 'string') {
      return NextResponse.json({ success: false, error: 'Missing doctorId' }, { status: 400 });
    }
    const all = readSchedules();
    all[doctorId] = {
      doctorId,
      slotDurationMins: Number(slotDurationMins) || 15,
      weeklySchedule,
      schedule: schedule || '',
      updatedAt: new Date().toISOString(),
    };
    writeSchedules(all);
    return NextResponse.json(
      { success: true, record: all[doctorId], schedules: all },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to save doctor schedule' },
      { status: 500 }
    );
  }
}
