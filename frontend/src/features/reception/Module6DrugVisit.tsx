'use client';

import React, { useState, useEffect } from 'react';
import {
  Pill,
  Scissors,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Stethoscope,
  PackageCheck,
  Calendar,
} from 'lucide-react';
import type { PharmacyPatientRequest } from '@/store';
import { cleanDoctorName } from './intakeUtils';

export interface Module6DrugVisitProps {
  viewMode: 'all' | 'single';
  activeCaseNumber: string;
  activeRequest: PharmacyPatientRequest | null;
  allPatientRequests: PharmacyPatientRequest[];
  isRefreshing: boolean;
  onRefresh: () => void;
}

function formatVisitDateTime(raw?: string) {
  if (!raw) return '—';
  const ts = Date.parse(raw);
  if (isNaN(ts)) return raw;
  const d = new Date(ts);
  return `${d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })} · ${d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

export default function Module6DrugVisit({
  viewMode,
  activeCaseNumber,
  activeRequest,
  allPatientRequests,
  isRefreshing,
  onRefresh,
}: Module6DrugVisitProps) {
  const [selectedCaseId, setSelectedCaseId] = useState<string>(activeCaseNumber);

  useEffect(() => {
    setSelectedCaseId(activeCaseNumber);
  }, [activeCaseNumber]);

  const displayedRequest =
    (selectedCaseId && selectedCaseId.toLowerCase() !== activeCaseNumber.toLowerCase()
      ? allPatientRequests.find(r => (r.caseId || '').toLowerCase() === selectedCaseId.toLowerCase())
      : activeRequest) || null;

  const displayedCaseId = displayedRequest?.caseId || selectedCaseId || activeCaseNumber;
  const isApproved = displayedRequest?.status === 'COMPLETED';
  const medicines = Array.isArray(displayedRequest?.medicines) ? displayedRequest!.medicines : [];
  const procedureSupplies = Array.isArray(displayedRequest?.procedureSupplies)
    ? displayedRequest!.procedureSupplies
    : [];
  const totalItems = medicines.length + procedureSupplies.length;

  const statusText = isApproved
    ? 'Pharmacist Approved (Mark Completed ✓)'
    : displayedRequest?.status === 'IN_PROGRESS'
      ? 'Pharmacy In Progress — Awaiting Mark Completed ✓'
      : displayedRequest?.status === 'PENDING'
        ? 'Pending Pharmacist Approval'
        : 'No Pharmacy Request Approved';

  return (
    <div
      id="section-drug-visit"
      data-testid="section-drug-visit"
      style={{
        scrollMarginTop: 128,
        marginBottom: viewMode === 'all' ? 28 : 0,
      }}
    >
      {/* Clean Section Header */}
      <div
        className="patient-module-header"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 9,
              background: isApproved ? '#ECFDF5' : '#FEF2F2',
              color: isApproved ? '#059669' : '#DC2626',
              border: `1px solid ${isApproved ? '#A7F3D0' : '#FECACA'}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Pill size={17} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: 16, fontWeight: 800, color: '#0F172A', margin: 0 }}>
                Drug Visit
              </h2>
              <span
                style={{
                  fontSize: 11.5,
                  fontFamily: 'monospace',
                  fontWeight: 700,
                  color: '#0369A1',
                  background: '#F0F9FF',
                  padding: '2px 8px',
                  borderRadius: 6,
                  border: '1px solid #BAE6FD',
                }}
              >
                {displayedCaseId}
              </span>
              <span
                data-testid="drug-visit-header-pill"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 11.5,
                  fontWeight: 900,
                  letterSpacing: '0.04em',
                  padding: '2px 10px',
                  borderRadius: 999,
                  background: isApproved ? '#ECFDF5' : '#FEF2F2',
                  color: isApproved ? '#047857' : '#B91C1C',
                  border: `1px solid ${isApproved ? '#A7F3D0' : '#FECACA'}`,
                }}
              >
                {isApproved ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                {isApproved ? 'YES' : 'NO'}
              </span>
            </div>
            <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
              Pharmacist approval status, dispensed medicines/drugs &amp; procedure supplies
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {selectedCaseId.toLowerCase() !== activeCaseNumber.toLowerCase() && (
            <button
              type="button"
              onClick={() => setSelectedCaseId(activeCaseNumber)}
              className="btn btn-outline btn-sm"
              style={{ fontSize: 12, fontWeight: 700, background: '#FFFFFF' }}
            >
              Back to Active Case
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            data-testid="drug-visit-refresh-btn"
            className="btn btn-outline btn-sm"
            style={{
              fontSize: 12,
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: '#FFFFFF',
            }}
          >
            <RefreshCw size={13} className={isRefreshing ? 'spin' : ''} />
            Sync Pharmacy
          </button>
        </div>
      </div>

      {/* Prominent YES / NO Pharmacist Approval Status Banner */}
      <div
        data-testid="drug-visit-status-card"
        style={{
          background: isApproved
            ? 'linear-gradient(135deg, #ECFDF5 0%, #F0FDF4 100%)'
            : 'linear-gradient(135deg, #FEF2F2 0%, #FFF7F7 100%)',
          border: `1.5px solid ${isApproved ? '#6EE7B7' : '#FECACA'}`,
          borderRadius: 14,
          padding: '18px 20px',
          marginBottom: 16,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flex: '1 1 320px' }}>
          <div
            data-testid="drug-visit-yes-no-badge"
            style={{
              minWidth: 74,
              height: 54,
              borderRadius: 12,
              background: isApproved ? '#059669' : '#DC2626',
              color: '#FFFFFF',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: isApproved
                ? '0 4px 12px rgba(5, 150, 105, 0.25)'
                : '0 4px 12px rgba(220, 38, 38, 0.22)',
              flexShrink: 0,
              padding: '0 14px',
            }}
          >
            <span style={{ fontSize: 20, fontWeight: 900, letterSpacing: '0.06em', lineHeight: 1 }}>
              {isApproved ? 'YES' : 'NO'}
            </span>
            <span style={{ fontSize: 9.5, fontWeight: 700, opacity: 0.9, marginTop: 2, textTransform: 'uppercase' }}>
              Drug Visit
            </span>
          </div>

          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: 15,
                fontWeight: 900,
                color: isApproved ? '#065F46' : '#991B1B',
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                flexWrap: 'wrap',
              }}
            >
              {isApproved ? <PackageCheck size={17} color="#059669" /> : <Clock size={16} color="#DC2626" />}
              <span>{statusText}</span>
            </div>
            <div
              style={{
                fontSize: 12.5,
                color: isApproved ? '#047857' : '#7F1D1D',
                marginTop: 4,
                lineHeight: 1.45,
              }}
            >
              {isApproved
                ? `Pharmacist marked Case ${displayedCaseId} as Completed. Full drug, medicine, and procedure supply details are shown below.`
                : displayedRequest
                  ? `Pharmacy request is currently "${displayedRequest.status.replace('_', ' ')}" and has not been marked Completed yet. Status stays NO until Pharmacist clicks "Mark Completed ✓".`
                  : `No medicines or procedure supplies have been approved by Pharmacy for Case ${displayedCaseId}.`}
            </div>
            {displayedRequest && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  marginTop: 7,
                  fontSize: 11.5,
                  color: '#475569',
                  flexWrap: 'wrap',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
                  <Stethoscope size={12} color="#64748B" />
                  {cleanDoctorName(displayedRequest.doctorName)}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Calendar size={12} color="#64748B" />
                  {isApproved ? 'Approved: ' : 'Requested: '}
                  <strong>{formatVisitDateTime(isApproved ? (displayedRequest.updatedAt || displayedRequest.requestedAt) : displayedRequest.requestedAt)}</strong>
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Right Summary Counters */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <div
            style={{
              background: '#FFFFFF',
              border: `1px solid ${isApproved ? '#A7F3D0' : '#FECACA'}`,
              borderRadius: 10,
              padding: '8px 14px',
              minWidth: 96,
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 10, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
              Medicines
            </div>
            <div style={{ fontSize: 17, fontWeight: 900, color: '#0F172A', marginTop: 1 }}>
              {isApproved ? medicines.length : 0}
            </div>
          </div>
          <div
            style={{
              background: '#FFFFFF',
              border: `1px solid ${isApproved ? '#A7F3D0' : '#FECACA'}`,
              borderRadius: 10,
              padding: '8px 14px',
              minWidth: 116,
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 10, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
              Proc. Supplies
            </div>
            <div style={{ fontSize: 17, fontWeight: 900, color: '#0F172A', marginTop: 1 }}>
              {isApproved ? procedureSupplies.length : 0}
            </div>
          </div>
          <div
            style={{
              background: '#FFFFFF',
              border: `1px solid ${isApproved ? '#A7F3D0' : '#FECACA'}`,
              borderRadius: 10,
              padding: '8px 14px',
              minWidth: 92,
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 10, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
              Approved
            </div>
            <div
              style={{
                fontSize: 17,
                fontWeight: 900,
                color: isApproved ? '#059669' : '#DC2626',
                marginTop: 1,
              }}
            >
              {isApproved ? 'YES' : 'NO'}
            </div>
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* APPROVED (YES): SHOW FULL DRUGS / MEDICINES & PROCEDURE SUPPLIES */}
      {/* ============================================================ */}
      {isApproved ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* 1. Drugs / Medicines Table */}
          <div
            className="card"
            data-testid="drug-visit-medicines-card"
            style={{
              border: '1px solid #E2E8F0',
              borderRadius: 12,
              boxShadow: '0 1px 4px rgba(15,23,42,0.03)',
            }}
          >
            <div
              className="card-header"
              style={{
                padding: '13px 18px',
                borderBottom: '1px solid #F1F5F9',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <div
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 8,
                    background: '#EFF6FF',
                    color: '#0369A1',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Pill size={15} />
                </div>
                <div>
                  <div style={{ fontSize: 14.5, fontWeight: 800, color: '#0F172A' }}>
                    Drugs &amp; Medicines
                  </div>
                  <div style={{ fontSize: 11.5, color: '#64748B' }}>
                    Prescribed &amp; pharmacist-approved medications for this visit
                  </div>
                </div>
              </div>
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 800,
                  padding: '3px 10px',
                  borderRadius: 999,
                  background: medicines.length > 0 ? '#ECFDF5' : '#F1F5F9',
                  color: medicines.length > 0 ? '#047857' : '#64748B',
                  border: `1px solid ${medicines.length > 0 ? '#A7F3D0' : '#E2E8F0'}`,
                }}
              >
                {medicines.length} {medicines.length === 1 ? 'Medicine' : 'Medicines'}
              </span>
            </div>

            <div className="card-body" style={{ padding: '14px 18px' }}>
              {medicines.length === 0 ? (
                <div
                  style={{
                    padding: '18px 16px',
                    background: '#F8FAFC',
                    borderRadius: 8,
                    border: '1px dashed #CBD5E1',
                    textAlign: 'center',
                    fontSize: 12.5,
                    color: '#64748B',
                  }}
                >
                  No oral/topical medicines in this approved drug visit (0 items).
                </div>
              ) : (
                <div
                  className="table-container"
                  style={{ border: '1px solid #E2E8F0', borderRadius: 8, overflowX: 'auto' }}
                >
                  <table style={{ width: '100%', minWidth: 620, borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                        <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748B', width: 38 }}>#</th>
                        <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Drug / Medicine</th>
                        <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Dose &amp; Frequency</th>
                        <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Duration</th>
                        <th style={{ padding: '9px 12px', textAlign: 'center', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Qty</th>
                        <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Instructions</th>
                        <th style={{ padding: '9px 12px', textAlign: 'center', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Approved</th>
                      </tr>
                    </thead>
                    <tbody>
                      {medicines.map((med, idx) => (
                        <tr key={med.id || `med-${idx}`} style={{ borderBottom: '1px solid #F1F5F9' }}>
                          <td style={{ padding: '10px 12px', fontSize: 12.5, fontWeight: 700, color: '#64748B' }}>
                            {idx + 1}
                          </td>
                          <td style={{ padding: '10px 12px' }}>
                            <div style={{ fontSize: 13, fontWeight: 800, color: '#0F172A' }}>
                              {med.brandName || med.drugName || med.genericName || 'Medicine'}
                            </div>
                            {(med.genericName || med.manufacturer) && (
                              <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 2 }}>
                                {[med.genericName, med.manufacturer].filter(Boolean).join(' · ')}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: '10px 12px', fontSize: 12.5, color: '#334155', fontWeight: 600 }}>
                            {[med.dosage, med.frequency].filter(Boolean).join(' · ') || '—'}
                          </td>
                          <td style={{ padding: '10px 12px', fontSize: 12.5, color: '#334155' }}>
                            {med.duration || '—'}
                          </td>
                          <td style={{ padding: '10px 12px', textAlign: 'center', fontSize: 13, fontWeight: 800, color: '#0F172A' }}>
                            {med.quantity ?? 1}
                          </td>
                          <td style={{ padding: '10px 12px', fontSize: 12, color: '#475569' }}>
                            {med.instructions || '—'}
                          </td>
                          <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                fontSize: 11,
                                fontWeight: 800,
                                padding: '2px 9px',
                                borderRadius: 999,
                                background: '#ECFDF5',
                                color: '#047857',
                                border: '1px solid #A7F3D0',
                              }}
                            >
                              <CheckCircle2 size={11} /> YES
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* 2. Procedure Supplies Table */}
          <div
            className="card"
            data-testid="drug-visit-supplies-card"
            style={{
              border: '1px solid #E2E8F0',
              borderRadius: 12,
              boxShadow: '0 1px 4px rgba(15,23,42,0.03)',
            }}
          >
            <div
              className="card-header"
              style={{
                padding: '13px 18px',
                borderBottom: '1px solid #F1F5F9',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <div
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 8,
                    background: '#F5F3FF',
                    color: '#6D28D9',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Scissors size={15} />
                </div>
                <div>
                  <div style={{ fontSize: 14.5, fontWeight: 800, color: '#0F172A' }}>
                    Procedure Supplies &amp; Consumables
                  </div>
                  <div style={{ fontSize: 11.5, color: '#64748B' }}>
                    Approved surgical &amp; clinical procedure supplies issued by Pharmacy
                  </div>
                </div>
              </div>
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 800,
                  padding: '3px 10px',
                  borderRadius: 999,
                  background: procedureSupplies.length > 0 ? '#ECFDF5' : '#F1F5F9',
                  color: procedureSupplies.length > 0 ? '#047857' : '#64748B',
                  border: `1px solid ${procedureSupplies.length > 0 ? '#A7F3D0' : '#E2E8F0'}`,
                }}
              >
                {procedureSupplies.length} {procedureSupplies.length === 1 ? 'Supply' : 'Supplies'}
              </span>
            </div>

            <div className="card-body" style={{ padding: '14px 18px' }}>
              {procedureSupplies.length === 0 ? (
                <div
                  style={{
                    padding: '18px 16px',
                    background: '#F8FAFC',
                    borderRadius: 8,
                    border: '1px dashed #CBD5E1',
                    textAlign: 'center',
                    fontSize: 12.5,
                    color: '#64748B',
                  }}
                >
                  No procedure supplies in this approved drug visit (0 items).
                </div>
              ) : (
                <div
                  className="table-container"
                  style={{ border: '1px solid #E2E8F0', borderRadius: 8, overflowX: 'auto' }}
                >
                  <table style={{ width: '100%', minWidth: 600, borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                        <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748B', width: 38 }}>#</th>
                        <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Supply / Instrument</th>
                        <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Code / ID</th>
                        <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Category</th>
                        <th style={{ padding: '9px 12px', textAlign: 'center', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Quantity</th>
                        <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Notes</th>
                        <th style={{ padding: '9px 12px', textAlign: 'center', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Approved</th>
                      </tr>
                    </thead>
                    <tbody>
                      {procedureSupplies.map((sup, idx) => (
                        <tr key={sup.id || `sup-${idx}`} style={{ borderBottom: '1px solid #F1F5F9' }}>
                          <td style={{ padding: '10px 12px', fontSize: 12.5, fontWeight: 700, color: '#64748B' }}>
                            {idx + 1}
                          </td>
                          <td style={{ padding: '10px 12px', fontSize: 13, fontWeight: 800, color: '#0F172A' }}>
                            {sup.name || 'Procedure Supply'}
                          </td>
                          <td style={{ padding: '10px 12px', fontFamily: 'monospace', fontSize: 12, fontWeight: 700, color: '#0369A1' }}>
                            {sup.code || '—'}
                          </td>
                          <td style={{ padding: '10px 12px', fontSize: 12.5, color: '#475569' }}>
                            {sup.category || 'Clinical Supply'}
                          </td>
                          <td style={{ padding: '10px 12px', textAlign: 'center', fontSize: 13, fontWeight: 800, color: '#0F172A' }}>
                            {sup.quantity ?? 1} {sup.unit || 'Nos'}
                          </td>
                          <td style={{ padding: '10px 12px', fontSize: 12, color: '#475569' }}>
                            {sup.notes || '—'}
                          </td>
                          <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                fontSize: 11,
                                fontWeight: 800,
                                padding: '2px 9px',
                                borderRadius: 999,
                                background: '#ECFDF5',
                                color: '#047857',
                                border: '1px solid #A7F3D0',
                              }}
                            >
                              <CheckCircle2 size={11} /> YES
                            </span>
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
      ) : (
        /* NOT APPROVED (NO) PANEL */
        <div
          className="card"
          data-testid="drug-visit-not-approved-panel"
          style={{
            border: '1px solid #E2E8F0',
            borderRadius: 12,
            boxShadow: '0 1px 4px rgba(15,23,42,0.03)',
          }}
        >
          <div className="card-body" style={{ padding: '28px 22px', textAlign: 'center' }}>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 12,
                background: '#FEF2F2',
                border: '1px solid #FECACA',
                color: '#DC2626',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 12,
              }}
            >
              <XCircle size={24} />
            </div>
            <div style={{ fontSize: 16, fontWeight: 900, color: '#0F172A' }}>
              Drug Visit: <span style={{ color: '#DC2626' }}>NO</span>
            </div>
            <p style={{ fontSize: 13, color: '#64748B', maxWidth: 520, margin: '6px auto 0', lineHeight: 1.55 }}>
              {displayedRequest
                ? `Pharmacist has not clicked "Mark Completed ✓" for Case ${displayedCaseId} yet (Current status: ${displayedRequest.status.replace('_', ' ')}). Once approved on the Pharmacy Requests board, this will automatically turn YES and display all ${totalItems} item${totalItems === 1 ? '' : 's'} (drugs, medicines & procedure supplies).`
                : `No pharmacy request has been completed for Case ${displayedCaseId}. Once Doctor sends medicines or procedure supplies and Pharmacist marks it Completed ✓, Drug Visit will show YES with full details.`}
            </p>
            {displayedRequest && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 10,
                  marginTop: 14,
                  padding: '6px 14px',
                  borderRadius: 999,
                  background: '#FFFBEB',
                  border: '1px solid #FDE68A',
                  color: '#92400E',
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                <Clock size={13} />
                <span>
                  Awaiting Pharmacy: {medicines.length} {medicines.length === 1 ? 'Medicine' : 'Medicines'} · {procedureSupplies.length} Procedure {procedureSupplies.length === 1 ? 'Supply' : 'Supplies'}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* All Visits Drug Visit Log (for multi-visit visibility) */}
      {allPatientRequests.length > 0 && (
        <div
          className="card"
          data-testid="drug-visit-history-card"
          style={{
            marginTop: 16,
            border: '1px solid #E2E8F0',
            borderRadius: 12,
            boxShadow: '0 1px 4px rgba(15,23,42,0.03)',
          }}
        >
          <div
            className="card-header"
            style={{
              padding: '13px 18px',
              borderBottom: '1px solid #F1F5F9',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <div>
              <div style={{ fontSize: 14, fontWeight: 800, color: '#0F172A' }}>
                Patient Drug Visit History
              </div>
              <div style={{ fontSize: 11.5, color: '#64748B' }}>
                Pharmacy approval record across all visits for this patient
              </div>
            </div>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: '#64748B', background: '#F1F5F9', padding: '2px 9px', borderRadius: 999 }}>
              {allPatientRequests.length} {allPatientRequests.length === 1 ? 'Visit' : 'Visits'}
            </span>
          </div>

          <div className="card-body" style={{ padding: '12px 18px' }}>
            <div className="table-container" style={{ border: '1px solid #E2E8F0', borderRadius: 8, overflowX: 'auto' }}>
              <table style={{ width: '100%', minWidth: 620, borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                    <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Case ID</th>
                    <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Date</th>
                    <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Doctor</th>
                    <th style={{ padding: '9px 12px', textAlign: 'center', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Medicines</th>
                    <th style={{ padding: '9px 12px', textAlign: 'center', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Proc. Supplies</th>
                    <th style={{ padding: '9px 12px', textAlign: 'center', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Drug Visit</th>
                    <th style={{ padding: '9px 12px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {allPatientRequests.map(req => {
                    const rowApproved = req.status === 'COMPLETED';
                    const isSelected = req.caseId.toLowerCase() === displayedCaseId.toLowerCase();
                    const isCurrent = req.caseId.toLowerCase() === activeCaseNumber.toLowerCase();
                    return (
                      <tr
                        key={req.id || req.caseId}
                        style={{
                          borderBottom: '1px solid #F1F5F9',
                          background: isSelected ? '#F8FAFC' : '#FFFFFF',
                        }}
                      >
                        <td style={{ padding: '10px 12px', fontFamily: 'monospace', fontSize: 12, fontWeight: 800, color: '#0369A1' }}>
                          {req.caseId}
                          {isCurrent && (
                            <span style={{ marginLeft: 6, fontSize: 10, fontFamily: 'inherit', fontWeight: 700, padding: '1px 6px', borderRadius: 999, background: '#E0F2FE', color: '#0369A1' }}>
                              Current
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '10px 12px', fontSize: 12, color: '#475569' }}>
                          {formatVisitDateTime(req.updatedAt || req.requestedAt)}
                        </td>
                        <td style={{ padding: '10px 12px', fontSize: 12.5, fontWeight: 600, color: '#0F172A' }}>
                          {cleanDoctorName(req.doctorName)}
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'center', fontSize: 12.5, fontWeight: 700 }}>
                          {Array.isArray(req.medicines) ? req.medicines.length : 0}
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'center', fontSize: 12.5, fontWeight: 700 }}>
                          {Array.isArray(req.procedureSupplies) ? req.procedureSupplies.length : 0}
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              fontSize: 11,
                              fontWeight: 900,
                              padding: '2px 10px',
                              borderRadius: 999,
                              background: rowApproved ? '#ECFDF5' : '#FEF2F2',
                              color: rowApproved ? '#047857' : '#B91C1C',
                              border: `1px solid ${rowApproved ? '#A7F3D0' : '#FECACA'}`,
                            }}
                          >
                            {rowApproved ? <CheckCircle2 size={11} /> : <XCircle size={11} />}
                            {rowApproved ? 'YES' : 'NO'}
                          </span>
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                          <button
                            type="button"
                            onClick={() => setSelectedCaseId(req.caseId)}
                            className="btn btn-outline btn-sm"
                            style={{
                              fontSize: 11.5,
                              fontWeight: 700,
                              padding: '4px 10px',
                              background: isSelected ? '#0F172A' : '#FFFFFF',
                              color: isSelected ? '#FFFFFF' : '#334155',
                              borderColor: isSelected ? '#0F172A' : '#CBD5E1',
                            }}
                          >
                            {isSelected ? 'Viewing' : 'View'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
