import { useId } from "react";

type LogoProps = {
  /** Tailwind height utility for the logo, e.g. "h-9". */
  className?: string;
  /** Wrap the mark in a cream plaque so the artwork stays legible on pink or dark surfaces. */
  plaque?: boolean;
  plaqueClassName?: string;
};

/**
 * Babycon wordmark with a friendly baby-face badge. Drawn as inline SVG so the
 * lettering stays crisp at every size, inherits the site's rounded font and
 * needs no extra image download. The `plaque` variant keeps the artwork
 * legible on blush or dark surfaces.
 */
export function Logo({ className = "h-10", plaque = false, plaqueClassName = "" }: LogoProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const wordId = `babycon-word-${uid}`;
  const faceId = `babycon-face-${uid}`;

  const mark = (
    <svg
      viewBox="0 0 320 80"
      role="img"
      aria-label="Babycon Clothing"
      xmlns="http://www.w3.org/2000/svg"
      className={`block w-auto select-none ${className}`}
    >
      <defs>
        <linearGradient id={wordId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#c21847" />
          <stop offset="0.55" stopColor="#97355a" />
          <stop offset="1" stopColor="#d1497f" />
        </linearGradient>
        <linearGradient id={faceId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe4ec" />
          <stop offset="1" stopColor="#ffc9dd" />
        </linearGradient>
      </defs>

      {/* Baby-face badge */}
      <circle cx="36" cy="40" r="30" fill="#fff1f5" stroke="#f8c8dc" strokeWidth="2" />
      <circle cx="36" cy="40" r="24" fill={`url(#${faceId})`} />
      <path
        d="M36 15c1-6 8-7 9-1 1 4-3 6-5 3"
        fill="none"
        stroke="#b85c7a"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="27" cy="38" r="2.6" fill="#514047" />
      <circle cx="45" cy="38" r="2.6" fill="#514047" />
      <circle cx="23" cy="46" r="3.4" fill="#f472b6" opacity="0.55" />
      <circle cx="49" cy="46" r="3.4" fill="#f472b6" opacity="0.55" />
      <path
        d="M29 47c2.5 3.5 9.5 3.5 12 0"
        fill="none"
        stroke="#b85c7a"
        strokeWidth="2.6"
        strokeLinecap="round"
      />

      {/* Little sparkle */}
      <path
        d="M60 12l2 4.5 4.8.5-3.6 3.2 1.1 4.7-4.3-2.5-4.3 2.5 1.1-4.7-3.6-3.2 4.8-.5L60 12Z"
        fill="#f6b73c"
      />

      {/* Wordmark */}
      <text
        x="76"
        y="48"
        fontFamily="Quicksand, 'Trebuchet MS', sans-serif"
        fontSize="36"
        fontWeight="700"
        letterSpacing="1.2"
        fill={`url(#${wordId})`}
      >
        BABYCON
      </text>
      <text
        x="78"
        y="67"
        fontFamily="Quicksand, 'Trebuchet MS', sans-serif"
        fontSize="8"
        fontWeight="700"
        letterSpacing="6.2"
        fill="#514047"
      >
        CLOTHING
      </text>

      {/* Tiny heart */}
      <path
        d="M292 20c3-5 10-2 8 3-1.4 3.6-8 7-8 7s-6.6-3.4-8-7c-2-5 5-8 8-3Z"
        fill="#f472b6"
        opacity="0.8"
      />
    </svg>
  );

  if (!plaque) return mark;

  return (
    <span
      className={`inline-flex items-center rounded-2xl bg-[#fff1f5] px-3.5 py-2.5 shadow-[0_10px_30px_-18px_rgba(81,64,71,0.4)] ${plaqueClassName}`}
    >
      {mark}
    </span>
  );
}
