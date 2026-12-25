import { expo } from "@better-auth/expo";

export const mobileAuth = {
  trustedOrigins: ["com.devos.mobile://"],
  plugins: [expo()],
};
