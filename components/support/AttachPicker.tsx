"use client";

import { useEffect, useId, useMemo, useRef } from "react";
import Icon from "@/components/ui/Icon";
import { fmt } from "@/i18n/fmt";
import { FILE_TYPES, MAX_FILES } from "@/lib/support/schemas";
import { checkFiles } from "@/lib/support/client";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Support.module.css";

type T = Dictionary["support"]["form"];

/** Picture picker with previews. Type (by the file's first bytes), size and count are checked here too; the server checks again. */
export default function AttachPicker({ files, onChange, onProblem, t, label, compact }: {compact?: boolean;  files: File[]; onChange: (f: File[]) => void; onProblem: (p: "count" | "size" | "type" | null) => void; t: T; label?: string }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);

  async function pick(list: FileList | null) {
    if (!list) return;
    const res = await checkFiles(files, Array.from(list));
    onProblem(res.problem);
    onChange(res.files);
    if (input.current) input.current.value = "";
  }

  if (compact) {
    return (
      <>
        <input ref={input} id={id} className={s.fileInput} type="file" accept={FILE_TYPES.join(",")} multiple aria-label={`${t.attach}. ${t.attachHint}`} onChange={(e) => void pick(e.target.files)} />
        {files.length ? (
          <div className={s.attachBar}>
            {files.map((f, i) => (
              <span key={`${f.name}-${f.size}-${i}`} className={s.thumbSm}>
                {/* local preview of the customer's own file (blob URL) */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={urls[i]} alt="" />
                <button type="button" aria-label={fmt(t.remove, { name: f.name })} onClick={() => onChange(files.filter((_, j) => j !== i))}><Icon name="x" className="i-xs" /></button>
              </span>
            ))}
          </div>
        ) : null}
        <button type="button" className={s.clip} disabled={files.length >= MAX_FILES} onClick={() => input.current?.click()} title={t.attachHint} aria-label={t.attach}>
          <Icon name="plus" className="i-sm" />
        </button>
      </>
    );
  }
  return (
    <div className={s.attach}>
      <div className={s.field}>
        <span className={s.legend} id={`${id}-l`}>{label ?? t.attachments}</span>
        <span className={s.hint} id={`${id}-h`}>{t.attachHint}</span>
      </div>
      <input ref={input} id={id} className={s.fileInput} type="file" accept={FILE_TYPES.join(",")} multiple aria-labelledby={`${id}-l`} aria-describedby={`${id}-h`} onChange={(e) => void pick(e.target.files)} />
      <div className={s.actions}>
        <button type="button" className="btn btn-ghost btn-sm" disabled={files.length >= MAX_FILES} onClick={() => input.current?.click()}>
          <Icon name="plus" className="i-sm" />
          {t.attach}
        </button>
      </div>
      {files.length ? (
        <ul className={s.thumbs}>
          {files.map((f, i) => (
            <li key={`${f.name}-${f.size}-${i}`} className={s.thumb}>
              {/* a local preview of the customer's own file (blob URL): next/image does not apply */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={urls[i]} alt="" />
              <small>{f.name}</small>
              <button type="button" aria-label={fmt(t.remove, { name: f.name })} onClick={() => onChange(files.filter((_, j) => j !== i))}>
                <Icon name="x" className="i-xs" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
