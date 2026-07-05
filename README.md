# TechSell NG — AI-Native Tech Sales Business

A production-ready, fully functional website and chatbot for selling laptops, desktops, and office setups in Lagos. Built with Node.js, Claude API, and SQLite.

## ⚡ What's included

- **Landing page** with hero section, embedded Zara chatbot, and service overview
- **Claude-powered sales agent** (Zara) that qualifies leads, recommends products, and captures customer details
- **SQLite database** that automatically tracks every conversation and sale
- **Admin dashboard** to view conversations, track revenue, and mark payments
- **Zero external dependencies** — no Stripe, no CRM, no third-party services (just Claude API)

## 🚀 Quick Start (5 minutes)

### 1. Get your Claude API key

Go to `console.anthropic.com` → sign up → **API Keys** → **Create Key** → copy it.

New Claude accounts get free credits. You can also add $5 for thousands of conversations.

### 2. Clone the code locally

```bash
git clone <repo> techsell-ng
cd techsell-ng
npm install
```

### 3. Create `.env`

```bash
cp .env.example .env
```

Edit `.env` and paste your Claude API key:

```
ANTHROPIC_API_KEY=sk-ant-xxxxx
PORT=3000
```

### 4. Run locally

```bash
npm start
```

Visit `http://localhost:3000` — you'll see the full landing page with Zara chatbot live.

Test a conversation:
```
You: "Hi, I need a laptop for office work. My budget is ₦300k"
Zara: [recommends a mid-range laptop, asks follow-up questions]
```

All conversations are saved to `techsell.db` automatically.

### 5. Check the admin dashboard

Go to `http://localhost:3000/admin` to see:
- All customer conversations
- Sales and total revenue
- Customer details for follow-up
- Mark sales as paid

---

## 📦 Deploying to Render (production)

### Step 1: Push to GitHub

```bash
git init
git add .
git commit -m "TechSell NG - initial deploy"
git remote add origin https://github.com/YOUR_USERNAME/techsell-ng.git
git branch -M main
git push -u origin main
```

Make sure your `.gitignore` has:
```
.env
node_modules/
techsell.db
```

### Step 2: Deploy on Render

Go to `render.com` → sign up with GitHub → **New +** → **Web Service** → select your `techsell-ng` repo.

Fill in:
```
Name:             techsell-ng
Branch:           main
Runtime:          Node
Build Command:    npm install
Start Command:    node server.js
Instance Type:    Free
```

Click **Create Web Service**.

### Step 3: Add environment variables

In Render dashboard → your service → **Environment** → **Add Variable**:

```
ANTHROPIC_API_KEY = your_claude_api_key
```

Click **Save Changes** — Render redeploys automatically.

### Step 4: Get your live URL

Once deployed, Render shows your live URL:
```
https://techsell-ng.onrender.com
```

Your website is now live. Share this link with customers.

---

## 💰 Revenue tracking for the hackathon

Every sale is automatically logged:

1. **Customer starts a chat** → conversation is created in database
2. **Customer provides details** → name, email, phone, product interest, budget saved
3. **You quote a price** → sale is created with total amount
4. **Customer pays** → you mark it as paid in the admin dashboard

**To prove revenue to judges:**

Go to `/admin` and take screenshots of:
- Total revenue in the metrics
- Sales list with customer names, products, and amounts
- Conversations showing customer interactions

Export the data:
```bash
sqlite3 techsell.db "SELECT * FROM sales;" > sales_export.csv
```

---

## 🎯 How to use for the hackathon

### Week 1: Get first customers
- Share the website link with 20 people in your network
- Each link click is proof of traction
- Even if they don't buy, conversations in the database show real engagement

### Week 2-4: Start getting sales
- Close your first 5 customers (email them for payment details)
- Mark payments in the admin dashboard
- Screenshot the revenue metrics — that's your proof of concept

### Week 5-12: Scale
- Use the conversation data to improve Zara's responses
- Add more products to the product knowledge in `server.js`
- Build a simple Paystack integration for automated payments (optional)
- Track: # of conversations, # of sales, total revenue

---

## 📋 Customization

### Add products to Zara's knowledge

Edit `server.js`, find the `SYSTEM_PROMPT` and update the **PRODUCT KNOWLEDGE** section:

```javascript
Budget laptops ₦150k–₦280k: Dell Inspiron 15, HP 250 G9, Lenovo IdeaPad — students, basic office
Mid-range laptops ₦300k–₦550k: Dell Latitude 5430, HP EliteBook 840, Lenovo ThinkPad E14 — professionals
```

Add your actual products and prices here. Zara will recommend from this list.

### Change your business details

Edit `public/index.html`:
- Replace `TechSellNG` with your business name
- Change `hello@techsellng.com` and `0800-TECHSELL` with your contact info
- Update the service descriptions and stats

### Change the design

All colors and fonts are in the `<style>` section of `index.html` and `admin.html`. Modify the CSS variables:

```css
:root {
  --accent: #e84c1e;      /* Change this to your brand color */
  --ink: #0d0d0d;         /* Text color */
  --paper: #f5f2ec;       /* Background color */
}
```

---

## 🛠️ Architecture

```
techsell-ng/
├── server.js              # Express server + Claude API integration
├── package.json           # Dependencies
├── .env                   # Your API key (not in git)
├── techsell.db           # SQLite database (auto-created)
└── public/
    ├── index.html        # Landing page + embedded chatbot
    └── admin.html        # Admin dashboard
```

### How it works:

1. **Landing page** (`public/index.html`) loads in browser
2. **Customer clicks "Chat with Zara"** → creates a new conversation session
3. **Customer sends message** → POST to `/api/chat`
4. **Backend** calls Claude API with conversation history
5. **Claude responds** → stored in database + sent back to frontend
6. **Admin** visits `/admin` to see all conversations and revenue

---

## 🔧 Troubleshooting

### "Module not found: better-sqlite3"
```bash
npm rebuild better-sqlite3
```

### "ANTHROPIC_API_KEY is undefined"
Make sure you created `.env` and restarted `npm start`.

### Chat not working locally
Check that port 3000 is free:
```bash
lsof -i :3000    # kill the process if needed
```

### Database locked error
SQLite sometimes locks. Delete `techsell.db` and restart — it will recreate on first message.

---

## 📊 Production checklist before launch

- [ ] Updated `.env` with your actual Claude API key
- [ ] Changed business name and contact info in `index.html`
- [ ] Updated product knowledge in `server.js` with your real products/prices
- [ ] Tested chatbot with a real conversation locally
- [ ] Pushed to GitHub (with `.env` in `.gitignore`)
- [ ] Deployed to Render
- [ ] Test website at live URL — chatbot works
- [ ] Visited `/admin` dashboard — it loads
- [ ] Ready to share with first customers

---

## 📞 Support

For issues:
- Claude API questions: `console.anthropic.com` → Help
- Render deployments: `render.com` → Docs
- This code: check `server.js` comments or modify as needed

---

## 📄 License

Built for the 90-day hackathon. Customize and deploy as your own business.

Good luck! 🚀
