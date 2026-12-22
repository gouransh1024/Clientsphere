'use client';
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/providers/AppProviders';
import { Activity } from '@/lib/types';
import { CheckCircle2, Phone, Mail, Calendar, ClipboardList, Plus } from 'lucide-react';

export function ActivitiesView() {
  const { token } = useAuth();
  const qc = useQueryClient();
  const [subject, setSubject] = useState('');
  const [activityType, setActivityType] = useState<'call' | 'email' | 'task' | 'meeting' | 'note' | 'followup'>('task');
  const [body, setBody] = useState('');

  const { data: activities = [] } = useQuery({
    queryKey: ['activities'],
    queryFn: () => apiFetch<Activity[]>('/activities', {}, token),
    enabled: Boolean(token),
  });

  const addMut = useMutation({
    mutationFn: () =>
      apiFetch('/activities', {
        method: 'POST',
        body: JSON.stringify({ entityType: 'company', entityId: 'co-1', activityType, subject, body, status: 'pending' }),
      }, token),
    onSuccess: () => {
      setSubject('');
      setBody('');
      qc.invalidateQueries({ queryKey: ['activities'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const toggleMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/activities/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }, token),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['activities'] }),
  });

  const iconFor = (t: string) => {
    if (t === 'call') return <Phone className="w-4 h-4 text-emerald-600" />;
    if (t === 'email') return <Mail className="w-4 h-4 text-sky-600" />;
    if (t === 'meeting') return <Calendar className="w-4 h-4 text-purple-600" />;
    return <ClipboardList className="w-4 h-4 text-sky-600" />;
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Activities, Calls, Emails & Follow-Ups</h1>
        <p className="text-sm text-slate-500">Unified chronological timeline linked across leads, contacts, companies, and opportunities.</p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap gap-3 items-center">
        <select value={activityType} onChange={(e) => setActivityType(e.target.value as typeof activityType)} className="px-3 py-2 rounded-lg border border-slate-200 text-sm">
          <option value="task">Task</option>
          <option value="call">Call</option>
          <option value="email">Email</option>
          <option value="meeting">Meeting</option>
          <option value="followup">Follow-up</option>
          <option value="note">Note</option>
        </select>
        <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Activity subject..." className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-200 text-sm" />
        <input value={body} onChange={(e) => setBody(e.target.value)} placeholder="Short notes (optional)..." className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-200 text-sm" />
        <button
          onClick={() => addMut.mutate()}
          disabled={!subject.trim() || addMut.isPending}
          className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-sm font-semibold flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Log Activity
        </button>
      </div>

      <div className="space-y-3">
        {activities.map((a) => (
          <div key={a.id} className="bg-white rounded-2xl border border-slate-200 p-4 flex items-start justify-between gap-4">
            <div className="flex gap-3">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 h-fit">{iconFor(a.activity_type)}</div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">{a.subject}</span>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{a.activity_type}</span>
                </div>
                {a.body && <p className="text-xs text-slate-600 mt-1">{a.body}</p>}
                <div className="text-[11px] text-slate-400 mt-1">
                  {a.entity_type}:{a.entity_id} · Owner: {a.owner_name || 'System'}
                </div>
              </div>
            </div>
            <button
              onClick={() => toggleMut.mutate({ id: a.id, status: a.status === 'completed' ? 'pending' : 'completed' })}
              className={`px-3 py-1 rounded-full text-xs font-semibold border flex items-center gap-1 transition ${
                a.status === 'completed'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-emerald-50 hover:text-emerald-700'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {a.status === 'completed' ? 'Completed' : 'Mark Done'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
