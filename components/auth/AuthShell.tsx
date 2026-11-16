import type { ReactNode } from "react";
import GiftCard from "@/components/ui/GiftCard";
import Icon, { isIconName } from "@/components/ui/Icon";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Auth.module.css";

const CARDS = [
  { slug: "playstation", name: "PlayStation", category: "gaming", amount: 50 },
  { slug: "steam", name: "Steam", category: "gaming", amount: 20 },
  { slug: "amazon", name: "Amazon", category: "online-shopping", amount: 25 },
];

/** Sign-in / registration / reset pages: a brand panel (hidden on small screens) beside the form. */
export default function AuthShell({ mode, dict, children }: { mode: "login" | "register" | "forgot"; dict: Dictionary; children: ReactNode }) {
  const art = dict.auth.art[mode];
  return (
    <div className={s.page}>
      <section className={s.art} aria-hidden="true">
        <div className={s.artIn}>
          <span className={s.kicker}>{art.kicker}</span>
          <h2>{art.title}</h2>
          <p>{art.lead}</p>
          <div className={s.stack}>
            {CARDS.map((c, i) => (
              <div key={c.slug} className={`${s.cardArt} ${s[`c${i}`]}`}>
                <GiftCard brandSlug={c.slug} brandName={c.name} categorySlug={c.category} faceValue={{ amount: c.amount, unit: "USD" }} seed={`auth-${c.slug}`} />
              </div>
            ))}
          </div>
          <ul className={s.points}>
            {art.points.map(([icon, title, sub]) => (
              <li key={title}>
                <span><Icon name={isIconName(icon) ? icon : "check"} /></span>
                <div><b>{title}</b><small>{sub}</small></div>
              </li>
            ))}
          </ul>
        </div>
        <p className={s.artFoot}><Icon name="shield" className="i-sm" />{dict.auth.art.foot}</p>
      </section>
      <section className={s.main}>
        <div className={s.box}>{children}</div>
      </section>
    </div>
  );
}
