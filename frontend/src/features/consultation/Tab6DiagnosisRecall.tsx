'use client';
import React, { useState, useEffect } from 'react';
import {
  AlertTriangle, ArrowLeft, ArrowRight, Calendar, Check, CheckCircle2,
  Copy, ExternalLink, Phone, Save, Search, Send, Star, Stethoscope
} from 'lucide-react';
import { formatToDDMMYYYY, type MasterDiagnosisItem } from '@/features/consultation/consultationConstants';
import type { ConsultationSession, Patient } from '@/store';
import { patientApi } from '@/services/apiClient';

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
  handleSendReviewLink: (customMobile?: string) => void;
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
  handleSaveDiagnosisToClinicalRecord,
  handleSelectFollowUpPreset,
  handleSendReviewLink,
  isCustomIntervalActive,
  patient,
  setActiveTab,
  setCustomIntervalDays,
  setDiagnosisSearch,
  setIsCustomIntervalActive,
  setShowDiagSearchMenu,
  showDiagSearchMenu,
  syncFollowUpToCallList,
  templatesCatalog,
  updateDiagnosis,
}: Tab6DiagnosisRecallProps) {
  const holidayWarning = checkFollowUpHolidayOrSunday(activeSession?.diagnosis.followUpDate);
  const [reviewMobile, setReviewMobile] = useState<string>(patient?.mobile || '');
  const [copiedLink, setCopiedLink] = useState(false);

  // Sync registered mobile number from patient record or backend API if not yet in local state
  useEffect(() => {
    if (patient?.mobile) {
      setReviewMobile(patient.mobile);
      return;
    }
    const targetId = patient?.id || activeSession?.patientId;
    if (!targetId) return;
    let cancelled = false;
    patientApi.getById(targetId)
      .then((res: any) => {
        if (cancelled) return;
        const phone = res?.data?.phone || res?.data?.mobile || res?.phone || '';
        if (phone) setReviewMobile(String(phone));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [patient?.id, patient?.mobile, activeSession?.patientId]);

  const cleanDigits = (reviewMobile || '').replace(/\D/g, '');
  const formattedIntlPhone = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
  const patientFullName = `${patient?.firstName || ''} ${patient?.lastName || ''}`.trim() || activeSession?.patientName || 'Patient';
  const caseRef = activeSession?.caseId || '';
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const generatedReviewUrl = `${origin}/review?case=${encodeURIComponent(caseRef)}&patient=${encodeURIComponent(patientFullName)}&phone=${encodeURIComponent(cleanDigits)}`;
  const shareMessage = `Hello ${patientFullName}, thank you for visiting MedFlow Clinic (${activeSession?.doctorName || 'Dr. Raj Valaki'}). Please share your feedback here: ${generatedReviewUrl}`;
  const whatsappShareUrl = formattedIntlPhone.length >= 10
    ? `https://wa.me/${formattedIntlPhone}?text=${encodeURIComponent(shareMessage)}`
    : '';
  const smsShareUrl = formattedIntlPhone.length >= 10
    ? `sms:+${formattedIntlPhone}?body=${encodeURIComponent(shareMessage)}`
    : '';

  return (
    <div
      className="card"
      style={{
        borderRadius: '0 0 14px 14px',
        borderTop: 'none',
        border: '1px solid #E2E8F0',
        background: '#F8FAFC',
        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)'
      }}
    >
      <div className="card-body" style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 18 }}>

        {/* CARD 1: Diagnosis & Clinical Advice */}
        <div style={{
          background: '#FFFFFF',
          borderRadius: 10,
          border: '1px solid #E2E8F0',
          padding: 18,
          boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginBottom: 14,
            borderBottom: '1.5px solid #F1F5F9',
            paddingBottom: 10
          }}>
            <div style={{ width: 28, height: 28, borderRadius: 6, background: '#E0F2FE', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Stethoscope size={16} color="#036d92" />
            </div>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#0F172A' }}>
              Diagnosis &amp; Clinical Advice
            </div>
          </div>

          {/* Diagnosis Search + Certainty Status */}
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 14, marginBottom: 16 }}>
            <div style={{ position: 'relative' }}>
              <label style={{ fontSize: 11.5, fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.4px', display: 'block', marginBottom: 4 }}>
                Diagnosis (ICD-10 Search / Free-Text) *
              </label>
              <div style={{ position: 'relative' }}>
                <Search size={15} color="#64748B" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                <input
                  type="text"
                  className="form-input"
                  placeholder="Search ICD-10 code or type diagnosis..."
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
                    ICD-10: {activeSession.diagnosis.icd10Code}
                  </span>
                )}
              </div>

              {showDiagSearchMenu && (
                <div style={{
                  position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 50,
                  background: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: 8,
                  boxShadow: '0 8px 20px rgba(0,0,0,0.12)', marginTop: 4, maxHeight: 220, overflowY: 'auto'
                }}>
                  <div style={{ padding: '6px 10px', fontSize: 10, fontWeight: 800, color: '#64748B', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between' }}>
                    <span>MATCHING DIAGNOSIS CATALOG</span>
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
                          alignItems: 'center'
                        }}
                        onMouseEnter={e => (e.currentTarget.style.background = '#F0F9FF')}
                        onMouseLeave={e => (e.currentTarget.style.background = '#FFFFFF')}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 12.5, color: '#0F172A' }}>{item.diagnosisName}</div>
                          <div style={{ fontSize: 11, color: '#64748B' }}>F/U: {item.defaultFollowUpDays}d</div>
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

            <div>
              <label style={{ fontSize: 11.5, fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.4px', display: 'block', marginBottom: 4 }}>
                Status *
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
                  {activeSession?.diagnosis.status === 'Provisional' && <Check size={13} />}
                  Provisional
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
                    background: activeSession?.diagnosis.status === 'Confirmed' ? '#ECFDF5' : '#F8FAFC',
                    color: activeSession?.diagnosis.status === 'Confirmed' ? '#065F46' : '#64748B',
                    border: activeSession?.diagnosis.status === 'Confirmed' ? '1.5px solid #10B981' : '1px solid #CBD5E1',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 5
                  }}
                >
                  {activeSession?.diagnosis.status === 'Confirmed' && <Check size={13} />}
                  Confirmed
                </button>
              </div>
            </div>
          </div>

          {/* Clinical Notes & Patient Advice */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            <div>
              <label style={{ fontSize: 11.5, fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.4px', display: 'block', marginBottom: 4 }}>
                Clinical / Diagnosis Notes
              </label>
              <textarea
                className="form-input"
                rows={3}
                placeholder="Clinical impression, observations, treatment plan..."
                value={activeSession?.diagnosis.diagnosisNote || ''}
                onChange={e => updateDiagnosis({ diagnosisNote: e.target.value })}
                style={{ fontSize: 12.5, lineHeight: 1.5, borderRadius: 8 }}
              />
            </div>

            <div>
              <label style={{ fontSize: 11.5, fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.4px', display: 'block', marginBottom: 4 }}>
                Patient Advice &amp; Instructions
              </label>
              <textarea
                className="form-input"
                rows={3}
                placeholder="Lifestyle instructions, skincare, diet precautions, red-flag signs..."
                value={activeSession?.diagnosis.patientAdvice || ''}
                onChange={e => updateDiagnosis({ patientAdvice: e.target.value })}
                style={{ fontSize: 12.5, lineHeight: 1.5, borderRadius: 8 }}
              />
            </div>
          </div>
        </div>

        {/* CARD 2: Follow-Up & Next Visit */}
        <div style={{
          background: '#FFFFFF',
          borderRadius: 10,
          border: '1px solid #E2E8F0',
          padding: 18,
          boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginBottom: 14,
            borderBottom: '1.5px solid #F1F5F9',
            paddingBottom: 10
          }}>
            <div style={{ width: 28, height: 28, borderRadius: 6, background: '#E0F2FE', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Calendar size={16} color="#036d92" />
            </div>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#0F172A' }}>
              Follow-Up &amp; Next Visit
            </div>
          </div>

          {/* Preset Interval Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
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

          {/* Sunday / Holiday Warning */}
          {holidayWarning && (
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
          )}

          {/* Return Date & Purpose */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 14 }}>
            <div>
              <label style={{ fontSize: 11.5, fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.4px', display: 'block', marginBottom: 4 }}>
                Scheduled Return Date
              </label>
              <input
                type="text"
                className="form-input"
                placeholder="DD/MM/YYYY"
                value={activeSession?.diagnosis.followUpDate || ''}
                onChange={e => {
                  updateDiagnosis({ followUpDate: e.target.value });
                  syncFollowUpToCallList({ followUpDate: e.target.value });
                }}
                style={{ fontWeight: 700, fontSize: 13, color: '#036d92', fontFamily: 'monospace' }}
              />
            </div>

            <div>
              <label style={{ fontSize: 11.5, fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.4px', display: 'block', marginBottom: 4 }}>
                Purpose of Follow-Up
              </label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g., Check clinical response, next laser session, review lab reports..."
                value={activeSession?.diagnosis.followUpPurpose || ''}
                onChange={e => {
                  updateDiagnosis({ followUpPurpose: e.target.value });
                  syncFollowUpToCallList({ followUpPurpose: e.target.value });
                }}
                style={{ fontSize: 12.5 }}
              />
            </div>
          </div>
        </div>

        {/* CARD 3: Patient Review Link (Auto-Fetched Registered Mobile) */}
        <div style={{
          background: '#FFFFFF',
          borderRadius: 10,
          border: '1px solid #E2E8F0',
          padding: 18,
          boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            marginBottom: 14,
            borderBottom: '1.5px solid #F1F5F9',
            paddingBottom: 10
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 28, height: 28, borderRadius: 6, background: '#FEF3C7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Star size={16} color="#D97706" />
              </div>
              <div style={{ fontSize: 14, fontWeight: 800, color: '#0F172A' }}>
                Send Patient Review Link
              </div>
            </div>
            {activeSession?.diagnosis.reviewLinkSent && (
              <span style={{
                background: '#ECFDF5',
                color: '#047857',
                border: '1px solid #A7F3D0',
                padding: '3px 10px',
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5
              }}>
                <CheckCircle2 size={13} /> Sent to {cleanDigits ? `+${formattedIntlPhone}` : 'Registered Number'}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 260px' }}>
              <label style={{ fontSize: 11.5, fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.4px', display: 'block', marginBottom: 4 }}>
                Registered Mobile Number
              </label>
              <div style={{ position: 'relative' }}>
                <Phone size={14} color="#036d92" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                <input
                  type="tel"
                  className="form-input"
                  value={reviewMobile}
                  onChange={e => setReviewMobile(e.target.value)}
                  placeholder="Enter 10-digit patient mobile number"
                  style={{ paddingLeft: 32, fontWeight: 800, fontSize: 13, fontFamily: 'monospace', color: '#0F172A' }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleSendReviewLink(reviewMobile)}
              className="btn btn-primary"
              style={{
                background: '#059669',
                borderColor: '#059669',
                fontWeight: 800,
                fontSize: 12.5,
                height: 38,
                padding: '0 18px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              <Send size={14} /> Send Review Link
            </button>
          </div>

          {/* Generated Review Link Preview for That Number */}
          {cleanDigits.length >= 10 && (
            <div style={{
              marginTop: 12,
              padding: '10px 14px',
              borderRadius: 8,
              background: '#F0F9FF',
              border: '1px solid #BAE6FD',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10
            }}>
              <div style={{ minWidth: 0, flex: '1 1 260px' }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: '#0369A1', marginBottom: 2 }}>
                  Review Link for +{formattedIntlPhone} ({patientFullName}):
                </div>
                <a
                  href={generatedReviewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    fontSize: 11.5,
                    fontFamily: 'monospace',
                    color: '#0369A1',
                    textDecoration: 'underline',
                    wordBreak: 'break-all'
                  }}
                >
                  {generatedReviewUrl}
                </a>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => {
                    if (typeof navigator !== 'undefined' && navigator.clipboard) {
                      navigator.clipboard.writeText(generatedReviewUrl).catch(() => {});
                    }
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 2000);
                    addNotification({ type: 'success', message: 'Review link copied to clipboard.' });
                  }}
                  className="btn btn-outline btn-sm"
                  style={{ fontSize: 11.5, fontWeight: 700, background: '#FFFFFF' }}
                >
                  <Copy size={12} /> {copiedLink ? 'Copied ✓' : 'Copy Link'}
                </button>
                {whatsappShareUrl && (
                  <a
                    href={whatsappShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-sm"
                    style={{
                      background: '#16A34A',
                      color: '#FFFFFF',
                      border: 'none',
                      fontSize: 11.5,
                      fontWeight: 800,
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5
                    }}
                  >
                    <ExternalLink size={12} /> WhatsApp
                  </a>
                )}
                {smsShareUrl && (
                  <a
                    href={smsShareUrl}
                    className="btn btn-outline btn-sm"
                    style={{
                      background: '#FFFFFF',
                      borderColor: '#0284C7',
                      color: '#0369A1',
                      fontSize: 11.5,
                      fontWeight: 700,
                      textDecoration: 'none'
                    }}
                  >
                    SMS
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 18px',
          background: '#FFFFFF',
          borderRadius: 10,
          border: '1px solid #CBD5E1',
          boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
          flexWrap: 'wrap',
          gap: 10
        }}>
          <button
            type="button"
            onClick={() => {
              setActiveTab('images');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="btn btn-outline"
            style={{
              background: '#FFFFFF',
              borderColor: '#CBD5E1',
              color: '#475569',
              fontWeight: 700,
              fontSize: 12,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5
            }}
          >
            <ArrowLeft size={14} /> Back (Tab 5: Images)
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleSaveDiagnosisToClinicalRecord}
              className="btn btn-outline"
              style={{
                borderColor: '#059669',
                color: '#059669',
                background: '#FFFFFF',
                fontWeight: 700,
                fontSize: 12.5,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              <Save size={14} /> Save Diagnosis
            </button>

            <button
              type="button"
              onClick={() => {
                handleSaveDiagnosisToClinicalRecord();
                setActiveTab('finalReport');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="btn btn-primary"
              style={{
                background: '#036d92',
                borderColor: '#036d92',
                fontWeight: 800,
                fontSize: 12.5,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              Save &amp; Next (Tab 7: Summary &amp; Finalize) <ArrowRight size={14} />
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
