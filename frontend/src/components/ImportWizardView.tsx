'use client';
import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/providers/AppProviders';
import { UploadCloud, CheckCircle2, AlertTriangle, Copy } from 'lucide-react';

const SAMPLE_CSV = `first_name,last_name,email,phone,company_name,source
Aria,Lin,aria.lin@novacloud.io,+1-415-555-0191,NovaCloud Systems,partner_referral
Devon,Hayes,devon.hayes@bluepeak.com,+1-212-555-0144,BluePeak Analytics,webinar
Aria,Lin,aria.lin@novacloud.io,+1-415-555-0191,NovaCloud Systems,web_form
Bad,EmailRow,not-an-email,+1-555-0100,Broken Co,web_form
Sam,Rivera,sam.rivera@gmail.com,+1-310-555-0177,Freelance Consulting,web_form`;

interface ImportReport {
  summary: { total_rows: number; valid_rows: number; duplicate_rows: number; error_rows: number };
  committed: number;
  normalized_leads: Array<{ row_number: number; first_name: string; last_name: string; email: string; company_name: string; score: number }>;
  duplicates: Array<{ row_number: number; email: string; duplicate_of_row: number; reason: string }>;
  errors: Array<{ row_number: number; field: string; message: string }>;
}

export function ImportWizardView() {
  const { token } = useAuth();
  const qc = useQueryClient();
  const [csvContent, setCsvContent] = useState(SAMPLE_CSV);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const runMut = useMutation({
    mutationFn: (commitValid: boolean) =>
      apiFetch<ImportReport>('/imports/process', {
        method: 'POST',
        body: JSON.stringify({ filename: 'leads_batch.csv', csvContent, commitValid }),
      }, token),
    onSuccess: (data) => {
      setErr(null);
      setReport(data);
      qc.invalidateQueries({ queryKey: ['leads'] });
    },
    onError: (e: Error) => setErr(e.message),
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">CSV Import, Deduplication & Lead Scoring Wizard</h1>
        <p className="text-sm text-slate-500">Powered by the Python FastAPI service: normalizes data, flags duplicate candidates, validates emails, and scores leads.</p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <label className="text-xs font-bold uppercase text-slate-500">CSV Batch Input (Sample preloaded)</label>
        <textarea
          value={csvContent}
          onChange={(e) => setCsvContent(e.target.value)}
          rows={6}
          className="w-full font-mono text-xs p-3 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500"
        />
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => runMut.mutate(false)}
            disabled={runMut.isPending}
            className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold flex items-center gap-2"
          >
            <UploadCloud className="w-4 h-4" /> Validate & Preview (FastAPI)
          </button>
          <button
            onClick={() => runMut.mutate(true)}
            disabled={runMut.isPending}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" /> Validate & Commit Valid Leads
          </button>
        </div>
        {err && <div className="text-sm text-rose-600 bg-rose-50 border border-rose-200 rounded-xl p-3">{err}</div>}
      </div>

      {report && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Total Rows</div>
              <div className="text-2xl font-bold text-slate-900">{report.summary.total_rows}</div>
            </div>
            <div className="bg-emerald-50 rounded-xl border border-emerald-200 p-4">
              <div className="text-xs text-emerald-700 font-semibold">Valid Leads</div>
              <div className="text-2xl font-bold text-emerald-800">{report.summary.valid_rows}</div>
              {report.committed > 0 && <div className="text-[11px] text-emerald-700">{report.committed} committed to DB</div>}
            </div>
            <div className="bg-purple-50 rounded-xl border border-purple-200 p-4">
              <div className="text-xs text-purple-700 font-semibold flex items-center gap-1"><Copy className="w-3 h-3" /> Duplicates Caught</div>
              <div className="text-2xl font-bold text-purple-800">{report.summary.duplicate_rows}</div>
            </div>
            <div className="bg-amber-50 rounded-xl border border-amber-200 p-4">
              <div className="text-xs text-amber-700 font-semibold flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> Validation Errors</div>
              <div className="text-2xl font-bold text-amber-800">{report.summary.error_rows}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-sm font-bold text-slate-900 mb-3">Normalized & Scored Valid Leads</div>
              <div className="space-y-2">
                {report.normalized_leads.map((l) => (
                  <div key={l.row_number} className="p-2.5 rounded-lg bg-emerald-50/50 border border-emerald-100 flex justify-between items-center text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">{l.first_name} {l.last_name} ({l.company_name || '—'})</div>
                      <div className="text-slate-500">{l.email}</div>
                    </div>
                    <span className="font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">Score {l.score}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <div>
                <div className="text-sm font-bold text-purple-800 mb-2">Duplicate Candidates</div>
                {report.duplicates.map((d, i) => (
                  <div key={i} className="text-xs p-2 rounded-lg bg-purple-50 border border-purple-100 text-purple-900 mb-1">
                    Row {d.row_number}: <strong>{d.email}</strong> duplicate of row {d.duplicate_of_row}
                  </div>
                ))}
              </div>
              <div>
                <div className="text-sm font-bold text-amber-800 mb-2">Rejected Invalid Rows</div>
                {report.errors.map((e, i) => (
                  <div key={i} className="text-xs p-2 rounded-lg bg-amber-50 border border-amber-100 text-amber-900 mb-1">
                    Row {e.row_number} ({e.field}): {e.message}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
