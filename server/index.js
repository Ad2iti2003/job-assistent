import "dotenv/config";
import path from "node:path";
import express from "express";
import mammoth from "mammoth";
import { extractText } from "unpdf";
import { analyze, draftAnswers } from "./analyze.js";
import { fillForm, fillOpenPage, openPage } from "./agent.js";
import { searchJobs } from "./jobs.js";
import {
  deleteDoc,
  deleteJob,
  DOC_TYPES,
  getDocPaths,
  listDocs,
  listJobs,
  loadProfile,
  profileToFormValues,
  saveDoc,
  saveProfile,
  updateJob,
  upsertJob,
} from "./store.js";

const app = express();
app.use(express.json({ limit: "200kb" }));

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

app.post("/api/resume", express.raw({ type: "application/octet-stream", limit: "10mb" }), async (req, res) => {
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
    const savedDoc = saveDoc("resume", filename || "resume.pdf", req.body);
    const current = loadProfile();
    const updatedProfile = saveProfile({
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

// Wraps a route: bad input gives 400, failures give a readable message.
const route = (check, handler) => async (req, res) => {
  const body = req.body ?? {};
  if (!check(body)) return res.status(400).json({ error: "Fill in all required fields." });
  try {
    res.json(await handler(body));
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: err.message });
  }
};

app.post("/api/analyze", route(
  (b) => text(b.resume) && text(b.job),
  (b) => analyze(b.resume, b.job)
));

app.post("/api/answers", route(
  (b) => text(b.resume) && text(b.job) && Array.isArray(b.questions) && b.questions.length > 0 && b.questions.every(text),
  async (b) => ({ answers: await draftAnswers(b.resume, b.job, b.questions) })
));

app.get("/api/profile", (req, res) => res.json({ profile: loadProfile() }));
app.put("/api/profile", (req, res) => {
  const saved = saveProfile(req.body ?? {});
  res.json({ profile: saved });
});

app.get("/api/docs", (req, res) => res.json({ docs: listDocs(), types: DOC_TYPES }));
app.post("/api/docs/:type", express.raw({ type: "application/octet-stream", limit: "10mb" }), (req, res) => {
  const type = req.params.type;
  const filename = decodeURIComponent(req.get("x-file-name") || "");
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    return res.status(400).json({ error: "Choose a non-empty file." });
  }
  try {
    const doc = saveDoc(type, filename || type, req.body);
    res.json({ type, doc, docs: listDocs() });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message });
  }
});
app.delete("/api/docs/:type", (req, res) => {
  deleteDoc(req.params.type);
  res.json({ docs: listDocs() });
});

app.get("/api/jobs", (req, res) => res.json({ jobs: listJobs() }));
app.post("/api/jobs", route(
  (b) => text(b.title),
  (b) => ({ job: upsertJob(b), jobs: listJobs() })
));
app.patch("/api/jobs/:id", (req, res) => {
  const job = updateJob(req.params.id, req.body ?? {});
  if (!job) return res.status(404).json({ error: "Job not found." });
  res.json({ job, jobs: listJobs() });
});
app.delete("/api/jobs/:id", (req, res) => {
  deleteJob(req.params.id);
  res.json({ jobs: listJobs() });
});

app.get("/api/search-jobs", async (req, res) => {
  try {
    const q = String(req.query.q || "");
    const category = ["all", "private", "government"].includes(req.query.category) ? req.query.category : "all";
    res.json(await searchJobs(q, category));
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: err.message });
  }
});

const mergeFormValues = (extraValues) => ({
  ...profileToFormValues(loadProfile()),
  ...(extraValues && typeof extraValues === "object" ? extraValues : {}),
});

app.post("/api/open", route(
  (b) => /^https?:\/\//.test(b.url),
  (b) => openPage(b.url)
));

app.post("/api/fill-open", route(
  (b) => Object.values(mergeFormValues(b.values)).length > 0,
  (b) => fillOpenPage(mergeFormValues(b.values), {
    autoSubmit: b.autoSubmit === true,
    docPaths: b.attachDocs === false ? {} : getDocPaths(),
  })
));

app.post("/api/fill", route(
  (b) => /^https?:\/\//.test(b.url) && Object.values(mergeFormValues(b.values)).length > 0,
  (b) => fillForm(b.url, mergeFormValues(b.values), {
    autoSubmit: b.autoSubmit === true,
    docPaths: b.attachDocs === false ? {} : getDocPaths(),
  })
));

// A practice form, so you can demo without applying anywhere.
app.get("/demo-form", (req, res) => res.sendFile("demo-form.html", { root: import.meta.dirname }));

// Local only: this server holds your API key and can open a browser.
app.listen(5001, "127.0.0.1", () => console.log("Server running on http://localhost:5001"));
