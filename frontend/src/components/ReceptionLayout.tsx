'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useEffect, useRef } from 'react';
import {
  LayoutGrid, UserPlus, Search, SquareCheckBig, Users, CalendarPlus,
  Wallet, Maximize2, Minimize2, ChevronDown,
  Activity, User, LogOut, Tv, ArrowUpRight, CheckCircle2, Shield,
  X, Bell, Menu, RefreshCw, Printer, CreditCard, Banknote, Smartphone, FileUp
} from 'lucide-react';
import { useUIStore, useQueueStore, useBillingStore, playChimeTone, resetAllStoresToDefault, type PaymentMode } from '@/store';
import { generateBill, settleAndFinalize, generateClientId, totals } from '@/store/workflow';

interface NavItem {
  label: string;
  drawerLabel: string;
  href: string;
  icon: any;
  showBadge?: boolean;
}

const PRIMARY_NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', drawerLabel: 'Dashboard Overview', href: '/reception/dashboard', icon: LayoutGrid },
  { label: 'Book Appointment', drawerLabel: 'Book Appointment', href: '/reception/book-appointment', icon: CalendarPlus },
  { label: 'Check-In', drawerLabel: 'Walk-In Check-In', href: '/reception/checkin', icon: SquareCheckBig },
  { label: 'OPD Queue', drawerLabel: 'Live OPD Queue', href: '/reception/queue', icon: Users, showBadge: true },
  { label: 'Register', drawerLabel: 'Register New Patient', href: '/reception/register', icon: UserPlus },
];

const SECONDARY_NAV_ITEMS: NavItem[] = [
  { label: 'Consent Upload', drawerLabel: 'Upload Consent Forms', href: '/reception/consent-upload', icon: FileUp },
  { label: 'Search', drawerLabel: 'Search Patient Records', href: '/reception/search', icon: Search },
  { label: 'Billing', drawerLabel: 'Billing & Cash Desk', href: '/reception/billing', icon: Wallet },
];

const ALL_NAV_ITEMS: NavItem[] = [...PRIMARY_NAV_ITEMS, ...SECONDARY_NAV_ITEMS];

