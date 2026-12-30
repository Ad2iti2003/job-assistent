// Job discovery across:
// - Public ATS JSON APIs: Greenhouse, Lever, Ashby, SmartRecruiters, Workable
// - Public remote/general feeds: Remotive, Arbeitnow
// - Government notifications: IndGovtJobs RSS feed
// - Verification & portal links: SarkariMap + official UPSC, SSC, Railway, PSU, IBPS, NCS, Employment News

const DEFAULT_BOARDS = {
  greenhouse: ["razorpaysoftwareprivatelimited", "groww", "stripe", "mongodb", "elastic", "databricks", "cloudflare", "gleanwork", "commvault"],
  lever: ["meesho", "cred", "paytm"],
  ashby: ["snowflake", "linear"],
  smartrecruiters: ["BoschGroup", "Freshworks", "ServiceNow"],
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
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function portalLinks(query, country = "all", { experienceLevel = "any", experienceYears = "" } = {}) {
  const baseQ = query || "software engineer";
  const expNum = Math.max(0, Math.floor(Number(experienceYears) || 0));
  const expPhrase = experienceLevel === "fresher"
    ? " fresher entry level"
    : experienceLevel === "experienced" && expNum > 0
      ? ` ${expNum} years experience`
      : "";
  const q = encodeURIComponent(baseQ + (experienceLevel === "fresher" ? " fresher" : ""));
  const xQuery = encodeURIComponent(`${baseQ}${expPhrase} hiring job ${COUNTRY_LABELS[country] || ""}`.trim());
  const loc = encodeURIComponent(COUNTRY_LABELS[country] || "India");
  const slug = encodeURIComponent(baseQ.toLowerCase().replace(/\s+/g, "-"));
  const linkedinExp = experienceLevel === "fresher"
    ? "&f_E=2"
    : experienceLevel === "experienced"
      ? (expNum <= 2 ? "&f_E=3" : "&f_E=4")
      : "";
  const naukriExp = experienceLevel === "fresher"
    ? "?experience=0"
    : experienceLevel === "experienced" && expNum > 0
      ? `?experience=${expNum}`
      : "";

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
    { category: "private", name: "LinkedIn Jobs", url: `https://www.linkedin.com/jobs/search/?keywords=${q}&location=${loc}${linkedinExp}` },
    { category: "private", name: "X / Twitter Jobs", url: `https://x.com/search?q=${xQuery}&f=live` },
    { category: "private", name: "Indeed", url: `https://${country === "india" || country === "all" ? "in." : ""}indeed.com/jobs?q=${q}&l=${loc}` },
  ];
  if (country === "india" || country === "all") {
    priv.push(
      { category: "private", name: "Naukri", url: `https://www.naukri.com/${slug}-jobs${naukriExp}` },
      { category: "private", name: "Instahyre", url: "https://www.instahyre.com/" },
      { category: "private", name: "Wellfound", url: "https://wellfound.com/jobs" },
      { category: "private", name: "Unstop", url: "https://unstop.com/jobs" },
      { category: "private", name: "Talentd", url: "https://www.talentd.in/jobs" },
      { category: "private", name: "Internshala", url: "https://internshala.com/jobs/" },
    );
  }
  priv.push(
    { category: "private", name: "Google Careers", url: "https://www.google.com/about/careers/applications/" },
    { category: "private", name: "Microsoft Careers", url: "https://careers.microsoft.com/" },
    { category: "private", name: "Amazon Careers", url: "https://www.amazon.jobs/" },
  );
  return [...govt, ...priv];
}

async function fetchXJobs(query, countryKey, experienceLevel, experienceYears) {
  const token = process.env.X_BEARER_TOKEN;
  if (!token) {
    throw Object.assign(new Error("X_BEARER_TOKEN not set in server/.env"), { skipped: true });
  }
  const locWord = countryKey === "all" || countryKey === "remote" ? "" : COUNTRY_LABELS[countryKey];
  const expWord = experienceLevel === "fresher"
    ? "fresher OR \"entry level\""
    : experienceLevel === "experienced" && Number(experienceYears) > 0
      ? `"${Math.floor(Number(experienceYears))} years"`
      : "";
  const q = [query || "software engineer", "(hiring OR \"apply now\" OR job)", locWord, expWord, "-is:retweet", "lang:en"]
    .filter(Boolean).join(" ");
  const url = `https://api.x.com/2/tweets/search/recent?query=${encodeURIComponent(q)}&max_results=20&tweet.fields=created_at`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(`X API HTTP ${res.status}`);
  const data = await res.json();
  return (data.data || []).map((t) => ({
    title: t.text.split("\n")[0].slice(0, 110),
    company: "X / Twitter post",
    location: locWord || "Global",
    category: "private",
    source: "X / Twitter API",
    url: `https://x.com/i/web/status/${t.id}`,
    postedAt: t.created_at || "",
    description: t.text.replace(/\s+/g, " ").trim().slice(0, 260),
  }));
}

