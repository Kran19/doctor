'use client';
import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Calendar, CheckCircle2, Stethoscope, Clock, UserPlus,
  ShieldCheck, ChevronDown, ChevronRight, ArrowUpRight, Pill, RefreshCw
} from 'lucide-react';
import {
  useAppointmentStore,
  useBillingStore,
  useConsultationStore,
  usePatientStore,
  usePharmacyStore,
  useQueueStore,
} from '@/store';
import { consultationApi } from '@/services/apiClient';

interface TimelineEvent {
  id: string;
  ts: number;
  dateDisplay: string;
  timeDisplay: string;
  type: 'BOOKING' | 'CHECKIN' | 'CASE_OPENED' | 'CONSULTATION' | 'REGISTRATION';
  title: string;
  caseNumber?: string;
  doctorName?: string;
  description: string;
  details?: {
    scheduledFor?: string;
    vitals?: string;
    diagnosis?: string;
    complaint?: string;
    prescription?: string;
    procedures?: string;
    drugVisit?: string;
    billStatus?: string;
  };
}

function formatDateAndTime(raw?: string | null): { date: string; time: string; ts: number } {
  if (!raw) return { date: '—', time: '', ts: 0 };
  const str = String(raw).trim();
  const parsed = Date.parse(str);
  if (!isNaN(parsed)) {
    const d = new Date(parsed);
    const hasTime = /T\d{2}:\d{2}/.test(str) || /\d{2}:\d{2}/.test(str);
    return {
      date: d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      time: hasTime ? d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }) : '',
      ts: parsed,
    };
  }
  return { date: str, time: '', ts: 0 };
}

export interface EncounterTimelineProps {
  patientId: string;
  backendConsultations?: any[];
  onSelectCase?: (caseId: string) => void;
}

