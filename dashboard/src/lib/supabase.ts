import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder';

// Derleme sırasında env eksik olsa bile çökmez; tarayıcıda tek örnek kullanılır.
const g = globalThis as unknown as { __sb?: SupabaseClient };
export const supabase: SupabaseClient = g.__sb ?? (g.__sb = createClient(supabaseUrl, supabaseAnonKey));

/** Supabase varsayılan 1000 satır sınırını aşmak için sayfalı okuma. */
export async function fetchAll<T>(table: string, projectId: string, order = 'id'): Promise<T[]> {
  const out: T[] = [];
  const size = 1000;
  for (let from = 0; ; from += size) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .eq('project_id', projectId)
      .order(order)
      .range(from, from + size - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < size) break;
  }
  return out;
}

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

export type WorkSection = 'hafriyat' | 'kaba' | 'ince' | 'mekanik' | 'elektrik';

export interface WorkItem {
  id: string;
  project_id: string;
  code: string | null;
  name: string;
  category: string | null;
  section: WorkSection;
  unit: string | null;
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
  weight: number;
  recorded_at: string;
}

export interface Contract {
  id: string;
  project_id: string;
  contractor_name: string;
  scope: string;
  phone: string | null;
  status: 'completed' | 'remaining';
  amount: number | null;
}

export interface BlockNote {
  id: string;
  project_id: string;
  block_id: string;
  note_type: 'ongoing' | 'planned';
  content: string;
}

export interface WeeklySnapshot {
  id: string;
  project_id: string;
  snapshot_date: string;
  overall_progress: number;
  block_breakdown: Record<string, number>;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  role: 'user' | 'admin';
  plan: 'free' | 'pro' | 'enterprise';
  plan_status: 'inactive' | 'active';
  created_at: string;
}
