export type UserRole = 'admin' | 'sales_manager' | 'sales_rep' | 'marketing' | 'support';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  roleLabel: string;
  title: string;
  tenantId: string;
  teamId: string | null;
  allowedModules: string[];
}

export type NavSection =
  | 'dashboard'
  | 'leads'
  | 'relationships'
  | 'pipeline'
  | 'activities'
  | 'imports'
  | 'automation'
  | 'forecasting'
  | 'integrations'
  | 'ai'
  | 'admin';

export interface Lead {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string | null;
  company_name: string | null;
  source: string;
  status: string;
  score: number;
  score_factors: Array<{ factor: string; delta: number }>;
  owner_name?: string;
  version: number;
  created_at: string;
}

export interface Company {
  id: string;
  name: string;
  domain: string | null;
  industry: string | null;
  size_band: string | null;
  annual_revenue: number;
  health_score: number;
  owner_name?: string;
  contact_count?: number;
  deal_count?: number;
}

export interface ContactCompanyLink {
  id: string;
  contact_id: string;
  company_id: string;
  company_name: string;
  relationship_role: string;
  is_primary: number;
}

export interface Contact {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string | null;
  job_title: string | null;
  email_consent: number;
  call_consent: number;
  owner_name?: string;
  companies: ContactCompanyLink[];
}

export interface OpportunityTeamMember {
  id: string;
  user_id: string;
  full_name: string;
  role: string;
  member_role: string;
  split_percent: number;
}

export interface Opportunity {
  id: string;
  title: string;
  stage: string;
  amount: number;
  probability: number;
  expected_close_date: string | null;
  status: string;
  version: number;
  company_name?: string;
  contact_name?: string;
  owner_name?: string;
  team_members: OpportunityTeamMember[];
}

export interface Activity {
  id: string;
  entity_type: string;
  entity_id: string;
  activity_type: string;
  subject: string;
  body: string;
  status: string;
  due_at: string | null;
  owner_name?: string;
  created_at: string;
}
