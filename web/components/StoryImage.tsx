"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { topicBySlug, type TopicSlug } from "@/lib/topics";

/** A story's photo through the private /img route, or a topic-coloured placeholder when there is none or it fails to load. */
export function StoryImage({
  imageId,
  topic,
  className = "",
  iconSize = 40,
  priority = false,
}: {
  imageId: string | null;
  topic: TopicSlug;
  className?: string;
  iconSize?: number;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const t = topicBySlug(topic);
  if (!imageId || failed) {
    return (
      <div
        aria-hidden="true"
        className={`relative grid place-items-center overflow-hidden ${className}`}
        style={{ background: t?.color ?? "#D8DEE9" }}
      >
        <span className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/20" />
        <span className="absolute -bottom-8 left-6 h-20 w-20 rounded-full bg-ink/10" />
        <span className="relative text-ink/55">
          <Icon d={t?.icon ?? ""} size={iconSize} />
        </span>
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- served by our own signed-in route; Next's optimiser is off by design
    <img
      src={`/img/${imageId}`}
      alt=""
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
