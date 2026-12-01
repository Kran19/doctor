'use client';
import React from 'react';
import Link from 'next/link';
import ProcedureConsentForm, { type ConsentPatientInfo } from '@/components/ProcedureConsentForm';

export interface Module5ConsentSectionProps {
  viewMode: 'all' | 'single';
  consentRecorded: boolean;
  consentFormPatientData: ConsentPatientInfo;
  onUpdateProcedure: (updated: { procedureName: string; bodyPart: string; totalSessions?: number; date?: string }) => void;
}

export default function Module5ConsentSection({
  viewMode,
  consentRecorded,
  consentFormPatientData,
  onUpdateProcedure,
}: Module5ConsentSectionProps) {
  return (
        <div
          id="section-consent"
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
            borderLeft: '5px solid #059669',
            marginBottom: 14,
            boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{
                background: '#059669',
                color: '#FFFFFF',
                fontWeight: 900,
                fontSize: 12,
                padding: '3px 10px',
                borderRadius: 6
              }}>
                Module 5
              </span>
              <h2 style={{ fontSize: 17, fontWeight: 900, color: 'var(--text-primary)', margin: 0 }}>
                Consent Forms
              </h2>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                • Multilingual legal consent generator (English, Gujarati, Hindi) for clinical procedures
              </span>
            </div>
            {consentRecorded ? (
              <span className="badge badge-success">Signed Consent Recorded ✓</span>
            ) : (
              <span className="badge badge-warning">Signature Pending</span>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Master Procedural Consent Catalog Banner & Integrated Form */}
            <div>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 10,
                padding: '10px 14px',
                background: '#F0FDF4',
                borderRadius: 8,
                border: '1px solid #BBF7D0',
                marginBottom: 10
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 900, color: '#166534' }}>
                    📑 Master Procedural Consent Catalog (12 Lessons &amp; Xerox Duplicates)
                  </span>
                  <span style={{ fontSize: 11.5, color: '#15803D' }}>
                    • Synced from Clinical Masters (/admin/consent-forms)
                  </span>
                </div>
                <Link
                  href="/admin/consent-forms"
                  style={{ fontSize: 11.5, fontWeight: 700, color: '#166534', textDecoration: 'none' }}
                >
                  Manage Master Templates ➔
                </Link>
              </div>

              <ProcedureConsentForm
                patient={consentFormPatientData}
                onUpdateProcedure={onUpdateProcedure}
                defaultCollapsed={false}
              />
            </div>
          </div>
        </div>
  );
}
