'use client';
import React from 'react';
import { ExternalLink, History, Search, X } from 'lucide-react';
import Link from 'next/link';
import type { ClinicalRecord, Patient } from '@/store';

export interface VisitHistoryModalProps {
  historySearchQuery: string;
  patient: Patient;
  patientClinicalRecords: Array<ClinicalRecord & { visitNumber?: number; caseId?: string }>;
  setHistorySearchQuery: (q: string) => void;
  setShowPastVitalsModal: (open: boolean) => void;
}

export default function VisitHistoryModal({
  historySearchQuery,
  patient,
  patientClinicalRecords,
  setHistorySearchQuery,
  setShowPastVitalsModal,
}: VisitHistoryModalProps) {
  return (
        <div className="modal-overlay" style={{ zIndex: 1200 }} onClick={() => setShowPastVitalsModal(false)}>
          <div
            className="modal modal-lg"
            style={{
              maxWidth: 920,
              width: '95vw',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              padding: 0,
              borderRadius: 12,
              overflow: 'hidden',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)'
            }}
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div
              className="modal-header"
              style={{
                background: '#F8FAFC',
                borderBottom: '1px solid #E2E8F0',
                padding: '14px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <History size={16} color="#036d92" />
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0F172A' }}>
                    Visit History ({patientClinicalRecords.length})
                  </h3>
                </div>
                <div style={{ fontSize: 12, color: '#64748B', marginTop: 3 }}>
                  <strong style={{ color: '#0F172A' }}>{patient.firstName} {patient.lastName}</strong> • <span style={{ fontFamily: 'monospace' }}>{patient.mrdNumber}</span> • {patient.age} Yrs ({patient.gender === 'M' ? 'Male' : 'Female'})
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ position: 'relative', width: 220 }}>
                  <Search size={14} style={{ position: 'absolute', left: 10, top: 8, color: '#94A3B8' }} />
                  <input
                    type="text"
                    placeholder="Filter visits..."
                    value={historySearchQuery}
                    onChange={e => setHistorySearchQuery(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '5px 26px 5px 30px',
                      fontSize: 12,
                      borderRadius: 6,
                      border: '1px solid #CBD5E1',
                      outline: 'none'
                    }}
                  />
                  {historySearchQuery && (
                    <button
                      type="button"
                      onClick={() => setHistorySearchQuery('')}
                      style={{ position: 'absolute', right: 8, top: 6, border: 'none', background: 'none', cursor: 'pointer', color: '#94A3B8' }}
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => setShowPastVitalsModal(false)}
                  style={{ color: '#475569' }}
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Modal Body: Read-Only Chronological Visit History */}
            <div
              className="modal-body"
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '18px 20px',
                background: '#F8FAFC'
              }}
            >
              {(() => {
                const filteredVisits = patientClinicalRecords.filter(rec => {
                  if (!historySearchQuery.trim()) return true;
                  const q = historySearchQuery.toLowerCase();
                  return (
                    rec.date.toLowerCase().includes(q) ||
                    rec.department.toLowerCase().includes(q) ||
                    rec.doctorName.toLowerCase().includes(q) ||
                    rec.diagnosis.toLowerCase().includes(q) ||
                    rec.chiefComplaint.toLowerCase().includes(q) ||
                    rec.prescription?.some(p => p.medicine.toLowerCase().includes(q))
                  );
                });

                if (filteredVisits.length === 0) {
                  return (
                    <div style={{ textAlign: 'center', padding: '36px 20px', color: '#64748B' }}>
                      <History size={32} style={{ margin: '0 auto 8px', color: '#94A3B8' }} />
                      <div style={{ fontWeight: 600 }}>No past visits found.</div>
                    </div>
                  );
                }

                return filteredVisits.map(rec => (
                  <div
                    key={rec.id}
                    style={{
                      background: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: 10,
                      marginBottom: 14,
                      overflow: 'hidden'
                    }}
                  >
                    {/* Visit Header */}
                    <div
                      style={{
                        padding: '10px 16px',
                        background: '#F1F5F9',
                        borderBottom: '1px solid #E2E8F0',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 8
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontWeight: 800, fontSize: 12, color: '#036d92' }}>
                          Visit #{rec.visitNumber}
                        </span>
                        <span style={{ fontWeight: 700, fontSize: 12, color: '#475569', fontFamily: 'monospace' }}>
                          {rec.date}
                        </span>
                        <span style={{ fontWeight: 800, fontSize: 13, color: '#0F172A' }}>
                          {rec.department}
                        </span>
                        <span style={{ fontSize: 12, color: '#64748B' }}>
                          • {rec.doctorName}
                        </span>
                      </div>
                      {rec.followUpDate && (
                        <span style={{ fontSize: 11.5, color: '#64748B' }}>
                          Follow-up: <strong style={{ color: '#0F172A' }}>{rec.followUpDate}</strong>
                        </span>
                      )}
                    </div>

                    {/* Visit Body (Read-Only) */}
                    <div style={{ padding: '14px 16px', fontSize: 12.5, color: '#334155', lineHeight: 1.55 }}>
                      <div style={{ marginBottom: 8 }}>
                        <strong style={{ color: '#0F172A' }}>Diagnosis:</strong>{' '}
                        <span style={{ color: '#0369A1', fontWeight: 700 }}>{rec.diagnosis}</span>
                      </div>

                      <div style={{ marginBottom: 10 }}>
                        <strong style={{ color: '#0F172A' }}>Chief Complaint:</strong> {rec.chiefComplaint}
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          gap: 14,
                          background: '#F8FAFC',
                          border: '1px solid #E2E8F0',
                          padding: '7px 12px',
                          borderRadius: 6,
                          marginBottom: rec.prescription && rec.prescription.length > 0 ? 10 : 0,
                          fontSize: 12
                        }}
                      >
                        <span><strong style={{ color: '#64748B' }}>BP:</strong> {rec.vitals.bp} mmHg</span>
                        <span><strong style={{ color: '#64748B' }}>Pulse:</strong> {rec.vitals.pulse} bpm</span>
                        <span><strong style={{ color: '#64748B' }}>Temp:</strong> {rec.vitals.temp} °F</span>
                        <span><strong style={{ color: '#64748B' }}>Weight:</strong> {rec.vitals.weight} kg</span>
                        <span><strong style={{ color: '#64748B' }}>SpO2:</strong> {rec.vitals.spo2}%</span>
                      </div>

                      {rec.prescription && rec.prescription.length > 0 && (
                        <div>
                          <div style={{ fontSize: 11, fontWeight: 800, color: '#64748B', textTransform: 'uppercase', marginBottom: 4 }}>
                            Prescriptions ({rec.prescription.length})
                          </div>
                          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12 }}>
                            {rec.prescription.map((rx, idx) => (
                              <li key={idx} style={{ marginBottom: 3 }}>
                                <strong style={{ color: '#0F172A' }}>{rx.medicine}</strong>{' '}
                                <span style={{ color: '#64748B' }}>({rx.dosage} • {rx.duration}) — {rx.instructions}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                ));
              })()}
            </div>

            {/* Modal Footer */}
            <div
              className="modal-footer"
              style={{
                background: '#FFFFFF',
                borderTop: '1px solid #E2E8F0',
                padding: '12px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <Link
                href={`/doctor/patients/${patient.id}/history`}
                target="_blank"
                className="btn btn-outline btn-sm"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  color: '#036d92',
                  borderColor: '#036d92',
                  fontSize: 12,
                  fontWeight: 600
                }}
              >
                <ExternalLink size={13} /> Open Read-Only History Page
              </Link>

              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ background: '#036d92', borderColor: '#036d92', fontSize: 12, fontWeight: 700, padding: '7px 20px' }}
                onClick={() => setShowPastVitalsModal(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
  );
}
