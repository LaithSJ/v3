"use client";

import { useState } from "react";
import GiftCard from "@/components/ui/GiftCard";
import Icon from "@/components/ui/Icon";
import { maskedDigits } from "@/lib/card-art/style";
import type { Product } from "@/lib/api/schemas";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Pdp.module.css";

type T = Dictionary["pdp"];
type View = "card" | "code";

/**
 * Product views: the card art (the denomination's own picture when it has one) and
 * an illustration of the delivered code (the digits shown are decorative, never a real code).
 */
export default function Gallery({ product: p, t, accent }: { product: Product; t: T; accent: string }) {
  const views: View[] = ["card", "code"];
  const [view, setView] = useState<View>("card");
  const art = (cls?: string) => <GiftCard brandSlug={p.brand.slug} brandName={p.brand.name} categorySlug={p.category.slug} faceValue={p.faceValue} image={p.image} seed={p.slug} className={cls} />;

  return (
    <div className={s.gallery}>
      <div className={s.stage} style={{ ["--brand" as string]: accent }}>
        <div className={s.stageChips}>
          <span><Icon name="zap" className="i-xs" />{t.instant}</span>
          <span><Icon name="key" className="i-xs" />{t.digital}</span>
        </div>
        <div key={view} className={`${s.view} ${view === "card" ? s.viewCard : ""}`}>
          {view === "card" ? art() : null}
          {view === "code" ? (
            <div className={s.codeMock} aria-hidden="true">
              <div className={s.cmHead}>
                <div className={s.cmArt}>{art()}</div>
                <div><b>{t.codeMock.title}</b><small>{p.name}</small></div>
                <span className={s.cmCheck}><Icon name="check" className="i-sm" /></span>
              </div>
              <div className={s.cmLabel}>{t.codeMock.label}</div>
              <div className={s.cmCode}><span>{maskedDigits(p.slug)}-<span className={s.blur}>X7QK-93LM</span></span><span className={s.cmCopy}><Icon name="copy" className="i-sm" />{t.codeMock.copy}</span></div>
              <div className={s.cmFoot}><Icon name="check" className="i-xs" />{t.codeMock.foot}</div>
            </div>
          ) : null}
        </div>
      </div>
      <div className={s.thumbs} role="tablist" aria-label={p.name}>
        {views.map((v) => (
          <button key={v} type="button" role="tab" aria-selected={view === v} className={`${s.thumb} ${view === v ? s.thumbOn : ""}`} onClick={() => setView(v)}>
            <span className={s.thumbVis}>
              {v === "card" ? art() : <Icon name="mail" />}
            </span>
            <span><b>{t.views[v][0]}</b><small>{t.views[v][1]}</small></span>
          </button>
        ))}
      </div>
    </div>
  );
}
