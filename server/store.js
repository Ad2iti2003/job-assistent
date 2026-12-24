// Local file-backed storage in server/data/ (gitignored).
// Keeps personal profile, uploaded documents, and job tracker on this machine.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = path.join(import.meta.dirname, "data");
const DOCS_DIR = path.join(DATA_DIR, "docs");
const PROFILE_FILE = path.join(DATA_DIR, "profile.json");
const JOBS_FILE = path.join(DATA_DIR, "jobs.json");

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

function ensureDirs() {
  fs.mkdirSync(DOCS_DIR, { recursive: true });
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(file, data) {
  ensureDirs();
  fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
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

export function loadProfile() {
  return deepMerge(EMPTY_PROFILE, readJson(PROFILE_FILE, EMPTY_PROFILE));
}

export function saveProfile(incoming) {
  const merged = deepMerge(loadProfile(), incoming);
  if (merged.sameAsPresent) {
    merged.permanentAddress = { ...merged.presentAddress };
  }
  // Keep fullName and firstName/lastName loosely synced when one side is blank.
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
  writeJson(PROFILE_FILE, merged);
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

const META_FILE = path.join(DATA_DIR, "docs-meta.json");

export function listDocs() {
  ensureDirs();
  const meta = readJson(META_FILE, {});
  const result = {};
  for (const type of DOC_TYPES) {
    const info = meta[type];
    if (info?.storedName && fs.existsSync(path.join(DOCS_DIR, info.storedName))) {
      result[type] = {
        filename: info.filename,
        size: info.size,
        uploadedAt: info.uploadedAt,
      };
    }
  }
  return result;
}

export function getDocPaths() {
  ensureDirs();
  const meta = readJson(META_FILE, {});
  const paths = {};
  for (const type of DOC_TYPES) {
    const info = meta[type];
    const full = info?.storedName ? path.join(DOCS_DIR, info.storedName) : "";
    if (full && fs.existsSync(full)) paths[type] = full;
  }
  return paths;
}

export function saveDoc(type, filename, buffer) {
  if (!DOC_TYPES.includes(type)) {
    throw Object.assign(new Error("Unknown document type."), { status: 400 });
  }
  ensureDirs();
  const meta = readJson(META_FILE, {});
  if (meta[type]?.storedName) {
    fs.rmSync(path.join(DOCS_DIR, meta[type].storedName), { force: true });
  }
  const safeExt = path.extname(filename).toLowerCase().replace(/[^a-z0-9.]/g, "") || ".bin";
  const storedName = `${type}${safeExt}`;
  fs.writeFileSync(path.join(DOCS_DIR, storedName), buffer);
  meta[type] = {
    filename: path.basename(filename).slice(0, 120),
    storedName,
    size: buffer.length,
    uploadedAt: new Date().toISOString(),
  };
  writeJson(META_FILE, meta);
  return { filename: meta[type].filename, size: meta[type].size, uploadedAt: meta[type].uploadedAt };
}

export function deleteDoc(type) {
  const meta = readJson(META_FILE, {});
  if (meta[type]?.storedName) {
    fs.rmSync(path.join(DOCS_DIR, meta[type].storedName), { force: true });
    delete meta[type];
    writeJson(META_FILE, meta);
  }
}

export function listJobs() {
  const jobs = readJson(JOBS_FILE, []);
  return Array.isArray(jobs) ? jobs : [];
}

export function upsertJob(job) {
  const jobs = listJobs();
  const url = (job.url || "").trim();
  const existing = url ? jobs.find((j) => j.url === url) : null;
  if (existing) {
    Object.assign(existing, {
      title: job.title ?? existing.title,
      company: job.company ?? existing.company,
      category: job.category ?? existing.category,
      source: job.source ?? existing.source,
      location: job.location ?? existing.location,
      postedAt: job.postedAt ?? existing.postedAt,
      status: job.status ?? existing.status,
      notes: job.notes ?? existing.notes,
      updatedAt: new Date().toISOString(),
    });
    writeJson(JOBS_FILE, jobs);
    return existing;
  }
  const item = {
    id: crypto.randomUUID(),
    title: (job.title || "Untitled role").slice(0, 200),
    company: (job.company || "").slice(0, 120),
    category: job.category === "government" ? "government" : "private",
    source: (job.source || "manual").slice(0, 60),
    location: (job.location || "").slice(0, 120),
    url: url.slice(0, 1000),
    postedAt: job.postedAt || new Date().toISOString(),
    status: job.status === "applied" ? "applied" : "not_applied",
    notes: (job.notes || "").slice(0, 1000),
    updatedAt: new Date().toISOString(),
  };
  jobs.unshift(item);
  writeJson(JOBS_FILE, jobs);
  return item;
}

export function updateJob(id, patch) {
  const jobs = listJobs();
  const item = jobs.find((j) => j.id === id);
  if (!item) return null;
  if (patch.status === "applied" || patch.status === "not_applied") item.status = patch.status;
  if (typeof patch.notes === "string") item.notes = patch.notes.slice(0, 1000);
  item.updatedAt = new Date().toISOString();
  writeJson(JOBS_FILE, jobs);
  return item;
}

export function deleteJob(id) {
  const jobs = listJobs();
  const next = jobs.filter((j) => j.id !== id);
  writeJson(JOBS_FILE, next);
  return next.length !== jobs.length;
}
