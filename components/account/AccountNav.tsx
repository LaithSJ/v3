"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon, { type IconName } from "@/components/ui/Icon";
import { routes } from "@/lib/routes";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Account.module.css";

type Item = { key: string; icon: IconName; label: string; href?: string; match?: string };

/**
 * The account area's menu: a side list on desktop, a horizontally scrolling strip on phones. Pages that do not exist yet
 * (overview, security, profile) are shown disabled with "Soon", never as links that lead to a 404.
 */
export default function AccountNav({ locale, t }: { locale: Locale; t: Dictionary["account"]["nav"] }) {
  const pathname = usePathname();
  const items: (Item | "sep")[] = [
    { key: "overview", icon: "home", label: t.overview },
    { key: "orders", icon: "bag", label: t.orders, href: routes.orders(locale), match: "/account/orders" },
    { key: "wallet", icon: "card", label: t.wallet, href: routes.walletFund(locale), match: "/account/wallet/fund" },
    { key: "walletHistory", icon: "receipt", label: t.walletHistory, href: routes.walletHistory(locale), match: "/account/wallet/history" },
    { key: "topups", icon: "zap", label: t.topups, href: routes.topups(locale), match: "/account/top-ups" },
    { key: "favorites", icon: "heart", label: t.favorites, href: routes.favorites(locale), match: "/favorites" },
    "sep",
    { key: "support", icon: "headset", label: t.support, href: routes.support(locale), match: "/account/support" },
    { key: "security", icon: "shield", label: t.security, href: routes.security(locale), match: "/account/security" },
    { key: "profile", icon: "user", label: t.profile },
  ];
  return (
    <nav className={s.nav} aria-label={t.label}>
      <ul>
        {items.map((it) =>
          it === "sep" ? (
            <li key="sep" className={s.sep} role="presentation" aria-hidden="true" />
          ) : (
            <li key={it.key}>
              {it.href ? (
                <Link href={it.href} aria-current={it.match && pathname.includes(it.match) ? "page" : undefined}>
                  <Icon name={it.icon} className="i-sm" />
                  <span>{it.label}</span>
                </Link>
              ) : (
                <span className={s.off} aria-disabled="true">
                  <Icon name={it.icon} className="i-sm" />
                  <span>{it.label}</span>
                  <small>{t.soon}</small>
                </span>
              )}
            </li>
          ),
        )}
      </ul>
    </nav>
  );
}
