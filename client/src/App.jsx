import { useState } from "react";

async function post(path, body) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Server is not responding.");
  return data;
}

export default function App() {
  const [resume, setResume] = useState("");
  const [job, setJob] = useState("");
  const [report, setReport] = useState(null);
  const [profile, setProfile] = useState({ "Full name": "", Email: "", Phone: "" });
  const [questions, setQuestions] = useState("Why do you want this role?");
  const [answers, setAnswers] = useState([]);
  const [url, setUrl] = useState("http://localhost:5001/demo-form");
  const [filled, setFilled] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function run(label, task) {
    setBusy(label);
    setError("");
    try {
      await task();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  // Drafts belong to one resume and job, so clear them when either changes.
  const reset = () => { setReport(null); setAnswers([]); setFilled(null); };

  const analyze = () => run("Analyzing…", async () => setReport(await post("/api/analyze", { resume, job })));

  const draft = () => run("Drafting…", async () => {
    const list = questions.split("\n").map((q) => q.trim()).filter(Boolean);
    const data = await post("/api/answers", { resume, job, questions: list });
    setAnswers(data.answers.map((a) => ({ ...a, approved: false })));
  });

  // Only values you typed or ticked "Approve" on are sent to the agent.
  const values = Object.fromEntries([
    ...Object.entries(profile).filter(([, v]) => v.trim()),
    ...answers.filter((a) => a.approved && a.answer.trim()).map((a) => [a.question, a.answer]),
  ]);

  const fill = () => run("Filling…", async () => {
    setFilled(null);
    setFilled(await post("/api/fill", { url, values }));
  });

  const edit = (i, change) => setAnswers(answers.map((a, j) => (j === i ? { ...a, ...change } : a)));

  return (
    <main>
      <h1>Job Application Assistant</h1>

      <section>
        <h2>1. Resume and job</h2>
        <textarea rows="8" placeholder="Paste your resume text" value={resume}
          onChange={(e) => { setResume(e.target.value); reset(); }} />
        <textarea rows="8" placeholder="Paste the job description" value={job}
          onChange={(e) => { setJob(e.target.value); reset(); }} />
        <button onClick={analyze} disabled={!!busy || !resume.trim() || !job.trim()}>Match</button>
      </section>

      {report && (
        <section>
          <h2>{report.title} {report.company && `at ${report.company}`}: {report.score}% match</h2>
          <table>
            <thead><tr><th>Requirement</th><th>Status</th><th>Evidence from resume</th></tr></thead>
            <tbody>
              {report.results.map((r, i) => (
                <tr key={i}>
                  <td>{r.skill} <small>({r.type})</small></td>
                  <td className={r.status}>{r.status}</td>
                  <td>{r.evidence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section>
        <h2>2. Answers</h2>
        <label>Questions (one per line)
          <textarea rows="3" value={questions} onChange={(e) => setQuestions(e.target.value)} />
        </label>
        <button onClick={draft} disabled={!!busy || !resume.trim() || !job.trim() || !questions.trim()}>Draft answers</button>
        {answers.map((a, i) => (
          <div key={i}>
            <label>{a.question}
              <textarea rows="4" value={a.answer} placeholder="Not in your resume. Write this yourself."
                onChange={(e) => edit(i, { answer: e.target.value, approved: false })} />
            </label>
            <label className="check">
              <input type="checkbox" checked={a.approved} onChange={(e) => edit(i, { approved: e.target.checked })} />
              Approve
            </label>
          </div>
        ))}
      </section>

      <section>
        <h2>3. Fill the form</h2>
        {Object.keys(profile).map((key) => (
          <label key={key}>{key}
            <input value={profile[key]} onChange={(e) => setProfile({ ...profile, [key]: e.target.value })} />
          </label>
        ))}
        <label>Application form URL
          <input value={url} onChange={(e) => setUrl(e.target.value)} />
        </label>
        <button onClick={fill} disabled={!!busy || !url.trim() || !Object.keys(values).length}>Fill form</button>
        {filled && (
          <p>
            Filled: {filled.filled.map((f) => f.label).join(", ") || "nothing"}.{" "}
            {filled.skipped.length > 0 && `Left empty: ${filled.skipped.join(", ")}. `}
            <strong>Review the browser window and submit it yourself.</strong>
          </p>
        )}
      </section>

      <p role="status" className="status">{busy}{error && <span className="missing">{error}</span>}</p>
    </main>
  );
}
