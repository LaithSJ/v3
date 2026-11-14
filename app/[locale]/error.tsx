"use client";

import { useParams } from "next/navigation";
import en from "@/messages/en.json";
import ar from "@/messages/ar.json";

/** Shown if a section fails to render (e.g. the API is down past the cache). Strings come from the message files. */
export default function Error({ reset }: { error: Error; reset: () => void }) {
  const { locale } = useParams<{ locale: string }>();
  const t = (locale === "ar" ? ar : en).errors;
  return (
    <section className="section container" style={{ textAlign: "center", paddingBottom: 40 }}>
      <h1 className="sec-title">{t.errorTitle}</h1>
      <p className="sec-sub" style={{ marginInline: "auto" }}>{t.errorBody}</p>
      <button type="button" className="btn btn-dark" style={{ marginTop: 24 }} onClick={reset}>{t.retry}</button>
    </section>
  );
}
