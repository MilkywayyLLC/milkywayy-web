import type { NextConfig } from "next";
import { TOUR_FRAME_HOSTS } from "./lib/tours";
import { VIDEO_FRAME_HOSTS, VIDEO_THUMB_HOSTS } from "./lib/video";

const indexable = process.env.NEXT_PUBLIC_SITE_ENV === "production";

const nextConfig: NextConfig = {
  // Only the fallback test sets this, to run a second server on its own copy of the build.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  images: {
    formats: ["image/avif", "image/webp"],
    // Images uploaded in the admin (Supabase Storage, public `media` bucket).
    // Plus YouTube/Vimeo auto thumbnails of portfolio link videos (lib/video-thumbs).
    remotePatterns: [
      ...(process.env.NEXT_PUBLIC_SUPABASE_URL
        ? [new URL(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/media/**`)]
        : []),
      ...VIDEO_THUMB_HOSTS.map((hostname) => ({ protocol: "https" as const, hostname })),
    ],
  },
  async redirects() {
    // Property shoots and the booking builder merged into /property-shoots (owner, 1 Oct 2026).
    return [
      { source: "/production/property-shoots", destination: "/property-shoots", statusCode: 301 },
      // The current milkywayy.com (crawled 2 Oct 2026; its pages are noindex, so this is about
      // bookmarks and shared links rather than rankings). See DECISIONS.md "Phase 7". Booking
      // links land on Property shoots; booking happens in the portal (owner, 12 Oct 2026).
      { source: "/book", destination: "/property-shoots", statusCode: 301 },
      { source: "/book-now", destination: "/property-shoots", statusCode: 301 },
      { source: "/booking", destination: "/property-shoots", statusCode: 301 },
      { source: "/booking/:path*", destination: "/property-shoots", statusCode: 301 },
      { source: "/portfolio", destination: "/work", statusCode: 301 },
      { source: "/portfolio/:path*", destination: "/work", statusCode: 301 },
      { source: "/privacy-policy", destination: "/privacy", statusCode: 301 },
      // Common variants people type or other sites link to.
      { source: "/about-us", destination: "/about", statusCode: 301 },
      { source: "/contact-us", destination: "/contact", statusCode: 301 },
      { source: "/terms-and-conditions", destination: "/terms", statusCode: 301 },
      { source: "/services", destination: "/", statusCode: 301 },
      // The old client portal is gone (owner, 4 Oct 2026: nothing imported, no redirects to it):
      // its sign-in paths open the new portal's sign-in. Old share links (/l/, /c/) that aren't
      // ours show "This listing isn't available".
      { source: "/client-login", destination: "/portal/login", statusCode: 301 },
      { source: "/login", destination: "/portal/login", statusCode: 301 },
      { source: "/portal-login", destination: "/portal/login", statusCode: 301 },
      { source: "/dashboard", destination: "/portal/login", statusCode: 301 },
      { source: "/dashboard/:path*", destination: "/portal/login", statusCode: 301 },
    ];
  },
  async headers() {
    // Which sites may be framed (owner, 7 Oct 2026): video players, the three 360 tour hosts,
    // the Cal.com call calendar, and Vercel's preview toolbar. Only frame-src is set, so scripts,
    // images and requests are unaffected.
    const frames = [
      "'self'",
      ...VIDEO_FRAME_HOSTS,
      ...TOUR_FRAME_HOSTS,
      "https://cal.com",
      "https://*.cal.com",
      "https://vercel.live",
      // Stripe embedded Checkout + 3-D Secure + Link (docs.stripe.com/security/guide#content-security-policy).
      "https://js.stripe.com",
      "https://*.js.stripe.com",
      "https://checkout.stripe.com",
      "https://hooks.stripe.com",
      "https://link.com",
      "https://*.link.com",
    ].join(" ");
    const headers = [{ key: "Content-Security-Policy", value: `frame-src ${frames}` }];
    // Staging lock (guide §12): belt and braces on top of the metadata robots tag.
    if (!indexable) headers.push({ key: "X-Robots-Tag", value: "noindex, nofollow" });
    return [{ source: "/:path*", headers }];
  },
};

export default nextConfig;
