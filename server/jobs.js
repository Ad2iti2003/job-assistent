// Job discovery across:
// - Public ATS JSON APIs: Greenhouse, Lever, Ashby, SmartRecruiters, Workable
// - Public remote/general feeds: Remotive, Arbeitnow
// - Government notifications: IndGovtJobs RSS feed
// - Verification & portal links: SarkariMap + official UPSC, SSC, Railway, PSU, IBPS, NCS, Employment News
import { listJobs } from "./store.js";

const DEFAULT_BOARDS = {
  greenhouse: ["stripe", "airbnb", "datadog", "coinbase"],
  lever: ["cred"],
  ashby: ["linear"],
  smartrecruiters: ["BoschGroup"],
  workable: ["postman"],
};

const COUNTRY_PATTERNS = {
  all: null,
  india: /\b(india|bangalore|bengaluru|hyderabad|pune|mumbai|delhi|new delhi|noida|gurugram|gurgaon|chennai|kolkata|ahmedabad|jaipur|kochi|indore|pan\s*india|all\s*india)\b/i,
  us: /\b(united states|usa|u\.s\.|new york|san francisco|seattle|austin|boston|chicago|california|texas|los angeles|washington)\b/i,
  uk: /\b(united kingdom|uk|london|manchester|edinburgh|bristol|england|scotland|cambridge)\b/i,
  canada: /\b(canada|toronto|vancouver|montreal|ottawa|calgary|waterloo)\b/i,
  germany: /\b(germany|berlin|munich|hamburg|frankfurt|stuttgart|deutschland)\b/i,
  singapore: /\b(singapore)\b/i,
  australia: /\b(australia|sydney|melbourne|brisbane|perth)\b/i,
  remote: /\b(remote|worldwide|anywhere|global|distributed|work from home|wfh)\b/i,
};

const COUNTRY_LABELS = {
  all: "India",
  india: "India",
  us: "United States",
  uk: "United Kingdom",
  canada: "Canada",
  germany: "Germany",
  singapore: "Singapore",
  australia: "Australia",
  remote: "Remote",
};

