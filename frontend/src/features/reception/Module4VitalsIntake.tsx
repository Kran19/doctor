'use client';
import React from 'react';
import { Activity, CheckCircle2, Edit3, FileText, Heart, TrendingUp, TrendingDown, Minus, Scale } from 'lucide-react';

export interface IntakeVitalsForm {
  temp: string;
  pulse: string;
  bpSystolic: string;
  bpDiastolic: string;
  weight: string;
  height: string;
  spo2: string;
}

export interface IntakeComplaintForm {
  symptoms: string;
  durationYears: string;
  durationMonths: string;
  durationDays: string;
  severity: 'MILD' | 'MODERATE' | 'SEVERE';
  onset: string;
  aggravating: string;
  relieving: string;
  medicalHistory: string;
  pastSurgical: string;
  currentMedications: string;
  allergies: string;
  personalHistory: string;
  obstetricHistory: string;
  nursingNotes: string;
  patientFeedback: string;
}

export interface WeightRecordSummary {
  weightKg: number;
  bmi?: number;
  caseId?: string;
  recordedAt?: string;
}

export interface Module4VitalsIntakeProps {
  viewMode: 'all' | 'single';
  vitals: IntakeVitalsForm;
  setVitals: React.Dispatch<React.SetStateAction<IntakeVitalsForm>>;
  complaintForm: IntakeComplaintForm;
  setComplaintForm: React.Dispatch<React.SetStateAction<IntakeComplaintForm>>;
  vitalsSaved: boolean;
  isFileLocked: boolean;
  activeCaseNumber: string;
  lastVisitDisplay: string;
  activeDoctorName: string;
  calculatedBMI: string;
  getBMICategory: (bmi: number) => { label: string; color: string };
  previousWeight?: WeightRecordSummary | null;
  weightHistory?: WeightRecordSummary[];
  onCopyPreviousVitals: () => void;
  onSaveClinicalData: () => void;
  isSavingClinical?: boolean;
  lastClinicalSavedAt?: string | null;
  onGoToQueue?: () => void;
}

