import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import mammoth from "mammoth";
import { extractText } from "unpdf";
import { analyze, draftAnswers } from "./analyze.js";
import { fillForm, fillOpenPage, openPage } from "./agent.js";
import { registerAuthRoutes, requireAuth } from "./auth.js";
import { COMPANY_CATEGORIES, TARGET_COMPANIES } from "./companies.js";
import { searchJobs } from "./jobs.js";
import { chat } from "./llm.js";
import {
  deleteDoc,
  deleteJob,
  DOC_TYPES,
  getDocPaths,
  listDocs,
  listJobs,
  loadAutoConfig,
  loadAutoMatches,
  loadProfile,
  profileToFormValues,
  saveAutoConfig,
  saveAutoMatches,
  saveDoc,
  saveProfile,
  updateJob,
  upsertJob,
} from "./store.js";

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", process.env.TRUST_PROXY === "1" ? 1 : false);
app.use(express.json({ limit: "200kb" }));

// Basic security headers for hosted deployments.
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
  next();
});

const ALLOW_BROWSER_AUTOMATION = process.env.ALLOW_BROWSER_AUTOMATION !== "0";

const text = (v) => typeof v === "string" && v.trim().length > 0 && v.length <= 20_000;

async function extractResumeText(buffer, filename) {
  const ext = path.extname(filename).toLowerCase();
  if (ext === ".pdf") {
    const { text: pdfText } = await extractText(new Uint8Array(buffer), { mergePages: true });
    return Array.isArray(pdfText) ? pdfText.join("\n") : pdfText;
  }
  if (ext === ".docx") {
    const { value } = await mammoth.extractRawText({ buffer });
    return value;
  }
  if (ext === ".txt" || ext === ".md") {
    return buffer.toString("utf8");
  }
  throw Object.assign(new Error("Unsupported file type. Upload a PDF, DOCX, or TXT file."), { status: 400 });
}

function extractProfile(content) {
  const email = content.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/)?.[0] || "";
  const phone = [...content.matchAll(/\+?\d[\d \t().-]{8,18}\d/g)]
    .map((m) => m[0].trim())
    .find((p) => {
      const digits = p.replace(/\D/g, "").length;
      return digits >= 10 && digits <= 15;
    }) || "";
  const lines = content.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const name = lines.slice(0, 6).find((l) =>
    l.length >= 2 && l.length <= 60 &&
    !l.includes("@") && !/https?:\/\/|linkedin|github|resume|curriculum/i.test(l) &&
    /^[A-Za-z][A-Za-z .'-]+$/.test(l)
  ) || "";
  return { name, email, phone };
}

// Public health check & demo practice form (contains no user data).
app.get("/api/health", (req, res) => res.json({ ok: true }));
app.get("/demo-form", (req, res) => res.sendFile("demo-form.html", { root: import.meta.dirname }));

// Authentication endpoints (signup, login, logout, me).
registerAuthRoutes(app);

// Everything below requires an authenticated user session and is strictly scoped to req.user.id.
app.post("/api/resume", requireAuth, express.raw({ type: "application/octet-stream", limit: "10mb" }), async (req, res) => {
  const filename = decodeURIComponent(req.get("x-file-name") || "");
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    return res.status(400).json({ error: "Choose a non-empty resume file." });
  }
  try {
    const extracted = (await extractResumeText(req.body, filename)).trim();
    if (!extracted) {
      return res.status(400).json({ error: "Could not read text from this file. Use a text-based PDF, DOCX, or TXT resume." });
    }
    if (extracted.length > 20_000) {
      return res.status(400).json({ error: "Resume text is too long (max 20,000 characters)." });
    }
    const profilePatch = extractProfile(extracted);
    const savedDoc = saveDoc(req.user.id, "resume", filename || "resume.pdf", req.body);
    const current = loadProfile(req.user.id);
    const updatedProfile = saveProfile(req.user.id, {
      personal: {
        fullName: current.personal.fullName || profilePatch.name,
        email: current.personal.email || profilePatch.email,
        phone: current.personal.phone || profilePatch.phone,
      },
    });
    res.json({ filename, text: extracted, profile: profilePatch, savedProfile: updatedProfile, doc: savedDoc });
  } catch (err) {
    console.error(err);
    const status = err.status || 400;
    res.status(status).json({ error: err.status ? err.message : "Could not parse resume file. Try PDF, DOCX, or TXT." });
  }
});

