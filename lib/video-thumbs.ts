import sharp from "sharp";
import { parseVideoLink, youtubeThumb, type VideoLink } from "./video.ts";

/**
 * Auto thumbnails for YouTube/Vimeo portfolio videos (owner, 26 Nov 2026). Resolved once, on save
 * (and by scripts/backfill-video-thumbs.mts), and stored on the item as auto_thumbnail_url, so the
 * site never probes YouTube on a page load.
 *   YouTube  maxresdefault.jpg when it's real; videos without an HD thumbnail answer with a 120px
 *            placeholder (or a 404), so those fall back to hqdefault.jpg, which always exists.
 *   Vimeo    the oEmbed thumbnail (asked for at 1280 wide).
 */
export type ResolvedVideo = VideoLink & { thumbnail: string | null; title?: string };

const TIMEOUT = 8_000;

/** The image's pixel width, or 0 when it can't be fetched or read. */
async function widthOf(url: string): Promise<number> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT), cache: "no-store" });
    if (!res.ok) return 0;
    const meta = await sharp(Buffer.from(await res.arrayBuffer())).metadata();
    return meta.width ?? 0;
  } catch {
    return 0;
  }
}

export async function youtubeThumbnail(id: string): Promise<string> {
  const max = youtubeThumb(id, "maxresdefault");
  return (await widthOf(max)) > 120 ? max : youtubeThumb(id, "hqdefault");
}

async function oembed(endpoint: string): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(TIMEOUT), cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

const vimeoUrl = (l: VideoLink) => `https://vimeo.com/${l.id}${l.hash ? `/${l.hash}` : ""}`;

/** Thumbnail (and title, for prefilling) of a YouTube/Vimeo link; null when the link isn't one. */
export async function resolveVideo(
  link: string,
  opts: { title?: boolean } = {},
): Promise<ResolvedVideo | null> {
  const l = parseVideoLink(link);
  if (!l) return null;
  if (l.provider === "youtube") {
    const [thumbnail, meta] = await Promise.all([
      youtubeThumbnail(l.id),
      opts.title
        ? oembed(
            `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${l.id}`)}`,
          )
        : null,
    ]);
    const title = typeof meta?.title === "string" ? meta.title : undefined;
    return { ...l, thumbnail, ...(title ? { title } : {}) };
  }
  const meta = await oembed(
    `https://vimeo.com/api/oembed.json?width=1280&url=${encodeURIComponent(vimeoUrl(l))}`,
  );
  const thumb = typeof meta?.thumbnail_url === "string" ? meta.thumbnail_url : null;
  const title = typeof meta?.title === "string" ? meta.title : undefined;
  return {
    ...l,
    thumbnail: thumb && /^https:\/\/i\.vimeocdn\.com\//.test(thumb) ? thumb : null,
    ...(title ? { title } : {}),
  };
}
