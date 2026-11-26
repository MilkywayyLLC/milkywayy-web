-- Auto thumbnails for YouTube/Vimeo portfolio videos (owner, 26 Nov 2026).
-- A link video's cover is optional: when media.src is empty the site shows auto_thumbnail_url,
-- resolved by the admin on save (YouTube maxresdefault, else hqdefault; Vimeo oEmbed) and by
-- scripts/backfill-video-thumbs.mts for items saved before this. Uploaded files still need a cover.
alter table public.portfolio_items
  add column if not exists video_provider text check (video_provider in ('youtube', 'vimeo')),
  add column if not exists video_id text,
  add column if not exists auto_thumbnail_url text;
