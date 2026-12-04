'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useEffect, useRef } from 'react';
import {
  Activity, LayoutGrid, Users, User, Clock, Wallet,
  Calendar, Settings, Maximize2, Minimize2, ChevronDown,
  LogOut, Tv, X, ArrowUpRight,
  ShieldCheck, AlertTriangle, Stethoscope, Sparkles,
  FileText, HeartPulse, UserCircle, Menu, ClipboardList, FlaskConical, Pill
} from 'lucide-react';
import { useQueueStore, useLabOrderStore, useConsultationStore, useUIStore } from '@/store';

const NURSING_NAV_ITEMS = [
  { label: 'DASHBOARD', href: '/nursing/dashboard', icon: LayoutGrid },
  { label: 'LAB ORDERS', href: '/nursing/lab-orders', icon: FlaskConical, showLabOrdersBadge: true },
  { label: 'PRESCRIPTIONS', href: '/nursing/prescriptions', icon: Pill, showPrescriptionsBadge: true },
  { label: 'VITALS ENTRY', href: '/nursing/vitals', icon: Activity, showBadge: true },
  { label: 'LAB REPORTS', href: '/nursing/lab-reports', icon: FileText, showPendingBadge: true },
  { label: 'STAFF PROFILE', href: '/nursing/profile', icon: UserCircle },
];

