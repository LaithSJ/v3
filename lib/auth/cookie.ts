/** The login session cookie's name. Plain constants only (no server-only code), so the proxy can read it too. In production it is `__Host-` prefixed. */
export const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-egiftly_session" : "egiftly_session";

/**
 * The cookie that holds a pending sign-in's one-use second-step id (from the API) for up to five minutes. httpOnly, so the page never
 * sees it: the browser only learns "a code is needed" or "set up the app". In production it is `__Host-` prefixed.
 */
export const CHALLENGE_COOKIE = process.env.NODE_ENV === "production" ? "__Host-egiftly_2fa" : "egiftly_2fa";
