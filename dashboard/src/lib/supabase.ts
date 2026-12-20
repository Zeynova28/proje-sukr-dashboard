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
  code: string;
  name: string;
  description: string | null;
  location: string | null;
  start_date: string | null;
  end_date: string | null;
  approved_budget?: number | null;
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

export type WorkSection =
  | 'hafriyat'
  | 'temel'
  | 'kaba'
  | 'duvar'
  | 'cati'
  | 'mekanik'
  | 'ince'
  | 'elektrik'
  | 'sosyal_tesis'
  | 'peyzaj'
  | 'cevre_duzenleme'
  | 'otopark';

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
  paid_amount?: number | null;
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

export type UserRole = 'admin' | 'user';
export type CustomerRole = 'muteahhit' | 'sef' | 'isci';
export type UserPlan = 'free' | 'individual' | 'team' | 'pro' | 'enterprise';

export interface Profile {
  id: string;
  user_code?: string | null;
  email: string;
  first_name?: string | null;
  last_name?: string | null;
  full_name: string | null;
  company?: string | null;
  position?: string | null;
  role: UserRole;
  customer_role?: CustomerRole | null;
  plan: UserPlan;
  plan_status: 'inactive' | 'active';
  team_leader_id?: string | null;
  assigned_project_ids?: string[] | null;
  created_at: string;
  updated_at?: string;
}


export interface DiaryWorkEntry {
  id: string;
  name: string;
  quantity: number | string;
  unit: string;
  unitPrice?: string;
  progress: number;
  note?: string;
}

export interface DiaryMaterialEntry {
  id: string;
  name: string;
  quantity: number | string;
  unit: string;
  note?: string;
}

export interface DiaryIssueEntry {
  id: string;
  title: string;
  description: string;
}

export interface DiaryMeasureEntry {
  id: string;
  text: string;
}

export interface DiaryHighlightEntry {
  id: string;
  text: string;
  done: boolean;
}

export interface DiaryAttachmentEntry {
  id: string;
  category: 'photo' | 'report' | 'document';
  title: string;
  url: string;
}

export interface SiteDiary {
  id: string;
  project_id: string;
  diary_date: string;
  weather: string;
  temperature: number;
  tech_count: number;
  master_count: number;
  worker_count: number;
  other_count: number;
  prev_total_count: number;
  concrete_volume: number;
  notes: string;
  works: DiaryWorkEntry[];
  materials: DiaryMaterialEntry[];
  issues: DiaryIssueEntry[];
  measures: DiaryMeasureEntry[];
  highlights: DiaryHighlightEntry[];
  attachments: DiaryAttachmentEntry[];
  created_at: string;
  updated_at: string;
}


export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface ProjectTask {
  id: string;
  project_id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignee: string;
  block_name: string;
  due_date: string | null;
  created_at: string;
  updated_at: string;
}

export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';

export interface TicketComment {
  id: string;
  author: string;
  message: string;
  created_at: string;
}

export interface SupportTicket {
  id: string;
  project_id: string;
  ticket_no: string;
  subject: string;
  category: string;
  priority: TaskPriority;
  status: TicketStatus;
  requester_name: string;
  requester_email: string;
  description: string;
  comments: TicketComment[];
  created_at: string;
  updated_at: string;
}

export type FloorElementType = 'room' | 'wall' | 'door' | 'window' | 'column' | 'label';

export interface FloorPlanElement {
  id: string;
  type: FloorElementType;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  x2?: number;
  y2?: number;
  color: string;
  rotation?: number;
}

export interface FloorPlan {
  id: string;
  project_id: string;
  name: string;
  floor_name: string;
  width_m: number;
  height_m: number;
  elements: FloorPlanElement[];
  created_at: string;
  updated_at: string;
}

export interface ModuleRecord {
  id: string;
  project_id: string;
  module_key: string;
  code: string | null;
  title: string;
  party_name: string | null;
  category: string | null;
  quantity: number;
  unit: string | null;
  amount: number;
  status: string;
  record_date: string | null;
  notes: string | null;
  created_at: string;
}

export interface MaterialCategory {
  id: string;
  project_id: string | null;
  parent_id: string | null;
  code: string;
  name: string;
  description: string | null;
  tech_template: string[];
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export interface MaterialUnit {
  id: string;
  code: string;
  name: string;
  unit_type: string;
  symbol: string;
  precision: number;
  is_base: boolean;
  is_active: boolean;
  created_at: string;
}

export interface MaterialUnitConversion {
  id: string;
  from_unit_id: string;
  to_unit_id: string;
  factor: number;
  notes: string | null;
  is_active: boolean;
  created_at: string;
}

export type WarehouseType = 'ana' | 'saha' | 'blok' | 'karantina' | 'iade';

export interface Warehouse {
  id: string;
  project_id: string;
  block_id: string | null;
  code: string;
  name: string;
  warehouse_type: WarehouseType;
  address: string | null;
  manager_name: string | null;
  capacity: string | null;
  description: string | null;
  is_active: boolean;
  created_at: string;
}

export interface WarehouseLocation {
  id: string;
  warehouse_id: string;
  parent_id: string | null;
  code: string;
  name: string;
  storage_type: string | null;
  capacity: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Material {
  id: string;
  project_id: string;
  code: string;
  name: string;
  description: string | null;
  category_id: string | null;
  sub_category_id: string | null;
  material_type: 'sarfi' | 'demirbas' | 'yari_mamul' | 'hizmet';
  brand: string | null;
  manufacturer: string | null;
  model: string | null;
  barcode: string | null;
  qr_code: string | null;
  tech_specs: Record<string, string>;
  base_unit_id: string | null;
  alt_unit_id: string | null;
  conversion_factor: number;
  min_stock: number;
  max_stock: number;
  critical_level: number;
  default_warehouse_id: string | null;
  track_lot: boolean;
  track_expiry: boolean;
  require_qc: boolean;
  default_supplier: string | null;
  lead_time_days: number;
  min_order_qty: number;
  cost_code: string | null;
  is_active: boolean;
  created_at: string;
}
