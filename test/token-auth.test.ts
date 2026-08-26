import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import test from "node:test";
import { TokenAuthorizer } from "../src/auth/token-auth.js";

test("authorizes only the matching bearer token", () => {
  const token = "cap_test_token";
  const hash = createHash("sha256").update(token).digest("hex");
  const auth = new TokenAuthorizer([hash]);
  assert.equal(auth.isAuthorized(`Bearer ${token}`), true);
  assert.equal(auth.isAuthorized("Bearer wrong"), false);
  assert.equal(auth.isAuthorized(undefined), false);
});
