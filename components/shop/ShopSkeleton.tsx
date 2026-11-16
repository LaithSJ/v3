import s from "./Shop.module.css";

/**
 * The shop page while its results load: the same blocks in the same places as the loaded page
 * (breadcrumb, title and count, the "browse" chips on catalogue pages, filter column, toolbar,
 * card grid), so nothing jumps when the real content arrives.
 */
export default function ShopSkeleton({ browse = false }: { browse?: boolean }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading">
      <div className={`${s.sk} ${s.skCrumbs}`} aria-hidden="true" />
      <div className={s.results} aria-hidden="true">
        <header className={s.head}>
          <div className={`${s.sk} ${s.skTitle}`} />
          <div className={`${s.sk} ${s.skMeta}`} />
        </header>
        {browse ? (
          <div className={s.skBrowse}>
            <div className={`${s.sk} ${s.skLabel}`} />
            {[172, 136, 154, 124, 127, 125, 147, 142, 92].map((w, i) => <div key={i} className={`${s.sk} ${s.skChip}`} style={{ width: w }} />)}
          </div>
        ) : null}
        <div className={s.body}>
          <aside className={`${s.aside} ${s.skAside}`}>
            {[5, 4, 6, 3].map((rows, g) => (
              <div key={g} className={s.skGroup}>
                <div className={`${s.sk} ${s.skGroupHead}`} />
                {Array.from({ length: rows }, (_, i) => <div key={i} className={`${s.sk} ${s.skRow}`} style={{ width: `${62 + ((i * 17 + g * 11) % 30)}%` }} />)}
              </div>
            ))}
          </aside>
          <div className={s.main}>
            <div className={s.toolbar}>
              <div className={`${s.sk} ${s.skFilters}`} />
              <div className={`${s.sk} ${s.skSort}`} />
            </div>
            <div className={s.grid}>
              {Array.from({ length: 9 }, (_, i) => <div key={i} className={`${s.sk} ${s.skCard}`} />)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
