import { Router } from 'express';
import { requireAuth, requireRole, logAudit } from '../middleware/auth.js';

const router = Router();

const STOP_WORDS = new Set([
  'how', 'to', 'make', 'create', 'cook', 'prepare', 'steps', 'step', 'for', 'a', 'an', 'the',
  'with', 'using', 'use', 'mix', 'mixing', 'blend', 'what', 'can', 'i', 'do', 'need', 'or',
  'and', 'in', 'on', 'of', 'my', 'some', 'give', 'me', 'recipe', 'recipes', 'please', 'tell',
  'about', 'good', 'best', 'way', 'is', 'it', 'something', 'tonight', 'today', 'should', 'could',
  'would', 'suitable', 'spices', 'spice', 'buy', 'choose', 'have', 'which', 'are', 'you',
  // Kiswahili stop words
  'jinsi', 'ya', 'kupika', 'kutengeneza', 'naomba', 'nataka', 'ninataka', 'ninaweza', 'je', 'kwa',
  'nini', 'gani', 'vipi', 'sana', 'tafadhali', 'niambie', 'kuhusu', 'nzuri', 'bora', 'viungo', 'kiungo',
  'au', 'na', 'katika', 'kwenye', 'yangu', 'wangu', 'changu', 'chakula', 'leo', 'usiku', 'hii', 'hiyo',
]);

const SW_SPICE_ALIASES = {
  manjano: 'Turmeric',
  mdalasini: 'Cinnamon',
  chumvi: 'Sea Salt',
  ufuta: 'Sesame',
  mnanaa: 'Mint',
  uwatu: 'Fenugreek',
  shamari: 'Fennel',
  ufito: 'Rosemary',
  mchuzi: 'Mchuzi Mix',
  pilau: 'Pilau',
  rosemary: 'Rosemary',
  paprika: 'Paprika',
  chia: 'Chia',
  flax: 'Flax',
  hibiscus: 'Hibiscus Powder',
  choya: 'Hibiscus Powder',
  karkade: 'Hibiscus Powder',
  rozela: 'Hibiscus Powder',
};

const SPICE_PAIRINGS = {
  Paprika: ['Turmeric', 'Rosemary', 'Sea Salt', 'Mchuzi Mix'],
  'Mchuzi Mix': ['Paprika', 'Turmeric', 'Rosemary', 'Sea Salt'],
  Turmeric: ['Cinnamon', 'Fenugreek', 'Mchuzi Mix', 'Paprika'],
  'Hibiscus Powder': ['Mint', 'Cinnamon', 'Chia'],
  Chia: ['Flax', 'Cinnamon', 'Hibiscus Powder', 'Sesame'],
  Flax: ['Chia', 'Cinnamon', 'Sesame'],
  'Sea Salt': ['Rosemary', 'Paprika', 'Fennel', 'Mint'],
  Sesame: ['Chia', 'Flax', 'Sea Salt', 'Cinnamon'],
  Mint: ['Hibiscus Powder', 'Fennel', 'Cinnamon'],
  'Star Anise': ['Cinnamon', 'Fennel', 'Pilau'],
  Fenugreek: ['Turmeric', 'Fennel', 'Mchuzi Mix', 'Paprika'],
  Pilau: ['Cinnamon', 'Star Anise', 'Fennel', 'Turmeric'],
  Rosemary: ['Sea Salt', 'Paprika', 'Mint'],
  Fennel: ['Star Anise', 'Cinnamon', 'Fenugreek', 'Mint'],
  Cinnamon: ['Star Anise', 'Fennel', 'Pilau', 'Turmeric'],
};

const MEALDB_SPICE_MAP = {
  Paprika: 'paprika',
  'Mchuzi Mix': 'curry',
  Turmeric: 'turmeric',
  'Hibiscus Powder': 'hibiscus',
  Chia: 'chia',
  Flax: 'flax',
  'Sea Salt': 'salt',
  Sesame: 'sesame seeds',
  Mint: 'mint',
  'Star Anise': 'star anise',
  Fenugreek: 'fenugreek',
  Pilau: 'rice',
  Rosemary: 'rosemary',
  Fennel: 'fennel',
  Cinnamon: 'cinnamon',
};

const SPICE_PROFILES = {
  Paprika: {
    tasteEn: 'Mild, sweet, earthy, and slightly smoky warmth without burning heat.',
    tasteSw: 'Tamu kidogo, yenye ladha ya moshi mpole bila kuwasha pilipili kali.',
    heatEn: 'Mild (0/5 chilli heat — rich red colour & gentle sweetness)',
    heatSw: 'Mpole sana (0/5 — inatoa rangi nyekundu nzuri bila kuwasha)',
  },
  'Mchuzi Mix': {
    tasteEn: 'Rich, savoury, warming East African curry/stew aroma with balanced herbs.',
    tasteSw: 'Harufu nzuri ya mchuzi wa Afrika Mashariki, tamu na yenye kina cha viungo.',
    heatEn: 'Mild-to-Warm (1.5/5 gentle savoury warmth, family-friendly)',
    heatSw: 'Vuguvugu mpole (1.5/5 — inafaa familia nzima)',
  },
  Turmeric: {
    tasteEn: 'Earthy, subtly bitter, warm golden spice with gentle peppery notes.',
    tasteSw: 'Ladha ya udongo vuguvugu inayotoa rangi ya dhahabu kwenye mlo.',
    heatEn: 'Mild (0.5/5 warm, not spicy-hot)',
    heatSw: 'Mpole (0.5/5 — vuguvugu tu)',
  },
  'Hibiscus Powder': {
    tasteEn: 'Bright, tart, berry-like floral tang similar to cranberry.',
    tasteSw: 'Chachu tamu nzuri ya maua ya rozela, inaburudisha sana.',
    heatEn: 'None (0/5)',
    heatSw: 'Hakuna ukali (0/5)',
  },
  Chia: {
    tasteEn: 'Neutral, mildly nutty crunch that forms a soothing gel in liquids.',
    tasteSw: 'Ladha nyepesi ya karanga laini, inavyovimba vizuri kwenye uji au maji.',
    heatEn: 'None (0/5)',
    heatSw: 'Hakuna ukali (0/5)',
  },
  Flax: {
    tasteEn: 'Warm, toasted nutty flavour great for porridge, smoothies, and baking.',
    tasteSw: 'Ladha ya karanga zilizokaangwa, nzuri sana kwa uji na mikate.',
    heatEn: 'None (0/5)',
    heatSw: 'Hakuna ukali (0/5)',
  },
  'Sea Salt': {
    tasteEn: 'Clean, crisp mineral salinity that sharpens every dish.',
    tasteSw: 'Chumvi safi ya baharini inayopandisha ladha ya kila pishi.',
    heatEn: 'None (0/5)',
    heatSw: 'Hakuna ukali (0/5)',
  },
  Sesame: {
    tasteEn: 'Rich, nutty, toasted seed flavour for stir-fries, rice, and baking.',
    tasteSw: 'Ladha nzuri ya ufuta uliokaangwa kwa mboga, wali, na maandazi/mikate.',
    heatEn: 'None (0/5)',
    heatSw: 'Hakuna ukali (0/5)',
  },
  Mint: {
    tasteEn: 'Cool, crisp, sweet herbal freshness.',
    tasteSw: 'Baridi yenye harufu mpya na tamu ya majani ya mnanaa.',
    heatEn: 'Cooling (0/5)',
    heatSw: 'Inapooza (0/5)',
  },
  'Star Anise': {
    tasteEn: 'Sweet, aromatic licorice-like warmth used whole in simmering dishes.',
    tasteSw: 'Harufu nzuri tamu kali kidogo — tumia nyota 1–2 tu kwenye sufuria nzima.',
    heatEn: 'Strong aroma, gentle warmth (0.5/5)',
    heatSw: 'Harufu kali nzuri (0.5/5 — tumia kidogo)',
  },
  Fenugreek: {
    tasteEn: 'Mapley, subtly bittersweet aromatic seed essential in curries.',
    tasteSw: 'Mbegu yenye harufu ya kipekee inayoongeza utamu kwenye mchuzi na maharage.',
    heatEn: 'Strong aroma (1/5)',
    heatSw: 'Harufu kali nzuri (1/5)',
  },
  Pilau: {
    tasteEn: 'Fragrant Kenyan coastal blend of warm cinnamon, cloves, cardamom & cumin notes.',
    tasteSw: 'Mchanganyiko halisi wa Pwani — mdalasini, karafuu, iliki na uzile.',
    heatEn: 'Mild-to-Warm (1.5/5 aromatic, zero chilli burn)',
    heatSw: 'Vuguvugu yenye harufu nzuri bila kuwasha (1.5/5)',
  },
  Rosemary: {
    tasteEn: 'Piney, woody, citrus-herbal aroma ideal for roasting and marinating.',
    tasteSw: 'Majani yenye harufu nzuri ya kuchoma na kuokea nyama au kuku.',
    heatEn: 'Mild herbal (0/5)',
    heatSw: 'Mpole (0/5)',
  },
  Fennel: {
    tasteEn: 'Sweet, delicate anise-herbal crunch for fish, baking, and soothing teas.',
    tasteSw: 'Ladha tamu nyepesi inayofaa sana samaki, mikate, na chai ya kutuliza tumbo.',
    heatEn: 'None (0/5)',
    heatSw: 'Hakuna ukali (0/5)',
  },
  Cinnamon: {
    tasteEn: 'Sweet, woody warmth that works wonderfully in both tea/desserts and savoury pilau.',
    tasteSw: 'Utamu wa asili unaofaa kwa chai, uji, maandazi, na hata pilau au mchuzi.',
    heatEn: 'Sweet-Warm (0.5/5)',
    heatSw: 'Tamu vuguvugu (0.5/5)',
  },
};

function detectLanguage(text, preferredLang, lastBotLang = 'en') {
  if (preferredLang === 'sw' || preferredLang === 'en') return preferredLang;
  const lower = text.toLowerCase();
  if (/\b(kiswahili|swahili|ongea kiswahili|jibu kwa kiswahili)\b/i.test(lower)) return 'sw';
  if (/\b(english|speak english|reply in english)\b/i.test(lower)) return 'en';

  const swSignals = [
    'habari', 'mambo', 'vipi', 'sasa', 'niaje', 'asante', 'shukrani', 'karibu', 'sawa', 'poa',
    'nataka', 'ninataka', 'naomba', 'tafadhali', 'nini', 'gani', 'wapi', 'lini', 'je',
    'kupika', 'pika', 'kuku', 'nyama', 'samaki', 'mboga', 'wali', 'maharage', 'chai', 'uji',
    'viungo', 'kiungo', 'manjano', 'mdalasini', 'chumvi', 'ufuta', 'mnanaa', 'bei', 'shilingi',
    'stoo', 'agizo', 'maagizo', 'kuagiza', 'malipo', 'usafiri', 'peleka', 'mnapeleka', 'mkoani',
    'huduma', 'mhudumu', 'binadamu', 'msaada', 'nisaidie', 'tatizo', 'haribika', 'rudisha',
    'tofauti', 'faida', 'mwilini', 'kuhifadhi', 'ladha', 'tamu', 'kali', 'nina', 'mna', 'mnauza',
    'hujambo', 'sijambo', 'nzuri', 'fanya', 'wewe', 'unaweza', 'kuchoma', 'kukaanga', 'mchuzi',
  ];
  const tokens = lower.replace(/[^a-z\s']/g, ' ').split(/\s+/);
  let swHits = 0;
  for (const t of tokens) {
    if (swSignals.includes(t)) swHits++;
  }
  if (swHits >= 1) return 'sw';

  // Keep Kiswahili flow if user sends short reply right after a Kiswahili prompt (e.g. "grilled")
  if (tokens.length <= 3 && lastBotLang === 'sw' && !/\b(hello|hi|help|chicken|what|how|price|order)\b/i.test(lower)) {
    return 'sw';
  }
  return 'en';
}

function getAllSpicesWithPacks(db) {
  const spices = db
    .prepare(
      `SELECT s.*,
        COALESCE(SUM(CASE WHEN b.qa_status = 'Passed' THEN b.remaining_grams ELSE 0 END), 0) AS available_grams
       FROM spices s
       LEFT JOIN batches b ON b.spice_id = s.id
       GROUP BY s.id
       ORDER BY s.is_blend ASC, s.name ASC`
    )
    .all();

  const packStmt = db.prepare(
    'SELECT id, spice_id, label, grams, price_kes, is_default FROM spice_packs WHERE spice_id = ? ORDER BY grams ASC'
  );
  const bomStmt = db.prepare(
    `SELECT sp.name AS ingredient_name, ri.ratio_pct
     FROM recipes r
     JOIN recipe_ingredients ri ON ri.recipe_id = r.id
     JOIN spices sp ON sp.id = ri.spice_id
     WHERE r.output_spice_id = ?
     ORDER BY ri.ratio_pct DESC`
  );

  return spices.map((s) => ({
    ...s,
    inStock: Number(s.available_grams) > 0,
    packs: packStmt.all(s.id),
    recipeIngredients: s.is_blend ? bomStmt.all(s.id) : [],
  }));
}

function toProductCard(spice) {
  const defaultPack = spice.packs?.find((p) => p.is_default === 1) || spice.packs?.[0] || null;
  const fromPrice = defaultPack ? Number(defaultPack.price_kes) : Number(spice.selling_price_per_kg);
  return {
    id: spice.id,
    sku: spice.sku,
    name: spice.name,
    category: spice.category,
    shortDesc: (spice.description || '').slice(0, 110),
    priceLabel: defaultPack
      ? `KSh ${Number(defaultPack.price_kes).toLocaleString()} (${defaultPack.label})`
      : `KSh ${Number(spice.selling_price_per_kg).toLocaleString()}/kg`,
    fromPriceKes: fromPrice,
    defaultPackId: defaultPack?.id || null,
    defaultPackLabel: defaultPack?.label || '1kg',
    availableGrams: Math.round(Number(spice.available_grams || 0)),
    inStock: Number(spice.available_grams || 0) > 0,
  };
}

function detectSpicesFromText(allSpices, text) {
  const lower = text.toLowerCase();
  const matched = new Set();
  for (const s of allSpices) {
    if (lower.includes(s.name.toLowerCase())) {
      matched.add(s);
    }
  }
  for (const [alias, targetName] of Object.entries(SW_SPICE_ALIASES)) {
    if (new RegExp(`\\b${alias}\\b`, 'i').test(lower)) {
      const found = allSpices.find((s) => s.name.toLowerCase() === targetName.toLowerCase());
      if (found) matched.add(found);
    }
  }
  return Array.from(matched);
}

function extractKeywords(question, spiceName) {
  const spiceWords = new Set((spiceName || '').toLowerCase().split(/\s+/));
  return question
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w) && !spiceWords.has(w));
}

