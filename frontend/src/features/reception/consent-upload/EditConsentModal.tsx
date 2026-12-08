'use client';

import React, { useEffect, useState } from 'react';
import { X, Save, AlertCircle, Calendar } from 'lucide-react';
import { getTodayYmd, type ConsentUploadRecord } from '@/lib/consentUploads';

export interface EditConsentModalProps {
  record: ConsentUploadRecord | null;
  onClose: () => void;
  onSaved: (updated: ConsentUploadRecord) => void;
}

function EditConsentForm({
  record,
  onClose,
  onSaved,
}: {
  record: ConsentUploadRecord;
  onClose: () => void;
  onSaved: (updated: ConsentUploadRecord) => void;
}) {
  const [signedDate, setSignedDate] = useState(record.signedDate || getTodayYmd());
  const [title, setTitle] = useState(record.title || record.originalFileName || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saving, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signedDate) {
      setError('Please select a valid date.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/consent-uploads', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: record.id,
          signedDate,
          title: title.trim() || record.originalFileName,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not update consent date.');
      }
      onSaved(data.record);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save changes right now.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Edit Consent Date"
      onClick={() => !saving && onClose()}
    >
      <div className="modal modal-sm" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header" style={{ padding: '16px 20px', background: '#F8FAFC' }}>
          <div>
            <h3 className="modal-title" style={{ margin: 0, fontSize: 16 }}>
              Edit Consent Record
            </h3>
            <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
              {record.patientName} ({record.mrdNumber})
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => !saving && onClose()}
            aria-label="Close edit dialog"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {error && (
              <div
                role="alert"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  color: '#991B1B',
                  fontSize: 12.5,
                  fontWeight: 600,
                }}
              >
                <AlertCircle size={15} />
                <span>{error}</span>
              </div>
            )}

            <div className="form-group">
              <label htmlFor="edit-consent-date" className="form-label required">
                Consent Date
              </label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  id="edit-consent-date"
                  type="date"
                  className="form-input"
                  value={signedDate}
                  onChange={(e) => setSignedDate(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setSignedDate(getTodayYmd())}
                  title="Set to today's date"
                >
                  <Calendar size={13} /> Today
                </button>
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="edit-consent-label" className="form-label">
                File Label (Optional)
              </label>
              <input
                id="edit-consent-label"
                type="text"
                className="form-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={record.originalFileName}
              />
            </div>
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-ghost"
              disabled={saving}
              onClick={onClose}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={15} /> {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function EditConsentModal({
  record,
  onClose,
  onSaved,
}: EditConsentModalProps) {
  if (!record) return null;
  return <EditConsentForm key={record.id} record={record} onClose={onClose} onSaved={onSaved} />;
}
