import { useEffect, useState } from "react";
import {
  instagramStreamUrl,
  isInstagramUrl,
  loadInstagramMedia,
  type InstagramMedia as InstagramMediaData,
} from "../lib/instagram";

export function InstagramMedia({
  url,
  caption,
  className = "",
  aspectClassName = "aspect-[9/16]",
}: {
  url: string;
  caption?: string | null;
  className?: string;
  aspectClassName?: string;
}) {
  const instagram = isInstagramUrl(url);
  const [media, setMedia] = useState<InstagramMediaData | null | undefined>(
    instagram ? undefined : null,
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!instagram) {
      setMedia(null);
      return;
    }
    let active = true;
    setMedia(undefined);
    loadInstagramMedia(url).then((data) => {
      if (active) setMedia(data);
    });
    return () => {
      active = false;
    };
  }, [instagram, url]);

  if (!instagram) return null;

  return (
    <div className={`relative overflow-hidden bg-blush ${aspectClassName} ${className}`}>
      {media?.videoUrl && !failed ? (
        <video
          src={instagramStreamUrl(url)}
          poster={media.poster ?? undefined}
          autoPlay
          loop
          muted
          playsInline
          preload="metadata"
          controls={false}
          onError={() => setFailed(true)}
          className="size-full object-cover"
          aria-label={caption || "Babycon Instagram video"}
        />
      ) : media?.poster ? (
        <img
          src={media.poster}
          alt={caption || "Babycon Instagram post"}
          loading="lazy"
          className="size-full object-cover"
        />
      ) : media === null ? (
        <div className="flex size-full flex-col items-center justify-center gap-1 px-3 text-center text-[11px] font-semibold text-berry">
          <span aria-hidden>@</span>
          Video unavailable
        </div>
      ) : (
        <div className="flex size-full items-center justify-center text-[11px] font-semibold text-mauve">
          Loading video…
        </div>
      )}
    </div>
  );
}
