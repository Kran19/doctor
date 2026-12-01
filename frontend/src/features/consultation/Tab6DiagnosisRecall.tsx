'use client';
import React from 'react';
import { Activity, AlertTriangle, ArrowRight, Calendar, Check, CheckCircle2, Eye, EyeOff, FileText, Heart, MessageSquare, PhoneCall, Plus, Save, Scissors, Search, Send, Settings2, Share2, Stethoscope, User } from 'lucide-react';
import Link from 'next/link';
import { formatToDDMMYYYY, type MasterDiagnosisItem } from '@/features/consultation/consultationConstants';
import type { ConsultationSession, Patient } from '@/store';

export interface Tab6DiagnosisRecallProps {
  activeSession: ConsultationSession | null;
  addNotification: any;
  applyMasterDiagnosisTemplate: (tmpl: MasterDiagnosisItem) => void;
  checkFollowUpHolidayOrSunday: any;
  customIntervalDays: number;
  diagnosisSearch: string;
  handleAddDifferential: any;
  handleAddInvestigation: any;
  handleAddInvestigationToOrder: any;
  handleAddProcedureToProtocol: any;
  handleRemoveDifferential: any;
  handleRemoveInvestigation: any;
  handleSaveDiagnosisToClinicalRecord: () => void;
  handleSelectFollowUpPreset: (days: number) => void;
  handleSendReviewLink: () => void;
  handleUpdatePatientCategory: (cat: string) => void;
  isCustomIntervalActive: boolean;
  newDiffText: string;
  newInvText: string;
  patient: Patient;
  setActiveTab: any;
  setCustomIntervalDays: any;
  setDiagnosisSearch: any;
  setEditingTemplate: any;
  setIsCustomIntervalActive: any;
  setNewDiffText: any;
  setNewInvText: any;
  setShowAdminTemplateModal: any;
  setShowDiagSearchMenu: any;
  showDiagSearchMenu: boolean;
  syncFollowUpToCallList: any;
  templatesCatalog: MasterDiagnosisItem[];
  toggleDiagnosisSectionVisibility: any;
  updateDiagnosis: any;
}

