'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useEffect, useRef } from 'react';
import {
  Activity, LayoutGrid, Users, User, Clock, Wallet, Layers,
  Settings, Calendar, Maximize2, Minimize2, ChevronDown,
  LogOut, Tv, X, ArrowUpRight,
  ShieldCheck, AlertTriangle, Stethoscope, Sparkles, Menu
} from 'lucide-react';
import { useQueueStore, useUIStore } from '@/store';

interface DoctorNavItem {
  label: string;
  shortLabel?: string;
  href: string;
  icon: any;
  showBadge?: boolean;
}

const PRIMARY_NAV_ITEMS: DoctorNavItem[] = [
  { label: 'DASHBOARD', href: '/doctor/dashboard', icon: LayoutGrid },
  { label: 'PATIENTS', href: '/doctor/patients/list', icon: User },
  { label: 'OPD QUEUE', href: '/doctor/queue', icon: Users, showBadge: true },
  { label: 'PROTOCOLS', href: '/doctor/protocols', icon: Layers },
  { label: 'BILLING', href: '/doctor/billing-view', icon: Wallet },
];

const SECONDARY_NAV_ITEMS: DoctorNavItem[] = [
  { label: 'FOLLOW-UP CALL LIST', shortLabel: 'FOLLOW-UP', href: '/doctor/followup-call-list', icon: Clock },
];

const ALL_NAV_ITEMS: DoctorNavItem[] = [...PRIMARY_NAV_ITEMS, ...SECONDARY_NAV_ITEMS];

