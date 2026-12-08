'use client';
import { useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  User, Search, Clock, FileText, Stethoscope,
  Phone, Eye, Activity, Play, ArrowLeft
} from 'lucide-react';
import { usePatientStore, useConsultationStore, Patient } from '@/store';
import Pagination from '@/components/Pagination';

export default function DoctorPatientListPage() {
  const router = useRouter();
  const { patients } = usePatientStore();
  const { initSession } = useConsultationStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const filteredPatients = useMemo(() => {
    if (!searchQuery.trim()) return patients;
    const q = searchQuery.toLowerCase();
    return patients.filter(p =>
      p.firstName.toLowerCase().includes(q) ||
      p.lastName.toLowerCase().includes(q) ||
      p.mrdNumber.toLowerCase().includes(q) ||
      p.mobile.includes(q) ||
      (p.city && p.city.toLowerCase().includes(q))
    );
  }, [patients, searchQuery]);

  const paginatedPatients = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredPatients.slice(start, start + pageSize);
  }, [filteredPatients, page, pageSize]);

  const handleStartDirectEncounter = (patient: Patient) => {
    const caseId = `C${Date.now().toString().slice(-4)}-001-190926`;
    initSession(caseId, patient, {
      id: 'doc-1',
      name: 'Dr. Raj Valaki',
      specialization: 'Dermatology',
      initials: 'RV',
      avatarColor: '#036d92',
      room: 'Room 1'
    });
    router.push(`/doctor/consultation/${caseId}`);
  };

  return (
    <div className="page-container">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Patient Records & Medical File Lookup</h1>
          <p className="page-subtitle">Search registered hospital EHR files, historical diagnoses, past prescriptions, and open new consultation encounters.</p>
        </div>
      </div>

      {/* Search Input */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="filters-bar">
          <div className="search-input-wrap" style={{ flex: 1 }}>
            <Search className="search-icon" size={16} />
            <input
              type="text"
              className="form-input"
              placeholder="Search by patient name, MRD number, phone number, or city..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Directory Table */}
      <div className="card">
        <div className="card-header">
          <span className="card-title">
            <User size={16} color="#036d92" />
            Hospital EHR Patient Directory — {filteredPatients.length} Files
          </span>
        </div>

        <div className="table-container" style={{ border: 'none', borderRadius: 0 }}>
          <table>
            <thead>
              <tr>
                <th>MRD Number</th>
                <th>Patient Name</th>
                <th>Age / Sex</th>
                <th>Contact</th>
                <th>Location</th>
                <th>Blood</th>
                <th>Medical Flags</th>
                <th style={{ textAlign: 'right' }}>Clinical Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredPatients.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)' }}>
                    <div style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 6 }}>
                      No patients found
                    </div>
                    <div style={{ fontSize: '0.85rem', marginBottom: 16 }}>
                      {patients.length === 0
                        ? 'No patients registered in the hospital database yet. Register a patient from Reception check-in.'
                        : 'No patients match your search criteria.'}
                    </div>
                    {patients.length === 0 && (
                      <Link href="/reception/register">
                        <button className="btn btn-primary btn-sm" style={{ background: '#036d92', borderColor: '#036d92' }}>
                          Register Patient in Reception
                        </button>
                      </Link>
                    )}
                  </td>
                </tr>
              ) : (
                paginatedPatients.map(p => (
                  <tr key={p.id}>
                    <td>
                      <span className="badge badge-primary" style={{ fontFamily: 'monospace', fontWeight: 800 }}>
                        {p.mrdNumber}
                      </span>
                    </td>

                    <td>
                      <Link href={`/doctor/patients/${p.id}/history`} style={{ textDecoration: 'none' }}>
                        <div style={{ fontWeight: 700, color: 'var(--primary)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span>{p.firstName} {p.middleName ? p.middleName + ' ' : ''}{p.lastName}</span>
                          {p.isFoc && (
                            <span style={{ fontSize: 10, fontWeight: 900, background: '#FEF3C7', color: '#B45309', border: '1px solid #F59E0B', padding: '1px 6px', borderRadius: 999 }}>
                              FOC
                            </span>
                          )}
                        </div>
                      </Link>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        Registered: {p.createdAt}
                      </div>
                    </td>

                    <td>{p.age} Yrs / {p.gender}</td>

                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                        <Phone size={12} color="var(--text-muted)" />
                        {p.mobile}
                      </div>
                    </td>

                    <td>{p.city || 'Surat'}</td>

                    <td>
                      <span className="badge badge-danger">{p.bloodGroup || 'N/A'}</span>
                    </td>

                    <td>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {p.tags?.map(t => (
                          <span key={t} className="badge badge-warning" style={{ fontSize: 10 }}>{t}</span>
                        ))}
                      </div>
                    </td>

                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                        <Link href={`/doctor/patients/${p.id}/history`}>
                          <button className="btn btn-outline btn-sm" style={{ borderColor: '#036d92', color: '#036d92' }}>
                            <Activity size={13} /> History
                          </button>
                        </Link>

                        <button
                          onClick={() => handleStartDirectEncounter(p)}
                          className="btn btn-primary btn-sm"
                          style={{ background: '#036d92', borderColor: '#036d92' }}
                        >
                          <Play size={13} /> Consult
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          {filteredPatients.length > 0 && (
            <Pagination
              currentPage={page}
              totalItems={filteredPatients.length}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              pageSizeOptions={[5, 10, 20]}
            />
          )}
        </div>
      </div>
    </div>
  );
}
