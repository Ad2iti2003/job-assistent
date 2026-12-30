// Full-stack multi-user API handler for Netlify Functions.
// Uses @netlify/database (Postgres) for relational per-user records and
// @netlify/blobs for persistent per-user document uploads.
import crypto from "node:crypto";
import path from "node:path";
import { getStore } from "@netlify/blobs";
import { getDatabase } from "@netlify/database";
import mammoth from "mammoth";
import { extractText } from "unpdf";
import { analyze, draftAnswers } from "../../server/analyze.js";
import { COMPANY_CATEGORIES, TARGET_COMPANIES } from "../../server/companies.js";
import { searchJobs } from "../../server/jobs.js";
import { chat } from "../../server/llm.js";

const db = getDatabase();
const getDocsStore = () => getStore("user-docs");

const COOKIE_NAME = "jobpilot_session";
const SESSION_DAYS = 14;
const DOC_TYPES = ["resume", "photo", "signature", "aadhaar", "marksheet10", "marksheet12", "marksheetGrad"];

const EMPTY_PROFILE = {
  personal: {
    firstName: "", middleName: "", lastName: "", fullName: "",
    email: "", phone: "", alternatePhone: "", dateOfBirth: "",
    gender: "", category: "", nationality: "Indian",
    fatherName: "", motherName: "", aadhaarLast4: "",
  },
  presentAddress: {
    careOf: "", addressLine1: "", addressLine2: "", apartment: "",
    district: "", city: "", state: "", postalCode: "", country: "India",
  },
  sameAsPresent: true,
  permanentAddress: {
    careOf: "", addressLine1: "", addressLine2: "", apartment: "",
    district: "", city: "", state: "", postalCode: "", country: "India",
  },
  education: {
    class10: { school: "", board: "", year: "", percentage: "" },
    class12: { school: "", board: "", year: "", percentage: "" },
    graduation: {
      degree: "", major: "", school: "", university: "",
      startMonth: "", startYear: "", endMonth: "", endYear: "", percentage: "",
    },
  },
  career: {
    experienceLevel: "fresher", title: "", currentCompany: "",
    experienceYears: "0", skills: "", summary: "",
    link1: "", linkedin: "", github: "", portfolio: "",
  },
};

const DEFAULT_AUTO_CONFIG = {
  enabled: false, intervalMinutes: 60, query: "software engineer",
  country: "india", city: "", category: "all", experienceLevel: "fresher",
  experienceYears: "0", minScore: 30, maxResults: 30,
  autoApplyEnabled: false, autoApplyThreshold: 60,
  autoApplySubmit: false, autoApplyMaxPerRun: 3,
};

const DEMO_FORM_HTML = `<!DOCTYPE html>
<meta charset="UTF-8"><title>Demo application</title>
<style>body{font-family:system-ui;max-width:500px;margin:24px auto}label{display:block;margin:12px 0}input,textarea,select{display:block;width:100%;padding:6px}input[type=checkbox]{display:inline;width:auto}</style>
<h1>Demo application form</h1>
<form onsubmit="event.preventDefault(); document.getElementById('out').textContent='Submitted by you.'">
  <label>Full name <input name="name"></label>
  <label>Email <input type="email" name="email"></label>
  <label>Phone <input name="phone"></label>
  <label>Why do you want this role? <textarea name="why" rows="5"></textarea></label>
  <label><input type="checkbox" required> I confirm the details are correct</label>
  <button>Submit application</button>
</form>
<p id="out"></p>`;

const SEC_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "same-origin",
};

const json = (body, status = 200, extraHeaders = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...SEC_HEADERS, ...extraHeaders },
  });

const textOk = (v) => typeof v === "string" && v.trim().length > 0 && v.length <= 20_000;
const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const hashToken = (t) => crypto.createHash("sha256").update(String(t)).digest("hex");

function hashPassword(password) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString("hex");
    crypto.scrypt(password, salt, 64, (err, derived) => {
      if (err) return reject(err);
      resolve(`${salt}:${derived.toString("hex")}`);
    });
  });
}

