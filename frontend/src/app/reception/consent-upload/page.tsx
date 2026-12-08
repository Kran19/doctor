'use client';

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Upload,
  Plus,
  FileText,
  Image as ImageIcon,
  Camera,
  Search,
  UserPlus,
  CheckCircle2,
  AlertCircle,
  Eye,
  Download,
  Edit3,
  Trash2,
  X,
  RotateCw,
  FileCheck,
  Calendar,
  LayoutGrid,
  List,
  ArrowUp,
  ArrowDown,
  RefreshCw,
} from 'lucide-react';
import {
  usePatientStore,
  useQueueStore,
  useUIStore,
  type Patient,
} from '@/store';
import Pagination from '@/components/Pagination';
import {
  ACCEPTED_FILE_EXTENSIONS,
  ACCEPTED_MIME_TYPES,
  MAX_FILES_PER_BATCH,
  MAX_IMAGE_BYTES,
  MAX_PDF_BYTES,
  formatDisplayDate,
  formatDisplayDateTime,
  formatFileSize,
  getTodayYmd,
  type ConsentCaptureMethod,
  type ConsentUploadRecord,
  type ConsentUploadStats,
} from '@/lib/consentUploads';
import CameraCaptureModal from '@/features/reception/consent-upload/CameraCaptureModal';
import ConsentPreviewModal from '@/features/reception/consent-upload/ConsentPreviewModal';
import EditConsentModal from '@/features/reception/consent-upload/EditConsentModal';

interface StagedFileItem {
  localId: string;
  file: File;
  kind: 'IMAGE' | 'PDF';
  extLabel: string;
  previewUrl: string;
  captureMethod: ConsentCaptureMethod;
  rotating?: boolean;
}

const EMPTY_STATS: ConsentUploadStats = {
  total: 0,
  verified: 0,
  pendingReview: 0,
  witnessPending: 0,
  revoked: 0,
  uploadedToday: 0,
  imageCount: 0,
  pdfCount: 0,
};

function rotateImageFile90Deg(file: File): Promise<File> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalHeight;
        canvas.height = img.naturalWidth;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error('Unable to rotate image in browser.'));
          return;
        }
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate(Math.PI / 2);
        ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

        const targetMime =
          file.type === 'image/png'
            ? 'image/png'
            : file.type === 'image/webp'
              ? 'image/webp'
              : 'image/jpeg';

        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(url);
            if (!blob) {
              reject(new Error('Could not save rotated image.'));
              return;
            }
            resolve(new File([blob], file.name, { type: targetMime }));
          },
          targetMime,
          0.92
        );
      } catch (e) {
        URL.revokeObjectURL(url);
        reject(e);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not load image for rotation.'));
    };
    img.src = url;
  });
}

