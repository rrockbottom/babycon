import { useEffect, useState } from "react";
import { assetUrl } from "../lib/assets";
import { loadCatalog, useCatalogVersion } from "../lib/catalog-store";

const DEFAULT_VIDEO = "/videos/hero.mp4";
const DEFAULT_POSTER = "/images/banners/hero-1.webp";

export function VideoBackdrop({ opacity = 0.14 }: { opacity?: number }) {
  const version = useCatalogVersion();
  const [video, setVideo] = useState(DEFAULT_VIDEO);
  const [poster, setPoster] = useState(DEFAULT_POSTER);

  useEffect(() => {
    loadCatalog().then((catalog) => {
      setVideo(catalog.heroVideo || DEFAULT_VIDEO);
      setPoster(catalog.heroPoster || DEFAULT_POSTER);
    });
  }, [version]);

  return (
    <video
      key={video}
      className="pointer-events-none absolute inset-0 size-full object-cover"
      style={{ opacity }}
      autoPlay
      muted
      loop
      playsInline
      preload="metadata"
      poster={assetUrl(poster)}
      aria-hidden="true"
    >
      <source src={assetUrl(video)} type="video/mp4" />
    </video>
  );
}
