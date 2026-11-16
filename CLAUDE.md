# eGiftly website rebuild — handover for Claude Code sessions

This file is the single source of truth for the rebuild. **Read it fully before starting a task. When
you finish a task, update "Status" and "Task list" below (and the API repo's `CLAUDE.md` if the API
side changed) in the same commit.** Keep entries short and factual; put dates in `YYYY-MM-DD` form.

Last updated: 2026-11-16 (checkout and order pages now sit inside the normal store layout (no focused-header mode); order page `/order/pending` built; work now goes straight to website `main` and api `feature/v3-auth`, no new feature branches: Laith's decision).

---

## 1. What this is

A new eGiftly storefront (digital gift cards, game credit, subscriptions) replacing the current
site. Two repos, both local only (nothing is pushed or merged to master):

| | Path | Stack | Current branch |
|---|---|---|---|
| **Website** (this repo) | `/Users/laithelhaj/Sites/laith/EGIFTLY_PROJECT/website` | Next.js 16.4.6, React 19, TypeScript, CSS Modules (no Tailwind), zod 4 | `feature/auth` (revamp branch: `feature/checkout` and `feature/auth-modal` merged in, 2026-11-16; both source branches kept) |
| **API** | `/Users/laithelhaj/Sites/laith/egiftly/api` | Laravel (PHP 8.3) | `feature/v3-auth` (`feature/checkout` merged in, 2026-11-16) |

Reference only — **never modify**:
- Old/live website: `/Users/laithelhaj/Sites/laith/egiftly/claude_projects/website` (source of truth for URLs, SEO, behaviour).
- Design prototype ("Ledger" design): `/Users/laithelhaj/nuqta-prototype` (use `*.html/css/js`; **ignore** `index-real.html` and `styles-real.css`). Prototype data and claims are illustrative; do not copy invented numbers.

The owner is Laith (laith.elhaj@e-giftly.com). Work in small commits on feature branches; never commit
to `master`; never push without being asked. Commit messages end with the co-author line the harness gives you.

## 2. Hard rules (from the owner — do not break)

1. **Real data only.** No invented ratings, reviews, "sold" counts, welcome points, cashback, referral codes or fake testimonials. If the design needs data the database lacks, list it for Laith instead of inventing it. Known gaps are in section 9.
2. **No secrets in the browser.** Tokens and keys live in server env and server-only modules. Never prefix a secret with `NEXT_PUBLIC_`. After any change, confirm nothing secret appears in `.next/static` or prerendered HTML.
3. **Brand names are plain text.** No official brand logos, no official game artwork (e.g. no GTA/Rockstar imagery). Card art is drawn in code (`lib/card-art`, `npm run card`), never by an AI image model.
4. **Do not change existing data or run destructive migrations without asking.** Never use `RefreshDatabase`, `migrate:fresh`, or run the full `php artisan test` suite: it wipes the local MySQL database. Run single test files only; the V3 tests use `DatabaseTransactions` and the array cache.
5. **The production server is shared by ~8 apps.** Never flush Redis, never wildcard-stop workers, never add `config:cache` to a deploy. Local `.env` points at local MySQL (`egiftly`, a masked prod copy) and local Redis.
6. **Old website is reference only.** Reuse only its SEO structure (URLs with `/en` `/ar`, titles, meta, canonical, hreflang, sitemap, robots, structured data) and its API access scheme.
7. **Next.js 16 is not the Next you know.** Before writing Next code, read the matching guide in `node_modules/next/dist/docs/` (route handlers, caching, metadata, etc.) and heed deprecations.
8. Checkout decision (2026-11-15): show **all** payment methods; active ones selectable, inactive ones greyed out **with the reason** (the API already returns `disabled` + `msg`, KYC state, etc.). Before building the checkout layout, read the prototype's `checkout.html/css/js`, build it, and show Laith.
9. Laith rejected the homepage FAQ section: do not re-add it without asking.

## 3. Run, verify, test

```bash
# website (this repo)
npm install
npx tsc --noEmit                       # must be clean (card CLI has a local .d.ts for opentype.js)
npx eslint components app lib          # 2 known warnings in SiteProvider.tsx (pre-existing)
npx next build                         # production build; must pass
npx next start -p 3418                 # verify against the PRODUCTION build here
# Laith runs `npm run dev` on port 3000. Port 3100 belongs to another project.
node tests/visual/shoot.mjs <url> <outPrefix> [widths] [--full] [--mega]   # Playwright screenshots

# API
cd /Users/laithelhaj/Sites/laith/egiftly/api
vendor/bin/phpunit tests/Feature/V3/WebsiteApiTest.php tests/Feature/V3/AuthApiTest.php tests/Feature/V3/CartApiTest.php tests/Feature/V3/PayApiTest.php   # 17 + 19 + 11 + 11 tests, all pass
```

Gotchas:
- **Turbopack dev goes stale** after new exports/modules ("X is not a function", old components). `touch` does not help. Verify with `next build` + `next start -p 3418`, and tell Laith to restart `npm run dev`.
- `next build` also type-checks `scripts/`; do not delete `scripts/card/opentype.d.ts`.
- Playwright scripts: put throwaway ones in `tests/visual/_probe.mjs` and delete them after. Save screenshots under the session scratchpad, not in the repo.
- Local API: `http://api.loc.e-giftly.com` (Apache vhost). The website calls `API_BASE_URL=http://api.loc.e-giftly.com/v3`.
- **Local login needs Turnstile** because the local `.env` is a prod copy with `LOGIN_REQUIRE_TURNSTILE=true` and `OTP_RESEND_REQUIRE_TURNSTILE=true`. Turnstile only passes in a real browser on an allowed hostname. For manual testing log in with an account verified within the last 10 minutes (the API skips Turnstile then), or flip those flags locally and restore them. Real registration needs a valid reCAPTCHA token and sends email: do not run it against made-up addresses.
- 35 older tests in `tests/Feature/Auth`, `Fraud`, `Dashboard/AdminGateTest` failed in this environment **before and after** this work (they expect Turnstile flags off). Laith set `LOGIN_REQUIRE_TURNSTILE=false` in the local `.env` on 2026-11-16, so some may pass now: re-run single files to get a fresh baseline. Not caused by the rebuild; do not "fix" them as part of unrelated tasks.
- Test fixtures use the `zz-` prefix and run inside rolled-back transactions. If you create temporary rows in the local DB by hand, delete them afterwards.
- `.env.local` (gitignored) holds `API_BASE_URL`, `WEBSITE_SERVICE_SECRET`, `SITE_URL`, `NEXT_PUBLIC_RECAPTCHA_SITE_KEY`. `.env.example` lists every variable with comments; keep it current.

## 4. Architecture (website)

- **Next 16** with `cacheComponents: true` and `partialPrefetching: true`. Data fetches use `"use cache"` + `cacheLife`/`cacheTag` (the ISR equivalent). Locale comes from `next/root-params`; `proxy.ts` (replaces middleware) redirects to `/en` or `/ar`. Pages that must render everything up front set `export const instant = false`. Anything reading `searchParams`/cookies sits inside `<Suspense>`.
- **i18n**: server-only dictionaries `messages/en.json` and `messages/ar.json` (`getDictionary()` in `i18n/dictionaries.ts`), full RTL. Every user-facing string needs both languages. Plural strings use `fmtCount` (`"one=… | other=…"`, Arabic uses zero/one/two/few/many/other). Prices always use English digits (`formatPrice`, always 2 decimals, any currency).
- **Design**: tokens and shared atoms in `app/globals.css`; components use CSS Modules. Contrast-safe accent colours `--accent-strong` (white text on accent) and `--accent-ink` (accent text on white). Use `--muted`, not `--muted-2`, for small text.
- **Card art**: `lib/card-art/style.ts` + `svg.ts` build deterministic SVG from `config/brands.json`; `components/ui/GiftCard.tsx` renders it; `npm run card -- --brand playstation --value "$50"` writes WebP files (rendered with code, text converted to outlines).
- **API access**: `lib/api/client.ts` (`apiFetch`, server-only, sends `X-Website-Service-Key` + `Accept-Language`), `lib/api/catalog.ts` (cached readers), `lib/api/tree.ts` (shop tree node), `lib/api/schemas.ts` (zod schemas for every response). Responses are validated; a shape change fails loudly.
- **Cart**: browser-only guest cart in `components/providers/SiteProvider.tsx` (localStorage `egiftly_cart_v3`); prices shown are public prices; `addToCart(product, qty, max)`.
- **Search**: header dropdown `components/layout/Search.tsx` → `/api/search` → `/v3/search/suggest`. Results page `/shop` (`components/shop/ShopResults.tsx`): filters are URL params (`lib/shop.ts` builds links), results come from `/v3/search`.
- **Catalogue URLs** (same as the live site): `/shop/{category}/{brand}/{brand-country}/{sub-brand}` (`app/[locale]/shop/[category]/[[...path]]`), `/card/{slug}` (product), `/shop?q=` (noindex search).
- **Auth (BFF pattern)** — see section 6.

Key folders: `app/[locale]/…` pages · `app/api/{search,stock,auth}` route handlers · `components/{home,shop,pdp,auth,layout,ui,providers}` · `lib/{api,auth,card-art}` · `config/brands.json` · `scripts/card` · `tests/visual`.

## 5. API surface the website uses (`/v3`, repo `egiftly/api`, file `routes/api_v3.php`)

All routes need header `X-Website-Service-Key` (middleware `website-service-key`; secret `WEBSITE_SERVICE_SECRET` in both repos' env). Optional `Authorization: Bearer` gives user prices on catalogue routes. Responses for anonymous visitors are cached per locale in Redis.

| Route | Purpose |
|---|---|
| `GET /home` | homepage blocks (hero, categories, brands, best sellers, promo, platforms, offers, new arrivals, regions, budgets, brand values, global cards, category brand rows, campaign) |
| `GET /navigation` | categories + brands for menus, regions, currencies (USD/EGP/JOD/EUR from `currencies` table), payment methods |
| `GET /search/suggest?q=` · `GET /search?q=&category=&brand=&brand_country=&sub_brand=&region=&type=&price=&sale=&sort=&page=` | header suggestions · results with facets, spotlight, related, spelling correction |
| `GET /shop/{category}[/{brand}[/{brand-country}[/{sub-brand}]]]` | tree node: levels, SEO (from `reporting_names`), children with counts; 404 for unreal chains |
| `GET /product/{slug}` · `GET /product/{slug}/stock` | product page data · live supplier stock + price (v2 `checkStock`, uncached) |
| `GET /sitemap` · `POST /newsletter` | sitemap data · newsletter signup |
| `GET /cart`, `POST /cart/merge` (`replace:true` mirrors), `PUT/DELETE /cart/items/{denominationId}` | signed-in cart: priced server-side, no supplier calls (section 6b) |
| `POST /pay/methods`, `POST /pay/methods/{id}/settings`, `POST /pay` | checkout: all methods with reasons, a method's widgets + fee-inclusive totals, pay (wraps v2 `PayController`) |
| `GET /order/info`, `GET /order/codes/info`, `POST /order/codes/reveal` | order page: status (by `id`, or by a gateway's `transactionId` + `paymentMethodId`/`resourcePath`), code counts + one-time reveal token, the code values (wraps the legacy `OrderController`; own orders only) |
| `GET /auth/config`, `POST /auth/{login,register,otp/verify,otp/resend,password/forgot,password/verify,password/reset,logout}`, `GET /auth/me` | accounts (section 6) |

Rules: prices only via `Denomination::getDenominationsByIds` + `Controller::getDenominationDiscount`; "sellable" = active, fixed price, not direct top-up, not in the hidden `payment-cards` category. Curation lives in `config/website.php` (platforms, promo category, GTA campaign banner, budget bands, search synonyms, cache TTLs). Denominations have new columns `face_value`, `face_unit`, `region_code` (backfill: `php artisan denominations:backfill-face-values`).

## 6. Auth design (done 2026-11-16) — read before touching accounts or checkout

- **The browser never holds the API token.** `app/api/auth/*` route handlers call `/v3/auth/*` server-side. The JWT is stored in an httpOnly, Secure, SameSite=Lax cookie (`__Host-egiftly_session` in production, `egiftly_session` in dev; `lib/auth/session.ts`, 14-day browser cap). Login returns only `{id,name,email,balance}`.
- **Every POST** goes through `lib/auth/guard.ts`: Origin/Sec-Fetch-Site same-origin check, JSON only, 8 KB cap; then a strict zod schema (`lib/auth/schemas.ts`); then `lib/auth/route.ts` forwards and filters the answer (only whitelisted `data` keys reach the browser).
- **Real visitor IP**: the API's rate limits and fraud engine key on IP. This server forwards `X-Website-Client-Ip` (from `CLIENT_IP_HEADER`, default `cf-connecting-ip`) and `X-Website-Client-Ua`. The API honours them only on a request that passed the service-key check (`ApplyWebsiteClientContext`, `ClientIpResolver`). Both middlewares were put first in `Kernel::$middlewarePriority`; without that the throttles ran earlier and every visitor shared one bucket. **Production requirement**: the origin must only be reachable through the edge that sets that header (firewall to Cloudflare, or nginx overwrites it), otherwise visitors can spoof their IP.
- **Post-login redirect** `?next=` goes through `lib/auth/next.ts#safeNext` (own-site `/en|/ar` paths only; tested with 30 hostile inputs).
- **Turnstile** is shown only when the API answers 428 (it supplies the site key); the refused attempt repeats automatically (`components/auth/gate.ts`). **reCAPTCHA v3** token + device signals (random id, timezone, FingerprintJS 5.2.0 pinned) go with registration only. Registration then needs the emailed 6-digit code; verification does not start a session, so the form signs in with the password it still holds in memory.
- **Password policy** (API `app/Services/Auth/PasswordPolicy.php`, applied to the v3 register/reset only): ≥8 chars, ≤72 bytes, two of {upper+lower, digit, symbol} unless ≥16 chars, not a common password, no email in it. The v2 endpoints (old site) still accept anything.
- **Password reset** = emailed PIN + (when the API's `PASSWORD_RESET_EXTRA_SECRET` is on, which `GET /auth/config` reports) a second emailed code.
- **Auth modal (2026-11-16) is the main flow.** One native `<dialog>` (`components/auth/AuthModal.tsx`, opened with `showModal()`) holds sign in, create account (details → code → done) and forgot password; switching view keeps the typed email (`AuthFlow.tsx` owns it). `AuthModalProvider` (in `app/[locale]/layout.tsx`, inside `AuthProvider`) exposes **`useAuthModal()`** → `{ open(view?: "login"|"register"|"forgot", { next?, onSuccess?, returnTo? }), close(), preload(), isOpen }`. After success it closes, calls `AuthProvider.refresh()`, runs `onSuccess`, and pushes `safeNext(next)` if given; otherwise the visitor stays on the page. Also: `useAuthLink(view, { next?, before? })` (props for a sign-in/register `<Link>`: real href, plain click opens the dialog, prefetch off, preload on hover/focus; does nothing on the auth pages) and `useSignInPrompt()` (wishlist buttons: toast with a "Sign in" action when signed out). Entry points: header `AccountButton`, mobile drawer, cart drawer checkout button when signed out (`next=/checkout`), wishlist buttons (header, tab bar, product card, PDP).
  - The dialog is lazy (`next/dynamic`, `ssr:false`), loaded on first open or hover/focus of a trigger; FingerprintJS stays a dynamic import inside `deviceSignals`. Gotcha: Turbopack still puts `Auth.module.css` (~3.7 KB gzip) in the shared stylesheet.
  - Each opening mounts a fresh dialog, so closing drops every field and password. Esc/backdrop/close ask for confirmation when an account was just created and its code is unverified (`onGuard` from `RegisterFlow`/`LoginForm`; strings `auth.modal.*`). Scroll lock uses `scrollbar-gutter: stable` + `overflow:hidden` on `<html>` (no layout shift). Focus returns to the opener; if the opener sat in a drawer it goes to `#main`. The dialog has a fixed height so views don't jump; under 560px it is a full-height sheet with safe areas.
  - `/login`, `/register`, `/forgot-password` remain real, noindex pages: `AuthPage.tsx` shows the same `AuthFlow` beside the full `AuthArt` panel; switching view rewrites the address bar with `history.replaceState` (keeps `?next=`), success goes to `safeNext(?next)`. `AuthShell.tsx` was removed. Flow components (`LoginForm`, `RegisterFlow`, `ForgotFlow`) are now presentational (props: `email`, `go`, `onDone`, `onGuard`); no logic or BFF/security code changed.
  - Not verifiable in the sandbox: the Turnstile widget (check in a real browser inside the dialog), password-manager autofill, Lighthouse.
- **Google and passkey sign-in (2026-11-16)**: buttons at the top of the sign-in screen (passkey only when `PublicKeyCredential` exists; Google also on registration) in `components/auth/Social.tsx` (`useSocialSignIn` + `SocialButtons`), browser helpers `lib/auth/google.ts` (Google Identity Services code popup, no library; `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, button hidden when empty) and `lib/auth/passkey.ts` (native WebAuthn, discoverable credentials, no library). BFF routes `app/api/auth/{google,passkey/options,passkey/login}` call the API's `/v3/auth/google|passkey/*`; a successful answer goes through `startSession` (cookie, minimal user) like a password login. Turnstile: if the API answers 428 the form's widget appears and the visitor presses the button again (Google's code is single-use and popups/WebAuthn need a fresh click). The Google/passkey buttons use plain text and a neutral icon (no Google logo, per the brand rule): add the official "G" only if Laith allows it.
  - **Domain-bound, not verifiable locally**: the API's `WEBAUTHN_RP_ID`/`WEBAUTHN_ORIGIN` and Google's redirect (`EGIFTLY_FRONT_URL`) are the production domain, and the Google OAuth client must list the new site's origin. Passkeys already registered on the current site work on the new site only if it is served from the same RP ID (e-giftly.com). Verified instead: API tests (incl. a real-signature passkey login), a virtual authenticator producing an assertion the BFF schema accepts and the API evaluates, mocked Google popup, real 428/422 error paths.
  - Not built: conditional-UI passkey autofill (the live site re-issues a challenge every 90 s, which collides with a Turnstile requirement), passkey enrollment prompt after login and passkey management (belongs to the account area, task 3).
- Session state in the UI: `components/providers/AuthProvider.tsx` asks `/api/auth/me` after load (keeps pages static); header `AccountButton`, mobile drawer in `Overlays.tsx`.
- Logout blacklists the JWT (needs `JWT_BLACKLIST_ENABLED=true` in the API env; it is in local `.env`; **confirm in production**).

## 6b. Cart and checkout design (done 2026-11-16)

- **Two carts, one truth when signed in.** Guests: browser cart (`egiftly_cart_v3`). `components/providers/CartSync.tsx` (inside `AuthProvider`) MERGES it into the account's server cart once per sign-in/page load (larger quantity wins, idempotent), shows the re-priced result, then mirrors every later change with a debounced `replace` so a removal sticks. Signed out: nothing is sent. The browser never sends a price: only `{denominationId, quantity}`.
- **BFF** `app/api/checkout/*` (cart, cart/items/[id], methods, methods/[id]/settings, pay) share `lib/checkout/route.ts` (`callSignedIn`): JWT from the httpOnly cookie, visitor IP forwarded, answer parsed through zod (`lib/checkout/schemas.ts`, unknown keys dropped), 401/430 clear the session (403 does not: it is a refusal such as "identity check required"). `lib/auth/upstream.ts#apiCall` is the generic /v3 caller.
- **Page** `/checkout` (`components/checkout/*`): inside the normal store layout (header, nav, footer, mobile tab bar stay; Laith asked for this on 2026-11-16, so the old focused-header mode and its `data-focus-page` rule are gone) with a small Cart > Checkout > Codes progress strip; on mobile the pay bar sits above the tab bar, items with quantity/remove (edits go to the server and the answer re-prices everything), region confirmation, ALL payment methods (off ones greyed with the API's reason, KYC state), the selected method's server-driven widgets inline (`MethodPanel`: the API's summary rows and button are dropped, the page has its own summary and one pay button), sticky summary, mobile summary toggle + bottom bar. Prices show in the display currency; the real charge is USD and the page says so.
- **Pay**: sends only `{methodId, fields}`; the API uses the user's own latest pending cart. Success returns `{orderId}` (→ `/{locale}/order/pending?id=`, the order page, section 6c) or `{gatewayUrl}` (https only, full navigation); either clears the browser cart. A failed attempt can leave the legacy cart marked failed, so the page puts the same lines back (`replace`) so the customer can retry.
- **Not built (no real data behind them)**: express checkout buttons, promo codes, points, VAT/billing country, phone/SMS, saved cards, "working-code guarantee" claim, gift sending. No payment-method logos (brand names are text).
- Gateway return URLs (PayPal, Binance, card hosted pages) are configured per gateway in the API and still point at the CURRENT site's `/order/pending`; point them at the new site before launch.

## 6c. Order page design (done 2026-11-16)

- **Page** `/order/pending` (`app/[locale]/order/pending/page.tsx` + `components/order/OrderPage.tsx`, noindex, `referrer: no-referrer`). Checkout lands there with `?id=`; payment gateways return with `?transactionId=…&paymentMethodId=…` (PayPal, PayerMax) or `?transactionId=…&resourcePath=…` (Nomupay): the page finds the order either way, then rewrites the address bar to `?id=`. Signed-out visitors get a sign-in prompt (modal, `next` keeps the full address). Real data only: hero by status (pending / processing / completed / failed(canceled) / refunded), a 4-step line (only the order date is shown, no invented timestamps), order summary with the API's own fee rows (strings in USD, as charged), payment method, help card (mailto info@e-giftly.com, as the old site). Direct top-up orders show the item delivery status instead of codes.
- **Polling**: order status every 5 s while pending/processing; codes info every 3 s (max 100 hits) while the API says more codes are coming.
- **Codes**: never part of the status. `GET /order/codes/info` gives counts + a one-time `revealToken`; codes the account already saw on an earlier visit come back silently (`onlyAlreadySeen`), unseen ones wait for the "Show my codes" click (marks them seen and records the delivery event, as on the old site). Copy per code/serial and "Copy all". Reveal goes through `app/api/order/codes/reveal` (same-origin JSON POST, signed in, token single-use).
- **BFF** `app/api/order/{info,codes/info,codes/reveal}` (zod in `lib/order/schemas.ts`, `callSignedIn`, `checkoutCall(..., base)` on the client).
- **Matches the prototype's `success.html`** (laid out the same: hero, 4-step line with real times from `order_events`, code cards with gift-card art, region, per-card Reveal/Hide/Copy, "Reveal all", Print, expandable how-to-redeem from `brands.description` (English only, sanitised in the BFF schema; generic steps when empty), summary with card art, help card, "You might also like" = current best sellers). Codes are fetched on the first Reveal (one call fetches all unseen, shown masked until each is revealed).
- **Not built** (no real data behind it): points card, rating stars, gift box, "working-code guarantee", "Redeem on <brand>" link, PDF and invoice download, live chat button, "Delivered to email" step (no email events are recorded; the 4th step is "Ready to use"), GA4 purchase event (no analytics in the new site yet).
- API: `V3\OrderController`, 6 tests in `tests/Feature/V3/OrderApiTest.php` (real legacy controller against rows made in the test, rolled back).
- Verified on a production build with a temporary local user and five orders (completed with 3 codes incl. one already seen, pending, processing, canceled, refunded): guest prompt, reveal flow and reload, gateway-style URL, unknown order, en/ar at 1440/390. Rows deleted afterwards.

## 7. Status (what is done)

Website `feature/auth` (auth work is commit `9829aba`) on top of `feature/homepage-phase1`; API `feature/v3-auth` (auth work is commit `f5078a47`) on top of `feature/v3-website-api`. Nothing from the rebuild is merged to master or pushed. 2026-11-16: the two legacy auth fixes (registration no longer reports success on a failed insert; login timing equal for unknown emails) shipped to production as a separate hotfix and master was merged into `feature/v3-auth`. Use `git log --oneline -8` for the current tip.

Done (verified with build, screenshots in en/ar at 1440/768/390, and tests):
- Homepage: hero, categories, GTA VI/PSN campaign banner (config `website.campaign`), featured brands, best sellers, top brands by value, category brand rows, new arrivals, platforms, global cards, region/budget shortcuts, direct top-up, how it works, why eGiftly, offers (hidden when no discounts), wallet/API blocks, newsletter, trust strip at the bottom. Lighthouse mobile was 90+ before the later sections were added: **re-measure**.
- Header (mega menu, search, language, currency with 2-decimal prices, cart drawer, account button), mobile drawer, tab bar, footer (support strip, socials from the old site).
- Search: suggest dropdown (recent, trending, brands, categories, products, spelling correction) and `/shop` results page with facets, chips, sort, pagination, mobile filter sheet.
- Catalogue tree pages (232 sitemap URLs checked) and product page `/card/{slug}` (gallery, region/amount pickers, live stock, quantity, add to cart/buy now, tabs, related, SEO + JSON-LD).
- Merged revamp (`feature/auth`, tip code commit `b69a395`): checkout signs guests in through the auth modal (`useAuthModal().open("login", {next})`, plus a prompt with `useAuthLink` links; `/login` stays as the deep-link fallback; an expired session calls `useAuth().refresh()`, which re-shows the prompt). The modal's `<dialog>` must stay exempt from the chrome-hiding rule in `globals.css`. Smoke test on the merged build (en/ar, 1440/390): header opens the modal, guest cart survives sign-in and merges, checkout shows 6 methods with reasons, nothing paid.
- Cart sync + checkout (section 6b). API: 11 cart tests + 11 pay tests; verified in a browser with a temporary local user (guest redirect, merge with tampered prices, all six methods with reasons, KYC refusal, hostile BFF input, stubbed success redirect), screenshots en/ar at 1440/1280/768/390.
- `feature/auth-modal` (worktree `../website-auth-modal`) has `feature/auth` merged in (2026-11-16, merge commit on top of tip `98829f3`; no conflicts), so it carries checkout, cart sync and the modal-at-checkout changes. Re-verified on a production build (`next start`, port 3419): guest cart -> cart drawer/`/checkout` opens the modal -> real sign-in with a temporary local user -> modal closes, stays on `/checkout`, the guest cart line is in the server cart (`/api/checkout/cart`). User and cart rows deleted afterwards; nothing paid. Known nit from the checkout branch: `/checkout` renders a `<main>` inside the layout's `<main id="main">` (nested landmarks).
- Auth: sign in / register / forgot password as a modal from every entry point, plus the standalone `/login`, `/register`, `/forgot-password` pages and BFF routes (section 6). Branch `feature/auth-modal` (from `feature/checkout`; worked in a separate git worktree `../website-auth-modal` because another session had uncommitted checkout work in the main tree). API: 19 auth tests + 17 catalogue tests pass.
- Card image generator `npm run card`.
- Sitemap (1.7k URLs) and robots identical to the old site's rules.

## 8. Task list (what is left, suggested order)

1. ~~Cart sync + checkout~~ **done 2026-11-16** (section 6b). Left over: Laith to review the look; a real wallet payment was NOT run locally (it dispatches `CardOrderHandler` to the Redis queue, which can buy from a real supplier), so the success path is covered by API tests with the legacy controller replaced, plus a browser test with the pay answer stubbed. Do one supervised wallet purchase in a safe environment before launch. Stock is not checked in the cart (v2 asks suppliers on every read); pay refuses an out-of-stock line with the API's message. KYC rows have no "verify now" link until the account area (task 3) exists.
2. ~~Order pages~~ **done 2026-11-16** (section 6c; original notes:  `/order/pending?id=` (poll `/v2/order/info` every 5 s; statuses pending/processing/completed/failed/refunded) and codes. Codes are never in a normal API answer: `GET /v2/order/codes/info` gives counts + a one-time `revealToken`; real codes come only from `POST /v2/order/codes/reveal`, which requires the service key, so it must be called from a server route handler (see the old site's `app/api/order/codes/reveal/route.ts`)). Left: redeem steps per brand, gateway return URLs in the API still point at the old site.
3. **Account area**: orders, wallet (fund via Binance/voucher/Vodafone Cash/InstaPay…), profile/security, support tickets, KYC verification, passkeys. Header/drawer already link to `routes.orders/wallet` (404 until built).
4. **Static pages** `/site/{faq,terms,privacy,refund,about-us,bulk,documentation}` and `/contact-us` (content from `GET /v2/content/{page}`, English and Arabic HTML; sanitize with `lib/sanitize.ts`). Footer and Why-section link to them.
5. **Google sign-in and passkeys**: sign-in done 2026-11-16 (see section 6). Left: passkey enrollment prompt after login and passkey management in the account area; check both in a real browser on the production domain (Google origin, RP ID).
6. **Wishlist** (API `FavoriteController`; header/product buttons currently say "sign in").
7. **Direct top-up and range pages** (`/direct/{name}`, `/range/{name}` on the old site; homepage tiles link to them).
8. **Quality pass**: Lighthouse ≥90 mobile (Performance, SEO, Accessibility) in en and ar; side-by-side screenshot comparison with the prototype at 1440/1280/768/390; CSP headers (nonce-based CSP forces dynamic rendering: decide hash/strict-dynamic vs static shell); remove the 2 SiteProvider lint warnings.
9. **Production readiness**: section 10.

## 9. Known data gaps and open decisions

- Prototype shows first/last name, phone, country, referral code, welcome points, cashback, ratings, reviews, "sold this week", gift sending, promo codes, points at checkout, VAT by billing country, "working-code guarantee", express-pay buttons, saved cards, SMS order link: **the API has none of this**; deliberately not built.
- Brand descriptions (`brands.title`) and redeem steps (`brands.description`) exist in English only; Arabic pages show English text there. Needs two new columns + translations.
- Registration answers "account already exists" for a verified email (enumeration signal, limited by rate limits/Turnstile/risk engine). A uniform answer needs a new "you already have an account" email. Decide with Laith.
- v2 endpoints (live site) have no password policy, JWT TTL is 30 days (website cookie capped at 14), bcrypt rounds 10. Changing them affects the live site: ask first.
- Device fingerprint and reCAPTCHA are required to keep the registration risk rules effective; production reCAPTCHA keys are domain-bound.
- 103 active denominations need manual face-value/region review: `storage/app/denomination-face-values-review.csv` (api repo, gitignored).
- Two sub-brand rows have a mismatched brand country (#409, #416); two Shahid Oman sub-brands are disabled (`status=0`) while their cards are active.
- The API branch also contains two unrelated commits by Laith (supplier balance service, 2026-11-15); they travel with it when merging.
- Social links: Facebook/Instagram/LinkedIn copied from the old footer; confirm current. Phone/WhatsApp/email likewise.

## 10. Before production (owner-side steps, not done)

1. Run the API migration `add_face_value_and_region_to_denominations` and `denominations:backfill-face-values`; review the 103-row CSV.
2. Currencies table in the dashboard: set a JOD rate (0.709 was set locally only) and add a EUR row; until then they are hidden from the switcher.
3. Website env: `API_BASE_URL`, `WEBSITE_SERVICE_SECRET` (same value as the API's), `SITE_URL`, `CLIENT_IP_HEADER`, `NEXT_PUBLIC_RECAPTCHA_SITE_KEY`. API env: `WEBSITE_SERVICE_SECRET`, `FRONTEND_SERVER_IP` (website server), keep `JWT_BLACKLIST_ENABLED=true`; the website server's IP must be allowed where the API checks `services.website.server_ips`.
4. Firewall the website origin so only the edge (Cloudflare) can reach it (client-IP forwarding depends on it).
5. Cloudflare Turnstile site key must allow the production hostname; reCAPTCHA v3 key likewise.
6. Deploy API first (additive routes only), then the website. Never `config:cache`; never flush Redis.

## 11. How to keep this file useful

- One session per task. At the start: read this file, `git status` and `git log --oneline -8` in the repos you touch. At the end: tick the task, add facts a successor needs (decisions, gotchas, commands), update "Last updated", commit.
- Do not paste code here; point to files. Keep decisions and the reason ("why") next to them.
- If you discover this file is wrong, fix it.