function ConsentUploadContent() {
  const searchParams = useSearchParams();
  const preselectedPatientId = searchParams.get('patientId') || '';

  const { patients, getPatientById } = usePatientStore();
  const { queue } = useQueueStore();
  const { currentUser, addNotification } = useUIStore();

  // Add Consent Form Modal open state (auto-opens when navigated with ?patientId=...)
  const [addModalOpen, setAddModalOpen] = useState<boolean>(() => Boolean(preselectedPatientId));

  // Patient selector state inside the Add Consent modal
  const [manualPatientId, setManualPatientId] = useState<string | null>(null);
  const selectedPatientId = manualPatientId !== null ? manualPatientId : preselectedPatientId;
  const [patientSearch, setPatientSearch] = useState('');
  const [patientDropdownOpen, setPatientDropdownOpen] = useState(false);
  const patientPickerRef = useRef<HTMLDivElement>(null);

  // Date field (defaulted to today's date, freely selectable)
  const todayYmd = getTodayYmd();
  const [consentDate, setConsentDate] = useState<string>(todayYmd);

  // Staged upload files state
  const [stagedFiles, setStagedFiles] = useState<StagedFileItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState('');
  const [formError, setFormError] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [stagedPreviewItem, setStagedPreviewItem] = useState<StagedFileItem | null>(null);

  // Close patient dropdown on outside click
  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (patientPickerRef.current && !patientPickerRef.current.contains(e.target as Node)) {
        setPatientDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, []);

  // Close Add Consent modal on Escape (only when no nested modal is open)
  useEffect(() => {
    if (!addModalOpen || cameraModalOpen || stagedPreviewItem || isUploading) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAddModalOpen(false);
        setPatientDropdownOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [addModalOpen, cameraModalOpen, stagedPreviewItem, isUploading]);

  const selectedPatient: Patient | null = useMemo(() => {
    if (!selectedPatientId) return null;
    return (
      patients.find((p) => p.id === selectedPatientId) ||
      getPatientById(selectedPatientId) ||
      null
    );
  }, [patients, selectedPatientId, getPatientById]);

  const activeQueueForSelected = useMemo(() => {
    if (!selectedPatient) return null;
    return (
      [...queue]
        .reverse()
        .find(
          (q) =>
            q.patientId === selectedPatient.id &&
            ['WAITING', 'CALLING', 'IN_SESSION', 'ON_HOLD', 'BILLING_PENDING'].includes(q.status)
        ) ||
      [...queue].reverse().find((q) => q.patientId === selectedPatient.id) ||
      null
    );
  }, [queue, selectedPatient]);

  const queueByPatientId = useMemo(() => {
    const map = new Map<string, (typeof queue)[number]>();
    for (const q of queue) {
      if (q.patientId) map.set(q.patientId, q);
    }
    return map;
  }, [queue]);

  // Today's checked-in patients quick-pick strip (unique patients)
  const quickPickPatients = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ patient: Patient; token: string; status: string }> = [];
    for (const entry of [...queue].reverse()) {
      if (!entry.patientId || seen.has(entry.patientId)) continue;
      const pat = patients.find((p) => p.id === entry.patientId);
      if (pat) {
        seen.add(entry.patientId);
        list.push({
          patient: pat,
          token: entry.tokenDisplay,
          status: entry.status,
        });
      }
      if (list.length >= 6) break;
    }
    return list;
  }, [queue, patients]);

  const filteredPatientsForPicker = useMemo(() => {
    const q = patientSearch.trim().toLowerCase();
    const sorted = [...patients].reverse();
    if (!q) return sorted.slice(0, 40);
    const digits = q.replace(/\D/g, '');
    return sorted
      .filter((p) => {
        const full = `${p.firstName} ${p.middleName || ''} ${p.lastName}`.toLowerCase();
        const mrd = (p.mrdNumber || '').toLowerCase();
        const mob = (p.mobile || '').replace(/\D/g, '');
        const city = (p.city || '').toLowerCase();
        return (
          full.includes(q) ||
          mrd.includes(q) ||
          city.includes(q) ||
          (digits.length >= 2 && mob.includes(digits))
        );
      })
      .slice(0, 40);
  }, [patients, patientSearch]);

  const handleSelectPatient = useCallback((pid: string) => {
    setManualPatientId(pid);
    setFormError('');
  }, []);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const stagedUrlsRef = useRef<Set<string>>(new Set());

  // Clean up object URLs on unmount
  useEffect(() => {
    const urls = stagedUrlsRef.current;
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
      urls.clear();
    };
  }, []);

  // Archive list & filters state
  const [records, setRecords] = useState<ConsentUploadRecord[]>([]);
  const [stats, setStats] = useState<ConsentUploadStats>(EMPTY_STATS);
  const [totalRecords, setTotalRecords] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loadedQueryKey, setLoadedQueryKey] = useState('');
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [listError, setListError] = useState('');
  const [viewLayout, setViewLayout] = useState<'table' | 'grid'>('table');

  // Archive filter controls
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterPatientId, setFilterPatientId] = useState('ALL');
  const [filterFileKind, setFilterFileKind] = useState<'ALL' | 'IMAGE' | 'PDF'>('ALL');
  const [filterDate, setFilterDate] = useState<string>('');
  const [filterTodayOnly, setFilterTodayOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'patient_asc' | 'title_asc'>('newest');

  // Modals for list actions
  const [previewRecord, setPreviewRecord] = useState<ConsentUploadRecord | null>(null);
  const [editingRecord, setEditingRecord] = useState<ConsentUploadRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ConsentUploadRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Debounce search input (300ms)
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const archiveQueryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set('page', String(currentPage));
    params.set('limit', String(pageSize));
    params.set('sort', sortBy);
    if (debouncedSearch) params.set('search', debouncedSearch);
    if (filterPatientId !== 'ALL') params.set('patientId', filterPatientId);
    if (filterFileKind !== 'ALL') params.set('fileKind', filterFileKind);
    if (filterDate) params.set('date', filterDate);
    else if (filterTodayOnly) params.set('dateFilter', 'TODAY');
    return params.toString();
  }, [
    currentPage,
    pageSize,
    sortBy,
    debouncedSearch,
    filterPatientId,
    filterFileKind,
    filterDate,
    filterTodayOnly,
  ]);

  const currentArchiveKey = `${archiveQueryString}#${refreshNonce}`;
  const loadingList = loadedQueryKey !== currentArchiveKey;

  const triggerReload = useCallback(() => {
    setRefreshNonce((n) => n + 1);
  }, []);

  // Fetch main archive list
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadArchive() {
      try {
        const res = await fetch(`/api/consent-uploads?${archiveQueryString}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        const data = await res.json();
        if (!active) return;
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Could not load uploaded consent forms.');
        }
        setListError('');
        setRecords(Array.isArray(data.records) ? data.records : []);
        setTotalRecords(Number(data.total) || 0);
        setStats(data.stats || EMPTY_STATS);
        setLoadedQueryKey(currentArchiveKey);
      } catch (err: unknown) {
        if (!active || (err instanceof Error && err.name === 'AbortError')) return;
        setListError(
          err instanceof Error
            ? err.message
            : 'Unable to load filed consent records right now.'
        );
        setLoadedQueryKey(currentArchiveKey);
      }
    }

    loadArchive();
    return () => {
      active = false;
      controller.abort();
    };
  }, [archiveQueryString, currentArchiveKey]);

  // Stage incoming files with client-side validation
  const stageFiles = useCallback(
    (incoming: FileList | File[], captureMethod: ConsentCaptureMethod) => {
      setFileError('');
      setFormError('');
      const arr = Array.from(incoming);
      if (arr.length === 0) return;

      const remainingSlots = MAX_FILES_PER_BATCH - stagedFiles.length;
      if (remainingSlots <= 0) {
        setFileError(`You can attach up to ${MAX_FILES_PER_BATCH} files in one upload.`);
        return;
      }

      const toAdd: StagedFileItem[] = [];
      const errors: string[] = [];

      for (const file of arr.slice(0, remainingSlots)) {
        const lowerName = (file.name || '').toLowerCase();
        const ext = lowerName.includes('.') ? `.${lowerName.split('.').pop()}` : '';
        const mime = (file.type || '').toLowerCase();
        const isPdf = mime === 'application/pdf' || ext === '.pdf';
        const isImage =
          ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(mime) ||
          ['.jpg', '.jpeg', '.png', '.webp'].includes(ext);

        if (!isPdf && !isImage) {
          errors.push(`"${file.name}" is not supported. Please choose JPG, PNG, WebP, or PDF.`);
          continue;
        }
        if (file.size === 0) {
          errors.push(`"${file.name}" appears to be empty (0 bytes).`);
          continue;
        }
        const limit = isPdf ? MAX_PDF_BYTES : MAX_IMAGE_BYTES;
        if (file.size > limit) {
          errors.push(
            `"${file.name}" is too large (${formatFileSize(file.size)}). Max ${
              isPdf ? '15 MB for PDF' : '10 MB for images'
            }.`
          );
          continue;
        }

        const previewUrl = URL.createObjectURL(file);
        stagedUrlsRef.current.add(previewUrl);
        toAdd.push({
          localId: `stage-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          file,
          kind: isPdf ? 'PDF' : 'IMAGE',
          extLabel: isPdf
            ? 'PDF'
            : ext === '.png' || mime === 'image/png'
              ? 'PNG'
              : ext === '.webp' || mime === 'image/webp'
                ? 'WEBP'
                : 'JPG',
          previewUrl,
          captureMethod,
        });
      }

      if (arr.length > remainingSlots) {
        errors.push(`Only the first ${remainingSlots} file(s) were added (max ${MAX_FILES_PER_BATCH} per upload).`);
      }

      if (errors.length > 0) {
        setFileError(errors.join(' '));
      }

      if (toAdd.length > 0) {
        setStagedFiles((prev) => [...prev, ...toAdd]);
      }
    },
    [stagedFiles.length]
  );

  const removeStagedFile = (localId: string) => {
    setStagedFiles((prev) => {
      const target = prev.find((f) => f.localId === localId);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        stagedUrlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((f) => f.localId !== localId);
    });
  };

  const moveStagedFile = (index: number, delta: -1 | 1) => {
    setStagedFiles((prev) => {
      const targetIdx = index + delta;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(targetIdx, 0, item);
      return next;
    });
  };

  const rotateStagedImage = async (localId: string) => {
    const target = stagedFiles.find((f) => f.localId === localId);
    if (!target || target.kind !== 'IMAGE' || target.rotating) return;

    setStagedFiles((prev) =>
      prev.map((item) => (item.localId === localId ? { ...item, rotating: true } : item))
    );
    try {
      const rotatedFile = await rotateImageFile90Deg(target.file);
      const nextUrl = URL.createObjectURL(rotatedFile);
      stagedUrlsRef.current.add(nextUrl);
      URL.revokeObjectURL(target.previewUrl);
      stagedUrlsRef.current.delete(target.previewUrl);

      setStagedFiles((prev) =>
        prev.map((item) =>
          item.localId === localId
            ? { ...item, file: rotatedFile, previewUrl: nextUrl, rotating: false }
            : item
        )
      );
    } catch {
      setFileError('Could not rotate this image. Please try another photo.');
      setStagedFiles((prev) =>
        prev.map((item) => (item.localId === localId ? { ...item, rotating: false } : item))
      );
    }
  };

  const handleResetUploadForm = () => {
    stagedFiles.forEach((f) => {
      URL.revokeObjectURL(f.previewUrl);
      stagedUrlsRef.current.delete(f.previewUrl);
    });
    setStagedFiles([]);
    setFileError('');
    setFormError('');
    setConsentDate(getTodayYmd());
    setPatientSearch('');
    setPatientDropdownOpen(false);
  };

  const handleOpenAddModal = () => {
    setFormError('');
    setFileError('');
    setConsentDate(getTodayYmd());
    setAddModalOpen(true);
  };

  // Real upload submission with progress tracking
  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFileError('');
    setSuccessBanner(null);

    if (!selectedPatient) {
      setFormError('Please select a patient first.');
      return;
    }
    if (!consentDate) {
      setFormError('Please select a date.');
      return;
    }
    if (stagedFiles.length === 0) {
      setFileError('Please attach at least one signed image or PDF file.');
      return;
    }

    const fullPatientName = `${selectedPatient.firstName} ${selectedPatient.lastName}`.trim();

    const formData = new FormData();
    formData.append('patientId', selectedPatient.id);
    formData.append('patientName', fullPatientName);
    formData.append('mrdNumber', selectedPatient.mrdNumber);
    if (selectedPatient.mobile) formData.append('patientMobile', selectedPatient.mobile);
    if (activeQueueForSelected?.caseNumber) {
      formData.append('caseNumber', activeQueueForSelected.caseNumber);
    }
    formData.append('signedDate', consentDate);
    formData.append('captureMethod', stagedFiles[0].captureMethod);
    formData.append('uploadedBy', currentUser?.name || 'Reception Desk');

    for (const item of stagedFiles) {
      formData.append('files', item.file, item.file.name);
    }

    setIsUploading(true);
    setUploadProgress(10);

    try {
      const responseData = await new Promise<{
        success: boolean;
        created?: ConsentUploadRecord[];
        error?: string;
      }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/consent-uploads');
        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable && evt.total > 0) {
            const pct = Math.min(95, Math.round((evt.loaded / evt.total) * 100));
            setUploadProgress(pct);
          }
        };
        xhr.onload = () => {
          try {
            const parsed = JSON.parse(xhr.responseText || '{}');
            if (xhr.status >= 200 && xhr.status < 300 && parsed.success) {
              setUploadProgress(100);
              resolve(parsed);
            } else {
              reject(new Error(parsed.error || 'Upload failed. Please check your files and retry.'));
            }
          } catch {
            reject(new Error('Unexpected response while saving consent form.'));
          }
        };
        xhr.onerror = () => reject(new Error('Connection interrupted while uploading. Please retry.'));
        xhr.send(formData);
      });

      const createdCount = responseData.created?.length || stagedFiles.length;
      const msg =
        createdCount === 1
          ? `Signed consent form saved for ${fullPatientName} (${selectedPatient.mrdNumber}) on ${formatDisplayDate(consentDate)}.`
          : `${createdCount} consent form files saved for ${fullPatientName} (${selectedPatient.mrdNumber}) on ${formatDisplayDate(consentDate)}.`;

      setSuccessBanner(msg);
      addNotification({ type: 'success', message: msg });
      handleResetUploadForm();
      setAddModalOpen(false);
      setCurrentPage(1);
      triggerReload();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Unable to upload consent form right now.');
    } finally {
      setIsUploading(false);
      setTimeout(() => setUploadProgress(0), 500);
    }
  };

  // Safe deletion handler
  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/consent-uploads?id=${encodeURIComponent(deleteTarget.id)}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not remove consent record.');
      }
      addNotification({
        type: 'info',
        message: `Removed consent file "${deleteTarget.originalFileName}" for ${deleteTarget.patientName}.`,
      });
      setDeleteTarget(null);
      if (previewRecord?.id === deleteTarget.id) setPreviewRecord(null);
      triggerReload();
    } catch (err: unknown) {
      addNotification({
        type: 'danger',
        message: err instanceof Error ? err.message : 'Unable to delete consent form.',
      });
    } finally {
      setDeleting(false);
    }
  };

  // Quick filter resets & chips
  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    filterPatientId !== 'ALL' ||
    filterFileKind !== 'ALL' ||
    Boolean(filterDate) ||
    filterTodayOnly;

  const clearAllFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setFilterPatientId('ALL');
    setFilterFileKind('ALL');
    setFilterDate('');
    setFilterTodayOnly(false);
    setSortBy('newest');
    setCurrentPage(1);
  };

  const applyKpiFilter = (kind: 'ALL' | 'TODAY' | 'IMAGE' | 'PDF') => {
    setFilterPatientId('ALL');
    setFilterDate('');
    setCurrentPage(1);
    if (kind === 'ALL') {
      setFilterFileKind('ALL');
      setFilterTodayOnly(false);
    } else if (kind === 'TODAY') {
      setFilterFileKind('ALL');
      setFilterTodayOnly(true);
    } else {
      setFilterTodayOnly(false);
      setFilterFileKind(kind);
    }
  };

  return (
    <div className="page-container" style={{ maxWidth: 1440, margin: '0 auto', paddingBottom: 60 }}>
      {/* Page Header with Top-Right "Add Consent Form" Button */}
      <div className="page-header" style={{ flexWrap: 'wrap', marginBottom: 20, alignItems: 'center' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span className="badge badge-orange">Front Desk Records</span>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Click any uploaded form to view full image or PDF
            </span>
          </div>
          <h1 className="page-title" style={{ fontSize: 24, fontWeight: 900 }}>
            Consent Forms
          </h1>
          <p className="page-subtitle">
            All patient signed consent forms with date and instant image or PDF preview.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Link href="/admin/consent-forms" className="btn btn-ghost">
            <FileText size={15} /> Blank Templates
          </Link>
          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={handleOpenAddModal}
            style={{
              background: '#EA580C',
              boxShadow: '0 4px 14px rgba(234, 88, 12, 0.3)',
              fontWeight: 800,
            }}
          >
            <Plus size={17} /> Add Consent Form
          </button>
        </div>
      </div>

      {/* Clickable KPI Strip */}
      <div
        className="stats-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          gap: 16,
          marginBottom: 22,
        }}
      >
        <button
          type="button"
          className="stat-card primary"
          onClick={() => applyKpiFilter('ALL')}
          style={{ textAlign: 'left', cursor: 'pointer', width: '100%' }}
        >
          <div className="stat-icon-wrap" style={{ background: '#EEF0FF', color: '#4F46E5' }}>
            <FileCheck size={21} />
          </div>
          <div className="stat-label">Total Uploaded</div>
          <div className="stat-value" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {stats.total}
          </div>
          <div className="stat-sub">All patient consent forms</div>
        </button>

        <button
          type="button"
          className="stat-card success"
          onClick={() => applyKpiFilter('TODAY')}
          style={{ textAlign: 'left', cursor: 'pointer', width: '100%' }}
        >
          <div className="stat-icon-wrap" style={{ background: '#D1FAE5', color: '#059669' }}>
            <Calendar size={21} />
          </div>
          <div className="stat-label">Uploaded Today</div>
          <div className="stat-value" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {stats.uploadedToday}
          </div>
          <div className="stat-sub">{formatDisplayDate(todayYmd)}</div>
        </button>

        <button
          type="button"
          className="stat-card purple"
          onClick={() => applyKpiFilter('IMAGE')}
          style={{ textAlign: 'left', cursor: 'pointer', width: '100%' }}
        >
          <div className="stat-icon-wrap" style={{ background: '#EDE9FE', color: '#7C3AED' }}>
            <ImageIcon size={21} />
          </div>
          <div className="stat-label">Image Scans</div>
          <div className="stat-value" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {stats.imageCount}
          </div>
          <div className="stat-sub">JPG, PNG &amp; WebP photos</div>
        </button>

        <button
          type="button"
          className="stat-card warning"
          onClick={() => applyKpiFilter('PDF')}
          style={{ textAlign: 'left', cursor: 'pointer', width: '100%' }}
        >
          <div className="stat-icon-wrap" style={{ background: '#FEE2E2', color: '#DC2626' }}>
            <FileText size={21} />
          </div>
          <div className="stat-label">PDF Documents</div>
          <div className="stat-value" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {stats.pdfCount}
          </div>
          <div className="stat-sub">Scanned PDF consent files</div>
        </button>
      </div>

      {/* Success Toast Banner */}
      {successBanner && (
        <div
          role="status"
          style={{
            marginBottom: 20,
            padding: '12px 16px',
            borderRadius: 12,
            background: '#ECFDF5',
            border: '1.5px solid #10B981',
            color: '#065F46',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            fontSize: 13.5,
            fontWeight: 700,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <CheckCircle2 size={18} color="#059669" style={{ flexShrink: 0 }} />
            <span>{successBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
            style={{ background: 'none', border: 'none', color: '#065F46', cursor: 'pointer' }}
            aria-label="Dismiss success notice"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* ============================================================ */}
      {/* FULL-WIDTH PATIENT CONSENT FORMS LIST                        */}
      {/* ============================================================ */}
      <div className="card">
        <div
          className="card-header"
          style={{
            background: '#FAFBFF',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <span className="card-title" style={{ fontSize: 15.5 }}>
              <FileCheck size={17} color="#EA580C" />
              Uploaded Consent Forms ({totalRecords})
            </span>
            <p style={{ fontSize: 12, color: '#64748B', margin: '2px 0 0' }}>
              Click any uploaded form to open the preview modal with zoom, rotate, print, and
              download.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={triggerReload}
              title="Refresh list"
            >
              <RefreshCw size={13} /> Refresh
            </button>

            <div
              style={{
                display: 'inline-flex',
                background: '#F1F5F9',
                borderRadius: 8,
                padding: 3,
                border: '1px solid #E2E8F0',
              }}
            >
              <button
                type="button"
                onClick={() => setViewLayout('table')}
                style={{
                  padding: '5px 10px',
                  borderRadius: 6,
                  border: 'none',
                  background: viewLayout === 'table' ? '#FFFFFF' : 'transparent',
                  color: viewLayout === 'table' ? '#0F172A' : '#64748B',
                  fontWeight: 700,
                  fontSize: 12,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  cursor: 'pointer',
                  boxShadow: viewLayout === 'table' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                <List size={13} /> Table
              </button>
              <button
                type="button"
                onClick={() => setViewLayout('grid')}
                style={{
                  padding: '5px 10px',
                  borderRadius: 6,
                  border: 'none',
                  background: viewLayout === 'grid' ? '#FFFFFF' : 'transparent',
                  color: viewLayout === 'grid' ? '#0F172A' : '#64748B',
                  fontWeight: 700,
                  fontSize: 12,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  cursor: 'pointer',
                  boxShadow: viewLayout === 'grid' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                <LayoutGrid size={13} /> Cards
              </button>
            </div>
          </div>
        </div>

        {/* Filter & Search Toolbar */}
        <div className="filters-bar" style={{ gap: 10 }}>
          <div className="consent-archive-search">
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#64748B',
                pointerEvents: 'none',
              }}
            />
            <input
              id="consent-archive-search"
              name="consentArchiveSearch"
              type="text"
              className="form-input"
              style={{ paddingLeft: 36 }}
              placeholder="Search patient name, MRD #, or file name..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              aria-label="Search uploaded consent forms"
            />
          </div>

          <select
            id="consent-archive-patient"
            name="consentArchivePatient"
            className="form-select"
            style={{ width: 'auto', minWidth: 165 }}
            value={filterPatientId}
            onChange={(e) => {
              setFilterPatientId(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="Filter by patient"
          >
            <option value="ALL">All Patients</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.firstName} {p.lastName} ({p.mrdNumber})
              </option>
            ))}
          </select>

          <input
            id="consent-archive-date"
            name="consentArchiveDate"
            type="date"
            className="form-input"
            style={{ width: 'auto', minWidth: 150 }}
            value={filterDate}
            onChange={(e) => {
              setFilterDate(e.target.value);
              setFilterTodayOnly(false);
              setCurrentPage(1);
            }}
            aria-label="Filter by consent date"
            title="Filter by consent date"
          />

          <div style={{ display: 'flex', gap: 4 }}>
            {(
              [
                { key: 'ALL', label: 'All Files' },
                { key: 'IMAGE', label: 'Images' },
                { key: 'PDF', label: 'PDF' },
              ] as const
            ).map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => {
                  setFilterFileKind(chip.key);
                  setCurrentPage(1);
                }}
                className={`badge ${filterFileKind === chip.key ? 'badge-primary' : 'badge-muted'}`}
                style={{ cursor: 'pointer', padding: '7px 12px', fontSize: 12, border: 'none' }}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <select
            id="consent-archive-sort"
            name="consentArchiveSort"
            className="form-select"
            style={{ width: 'auto', minWidth: 145 }}
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as typeof sortBy);
              setCurrentPage(1);
            }}
            aria-label="Sort consent forms"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="patient_asc">Patient A–Z</option>
            <option value="title_asc">File Name A–Z</option>
          </select>
        </div>

        {/* Active Filter Chips */}
        {hasActiveFilters && (
          <div
            style={{
              padding: '10px 20px',
              background: '#F8FAFC',
              borderBottom: '1px solid #E2E8F0',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              flexWrap: 'wrap',
              fontSize: 12,
            }}
          >
            <span style={{ color: '#64748B', fontWeight: 600 }}>Active filters:</span>
            {debouncedSearch && (
              <span className="badge badge-primary" style={{ gap: 6 }}>
                Search: &ldquo;{debouncedSearch}&rdquo;
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setDebouncedSearch('');
                  }}
                  style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}
                  aria-label="Remove search filter"
                >
                  &times;
                </button>
              </span>
            )}
            {filterPatientId !== 'ALL' && (
              <span className="badge badge-primary" style={{ gap: 6 }}>
                Patient:{' '}
                {(() => {
                  const p = patients.find((x) => x.id === filterPatientId);
                  return p ? `${p.firstName} ${p.lastName}` : filterPatientId;
                })()}
                <button
                  type="button"
                  onClick={() => setFilterPatientId('ALL')}
                  style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}
                  aria-label="Remove patient filter"
                >
                  &times;
                </button>
              </span>
            )}
            {filterDate && (
              <span className="badge badge-primary" style={{ gap: 6 }}>
                Date: {formatDisplayDate(filterDate)}
                <button
                  type="button"
                  onClick={() => setFilterDate('')}
                  style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}
                  aria-label="Remove date filter"
                >
                  &times;
                </button>
              </span>
            )}
            {filterTodayOnly && !filterDate && (
              <span className="badge badge-primary" style={{ gap: 6 }}>
                Date: Uploaded Today
                <button
                  type="button"
                  onClick={() => setFilterTodayOnly(false)}
                  style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}
                  aria-label="Remove today filter"
                >
                  &times;
                </button>
              </span>
            )}
            {filterFileKind !== 'ALL' && (
              <span className="badge badge-primary" style={{ gap: 6 }}>
                Format: {filterFileKind}
                <button
                  type="button"
                  onClick={() => setFilterFileKind('ALL')}
                  style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}
                  aria-label="Remove format filter"
                >
                  &times;
                </button>
              </span>
            )}
            <button
              type="button"
              onClick={clearAllFilters}
              style={{
                background: 'none',
                border: 'none',
                color: '#EA580C',
                fontWeight: 700,
                cursor: 'pointer',
                marginLeft: 4,
              }}
            >
              Clear all
            </button>
          </div>
        )}

        {/* List Content: 4 Mandatory UI States */}
        {loadingList ? (
          <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                style={{
                  height: 58,
                  borderRadius: 10,
                  background: 'linear-gradient(90deg, #F1F5F9 25%, #E2E8F0 50%, #F1F5F9 75%)',
                  backgroundSize: '200% 100%',
                }}
              />
            ))}
          </div>
        ) : listError ? (
          <div style={{ padding: '44px 20px', textAlign: 'center' }}>
            <AlertCircle size={36} color="#DC2626" style={{ margin: '0 auto 10px' }} />
            <div style={{ fontWeight: 800, fontSize: 15, color: '#0F172A' }}>
              Couldn&apos;t load uploaded consent forms right now
            </div>
            <p style={{ fontSize: 13, color: '#64748B', marginTop: 4 }}>{listError}</p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ marginTop: 14 }}
              onClick={triggerReload}
            >
              <RefreshCw size={14} /> Retry
            </button>
          </div>
        ) : records.length === 0 ? (
          <div style={{ padding: '52px 20px', textAlign: 'center' }}>
            <div
              style={{
                width: 60,
                height: 60,
                borderRadius: 16,
                background: '#FFF7ED',
                border: '1px solid #FED7AA',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 14px',
                color: '#EA580C',
              }}
            >
              <FileText size={28} />
            </div>
            <div style={{ fontWeight: 800, fontSize: 16, color: '#0F172A' }}>
              {hasActiveFilters
                ? 'No consent forms match your current filters'
                : 'No consent forms uploaded yet'}
            </div>
            <p style={{ fontSize: 13, color: '#64748B', maxWidth: 420, margin: '6px auto 18px' }}>
              {hasActiveFilters
                ? 'Try clearing a filter or choosing another date to see all filed consent forms.'
                : 'Click "Add Consent Form" to select a patient, confirm the date, and upload a scanned image or PDF.'}
            </p>
            {hasActiveFilters ? (
              <button type="button" className="btn btn-outline btn-sm" onClick={clearAllFilters}>
                Clear All Filters
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleOpenAddModal}
                style={{ background: '#EA580C' }}
              >
                <Plus size={16} /> Add Consent Form
              </button>
            )}
          </div>
        ) : viewLayout === 'table' ? (
          <div className="table-container" style={{ border: 'none', borderRadius: 0, boxShadow: 'none' }}>
            <table style={{ minWidth: 720 }}>
              <thead>
                <tr>
                  <th>Patient Name</th>
                  <th>Date</th>
                  <th>Uploaded Form (Click to View)</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {records.map((rec) => (
                  <tr key={rec.id}>
                    {/* Col 1: Patient Name & MRD */}
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: '50%',
                            background: 'linear-gradient(135deg, #6366F1, #3B82F6)',
                            color: '#FFFFFF',
                            fontWeight: 800,
                            fontSize: 12.5,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {rec.patientName
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((s) => s[0]?.toUpperCase() || '')
                            .join('') || 'P'}
                        </div>
                        <div>
                          <Link
                            href={`/reception/patients/${rec.patientId}#consent`}
                            style={{ fontWeight: 800, color: '#0F172A', fontSize: 13.5 }}
                          >
                            {rec.patientName}
                          </Link>
                          <div style={{ fontSize: 11.5, color: '#4F46E5', fontFamily: 'monospace', fontWeight: 700 }}>
                            {rec.mrdNumber}
                            {rec.patientMobile ? (
                              <span style={{ color: '#64748B', fontFamily: 'inherit', fontWeight: 500 }}>
                                {' '}
                                &bull; {rec.patientMobile}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Col 2: Date */}
                    <td>
                      <div
                        style={{
                          fontWeight: 800,
                          fontSize: 13.5,
                          color: '#0F172A',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {formatDisplayDate(rec.signedDate)}
                      </div>
                      <div style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>
                        Uploaded {formatDisplayDateTime(rec.uploadedAt)}
                      </div>
                    </td>

                    {/* Col 3: Clickable Uploaded Form (Opens Preview Modal) */}
                    <td>
                      <button
                        type="button"
                        onClick={() => setPreviewRecord(rec)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 11,
                          padding: '6px 12px 6px 6px',
                          borderRadius: 10,
                          border: '1px solid #E2E8F0',
                          background: '#F8FAFC',
                          cursor: 'pointer',
                          textAlign: 'left',
                          maxWidth: '100%',
                          transition: 'all 0.15s ease',
                        }}
                        className="hover:border-orange-300 hover:bg-orange-50/40"
                        title="Click to open and preview this consent form"
                      >
                        <div
                          style={{
                            width: 42,
                            height: 42,
                            borderRadius: 8,
                            overflow: 'hidden',
                            border: '1px solid #E2E8F0',
                            background: rec.fileKind === 'PDF' ? '#FEF2F2' : '#FFFFFF',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {rec.fileKind === 'IMAGE' ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={rec.fileUrl}
                              alt={rec.title || rec.originalFileName}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          ) : (
                            <div style={{ textAlign: 'center', color: '#DC2626' }}>
                              <FileText size={17} style={{ margin: '0 auto' }} />
                              <div style={{ fontSize: 8.5, fontWeight: 900 }}>PDF</div>
                            </div>
                          )}
                        </div>

                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontWeight: 700,
                              fontSize: 13,
                              color: '#0F172A',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              flexWrap: 'wrap',
                            }}
                          >
                            <span>{rec.title || rec.originalFileName}</span>
                            <span
                              className={`badge ${
                                rec.fileKind === 'PDF' ? 'badge-danger' : 'badge-info'
                              }`}
                              style={{ fontSize: 10, padding: '1px 7px' }}
                            >
                              {rec.fileExt.toUpperCase()}
                            </span>
                          </div>
                          <div
                            style={{
                              fontSize: 11.5,
                              color: '#64748B',
                              marginTop: 2,
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                            }}
                          >
                            <span>{rec.originalFileName}</span>
                            <span>&bull;</span>
                            <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                              {formatFileSize(rec.fileSizeBytes)}
                            </span>
                            <span style={{ color: '#EA580C', fontWeight: 700 }}>
                              &bull; Click to view
                            </span>
                          </div>
                        </div>
                      </button>
                    </td>

                    {/* Col 4: Actions */}
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 5, justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setPreviewRecord(rec)}
                          title="View consent form"
                        >
                          <Eye size={14} /> View
                        </button>

                        <a
                          href={rec.downloadUrl}
                          download={rec.originalFileName}
                          className="btn btn-ghost btn-icon"
                          title="Download file"
                          aria-label={`Download ${rec.originalFileName}`}
                        >
                          <Download size={14} />
                        </a>

                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          onClick={() => setEditingRecord(rec)}
                          title="Edit date or file label"
                          aria-label={`Edit ${rec.originalFileName}`}
                        >
                          <Edit3 size={14} />
                        </button>

                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          onClick={() => setDeleteTarget(rec)}
                          title="Delete consent file"
                          aria-label={`Delete ${rec.originalFileName}`}
                          style={{ color: '#DC2626' }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          /* Card Grid View */
          <div
            style={{
              padding: 20,
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 275px), 1fr))',
              gap: 16,
            }}
          >
            {records.map((rec) => (
              <div
                key={rec.id}
                style={{
                  border: '1px solid #E2E8F0',
                  borderRadius: 12,
                  overflow: 'hidden',
                  background: '#FFFFFF',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <button
                  type="button"
                  onClick={() => setPreviewRecord(rec)}
                  style={{
                    height: 165,
                    width: '100%',
                    border: 'none',
                    padding: 0,
                    background: rec.fileKind === 'PDF' ? '#FEF2F2' : '#F1F5F9',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    position: 'relative',
                    cursor: 'pointer',
                    overflow: 'hidden',
                  }}
                >
                  {rec.fileKind === 'IMAGE' ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={rec.fileUrl}
                      alt={rec.title || rec.originalFileName}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <div style={{ textAlign: 'center', color: '#DC2626' }}>
                      <FileText size={40} style={{ margin: '0 auto 6px' }} />
                      <div style={{ fontSize: 12, fontWeight: 800 }}>PDF Document</div>
                      <div style={{ fontSize: 11, color: '#991B1B' }}>
                        {formatFileSize(rec.fileSizeBytes)}
                      </div>
                    </div>
                  )}
                  <span
                    className={`badge ${rec.fileKind === 'PDF' ? 'badge-danger' : 'badge-info'}`}
                    style={{ position: 'absolute', top: 10, left: 10, fontSize: 10 }}
                  >
                    {rec.fileExt.toUpperCase()}
                  </span>
                  <span
                    className="badge badge-muted"
                    style={{
                      position: 'absolute',
                      top: 10,
                      right: 10,
                      fontSize: 10,
                      background: 'rgba(255,255,255,0.92)',
                      color: '#0F172A',
                    }}
                  >
                    {formatDisplayDate(rec.signedDate)}
                  </span>
                </button>

                <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 5, flex: 1 }}>
                  <div style={{ fontWeight: 800, fontSize: 14, color: '#0F172A' }}>
                    <Link href={`/reception/patients/${rec.patientId}#consent`}>
                      {rec.patientName}
                    </Link>
                  </div>
                  <div style={{ fontSize: 11.5, color: '#4F46E5', fontFamily: 'monospace', fontWeight: 700 }}>
                    {rec.mrdNumber}
                  </div>
                  <div style={{ fontSize: 12.5, color: '#334155', fontWeight: 600, marginTop: 2 }}>
                    {rec.title || rec.originalFileName}
                  </div>
                  <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 'auto', paddingTop: 4 }}>
                    {formatFileSize(rec.fileSizeBytes)} &bull; Uploaded{' '}
                    {formatDisplayDateTime(rec.uploadedAt)}
                  </div>
                </div>

                <div
                  style={{
                    padding: '10px 14px',
                    borderTop: '1px solid #F1F5F9',
                    background: '#F8FAFC',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setPreviewRecord(rec)}
                  >
                    <Eye size={13} /> View Form
                  </button>
                  <div style={{ display: 'flex', gap: 5 }}>
                    <a
                      href={rec.downloadUrl}
                      download={rec.originalFileName}
                      className="btn btn-ghost btn-icon"
                      title="Download"
                      aria-label={`Download ${rec.originalFileName}`}
                    >
                      <Download size={13} />
                    </a>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      onClick={() => setEditingRecord(rec)}
                      title="Edit date"
                      aria-label={`Edit ${rec.originalFileName}`}
                    >
                      <Edit3 size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      onClick={() => setDeleteTarget(rec)}
                      title="Delete"
                      aria-label={`Delete ${rec.originalFileName}`}
                      style={{ color: '#DC2626' }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Server-Side Pagination */}
        {!loadingList && totalRecords > 0 && (
          <Pagination
            currentPage={currentPage}
            totalItems={totalRecords}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setCurrentPage(1);
            }}
            pageSizeOptions={[10, 20, 50]}
          />
        )}
      </div>

      {/* ============================================================ */}
      {/* ADD CONSENT FORM MODAL (Opened by Top-Right Button)          */}
      {/* ============================================================ */}
      {addModalOpen && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Upload Signed Consent Form"
          onClick={() => {
            if (!isUploading) {
              setAddModalOpen(false);
              setPatientDropdownOpen(false);
            }
          }}
        >
          <div
            className="modal modal-lg"
            style={{
              maxWidth: 760,
              width: '96vw',
              maxHeight: '92vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div
              className="modal-header"
              style={{ padding: '16px 22px', background: '#FAFBFF', flexShrink: 0 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 9,
                    background: '#FFF7ED',
                    color: '#EA580C',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Upload size={18} />
                </div>
                <div>
                  <h2 className="modal-title" style={{ margin: 0, fontSize: 16.5, fontWeight: 800 }}>
                    Upload Signed Consent Form
                  </h2>
                  <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748B' }}>
                    Step 1: Select patient &bull; Step 2: Select date &bull; Step 3: Upload image or
                    PDF
                  </p>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-ghost btn-icon"
                disabled={isUploading}
                onClick={() => {
                  setAddModalOpen(false);
                  setPatientDropdownOpen(false);
                }}
                aria-label="Close upload consent modal"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Form Body */}
            <form
              onSubmit={handleUploadSubmit}
              style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}
            >
              <div
                className="modal-body"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 18,
                  overflowY: 'auto',
                  flex: 1,
                }}
              >
                {formError && (
                  <div
                    role="alert"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 9,
                      padding: '10px 14px',
                      borderRadius: 10,
                      background: '#FEF2F2',
                      border: '1px solid #FECACA',
                      color: '#991B1B',
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                  >
                    <AlertCircle size={16} style={{ flexShrink: 0 }} />
                    <span>{formError}</span>
                  </div>
                )}

                {/* STEP 1: SELECT PATIENT */}
                <div
                  style={{
                    padding: 16,
                    borderRadius: 12,
                    background: '#F8FAFC',
                    border: '1px solid #E2E8F0',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <label
                      htmlFor="consent-patient-search"
                      className="form-label required"
                      style={{ fontSize: 13, fontWeight: 800, color: '#0F172A', margin: 0 }}
                    >
                      1. Select Patient
                    </label>
                    <span style={{ fontSize: 11.5, color: '#64748B' }}>
                      {patients.length} registered {patients.length === 1 ? 'patient' : 'patients'}
                    </span>
                  </div>

                  {/* Searchable Combobox */}
                  <div ref={patientPickerRef} style={{ position: 'relative' }}>
                    <div className="search-input-wrap">
                      <Search
                        size={15}
                        className="search-icon"
                        style={{
                          position: 'absolute',
                          left: 12,
                          top: '50%',
                          transform: 'translateY(-50%)',
                          color: '#64748B',
                          pointerEvents: 'none',
                        }}
                      />
                      <input
                        id="consent-patient-search"
                        type="text"
                        role="combobox"
                        aria-controls="consent-patient-listbox"
                        className="form-input"
                        style={{ paddingLeft: 36, paddingRight: 36, background: '#FFFFFF' }}
                        placeholder="Search patient by name, MRD number, mobile, or click to browse..."
                        value={patientSearch}
                        onFocus={() => setPatientDropdownOpen(true)}
                        onChange={(e) => {
                          setPatientSearch(e.target.value);
                          setPatientDropdownOpen(true);
                        }}
                        aria-expanded={patientDropdownOpen}
                        aria-autocomplete="list"
                      />
                      {(patientSearch || selectedPatient) && (
                        <button
                          type="button"
                          onClick={() => {
                            setPatientSearch('');
                            if (!patientSearch) {
                              handleSelectPatient('');
                            }
                            setPatientDropdownOpen(true);
                          }}
                          aria-label="Clear patient selection"
                          style={{
                            position: 'absolute',
                            right: 10,
                            top: '50%',
                            transform: 'translateY(-50%)',
                            background: 'none',
                            border: 'none',
                            color: '#64748B',
                            cursor: 'pointer',
                            padding: 2,
                          }}
                        >
                          <X size={15} />
                        </button>
                      )}
                    </div>

                    {patientDropdownOpen && (
                      <div
                        id="consent-patient-listbox"
                        role="listbox"
                        aria-label="Patient list"
                        style={{
                          position: 'absolute',
                          top: 'calc(100% + 6px)',
                          left: 0,
                          right: 0,
                          maxHeight: 240,
                          overflowY: 'auto',
                          background: '#FFFFFF',
                          border: '1px solid #CBD5E1',
                          borderRadius: 10,
                          boxShadow: '0 14px 32px rgba(15, 23, 42, 0.14)',
                          zIndex: 60,
                          padding: 6,
                        }}
                      >
                        {filteredPatientsForPicker.length === 0 ? (
                          <div style={{ padding: '16px 12px', textAlign: 'center', fontSize: 12.5, color: '#64748B' }}>
                            <div style={{ fontWeight: 700, color: '#334155', marginBottom: 4 }}>
                              {patients.length === 0
                                ? 'No patients registered yet'
                                : `No patient matches "${patientSearch}"`}
                            </div>
                            <Link
                              href="/reception/register"
                              className="btn btn-primary btn-sm"
                              style={{ marginTop: 6 }}
                            >
                              <UserPlus size={13} /> Register New Patient
                            </Link>
                          </div>
                        ) : (
                          filteredPatientsForPicker.map((p) => {
                            const isPicked = p.id === selectedPatientId;
                            const qInfo = queueByPatientId.get(p.id);
                            return (
                              <button
                                key={p.id}
                                type="button"
                                role="option"
                                aria-selected={isPicked}
                                onClick={() => {
                                  handleSelectPatient(p.id);
                                  setPatientSearch('');
                                  setPatientDropdownOpen(false);
                                }}
                                style={{
                                  width: '100%',
                                  textAlign: 'left',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: 10,
                                  padding: '8px 10px',
                                  borderRadius: 8,
                                  border: 'none',
                                  background: isPicked ? '#FFF7ED' : 'transparent',
                                  cursor: 'pointer',
                                }}
                                className="hover:bg-slate-50"
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                                  <div
                                    style={{
                                      width: 30,
                                      height: 30,
                                      borderRadius: '50%',
                                      background:
                                        p.gender === 'F'
                                          ? 'linear-gradient(135deg, #EC4899, #F43F5E)'
                                          : 'linear-gradient(135deg, #6366F1, #3B82F6)',
                                      color: '#FFFFFF',
                                      fontWeight: 800,
                                      fontSize: 11.5,
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      flexShrink: 0,
                                    }}
                                  >
                                    {(p.firstName?.[0] || 'P').toUpperCase()}
                                    {(p.lastName?.[0] || '').toUpperCase()}
                                  </div>
                                  <div style={{ minWidth: 0 }}>
                                    <div
                                      style={{
                                        fontWeight: 700,
                                        fontSize: 13,
                                        color: isPicked ? '#C2410C' : '#0F172A',
                                      }}
                                    >
                                      {p.firstName} {p.lastName}
                                    </div>
                                    <div style={{ fontSize: 11.5, color: '#64748B' }}>
                                      <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#4F46E5' }}>
                                        {p.mrdNumber}
                                      </span>{' '}
                                      &bull; {p.mobile} &bull; {p.age}Y/{p.gender}
                                    </div>
                                  </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                                  {qInfo && (
                                    <span className="badge badge-orange" style={{ fontSize: 10.5 }}>
                                      {qInfo.tokenDisplay}
                                    </span>
                                  )}
                                  {isPicked && <CheckCircle2 size={16} color="#EA580C" />}
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>

                  {/* Direct Dropdown Fallback */}
                  <div>
                    <label htmlFor="consent-patient-select" className="form-label" style={{ display: 'block', marginBottom: 4 }}>
                      Or choose patient from dropdown
                    </label>
                    <select
                      id="consent-patient-select"
                      className="form-select"
                      style={{ background: '#FFFFFF', fontSize: 13 }}
                      value={selectedPatientId}
                      onChange={(e) => handleSelectPatient(e.target.value)}
                    >
                      <option value="">— Select registered patient from list —</option>
                      {patients.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.firstName} {p.lastName} ({p.mrdNumber}) • {p.mobile}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Selected Patient Compact Confirmation Strip */}
                  {selectedPatient && (
                    <div
                      style={{
                        padding: '9px 12px',
                        borderRadius: 9,
                        background: '#FFFFFF',
                        border: '1px solid #FED7AA',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        flexWrap: 'wrap',
                        fontSize: 12.5,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                        <CheckCircle2 size={16} color="#059669" />
                        <span>
                          <strong>
                            {selectedPatient.firstName} {selectedPatient.lastName}
                          </strong>{' '}
                          <span style={{ fontFamily: 'monospace', color: '#4F46E5', fontWeight: 700 }}>
                            ({selectedPatient.mrdNumber})
                          </span>{' '}
                          &bull; {selectedPatient.mobile} &bull; {selectedPatient.age}Y/
                          {selectedPatient.gender}
                        </span>
                      </div>
                      {activeQueueForSelected && (
                        <span className="badge badge-orange">
                          Token {activeQueueForSelected.tokenDisplay}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Quick Pick: Today's Checked-In Patients */}
                  {quickPickPatients.length > 0 && (
                    <div>
                      <div
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          color: '#64748B',
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          marginBottom: 6,
                        }}
                      >
                        Quick Pick — Today&apos;s OPD Queue
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {quickPickPatients.map(({ patient: qp, token }) => {
                          const active = qp.id === selectedPatientId;
                          return (
                            <button
                              key={qp.id}
                              type="button"
                              onClick={() => handleSelectPatient(qp.id)}
                              style={{
                                padding: '5px 10px',
                                borderRadius: 999,
                                border: active ? '1.5px solid #EA580C' : '1px solid #CBD5E1',
                                background: active ? '#FFF7ED' : '#FFFFFF',
                                color: active ? '#C2410C' : '#334155',
                                fontSize: 12,
                                fontWeight: active ? 700 : 600,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                cursor: 'pointer',
                              }}
                            >
                              <span
                                style={{
                                  fontFamily: 'monospace',
                                  fontSize: 10.5,
                                  fontWeight: 800,
                                  padding: '1px 5px',
                                  borderRadius: 4,
                                  background: active ? '#EA580C' : '#F1F5F9',
                                  color: active ? '#FFFFFF' : '#475569',
                                }}
                              >
                                {token}
                              </span>
                              <span>
                                {qp.firstName} {qp.lastName}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* STEP 2: DATE (Default Today + Selectable) */}
                <div
                  style={{
                    padding: 16,
                    borderRadius: 12,
                    background: '#F8FAFC',
                    border: '1px solid #E2E8F0',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <label
                      htmlFor="consent-date-input"
                      className="form-label required"
                      style={{ fontSize: 13, fontWeight: 800, color: '#0F172A', margin: 0 }}
                    >
                      2. Date
                    </label>
                    <span style={{ fontSize: 11.5, color: '#64748B' }}>
                      Defaults to today ({formatDisplayDate(todayYmd)}) &bull; Select any date if
                      needed
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div style={{ flex: '1 1 200px', maxWidth: 260 }}>
                      <input
                        id="consent-date-input"
                        type="date"
                        className="form-input"
                        style={{ background: '#FFFFFF', fontWeight: 600 }}
                        value={consentDate}
                        onChange={(e) => {
                          setConsentDate(e.target.value);
                          setFormError('');
                        }}
                        required
                      />
                    </div>

                    {consentDate !== todayYmd ? (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ background: '#FFFFFF' }}
                        onClick={() => setConsentDate(todayYmd)}
                      >
                        <Calendar size={13} /> Set to Today
                      </button>
                    ) : (
                      <span className="badge badge-success" style={{ padding: '5px 10px' }}>
                        Today ({formatDisplayDate(todayYmd)})
                      </span>
                    )}
                  </div>
                </div>

                {/* STEP 3: FILE UPLOAD — IMAGE OR PDF + ALL OPTIONS */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <span
                      className="form-label required"
                      style={{ fontSize: 13, fontWeight: 800, color: '#0F172A' }}
                    >
                      3. Upload Signed Consent (Image or PDF)
                    </span>
                    <span style={{ fontSize: 11.5, color: '#64748B' }}>
                      Up to {MAX_FILES_PER_BATCH} pages &bull; Images &le; 10 MB &bull; PDF &le; 15
                      MB
                    </span>
                  </div>

                  {/* Hidden file input (supports JPG, PNG, WebP images and PDF) */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept={[...ACCEPTED_MIME_TYPES, ...ACCEPTED_FILE_EXTENSIONS].join(',')}
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      if (e.target.files) stageFiles(e.target.files, 'FILE_UPLOAD');
                      e.target.value = '';
                    }}
                  />

                  {/* Drag & Drop Target */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setIsDragging(true);
                    }}
                    onDragLeave={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setIsDragging(false);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setIsDragging(false);
                      if (e.dataTransfer.files?.length) {
                        stageFiles(e.dataTransfer.files, 'DRAG_DROP');
                      }
                    }}
                    style={{
                      border: `2px dashed ${isDragging ? '#EA580C' : '#CBD5E1'}`,
                      borderRadius: 14,
                      padding: '22px 16px',
                      textAlign: 'center',
                      background: isDragging ? '#FFF7ED' : '#F8FAFC',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 11,
                        background: isDragging ? '#EA580C' : '#FFFFFF',
                        color: isDragging ? '#FFFFFF' : '#EA580C',
                        border: '1px solid #FED7AA',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 10px',
                        boxShadow: '0 2px 8px rgba(234, 88, 12, 0.1)',
                      }}
                    >
                      <Upload size={20} />
                    </div>

                    <div style={{ fontWeight: 800, fontSize: 14, color: '#0F172A' }}>
                      Drag &amp; drop signed consent images or PDF files here
                    </div>
                    <div style={{ fontSize: 12, color: '#64748B', marginTop: 4, marginBottom: 14 }}>
                      Supports JPG, PNG, WebP photos and single or multi-page PDF documents
                    </div>

                    {/* 2 Simple Upload Options: Camera & Upload */}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'center',
                        alignItems: 'center',
                        gap: 10,
                        flexWrap: 'wrap',
                      }}
                    >
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Upload size={15} /> Upload
                      </button>

                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ background: '#FFF7ED', borderColor: '#FDBA74', color: '#C2410C' }}
                        onClick={() => setCameraModalOpen(true)}
                      >
                        <Camera size={15} /> Camera
                      </button>
                    </div>
                  </div>

                  {fileError && (
                    <div
                      role="alert"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '9px 12px',
                        borderRadius: 8,
                        background: '#FEF2F2',
                        border: '1px solid #FECACA',
                        color: '#991B1B',
                        fontSize: 12.5,
                        fontWeight: 600,
                      }}
                    >
                      <AlertCircle size={15} style={{ flexShrink: 0 }} />
                      <span>{fileError}</span>
                    </div>
                  )}

                  {/* Staged Files Pre-Upload Queue */}
                  {stagedFiles.length > 0 && (
                    <div
                      style={{
                        border: '1px solid #E2E8F0',
                        borderRadius: 12,
                        background: '#FFFFFF',
                        padding: 12,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          fontSize: 12,
                          fontWeight: 700,
                          color: '#334155',
                        }}
                      >
                        <span>
                          Attached Files ({stagedFiles.length}/{MAX_FILES_PER_BATCH}) — Preview or
                          rotate sideways photos before saving
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            stagedFiles.forEach((f) => {
                              URL.revokeObjectURL(f.previewUrl);
                              stagedUrlsRef.current.delete(f.previewUrl);
                            });
                            setStagedFiles([]);
                          }}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#DC2626',
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          Clear all
                        </button>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {stagedFiles.map((item, idx) => (
                          <div
                            key={item.localId}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 12,
                              padding: 10,
                              borderRadius: 10,
                              border: '1px solid #E2E8F0',
                              background: '#F8FAFC',
                              flexWrap: 'wrap',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
                              {item.kind === 'IMAGE' ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={item.previewUrl}
                                  alt={item.file.name}
                                  onClick={() => setStagedPreviewItem(item)}
                                  style={{
                                    width: 48,
                                    height: 48,
                                    objectFit: 'cover',
                                    borderRadius: 8,
                                    border: '1px solid #CBD5E1',
                                    cursor: 'pointer',
                                    flexShrink: 0,
                                    background: '#FFFFFF',
                                  }}
                                />
                              ) : (
                                <div
                                  onClick={() => setStagedPreviewItem(item)}
                                  style={{
                                    width: 48,
                                    height: 48,
                                    borderRadius: 8,
                                    background: '#FEF2F2',
                                    border: '1px solid #FECACA',
                                    color: '#DC2626',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: 'pointer',
                                    flexShrink: 0,
                                  }}
                                >
                                  <FileText size={18} />
                                  <span style={{ fontSize: 9, fontWeight: 800 }}>PDF</span>
                                </div>
                              )}

                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div
                                  style={{
                                    fontWeight: 700,
                                    fontSize: 13,
                                    color: '#0F172A',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {stagedFiles.length > 1 ? `Page ${idx + 1}: ` : ''}
                                  {item.file.name}
                                </div>
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    marginTop: 3,
                                    flexWrap: 'wrap',
                                  }}
                                >
                                  <span
                                    className={`badge ${
                                      item.kind === 'PDF' ? 'badge-danger' : 'badge-info'
                                    }`}
                                    style={{ fontSize: 10 }}
                                  >
                                    {item.extLabel}
                                  </span>
                                  <span style={{ fontSize: 11.5, color: '#64748B', fontVariantNumeric: 'tabular-nums' }}>
                                    {formatFileSize(item.file.size)}
                                  </span>
                                  {item.captureMethod === 'CAMERA_SCAN' && (
                                    <span className="badge badge-orange" style={{ fontSize: 10 }}>
                                      Camera Scan
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                              {stagedFiles.length > 1 && (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-icon"
                                    disabled={idx === 0}
                                    onClick={() => moveStagedFile(idx, -1)}
                                    title="Move page up"
                                    aria-label="Move page up"
                                  >
                                    <ArrowUp size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-icon"
                                    disabled={idx === stagedFiles.length - 1}
                                    onClick={() => moveStagedFile(idx, 1)}
                                    title="Move page down"
                                    aria-label="Move page down"
                                  >
                                    <ArrowDown size={13} />
                                  </button>
                                </>
                              )}

                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => setStagedPreviewItem(item)}
                                title="Preview before upload"
                              >
                                <Eye size={13} /> Preview
                              </button>

                              {item.kind === 'IMAGE' && (
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  disabled={item.rotating}
                                  onClick={() => rotateStagedImage(item.localId)}
                                  title="Rotate photo 90 degrees clockwise"
                                >
                                  <RotateCw size={13} /> {item.rotating ? 'Rotating...' : 'Rotate'}
                                </button>
                              )}

                              <button
                                type="button"
                                className="btn btn-ghost btn-icon"
                                onClick={() => removeStagedFile(item.localId)}
                                title="Remove file"
                                aria-label={`Remove ${item.file.name}`}
                                style={{ color: '#DC2626' }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Upload Progress Bar */}
                  {isUploading && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: 12,
                          fontWeight: 700,
                          color: '#4F46E5',
                        }}
                      >
                        <span>Uploading signed consent form...</span>
                        <span style={{ fontVariantNumeric: 'tabular-nums' }}>{uploadProgress}%</span>
                      </div>
                      <div
                        style={{
                          height: 8,
                          borderRadius: 999,
                          background: '#E2E8F0',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${uploadProgress}%`,
                            height: '100%',
                            background: 'linear-gradient(90deg, #6366F1, #EA580C)',
                            transition: 'width 0.15s ease',
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Modal Footer */}
              <div
                className="modal-footer"
                style={{
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  background: '#FAFBFF',
                  flexShrink: 0,
                }}
              >
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={isUploading}
                  onClick={handleResetUploadForm}
                >
                  Reset Form
                </button>

                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={isUploading}
                    onClick={() => {
                      setAddModalOpen(false);
                      setPatientDropdownOpen(false);
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={isUploading || !selectedPatient || !consentDate || stagedFiles.length === 0}
                    style={{
                      background: '#EA580C',
                      boxShadow: '0 4px 14px rgba(234, 88, 12, 0.3)',
                      opacity:
                        isUploading || !selectedPatient || !consentDate || stagedFiles.length === 0
                          ? 0.65
                          : 1,
                    }}
                  >
                    <Upload size={15} />
                    {isUploading
                      ? 'Saving to Patient Chart...'
                      : stagedFiles.length > 1
                        ? `Upload ${stagedFiles.length} Files to Patient Chart`
                        : 'Upload & Save Consent Form'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Camera Capture Modal (stacks above Add Consent modal) */}
      <CameraCaptureModal
        open={cameraModalOpen}
        onClose={() => setCameraModalOpen(false)}
        onCapture={(file) => stageFiles([file], 'CAMERA_SCAN')}
        onFallbackFilePick={() => fileInputRef.current?.click()}
      />

      {/* Staged Pre-Upload Quick Preview Modal (stacks above Add Consent modal) */}
      {stagedPreviewItem && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`Preview staged file: ${stagedPreviewItem.file.name}`}
          style={{ zIndex: 1100 }}
          onClick={() => setStagedPreviewItem(null)}
        >
          <div
            className="modal modal-lg"
            style={{ overflow: 'hidden' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header" style={{ padding: '14px 20px', background: '#F8FAFC' }}>
              <div>
                <div className="modal-title" style={{ fontSize: 15 }}>
                  Pre-Upload Check: {stagedPreviewItem.file.name}
                </div>
                <div style={{ fontSize: 12, color: '#64748B' }}>
                  {stagedPreviewItem.extLabel} &bull; {formatFileSize(stagedPreviewItem.file.size)}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {stagedPreviewItem.kind === 'IMAGE' && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={async () => {
                      await rotateStagedImage(stagedPreviewItem.localId);
                      setStagedPreviewItem(null);
                    }}
                  >
                    <RotateCw size={14} /> Rotate 90&deg;
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => setStagedPreviewItem(null)}
                  aria-label="Close preview"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <div
              className="modal-body"
              style={{
                padding: stagedPreviewItem.kind === 'PDF' ? 0 : 20,
                background: '#1E293B',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: 420,
              }}
            >
              {stagedPreviewItem.kind === 'PDF' ? (
                <iframe
                  src={stagedPreviewItem.previewUrl}
                  title={stagedPreviewItem.file.name}
                  style={{ width: '100%', height: '65vh', border: 'none', background: '#FFFFFF' }}
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={stagedPreviewItem.previewUrl}
                  alt={stagedPreviewItem.file.name}
                  style={{ maxWidth: '100%', maxHeight: '65vh', borderRadius: 6 }}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Full Saved Consent Preview Modal (Opened by clicking any uploaded form) */}
      <ConsentPreviewModal
        record={previewRecord}
        onClose={() => setPreviewRecord(null)}
        onEdit={(rec) => {
          setPreviewRecord(null);
          setEditingRecord(rec);
        }}
      />

      {/* Edit Consent Date Modal */}
      <EditConsentModal
        record={editingRecord}
        onClose={() => setEditingRecord(null)}
        onSaved={(updated) => {
          addNotification({
            type: 'success',
            message: `Updated consent date to ${formatDisplayDate(updated.signedDate)}.`,
          });
          triggerReload();
        }}
      />

      {/* Safe Delete Confirmation Dialog */}
      {deleteTarget && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delete consent record"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div className="modal modal-sm" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header" style={{ background: '#FEF2F2', borderColor: '#FECACA' }}>
              <span className="modal-title" style={{ color: '#991B1B', fontSize: 16 }}>
                Delete Consent File?
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                aria-label="Cancel deletion"
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-body" style={{ fontSize: 13.5, color: '#334155', lineHeight: 1.6 }}>
              <p style={{ marginBottom: 10 }}>
                Are you sure you want to permanently delete{' '}
                <strong>&ldquo;{deleteTarget.title || deleteTarget.originalFileName}&rdquo;</strong>{' '}
                for{' '}
                <strong>
                  {deleteTarget.patientName} ({deleteTarget.mrdNumber})
                </strong>
                ?
              </p>
              <p style={{ fontSize: 12.5, color: '#991B1B', background: '#FEF2F2', padding: '8px 10px', borderRadius: 8 }}>
                The uploaded file (<strong>{deleteTarget.originalFileName}</strong>) will be
                permanently removed from this patient&apos;s chart and cannot be restored.
              </p>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-ghost"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={deleting}
                onClick={handleConfirmDelete}
              >
                <Trash2 size={14} /> {deleting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ReceptionConsentUploadPage() {
  return (
    <Suspense
      fallback={
        <div className="page-container" style={{ maxWidth: 1440, margin: '0 auto' }}>
          <div className="card" style={{ padding: 40, textAlign: 'center', color: '#64748B' }}>
            Loading Consent Forms...
          </div>
        </div>
      }
    >
      <ConsentUploadContent />
    </Suspense>
  );
}