async function fetchJson(url, timeoutMs = 5000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'SunOrganicsAssistant/1.0' },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function parseMeal(meal) {
  const ingredients = [];
  for (let i = 1; i <= 20; i++) {
    const ing = meal[`strIngredient${i}`]?.trim();
    const meas = meal[`strMeasure${i}`]?.trim();
    if (ing) {
      ingredients.push(meas ? `${meas} ${ing}` : ing);
    }
  }
  const rawSteps = (meal.strInstructions || '')
    .split(/\r?\n|(?<=[.!?])\s+(?=[A-Z0-9])/)
    .map((s) => s.replace(/^step\s*\d+[:.)-]?\s*/i, '').trim())
    .filter((s) => s.length > 12);

  return {
    name: meal.strMeal,
    category: meal.strCategory,
    area: meal.strArea,
    ingredients: ingredients.slice(0, 12),
    steps: rawSteps.slice(0, 8),
    url: meal.strSource || `https://www.themealdb.com/meal/${meal.idMeal}`,
  };
}

function parseMessageRow(row) {
  let structured = null;
  if (row.structured_json) {
    try {
      structured = JSON.parse(row.structured_json);
    } catch {
      structured = null;
    }
  }
  return { ...row, structured };
}

function buildGreetingPayload(userName, lang = 'en') {
  if (lang === 'sw') {
    return {
      language: 'sw',
      intent: 'Greeting & Introduction',
      online: false,
      chatOnly: true,
      title: 'Karibu Sun Organics!',
      summary: `Habari ${userName}! 🌿 Karibu sana **Sun Organics**!\n\nMimi ni msaidizi wako wa viungo na mapishi. Naweza kukusaidia kuchagua viungo sahihi vya chakula chako, kuelewa ladha na matumizi yake, kupata mapishi hatua kwa hatua, au kuangalia maagizo na usafirishaji — kwa **Kiswahili** au **English**.\n\nUnapika nini leo, au ungependa nianze wapi?`,
      quickActions: [
        '🛍️ Mnauza viungo gani?',
        '🍲 Nataka kupika kuku, nipendekezee viungo',
        '🌿 Manjano ina matumizi gani?',
        '📦 Maagizo, usafiri & M-Pesa',
        '💬 Ongea na mhudumu',
      ],
      products: [],
      sources: [],
    };
  }
  return {
    language: 'en',
    intent: 'Greeting & Introduction',
    online: false,
    chatOnly: true,
    title: 'Welcome to Sun Organics!',
    summary: `Hey ${userName}! 🌿 Welcome to **Sun Organics** — we bring you pure, aromatic spices, herbs, and cereals to make every meal unforgettable.\n\nThink of me as your kitchen companion & shopping guide! I speak **English** and **Kiswahili**, and I can help you discover spices from our live catalogue, suggest recipes, answer product/FAQ questions, or check your orders.\n\nWhat are you cooking today, or what can I help you find?`,
    quickActions: [
      '🛍️ What spices do you sell?',
      '🍲 I want to cook chicken. Which spices do you recommend?',
      '🌿 What is turmeric used for?',
      '📦 Orders, delivery & M-Pesa',
      '🇰🇪 Ongea Kiswahili',
    ],
    products: [],
    sources: [],
  };
}

function getOrCreateUserConversation(db, user) {
  let convo = db
    .prepare('SELECT * FROM chat_conversations WHERE user_id = ? ORDER BY id DESC LIMIT 1')
    .get(user.id);

  if (!convo) {
    const res = db
      .prepare('INSERT INTO chat_conversations (user_id, title, status) VALUES (?, ?, ?)')
      .run(user.id, `${user.name}'s Spice Assistant`, 'Open');
    convo = db.prepare('SELECT * FROM chat_conversations WHERE id = ?').get(res.lastInsertRowid);
    const greet = buildGreetingPayload(user.name, 'en');
    db.prepare(
      `INSERT INTO chat_messages (conversation_id, sender_type, sender_name, content, structured_json)
       VALUES (?, 'bot', 'Sun Organics Assistant', ?, ?)`
    ).run(convo.id, greet.summary, JSON.stringify(greet));
  }
  return convo;
}

function pickCatalogProducts(allSpices, names, limit = 5) {
  const picked = [];
  for (const n of names) {
    const found = allSpices.find((s) => s.name.toLowerCase() === n.toLowerCase());
    if (found && !picked.some((p) => p.id === found.id)) {
      picked.push(found);
    }
  }
  return picked.slice(0, limit);
}

// Optional live OpenAI / Gemini enrichment when an API key env var is present
async function tryOptionalLlmChat({ question, lang, userName, allSpices, recentMessages, recentOrders }) {
  const openaiKey = process.env.OPENAI_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!openaiKey && !geminiKey) return null;

  const catalogLines = allSpices
    .map((s) => {
      const card = toProductCard(s);
      return `- ${s.name} (${s.category}): ${card.priceLabel} | Stock: ${card.inStock ? `${card.availableGrams}g in stock` : 'Out of stock'} | ${s.description}`;
    })
    .join('\n');

  const orderLines = recentOrders.length
    ? recentOrders.map((o) => `- ${o.order_number}: ${o.status} (KSh ${o.total_amount})${o.tracking_number ? `, Tracking: ${o.tracking_number}` : ''}`).join('\n')
    : 'No recent orders yet.';

  const systemPrompt = `You are the friendly, knowledgeable AI assistant for Sun Organics (Kenya) — just like ChatGPT, warm, natural, concise, and genuinely helpful in both English and Kiswahili.
Reply strictly in ${lang === 'sw' ? 'Kiswahili (natural Kenyan Swahili)' : 'English'}.
User's name: ${userName}.
LIVE VERIFIED CATALOGUE (NEVER invent products, prices, or stock counts outside this list):
${catalogLines}

CUSTOMER'S RECENT ORDERS:
${orderLines}

RULES:
- Never invent prices, products we don't sell, or unsupported medicinal cures.
- Payment: Prepaid / M-Pesa for retail checkout via Cart; Wholesale Net 15/30/45 terms.
- Delivery: Nairobi & countrywide via local rider / G4S / FedEx; direct support phone is 0113 440 576.
- Format cleanly with short paragraphs and bullet points.`;

  try {
    if (openaiKey) {
      const history = recentMessages
        .slice()
        .reverse()
        .slice(-4)
        .map((m) => ({ role: m.sender_type === 'customer' ? 'user' : 'assistant', content: m.content }));
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openaiKey}` },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
          temperature: 0.6,
          messages: [{ role: 'system', content: systemPrompt }, ...history, { role: 'user', content: question }],
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        const txt = data?.choices?.[0]?.message?.content?.trim();
        if (txt) return txt;
      }
    }
    if (geminiKey) {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: question }] }],
          }),
        }
      );
      if (resp.ok) {
        const data = await resp.json();
        const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (txt) return txt;
      }
    }
  } catch {
    return null;
  }
  return null;
}

// Customer: fetch their active conversation and full recorded history
router.get('/my-conversation', requireAuth, (req, res) => {
  const convo = getOrCreateUserConversation(req.db, req.user);
  const messages = req.db
    .prepare('SELECT * FROM chat_messages WHERE conversation_id = ? ORDER BY id ASC')
    .all(convo.id)
    .map(parseMessageRow);

  res.json({ conversation: convo, messages });
});

// Customer: start a fresh conversation thread (previous conversation stays recorded for Admin)
router.post('/new-conversation', requireAuth, (req, res) => {
  const { title, language = 'en' } = req.body || {};
  const resIns = req.db
    .prepare('INSERT INTO chat_conversations (user_id, title, status) VALUES (?, ?, ?)')
    .run(req.user.id, title || `${req.user.name}'s Spice Chat`, 'Open');
  const convo = req.db.prepare('SELECT * FROM chat_conversations WHERE id = ?').get(resIns.lastInsertRowid);
  const greet = buildGreetingPayload(req.user.name, language === 'sw' ? 'sw' : 'en');
  req.db
    .prepare(
      `INSERT INTO chat_messages (conversation_id, sender_type, sender_name, content, structured_json)
       VALUES (?, 'bot', 'Sun Organics Assistant', ?, ?)`
    )
    .run(convo.id, greet.summary, JSON.stringify(greet));
  const messages = req.db
    .prepare('SELECT * FROM chat_messages WHERE conversation_id = ? ORDER BY id ASC')
    .all(convo.id)
    .map(parseMessageRow);

  res.status(201).json({ conversation: convo, messages });
});

// Customer: explicit Human Support Hand-off trigger
router.post('/handoff', requireAuth, (req, res) => {
  const { conversation_id, reason = 'Customer requested human support', language = 'en' } = req.body || {};
  const lang = detectLanguage(String(reason), language);
  let convo = conversation_id
    ? req.db.prepare('SELECT * FROM chat_conversations WHERE id = ? AND user_id = ?').get(Number(conversation_id), req.user.id)
    : null;
  if (!convo) convo = getOrCreateUserConversation(req.db, req.user);

  const custMsgId = req.db
    .prepare(`INSERT INTO chat_messages (conversation_id, sender_type, sender_name, content) VALUES (?, 'customer', ?, ?)`)
    .run(convo.id, req.user.name, String(reason)).lastInsertRowid;

  req.db
    .prepare(`UPDATE chat_conversations SET status = 'Needs Human', handoff_reason = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(String(reason).slice(0, 200), convo.id);

  const payload =
    lang === 'sw'
      ? {
          language: 'sw',
          intent: 'Human Support & Hand-off',
          online: false,
          chatOnly: true,
          title: 'Nimekuunganisha na Timu Yetu ya Huduma',
          summary: `Samahani kwa usumbufu wowote! 🌿 Nimekuunganisha moja kwa moja na mhudumu wetu wa **Sun Organics**.\n\nMazungumzo haya yamewekwa alama **"Needs Human"** ili Admin wetu ajibu hapa hapa muda mfupi ujao. Kwa msaada wa haraka pia unaweza kupiga **0113 440 576**.\n\nTafadhali andika namba yako ya agizo (kama ipo) au swali lako kamili hapa chini.`,
          quickActions: ['🛍️ Mnauza viungo gani?', '📦 Angalia maagizo yangu'],
          products: [],
          sources: [],
        }
      : {
          language: 'en',
          intent: 'Human Support & Hand-off',
          online: false,
          chatOnly: true,
          title: 'Connected You with Sun Organics Support',
          summary: `Of course — I've connected you right over to our **Sun Organics customer support team**. 🌿\n\nThis chat is now flagged as **"Needs Human"** so our Admin specialist can reply directly in this thread shortly, or you can call **0113 440 576** anytime.\n\nFeel free to drop your order number or any extra details right below so they can jump straight in!`,
          quickActions: ['🛍️ Browse our spices', '📦 Check my recent orders'],
          products: [],
          sources: [],
        };

  const botMsgId = req.db
    .prepare(
      `INSERT INTO chat_messages (conversation_id, sender_type, sender_name, content, structured_json)
       VALUES (?, 'bot', 'Sun Organics Assistant', ?, ?)`
    )
    .run(convo.id, payload.summary, JSON.stringify(payload)).lastInsertRowid;

  logAudit(req.db, req.user, 'HUMAN_HANDOFF_REQUEST', 'ChatConversation', convo.id, String(reason).slice(0, 120));

  res.json({
    conversation_id: convo.id,
    status: 'Needs Human',
    customerMessage: parseMessageRow(req.db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(custMsgId)),
    botMessage: parseMessageRow(req.db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(botMsgId)),
    ...payload,
  });
});

