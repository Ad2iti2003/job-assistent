import { useEffect, useRef, useState } from "react";
import { IconChat, IconSparkle } from "./icons.jsx";

const STARTERS = [
  "What's missing in my profile?",
  "How do I apply on Nokia or Workday?",
  "How can I improve my match score?",
  "Which govt portals should I check?",
];

export default function Chatbot({ tab, report, resumeFile, url, onNavigate }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content: "Hi! I'm your JobPilot AI Assistant. Ask me about your saved profile, match score, filling job portals, or finding private and government jobs.",
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef(null);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open, sending]);

  const buildMatchSummary = () => {
    if (!report) return "";
    const missing = (report.results || []).filter((r) => r.status === "missing").map((r) => r.skill);
    const partial = (report.results || []).filter((r) => r.status === "partial").map((r) => r.skill);
    return `${report.title || "Role"}${report.company ? ` at ${report.company}` : ""}: ${report.score}% match. Missing: ${missing.join(", ") || "none"}. Partial: ${partial.join(", ") || "none"}.`;
  };

  async function send(text) {
    const content = text.trim();
    if (!content || sending) return;
    const next = [...messages, { role: "user", content }];
    setMessages(next);
    setInput("");
    setError("");
    setSending(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: next.map(({ role, content: c }) => ({ role, content: c })),
          context: {
            tab,
            resumeFile,
            url,
            matchSummary: buildMatchSummary(),
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Chat request failed.");
      setMessages([...next, { role: "assistant", content: data.reply }]);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault();
    send(input);
  };

  return (
    <div className="chatbot-root">
      {open && (
        <aside className="chat-panel" aria-label="AI Job Assistant Chatbot">
          <header className="chat-header">
            <div className="chat-title-row">
              <span className="chat-avatar"><IconSparkle size={16} /></span>
              <div>
                <strong style={{ fontSize: "0.9rem" }}>JobPilot AI</strong>
                <div className="chat-sub">Context-aware • No PII sent</div>
              </div>
            </div>
            <div className="chat-header-actions">
              <button
                type="button"
                className="chat-icon-btn"
                title="Clear chat"
                onClick={() => {
                  setError("");
                  setMessages([{
                    role: "assistant",
                    content: "Chat cleared. How can I help with your job search?",
                  }]);
                }}
              >
                Clear
              </button>
              <button type="button" className="chat-icon-btn" title="Close" onClick={() => setOpen(false)}>×</button>
            </div>
          </header>

          <div className="chat-nav">
            <button type="button" onClick={() => onNavigate("jobs")}>Find Jobs</button>
            <button type="button" onClick={() => onNavigate("apply")}>Match &amp; Apply</button>
            <button type="button" onClick={() => onNavigate("profile")}>Profile</button>
            <button type="button" onClick={() => onNavigate("auto")}>Auto-Pilot</button>
          </div>

          <div className="chat-messages">
            {messages.map((m, i) => (
              <div key={i} className={`chat-bubble ${m.role}`}>
                {m.content}
              </div>
            ))}
            {messages.length === 1 && (
              <div className="chat-starters">
                {STARTERS.map((s) => (
                  <button key={s} type="button" className="chat-chip" disabled={sending} onClick={() => send(s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}
            {sending && <div className="chat-bubble assistant muted">Thinking…</div>}
            {error && <div className="chat-error">{error}</div>}
            <div ref={endRef} />
          </div>

          <form className="chat-form" onSubmit={handleSubmit}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask anything (no passwords or Aadhaar)"
              disabled={sending}
            />
            <button type="submit" disabled={sending || !input.trim()}>Send</button>
          </form>
        </aside>
      )}

      <button type="button" className="chat-fab" onClick={() => setOpen((v) => !v)}>
        <IconChat size={16} />
        <span>{open ? "Close AI" : "AI Assistant"}</span>
      </button>
    </div>
  );
}
