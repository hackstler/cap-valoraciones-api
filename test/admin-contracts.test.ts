import assert from "node:assert/strict";
import test from "node:test";
import { parseCreateIdentityRequest, parseLicenseStatusRequest, parseUserProfileRequest } from "../src/admin-contracts.js";

test("normalizes an administration email", () => {
  assert.equal(parseCreateIdentityRequest({ email: " CLIENTE@Example.com " }).email, "cliente@example.com");
});

test("normalizes an optional display name", () => {
  assert.equal(parseCreateIdentityRequest({ email: "cliente@example.com", displayName: " CAP Madrid " }).displayName, "CAP Madrid");
  assert.equal(parseCreateIdentityRequest({ email: "cliente@example.com" }).displayName, null);
  assert.deepEqual(parseUserProfileRequest({ email: "cliente@example.com", displayName: null }), {
    email: "cliente@example.com",
    displayName: null,
  });
});

test("preserves license expiry when expiresAt is absent", () => {
  const parsed = parseLicenseStatusRequest({
    email: "cliente@example.com",
    tokenHash: "a".repeat(64),
    status: "SUSPENDED",
  });
  assert.deepEqual(parsed.expiry, { kind: "preserve" });
});

test("allows clearing a license expiry explicitly", () => {
  const parsed = parseLicenseStatusRequest({
    email: "cliente@example.com",
    tokenHash: "b".repeat(64),
    status: "ACTIVE",
    expiresAt: null,
  });
  assert.deepEqual(parsed.expiry, { kind: "set", value: null });
});
