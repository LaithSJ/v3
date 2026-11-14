import Link from "next/link";
import Icon from "@/components/ui/Icon";
import { routes } from "@/lib/routes";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Chrome.module.css";

export default function Announcement({ locale, t }: { locale: Locale; t: Dictionary["announce"] }) {
  return (
    <div className={s.announce}>
      <div className="container">
        <div className={s.annItems}>
          <span><Icon name="zap" />{t.instant}</span>
          <i className={s.sep} />
          <span><Icon name="lock" />{t.secure}</span>
          <i className={s.sep} />
          <span><Icon name="globe" />{t.regions}</span>
        </div>
        <div className={s.annLinks}>
          <Link href={routes.orders(locale)}>{t.track}</Link>
          <Link href={routes.site(locale, "faq")}>{t.help}</Link>
          <Link href={routes.site(locale, "documentation")}>{t.business}</Link>
        </div>
      </div>
    </div>
  );
}
