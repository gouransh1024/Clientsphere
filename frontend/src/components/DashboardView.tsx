'use client';
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, formatCurrency } from '@/lib/api';
import { useAuth } from '@/providers/AppProviders';
import { TrendingUp, Users, Building2, CheckCircle2, ShieldAlert, Kanban } from 'lucide-react';
import { NavSection } from '@/lib/types';

interface DashboardData {
  role: string;
  kpis: {
    totalLeads: number;
    qualifiedLeads: number;
    totalContacts: number;
    totalCompanies: number;
    openDeals: number | null;
    pipelineValue: number | null;
    weightedForecast: number | null;
    wonValue: number | null;
    pendingTasks: number;
    pendingApprovals: number;
  };
  stageBreakdown: Array<{ stage: string; count: number; totalAmount: number }>;
  recentActivities: Array<{ id: string; activity_type: string; subject: string; owner_name: string; status: string; created_at: string }>;
}

export function DashboardView({ onNavigate }: { onNavigate: (s: NavSection) => void }) {
  const { token, user, canAccess } = useAuth();
  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard', user?.id],
    queryFn: () => apiFetch<DashboardData>('/dashboard', {}, token),
    enabled: Boolean(token),
  });

  if (isLoading) {
    return <div className="p-8 text-sm text-slate-500">Loading your role-scoped CRM overview...</div>;
  }
  if (error || !data) {
    return <div className="p-8 text-sm text-rose-600">Unable to load dashboard metrics.</div>;
  }

  const k = data.kpis;
  const maxStageVal = Math.max(1, ...data.stageBreakdown.map((s) => Number(s.totalAmount || 0)));

  return (
    <div className="space-y-6">
      {/* Welcome Banner with authentic green/purple/sky blue palette */}
      <div className="rounded-2xl bg-gradient-to-r from-emerald-600 via-sky-600 to-purple-700 p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-sky-100">
              {user?.roleLabel} Workspace
            </div>
            <h1 className="text-2xl font-bold mt-1">Welcome back, {user?.fullName}</h1>
            <p className="text-sm text-emerald-50 mt-1 max-w-2xl">
              Your interface and API permissions are scoped exclusively to your role ({user?.role}). Unauthorized modules are hidden and blocked server-side.
            </p>
          </div>
          {canAccess('aiApprovals') && k.pendingApprovals > 0 && (
            <button
              onClick={() => onNavigate('ai')}
              className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 text-sm font-semibold flex items-center gap-2 transition"
            >
              <ShieldAlert className="w-4 h-4 text-amber-200" />
              {k.pendingApprovals} AI Approval Pending
            </button>
          )}
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {canAccess('leads') && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between text-emerald-600 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Leads</span>
              <Users className="w-4 h-4" />
            </div>
            <div className="text-2xl font-bold text-slate-900">{k.totalLeads}</div>
            <div className="text-xs text-emerald-600 font-medium mt-1">{k.qualifiedLeads} qualified high-intent</div>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between text-sky-600 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Contacts & Accounts</span>
            <Building2 className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{k.totalContacts}</div>
          <div className="text-xs text-sky-600 font-medium mt-1">Across {k.totalCompanies} active companies</div>
        </div>

        {canAccess('opportunities') && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between text-purple-600 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Open Pipeline</span>
              <Kanban className="w-4 h-4" />
            </div>
            <div className="text-2xl font-bold text-slate-900">{formatCurrency(k.pipelineValue)}</div>
            <div className="text-xs text-purple-600 font-medium mt-1">{k.openDeals} active opportunities</div>
          </div>
        )}

        {canAccess('forecasting') ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between text-emerald-600 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Weighted Forecast</span>
              <TrendingUp className="w-4 h-4" />
            </div>
            <div className="text-2xl font-bold text-slate-900">{formatCurrency(k.weightedForecast)}</div>
            <div className="text-xs text-emerald-600 font-medium mt-1">Won revenue: {formatCurrency(k.wonValue)}</div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between text-purple-600 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Open Tasks</span>
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div className="text-2xl font-bold text-slate-900">{k.pendingTasks}</div>
            <div className="text-xs text-purple-600 font-medium mt-1">Pending follow-ups</div>
          </div>
        )}
      </div>

      {/* Stage distribution + Activity timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {canAccess('opportunities') && (
          <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-slate-900">Pipeline Value by Stage</h2>
              <button onClick={() => onNavigate('pipeline')} className="text-xs font-semibold text-purple-600 hover:underline">
                Open Kanban →
              </button>
            </div>
            <div className="space-y-3">
              {data.stageBreakdown.map((s) => {
                const pct = Math.max(6, Math.round((Number(s.totalAmount) / maxStageVal) * 100));
                const barCls =
                  s.stage === 'closed_won'
                    ? 'bg-emerald-500'
                    : s.stage === 'negotiation' || s.stage === 'qualification'
                    ? 'bg-sky-500'
                    : 'bg-purple-600';
                return (
                  <div key={s.stage}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-semibold capitalize text-slate-700">{s.stage.replace('_', ' ')} ({s.count})</span>
                      <span className="font-bold text-slate-900">{formatCurrency(Number(s.totalAmount))}</span>
                    </div>
                    <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${barCls}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className={`${canAccess('opportunities') ? 'lg:col-span-2' : 'lg:col-span-5'} bg-white rounded-2xl border border-slate-200 p-5`}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-slate-900">Recent Activity Timeline</h2>
            <button onClick={() => onNavigate('activities')} className="text-xs font-semibold text-sky-600 hover:underline">
              View all →
            </button>
          </div>
          <div className="space-y-3">
            {data.recentActivities.map((act) => (
              <div key={act.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-sky-100 text-sky-700">
                    {act.activity_type}
                  </span>
                  <span className={`text-[10px] font-semibold capitalize ${act.status === 'completed' ? 'text-emerald-600' : 'text-purple-600'}`}>
                    {act.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="text-sm font-semibold text-slate-900 mt-1.5">{act.subject}</div>
                <div className="text-xs text-slate-500 mt-0.5">{act.owner_name || 'System'}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
