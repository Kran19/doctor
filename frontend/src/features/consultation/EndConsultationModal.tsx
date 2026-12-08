'use client';
import React from 'react';
import { CheckCircle2, Printer, Send, X } from 'lucide-react';
import type { ConsultationSession, Patient } from '@/store';

export interface EndConsultationModalProps {
  patient: Patient;
  caseId: string;
  activeSession: ConsultationSession | null;
  nextStage?: string;
  setNextStage?: (stage: any) => void;
  grossSubtotal?: number;
  netEstimatedBill?: number;
  onClose: () => void;
  onOpenPrintPreview: () => void;
  onConfirmComplete: () => void;
}

export default function EndConsultationModal({
  patient,
  caseId,
  activeSession,
  onClose,
  onOpenPrintPreview,
  onConfirmComplete,
}: EndConsultationModalProps) {
  return (
        <div className="modal-overlay" onClick={() => onClose()}>
          <div className="modal modal-lg" style={{ maxWidth: 580 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header" style={{ background: '#F0FDF4', borderBottom: '1px solid #BBF7D0' }}>
              <span className="modal-title" style={{ color: '#166534', display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={20} /> Finalize &amp; Send to Receptionist
              </span>
              <button className="btn btn-ghost btn-icon" onClick={() => onClose()}>
                <X size={16} />
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Encounter Summary Strip */}
              <div style={{ background: '#F8FAFC', padding: 14, borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12.5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <strong>Patient:</strong> {patient.firstName} {patient.lastName} ({patient.mrdNumber})
                    {(patient.isFoc || activeSession?.billing?.isFoc) && (
                      <span style={{ background: '#FEF3C7', color: '#B45309', border: '1px solid #F59E0B', fontWeight: 900, fontSize: 10.5, padding: '1px 7px', borderRadius: 999 }}>
                        FOC
                      </span>
                    )}
                  </div>
                  <div><strong>Case:</strong> <span style={{ fontFamily: 'monospace', fontWeight: 800 }}>{caseId}</span></div>
                </div>
                <div><strong>Final Diagnosis:</strong> {activeSession?.diagnosis.finalDiagnosis || activeSession?.diagnosis.provisional || 'General OPD Consultation'}</div>
                <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 8, color: 'var(--text-muted)' }}>
                  <span>Labs: <strong>{activeSession?.investigations.length || 0}</strong></span>
                  <span>Procedures: <strong>{activeSession?.procedures.length || 0}</strong></span>
                  <span>Medicines: <strong>{activeSession?.prescriptions.length || 0}</strong></span>
                  <span>Procedure Supplies: <strong>{activeSession?.procedurePrescriptions?.length || 0}</strong></span>
                  <span>Recall: <strong>{activeSession?.diagnosis.followUpDate || 'None'}</strong></span>
                </div>
              </div>

              {/* Single Handover Confirmation — Always Sent to Receptionist */}
              <div
                data-testid="handover-receptionist-notice"
                style={{
                  padding: '14px 16px',
                  borderRadius: 10,
                  border: '1.5px solid #BAE6FD',
                  background: '#F0F9FF',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 12
                }}
              >
                <div style={{
                  width: 36,
                  height: 36,
                  borderRadius: 9,
                  background: '#0369A1',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>
                  <Send size={17} />
                </div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 13.5, color: '#0C4A6E' }}>
                    Send to Receptionist
                  </div>
                  <div style={{ fontSize: 12, color: '#334155', marginTop: 3, lineHeight: 1.5 }}>
                    Sends this patient&apos;s consultation, lab, and procedure billing details to the Receptionist Billing Desk, and sends prescribed Medicines &amp; Procedure Supplies directly to Pharmacy Requests. The patient&apos;s request closes once the receptionist confirms payment.
                  </div>
                </div>
              </div>
            </div>

            <div className="modal-footer" style={{ background: '#F8FAFC', borderTop: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <button className="btn btn-ghost" onClick={() => onClose()}>
                Return to Examination
              </button>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={onOpenPrintPreview}
                  style={{ borderColor: '#036d92', color: '#036d92', padding: '9px 18px', fontWeight: 700, fontSize: 13.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <Printer size={15} /> Print Rx
                </button>
                <button
                  type="button"
                  data-testid="confirm-send-to-receptionist-btn"
                  className="btn btn-success"
                  onClick={onConfirmComplete}
                  style={{ padding: '9px 22px', fontWeight: 800, fontSize: 13.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <Send size={15} /> Send to Receptionist
                </button>
              </div>
            </div>
          </div>
        </div>
  );
}
