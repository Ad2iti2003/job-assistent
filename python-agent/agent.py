"""
Plain Python Job Discovery & Matching Agent (LangGraph-ready node design).

Each step accepts and returns a shared `state` dict, so when you're ready to
upgrade to LangGraph you can register these exact functions as graph nodes:
    graph.add_node("parse_resume", parse_resume_node)
    graph.add_node("discover_jobs", discover_jobs_node)
    graph.add_node("match_jobs", match_jobs_node)
    graph.add_node("shortlist", shortlist_node)
"""

from __future__ import annotations

import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import requests

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "server" / "data"
DOCS_DIR = DATA_DIR / "docs"
DOCS_META_FILE = DATA_DIR / "docs-meta.json"
JOBS_FILE = DATA_DIR / "jobs.json"
AUTO_CONFIG_FILE = DATA_DIR / "auto-config.json"
AUTO_MATCHES_FILE = DATA_DIR / "auto-matches.json"

NODE_API_BASE = os.getenv("NODE_API_BASE", "http://127.0.0.1:5001")
MODEL_NAME = os.getenv("EMBEDDING_MODEL", "all-MiniLM-L6-v2")

ADZUNA_COUNTRIES = {
    "india": "in",
    "all": "in",
    "us": "us",
    "uk": "gb",
    "canada": "ca",
    "germany": "de",
    "singapore": "sg",
    "australia": "au",
}

DEFAULT_GREENHOUSE_BOARDS = [
    ("razorpaysoftwareprivatelimited", "Razorpay"),
    ("groww", "Groww"),
    ("stripe", "Stripe"),
    ("mongodb", "MongoDB"),
]

DEFAULT_LEVER_BOARDS = [
    ("meesho", "Meesho"),
    ("cred", "CRED"),
    ("paytm", "Paytm"),
]

DEFAULT_CONFIG: dict[str, Any] = {
    "enabled": False,
    "intervalMinutes": 60,
    "query": "software engineer",
    "country": "india",
    "city": "",
    "category": "all",
    "experienceLevel": "fresher",
    "experienceYears": "0",
    "minScore": 30,
    "maxResults": 30,
    "autoApplyEnabled": False,
    "autoApplyThreshold": 60,
    "autoApplySubmit": False,
    "autoApplyMaxPerRun": 3,
}

# Lazy-loaded local embedding model singleton.
_embed_model = None
_embed_error: str | None = None


def _read_json(path: Path, fallback: Any) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return fallback


def _write_json(path: Path, data: Any) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")


def load_config() -> dict[str, Any]:
    cfg = dict(DEFAULT_CONFIG)
    saved = _read_json(AUTO_CONFIG_FILE, {})
    if isinstance(saved, dict):
        for key in DEFAULT_CONFIG:
            if key in saved:
                cfg[key] = saved[key]
    return cfg


def save_config(patch: dict[str, Any]) -> dict[str, Any]:
    cfg = load_config()
    for key in DEFAULT_CONFIG:
        if key in patch:
            cfg[key] = patch[key]
    cfg["intervalMinutes"] = max(5, min(1440, int(cfg.get("intervalMinutes") or 60)))
    cfg["minScore"] = max(0, min(100, int(cfg.get("minScore") or 0)))
    cfg["maxResults"] = max(5, min(100, int(cfg.get("maxResults") or 30)))
    cfg["enabled"] = bool(cfg.get("enabled"))
    cfg["autoApplyEnabled"] = bool(cfg.get("autoApplyEnabled"))
    cfg["autoApplyThreshold"] = max(1, min(100, int(cfg.get("autoApplyThreshold") or 60)))
    cfg["autoApplySubmit"] = bool(cfg.get("autoApplySubmit"))
    cfg["autoApplyMaxPerRun"] = max(1, min(10, int(cfg.get("autoApplyMaxPerRun") or 3)))
    _write_json(AUTO_CONFIG_FILE, cfg)
    return cfg


def load_matches() -> dict[str, Any]:
    return _read_json(
        AUTO_MATCHES_FILE,
        {
            "lastRunAt": None,
            "modelUsed": None,
            "totalScanned": 0,
            "matches": [],
            "autoApplyResults": [],
            "attemptedUrls": [],
            "warnings": [],
            "history": [],
        },
    )


def get_saved_resume_path() -> tuple[Path | None, str]:
    meta = _read_json(DOCS_META_FILE, {})
    info = meta.get("resume") if isinstance(meta, dict) else None
    if not info or not info.get("storedName"):
        return None, ""
    full = DOCS_DIR / info["storedName"]
    if not full.exists():
        return None, ""
    return full, info.get("filename", full.name)


