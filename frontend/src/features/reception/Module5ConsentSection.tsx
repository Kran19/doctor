'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Upload, FileText, Eye, Download } from 'lucide-react';
import ProcedureConsentForm, { type ConsentPatientInfo } from '@/components/ProcedureConsentForm';
import {
  formatDisplayDate,
  formatFileSize,
  type ConsentUploadRecord,
} from '@/lib/consentUploads';
import ConsentPreviewModal from '@/features/reception/consent-upload/ConsentPreviewModal';

export interface Module5ConsentSectionProps {
  patientId?: string;
  viewMode: 'all' | 'single';
  consentRecorded: boolean;
  consentFormPatientData: ConsentPatientInfo;
  onConsentStatusChange?: (hasSigned: boolean, uploadedCount: number) => void;
  onUpdateProcedure: (updated: { procedureName: string; bodyPart: string; totalSessions?: number; date?: string }) => void;
}

export default function Module5ConsentSection({
  patientId,
  viewMode,
  consentRecorded,
  consentFormPatientData,
  onConsentStatusChange,
  onUpdateProcedure,
}: Module5ConsentSectionProps) {
  const [uploadedConsents, setUploadedConsents] = useState<ConsentUploadRecord[]>([]);
  const [loadedPatientId, setLoadedPatientId] = useState<string | null>(null);
  const [previewRecord, setPreviewRecord] = useState<ConsentUploadRecord | null>(null);

  useEffect(() => {
    if (!patientId) return;
    let active = true;
    fetch(`/api/consent-uploads?patientId=${encodeURIComponent(patientId)}&limit=20`, {
      cache: 'no-store',
    })
      .then((res) => res.json())
      .then((data) => {
        if (active) {
          if (data?.success && Array.isArray(data.records)) {
            setUploadedConsents(data.records);
            const hasVerified = data.records.some((r: ConsentUploadRecord) => r.status === 'VERIFIED');
            onConsentStatusChange?.(hasVerified, data.records.length);
          }
          setLoadedPatientId(patientId);
        }
      })
      .catch(() => {
        if (active) setLoadedPatientId(patientId);
      });
    return () => {
      active = false;
    };
  }, [patientId]);

  const loadingUploads = Boolean(patientId && loadedPatientId !== patientId);

  const hasSignedRecord =
    consentRecorded || uploadedConsents.some((r) => r.status === 'VERIFIED');

  const uploadHref = patientId
    ? `/reception/consent-upload?patientId=${encodeURIComponent(patientId)}`
    : '/reception/consent-upload';

  return (
    <div
      id="section-consent"
      style={{
        scrollMarginTop: 128,
        marginBottom: viewMode === 'all' ? 28 : 0
      }}
    >
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 12,
        marginBottom: 14
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h2 style={{ fontSize: 16, fontWeight: 800, color: '#0F172A', margin: 0 }}>
            Procedure Consent Forms
          </h2>
          {hasSignedRecord ? (
            <span className="badge badge-success" style={{ fontSize: 11.5, fontWeight: 700 }}>Signed ✓</span>
          ) : (
            <span className="badge badge-warning" style={{ fontSize: 11.5, fontWeight: 700 }}>Signature Pending</span>
          )}
          {uploadedConsents.length > 0 && (
            <span className="badge badge-info" style={{ fontSize: 11, fontWeight: 700 }}>
              {uploadedConsents.length} Uploaded {uploadedConsents.length === 1 ? 'File' : 'Files'}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Link
            href={uploadHref}
            className="btn btn-primary btn-sm"
            style={{
              fontSize: 12,
              fontWeight: 700,
              textDecoration: 'none',
              background: '#EA580C',
              boxShadow: '0 2px 6px rgba(234, 88, 12, 0.25)',
            }}
          >
            <Upload size={13} /> Upload Signed Consent
          </Link>

          <Link
            href="/admin/consent-forms"
            className="btn btn-outline btn-sm"
            style={{ fontSize: 12, fontWeight: 700, textDecoration: 'none' }}
          >
            Manage Templates →
          </Link>
        </div>
      </div>

      {/* Uploaded Signed Consent Copies for This Patient */}
      {(loadingUploads || uploadedConsents.length > 0) && (
        <div
          className="card"
          style={{
            marginBottom: 16,
            border: '1px solid #E2E8F0',
            borderRadius: 12,
            boxShadow: '0 1px 4px rgba(15,23,42,0.03)',
          }}
        >
          <div
            className="card-header"
            style={{ padding: '12px 18px', background: '#FAFBFF' }}
          >
            <span className="card-title" style={{ fontSize: 13.5 }}>
              <Upload size={15} color="#EA580C" />
              Uploaded Signed Consent Copies ({uploadedConsents.length})
            </span>
            <Link
              href={uploadHref}
              style={{ fontSize: 12, fontWeight: 700, color: '#EA580C' }}
            >
              + Upload Another
            </Link>
          </div>

          <div className="card-body" style={{ padding: '14px 18px' }}>
            {loadingUploads ? (
              <div style={{ fontSize: 12.5, color: '#64748B' }}>
                Loading uploaded consent copies...
              </div>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))',
                  gap: 12,
                }}
              >
                {uploadedConsents.map((rec) => (
                    <div
                      key={rec.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: 10,
                        borderRadius: 10,
                        border: '1px solid #E2E8F0',
                        background: '#F8FAFC',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <div
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: 8,
                            overflow: 'hidden',
                            background: rec.fileKind === 'PDF' ? '#FEF2F2' : '#EEF0FF',
                            color: rec.fileKind === 'PDF' ? '#DC2626' : '#4F46E5',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {rec.fileKind === 'IMAGE' ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={rec.fileUrl}
                              alt={rec.title || rec.originalFileName}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          ) : (
                            <FileText size={18} />
                          )}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontWeight: 700,
                              fontSize: 12.5,
                              color: '#0F172A',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {rec.title || rec.originalFileName}
                          </div>
                          <div style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>
                            Date: {formatDisplayDate(rec.signedDate)} &bull; {rec.fileExt.toUpperCase()}{' '}
                            ({formatFileSize(rec.fileSizeBytes)})
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          onClick={() => setPreviewRecord(rec)}
                          title="Preview consent copy"
                          aria-label={`Preview ${rec.title || rec.originalFileName}`}
                        >
                          <Eye size={14} />
                        </button>
                        <a
                          href={rec.downloadUrl}
                          download={rec.originalFileName}
                          className="btn btn-ghost btn-icon"
                          title="Download consent copy"
                          aria-label={`Download ${rec.title || rec.originalFileName}`}
                        >
                          <Download size={14} />
                        </a>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      <ProcedureConsentForm
        patient={consentFormPatientData}
        onUpdateProcedure={onUpdateProcedure}
        defaultCollapsed={viewMode === 'all'}
      />

      <ConsentPreviewModal
        record={previewRecord}
        onClose={() => setPreviewRecord(null)}
      />
    </div>
  );
}
