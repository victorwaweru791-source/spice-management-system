import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/index.js';
import { toGrams, fromGrams, allocateFEFO } from '../src/utils/units.js';

let server;
let baseUrl;
let dbRef;

async function req(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

test.before(async () => {
  const { app, db } = createApp({ dbPath: ':memory:' });
  dbRef = db;
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  dbRef.close();
});

test('Unit conversions accurately convert between grams, kg, bulk sacks, and retail jars', () => {
  assert.equal(toGrams(2, 'sack_25kg'), 50000);
  assert.equal(toGrams(1, 'sack_50kg'), 50000);
  assert.equal(toGrams(10, 'jar_100g'), 1000);
  assert.equal(toGrams(4, 'pouch_500g'), 2000);
  assert.equal(fromGrams(50000, 'sack_25kg'), 2);
});

test('RBAC authentication enforces role permissions across endpoints', async () => {
  const adminLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@spicecraft.co.ke', password: 'Admin@2026' },
  });
  assert.equal(adminLogin.status, 200);
  assert.equal(adminLogin.data.user.role, 'Admin');

  const salesLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'sales@spicecraft.co.ke', password: 'Sales@2026' },
  });
  assert.equal(salesLogin.status, 200);
  const salesToken = salesLogin.data.token;

  // Non-admin roles cannot access stock batches, procurement, QA, reports, or users/audit
  for (const [email, password] of [
    ['sales@spicecraft.co.ke', 'Sales@2026'],
    ['warehouse@spicecraft.co.ke', 'Warehouse@2026'],
    ['qa@spicecraft.co.ke', 'Quality@2026'],
  ]) {
    const loginRes = await req('/api/auth/login', { method: 'POST', body: { email, password } });
    assert.equal(loginRes.status, 200);
    const t = loginRes.data.token;
    assert.equal((await req('/api/inventory/batches', { token: t })).status, 403);
    assert.equal((await req('/api/procurement/suppliers', { token: t })).status, 403);
    assert.equal((await req('/api/procurement/purchase-orders', { token: t })).status, 403);
    assert.equal((await req('/api/qa/inspections', { token: t })).status, 403);
    assert.equal((await req('/api/analytics/reports', { token: t })).status, 403);
    assert.equal((await req('/api/analytics/audit-logs', { token: t })).status, 403);
    assert.equal((await req('/api/auth/users', { token: t })).status, 403);
  }
});

test('FEFO allocator picks earliest-expiring QA-passed batch and skips Quarantine', () => {
  // Spice 1 (Paprika) has BCH-PAP-2501 expiring earlier than BCH-PAP-2611
  const result = allocateFEFO(dbRef, 1, 20000); // 20kg -> should exhaust 18.5kg old + 1.5kg new
  assert.equal(result.fulfilled, true);
  assert.equal(result.allocations.length, 2);
  assert.equal(result.allocations[0].batch_number, 'BCH-PAP-2501');
  assert.equal(result.allocations[0].grams, 18500);
  assert.equal(result.allocations[1].batch_number, 'BCH-PAP-2611');
  assert.equal(result.allocations[1].grams, 1500);

  // Spice 8 (Sesame) has a 15kg Quarantine batch and 29.5kg Passed batch; Quarantine must be skipped
  const sesFefo = allocateFEFO(dbRef, 8, 5000);
  assert.equal(sesFefo.allocations[0].batch_number, 'BCH-SES-2610');
});

test('Procurement PO receiving creates traceable batches with landed cost calculation (Admin)', async () => {
  const adminLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@spicecraft.co.ke', password: 'Admin@2026' },
  });
  const token = adminLogin.data.token;

  const poRes = await req('/api/procurement/purchase-orders', {
    method: 'POST',
    token,
    body: {
      supplier_id: 1,
      shipping_cost: 100,
      customs_duty: 50,
      items: [{ spice_id: 4, ordered_qty: 2, unit: 'sack_25kg', unit_price: 250 }],
    },
  });
  assert.equal(poRes.status, 201);
  const poId = poRes.data.purchaseOrder.id;
  assert.equal(poRes.data.purchaseOrder.total_landed_cost, 650);

  const recvRes = await req(`/api/procurement/purchase-orders/${poId}/receive`, {
    method: 'POST',
    token,
    body: { qa_status: 'Passed', warehouse_bin: 'C-09' },
  });
  assert.equal(recvRes.status, 200);
  assert.equal(recvRes.data.createdBatches.length, 1);
  // $650 for 50kg = $13.00/kg landed cost
  assert.equal(recvRes.data.createdBatches[0].landed_cost_per_kg, 13);
});

