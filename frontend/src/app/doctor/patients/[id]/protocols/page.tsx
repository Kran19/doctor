'use client';

import React, { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Clock, Layers } from 'lucide-react';
import { usePatientStore, type Patient } from '@/store';
import { patientApi } from '@/services/apiClient';
import TreatmentProtocolManager from '@/components/TreatmentProtocolManager';

export default function PatientStandaloneProtocolsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: patientId } = use(params);
  const { patients, getPatientById } = usePatientStore();
  const [backendPatient, setBackendPatient] = useState<Patient | null>(null);

  const storePatient = patients.find(p => p.id === patientId) || getPatientById(patientId) || null;
  const patient = storePatient || backendPatient;

  useEffect(() => {
    if (storePatient || !patientId) return;
    patientApi.getById(patientId)
      .then((res: any) => {
        const p = res?.success ? res.data : null;
        if (!p) return;
        setBackendPatient({
          id: p.id,
          mrdNumber: p.mrd_number || p.mrdNumber || '',
          firstName: p.first_name || p.firstName || (p.name ? p.name.split(' ')[0] : 'Patient'),
          lastName: p.last_name || p.lastName || (p.name ? p.name.split(' ').slice(1).join(' ') : ''),
          mobile: p.phone || p.mobile || '',
          email: p.email || '',
          age: Number(p.age) || 0,
          ageMonths: 0,
          ageDays: 0,
          gender: (p.gender || 'M') as any,
          language: 'English',
          bloodGroup: p.blood_group || p.bloodGroup || '',
          city: p.city || '',
          state: p.state || '',
          address: p.address || '',
          createdAt: p.created_at || '',
        });
      })
      .catch(() => {});
  }, [patientId, storePatient]);

  const patientFullName = patient ? `${patient.firstName} ${patient.lastName}`.trim() : 'Patient';

  return (
    <div className="page-container" style={{ maxWidth: 1380, margin: '0 auto', paddingBottom: 60 }}>
      {/* Top Patient Header */}
      <div style={{
        background: '#FFFFFF',
        border: '1px solid #E2E8F0',
        borderRadius: 14,
        padding: '14px 20px',
        marginBottom: 18,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 12
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Link
            href="/doctor/protocols"
            style={{
              width: 34,
              height: 34,
              borderRadius: '50%',
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              color: '#0369A1',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
            title="All Patient Protocols"
          >
            <ArrowLeft size={16} />
          </Link>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: 19, fontWeight: 900, color: '#0F172A', margin: 0 }}>
                {patientFullName}
              </h1>
              <span style={{
                background: '#E0F2FE',
                color: '#0369A1',
                fontSize: 11,
                fontWeight: 800,
                padding: '2px 9px',
                borderRadius: 999
              }}>
                Treatment Protocols • Separate from Visits
              </span>
            </div>
            <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
              {patient?.mrdNumber || patientId}
              {patient?.age ? ` • ${patient.age} Yrs` : ''}
              {patient?.gender ? ` • ${patient.gender === 'M' ? 'Male' : 'Female'}` : ''}
              {patient?.mobile ? ` • ${patient.mobile}` : ''}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <Link href="/doctor/protocols">
            <button type="button" className="btn btn-outline btn-sm" style={{ fontWeight: 700 }}>
              <Layers size={14} /> All Protocols
            </button>
          </Link>
          <Link href={`/doctor/patients/${patientId}/history`}>
            <button type="button" className="btn btn-outline btn-sm" style={{ fontWeight: 700 }}>
              <Clock size={14} /> Visit History
            </button>
          </Link>
        </div>
      </div>

      <TreatmentProtocolManager
        patientId={patientId}
        patientName={patientFullName}
        mode="doctor"
        standalone={true}
      />
    </div>
  );
}
