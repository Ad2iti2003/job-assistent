import { useEffect, useState } from "react";
import AuthScreen from "./AuthScreen.jsx";
import AutoPilotSection from "./AutoPilotSection.jsx";
import Chatbot from "./Chatbot.jsx";
import {
  IconBolt,
  IconBrand,
  IconBriefcase,
  IconCheck,
  IconExternal,
  IconFile,
  IconSearch,
  IconSparkle,
  IconUpload,
  IconUser,
} from "./icons.jsx";
import JobsSection from "./JobsSection.jsx";
import ProfileSection from "./ProfileSection.jsx";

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
  const [authState, setAuthState] = useState("checking"); // "checking" | "guest" | "ready"
  const [user, setUser] = useState(null);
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
  const [localMatch, setLocalMatch] = useState(null);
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

  const clearUserData = () => {
    setProfile(structuredClone(EMPTY_PROFILE));
    setDocs({});
    setSavedJobs([]);
    setCompanies([]);
    setCompanyCategories([]);
    setSearchResults([]);
    setPortals([]);
    setJobWarnings([]);
    setResume("");
    setResumeFile("");
    setJob("");
    setReport(null);
    setLocalMatch(null);
    setAnswers([]);
    setFilled(null);
    setBrowserOpen(false);
    setNotice("");
    setError("");
  };

  async function reqJson(path, options = {}) {
    const res = await fetch(path, options);
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && !path.startsWith("/api/auth/")) {
      clearUserData();
      setUser(null);
      setAuthState("guest");
      throw new Error(data.error || "Session expired. Please sign in again.");
    }
    if (!res.ok) throw new Error(data.error || "Server is not responding.");
    return data;
  }

  const post = (path, body) => reqJson(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  useEffect(() => {
    fetch("/api/auth/me")
      .then(async (res) => {
        if (!res.ok) {
          setAuthState("guest");
          return;
        }
        const data = await res.json();
        setUser(data.user);
        setAuthState("ready");
      })
      .catch(() => setAuthState("guest"));
  }, []);

  useEffect(() => {
    if (authState !== "ready" || !user) return;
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
  }, [authState, user]);

  const handleAuthenticated = (authedUser) => {
    clearUserData();
    setUser(authedUser);
    setAuthState("ready");
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    clearUserData();
    setUser(null);
    setAuthState("guest");
  };

  const reset = () => { setReport(null); setLocalMatch(null); setAnswers([]); setFilled(null); };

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
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const analyze = () => run("Analyzing…", async () => setReport(await post("/api/analyze", { resume, job })));

  const quickLocalMatch = () => run("Scoring locally (sentence-transformers)…", async () => {
    setLocalMatch(await post("/api/auto/match-score", { resume, job }));
  });

  const draft = () => run("Drafting…", async () => {
    const list = questions.split("\n").map((q) => q.trim()).filter(Boolean);
    const data = await post("/api/answers", { resume, job, questions: list });
    setAnswers(data.answers.map((a) => ({ ...a, approved: false })));
  });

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
  const unappliedCount = savedJobs.filter((j) => j.status !== "applied").length;

  const metCount = report ? report.results.filter((r) => r.status === "met").length : 0;
  const partialCount = report ? report.results.filter((r) => r.status === "partial").length : 0;
  const missingCount = report ? report.results.filter((r) => r.status === "missing").length : 0;

  if (authState === "checking") {
    return (
      <div className="auth-shell">
        <div className="hint" style={{ fontSize: "0.95rem", fontWeight: 600 }}>Loading JobPilot…</div>
      </div>
    );
  }

  if (authState !== "ready" || !user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand" onClick={() => setTab("apply")} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setTab("apply")}>
            <span className="brand-mark"><IconBrand size={20} /></span>
            <span className="brand-text">JOBPILOT</span>
          </div>

          <nav className="topnav" aria-label="Primary navigation">
            <button type="button" className={`nav-tab ${tab === "jobs" ? "active" : ""}`} onClick={() => setTab("jobs")}>
              <IconSearch size={15} />
              <span>Find Jobs</span>
              {unappliedCount > 0 && <span className="nav-count">{unappliedCount}</span>}
            </button>
            <button type="button" className={`nav-tab ${tab === "apply" ? "active" : ""}`} onClick={() => setTab("apply")}>
              <IconSparkle size={15} />
              <span>Match &amp; Apply</span>
            </button>
            <button type="button" className={`nav-tab ${tab === "profile" ? "active" : ""}`} onClick={() => setTab("profile")}>
              <IconUser size={15} />
              <span>Profile &amp; Docs</span>
              <span className="nav-count">{savedDocCount}/7</span>
            </button>
            <button type="button" className={`nav-tab ${tab === "auto" ? "active" : ""}`} onClick={() => setTab("auto")}>
              <IconBolt size={15} />
              <span>Auto-Pilot</span>
            </button>
          </nav>

          <div className="topbar-meta">
            <button type="button" className="meta-pill" onClick={() => setTab("profile")} title="Saved local profile fields">
              <IconFile size={14} />
              <span>{savedFieldCount} fields</span>
            </button>
            <button type="button" className="meta-icon-btn" onClick={() => setTab("jobs")} title="Tracked unapplied jobs" aria-label="Tracked unapplied jobs">
              <IconBriefcase size={15} />
              {unappliedCount > 0 && <span className="meta-dot" />}
            </button>
            <button type="button" className="meta-pill" onClick={() => setTab("profile")} title={user.email}>
              <IconUser size={14} />
              <span>{user.name.split(/\s+/)[0]}</span>
            </button>
            <button type="button" className="outline sm" onClick={handleLogout}>
              Sign out
            </button>
          </div>
        </div>
      </header>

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

      {tab === "auto" && (
        <main className="page-main">
          <AutoPilotSection
            busy={busy}
            onRunTask={run}
            onUseJob={useJobInMatcher}
            onSaveJob={saveJob}
          />
        </main>
      )}

      {tab === "profile" && (
        <main className="page-main">
          <ProfileSection
            profile={profile}
            setProfile={setProfile}
            docs={docs}
            busy={busy}
            savedFieldCount={savedFieldCount}
            onSave={saveProfile}
            onUploadDoc={uploadDoc}
            onDeleteDoc={deleteDoc}
          />
        </main>
      )}

      {tab === "apply" && (
        <main className="page-main">
          <div className="page-header">
            <div>
              <div className="page-kicker"><IconSparkle size={13} /> Evidence-Backed AI Workspace</div>
              <h1 className="page-title">Match Your Resume &amp; Apply</h1>
              <p className="page-subtitle">Upload your resume, analyze requirements with verified quotes, draft approved answers, and review every field before submitting.</p>
            </div>
            <div className="actions">
              <button type="button" className="outline sm" onClick={() => setTab("jobs")}>
                <IconSearch size={14} /> Browse Live Jobs
              </button>
              <button type="button" className="secondary sm" onClick={() => setTab("profile")}>
                <IconUser size={14} /> {savedFieldCount} Saved Fields
              </button>
            </div>
          </div>

          <div className="workspace-content">
            <section className="card">
              <div className="panel-head">
                <div className="panel-title-wrap">
                  <span className="step-badge">1</span>
                  <div>
                    <h2>Resume &amp; Job Description</h2>
                    <div className="hint">Quotes are checked word-for-word against your resume to prevent hallucinations.</div>
                  </div>
                </div>
                {resumeFile && <span className="badge green"><IconCheck size={12} /> {resumeFile}</span>}
              </div>

              <label className={`dropzone ${resumeFile ? "uploaded" : ""}`}>
                <input type="file" accept=".pdf,.docx,.txt,.md" disabled={!!busy} onChange={uploadResume} />
                <div className="dropzone-info">
                  <span className="dropzone-icon">
                    {resumeFile ? <IconCheck size={20} /> : <IconUpload size={20} />}
                  </span>
                  <div>
                    <div className="dropzone-title">
                      {resumeFile ? `Uploaded: ${resumeFile}` : "Upload your resume (PDF, DOCX, TXT, or MD)"}
                    </div>
                    <div className="dropzone-sub">
                      {resumeFile
                        ? `${resume.length.toLocaleString()} characters extracted • Saved to local vault • Click to replace`
                        : "Stored locally on your machine — click to browse or drop a file here"}
                    </div>
                  </div>
                </div>
                <span className="badge lavender">{resumeFile ? "Replace file" : "Browse file"}</span>
              </label>

              <label>
                <span>Job Description</span>
                <textarea
                  rows="7"
                  placeholder="Paste the full job description here (apply links are detected automatically)…"
                  value={job}
                  onChange={(e) => {
                    const next = e.target.value;
                    setJob(next);
                    const detected = findApplyUrl(next);
                    if (detected) setUrl(detected);
                    reset();
                  }}
                />
              </label>

              <div className="actions">
                <button type="button" onClick={analyze} disabled={!!busy || !resume.trim() || !job.trim()}>
                  <IconSparkle size={15} /> Match (AI Evidence Report)
                </button>
                <button type="button" className="secondary" onClick={quickLocalMatch} disabled={!!busy || !job.trim()}>
                  <IconBolt size={15} /> Quick Local Match (0 tokens)
                </button>
                {localMatch && (
                  <span className="badge green">
                    Local semantic score: {localMatch.score}% ({localMatch.modelUsed})
                  </span>
                )}
              </div>
            </section>

            {report && (
              <>
                <div className="score-hero">
                  <div className="score-hero-left">
                    <div className="score-ring" style={{ "--pct": report.score }}>
                      <div className="score-ring-inner">{report.score}%</div>
                    </div>
                    <div>
                      <div className="badge" style={{ background: "rgba(255,255,255,0.2)", color: "#fff", marginBottom: 6 }}>
                        DETERMINISTIC WEIGHTED MATCH
                      </div>
                      <h2>{report.title || "Role Analysis"}{report.company ? ` at ${report.company}` : ""}</h2>
                      <div className="hint">Must-have requirements are weighted 2× over nice-to-have skills.</div>
                    </div>
                  </div>
                  <div className="score-stats">
                    <div className="score-stat">
                      <strong>{metCount}</strong>
                      <span>Met</span>
                    </div>
                    <div className="score-stat">
                      <strong>{partialCount}</strong>
                      <span>Partial</span>
                    </div>
                    <div className="score-stat">
                      <strong>{missingCount}</strong>
                      <span>Missing</span>
                    </div>
                  </div>
                </div>

                <section className="card">
                  <div className="panel-head">
                    <h2>Requirement Evidence Matrix</h2>
                    <span className="badge lavender">{report.results.length} requirements checked</span>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Requirement</th>
                          <th>Priority</th>
                          <th>Status</th>
                          <th>Verified Resume Evidence</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.results.map((r, i) => (
                          <tr key={i}>
                            <td><strong>{r.skill}</strong></td>
                            <td>
                              <span className={`badge ${r.type === "must" ? "lavender" : "sky"}`}>
                                {r.type === "must" ? "Must-have" : "Nice-to-have"}
                              </span>
                            </td>
                            <td>
                              <span className={`badge ${r.status === "met" ? "green" : r.status === "partial" ? "amber" : "rose"}`}>
                                {r.status}
                              </span>
                            </td>
                            <td>{r.evidence || <span className="hint">No matching quote found in resume</span>}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            )}

            <section className="card">
              <div className="panel-head">
                <div className="panel-title-wrap">
                  <span className="step-badge">2</span>
                  <div>
                    <h2>Draft Application Answers</h2>
                    <div className="hint">Strictly grounded in resume facts (≤100 words). Approve only what you want used.</div>
                  </div>
                </div>
              </div>

              <label>
                <span>Application questions (one per line)</span>
                <textarea rows="3" value={questions} onChange={(e) => setQuestions(e.target.value)} />
              </label>

              <div className="actions">
                <button type="button" onClick={draft} disabled={!!busy || !resume.trim() || !job.trim() || !questions.trim()}>
                  <IconSparkle size={15} /> Draft Answers
                </button>
              </div>

              {answers.length > 0 && (
                <div className="docs-list">
                  {answers.map((a, i) => (
                    <div key={i} className={`answer-card ${a.approved ? "approved" : ""}`}>
                      <div className="panel-head">
                        <strong style={{ fontSize: "0.88rem" }}>{a.question}</strong>
                        <span className={`badge ${a.approved ? "green" : "amber"}`}>
                          {a.approved ? "Approved" : "Review needed"}
                        </span>
                      </div>
                      <textarea
                        rows="3"
                        value={a.answer}
                        placeholder="Not found in your resume — write this answer yourself."
                        onChange={(e) => edit(i, { answer: e.target.value, approved: false })}
                      />
                      <label className="check">
                        <input type="checkbox" checked={a.approved} onChange={(e) => edit(i, { approved: e.target.checked })} />
                        Approve this answer for form filling
                      </label>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="card">
              <div className="panel-head">
                <div className="panel-title-wrap">
                  <span className="step-badge">3</span>
                  <div>
                    <h2>Fill Application Form</h2>
                    <div className="hint">Review everything inside the opened browser window before submitting.</div>
                  </div>
                </div>
                <button type="button" className="secondary sm" onClick={() => setTab("profile")}>
                  Edit Profile &amp; Docs
                </button>
              </div>

              <div className="banner">
                <span>
                  Using <strong>{savedFieldCount}</strong> saved profile fields &amp; <strong>{savedDocCount}</strong> saved documents from your local vault.
                </span>
                <span className="badge lavender">Demo ready</span>
              </div>

              <div className="grid-3">
                <label>
                  <span>Full name</span>
                  <input value={profile.personal.fullName} onChange={(e) => setProfile({ ...profile, personal: { ...profile.personal, fullName: e.target.value } })} />
                </label>
                <label>
                  <span>Email</span>
                  <input value={profile.personal.email} onChange={(e) => setProfile({ ...profile, personal: { ...profile.personal, email: e.target.value } })} />
                </label>
                <label>
                  <span>Phone</span>
                  <input value={profile.personal.phone} onChange={(e) => setProfile({ ...profile, personal: { ...profile.personal, phone: e.target.value } })} />
                </label>
              </div>

              <label>
                <span>Application form URL</span>
                <input value={url} onChange={(e) => setUrl(e.target.value)} />
              </label>

              <div className="grid-2">
                <label className="check">
                  <input type="checkbox" checked={attachDocs} onChange={(e) => setAttachDocs(e.target.checked)} />
                  Auto-attach matching saved documents
                </label>
                <label className="check">
                  <input type="checkbox" checked={autoSubmit} onChange={(e) => setAutoSubmit(e.target.checked)} />
                  Auto-submit when safe (pauses on logins/CAPTCHAs)
                </label>
              </div>

              <div className="actions">
                <button type="button" className="secondary" onClick={openBrowser} disabled={!!busy || !url.trim()}>
                  <IconExternal size={15} /> Open URL
                </button>
                <button type="button" onClick={fillOpen} disabled={!!busy || !browserOpen || (savedFieldCount === 0 && !Object.keys(extraValues).length)}>
                  {autoSubmit ? "Fill Open Page & Submit" : "Fill Open Page"}
                </button>
                <button type="button" onClick={fill} disabled={!!busy || !url.trim() || (savedFieldCount === 0 && !Object.keys(extraValues).length)}>
                  {autoSubmit ? "Fill & Submit" : "Fill Form"}
                </button>
                <button type="button" className="outline" onClick={markCurrentApplied} disabled={!!busy || !url.trim()}>
                  <IconCheck size={15} /> Mark Applied
                </button>
              </div>

              <small className="hint">
                For job portals (Workday, Nokia, etc.): click <strong>Open URL</strong>, navigate to <strong>Apply Now</strong> or sign in inside the browser window, then click <strong>Fill Open Page</strong>.
              </small>

              {filled && (
                <p className="fill-summary">
                  <strong>Filled:</strong> {filled.filled.map((f) => f.label).join(", ") || "nothing"}.{" "}
                  {filled.attached?.length > 0 && <><strong>Attached:</strong> {filled.attached.map((a) => `${a.filename} → ${a.label}`).join(", ")}. </>}
                  {filled.skipped.length > 0 && <><strong>Left empty:</strong> {filled.skipped.join(", ")}. </>}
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
          </div>
        </main>
      )}

      <p role="status" className="status">
        {busy}
        {notice && <span className="met">{notice}</span>}
        {error && <span className="missing">{error}</span>}
      </p>

      <Chatbot tab={tab} report={report} resumeFile={resumeFile} url={url} onNavigate={setTab} />
    </div>
  );
}
