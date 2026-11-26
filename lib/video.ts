import type { Media } from "@/content/types";

/**
 * Turn a stored video link into an embeddable player URL that autoplays after the click.
 * Accepts YouTube and Vimeo links, Bunny Stream (embed/play links or "bunny:<library>/<video>")
 * and Mux (stream.mux.com or player.mux.com links, or a bare playback id as "mux:<id>").
 * Returns null for anything else; the admin rejects links this can't play.
 */
export function embedUrl(video: string): string | null {
  const v = video.trim();
  const link = parseVideoLink(v);
  if (link?.provider === "youtube")
    return `https://www.youtube-nocookie.com/embed/${link.id}?autoplay=1&rel=0&playsinline=1`;
  if (link?.provider === "vimeo")
    return `https://player.vimeo.com/video/${link.id}?autoplay=1&dnt=1${link.hash ? `&h=${link.hash}` : ""}`;
  const bunny =
    v.match(/^bunny:(\d+)\/([\w-]+)$/) ??
    v.match(
      /^https:\/\/(?:iframe\.mediadelivery\.net|video\.bunnycdn\.com)\/(?:embed|play)\/(\d+)\/([\w-]+)/,
    );
  if (bunny) return `https://iframe.mediadelivery.net/embed/${bunny[1]}/${bunny[2]}?autoplay=true`;
  const mux =
    v.match(/^mux:([\w]+)$/) ?? v.match(/^https:\/\/(?:stream|player)\.mux\.com\/([\w]+)/);
  if (mux) return `https://player.mux.com/${mux[1]}?autoplay=true`;
  return null;
}

export type VideoLink =
  | { provider: "youtube"; id: string; hash?: undefined }
  | { provider: "vimeo"; id: string; hash?: string };

/**
 * A YouTube or Vimeo link's provider and video id, or null. YouTube: youtu.be/ID,
 * youtube.com/watch?v=ID (v anywhere in the query), /shorts/ID, /embed/ID, /live/ID, /v/ID, on
 * www., m., music. or youtube-nocookie.com, with any ?si= / &t= extras. Vimeo: vimeo.com/ID,
 * vimeo.com/ID/HASH (unlisted), player.vimeo.com/video/ID?h=HASH, and channel/group paths.
 */
export function parseVideoLink(raw: string): VideoLink | null {
  const v = raw.trim();
  if (!v) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  const ytId = (s: string | null | undefined) => (s && /^[\w-]{11}$/.test(s) ? s : null);
  if (host === "youtu.be") {
    const id = ytId(parts[0]);
    return id ? { provider: "youtube", id } : null;
  }
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const id =
      parts[0] === "watch"
        ? ytId(url.searchParams.get("v"))
        : ["shorts", "embed", "live", "v", "e"].includes(parts[0] ?? "")
          ? ytId(parts[1])
          : null;
    return id ? { provider: "youtube", id } : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const at = parts.findIndex((p) => /^\d{5,}$/.test(p));
    if (at < 0) return null;
    const next = parts[at + 1];
    const hash = url.searchParams.get("h") ?? (next && /^[0-9a-f]{6,}$/i.test(next) ? next : null);
    return { provider: "vimeo", id: parts[at], ...(hash ? { hash } : {}) };
  }
  return null;
}

/** The inline error for a link parseVideoLink can't read (admin, portfolio videos). */
export const VIDEO_LINK_UNREAD =
  "Couldn’t read this link — check it’s a YouTube or Vimeo video URL.";

/** YouTube's own thumbnail for a video id (maxres 1280×720 may not exist; hq 480×360 always does). */
export const youtubeThumb = (id: string, size: "maxresdefault" | "hqdefault" = "hqdefault") =>
  `https://i.ytimg.com/vi/${id}/${size}.jpg`;

/** Image hosts of auto thumbnails (next.config.ts images.remotePatterns). */
export const VIDEO_THUMB_HOSTS = ["i.ytimg.com", "i.vimeocdn.com"];

/** A 9:16 reel's YouTube link: youtube.com/shorts/ID or youtu.be/ID. Returns the video id. */
export const youtubeShort = (v: string) =>
  v
    .trim()
    .match(
      /^(?:https?:\/\/)?(?:(?:www\.|m\.)?youtube\.com\/shorts\/|youtu\.be\/)([\w-]{11})(?:[?&/#]|$)/,
    )?.[1] ?? null;

/** What the admin asks for. Bunny and Mux links still play, but aren't offered any more. */
export const VIDEO_HINT = "YouTube or Vimeo link (unlisted is fine)";
export const VIDEO_REFUSED = "Link not recognised. Use a YouTube or Vimeo link.";

/** Hosts the site may frame for video (next.config.ts frame-src). */
export const VIDEO_FRAME_HOSTS = [
  "https://www.youtube-nocookie.com",
  "https://www.youtube.com",
  "https://player.vimeo.com",
  "https://iframe.mediadelivery.net",
  "https://player.mux.com",
];

/**
 * A portfolio item's cover as the site shows it (owner, 26 Nov 2026): the custom uploaded image
 * when there is one, else the video's auto thumbnail (auto_thumbnail_url, stored on save). A
 * YouTube link saved before that column existed falls back to its hqdefault.jpg, so a card is
 * never empty. Empty alt text becomes the item's title.
 */
export function withAutoCover(
  m: Media | null | undefined,
  autoThumbnail: string | null | undefined,
  title: string,
): Media {
  const media: Media = { ...(m ?? { alt: "" }) };
  if (!media.alt?.trim()) media.alt = title;
  if (media.src) return media;
  const link = media.video ? parseVideoLink(media.video) : null;
  const auto = autoThumbnail || (link?.provider === "youtube" ? youtubeThumb(link.id) : undefined);
  if (!auto) return media;
  media.src = auto;
  delete media.placeholder;
  delete media.width;
  delete media.height;
  return media;
}
