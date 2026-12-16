# Fact-check Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A signed-in chat at `/check` that fact-checks political number claims against official Indian sources, with verdict badges, citations, saved history and "Check claims" buttons on stories.

**Architecture:** One streaming route handler (`POST /api/check`) relays a Claude request with three Anthropic-run tools: the MoSPI MCP server, web search and web fetch, both limited to official domains. It handles `pause_turn` continuations, streams text to the browser as server-sent events, and saves both turns in two new RLS tables through the user's own Supabase client. The page renders markdown safely and turns `VERDICT:` lines into badges.

**Tech Stack:** Next.js 15 App Router, TypeScript, Tailwind v4, `@anthropic-ai/sdk` ^1.22 (beta messages), `react-markdown` ^10 + `remark-gfm` ^4, Supabase Postgres 16 with RLS, Vitest, pytest (RLS tests).

**Spec:** `docs/superpowers/specs/2026-12-17-fact-check-design.md`

## Global Constraints

- Only the allowed email can use anything; every new table has RLS `own_rows` (`public.is_allowed() and user_id = auth.uid()`).
- `ANTHROPIC_API_KEY` is server-only: never `NEXT_PUBLIC_`, never in a `"use client"` file, never logged. No service-role key on Vercel.
- Every figure must come from a tool result in this answer (system prompt rule).
- Verdict labels, exactly: `Accurate`, `Partly accurate`, `Misleading`, `False`, `Can't verify`.
- Official-domain allowlist for search and fetch: `["gov.in", "nic.in", "rbi.org.in"]` (domains cover their subdomains; no wildcards allowed in the domain part).
- Tools: `{type:"mcp_toolset", mcp_server_name:"mospi"}` with server `{type:"url", url:"https://mcp.mospi.gov.in/", name:"mospi"}`; `{type:"web_search_20250305", name:"web_search", max_uses:8, allowed_domains}`; `{type:"web_fetch_20250910", name:"web_fetch", max_uses:6, allowed_domains, citations:{enabled:true}, max_content_tokens:60000}`; beta `mcp-client-2025-11-20`.
- Model `process.env.CHECK_MODEL ?? "claude-sonnet-5-5"`, `max_tokens` 8000; route `maxDuration = 300`, `runtime = "nodejs"`.
- Message length 1–4000 characters after trim. Conversation title: first line, whitespace collapsed, ≤ 80 chars (cut with "…").
- TDD; feature branch `feat/fact-check`; PR via `gh api`; Santosh merges.

## Review Focus

1. The model pauses (`stop_reason: "pause_turn"`) partway through a long search. The answer must continue, not stop half-written (Task 3 test).
2. The answer has no `VERDICT:` line, or an unknown label. Show the text with no badge, and never crash or invent a label (Task 2 test).
3. The stream fails midway (network, API error). The user turn stays saved, the browser gets an `error` event, and no half answer is saved as complete (Task 5 test).
4. A second check is sent while one is running (two tabs, double-click). Reply 409; the first one is unaffected (Task 5 test).
5. Markdown with `javascript:` or `http:` links, or raw HTML in the model's output. Links are dropped to plain text and HTML is not rendered (Task 6 test).

---

### Task 1: Storage tables with RLS

**Files:**
- Create: `supabase/migrations/0002_fact_check.sql`
- Modify: `ingest/tests/conftest.py` (apply every `supabase/migrations/*.sql` in name order, not just 0001)
- Test: `ingest/tests/test_rls.py`

**Interfaces:**
- Produces: tables `public.check_conversations(id uuid pk default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, title text not null, created_at timestamptz default now(), updated_at timestamptz default now())` and `public.check_messages(id uuid pk default gen_random_uuid(), conversation_id uuid not null references check_conversations on delete cascade, user_id uuid not null references auth.users on delete cascade, role text not null check (role in ('user','assistant')), content text not null, verdicts text[] not null default '{}', sources jsonb not null default '[]', created_at timestamptz default now())`; index on `check_messages(conversation_id, created_at)`; RLS enabled on both, policy `own_rows` for all, using/with check as in Global Constraints; grants select/insert/update/delete to authenticated.