export default function Tab6DiagnosisRecall({
  activeSession,
  addNotification,
  applyMasterDiagnosisTemplate,
  checkFollowUpHolidayOrSunday,
  customIntervalDays,
  diagnosisSearch,
  handleAddDifferential,
  handleAddInvestigation,
  handleAddInvestigationToOrder,
  handleAddProcedureToProtocol,
  handleRemoveDifferential,
  handleRemoveInvestigation,
  handleSaveDiagnosisToClinicalRecord,
  handleSelectFollowUpPreset,
  handleSendReviewLink,
  handleUpdatePatientCategory,
  isCustomIntervalActive,
  newDiffText,
  newInvText,
  patient,
  setActiveTab,
  setCustomIntervalDays,
  setDiagnosisSearch,
  setEditingTemplate,
  setIsCustomIntervalActive,
  setNewDiffText,
  setNewInvText,
  setShowAdminTemplateModal,
  setShowDiagSearchMenu,
  showDiagSearchMenu,
  syncFollowUpToCallList,
  templatesCatalog,
  toggleDiagnosisSectionVisibility,
  updateDiagnosis,
}: Tab6DiagnosisRecallProps) {
  return (
            <div className="card" style={{ borderRadius: '0 0 14px 14px', borderTop: 'none', border: '1px solid #E2E8F0', background: '#F8FAFC', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)' }}>
              <div className="card-body" style={{ padding: '20px 24px' }}>

                {/* Top Control Bar: Patient Category (13) + Rx Font Size (14) + Review Link (12) */}
                <div style={{
                  display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
                  gap: 12, padding: '12px 16px', background: '#FFFFFF', borderRadius: 10,
                  border: '1px solid #E2E8F0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)', marginBottom: 20
                }}>
                  {/* Left: Patient Category (Item 13) */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <User size={16} color="#036d92" />
                      <span style={{ fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        Patient Category:
                      </span>
                    </div>
                    <select
                      value={activeSession?.diagnosis.patientCategory || (patient as any).category || 'General OPD'}
                      onChange={e => handleUpdatePatientCategory(e.target.value)}
                      className="form-select"
                      style={{
                        fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 6,
                        border: '1.5px solid #036d92', color: '#036d92', background: '#F0F9FF', cursor: 'pointer'
                      }}
                    >
                      <option value="General OPD">General OPD</option>
                      <option value="VIP">VIP Patient (Priority)</option>
                      <option value="Chronic Care">Chronic Care Management</option>
                      <option value="Corporate">Corporate / TPA Insurance</option>
                      <option value="Standard">Standard Private OPD</option>
                    </select>
                  </div>

                  {/* Center: Prescription Font Size */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 11, fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      Rx Font:
                    </span>
                    <div style={{ display: 'inline-flex', background: '#F1F5F9', padding: 3, borderRadius: 8, border: '1px solid #CBD5E1' }}>
                      {(['A-', 'A', 'A+'] as const).map(size => {
                        const isSel = (activeSession?.diagnosis.prescriptionFontSize || 'A') === size;
                        const label = size === 'A-' ? 'A−' : size;
                        return (
                          <button
                            key={size}
                            type="button"
                            onClick={() => {
                              updateDiagnosis({ prescriptionFontSize: size });
                            }}
                            className="btn btn-sm"
                            style={{
                              padding: '3px 10px',
                              minWidth: 36,
                              fontSize: 11,
                              fontWeight: 800,
                              borderRadius: 6,
                              background: isSel ? '#036d92' : 'transparent',
                              color: isSel ? '#FFFFFF' : '#475569',
                              border: 'none',
                              boxShadow: isSel ? '0 1px 3px rgba(3,109,146,0.3)' : 'none',
                              cursor: 'pointer',
                              transition: 'all 0.15s ease'
                            }}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right: Review Link */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 12, fontWeight: 700, color: '#1E293B' }}>
                      <input
                        type="checkbox"
                        checked={activeSession?.diagnosis.sendReviewLink ?? true}
                        onChange={e => updateDiagnosis({ sendReviewLink: e.target.checked })}
                        style={{ width: 16, height: 16, accentColor: '#036d92', cursor: 'pointer' }}
                      />
                      <span>Review Link</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleSendReviewLink}
                      disabled={activeSession?.diagnosis.reviewLinkSent}
                      className="btn btn-sm"
                      style={{
                        background: activeSession?.diagnosis.reviewLinkSent ? '#ECFDF5' : '#036d92',
                        color: activeSession?.diagnosis.reviewLinkSent ? '#065F46' : '#FFFFFF',
                        border: activeSession?.diagnosis.reviewLinkSent ? '1px solid #10B981' : '1px solid #036d92',
                        fontSize: 11,
                        fontWeight: 700,
                        padding: '4px 12px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        borderRadius: 6,
                        cursor: activeSession?.diagnosis.reviewLinkSent ? 'default' : 'pointer'
                      }}
                    >
                      {activeSession?.diagnosis.reviewLinkSent ? (
                        <>
                          <CheckCircle2 size={13} color="#059669" />
                          <span>Sent ✓</span>
                        </>
                      ) : (
                        <>
                          <Send size={12} />
                          <span>Send</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* SECTION 1: Core Diagnostic Formulation */}
                <div style={{
                  background: '#FFFFFF', borderRadius: 10, border: '1px solid #E2E8F0',
                  padding: 18, marginBottom: 18, boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
                }}>
                  {/* Section 1 Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, borderBottom: '1.5px solid #F1F5F9', paddingBottom: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 28, height: 28, borderRadius: 6, background: '#E0F2FE', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Stethoscope size={16} color="#036d92" />
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 800, color: '#0F172A' }}>
                        Diagnosis &amp; ICD-10
                      </div>
                    </div>

                    {/* Prescription Eye Icon Toggle for Diagnosis (Item 11) */}
                    <button
                      type="button"
                      onClick={() => toggleDiagnosisSectionVisibility('diagnosis')}
                      className="btn btn-sm"
                      style={{
                        padding: '4px 10px',
                        fontSize: 11,
                        fontWeight: 700,
                        borderRadius: 6,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        background: activeSession?.diagnosis?.visibility?.diagnosis !== false ? '#ECFDF5' : '#FEF3C7',
                        border: activeSession?.diagnosis?.visibility?.diagnosis !== false ? '1px solid #10B981' : '1px solid #F59E0B',
                        color: activeSession?.diagnosis?.visibility?.diagnosis !== false ? '#065F46' : '#92400E',
                        cursor: 'pointer'
                      }}
                      title="Click to toggle whether Diagnosis is visible on printed prescription"
                    >
                      {activeSession?.diagnosis?.visibility?.diagnosis !== false ? (
                        <>
                          <Eye size={13} color="#059669" />
                          <span>Diagnosis: SHOW on Rx</span>
                        </>
                      ) : (
                        <>
                          <EyeOff size={13} color="#D97706" />
                          <span>Diagnosis: HIDE on Rx</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Item 2: Primary Diagnosis Catalog Quick-Pills */}
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <label style={{ fontSize: 11.5, fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                        Primary Diagnosis Master Templates:
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTemplate(templatesCatalog[0]);
                          setShowAdminTemplateModal(true);
                        }}
                        className="btn btn-ghost btn-sm"
                        style={{ fontSize: 11, fontWeight: 700, color: '#036d92', padding: '2px 8px', display: 'flex', alignItems: 'center', gap: 5 }}
                        title="Manage Diagnosis Templates, default advice, and recall intervals"
                      >
                        <Settings2 size={13} />
                        <span>⚙️ Master Templates & Defaults</span>
                      </button>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {templatesCatalog.map(item => {
                        const isSelected = (activeSession?.diagnosis.primaryDiagnosis || '').toLowerCase() === item.primaryDiagnosis.toLowerCase();
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => applyMasterDiagnosisTemplate(item)}
                            className="btn btn-sm"
                            style={{
                              padding: '5px 12px',
                              borderRadius: 20,
                              fontSize: 12,
                              fontWeight: 700,
                              background: isSelected ? '#036d92' : '#F1F5F9',
                              color: isSelected ? '#FFFFFF' : '#334155',
                              border: isSelected ? '1.5px solid #036d92' : '1px solid #CBD5E1',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              boxShadow: isSelected ? '0 2px 4px rgba(3,109,146,0.25)' : 'none',
                              transition: 'all 0.15s ease'
                            }}
                          >
                            <span>{item.primaryDiagnosis}</span>
                            <span style={{
                              fontSize: 10,
                              opacity: 0.9,
                              background: isSelected ? 'rgba(255,255,255,0.25)' : '#E2E8F0',
                              padding: '1px 5px',
                              borderRadius: 4,
                              fontFamily: 'monospace'
                            }}>
                              {item.icd10Code}
                            </span>
                            {isSelected && <Check size={12} />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Item 1: ICD-10 Search / Free-Text & Status (Item 4) */}
                  <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 14, marginBottom: 16 }}>
                    {/* Item 1: Search ICD-10 code/name or enter free text */}
                    <div style={{ position: 'relative' }}>
                      <label style={{ fontSize: 11.5, fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.4px', display: 'block', marginBottom: 4 }}>
                        Diagnosis (ICD-10 Search / Free-Text) *
                      </label>
                      <div style={{ position: 'relative' }}>
                        <Search size={15} color="#64748B" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                        <input
                          type="text"
                          className="form-input"
                          placeholder="Search ICD-10 code (e.g. B35.4, L70.0) or type diagnosis..."
                          style={{ paddingLeft: 32, fontWeight: 700, color: '#036d92', fontSize: 13 }}
                          value={activeSession?.diagnosis.finalDiagnosis || ''}
                          onChange={e => {
                            const val = e.target.value;
                            updateDiagnosis({ finalDiagnosis: val });
                            setDiagnosisSearch(val);
                            setShowDiagSearchMenu(val.trim().length > 0);
                          }}
                          onFocus={() => {
                            if ((activeSession?.diagnosis.finalDiagnosis || '').trim().length > 0) {
                              setShowDiagSearchMenu(true);
                            }
                          }}
                        />
                        {activeSession?.diagnosis.icd10Code && (
                          <span style={{
                            position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                            background: '#E0F2FE', color: '#0369A1', fontSize: 10.5, fontWeight: 800,
                            padding: '2px 6px', borderRadius: 4, fontFamily: 'monospace'
                          }}>
                            ICD-10: {activeSession?.diagnosis.icd10Code}
                          </span>
                        )}
                      </div>

                      {/* Autocomplete Dropdown */}
                      {showDiagSearchMenu && (
                        <div style={{
                          position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 50,
                          background: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: 8,
                          boxShadow: '0 8px 20px rgba(0,0,0,0.12)', marginTop: 4, maxHeight: 220, overflowY: 'auto'
                        }}>
                          <div style={{ padding: '6px 10px', fontSize: 10, fontWeight: 800, color: '#64748B', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between' }}>
                            <span>MATCHING MASTER DIAGNOSIS CATALOG</span>
                            <button
                              type="button"
                              onClick={() => setShowDiagSearchMenu(false)}
                              style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#94A3B8' }}
                            >
                              ✕
                            </button>
                          </div>
                          {templatesCatalog
                            .filter(m =>
                              m.primaryDiagnosis.toLowerCase().includes((diagnosisSearch || activeSession?.diagnosis.finalDiagnosis || '').toLowerCase()) ||
                              m.diagnosisName.toLowerCase().includes((diagnosisSearch || activeSession?.diagnosis.finalDiagnosis || '').toLowerCase()) ||
                              m.icd10Code.toLowerCase().includes((diagnosisSearch || activeSession?.diagnosis.finalDiagnosis || '').toLowerCase())
                            )
                            .map(item => (
                              <div
                                key={item.id}
                                onClick={() => {
                                  applyMasterDiagnosisTemplate(item);
                                  setShowDiagSearchMenu(false);
                                }}
                                style={{
                                  padding: '8px 12px',
                                  borderBottom: '1px solid #F1F5F9',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  transition: 'background 0.15s ease'
                                }}
                                onMouseEnter={e => (e.currentTarget.style.background = '#F0F9FF')}
                                onMouseLeave={e => (e.currentTarget.style.background = '#FFFFFF')}
                              >
                                <div>
                                  <div style={{ fontWeight: 700, fontSize: 12.5, color: '#0F172A' }}>
                                    {item.diagnosisName}
                                  </div>
                                  <div style={{ fontSize: 11, color: '#64748B' }}>
                                    Category: <strong>{item.primaryDiagnosis}</strong> • F/U: {item.defaultFollowUpDays}d
                                  </div>
                                </div>
                                <span style={{
                                  background: '#E0F2FE', color: '#0369A1', fontSize: 11,
                                  fontWeight: 800, padding: '2px 7px', borderRadius: 4, fontFamily: 'monospace'
                                }}>
                                  {item.icd10Code}
                                </span>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>

                    {/* Item 4: Provisional / Confirmed Toggle */}
                    <div>
                      <label style={{ fontSize: 11.5, fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.4px', display: 'block', marginBottom: 4 }}>
                        Certainty Status *
                      </label>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => updateDiagnosis({ status: 'Provisional' })}
                          className="btn btn-sm"
                          style={{
                            padding: '7px 10px',
                            fontWeight: 800,
                            fontSize: 12,
                            borderRadius: 6,
                            background: activeSession?.diagnosis.status === 'Provisional' ? '#FEF3C7' : '#F8FAFC',
                            color: activeSession?.diagnosis.status === 'Provisional' ? '#92400E' : '#64748B',
                            border: activeSession?.diagnosis.status === 'Provisional' ? '1.5px solid #F59E0B' : '1px solid #CBD5E1',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 5
                          }}
                        >
                          <AlertTriangle size={13} color={activeSession?.diagnosis.status === 'Provisional' ? '#D97706' : '#94A3B8'} />
                          <span>Provisional</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => updateDiagnosis({ status: 'Confirmed' })}
                          className="btn btn-sm"
                          style={{
                            padding: '7px 10px',
                            fontWeight: 800,
                            fontSize: 12,
                            borderRadius: 6,
                            background: (activeSession?.diagnosis.status === 'Confirmed' || !activeSession?.diagnosis.status) ? '#ECFDF5' : '#F8FAFC',
                            color: (activeSession?.diagnosis.status === 'Confirmed' || !activeSession?.diagnosis.status) ? '#065F46' : '#64748B',
                            border: (activeSession?.diagnosis.status === 'Confirmed' || !activeSession?.diagnosis.status) ? '1.5px solid #10B981' : '1px solid #CBD5E1',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 5
                          }}
                        >
                          <CheckCircle2 size={13} color={(activeSession?.diagnosis.status === 'Confirmed' || !activeSession?.diagnosis.status) ? '#059669' : '#94A3B8'} />
                          <span>Confirmed</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Item 3: Differential Diagnosis Manager */}
                  <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <label style={{ fontSize: 11.5, fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                        Differential Diagnoses ({((activeSession?.diagnosis.differential || '').split(',').map(s => s.trim()).filter(Boolean)).length})
                      </label>
                      <span style={{ fontSize: 10.5, color: '#64748B' }}>
                        Add one or multiple possible differential diagnoses
                      </span>
                    </div>

                    {/* Chips Display */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                      {((activeSession?.diagnosis.differential || '').split(',').map(s => s.trim()).filter(Boolean)).map((diff, idx) => (
                        <span
                          key={`diff-${idx}`}
                          style={{
                            background: '#FFFFFF',
                            border: '1px solid #CBD5E1',
                            borderRadius: 16,
                            padding: '3px 10px',
                            fontSize: 12,
                            fontWeight: 600,
                            color: '#334155',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6
                          }}
                        >
                          <span>{diff}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveDifferential(diff)}
                            style={{
                              border: 'none', background: 'transparent', cursor: 'pointer',
                              color: '#94A3B8', fontSize: 13, lineHeight: 1, padding: 0
                            }}
                            title={`Remove differential ${diff}`}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                      {((activeSession?.diagnosis.differential || '').split(',').map(s => s.trim()).filter(Boolean)).length === 0 && (
                        <span style={{ fontSize: 11.5, color: '#94A3B8', fontStyle: 'italic' }}>
                          No differential diagnoses specified yet.
                        </span>
                      )}
                    </div>

                    {/* Input to Add Differential */}
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Add differential possibility (e.g. Nummular Eczema, Pityriasis Rosea)..."
                        style={{ fontSize: 12 }}
                        value={newDiffText}
                        onChange={e => setNewDiffText(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddDifferential(newDiffText);
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => handleAddDifferential(newDiffText)}
                        className="btn btn-outline btn-sm"
                        style={{ background: '#FFFFFF', borderColor: '#036d92', color: '#036d92', whiteSpace: 'nowrap' }}
                      >
                        <Plus size={13} /> Add Differential
                      </button>
                    </div>
                  </div>
                </div>

                {/* SECTION 2: Notes, Patient Advice & Diet Advice (Items 5, 6, 7, 11) */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14, marginBottom: 18 }}>
                  {/* Item 5: Diagnosis Notes */}
                  <div style={{
                    background: '#FFFFFF', borderRadius: 10, border: '1px solid #E2E8F0',
                    padding: 14, display: 'flex', flexDirection: 'column', justifyContent: 'space-between'
                  }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <label style={{ fontSize: 12, fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 5 }}>
                          <FileText size={14} color="#036d92" />
                          <span>Diagnosis Notes (Master)</span>
                        </label>
                        {/* Eye Icon for Diagnosis Notes (Item 11) */}
                        <button
                          type="button"
                          onClick={() => toggleDiagnosisSectionVisibility('diagnosisNote')}
                          style={{
                            background: activeSession?.diagnosis?.visibility?.diagnosisNote !== false ? '#ECFDF5' : '#FEF3C7',
                            border: activeSession?.diagnosis?.visibility?.diagnosisNote !== false ? '1px solid #10B981' : '1px solid #F59E0B',
                            color: activeSession?.diagnosis?.visibility?.diagnosisNote !== false ? '#065F46' : '#92400E',
                            padding: '2px 6px',
                            borderRadius: 4,
                            fontSize: 10.5,
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            cursor: 'pointer'
                          }}
                          title="Toggle visibility on prescription"
                        >
                          {activeSession?.diagnosis?.visibility?.diagnosisNote !== false ? <><Eye size={11} /> SHOW</> : <><EyeOff size={11} /> HIDE</>}
                        </button>
                      </div>
                      <div style={{ fontSize: 10.5, color: '#64748B', marginBottom: 6 }}>
                        Master note pre-filled; edit directly as needed:
                      </div>
                      <textarea
                        className="form-input"
                        rows={4}
                        style={{ fontSize: 12, lineHeight: 1.4 }}
                        placeholder="Clinical master note regarding diagnosis..."
                        value={activeSession?.diagnosis.diagnosisNote || ''}
                        onChange={e => updateDiagnosis({ diagnosisNote: e.target.value })}
                      />
                    </div>
                  </div>

                  {/* Item 6: Advice */}
                  <div style={{
                    background: '#FFFFFF', borderRadius: 10, border: '1px solid #E2E8F0',
                    padding: 14, display: 'flex', flexDirection: 'column', justifyContent: 'space-between'
                  }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <label style={{ fontSize: 12, fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 5 }}>
                          <MessageSquare size={14} color="#036d92" />
                          <span>Patient Advice</span>
                        </label>
                        {/* Eye Icon for Advice (Item 11) */}
                        <button
                          type="button"
                          onClick={() => toggleDiagnosisSectionVisibility('advice')}
                          style={{
                            background: activeSession?.diagnosis?.visibility?.advice !== false ? '#ECFDF5' : '#FEF3C7',
                            border: activeSession?.diagnosis?.visibility?.advice !== false ? '1px solid #10B981' : '1px solid #F59E0B',
                            color: activeSession?.diagnosis?.visibility?.advice !== false ? '#065F46' : '#92400E',
                            padding: '2px 6px',
                            borderRadius: 4,
                            fontSize: 10.5,
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            cursor: 'pointer'
                          }}
                          title="Toggle visibility on prescription"
                        >
                          {activeSession?.diagnosis?.visibility?.advice !== false ? <><Eye size={11} /> SHOW</> : <><EyeOff size={11} /> HIDE</>}
                        </button>
                      </div>
                      <div style={{ fontSize: 10.5, color: '#64748B', marginBottom: 6 }}>
                        Diagnosis-based lifestyle & clinical advice:
                      </div>
                      <textarea
                        className="form-input"
                        rows={4}
                        style={{ fontSize: 12, lineHeight: 1.4 }}
                        placeholder="Hygiene, lifestyle & application precautions..."
                        value={activeSession?.diagnosis.patientAdvice || ''}
                        onChange={e => updateDiagnosis({ patientAdvice: e.target.value })}
                      />
                    </div>
                  </div>

                  {/* Item 7: Diet Advice (Default HIDE on prescription) */}
                  <div style={{
                    background: '#FFFFFF', borderRadius: 10, border: '1px solid #E2E8F0',
                    padding: 14, display: 'flex', flexDirection: 'column', justifyContent: 'space-between'
                  }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <label style={{ fontSize: 12, fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 5 }}>
                          <Heart size={14} color="#D97706" />
                          <span>Diet Advice</span>
                        </label>
                        {/* Eye Icon for Diet Advice (Item 11) - Default HIDE */}
                        <button
                          type="button"
                          onClick={() => toggleDiagnosisSectionVisibility('dietAdvice')}
                          style={{
                            background: activeSession?.diagnosis?.visibility?.dietAdvice ? '#ECFDF5' : '#FEF3C7',
                            border: activeSession?.diagnosis?.visibility?.dietAdvice ? '1px solid #10B981' : '1px solid #F59E0B',
                            color: activeSession?.diagnosis?.visibility?.dietAdvice ? '#065F46' : '#92400E',
                            padding: '2px 6px',
                            borderRadius: 4,
                            fontSize: 10.5,
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            cursor: 'pointer'
                          }}
                          title="Toggle visibility on prescription (Default: HIDE for Dermatology)"
                        >
                          {activeSession?.diagnosis?.visibility?.dietAdvice ? <><Eye size={11} /> SHOW</> : <><EyeOff size={11} /> HIDE</>}
                        </button>
                      </div>
                      <div style={{ fontSize: 10.5, color: '#D97706', marginBottom: 6, fontWeight: 600 }}>
                        {activeSession?.diagnosis?.visibility?.dietAdvice ? '✓ Shown on printed prescription' : '👁‍🗨 Hidden on Rx by default (Saved in Clinical Record)'}
                      </div>
                      <textarea
                        className="form-input"
                        rows={4}
                        style={{ fontSize: 12, lineHeight: 1.4 }}
                        placeholder="Dietary precautions & food guidance..."
                        value={activeSession?.diagnosis.dietAdvice || ''}
                        onChange={e => updateDiagnosis({ dietAdvice: e.target.value })}
                      />
                    </div>
                  </div>
                </div>

                {/* SECTION 3: Investigations & Procedures (Items 8, 9, 11) */}
                <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 14, marginBottom: 18 }}>
                  {/* Item 8: Recommended Investigations */}
                  <div style={{ background: '#FFFFFF', borderRadius: 10, border: '1px solid #E2E8F0', padding: 16 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <div style={{ width: 26, height: 26, borderRadius: 6, background: '#E0F2FE', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <Activity size={15} color="#036d92" />
                        </div>
                        <div style={{ fontSize: 13, fontWeight: 800, color: '#0F172A' }}>
                          Recommended Investigations
                        </div>
                      </div>

                      {/* Eye Icon for Investigations (Item 11) */}
                      <button
                        type="button"
                        onClick={() => toggleDiagnosisSectionVisibility('investigation')}
                        style={{
                          background: activeSession?.diagnosis?.visibility?.investigation !== false ? '#ECFDF5' : '#FEF3C7',
                          border: activeSession?.diagnosis?.visibility?.investigation !== false ? '1px solid #10B981' : '1px solid #F59E0B',
                          color: activeSession?.diagnosis?.visibility?.investigation !== false ? '#065F46' : '#92400E',
                          padding: '2px 6px',
                          borderRadius: 4,
                          fontSize: 10.5,
                          fontWeight: 700,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          cursor: 'pointer'
                        }}
                      >
                        {activeSession?.diagnosis?.visibility?.investigation !== false ? <><Eye size={11} /> SHOW on Rx</> : <><EyeOff size={11} /> HIDE</>}
                      </button>
                    </div>

                    {/* Investigation Chips List */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
                      {(activeSession?.diagnosis.recommendedInvestigations || []).map((testName, idx) => {
                        const isAlreadyOrdered = (activeSession?.investigations || []).some(i => i.testName.toLowerCase() === testName.toLowerCase());
                        return (
                          <div
                            key={`inv-rec-${idx}`}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              background: '#F8FAFC',
                              border: '1px solid #E2E8F0',
                              borderRadius: 6,
                              padding: '6px 10px',
                              fontSize: 12
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#0F172A' }}>
                              <span>•</span>
                              <span>{testName}</span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <button
                                type="button"
                                onClick={() => handleAddInvestigationToOrder(testName)}
                                disabled={isAlreadyOrdered}
                                className="btn btn-sm"
                                style={{
                                  background: isAlreadyOrdered ? '#ECFDF5' : '#FFFFFF',
                                  borderColor: isAlreadyOrdered ? '#10B981' : '#036d92',
                                  color: isAlreadyOrdered ? '#065F46' : '#036d92',
                                  fontSize: 10.5,
                                  fontWeight: 700,
                                  padding: '2px 8px',
                                  cursor: isAlreadyOrdered ? 'default' : 'pointer'
                                }}
                                title={isAlreadyOrdered ? "Test already present in Tab 2 Lab Orders. Duplicate prevented." : "Order this investigation to Tab 2 Lab Orders"}
                              >
                                {isAlreadyOrdered ? 'In Lab Orders ✓' : '+ Order to Lab'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveInvestigation(testName)}
                                style={{
                                  border: 'none', background: 'transparent', cursor: 'pointer',
                                  color: '#94A3B8', fontSize: 14, fontWeight: 700
                                }}
                                title="Remove test recommendation"
                              >
                                ×
                              </button>
                            </div>
                          </div>
                        );
                      })}
                      {(activeSession?.diagnosis.recommendedInvestigations || []).length === 0 && (
                        <div style={{ fontSize: 11.5, color: '#94A3B8', fontStyle: 'italic', padding: '6px 0' }}>
                          No investigations currently recommended for this diagnosis.
                        </div>
                      )}
                    </div>

                    {/* Add New Investigation Field */}
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Add investigation test..."
                        style={{ fontSize: 12 }}
                        value={newInvText}
                        onChange={e => setNewInvText(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddInvestigation(newInvText);
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => handleAddInvestigation(newInvText)}
                        className="btn btn-outline btn-sm"
                        style={{ background: '#FFFFFF', borderColor: '#036d92', color: '#036d92', whiteSpace: 'nowrap' }}
                      >
                        <Plus size={13} /> Add
                      </button>
                    </div>
                  </div>

                  {/* Item 9: Recommended Procedure */}
                  <div style={{ background: '#FFFFFF', borderRadius: 10, border: '1px solid #E2E8F0', padding: 16 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <div style={{ width: 26, height: 26, borderRadius: 6, background: '#E0F2FE', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <Scissors size={15} color="#036d92" />
                        </div>
                        <div style={{ fontSize: 13, fontWeight: 800, color: '#0F172A' }}>
                          Recommended Procedure
                        </div>
                      </div>

                      {/* Eye Icon for Procedure (Item 11) */}
                      <button
                        type="button"
                        onClick={() => toggleDiagnosisSectionVisibility('procedure')}
                        style={{
                          background: activeSession?.diagnosis?.visibility?.procedure !== false ? '#ECFDF5' : '#FEF3C7',
                          border: activeSession?.diagnosis?.visibility?.procedure !== false ? '1px solid #10B981' : '1px solid #F59E0B',
                          color: activeSession?.diagnosis?.visibility?.procedure !== false ? '#065F46' : '#92400E',
                          padding: '2px 6px',
                          borderRadius: 4,
                          fontSize: 10.5,
                          fontWeight: 700,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          cursor: 'pointer'
                        }}
                      >
                        {activeSession?.diagnosis?.visibility?.procedure !== false ? <><Eye size={11} /> SHOW on Rx</> : <><EyeOff size={11} /> HIDE</>}
                      </button>
                    </div>

                    <div style={{ marginBottom: 12 }}>
                      <label style={{ fontSize: 11, fontWeight: 800, color: '#475569', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>
                        Procedure Description:
                      </label>
                      <input
                        type="text"
                        className="form-input"
                        style={{ fontWeight: 700, color: '#036d92', fontSize: 12.5 }}
                        value={activeSession?.diagnosis.recommendedProcedure || ''}
                        onChange={e => updateDiagnosis({ recommendedProcedure: e.target.value })}
                        placeholder="e.g. Wood's Lamp Examination / Chemical Peel"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => handleAddProcedureToProtocol(activeSession?.diagnosis.recommendedProcedure || "Wood's Lamp Examination")}
                      className="btn btn-outline btn-sm"
                      style={{
                        width: '100%',
                        background: '#F0F9FF',
                        borderColor: '#0284C7',
                        color: '#0369A1',
                        fontWeight: 700,
                        fontSize: 11.5,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6
                      }}
                      title="Sync this procedure to Tab 4 Protocol"
                    >
                      <Scissors size={13} /> Link into Tab 4 Procedure Protocol →
                    </button>
                  </div>
                </div>

                {/* SECTION 4: Follow-Up & Recall (Items 10, 11) */}
                <div style={{
                  background: '#FFFFFF', borderRadius: 10, border: '1px solid #E2E8F0',
                  padding: 16, marginBottom: 18
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <div style={{ width: 26, height: 26, borderRadius: 6, background: '#E0F2FE', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Calendar size={15} color="#036d92" />
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 800, color: '#0F172A' }}>
                        Follow-Up &amp; Recall
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Link
                        href="/doctor/followup-call-list"
                        target="_blank"
                        className="btn btn-outline btn-sm"
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderColor: '#036d92',
                          color: '#036d92',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4
                        }}
                        title="Open Outbound Follow-Up Recall List"
                      >
                        <PhoneCall size={12} /> View Recall List →
                      </Link>

                      {/* Eye Icon for Follow-Up (Item 11) */}
                      <button
                        id="btn-toggle-show-on-rx"
                        type="button"
                        onClick={() => toggleDiagnosisSectionVisibility('followUp')}
                        style={{
                          background: activeSession?.diagnosis?.visibility?.followUp !== false ? '#ECFDF5' : '#FEF3C7',
                          border: activeSession?.diagnosis?.visibility?.followUp !== false ? '1px solid #10B981' : '1px solid #F59E0B',
                          color: activeSession?.diagnosis?.visibility?.followUp !== false ? '#065F46' : '#92400E',
                          padding: '3px 8px',
                          borderRadius: 6,
                          fontSize: 11,
                          fontWeight: 700,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          cursor: 'pointer'
                        }}
                      >
                        {activeSession?.diagnosis?.visibility?.followUp !== false ? <><Eye size={12} /> SHOW on Rx</> : <><EyeOff size={12} /> HIDE</>}
                      </button>
                    </div>
                  </div>

                  {/* Preset Days Pill Selector + Custom Interval */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 11, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>
                      Follow-Up Interval:
                    </span>
                    {[3, 7, 14, 21, 30].map(days => {
                      const isSel = !isCustomIntervalActive && (Number(activeSession?.diagnosis.followUpDays) === days);
                      return (
                        <button
                          key={`fudays-${days}`}
                          id={`btn-fu-interval-${days}`}
                          type="button"
                          onClick={() => handleSelectFollowUpPreset(days)}
                          className="btn btn-sm"
                          style={{
                            padding: '4px 12px',
                            fontSize: 11.5,
                            fontWeight: 700,
                            borderRadius: 6,
                            background: isSel ? '#036d92' : '#F1F5F9',
                            color: isSel ? '#FFFFFF' : '#334155',
                            border: isSel ? '1px solid #036d92' : '1px solid #CBD5E1',
                            cursor: 'pointer'
                          }}
                        >
                          {days} Days
                        </button>
                      );
                    })}

                    {/* Custom Days Button & Inline Number Input */}
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <button
                        id="btn-fu-interval-custom"
                        type="button"
                        onClick={() => {
                          setIsCustomIntervalActive(true);
                          const days = customIntervalDays || 10;
                          const today = new Date();
                          const fDate = formatToDDMMYYYY(new Date(today.getTime() + days * 24 * 60 * 60 * 1000));
                          updateDiagnosis({ followUpDays: days, followUpDate: fDate });
                          syncFollowUpToCallList({ followUpDays: days, followUpDate: fDate });
                        }}
                        className="btn btn-sm"
                        style={{
                          padding: '4px 12px',
                          fontSize: 11.5,
                          fontWeight: 700,
                          borderRadius: 6,
                          background: isCustomIntervalActive ? '#036d92' : '#F1F5F9',
                          color: isCustomIntervalActive ? '#FFFFFF' : '#334155',
                          border: isCustomIntervalActive ? '1px solid #036d92' : '1px solid #CBD5E1',
                          cursor: 'pointer'
                        }}
                      >
                        Custom Days
                      </button>
                      {isCustomIntervalActive && (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <input
                            id="input-fu-custom-days"
                            type="number"
                            min={1}
                            max={365}
                            value={customIntervalDays}
                            onChange={e => {
                              const val = Math.max(1, parseInt(e.target.value) || 1);
                              setCustomIntervalDays(val);
                              const today = new Date();
                              const fDate = formatToDDMMYYYY(new Date(today.getTime() + val * 24 * 60 * 60 * 1000));
                              updateDiagnosis({ followUpDays: val, followUpDate: fDate });
                              syncFollowUpToCallList({ followUpDays: val, followUpDate: fDate });
                            }}
                            className="form-input"
                            style={{ width: 64, padding: '3px 6px', fontSize: 12, fontWeight: 700, color: '#036d92', textAlign: 'center' }}
                          />
                          <span style={{ fontSize: 11, color: '#64748B' }}>days</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Sunday & Holiday Alert Verification Banner */}
                  {(() => {
                    const holidayWarning = checkFollowUpHolidayOrSunday(activeSession?.diagnosis.followUpDate);
                    if (!holidayWarning) return null;
                    return (
                      <div style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        gap: 12, padding: '8px 14px', borderRadius: 8, marginBottom: 14,
                        background: holidayWarning.type === 'SUNDAY' ? '#FFFBEB' : '#FEF2F2',
                        border: holidayWarning.type === 'SUNDAY' ? '1px solid #FDE68A' : '1px solid #FECACA',
                        color: holidayWarning.type === 'SUNDAY' ? '#92400E' : '#991B1B'
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                          <AlertTriangle size={15} color={holidayWarning.type === 'SUNDAY' ? '#D97706' : '#DC2626'} />
                          <div>
                            <strong>{holidayWarning.title}:</strong> {holidayWarning.warning}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            updateDiagnosis({ followUpDate: holidayWarning.suggestedDate });
                            syncFollowUpToCallList({ followUpDate: holidayWarning.suggestedDate });
                            addNotification({
                              type: 'success',
                              message: `Adjusted follow-up return date to ${holidayWarning.suggestedDate} (${holidayWarning.suggestedDayName}) ✓`
                            });
                          }}
                          className="btn btn-sm"
                          style={{
                            padding: '4px 10px', fontSize: 11, fontWeight: 800,
                            background: holidayWarning.type === 'SUNDAY' ? '#D97706' : '#DC2626',
                            color: '#FFFFFF', border: 'none', borderRadius: 6, cursor: 'pointer', whiteSpace: 'nowrap'
                          }}
                        >
                          Shift to {holidayWarning.suggestedDayName} ({holidayWarning.suggestedDate}) →
                        </button>
                      </div>
                    );
                  })()}

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr 1.5fr', gap: 12, marginBottom: 12 }}>
                    <div>
                      <label className="form-label" style={{ fontSize: 11.5 }}>Scheduled Return Date</label>
                      <input
                        id="input-fu-return-date"
                        type="text"
                        className="form-input"
                        placeholder="DD/MM/YYYY"
                        style={{ fontWeight: 700, color: '#036d92', fontSize: 12 }}
                        value={activeSession?.diagnosis.followUpDate || ''}
                        onChange={e => {
                          updateDiagnosis({ followUpDate: e.target.value });
                          syncFollowUpToCallList({ followUpDate: e.target.value });
                        }}
                      />
                    </div>

                    <div>
                      <label className="form-label" style={{ fontSize: 11.5 }}>Purpose of Follow-Up</label>
                      <input
                        id="input-fu-purpose"
                        type="text"
                        className="form-input"
                        style={{ fontSize: 12 }}
                        value={activeSession?.diagnosis.followUpPurpose || ''}
                        onChange={e => {
                          updateDiagnosis({ followUpPurpose: e.target.value });
                          syncFollowUpToCallList({ followUpPurpose: e.target.value });
                        }}
                        placeholder="e.g. Assess clinical clearance of fungal lesions"
                      />
                    </div>

                    <div>
                      <label className="form-label" style={{ fontSize: 11.5 }}>Nursing Outbound Call Instructions</label>
                      <input
                        id="input-fu-nursing-instructions"
                        type="text"
                        className="form-input"
                        style={{ fontSize: 12 }}
                        value={activeSession?.diagnosis.nursingInstructions || ''}
                        onChange={e => {
                          updateDiagnosis({ nursingInstructions: e.target.value });
                          syncFollowUpToCallList({ nursingInstructions: e.target.value });
                        }}
                        placeholder="e.g. Call patient at day 5 to verify compliance"
                      />
                    </div>
                  </div>

                </div>

                {/* SECTION 5: Specialist Referral */}
                <div style={{
                  background: '#FFFFFF', borderRadius: 10, border: '1px solid #E2E8F0',
                  padding: 16, marginBottom: 18
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 26, height: 26, borderRadius: 6, background: '#FDF2F8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Share2 size={15} color="#DB2777" />
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 800, color: '#0F172A' }}>
                        Specialist Referral
                      </div>
                    </div>

                    {/* Eye Icon for Referral */}
                    <button
                      type="button"
                      onClick={() => toggleDiagnosisSectionVisibility('referral')}
                      style={{
                        background: activeSession?.diagnosis?.visibility?.referral ? '#ECFDF5' : '#FEF3C7',
                        border: activeSession?.diagnosis?.visibility?.referral ? '1px solid #10B981' : '1px solid #F59E0B',
                        color: activeSession?.diagnosis?.visibility?.referral ? '#065F46' : '#92400E',
                        padding: '2px 6px',
                        borderRadius: 4,
                        fontSize: 10.5,
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        cursor: 'pointer'
                      }}
                      title="Toggle whether Referral is visible on printed prescription (Default: HIDE)"
                    >
                      {activeSession?.diagnosis?.visibility?.referral ? <><Eye size={11} /> SHOW on Rx</> : <><EyeOff size={11} /> HIDE on Rx</>}
                    </button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.2fr 1fr', gap: 12, marginBottom: 12 }}>
                    <div>
                      <label className="form-label" style={{ fontSize: 11.5 }}>Consulting Doctor Name</label>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="e.g. Dr. Arvind Mehta, MD"
                        style={{ fontSize: 12, fontWeight: 700, color: '#0F172A' }}
                        value={activeSession?.diagnosis.referral?.doctorName || ''}
                        onChange={e => {
                          const ref = activeSession?.diagnosis.referral || { doctorName: '', specialty: '', reason: '', urgency: 'Routine', clinicOrHospital: '' };
                          updateDiagnosis({ referral: { ...ref, doctorName: e.target.value } });
                        }}
                      />
                    </div>

                    <div>
                      <label className="form-label" style={{ fontSize: 11.5 }}>Medical Specialty</label>
                      <select
                        className="form-select"
                        style={{ fontSize: 12, fontWeight: 600 }}
                        value={activeSession?.diagnosis.referral?.specialty || ''}
                        onChange={e => {
                          const ref = activeSession?.diagnosis.referral || { doctorName: '', specialty: '', reason: '', urgency: 'Routine', clinicOrHospital: '' };
                          updateDiagnosis({ referral: { ...ref, specialty: e.target.value } });
                        }}
                      >
                        <option value="">-- Select Specialty --</option>
                        <option value="Rheumatology / Immunology">Rheumatology / Immunology</option>
                        <option value="General Medicine / Diabetology">General Medicine / Diabetology</option>
                        <option value="Oncology / Dermatopathology">Oncology / Dermatopathology</option>
                        <option value="Pediatrics & Child Care">Pediatrics & Child Care</option>
                        <option value="Plastic & Reconstructive Surgery">Plastic & Reconstructive Surgery</option>
                        <option value="Endocrinology">Endocrinology</option>
                        <option value="Other Specialist">Other Specialist</option>
                      </select>
                    </div>

                    <div>
                      <label className="form-label" style={{ fontSize: 11.5 }}>Referral Urgency</label>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {(['Routine', 'Priority', 'Emergency'] as const).map(urg => {
                          const currentUrg = activeSession?.diagnosis.referral?.urgency || 'Routine';
                          const isSel = currentUrg === urg;
                          return (
                            <button
                              key={`urg-${urg}`}
                              type="button"
                              onClick={() => {
                                const ref = activeSession?.diagnosis.referral || { doctorName: '', specialty: '', reason: '', urgency: 'Routine', clinicOrHospital: '' };
                                updateDiagnosis({ referral: { ...ref, urgency: urg } });
                              }}
                              className="btn btn-sm"
                              style={{
                                flex: 1, padding: '4px 6px', fontSize: 11, fontWeight: 800, borderRadius: 6,
                                background: isSel ? (urg === 'Emergency' ? '#DC2626' : urg === 'Priority' ? '#D97706' : '#036d92') : '#F1F5F9',
                                color: isSel ? '#FFFFFF' : '#475569',
                                border: 'none', cursor: 'pointer'
                              }}
                            >
                              {urg}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 2fr', gap: 12 }}>
                    <div>
                      <label className="form-label" style={{ fontSize: 11.5 }}>Hospital / Clinic Center</label>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="e.g. MedFlow Central Specialty Wing"
                        style={{ fontSize: 12 }}
                        value={activeSession?.diagnosis.referral?.clinicOrHospital || ''}
                        onChange={e => {
                          const ref = activeSession?.diagnosis.referral || { doctorName: '', specialty: '', reason: '', urgency: 'Routine', clinicOrHospital: '' };
                          updateDiagnosis({ referral: { ...ref, clinicOrHospital: e.target.value } });
                        }}
                      />
                    </div>

                    <div>
                      <label className="form-label" style={{ fontSize: 11.5 }}>Clinical Referral Reason / Notes</label>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="e.g. Suspected underlying systemic autoimmune association / Psoriatic arthropathy workup"
                        style={{ fontSize: 12 }}
                        value={activeSession?.diagnosis.referral?.reason || ''}
                        onChange={e => {
                          const ref = activeSession?.diagnosis.referral || { doctorName: '', specialty: '', reason: '', urgency: 'Routine', clinicOrHospital: '' };
                          updateDiagnosis({ referral: { ...ref, reason: e.target.value } });
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* SECTION 6: Nursing Follow-Up & Outbound Call Care Task */}
                <div style={{
                  background: '#FFFFFF', borderRadius: 10, border: '1px solid #E2E8F0',
                  padding: 16, marginBottom: 18
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 26, height: 26, borderRadius: 6, background: '#ECFDF5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <PhoneCall size={15} color="#059669" />
                      </div>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 800, color: '#0F172A' }}>
                          Nursing Follow-Up & Outbound Call Care Task
                        </div>
                        <div style={{ fontSize: 10.5, color: '#64748B' }}>
                          Create structured nursing tasks, outbound recall priority, and track call feedback
                        </div>
                      </div>
                    </div>

                    {/* DNC Alert Badge if Active */}
                    {activeSession?.diagnosis.nursingFollowUp?.doNotCall && (
                      <span className="badge" style={{ background: '#FEE2E2', color: '#991B1B', fontWeight: 800, fontSize: 11, padding: '3px 8px', border: '1px solid #FCA5A5' }}>
                        ⛔ DO NOT CALL (DNC) ACTIVE
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.2fr 1fr 1fr', gap: 12, marginBottom: 12 }}>
                    {/* Call Priority */}
                    <div>
                      <label className="form-label" style={{ fontSize: 11.5 }}>Call Priority</label>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {(['Routine', 'Priority', 'Urgent'] as const).map(prio => {
                          const currentPrio = activeSession?.diagnosis.nursingFollowUp?.priority || 'Routine';
                          const isSel = currentPrio === prio;
                          return (
                            <button
                              key={`prio-${prio}`}
                              type="button"
                              onClick={() => {
                                const nf = activeSession?.diagnosis.nursingFollowUp || { priority: 'Routine', callStatus: 'Scheduled', doNotCall: false, feedbackNotes: '', assignedNurse: 'Sister Rekha (OPD)' };
                                updateDiagnosis({ nursingFollowUp: { ...nf, priority: prio } });
                              }}
                              className="btn btn-sm"
                              style={{
                                flex: 1, padding: '4px 6px', fontSize: 11, fontWeight: 800, borderRadius: 6,
                                background: isSel ? (prio === 'Urgent' ? '#DC2626' : prio === 'Priority' ? '#D97706' : '#036d92') : '#F1F5F9',
                                color: isSel ? '#FFFFFF' : '#475569',
                                border: 'none', cursor: 'pointer'
                              }}
                            >
                              {prio}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Call Status */}
                    <div>
                      <label className="form-label" style={{ fontSize: 11.5 }}>Call Task Status</label>
                      <select
                        className="form-select"
                        style={{ fontSize: 12, fontWeight: 600 }}
                        value={activeSession?.diagnosis.nursingFollowUp?.callStatus || 'Scheduled'}
                        onChange={e => {
                          const nf = activeSession?.diagnosis.nursingFollowUp || { priority: 'Routine', callStatus: 'Scheduled', doNotCall: false, feedbackNotes: '', assignedNurse: 'Sister Rekha (OPD)' };
                          updateDiagnosis({ nursingFollowUp: { ...nf, callStatus: e.target.value as any } });
                        }}
                      >
                        <option value="Scheduled">Scheduled (Pending Call)</option>
                        <option value="Completed">Completed (Spoke to Patient)</option>
                        <option value="Missed">Missed (No Answer / Unreachable)</option>
                        <option value="Delayed">Delayed / Rescheduled Follow-Up</option>
                      </select>
                    </div>

                    {/* Assigned Nurse */}
                    <div>
                      <label className="form-label" style={{ fontSize: 11.5 }}>Assigned Nurse</label>
                      <select
                        className="form-select"
                        style={{ fontSize: 12, fontWeight: 600 }}
                        value={activeSession?.diagnosis.nursingFollowUp?.assignedNurse || 'Sister Rekha (OPD)'}
                        onChange={e => {
                          const nf = activeSession?.diagnosis.nursingFollowUp || { priority: 'Routine', callStatus: 'Scheduled', doNotCall: false, feedbackNotes: '', assignedNurse: 'Sister Rekha (OPD)' };
                          updateDiagnosis({ nursingFollowUp: { ...nf, assignedNurse: e.target.value } });
                        }}
                      >
                        <option value="Sister Rekha (OPD)">Sister Rekha (OPD)</option>
                        <option value="Sister Priya (Dermatology Care)">Sister Priya (Derm)</option>
                        <option value="Sister Anjali (Triage)">Sister Anjali (Triage)</option>
                      </select>
                    </div>

                    {/* Do Not Call Toggle */}
                    <div>
                      <label className="form-label" style={{ fontSize: 11.5 }}>Privacy & DNC</label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: '#B91C1C', cursor: 'pointer', height: 32 }}>
                        <input
                          type="checkbox"
                          checked={activeSession?.diagnosis.nursingFollowUp?.doNotCall || false}
                          onChange={e => {
                            const nf = activeSession?.diagnosis.nursingFollowUp || { priority: 'Routine', callStatus: 'Scheduled', doNotCall: false, feedbackNotes: '', assignedNurse: 'Sister Rekha (OPD)' };
                            updateDiagnosis({ nursingFollowUp: { ...nf, doNotCall: e.target.checked } });
                          }}
                          style={{ width: 16, height: 16, accentColor: '#DC2626' }}
                        />
                        <span>Do Not Call (DNC)</span>
                      </label>
                    </div>
                  </div>

                  {/* Feedback Notes */}
                  <div>
                    <label className="form-label" style={{ fontSize: 11.5 }}>Nursing Outbound Call Feedback & Notes</label>
                    <textarea
                      className="form-input"
                      rows={2}
                      style={{ fontSize: 12 }}
                      placeholder="Record patient phone feedback, tolerability of medicines, lesion progression, or missed call attempts..."
                      value={activeSession?.diagnosis.nursingFollowUp?.feedbackNotes || ''}
                      onChange={e => {
                        const nf = activeSession?.diagnosis.nursingFollowUp || { priority: 'Routine', callStatus: 'Scheduled', doNotCall: false, feedbackNotes: '', assignedNurse: 'Sister Rekha (OPD)' };
                        updateDiagnosis({ nursingFollowUp: { ...nf, feedbackNotes: e.target.value } });
                      }}
                    />
                  </div>
                </div>

                {/* SECTION 7: Save & Sign-Off Actions */}
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'flex-end',
                  padding: '12px 18px', background: '#FFFFFF', borderRadius: 10, border: '1px solid #CBD5E1',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.05)', gap: 10
                }}>
                  <button
                    type="button"
                    onClick={handleSaveDiagnosisToClinicalRecord}
                    className="btn btn-outline"
                    style={{
                      borderColor: '#059669', color: '#059669', background: '#FFFFFF',
                      fontWeight: 700, fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6
                    }}
                    title="Commits this clinical diagnosis & notes to patient record store"
                  >
                    <Save size={14} /> Save to Clinical Record
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      handleSaveDiagnosisToClinicalRecord();
                      setActiveTab('finalReport');
                    }}
                    className="btn btn-primary"
                    style={{
                      background: '#036d92', borderColor: '#036d92',
                      fontWeight: 700, fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6
                    }}
                  >
                    Save & Next (Tab 7: Final Report & Sign-Off) <ArrowRight size={14} />
                  </button>
                </div>

              </div>
            </div>
  );
}
