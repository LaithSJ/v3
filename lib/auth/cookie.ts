/** The login session cookie's name. Plain constants only (no server-only code), so the proxy can read it too. In production it is `__Host-` prefixed. */
export const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-egiftly_session" : "egiftly_session";
