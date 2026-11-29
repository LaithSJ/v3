/**
 * Public contact channels, as on the current site's contact page and footer (the footer keeps its own copy of the
 * WhatsApp and UAE numbers; change them in both places).
 */
export const CHANNELS = {
  whatsapp: { href: "https://wa.me/201040138262", label: "+20 104 013 8262" },
  phones: [
    { href: "tel:+971586648108", label: "+971 58 664 8108" },
    { href: "tel:+201040138262", label: "+20 104 013 8262" },
  ],
} as const;
