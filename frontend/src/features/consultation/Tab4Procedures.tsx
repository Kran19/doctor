'use client';
import React from 'react';
import { ArrowLeft, ArrowRight, Copy, FileText, Layers, Printer, Save } from 'lucide-react';
import ProcedureConsentForm, { type ConsentPatientInfo } from '@/components/ProcedureConsentForm';
import TreatmentProtocolManager from '@/components/TreatmentProtocolManager';
import type { Patient, ProcedureExecutionItem } from '@/store';

export interface Tab4ProceduresProps {
  addNotification: any;
  caseId: string;
  consentPatientData: ConsentPatientInfo;
  getSession: any;
  handleConsentUpdateProcedure: any;
  handleSaveClinicalData: () => void;
  loadSession: any;
  patient: Patient;
  procedureSubTab: any;
  setActiveTab: any;
  setProcedureSubTab: any;
  setShowAllPrintModal: (open: boolean) => void;
  uniqueProcedures: ProcedureExecutionItem[];
}

export default function Tab4Procedures({
  addNotification,
  caseId,
  consentPatientData,
  getSession,
  handleConsentUpdateProcedure,
  handleSaveClinicalData,
  loadSession,
  patient,
  procedureSubTab,
  setActiveTab,
  setProcedureSubTab,
  setShowAllPrintModal,
  uniqueProcedures,
}: Tab4ProceduresProps) {
  return (
            <div className="card" style={{ borderRadius: '0 0 12px 12px', borderTop: 'none', background: '#F8FAFC', width: '100%', maxWidth: '100%', minWidth: 0, boxSizing: 'border-box' }}>
              <div className="card-body" style={{ padding: '20px 22px', width: '100%', maxWidth: '100%', minWidth: 0, boxSizing: 'border-box' }}>
                {/* SUB-TABS NAVIGATION */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  marginBottom: 20,
                  paddingBottom: 14,
                  borderBottom: '1px solid #E2E8F0',
                  flexWrap: 'wrap'
                }}>
                  <div className="procedure-subtabs-segmented">
                    {/* Sub-Tab 1: Treatment Protocol & Session Execution */}
                    <button
                      type="button"
                      id="subtab-proc-protocol"
                      onClick={() => setProcedureSubTab('protocol')}
                      className={`procedure-subtab-btn ${procedureSubTab === 'protocol' ? 'active' : ''}`}
                    >
                      <div className="subtab-btn-content">
                        <Layers size={16} style={{ flexShrink: 0 }} />
                        <span className="subtab-btn-title">Treatment Protocol &amp; Sessions</span>
                      </div>
                    </button>

                    {/* Sub-Tab 2: Consent Form */}
                    <button
                      type="button"
                      id="subtab-proc-consent"
                      onClick={() => setProcedureSubTab('consent')}
                      className={`procedure-subtab-btn ${procedureSubTab === 'consent' ? 'active' : ''}`}
                    >
                      <div className="subtab-btn-content">
                        <FileText size={16} style={{ flexShrink: 0 }} />
                        <span className="subtab-btn-title">Consent Form (સંમતિ પત્રક)</span>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Sub-Tab 1 Content: Level 1 & 2 Treatment Protocol & Session Execution */}
                {procedureSubTab === 'protocol' && (
                  <TreatmentProtocolManager
                    caseId={caseId}
                    patientId={patient.id}
                    mode="doctor"
                    patientName={`${patient.firstName} ${patient.lastName}`}
                    onChanged={() => {
                      const s = getSession(caseId);
                      if (s) loadSession(caseId);
                    }}
                  />
                )}

                {/* Sub-Tab 2 Content: Procedural Informed Consent Module */}
                {procedureSubTab === 'consent' && (
                  <ProcedureConsentForm
                    patient={consentPatientData}
                    defaultCollapsed={true}
                    onUpdateProcedure={handleConsentUpdateProcedure}
                    onPrintRequested={() => setShowAllPrintModal(true)}
                  />
                )}

                {/* 4. FOOTER ACTION & NAVIGATION BAR */}
                <div style={{
                  padding: '12px 18px',
                  background: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                  borderRadius: 10,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12
                }}>
                  {/* Left: Summary Count */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, fontWeight: 600, color: '#475569' }}>
                    <span>{uniqueProcedures.length} Sessions</span>
                    <span>• {uniqueProcedures.filter(p => p.status === 'Done').length} Done</span>
                  </div>

                  {/* Right: Navigation Actions with Direct Print & Show All Print Options */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('drugs');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="btn btn-outline"
                      style={{
                        background: '#FFFFFF',
                        borderColor: '#CBD5E1',
                        color: '#475569',
                        fontSize: 12,
                        fontWeight: 700,
                        height: 36,
                        padding: '0 12px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5
                      }}
                    >
                      <ArrowLeft size={14} /> Back (Tab 3: Prescriptions)
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleSaveClinicalData();
                        setActiveTab('images');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                        addNotification({
                          type: 'success',
                          message: '✓ Saved & Advanced to Tab 5: Clinical Photography, Lesion Annotation & Comparison!'
                        });
                      }}
                      className="btn btn-primary"
                      style={{
                        background: '#036d92',
                        borderColor: '#036d92',
                        fontWeight: 800,
                        fontSize: 12.5,
                        height: 36,
                        padding: '0 16px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        boxShadow: '0 2px 6px rgba(3, 109, 146, 0.25)'
                      }}
                    >
                      <span>Save &amp; Next (Tab 5: Clinical Photography)</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
  );
}
