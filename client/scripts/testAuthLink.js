import assert from "node:assert/strict";
import { isAuthLinkMode, parseAuthLink } from "../src/utils/authLink.js";

const token = "a".repeat(64);

assert.deepEqual(
  parseAuthLink(`?mode=reset-password&token=${token}`),
  { mode: "reset", token },
  "direct reset link must load the reset mode with the token"
);

assert.deepEqual(
  parseAuthLink(`?mode=reset-password&token=${token}&utm=email`),
  { mode: "reset", token },
  "browser refresh with extra params must preserve token and reset mode"
);

assert.deepEqual(
  parseAuthLink(`?mode=reset&token=${token}`),
  { mode: "reset", token },
  "canonical reset mode must still work"
);

assert.deepEqual(
  parseAuthLink(`?mode=verify-email&token=${token}`),
  { mode: "verify-email", token },
  "email verification link must still work"
);

assert.deepEqual(parseAuthLink(""), { mode: "login", token: "" }, "default is login");
assert.deepEqual(parseAuthLink("?mode=unknown"), { mode: "login", token: "" }, "unknown mode falls back to login");
assert.deepEqual(parseAuthLink("?mode=reset-password"), { mode: "reset", token: "" }, "missing token leaves token empty");

assert.equal(isAuthLinkMode(parseAuthLink(`?mode=reset-password&token=${token}`).mode), true, "reset link must take precedence over workspace");
assert.equal(isAuthLinkMode(parseAuthLink(`?mode=verify-email&token=${token}`).mode), true, "verify link must take precedence over workspace");
assert.equal(isAuthLinkMode(parseAuthLink("").mode), false, "normal navigation must not trigger auth link mode");

console.log("AUTH LINK TESTS|10|0");
