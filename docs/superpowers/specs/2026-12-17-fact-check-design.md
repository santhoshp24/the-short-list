# Fact-check — design

Status: approved by Santosh on 2026-12-17.

## Intent

Politicians make number claims every day: "the state owes ₹X lakh crore", "GDP grew 8%", "unemployment is at a record low". Santosh wants to paste such a claim, or a headline from The Short List, into a chat and get an answer straight away that is checked against **official Indian government statistics**, with a verdict, the figures behind it and citations. He doesn't want to trust whichever side sounds more confident.

When a claim turns on how a statistic is built or read (nominal vs real GDP, budget estimates vs actuals, debt vs total liabilities, base-year changes, per-capita vs total), the agent explains the concept, but only when it is needed to understand the verdict.

India comes first. The rest of the world comes later.

## Goals

- A chat inside The Short List where Santosh pastes a claim or headline and asks for it to be checked.
- A "Check claims" button on story cards and the story page that opens the chat with that story's headline and snippet filled in.
- Answers grounded in official sources, each with a verdict label and citations.
- Fair: every party's claims get the same scrutiny and the same tone.
- History of past checks, saved and reopenable.
- Follow-up questions within a conversation ("what about per capita?", "explain base year").

## Non-goals (for now)

- Countries other than India.
- Other users. Only the allowed email can use it, as for the rest of the site.
- Automatic fact-checking of every story. Checks run only when Santosh asks.
- A spending cap. Santosh chose none for now.
- Reading pasted news-site links. See "Pasted links" below.

## Anti-goals: failure even if it "works"

- A figure stated from the model's memory instead of a source it fetched in this answer.
- Taking a side: an opinion on a party, a policy or a politician; harsher wording for one side.
- A confident verdict when the data doesn't settle it. That must be "Can't verify".
- Citations that don't support the sentence they are attached to, or links to non-official sites presented as official.

## Approaches considered

1. **Claude API with server-side tools (chosen).** One request to Claude with three tools: MoSPI's official MCP server (`https://mcp.mospi.gov.in/`, no key, covering GDP/national accounts, CPI/WPI, PLFS, IIP and more); web search restricted to official domains; web fetch restricted to the same domains, so the agent can read RBI, Budget and CAG PDFs and Excel files. Anthropic runs the tools, so our server stays a thin relay. It is the least code, uses exact official numbers where MoSPI has them, and is cited by design.
2. **Our own agent loop** calling MoSPI's REST API and a search API ourselves. More control, much more code, same data. Rejected for now.
3. **Pre-load official datasets into Supabase** and answer from them. Fast and cheap per question, but enormous to build, always stale, and narrow (state debt alone is spread across 28 budgets). Rejected.

## How it works

### Where Santosh uses it

- **`/check`:** the fact-check page. A chat box with a short hint ("Paste a claim or headline…"). The left side (a drawer on mobile) lists past checks, newest first. Opening one shows it and allows follow-ups.
- **`/check?story=<id>`:** opened by the "Check claims" button. The box is filled with the story's headline and lead snippet, and Santosh presses Send. Nothing runs without a press.
- **Header:** a "Fact-check" link next to Search. Same look as the rest of the site (Nord palette, Inter / Bricolage), with loading and pressed states like the other buttons.

### How each answer is laid out

1. **Verdict badge**, one of: **Accurate**, **Partly accurate**, **Misleading**, **False**, **Can't verify**. Colours come from the palette (green / teal / amber / red / grey).
2. **The claim, restated precisely:** what number, for which place, for which period, by whom if known.
3. **What the official data shows:** the figures, with dates and units (₹ lakh crore, % year on year, constant vs current prices).
4. **Why the verdict:** the comparison in a sentence or two.
5. **Caveats:** definitions, revisions, estimate vs actual, a different period.
6. **"How this number works"** (only when needed): a short plain explanation of the concept.
7. **Sources:** a numbered list with the document or dataset, the table or page where possible, the release date and a link. Inline markers [1], [2] in the text point to it.

When the input contains several claims, each gets its own verdict block. Opinions or promises ("we will double incomes") are named as not checkable as fact, with a pointer to what could be checked.

### The agent

- **Model:** `claude-sonnet-5-5` by default, overridable with a `CHECK_MODEL` env var.
- **Tools:**
  - MoSPI MCP server via the MCP connector (beta header `mcp-client-2025-11-20`), all tools enabled.
  - Web search, restricted to an official-domain allowlist, `max_uses` 8.
  - Web fetch, same allowlist, `max_uses` 6.