export default function DoctorLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { queue } = useQueueStore();
  const { notifications } = useUIStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [showMoreDropdown, setShowMoreDropdown] = useState(false);
  const [actionToast, setActionToast] = useState<{ id: string; type: string; message: string } | null>(null);

  const moreDropdownRef = useRef<HTMLDivElement>(null);
  const userDropdownRef = useRef<HTMLDivElement>(null);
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

  const isSecondaryActive = SECONDARY_NAV_ITEMS.some(item =>
    pathname === item.href || (item.href !== '/doctor/dashboard' && pathname.startsWith(item.href))
  );
  const activeSecondaryItem = SECONDARY_NAV_ITEMS.find(item =>
    pathname === item.href || (item.href !== '/doctor/dashboard' && pathname.startsWith(item.href))
  );

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (moreDropdownRef.current && !moreDropdownRef.current.contains(event.target as Node)) {
        setShowMoreDropdown(false);
      }
      if (userDropdownRef.current && !userDropdownRef.current.contains(event.target as Node)) {
        setShowUserDropdown(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Queue waiting count for Dr. Raj Valaki (doc-1)
  const doctorQueueCount = queue.filter(q => q.doctorId === 'doc-1' && (q.status === 'WAITING' || q.status === 'CALLING')).length;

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
          background: '#F0F9FF'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 32, height: 32, background: '#036D92', borderRadius: 8,
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF'
            }}>
              <Stethoscope size={18} />
            </div>
            <div>
              <div style={{ fontWeight: 900, fontSize: 14, color: '#0F172A' }}>MEDFLOW</div>
              <div style={{ fontSize: 9, fontWeight: 800, color: '#036D92', letterSpacing: '0.1em' }}>DOCTOR CLINICAL OS</div>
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
            const active = pathname === item.href || (item.href !== '/doctor/dashboard' && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '10px 14px', borderRadius: 8, textDecoration: 'none',
                  fontSize: 13, fontWeight: active ? 700 : 500,
                  background: active ? '#F0F9FF' : 'transparent',
                  color: active ? '#036D92' : '#334155'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Icon size={17} color={active ? '#036D92' : '#64748B'} />
                  <span>{item.label}</span>
                </div>
                {item.showBadge && doctorQueueCount > 0 && (
                  <span style={{
                    background: '#EF4444', color: '#FFFFFF', fontSize: 10, fontWeight: 800,
                    padding: '2px 7px', borderRadius: 10
                  }}>
                    {doctorQueueCount}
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
              width: 34, height: 34, borderRadius: '50%', background: '#E0F2FE',
              color: '#036D92', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12
            }}>
              RV
            </div>
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: '#0F172A' }}>Dr. Raj Valaki</div>
              <div style={{ fontSize: 10, color: '#64748B' }}>Dermatology • Room 1</div>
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
            <span>End Clinical Shift & Sign Out</span>
          </Link>
        </div>
      </aside>

      {/* MedFlow Doctor Clinical Top Navigation Bar (#036d92 Theme) */}
      <header className="doctor-header">
        {/* Mobile Hamburger Button */}
        <button
          onClick={() => setMobileMenuOpen(true)}
          className="doctor-mobile-menu-btn"
          title="Open Doctor Navigation Menu"
        >
          <Menu size={22} />
        </button>

        {/* Left: Brand & Logo */}
        <Link href="/doctor/dashboard" className="doctor-logo">
          <div className="doctor-logo-icon">
            <Stethoscope size={20} strokeWidth={2.6} />
          </div>
          <div className="doctor-logo-text">
            <span className="brand">MEDFLOW</span>
            <span className="tagline">CLINICAL OS</span>
          </div>
        </Link>

        {/* Center: Main Navigation Menu */}
        <nav className="doctor-nav">
          {PRIMARY_NAV_ITEMS.map(item => {
            const Icon = item.icon;
            const active = pathname === item.href || (item.href !== '/doctor/dashboard' && pathname.startsWith(item.href));

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`doctor-nav-item ${active ? 'active' : ''}`}
              >
                <Icon size={15} strokeWidth={active ? 2.5 : 2} />
                <span>{item.label}</span>
                {item.showBadge && doctorQueueCount > 0 && (
                  <span className="doctor-nav-badge">{doctorQueueCount}</span>
                )}
              </Link>
            );
          })}

          {SECONDARY_NAV_ITEMS.map(item => {
            const Icon = item.icon;
            const active = pathname === item.href || (item.href !== '/doctor/dashboard' && pathname.startsWith(item.href));

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`doctor-nav-item doctor-nav-secondary-item ${active ? 'active' : ''}`}
              >
                <Icon size={15} strokeWidth={active ? 2.5 : 2} />
                <span>{item.label}</span>
              </Link>
            );
          })}

          {/* Responsive "More" Dropdown on Medium/Laptop Screens */}
          <div className="doctor-nav-more" ref={moreDropdownRef}>
            <button
              type="button"
              onClick={() => setShowMoreDropdown(v => !v)}
              className={`doctor-nav-more-btn ${isSecondaryActive ? 'active' : ''}`}
              title="More doctor tools and settings"
            >
              <span>{activeSecondaryItem ? (activeSecondaryItem.shortLabel || activeSecondaryItem.label) : 'MORE'}</span>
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
                  const active = pathname === item.href || (item.href !== '/doctor/dashboard' && pathname.startsWith(item.href));
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setShowMoreDropdown(false)}
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        padding: '8px 10px', borderRadius: 6, fontSize: 12,
                        fontWeight: active ? 700 : 500,
                        color: active ? '#036D92' : '#334155',
                        background: active ? '#E0F2FE' : 'transparent',
                        textDecoration: 'none',
                        transition: 'background 0.15s ease'
                      }}
                      className="hover:bg-slate-50"
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Icon size={15} color={active ? '#036D92' : '#64748B'} />
                        <span>{item.label}</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        {/* Right: Fullscreen, User Profile */}
        <div className="doctor-header-right" style={{ display: 'flex', alignItems: 'center', gap: 12, justifyContent: 'flex-end' }}>

          {/* Fullscreen Button */}
          <button
            onClick={toggleFullscreen}
            className="medflow-icon-btn"
            title="Toggle Distraction-Free Fullscreen"
          >
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>

          {/* Vertical Divider */}
          <div style={{ width: 1, height: 24, background: '#E2E8F0' }} />

          {/* Doctor Profile Pill with Dropdown */}
          <div style={{ position: 'relative' }} ref={userDropdownRef}>
            <div
              className="doctor-user"
              onClick={() => setShowUserDropdown(v => !v)}
            >
              <div className="doctor-avatar">
                RV
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', textAlign: 'left', lineHeight: 1.1 }}>
                <span className="user-name" style={{ fontWeight: 800, fontSize: 12, color: '#0F172A' }}>Dr. Raj Valaki</span>
                <span className="user-role" style={{ fontSize: 10, color: '#64748B' }}>Dermatology • Room 1</span>
              </div>
              <ChevronDown size={13} color="#64748B" />
            </div>

            {/* Dropdown Menu */}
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
                  <div style={{ fontWeight: 800, fontSize: 13, color: '#0F172A' }}>Dr. Raj Valaki, MD</div>
                  <div style={{ fontSize: 11, color: '#036d92', fontWeight: 600, marginTop: 2 }}>Senior Dermatologist & Trichologist</div>
                  <div style={{ fontSize: 10, color: '#64748B', marginTop: 4 }}>Reg No: G-34891 • Surat Central Cabin 1</div>
                </div>

                <div style={{ padding: '6px' }}>
                  <Link
                    href="/doctor/profile"
                    onClick={() => setShowUserDropdown(false)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      padding: '8px 12px', borderRadius: 6, fontSize: 12.5,
                      fontWeight: 600, color: '#334155', textDecoration: 'none'
                    }}
                    className="hover:bg-slate-50"
                  >
                    <User size={15} color="#64748B" />
                    <span>My Profile & Leave Management</span>
                  </Link>

                  <Link
                    href="/doctor/settings/investigation"
                    onClick={() => setShowUserDropdown(false)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      padding: '8px 12px', borderRadius: 6, fontSize: 12.5,
                      fontWeight: 600, color: '#334155', textDecoration: 'none'
                    }}
                    className="hover:bg-slate-50"
                  >
                    <Settings size={15} color="#64748B" />
                    <span>Lab Master Configuration</span>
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
                    <span style={{ flex: 1 }}>Waiting Screen TV</span>
                    <ArrowUpRight size={12} color="#94A3B8" />
                  </Link>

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
                    <span>End Clinical Shift & Sign Out</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Page Area */}
      <main className="main-content">
        {children}
      </main>

      {/* Floating Toast for Clinical Notifications */}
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
