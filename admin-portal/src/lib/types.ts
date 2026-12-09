export interface Organization {
  id: string;
  name: string;
  slug: string;
  status: string;
}

export interface Store {
  id: string;
  org_id: string;
  store_code: string;
  name: string;
  timezone: string;
  is_active: boolean;
}

export interface StoreHeartbeat {
  store_id: string;
  last_seen_at: string;
  app_version: string;
  pending_sync_count: number;
  last_error: string | null;
}

export interface DailySummary {
  id: string;
  store_id: string;
  business_date: string;
  store_name: string;
  gross_sales: number;
  net_sales: number;
  vat_amount: number;
  discount_amount: number;
  settled_orders: number;
  pending_orders: number;
  pending_amount: number;
  void_count: number;
  void_amount: number;
  payment_breakdown: Record<string, { count: number; amount: number }>;
  order_types: Record<string, { count: number; amount: number }>;
  top_items: Array<{ name: string; qty: number; revenue: number }>;
  product_mix?: Array<{ name: string; category: string; qty: number; revenue: number }>;
  category_mix?: Array<{ category: string; qty: number; revenue: number }>;
  crew_performance?: Array<{ name: string; orders: number; net_sales: number }>;
  latest_z_counter: number | null;
  latest_ngrt: number | null;
  latest_z_timestamp: string | null;
  latest_z_text?: string | null;
  synced_at: string;
}

export interface SyncedOrder {
  id: string;
  store_id: string;
  local_order_id: number;
  order_no: string;
  invoice_no: string;
  business_date: string;
  order_type: string;
  status: string;
  gross_total: number;
  net_total: number;
  vat_amount: number;
  discount_amount: number;
  discount_type: string | null;
  payment_method: string;
  cashier_name: string;
  items: Array<{
    product_id?: number;
    product_name: string;
    quantity: number;
    price: number;
  }>;
  ordered_at: string;
}

export interface SyncedAuditLog {
  id: string;
  store_id: string;
  local_log_id: number;
  event_type: string;
  order_no: string;
  amount: number;
  actor_name: string;
  reason: string;
  occurred_at: string;
}

export interface SyncedActivityLog {
  id: string;
  store_id: string;
  local_log_id: number;
  trxn_no: string;
  event_type: string;
  description: string;
  actor_name: string;
  order_no: string;
  reference_no: string;
  date_range: string;
  details: Record<string, unknown>;
  occurred_at: string;
}