function decodeHtml(str = "") {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function portalLinks(query, country = "all") {
  const q = encodeURIComponent(query || "software engineer");
  const loc = encodeURIComponent(COUNTRY_LABELS[country] || "India");
  const slug = encodeURIComponent((query || "software engineer").toLowerCase().replace(/\s+/g, "-"));

  const govt = [];
  if (country === "all" || country === "india") {
    govt.push(
      { category: "government", name: "IndGovtJobs", url: "https://www.indgovtjobs.in/" },
      { category: "government", name: "SarkariMap", url: "https://sarkarimap.com/" },
      { category: "government", name: "UPSC (Official)", url: "https://upsc.gov.in/examinations/active-exams" },
      { category: "government", name: "SSC (Official)", url: "https://ssc.gov.in/" },
      { category: "government", name: "Railway RRB (Official)", url: "https://www.rrbcdg.gov.in/" },
      { category: "government", name: "IBPS Banking (Official)", url: "https://www.ibps.in/" },
      { category: "government", name: "NCS India (Official)", url: "https://www.ncs.gov.in/" },
      { category: "government", name: "Employment News", url: "https://employmentnews.gov.in/" },
      { category: "government", name: "PSU: ISRO", url: "https://www.isro.gov.in/Careers.html" },
      { category: "government", name: "PSU: DRDO", url: "https://www.drdo.gov.in/drdo/careers" },
      { category: "government", name: "PSU: NTPC", url: "https://careers.ntpc.co.in/" },
      { category: "government", name: "PSU: ONGC", url: "https://ongcindia.com/web/eng/career" },
      { category: "government", name: "PSU: BHEL", url: "https://careers.bhel.in/" },
      { category: "government", name: "PSU: BEL", url: "https://bel-india.in/careers/" },
      { category: "government", name: "PSU: HAL", url: "https://hal-india.co.in/career" },
    );
  }
  if (country === "us" || country === "all") {
    govt.push({ category: "government", name: "USAJOBS (US Govt)", url: `https://www.usajobs.gov/Search/Results?k=${q}` });
  }
  if (country === "uk" || country === "all") {
    govt.push({ category: "government", name: "UK Civil Service Jobs", url: "https://www.civilservicejobs.service.gov.uk/" });
  }
  if (country === "canada") {
    govt.push({ category: "government", name: "Government of Canada Jobs", url: "https://www.canada.ca/en/services/jobs/opportunities/government.html" });
  }
  if (country === "australia") {
    govt.push({ category: "government", name: "APSJobs (Australia Govt)", url: "https://www.apsjobs.gov.au/" });
  }

  const priv = [
    { category: "private", name: "LinkedIn Jobs", url: `https://www.linkedin.com/jobs/search/?keywords=${q}&location=${loc}` },
    { category: "private", name: "Indeed", url: `https://${country === "india" || country === "all" ? "in." : ""}indeed.com/jobs?q=${q}&l=${loc}` },
  ];
  if (country === "india" || country === "all") {
    priv.push(
      { category: "private", name: "Naukri", url: `https://www.naukri.com/${slug}-jobs` },
      { category: "private", name: "Internshala", url: "https://internshala.com/jobs/" },
    );
  }
  return [...govt, ...priv];
}

async function fetchJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchText(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function fetchGreenhouse(board) {
  const data = await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs`);
  return (data.jobs || []).map((j) => ({
    title: j.title || "",
    company: board,
    location: j.location?.name || "",
    category: "private",
    source: `Greenhouse (${board})`,
    url: j.absolute_url || "",
    postedAt: j.updated_at || j.first_published || "",
    description: "",
  }));
}

async function fetchLever(board) {
  const data = await fetchJson(`https://api.lever.co/v0/postings/${encodeURIComponent(board)}?mode=json`);
  return (Array.isArray(data) ? data : []).map((j) => ({
    title: j.text || "",
    company: board,
    location: j.categories?.location || (j.workplaceType === "remote" ? "Remote" : ""),
    category: "private",
    source: `Lever (${board})`,
    url: j.hostedUrl || j.applyUrl || "",
    postedAt: j.createdAt ? new Date(j.createdAt).toISOString() : "",
    description: (j.descriptionPlain || "").replace(/\s+/g, " ").trim().slice(0, 260),
  }));
}

async function fetchAshby(board) {
  const data = await fetchJson(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board)}`);
  return (data.jobs || []).map((j) => ({
    title: j.title || "",
    company: board,
    location: [j.location, j.isRemote ? "Remote" : ""].filter(Boolean).join(" / "),
    category: "private",
    source: `Ashby (${board})`,
    url: j.jobUrl || j.applyUrl || "",
    postedAt: j.publishedAt || "",
    description: decodeHtml(j.descriptionPlain || j.descriptionHtml || "").slice(0, 260),
  }));
}

async function fetchSmartRecruiters(board) {
  const data = await fetchJson(`https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(board)}/postings?limit=40`);
  return (data.content || []).map((j) => ({
    title: j.name || "",
    company: j.company?.name || board,
    location: [j.location?.city, j.location?.region, j.location?.country].filter(Boolean).join(", "),
    category: "private",
    source: `SmartRecruiters (${board})`,
    url: j.ref ? `https://jobs.smartrecruiters.com/${encodeURIComponent(board)}/${j.id}` : "",
    postedAt: j.releasedDate || "",
    description: j.department?.label || "",
  }));
}

async function fetchWorkable(board) {
  const data = await fetchJson(`https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(board)}`);
  return (data.jobs || []).map((j) => ({
    title: j.title || "",
    company: data.name || board,
    location: [j.city, j.state, j.country, j.telecommuting ? "Remote" : ""].filter(Boolean).join(", "),
    category: "private",
    source: `Workable (${board})`,
    url: j.url || j.application_url || "",
    postedAt: j.published_on || "",
    description: "",
  }));
}

async function fetchIndGovtJobs() {
  const xml = await fetchText("https://www.indgovtjobs.in/feeds/posts/default?alt=rss");
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].slice(0, 40);
  const tag = (block, name) => block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"))?.[1] || "";
  return items.map((m) => {
    const block = m[1];
    const cats = [...block.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/gi)].map((c) => decodeHtml(c[1]));
    const pubDate = tag(block, "pubDate");
    return {
      title: decodeHtml(tag(block, "title")),
      company: "Govt Notification",
      location: cats.find((c) => /jobs$/i.test(c) && !/engineer|officer|assistant|technical|university/i.test(c)) || "India",
      category: "government",
      source: "IndGovtJobs (RSS)",
      url: decodeHtml(tag(block, "link")),
      postedAt: pubDate ? new Date(pubDate).toISOString() : "",
      description: decodeHtml(tag(block, "description")).slice(0, 260),
    };
  }).filter((j) => j.title && j.url);
}

