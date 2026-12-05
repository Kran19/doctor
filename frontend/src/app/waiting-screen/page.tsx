'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Activity, Users
} from 'lucide-react';
import { useQueueStore, CURRENT_TAB_ID } from '@/store';
import { queueApi } from '@/services/apiClient';

interface WaitingScreenImage {
  id: string;
  url: string;
  fileName: string;
  uploadedAt: string;
}

const DEFAULT_BANNER_IMAGE = '/waiting-banner.jpg';
const DEFAULT_ANNOUNCEMENT =
  'Please keep your Token Slip and previous prescriptions ready when your token is called.  •  OPD Timings: Morning 09:00 AM – 01:00 PM | Evening 04:00 PM – 08:00 PM.';
const WAITING_SYNC_STORAGE_KEY = 'medflow_waiting_screen_updated_at';

export default function WaitingRoomScreen() {
  const { queue, doctors } = useQueueStore();
  const [liveBackendQueue, setLiveBackendQueue] = useState<any[] | null>(null);
  const [time, setTime] = useState('');
  const [dateLabel, setDateLabel] = useState('');

  // Admin-managed banner slideshow + announcement
  const [bannerImages, setBannerImages] = useState<string[]>([DEFAULT_BANNER_IMAGE]);
  const [slideIntervalSeconds, setSlideIntervalSeconds] = useState<number>(6);
  const [announcement, setAnnouncement] = useState<string>(DEFAULT_ANNOUNCEMENT);
  const [slideIndex, setSlideIndex] = useState(0);

  // Ref for automatic vertical scrolling of waiting patients + auto-chime tracking
  const waitingListRef = useRef<HTMLDivElement | null>(null);
  const lastAnnouncedKeyRef = useRef<string>('');
  const [queueOrder, setQueueOrder] = useState<string[]>([]);
  const [, setSyncTick] = useState(0);

  // Fetch Admin-uploaded images & settings from /api/waiting-screen-media
  const fetchWaitingMedia = useCallback(async () => {
    try {
      const res = await fetch(`/api/waiting-screen-media?t=${Date.now()}`, { cache: 'no-store' });
      const json = await res.json();
      if (json?.success && json.data) {
        const urls: string[] = Array.isArray(json.data.images)
          ? json.data.images.map((img: WaitingScreenImage) => img.url).filter(Boolean)
          : [];
        setBannerImages(urls.length > 0 ? urls : [DEFAULT_BANNER_IMAGE]);
        if (typeof json.data.slideIntervalSeconds === 'number' && json.data.slideIntervalSeconds >= 3) {
          setSlideIntervalSeconds(json.data.slideIntervalSeconds);
        }
        if (typeof json.data.announcement === 'string' && json.data.announcement.trim()) {
          setAnnouncement(json.data.announcement.trim());
        }
      }
    } catch {}
  }, []);

  // Poll live queue & doctor drag-and-drop order from backend API so TV updates automatically
  const fetchLiveQueue = useCallback(async () => {
    try {
      const [res, ordRes]: any[] = await Promise.all([
        queueApi.getAll().catch(() => null),
        fetch(`/api/queue-order?t=${Date.now()}`, { cache: 'no-store' }).then(r => r.json()).catch(() => null),
      ]);
      const rows = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : null;
      if (rows && rows.length > 0) {
        setLiveBackendQueue(rows);
      }
      if (ordRes?.success && Array.isArray(ordRes.order)) {
        setQueueOrder(ordRes.order);
      }
    } catch {}
  }, []);

  // Initial load + automatic 5-second background polling for both Admin images & live queue
  useEffect(() => {
    fetchWaitingMedia();
    fetchLiveQueue();
    const poll = setInterval(() => {
      fetchWaitingMedia();
      fetchLiveQueue();
      try {
        useQueueStore.persist?.rehydrate?.();
      } catch {}
      setSyncTick(Date.now());
    }, 5000);
    return () => clearInterval(poll);
  }, [fetchWaitingMedia, fetchLiveQueue]);

  // Real-time cross-tab sync when Admin uploads an image or Reception/Doctor updates queue
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('doctor_medflow_sync');
        bc.onmessage = (event) => {
          if (event.data?.tabId === CURRENT_TAB_ID) return;
          if (event.data?.key === 'waiting-screen-media') {
            fetchWaitingMedia();
          }
          if (event.data?.key === 'doctor-queue') {
            try {
              useQueueStore.persist?.rehydrate?.();
            } catch {}
            fetchLiveQueue();
            setSyncTick(Date.now());
          }
        };
      }
    } catch {}

    const handleStorage = (e: StorageEvent) => {
      if (e.key === WAITING_SYNC_STORAGE_KEY) {
        fetchWaitingMedia();
      }
      if (e.key === 'doctor-queue') {
        try {
          useQueueStore.persist?.rehydrate?.();
        } catch {}
        fetchLiveQueue();
        setSyncTick(Date.now());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      try { bc?.close(); } catch {}
      window.removeEventListener('storage', handleStorage);
    };
  }, [fetchWaitingMedia, fetchLiveQueue]);

  // Automatic image slideshow timer (runs continuously when multiple Admin images exist)
  useEffect(() => {
    if (bannerImages.length <= 1) {
      setSlideIndex(0);
      return;
    }
    const id = setInterval(() => {
      setSlideIndex(prev => (prev + 1) % bannerImages.length);
    }, slideIntervalSeconds * 1000);
    return () => clearInterval(id);
  }, [bannerImages.length, slideIntervalSeconds]);

  // Live Clock & Date
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setTime(now.toLocaleTimeString('en-IN', {
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true
      }));
      setDateLabel(now.toLocaleDateString('en-IN', {
        weekday: 'short', day: '2-digit', month: 'short', year: 'numeric'
      }));
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, []);

  // Merge local Zustand queue with backend queue and apply saved Doctor queue order
  const effectiveQueue = (() => {
    const rawList: any[] = (queue && queue.length > 0)
      ? queue
      : (liveBackendQueue && liveBackendQueue.length > 0)
        ? liveBackendQueue.map((row: any, idx: number) => ({
            id: row.id || `bq-${idx}`,
            tokenDisplay: row.tokenDisplay || row.token_number || row.tokenNumber || `T-${idx + 1}`,
            patientName: row.patientName || row.patient_name || `${row.patient?.firstName || ''} ${row.patient?.lastName || ''}`.trim() || 'Patient',
            caseNumber: row.caseNumber || row.case_id || row.caseId || '—',
            doctorId: row.doctorId || row.doctor_id || '',
            doctorName: row.doctorName || row.doctor_name || row.doctor?.name || 'Doctor',
            status: row.status || 'WAITING',
            priority: row.priority || 'NORMAL',
            visitType: row.visitType || row.visit_type || 'OPD',
            vitalsRecorded: Boolean(row.vitalsRecorded || row.vitals_recorded),
            callCount: row.callCount || 0,
          }))
        : [];

    if (queueOrder.length === 0) return rawList;
    const rank = new Map<string, number>();
    queueOrder.forEach((k, i) => { if (!rank.has(k)) rank.set(k, i); });
    return [...rawList].sort((a, b) => {
      const ka = a.caseNumber || a.id;
      const kb = b.caseNumber || b.id;
      const ra = rank.has(ka) ? rank.get(ka)! : (rank.has(a.id) ? rank.get(a.id)! : Number.MAX_SAFE_INTEGER);
      const rb = rank.has(kb) ? rank.get(kb)! : (rank.has(b.id) ? rank.get(b.id)! : Number.MAX_SAFE_INTEGER);
      return ra - rb;
    });
  })();

  const callingEntry = effectiveQueue.find((q: any) => q.status === 'CALLING');
  const activeWaitingList = effectiveQueue.filter((q: any) =>
    q.status === 'CALLING' || q.status === 'IN_SESSION' || q.status === 'WAITING'
  );

  const formatRoom = useCallback(
    (doctorId?: string) => doctors.find(d => d.id === doctorId)?.room || 'Room 1',
    [doctors]
  );

  const playChime = useCallback((targetEntry?: any) => {
    const activeCall = targetEntry || callingEntry;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        osc1.type = 'sine';
        osc2.type = 'sine';
        osc1.frequency.setValueAtTime(587.33, ctx.currentTime);
        osc2.frequency.setValueAtTime(880.0, ctx.currentTime + 0.3);

        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);

        osc1.start(ctx.currentTime);
        osc1.stop(ctx.currentTime + 0.3);
        osc2.start(ctx.currentTime + 0.3);
        osc2.stop(ctx.currentTime + 1.2);
      }
    } catch {}

    setTimeout(() => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const roomName = activeCall ? formatRoom(activeCall.doctorId) : 'Room 1';
        const phrase = activeCall
          ? `Token number ${activeCall.tokenDisplay}, ${activeCall.patientName}, please proceed to ${roomName}.`
          : `Attention please, MedFlow OPD consultation is now calling.`;
        const utter = new SpeechSynthesisUtterance(phrase);
        utter.lang = 'en-IN';
        utter.rate = 0.9;
        window.speechSynthesis.speak(utter);
      }
    }, 1200);
  }, [callingEntry, formatRoom]);

  // Automatic chime & voice callout whenever a NEW patient is called
  useEffect(() => {
    if (!callingEntry) return;
    const key = `${callingEntry.id}:${callingEntry.callCount || 0}`;
    if (lastAnnouncedKeyRef.current && lastAnnouncedKeyRef.current !== key) {
      playChime(callingEntry);
    }
    lastAnnouncedKeyRef.current = key;
  }, [callingEntry, playChime]);

  // Automatic smooth vertical auto-scroll for Patient Waiting List
  useEffect(() => {
    const autoScrollContainer = (el: HTMLDivElement | null) => {
      if (!el) return;
      const maxScroll = el.scrollHeight - el.clientHeight;
      if (maxScroll <= 4) return;
      if (el.scrollTop >= maxScroll - 4) {
        el.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        el.scrollBy({ top: Math.min(72, maxScroll - el.scrollTop), behavior: 'smooth' });
      }
    };

    const timer = setInterval(() => {
      autoScrollContainer(waitingListRef.current);
    }, 3500);

    return () => clearInterval(timer);
  }, [activeWaitingList.length]);

  const activeImage = bannerImages[slideIndex % bannerImages.length] || DEFAULT_BANNER_IMAGE;

  return (
    <div
      className="waiting-tv-shell"
      style={{
        height: '100vh',
        width: '100vw',
        background: '#0B0F19',
        color: '#F8FAFC',
        fontFamily: "'Outfit', 'Inter', system-ui, sans-serif",
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        userSelect: 'none'
      }}
    >
      {/* ============================================================
          TOP 70% — ADMIN-MANAGED AUTOMATIC CLINIC IMAGE SLIDESHOW
         ============================================================ */}
      <section
        className="waiting-tv-top-image"
        style={{
          flex: '0 0 70%',
          height: '70vh',
          minHeight: '70vh',
          maxHeight: '70vh',
          position: 'relative',
          overflow: 'hidden',
          background: '#0F172A',
          borderBottom: '3px solid #1E293B'
        }}
      >
        <img
          key={activeImage}
          src={activeImage}
          alt="MedFlow Clinic Display"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'center',
            display: 'block',
            animation: 'tvFadeIn 0.7s ease'
          }}
        />

        {/* Subtle Top & Bottom Gradient Scrim */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(180deg, rgba(11,15,25,0.65) 0%, rgba(11,15,25,0.06) 24%, rgba(11,15,25,0.04) 78%, rgba(11,15,25,0.5) 100%)',
            pointerEvents: 'none'
          }}
        />

        {/* Floating Top Overlay Bar */}
        <header
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            padding: '14px 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            zIndex: 10
          }}
        >
          {/* Brand Pill */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              background: 'rgba(15, 23, 42, 0.72)',
              backdropFilter: 'blur(10px)',
              border: '1px solid rgba(255,255,255,0.14)',
              padding: '8px 16px',
              borderRadius: 12
            }}
          >
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 9,
                background: 'linear-gradient(135deg, #0D9488, #0284C7)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 0 16px rgba(13,148,136,0.45)'
              }}
            >
              <Activity size={20} color="#FFFFFF" />
            </div>
            <div>
              <div style={{ fontSize: 17, fontWeight: 900, letterSpacing: '0.05em', lineHeight: 1.1, color: '#FFFFFF' }}>
                MEDFLOW OPD
              </div>
              <div style={{ fontSize: 10.5, color: '#CBD5E1', letterSpacing: '0.1em', textTransform: 'uppercase', marginTop: 2 }}>
                Surat Central Outpatient Department
              </div>
            </div>
          </div>

          {/* Top-Right Corner: Live Time & Date Only */}
          <div
            style={{
              background: 'rgba(15, 23, 42, 0.82)',
              backdropFilter: 'blur(8px)',
              padding: '8px 18px',
              borderRadius: 12,
              border: '1px solid rgba(56, 189, 248, 0.35)',
              textAlign: 'right'
            }}
          >
            <div style={{ fontSize: 20, fontWeight: 900, color: '#38BDF8', fontFamily: 'monospace', lineHeight: 1.1 }}>
              {time}
            </div>
            {dateLabel && (
              <div style={{ fontSize: 11.5, color: '#CBD5E1', fontWeight: 600, marginTop: 2 }}>{dateLabel}</div>
            )}
          </div>
        </header>

        {/* Slideshow Progress Dots (when multiple Admin images are uploaded) */}
        {bannerImages.length > 1 && (
          <div
            style={{
              position: 'absolute',
              bottom: 12,
              left: '50%',
              transform: 'translateX(-50%)',
              display: 'flex',
              gap: 6,
              zIndex: 10,
              background: 'rgba(15,23,42,0.45)',
              padding: '5px 10px',
              borderRadius: 999
            }}
          >
            {bannerImages.map((_, idx) => (
              <span
                key={idx}
                style={{
                  width: idx === slideIndex ? 22 : 8,
                  height: 8,
                  borderRadius: 999,
                  background: idx === slideIndex ? '#38BDF8' : 'rgba(255,255,255,0.45)',
                  transition: 'all 0.25s'
                }}
              />
            ))}
          </div>
        )}
      </section>

      {/* ============================================================
          BOTTOM 30% — AUTOMATIC LIVE PATIENT WAITING BOARD
         ============================================================ */}
      <section
        className="waiting-tv-bottom-panel"
        style={{
          flex: '0 0 30%',
          height: '30vh',
          minHeight: '30vh',
          maxHeight: '30vh',
          display: 'flex',
          flexDirection: 'column',
          background: '#0B0F19',
          overflow: 'hidden'
        }}
      >
        {/* Single Full-Width Section: Patient Waiting List Only */}
        <div
          className="waiting-tv-grid"
          style={{
            flex: 1,
            minHeight: 0,
            padding: '8px 14px 6px',
            display: 'grid',
            gridTemplateColumns: '1fr',
            gap: 10,
            overflow: 'hidden'
          }}
        >
          <div
            data-testid="waiting-patients-only-panel"
            style={{
              background: '#111827',
              borderRadius: 12,
              border: '1px solid #1E293B',
              padding: '10px 14px',
              display: 'flex',
              flexDirection: 'column',
              minHeight: 0,
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingBottom: 7,
                marginBottom: 8,
                borderBottom: '1px solid #1F2937',
                flexShrink: 0
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 900, color: '#F8FAFC', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                <Users size={15} color="#38BDF8" /> Patient Waiting List ({activeWaitingList.length})
              </div>
              <span style={{ fontSize: 11, fontWeight: 800, color: '#38BDF8', background: '#1E293B', padding: '2px 10px', borderRadius: 999 }}>
                Auto Live
              </span>
            </div>

            <div
              ref={waitingListRef}
              className="tv-hide-scrollbar"
              style={{
                flex: 1,
                overflowY: 'auto',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
                alignContent: 'start',
                gap: 8
              }}
            >
              {activeWaitingList.length === 0 ? (
                <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '24px 10px', color: '#64748B', fontSize: 14, fontWeight: 600 }}>
                  No patients currently waiting in lounge.
                </div>
              ) : (
                activeWaitingList.map((item: any, index: number) => {
                  const isCalling = item.status === 'CALLING';
                  const isInRoom = item.status === 'IN_SESSION';
                  return (
                    <div
                      key={item.id}
                      style={{
                        background: isCalling ? '#1E1B4B' : isInRoom ? '#064E3B' : index === 0 ? '#1E293B' : '#0F172A',
                        border: isCalling
                          ? '1.5px solid #818CF8'
                          : isInRoom
                            ? '1.5px solid #10B981'
                            : item.priority === 'EMERGENCY'
                              ? '1.5px solid #EF4444'
                              : index === 0
                                ? '1px solid #38BDF8'
                                : '1px solid #1F2937',
                        borderRadius: 10,
                        padding: '10px 14px',
                        display: 'grid',
                        gridTemplateColumns: '72px 1.25fr 1fr auto',
                        alignItems: 'center',
                        gap: 10
                      }}
                    >
                      <div
                        style={{
                          fontFamily: 'monospace',
                          fontWeight: 900,
                          fontSize: 18,
                          color: isCalling ? '#A5B4FC' : isInRoom ? '#34D399' : '#38BDF8'
                        }}
                      >
                        {item.tokenDisplay}
                      </div>

                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 800, fontSize: 14, color: '#F8FAFC', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {item.patientName}
                        </div>
                        <div style={{ fontSize: 11, color: '#94A3B8', fontFamily: 'monospace', marginTop: 1 }}>
                          {item.caseNumber}
                        </div>
                      </div>

                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 700, color: '#E2E8F0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {item.doctorName}
                        </div>
                        <div style={{ fontSize: 10.5, color: '#94A3B8', marginTop: 1 }}>
                          {formatRoom(item.doctorId)}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, justifyContent: 'flex-end' }}>
                        {isCalling ? (
                          <span style={{ padding: '3px 9px', borderRadius: 6, background: '#4F46E5', color: '#FFFFFF', fontSize: 10.5, fontWeight: 900, whiteSpace: 'nowrap' }}>
                            NOW CALLING
                          </span>
                        ) : isInRoom ? (
                          <span style={{ padding: '3px 9px', borderRadius: 6, background: '#10B981', color: '#FFFFFF', fontSize: 10.5, fontWeight: 900, whiteSpace: 'nowrap' }}>
                            IN ROOM
                          </span>
                        ) : (
                          <span style={{ padding: '3px 9px', borderRadius: 6, background: '#1E293B', color: '#38BDF8', fontSize: 10.5, fontWeight: 800, whiteSpace: 'nowrap' }}>
                            WAITING
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Auto-Scrolling Announcement Marquee at Bottom Edge */}
        <footer
          style={{
            height: 28,
            flexShrink: 0,
            background: '#0F172A',
            borderTop: '1px solid #1E293B',
            display: 'flex',
            alignItems: 'center',
            overflow: 'hidden',
            padding: '0 14px'
          }}
        >
          <span
            style={{
              padding: '1px 7px',
              background: '#EF4444',
              color: '#FFFFFF',
              borderRadius: 4,
              fontSize: 9.5,
              fontWeight: 900,
              marginRight: 12,
              whiteSpace: 'nowrap',
              zIndex: 2
            }}
          >
            ANNOUNCEMENT
          </span>
          <div style={{ flex: 1, overflow: 'hidden', position: 'relative' }}>
            <div className="tv-marquee-track" style={{ color: '#CBD5E1', fontSize: 11.5, fontWeight: 500, whiteSpace: 'nowrap', display: 'inline-block' }}>
              <span>{announcement}</span>
              <span style={{ margin: '0 48px', color: '#475569' }}>•</span>
              <span>{announcement}</span>
            </div>
          </div>
        </footer>
      </section>

      <style jsx>{`
        .tv-hide-scrollbar {
          scrollbar-width: none;
        }
        .tv-hide-scrollbar::-webkit-scrollbar {
          display: none;
        }
        @keyframes tvFadeIn {
          from { opacity: 0.35; }
          to { opacity: 1; }
        }
        .tv-marquee-track {
          padding-left: 100%;
          animation: tvMarquee 28s linear infinite;
        }
        @keyframes tvMarquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-100%); }
        }
        @media (max-width: 1024px) {
          .waiting-tv-shell {
            height: auto !important;
            min-height: 100vh !important;
            overflow-y: auto !important;
          }
          .waiting-tv-top-image {
            flex: none !important;
            height: 65vh !important;
            min-height: 360px !important;
            max-height: none !important;
          }
          .waiting-tv-bottom-panel {
            flex: none !important;
            height: auto !important;
            min-height: 35vh !important;
            max-height: none !important;
          }
          .waiting-tv-grid {
            grid-template-columns: 1fr !important;
            overflow: visible !important;
          }
        }
      `}</style>
    </div>
  );
}