// Wraps an authenticated route: bad input gives 400, failures give a readable message.
const route = (check, handler) => async (req, res) => {
  const body = req.body ?? {};
  if (!check(body)) return res.status(400).json({ error: "Fill in all required fields." });
  try {
    res.json(await handler(body, req));
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: err.message });
  }
};

app.post("/api/analyze", requireAuth, route(
  (b) => text(b.resume) && text(b.job),
  (b) => analyze(b.resume, b.job)
));

app.post("/api/answers", requireAuth, route(
  (b) => text(b.resume) && text(b.job) && Array.isArray(b.questions) && b.questions.length > 0 && b.questions.every(text),
  async (b) => ({ answers: await draftAnswers(b.resume, b.job, b.questions) })
));

app.get("/api/profile", requireAuth, (req, res) => res.json({ profile: loadProfile(req.user.id) }));
app.put("/api/profile", requireAuth, (req, res) => {
  const saved = saveProfile(req.user.id, req.body ?? {});
  res.json({ profile: saved });
});

app.get("/api/docs", requireAuth, (req, res) => res.json({ docs: listDocs(req.user.id), types: DOC_TYPES }));
app.post("/api/docs/:type", requireAuth, express.raw({ type: "application/octet-stream", limit: "10mb" }), (req, res) => {
  const type = req.params.type;
  const filename = decodeURIComponent(req.get("x-file-name") || "");
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    return res.status(400).json({ error: "Choose a non-empty file." });
  }
  try {
    const doc = saveDoc(req.user.id, type, filename || type, req.body);
    res.json({ type, doc, docs: listDocs(req.user.id) });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message });
  }
});
app.delete("/api/docs/:type", requireAuth, (req, res) => {
  deleteDoc(req.user.id, req.params.type);
  res.json({ docs: listDocs(req.user.id) });
});

app.get("/api/jobs", requireAuth, (req, res) => res.json({ jobs: listJobs(req.user.id) }));
app.post("/api/jobs", requireAuth, route(
  (b) => text(b.title),
  (b, req) => ({ job: upsertJob(req.user.id, b), jobs: listJobs(req.user.id) })
));
app.patch("/api/jobs/:id", requireAuth, (req, res) => {
  const job = updateJob(req.user.id, req.params.id, req.body ?? {});
  if (!job) return res.status(404).json({ error: "Job not found." });
  res.json({ job, jobs: listJobs(req.user.id) });
});
app.delete("/api/jobs/:id", requireAuth, (req, res) => {
  deleteJob(req.user.id, req.params.id);
  res.json({ jobs: listJobs(req.user.id) });
});

app.get("/api/companies", requireAuth, (req, res) => {
  res.json({ companies: TARGET_COMPANIES, categories: COMPANY_CATEGORIES });
});

app.get("/api/search-jobs", requireAuth, async (req, res) => {
  try {
    const q = String(req.query.q || "");
    const category = ["all", "private", "government"].includes(req.query.category) ? req.query.category : "all";
    const country = String(req.query.country || "all");
    const city = String(req.query.city || "");
    const platform = String(req.query.platform || "all");
    const board = String(req.query.board || "");
    const experienceLevel = ["any", "fresher", "experienced"].includes(req.query.experienceLevel) ? req.query.experienceLevel : "any";
    const experienceYears = String(req.query.experienceYears || "");
    const savedJobs = listJobs(req.user.id);
    res.json(await searchJobs(q, { category, country, city, platform, board, experienceLevel, experienceYears, savedJobs }));
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: err.message });
  }
});

// Python Auto-Pilot service — config & matches are isolated per user in SQLite.
// We pass the authenticated user's own resume path (never another user's files) when invoking Python.
const PYTHON_AGENT_URL = process.env.PYTHON_AGENT_URL || "http://127.0.0.1:5002";

async function callPython(targetPath, options = {}) {
  const upstream = await fetch(`${PYTHON_AGENT_URL}${targetPath}`, {
    ...options,
    signal: AbortSignal.timeout(120_000),
  });
  const data = await upstream.json().catch(() => ({}));
  return { status: upstream.status, data };
}