def parse_resume_file(file_path: Path) -> dict[str, Any]:
    """Parse PDF with PyMuPDF (fitz), DOCX with python-docx, or TXT/MD as UTF-8."""
    ext = file_path.suffix.lower()
    if ext == ".pdf":
        import pymupdf  # PyMuPDF

        doc = pymupdf.open(str(file_path))
        try:
            pages = [page.get_text("text") for page in doc]
            text = "\n".join(pages).strip()
            return {"parser": "PyMuPDF", "pages": len(doc), "text": text}
        finally:
            doc.close()

    if ext == ".docx":
        from docx import Document

        doc = Document(str(file_path))
        text = "\n".join(p.text for p in doc.paragraphs).strip()
        return {"parser": "python-docx", "pages": 1, "text": text}

    text = file_path.read_text(encoding="utf-8", errors="ignore").strip()
    return {"parser": "utf-8", "pages": 1, "text": text}


def _get_embed_model():
    global _embed_model, _embed_error
    if _embed_model is not None:
        return _embed_model
    try:
        from sentence_transformers import SentenceTransformer

        _embed_model = SentenceTransformer(MODEL_NAME)
        _embed_error = None
        return _embed_model
    except Exception as exc:
        _embed_error = str(exc)
        return None


def score_texts(resume_text: str, job_texts: list[str]) -> tuple[list[float], str]:
    """Compute local cosine similarity scores (0..100) via sentence-transformers."""
    if not resume_text.strip() or not job_texts:
        return [0.0] * len(job_texts), "none"

    model = _get_embed_model()
    if model is not None:
        try:
            import numpy as np

            r_vec = model.encode([resume_text[:4000]], normalize_embeddings=True)[0]
            j_vecs = model.encode([t[:2000] for t in job_texts], normalize_embeddings=True)
            sims = np.dot(j_vecs, r_vec)
            # Map typical MiniLM cosine similarity (0.15..0.75) to intuitive 0..100% scale.
            scores = [round(float(max(0.0, min(100.0, (s - 0.05) / 0.70 * 100.0))), 1) for s in sims]
            return scores, f"sentence-transformers ({MODEL_NAME})"
        except Exception as exc:
            global _embed_error
            _embed_error = str(exc)

    # Lightweight local fallback when model cannot be loaded (e.g. offline first run).
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity

    vec = TfidfVectorizer(stop_words="english", max_features=3000)
    mat = vec.fit_transform([resume_text] + job_texts)
    sims = cosine_similarity(mat[0:1], mat[1:]).flatten()
    scores = [round(float(max(0.0, min(100.0, s * 160.0))), 1) for s in sims]
    return scores, "tfidf-fallback"


def check_adzuna_configured() -> bool:
    return bool(os.getenv("ADZUNA_APP_ID") and os.getenv("ADZUNA_APP_KEY"))


def _fetch_adzuna(cfg: dict[str, Any]) -> list[dict[str, Any]]:
    app_id = os.getenv("ADZUNA_APP_ID")
    app_key = os.getenv("ADZUNA_APP_KEY")
    if not app_id or not app_key:
        return []
    cc = ADZUNA_COUNTRIES.get(cfg.get("country", "india"), "in")
    params: dict[str, Any] = {
        "app_id": app_id,
        "app_key": app_key,
        "results_per_page": 25,
        "what": cfg.get("query") or "software engineer",
    }
    if cfg.get("city"):
        params["where"] = cfg["city"]
    res = requests.get(f"https://api.adzuna.com/v1/api/jobs/{cc}/search/1", params=params, timeout=10)
    res.raise_for_status()
    items = []
    for j in res.json().get("results", []):
        items.append({
            "title": j.get("title", ""),
            "company": (j.get("company") or {}).get("display_name", ""),
            "location": (j.get("location") or {}).get("display_name", ""),
            "category": "private",
            "source": "Adzuna API",
            "url": j.get("redirect_url", ""),
            "postedAt": j.get("created", ""),
            "description": re.sub(r"\s+", " ", j.get("description") or "").strip()[:320],
        })
    return items


