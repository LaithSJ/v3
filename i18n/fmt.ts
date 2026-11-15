/** Fill {placeholders} in a message. Safe in server and client components. */
export function fmt(message: string, values: Record<string, string | number>): string {
  return message.replace(/\{(\w+)\}/g, (_, key: string) => (key in values ? String(values[key]) : `{${key}}`));
}

/**
 * A count message with plural forms, written as "one={n} product|other={n} products". Picks the
 * form for `n` with the locale's CLDR rules (Arabic uses zero/one/two/few/many/other) and falls
 * back to `other`. A message without "=" forms is used as is. `display` replaces {n} (e.g. "1,300").
 */
export function fmtCount(message: string, n: number, locale: string, display: string = String(n)): string {
  const forms = Object.fromEntries(
    message.split("|").map((part) => {
      const i = part.indexOf("=");
      return i > 0 && /^(zero|one|two|few|many|other)$/.test(part.slice(0, i)) ? [part.slice(0, i), part.slice(i + 1)] : ["other", part];
    }),
  );
  const chosen = forms[new Intl.PluralRules(locale).select(n)] ?? forms.other ?? message;
  return fmt(chosen, { n: display });
}
