// Per-user database-backed storage using SQLite (server/db.js) + isolated per-user doc folders.
// Every function requires `userId` so users can never read or modify another user's data.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { db, getUserDocsDir } from "./db.js";

export const DOC_TYPES = [
  "resume",
  "photo",
  "signature",
  "aadhaar",
  "marksheet10",
  "marksheet12",
  "marksheetGrad",
];

export const EMPTY_PROFILE = {
  personal: {
    firstName: "",
    middleName: "",
    lastName: "",
    fullName: "",
    email: "",
    phone: "",
    alternatePhone: "",
    dateOfBirth: "",
    gender: "",
    category: "",
    nationality: "Indian",
    fatherName: "",
    motherName: "",
    aadhaarLast4: "",
  },
  presentAddress: {
    careOf: "",
    addressLine1: "",
    addressLine2: "",
    apartment: "",
    district: "",
    city: "",
    state: "",
    postalCode: "",
    country: "India",
  },
  sameAsPresent: true,
  permanentAddress: {
    careOf: "",
    addressLine1: "",
    addressLine2: "",
    apartment: "",
    district: "",
    city: "",
    state: "",
    postalCode: "",
    country: "India",
  },
  education: {
    class10: { school: "", board: "", year: "", percentage: "" },
    class12: { school: "", board: "", year: "", percentage: "" },
    graduation: {
      degree: "",
      major: "",
      school: "",
      university: "",
      startMonth: "",
      startYear: "",
      endMonth: "",
      endYear: "",
      percentage: "",
    },
  },
  career: {
    experienceLevel: "fresher",
    title: "",
    currentCompany: "",
    experienceYears: "0",
    skills: "",
    summary: "",
    link1: "",
    linkedin: "",
    github: "",
    portfolio: "",
  },
};

export const DEFAULT_AUTO_CONFIG = {
  enabled: false,
  intervalMinutes: 60,
  query: "software engineer",
  country: "india",
  city: "",
  category: "all",
  experienceLevel: "fresher",
  experienceYears: "0",
  minScore: 30,
  maxResults: 30,
  autoApplyEnabled: false,
  autoApplyThreshold: 60,
  autoApplySubmit: false,
  autoApplyMaxPerRun: 3,
};