function verifyPassword(password, stored) {
  return new Promise((resolve) => {
    const parts = String(stored || "").split(":");
    if (parts.length !== 2) return resolve(false);
    const [salt, keyHex] = parts;
    const expected = Buffer.from(keyHex, "hex");
    crypto.scrypt(password, salt, expected.length, (err, derived) => {
      if (err || derived.length !== expected.length) return resolve(false);
      resolve(crypto.timingSafeEqual(derived, expected));
    });
  });
}

function deepMerge(base, incoming) {
  if (!incoming || typeof incoming !== "object") return structuredClone(base);
  const out = structuredClone(base);
  for (const [k, v] of Object.entries(out)) {
    if (!(k in incoming)) continue;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      out[k] = deepMerge(v, incoming[k]);
    } else if (typeof v === "boolean") {
      out[k] = Boolean(incoming[k]);
    } else if (typeof incoming[k] === "string") {
      out[k] = incoming[k].slice(0, 5000);
    }
  }
  return out;
}

function profileToFormValues(profile) {
  const p = profile.personal;
  const addr = profile.presentAddress;
  const perm = profile.sameAsPresent ? addr : profile.permanentAddress;
  const grad = profile.education.graduation;
  const c10 = profile.education.class10;
  const c12 = profile.education.class12;
  const car = profile.career;
  const entries = [
    ["Full name", p.fullName], ["First Name", p.firstName], ["Middle Name", p.middleName], ["Last Name", p.lastName],
    ["Email", p.email], ["Phone", p.phone], ["Alternate Phone", p.alternatePhone],
    ["Date of Birth", p.dateOfBirth], ["Gender", p.gender], ["Category", p.category],
    ["Nationality", p.nationality], ["Father Name", p.fatherName], ["Mother Name", p.motherName],
    ["City", addr.city], ["State", addr.state], ["Postal / PIN Code", addr.postalCode], ["Country", addr.country],
    ["Permanent City", perm.city], ["Permanent State", perm.state],
    ["Degree", grad.degree], ["Major", grad.major], ["University", grad.university],
    ["Class 10 Board", c10.board], ["Class 10 Passing Year", c10.year],
    ["Class 12 Board", c12.board], ["Class 12 Passing Year", c12.year],
    ["Experience Level", car.experienceLevel === "experienced" ? "Experienced" : "Fresher"],
    ["Title", car.title], ["Current Company", car.currentCompany],
    ["LinkedIn", car.linkedin], ["GitHub", car.github], ["Portfolio", car.portfolio],
  ];
  return Object.fromEntries(entries.filter(([, v]) => typeof v === "string" && v.trim()));
}

function extractProfile(content) {
  const email = content.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/)?.[0] || "";
  const phone = [...content.matchAll(/\+?\d[\d \t().-]{8,18}\d/g)]
    .map((m) => m[0].trim())
    .find((p) => { const d = p.replace(/\D/g, "").length; return d >= 10 && d <= 15; }) || "";
  const lines = content.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const name = lines.slice(0, 6).find((l) =>
    l.length >= 2 && l.length <= 60 &&
    !l.includes("@") && !/https?:\/\/|linkedin|github|resume|curriculum/i.test(l) &&
    /^[A-Za-z][A-Za-z .'-]+$/.test(l)
  ) || "";
  return { name, email, phone };
}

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

async function setSession(userId, context, reqUrl) {
  const token = crypto.randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
  await db.sql`DELETE FROM sessions WHERE expires_at <= ${now.toISOString()}`;
  await db.sql`
    INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
    VALUES (${hashToken(token)}, ${userId}, ${expiresAt.toISOString()}, ${now.toISOString()})
  `;
  const isHttps = reqUrl.protocol === "https:";
  context.cookies.set({
    name: COOKIE_NAME,
    value: token,
    path: "/",
    httpOnly: true,
    sameSite: "Lax",
    secure: isHttps,
    maxAge: SESSION_DAYS * 86_400,
  });
}

async function getSessionUser(context) {
  const token = context.cookies.get(COOKIE_NAME);
  if (!token) return null;
  const rows = await db.sql`
    SELECT u.id, u.email, u.name, u.created_at, s.expires_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ${hashToken(token)}
    LIMIT 1
  `;
  const row = rows[0];
  if (!row) return null;
  if (row.expires_at <= new Date().toISOString()) {
    await db.sql`DELETE FROM sessions WHERE token_hash = ${hashToken(token)}`;
    return null;
  }
  return { id: row.id, email: row.email, name: row.name, createdAt: row.created_at };
}

