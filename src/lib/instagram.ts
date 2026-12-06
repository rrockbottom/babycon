export type InstagramMedia = {
  videoUrl: string | null;
  poster: string | null;
};

const mediaCache = new Map<string, Promise<InstagramMedia | null>>();

export function isInstagramUrl(rawUrl: string) {
  try {
    const host = new URL(rawUrl).hostname.replace(/^www\./i, "").toLowerCase();
    return host === "instagram.com" || host.endsWith(".instagram.com");
  } catch {
    return false;
  }
}

export function instagramStreamUrl(rawUrl: string) {
  return `/api/instagram?url=${encodeURIComponent(rawUrl.trim())}&stream=1`;
}

/**
 * Resolves the direct MP4 behind an Instagram reel/post through the Worker.
 * The Worker scrapes the public page with a crawler user-agent, so the store
 * never has to send shoppers to Instagram.
 */
export function loadInstagramMedia(rawUrl: string): Promise<InstagramMedia | null> {
  const url = rawUrl.trim();
  if (!url) return Promise.resolve(null);
  const cached = mediaCache.get(url);
  if (cached) return cached;

  const promise = fetch(`/api/instagram?url=${encodeURIComponent(url)}`, {
    headers: { accept: "application/json" },
  })
    .then(async (response) => {
      if (!response.ok) return null;
      const type = response.headers.get("content-type") ?? "";
      if (!type.includes("application/json")) return null;
      const data = (await response.json()) as Partial<InstagramMedia>;
      const videoUrl = typeof data.videoUrl === "string" ? data.videoUrl : null;
      const poster = typeof data.poster === "string" ? data.poster : null;
      if (!videoUrl && !poster) return null;
      return { videoUrl, poster };
    })
    .catch(() => null);

  mediaCache.set(url, promise);
  return promise;
}
