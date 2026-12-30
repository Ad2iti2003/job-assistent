"""
FastAPI + APScheduler microservice for the Python Job Assistant engine.
Runs locally on http://127.0.0.1:5002 and is proxied by the Express server.
"""

from __future__ import annotations

import os
import threading
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import uvicorn
from apscheduler.schedulers.background import BackgroundScheduler
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

ROOT_DIR = Path(__file__).resolve().parent.parent
ENV_FILE = ROOT_DIR / "server" / ".env"


def _load_env_file(path: Path) -> None:
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        os.environ.setdefault(key.strip(), val.strip().strip('"').strip("'"))


_load_env_file(ENV_FILE)

import agent  # noqa: E402

JOB_ID = "auto_discover_and_match"
scheduler = BackgroundScheduler()
_run_lock = threading.Lock()
_is_running = False


def _scheduled_run(trigger: str = "scheduled") -> dict[str, Any] | None:
    global _is_running
    if not _run_lock.acquire(blocking=False):
        return None
    _is_running = True
    try:
        return agent.run_pipeline(trigger=trigger)
    finally:
        _is_running = False
        _run_lock.release()


def _apply_schedule(cfg: dict[str, Any]) -> None:
    if scheduler.get_job(JOB_ID):
        scheduler.remove_job(JOB_ID)
    if cfg.get("enabled"):
        minutes = max(5, min(1440, int(cfg.get("intervalMinutes") or 60)))
        scheduler.add_job(
            _scheduled_run,
            "interval",
            minutes=minutes,
            id=JOB_ID,
            args=["scheduled"],
            replace_existing=True,
        )


@asynccontextmanager
async def lifespan(app: FastAPI):
    scheduler.start()
    _apply_schedule(agent.load_config())
    try:
        yield
    finally:
        scheduler.shutdown(wait=False)


app = FastAPI(title="Job Assistant Python Engine", lifespan=lifespan)


class MatchRequest(BaseModel):
    resume: str = ""
    resumePath: str = ""
    job: str = ""


class ParseResumeRequest(BaseModel):
    resumePath: str = ""
    filename: str = ""


class RunNowRequest(BaseModel):
    resumePath: str = ""
    config: dict[str, Any] | None = None
    appliedUrls: list[str] = []
    previousHistory: list[dict[str, Any]] = []


def _resolve_safe_resume_path(raw_path: str) -> Path | None:
    if not raw_path:
        return None
    allowed_root = (ROOT_DIR / "server" / "data").resolve()
    candidate = Path(raw_path).resolve()
    try:
        candidate.relative_to(allowed_root)
    except ValueError:
        raise HTTPException(status_code=403, detail="Invalid resume path.")
    if not candidate.exists() or not candidate.is_file():
        return None
    return candidate


def _package_available(name: str) -> bool:
    try:
        __import__(name)
        return True
    except Exception:
        return False


@app.get("/health")
def health() -> dict[str, Any]:
    job = scheduler.get_job(JOB_ID)
    cfg = agent.load_config()
    return {
        "ok": True,
        "running": _is_running,
        "schedulerEnabled": bool(cfg.get("enabled")),
        "intervalMinutes": cfg.get("intervalMinutes", 60),
        "nextRunAt": job.next_run_time.isoformat() if job and job.next_run_time else None,
        "pymupdf": _package_available("pymupdf"),
        "sentenceTransformers": _package_available("sentence_transformers"),
        "apscheduler": _package_available("apscheduler"),
        "adzunaConfigured": agent.check_adzuna_configured(),
        "embeddingModel": agent.get_model_status(),
    }


@app.get("/config")
def get_config() -> dict[str, Any]:
    return {"config": agent.load_config()}


@app.put("/config")
def update_config(payload: dict[str, Any]) -> dict[str, Any]:
    cfg = agent.save_config(payload)
    _apply_schedule(cfg)
    job = scheduler.get_job(JOB_ID)
    return {
        "config": cfg,
        "nextRunAt": job.next_run_time.isoformat() if job and job.next_run_time else None,
    }


