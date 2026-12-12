'use strict';

const { FusesPlugin } = require('@electron-forge/plugin-fuses');
const { FuseV1Options, FuseVersion } = require('@electron/fuses');

// Only the main process, the preload script and the built renderer in dist/
// ship inside the app. Sources for the renderer, tests and site config stay out.
const PACKAGE_IGNORE = [
  /^\/(\.git|\.github|\.vscode|tests|out|src\/ui)(\/|$)/,
  /^\/(\.gitignore|index\.html|vite\.config\.js|vercel\.json|forge\.config\.js|AGENTS\.md|CLAUDE\.md|README\.md|src\/index\.css)$/,
];

module.exports = {
  packagerConfig: {
    name: 'HexPulse',
    executableName: 'HexPulse',
    asar: true,
    ignore: PACKAGE_IGNORE,
    win32metadata: {
      CompanyName: 'an1lbayram',
      FileDescription: 'HexPulse',
      ProductName: 'HexPulse',
    },
  },
  rebuildConfig: {},
  makers: [
    {
      // Per-user Squirrel.Windows installer: no admin rights needed to install,
      // and the same packages feed the built-in self-updater.
      name: '@electron-forge/maker-squirrel',
      platforms: ['win32'],
      config: {
        name: 'HexPulse',
        setupExe: 'HexPulse-Setup.exe',
      },
    },
  ],
  publishers: [
    {
      // Releases start as drafts; publishing one on GitHub makes it the update
      // that installed copies download.
      name: '@electron-forge/publisher-github',
      config: {
        repository: { owner: 'an1lbayram', name: 'HexPulse' },
        draft: true,
        prerelease: false,
      },
    },
  ],
  plugins: [
    // Harden the packaged binary: no ELECTRON_RUN_AS_NODE, no NODE_OPTIONS or
    // inspector flags, and only the integrity-checked app.asar is loaded.
    new FusesPlugin({
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
    }),
  ],
};
