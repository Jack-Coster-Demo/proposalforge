# ProposalForge v3 — Vercel Deployment Guide

## What's in this folder

```
proposalforge-vercel/
├── vercel.json          ← Route rewrites (maps /api/* → serverless, /* → static)
├── package.json         ← Dependencies: docx, jszip, pdf-parse
├── api/
│   ├── health.js        ← GET  /health          — server + API key status
│   ├── generate.js      ← POST /api/generate    — AI draft generation
│   ├── export-docx.js   ← POST /api/export-docx — Word document download
│   └── parse-rfp.js     ← POST /api/parse-rfp   — Server-side file text extraction
└── public/
    └── index.html       ← Full React SPA (single file, no build step)
```

---

## Deploy to Vercel in 5 steps

### 1 — Push to GitHub

Create a new GitHub repository and push this folder:

```bash
cd proposalforge-vercel
git init
git add .
git commit -m "ProposalForge v3"
git remote add origin https://github.com/YOUR_USERNAME/proposalforge.git
git push -u origin main
```

### 2 — Import to Vercel

1. Go to [vercel.com](https://vercel.com) → **Add New Project**
2. Click **Import Git Repository** → select your repo
3. Leave all build settings at default — Vercel auto-detects the config
4. Click **Deploy** (it will fail the first time — that's expected, API key not set yet)

### 3 — Add your Anthropic API key

1. In your Vercel project → **Settings** → **Environment Variables**
2. Add a new variable:
   - **Name:** `ANTHROPIC_API_KEY`
   - **Value:** `sk-ant-api03-...` (your key from console.anthropic.com)
   - **Environments:** ✅ Production  ✅ Preview  ✅ Development
3. Click **Save**

### 4 — Redeploy

Go to **Deployments** → click the three-dot menu on the latest → **Redeploy**.

Or push any small change to trigger a new build:
```bash
echo "# ProposalForge" >> README.md
git add . && git commit -m "trigger redeploy" && git push
```

### 5 — Open your app

Your URL will be something like `https://proposalforge-abc123.vercel.app`

The topbar will show **● Connected** in green when the API key is working.

---

## How it works

```
Browser (public/index.html)
       │
       │  POST /api/generate      ← AI draft requests
       │  POST /api/export-docx   ← .docx downloads  
       │  GET  /health            ← status check
       ▼
Vercel Serverless Functions (api/*.js)
       │
       │  x-api-key: ANTHROPIC_API_KEY  (env var, never in browser)
       ▼
api.anthropic.com/v1/messages
```

**Why serverless instead of Express?**
Vercel's serverless functions are just plain JS files in the `api/` folder. No server to manage, no port numbers, no `npm start`. Each function scales automatically and goes to sleep between requests — you only pay for actual usage.

---

## Testing locally before deploying

Install the Vercel CLI to run the exact same serverless environment on your machine:

```bash
npm install -g vercel
cd proposalforge-vercel
vercel dev
```

Then set your API key in `.env.local`:
```
ANTHROPIC_API_KEY=sk-ant-...
```

Visit `http://localhost:3000` — identical to production.

---

## How the serverless functions work

Vercel auto-detects any `.js` file in the `api/` folder and deploys it as a serverless function. No configuration needed — just commit the files.

| File | Route | What it does |
|------|-------|-------------|
| `api/health.js` | `GET /health` | Checks that the server is reachable and `ANTHROPIC_API_KEY` is set |
| `api/generate.js` | `POST /api/generate` | Proxies draft requests to Anthropic — API key never leaves the server |
| `api/export-docx.js` | `POST /api/export-docx` | Builds a formatted Word document server-side using the `docx` npm package |
| `api/parse-rfp.js` | `POST /api/parse-rfp` | Extracts text from uploaded .pdf and .docx files server-side |

All functions use CommonJS (`module.exports`/`require`) to avoid ESM/CJS conflicts with Node dependencies like `docx` and `jszip`.

---

## Costs

- **Vercel Hobby (free):** 100GB bandwidth/month, serverless functions up to 10s, unlimited deployments
- **Anthropic API:** ~$0.003 per AI draft response (Claude Sonnet 4), ~$0.30 for 100 drafts

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| "● Offline" in topbar | The `/health` endpoint isn't responding — check Vercel Functions tab for errors |
| "⚠ No API Key" | `ANTHROPIC_API_KEY` env var not set, or set but not redeployed after |
| Generate shows error text | Open browser DevTools → Network tab → check the `/api/generate` response for the actual error message |
| DOCX export fails | Check Vercel Functions logs. Ensure `package.json` was committed — Vercel installs deps on deploy. Run `vercel logs` to see the error. |
| PDF upload extracts garbled text | The server tries `pdf-parse` first (handles most PDFs), then falls back to BT/ET text extraction, then ASCII scan. Scanned image PDFs (no text layer) will always produce garbage — export the PDF as text first. |
| Session restore not working | Sessions are stored in `localStorage` — won't persist across different browsers or incognito mode. Use JSON export/import for true persistence |

---

## Customising the AI prompts

Edit `api/generate.js` — find the `system` variable array:

```js
const system = [
  'You are an expert government proposal writer...',
  '',
  'WRITING RULES:',
  '- Flowing paragraphs only — NO bullets, NO numbered lists',
  '- Active voice, 160-220 words per response',
  // Add your own rules here
].join('\n');
```

The **Organisation Context** (company name, contract, past performance) is entered directly in the app's Overview tab and sent with every request — you don't need to hard-code it in the function.

Changes to the function take effect on next Vercel deploy.

---

## Adding your proposal library

To make AI drafts pull from your actual past proposals, add a `library` field to the generate request body in `public/index.html`, and pass it into the system prompt in `api/generate.js`:

```js
// In api/generate.js systemPrompt:
${library ? `\nRELEVANT PAST PERFORMANCE:\n${library}` : ''}
```
