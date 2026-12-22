'use client';
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, formatCurrency } from '@/lib/api';
import { useAuth } from '@/providers/AppProviders';
import { Company, Contact } from '@/lib/types';
import { Building2, Link2, Users } from 'lucide-react';

export function ContactsCompaniesView() {
  const { token, canAccess } = useAuth();
  const qc = useQueryClient();
  const [linkContactId, setLinkContactId] = useState('');
  const [linkCompanyId, setLinkCompanyId] = useState('');
  const [linkRole, setLinkRole] = useState('Advisor');
  const [notice, setNotice] = useState<string | null>(null);

  const { data: contacts = [] } = useQuery({
    queryKey: ['contacts'],
    queryFn: () => apiFetch<Contact[]>('/contacts', {}, token),
    enabled: Boolean(token),
  });
  const { data: companies = [] } = useQuery({
    queryKey: ['companies'],
    queryFn: () => apiFetch<Company[]>('/companies', {}, token),
    enabled: Boolean(token),
  });

  const linkMut = useMutation({
    mutationFn: () =>
      apiFetch(`/contacts/${linkContactId}/companies`, {
        method: 'POST',
        body: JSON.stringify({ companyId: linkCompanyId, relationshipRole: linkRole }),
      }, token),
    onSuccess: () => {
      setNotice('Many-to-many company relationship linked successfully!');
      qc.invalidateQueries({ queryKey: ['contacts'] });
      qc.invalidateQueries({ queryKey: ['companies'] });
    },
    onError: (e: Error) => setNotice(e.message),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Contacts, Companies & Many-to-Many Relationships</h1>
        <p className="text-sm text-slate-500">Contacts (such as board advisors) can be linked to multiple companies while preserving relationship integrity.</p>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 text-sm font-medium">{notice}</div>
      )}

      {canAccess('contactsWrite') && (
        <div className="bg-white rounded-2xl border border-sky-200 p-4 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-sky-700 uppercase">
            <Link2 className="w-4 h-4" /> Link Contact ↔ Company
          </div>
          <select value={linkContactId} onChange={(e) => setLinkContactId(e.target.value)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-sm">
            <option value="">Select contact...</option>
            {contacts.map((c) => <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>)}
          </select>
          <select value={linkCompanyId} onChange={(e) => setLinkCompanyId(e.target.value)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-sm">
            <option value="">Select company...</option>
            {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input value={linkRole} onChange={(e) => setLinkRole(e.target.value)} placeholder="Role (e.g. Advisor)" className="px-3 py-1.5 rounded-lg border border-slate-200 text-sm w-40" />
          <button
            onClick={() => linkMut.mutate()}
            disabled={!linkContactId || !linkCompanyId || linkMut.isPending}
            className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white text-sm font-semibold"
          >
            Add Link
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Contacts with M2M badges */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-4">
            <Users className="w-4 h-4 text-purple-600" /> Contacts & Multi-Company Links ({contacts.length})
          </h2>
          <div className="space-y-3">
            {contacts.map((c) => (
              <div key={c.id} className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/70">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">{c.first_name} {c.last_name}</div>
                    <div className="text-xs text-slate-500">{c.job_title} · {c.email}</div>
                  </div>
                  <div className="flex gap-1">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${c.email_consent ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                      Email {c.email_consent ? 'OK' : 'Off'}
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${c.call_consent ? 'bg-sky-100 text-sky-700' : 'bg-rose-100 text-rose-700'}`}>
                      Call {c.call_consent ? 'OK' : 'Off'}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2.5">
                  {c.companies.map((lk) => (
                    <span key={lk.id} className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200">
                      {lk.company_name} · {lk.relationship_role}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Companies */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-4">
            <Building2 className="w-4 h-4 text-emerald-600" /> Companies ({companies.length})
          </h2>
          <div className="space-y-3">
            {companies.map((co) => (
              <div key={co.id} className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900">{co.name}</div>
                  <div className="text-xs text-slate-500">{co.industry} · {co.domain}</div>
                  <div className="text-[11px] text-slate-600 mt-1">
                    {co.contact_count} linked contact(s) · {co.deal_count} opportunity(ies)
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-bold text-slate-900">{formatCurrency(co.annual_revenue)}</div>
                  <div className="text-xs font-semibold text-emerald-600">Health {co.health_score}/100</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
