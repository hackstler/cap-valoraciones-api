import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { AdminAuthenticationError, AdminKeyAuthenticator } from "../src/application/admin-key-authenticator.js";

const key = "cap_admin_example_with_enough_entropy_for_test_only";
const hash = createHash("sha256").update(key).digest("hex");

test("accepts the administration key matching the configured hash", () => {
  assert.doesNotThrow(() => new AdminKeyAuthenticator(hash).authenticate(key));
});

test("rejects missing and invalid administration keys", () => {
  const authenticator = new AdminKeyAuthenticator(hash);
  assert.throws(() => authenticator.authenticate(undefined), AdminAuthenticationError);
  assert.throws(() => authenticator.authenticate("wrong"), AdminAuthenticationError);
});

test("rejects a malformed configured hash", () => {
  assert.throws(() => new AdminKeyAuthenticator("not-a-hash"), /SHA-256/);
});