export default function EncounterTimeline({
  patientId,
  backendConsultations,
  onSelectCase,
}: EncounterTimelineProps) {
  const pathname = usePathname();
  const isDoctorView = pathname?.startsWith('/doctor');

  const patient = usePatientStore(s => (s.patients || []).find(p => p.id === patientId)) ||
    usePatientStore.getState().getPatientById(patientId);

  const { queue } = useQueueStore();
  const { sessions } = useConsultationStore();
  const { bills } = useBillingStore();
  const { appointments } = useAppointmentStore();
  const { pharmacyRequests } = usePharmacyStore();

  const [fetchedConsultations, setFetchedConsultations] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<string>('ALL');

  const loadConsultations = () => {
    if (!patientId) return;
    setIsLoading(true);
    consultationApi.getByPatientId(patientId)
      .then((res: any) => {
        if (res?.success && Array.isArray(res.data)) {
          setFetchedConsultations(res.data);
        }
      })
      .catch(() => {})
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    if (backendConsultations !== undefined) return;
    loadConsultations();
  }, [patientId, backendConsultations]);

  const consultations = backendConsultations !== undefined ? backendConsultations : fetchedConsultations;

  const eventsToDisplay = useMemo<TimelineEvent[]>(() => {
    const events: TimelineEvent[] = [];
    const seenCases = new Map<string, TimelineEvent>();

    const getCaseBillSummary = (caseNo?: string) => {
      if (!caseNo) return undefined;
      const lower = caseNo.toLowerCase();
      const matched = (bills || []).find(b => (b.encounterId || '').toLowerCase() === lower);
      if (!matched) return undefined;
      if (matched.status === 'FOC') return `FOC · Consultation Waived (${matched.invoiceNumber})`;
      if (matched.balance > 0) {
        return `${matched.status} · Net ₹${matched.netAmount} (Paid ₹${matched.collectedAmount}, Balance ₹${matched.balance})`;
      }
      return `PAID · ₹${matched.netAmount} (${matched.invoiceNumber})`;
    };

    const getDrugVisitSummary = (caseNo?: string) => {
      if (!caseNo) return undefined;
      const lower = caseNo.toLowerCase();
      const req = (pharmacyRequests || []).find(r => (r.caseId || '').toLowerCase() === lower);
      if (!req) return undefined;
      const medCount = Array.isArray(req.medicines) ? req.medicines.length : 0;
      const supCount = Array.isArray(req.procedureSupplies) ? req.procedureSupplies.length : 0;
      if (req.status === 'COMPLETED') {
        return `YES (Pharmacist Approved · ${medCount} Medicines, ${supCount} Procedure Supplies)`;
      }
      return `NO (${req.status.replace('_', ' ')} · Awaiting Pharmacist Mark Completed ✓)`;
    };

    // 1. Live PostgreSQL Consultations (most comprehensive source)
    (consultations || []).forEach((c: any) => {
      const caseNo = c.case_id || c.caseId;
      if (!caseNo) return;
      const key = caseNo.toLowerCase();
      const matchedQ = (queue || []).find(q => (q.caseNumber || '').toLowerCase() === key);
      const localSess = sessions?.[caseNo];

      const rawTs = c.completed_at || c.updated_at || c.started_at || c.created_at;
      const { date, time, ts } = formatDateAndTime(rawTs);

      const firstComplaint = Array.isArray(c.chief_complaints) && c.chief_complaints[0]
        ? (typeof c.chief_complaints[0] === 'string'
            ? c.chief_complaints[0]
            : c.chief_complaints[0].complaint || '')
        : '';
      const complaintText = firstComplaint || c.hpi || localSess?.complaints?.presentComplaint || '';
      const diagText = c.final_diagnosis || c.provisional_diagnosis || localSess?.diagnosis?.finalDiagnosis || localSess?.diagnosis?.provisional || '';

      const v = c.vitals;
      const vitalsText = v
        ? [
            v.bp_systolic && v.bp_diastolic ? `BP ${v.bp_systolic}/${v.bp_diastolic} mmHg` : null,
            v.pulse_rate ? `Pulse ${v.pulse_rate} bpm` : null,
            v.temperature_f ? `Temp ${v.temperature_f} °F` : null,
            v.spo2_percent ? `SpO2 ${v.spo2_percent}%` : null,
            v.weight_kg ? `Weight ${v.weight_kg} kg` : null,
          ].filter(Boolean).join(', ')
        : (matchedQ?.vitals
            ? `BP ${matchedQ.vitals.bloodPressure}, Pulse ${matchedQ.vitals.pulse} bpm`
            : undefined);

      const rxList = Array.isArray(c.prescriptions) ? c.prescriptions : [];
      const rxSummary = rxList.length > 0
        ? rxList.map((r: any) => r.drug_name || r.brandName || r.drugName).filter(Boolean).join(', ')
        : undefined;

      const procList = Array.isArray(c.procedures) ? c.procedures : [];
      const procSummary = procList.length > 0
        ? procList.map((p: any) => p.procedure_name || p.name).filter(Boolean).join(', ')
        : undefined;

      const statusLabel = matchedQ?.status || c.status || 'IN_PROGRESS';
      const doctorName = matchedQ?.doctorName || c.doctor_name || 'Consulting Doctor';
      const tokenPart = matchedQ?.tokenDisplay ? ` (Token: ${matchedQ.tokenDisplay})` : '';

      const ev: TimelineEvent = {
        id: `cons-${c.id || caseNo}`,
        ts,
        dateDisplay: date,
        timeDisplay: time,
        type: (c.status === 'COMPLETED' || matchedQ?.status === 'COMPLETED') ? 'CONSULTATION' : 'CASE_OPENED',
        title: `Encounter Case #${caseNo}${matchedQ?.visitType ? ` · ${matchedQ.visitType}` : ''}`,
        caseNumber: caseNo,
        doctorName,
        description: `Clinical encounter with ${doctorName}${tokenPart}. Status: ${statusLabel}.`,
        details: {
          complaint: complaintText || undefined,
          diagnosis: diagText || undefined,
          vitals: vitalsText || undefined,
          prescription: rxSummary,
          procedures: procSummary,
          drugVisit: getDrugVisitSummary(caseNo),
          billStatus: getCaseBillSummary(caseNo),
        },
      };
      seenCases.set(key, ev);
      events.push(ev);
    });

    // 2. Queue entries not yet in PostgreSQL consultations
    (queue || [])
      .filter(q => q.patientId === patientId)
      .forEach(q => {
        const key = (q.caseNumber || '').toLowerCase();
        if (key && seenCases.has(key)) return;
        const session = q.caseNumber ? sessions?.[q.caseNumber] : undefined;
        const now = Date.now();
        const ev: TimelineEvent = {
          id: `q-${q.id}`,
          ts: now,
          dateDisplay: 'Today',
          timeDisplay: q.checkInTime || q.appointmentTime || '',
          type: q.status === 'COMPLETED' ? 'CONSULTATION' : 'CASE_OPENED',
          title: `Encounter Case #${q.caseNumber} · ${q.visitType}`,
          caseNumber: q.caseNumber,
          doctorName: q.doctorName,
          description: `OPD encounter with ${q.doctorName} (Token: ${q.tokenDisplay}). Status: ${q.status}.`,
          details: {
            vitals: q.vitals
              ? `BP ${q.vitals.bloodPressure}, Pulse ${q.vitals.pulse} bpm, Temp ${q.vitals.temperature} °F`
              : undefined,
            complaint: session?.complaints?.presentComplaint || q.complaintNotes || undefined,
            diagnosis: session?.diagnosis?.finalDiagnosis || session?.diagnosis?.provisional || undefined,
            drugVisit: getDrugVisitSummary(q.caseNumber),
            billStatus: getCaseBillSummary(q.caseNumber),
          },
        };
        if (key) seenCases.set(key, ev);
        events.push(ev);
      });

    // 3. Bills whose caseId wasn't covered above (historical invoices)
    (bills || [])
      .filter(b => b.patientId === patientId && b.encounterId)
      .forEach(b => {
        const key = (b.encounterId || '').toLowerCase();
        if (seenCases.has(key)) return;
        const { date, time, ts } = formatDateAndTime(b.date);
        const ev: TimelineEvent = {
          id: `bill-ev-${b.id}`,
          ts,
          dateDisplay: date,
          timeDisplay: time,
          type: 'CONSULTATION',
          title: `Billed Visit Case #${b.encounterId}`,
          caseNumber: b.encounterId,
          doctorName: b.doctorName,
          description: `Invoice ${b.invoiceNumber} (${b.status}) — Net ₹${b.netAmount}.`,
          details: {
            drugVisit: getDrugVisitSummary(b.encounterId),
            billStatus: getCaseBillSummary(b.encounterId),
          },
        };
        seenCases.set(key, ev);
        events.push(ev);
      });

    // 4. Appointments
    (appointments || [])
      .filter(a => a.patientId === patientId)
      .forEach(a => {
        const raw = a.date ? `${a.date}${a.time ? ` ${a.time}` : ''}` : '';
        const { date, ts } = formatDateAndTime(a.date);
        events.push({
          id: `apt-${a.id}`,
          ts: ts || Date.parse(raw) || 0,
          dateDisplay: date,
          timeDisplay: a.time || '',
          type: 'BOOKING',
          title: `Appointment with ${a.doctorName}`,
          doctorName: a.doctorName,
          description: `${a.visitType || 'Consultation'} scheduled with ${a.doctorName}. Status: ${a.status}.${a.remarks ? ` Note: ${a.remarks}` : ''}`,
          details: {
            scheduledFor: `${date}${a.time ? ` at ${a.time}` : ''}`,
          },
        });
      });

    // 5. Real Patient Registration Event
    if (patient) {
      const { date, time, ts } = formatDateAndTime(patient.createdAt);
      events.push({
        id: `reg-${patient.id}`,
        ts: ts || 1,
        dateDisplay: date,
        timeDisplay: time,
        type: 'REGISTRATION',
        title: 'Patient Registration & Lifetime MRD Issued',
        doctorName: 'Reception Desk',
        description: `Patient registered in MedFlow EHR with lifetime Hospital ID ${patient.mrdNumber}.`,
        details: {
          billStatus: patient.isFoc ? 'Registered (FOC Eligible)' : 'Patient file created',
        },
      });
    }

    return events.sort((a, b) => b.ts - a.ts);
  }, [consultations, queue, sessions, bills, appointments, pharmacyRequests, patient, patientId]);

  const filteredEvents = eventsToDisplay.filter(ev => {
    if (filterType === 'ALL') return true;
    if (filterType === 'CONSULTATIONS') return ev.type === 'CONSULTATION' || ev.type === 'CASE_OPENED';
    if (filterType === 'BOOKINGS') return ev.type === 'BOOKING';
    if (filterType === 'CHECKINS') return ev.type === 'CHECKIN' || ev.type === 'REGISTRATION';
    return true;
  });

  const getTypeBadge = (type: TimelineEvent['type']) => {
    switch (type) {
      case 'CASE_OPENED':
        return { label: 'Active Case', bg: '#0284C7', color: '#FFFFFF', icon: Stethoscope };
      case 'CONSULTATION':
        return { label: 'Consultation', bg: '#10B981', color: '#FFFFFF', icon: ShieldCheck };
      case 'CHECKIN':
        return { label: 'Check-in', bg: '#F59E0B', color: '#FFFFFF', icon: CheckCircle2 };
      case 'BOOKING':
        return { label: 'Appointment', bg: '#6366F1', color: '#FFFFFF', icon: Calendar };
      case 'REGISTRATION':
        return { label: 'Registration', bg: '#8B5CF6', color: '#FFFFFF', icon: UserPlus };
      default:
        return { label: 'Event', bg: '#64748B', color: '#FFFFFF', icon: Clock };
    }
  };

  return (
    <div className="card" data-testid="encounter-timeline-card" style={{ marginBottom: 20, border: '1px solid #E2E8F0', borderRadius: 12, boxShadow: '0 1px 4px rgba(15,23,42,0.03)' }}>
      <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, padding: '14px 18px', borderBottom: '1px solid #F1F5F9' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Calendar size={16} color="#0369A1" />
          <span style={{ fontSize: 14.5, fontWeight: 800, color: '#0F172A' }}>
            Visit &amp; Encounter Ledger
          </span>
          {isLoading && <RefreshCw size={13} className="spin" color="#64748B" />}
        </div>

        {/* Filter Chips */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {[
            { id: 'ALL', label: `All Events (${eventsToDisplay.length})` },
            { id: 'CONSULTATIONS', label: 'Consultations & Cases' },
            { id: 'BOOKINGS', label: 'Appointments' },
            { id: 'CHECKINS', label: 'Registration' },
          ].map(f => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterType(f.id)}
              className={`btn btn-sm ${filterType === f.id ? 'btn-primary' : 'btn-outline'}`}
              style={{ fontSize: 11.5, padding: '4px 10px', height: 28 }}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="card-body" style={{ padding: '24px 20px' }}>
        {filteredEvents.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '36px 0', color: 'var(--text-muted)' }}>
            <Clock size={36} style={{ margin: '0 auto 10px', opacity: 0.5 }} />
            <div style={{ fontWeight: 700, fontSize: 14 }}>No encounters found matching the filter.</div>
          </div>
        ) : (
          <div style={{ position: 'relative', paddingLeft: 28, borderLeft: '3px solid #E2E8F0', marginLeft: 12 }}>
            {filteredEvents.map((event, idx) => {
              const badge = getTypeBadge(event.type);
              const Icon = badge.icon;
              const isExpanded = expandedEventId === event.id;
              const hasAnyDetail = Boolean(
                event.details && Object.values(event.details).some(v => Boolean(v))
              );

              return (
                <div key={event.id} style={{ marginBottom: idx === filteredEvents.length - 1 ? 0 : 20, position: 'relative' }}>
                  {/* Timeline Node Dot */}
                  <div
                    style={{
                      position: 'absolute',
                      left: -38,
                      top: 4,
                      width: 22,
                      height: 22,
                      borderRadius: '50%',
                      background: badge.bg,
                      color: badge.color,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      border: '3px solid #FFFFFF',
                      boxShadow: '0 0 0 2px #CBD5E1',
                      zIndex: 2
                    }}
                  >
                    <Icon size={11} strokeWidth={2.5} />
                  </div>

                  {/* Card Event Container */}
                  <div
                    style={{
                      background: isExpanded ? '#FFFFFF' : '#F8FAFC',
                      border: isExpanded ? '1.5px solid var(--primary)' : '1px solid #E2E8F0',
                      borderRadius: 10,
                      padding: '14px 16px',
                      transition: 'all 0.2s ease',
                      boxShadow: isExpanded ? '0 4px 12px rgba(0,0,0,0.06)' : 'none'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span
                          style={{
                            background: badge.bg,
                            color: badge.color,
                            fontSize: 10.5,
                            fontWeight: 800,
                            padding: '2px 8px',
                            borderRadius: 4,
                            textTransform: 'uppercase',
                            letterSpacing: '0.4px'
                          }}
                        >
                          {badge.label}
                        </span>

                        <span style={{ fontSize: 13, fontWeight: 800, color: '#0F172A' }}>
                          {event.dateDisplay}{event.timeDisplay ? `, ${event.timeDisplay}` : ''}
                        </span>

                        {event.caseNumber && (
                          <span
                            style={{
                              background: '#E0F2FE',
                              color: '#0369A1',
                              fontFamily: 'monospace',
                              fontWeight: 800,
                              fontSize: 11.5,
                              padding: '2px 7px',
                              borderRadius: 4,
                              border: '1px solid #BAE6FD'
                            }}
                          >
                            Case #{event.caseNumber}
                          </span>
                        )}
                      </div>

                      {event.doctorName && (
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', display: 'flex', alignItems: 'center', gap: 4 }}>
                          <Stethoscope size={13} color="var(--primary)" />
                          {event.doctorName}
                        </div>
                      )}
                    </div>

                    <p style={{ fontSize: 13, color: '#334155', marginTop: 8, lineHeight: 1.5, marginBottom: 0 }}>
                      {event.description}
                    </p>

                    {(hasAnyDetail || event.caseNumber) && (
                      <div style={{ marginTop: 10 }}>
                        <button
                          type="button"
                          onClick={() => setExpandedEventId(isExpanded ? null : event.id)}
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            color: 'var(--primary)',
                            fontSize: 12,
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            cursor: 'pointer'
                          }}
                        >
                          {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                          {isExpanded ? 'Hide Encounter Details' : 'View Encounter Record & Findings'}
                        </button>

                        {isExpanded && (
                          <div
                            style={{
                              marginTop: 10,
                              padding: 12,
                              background: '#F1F5F9',
                              borderRadius: 6,
                              fontSize: 12,
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 6
                            }}
                          >
                            {event.details?.scheduledFor && (
                              <div>
                                <strong style={{ color: '#475569' }}>Scheduled Time:</strong> {event.details.scheduledFor}
                              </div>
                            )}
                            {event.details?.complaint && (
                              <div>
                                <strong style={{ color: '#475569' }}>Chief Complaints:</strong> {event.details.complaint}
                              </div>
                            )}
                            {event.details?.diagnosis && (
                              <div>
                                <strong style={{ color: '#475569' }}>Clinical Diagnosis:</strong> {event.details.diagnosis}
                              </div>
                            )}
                            {event.details?.vitals && (
                              <div>
                                <strong style={{ color: '#475569' }}>Recorded Vitals:</strong> {event.details.vitals}
                              </div>
                            )}
                            {event.details?.prescription && (
                              <div>
                                <strong style={{ color: '#475569' }}>Prescriptions:</strong> {event.details.prescription}
                              </div>
                            )}
                            {event.details?.procedures && (
                              <div>
                                <strong style={{ color: '#475569' }}>Procedures:</strong> {event.details.procedures}
                              </div>
                            )}
                            {event.details?.drugVisit && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                                <Pill size={12} color="#0369A1" />
                                <strong style={{ color: '#475569' }}>Drug Visit:</strong> {event.details.drugVisit}
                              </div>
                            )}
                            {event.details?.billStatus && (
                              <div>
                                <strong style={{ color: '#475569' }}>Billing / Invoice Status:</strong> {event.details.billStatus}
                              </div>
                            )}
                            {event.caseNumber && (
                              <div style={{ marginTop: 6, paddingTop: 6, borderTop: '1px solid #E2E8F0', display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                                {onSelectCase && (
                                  <button
                                    type="button"
                                    onClick={() => onSelectCase(event.caseNumber!)}
                                    style={{
                                      background: 'none',
                                      border: 'none',
                                      padding: 0,
                                      fontSize: 11.5,
                                      fontWeight: 700,
                                      color: '#0369A1',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 4,
                                      cursor: 'pointer'
                                    }}
                                  >
                                    Load Case #{event.caseNumber} in Patient File <ArrowUpRight size={13} />
                                  </button>
                                )}
                                {isDoctorView ? (
                                  <Link
                                    href={`/doctor/consultation/${event.caseNumber}`}
                                    style={{
                                      fontSize: 11.5,
                                      fontWeight: 700,
                                      color: 'var(--primary)',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 4
                                    }}
                                  >
                                    Open Doctor Consultation Dossier <ArrowUpRight size={13} />
                                  </Link>
                                ) : (
                                  <Link
                                    href={`/reception/billing?caseId=${encodeURIComponent(event.caseNumber)}`}
                                    style={{
                                      fontSize: 11.5,
                                      fontWeight: 700,
                                      color: 'var(--primary)',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 4
                                    }}
                                  >
                                    Open Billing for Case #{event.caseNumber} <ArrowUpRight size={13} />
                                  </Link>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
