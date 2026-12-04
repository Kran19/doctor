'use client';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Activity, Volume2, ArrowRight, Maximize2, Minimize2,
  BellRing, ArrowLeft, Image as ImageIcon, RotateCcw, Users, Stethoscope
} from 'lucide-react';
import { useQueueStore, CURRENT_TAB_ID } from '@/store';

const CUSTOM_IMAGES_STORAGE_KEY = 'medflow_waiting_screen_images_v1';
const DEFAULT_BANNER_IMAGE = '/waiting-banner.jpg';

export default function WaitingRoomScreen() {
  const { queue, doctors } = useQueueStore();
  const [time, setTime] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [chimeActive, setChimeActive] = useState(false);
  const [bannerImages, setBannerImages] = useState<string[]>([DEFAULT_BANNER_IMAGE]);
  const [slideIndex, setSlideIndex] = useState(0);
  const [, setSyncTick] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Load any custom uploaded banner images from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_IMAGES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setBannerImages(parsed);
        }
      }
    } catch {}
  }, []);

  // Auto-rotate slideshow if multiple custom images are uploaded
  useEffect(() => {
    if (bannerImages.length <= 1) return;
    const id = setInterval(() => {
      setSlideIndex(prev => (prev + 1) % bannerImages.length);
    }, 8000);
    return () => clearInterval(id);
  }, [bannerImages.length]);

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

  // Real-time cross-tab sync so queue changes reflect immediately on the TV display
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('doctor_medflow_sync');
        bc.onmessage = (event) => {
          if (event.data?.tabId === CURRENT_TAB_ID) return;
          if (event.data?.key === 'doctor-queue') {
            setSyncTick(Date.now());
          }
        };
      }
    } catch {}

    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'doctor-queue') setSyncTick(Date.now());
      if (e.key === CUSTOM_IMAGES_STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setBannerImages(parsed);
            setSlideIndex(0);
          }
        } catch {}
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      try { bc?.close(); } catch {}
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const callingEntry = queue.find(q => q.status === 'CALLING');
  const inSessionEntries = queue.filter(q => q.status === 'IN_SESSION');
  const waitingEntries = queue.filter(q => q.status === 'WAITING');

  const activeImage = bannerImages[slideIndex % bannerImages.length] || DEFAULT_BANNER_IMAGE;
  const isCustomImage = !(bannerImages.length === 1 && bannerImages[0] === DEFAULT_BANNER_IMAGE);

  const handleUploadImages = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const readers = Array.from(files).slice(0, 6).map(file =>
      new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image'));
        reader.readAsDataURL(file);
      })
    );
    Promise.all(readers)
      .then(urls => {
        const valid = urls.filter(Boolean);
        if (valid.length > 0) {
          setBannerImages(valid);
          setSlideIndex(0);
          try {
            localStorage.setItem(CUSTOM_IMAGES_STORAGE_KEY, JSON.stringify(valid));
          } catch {}
        }
      })
      .catch(() => {});
  };

  const handleResetBanner = () => {
    setBannerImages([DEFAULT_BANNER_IMAGE]);
    setSlideIndex(0);
    try {
      localStorage.removeItem(CUSTOM_IMAGES_STORAGE_KEY);
    } catch {}
  };

  const playChime = () => {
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
        const roomName = callingEntry
          ? (doctors.find(d => d.id === callingEntry.doctorId)?.room || 'Room 1')
          : 'Room 1';
        const phrase = callingEntry
          ? `Token number ${callingEntry.tokenDisplay}, ${callingEntry.patientName}, please proceed to ${roomName}.`
          : `Attention please, MedFlow OPD consultation is now calling.`;
        const utter = new SpeechSynthesisUtterance(phrase);
        utter.lang = 'en-IN';
        utter.rate = 0.9;
        window.speechSynthesis.speak(utter);
      }
      setChimeActive(false);
    }, 1300);
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const formatRoom = (doctorId?: string) =>
    doctors.find(d => d.id === doctorId)?.room || 'Room 1';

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
          TOP 60% — FULL-BLEED CLINIC DISPLAY IMAGE
         ============================================================ */}
      <section
        className="waiting-tv-top-image"
        style={{
          flex: '0 0 60%',
          height: '60vh',
          minHeight: '60vh',
          maxHeight: '60vh',
          position: 'relative',
          overflow: 'hidden',
          background: '#0F172A',
          borderBottom: '3px solid #1E293B'
        }}
      >
        <img
          src={activeImage}
          alt="MedFlow Clinic Display"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'center',
            display: 'block'
          }}
        />

        {/* Subtle Top & Bottom Gradient Overlays for Floating Controls */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(180deg, rgba(11,15,25,0.68) 0%, rgba(11,15,25,0.08) 28%, rgba(11,15,25,0.04) 76%, rgba(11,15,25,0.55) 100%)',
            pointerEvents: 'none'
          }}
        />

        {/* Floating Top Overlay Bar inside the 60% Image Area */}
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

          {/* Right Controls: Change Image, Chime, Fullscreen, Live Clock, Reception */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              style={{ display: 'none' }}
              onChange={e => handleUploadImages(e.target.files)}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '7px 12px',
                borderRadius: 8,
                background: 'rgba(15, 23, 42, 0.72)',
                backdropFilter: 'blur(8px)',
                border: '1px solid rgba(255,255,255,0.18)',
                color: '#F8FAFC',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: 12
              }}
              title="Upload custom clinic banner image(s)"
            >
              <ImageIcon size={14} /> Change Image
            </button>

            {isCustomImage && (
              <button
                type="button"
                onClick={handleResetBanner}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '7px 10px',
                  borderRadius: 8,
                  background: 'rgba(15, 23, 42, 0.72)',
                  backdropFilter: 'blur(8px)',
                  border: '1px solid rgba(255,255,255,0.18)',
                  color: '#CBD5E1',
                  cursor: 'pointer',
                  fontWeight: 700,
                  fontSize: 12
                }}
                title="Reset to default clinic banner"
              >
                <RotateCcw size={13} /> Reset
              </button>
            )}

            <button
              type="button"
              onClick={playChime}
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

        {/* Slideshow Dots (only when multiple images are uploaded) */}
        {bannerImages.length > 1 && (
          <div
            style={{
              position: 'absolute',
              bottom: 12,
              left: '50%',
              transform: 'translateX(-50%)',
              display: 'flex',
              gap: 6,
              zIndex: 10
            }}
          >
            {bannerImages.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSlideIndex(idx)}
                style={{
                  width: idx === slideIndex ? 22 : 8,
                  height: 8,
                  borderRadius: 999,
                  border: 'none',
                  background: idx === slideIndex ? '#38BDF8' : 'rgba(255,255,255,0.45)',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              />
            ))}
          </div>
        )}
      </section>

      {/* ============================================================
          BOTTOM 40% — ALL PATIENT WAITING DETAILS
         ============================================================ */}
      <section
        className="waiting-tv-bottom-panel"
        style={{
          flex: '0 0 40%',
          height: '40vh',
          minHeight: '40vh',
          maxHeight: '40vh',
          display: 'flex',
          flexDirection: 'column',
          background: '#0B0F19',
          overflow: 'hidden'
        }}
      >
        {/* 3-Column Live Patient Waiting Board */}
        <div
          className="waiting-tv-grid"
          style={{
            flex: 1,
            minHeight: 0,
            padding: '12px 18px 10px',
            display: 'grid',
            gridTemplateColumns: '1.05fr 1.05fr 1.65fr',
            gap: 14,
            overflow: 'hidden'
          }}
        >
          {/* PANEL 1: NOW CALLING */}
          <div
            style={{
              background: 'radial-gradient(ellipse at top, #1E1B4B 0%, #0F172A 100%)',
              borderRadius: 16,
              border: callingEntry ? '2px solid #6366F1' : '1px solid #1E293B',
              padding: '14px 16px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
              textAlign: 'center',
              boxShadow: callingEntry ? '0 0 32px rgba(99,102,241,0.28)' : 'none',
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                padding: '4px 12px',
                borderRadius: 999,
                background: callingEntry ? 'rgba(239,68,68,0.2)' : 'rgba(100,116,139,0.2)',
                border: callingEntry ? '1px solid #EF4444' : '1px solid #475569',
                color: callingEntry ? '#FCA5A5' : '#94A3B8',
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: '0.09em',
                textTransform: 'uppercase'
              }}
            >
              <BellRing size={13} />
              {callingEntry ? 'NOW CALLING' : 'NOW CALLING • STANDBY'}
            </div>

            {callingEntry ? (
              <>
                <div
                  style={{
                    fontSize: 'clamp(36px, 4.4vw, 60px)',
                    fontWeight: 900,
                    color: '#FFFFFF',
                    lineHeight: 1.05,
                    marginTop: 8,
                    letterSpacing: '0.04em',
                    textShadow: '0 0 28px rgba(99,102,241,0.7)'
                  }}
                >
                  {callingEntry.tokenDisplay}
                </div>

                <div style={{ fontSize: 19, fontWeight: 800, color: '#E2E8F0', marginTop: 2 }}>
                  {callingEntry.patientName}
                </div>
                <div style={{ fontSize: 11.5, color: '#94A3B8', fontFamily: 'monospace', marginTop: 2 }}>
                  Case: {callingEntry.caseNumber}
                </div>

                <div
                  style={{
                    marginTop: 10,
                    padding: '6px 14px',
                    background: 'rgba(99,102,241,0.22)',
                    borderRadius: 10,
                    border: '1px solid rgba(99,102,241,0.45)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 10,
                    flexWrap: 'wrap',
                    justifyContent: 'center'
                  }}
                >
                  <span style={{ fontSize: 13.5, fontWeight: 700, color: '#C7D2FE' }}>
                    {callingEntry.doctorName}
                  </span>
                  <span
                    style={{
                      padding: '3px 10px',
                      background: '#4F46E5',
                      borderRadius: 7,
                      fontSize: 14,
                      fontWeight: 900,
                      color: '#FFFFFF',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5
                    }}
                  >
                    {formatRoom(callingEntry.doctorId)} <ArrowRight size={14} />
                  </span>
                </div>
              </>
            ) : (
              <div style={{ marginTop: 14 }}>
                <div style={{ fontSize: 17, fontWeight: 800, color: '#94A3B8' }}>
                  Waiting for Next Token Call
                </div>
                <div style={{ fontSize: 12, color: '#64748B', marginTop: 4 }}>
                  Token will flash here with chime when called.
                </div>
              </div>
            )}
          </div>

          {/* PANEL 2: CONSULTING ROOMS (IN SESSION) */}
          <div
            style={{
              background: '#111827',
              borderRadius: 16,
              border: '1px solid #1E293B',
              padding: '12px 14px',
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
                paddingBottom: 8,
                marginBottom: 8,
                borderBottom: '1px solid #1F2937',
                flexShrink: 0
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 800, color: '#F8FAFC', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                <Stethoscope size={15} color="#10B981" /> Consulting Rooms
              </div>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#10B981', background: '#064E3B', padding: '2px 8px', borderRadius: 999 }}>
                {inSessionEntries.length} In Session
              </span>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {doctors.map(doc => {
                const inSession = inSessionEntries.find(q => q.doctorId === doc.id);
                const isCalling = callingEntry?.doctorId === doc.id;
                const activePatient = inSession || (isCalling ? callingEntry : null);
                return (
                  <div
                    key={doc.id}
                    style={{
                      background: '#0F172A',
                      borderRadius: 11,
                      border: isCalling ? '1.5px solid #6366F1' : inSession ? '1px solid #10B981' : '1px solid #1F2937',
                      padding: '9px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <span style={{
                          padding: '2px 7px', borderRadius: 5,
                          background: inSession ? '#064E3B' : '#1F2937',
                          color: inSession ? '#34D399' : '#94A3B8',
                          fontWeight: 800, fontSize: 10.5
                        }}>
                          {doc.room}
                        </span>
                        <span style={{ fontWeight: 800, fontSize: 13.5, color: '#F8FAFC', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {doc.name}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 3 }}>
                        {activePatient ? `${activePatient.patientName} (${activePatient.caseNumber})` : doc.specialization}
                      </div>
                    </div>

                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{
                        fontFamily: 'monospace', fontSize: 16, fontWeight: 900,
                        color: isCalling ? '#818CF8' : inSession ? '#34D399' : '#64748B'
                      }}>
                        {activePatient ? activePatient.tokenDisplay : '—'}
                      </div>
                      <div style={{
                        fontSize: 9.5, fontWeight: 800, textTransform: 'uppercase',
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

          {/* PANEL 3: ALL WAITING PATIENTS QUEUE DETAILS */}
          <div
            style={{
              background: '#111827',
              borderRadius: 16,
              border: '1px solid #1E293B',
              padding: '12px 14px',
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
                paddingBottom: 8,
                marginBottom: 8,
                borderBottom: '1px solid #1F2937',
                flexShrink: 0
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 800, color: '#F8FAFC', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                <Users size={15} color="#38BDF8" /> Waiting Patients ({waitingEntries.length})
              </div>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#38BDF8', background: '#1E293B', padding: '2px 9px', borderRadius: 999 }}>
                Live Queue
              </span>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 7 }}>
              {waitingEntries.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '26px 12px', color: '#64748B', fontSize: 13 }}>
                  No patients currently waiting in lounge.
                </div>
              ) : (
                waitingEntries.map((item, index) => (
                  <div
                    key={item.id}
                    style={{
                      background: index === 0 ? '#1E293B' : '#0F172A',
                      border: item.priority === 'EMERGENCY'
                        ? '1px solid #EF4444'
                        : index === 0
                          ? '1px solid #38BDF8'
                          : '1px solid #1F2937',
                      borderRadius: 10,
                      padding: '8px 12px',
                      display: 'grid',
                      gridTemplateColumns: '74px 1.2fr 1fr auto',
                      alignItems: 'center',
                      gap: 10
                    }}
                  >
                    <div
                      style={{
                        fontFamily: 'monospace',
                        fontWeight: 900,
                        fontSize: 18,
                        color: index === 0 ? '#38BDF8' : '#F8FAFC'
                      }}
                    >
                      {item.tokenDisplay}
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: 13.5, color: '#F8FAFC', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.patientName}
                      </div>
                      <div style={{ fontSize: 10.5, color: '#94A3B8', fontFamily: 'monospace' }}>
                        {item.caseNumber} • {item.visitType || 'OPD'}
                      </div>
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#CBD5E1', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.doctorName}
                      </div>
                      <div style={{ fontSize: 10.5, color: '#64748B' }}>
                        {formatRoom(item.doctorId)} • {item.vitalsRecorded ? 'Vitals Ready' : 'Checked In'}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end' }}>
                      {item.priority === 'EMERGENCY' && (
                        <span style={{ padding: '2px 6px', borderRadius: 5, background: '#DC2626', color: '#FFFFFF', fontSize: 9.5, fontWeight: 900 }}>
                          EMERGENCY
                        </span>
                      )}
                      {item.priority === 'URGENT' && (
                        <span style={{ padding: '2px 6px', borderRadius: 5, background: '#D97706', color: '#FFFFFF', fontSize: 9.5, fontWeight: 900 }}>
                          URGENT
                        </span>
                      )}
                      <span
                        style={{
                          padding: '3px 8px',
                          borderRadius: 6,
                          background: '#1F2937',
                          color: '#38BDF8',
                          fontSize: 11,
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

        {/* Compact Announcement Strip at Bottom Edge */}
        <footer
          style={{
            height: 34,
            flexShrink: 0,
            background: '#0F172A',
            borderTop: '1px solid #1E293B',
            display: 'flex',
            alignItems: 'center',
            overflow: 'hidden',
            padding: '0 18px'
          }}
        >
          <span
            style={{
              padding: '2px 8px',
              background: '#EF4444',
              color: '#FFFFFF',
              borderRadius: 5,
              fontSize: 10,
              fontWeight: 900,
              marginRight: 14,
              whiteSpace: 'nowrap'
            }}
          >
            ANNOUNCEMENT
          </span>
          <div style={{ color: '#94A3B8', fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap', display: 'flex', gap: 32, overflow: 'hidden' }}>
            <span>Please keep your Token Slip and previous prescriptions ready when your token is called.</span>
            <span>•</span>
            <span>OPD Timings: Morning 09:00 AM – 01:00 PM | Evening 04:00 PM – 08:00 PM.</span>
          </div>
        </footer>
      </section>

      <style jsx>{`
        @media (max-width: 1024px) {
          .waiting-tv-shell {
            height: auto !important;
            min-height: 100vh !important;
            overflow-y: auto !important;
          }
          .waiting-tv-top-image {
            flex: none !important;
            height: 55vh !important;
            min-height: 320px !important;
            max-height: none !important;
          }
          .waiting-tv-bottom-panel {
            flex: none !important;
            height: auto !important;
            min-height: 45vh !important;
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
