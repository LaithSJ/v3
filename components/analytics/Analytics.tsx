"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { HONOR_PRIVACY_SIGNALS, type AnalyticsConfig } from "@/lib/analytics/config";
import { clarityTag } from "@/lib/analytics/clarity";
import { pageView, safePath, startGtag } from "@/lib/analytics/gtag";

/** Do Not Track / Global Privacy Control, when the site chooses to honour them (see HONOR_PRIVACY_SIGNALS). */
function visitorOptedOut(): boolean {
  if (!HONOR_PRIVACY_SIGNALS) return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.doNotTrack === "1" || nav.globalPrivacyControl === true;
}

/** One page_view per route change (first load included): the path only, never the query string. */
function PageViews() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);
  useEffect(() => {
    const path = safePath(pathname);
    if (last.current === path) return;
    last.current = path;
    pageView(path, window.location.origin);
  }, [pathname]);
  return null;
}

/**
 * Loads Google Analytics 4 and Microsoft Clarity after the page is interactive. It only exists when the server decided analytics may run
 * (IDs set, not staging: see lib/analytics/config.ts), and then still waits for the browser check. Without a config nothing is rendered.
 */
export default function Analytics({ config, locale }: { config: AnalyticsConfig; locale: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the visitor's browser signals are only known after hydration
    if (!visitorOptedOut()) setOn(true);
  }, []);
  useEffect(() => {
    if (on && config.ga) startGtag(config.ga);
  }, [on, config.ga]);
  useEffect(() => {
    if (on && config.clarity) clarityTag("lang", locale);
  }, [on, config.clarity, locale]);
  if (!on) return null;
  return (
    <>
      {config.ga ? (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${config.ga}`} strategy="afterInteractive" />
          <Suspense fallback={null}>
            <PageViews />
          </Suspense>
        </>
      ) : null}
      {config.clarity ? (
        <Script id="clarity-init" strategy="afterInteractive">
          {`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script",${JSON.stringify(config.clarity)});`}
        </Script>
      ) : null}
    </>
  );
}
