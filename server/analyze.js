import { z } from "zod";
import { extract } from "./llm.js";

const Job = z.object({
  title: z.string(),
  company: z.string(),
  requirements: z.array(z.object({ skill: z.string(), type: z.enum(["must", "nice"]) })).min(1),
});
const Matches = z.object({
  matches: z.array(z.object({
    index: z.number().int(),
    status: z.enum(["met", "partial", "missing"]),
    evidence: z.string(),
  })),
});
const Answers = z.object({
  answers: z.array(z.object({ question: z.string(), answer: z.string() })),
});

const normalize = (s) => s.toLowerCase().replace(/\s+/g, " ").trim();

export async function analyze(resume, jobText) {
  const job = await extract(
    Job,
    'Extract the job details as {"title":"","company":"","requirements":[{"skill":"","type":"must"|"nice"}]}. Use "" if unknown.',
    jobText
  );
  const { matches } = await extract(
    Matches,
    'Compare each numbered requirement with the resume. Return {"matches":[{"index":0,"status":"met"|"partial"|"missing","evidence":""}]}. ' +
      "evidence must be copied word for word from the resume, or empty if missing.",
    JSON.stringify({ resume, requirements: job.requirements.map((r, index) => ({ index, ...r })) })
  );

  // Guard against hallucination: a claim counts only if its quote is really in the resume.
  const text = normalize(resume);
  const results = job.requirements.map((req, i) => {
    const m = matches.find((x) => x.index === i);
    const real = m && m.evidence.trim() && text.includes(normalize(m.evidence));
    return { ...req, status: real ? m.status : "missing", evidence: real ? m.evidence : "" };
  });

  // The score is computed in code, not by the model. "must" counts double.
  const points = { met: 1, partial: 0.5, missing: 0 };
  const weight = (r) => (r.type === "must" ? 2 : 1);
  const total = results.reduce((s, r) => s + weight(r), 0);
  const score = Math.round((100 * results.reduce((s, r) => s + weight(r) * points[r.status], 0)) / total);

  return { title: job.title, company: job.company, results, score };
}

export async function draftAnswers(resume, jobText, questions) {
  const { answers } = await extract(
    Answers,
    'Draft a first-person answer of at most 100 words to each question. Return {"answers":[{"question":"","answer":""}]}. ' +
      "Use only facts from the resume. Never invent experience, numbers, salary, notice period or visa status. " +
      'If the resume cannot answer it, set answer to "".',
    JSON.stringify({ resume, job: jobText, questions })
  );
  return answers;
}
