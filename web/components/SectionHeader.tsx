import Link from "next/link";
import { Icon } from "@/components/Icon";
import { ICONS } from "@/lib/topics";

export function SectionHeader({
  title,
  icon,
  accent,
  subtitle,
  href,
}: {
  title: string;
  icon: string;
  accent: string;
  subtitle?: string;
  href?: string;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-ink" style={{ color: accent }} aria-hidden="true">
          <Icon d={icon} size={20} />
        </span>
        <div>
          <h2 className="font-display text-2xl font-extrabold tracking-tight">{title}</h2>
          {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
        </div>
      </div>
      {href && (
        <Link href={href} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-primary transition hover:bg-soft active:scale-[0.97]">
          See all
          <Icon d={ICONS.arrow} size={15} />
        </Link>
      )}
    </div>
  );
}
