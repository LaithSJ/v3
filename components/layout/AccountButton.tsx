"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import { useAuth } from "@/components/providers/AuthProvider";
import { useSite } from "@/components/providers/SiteProvider";
import { useAuthLink } from "@/components/auth/AuthModalProvider";
import { fmt } from "@/i18n/fmt";
import { routes } from "@/lib/routes";
import type { Locale } from "@/i18n/config";
import s from "./Header.module.css";

type Labels = { hello: string; account: string; menu: string; greeting: string; balance: string; addFunds: string; orders: string; topups: string; security: string; signOut: string; signedOut: string };

/**
 * Header account entry. Signed out (or still finding out): a sign-in link that returns to this page
 * afterwards. Signed in: the customer's name and a small menu with the wallet balance and sign-out.
 */
export default function AccountButton({ locale, t }: { locale: Locale; t: Labels }) {
  const { user, logout } = useAuth();
  const { price, toast } = useSite();
  const signIn = useAuthLink("login");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();

  // One header overlay at a time (see HeaderShell): search, the mega menu and other dropdowns close this menu.
  useEffect(() => {
    const close = () => setOpen(false);
    const onOther = (e: Event) => (e as CustomEvent<string>).detail !== id && setOpen(false);
    window.addEventListener("egiftly:search-opened", close);
    window.addEventListener("egiftly:mega-opened", close);
    window.addEventListener("egiftly:dropdown-opened", onOther);
    return () => {
      window.removeEventListener("egiftly:search-opened", close);
      window.removeEventListener("egiftly:mega-opened", close);
      window.removeEventListener("egiftly:dropdown-opened", onOther);
    };
  }, [id]);
  useEffect(() => {
    if (open) window.dispatchEvent(new CustomEvent("egiftly:dropdown-opened", { detail: id }));
  }, [open, id]);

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
    return (
      <Link {...signIn} className={s.account} aria-label={t.account}>
        <Icon name="user" className="i-lg" />
        <span><small>{t.hello}</small><b>{t.account}</b></span>
      </Link>
    );
  }

  const first = user.name.split(/\s+/)[0] || user.email;
  return (
    <>
    <Link href={routes.walletFund(locale)} className={s.walletPill} aria-label={`${t.addFunds}: ${price(user.balance)}`}>
      <b className="tabular">{price(user.balance)}</b>
      <span aria-hidden="true"><Icon name="plus" className="i-sm" /></span>
    </Link>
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
          <Link href={routes.walletFund(locale)} className={s.acctRow} onClick={() => setOpen(false)}>
            <span>{t.balance}</span>
            <b className="tabular">{price(user.balance)}</b>
          </Link>
          <Link href={routes.walletFund(locale)} className={s.acctAdd} onClick={() => setOpen(false)}>
            <Icon name="plus" className="i-sm" />{t.addFunds}
          </Link>
          <Link href={routes.orders(locale)} className={s.acctRow} onClick={() => setOpen(false)}>
            <span>{t.orders}</span>
            <Icon name="chevron-right" className="i-sm flip" />
          </Link>
          <Link href={routes.security(locale)} className={s.acctRow} onClick={() => setOpen(false)}>
            <span>{t.security}</span>
            <Icon name="chevron-right" className="i-sm flip" />
          </Link>
          <Link href={routes.topups(locale)} className={s.acctRow} onClick={() => setOpen(false)}>
            <span>{t.topups}</span>
            <Icon name="chevron-right" className="i-sm flip" />
          </Link>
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
    </>
  );
}
