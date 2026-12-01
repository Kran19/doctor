'use client';
import React from 'react';
import { Activity, Copy, FileText, Heart, History, MessageSquare, Save, ShieldAlert } from 'lucide-react';
import type { ConsultationSession } from '@/store';

export interface Tab1ComplaintsVitalsProps {
  activeSession: ConsultationSession | null;
  calculatedBMI: string;
  updateComplaints: (updates: Partial<ConsultationSession['complaints']>) => void;
  updateHistory: (updates: Partial<ConsultationSession['history']>) => void;
  updateNotes: (updates: Partial<NonNullable<ConsultationSession['notes']>>) => void;
  updateVitals: (updates: Partial<ConsultationSession['vitals']>) => void;
  onSameAsPrevious: () => void;
  onViewHistory: () => void;
  onSkipOrSaveEmpty: () => void;
  onSaveClinicalData: () => void;
  onSaveAndNext: () => void;
}

export default function Tab1ComplaintsVitals({
  activeSession,
  calculatedBMI,
  updateComplaints,
  updateHistory,
  updateNotes,
  updateVitals,
  onSameAsPrevious,
  onViewHistory,
  onSkipOrSaveEmpty,
  onSaveClinicalData,
  onSaveAndNext,
}: Tab1ComplaintsVitalsProps) {
  return (
            <div className="card" style={{ borderRadius: '0 0 14px 14px', borderTop: 'none', border: '1px solid #E2E8F0', background: '#FFFFFF', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)' }}>
              <div className="card-body" style={{ padding: 22 }}>
                {/* Main Two-Column Layout: Complaints & History (Left) | Vitals Strip (Right) */}
                <div className="consultation-tab1-grid" style={{ display: 'grid', gridTemplateColumns: '1.45fr 1fr', gap: 20, alignItems: 'start' }}>
                  {/* Left Column: Complaints & History */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                    {/* Section A: Current Visit Details */}
                    <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
                      <div style={{
                        padding: '12px 16px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0',
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        flexWrap: 'wrap', gap: 10
                      }}>
                        <span style={{ fontSize: 13, color: '#0369A1', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                          <FileText size={15} color="#0284C7" /> Complaints &amp; Current Visit Presentation
                        </span>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <button
                            type="button"
                            onClick={onSameAsPrevious}
                            className="btn btn-sm"
                            style={{
                              background: '#F0F9FF',
                              border: '1px solid #BAE6FD',
                              color: '#0284C7',
                              fontWeight: 700,
                              fontSize: 11.5,
                              padding: '5px 10px',
                              borderRadius: 6,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5
                            }}
                            title="Copy symptoms, vitals and medical history from previous consultation"
                          >
                            <Copy size={13} /> Same as Previous
                          </button>

                          <button
                            type="button"
                            onClick={onViewHistory}
                            className="btn btn-sm"
                            style={{
                              background: '#FFFFFF',
                              border: '1px solid #CBD5E1',
                              color: '#475569',
                              fontWeight: 700,
                              fontSize: 11.5,
                              padding: '5px 10px',
                              borderRadius: 6,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5
                            }}
                            title="Open historical vitals and encounters trend"
                          >
                            <History size={13} /> View History
                          </button>
                        </div>
                      </div>
                      <div style={{ padding: 18 }}>
                        {/* Present Complaint */}
                        <div style={{ marginBottom: 16 }}>
                          <label className="form-label" style={{ fontWeight: 700, color: '#1E293B', marginBottom: 6 }}>
                            Present Complaint / Reason for visit *
                          </label>
                          <textarea
                            className="form-input"
                            rows={3}
                            placeholder="E.g., Fever and headache since 3 days, mild itching on dorsum of hand..."
                            value={activeSession?.complaints.presentComplaint || ''}
                            onChange={e => updateComplaints({ presentComplaint: e.target.value })}
                            style={{ borderRadius: 8, borderColor: '#CBD5E1', padding: '10px 12px', fontSize: 13, lineHeight: 1.5 }}
                          />
                        </div>

                        {/* Duration, Severity, Onset */}
                        <div className="consultation-duration-grid" style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr 1fr', gap: 12, marginBottom: 16 }}>
                          <div>
                            <label className="form-label" style={{ fontWeight: 700, color: '#334155', fontSize: 12 }}>Duration</label>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <div style={{ flex: 1 }}>
                                <input
                                  type="number"
                                  min={0}
                                  className="form-input"
                                  placeholder="Yrs"
                                  value={activeSession?.complaints.durationYears ?? 1}
                                  onChange={e => updateComplaints({ durationYears: parseInt(e.target.value) || 0 })}
                                  style={{ borderRadius: 6, textAlign: 'center', padding: '6px' }}
                                />
                                <div style={{ fontSize: 10, color: '#94A3B8', textAlign: 'center', marginTop: 2, fontWeight: 600 }}>Yrs</div>
                              </div>
                              <div style={{ flex: 1 }}>
                                <input
                                  type="number"
                                  min={0}
                                  className="form-input"
                                  placeholder="Mos"
                                  value={activeSession?.complaints.durationMonths ?? 0}
                                  onChange={e => updateComplaints({ durationMonths: parseInt(e.target.value) || 0 })}
                                  style={{ borderRadius: 6, textAlign: 'center', padding: '6px' }}
                                />
                                <div style={{ fontSize: 10, color: '#94A3B8', textAlign: 'center', marginTop: 2, fontWeight: 600 }}>Mos</div>
                              </div>
                              <div style={{ flex: 1 }}>
                                <input
                                  type="number"
                                  min={0}
                                  className="form-input"
                                  placeholder="Days"
                                  value={activeSession?.complaints.durationDays ?? 1}
                                  onChange={e => updateComplaints({ durationDays: parseInt(e.target.value) || 0 })}
                                  style={{ borderRadius: 6, textAlign: 'center', padding: '6px' }}
                                />
                                <div style={{ fontSize: 10, color: '#94A3B8', textAlign: 'center', marginTop: 2, fontWeight: 600 }}>Days</div>
                              </div>
                            </div>
                          </div>

                          <div>
                            <label className="form-label" style={{ fontWeight: 700, color: '#334155', fontSize: 12 }}>Severity</label>
                            <select
                              className="form-select"
                              value={activeSession?.complaints.severity || 'MODERATE'}
                              onChange={e => updateComplaints({ severity: e.target.value as any })}
                              style={{ borderRadius: 6, padding: '7px 10px', fontSize: 12.5 }}
                            >
                              <option value="MILD">🟢 Mild</option>
                              <option value="MODERATE">🟡 Moderate</option>
                              <option value="SEVERE">🔴 Severe</option>
                            </select>
                          </div>

                          <div>
                            <label className="form-label" style={{ fontWeight: 700, color: '#334155', fontSize: 12 }}>Onset</label>
                            <select
                              className="form-select"
                              value={activeSession?.complaints.onset || 'Gradual'}
                              onChange={e => updateComplaints({ onset: e.target.value })}
                              style={{ borderRadius: 6, padding: '7px 10px', fontSize: 12.5 }}
                            >
                              <option value="Sudden">Sudden</option>
                              <option value="Gradual">Gradual</option>
                              <option value="Insidious">Insidious</option>
                              <option value="Acute">Acute</option>
                              <option value="Chronic">Chronic</option>
                            </select>
                          </div>
                        </div>

                        {/* Aggravating & Relieving Factors */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                          <div>
                            <label className="form-label" style={{ fontWeight: 700, color: '#334155', fontSize: 12 }}>Aggravating Factors</label>
                            <input
                              type="text"
                              className="form-input"
                              placeholder="e.g. Heat, sweat, direct sunlight..."
                              value={activeSession?.complaints.aggravatingFactors || ''}
                              onChange={e => updateComplaints({ aggravatingFactors: e.target.value })}
                              style={{ borderRadius: 6, padding: '7px 10px', fontSize: 12.5 }}
                            />
                          </div>

                          <div>
                            <label className="form-label" style={{ fontWeight: 700, color: '#334155', fontSize: 12 }}>Relieving Factors</label>
                            <input
                              type="text"
                              className="form-input"
                              placeholder="e.g. Cold compress, rest, topicals..."
                              value={activeSession?.complaints.relievingFactors || ''}
                              onChange={e => updateComplaints({ relievingFactors: e.target.value })}
                              style={{ borderRadius: 6, padding: '7px 10px', fontSize: 12.5 }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Section B: History & Context */}
                    <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
                      <div style={{ padding: '12px 16px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                        <span style={{ fontSize: 13, color: '#0369A1', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Activity size={15} color="#0284C7" /> Systemic History &amp; Medical Context
                        </span>
                      </div>
                      <div style={{ padding: 18 }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                          <div>
                            <label className="form-label" style={{ fontWeight: 700, color: '#334155', fontSize: 12 }}>Past Medical History</label>
                            <input
                              type="text"
                              className="form-input"
                              placeholder="e.g. Hypertension, Diabetes, Asthma..."
                              value={activeSession?.history.pastMedical || ''}
                              onChange={e => updateHistory({ pastMedical: e.target.value })}
                              style={{ borderRadius: 6, padding: '7px 10px', fontSize: 12.5 }}
                            />
                          </div>

                          <div>
                            <label className="form-label" style={{ fontWeight: 700, color: '#334155', fontSize: 12 }}>Past Surgical History</label>
                            <input
                              type="text"
                              className="form-input"
                              placeholder="e.g. Appendectomy, Cholecystectomy..."
                              value={activeSession?.history.pastSurgical || ''}
                              onChange={e => updateHistory({ pastSurgical: e.target.value })}
                              style={{ borderRadius: 6, padding: '7px 10px', fontSize: 12.5 }}
                            />
                          </div>

                          <div>
                            <label className="form-label" style={{ fontWeight: 700, color: '#334155', fontSize: 12 }}>Current Medications</label>
                            <input
                              type="text"
                              className="form-input"
                              placeholder="e.g. Telmisartan 40mg OD, Metformin..."
                              value={activeSession?.history.currentMedications || ''}
                              onChange={e => updateHistory({ currentMedications: e.target.value })}
                              style={{ borderRadius: 6, padding: '7px 10px', fontSize: 12.5 }}
                            />
                          </div>

                          <div>
                            <label className="form-label" style={{ fontWeight: 700, color: '#DC2626', fontSize: 12, display: 'flex', alignItems: 'center', gap: 4 }}>
                              <ShieldAlert size={12} color="#DC2626" /> Drug &amp; Environmental Allergies
                            </label>
                            <input
                              type="text"
                              className="form-input"
                              style={{ borderColor: '#FECACA', background: '#FFF1F2', borderRadius: 6, padding: '7px 10px', fontSize: 12.5, color: '#991B1B' }}
                              placeholder="e.g. Penicillin, Sulfa drugs, None Reported..."
                              value={activeSession?.history.allergies || ''}
                              onChange={e => updateHistory({ allergies: e.target.value })}
                            />
                          </div>

                          <div>
                            <label className="form-label" style={{ fontWeight: 700, color: '#334155', fontSize: 12 }}>Personal History</label>
                            <input
                              type="text"
                              className="form-input"
                              placeholder="Diet, sleep, smoking, alcohol..."
                              value={activeSession?.history.personalHistory || ''}
                              onChange={e => updateHistory({ personalHistory: e.target.value })}
                              style={{ borderRadius: 6, padding: '7px 10px', fontSize: 12.5 }}
                            />
                          </div>

                          <div>
                            <label className="form-label" style={{ fontWeight: 700, color: '#334155', fontSize: 12 }}>Obstetric/Gyneco History</label>
                            <input
                              type="text"
                              className="form-input"
                              placeholder="Gravida/Para, LMP regularity..."
                              value={activeSession?.history.obstetricHistory || ''}
                              onChange={e => updateHistory({ obstetricHistory: e.target.value })}
                              style={{ borderRadius: 6, padding: '7px 10px', fontSize: 12.5 }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Section C: Notes */}
                    <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
                      <div style={{ padding: '12px 16px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                        <span style={{ fontSize: 13, color: '#0369A1', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                          <MessageSquare size={15} color="#0284C7" /> Clinical Notes &amp; Observations
                        </span>
                      </div>
                      <div style={{ padding: 18 }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                          <div>
                            <label className="form-label" style={{ fontWeight: 700, color: '#334155', fontSize: 12 }}>Nursing Notes</label>
                            <textarea
                              className="form-input"
                              rows={2}
                              placeholder="Triage nursing observations, behavioral notes..."
                              value={activeSession?.notes?.nursingNotes || ''}
                              onChange={e => updateNotes({ nursingNotes: e.target.value })}
                              style={{ borderRadius: 6, padding: '8px 10px', fontSize: 12.5 }}
                            />
                          </div>

                          <div>
                            <label className="form-label" style={{ fontWeight: 700, color: '#334155', fontSize: 12 }}>Patient Feedback / Expectations</label>
                            <textarea
                              className="form-input"
                              rows={2}
                              placeholder="Patient chief concerns, treatment expectations..."
                              value={activeSession?.notes?.patientFeedback || ''}
                              onChange={e => updateNotes({ patientFeedback: e.target.value })}
                              style={{ borderRadius: 6, padding: '8px 10px', fontSize: 12.5 }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Vitals Card */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                    <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
                      <div style={{ padding: '12px 16px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: 13, color: '#0369A1', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Heart size={15} color="#EF4444" /> Vitals
                        </span>
                      </div>

                      <div style={{ padding: 18 }}>
                        <div className="consultation-vitals-card-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '10px 12px' }}>
                            <label className="form-label" style={{ fontSize: 11, fontWeight: 700, color: '#64748B', marginBottom: 4 }}>Temp (°F)</label>
                            <input
                              type="text"
                              className="form-input"
                              value={activeSession?.vitals.temperature ?? '98.6'}
                              onChange={e => updateVitals({ temperature: e.target.value })}
                              style={{ fontSize: 14, fontWeight: 700, color: '#0F172A', background: '#FFFFFF', borderRadius: 6, padding: '6px 8px' }}
                            />
                          </div>

                          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '10px 12px' }}>
                            <label className="form-label" style={{ fontSize: 11, fontWeight: 700, color: '#64748B', marginBottom: 4 }}>Pulse (BPM)</label>
                            <input
                              type="text"
                              className="form-input"
                              value={activeSession?.vitals.pulse ?? '76'}
                              onChange={e => updateVitals({ pulse: e.target.value })}
                              style={{ fontSize: 14, fontWeight: 700, color: '#0F172A', background: '#FFFFFF', borderRadius: 6, padding: '6px 8px' }}
                            />
                          </div>

                          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '10px 12px' }}>
                            <label className="form-label" style={{ fontSize: 11, fontWeight: 700, color: '#64748B', marginBottom: 4 }}>Sys (mmHg)</label>
                            <input
                              type="text"
                              className="form-input"
                              value={activeSession?.vitals.bpSystolic ?? '120'}
                              onChange={e => updateVitals({ bpSystolic: e.target.value })}
                              style={{ fontSize: 14, fontWeight: 700, color: '#0F172A', background: '#FFFFFF', borderRadius: 6, padding: '6px 8px' }}
                            />
                          </div>

                          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '10px 12px' }}>
                            <label className="form-label" style={{ fontSize: 11, fontWeight: 700, color: '#64748B', marginBottom: 4 }}>Dia (mmHg)</label>
                            <input
                              type="text"
                              className="form-input"
                              value={activeSession?.vitals.bpDiastolic ?? '80'}
                              onChange={e => updateVitals({ bpDiastolic: e.target.value })}
                              style={{ fontSize: 14, fontWeight: 700, color: '#0F172A', background: '#FFFFFF', borderRadius: 6, padding: '6px 8px' }}
                            />
                          </div>

                          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '10px 12px' }}>
                            <label className="form-label" style={{ fontSize: 11, fontWeight: 700, color: '#64748B', marginBottom: 4 }}>Weight (kg)</label>
                            <input
                              type="text"
                              className="form-input"
                              value={activeSession?.vitals.weight ?? '68'}
                              onChange={e => updateVitals({ weight: e.target.value })}
                              style={{ fontSize: 14, fontWeight: 700, color: '#0F172A', background: '#FFFFFF', borderRadius: 6, padding: '6px 8px' }}
                            />
                          </div>

                          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '10px 12px' }}>
                            <label className="form-label" style={{ fontSize: 11, fontWeight: 700, color: '#64748B', marginBottom: 4 }}>Height (cm)</label>
                            <input
                              type="text"
                              className="form-input"
                              value={activeSession?.vitals.height ?? '168'}
                              onChange={e => updateVitals({ height: e.target.value })}
                              style={{ fontSize: 14, fontWeight: 700, color: '#0F172A', background: '#FFFFFF', borderRadius: 6, padding: '6px 8px' }}
                            />
                          </div>

                          <div style={{ gridColumn: 'span 2', background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '10px 12px' }}>
                            <label className="form-label" style={{ fontSize: 11, fontWeight: 700, color: '#64748B', marginBottom: 4 }}>SpO2 (%)</label>
                            <input
                              type="text"
                              className="form-input"
                              value={activeSession?.vitals.spo2 ?? '99'}
                              onChange={e => updateVitals({ spo2: e.target.value })}
                              style={{ fontSize: 14, fontWeight: 700, color: '#0F172A', background: '#FFFFFF', borderRadius: 6, padding: '6px 8px' }}
                            />
                          </div>
                        </div>

                        {/* Dynamic BMI Gauge */}
                        <div style={{
                          marginTop: 16, padding: '14px 16px', background: '#F0FDF4',
                          borderRadius: 8, border: '1px solid #BBF7D0', display: 'flex',
                          alignItems: 'center', justifyContent: 'space-between'
                        }}>
                          <div>
                            <div style={{ fontSize: 10, color: '#166534', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                              BMI
                            </div>
                            <div style={{ fontSize: 22, fontWeight: 900, color: '#15803D', marginTop: 2 }}>
                              {calculatedBMI}
                            </div>
                          </div>
                          <div>
                            <span style={{ fontSize: 12, fontWeight: 700, color: parseFloat(calculatedBMI) >= 25 ? '#B45309' : '#15803D' }}>
                              {parseFloat(calculatedBMI) >= 30 ? 'Obese' : parseFloat(calculatedBMI) >= 25 ? 'Overweight' : parseFloat(calculatedBMI) >= 18.5 ? 'Normal' : 'Underweight'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom Action Buttons */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginTop: 24,
                  paddingTop: 16,
                  borderTop: '1px solid #E2E8F0',
                  flexWrap: 'wrap',
                  gap: 12
                }}>
                  <div>
                    <button
                      type="button"
                      onClick={onSkipOrSaveEmpty}
                      className="btn btn-ghost btn-sm"
                      style={{ color: '#64748B', fontWeight: 600 }}
                    >
                      Skip / Save Empty
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: 10 }}>
                    <button
                      type="button"
                      onClick={onSaveClinicalData}
                      className="btn btn-outline"
                      style={{ borderColor: '#CBD5E1', color: '#0F172A', background: '#FFFFFF', fontWeight: 700, borderRadius: 8 }}
                    >
                      <Save size={14} /> Save Clinical Data
                    </button>

                    <button
                      type="button"
                      onClick={onSaveAndNext}
                      className="btn btn-primary"
                      style={{ background: '#0284C7', borderColor: '#0284C7', fontWeight: 700, borderRadius: 8, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      Save &amp; Next →
                    </button>
                  </div>
                </div>
              </div>
            </div>
  );
}
