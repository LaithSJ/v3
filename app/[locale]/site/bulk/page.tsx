import type { Metadata } from "next";
import Icon, { type IconName } from "@/components/ui/Icon";
import { FormCard, FormPageFrame, Hero, IconCard, SectionHead, Steps } from "@/components/forms/FormPage";
import f from "@/components/forms/Forms.module.css";
import { getDictionary } from "@/i18n/dictionaries";
import { formPageMetadata } from "@/lib/forms/metadata";

const PATH = "/site/bulk";
const WHO: IconName[] = ["globe", "gamepad", "bag"];
const FEATURES: IconName[] = ["gamepad", "phone", "film", "globe", "sliders", "trending"];
const STEPS: IconName[] = ["message", "list", "tag", "zap"];

export const generateMetadata = (): Promise<Metadata> => formPageMetadata("bulk", PATH);

/** Bulk orders: who it is for, what can be sourced, how it works, and the request form (served at /site/bulk; /bulk redirects here). */
export default async function BulkPage() {
  const dict = await getDictionary();
  const t = dict.forms.bulk;
  return (
    <FormPageFrame path={PATH} name={dict.footer.bulk} extraLd={{ "@type": "Service", serviceType: "Wholesale digital gift cards", description: t.sub }}>
      <Hero kicker={t.kicker} title={t.title} sub={t.sub} actions={[{ href: "#form", label: t.cta }, { href: "#how-it-works", label: t.how, ghost: true }]} />
      <section className={f.block} aria-label={t.title}>
        <ul className={f.grid}>
          {t.who.map((w, i) => (
            <IconCard key={w.title} icon={WHO[i]} title={w.title}><p>{w.text}</p></IconCard>
          ))}
        </ul>
      </section>
      <section className={`${f.block} ${f.band}`} aria-labelledby="bulk-brands">
        <SectionHead id="bulk-brands" title={t.brandsTitle} />
        <ul className={f.points}>
          {t.brandsText.map((line) => (
            <li key={line}><Icon name="check" className="i-sm" /><span>{line}</span></li>
          ))}
        </ul>
        <ul className={f.grid}>
          {t.features.map((text, i) => (
            <li key={text} className={f.feat}><Icon name={FEATURES[i]} className="i-sm" /><span>{text}</span></li>
          ))}
        </ul>
        <div className={f.note}><span><Icon name="shield" className="i-sm" />{t.brandsNote}</span></div>
      </section>
      <section className={f.block} id="how-it-works" aria-labelledby="bulk-steps">
        <SectionHead id="bulk-steps" title={t.stepsTitle} />
        <Steps items={t.steps} icons={STEPS} />
      </section>
      <FormCard kind="bulk" title={t.formTitle} sub={t.formSub} labels={t} />
    </FormPageFrame>
  );
}
