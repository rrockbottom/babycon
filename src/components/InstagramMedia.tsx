import { useEffect, useRef, useState } from "react";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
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
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(true);
  const [showPauseHint, setShowPauseHint] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    setFailed(false);
    setPlaying(true);
    setMuted(true);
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

  const hasVideo = Boolean(media?.videoUrl && !failed);

  function togglePlay() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().then(() => setPlaying(true)).catch(() => undefined);
    } else {
      video.pause();
      setPlaying(false);
    }
  }

  function toggleMute(event: React.MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    const video = videoRef.current;
    if (!video) return;
    const next = !video.muted;
    video.muted = next;
    setMuted(next);
  }

  return (
    <div className={`group relative overflow-hidden bg-blush ${aspectClassName} ${className}`}>
      {hasVideo ? (
        <>
          <video
            ref={videoRef}
            src={instagramStreamUrl(url)}
            poster={media?.poster ?? undefined}
            autoPlay
            loop
            muted={muted}
            playsInline
            preload="metadata"
            controls={false}
            onError={() => setFailed(true)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onClick={() => {
              togglePlay();
              setShowPauseHint(true);
              window.setTimeout(() => setShowPauseHint(false), 450);
            }}
            className="size-full cursor-pointer object-cover"
            aria-label={caption || "Babycon Instagram video"}
          />

          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              togglePlay();
              setShowPauseHint(true);
              window.setTimeout(() => setShowPauseHint(false), 450);
            }}
            aria-label={playing ? "Pause video" : "Play video"}
            className={`absolute left-1/2 top-1/2 z-[2] flex size-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-sm transition hover:bg-black/50 ${
              playing ? "opacity-0 group-hover:opacity-100" : "opacity-100"
            } ${showPauseHint ? "opacity-100" : ""}`}
          >
            {playing ? <Pause className="size-5 fill-current" /> : <Play className="ml-0.5 size-5 fill-current" />}
          </button>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? "Unmute video" : "Mute video"}
            className="absolute right-2 top-2 z-[2] flex size-9 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-sm transition hover:bg-black/55"
          >
            {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
          </button>
        </>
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
