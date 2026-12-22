'use client';
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/providers/AppProviders';
import { PlugZap, ShieldCheck } from 'lucide-react';

interface IntegrationsPayload {
  integrations: Array<{ id: string; provider_key: string; name: string; category: string; status: string; config: Record<string, unknown>; last_event_at: string }>;
  consentDirectory: Array<{ id: string; first_name: string; last_name: string; email: string; email_consent: number; call_consent: number }>;
}

export function IntegrationsView() {
  const { token } = useAuth();
  const { data } = useQuery({
    queryKey: ['integrations'],
    queryFn: () => apiFetch<IntegrationsPayload>('/integrations', {}, token),
    enabled: Boolean(token),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">External Integrations & Consent Registry</h1>
        <p className="text-sm text-slate-500">Email & calendar sandbox, telephony webhook mock, HMAC-signed lead-capture endpoint, and communication consent tracking.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(data?.integrations || []).map((i) => (
          <div key={i.id} className="bg-white rounded-2xl border border-slate-200 p-5 flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <PlugZap className="w-4 h-4 text-sky-600" />
                <span className="font-bold text-slate-900 text-sm">{i.name}</span>
              </div>
              <div className="text-xs text-slate-500 mt-1 capitalize">Category: {i.category.replace('_', ' ')} · Key: {i.provider_key}</div>
              <div className="text-[11px] font-mono text-slate-600 mt-2 bg-slate-50 p-2 rounded-lg border border-slate-100">
                {JSON.stringify(i.config)}
              </div>
            </div>
            <span className="text-[10px] font-bold uppercase px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
              {i.status}
            </span>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <div className="px-5 py-3 border-b border-slate-100 flex items-center gap-2 text-sm font-bold text-slate-900">
          <ShieldCheck className="w-4 h-4 text-emerald-600" /> Contact Communication Consent Directory
        </div>
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-100">
            <tr>
              <th className="px-5 py-2.5">Contact</th>
              <th className="px-5 py-2.5">Email</th>
              <th className="px-5 py-2.5">Email Consent</th>
              <th className="px-5 py-2.5">Call Consent</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(data?.consentDirectory || []).map((c) => (
              <tr key={c.id}>
                <td className="px-5 py-2.5 font-medium text-slate-900">{c.first_name} {c.last_name}</td>
                <td className="px-5 py-2.5 text-slate-500">{c.email}</td>
                <td className="px-5 py-2.5">
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${c.email_consent ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'}`}>
                    {c.email_consent ? 'Opted In' : 'Opted Out'}
                  </span>
                </td>
                <td className="px-5 py-2.5">
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${c.call_consent ? 'bg-sky-100 text-sky-800' : 'bg-rose-100 text-rose-700'}`}>
                    {c.call_consent ? 'Opted In' : 'Opted Out'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
