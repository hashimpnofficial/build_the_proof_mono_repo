"use client";
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { DetailSkeleton } from '@/components/common/skeleton';
import { StatusBadge } from '@/components/common';
import { apiClient } from '@/lib/api/client';
import { publicAppHref } from '@/lib/role-apps';
import { formatEnumLabel } from '@/lib/utils';
import type { BuilderApplicationDto } from '@/types';
import { PageHero } from './ui/hero';

export function ApplicationDetail({id}:{id:string}){
  const [app,setApp]=useState<BuilderApplicationDto|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[confirmWithdraw,setConfirmWithdraw]=useState(false);
  useEffect(()=>{apiClient('/applications/'+id).then(r=>setApp(r.data)).catch(e=>setError(e.message));},[id]);
  async function withdraw(){
    setBusy(true);setError('');
    try{
      const r=await apiClient('/applications/'+id+'/withdraw',{method:'POST'});
      if(r?.data)setApp(r.data);
      else setApp(a=>a?{...a,withdrawnAt:new Date().toISOString()}:a);
      setConfirmWithdraw(false);
    }catch(e){setError(e instanceof Error?e.message:'Could not withdraw.');}finally{setBusy(false);}
  }
  const stages = [
    { key: "APPLIED", label: "Applied" },
    { key: "UNDER_REVIEW", label: "Under Review" },
    { key: "SHORTLISTED", label: "Shortlisted" },
    { key: "INTERVIEW", label: "Interview" },
    { key: "HIRED", label: "Hired" },
  ];
  const mappedStage = app ? app.stage : '';
  const currentIndex = stages.findIndex(s => s.key === mappedStage);
  return (
    <div className="live-workspace">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Link href="/user/applications" className="btn btn-secondary btn-sm">← All applications</Link>
        {app && <StatusBadge value={app.withdrawnAt ? 'WITHDRAWN' : mappedStage} />}
      </div>
      {error && <p role="alert" className="notice notice-danger">{error}</p>}
      {app ? (
        <>
          <PageHero isPageTitle eyebrow="Application" title={app.opportunity.title} text={app.opportunity.company.displayName} />

          {/* Canonical 5-Stage Stepper Tracker (B9) */}
          <div className="application-stepper-container">
            {app.withdrawnAt ? (
              <div style={{ padding: '8px 4px', color: '#64748b', fontSize: "var(--text-body)" }}>
                <strong>Application Withdrawn</strong> on {new Date(app.withdrawnAt).toLocaleDateString()}. This application is no longer active.
              </div>
            ) : app.stage === 'REJECTED' ? (
              <div style={{ padding: '8px 4px', color: '#dc2626', fontSize: "var(--text-body)" }}>
                <strong>Application Closed:</strong> The company has concluded review for this role.
              </div>
            ) : (
              <div className="application-stepper">
                <div
                  className="stepper-progress-line"
                  style={{
                    width: `${Math.max(0, Math.min(100, (currentIndex / (stages.length - 1)) * 100))}%`
                  }}
                />
                {stages.map((st, idx) => {
                  const isDone = currentIndex > idx;
                  const isActive = currentIndex === idx;
                  return (
                    <div
                      key={st.key}
                      className={`stepper-step ${isDone ? 'completed' : ''} ${isActive ? 'active' : ''}`}
                    >
                      <div className="stepper-circle">
                        {isDone ? '✓' : idx + 1}
                      </div>
                      <span className="stepper-label">{st.label}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <section className="live-card live-card-body">
            <h2>Submitted Work & Proofs ({app.proofs.length})</h2>
            <div style={{ display: 'grid', gap: 10 }}>
              {app.proofs.map(p => (
                <div key={p.proofId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: '#f8fafc', borderRadius: 8 }}>
                  <div>
                    <strong>{p.snapshotTitle}</strong>
                    <p style={{ margin: 0, fontSize: "var(--text-card-desc)", color: '#64748b' }}>{p.snapshotSummary}</p>
                  </div>
                  {p.proofAvailable ? (
                    <a className="btn btn-secondary btn-sm" href={publicAppHref('/proofs/' + p.snapshotSlug)} target="_blank" rel="noreferrer">
                      View proof ↗
                    </a>
                  ) : null}
                </div>
              ))}
            </div>
            {app.coverNote && (
              <div style={{ marginTop: 14 }}>
                <h3>Cover Note</h3>
                <p style={{ whiteSpace: 'pre-wrap', color: '#475569', fontSize: "var(--text-body)" }}>{app.coverNote}</p>
              </div>
            )}
          </section>

          <section className="live-card live-card-body">
            <h2>Interview Schedule</h2>
            {app.interviews?.length ? (
              <div style={{ display: 'grid', gap: 10 }}>
                {app.interviews.map(i => (
                  <div key={i.id} style={{ padding: '12px 16px', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8 }}>
                    <strong>{formatEnumLabel(i.type)} Interview</strong> · {new Date(i.scheduledAt).toLocaleString()} ({i.durationMinutes} mins)
                    {i.location && <p style={{ margin: '4px 0 0', fontSize: "var(--text-card-desc)", color: '#166534' }}>Location: {i.location}</p>}
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ color: '#64748b', margin: 0 }}>No interviews scheduled at this time.</p>
            )}
          </section>

          <section className="live-card live-card-body">
            <h2>Application History</h2>
            <div style={{ display: 'grid', gap: 8 }}>
              {app.stageEvents.map(e => (
                <div key={e.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: "var(--text-card-desc)", padding: '6px 0', borderBottom: '1px solid #f1f5f9' }}>
                  <span>Stage changed to <strong>{formatEnumLabel(e.toStage)}</strong></span>
                  <span style={{ color: '#64748b' }}>{new Date(e.createdAt).toLocaleDateString()}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Withdrawal flow with confirmation prompt */}
          {!app.withdrawnAt && !['HIRED', 'REJECTED'].includes(app.stage) && (
            <div style={{ marginTop: 8 }}>
              {confirmWithdraw ? (
                <div className="withdrawal-prompt">
                  <strong>Are you sure you want to withdraw this application?</strong>
                  <p style={{ margin: 0, fontSize: "var(--text-card-desc)", color: '#7f1d1d' }}>
                    Withdrawing will notify {app.opportunity.company.displayName} that you are no longer considering this role. This action cannot be reversed.
                  </p>
                  <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                    <button className="btn" style={{ background: '#dc2626', borderColor: '#dc2626' }} disabled={busy} onClick={withdraw}>
                      {busy ? 'Withdrawing…' : 'Yes, withdraw application'}
                    </button>
                    <button className="btn btn-secondary" disabled={busy} onClick={() => setConfirmWithdraw(false)}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button className="btn btn-secondary" onClick={() => setConfirmWithdraw(true)}>
                  Withdraw application
                </button>
              )}
            </div>
          )}
        </>
      ) : (
        !error && <DetailSkeleton label="Loading application details"/>
      )}
    </div>
  );
}
