'use client';
import React from 'react';
import { RotateCcw, Save, Settings2, X } from 'lucide-react';
import type { MasterDiagnosisItem } from './consultationConstants';

export interface AdminTemplateModalProps {
  editingTemplate: MasterDiagnosisItem | null;
  handleResetTemplatesToDefaults: () => void;
  handleSaveTemplateEdits: (updatedTemplate: MasterDiagnosisItem) => void;
  setEditingTemplate: (tmpl: MasterDiagnosisItem | null) => void;
  setShowAdminTemplateModal: (open: boolean) => void;
  templatesCatalog: MasterDiagnosisItem[];
}

export default function AdminTemplateModal({
  editingTemplate,
  handleResetTemplatesToDefaults,
  handleSaveTemplateEdits,
  setEditingTemplate,
  setShowAdminTemplateModal,
  templatesCatalog,
}: AdminTemplateModalProps) {
  return (
        <div className="modal-overlay" style={{ zIndex: 1200 }} onClick={() => setShowAdminTemplateModal(false)}>
          <div className="modal modal-lg" style={{ maxWidth: 840 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header" style={{ background: '#F0F9FF', borderBottom: '1px solid #BAE6FD' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{
                  width: 34, height: 34, borderRadius: 8, background: '#036d92',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF'
                }}>
                  <Settings2 size={18} />
                </div>
                <div>
                  <span className="modal-title" style={{ fontSize: 16, fontWeight: 800, color: '#036d92' }}>
                    Master Diagnosis Templates & Clinical Defaults Manager
                  </span>
                  <div style={{ fontSize: 11, color: '#0284C7' }}>
                    Doctor/Admin controls for diagnosis templates, default advice, and recall intervals (Saved locally)
                  </div>
                </div>
              </div>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowAdminTemplateModal(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="modal-body" style={{ maxHeight: '72vh', overflowY: 'auto', padding: 20 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 16 }}>
                {/* Template List Sidebar */}
                <div style={{ borderRight: '1px solid #E2E8F0', paddingRight: 12 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: '#64748B', textTransform: 'uppercase', marginBottom: 8 }}>
                    Catalog Templates ({templatesCatalog.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {templatesCatalog.map(tmpl => {
                      const isSel = (editingTemplate?.id || templatesCatalog[0].id) === tmpl.id;
                      return (
                        <div
                          key={tmpl.id}
                          onClick={() => setEditingTemplate(tmpl)}
                          style={{
                            padding: '8px 10px', borderRadius: 6, cursor: 'pointer',
                            background: isSel ? '#E0F2FE' : '#F8FAFC',
                            border: isSel ? '1.5px solid #0284C7' : '1px solid #E2E8F0'
                          }}
                        >
                          <div style={{ fontSize: 12, fontWeight: 700, color: isSel ? '#0369A1' : '#0F172A' }}>
                            {tmpl.primaryDiagnosis}
                          </div>
                          <div style={{ fontSize: 10.5, color: '#64748B' }}>
                            {tmpl.icd10Code} • {tmpl.defaultFollowUpDays}d F/U
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid #E2E8F0' }}>
                    <button
                      type="button"
                      onClick={handleResetTemplatesToDefaults}
                      className="btn btn-ghost btn-sm"
                      style={{ width: '100%', fontSize: 11, color: '#B91C1C', justifyContent: 'center', border: '1px dashed #FCA5A5' }}
                    >
                      <RotateCcw size={12} /> Reset to Factory Defaults
                    </button>
                  </div>
                </div>

                {/* Template Editor Form */}
                {(() => {
                  const current = editingTemplate || templatesCatalog[0];
                  if (!current) return null;
                  return (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                        <h4 style={{ fontSize: 14, fontWeight: 800, color: '#0F172A', margin: 0 }}>
                          Edit Template: {current.primaryDiagnosis} ({current.icd10Code})
                        </h4>
                        <span className="badge" style={{ fontSize: 10, background: '#E0F2FE', color: '#0369A1' }}>
                          ID: {current.id}
                        </span>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 10, marginBottom: 10 }}>
                        <div>
                          <label className="form-label" style={{ fontSize: 11 }}>Full Diagnosis Name</label>
                          <input
                            type="text"
                            className="form-input"
                            style={{ fontSize: 12 }}
                            value={current.diagnosisName}
                            onChange={e => setEditingTemplate({ ...current, diagnosisName: e.target.value })}
                          />
                        </div>

                        <div>
                          <label className="form-label" style={{ fontSize: 11 }}>ICD-10 Code</label>
                          <input
                            type="text"
                            className="form-input"
                            style={{ fontSize: 12, fontFamily: 'monospace' }}
                            value={current.icd10Code}
                            onChange={e => setEditingTemplate({ ...current, icd10Code: e.target.value })}
                          />
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
                        <div>
                          <label className="form-label" style={{ fontSize: 11 }}>Default Follow-Up Interval (Days)</label>
                          <input
                            type="number"
                            min={1}
                            max={180}
                            className="form-input"
                            style={{ fontSize: 12 }}
                            value={current.defaultFollowUpDays}
                            onChange={e => setEditingTemplate({ ...current, defaultFollowUpDays: parseInt(e.target.value) || 7 })}
                          />
                        </div>

                        <div>
                          <label className="form-label" style={{ fontSize: 11 }}>Default Certainty Status</label>
                          <select
                            className="form-select"
                            style={{ fontSize: 12 }}
                            value={current.defaultStatus}
                            onChange={e => setEditingTemplate({ ...current, defaultStatus: e.target.value as any })}
                          >
                            <option value="Confirmed">Confirmed</option>
                            <option value="Provisional">Provisional</option>
                          </select>
                        </div>
                      </div>

                      <div style={{ marginBottom: 10 }}>
                        <label className="form-label" style={{ fontSize: 11 }}>Default Recommended Procedure</label>
                        <input
                          type="text"
                          className="form-input"
                          style={{ fontSize: 12 }}
                          value={current.recommendedProcedure || ''}
                          onChange={e => setEditingTemplate({ ...current, recommendedProcedure: e.target.value })}
                        />
                      </div>

                      <div style={{ marginBottom: 10 }}>
                        <label className="form-label" style={{ fontSize: 11 }}>Master Clinical Notes</label>
                        <textarea
                          rows={2}
                          className="form-input"
                          style={{ fontSize: 12 }}
                          value={current.diagnosisNote || ''}
                          onChange={e => setEditingTemplate({ ...current, diagnosisNote: e.target.value })}
                        />
                      </div>

                      <div style={{ marginBottom: 10 }}>
                        <label className="form-label" style={{ fontSize: 11 }}>Patient Advice Default</label>
                        <textarea
                          rows={2}
                          className="form-input"
                          style={{ fontSize: 12 }}
                          value={current.patientAdvice}
                          onChange={e => setEditingTemplate({ ...current, patientAdvice: e.target.value })}
                        />
                      </div>

                      <div style={{ marginBottom: 14 }}>
                        <label className="form-label" style={{ fontSize: 11 }}>Dietary Advice Default</label>
                        <textarea
                          rows={2}
                          className="form-input"
                          style={{ fontSize: 12 }}
                          value={current.dietAdvice}
                          onChange={e => setEditingTemplate({ ...current, dietAdvice: e.target.value })}
                        />
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                        <button
                          type="button"
                          onClick={() => handleSaveTemplateEdits(current)}
                          className="btn btn-primary btn-sm"
                          style={{ background: '#036d92', borderColor: '#036d92', padding: '6px 16px', fontWeight: 700 }}
                        >
                          <Save size={13} /> Save Template Changes
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="modal-footer" style={{ background: '#F8FAFC' }}>
              <button className="btn btn-ghost" onClick={() => setShowAdminTemplateModal(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
  );
}
