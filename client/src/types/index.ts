export type Role = 'Admin' | 'Warehouse Manager' | 'Quality Assurance' | 'Sales' | 'Client';

export type UnitType = 'g' | 'kg' | 'sack_25kg' | 'sack_50kg' | 'jar_100g' | 'pouch_500g';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  customer_id?: number | null;
  active?: number;
  created_at?: string;
}

export interface SpicePack {
  id: number;
  spice_id: number;
  label: string;
  grams: number;
  price_kes: number;
  is_default: number;
}

export interface Spice {
  id: number;
  sku: string;
  name: string;
  botanical_name: string;
  category: string;
  is_blend: number;
  default_unit: UnitType;
  reorder_level_grams: number;
  shelf_life_days: number;
  target_moisture_max: number;
  selling_price_per_kg: number;
  standard_cost_per_kg: number;
  storage_zone: string;
  image_url: string;
  description: string;
  culinary_uses?: string;
  health_benefits?: string;
  available_grams: number;
  quarantine_grams: number;
  pending_grams: number;
  total_grams: number;
  active_batches: number;
  nearest_expiry: string | null;
  available_in_default_unit: number;
  low_stock: boolean;
  packs?: SpicePack[];
}

export interface Batch {
  id: number;
  batch_number: string;
  barcode: string;
  spice_id: number;
  spice_name: string;
  spice_sku: string;
  spice_category: string;
  image_url?: string;
  supplier_id: number | null;
  supplier_name: string | null;
  po_id: number | null;
  origin_location: string;
  harvest_lot: string;
  initial_grams: number;
  remaining_grams: number;
  remaining_kg: number;
  storage_unit: UnitType;
  remaining_in_unit: number;
  landed_cost_per_kg: number;
  received_date: string;
  expiry_date: string;
  days_to_expiry: number;
  fefo_alert: boolean;
  moisture_pct: number;
  target_moisture_max: number;
  aroma_score: number;
  qa_status: 'Pending' | 'Passed' | 'Quarantine' | 'Failed';
  batch_type: 'Raw' | 'Blend' | 'Packaged';
  warehouse_bin: string;
}

export interface Supplier {
  id: number;
  name: string;
  contact_person: string;
  email: string;
  phone: string;
  origin_country: string;
  origin_region: string;
  quality_rating: number;
  certifications: string;
  lead_time_days: number;
  notes: string;
  total_orders: number;
  total_spend: number;
}

export interface PurchaseOrderItem {
  id: number;
  spice_id: number;
  spice_name: string;
  spice_sku: string;
  ordered_qty: number;
  unit: UnitType;
  grams_total: number;
  unit_price: number;
  line_total: number;
  received_batch_id: number | null;
  batch_number: string | null;
}

export interface PurchaseOrder {
  id: number;
  po_number: string;
  supplier_id: number;
  supplier_name: string;
  origin_country: string;
  origin_region: string;
  status: 'Draft' | 'Ordered' | 'In Transit' | 'Received' | 'Cancelled';
  order_date: string;
  expected_date: string;
  received_date: string | null;
  shipping_cost: number;
  customs_duty: number;
  subtotal: number;
  total_landed_cost: number;
  created_by_name: string;
  notes: string;
  items: PurchaseOrderItem[];
}

export interface RecipeIngredient {
  id: number;
  spice_id: number;
  spice_name: string;
  spice_sku: string;
  ratio_pct: number;
  prep_note: string;
  standard_cost_per_kg: number;
  available_grams: number;
}

export interface Recipe {
  id: number;
  code: string;
  name: string;
  output_spice_id: number;
  output_spice_name: string;
  output_sku: string;
  image_url?: string;
  selling_price_per_kg: number;
  expected_yield_pct: number;
  estimated_cost_per_kg: number;
  process_steps: string;
  notes: string;
  ingredients: RecipeIngredient[];
}

export interface ProductionRun {
  id: number;
  run_number: string;
  recipe_id: number;
  recipe_name: string;
  recipe_code: string;
  output_spice_name: string;
  output_sku: string;
  target_input_grams: number;
  actual_output_grams: number | null;
  yield_pct: number | null;
  weight_loss_grams: number;
  status: string;
  scheduled_date: string;
  completed_date: string | null;
  output_batch_id: number | null;
  output_batch_number: string | null;
  operator_name: string;
  notes: string;
  consumptions: {
    id: number;
    source_batch_id: number;
    batch_number: string;
    spice_name: string;
    spice_sku: string;
    grams_consumed: number;
    cost_allocated: number;
  }[];
}

export interface QAInspection {
  id: number;
  batch_id: number;
  batch_number: string;
  spice_name: string;
  spice_sku: string;
  inspector_name: string;
  inspection_date: string;
  moisture_pct: number;
  target_moisture_max: number;
  aroma_score: number;
  foreign_matter_pct: number;
  microbial_pass: number;
  aflatoxin_ppb: number;
  lab_certificate_ref: string;
  decision: 'Passed' | 'Quarantine' | 'Failed';
  notes: string;
}

export interface Customer {
  id: number;
  name: string;
  contact_name: string;
  email: string;
  phone: string;
  address: string;
  pricing_tier: 'Retail' | 'Wholesale Tier A' | 'Wholesale Tier B' | 'Distributor';
  discount_pct: number;
  payment_terms: string;
  total_orders: number;
  lifetime_spend: number;
}

export interface SalesOrderItem {
  id: number;
  spice_id: number;
  spice_name: string;
  spice_sku: string;
  batch_id: number | null;
  batch_number: string | null;
  quantity: number;
  unit: UnitType;
  pack_label?: string;
  grams_total: number;
  unit_price: number;
  cost_per_kg: number;
  line_total: number;
}

export interface SalesOrder {
  id: number;
  order_number: string;
  customer_id: number;
  customer_name: string;
  contact_name: string;
  customer_email: string;
  customer_address: string;
  pricing_tier: string;
  discount_pct: number;
  payment_terms: string;
  channel: string;
  status: 'Draft' | 'Confirmed' | 'Packing' | 'Dispatched' | 'Delivered' | 'Cancelled';
  order_date: string;
  dispatch_date: string | null;
  tracking_number: string;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  notes: string;
  items: SalesOrderItem[];
}
