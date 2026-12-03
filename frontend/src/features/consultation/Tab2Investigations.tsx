'use client';
import React from 'react';
import { FileText, Heart, Search, Send, X } from 'lucide-react';
import type { LabOrder, LabTest } from '@/store';

export interface Tab2InvestigationsProps {
  caseLabOrders: LabOrder[];
  filteredOrderableTests: LabTest[];
  handlePlaceLabOrder: () => void;
  invSearch: string;
  investigationSubTab: 'ORDER' | 'RESULTS';
  orderClinicalNotes: string;
  orderPriority: 'Routine' | 'Urgent' | 'STAT';
  removeSelectedRequisitionTest: (testId: string) => void;
  selectedInvCategory: string;
  selectedRequisitionTests: { test: LabTest; notes?: string }[];
  selectedRequisitionTotal: number;
  setActiveTab: any;
  setInvSearch: (v: string) => void;
  setInvestigationSubTab: (tab: 'ORDER' | 'RESULTS') => void;
  setOrderClinicalNotes: (v: string) => void;
  setOrderPriority: (v: 'Routine' | 'Urgent' | 'STAT') => void;
  setSelectedInvCategory: (v: string) => void;
  setViewingParametersTest: (t: LabTest | null) => void;
  toggleSelectRequisitionTest: (t: LabTest) => void;
  updateSelectedRequisitionNote: (testId: string, notes: string) => void;
}