// Customer: Conversational Bilingual (English & Kiswahili) AI Assistant grounded in live SQLite catalog & orders
router.post('/ask', requireAuth, async (req, res) => {
  const { spice_id, spice_name, question, conversation_id, language } = req.body || {};
  if (!question || String(question).trim().length < 1) {
    return res.status(400).json({ error: 'Please enter a question' });
  }

  const rawQuestion = String(question).trim();
  const cleanQuestion = rawQuestion.replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\s]+/gu, '').trim() || rawQuestion;
  const qLower = cleanQuestion.toLowerCase();

  let convo = conversation_id
    ? req.db.prepare('SELECT * FROM chat_conversations WHERE id = ? AND user_id = ?').get(Number(conversation_id), req.user.id)
    : null;
  if (!convo) {
    convo = getOrCreateUserConversation(req.db, req.user);
  }

  const prevMessages = req.db
    .prepare('SELECT * FROM chat_messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 6')
    .all(convo.id)
    .map(parseMessageRow);
  const lastBotMsg = prevMessages.find((m) => m.sender_type === 'bot');
  const lastBotLang = lastBotMsg?.structured?.language || 'en';
  const lastBotContext = lastBotMsg?.structured?.conversationContext || '';

  const lang = detectLanguage(cleanQuestion, language, lastBotLang);
  const isSw = lang === 'sw';

  const custMsgId = req.db
    .prepare(`INSERT INTO chat_messages (conversation_id, sender_type, sender_name, content) VALUES (?, 'customer', ?, ?)`)
    .run(convo.id, req.user.name, rawQuestion).lastInsertRowid;

  const allSpices = getAllSpicesWithPacks(req.db);
  const recentOrders =
    req.user.role === 'Client' && req.user.customer_id
      ? req.db
          .prepare('SELECT order_number, status, total_amount, order_date, tracking_number FROM sales_orders WHERE customer_id = ? ORDER BY id DESC LIMIT 3')
          .all(req.user.customer_id)
      : req.db
          .prepare('SELECT order_number, status, total_amount, order_date, tracking_number FROM sales_orders ORDER BY id DESC LIMIT 3')
          .all();

  const mentionedSpices = detectSpicesFromText(allSpices, cleanQuestion);
  let spice = null;
  if (spice_id) {
    spice = allSpices.find((s) => s.id === Number(spice_id)) || null;
  } else if (spice_name) {
    spice = allSpices.find((s) => s.name.toLowerCase() === String(spice_name).trim().toLowerCase()) || null;
  }
  if (mentionedSpices.length >= 1) {
    spice = mentionedSpices[0];
  }

  const effectiveName = spice?.name || spice_name || 'Sun Organics Spices';
  const pairWith = SPICE_PAIRINGS[effectiveName] || ['Paprika', 'Turmeric', 'Mchuzi Mix', 'Sea Salt'];

  let replyPayload = null;

  // Explicit language switch commands ("Ongea Kiswahili" / "Speak English")
  if (/^(ongea kiswahili|jibu kwa kiswahili|kiswahili|swahili|speak swahili)[!.\s]*$/i.test(qLower)) {
    replyPayload = {
      language: 'sw',
      intent: 'Greeting & Introduction',
      online: false,
      chatOnly: true,
      title: 'Tunaendelea kwa Kiswahili!',
      summary: `Sawa kabisa ${req.user.name}! 😊 Kuanzia sasa nitakujibu kwa **Kiswahili** safi.\n\nUnaweza kuniuliza chochote kuhusu viungo vyetu vya Sun Organics, mapishi ya kuku/nyama/pilau, bei za vifungashio (kuanzia KSh 20), au usafirishaji. Nikusaidie vipi sasa?`,
      quickActions: ['🛍️ Mnauza viungo gani?', '🍲 Nataka kupika kuku', '🌿 Faida za Manjano', '📦 Usafiri & Malipo'],
      products: [],
      sources: [],
    };
  } else if (/^(speak english|reply in english|english)[!.\s]*$/i.test(qLower)) {
    replyPayload = {
      language: 'en',
      intent: 'Greeting & Introduction',
      online: false,
      chatOnly: true,
      title: 'Switching to English!',
      summary: `Sure thing, ${req.user.name}! 😊 Happy to chat in English.\n\nAsk me anything about our Sun Organics spices, what to cook tonight, flavour & storage tips, KSh pack prices, or delivery & M-Pesa!`,
      quickActions: ['🛍️ What spices do you sell?', '🍲 I want to cook chicken', '🌿 What is turmeric used for?'],
      products: [],
      sources: [],
    };
  }

  // Friendly casual AI chitchat (thanks, how are you, cool, okay, who are you)
  else if (/^(thanks|thank you|thx|cheers|asante|asante sana|shukrani|nashukuru|poa|sawa|ok|okay|cool|great|nice|awesome|vizuri)[!.\s]*$/i.test(qLower)) {
    replyPayload = isSw
      ? {
          language: 'sw',
          intent: 'Greeting & Introduction',
          online: false,
          chatOnly: true,
          title: 'Karibu sana!',
          summary: `Karibu sana ${req.user.name}! 😊 Nimefurahi sana kusaidia. Ukipata swali jingine kuhusu viungo au mapishi, niambie tu wakati wowote — nipo hapa kukusaidia! 🌿`,
          quickActions: ['🛍️ Angalia viungo vyote', '🍲 Mapishi ya leo'],
          products: [],
          sources: [],
        }
      : {
          language: 'en',
          intent: 'Greeting & Introduction',
          online: false,
          chatOnly: true,
          title: "You're very welcome!",
          summary: `You're so welcome, ${req.user.name}! 😊 Anytime you need cooking inspiration, spice recommendations, or order help, just message me right here. Happy cooking! 🌿`,
          quickActions: ['🛍️ Browse our spices', '🍲 Find another recipe'],
          products: [],
          sources: [],
        };
  } else if (/^(how are you|hows it going|how's it going|habari yako|habari za leo|mambo vipi|ukoje)[?!.\s]*$/i.test(qLower)) {
    replyPayload = isSw
      ? {
          language: 'sw',
          intent: 'Greeting & Introduction',
          online: false,
          chatOnly: true,
          title: 'Nzuri sana! Karibu!',
          summary: `Nzuri sana ${req.user.name}, asante kwa kuuliza! 😊 Nipo tayari kabisa kukusaidia kuchagua viungo bora vya Sun Organics au kupata wazo la pishi zuri leo. Unapanga kupika nini?`,
          quickActions: ['🍲 Nataka kupika kuku', '🍚 Mapishi ya Pilau', '🛍️ Mnauza viungo gani?'],
          products: [],
          sources: [],
        }
      : {
          language: 'en',
          intent: 'Greeting & Introduction',
          online: false,
          chatOnly: true,
          title: "Doing great, thanks!",
          summary: `Doing wonderfully, ${req.user.name} — thanks for asking! 😊 I've got all our Sun Organics spice jars lined up and ready. What are we cooking today, or which spice are you curious about?`,
          quickActions: ['🛍️ What spices do you sell?', '🍲 I want to cook chicken', '🌿 Learn about a spice'],
          products: [],
          sources: [],
        };
  }

  // Context-aware Multi-turn Cooking Style Follow-up (EN & SW)
  else if (
    lastBotContext === 'awaiting_chicken_style' &&
    /\b(grill|grilled|kuchoma|choma|fry|fried|kaanga|kukaanga|roast|roasted|kuoka|oka|stew|stewed|mchuzi|curry|bbq)\b/i.test(qLower)
  ) {
    let style = 'grilled';
    let styleSw = 'wa kuchoma';
    let picks = ['Paprika', 'Rosemary', 'Sea Salt', 'Mchuzi Mix'];
    let tipEn = 'Rub oil, Paprika, crushed Rosemary, and Sea Salt over the chicken 30 minutes before grilling for smoky colour and crisp herb aroma.';
    let tipSw = 'Paka mafuta kidogo, Paprika, majani ya Rosemary yaliyosagwa, na Sea Salt dakika 30 kabla ya kuchoma ili ipate rangi nzuri na harufu tamu.';
    if (/stew|mchuzi|curry/i.test(qLower)) {
      style = 'stewed';
      styleSw = 'wa mchuzi';
      picks = ['Mchuzi Mix', 'Turmeric', 'Paprika', 'Rosemary'];
      tipEn = 'Sauté onions & tomatoes, stir in Mchuzi Mix and Turmeric to build a rich golden gravy, then simmer until tender.';
      tipSw = 'Kaanga vitunguu na nyanya kisha ongeza Mchuzi Mix na Manjano (Turmeric) kutengeneza mchuzi mzito wa dhahabu, kisha chemsha na kuku.';
    } else if (/fry|fried|kaanga|kukaanga/i.test(qLower)) {
      style = 'fried';
      styleSw = 'wa kukaanga';
      picks = ['Paprika', 'Sea Salt', 'Mchuzi Mix', 'Sesame'];
      tipEn = 'Season your flour or marinade with Paprika, Mchuzi Mix, and Sea Salt so the crust fries golden and savoury.';
      tipSw = 'Changanya unga au marinade na Paprika, Mchuzi Mix na Sea Salt ili kuku awe na ukoko wa dhahabu na ladha tamu.';
    } else if (/roast|kuoka|oka/i.test(qLower)) {
      style = 'roasted';
      styleSw = 'wa kuoka';
      picks = ['Rosemary', 'Paprika', 'Sea Salt', 'Turmeric'];
      tipEn = 'Toss chicken with oil, Rosemary, Paprika, and Turmeric before roasting until crisp and golden.';
      tipSw = 'Paka kuku mafuta, Rosemary, Paprika na Manjano kabla ya kuoka kwenye oveni au jiko mpaka awe mwekundu wa dhahabu.';
    }
    const prods = pickCatalogProducts(allSpices, picks, 4);
    replyPayload = {
      language: lang,
      intent: 'Product Discovery & Recommendations',
      online: false,
      chatOnly: true,
      title: isSw ? `Viungo Bora kwa Kuku ${styleSw}` : `Best Sun Organics Spices for ${style.charAt(0).toUpperCase() + style.slice(1)} Chicken`,
      summary: isSw
        ? `Chaguo zuri sana! Kwa kuku ${styleSw}, hivi ndivyo viungo vyetu halisi vinavyopendwa sana:\n\n💡 **Ushauri wa jikoni:** ${tipSw}\n\nUnaweza kuviongeza moja kwa moja kwenye kikapu chako hapo chini!`
        : `Awesome choice! For ${style} chicken, these spices from our live Sun Organics catalogue bring out rich aroma and tenderness:\n\n💡 **Kitchen tip:** ${tipEn}\n\nTap **Add** on any product below to put it straight into your cart!`,
      products: prods.map(toProductCard),
      quickActions: isSw ? ['🍲 Hatua za kupika kuku', '🛒 Jinsi ya kuagiza'] : ['🍲 Show step-by-step recipe', '🛒 How do I order?'],
      pairWith: picks,
      sources: [],
    };
  } else if (
    lastBotContext === 'awaiting_beef_style' &&
    /\b(stew|stewed|mchuzi|grill|grilled|nyama|choma|kuchoma|stir|kaanga|roast)\b/i.test(qLower)
  ) {
    let style = 'beef stew';
    let styleSw = 'mchuzi wa nyama';
    let picks = ['Mchuzi Mix', 'Paprika', 'Rosemary', 'Turmeric'];
    let tipEn = 'Brown beef cubes with onions, add 1–2 tsp Mchuzi Mix, Paprika, and a pinch of Turmeric before simmering.';
    let tipSw = 'Kaanga nyama na vitunguu, ongeza vijiko 1–2 vya Mchuzi Mix, Paprika, na Manjano kidogo kisha acha ichemke taratibu.';
    if (/grill|nyama|choma|kuchoma|roast/i.test(qLower)) {
      style = 'grilled beef';
      styleSw = 'nyama choma';
      picks = ['Rosemary', 'Paprika', 'Sea Salt', 'Fennel'];
      tipEn = 'Season generously with Sea Salt, Paprika, and crushed Rosemary 45 minutes before searing over hot coals.';
      tipSw = 'Paka Sea Salt, Paprika na majani ya Rosemary dakika 45 kabla ya kuchoma kwenye makaa moto.';
    } else if (/stir/i.test(qLower)) {
      style = 'stir-fried beef';
      styleSw = 'nyama ya kukaanga haraka';
      picks = ['Sesame', 'Paprika', 'Turmeric', 'Sea Salt'];
      tipEn = 'Flash-sear beef strips with Paprika & Turmeric, finishing with toasted Sesame seeds.';
      tipSw = 'Kaanga vipande vyembamba vya nyama na Paprika na Manjano, kisha nyunyizia Ufuta (Sesame) juu.';
    }
    const prods = pickCatalogProducts(allSpices, picks, 4);
    replyPayload = {
      language: lang,
      intent: 'Product Discovery & Recommendations',
      online: false,
      chatOnly: true,
      title: isSw ? `Viungo vya ${styleSw}` : `Recommended Spices for ${style.charAt(0).toUpperCase() + style.slice(1)}`,
      summary: isSw
        ? `Hakika! Kwa **${styleSw}**, hivi hapa viungo vilivyopo stoo kwa sasa:\n\n💡 **Kidokezo:** ${tipSw}`
        : `Great pick! For **${style}**, here are our best in-stock Sun Organics spices:\n\n💡 **Chef tip:** ${tipEn}`,
      products: prods.map(toProductCard),
      quickActions: isSw ? ['🍲 Hatua za kupika nyama', '📦 Usafiri & Malipo'] : ['🍲 Steps to cook beef stew', '📦 Orders & delivery'],
      pairWith: picks,
      sources: [],
    };
  }

  // 7. Customer Support & Human Hand-off (EN & SW)
  if (
    !replyPayload &&
    /\b(human|agent|person|staff|support|manager|speak to|talk to|call|complaint|refund|damaged|wrong item|missing item|missing order|didn't receive|not arrived|broken|issue with my order|mhudumu|binadamu|mtu halisi|rudisha|haribika|imeharibika|tatizo|malalamiko|haikufika|piga simu|ongea na mtu)\b/i.test(
      qLower
    )
  ) {
    req.db
      .prepare(`UPDATE chat_conversations SET status = 'Needs Human', handoff_reason = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(rawQuestion.slice(0, 200), convo.id);
    logAudit(req.db, req.user, 'HUMAN_HANDOFF_REQUEST', 'ChatConversation', convo.id, `Hand-off triggered by: "${rawQuestion.slice(0, 120)}"`);

    replyPayload = isSw
      ? {
          language: 'sw',
          intent: 'Human Support & Hand-off',
          online: false,
          chatOnly: true,
          title: 'Nakuunganisha na Mhudumu Wetu',
          summary: `Pole sana ${req.user.name}! 🌿 Sitaki ukose msaada sahihi, kwa hiyo nimekuunganisha moja kwa moja na **timu yetu ya huduma kwa wateja**.\n\nMazungumzo haya yamewekwa alama **"Needs Human"** ili Admin wetu ajibu hapa hapa punde, au unaweza kupiga simu moja kwa moja **0113 440 576**.\n\nTafadhali taja namba yako ya agizo (mfano \`SO-...\`) kama lipo ili tusaidie haraka!`,
          quickActions: ['📦 Angalia maagizo yangu', '🛍️ Mnauza viungo gani?'],
          products: [],
          sources: [],
        }
      : {
          language: 'en',
          intent: 'Human Support & Hand-off',
          online: false,
          chatOnly: true,
          title: 'Connecting You with Sun Organics Support',
          summary: `I'm really sorry about that, ${req.user.name} — let me hand you right over to our human support team so they can sort this out personally. 🌿\n\nI've flagged this chat as **"Needs Human"** for our Admin team (they will reply right in this thread), or you can call **0113 440 576** directly.\n\nIf it's about an order, just drop your order number (like \`SO-...\`) here!`,
          quickActions: ['📦 View my recent orders', '🛍️ Browse our spices'],
          products: [],
          sources: [],
        };
  }

  // 1. Greeting & Introduction
  else if (
    !replyPayload &&
    (/^(hi|hello|hey|habari|jambo|hujambo|sijambo|mambo|niaje|good\s+(morning|afternoon|evening)|help|menu|start|msaada)\b[!.,?\s]*$/i.test(qLower) ||
      /\b(what can you do|what do you do|who are you|introduce yourself|your capabilities|how can you help|unaweza kufanya nini|wewe ni nani|nisaidie)\b/i.test(qLower))
  ) {
    replyPayload = buildGreetingPayload(req.user.name, lang);
  }

  // 3a. Spice Comparisons ("difference between paprika and cayenne", "tofauti kati ya...")
  else if (!replyPayload && /\b(difference between|compare|vs|versus|tofauti|linganisha)\b/i.test(qLower)) {
    if (qLower.includes('paprika') || qLower.includes('cayenne')) {
      const prods = pickCatalogProducts(allSpices, ['Paprika', 'Mchuzi Mix'], 2);
      replyPayload = isSw
        ? {
            language: 'sw',
            intent: 'Spice Knowledge & Education',
            online: false,
            chatOnly: true,
            title: 'Tofauti Kati ya Paprika na Cayenne Pepper',
            summary: `Swali zuri sana! Ingawa vyote viwili hutokana na pilipili nyekundu, ladha zao ni tofauti kabisa:\n\n• **Paprika** (tunauza Sun Organics!): Ni mpole, tamu kidogo, na ina rangi nyekundu nzuri — haitoi moto wa kuwasha, kwa hiyo inafaa kwa kuku, samaki, fries, na mchuzi.\n• **Cayenne Pepper** (kwa sasa hatuuzi peke yake): Ni pilipili kali sana yenye moto mkali.\n\nKama unapenda rangi nzuri na harufu tamu bila kuwasha, tumia **Sun Organics Paprika** au ongeza **Mchuzi Mix** kwa kina cha ladha!`,
            products: prods.map(toProductCard),
            quickActions: ['🛍️ Mnauza viungo gani?', '🍲 Mapishi na Paprika'],
            sources: [],
          }
        : {
            language: 'en',
            intent: 'Spice Knowledge & Education',
            online: false,
            chatOnly: true,
            title: 'Paprika vs. Cayenne Pepper — Here’s the Difference!',
            summary: `Great question! Even though both are made from dried red Capsicum peppers, they act very differently in cooking:\n\n• **Paprika** *(In stock at Sun Organics!)* — Mild, slightly sweet, and earthy with vibrant red colour. Zero fiery burn, so you can use generous spoonfuls on grilled chicken, fish, fries, and stews.\n• **Cayenne Pepper** *(Not currently sold standalone by us)* — Pure fiery heat (30,000–50,000 Scoville units), usually used just a pinch at a time.\n\nIf you want gorgeous colour and gentle warmth that everyone at the table can enjoy, **Sun Organics Paprika** paired with **Mchuzi Mix** is the way to go!`,
            products: prods.map(toProductCard),
            quickActions: ['🛍️ What spices do you sell?', '🍲 Steps to cook with Paprika'],
            sources: [],
          };
    } else if (qLower.includes('cumin') || qLower.includes('coriander') || qLower.includes('uzile') || qLower.includes('giligilani')) {
      const prods = pickCatalogProducts(allSpices, ['Pilau', 'Mchuzi Mix', 'Fennel'], 3);
      replyPayload = isSw
        ? {
            language: 'sw',
            intent: 'Spice Knowledge & Education',
            online: false,
            chatOnly: true,
            title: 'Tofauti Kati ya Cumin (Uzile) na Coriander (Giligilani)',
            summary: `Ingawa viungo hivi viwili hupenda kutumiwa pamoja:\n\n• **Cumin (Uzile)**: Ina ladha nzito ya udongo na moshi mpole — msingi mkuu wa pilau na nyama.\n• **Coriander (Giligilani)**: Ina ladha nyepesi ya limau na maua — inang'arisha mchuzi na mboga.\n\n*Kwa uwazi:* Kwa sasa hatuuzi Cumin au Coriander zikiwa pekee, lakini utapata uwiano huo mzuri ndani ya **Sun Organics Pilau Blend** na **Mchuzi Mix**!`,
            products: prods.map(toProductCard),
            quickActions: ['🍚 Nataka kupika pilau', '🛍️ Angalia viungo vyote'],
            sources: [],
          }
        : {
            language: 'en',
            intent: 'Spice Knowledge & Education',
            online: false,
            chatOnly: true,
            title: 'Cumin vs. Coriander — What’s the Difference?',
            summary: `They’re classic kitchen partners, yet each brings something distinct:\n\n• **Cumin** is earthy, warm, nutty, and slightly smoky — perfect for spiced rice, beans, and meat rubs.\n• **Coriander** is bright, citrusy, and lightly floral — lifting marinades, curries, and roasted veggies.\n\n*Quick honesty note:* We don't currently sell standalone Cumin or Coriander jars, though you can capture that balanced aromatic warmth inside our **Sun Organics Pilau Blend** and **Mchuzi Mix**!`,
            products: prods.map(toProductCard),
            quickActions: ['🍚 I want to make pilau', '🛍️ What spices do you sell?'],
            sources: [],
          };
    } else if (mentionedSpices.length >= 2) {
      const [s1, s2] = mentionedSpices;
      const p1 = SPICE_PROFILES[s1.name];
      const p2 = SPICE_PROFILES[s2.name];
      replyPayload = {
        language: lang,
        intent: 'Spice Knowledge & Education',
        online: false,
        chatOnly: true,
        title: isSw ? `Tofauti Kati ya ${s1.name} na ${s2.name}` : `${s1.name} vs. ${s2.name}`,
        summary: isSw
          ? `Hivi ndivyo viungo hivi viwili vinavyotofautiana:\n\n• **${s1.name}**: ${p1?.tasteSw || s1.description} (${p1?.heatSw || ''})\n• **${s2.name}**: ${p2?.tasteSw || s2.description} (${p2?.heatSw || ''})\n\nUnaweza kubofya kadi hapa chini kuziona kwenye duka au kuziweka kwenye kikapu!`
          : `Here is how these two Sun Organics favourites compare:\n\n• **${s1.name}**: ${p1?.tasteEn || s1.description} (${p1?.heatEn || ''})\n• **${s2.name}**: ${p2?.tasteEn || s2.description} (${p2?.heatEn || ''})\n\nWould you like a recipe using either of them?`,
        products: [toProductCard(s1), toProductCard(s2)],
        quickActions: isSw ? [`🍲 Pishi la ${s1.name}`, `🍲 Pishi la ${s2.name}`] : [`🍲 Recipe with ${s1.name}`, `🍲 Recipe with ${s2.name}`],
        sources: [],
      };
    }
  }

  // 6. Orders, Delivery, Payments & Cancellation (EN & SW)
  if (
    !replyPayload &&
    /\b(order|orders|track|tracking|delivery|deliver|shipping|dispatch|nairobi|cancel|pay|payment|payments|mpesa|m-pesa|invoice|checkout|wholesale|discount|agizo|maagizo|kuagiza|malipo|usafiri|usafirishaji|peleka|mnapeleka|mikoani|kufuta)\b/i.test(
      qLower
    )
  ) {
    const orderLinesText = recentOrders.length
      ? recentOrders
          .map(
            (o) =>
              `• **${o.order_number}** — *${o.status}* (KSh ${Math.round(o.total_amount).toLocaleString()})${o.tracking_number ? ` · Tracking: \`${o.tracking_number}\`` : ''}`
          )
          .join('\n')
      : isSw
      ? '• Hujafanya agizo bado — bonyeza **Add** kwenye kiungo chochote kisha lipa kupitia **Cart**!'
      : '• No orders yet — tap **Add** on any spice card to start your cart!';

    const isNairobiOrArea = /\b(nairobi|deliver|delivery|areas|how much is delivery|shipping|how long|peleka|mnapeleka|usafiri|mikoani)\b/i.test(qLower);
    const isCancel = /\b(cancel|kufuta)\b/i.test(qLower);

    let summary = '';
    if (isSw) {
      summary = isCancel
        ? `Kwa sasa kufuta agizo kiotomatiki hakupo mara tu likianza kufungwa. Kama agizo lako bado liko **Confirmed**, bonyeza **Human** hapo juu au piga **0113 440 576** ukiwa na namba yako ya agizo ili timu yetu ilisimamishe mapema.\n\n**Maagizo yako ya karibuni:**\n${orderLinesText}`
        : isNairobiOrArea
        ? `Ndiyo kabisa! 🚚 Tunatuma mizigo **Nairobi na kote Kenya** kupitia rider wa haraka, **G4S**, au **FedEx** kulingana na mtaa au mkoa wako.\n\nBei ya usafiri na muda wa kufika hutegemea eneo na uzito wa mzigo — tafadhali tuulize hapa au piga **0113 440 576** ili upate gharama halisi ya usafiri kabla ya kuthibitisha.\n\n**Maagizo yako ya karibuni:**\n${orderLinesText}`
        : `Kuagiza Sun Organics ni rahisi sana! 🛒\n\n1. Chagua kifungashio chako (kuanzia **KSh 20**) kisha bonyeza **Add to Cart**.\n2. Fungua **Cart** hapo juu kulia kukamilisha (**Checkout**).\n3. **Malipo:** Wateja wa rejareja hulipa **M-Pesa / Prepaid**; wateja wa jumla (Wholesale/Distributor) wanapata punguzo la **8%–20%** na **Net 15–45**.\n4. **Kufuatilia:** Fungua ukurasa wa **Orders & Invoices** kuona status na namba ya G4S/FedEx.\n\n**Maagizo yako ya karibuni:**\n${orderLinesText}`;
    } else {
      summary = isCancel
        ? `Self-service cancellation isn't automated once packing starts, so let's act fast: tap **Human** at the top right or call **0113 440 576** with your order number so our team can cancel or update it before dispatch.\n\n**Your recent orders:**\n${orderLinesText}`
        : isNairobiOrArea
        ? `Yes, we definitely deliver! 🚚 We ship across **Nairobi** and **countrywide** using local riders, **G4S**, and **FedEx** depending on your town and parcel weight.\n\nDelivery fees and exact transit times vary by location, so message our team here or call **0113 440 576** anytime for an exact delivery quote before dispatch.\n\n**Your recent orders:**\n${orderLinesText}`
        : `Ordering is super easy! 🛒\n\n• **How to order:** Pick your pack size (starting from **KSh 20**), tap **Add to Cart**, and click **Checkout** in your top-right Cart.\n• **Payment:** Retail orders support **Prepaid / M-Pesa**; Wholesale Tier A/B & Distributor accounts get automatic **8%–20%** discounts & Net 15–45 terms.\n• **Tracking:** Track every step (` + '`Confirmed → Packing → Dispatched → Delivered`' + `) in **Orders & Invoices**.\n\n**Your recent orders:**\n${orderLinesText}`;
    }

    replyPayload = {
      language: lang,
      intent: 'Orders, Delivery & Payments',
      online: false,
      chatOnly: true,
      title: isSw
        ? isCancel
          ? 'Kufuta au Kubadilisha Agizo'
          : isNairobiOrArea
          ? 'Usafirishaji Nairobi & Mikoani'
          : 'Kuagiza, Malipo & Ufuatiliaji'
        : isCancel
        ? 'Order Cancellation Help'
        : isNairobiOrArea
        ? 'Delivery Areas & Courier Info'
        : 'Orders, Delivery & Payments',
      summary,
      quickActions: isSw
        ? ['💬 Ongea na mhudumu', '🛍️ Mnauza viungo gani?']
        : ['💬 Talk to customer support', '🛍️ What spices do you sell?'],
      products: [],
      sources: [],
    };
  }

  // 5. Product Information & FAQs (EN & SW)
  else if (
    !replyPayload &&
    /\b(price|prices|cost|how much|ksh|pack|packs|package|size|sizes|grams|faq|faqs|expire|expiry|shelf\s*life|storage|store|organic|natural|kebs|haccp|quality|available|stock|in stock|hot|spicy|mild|strong|ingredient|ingredients|bei|shilingi|ngapi|uzito|gramu|ukubwa|stoo|ipo|inapatikana|asili|halisi|kuhifadhi|tunza|kali|pilipili|viambato)\b/i.test(
      qLower
    )
  ) {
    if (/\b(organic|pure|natural|certification|certified|asili|halisi)\b/i.test(qLower) && !spice) {
      const topProds = pickCatalogProducts(allSpices, ['Paprika', 'Turmeric', 'Pilau', 'Hibiscus Powder'], 4);
      replyPayload = isSw
        ? {
            language: 'sw',
            intent: 'Product Info & FAQs',
            online: false,
            chatOnly: true,
            title: 'Je, Viungo vya Sun Organics Ni vya Asili?',
            summary: `Ndiyo! **Sun Organics** tunajivunia kuleta viungo, majani na nafaka safi za asili bila vichanganyaji au rangi bandia. 🌿\n\nKila mzigo mpya hukaguliwa kwa viwango vya **KEBS & HACCP** (unyevu, harufu halisi, usafi, na vipimo vya maabara) kabla ya kufungashwa.\n\nHivi hapa baadhi ya viungo vyetu vilivyo stoo leo:`,
            products: topProds.map(toProductCard),
            quickActions: ['🛍️ Mnauza viungo gani?', '📦 Bei & Vifungashio'],
            sources: [],
          }
        : {
            language: 'en',
            intent: 'Product Info & FAQs',
            online: false,
            chatOnly: true,
            title: 'Are Sun Organics Spices Pure & Natural?',
            summary: `Yes! At **Sun Organics**, our mission is *Healthy Traditions, Wholesome Living* — pure single-origin spices, herbs, cereals, and signature blends without fillers or artificial dyes. 🌿\n\nEvery batch goes through **KEBS & HACCP** quality checks (moisture levels, aroma score, cleanliness, and lab screening) before it is packed for you.\n\nHere are a few customer favourites verified in stock right now:`,
            products: topProds.map(toProductCard),
            quickActions: ['🛍️ What spices do you sell?', '📦 Pack sizes & prices'],
            sources: [],
          };
    } else if (/\b(store|storage|keep|preserve|kuhifadhi|tunza)\b/i.test(qLower) && !spice) {
      replyPayload = isSw
        ? {
            language: 'sw',
            intent: 'Product Info & FAQs',
            online: false,
            chatOnly: true,
            title: 'Jinsi ya Kuhifadhi Viungo Vikae Muda Mrefu',
            summary: `Ili viungo vyako visipoteze harufu na ladha haraka, zingatia mambo haya matatu rahisi:\n\n1. **Funga vizuri:** Weka kwenye kopo au chupa isiyoingiza hewa mara tu ukifungua kifungashio.\n2. **Mahali pakavu na baridi:** Epuka kuweka karibu na jiko lenye mvuke au jua moja kwa moja.\n3. **Kijiko kikavu:** Tumia kijiko kikavu kila wakati ili unyevu usigandishe unga kama Paprika au Manjano.\n\nVikihifadhiwa vizuri, viungo vya unga hukaa **miezi 12–18** na mbegu nzima **miezi 18–24**!`,
            quickActions: ['🛍️ Mnauza viungo gani?', '🌿 Viungo vikali vs mpole'],
            products: [],
            sources: [],
          }
        : {
            language: 'en',
            intent: 'Product Info & FAQs',
            online: false,
            chatOnly: true,
            title: 'How to Store Your Spices So They Stay Fresh',
            summary: `Steam, sunlight, and air are the quickest way for spices to lose their aroma! Here is how to keep them vibrant for 12–24 months:\n\n• **Seal tightly** in an airtight jar right after opening.\n• **Keep away from heat & steam** (store in a cool, dry cupboard rather than right above your stove).\n• **Always scoop with a dry spoon** so moisture doesn’t clump blends like Mchuzi Mix or Hibiscus Powder.`,
            quickActions: ['🛍️ Browse our spices', '🌿 Mild vs strong spices'],
            products: [],
            sources: [],
          };
    } else if (/\b(mild|strong|hot|spicy|heat|kali|pilipili)\b/i.test(qLower) && !spice) {
      const sampleStrong = pickCatalogProducts(allSpices, ['Star Anise', 'Fenugreek', 'Rosemary', 'Paprika', 'Fennel'], 5);
      replyPayload = isSw
        ? {
            language: 'sw',
            intent: 'Spice Knowledge & Education',
            online: false,
            chatOnly: true,
            title: 'Viungo Vipi ni Vikali na Vipi ni Vimpole?',
            summary: `Habari njema: hakuna kiungo chetu chenye pilipili kali ya kuwasha mdomo! Hata hivyo, baadhi zina **harufu nzito** inayohitaji kiasi kidogo tu:\n\n• **Vimpole & Rahisi Kila Siku:** Paprika, Manjano (Turmeric), Fennel, Mint, Chia, Flax & Ufuta.\n• **Harufu Nzito (tumia kidogo):** Star Anise (nyota 1–2 tu), Fenugreek (¼–½ kijiko), Rosemary, na Pilau Blend.`,
            products: sampleStrong.map(toProductCard),
            quickActions: ['🌿 Paprika vs Cayenne', '🍲 Viungo vya kuku'],
            sources: [],
          }
        : {
            language: 'en',
            intent: 'Spice Knowledge & Education',
            online: false,
            chatOnly: true,
            title: 'Which Spices Are Mild vs. Strong?',
            summary: `Good news — none of our current Sun Organics spices pack fiery chilli burn, so they're great for the whole family! The main difference is **aroma strength**:\n\n• **Mild & Gentle:** Paprika, Turmeric, Fennel, Mint, Sesame, Chia & Flax — easy to season generously.\n• **Bold & Concentrated Aroma:** Star Anise (just 1–2 pods per pot), Fenugreek (¼–½ tsp), Rosemary, and our Pilau & Mchuzi blends.`,
            products: sampleStrong.map(toProductCard),
            quickActions: ['🌿 Paprika vs Cayenne', '🍲 Recommend spices for chicken'],
            sources: [],
          };
    } else if (spice) {
      const prof = SPICE_PROFILES[spice.name];
      const card = toProductCard(spice);
      const packSummary = (spice.packs || []).map((p) => `${p.label} @ KSh ${p.price_kes}`).join(' · ');
      const bomSummary = spice.recipeIngredients?.length
        ? isSw
          ? `Mchanganyiko wake una: ${spice.recipeIngredients.map((ri) => `${ri.ingredient_name} (${ri.ratio_pct}%)`).join(', ')}.`
          : `Blend breakdown: ${spice.recipeIngredients.map((ri) => `${ri.ingredient_name} (${ri.ratio_pct}%)`).join(', ')}.`
        : '';

      replyPayload = isSw
        ? {
            language: 'sw',
            intent: 'Product Info & FAQs',
            online: false,
            chatOnly: true,
            title: `${spice.name} — Bei, Stoo & Maelezo`,
            summary: `Hii hapa taarifa kamili ya **${spice.name}** moja kwa moja kutoka kwenye mfumo wetu:\n\n• **Hali ya Stoo:** ${card.inStock ? `Ipo stoo (${card.availableGrams.toLocaleString()}g zinapatikana sasa)` : 'Imeisha kwa sasa'}\n• **Vifungashio & Bei:** ${packSummary || card.priceLabel}\n• **Ladha & Ukali:** ${prof ? `${prof.tasteSw} (${prof.heatSw})` : spice.description}\n${bomSummary ? `• **Viambato:** ${bomSummary}\n` : ''}• **Matumizi & Kuhifadhi:** ${spice.culinary_uses || spice.description} Hifadhi mahali pakavu hadi siku ${spice.shelf_life_days}.`,
            products: [card],
            quickActions: [`🍲 Pishi la ${spice.name}`, `🌿 Faida za ${spice.name}`],
            sources: [],
          }
        : {
            language: 'en',
            intent: 'Product Info & FAQs',
            online: false,
            chatOnly: true,
            title: `${spice.name} — Price, Stock & FAQs`,
            summary: `Here’s everything verified for **Sun Organics ${spice.name}**:\n\n• **Availability:** ${card.inStock ? `✅ In stock (${card.availableGrams.toLocaleString()}g QA-passed ready)` : '❌ Currently out of stock'}\n• **Pack Sizes & Prices:** ${packSummary || card.priceLabel}\n• **Taste & Heat:** ${prof ? `${prof.tasteEn} (${prof.heatEn})` : spice.description}\n${bomSummary ? `• **Blend Ingredients:** ${bomSummary}\n` : ''}• **How to Use & Store:** ${spice.culinary_uses || spice.description} Keep sealed (${spice.storage_zone}) for up to ${spice.shelf_life_days} days.`,
            products: [card],
            quickActions: [`🍲 Recipe with ${spice.name}`, `🌿 Learn more about ${spice.name}`],
            sources: [],
          };
    } else {
      const sampleProds = allSpices.slice(0, 6);
      replyPayload = isSw
        ? {
            language: 'sw',
            intent: 'Product Info & FAQs',
            online: false,
            chatOnly: true,
            title: 'Bei za Sun Organics & Vifungashio',
            summary: `Tuna bidhaa **${allSpices.length}** za asili zilizokaguliwa na KEBS & HACCP! Vifungashio vyetu vinaanzia **KSh 20** (pakiti ndogo za 10g–15g), za kati **KSh 30–60**, hadi pakiti kubwa za familia (**KSh 100–330**).\n\nKadi zilizo hapa chini zinaonyesha bei halisi na kama zipo stoo sasa hivi:`,
            products: sampleProds.map(toProductCard),
            quickActions: ['🛍️ Onyesha viungo vyote', '📦 Usafiri & Malipo'],
            sources: [],
          }
        : {
            language: 'en',
            intent: 'Product Info & FAQs',
            online: false,
            chatOnly: true,
            title: 'Sun Organics Prices, Sizes & Quality FAQs',
            summary: `We stock **${allSpices.length}** herbs, spices, cereals & signature blends! Retail packs start at just **KSh 20** (10g–15g), medium packs run **KSh 30–60**, and value family packs go up to **KSh 100–330**.\n\nEvery card below reflects real-time warehouse stock and listed KSh pricing:`,
            products: sampleProds.map(toProductCard),
            quickActions: ['🛍️ What spices do you sell?', '📦 Orders & delivery'],
            sources: [],
          };
    }
  }

  // 2. Product Discovery & Recommendations (EN & SW) — skip when explicitly asking for step-by-step recipes
  else if (
    !replyPayload &&
    !/\b(steps|step-by-step|how to make|how to cook|recipe|hatua za|jinsi ya kupika|pishi la)\b/i.test(qLower) &&
    /\b(what spices do you sell|recommend|suggest|discover|browse|catalog|catalogue|list|products|what should i buy|help me choose|don't know|not sure|already have|in my kitchen|chicken|beef|fish|tilapia|meat|marinat|vegetables|veggies|pilau|biryani|tea|breakfast|porridge|cereal|mnauza|viungo gani|nipendekezee|pendekeza|chagua|sijui|kuku|nyama|samaki|mboga|wali|chai|uji|kifungua kinywa|orodha)\b/i.test(
      qLower
    )
  ) {
    if (/\b(chicken|kuku)\b/i.test(qLower) && !/\b(grill|grilled|kuchoma|choma|fry|fried|kaanga|roast|kuoka|stew|mchuzi|curry)\b/i.test(qLower)) {
      const chickenPicks = pickCatalogProducts(allSpices, ['Paprika', 'Mchuzi Mix', 'Rosemary', 'Turmeric'], 4);
      replyPayload = isSw
        ? {
            language: 'sw',
            intent: 'Product Discovery & Recommendations',
            online: false,
            chatOnly: true,
            conversationContext: 'awaiting_chicken_style',
            title: 'Viungo Bora vya Kupikia Kuku 🌶️',
            summary: `Hakika! 🍗 Viungo sahihi vitafanya kuku wako awe mtamu ajabu.\n\nNiambie kidogo — je, unapika **kuku wa kuchoma**, **wa kukaanga**, **wa kuoka**, au **kuku wa mchuzi**?\n\nWakati huo huo, hivi ndivyo viungo vyetu vinavyopendwa sana kwa kuku:`,
            products: chickenPicks.map(toProductCard),
            quickActions: ['Kuku wa kuchoma', 'Kuku wa kukaanga', 'Kuku wa kuoka', 'Kuku wa mchuzi'],
            sources: [],
          }
        : {
            language: 'en',
            intent: 'Product Discovery & Recommendations',
            online: false,
            chatOnly: true,
            conversationContext: 'awaiting_chicken_style',
            title: 'Picking the Best Spices for Chicken 🌶️',
            summary: `Absolutely! 🍗 The right spices can take your chicken from good to unforgettable.\n\nAre you preparing **grilled**, **fried**, **roasted**, or **stewed** chicken? Pick one below (or type it) so I can dial in the exact blend — and meanwhile, here are our top verified picks for chicken:`,
            products: chickenPicks.map(toProductCard),
            quickActions: ['Grilled chicken', 'Fried chicken', 'Roasted chicken', 'Stewed chicken'],
            sources: [],
          };
    } else if (/\b(beef|nyama)\b/i.test(qLower) && !/\b(stew|mchuzi|grill|kuchoma|choma|stir|roast|pilau|biryani)\b/i.test(qLower)) {
      const beefPicks = pickCatalogProducts(allSpices, ['Mchuzi Mix', 'Paprika', 'Rosemary', 'Turmeric'], 4);
      replyPayload = isSw
        ? {
            language: 'sw',
            intent: 'Product Discovery & Recommendations',
            online: false,
            chatOnly: true,
            conversationContext: 'awaiting_beef_style',
            title: 'Viungo Gani Vinafaa Kwa Nyama ya Ng’ombe?',
            summary: `Kwa pishi tamu la nyama usiku wa leo, **Mchuzi Mix**, **Paprika**, na **Rosemary** ni moto wa kuotea mbali! 🔥\n\nJe, unatengeneza **mchuzi wa nyama**, **nyama choma**, au **nyama ya kukaanga haraka**?`,
            products: beefPicks.map(toProductCard),
            quickActions: ['Mchuzi wa nyama', 'Nyama choma', 'Nyama ya kukaanga'],
            sources: [],
          }
        : {
            language: 'en',
            intent: 'Product Discovery & Recommendations',
            online: false,
            chatOnly: true,
            conversationContext: 'awaiting_beef_style',
            title: 'Best Spices for Beef Tonight 🥩',
            summary: `For flavourful beef, **Mchuzi Mix**, **Paprika**, **Rosemary**, and **Sea Salt** are amazing together!\n\nAre you cooking **beef stew**, **grilled beef / nyama choma**, or **stir-fried beef**?`,
            products: beefPicks.map(toProductCard),
            quickActions: ['Beef stew', 'Grilled beef', 'Stir-fried beef'],
            sources: [],
          };
    } else if (/\b(help me choose|don't know|not sure|already have|in my kitchen|chagua|sijui|nina)\b/i.test(qLower) && !mentionedSpices.length) {
      const starters = pickCatalogProducts(allSpices, ['Mchuzi Mix', 'Paprika', 'Pilau', 'Turmeric', 'Rosemary'], 5);
      replyPayload = isSw
        ? {
            language: 'sw',
            intent: 'Product Discovery & Recommendations',
            online: false,
            chatOnly: true,
            title: 'Karibu Nikusaidie Kuchagua Viungo 🌿',
            summary: `Usijali kabisa! Niambie tu ni vyakula gani unapenda kupika mara nyingi — au viungo/vyakula ulivyo navyo jikoni sasa hivi (mfano vitunguu, nyanya, mchele, kuku) — nami nitakupendekezea chaguo bora.\n\nHivi hapa viungo 5 muhimu kwa kila jiko:`,
            products: starters.map(toProductCard),
            quickActions: ['🍲 Napika kuku na mchuzi', '🍚 Nataka kupika Pilau', '🫖 Chai na uji mzuri'],
            sources: [],
          }
        : {
            language: 'en',
            intent: 'Product Discovery & Recommendations',
            online: false,
            chatOnly: true,
            title: 'Let’s Pick the Best Spices for Your Kitchen 🌿',
            summary: `No worries at all — that's what I'm here for! Tell me what you like cooking most, or even just what's sitting in your kitchen right now (onions, tomatoes, rice, chicken, ginger...), and I'll match the right Sun Organics staples.\n\nHere are our 5 everyday bestsellers:`,
            products: starters.map(toProductCard),
            quickActions: ['🍲 Chicken & stews', '🍚 I want to make Pilau', '🫖 Teas & healthy breakfast'],
            sources: [],
          };
    } else {
      let matches = allSpices;
      let titleEn = 'All Verified Sun Organics Spices, Herbs & Seeds';
      let titleSw = 'Viungo, Majani & Mbegu Zote za Sun Organics';
      let summaryEn = `We carry **${allSpices.length} verified products** starting at **KSh 20**. Here is a selection from our live catalogue — tap **Add** or **View** on any item:`;
      let summarySw = `Tuna bidhaa **${allSpices.length} halisi** kuanzia **KSh 20** tu! Tazama hapa chini (zinaonyesha bei halisi na kama zipo stoo):`;

      if (/\b(fish|tilapia|seafood|samaki)\b/i.test(qLower)) {
        matches = pickCatalogProducts(allSpices, ['Paprika', 'Rosemary', 'Fennel', 'Sea Salt', 'Turmeric', 'Mchuzi Mix'], 5);
        titleEn = 'Best Sun Organics Spices for Fish';
        titleSw = 'Viungo Bora vya Kupikia Samaki';
        summaryEn = 'Fish loves bright herbs, sweet fennel, golden turmeric, and mild paprika rather than heavy spices. These in-stock picks work wonderfully for grilled, pan-fried, or coconut fish curry:';
        summarySw = 'Samaki anapendeza sana kwa majani mazuri kama Rosemary, Fennel, Manjano (Turmeric) na Paprika mpole bila kuficha ladha yake halisi:';
      } else if (/\b(pilau|biryani|rice|wali)\b/i.test(qLower)) {
        matches = pickCatalogProducts(allSpices, ['Pilau', 'Cinnamon', 'Star Anise', 'Turmeric', 'Fennel'], 5);
        titleEn = 'Essential Spices for Pilau & Biryani';
        titleSw = 'Viungo Halisi vya Pilau & Biryani';
        summaryEn = 'For rich, fragrant coastal Pilau or Biryani, combine our signature **Pilau Blend** with whole warm aromatics like **Cinnamon**, **Star Anise**, and a touch of **Turmeric**:';
        summarySw = 'Kwa pilau au biryani yenye harufu ya kumtoa nyoka pangoni, changanya **Pilau Blend** yetu na **Mdalasini (Cinnamon)**, **Star Anise**, na **Manjano (Turmeric)**:';
      } else if (/\bmarinat/i.test(qLower)) {
        matches = pickCatalogProducts(allSpices, ['Paprika', 'Rosemary', 'Sea Salt', 'Turmeric', 'Mint'], 5);
        titleEn = 'Top Spices for Marinating Meat';
        titleSw = 'Viungo Bora vya Kuweka Marinade ya Nyama';
        summaryEn = 'Mix these spices with cooking oil, lemon or vinegar, and garlic to tenderise and flavour meat deeply before grilling or roasting:';
        summarySw = 'Changanya viungo hivi na mafuta, limau au siki na kitunguu saumu ili nyama ilainike na kuingia ladha vizuri:';
      } else if (/\b(vegetables|veggies|salad|greens|mboga)\b/i.test(qLower)) {
        matches = pickCatalogProducts(allSpices, ['Paprika', 'Turmeric', 'Rosemary', 'Sea Salt', 'Sesame'], 5);
        titleEn = 'Best Spices for Vegetables & Salads';
        titleSw = 'Viungo Bora vya Mboga za Majani & Saladi';
        summaryEn = 'Give sautéed greens, roasted potatoes, and stir-fried veggies extra colour and crunch with these pantry picks:';
        summarySw = 'Fanya mboga zako, viazi, au saladi zivutie zaidi kwa ladha ya **Paprika**, **Manjano**, **Rosemary**, na **Ufuta (Sesame)**:';
      } else if (/\b(tea|chai|drink|refresh)\b/i.test(qLower)) {
        matches = pickCatalogProducts(allSpices, ['Hibiscus Powder', 'Mint', 'Cinnamon', 'Star Anise', 'Fennel', 'Turmeric'], 5);
        titleEn = 'Herbal Teas & Refreshing Spices';
        titleSw = 'Viungo vya Chai Tamu & Vinywaji';
        summaryEn = 'Brew tangy iced hibiscus, cool mint tea, or spiced cinnamon masala chai from our herbal & spice collection:';
        summarySw = 'Tengeneza chai yenye harufu nzuri au juisi ya kuburudisha kwa kutumia **Hibiscus**, **Mnanaa (Mint)**, **Mdalasini**, na **Manjano**:';
      } else if (/\b(breakfast|porridge|smoothie|cereal|uji|kifungua kinywa)\b/i.test(qLower)) {
        matches = pickCatalogProducts(allSpices, ['Chia', 'Flax', 'Sesame', 'Cinnamon', 'Hibiscus Powder'], 5);
        titleEn = 'Seeds & Spices for Porridge & Smoothies';
        titleSw = 'Mbegu & Viungo vya Uji na Smoothies';
        summaryEn = 'Boost your morning uji, oats, or smoothies with wholesome fibre-rich seeds and sweet Ceylon cinnamon:';
        summarySw = 'Ongeza virutubisho kwenye uji wako wa asubuhi au smoothie kwa **Mbegu za Chia**, **Flax**, **Ufuta**, na **Mdalasini**:';
      } else if (mentionedSpices.length > 0) {
        const partnerNames = SPICE_PAIRINGS[mentionedSpices[0].name] || ['Paprika', 'Mchuzi Mix', 'Turmeric'];
        matches = pickCatalogProducts(allSpices, [mentionedSpices[0].name, ...partnerNames], 5);
        titleEn = `Great Pairings for ${mentionedSpices.map((m) => m.name).join(' & ')}`;
        titleSw = `Viungo Vinavyopendeza na ${mentionedSpices.map((m) => m.name).join(' & ')}`;
        summaryEn = `Since you've got **${mentionedSpices.map((m) => m.name).join(' & ')}**, these complementary Sun Organics spices balance it beautifully:`;
        summarySw = `Kwa kuwa tayari una **${mentionedSpices.map((m) => m.name).join(' & ')}**, viungo hivi hupendana nacho sana jikoni:`;
      } else {
        matches = allSpices.slice(0, 8);
      }

      replyPayload = {
        language: lang,
        intent: 'Product Discovery & Recommendations',
        online: false,
        chatOnly: true,
        title: isSw ? titleSw : titleEn,
        summary: isSw ? summarySw : summaryEn,
        products: matches.slice(0, 8).map(toProductCard),
        quickActions: isSw ? ['🍲 Nipatie pishi la viungo hivi', '📦 Usafiri & Malipo'] : ['🍲 Give me a recipe using these', '📦 Orders & delivery'],
        sources: [],
      };
    }
  }

  // 3b. Spice Knowledge & Education (EN & SW)
  else if (
    !replyPayload &&
    (spice || /\b(what does|taste like|sweet or savoury|sweet or savory|what is .* used for|how do i use|matumizi|inasaidiaje|faida|mwilini|ladha)\b/i.test(qLower)) &&
    /\b(what is|taste|flavour|flavor|sweet|savoury|savory|benefit|benefits|body|help|origin|botanical|nutrition|nutrient|why use|know about|educate|good for|how do i use|used for|matumizi|faida|mwilini|ladha|inasaidia|nini|kuhusu)\b/i.test(
      qLower
    )
  ) {
    if (spice) {
      let wikiExtract = '';
      const wikiSources = [];
      const wikiRes = await fetchJson(
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(`${spice.botanical_name || spice.name} spice`)}&srlimit=1&format=json`
      );
      const wikiTitle = wikiRes?.query?.search?.[0]?.title;
      if (wikiTitle) {
        const summary = await fetchJson(
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiTitle.replace(/ /g, '_'))}`
        );
        if (summary?.extract) {
          wikiExtract = summary.extract.split('. ').slice(0, 2).join('. ') + '.';
          wikiSources.push({
            name: `Wikipedia: ${summary.title}`,
            url: summary.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(wikiTitle.replace(/ /g, '_'))}`,
          });
        }
      }

      const prof = SPICE_PROFILES[spice.name];
      const card = toProductCard(spice);
      replyPayload = isSw
        ? {
            language: 'sw',
            intent: 'Spice Knowledge & Education',
            online: Boolean(wikiExtract),
            chatOnly: true,
            title: `${spice.name} — Ladha, Matumizi & Faida Mwilini`,
            summary: `Hii hapa elimu fupi kuhusu **${spice.name}** (*${spice.botanical_name || spice.category}*): 🌿\n\n• **Ladha & Ukali:** ${prof ? `${prof.tasteSw} (${prof.heatSw})` : spice.description}\n• **Jinsi ya Kutumia Jikoni:** ${spice.culinary_uses || spice.description}\n• **Faida za Lishe Mwilini:** ${spice.health_benefits || 'Ni kiungo kizuri cha asili katika mlo wa kila siku.'}\n• **Kuhifadhi:** Funga vizuri mahali pakavu (${spice.storage_zone}) hadi siku ${spice.shelf_life_days}.`,
            products: [card],
            quickActions: [`🍲 Pishi la ${spice.name}`, `📦 Bei ya ${spice.name}`, '🛍️ Angalia viungo vingine'],
            sources: wikiSources,
          }
        : {
            language: 'en',
            intent: 'Spice Knowledge & Education',
            online: Boolean(wikiExtract),
            chatOnly: true,
            title: `${spice.name} (${spice.botanical_name || spice.category}) — Taste, Uses & Benefits`,
            summary: `Here’s the scoop on **${spice.name}**: 🌿\n\n• **Taste & Heat:** ${prof ? `${prof.tasteEn} (${prof.heatEn})` : spice.description}\n• **Culinary Uses:** ${spice.culinary_uses || spice.description}\n• **Traditional Wellness Context:** ${spice.health_benefits || 'Enjoy as part of a wholesome, balanced home-cooked diet.'}\n${wikiExtract ? `• **Background:** ${wikiExtract}\n` : ''}• **Storage:** Keep sealed in a cool, dry cupboard (${spice.storage_zone}) for up to ${spice.shelf_life_days} days.`,
            products: [card],
            quickActions: [`🍲 Recipe with ${spice.name}`, `📦 Price & stock of ${spice.name}`, '🛍️ Browse more spices'],
            sources: wikiSources,
          };
    }
  }

  // Optional LLM natural fallback/enrichment for open-ended ChatGPT-like questions when API key is configured
  if (!replyPayload) {
    const llmText = await tryOptionalLlmChat({
      question: cleanQuestion,
      lang,
      userName: req.user.name,
      allSpices,
      recentMessages: prevMessages,
      recentOrders,
    });
    if (llmText) {
      const mentioned = detectSpicesFromText(allSpices, `${cleanQuestion} ${llmText}`);
      replyPayload = {
        language: lang,
        intent: 'Recipe & Cooking Guidance',
        online: true,
        chatOnly: true,
        title: isSw ? 'Msaidizi wa Sun Organics' : 'Sun Organics AI Assistant',
        summary: llmText,
        products: (mentioned.length ? mentioned : pickCatalogProducts(allSpices, ['Paprika', 'Turmeric', 'Pilau'], 3))
          .slice(0, 4)
          .map(toProductCard),
        quickActions: isSw ? ['🛍️ Mnauza viungo gani?', '💬 Ongea na mhudumu'] : ['🛍️ What spices do you sell?', '💬 Talk to customer support'],
        sources: [],
      };
    }
  }

  // 4. Built-in Online Recipe Assistance & Bilingual Cooking Guidance (TheMealDB + Wikipedia + Kenyan Recipes)
  if (!replyPayload) {
    const keywords = extractKeywords(cleanQuestion, effectiveName);
    const dishQuery = keywords.join(' ');
    let online = false;
    let selectedMeal = null;
    let wikiInfo = null;
    const sources = [];
    const isDrinkOrTea = /\b(tea|chai|drink|juice|juisi|water|maji|smoothie|infusion|milk|maziwa|porridge|uji|pudding)\b/i.test(cleanQuestion);

    try {
      const mealPromises = [];
      if (!isDrinkOrTea && dishQuery && keywords[0]) {
        mealPromises.push(
          fetchJson(`https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(keywords[0])}`)
        );
      } else {
        mealPromises.push(Promise.resolve(null));
      }
      const ingTerm = MEALDB_SPICE_MAP[effectiveName] || (spice ? effectiveName.toLowerCase() : keywords[0] || 'spices');
      if (!isDrinkOrTea) {
        mealPromises.push(
          fetchJson(`https://www.themealdb.com/api/json/v1/1/filter.php?i=${encodeURIComponent(ingTerm)}`)
        );
      } else {
        mealPromises.push(Promise.resolve(null));
      }

      const wikiTerm = dishQuery ? `${spice ? effectiveName : ''} ${dishQuery}`.trim() : `${effectiveName} spice`;
      const wikiPromise = fetchJson(
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(wikiTerm)}&srlimit=2&format=json`
      );

      const [dishRes, ingRes, wikiSearch] = await Promise.all([mealPromises[0], mealPromises[1], wikiPromise]);
      if (dishRes || ingRes || wikiSearch) online = true;

      if (dishRes?.meals?.length && keywords[0]) {
        const kwRegex = new RegExp(`\\b${keywords[0]}`, 'i');
        const filteredMeals = dishRes.meals.filter(
          (m) => kwRegex.test(m.strMeal || '') || kwRegex.test(m.strInstructions || '')
        );
        if (filteredMeals.length) {
          const match =
            filteredMeals.find((m) => (m.strInstructions || '').toLowerCase().includes(ingTerm.split(' ')[0])) ||
            filteredMeals[0];
          selectedMeal = parseMeal(match);
        }
      }
      if (!selectedMeal && ingRes?.meals?.length) {
        const picked =
          ingRes.meals.find((m) => keywords.some((kw) => m.strMeal.toLowerCase().includes(kw))) || ingRes.meals[0];
        const full = await fetchJson(`https://www.themealdb.com/api/json/v1/1/lookup.php?i=${picked.idMeal}`);
        if (full?.meals?.[0]) selectedMeal = parseMeal(full.meals[0]);
      }
      if (selectedMeal) sources.push({ name: `TheMealDB: ${selectedMeal.name}`, url: selectedMeal.url });

      const topWikiTitle = wikiSearch?.query?.search?.[0]?.title;
      if (topWikiTitle) {
        const summary = await fetchJson(
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topWikiTitle.replace(/ /g, '_'))}`
        );
        if (summary?.extract) {
          wikiInfo = {
            title: summary.title,
            extract: summary.extract,
            url:
              summary.content_urls?.desktop?.page ||
              `https://en.wikipedia.org/wiki/${encodeURIComponent(topWikiTitle.replace(/ /g, '_'))}`,
          };
          sources.push({ name: `Wikipedia: ${wikiInfo.title}`, url: wikiInfo.url });
        }
      }
    } catch {
      // fallback below
    }

    let recNames = spice ? [spice.name, ...pairWith] : ['Pilau', 'Mchuzi Mix', 'Paprika', 'Turmeric'];
    if (/\b(ginger|tangawizi)\b/i.test(qLower) || /\b(turmeric|manjano)\b/i.test(qLower)) {
      recNames = ['Turmeric', 'Cinnamon', 'Hibiscus Powder', 'Mchuzi Mix'];
    } else if (/\bpilau|biryani\b/i.test(qLower)) {
      recNames = ['Pilau', 'Cinnamon', 'Star Anise', 'Turmeric'];
    }
    const prods = pickCatalogProducts(allSpices, recNames, 4);

    if (selectedMeal && !isSw) {
      const ingWithSpice = selectedMeal.ingredients.some((i) =>
        i.toLowerCase().includes(effectiveName.toLowerCase().split(' ')[0])
      )
        ? selectedMeal.ingredients
        : [`1–2 tsp Sun Organics ${effectiveName}`, ...selectedMeal.ingredients];

      replyPayload = {
        language: 'en',
        intent: 'Recipe & Cooking Guidance',
        online,
        title: `${selectedMeal.name}${spice ? ` (with ${effectiveName})` : ''}`,
        summary: wikiInfo
          ? `Here’s a great step-by-step recipe featuring **Sun Organics ${effectiveName}**! ${wikiInfo.extract.split('. ').slice(0, 2).join('. ')}.`
          : `Here is a delicious step-by-step recipe for **${selectedMeal.name}** seasoned with **Sun Organics ${effectiveName}**!`,
        ingredients: ingWithSpice,
        steps: selectedMeal.steps,
        products: prods.map(toProductCard),
        quickActions: ['🛍️ Show more spice pairings', '📦 Orders & delivery'],
        pairWith,
        sources,
      };
    } else if (keywords.length > 0 || spice || isDrinkOrTea) {
      const isPilau = /\bpilau|biryani\b/i.test(qLower);
      const isDrinkFallback =
        isDrinkOrTea || /tea|chai|drink|juice|juisi|water|smoothie|milk|porridge|uji|pudding/i.test(`${cleanQuestion} ${effectiveName}`);

      const steps = isSw
        ? isPilau
          ? [
              'Kaanga vitunguu vyekundu kwenye mafuta mpaka viwe vya kahawia ya dhahabu (hii ndiyo siri ya rangi ya pilau!).',
              'Ongeza kitunguu saumu, tangawizi, nyama au kuku, na vijiko 1.5–2 vya Sun Organics Pilau Blend pamoja na Mdalasini na Star Anise.',
              'Mimina mchele wa basmati uliooshwa na mchuzi wa moto (uwiano 2:1), kisha pika kwa moto mdogo dakika 15–18 ukiwa umefunika.',
              'Koroga taratibu kwa uma na upakue na kachumbari!',
            ]
          : isDrinkFallback
          ? [
              `Chota kijiko 1 cha chai cha Sun Organics ${effectiveName} weka kwenye kikombe au sufuria.`,
              'Ongeza ml 250 ya maji ya moto au maziwa, kisha acha ichemke/ikulowe dakika 5–10.',
              `Ongeza asali au limau kidogo ukipenda na ${pairWith[0]} kwa harufu nzuri zaidi!`,
            ]
          : [
              'Andaa nyama, kuku, samaki, au mboga zako kisha pasha vijiko 1–2 vya mafuta ya kupikia.',
              'Kaanga vitunguu, kitunguu saumu na nyanya mpaka vilainike na kutoa harufu.',
              `Ongeza vijiko 1–2 vya Sun Organics ${effectiveName} pamoja na ${pairWith.slice(0, 2).join(' na ')} na ukoroge sekunde 30.`,
              'Pika taratibu mpaka chakula kiive vizuri na viungo vikolee!',
            ]
        : isPilau
        ? [
            'Fry sliced red onions slowly in oil until rich deep golden-brown (the secret to authentic coastal Pilau colour).',
            'Stir in crushed garlic/ginger, cubed beef or chicken, and 1.5–2 tbsp Sun Organics Pilau Blend plus Star Anise and Cinnamon.',
            'Fold in rinsed basmati rice and warm stock (2:1 liquid-to-rice ratio), season with Sea Salt, cover tightly, and simmer gently 15–18 minutes.',
            'Fluff lightly with a fork and serve hot with fresh kachumbari!',
          ]
        : isDrinkFallback
        ? [
            `Add 1 teaspoon of Sun Organics ${effectiveName} into a mug or small pot.`,
            'Pour in 250 ml hot water or warm milk and steep gently for 5–10 minutes (or soak Chia/Flax for 15 minutes).',
            `Sweeten lightly with honey or lemon and add a pinch of ${pairWith[0]} for extra warmth!`,
          ]
        : [
            'Prep your main ingredients (chicken, beef, veggies, or rice) and heat 1–2 tbsp cooking oil.',
            'Sauté chopped onions, garlic, and tomatoes until fragrant.',
            `Bloom 1–2 tsp Sun Organics ${effectiveName} alongside ${pairWith.slice(0, 2).join(' & ')} for 30 seconds before simmering.`,
            'Cook until tender so the natural spice oils coat every bite.',
          ];

      replyPayload = {
        language: lang,
        intent: 'Recipe & Cooking Guidance',
        online,
        title: isSw
          ? isPilau
            ? 'Hatua za Kupika Pilau Tamu ya Pwani'
            : `Jinsi ya Kupika na ${effectiveName}`
          : isPilau
          ? 'Step-by-Step Coastal Pilau Guide'
          : `How to Cook & Pair with ${effectiveName}`,
        summary: isSw
          ? `Hii hapa njia rahisi na tamu sana! Fuata hatua hizi hapa chini (unaweza pia kuchukua viungo vyote moja kwa moja kwenye kadi zetu):`
          : wikiInfo?.extract
          ? `${wikiInfo.extract.split('. ').slice(0, 2).join('. ')}. Here’s an easy step-by-step guide using Sun Organics spices:`
          : `Here’s a simple, flavour-packed way to prepare this dish using Sun Organics spices:`,
        ingredients: prods.map((p) => `${p.name} — ${toProductCard(p).priceLabel}`),
        steps,
        products: prods.map(toProductCard),
        quickActions: isSw ? ['🛍️ Mnauza viungo gani?', '💬 Ongea na mhudumu'] : ['🛍️ What spices do you sell?', '💬 Talk to customer support'],
        pairWith,
        sources,
      };
    } else {
      // Unrecognized / out-of-scope -> friendly human handoff
      req.db
        .prepare(`UPDATE chat_conversations SET status = 'Needs Human', handoff_reason = ?, updated_at = datetime('now') WHERE id = ?`)
        .run(`Unmatched query: ${rawQuestion.slice(0, 160)}`, convo.id);
      replyPayload = isSw
        ? {
            language: 'sw',
            intent: 'Human Support & Hand-off',
            online: false,
            chatOnly: true,
            title: 'Nakuunganisha na Mhudumu Wetu',
            summary: `Samahani rafiki, sijapata jibu kamili la swali hilo pekee yangu. 🌿 Hebu nikuunganishe na timu yetu ya huduma kwa wateja wakusaidie haraka hapa (au piga **0113 440 576**)!`,
            products: [],
            quickActions: ['🛍️ Mnauza viungo gani?', '📦 Usafiri & Malipo'],
            sources: [],
          }
        : {
            language: 'en',
            intent: 'Human Support & Hand-off',
            online: false,
            chatOnly: true,
            title: 'Let’s Connect You with Our Team',
            summary: `I'm sorry, I couldn't find the exact answer to that on my own! 🌿 Let me connect you with our customer support team right here (or call **0113 440 576**) so a real person can assist you.`,
            products: [],
            quickActions: ['🛍️ What spices do you sell?', '📦 Orders & delivery'],
            sources: [],
          };
    }
  }

  // Anti-repeat guard
  if (lastBotMsg?.structured?.title && replyPayload?.title === lastBotMsg.structured.title && replyPayload.intent !== 'Human Support & Hand-off') {
    replyPayload.summary = isSw
      ? `${replyPayload.summary}\n\nUngependa nikuunganishe na mhudumu wetu (**0113 440 576**) au tujaribu kiungo kingine?`
      : `${replyPayload.summary}\n\nWould you like me to connect you with a human support agent on **0113 440 576**, or explore another spice?`;
    replyPayload.quickActions = isSw ? ['💬 Ongea na mhudumu', '🛍️ Angalia viungo vyote'] : ['💬 Talk to customer support', '🛍️ Browse our spices'];
  }

  const botMsgId = req.db
    .prepare(
      `INSERT INTO chat_messages (conversation_id, sender_type, sender_name, content, structured_json)
       VALUES (?, 'bot', 'Sun Organics Assistant', ?, ?)`
    )
    .run(convo.id, replyPayload.summary, JSON.stringify(replyPayload)).lastInsertRowid;

  req.db.prepare(`UPDATE chat_conversations SET updated_at = datetime('now') WHERE id = ?`).run(convo.id);

  res.json({
    conversation_id: convo.id,
    customerMessage: parseMessageRow(req.db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(custMsgId)),
    botMessage: parseMessageRow(req.db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(botMsgId)),
    ...replyPayload,
  });
});

