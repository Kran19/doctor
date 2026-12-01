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
            borderLeft: '5px solid #7C3AED',
            marginBottom: 14,
            boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{
                background: '#7C3AED',
                color: '#FFFFFF',
                fontWeight: 900,
                fontSize: 12,
                padding: '3px 10px',
                borderRadius: 6
              }}>
                Module 3
              </span>
              <h2 style={{ fontSize: 17, fontWeight: 900, color: 'var(--text-primary)', margin: 0 }}>
                Reports &amp; Files (Medical Documents &amp; Reports)
              </h2>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                • External lab reports, imaging scans (X-Rays, MRIs), old prescriptions • Ingests to PatientDocument
              </span>
            </div>
            <button onClick={onOpenUploadModal} className="btn btn-primary btn-sm" style={{ fontSize: 12, background: '#7C3AED', borderColor: '#7C3AED' }}>
              <Plus size={13} /> Upload New
            </button>
          </div>

          <div className="card">
            <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="card-title">
                <Upload size={16} color="#7C3AED" /> Digital Document Vault
              </span>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#64748B' }}>
                Total: {patientLabs.length} Documents stored
              </span>
            </div>

            <div className="card-body">
              {patientLabs.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)' }}>
                  <FileText size={42} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
                  <div style={{ fontWeight: 800, fontSize: 16, color: '#334155' }}>Total: 0 Documents stored / No Documents Found</div>
                  <p style={{ fontSize: 13, marginTop: 4, maxWidth: 480, margin: '8px auto 16px' }}>
                    Ingests third-party medical files, external lab reports, imaging scans (X-Rays, MRIs), or discharge summaries.
                    Uploaded documents become instantly accessible inside the doctor's consultation panel.
                  </p>
                  <button onClick={onOpenUploadModal} className="btn btn-primary btn-sm" style={{ background: '#7C3AED', borderColor: '#7C3AED' }}>
                    <Plus size={14} /> Upload New
                  </button>
                </div>
              ) : (
                <div className="table-container" style={{ border: '1px solid var(--border)', borderRadius: 8, overflowX: 'auto' }}>
                  <table style={{ minWidth: 640 }}>
                    <thead>
                      <tr>
                        <th>Document Title</th>
                        <th>Category</th>
                        <th>File Name</th>
                        <th>Size</th>
                        <th>Uploaded Date</th>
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
