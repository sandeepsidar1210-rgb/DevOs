import { expo } from "@better-auth/expo";

export const mobileAuth = {
  // Keep provider credentials behind the server API, including for web sessions.
  disabledPaths: ["/get-access-token", "/refresh-token"],
  trustedOrigins: ["com.devos.mobile://"],
  plugins: [expo()],
};
