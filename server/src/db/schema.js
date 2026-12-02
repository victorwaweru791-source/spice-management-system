export function initializeSchema(db) {
  db.exec(`
    -- Users & Role-Based Access Control
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('Admin', 'Warehouse Manager', 'Quality Assurance', 'Sales', 'Client')),
      customer_id INTEGER REFERENCES customers(id),
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Password Reset Codes
    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      code TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Suppliers & Procurement Vendors
    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      contact_person TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      origin_country TEXT NOT NULL,
      origin_region TEXT NOT NULL,
      quality_rating REAL NOT NULL DEFAULT 4.5 CHECK (quality_rating >= 1 AND quality_rating <= 5),
      certifications TEXT NOT NULL DEFAULT 'HACCP, ISO 22000',
      lead_time_days INTEGER NOT NULL DEFAULT 14,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Master Spice & Blend SKU Catalog
    CREATE TABLE IF NOT EXISTS spices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      botanical_name TEXT DEFAULT '',
      category TEXT NOT NULL CHECK (category IN ('Whole Spice', 'Ground Spice', 'Signature Blend', 'Herb & Leaf', 'Seed & Pod', 'Cereal & Grain')),
      is_blend INTEGER NOT NULL DEFAULT 0,
      default_unit TEXT NOT NULL DEFAULT 'kg' CHECK (default_unit IN ('g', 'kg', 'sack_25kg', 'sack_50kg', 'jar_100g', 'pouch_500g')),
      reorder_level_grams REAL NOT NULL DEFAULT 5000,
      shelf_life_days INTEGER NOT NULL DEFAULT 365,
      target_moisture_max REAL NOT NULL DEFAULT 10.0,
      selling_price_per_kg REAL NOT NULL DEFAULT 25.0,
      standard_cost_per_kg REAL NOT NULL DEFAULT 12.0,
      storage_zone TEXT NOT NULL DEFAULT 'Ambient Dry Vault A',
      image_url TEXT NOT NULL DEFAULT '/images/spices/garam-masala.jpg',
      description TEXT DEFAULT '',
      culinary_uses TEXT DEFAULT '',
      health_benefits TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Custom Retail / Wholesale Pack Sizes & KSh Prices per Spice
    CREATE TABLE IF NOT EXISTS spice_packs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      spice_id INTEGER NOT NULL REFERENCES spices(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      grams REAL NOT NULL CHECK (grams > 0),
      price_kes REAL NOT NULL CHECK (price_kes >= 0),
      is_default INTEGER NOT NULL DEFAULT 0
    );

    -- Purchase Orders
    CREATE TABLE IF NOT EXISTS purchase_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      po_number TEXT NOT NULL UNIQUE,
      supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
      status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Ordered', 'In Transit', 'Received', 'Cancelled')),
      order_date TEXT NOT NULL,
      expected_date TEXT NOT NULL,
      received_date TEXT,
      shipping_cost REAL NOT NULL DEFAULT 0,
      customs_duty REAL NOT NULL DEFAULT 0,
      subtotal REAL NOT NULL DEFAULT 0,
      total_landed_cost REAL NOT NULL DEFAULT 0,
      created_by INTEGER REFERENCES users(id),
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS po_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      po_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
      spice_id INTEGER NOT NULL REFERENCES spices(id),
      ordered_qty REAL NOT NULL,
      unit TEXT NOT NULL CHECK (ordered_qty > 0 AND unit IN ('g', 'kg', 'sack_25kg', 'sack_50kg', 'jar_100g', 'pouch_500g')),
      grams_total REAL NOT NULL,
      unit_price REAL NOT NULL,
      line_total REAL NOT NULL,
      received_batch_id INTEGER
    );

    -- Traceable Inventory Batches (Raw & Finished Blends)
    CREATE TABLE IF NOT EXISTS batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_number TEXT NOT NULL UNIQUE,
      barcode TEXT NOT NULL UNIQUE,
      spice_id INTEGER NOT NULL REFERENCES spices(id),
      supplier_id INTEGER REFERENCES suppliers(id),
      po_id INTEGER REFERENCES purchase_orders(id),
      origin_location TEXT NOT NULL,
      harvest_lot TEXT DEFAULT '',
      initial_grams REAL NOT NULL,
      remaining_grams REAL NOT NULL,
      storage_unit TEXT NOT NULL DEFAULT 'kg' CHECK (storage_unit IN ('g', 'kg', 'sack_25kg', 'sack_50kg', 'jar_100g', 'pouch_500g')),
      landed_cost_per_kg REAL NOT NULL DEFAULT 0,
      received_date TEXT NOT NULL,
      expiry_date TEXT NOT NULL,
      moisture_pct REAL NOT NULL DEFAULT 8.5,
      aroma_score REAL NOT NULL DEFAULT 95.0,
      qa_status TEXT NOT NULL DEFAULT 'Pending' CHECK (qa_status IN ('Pending', 'Passed', 'Quarantine', 'Failed')),
      batch_type TEXT NOT NULL DEFAULT 'Raw' CHECK (batch_type IN ('Raw', 'Blend', 'Packaged')),
      warehouse_bin TEXT NOT NULL DEFAULT 'A-01',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Quality Control & HACCP / ISO Inspections
    CREATE TABLE IF NOT EXISTS qa_inspections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
      inspector_id INTEGER REFERENCES users(id),
      inspection_date TEXT NOT NULL,
      moisture_pct REAL NOT NULL,
      aroma_score REAL NOT NULL,
      foreign_matter_pct REAL NOT NULL DEFAULT 0.0,
      microbial_pass INTEGER NOT NULL DEFAULT 1,
      aflatoxin_ppb REAL NOT NULL DEFAULT 1.2,
      lab_certificate_ref TEXT NOT NULL,
      decision TEXT NOT NULL CHECK (decision IN ('Passed', 'Quarantine', 'Failed')),
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Proprietary Blend Recipes (BOM)
    CREATE TABLE IF NOT EXISTS recipes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      output_spice_id INTEGER NOT NULL REFERENCES spices(id),
      expected_yield_pct REAL NOT NULL DEFAULT 96.0,
      process_steps TEXT NOT NULL DEFAULT 'Clean -> Roast -> Grind -> Blend -> Sieve -> Pack',
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS recipe_ingredients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
      spice_id INTEGER NOT NULL REFERENCES spices(id),
      ratio_pct REAL NOT NULL CHECK (ratio_pct > 0 AND ratio_pct <= 100),
      prep_note TEXT DEFAULT ''
    );

    -- Blending & Production Runs
    CREATE TABLE IF NOT EXISTS production_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_number TEXT NOT NULL UNIQUE,
      recipe_id INTEGER NOT NULL REFERENCES recipes(id),
      target_input_grams REAL NOT NULL,
      actual_output_grams REAL,
      yield_pct REAL,
      weight_loss_grams REAL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Scheduled' CHECK (status IN ('Scheduled', 'Cleaning & Grinding', 'Blending', 'Completed', 'Cancelled')),
      scheduled_date TEXT NOT NULL,
      completed_date TEXT,
      output_batch_id INTEGER REFERENCES batches(id),
      operator_id INTEGER REFERENCES users(id),
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Traceability link: which raw batches were consumed by which production run (FEFO)
    CREATE TABLE IF NOT EXISTS production_consumptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      production_run_id INTEGER NOT NULL REFERENCES production_runs(id) ON DELETE CASCADE,
      source_batch_id INTEGER NOT NULL REFERENCES batches(id),
      spice_id INTEGER NOT NULL REFERENCES spices(id),
      grams_consumed REAL NOT NULL,
      cost_allocated REAL NOT NULL
    );

    -- Wholesale & Retail Customers with Pricing Tiers
    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      contact_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      pricing_tier TEXT NOT NULL DEFAULT 'Wholesale Tier A' CHECK (pricing_tier IN ('Retail', 'Wholesale Tier A', 'Wholesale Tier B', 'Distributor')),
      discount_pct REAL NOT NULL DEFAULT 10.0,
      payment_terms TEXT NOT NULL DEFAULT 'Net 30',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Sales Orders & Fulfillment
    CREATE TABLE IF NOT EXISTS sales_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      channel TEXT NOT NULL DEFAULT 'Wholesale' CHECK (channel IN ('Wholesale', 'Retail', 'Export')),
      status TEXT NOT NULL DEFAULT 'Confirmed' CHECK (status IN ('Draft', 'Confirmed', 'Packing', 'Dispatched', 'Delivered', 'Cancelled')),
      order_date TEXT NOT NULL,
      dispatch_date TEXT,
      tracking_number TEXT DEFAULT '',
      subtotal REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      created_by INTEGER REFERENCES users(id),
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sales_order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
      spice_id INTEGER NOT NULL REFERENCES spices(id),
      batch_id INTEGER REFERENCES batches(id),
      quantity REAL NOT NULL,
      unit TEXT NOT NULL CHECK (unit IN ('g', 'kg', 'sack_25kg', 'sack_50kg', 'jar_100g', 'pouch_500g')),
      pack_label TEXT DEFAULT '',
      grams_total REAL NOT NULL,
      unit_price REAL NOT NULL,
      cost_per_kg REAL NOT NULL DEFAULT 0,
      line_total REAL NOT NULL
    );

    -- Stock Movement Ledger (Intake, FEFO Deduction, Production Output, Order Dispatch, Wastage/Adjustment)
    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
      movement_type TEXT NOT NULL CHECK (movement_type IN ('PO_RECEIPT', 'PRODUCTION_CONSUME', 'PRODUCTION_OUTPUT', 'ORDER_DISPATCH', 'WASTAGE', 'ADJUSTMENT')),
      grams_delta REAL NOT NULL,
      reference_type TEXT NOT NULL,
      reference_id TEXT NOT NULL,
      performed_by INTEGER REFERENCES users(id),
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Immutable System Audit Logs
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id),
      user_name TEXT NOT NULL,
      user_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Recorded Customer Assistant Conversations & Messages
    CREATE TABLE IF NOT EXISTS chat_conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL DEFAULT 'Spice Assistant Chat',
      status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Needs Human', 'Resolved')),
      handoff_reason TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
      sender_type TEXT NOT NULL CHECK (sender_type IN ('customer', 'bot', 'admin')),
      sender_name TEXT NOT NULL,
      content TEXT NOT NULL,
      structured_json TEXT DEFAULT NULL,
      admin_comment TEXT DEFAULT '',
      edited_by_admin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}
