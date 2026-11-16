"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Icon from "@/components/ui/Icon";
import { fmt } from "@/i18n/fmt";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { routes } from "@/lib/routes";
import s from "./Checkout.module.css";

/** Minimal landing page after paying. The real order page (status polling, codes) replaces it. */
export default function OrderPending({ locale, t }: { locale: Locale; t: Dictionary["checkout"]["pending"] }) {
  const raw = useSearchParams().get("id") ?? "";
  const id = /^\d{1,12}$/.test(raw) ? raw : "";
  return (
    <div className="container">
      <div className={s.empty}>
        <span className={s.emptyIc}><Icon name="check" className="i-lg" /></span>
        <b>{t.title}</b>
        <p>{id ? fmt(t.body, { id }) : ""}</p>
        <Link href={routes.home(locale)} className="btn btn-dark btn-sm">{t.home}</Link>
      </div>
    </div>
  );
}
