'use client';
import React, { useState } from 'react';
import { Download, Eye, FileText, FlaskConical, Plus, Trash2, Upload, X } from 'lucide-react';
import type { LabDocument } from '@/store';

export interface UnifiedReportItem {
  id: string;
  title: string;
  category: string;
  fileName: string;
  fileSize: string;
  uploadedAt: string;
  doctorName: string;
  status: string;
  reportNumber?: string;
  labName?: string;
  fileUrl?: string;
  downloadUrl?: string;
  fileKind?: 'PDF' | 'IMAGE' | 'OTHER';
  source: 'SERVER' | 'LOCAL';
}

export interface OrderedInvestigationItem {
  id: string;
  caseId: string;
  testName: string;
  status?: string;
  notes?: string;
  orderedAt?: string;
  doctorName?: string;
}

export interface Module3ReportsVaultProps {
  viewMode: 'all' | 'single';
  patientLabs: LabDocument[];
  serverReports?: UnifiedReportItem[];
  orderedInvestigations?: OrderedInvestigationItem[];
  isLoadingReports?: boolean;
  onOpenUploadModal: () => void;
  onDeleteDocument: (id: string, source: 'SERVER' | 'LOCAL') => void;
}

function formatUploadedDate(raw?: string) {
  if (!raw) return '—';
  const ts = Date.parse(raw);
  if (isNaN(ts)) return raw;
  const d = new Date(ts);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function Module3ReportsVault({
  viewMode,
  patientLabs,
  serverReports = [],
  orderedInvestigations = [],
  isLoadingReports = false,
  onOpenUploadModal,
  onDeleteDocument,
}: Module3ReportsVaultProps) {
  const [previewDoc, setPreviewDoc] = useState<UnifiedReportItem | null>(null);

  // Merge server-persisted reports + any local store documents without duplicates
  const mergedReports: UnifiedReportItem[] = [
    ...serverReports,
    ...patientLabs
      .filter(d => !serverReports.some(sr => sr.id === d.id))
      .map(d => ({
        id: d.id,
        title: d.title,
        category: d.category,
        fileName: d.fileName,
        fileSize: d.fileSize,
        uploadedAt: d.uploadedAt,
        doctorName: d.doctorName,
        status: d.status,
        source: 'LOCAL' as const,
      })),
  ];

  return (
    <div
      id="section-documents"
      data-testid="section-documents"
      style={{
        scrollMarginTop: 128,
        marginBottom: viewMode === 'all' ? 28 : 0
      }}
    >
      <div className="card" style={{ border: '1px solid #E2E8F0', borderRadius: 12, boxShadow: '0 1px 4px rgba(15,23,42,0.03)' }}>
        <div className="card-header" style={{ padding: '14px 20px', borderBottom: '1px solid #F1F5F9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 32, height: 32, borderRadius: 8, background: '#F5F3FF', color: '#7C3AED', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Upload size={16} />
            </div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>Reports &amp; Medical Files</span>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#64748B', background: '#F1F5F9', padding: '1px 8px', borderRadius: 999 }}>
                  {mergedReports.length} {mergedReports.length === 1 ? 'File' : 'Files'}
                </span>
              </div>
              <div style={{ fontSize: 11.5, color: '#64748B' }}>Lab reports, imaging scans, and external prescriptions persisted to patient EHR</div>
            </div>
          </div>

          <button onClick={onOpenUploadModal} className="btn btn-primary btn-sm" style={{ fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Plus size={13} /> Upload Document
          </button>
        </div>

        <div className="card-body" style={{ padding: '18px 20px' }}>
          {isLoadingReports && mergedReports.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '28px 16px', color: '#64748B', fontSize: 13 }}>
              Loading patient reports...
            </div>
          ) : mergedReports.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '36px 20px', color: '#64748B', background: '#F8FAFC', borderRadius: 10, border: '1px dashed #CBD5E1' }}>
              <FileText size={36} color="#94A3B8" style={{ margin: '0 auto 10px' }} />
              <div style={{ fontWeight: 800, fontSize: 14.5, color: '#1E293B' }}>No documents uploaded yet</div>
              <p style={{ fontSize: 12.5, maxWidth: 420, margin: '6px auto 16px', lineHeight: 1.5 }}>
                Upload lab reports, scans, or external prescriptions (PDF, PNG, JPG). Attached files are saved to the server and appear automatically inside the patient file.
              </p>
              <button onClick={onOpenUploadModal} className="btn btn-primary btn-sm" style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Plus size={14} /> Upload Document
              </button>
            </div>
          ) : (
            <div className="table-container" style={{ border: '1px solid #E2E8F0', borderRadius: 8, overflowX: 'auto' }}>
              <table style={{ minWidth: 660 }}>
                <thead>
                  <tr>
                    <th>Document Title</th>
                    <th>Category</th>
                    <th>File Name</th>
                    <th>Size</th>
                    <th>Uploaded</th>
                    <th>Consultant</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {mergedReports.map(doc => (
                    <tr key={doc.id}>
                      <td style={{ fontWeight: 700 }}>
                        <div>{doc.title}</div>
                        {(doc.labName || doc.reportNumber) && (
                          <div style={{ fontSize: 11, fontWeight: 500, color: '#64748B', marginTop: 2 }}>
                            {[doc.labName, doc.reportNumber].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td><span className="badge badge-info">{doc.category}</span></td>
                      <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{doc.fileName}</td>
                      <td>{doc.fileSize}</td>
                      <td>{formatUploadedDate(doc.uploadedAt)}</td>
                      <td>{doc.doctorName}</td>
                      <td><span className="badge badge-success">{doc.status}</span></td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', alignItems: 'center' }}>
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(doc)}
                            className="btn btn-ghost btn-sm"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          >
                            <Eye size={13} /> View
                          </button>
                          {doc.downloadUrl && (
                            <a
                              href={doc.downloadUrl}
                              download={doc.fileName}
                              className="btn btn-ghost btn-icon btn-sm"
                              title="Download file"
                            >
                              <Download size={13} />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteDocument(doc.id, doc.source)}
                            className="btn btn-ghost btn-icon btn-sm"
                            title="Delete Document"
                          >
                            <Trash2 size={13} color="var(--danger)" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Ordered Lab Investigations from Doctor Consultations */}
          {orderedInvestigations.length > 0 && (
            <div style={{ marginTop: 18 }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#0F172A', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                <FlaskConical size={14} color="#0369A1" />
                Doctor-Ordered Lab Investigations ({orderedInvestigations.length})
              </div>
              <div className="table-container" style={{ border: '1px solid #E2E8F0', borderRadius: 8, overflowX: 'auto' }}>
                <table style={{ minWidth: 560 }}>
                  <thead>
                    <tr>
                      <th>Test / Investigation</th>
                      <th>Case ID</th>
                      <th>Ordered By</th>
                      <th>Date</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orderedInvestigations.map(inv => (
                      <tr key={inv.id}>
                        <td style={{ fontWeight: 700 }}>{inv.testName}</td>
                        <td style={{ fontFamily: 'monospace', fontSize: 12, color: '#0369A1' }}>{inv.caseId}</td>
                        <td>{inv.doctorName || '—'}</td>
                        <td>{formatUploadedDate(inv.orderedAt)}</td>
                        <td>
                          <span className={`badge ${inv.status === 'COMPLETED' ? 'badge-success' : 'badge-warning'}`}>
                            {inv.status || 'ORDERED'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Inline File Preview Modal */}
      {previewDoc && (
        <div className="modal-overlay" onClick={() => setPreviewDoc(null)}>
          <div className="modal modal-lg" onClick={e => e.stopPropagation()} style={{ maxWidth: 780, width: '94vw' }}>
            <div className="modal-header">
              <div>
                <div className="modal-title">{previewDoc.title}</div>
                <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 2 }}>
                  {previewDoc.category} · {previewDoc.fileName} ({previewDoc.fileSize})
                </div>
              </div>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setPreviewDoc(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body" style={{ padding: 18 }}>
              {previewDoc.fileUrl ? (
                previewDoc.fileKind === 'IMAGE' ? (
                  <div style={{ textAlign: 'center', background: '#F8FAFC', borderRadius: 8, padding: 12, border: '1px solid #E2E8F0' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewDoc.fileUrl}
                      alt={previewDoc.title}
                      style={{ maxWidth: '100%', maxHeight: '65vh', objectFit: 'contain', borderRadius: 6 }}
                    />
                  </div>
                ) : (
                  <iframe
                    src={previewDoc.fileUrl}
                    title={previewDoc.title}
                    style={{ width: '100%', height: '65vh', border: '1px solid #E2E8F0', borderRadius: 8, background: '#FFFFFF' }}
                  />
                )
              ) : (
                <div style={{ textAlign: 'center', padding: '28px 16px', background: '#F8FAFC', borderRadius: 8, border: '1px dashed #CBD5E1', color: '#475569' }}>
                  <FileText size={32} color="#94A3B8" style={{ margin: '0 auto 8px' }} />
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{previewDoc.fileName}</div>
                  <div style={{ fontSize: 12, color: '#64748B', marginTop: 4 }}>
                    Metadata record attached to EHR ({previewDoc.doctorName} · {formatUploadedDate(previewDoc.uploadedAt)}). Upload an actual PDF or image file to preview inline.
                  </div>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={() => setPreviewDoc(null)}>Close</button>
              {previewDoc.downloadUrl && (
                <a href={previewDoc.downloadUrl} download={previewDoc.fileName} className="btn btn-primary">
                  <Download size={14} /> Download File
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