- **Official-domain allowlist (v1):**
  - Central: mospi.gov.in, esankhyiki.mospi.gov.in, rbi.org.in, website.rbi.org.in, indiabudget.gov.in, finmin.gov.in, dea.gov.in, cga.nic.in, cag.gov.in, pib.gov.in, data.gov.in, niti.gov.in, censusindia.gov.in, eci.gov.in, dbie.rbi.org.in.
  - States: `gov.in` and `nic.in` broadly, if the API's domain filter covers subdomains; the plan verifies this and otherwise lists state finance department domains explicitly.
- **System prompt rules (the behaviour contract):**
  - Every figure comes from a tool result in this answer. Never from memory.
  - Prefer the most recent official release and say which release (e.g. "NSO Second Advance Estimates, Feb 2026"). Note revisions.
  - Match the claim's definition before judging: nominal or real, BE, RE or actuals, debt or total liabilities, financial year or calendar year.
  - Verdict definitions:
    - **Accurate:** matches within rounding.
    - **Partly accurate:** small error or missing qualifier that doesn't change the point.
    - **Misleading:** the number is real but the framing changes its meaning (wrong base, cherry-picked period, nominal sold as real).
    - **False:** contradicted by official data.
    - **Can't verify:** official data not found or not yet released.
  - Neutral and even-handed: no opinion on parties, people or policies. The same standard whoever made the claim.
  - Explain concepts only when the verdict depends on them, briefly, in plain words.
  - Use the answer layout above. Start the reply with a machine-readable line `VERDICT: <label>` (one per claim block) that the site turns into badges and hides.

### Server

- **`POST /api/check`:** Node runtime, `maxDuration = 300`.
  - Signed-in, allowed user only (401 otherwise).
  - Body: `{ conversationId?: uuid, message: string (1–4000 chars) }`.
  - Loads earlier turns of that conversation (text only) and calls Claude with streaming.
  - Streams text deltas and a final `{ verdicts, sources }` event to the browser as server-sent events.
  - Saves the user turn before the call, and the assistant turn with verdicts and sources when it finishes.
  - One request at a time per user: a second request while one is running gets 409.
- **Sources:** collected server-side from the response's citation records (url, title, cited text) and MCP tool results (dataset name). Only https links are kept, de-duplicated and stored with the message.
- **Secret:** `ANTHROPIC_API_KEY` is a Vercel server env var, never `NEXT_PUBLIC_`, never sent to the browser or logged. A test asserts no client file references it.
- **Writes** go through the signed-in user's Supabase client under RLS. No service-role key on Vercel; that rule is unchanged.

### Storage (migration `0002_fact_check.sql`)

- `check_conversations(id uuid pk, user_id uuid, title text, created_at, updated_at)`.
- `check_messages(id uuid pk, conversation_id uuid fk on delete cascade, user_id uuid, role text check in ('user','assistant'), content text, verdicts text[], sources jsonb, created_at)`.
- RLS on both: `own_rows` (`is_allowed() and user_id = auth.uid()`), as for the other personal tables.
- Not touched by the 30-day news purge. Delete a conversation from the history list.
- The title is the first ~80 characters of the first message.

### Rendering

- The assistant's markdown is rendered with a safe renderer (no raw HTML).
- Links open in a new tab with `rel="noopener noreferrer"`, https only.
- The `VERDICT:` lines are parsed out and shown as badges.
- Text streams in as it arrives, with a "Checking official sources…" status while tools run.

### Pasted links

v1 doesn't read news-site links: web fetch is limited to official domains, so the agent can't be steered by or cite news pages. Santosh pastes the claim text, or uses the "Check claims" button, which sends our stored headline and snippet. A later version can allow fetching just the pasted URL.

## Constraints carried from the existing app

- Only the allowed email gets in, and every table has RLS.
- No secrets in `NEXT_PUBLIC_` variables.
- The nonce-based CSP is kept. The chat uses same-origin `fetch`, so no CSP change is expected.
- Work is test-first, on a feature branch, with a PR that Santosh merges.

## Left to the builder

- Exact component structure, streaming parser details, how the history drawer looks on mobile.
- The exact web fetch tool version string and the domain-filter subdomain behaviour (check the docs; the plan records what was found).
- Whether to show tool progress ("searching rbi.org.in…") or a single status line. Default: a single status line.

## Setup Santosh will need to do

- Create an Anthropic API key (console.anthropic.com) and add `ANTHROPIC_API_KEY` in Vercel → Settings → Environment Variables. Redeploy.
- Run migration `0002_fact_check.sql` in Supabase's SQL editor.