def _fetch_greenhouse_lever_direct(cfg: dict[str, Any]) -> tuple[list[dict[str, Any]], list[str]]:
    items: list[dict[str, Any]] = []
    warnings: list[str] = []
    for slug, name in DEFAULT_GREENHOUSE_BOARDS:
        try:
            r = requests.get(f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs", timeout=8)
            r.raise_for_status()
            for j in r.json().get("jobs", []):
                items.append({
                    "title": j.get("title", ""),
                    "company": name,
                    "location": (j.get("location") or {}).get("name", ""),
                    "category": "private",
                    "source": f"Greenhouse ({slug})",
                    "url": j.get("absolute_url", ""),
                    "postedAt": j.get("updated_at") or j.get("first_published") or "",
                    "description": "",
                })
        except Exception as exc:
            warnings.append(f"Greenhouse {slug} skipped: {exc}")

    for slug, name in DEFAULT_LEVER_BOARDS:
        try:
            r = requests.get(f"https://api.lever.co/v0/postings/{slug}?mode=json", timeout=8)
            r.raise_for_status()
            for j in r.json() if isinstance(r.json(), list) else []:
                items.append({
                    "title": j.get("text", ""),
                    "company": name,
                    "location": (j.get("categories") or {}).get("location", ""),
                    "category": "private",
                    "source": f"Lever ({slug})",
                    "url": j.get("hostedUrl") or j.get("applyUrl") or "",
                    "postedAt": "",
                    "description": re.sub(r"\s+", " ", j.get("descriptionPlain") or "").strip()[:260],
                })
        except Exception as exc:
            warnings.append(f"Lever {slug} skipped: {exc}")
    return items, warnings


def parse_resume_node(state: dict[str, Any]) -> dict[str, Any]:
    path, filename = get_saved_resume_path()
    if not path:
        state["warnings"].append("No resume saved in Document Vault yet. Upload a resume in My Profile & Docs or Match & Apply.")
        state["resumeText"] = ""
        state["resumeFile"] = ""
        return state
    parsed = parse_resume_file(path)
    state["resumeText"] = parsed["text"]
    state["resumeFile"] = filename
    state["resumeParser"] = parsed["parser"]
    return state


def discover_jobs_node(state: dict[str, Any]) -> dict[str, Any]:
    cfg = state["config"]
    collected: list[dict[str, Any]] = []

    # 1. Adzuna free-tier API (if ADZUNA_APP_ID & ADZUNA_APP_KEY are configured).
    if check_adzuna_configured():
        try:
            collected.extend(_fetch_adzuna(cfg))
        except Exception as exc:
            state["warnings"].append(f"Adzuna API error: {exc}")

    # 2. Reuse existing Node /api/search-jobs (16 ATS boards + IndGovtJobs + SarkariMap + Remotive + Arbeitnow).
    used_node = False
    try:
        r = requests.get(
            f"{NODE_API_BASE}/api/search-jobs",
            params={
                "q": cfg.get("query", ""),
                "category": cfg.get("category", "all"),
                "country": cfg.get("country", "india"),
                "city": cfg.get("city", ""),
                "platform": "all",
                "experienceLevel": cfg.get("experienceLevel", "fresher"),
                "experienceYears": cfg.get("experienceYears", "0"),
            },
            timeout=25,
        )
        if r.ok:
            data = r.json()
            collected.extend(data.get("jobs", []))
            used_node = True
    except Exception:
        pass

    # 3. Direct Greenhouse & Lever fallback when Node API isn't reachable.
    if not used_node:
        gh_lv, warn = _fetch_greenhouse_lever_direct(cfg)
        collected.extend(gh_lv)
        state["warnings"].extend(warn)

    # Deduplicate by URL (or title+company).
    seen: set[str] = set()
    unique: list[dict[str, Any]] = []
    for job in collected:
        key = (job.get("url") or f"{job.get('title')}|{job.get('company')}").strip().lower()
        if not key or key in seen:
            continue
        seen.add(key)
        unique.append(job)

    state["jobs"] = unique
    return state


def match_jobs_node(state: dict[str, Any]) -> dict[str, Any]:
    jobs = state.get("jobs", [])
    resume_text = state.get("resumeText", "")
    if not jobs or not resume_text:
        state["scoredJobs"] = [{**j, "matchScore": 0.0} for j in jobs]
        state["modelUsed"] = "none"
        return state

    job_texts = [
        f"{j.get('title', '')} {j.get('company', '')} {j.get('location', '')} {j.get('description', '')}"
        for j in jobs
    ]
    scores, model_used = score_texts(resume_text, job_texts)
    state["modelUsed"] = model_used
    state["scoredJobs"] = [{**j, "matchScore": s} for j, s in zip(jobs, scores)]
    return state


def shortlist_node(state: dict[str, Any]) -> dict[str, Any]:
    cfg = state["config"]
    tracked = _read_json(JOBS_FILE, [])
    applied_urls = {j.get("url") for j in tracked if isinstance(j, dict) and j.get("status") == "applied" and j.get("url")}

    min_score = float(cfg.get("minScore") or 0)
    max_results = int(cfg.get("maxResults") or 30)

    unapplied = [j for j in state.get("scoredJobs", []) if j.get("url") not in applied_urls]
    unapplied.sort(key=lambda j: (j.get("matchScore", 0), j.get("postedAt") or ""), reverse=True)
    matched = [j for j in unapplied if j.get("matchScore", 0) >= min_score][:max_results]

    now = datetime.now(timezone.utc).isoformat()
    prev = load_matches()
    history = list(prev.get("history", []))
    history.insert(0, {
        "ranAt": now,
        "trigger": state.get("trigger", "manual"),
        "scanned": len(state.get("jobs", [])),
        "shortlisted": len(matched),
        "modelUsed": state.get("modelUsed", "none"),
        "query": cfg.get("query", ""),
    })

    result = {
        "lastRunAt": now,
        "trigger": state.get("trigger", "manual"),
        "resumeFile": state.get("resumeFile", ""),
        "resumeParser": state.get("resumeParser", ""),
        "modelUsed": state.get("modelUsed", "none"),
        "totalScanned": len(state.get("jobs", [])),
        "matches": matched,
        "autoApplyResults": list(prev.get("autoApplyResults", []))[:30],
        "attemptedUrls": list(prev.get("attemptedUrls", []))[-200:],
        "warnings": state.get("warnings", [])[:8],
        "history": history[:20],
    }
    _write_json(AUTO_MATCHES_FILE, result)
    state["result"] = result
    return state


def auto_apply_node(state: dict[str, Any]) -> dict[str, Any]:
    """Automatically open, fill, and optionally submit unapplied private jobs >= threshold."""
    cfg = state["config"]
    result = state["result"]
    if not cfg.get("autoApplyEnabled"):
        return state

    threshold = float(cfg.get("autoApplyThreshold") or 60)
    max_per_run = int(cfg.get("autoApplyMaxPerRun") or 3)
    auto_submit = bool(cfg.get("autoApplySubmit"))
    attempted = set(result.get("attemptedUrls", []))

    eligible = [
        j for j in result.get("matches", [])
        if j.get("matchScore", 0) >= threshold
        and j.get("category") != "government"
        and j.get("url")
        and j.get("url") not in attempted
    ][:max_per_run]

    if not eligible:
        return state

    new_logs: list[dict[str, Any]] = []
    for job in eligible:
        url = job["url"]
        attempted.add(url)
        now = datetime.now(timezone.utc).isoformat()
        try:
            res = requests.post(
                f"{NODE_API_BASE}/api/fill",
                json={"url": url, "values": {}, "autoSubmit": auto_submit, "attachDocs": True},
                timeout=90,
            )
            data = res.json() if res.headers.get("content-type", "").startswith("application/json") else {}
            if not res.ok:
                new_logs.append({
                    "ranAt": now,
                    "title": job.get("title", ""),
                    "company": job.get("company", ""),
                    "url": url,
                    "matchScore": job.get("matchScore", 0),
                    "status": "error",
                    "filledCount": 0,
                    "attachedCount": 0,
                    "message": data.get("error") or f"HTTP {res.status_code}",
                })
                continue

            submitted = bool(data.get("submitted"))
            filled_count = len(data.get("filled") or [])
            attached_count = len(data.get("attached") or [])
            msg = data.get("submitMessage") or (
                "Filled and paused for your review." if filled_count or attached_count else "No form fields found on posting page."
            )
            status = "submitted" if submitted else ("filled_review" if (filled_count or attached_count) else "manual_needed")

            if submitted:
                requests.post(
                    f"{NODE_API_BASE}/api/jobs",
                    json={
                        "title": job.get("title", ""),
                        "company": job.get("company", ""),
                        "category": job.get("category", "private"),
                        "source": job.get("source", "auto-pilot"),
                        "location": job.get("location", ""),
                        "url": url,
                        "status": "applied",
                    },
                    timeout=10,
                )

            new_logs.append({
                "ranAt": now,
                "title": job.get("title", ""),
                "company": job.get("company", ""),
                "url": url,
                "matchScore": job.get("matchScore", 0),
                "status": status,
                "filledCount": filled_count,
                "attachedCount": attached_count,
                "message": msg,
            })
        except Exception as exc:
            new_logs.append({
                "ranAt": now,
                "title": job.get("title", ""),
                "company": job.get("company", ""),
                "url": url,
                "matchScore": job.get("matchScore", 0),
                "status": "error",
                "filledCount": 0,
                "attachedCount": 0,
                "message": str(exc),
            })

    result["autoApplyResults"] = (new_logs + result.get("autoApplyResults", []))[:30]
    result["attemptedUrls"] = list(attempted)[-200:]
    _write_json(AUTO_MATCHES_FILE, result)
    state["result"] = result
    return state


def run_pipeline(trigger: str = "manual", config_override: dict[str, Any] | None = None) -> dict[str, Any]:
    """Execute the plain-Python sequential agent pipeline."""
    cfg = config_override if config_override is not None else load_config()
    state: dict[str, Any] = {
        "config": cfg,
        "trigger": trigger,
        "warnings": [],
    }
    for node in (parse_resume_node, discover_jobs_node, match_jobs_node, shortlist_node, auto_apply_node):
        state = node(state)
    return state["result"]


def get_model_status() -> dict[str, Any]:
    return {
        "loaded": _embed_model is not None,
        "modelName": MODEL_NAME,
        "error": _embed_error,
    }