- [ ] **Step 1: Write failing tests** in `test_rls.py`, reusing the `act_as` helper:
  - `test_owner_can_write_and_read_own_checks`: the allowed user inserts a conversation and a message and reads both back.
  - `test_other_user_cannot_see_checks`: a second allowed-looking user who isn't in `allowed_users` sees 0 rows, and so does the owner's id used by another session.
  - `test_cannot_insert_check_for_someone_else`: an insert with another `user_id` raises an RLS error.
  - `test_deleting_conversation_deletes_messages`.
- [ ] **Step 2: Run** `cd ingest && uv run pytest tests/test_rls.py -q`. Expected: the new tests FAIL (relation does not exist).
- [ ] **Step 3: Write the migration** and update conftest to apply all migrations in order.
- [ ] **Step 4: Run** `uv run pytest -q`. Expected: all pass.
- [ ] **Step 5: Commit** "db: fact-check conversations and messages with RLS".

### Task 2: Agent request, verdicts and sources (pure functions)

**Files:**
- Create: `web/lib/check/prompt.ts`, `web/lib/check/verdict.ts`, `web/lib/check/sources.ts`
- Test: `web/tests/check-prompt.test.ts`, `web/tests/check-verdict.test.ts`, `web/tests/check-sources.test.ts`

**Interfaces:**
- Produces:
  - `export const VERDICTS = ["Accurate","Partly accurate","Misleading","False","Can't verify"] as const; export type Verdict = typeof VERDICTS[number];` (in `verdict.ts`)
  - `parseVerdicts(text: string): { verdicts: Verdict[]; body: string }`: matches lines `^\s*VERDICT:\s*(.+?)\s*$` (case-insensitive label match, straight or curly apostrophe), removes every such line from `body` (unknown labels are removed too but not returned), and keeps order.
  - `export const OFFICIAL_DOMAINS = ["gov.in","nic.in","rbi.org.in"]`, `export const SYSTEM_PROMPT: string`, `export type ChatTurn = { role: "user" | "assistant"; content: string }`, `buildCheckRequest(history: ChatTurn[], message: string, model: string)` returning the params object (model, max_tokens 8000, system, messages = history + new user turn, tools, mcp_servers, betas) (in `prompt.ts`).
  - `export type CheckSource = { url: string; title: string; quote?: string }`, `collectSources(content: unknown[]): CheckSource[]`: from text blocks' `citations[]`, any citation with a string `url` (title falls back to the hostname; quote from `cited_text`, ≤ 150 chars); plus, if any `mcp_tool_use` block exists, `{ url: "https://esankhyiki.mospi.gov.in/", title: "MoSPI eSankhyiki (official statistics API)" }`. https only, de-duplicated by URL, first-seen order (in `sources.ts`).

- [ ] **Step 1: Write failing tests:**
  - verdict: one label; several labels in order; a curly apostrophe "Can’t verify" maps to `Can't verify`; a lower-case "misleading" maps; an unknown label → `verdicts` empty and the line removed; no line → body unchanged, `[]`.
  - prompt: `buildCheckRequest([], "x", "m")` has tools of the three types with `allowed_domains` equal to `OFFICIAL_DOMAINS`, search `max_uses` 8, fetch `max_uses` 6, the MCP server URL `https://mcp.mospi.gov.in/`, betas containing `mcp-client-2025-11-20`, and the last message `{role:"user", content:"x"}` after the history. `SYSTEM_PROMPT` contains each verdict label, "VERDICT:", "never from memory", and "neutral".
  - sources: a search citation and a fetch citation → 2 sources; a duplicate URL appears once; an `http://` URL is dropped; an `mcp_tool_use` block adds the MoSPI source; no citations → `[]`.
