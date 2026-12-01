'use client';
import React from 'react';
import { CheckCircle2, Printer, X } from 'lucide-react';
import type { ConsultationSession, Patient } from '@/store';

export interface EndConsultationModalProps {
  patient: Patient;
  caseId: string;
  activeSession: ConsultationSession | null;
  nextStage: 'BILLING' | 'PHARMACY' | 'DISCHARGE';
  setNextStage: (stage: 'BILLING' | 'PHARMACY' | 'DISCHARGE') => void;
  grossSubtotal: number;
  netEstimatedBill: number;
  onClose: () => void;
  onOpenPrintPreview: () => void;
  onConfirmComplete: () => void;
}

export default function EndConsultationModal({
  patient,
  caseId,
  activeSession,
  nextStage,
  setNextStage,
  grossSubtotal,
  netEstimatedBill,
  onClose,
  onOpenPrintPreview,
  onConfirmComplete,
}: EndConsultationModalProps) {
  return (
        <div className="modal-overlay" onClick={() => onClose()}>
          <div className="modal modal-lg" style={{ maxWidth: 640 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header" style={{ background: '#F0FDF4', borderBottom: '1px solid #BBF7D0' }}>
              <span className="modal-title" style={{ color: '#166534', display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={20} /> Consultation Conclusion & Handover
              </span>
              <button className="btn btn-ghost btn-icon" onClick={() => onClose()}>
                <X size={16} />
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {/* Encounter Summary Strip */}
              <div style={{ background: '#F8FAFC', padding: 14, borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12.5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <div><strong>Patient:</strong> {patient.firstName} {patient.lastName} ({patient.mrdNumber})</div>
                  <div><strong>Case:</strong> <span style={{ fontFamily: 'monospace', fontWeight: 800 }}>{caseId}</span></div>
                </div>
                <div><strong>Final Diagnosis:</strong> {activeSession?.diagnosis.finalDiagnosis || activeSession?.diagnosis.provisional}</div>
                <div style={{ display: 'flex', gap: 16, marginTop: 8, color: 'var(--text-muted)' }}>
                  <span>🔬 Labs: <strong>{activeSession?.investigations.length} ordered</strong></span>
                  <span>💉 Procedures: <strong>{activeSession?.procedures.length}</strong></span>
                  <span>💊 Drugs: <strong>{activeSession?.prescriptions.length} items</strong></span>
                  <span>📅 Recall: <strong>{activeSession?.diagnosis.followUpDate || 'None'}</strong></span>
                </div>
              </div>

              {/* Next Stage Selection */}
              <div>
                <label className="form-label" style={{ fontWeight: 800, fontSize: 13 }}>
                  Select Next Operational Stage *
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginTop: 8 }}>
                  <div
                    onClick={() => setNextStage('BILLING')}
                    style={{
                      padding: 14, borderRadius: 10, cursor: 'pointer',
                      border: nextStage === 'BILLING' ? '2px solid #EA580C' : '1px solid #E2E8F0',
                      background: nextStage === 'BILLING' ? '#FFF7ED' : '#FFFFFF'
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: 13, color: '#C2410C' }}>
                      1. BILLING DESK
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                      Standard flow: Hands over to Front Desk. Plays 2-tone chime at Reception.
                    </div>
                  </div>

                  <div
                    onClick={() => setNextStage('PHARMACY')}
                    style={{
                      padding: 14, borderRadius: 10, cursor: 'pointer',
                      border: nextStage === 'PHARMACY' ? '2px solid #036d92' : '1px solid #E2E8F0',
                      background: nextStage === 'PHARMACY' ? '#E6F3F8' : '#FFFFFF'
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: 13, color: '#036d92' }}>
                      2. PHARMACY
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                      Send directly to in-clinic pharmacy dispensary for medicine packing.
                    </div>
                  </div>

                  <div
                    onClick={() => setNextStage('DISCHARGE')}
                    style={{
                      padding: 14, borderRadius: 10, cursor: 'pointer',
                      border: nextStage === 'DISCHARGE' ? '2px solid #10B981' : '1px solid #E2E8F0',
                      background: nextStage === 'DISCHARGE' ? '#ECFDF5' : '#FFFFFF'
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: 13, color: '#059669' }}>
                      3. DISCHARGE
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                      Fully settled encounter or Free of Charge (FOC) waiver.
                    </div>
                  </div>
                </div>
              </div>

              {/* Financial Summary Preview */}
              <div style={{ background: '#F8FAFC', padding: 14, borderRadius: 8, border: '1px solid #E2E8F0' }}>
                <div style={{ fontWeight: 800, fontSize: 12, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 6 }}>
                  Financial Balance to Transfer to Reception
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                  <span>Gross Clinical Services:</span>
                  <span style={{ fontWeight: 700 }}>₹{grossSubtotal}</span>
                </div>
                {activeSession?.billing.discountPercent ? (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--success)', marginBottom: 4 }}>
                    <span>Doctor Discount ({activeSession.billing.discountPercent}%):</span>
                    <span>-₹{Math.round(grossSubtotal * (activeSession.billing.discountPercent / 100))}</span>
                  </div>
                ) : null}
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--text-muted)', marginBottom: 6 }}>
                  <span>Advance Check-In Consultation Fee Paid:</span>
                  <span>-₹500</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 16, fontWeight: 900, color: '#036d92', borderTop: '1px solid #E2E8F0', paddingTop: 8 }}>
                  <span>Estimated Net Due at Reception:</span>
                  <span>₹{Math.max(0, netEstimatedBill - 500)}</span>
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
                  <Printer size={15} /> Print
                </button>
                <button
                  type="button"
                  className="btn btn-success"
                  onClick={onConfirmComplete}
                  style={{ padding: '9px 22px', fontWeight: 800, fontSize: 13.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <CheckCircle2 size={15} /> Complete
                </button>
              </div>
            </div>
          </div>
        </div>
  );
}
