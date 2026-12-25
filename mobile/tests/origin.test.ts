import { test } from "node:test";
import assert from "node:assert/strict";
import { apiOrigin } from "../src/lib/origin.ts";

test("release builds only send sessions to configured HTTPS origins", () => {
  assert.equal(apiOrigin("https://devos.yourdomain.com/", false), "https://devos.yourdomain.com");
  for (const url of [undefined, "https://localhost", "https://devos-test.yourdomain.com", "https://127.0.0.1", "https://10.0.2.2", "https://example.invalid", "http://localhost:3000", "https://user@devos.yourdomain.com", "https://devos.yourdomain.com/path"])
    assert.throws(() => apiOrigin(url, false));
});
test("Android reverse port forwarding is development only", () => {
  assert.equal(apiOrigin("http://localhost:3000", true), "http://localhost:3000");
  assert.throws(() => apiOrigin("http://public.example", true));
});
