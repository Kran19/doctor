'use client';
import React from 'react';
import { AlertTriangle, Ban, Clock, X } from 'lucide-react';
import type { ProcedureExecutionItem } from '@/store';

export interface CancelProcedureModalProps {
  cancelModalState: any;
  handleCancelSession: (...args: any[]) => void;
  setCancelModalState: any;
  uniqueProcedures: ProcedureExecutionItem[];
}

export default function CancelProcedureModal({
  cancelModalState,
  handleCancelSession,
  setCancelModalState,
  uniqueProcedures,
}: CancelProcedureModalProps) {
        const targetSession = uniqueProcedures.find(p => p.id === cancelModalState.procedureId);
        return (
          <div className="modal-backdrop" style={{ zIndex: 9999, backdropFilter: 'blur(4px)', background: 'rgba(15, 23, 42, 0.65)' }}>
            <div
              className="modal"
              style={{
                maxWidth: 580,
                width: '94%',
                borderRadius: 14,
                overflow: 'hidden',
                border: '1px solid #FECACA',
                boxShadow: '0 25px 50px -12px rgba(185, 28, 28, 0.25), 0 10px 25px -5px rgba(0, 0, 0, 0.3)',
                background: '#FFFFFF',
                animation: 'modalFadeIn 0.2s ease-out'
              }}
            >
              {/* Header */}
              <div
                style={{
                  background: 'linear-gradient(135deg, #FEF2F2 0%, #FEE2E2 100%)',
                  borderBottom: '1.5px solid #FECACA',
                  padding: '16px 20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 10,
                      background: 'linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)',
                      color: '#FFFFFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: '0 4px 10px rgba(220, 38, 38, 0.35)'
                    }}
                  >
                    <Ban size={22} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: 16, fontWeight: 900, color: '#991B1B', margin: 0, letterSpacing: -0.2 }}>
                      * Cancel Treatment Protocol Session
                    </h3>
                    <p style={{ fontSize: 12, color: '#B91C1C', margin: '2px 0 0 0', fontWeight: 600 }}>
                      Record reason &amp; follow-up adjustment for patient session
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCancelModalState({ ...cancelModalState, isOpen: false })}
                  className="btn btn-ghost btn-icon"
                  style={{ color: '#991B1B', borderRadius: 8, padding: 6 }}
                  title="Close cancellation dialog"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Target Session Context Pill */}
              <div style={{ background: '#FFF1F2', padding: '10px 20px', borderBottom: '1px solid #FFE4E6', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                  <span style={{ fontWeight: 800, color: '#9F1239' }}>Target Session:</span>
                  <span className="badge" style={{ background: '#E11D48', color: '#FFFFFF', fontWeight: 900, fontSize: 11 }}>
                    Session {targetSession?.sessionsCount || '2/4'}
                  </span>
                  <span style={{ fontWeight: 700, color: '#0F172A' }}>
                    {targetSession?.procedureName || 'HAIR REMOVAL - DIODE'}
                  </span>
                  <span style={{ color: '#94A3B8' }}>•</span>
                  <span style={{ fontWeight: 700, color: '#036d92' }}>
                    {targetSession?.bodyPart || 'FACE'}
                  </span>
                </div>
                <div style={{ fontSize: 11.5, color: '#475569' }}>
                  Scheduled: <strong style={{ fontFamily: 'monospace', color: '#0F172A' }}>{targetSession?.scheduledDate || '14/04/2026'}</strong>
                </div>
              </div>

              {/* Modal Body */}
              <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* 1. Reason Selection Cards */}
                <div>
                  <label style={{ display: 'block', fontWeight: 800, fontSize: 12, color: '#1E293B', marginBottom: 8 }}>
                    Select Cancellation Reason *
                  </label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {[
                      {
                        key: 'Not tacken further interested',
                        title: 'Not tacken further interested',
                        subtitle: '(Patient discontinued / not interested)',
                        badge: 'Discontinued'
                      },
                      {
                        key: 'NOT TACKEN - Not avelibal',
                        title: 'NOT TACKEN - Not avelibal',
                        subtitle: '(Patient unavailable / out of town)',
                        badge: 'Unavailable'
                      },
                      {
                        key: '20/04/2026 f/u date',
                        title: '20/04/2026 f/u date',
                        subtitle: '(Rescheduled to new follow-up date)',
                        badge: 'Rescheduled'
                      }
                    ].map(opt => {
                      const isSelected = cancelModalState.reason === opt.key;
                      return (
                        <div
                          key={opt.key}
                          onClick={() => {
                            setCancelModalState({
                              ...cancelModalState,
                              reason: opt.key,
                              customNote: opt.key === '20/04/2026 f/u date'
                                ? '20/04/2026 f/u date (Rescheduled to new follow-up date)'
                                : opt.key,
                              rescheduledDate: opt.key === '20/04/2026 f/u date' ? '20/04/2026' : cancelModalState.rescheduledDate
                            });
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '11px 14px',
                            borderRadius: 10,
                            border: isSelected ? '2px solid #DC2626' : '1.5px solid #E2E8F0',
                            background: isSelected ? '#FEF2F2' : '#FFFFFF',
                            cursor: 'pointer',
                            boxShadow: isSelected ? '0 2px 8px rgba(220, 38, 38, 0.12)' : 'none',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <input
                              type="radio"
                              name="cancelReasonRadio"
                              checked={isSelected}
                              onChange={() => {}}
                              style={{ accentColor: '#DC2626', width: 17, height: 17, cursor: 'pointer' }}
                            />
                            <div>
                              <div style={{ fontWeight: 800, fontSize: 13, color: isSelected ? '#991B1B' : '#1E293B' }}>
                                {opt.title}
                              </div>
                              <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 1 }}>
                                {opt.subtitle}
                              </div>
                            </div>
                          </div>
                          <span
                            className="badge"
                            style={{
                              fontSize: 10,
                              fontWeight: 800,
                              background: isSelected ? '#DC2626' : '#F1F5F9',
                              color: isSelected ? '#FFFFFF' : '#64748B'
                            }}
                          >
                            {opt.badge}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Custom Clinical Remarks / Doctor Notes */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                    <label style={{ fontWeight: 800, fontSize: 12, color: '#334155' }}>
                      Custom Clinical Remarks / Doctor Notes
                    </label>
                    <span style={{ fontSize: 10.5, color: '#64748B' }}>Direct writable</span>
                  </div>
                  <input
                    type="text"
                    className="form-input"
                    value={cancelModalState.customNote}
                    onChange={e => setCancelModalState({ ...cancelModalState, customNote: e.target.value })}
                    placeholder="NOT TACKEN - Not avelibal"
                    style={{ height: 38, fontSize: 12.5, fontWeight: 600, color: '#1E293B' }}
                  />
                </div>

                {/* 3. Rescheduled F/U Date & Rate Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 12 }}>
                  <div>
                    <label style={{ display: 'block', fontWeight: 800, fontSize: 12, color: '#334155', marginBottom: 5 }}>
                      Rescheduled F/U Date
                    </label>
                    <div style={{ position: 'relative' }}>
                      <input
                        type="text"
                        className="form-input"
                        value={cancelModalState.rescheduledDate}
                        onChange={e => setCancelModalState({ ...cancelModalState, rescheduledDate: e.target.value })}
                        placeholder="20/04/2026"
                        style={{ height: 36, fontSize: 12.5, fontWeight: 800, fontFamily: 'monospace', paddingLeft: 30, color: '#0F172A' }}
                      />
                      <Clock size={14} color="#64748B" style={{ position: 'absolute', left: 9, top: 11 }} />
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontWeight: 800, fontSize: 12, color: '#334155', marginBottom: 5 }}>
                      Rate (₹)
                    </label>
                    <div style={{ position: 'relative' }}>
                      <input
                        type="number"
                        className="form-input"
                        value={cancelModalState.rate}
                        onChange={e => setCancelModalState({ ...cancelModalState, rate: parseFloat(e.target.value) || 0 })}
                        placeholder="2000"
                        style={{ height: 36, fontSize: 13, fontWeight: 900, paddingLeft: 26, color: '#036d92' }}
                      />
                      <span style={{ position: 'absolute', left: 10, top: 9, fontWeight: 900, color: '#64748B', fontSize: 12 }}>₹</span>
                    </div>
                  </div>
                </div>

                {/* Safety Warning Note */}
                <div style={{ padding: '9px 12px', background: '#FEF2F2', borderRadius: 8, border: '1px solid #FECACA', display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: '#991B1B' }}>
                  <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                  <span>
                    Cancelling this session updates patient records, flags status as <strong>Cancelled/Delayed</strong>, and adjusts the collected vs pending fee summary.
                  </span>
                </div>
              </div>

              {/* Modal Footer */}
              <div
                style={{
                  background: '#F8FAFC',
                  borderTop: '1px solid #E2E8F0',
                  padding: '14px 20px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <button
                  type="button"
                  onClick={() => setCancelModalState({ ...cancelModalState, isOpen: false })}
                  className="btn btn-outline"
                  style={{ background: '#FFFFFF', borderColor: '#CBD5E1', color: '#475569', fontWeight: 700, fontSize: 12, padding: '7px 16px' }}
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (cancelModalState.procedureId) {
                      handleCancelSession(
                        cancelModalState.procedureId,
                        cancelModalState.reason,
                        cancelModalState.customNote,
                        cancelModalState.rescheduledDate,
                        cancelModalState.rate
                      );
                    }
                    setCancelModalState({
                      isOpen: false,
                      procedureId: null,
                      reason: 'NOT TACKEN - Not avelibal',
                      customNote: 'NOT TACKEN - Not avelibal',
                      rescheduledDate: '20/04/2026',
                      rate: 2000
                    });
                  }}
                  className="btn btn-danger"
                  style={{
                    background: 'linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)',
                    borderColor: '#DC2626',
                    fontWeight: 900,
                    fontSize: 12.5,
                    padding: '8px 20px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 7,
                    boxShadow: '0 4px 12px rgba(220, 38, 38, 0.35)'
                  }}
                >
                  <Ban size={15} /> Confirm *cancle setion
                </button>
              </div>
            </div>
          </div>
        );
}
