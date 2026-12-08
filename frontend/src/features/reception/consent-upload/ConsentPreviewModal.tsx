'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  X,
  Download,
  Printer,
  ZoomIn,
  ZoomOut,
  RotateCw,
  ExternalLink,
  Edit3,
  FileText,
  Image as ImageIcon,
  User,
  Calendar,
  ShieldCheck,
} from 'lucide-react';
import {
  formatDisplayDate,
  formatDisplayDateTime,
  formatFileSize,
  type ConsentUploadRecord,
} from '@/lib/consentUploads';

export interface ConsentPreviewModalProps {
  record: ConsentUploadRecord | null;
  onClose: () => void;
  onEdit?: (record: ConsentUploadRecord) => void;
}

function ConsentPreviewContent({
  record,
  onClose,
  onEdit,
}: {
  record: ConsentUploadRecord;
  onClose: () => void;
  onEdit?: (record: ConsentUploadRecord) => void;
}) {
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const displayTitle = record.title || record.originalFileName;

  const handlePrint = () => {
    if (record.fileKind === 'PDF') {
      const win = window.open(record.fileUrl, '_blank', 'noopener,noreferrer');
      if (win) win.focus();
      return;
    }

    const printWin = window.open('', '_blank', 'width=900,height=1000');
    if (!printWin) return;
    const safeTitle = displayTitle.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const safePatient = `${record.patientName} (${record.mrdNumber})`
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    printWin.document.write(`<!DOCTYPE html>
<html>
<head>
  <title>${safeTitle}</title>
  <style>
    body { margin: 0; padding: 20px; font-family: Arial, sans-serif; color: #0F172A; }
    .meta { margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px solid #CBD5E1; font-size: 12px; }
    img { max-width: 100%; height: auto; display: block; margin: 0 auto; border: 1px solid #E2E8F0; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="meta">
    <strong>${safeTitle}</strong> &bull; Patient: ${safePatient} &bull; Date: ${formatDisplayDate(record.signedDate)}
  </div>
  <img src="${record.fileUrl}" alt="${safeTitle}" onload="window.print()" />
</body>
</html>`);
    printWin.document.close();
  };

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview consent form: ${displayTitle}`}
      onClick={onClose}
    >
      <div
        className="modal modal-xl"
        style={{
          maxWidth: 1040,
          width: '96vw',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="modal-header"
          style={{
            padding: '14px 20px',
            background: '#F8FAFC',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 9,
                background: record.fileKind === 'PDF' ? '#FEF2F2' : '#EEF0FF',
                color: record.fileKind === 'PDF' ? '#DC2626' : '#4F46E5',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {record.fileKind === 'PDF' ? <FileText size={18} /> : <ImageIcon size={18} />}
            </div>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontWeight: 800,
                  fontSize: 15.5,
                  color: '#0F172A',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {displayTitle}
                </span>
                <span
                  className={`badge ${record.fileKind === 'PDF' ? 'badge-danger' : 'badge-info'}`}
                  style={{ fontSize: 10 }}
                >
                  {record.fileExt.toUpperCase()}
                </span>
              </div>
              <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                {record.patientName} ({record.mrdNumber}) &bull; {formatDisplayDate(record.signedDate)} &bull;{' '}
                {formatFileSize(record.fileSizeBytes)}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {record.fileKind === 'IMAGE' && (
              <>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                  aria-label="Zoom out"
                  title="Zoom out"
                >
                  <ZoomOut size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setZoom(1)}
                  title="Reset zoom"
                  style={{ minWidth: 52, justifyContent: 'center', fontVariantNumeric: 'tabular-nums' }}
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                  aria-label="Zoom in"
                  title="Zoom in"
                >
                  <ZoomIn size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  aria-label="Rotate preview 90 degrees"
                  title="Rotate 90 degrees"
                >
                  <RotateCw size={14} />
                </button>
              </>
            )}

            <a
              href={record.fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-ghost btn-sm"
              title="Open file in new tab"
            >
              <ExternalLink size={14} /> Open Tab
            </a>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handlePrint}
              title="Print consent document"
            >
              <Printer size={14} /> Print
            </button>

            <a
              href={record.downloadUrl}
              download={record.originalFileName}
              className="btn btn-primary btn-sm"
            >
              <Download size={14} /> Download
            </a>

            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={onClose}
              aria-label="Close document preview"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) minmax(250px, 300px)',
            flex: 1,
            minHeight: 0,
            overflow: 'auto',
          }}
          className="consent-preview-grid"
        >
          <div
            style={{
              background: '#1E293B',
              minHeight: 420,
              maxHeight: '72vh',
              overflow: 'auto',
              display: 'flex',
              alignItems: record.fileKind === 'PDF' ? 'stretch' : 'center',
              justifyContent: 'center',
              padding: record.fileKind === 'PDF' ? 0 : 20,
            }}
          >
            {record.fileKind === 'PDF' ? (
              <iframe
                src={record.fileUrl}
                title={displayTitle}
                style={{
                  width: '100%',
                  height: '72vh',
                  minHeight: 460,
                  border: 'none',
                  background: '#FFFFFF',
                }}
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={record.fileUrl}
                alt={displayTitle}
                style={{
                  maxWidth: zoom === 1 ? '100%' : 'none',
                  maxHeight: zoom === 1 ? '66vh' : 'none',
                  transform: `scale(${zoom}) rotate(${rotation}deg)`,
                  transformOrigin: 'center center',
                  transition: 'transform 0.18s ease',
                  borderRadius: 6,
                  boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
                  background: '#FFFFFF',
                }}
              />
            )}
          </div>

          <div
            style={{
              padding: '18px 20px',
              background: '#FFFFFF',
              borderLeft: '1px solid #E2E8F0',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.07em',
                  color: '#64748B',
                }}
              >
                File Summary
              </span>
              {onEdit && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onEdit(record)}
                >
                  <Edit3 size={13} /> Edit Date
                </button>
              )}
            </div>

            <div
              style={{
                background: '#F8FAFC',
                border: '1px solid #E2E8F0',
                borderRadius: 10,
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                fontSize: 12.5,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <User size={14} color="#6366F1" />
                <div>
                  <div style={{ fontWeight: 700, color: '#0F172A' }}>{record.patientName}</div>
                  <div style={{ fontSize: 11, color: '#64748B', fontFamily: 'monospace' }}>
                    {record.mrdNumber}
                  </div>
                </div>
              </div>
              <Link
                href={`/reception/patients/${record.patientId}#consent`}
                className="btn btn-outline btn-sm"
                style={{ justifyContent: 'center', fontSize: 11.5 }}
                onClick={onClose}
              >
                Open Patient Chart &rarr;
              </Link>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 12.5 }}>
              <div>
                <div
                  style={{
                    fontSize: 11,
                    color: '#64748B',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <Calendar size={12} /> Consent Date
                </div>
                <div style={{ fontWeight: 700, color: '#0F172A', marginTop: 2, fontSize: 14 }}>
                  {formatDisplayDate(record.signedDate)}
                </div>
              </div>

              <div>
                <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>Original File</div>
                <div
                  style={{
                    fontWeight: 600,
                    color: '#334155',
                    marginTop: 2,
                    wordBreak: 'break-word',
                  }}
                >
                  {record.originalFileName}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>Format</div>
                  <div style={{ fontWeight: 700, color: '#0F172A', marginTop: 2 }}>
                    {record.fileExt.toUpperCase()}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>File Size</div>
                  <div
                    style={{
                      fontWeight: 700,
                      color: '#0F172A',
                      marginTop: 2,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {formatFileSize(record.fileSizeBytes)}
                  </div>
                </div>
              </div>

              <div
                style={{
                  marginTop: 4,
                  paddingTop: 10,
                  borderTop: '1px solid #F1F5F9',
                  fontSize: 11.5,
                  color: '#64748B',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 3,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5,
                    color: '#059669',
                    fontWeight: 600,
                  }}
                >
                  <ShieldCheck size={13} /> Saved securely to patient chart
                </div>
                <div>Uploaded by: {record.uploadedBy}</div>
                <div>Filed on: {formatDisplayDateTime(record.uploadedAt)}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ConsentPreviewModal({
  record,
  onClose,
  onEdit,
}: ConsentPreviewModalProps) {
  if (!record) return null;
  return (
    <ConsentPreviewContent
      key={record.id}
      record={record}
      onClose={onClose}
      onEdit={onEdit}
    />
  );
}
