import type { FormStep, LogicRule } from "@/types";

export type CommercialFrequency = "weekly" | "biweekly" | "monthly";

export interface CommercialIntelligenceSettings {
  id: string;
  client_id: string;
  frequency: CommercialFrequency;
  meta_account_ids: string[];
  parser_pattern: string;
  parser_group: number;
  public_slug: string | null;
  is_active: boolean;
  automation_enabled: boolean;
  send_weekdays: number[];
  minimum_leads: number;
  minimum_active_days: number;
  last_automation_check_at: string | null;
  last_automation_status: "waiting" | "deferred" | "sent" | "partial" | "error" | null;
  last_automation_reason: string | null;
  last_automatic_collection_at: string | null;
  last_manual_send_at: string | null;
}

export interface CommercialEmailDelivery {
  id: string;
  collection_id: string;
  broker_id: string | null;
  recipient_email: string;
  status: "pending" | "sent" | "failed";
  attempts: number;
  last_error: string | null;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
  delivery_type: "automatic" | "manual";
  broker_name?: string;
  collection_name?: string;
}

export interface CommercialBroker {
  id: string;
  client_id: string;
  name: string;
  /** Opcional: sem e-mail o corretor responde pelo link fixo, mas não recebe os envios. */
  email: string | null;
  phone: string | null;
  meta_account_ids: string[];
  is_active: boolean;
  /** Identificou-se digitando o nome no formulário público. */
  self_registered?: boolean;
  created_at: string;
}

export interface CommercialTemplate {
  id: string;
  name: string;
  description: string | null;
  week_number: number | null;
  questions: FormStep[];
  logic_rules: LogicRule[];
  is_system: boolean;
}

export interface CommercialDevelopment {
  name: string;
  campaignIds: string[];
  campaignNames: string[];
  spend: number;
  leads: number;
  impressions: number;
  clicks: number;
  platformAccountIds?: string[];
}

export interface CommercialCollection {
  id: string;
  client_id: string;
  template_id: string | null;
  name: string;
  slug: string;
  period_start: string;
  period_end: string;
  status: "draft" | "published" | "closed" | "archived";
  developments: CommercialDevelopment[];
  meta_snapshot: Record<string, unknown>;
  ai_diagnosis: CommercialDiagnosis | null;
  response_count?: number;
  expected_responses?: number;
  expected_by_broker?: Record<string, number>;
  created_at: string;
}

export interface CommercialResponse {
  id: string;
  collection_id: string;
  broker_id: string;
  development_name: string;
  answers: Record<string, unknown>;
  score: number | null;
  objection: string | null;
  completed_at: string;
  broker_name?: string;
  collection_name?: string;
}

export interface CommercialDiagnosis {
  generatedAt: string;
  executiveSummary: string;
  recommendations: string[];
  highlights: string[];
  risks: string[];
}

export interface CommercialDashboard {
  responseRate: number;
  totalResponses: number;
  expectedResponses: number;
  byBroker: Array<{ id: string; name: string; responses: number; expected: number }>;
  byDevelopment: Array<{ name: string; responses: number; averageScore: number; leads: number; spend: number }>;
  weeklyEvolution: Array<{ label: string; responses: number; averageScore: number }>;
  objections: Array<{ label: string; count: number }>;
}
