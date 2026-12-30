import { useState } from "react";
import { IconBolt, IconBrand, IconCheck, IconFile, IconSparkle } from "./icons.jsx";

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const endpoint = mode === "signup" ? "/api/auth/signup" : "/api/auth/login";
      const payload = mode === "signup" ? { name, email, password } : { email, password };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Authentication failed.");
      onAuthenticated(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <section className="auth-hero">
          <div className="auth-brand">
            <span className="auth-brand-mark"><IconBrand size={20} /></span>
            <span className="brand-text" style={{ color: "#fff" }}>JOBPILOT</span>
          </div>

          <div className="auth-hero-copy">
            <span className="badge" style={{ background: "rgba(255,255,255,0.18)", color: "#fff", alignSelf: "flex-start" }}>
              PRIVATE MULTI-USER WORKSPACE
            </span>
            <h1>Your resume, matches, and tracked jobs stay strictly yours.</h1>
            <p>
              Every account gets isolated storage in a private database and a private document vault. Nobody else can view your resume, profile details, or applications.
            </p>
          </div>

          <div className="auth-features">
            <div className="auth-feature">
              <span className="auth-feature-icon"><IconSparkle size={15} /></span>
              <span>Evidence-verified resume matching &amp; drafting</span>
            </div>
            <div className="auth-feature">
              <span className="auth-feature-icon"><IconFile size={15} /></span>
              <span>Isolated per-user profile &amp; Document Vault</span>
            </div>
            <div className="auth-feature">
              <span className="auth-feature-icon"><IconBolt size={15} /></span>
              <span>Live ATS &amp; government job discovery tracker</span>
            </div>
          </div>
        </section>

        <section className="auth-form-panel">
          <div className="seg-tabs" role="tablist" style={{ alignSelf: "flex-start" }}>
            <button
              type="button"
              className={mode === "login" ? "active" : ""}
              onClick={() => { setMode("login"); setError(""); }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={mode === "signup" ? "active" : ""}
              onClick={() => { setMode("signup"); setError(""); }}
            >
              Create Account
            </button>
          </div>

          <div>
            <h2 style={{ fontSize: "1.35rem", marginBottom: 4 }}>
              {mode === "signup" ? "Create your private account" : "Welcome back"}
            </h2>
            <p className="hint" style={{ margin: 0 }}>
              {mode === "signup"
                ? "Start tracking applications and matching resumes in your own isolated space."
                : "Sign in to access your saved profile, resume vault, and job tracker."}
            </p>
          </div>

          <form onSubmit={submit} className="auth-form">
            {mode === "signup" && (
              <label>
                <span>Full name</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Aditi Sharma"
                  autoComplete="name"
                  required
                />
              </label>
            )}

            <label>
              <span>Email address</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </label>

            <label>
              <span>Password</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "signup" ? "Minimum 8 characters" : "Enter your password"}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                minLength={mode === "signup" ? 8 : undefined}
                required
              />
            </label>

            {error && <div className="chat-error">{error}</div>}

            <button type="submit" disabled={busy} style={{ width: "100%", padding: "11px 16px" }}>
              <IconCheck size={15} />
              {busy
                ? (mode === "signup" ? "Creating account…" : "Signing in…")
                : (mode === "signup" ? "Create Account & Continue" : "Sign In")}
            </button>
          </form>

          <p className="hint" style={{ margin: 0 }}>
            Passwords are hashed with per-user salted <code>scrypt</code> and sessions use <code>HttpOnly</code> cookies.
          </p>
        </section>
      </div>
    </div>
  );
}
