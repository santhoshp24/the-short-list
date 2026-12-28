import Link from "next/link";
import { Icon } from "@/components/Icon";
import type { Edition } from "@/lib/brief/edition";
import { ICONS } from "@/lib/topics";

/** Home page, Friday to Sunday: the top finding and a way into the edition. */
export function BriefStrip({ edition }: { edition: Edition }) {
  const more = edition.findings.length - 1;
  return (
    <section className="flex flex-wrap items-center justify-between gap-5 rounded-3xl bg-frost/25 px-7 py-6">
      <div className="min-w-0 flex-[1_1_320px]">
        <p className="inline-flex items-center gap-1.5 rounded-full bg-frost px-3 py-1 text-xs font-bold">
          <Icon d={ICONS.bulb} size={13} />
          AI Brief · new on Friday
        </p>
        <h2 className="mt-2.5 font-display text-2xl font-extrabold leading-tight tracking-tight">{edition.findings[0].title}</h2>
        {more > 0 && (
          <p className="mt-1 text-ink-2">
            Plus {more} more {more === 1 ? "finding" : "findings"} on Power BI, Fabric and AI agents.
          </p>
        )}
      </div>
      <Link href="/brief" className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white transition hover:bg-primary/90 active:scale-[0.97]">
        Open the brief
        <Icon d={ICONS.arrow} size={15} />
      </Link>
    </section>
  );
}
