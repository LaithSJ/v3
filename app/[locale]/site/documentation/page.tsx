import type { Metadata } from "next";
import CodeSample from "@/components/forms/CodeSample";
import Icon from "@/components/ui/Icon";
import { FormCard, FormPageFrame, Hero, IconCard, SectionHead, Steps } from "@/components/forms/FormPage";
import f from "@/components/forms/Forms.module.css";
import type { IconName } from "@/components/ui/Icon";
import { getDictionary } from "@/i18n/dictionaries";
import { formPageMetadata } from "@/lib/forms/metadata";

const PATH = "/site/documentation";
const FEATURES: IconName[] = ["bag", "gift", "receipt", "user", "trending", "shield"];
const STEPS: IconName[] = ["key", "lock", "list", "zap"];

/*
 * Illustration only. The host is the reserved example domain, the key, SKU, reference and codes are placeholders marked
 * DEMO. Nothing here is a real endpoint, credential or product, and nothing is read from production.
 */
const SAMPLES = [
  {
    id: "curl",
    label: "cURL",
    code: `curl -X POST "https://api.example.com/v1/orders" \\
  -H "Authorization: Bearer DEMO_API_KEY_000000" \\
  -H "Content-Type: application/json" \\
  -d '{
    "sku": "DEMO-GIFTCARD-10",
    "quantity": 2,
    "reference": "demo-order-0001"
  }'`,
  },
  {
    id: "js",
    label: "JavaScript",
    code: `const res = await fetch("https://api.example.com/v1/orders", {
  method: "POST",
  headers: {
    Authorization: "Bearer DEMO_API_KEY_000000",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    sku: "DEMO-GIFTCARD-10",
    quantity: 2,
    reference: "demo-order-0001",
  }),
});

const order = await res.json();
console.log(order.status); // "completed"`,
  },
  {
    id: "php",
    label: "PHP",
    code: `<?php
$ch = curl_init("https://api.example.com/v1/orders");
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => [
        "Authorization: Bearer DEMO_API_KEY_000000",
        "Content-Type: application/json",
    ],
    CURLOPT_POSTFIELDS => json_encode([
        "sku" => "DEMO-GIFTCARD-10",
        "quantity" => 2,
        "reference" => "demo-order-0001",
    ]),
]);

$order = json_decode(curl_exec($ch), true);
echo $order["status"]; // "completed"`,
  },
];
const RESPONSE = `{
  "id": "ord_demo_0001",
  "reference": "demo-order-0001",
  "status": "completed",
  "currency": "USD",
  "total": "19.80",
  "items": [
    {
      "sku": "DEMO-GIFTCARD-10",
      "quantity": 2,
      "codes": [
        "DEMO-AAAA-BBBB-0001",
        "DEMO-AAAA-BBBB-0002"
      ]
    }
  ]
}`;

export const generateMetadata = (): Promise<Metadata> => formPageMetadata("documentation", PATH);

/** API information page and access-request form (served at /site/documentation; /documentation redirects here). */
export default async function DocumentationPage() {
  const dict = await getDictionary();
  const t = dict.forms.documentation;
  return (
    <FormPageFrame path={PATH} name={dict.footer.docs} extraLd={{ "@type": "TechArticle", headline: dict.footer.docs, description: t.sub }}>
      <Hero kicker={t.kicker} title={t.title} sub={t.sub} actions={[{ href: "#features", label: t.cta }, { href: "#get-started", label: t.start, ghost: true }]} />
      <section className={`${f.block} ${f.band}`} id="features" aria-labelledby="doc-features">
        <SectionHead id="doc-features" title={t.featuresTitle} sub={t.featuresSub} />
        <ul className={f.grid}>
          {t.features.map((x, i) => (
            <IconCard key={x.title} icon={FEATURES[i]} title={x.title}><p>{x.text}</p></IconCard>
          ))}
        </ul>
      </section>
      <section className={f.block} id="get-started" aria-labelledby="doc-steps">
        <SectionHead id="doc-steps" title={t.stepsTitle} sub={t.stepsSub} />
        <Steps items={t.steps} icons={STEPS} />
      </section>
      <section className={f.block} id="sample" aria-labelledby="doc-sample">
        <SectionHead id="doc-sample" title={t.sample.title} sub={t.sample.sub} />
        <p className={f.disclaimer}><Icon name="info" className="i-sm" /><span>{t.sample.disclaimer} {t.sample.note}</span></p>
        <CodeSample samples={SAMPLES} response={RESPONSE} labels={t.sample} />
      </section>
      <FormCard kind="documentation" title={t.formTitle} sub={t.formSub} labels={t} />
    </FormPageFrame>
  );
}