export default function NursingLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { queue } = useQueueStore();
  const { orders: labOrders } = useLabOrderStore();
  const { sessions: consultationSessions } = useConsultationStore();
  const { notifications } = useUIStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [actionToast, setActionToast] = useState<{ id: string; type: string; message: string } | null>(null);
  const lastSeenNotifId = useRef<string | null>(notifications[0]?.id ?? null);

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

  // Triage backlog count: waiting patients who need vitals
  const vitalsPendingCount = queue.filter(q => q.status === 'WAITING' && !q.vitalsRecorded).length;
  // Lab reports to upload / pending
  const pendingReportsCount = queue.filter(q => q.status === 'ON_HOLD' || (q.vitalsRecorded && !q.labReady)).length;
  // Lab Order Requests count (Tab 2: Lab Orders)
  const pendingLabOrdersCount = (labOrders || []).filter(o => o.status !== 'COMPLETED').length;
  // Prescription & Procedure Supply Requests count (Tab 3: Medicines & Procedure Supplies)
  const pendingPrescriptionsCount = Object.values(consultationSessions || {}).reduce((acc, s: any) => {
    if (!s) return acc;
    const hasMed = (s.prescriptions?.length || 0) > 0 ? 1 : 0;
    const hasSupply = (s.procedurePrescriptions?.length || 0) > 0 ? 1 : 0;
    return acc + hasMed + hasSupply;
  }, 0);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  return (
    <div className="app-shell" style={{ background: '#F8FAFC' }}>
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
          background: '#ECFDF5'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 32, height: 32, background: '#059669', borderRadius: 8,
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF'
            }}>
              <HeartPulse size={18} />
            </div>
            <div>
              <div style={{ fontWeight: 900, fontSize: 14, color: '#0F172A' }}>MEDFLOW</div>
              <div style={{ fontSize: 9, fontWeight: 800, color: '#059669', letterSpacing: '0.1em' }}>NURSING & TRIAGE OS</div>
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
          {NURSING_NAV_ITEMS.map(item => {
            const Icon = item.icon;
            const active = pathname === item.href || (item.href !== '/nursing/dashboard' && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '10px 14px', borderRadius: 8, textDecoration: 'none',
                  fontSize: 13, fontWeight: active ? 700 : 500,
                  background: active ? '#ECFDF5' : 'transparent',
                  color: active ? '#059669' : '#334155'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Icon size={17} color={active ? '#059669' : '#64748B'} />
                  <span>{item.label}</span>
                </div>
                {(item as any).showLabOrdersBadge && pendingLabOrdersCount > 0 && (
                  <span style={{
                    background: '#4F46E5', color: '#FFFFFF', fontSize: 10, fontWeight: 800,
                    padding: '2px 7px', borderRadius: 10
                  }}>
                    {pendingLabOrdersCount}
                  </span>
                )}
                {(item as any).showPrescriptionsBadge && pendingPrescriptionsCount > 0 && (
                  <span style={{
                    background: '#EA580C', color: '#FFFFFF', fontSize: 10, fontWeight: 800,
                    padding: '2px 7px', borderRadius: 10
                  }}>
                    {pendingPrescriptionsCount}
                  </span>
                )}
                {item.showBadge && vitalsPendingCount > 0 && (
                  <span style={{
                    background: '#059669', color: '#FFFFFF', fontSize: 10, fontWeight: 800,
                    padding: '2px 7px', borderRadius: 10
                  }}>
                    {vitalsPendingCount}
                  </span>
                )}
                {item.showPendingBadge && pendingReportsCount > 0 && (
                  <span style={{
                    background: '#059669', color: '#FFFFFF', fontSize: 10, fontWeight: 800,
                    padding: '2px 7px', borderRadius: 10
                  }}>
                    {pendingReportsCount}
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
              width: 34, height: 34, borderRadius: '50%', background: '#D1FAE5',
              color: '#059669', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12
            }}>
              BD
            </div>
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: '#0F172A' }}>Bhavna Desai</div>
              <div style={{ fontSize: 10, color: '#64748B' }}>Triage Bay 1 • Lead Nurse</div>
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
            <span>Clock Out & End Nursing Shift</span>
          </Link>
        </div>
      </aside>

      {/* MedFlow Nursing Triage Top Navigation Bar (#059669 Emerald Theme) */}
      <header className="nursing-header">
        {/* Mobile Hamburger Button */}
        <button
          onClick={() => setMobileMenuOpen(true)}
          className="nursing-mobile-menu-btn"
          style={{
            background: 'none', border: 'none', color: '#0F172A',
            display: 'none', alignItems: 'center', justifyContent: 'center',
            padding: 6, cursor: 'pointer', marginRight: 8
          }}
          title="Open Nursing Navigation Menu"
        >
          <Menu size={22} />
        </button>

        {/* Left: Brand & Logo */}
        <Link href="/nursing/dashboard" className="nursing-logo">
          <div className="nursing-logo-icon">
            <HeartPulse size={20} strokeWidth={2.6} />
          </div>
          <div className="nursing-logo-text">
            <span className="brand">MEDFLOW</span>
            <span className="tagline">NURSING & TRIAGE OS</span>
          </div>
        </Link>

        {/* Center: Main Navigation Menu */}
        <nav className="nursing-nav">
          {NURSING_NAV_ITEMS.map(item => {
            const Icon = item.icon;
            const active = pathname === item.href || (item.href !== '/nursing/dashboard' && pathname.startsWith(item.href));

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`nursing-nav-item ${active ? 'active' : ''}`}
              >
                <Icon size={15} strokeWidth={active ? 2.5 : 2} />
                <span>{item.label}</span>
                {(item as any).showLabOrdersBadge && pendingLabOrdersCount > 0 && (
                  <span className="nursing-nav-badge" style={{ background: '#4F46E5' }}>{pendingLabOrdersCount}</span>
                )}
                {(item as any).showPrescriptionsBadge && pendingPrescriptionsCount > 0 && (
                  <span className="nursing-nav-badge" style={{ background: '#EA580C' }}>{pendingPrescriptionsCount}</span>
                )}
                {item.showBadge && vitalsPendingCount > 0 && (
                  <span className="nursing-nav-badge">{vitalsPendingCount}</span>
                )}
                {item.showPendingBadge && pendingReportsCount > 0 && (
                  <span className="nursing-nav-badge" style={{ background: '#059669' }}>{pendingReportsCount}</span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Right: Fullscreen, Divider & User Profile */}
        <div className="nursing-header-right" style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'flex-end' }}>

          {/* Fullscreen Button */}
          <button
            onClick={toggleFullscreen}
            className="medflow-icon-btn"
            title="Toggle Distraction-Free Fullscreen"
          >
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>

          {/* Vertical Divider */}
          <div className="medflow-divider" />

          {/* Nursing User Profile Pill */}
          <div style={{ position: 'relative' }}>
            <div
              className="medflow-user"
              onClick={() => setShowUserDropdown(v => !v)}
            >
              <div className="nursing-avatar">
                BD
              </div>
              <div className="user-info">
                <span className="user-name">Bhavna Desai</span>
                <span className="user-email" style={{ color: '#059669', fontWeight: 600 }}>Staff Nurse • Triage</span>
              </div>
              <ChevronDown size={14} color="#64748B" style={{ marginLeft: 2 }} />
            </div>

            {/* User Dropdown */}
            {showUserDropdown && (
              <div
                style={{
                  position: 'absolute', right: 0, top: 'calc(100% + 8px)',
                  width: 250, background: '#FFFFFF',
                  border: '1px solid #E2E8F0', borderRadius: 12,
                  boxShadow: '0 10px 30px rgba(15,23,42,0.14)',
                  zIndex: 200, overflow: 'hidden',
                  animation: 'fadeIn 0.15s ease'
                }}
                onClick={e => e.stopPropagation()}
              >
                <div style={{ padding: '14px 16px', borderBottom: '1px solid #F1F5F9', background: '#F8FAFC' }}>
                  <div style={{ fontWeight: 800, fontSize: 13, color: '#0F172A' }}>Bhavna Desai, B.Sc Nursing</div>
                  <div style={{ fontSize: 11, color: '#059669', fontWeight: 600, marginTop: 2 }}>Outpatient Triage Officer</div>
                  <div style={{ fontSize: 10, color: '#64748B', marginTop: 4 }}>Emp ID: NUR-204 • Surat Central OPD</div>
                </div>

                <div style={{ padding: '6px' }}>
                  <Link
                    href="/nursing/profile"
                    onClick={() => setShowUserDropdown(false)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      padding: '8px 12px', borderRadius: 6, fontSize: 12.5,
                      fontWeight: 600, color: '#334155', textDecoration: 'none'
                    }}
                    className="hover:bg-slate-50"
                  >
                    <UserCircle size={15} color="#059669" />
                    <span>My Profile & Credentials</span>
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
                </div>

                <div style={{ padding: '6px', borderTop: '1px solid #F1F5F9' }}>
                  <Link
                    href="/login"
                    onClick={() => setShowUserDropdown(false)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      padding: '8px 12px', borderRadius: 6, fontSize: 12,
                      fontWeight: 600, color: '#DC2626', textDecoration: 'none'
                    }}
                    className="hover:bg-red-50"
                  >
                    <LogOut size={14} color="#DC2626" />
                    <span>Clock Out & End Nursing Shift</span>
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="main-content" style={{ background: '#F8FAFC' }}>
        <main style={{ flex: 1 }}>
          {children}
        </main>
      </div>

      {/* Floating Toast for Nursing Notifications */}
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
            maxWidth: 420,
            boxShadow: '0 12px 32px rgba(15, 23, 42, 0.18)',
            display: 'flex',
            alignItems: 'center',
            gap: 10
          }}
        >
          <ShieldCheck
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
    </div>
  );
}