function matchesExperience(job, experienceLevel, experienceYears) {
  if (!experienceLevel || experienceLevel === "any") return true;
  const title = (job.title || "").toLowerCase();
  const text = `${job.title} ${job.description || ""}`.toLowerCase();

  if (experienceLevel === "fresher") {
    if (/\b(senior|sr\.?|staff|principal|lead|architect|director|manager|head of|vp|chief)\b/i.test(title)) {
      return false;
    }
    const yearMatches = [...text.matchAll(/\b(\d{1,2})\s*\+?\s*(?:-\s*\d{1,2}\s*)?(?:years?|yrs?)\b/gi)];
    if (yearMatches.some((m) => Number(m[1]) >= 2)) return false;
    return true;
  }

  if (experienceLevel === "experienced") {
    const yrs = Number(experienceYears);
    if (!Number.isFinite(yrs) || yrs <= 0) return true;
    const minReq = [...text.matchAll(/\b(\d{1,2})\s*\+?\s*(?:years?|yrs?)\b/gi)].map((m) => Number(m[1]));
    if (minReq.length > 0 && Math.min(...minReq) > yrs + 2) return false;
    return true;
  }
  return true;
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

async function fetchRssFeed(url, sourceLabel, limit = 40) {
  const xml = await fetchText(url);
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].slice(0, limit);
  const tag = (block, name) => block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"))?.[1] || "";
  return items.map((m) => {
    const block = m[1];
    const cats = [...block.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/gi)].map((c) => decodeHtml(c[1]));
    const pubDate = tag(block, "pubDate");
    return {
      title: decodeHtml(tag(block, "title")),
      company: "Govt Notification",
      location: cats.find((c) => /jobs$/i.test(c) && !/engineer|officer|assistant|technical|university|latest/i.test(c)) || "India",
      category: "government",
      source: sourceLabel,
      url: decodeHtml(tag(block, "link")),
      postedAt: pubDate ? new Date(pubDate).toISOString() : "",
      description: decodeHtml(tag(block, "description")).slice(0, 260),
    };
  }).filter((j) => j.title && j.url);
}

const fetchIndGovtJobs = () => fetchRssFeed("https://www.indgovtjobs.in/feeds/posts/default?alt=rss", "IndGovtJobs (RSS)");
const fetchSarkariMap = () => fetchRssFeed("https://sarkarimap.com/feed/", "SarkariMap (RSS)");

const ATS_FETCHERS = {
  greenhouse: fetchGreenhouse,
  lever: fetchLever,
  ashby: fetchAshby,
  smartrecruiters: fetchSmartRecruiters,
  workable: fetchWorkable,
};

export async function searchJobs(
  rawQuery = "",
  { category = "all", country = "all", city = "", platform = "all", board = "", experienceLevel = "any", experienceYears = "", savedJobs = [] } = {}
) {
  const query = rawQuery.trim();
  const cityLower = city.trim().toLowerCase();
  const qWords = query.toLowerCase().split(/\s+/).filter(Boolean);
  const countryKey = Object.hasOwn(COUNTRY_PATTERNS, country) ? country : "all";
  const countryRe = COUNTRY_PATTERNS[countryKey];
  const saved = Array.isArray(savedJobs) ? savedJobs : [];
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

    if (platform === "twitter") {
      tasks.push({
        label: "X / Twitter API",
        promise: fetchXJobs(query, countryKey, experienceLevel, experienceYears),
      });
    } else if (platform === "all" && process.env.X_BEARER_TOKEN) {
      tasks.push({
        label: "X / Twitter API",
        promise: fetchXJobs(query, countryKey, experienceLevel, experienceYears),
      });
    }

    if (platform === "linkedin") {
      warnings.push("LinkedIn does not offer an open public job-search API for individual developers (partner approval is required). Use the pre-filtered LinkedIn Jobs link below.");
    }
    if (platform === "naukri") {
      warnings.push("Naukri does not offer an open public job-search API for individual developers (employer/partner access is required). Use the pre-filtered Naukri link below.");
    }
  }

  if (wantGovt && (platform === "all" || platform === "indgovtjobs" || platform === "sarkarimap")) {
    if (countryKey === "all" || countryKey === "india") {
      if (platform === "all" || platform === "indgovtjobs") {
        tasks.push({ label: "IndGovtJobs", promise: fetchIndGovtJobs() });
      }
      if (platform === "all" || platform === "sarkarimap") {
        tasks.push({ label: "SarkariMap", promise: fetchSarkariMap() });
      }
    } else if (category === "government") {
      warnings.push("IndGovtJobs, SarkariMap, UPSC, SSC, Railway, and PSU feeds are India-only; official links for your selected country are shown below.");
    }
  }

  const settled = await Promise.allSettled(tasks.map((t) => t.promise));
  const rawResults = [];
  settled.forEach((res, i) => {
    if (res.status === "fulfilled") rawResults.push(...res.value);
    else if (res.reason?.skipped) warnings.push("Live X / Twitter API search requires X_BEARER_TOKEN in server/.env (from developer.x.com). Use the pre-filled X / Twitter Jobs link below.");
    else warnings.push(`${tasks[i].label} unavailable (${res.reason?.message || "timeout"}).`);
  });

  // Keyword, city, experience, and country filtering (keep matching government notifications generous so Indian govt titles surface easily).
  const cityAliases = cityLower === "bengaluru" || cityLower === "bangalore"
    ? ["bengaluru", "bangalore"]
    : cityLower === "gurugram" || cityLower === "gurgaon"
      ? ["gurugram", "gurgaon"]
      : cityLower ? [cityLower] : [];

  const filtered = rawResults.filter((job) => {
    const haystack = `${job.title} ${job.company} ${job.location} ${job.description}`.toLowerCase();
    if (qWords.length > 0 && !qWords.some((w) => haystack.includes(w))) return false;
    if (job.category !== "government" && !matchesExperience(job, experienceLevel, experienceYears)) return false;
    if (cityAliases.length > 0 && job.category !== "government") {
      if (!cityAliases.some((c) => `${job.location} ${job.title}`.toLowerCase().includes(c))) return false;
    }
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

  const portals = portalLinks(query, countryKey, { experienceLevel, experienceYears })
    .filter((p) => category === "all" || p.category === category);
  return { jobs: enriched, portals, warnings };
}
