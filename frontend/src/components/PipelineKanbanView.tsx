'use client';
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, formatCurrency } from '@/lib/api';
import { useAuth } from '@/providers/AppProviders';
import { Opportunity } from '@/lib/types';
import { Users, ArrowRight } from 'lucide-react';

const STAGES = [
  { key: 'qualification', label: 'Qualification', headerCls: 'border-t-sky-500 bg-sky-50/60' },
  { key: 'discovery', label: 'Discovery', headerCls: 'border-t-purple-500 bg-purple-50/60' },
  { key: 'proposal', label: 'Proposal Sent', headerCls: 'border-t-purple-600 bg-purple-50/60' },
  { key: 'negotiation', label: 'Negotiation', headerCls: 'border-t-sky-600 bg-sky-50/60' },
  { key: 'closed_won', label: 'Closed Won', headerCls: 'border-t-emerald-500 bg-emerald-50/60' },
];

export function PipelineKanbanView() {
  const { token } = useAuth();
  const qc = useQueryClient();
  const [banner, setBanner] = useState<string | null>(null);

  const { data: opps = [], isLoading } = useQuery({
    queryKey: ['opportunities'],
    queryFn: () => apiFetch<Opportunity[]>('/opportunities', {}, token),
    enabled: Boolean(token),
  });

  const moveMut = useMutation({
    mutationFn: (vars: { id: string; stage: string; version: number }) =>
      apiFetch<{ automationResults: Array<{ status: string; summary: string }> }>(
        `/opportunities/${vars.id}/stage`,
        { method: 'PATCH', body: JSON.stringify({ stage: vars.stage, version: vars.version }) },
        token
      ),
    onSuccess: (res, vars) => {
      const fired = res.automationResults?.length ? ` (${res.automationResults.length} automation rule(s) evaluated)` : '';
      setBanner(`Opportunity moved to ${vars.stage.replace('_', ' ')}${fired}.`);
      qc.invalidateQueries({ queryKey: ['opportunities'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['activities'] });
    },
    onError: (e: Error) => setBanner(`Error: ${e.message}`),
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Sales Pipeline Kanban & Opportunity Teams</h1>
        <p className="text-sm text-slate-500">Multi-rep deal collaboration with split percentages, optimistic concurrency locking, and stage-triggered automations.</p>
      </div>

      {banner && (
        <div className="px-4 py-2.5 rounded-xl bg-purple-50 border border-purple-200 text-purple-800 text-sm font-medium">{banner}</div>
      )}

      {isLoading ? (
        <div className="text-sm text-slate-500">Loading pipeline...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4">
          {STAGES.map((stage, idx) => {
            const items = opps.filter((o) => o.stage === stage.key);
            const sum = items.reduce((a, b) => a + Number(b.amount || 0), 0);
            const nextStage = STAGES[idx + 1]?.key;
            return (
              <div key={stage.key} className={`rounded-2xl border border-slate-200 border-t-4 ${stage.headerCls} p-3 flex flex-col gap-3 min-h-[360px]`}>
                <div className="px-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">{stage.label}</span>
                    <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-full bg-white text-slate-600 border border-slate-200">{items.length}</span>
                  </div>
                  <div className="text-xs font-semibold text-slate-500 mt-0.5">{formatCurrency(sum)}</div>
                </div>

                <div className="space-y-3">
                  {items.map((o) => (
                    <div key={o.id} className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs space-y-2">
                      <div className="text-sm font-semibold text-slate-900 leading-snug">{o.title}</div>
                      <div className="text-xs text-slate-500">{o.company_name || 'Account'}</div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-emerald-700">{formatCurrency(o.amount)}</span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-100 text-sky-800">{o.probability}%</span>
                      </div>
                      <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-100">
                        <Users className="w-3 h-3 text-purple-500 mt-0.5" />
                        {o.team_members.map((m) => (
                          <span key={m.id} className="text-[10px] px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 font-medium">
                            {m.full_name.split(' ')[0]} ({m.split_percent}%)
                          </span>
                        ))}
                      </div>
                      {nextStage && (
                        <button
                          onClick={() => moveMut.mutate({ id: o.id, stage: nextStage, version: o.version })}
                          className="w-full mt-1 py-1.5 rounded-lg bg-slate-50 hover:bg-purple-50 border border-slate-200 hover:border-purple-200 text-[11px] font-semibold text-slate-700 hover:text-purple-700 flex items-center justify-center gap-1 transition"
                        >
                          Move to {nextStage.replace('_', ' ')} <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
