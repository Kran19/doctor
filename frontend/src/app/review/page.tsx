'use client';

import React, { useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Star, CheckCircle2, HeartHandshake } from 'lucide-react';

function ReviewFormContent() {
  const params = useSearchParams();
  const caseId = params.get('case') || '';
  const patientName = params.get('patient') || 'Valued Patient';
  const phone = params.get('phone') || '';

  const [rating, setRating] = useState<number>(5);
  const [hovered, setHovered] = useState<number>(0);
  const [comments, setComments] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const existing = JSON.parse(localStorage.getItem('medflow_patient_reviews_v1') || '[]');
      existing.unshift({
        id: `rev-${Date.now()}`,
        caseId,
        patientName,
        phone,
        rating,
        comments: comments.trim(),
        submittedAt: new Date().toISOString(),
      });
      localStorage.setItem('medflow_patient_reviews_v1', JSON.stringify(existing));
    } catch {}
    setSubmitted(true);
  };

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #F0F9FF 0%, #ECFDF5 100%)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 20
    }}>
      <div style={{
        background: '#FFFFFF',
        borderRadius: 16,
        maxWidth: 480,
        width: '100%',
        boxShadow: '0 20px 50px rgba(15, 23, 42, 0.1)',
        border: '1px solid #E2E8F0',
        overflow: 'hidden'
      }}>
        <div style={{
          background: 'linear-gradient(135deg, #0369A1 0%, #0284C7 100%)',
          color: '#FFFFFF',
          padding: '22px 24px',
          textAlign: 'center'
        }}>
          <div style={{
            width: 44, height: 44, borderRadius: '50%', background: 'rgba(255,255,255,0.18)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 10px'
          }}>
            <HeartHandshake size={24} />
          </div>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 900 }}>MedFlow Clinic Feedback</h1>
          <p style={{ margin: '4px 0 0', fontSize: 12.5, opacity: 0.9 }}>
            Thank you for visiting us, {patientName}
          </p>
        </div>

        <div style={{ padding: 24 }}>
          {submitted ? (
            <div style={{ textAlign: 'center', padding: '18px 8px' }}>
              <CheckCircle2 size={46} color="#059669" style={{ margin: '0 auto 12px' }} />
              <h2 style={{ margin: '0 0 6px', fontSize: 18, fontWeight: 900, color: '#0F172A' }}>
                Thank You for Your Review!
              </h2>
              <p style={{ fontSize: 13, color: '#475569', margin: 0 }}>
                We appreciate your {rating}-star rating and feedback. Wishing you a speedy recovery!
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {(caseId || phone) && (
                <div style={{
                  background: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                  borderRadius: 8,
                  padding: '8px 12px',
                  fontSize: 12,
                  color: '#475569',
                  display: 'flex',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 6
                }}>
                  {caseId && <span>Visit Case: <strong style={{ fontFamily: 'monospace', color: '#0F172A' }}>{caseId}</strong></span>}
                  {phone && <span>Mobile: <strong style={{ fontFamily: 'monospace', color: '#0F172A' }}>+91 {phone}</strong></span>}
                </div>
              )}

              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: '#334155', marginBottom: 10 }}>
                  How was your consultation experience?
                </div>
                <div style={{ display: 'flex', justifyContent: 'center', gap: 8 }}>
                  {[1, 2, 3, 4, 5].map(star => {
                    const active = star <= (hovered || rating);
                    return (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        onMouseEnter={() => setHovered(star)}
                        onMouseLeave={() => setHovered(0)}
                        style={{
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          padding: 4
                        }}
                        aria-label={`Rate ${star} stars`}
                      >
                        <Star
                          size={34}
                          color={active ? '#F59E0B' : '#CBD5E1'}
                          fill={active ? '#F59E0B' : 'none'}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: '#334155', display: 'block', marginBottom: 6 }}>
                  Comments / Suggestions (Optional)
                </label>
                <textarea
                  className="form-input"
                  rows={3}
                  value={comments}
                  onChange={e => setComments(e.target.value)}
                  placeholder="Share your experience with the doctor and clinic staff..."
                  style={{ width: '100%', fontSize: 13, borderRadius: 8 }}
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                style={{
                  background: '#059669',
                  borderColor: '#059669',
                  fontWeight: 800,
                  padding: '11px 16px',
                  width: '100%',
                  justifyContent: 'center'
                }}
              >
                Submit Review
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default function PatientReviewPage() {
  return (
    <Suspense fallback={<div style={{ padding: 40, textAlign: 'center' }}>Loading review form...</div>}>
      <ReviewFormContent />
    </Suspense>
  );
}
