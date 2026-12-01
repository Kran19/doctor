'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  FileText,
  Printer,
  Copy,
  CheckCircle2,
  AlertCircle,
  Edit3,
  Languages,
  ShieldCheck,
  RotateCcw,
  Sparkles,
  Check,
  ChevronDown,
  ChevronUp,
  Layers,
  Calendar,
  User,
  MapPin,
  Clock,
  Download,
  Eye,
  FileCheck,
  RefreshCw
} from 'lucide-react';

import { TWELVE_CONSENT_TEMPLATES, type ConsentPatientInfo, type ConsentTemplateItem } from '@/data/consentTemplates';
import { fallbackCopyText, printElementA4 } from '@/lib/printUtils';

export { TWELVE_CONSENT_TEMPLATES, type ConsentPatientInfo, type ConsentTemplateItem } from '@/data/consentTemplates';
export { fallbackCopyText, printElementA4 } from '@/lib/printUtils';

interface ProcedureConsentFormProps {
  patient: ConsentPatientInfo;
  onUpdateProcedure?: (updated: {
    procedureName: string;
    bodyPart: string;
    totalSessions?: number;
    date?: string;
  }) => void;
  onPrintRequested?: () => void;
  defaultCollapsed?: boolean;
}

export default function ProcedureConsentForm({
  patient,
  onUpdateProcedure,
  onPrintRequested,
  defaultCollapsed = false
}: ProcedureConsentFormProps) {
  // Collapse / Uncollapse state with client-safe persistence
  const [isCollapsed, setIsCollapsed] = useState<boolean>(defaultCollapsed);

  useEffect(() => {
    if (defaultCollapsed) {
      setIsCollapsed(true);
      return;
    }
    try {
      const saved = localStorage.getItem('medflow_consent_collapsed');
      if (saved !== null) {
        setIsCollapsed(saved === 'true');
      }
    } catch {}
  }, [defaultCollapsed]);

  const toggleCollapse = () => {
    setIsCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem('medflow_consent_collapsed', String(next));
      } catch {}
      return next;
    });
  };
  // 1. Language state: auto-detect from patient profile (default to Gujarati if specified or profile has Gujarati/English)
  const initialLang: 'Gujarati' | 'Hindi' | 'English' = useMemo(() => {
    if (patient.language === 'Gujarati') return 'Gujarati';
    if (patient.language === 'Hindi') return 'Hindi';
    return 'English';
  }, [patient.language]);

  const [selectedLanguage, setSelectedLanguage] = useState<'Gujarati' | 'Hindi' | 'English'>(initialLang);

  // Sync language if patient profile language changes
  useEffect(() => {
    if (patient.language && ['Gujarati', 'Hindi', 'English'].includes(patient.language)) {
      setSelectedLanguage(patient.language as any);
    }
  }, [patient.language]);

  // 2. Automatic matching of consent template based on procedureName
  const matchedTemplateId = useMemo(() => {
    const raw = (patient.procedureName || '').toUpperCase();
    for (const t of TWELVE_CONSENT_TEMPLATES) {
      if (t.keywords.some(kw => raw.includes(kw))) {
        return t.id;
      }
    }
    return 'ct-1'; // Default: Diode Laser Hair Removal
  }, [patient.procedureName]);

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(matchedTemplateId);
  const [manualTemplatePicked, setManualTemplatePicked] = useState<boolean>(false);

  // Whenever procedureName changes from doctor selection in protocol, auto-select matching template
  useEffect(() => {
    if (!manualTemplatePicked) {
      setSelectedTemplateId(matchedTemplateId);
    }
  }, [matchedTemplateId, manualTemplatePicked]);

  const activeTemplate = useMemo(() => {
    return TWELVE_CONSENT_TEMPLATES.find(t => t.id === selectedTemplateId) || TWELVE_CONSENT_TEMPLATES[0];
  }, [selectedTemplateId]);

  // 3. Effective Procedure Name:
  // If doctor customized the procedure name via "Update Procedure Option", use that custom name.
  // Otherwise, ALWAYS strictly use activeTemplate.procedureName so that switching to Lesson 10
  // ALWAYS immediately displays "RADIOFREQUENCY (RF) & ELECTROCAUTERY ABLATION" (never a mismatched procedure)!
  const [customProcedureName, setCustomProcedureName] = useState<string | null>(null);

  const effectiveProcedureName = useMemo(() => {
    if (customProcedureName) {
      return customProcedureName;
    }
    return activeTemplate.procedureName;
  }, [customProcedureName, activeTemplate.procedureName]);

  // 4. Xerox Mode State (Doctor, Reception, Nursing Panel Duplicate)
  const [isXeroxMode, setIsXeroxMode] = useState<boolean>(false);
  const [copySuccessToast, setCopySuccessToast] = useState<string | null>(null);

  // 5. Update Procedure Dialog / Inline Drawer State
  const [showUpdateModal, setShowUpdateModal] = useState<boolean>(false);
  const [editProcedureName, setEditProcedureName] = useState<string>(effectiveProcedureName);
  const [editBodyPart, setEditBodyPart] = useState<string>(patient.bodyPart || 'FACE');
  const [editDate, setEditDate] = useState<string>(patient.date || '2026-03-25');
  const [editIpdNo, setEditIpdNo] = useState<string>(patient.ipdNo || 'IPD-2026-089');

  // Keep local edit states synced if patient or template changes
  useEffect(() => {
    setEditProcedureName(effectiveProcedureName);
    setEditBodyPart(patient.bodyPart || 'FACE');
    setEditDate(patient.date || '2026-03-25');
    if (patient.ipdNo) setEditIpdNo(patient.ipdNo);
  }, [effectiveProcedureName, patient.bodyPart, patient.date, patient.ipdNo]);

  // Handle template selection: syncs template AND updates procedure
  const handleSelectTemplate = (tmplId: string) => {
    setSelectedTemplateId(tmplId);
    setManualTemplatePicked(true);
    setCustomProcedureName(null); // Reset custom override so new template takes immediate effect
    const tmpl = TWELVE_CONSENT_TEMPLATES.find(t => t.id === tmplId);
    if (tmpl) {
      setEditProcedureName(tmpl.procedureName);
      if (onUpdateProcedure) {
        onUpdateProcedure({
          procedureName: tmpl.procedureName,
          bodyPart: patient.bodyPart || 'FACE',
          date: patient.date
        });
      }
      setCopySuccessToast(`✓ Loaded Lesson ${tmpl.templateNo}: "${tmpl.procedureName}" & Synced with Protocol!`);
      setTimeout(() => setCopySuccessToast(null), 3500);
    }
  };

  // Dynamic Token Replacer
  const interpolateTokens = (text: string) => {
    let result = text;
    result = result.replace(/\[Patient Name\]/g, patient.name || 'Ramesh Patel');
    result = result.replace(/\[Age\]/g, String(patient.age || 32));
    result = result.replace(/\[Gender\]/g, patient.gender === 'M' ? 'Male (પુરૂષ)' : patient.gender === 'F' ? 'Female (સ્ત્રી)' : patient.gender || 'M');
    result = result.replace(/\[Place\]/g, patient.place || 'Surat');
    result = result.replace(/\[IPD Number\]/g, editIpdNo || 'IPD-2026-089');
    result = result.replace(/\[MRD Number\]/g, patient.mrdNo || 'MRD-2026-0019');
    result = result.replace(/\[Case Number\]/g, patient.caseNo || 'C004-001-22092026');
    result = result.replace(/\[Procedure Name\]/g, effectiveProcedureName);
    result = result.replace(/\[Body Part\]/g, patient.bodyPart || 'FACE');
    result = result.replace(/\[Date\]/g, patient.date || '25/03/2026');
    result = result.replace(/\[Doctor Name\]/g, patient.doctorName || 'Dr. Raj Valaki, MBBS, MD');
    result = result.replace(/\[Clinic Name\]/g, patient.clinicName || 'MedFlow Multispeciality Clinic & Laser Centre');
    return result;
  };

  // 6. Handle Copy / Xerox to clipboard
  const handleCopyXeroxText = () => {
    const rawConsent = activeTemplate.consentText[selectedLanguage === 'Gujarati' ? 'gujarati' : selectedLanguage === 'Hindi' ? 'hindi' : 'english'];
    const interpolated = interpolateTokens(rawConsent);
    
    const clipText = `=====================================================
[OFFICIAL XEROX / CLINICAL ARCHIVE DUPLICATE - RECEPTION & NURSING COPY]
MEDFLOW MULTISPECIALITY CLINIC & LASER AESTHETICS CENTRE
INFORMED PROCEDURAL CONSENT RECORD (XEROX DUPLICATE)
=====================================================
PATIENT DEMOGRAPHICS:
- Patient Name (નામ): ${patient.name}
- Gender (M/F) & Age: ${patient.gender === 'M' ? 'M (Male / પુરૂષ)' : patient.gender === 'F' ? 'F (Female / સ્ત્રી)' : patient.gender} • ${patient.age} Yrs
- Place / City (સ્થાન): ${patient.place}
- IPD No: ${editIpdNo} | MRD No: ${patient.mrdNo}
- Case No: ${patient.caseNo}
- Procedure (પ્રોસિજરનું નામ): ${effectiveProcedureName}
- Target Area / Body Part: ${patient.bodyPart}
- Date (તારીખ): ${patient.date}
- Attending Doctor (તબીબ): ${patient.doctorName || 'Dr. Raj Valaki, MBBS, MD'}
-----------------------------------------------------
CONSENT TEMPLATE: [Lesson ${activeTemplate.templateNo}/12] ${activeTemplate.title}
LANGUAGE: ${selectedLanguage.toUpperCase()}

CONSENT DECLARATION:
${interpolated}

CLINICAL ARCHIVE RECORD STATUS:
- Verified & Archival Duplicate logged for Doctor, Reception, and Nursing Panel.
- Certified Xerox Copy Date: ${new Date().toLocaleDateString('en-IN')}
=====================================================`;

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(clipText).catch(() => {
          fallbackCopyText(clipText);
        });
      } else {
        fallbackCopyText(clipText);
      }
    } catch {
      fallbackCopyText(clipText);
    }

    setCopySuccessToast('✓ Xerox / Duplicate Copy copied to clipboard! Ready to paste in Reception / Nursing Panel EMR.');
    setTimeout(() => setCopySuccessToast(null), 3500);
  };

  // 7. Handle Print (Direct & Clean A4 Isolated Print via iframe)
  const handlePrintDocument = useCallback((isXerox: boolean = isXeroxMode) => {
    setIsXeroxMode(isXerox);
    setTimeout(() => {
      printElementA4(
        'consent-printable-document',
        isXerox
          ? `MedFlow_Xerox_Duplicate_${patient.caseNo || 'Case'}`
          : `MedFlow_Consent_Form_${patient.caseNo || 'Case'}`
      );
    }, 150);
  }, [isXeroxMode, patient.caseNo]);

  // Global window event listeners to allow parent navigation bars to trigger clean print
  useEffect(() => {
    const handlePrintConsentEvt = () => {
      handlePrintDocument(false);
    };
    const handlePrintXeroxEvt = () => {
      handlePrintDocument(true);
    };

    window.addEventListener('medflow-print-consent', handlePrintConsentEvt);
    window.addEventListener('medflow-print-xerox', handlePrintXeroxEvt);

    return () => {
      window.removeEventListener('medflow-print-consent', handlePrintConsentEvt);
      window.removeEventListener('medflow-print-xerox', handlePrintXeroxEvt);
    };
  }, [handlePrintDocument]);

  // 8. Save updated procedure
  const handleSaveUpdatedProcedure = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomProcedureName(editProcedureName);
    if (onUpdateProcedure) {
      onUpdateProcedure({
        procedureName: editProcedureName,
        bodyPart: editBodyPart,
        date: editDate
      });
    }
    setManualTemplatePicked(true);
    setShowUpdateModal(false);
    setCopySuccessToast(`✓ Procedure updated to "${editProcedureName}" (${editBodyPart}) across Consent & Protocol!`);
    setTimeout(() => setCopySuccessToast(null), 3500);
  };

  return (
    <div
      id="procedure-consent-module"
      style={{
        marginTop: 24,
        marginBottom: 24,
        background: '#FFFFFF',
        borderRadius: 12,
        border: '2px solid #036d92',
        boxShadow: '0 4px 20px rgba(3, 109, 146, 0.1)',
        overflow: 'hidden',
        width: '100%',
        maxWidth: '100%',
        minWidth: 0,
        boxSizing: 'border-box'
      }}
    >
      {/* 1. Header Bar: Title, Procedure Binding Indicator, Language Toggles & Xerox Badge (NO-PRINT) */}
      <div
        className="no-print"
        style={{
          background: isXeroxMode
            ? 'linear-gradient(135deg, #1E293B 0%, #0F172A 100%)'
            : 'linear-gradient(135deg, #036d92 0%, #0284c7 100%)',
          padding: '14px 20px',
          color: '#FFFFFF',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          transition: 'background 0.3s ease'
        }}
      >
        <div
          onClick={toggleCollapse}
          style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', cursor: 'pointer' }}
          title={isCollapsed ? 'Click to expand Consent Form' : 'Click to collapse Consent Form'}
        >
          <div
            style={{
              background: 'rgba(255, 255, 255, 0.2)',
              borderRadius: 8,
              padding: 8,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <FileText size={22} color="#FFFFFF" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 900, fontSize: 16, letterSpacing: '-0.01em' }}>
                {isXeroxMode
                  ? '📑 Official Xerox / Duplicate Consent Record (ઝેરોક્ષ નકલ)'
                  : '📄 Medico-Legal Informed Consent Form (સંમતિ પત્રક)'}
              </span>
              <span
                style={{
                  background: isXeroxMode ? '#F59E0B' : '#10B981',
                  color: '#FFFFFF',
                  fontSize: 10.5,
                  fontWeight: 900,
                  padding: '2px 8px',
                  borderRadius: 12,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4
                }}
              >
                <CheckCircle2 size={12} />
                {isXeroxMode ? 'RECEPTION & NURSING XEROX COPY' : 'AUTO-LINKED TO PROCEDURE'}
              </span>
              <span
                style={{
                  background: 'rgba(255, 255, 255, 0.22)',
                  color: '#FFFFFF',
                  fontSize: 10,
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: 10,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 3
                }}
              >
                {isCollapsed ? <ChevronDown size={11} /> : <ChevronUp size={11} />}
                {isCollapsed ? 'Collapsed' : 'Expanded'}
              </span>
            </div>
            <div style={{ fontSize: 11.5, color: '#E0F2FE', marginTop: 2, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span>Active Procedure: <strong>{effectiveProcedureName}</strong> • Target: <strong>{patient.bodyPart || 'FACE'}</strong></span>
              <span style={{ background: 'rgba(255, 255, 255, 0.22)', padding: '1px 6px', borderRadius: 4, fontSize: 10, fontWeight: 700 }}>
                Master Source: /admin/consent-forms
              </span>
            </div>
          </div>
        </div>

        {/* Right Action Ribbon: Language Switcher, Xerox Toggle, Update Procedure, Collapse Toggle */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {/* Language Switcher */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              background: 'rgba(255, 255, 255, 0.15)',
              borderRadius: 8,
              padding: 3,
              border: '1px solid rgba(255, 255, 255, 0.25)'
            }}
          >
            {(['Gujarati', 'Hindi', 'English'] as const).map(lang => {
              const isSelected = selectedLanguage === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setSelectedLanguage(lang)}
                  style={{
                    background: isSelected ? '#FFFFFF' : 'transparent',
                    color: isSelected ? '#036d92' : '#FFFFFF',
                    border: 'none',
                    borderRadius: 6,
                    padding: '4px 10px',
                    fontSize: 11.5,
                    fontWeight: isSelected ? 900 : 700,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                  title={`Switch to ${lang}`}
                >
                  {lang === 'Gujarati' && '🇬🇺 ગુજરાતી'}
                  {lang === 'Hindi' && '🇮🇳 हिंदी'}
                  {lang === 'English' && '🇬🇧 English'}
                </button>
              );
            })}
          </div>

          {/* Xerox / Duplicate Mode Toggle */}
          <button
            type="button"
            onClick={() => setIsXeroxMode(!isXeroxMode)}
            style={{
              background: isXeroxMode ? '#F59E0B' : 'rgba(255, 255, 255, 0.2)',
              border: isXeroxMode ? '1px solid #D97706' : '1px solid rgba(255, 255, 255, 0.35)',
              color: '#FFFFFF',
              borderRadius: 8,
              padding: '6px 12px',
              fontSize: 11.5,
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5
            }}
            title="Toggle between Original Patient Form and Xerox / Duplicate Copy for Reception & Nursing Desk"
          >
            <Copy size={13} />
            {isXeroxMode ? '✓ Xerox Mode Active' : 'Xerox Option (ઝેરોક્ષ)'}
          </button>

          {/* Update Procedure Button */}
          <button
            type="button"
            onClick={() => setShowUpdateModal(true)}
            style={{
              background: '#FFFFFF',
              border: 'none',
              color: '#036d92',
              borderRadius: 8,
              padding: '6px 12px',
              fontSize: 11.5,
              fontWeight: 900,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              boxShadow: '0 2px 6px rgba(0, 0, 0, 0.1)'
            }}
            title="Update Procedure Name, Target Area, Sessions or IPD No directly in Consent"
          >
            <Edit3 size={13} />
            Update Procedure Option
          </button>

          {/* Collapse / Uncollapse Toggle Button */}
          <button
            type="button"
            onClick={toggleCollapse}
            style={{
              background: isCollapsed ? '#FFFFFF' : 'rgba(255, 255, 255, 0.22)',
              border: isCollapsed ? '1px solid #BAE6FD' : '1px solid rgba(255, 255, 255, 0.35)',
              color: isCollapsed ? '#036d92' : '#FFFFFF',
              borderRadius: 8,
              padding: '6px 14px',
              fontSize: 11.5,
              fontWeight: 900,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              boxShadow: isCollapsed ? '0 2px 8px rgba(0, 0, 0, 0.15)' : 'none',
              transition: 'all 0.2s ease'
            }}
            title={isCollapsed ? 'Expand Consent Form (ખોલો)' : 'Collapse Consent Form (સંકેલો)'}
          >
            {isCollapsed ? (
              <>
                <ChevronDown size={15} />
                <span>Expand (ખોલો)</span>
              </>
            ) : (
              <>
                <ChevronUp size={15} />
                <span>Collapse (સંકેલો)</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Sleek Collapsed Quick Banner Bar (NO-PRINT) */}
      {isCollapsed && (
        <div
          className="no-print"
          onClick={toggleCollapse}
          style={{
            padding: '12px 20px',
            background: 'linear-gradient(90deg, #F0F9FF 0%, #E0F2FE 100%)',
            borderBottom: '1.5px solid #BAE6FD',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            cursor: 'pointer',
            flexWrap: 'wrap',
            gap: 10,
            transition: 'background 0.2s ease'
          }}
          title="Click to expand the full informed consent document"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{
              background: '#0369A1',
              color: '#FFFFFF',
              fontSize: 10.5,
              fontWeight: 900,
              padding: '2px 8px',
              borderRadius: 12
            }}>
              Lesson {activeTemplate.templateNo}/12
            </span>
            <span style={{ fontWeight: 800, fontSize: 13, color: '#0C4A6E' }}>
              {activeTemplate.title}
            </span>
            <span style={{ color: '#94A3B8' }}>•</span>
            <span style={{ fontSize: 11.5, color: '#475569' }}>
              Patient: <strong>{patient.name}</strong> ({patient.gender === 'M' || String(patient.gender).startsWith('M') ? 'M' : patient.gender === 'F' || String(patient.gender).startsWith('F') ? 'F' : patient.gender}, {String(patient.age).replace(/\s*yrs?/i, '')}y)
            </span>
            <span style={{ color: '#94A3B8' }}>•</span>
            <span style={{ fontSize: 11.5, color: '#475569' }}>
              Target: <strong>{patient.bodyPart || 'FACE'}</strong>
            </span>
            <span style={{ color: '#94A3B8' }}>•</span>
            <span style={{ fontSize: 11.5, color: '#475569' }}>
              Language: <strong>{selectedLanguage}</strong>
            </span>
            <span style={{ color: '#94A3B8' }}>•</span>
            <span style={{ fontSize: 11.5, color: '#059669', fontWeight: 700 }}>
              ✓ Legal consent auto-bound to procedure protocol
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#036d92', fontWeight: 800, fontSize: 12 }}>
            <span>Click to Expand Form</span>
            <ChevronDown size={15} />
          </div>
        </div>
      )}

      {/* Collapsible Consent Body */}
      <div
        className={isCollapsed ? 'consent-collapsed-hide' : ''}
        style={isCollapsed ? { display: 'none' } : undefined}
      >

      {/* Toast Notification (NO-PRINT) */}
      {copySuccessToast && (
        <div
          className="no-print"
          style={{
            background: '#ECFDF5',
            borderBottom: '1px solid #A7F3D0',
            color: '#065F46',
            padding: '8px 20px',
            fontSize: 12,
            fontWeight: 800,
            display: 'flex',
            alignItems: 'center',
            gap: 8
          }}
        >
          <CheckCircle2 size={16} color="#059669" />
          <span>{copySuccessToast}</span>
        </div>
      )}

      {/* 2. 12-Template Selector Strip (NO-PRINT) */}
      <div
        className="no-print"
        style={{
          background: '#F8FAFC',
          padding: '12px 18px',
          borderBottom: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Layers size={15} color="#036d92" />
            <span style={{ fontSize: 12, fontWeight: 900, color: '#1E293B' }}>
              Standard Consent Catalog (12 Lessons / Templates):
            </span>
          </div>

          {/* Quick Dropdown */}
          <select
            value={selectedTemplateId}
            onChange={e => handleSelectTemplate(e.target.value)}
            style={{
              padding: '6px 12px',
              borderRadius: 6,
              border: '1.5px solid #036d92',
              fontSize: 12,
              fontWeight: 800,
              color: '#036d92',
              background: '#FFFFFF',
              cursor: 'pointer',
              minWidth: 'min(100%, 280px)',
              maxWidth: '100%'
            }}
          >
            {TWELVE_CONSENT_TEMPLATES.map(t => (
              <option key={t.id} value={t.id}>
                Lesson {t.templateNo}: {t.title}
              </option>
            ))}
          </select>
        </div>

        {/* Selected Template Badge & Sync Button */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>Active Lesson:</span>
          <span
            style={{
              background: '#E0F2FE',
              color: '#0369A1',
              padding: '4px 10px',
              borderRadius: 12,
              fontSize: 11,
              fontWeight: 800,
              border: '1px solid #BAE6FD'
            }}
          >
            Lesson {activeTemplate.templateNo} of 12 • {activeTemplate.title}
          </span>
        </div>
      </div>

      {/* 3. Quick Chips Strip for all 12 templates (NO-PRINT) */}
      <div
        className="no-print"
        style={{
          padding: '8px 18px',
          background: '#F1F5F9',
          borderBottom: '1px solid #E2E8F0',
          display: 'flex',
          gap: 6,
          overflowX: 'auto',
          alignItems: 'center'
        }}
      >
        <span style={{ fontSize: 10.5, fontWeight: 800, color: '#64748B', flexShrink: 0 }}>
          Quick Lessons Switcher:
        </span>
        {TWELVE_CONSENT_TEMPLATES.map(tmpl => {
          const isCurrent = tmpl.id === selectedTemplateId;
          return (
            <button
              key={tmpl.id}
              type="button"
              onClick={() => handleSelectTemplate(tmpl.id)}
              style={{
                flexShrink: 0,
                background: isCurrent ? '#036d92' : '#FFFFFF',
                color: isCurrent ? '#FFFFFF' : '#334155',
                border: isCurrent ? '1px solid #036d92' : '1px solid #CBD5E1',
                borderRadius: 14,
                padding: '3px 10px',
                fontSize: 10.5,
                fontWeight: isCurrent ? 900 : 700,
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              title={tmpl.title}
            >
              {tmpl.templateNo}. {tmpl.title.split(' ')[0]} {tmpl.title.split(' ')[1] || ''}
            </button>
          );
        })}
      </div>

      {/* 4. MAIN CONSENT DOCUMENT SHEET (Paper Layout — PRINT TARGET #consent-printable-document) */}
      <div
        id="consent-printable-document"
        className="printable-document"
        style={{ padding: 'clamp(14px, 2.5vw, 24px) clamp(12px, 3vw, 28px)', background: '#FFFFFF', position: 'relative' }}
      >
        {/* Xerox / Duplicate Watermark Stamp */}
        {isXeroxMode && (
          <div
            style={{
              position: 'absolute',
              top: 24,
              right: 28,
              border: '3px dashed #DC2626',
              padding: '8px 14px',
              borderRadius: 8,
              color: '#DC2626',
              transform: 'rotate(-4deg)',
              background: 'rgba(254, 242, 242, 0.95)',
              zIndex: 10,
              boxShadow: '0 2px 10px rgba(220, 38, 38, 0.15)'
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              ★ OFFICIAL XEROX COPY (ઝેરોક્ષ નકલ) ★
            </div>
            <div style={{ fontSize: 9.5, fontWeight: 800, textAlign: 'center', marginTop: 2 }}>
              RECEPTION &amp; NURSING ARCHIVE DUPLICATE
            </div>
            <div style={{ fontSize: 8.5, textAlign: 'center', color: '#991B1B' }}>
              Stamp ID: XR-{patient.caseNo}-{Date.now().toString().slice(-4)}
            </div>
          </div>
        )}

        {/* Hospital Branding Header */}
        <div
          style={{
            borderBottom: '2px solid #0F172A',
            paddingBottom: 14,
            marginBottom: 16,
            textAlign: 'center'
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 900, letterSpacing: '0.12em', color: '#036d92' }}>
            MEDFLOW MULTISPECIALITY CLINIC &amp; LASER AESTHETICS CENTRE
          </div>
          <h2
            style={{
              fontSize: 18,
              fontWeight: 900,
              color: isXeroxMode ? '#0F172A' : '#036d92',
              marginTop: 4,
              marginBottom: 4,
              letterSpacing: '-0.01em'
            }}
          >
            {selectedLanguage === 'Gujarati' && (
              <>
                દર્દી પ્રક્રિયા સંમતિ પત્રક – {activeTemplate.gujaratiTitle.toUpperCase()}
                {isXeroxMode && ' [ઝેરોક્ષ / ડુપ્લીકેટ નકલ]'}
              </>
            )}
            {selectedLanguage === 'Hindi' && (
              <>
                मरीज प्रक्रिया सहमति पत्र – {activeTemplate.hindiTitle.toUpperCase()}
                {isXeroxMode && ' [फोटोकॉपी / डुप्लीकेट प्रति]'}
              </>
            )}
            {selectedLanguage === 'English' && (
              <>
                PATIENT INFORMED CONSENT FORM – {activeTemplate.title.toUpperCase()}
                {isXeroxMode && ' [OFFICIAL XEROX DUPLICATE]'}
              </>
            )}
          </h2>
          <div style={{ fontSize: 11, color: '#64748B' }}>
            Plot 42, Ellis Bridge Medical Enclave, Ahmedabad, Gujarat • Helpline: +91 79 4900 1200 • NABH Accredited OPD
          </div>
        </div>

        {/* 5. PATIENT DEMOGRAPHICS MATRIX (Auto-Populated) */}
        <div
          style={{
            background: isXeroxMode ? '#F1F5F9' : '#F8FAFC',
            border: isXeroxMode ? '1.5px solid #94A3B8' : '1.5px solid #BAE6FD',
            borderRadius: 8,
            padding: '12px 16px',
            marginBottom: 18
          }}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))',
              gap: '10px 16px',
              fontSize: 12
            }}
          >
            <div>
              <span style={{ color: '#64748B', fontWeight: 700, fontSize: 11 }}>Patient Name (નામ):</span>
              <div style={{ fontWeight: 900, color: '#0F172A', fontSize: 13 }}>
                {patient.name || 'harsh prajapati'}
              </div>
            </div>

            <div>
              <span style={{ color: '#64748B', fontWeight: 700, fontSize: 11 }}>M/F (લિંગ) &amp; Age (ઉમર):</span>
              <div style={{ fontWeight: 900, color: '#0F172A' }}>
                {patient.gender === 'M' ? 'M (Male / પુરૂષ)' : patient.gender === 'F' ? 'F (Female / સ્ત્રી)' : patient.gender} • {String(patient.age).replace(/\s*yrs/i, '')} Yrs
              </div>
            </div>

            <div>
              <span style={{ color: '#64748B', fontWeight: 700, fontSize: 11 }}>Place (સ્થાન):</span>
              <div style={{ fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 4 }}>
                <MapPin size={12} color="#036d92" />
                {patient.place || 'Surat'}
              </div>
            </div>

            <div>
              <span style={{ color: '#64748B', fontWeight: 700, fontSize: 11 }}>IPD No:</span>
              <div style={{ fontWeight: 900, color: '#036d92', fontFamily: 'monospace' }}>
                {editIpdNo || 'IPD-2026-089'}
              </div>
            </div>

            <div>
              <span style={{ color: '#64748B', fontWeight: 700, fontSize: 11 }}>MRD No:</span>
              <div style={{ fontWeight: 900, color: '#0F172A', fontFamily: 'monospace' }}>
                {patient.mrdNo || 'MRD-2026-0001'}
              </div>
            </div>

            <div>
              <span style={{ color: '#64748B', fontWeight: 700, fontSize: 11 }}>Case No:</span>
              <div style={{ fontWeight: 800, color: '#0F172A', fontFamily: 'monospace' }}>
                {patient.caseNo || 'C005-001-23092026'}
              </div>
            </div>

            <div>
              <span style={{ color: '#64748B', fontWeight: 700, fontSize: 11 }}>Procedure (પ્રોસિજરનું નામ):</span>
              <div style={{ fontWeight: 900, color: '#036d92' }}>
                {effectiveProcedureName}
              </div>
            </div>

            <div>
              <span style={{ color: '#64748B', fontWeight: 700, fontSize: 11 }}>Target Area / Body Part:</span>
              <div style={{ fontWeight: 900, color: '#059669' }}>
                {patient.bodyPart || 'FACE'}
              </div>
            </div>

            <div>
              <span style={{ color: '#64748B', fontWeight: 700, fontSize: 11 }}>Date (તારીખ):</span>
              <div style={{ fontWeight: 900, color: '#0F172A', fontFamily: 'monospace' }}>
                {patient.date || '2026-03-25'}
              </div>
            </div>

            <div>
              <span style={{ color: '#64748B', fontWeight: 700, fontSize: 11 }}>Attending Doctor (તબીબ):</span>
              <div style={{ fontWeight: 900, color: '#0F172A' }}>
                {patient.doctorName || 'Dr. Raj Valaki, MBBS, MD (Dermatology)'}
              </div>
            </div>
          </div>
        </div>

        {/* 6. Legal & Clinical Consent Declaration Body */}
        <div
          style={{
            fontSize: 13.5,
            lineHeight: 1.8,
            color: '#1E293B',
            background: isXeroxMode ? '#F8FAFC' : '#F0F9FF',
            border: isXeroxMode ? '1px solid #CBD5E1' : '1px solid #BAE6FD',
            borderRadius: 8,
            padding: '18px 22px',
            marginBottom: 18
          }}
        >
          <div style={{ fontWeight: 800, color: '#036d92', fontSize: 12.5, marginBottom: 8, textTransform: 'uppercase' }}>
            {selectedLanguage === 'Gujarati' && 'સંમતિ અને અધિકૃતતાનું ઘોષણાપત્ર (Declaration of Informed Consent)'}
            {selectedLanguage === 'Hindi' && 'सहमति एवं अधिकृतता घोषणा (Declaration of Informed Consent)'}
            {selectedLanguage === 'English' && 'Voluntary Patient Declaration & Procedure Authorization'}
          </div>

          <p style={{ margin: 0, fontWeight: 600 }}>
            {interpolateTokens(
              activeTemplate.consentText[
                selectedLanguage === 'Gujarati' ? 'gujarati' : selectedLanguage === 'Hindi' ? 'hindi' : 'english'
              ]
            )}
          </p>

          <p style={{ marginTop: 10, marginBottom: 0, fontSize: 11.5, color: '#64748B' }}>
            * This informed consent remains legally binding for all sessions prescribed under Case #{patient.caseNo} unless revoked in writing.
          </p>
        </div>

        {/* 7. Clinical Disclosures: Risks & Post-Care Instructions */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 16, marginBottom: 24 }}>
          {/* Left: Anticipated Side Effects & Risks */}
          <div
            style={{
              background: '#FFFBEB',
              border: '1px solid #FDE68A',
              borderRadius: 8,
              padding: '12px 16px'
            }}
          >
            <div
              style={{
                fontWeight: 800,
                fontSize: 12,
                color: '#92400E',
                marginBottom: 6,
                display: 'flex',
                alignItems: 'center',
                gap: 5
              }}
            >
              <AlertCircle size={14} color="#D97706" />
              <span>
                {selectedLanguage === 'Gujarati' && 'સંભવિત આડઅસર અને જોખમો (Risks & Disclosures)'}
                {selectedLanguage === 'Hindi' && 'संभावित जोखिम और दुष्प्रभाव (Risks & Disclosures)'}
                {selectedLanguage === 'English' && 'Anticipated Side Effects & Clinical Risks'}
              </span>
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 11.5, color: '#78350F', lineHeight: 1.6 }}>
              {activeTemplate.risksAndComplications[
                selectedLanguage === 'Gujarati' ? 'gujarati' : selectedLanguage === 'Hindi' ? 'hindi' : 'english'
              ].map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>

          {/* Right: Post-Procedure Precautions & Care */}
          <div
            style={{
              background: '#ECFDF5',
              border: '1px solid #A7F3D0',
              borderRadius: 8,
              padding: '12px 16px'
            }}
          >
            <div
              style={{
                fontWeight: 800,
                fontSize: 12,
                color: '#065F46',
                marginBottom: 6,
                display: 'flex',
                alignItems: 'center',
                gap: 5
              }}
            >
              <ShieldCheck size={14} color="#059669" />
              <span>
                {selectedLanguage === 'Gujarati' && 'પ્રક્રિયા પછીની કાળજી (Post-Care Instructions)'}
                {selectedLanguage === 'Hindi' && 'उपचार उपरांत सावधानियां (Post-Care Instructions)'}
                {selectedLanguage === 'English' && 'Mandatory Home Care & Precautions'}
              </span>
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 11.5, color: '#064E3B', lineHeight: 1.6 }}>
              {activeTemplate.postCareInstructions[
                selectedLanguage === 'Gujarati' ? 'gujarati' : selectedLanguage === 'Hindi' ? 'hindi' : 'english'
              ].map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* 8. Signature Blocks */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))',
            gap: 24,
            paddingTop: 16,
            borderTop: '2px solid #E2E8F0'
          }}
        >
          {/* Patient Signature */}
          <div>
            <div style={{ borderBottom: '1.5px solid #0F172A', height: 38, marginBottom: 6 }} />
            <div style={{ fontWeight: 800, fontSize: 12, color: '#0F172A' }}>
              Patient / Legal Guardian
            </div>
            <div style={{ fontSize: 10.5, color: '#64748B' }}>
              Name: {patient.name || 'harsh prajapati'} (Sign / અંગૂઠો)
            </div>
          </div>

          {/* Attending Physician Signature */}
          <div>
            <div style={{ borderBottom: '1.5px solid #0F172A', height: 38, marginBottom: 6 }} />
            <div style={{ fontWeight: 800, fontSize: 12, color: '#0F172A' }}>
              Attending Physician
            </div>
            <div style={{ fontSize: 10.5, color: '#64748B' }}>
              {patient.doctorName || 'Dr. Raj Valaki, MBBS, MD (Dermatology)'} (Reg: {patient.doctorName?.includes('Arvind') ? 'G-38910' : 'G-34891'})
            </div>
          </div>

          {/* Nursing / Reception Witness Signature */}
          <div>
            <div style={{ borderBottom: '1.5px solid #0F172A', height: 38, marginBottom: 6 }} />
            <div style={{ fontWeight: 800, fontSize: 12, color: '#0F172A' }}>
              Clinical Witness / Nurse
            </div>
            <div style={{ fontSize: 10.5, color: '#64748B' }}>
              Sister Rekha / Front Desk Officer (MedFlow)
            </div>
          </div>
        </div>
      </div>

      {/* 9. BOTTOM ACTION TOOLBAR: Print, Xerox, Clipboard Copy, Show All Print (NO-PRINT) */}
      <div
        className="no-print"
        style={{
          background: '#F8FAFC',
          borderTop: '1px solid #E2E8F0',
          padding: '12px 20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            style={{
              background: '#DCFCE7',
              color: '#15803D',
              border: '1px solid #86EFAC',
              borderRadius: 6,
              padding: '4px 10px',
              fontSize: 11.5,
              fontWeight: 800,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5
            }}
          >
            <CheckCircle2 size={14} />
            Consent Form Logged in EMR ✓
          </span>
          <span style={{ fontSize: 11, color: '#64748B' }}>
            Language: <strong>{selectedLanguage}</strong> • Template #{activeTemplate.templateNo}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {/* Copy Xerox Text */}
          <button
            type="button"
            onClick={handleCopyXeroxText}
            style={{
              background: '#FFFFFF',
              border: '1px solid #CBD5E1',
              color: '#334155',
              padding: '7px 14px',
              borderRadius: 7,
              fontSize: 12,
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6
            }}
            title="Copy Xerox / Duplicate text to clipboard for Reception / Nursing records"
          >
            <Copy size={14} />
            Copy Xerox to Clipboard
          </button>

          {/* Print Xerox Button */}
          <button
            type="button"
            onClick={() => handlePrintDocument(true)}
            style={{
              background: '#F59E0B',
              border: 'none',
              color: '#FFFFFF',
              padding: '7px 14px',
              borderRadius: 7,
              fontSize: 12,
              fontWeight: 900,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              boxShadow: '0 2px 6px rgba(245, 158, 11, 0.3)'
            }}
            title="Print Xerox / Duplicate Copy with official hospital duplicate stamp"
          >
            <Printer size={14} />
            Print Xerox Copy (ઝેરોક્ષ પ્રિન્ટ)
          </button>

          {/* Print Original Consent Button */}
          <button
            type="button"
            onClick={() => handlePrintDocument(false)}
            style={{
              background: '#036d92',
              border: 'none',
              color: '#FFFFFF',
              padding: '7px 16px',
              borderRadius: 7,
              fontSize: 12,
              fontWeight: 900,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              boxShadow: '0 2px 8px rgba(3, 109, 146, 0.3)'
            }}
            title="Print original official Patient Consent Form"
          >
            <Printer size={14} />
            Print Consent Form (ઓરિજિનલ પ્રિન્ટ)
          </button>

          {/* Show All Print Options */}
          {onPrintRequested && (
            <button
              type="button"
              onClick={onPrintRequested}
              style={{
                background: 'linear-gradient(135deg, #059669 0%, #10B981 100%)',
                border: 'none',
                color: '#FFFFFF',
                padding: '7px 16px',
                borderRadius: 7,
                fontSize: 12,
                fontWeight: 900,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                boxShadow: '0 2px 8px rgba(16, 185, 129, 0.35)'
              }}
              title="Open Print Center: Consent Forms, Xerox Duplicate, 22-Col Protocol Sheet, and Patient Instructions"
            >
              <Printer size={14} />
              🖨️ Show All Print
            </button>
          )}
        </div>
      </div>
    </div>

      {/* 10. UPDATE PROCEDURE MODAL (Doctor can update procedure details directly) */}
      {showUpdateModal && (
        <div
          className="no-print"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: 16,
            backdropFilter: 'blur(3px)'
          }}
        >
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: 12,
              maxWidth: 560,
              width: '95vw',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.25)',
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                background: 'linear-gradient(135deg, #036d92 0%, #0284c7 100%)',
                color: '#FFFFFF',
                padding: '14px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Edit3 size={18} />
                <span style={{ fontWeight: 900, fontSize: 15 }}>
                  Update Procedure Details (પ્રોસિજર સુધારો)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowUpdateModal(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#FFFFFF',
                  fontSize: 18,
                  cursor: 'pointer',
                  fontWeight: 900
                }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveUpdatedProcedure} style={{ padding: '20px 24px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {/* Procedure Name */}
                <div>
                  <label style={{ display: 'block', fontWeight: 800, fontSize: 12, color: '#334155', marginBottom: 5 }}>
                    Procedure Name (પ્રોસિજરનું નામ) *
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    value={editProcedureName}
                    onChange={e => setEditProcedureName(e.target.value)}
                    list="consent-procedure-options"
                    placeholder="e.g. HAIR REMOVAL - DIODE"
                    style={{ height: 38, fontSize: 13, fontWeight: 700 }}
                    required
                  />
                  <datalist id="consent-procedure-options">
                    <option value="HAIR REMOVAL - DIODE" />
                    <option value="CHEMICAL PEEL (GLYCOLIC)" />
                    <option value="CO2 FRACTIONAL LASER" />
                    <option value="Q-SWITCH Nd:YAG LASER" />
                    <option value="PRP SCALP REJUVENATION" />
                    <option value="MICRONEEDLING DERMA ROLLER" />
                    <option value="HYDRAFACIAL & MEDICAL FACIAL" />
                    <option value="BOTOX & NEUROMODULATOR" />
                    <option value="DERMAL FILLERS (HA)" />
                    <option value="RADIOFREQUENCY (RF) & ELECTROCAUTERY" />
                    <option value="MINOR OPD SURGICAL EXCISION & BIOPSY" />
                    <option value="MESOTHERAPY & INTRALESIONAL" />
                  </datalist>
                </div>

                {/* Target Body Part & Date */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 12 }}>
                  <div>
                    <label style={{ display: 'block', fontWeight: 800, fontSize: 12, color: '#334155', marginBottom: 5 }}>
                      Target Body Part (શરીરનો ભાગ) *
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      value={editBodyPart}
                      onChange={e => setEditBodyPart(e.target.value)}
                      placeholder="e.g. FACE, FULL FACE, UNDERARMS"
                      style={{ height: 38, fontSize: 12.5, fontWeight: 700 }}
                      required
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontWeight: 800, fontSize: 12, color: '#334155', marginBottom: 5 }}>
                      Procedure Date (તારીખ) *
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      value={editDate}
                      onChange={e => setEditDate(e.target.value)}
                      placeholder="YYYY-MM-DD or DD/MM/YYYY"
                      style={{ height: 38, fontSize: 12.5, fontWeight: 700, fontFamily: 'monospace' }}
                      required
                    />
                  </div>
                </div>

                {/* IPD No */}
                <div>
                  <label style={{ display: 'block', fontWeight: 800, fontSize: 12, color: '#334155', marginBottom: 5 }}>
                    IPD No / Admission Identifier
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    value={editIpdNo}
                    onChange={e => setEditIpdNo(e.target.value)}
                    placeholder="e.g. IPD-2026-089"
                    style={{ height: 38, fontSize: 12.5, fontWeight: 700, fontFamily: 'monospace' }}
                  />
                </div>

                <div
                  style={{
                    background: '#EFF6FF',
                    border: '1px solid #BFDBFE',
                    borderRadius: 8,
                    padding: '8px 12px',
                    fontSize: 11.5,
                    color: '#1E40AF',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                >
                  <Sparkles size={14} />
                  <span>
                    Saving automatically updates the Consent Form, regenerates demographics, and syncs with the Tab 4 Procedure Protocol schedule.
                  </span>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: 10,
                  marginTop: 20,
                  paddingTop: 14,
                  borderTop: '1px solid #E2E8F0'
                }}
              >
                <button
                  type="button"
                  onClick={() => setShowUpdateModal(false)}
                  style={{
                    background: '#FFFFFF',
                    border: '1px solid #CBD5E1',
                    color: '#475569',
                    padding: '8px 16px',
                    borderRadius: 7,
                    fontWeight: 700,
                    fontSize: 12,
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{
                    background: '#036d92',
                    border: 'none',
                    color: '#FFFFFF',
                    padding: '8px 20px',
                    borderRadius: 7,
                    fontWeight: 900,
                    fontSize: 12.5,
                    cursor: 'pointer',
                    boxShadow: '0 2px 8px rgba(3, 109, 146, 0.3)'
                  }}
                >
                  ✓ Update &amp; Apply Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