test('Production run deducts raw materials via FEFO, tracks yield shrinkage, and links traceability', async () => {
  const adminLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@spicecraft.co.ke', password: 'Admin@2026' },
  });
  const token = adminLogin.data.token;

  // Run 10kg of Recipe 1 (Royal Garam Masala), actual output 9.5kg (500g shrinkage)
  const runRes = await req('/api/production/runs', {
    method: 'POST',
    token,
    body: {
      recipe_id: 1,
      target_input_kg: 10,
      actual_output_kg: 9.5,
      complete_immediately: true,
    },
  });
  assert.equal(runRes.status, 201);
  assert.equal(runRes.data.run.yield_pct, 95);
  assert.equal(runRes.data.run.weight_loss_grams, 500);
  assert.ok(runRes.data.outputBatch.batch_number);

  // Check traceability on the output blend batch
  const traceRes = await req(`/api/inventory/batches/${runRes.data.outputBatch.id}/traceability`, { token });
  assert.equal(traceRes.status, 200);
  assert.equal(traceRes.data.producedByRun.run_number, runRes.data.run.run_number);
  assert.ok(traceRes.data.sourceBatches.length >= 5);
});

test('Sales order supports custom pack_id pricing, tier discount, FEFO allocation, and analytics', async () => {
  const salesLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'sales@spicecraft.co.ke', password: 'Sales@2026' },
  });
  const token = salesLogin.data.token;

  const spRes = await req('/api/inventory/spices', { token });
  const paprika = spRes.data.spices.find((s) => s.name === 'Paprika');
  const pack30g = paprika.packs.find((p) => p.grams === 30);
  assert.equal(pack30g.price_kes, 50);

  const orderRes = await req('/api/sales/orders', {
    method: 'POST',
    token,
    body: {
      customer_id: 1, // Wholesale Tier A (12% discount)
      channel: 'Wholesale',
      items: [{ spice_id: paprika.id, pack_id: pack30g.id, quantity: 4 }],
    },
  });
  assert.equal(orderRes.status, 201);
  assert.equal(orderRes.data.order.subtotal, 200);
  assert.equal(orderRes.data.order.discount_amount, 24);
  assert.equal(orderRes.data.order.total_amount, 176);

  const adminLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@spicecraft.co.ke', password: 'Admin@2026' },
  });
  const adminToken = adminLogin.data.token;
  const dashRes = await req('/api/analytics/dashboard', { token: adminToken });
  assert.equal(dashRes.status, 200);
  assert.ok(dashRes.data.kpis.total_revenue > 0);
  assert.ok(dashRes.data.kpis.available_kg > 0);
});