async function loadProfile(userId) {
  const rows = await db.sql`SELECT data_json FROM profiles WHERE user_id = ${userId} LIMIT 1`;
  if (!rows[0]) return structuredClone(EMPTY_PROFILE);
  try {
    return deepMerge(EMPTY_PROFILE, JSON.parse(rows[0].data_json));
  } catch {
    return structuredClone(EMPTY_PROFILE);
  }
}

async function saveProfile(userId, incoming) {
  const merged = deepMerge(await loadProfile(userId), incoming);
  if (merged.sameAsPresent) merged.permanentAddress = { ...merged.presentAddress };
  if (!merged.personal.fullName && (merged.personal.firstName || merged.personal.lastName)) {
    merged.personal.fullName = [merged.personal.firstName, merged.personal.middleName, merged.personal.lastName].filter(Boolean).join(" ");
  } else if (merged.personal.fullName && !merged.personal.firstName) {
    const parts = merged.personal.fullName.trim().split(/\s+/);
    merged.personal.firstName = parts[0] || "";
    if (parts.length === 2) merged.personal.lastName = parts[1];
    else if (parts.length >= 3) {
      merged.personal.middleName = merged.personal.middleName || parts.slice(1, -1).join(" ");
      merged.personal.lastName = merged.personal.lastName || parts.at(-1);
    }
  }
  const now = new Date().toISOString();
  await db.sql`
    INSERT INTO profiles (user_id, data_json, updated_at)
    VALUES (${userId}, ${JSON.stringify(merged)}, ${now})
    ON CONFLICT (user_id) DO UPDATE SET data_json = EXCLUDED.data_json, updated_at = EXCLUDED.updated_at
  `;
  return merged;
}

async function listDocs(userId) {
  const rows = await db.sql`SELECT doc_type, filename, size, uploaded_at FROM documents WHERE user_id = ${userId}`;
  const out = {};
  for (const r of rows) {
    if (DOC_TYPES.includes(r.doc_type)) {
      out[r.doc_type] = { filename: r.filename, size: r.size, uploadedAt: r.uploaded_at };
    }
  }
  return out;
}

async function saveDoc(userId, type, filename, buffer) {
  if (!DOC_TYPES.includes(type)) throw Object.assign(new Error("Unknown document type."), { status: 400 });
  const store = getDocsStore();
  const safeExt = path.extname(filename).toLowerCase().replace(/[^a-z0-9.]/g, "") || ".bin";
  const blobKey = `users/${userId}/${type}${safeExt}`;
  const prev = await db.sql`SELECT blob_key FROM documents WHERE user_id = ${userId} AND doc_type = ${type} LIMIT 1`;
  if (prev[0]?.blob_key && prev[0].blob_key !== blobKey) {
    await store.delete(prev[0].blob_key).catch(() => {});
  }
  await store.set(blobKey, buffer);
  const safeName = path.basename(filename).slice(0, 120) || type;
  const uploadedAt = new Date().toISOString();
  await db.sql`
    INSERT INTO documents (id, user_id, doc_type, filename, blob_key, size, uploaded_at)
    VALUES (${crypto.randomUUID()}, ${userId}, ${type}, ${safeName}, ${blobKey}, ${buffer.length}, ${uploadedAt})
    ON CONFLICT (user_id, doc_type) DO UPDATE SET
      filename = EXCLUDED.filename, blob_key = EXCLUDED.blob_key,
      size = EXCLUDED.size, uploaded_at = EXCLUDED.uploaded_at
  `;
  return { filename: safeName, size: buffer.length, uploadedAt };
}

async function deleteDoc(userId, type) {
  const prev = await db.sql`SELECT blob_key FROM documents WHERE user_id = ${userId} AND doc_type = ${type} LIMIT 1`;
  if (prev[0]?.blob_key) {
    await getDocsStore().delete(prev[0].blob_key).catch(() => {});
  }
  await db.sql`DELETE FROM documents WHERE user_id = ${userId} AND doc_type = ${type}`;
}

