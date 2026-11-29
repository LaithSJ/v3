"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import Icon from "@/components/ui/Icon";
import History from "./History";
import { checkoutCall } from "@/lib/checkout/client";
import { formatPrice, USD } from "@/lib/format";
import { routes } from "@/lib/routes";
import type { FundPage } from "@/lib/wallet/schemas";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Fund.module.css";

/** The customer's fund requests as their own page: paging is a plain fetch, the address keeps `?page=` so a refresh stays put. */
export default function FundHistory({ locale, t, homeLabel, initial }: { locale: Locale; t: Dictionary["wallet"]["fund"]; homeLabel: string; initial: FundPage }) {
  const [page, setPage] = useState<FundPage>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const go = useCallback(async (n: number) => {
    setBusy(true);
    const res = await checkoutCall<FundPage>("GET", `/fund-requests?page=${n}`, locale, undefined, "/api/wallet");
    setBusy(false);
    if (res.data) {
      setPage(res.data);
      setError(false);
      window.history.replaceState(null, "", n > 1 ? `?page=${n}` : window.location.pathname);
    } else setError(true);
  }, [locale]);
  return (
    <>
      <nav className={s.crumbs} aria-label={t.crumbWallet}>
        <Link href={routes.home(locale)}>{homeLabel}</Link>
        <Icon name="chevron-right" className={`i-sm ${s.flip}`} />
        <Link href={routes.walletFund(locale)}>{t.crumbWallet}</Link>
        <Icon name="chevron-right" className={`i-sm ${s.flip}`} />
        <span aria-current="page">{t.history.title}</span>
      </nav>
      <header className={s.head}>
        <h1>{t.history.title}</h1>
        <p>{t.history.sub}</p>
      </header>
      <History hideHead t={t} locale={locale} page={page} busy={busy} error={error} onPage={(n) => void go(n)} money={(n) => formatPrice(n, USD, locale)} local={(n, code) => formatPrice(n, { code, rate: 1 }, locale)} />
      <p className={s.historyLink}><Link href={routes.walletFund(locale)} className="btn btn-primary btn-sm">{t.addFunds}</Link></p>
    </>
  );
}
