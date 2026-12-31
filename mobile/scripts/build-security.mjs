const protectedNames = new Set([
  "DATABASE_URL", "DIRECT_URL", "TEST_DATABASE_URL", "BETTER_AUTH_SECRET",
  "GITHUB_CLIENT_SECRET", "DSA_GITHUB_PRIVATE_KEY", "ANTHROPIC_API_KEY",
  "DEVOS_ERROR_WEBHOOK_URL", "CRON_SECRET", "DSA_GITHUB_WEBHOOK_SECRET",
]);

export function buildEnvironment(source, target, origin) {
  const env = { ...source, NODE_ENV: "production", EXPO_NO_DOTENV: "1", DEVOS_ANDROID_TARGET: target };
  for (const key of Object.keys(env)) {
    if (protectedNames.has(key.toUpperCase()) ||
        /^(EXPO_PUBLIC_|DATABASE_URL|DIRECT_URL|TEST_DATABASE_URL|BETTER_AUTH_|DSA_GITHUB_|GITHUB_CLIENT_|ANTHROPIC_|DEVOS_ERROR_)/i.test(key))
      delete env[key];
  }
  env.EXPO_PUBLIC_API_URL = origin;
  if (target === "qa") env.EXPO_PUBLIC_DEVOS_QA = "1";
  return env;
}

// Only the archive verifier receives these values, via stdin.
export function scannerInput(sources) {
  return sources.flatMap(source => Object.entries(source)
    .filter(([key, value]) => protectedNames.has(key.toUpperCase()) && value)
    .map(([, value]) => value)).join("\n");
}
