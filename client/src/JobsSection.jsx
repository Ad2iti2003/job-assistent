import { useState } from "react";

const ATS_PLATFORMS = new Set(["greenhouse", "lever", "ashby", "smartrecruiters", "workable"]);

const ATS_PLACEHOLDERS = {
  greenhouse: "e.g. stripe, airbnb, datadog, coinbase",
  lever: "e.g. cred",
  ashby: "e.g. linear, ramp",
  smartrecruiters: "e.g. BoschGroup",
  workable: "e.g. postman",
};

export default function JobsSection({
  profileCareer,
  savedJobs,
  searchResults,
  portals,
  warnings,
  busy,
  onSearch,
  onSaveJob,
  onToggleApplied,
  onDeleteJob,
  onUseJob,
}) {
  const [query, setQuery] = useState("software engineer");
  const [category, setCategory] = useState("all");
  const [country, setCountry] = useState("india");
  const [experienceLevel, setExperienceLevel] = useState(profileCareer?.experienceLevel || "any");
  const [experienceYears, setExperienceYears] = useState(profileCareer?.experienceYears || "");
  const [platform, setPlatform] = useState("all");
  const [board, setBoard] = useState("");
  const [hideApplied, setHideApplied] = useState(true);
  const [trackerFilter, setTrackerFilter] = useState("not_applied");
  const [manual, setManual] = useState({ title: "", company: "", category: "government", url: "" });

  const visibleResults = searchResults.filter((j) => !hideApplied || j.status !== "applied");
  const visibleTracked = savedJobs.filter((j) => trackerFilter === "all" || j.status === trackerFilter);

  const addManual = () => {
    if (!manual.title.trim()) return;
    onSaveJob({ ...manual, source: "manual", status: "not_applied" });
    setManual({ title: "", company: "", category: "government", url: "" });
  };

  return (
    <>
      <section>
        <h2>Search Private &amp; Government Jobs</h2>
        <div className="grid-3">
          <label>Role / keyword
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. engineer, developer, ssc, clerk" />
          </label>
          <label>Country
            <select value={country} onChange={(e) => setCountry(e.target.value)}>
              <option value="india">India</option>
              <option value="all">All Countries</option>
              <option value="us">United States</option>
              <option value="uk">United Kingdom</option>
              <option value="canada">Canada</option>
              <option value="germany">Germany</option>
              <option value="singapore">Singapore</option>
              <option value="australia">Australia</option>
              <option value="remote">Remote / Worldwide</option>
            </select>
          </label>
          <label>Category
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="all">All (Private + Government)</option>
              <option value="private">Private</option>
              <option value="government">Government</option>
            </select>
          </label>
          <label>Experience
            <select value={experienceLevel} onChange={(e) => setExperienceLevel(e.target.value)}>
              <option value="any">Any experience</option>
              <option value="fresher">Fresher (0 years)</option>
              <option value="experienced">Experienced</option>
            </select>
          </label>
          {experienceLevel === "experienced" && (
            <label>How many years?
              <input
                type="number"
                min="0"
                step="0.5"
                value={experienceYears}
                onChange={(e) => setExperienceYears(e.target.value)}
                placeholder="e.g. 2"
              />
            </label>
          )}
          <label>Platform / API
            <select value={platform} onChange={(e) => setPlatform(e.target.value)}>
              <option value="all">All Platforms (ATS + Feeds + Govt)</option>
              <option value="greenhouse">Greenhouse (API)</option>
              <option value="lever">Lever (API)</option>
              <option value="ashby">Ashby (API)</option>
              <option value="smartrecruiters">SmartRecruiters (API)</option>
              <option value="workable">Workable (API)</option>
              <option value="remotive">Remotive (API)</option>
              <option value="arbeitnow">Arbeitnow (API)</option>
              <option value="indgovtjobs">IndGovtJobs (Govt RSS)</option>
              <option value="sarkarimap">SarkariMap (Govt RSS)</option>
              <option value="twitter">X / Twitter (API token optional)</option>
              <option value="linkedin">LinkedIn (filtered link)</option>
              <option value="naukri">Naukri (filtered link)</option>
            </select>
          </label>
          {ATS_PLATFORMS.has(platform) && (
            <label>Company board slug (optional)
              <input value={board} onChange={(e) => setBoard(e.target.value)} placeholder={ATS_PLACEHOLDERS[platform]} />
            </label>
          )}
          <div className="align-end">
            <button onClick={() => onSearch({ q: query, category, country, platform, board, experienceLevel, experienceYears })} disabled={!!busy}>Search jobs</button>
          </div>
        </div>
        <label className="check">
          <input type="checkbox" checked={hideApplied} onChange={(e) => setHideApplied(e.target.checked)} />
          Hide jobs I already marked as Applied
        </label>
        {warnings.map((w, i) => (
          <small key={i} className="partial">{w}</small>
        ))}

        {portals.length > 0 && (
          <div>
            <h3>Official Portals ({category === "all" ? "Government + Private" : category})</h3>
            <div className="portals">
              {portals.map((p) => (
                <a key={p.url} href={p.url} target="_blank" rel="noreferrer" className={`portal-link ${p.category}`}>
                  {p.name} <small>({p.category === "government" ? "Govt" : "Private"})</small>
                </a>
              ))}
            </div>
          </div>
        )}

        {visibleResults.length > 0 && (
          <div className="jobs-list">
            <h3>Live Public Listings ({visibleResults.length})</h3>
            {visibleResults.map((job) => (
              <div key={job.url || job.title} className="job-card">
                <div className="job-head">
                  <div>
                    <strong>{job.title}</strong>
                    <div className="hint">{[job.company, job.location, job.source, job.postedAt?.slice(0, 10)].filter(Boolean).join(" • ")}</div>
                  </div>
                  <span className={`badge ${job.status === "applied" ? "met" : "partial"}`}>
                    {job.status === "applied" ? "Applied" : "Not applied"}
                  </span>
                </div>
                {job.description && <p className="job-desc">{job.description}…</p>}
                <div className="actions">
                  <button onClick={() => onUseJob(job)}>Use in Matcher</button>
                  <button className="secondary" onClick={() => onSaveJob({ ...job, status: job.status === "applied" ? "not_applied" : "applied" })}>
                    {job.status === "applied" ? "Mark Not applied" : "Mark Applied"}
                  </button>
                  {job.url && <a href={job.url} target="_blank" rel="noreferrer" className="btn-link">Open posting</a>}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2>My Job Tracker (Not Applied vs Applied)</h2>
        <div className="grid-2">
          <label>Job Title
            <input value={manual.title} onChange={(e) => setManual({ ...manual, title: e.target.value })} placeholder="e.g. SSC CGL / Applied R&D Engineer" />
          </label>
          <label>Organization / Company
            <input value={manual.company} onChange={(e) => setManual({ ...manual, company: e.target.value })} placeholder="e.g. SSC / Nokia" />
          </label>
          <label>Type
            <select value={manual.category} onChange={(e) => setManual({ ...manual, category: e.target.value })}>
              <option value="government">Government</option>
              <option value="private">Private</option>
            </select>
          </label>
          <label>Job / Apply URL
            <input value={manual.url} onChange={(e) => setManual({ ...manual, url: e.target.value })} placeholder="https://..." />
          </label>
        </div>
        <button className="secondary" onClick={addManual} disabled={!!busy || !manual.title.trim()}>Add job to tracker</button>

        <div className="actions">
          {[
            ["not_applied", "Not applied"],
            ["applied", "Applied"],
            ["all", "All saved"],
          ].map(([key, label]) => (
            <button key={key} className={trackerFilter === key ? "" : "secondary"} onClick={() => setTrackerFilter(key)}>
              {label}
            </button>
          ))}
        </div>

        {visibleTracked.length === 0 ? (
          <small className="hint">No jobs in this list yet.</small>
        ) : (
          <div className="jobs-list">
            {visibleTracked.map((job) => (
              <div key={job.id} className="job-card">
                <div className="job-head">
                  <div>
                    <strong>{job.title}</strong>
                    <div className="hint">{[job.company, job.category === "government" ? "Government" : "Private", job.source].filter(Boolean).join(" • ")}</div>
                  </div>
                  <span className={`badge ${job.status === "applied" ? "met" : "partial"}`}>
                    {job.status === "applied" ? "Applied" : "Not applied"}
                  </span>
                </div>
                <div className="actions">
                  {job.url && <button onClick={() => onUseJob(job)}>Use in Matcher</button>}
                  <button className="secondary" onClick={() => onToggleApplied(job)}>
                    {job.status === "applied" ? "Move to Not applied" : "Mark Applied"}
                  </button>
                  <button className="secondary" onClick={() => onDeleteJob(job.id)}>Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
