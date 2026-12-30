import { useState } from "react";
import {
  getInitials,
  getTintIndex,
  IconBookmark,
  IconBriefcase,
  IconExternal,
  IconFilter,
  IconGlobe,
  IconGrid,
  IconList,
  IconPin,
  IconSearch,
  IconSparkle,
  IconTrash,
} from "./icons.jsx";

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
  const [viewMode, setViewMode] = useState("grid");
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

  const triggerSearch = (override = {}) => {
    onSearch({
      q: override.q ?? query,
      category: override.category ?? category,
      country: override.country ?? country,
      city: override.city ?? city,
      platform: override.platform ?? platform,
      board: override.board ?? board,
      experienceLevel: override.experienceLevel ?? experienceLevel,
      experienceYears: override.experienceYears ?? experienceYears,
    });
  };

  const searchCompanyAts = (c) => {
    setCategory("private");
    setPlatform(c.ats.platform);
    setBoard(c.ats.board);
    setQuery("");
    triggerSearch({ q: "", category: "private", platform: c.ats.platform, board: c.ats.board });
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

  const categoryBadgeClass = (cat) => (cat === "government" ? "rose" : "lavender");

  return (
    <>
      {/* FINDIT Signature Integrated Search Bar */}
      <form
        className="search-strip-wrap"
        onSubmit={(e) => {
          e.preventDefault();
          triggerSearch();
        }}
      >
        <div className="search-strip">
          <div className="search-segment">
            <IconSearch size={17} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Job title, company, or keywords (e.g. engineer, ssc, clerk)"
            />
          </div>
          <div className="search-segment">
            <IconPin size={17} />
            <select value={country} onChange={(e) => setCountry(e.target.value)} aria-label="Country">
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
          </div>
          <div className="search-segment">
            <IconGlobe size={16} />
            <select value={city} onChange={(e) => setCity(e.target.value)} aria-label="City">
              <option value="">Any city</option>
              {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="search-segment">
            <IconBriefcase size={16} />
            <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
              <option value="all">All Categories</option>
              <option value="private">Private</option>
              <option value="government">Government</option>
            </select>
          </div>
          <button type="submit" className="search-submit-btn" disabled={!!busy}>
            Search
          </button>
        </div>
      </form>

      <main className="page-main">
        {/* Two-column FINDIT Workspace */}
        <div className="workspace-split">
          <aside className="settings-sidebar">
            <h1 className="sidebar-heading">Job Search Settings</h1>

            <div className="sidebar-section">
              <div className="sidebar-section-title">
                <span>Platform / API Source</span>
                <IconFilter size={14} />
              </div>
              <select value={platform} onChange={(e) => setPlatform(e.target.value)} aria-label="Platform">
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
                <option value="twitter">X / Twitter (optional token)</option>
                <option value="linkedin">LinkedIn (filtered link)</option>
                <option value="naukri">Naukri (filtered link)</option>
              </select>
              {ATS_PLATFORMS.has(platform) && (
                <label>
                  <span>Company board slug</span>
                  <input value={board} onChange={(e) => setBoard(e.target.value)} placeholder={ATS_PLACEHOLDERS[platform]} />
                </label>
              )}
            </div>

            <div className="sidebar-section">
              <div className="sidebar-section-title"><span>Experience Level</span></div>
              <select value={experienceLevel} onChange={(e) => setExperienceLevel(e.target.value)} aria-label="Experience level">
                <option value="any">Any experience</option>
                <option value="fresher">Fresher (0 years)</option>
                <option value="experienced">Experienced</option>
              </select>
              {experienceLevel === "experienced" && (
                <label>
                  <span>Years of experience</span>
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
            </div>

            <div className="sidebar-section">
              <div className="sidebar-section-title"><span>Display Filters</span></div>
              <label className="check">
                <input type="checkbox" checked={hideApplied} onChange={(e) => setHideApplied(e.target.checked)} />
                Hide jobs marked Applied
              </label>
              <label className="check">
                <input type="checkbox" checked={onlyLiveApi} onChange={(e) => setOnlyLiveApi(e.target.checked)} />
                Live API companies only ({liveApiCount})
              </label>
            </div>

            <button type="button" onClick={() => triggerSearch()} disabled={!!busy} style={{ width: "100%" }}>
              <IconSearch size={15} /> Apply &amp; Search Jobs
            </button>
          </aside>

          <div className="workspace-content">
            {warnings.length > 0 && (
              <div className="banner subtle" style={{ flexDirection: "column", alignItems: "flex-start", gap: 4 }}>
                {warnings.map((w, i) => (
                  <small key={i} className="partial">{w}</small>
                ))}
              </div>
            )}

            {/* Toolbar */}
            <div className="results-toolbar">
              <div className="toolbar-left">
                <h2>
                  {visibleResults.length > 0
                    ? `Live Public Listings (${visibleResults.length})`
                    : "Discover Live Jobs & Target Companies"}
                </h2>
                {savedJobs.length > 0 && (
                  <span className="badge lavender">
                    {savedJobs.filter((j) => j.status !== "applied").length} unapplied saved
                  </span>
                )}
              </div>
              <div className="toolbar-right">
                <div className="view-toggle" role="group" aria-label="Layout view">
                  <button type="button" className={viewMode === "list" ? "active" : ""} onClick={() => setViewMode("list")} title="List view">
                    <IconList size={15} />
                  </button>
                  <button type="button" className={viewMode === "grid" ? "active" : ""} onClick={() => setViewMode("grid")} title="Grid view">
                    <IconGrid size={15} />
                  </button>
                </div>
              </div>
            </div>

            {/* Live Search Results Grid */}
            {visibleResults.length > 0 ? (
              <div className={`card-grid ${viewMode === "list" ? "list-mode" : ""}`}>
                {visibleResults.map((job, idx) => {
                  const isFeatured = idx === 0 && job.status !== "applied" && viewMode === "grid";
                  const tint = getTintIndex(job.company || job.title);
                  return (
                    <article key={job.url || job.title} className={`entity-card ${isFeatured ? "featured" : ""}`}>
                      {isFeatured && <span className="top-pick-ribbon">Top Result</span>}
                      <div className="entity-top">
                        <span className={`entity-avatar tint-${tint}`}>
                          {getInitials(job.company || job.title)}
                        </span>
                        <div className="badge-group">
                          <span className={`badge ${job.status === "applied" ? "green" : categoryBadgeClass(job.category)}`}>
                            {job.status === "applied" ? "Applied" : job.category === "government" ? "Govt" : "Private"}
                          </span>
                        </div>
                      </div>
                      <div className="entity-body">
                        <h3 className="entity-title">{job.title}</h3>
                        <div className="entity-sub">
                          {[job.company, job.location].filter(Boolean).join(" • ") || "Open position"}
                        </div>
                      </div>
                      {job.description && <p className="entity-desc">{job.description}…</p>}
                      <div className="entity-meta-row">
                        <span className="meta-chip">{job.source || "Live API"}</span>
                        {job.postedAt && <span className="meta-chip">{job.postedAt.slice(0, 10)}</span>}
                      </div>
                      <div className="entity-actions">
                        <button
                          type="button"
                          className={`icon-sq ${job.status === "applied" ? "active" : ""}`}
                          title={job.status === "applied" ? "Mark Not applied" : "Save & Mark Applied"}
                          onClick={() => onSaveJob({ ...job, status: job.status === "applied" ? "not_applied" : "applied" })}
                        >
                          <IconBookmark size={14} filled={job.status === "applied"} />
                        </button>
                        <button type="button" className="secondary sm btn-grow" onClick={() => onUseJob(job)}>
                          <IconSparkle size={13} /> Match
                        </button>
                        {job.url && (
                          <a href={job.url} target="_blank" rel="noreferrer" className="btn-link sm">
                            Open <IconExternal size={12} />
                          </a>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="empty-state">
                <IconSearch size={24} />
                <strong>Search live roles across Greenhouse, Lever, Ashby, SmartRecruiters &amp; Govt RSS</strong>
                <span className="hint">Use the search bar above or click any <strong>Live API</strong> company card below to pull real-time openings.</span>
              </div>
            )}

            {/* Official Portals */}
            {portals.length > 0 && (
              <section className="card">
                <div className="panel-head">
                  <h2>Official Portals</h2>
                  <span className="badge sky">{category === "all" ? "Government + Private" : category}</span>
                </div>
                <div className="portals">
                  {portals.map((p) => (
                    <a key={p.url} href={p.url} target="_blank" rel="noreferrer" className={`portal-link ${p.category}`}>
                      <span>{p.name}</span>
                      <IconExternal size={12} />
                    </a>
                  ))}
                </div>
              </section>
            )}

            {/* Target 100 Companies Directory */}
            <section className="card">
              <div className="panel-head">
                <div>
                  <h2>Target Companies Directory ({companies.length})</h2>
                  <div className="hint">
                    <strong>{liveApiCount} companies</strong> support one-click live JSON job fetching; others open pre-filtered official career pages, LinkedIn &amp; Naukri.
                  </div>
                </div>
                <span className="badge green">{liveApiCount} Live APIs</span>
              </div>

              <div className="grid-2">
                <input
                  value={companyQuery}
                  onChange={(e) => setCompanyQuery(e.target.value)}
                  placeholder="Filter companies or roles (e.g. Razorpay, Google)…"
                />
                <select value={companyCat} onChange={(e) => setCompanyCat(e.target.value)} aria-label="Company group">
                  <option value="priority">Top 20 Priority Shortlist</option>
                  <option value="all">All 100 Companies</option>
                  {companyCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>{cat.label}</option>
                  ))}
                </select>
              </div>

              <div className="company-grid">
                {visibleCompanies.map((c) => {
                  const tint = getTintIndex(c.name);
                  return (
                    <article key={c.rank} className="entity-card">
                      <div className="entity-top">
                        <span className={`entity-avatar tint-${tint}`}>{getInitials(c.name)}</span>
                        <div className="badge-group">
                          {c.priority && <span className="badge sky">Top 20</span>}
                          {c.ats && <span className="badge green">Live API</span>}
                        </div>
                      </div>
                      <div className="entity-body">
                        <h3 className="entity-title">#{c.rank} {c.name}</h3>
                        <div className="entity-sub">{c.role}</div>
                      </div>
                      <div className="entity-actions" style={{ flexWrap: "wrap" }}>
                        {c.ats && (
                          <button type="button" className="sm btn-grow" disabled={!!busy} onClick={() => searchCompanyAts(c)}>
                            Fetch Jobs
                          </button>
                        )}
                        <a href={c.careerUrl} target="_blank" rel="noreferrer" className="btn-link sm">Careers</a>
                        <a href={linkedinFor(c)} target="_blank" rel="noreferrer" className="btn-link sm">LinkedIn</a>
                        <a href={naukriFor(c)} target="_blank" rel="noreferrer" className="btn-link sm">Naukri</a>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* My Job Tracker */}
            <section className="card">
              <div className="panel-head">
                <div>
                  <h2>My Job Tracker</h2>
                  <div className="hint">Keep private and government applications organized locally.</div>
                </div>
                <div className="seg-tabs" role="tablist">
                  {[
                    ["not_applied", "Not applied"],
                    ["applied", "Applied"],
                    ["all", "All saved"],
                  ].map(([key, label]) => (
                    <button key={key} type="button" className={trackerFilter === key ? "active" : ""} onClick={() => setTrackerFilter(key)}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid-2">
                <input value={manual.title} onChange={(e) => setManual({ ...manual, title: e.target.value })} placeholder="Job Title (e.g. SSC CGL / R&D Engineer)" />
                <input value={manual.company} onChange={(e) => setManual({ ...manual, company: e.target.value })} placeholder="Organization / Company" />
                <select value={manual.category} onChange={(e) => setManual({ ...manual, category: e.target.value })} aria-label="Job type">
                  <option value="government">Government</option>
                  <option value="private">Private</option>
                </select>
                <div style={{ display: "flex", gap: 8 }}>
                  <input value={manual.url} onChange={(e) => setManual({ ...manual, url: e.target.value })} placeholder="Apply URL (https://…)" />
                  <button type="button" className="secondary" onClick={addManual} disabled={!!busy || !manual.title.trim()}>
                    Add
                  </button>
                </div>
              </div>

              {visibleTracked.length === 0 ? (
                <div className="empty-state" style={{ padding: 24 }}>
                  <IconBriefcase size={20} />
                  <strong>No jobs in this view yet</strong>
                  <span className="hint">Save roles from search results above or add one manually.</span>
                </div>
              ) : (
                <div className="card-grid">
                  {visibleTracked.map((job) => {
                    const tint = getTintIndex(job.company || job.title);
                    return (
                      <article key={job.id} className="entity-card">
                        <div className="entity-top">
                          <span className={`entity-avatar tint-${tint}`}>{getInitials(job.company || job.title)}</span>
                          <div className="badge-group">
                            <span className={`badge ${job.category === "government" ? "rose" : "lavender"}`}>
                              {job.category === "government" ? "Govt" : "Private"}
                            </span>
                            <span className={`badge ${job.status === "applied" ? "green" : "amber"}`}>
                              {job.status === "applied" ? "Applied" : "Saved"}
                            </span>
                          </div>
                        </div>
                        <div className="entity-body">
                          <h3 className="entity-title">{job.title}</h3>
                          <div className="entity-sub">{[job.company, job.source].filter(Boolean).join(" • ")}</div>
                        </div>
                        <div className="entity-actions">
                          <button type="button" className="ghost-danger" title="Delete" onClick={() => onDeleteJob(job.id)}>
                            <IconTrash size={14} />
                          </button>
                          <button type="button" className="secondary sm btn-grow" onClick={() => onToggleApplied(job)}>
                            {job.status === "applied" ? "Unmark" : "Mark Applied"}
                          </button>
                          {job.url && (
                            <button type="button" className="sm" onClick={() => onUseJob(job)}>Match</button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </>
  );
}