export default function Tab2Investigations({
  caseLabOrders,
  filteredOrderableTests,
  handlePlaceLabOrder,
  invSearch,
  investigationSubTab,
  orderClinicalNotes,
  orderPriority,
  removeSelectedRequisitionTest,
  selectedInvCategory,
  selectedRequisitionTests,
  selectedRequisitionTotal,
  setActiveTab,
  setInvSearch,
  setInvestigationSubTab,
  setOrderClinicalNotes,
  setOrderPriority,
  setSelectedInvCategory,
  setViewingParametersTest,
  toggleSelectRequisitionTest,
  updateSelectedRequisitionNote,
}: Tab2InvestigationsProps) {
  return (
            <div className="card" style={{ borderRadius: '0 0 14px 14px', borderTop: 'none', border: '1px solid #E2E8F0', background: '#FFFFFF', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)' }}>
              <div className="card-body">
                {/* Sub-Tabs: ORDER vs RESULTS */}
                <div className="investigation-subtabs-segmented">
                  <button
                    type="button"
                    onClick={() => setInvestigationSubTab('ORDER')}
                    className={`investigation-subtab-btn ${investigationSubTab === 'ORDER' ? 'active' : ''}`}
                  >
                    <div className="subtab-btn-content">
                      <span className="subtab-btn-title">1. Order Tests</span>
                    </div>
                    {(selectedRequisitionTests.length > 0 || caseLabOrders.length > 0) && (
                      <span className="subtab-btn-badge">
                        {selectedRequisitionTests.length + caseLabOrders.length}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setInvestigationSubTab('RESULTS')}
                    className={`investigation-subtab-btn ${investigationSubTab === 'RESULTS' ? 'active' : ''}`}
                  >
                    <div className="subtab-btn-content">
                      <span className="subtab-btn-title">2. Results</span>
                    </div>
                  </button>
                </div>

                {investigationSubTab === 'ORDER' ? (
                  <div className="consultation-tab2-grid" style={{ display: 'grid', gridTemplateColumns: '1.25fr 1fr', gap: 20 }}>
                    
                    {/* LEFT COLUMN: Search Diagnostic Catalog */}
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <div className="form-label" style={{ margin: 0, fontWeight: 800, fontSize: 13, color: '#0F172A' }}>
                          Lab Test Catalog
                        </div>
                        <span style={{ fontSize: 11.5, color: '#64748B' }}>
                          {filteredOrderableTests.length} tests
                        </span>
                      </div>

                      {/* Search Input */}
                      <div style={{ position: 'relative', marginBottom: 10 }}>
                        <Search size={15} color="#94A3B8" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
                        <input
                          type="text"
                          className="form-input"
                          placeholder="Search Hospital Diagnostic Catalog (CBC, Blood Sugar, LFT, IgE, RFT)..."
                          value={invSearch}
                          onChange={e => setInvSearch(e.target.value)}
                          style={{ paddingLeft: 36, marginBottom: 0 }}
                        />
                      </div>

                      {/* Category Pills */}
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                        {['ALL', 'Hematology', 'Biochemistry', 'Pathology', 'Microbiology'].map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setSelectedInvCategory(cat)}
                            style={{
                              padding: '3px 10px',
                              borderRadius: 20,
                              fontSize: 11,
                              fontWeight: 700,
                              cursor: 'pointer',
                              border: selectedInvCategory === cat ? 'none' : '1px solid #CBD5E1',
                              background: selectedInvCategory === cat ? '#036d92' : '#FFFFFF',
                              color: selectedInvCategory === cat ? '#FFFFFF' : '#475569'
                            }}
                          >
                            {cat === 'ALL' ? 'All Categories' : cat}
                          </button>
                        ))}
                      </div>

                      {/* Catalog Items List */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 480, overflowY: 'auto', paddingRight: 4 }}>
                        {filteredOrderableTests.length === 0 ? (
                          <div style={{ textAlign: 'center', padding: '36px 12px', background: '#F8FAFC', borderRadius: 8, border: '1px dashed #CBD5E1', color: '#64748B', fontSize: 12 }}>
                            No active catalog test matching &ldquo;{invSearch}&rdquo;.
                            <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 4 }}>
                              Tests must be configured and activated in <strong>/admin/lab</strong>.
                            </div>
                          </div>
                        ) : (
                          filteredOrderableTests.map((test) => {
                            const isSelected = selectedRequisitionTests.some(item => item.test.id === test.id);
                            const isAlreadyOrdered = caseLabOrders.some(order => order.items.some(i => i.labTestId === test.id));

                            return (
                              <div
                                key={test.id}
                                style={{
                                  padding: '12px 14px',
                                  background: isSelected ? '#F0F9FF' : '#FFFFFF',
                                  borderRadius: 8,
                                  border: `1.5px solid ${isSelected ? '#0284C7' : '#E2E8F0'}`,
                                  boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                                  transition: 'all 0.1s ease'
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                  <div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                      <span style={{
                                        fontWeight: 800,
                                        fontSize: 11,
                                        fontFamily: 'monospace',
                                        background: '#EEF2FF',
                                        color: '#4F46E5',
                                        padding: '1px 6px',
                                        borderRadius: 4,
                                        border: '1px solid #C7D2FE'
                                      }}>
                                        {test.code}
                                      </span>
                                      <span style={{ fontWeight: 800, fontSize: 13, color: '#0F172A' }}>
                                        {test.name}
                                      </span>
                                    </div>

                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                                      <span className="badge badge-purple" style={{ fontSize: 10, padding: '1px 6px' }}>
                                        {test.category}
                                      </span>
                                      <span style={{ fontSize: 11, color: '#475569' }}>
                                        🧪 {test.specimen}
                                      </span>
                                      {test.turnaroundTime && (
                                        <span style={{ fontSize: 11, color: '#64748B' }}>
                                          • TAT: {test.turnaroundTime}
                                        </span>
                                      )}
                                      {test.requiresFasting && (
                                        <span style={{ fontSize: 10, background: '#FEF3C7', color: '#B45309', padding: '1px 6px', borderRadius: 4, fontWeight: 700 }}>
                                          Fasting Req.
                                        </span>
                                      )}
                                    </div>

                                    {test.parameters && test.parameters.length > 0 && (
                                      <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <button
                                          type="button"
                                          onClick={() => setViewingParametersTest(test)}
                                          style={{
                                            background: 'none',
                                            border: 'none',
                                            padding: 0,
                                            fontSize: 11,
                                            color: '#6366F1',
                                            cursor: 'pointer',
                                            textDecoration: 'underline',
                                            fontWeight: 600
                                          }}
                                        >
                                          View {test.parameters.length} Ingestion Parameters
                                        </button>
                                      </div>
                                    )}
                                  </div>

                                  <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                                    <span style={{ fontWeight: 900, fontSize: 14, color: '#036d92' }}>
                                      ₹{test.price}
                                    </span>

                                    <button
                                      type="button"
                                      onClick={() => toggleSelectRequisitionTest(test)}
                                      className={`btn ${isSelected ? 'btn-primary' : 'btn-outline'} btn-sm`}
                                      style={{
                                        background: isSelected ? '#036d92' : '#FFFFFF',
                                        borderColor: '#036d92',
                                        color: isSelected ? '#FFFFFF' : '#036d92',
                                        fontWeight: 800,
                                        fontSize: 11.5,
                                        padding: '4px 12px'
                                      }}
                                    >
                                      {isSelected ? '✓ Added' : '+ Add'}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* RIGHT COLUMN: Selected Tests Requisition & Place Lab Order */}
                    <div style={{ background: '#F8FAFC', padding: 18, borderRadius: 10, border: '1px solid #CBD5E1', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                          <div style={{ fontWeight: 800, fontSize: 14, color: '#036d92', display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Heart size={16} /> Selected Tests Requisition ({selectedRequisitionTests.length})
                          </div>
                          {selectedRequisitionTests.length > 0 && (
                            <span className="badge badge-primary" style={{ fontSize: 11 }}>
                              Requisition: ₹{selectedRequisitionTotal}
                            </span>
                          )}
                        </div>

                        {selectedRequisitionTests.length === 0 ? (
                          <div style={{ textAlign: 'center', padding: '28px 12px', background: '#FFFFFF', borderRadius: 8, border: '1px dashed #CBD5E1', color: '#64748B', fontSize: 12 }}>
                            <FileText size={28} color="#94A3B8" style={{ margin: '0 auto 6px' }} />
                            <p style={{ fontWeight: 700, margin: '0 0 4px', color: '#1E293B' }}>
                              No tests selected from catalog yet.
                            </p>
                            <p style={{ margin: 0, fontSize: 11.5, color: '#94A3B8' }}>
                              Select tests from the catalog on the left to add them to this requisition.
                            </p>
                          </div>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 260, overflowY: 'auto' }}>
                            {selectedRequisitionTests.map(({ test, notes }) => (
                              <div
                                key={test.id}
                                style={{
                                  padding: '10px 12px',
                                  background: '#FFFFFF',
                                  borderRadius: 8,
                                  border: '1px solid #CBD5E1'
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <span style={{ color: '#059669', fontWeight: 800 }}>☑</span>
                                    <div>
                                      <div style={{ fontWeight: 800, fontSize: 12.5, color: '#0F172A' }}>
                                        {test.name}
                                      </div>
                                      <div style={{ fontSize: 11, color: '#64748B' }}>
                                        {test.code} • {test.specimen} • <strong style={{ color: '#036d92' }}>₹{test.price}</strong>
                                      </div>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => removeSelectedRequisitionTest(test.id)}
                                    style={{ background: 'none', border: 'none', color: '#EF4444', cursor: 'pointer', padding: 4 }}
                                    title="Remove from requisition"
                                  >
                                    <X size={14} />
                                  </button>
                                </div>

                                {/* Per-test Doctor Notes */}
                                {test.doctorNotesAllowed !== false && (
                                  <div style={{ marginTop: 6, paddingTop: 6, borderTop: '1px solid #F1F5F9' }}>
                                    <input
                                      type="text"
                                      placeholder="Specific instructions for this test..."
                                      value={notes || ''}
                                      onChange={(e) => updateSelectedRequisitionNote(test.id, e.target.value)}
                                      style={{ width: '100%', padding: '4px 8px', borderRadius: 4, border: '1px solid #E2E8F0', fontSize: 11 }}
                                    />
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Order Placement Form: Clinical Notes & Priority */}
                        <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid #CBD5E1' }}>
                          <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#334155', marginBottom: 4 }}>
                            Clinical Notes:
                          </label>
                          <textarea
                            rows={2}
                            placeholder="Enter clinical indication, diagnostic differential, or instructions for the diagnostic lab..."
                            value={orderClinicalNotes}
                            onChange={(e) => setOrderClinicalNotes(e.target.value)}
                            style={{
                              width: '100%',
                              padding: '8px 10px',
                              borderRadius: 6,
                              border: '1px solid #CBD5E1',
                              fontSize: 12,
                              resize: 'vertical',
                              marginBottom: 10
                            }}
                          />

                          <div style={{ marginBottom: 12 }}>
                            <div style={{ fontSize: 11.5, fontWeight: 700, color: '#334155', marginBottom: 4 }}>
                              Priority:
                            </div>
                            <div style={{ display: 'flex', gap: 16 }}>
                              {(['Routine', 'Urgent', 'STAT'] as const).map((p) => (
                                <label key={p} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600, color: '#1E293B', cursor: 'pointer' }}>
                                  <input
                                    type="radio"
                                    name="orderPriority"
                                    value={p}
                                    checked={orderPriority === p}
                                    onChange={() => setOrderPriority(p)}
                                  />
                                  {p === 'STAT' ? <span style={{ color: '#DC2626', fontWeight: 800 }}>⚡ STAT</span> : p}
                                </label>
                              ))}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={handlePlaceLabOrder}
                            disabled={selectedRequisitionTests.length === 0}
                            style={{
                              width: '100%',
                              padding: '10px 16px',
                              borderRadius: 8,
                              border: 'none',
                              background: selectedRequisitionTests.length > 0 ? '#036d92' : '#94A3B8',
                              color: '#FFFFFF',
                              fontWeight: 800,
                              fontSize: 13,
                              cursor: selectedRequisitionTests.length > 0 ? 'pointer' : 'not-allowed',
                              boxShadow: selectedRequisitionTests.length > 0 ? '0 2px 6px rgba(3, 109, 146, 0.3)' : 'none',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 8
                            }}
                          >
                            <Send size={15} /> [ Place Lab Order ]
                          </button>
                        </div>
                      </div>

                      {/* Placed Lab Orders for This Case */}
                      {caseLabOrders.length > 0 && (
                        <div style={{ marginTop: 16, paddingTop: 14, borderTop: '2px dashed #CBD5E1' }}>
                          <div style={{ fontSize: 12, fontWeight: 800, color: '#036d92', marginBottom: 8, display: 'flex', justifyContent: 'space-between' }}>
                            <span>Placed Lab Orders for Encounter ({caseLabOrders.length})</span>
                          </div>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 180, overflowY: 'auto' }}>
                            {caseLabOrders.map((order) => (
                              <div
                                key={order.id}
                                style={{
                                  background: '#FFFFFF',
                                  padding: '8px 10px',
                                  borderRadius: 6,
                                  border: '1px solid #E2E8F0',
                                  fontSize: 11.5
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <strong style={{ color: '#0F172A' }}>{order.orderNumber}</strong>
                                  <div style={{ display: 'flex', gap: 4 }}>
                                    <span style={{
                                      fontSize: 10,
                                      fontWeight: 800,
                                      padding: '1px 5px',
                                      borderRadius: 4,
                                      background: order.priority === 'STAT' ? '#FEE2E2' : '#EFF6FF',
                                      color: order.priority === 'STAT' ? '#DC2626' : '#2563EB'
                                    }}>
                                      {order.priority}
                                    </span>
                                    <span style={{ fontSize: 10, fontWeight: 700, padding: '1px 5px', borderRadius: 4, background: '#DCFCE7', color: '#15803D' }}>
                                      {order.status}
                                    </span>
                                  </div>
                                </div>

                                <div style={{ color: '#64748B', marginTop: 3 }}>
                                  {order.items.map(i => i.testName).join(', ')}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                  </div>
                ) : (
                  <div>
                    {/* RESULTS Tab */}
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 12 }}>
                      Point-of-Care Parameter Entries &amp; Attached Reports
                    </div>

                    <div className="table-container" style={{ border: '1px solid var(--border)', borderRadius: 8 }}>
                      <table>
                        <thead>
                          <tr>
                            <th>Investigation</th>
                            <th>Category</th>
                            <th>Parameter Entry</th>
                            <th>Normal Range</th>
                            <th>Evaluation</th>
                          </tr>
                        </thead>
                        <tbody>
                          {caseLabOrders.flatMap(order => order.items.map((item, idx) => ({ order, item, key: `${order.id}-${idx}` }))).length === 0 ? (
                            <tr>
                              <td colSpan={5} style={{ textAlign: 'center', padding: '24px 16px', color: '#64748B', fontSize: 12.5 }}>
                                No laboratory orders placed for this visit yet. Order tests in the <strong>Order Lab Tests</strong> tab to track results here.
                              </td>
                            </tr>
                          ) : (
                            caseLabOrders.flatMap(order =>
                              order.items.map((item, idx) => (
                                <tr key={`${order.id}-${idx}`}>
                                  <td style={{ fontWeight: 700 }}>{item.testName}</td>
                                  <td>{item.category || 'Laboratory'}</td>
                                  <td>
                                    <input
                                      type="text"
                                      className="form-input"
                                      placeholder="Enter result..."
                                      defaultValue={(item as any).resultValue || ''}
                                      style={{ padding: '4px 8px', fontSize: 12, width: 150 }}
                                    />
                                  </td>
                                  <td>{(item as any).normalRange || '—'}</td>
                                  <td>
                                    <span className="badge badge-info">{order.status || 'ORDERED'}</span>
                                  </td>
                                </tr>
                              ))
                            )
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 20, paddingTop: 14, borderTop: '1px solid #E2E8F0', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('complaints');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="btn btn-outline"
                    style={{ background: '#FFFFFF', borderColor: '#CBD5E1', color: '#475569', fontSize: 12, fontWeight: 700 }}
                  >
                    ← Back (Tab 1: Complaints &amp; Vitals)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('drugs');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="btn btn-primary"
                    style={{ background: '#036d92', borderColor: '#036d92', fontWeight: 800 }}
                  >
                    Save &amp; Next (Tab 3: Prescriptions) →
                  </button>
                </div>
              </div>
            </div>
  );
}
