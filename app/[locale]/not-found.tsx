import Link from "next/link";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { routes } from "@/lib/routes";

export default async function NotFound() {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  return (
    <section className="section container" style={{ textAlign: "center", paddingBottom: 40 }}>
      <div className="eyebrow">404</div>
      <h1 className="sec-title">{dict.errors.notFoundTitle}</h1>
      <p className="sec-sub" style={{ marginInline: "auto" }}>{dict.errors.notFoundBody}</p>
      <Link href={routes.home(locale)} className="btn btn-dark" style={{ marginTop: 24 }}>{dict.errors.backHome}</Link>
    </section>
  );
}