function requireUserId(userId) {
  if (!userId || typeof userId !== "string") {
    throw new Error("Missing authenticated userId.");
  }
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

export function loadProfile(userId) {
  requireUserId(userId);
  const row = db.prepare("SELECT data_json FROM profiles WHERE user_id = ?").get(userId);
  if (!row) return structuredClone(EMPTY_PROFILE);
  try {
    return deepMerge(EMPTY_PROFILE, JSON.parse(row.data_json));
  } catch {
    return structuredClone(EMPTY_PROFILE);
  }
}

export function saveProfile(userId, incoming) {
  requireUserId(userId);
  const merged = deepMerge(loadProfile(userId), incoming);
  if (merged.sameAsPresent) {
    merged.permanentAddress = { ...merged.presentAddress };
  }
  if (!merged.personal.fullName && (merged.personal.firstName || merged.personal.lastName)) {
    merged.personal.fullName = [merged.personal.firstName, merged.personal.middleName, merged.personal.lastName]
      .filter(Boolean).join(" ");
  } else if (merged.personal.fullName && !merged.personal.firstName) {
    const parts = merged.personal.fullName.trim().split(/\s+/);
    merged.personal.firstName = parts[0] || "";
    if (parts.length === 2) {
      merged.personal.lastName = parts[1];
    } else if (parts.length >= 3) {
      merged.personal.middleName = merged.personal.middleName || parts.slice(1, -1).join(" ");
      merged.personal.lastName = merged.personal.lastName || parts.at(-1);
    }
  }
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO profiles (user_id, data_json, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at
  `).run(userId, JSON.stringify(merged), now);
  return merged;
}

// Flattens NON-SENSITIVE profile fields for LLM-assisted form filling.
// Intentionally excludes Aadhaar or government ID numbers from leaving the machine.
export function profileToFormValues(profile) {
  const p = profile.personal;
  const addr = profile.presentAddress;
  const perm = profile.sameAsPresent ? addr : profile.permanentAddress;
  const grad = profile.education.graduation;
  const c10 = profile.education.class10;
  const c12 = profile.education.class12;
  const car = profile.career;

  const entries = [
    ["Full name", p.fullName],
    ["First Name", p.firstName],
    ["Middle Name", p.middleName],
    ["Last Name", p.lastName],
    ["Email", p.email],
    ["Phone", p.phone],
    ["Alternate Phone", p.alternatePhone],
    ["Date of Birth", p.dateOfBirth],
    ["Gender", p.gender],
    ["Category", p.category],
    ["Nationality", p.nationality],
    ["Father Name", p.fatherName],
    ["Mother Name", p.motherName],
    ["Care Of", addr.careOf],
    ["Address Line 1", addr.addressLine1],
    ["2nd address line", addr.addressLine2],
    ["Apartment", addr.apartment],
    ["District", addr.district],
    ["City", addr.city],
    ["State", addr.state],
    ["Postal / PIN Code", addr.postalCode],
    ["Country", addr.country],
    ["Permanent Address Line 1", perm.addressLine1],
    ["Permanent Address Line 2", perm.addressLine2],
    ["Permanent District", perm.district],
    ["Permanent City", perm.city],
    ["Permanent State", perm.state],
    ["Permanent PIN Code", perm.postalCode],
    ["Degree", grad.degree],
    ["Major", grad.major],
    ["School Name", grad.school],
    ["University", grad.university],
    ["Start Date Month", grad.startMonth],
    ["Start Date Year", grad.startYear],
    ["End Date Month", grad.endMonth],
    ["End Date Year", grad.endYear],
    ["Graduation Percentage / CGPA", grad.percentage],
    ["Class 10 School", c10.school],
    ["Class 10 Board", c10.board],
    ["Class 10 Passing Year", c10.year],
    ["Class 10 Percentage / CGPA", c10.percentage],
    ["Class 12 School", c12.school],
    ["Class 12 Board", c12.board],
    ["Class 12 Passing Year", c12.year],
    ["Class 12 Percentage / CGPA", c12.percentage],
    ["Experience Level", car.experienceLevel === "experienced" ? "Experienced" : "Fresher"],
    ["Title", car.title],
    ["Current Company", car.currentCompany],
    ["Experience Years", car.experienceLevel === "experienced" ? car.experienceYears : "0"],
    ["Link 1", car.link1 || car.linkedin || car.github || car.portfolio],
    ["LinkedIn", car.linkedin],
    ["GitHub", car.github],
    ["Portfolio", car.portfolio],
  ];

  return Object.fromEntries(entries.filter(([, v]) => typeof v === "string" && v.trim()));
}

export function listDocs(userId) {
  requireUserId(userId);
  const rows = db.prepare(
    "SELECT doc_type, filename, stored_path, size, uploaded_at FROM documents WHERE user_id = ?"
  ).all(userId);
  const result = {};
  for (const row of rows) {
    if (DOC_TYPES.includes(row.doc_type) && row.stored_path && fs.existsSync(row.stored_path)) {
      result[row.doc_type] = {
        filename: row.filename,
        size: row.size,
        uploadedAt: row.uploaded_at,
      };
    }
  }
  return result;
}

export function getDocPaths(userId) {
  requireUserId(userId);
  const rows = db.prepare(
    "SELECT doc_type, stored_path FROM documents WHERE user_id = ?"
  ).all(userId);
  const paths = {};
  for (const row of rows) {
    if (DOC_TYPES.includes(row.doc_type) && row.stored_path && fs.existsSync(row.stored_path)) {
      paths[row.doc_type] = row.stored_path;
    }
  }
  return paths;
}

export function saveDoc(userId, type, filename, buffer) {
  requireUserId(userId);
  if (!DOC_TYPES.includes(type)) {
    throw Object.assign(new Error("Unknown document type."), { status: 400 });
  }
  const existing = db.prepare(
    "SELECT stored_path FROM documents WHERE user_id = ? AND doc_type = ?"
  ).get(userId, type);
  if (existing?.stored_path) {
    fs.rmSync(existing.stored_path, { force: true });
  }

  const userDir = getUserDocsDir(userId);
  const safeExt = path.extname(filename).toLowerCase().replace(/[^a-z0-9.]/g, "") || ".bin";
  const storedPath = path.join(userDir, `${type}${safeExt}`);
  fs.writeFileSync(storedPath, buffer);

  const safeName = path.basename(filename).slice(0, 120) || type;
  const uploadedAt = new Date().toISOString();
  db.prepare(`
    INSERT INTO documents (id, user_id, doc_type, filename, stored_path, size, uploaded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, doc_type) DO UPDATE SET
      filename = excluded.filename,
      stored_path = excluded.stored_path,
      size = excluded.size,
      uploaded_at = excluded.uploaded_at
  `).run(crypto.randomUUID(), userId, type, safeName, storedPath, buffer.length, uploadedAt);

  return { filename: safeName, size: buffer.length, uploadedAt };
}

export function deleteDoc(userId, type) {
  requireUserId(userId);
  const existing = db.prepare(
    "SELECT stored_path FROM documents WHERE user_id = ? AND doc_type = ?"
  ).get(userId, type);
  if (existing?.stored_path) {
    fs.rmSync(existing.stored_path, { force: true });
  }
  db.prepare("DELETE FROM documents WHERE user_id = ? AND doc_type = ?").run(userId, type);
}

function rowToJob(row) {
  return {
    id: row.id,
    title: row.title,
    company: row.company,
    category: row.category,
    source: row.source,
    location: row.location,
    url: row.url,
    postedAt: row.posted_at,
    status: row.status,
    notes: row.notes,
    updatedAt: row.updated_at,
  };
}

export function listJobs(userId) {
  requireUserId(userId);
  const rows = db.prepare(
    "SELECT id, title, company, category, source, location, url, posted_at, status, notes, updated_at FROM jobs WHERE user_id = ? ORDER BY updated_at DESC"
  ).all(userId);
  return rows.map(rowToJob);
}

export function upsertJob(userId, job) {
  requireUserId(userId);
  const url = String(job.url || "").trim().slice(0, 1000);
  const now = new Date().toISOString();

  if (url) {
    const existing = db.prepare("SELECT * FROM jobs WHERE user_id = ? AND url = ?").get(userId, url);
    if (existing) {
      const next = {
        title: String(job.title ?? existing.title).slice(0, 200),
        company: String(job.company ?? existing.company).slice(0, 120),
        category: job.category === "government" ? "government" : job.category === "private" ? "private" : existing.category,
        source: String(job.source ?? existing.source).slice(0, 60),
        location: String(job.location ?? existing.location).slice(0, 120),
        posted_at: job.postedAt ?? existing.posted_at,
        status: job.status === "applied" ? "applied" : job.status === "not_applied" ? "not_applied" : existing.status,
        notes: String(job.notes ?? existing.notes).slice(0, 1000),
        updated_at: now,
      };
      db.prepare(`
        UPDATE jobs
        SET title = ?, company = ?, category = ?, source = ?, location = ?, posted_at = ?, status = ?, notes = ?, updated_at = ?
        WHERE id = ? AND user_id = ?
      `).run(
        next.title, next.company, next.category, next.source, next.location,
        next.posted_at, next.status, next.notes, next.updated_at, existing.id, userId
      );
      return rowToJob({ ...existing, ...next });
    }
  }

  const item = {
    id: crypto.randomUUID(),
    title: String(job.title || "Untitled role").slice(0, 200),
    company: String(job.company || "").slice(0, 120),
    category: job.category === "government" ? "government" : "private",
    source: String(job.source || "manual").slice(0, 60),
    location: String(job.location || "").slice(0, 120),
    url,
    postedAt: job.postedAt || now,
    status: job.status === "applied" ? "applied" : "not_applied",
    notes: String(job.notes || "").slice(0, 1000),
    updatedAt: now,
  };
  db.prepare(`
    INSERT INTO jobs (id, user_id, title, company, category, source, location, url, posted_at, status, notes, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    item.id, userId, item.title, item.company, item.category, item.source,
    item.location, item.url, item.postedAt, item.status, item.notes, item.updatedAt
  );
  return item;
}

export function updateJob(userId, id, patch) {
  requireUserId(userId);
  const existing = db.prepare("SELECT * FROM jobs WHERE id = ? AND user_id = ?").get(id, userId);
  if (!existing) return null;
  const status = patch.status === "applied" || patch.status === "not_applied" ? patch.status : existing.status;
  const notes = typeof patch.notes === "string" ? patch.notes.slice(0, 1000) : existing.notes;
  const now = new Date().toISOString();
  db.prepare("UPDATE jobs SET status = ?, notes = ?, updated_at = ? WHERE id = ? AND user_id = ?")
    .run(status, notes, now, id, userId);
  return rowToJob({ ...existing, status, notes, updated_at: now });
}

export function deleteJob(userId, id) {
  requireUserId(userId);
  const info = db.prepare("DELETE FROM jobs WHERE id = ? AND user_id = ?").run(id, userId);
  return info.changes > 0;
}

// Per-user Auto-Pilot settings and matched results stored in SQLite.
export function loadAutoConfig(userId) {
  requireUserId(userId);
  const row = db.prepare("SELECT config_json FROM user_auto_config WHERE user_id = ?").get(userId);
  if (!row) return { ...DEFAULT_AUTO_CONFIG };
  try {
    return { ...DEFAULT_AUTO_CONFIG, ...JSON.parse(row.config_json) };
  } catch {
    return { ...DEFAULT_AUTO_CONFIG };
  }
}

export function saveAutoConfig(userId, patch) {
  requireUserId(userId);
  const current = loadAutoConfig(userId);
  const next = { ...current };
  for (const key of Object.keys(DEFAULT_AUTO_CONFIG)) {
    if (key in (patch || {})) next[key] = patch[key];
  }
  next.intervalMinutes = Math.max(5, Math.min(1440, Number(next.intervalMinutes) || 60));
  next.minScore = Math.max(0, Math.min(100, Number(next.minScore) || 0));
  next.maxResults = Math.max(5, Math.min(100, Number(next.maxResults) || 30));
  next.enabled = Boolean(next.enabled);
  next.autoApplyEnabled = Boolean(next.autoApplyEnabled);
  next.autoApplyThreshold = maxClamp(next.autoApplyThreshold, 1, 100, 60);
  next.autoApplySubmit = Boolean(next.autoApplySubmit);
  next.autoApplyMaxPerRun = maxClamp(next.autoApplyMaxPerRun, 1, 10, 3);
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO user_auto_config (user_id, config_json, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET config_json = excluded.config_json, updated_at = excluded.updated_at
  `).run(userId, JSON.stringify(next), now);
  return next;
}

function maxClamp(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function loadAutoMatches(userId) {
  requireUserId(userId);
  const row = db.prepare("SELECT matches_json FROM user_auto_matches WHERE user_id = ?").get(userId);
  if (!row) {
    return { lastRunAt: null, modelUsed: null, totalScanned: 0, matches: [], autoApplyResults: [], warnings: [], history: [] };
  }
  try {
    return JSON.parse(row.matches_json);
  } catch {
    return { lastRunAt: null, modelUsed: null, totalScanned: 0, matches: [], autoApplyResults: [], warnings: [], history: [] };
  }
}

export function saveAutoMatches(userId, data) {
  requireUserId(userId);
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO user_auto_matches (user_id, matches_json, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET matches_json = excluded.matches_json, updated_at = excluded.updated_at
  `).run(userId, JSON.stringify(data), now);
}
