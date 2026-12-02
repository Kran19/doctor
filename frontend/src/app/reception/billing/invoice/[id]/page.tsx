'use client';
import { use } from 'react';
import { Printer } from 'lucide-react';
import { useBillingStore } from '@/store';
import { totals } from '@/store/workflow';
import { printElementA4 } from '@/lib/printUtils';

export default function Invoice({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { bills, payments } = useBillingStore();
  const bill = bills.find(b => b.id === id);

  if (!bill || bill.lifecycle !== 'FINALIZED' || !bill.clinicSnapshot) {
    return <main className="page-container">No finalized invoice found.</main>;
  }

  const clinic = bill.clinicSnapshot;
  const total = totals(bill);
  const billPayments = payments.filter(p => p.billId === bill.id);

  return (
    <main className="page-container" style={{ maxWidth: 860, margin: '0 auto', padding: '20px 16px' }}>
      <div className="no-print" style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
        <button
          className="btn btn-primary"
          onClick={() => printElementA4('standalone-invoice-printable', `MedFlow_Invoice_${bill.invoiceNumber}`)}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          <Printer size={15} /> Print Invoice (A4)
        </button>
      </div>

      <article
        id="standalone-invoice-printable"
        className="card"
        style={{ padding: 28, background: '#FFFFFF', color: '#0F172A', border: '1px solid #CBD5E1', borderRadius: 10 }}
      >
        <div style={{ borderBottom: '2px solid #036d92', paddingBottom: 14, marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 900, color: '#036d92' }}>{clinic.name}</h1>
            <p style={{ margin: '4px 0 0', fontSize: 12, color: '#475569' }}>{clinic.address}</p>
            {clinic.gstNumber && <p style={{ margin: '2px 0 0', fontSize: 11.5, color: '#475569', fontFamily: 'monospace' }}>GSTIN: {clinic.gstNumber}</p>}
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Tax Invoice</div>
            <div style={{ fontSize: 16, fontWeight: 900, color: '#0F172A', fontFamily: 'monospace' }}>{bill.invoiceNumber}</div>
            <div style={{ fontSize: 11.5, color: '#475569', marginTop: 2 }}>Date: {bill.finalizedAt || bill.date}</div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: 12, marginBottom: 18, fontSize: 12.5 }}>
          <div>
            <div><strong>Patient:</strong> {bill.patientName}</div>
            <div><strong>MRD:</strong> <span style={{ fontFamily: 'monospace' }}>{bill.mrdNumber}</span></div>
          </div>
          <div>
            <div><strong>Doctor:</strong> {bill.doctorName}</div>
            <div><strong>Encounter:</strong> <span style={{ fontFamily: 'monospace' }}>{bill.encounterId || 'N/A'}</span></div>
          </div>
        </div>

        <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, marginBottom: 18 }}>
          <thead>
            <tr style={{ background: '#F1F5F9', textAlign: 'left' }}>
              <th style={{ padding: '8px', border: '1px solid #CBD5E1' }}>Item</th>
              <th style={{ padding: '8px', border: '1px solid #CBD5E1' }}>HSN/SAC</th>
              <th style={{ padding: '8px', border: '1px solid #CBD5E1', textAlign: 'center' }}>Qty</th>
              <th style={{ padding: '8px', border: '1px solid #CBD5E1', textAlign: 'right' }}>Rate</th>
              <th style={{ padding: '8px', border: '1px solid #CBD5E1', textAlign: 'right' }}>Discount</th>
              <th style={{ padding: '8px', border: '1px solid #CBD5E1', textAlign: 'right' }}>Taxable</th>
              <th style={{ padding: '8px', border: '1px solid #CBD5E1', textAlign: 'right' }}>Tax</th>
              <th style={{ padding: '8px', border: '1px solid #CBD5E1', textAlign: 'right' }}>Total</th>
            </tr>
          </thead>
          <tbody>
            {bill.items.map(i => (
              <tr key={i.id}>
                <td style={{ padding: '8px', border: '1px solid #CBD5E1', fontWeight: 600 }}>{i.name}</td>
                <td style={{ padding: '8px', border: '1px solid #CBD5E1' }}>{i.hsnSac || '-'}</td>
                <td style={{ padding: '8px', border: '1px solid #CBD5E1', textAlign: 'center' }}>{i.quantity}</td>
                <td style={{ padding: '8px', border: '1px solid #CBD5E1', textAlign: 'right' }}>₹{i.unitPrice.toFixed(2)}</td>
                <td style={{ padding: '8px', border: '1px solid #CBD5E1', textAlign: 'right' }}>₹{i.discount.toFixed(2)}</td>
                <td style={{ padding: '8px', border: '1px solid #CBD5E1', textAlign: 'right' }}>₹{(i.taxableAmount ?? i.total).toFixed(2)}</td>
                <td style={{ padding: '8px', border: '1px solid #CBD5E1', textAlign: 'right' }}>₹{(i.tax || 0).toFixed(2)}</td>
                <td style={{ padding: '8px', border: '1px solid #CBD5E1', textAlign: 'right', fontWeight: 700 }}>₹{i.total.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 18 }}>
          <div style={{ minWidth: 260, border: '1px solid #CBD5E1', borderRadius: 8, padding: 12, background: '#F8FAFC', fontSize: 12.5 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}><span>Gross:</span><strong>₹{total.gross.toFixed(2)}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}><span>Discount:</span><strong>-₹{total.discount.toFixed(2)}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}><span>FOC:</span><strong>₹{total.foc.toFixed(2)}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #CBD5E1', paddingTop: 6, fontSize: 15, fontWeight: 900, color: '#036d92' }}>
              <span>Grand Total:</span><span>₹{total.net.toFixed(2)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontWeight: 700, color: total.outstanding > 0 ? '#DC2626' : '#059669' }}>
              <span>Balance Due:</span><span>₹{total.outstanding.toFixed(2)}</span>
            </div>
          </div>
        </div>

        {billPayments.length > 0 && (
          <div style={{ marginBottom: 18 }}>
            <h3 style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 800 }}>Payment Receipts</h3>
            {billPayments.map(p => (
              <p key={p.id} style={{ margin: '4px 0', fontSize: 12, color: '#334155' }}>
                {p.date} · {p.mode} · ₹{p.amount.toFixed(2)} · Ref: {p.reference || '-'} · Received by {p.receivedBy}
              </p>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', borderTop: '1px solid #CBD5E1', paddingTop: 18, marginTop: 20, fontSize: 11.5 }}>
          <div style={{ color: '#64748B' }}>Computer-generated official clinical invoice.</div>
          <div style={{ textAlign: 'center', minWidth: 180 }}>
            <div style={{ height: 24 }} />
            <div style={{ borderTop: '1px solid #0F172A', paddingTop: 4, fontWeight: 700 }}>Authorized Signatory</div>
          </div>
        </div>
      </article>
    </main>
  );
}