export default function ReceptionLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { currentUser, notifications } = useUIStore();
  const { queue, lastEvent } = useQueueStore();
  const { bills } = useBillingStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [showMoreDropdown, setShowMoreDropdown] = useState(false);
  const [liveToast, setLiveToast] = useState<{ message: string; caseId?: string; token?: string } | null>(null);
  const [handoverModal, setHandoverModal] = useState<{
    caseId: string;
    billId?: string;
    patientName: string;
    token: string;
    doctorName: string;
    netAmount: number;
    balanceDue: number;
    itemCount: number;
    items: Array<{ name: string; total: number; quantity: number }>;
  } | null>(null);
  const [quickPayMode, setQuickPayMode] = useState<PaymentMode>('UPI');
  const [quickPayRef, setQuickPayRef] = useState('');
  const [quickPayError, setQuickPayError] = useState('');
  const [quickPayReceipt, setQuickPayReceipt] = useState<{ billId: string; invoiceNumber: string; amount: number; mode: PaymentMode } | null>(null);
  const [actionToast, setActionToast] = useState<{ id: string; type: string; message: string } | null>(null);
  const [audioUnlocked, setAudioUnlocked] = useState(false);

  const getAckHandovers = (): Set<string> => {
    if (typeof window === 'undefined') return new Set();
    try {
      const raw = sessionStorage.getItem('medflow_ack_billing_handovers');
      return new Set(raw ? JSON.parse(raw) : []);
    } catch {
      return new Set();
    }
  };

  const markHandoverAck = (cId: string) => {
    if (typeof window === 'undefined' || !cId) return;
    try {
      const set = getAckHandovers();
      set.add(cId);
      sessionStorage.setItem('medflow_ack_billing_handovers', JSON.stringify(Array.from(set)));
    } catch {}
  };

  const buildHandoverPayload = (cId: string, fallbackName?: string, fallbackToken?: string, fallbackDoctor?: string) => {
    const qEntry = queue.find(q => q.caseNumber === cId);
    const matchedBill = bills.find(b => b.encounterId === cId || (qEntry?.patientId && b.patientId === qEntry.patientId && b.balance > 0));
    const billTotals = matchedBill ? totals(matchedBill) : null;
    const netAmount = billTotals ? billTotals.net : (matchedBill?.netAmount ?? qEntry?.consultationFee ?? 500);
    const balanceDue = billTotals ? billTotals.outstanding : (matchedBill ? matchedBill.balance : netAmount);
    const items = (matchedBill?.items || []).map(it => ({
      name: it.name,
      total: Number(it.total) || 0,
      quantity: Number(it.quantity) || 1,
    }));
    return {
      caseId: cId,
      billId: matchedBill?.id,
      patientName: qEntry?.patientName || matchedBill?.patientName || fallbackName || 'Patient',
      token: qEntry?.tokenDisplay || fallbackToken || 'OPD',
      doctorName: qEntry?.doctorName || matchedBill?.doctorName || fallbackDoctor || 'Consulting Doctor',
      netAmount,
      balanceDue,
      itemCount: items.length || 1,
      items: items.length > 0 ? items : [{ name: 'Consultation Fee', total: netAmount, quantity: 1 }],
    };
  };

  // Automatically surface the Billing Handover Pop-Up if a doctor finalized a patient into BILLING_PENDING
  useEffect(() => {
    if (handoverModal) {
      // Keep open modal amounts synced live if billing/queue finishes updating from backend
      if (!quickPayReceipt) {
        const refreshed = buildHandoverPayload(
          handoverModal.caseId,
          handoverModal.patientName,
          handoverModal.token,
          handoverModal.doctorName
        );
        if (
          refreshed.balanceDue !== handoverModal.balanceDue ||
          refreshed.itemCount !== handoverModal.itemCount ||
          refreshed.billId !== handoverModal.billId
        ) {
          setHandoverModal(refreshed);
        }
      }
      return;
    }
    const acked = getAckHandovers();
    const pendingHandover = [...queue].reverse().find(
      q => q.status === 'BILLING_PENDING' && q.caseNumber && !acked.has(q.caseNumber)
    );
    if (pendingHandover) {
      playChimeTone('session_ended');
      setQuickPayReceipt(null);
      setQuickPayError('');
      setQuickPayRef('');
      setHandoverModal(buildHandoverPayload(
        pendingHandover.caseNumber,
        pendingHandover.patientName,
        pendingHandover.tokenDisplay,
        pendingHandover.doctorName
      ));
    }
  }, [queue, bills, handoverModal, quickPayReceipt]);

  const handleQuickCollectPayment = () => {
    if (!handoverModal) return;
    setQuickPayError('');
    try {
      const targetBill = generateBill(handoverModal.caseId);
      const t = totals(targetBill);
      const payAmt = t.outstanding;
      const settled = settleAndFinalize(
        targetBill.id,
        payAmt > 0 ? [{ mode: quickPayMode, amount: payAmt, reference: quickPayRef.trim() || undefined, provider: quickPayMode }] : [],
        generateClientId()
      );
      markHandoverAck(handoverModal.caseId);
      setQuickPayReceipt({
        billId: settled.id,
        invoiceNumber: settled.invoiceNumber || handoverModal.caseId,
        amount: payAmt,
        mode: quickPayMode,
      });
    } catch (err: any) {
      setQuickPayError(err instanceof Error ? err.message : 'Unable to settle payment.');
    }
  };

  const prevEventTime = useRef<number>(0);
  const lastSeenNotifId = useRef<string | null>(notifications[0]?.id ?? null);
  const userDropdownRef = useRef<HTMLDivElement>(null);
  const moreDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const latest = notifications[0];
    if (!latest || latest.id === lastSeenNotifId.current) return;
    lastSeenNotifId.current = latest.id;
    setActionToast({ id: latest.id, type: latest.type || 'info', message: latest.message });
    const timer = setTimeout(() => {
      setActionToast(prev => (prev?.id === latest.id ? null : prev));
    }, 4500);
    return () => clearTimeout(timer);
  }, [notifications]);

  const activeSecondaryItem = SECONDARY_NAV_ITEMS.find(item =>
    pathname === item.href || (item.href !== '/reception/dashboard' && pathname.startsWith(item.href))
  );
  const isSecondaryActive = !!activeSecondaryItem;

  // Close user profile dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (userDropdownRef.current && !userDropdownRef.current.contains(e.target as Node)) {
        setShowUserDropdown(false);
      }
    };
    if (showUserDropdown) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [showUserDropdown]);

  // Close more menu on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (moreDropdownRef.current && !moreDropdownRef.current.contains(e.target as Node)) {
        setShowMoreDropdown(false);
      }
    };
    if (showMoreDropdown) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [showMoreDropdown]);

  const unlockAudio = () => {
    if (typeof window !== 'undefined') {
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const dummy = new AudioCtx();
          dummy.resume().catch(() => { });
        }
      } catch { }
      setAudioUnlocked(true);
    }
  };

  useEffect(() => {
    const handleFirstInteraction = () => {
      unlockAudio();
      window.removeEventListener('click', handleFirstInteraction);
      window.removeEventListener('keydown', handleFirstInteraction);
    };
    window.addEventListener('click', handleFirstInteraction);
    window.addEventListener('keydown', handleFirstInteraction);
    return () => {
      window.removeEventListener('click', handleFirstInteraction);
      window.removeEventListener('keydown', handleFirstInteraction);
    };
  }, []);



  // SSE Event Listener for Handshake & Audio Notification
  useEffect(() => {
    if (!lastEvent || lastEvent.timestamp === prevEventTime.current) return;
    prevEventTime.current = lastEvent.timestamp;

    if (lastEvent.type === 'SESSION_ENDED') {
      // Dual-tone synthesizer audio cue (High C 1046.5Hz + A5 880Hz)
      playChimeTone('session_ended');
      if (lastEvent.caseId && lastEvent.status === 'BILLING_PENDING') {
        setQuickPayReceipt(null);
        setQuickPayError('');
        setQuickPayRef('');
        setHandoverModal(buildHandoverPayload(
          lastEvent.caseId,
          lastEvent.patientName,
          lastEvent.token,
          lastEvent.doctorName
        ));
      } else {
        setLiveToast({
          message: `🔔 ${lastEvent.patientName || 'Patient'} (${lastEvent.token || 'Token'}) completed consultation. Sent to Reception for Billing.`,
          caseId: lastEvent.caseId,
          token: lastEvent.token
        });
        const timer = setTimeout(() => setLiveToast(null), 8000);
        return () => clearTimeout(timer);
      }
    } else if (lastEvent.type === 'STATUS_CHANGED' && lastEvent.status === 'CALLING') {
      playChimeTone('calling');
      const room = lastEvent.room || 'Consultation Room';
      const patientName = lastEvent.patientName || 'the patient';
      // Reception audio announcement: 🔊 "Please send Rahul Shah to Consultation Room 2."
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const phrase = `Please send ${patientName} to ${room}.`;
        const utterance = new SpeechSynthesisUtterance(phrase);
        utterance.rate = 0.95;
        utterance.pitch = 1.0;
        window.speechSynthesis.speak(utterance);
      }
      setLiveToast({
        message: `📢 Doctor calling: Please send ${patientName} (${lastEvent.token || ''}) to ${room}.`,
        token: lastEvent.token
      });
      const timer = setTimeout(() => setLiveToast(null), 10000);
      return () => clearTimeout(timer);
    } else if (lastEvent.type === 'STATUS_CHANGED' && lastEvent.status === 'WAITING' && lastEvent.patientName) {
      setLiveToast({
        message: `ℹ️ Call cancelled for ${lastEvent.patientName}. Patient returned to waiting queue.`,
        token: lastEvent.token
      });
      const timer = setTimeout(() => setLiveToast(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [lastEvent]);

  const activeQueueCount = queue.filter(q => q.status === 'WAITING' || q.status === 'CALLING').length;

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => { });
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => { });
      setIsFullscreen(false);
    }
  };

  return (
    <div className="app-shell">
      {/* Mobile Navigation Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)', zIndex: 998
          }}
        />
      )}

      {/* Mobile Navigation Drawer */}
      <aside
        style={{
          position: 'fixed', top: 0, bottom: 0, left: 0, width: 280,
          background: '#FFFFFF', zIndex: 999,
          display: 'flex', flexDirection: 'column',
          boxShadow: '4px 0 24px rgba(0,0,0,0.15)',
          transform: mobileMenuOpen ? 'translateX(0)' : 'translateX(-100%)',
          transition: 'transform 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
        }}
      >
        {/* Drawer Header */}
        <div style={{
          height: 60, padding: '0 18px', borderBottom: '1px solid #E2E8F0',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          background: '#FFF7ED'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 32, height: 32, background: '#EA580C', borderRadius: 8,
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF'
            }}>
              <Activity size={18} />
            </div>
            <div>
              <div style={{ fontWeight: 900, fontSize: 14, color: '#0F172A' }}>MEDFLOW</div>
              <div style={{ fontSize: 9, fontWeight: 800, color: '#EA580C', letterSpacing: '0.1em' }}>RECEPTION DESK</div>
            </div>
          </div>
          <button
            onClick={() => setMobileMenuOpen(false)}
            style={{ background: 'none', border: 'none', color: '#64748B', cursor: 'pointer', padding: 4 }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Drawer Navigation Links */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '14px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
          {ALL_NAV_ITEMS.map(item => {
            const Icon = item.icon;
            const active = pathname === item.href || (item.href !== '/reception/dashboard' && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '10px 14px', borderRadius: 8, textDecoration: 'none',
                  fontSize: 13, fontWeight: active ? 700 : 500,
                  background: active ? '#FFF7ED' : 'transparent',
                  color: active ? '#EA580C' : '#334155'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Icon size={17} color={active ? '#EA580C' : '#64748B'} />
                  <span>{item.drawerLabel || item.label}</span>
                </div>
                {item.showBadge && activeQueueCount > 0 && (
                  <span style={{
                    background: '#EA580C', color: '#FFFFFF', fontSize: 10, fontWeight: 800,
                    padding: '2px 7px', borderRadius: 10
                  }}>
                    {activeQueueCount}
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        {/* Drawer Footer */}
        <div style={{ padding: '14px 16px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <div style={{
              width: 34, height: 34, borderRadius: '50%', background: '#FFEDD5',
              color: '#EA580C', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12
            }}>
              PP
            </div>
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: '#0F172A' }}>Pooja Patel</div>
              <div style={{ fontSize: 10, color: '#64748B' }}>Front Desk Officer</div>
            </div>
          </div>
          <Link
            href="/login"
            onClick={() => setMobileMenuOpen(false)}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              width: '100%', padding: '8px 12px', borderRadius: 6,
              background: '#F1F5F9', color: '#DC2626', fontSize: 12, fontWeight: 700, textDecoration: 'none'
            }}
          >
            <LogOut size={14} />
            <span>Clock Out & Sign Out</span>
          </Link>
        </div>
      </aside>

      {/* MedFlow Single-Row Top Navigation Bar */}
      <header className="medflow-header">
        {/* Mobile Hamburger Button */}
        <button
          onClick={() => setMobileMenuOpen(true)}
          className="medflow-mobile-menu-btn"
          style={{
            background: 'none', border: 'none', color: '#0F172A',
            display: 'none', alignItems: 'center', justifyContent: 'center',
            padding: 6, cursor: 'pointer', marginRight: 8
          }}
          title="Open Reception Navigation Menu"
        >
          <Menu size={22} />
        </button>

        {/* Left: Brand & Logo */}
        <Link href="/reception/dashboard" className="medflow-logo">
          <div className="medflow-logo-icon">
            <Activity size={22} strokeWidth={2.6} />
          </div>
          <div className="medflow-logo-text">
            <span className="brand">MEDFLOW</span>
            <span className="tagline">RECEPTION</span>
          </div>
        </Link>

        {/* Center: Main Navigation Menu */}
        <nav className="medflow-nav">
          {PRIMARY_NAV_ITEMS.map(item => {
            const Icon = item.icon;
            const active = pathname === item.href || (item.href !== '/reception/dashboard' && pathname.startsWith(item.href));

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`medflow-nav-item ${active ? 'active' : ''}`}
                title={item.drawerLabel || item.label}
              >
                <Icon size={15} strokeWidth={active ? 2.4 : 1.9} color={active ? '#EA580C' : '#64748B'} />
                <span>{item.label}</span>
                {item.showBadge && activeQueueCount > 0 && (
                  <span className="medflow-nav-badge">{activeQueueCount}</span>
                )}
              </Link>
            );
          })}

          {SECONDARY_NAV_ITEMS.map(item => {
            const Icon = item.icon;
            const active = pathname === item.href || (item.href !== '/reception/dashboard' && pathname.startsWith(item.href));

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`medflow-nav-item medflow-nav-secondary-item ${active ? 'active' : ''}`}
                title={item.drawerLabel || item.label}
              >
                <Icon size={15} strokeWidth={active ? 2.4 : 1.9} color={active ? '#EA580C' : '#64748B'} />
                <span>{item.label}</span>
                {item.showBadge && activeQueueCount > 0 && (
                  <span className="medflow-nav-badge">{activeQueueCount}</span>
                )}
              </Link>
            );
          })}

          {/* Responsive "More" Dropdown on Medium/Laptop Screens */}
          <div className="medflow-nav-more" ref={moreDropdownRef}>
            <button
              type="button"
              onClick={() => setShowMoreDropdown(v => !v)}
              className={`medflow-nav-more-btn ${isSecondaryActive ? 'active' : ''}`}
              title="More reception tools and workflows"
            >
              <span>{activeSecondaryItem ? activeSecondaryItem.label : 'More'}</span>
              <ChevronDown size={14} />
            </button>

            {showMoreDropdown && (
              <div
                style={{
                  position: 'absolute', top: 'calc(100% + 6px)', left: 0,
                  width: 220, background: '#FFFFFF',
                  border: '1px solid #E2E8F0', borderRadius: 10,
                  boxShadow: '0 10px 25px rgba(15, 23, 42, 0.12)',
                  zIndex: 200, padding: 6,
                  animation: 'fadeIn 0.15s ease'
                }}
                onClick={e => e.stopPropagation()}
              >
                {SECONDARY_NAV_ITEMS.map(item => {
                  const Icon = item.icon;
                  const active = pathname === item.href || (item.href !== '/reception/dashboard' && pathname.startsWith(item.href));
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setShowMoreDropdown(false)}
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        padding: '8px 10px', borderRadius: 6, fontSize: 12.5,
                        fontWeight: active ? 700 : 500,
                        color: active ? '#EA580C' : '#334155',
                        background: active ? '#FFF7ED' : 'transparent',
                        textDecoration: 'none',
                        transition: 'background 0.15s ease'
                      }}
                      className="hover:bg-slate-50"
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Icon size={15} color={active ? '#EA580C' : '#64748B'} />
                        <span>{item.drawerLabel || item.label}</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        {/* Right: Fullscreen, Divider & User Profile */}
        <div className="medflow-right">

          {/* Fullscreen button */}
          <button
            onClick={toggleFullscreen}
            className="medflow-icon-btn"
            title="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>

          {/* Vertical divider */}
          <div className="medflow-divider" />

          {/* User Profile Badge with Dropdown */}
          <div style={{ position: 'relative' }} ref={userDropdownRef}>
            <div
              className="medflow-user"
              onClick={() => setShowUserDropdown(v => !v)}
              title="Current User Profile & Station Options"
            >
              <div className="user-avatar">
                {currentUser.initials || 'RP'}
              </div>
              <div className="user-info">
                <span className="user-name">{currentUser.name || 'Riya Patel'}</span>
                <span className="user-email">Front Desk</span>
              </div>
              <ChevronDown size={13} color="#64748B" style={{ marginLeft: 2 }} />
            </div>

            {/* Dropdown Menu */}
            {showUserDropdown && (
              <div
                style={{
                  position: 'absolute', right: 0, top: 'calc(100% + 8px)',
                  width: 240, background: '#FFFFFF',
                  border: '1px solid #E2E8F0', borderRadius: 12,
                  boxShadow: '0 10px 30px rgba(15,23,42,0.12)',
                  zIndex: 200, overflow: 'hidden',
                  animation: 'fadeIn 0.15s ease'
                }}
                onClick={e => e.stopPropagation()}
              >
                <div style={{ padding: '14px 16px', borderBottom: '1px solid #F1F5F9', background: '#F8FAFC' }}>
                  <div style={{ fontWeight: 800, fontSize: 13, color: '#0F172A' }}>{currentUser.name}</div>
                  <div style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>{currentUser.role}</div>
                  <div style={{ fontSize: 10, color: '#EA580C', fontWeight: 700, marginTop: 4 }}>Surat Central Main • Counter #2</div>
                </div>

                <div style={{ padding: '6px' }}>
                  <Link
                    href="/reception/profile"
                    onClick={() => setShowUserDropdown(false)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      padding: '8px 12px', borderRadius: 6, fontSize: 12.5,
                      fontWeight: 600, color: '#334155', textDecoration: 'none'
                    }}
                    className="hover:bg-slate-50"
                  >
                    <User size={15} color="#64748B" />
                    <span>My Profile & Shift Handover</span>
                  </Link>

                  <Link
                    href="/waiting-screen"
                    target="_blank"
                    onClick={() => setShowUserDropdown(false)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      padding: '8px 12px', borderRadius: 6, fontSize: 12.5,
                      fontWeight: 600, color: '#334155', textDecoration: 'none'
                    }}
                    className="hover:bg-slate-50"
                  >
                    <Tv size={15} color="#64748B" />
                    <span style={{ flex: 1 }}>Waiting Room TV Display</span>
                    <ArrowUpRight size={12} color="#94A3B8" />
                  </Link>

                  <Link
                    href="/reception/billing/history"
                    onClick={() => setShowUserDropdown(false)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      padding: '8px 12px', borderRadius: 6, fontSize: 12.5,
                      fontWeight: 600, color: '#334155', textDecoration: 'none'
                    }}
                    className="hover:bg-slate-50"
                  >
                    <Wallet size={15} color="#64748B" />
                    <span>Billing History & Audit</span>
                  </Link>

                  <Link
                    href="/reception/consent-upload"
                    onClick={() => setShowUserDropdown(false)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      padding: '8px 12px', borderRadius: 6, fontSize: 12.5,
                      fontWeight: 600, color: '#334155', textDecoration: 'none'
                    }}
                    className="hover:bg-slate-50"
                  >
                    <FileUp size={15} color="#EA580C" />
                    <span>Upload Consent Forms</span>
                  </Link>

                  <Link
                    href="/reception/search"
                    onClick={() => setShowUserDropdown(false)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      padding: '8px 12px', borderRadius: 6, fontSize: 12.5,
                      fontWeight: 600, color: '#334155', textDecoration: 'none'
                    }}
                    className="hover:bg-slate-50"
                  >
                    <Search size={15} color="#64748B" />
                    <span>Search Patient Records</span>
                  </Link>

                  <div style={{ height: 1, background: '#F1F5F9', margin: '4px 0' }} />

                  <div
                    onClick={() => {
                      if (confirm('Are you sure you want to wipe all registered patient and clinical data to reset to a clean slate? Master doctor, drug, and test catalogs will be preserved.')) {
                        resetAllStoresToDefault();
                        window.location.href = '/reception/dashboard';
                      }
                    }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      padding: '8px 12px', borderRadius: 6, fontSize: 12.5,
                      fontWeight: 600, color: '#D97706', cursor: 'pointer'
                    }}
                    className="hover:bg-amber-50"
                  >
                    <RefreshCw size={15} />
                    <span>Reset All Data (Clean Slate)</span>
                  </div>

                  <div style={{ height: 1, background: '#F1F5F9', margin: '4px 0' }} />

                  <div
                    onClick={() => {
                      setShowUserDropdown(false);
                      router.push('/login');
                    }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      padding: '8px 12px', borderRadius: 6, fontSize: 12.5,
                      fontWeight: 600, color: '#EF4444', cursor: 'pointer'
                    }}
                    className="hover:bg-red-50"
                  >
                    <LogOut size={15} />
                    <span>Clock Out & Sign Out</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="main-content">
        <main style={{ flex: 1 }}>
          {children}
        </main>
      </div>

      {/* Proper Doctor-to-Reception Billing Handover Pop-Up Modal */}
      {handoverModal && (
        <div
          className="no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Doctor Consultation Finalized — Ready for Billing"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10500,
            background: 'rgba(15, 23, 42, 0.58)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16
          }}
        >
          <div style={{
            background: '#FFFFFF',
            borderRadius: 14,
            maxWidth: 480,
            width: '100%',
            boxShadow: '0 24px 50px rgba(15, 23, 42, 0.3)',
            border: '2px solid #EA580C',
            overflow: 'hidden'
          }}>
            <div style={{
              background: 'linear-gradient(135deg, #EA580C 0%, #C2410C 100%)',
              color: '#FFFFFF',
              padding: '16px 20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{
                  width: 36, height: 36, borderRadius: '50%', background: 'rgba(255,255,255,0.2)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                }}>
                  <Bell size={18} />
                </div>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 900 }}>
                    Consultation Finalized — Sent for Billing
                  </div>
                  <div style={{ fontSize: 11.5, opacity: 0.9 }}>
                    Doctor handover ready at Reception Cashier Desk
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  markHandoverAck(handoverModal.caseId);
                  setHandoverModal(null);
                }}
                style={{ background: 'none', border: 'none', color: '#FFFFFF', cursor: 'pointer', padding: 4 }}
                aria-label="Close handover popup"
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '18px 20px' }}>
              <div style={{
                background: '#FFF7ED',
                border: '1px solid #FED7AA',
                borderRadius: 10,
                padding: '12px 14px',
                marginBottom: 14
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontSize: 16, fontWeight: 900, color: '#0F172A' }}>
                    {handoverModal.patientName}
                  </span>
                  <span style={{
                    fontFamily: 'monospace', fontSize: 11.5, fontWeight: 800,
                    background: '#FFFFFF', color: '#C2410C', padding: '2px 8px',
                    borderRadius: 6, border: '1px solid #FDBA74'
                  }}>
                    Token {handoverModal.token}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: '#475569', display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <span>Case: <strong style={{ fontFamily: 'monospace' }}>{handoverModal.caseId}</strong></span>
                  <span>•</span>
                  <span>By: <strong>{handoverModal.doctorName}</strong></span>
                </div>
              </div>

              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: '#F8FAFC',
                border: '1px solid #E2E8F0',
                borderRadius: 10,
                padding: '12px 14px',
                marginBottom: 12
              }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                    Pending Balance Due ({handoverModal.itemCount} {handoverModal.itemCount === 1 ? 'item' : 'items'})
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 900, color: quickPayReceipt ? '#059669' : (handoverModal.balanceDue > 0 ? '#DC2626' : '#059669') }}>
                    ₹{(quickPayReceipt ? 0 : handoverModal.balanceDue).toLocaleString('en-IN')}
                  </div>
                </div>
                <span style={{
                  fontSize: 11, fontWeight: 800, padding: '4px 10px', borderRadius: 999,
                  background: quickPayReceipt || handoverModal.balanceDue <= 0 ? '#ECFDF5' : '#FEF2F2',
                  color: quickPayReceipt || handoverModal.balanceDue <= 0 ? '#047857' : '#B91C1C',
                  border: `1px solid ${quickPayReceipt || handoverModal.balanceDue <= 0 ? '#A7F3D0' : '#FECACA'}`
                }}>
                  {quickPayReceipt ? 'PAID & FINALIZED' : (handoverModal.balanceDue > 0 ? 'BILLING PENDING' : 'SETTLED / FOC')}
                </span>
              </div>

              {/* Compact Itemized Charges Preview */}
              {handoverModal.items.length > 0 && !quickPayReceipt && (
                <div style={{
                  maxHeight: 110,
                  overflowY: 'auto',
                  background: '#FFFFFF',
                  border: '1px solid #E2E8F0',
                  borderRadius: 8,
                  padding: '8px 12px',
                  marginBottom: 12,
                  fontSize: 12
                }}>
                  {handoverModal.items.map((it, idx) => (
                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', borderBottom: idx < handoverModal.items.length - 1 ? '1px dashed #F1F5F9' : 'none' }}>
                      <span style={{ color: '#334155', fontWeight: 600 }}>{it.name} {it.quantity > 1 ? `×${it.quantity}` : ''}</span>
                      <span style={{ color: '#0F172A', fontWeight: 800 }}>₹{it.total.toLocaleString('en-IN')}</span>
                    </div>
                  ))}
                </div>
              )}

              {quickPayReceipt ? (
                <div style={{
                  background: '#ECFDF5',
                  border: '1.5px solid #86EFAC',
                  borderRadius: 10,
                  padding: '12px 14px',
                  marginBottom: 14,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10
                }}>
                  <CheckCircle2 size={22} color="#059669" style={{ flexShrink: 0 }} />
                  <div style={{ flex: 1, fontSize: 12.5, color: '#065F46' }}>
                    <div style={{ fontWeight: 800 }}>Payment Collected Successfully!</div>
                    <div>
                      Invoice <strong style={{ fontFamily: 'monospace' }}>{quickPayReceipt.invoiceNumber}</strong> • ₹{quickPayReceipt.amount.toLocaleString('en-IN')} via {quickPayReceipt.mode}
                    </div>
                  </div>
                </div>
              ) : (
                handoverModal.balanceDue > 0 && (
                  <div style={{
                    background: '#F8FAFC',
                    border: '1px solid #E2E8F0',
                    borderRadius: 10,
                    padding: '10px 12px',
                    marginBottom: 14
                  }}>
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#475569', textTransform: 'uppercase', marginBottom: 8 }}>
                      Quick Collect Payment
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 8 }}>
                      {([
                        { mode: 'UPI' as PaymentMode, label: 'UPI', Icon: Smartphone },
                        { mode: 'CASH' as PaymentMode, label: 'CASH', Icon: Banknote },
                        { mode: 'CARD' as PaymentMode, label: 'CARD', Icon: CreditCard },
                      ]).map(({ mode, label, Icon }) => {
                        const active = quickPayMode === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setQuickPayMode(mode)}
                            style={{
                              padding: '7px 8px',
                              borderRadius: 8,
                              border: active ? '2px solid #059669' : '1px solid #CBD5E1',
                              background: active ? '#ECFDF5' : '#FFFFFF',
                              color: active ? '#047857' : '#334155',
                              fontWeight: 800,
                              fontSize: 12,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 5
                            }}
                          >
                            <Icon size={14} /> {label}
                          </button>
                        );
                      })}
                    </div>
                    {quickPayMode !== 'CASH' && (
                      <input
                        type="text"
                        placeholder={`Optional ${quickPayMode} Reference / Txn ID`}
                        value={quickPayRef}
                        onChange={e => setQuickPayRef(e.target.value)}
                        style={{
                          width: '100%',
                          height: 34,
                          padding: '0 10px',
                          borderRadius: 7,
                          border: '1px solid #CBD5E1',
                          fontSize: 12,
                          marginBottom: 8,
                          background: '#FFFFFF'
                        }}
                      />
                    )}
                    {quickPayError && (
                      <div style={{ color: '#B91C1C', fontSize: 11.5, fontWeight: 700, marginBottom: 6 }}>
                        {quickPayError}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={handleQuickCollectPayment}
                      className="btn btn-primary"
                      style={{
                        width: '100%',
                        background: '#059669',
                        borderColor: '#059669',
                        fontWeight: 800,
                        fontSize: 13,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6
                      }}
                    >
                      <CheckCircle2 size={15} /> Collect ₹{handoverModal.balanceDue.toLocaleString('en-IN')} ({quickPayMode}) &amp; Mark Paid
                    </button>
                  </div>
                )
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => {
                    markHandoverAck(handoverModal.caseId);
                    setHandoverModal(null);
                    setQuickPayReceipt(null);
                  }}
                  className="btn btn-outline btn-sm"
                  style={{ fontWeight: 700, fontSize: 12 }}
                >
                  {quickPayReceipt ? 'Done' : 'Keep in Billing Desk'}
                </button>
                {quickPayReceipt ? (
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = quickPayReceipt.billId;
                      setHandoverModal(null);
                      setQuickPayReceipt(null);
                      router.push(`/reception/billing/invoice/${encodeURIComponent(targetId)}`);
                    }}
                    className="btn btn-primary btn-sm"
                    style={{ background: '#0369A1', borderColor: '#0369A1', fontWeight: 800, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                  >
                    <Printer size={14} /> Print Invoice (A4)
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const targetCase = handoverModal.caseId;
                      markHandoverAck(targetCase);
                      setHandoverModal(null);
                      router.push(`/reception/billing?caseId=${encodeURIComponent(targetCase)}`);
                    }}
                    className="btn btn-primary btn-sm"
                    style={{ background: '#EA580C', borderColor: '#EA580C', fontWeight: 800, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                  >
                    <Wallet size={14} /> Open Full Bill Details →
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Action Toast for Reception Notifications */}
      {actionToast && (
        <div
          className="no-print"
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            bottom: 24,
            right: 24,
            zIndex: 10000,
            background: actionToast.type === 'danger' ? '#FEF2F2' : actionToast.type === 'warning' ? '#FFFBEB' : actionToast.type === 'success' ? '#ECFDF5' : '#EFF6FF',
            border: `2px solid ${actionToast.type === 'danger' ? '#EF4444' : actionToast.type === 'warning' ? '#F59E0B' : actionToast.type === 'success' ? '#10B981' : '#3B82F6'}`,
            borderRadius: 12,
            padding: '12px 16px',
            maxWidth: 440,
            boxShadow: '0 12px 32px rgba(15, 23, 42, 0.18)',
            display: 'flex',
            alignItems: 'center',
            gap: 10
          }}
        >
          <CheckCircle2
            size={18}
            color={actionToast.type === 'danger' ? '#DC2626' : actionToast.type === 'warning' ? '#D97706' : actionToast.type === 'success' ? '#059669' : '#2563EB'}
            style={{ flexShrink: 0 }}
          />
          <div style={{
            flex: 1,
            fontSize: 13,
            fontWeight: 700,
            color: actionToast.type === 'danger' ? '#991B1B' : actionToast.type === 'warning' ? '#92400E' : actionToast.type === 'success' ? '#065F46' : '#1E40AF'
          }}>
            {actionToast.message}
          </div>
          <button
            type="button"
            onClick={() => setActionToast(null)}
            style={{ background: 'none', border: 'none', color: '#64748B', cursor: 'pointer', padding: 2 }}
            aria-label="Dismiss notification"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Floating SSE Real-Time Handshake Toast */}
      {liveToast && (
        <div style={{
          position: 'fixed', bottom: 80, right: 24, zIndex: 9999,
          background: 'linear-gradient(135deg, #FFF7ED, #FFEDD5)',
          border: '2px solid #EA580C', borderRadius: 12,
          padding: '14px 18px', maxWidth: 420,
          boxShadow: '0 12px 36px rgba(234,88,12,0.25)',
          display: 'flex', alignItems: 'center', gap: 12,
          animation: 'slideUp 0.3s ease-out'
        }}>
          <div style={{
            width: 36, height: 36, borderRadius: '50%', background: '#EA580C',
            display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF', flexShrink: 0
          }}>
            <Bell size={18} />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 800, fontSize: 13, color: '#9A3412' }}>
              Doctor Handover Notification
            </div>
            <div style={{ fontSize: 12, color: '#C2410C', marginTop: 2 }}>
              {liveToast.message}
            </div>
          </div>
          <button
            onClick={() => {
              setLiveToast(null);
              router.push('/reception/dashboard');
            }}
            className="btn btn-primary btn-sm"
            style={{ fontSize: 11, padding: '4px 8px', flexShrink: 0 }}
          >
            Open Queue
          </button>
          <button
            onClick={() => setLiveToast(null)}
            style={{ background: 'none', border: 'none', color: '#9A3412', cursor: 'pointer' }}
          >
            <X size={15} />
          </button>
        </div>
      )}

    </div>
  );
}
