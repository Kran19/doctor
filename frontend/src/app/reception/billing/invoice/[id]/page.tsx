'use client';
import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Printer, CheckCircle2, Clock } from 'lucide-react';
import { useBillingStore, useAdminStore, usePatientStore } from '@/store';
import { totals } from '@/store/workflow';
import { printElementA4 } from '@/lib/printUtils';

export default function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { bills, payments } = useBillingStore();
  const { settings } = useAdminStore();
  const { patients } = usePatientStore();
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let unsub: (() => void) | undefined;
    try {
      const persistApi = (useBillingStore as any).persist;
      if (persistApi?.onFinishHydration) {
        unsub = persistApi.onFinishHydration(() => setHydrated(true));
      }
      persistApi?.rehydrate?.();
      (useAdminStore as any).persist?.rehydrate?.();
      (usePatientStore as any).persist?.rehydrate?.();
    } catch {}
    setHydrated(true);
    return () => {
      if (unsub) unsub();
    };
  }, []);

  const decodedId = decodeURIComponent(id || '');
  const bill = bills.find(
    b =>
      b.id === decodedId ||
      b.invoiceNumber === decodedId ||
      b.encounterId === decodedId ||
      (b as any).caseNumber === decodedId
  );

  if (!hydrated) {
    return (
      <main className="page-container" style={{ maxWidth: 860, margin: '0 auto', padding: '40px 16px', textAlign: 'center', color: '#64748B' }}>
        Loading invoice...
      </main>
    );
  }

  if (!bill) {
    return (
      <main className="page-container" style={{ maxWidth: 720, margin: '0 auto', padding: '40px 16px' }}>
        <div className="card" style={{ padding: 32, textAlign: 'center' }}>
          <h2 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 800, color: '#0F172A' }}>Invoice Not Found</h2>
          <p style={{ margin: '0 0 18px', fontSize: 13.5, color: '#64748B' }}>
            Could not locate billing record <code style={{ fontFamily: 'monospace' }}>{decodedId}</code> in this browser session.
          </p>
          <Link href="/reception/billing" className="btn btn-primary" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <ArrowLeft size={15} /> Back to OPD Billing
          </Link>
        </div>
      </main>
    );
  }

  const clinic = bill.clinicSnapshot || {
    name: settings?.name || 'MedFlow Dermatology & OPD Clinic',
    address: settings?.address || 'Surat Central Outpatient Department, Gujarat',
    phone: (settings as any)?.phone || '',
    gstNumber: settings?.gstNumber || '',
  };

  const patientRecord = bill.patientSnapshot || patients.find(p => p.id === bill.patientId);
  const total = totals(bill);
  const billPayments = payments.filter(p => p.billId === bill.id);
  const isFinalized = bill.lifecycle === 'FINALIZED' || total.outstanding === 0;
  const invoiceTitle = isFinalized ? 'TAX INVOICE' : 'PROFORMA / OPD INVOICE';
  const displayInvoiceNo = bill.invoiceNumber || `INV-${bill.encounterId || bill.id.slice(-8).toUpperCase()}`;
  const displayDate = bill.finalizedAt
    ? new Date(bill.finalizedAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : bill.date;

  return (
    <main className="page-container" style={{ maxWidth: 880, margin: '0 auto', padding: '20px 16px 48px' }}>
      {/* Top Action Bar (Hidden on Print) */}
      <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <Link
          href={`/reception/billing${bill.encounterId ? `?caseId=${encodeURIComponent(bill.encounterId)}` : ''}`}
          className="btn btn-outline btn-sm"
          style={{ textDecoration: 'none', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          <ArrowLeft size={15} /> Back to OPD Billing
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span
            className={`badge ${isFinalized ? 'badge-success' : 'badge-warning'}`}
            style={{ padding: '6px 12px', fontSize: 11.5, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 5 }}
          >
            {isFinalized ? <CheckCircle2 size={13} /> : <Clock size={13} />}
            {isFinalized ? 'PAID / FINALIZED' : total.paid > 0 ? 'PARTIALLY PAID' : 'PAYMENT PENDING'}
          </span>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => printElementA4('standalone-invoice-printable', `MedFlow_Invoice_${displayInvoiceNo}`)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 800 }}
          >
            <Printer size={15} /> Print Invoice (A4)
          </button>
        </div>
      </div>

      {/* Printable A4 Invoice Card */}
      <article
        id="standalone-invoice-printable"
        className="card"
        style={{ padding: 30, background: '#FFFFFF', color: '#0F172A', border: '1px solid #CBD5E1', borderRadius: 12 }}
      >
        {/* Clinic Header */}
        <div style={{
          borderBottom: '2.5px solid #036d92', paddingBottom: 14, marginBottom: 18,
          display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12
        }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 900, color: '#036d92' }}>{clinic.name}</h1>
            {clinic.address && <p style={{ margin: '4px 0 0', fontSize: 12, color: '#475569' }}>{clinic.address}</p>}
            {(clinic as any).phone && <p style={{ margin: '2px 0 0', fontSize: 11.5, color: '#475569' }}>Phone: {(clinic as any).phone}</p>}
            {clinic.gstNumber && <p style={{ margin: '2px 0 0', fontSize: 11.5, color: '#475569', fontFamily: 'monospace' }}>GSTIN: {clinic.gstNumber}</p>}
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 11, fontWeight: 900, color: '#036d92', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              {invoiceTitle}
            </div>
            <div style={{ fontSize: 17, fontWeight: 900, color: '#0F172A', fontFamily: 'monospace', marginTop: 2 }}>
              {displayInvoiceNo}
            </div>
            <div style={{ fontSize: 11.5, color: '#475569', marginTop: 3 }}>Date: {displayDate}</div>
            <div style={{
              display: 'inline-block', marginTop: 5, padding: '2px 8px', borderRadius: 4,
              fontSize: 10.5, fontWeight: 800,
              background: total.outstanding === 0 ? '#DCFCE7' : '#FEF3C7',
              color: total.outstanding === 0 ? '#15803D' : '#92400E',
              border: `1px solid ${total.outstanding === 0 ? '#86EFAC' : '#FDE68A'}`
            }}>
              {total.outstanding === 0 ? 'STATUS: PAID' : total.paid > 0 ? 'STATUS: PARTIAL' : 'STATUS: UNPAID'}
            </div>
          </div>
        </div>

        {/* Patient & Encounter Details */}
        <div style={{
          display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14,
          background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8,
          padding: '12px 16px', marginBottom: 18, fontSize: 12.5, lineHeight: 1.6
        }}>
          <div>
            <div><strong>Patient Name:</strong> {bill.patientName}</div>
            <div><strong>MRD Number:</strong> <span style={{ fontFamily: 'monospace' }}>{bill.mrdNumber || '—'}</span></div>
            {patientRecord?.mobile && <div><strong>Mobile:</strong> <span style={{ fontFamily: 'monospace' }}>{patientRecord.mobile}</span></div>}
          </div>
          <div>
            <div><strong>Attending Doctor:</strong> {bill.doctorName || '—'}</div>
            <div><strong>Case / Encounter:</strong> <span style={{ fontFamily: 'monospace' }}>{bill.encounterId || '—'}</span></div>
            {(patientRecord?.age || patientRecord?.gender) && (
              <div><strong>Age / Gender:</strong> {[patientRecord.age ? `${patientRecord.age}Y` : '', patientRecord.gender].filter(Boolean).join(' / ')}</div>
            )}
          </div>
        </div>

        {/* Itemized Charges Table */}
        <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, marginBottom: 18 }}>
          <thead>
            <tr style={{ background: '#F1F5F9', textAlign: 'left' }}>
              <th style={{ padding: '9px 10px', border: '1px solid #CBD5E1', width: 34 }}>#</th>
              <th style={{ padding: '9px 10px', border: '1px solid #CBD5E1' }}>Description / Service</th>
              <th style={{ padding: '9px 10px', border: '1px solid #CBD5E1', width: 115 }}>Category</th>
              <th style={{ padding: '9px 10px', border: '1px solid #CBD5E1', textAlign: 'center', width: 55 }}>Qty</th>
              <th style={{ padding: '9px 10px', border: '1px solid #CBD5E1', textAlign: 'right', width: 95 }}>Rate</th>
              <th style={{ padding: '9px 10px', border: '1px solid #CBD5E1', textAlign: 'right', width: 85 }}>Discount</th>
              <th style={{ padding: '9px 10px', border: '1px solid #CBD5E1', textAlign: 'right', width: 105 }}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {bill.items.map((i, idx) => (
              <tr key={i.id}>
                <td style={{ padding: '8px 10px', border: '1px solid #CBD5E1', color: '#64748B', fontWeight: 700 }}>{idx + 1}</td>
                <td style={{ padding: '8px 10px', border: '1px solid #CBD5E1', fontWeight: 700 }}>{i.name}</td>
                <td style={{ padding: '8px 10px', border: '1px solid #CBD5E1', fontSize: 11, color: '#475569' }}>{i.sourceType}</td>
                <td style={{ padding: '8px 10px', border: '1px solid #CBD5E1', textAlign: 'center' }}>{i.quantity}</td>
                <td style={{ padding: '8px 10px', border: '1px solid #CBD5E1', textAlign: 'right' }}>₹{i.unitPrice.toFixed(2)}</td>
                <td style={{ padding: '8px 10px', border: '1px solid #CBD5E1', textAlign: 'right' }}>₹{(i.discount || 0).toFixed(2)}</td>
                <td style={{ padding: '8px 10px', border: '1px solid #CBD5E1', textAlign: 'right', fontWeight: 800 }}>₹{i.total.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals Box */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 18 }}>
          <div style={{ minWidth: 280, border: '1px solid #CBD5E1', borderRadius: 8, padding: '12px 14px', background: '#F8FAFC', fontSize: 12.5 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
              <span>Gross Total:</span>
              <strong>₹{total.gross.toFixed(2)}</strong>
            </div>
            {total.discount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5, color: '#D97706' }}>
                <span>Discount:</span>
                <strong>-₹{total.discount.toFixed(2)}</strong>
              </div>
            )}
            {total.foc > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5, color: '#D97706' }}>
                <span>FOC Waiver:</span>
                <strong>-₹{total.foc.toFixed(2)}</strong>
              </div>
            )}
            <div style={{
              display: 'flex', justifyContent: 'space-between', borderTop: '1.5px solid #CBD5E1',
              paddingTop: 7, marginTop: 4, fontSize: 15.5, fontWeight: 900, color: '#036d92'
            }}>
              <span>Net Payable:</span>
              <span>₹{total.net.toFixed(2)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 5, color: '#059669', fontWeight: 700 }}>
              <span>Amount Paid:</span>
              <span>₹{total.paid.toFixed(2)}</span>
            </div>
            <div style={{
              display: 'flex', justifyContent: 'space-between', marginTop: 4, fontWeight: 900,
              color: total.outstanding > 0 ? '#DC2626' : '#059669'
            }}>
              <span>Balance Due:</span>
              <span>₹{total.outstanding.toFixed(2)}</span>
            </div>
          </div>
        </div>

        {/* Payment Receipts */}
        {billPayments.length > 0 && (
          <div style={{ marginBottom: 18 }}>
            <h3 style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 800, color: '#0F172A' }}>Payment Receipts</h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: '#F8FAFC', textAlign: 'left' }}>
                  <th style={{ padding: '6px 8px', border: '1px solid #CBD5E1' }}>Date</th>
                  <th style={{ padding: '6px 8px', border: '1px solid #CBD5E1' }}>Mode</th>
                  <th style={{ padding: '6px 8px', border: '1px solid #CBD5E1' }}>Reference</th>
                  <th style={{ padding: '6px 8px', border: '1px solid #CBD5E1' }}>Received By</th>
                  <th style={{ padding: '6px 8px', border: '1px solid #CBD5E1', textAlign: 'right' }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {billPayments.map(p => (
                  <tr key={p.id}>
                    <td style={{ padding: '6px 8px', border: '1px solid #CBD5E1' }}>{p.date}</td>
                    <td style={{ padding: '6px 8px', border: '1px solid #CBD5E1', fontWeight: 700 }}>{p.mode}</td>
                    <td style={{ padding: '6px 8px', border: '1px solid #CBD5E1', fontFamily: 'monospace' }}>{p.reference || '—'}</td>
                    <td style={{ padding: '6px 8px', border: '1px solid #CBD5E1' }}>{p.receivedBy}</td>
                    <td style={{ padding: '6px 8px', border: '1px solid #CBD5E1', textAlign: 'right', fontWeight: 800 }}>₹{p.amount.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Footer & Signature */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', borderTop: '1px solid #CBD5E1', paddingTop: 18, marginTop: 22, fontSize: 11.5 }}>
          <div style={{ color: '#64748B' }}>
            Computer-generated clinical invoice — {clinic.name}. Thank you for visiting.
          </div>
          <div style={{ textAlign: 'center', minWidth: 180 }}>
            <div style={{ height: 28 }} />
            <div style={{ borderTop: '1px solid #0F172A', paddingTop: 4, fontWeight: 700 }}>Authorized Signatory</div>
          </div>
        </div>
      </article>
    </main>
  );
}
