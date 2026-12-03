'use client';
import React from 'react';
import { CheckCircle2, FileText, Heart, Layers, Pill, Scissors, Stethoscope, User } from 'lucide-react';
import { formatToDDMMYYYY } from '@/features/consultation/consultationConstants';
import type { ConsultationSession, Patient, PrescriptionItem, ProcedureExecutionItem, ProcedurePrescriptionItem } from '@/store';

export interface Tab7FinalReportProps {
  activeSession: ConsultationSession | null;
  caseId: string;
  completedProceduresCount: number;
  discountAmount: number;
  fullPackageProceduresTotal: number;
  grossSubtotal: number;
  handleFinalizeSession: () => void;
  investigationsTotal: number;
  isSessionWise: boolean;
  netEstimatedBill: number;
  nextSessionItem: ProcedureExecutionItem | null | undefined;
  patient: Patient;
  pharmacyTotal: number;
  printableProcedurePrescriptions: ProcedurePrescriptionItem[];
  proceduresFutureBalance: number;
  proceduresTotal: number;
  profileForm: any;
  sessionWiseProceduresTotal: number;
  setActiveTab: any;
  uniqueInvestigations: any[];
  uniquePrescriptions: PrescriptionItem[];
  uniqueProcedures: ProcedureExecutionItem[];
  updateBilling: any;
  updateProcedure: any;
}

