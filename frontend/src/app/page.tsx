'use client';
import React, { useState } from 'react';
import { useAuth } from '@/providers/AppProviders';
import { NavSection } from '@/lib/types';
import { Sidebar } from '@/components/Sidebar';
import { LoginView } from '@/components/LoginView';
import { DashboardView } from '@/components/DashboardView';
import { LeadsView } from '@/components/LeadsView';
import { ContactsCompaniesView } from '@/components/ContactsCompaniesView';
import { PipelineKanbanView } from '@/components/PipelineKanbanView';
import { ActivitiesView } from '@/components/ActivitiesView';
import { ImportWizardView } from '@/components/ImportWizardView';
import { AutomationView } from '@/components/AutomationView';
import { ForecastingView } from '@/components/ForecastingView';
import { IntegrationsView } from '@/components/IntegrationsView';
import { AiAssistantView } from '@/components/AiAssistantView';
import { AdminPanelView } from '@/components/AdminPanelView';

const SECTION_PERMISSION_MAP: Record<NavSection, string> = {
  dashboard: 'dashboard',
  leads: 'leads',
  relationships: 'contacts',
  pipeline: 'opportunities',
  activities: 'activities',
  imports: 'imports',
  automation: 'automation',
  forecasting: 'forecasting',
  integrations: 'integrations',
  ai: 'aiAssistant',
  admin: 'adminPanel',
};

export default function HomePage() {
  const { user, isLoading, logout, canAccess } = useAuth();
  const [active, setActive] = useState<NavSection>('dashboard');

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm font-medium text-slate-500">
        Initializing ClientSphere...
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  // Defense-in-depth: if current tab is not authorized after role change, fall back to dashboard
  const safeActive: NavSection = canAccess(SECTION_PERMISSION_MAP[active]) ? active : 'dashboard';

  const renderSection = () => {
    switch (safeActive) {
      case 'dashboard': return <DashboardView onNavigate={setActive} />;
      case 'leads': return <LeadsView />;
      case 'relationships': return <ContactsCompaniesView />;
      case 'pipeline': return <PipelineKanbanView />;
      case 'activities': return <ActivitiesView />;
      case 'imports': return <ImportWizardView />;
      case 'automation': return <AutomationView />;
      case 'forecasting': return <ForecastingView />;
      case 'integrations': return <IntegrationsView />;
      case 'ai': return <AiAssistantView />;
      case 'admin': return <AdminPanelView />;
      default: return <DashboardView onNavigate={setActive} />;
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50">
      <Sidebar user={user} active={safeActive} onSelect={setActive} onLogout={logout} />
      <main className="flex-1 min-w-0 p-6 lg:p-8 max-w-[1440px] mx-auto w-full">
        {renderSection()}
      </main>
    </div>
  );
}
