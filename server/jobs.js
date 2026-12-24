// Searches public no-key job feeds (private) and builds official portal links (government + private),
// then merges against the local tracker so already-applied jobs are clearly flagged.
import { listJobs } from "./store.js";

function portalLinks(query) {
  const q = encodeURIComponent(query || "software engineer");
  return [
    // Official Indian Government portals
    { category: "government", name: "National Career Service (NCS)", url: `https://www.ncs.gov.in/` },
    { category: "government", name: "SSC (Staff Selection Commission)", url: `https://ssc.gov.in/` },
    { category: "government", name: "UPSC", url: `https://upsc.gov.in/examinations/active-exams` },
    { category: "government", name: "IBPS (Banking)", url: `https://www.ibps.in/` },
    { category: "government", name: "Railway Recruitment Board (RRB)", url: `https://www.rrbcdg.gov.in/` },
    { category: "government", name: "Employment News", url: `https://employmentnews.gov.in/` },
    // Private job boards
    { category: "private", name: "LinkedIn Jobs", url: `https://www.linkedin.com/jobs/search/?keywords=${q}&location=India` },
    { category: "private", name: "Naukri", url: `https://www.naukri.com/${encodeURIComponent((query || "software engineer").toLowerCase().replace(/\s+/g, "-"))}-jobs` },
    { category: "private", name: "Indeed India", url: `https://in.indeed.com/jobs?q=${q}&l=India` },
    { category: "private", name: "Internshala", url: `https://internshala.com/jobs/` },
  ];
}

async function fetchJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function searchJobs(rawQuery = "", category = "all") {
  const query = rawQuery.trim();
  const qLower = query.toLowerCase();
  const saved = listJobs();
  const byUrl = new Map(saved.filter((j) => j.url).map((j) => [j.url, j]));

  const results = [];
  const warnings = [];

  if (category === "all" || category === "private") {
    const [remotive, arbeitnow] = await Promise.allSettled([
      fetchJson(`https://remotive.com/api/remote-jobs${query ? `?search=${encodeURIComponent(query)}` : ""}`),
      fetchJson("https://www.arbeitnow.com/api/job-board-api"),
    ]);

    if (remotive.status === "fulfilled" && Array.isArray(remotive.value?.jobs)) {
      for (const j of remotive.value.jobs.slice(0, 25)) {
        results.push({
          title: j.title,
          company: j.company_name,
          location: j.candidate_required_location || "Remote",
          category: "private",
          source: "Remotive",
          url: j.url,
          postedAt: j.publication_date || "",
          description: (j.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 300),
        });
      }
    } else {
      warnings.push("Remotive feed unavailable right now.");
    }

    if (arbeitnow.status === "fulfilled" && Array.isArray(arbeitnow.value?.data)) {
      const items = arbeitnow.value.data
        .filter((j) => !qLower || `${j.title} ${j.company_name} ${(j.tags || []).join(" ")}`.toLowerCase().includes(qLower))
        .slice(0, 25);
      for (const j of items) {
        results.push({
          title: j.title,
          company: j.company_name,
          location: j.location || (j.remote ? "Remote" : ""),
          category: "private",
          source: "Arbeitnow",
          url: j.url,
          postedAt: j.created_at ? new Date(j.created_at * 1000).toISOString() : "",
          description: (j.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 300),
        });
      }
    } else {
      warnings.push("Arbeitnow feed unavailable right now.");
    }
  }

  // Also sort newest first (keep older postings visible too, so user sees recent + previous).
  results.sort((a, b) => (Date.parse(b.postedAt) || 0) - (Date.parse(a.postedAt) || 0));

  const enriched = results.map((item) => {
    const tracked = byUrl.get(item.url);
    return {
      ...item,
      status: tracked?.status || "not_applied",
      trackedId: tracked?.id || null,
    };
  });

  const portals = portalLinks(query).filter((p) => category === "all" || p.category === category);
  if (category === "government") {
    warnings.push("Indian government portals do not provide open no-key JSON feeds, so official portal links are shown below. Add postings you find to your tracker to track Applied / Not applied status.");
  }

  return { jobs: enriched, portals, warnings };
}