test('Client registration creates isolated login scoped to own orders only', async () => {
  const regRes = await req('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Grace Njeri',
      company_name: 'Njeri Spice Kitchen',
      email: 'grace@njerispice.co.ke',
      password: 'GracePassword1',
      phone: '+254 711 222 333',
      address: 'Karen, Nairobi',
    },
  });
  assert.equal(regRes.status, 201);
  assert.equal(regRes.data.user.role, 'Client');
  assert.ok(regRes.data.user.customer_id);
  const clientTok = regRes.data.token;

  // Client initially sees 0 orders (cannot see other clients' seeded orders)
  const beforeOrders = await req('/api/sales/orders', { token: clientTok });
  assert.equal(beforeOrders.status, 200);
  assert.equal(beforeOrders.data.orders.length, 0);

  // Client places their own order
  const placeRes = await req('/api/sales/orders', {
    method: 'POST',
    token: clientTok,
    body: { items: [{ spice_id: 1, quantity: 2, unit: 'kg' }] },
  });
  assert.equal(placeRes.status, 201);

  const afterOrders = await req('/api/sales/orders', { token: clientTok });
  assert.equal(afterOrders.data.orders.length, 1);

  // Client is blocked from Admin & Warehouse endpoints
  assert.equal((await req('/api/inventory/batches', { token: clientTok })).status, 403);
  assert.equal((await req('/api/procurement/suppliers', { token: clientTok })).status, 403);
  assert.equal((await req('/api/qa/inspections', { token: clientTok })).status, 403);
  assert.equal((await req('/api/analytics/reports', { token: clientTok })).status, 403);
  assert.equal((await req('/api/auth/users', { token: clientTok })).status, 403);
});

test('Forgot password generates reset code and allows changing password', async () => {
  const forgotRes = await req('/api/auth/forgot-password', {
    method: 'POST',
    body: { email: 'grace@njerispice.co.ke' },
  });
  assert.equal(forgotRes.status, 200);
  assert.ok(forgotRes.data.reset_code);

  const resetRes = await req('/api/auth/reset-password', {
    method: 'POST',
    body: {
      email: 'grace@njerispice.co.ke',
      code: forgotRes.data.reset_code,
      new_password: 'NewGracePassword2',
    },
  });
  assert.equal(resetRes.status, 200);

  // Old password rejected, new password works
  const oldLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'grace@njerispice.co.ke', password: 'GracePassword1' },
  });
  assert.equal(oldLogin.status, 401);

  const newLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'grace@njerispice.co.ke', password: 'NewGracePassword2' },
  });
  assert.equal(newLogin.status, 200);
});

test('Spice assistant records conversations and Admin can comment, edit, and delete messages', async () => {
  const clientLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'peter@riftfoods.co.ke', password: 'Client@2026' },
  });
  const clientTok = clientLogin.data.token;

  const askRes = await req('/api/assistant/ask', {
    method: 'POST',
    token: clientTok,
    body: {
      spice_id: 3,
      spice_name: 'Turmeric',
      question: 'Steps to make chicken curry with turmeric',
    },
  });
  assert.equal(askRes.status, 200);
  assert.ok(askRes.data.conversation_id);
  assert.ok(Array.isArray(askRes.data.steps) && askRes.data.steps.length > 0);
  assert.ok(Array.isArray(askRes.data.ingredients) && askRes.data.ingredients.length > 0);

  // Client can continue and see their recorded conversation
  const myConvo = await req('/api/assistant/my-conversation', { token: clientTok });
  assert.equal(myConvo.status, 200);
  assert.ok(myConvo.data.messages.some((m) => m.content.includes('chicken curry')));

  // Non-admin blocked from moderation routes
  assert.equal((await req('/api/assistant/conversations', { token: clientTok })).status, 403);

  // Admin can view, reply, edit/comment, and delete irrelevant messages
  const adminLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@spicecraft.co.ke', password: 'Admin@2026' },
  });
  const adminTok = adminLogin.data.token;

  const allConvos = await req('/api/assistant/conversations', { token: adminTok });
  assert.equal(allConvos.status, 200);
  assert.ok(allConvos.data.conversations.some((c) => c.id === askRes.data.conversation_id));

  const replyRes = await req(`/api/assistant/conversations/${askRes.data.conversation_id}/reply`, {
    method: 'POST',
    token: adminTok,
    body: { content: 'Try mixing Turmeric with our Mchuzi Mix!' },
  });
  assert.equal(replyRes.status, 201);

  const editRes = await req(`/api/assistant/messages/${askRes.data.botMessage.id}`, {
    method: 'PATCH',
    token: adminTok,
    body: { content: 'Updated recipe guidance by Admin.', admin_comment: 'Verified by Sun Organics Chef' },
  });
  assert.equal(editRes.status, 200);
  assert.equal(editRes.data.message.edited_by_admin, 1);
  assert.equal(editRes.data.message.admin_comment, 'Verified by Sun Organics Chef');

  const delRes = await req(`/api/assistant/messages/${askRes.data.customerMessage.id}`, {
    method: 'DELETE',
    token: adminTok,
  });
  assert.equal(delRes.status, 200);
});

