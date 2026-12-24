import { useEffect, useState } from "react";
import Chatbot from "./Chatbot.jsx";
import JobsSection from "./JobsSection.jsx";
import ProfileSection from "./ProfileSection.jsx";

async function reqJson(path, options = {}) {
  const res = await fetch(path, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Server is not responding.");
  return data;
}

const post = (path, body) => reqJson(path, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

function findApplyUrl(jobText) {
  const applyMatch = jobText.match(/apply(?:\s+link|\s+url|\s+here)?\s*[:\-]?\s*(https?:\/\/\S+)/i);
  const url = applyMatch?.[1] || jobText.match(/https?:\/\/\S+/i)?.[0] || "";
  return url.replace(/[),.;]+$/, "");
}

const EMPTY_PROFILE = {
  personal: { fullName: "", firstName: "", middleName: "", lastName: "", email: "", phone: "", alternatePhone: "", dateOfBirth: "", gender: "", category: "", nationality: "Indian", fatherName: "", motherName: "", aadhaarLast4: "" },
  presentAddress: { careOf: "", addressLine1: "", addressLine2: "", apartment: "", district: "", city: "", state: "", postalCode: "", country: "India" },
  sameAsPresent: true,
  permanentAddress: { careOf: "", addressLine1: "", addressLine2: "", apartment: "", district: "", city: "", state: "", postalCode: "", country: "India" },
  education: {
    class10: { school: "", board: "", year: "", percentage: "" },
    class12: { school: "", board: "", year: "", percentage: "" },
    graduation: { degree: "", major: "", school: "", university: "", startMonth: "", startYear: "", endMonth: "", endYear: "", percentage: "" },
  },
  career: { experienceLevel: "fresher", title: "", currentCompany: "", experienceYears: "0", skills: "", summary: "", link1: "", linkedin: "", github: "", portfolio: "" },
};

function countSavedFields(profile) {
  let count = 0;
  const walk = (obj) => {
    for (const [k, v] of Object.entries(obj || {})) {
      if (k === "aadhaarLast4" || k === "sameAsPresent") continue;
      if (typeof v === "string" && v.trim()) count++;
      else if (v && typeof v === "object") walk(v);
    }
  };
  walk(profile);
  return count;
}

export default function App() {
  const [tab, setTab] = useState("apply");
  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [docs, setDocs] = useState({});
  const [savedJobs, setSavedJobs] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [companyCategories, setCompanyCategories] = useState([]);
  const [searchResults, setSearchResults] = useState([]);
  const [portals, setPortals] = useState([]);
  const [jobWarnings, setJobWarnings] = useState([]);

  const [resume, setResume] = useState("");
  const [resumeFile, setResumeFile] = useState("");
  const [job, setJob] = useState("");
  const [report, setReport] = useState(null);
  const [questions, setQuestions] = useState("Why do you want this role?");
  const [answers, setAnswers] = useState([]);
  const [url, setUrl] = useState("http://localhost:5001/demo-form");
  const [autoSubmit, setAutoSubmit] = useState(false);
  const [attachDocs, setAttachDocs] = useState(true);
  const [browserOpen, setBrowserOpen] = useState(false);
  const [filled, setFilled] = useState(null);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function run(label, task, successMsg = "") {
    setBusy(label);
    setError("");
    setNotice("");
    try {
      await task();
      if (successMsg) setNotice(successMsg);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  useEffect(() => {
    Promise.all([
      reqJson("/api/profile").catch(() => null),
      reqJson("/api/docs").catch(() => null),
      reqJson("/api/jobs").catch(() => null),
      reqJson("/api/companies").catch(() => null),
    ]).then(([p, d, j, c]) => {
      if (p?.profile) setProfile(p.profile);
      if (d?.docs) setDocs(d.docs);
      if (j?.jobs) setSavedJobs(j.jobs);
      if (c?.companies) setCompanies(c.companies);
      if (c?.categories) setCompanyCategories(c.categories);
    });
  }, []);

  const reset = () => { setReport(null); setAnswers([]); setFilled(null); };

  const uploadResume = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setResume("");
    setResumeFile("");
    reset();
    run("Reading resume…", async () => {
      const data = await reqJson("/api/resume", {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "X-File-Name": encodeURIComponent(file.name),
        },
        body: file,
      });
      setResume(data.text);
      setResumeFile(data.filename || file.name);
      if (data.savedProfile) setProfile(data.savedProfile);
      if (data.doc) setDocs((prev) => ({ ...prev, resume: data.doc }));
    }, "Resume saved to your local vault.");
  };

  const saveProfile = () => run("Saving profile…", async () => {
    const data = await reqJson("/api/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profile),
    });
    setProfile(data.profile);
  }, "Profile saved locally.");

  const uploadDoc = (type, file) => run(`Uploading ${file.name}…`, async () => {
    const data = await reqJson(`/api/docs/${type}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/octet-stream",
        "X-File-Name": encodeURIComponent(file.name),
      },
      body: file,
    });
    setDocs(data.docs);
  }, "Document saved locally.");

  const deleteDoc = (type) => run("Removing document…", async () => {
    const data = await reqJson(`/api/docs/${type}`, { method: "DELETE" });
    setDocs(data.docs);
  });

  const searchJobs = ({ q, category, country, city, platform, board, experienceLevel, experienceYears }) => run("Searching jobs…", async () => {
    const params = new URLSearchParams({
      q,
      category,
      country,
      city: city || "",
      platform,
      board,
      experienceLevel: experienceLevel || "any",
      experienceYears: experienceYears || "",
    });
    const data = await reqJson(`/api/search-jobs?${params.toString()}`);
    setSearchResults(data.jobs || []);
    setPortals(data.portals || []);
    setJobWarnings(data.warnings || []);
  });

  const saveJob = (item) => run("Saving job…", async () => {
    const data = await post("/api/jobs", item);
    setSavedJobs(data.jobs);
    setSearchResults((prev) => prev.map((j) => (j.url && j.url === item.url ? { ...j, status: data.job.status, trackedId: data.job.id } : j)));
  });

  const toggleApplied = (item) => run("Updating status…", async () => {
    const nextStatus = item.status === "applied" ? "not_applied" : "applied";
    const data = await reqJson(`/api/jobs/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    setSavedJobs(data.jobs);
    setSearchResults((prev) => prev.map((j) => (j.url && j.url === item.url ? { ...j, status: nextStatus } : j)));
  });

  const deleteJob = (id) => run("Deleting job…", async () => {
    const data = await reqJson(`/api/jobs/${id}`, { method: "DELETE" });
    setSavedJobs(data.jobs);
  });

  const useJobInMatcher = (item) => {
    if (item.url) setUrl(item.url);
    setJob([item.title, item.company, item.location, item.description || "", item.url ? `Apply Link: ${item.url}` : ""].filter(Boolean).join("\n"));
    reset();
    setTab("apply");
  };

  const analyze = () => run("Analyzing…", async () => setReport(await post("/api/analyze", { resume, job })));

  const draft = () => run("Drafting…", async () => {
    const list = questions.split("\n").map((q) => q.trim()).filter(Boolean);
    const data = await post("/api/answers", { resume, job, questions: list });
    setAnswers(data.answers.map((a) => ({ ...a, approved: false })));
  });

  // Extra approved answer values from this session (backend automatically merges all saved profile fields).
  const extraValues = Object.fromEntries(
    answers.filter((a) => a.approved && a.answer.trim()).map((a) => [a.question, a.answer])
  );

  const openBrowser = () => run("Opening page…", async () => {
    setFilled(null);
    await post("/api/open", { url });
    setBrowserOpen(true);
  });

  const fillOpen = () => run(autoSubmit ? "Filling open page and submitting…" : "Filling open page…", async () => {
    setFilled(null);
    setFilled(await post("/api/fill-open", { values: extraValues, autoSubmit, attachDocs }));
  });

  const fill = () => run(autoSubmit ? "Filling and submitting…" : "Filling…", async () => {
    setFilled(null);
    setFilled(await post("/api/fill", { url, values: extraValues, autoSubmit, attachDocs }));
    setBrowserOpen(true);
  });

  const markCurrentApplied = () => {
    if (!url.trim()) return;
    saveJob({
      title: report?.title || url,
      company: report?.company || "",
      category: /gov\.in|nic\.in|ibps|upsc|ssc|rrb/i.test(url) ? "government" : "private",
      source: "matcher",
      url,
      status: "applied",
    });
  };

  const edit = (i, change) => setAnswers(answers.map((a, j) => (j === i ? { ...a, ...change } : a)));
  const savedFieldCount = countSavedFields(profile);
  const savedDocCount = Object.keys(docs).length;

  return (
    <main>
      <h1>Job Application Assistant</h1>

      <nav className="tabs">
        <button className={tab === "apply" ? "" : "secondary"} onClick={() => setTab("apply")}>Match &amp; Apply</button>
        <button className={tab === "profile" ? "" : "secondary"} onClick={() => setTab("profile")}>
          My Profile &amp; Docs ({savedFieldCount} fields, {savedDocCount} docs)
        </button>
        <button className={tab === "jobs" ? "" : "secondary"} onClick={() => setTab("jobs")}>
          Find &amp; Track Jobs ({savedJobs.filter((j) => j.status !== "applied").length} unapplied)
        </button>
      </nav>

      {tab === "profile" && (
        <ProfileSection
          profile={profile}
          setProfile={setProfile}
          docs={docs}
          busy={busy}
          onSave={saveProfile}
          onUploadDoc={uploadDoc}
          onDeleteDoc={deleteDoc}
        />
      )}

      {tab === "jobs" && (
        <JobsSection
          profileCareer={profile.career}
          companies={companies}
          companyCategories={companyCategories}
          savedJobs={savedJobs}
          searchResults={searchResults}
          portals={portals}
          warnings={jobWarnings}
          busy={busy}
          onSearch={searchJobs}
          onSaveJob={saveJob}
          onToggleApplied={toggleApplied}
          onDeleteJob={deleteJob}
          onUseJob={useJobInMatcher}
        />
      )}

      {tab === "apply" && (
        <>
          <section>
            <h2>1. Resume and job</h2>
            <label className="upload">
              <span>Upload your resume <small>(PDF, DOCX, or TXT)</small></span>
              <input type="file" accept=".pdf,.docx,.txt,.md" disabled={!!busy} onChange={uploadResume} />
              {resumeFile && <small className="met">Uploaded: {resumeFile} ({resume.length.toLocaleString()} characters)</small>}
            </label>
            <textarea rows="7" placeholder="Paste the job description" value={job}
              onChange={(e) => {
                const next = e.target.value;
                setJob(next);
                const detected = findApplyUrl(next);
                if (detected) setUrl(detected);
                reset();
              }} />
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
            <div className="banner">
              <span>
                Using <strong>{savedFieldCount}</strong> saved profile fields &amp; <strong>{savedDocCount}</strong> saved documents.
              </span>
              <button className="secondary" onClick={() => setTab("profile")}>Edit Profile &amp; Docs</button>
            </div>
            <div className="grid-3">
              <label>Full name
                <input value={profile.personal.fullName} onChange={(e) => setProfile({ ...profile, personal: { ...profile.personal, fullName: e.target.value } })} />
              </label>
              <label>Email
                <input value={profile.personal.email} onChange={(e) => setProfile({ ...profile, personal: { ...profile.personal, email: e.target.value } })} />
              </label>
              <label>Phone
                <input value={profile.personal.phone} onChange={(e) => setProfile({ ...profile, personal: { ...profile.personal, phone: e.target.value } })} />
              </label>
            </div>
            <label>Application form URL
              <input value={url} onChange={(e) => setUrl(e.target.value)} />
            </label>
            <label className="check">
              <input type="checkbox" checked={attachDocs} onChange={(e) => setAttachDocs(e.target.checked)} />
              Auto-attach matching saved documents (resume, photo, signature, marksheets, Aadhaar)
            </label>
            <label className="check">
              <input type="checkbox" checked={autoSubmit} onChange={(e) => setAutoSubmit(e.target.checked)} />
              Auto-submit after filling <small>(only when no login, CAPTCHA, or unfilled required field blocks submission)</small>
            </label>
            <div className="actions">
              <button className="secondary" onClick={openBrowser} disabled={!!busy || !url.trim()}>Open URL</button>
              <button onClick={fillOpen} disabled={!!busy || !browserOpen || (savedFieldCount === 0 && !Object.keys(extraValues).length)}>
                {autoSubmit ? "Fill open page & submit" : "Fill open page"}
              </button>
              <button onClick={fill} disabled={!!busy || !url.trim() || (savedFieldCount === 0 && !Object.keys(extraValues).length)}>
                {autoSubmit ? "Fill and submit" : "Fill form"}
              </button>
              <button className="secondary" onClick={markCurrentApplied} disabled={!!busy || !url.trim()}>Mark job Applied</button>
            </div>
            <small className="hint">
              For job portals (like Nokia or Workday): click <strong>Open URL</strong>, click <strong>Apply Now</strong> / sign in inside the browser window, then click <strong>Fill open page</strong>.
            </small>
            {filled && (
              <p>
                Filled: {filled.filled.map((f) => f.label).join(", ") || "nothing"}.{" "}
                {filled.attached?.length > 0 && `Attached: ${filled.attached.map((a) => `${a.filename} -> ${a.label}`).join(", ")}. `}
                {filled.skipped.length > 0 && `Left empty: ${filled.skipped.join(", ")}. `}
                {filled.submitted ? (
                  <strong className="met">{filled.submitMessage}</strong>
                ) : filled.submitMessage ? (
                  <strong className="missing">{filled.submitMessage}</strong>
                ) : (
                  <strong>Review the browser window and submit it yourself.</strong>
                )}
              </p>
            )}
          </section>
        </>
      )}

      <p role="status" className="status">
        {busy}
        {notice && <span className="met">{notice}</span>}
        {error && <span className="missing">{error}</span>}
      </p>

      <Chatbot tab={tab} report={report} resumeFile={resumeFile} url={url} onNavigate={setTab} />
    </main>
  );
}
