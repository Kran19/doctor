'use client';
import React from 'react';
import { AlertTriangle, CheckCircle2, ChevronRight, FileText, FlaskConical, Pill, Printer, Scissors, Stethoscope, X } from 'lucide-react';
import type { ConsultationSession, Patient } from '@/store';

export interface MissingDocumentationModalProps {
  patient: Patient;
  caseId: string;
  activeSession: ConsultationSession | null;
  onClose: () => void;
  onJumpToComplaints: () => void;
  onJumpToDiagnosis: () => void;
  onPrint: () => void;
  onComplete: () => void;
}

export default function MissingDocumentationModal({
  patient,
  caseId,
  activeSession,
  onClose,
  onJumpToComplaints,
  onJumpToDiagnosis,
  onPrint,
  onComplete,
}: MissingDocumentationModalProps) {
  return (
        <div
          className="modal-overlay"
          style={{ backdropFilter: 'blur(3px)', padding: 16 }}
          onClick={() => onClose()}
        >
          <div
            className="modal"
            style={{
              maxWidth: 480,
              width: '100%',
              borderRadius: 16,
              overflow: 'hidden',
              background: '#FFFFFF',
              border: '1px solid #E2E8F0',
              boxShadow: '0 24px 48px -12px rgba(15, 23, 42, 0.18)',
              padding: 0
            }}
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div style={{ padding: '20px 22px 16px', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                <div style={{
                  width: 40,
                  height: 40,
                  borderRadius: 10,
                  background: '#FEF3C7',
                  border: '1px solid #FDE68A',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>
                  <AlertTriangle size={20} color="#D97706" />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0F172A', letterSpacing: '-0.01em' }}>
                    Missing Complaint or Diagnosis
                  </h3>
                  <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#64748B', lineHeight: 1.45 }}>
                    Add a chief complaint or diagnosis before finalizing, or proceed with default general consultation notes.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onClose()}
                aria-label="Close modal"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#94A3B8',
                  cursor: 'pointer',
                  padding: 4,
                  borderRadius: 6,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '0 22px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Compact Encounter Context */}
              <div style={{
                background: '#F8FAFC',
                border: '1px solid #E2E8F0',
                borderRadius: 10,
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: 10
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                    {patient.firstName} {patient.lastName}{' '}
                    <span style={{ fontWeight: 500, color: '#64748B', fontFamily: 'monospace', fontSize: 11.5 }}>
                      {patient.mrdNumber}
                    </span>
                  </div>
                  <span style={{ fontFamily: 'monospace', fontSize: 11.5, fontWeight: 700, color: '#0369A1' }}>
                    {caseId}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', paddingTop: 8, borderTop: '1px solid #E2E8F0', fontSize: 12, color: '#475569' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <FlaskConical size={13} color="#0284C7" />
                    <span>Labs: <strong style={{ color: '#0F172A' }}>{activeSession?.investigations.length || 0}</strong></span>
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Scissors size={13} color="#7C3AED" />
                    <span>Procedures: <strong style={{ color: '#0F172A' }}>{activeSession?.procedures.length || 0}</strong></span>
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Pill size={13} color="#059669" />
                    <span>Medicines: <strong style={{ color: '#0F172A' }}>{activeSession?.prescriptions.length || 0}</strong></span>
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Scissors size={13} color="#EA580C" />
                    <span>Procedure Supplies: <strong style={{ color: '#0F172A' }}>{activeSession?.procedurePrescriptions?.length || 0}</strong></span>
                  </span>
                </div>
              </div>

              {/* Quick-Jump Actions (2 responsive cards) */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: 10 }}>
                <button
                  type="button"
                  onClick={onJumpToComplaints}
                  style={{
                    background: '#FFFFFF',
                    border: '1px solid #CBD5E1',
                    borderRadius: 10,
                    padding: '12px 14px',
                    textAlign: 'left',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    transition: 'border-color 0.15s ease, background 0.15s ease'
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.borderColor = '#0284C7';
                    e.currentTarget.style.background = '#F0F9FF';
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.borderColor = '#CBD5E1';
                    e.currentTarget.style.background = '#FFFFFF';
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                    <div style={{ width: 28, height: 28, borderRadius: 7, background: '#E0F2FE', color: '#0284C7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <FileText size={14} />
                    </div>
                    <ChevronRight size={15} color="#94A3B8" />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13, color: '#0F172A' }}>
                      Enter Complaint
                    </div>
                    <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 2 }}>
                      Tab 1 • Symptoms &amp; duration
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={onJumpToDiagnosis}
                  style={{
                    background: '#FFFFFF',
                    border: '1px solid #CBD5E1',
                    borderRadius: 10,
                    padding: '12px 14px',
                    textAlign: 'left',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    transition: 'border-color 0.15s ease, background 0.15s ease'
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.borderColor = '#7C3AED';
                    e.currentTarget.style.background = '#FAF5FF';
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.borderColor = '#CBD5E1';
                    e.currentTarget.style.background = '#FFFFFF';
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                    <div style={{ width: 28, height: 28, borderRadius: 7, background: '#EDE9FE', color: '#7C3AED', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Stethoscope size={14} />
                    </div>
                    <ChevronRight size={15} color="#94A3B8" />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13, color: '#0F172A' }}>
                      Enter Diagnosis
                    </div>
                    <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 2 }}>
                      Tab 6 • Diagnosis &amp; follow-up
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {/* Footer: 2 Actions (Print & Complete) */}
            <div style={{
              background: '#F8FAFC',
              borderTop: '1px solid #E2E8F0',
              padding: '14px 22px',
              display: 'flex',
              justifyContent: 'flex-end',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10
            }}>
              <button
                type="button"
                onClick={onPrint}
                className="btn btn-outline btn-sm"
                style={{
                  background: '#FFFFFF',
                  borderColor: '#036d92',
                  color: '#036d92',
                  padding: '8px 18px',
                  borderRadius: 8,
                  fontWeight: 700,
                  fontSize: 13,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  cursor: 'pointer'
                }}
              >
                <Printer size={15} /> Print
              </button>
              <button
                type="button"
                onClick={onComplete}
                className="btn btn-sm"
                style={{
                  background: '#059669',
                  borderColor: '#059669',
                  color: '#FFFFFF',
                  padding: '8px 20px',
                  borderRadius: 8,
                  fontWeight: 700,
                  fontSize: 13,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  cursor: 'pointer'
                }}
              >
                <CheckCircle2 size={15} /> Send to Receptionist
              </button>
            </div>
          </div>
        </div>
  );
}
