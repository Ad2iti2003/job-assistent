# AI Job Application Assistant (React + Node.js + LLM + Playwright)

Extracts job requirements, matches them to your resume with evidence, drafts
answers you approve, and fills application forms. **You** press Submit.

## Run it (Node.js 20.11 or newer)
1. `npm run install:all` (also downloads a browser for Playwright)
2. Copy `server/.env.example` to `server/.env` and paste your Groq key
3. Terminal 1: `npm run server`
4. Terminal 2: `npm run client`, then open http://localhost:5173

Practise on the built-in demo form first (the default URL).

## Concepts
| Concept | Where |
|---|---|
| Structured extraction: JSON mode + schema validation + retry | `server/llm.js`, `server/analyze.js` |
| Tool calling: `list_fields`, `fill_field` | `server/agent.js` |
| Agent loop: decide, act, observe, repeat (max 15 steps) | `server/agent.js` |

## Design decisions
- Evidence quotes are checked against the resume, so invented quotes score as missing.
- The match score is computed in code, so the same matches always give the same score.
- The agent picks approved values by key; it cannot type its own text.
- The agent always leaves the final submit to you. The code also has an opt-in auto-submit that runs after safety checks.

## Limitations
- Forms behind login, in iframes, multi-page or with custom dropdowns may not fill.
- A site's own scripts may save or send data as soon as a field is filled.
- Some job sites forbid automation. Check their terms.
- Your resume and approved values are sent to the LLM provider.
- A real quote does not prove the model judged it correctly, so review the matches.


live demo - https://jobpilot-ai-95us.netlify.app/
