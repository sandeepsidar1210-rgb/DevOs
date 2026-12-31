import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { buildEnvironment, scannerInput } from "../scripts/build-security.mjs";

const origin = "https://release.example.org";
const markers = {
  CRON_SECRET: "fixture-scheduler-only",
  DSA_GITHUB_WEBHOOK_SECRET: "fixture-receiver-only",
};

test("all Android variants exclude backend inputs and retain the requested origin", () => {
  for (const target of ["qa", "apk", "aab"]) {
    const expected = target === "qa" ? "http://localhost:3000" : origin;
    const env = buildEnvironment({ ...markers, cron_secret: markers.CRON_SECRET,
      EXPO_PUBLIC_DEVOS_QA: "1", EXPO_PUBLIC_API_URL: "stale", JAVA_HOME: "jdk" }, target, expected);
    assert.ok(Object.keys(env).sort().join(",") === [
      "JAVA_HOME","EXPO_NO_DOTENV","NODE_ENV","DEVOS_ANDROID_TARGET","EXPO_PUBLIC_API_URL",
      ...(target === "qa" ? ["EXPO_PUBLIC_DEVOS_QA"] : []),
    ].sort().join(","));
    assert.equal(env.EXPO_PUBLIC_API_URL, expected);
    assert.equal(env.JAVA_HOME, "jdk");
    assert.ok(Object.values(markers).every(value => !Object.values(env).includes(value)));
  }
});

test("real Java verifier accepts clean APK and AAB layouts and rejects protected names or values silently", () => {
  const temp = mkdtempDisposableSync(join(tmpdir(), "devos-archive-"));
  const cwd = temp.path;
  const env = buildEnvironment(process.env, "apk", origin);
  const run = (tool: string, args: string[], input = "") =>
    spawnSync(tool, args, { cwd, env, input, encoding: "utf8", timeout: 60000 });
  try {
    assert.equal(run("javac", ["-d", cwd, resolve("scripts/VerifyArchive.java")]).status, 0);
    const input = scannerInput([{ CRON_SECRET: markers.CRON_SECRET }, { DSA_GITHUB_WEBHOOK_SECRET: markers.DSA_GITHUB_WEBHOOK_SECRET }]);
    const verify = (kind: string, content: string, rejected: boolean) => {
      const folder = kind === "apk" ? "assets" : "base/assets";
      mkdirSync(join(cwd, folder), { recursive: true });
      writeFileSync(join(cwd, folder, "index.android.bundle"), origin + "\0" + content);
      const file = "fixture." + kind;
      assert.equal(run("jar", ["--create", "--file", file, folder]).status, 0);
      const result = run("java", ["-cp", cwd, "VerifyArchive", file, kind], input);
      const logs = result.stdout + result.stderr;
      for (const text of [...Object.keys(markers), ...Object.values(markers)]) assert.ok(!logs.includes(text));
      assert.equal(result.status, rejected ? 1 : 0);
      if (rejected) assert.ok(logs.includes("Sensitive archive marker detected"));
    };
    verify("apk", "clean", false);
    verify("aab", "clean", false);
    for (const [key, value] of Object.entries(markers)) {
      verify("apk", key, true);
      verify("aab", value, true);
    }
  } finally {
    temp.remove();
  }
});
