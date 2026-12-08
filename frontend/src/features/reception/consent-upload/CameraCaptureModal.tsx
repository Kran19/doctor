'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Camera, RefreshCw, X, AlertCircle, CheckCircle2, Upload } from 'lucide-react';

export interface CameraCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
  onFallbackFilePick?: () => void;
}

function CameraCaptureSession({
  onClose,
  onCapture,
  onFallbackFilePick,
}: Omit<CameraCaptureModalProps, 'open'>) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [retryToken, setRetryToken] = useState(0);
  const [status, setStatus] = useState<'starting' | 'ready' | 'error'>('starting');
  const [errorMessage, setErrorMessage] = useState('');
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  const [capturedFile, setCapturedFile] = useState<File | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function initCamera() {
      stopStream();

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setStatus('error');
          setErrorMessage(
            'Live camera preview is not available in this browser. You can still choose a photo from your device.'
          );
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setStatus('ready');
      } catch (err: unknown) {
        if (cancelled) return;
        setStatus('error');
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setErrorMessage(
            'Camera access was denied. Please allow camera access in your browser bar or choose a scanned photo from your computer.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setErrorMessage(
            'No camera was found on this workstation. Use Browse Image / PDF to upload a scanned file instead.'
          );
        } else {
          setErrorMessage(
            'Unable to open the camera right now. Please check if another app is using it or upload a file from your device.'
          );
        }
      }
    }

    initCamera();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [facingMode, retryToken, stopStream]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, [onClose]);

  const handleSnap = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth || !video.videoHeight) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const file = new File([blob], `consent-scan-${stamp}.jpg`, {
          type: 'image/jpeg',
        });
        if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
        const url = URL.createObjectURL(file);
        previewUrlRef.current = url;
        setCapturedPreview(url);
        setCapturedFile(file);
      },
      'image/jpeg',
      0.92
    );
  };

  const handleRetake = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setCapturedPreview(null);
    setCapturedFile(null);
  };

  const handleConfirm = () => {
    if (!capturedFile) return;
    onCapture(capturedFile);
    handleRetake();
    onClose();
  };

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Scan Signed Consent with Camera"
      style={{ zIndex: 1100 }}
      onClick={onClose}
    >
      <div
        className="modal modal-md"
        style={{ overflow: 'hidden' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header" style={{ padding: '16px 20px', background: '#F8FAFC' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 9,
                background: '#FFF7ED',
                color: '#EA580C',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Camera size={18} />
            </div>
            <div>
              <h3 className="modal-title" style={{ fontSize: 16, margin: 0 }}>
                Scan Signed Consent Form
              </h3>
              <p style={{ fontSize: 12, color: '#64748B', margin: 0 }}>
                Hold the signed paper flat inside the frame and capture a clear photo
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close camera scanner"
          >
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ padding: 20 }}>
          {status === 'error' ? (
            <div
              style={{
                padding: '28px 20px',
                borderRadius: 12,
                background: '#FEF2F2',
                border: '1px solid #FECACA',
                textAlign: 'center',
              }}
            >
              <AlertCircle size={36} color="#DC2626" style={{ margin: '0 auto 10px' }} />
              <div style={{ fontWeight: 700, fontSize: 14.5, color: '#991B1B', marginBottom: 6 }}>
                Camera Unavailable
              </div>
              <p style={{ fontSize: 13, color: '#7F1D1D', maxWidth: 420, margin: '0 auto 16px' }}>
                {errorMessage}
              </p>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setStatus('starting');
                    setErrorMessage('');
                    setRetryToken((n) => n + 1);
                  }}
                >
                  <RefreshCw size={14} /> Try Camera Again
                </button>
                {onFallbackFilePick && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      onClose();
                      onFallbackFilePick();
                    }}
                  >
                    <Upload size={14} /> Choose File from Device
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div
                style={{
                  position: 'relative',
                  width: '100%',
                  aspectRatio: '4 / 3',
                  borderRadius: 12,
                  overflow: 'hidden',
                  background: '#0F172A',
                  border: '1px solid #CBD5E1',
                }}
              >
                {capturedPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={capturedPreview}
                    alt="Captured signed consent preview"
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  />
                ) : (
                  <>
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                    <div
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        inset: '8% 12%',
                        border: '2px dashed rgba(255,255,255,0.75)',
                        borderRadius: 10,
                        pointerEvents: 'none',
                        boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.25)',
                      }}
                    />
                    {status === 'starting' && (
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#FFFFFF',
                          fontSize: 13,
                          fontWeight: 600,
                          background: 'rgba(15, 23, 42, 0.5)',
                        }}
                      >
                        Starting camera...
                      </div>
                    )}
                  </>
                )}
              </div>

              <canvas ref={canvasRef} style={{ display: 'none' }} />

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                {!capturedPreview ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setStatus('starting');
                        setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'));
                      }}
                    >
                      <RefreshCw size={14} /> Switch Camera
                    </button>
                    <button
                      type="button"
                      disabled={status !== 'ready'}
                      className="btn btn-primary"
                      onClick={handleSnap}
                      style={{ background: '#EA580C', borderColor: '#EA580C' }}
                    >
                      <Camera size={16} /> Capture Consent Photo
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" className="btn btn-ghost" onClick={handleRetake}>
                      <RefreshCw size={14} /> Retake Photo
                    </button>
                    <button type="button" className="btn btn-success" onClick={handleConfirm}>
                      <CheckCircle2 size={15} /> Use This Photo
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CameraCaptureModal({
  open,
  onClose,
  onCapture,
  onFallbackFilePick,
}: CameraCaptureModalProps) {
  if (!open) return null;
  return (
    <CameraCaptureSession
      onClose={onClose}
      onCapture={onCapture}
      onFallbackFilePick={onFallbackFilePick}
    />
  );
}
