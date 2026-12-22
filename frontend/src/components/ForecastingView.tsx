'use client';
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, formatCurrency } from '@/lib/api';
import { useAuth } from '@/providers/AppProviders';
import { TrendingUp, Gauge, Target, Info } from 'lucide-react';

interface ForecastData {
  total_pipeline: number;
  weighted_forecast: number;
  won_revenue?: number;
  win_rate_percent: number;
  avg_deal_size: number;
  sales_velocity_per_day: number;
  avg_sales_cycle_days?: number;
  stage_breakdown?: Array<{ stage: string; count: number; total_amount: number; share_percent: number }>;
  assumptions?: string[];
  fallback?: boolean;
}

export function ForecastingView() {
  const { token } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: ['forecasting'],
    queryFn: () => apiFetch<ForecastData>('/forecasting', {}, token),
    enabled: Boolean(token),
  });

  if (isLoading || !data) return <div className="text-sm text-slate-500">Computing sales velocity & weighted forecast via FastAPI...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Forecasting & Sales Intelligence (FastAPI)</h1>
        <p className="text-sm text-slate-500">Reproducible sales velocity, win-rate, and probability-weighted revenue forecast.</p>
      </div>

      {data.fallback && (
        <div className="px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
          Showing graceful local fallback calculation (FastAPI intelligence service offline).
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-emerald-200 p-5">
          <div className="flex items-center justify-between text-emerald-600 text-xs font-bold uppercase mb-1">
            Weighted Forecast <TrendingUp className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-emerald-800">{formatCurrency(data.weighted_forecast)}</div>
        </div>
        <div className="bg-white rounded-2xl border border-sky-200 p-5">
          <div className="flex items-center justify-between text-sky-600 text-xs font-bold uppercase mb-1">
            Sales Velocity / Day <Gauge className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-sky-800">{formatCurrency(data.sales_velocity_per_day)}</div>
        </div>
        <div className="bg-white rounded-2xl border border-purple-200 p-5">
          <div className="flex items-center justify-between text-purple-600 text-xs font-bold uppercase mb-1">
            Avg Deal Size <Target className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-purple-800">{formatCurrency(data.avg_deal_size)}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="text-xs font-bold uppercase text-slate-500 mb-1">Win Rate</div>
          <div className="text-2xl font-bold text-slate-900">{data.win_rate_percent}%</div>
        </div>
      </div>

      {data.stage_breakdown && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Stage Conversion & Pipeline Share</h2>
          {data.stage_breakdown.map((s) => (
            <div key={s.stage} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-semibold capitalize text-slate-700">{s.stage.replace('_', ' ')} ({s.count} deals)</span>
                <span className="font-bold text-slate-900">{formatCurrency(s.total_amount)} · {s.share_percent}%</span>
              </div>
              <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-gradient-to-r from-emerald-500 via-sky-500 to-purple-600 rounded-full" style={{ width: `${Math.max(4, s.share_percent)}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="bg-sky-50 border border-sky-200 rounded-2xl p-4 space-y-1.5">
        <div className="text-xs font-bold text-sky-800 flex items-center gap-1.5"><Info className="w-4 h-4" /> Documented Forecast Assumptions</div>
        {(data.assumptions || ['Sales Velocity = (Open Deals * Avg Deal Size * Win Rate) / Cycle Days']).map((a, i) => (
          <div key={i} className="text-xs text-sky-900">• {a}</div>
        ))}
      </div>
    </div>
  );
}
