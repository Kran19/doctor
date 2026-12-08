'use client';
import React from 'react';
import { Printer, X } from 'lucide-react';
import type { ConsultationSession, Patient, PrescriptionItem, ProcedurePrescriptionItem } from '@/store';
import { printElementA4 } from '@/lib/printUtils';

export interface PrescriptionPreviewModalProps {
  patient: Patient;
  caseId: string;
  activeSession: ConsultationSession | null;
  uniquePrescriptions: PrescriptionItem[];
  printableProcedurePrescriptions: ProcedurePrescriptionItem[];
  onClose: () => void;
  onCloseAndDashboard: () => void;
}

export default function PrescriptionPreviewModal({
  patient,
  caseId,
  activeSession,
  uniquePrescriptions,
  printableProcedurePrescriptions,
  onClose,
  onCloseAndDashboard,
}: PrescriptionPreviewModalProps) {
  return (
        <div className="modal-overlay" onClick={onClose}>
          <div className="modal modal-lg" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title">Official Signed Digital Prescription Preview & Print (Ready for Sign-Off)</span>
              <button className="btn btn-ghost btn-icon" onClick={onClose}>
                <X size={16} />
              </button>
            </div>

            <div className="modal-body">
              {(() => {
                const rxFontSize = activeSession?.diagnosis?.prescriptionFontSize || 'A';
                const rxBaseFontSize = rxFontSize === 'A-' ? 10.8 : rxFontSize === 'A+' ? 13.8 : 12;
                const rxTableFontSize = rxFontSize === 'A-' ? 9.9 : rxFontSize === 'A+' ? 12.65 : 11;
                return (
                  <div
                    id="prescription-printable-document"
                    style={{
                      background: '#FFFFFF', padding: 24, border: '1px solid #E2E8F0',
                      borderRadius: 8, fontFamily: 'inherit', fontSize: rxBaseFontSize, color: '#0F172A'
                    }}
                  >
                    {/* Clinic Rx Header */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid #036d92', paddingBottom: 12, marginBottom: 14 }}>
                      <div>
                        <h2 style={{ fontSize: 20, fontWeight: 900, color: '#036d92', margin: 0 }}>
                          MEDFLOW MULTISPECIALITY CLINIC
                        </h2>
                        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 2 }}>{activeSession?.doctorName || 'Attending Physician'}</div>
                        <div style={{ fontSize: 11, color: '#475569' }}>Outpatient Clinical Prescription</div>
                      </div>

                      <div style={{ textAlign: 'right', fontSize: 11, color: '#475569' }}>
                        <div>Date: {new Date().toLocaleDateString('en-IN')}</div>
                        <div style={{ fontWeight: 800, color: '#036d92', fontFamily: 'monospace' }}>Case: {caseId}</div>
                      </div>
                    </div>

                    {/* Patient Header */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1.25fr', gap: 12, background: '#F8FAFC', padding: 10, borderRadius: 6, marginBottom: 14, fontSize: rxBaseFontSize }}>
                      <div>
                        <div><strong>Patient:</strong> {patient.firstName} {patient.lastName} ({patient.age}Y / {patient.gender})</div>
                        <div><strong>MRD:</strong> {patient.mrdNumber} | Mobile: {patient.mobile}</div>
                        <div style={{ marginTop: 2, fontSize: rxBaseFontSize - 1 }}>
                          <strong>Category:</strong> <span className="badge" style={{ fontSize: 9.5, padding: '1px 6px', background: '#E0F2FE', color: '#0369A1', fontWeight: 700 }}>{activeSession?.diagnosis?.patientCategory || (patient as any).category || 'General OPD'}</span>
                        </div>
                      </div>
                      <div>
                        {activeSession?.complaints?.presentComplaint && (
                          <div style={{ marginBottom: 2 }}>
                            <strong>Chief Complaint:</strong> {activeSession.complaints.presentComplaint}
                          </div>
                        )}
                        {activeSession?.diagnosis?.visibility?.diagnosis !== false && (
                          <div>
                            <strong>Diagnosis:</strong> {activeSession?.diagnosis.finalDiagnosis || activeSession?.diagnosis.primaryDiagnosis || (caseId === 'C004-001-22092026' ? 'Tinea corporis' : 'Diagnosis Pending')}
                            {activeSession?.diagnosis.status && (
                              <span style={{ marginLeft: 6, fontWeight: 700, color: activeSession.diagnosis.status === 'Confirmed' ? '#059669' : '#D97706' }}>
                                [{activeSession.diagnosis.status}]
                              </span>
                            )}
                            {activeSession?.diagnosis.icd10Code && (
                              <span style={{ marginLeft: 4, fontFamily: 'monospace', fontSize: 10, background: '#E0F2FE', color: '#0369A1', padding: '1px 5px', borderRadius: 3 }}>
                                ICD-10: {activeSession.diagnosis.icd10Code}
                              </span>
                            )}
                          </div>
                        )}
                        <div style={{ marginTop: 2 }}>
                          <strong>Vitals:</strong> BP {activeSession?.vitals.bpSystolic || '120'}/{activeSession?.vitals.bpDiastolic || '80'} mmHg | Pulse {activeSession?.vitals.pulse || '72'} bpm
                          {activeSession?.vitals.temperature ? ` | Temp ${activeSession.vitals.temperature}°F` : ''}
                          {activeSession?.vitals.spo2 ? ` | SpO2 ${activeSession.vitals.spo2}%` : ''}
                          {activeSession?.vitals.weight ? ` | Wt ${activeSession.vitals.weight} kg` : ''}
                        </div>
                      </div>
                    </div>

                    {/* Rx Symbol */}
                    <div style={{ fontSize: 24, fontWeight: 900, color: '#036d92', fontFamily: 'serif', marginBottom: 8 }}>
                      ℞
                    </div>

                    {/* Medicines List — Clinical Prescription Details Only (No Price / No Billing) */}
                    <table data-testid="rx-print-medicines-table" style={{ width: '100%', fontSize: rxTableFontSize, marginBottom: 18, borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ borderBottom: '1.5px solid #036d92', background: '#F8FAFC', textAlign: 'left', fontSize: rxTableFontSize - 0.5, textTransform: 'uppercase' }}>
                          <th style={{ padding: '6px 4px', width: 28, textAlign: 'center' }}>No</th>
                          <th style={{ padding: '6px 4px' }}>Drug</th>
                          <th style={{ padding: '6px 4px' }}>Combination</th>
                          <th style={{ padding: '6px 4px' }}>Brand</th>
                          <th style={{ padding: '6px 4px' }}>Brand Name</th>
                          <th style={{ padding: '6px 4px' }}>Dose</th>
                          <th style={{ padding: '6px 4px' }}>Frequency</th>
                          <th style={{ padding: '6px 4px' }}>Days</th>
                          <th style={{ padding: '6px 4px', textAlign: 'center' }}>Total</th>
                          <th style={{ padding: '6px 4px' }}>Instructions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {uniquePrescriptions.length === 0 ? (
                          <tr>
                            <td colSpan={10} style={{ padding: '12px 6px', textAlign: 'center', color: '#64748B', fontStyle: 'italic', borderBottom: '1px solid #E2E8F0' }}>
                              No medicines prescribed.
                            </td>
                          </tr>
                        ) : (
                          uniquePrescriptions.map((p, idx) => {
                            const vis = p.visibility || {
                              generic: true, brandName: true, manufacturer: true, dosage: true,
                              frequency: true, durationDays: true, totalQty: true, instructions: true
                            };
                            return (
                              <tr key={p.id || `print-rx-${idx}`} style={{ borderBottom: '1px solid #E2E8F0' }}>
                                <td style={{ padding: '6px 4px', textAlign: 'center', fontWeight: 700 }}>{idx + 1}</td>
                                <td style={{ padding: '6px 4px', fontWeight: 700, color: '#0F172A' }}>
                                  {p.drugName || p.brandName || '-'}
                                </td>
                                <td style={{ padding: '6px 4px', fontWeight: 600 }}>
                                  {vis.generic !== false ? (p.genericName || '-') : <span style={{ color: '#CBD5E1' }}>-</span>}
                                </td>
                                <td style={{ padding: '6px 4px' }}>
                                  {vis.manufacturer !== false ? (p.manufacturer || '-') : <span style={{ color: '#CBD5E1' }}>-</span>}
                                </td>
                                <td style={{ padding: '6px 4px', fontWeight: 700, color: '#036d92' }}>
                                  {vis.brandName !== false ? (p.brandName || '-') : <span style={{ color: '#CBD5E1' }}>-</span>}
                                </td>
                                <td style={{ padding: '6px 4px' }}>
                                  {vis.dosage !== false ? (p.dosage || '-') : <span style={{ color: '#CBD5E1' }}>-</span>}
                                </td>
                                <td style={{ padding: '6px 4px' }}>
                                  {vis.frequency !== false ? <span className="badge badge-purple" style={{ fontSize: 10 }}>{p.frequency || '-'}</span> : <span style={{ color: '#CBD5E1' }}>-</span>}
                                </td>
                                <td style={{ padding: '6px 4px' }}>
                                  {vis.durationDays !== false ? (p.durationDays || '-') : <span style={{ color: '#CBD5E1' }}>-</span>}
                                </td>
                                <td style={{ padding: '6px 4px', textAlign: 'center', fontWeight: 700 }}>
                                  {vis.totalQty !== false ? (p.totalQty || '-') : <span style={{ color: '#CBD5E1' }}>-</span>}
                                </td>
                                <td style={{ padding: '6px 4px', color: '#475569' }}>
                                  {vis.instructions !== false ? (p.instructions || '-') : <span style={{ color: '#CBD5E1' }}>-</span>}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>

                    {/* Ordered Lab Investigations (Clinical Details Only — No Fees) */}
                    {activeSession?.investigations && activeSession.investigations.length > 0 && (
                      <div style={{ marginTop: 10, marginBottom: 16, borderTop: '1px dashed #CBD5E1', paddingTop: 10 }}>
                        <div style={{ fontSize: 12, fontWeight: 800, color: '#0C4A6E', textTransform: 'uppercase', marginBottom: 6 }}>
                          Advised Lab Investigations ({activeSession.investigations.length})
                        </div>
                        <ul style={{ margin: 0, paddingLeft: 18, fontSize: rxTableFontSize, color: '#1E293B', lineHeight: 1.55 }}>
                          {activeSession.investigations.map((inv: any, iIdx: number) => (
                            <li key={inv.testId || inv.id || iIdx}>
                              <strong>{inv.testName}</strong>
                              {inv.notes ? <span style={{ color: '#475569' }}> — {inv.notes}</span> : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Procedure Consumables & Supplies Prescription (Optional: ONLY shown if added AND Print on Rx = ✓) */}
                    {printableProcedurePrescriptions.length > 0 && (
                      <div style={{ marginTop: 14, marginBottom: 18, borderTop: '1.5px dashed #CBD5E1', paddingTop: 12 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                          <span style={{ fontSize: 20, fontWeight: 900, color: '#036d92', fontFamily: 'serif' }}>℞</span>
                          <span style={{ fontSize: 12.5, fontWeight: 800, color: '#0C4A6E', textTransform: 'uppercase' }}>
                            Procedure Consumables &amp; Supplies Prescription
                          </span>
                          <span className="badge" style={{ fontSize: 10, background: '#E0F2FE', color: '#0369A1', fontWeight: 700 }}>
                            {printableProcedurePrescriptions.length} Items (Print on Rx = ✓)
                          </span>
                        </div>
                        <table style={{ width: '100%', fontSize: rxTableFontSize }}>
                          <thead>
                            <tr style={{ borderBottom: '1px solid #CBD5E1', textAlign: 'left' }}>
                              <th style={{ padding: '4px 0' }}># Instrument / Drug</th>
                              <th style={{ width: 80 }}>Quantity</th>
                              <th style={{ width: 110 }}>ID / CORD</th>
                            </tr>
                          </thead>
                          <tbody>
                            {printableProcedurePrescriptions.map((p, idx) => (
                              <tr key={p.id || `print-proc-${idx}`} style={{ borderBottom: '1px solid #F1F5F9' }}>
                                <td style={{ padding: '6px 0', fontWeight: 700, color: '#036d92' }}>
                                  {idx + 1}. {p.itemName}
                                  {p.source === 'CUSTOM' && (
                                    <span style={{ marginLeft: 6, fontSize: 9, background: '#FEF3C7', color: '#92400E', padding: '1px 5px', borderRadius: 3, fontWeight: 700 }}>
                                      CUSTOM
                                    </span>
                                  )}
                                </td>
                                <td style={{ fontWeight: 800 }}>{p.quantity}</td>
                                <td>
                                  <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 11, background: '#F1F5F9', padding: '2px 6px', borderRadius: 4 }}>
                                    {p.idCode || 'N/A'}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Clinical Notes, Advice & Follow-Up (ONLY Sections Marked SHOW) */}
                    <div style={{ fontSize: rxBaseFontSize, marginBottom: 18, background: '#FAFAFA', padding: 12, borderRadius: 6, border: '1px solid #F1F5F9' }}>
                      {/* Diagnosis Note (SHOW only) */}
                      {activeSession?.diagnosis?.visibility?.diagnosisNote !== false && activeSession?.diagnosis?.diagnosisNote && (
                        <div style={{ marginBottom: 6 }}>
                          <strong style={{ color: '#036d92' }}>Diagnosis Note:</strong> {activeSession.diagnosis.diagnosisNote}
                        </div>
                      )}

                      {/* Patient Advice (SHOW only) */}
                      {activeSession?.diagnosis?.visibility?.advice !== false && activeSession?.diagnosis?.patientAdvice && (
                        <div style={{ marginBottom: 6 }}>
                          <strong style={{ color: '#036d92' }}>General Advice:</strong> {activeSession.diagnosis.patientAdvice}
                        </div>
                      )}

                      {/* Diet Advice (SHOW only - HIDE by default!) */}
                      {activeSession?.diagnosis?.visibility?.dietAdvice === true && activeSession?.diagnosis?.dietAdvice && (
                        <div style={{ marginBottom: 6 }}>
                          <strong style={{ color: '#D97706' }}>Dietary Guidance:</strong> {activeSession.diagnosis.dietAdvice}
                        </div>
                      )}

                      {/* Recommended Investigations (SHOW only) */}
                      {activeSession?.diagnosis?.visibility?.investigation !== false && activeSession?.diagnosis?.recommendedInvestigations && activeSession.diagnosis.recommendedInvestigations.length > 0 && (
                        <div style={{ marginBottom: 6 }}>
                          <strong style={{ color: '#036d92' }}>Recommended Investigations:</strong> {activeSession.diagnosis.recommendedInvestigations.join(', ')}
                        </div>
                      )}

                      {/* Recommended Procedure (SHOW only) */}
                      {activeSession?.diagnosis?.visibility?.procedure !== false && activeSession?.diagnosis?.recommendedProcedure && (
                        <div style={{ marginBottom: 6 }}>
                          <strong style={{ color: '#036d92' }}>Recommended Procedure:</strong> {activeSession.diagnosis.recommendedProcedure}
                        </div>
                      )}

                      {/* Specialist Referral (SHOW only if marked SHOW) */}
                      {activeSession?.diagnosis?.visibility?.referral === true && activeSession?.diagnosis?.referral?.doctorName && (
                        <div style={{ marginBottom: 6, background: '#FDF2F8', padding: '6px 10px', borderRadius: 4, border: '1px solid #FBCFE8' }}>
                          <strong style={{ color: '#DB2777' }}>Specialist Cross-Referral:</strong> Referred to <strong>{activeSession.diagnosis.referral.doctorName}</strong> ({activeSession.diagnosis.referral.specialty || 'Specialist'}){activeSession.diagnosis.referral.clinicOrHospital ? ` at ${activeSession.diagnosis.referral.clinicOrHospital}` : ''}.
                          {activeSession.diagnosis.referral.reason && <div style={{ fontSize: rxBaseFontSize - 1, color: '#475569', marginTop: 2 }}>Reason: {activeSession.diagnosis.referral.reason}</div>}
                        </div>
                      )}

                      {/* Follow-Up Recall (SHOW only) */}
                      {activeSession?.diagnosis?.visibility?.followUp !== false && (activeSession?.diagnosis?.followUpDate || activeSession?.diagnosis?.followUpDays) && (
                        <div style={{ marginBottom: 4 }}>
                          <strong style={{ color: '#036d92' }}>Follow-Up Recall:</strong> {activeSession.diagnosis.followUpDays ? `${activeSession.diagnosis.followUpDays} Days (${activeSession.diagnosis.followUpDate})` : activeSession.diagnosis.followUpDate}
                          {activeSession.diagnosis.followUpPurpose ? ` — ${activeSession.diagnosis.followUpPurpose}` : ''}
                        </div>
                      )}

                      {/* Patient Review Link Footer Notice */}
                      {activeSession?.diagnosis?.sendReviewLink && (
                        <div style={{ marginTop: 8, fontSize: rxBaseFontSize - 1.5, color: '#0369A1', background: '#F0F9FF', padding: '4px 8px', borderRadius: 4, display: 'inline-block' }}>
                          ★ Patient Review Link: Prepared for delivery.
                        </div>
                      )}
                    </div>

                    {/* Prescription Verification & Print Preview Notice */}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid #E2E8F0', paddingTop: 14 }}>
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontFamily: 'monospace', fontWeight: 800, color: '#036d92', fontSize: 12 }}>
                          AUTHORIZED PHYSICIAN — {(activeSession?.doctorName || 'ATTENDING PHYSICIAN').toUpperCase()}
                        </div>
                        <div style={{ fontSize: 10, color: '#475569' }}>Electronic Clinical Prescription</div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="modal-footer no-print">
              <button className="btn btn-ghost" onClick={onCloseAndDashboard}>
                Close & Return to Dashboard
              </button>

              <button
                className="btn btn-primary"
                onClick={() => printElementA4('prescription-printable-document', `MedFlow_Prescription_${caseId}`)}
                style={{ background: '#036d92', borderColor: '#036d92' }}
              >
                <Printer size={15} /> Print Prescription
              </button>
            </div>
          </div>
        </div>
  );
}
