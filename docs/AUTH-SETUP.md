# Authentication setup (Better Auth)

DevOS uses [Better Auth](https://www.better-auth.com) with **email/password** and **GitHub** sign-in. You add four or five values to `.env.local` (git-ignored). Never paste them into chat, issues or commits.

## 1. Session secret: `BETTER_AUTH_SECRET`

A long random value used to sign session cookies and encrypt stored GitHub tokens. Generate one locally:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Copy the output into `.env.local`:

```
BETTER_AUTH_SECRET="<the value you generated>"
```

- It must be at least 32 characters (the command above gives 43).
- Changing it later signs everyone out and makes stored GitHub tokens unreadable, so they'd need a fresh GitHub sign-in.
- Use a **different** secret in production.

## 2. App URL: `BETTER_AUTH_URL`

```
BETTER_AUTH_URL="http://localhost:3000"
```

No trailing slash. In production this is your real `https://` domain.

## 3. Allowlist: `DEVOS_ALLOWED_EMAILS`

Only these emails can create an account (by password **or** GitHub). Separate several with commas:

```
DEVOS_ALLOWED_EMAILS="you@example.com"
```

- If it's empty, **nobody** can sign up. That's deliberate: it fails closed.
- Use the same email as your GitHub account's primary email if you want to sign up with GitHub.
- Editing the list takes effect immediately; no restart needed.

## 4. GitHub sign-in (optional, recommended)

1. GitHub → **Settings → Developer settings → OAuth Apps → New OAuth App** (<https://github.com/settings/applications/new>).
2. Fill in:
   - **Application name:** `DevOS (local)`
   - **Homepage URL:** `http://localhost:3000`
   - **Authorization callback URL:** `http://localhost:3000/api/auth/callback/github`
3. **Register application** → copy the **Client ID**. Then **Generate a new client secret** and copy it immediately (GitHub shows it once).
4. Add both to `.env.local`:

```
GITHUB_CLIENT_ID="<client id>"
GITHUB_CLIENT_SECRET="<client secret>"
```

The "Continue with GitHub" button only appears when both are set. DevOS requests GitHub's default scopes only: your public profile and email address. It has **no access to your repositories**; Milestone 7 will ask separately when it needs more.

## 5. Use it

The dev server picks up `.env.local` changes automatically. Open <http://localhost:3000>; you'll be sent to **/sign-in**.

- **First account:** go to **Create one**, or use **Continue with GitHub**. The first account you create **takes over the demo data** (projects, skills, DSA log…) and the demo user is removed.
- Later accounts start empty.

## How it works (short version)

| Piece | Role |
| --- | --- |
| `lib/server/auth.ts` | Better Auth config: Prisma adapter, email/password, GitHub, allowlist hook, demo-data hand-over, token encryption, rate limiting. |
| `app/api/auth/[...all]/route.ts` | Better Auth's HTTP endpoints (sign-in/up/out, session, GitHub callback). |
| `proxy.ts` | Fast **optimistic** check: no session cookie → redirect to /sign-in. Never touches the database. |
| `lib/server/current-user.ts` | The **real** check: validates the session against the `sessions` table on every request and Server Action; signed-out → /sign-in. |
| `lib/auth-client.ts` | Browser client for the sign-in/up forms and sign-out button. |

## Security notes

- Passwords are hashed by Better Auth (scrypt); the `accounts` table stores only the hash. Minimum length is 10.
- Session cookies are `httpOnly` (JavaScript can't read them), `SameSite=Lax`, and `Secure` on https.
- Sessions are database-backed: signing out deletes the session row, so a copied cookie stops working.
- GitHub access tokens are encrypted at rest (`encryptOAuthTokens`).
- No automatic account linking: if an email/password account already exists for your email, GitHub sign-in is refused instead of silently attaching. This prevents account-takeover tricks.
- Sign-in endpoints are rate-limited.
- **Not yet:** email verification and password reset (they need an email provider, planned before deployment).

## Troubleshooting

- **"BETTER_AUTH_SECRET is not set" / "must be your own random value"** → step 1. The template's placeholder is rejected on purpose.
- **"Sign-up is restricted…" or "GitHub sign-in was refused: this email isn't on the allowlist"** → add the email to `DEVOS_ALLOWED_EMAILS` (step 3). For GitHub, it must match your GitHub account's **primary** email.
- **GitHub: "redirect_uri is not associated with this application"** → the callback URL in the GitHub OAuth App must be exactly `http://localhost:3000/api/auth/callback/github`.
- **GitHub: "An account with this email already exists…"** → expected for an existing email/password account. Sign in with your password, open **Settings** (account menu, top right, or `/settings`) and click **Connect GitHub**. Linking requires your GitHub primary email to be verified and to match your DevOS email.