- [ ] **Step 2: Run** `cd web && npx vitest run tests/check-*.test.ts`. Expected: FAIL (modules missing).
- [ ] **Step 3: Implement.** `SYSTEM_PROMPT` carries the spec's behaviour contract verbatim in intent:
  - restate the claim;
  - figures only from tools;
  - latest release named, revisions noted;
  - match the definition first;
  - the five verdict definitions;
  - neutral and the same standard for every party;
  - explain concepts only when the verdict depends on them;
  - the answer layout (verdict line, claim, what the data shows, why, caveats, optional "How this number works", numbered Sources with document/table/date/link);
  - several claims → one block each;
  - opinions and promises named as not checkable;
  - today's date injected.
- [ ] **Step 4: Run** the same tests. Expected: PASS.
- [ ] **Step 5: Commit** "web: fact-check prompt, verdict and source parsing".

### Task 3: Streaming runner with pause_turn continuation

**Files:**
- Create: `web/lib/check/run.ts`, `web/lib/check/client.ts` (`import "server-only"`; `anthropicStream(params)` wraps `new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }).beta.messages.stream(params)`; throws "ANTHROPIC_API_KEY is not set" when missing)
- Test: `web/tests/check-run.test.ts`

**Interfaces:**
- Consumes: `buildCheckRequest` params (Task 2).
- Produces: `export type StreamHandle = { on(event: "text", cb: (delta: string) => void): unknown; finalMessage(): Promise<{ content: unknown[]; stop_reason: string | null }> }`, `export type StreamFn = (params: any) => StreamHandle`, `runCheck(stream: StreamFn, params: any, onText: (d: string) => void, maxContinuations = 4): Promise<{ text: string; content: unknown[] }>`. On `pause_turn` it re-calls with `messages` + `{role:"assistant", content: final.content}` and the same tools; `text` is all text deltas joined, `content` all blocks concatenated. More than `maxContinuations` pauses → throws `Error("Check took too many steps")`.

- [ ] **Step 1: Write failing tests** with a fake `StreamFn`:
  - single turn: deltas forwarded in order, text joined;
  - one `pause_turn` then `end_turn`: the second call's last message is the assistant content from the first, the tools are identical, and the text spans both;
  - five pauses with `maxContinuations` 4 → rejects with "too many steps";
  - `finalMessage` rejects → `runCheck` rejects with the same error.
- [ ] **Step 2: Run** `npx vitest run tests/check-run.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `run.ts` and `client.ts`; `npm i @anthropic-ai/sdk@^1.22 react-markdown@^10 remark-gfm@^4`.
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Commit** "web: Claude runner for fact-checks with pause handling".

### Task 4: Store helpers, input parsing and SSE encoding

**Files:**
- Create: `web/lib/check/store.ts` (server-only), `web/lib/check/input.ts`, `web/lib/check/sse.ts` (shared by server and browser; no server imports)
- Test: `web/tests/check-input.test.ts`, `web/tests/check-sse.test.ts`

**Interfaces:**
- Produces:
  - `titleFrom(message: string): string`; `parseCheckBody(body: unknown): { conversationId: string | null; message: string } | { error: string }` (bad JSON shape, an empty or > 4000-char message, or a non-UUID `conversationId` → error) (in `input.ts`).
  - `encodeEvent(type: "meta" | "text" | "done" | "error", data: unknown): string` → `event: <type>\ndata: <json>\n\n`; `createSseParser(onEvent: (type: string, data: any) => void): (chunk: string) => void`, tolerant of events split across chunks (in `sse.ts`).
  - In `store.ts`, each taking the RLS Supabase client: `listConversations(sb): Promise<{id,title,updatedAt}[]>` (newest first, 50); `getConversation(sb, id): Promise<{ id: string; title: string; messages: StoredMessage[] } | null>`; `createConversation(sb, userId, title): Promise<string>`; `addMessage(sb, m: { conversationId; userId; role; content; verdicts?; sources? }): Promise<string>` (also bumps `updated_at`); `deleteConversation(sb, id): Promise<void>`. `StoredMessage = { id; role; content; verdicts: Verdict[]; sources: CheckSource[]; createdAt }`.

- [ ] **Step 1: Write failing tests:**
  - input: a long first line is trimmed to 80 with "…"; a multi-line message uses its first line; empty, 4001-char and wrong-type messages are rejected; a bad `conversationId` is rejected; a valid body passes with `conversationId` null when absent.
  - sse: an encode → parse round trip; one event split over three chunks parses once; two events in one chunk parse twice.
- [ ] **Step 2: Run** `npx vitest run tests/check-input.test.ts tests/check-sse.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** all three files. Store functions throw a generic `Error("Could not save check")` / `"Could not load checks"` on a Supabase error.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** "web: fact-check storage, input and stream helpers".

