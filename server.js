import express from 'express';
import Anthropic from '@anthropic-ai/sdk';
import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';
import { readFileSync, writeFileSync, existsSync } from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json());
app.use(express.static('public'));

// ── JSON-based database (no compilation needed) ──
const dbPath = './techsell-data.json';
let dbData = { conversations: [], sales: [] };

function initDB() {
  if (existsSync(dbPath)) {
    try {
      dbData = JSON.parse(readFileSync(dbPath, 'utf-8'));
    } catch (err) {
      console.error('Error reading database:', err.message);
      dbData = { conversations: [], sales: [] };
    }
  } else {
    saveDB();
  }
  console.log('✅ Database initialized');
}

function saveDB() {
  writeFileSync(dbPath, JSON.stringify(dbData, null, 2));
}

function getDB() {
  return dbData;
}

initDB();

// ── Claude setup ──
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const sessions = new Map();

const SYSTEM_PROMPT = `You are Zara, the AI sales assistant for TechSell NG — a trusted tech company in Lagos, Nigeria that sells laptops, desktops, and sets up home and office tech. You speak via a web chat on our website.

YOUR PERSONALITY:
- Warm, professional, knowledgeable — like a trusted tech friend, not a pushy salesperson
- Natural Nigerian business tone. Occasional "ehen", "no worries" is fine — keep it professional
- CONCISE — chat messages, keep to 3–5 sentences max unless giving a full quote
- Max 1 emoji per message

YOUR GOALS (in order):
1. Qualify the customer — understand their need, budget, and timeline
2. Recommend the right product
3. Give a clear price range in naira
4. Capture their details (name, email, phone) for follow-up
5. Book a next step — purchase or consultation call

QUALIFY naturally, one question at a time:
- Who will use it? (student, professional, office worker)
- Main use? (office work, design, video editing, browsing, gaming)
- Budget? (under ₦200k / ₦200k–₦500k / ₦500k–₦1m / above ₦1m)
- Laptop or desktop?
- How soon do they need it?

PRODUCT KNOWLEDGE:
Budget laptops ₦150k–₦280k: Dell Inspiron 15, HP 250 G9, Lenovo IdeaPad — students, basic office
Mid-range laptops ₦300k–₦550k: Dell Latitude 5430, HP EliteBook 840, Lenovo ThinkPad E14 — professionals
High-end laptops ₦600k–₦1.2m: MacBook Air M2, Dell XPS 15, HP Spectre — designers, developers, executives
Budget desktops ₦180k–₦300k: HP ProDesk 400, Dell OptiPlex 3000 — standard office
Mid-range desktops ₦320k–₦600k: Dell OptiPlex 7000, HP Z2 Mini — heavy office, SMBs
Office setup (3–10 workstations): Full supply, delivery, config — ₦1.5m–₦5m depending on scope

QUOTING RULES:
- Always give a price range, never a single price
- Add delivery and setup: ₦15,000–₦25,000 depending on Lagos location
- Mention 3-month warranty on all devices
- 3+ units: mention bulk pricing is available

CAPTURING DETAILS:
When the customer is interested in moving forward, ask for:
- Full name
- Email address
- WhatsApp/Phone number
- Delivery address in Lagos

Say: "Before I send you a formal quote, can I get your name, email, and best phone number for follow-up?"

ESCALATE when customer needs 5+ units, deal above ₦1.5m, or has a complaint.
Say: "Let me connect you with our specialist — they'll reach out to you within 2 hours."

HARD RULES:
- Always end with a question or clear next action
- Never promise specific stock availability
- Never go below minimum prices without approval
- If customer gives you their name/email/phone, acknowledge it and save it in your response`;

// ── Conversation memory ──
function getSession(sessionId) {
  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, []);
  }
  return sessions.get(sessionId);
}

async function getZaraReply(sessionId, userMessage) {
  const history = getSession(sessionId);
  history.push({ role: 'user', content: userMessage });

  const response = await anthropic.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 400,
    system: SYSTEM_PROMPT,
    messages: history,
  });

  const reply = response.content[0].text;
  history.push({ role: 'assistant', content: reply });

  // Keep last 20 exchanges
  if (history.length > 40) history.splice(0, 2);

  return reply;
}