export default function Module4VitalsIntake({
  viewMode,
  vitals,
  setVitals,
  complaintForm,
  setComplaintForm,
  vitalsSaved,
  isFileLocked,
  activeCaseNumber,
  lastVisitDisplay,
  activeDoctorName,
  calculatedBMI,
  getBMICategory,
  previousWeight = null,
  weightHistory = [],
  onCopyPreviousVitals,
  onSaveClinicalData,
  isSavingClinical = false,
  lastClinicalSavedAt = null,
  onGoToQueue,
}: Module4VitalsIntakeProps) {
  return (
        <div
          id="section-vitals"
          style={{
            scrollMarginTop: 136,
            marginBottom: viewMode === 'all' ? 36 : 0
          }}
        >
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            padding: '10px 16px',
            background: '#FFFFFF',
            borderRadius: 10,
            border: '1px solid var(--border)',
            borderLeft: '5px solid #EF4444',
            marginBottom: 14,
            boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{
                background: '#EF4444',
                color: '#FFFFFF',
                fontWeight: 900,
                fontSize: 12,
                padding: '3px 10px',
                borderRadius: 6
              }}>
                Module 4
              </span>
              <h2 style={{ fontSize: 17, fontWeight: 900, color: 'var(--text-primary)', margin: 0 }}>
                Complaints &amp; Vitals (Intake Triage)
              </h2>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                • Front-desk or triage nursing intake conducted before the patient enters doctor room
              </span>
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              {vitalsSaved ? (
                <span className="badge badge-success" style={{ padding: '6px 12px', fontWeight: 800 }}>
                  Intake Ready (Vit ✓ / Cmp ✓)
                </span>
              ) : (
                <span className="badge badge-warning" style={{ padding: '6px 12px', fontWeight: 800 }}>
                  Intake Pending (Vit ✗ / Cmp ✗)
                </span>
              )}
            </div>
          </div>

          {/* Linked Case Banner */}
          <div style={{
            background: 'linear-gradient(135deg, #FEF2F2, #FFF1F2)',
            border: '1px solid #FECDD3',
            borderRadius: 8,
            padding: '10px 16px',
            marginBottom: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Activity size={16} color="#E11D48" />
              <span style={{ fontWeight: 800, fontSize: 13, color: '#9F1239' }}>
                Linked Case: Case {activeCaseNumber} • {lastVisitDisplay} (Active)
              </span>
              <span style={{ fontSize: 12, color: '#BE123C' }}>
                — Attending Physician: <strong>{activeDoctorName}</strong>
              </span>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={onCopyPreviousVitals}
                className="btn btn-outline btn-sm"
                style={{ fontSize: 11.5, borderColor: '#FDA4AF', color: '#9F1239', background: '#FFFFFF' }}
              >
                Same as Previous (Visit #4)
              </button>
            </div>
          </div>

          <div className="patient-hub-grid-vitals">
            {/* Left: Vitals Form */}
            <div className="card">
              <div className="card-header">
                <span className="card-title">
                  <Heart size={16} color="#EF4444" /> Vitals Form
                </span>
                {vitalsSaved && <span className="badge badge-success">Saved ✓</span>}
              </div>

              <div className="card-body">
                <div className="patient-form-grid-2col">
                  <div>
                    <label className="form-label">Temp (°F) [Default 98.6]</label>
                    <input
                      type="number"
                      step="0.1"
                      className="form-input"
                      value={vitals.temp}
                      disabled={isFileLocked}
                      onChange={e => setVitals({ ...vitals, temp: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label">Pulse (BPM) [Default 72]</label>
                    <input
                      type="number"
                      className="form-input"
                      value={vitals.pulse}
                      disabled={isFileLocked}
                      onChange={e => setVitals({ ...vitals, pulse: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label">Systolic BP (mmHg) [120]</label>
                    <input
                      type="number"
                      className="form-input"
                      value={vitals.bpSystolic}
                      disabled={isFileLocked}
                      onChange={e => setVitals({ ...vitals, bpSystolic: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label">Diastolic BP (mmHg) [80]</label>
                    <input
                      type="number"
                      className="form-input"
                      value={vitals.bpDiastolic}
                      disabled={isFileLocked}
                      onChange={e => setVitals({ ...vitals, bpDiastolic: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label">Weight (kg) [70 kg]</label>
                    <input
                      type="number"
                      step="0.5"
                      className="form-input"
                      value={vitals.weight}
                      disabled={isFileLocked}
                      onChange={e => setVitals({ ...vitals, weight: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label">Height (cm) [170 cm]</label>
                    <input
                      type="number"
                      className="form-input"
                      value={vitals.height}
                      disabled={isFileLocked}
                      onChange={e => setVitals({ ...vitals, height: e.target.value })}
                    />
                  </div>

                  <div style={{ gridColumn: 'span 2' }}>
                    <label className="form-label">SpO2 Oxygen Saturation (%) [98%]</label>
                    <input
                      type="number"
                      className="form-input"
                      value={vitals.spo2}
                      disabled={isFileLocked}
                      onChange={e => setVitals({ ...vitals, spo2: e.target.value })}
                    />
                  </div>
                </div>

                {/* Auto-computed BMI */}
                <div
                  data-testid="auto-bmi-card"
                  style={{
                    marginTop: 16, padding: 14, background: '#F8FAFC',
                    borderRadius: 8, border: '1px solid #E2E8F0',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    flexWrap: 'wrap', gap: 8
                  }}
                >
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>
                      Auto-Computed BMI: Weight / (Height)²
                    </div>
                    <div style={{ fontSize: 20, fontWeight: 900, color: 'var(--text-primary)', marginTop: 2 }}>
                      {calculatedBMI} kg/m²
                    </div>
                  </div>

                  {calculatedBMI !== '—' && (
                    <span className="badge" style={{
                      background: getBMICategory(parseFloat(calculatedBMI)).color,
                      color: 'white', fontWeight: 800, padding: '5px 12px'
                    }}>
                      {getBMICategory(parseFloat(calculatedBMI)).label}
                    </span>
                  )}
                </div>

                {/* Weight Gain / Weight Loss Tracker (Auto-Computed vs Previous Visit) */}
                {(() => {
                  const currWeight = parseFloat(vitals.weight) || 0;
                  const prevWeight = previousWeight?.weightKg || 0;
                  const hasComparison = currWeight > 0 && prevWeight > 0;
                  const diffKg = hasComparison ? +(currWeight - prevWeight).toFixed(2) : 0;
                  const diffPct = hasComparison && prevWeight > 0 ? +((diffKg / prevWeight) * 100).toFixed(1) : 0;
                  const isGain = hasComparison && diffKg > 0.05;
                  const isLoss = hasComparison && diffKg < -0.05;
                  const isStable = hasComparison && !isGain && !isLoss;

                  const cardBg = isGain
                    ? '#FFF7ED'
                    : isLoss
                      ? '#F0F9FF'
                      : isStable
                        ? '#F0FDF4'
                        : '#F8FAFC';
                  const cardBorder = isGain
                    ? '#FDBA74'
                    : isLoss
                      ? '#7DD3FC'
                      : isStable
                        ? '#86EFAC'
                        : '#E2E8F0';
                  const badgeBg = isGain
                    ? '#EA580C'
                    : isLoss
                      ? '#0284C7'
                      : isStable
                        ? '#16A34A'
                        : '#64748B';
                  const accentColor = isGain
                    ? '#C2410C'
                    : isLoss
                      ? '#0369A1'
                      : isStable
                        ? '#15803D'
                        : '#475569';

                  const formatPrevDate = (iso?: string) => {
                    if (!iso) return '';
                    const d = new Date(iso);
                    if (isNaN(d.getTime())) return iso;
                    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
                  };

                  return (
                    <div
                      data-testid="weight-trend-card"
                      style={{
                        marginTop: 10,
                        padding: '12px 14px',
                        background: cardBg,
                        borderRadius: 8,
                        border: `1.5px solid ${cardBorder}`,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <div>
                          <div style={{ fontSize: 10.5, color: accentColor, textTransform: 'uppercase', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 5 }}>
                            <Scale size={12} /> Weight Change (Gain / Loss)
                          </div>
                          {hasComparison ? (
                            <div style={{ fontSize: 17, fontWeight: 900, color: accentColor, marginTop: 2, display: 'flex', alignItems: 'center', gap: 6 }}>
                              {isGain && <TrendingUp size={17} />}
                              {isLoss && <TrendingDown size={17} />}
                              {isStable && <Minus size={17} />}
                              <span>
                                {isGain
                                  ? `+${diffKg.toFixed(1)} kg (+${diffPct.toFixed(1)}%)`
                                  : isLoss
                                    ? `${diffKg.toFixed(1)} kg (${diffPct.toFixed(1)}%)`
                                    : '0.0 kg (Stable)'}
                              </span>
                            </div>
                          ) : (
                            <div style={{ fontSize: 14, fontWeight: 800, color: '#334155', marginTop: 3 }}>
                              {currWeight > 0 ? `${currWeight.toFixed(1)} kg — Baseline Weight` : 'Enter weight to calculate'}
                            </div>
                          )}
                        </div>

                        <span
                          data-testid="weight-trend-badge"
                          className="badge"
                          style={{
                            background: badgeBg,
                            color: '#FFFFFF',
                            fontWeight: 800,
                            padding: '5px 12px',
                            fontSize: 11.5,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4
                          }}
                        >
                          {isGain
                            ? '↑ Weight Gain'
                            : isLoss
                              ? '↓ Weight Loss'
                              : isStable
                                ? '✓ No Weight Change'
                                : '1st Weight Record'}
                        </span>
                      </div>

                      <div style={{ fontSize: 11.5, color: '#475569', fontWeight: 600, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                        {hasComparison ? (
                          <>
                            <span>
                              Previous: <strong>{prevWeight.toFixed(1)} kg</strong> → Current: <strong>{currWeight.toFixed(1)} kg</strong>
                            </span>
                            {(previousWeight?.recordedAt || previousWeight?.caseId) && (
                              <span style={{ fontSize: 11, color: '#64748B' }}>
                                Last recorded{previousWeight.recordedAt ? ` on ${formatPrevDate(previousWeight.recordedAt)}` : ''}
                                {previousWeight.caseId ? ` (${previousWeight.caseId})` : ''}
                              </span>
                            )}
                          </>
                        ) : (
                          <span>
                            Save vitals to set baseline; subsequent visits automatically show Weight Gain or Weight Loss.
                          </span>
                        )}
                      </div>

                      {weightHistory.length >= 2 && (
                        <div style={{
                          paddingTop: 6,
                          borderTop: `1px dashed ${cardBorder}`,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          flexWrap: 'wrap',
                          fontSize: 10.5,
                          color: '#475569'
                        }}>
                          <span style={{ fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>Recent:</span>
                          {weightHistory.slice(0, 4).reverse().map((wh, idx, arr) => (
                            <span key={`${wh.caseId || 'w'}-${idx}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                              <span style={{
                                padding: '1px 7px', borderRadius: 999,
                                background: '#FFFFFF', border: '1px solid #CBD5E1', fontWeight: 700, color: '#0F172A'
                              }}>
                                {wh.recordedAt ? `${formatPrevDate(wh.recordedAt)}: ` : ''}{wh.weightKg.toFixed(1)} kg
                              </span>
                              {idx < arr.length - 1 && <span style={{ color: '#94A3B8' }}>→</span>}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Right: Complaints & Intake Form */}
            <div className="card">
              <div className="card-header">
                <span className="card-title">
                  <Activity size={16} color="var(--primary)" /> Present Complaint &amp; Intake Details
                </span>
              </div>

              <div className="card-body">
                <div style={{ marginBottom: 14 }}>
                  <label className="form-label">Present Complaint / Reason for visit *</label>
                  <textarea
                    className="form-input"
                    rows={2}
                    placeholder="e.g. Headache and fever for 3 days"
                    value={complaintForm.symptoms}
                    disabled={isFileLocked}
                    onChange={e => setComplaintForm({ ...complaintForm, symptoms: e.target.value })}
                  />
                </div>

                <div className="patient-form-grid-3col" style={{ marginBottom: 14 }}>
                  <div>
                    <label className="form-label">Duration (Yrs)</label>
                    <input
                      type="number"
                      className="form-input"
                      value={complaintForm.durationYears}
                      disabled={isFileLocked}
                      onChange={e => setComplaintForm({ ...complaintForm, durationYears: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Duration (Mos)</label>
                    <input
                      type="number"
                      className="form-input"
                      value={complaintForm.durationMonths}
                      disabled={isFileLocked}
                      onChange={e => setComplaintForm({ ...complaintForm, durationMonths: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Duration (Days)</label>
                    <input
                      type="number"
                      className="form-input"
                      value={complaintForm.durationDays}
                      disabled={isFileLocked}
                      onChange={e => setComplaintForm({ ...complaintForm, durationDays: e.target.value })}
                    />
                  </div>
                </div>

                {/* Severity */}
                <div style={{ marginBottom: 14 }}>
                  <label className="form-label">Severity Level</label>
                  <div style={{ display: 'flex', gap: 10 }}>
                    {(['MILD', 'MODERATE', 'SEVERE'] as const).map(sev => (
                      <button
                        key={sev}
                        type="button"
                        disabled={isFileLocked}
                        onClick={() => setComplaintForm({ ...complaintForm, severity: sev })}
                        className={`btn ${complaintForm.severity === sev ? 'btn-primary' : 'btn-outline'} btn-sm`}
                        style={{ flex: 1 }}
                      >
                        {sev}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ marginBottom: 14 }}>
                  <label className="form-label">Onset</label>
                  <select
                    className="form-input"
                    value={complaintForm.onset}
                    disabled={isFileLocked}
                    onChange={e => setComplaintForm({ ...complaintForm, onset: e.target.value })}
                  >
                    <option value="Sudden">Sudden</option>
                    <option value="Gradual">Gradual</option>
                    <option value="Insidious">Insidious</option>
                    <option value="Acute">Acute</option>
                    <option value="Chronic">Chronic</option>
                  </select>
                </div>

                <div className="patient-form-grid-2col" style={{ marginBottom: 14 }}>
                  <div>
                    <label className="form-label">Aggravating Factors</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Heat, sweat, direct sunlight..."
                      value={complaintForm.aggravating}
                      disabled={isFileLocked}
                      onChange={e => setComplaintForm({ ...complaintForm, aggravating: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Relieving Factors</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Cold compress, rest, topicals..."
                      value={complaintForm.relieving}
                      disabled={isFileLocked}
                      onChange={e => setComplaintForm({ ...complaintForm, relieving: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Systemic History & Medical Context + Clinical Notes (Synced 1:1 with Doctor Consultation Tab 1) */}
          <div className="patient-hub-grid-vitals" style={{ marginTop: 16 }}>
            <div className="card">
              <div className="card-header">
                <span className="card-title">
                  <FileText size={16} color="var(--primary)" /> Systemic History &amp; Medical Context
                </span>
              </div>
              <div className="card-body">
                <div className="patient-form-grid-2col" style={{ gap: 12 }}>
                  <div>
                    <label className="form-label">Past Medical History</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Hypertension, Diabetes, Asthma..."
                      value={complaintForm.medicalHistory}
                      disabled={isFileLocked}
                      onChange={e => setComplaintForm({ ...complaintForm, medicalHistory: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Past Surgical History</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Appendectomy, Cholecystectomy..."
                      value={complaintForm.pastSurgical}
                      disabled={isFileLocked}
                      onChange={e => setComplaintForm({ ...complaintForm, pastSurgical: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Current Medications</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Telmisartan 40mg OD, Metformin..."
                      value={complaintForm.currentMedications}
                      disabled={isFileLocked}
                      onChange={e => setComplaintForm({ ...complaintForm, currentMedications: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Drug &amp; Environmental Allergies</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Penicillin, Sulfa drugs, None Reported..."
                      value={complaintForm.allergies}
                      disabled={isFileLocked}
                      onChange={e => setComplaintForm({ ...complaintForm, allergies: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Personal History</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Diet, sleep, smoking, alcohol..."
                      value={complaintForm.personalHistory}
                      disabled={isFileLocked}
                      onChange={e => setComplaintForm({ ...complaintForm, personalHistory: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Obstetric/Gyneco History</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Gravida/Para, LMP regularity..."
                      value={complaintForm.obstetricHistory}
                      disabled={isFileLocked}
                      onChange={e => setComplaintForm({ ...complaintForm, obstetricHistory: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <span className="card-title">
                  <Edit3 size={16} color="var(--primary)" /> Clinical Notes &amp; Observations
                </span>
              </div>
              <div className="card-body">
                <div style={{ marginBottom: 14 }}>
                  <label className="form-label">Nursing Notes</label>
                  <textarea
                    className="form-input"
                    rows={3}
                    placeholder="Triage nursing observations, behavioral notes..."
                    value={complaintForm.nursingNotes}
                    disabled={isFileLocked}
                    onChange={e => setComplaintForm({ ...complaintForm, nursingNotes: e.target.value })}
                  />
                </div>
                <div style={{ marginBottom: 16 }}>
                  <label className="form-label">Patient Feedback / Expectations</label>
                  <textarea
                    className="form-input"
                    rows={2}
                    placeholder="Patient chief concerns, treatment expectations..."
                    value={complaintForm.patientFeedback}
                    disabled={isFileLocked}
                    onChange={e => setComplaintForm({ ...complaintForm, patientFeedback: e.target.value })}
                  />
                </div>

                <button
                  type="button"
                  onClick={onSaveClinicalData}
                  disabled={isFileLocked || isSavingClinical}
                  className="btn btn-primary"
                  style={{
                    width: '100%',
                    justifyContent: 'center',
                    background: vitalsSaved ? '#059669' : '#EF4444',
                    borderColor: vitalsSaved ? '#059669' : '#EF4444',
                    padding: 12,
                    fontWeight: 800,
                    opacity: isSavingClinical ? 0.75 : 1,
                    transition: 'background 0.2s ease'
                  }}
                >
                  <CheckCircle2 size={16} />{' '}
                  {isSavingClinical
                    ? 'Saving Clinical Data...'
                    : vitalsSaved
                      ? 'Clinical Data Saved — Click to Update (Vit ✓ / Cmp ✓)'
                      : 'Save Clinical Data (Update Queue Vit ✓ / Cmp ✓)'}
                </button>

                {(vitalsSaved || lastClinicalSavedAt) && (
                  <div
                    role="status"
                    style={{
                      marginTop: 12,
                      padding: '10px 14px',
                      borderRadius: 8,
                      background: '#ECFDF5',
                      border: '1px solid #A7F3D0',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 10
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#065F46', fontSize: 12.5, fontWeight: 700 }}>
                      <CheckCircle2 size={16} color="#059669" />
                      <span>
                        Saved &amp; synced to Queue (Vit ✓ / Cmp ✓) &amp; {activeDoctorName}
                        {lastClinicalSavedAt ? ` • ${lastClinicalSavedAt}` : ''}
                      </span>
                    </div>
                    {onGoToQueue && (
                      <button
                        type="button"
                        onClick={onGoToQueue}
                        className="btn btn-sm"
                        style={{
                          background: '#059669',
                          color: '#FFFFFF',
                          border: 'none',
                          fontWeight: 700,
                          fontSize: 12,
                          padding: '6px 12px'
                        }}
                      >
                        View in OPD Queue →
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
  );
}
