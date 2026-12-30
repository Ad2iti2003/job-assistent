// Multi-user authentication & session management using Node built-in crypto + SQLite.
// Passwords are hashed with scrypt + unique salt. Session tokens are opaque CSPRNG values
// stored SHA-256-hashed in SQLite and delivered via HttpOnly, SameSite=Lax cookies.
import crypto from "node:crypto";
import { db } from "./db.js";

const COOKIE_NAME = "jobpilot_session";
const SESSION_DAYS = Math.max(1, Math.min(90, Number(process.env.SESSION_DAYS) || 14));
const COOKIE_SECURE = process.env.COOKIE_SECURE === "1" || process.env.NODE_ENV === "production";

const hashToken = (token) => crypto.createHash("sha256").update(String(token)).digest("hex");

function hashPassword(password) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString("hex");
    crypto.scrypt(password, salt, 64, (err, derived) => {
      if (err) return reject(err);
      resolve(`${salt}:${derived.toString("hex")}`);
    });
  });
}

function verifyPassword(password, stored) {
  return new Promise((resolve) => {
    const parts = String(stored || "").split(":");
    if (parts.length !== 2) return resolve(false);
    const [salt, keyHex] = parts;
    const expected = Buffer.from(keyHex, "hex");
    crypto.scrypt(password, salt, expected.length, (err, derived) => {
      if (err || derived.length !== expected.length) return resolve(false);
      resolve(crypto.timingSafeEqual(derived, expected));
    });
  });
}

function parseCookies(header = "") {
  const out = {};
  for (const part of String(header).split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function setSessionCookie(res, token, maxAgeSeconds) {
  const attrs = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (COOKIE_SECURE) attrs.push("Secure");
  res.setHeader("Set-Cookie", attrs.join("; "));
}

function clearSessionCookie(res) {
  const attrs = [
    `${COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (COOKIE_SECURE) attrs.push("Secure");
  res.setHeader("Set-Cookie", attrs.join("; "));
}

function purgeExpiredSessions() {
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(new Date().toISOString());
}

function createSession(userId, res) {
  purgeExpiredSessions();
  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
  db.prepare(
    "INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)"
  ).run(tokenHash, userId, expiresAt.toISOString(), now.toISOString());
  setSessionCookie(res, token, SESSION_DAYS * 86_400);
}

function publicUser(row) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    createdAt: row.created_at,
  };
}

// Simple per-IP in-memory rate limit for auth routes.
const attempts = new Map();
function checkRateLimit(req, res, limit = 20, windowMs = 15 * 60_000) {
  const ip = req.ip || req.socket?.remoteAddress || "unknown";
  const now = Date.now();
  const entry = attempts.get(ip);
  if (!entry || now > entry.resetAt) {
    attempts.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  entry.count += 1;
  if (entry.count > limit) {
    res.status(429).json({ error: "Too many auth attempts. Please wait a few minutes and try again." });
    return false;
  }
  return true;
}

export function getSessionUser(req) {
  const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
  if (!token) return null;
  const row = db.prepare(`
    SELECT u.id, u.email, u.name, u.created_at, s.expires_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?
  `).get(hashToken(token));
  if (!row) return null;
  if (row.expires_at <= new Date().toISOString()) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
    return null;
  }
  return publicUser(row);
}

export function requireAuth(req, res, next) {
  const user = getSessionUser(req);
  if (!user) {
    return res.status(401).json({ error: "Authentication required. Please sign in." });
  }
  req.user = user;
  next();
}

const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

export function registerAuthRoutes(app) {
  app.get("/api/auth/me", (req, res) => {
    const user = getSessionUser(req);
    if (!user) return res.status(401).json({ error: "Not signed in." });
    res.json({ user });
  });

  app.post("/api/auth/signup", async (req, res) => {
    if (!checkRateLimit(req, res, 15)) return;
    const name = String(req.body?.name || "").trim().slice(0, 80);
    const email = String(req.body?.email || "").trim().toLowerCase().slice(0, 160);
    const password = String(req.body?.password || "");

    if (!name || name.length < 2) {
      return res.status(400).json({ error: "Enter your name (at least 2 characters)." });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: "Enter a valid email address." });
    }
    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: "Password must be at least 8 characters." });
    }

    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
    if (existing) {
      return res.status(409).json({ error: "An account with that email already exists. Try signing in." });
    }

    try {
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const passwordHash = await hashPassword(password);
      db.prepare(
        "INSERT INTO users (id, email, name, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
      ).run(id, email, name, passwordHash, now, now);

      createSession(id, res);
      res.status(201).json({
        user: { id, email, name, createdAt: now },
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Could not create account." });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    if (!checkRateLimit(req, res, 20)) return;
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");

    if (!isValidEmail(email) || !password) {
      return res.status(400).json({ error: "Enter both email and password." });
    }

    const row = db.prepare(
      "SELECT id, email, name, password_hash, created_at FROM users WHERE email = ?"
    ).get(email);
    const ok = row ? await verifyPassword(password, row.password_hash) : false;
    if (!ok) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    createSession(row.id, res);
    res.json({ user: publicUser(row) });
  });

  app.post("/api/auth/logout", (req, res) => {
    const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
    if (token) {
      db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });
}