async function proxyPython(res, targetPath, options = {}) {
  try {
    const { status, data } = await callPython(targetPath, options);
    return res.status(status).json(data);
  } catch {
    return res.status(503).json({
      error: "Python Auto-Pilot engine is not running on http://127.0.0.1:5002. Start it with: npm run python",
    });
  }
}

app.get("/api/auto/health", requireAuth, async (req, res) => {
  try {
    const { status, data } = await callPython("/health");
    const cfg = loadAutoConfig(req.user.id);
    return res.status(status).json({
      ...data,
      schedulerEnabled: Boolean(cfg.enabled),
      intervalMinutes: cfg.intervalMinutes,
    });
  } catch {
    return res.status(503).json({
      error: "Python Auto-Pilot engine is not running on http://127.0.0.1:5002. Start it with: npm run python",
    });
  }
});

app.get("/api/auto/config", requireAuth, (req, res) => {
  res.json({ config: loadAutoConfig(req.user.id) });
});

app.put("/api/auto/config", requireAuth, (req, res) => {
  const config = saveAutoConfig(req.user.id, req.body ?? {});
  res.json({ config });
});

app.get("/api/auto/matches", requireAuth, (req, res) => {
  res.json(loadAutoMatches(req.user.id));
});

app.post("/api/auto/parse-resume", requireAuth, async (req, res) => {
  const resumePath = getDocPaths(req.user.id).resume;
  if (!resumePath) {
    return res.status(404).json({ error: "No resume uploaded to your account yet." });
  }
  const filename = listDocs(req.user.id).resume?.filename || path.basename(resumePath);
  return proxyPython(res, "/parse-resume", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resumePath, filename }),
  });
});

app.post("/api/auto/run-now", requireAuth, async (req, res) => {
  const resumePath = getDocPaths(req.user.id).resume;
  if (!resumePath) {
    return res.status(404).json({ error: "Upload a resume to your account first before running discovery." });
  }
  const cfg = loadAutoConfig(req.user.id);
  const existing = loadAutoMatches(req.user.id);
  const appliedUrls = listJobs(req.user.id).filter((j) => j.status === "applied" && j.url).map((j) => j.url);
  try {
    const { status, data } = await callPython("/run-now", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        resumePath,
        config: { ...cfg, autoApplyEnabled: false }, // Per-user auto-apply stays opt-in inside the browser session
        appliedUrls,
        previousHistory: existing.history || [],
      }),
    });
    if (status >= 200 && status < 300) {
      saveAutoMatches(req.user.id, data);
    }
    return res.status(status).json(data);
  } catch {
    return res.status(503).json({
      error: "Python Auto-Pilot engine is not running on http://127.0.0.1:5002. Start it with: npm run python",
    });
  }
});

app.post("/api/auto/match-score", requireAuth, (req, res) => {
  const resumePath = getDocPaths(req.user.id).resume || "";
  return proxyPython(res, "/match-score", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      resume: typeof req.body?.resume === "string" ? req.body.resume : "",
      resumePath: req.body?.resume?.trim() ? "" : resumePath,
      job: typeof req.body?.job === "string" ? req.body.job : "",
    }),
  });
});