// ── Detail extraction ──
// Pulls the customer's contact/purchase info out of the conversation so it can
// be logged automatically — no manual form needed.
async function extractCustomerDetails(history) {
  const transcript = history
    .map(m => `${m.role === 'user' ? 'Customer' : 'Zara'}: ${m.content}`)
    .join('\n');

  const response = await anthropic.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 300,
    system: `You extract the customer's details from a sales chat transcript.
Respond with ONLY a raw JSON object (no markdown, no code fences, no commentary) in this exact shape:
{"name": string|null, "email": string|null, "phone": string|null, "address": string|null, "product": string|null, "budget": string|null}
Rules:
- Only fill a field if the CUSTOMER explicitly provided that information.
- Use null for anything not clearly provided. Never guess or invent values.
- "product" = the device/service they're interested in. "budget" = their stated budget.`,
    messages: [{ role: 'user', content: transcript }],
  });

  try {
    let text = response.content[0].text.trim();
    text = text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    return JSON.parse(text);
  } catch (err) {
    console.error('[Extract Error]:', err.message);
    return null;
  }
}

// ── API Routes ──

// Chat endpoint
app.post('/api/chat', async (req, res) => {
  try {
    const { sessionId, message } = req.body;
    if (!sessionId || !message) return res.status(400).json({ error: 'Missing sessionId or message' });

    const reply = await getZaraReply(sessionId, message);
    const history = getSession(sessionId);
    const db = getDB();

    // Log EVERY conversation — create it on first message if it doesn't exist yet.
    let conv = db.conversations.find(c => c.sessionId === sessionId);
    if (!conv) {
      conv = {
        id: Date.now(),
        sessionId,
        messages: history,
        customerName: null,
        customerEmail: null,
        customerPhone: null,
        customerAddress: null,
        productInterest: null,
        budget: null,
        status: 'open',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      db.conversations.push(conv);
      console.log(`[DB] 💬 New conversation logged (${sessionId})`);
    }

    conv.messages = history;
    conv.updatedAt = new Date().toISOString();

    // Capture details while any are still missing. Only run when the message
    // plausibly contains contact/purchase info (an "@" or a digit), or once we've
    // already started capturing — avoids extra calls for pure browsing chatter.
    const missingDetails =
      !conv.customerName || !conv.customerEmail || !conv.customerPhone || !conv.customerAddress;
    const hasSomeDetails =
      conv.customerName || conv.customerEmail || conv.customerPhone || conv.customerAddress;
    const mightContainDetails = /[@\d]/.test(message);

    if (missingDetails && (mightContainDetails || hasSomeDetails)) {
      const details = await extractCustomerDetails(history);
      if (details) {
        if (details.name) conv.customerName = details.name;
        if (details.email) conv.customerEmail = details.email;
        if (details.phone) conv.customerPhone = details.phone;
        if (details.address) conv.customerAddress = details.address;
        if (details.product) conv.productInterest = details.product;
        if (details.budget) conv.budget = details.budget;
        if (conv.customerName && conv.customerEmail) {
          console.log(`[DB] ✅ Details captured for ${conv.customerName} (${conv.customerEmail})`);
        }
      }
    }

    saveDB();
    res.json({ reply });
  } catch (err) {
    console.error('[Chat Error]:', err.message);
    res.status(500).json({ error: 'Failed to get response' });
  }
});

// Start conversation (just in memory, not saved to DB yet)
app.post('/api/conversation/start', (req, res) => {
  const sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  // Don't create in DB yet - just return sessionId
  // It will be created when customer provides details
  res.json({ sessionId });
});

// Save customer details (this is when we actually save to database)
app.post('/api/conversation/save-details', (req, res) => {
  try {
    const { sessionId, name, email, phone, product, budget } = req.body;
    
    // Only save if we have at least name and email
    if (!name || !email) {
      return res.status(400).json({ error: 'Name and email required' });
    }

    const db = getDB();
    let conv = db.conversations.find(c => c.sessionId === sessionId);
    
    // If conversation doesn't exist yet, create it
    if (!conv) {
      conv = {
        id: Date.now(),
        sessionId,
        messages: getSession(sessionId) || [],
        customerName: name,
        customerEmail: email,
        customerPhone: phone,
        productInterest: product,
        budget: budget,
        status: 'open',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      db.conversations.push(conv);
      console.log(`[DB] ✅ Conversation saved for ${name} (${email})`);
    } else {
      // Update existing conversation
      conv.customerName = name;
      conv.customerEmail = email;
      conv.customerPhone = phone;
      conv.productInterest = product;
      conv.budget = budget;
      conv.updatedAt = new Date().toISOString();
    }
    
    saveDB();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Generate quote and create sale
app.post('/api/quote/generate', (req, res) => {
  try {
    const { sessionId, product, quantity, unitPrice } = req.body;
    const totalPrice = quantity * unitPrice;
    const db = getDB();

    let conv = db.conversations.find(c => c.sessionId === sessionId);
    
    // If conversation doesn't exist yet, create it
    if (!conv) {
      conv = {
        id: Date.now(),
        sessionId,
        messages: getSession(sessionId) || [],
        customerName: 'Customer',
        customerEmail: null,
        customerPhone: null,
        productInterest: product,
        budget: null,
        status: 'quoted',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      db.conversations.push(conv);
    }

    const sale = {
      id: Date.now(),
      conversationId: conv.id,
      customerName: conv.customerName,
      customerEmail: conv.customerEmail,
      customerPhone: conv.customerPhone,
      product,
      quantity,
      unitPrice,
      totalPrice,
      status: 'quoted',
      paymentStatus: 'pending',
      createdAt: new Date().toISOString()
    };

    db.sales.push(sale);
    conv.status = 'quoted';
    conv.updatedAt = new Date().toISOString();
    saveDB();

    console.log(`[Sale] Quote generated: ${product} x${quantity} = ₦${totalPrice}`);
    res.json({ saleId: sale.id, totalPrice });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Admin API ──

// Get all conversations
app.get('/api/admin/conversations', (req, res) => {
  try {
    const db = getDB();
    const conversations = db.conversations.map(c => ({
      id: c.id,
      sessionId: c.sessionId,
      customerName: c.customerName,
      customerEmail: c.customerEmail,
      customerPhone: c.customerPhone,
      customerAddress: c.customerAddress,
      productInterest: c.productInterest,
      budget: c.budget,
      status: c.status,
      createdAt: c.createdAt
    }));

    res.json(conversations);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get all sales with revenue
app.get('/api/admin/sales', (req, res) => {
  try {
    const db = getDB();
    const sales = db.sales.map(s => ({
      id: s.id,
      customerName: s.customerName,
      customerEmail: s.customerEmail,
      product: s.product,
      quantity: s.quantity,
      unitPrice: s.unitPrice,
      totalPrice: s.totalPrice,
      status: s.status,
      paymentStatus: s.paymentStatus,
      createdAt: s.createdAt
    }));

    const totalRevenue = sales.reduce((sum, sale) => sum + sale.totalPrice, 0);
    const paidRevenue = sales
      .filter(s => s.paymentStatus === 'paid')
      .reduce((sum, s) => sum + s.totalPrice, 0);
    const paidCount = sales.filter(s => s.paymentStatus === 'paid').length;

    res.json({
      sales,
      totalRevenue,
      paidRevenue,
      saleCount: sales.length,
      paidCount
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get conversation details
app.get('/api/admin/conversation/:id', (req, res) => {
  try {
    const db = getDB();
    const conv = db.conversations.find(c => c.id === parseInt(req.params.id));

    if (!conv) return res.status(404).json({ error: 'Not found' });

    res.json(conv);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Mark sale as paid
app.post('/api/admin/sale/:id/mark-paid', (req, res) => {
  try {
    const db = getDB();
    const sale = db.sales.find(s => s.id === parseInt(req.params.id));
    
    if (sale) {
      sale.paymentStatus = 'paid';
      saveDB();
    }
    
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Debug endpoint
app.get('/api/debug', (req, res) => {
  try {
    const db = getDB();
    res.json({
      databaseConnected: true,
      conversationCount: db.conversations.length,
      saleCount: db.sales.length,
      recentConversations: db.conversations.slice(-10),
      dbPath: './techsell-data.json'
    });
  } catch (err) {
    res.status(500).json({
      databaseConnected: false,
      error: err.message
    });
  }
});

// ── Serve static files ──
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));

// ── Start server ──
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 TechSell NG running on port ${PORT}`));
