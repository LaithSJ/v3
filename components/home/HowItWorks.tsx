import Icon, { type IconName } from "@/components/ui/Icon";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Home.module.css";

const ICONS: IconName[] = ["search", "lock", "mail"];

export default function HowItWorks({ t }: { t: Dictionary["how"] }) {
  return (
    <section className="section container" id="how" aria-labelledby="how-title">
      <div className="sec-head">
        <div>
          <div className="eyebrow">{t.eyebrow}</div>
          <h2 className="sec-title" id="how-title">{t.title}</h2>
        </div>
      </div>
      <ol className={s.steps}>
        {t.steps.map((step, i) => (
          <li key={step.title} className={s.step}>
            <div className={s.stepTop}>
              <span className={s.stepIc}><Icon name={ICONS[i] ?? "check"} /></span>
              <span className={`${s.stepNo} tabular`} aria-hidden="true">0{i + 1}</span>
            </div>
            <h3>{step.title}</h3>
            <p>{step.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
