import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export interface Project {
  id: string;
  name: string;
  description: string | null;
  location: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  created_at: string;
}

export interface Block {
  id: string;
  project_id: string;
  name: string;
  floors: string[];
  sort_order: number;
}

export interface WorkItem {
  id: string;
  project_id: string;
  code: string | null;
  name: string;
  category: string | null;
  weight: number;
  sort_order: number;
}

export interface ProgressEntry {
  id: string;
  project_id: string;
  block_id: string;
  work_item_id: string;
  floor_name: string;
  completion_rate: number;
  recorded_at: string;
}

export interface Contract {
  id: string;
  project_id: string;
  contractor_name: string;
  scope: string;
  status: 'completed' | 'remaining';
  amount: number | null;
}

export interface WeeklySnapshot {
  id: string;
  project_id: string;
  snapshot_date: string;
  overall_progress: number;
  block_breakdown: Record<string, number>;
}
