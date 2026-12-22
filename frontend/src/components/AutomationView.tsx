'use client';
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/providers/AppProviders';
import { Workflow, ShieldCheck, Play } from 'lucide-react';

interface AutomationPayload {
  rules: Array<{ id: string; name: string; description: string; trigger_event: string; action_type: string; max_depth: number; is_active: number }>;
  executions: Array<{ id: string; rule_name: string; entity_type: string; entity_id: string; status: string; result_summary: string; executed_at: string }>;
}

export function AutomationView() {
  const { token, canAccess } = useAuth();
  const qc = useQueryClient();
  const [simResult, setSimResult] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ['automation'],
    queryFn: () => apiFetch<AutomationPayload>('/automation/rules', {}, token),
    enabled: Boolean(token),
  });

  const simMut = useMutation({
    mutationFn: (depth: number) =>
      apiFetch<{ results: Array<{ status: string; summary: string }> }>('/automation/simulate', {
        method: 'POST',
        body: JSON.stringify({ event: 'lead.created', score: 92, depth }),
      }, token),
    onSuccess: (res) => {
      setSimResult(res.results.map((r) => `${r.status}: ${r.summary}`).join(' | '));
      qc.invalidateQueries({ queryKey: ['automation'] });
    },
  });

  const toggleMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/automation/rules/${id}/toggle`, { method: 'PATCH' }, token),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['automation'] }),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Workflow Automation Engine</h1>
          <p className="text-sm text-slate-500">Configurable triggers, conditions, idempotency keys, and safeguards against infinite automation loops.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => simMut.mutate(0)} className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5">
            <Play className="w-3.5 h-3.5" /> Simulate High-Score Lead
          </button>
          <button onClick={() => simMut.mutate(4)} className="px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" /> Test Loop Guard (depth=4)
          </button>
        </div>
      </div>

      {simResult && (
        <div className="px-4 py-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-sm font-medium">{simResult}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2"><Workflow className="w-4 h-4 text-purple-600" /> Active Rules</h2>
          {(data?.rules || []).map((r) => (
            <div key={r.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900 text-sm">{r.name}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{r.description}</div>
                </div>
                {canAccess('automationWrite') && (
                  <button
                    onClick={() => toggleMut.mutate(r.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${r.is_active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}
                  >
                    {r.is_active ? 'Active' : 'Paused'}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2 text-[11px]">
                <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-700 font-semibold">Trigger: {r.trigger_event}</span>
                <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-700 font-semibold">Action: {r.action_type}</span>
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">Max Depth: {r.max_depth}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <h2 className="text-sm font-bold text-slate-900 mb-3">Execution History</h2>
          <div className="space-y-2 max-h-[420px] overflow-y-auto">
            {(data?.executions || []).map((ex) => (
              <div key={ex.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">{ex.rule_name}</span>
                  <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                    ex.status === 'succeeded' ? 'bg-emerald-100 text-emerald-800' : ex.status === 'skipped_loop_guard' ? 'bg-purple-100 text-purple-800' : 'bg-amber-100 text-amber-800'
                  }`}>
                    {ex.status}
                  </span>
                </div>
                <div className="text-slate-600 mt-1">{ex.result_summary}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
