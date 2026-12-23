"use client";

// The owner's analytics tags (lib/site-config.json, key `analyticsTags`).
// The platform's measurement kit (lib/shipsite-events.ts) owns vendor page
// views and only forwards custom events once a loader exists, so this file is
// the only place the vendors' bootstrap loads. One tag, one vendor, each
// configured tag appended from this one effect; the vendor bootstrap is
// written as ordinary code here, never as script text, and this component
// renders nothing itself. Preview builds load no vendor at all. The tag ids
// here come from the site config and are public identifiers, never secrets.
import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

type TagWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
};

export default function AnalyticsTags() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = siteConfig.analyticsTags;
    if (!tags) return;

    const w = window as TagWindow;

    const addScript = (src: string, attrs: Record<string, string> = {}) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      for (const [name, value] of Object.entries(attrs)) script.setAttribute(name, value);
      document.head.appendChild(script);
    };

    // GA4: the gtag bootstrap, then Google's loader for the measurement id.
    if (tags.ga4) {
      w.dataLayer = w.dataLayer || [];
      w.gtag = function gtag() {
        w.dataLayer!.push(arguments);
      };
      w.gtag("js", new Date());
      w.gtag("config", tags.ga4);
      addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
    }

    // Google Tag Manager: the container's dataLayer start, then its loader.
    if (tags.gtm) {
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      addScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`);
    }

    // Microsoft Clarity: the stub the recorder queues through, then the tag.
    if (tags.clarity) {
      if (!w.clarity) {
        const clarity = ((...args: unknown[]) => {
          (clarity.q = clarity.q || []).push(args);
        }) as ((...args: unknown[]) => void) & { q?: unknown[] };
        w.clarity = clarity;
      }
      addScript(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
    }

    // Cloudflare Web Analytics: the beacon with the token it reads.
    if (tags.cloudflare) {
      addScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    // Plausible: the loader URL the config carries (never written here), with
    // the site domain it counts. An invalid or non-https URL is skipped.
    if (tags.plausible?.src) {
      try {
        if (new URL(tags.plausible.src).protocol === "https:") {
          addScript(tags.plausible.src, { "data-domain": tags.plausible.domain ?? "" });
        }
      } catch {
        // A malformed src loads nothing.
      }
    }
  }, []);

  return null;
}