const rowToJob = (r) => ({
  id: r.id, title: r.title, company: r.company, category: r.category,
  source: r.source, location: r.location, url: r.url,
  postedAt: r.posted_at, status: r.status, notes: r.notes, updatedAt: r.updated_at,
});

async function listJobs(userId) {
  const rows = await db.sql`
    SELECT id, title, company, category, source, location, url, posted_at, status, notes, updated_at
    FROM jobs WHERE user_id = ${userId} ORDER BY updated_at DESC
  `;
  return rows.map(rowToJob);
}

async function upsertJob(userId, job) {
  const url = String(job.url || "").trim().slice(0, 1000);
  const now = new Date().toISOString();
  if (url) {
    const existingRows = await db.sql`SELECT * FROM jobs WHERE user_id = ${userId} AND url = ${url} LIMIT 1`;
    const ex = existingRows[0];
    if (ex) {
      const next = {
        title: String(job.title ?? ex.title).slice(0, 200),
        company: String(job.company ?? ex.company).slice(0, 120),
        category: job.category === "government" ? "government" : job.category === "private" ? "private" : ex.category,
        source: String(job.source ?? ex.source).slice(0, 60),
        location: String(job.location ?? ex.location).slice(0, 120),
        posted_at: job.postedAt ?? ex.posted_at,
        status: job.status === "applied" ? "applied" : job.status === "not_applied" ? "not_applied" : ex.status,
        notes: String(job.notes ?? ex.notes).slice(0, 1000),
        updated_at: now,
      };
      await db.sql`
        UPDATE jobs SET title = ${next.title}, company = ${next.company}, category = ${next.category},
          source = ${next.source}, location = ${next.location}, posted_at = ${next.posted_at},
          status = ${next.status}, notes = ${next.notes}, updated_at = ${next.updated_at}
        WHERE id = ${ex.id} AND user_id = ${userId}
      `;
      return rowToJob({ ...ex, ...next });
    }
  }
  const item = {
    id: crypto.randomUUID(),
    title: String(job.title || "Untitled role").slice(0, 200),
    company: String(job.company || "").slice(0, 120),
    category: job.category === "government" ? "government" : "private",
    source: String(job.source || "manual").slice(0, 60),
    location: String(job.location || "").slice(0, 120),
    url, postedAt: job.postedAt || now,
    status: job.status === "applied" ? "applied" : "not_applied",
    notes: String(job.notes || "").slice(0, 1000),
    updatedAt: now,
  };
  await db.sql`
    INSERT INTO jobs (id, user_id, title, company, category, source, location, url, posted_at, status, notes, updated_at)
    VALUES (${item.id}, ${userId}, ${item.title}, ${item.company}, ${item.category}, ${item.source},
      ${item.location}, ${item.url}, ${item.postedAt}, ${item.status}, ${item.notes}, ${item.updatedAt})
  `;
  return item;
}

const readJsonBody = async (req) => {
  try {
    return await req.json();
  } catch {
    return {};
  }
};

