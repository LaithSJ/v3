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


/**
 * Cleans the CMS text of the public pages (about, FAQ, privacy, refund, terms), which is admin-entered HTML with real structure:
 * headings, lists, quotes. Unlike sanitizeHtml (short brand texts) it keeps h2-h4 and blockquote as they are and leaves newlines
 * alone. Only these tags survive, with no attributes except an <a href> to http(s) or mailto; every other tag is dropped but its text
 * stays; script/style/iframe and their contents, comments and event handlers are removed. Links to other sites open in a new tab.
 * Server-side only; the result is rendered with dangerouslySetInnerHTML.
 */
const RICH_TAGS = new Set(["p", "br", "strong", "em", "u", "ul", "ol", "li", "h2", "h3", "h4", "blockquote", "a"]);
const RICH_RENAME: Record<string, string> = { b: "strong", i: "em" };

export function sanitizeRichHtml(input: string | null | undefined, ownHost?: string): string {
  if (!input) return "";
  let html = input
    .replace(/<(script|style|iframe|object|embed|template|noscript|svg|form)[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/&nbsp;|\u00a0/g, " ");

  html = html.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s[^<>]*)?)\/?>/g, (_, close: string, rawTag: string, attrs: string) => {
    const lower = rawTag.toLowerCase();
    const tag = RICH_RENAME[lower] ?? lower;
    if (!RICH_TAGS.has(tag)) return "";
    if (close) return `</${tag}>`;
    if (tag === "br") return "<br>";
    if (tag === "a") {
      const href = (/href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs) ?? []).slice(1).find((v) => v !== undefined)?.trim() ?? "";
      if (/^mailto:[^\s"'<>]+$/i.test(href)) return `<a href="${escapeAttr(href)}">`;
      if (/^https?:\/\/[^\s"'<>]+$/i.test(href)) {
        let own = false;
        try {
          own = !!ownHost && new URL(href).host.replace(/^www\./, "") === ownHost.replace(/^www\./, "");
        } catch {
          /* not a URL: treated as foreign */
        }
        return own ? `<a href="${escapeAttr(href)}">` : `<a href="${escapeAttr(href)}" target="_blank" rel="nofollow noopener noreferrer">`;
      }
      return "<a>"; // a link we do not trust becomes plain text styling only
    }
    return `<${tag}>`;
  });

  // angle brackets that were not tags
  return html.replace(/<(?!\/?(?:p|br|strong|em|u|ul|ol|li|h2|h3|h4|blockquote|a)[\s>])/g, "&lt;").trim();
}