app.post("/api/chat", requireAuth, route(
  (b) => Array.isArray(b.messages) && b.messages.length > 0,
  async (b, req) => {
    const profile = loadProfile(req.user.id);
    const filledKeys = Object.keys(profileToFormValues(profile));
    const docTypes = Object.keys(listDocs(req.user.id));
    const jobs = listJobs(req.user.id);
    const applied = jobs.filter((j) => j.status === "applied").length;
    const unapplied = jobs.length - applied;
    const recentJobs = jobs.slice(0, 8).map((j) => `${j.title}${j.company ? ` (${j.company})` : ""} [${j.category}, ${j.status}]`);

    const ctx = b.context && typeof b.context === "object" ? b.context : {};
    const matchInfo = ctx.matchSummary ? String(ctx.matchSummary).slice(0, 800) : "None analyzed yet.";

    // Privacy-safe snapshot scoped strictly to the signed-in user (no Aadhaar/DOB/PII values).
    const system = [
      "You are the built-in AI assistant for the JobPilot Job Application Assistant web app.",
      "Be concise, practical, and friendly (usually under 150 words unless asked for detail).",
      "The app has 4 tabs:",
      "1. Find Jobs: Filter by country & category (Private/Government) using Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Remotive, Arbeitnow, IndGovtJobs RSS, SarkariMap, and official portals; track Applied vs Not applied.",
      "2. Match & Apply: Upload resume (PDF/DOCX/TXT), paste JD, compute evidence-backed Match %, draft approved answers, open URL / fill open page / optional auto-submit.",
      "3. Profile & Docs: Save personal info, present & permanent address, Class 10/12/Graduation details, links, and per-user Document Vault (resume, photo, signature, Aadhaar, marksheets).",
      "4. Auto-Pilot: Python PyMuPDF + sentence-transformers local semantic matching engine.",
      "Safety rules: Never ask for passwords, OTPs, or full Aadhaar numbers. Never claim you can bypass CAPTCHAs, logins, or payment gates.",
      "",
      `Signed-in user: ${req.user.name}`,
      `- Active tab: ${String(ctx.tab || "apply").slice(0, 30)}`,
      `- Resume uploaded in matcher: ${ctx.resumeFile ? String(ctx.resumeFile).slice(0, 80) : "No"}`,
      `- Current form URL: ${ctx.url ? String(ctx.url).slice(0, 120) : "None"}`,
      `- Saved profile field names (${filledKeys.length}): ${filledKeys.join(", ") || "none yet"}`,
      `- Saved document types (${docTypes.length}): ${docTypes.join(", ") || "none yet"}`,
      `- Job tracker: ${unapplied} unapplied, ${applied} applied. Recent: ${recentJobs.join("; ") || "none"}`,
      `- Latest match result: ${matchInfo}`,
    ].join("\n");

    const history = b.messages
      .slice(-8)
      .filter((m) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string" && m.content.trim())
      .map((m) => ({ role: m.role, content: m.content.trim().slice(0, 1500) }));

    if (history.length === 0) {
      throw new Error("Type a message first.");
    }

    const message = await chat({
      messages: [{ role: "system", content: system }, ...history],
    });
    return { reply: (message.content || "").trim() || "I couldn't generate a reply. Try again." };
  }
));

const mergeFormValues = (userId, extraValues) => ({
  ...profileToFormValues(loadProfile(userId)),
  ...(extraValues && typeof extraValues === "object" ? extraValues : {}),
});

const requireBrowserEnabled = (req, res, next) => {
  if (!ALLOW_BROWSER_AUTOMATION) {
    return res.status(403).json({
      error: "Browser form-filling automation is disabled on this hosted server (ALLOW_BROWSER_AUTOMATION=0). Run locally to use Playwright.",
    });
  }
  next();
};

app.post("/api/open", requireAuth, requireBrowserEnabled, route(
  (b) => /^https?:\/\//.test(b.url),
  (b) => openPage(b.url)
));

app.post("/api/fill-open", requireAuth, requireBrowserEnabled, route(
  (b, req) => Object.values(mergeFormValues(req.user.id, b.values)).length > 0,
  (b, req) => fillOpenPage(mergeFormValues(req.user.id, b.values), {
    autoSubmit: b.autoSubmit === true,
    docPaths: b.attachDocs === false ? {} : getDocPaths(req.user.id),
  })
));

app.post("/api/fill", requireAuth, requireBrowserEnabled, route(
  (b, req) => /^https?:\/\//.test(b.url) && Object.values(mergeFormValues(req.user.id, b.values)).length > 0,
  (b, req) => fillForm(b.url, mergeFormValues(req.user.id, b.values), {
    autoSubmit: b.autoSubmit === true,
    docPaths: b.attachDocs === false ? {} : getDocPaths(req.user.id),
  })
));

// Optional single-server static frontend serving for hosting (SERVE_CLIENT=1 or NODE_ENV=production).
const clientDist = path.join(import.meta.dirname, "..", "client", "dist");
if ((process.env.SERVE_CLIENT === "1" || process.env.NODE_ENV === "production") && fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^(?!\/api(?:\/|$)|\/demo-form$).*/, (req, res) => {
    res.sendFile(path.join(clientDist, "index.html"));
  });
}

const PORT = Number(process.env.PORT) || 5001;
const HOST = process.env.HOST || "127.0.0.1";
app.listen(PORT, HOST, () => console.log(`Server running on http://${HOST}:${PORT}`));
