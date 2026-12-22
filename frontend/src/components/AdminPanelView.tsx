'use client';
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/providers/AppProviders';
import { ShieldCheck, Flag, FileText, Users, Activity } from 'lucide-react';

export function AdminPanelView() {
  const { token } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'users' | 'audit' | 'flags' | 'telemetry'>('users');

  const { data: usersData } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => apiFetch<{ users: Array<{ id: string; full_name: string; email: string; role: string; role_label: string; team_name: string; is_active: number }>; permissionsMatrix: Record<string, string[]> }>('/admin/users', {}, token),
    enabled: Boolean(token),
  });

  const { data: auditLogs = [] } = useQuery({
    queryKey: ['admin-audit'],
    queryFn: () => apiFetch<Array<{ id: string; action: string; actor_name: string; actor_role: string; entity_type: string; entity_id: string; request_id: string; created_at: string }>>('/admin/audit-logs', {}, token),
    enabled: Boolean(token),
  });

  const { data: flags = [] } = useQuery({
    queryKey: ['admin-flags'],
    queryFn: () => apiFetch<Array<{ key: string; description: string; enabled: number }>>('/admin/feature-flags', {}, token),
    enabled: Boolean(token),
  });

  const { data: telemetry } = useQuery({
    queryKey: ['admin-telemetry'],
    queryFn: () => apiFetch<{ summary: { total: number; avgLatency: number; totalTokens: number }; logs: Array<{ id: string; correlation_id: string; provider: string; status: string; latency_ms: number; tokens_used: number; created_at: string }> }>('/admin/ai-telemetry', {}, token),
    enabled: Boolean(token),
  });

  const flagMut = useMutation({
    mutationFn: (vars: { key: string; enabled: boolean }) =>
      apiFetch(`/admin/feature-flags/${vars.key}`, { method: 'PATCH', body: JSON.stringify({ enabled: vars.enabled }) }, token),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-flags'] }),
  });

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-purple-900 text-white p-5 flex items-center justify-between">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-purple-200 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400" /> Administrator Exclusive Console
          </div>
          <h1 className="text-xl font-bold mt-1">Security, RBAC Governance, Audit Logs & Kill Switches</h1>
          <p className="text-xs text-purple-200 mt-1">Hidden from all non-admin roles and enforced server-side with HTTP 403 Forbidden.</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'users', label: 'Users & RBAC Matrix', icon: Users },
          { id: 'audit', label: 'Immutable Audit Logs', icon: FileText },
          { id: 'flags', label: 'Feature Flags & Kill Switches', icon: Flag },
          { id: 'telemetry', label: 'AI Telemetry', icon: Activity },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition ${
                tab === t.id ? 'bg-purple-600 text-white border-purple-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'users' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Team</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(usersData?.users || []).map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{u.full_name}</div>
                    <div className="text-xs text-slate-500">{u.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800">{u.role_label}</span>
                  </td>
                  <td className="px-4 py-3 text-slate-600 text-xs">{u.team_name || 'Global'}</td>
                  <td className="px-4 py-3">
                    <span className="text-xs font-bold text-emerald-700">{u.is_active ? 'Active' : 'Disabled'}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">Actor</th>
                <th className="px-4 py-2.5">Entity</th>
                <th className="px-4 py-2.5">Request ID</th>
                <th className="px-4 py-2.5">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2.5 font-mono font-semibold text-purple-700">{l.action}</td>
                  <td className="px-4 py-2.5 text-slate-700">{l.actor_name || 'System'} ({l.actor_role || 'sys'})</td>
                  <td className="px-4 py-2.5 text-slate-600">{l.entity_type}:{l.entity_id}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-400">{l.request_id}</td>
                  <td className="px-4 py-2.5 text-slate-500">{new Date(l.created_at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'flags' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {flags.map((f) => (
            <div key={f.key} className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-4">
              <div>
                <div className="font-mono text-xs font-bold text-slate-900">{f.key}</div>
                <div className="text-xs text-slate-500 mt-1">{f.description}</div>
              </div>
              <button
                onClick={() => flagMut.mutate({ key: f.key, enabled: !f.enabled })}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${f.enabled ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'}`}
              >
                {f.enabled ? 'ON' : 'OFF'}
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'telemetry' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Total AI Requests</div>
              <div className="text-2xl font-bold text-purple-700">{telemetry?.summary.total ?? 0}</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Avg Latency</div>
              <div className="text-2xl font-bold text-sky-700">{Math.round(telemetry?.summary.avgLatency ?? 0)} ms</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Tokens Used</div>
              <div className="text-2xl font-bold text-emerald-700">{telemetry?.summary.totalTokens ?? 0}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