### Task 5: The `/api/check` route and API auth

**Files:**
- Create: `web/app/api/check/route.ts`
- Modify: `web/middleware.ts` (paths under `/api/` with access ≠ allow → `401` JSON `{error:"Sign in required"}` instead of a redirect)
- Test: `web/tests/check-route.test.ts`, `web/tests/middleware.test.ts` (add the API case), `web/tests/secrets.test.ts`

**Interfaces:**
- Consumes: Tasks 2–4. Mock `@/lib/supabase/server`, `@/lib/check/store`, `@/lib/check/client` and `@/lib/check/run` in tests.
- Produces: `POST` returning `text/event-stream` with events in this order:
  - `meta {conversationId}`;
  - `text {delta}`, repeated;
  - then `done {messageId, verdicts, sources}` or `error {message}`.
  Status 401 / 400 / 409 as JSON before streaming. A module-level `Set<string>` of user ids marks in-flight checks, released in `finally`.

- [ ] **Step 1: Write failing tests:**
  - 401 for a stranger;
  - 400 for a 4001-char message (store not called);
  - new conversation: `createConversation` is called with `titleFrom`, the user turn is saved before `runCheck`, the streamed body contains `meta`, the `text` deltas and `done` with the parsed verdicts and sources, and the assistant turn is saved with the raw text;
  - follow-up: history from `getConversation` is passed to `buildCheckRequest` (spy via the `runCheck` params);
  - a missing `conversationId` row → 404;
  - `runCheck` rejects → the stream ends with `error`, no assistant message is saved, the in-flight set is released (a next call succeeds);
  - a concurrent call while the first is unresolved → 409;
  - middleware: an anonymous `POST /api/check` → 401 JSON, not a redirect;
  - `secrets.test.ts`: no file containing `"use client"` under `app/`, `components/` or `lib/` mentions `ANTHROPIC_API_KEY`, and only `lib/check/client.ts` reads it.
