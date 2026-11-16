"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import { useAuth } from "@/components/providers/AuthProvider";
import { useSite } from "@/components/providers/SiteProvider";
import { safeNext } from "@/lib/auth/next";
import { routes } from "@/lib/routes";
import { fmt } from "@/i18n/fmt";
import type { Locale } from "@/i18n/config";
import s from "./Header.module.css";

type Labels = { hello: string; account: string; menu: string; greeting: string; balance: string; signOut: string; signedOut: string };

/**
 * Header account entry. Signed out (or still finding out): a sign-in link that returns to this page
 * afterwards. Signed in: the customer's name and a small menu with the wallet balance and sign-out.
 */
export default function AccountButton({ locale, t }: { locale: Locale; t: Labels }) {
  const { user, logout } = useAuth();
  const { price, toast } = useSite();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => root.current && !root.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user) {
    const back = safeNext(pathname, locale);
    return (
      <Link href={routes.login(locale, back === `/${locale}` ? undefined : back)} className={s.account} aria-label={t.account}>
        <Icon name="user" className="i-lg" />
        <span><small>{t.hello}</small><b>{t.account}</b></span>
      </Link>
    );
  }

  const first = user.name.split(/\s+/)[0] || user.email;
  return (
    <div className={s.dd} ref={root}>
      <button type="button" className={s.account} aria-haspopup="true" aria-expanded={open} aria-label={t.menu} onClick={() => setOpen((o) => !o)}>
        <Icon name="user" className="i-lg" />
        <span><small>{fmt(t.greeting, { name: first })}</small><b>{t.account}</b></span>
      </button>
      {open ? (
        <div className={`${s.ddPanel} ${s.acctPanel}`}>
          <div className={s.acctWho}>
            <b>{user.name}</b>
            <span dir="ltr">{user.email}</span>
          </div>
          <div className={s.acctRow}><span>{t.balance}</span><b className="tabular">{price(user.balance)}</b></div>
          <button
            type="button"
            className={s.acctOut}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await logout();
              setOpen(false);
              setBusy(false);
              toast({ title: t.signedOut });
              router.refresh();
            }}
          >
            {t.signOut}
          </button>
        </div>
      ) : null}
    </div>
  );
}
