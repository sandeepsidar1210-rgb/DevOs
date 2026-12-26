import ts from "typescript-eslint";
import hooks from "eslint-plugin-react-hooks";

// Use the repository's installed TypeScript and hooks tooling without DOM rules.
export default [
  ...ts.configs.recommended,
  { plugins: { "react-hooks": hooks }, rules: {
    "react-hooks/rules-of-hooks": "error",
    "react-hooks/exhaustive-deps": "error",
  } },
];
