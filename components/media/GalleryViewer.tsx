"use client";

import Image from "next/image";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { ViewerBoundary } from "./ViewerBoundary";
import { useModalHistory } from "./useModalHistory";
import { playVideo } from "./sound";
import { VideoControls } from "./VideoControls";

export type Slide = {
  key: string;
  title: string;
  /** Our own video file, a YouTube/Vimeo embed (autoplay link), or one photo. */
  type: "file" | "embed" | "photo";
  src: string;
  /** "9 / 16", "16 / 9" or "3 / 2". */
  ratio: string;
  poster?: string;
  alt?: string;
  instagram?: string;
  /** Where "Open ↗" goes when the item can't play here. */
  href?: string;
};

/** Touch screens: the arrows fade after this long without a tap. */
const IDLE_MS = 2000;

/**
 * The full-screen viewer behind portfolio grids (owner, 26 Nov 2026): one item at a time on
 * black, in its own ratio (9:16 fits the height, 16:9 the width), opened by a tap so it plays
 * with sound. Swipe left/right (or the arrows, or ←/→) for the previous/next item, swipe down,
 * ×, Escape or the browser's Back to close. Phones only (FormatGallery); reels and AI avatars,
 * never long-form.
 * Sound follows the one site-wide setting (./sound). Videos share ONE <video> element whose src
 * is swapped inside the tap/swipe/arrow handler, so iOS keeps the gesture's permission for sound
 * from item to item; if a browser still refuses, it plays muted with "Tap for sound". YouTube
 * embeds and photos mount per item. The next item's poster is preloaded.
 */
