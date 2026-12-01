'use client';
import React from 'react';
import { Printer } from 'lucide-react';
import type { ConsultationSession, Patient, ProcedureExecutionItem } from '@/store';
import type { ConsentTemplateItem } from '@/data/consentTemplates';
import { printElementA4 } from '@/lib/printUtils';

export interface ProcedurePrintCenterModalProps {
  patient: Patient;
  caseId: string;
  activeSession: ConsultationSession | null;
  uniqueProcedures: ProcedureExecutionItem[];
  activeModalTemplate: ConsentTemplateItem;
  protocolForm: any;
  consentIpdNumber: string;
  printModalActiveTab: 'consent' | 'xerox' | 'protocol' | 'homecare';
  setPrintModalActiveTab: (tab: 'consent' | 'xerox' | 'protocol' | 'homecare') => void;
  interpolateModalTokens: (text: string) => string;
  onClose: () => void;
}

export default function ProcedurePrintCenterModal({
  patient,
  caseId,
  activeSession,
  uniqueProcedures,
  activeModalTemplate,
  protocolForm,
  consentIpdNumber,
  printModalActiveTab,
  setPrintModalActiveTab,
  interpolateModalTokens,
  onClose,
}: ProcedurePrintCenterModalProps) {
  return (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: 20,
            backdropFilter: 'blur(4px)'
          }}
        >
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: 14,
              maxWidth: 960,
              width: '100%',
              maxHeight: '92vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
              overflow: 'hidden'
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                background: 'linear-gradient(135deg, #036d92 0%, #0284c7 100%)',
                color: '#FFFFFF',
                padding: '16px 24px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Printer size={22} />
                  <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900, color: '#FFFFFF' }}>
                    Clinical Procedure Print &amp; Documentation Center
                  </h3>
                  <span
                    style={{
                      background: 'rgba(255, 255, 255, 0.2)',
                      padding: '2px 8px',
                      borderRadius: 12,
                      fontSize: 11,
                      fontWeight: 800
                    }}
                  >
                    4 Print Formats Available
                  </span>
                </div>
                <div style={{ fontSize: 12, color: '#E0F2FE', marginTop: 4 }}>
                  Patient: <strong>{patient.firstName} {patient.lastName}</strong> ({patient.mrdNumber}) • Case: <strong>{caseId}</strong> • Procedure: <strong>{protocolForm.procedureName || 'HAIR REMOVAL - DIODE'}</strong>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                style={{
                  background: 'rgba(255, 255, 255, 0.15)',
                  border: 'none',
                  color: '#FFFFFF',
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  cursor: 'pointer',
                  fontSize: 16,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 900
                }}
              >
                ✕
              </button>
            </div>

            {/* Modal Sub-navigation Bar */}
            <div
              style={{
                background: '#F1F5F9',
                borderBottom: '1px solid #CBD5E1',
                padding: '8px 20px',
                display: 'flex',
                gap: 8,
                overflowX: 'auto'
              }}
            >
              {[
                { key: 'consent', label: '📄 1. Official Informed Consent (ઓરિજિનલ)', badge: 'Patient Copy' },
                { key: 'xerox', label: '📑 2. Xerox / Reception Copy (ઝેરોક્ષ)', badge: 'Official Archive' },
                { key: 'protocol', label: '⚡ 3. 22-Col Treatment Protocol & Laser Log', badge: 'Technical Sheet' },
                { key: 'homecare', label: '🛡️ 4. Pre & Post Care Instructions', badge: 'Patient Handout' }
              ].map(t => {
                const isActive = printModalActiveTab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setPrintModalActiveTab(t.key as any)}
                    style={{
                      background: isActive ? '#036d92' : '#FFFFFF',
                      color: isActive ? '#FFFFFF' : '#334155',
                      border: isActive ? '1px solid #036d92' : '1px solid #CBD5E1',
                      borderRadius: 8,
                      padding: '7px 14px',
                      fontSize: 12,
                      fontWeight: isActive ? 900 : 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      whiteSpace: 'nowrap',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <span>{t.label}</span>
                    <span
                      style={{
                        fontSize: 9.5,
                        padding: '1px 6px',
                        borderRadius: 10,
                        background: isActive ? 'rgba(255,255,255,0.25)' : '#F1F5F9',
                        color: isActive ? '#FFFFFF' : '#64748B',
                        fontWeight: 800
                      }}
                    >
                      {t.badge}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Modal Body / Document Preview Area */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '24px 28px', background: '#F8FAFC' }}>
              {/* Tab 1: Official Informed Consent Form */}
              {printModalActiveTab === 'consent' && (
                <div
                  id="print-area-consent"
                  style={{
                    background: '#FFFFFF',
                    padding: '28px 32px',
                    borderRadius: 10,
                    border: '1px solid #CBD5E1',
                    boxShadow: '0 4px 16px rgba(0,0,0,0.06)',
                    lineHeight: 1.6
                  }}
                >
                  {/* Clinic Header */}
                  <div style={{ textAlign: 'center', borderBottom: '2px solid #0F172A', paddingBottom: 14, marginBottom: 16 }}>
                    <div style={{ fontSize: 11.5, fontWeight: 900, color: '#036d92', letterSpacing: '0.12em' }}>
                      MEDFLOW MULTISPECIALITY CLINIC &amp; LASER AESTHETICS CENTRE
                    </div>
                    <h2 style={{ fontSize: 17, fontWeight: 900, margin: '4px 0', color: '#0F172A' }}>
                      PATIENT INFORMED CONSENT FORM – {activeModalTemplate.title.toUpperCase()}
                    </h2>
                    <div style={{ fontSize: 11, color: '#64748B' }}>
                      Plot 42, Ellis Bridge Medical Enclave, Ahmedabad, Gujarat • Helpline: +91 79 4900 1200 • NABH Accredited OPD
                    </div>
                  </div>

                  {/* Demographics Matrix */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                      gap: '10px 16px',
                      background: '#F0F9FF',
                      padding: '14px 18px',
                      borderRadius: 8,
                      border: '1.5px solid #BAE6FD',
                      fontSize: 12,
                      marginBottom: 18
                    }}
                  >
                    <div><span style={{ color: '#64748B', fontWeight: 700 }}>Patient Name (નામ):</span> <div style={{ fontWeight: 900, color: '#0F172A', fontSize: 13 }}>{patient.firstName} {patient.lastName}</div></div>
                    <div><span style={{ color: '#64748B', fontWeight: 700 }}>M/F (લિંગ) &amp; Age (ઉમર):</span> <div style={{ fontWeight: 900, color: '#0F172A' }}>{patient.gender === 'M' ? 'M (Male / પુરૂષ)' : 'F (Female / સ્ત્રી)'} • {patient.age || 21} Yrs</div></div>
                    <div><span style={{ color: '#64748B', fontWeight: 700 }}>Place (સ્થાન):</span> <div style={{ fontWeight: 900, color: '#0F172A' }}>{patient.city || 'Surat'}</div></div>
                    <div><span style={{ color: '#64748B', fontWeight: 700 }}>IPD No:</span> <div style={{ fontWeight: 900, color: '#036d92', fontFamily: 'monospace' }}>{consentIpdNumber || 'IPD-2026-089'}</div></div>
                    <div><span style={{ color: '#64748B', fontWeight: 700 }}>MRD No:</span> <div style={{ fontWeight: 900, color: '#0F172A', fontFamily: 'monospace' }}>{patient.mrdNumber || 'MRD-2026-0001'}</div></div>
                    <div><span style={{ color: '#64748B', fontWeight: 700 }}>Case No:</span> <div style={{ fontWeight: 900, color: '#0F172A', fontFamily: 'monospace' }}>{caseId}</div></div>
                    <div><span style={{ color: '#64748B', fontWeight: 700 }}>Procedure (પ્રોસિજરનું નામ):</span> <div style={{ fontWeight: 900, color: '#036d92' }}>{activeModalTemplate.procedureName}</div></div>
                    <div><span style={{ color: '#64748B', fontWeight: 700 }}>Target Area / Body Part:</span> <div style={{ fontWeight: 900, color: '#059669' }}>{protocolForm.bodyPart || 'FACE'}</div></div>
                    <div><span style={{ color: '#64748B', fontWeight: 700 }}>Date (તારીખ):</span> <div style={{ fontWeight: 900, color: '#0F172A', fontFamily: 'monospace' }}>{protocolForm.startDate || '2026-03-25'}</div></div>
                    <div><span style={{ color: '#64748B', fontWeight: 700 }}>Attending Doctor (તબીબ):</span> <div style={{ fontWeight: 900, color: '#0F172A' }}>Dr. Raj Valaki, MBBS, MD (Dermatology)</div></div>
                  </div>

                  {/* Declaration Body */}
                  <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '16px 20px', marginBottom: 18 }}>
                    <div style={{ fontWeight: 900, color: '#036d92', fontSize: 12.5, marginBottom: 6, textTransform: 'uppercase' }}>
                      Voluntary Patient Declaration &amp; Procedure Authorization (સંમતિ અને અધિકૃતતાનું ઘોષણાપત્ર)
                    </div>
                    <p style={{ margin: 0, fontSize: 13, lineHeight: 1.8, fontWeight: 600, color: '#1E293B' }}>
                      {interpolateModalTokens(activeModalTemplate.consentText.english)}
                    </p>
                    <p style={{ marginTop: 8, marginBottom: 0, fontSize: 12.5, lineHeight: 1.7, color: '#334155' }}>
                      {interpolateModalTokens(activeModalTemplate.consentText.gujarati)}
                    </p>
                    <div style={{ marginTop: 10, fontSize: 11, color: '#64748B' }}>
                      * This informed consent remains legally binding for all sessions prescribed under Case #{caseId} unless revoked in writing.
                    </div>
                  </div>

                  {/* Risks & Precautions Side by Side */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 }}>
                    <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 8, padding: '12px 16px' }}>
                      <div style={{ fontWeight: 800, fontSize: 12, color: '#92400E', marginBottom: 6 }}>
                        ⚠️ Anticipated Side Effects &amp; Clinical Risks (સંભવિત આડઅસર અને જોખમો)
                      </div>
                      <ul style={{ margin: 0, paddingLeft: 18, fontSize: 11.5, color: '#78350F', lineHeight: 1.6 }}>
                        {activeModalTemplate.risksAndComplications.english.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>

                    <div style={{ background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: 8, padding: '12px 16px' }}>
                      <div style={{ fontWeight: 800, fontSize: 12, color: '#065F46', marginBottom: 6 }}>
                        🛡️ Mandatory Home Care &amp; Precautions (પ્રક્રિયા પછીની કાળજી)
                      </div>
                      <ul style={{ margin: 0, paddingLeft: 18, fontSize: 11.5, color: '#064E3B', lineHeight: 1.6 }}>
                        {activeModalTemplate.postCareInstructions.english.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Signature Blocks */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 24, paddingTop: 18, borderTop: '2px solid #E2E8F0' }}>
                    <div>
                      <div style={{ borderBottom: '1.5px solid #0F172A', height: 36, marginBottom: 6 }} />
                      <div style={{ fontWeight: 800, fontSize: 11.5, color: '#0F172A' }}>Patient / Legal Guardian</div>
                      <div style={{ fontSize: 10.5, color: '#64748B' }}>Name: {patient.firstName} {patient.lastName} (Sign / અંગૂઠો)</div>
                    </div>
                    <div>
                      <div style={{ borderBottom: '1.5px solid #0F172A', height: 36, marginBottom: 6 }} />
                      <div style={{ fontWeight: 800, fontSize: 11.5, color: '#0F172A' }}>Attending Physician</div>
                      <div style={{ fontSize: 10.5, color: '#64748B' }}>Dr. Raj Valaki, MBBS, MD (Dermatology) (Reg: G-34891)</div>
                    </div>
                    <div>
                      <div style={{ borderBottom: '1.5px solid #0F172A', height: 36, marginBottom: 6 }} />
                      <div style={{ fontWeight: 800, fontSize: 11.5, color: '#0F172A' }}>Clinical Witness / Nurse</div>
                      <div style={{ fontSize: 10.5, color: '#64748B' }}>Sister Rekha / Front Desk Officer (MedFlow)</div>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: Xerox / Reception Copy */}
              {printModalActiveTab === 'xerox' && (
                <div
                  id="print-area-xerox"
                  style={{
                    background: '#FFFFFF',
                    padding: '28px 32px',
                    borderRadius: 10,
                    border: '2px dashed #94A3B8',
                    position: 'relative',
                    boxShadow: '0 4px 16px rgba(0,0,0,0.06)',
                    lineHeight: 1.6
                  }}
                >
                  {/* Xerox Red Stamp */}
                  <div
                    style={{
                      position: 'absolute',
                      top: 24,
                      right: 28,
                      border: '3px dashed #DC2626',
                      padding: '8px 14px',
                      borderRadius: 8,
                      color: '#DC2626',
                      transform: 'rotate(-3deg)',
                      background: 'rgba(254, 242, 242, 0.95)',
                      zIndex: 10
                    }}
                  >
                    <div style={{ fontSize: 12.5, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      ★ OFFICIAL XEROX COPY (ઝેરોક્ષ નકલ) ★
                    </div>
                    <div style={{ fontSize: 9.5, fontWeight: 800, textAlign: 'center', marginTop: 2 }}>
                      RECEPTION &amp; NURSING ARCHIVE DUPLICATE
                    </div>
                    <div style={{ fontSize: 8.5, textAlign: 'center', color: '#991B1B' }}>
                      Stamp ID: XR-{caseId}-{Date.now().toString().slice(-4)}
                    </div>
                  </div>

                  <div style={{ textAlign: 'center', borderBottom: '2px solid #0F172A', paddingBottom: 14, marginBottom: 16 }}>
                    <div style={{ fontSize: 11.5, fontWeight: 900, color: '#0F172A', letterSpacing: '0.12em' }}>
                      MEDFLOW MULTISPECIALITY CLINIC &amp; LASER AESTHETICS CENTRE
                    </div>
                    <h2 style={{ fontSize: 17, fontWeight: 900, margin: '4px 0', color: '#0F172A' }}>
                      INFORMED PROCEDURAL CONSENT RECORD (XEROX DUPLICATE)
                    </h2>
                    <div style={{ fontSize: 11, color: '#64748B' }}>
                      Certified Official Photocopy Archive for EMR &amp; Legal Filing • Lesson {activeModalTemplate.templateNo} of 12
                    </div>
                  </div>

                  {/* Demographics Matrix */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                      gap: '10px 16px',
                      background: '#F1F5F9',
                      padding: '14px 18px',
                      borderRadius: 8,
                      border: '1.5px solid #CBD5E1',
                      fontSize: 12,
                      marginBottom: 18
                    }}
                  >
                    <div><span style={{ color: '#64748B', fontWeight: 700 }}>Patient Name (નામ):</span> <div style={{ fontWeight: 900, color: '#0F172A', fontSize: 13 }}>{patient.firstName} {patient.lastName}</div></div>
                    <div><span style={{ color: '#64748B', fontWeight: 700 }}>M/F (લિંગ) &amp; Age (ઉમર):</span> <div style={{ fontWeight: 900, color: '#0F172A' }}>{patient.gender === 'M' ? 'M (Male / પુરૂષ)' : 'F (Female / સ્ત્રી)'} • {patient.age || 21} Yrs</div></div>
                    <div><span style={{ color: '#64748B', fontWeight: 700 }}>Place (સ્થાન):</span> <div style={{ fontWeight: 900, color: '#0F172A' }}>{patient.city || 'Surat'}</div></div>
                    <div><span style={{ color: '#64748B', fontWeight: 700 }}>IPD No:</span> <div style={{ fontWeight: 900, color: '#036d92', fontFamily: 'monospace' }}>{consentIpdNumber || 'IPD-2026-089'}</div></div>
                    <div><span style={{ color: '#64748B', fontWeight: 700 }}>MRD No:</span> <div style={{ fontWeight: 900, color: '#0F172A', fontFamily: 'monospace' }}>{patient.mrdNumber || 'MRD-2026-0001'}</div></div>
                    <div><span style={{ color: '#64748B', fontWeight: 700 }}>Case No:</span> <div style={{ fontWeight: 900, color: '#0F172A', fontFamily: 'monospace' }}>{caseId}</div></div>
                    <div><span style={{ color: '#64748B', fontWeight: 700 }}>Procedure (પ્રોસિજરનું નામ):</span> <div style={{ fontWeight: 900, color: '#036d92' }}>{activeModalTemplate.procedureName}</div></div>
                    <div><span style={{ color: '#64748B', fontWeight: 700 }}>Target Area / Body Part:</span> <div style={{ fontWeight: 900, color: '#059669' }}>{protocolForm.bodyPart || 'FACE'}</div></div>
                    <div><span style={{ color: '#64748B', fontWeight: 700 }}>Date (તારીખ):</span> <div style={{ fontWeight: 900, color: '#0F172A', fontFamily: 'monospace' }}>{protocolForm.startDate || '2026-03-25'}</div></div>
                    <div><span style={{ color: '#64748B', fontWeight: 700 }}>Attending Doctor (તબીબ):</span> <div style={{ fontWeight: 900, color: '#0F172A' }}>Dr. Raj Valaki, MBBS, MD (Dermatology)</div></div>
                  </div>

                  <div style={{ fontSize: 13, lineHeight: 1.7, color: '#0F172A', background: '#F8FAFC', padding: 16, borderRadius: 6, border: '1px solid #E2E8F0', marginBottom: 18 }}>
                    <strong>Certified Archival Declaration:</strong> Patient {patient.firstName} {patient.lastName} has executed voluntary informed consent for {activeModalTemplate.procedureName} on {protocolForm.bodyPart || 'FACE'}. Recorded and archived in hospital records on {new Date().toLocaleDateString('en-IN')}.
                  </div>

                  {/* Dual Reception / Nursing Stamp Boxes */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 30, paddingTop: 18, borderTop: '2px solid #CBD5E1' }}>
                    <div>
                      <div style={{ borderBottom: '1.5px solid #0F172A', height: 32, marginBottom: 4 }} />
                      <div style={{ fontSize: 11.5, fontWeight: 800, color: '#0F172A' }}>Reception Record Stamp &amp; Signature</div>
                      <div style={{ fontSize: 10, color: '#64748B' }}>Logged in Reception EMR • Front Desk Officer</div>
                    </div>
                    <div>
                      <div style={{ borderBottom: '1.5px solid #0F172A', height: 32, marginBottom: 4 }} />
                      <div style={{ fontSize: 11.5, fontWeight: 800, color: '#0F172A' }}>Nursing Head / Triage Verification</div>
                      <div style={{ fontSize: 10, color: '#64748B' }}>Verified Pre-Procedure Vital Checks &amp; Patient Prep</div>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 3: 22-Col Treatment Protocol Sheet */}
              {printModalActiveTab === 'protocol' && (
                <div
                  id="print-area-protocol"
                  style={{
                    background: '#FFFFFF',
                    padding: '24px 28px',
                    borderRadius: 10,
                    border: '1px solid #CBD5E1',
                    overflowX: 'auto',
                    boxShadow: '0 4px 16px rgba(0,0,0,0.06)'
                  }}
                >
                  <div style={{ textAlign: 'center', marginBottom: 16 }}>
                    <div style={{ fontSize: 11.5, fontWeight: 900, color: '#036d92', letterSpacing: '0.1em' }}>
                      MEDFLOW LASER AESTHETICS CLINICAL PROTOCOLS
                    </div>
                    <h3 style={{ margin: '4px 0', fontSize: 16, fontWeight: 900, color: '#0F172A' }}>
                      Laser Machine Clinical Settings &amp; Execution Protocol Sheet
                    </h3>
                    <div style={{ fontSize: 11.5, color: '#64748B' }}>
                      Case: <strong>{caseId}</strong> • Patient: <strong>{patient.firstName} {patient.lastName}</strong> ({patient.mrdNumber}) • Tech: <strong>{activeModalTemplate.procedureName}</strong> ({protocolForm.bodyPart || 'FACE'})
                    </div>
                  </div>

                  <table style={{ width: '100%', fontSize: 11, borderCollapse: 'collapse', textAlign: 'center' }}>
                    <thead>
                      <tr style={{ background: '#E0F2FE', color: '#0369A1', borderBottom: '1px solid #BAE6FD', fontWeight: 800 }}>
                        <th style={{ padding: '8px 5px', border: '1px solid #CBD5E1' }}>Sess#</th>
                        <th style={{ padding: '8px 5px', border: '1px solid #CBD5E1' }}>F/U Date</th>
                        <th style={{ padding: '8px 5px', border: '1px solid #CBD5E1' }}>Done Date</th>
                        <th style={{ padding: '8px 5px', border: '1px solid #CBD5E1' }}>Therapist</th>
                        <th style={{ padding: '8px 5px', border: '1px solid #CBD5E1' }}>Skin</th>
                        <th style={{ padding: '8px 5px', border: '1px solid #CBD5E1' }}>Power</th>
                        <th style={{ padding: '8px 5px', border: '1px solid #CBD5E1' }}>Wave</th>
                        <th style={{ padding: '8px 5px', border: '1px solid #CBD5E1' }}>Pulse</th>
                        <th style={{ padding: '8px 5px', border: '1px solid #CBD5E1' }}>Spot</th>
                        <th style={{ padding: '8px 5px', border: '1px solid #CBD5E1' }}>Shots</th>
                        <th style={{ padding: '8px 5px', border: '1px solid #CBD5E1' }}>Status</th>
                        <th style={{ padding: '8px 5px', border: '1px solid #CBD5E1' }}>Rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {uniqueProcedures.map((item, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid #E2E8F0', background: item.status === 'Done' ? '#F0FDF4' : '#FFFFFF' }}>
                          <td style={{ padding: '7px 5px', fontWeight: 800, border: '1px solid #CBD5E1' }}>{item.sessionsCount || `${idx + 1}/4`}</td>
                          <td style={{ padding: '7px 5px', fontFamily: 'monospace', border: '1px solid #CBD5E1' }}>{item.scheduledDate}</td>
                          <td style={{ padding: '7px 5px', fontFamily: 'monospace', border: '1px solid #CBD5E1' }}>{item.performanceDate || (item.status === 'Done' ? '2026-03-25' : '—')}</td>
                          <td style={{ padding: '7px 5px', border: '1px solid #CBD5E1' }}>{item.therapist || protocolForm.therapist}</td>
                          <td style={{ padding: '7px 5px', border: '1px solid #CBD5E1' }}>{item.skinType ?? 2}</td>
                          <td style={{ padding: '7px 5px', border: '1px solid #CBD5E1' }}>{item.power ?? 10}J</td>
                          <td style={{ padding: '7px 5px', border: '1px solid #CBD5E1' }}>{item.waveLength ?? '100 hz'}</td>
                          <td style={{ padding: '7px 5px', border: '1px solid #CBD5E1' }}>{item.pulseDuration ?? 10}ms</td>
                          <td style={{ padding: '7px 5px', border: '1px solid #CBD5E1' }}>{item.spotSize ?? 2.2}</td>
                          <td style={{ padding: '7px 5px', border: '1px solid #CBD5E1' }}>{item.shotsFired ?? (item.status === 'Done' ? '100' : '—')}</td>
                          <td style={{ padding: '7px 5px', fontWeight: 800, color: item.status === 'Done' ? '#15803D' : '#0284C7', border: '1px solid #CBD5E1' }}>{item.status}</td>
                          <td style={{ padding: '7px 5px', fontWeight: 800, border: '1px solid #CBD5E1' }}>₹{item.rate || item.price || 2000}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Tab 4: Pre & Post Care Instructions */}
              {printModalActiveTab === 'homecare' && (
                <div
                  id="print-area-homecare"
                  style={{
                    background: '#FFFFFF',
                    padding: '28px 32px',
                    borderRadius: 10,
                    border: '1px solid #CBD5E1',
                    lineHeight: 1.8,
                    boxShadow: '0 4px 16px rgba(0,0,0,0.06)'
                  }}
                >
                  <div style={{ textAlign: 'center', borderBottom: '2px solid #059669', paddingBottom: 14, marginBottom: 16 }}>
                    <div style={{ fontSize: 11.5, fontWeight: 900, color: '#059669', letterSpacing: '0.12em' }}>
                      MEDFLOW AESTHETICS CLINICAL PROTOCOLS
                    </div>
                    <h2 style={{ fontSize: 17, fontWeight: 900, margin: '4px 0', color: '#065F46' }}>
                      PRE &amp; POST PROCEDURE PATIENT CARE GUIDELINES
                    </h2>
                    <div style={{ fontSize: 11, color: '#64748B' }}>
                      Aftercare Rules for: <strong>{activeModalTemplate.procedureName}</strong> ({protocolForm.bodyPart || 'FACE'})
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                    <div style={{ background: '#ECFDF5', padding: 16, borderRadius: 8, border: '1px solid #A7F3D0' }}>
                      <div style={{ fontWeight: 800, color: '#065F46', marginBottom: 8, fontSize: 13 }}>
                        ✓ શું કરવું (Things TO DO):
                      </div>
                      <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: '#064E3B', lineHeight: 1.7 }}>
                        <li>દર ૩ કલાકે બ્રોડ-સ્પેક્ટ્રમ SPF 50+ સનસ્ક્રીન નિયમિત લગાવો.</li>
                        <li>હળવો સોજો કે ગરમી લાગે તો એલોવેરા જેલ અથવા બરફનો ઠંડો શેક કરવો.</li>
                        <li>નિયમિત મોઇશ્ચરાઇઝર લગાવી ચામડી હાઇડ્રેટ રાખવી.</li>
                        <li>આગામી સત્રની તારીખ મુજબ સમયસર ફોલો-અપ માટે આવવું.</li>
                      </ul>
                    </div>

                    <div style={{ background: '#FEF2F2', padding: 16, borderRadius: 8, border: '1px solid #FECACA' }}>
                      <div style={{ fontWeight: 800, color: '#991B1B', marginBottom: 8, fontSize: 13 }}>
                        ✕ શું ન કરવું (Things NOT TO DO):
                      </div>
                      <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: '#7F1D1D', lineHeight: 1.7 }}>
                        <li>સીધો સૂર્યપ્રકાશ, ટેનિંગ કે તડકામાં ફરવું સખત રીતે ટાળવું.</li>
                        <li>સત્રો વચ્ચે વાળ ખેંચવા, વેક્સિંગ કે થ્રેડિંગ કરાવવું નહીં.</li>
                        <li>૨૪-૪૮ કલાક સુધી ગરમ પાણીથી નહાવું કે સ્ટીમ બાથ લેવી નહીં.</li>
                        <li>ચહેરા પર કોઈપણ તેજાબી સાબુ કે અજાણી ક્રીમ ઘસવી નહીં.</li>
                      </ul>
                    </div>
                  </div>

                  <div style={{ marginTop: 20, textAlign: 'center', fontSize: 12, color: '#64748B' }}>
                    કોઈપણ તકલીફ કે પ્રશ્ન માટે ક્લિનિક હેલ્પલાઇન: <strong>+91 79 4900 1200</strong> પર સંપર્ક કરવો.
                  </div>
                </div>
              )}

              {/* Complete Clinical Dossier Container (For "Show All / Print All 4 Sheets") */}
              <div id="print-area-all-documents" style={{ display: 'none' }}>
                {/* Sheet 1: Official Consent */}
                <div style={{ padding: '20px', background: '#FFFFFF' }}>
                  <div style={{ textAlign: 'center', borderBottom: '2px solid #0F172A', paddingBottom: 10, marginBottom: 12 }}>
                    <div style={{ fontSize: 11, fontWeight: 900, color: '#036d92' }}>MEDFLOW MULTISPECIALITY CLINIC &amp; LASER CENTRE</div>
                    <h2 style={{ fontSize: 15, fontWeight: 900, margin: '2px 0' }}>PATIENT INFORMED CONSENT FORM – {activeModalTemplate.title.toUpperCase()}</h2>
                    <div style={{ fontSize: 10, color: '#64748B' }}>NABH Accredited OPD • Plot 42, Ellis Bridge Medical Enclave, Ahmedabad</div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, background: '#F0F9FF', padding: 10, borderRadius: 6, border: '1px solid #BAE6FD', fontSize: 11, marginBottom: 12 }}>
                    <div><strong>Patient:</strong> {patient.firstName} {patient.lastName}</div>
                    <div><strong>M/F &amp; Age:</strong> {patient.gender === 'M' ? 'M' : 'F'} / {patient.age}Y</div>
                    <div><strong>Place:</strong> {patient.city || 'Surat'}</div>
                    <div><strong>IPD/MRD:</strong> {consentIpdNumber} / {patient.mrdNumber}</div>
                    <div><strong>Case No:</strong> {caseId}</div>
                    <div><strong>Procedure:</strong> {activeModalTemplate.procedureName}</div>
                    <div><strong>Target:</strong> {protocolForm.bodyPart || 'FACE'}</div>
                    <div><strong>Date:</strong> {protocolForm.startDate || '2026-03-25'}</div>
                  </div>
                  <div style={{ fontSize: 12, lineHeight: 1.7, background: '#F8FAFC', padding: 12, borderRadius: 6, border: '1px solid #E2E8F0', marginBottom: 12 }}>
                    {interpolateModalTokens(activeModalTemplate.consentText.english)}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, paddingTop: 14, borderTop: '1.5px solid #E2E8F0' }}>
                    <div><div style={{ borderBottom: '1px solid #000', height: 28 }} /><div style={{ fontSize: 10, fontWeight: 800 }}>Patient Sign</div></div>
                    <div><div style={{ borderBottom: '1px solid #000', height: 28 }} /><div style={{ fontSize: 10, fontWeight: 800 }}>Doctor Sign (Dr. Raj Valaki)</div></div>
                    <div><div style={{ borderBottom: '1px solid #000', height: 28 }} /><div style={{ fontSize: 10, fontWeight: 800 }}>Nurse / Witness Sign</div></div>
                  </div>
                </div>

                <div className="page-break" style={{ pageBreakAfter: 'always', breakAfter: 'page' }} />

                {/* Sheet 2: Xerox Record */}
                <div style={{ padding: '20px', background: '#FFFFFF', position: 'relative' }}>
                  <div style={{ position: 'absolute', top: 12, right: 20, border: '2px dashed #DC2626', padding: '4px 10px', borderRadius: 4, color: '#DC2626', fontSize: 10, fontWeight: 900 }}>
                    ★ OFFICIAL XEROX COPY (ઝેરોક્ષ નકલ) ★
                  </div>
                  <div style={{ textAlign: 'center', borderBottom: '2px solid #0F172A', paddingBottom: 10, marginBottom: 12 }}>
                    <div style={{ fontSize: 11, fontWeight: 900 }}>MEDFLOW MULTISPECIALITY CLINIC — ARCHIVE DUPLICATE</div>
                    <h2 style={{ fontSize: 15, fontWeight: 900, margin: '2px 0' }}>RECEPTION &amp; NURSING PANEL CONSENT RECORD (XEROX)</h2>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, background: '#F1F5F9', padding: 10, borderRadius: 6, border: '1px solid #CBD5E1', fontSize: 11, marginBottom: 12 }}>
                    <div><strong>Patient:</strong> {patient.firstName} {patient.lastName}</div>
                    <div><strong>M/F &amp; Age:</strong> {patient.gender === 'M' ? 'M' : 'F'} / {patient.age}Y</div>
                    <div><strong>Case No:</strong> {caseId}</div>
                    <div><strong>Procedure:</strong> {activeModalTemplate.procedureName}</div>
                  </div>
                  <div style={{ fontSize: 12, lineHeight: 1.7, background: '#F8FAFC', padding: 12, borderRadius: 6, border: '1px solid #E2E8F0', marginBottom: 12 }}>
                    Verified archival duplicate recorded for Doctor, Reception, and Nursing Panel EMR on {new Date().toLocaleDateString('en-IN')}.
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, paddingTop: 14, borderTop: '1.5px solid #E2E8F0' }}>
                    <div><div style={{ borderBottom: '1px solid #000', height: 26 }} /><div style={{ fontSize: 10, fontWeight: 800 }}>Reception Stamp &amp; Sign</div></div>
                    <div><div style={{ borderBottom: '1px solid #000', height: 26 }} /><div style={{ fontSize: 10, fontWeight: 800 }}>Nursing Head Verification</div></div>
                  </div>
                </div>

                <div className="page-break" style={{ pageBreakAfter: 'always', breakAfter: 'page' }} />

                {/* Sheet 3: Protocol Sheet */}
                <div style={{ padding: '20px', background: '#FFFFFF' }}>
                  <div style={{ textAlign: 'center', marginBottom: 12 }}>
                    <h3 style={{ margin: '0 0 4px', fontSize: 15, fontWeight: 900, color: '#036d92' }}>Laser Machine Clinical Settings &amp; Execution Protocol</h3>
                    <div style={{ fontSize: 11, color: '#64748B' }}>Case: {caseId} • Patient: {patient.firstName} {patient.lastName} • Procedure: {activeModalTemplate.procedureName}</div>
                  </div>
                  <table style={{ width: '100%', fontSize: 10, borderCollapse: 'collapse', textAlign: 'center' }}>
                    <thead>
                      <tr style={{ background: '#E0F2FE', fontWeight: 800 }}>
                        <th style={{ padding: '6px', border: '1px solid #CBD5E1' }}>Sess#</th>
                        <th style={{ padding: '6px', border: '1px solid #CBD5E1' }}>F/U Date</th>
                        <th style={{ padding: '6px', border: '1px solid #CBD5E1' }}>Done Date</th>
                        <th style={{ padding: '6px', border: '1px solid #CBD5E1' }}>Therapist</th>
                        <th style={{ padding: '6px', border: '1px solid #CBD5E1' }}>Power</th>
                        <th style={{ padding: '6px', border: '1px solid #CBD5E1' }}>Wave</th>
                        <th style={{ padding: '6px', border: '1px solid #CBD5E1' }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {uniqueProcedures.map((item, idx) => (
                        <tr key={idx}>
                          <td style={{ padding: '6px', border: '1px solid #CBD5E1', fontWeight: 800 }}>{item.sessionsCount || `${idx + 1}/4`}</td>
                          <td style={{ padding: '6px', border: '1px solid #CBD5E1' }}>{item.scheduledDate}</td>
                          <td style={{ padding: '6px', border: '1px solid #CBD5E1' }}>{item.performanceDate || (item.status === 'Done' ? '2026-03-25' : '—')}</td>
                          <td style={{ padding: '6px', border: '1px solid #CBD5E1' }}>{item.therapist || protocolForm.therapist}</td>
                          <td style={{ padding: '6px', border: '1px solid #CBD5E1' }}>{item.power ?? 10}J</td>
                          <td style={{ padding: '6px', border: '1px solid #CBD5E1' }}>{item.waveLength ?? '100 hz'}</td>
                          <td style={{ padding: '6px', border: '1px solid #CBD5E1', fontWeight: 800, color: item.status === 'Done' ? '#15803D' : '#0284C7' }}>{item.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="page-break" style={{ pageBreakAfter: 'always', breakAfter: 'page' }} />

                {/* Sheet 4: Homecare Guidelines */}
                <div style={{ padding: '20px', background: '#FFFFFF' }}>
                  <div style={{ textAlign: 'center', borderBottom: '2px solid #059669', paddingBottom: 10, marginBottom: 12 }}>
                    <div style={{ fontSize: 11, fontWeight: 900, color: '#059669' }}>MEDFLOW AESTHETICS CLINICAL PROTOCOLS</div>
                    <h2 style={{ fontSize: 15, fontWeight: 900, margin: '2px 0', color: '#065F46' }}>PRE &amp; POST PROCEDURE PATIENT CARE GUIDELINES</h2>
                    <div style={{ fontSize: 10, color: '#64748B' }}>Aftercare for: {activeModalTemplate.procedureName}</div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                    <div style={{ background: '#ECFDF5', padding: 12, borderRadius: 6, border: '1px solid #A7F3D0' }}>
                      <div style={{ fontWeight: 800, color: '#065F46', marginBottom: 6, fontSize: 12 }}>✓ શું કરવું (Things TO DO):</div>
                      <ul style={{ margin: 0, paddingLeft: 16, fontSize: 11, color: '#064E3B' }}>
                        <li>દર ૩ કલાકે બ્રોડ-સ્પેક્ટ્રમ SPF 50+ સનસ્ક્રીન નિયમિત લગાવો.</li>
                        <li>હળવો સોજો કે ગરમી લાગે તો એલોવેરા જેલ અથવા બરફનો ઠંડો શેક કરવો.</li>
                      </ul>
                    </div>
                    <div style={{ background: '#FEF2F2', padding: 12, borderRadius: 6, border: '1px solid #FECACA' }}>
                      <div style={{ fontWeight: 800, color: '#991B1B', marginBottom: 6, fontSize: 12 }}>✕ શું ન કરવું (Things NOT TO DO):</div>
                      <ul style={{ margin: 0, paddingLeft: 16, fontSize: 11, color: '#7F1D1D' }}>
                        <li>સીધો સૂર્યપ્રકાશ, ટેનિંગ કે તડકામાં ફરવું સખત રીતે ટાળવું.</li>
                        <li>સત્રો વચ્ચે વાળ ખેંચવા, વેક્સિંગ કે થ્રેડિંગ કરાવવું નહીં.</li>
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer with Direct Print Actions */}
            <div
              style={{
                background: '#FFFFFF',
                borderTop: '1px solid #E2E8F0',
                padding: '14px 24px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 12
              }}
            >
              <button
                type="button"
                onClick={onClose}
                className="btn btn-outline"
                style={{ background: '#FFFFFF', borderColor: '#CBD5E1', color: '#475569', fontWeight: 700, fontSize: 12, padding: '8px 18px' }}
              >
                Close (બંધ કરો)
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                {/* Print Active Document Button */}
                <button
                  type="button"
                  onClick={() => {
                    const tabId = printModalActiveTab === 'consent' ? 'print-area-consent'
                      : printModalActiveTab === 'xerox' ? 'print-area-xerox'
                      : printModalActiveTab === 'protocol' ? 'print-area-protocol'
                      : 'print-area-homecare';
                    printElementA4(tabId, `MedFlow_${printModalActiveTab}_${caseId}`);
                  }}
                  className="btn btn-primary"
                  style={{
                    background: '#036d92',
                    borderColor: '#036d92',
                    fontWeight: 900,
                    fontSize: 12.5,
                    padding: '8px 20px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 7,
                    boxShadow: '0 2px 8px rgba(3, 109, 146, 0.3)'
                  }}
                >
                  <Printer size={15} /> Print Active Document ({printModalActiveTab.toUpperCase()})
                </button>

                {/* Print All 4 Documents Button */}
                <button
                  type="button"
                  onClick={() => {
                    printElementA4('print-area-all-documents', `MedFlow_Complete_Clinical_Dossier_${caseId}`);
                  }}
                  className="btn"
                  style={{
                    background: 'linear-gradient(135deg, #059669 0%, #10B981 100%)',
                    color: '#FFFFFF',
                    border: 'none',
                    fontWeight: 900,
                    fontSize: 12.5,
                    padding: '8px 20px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 7,
                    boxShadow: '0 2px 8px rgba(16, 185, 129, 0.35)'
                  }}
                  title="Print all 4 clinical documents as a single multi-page complete dossier"
                >
                  <Printer size={15} /> 🖨️ Print Complete Dossier (Show All / 4 Sheets)
                </button>
              </div>
            </div>
          </div>
        </div>
  );
}