// ================= ADMIN MODERATION ROUTES =================

router.get('/conversations', requireAuth, requireRole('Admin'), (req, res) => {
  const conversations = req.db
    .prepare(
      `SELECT cc.*, u.name AS customer_name, u.email AS customer_email, u.role AS customer_role,
              (SELECT COUNT(*) FROM chat_messages cm WHERE cm.conversation_id = cc.id) AS message_count,
              (SELECT cm.content FROM chat_messages cm WHERE cm.conversation_id = cc.id ORDER BY cm.id DESC LIMIT 1) AS last_message
       FROM chat_conversations cc
       JOIN users u ON u.id = cc.user_id
       ORDER BY CASE WHEN cc.status = 'Needs Human' THEN 0 ELSE 1 END, datetime(cc.updated_at) DESC, cc.id DESC`
    )
    .all();

  res.json({ conversations });
});

router.get('/conversations/:id', requireAuth, requireRole('Admin'), (req, res) => {
  const convoId = Number(req.params.id);
  const convo = req.db
    .prepare(
      `SELECT cc.*, u.name AS customer_name, u.email AS customer_email, u.role AS customer_role
       FROM chat_conversations cc
       JOIN users u ON u.id = cc.user_id
       WHERE cc.id = ?`
    )
    .get(convoId);

  if (!convo) {
    return res.status(404).json({ error: 'Conversation not found' });
  }

  const messages = req.db
    .prepare('SELECT * FROM chat_messages WHERE conversation_id = ? ORDER BY id ASC')
    .all(convoId)
    .map(parseMessageRow);

  res.json({ conversation: convo, messages });
});

