"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import Icon from "@/components/ui/Icon";
import f from "./Forms.module.css";

type Sample = { id: string; label: string; code: string };
type Labels = { request: string; response: string; copy: string; copied: string; tabsLabel: string };

/** A copy button for one code block. Clipboard access can be refused (insecure page, permissions): then nothing happens. */
function Copy({ text, labels }: { text: string; labels: Pick<Labels, "copy" | "copied"> }) {
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  return (
    <button
      type="button"
      className={f.copy}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setDone(false), 1800);
        } catch {
          /* clipboard unavailable */
        }
      }}
    >
      <Icon name={done ? "check" : "copy"} className="i-sm" />
      <span aria-live="polite">{done ? labels.copied : labels.copy}</span>
    </button>
  );
}

/**
 * Request in several languages (tabs) and the answer, side by side. Pure illustration: the code is passed in by the
 * page and uses placeholder values only. Code is always left-to-right, also on the Arabic page.
 */
export default function CodeSample({ samples, response, labels }: { samples: Sample[]; response: string; labels: Labels }) {
  const [active, setActive] = useState(samples[0].id);
  const current = samples.find((s) => s.id === active) ?? samples[0];
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + samples.length) % samples.length;
    setActive(samples[next].id);
    tabs.current[next]?.focus();
  };

  return (
    <div className={f.codeGrid}>
      <figure className={f.codeBox}>
        <div className={f.codeBar}>
          <span className={f.codeTitle}>{labels.request}</span>
          <div role="tablist" aria-label={labels.tabsLabel} className={f.tabs}>
            {samples.map((s, i) => (
              <button
                key={s.id}
                ref={(el) => { tabs.current[i] = el; }}
                role="tab"
                id={`tab-${s.id}`}
                type="button"
                aria-selected={s.id === active}
                aria-controls="code-request"
                tabIndex={s.id === active ? 0 : -1}
                className={s.id === active ? f.tabOn : f.tab}
                onClick={() => setActive(s.id)}
                onKeyDown={(e) => onKey(e, i)}
              >
                {s.label}
              </button>
            ))}
          </div>
          <Copy text={current.code} labels={labels} />
        </div>
        <pre className={f.pre} id="code-request" role="tabpanel" aria-labelledby={`tab-${current.id}`} dir="ltr" tabIndex={0}><code>{current.code}</code></pre>
      </figure>
      <figure className={f.codeBox}>
        <div className={f.codeBar}>
          <span className={f.codeTitle}>{labels.response}</span>
          <span className={f.status} dir="ltr">200 OK</span>
          <Copy text={response} labels={labels} />
        </div>
        <pre className={f.pre} dir="ltr" tabIndex={0}><code>{response}</code></pre>
      </figure>
    </div>
  );
}
