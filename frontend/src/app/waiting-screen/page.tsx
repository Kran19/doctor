'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import {
  Activity, Volume2, ArrowRight, Maximize2, Minimize2,
  BellRing, ArrowLeft, Users, Stethoscope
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
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [chimeActive, setChimeActive] = useState(false);

  // Admin-managed banner slideshow + announcement
  const [bannerImages, setBannerImages] = useState<string[]>([DEFAULT_BANNER_IMAGE]);
  const [slideIntervalSeconds, setSlideIntervalSeconds] = useState<number>(6);
  const [announcement, setAnnouncement] = useState<string>(DEFAULT_ANNOUNCEMENT);
  const [slideIndex, setSlideIndex] = useState(0);

  // Refs for automatic vertical scrolling of waiting patients & rooms + auto-chime tracking
  const waitingListRef = useRef<HTMLDivElement | null>(null);
  const roomsListRef = useRef<HTMLDivElement | null>(null);
  const lastAnnouncedKeyRef = useRef<string>('');
  const [, setSyncTick] = useState(0);

  // Fetch Admin-uploaded images & settings from /api/waiting-screen-media
  const fetchWaitingMedia = useCallback(async () => {
    try {
      const res = await fetch('/api/waiting-screen-media', { cache: 'no-store' });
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

  // Poll live queue from backend API so TV updates automatically even on a separate screen
  const fetchLiveQueue = useCallback(async () => {
    try {
      const res: any = await queueApi.getAll();
      const rows = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : null;
      if (rows && rows.length > 0) {
        setLiveBackendQueue(rows);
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

  // Merge local Zustand queue with backend queue (prefer live Zustand when present, supplement with backend)
  const effectiveQueue = (() => {
    if (queue && queue.length > 0) return queue;
    if (liveBackendQueue && liveBackendQueue.length > 0) {
      return liveBackendQueue.map((row: any, idx: number) => ({
        id: row.id || `bq-${idx}`,
        tokenDisplay: row.tokenDisplay || row.tokenNumber || `T-${idx + 1}`,
        patientName: row.patientName || `${row.patient?.firstName || ''} ${row.patient?.lastName || ''}`.trim() || 'Patient',
        caseNumber: row.caseNumber || row.caseId || '—',
        doctorId: row.doctorId || '',
        doctorName: row.doctorName || row.doctor?.name || 'Doctor',
        status: row.status || 'WAITING',
        priority: row.priority || 'NORMAL',
        visitType: row.visitType || 'OPD',
        vitalsRecorded: Boolean(row.vitalsRecorded),
        callCount: row.callCount || 0,
      }));
    }
    return [];
  })();

  const callingEntry = effectiveQueue.find((q: any) => q.status === 'CALLING');
  const inSessionEntries = effectiveQueue.filter((q: any) => q.status === 'IN_SESSION');
  const waitingEntries = effectiveQueue.filter((q: any) => q.status === 'WAITING');

  const formatRoom = useCallback(
    (doctorId?: string) => doctors.find(d => d.id === doctorId)?.room || 'Room 1',
    [doctors]
  );

  const playChime = useCallback((targetEntry?: any) => {
    const activeCall = targetEntry || callingEntry;
    setChimeActive(true);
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
      setChimeActive(false);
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

  // Automatic smooth vertical auto-scroll for Waiting Patients & Consulting Rooms lists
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
      autoScrollContainer(roomsListRef.current);
    }, 3500);

    return () => clearInterval(timer);
  }, [waitingEntries.length, doctors.length]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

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
          TOP 75% — ADMIN-MANAGED AUTOMATIC CLINIC IMAGE SLIDESHOW
         ============================================================ */}
      <section
        className="waiting-tv-top-image"
        style={{
          flex: '0 0 75%',
          height: '75vh',
          minHeight: '75vh',
          maxHeight: '75vh',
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

          {/* Right Controls: Chime, Fullscreen, Live Clock, Reception */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => playChime()}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '7px 12px',
                borderRadius: 8,
                background: 'rgba(15, 23, 42, 0.72)',
                backdropFilter: 'blur(8px)',
                border: '1px solid rgba(255,255,255,0.18)',
                color: chimeActive ? '#38BDF8' : '#F8FAFC',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: 12
              }}
            >
              <Volume2 size={14} /> Chime
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              style={{
                padding: '7px 9px',
                borderRadius: 8,
                background: 'rgba(15, 23, 42, 0.72)',
                backdropFilter: 'blur(8px)',
                border: '1px solid rgba(255,255,255,0.18)',
                color: '#F8FAFC',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center'
              }}
              title="Toggle Fullscreen"
            >
              {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>

            <div
              style={{
                background: 'rgba(15, 23, 42, 0.82)',
                backdropFilter: 'blur(8px)',
                padding: '6px 14px',
                borderRadius: 9,
                border: '1px solid rgba(56, 189, 248, 0.35)',
                textAlign: 'right'
              }}
            >
              <div style={{ fontSize: 16, fontWeight: 900, color: '#38BDF8', fontFamily: 'monospace', lineHeight: 1.1 }}>
                {time}
              </div>
              {dateLabel && (
                <div style={{ fontSize: 10, color: '#CBD5E1', fontWeight: 600 }}>{dateLabel}</div>
              )}
            </div>

            <Link href="/reception/dashboard" style={{ textDecoration: 'none' }}>
              <button
                type="button"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '7px 12px',
                  borderRadius: 8,
                  background: 'rgba(15, 23, 42, 0.72)',
                  backdropFilter: 'blur(8px)',
                  border: '1px solid rgba(255,255,255,0.18)',
                  color: '#CBD5E1',
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: 700
                }}
              >
                <ArrowLeft size={13} /> Reception
              </button>
            </Link>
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
          BOTTOM 25% — AUTOMATIC LIVE PATIENT WAITING BOARD
         ============================================================ */}
      <section
        className="waiting-tv-bottom-panel"
        style={{
          flex: '0 0 25%',
          height: '25vh',
          minHeight: '25vh',
          maxHeight: '25vh',
          display: 'flex',
          flexDirection: 'column',
          background: '#0B0F19',
          overflow: 'hidden'
        }}
      >
        {/* 3-Column Auto-Running Live Board */}
        <div
          className="waiting-tv-grid"
          style={{
            flex: 1,
            minHeight: 0,
            padding: '8px 14px 6px',
            display: 'grid',
            gridTemplateColumns: '1.05fr 1.05fr 1.65fr',
            gap: 10,
            overflow: 'hidden'
          }}
        >
          {/* PANEL 1: NOW CALLING */}
          <div
            style={{
              background: 'radial-gradient(ellipse at top, #1E1B4B 0%, #0F172A 100%)',
              borderRadius: 12,
              border: callingEntry ? '2px solid #6366F1' : '1px solid #1E293B',
              padding: '8px 12px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
              textAlign: 'center',
              boxShadow: callingEntry ? '0 0 24px rgba(99,102,241,0.28)' : 'none',
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '2px 10px',
                borderRadius: 999,
                background: callingEntry ? 'rgba(239,68,68,0.2)' : 'rgba(100,116,139,0.2)',
                border: callingEntry ? '1px solid #EF4444' : '1px solid #475569',
                color: callingEntry ? '#FCA5A5' : '#94A3B8',
                fontSize: 10,
                fontWeight: 800,
                letterSpacing: '0.08em',
                textTransform: 'uppercase'
              }}
            >
              <BellRing size={11} />
              {callingEntry ? 'NOW CALLING' : 'NOW CALLING • LIVE'}
            </div>

            {callingEntry ? (
              <>
                <div
                  style={{
                    fontSize: 'clamp(28px, 3vw, 44px)',
                    fontWeight: 900,
                    color: '#FFFFFF',
                    lineHeight: 1.05,
                    marginTop: 4,
                    letterSpacing: '0.04em',
                    textShadow: '0 0 24px rgba(99,102,241,0.7)'
                  }}
                >
                  {callingEntry.tokenDisplay}
                </div>

                <div style={{ fontSize: 15, fontWeight: 800, color: '#E2E8F0', marginTop: 1 }}>
                  {callingEntry.patientName}{' '}
                  <span style={{ fontSize: 11, color: '#94A3B8', fontFamily: 'monospace', fontWeight: 600 }}>
                    ({callingEntry.caseNumber})
                  </span>
                </div>

                <div
                  style={{
                    marginTop: 6,
                    padding: '4px 10px',
                    background: 'rgba(99,102,241,0.22)',
                    borderRadius: 8,
                    border: '1px solid rgba(99,102,241,0.45)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    flexWrap: 'wrap',
                    justifyContent: 'center'
                  }}
                >
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#C7D2FE' }}>
                    {callingEntry.doctorName}
                  </span>
                  <span
                    style={{
                      padding: '2px 8px',
                      background: '#4F46E5',
                      borderRadius: 6,
                      fontSize: 12,
                      fontWeight: 900,
                      color: '#FFFFFF',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4
                    }}
                  >
                    {formatRoom(callingEntry.doctorId)} <ArrowRight size={12} />
                  </span>
                </div>
              </>
            ) : (
              <div style={{ marginTop: 8 }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: '#94A3B8' }}>
                  Waiting for Next Token Call
                </div>
                <div style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>
                  Auto-announces token &amp; room when doctor calls.
                </div>
              </div>
            )}
          </div>

          {/* PANEL 2: CONSULTING ROOMS (AUTO-SCROLLING) */}
          <div
            style={{
              background: '#111827',
              borderRadius: 12,
              border: '1px solid #1E293B',
              padding: '8px 10px',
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
                paddingBottom: 5,
                marginBottom: 6,
                borderBottom: '1px solid #1F2937',
                flexShrink: 0
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 800, color: '#F8FAFC', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                <Stethoscope size={13} color="#10B981" /> Consulting Rooms
              </div>
              <span style={{ fontSize: 10, fontWeight: 700, color: '#10B981', background: '#064E3B', padding: '1px 7px', borderRadius: 999 }}>
                {inSessionEntries.length} In Session
              </span>
            </div>

            <div
              ref={roomsListRef}
              className="tv-hide-scrollbar"
              style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5 }}
            >
              {doctors.map(doc => {
                const inSession = inSessionEntries.find((q: any) => q.doctorId === doc.id);
                const isCalling = callingEntry?.doctorId === doc.id;
                const activePatient = inSession || (isCalling ? callingEntry : null);
                return (
                  <div
                    key={doc.id}
                    style={{
                      background: '#0F172A',
                      borderRadius: 8,
                      border: isCalling ? '1.5px solid #6366F1' : inSession ? '1px solid #10B981' : '1px solid #1F2937',
                      padding: '6px 10px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      flexShrink: 0
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{
                          padding: '1px 6px', borderRadius: 4,
                          background: inSession ? '#064E3B' : '#1F2937',
                          color: inSession ? '#34D399' : '#94A3B8',
                          fontWeight: 800, fontSize: 10
                        }}>
                          {doc.room}
                        </span>
                        <span style={{ fontWeight: 800, fontSize: 12.5, color: '#F8FAFC', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {doc.name}
                        </span>
                      </div>
                      <div style={{ fontSize: 10.5, color: '#94A3B8', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {activePatient ? `${activePatient.patientName} (${activePatient.caseNumber})` : doc.specialization}
                      </div>
                    </div>

                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{
                        fontFamily: 'monospace', fontSize: 14, fontWeight: 900,
                        color: isCalling ? '#818CF8' : inSession ? '#34D399' : '#64748B'
                      }}>
                        {activePatient ? activePatient.tokenDisplay : '—'}
                      </div>
                      <div style={{
                        fontSize: 9, fontWeight: 800, textTransform: 'uppercase',
                        color: isCalling ? '#818CF8' : inSession ? '#10B981' : '#64748B'
                      }}>
                        {isCalling ? 'CALLING' : inSession ? 'IN SESSION' : 'READY'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* PANEL 3: ALL WAITING PATIENTS QUEUE DETAILS (AUTO-SCROLLING) */}
          <div
            style={{
              background: '#111827',
              borderRadius: 12,
              border: '1px solid #1E293B',
              padding: '8px 10px',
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
                paddingBottom: 5,
                marginBottom: 6,
                borderBottom: '1px solid #1F2937',
                flexShrink: 0
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 800, color: '#F8FAFC', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                <Users size={13} color="#38BDF8" /> Waiting Patients ({waitingEntries.length})
              </div>
              <span style={{ fontSize: 10, fontWeight: 700, color: '#38BDF8', background: '#1E293B', padding: '1px 8px', borderRadius: 999 }}>
                Auto Live
              </span>
            </div>

            <div
              ref={waitingListRef}
              className="tv-hide-scrollbar"
              style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5 }}
            >
              {waitingEntries.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '16px 10px', color: '#64748B', fontSize: 12 }}>
                  No patients currently waiting in lounge.
                </div>
              ) : (
                waitingEntries.map((item: any, index: number) => (
                  <div
                    key={item.id}
                    style={{
                      background: index === 0 ? '#1E293B' : '#0F172A',
                      border: item.priority === 'EMERGENCY'
                        ? '1px solid #EF4444'
                        : index === 0
                          ? '1px solid #38BDF8'
                          : '1px solid #1F2937',
                      borderRadius: 8,
                      padding: '6px 10px',
                      display: 'grid',
                      gridTemplateColumns: '64px 1.2fr 1fr auto',
                      alignItems: 'center',
                      gap: 8,
                      flexShrink: 0
                    }}
                  >
                    <div
                      style={{
                        fontFamily: 'monospace',
                        fontWeight: 900,
                        fontSize: 15,
                        color: index === 0 ? '#38BDF8' : '#F8FAFC'
                      }}
                    >
                      {item.tokenDisplay}
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: 12.5, color: '#F8FAFC', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.patientName}
                      </div>
                      <div style={{ fontSize: 10, color: '#94A3B8', fontFamily: 'monospace' }}>
                        {item.caseNumber} • {item.visitType || 'OPD'}
                      </div>
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: '#CBD5E1', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.doctorName}
                      </div>
                      <div style={{ fontSize: 10, color: '#64748B' }}>
                        {formatRoom(item.doctorId)} • {item.vitalsRecorded ? 'Vitals Ready' : 'Checked In'}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, justifyContent: 'flex-end' }}>
                      {item.priority === 'EMERGENCY' && (
                        <span style={{ padding: '1px 5px', borderRadius: 4, background: '#DC2626', color: '#FFFFFF', fontSize: 9, fontWeight: 900 }}>
                          EMERGENCY
                        </span>
                      )}
                      {item.priority === 'URGENT' && (
                        <span style={{ padding: '1px 5px', borderRadius: 4, background: '#D97706', color: '#FFFFFF', fontSize: 9, fontWeight: 900 }}>
                          URGENT
                        </span>
                      )}
                      <span
                        style={{
                          padding: '2px 7px',
                          borderRadius: 5,
                          background: '#1F2937',
                          color: '#38BDF8',
                          fontSize: 10.5,
                          fontWeight: 800,
                          whiteSpace: 'nowrap'
                        }}
                      >
                        ~{(index + 1) * 10}m
                      </span>
                    </div>
                  </div>
                ))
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
