# Repository instructions

- The product and package name is **HexPulse**. Keep it consistent in the interface, Electron metadata, `package.json`, and documentation.
- Follow the existing project structure and scripts in `package.json`.
- Bump the semantic app version after every shipped feature or fix: patch for fixes, minor for backward-compatible features, major for breaking changes. Keep `package-lock.json` in sync (for example, `npm version patch --no-git-tag-version`).
- Run `npm test` and `npm run build` after changing application code.

