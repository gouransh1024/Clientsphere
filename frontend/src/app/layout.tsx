import type { Metadata } from 'next';
import './globals.css';
import { AppProviders } from '@/providers/AppProviders';

export const metadata: Metadata = {
  title: 'ClientSphere — Enterprise CRM & Workflow Automation',
  description: 'Role-based enterprise CRM, sales pipeline Kanban, workflow automation, forecasting, and grounded AI Copilot.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
