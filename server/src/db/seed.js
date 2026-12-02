import bcrypt from 'bcryptjs';
import { getDb } from './connection.js';
import { initializeSchema } from './schema.js';

function daysFromToday(deltaDays) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

export function seedDatabase(db, { force = false } = {}) {
  initializeSchema(db);

  const existingUsers = db.prepare('SELECT COUNT(*) as cnt FROM users').get();
  if (existingUsers.cnt > 0 && !force) {
    return false;
  }

  if (force) {
    db.exec(`
      DELETE FROM chat_messages;
      DELETE FROM chat_conversations;
      DELETE FROM password_resets;
      DELETE FROM audit_logs;
      DELETE FROM stock_movements;
      DELETE FROM sales_order_items;
      DELETE FROM sales_orders;
      DELETE FROM customers;
      DELETE FROM production_consumptions;
      DELETE FROM production_runs;
      DELETE FROM recipe_ingredients;
      DELETE FROM recipes;
      DELETE FROM qa_inspections;
      DELETE FROM po_items;
      DELETE FROM batches;
      DELETE FROM purchase_orders;
      DELETE FROM spice_packs;
      DELETE FROM spices;
      DELETE FROM suppliers;
      DELETE FROM users;
    `);
  }

  const hash = (pw) => bcrypt.hashSync(pw, 10);

  // 1. Staff Users (Admin & Warehouse Manager)
  const insertUser = db.prepare(
    `INSERT INTO users (name, email, password_hash, role, active) VALUES (?, ?, ?, ?, 1)`
  );
  const adminId = insertUser.run('Amina Wanjiku', 'admin@spicecraft.co.ke', hash('Admin@2026'), 'Admin').lastInsertRowid;
  const warehouseId = insertUser.run('Brian Ochieng', 'warehouse@spicecraft.co.ke', hash('Warehouse@2026'), 'Warehouse Manager').lastInsertRowid;
  const qaId = insertUser.run('Dr. Priya Nair', 'qa@spicecraft.co.ke', hash('Quality@2026'), 'Quality Assurance').lastInsertRowid;
  const salesId = insertUser.run('Kevin Kamau', 'sales@spicecraft.co.ke', hash('Sales@2026'), 'Sales').lastInsertRowid;

  // 2. Suppliers
  const insertSupplier = db.prepare(
    `INSERT INTO suppliers (name, contact_person, email, phone, origin_country, origin_region, quality_rating, certifications, lead_time_days, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const supMalabar = insertSupplier.run(
    'Malabar Coast Spice Co-op', 'Arjun Menon', 'exports@malabarspices.in', '+91 484 221 9088',
    'India', 'Kerala (Idukki & Wayanad)', 4.9, 'ISO 22000, HACCP, USDA Organic', 18,
    'Turmeric, fenugreek, fennel & star anise.'
  ).lastInsertRowid;
  const supCeylon = insertSupplier.run(
    'Ceylon Royal Cinnamon Estates', 'Kavinda Perera', 'trade@ceylonroyal.lk', '+94 11 268 4410',
    'Sri Lanka', 'Matara & Galle', 4.8, 'ISO 22000, FairTrade, Ceylon GI', 21,
    'True Ceylon cinnamon quills and ground cinnamon.'
  ).lastInsertRowid;
  const supKenya = insertSupplier.run(
    'Rift & Coast Organic Growers', 'Wanjiru Njoroge', 'supply@riftgrowers.co.ke', '+254 722 418 902',
    'Kenya', 'Nakuru, Laikipia & Malindi', 4.8, 'KEBS, HACCP, East Africa Organic', 5,
    'Chia, flax, sesame, mint, rosemary, hibiscus & sea salt.'
  ).lastInsertRowid;
  const supIberia = insertSupplier.run(
    'La Vera Smoked Pimenton S.L.', 'Mateo Serrano', 'pedidos@laverapimenton.es', '+34 927 460 118',
    'Spain', 'Extremadura', 4.7, 'DOP Pimenton de la Vera, ISO 22000', 12,
    'Vibrant sweet & smoked paprika.'
  ).lastInsertRowid;

  // 3. Sun Organics Catalog — Exact 15 Spices, Herbs, Blends & Seeds with Exact Pack Tiers, Uses & Body Benefits
  const insertSpice = db.prepare(
    `INSERT INTO spices (sku, name, botanical_name, category, is_blend, default_unit, reorder_level_grams, shelf_life_days, target_moisture_max, selling_price_per_kg, standard_cost_per_kg, storage_zone, image_url, description, culinary_uses, health_benefits)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertPack = db.prepare(
    `INSERT INTO spice_packs (spice_id, label, grams, price_kes, is_default) VALUES (?, ?, ?, ?, ?)`
  );

  function addSpiceWithPacks({
    sku,
    name,
    botanical,
    category,
    isBlend = 0,
    reorderGrams = 5000,
    shelfDays = 540,
    moistureMax = 10.0,
    costPerKg,
    zone = 'Nairobi Dry Vault A',
    imageUrl,
    description,
    culinaryUses,
    healthBenefits,
    packs,
  }) {
    const largest = packs[packs.length - 1];
    const pricePerKg = Math.round((largest.price / largest.grams) * 1000);
    const id = insertSpice.run(
      sku, name, botanical, category, isBlend, 'g', reorderGrams, shelfDays, moistureMax,
      pricePerKg, costPerKg, zone, imageUrl, description, culinaryUses, healthBenefits
    ).lastInsertRowid;

    packs.forEach((p, idx) => {
      insertPack.run(id, `${p.grams}g`, p.grams, p.price, idx === 0 ? 1 : 0);
    });
    return id;
  }

  const spPaprika = addSpiceWithPacks({
    sku: 'SUN-PAP-01', name: 'Paprika', botanical: 'Capsicum annuum', category: 'Ground Spice',
    costPerKg: 850, imageUrl: '/images/spices/smoked-paprika.jpg',
    description: 'Sweet, vibrant crimson paprika powder made from sun-ripened peppers.',
    culinaryUses: 'Add 1–2 teaspoons to beef or chicken marinades, roasted potatoes, fries, eggs, soups, and rice dishes for rich red color and mild smoky sweetness.',
    healthBenefits: 'Rich in Vitamin A, beta-carotene, and capsaicin antioxidants that support healthy eyesight, skin renewal, immune defense, and balanced circulation.',
    packs: [{ grams: 12, price: 20 }, { grams: 18, price: 30 }, { grams: 30, price: 50 }, { grams: 65, price: 100 }],
  });

  const spMchuzi = addSpiceWithPacks({
    sku: 'SUN-MCH-02', name: 'Mchuzi Mix', botanical: 'Proprietary Formulation', category: 'Signature Blend',
    isBlend: 1, costPerKg: 820, zone: 'Finished Goods Zone F1', imageUrl: '/images/spices/mchuzi-mix.jpg',
    description: 'All-in-one savory Kenyan stew and curry seasoning blend.',
    culinaryUses: 'Stir 1 tablespoon into sautéed onions and tomatoes when cooking beef stew, chicken curry, beans, ndengu, or vegetable mchuzi for thick aroma and rich flavor.',
    healthBenefits: 'Combines turmeric, paprika, fenugreek, and herbs to aid digestion, reduce bloating after heavy meals, and provide natural anti-inflammatory antioxidants.',
    packs: [{ grams: 12, price: 20 }, { grams: 18, price: 30 }, { grams: 30, price: 50 }, { grams: 65, price: 100 }],
  });

  const spTurmeric = addSpiceWithPacks({
    sku: 'SUN-TUR-03', name: 'Turmeric', botanical: 'Curcuma longa', category: 'Ground Spice',
    costPerKg: 780, imageUrl: '/images/spices/turmeric.jpg',
    description: 'Pure golden ground turmeric (Manjano) with earthy warmth and high curcumin.',
    culinaryUses: 'Use ½–1 teaspoon in curries, pilau, scrambled eggs, roasted cauliflower, or whisk into warm milk/lemon tea with a pinch of black pepper.',
    healthBenefits: 'Packed with active curcumin, a powerful natural anti-inflammatory and antioxidant that supports joint comfort, liver detox, brain health, and immunity.',
    packs: [{ grams: 12, price: 20 }, { grams: 18, price: 30 }, { grams: 30, price: 50 }, { grams: 65, price: 100 }],
  });

  const spHibiscus = addSpiceWithPacks({
    sku: 'SUN-HIB-04', name: 'Hibiscus Powder', botanical: 'Hibiscus sabdariffa', category: 'Herb & Leaf',
    costPerKg: 760, imageUrl: '/images/spices/hibiscus-powder.jpg',
    description: 'Tangy, ruby-red dried hibiscus calyx powder bursting with natural vitamin C.',
    culinaryUses: 'Dissolve 1 teaspoon in hot or chilled water with honey and ginger for hibiscus tea, or blend into smoothies, yogurt, oats, and fruit juices.',
    healthBenefits: 'High in anthocyanins and Vitamin C; helps support healthy blood pressure, heart wellness, liver function, and skin radiance.',
    packs: [{ grams: 14, price: 20 }, { grams: 18, price: 30 }, { grams: 35, price: 50 }, { grams: 70, price: 100 }],
  });

  const spChia = addSpiceWithPacks({
    sku: 'SUN-CHI-05', name: 'Chia', botanical: 'Salvia hispanica', category: 'Cereal & Grain',
    costPerKg: 680, imageUrl: '/images/spices/chia-seeds.jpg',
    description: 'Tiny nutrient-dense superfood seeds packed with plant omega-3 and fiber.',
    culinaryUses: 'Soak 1–2 tablespoons in water, milk, or juice for 15 minutes to make chia pudding, or sprinkle directly onto porridge, yogurt, fruit salads, and smoothies.',
    healthBenefits: 'Supports smooth digestion and gut regularity, keeps energy steady, promotes heart health with omega-3 fatty acids, and supports bone strength via calcium.',
    packs: [{ grams: 10, price: 20 }, { grams: 20, price: 30 }, { grams: 40, price: 50 }, { grams: 80, price: 100 }],
  });

  const spFlax = addSpiceWithPacks({
    sku: 'SUN-FLX-06', name: 'Flax', botanical: 'Linum usitatissimum', category: 'Cereal & Grain',
    costPerKg: 650, imageUrl: '/images/spices/flax-seeds.jpg',
    description: 'Wholesome nutty brown flaxseeds rich in dietary fiber and lignans.',
    culinaryUses: 'Sprinkle whole or freshly crushed flaxseeds over morning oats, uji, smoothies, salads, or mix into chapati, mandazi, and bread dough.',
    healthBenefits: 'Helps lower bad cholesterol, supports cardiovascular health, improves bowel regularity, and supports hormonal balance with plant lignans and omega-3.',
    packs: [{ grams: 10, price: 20 }, { grams: 20, price: 30 }, { grams: 40, price: 50 }, { grams: 80, price: 100 }],
  });

  const spSeaSalt = addSpiceWithPacks({
    sku: 'SUN-SLT-07', name: 'Sea Salt', botanical: 'Natural Solar Marine Salt', category: 'Whole Spice',
    costPerKg: 580, imageUrl: '/images/spices/sea-salt.jpg',
    description: 'Unrefined solar-evaporated natural marine salt crystals retaining trace minerals.',
    culinaryUses: 'Use in everyday cooking, grilled nyama choma, salads, roasting vegetables, or dissolve ½ teaspoon in warm water for post-workout hydration.',
    healthBenefits: 'Supplies essential electrolytes (sodium, trace magnesium, and potassium) needed for nerve signaling, muscle function, and balanced body hydration.',
    packs: [{ grams: 10, price: 20 }, { grams: 20, price: 30 }, { grams: 40, price: 50 }, { grams: 80, price: 100 }],
  });

  const spSesame = addSpiceWithPacks({
    sku: 'SUN-SES-08', name: 'Sesame', botanical: 'Sesamum indicum', category: 'Seed & Pod',
    costPerKg: 620, imageUrl: '/images/spices/sesame-seeds.jpg',
    description: 'Delicate nutty sesame seeds (Ufuta) ready for toasting, baking, and garnish.',
    culinaryUses: 'Lightly dry-toast in a pan and sprinkle over stir-fries, bread buns, simsim snacks, roasted vegetables, or blend into homemade tahini paste.',
    healthBenefits: 'Excellent plant source of calcium, copper, magnesium, and healthy fats that strengthen bones, support joint health, and nourish skin and hair.',
    packs: [{ grams: 15, price: 20 }, { grams: 30, price: 30 }, { grams: 60, price: 50 }, { grams: 80, price: 100 }],
  });

  const spMint = addSpiceWithPacks({
    sku: 'SUN-MNT-09', name: 'Mint', botanical: 'Mentha spicata', category: 'Herb & Leaf',
    costPerKg: 1150, imageUrl: '/images/spices/mint.jpg',
    description: 'Crisp, cooling aromatic dried mint leaves (Nanaa) for teas and savory dishes.',
    culinaryUses: 'Steep 1 teaspoon in hot water for refreshing mint tea, mix into yogurt/kachumbari dips, or rub onto lamb, chicken, and potato dishes.',
    healthBenefits: 'Natural menthol soothes upset stomachs, eases indigestion and nausea, clears nasal sinuses, and freshens breath naturally.',
    packs: [{ grams: 20, price: 70 }, { grams: 40, price: 100 }, { grams: 60, price: 210 }, { grams: 160, price: 330 }],
  });

  const spStarAnise = addSpiceWithPacks({
    sku: 'SUN-STA-10', name: 'Star Anise', botanical: 'Illicium verum', category: 'Seed & Pod',
    costPerKg: 1650, imageUrl: '/images/spices/star-anise.jpg',
    description: 'Whole eight-pointed aromatic pods with sweet licorice warmth.',
    culinaryUses: 'Simmer 1–2 whole pods in Kenyan spiced chai, pilau, biryani, beef bone broths, or mulled fruit drinks, then remove before serving.',
    healthBenefits: 'Contains shikimic acid and anethole compounds prized for easing coughs and sore throats, fighting microbes, and calming digestive gas.',
    packs: [{ grams: 50, price: 150 }, { grams: 100, price: 300 }],
  });

  const spFenugreek = addSpiceWithPacks({
    sku: 'SUN-FEN-11', name: 'Fenugreek', botanical: 'Trigonella foenum-graecum', category: 'Seed & Pod',
    costPerKg: 680, imageUrl: '/images/spices/fenugreek.jpg',
    description: 'Golden amber fenugreek seeds (Uwatu) with warm maple-like depth.',
    culinaryUses: 'Toast lightly in oil before adding onions for curries and samosas, or soak 1 teaspoon overnight in warm water to drink in the morning.',
    healthBenefits: 'Rich in soluble fiber and galactomannan; supports healthy blood sugar balance, aids digestion, and traditionally supports nursing mothers.',
    packs: [{ grams: 10, price: 20 }, { grams: 20, price: 30 }, { grams: 40, price: 50 }, { grams: 80, price: 100 }],
  });

  const spPilau = addSpiceWithPacks({
    sku: 'SUN-PIL-12', name: 'Pilau', botanical: 'Proprietary Formulation', category: 'Signature Blend',
    isBlend: 1, costPerKg: 1080, zone: 'Finished Goods Zone F1', imageUrl: '/images/spices/garam-masala.jpg',
    description: 'Traditional Kenyan coastal Pilau Masala balanced with warm whole spices.',
    culinaryUses: 'Add 1–2 tablespoons while frying onions, garlic, ginger, and meat before adding basmati rice and broth for authentic fragrant coastal pilau.',
    healthBenefits: 'A synergistic blend of cinnamon, fennel, star anise, and turmeric that warms the gut, stimulates digestive enzymes, and reduces post-meal heaviness.',
    packs: [{ grams: 10, price: 20 }, { grams: 15, price: 30 }, { grams: 20, price: 40 }, { grams: 40, price: 80 }, { grams: 50, price: 100 }],
  });

  const spRosemary = addSpiceWithPacks({
    sku: 'SUN-ROS-13', name: 'Rosemary', botanical: 'Salvia rosmarinus', category: 'Herb & Leaf',
    costPerKg: 1050, imageUrl: '/images/spices/rosemary.jpg',
    description: 'Fragrant piney dried rosemary needles harvested from highland farms.',
    culinaryUses: 'Crush slightly between fingers and toss with roast potatoes, nyama choma, grilled chicken, olive oil marinades, soups, or steep as herbal tea.',
    healthBenefits: 'Rich in rosmarinic acid and carnosic antioxidants that support memory, focus, scalp circulation, and natural stress relief.',
    packs: [{ grams: 10, price: 20 }, { grams: 15, price: 30 }, { grams: 25, price: 50 }, { grams: 50, price: 100 }],
  });

  const spFennel = addSpiceWithPacks({
    sku: 'SUN-FNL-14', name: 'Fennel', botanical: 'Foeniculum vulgare', category: 'Seed & Pod',
    costPerKg: 1020, imageUrl: '/images/spices/fennel.jpg',
    description: 'Sweet aromatic fennel seeds with crisp herbal freshness.',
    culinaryUses: 'Chew a pinch after meals, brew 1 teaspoon in boiling water for soothing fennel tea, or roast into spice blends, bread, and fish dishes.',
    healthBenefits: 'Relaxes digestive tract muscles to relieve gas, cramping, and acid bloating while freshening breath and supporting gentle detoxification.',
    packs: [{ grams: 12, price: 20 }, { grams: 25, price: 50 }, { grams: 50, price: 100 }],
  });

  const spCinnamon = addSpiceWithPacks({
    sku: 'SUN-CIN-15', name: 'Cinnamon', botanical: 'Cinnamomum verum', category: 'Whole Spice',
    costPerKg: 1120, imageUrl: '/images/spices/ceylon-cinnamon.jpg',
    description: 'Sweet, delicate true Ceylon cinnamon (Mdalasini) prized for aroma and purity.',
    culinaryUses: 'Simmer in black tea or masala chai, add to oatmeal, mandazi, pancakes, and cinnamon rolls, or include in savory beef pilau and stews.',
    healthBenefits: 'Loaded with cinnamaldehyde polyphenols that help support healthy blood sugar sensitivity, heart wellness, and natural antimicrobial defense.',
    packs: [{ grams: 10, price: 20 }, { grams: 20, price: 40 }, { grams: 30, price: 60 }, { grams: 50, price: 100 }],
  });

  // 4. Purchase Orders
  const insertPO = db.prepare(
    `INSERT INTO purchase_orders (po_number, supplier_id, status, order_date, expected_date, received_date, shipping_cost, customs_duty, subtotal, total_landed_cost, created_by, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const po1 = insertPO.run('PO-2610-1001', supMalabar, 'Received', daysFromToday(-40), daysFromToday(-22), daysFromToday(-23), 12000, 6500, 145000, 163500, adminId, 'Turmeric, fenugreek, fennel & star anise container').lastInsertRowid;
  const po2 = insertPO.run('PO-2610-1002', supCeylon, 'Received', daysFromToday(-32), daysFromToday(-15), daysFromToday(-16), 8500, 4200, 56000, 68700, adminId, 'Ceylon cinnamon shipment').lastInsertRowid;
  const po3 = insertPO.run('PO-2611-1003', supKenya, 'Received', daysFromToday(-18), daysFromToday(-10), daysFromToday(-10), 4500, 0, 112000, 116500, adminId, 'Local herbs, chia, flax, sesame, hibiscus & sea salt').lastInsertRowid;
  const po4 = insertPO.run('PO-2611-1004', supIberia, 'Received', daysFromToday(-15), daysFromToday(-7), daysFromToday(-7), 9000, 3800, 42500, 55300, adminId, 'Spanish paprika bulk lot').lastInsertRowid;
  const po5 = insertPO.run('PO-2611-1005', supKenya, 'In Transit', daysFromToday(-3), daysFromToday(3), null, 3000, 0, 48000, 51000, adminId, 'Fresh mint & rosemary restock').lastInsertRowid;

  const insertPOItem = db.prepare(
    `INSERT INTO po_items (po_id, spice_id, ordered_qty, unit, grams_total, unit_price, line_total, received_batch_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  // 5. Traceable Batches
  const insertBatch = db.prepare(
    `INSERT INTO batches (batch_number, barcode, spice_id, supplier_id, po_id, origin_location, harvest_lot, initial_grams, remaining_grams, storage_unit, landed_cost_per_kg, received_date, expiry_date, moisture_pct, aroma_score, qa_status, batch_type, warehouse_bin)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  // Paprika (Spice 1) has two batches for FEFO test: earlier expiring + newer
  const bPapOld = insertBatch.run('BCH-PAP-2501', 'SMSPAP250101', spPaprika, supIberia, po4, 'La Vera Valley, Spain', 'HL-LVR-2025A', 50000, 18500, 'kg', 880, daysFromToday(-160), daysFromToday(18), 8.6, 92.0, 'Passed', 'Raw', 'A-01').lastInsertRowid;
  const bPapNew = insertBatch.run('BCH-PAP-2611', 'SMSPAP261102', spPaprika, supIberia, po4, 'La Vera Valley, Spain', 'HL-LVR-2026C', 50000, 46000, 'kg', 1106, daysFromToday(-7), daysFromToday(360), 8.2, 97.5, 'Passed', 'Raw', 'A-02').lastInsertRowid;

  const bTurm = insertBatch.run('BCH-TUR-2610', 'SMSTUR261001', spTurmeric, supMalabar, po1, 'Alleppey, India', 'HL-TUR-512', 60000, 48000, 'kg', 820, daysFromToday(-23), daysFromToday(510), 8.1, 95.5, 'Passed', 'Raw', 'C-01').lastInsertRowid;
  const bHib = insertBatch.run('BCH-HIB-2611', 'SMSHIB261101', spHibiscus, supKenya, po3, 'Malindi, Kenya', 'HL-HIB-104', 40000, 34000, 'kg', 790, daysFromToday(-10), daysFromToday(355), 8.4, 96.2, 'Passed', 'Raw', 'B-01').lastInsertRowid;
  const bChia = insertBatch.run('BCH-CHI-2611', 'SMSCHI261101', spChia, supKenya, po3, 'Nakuru, Kenya', 'HL-NKR-210', 45000, 39000, 'kg', 705, daysFromToday(-10), daysFromToday(530), 7.7, 96.8, 'Passed', 'Raw', 'D-01').lastInsertRowid;
  const bFlax = insertBatch.run('BCH-FLX-2611', 'SMSFLX261101', spFlax, supKenya, po3, 'Laikipia, Kenya', 'HL-LKP-302', 40000, 36000, 'kg', 680, daysFromToday(-10), daysFromToday(530), 7.8, 95.0, 'Passed', 'Raw', 'D-02').lastInsertRowid;
  const bSalt = insertBatch.run('BCH-SLT-2611', 'SMSSLT261101', spSeaSalt, supKenya, po3, 'Kilifi Coast, Kenya', 'HL-KLF-019', 80000, 74000, 'sack_25kg', 600, daysFromToday(-10), daysFromToday(720), 2.1, 99.0, 'Passed', 'Raw', 'A-04').lastInsertRowid;

  // Sesame (Spice 8) has a Quarantine batch + Passed batch for FEFO quarantine skip test
  const bSesQuar = insertBatch.run('BCH-SES-2611Q', 'SMSSES261199', spSesame, supKenya, po3, 'Machakos, Kenya', 'HL-MCH-042', 15000, 15000, 'kg', 640, daysFromToday(-10), daysFromToday(500), 12.1, 83.0, 'Quarantine', 'Raw', 'Q-01').lastInsertRowid;
  const bSesGood = insertBatch.run('BCH-SES-2610', 'SMSSES261001', spSesame, supKenya, po3, 'Machakos, Kenya', 'HL-MCH-018', 35000, 29500, 'kg', 625, daysFromToday(-25), daysFromToday(515), 8.2, 96.4, 'Passed', 'Raw', 'D-03').lastInsertRowid;

  const bMint = insertBatch.run('BCH-MNT-2611', 'SMSMNT261101', spMint, supKenya, po3, 'Limuru, Kenya', 'HL-LMR-411', 25000, 21000, 'kg', 1180, daysFromToday(-10), daysFromToday(350), 8.4, 97.0, 'Passed', 'Raw', 'B-02').lastInsertRowid;
  const bStar = insertBatch.run('BCH-STA-2610', 'SMSSTA261001', spStarAnise, supMalabar, po1, 'Kerala Hub, India', 'HL-STA-221', 30000, 24000, 'kg', 1710, daysFromToday(-23), daysFromToday(690), 8.5, 96.5, 'Passed', 'Raw', 'B-03').lastInsertRowid;
  const bFenug = insertBatch.run('BCH-FEN-2610', 'SMSFEN261001', spFenugreek, supMalabar, po1, 'Rajasthan / Kerala, India', 'HL-FEN-188', 40000, 32000, 'kg', 710, daysFromToday(-23), daysFromToday(520), 8.1, 95.2, 'Passed', 'Raw', 'A-06').lastInsertRowid;
  const bRose = insertBatch.run('BCH-ROS-2611', 'SMSROS261101', spRosemary, supKenya, po3, 'Nyeri Highlands, Kenya', 'HL-NYR-509', 20000, 16500, 'kg', 1090, daysFromToday(-10), daysFromToday(355), 8.3, 97.4, 'Passed', 'Raw', 'B-04').lastInsertRowid;
  const bFennel = insertBatch.run('BCH-FNL-2610', 'SMSFNL261001', spFennel, supMalabar, po1, 'Gujarat / Kerala, India', 'HL-FNL-310', 35000, 26000, 'kg', 1060, daysFromToday(-23), daysFromToday(520), 8.0, 96.1, 'Passed', 'Raw', 'A-07').lastInsertRowid;
  const bCinn = insertBatch.run('BCH-CIN-2610', 'SMSCIN261001', spCinnamon, supCeylon, po2, 'Matara Estate, Sri Lanka', 'HL-MAT-190', 50000, 41000, 'kg', 1374, daysFromToday(-16), daysFromToday(710), 7.9, 98.0, 'Passed', 'Raw', 'A-05').lastInsertRowid;

  // Finished blend batches (Mchuzi Mix & Pilau)
  const bMchuzi = insertBatch.run('BCH-MCH-2611', 'SMSMCH261101', spMchuzi, null, null, 'Sun Organics Blending Line 1', 'RUN-2611-401', 28650, 24200, 'kg', 860, daysFromToday(-6), daysFromToday(359), 7.8, 98.2, 'Passed', 'Blend', 'F1-01').lastInsertRowid;
  const bPilau = insertBatch.run('BCH-PIL-2611', 'SMSPIL261101', spPilau, null, null, 'Sun Organics Blending Line 1', 'RUN-2611-402', 24125, 19800, 'kg', 1140, daysFromToday(-4), daysFromToday(361), 7.6, 98.5, 'Passed', 'Blend', 'F1-02').lastInsertRowid;

  // Pending QA batch of Fennel for QA attention indicator
  insertBatch.run('BCH-FNL-2611P', 'SMSFNL261102', spFennel, supMalabar, po1, 'Gujarat / Kerala, India', 'HL-FNL-399', 10000, 10000, 'kg', 1060, daysFromToday(-2), daysFromToday(538), 8.7, 95.8, 'Pending', 'Raw', 'Q-02');

  insertPOItem.run(po1, spTurmeric, 60, 'kg', 60000, 780, 46800, bTurm);
  insertPOItem.run(po1, spStarAnise, 30, 'kg', 30000, 1650, 49500, bStar);
  insertPOItem.run(po1, spFenugreek, 40, 'kg', 40000, 680, 27200, bFenug);
  insertPOItem.run(po1, spFennel, 35, 'kg', 35000, 1020, 35700, bFennel);
  insertPOItem.run(po2, spCinnamon, 50, 'kg', 50000, 1120, 56000, bCinn);
  insertPOItem.run(po3, spHibiscus, 40, 'kg', 40000, 760, 30400, bHib);
  insertPOItem.run(po3, spChia, 45, 'kg', 45000, 680, 30600, bChia);
  insertPOItem.run(po3, spMint, 25, 'kg', 25000, 1150, 28750, bMint);
  insertPOItem.run(po4, spPaprika, 50, 'kg', 50000, 850, 42500, bPapNew);
  insertPOItem.run(po5, spRosemary, 30, 'kg', 30000, 1050, 31500, null);

  // 6. QA Inspections
  const insertQA = db.prepare(
    `INSERT INTO qa_inspections (batch_id, inspector_id, inspection_date, moisture_pct, aroma_score, foreign_matter_pct, microbial_pass, aflatoxin_ppb, lab_certificate_ref, decision, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertQA.run(bPapNew, qaId, daysFromToday(-7), 8.2, 97.5, 0.02, 1, 0.9, 'COA-KEBS-2611-881', 'Passed', 'ASTA color 145; clean microbial screen.');
  insertQA.run(bTurm, qaId, daysFromToday(-22), 8.1, 95.5, 0.03, 1, 0.7, 'COA-KEBS-2610-882', 'Passed', 'High curcumin content verified.');
  insertQA.run(bSesQuar, qaId, daysFromToday(-9), 12.1, 83.0, 0.25, 1, 1.8, 'COA-KEBS-2611-904', 'Quarantine', 'Moisture 12.1% exceeds 10.0% threshold. Held for drying.');

  // 7. Blend Recipes (BOM using User Spices)
  const insertRecipe = db.prepare(
    `INSERT INTO recipes (code, name, output_spice_id, expected_yield_pct, process_steps, notes) VALUES (?, ?, ?, ?, ?, ?)`
  );
  const recMchuzi = insertRecipe.run('BOM-MCH-01', 'Sun Organics Mchuzi Mix', spMchuzi, 95.5, 'Roast Seeds -> Cryo-Grind -> Blend Paprika & Turmeric -> Sift -> Pack', '4.5% expected roasting loss.').lastInsertRowid;
  const recPilau = insertRecipe.run('BOM-PIL-02', 'Sun Organics Coastal Pilau Masala', spPilau, 96.5, 'Toast Cinnamon, Fennel & Star Anise -> Mill -> Blend -> Pack', '3.5% grinding loss allowance.').lastInsertRowid;

  const insertIng = db.prepare(
    `INSERT INTO recipe_ingredients (recipe_id, spice_id, ratio_pct, prep_note) VALUES (?, ?, ?, ?)`
  );
  // Mchuzi Mix = 100%
  insertIng.run(recMchuzi, spTurmeric, 35, 'Sifted golden base');
  insertIng.run(recMchuzi, spPaprika, 30, 'Cold blended for color');
  insertIng.run(recMchuzi, spFenugreek, 15, 'Light roast');
  insertIng.run(recMchuzi, spSeaSalt, 10, 'Fine milled');
  insertIng.run(recMchuzi, spRosemary, 10, 'Crushed aromatic leaf');

  // Pilau = 100%
  insertIng.run(recPilau, spCinnamon, 40, 'True Alba quills');
  insertIng.run(recPilau, spFennel, 30, 'Dry roasted');
  insertIng.run(recPilau, spStarAnise, 20, 'Fine milled pods');
  insertIng.run(recPilau, spTurmeric, 10, 'Warm undertone');

  // 8. Production Runs
  const insertRun = db.prepare(
    `INSERT INTO production_runs (run_number, recipe_id, target_input_grams, actual_output_grams, yield_pct, weight_loss_grams, status, scheduled_date, completed_date, output_batch_id, operator_id, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const run1 = insertRun.run('RUN-2611-401', recMchuzi, 30000, 28650, 95.5, 1350, 'Completed', daysFromToday(-6), daysFromToday(-6), bMchuzi, warehouseId, 'Nominal 4.5% roasting loss.').lastInsertRowid;
  const run2 = insertRun.run('RUN-2611-402', recPilau, 25000, 24125, 96.5, 875, 'Completed', daysFromToday(-4), daysFromToday(-4), bPilau, warehouseId, 'Passed 60-mesh sieve test.').lastInsertRowid;

  const insertCons = db.prepare(
    `INSERT INTO production_consumptions (production_run_id, source_batch_id, spice_id, grams_consumed, cost_allocated) VALUES (?, ?, ?, ?, ?)`
  );
  insertCons.run(run1, bTurm, spTurmeric, 10500, 8610);
  insertCons.run(run1, bPapOld, spPaprika, 9000, 7920);
  insertCons.run(run1, bFenug, spFenugreek, 4500, 3195);
  insertCons.run(run1, bSalt, spSeaSalt, 3000, 1800);
  insertCons.run(run1, bRose, spRosemary, 3000, 3270);

  insertCons.run(run2, bCinn, spCinnamon, 10000, 13740);
  insertCons.run(run2, bFennel, spFennel, 7500, 7950);
  insertCons.run(run2, bStar, spStarAnise, 5000, 8550);
  insertCons.run(run2, bTurm, spTurmeric, 2500, 2050);

  // 9. Kenyan Wholesale & Retail Customers + Individual Client Logins
  const insertCust = db.prepare(
    `INSERT INTO customers (name, contact_name, email, phone, address, pricing_tier, discount_pct, payment_terms) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const cWhole1 = insertCust.run('Kilimani Gourmet Grocers', 'Faith Muthoni', 'faith@kilimanigourmet.co.ke', '+254 712 890 214', 'Yaya Centre, Kilimani, Nairobi', 'Wholesale Tier A', 12.0, 'Net 30').lastInsertRowid;
  const cDist1 = insertCust.run('Rift Valley Food Distributors', 'Peter Kipchoge', 'peter@riftfoods.co.ke', '+254 722 555 194', 'Industrial Area, Enterprise Rd, Nairobi', 'Distributor', 20.0, 'Net 45').lastInsertRowid;
  const cWhole2 = insertCust.run('Swahili Coast Kitchens', 'Fatuma Omar', 'fatuma@swahilikitchens.co.ke', '+254 733 555 148', 'Nyali Beach Rd, Mombasa', 'Wholesale Tier B', 8.0, 'Net 15').lastInsertRowid;
  const cRetail = insertCust.run('Mary Wambui (Personal)', 'Mary Wambui', 'mary.wambui@gmail.com', '+254 700 555 019', 'Westlands, Nairobi', 'Retail', 0.0, 'Prepaid').lastInsertRowid;

  const insertClientUser = db.prepare(
    `INSERT INTO users (name, email, password_hash, role, customer_id, active) VALUES (?, ?, ?, 'Client', ?, 1)`
  );
  const uFaith = insertClientUser.run('Faith Muthoni', 'faith@kilimanigourmet.co.ke', hash('Client@2026'), cWhole1).lastInsertRowid;
  insertClientUser.run('Peter Kipchoge', 'peter@riftfoods.co.ke', hash('Client@2026'), cDist1);
  insertClientUser.run('Fatuma Omar', 'fatuma@swahilikitchens.co.ke', hash('Client@2026'), cWhole2);
  insertClientUser.run('Mary Wambui', 'mary.wambui@gmail.com', hash('Client@2026'), cRetail);

  // Sample recorded customer conversation for Admin review/moderation
  const convo1 = db
    .prepare(`INSERT INTO chat_conversations (user_id, title, status) VALUES (?, ?, 'Open')`)
    .run(uFaith, "Faith Muthoni's Spice Assistant").lastInsertRowid;
  const insChatMsg = db.prepare(
    `INSERT INTO chat_messages (conversation_id, sender_type, sender_name, content, admin_comment) VALUES (?, ?, ?, ?, ?)`
  );
  insChatMsg.run(
    convo1,
    'bot',
    'Sun Organics Assistant',
    'Hello Faith! 🌿 Welcome to Sun Organics! We bring you quality spices and natural products to make every meal more flavourful. How can I help you today? Ask to browse spices, find a recipe match, learn spice uses, check orders & delivery, or talk to human support (0113 440 576).',
    ''
  );
  insChatMsg.run(convo1, 'customer', 'Faith Muthoni', 'What can I mix with Pilau and Mchuzi Mix for beef pilau?', '');
  insChatMsg.run(convo1, 'bot', 'Sun Organics Assistant', 'How to Make & Mix with Pilau: Fry onions, garlic, ginger & beef, then add 2 tbsp Pilau + ½ tsp Turmeric & Cinnamon before adding basmati rice and broth.', 'Admin Note: Suggest Faith also tries our 50g Pilau pack.');
  insChatMsg.run(convo1, 'admin', 'Amina Wanjiku (Admin)', 'Hello Faith! For bulk catering, our 50g Pilau pack is KSh 100 and pairs wonderfully with Cinnamon & Star Anise.', '');

  // 10. Sales Orders & Items (KES with pack labels)
  const insertOrder = db.prepare(
    `INSERT INTO sales_orders (order_number, customer_id, channel, status, order_date, dispatch_date, tracking_number, subtotal, discount_amount, tax_amount, total_amount, created_by, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const so1 = insertOrder.run('SO-2611-7001', cDist1, 'Wholesale', 'Delivered', daysFromToday(-5), daysFromToday(-4), 'G4S-NBO-88412', 11000, 2200, 0, 8800, salesId, 'Bulk retail sachets carton').lastInsertRowid;
  const so2 = insertOrder.run('SO-2611-7002', cWhole1, 'Wholesale', 'Dispatched', daysFromToday(-2), daysFromToday(-1), 'FDX-KE-99301', 6400, 768, 0, 5632, salesId, 'Retail spice shelf restock').lastInsertRowid;
  const so3 = insertOrder.run('SO-2611-7003', cRetail, 'Retail', 'Confirmed', daysFromToday(0), null, '', 660, 0, 52.8, 712.8, salesId, 'Home kitchen spice pack').lastInsertRowid;

  const insertOrderItem = db.prepare(
    `INSERT INTO sales_order_items (order_id, spice_id, batch_id, quantity, unit, pack_label, grams_total, unit_price, cost_per_kg, line_total)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertOrderItem.run(so1, spPaprika, bPapNew, 50, 'g', '65g', 3250, 100, 1106, 5000);
  insertOrderItem.run(so1, spStarAnise, bStar, 20, 'g', '100g', 2000, 300, 1710, 6000);
  insertOrderItem.run(so2, spMchuzi, bMchuzi, 40, 'g', '65g', 2600, 100, 860, 4000);
  insertOrderItem.run(so2, spPilau, bPilau, 24, 'g', '50g', 1200, 100, 1140, 2400);
  insertOrderItem.run(so3, spMint, bMint, 1, 'g', '160g', 160, 330, 1180, 330);
  insertOrderItem.run(so3, spChia, bChia, 2, 'g', '80g', 160, 100, 705, 200);
  insertOrderItem.run(so3, spCinnamon, bCinn, 1, 'g', '50g', 50, 100, 1374, 100);
  insertOrderItem.run(so3, spTurmeric, bTurm, 1, 'g', '18g', 18, 30, 820, 30);

  // 11. Stock Movements & Audit Logs
  const insertMove = db.prepare(
    `INSERT INTO stock_movements (batch_id, movement_type, grams_delta, reference_type, reference_id, performed_by, notes) VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  insertMove.run(bPapNew, 'PO_RECEIPT', 50000, 'PurchaseOrder', 'PO-2611-1004', adminId, 'Received 50kg Paprika');
  insertMove.run(bMchuzi, 'PRODUCTION_OUTPUT', 28650, 'ProductionRun', 'RUN-2611-401', warehouseId, 'Produced Mchuzi Mix (95.5% yield)');
  insertMove.run(bPilau, 'PRODUCTION_OUTPUT', 24125, 'ProductionRun', 'RUN-2611-402', warehouseId, 'Produced Pilau Masala (96.5% yield)');
  insertMove.run(bMchuzi, 'ORDER_DISPATCH', -2600, 'SalesOrder', 'SO-2611-7002', warehouseId, 'Dispatched 40 x 65g Mchuzi Mix');

  const insertAudit = db.prepare(
    `INSERT INTO audit_logs (user_id, user_name, user_role, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  insertAudit.run(adminId, 'Amina Wanjiku', 'Admin', 'SEED_CATALOG', 'System', 'SunOrganics', 'Loaded 15 Sun Organics spices, herbs, cereals & blends with KSh pack pricing.');
  insertAudit.run(qaId, 'Dr. Priya Nair', 'Quality Assurance', 'QUARANTINE_BATCH', 'Batch', 'BCH-SES-2611Q', 'Moisture 12.1% exceeded threshold; quarantined in Q-01.');
  insertAudit.run(warehouseId, 'Brian Ochieng', 'Warehouse Manager', 'COMPLETE_PRODUCTION', 'ProductionRun', 'RUN-2611-402', 'Completed Pilau Masala batch (96.5% yield).');

  return true;
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  const db = getDb();
  const force = process.argv.includes('--force');
  const seeded = seedDatabase(db, { force });
  console.log(seeded ? 'Database seeded successfully.' : 'Database already contains data (use --force to reseed).');
}
