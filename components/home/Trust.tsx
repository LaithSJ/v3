import Icon, { type IconName } from "@/components/ui/Icon";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Home.module.css";

const ICONS: IconName[] = ["zap", "lock", "key", "headset"];

export default function Trust({ t }: { t: Dictionary["trust"] }) {
  return (
    <section className={`container ${s.trust}`} aria-label={t.map((x) => x.title).join(", ")}>
      <div className={s.trustGrid}>
        {t.map((item, i) => (
          <div key={item.title} className={s.trustItem}>
            <span className={s.trustIc}><Icon name={ICONS[i]} /></span>
            <div><h3>{item.title}</h3><p>{item.body}</p></div>
          </div>
        ))}
      </div>
    </section>
  );
}
