import type { Metadata } from "next";
import { Suspense } from "react";
import WalletFund from "@/components/wallet/WalletFund";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { loadFundData } from "@/lib/wallet/server";
import { SITE_NAME } from "@/lib/seo";
import s from "@/components/wallet/Fund.module.css";

/** A wallet belongs to an account: not for search engines. */
export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: { absolute: `${dict.wallet.fund.metaTitle} | ${SITE_NAME}` }, robots: { index: false, follow: false } };
}

/**
 * /[locale]/account/wallet/fund. The static shell is the same for everyone; the balance, the methods this visitor may use and the
 * history are read per request for the signed-in customer inside <Suspense>, never cached across users.
 */
export default async function WalletFundPage() {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  return (
    <Suspense fallback={<Skeleton label={dict.wallet.fund.title} />}>
      <Loaded locale={locale} dict={dict} />
    </Suspense>
  );
}

async function Loaded({ locale, dict }: { locale: Awaited<ReturnType<typeof getLocale>>; dict: Awaited<ReturnType<typeof getDictionary>> }) {
  const data = await loadFundData(locale);
  return <WalletFund locale={locale} t={dict.wallet.fund} homeLabel={dict.meta.homeCrumb} data={data} />;
}

function Skeleton({ label }: { label: string }) {
  return (
    <div className={s.page} aria-busy="true">
      <div>
        <h1 className="sr-only">{label}</h1>
        <div className={s.skel} aria-hidden="true">
          <span style={{ height: 120 }} />
          <span style={{ height: 220 }} />
          <span style={{ height: 260 }} />
        </div>
      </div>
    </div>
  );
}
