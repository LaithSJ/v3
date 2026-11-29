import { test } from "node:test";
import assert from "node:assert/strict";
import { analyticsConfig } from "../../lib/analytics/config";

const prod = { NODE_ENV: "production", SITE_URL: "https://e-giftly.com", SEO_NOINDEX: "false", NEXT_PUBLIC_GA_ID: "G-QRM6DRPX39", NEXT_PUBLIC_CLARITY_ID: "kac3912hxd" };

test("production with both IDs loads both", () => {
  assert.deepEqual(analyticsConfig(prod), { ga: "G-QRM6DRPX39", clarity: "kac3912hxd" });
});
test("empty IDs: nothing loads", () => {
  assert.equal(analyticsConfig({ ...prod, NEXT_PUBLIC_GA_ID: "", NEXT_PUBLIC_CLARITY_ID: "" }), null);
  assert.equal(analyticsConfig({ ...prod, NEXT_PUBLIC_GA_ID: undefined, NEXT_PUBLIC_CLARITY_ID: undefined }), null);
});
test("each tool is independent", () => {
  assert.deepEqual(analyticsConfig({ ...prod, NEXT_PUBLIC_CLARITY_ID: "" }), { ga: "G-QRM6DRPX39", clarity: null });
});
test("staging / noindex never loads, even with the production IDs", () => {
  assert.equal(analyticsConfig({ ...prod, SEO_NOINDEX: "true" }), null);
  assert.equal(analyticsConfig({ ...prod, SEO_NOINDEX: undefined }), null);
  assert.equal(analyticsConfig({ ...prod, SITE_URL: "https://staging.e-giftly.com" }), null);
  assert.equal(analyticsConfig({ ...prod, NODE_ENV: "development" }), null);
});
test("NEXT_PUBLIC_ANALYTICS=off switches everything off", () => {
  assert.equal(analyticsConfig({ ...prod, NEXT_PUBLIC_ANALYTICS: "off" }), null);
  assert.equal(analyticsConfig({ ...prod, NEXT_PUBLIC_ANALYTICS: " OFF " }), null);
});
test("a malformed ID is ignored (it is injected into a script)", () => {
  assert.equal(analyticsConfig({ ...prod, NEXT_PUBLIC_GA_ID: "G-X');alert(1);//", NEXT_PUBLIC_CLARITY_ID: "a b" }), null);
});
