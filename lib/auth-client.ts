"use client";

import { createAuthClient } from "better-auth/react";

/**
 * Browser-side auth client. It calls /api/auth/* on the same origin, so no
 * URL or secret is needed here. Only safe, public operations live on the
 * client: signing in/up/out and reading the current session for display.
 * Authorization decisions always happen on the server.
 */
export const authClient = createAuthClient();
