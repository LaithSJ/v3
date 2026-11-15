/**
 * Allowlist HTML for admin-entered brand texts (about / how to redeem). Keeps a few formatting
 * tags without attributes, keeps http(s) links (opened in a new tab, nofollow), drops everything
 * else including script/style contents and event handlers. Plain URLs become links and line
 * breaks become <br>. Runs on the server; the output is rendered with dangerouslySetInnerHTML.
 */
const ALLOWED = new Set(["p", "br", "strong", "b", "em", "i", "u", "ul", "ol", "li", "h2", "h3", "h4", "a"]);
const RENAME: Record<string, string> = { h2: "h3", b: "strong", i: "em" };

const escapeAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function sanitizeHtml(input: string | null | undefined): string {
  if (!input) return "";
  let html = input
    .replace(/<(script|style|iframe|object|embed|template|noscript)[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/&nbsp;|\u00a0/g, " ");

  html = html.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s[^<>]*)?)\/?>/g, (_, close: string, rawTag: string, attrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED.has(tag)) return tag === "div" || tag === "span" ? "" : " ";
    const out = RENAME[tag] ?? tag;
    if (close) return `</${out}>`;
    if (tag === "a") {
      const href = /href\s*=\s*["']?([^"'\s>]+)/i.exec(attrs)?.[1] ?? "";
      return /^https?:\/\//i.test(href) ? `<a href="${escapeAttr(href)}" target="_blank" rel="nofollow noopener noreferrer">` : "<a>";
    }
    return tag === "br" ? "<br>" : `<${out}>`;
  });

  // stray angle brackets that were not tags
  html = html.replace(/<(?!\/?(?:p|br|strong|em|u|ul|ol|li|h3|h4|a)[\s>])/g, "&lt;");

  // plain URLs → links (only when the text has no links of its own, to avoid nesting)
  if (!/<a[\s>]/.test(html)) html = html.replace(/(^|[\s>(])(https?:\/\/[^\s<>"')]+)/g, (_, pre: string, url: string) =>
    `${pre}<a href="${escapeAttr(url)}" target="_blank" rel="nofollow noopener noreferrer">${url}</a>`,
  );

  return html.replace(/\r?\n/g, "<br>").replace(/(<br>\s*){3,}/g, "<br><br>").trim();
}