router.post('/conversations/:id/reply', requireAuth, requireRole('Admin'), (req, res) => {
  const convoId = Number(req.params.id);
  const { content, status } = req.body || {};
  const convo = req.db.prepare('SELECT * FROM chat_conversations WHERE id = ?').get(convoId);
  if (!convo) {
    return res.status(404).json({ error: 'Conversation not found' });
  }
  if (!content || !String(content).trim()) {
    return res.status(400).json({ error: 'Reply message content is required' });
  }

  const msgId = req.db
    .prepare(
      `INSERT INTO chat_messages (conversation_id, sender_type, sender_name, content)
       VALUES (?, 'admin', ?, ?)`
    )
    .run(convoId, `${req.user.name} (Admin)`, String(content).trim()).lastInsertRowid;

  const nextStatus =
    status && ['Open', 'Needs Human', 'Resolved'].includes(status)
      ? status
      : convo.status === 'Needs Human'
      ? 'Open'
      : convo.status;

  req.db
    .prepare(`UPDATE chat_conversations SET status = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(nextStatus, convoId);

  logAudit(req.db, req.user, 'ADMIN_CHAT_REPLY', 'ChatConversation', convoId, `Replied to conversation #${convoId}`);
  const message = parseMessageRow(req.db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(msgId));
  res.status(201).json({ message, status: nextStatus });
});

router.patch('/conversations/:id/status', requireAuth, requireRole('Admin'), (req, res) => {
  const convoId = Number(req.params.id);
  const { status } = req.body || {};
  if (!['Open', 'Needs Human', 'Resolved'].includes(status)) {
    return res.status(400).json({ error: 'Invalid conversation status' });
  }
  req.db.prepare(`UPDATE chat_conversations SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(status, convoId);
  const updated = req.db.prepare('SELECT * FROM chat_conversations WHERE id = ?').get(convoId);
  res.json({ conversation: updated });
});

router.patch('/messages/:msgId', requireAuth, requireRole('Admin'), (req, res) => {
  const msgId = Number(req.params.msgId);
  const existing = req.db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(msgId);
  if (!existing) {
    return res.status(404).json({ error: 'Message not found' });
  }

  const { content, admin_comment } = req.body || {};
  const nextContent = content !== undefined ? String(content).trim() : existing.content;
  if (!nextContent) {
    return res.status(400).json({ error: 'Message content cannot be empty' });
  }
  const nextComment = admin_comment !== undefined ? String(admin_comment).trim() : existing.admin_comment;
  const contentChanged = nextContent !== existing.content ? 1 : existing.edited_by_admin;

  let nextStructured = existing.structured_json;
  if (existing.structured_json && nextContent !== existing.content) {
    try {
      const parsed = JSON.parse(existing.structured_json);
      parsed.summary = nextContent;
      nextStructured = JSON.stringify(parsed);
    } catch {
      nextStructured = existing.structured_json;
    }
  }

  req.db
    .prepare(
      `UPDATE chat_messages
       SET content = ?, structured_json = ?, admin_comment = ?, edited_by_admin = ?, updated_at = datetime('now')
       WHERE id = ?`
    )
    .run(nextContent, nextStructured, nextComment, contentChanged, msgId);

  logAudit(req.db, req.user, 'MODERATE_CHAT_MESSAGE', 'ChatMessage', msgId, `Updated message #${msgId}`);
  const updated = parseMessageRow(req.db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(msgId));
  res.json({ message: updated });
});

router.delete('/messages/:msgId', requireAuth, requireRole('Admin'), (req, res) => {
  const msgId = Number(req.params.msgId);
  const existing = req.db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(msgId);
  if (!existing) {
    return res.status(404).json({ error: 'Message not found' });
  }

  req.db.prepare('DELETE FROM chat_messages WHERE id = ?').run(msgId);
  logAudit(req.db, req.user, 'DELETE_CHAT_MESSAGE', 'ChatMessage', msgId, `Deleted message #${msgId}`);
  res.json({ deleted: true, id: msgId });
});

router.delete('/conversations/:id', requireAuth, requireRole('Admin'), (req, res) => {
  const convoId = Number(req.params.id);
  const existing = req.db.prepare('SELECT * FROM chat_conversations WHERE id = ?').get(convoId);
  if (!existing) {
    return res.status(404).json({ error: 'Conversation not found' });
  }

  req.db.prepare('DELETE FROM chat_conversations WHERE id = ?').run(convoId);
  logAudit(req.db, req.user, 'DELETE_CHAT_CONVERSATION', 'ChatConversation', convoId, `Deleted conversation #${convoId}`);
  res.json({ deleted: true, id: convoId });
});

export default router;
