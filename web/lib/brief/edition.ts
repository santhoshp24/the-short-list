export type Source = { name: string; url: string };
export type Bar = { label: string; value: number; text: string };
export type Finding = {
  section: "fabric" | "wider";
  title: string;
  kind: string;
  published: string;
  summary: string;
  use: string;
  limits: string;
  test: { do: string; passIf: string };
  figure: { value: string; caption: string } | null;
  bars: [Bar, Bar] | null;
  sources: Source[];
};
export type Notice = { when: string; text: string; sources: Source[] };
export type Edition = { day: string; findings: Finding[]; notice: Notice | null };

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === "object" ? (v as Raw) : {});
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

function sources(v: unknown): Source[] {
  return (Array.isArray(v) ? v : [])
    .map((s) => ({ name: str(obj(s).name), url: str(obj(s).url) }))
    .filter((s) => s.name && /^https:\/\//i.test(s.url) && URL.canParse(s.url));
}

function bars(v: unknown): [Bar, Bar] | null {
  if (!Array.isArray(v) || v.length !== 2) return null;
  const [a, b] = v.map((x) => ({ label: str(obj(x).label), value: Number(obj(x).value), text: str(obj(x).text) }));
  return [a, b].every((x) => x.label && x.text && x.value > 0 && Number.isFinite(x.value)) ? [a, b] : null;
}

function finding(v: unknown): Finding | null {
  const f = obj(v);
  const title = str(f.title);
  if (!title) return null;
  const figure = { value: str(obj(f.figure).value), caption: str(obj(f.figure).caption) };
  return {
    section: f.section === "wider" ? "wider" : "fabric",
    title,
    kind: str(f.kind),
    published: str(f.published),
    summary: str(f.summary),
    use: str(f.use),
    limits: str(f.limits),
    test: { do: str(obj(f.test).do), passIf: str(obj(f.test).pass_if) },
    figure: figure.value && figure.caption ? figure : null,
    bars: bars(f.bars),
    sources: sources(f.sources),
  };
}

/** Reads a stored edition. An odd or missing field is left out, so an old edition always opens. */
export function parseEdition(day: string, raw: unknown): Edition {
  const e = obj(raw);
  const n = obj(e.notice);
  const notice = { when: str(n.when), text: str(n.text), sources: sources(n.sources) };
  return {
    day,
    findings: (Array.isArray(e.findings) ? e.findings : []).map(finding).filter((f): f is Finding => f !== null),
    notice: notice.when && notice.text ? notice : null,
  };
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const INDIA_OFFSET = 5.5 * HOUR;
const FRIDAY = 5;

/** The Friday whose edition is due: a new one from 8:00 on Friday, India time. Same rule as the weekly job. */
export function editionDay(now: Date): string {
  const d = new Date(now.getTime() + INDIA_OFFSET - 8 * HOUR);
  return new Date(d.getTime() - ((d.getUTCDay() - FRIDAY + 7) % 7) * DAY).toISOString().slice(0, 10);
}

/** The home page shows an edition from Friday to Sunday, India time. */
export function isNewOnHome(day: string, now: Date): boolean {
  const today = new Date(now.getTime() + INDIA_OFFSET).toISOString().slice(0, 10);
  const age = (Date.parse(today) - Date.parse(day)) / DAY;
  return age >= 0 && age <= 2;
}

/** "1 January", with the year only when it isn't this year. Returns "" for a date that can't be read. */
export function dayLabel(day: string, now: Date = new Date()): string {
  const d = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  const year = d.getUTCFullYear() === new Date(now.getTime() + INDIA_OFFSET).getUTCFullYear() ? undefined : "numeric";
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "long", year }).format(d);
}

/** Completes "It passes if ..." with exactly one full stop. */
export const passLine = (passIf: string) => `It passes if ${passIf.replace(/^it passes if\s+/i, "").replace(/\.+$/, "")}.`;