const ATS_FETCHERS = {
  greenhouse: fetchGreenhouse,
  lever: fetchLever,
  ashby: fetchAshby,
  smartrecruiters: fetchSmartRecruiters,
  workable: fetchWorkable,
};

export async function searchJobs(rawQuery = "", { category = "all", country = "all", platform = "all", board = "" } = {}) {
  const query = rawQuery.trim();
  const qWords = query.toLowerCase().split(/\s+/).filter(Boolean);
  const countryKey = Object.hasOwn(COUNTRY_PATTERNS, country) ? country : "all";
  const countryRe = COUNTRY_PATTERNS[countryKey];
  const saved = listJobs();
  const byUrl = new Map(saved.filter((j) => j.url).map((j) => [j.url, j]));

  const tasks = [];
  const warnings = [];
  const customBoard = board.trim();

  const wantPrivate = category === "all" || category === "private";
  const wantGovt = category === "all" || category === "government";

  if (wantPrivate) {
    for (const [name, fn] of Object.entries(ATS_FETCHERS)) {
      if (platform !== "all" && platform !== name) continue;
      const boards = customBoard && platform === name ? [customBoard] : DEFAULT_BOARDS[name];
      for (const slug of boards) {
        tasks.push({ label: `${name}:${slug}`, promise: fn(slug) });
      }
    }

    if (platform === "all" || platform === "remotive") {
      tasks.push({
        label: "Remotive",
        promise: fetchJson(`https://remotive.com/api/remote-jobs${query ? `?search=${encodeURIComponent(query)}` : ""}`)
          .then((d) => (d.jobs || []).slice(0, 30).map((j) => ({
            title: j.title,
            company: j.company_name,
            location: j.candidate_required_location || "Remote",
            category: "private",
            source: "Remotive",
            url: j.url,
            postedAt: j.publication_date || "",
            description: decodeHtml(j.description || "").slice(0, 260),
          }))),
      });
    }

    if (platform === "all" || platform === "arbeitnow") {
      tasks.push({
        label: "Arbeitnow",
        promise: fetchJson("https://www.arbeitnow.com/api/job-board-api")
          .then((d) => (d.data || []).slice(0, 40).map((j) => ({
            title: j.title,
            company: j.company_name,
            location: j.location || (j.remote ? "Remote" : ""),
            category: "private",
            source: "Arbeitnow",
            url: j.url,
            postedAt: j.created_at ? new Date(j.created_at * 1000).toISOString() : "",
            description: decodeHtml(j.description || "").slice(0, 260),
          }))),
      });
    }
  }

  if (wantGovt && (platform === "all" || platform === "indgovtjobs")) {
    if (countryKey === "all" || countryKey === "india") {
      tasks.push({ label: "IndGovtJobs", promise: fetchIndGovtJobs() });
    } else if (category === "government") {
      warnings.push("IndGovtJobs, SarkariMap, UPSC, SSC, Railway, and PSU feeds are India-only; official links for your selected country are shown below.");
    }
  }

  const settled = await Promise.allSettled(tasks.map((t) => t.promise));
  const rawResults = [];
  settled.forEach((res, i) => {
    if (res.status === "fulfilled") rawResults.push(...res.value);
    else warnings.push(`${tasks[i].label} unavailable (${res.reason?.message || "timeout"}).`);
  });

  // Keyword + country filtering (keep matching government notifications generous so Indian govt titles surface easily).
  const filtered = rawResults.filter((job) => {
    const haystack = `${job.title} ${job.company} ${job.location} ${job.description}`.toLowerCase();
    if (qWords.length > 0 && !qWords.some((w) => haystack.includes(w))) return false;
    if (countryRe) {
      if (job.category === "government" && countryKey === "india") return true;
      if (!countryRe.test(`${job.location} ${job.title}`)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => (Date.parse(b.postedAt) || 0) - (Date.parse(a.postedAt) || 0));

  const enriched = filtered.slice(0, 80).map((item) => {
    const tracked = byUrl.get(item.url);
    return {
      ...item,
      status: tracked?.status || "not_applied",
      trackedId: tracked?.id || null,
    };
  });

  if (wantGovt && (countryKey === "all" || countryKey === "india")) {
    warnings.push("SarkariMap has no official public JSON API, so it is included as a portal link below alongside official UPSC, SSC, Railway, and PSU pages for verification.");
  }

  const portals = portalLinks(query, countryKey).filter((p) => category === "all" || p.category === category);
  return { jobs: enriched, portals, warnings };
}
