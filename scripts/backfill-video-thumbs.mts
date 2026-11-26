/**
 * One-off (26 Nov 2026): store auto_thumbnail_url (plus video_provider / video_id) on portfolio
 * items whose video is a YouTube or Vimeo link and that have no custom cover (media.src empty),
 * resolved the way the admin does on save (lib/video-thumbs). Items with a custom cover are never
 * touched. Needs migration 20261126090000_portfolio_video_thumbnails first.
 *
 *   Direct:   SUPABASE_SERVICE_ROLE_KEY=… node --env-file=.env.local scripts/backfill-video-thumbs.mts [--dry-run]
 *   As SQL:   node scripts/backfill-video-thumbs.mts --rows rows.json > backfill.sql
 *             (rows.json: [{ id, media, auto_thumbnail_url }] from
 *              select id, media, auto_thumbnail_url from portfolio_items)
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { parseVideoLink } from "../lib/video.ts";
import { resolveVideo } from "../lib/video-thumbs.ts";

type Row = {
  id: string;
  media: { src?: string; video?: string } | null;
  auto_thumbnail_url?: string | null;
};
const arg = (n: string) => process.argv.includes(n);
const rowsFile = process.argv[process.argv.indexOf("--rows") + 1];
const fromFile = arg("--rows");

const db = fromFile
  ? null
  : createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false },
    });

const rows: Row[] = fromFile
  ? JSON.parse(readFileSync(rowsFile, "utf8"))
  : await (async () => {
      const { data, error } = await db!
        .from("portfolio_items")
        .select("id, media, auto_thumbnail_url");
      if (error) throw new Error(error.message);
      return data as Row[];
    })();

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
let done = 0;
let skipped = 0;
for (const r of rows) {
  const video = r.media?.video ?? "";
  const link = parseVideoLink(video);
  if (!link || r.media?.src || r.auto_thumbnail_url) {
    skipped++;
    continue;
  }
  const res = await resolveVideo(video);
  const thumb = res?.thumbnail ?? null;
  if (!thumb) {
    console.error(`-- ${r.id}: no thumbnail from ${link.provider} (${link.id})`);
    continue;
  }
  done++;
  if (fromFile) {
    console.log(
      `update public.portfolio_items set video_provider = ${q(link.provider)}, video_id = ${q(link.id)}, auto_thumbnail_url = ${q(thumb)} where id = ${q(r.id)} and coalesce(media->>'src', '') = '';`,
    );
  } else if (arg("--dry-run")) {
    console.log(`${r.id}: ${thumb}`);
  } else {
    const { error } = await db!
      .from("portfolio_items")
      .update({ video_provider: link.provider, video_id: link.id, auto_thumbnail_url: thumb })
      .eq("id", r.id);
    if (error) throw new Error(`${r.id}: ${error.message}`);
  }
}
console.error(
  `-- ${done} item(s) resolved, ${skipped} skipped (no link, custom cover, or already set).`,
);
