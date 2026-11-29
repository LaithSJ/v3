import AccountNav from "@/components/account/AccountNav";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import s from "@/components/account/Account.module.css";

/**
 * The account area's frame (orders, wallet, top-ups, later security and profile): a side menu on desktop, a strip on phones.
 * The site chrome already provides the page's <main>, so this renders plain blocks. Every page inside is personal and noindex.
 */
export default async function AccountLayout({ children }: LayoutProps<"/[locale]/account">) {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  return (
    <div className={s.shell} data-clarity-mask="True">
      <div className="container">
        <div className={s.grid}>
          <AccountNav locale={locale} t={dict.account.nav} />
          <div className={s.content}>{children}</div>
        </div>
      </div>
    </div>
  );
}