- [ ] **Step 2: Run** `npx vitest run tests/check-route.test.ts tests/middleware.test.ts tests/secrets.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the route (`export const runtime = "nodejs"; export const maxDuration = 300;`) and the middleware change.
- [ ] **Step 4: Run** the full web suite `npm test`. Expected: all pass.
- [ ] **Step 5: Commit** "web: /api/check streams fact-checks and saves them".

### Task 6: The fact-check page, history and story buttons

**Files:**
- Create: `web/app/(site)/check/page.tsx` (server: `requireUser`, list conversations, load `?c=<id>` conversation, prefill from `?story=<id>` via `getStory` headline + first article snippet), `web/app/(site)/check/loading.tsx`, `web/app/(site)/check/actions.ts` (`deleteCheck(formData)` server action → `deleteConversation`, then redirect to `/check`), `web/components/check/CheckChat.tsx` (client: textarea, Send with pending state, `fetch("/api/check")` and stream reader using `createSseParser`, status line "Checking official sources…" until the first text, error banner with Retry, `router.replace("/check?c=<id>")` after `meta`), `web/components/check/Answer.tsx` (react-markdown + remark-gfm, `skipHtml`, link renderer: only `https:` URLs become `<a target="_blank" rel="noopener noreferrer">`, others plain text; badges from `parseVerdicts`; sources list from `CheckSource[]`), `web/components/check/VerdictBadge.tsx`, `web/components/check/History.tsx`
- Modify: `web/components/SiteHeader.tsx` (a "Fact-check" link before Sign out), `web/components/StoryCard.tsx` (a small "Check claims" link to `/check?story=<id>` with `relative z-10` so it sits above the whole-card link), `web/app/story/[id]/page.tsx` (a "Check claims" button under the headline)
- Test: `web/tests/check-ui.test.tsx`

**Interfaces:**
- Consumes: `parseVerdicts`, `VERDICTS`, `CheckSource`, `createSseParser`, the store functions, `getStory`.
- Produces: `VerdictBadge({ verdict }: { verdict: Verdict })` with colours: Accurate `#A3BE8C`, Partly accurate `#8FBCBB`, Misleading `#EBCB8B`, False `#D9959B`, Can't verify `#D8DEE9`, and ink text; `Answer({ content, sources }: { content: string; sources: CheckSource[] })`.

- [ ] **Step 1: Write failing tests** (render with `react-dom/server` `renderToStaticMarkup`):
  - each verdict renders its label;
  - `Answer` with `VERDICT: False\n\nText [1]` shows the False badge and not the literal "VERDICT:";
  - `[x](javascript:alert(1))` renders no `<a>`, and an `http://` link renders no `<a>`;
  - `<script>` in content is not in the output;
  - an `https` link has `rel="noopener noreferrer"`;
  - sources render as a numbered list of links.
- [ ] **Step 2: Run** `npx vitest run tests/check-ui.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** the components and page in the existing look (Nord palette tokens, rounded-2xl surfaces, the same button press and loading states as `SubmitButton`). On mobile, history sits in a collapsible "Past checks" panel above the chat.
- [ ] **Step 4: Run** `npm test && npm run lint && npx tsc --noEmit`. Expected: all clean.
- [ ] **Step 5: Visual check.** Run a temporary preview page with sample answers, at 1440 px and 390 px, under `next dev`, using a fake answer with every verdict and a sources list. Remove the preview and restore `PUBLIC_PATHS` afterwards.
- [ ] **Step 6: Commit** "web: fact-check page, history and Check claims buttons".

### Task 7: Setup docs and final checks

**Files:**
- Modify: `README.md` (Fact-check setup: create an Anthropic API key, add `ANTHROPIC_API_KEY` in Vercel env (server-only), optional `CHECK_MODEL`, run `0002_fact_check.sql` in the Supabase SQL editor, redeploy), `web/.env.example` (`ANTHROPIC_API_KEY=`, `CHECK_MODEL=`)

- [ ] **Step 1:** Update the docs.
- [ ] **Step 2: Run** `cd ingest && uv run pytest -q`, then `cd web && npm test && npm run lint && NEXT_PUBLIC_SUPABASE_URL=https://abc.supabase.co NEXT_PUBLIC_SUPABASE_ANON_KEY=x ALLOWED_EMAIL=a@b.c npm run build`. Expected: all pass; the build lists `ƒ /api/check` and `ƒ /check`.
- [ ] **Step 3: Commit** "docs: fact-check setup".

## Final checks

- A whole-branch review against the spec (fresh reviewer), with attention to the Review Focus list.
- Open the PR with the setup steps at the top of the description.
- Live behaviour (real API calls, MoSPI responses) can't be exercised from this workspace. Say so in the PR, and give Santosh three sample claims to try after deploy: a GDP growth figure, a state debt figure, and an opinion that should come back as not checkable.
