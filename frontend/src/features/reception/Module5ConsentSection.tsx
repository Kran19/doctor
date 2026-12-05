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
          {consentRecorded ? (
            <span className="badge badge-success" style={{ fontSize: 11.5, fontWeight: 700 }}>Signed ✓</span>
          ) : (
            <span className="badge badge-warning" style={{ fontSize: 11.5, fontWeight: 700 }}>Signature Pending</span>
          )}
        </div>

        <Link
          href="/admin/consent-forms"
          className="btn btn-outline btn-sm"
          style={{ fontSize: 12, fontWeight: 700, textDecoration: 'none' }}
        >
          Manage Templates →
        </Link>
      </div>

      <ProcedureConsentForm
        patient={consentFormPatientData}
        onUpdateProcedure={onUpdateProcedure}
        defaultCollapsed={viewMode === 'all'}
      />
    </div>
  );
}
