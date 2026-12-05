'use client';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ArrowRight, CheckCircle2, Eye, Pill, Plus, RotateCcw, Save, Scissors, Search, ShieldAlert, Trash2, X } from 'lucide-react';
import { DEFAULT_DEMO_PRESCRIPTIONS } from '@/features/consultation/consultationConstants';
import type { DrugInventoryItem, PrescriptionItem, ProcedureMaster, ProcedurePrescriptionItem } from '@/store';

export interface Tab3PrescriptionsProps {
  activeAdminDrugs?: DrugInventoryItem[];
  addPrescription: (item: any) => void;
  aiSafetyReport: any;
  drugSearch: string;
  drugSearchContainerRef: any;
  drugSearchInputRef: any;
  filteredCatalogDrugs: DrugInventoryItem[];
  filteredCatalogProcedures: ProcedureMaster[];
  filteredDrugs: DrugInventoryItem[];
  handleAddCustomDrugFromSearch: any;
  handleAddDrugFromSmartSearch: any;
  handleAddProcedurePrescription: any;
  handleSaveClinicalData: () => void;
  handleSelectFromDrugFormulary: any;
  handleSelectFromProcedureMaster: any;
  handleUseCustomItem: any;
  isDrugDropdownOpen: boolean;
  procRxIdCode: string;
  procRxItemName: string;
  procRxQty: number;
  procRxSource: any;
  removePrescription: (id: string) => void;
  removeProcedurePrescription: (id: string) => void;
  rxActiveSubTab: any;
  rxLayoutMode: any;
  setActiveTab: any;
  setDrugSearch: any;
  setIsDrugDropdownOpen: any;
  setIsDrugSelectorModalOpen: any;
  setIsProcSelectorModalOpen: any;
  setProcRxIdCode: any;
  setProcRxItemName: any;
  setProcRxMasterId: any;
  setProcRxQty: any;
  setProcRxSource: any;
  setRxActiveSubTab: any;
  setRxLayoutMode: any;
  setShowPrescriptionModal: any;
  setShowProcCatalogDropdown: any;
  setShowProcSideOption: any;
  showProcCatalogDropdown: boolean;
  showProcSideOption: boolean;
  togglePrescriptionVisibility: any;
  uniquePrescriptions: PrescriptionItem[];
  uniqueProcedurePrescriptions: ProcedurePrescriptionItem[];
  updatePrescription: any;
  updateProcedurePrescription: any;
}

