'use client';
import React, { useState } from 'react';
import { useAuth } from '@/providers/AppProviders';
import { ShieldCheck, ArrowRight, Sparkles, Lock, Layers } from 'lucide-react';

const DEMO_ACCOUNTS = [
  { label: 'CRM Admin', email: 'admin@clientsphere.io', pw: 'Admin@123!', desc: 'Full access · Admin, Audit, Flags, All Modules', cls: 'border-purple-200 bg-purple-50 text-purple-900 hover:bg-purple-100' },
  { label: 'Sales Manager', email: 'manager@clientsphere.io', pw: 'Manager@123!', desc: 'Team Pipeline, Forecasting, Approvals (No Admin)', cls: 'border-sky-200 bg-sky-50 text-sky-900 hover:bg-sky-100' },
  { label: 'Sales Rep', email: 'rep@clientsphere.io', pw: 'Rep@123!', desc: 'Own Leads, Deals & AI (No Forecasting/Admin)', cls: 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100' },
  { label: 'Marketing User', email: 'marketing@clientsphere.io', pw: 'Marketing@123!', desc: 'Leads, Imports, Consent (No Deals/Admin)', cls: 'border-sky-200 bg-white text-sky-800 hover:bg-sky-50' },
  { label: 'Support User', email: 'support@clientsphere.io', pw: 'Support@123!', desc: 'Contacts, Companies & Notes Only', cls: 'border-emerald-200 bg-white text-emerald-800 hover:bg-emerald-50' },
];

export function LoginView() {
  const { login } = useAuth();
  const [email, setEmail] = useState('admin@clientsphere.io');
  const [password, setPassword] = useState('Admin@123!');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2">
      {/* Left branding hero */}
      <div className="hidden lg:flex flex-col justify-between p-12 bg-gradient-to-br from-emerald-600 via-sky-600 to-purple-700 text-white">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center font-bold text-lg border border-white/30">
            CS
          </div>
          <div>
            <div className="text-xl font-bold tracking-tight">ClientSphere</div>
            <div className="text-xs text-sky-100">Enterprise CRM & Workflow Automation</div>
          </div>
        </div>

        <div className="space-y-6 max-w-lg">
          <h1 className="text-4xl font-bold leading-tight">
            Revenue intelligence, pipelines, and safe AI automation — unified.
          </h1>
          <p className="text-sky-50 text-base leading-relaxed">
            Built with strict server-enforced RBAC, many-to-many contact/company relationships, multi-rep deal teams, FastAPI forecasting, and human-in-the-loop agentic workflows.
          </p>
          <div className="grid grid-cols-1 gap-3 pt-2">
            <div className="flex items-center gap-3 bg-white/10 rounded-xl px-4 py-3 border border-white/15">
              <ShieldCheck className="w-5 h-5 text-emerald-200 shrink-0" />
              <div className="text-sm">Strict role-isolated UI & HTTP 403 backend enforcement</div>
            </div>
            <div className="flex items-center gap-3 bg-white/10 rounded-xl px-4 py-3 border border-white/15">
              <Layers className="w-5 h-5 text-sky-200 shrink-0" />
              <div className="text-sm">Express REST API + FastAPI Intelligence + PostgreSQL/pgvector</div>
            </div>
            <div className="flex items-center gap-3 bg-white/10 rounded-xl px-4 py-3 border border-white/15">
              <Sparkles className="w-5 h-5 text-purple-200 shrink-0" />
              <div className="text-sm">Grounded AI Copilot with citations, guardrails & approvals</div>
            </div>
          </div>
        </div>

        <div className="text-xs text-sky-100/80">
          Project 06 · ClientSphere · Authentic Green / Purple / Sky Blue Edition
        </div>
      </div>

      {/* Right login form */}
      <div className="flex items-center justify-center p-6 sm:p-12 bg-slate-50">
        <div className="w-full max-w-md space-y-6">
          <div>
            <div className="lg:hidden flex items-center gap-2 mb-4">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 via-sky-500 to-purple-600 text-white font-bold flex items-center justify-center text-sm">CS</div>
              <span className="text-lg font-bold text-slate-900">ClientSphere</span>
            </div>
            <h2 className="text-2xl font-bold text-slate-900">Sign in to workspace</h2>
            <p className="text-sm text-slate-500 mt-1">Select a role below to experience strict role-based navigation.</p>
          </div>

          <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Work Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>
            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" /> {error}
              </div>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 via-sky-600 to-purple-600 hover:opacity-95 text-white text-sm font-semibold flex items-center justify-center gap-2 transition disabled:opacity-60"
            >
              {busy ? 'Signing in...' : 'Sign In'} <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Quick-Fill Demo Roles</div>
            <div className="grid grid-cols-1 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => { setEmail(acc.email); setPassword(acc.pw); setError(null); }}
                  className={`text-left px-3.5 py-2.5 rounded-xl border transition ${acc.cls}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">{acc.label}</span>
                    <span className="text-[11px] opacity-75 font-mono">{acc.email}</span>
                  </div>
                  <div className="text-[11px] opacity-80 mt-0.5">{acc.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
