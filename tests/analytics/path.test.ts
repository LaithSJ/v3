import { test } from "node:test";
import assert from "node:assert/strict";
import { safePath } from "../../lib/analytics/gtag";

test("the query string and hash never reach an event", () => {
  assert.equal(safePath("/en/order/pending?id=12&transactionId=abc&revealToken=zzz"), "/en/order/pending");
  assert.equal(safePath("/en/shop?q=a@b.com#x"), "/en/shop");
});
test("identifiers of one customer are replaced", () => {
  assert.equal(safePath("/en/direct/order/TP-20261129-ABCD"), "/en/direct/order/:number");
  assert.equal(safePath("/ar/account/support/TCK-20261129101010abcd"), "/ar/account/support/:ref");
});
test("plain pages stay as they are; trailing slash dropped", () => {
  assert.equal(safePath("/en/card/steam-10/"), "/en/card/steam-10");
  assert.equal(safePath("/"), "/");
});
