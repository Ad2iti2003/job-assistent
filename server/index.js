import "dotenv/config";
import express from "express";
import { analyze, draftAnswers } from "./analyze.js";
import { fillForm } from "./agent.js";

const app = express();
app.use(express.json({ limit: "200kb" }));

const text = (v) => typeof v === "string" && v.trim().length > 0 && v.length <= 20_000;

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

app.post("/api/fill", route(
  (b) => /^https?:\/\//.test(b.url) && b.values && Object.values(b.values).length > 0 && Object.values(b.values).every(text),
  (b) => fillForm(b.url, b.values)
));

// A practice form, so you can demo without applying anywhere.
app.get("/demo-form", (req, res) => res.sendFile("demo-form.html", { root: import.meta.dirname }));

// Local only: this server holds your API key and can open a browser.
app.listen(5001, "127.0.0.1", () => console.log("Server running on http://localhost:5001"));
