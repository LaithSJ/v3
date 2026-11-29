import Link from "next/link";
import Icon from "@/components/ui/Icon";

export default function SectionHead({ id, eyebrow, title, sub, link }: { id: string; eyebrow: string; title: string; sub?: string; link?: { href: string; label: string } }) {
  return (
    <div className="sec-head">
      <div>
        {eyebrow ? <div className="eyebrow">{eyebrow}</div> : null}
        <h2 className="sec-title" id={id}>{title}</h2>
        {sub ? <p className="sec-sub">{sub}</p> : null}
      </div>
      {link ? <Link href={link.href} className="link-arrow"><span>{link.label}</span><Icon name="arrow-right" className="i-sm flip" /></Link> : null}
    </div>
  );
}