export function GalleryViewer({
  slides,
  start,
  onClose,
}: {
  slides: Slide[];
  start: number;
  onClose: () => void;
}) {
  // A start outside the list (shouldn't happen) opens the first item rather than nothing.
  const [at, setAt] = useState(() =>
    Number.isInteger(start) && start >= 0 && start < slides.length ? start : 0,
  );
  const [idle, setIdle] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const slide = slides[at];
  const vid = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useModalHistory(onClose);

  /** Shows item i in the shared video element (or stops it); called inside the gesture. */
  const show = useCallback(
    (i: number) => {
      const s = slides[i];
      const v = vid.current;
      if (!v) return;
      if (s?.type !== "file" || !s.src) return void v.pause();
      if (v.getAttribute("src") !== s.src) {
        v.poster = s.poster ?? "";
        v.src = s.src;
      }
      void playVideo(v);
    },
    [slides],
  );

  // The opening tap: React runs layout effects of a click's update in the same task, so play()
  // here still counts as the tap (the viewer isn't lazy-loaded for this reason).
  useLayoutEffect(() => {
    show(at);
    const v = vid.current;
    return () => {
      if (!v) return;
      v.pause();
      v.removeAttribute("src");
      v.load();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the item it opened on
  }, []);

  const wake = useCallback(() => {
    setIdle(false);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setIdle(true), IDLE_MS);
  }, []);

  const go = (d: number) => {
    const i = Math.min(slides.length - 1, Math.max(0, at + d));
    if (i === at) return;
    show(i);
    setAt(i);
  };

  useEffect(() => {
    const d = ref.current;
    const opener = document.activeElement as HTMLElement | null;
    if (d && !d.open) d.showModal();
    // Arrows start shown; on touch screens they fade after IDLE_MS (wake() brings them back).
    timer.current = setTimeout(() => setIdle(true), IDLE_MS);
    const t = timer;
    return () => {
      clearTimeout(t.current);
      // Focus goes back to the card that opened it.
      opener?.focus({ preventScroll: true });
    };
  }, []);

  // Preload only the next item's poster (or photo).
  useEffect(() => {
    const next = slides[at + 1];
    const src = next?.type === "photo" ? null : next?.poster;
    if (src) new window.Image().src = src;
  }, [at, slides]);

  const [w, h] = String(slide?.ratio ?? "16 / 9")
    .split("/")
    .map((n) => Number(n.trim()) || 1);
  const box = { "--rw": w, "--rh": h, aspectRatio: `${w} / ${h}` } as CSSProperties;

  return (
    <dialog
      ref={ref}
      className={idle ? "gv idle" : "gv"}
      aria-label={slide?.title ?? "Viewer"}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(1);
        else if (e.key === "ArrowLeft") go(-1);
        else return;
        e.preventDefault();
        wake();
      }}
      onPointerDown={wake}
      onPointerMove={(e) => e.pointerType === "mouse" && wake()}
      onTouchStart={(e) => {
        const t = e.touches[0];
        touch.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
      }}
      onTouchEnd={(e) => {
        const s = touch.current;
        touch.current = null;
        if (!s) return;
        const t = e.changedTouches[0];
        const dx = t.clientX - s.x;
        const dy = t.clientY - s.y;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.2) go(dx < 0 ? 1 : -1);
        else if (dy > 90 && dy > Math.abs(dx) * 1.2) onClose();
      }}
    >
      <button type="button" className="gv-close" onClick={onClose} aria-label="Close">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>

      <div className="gv-stage">
        {/* The one video element, kept across items (see above). */}
        <div className="gv-box" style={box} hidden={slide?.type !== "file"}>
          <video
            ref={vid}
            playsInline
            loop
            preload="auto"
            onError={() => slide && setFailed(slide.key)}
            onClick={(e) => {
              const v = e.currentTarget;
              if (v.paused) void playVideo(v);
              else v.pause();
            }}
          />
          <VideoControls video={vid} />
          {slide && failed === slide.key && <Unplayable slide={slide} />}
        </div>
        {slide && slide.type !== "file" && (
          <div className="gv-box" style={box} key={slide.key}>
            <ViewerBoundary key={slide.key} fallback={<Unplayable slide={slide} />}>
              <SlideMedia slide={slide} />
            </ViewerBoundary>
          </div>
        )}
        {!slide && <p className="gv-fail">Nothing to show here.</p>}
      </div>

      {at > 0 && (
        <button
          type="button"
          className="gv-arrow prev"
          onClick={() => go(-1)}
          aria-label="Previous"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M14.5 5.5L8 12l6.5 6.5" />
          </svg>
        </button>
      )}
      {at < slides.length - 1 && (
        <button type="button" className="gv-arrow next" onClick={() => go(1)} aria-label="Next">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9.5 5.5L16 12l-6.5 6.5" />
          </svg>
        </button>
      )}

      <div className="gv-cap">
        <span className="gv-title">{slide?.title}</span>
        <span className="gv-count" aria-live="polite">
          {at + 1} / {slides.length}
        </span>
        {slide?.instagram && (
          <a href={slide.instagram} target="_blank" rel="noopener noreferrer" className="gv-ig">
            View on Instagram ↗
          </a>
        )}
      </div>
    </dialog>
  );
}

function SlideMedia({ slide }: { slide: Slide }) {
  if (!slide.src) return <Unplayable slide={slide} />;
  return slide.type === "embed" ? (
    <iframe
      src={slide.src}
      title={slide.title}
      allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
      allowFullScreen
    />
  ) : (
    <Image
      src={slide.src}
      alt={slide.alt || slide.title}
      fill
      sizes="100vw"
      priority
      style={{ objectFit: "contain" }}
    />
  );
}

/** Shown in place of an item that can't render: "This video couldn't load · Open ↗". */
function Unplayable({ slide }: { slide: Slide }) {
  const href = slide.href ?? slide.src;
  return (
    <p className="gv-fail" role="status">
      This {slide.type === "photo" ? "photo" : "video"} couldn’t load
      {href && (
        <>
          {" · "}
          <a href={href} target="_blank" rel="noopener noreferrer">
            Open ↗
          </a>
        </>
      )}
    </p>
  );
}
