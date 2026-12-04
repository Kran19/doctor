'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Tv, Upload, Trash2, ArrowUp, ArrowDown, ExternalLink,
  CheckCircle2, Clock, Megaphone, Image as ImageIcon, RefreshCw, Save, Loader2, X
} from 'lucide-react';
import { CURRENT_TAB_ID } from '@/store';

interface WaitingScreenImage {
  id: string;
  url: string;
  fileName: string;
  uploadedAt: string;
}

interface WaitingScreenManifest {
  images: WaitingScreenImage[];
  slideIntervalSeconds: number;
  announcement: string;
  updatedAt: string;
}

const WAITING_SYNC_STORAGE_KEY = 'medflow_waiting_screen_updated_at';

function broadcastWaitingScreenUpdate() {
  const ts = String(Date.now());
  try {
    localStorage.setItem(WAITING_SYNC_STORAGE_KEY, ts);
  } catch {}
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel('doctor_medflow_sync');
      bc.postMessage({ key: 'waiting-screen-media', tabId: CURRENT_TAB_ID, timestamp: ts });
      bc.close();
    }
  } catch {}
}

export default function AdminWaitingScreenPage() {
  const [manifest, setManifest] = useState<WaitingScreenManifest>({
    images: [],
    slideIntervalSeconds: 6,
    announcement: '',
    updatedAt: '',
  });
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string>('');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [slideIntervalSeconds, setSlideIntervalSeconds] = useState<number>(6);
  const [announcement, setAnnouncement] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(prev => (prev?.text === text ? null : prev)), 4500);
  };

  const loadManifest = async (showSpinner: boolean = true) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await fetch(`/api/waiting-screen-media?t=${Date.now()}`, { cache: 'no-store' });
      const json = await res.json();
      if (json?.success && json.data) {
        setManifest(json.data);
        setSlideIntervalSeconds(json.data.slideIntervalSeconds || 6);
        setAnnouncement(json.data.announcement || '');
        if (json.data.updatedAt) {
          setLastSavedAt(
            new Date(json.data.updatedAt).toLocaleTimeString('en-IN', {
              hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true
            })
          );
        }
      }
    } catch {
      showToast('error', 'Failed to load waiting screen media.');
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadManifest(true);
  }, []);

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const formData = new FormData();
      Array.from(files).forEach(f => formData.append('files', f));
      const res = await fetch('/api/waiting-screen-media', {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        showToast('error', json?.error || 'Image upload failed.');
        return;
      }
      await loadManifest(false);
      broadcastWaitingScreenUpdate();
      showToast('success', `${files.length} image${files.length > 1 ? 's' : ''} uploaded & saved to Waiting Screen TV!`);
    } catch {
      showToast('error', 'Network error while uploading image.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteImage = async (id: string) => {
    try {
      const res = await fetch(`/api/waiting-screen-media?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (json?.success && json.data) {
        setManifest(json.data);
        broadcastWaitingScreenUpdate();
        showToast('success', 'Image removed from Waiting Screen TV.');
      }
    } catch {
      showToast('error', 'Failed to delete image.');
    }
  };

  const handleReorder = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= manifest.images.length) return;
    const reordered = [...manifest.images];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    setManifest(prev => ({ ...prev, images: reordered }));

    try {
      const res = await fetch('/api/waiting-screen-media', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageIds: reordered.map(i => i.id) }),
      });
      const json = await res.json();
      if (json?.success && json.data) {
        setManifest(json.data);
        broadcastWaitingScreenUpdate();
      }
    } catch {}
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    setJustSaved(false);
    try {
      const res = await fetch('/api/waiting-screen-media', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageIds: manifest.images.map(i => i.id),
          slideIntervalSeconds,
          announcement,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        showToast('error', json?.error || 'Failed to save settings.');
        return;
      }
      // Reload fresh verified manifest from server so UI reflects exact saved state
      await loadManifest(false);
      broadcastWaitingScreenUpdate();
      setJustSaved(true);
      showToast('success', 'Saved & pushed live to Waiting Screen TV!');
      setTimeout(() => setJustSaved(false), 3500);
    } catch {
      showToast('error', 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div style={{ padding: '24px 28px', maxWidth: 1280, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14, marginBottom: 22 }}>
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#EEF2FF', color: '#4338CA', padding: '3px 10px', borderRadius: 999, fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            <Tv size={13} /> Waiting Lounge Digital Signage
          </div>
          <h1 style={{ margin: '8px 0 4px', fontSize: 24, fontWeight: 900, color: '#0F172A' }}>
            Waiting Screen TV Display
          </h1>
          <p style={{ margin: 0, fontSize: 13, color: '#64748B' }}>
            Upload clinic banners, offers, or awareness posters to show on the top 70% of the Waiting Screen TV. All uploaded images rotate automatically.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => loadManifest(true)}
            className="btn btn-outline btn-sm"
            style={{ fontWeight: 700 }}
          >
            <RefreshCw size={14} /> Refresh
          </button>
          <Link
            href="/waiting-screen"
            target="_blank"
            className="btn btn-primary btn-sm"
            style={{ background: '#4338CA', borderColor: '#4338CA', fontWeight: 800, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <ExternalLink size={14} /> Open Live Waiting Screen TV
          </Link>
        </div>
      </div>

      {/* Feedback Banner */}
      {toast && (
        <div
          style={{
            marginBottom: 18,
            padding: '12px 16px',
            borderRadius: 10,
            background: toast.type === 'success' ? '#ECFDF5' : '#FEF2F2',
            border: `1.5px solid ${toast.type === 'success' ? '#10B981' : '#EF4444'}`,
            color: toast.type === 'success' ? '#065F46' : '#991B1B',
            fontWeight: 700,
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            gap: 8
          }}
        >
          <CheckCircle2 size={16} />
          <span>{toast.text}</span>
        </div>
      )}

      {/* Upload Dropzone Card */}
      <div
        style={{
          background: '#FFFFFF',
          border: '2px dashed #6366F1',
          borderRadius: 14,
          padding: '28px 24px',
          textAlign: 'center',
          marginBottom: 22,
          cursor: 'pointer'
        }}
        onClick={() => fileInputRef.current?.click()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          style={{ display: 'none' }}
          onChange={e => handleUploadFiles(e.target.files)}
        />
        <div style={{ width: 52, height: 52, borderRadius: 14, background: '#EEF2FF', color: '#4338CA', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 10px' }}>
          <Upload size={24} />
        </div>
        <div style={{ fontSize: 15, fontWeight: 800, color: '#0F172A' }}>
          {uploading ? 'Uploading image(s)...' : 'Click to Upload Waiting Screen TV Image(s)'}
        </div>
        <div style={{ fontSize: 12.5, color: '#64748B', marginTop: 4 }}>
          Supports JPG, PNG, WebP (up to 10 MB each). Recommended 16:9 landscape aspect ratio. Upload multiple images for automatic slideshow.
        </div>
      </div>

      {/* Uploaded Images Grid */}
      <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 14, padding: 20, marginBottom: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 800, color: '#0F172A' }}>
            <ImageIcon size={17} color="#4338CA" />
            Active TV Display Images ({manifest.images.length})
          </div>
          <span style={{ fontSize: 12, color: '#64748B' }}>
            {manifest.images.length === 0
              ? 'Default clinic banner is currently shown on /waiting-screen.'
              : `Auto-rotating every ${slideIntervalSeconds} seconds on /waiting-screen.`}
          </span>
        </div>

        {loading ? (
          <div style={{ padding: 32, textAlign: 'center', color: '#64748B', fontSize: 13 }}>Loading images...</div>
        ) : manifest.images.length === 0 ? (
          <div style={{ border: '1px solid #E2E8F0', borderRadius: 12, overflow: 'hidden', maxWidth: 460 }}>
            <img
              src="/waiting-banner.jpg"
              alt="Default clinic banner"
              style={{ width: '100%', height: 200, objectFit: 'cover', display: 'block' }}
            />
            <div style={{ padding: '10px 14px', background: '#F8FAFC', fontSize: 12, color: '#475569', fontWeight: 600 }}>
              Default Clinic Banner (active until you upload custom image(s) above)
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
            {manifest.images.map((img, idx) => (
              <div
                key={img.id}
                style={{
                  border: '1px solid #E2E8F0',
                  borderRadius: 12,
                  overflow: 'hidden',
                  background: '#F8FAFC',
                  display: 'flex',
                  flexDirection: 'column'
                }}
              >
                <div style={{ position: 'relative', height: 170, background: '#0F172A' }}>
                  <img
                    src={img.url}
                    alt={img.fileName}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                  <span style={{
                    position: 'absolute', top: 8, left: 8,
                    background: 'rgba(15,23,42,0.8)', color: '#FFFFFF',
                    fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 6
                  }}>
                    Slide #{idx + 1}
                  </span>
                </div>

                <div style={{ padding: '10px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {img.fileName}
                    </div>
                    <div style={{ fontSize: 10.5, color: '#64748B' }}>
                      {new Date(img.uploadedAt).toLocaleString()}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={() => handleReorder(idx, -1)}
                      disabled={idx === 0}
                      title="Move Earlier"
                      style={{
                        padding: 6, borderRadius: 6, border: '1px solid #CBD5E1',
                        background: '#FFFFFF', color: idx === 0 ? '#CBD5E1' : '#334155',
                        cursor: idx === 0 ? 'not-allowed' : 'pointer'
                      }}
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReorder(idx, 1)}
                      disabled={idx === manifest.images.length - 1}
                      title="Move Later"
                      style={{
                        padding: 6, borderRadius: 6, border: '1px solid #CBD5E1',
                        background: '#FFFFFF', color: idx === manifest.images.length - 1 ? '#CBD5E1' : '#334155',
                        cursor: idx === manifest.images.length - 1 ? 'not-allowed' : 'pointer'
                      }}
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteImage(img.id)}
                      title="Remove Image"
                      style={{
                        padding: 6, borderRadius: 6, border: '1px solid #FECACA',
                        background: '#FEF2F2', color: '#DC2626', cursor: 'pointer'
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Slideshow Interval & Announcement Ticker Settings */}
      <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 14, padding: 20 }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: '#0F172A', marginBottom: 14 }}>
          Automatic Slideshow &amp; Announcement Ticker
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 16, alignItems: 'start', marginBottom: 16 }}>
          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800, color: '#334155', marginBottom: 6 }}>
              <Clock size={14} color="#4338CA" /> Auto-Slide Interval
            </label>
            <select
              className="form-select"
              value={slideIntervalSeconds}
              onChange={e => setSlideIntervalSeconds(Number(e.target.value))}
              style={{ fontWeight: 700, fontSize: 13 }}
            >
              <option value={4}>Every 4 Seconds</option>
              <option value={6}>Every 6 Seconds</option>
              <option value={8}>Every 8 Seconds</option>
              <option value={12}>Every 12 Seconds</option>
              <option value={15}>Every 15 Seconds</option>
              <option value={20}>Every 20 Seconds</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800, color: '#334155', marginBottom: 6 }}>
              <Megaphone size={14} color="#EA580C" /> Scrolling Announcement Bar Text
            </label>
            <input
              type="text"
              className="form-input"
              value={announcement}
              onChange={e => setAnnouncement(e.target.value)}
              placeholder="Enter announcement text shown at the bottom of the TV display..."
              style={{ fontSize: 13 }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: justSaved ? '#047857' : '#64748B', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {lastSavedAt ? (
              <>
                <CheckCircle2 size={14} color="#059669" />
                <span>Saved &amp; synced to TV (Last saved: {lastSavedAt})</span>
              </>
            ) : (
              <span>Ready to save settings to Waiting Screen TV.</span>
            )}
          </div>

          <button
            type="button"
            onClick={handleSaveSettings}
            disabled={savingSettings}
            className="btn btn-primary"
            style={{
              background: justSaved ? '#047857' : '#059669',
              borderColor: justSaved ? '#047857' : '#059669',
              fontWeight: 800,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              minWidth: 230,
              justifyContent: 'center'
            }}
          >
            {savingSettings ? (
              <>
                <Loader2 size={15} style={{ animation: 'spin 0.8s linear infinite' }} /> Saving &amp; Loading...
              </>
            ) : justSaved ? (
              <>
                <CheckCircle2 size={15} /> Saved &amp; Pushed to TV ✓
              </>
            ) : (
              <>
                <Save size={15} /> Save &amp; Push to Waiting Screen TV
              </>
            )}
          </button>
        </div>
      </div>

      {/* Floating Bottom-Right Toast (Always visible even when scrolled down) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            bottom: 24,
            right: 24,
            zIndex: 10000,
            padding: '12px 16px',
            borderRadius: 12,
            background: toast.type === 'success' ? '#ECFDF5' : '#FEF2F2',
            border: `2px solid ${toast.type === 'success' ? '#10B981' : '#EF4444'}`,
            color: toast.type === 'success' ? '#065F46' : '#991B1B',
            fontWeight: 800,
            fontSize: 13,
            boxShadow: '0 12px 32px rgba(15, 23, 42, 0.18)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            maxWidth: 420
          }}
        >
          <CheckCircle2 size={17} style={{ flexShrink: 0 }} />
          <span style={{ flex: 1 }}>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            style={{ background: 'none', border: 'none', color: '#64748B', cursor: 'pointer', padding: 2 }}
          >
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