@app.get("/matches")
def get_matches() -> dict[str, Any]:
    return agent.load_matches()


@app.post("/run-now")
def run_now(body: RunNowRequest | None = None) -> dict[str, Any]:
    if body and body.resumePath:
        resume_file = _resolve_safe_resume_path(body.resumePath)
        if not resume_file:
            raise HTTPException(status_code=404, detail="Uploaded resume file not found.")
        cfg = dict(agent.DEFAULT_CONFIG)
        if body.config:
            cfg.update({k: body.config[k] for k in agent.DEFAULT_CONFIG if k in body.config})
        cfg["autoApplyEnabled"] = False
        parsed = agent.parse_resume_file(resume_file)
        state: dict[str, Any] = {
            "config": cfg,
            "trigger": "manual",
            "warnings": [],
            "resume": {
                "filename": resume_file.name,
                "parser": parsed["parser"],
                "pages": parsed["pages"],
                "text": parsed["text"],
            },
            "applied_urls": set(body.appliedUrls or []),
        }
        state = agent.discover_jobs_node(state)
        state = agent.match_jobs_node(state)
        # Filter out this user's already-applied jobs without reading any global jobs.json.
        applied_set = state["applied_urls"]
        min_score = max(0, min(100, int(cfg.get("minScore") or 0)))
        max_results = max(5, min(100, int(cfg.get("maxResults") or 30)))
        shortlisted = [
            j for j in state.get("scored_jobs", [])
            if j.get("matchScore", 0) >= min_score and (not j.get("url") or j["url"] not in applied_set)
        ][:max_results]
        from datetime import datetime, timezone
        ran_at = datetime.now(timezone.utc).isoformat()
        history_entry = {
            "ranAt": ran_at,
            "trigger": "manual",
            "scanned": len(state.get("raw_jobs", [])),
            "shortlisted": len(shortlisted),
            "modelUsed": state.get("model_used"),
        }
        return {
            "lastRunAt": ran_at,
            "modelUsed": state.get("model_used"),
            "totalScanned": len(state.get("raw_jobs", [])),
            "matches": shortlisted,
            "autoApplyResults": [],
            "warnings": state.get("warnings", []),
            "history": ([history_entry] + (body.previousHistory or []))[:20],
        }
    result = _scheduled_run(trigger="manual")
    if result is None:
        raise HTTPException(status_code=409, detail="Automation run is already in progress.")
    return result


@app.post("/parse-resume")
def parse_saved_resume(body: ParseResumeRequest | None = None) -> dict[str, Any]:
    if body and body.resumePath:
        path = _resolve_safe_resume_path(body.resumePath)
        filename = body.filename or (path.name if path else "")
    else:
        path, filename = agent.get_saved_resume_path()
    if not path:
        raise HTTPException(status_code=404, detail="No resume saved in Document Vault yet.")
    parsed = agent.parse_resume_file(path)
    return {
        "filename": filename,
        "parser": parsed["parser"],
        "pages": parsed["pages"],
        "characters": len(parsed["text"]),
        "preview": parsed["text"][:1000],
    }


@app.post("/match-score")
def match_score(body: MatchRequest) -> dict[str, Any]:
    resume_text = body.resume.strip()
    if not resume_text and body.resumePath:
        path = _resolve_safe_resume_path(body.resumePath)
        if path:
            resume_text = agent.parse_resume_file(path)["text"]
    if not resume_text or not body.job.strip():
        raise HTTPException(status_code=400, detail="Provide both resume and job description.")
    scores, model_used = agent.score_texts(resume_text, [body.job])
    return {"score": scores[0], "modelUsed": model_used}


if __name__ == "__main__":
    port = int(os.getenv("PYTHON_AGENT_PORT", "5002"))
    uvicorn.run(app, host="127.0.0.1", port=port)
