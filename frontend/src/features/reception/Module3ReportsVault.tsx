'use client';
import React from 'react';
import { FileText, Plus, Trash2, Upload } from 'lucide-react';
import type { LabDocument } from '@/store';

export interface Module3ReportsVaultProps {
  viewMode: 'all' | 'single';
  patientLabs: LabDocument[];
  onOpenUploadModal: () => void;
  onDeleteDocument: (id: string) => void;
}

export default function Module3ReportsVault({
  viewMode,
  patientLabs,
  onOpenUploadModal,
  onDeleteDocument,
}: Module3ReportsVaultProps) {
  return (
    <div
      id="section-documents"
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
                  {patientLabs.length} {patientLabs.length === 1 ? 'File' : 'Files'}
                </span>
              </div>
              <div style={{ fontSize: 11.5, color: '#64748B' }}>Lab reports, imaging scans, and external prescriptions</div>
            </div>
          </div>

          <button onClick={onOpenUploadModal} className="btn btn-primary btn-sm" style={{ fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Plus size={13} /> Upload Document
          </button>
        </div>

        <div className="card-body" style={{ padding: '18px 20px' }}>
          {patientLabs.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '36px 20px', color: '#64748B', background: '#F8FAFC', borderRadius: 10, border: '1px dashed #CBD5E1' }}>
              <FileText size={36} color="#94A3B8" style={{ margin: '0 auto 10px' }} />
              <div style={{ fontWeight: 800, fontSize: 14.5, color: '#1E293B' }}>No documents uploaded yet</div>
              <p style={{ fontSize: 12.5, maxWidth: 420, margin: '6px auto 16px', lineHeight: 1.5 }}>
                Upload lab reports, scans, or previous prescriptions. Attached files appear automatically inside the doctor&apos;s consultation view.
              </p>
              <button onClick={onOpenUploadModal} className="btn btn-primary btn-sm" style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Plus size={14} /> Upload Document
              </button>
            </div>
          ) : (
            <div className="table-container" style={{ border: '1px solid #E2E8F0', borderRadius: 8, overflowX: 'auto' }}>
              <table style={{ minWidth: 640 }}>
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
                  {patientLabs.map(doc => (
                    <tr key={doc.id}>
                      <td style={{ fontWeight: 700 }}>{doc.title}</td>
                      <td><span className="badge badge-info">{doc.category}</span></td>
                      <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{doc.fileName}</td>
                      <td>{doc.fileSize}</td>
                      <td>{doc.uploadedAt}</td>
                      <td>{doc.doctorName}</td>
                      <td><span className="badge badge-success">{doc.status}</span></td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                          <button
                            onClick={() => alert(`Opening preview of document: ${doc.title}`)}
                            className="btn btn-ghost btn-sm"
                          >
                            View
                          </button>
                          <button
                            onClick={() => onDeleteDocument(doc.id)}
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
        </div>
      </div>
    </div>
  );
}
