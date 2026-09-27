'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  SquareCheckBig, User, Search, Stethoscope, Clock, Calendar,
  CreditCard, Activity, CheckCircle2, AlertCircle, Heart,
  Printer, ArrowRight, ShieldAlert, Sparkles, Tag, X, QrCode,
  Users, UserPlus, RotateCcw, Check, ChevronRight, FileText
} from 'lucide-react';
import {
  usePatientStore, useQueueStore, useBillingStore, useUIStore, useAdminStore, useAppointmentStore, PATIENTS,
  type Patient, type Doctor, type VisitType, type BillingStatus, type QueueEntry, type PaymentMode
} from '@/store';
import { checkIn, generateClientId, type Tender } from '@/store/workflow';
import { atomic } from '@/store/persistence';

function CheckInContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedPatientId = searchParams.get('patientId');
  const preselectedAppointmentId = searchParams.get('appointmentId');

  const { patients, getPatientById } = usePatientStore();
  const { queue, doctors } = useQueueStore();
  const { addBill } = useBillingStore();
  const { addNotification } = useUIStore();
  const { settings } = useAdminStore();
  const { appointments } = useAppointmentStore();

  const lockRef = useRef(false);

  // Selected Patient State with reliable initial patient fallback
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(() => {
    if (preselectedPatientId) {
      return getPatientById(preselectedPatientId) || patients.find(p => p.id === preselectedPatientId) || null;
    }
    return patients[0] || PATIENTS[0] || null;
  });

  // Check-In Form Fields
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>(doctors[0]?.id || 'doc-1');
  const [visitType] = useState<VisitType>('Consultation');
  const [selectedAppointmentId, setSelectedAppointmentId] = useState<string>(preselectedAppointmentId || '');

  // Date & Time Selection State
  const [checkInDate, setCheckInDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>(() => {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
  });

  const format12HourTime = (time24: string) => {
    if (!time24) return new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    const [hStr, mStr] = time24.split(':');
    const h = parseInt(hStr, 10);
    const m = parseInt(mStr, 10);
    if (isNaN(h) || isNaN(m)) return time24;
    const period = h >= 12 ? 'PM' : 'AM';
    const hour12 = h % 12 || 12;
    return `${String(hour12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
  };

  // Billing Options
  const [feeAmount, setFeeAmount] = useState<number>(500);
  const [billingChoice, setBillingChoice] = useState<'PAY_NOW' | 'PAY_LATER' | 'FOC'>('PAY_NOW');
  const [focReason, setFocReason] = useState('Doctor Courtesy');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('CASH');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentProvider, setPaymentProvider] = useState('');

  // Whichever patient was registered is automatically selected for check-in
  useEffect(() => {
    if (preselectedPatientId) {
      const p = getPatientById(preselectedPatientId) || patients.find(x => x.id === preselectedPatientId);
      if (p) setSelectedPatient(p);
    } else {
      const latest = patients[0] || PATIENTS[0];
      if (latest) setSelectedPatient(latest);
    }
  }, [preselectedPatientId, patients, getPatientById]);

  const selectedDoctor = doctors.find(d => d.id === selectedDoctorId) || doctors[0];

  // Doctor waiting count
  const doctorWaitingCount = queue.filter(
    q => q.doctorId === selectedDoctor.id && (q.status === 'WAITING' || q.status === 'CALLING')
  ).length;

  const handleGenerateToken = () => {
    if (!selectedPatient) {
      alert('Please select a patient.');
      return;
    }
    // Direct open file without any payment slip or modal
    executeCheckIn();
  };

  const executeCheckIn = () => {
    const effectivePatient = selectedPatient || patients[0] || PATIENTS[0];
    if (!effectivePatient) {
      alert('Please select a patient.');
      return;
    }
    if (lockRef.current) return;
    lockRef.current = true;

    try {
      // Generate Encounter Case ID with 'C' prefix for clinical consistency
      const tokenIndex = queue.length + 1;
      const tokenCode = `C${String(tokenIndex).padStart(3, '0')}`;
      const dateFormatted = (checkInDate || new Date().toISOString().slice(0, 10)).replaceAll('-', '');
      const caseNumber = `${tokenCode}-001-${dateFormatted}`;
      const checkInTime = format12HourTime(selectedTimeSlot);

      let finalBilling: BillingStatus = 'PENDING';
      if (billingChoice === 'PAY_NOW' || feeAmount === 0) finalBilling = 'PAID';
      if (billingChoice === 'FOC') finalBilling = 'FOC';

      const tenders: Tender[] = (billingChoice === 'PAY_NOW' && feeAmount > 0) ? [{
        amount: feeAmount,
        mode: paymentMode,
        reference: paymentReference || `REC-${Date.now().toString().slice(-6)}`,
        provider: paymentProvider || (paymentMode === 'UPI' ? 'BHIM-UPI' : paymentMode === 'CARD' ? 'HDFC-POS' : 'Cash Counter')
      }] : [];

      const newEntry: Omit<QueueEntry, 'id'> = {
        caseNumber,
        tokenDisplay: tokenCode,
        patientId: effectivePatient.id,
        patientName: `${effectivePatient.firstName} ${effectivePatient.lastName}`,
        doctorId: selectedDoctor.id,
        doctorName: selectedDoctor.name,
        visitType,
        appointmentTime: checkInTime,
        checkInTime,
        age: effectivePatient.age,
        gender: effectivePatient.gender,
        city: effectivePatient.city || 'Surat',
        billingStatus: finalBilling,
        status: 'WAITING',
        stage: 'NURSING',
        vitalsRecorded: false,
        complaintsRecorded: false,
        isFoc: billingChoice === 'FOC',
        consultationFee: feeAmount
      };

      const freshRequestId = generateClientId();

      // Atomic checkIn handles addToQueue, generateBill, and payment recording
      atomic(() => {
        checkIn(newEntry, tenders, freshRequestId);
        if (selectedAppointmentId) {
          useAppointmentStore.getState().updateAppointment(selectedAppointmentId, { status: 'ARRIVED' });
        }
      });

      addNotification({
        type: 'success',
        message: `Checked in: ${effectivePatient.firstName} ${effectivePatient.lastName} → Token ${tokenCode} (${selectedDoctor.name}). Opening patient file...`
      });

      // Direct open patient file and auto-scroll to vitals section - NO payment slip
      router.push(`/reception/patients/${effectivePatient.id}#vitals`);
    } catch (err: any) {
      console.error('CHECKIN_ERROR_DETAILS:', err?.message, err?.stack || err);
      alert(err instanceof Error ? err.message : 'Check-in failed.');
    } finally {
      lockRef.current = false;
    }
  };

  return (
    <div className="page-container" style={{ maxWidth: 1400, margin: '0 auto', paddingBottom: 60 }}>
      {/* Main Header */}
      <div className="page-header" style={{ marginBottom: 20 }}>
        <div>
          <h1 className="page-title" style={{ fontSize: 24, fontWeight: 800 }}>
            Walk-In Management & Check-In Counter
          </h1>
        </div>
        <Link href="/reception/register">
          <button className="btn btn-outline" style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, background: '#FFF' }}>
            <UserPlus size={16} /> + Register New Patient
          </button>
        </Link>
      </div>

      {/* Main 2-Column Responsive Layout */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.25fr) minmax(360px, 1fr)', gap: 24, alignItems: 'start' }}>
        {/* Left Column: Patient & Doctor Setup + Vitals */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Patient Selector Card */}
          <div className="card" style={{ borderRadius: 'var(--radius-lg)', boxShadow: '0 4px 20px rgba(15,23,42,0.06)' }}>
            <div className="card-header" style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
              <span className="card-title" style={{ fontSize: 16, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--primary-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)' }}>
                  <User size={17} />
                </div>
                1. Patient Identification & Selection
              </span>
              <Link href="/reception/register">
                <button className="btn btn-ghost btn-sm" style={{ fontWeight: 700, color: 'var(--primary)' }}>
                  + Register New
                </button>
              </Link>
            </div>

            <div className="card-body" style={{ padding: 20 }}>
              {/* Selected Patient Banner */}
              {selectedPatient ? (
                <div style={{
                  padding: 16,
                  background: 'linear-gradient(135deg, rgba(99,102,241,0.06), rgba(6,182,212,0.05))',
                  borderRadius: 'var(--radius-md)',
                  border: '1.5px solid rgba(99,102,241,0.25)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div className="avatar avatar-md" style={{
                      width: 48,
                      height: 48,
                      borderRadius: '50%',
                      background: selectedPatient.gender === 'F' ? 'linear-gradient(135deg, #EC4899, #F43F5E)' : 'linear-gradient(135deg, #6366F1, #3B82F6)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#FFF',
                      fontWeight: 800,
                      fontSize: 16
                    }}>
                      {selectedPatient.firstName[0]}{selectedPatient.lastName[0]}
                    </div>
                    <div>
                      <div style={{ fontWeight: 900, fontSize: 16, color: 'var(--text-primary)' }}>
                        {selectedPatient.firstName} {selectedPatient.lastName}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 800, color: 'var(--primary)' }}>MRD: {selectedPatient.mrdNumber}</span>
                        <span>•</span>
                        <span>{selectedPatient.age} Yrs ({selectedPatient.gender === 'M' ? 'Male' : selectedPatient.gender === 'F' ? 'Female' : 'Other'})</span>
                        <span>•</span>
                        <span>Mob: {selectedPatient.mobile}</span>
                        <span>•</span>
                        <span>City: {selectedPatient.city || 'Surat'}</span>
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {selectedPatient.tags && selectedPatient.tags.length > 0 ? (
                      selectedPatient.tags.map(t => (
                        <span key={t} className="badge badge-warning" style={{ fontSize: 11, fontWeight: 700 }}>{t}</span>
                      ))
                    ) : (
                      <span className="badge badge-muted" style={{ fontSize: 11 }}>General OPD</span>
                    )}
                  </div>
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: '24px 16px', background: '#F8FAFC', borderRadius: 'var(--radius-md)', color: 'var(--text-muted)', border: '1px dashed var(--border)' }}>
                  No patient selected. Type in the search box above or click + Register New.
                </div>
              )}
            </div>
          </div>

          {/* Consulting Doctor & Schedule Assignment */}
          <div className="card" style={{ borderRadius: 'var(--radius-lg)', boxShadow: '0 4px 20px rgba(15,23,42,0.06)' }}>
            <div className="card-header" style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
              <span className="card-title" style={{ fontSize: 16, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--primary-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)' }}>
                  <Stethoscope size={17} />
                </div>
                2. Consulting Doctor & Appointment Schedule (Date & Time)
              </span>
            </div>

            <div className="card-body" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div className="form-group">
                <label className="form-label required" style={{ fontWeight: 700, marginBottom: 10 }}>Select Doctor</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                  {doctors.map(doc => {
                    const isSelected = selectedDoctorId === doc.id;
                    const count = queue.filter(q => q.doctorId === doc.id && (q.status === 'WAITING' || q.status === 'CALLING')).length;
                    return (
                      <div
                        key={doc.id}
                        onClick={() => setSelectedDoctorId(doc.id)}
                        style={{
                          padding: '12px 14px',
                          borderRadius: 'var(--radius-md)',
                          cursor: 'pointer',
                          border: isSelected ? '2px solid var(--primary)' : '1px solid var(--border)',
                          background: isSelected ? 'var(--primary-light)' : '#FFFFFF',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 12,
                          transition: 'var(--transition)',
                          boxShadow: isSelected ? '0 4px 12px rgba(99,102,241,0.15)' : 'none'
                        }}
                      >
                        <div className="avatar avatar-md" style={{
                          width: 40,
                          height: 40,
                          borderRadius: '50%',
                          background: doc.avatarColor || 'linear-gradient(135deg, #036d92, #0284c7)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#FFF',
                          fontWeight: 800,
                          fontSize: 13,
                          flexShrink: 0
                        }}>
                          {doc.initials}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 800, fontSize: 13, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {doc.name}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {doc.specialization} • {doc.room}
                          </div>
                        </div>
                        <span className={`badge ${count > 2 ? 'badge-warning' : 'badge-muted'}`} style={{ fontSize: 11, fontWeight: 700 }}>
                          {count} in queue
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Date & Time Selection */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
                <div className="form-group">
                  <label className="form-label required" style={{ fontWeight: 700, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Calendar size={15} color="var(--primary)" /> Date Selection
                  </label>
                  <input
                    type="date"
                    className="form-input"
                    style={{ fontWeight: 700, padding: '10px 14px', background: '#FFFFFF' }}
                    value={checkInDate}
                    onChange={e => setCheckInDate(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label required" style={{ fontWeight: 700, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Clock size={15} color="var(--primary)" /> Time Selection
                  </label>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <input
                      type="time"
                      className="form-input"
                      style={{ fontWeight: 700, padding: '10px 14px', background: '#FFFFFF', flex: 1 }}
                      value={selectedTimeSlot}
                      onChange={e => setSelectedTimeSlot(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      style={{ fontWeight: 700, height: 42, whiteSpace: 'nowrap' }}
                      onClick={() => {
                        const now = new Date();
                        const hours = String(now.getHours()).padStart(2, '0');
                        const minutes = String(now.getMinutes()).padStart(2, '0');
                        setSelectedTimeSlot(`${hours}:${minutes}`);
                        setCheckInDate(now.toISOString().slice(0, 10));
                      }}
                    >
                      Now
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Billing & Token Dispenser */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Consultation Fee & Billing Card */}
          <div className="card" style={{ borderRadius: 'var(--radius-lg)', boxShadow: '0 4px 20px rgba(15,23,42,0.06)' }}>
            <div className="card-header" style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
              <span className="card-title" style={{ fontSize: 16, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--primary-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)' }}>
                  <CreditCard size={17} />
                </div>
                3. Consultation Fee & Billing Settlement
              </span>
              <span className="badge badge-primary" style={{ fontSize: 14, fontWeight: 900, padding: '4px 12px' }}>
                ₹{feeAmount}.00
              </span>
            </div>

            <div className="card-body" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 18 }}>
              {/* Payment Mode Choice */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <div
                  onClick={() => setBillingChoice('PAY_NOW')}
                  style={{
                    padding: '14px 10px',
                    borderRadius: 'var(--radius-md)',
                    cursor: 'pointer',
                    textAlign: 'center',
                    border: billingChoice === 'PAY_NOW' ? '2px solid var(--primary)' : '1px solid var(--border)',
                    background: billingChoice === 'PAY_NOW' ? 'var(--primary-light)' : '#FFFFFF',
                    transition: 'var(--transition)'
                  }}
                >
                  <div style={{ fontWeight: 800, fontSize: 13, color: 'var(--primary)' }}>Pay Now</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>Advance Cash/UPI</div>
                </div>

                <div
                  onClick={() => setBillingChoice('PAY_LATER')}
                  style={{
                    padding: '14px 10px',
                    borderRadius: 'var(--radius-md)',
                    cursor: 'pointer',
                    textAlign: 'center',
                    border: billingChoice === 'PAY_LATER' ? '2px solid var(--warning)' : '1px solid var(--border)',
                    background: billingChoice === 'PAY_LATER' ? 'var(--warning-light)' : '#FFFFFF',
                    transition: 'var(--transition)'
                  }}
                >
                  <div style={{ fontWeight: 800, fontSize: 13, color: '#D97706' }}>Pay Later</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>Checkout Bill</div>
                </div>

                <div
                  onClick={() => setBillingChoice('FOC')}
                  style={{
                    padding: '14px 10px',
                    borderRadius: 'var(--radius-md)',
                    cursor: 'pointer',
                    textAlign: 'center',
                    border: billingChoice === 'FOC' ? '2px solid var(--purple)' : '1px solid var(--border)',
                    background: billingChoice === 'FOC' ? 'var(--purple-light)' : '#FFFFFF',
                    transition: 'var(--transition)'
                  }}
                >
                  <div style={{ fontWeight: 800, fontSize: 13, color: 'var(--purple)' }}>FOC</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>Doctor Courtesy</div>
                </div>
              </div>

              {/* Checkbox for E2E persistent workflow compatibility */}
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={billingChoice === 'PAY_NOW'}
                  onChange={e => setBillingChoice(e.target.checked ? 'PAY_NOW' : 'PAY_LATER')}
                />
                <span>Advance collection (Pay now)</span>
              </label>

              {billingChoice === 'PAY_NOW' && (
                <div style={{ padding: 14, background: '#F8FAFC', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', fontSize: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                    <span style={{ color: 'var(--text-muted)' }}>Consultation Charges:</span>
                    <span style={{ fontWeight: 800, fontSize: 14 }}>₹{feeAmount}.00</span>
                  </div>

                  <div className="form-group" style={{ marginBottom: 10 }}>
                    <label className="form-label" style={{ fontWeight: 700, fontSize: 11 }}>Payment Mode</label>
                    <select
                      className="form-select"
                      value={paymentMode}
                      onChange={e => setPaymentMode(e.target.value as PaymentMode)}
                      style={{ height: 38 }}
                    >
                      <option value="CASH">CASH (Physical Currency)</option>
                      <option value="UPI">UPI (QR Code / Dynamic Handshake)</option>
                      <option value="CARD">CARD (Credit / Debit Terminal)</option>
                    </select>
                  </div>

                  {paymentMode !== 'CASH' && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
                      <div className="form-group">
                        <label className="form-label" style={{ fontSize: 11, fontWeight: 700 }}>Reference</label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="Txn ID"
                          value={paymentReference}
                          onChange={e => setPaymentReference(e.target.value)}
                        />
                      </div>
                      <div className="form-group">
                        <label className="form-label" style={{ fontSize: 11, fontWeight: 700 }}>Provider</label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="e.g. HDFC / GPay"
                          value={paymentProvider}
                          onChange={e => setPaymentProvider(e.target.value)}
                        />
                      </div>
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--success)', fontWeight: 700, marginTop: 4 }}>
                    <span>Counter Settlement:</span>
                    <span>Ready at Token Issue</span>
                  </div>
                </div>
              )}

              {billingChoice === 'FOC' && (
                <div className="form-group">
                  <label className="form-label required" style={{ fontWeight: 700 }}>FOC Authorization Reason</label>
                  <select
                    className="form-select"
                    value={focReason}
                    onChange={e => setFocReason(e.target.value)}
                  >
                    <option value="Doctor Courtesy">Doctor Courtesy / Personal Referral</option>
                    <option value="Review within 3 days">Follow-up Review within 3 Days</option>
                    <option value="Hospital Staff Relative">Hospital Staff / Relative</option>
                    <option value="Charity / Indigent Patient">Charity / Indigent Scheme</option>
                  </select>
                </div>
              )}

              {/* Action Buttons */}
              <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
                <button
                  type="button"
                  onClick={handleGenerateToken}
                  className="btn btn-success btn-lg"
                  style={{
                    flex: 1,
                    justifyContent: 'center',
                    padding: '14px 20px',
                    fontSize: 15,
                    fontWeight: 800,
                    boxShadow: '0 4px 16px rgba(16, 185, 129, 0.3)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8
                  }}
                >
                  <SquareCheckBig size={18} /> Generate Token & Check-In
                </button>
              </div>
            </div>
          </div>

          {/* Quick Doctor Live Queue Status Card */}
          <div className="card" style={{ borderRadius: 'var(--radius-lg)', boxShadow: '0 4px 20px rgba(15,23,42,0.06)' }}>
            <div className="card-header" style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)' }}>
              <span className="card-title" style={{ fontSize: 14, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Clock size={16} color="var(--primary)" />
                {selectedDoctor.name}'s Live Queue
              </span>
              <span className="badge badge-muted" style={{ fontWeight: 700 }}>{selectedDoctor.room}</span>
            </div>

            <div className="card-body" style={{ padding: '16px 18px', fontSize: 13 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                <span style={{ color: 'var(--text-muted)' }}>Patients currently waiting:</span>
                <span style={{ fontWeight: 800, color: 'var(--text-primary)' }}>{doctorWaitingCount} patients</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                <span style={{ color: 'var(--text-muted)' }}>Estimated waiting period:</span>
                <span style={{ fontWeight: 800, color: 'var(--primary)' }}>~{doctorWaitingCount * 12} mins</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0' }}>
                <span style={{ color: 'var(--text-muted)' }}>Consultation Pace:</span>
                <span style={{ fontWeight: 700, color: 'var(--success)' }}>On Schedule (10-12m)</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CheckInPage() {
  return (
    <Suspense fallback={
      <div className="page-container" style={{ padding: 40, textAlign: 'center' }}>
        <div className="card" style={{ padding: 30, display: 'inline-block' }}>
          <div style={{ fontWeight: 700, color: 'var(--primary)' }}>Loading Walk-In Management...</div>
        </div>
      </div>
    }>
      <CheckInContent />
    </Suspense>
  );
}
