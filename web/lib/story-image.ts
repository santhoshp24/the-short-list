type WithImage = { id: string; published_at: string; image_url: string | null };

/** Which article's photo stands for the story: the first report's if it has one, else the newest one with a photo. */
export function pickImageId(articles: WithImage[]): string | null {
  if (articles.length === 0) return null;
  const byTime = [...articles].sort((x, y) => x.published_at.localeCompare(y.published_at));
  if (byTime[0].image_url) return byTime[0].id;
  const latest = byTime.reverse().find((x) => x.image_url);
  return latest?.id ?? null;
}
