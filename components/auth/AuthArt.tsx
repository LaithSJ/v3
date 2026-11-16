"use client";

import GiftCard from "@/components/ui/GiftCard";
import Icon, { isIconName } from "@/components/ui/Icon";
import type { AuthView } from "./context";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Auth.module.css";

const CARDS = [
  { slug: "playstation", name: "PlayStation", category: "gaming", amount: 50 },
  { slug: "steam", name: "Steam", category: "gaming", amount: 20 },
  { slug: "amazon", name: "Amazon", category: "online-shopping", amount: 25 },
];

const KEY = { login: "login", register: "register", forgot: "forgot" } as const;

/** The dark brand panel beside the form. `compact` (inside the dialog) drops the card stack. */
export default function AuthArt({ view, t, compact = false }: { view: AuthView; t: Dictionary["auth"]; compact?: boolean }) {
  const art = t.art[KEY[view]];
  return (
    <section className={`${s.art} ${compact ? s.artCompact : ""}`} aria-hidden="true">
      <div className={s.artIn}>
        <span className={s.kicker}>{art.kicker}</span>
        <h2>{art.title}</h2>
        <p>{art.lead}</p>
        {compact ? null : (
          <div className={s.stack}>
            {CARDS.map((c, i) => (
              <div key={c.slug} className={`${s.cardArt} ${s[`c${i}`]}`}>
                <GiftCard brandSlug={c.slug} brandName={c.name} categorySlug={c.category} faceValue={{ amount: c.amount, unit: "USD" }} seed={`auth-${c.slug}`} />
              </div>
            ))}
          </div>
        )}
        <ul className={s.points}>
          {art.points.map(([icon, title, sub]) => (
            <li key={title}>
              <span><Icon name={isIconName(icon) ? icon : "check"} /></span>
              <div><b>{title}</b><small>{sub}</small></div>
            </li>
          ))}
        </ul>
      </div>
      <p className={s.artFoot}><Icon name="shield" className="i-sm" />{t.art.foot}</p>
    </section>
  );
}
