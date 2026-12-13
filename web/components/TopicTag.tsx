import { Icon } from "@/components/Icon";
import { topicBySlug } from "@/lib/topics";

export function TopicTag({ topic }: { topic: string }) {
  const t = topicBySlug(topic);
  if (!t) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold text-ink" style={{ background: t.color }}>
      <Icon d={t.icon} size={13} />
      {t.label}
    </span>
  );
}
