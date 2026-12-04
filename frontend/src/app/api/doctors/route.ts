import { NextRequest, NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';
import { DOCTORS } from '@/store/seedData';
import type { Doctor } from '@/store/types';
import {
  cloneWeeklySchedule,
  summarizeWeeklySchedule,
  type WeeklySchedule,
} from '@/lib/doctorSchedule';

export const dynamic = 'force-dynamic';

const UPLOADS_DIR = path.join(process.cwd(), 'public', 'uploads');
const DOCTORS_FILE = path.join(UPLOADS_DIR, 'doctors-directory.json');
const SCHEDULES_FILE = path.join(UPLOADS_DIR, 'doctor-schedules.json');

const AVATAR_COLORS = [
  'linear-gradient(135deg,#6366F1,#818CF8)',
  'linear-gradient(135deg,#0284C7,#0369A1)',
  'linear-gradient(135deg,#10B981,#34D399)',
  'linear-gradient(135deg,#F59E0B,#FCD34D)',
  'linear-gradient(135deg,#EF4444,#FB7185)',
  'linear-gradient(135deg,#8B5CF6,#A78BFA)',
  'linear-gradient(135deg,#EC4899,#F472B6)',
];

function computeInitials(name: string): string {
  return (
    name
      .replace(/^Dr\.?\s*/i, '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map(part => part[0])
      .join('')
      .toUpperCase()
      .slice(0, 2) || 'DR'
  );
}

async function readSchedulesMap(): Promise<Record<string, any>> {
  try {
    const raw = await fs.readFile(SCHEDULES_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function writeSchedulesMap(map: Record<string, any>) {
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  await fs.writeFile(SCHEDULES_FILE, JSON.stringify(map, null, 2), 'utf-8');
}

function normalizeDoctor(doc: Partial<Doctor>, index = 0, existing?: Doctor): Doctor {
  const name = (doc.name ?? existing?.name ?? 'Dr. Unknown').trim();
  const weeklySchedule: WeeklySchedule = cloneWeeklySchedule(
    doc.weeklySchedule || existing?.weeklySchedule
  );
  const slotDurationMins = Number(doc.slotDurationMins ?? existing?.slotDurationMins ?? 15) || 15;
  const schedule =
    (doc.schedule ?? existing?.schedule)?.trim() || summarizeWeeklySchedule(weeklySchedule);

  return {
    id: doc.id || existing?.id || `doc-${Date.now()}`,
    name,
    specialization: (doc.specialization ?? existing?.specialization ?? 'General Medicine').trim(),
    initials: doc.initials || computeInitials(name),
    avatarColor:
      doc.avatarColor || existing?.avatarColor || AVATAR_COLORS[index % AVATAR_COLORS.length],
    room: (doc.room ?? existing?.room ?? 'Cabin 1 (Room 101)').trim(),
    email: (doc.email ?? existing?.email ?? '').trim(),
    phone: (doc.phone ?? existing?.phone ?? '').trim(),
    qualification: (doc.qualification ?? existing?.qualification ?? 'MBBS, MD').trim(),
    registrationNumber: (doc.registrationNumber ?? existing?.registrationNumber ?? '').trim(),
    consultationFee: Number(doc.consultationFee ?? existing?.consultationFee ?? 500),
    followUpFee: Number(doc.followUpFee ?? existing?.followUpFee ?? 300),
    emergencyFee: Number(doc.emergencyFee ?? existing?.emergencyFee ?? 800),
    teleconsultationFee: Number(doc.teleconsultationFee ?? existing?.teleconsultationFee ?? 450),
    followUpValidityDays: Number(doc.followUpValidityDays ?? existing?.followUpValidityDays ?? 7),
    slotDurationMins,
    schedule,
    weeklySchedule,
    status: (doc.status ?? existing?.status ?? 'ACTIVE') as Doctor['status'],
    totalConsultations: Number(doc.totalConsultations ?? existing?.totalConsultations ?? 0),
    rating: Number(doc.rating ?? existing?.rating ?? 5.0),
  };
}

async function readDoctorsList(): Promise<Doctor[]> {
  const schedulesMap = await readSchedulesMap();
  let list: Doctor[] | null = null;

  try {
    const raw = await fs.readFile(DOCTORS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      list = parsed;
    }
  } catch {
    list = null;
  }

  const base = list ?? DOCTORS;
  return base.map((doc, idx) => {
    const savedSchedule = schedulesMap[doc.id];
    const merged = savedSchedule
      ? {
          ...doc,
          slotDurationMins: savedSchedule.slotDurationMins || doc.slotDurationMins || 15,
          weeklySchedule: savedSchedule.weeklySchedule || doc.weeklySchedule,
          schedule: savedSchedule.schedule || doc.schedule,
        }
      : doc;
    return normalizeDoctor(merged, idx, doc);
  });
}

async function writeDoctorsList(doctors: Doctor[]) {
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  await fs.writeFile(DOCTORS_FILE, JSON.stringify(doctors, null, 2), 'utf-8');
}

export async function GET() {
  try {
    const doctors = await readDoctorsList();
    return NextResponse.json({ success: true, doctors });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to read doctors' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body?.name || !String(body.name).trim()) {
      return NextResponse.json(
        { success: false, error: 'Doctor name is required' },
        { status: 400 }
      );
    }

    const doctors = await readDoctorsList();
    const newDoctor = normalizeDoctor(
      {
        ...body,
        id: body.id || `doc-${Date.now()}`,
      },
      doctors.length
    );

    const updated = [newDoctor, ...doctors.filter(d => d.id !== newDoctor.id)];
    await writeDoctorsList(updated);

    // Sync schedule entry as well
    const schedulesMap = await readSchedulesMap();
    schedulesMap[newDoctor.id] = {
      doctorId: newDoctor.id,
      slotDurationMins: newDoctor.slotDurationMins || 15,
      weeklySchedule: cloneWeeklySchedule(newDoctor.weeklySchedule),
      schedule: newDoctor.schedule,
      updatedAt: new Date().toISOString(),
    };
    await writeSchedulesMap(schedulesMap);

    return NextResponse.json({ success: true, doctor: newDoctor, doctors: updated }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to add doctor' },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const id = body?.id;
    if (!id) {
      return NextResponse.json({ success: false, error: 'Doctor id is required' }, { status: 400 });
    }

    const doctors = await readDoctorsList();
    const idx = doctors.findIndex(d => d.id === id);
    if (idx === -1) {
      return NextResponse.json({ success: false, error: 'Doctor not found' }, { status: 404 });
    }

    const existing = doctors[idx];
    const updatedDoc = normalizeDoctor(
      {
        ...existing,
        ...body,
        id: existing.id,
        initials: body.name ? computeInitials(body.name) : existing.initials,
      },
      idx,
      existing
    );

    const updated = doctors.map(d => (d.id === id ? updatedDoc : d));
    await writeDoctorsList(updated);

    // Keep doctor-schedules.json aligned if schedule/slotDurationMins was updated
    if (body.weeklySchedule || body.slotDurationMins || body.schedule) {
      const schedulesMap = await readSchedulesMap();
      schedulesMap[updatedDoc.id] = {
        doctorId: updatedDoc.id,
        slotDurationMins: updatedDoc.slotDurationMins || 15,
        weeklySchedule: cloneWeeklySchedule(updatedDoc.weeklySchedule),
        schedule: updatedDoc.schedule,
        updatedAt: new Date().toISOString(),
      };
      await writeSchedulesMap(schedulesMap);
    }

    return NextResponse.json({ success: true, doctor: updatedDoc, doctors: updated });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update doctor' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ success: false, error: 'Doctor id is required' }, { status: 400 });
    }

    const doctors = await readDoctorsList();
    const exists = doctors.some(d => d.id === id);
    if (!exists) {
      return NextResponse.json({ success: false, error: 'Doctor not found' }, { status: 404 });
    }

    const updated = doctors.filter(d => d.id !== id);
    await writeDoctorsList(updated);

    // Clean up schedule entry if present
    const schedulesMap = await readSchedulesMap();
    if (schedulesMap[id]) {
      delete schedulesMap[id];
      await writeSchedulesMap(schedulesMap);
    }

    return NextResponse.json({ success: true, deletedId: id, doctors: updated });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to delete doctor' },
      { status: 500 }
    );
  }
}