export default async (req, context) => {
  const url = new URL(req.url);
  const p = url.pathname;
  const method = req.method.toUpperCase();

  try {
    // Public routes
    if (p === "/api/health" && method === "GET") return json({ ok: true, runtime: "netlify" });
    if (p === "/demo-form" && method === "GET") {
      return new Response(DEMO_FORM_HTML, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", ...SEC_HEADERS } });
    }

    // Auth routes
    if (p === "/api/auth/me" && method === "GET") {
      const user = await getSessionUser(context);
      return user ? json({ user }) : json({ error: "Not signed in." }, 401);
    }

    if (p === "/api/auth/signup" && method === "POST") {
      const b = await readJsonBody(req);
      const name = String(b.name || "").trim().slice(0, 80);
      const email = String(b.email || "").trim().toLowerCase().slice(0, 160);
      const password = String(b.password || "");
      if (!name || name.length < 2) return json({ error: "Enter your name (at least 2 characters)." }, 400);
      if (!isValidEmail(email)) return json({ error: "Enter a valid email address." }, 400);
      if (password.length < 8 || password.length > 128) return json({ error: "Password must be at least 8 characters." }, 400);
      const existing = await db.sql`SELECT id FROM users WHERE LOWER(email) = ${email} LIMIT 1`;
      if (existing[0]) return json({ error: "An account with that email already exists. Try signing in." }, 409);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const passwordHash = await hashPassword(password);
      await db.sql`
        INSERT INTO users (id, email, name, password_hash, created_at, updated_at)
        VALUES (${id}, ${email}, ${name}, ${passwordHash}, ${now}, ${now})
      `;
      await setSession(id, context, url);
      return json({ user: { id, email, name, createdAt: now } }, 201);
    }

    if (p === "/api/auth/login" && method === "POST") {
      const b = await readJsonBody(req);
      const email = String(b.email || "").trim().toLowerCase();
      const password = String(b.password || "");
      if (!isValidEmail(email) || !password) return json({ error: "Enter both email and password." }, 400);
      const rows = await db.sql`
        SELECT id, email, name, password_hash, created_at FROM users WHERE LOWER(email) = ${email} LIMIT 1
      `;
      const row = rows[0];
      const ok = row ? await verifyPassword(password, row.password_hash) : false;
      if (!ok) return json({ error: "Invalid email or password." }, 401);
      await setSession(row.id, context, url);
      return json({ user: { id: row.id, email: row.email, name: row.name, createdAt: row.created_at } });
    }

    if (p === "/api/auth/logout" && method === "POST") {
      const token = context.cookies.get(COOKIE_NAME);
      if (token) await db.sql`DELETE FROM sessions WHERE token_hash = ${hashToken(token)}`;
      context.cookies.delete({ name: COOKIE_NAME, path: "/" });
      return json({ ok: true });
    }

    // All routes below require authentication
    const user = await getSessionUser(context);
    if (!user) return json({ error: "Authentication required. Please sign in." }, 401);

    // Profile
    if (p === "/api/profile" && method === "GET") return json({ profile: await loadProfile(user.id) });
    if (p === "/api/profile" && method === "PUT") {
      const saved = await saveProfile(user.id, await readJsonBody(req));
      return json({ profile: saved });
    }

    // Documents (persisted in Netlify Blobs)
    if (p === "/api/docs" && method === "GET") {
      return json({ docs: await listDocs(user.id), types: DOC_TYPES });
    }
    const docMatch = p.match(/^\/api\/docs\/([a-zA-Z0-9]+)$/);
    if (docMatch) {
      const docType = docMatch[1];
      if (method === "POST") {
        const filename = decodeURIComponent(req.headers.get("x-file-name") || "");
        const buf = Buffer.from(await req.arrayBuffer());
        if (!buf.length) return json({ error: "Choose a non-empty file." }, 400);
        const doc = await saveDoc(user.id, docType, filename || docType, buf);
        return json({ type: docType, doc, docs: await listDocs(user.id) });
      }
      if (method === "DELETE") {
        await deleteDoc(user.id, docType);
        return json({ docs: await listDocs(user.id) });
      }
    }

    // Resume upload & parsing
    if (p === "/api/resume" && method === "POST") {
      const filename = decodeURIComponent(req.headers.get("x-file-name") || "");
      const buf = Buffer.from(await req.arrayBuffer());
      if (!buf.length) return json({ error: "Choose a non-empty resume file." }, 400);
      const extracted = (await extractResumeText(buf, filename)).trim();
      if (!extracted) return json({ error: "Could not read text from this file. Use a text-based PDF, DOCX, or TXT resume." }, 400);
      if (extracted.length > 20_000) return json({ error: "Resume text is too long (max 20,000 characters)." }, 400);
      const profilePatch = extractProfile(extracted);
      const savedDoc = await saveDoc(user.id, "resume", filename || "resume.pdf", buf);
      const current = await loadProfile(user.id);
      const updatedProfile = await saveProfile(user.id, {
        personal: {
          fullName: current.personal.fullName || profilePatch.name,
          email: current.personal.email || profilePatch.email,
          phone: current.personal.phone || profilePatch.phone,
        },
      });
      return json({ filename, text: extracted, profile: profilePatch, savedProfile: updatedProfile, doc: savedDoc });
    }

    // Jobs tracker
    if (p === "/api/jobs" && method === "GET") return json({ jobs: await listJobs(user.id) });
    if (p === "/api/jobs" && method === "POST") {
      const b = await readJsonBody(req);
      if (!textOk(b.title)) return json({ error: "Fill in all required fields." }, 400);
      const job = await upsertJob(user.id, b);
      return json({ job, jobs: await listJobs(user.id) });
    }
    const jobMatch = p.match(/^\/api\/jobs\/([a-zA-Z0-9-]+)$/);
    if (jobMatch) {
      const jobId = jobMatch[1];
      if (method === "PATCH") {
        const b = await readJsonBody(req);
        const rows = await db.sql`SELECT * FROM jobs WHERE id = ${jobId} AND user_id = ${user.id} LIMIT 1`;
        const ex = rows[0];
        if (!ex) return json({ error: "Job not found." }, 404);
        const status = b.status === "applied" || b.status === "not_applied" ? b.status : ex.status;
        const notes = typeof b.notes === "string" ? b.notes.slice(0, 1000) : ex.notes;
        const now = new Date().toISOString();
        await db.sql`UPDATE jobs SET status = ${status}, notes = ${notes}, updated_at = ${now} WHERE id = ${jobId} AND user_id = ${user.id}`;
        return json({ job: rowToJob({ ...ex, status, notes, updated_at: now }), jobs: await listJobs(user.id) });
      }
      if (method === "DELETE") {
        await db.sql`DELETE FROM jobs WHERE id = ${jobId} AND user_id = ${user.id}`;
        return json({ jobs: await listJobs(user.id) });
      }
    }

    // Companies & live ATS search
    if (p === "/api/companies" && method === "GET") {
      return json({ companies: TARGET_COMPANIES, categories: COMPANY_CATEGORIES });
    }
    if (p === "/api/search-jobs" && method === "GET") {
      const q = url.searchParams.get("q") || "";
      const rawCat = url.searchParams.get("category") || "all";
      const category = ["all", "private", "government"].includes(rawCat) ? rawCat : "all";
      const country = url.searchParams.get("country") || "all";
      const city = url.searchParams.get("city") || "";
      const platform = url.searchParams.get("platform") || "all";
      const board = url.searchParams.get("board") || "";
      const rawExp = url.searchParams.get("experienceLevel") || "any";
      const experienceLevel = ["any", "fresher", "experienced"].includes(rawExp) ? rawExp : "any";
      const experienceYears = url.searchParams.get("experienceYears") || "";
      const savedJobs = await listJobs(user.id);
      return json(await searchJobs(q, { category, country, city, platform, board, experienceLevel, experienceYears, savedJobs }));
    }

    // AI Matching, Drafting & Chatbot (requires LLM_API_KEY in Netlify env)
    if (p === "/api/analyze" && method === "POST") {
      const b = await readJsonBody(req);
      if (!textOk(b.resume) || !textOk(b.job)) return json({ error: "Fill in all required fields." }, 400);
      return json(await analyze(b.resume, b.job));
    }
    if (p === "/api/answers" && method === "POST") {
      const b = await readJsonBody(req);
      if (!textOk(b.resume) || !textOk(b.job) || !Array.isArray(b.questions) || !b.questions.length || !b.questions.every(textOk)) {
        return json({ error: "Fill in all required fields." }, 400);
      }
      return json({ answers: await draftAnswers(b.resume, b.job, b.questions) });
    }
    if (p === "/api/chat" && method === "POST") {
      const b = await readJsonBody(req);
      if (!Array.isArray(b.messages) || !b.messages.length) return json({ error: "Type a message first." }, 400);
      const profile = await loadProfile(user.id);
      const filledKeys = Object.keys(profileToFormValues(profile));
      const docTypes = Object.keys(await listDocs(user.id));
      const jobs = await listJobs(user.id);
      const applied = jobs.filter((j) => j.status === "applied").length;
      const unapplied = jobs.length - applied;
      const recentJobs = jobs.slice(0, 8).map((j) => `${j.title}${j.company ? ` (${j.company})` : ""} [${j.category}, ${j.status}]`);
      const ctx = b.context && typeof b.context === "object" ? b.context : {};
      const matchInfo = ctx.matchSummary ? String(ctx.matchSummary).slice(0, 800) : "None analyzed yet.";
      const system = [
        "You are the built-in AI assistant for the JobPilot Job Application Assistant web app.",
        "Be concise, practical, and friendly (under 150 words unless asked for detail).",
        "Safety rules: Never ask for passwords, OTPs, or full Aadhaar numbers. Never claim you can bypass CAPTCHAs or logins.",
        `Signed-in user: ${user.name}`,
        `- Active tab: ${String(ctx.tab || "apply").slice(0, 30)}`,
        `- Resume uploaded: ${ctx.resumeFile ? String(ctx.resumeFile).slice(0, 80) : "No"}`,
        `- Saved profile fields (${filledKeys.length}): ${filledKeys.join(", ") || "none yet"}`,
        `- Saved docs (${docTypes.length}): ${docTypes.join(", ") || "none yet"}`,
        `- Tracker: ${unapplied} unapplied, ${applied} applied. Recent: ${recentJobs.join("; ") || "none"}`,
        `- Match result: ${matchInfo}`,
      ].join("\n");
      const history = b.messages.slice(-8)
        .filter((m) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string" && m.content.trim())
        .map((m) => ({ role: m.role, content: m.content.trim().slice(0, 1500) }));
      if (!history.length) return json({ error: "Type a message first." }, 400);
      const message = await chat({ messages: [{ role: "system", content: system }, ...history] });
      return json({ reply: (message.content || "").trim() || "I couldn't generate a reply. Try again." });
    }

    // Auto-Pilot (per-user config/matches stored in Postgres; heavy Python ML engine runs locally only)
    if (p === "/api/auto/config" && method === "GET") {
      const rows = await db.sql`SELECT config_json FROM user_auto_config WHERE user_id = ${user.id} LIMIT 1`;
      const cfg = rows[0] ? { ...DEFAULT_AUTO_CONFIG, ...JSON.parse(rows[0].config_json) } : { ...DEFAULT_AUTO_CONFIG };
      return json({ config: cfg });
    }
    if (p === "/api/auto/config" && method === "PUT") {
      const b = await readJsonBody(req);
      const next = { ...DEFAULT_AUTO_CONFIG };
      for (const k of Object.keys(DEFAULT_AUTO_CONFIG)) if (k in b) next[k] = b[k];
      const now = new Date().toISOString();
      await db.sql`
        INSERT INTO user_auto_config (user_id, config_json, updated_at)
        VALUES (${user.id}, ${JSON.stringify(next)}, ${now})
        ON CONFLICT (user_id) DO UPDATE SET config_json = EXCLUDED.config_json, updated_at = EXCLUDED.updated_at
      `;
      return json({ config: next });
    }
    if (p === "/api/auto/matches" && method === "GET") {
      const rows = await db.sql`SELECT matches_json FROM user_auto_matches WHERE user_id = ${user.id} LIMIT 1`;
      return json(rows[0] ? JSON.parse(rows[0].matches_json) : { lastRunAt: null, modelUsed: null, totalScanned: 0, matches: [], autoApplyResults: [], warnings: [], history: [] });
    }
    if (p === "/api/auto/health" && method === "GET") {
      return json({
        error: "Python Auto-Pilot (sentence-transformers + PyMuPDF) is local-only. Use Match & Apply (AI Evidence Report) in the cloud!",
      }, 503);
    }
    if (p.startsWith("/api/auto/")) {
      return json({ error: "Local Python Auto-Pilot engine is not available on cloud hosting. Use Match & Apply or Find Jobs instead." }, 503);
    }

    // Playwright browser automation is local-only for security
    if (p === "/api/open" || p === "/api/fill" || p === "/api/fill-open") {
      return json({ error: "Playwright browser form-filling runs locally only for security. Use Match & Apply + Copy/Review on the hosted site." }, 403);
    }

    return json({ error: "Not found." }, 404);
  } catch (err) {
    console.error(err);
    const status = err.status || 502;
    return json({ error: err.message || "Unexpected server error." }, status);
  }
};

export const config = {
  path: ["/api/*", "/demo-form"],
};
