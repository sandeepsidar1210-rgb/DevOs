import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import java.util.regex.Pattern;
import java.util.zip.*;

// Inspect uncompressed contents without printing credentials or bundle text.
class VerifyArchive {
    public static void main(String[] args) throws Exception {
        boolean qa = args[1].equals("qa");
        String origin = System.getenv("EXPO_PUBLIC_API_URL");
        Pattern sensitive = Pattern.compile("(?i)CRON_SECRET|DSA_GITHUB_WEBHOOK_SECRET|postgres(?:ql)?://|(?:BETTER_AUTH_SECRET|TEST_DATABASE_URL|DIRECT_URL|ANTHROPIC_API_KEY|GITHUB_CLIENT_SECRET)=[^ ]{8,}|-----BEGIN (?:RSA |EC )?PRIVATE KEY-----|sk-ant-api");
        List<String> secrets = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8)).lines()
            .filter(value -> value.length() >= 8).toList();
        boolean found = false;
        try (ZipFile archive = new ZipFile(args[0])) {
            for (ZipEntry entry : Collections.list(archive.entries())) {
                String name = entry.getName();
                if (sensitive.matcher(name).find() || secrets.stream().anyMatch(name::contains))
                    throw new IOException("Sensitive archive marker detected");
                if (entry.isDirectory()) continue;
                // AGP embeds the release R8 mapping as Play metadata. Accept only
                // this build's exact bytes and still scan them for secrets below.
                boolean mapping = args[1].equals("aab") && args.length == 3 &&
                    name.equals("BUNDLE-METADATA/com.android.tools.build.obfuscation/proguard.map");
                if (!mapping && name.matches("(?i)(?:.*/)?(?:[.]env(?:[.].*)?|.*[.](?:jks|keystore|p12|pem|map))"))
                    throw new IOException("Unexpected private or development file");
                try (InputStream in = archive.getInputStream(entry)) {
                    byte[] bytes = in.readAllBytes();
                    String raw = new String(bytes, StandardCharsets.ISO_8859_1);
                    if (mapping && (!raw.startsWith("# compiler: R8\n") ||
                        !Arrays.equals(bytes, Files.readAllBytes(Path.of(args[2])))))
                        throw new IOException("Unexpected R8 metadata");
                    if (sensitive.matcher(raw).find() || secrets.stream().anyMatch(raw::contains)) throw new IOException("Sensitive archive marker detected");
                    if (name.endsWith("assets/index.android.bundle")) {
                        found = raw.contains(origin);
                        Pattern developmentUrl = Pattern.compile(
                        "https?://[^\\s\"'<>]*\\bdevos-test\\b[^\\s\"'<>]*",
                        Pattern.CASE_INSENSITIVE
                    );

                    if (!qa && (
                        raw.contains("http://localhost:3000")
                        || raw.contains("http://10.0.2.2:3000")
                        || developmentUrl.matcher(raw).find()
                    )) {
                        throw new IOException("Development API configuration in release bundle");
                    }
                    }
                }
            }
        }
        if (!found) throw new IOException("Expected embedded Android JS bundle and backend origin");
        System.out.println("Archive check passed: embedded bundle, expected backend and no known secret markers.");
    }
}
