import { useState } from "react";

const ATS_PLATFORMS = new Set(["greenhouse", "lever", "ashby", "smartrecruiters", "workable"]);

const ATS_PLACEHOLDERS = {
  greenhouse: "e.g. razorpaysoftwareprivatelimited, groww, stripe",
  lever: "e.g. meesho, cred, paytm",
  ashby: "e.g. snowflake, linear",
  smartrecruiters: "e.g. BoschGroup, Freshworks, ServiceNow",
  workable: "e.g. postman",
};

const CITIES = ["Bengaluru", "Hyderabad", "Pune", "Chennai", "Gurugram", "Noida", "Mumbai", "Kolkata"];

export default function JobsSection({
  profileCareer,
  companies = [],
  companyCategories = [],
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
  const [city, setCity] = useState("");
  const [experienceLevel, setExperienceLevel] = useState(profileCareer?.experienceLevel || "any");
  const [experienceYears, setExperienceYears] = useState(profileCareer?.experienceYears || "");
  const [platform, setPlatform] = useState("all");
  const [board, setBoard] = useState("");
  const [hideApplied, setHideApplied] = useState(true);
  const [trackerFilter, setTrackerFilter] = useState("not_applied");
  const [manual, setManual] = useState({ title: "", company: "", category: "government", url: "" });

  const [companyQuery, setCompanyQuery] = useState("");
  const [companyCat, setCompanyCat] = useState("priority");
  const [onlyLiveApi, setOnlyLiveApi] = useState(false);

  const visibleResults = searchResults.filter((j) => !hideApplied || j.status !== "applied");
  const visibleTracked = savedJobs.filter((j) => trackerFilter === "all" || j.status === trackerFilter);

  const cq = companyQuery.trim().toLowerCase();
  const visibleCompanies = companies.filter((c) => {
    if (companyCat === "priority" && !c.priority) return false;
    if (companyCat !== "all" && companyCat !== "priority" && c.category !== companyCat) return false;
    if (onlyLiveApi && !c.ats) return false;
    if (cq && !`${c.name} ${c.role}`.toLowerCase().includes(cq)) return false;
    return true;
  });

  const liveApiCount = companies.filter((c) => c.ats).length;

  const searchCompanyAts = (c) => {
    setCategory("private");
    setPlatform(c.ats.platform);
    setBoard(c.ats.board);
    setQuery("");
    onSearch({ q: "", category: "private", country, city, platform: c.ats.platform, board: c.ats.board, experienceLevel, experienceYears });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const linkedinFor = (c) => {
    const expParam = experienceLevel === "fresher" ? "&f_E=2" : experienceLevel === "experienced" ? "&f_E=3" : "";
    const loc = encodeURIComponent(city || (country === "india" || country === "all" ? "India" : country));
    return `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(`${c.name} ${c.role}`)}&location=${loc}${expParam}`;
  };

  const naukriFor = (c) => {
    const slug = encodeURIComponent(`${c.name} ${c.role}`.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
    const expParam = experienceLevel === "fresher" ? "?experience=0" : experienceLevel === "experienced" && Number(experienceYears) > 0 ? `?experience=${Math.floor(Number(experienceYears))}` : "";
    return `https://www.naukri.com/${slug}-jobs${expParam}`;
  };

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
          <label>City (optional)
            <select value={city} onChange={(e) => setCity(e.target.value)}>
              <option value="">Any city</option>
              {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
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
            <button onClick={() => onSearch({ q: query, category, country, city, platform, board, experienceLevel, experienceYears })} disabled={!!busy}>Search jobs</button>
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
        <h2>Target Companies ({companies.length}) — {liveApiCount} with Live ATS API</h2>
        <small className="hint">
          Companies marked <strong>Live API</strong> pull open jobs directly from Greenhouse, Lever, Ashby, or SmartRecruiters right inside this app. Big companies using proprietary portals (Workday / Oracle / custom career sites) open directly on their official careers page, LinkedIn, or Naukri pre-filled for your role &amp; experience.
        </small>
        <div className="grid-3">
          <label>Find company or role
            <input value={companyQuery} onChange={(e) => setCompanyQuery(e.target.value)} placeholder="e.g. Razorpay, Google, Data Scientist" />
          </label>
          <label>Group
            <select value={companyCat} onChange={(e) => setCompanyCat(e.target.value)}>
              <option value="priority">Top 20 Priority Shortlist</option>
              <option value="all">All 100 Companies</option>
              {companyCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>{cat.label}</option>
              ))}
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={onlyLiveApi} onChange={(e) => setOnlyLiveApi(e.target.checked)} />
            Live API only ({liveApiCount})
          </label>
        </div>
        <div className="company-grid">
          {visibleCompanies.map((c) => (
            <div key={c.rank} className="job-card">
              <div className="job-head">
                <div>
                  <strong>#{c.rank} {c.name}</strong>
                  <div className="hint">{c.role}</div>
                </div>
                <div className="badge-group">
                  {c.priority && <span className="badge priority">Top 20</span>}
                  {c.ats && <span className="badge met">Live API</span>}
                </div>
              </div>
              <div className="actions">
                {c.ats && (
                  <button disabled={!!busy} onClick={() => searchCompanyAts(c)}>Fetch Live Jobs</button>
                )}
                <a href={c.careerUrl} target="_blank" rel="noreferrer" className="btn-link">Careers</a>
                <a href={linkedinFor(c)} target="_blank" rel="noreferrer" className="btn-link">LinkedIn</a>
                <a href={naukriFor(c)} target="_blank" rel="noreferrer" className="btn-link">Naukri</a>
              </div>
            </div>
          ))}
        </div>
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
