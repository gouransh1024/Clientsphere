'use client';
import React from 'react';
import {
  LayoutDashboard,
  UserPlus,
  Building2,
  Kanban,
  CalendarCheck,
  UploadCloud,
  Workflow,
  TrendingUp,
  PlugZap,
  Sparkles,
  ShieldCheck,
  LogOut,
} from 'lucide-react';
import { AuthUser, NavSection, UserRole } from '@/lib/types';

interface NavItem {
  id: NavSection;
  label: string;
  permissionKey: string;
  group: 'Workspace' | 'Operations' | 'Intelligence' | 'Administration';
  icon: React.ComponentType<{ className?: string }>;
  accent: 'green' | 'purple' | 'sky';
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Overview', permissionKey: 'dashboard', group: 'Workspace', icon: LayoutDashboard, accent: 'sky' },
  { id: 'leads', label: 'Leads & Scoring', permissionKey: 'leads', group: 'Workspace', icon: UserPlus, accent: 'green' },
  { id: 'relationships', label: 'Contacts & Companies', permissionKey: 'contacts', group: 'Workspace', icon: Building2, accent: 'sky' },
  { id: 'pipeline', label: 'Pipeline Kanban', permissionKey: 'opportunities', group: 'Workspace', icon: Kanban, accent: 'purple' },
  { id: 'activities', label: 'Activities & Tasks', permissionKey: 'activities', group: 'Workspace', icon: CalendarCheck, accent: 'green' },
  { id: 'imports', label: 'Import & Dedup', permissionKey: 'imports', group: 'Operations', icon: UploadCloud, accent: 'sky' },
  { id: 'automation', label: 'Workflow Automation', permissionKey: 'automation', group: 'Operations', icon: Workflow, accent: 'purple' },
  { id: 'integrations', label: 'Integrations & Consent', permissionKey: 'integrations', group: 'Operations', icon: PlugZap, accent: 'green' },
  { id: 'forecasting', label: 'Forecasting & Velocity', permissionKey: 'forecasting', group: 'Intelligence', icon: TrendingUp, accent: 'green' },
  { id: 'ai', label: 'AI Copilot & Approvals', permissionKey: 'aiAssistant', group: 'Intelligence', icon: Sparkles, accent: 'purple' },
  { id: 'admin', label: 'Admin & Audit Center', permissionKey: 'adminPanel', group: 'Administration', icon: ShieldCheck, accent: 'purple' },
];

const ROLE_BADGE_STYLES: Record<UserRole, string> = {
  admin: 'bg-purple-100 text-purple-800 border-purple-200',
  sales_manager: 'bg-sky-100 text-sky-800 border-sky-200',
  sales_rep: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  marketing: 'bg-sky-50 text-sky-700 border-sky-200',
  support: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export function Sidebar({
  user,
  active,
  onSelect,
  onLogout,
}: {
  user: AuthUser;
  active: NavSection;
  onSelect: (s: NavSection) => void;
  onLogout: () => void;
}) {
  // STRICT UI CATEGORIZATION: Only render items explicitly permitted for this role
  const visibleItems = NAV_ITEMS.filter((item) => user.allowedModules.includes(item.permissionKey));
  const groups = ['Workspace', 'Operations', 'Intelligence', 'Administration'] as const;

  return (
    <aside className="w-64 shrink-0 bg-white border-r border-slate-200 flex flex-col h-screen sticky top-0">
      {/* Brand header with authentic green / purple / sky blue gradient */}
      <div className="px-5 py-5 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 via-sky-500 to-purple-600 flex items-center justify-center text-white font-bold shadow-sm">
            CS
          </div>
          <div>
            <div className="text-base font-bold tracking-tight text-slate-900">ClientSphere</div>
            <div className="text-[11px] font-medium text-slate-500">Enterprise CRM Suite</div>
          </div>
        </div>
      </div>

      {/* Role-scoped navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {groups.map((group) => {
          const groupItems = visibleItems.filter((i) => i.group === group);
          if (groupItems.length === 0) return null;
          return (
            <div key={group}>
              <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {group}
              </div>
              <div className="space-y-1">
                {groupItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = active === item.id;
                  const activeCls =
                    item.accent === 'green'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : item.accent === 'purple'
                      ? 'bg-purple-50 text-purple-800 border-purple-200'
                      : 'bg-sky-50 text-sky-800 border-sky-200';
                  const iconCls = isActive
                    ? item.accent === 'green'
                      ? 'text-emerald-600'
                      : item.accent === 'purple'
                      ? 'text-purple-600'
                      : 'text-sky-600'
                    : 'text-slate-400';
                  return (
                    <button
                      key={item.id}
                      onClick={() => onSelect(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium border transition ${
                        isActive ? activeCls : 'border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <Icon className={`w-4 h-4 ${iconCls}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Signed-in user card */}
      <div className="p-3 border-t border-slate-100 bg-slate-50/70">
        <div className="p-2.5 rounded-xl bg-white border border-slate-200/80 shadow-xs">
          <div className="text-sm font-semibold text-slate-900 truncate">{user.fullName}</div>
          <div className="text-xs text-slate-500 truncate mb-2">{user.email}</div>
          <div className="flex items-center justify-between gap-2">
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${ROLE_BADGE_STYLES[user.role]}`}>
              {user.roleLabel}
            </span>
            <button
              onClick={onLogout}
              title="Sign out"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