export default function Tab3Prescriptions({
  activeAdminDrugs,
  addPrescription,
  aiSafetyReport,
  drugSearch,
  drugSearchContainerRef,
  drugSearchInputRef,
  filteredCatalogDrugs,
  filteredCatalogProcedures,
  filteredDrugs,
  handleAddCustomDrugFromSearch,
  handleAddDrugFromSmartSearch,
  handleAddProcedurePrescription,
  handleSaveClinicalData,
  handleSelectFromDrugFormulary,
  handleSelectFromProcedureMaster,
  handleUseCustomItem,
  isDrugDropdownOpen,
  procRxIdCode,
  procRxItemName,
  procRxQty,
  procRxSource,
  removePrescription,
  removeProcedurePrescription,
  rxActiveSubTab,
  rxLayoutMode,
  setActiveTab,
  setDrugSearch,
  setIsDrugDropdownOpen,
  setIsDrugSelectorModalOpen,
  setIsProcSelectorModalOpen,
  setProcRxIdCode,
  setProcRxItemName,
  setProcRxMasterId,
  setProcRxQty,
  setProcRxSource,
  setRxActiveSubTab,
  setRxLayoutMode,
  setShowPrescriptionModal,
  setShowProcCatalogDropdown,
  setShowProcSideOption,
  showProcCatalogDropdown,
  showProcSideOption,
  togglePrescriptionVisibility,
  uniquePrescriptions,
  uniqueProcedurePrescriptions,
  updatePrescription,
  updateProcedurePrescription,
}: Tab3PrescriptionsProps) {
  const allMasterDrugs = useMemo<DrugInventoryItem[]>(
    () => (activeAdminDrugs && activeAdminDrugs.length > 0 ? activeAdminDrugs : filteredDrugs || []),
    [activeAdminDrugs, filteredDrugs]
  );

  // Inline smart search state for each prescription row's DRUG input
  const [openRowDrugId, setOpenRowDrugId] = useState<string | null>(null);
  const [rowHighlightIdx, setRowHighlightIdx] = useState<number>(0);
  const [rowDropdownRect, setRowDropdownRect] = useState<{
    top: number;
    left: number;
    width: number;
    openUpward: boolean;
  } | null>(null);
  const rowInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const rowDropdownRef = useRef<HTMLDivElement | null>(null);

  const getRowMatchedDrugs = useCallback((query: string): DrugInventoryItem[] => {
    const q = (query || '').trim().toLowerCase();
    if (!q) return allMasterDrugs.slice(0, 15);
    const tokens = q.split(/\s+/).filter(Boolean);

    const scored: Array<{ drug: DrugInventoryItem; score: number }> = [];
    for (const d of allMasterDrugs) {
      const name = (d.name || '').toLowerCase();
      const brand = (d.brandName || '').toLowerCase();
      const generic = (d.genericName || '').toLowerCase();
      const mfr = (d.manufacturer || '').toLowerCase();
      const slot = (d.slotNo || '').toLowerCase();
      const form = (d.formulation || '').toLowerCase();
      const idStr = (d.id || '').toLowerCase();
      const haystack = `${name} ${brand} ${generic} ${mfr} ${slot} ${form} ${idStr}`;

      if (!tokens.every(t => haystack.includes(t))) continue;

      let score = 10;
      if (name === q || brand === q) score = 100;
      else if (name.startsWith(q) || brand.startsWith(q)) score = 80;
      else if (generic.startsWith(q)) score = 65;
      else if (name.includes(q) || brand.includes(q)) score = 50;
      else if (generic.includes(q)) score = 35;
      scored.push({ drug: d, score });
    }

    scored.sort((a, b) => b.score - a.score || (a.drug.name || '').localeCompare(b.drug.name || ''));
    return scored.slice(0, 15).map(s => s.drug);
  }, [allMasterDrugs]);

  const updateRowDropdownPosition = useCallback((rowId: string) => {
    const el = rowInputRefs.current[rowId];
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, 330), window.innerWidth - 20);
    const left = Math.max(10, Math.min(rect.left, window.innerWidth - width - 10));
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 270 && rect.top > spaceBelow;
    setRowDropdownRect({
      top: openUpward ? rect.top - 4 : rect.bottom + 4,
      left,
      width,
      openUpward
    });
  }, []);

  const openRowSmartSearch = useCallback((rowId: string) => {
    setOpenRowDrugId(rowId);
    setRowHighlightIdx(0);
    updateRowDropdownPosition(rowId);
  }, [updateRowDropdownPosition]);

  const handleSelectRowDrugFromMaster = useCallback((rx: PrescriptionItem, drug: DrugInventoryItem) => {
    const isTablet = drug.formulation === 'Tablet' || drug.formulation === 'Capsule';
    updatePrescription(rx.id, {
      drugId: drug.id,
      drugName: drug.name,
      brandName: drug.brandName || drug.name,
      genericName: drug.genericName || drug.name,
      manufacturer: drug.manufacturer || 'Cipla pvt',
      dosage: drug.defaultDose || (isTablet ? '1 tab' : '1'),
      frequency: drug.defaultFreq || (isTablet ? 'Od after mill' : 'tds'),
      durationDays: drug.defaultDay || (isTablet ? '5 day' : '7'),
      totalQty: drug.defaultTotal || (isTablet ? '5' : '1'),
      instructions: drug.defaultNote || (isTablet ? 'Not teken with milk' : 'Before apply dry'),
      slotNo: drug.slotNo || 'BZX 100',
      price: String(drug.unitPrice !== undefined ? drug.unitPrice : '120'),
      stockStatus: drug.stock <= drug.reorderLevel ? 'LOW_STOCK' : 'IN_STOCK',
    });
    setOpenRowDrugId(null);
  }, [updatePrescription]);

  useEffect(() => {
    if (!openRowDrugId) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inputEl = rowInputRefs.current[openRowDrugId];
      if (inputEl && inputEl.contains(target)) return;
      if (rowDropdownRef.current && rowDropdownRef.current.contains(target)) return;
      setOpenRowDrugId(null);
    };
    const handleReposition = () => updateRowDropdownPosition(openRowDrugId);
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [openRowDrugId, updateRowDropdownPosition]);

  const activeRowForDropdown = useMemo(
    () => (openRowDrugId ? uniquePrescriptions.find(r => r.id === openRowDrugId) || null : null),
    [openRowDrugId, uniquePrescriptions]
  );

  const activeRowQuery = activeRowForDropdown ? (activeRowForDropdown.drugName ?? activeRowForDropdown.brandName ?? '') : '';
  const activeRowMatches = useMemo(
    () => (activeRowForDropdown ? getRowMatchedDrugs(activeRowQuery) : []),
    [activeRowForDropdown, activeRowQuery, getRowMatchedDrugs]
  );

  return (
            <div className="card" style={{ borderRadius: '0 0 14px 14px', borderTop: 'none', border: '1px solid #E2E8F0', background: '#FFFFFF', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)' }}>
              <div className="card-body">
                {/* Modern Hospital Sub-Tab Bar for Tab 3: Separating Drug & Medication Prescription and Procedure Supplies into 2 distinct tabs */}
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 16,
                  paddingBottom: 12,
                  borderBottom: '1px solid #E2E8F0',
                  flexWrap: 'wrap',
                  gap: 12
                }}>
                  {/* Segmented Clinical Sub-Tabs (2 Distinct Tabs) */}
                  <div className="rx-subtabs-segmented">
                    {/* Sub-Tab 1: Medicines */}
                    <button
                      type="button"
                      id="rx-subtab-drugs"
                      onClick={() => setRxActiveSubTab('drugs')}
                      className={`rx-subtab-btn ${rxActiveSubTab === 'drugs' ? 'active' : ''}`}
                    >
                      <div className="subtab-btn-content">
                        <Pill size={15} style={{ flexShrink: 0 }} />
                        <span className="subtab-btn-title">Medicines ({uniquePrescriptions.length})</span>
                      </div>
                    </button>

                    {/* Sub-Tab 2: Procedure Supplies */}
                    <button
                      type="button"
                      id="rx-subtab-procedures"
                      onClick={() => {
                        setRxActiveSubTab('procedures');
                        setShowProcSideOption(true);
                      }}
                      className={`rx-subtab-btn ${rxActiveSubTab === 'procedures' ? 'active' : ''}`}
                    >
                      <div className="subtab-btn-content">
                        <Scissors size={15} style={{ flexShrink: 0 }} />
                        <span className="subtab-btn-title">Procedure Supplies{uniqueProcedurePrescriptions.length > 0 ? ` (${uniqueProcedurePrescriptions.length})` : ''}</span>
                      </div>
                    </button>
                  </div>

                  {/* Right View Modes: Layout Switcher */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{
                      display: 'inline-flex',
                      background: '#F1F5F9',
                      padding: 2,
                      borderRadius: 6,
                      border: '1px solid #E2E8F0',
                      gap: 2
                    }}>
                      <button
                        type="button"
                        id="rx-view-combined"
                        onClick={() => {
                          setRxActiveSubTab('both');
                          setRxLayoutMode('stacked');
                          setShowProcSideOption(true);
                        }}
                        style={{
                          border: 'none',
                          background: (rxActiveSubTab === 'both' && rxLayoutMode === 'stacked') ? '#FFFFFF' : 'transparent',
                          color: (rxActiveSubTab === 'both' && rxLayoutMode === 'stacked') ? '#036d92' : '#64748B',
                          fontWeight: (rxActiveSubTab === 'both' && rxLayoutMode === 'stacked') ? 800 : 600,
                          fontSize: 11,
                          padding: '4px 9px',
                          borderRadius: 5,
                          cursor: 'pointer',
                          boxShadow: (rxActiveSubTab === 'both' && rxLayoutMode === 'stacked') ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4
                        }}
                        title="View both Drug and Procedure sections stacked together"
                      >
                        <span>Stacked</span>
                      </button>
                      <button
                        type="button"
                        id="rx-view-split"
                        onClick={() => {
                          setRxActiveSubTab('both');
                          setRxLayoutMode('split');
                          setShowProcSideOption(true);
                        }}
                        style={{
                          border: 'none',
                          background: (rxActiveSubTab === 'both' && rxLayoutMode === 'split') ? '#FFFFFF' : 'transparent',
                          color: (rxActiveSubTab === 'both' && rxLayoutMode === 'split') ? '#036d92' : '#64748B',
                          fontWeight: (rxActiveSubTab === 'both' && rxLayoutMode === 'split') ? 800 : 600,
                          fontSize: 11,
                          padding: '4px 9px',
                          borderRadius: 5,
                          cursor: 'pointer',
                          boxShadow: (rxActiveSubTab === 'both' && rxLayoutMode === 'split') ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4
                        }}
                        title="Side-by-side split view"
                      >
                        <span>Side-by-Side</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Drug Safety & Allergen Alert Banner (only shown when warning/conflict exists) */}
                {(rxActiveSubTab === 'drugs' || rxActiveSubTab === 'both') && aiSafetyReport.checked && (!aiSafetyReport.safe || aiSafetyReport.isNotice) && (
                  <div style={{
                    padding: '12px 18px', borderRadius: 8,
                    background: !aiSafetyReport.safe ? '#FEF2F2' : aiSafetyReport.isNotice ? '#FEFCE8' : '#ECFDF5',
                    border: `1.5px solid ${!aiSafetyReport.safe ? '#EF4444' : aiSafetyReport.isNotice ? '#FACC15' : '#10B981'}`,
                    marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap',
                    boxShadow: !aiSafetyReport.safe ? '0 2px 8px rgba(239, 68, 68, 0.12)' : 'none'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: '1 1 auto' }}>
                      {!aiSafetyReport.safe ? (
                        <ShieldAlert size={18} color="#DC2626" />
                      ) : aiSafetyReport.isNotice ? (
                        <AlertTriangle size={18} color="#CA8A04" />
                      ) : (
                        <CheckCircle2 size={18} color="#059669" />
                      )}
                      <span style={{
                        fontSize: 12.5, fontWeight: 700,
                        color: !aiSafetyReport.safe ? '#991B1B' : aiSafetyReport.isNotice ? '#854D0E' : '#065F46'
                      }}>
                        {aiSafetyReport.warning}
                      </span>
                    </div>

                    {!aiSafetyReport.safe && aiSafetyReport.offendingId && (
                      <button
                        type="button"
                        onClick={() => removePrescription(aiSafetyReport.offendingId!)}
                        className="btn btn-sm"
                        style={{
                          background: '#DC2626', color: '#FFFFFF', border: 'none',
                          fontWeight: 700, fontSize: 11.5, padding: '4px 12px', borderRadius: 6,
                          display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer'
                        }}
                        title="Remove allergenic medicine immediately"
                      >
                        <X size={13} /> Remove Allergenic Drug
                      </button>
                    )}
                  </div>
                )}

                {/* Main Prescription Layout: Controlled by rxActiveSubTab */}
                <div
                  className={rxLayoutMode === 'split' && rxActiveSubTab === 'both' ? (showProcSideOption ? 'rx-split-grid' : '') : ''}
                  style={rxLayoutMode === 'split' && rxActiveSubTab === 'both' ? {
                    display: 'grid',
                    gridTemplateColumns: showProcSideOption ? undefined : 'minmax(0, 1fr)',
                    gap: 16,
                    alignItems: 'start',
                    width: '100%',
                    maxWidth: '100%'
                  } : {
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 20,
                    width: '100%'
                  }}
                >
                  {/* SUB-TAB 1: DRUG PRESCRIPTION TABLE CONTAINER */}
                  {(rxActiveSubTab === 'drugs' || rxActiveSubTab === 'both') && (
                    <div style={{ width: '100%', minWidth: 0, maxWidth: '100%' }}>
                    {/* Active Prescriptions Table Section */}
                    <div style={{ marginBottom: 10 }}>
                      {/* Table Header Action Bar */}
                      <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: rxLayoutMode === 'split' ? 'stretch' : 'center',
                        flexDirection: rxLayoutMode === 'split' ? 'column' : 'row',
                        marginBottom: 10,
                        gap: rxLayoutMode === 'split' ? 8 : 12,
                        flexWrap: 'wrap'
                      }}>
                        <div style={{ minWidth: 200 }}>
                          <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 7 }}>
                            <Pill size={16} color="#036d92" />
                            <span>Active Prescription Items ({uniquePrescriptions.length})</span>
                          </div>

                        </div>

                        {/* Smart Search Combobox & Add Row Option */}
                        <div style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          flex: '1 1 auto',
                          maxWidth: rxLayoutMode === 'split' ? '100%' : 540,
                          width: rxLayoutMode === 'split' ? '100%' : 'auto',
                          justifyContent: rxLayoutMode === 'split' ? 'stretch' : 'flex-end'
                        }}>
                          {/* Smart Search Combobox */}
                          <div ref={drugSearchContainerRef} style={{ position: 'relative', flex: 1, minWidth: 160, maxWidth: rxLayoutMode === 'split' ? '100%' : 380 }}>
                            <Search size={14} color="#94A3B8" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', zIndex: 2 }} />
                            <input
                              ref={drugSearchInputRef}
                              type="text"
                              className="form-input"
                              style={{
                                paddingLeft: 30,
                                paddingRight: drugSearch ? 26 : 10,
                                height: 34,
                                fontSize: 12,
                                borderColor: isDrugDropdownOpen ? '#036d92' : '#CBD5E1',
                                borderRadius: 6,
                                background: '#FFFFFF'
                              }}
                              placeholder="Smart search medicine to add directly..."
                              value={drugSearch}
                              onChange={e => {
                                setDrugSearch(e.target.value);
                                setIsDrugDropdownOpen(true);
                              }}
                              onFocus={() => setIsDrugDropdownOpen(true)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  if (filteredDrugs.length > 0) {
                                    handleAddDrugFromSmartSearch(filteredDrugs[0]);
                                  } else if (drugSearch.trim()) {
                                    handleAddCustomDrugFromSearch(drugSearch.trim());
                                  }
                                }
                              }}
                            />
                            {drugSearch && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDrugSearch('');
                                  setIsDrugDropdownOpen(false);
                                  drugSearchInputRef.current?.focus();
                                }}
                                style={{
                                  position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)',
                                  background: 'none', border: 'none', color: '#94A3B8', cursor: 'pointer', padding: 2
                                }}
                                title="Clear search"
                              >
                                <X size={14} />
                              </button>
                            )}

                            {/* Smart Search Filtered Dropdown Popover */}
                            {isDrugDropdownOpen && (
                              <div
                                style={{
                                  position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 120,
                                  background: '#FFFFFF', borderRadius: 8,
                                  boxShadow: '0 10px 25px -5px rgba(0,0,0,0.2), 0 8px 10px -6px rgba(0,0,0,0.1)',
                                  border: '1.5px solid #036d92', marginTop: 4, maxHeight: 260, overflowY: 'auto'
                                }}
                              >
                                {filteredDrugs.length > 0 ? (
                                  filteredDrugs.map(drug => (
                                    <div
                                      key={drug.id}
                                      onClick={() => handleAddDrugFromSmartSearch(drug)}
                                      style={{
                                        padding: '8px 12px', borderBottom: '1px solid #F1F5F9',
                                        cursor: 'pointer', display: 'flex', justifyContent: 'space-between',
                                        alignItems: 'center', transition: 'background 0.15s'
                                      }}
                                      onMouseEnter={e => e.currentTarget.style.background = '#F0F9FF'}
                                      onMouseLeave={e => e.currentTarget.style.background = '#FFFFFF'}
                                    >
                                      <div>
                                        <div style={{ fontWeight: 700, fontSize: 12, color: '#0F172A' }}>
                                          {drug.brandName || drug.name} <span style={{ fontSize: 11, color: '#64748B', fontWeight: 500 }}>({drug.genericName})</span>
                                        </div>
                                        <div style={{ fontSize: 10.5, color: '#64748B' }}>
                                          Brand: <strong>{drug.manufacturer || 'Cipla pvt'}</strong> • Slot: <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#036d92' }}>{drug.slotNo || 'BZX 100'}</span> • <span className="badge badge-purple" style={{ fontSize: 9, padding: '1px 4px' }}>{drug.formulation}</span>
                                        </div>
                                      </div>
                                      <div style={{ textAlign: 'right' }}>
                                        <span className={`badge ${drug.stock === 0 ? 'badge-danger' : drug.stock <= drug.reorderLevel ? 'badge-warning' : 'badge-success'}`} style={{ fontSize: 9.5 }}>
                                          {drug.stock === 0 ? 'Out of Stock' : `Stock: ${drug.stock}`}
                                        </span>
                                        <div style={{ fontSize: 11, fontWeight: 700, color: '#036d92', marginTop: 2 }}>₹{drug.unitPrice}</div>
                                      </div>
                                    </div>
                                  ))
                                ) : (
                                  <div style={{ padding: '10px 12px', textAlign: 'center', color: '#64748B', fontSize: 11.5 }}>
                                    No catalog medicine matching &ldquo;{drugSearch}&rdquo;
                                  </div>
                                )}

                                {/* Quick Add Custom Drug Option */}
                                {drugSearch.trim().length > 0 && (
                                  <div
                                    onClick={() => handleAddCustomDrugFromSearch(drugSearch.trim())}
                                    style={{
                                      padding: '9px 12px', background: '#F0FDF4', borderTop: '1px dashed #86EFAC',
                                      cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 7, color: '#166534',
                                      fontWeight: 700, fontSize: 11.5
                                    }}
                                    onMouseEnter={e => e.currentTarget.style.background = '#DCFCE7'}
                                    onMouseLeave={e => e.currentTarget.style.background = '#F0FDF4'}
                                  >
                                    <Plus size={14} color="#16a34a" />
                                    <span>Add &ldquo;{drugSearch.trim()}&rdquo; directly to Table</span>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Add Row Button (Opens Searchable Drug Master) */}
                          <button
                            type="button"
                            onClick={() => setIsDrugSelectorModalOpen(true)}
                            className="btn btn-sm"
                            style={{
                              background: '#036d92',
                              borderColor: '#036d92',
                              color: '#FFFFFF',
                              fontWeight: 700,
                              fontSize: 12,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              height: 34,
                              padding: '0 12px',
                              whiteSpace: 'nowrap'
                            }}
                            title="Select drug from Admin Drug Master (/admin/drugs)"
                          >
                            <Plus size={14} /> Add Row
                          </button>
                        </div>
                      </div>

                      {/* Spacious Drug Prescription Table */}
                      <div className="table-container rx-table-scroll" style={{ border: '1px solid #E2E8F0', borderRadius: 8, overflowX: 'auto', background: '#FFFFFF', boxShadow: '0 1px 3px rgba(0,0,0,0.03)', width: '100%', minWidth: 0, maxWidth: '100%' }}>
                        <table style={{ width: '100%', minWidth: rxLayoutMode === 'split' ? 840 : 1200, fontSize: rxLayoutMode === 'split' ? 11 : 12, borderCollapse: 'collapse' }}>
                          <thead>
                            <tr style={{ background: '#F8FAFC', borderBottom: '2px solid #E2E8F0' }}>
                              <th style={{ width: rxLayoutMode === 'split' ? 32 : 44, textAlign: 'center', padding: rxLayoutMode === 'split' ? '8px 4px' : '10px 6px', fontWeight: 800, color: '#475569', fontSize: rxLayoutMode === 'split' ? 10.5 : 11, letterSpacing: '0.04em' }}>No.</th>
                              <th style={{ minWidth: rxLayoutMode === 'split' ? 120 : 170, padding: rxLayoutMode === 'split' ? '8px 6px' : '10px 8px', fontWeight: 800, color: '#475569', fontSize: rxLayoutMode === 'split' ? 10.5 : 11, letterSpacing: '0.04em' }}>Drug</th>
                              <th style={{ minWidth: rxLayoutMode === 'split' ? 120 : 170, padding: rxLayoutMode === 'split' ? '8px 6px' : '10px 8px', fontWeight: 800, color: '#475569', fontSize: rxLayoutMode === 'split' ? 10.5 : 11, letterSpacing: '0.04em' }}>Combination</th>
                              <th style={{ minWidth: rxLayoutMode === 'split' ? 95 : 130, padding: rxLayoutMode === 'split' ? '8px 6px' : '10px 8px', fontWeight: 800, color: '#475569', fontSize: rxLayoutMode === 'split' ? 10.5 : 11, letterSpacing: '0.04em' }}>Brand</th>
                              <th style={{ minWidth: rxLayoutMode === 'split' ? 100 : 140, padding: rxLayoutMode === 'split' ? '8px 6px' : '10px 8px', fontWeight: 800, color: '#475569', fontSize: rxLayoutMode === 'split' ? 10.5 : 11, letterSpacing: '0.04em' }}>Brand Name</th>
                              <th style={{ width: rxLayoutMode === 'split' ? 65 : 95, padding: rxLayoutMode === 'split' ? '8px 4px' : '10px 8px', fontWeight: 800, color: '#475569', fontSize: rxLayoutMode === 'split' ? 10.5 : 11, letterSpacing: '0.04em' }}>Dose</th>
                              <th style={{ width: rxLayoutMode === 'split' ? 70 : 110, padding: rxLayoutMode === 'split' ? '8px 4px' : '10px 8px', fontWeight: 800, color: '#475569', fontSize: rxLayoutMode === 'split' ? 10.5 : 11, letterSpacing: '0.04em' }}>Frequency</th>
                              <th style={{ width: rxLayoutMode === 'split' ? 52 : 80, padding: rxLayoutMode === 'split' ? '8px 4px' : '10px 8px', fontWeight: 800, color: '#475569', fontSize: rxLayoutMode === 'split' ? 10.5 : 11, letterSpacing: '0.04em' }}>Days</th>
                              <th style={{ width: rxLayoutMode === 'split' ? 52 : 75, textAlign: 'center', padding: rxLayoutMode === 'split' ? '8px 4px' : '10px 8px', fontWeight: 800, color: '#475569', fontSize: rxLayoutMode === 'split' ? 10.5 : 11, letterSpacing: '0.04em' }}>Total</th>
                              <th style={{ minWidth: rxLayoutMode === 'split' ? 100 : 160, padding: rxLayoutMode === 'split' ? '8px 6px' : '10px 8px', fontWeight: 800, color: '#475569', fontSize: rxLayoutMode === 'split' ? 10.5 : 11, letterSpacing: '0.04em' }}>Note</th>
                              <th style={{ width: rxLayoutMode === 'split' ? 65 : 90, padding: rxLayoutMode === 'split' ? '8px 4px' : '10px 8px', fontWeight: 800, color: '#475569', fontSize: rxLayoutMode === 'split' ? 10.5 : 11, letterSpacing: '0.04em' }}>Batch No</th>
                              <th style={{ width: rxLayoutMode === 'split' ? 32 : 44, textAlign: 'center', padding: rxLayoutMode === 'split' ? '8px 4px' : '10px 6px' }} />
                            </tr>
                          </thead>
                          <tbody>
                            {uniquePrescriptions.length === 0 ? (
                              <tr>
                                <td colSpan={12} style={{ padding: '40px 24px', textAlign: 'center', background: '#FAFCFE' }}>
                                  <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 10, maxWidth: 460 }}>
                                    <div style={{ width: 48, height: 48, borderRadius: '50%', background: '#E0F2FE', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#036d92' }}>
                                      <Pill size={24} />
                                    </div>
                                    <div style={{ fontWeight: 800, fontSize: 14.5, color: '#1E293B' }}>
                                      No Prescription Medicines Added
                                    </div>
                                    <div style={{ fontSize: 12, color: '#64748B', lineHeight: 1.4 }}>
                                      Select drugs from the Admin Drug Master (/admin/drugs) to prescribe directly into table.
                                    </div>
                                    <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
                                      <button
                                        type="button"
                                        onClick={() => setIsDrugSelectorModalOpen(true)}
                                        className="btn btn-sm btn-primary"
                                        style={{ background: '#036d92', borderColor: '#036d92', fontWeight: 700, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                                      >
                                        <Plus size={14} /> Add Row
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setIsDrugSelectorModalOpen(true)}
                                        className="btn btn-sm btn-outline"
                                        style={{ background: '#FFFFFF', borderColor: '#036d92', color: '#036d92', fontWeight: 700, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                                      >
                                        <Search size={14} /> Search Drug Master
                                      </button>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            ) : (
                              uniquePrescriptions.map((rx, idx) => (
                              <tr key={rx.id || `rx-${idx}`} style={{ borderBottom: '1px solid #F1F5F9' }}>
                                <td style={{ textAlign: 'center', fontWeight: 800, color: '#334155', verticalAlign: 'middle', padding: rxLayoutMode === 'split' ? '5px 4px' : '8px', fontSize: rxLayoutMode === 'split' ? 11 : 12 }}>
                                  {idx + 1}
                                </td>

                                {/* Drug name (with inline Smart Search from Master Medicines) */}
                                <td style={{ padding: rxLayoutMode === 'split' ? '5px 4px' : '8px' }}>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                                    <div style={{ position: 'relative' }}>
                                      <Search
                                        size={12}
                                        color={openRowDrugId === rx.id ? '#036d92' : '#94A3B8'}
                                        style={{ position: 'absolute', left: 7, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
                                      />
                                      <input
                                        ref={el => { rowInputRefs.current[rx.id] = el; }}
                                        type="text"
                                        data-testid={`rx-row-drug-input-${idx}`}
                                        className="form-input"
                                        autoComplete="off"
                                        style={{
                                          fontSize: rxLayoutMode === 'split' ? 11 : 12,
                                          padding: rxLayoutMode === 'split' ? '3px 20px 3px 22px' : '5px 24px 5px 24px',
                                          height: rxLayoutMode === 'split' ? 26 : 30,
                                          fontWeight: 700,
                                          width: '100%',
                                          color: '#0F172A',
                                          background: '#FFFFFF',
                                          borderRadius: 6,
                                          border: openRowDrugId === rx.id ? '1.5px solid #036d92' : '1px solid #CBD5E1'
                                        }}
                                        placeholder="Search medicine..."
                                        value={rx.drugName ?? rx.brandName ?? ''}
                                        onFocus={() => openRowSmartSearch(rx.id)}
                                        onChange={e => {
                                          updatePrescription(rx.id, { drugName: e.target.value });
                                          if (openRowDrugId !== rx.id) {
                                            openRowSmartSearch(rx.id);
                                          } else {
                                            setRowHighlightIdx(0);
                                            updateRowDropdownPosition(rx.id);
                                          }
                                        }}
                                        onKeyDown={e => {
                                          if (openRowDrugId !== rx.id) return;
                                          if (e.key === 'ArrowDown') {
                                            e.preventDefault();
                                            setRowHighlightIdx(prev =>
                                              activeRowMatches.length > 0 ? (prev + 1) % activeRowMatches.length : 0
                                            );
                                          } else if (e.key === 'ArrowUp') {
                                            e.preventDefault();
                                            setRowHighlightIdx(prev =>
                                              activeRowMatches.length > 0 ? (prev - 1 + activeRowMatches.length) % activeRowMatches.length : 0
                                            );
                                          } else if (e.key === 'Enter') {
                                            e.preventDefault();
                                            if (activeRowMatches.length > 0) {
                                              const chosen = activeRowMatches[Math.min(rowHighlightIdx, activeRowMatches.length - 1)];
                                              if (chosen) handleSelectRowDrugFromMaster(rx, chosen);
                                            } else {
                                              setOpenRowDrugId(null);
                                            }
                                          } else if (e.key === 'Escape') {
                                            e.preventDefault();
                                            setOpenRowDrugId(null);
                                          }
                                        }}
                                      />
                                      {(rx.drugName ?? rx.brandName ?? '') && (
                                        <button
                                          type="button"
                                          tabIndex={-1}
                                          onMouseDown={e => {
                                            e.preventDefault();
                                            updatePrescription(rx.id, { drugName: '' });
                                            openRowSmartSearch(rx.id);
                                            rowInputRefs.current[rx.id]?.focus();
                                          }}
                                          style={{
                                            position: 'absolute',
                                            right: 5,
                                            top: '50%',
                                            transform: 'translateY(-50%)',
                                            background: 'none',
                                            border: 'none',
                                            color: '#94A3B8',
                                            cursor: 'pointer',
                                            padding: 2,
                                            display: 'inline-flex',
                                            alignItems: 'center'
                                          }}
                                          title="Clear & search medicines"
                                        >
                                          <X size={12} />
                                        </button>
                                      )}
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                                      {rx.drugId ? (
                                        <span className="badge badge-primary" style={{ fontSize: 9, padding: '1px 5px', fontFamily: 'monospace' }}>
                                          Master ID: {rx.drugId}
                                        </span>
                                      ) : (
                                        <span className="badge badge-warning" style={{ fontSize: 9, padding: '1px 5px' }}>
                                          Custom
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </td>

                                {/* Combination / Generic */}
                                <td style={{ padding: rxLayoutMode === 'split' ? '5px 4px' : '8px' }}>
                                  <input
                                    type="text"
                                    className="form-input"
                                    style={{
                                      fontSize: rxLayoutMode === 'split' ? 11 : 12, padding: rxLayoutMode === 'split' ? '3px 6px' : '5px 8px', height: rxLayoutMode === 'split' ? 26 : 30, fontWeight: 600, width: '100%',
                                      color: rx.visibility?.generic === false ? '#94A3B8' : '#1E293B',
                                      background: rx.visibility?.generic === false ? '#F8FAFC' : '#FFFFFF',
                                      borderRadius: 6, border: '1px solid #CBD5E1'
                                    }}
                                    placeholder="Auto / Combination"
                                    value={rx.genericName || ''}
                                    onChange={e => updatePrescription(rx.id, { genericName: e.target.value })}
                                  />
                                  <div style={{ marginTop: rxLayoutMode === 'split' ? 2 : 4 }}>
                                    <button
                                      type="button"
                                      onClick={() => togglePrescriptionVisibility(rx.id, 'generic')}
                                      style={{
                                        border: rx.visibility?.generic !== false ? '1px solid #BBF7D0' : '1px solid #E2E8F0',
                                        background: rx.visibility?.generic !== false ? '#DCFCE7' : '#F1F5F9',
                                        color: rx.visibility?.generic !== false ? '#15803D' : '#64748B',
                                        fontWeight: 800, fontSize: rxLayoutMode === 'split' ? 9 : 10, padding: rxLayoutMode === 'split' ? '1px 5px' : '2px 8px', borderRadius: 4, cursor: 'pointer',
                                        display: 'inline-flex', alignItems: 'center', gap: 3
                                      }}
                                      title={rx.visibility?.generic !== false ? "Visible on Rx (Click to hide)" : "Hidden on Rx (Click to show)"}
                                    >
                                      {rx.visibility?.generic !== false ? 'show' : 'hide'}
                                    </button>
                                  </div>
                                </td>

                                {/* Brand (Company / Manufacturer) */}
                                <td style={{ padding: rxLayoutMode === 'split' ? '5px 4px' : '8px' }}>
                                  <input
                                    type="text"
                                    className="form-input"
                                    style={{
                                      fontSize: rxLayoutMode === 'split' ? 11 : 12, padding: rxLayoutMode === 'split' ? '3px 6px' : '5px 8px', height: rxLayoutMode === 'split' ? 26 : 30, fontWeight: 600, width: '100%',
                                      color: rx.visibility?.manufacturer === false ? '#94A3B8' : '#334155',
                                      background: rx.visibility?.manufacturer === false ? '#F8FAFC' : '#FFFFFF',
                                      borderRadius: 6, border: '1px solid #CBD5E1'
                                    }}
                                    placeholder="Auto / Brand"
                                    value={rx.manufacturer || ''}
                                    onChange={e => updatePrescription(rx.id, { manufacturer: e.target.value })}
                                  />
                                  <div style={{ marginTop: rxLayoutMode === 'split' ? 2 : 4 }}>
                                    <button
                                      type="button"
                                      onClick={() => togglePrescriptionVisibility(rx.id, 'manufacturer')}
                                      style={{
                                        border: rx.visibility?.manufacturer !== false ? '1px solid #BBF7D0' : '1px solid #E2E8F0',
                                        background: rx.visibility?.manufacturer !== false ? '#DCFCE7' : '#F1F5F9',
                                        color: rx.visibility?.manufacturer !== false ? '#15803D' : '#64748B',
                                        fontWeight: 800, fontSize: rxLayoutMode === 'split' ? 9 : 10, padding: rxLayoutMode === 'split' ? '1px 5px' : '2px 8px', borderRadius: 4, cursor: 'pointer',
                                        display: 'inline-flex', alignItems: 'center', gap: 3
                                      }}
                                      title={rx.visibility?.manufacturer !== false ? "Visible on Rx (Click to hide)" : "Hidden on Rx (Click to show)"}
                                    >
                                      {rx.visibility?.manufacturer !== false ? 'show' : 'hide'}
                                    </button>
                                  </div>
                                </td>

                                {/* Brand Name */}
                                <td style={{ padding: rxLayoutMode === 'split' ? '5px 4px' : '8px' }}>
                                  <input
                                    type="text"
                                    className="form-input"
                                    style={{
                                      fontSize: rxLayoutMode === 'split' ? 11 : 12, padding: rxLayoutMode === 'split' ? '3px 6px' : '5px 8px', height: rxLayoutMode === 'split' ? 26 : 30, fontWeight: 700, width: '100%',
                                      color: rx.visibility?.brandName === false ? '#94A3B8' : '#036d92',
                                      background: rx.visibility?.brandName === false ? '#F8FAFC' : '#FFFFFF',
                                      borderRadius: 6, border: '1px solid #CBD5E1'
                                    }}
                                    placeholder="Auto / Brand Name"
                                    value={rx.brandName || ''}
                                    onChange={e => updatePrescription(rx.id, { brandName: e.target.value })}
                                  />
                                  <div style={{ marginTop: rxLayoutMode === 'split' ? 2 : 4 }}>
                                    <button
                                      type="button"
                                      onClick={() => togglePrescriptionVisibility(rx.id, 'brandName')}
                                      style={{
                                        border: rx.visibility?.brandName !== false ? '1px solid #BBF7D0' : '1px solid #E2E8F0',
                                        background: rx.visibility?.brandName !== false ? '#DCFCE7' : '#F1F5F9',
                                        color: rx.visibility?.brandName !== false ? '#15803D' : '#64748B',
                                        fontWeight: 800, fontSize: rxLayoutMode === 'split' ? 9 : 10, padding: rxLayoutMode === 'split' ? '1px 5px' : '2px 8px', borderRadius: 4, cursor: 'pointer',
                                        display: 'inline-flex', alignItems: 'center', gap: 3
                                      }}
                                      title={rx.visibility?.brandName !== false ? "Visible on Rx (Click to hide)" : "Hidden on Rx (Click to show)"}
                                    >
                                      {rx.visibility?.brandName !== false ? 'show' : 'hide'}
                                    </button>
                                  </div>
                                </td>

                                {/* Dose */}
                                <td style={{ padding: rxLayoutMode === 'split' ? '5px 4px' : '8px' }}>
                                  <input
                                    type="text"
                                    className="form-input"
                                    style={{
                                      fontSize: rxLayoutMode === 'split' ? 11 : 12, padding: rxLayoutMode === 'split' ? '3px 6px' : '5px 8px', height: rxLayoutMode === 'split' ? 26 : 30, width: '100%',
                                      color: rx.visibility?.dosage === false ? '#94A3B8' : '#334155',
                                      background: rx.visibility?.dosage === false ? '#F8FAFC' : '#FFFFFF',
                                      borderRadius: 6, border: '1px solid #CBD5E1'
                                    }}
                                    placeholder="Enter/select"
                                    value={rx.dosage}
                                    onChange={e => updatePrescription(rx.id, { dosage: e.target.value })}
                                  />
                                  <div style={{ marginTop: rxLayoutMode === 'split' ? 2 : 4 }}>
                                    <button
                                      type="button"
                                      onClick={() => togglePrescriptionVisibility(rx.id, 'dosage')}
                                      style={{
                                        border: rx.visibility?.dosage !== false ? '1px solid #BBF7D0' : '1px solid #E2E8F0',
                                        background: rx.visibility?.dosage !== false ? '#DCFCE7' : '#F1F5F9',
                                        color: rx.visibility?.dosage !== false ? '#15803D' : '#64748B',
                                        fontWeight: 800, fontSize: rxLayoutMode === 'split' ? 9 : 10, padding: rxLayoutMode === 'split' ? '1px 5px' : '2px 8px', borderRadius: 4, cursor: 'pointer',
                                        display: 'inline-flex', alignItems: 'center', gap: 3
                                      }}
                                      title={rx.visibility?.dosage !== false ? "Visible on Rx (Click to hide)" : "Hidden on Rx (Click to show)"}
                                    >
                                      {rx.visibility?.dosage !== false ? 'show' : 'hide'}
                                    </button>
                                  </div>
                                </td>

                                {/* Frequency */}
                                <td style={{ padding: rxLayoutMode === 'split' ? '5px 4px' : '8px' }}>
                                  <input
                                    type="text"
                                    className="form-input"
                                    style={{
                                      fontSize: rxLayoutMode === 'split' ? 11 : 12, padding: rxLayoutMode === 'split' ? '3px 6px' : '5px 8px', height: rxLayoutMode === 'split' ? 26 : 30, width: '100%',
                                      color: rx.visibility?.frequency === false ? '#94A3B8' : '#334155',
                                      background: rx.visibility?.frequency === false ? '#F8FAFC' : '#FFFFFF',
                                      borderRadius: 6, border: '1px solid #CBD5E1'
                                    }}
                                    placeholder="Select"
                                    value={rx.frequency}
                                    onChange={e => updatePrescription(rx.id, { frequency: e.target.value })}
                                  />
                                  <div style={{ marginTop: rxLayoutMode === 'split' ? 2 : 4 }}>
                                    <button
                                      type="button"
                                      onClick={() => togglePrescriptionVisibility(rx.id, 'frequency')}
                                      style={{
                                        border: rx.visibility?.frequency !== false ? '1px solid #BBF7D0' : '1px solid #E2E8F0',
                                        background: rx.visibility?.frequency !== false ? '#DCFCE7' : '#F1F5F9',
                                        color: rx.visibility?.frequency !== false ? '#15803D' : '#64748B',
                                        fontWeight: 800, fontSize: rxLayoutMode === 'split' ? 9 : 10, padding: rxLayoutMode === 'split' ? '1px 5px' : '2px 8px', borderRadius: 4, cursor: 'pointer',
                                        display: 'inline-flex', alignItems: 'center', gap: 3
                                      }}
                                      title={rx.visibility?.frequency !== false ? "Visible on Rx (Click to hide)" : "Hidden on Rx (Click to show)"}
                                    >
                                      {rx.visibility?.frequency !== false ? 'show' : 'hide'}
                                    </button>
                                  </div>
                                </td>

                                {/* Days */}
                                <td style={{ padding: rxLayoutMode === 'split' ? '5px 4px' : '8px' }}>
                                  <input
                                    type="text"
                                    className="form-input"
                                    style={{
                                      fontSize: rxLayoutMode === 'split' ? 11 : 12, padding: rxLayoutMode === 'split' ? '3px 6px' : '5px 8px', height: rxLayoutMode === 'split' ? 26 : 30, width: '100%',
                                      color: rx.visibility?.durationDays === false ? '#94A3B8' : '#334155',
                                      background: rx.visibility?.durationDays === false ? '#F8FAFC' : '#FFFFFF',
                                      borderRadius: 6, border: '1px solid #CBD5E1'
                                    }}
                                    placeholder="Enter"
                                    value={rx.durationDays}
                                    onChange={e => updatePrescription(rx.id, { durationDays: e.target.value })}
                                  />
                                  <div style={{ marginTop: rxLayoutMode === 'split' ? 2 : 4 }}>
                                    <button
                                      type="button"
                                      onClick={() => togglePrescriptionVisibility(rx.id, 'durationDays')}
                                      style={{
                                        border: rx.visibility?.durationDays !== false ? '1px solid #BBF7D0' : '1px solid #E2E8F0',
                                        background: rx.visibility?.durationDays !== false ? '#DCFCE7' : '#F1F5F9',
                                        color: rx.visibility?.durationDays !== false ? '#15803D' : '#64748B',
                                        fontWeight: 800, fontSize: rxLayoutMode === 'split' ? 9 : 10, padding: rxLayoutMode === 'split' ? '1px 5px' : '2px 8px', borderRadius: 4, cursor: 'pointer',
                                        display: 'inline-flex', alignItems: 'center', gap: 3
                                      }}
                                      title={rx.visibility?.durationDays !== false ? "Visible on Rx (Click to hide)" : "Hidden on Rx (Click to show)"}
                                    >
                                      {rx.visibility?.durationDays !== false ? 'show' : 'hide'}
                                    </button>
                                  </div>
                                </td>

                                {/* Total */}
                                <td style={{ padding: rxLayoutMode === 'split' ? '5px 4px' : '8px' }}>
                                  <input
                                    type="text"
                                    className="form-input"
                                    style={{
                                      fontSize: rxLayoutMode === 'split' ? 11 : 12, padding: rxLayoutMode === 'split' ? '3px 4px' : '5px 6px', height: rxLayoutMode === 'split' ? 26 : 30, fontWeight: 800, textAlign: 'center', width: '100%',
                                      color: rx.visibility?.totalQty === false ? '#94A3B8' : '#0F172A',
                                      background: rx.visibility?.totalQty === false ? '#F8FAFC' : '#FFFFFF',
                                      borderRadius: 6, border: '1px solid #CBD5E1'
                                    }}
                                    placeholder="Auto"
                                    value={rx.totalQty}
                                    onChange={e => updatePrescription(rx.id, { totalQty: e.target.value })}
                                  />
                                  <div style={{ marginTop: rxLayoutMode === 'split' ? 2 : 4, textAlign: 'center' }}>
                                    <button
                                      type="button"
                                      onClick={() => togglePrescriptionVisibility(rx.id, 'totalQty')}
                                      style={{
                                        border: rx.visibility?.totalQty !== false ? '1px solid #BBF7D0' : '1px solid #E2E8F0',
                                        background: rx.visibility?.totalQty !== false ? '#DCFCE7' : '#F1F5F9',
                                        color: rx.visibility?.totalQty !== false ? '#15803D' : '#64748B',
                                        fontWeight: 800, fontSize: rxLayoutMode === 'split' ? 9 : 10, padding: rxLayoutMode === 'split' ? '1px 5px' : '2px 8px', borderRadius: 4, cursor: 'pointer',
                                        display: 'inline-flex', alignItems: 'center', gap: 3
                                      }}
                                      title={rx.visibility?.totalQty !== false ? "Visible on Rx (Click to hide)" : "Hidden on Rx (Click to show)"}
                                    >
                                      {rx.visibility?.totalQty !== false ? 'show' : 'hide'}
                                    </button>
                                  </div>
                                </td>

                                {/* Note */}
                                <td style={{ padding: rxLayoutMode === 'split' ? '5px 4px' : '8px' }}>
                                  <input
                                    type="text"
                                    className="form-input"
                                    style={{
                                      fontSize: rxLayoutMode === 'split' ? 11 : 12, padding: rxLayoutMode === 'split' ? '3px 6px' : '5px 8px', height: rxLayoutMode === 'split' ? 26 : 30, width: '100%',
                                      color: rx.visibility?.instructions === false ? '#94A3B8' : '#475569',
                                      background: rx.visibility?.instructions === false ? '#F8FAFC' : '#FFFFFF',
                                      borderRadius: 6, border: '1px solid #CBD5E1'
                                    }}
                                    placeholder="Enter"
                                    value={rx.instructions}
                                    onChange={e => updatePrescription(rx.id, { instructions: e.target.value })}
                                  />
                                  <div style={{ marginTop: rxLayoutMode === 'split' ? 2 : 4 }}>
                                    <button
                                      type="button"
                                      onClick={() => togglePrescriptionVisibility(rx.id, 'instructions')}
                                      style={{
                                        border: rx.visibility?.instructions !== false ? '1px solid #BBF7D0' : '1px solid #E2E8F0',
                                        background: rx.visibility?.instructions !== false ? '#DCFCE7' : '#F1F5F9',
                                        color: rx.visibility?.instructions !== false ? '#15803D' : '#64748B',
                                        fontWeight: 800, fontSize: rxLayoutMode === 'split' ? 9 : 10, padding: rxLayoutMode === 'split' ? '1px 5px' : '2px 8px', borderRadius: 4, cursor: 'pointer',
                                        display: 'inline-flex', alignItems: 'center', gap: 3
                                      }}
                                      title={rx.visibility?.instructions !== false ? "Visible on Rx (Click to hide)" : "Hidden on Rx (Click to show)"}
                                    >
                                      {rx.visibility?.instructions !== false ? 'show' : 'hide'}
                                    </button>
                                  </div>
                                </td>

                                {/* Price */}
                                <td style={{ padding: rxLayoutMode === 'split' ? '5px 4px' : '8px' }}>
                                  <input
                                    type="text"
                                    className="form-input"
                                    style={{
                                      fontSize: rxLayoutMode === 'split' ? 11 : 12, padding: rxLayoutMode === 'split' ? '3px 6px' : '5px 8px', height: rxLayoutMode === 'split' ? 26 : 30, fontWeight: 700, width: '100%',
                                      color: rx.visibility?.price === false ? '#94A3B8' : '#036d92',
                                      background: rx.visibility?.price === false ? '#F8FAFC' : '#FFFFFF',
                                      borderRadius: 6, border: '1px solid #CBD5E1'
                                    }}
                                    placeholder="Auto"
                                    value={rx.price !== undefined ? String(rx.price) : (rx.slotNo || '')}
                                    onChange={e => updatePrescription(rx.id, { price: e.target.value, slotNo: e.target.value })}
                                  />
                                  <div style={{ marginTop: rxLayoutMode === 'split' ? 2 : 4 }}>
                                    <button
                                      type="button"
                                      onClick={() => togglePrescriptionVisibility(rx.id, 'price')}
                                      style={{
                                        border: rx.visibility?.price !== false ? '1px solid #BBF7D0' : '1px solid #E2E8F0',
                                        background: rx.visibility?.price !== false ? '#DCFCE7' : '#F1F5F9',
                                        color: rx.visibility?.price !== false ? '#15803D' : '#64748B',
                                        fontWeight: 800, fontSize: rxLayoutMode === 'split' ? 9 : 10, padding: rxLayoutMode === 'split' ? '1px 5px' : '2px 8px', borderRadius: 4, cursor: 'pointer',
                                        display: 'inline-flex', alignItems: 'center', gap: 3
                                      }}
                                      title={rx.visibility?.price !== false ? "Visible on Rx (Click to hide)" : "Hidden on Rx (Click to show)"}
                                    >
                                      {rx.visibility?.price !== false ? 'show' : 'hide'}
                                    </button>
                                  </div>
                                </td>

                                {/* Delete action */}
                                <td style={{ textAlign: 'center', verticalAlign: 'middle', padding: rxLayoutMode === 'split' ? '5px 4px' : '8px' }}>
                                  <button
                                    type="button"
                                    onClick={() => removePrescription(rx.id)}
                                    style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: rxLayoutMode === 'split' ? 2 : 4, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                                    title="Remove prescription item"
                                  >
                                    <X size={rxLayoutMode === 'split' ? 14 : 16} />
                                  </button>
                                </td>
                              </tr>
                            )))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Sub-tab 1 Switch Prompt Banner when on Drugs tab */}
                    {rxActiveSubTab === 'drugs' && (
                      <div style={{
                        marginTop: 14,
                        padding: '12px 18px',
                        background: '#F0F9FF',
                        border: '1px solid #BAE6FD',
                        borderRadius: 8,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 10
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <Scissors size={18} color="#0369A1" />
                          <div>
                            <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0C4A6E' }}>
                              Clinical Supplies &amp; Minor Procedure Instruments
                            </div>
                            <div style={{ fontSize: 11, color: '#64748B' }}>
                              Add consumables, sutures, syringes, or surgical tools for this patient.
                            </div>
                          </div>
                          <span className="badge" style={{ fontSize: 10.5, background: '#E0F2FE', color: '#0369A1', fontWeight: 800 }}>
                            {uniqueProcedurePrescriptions.length} Configured
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setRxActiveSubTab('procedures');
                            setShowProcSideOption(true);
                          }}
                          className="btn btn-sm"
                          style={{
                            background: '#036d92',
                            color: '#FFFFFF',
                            border: 'none',
                            fontWeight: 700,
                            fontSize: 12,
                            padding: '6px 14px',
                            borderRadius: 6,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            cursor: 'pointer'
                          }}
                        >
                          <span>Open 2. Procedure Prescription &amp; Supplies</span>
                          <span>→</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* SUB-TAB 2: PROCEDURE PRESCRIPTION CARD (Spacious & Cleanly Proportioned) */}
                {(rxActiveSubTab === 'procedures' || rxActiveSubTab === 'both') && (
                  showProcSideOption ? (
                    <div id="procedure-prescription-section" className="card" style={{
                      border: '1.5px solid #BAE6FD',
                      background: '#F8FAFC',
                      borderRadius: 10,
                      overflow: 'hidden',
                      width: '100%',
                      minWidth: 0,
                      maxWidth: '100%',
                      boxShadow: '0 2px 8px rgba(3, 109, 146, 0.05)',
                      marginTop: (rxActiveSubTab === 'both' && rxLayoutMode === 'split') ? 0 : 4
                    }}>
                      {/* Procedure Card Header */}
                      <div style={{
                        padding: rxLayoutMode === 'split' ? '10px 14px' : '12px 18px', background: 'linear-gradient(180deg, #F0F9FF 0%, #E0F2FE 100%)', borderBottom: '1px solid #BAE6FD',
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8
                      }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Scissors size={16} color="#036d92" />
                            <span style={{ fontWeight: 800, fontSize: rxLayoutMode === 'split' ? 12.5 : 13.5, color: '#0C4A6E' }}>
                              Procedure Supplies ({uniqueProcedurePrescriptions.length})
                            </span>
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {rxActiveSubTab === 'procedures' && (
                            <button
                              type="button"
                              onClick={() => setRxActiveSubTab('drugs')}
                              className="btn btn-sm"
                              style={{
                                background: '#FFFFFF',
                                border: '1px solid #CBD5E1',
                                color: '#475569',
                                fontWeight: 700,
                                fontSize: 11.5,
                                padding: '4px 10px',
                                borderRadius: 5,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                cursor: 'pointer'
                              }}
                              title="Switch back to 1. Drug Prescription"
                            >
                              <span>← 1. Drug Prescription</span>
                            </button>
                          )}
                          <button
                            type="button"
                            id="proc-header-add-btn"
                            onClick={() => setIsProcSelectorModalOpen(true)}
                            className="btn btn-sm"
                            style={{
                              background: '#036d92',
                              color: '#FFFFFF',
                              border: 'none',
                              fontWeight: 700,
                              fontSize: 11.5,
                              padding: '4px 10px',
                              borderRadius: 5,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              cursor: 'pointer'
                            }}
                            title="Search catalog from Clinical Masters (/admin/procedures & /admin/drugs)"
                          >
                            <Plus size={13} />
                            <span>+ Add</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowProcSideOption(false)}
                            style={{
                              background: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: 5,
                              padding: '4px 10px', color: '#64748B', cursor: 'pointer', fontSize: 11, fontWeight: 700,
                              display: 'inline-flex', alignItems: 'center', gap: 4
                            }}
                            title="Collapse procedure section"
                          >
                            <X size={13} />
                            <span>Hide Section</span>
                          </button>
                        </div>
                      </div>

                      <div style={{ padding: rxLayoutMode === 'split' ? 12 : 16 }}>
                        {/* Add Instrument / Supply Tool */}
                        <div style={{ background: '#FFFFFF', padding: rxLayoutMode === 'split' ? 10 : 14, borderRadius: 8, border: '1px solid #CBD5E1', marginBottom: 14 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                            <span style={{ fontSize: 11.5, fontWeight: 800, color: '#036d92', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
                              <Plus size={14} /> Add Instrument / Supply to Procedure List
                            </span>
                            <span style={{ fontSize: 11, color: '#64748B' }}>
                              Select from catalog or custom
                            </span>
                          </div>

                          <div style={{
                            display: 'grid',
                            gridTemplateColumns: rxLayoutMode === 'split' ? '1fr' : '1.7fr 110px 160px auto',
                            gap: 8,
                            alignItems: 'flex-end'
                          }}>
                            {/* Column 1: Instrument / Drug with Dynamic Search & Catalog Dropdown */}
                            <div style={{ position: 'relative' }}>
                              <label className="form-label" style={{ fontWeight: 700, fontSize: 11, marginBottom: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span>Instrument / Drug *</span>
                                {procRxSource === 'PROCEDURE_MASTER' ? (
                                  <span style={{ color: '#0369A1', fontWeight: 800, fontSize: 10, background: '#E0F2FE', padding: '1px 6px', borderRadius: 4 }}>
                                    PROCEDURE MASTER {procRxIdCode ? `(${procRxIdCode})` : ''}
                                  </span>
                                ) : procRxSource === 'DRUG_FORMULARY' ? (
                                  <span style={{ color: '#7E22CE', fontWeight: 800, fontSize: 10, background: '#F3E8FF', padding: '1px 6px', borderRadius: 4 }}>
                                    CENTRAL DRUG FORMULARY {procRxIdCode ? `(${procRxIdCode})` : ''}
                                  </span>
                                ) : procRxSource === 'CUSTOM' ? (
                                  <span style={{ color: '#92400E', fontWeight: 800, fontSize: 10, background: '#FEF3C7', padding: '1px 6px', borderRadius: 4 }}>
                                    Source: CUSTOM {procRxIdCode ? `(${procRxIdCode})` : ''}
                                  </span>
                                ) : procRxIdCode ? (
                                  <span style={{ color: '#0369A1', fontWeight: 800, fontSize: 10, fontFamily: 'monospace', background: '#E0F2FE', padding: '1px 6px', borderRadius: 4 }}>
                                    ID: {procRxIdCode}
                                  </span>
                                ) : null}
                              </label>
                              <div style={{ position: 'relative' }}>
                                <input
                                  type="text"
                                  id="proc-input-name"
                                  className="form-input"
                                  placeholder="Search / Select from Clinical Masters"
                                  value={procRxItemName}
                                  onFocus={() => setShowProcCatalogDropdown(true)}
                                  onChange={e => {
                                    const val = e.target.value;
                                    setProcRxItemName(val);
                                    setShowProcCatalogDropdown(true);
                                  }}
                                  onKeyDown={e => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleAddProcedurePrescription();
                                    }
                                  }}
                                  style={{ fontSize: 12, padding: '6px 10px', fontWeight: 600, height: 34 }}
                                />
                                {procRxItemName && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setProcRxItemName('');
                                      setProcRxIdCode('');
                                      setProcRxQty(1);
                                      setProcRxSource('');
                                      setProcRxMasterId('');
                                    }}
                                    style={{
                                      position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)',
                                      background: 'none', border: 'none', color: '#94A3B8', cursor: 'pointer', padding: 2
                                    }}
                                  >
                                    <X size={14} />
                                  </button>
                                )}
                              </div>

                              {/* Interactive Autocomplete Dropdown: PROCEDURE MASTER + CENTRAL DRUG FORMULARY + Custom Item */}
                              {showProcCatalogDropdown && (
                                <div
                                  style={{
                                    position: 'absolute',
                                    top: '100%',
                                    left: 0,
                                    right: 0,
                                    zIndex: 150,
                                    background: '#FFFFFF',
                                    border: '1.5px solid #036d92',
                                    borderRadius: 8,
                                    boxShadow: '0 12px 28px -4px rgba(0, 0, 0, 0.25)',
                                    marginTop: 4,
                                    maxHeight: 320,
                                    overflowY: 'auto'
                                  }}
                                >
                                  <div style={{ padding: '8px 12px', background: '#F0F9FF', borderBottom: '1px solid #BAE6FD', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <div>
                                      <span style={{ fontSize: 11, fontWeight: 800, color: '#0369A1', textTransform: 'uppercase' }}>
                                        Select from catalog or custom
                                      </span>
                                      <div style={{ fontSize: 9.5, color: '#64748B' }}>
                                        Master Source: /admin/procedures &amp; /admin/drugs
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => setShowProcCatalogDropdown(false)}
                                      style={{ background: 'none', border: 'none', color: '#64748B', fontSize: 11, cursor: 'pointer', fontWeight: 700 }}
                                    >
                                      Close ✕
                                    </button>
                                  </div>

                                  {/* Group 1: PROCEDURE MASTER */}
                                  <div style={{ background: '#F8FAFC', padding: '6px 12px', borderBottom: '1px solid #E2E8F0', fontSize: 10.5, fontWeight: 800, color: '#0369A1', letterSpacing: '0.05em', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span>PROCEDURE MASTER ({filteredCatalogProcedures.length})</span>
                                    <span style={{ fontSize: 9.5, background: '#E0F2FE', color: '#0369A1', padding: '1px 5px', borderRadius: 3 }}>/admin/procedures</span>
                                  </div>
                                  {filteredCatalogProcedures.length === 0 ? (
                                    <div style={{ padding: '6px 12px', fontSize: 11, color: '#94A3B8', fontStyle: 'italic' }}>No procedure master matches</div>
                                  ) : (
                                    filteredCatalogProcedures.map(proc => (
                                      <div
                                        key={`proc-item-${proc.id}`}
                                        onMouseDown={() => handleSelectFromProcedureMaster(proc)}
                                        style={{
                                          padding: '8px 12px',
                                          borderBottom: '1px solid #F1F5F9',
                                          cursor: 'pointer',
                                          display: 'flex',
                                          justifyContent: 'space-between',
                                          alignItems: 'center',
                                          gap: 8,
                                          background: procRxItemName === proc.name ? '#F0F9FF' : '#FFFFFF'
                                        }}
                                        onMouseEnter={e => (e.currentTarget.style.background = '#F0F9FF')}
                                        onMouseLeave={e => (e.currentTarget.style.background = procRxItemName === proc.name ? '#F0F9FF' : '#FFFFFF')}
                                      >
                                        <div>
                                          <div style={{ fontWeight: 700, fontSize: 12, color: '#0F172A' }}>{proc.name}</div>
                                          <div style={{ fontSize: 10, color: '#64748B', display: 'flex', gap: 6, marginTop: 1 }}>
                                            <span style={{ background: '#F1F5F9', padding: '1px 5px', borderRadius: 3 }}>{proc.category}</span>
                                            <span style={{ color: '#059669', fontWeight: 700 }}>₹{proc.basePrice}</span>
                                          </div>
                                        </div>
                                        <div style={{ textAlign: 'right' }}>
                                          <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 10.5, background: '#E0F2FE', color: '#0369A1', padding: '2px 6px', borderRadius: 4 }}>
                                            {proc.code || proc.id}
                                          </span>
                                        </div>
                                      </div>
                                    ))
                                  )}

                                  {/* Group 2: CENTRAL DRUG FORMULARY */}
                                  <div style={{ background: '#FAF5FF', padding: '6px 12px', borderBottom: '1px solid #F3E8FF', borderTop: '1px solid #E2E8F0', fontSize: 10.5, fontWeight: 800, color: '#7E22CE', letterSpacing: '0.05em', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span>CENTRAL DRUG FORMULARY ({filteredCatalogDrugs.length})</span>
                                    <span style={{ fontSize: 9.5, background: '#F3E8FF', color: '#7E22CE', padding: '1px 5px', borderRadius: 3 }}>/admin/drugs</span>
                                  </div>
                                  {filteredCatalogDrugs.length === 0 ? (
                                    <div style={{ padding: '6px 12px', fontSize: 11, color: '#94A3B8', fontStyle: 'italic' }}>No formulary drug matches</div>
                                  ) : (
                                    filteredCatalogDrugs.map(drug => {
                                      const displayName = drug.brandName ? `${drug.brandName} (${drug.name})` : drug.name;
                                      return (
                                        <div
                                          key={`drug-item-${drug.id}`}
                                          onMouseDown={() => handleSelectFromDrugFormulary(drug)}
                                          style={{
                                            padding: '8px 12px',
                                            borderBottom: '1px solid #F1F5F9',
                                            cursor: 'pointer',
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            gap: 8,
                                            background: procRxItemName === displayName ? '#FAF5FF' : '#FFFFFF'
                                          }}
                                          onMouseEnter={e => (e.currentTarget.style.background = '#FAF5FF')}
                                          onMouseLeave={e => (e.currentTarget.style.background = procRxItemName === displayName ? '#FAF5FF' : '#FFFFFF')}
                                        >
                                          <div>
                                            <div style={{ fontWeight: 700, fontSize: 12, color: '#0F172A' }}>{displayName}</div>
                                            <div style={{ fontSize: 10, color: '#64748B', display: 'flex', gap: 6, marginTop: 1 }}>
                                              <span style={{ background: '#F3E8FF', color: '#6B21A8', padding: '1px 5px', borderRadius: 3 }}>{drug.formulation || 'Drug'}</span>
                                              <span>{drug.manufacturer || 'Formulary'}</span>
                                            </div>
                                          </div>
                                          <div style={{ textAlign: 'right' }}>
                                            <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 10.5, background: '#F3E8FF', color: '#6B21A8', padding: '2px 6px', borderRadius: 4 }}>
                                              {drug.slotNo || drug.id}
                                            </span>
                                          </div>
                                        </div>
                                      );
                                    })
                                  )}

                                  {/* Group 3: Custom Item */}
                                  <div
                                    onMouseDown={() => handleUseCustomItem()}
                                    style={{
                                      padding: '10px 14px',
                                      background: '#FFFBEB',
                                      borderTop: '1px solid #FDE68A',
                                      cursor: 'pointer',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: 8,
                                      color: '#92400E',
                                      fontSize: 11.5,
                                      fontWeight: 700
                                    }}
                                  >
                                    <Plus size={14} color="#D97706" />
                                    <span>+ Use Custom Item {procRxItemName ? `"${procRxItemName}"` : ''} (Source: CUSTOM • Not added to master catalog)</span>
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* Column 2: Quantity * */}
                            <div>
                              <label className="form-label" style={{ fontWeight: 700, fontSize: 11, marginBottom: 3 }}>
                                Quantity *
                              </label>
                              <input
                                type="number"
                                id="proc-input-qty"
                                min={1}
                                className="form-input"
                                value={procRxQty}
                                onChange={e => setProcRxQty(parseInt(e.target.value) || 1)}
                                style={{ fontSize: 12, padding: '6px 8px', textAlign: 'center', fontWeight: 800, height: 35 }}
                              />
                            </div>

                            {/* Column 3: ID / CORD */}
                            <div>
                              <label className="form-label" style={{ fontWeight: 700, fontSize: 11, marginBottom: 3 }}>
                                ID / CORD
                              </label>
                              <input
                                type="text"
                                id="proc-input-idcode"
                                className="form-input"
                                placeholder="ID code..."
                                value={procRxIdCode}
                                onChange={e => setProcRxIdCode(e.target.value)}
                                style={{ fontSize: 12, padding: '6px 8px', fontFamily: 'monospace', fontWeight: 700, height: 35 }}
                              />
                            </div>

                            {/* Column 4: + Add Instrument */}
                            <button
                              type="button"
                              id="proc-form-add-btn"
                              onClick={() => handleAddProcedurePrescription()}
                              className="btn btn-primary"
                              style={{ background: '#036d92', borderColor: '#036d92', fontWeight: 800, padding: '0 16px', height: 35, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                            >
                              <Plus size={14} /> + Add Instrument
                            </button>
                          </div>
                        </div>

                        {/* Active Procedure Prescriptions Table */}
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                            <span style={{ fontWeight: 800, fontSize: 13, color: '#1E293B' }}>
                              Active Procedure Items ({uniqueProcedurePrescriptions.length})
                            </span>
                            <span style={{ fontSize: 11, color: '#059669', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              ✓ Included in final prescription slip
                            </span>
                          </div>

                          {uniqueProcedurePrescriptions.length === 0 ? (
                            <div style={{
                              textAlign: 'center',
                              padding: '28px 18px',
                              background: 'linear-gradient(180deg, #F8FAFC 0%, #FFFFFF 100%)',
                              borderRadius: 8,
                              border: '1.5px dashed #CBD5E1',
                              color: '#64748B'
                            }}>
                              <div style={{
                                width: 44,
                                height: 44,
                                borderRadius: '50%',
                                background: '#E0F2FE',
                                color: '#036d92',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                margin: '0 auto 8px'
                              }}>
                                <Scissors size={22} />
                              </div>
                              <div style={{ fontWeight: 800, fontSize: 13.5, color: '#1E293B' }}>
                                No Procedure Instruments or Supplies Added (Optional)
                              </div>
                              <div style={{ fontSize: 11.5, color: '#64748B', maxWidth: 460, margin: '4px auto 12px', lineHeight: 1.4 }}>
                                Prescribe clinical consumables (e.g. Sutures, Derma Rollers, Syringes) from Procedure Master or Drug Formulary. Only items marked &ldquo;✓ Print on Rx&rdquo; will appear on the final printed Rx slip.
                              </div>
                              <button
                                type="button"
                                onClick={() => setIsProcSelectorModalOpen(true)}
                                className="btn btn-outline btn-sm"
                                style={{
                                  background: '#FFFFFF',
                                  borderColor: '#036d92',
                                  color: '#036d92',
                                  fontWeight: 700,
                                  fontSize: 11.5,
                                  padding: '5px 14px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 6
                                }}
                              >
                                <Plus size={13} /> Select from Clinical Masters
                              </button>
                            </div>
                          ) : (
                            <div className="table-container rx-table-scroll" style={{ border: '1px solid #CBD5E1', borderRadius: 8, background: '#FFFFFF', overflowX: 'auto', width: '100%', minWidth: 0, maxWidth: '100%' }}>
                              <table style={{ width: '100%', minWidth: rxLayoutMode === 'split' ? 410 : 680, fontSize: rxLayoutMode === 'split' ? 11.5 : 12, borderCollapse: 'collapse' }}>
                                <thead>
                                  <tr style={{ background: '#F8FAFC', borderBottom: '2px solid #E2E8F0' }}>
                                    <th style={{ width: rxLayoutMode === 'split' ? 30 : 45, textAlign: 'center', padding: rxLayoutMode === 'split' ? '7px 4px' : '9px 8px', fontWeight: 800, color: '#475569', fontSize: rxLayoutMode === 'split' ? 10.5 : 11, letterSpacing: '0.04em' }}>NO</th>
                                    <th style={{ minWidth: rxLayoutMode === 'split' ? 125 : 220, padding: rxLayoutMode === 'split' ? '7px 8px' : '9px 12px', fontWeight: 800, color: '#475569', fontSize: rxLayoutMode === 'split' ? 10.5 : 11, letterSpacing: '0.04em' }}>INSTRUMENT / DRUG</th>
                                    <th style={{ width: rxLayoutMode === 'split' ? 55 : 90, textAlign: 'center', padding: rxLayoutMode === 'split' ? '7px 4px' : '9px 8px', fontWeight: 800, color: '#475569', fontSize: rxLayoutMode === 'split' ? 10.5 : 11, letterSpacing: '0.04em' }}>QUANTITY</th>
                                    <th style={{ width: rxLayoutMode === 'split' ? 80 : 140, padding: rxLayoutMode === 'split' ? '7px 6px' : '9px 10px', fontWeight: 800, color: '#475569', fontSize: rxLayoutMode === 'split' ? 10.5 : 11, letterSpacing: '0.04em' }}>ID / CORD</th>
                                    <th style={{ width: rxLayoutMode === 'split' ? 80 : 120, textAlign: 'center', padding: rxLayoutMode === 'split' ? '7px 4px' : '9px 8px', fontWeight: 800, color: '#475569', fontSize: rxLayoutMode === 'split' ? 10.5 : 11, letterSpacing: '0.04em' }}>PRINT STATUS</th>
                                    <th style={{ width: rxLayoutMode === 'split' ? 30 : 40, textAlign: 'center', padding: rxLayoutMode === 'split' ? '7px 4px' : '9px 6px' }} />
                                  </tr>
                                </thead>
                                <tbody>
                                  {uniqueProcedurePrescriptions.map((item, idx) => (
                                    <tr key={item.id || `proc-${idx}`} style={{ borderBottom: '1px solid #F1F5F9' }}>
                                      <td style={{ textAlign: 'center', fontWeight: 800, color: '#334155', verticalAlign: 'middle', padding: rxLayoutMode === 'split' ? '5px 4px' : '8px', fontSize: rxLayoutMode === 'split' ? 11 : 12 }}>
                                        {idx + 1}
                                      </td>
                                      <td style={{ padding: rxLayoutMode === 'split' ? '5px 4px' : '8px' }}>
                                        <input
                                          type="text"
                                          className="form-input"
                                          style={{ fontSize: rxLayoutMode === 'split' ? 11.5 : 12, padding: rxLayoutMode === 'split' ? '4px 6px' : '5px 10px', height: rxLayoutMode === 'split' ? 26 : 30, fontWeight: 700, color: '#036d92', width: '100%', borderRadius: 6, border: '1px solid #CBD5E1' }}
                                          value={item.itemName}
                                          onChange={e => updateProcedurePrescription(item.id, { itemName: e.target.value })}
                                        />
                                        <div style={{ marginTop: 3, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                                          {item.source === 'PROCEDURE_MASTER' || item.procedureId ? (
                                            <span style={{ fontSize: 9.5, color: '#0369A1', background: '#E0F2FE', padding: '1px 6px', borderRadius: 3, fontWeight: 700, border: '1px solid #BAE6FD' }}>
                                              Procedure Master (ID: {item.procedureId || item.idCode})
                                            </span>
                                          ) : item.source === 'DRUG_FORMULARY' || item.drugId ? (
                                            <span style={{ fontSize: 9.5, color: '#7C3AED', background: '#F5F3FF', padding: '1px 6px', borderRadius: 3, fontWeight: 700, border: '1px solid #DDD6FE' }}>
                                              Central Drug Formulary (ID: {item.drugId || item.idCode})
                                            </span>
                                          ) : (
                                            <span style={{ fontSize: 9.5, color: '#92400E', background: '#FEF3C7', padding: '1px 6px', borderRadius: 3, fontWeight: 700, border: '1px solid #FDE68A' }}>
                                              Source: CUSTOM
                                            </span>
                                          )}
                                        </div>
                                      </td>
                                      <td style={{ padding: rxLayoutMode === 'split' ? '5px 4px' : '8px' }}>
                                        <input
                                          type="number"
                                          min={1}
                                          className="form-input"
                                          style={{ fontSize: rxLayoutMode === 'split' ? 11.5 : 12, padding: rxLayoutMode === 'split' ? '4px 4px' : '5px 6px', height: rxLayoutMode === 'split' ? 26 : 30, textAlign: 'center', fontWeight: 800, width: '100%', borderRadius: 6, border: '1px solid #CBD5E1' }}
                                          value={item.quantity}
                                          onChange={e => updateProcedurePrescription(item.id, { quantity: parseInt(e.target.value) || 1 })}
                                        />
                                      </td>
                                      <td style={{ padding: rxLayoutMode === 'split' ? '5px 4px' : '8px' }}>
                                        <input
                                          type="text"
                                          className="form-input"
                                          style={{ fontSize: rxLayoutMode === 'split' ? 11 : 12, padding: rxLayoutMode === 'split' ? '4px 6px' : '5px 8px', height: rxLayoutMode === 'split' ? 26 : 30, fontFamily: 'monospace', fontWeight: 700, color: '#334155', width: '100%', borderRadius: 6, border: '1px solid #CBD5E1' }}
                                          value={item.idCode || ''}
                                          onChange={e => updateProcedurePrescription(item.id, { idCode: e.target.value })}
                                        />
                                      </td>
                                      <td style={{ textAlign: 'center', padding: rxLayoutMode === 'split' ? '5px 4px' : '8px', verticalAlign: 'middle' }}>
                                        <button
                                          type="button"
                                          onClick={() => updateProcedurePrescription(item.id, { printOnRx: item.printOnRx === false ? true : false })}
                                          style={{
                                            background: item.printOnRx === false ? '#F1F5F9' : '#ECFDF5',
                                            color: item.printOnRx === false ? '#64748B' : '#059669',
                                            border: item.printOnRx === false ? '1px solid #CBD5E1' : '1px solid #A7F3D0',
                                            borderRadius: 5,
                                            padding: rxLayoutMode === 'split' ? '2px 6px' : '3px 9px',
                                            fontWeight: 700,
                                            fontSize: rxLayoutMode === 'split' ? 10 : 11,
                                            cursor: 'pointer',
                                            whiteSpace: 'nowrap',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 3
                                          }}
                                          title={item.printOnRx === false ? "Click to include in final prescription slip" : "Click to exclude from final prescription slip"}
                                        >
                                          {item.printOnRx === false ? '✕ Do Not Print' : '✓ Print on Rx'}
                                        </button>
                                      </td>
                                      <td style={{ textAlign: 'center', padding: rxLayoutMode === 'split' ? '5px 4px' : '8px', verticalAlign: 'middle' }}>
                                        <button
                                          type="button"
                                          onClick={() => removeProcedurePrescription(item.id)}
                                          style={{
                                            background: 'none',
                                            border: 'none',
                                            color: '#EF4444',
                                            cursor: 'pointer',
                                            padding: rxLayoutMode === 'split' ? 2 : 4,
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            borderRadius: 4
                                          }}
                                          title="Remove item (does not delete master record)"
                                        >
                                          <Trash2 size={rxLayoutMode === 'split' ? 14 : 16} />
                                        </button>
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
                    /* Collapsed Procedure Prompt Banner */
                    <div style={{
                      padding: '12px 18px',
                      background: '#F0F9FF',
                      border: '1.5px dashed #93C5FD',
                      borderRadius: 8,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 10,
                      width: '100%'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Scissors size={18} color="#036d92" />
                        <div>
                          <div style={{ fontWeight: 800, fontSize: 13, color: '#0C4A6E' }}>
                            Procedure Prescription (Optional)
                          </div>
                          <div style={{ fontSize: 11, color: '#64748B' }}>
                            Clinical instruments, sutures, or consumables for minor procedures.
                          </div>
                        </div>
                        <span className="badge" style={{ fontSize: 10.5, background: '#0284C7', color: '#FFFFFF', fontWeight: 800 }}>
                          {uniqueProcedurePrescriptions.length} Configured
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <button
                          type="button"
                          onClick={() => setIsProcSelectorModalOpen(true)}
                          className="btn btn-sm btn-primary"
                          style={{ background: '#036d92', borderColor: '#036d92', color: '#FFFFFF', fontWeight: 800, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                        >
                          <Plus size={13} /> + Add
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowProcSideOption(true)}
                          className="btn btn-outline btn-sm"
                          style={{ background: '#FFFFFF', borderColor: '#036d92', color: '#036d92', fontWeight: 800, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                        >
                          Open Procedure Prescription ({uniqueProcedurePrescriptions.length} Items)
                        </button>
                      </div>
                    </div>
                  ))
                }
                </div>

            {/* Prescriptions Action & Navigation Footer Bar */}
            <div style={{
              marginTop: 18,
              padding: '12px 18px',
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: 10,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12
            }}>
              {/* Left: Summary Count */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 12, color: '#475569', fontWeight: 600 }}>
                <span>{uniquePrescriptions.length} Medicines</span>
                {uniqueProcedurePrescriptions.length > 0 && (
                  <span>• {uniqueProcedurePrescriptions.length} Supplies</span>
                )}
              </div>

              {/* Right: Actions */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => setShowPrescriptionModal(true)}
                  className="btn btn-outline"
                  style={{
                    background: '#FFFFFF',
                    borderColor: '#CBD5E1',
                    color: '#334155',
                    fontSize: 12,
                    fontWeight: 700,
                    height: 36,
                    padding: '0 14px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                  title="View formatted printable prescription slip preview"
                >
                  <Eye size={14} /> Preview Prescription Slip
                </button>

                <button
                  type="button"
                  onClick={handleSaveClinicalData}
                  className="btn btn-outline"
                  style={{
                    background: '#FFFFFF',
                    borderColor: '#CBD5E1',
                    color: '#334155',
                    fontSize: 12,
                    fontWeight: 700,
                    height: 36,
                    padding: '0 14px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                  title="Save current prescription as draft"
                >
                  <Save size={14} /> Save Draft
                </button>

                {rxActiveSubTab === 'drugs' ? (
                  <div style={{ display: 'inline-flex', gap: 8 }}>
                    <button
                      type="button"
                      onClick={() => {
                        handleSaveClinicalData();
                        setRxActiveSubTab('procedures');
                        setShowProcSideOption(true);
                      }}
                      className="btn btn-outline"
                      style={{
                        background: '#F0F9FF',
                        borderColor: '#BAE6FD',
                        color: '#0369A1',
                        fontWeight: 800,
                        fontSize: 12,
                        height: 36,
                        padding: '0 14px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6
                      }}
                      title="Proceed to 2. Procedure Prescription & Supplies"
                    >
                      <Scissors size={14} />
                      <span>Next: 2. Procedure Supplies</span>
                      <ArrowRight size={13} />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleSaveClinicalData();
                        setActiveTab('procedures');
                      }}
                      className="btn btn-primary"
                      style={{
                        background: '#036d92',
                        borderColor: '#036d92',
                        fontWeight: 800,
                        fontSize: 12.5,
                        height: 36,
                        padding: '0 18px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        boxShadow: '0 2px 6px rgba(3, 109, 146, 0.25)'
                      }}
                    >
                      <span>Save &amp; Next (Tab 4: Procedures)</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      handleSaveClinicalData();
                      setActiveTab('procedures');
                    }}
                    className="btn btn-primary"
                    style={{
                      background: '#036d92',
                      borderColor: '#036d92',
                      fontWeight: 800,
                      fontSize: 12.5,
                      height: 36,
                      padding: '0 18px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      boxShadow: '0 2px 6px rgba(3, 109, 146, 0.25)'
                    }}
                  >
                    <span>Save &amp; Next (Tab 4: Procedures)</span>
                    <ArrowRight size={14} />
                  </button>
                )}
              </div>
            </div>
          </div>
          {typeof document !== 'undefined' && activeRowForDropdown && rowDropdownRect && createPortal(
            <div
              ref={rowDropdownRef}
              data-testid="rx-row-drug-smart-dropdown"
              style={{
                position: 'fixed',
                top: rowDropdownRect.openUpward ? undefined : rowDropdownRect.top,
                bottom: rowDropdownRect.openUpward ? `${window.innerHeight - rowDropdownRect.top}px` : undefined,
                left: rowDropdownRect.left,
                width: rowDropdownRect.width,
                zIndex: 9999,
                background: '#FFFFFF',
                borderRadius: 8,
                boxShadow: '0 14px 30px -5px rgba(15, 23, 42, 0.24), 0 6px 12px -4px rgba(15, 23, 42, 0.12)',
                border: '1.5px solid #036d92',
                maxHeight: 280,
                overflowY: 'auto'
              }}
            >
              <div
                style={{
                  position: 'sticky',
                  top: 0,
                  zIndex: 2,
                  padding: '6px 10px',
                  background: '#F0F9FF',
                  borderBottom: '1px solid #BAE6FD',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8
                }}
              >
                <span style={{ fontSize: 10.5, fontWeight: 800, color: '#0369A1', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                  Medicines Master ({activeRowMatches.length})
                </span>
                <span style={{ fontSize: 9.5, color: '#64748B', fontWeight: 600 }}>
                  ↑↓ navigate • Enter select
                </span>
              </div>

              {activeRowMatches.length > 0 ? (
                activeRowMatches.map((drug, dIdx) => {
                  const isHighlighted = dIdx === Math.min(rowHighlightIdx, activeRowMatches.length - 1);
                  const isCurrent = activeRowForDropdown.drugId === drug.id;
                  return (
                    <div
                      key={drug.id}
                      data-testid={`rx-row-drug-option-${drug.id}`}
                      onMouseDown={e => {
                        e.preventDefault();
                        handleSelectRowDrugFromMaster(activeRowForDropdown, drug);
                      }}
                      onMouseEnter={() => setRowHighlightIdx(dIdx)}
                      style={{
                        padding: '8px 10px',
                        borderBottom: '1px solid #F1F5F9',
                        cursor: 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        background: isHighlighted ? '#E0F2FE' : isCurrent ? '#F0FDF4' : '#FFFFFF',
                        transition: 'background 0.12s'
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 12, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {drug.name}
                          {drug.brandName && drug.brandName !== drug.name && (
                            <span style={{ fontSize: 11, color: '#036d92', fontWeight: 600 }}> • {drug.brandName}</span>
                          )}
                        </div>
                        <div style={{ fontSize: 10.5, color: '#64748B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {drug.genericName || '—'} • <strong>{drug.manufacturer || 'Cipla pvt'}</strong>
                          {drug.slotNo ? ` • ${drug.slotNo}` : ''}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <span
                          className={`badge ${drug.stock === 0 ? 'badge-danger' : drug.stock <= drug.reorderLevel ? 'badge-warning' : 'badge-success'}`}
                          style={{ fontSize: 9 }}
                        >
                          {drug.stock === 0 ? 'Out' : `Stock: ${drug.stock}`}
                        </span>
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#036d92', marginTop: 1 }}>
                          ₹{drug.unitPrice ?? 0}
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div style={{ padding: '10px 12px', textAlign: 'center' }}>
                  <div style={{ color: '#64748B', fontSize: 11.5, marginBottom: 8 }}>
                    No catalog medicine matching &ldquo;{activeRowQuery.trim()}&rdquo;
                  </div>
                  <div style={{ display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap' }}>
                    {activeRowQuery.trim() && (
                      <button
                        type="button"
                        onMouseDown={e => {
                          e.preventDefault();
                          updatePrescription(activeRowForDropdown.id, {
                            drugId: undefined,
                            drugName: activeRowQuery.trim()
                          });
                          setOpenRowDrugId(null);
                        }}
                        style={{
                          padding: '4px 10px',
                          borderRadius: 5,
                          border: '1px solid #FDE68A',
                          background: '#FFFBEB',
                          color: '#92400E',
                          fontSize: 11,
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        Keep as Custom
                      </button>
                    )}
                    <button
                      type="button"
                      onMouseDown={e => {
                        e.preventDefault();
                        updatePrescription(activeRowForDropdown.id, { drugName: '' });
                        setRowHighlightIdx(0);
                        rowInputRefs.current[activeRowForDropdown.id]?.focus();
                      }}
                      style={{
                        padding: '4px 10px',
                        borderRadius: 5,
                        border: '1px solid #BAE6FD',
                        background: '#F0F9FF',
                        color: '#0369A1',
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Show All Medicines
                    </button>
                  </div>
                </div>
              )}
            </div>,
            document.body
          )}
        </div>
  );
}
