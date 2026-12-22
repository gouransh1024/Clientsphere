'use client';
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/providers/AppProviders';
import { Lead } from '@/lib/types';
import { Plus, Trash2, Search, Sparkles } from 'lucide-react';

export function LeadsView() {
  const { token, canAccess } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', companyName: '', source: 'web_form' });

  const { data: leads = [], isLoading } = useQuery({
    queryKey: ['leads', search],
    queryFn: () => apiFetch<Lead[]>(`/leads${search ? `?q=${encodeURIComponent(search)}` : ''}`, {}, token),
    enabled: Boolean(token),
  });

  const createMut = useMutation({
    mutationFn: () => apiFetch<Lead>('/leads', { method: 'POST', body: JSON.stringify(form) }, token),
    onSuccess: (created) => {
      setMsg({ type: 'ok', text: `Created lead ${created.first_name} ${created.last_name} (Explainable Score: ${created.score}/100).` });
      setForm({ firstName: '', lastName: '', email: '', companyName: '', source: 'web_form' });
      setShowForm(false);
      qc.invalidateQueries({ queryKey: ['leads'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (e: Error) => setMsg({ type: 'err', text: e.message }),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/leads/${id}`, { method: 'DELETE' }, token),
    onSuccess: () => {
      setMsg({ type: 'ok', text: 'Lead deleted and recorded in audit log.' });
      qc.invalidateQueries({ queryKey: ['leads'] });
    },
    onError: (e: Error) => setMsg({ type: 'err', text: e.message }),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Leads & Explainable Scoring</h1>
          <p className="text-sm text-slate-500">Deduplicated by normalized email with real-time scoring factors and automated fast-tracking.</p>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-2 shadow-xs transition"
        >
          <Plus className="w-4 h-4" /> New Lead
        </button>
      </div>

      {msg && (
        <div className={`px-4 py-3 rounded-xl text-sm font-medium border ${msg.type === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>
          {msg.text}
        </div>
      )}

      {showForm && (
        <div className="bg-white rounded-2xl border border-emerald-200 p-5 shadow-xs space-y-4">
          <div className="text-sm font-bold text-emerald-800">Add New Lead (Server-side validation & dedup enforced)</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} placeholder="First name" className="px-3 py-2 rounded-lg border border-slate-200 text-sm" />
            <input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} placeholder="Last name" className="px-3 py-2 rounded-lg border border-slate-200 text-sm" />
            <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Work email" className="px-3 py-2 rounded-lg border border-slate-200 text-sm" />
            <input value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} placeholder="Company name" className="px-3 py-2 rounded-lg border border-slate-200 text-sm" />
            <select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200 text-sm">
              <option value="web_form">Web Form</option>
              <option value="partner_referral">Partner Referral (+20 score)</option>
              <option value="webinar">Webinar</option>
              <option value="inbound_api">Inbound API</option>
            </select>
            <button onClick={() => createMut.mutate()} disabled={createMut.isPending} className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold">
              {createMut.isPending ? 'Saving...' : 'Create & Score Lead'}
            </button>
          </div>
        </div>
      )}

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search leads by name, email, company..." className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-slate-200 text-sm" />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Lead</th>
              <th className="px-4 py-3">Company</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Score & Factors</th>
              <th className="px-4 py-3">Owner</th>
              {canAccess('leadsDelete') && <th className="px-4 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Loading leads...</td></tr>
            ) : leads.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">No leads match your query.</td></tr>
            ) : (
              leads.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{l.first_name} {l.last_name}</div>
                    <div className="text-xs text-slate-500">{l.email}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{l.company_name || '—'}</td>
                  <td className="px-4 py-3">
                    <span className="text-xs font-semibold capitalize px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800">{l.status}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${l.score >= 75 ? 'bg-emerald-100 text-emerald-800' : l.score >= 50 ? 'bg-purple-100 text-purple-800' : 'bg-slate-100 text-slate-600'}`}>
                        <Sparkles className="w-3 h-3 inline mr-1" />{l.score}
                      </span>
                      <span className="text-[11px] text-slate-500 truncate max-w-[220px]">
                        {(l.score_factors || []).map((f) => `${f.factor} (${f.delta > 0 ? '+' : ''}${f.delta})`).join(' · ')}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{l.owner_name || 'Unassigned'}</td>
                  {canAccess('leadsDelete') && (
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => deleteMut.mutate(l.id)} className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50" title="Delete lead">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
