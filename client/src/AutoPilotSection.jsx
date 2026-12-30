import { useEffect, useState } from "react";
import {
  getInitials,
  getTintIndex,
  IconBolt,
  IconBookmark,
  IconExternal,
  IconFile,
  IconSparkle,
} from "./icons.jsx";

const CITIES = ["Bengaluru", "Hyderabad", "Pune", "Chennai", "Gurugram", "Noida", "Mumbai", "Kolkata"];

export default function AutoPilotSection({ busy, onRunTask, onUseJob, onSaveJob }) {
  const [health, setHealth] = useState(null);
  const [config, setConfig] = useState({
    enabled: false,
    intervalMinutes: 60,
    query: "software engineer",
    country: "india",
    city: "",
    category: "all",
    experienceLevel: "fresher",
    experienceYears: "0",
    minScore: 30,
    maxResults: 30,
    autoApplyEnabled: false,
    autoApplyThreshold: 60,
    autoApplySubmit: false,
    autoApplyMaxPerRun: 3,
  });
  const [data, setData] = useState({ lastRunAt: null, modelUsed: null, totalScanned: 0, matches: [], autoApplyResults: [], warnings: [], history: [] });
  const [parsed, setParsed] = useState(null);
  const [offlineMsg, setOfflineMsg] = useState("");

  const refresh = async () => {
    try {
      const [hRes, cRes, mRes] = await Promise.all([
        fetch("/api/auto/health"),
        fetch("/api/auto/config"),
        fetch("/api/auto/matches"),
      ]);
      if (!hRes.ok) {
        const err = await hRes.json().catch(() => ({}));
        setOfflineMsg(err.error || "Python Auto-Pilot engine is offline.");
        setHealth(null);
        return;
      }
      setOfflineMsg("");
      setHealth(await hRes.json());
      if (cRes.ok) {
        const c = await cRes.json();
        if (c.config) setConfig(c.config);
      }
      if (mRes.ok) setData(await mRes.json());
    } catch {
      setOfflineMsg("Python Auto-Pilot engine is not running.");
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const saveConfig = () =>
    onRunTask("Saving Auto-Pilot settings…", async () => {
      const res = await fetch("/api/auto/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || out.detail || "Could not save settings.");
      setConfig(out.config);
      await refresh();
    }, config.enabled ? "Auto-Pilot scheduled & saved." : "Auto-Pilot settings saved (paused).");

  const runNow = () =>
    onRunTask("Running Python agent (PyMuPDF + sentence-transformers)…", async () => {
      const res = await fetch("/api/auto/run-now", { method: "POST" });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || out.detail || "Automation run failed.");
      setData(out);
      await refresh();
    }, "Automation cycle completed.");

  const testPyMuPdf = () =>
    onRunTask("Parsing saved resume with PyMuPDF…", async () => {
      const res = await fetch("/api/auto/parse-resume", { method: "POST" });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || out.detail || "Could not parse saved resume.");
      setParsed(out);
    });

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-kicker"><IconBolt size={13} /> Python FastAPI + APScheduler</div>
          <h1 className="page-title">Auto-Pilot Job Discovery</h1>
          <p className="page-subtitle">
            Local semantic matching pipeline powered by <strong>PyMuPDF</strong> and <strong>sentence-transformers</strong> on a background schedule.
          </p>
        </div>
        <div className="actions">
          <button type="button" className="outline sm" onClick={refresh} disabled={!!busy}>Refresh Status</button>
          <button type="button" className="secondary sm" onClick={testPyMuPdf} disabled={!!busy}>
            <IconFile size={14} /> Test PyMuPDF
          </button>
          <button type="button" onClick={runNow} disabled={!!busy}>
            <IconBolt size={14} /> Run Discovery Now
          </button>
        </div>
      </div>

      {offlineMsg && (
        <div className="banner" style={{ background: "var(--badge-rose-bg)", borderColor: "#fecaca", color: "var(--badge-rose-fg)", marginBottom: 16 }}>
          <span>{offlineMsg}</span>
        </div>
      )}

      {health && (
        <div className="badge-group" style={{ justifyContent: "flex-start", marginBottom: 8 }}>
          <span className={`badge ${health.pymupdf ? "green" : "rose"}`}>PyMuPDF: {health.pymupdf ? "Ready" : "Missing"}</span>
          <span className={`badge ${health.sentenceTransformers ? "green" : "rose"}`}>sentence-transformers: {health.sentenceTransformers ? "Ready" : "Missing"}</span>
          <span className={`badge ${health.apscheduler ? "lavender" : "rose"}`}>
            APScheduler: {health.schedulerEnabled ? `Every ${health.intervalMinutes} min` : "Paused"}
          </span>
          <span className={`badge ${health.adzunaConfigured ? "green" : "amber"}`}>
            Adzuna API: {health.adzunaConfigured ? "Connected" : "Optional keys not set"}
          </span>
          {health.nextRunAt && <span className="badge sky">Next run: {new Date(health.nextRunAt).toLocaleTimeString()}</span>}
        </div>
      )}

      <div className="workspace-split">
        {/* Left Settings Sidebar */}
        <aside className="settings-sidebar">
          <h2 className="sidebar-heading">Pipeline Settings</h2>

          <div className="sidebar-section">
            <label>
              <span>Role / keyword</span>
              <input value={config.query} onChange={(e) => setConfig({ ...config, query: e.target.value })} />
            </label>
            <label>
              <span>Country</span>
              <select value={config.country} onChange={(e) => setConfig({ ...config, country: e.target.value })}>
                <option value="india">India</option>
                <option value="all">All Countries</option>
                <option value="us">United States</option>
                <option value="uk">United Kingdom</option>
                <option value="canada">Canada</option>
                <option value="germany">Germany</option>
                <option value="singapore">Singapore</option>
                <option value="australia">Australia</option>
              </select>
            </label>
            <label>
              <span>City (optional)</span>
              <select value={config.city} onChange={(e) => setConfig({ ...config, city: e.target.value })}>
                <option value="">Any city</option>
                {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label>
              <span>Category</span>
              <select value={config.category} onChange={(e) => setConfig({ ...config, category: e.target.value })}>
                <option value="all">All (Private + Govt)</option>
                <option value="private">Private</option>
                <option value="government">Government</option>
              </select>
            </label>
            <label>
              <span>Experience</span>
              <select value={config.experienceLevel} onChange={(e) => setConfig({ ...config, experienceLevel: e.target.value })}>
                <option value="fresher">Fresher (0 years)</option>
                <option value="experienced">Experienced</option>
                <option value="any">Any</option>
              </select>
            </label>
          </div>

          <div className="sidebar-section">
            <div className="sidebar-section-title"><span>Schedule &amp; Threshold</span></div>
            <label>
              <span>Run every</span>
              <select value={config.intervalMinutes} onChange={(e) => setConfig({ ...config, intervalMinutes: Number(e.target.value) })}>
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={60}>60 minutes</option>
                <option value={180}>3 hours</option>
                <option value={360}>6 hours</option>
              </select>
            </label>
            <label>
              <span>Min local match %</span>
              <input type="number" min="0" max="100" value={config.minScore} onChange={(e) => setConfig({ ...config, minScore: Number(e.target.value) })} />
            </label>
            <label className="check">
              <input type="checkbox" checked={config.enabled} onChange={(e) => setConfig({ ...config, enabled: e.target.checked })} />
              Enable scheduled background runs
            </label>
          </div>

          <div className="sidebar-section">
            <div className="sidebar-section-title"><span>Auto-Apply Guardrails</span></div>
            <label className="check">
              <input
                type="checkbox"
                checked={Boolean(config.autoApplyEnabled)}
                onChange={(e) => setConfig({ ...config, autoApplyEnabled: e.target.checked })}
              />
              Auto-apply when score ≥ {config.autoApplyThreshold ?? 60}%
            </label>
            {config.autoApplyEnabled && (
              <>
                <div className="grid-2">
                  <label>
                    <span>Threshold %</span>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={config.autoApplyThreshold ?? 60}
                      onChange={(e) => setConfig({ ...config, autoApplyThreshold: Number(e.target.value) })}
                    />
                  </label>
                  <label>
                    <span>Max / run</span>
                    <input
                      type="number"
                      min="1"
                      max="10"
                      value={config.autoApplyMaxPerRun ?? 3}
                      onChange={(e) => setConfig({ ...config, autoApplyMaxPerRun: Number(e.target.value) })}
                    />
                  </label>
                </div>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={Boolean(config.autoApplySubmit)}
                    onChange={(e) => setConfig({ ...config, autoApplySubmit: e.target.checked })}
                  />
                  Auto-submit compatible forms
                </label>
                <small className="hint">
                  Government portals are always skipped for manual review. Pauses on logins, OTPs, or CAPTCHAs.
                </small>
              </>
            )}
          </div>

          <button type="button" onClick={saveConfig} disabled={!!busy} style={{ width: "100%" }}>
            Save Automation Settings
          </button>
        </aside>

        {/* Right Matches Grid */}
        <div className="workspace-content">
          {parsed && (
            <section className="card" style={{ borderColor: "#b7e8aa", background: "#f5fcf2" }}>
              <div className="panel-head">
                <strong>{parsed.filename} — parsed via {parsed.parser}</strong>
                <span className="badge green">{parsed.pages} page(s) • {parsed.characters.toLocaleString()} chars</span>
              </div>
              <small className="hint">{parsed.preview}…</small>
            </section>
          )}

          {data.warnings?.length > 0 && (
            <div className="banner subtle" style={{ flexDirection: "column", alignItems: "flex-start", gap: 4 }}>
              {data.warnings.map((w, i) => <small key={i} className="partial">{w}</small>)}
            </div>
          )}

          <div className="results-toolbar">
            <div>
              <h2>Auto-Matched Unapplied Jobs ({data.matches?.length || 0})</h2>
              {data.lastRunAt && (
                <div className="hint">
                  Last run {new Date(data.lastRunAt).toLocaleString()} • Scanned {data.totalScanned} jobs • {data.modelUsed}
                </div>
              )}
            </div>
          </div>

          {!data.matches?.length ? (
            <div className="empty-state">
              <IconSparkle size={26} />
              <strong>No auto-matched jobs yet</strong>
              <span className="hint">Upload a resume in Match &amp; Apply or Profile Vault, then click <strong>Run Discovery Now</strong>.</span>
            </div>
          ) : (
            <div className="card-grid" style={{ paddingTop: 10 }}>
              {data.matches.map((job, idx) => {
                const isTopPick = idx === 0;
                const tint = getTintIndex(job.company || job.title);
                const scoreClass = job.matchScore >= 60 ? "green" : job.matchScore >= 35 ? "amber" : "rose";
                return (
                  <article key={job.url || job.title} className={`entity-card ${isTopPick ? "featured" : ""}`}>
                    {isTopPick && <span className="top-pick-ribbon">Top Pick</span>}
                    <div className="entity-top">
                      <span className={`entity-avatar tint-${tint}`}>{getInitials(job.company || job.title)}</span>
                      <div className="badge-group">
                        {job.matchScore >= (config.autoApplyThreshold ?? 60) && job.category !== "government" && (
                          <span className="badge sky">Ready</span>
                        )}
                        <span className={`badge ${scoreClass}`}>{job.matchScore}% match</span>
                      </div>
                    </div>
                    <div className="entity-body">
                      <h3 className="entity-title">{job.title}</h3>
                      <div className="entity-sub">{[job.company, job.location].filter(Boolean).join(" • ")}</div>
                    </div>
                    {job.description && <p className="entity-desc">{job.description}…</p>}
                    <div className="entity-meta-row">
                      <span className="meta-chip">{job.source || "ATS Feed"}</span>
                      <span className="meta-chip">{job.category === "government" ? "Govt" : "Private"}</span>
                    </div>
                    <div className="entity-actions">
                      <button
                        type="button"
                        className="icon-sq"
                        title="Mark Applied"
                        onClick={() => onSaveJob({ ...job, status: "applied" })}
                      >
                        <IconBookmark size={14} />
                      </button>
                      <button
                        type="button"
                        className={`sm btn-grow ${isTopPick ? "primary-on-cobalt" : ""}`}
                        onClick={() => onUseJob(job)}
                      >
                        Match &amp; Apply
                      </button>
                      {job.url && (
                        <a href={job.url} target="_blank" rel="noreferrer" className="btn-link sm">
                          <IconExternal size={13} />
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {data.autoApplyResults?.length > 0 && (
            <section className="card">
              <h2>Auto-Apply Activity Log</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Match</th>
                      <th>Job</th>
                      <th>Status</th>
                      <th>Filled / Docs</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.autoApplyResults.slice(0, 15).map((r, i) => (
                      <tr key={i}>
                        <td><strong>{r.matchScore}%</strong></td>
                        <td>
                          <strong>{r.title}</strong>
                          <div className="hint">{r.company}</div>
                        </td>
                        <td>
                          <span className={`badge ${r.status === "submitted" ? "green" : r.status === "error" ? "rose" : "amber"}`}>
                            {r.status === "submitted" ? "Submitted" : r.status === "filled_review" ? "Filled (review)" : r.status === "manual_needed" ? "Manual step" : "Error"}
                          </span>
                        </td>
                        <td>{r.filledCount} / {r.attachedCount}</td>
                        <td>{r.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {data.history?.length > 0 && (
            <section className="card">
              <h2>Recent Background Runs</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Trigger</th>
                      <th>Scanned</th>
                      <th>Matched</th>
                      <th>Engine</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.history.slice(0, 8).map((h, i) => (
                      <tr key={i}>
                        <td>{new Date(h.ranAt).toLocaleString()}</td>
                        <td><span className="badge lavender">{h.trigger}</span></td>
                        <td>{h.scanned}</td>
                        <td><strong>{h.shortlisted}</strong></td>
                        <td className="hint">{h.modelUsed}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
