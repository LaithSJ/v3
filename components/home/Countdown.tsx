"use client";

import { useEffect, useState } from "react";
import s from "./Home.module.css";

/** Time left until the soonest running discount ends (from the API). Renders nothing until hydrated. */
export default function Countdown({ endsAt, labels }: { endsAt: string; labels: { label: string; days: string; hrs: string; min: string; sec: string } }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- start the clock after hydration
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (now === null) return <div className={s.countdown} />;
  let left = Math.max(0, Math.floor((new Date(endsAt).getTime() - now) / 1000));
  const parts: [string, number][] = [[labels.days, Math.floor(left / 86400)], [labels.hrs, Math.floor((left %= 86400) / 3600)], [labels.min, Math.floor((left % 3600) / 60)], [labels.sec, left % 60]];
  return (
    <div className={s.countdown} role="timer" aria-label={labels.label}>
      {parts.map(([l, v]) => (
        <div key={l} className={s.cd}><b>{String(v).padStart(2, "0")}</b><span>{l}</span></div>
      ))}
    </div>
  );
}
