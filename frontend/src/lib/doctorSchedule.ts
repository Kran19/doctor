export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface DaySchedule {
  enabled: boolean;
  morningEnabled: boolean;
  morningStart: string; // HH:MM (24h)
  morningEnd: string;   // HH:MM (24h)
  eveningEnabled: boolean;
  eveningStart: string; // HH:MM (24h)
  eveningEnd: string;   // HH:MM (24h)
}

export type WeeklySchedule = Record<DayKey, DaySchedule>;

export const WEEK_DAYS: Array<{ key: DayKey; short: string; label: string }> = [
  { key: 'mon', short: 'Mon', label: 'Monday' },
  { key: 'tue', short: 'Tue', label: 'Tuesday' },
  { key: 'wed', short: 'Wed', label: 'Wednesday' },
  { key: 'thu', short: 'Thu', label: 'Thursday' },
  { key: 'fri', short: 'Fri', label: 'Friday' },
  { key: 'sat', short: 'Sat', label: 'Saturday' },
  { key: 'sun', short: 'Sun', label: 'Sunday' },
];

export function createDefaultWeeklySchedule(): WeeklySchedule {
  const workDay: DaySchedule = {
    enabled: true,
    morningEnabled: true,
    morningStart: '09:00',
    morningEnd: '13:00',
    eveningEnabled: true,
    eveningStart: '14:00',
    eveningEnd: '20:30',
  };
  return {
    mon: { ...workDay },
    tue: { ...workDay },
    wed: { ...workDay },
    thu: { ...workDay },
    fri: { ...workDay },
    sat: { ...workDay },
    sun: {
      enabled: false,
      morningEnabled: true,
      morningStart: '10:00',
      morningEnd: '13:00',
      eveningEnabled: false,
      eveningStart: '16:00',
      eveningEnd: '19:00',
    },
  };
}

export function cloneWeeklySchedule(schedule?: Partial<WeeklySchedule> | null): WeeklySchedule {
  const base = createDefaultWeeklySchedule();
  if (!schedule) return base;
  for (const { key } of WEEK_DAYS) {
    if (schedule[key]) {
      base[key] = { ...base[key], ...schedule[key] };
    }
  }
  return base;
}

export function timeToMinutes(hhmm: string): number {
  const [hStr, mStr] = (hhmm || '00:00').split(':');
  return (parseInt(hStr, 10) || 0) * 60 + (parseInt(mStr, 10) || 0);
}

export function minutesToHHMM(totalMins: number): string {
  const h = Math.floor(totalMins / 60) % 24;
  const m = totalMins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = (hhmm || '').split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (isNaN(h) || isNaN(m)) return hhmm;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

export function getDayKeyFromIsoDate(isoDate: string): DayKey {
  // Parse YYYY-MM-DD in local time to avoid UTC off-by-one shifts
  const parts = (isoDate || '').split('-').map(n => parseInt(n, 10));
  const d = parts.length === 3 && !parts.some(isNaN)
    ? new Date(parts[0], parts[1] - 1, parts[2])
    : new Date();
  const map: DayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  return map[d.getDay()] || 'mon';
}

export function generateShiftSlots(startStr: string, endStr: string, slotDurationMins = 15): string[] {
  const step = Math.max(5, Math.min(120, Number(slotDurationMins) || 15));
  const start = timeToMinutes(startStr);
  const end = timeToMinutes(endStr);
  if (end <= start) return [];
  const slots: string[] = [];
  for (let t = start; t < end; t += step) {
    slots.push(minutesToHHMM(t));
  }
  return slots;
}

export function generateDaySlots(daySchedule: DaySchedule, slotDurationMins = 15): string[] {
  if (!daySchedule || !daySchedule.enabled) return [];
  const slots: string[] = [];

  if (daySchedule.morningEnabled) {
    for (const s of generateShiftSlots(daySchedule.morningStart, daySchedule.morningEnd, slotDurationMins)) {
      if (!slots.includes(s)) slots.push(s);
    }
  }
  if (daySchedule.eveningEnabled) {
    for (const s of generateShiftSlots(daySchedule.eveningStart, daySchedule.eveningEnd, slotDurationMins)) {
      if (!slots.includes(s)) slots.push(s);
    }
  }
  return slots;
}

export function describeDayShifts(daySchedule: DaySchedule): string {
  if (!daySchedule || !daySchedule.enabled) return 'Off / Closed';
  const parts: string[] = [];
  if (daySchedule.morningEnabled && timeToMinutes(daySchedule.morningEnd) > timeToMinutes(daySchedule.morningStart)) {
    parts.push(`${formatTime12h(daySchedule.morningStart)}–${formatTime12h(daySchedule.morningEnd)}`);
  }
  if (daySchedule.eveningEnabled && timeToMinutes(daySchedule.eveningEnd) > timeToMinutes(daySchedule.eveningStart)) {
    parts.push(`${formatTime12h(daySchedule.eveningStart)}–${formatTime12h(daySchedule.eveningEnd)}`);
  }
  return parts.length > 0 ? parts.join(' & ') : 'Off / Closed';
}

export function summarizeWeeklySchedule(schedule: WeeklySchedule): string {
  const openDays = WEEK_DAYS.filter(d => schedule[d.key]?.enabled);
  if (openDays.length === 0) return 'No active OPD days configured';
  const sample = describeDayShifts(schedule[openDays[0].key]);
  const dayNames = openDays.length === 7
    ? 'Mon–Sun'
    : (openDays.length === 6 && !schedule.sun.enabled)
      ? 'Mon–Sat'
      : openDays.map(d => d.short).join(', ');
  return `${dayNames}: ${sample}`;
}

export function getDoctorDayScheduleForDate(
  doctor: { weeklySchedule?: WeeklySchedule; slotDurationMins?: number } | null | undefined,
  isoDate: string
): {
  dayKey: DayKey;
  dayLabel: string;
  daySchedule: DaySchedule;
  slots: string[];
  shiftSummary: string;
  slotDurationMins: number;
} {
  const dayKey = getDayKeyFromIsoDate(isoDate);
  const dayMeta = WEEK_DAYS.find(d => d.key === dayKey) || WEEK_DAYS[0];
  const weekly = cloneWeeklySchedule(doctor?.weeklySchedule);
  const daySchedule = weekly[dayKey];
  const slotDurationMins = doctor?.slotDurationMins || 15;
  const slots = generateDaySlots(daySchedule, slotDurationMins);
  return {
    dayKey,
    dayLabel: dayMeta.label,
    daySchedule,
    slots,
    shiftSummary: describeDayShifts(daySchedule),
    slotDurationMins,
  };
}
