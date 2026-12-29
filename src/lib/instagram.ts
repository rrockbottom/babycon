export type InstagramMedia = {
  videoUrl: string | null;
  poster: string | null;
};

const mediaCache = new Map<string, Promise<InstagramMedia | null>>();

/**
 * Canonical key for a feed link, used to block duplicate videos/posts.
 * Tracking query strings (utm_*, si, etc.) and youtu.be/shorts/watch
 * variants all collapse to the same key.
 */
export function instagramUrlKey(rawUrl: string) {
  const url = rawUrl.trim();
  if (!url) return "";
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./i, "").replace(/^m\./i, "").toLowerCase();
    if (host === "youtu.be") {
      const id = parsed.pathname.replace(/^\//, "").split("/")[0];
      if (id) return `youtube:${id}`;
    }
    if (host === "youtube.com") {
      const id =
        parsed.searchParams.get("v") ||
        parsed.pathname.match(/^\/(?:embed|shorts)\/([^/?]+)/)?.[1];
      if (id) return `youtube:${id}`;
    }
    if (host === "instagram.com") {
      const match = parsed.pathname.match(/\/(reel|p|tv)\/([^/?]+)/);
      if (match) return `instagram:${match[1]}:${match[2]}`;
    }
    return `${host}${parsed.pathname.replace(/\/+$/, "")}`.toLowerCase();
  } catch {
    return url.toLowerCase();
  }
}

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