export default function Tab7FinalReport({
  activeSession,
  caseId,
  completedProceduresCount,
  discountAmount,
  fullPackageProceduresTotal,
  grossSubtotal,
  handleFinalizeSession,
  investigationsTotal,
  isSessionWise,
  netEstimatedBill,
  nextSessionItem,
  patient,
  pharmacyTotal,
  printableProcedurePrescriptions,
  proceduresFutureBalance,
  proceduresTotal,
  profileForm,
  sessionWiseProceduresTotal,
  setActiveTab,
  uniqueInvestigations,
  uniquePrescriptions,
  uniqueProcedures,
  updateBilling,
  updateProcedure,
}: Tab7FinalReportProps) {
  return (
            <div className="card" style={{ borderRadius: '0 0 14px 14px', borderTop: 'none', border: '1px solid #E2E8F0', background: '#FFFFFF', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)' }}>
              <div className="card-body">
                <div style={{ textAlign: 'center', marginBottom: 20 }}>
                  <h3 style={{ fontSize: 20, fontWeight: 900, color: '#036d92' }}>
                    Consultation Clinical Summary & Digital Sign-Off
                  </h3>
                </div>

                {/* Summary Grid: Container 1 (Patient Demographics & Identity) + Container 2 (Combined Clinical Diagnosis & Triage Vitals) */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: 16, marginBottom: 20 }}>
                  {/* Container 1: Patient Identity & Demographic Profile */}
                  <div style={{ background: '#F8FAFC', padding: 16, borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12, paddingBottom: 6, borderBottom: '1px solid #E2E8F0' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <User size={15} color="#036d92" />
                          <span style={{ fontWeight: 800, color: '#036d92', fontSize: 13 }}>Patient Details</span>
                        </div>
                      </div>

                      {/* Patient Name Banner */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12, background: '#FFFFFF', padding: '10px 12px', borderRadius: 8, border: '1px solid #E2E8F0' }}>
                        <div style={{
                          width: 44,
                          height: 44,
                          borderRadius: '50%',
                          background: 'linear-gradient(135deg, #036d92 0%, #0284C7 100%)',
                          color: '#FFFFFF',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 900,
                          fontSize: 16,
                          boxShadow: '0 2px 6px rgba(3, 109, 146, 0.25)',
                          flexShrink: 0
                        }}>
                          {patient.firstName ? patient.firstName.charAt(0).toUpperCase() : 'P'}{patient.lastName ? patient.lastName.charAt(0).toUpperCase() : ''}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 16, fontWeight: 900, color: '#0F172A', letterSpacing: '-0.01em' }}>
                              {patient.firstName} {patient.lastName}
                            </span>
                            <span className="badge" style={{ background: '#E0F2FE', color: '#0369A1', fontWeight: 800, fontFamily: 'monospace', fontSize: 10.5 }}>
                              {patient.mrdNumber || '—'}
                            </span>
                            {(patient.bloodGroup || profileForm.bloodGroup) && (
                              <span className="badge" style={{ background: '#FEF2F2', color: '#B91C1C', fontWeight: 800, fontSize: 10.5 }}>
                                {patient.bloodGroup || profileForm.bloodGroup}
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 2 }}>
                            {patient.age ? `${patient.age} Yrs` : '—'} • {patient.gender === 'M' ? 'Male' : (patient.gender === 'F' ? 'Female' : patient.gender)} • Visit Case: <strong style={{ color: '#036d92', fontFamily: 'monospace' }}>{caseId}</strong>
                          </div>
                        </div>
                      </div>

                      {/* Structured Demographic Information Grid */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))', gap: 8, background: '#FFFFFF', padding: '10px 12px', borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 11.5, wordBreak: 'break-word' }}>
                        <div>
                          <span style={{ color: '#64748B', fontWeight: 600 }}>Mobile / Phone:</span>
                          <div style={{ fontWeight: 800, color: '#0F172A' }}>{patient.mobile ? `+91 ${patient.mobile}` : '—'}</div>
                        </div>
                        <div>
                          <span style={{ color: '#64748B', fontWeight: 600 }}>Emergency Contact:</span>
                          <div style={{ fontWeight: 800, color: '#0F172A' }}>{patient.emergencyContact || profileForm.emergencyContact || '—'}</div>
                        </div>
                        <div style={{ gridColumn: 'span 2' }}>
                          <span style={{ color: '#64748B', fontWeight: 600 }}>Residential Address:</span>
                          <div style={{ fontWeight: 700, color: '#0F172A' }}>
                            {[patient.address || profileForm.address, patient.city || profileForm.city, patient.state || profileForm.state].filter(Boolean).join(', ') || '—'}
                          </div>
                        </div>
                        <div>
                          <span style={{ color: '#64748B', fontWeight: 600 }}>Occupation &amp; Marital:</span>
                          <div style={{ fontWeight: 700, color: '#0F172A' }}>
                            {[patient.occupation || profileForm.occupation, patient.maritalStatus || profileForm.maritalStatus].filter(Boolean).join(' • ') || '—'}
                          </div>
                        </div>
                        <div>
                          <span style={{ color: '#64748B', fontWeight: 600 }}>Consulting Doctor:</span>
                          <div style={{ fontWeight: 700, color: '#036d92' }}>
                            {activeSession?.doctorName || 'Dr. Raj Valaki'}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: '#64748B' }}>
                      <span>Encounter Date: <strong style={{ color: '#0F172A' }}>{formatToDDMMYYYY(new Date())}</strong></span>
                    </div>
                  </div>

                  {/* Container 2: Combined Clinical Diagnosis & Encounter Triage Vitals */}
                  <div style={{ background: '#F8FAFC', padding: 16, borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}>
                    {/* Sub-Block A: Clinical Diagnosis */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 8, paddingBottom: 6, borderBottom: '1px solid #E2E8F0' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Stethoscope size={15} color="#036d92" />
                        <span style={{ fontWeight: 800, color: '#036d92', fontSize: 13 }}>Diagnosis &amp; Plan</span>
                      </div>
                    </div>

                    <div style={{ lineHeight: 1.55, wordBreak: 'break-word' }}>
                      <div><strong>Complaint:</strong> {activeSession?.complaints.presentComplaint || 'General OPD Consultation & Clinical Evaluation'}</div>
                      <div style={{ marginTop: 4 }}>
                        <strong>Diagnosis:</strong> {activeSession?.diagnosis.finalDiagnosis || activeSession?.diagnosis.primaryDiagnosis || (caseId === 'C004-001-22092026' ? 'Tinea corporis' : 'General Clinical OPD Consultation')}
                        {activeSession?.diagnosis.status && <span style={{ marginLeft: 6, fontWeight: 700, color: activeSession.diagnosis.status === 'Confirmed' ? '#059669' : '#D97706' }}>[{activeSession.diagnosis.status}]</span>}
                        {activeSession?.diagnosis.icd10Code && <span style={{ marginLeft: 4, fontFamily: 'monospace', fontSize: 10, background: '#E0F2FE', color: '#0369A1', padding: '1px 5px', borderRadius: 3 }}>ICD-10: {activeSession.diagnosis.icd10Code}</span>}
                      </div>
                      {activeSession?.diagnosis.diagnosisNote && (
                        <div style={{ marginTop: 4, fontSize: 11.5, color: '#334155' }}>
                          <strong>Note:</strong> {activeSession.diagnosis.diagnosisNote}
                        </div>
                      )}
                      {activeSession?.diagnosis.dietAdvice && (
                        <div style={{ marginTop: 4, fontSize: 11.5, color: '#64748B' }}>
                          <strong>Diet Advice:</strong> {activeSession.diagnosis.dietAdvice}
                        </div>
                      )}
                      <div style={{ marginTop: 4 }}><strong>Follow-Up:</strong> {activeSession?.diagnosis.followUpDays ? `${activeSession.diagnosis.followUpDays} Days${activeSession.diagnosis.followUpDate ? ` (${activeSession.diagnosis.followUpDate})` : ''}` : (activeSession?.diagnosis.followUpDate || 'As advised')} {activeSession?.diagnosis.followUpPurpose ? `— ${activeSession.diagnosis.followUpPurpose}` : ''}</div>
                    </div>

                    {/* Subtle Divider */}
                    <div style={{ margin: '10px 0', borderTop: '1px dashed #CBD5E1' }} />

                    {/* Sub-Block B: Vitals */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 8, paddingBottom: 6, borderBottom: '1px solid #E2E8F0' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Heart size={15} color="#036d92" />
                        <span style={{ fontWeight: 800, color: '#036d92', fontSize: 13 }}>Vitals &amp; Assessment</span>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 105px), 1fr))', gap: 8, marginBottom: 8 }}>
                      <div style={{ background: '#FFFFFF', padding: '6px 8px', borderRadius: 6, border: '1px solid #CBD5E1', minWidth: 0, overflow: 'hidden' }}>
                        <div style={{ fontSize: 9.5, color: '#64748B', fontWeight: 700, letterSpacing: '0.01em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>BLOOD PRESSURE</div>
                        <div style={{ fontSize: 12.5, fontWeight: 900, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{activeSession?.vitals.bpSystolic || 120}/{activeSession?.vitals.bpDiastolic || 80} <span style={{ fontSize: 9.5, color: '#64748B', fontWeight: 600 }}>mmHg</span></div>
                      </div>
                      <div style={{ background: '#FFFFFF', padding: '6px 8px', borderRadius: 6, border: '1px solid #CBD5E1', minWidth: 0, overflow: 'hidden' }}>
                        <div style={{ fontSize: 9.5, color: '#64748B', fontWeight: 700, letterSpacing: '0.01em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>PULSE / SPO2</div>
                        <div style={{ fontSize: 12.5, fontWeight: 900, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{activeSession?.vitals.pulse || 76} <span style={{ fontSize: 9.5, color: '#64748B', fontWeight: 600 }}>bpm</span> • {activeSession?.vitals.spo2 || 99}%</div>
                      </div>
                      <div style={{ background: '#FFFFFF', padding: '6px 8px', borderRadius: 6, border: '1px solid #CBD5E1', minWidth: 0, overflow: 'hidden' }}>
                        <div style={{ fontSize: 9.5, color: '#64748B', fontWeight: 700, letterSpacing: '0.01em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>TEMP / WEIGHT</div>
                        <div style={{ fontSize: 12.5, fontWeight: 900, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{activeSession?.vitals.temperature || '98.6'}°F • {activeSession?.vitals.weight || 68}kg</div>
                      </div>
                    </div>

                    <div style={{ lineHeight: 1.55, wordBreak: 'break-word' }}>
                      <div>
                        <strong>Allergies:</strong> <span style={{ color: activeSession?.history.allergies?.toLowerCase().includes('penicillin') ? '#DC2626' : '#059669', fontWeight: 700 }}>{activeSession?.history.allergies || 'None Reported'}</span>
                      </div>
                      <div style={{ marginTop: 4 }}>
                        <strong>Past Medical / Surgical:</strong> {activeSession?.history.pastMedical || 'Known hypertensive on regular treatment'}
                      </div>
                      <div style={{ marginTop: 4, color: '#64748B', fontSize: 11 }}>
                        <strong>Clinical Notes:</strong> {activeSession?.notes?.nursingNotes || 'Patient oriented, vitals stable, fit for outpatient procedural evaluation.'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 2: Full-Width Ordered Pharmacy & Tests Clinical Tables */}
                <div style={{
                  background: '#FFFFFF',
                  border: '1.5px solid #036d92',
                  borderRadius: 10,
                  padding: 16,
                  marginBottom: 20,
                  boxShadow: '0 2px 10px rgba(3, 109, 146, 0.08)'
                }}>
                  {/* Top Ribbon Header */}
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 14,
                    paddingBottom: 10,
                    borderBottom: '1.5px solid #E0F2FE',
                    flexWrap: 'wrap',
                    gap: 8
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{
                        background: 'linear-gradient(135deg, #036d92 0%, #0284C7 100%)',
                        color: '#FFFFFF',
                        padding: '5px 8px',
                        borderRadius: 6,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}>
                        <Pill size={16} />
                      </div>
                      <div style={{ fontWeight: 900, color: '#036d92', fontSize: 14 }}>
                        Prescriptions &amp; Lab Orders
                      </div>
                    </div>
                  </div>

                  {/* 1. Prescribed Medicines (Drugs) Table */}
                  <div style={{
                    background: '#FFFFFF',
                    border: '1px solid #CBD5E1',
                    borderRadius: 8,
                    overflow: 'hidden',
                    marginBottom: 14,
                    boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
                  }}>
                    <div style={{
                      background: '#F1F5F9',
                      padding: '7px 12px',
                      fontSize: 11,
                      fontWeight: 800,
                      color: '#475569',
                      borderBottom: '1px solid #CBD5E1',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Pill size={14} color="#0284C7" />
                        <span style={{ letterSpacing: '0.02em' }}>
                          PRESCRIBED MEDICINES ({uniquePrescriptions.length})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('drugs')}
                        style={{ background: 'transparent', border: 'none', color: '#0284C7', fontSize: 11, fontWeight: 800, cursor: 'pointer', padding: 0 }}
                      >
                        ✎ Edit Rx (Tab 3) →
                      </button>
                    </div>

                    {(!uniquePrescriptions || uniquePrescriptions.length === 0) ? (
                      <div style={{ padding: '12px 14px', fontSize: 12, color: '#64748B', fontStyle: 'italic' }}>
                        No dispensary medicines prescribed.
                      </div>
                    ) : (
                      <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', fontSize: 11.5, borderCollapse: 'collapse', textAlign: 'left' }}>
                          <thead>
                            <tr style={{ background: '#F8FAFC', color: '#64748B', borderBottom: '1px solid #E2E8F0' }}>
                              <th style={{ padding: '7px 10px', fontWeight: 800, width: 80 }}>SR #</th>
                              <th style={{ padding: '7px 10px', fontWeight: 800 }}>MEDICINE NAME &amp; FORM</th>
                              <th style={{ padding: '7px 10px', fontWeight: 800 }}>DOSAGE / FREQUENCY</th>
                              <th style={{ padding: '7px 10px', fontWeight: 800 }}>DURATION</th>
                              <th style={{ padding: '7px 10px', fontWeight: 800, textAlign: 'center' }}>TOTAL QTY</th>
                              <th style={{ padding: '7px 10px', fontWeight: 800 }}>CLINICAL INSTRUCTIONS / TIMING</th>
                              <th style={{ padding: '7px 10px', fontWeight: 800, textAlign: 'center' }}>STATUS</th>
                              <th style={{ padding: '7px 10px', fontWeight: 800, textAlign: 'right' }}>PRICE</th>
                            </tr>
                          </thead>
                          <tbody>
                            {uniquePrescriptions.map((rx, idx) => {
                              const isPrimary = idx === 0;
                              return (
                                <tr
                                  key={rx.id || idx}
                                  style={{
                                    borderBottom: '1px solid #E2E8F0',
                                    background: isPrimary ? '#F0FDF4' : '#FFFFFF'
                                  }}
                                >
                                  <td style={{ padding: '7px 10px', fontWeight: 800, color: '#0F172A' }}>
                                    {idx + 1}/{uniquePrescriptions.length}
                                  </td>
                                  <td style={{ padding: '7px 10px', fontWeight: 800, color: '#0F172A' }}>
                                    <div>{rx.drugName || rx.brandName}</div>
                                    {(rx.genericName || rx.slotNo || rx.manufacturer) && (
                                      <div style={{ fontSize: 10, color: '#64748B', fontWeight: 500, marginTop: 1 }}>
                                        {rx.genericName && rx.genericName !== rx.drugName && <span>{rx.genericName} • </span>}
                                        {rx.manufacturer && <span>{rx.manufacturer} • </span>}
                                        {rx.slotNo && <span style={{ fontFamily: 'monospace', color: '#0369A1' }}>Slot: {rx.slotNo}</span>}
                                      </div>
                                    )}
                                  </td>
                                  <td style={{ padding: '7px 10px', color: '#334155' }}>
                                    <span style={{ fontWeight: 700 }}>{rx.dosage || '1 tab'}</span>
                                    {rx.frequency && <span style={{ color: '#0284C7', marginLeft: 4, fontWeight: 700 }}>• {rx.frequency}</span>}
                                  </td>
                                  <td style={{ padding: '7px 10px', color: '#475569', fontWeight: 600 }}>
                                    {rx.durationDays ? `${rx.durationDays} Days` : '5 Days'}
                                  </td>
                                  <td style={{ padding: '7px 10px', textAlign: 'center', fontWeight: 800, color: '#0F172A' }}>
                                    {rx.totalQty || '5'}
                                  </td>
                                  <td style={{ padding: '7px 10px', color: '#475569', fontSize: 11 }}>
                                    <div>{rx.instructions || 'After food'}</div>
                                    {rx.timing && <span style={{ fontSize: 9.5, color: '#059669', fontWeight: 700 }}>({rx.timing.replace('_', ' ')})</span>}
                                  </td>
                                  <td style={{ padding: '7px 10px', textAlign: 'center' }}>
                                    <span style={{
                                      fontSize: 10.5,
                                      fontWeight: 800,
                                      padding: '2.5px 8px',
                                      borderRadius: 12,
                                      background: '#DCFCE7',
                                      color: '#166534',
                                      display: 'inline-block',
                                      whiteSpace: 'nowrap'
                                    }}>
                                      ✓ Prescribed
                                    </span>
                                  </td>
                                  <td style={{ padding: '7px 10px', textAlign: 'right', fontWeight: 800, color: '#0F172A' }}>
                                    ₹{rx.price || '120'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* 2. Procedure Supplies & Consumables Table */}
                  <div style={{
                    background: '#FFFFFF',
                    border: '1px solid #CBD5E1',
                    borderRadius: 8,
                    overflow: 'hidden',
                    marginBottom: 14,
                    boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
                  }}>
                    <div style={{
                      background: '#F1F5F9',
                      padding: '7px 12px',
                      fontSize: 11,
                      fontWeight: 800,
                      color: '#475569',
                      borderBottom: '1px solid #CBD5E1',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Layers size={14} color="#0369A1" />
                        <span style={{ letterSpacing: '0.02em' }}>
                          PROCEDURE SUPPLIES ({printableProcedurePrescriptions.length})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('procedures')}
                        style={{ background: 'transparent', border: 'none', color: '#0369A1', fontSize: 11, fontWeight: 800, cursor: 'pointer', padding: 0 }}
                      >
                        ✎ Edit Supplies (Tab 4) →
                      </button>
                    </div>

                    {(!printableProcedurePrescriptions || printableProcedurePrescriptions.length === 0) ? (
                      <div style={{ padding: '12px 14px', fontSize: 12, color: '#64748B', fontStyle: 'italic' }}>
                        No procedure consumables set to print on final prescription slip.
                      </div>
                    ) : (
                      <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', fontSize: 11.5, borderCollapse: 'collapse', textAlign: 'left' }}>
                          <thead>
                            <tr style={{ background: '#F8FAFC', color: '#64748B', borderBottom: '1px solid #E2E8F0' }}>
                              <th style={{ padding: '7px 10px', fontWeight: 800, width: 80 }}>SUPPLY #</th>
                              <th style={{ padding: '7px 10px', fontWeight: 800 }}>SUPPLY ITEM NAME</th>
                              <th style={{ padding: '7px 10px', fontWeight: 800 }}>ITEM CODE / ID</th>
                              <th style={{ padding: '7px 10px', fontWeight: 800 }}>CATEGORY</th>
                              <th style={{ padding: '7px 10px', fontWeight: 800, textAlign: 'center' }}>ALLOCATED QTY</th>
                              <th style={{ padding: '7px 10px', fontWeight: 800 }}>CLINICAL NOTES / PURPOSE</th>
                              <th style={{ padding: '7px 10px', fontWeight: 800, textAlign: 'center' }}>PRINT STATUS</th>
                              <th style={{ padding: '7px 10px', fontWeight: 800, textAlign: 'right' }}>DISPENSARY CHARGE</th>
                            </tr>
                          </thead>
                          <tbody>
                            {printableProcedurePrescriptions.map((sup, idx) => {
                              const isFirst = idx === 0;
                              return (
                                <tr
                                  key={sup.id || idx}
                                  style={{
                                    borderBottom: '1px solid #E2E8F0',
                                    background: isFirst ? '#F0FDF4' : '#FFFFFF'
                                  }}
                                >
                                  <td style={{ padding: '7px 10px', fontWeight: 800, color: '#0F172A' }}>
                                    {idx + 1}/{printableProcedurePrescriptions.length}
                                  </td>
                                  <td style={{ padding: '7px 10px', fontWeight: 800, color: '#0F172A' }}>
                                    {sup.itemName}
                                  </td>
                                  <td style={{ padding: '7px 10px', fontFamily: 'monospace', fontWeight: 800, color: '#0369A1' }}>
                                    {sup.idCode || `SUP-${idx + 101}`}
                                  </td>
                                  <td style={{ padding: '7px 10px', color: '#475569' }}>
                                    {sup.category || 'Clinical Consumable'}
                                  </td>
                                  <td style={{ padding: '7px 10px', textAlign: 'center', fontWeight: 800, color: '#0F172A' }}>
                                    {sup.quantity} {sup.unit || 'Nos'}
                                  </td>
                                  <td style={{ padding: '7px 10px', color: '#475569', fontSize: 11 }}>
                                    {sup.instructions || 'Allocated for clinical procedure'}
                                  </td>
                                  <td style={{ padding: '7px 10px', textAlign: 'center' }}>
                                    <span style={{
                                      fontSize: 10.5,
                                      fontWeight: 800,
                                      padding: '2.5px 8px',
                                      borderRadius: 12,
                                      background: '#DBEAFE',
                                      color: '#1E40AF',
                                      display: 'inline-block',
                                      whiteSpace: 'nowrap'
                                    }}>
                                      ✓ Allocated
                                    </span>
                                  </td>
                                  <td style={{ padding: '7px 10px', textAlign: 'right', fontWeight: 800, color: '#059669' }}>
                                    Included
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* 3. Ordered Lab Tests & Diagnostics Table */}
                  <div style={{
                    background: '#FFFFFF',
                    border: '1px solid #CBD5E1',
                    borderRadius: 8,
                    overflow: 'hidden',
                    marginBottom: uniqueProcedures.length > 0 ? 12 : 0,
                    boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
                  }}>
                    <div style={{
                      background: '#F1F5F9',
                      padding: '7px 12px',
                      fontSize: 11,
                      fontWeight: 800,
                      color: '#475569',
                      borderBottom: '1px solid #CBD5E1',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <FileText size={14} color="#7C3AED" />
                        <span style={{ letterSpacing: '0.02em' }}>
                          LAB INVESTIGATIONS ({uniqueInvestigations.length})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('investigations')}
                        style={{ background: 'transparent', border: 'none', color: '#7C3AED', fontSize: 11, fontWeight: 800, cursor: 'pointer', padding: 0 }}
                      >
                        ✎ Edit Labs (Tab 5) →
                      </button>
                    </div>

                    {(!uniqueInvestigations || uniqueInvestigations.length === 0) ? (
                      <div style={{ padding: '12px 14px', fontSize: 12, color: '#64748B', fontStyle: 'italic' }}>
                        No diagnostic investigations ordered.
                      </div>
                    ) : (
                      <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', fontSize: 11.5, borderCollapse: 'collapse', textAlign: 'left' }}>
                          <thead>
                            <tr style={{ background: '#F8FAFC', color: '#64748B', borderBottom: '1px solid #E2E8F0' }}>
                              <th style={{ padding: '7px 10px', fontWeight: 800, width: 80 }}>TEST #</th>
                              <th style={{ padding: '7px 10px', fontWeight: 800 }}>LAB TEST NAME</th>
                              <th style={{ padding: '7px 10px', fontWeight: 800 }}>SPECIMEN / TUBE</th>
                              <th style={{ padding: '7px 10px', fontWeight: 800 }}>CATEGORY</th>
                              <th style={{ padding: '7px 10px', fontWeight: 800 }}>CLINICAL INDICATION / NOTES</th>
                              <th style={{ padding: '7px 10px', fontWeight: 800, textAlign: 'center' }}>STATUS</th>
                              <th style={{ padding: '7px 10px', fontWeight: 800, textAlign: 'right' }}>TEST FEE</th>
                            </tr>
                          </thead>
                          <tbody>
                            {uniqueInvestigations.map((inv, idx) => {
                              const isDone = inv.status === 'COMPLETED';
                              return (
                                <tr
                                  key={inv.testId || (inv as any).id || idx}
                                  style={{
                                    borderBottom: '1px solid #E2E8F0',
                                    background: isDone ? '#F0FDF4' : idx === 0 ? '#FAF5FF' : '#FFFFFF'
                                  }}
                                >
                                  <td style={{ padding: '7px 10px', fontWeight: 800, color: '#0F172A' }}>
                                    {idx + 1}/{uniqueInvestigations.length}
                                  </td>
                                  <td style={{ padding: '7px 10px', fontWeight: 800, color: '#0F172A' }}>
                                    {inv.testName}
                                  </td>
                                  <td style={{ padding: '7px 10px', color: '#7C3AED', fontWeight: 700 }}>
                                    {inv.specimenTube || 'EDTA (Purple Tube)'}
                                  </td>
                                  <td style={{ padding: '7px 10px', color: '#475569' }}>
                                    {inv.category || 'Hematology'}
                                  </td>
                                  <td style={{ padding: '7px 10px', color: '#475569', fontSize: 11 }}>
                                    {inv.notes || 'Routine hematological workup, check ESR and platelet count'}
                                  </td>
                                  <td style={{ padding: '7px 10px', textAlign: 'center' }}>
                                    <span style={{
                                      fontSize: 10.5,
                                      fontWeight: 800,
                                      padding: '2.5px 8px',
                                      borderRadius: 12,
                                      background: isDone ? '#DCFCE7' : '#EDE9FE',
                                      color: isDone ? '#166534' : '#6D28D9',
                                      display: 'inline-block',
                                      whiteSpace: 'nowrap'
                                    }}>
                                      {isDone ? '✓ Completed' : '⚡ Ordered'}
                                    </span>
                                  </td>
                                  <td style={{ padding: '7px 10px', textAlign: 'right', fontWeight: 800, color: '#0F172A' }}>
                                    ₹{inv.price || 350}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* 4. Procedure Protocol Teaser Link */}
                  {uniqueProcedures.length > 0 && (
                    <div style={{
                      background: '#F0F9FF',
                      border: '1px solid #BAE6FD',
                      borderRadius: 8,
                      padding: '9px 14px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Scissors size={15} color="#0284C7" />
                        <div>
                          <div style={{ fontWeight: 800, color: '#0369A1', fontSize: 12 }}>
                            {uniqueProcedures[0].procedureName}
                            <span style={{ fontWeight: 600, color: '#64748B', marginLeft: 6, fontSize: 11 }}>
                              ({uniqueProcedures.length} Sessions • {uniqueProcedures[0].bodyPart || 'FACE'} • {uniqueProcedures[0].therapist || 'Dr Valaki'})
                            </span>
                          </div>
                          {nextSessionItem && (
                            <div style={{ fontSize: 11, color: '#059669', fontWeight: 700, marginTop: 2 }}>
                              ⚡ Next Session: {nextSessionItem.sessionsCount || `Session ${nextSessionItem.sessionNumber}`} on {nextSessionItem.scheduledDate} ({nextSessionItem.status})
                            </div>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('procedures')}
                        className="btn btn-sm btn-outline"
                        style={{ borderColor: '#0284C7', color: '#0284C7', fontSize: 11, fontWeight: 800, padding: '3px 10px' }}
                      >
                        Tab 4 Protocol Details →
                      </button>
                    </div>
                  )}
                </div>

                {/* 3. Dedicated Clinical Procedure Treatment Protocol & Next Session Schedule */}
                {uniqueProcedures.length > 0 && (
                  <div style={{
                    background: '#FFFFFF',
                    border: '1.5px solid #0284C7',
                    borderRadius: 10,
                    padding: 16,
                    marginBottom: 20,
                    boxShadow: '0 2px 10px rgba(2, 132, 199, 0.08)'
                  }}>
                    {/* Header Ribbon */}
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                      marginBottom: 14,
                      borderBottom: '1.5px solid #E0F2FE',
                      paddingBottom: 10
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{
                          background: 'linear-gradient(135deg, #0284C7 0%, #0369A1 100%)',
                          color: '#FFFFFF',
                          padding: '5px 8px',
                          borderRadius: 6,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}>
                          <Scissors size={15} />
                        </div>
                        <div style={{ fontWeight: 900, fontSize: 13.5, color: '#0369A1' }}>
                          Procedure Protocol &amp; Schedule
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{
                          background: '#E0F2FE',
                          color: '#0369A1',
                          fontWeight: 800,
                          fontSize: 11,
                          padding: '3px 10px',
                          borderRadius: 20
                        }}>
                          {uniqueProcedures.length} Sessions Total
                        </span>
                        <span style={{
                          background: '#ECFDF5',
                          color: '#065F46',
                          fontWeight: 800,
                          fontSize: 11,
                          padding: '3px 10px',
                          borderRadius: 20
                        }}>
                          {completedProceduresCount} Executed
                        </span>
                        {nextSessionItem && (
                          <span style={{
                            background: '#FEF3C7',
                            color: '#92400E',
                            fontWeight: 900,
                            fontSize: 11,
                            padding: '3px 10px',
                            borderRadius: 20,
                            border: '1px solid #FDE68A'
                          }}>
                            ⚡ Next: {nextSessionItem.scheduledDate}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveTab('procedures')}
                          className="btn btn-sm btn-outline"
                          style={{
                            borderColor: '#0284C7',
                            color: '#0284C7',
                            fontSize: 11,
                            fontWeight: 800,
                            padding: '4px 10px'
                          }}
                        >
                          ✎ Edit Protocol (Tab 4)
                        </button>
                      </div>
                    </div>

                    {/* Next Session Spotlight & Protocol Cards Grid */}
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: nextSessionItem ? 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))' : '1fr',
                      gap: 12,
                      marginBottom: 14
                    }}>
                      {/* Left Card: Protocol Overview */}
                      <div style={{
                        background: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                        borderRadius: 8,
                        padding: 12,
                        fontSize: 12
                      }}>
                        <div style={{ fontWeight: 800, color: '#0369A1', marginBottom: 8, fontSize: 12 }}>
                          📋 Protocol Configuration
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', rowGap: 5, columnGap: 12 }}>
                          <span style={{ color: '#64748B' }}>Procedure:</span>
                          <strong>{uniqueProcedures[0]?.procedureName}</strong>

                          <span style={{ color: '#64748B' }}>Target Area:</span>
                          <strong>{uniqueProcedures[0]?.bodyPart || 'FACE'}</strong>

                          <span style={{ color: '#64748B' }}>Therapist:</span>
                          <span>{uniqueProcedures[0]?.therapist || 'Dr Valaki'}</span>

                          <span style={{ color: '#64748B' }}>Protocol Total:</span>
                          <span style={{ fontWeight: 800, color: '#059669' }}>
                            ₹{fullPackageProceduresTotal} ({uniqueProcedures.length} Sessions @ ₹{Math.round(fullPackageProceduresTotal / (uniqueProcedures.length || 1))}/sess)
                          </span>

                          <span style={{ color: '#64748B' }}>Payment Mode:</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span style={{
                              fontWeight: 800,
                              color: isSessionWise ? '#0369A1' : '#059669',
                              fontSize: 11.5,
                              background: isSessionWise ? '#E0F2FE' : '#DCFCE7',
                              padding: '2px 8px',
                              borderRadius: 4
                            }}>
                              {isSessionWise
                                ? `⚡ Session-Wise: ₹${sessionWiseProceduresTotal} today (Session 1)`
                                : `📦 Full Package: ₹${fullPackageProceduresTotal} upfront`}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateBilling({ procedureBillingMode: isSessionWise ? 'full_package' : 'session_wise' })}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: '#0284C7',
                                fontSize: 11,
                                fontWeight: 700,
                                cursor: 'pointer',
                                padding: 0,
                                textDecoration: 'underline'
                              }}
                            >
                              Switch to {isSessionWise ? 'Full Package (₹9000)' : 'Session-Wise (₹3000)'}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Right Card: Next Session Spotlight Banner */}
                      {nextSessionItem && (
                        <div style={{
                          background: 'linear-gradient(135deg, #F0FDF4 0%, #ECFDF5 50%, #EFF6FF 100%)',
                          border: '1.5px solid #10B981',
                          borderRadius: 8,
                          padding: 12,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          boxShadow: '0 2px 8px rgba(16, 185, 129, 0.1)'
                        }}>
                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                              <span style={{
                                background: '#10B981',
                                color: '#FFFFFF',
                                fontWeight: 900,
                                fontSize: 10.5,
                                padding: '2px 8px',
                                borderRadius: 12,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                letterSpacing: '0.04em'
                              }}>
                                ⚡ NEXT SESSION SCHEDULED
                              </span>
                              <span style={{ fontSize: 11, fontWeight: 700, color: '#047857' }}>
                                Status: {nextSessionItem.status || 'Scheduled'}
                              </span>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                              <span style={{ fontSize: 18, fontWeight: 900, color: '#065F46' }}>
                                {nextSessionItem.sessionsCount || `Session ${nextSessionItem.sessionNumber}/${uniqueProcedures.length}`}
                              </span>
                              <span style={{ fontSize: 14, color: '#64748B' }}>•</span>
                              <span style={{ fontSize: 16, fontWeight: 900, color: '#0284C7', fontFamily: 'monospace' }}>
                                {nextSessionItem.scheduledDate}
                              </span>
                            </div>

                            <div style={{ fontSize: 11.5, color: '#334155', marginTop: 4 }}>
                              <strong>Target:</strong> {nextSessionItem.bodyPart || 'FACE'} • <strong>Therapist:</strong> {nextSessionItem.therapist || 'Dr Valaki'}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* All Sessions Schedule Timeline Breakdown */}
                    <div style={{
                      background: '#F8FAFC',
                      border: '1px solid #CBD5E1',
                      borderRadius: 8,
                      overflow: 'hidden'
                    }}>
                      <div style={{
                        background: '#F1F5F9',
                        padding: '6px 12px',
                        fontSize: 11,
                        fontWeight: 800,
                        color: '#475569',
                        borderBottom: '1px solid #CBD5E1',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}>
                        <span>Session Schedule ({uniqueProcedures.length} Sessions)</span>
                      </div>

                      <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', fontSize: 11.5, borderCollapse: 'collapse', textAlign: 'left' }}>
                          <thead>
                            <tr style={{ background: '#F8FAFC', color: '#64748B', borderBottom: '1px solid #E2E8F0' }}>
                              <th style={{ padding: '6px 10px', fontWeight: 800 }}>Session #</th>
                              <th style={{ padding: '6px 10px', fontWeight: 800 }}>Scheduled Date</th>
                              <th style={{ padding: '6px 10px', fontWeight: 800 }}>Executed Date</th>
                              <th style={{ padding: '6px 10px', fontWeight: 800 }}>Status</th>
                              <th style={{ padding: '6px 10px', fontWeight: 800 }}>Therapist</th>
                              <th style={{ padding: '6px 10px', fontWeight: 800 }}>Clinical Parameters / Remarks</th>
                              <th style={{ padding: '6px 10px', fontWeight: 800, textAlign: 'right' }}>Session Fee</th>
                            </tr>
                          </thead>
                          <tbody>
                            {uniqueProcedures.map((proc, idx) => {
                              const isNext = nextSessionItem?.id === proc.id;
                              const isDone = proc.status === 'Done';
                              return (
                                <tr
                                  key={proc.id || idx}
                                  style={{
                                    borderBottom: '1px solid #E2E8F0',
                                    background: isNext
                                      ? '#EFF6FF'
                                      : isDone
                                      ? '#F0FDF4'
                                      : '#FFFFFF'
                                  }}
                                >
                                  <td style={{ padding: '7px 10px', fontWeight: 800, color: '#0F172A' }}>
                                    {proc.sessionsCount || `${idx + 1}/${uniqueProcedures.length}`}
                                    {isNext && (
                                      <span style={{
                                        marginLeft: 6,
                                        fontSize: 9.5,
                                        fontWeight: 900,
                                        background: '#0284C7',
                                        color: '#FFFFFF',
                                        padding: '1px 6px',
                                        borderRadius: 4
                                      }}>
                                        NEXT
                                      </span>
                                    )}
                                  </td>
                                  <td style={{ padding: '7px 10px', fontFamily: 'monospace', fontWeight: 700 }}>
                                    {isNext ? (
                                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                        <input
                                          type="text"
                                          value={proc.scheduledDate}
                                          onChange={(e) => {
                                            updateProcedure(proc.id, { scheduledDate: e.target.value });
                                          }}
                                          style={{
                                            width: 105,
                                            padding: '3px 7px',
                                            fontSize: 12,
                                            fontWeight: 900,
                                            fontFamily: 'monospace',
                                            border: '1.5px solid #0284C7',
                                            borderRadius: 5,
                                            background: '#FFFFFF',
                                            color: '#0284C7',
                                            boxShadow: '0 1px 3px rgba(2, 132, 199, 0.15)'
                                          }}
                                          title="Scheduled Date (Click to edit or adjust)"
                                        />
                                        <span style={{
                                          fontSize: 10,
                                          fontWeight: 800,
                                          background: '#DCFCE7',
                                          color: '#166534',
                                          padding: '2px 6px',
                                          borderRadius: 4,
                                          whiteSpace: 'nowrap'
                                        }}>
                                          ⚡ Next
                                        </span>
                                      </div>
                                    ) : (
                                      <span style={{ color: isDone ? '#0F172A' : '#475569' }}>
                                        {proc.scheduledDate}
                                      </span>
                                    )}
                                  </td>
                                  <td style={{ padding: '7px 10px', fontFamily: 'monospace', color: proc.performanceDate ? '#059669' : '#94A3B8' }}>
                                    {proc.performanceDate || (isDone ? proc.scheduledDate : '—')}
                                  </td>
                                  <td style={{ padding: '7px 10px' }}>
                                    <span style={{
                                      fontSize: 10.5,
                                      fontWeight: 800,
                                      padding: '2px 8px',
                                      borderRadius: 12,
                                      background: isDone ? '#DCFCE7' : isNext ? '#DBEAFE' : proc.status === 'Delayed' ? '#FEF3C7' : '#F1F5F9',
                                      color: isDone ? '#166534' : isNext ? '#1E40AF' : proc.status === 'Delayed' ? '#92400E' : '#475569'
                                    }}>
                                      {isDone ? '✓ Completed' : isNext ? '⚡ Scheduled (Next)' : proc.status || 'Scheduled'}
                                    </span>
                                  </td>
                                  <td style={{ padding: '7px 10px', color: '#334155' }}>
                                    {proc.therapist || 'Dr Valaki'}
                                  </td>
                                  <td style={{ padding: '7px 10px', color: '#475569', fontSize: 11 }}>
                                    {proc.remark || (isDone
                                      ? `Skin: ${proc.skinType || 2} • Power: ${proc.power || 10}J • Wave: ${proc.waveLength || '100 hz'} • Shots: ${proc.shotsFired || 100}`
                                      : `Interval: ${proc.intervalDays || 20}d • ${proc.bodyPart || 'FACE'}`)}
                                  </td>
                                  <td style={{ padding: '7px 10px', fontWeight: 800, textAlign: 'right', color: '#0F172A' }}>
                                    ₹{proc.rate || proc.price || Math.round(proceduresTotal / (uniqueProcedures.length || 1))}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* Billing Summary & FOC controls */}
                <div style={{
                  padding: 16, background: '#FFFFFF', borderRadius: 8,
                  border: '2px solid #036d92', marginBottom: 24
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                    <span style={{ fontWeight: 800, fontSize: 14, color: '#036d92' }}>
                      Encounter Financial Settlement Summary
                    </span>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, cursor: 'pointer', background: activeSession?.billing.isFoc ? '#ECFDF5' : '#F8FAFC', padding: '4px 10px', borderRadius: 6, border: activeSession?.billing.isFoc ? '1px solid #10B981' : '1px solid #CBD5E1' }}>
                      <input
                        type="checkbox"
                        checked={activeSession?.billing.isFoc || false}
                        onChange={e => updateBilling({ isFoc: e.target.checked })}
                        style={{ accentColor: '#036d92', width: 15, height: 15 }}
                      />
                      <span style={{ color: activeSession?.billing.isFoc ? '#065F46' : '#1E293B' }}>
                        Mark Consultation Free of Charge (FOC)
                      </span>
                    </label>
                  </div>

                  {activeSession?.billing.isFoc && (
                    <div style={{ background: '#ECFDF5', border: '1px solid #A7F3D0', padding: '6px 12px', borderRadius: 6, fontSize: 11.5, color: '#065F46', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <CheckCircle2 size={13} color="#059669" />
                      <span><strong>FOC Applied:</strong> Doctor consultation fee waived (₹0). Procedure and laboratory investigation fees remain active and payable.</span>
                    </div>
                  )}

                  {/* Procedure Fee Collection Mode Switcher */}
                  {uniqueProcedures.length > 0 && (
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      background: isSessionWise ? '#F0F9FF' : '#F0FDF4',
                      border: isSessionWise ? '1.5px solid #BAE6FD' : '1.5px solid #BBF7D0',
                      borderRadius: 8,
                      padding: '8px 12px',
                      marginBottom: 12,
                      flexWrap: 'wrap',
                      gap: 8
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 12, fontWeight: 800, color: isSessionWise ? '#0369A1' : '#15803D' }}>
                          ⚡ Procedure Fee Collection Mode:
                        </span>
                        <span style={{ fontSize: 11, color: '#475569' }}>
                          {isSessionWise
                            ? `Billing only Session 1 done today (₹${sessionWiseProceduresTotal}). Remaining balance due in future visits.`
                            : `Billing full ${uniqueProcedures.length}-session protocol package upfront today (₹${fullPackageProceduresTotal}).`}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => updateBilling({ procedureBillingMode: 'session_wise' })}
                          style={{
                            border: isSessionWise ? '1.5px solid #0284C7' : '1px solid #CBD5E1',
                            padding: '4px 12px',
                            borderRadius: 6,
                            fontSize: 11,
                            fontWeight: 800,
                            cursor: 'pointer',
                            background: isSessionWise ? '#0284C7' : '#FFFFFF',
                            color: isSessionWise ? '#FFFFFF' : '#0369A1',
                            boxShadow: isSessionWise ? '0 1px 4px rgba(2, 132, 199, 0.35)' : 'none'
                          }}
                        >
                          ⚡ Session-Wise (Today: ₹{sessionWiseProceduresTotal})
                        </button>
                        <button
                          type="button"
                          onClick={() => updateBilling({ procedureBillingMode: 'full_package' })}
                          style={{
                            border: !isSessionWise ? '1.5px solid #059669' : '1px solid #CBD5E1',
                            padding: '4px 12px',
                            borderRadius: 6,
                            fontSize: 11,
                            fontWeight: 800,
                            cursor: 'pointer',
                            background: !isSessionWise ? '#059669' : '#FFFFFF',
                            color: !isSessionWise ? '#FFFFFF' : '#047857',
                            boxShadow: !isSessionWise ? '0 1px 4px rgba(5, 150, 105, 0.35)' : 'none'
                          }}
                        >
                          📦 Full Package (All {uniqueProcedures.length}: ₹{fullPackageProceduresTotal})
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Itemized Line Items */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: '#475569', marginBottom: 6 }}>
                    <span>Doctor Consultation Fee:</span>
                    <span style={{ fontWeight: 700 }}>
                      {activeSession?.billing.isFoc ? (
                        <>
                          <span style={{ textDecoration: 'line-through', color: '#94A3B8', marginRight: 6 }}>₹{activeSession?.billing.consultationFee || 500}</span>
                          <span style={{ color: '#059669', fontWeight: 800 }}>₹0 (FOC Waived)</span>
                        </>
                      ) : (
                        `₹${activeSession?.billing.consultationFee || 500}`
                      )}
                    </span>
                  </div>

                  {(activeSession?.procedures && activeSession.procedures.length > 0) && (
                    <div style={{
                      marginBottom: 8,
                      padding: '6px 10px',
                      borderRadius: 6,
                      background: isSessionWise ? '#F0F9FF' : '#F8FAFC',
                      border: isSessionWise ? '1px solid #BAE6FD' : '1px solid #E2E8F0'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: '#1E293B', alignItems: 'center' }}>
                        <div>
                          <span style={{ fontWeight: 800 }}>
                            Clinical Procedures ({isSessionWise ? `Session 1 Done of ${uniqueProcedures.length}` : `All ${uniqueProcedures.length} Sessions Upfront`}):
                          </span>
                          <span style={{
                            marginLeft: 8,
                            fontSize: 10.5,
                            fontWeight: 800,
                            padding: '2px 7px',
                            borderRadius: 12,
                            background: isSessionWise ? '#E0F2FE' : '#DCFCE7',
                            color: isSessionWise ? '#0369A1' : '#166534'
                          }}>
                            {isSessionWise ? '⚡ Session-Wise' : '📦 Full Package'}
                          </span>
                        </div>
                        <strong style={{ fontSize: 13, color: '#0F172A' }}>₹{proceduresTotal}</strong>
                      </div>
                      <div style={{ fontSize: 11, color: isSessionWise ? '#0369A1' : '#059669', marginTop: 3 }}>
                        {isSessionWise
                          ? `✓ Collected for Session 1 executed today • Remaining ${uniqueProcedures.length - 1} sessions (₹${proceduresFutureBalance}) will be collected at future visits`
                          : `✓ Full protocol package prepaid upfront • All ${uniqueProcedures.length} sessions fully covered`}
                      </div>
                    </div>
                  )}

                  {(activeSession?.investigations && activeSession.investigations.length > 0) && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: '#475569', marginBottom: 6 }}>
                      <span>Lab Investigations ({activeSession.investigations.length}):</span>
                      <strong>₹{investigationsTotal}</strong>
                    </div>
                  )}

                  {pharmacyTotal > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: '#475569', marginBottom: 6 }}>
                      <span>Prescribed Pharmacy:</span>
                      <strong>₹{pharmacyTotal}</strong>
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, borderTop: '1px dashed #CBD5E1', borderBottom: '1px solid #E2E8F0', padding: '8px 0', marginBottom: 8, marginTop: 4 }}>
                    <span style={{ fontWeight: 700 }}>Gross Clinical Subtotal:</span>
                    <strong>₹{grossSubtotal}</strong>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, borderBottom: '1px solid #E2E8F0', paddingBottom: 8, marginBottom: 8 }}>
                    <span>Doctor Authorized Discount:</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        style={{ width: 60, padding: '4px 6px', fontSize: 12, textAlign: 'right' }}
                        className="form-input"
                        value={activeSession?.billing.discountPercent || 0}
                        onChange={e => updateBilling({ discountPercent: parseInt(e.target.value) || 0 })}
                      />
                      <span>% (₹{discountAmount})</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 18, fontWeight: 900, color: '#036d92' }}>
                    <span>Net Bill Receivable at Reception:</span>
                    <span>₹{netEstimatedBill}</span>
                  </div>
                </div>

                {/* Final Action Button */}
                <div style={{ display: 'flex', justifyContent: 'center', gap: 14 }}>
                  <button
                    onClick={handleFinalizeSession}
                    className="btn btn-success btn-lg"
                    style={{ padding: '12px 36px', fontSize: 15 }}
                  >
                    <CheckCircle2 size={18} /> Finalize Consultation & Generate Prescription Print Preview
                  </button>
                </div>
              </div>
            </div>
  );
}
