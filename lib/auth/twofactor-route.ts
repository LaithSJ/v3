import "server-only";
import type { z } from "zod";
import { guardedJson } from "./guard";
import { clearChallenge, readChallenge } from "./challenge";
import { forward, reply, startSession } from "./route";
import { authCall, visitorFor } from "./upstream";
import type { Locale } from "@/i18n/config";

type Kind = "verify" | "setup" | "confirm" | "lost" | "lost-confirm";
const PATH: Record<Kind, string> = { verify: "/2fa/verify", setup: "/2fa/setup", confirm: "/2fa/confirm", lost: "/2fa/lost", "lost-confirm": "/2fa/lost/confirm" };

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/**
 * The second step of a sign-in for the browser. The pending id comes from the httpOnly cookie, never from the page. A finished step
 * puts the session in the cookie like a normal sign-in (the token goes no further); the set-up step may return the secret and QR, and
 * the confirmation the recovery codes (shown once), because the visitor has to see them. Nothing else of the API's answer is passed on.
 */
export async function twoFactor(request: Request, kind: Kind, schema: z.ZodType<{ locale: Locale }>): Promise<Response> {
  const guarded = await guardedJson(request);
  if ("response" in guarded) return guarded.response;
  const parsed = schema.safeParse(guarded.json);
  if (!parsed.success) return reply({ ok: false, code: 0, message: null, data: {} }, 422);
  const challenge = await readChallenge();
  if (!challenge) return reply({ ok: false, code: 30103, message: null, data: {} }, 422); // expired or never started

  const { locale, ...body } = parsed.data as { locale: Locale } & Record<string, unknown>;
  const up = await authCall(PATH[kind], { locale, body: { ...body, challenge }, visitor: await visitorFor(request.headers) });

  if (up.ok && (kind === "verify" || kind === "confirm")) {
    const codes = Array.isArray(up.data.recoveryCodes) ? up.data.recoveryCodes.filter((c): c is string => typeof c === "string").slice(0, 12).map((c) => c.slice(0, 20)) : undefined;
    return startSession(up, codes ? { recoveryCodes: codes } : {});
  }
  if (up.ok && kind === "lost-confirm") {
    await clearChallenge();
    return forward(up, { resetAt: str(up.data.resetAt, 40) });
  }
  if (up.ok && kind === "setup") {
    const qr = str(up.data.qr, 20_000);
    return forward(up, {
      otpauthUri: str(up.data.otpauthUri, 500),
      secret: str(up.data.secret, 80),
      qr: qr.startsWith("data:image/svg+xml;base64,") ? qr : "", // an <img> source only; anything else is dropped
    });
  }
  if (!up.ok && up.code === 30103) await clearChallenge(); // the id is spent or dead: start the sign-in again
  return forward(up);
}
