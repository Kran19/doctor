'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Layers, Search, User, CheckCircle2, Clock, ArrowRight, RefreshCw, Plus
} from 'lucide-react';
import { usePatientStore, type Patient } from '@/store';
import { patientApi, treatmentProtocolApi } from '@/services/apiClient';
import TreatmentProtocolManager from '@/components/TreatmentProtocolManager';

interface ClinicProtocolSummary {
  caseId: string;
  patientId?: string;
  protocol: any;
  sessions: any[];
  updatedAt?: string;
}

export default function DoctorProtocolsPage() {
  const { patients: storePatients } = usePatientStore();
  const [backendPatients, setBackendPatients] = useState<Patient[]>([]);
  const [allProtocols, setAllProtocols] = useState<ClinicProtocolSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const [patRes, protoRes] = await Promise.all([
        patientApi.getAll().catch(() => null),
        treatmentProtocolApi.getAll().catch(() => null),
      ]);
      if (patRes?.success && Array.isArray(patRes.data)) {
        const mapped: Patient[] = patRes.data.map((p: any) => ({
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
        }));
        setBackendPatients(mapped);
      }
      if (protoRes?.success && Array.isArray(protoRes.data)) {
        setAllProtocols(protoRes.data);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const mergedPatients = useMemo(() => {
    const map = new Map<string, Patient>();
    for (const p of storePatients) map.set(p.id, p);
    for (const p of backendPatients) {
      if (!map.has(p.id)) map.set(p.id, p);
    }
    return Array.from(map.values());
  }, [storePatients, backendPatients]);

  // Auto-select the first patient who has an active protocol, or the first registered patient
  useEffect(() => {
    if (selectedPatientId || mergedPatients.length === 0) return;
    const withProtocol = allProtocols.find(p => p.patientId && mergedPatients.some(m => m.id === p.patientId));
    if (withProtocol?.patientId) {
      setSelectedPatientId(withProtocol.patientId);
    } else {
      setSelectedPatientId(mergedPatients[0].id);
    }
  }, [selectedPatientId, mergedPatients, allProtocols]);

  const filteredPatients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return mergedPatients;
    return mergedPatients.filter(p => {
      const name = `${p.firstName} ${p.lastName}`.toLowerCase();
      return (
        name.includes(q) ||
        (p.mrdNumber || '').toLowerCase().includes(q) ||
        (p.mobile || '').toLowerCase().includes(q)
      );
    });
  }, [mergedPatients, searchQuery]);

  const selectedPatient = useMemo(
    () => mergedPatients.find(p => p.id === selectedPatientId) || null,
    [mergedPatients, selectedPatientId]
  );

  const getPatientProtocolStats = (patientId: string) => {
    const list = allProtocols.filter(p => p.patientId === patientId || p.protocol?.patientId === patientId);
    const totalSessions = list.reduce((sum, item) => sum + (Array.isArray(item.sessions) ? item.sessions.length : 0), 0);
    const doneSessions = list.reduce(
      (sum, item) => sum + (Array.isArray(item.sessions) ? item.sessions.filter((s: any) => s.status === 'Done').length : 0),
      0
    );
    return { count: list.length, totalSessions, doneSessions };
  };

  return (
    <div className="page-container" style={{ maxWidth: 1440, margin: '0 auto', paddingBottom: 60 }}>
      {/* Page Header */}
      <div className="page-header" style={{ marginBottom: 20 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span style={{
              background: '#E0F2FE',
              color: '#0369A1',
              fontSize: 11,
              fontWeight: 800,
              padding: '3px 10px',
              borderRadius: 999,
              textTransform: 'uppercase',
              letterSpacing: '0.04em'
            }}>
              Separate from Visits • Patient-Level Section
            </span>
          </div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Layers size={24} color="#0284C7" />
            Treatment Protocols &amp; Multi-Session Tracker
          </h1>
          <p className="page-subtitle">
            Manage long-term multi-session treatment plans per patient independently of individual OPD visits.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button
            type="button"
            onClick={loadData}
            className="btn btn-outline btn-sm"
            style={{ background: '#FFFFFF', fontWeight: 700 }}
          >
            <RefreshCw size={14} /> Refresh
          </button>
          <Link href="/doctor/queue">
            <button type="button" className="btn btn-primary btn-sm" style={{ background: '#036d92', borderColor: '#036d92' }}>
              OPD Queue <ArrowRight size={14} />
            </button>
          </Link>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '300px minmax(0, 1fr)', gap: 18, alignItems: 'start' }}>
        {/* Left: Patient Selector Sidebar */}
        <div className="card" style={{ borderRadius: 12, border: '1px solid #E2E8F0', background: '#FFFFFF', overflow: 'hidden' }}>
          <div style={{ padding: '12px 14px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#0F172A', marginBottom: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span>Select Patient</span>
              <span style={{ fontSize: 11, color: '#64748B', fontWeight: 700 }}>{mergedPatients.length} Total</span>
            </div>
            <div style={{ position: 'relative' }}>
              <Search size={14} color="#94A3B8" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                className="form-input"
                placeholder="Search name, MRD, mobile..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                style={{ paddingLeft: 32, height: 34, fontSize: 12 }}
              />
            </div>
          </div>

          <div style={{ maxHeight: 620, overflowY: 'auto', padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {loading && mergedPatients.length === 0 ? (
              <div style={{ padding: 20, textAlign: 'center', fontSize: 12, color: '#64748B' }}>
                Loading patients...
              </div>
            ) : filteredPatients.length === 0 ? (
              <div style={{ padding: 20, textAlign: 'center', fontSize: 12, color: '#64748B' }}>
                No registered patients found.
              </div>
            ) : (
              filteredPatients.map(pat => {
                const isSelected = pat.id === selectedPatientId;
                const stats = getPatientProtocolStats(pat.id);
                return (
                  <button
                    key={pat.id}
                    type="button"
                    onClick={() => setSelectedPatientId(pat.id)}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: 8,
                      border: isSelected ? '1.5px solid #0284C7' : '1px solid #E2E8F0',
                      background: isSelected ? '#F0F9FF' : '#FFFFFF',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <span style={{ fontWeight: 800, fontSize: 13, color: '#0F172A' }}>
                        {pat.firstName} {pat.lastName}
                      </span>
                      {stats.count > 0 && (
                        <span style={{
                          fontSize: 10,
                          fontWeight: 800,
                          padding: '2px 7px',
                          borderRadius: 999,
                          background: stats.totalSessions > 0 && stats.doneSessions >= stats.totalSessions ? '#DCFCE7' : '#DBEAFE',
                          color: stats.totalSessions > 0 && stats.doneSessions >= stats.totalSessions ? '#15803D' : '#1D4ED8'
                        }}>
                          {stats.doneSessions}/{stats.totalSessions} Done
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 11, color: '#64748B', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span style={{ fontFamily: 'monospace' }}>{pat.mrdNumber || pat.id}</span>
                      {pat.mobile && <><span>•</span><span>{pat.mobile}</span></>}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Standalone Treatment Protocol Manager */}
        <div style={{ minWidth: 0 }}>
          {selectedPatient ? (
            <>
              <div style={{
                background: '#FFFFFF',
                border: '1px solid #E2E8F0',
                borderRadius: 12,
                padding: '12px 18px',
                marginBottom: 14,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 10
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{
                    width: 38,
                    height: 38,
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, #0284C7, #0369A1)',
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 900,
                    fontSize: 14
                  }}>
                    {(selectedPatient.firstName?.[0] || 'P').toUpperCase()}{(selectedPatient.lastName?.[0] || '').toUpperCase()}
                  </div>
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 900, color: '#0F172A' }}>
                      {selectedPatient.firstName} {selectedPatient.lastName}
                    </div>
                    <div style={{ fontSize: 12, color: '#64748B' }}>
                      {selectedPatient.mrdNumber || selectedPatient.id} • {selectedPatient.age} Yrs • {selectedPatient.gender === 'M' ? 'Male' : 'Female'}
                      {selectedPatient.mobile ? ` • ${selectedPatient.mobile}` : ''}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <Link href={`/doctor/patients/${selectedPatient.id}/history`}>
                    <button type="button" className="btn btn-outline btn-sm" style={{ fontSize: 12 }}>
                      <Clock size={13} /> Visit History
                    </button>
                  </Link>
                  <Link href={`/doctor/patients/${selectedPatient.id}/protocols`}>
                    <button type="button" className="btn btn-outline btn-sm" style={{ fontSize: 12, borderColor: '#0284C7', color: '#0369A1' }}>
                      Direct Link ↗
                    </button>
                  </Link>
                </div>
              </div>

              <TreatmentProtocolManager
                key={selectedPatient.id}
                patientId={selectedPatient.id}
                patientName={`${selectedPatient.firstName} ${selectedPatient.lastName}`}
                mode="doctor"
                standalone={true}
                onChanged={() => {
                  treatmentProtocolApi.getAll().then(res => {
                    if (res?.success && Array.isArray(res.data)) setAllProtocols(res.data);
                  }).catch(() => {});
                }}
              />
            </>
          ) : (
            <div className="card" style={{ padding: 48, textAlign: 'center', color: '#64748B' }}>
              <Layers size={36} color="#94A3B8" style={{ margin: '0 auto 10px' }} />
              <div style={{ fontWeight: 800, color: '#0F172A', fontSize: 15 }}>Select a patient to manage Treatment Protocols</div>
              <div style={{ fontSize: 12.5, marginTop: 4 }}>
                All protocols and sessions are saved per patient and stay completely separate from individual visits.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