test('Chatbot handles all 7 capabilities, human handoff, and Admin status updates', async () => {
  const clientLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'peter@riftfoods.co.ke', password: 'Client@2026' },
  });
  const clientTok = clientLogin.data.token;

  const newConv = await req('/api/assistant/new-conversation', {
    method: 'POST',
    token: clientTok,
    body: {},
  });
  assert.equal(newConv.status, 201);
  const convId = newConv.data.conversation.id;

  const cases = [
    { question: 'Hi! What can you do?', expectedIntent: 'Greeting & Introduction' },
    { question: 'Recommend spices for pilau', expectedIntent: 'Product Discovery & Recommendations' },
    { question: 'Benefits of Turmeric in the body', spice_name: 'Turmeric', expectedIntent: 'Spice Knowledge & Education' },
    { question: 'Prices & FAQs for Paprika', spice_name: 'Paprika', expectedIntent: 'Product Info & FAQs' },
    { question: 'Orders, delivery & M-Pesa', expectedIntent: 'Orders, Delivery & Payments' },
  ];

  for (const c of cases) {
    const res = await req('/api/assistant/ask', {
      method: 'POST',
      token: clientTok,
      body: {
        conversation_id: convId,
        spice_name: c.spice_name,
        question: c.question,
      },
    });
    assert.equal(res.status, 200, `Failed on question: ${c.question}`);
    assert.equal(res.data.intent, c.expectedIntent, `Unexpected intent for "${c.question}": ${res.data.intent}`);
  }

  const handoffRes = await req('/api/assistant/handoff', {
    method: 'POST',
    token: clientTok,
    body: { conversation_id: convId, reason: 'Need custom bulk pricing' },
  });
  assert.equal(handoffRes.status, 200);
  assert.equal(handoffRes.data.status, 'Needs Human');
  assert.equal(handoffRes.data.intent, 'Human Support & Hand-off');

  const adminLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@spicecraft.co.ke', password: 'Admin@2026' },
  });
  const adminTok = adminLogin.data.token;

  const resolveRes = await req(`/api/assistant/conversations/${convId}/status`, {
    method: 'PATCH',
    token: adminTok,
    body: { status: 'Resolved' },
  });
  assert.equal(resolveRes.status, 200);
  assert.equal(resolveRes.data.conversation.status, 'Resolved');
});

test('Conversational multi-turn flow, catalog stock grounding, comparisons, and escalation', async () => {
  const clientLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'peter@riftfoods.co.ke', password: 'Client@2026' },
  });
  const clientTok = clientLogin.data.token;

  const newConv = await req('/api/assistant/new-conversation', {
    method: 'POST',
    token: clientTok,
    body: {},
  });
  const convId = newConv.data.conversation.id;

  // 1. "What spices do you sell?" returns verified catalog product cards with stock & prices
  const sellRes = await req('/api/assistant/ask', {
    method: 'POST',
    token: clientTok,
    body: { conversation_id: convId, question: 'What spices do you sell?' },
  });
  assert.equal(sellRes.status, 200);
  assert.ok(Array.isArray(sellRes.data.products) && sellRes.data.products.length > 0);
  assert.equal(typeof sellRes.data.products[0].inStock, 'boolean');

  // 2. Multi-turn chicken discovery: question -> clarifying follow-up -> "Grilled chicken"
  const chk1 = await req('/api/assistant/ask', {
    method: 'POST',
    token: clientTok,
    body: { conversation_id: convId, question: 'I want to cook chicken. Which spices do you recommend?' },
  });
  assert.equal(chk1.status, 200);
  assert.equal(chk1.data.conversationContext, 'awaiting_chicken_style');

  const chk2 = await req('/api/assistant/ask', {
    method: 'POST',
    token: clientTok,
    body: { conversation_id: convId, question: 'Grilled chicken' },
  });
  assert.equal(chk2.status, 200);
  assert.ok(chk2.data.title.toLowerCase().includes('grilled chicken'));
  assert.ok(chk2.data.products.some((p) => p.name === 'Paprika' || p.name === 'Rosemary'));

  // 3. Spice comparison ("paprika and cayenne pepper")
  const compRes = await req('/api/assistant/ask', {
    method: 'POST',
    token: clientTok,
    body: { conversation_id: convId, question: 'What is the difference between paprika and cayenne pepper?' },
  });
  assert.equal(compRes.status, 200);
  assert.equal(compRes.data.intent, 'Spice Knowledge & Education');
  assert.ok(compRes.data.summary.includes('Paprika') && compRes.data.summary.includes('Cayenne'));

  // 4. Organic FAQ, Nairobi delivery, and damage/refund escalation
  const orgRes = await req('/api/assistant/ask', {
    method: 'POST',
    token: clientTok,
    body: { conversation_id: convId, question: 'Are your spices organic?' },
  });
  assert.equal(orgRes.status, 200);
  assert.equal(orgRes.data.intent, 'Product Info & FAQs');

  const delivRes = await req('/api/assistant/ask', {
    method: 'POST',
    token: clientTok,
    body: { conversation_id: convId, question: 'Do you deliver to Nairobi?' },
  });
  assert.equal(delivRes.status, 200);
  assert.equal(delivRes.data.intent, 'Orders, Delivery & Payments');

  const escRes = await req('/api/assistant/ask', {
    method: 'POST',
    token: clientTok,
    body: { conversation_id: convId, question: 'My order arrived damaged, refund please' },
  });
  assert.equal(escRes.status, 200);
  assert.equal(escRes.data.intent, 'Human Support & Hand-off');
});

test('Bilingual Kiswahili AI replies, chicken multi-turn in Swahili, Manjano knowledge, and friendly chitchat', async () => {
  const clientLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'peter@riftfoods.co.ke', password: 'Client@2026' },
  });
  const clientTok = clientLogin.data.token;

  const newConv = await req('/api/assistant/new-conversation', {
    method: 'POST',
    token: clientTok,
    body: { language: 'sw' },
  });
  const convId = newConv.data.conversation.id;

  const greetSw = await req('/api/assistant/ask', {
    method: 'POST',
    token: clientTok,
    body: { conversation_id: convId, question: 'Habari yako?' },
  });
  assert.equal(greetSw.status, 200);
  assert.equal(greetSw.data.language, 'sw');

  const kuku1 = await req('/api/assistant/ask', {
    method: 'POST',
    token: clientTok,
    body: { conversation_id: convId, question: 'Nataka kupika kuku, nipendekezee viungo' },
  });
  assert.equal(kuku1.status, 200);
  assert.equal(kuku1.data.language, 'sw');
  assert.equal(kuku1.data.conversationContext, 'awaiting_chicken_style');

  const kuku2 = await req('/api/assistant/ask', {
    method: 'POST',
    token: clientTok,
    body: { conversation_id: convId, question: 'Kuku wa kuchoma' },
  });
  assert.equal(kuku2.status, 200);
  assert.equal(kuku2.data.language, 'sw');
  assert.ok(kuku2.data.products.some((p) => p.name === 'Paprika'));

  const manjanoRes = await req('/api/assistant/ask', {
    method: 'POST',
    token: clientTok,
    body: { conversation_id: convId, question: 'Manjano ina faida gani mwilini?' },
  });
  assert.equal(manjanoRes.status, 200);
  assert.equal(manjanoRes.data.language, 'sw');
  assert.equal(manjanoRes.data.intent, 'Spice Knowledge & Education');

  const thanksRes = await req('/api/assistant/ask', {
    method: 'POST',
    token: clientTok,
    body: { conversation_id: convId, question: 'Asante sana!' },
  });
  assert.equal(thanksRes.status, 200);
  assert.equal(thanksRes.data.language, 'sw');
});
