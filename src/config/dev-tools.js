'use strict';

// Where HexPulse reads the newest release of each developer tool, how it
// updates the tools it can update itself, and the official download page for
// the rest. Every URL and command here is fixed: the renderer only ever sends
// a tool id, never a URL or a command.

const extractVersion = (value) => {
  const match = String(value || '').match(/(\d+(?:\.\d+){0,3})/);
  return match ? match[1] : null;
};

const githubLatest = (repository) => ({
  url: `https://api.github.com/repos/${repository}/releases/latest`,
  pick: (data) => extractVersion(data?.tag_name),
});

const pypiLatest = (name) => ({
  url: `https://pypi.org/pypi/${name}/json`,
  pick: (data) => extractVersion(data?.info?.version),
});

const npmLatest = (name) => ({
  url: `https://registry.npmjs.org/${name}/latest`,
  pick: (data) => extractVersion(data?.version),
});

const LATEST_SOURCES = Object.freeze({
  node: {
    url: 'https://nodejs.org/dist/index.json',
    // The newest LTS line is what most installs should be on.
    pick: (data) => extractVersion(Array.isArray(data) ? data.find((release) => release?.lts)?.version : null),
  },
  npm: npmLatest('npm'),
  yarn: npmLatest('yarn'),
  python: {
    url: 'https://endoflife.date/api/python.json',
    pick: (data) => extractVersion(Array.isArray(data) ? data[0]?.latest : null),
  },
  pip: pypiLatest('pip'),
  pipx: pypiLatest('pipx'),
  java: {
    url: 'https://api.adoptium.net/v3/info/available_releases',
    pick: (data) => extractVersion(data?.most_recent_lts),
    compare: 'major',
  },
  dotnet: {
    url: 'https://builds.dotnet.microsoft.com/dotnet/release-metadata/releases-index.json',
    pick: (data) => extractVersion(data?.['releases-index']?.find((item) => item?.['support-phase'] === 'active')?.['latest-sdk']),
    compare: 'major',
  },
  git: githubLatest('git-for-windows/git'),
  vscode: {
    url: 'https://update.code.visualstudio.com/api/releases/stable',
    pick: (data) => extractVersion(Array.isArray(data) ? data[0] : null),
  },
  choco: githubLatest('chocolatey/choco'),
  winget: githubLatest('microsoft/winget-cli'),
});

// Tools HexPulse can update in place. `tool` is the TOOLS entry whose command runs.
const SELF_UPDATES = Object.freeze({
  npm: Object.freeze({ tool: 'npm', args: Object.freeze(['install', '-g', 'npm@latest']) }),
  yarn: Object.freeze({ tool: 'npm', args: Object.freeze(['install', '-g', 'yarn@latest']) }),
  pip: Object.freeze({ tool: 'pip', args: Object.freeze(['-m', 'pip', 'install', '--upgrade', 'pip']) }),
  pipx: Object.freeze({ tool: 'pip', args: Object.freeze(['-m', 'pip', 'install', '--user', '--upgrade', 'pipx']) }),
});

const DOWNLOAD_PAGES = Object.freeze({
  node: 'https://nodejs.org/en/download',
  npm: 'https://docs.npmjs.com/try-the-latest-stable-version-of-npm',
  yarn: 'https://yarnpkg.com/getting-started/install',
  python: 'https://www.python.org/downloads/windows/',
  pip: 'https://pip.pypa.io/en/stable/installation/',
  pipx: 'https://pipx.pypa.io/stable/installation/',
  java: 'https://adoptium.net/temurin/releases/',
  dotnet: 'https://dotnet.microsoft.com/en-us/download',
  cpp: 'https://winlibs.com/',
  git: 'https://git-scm.com/downloads/win',
  vscode: 'https://code.visualstudio.com/download',
  choco: 'https://chocolatey.org/install',
  winget: 'https://apps.microsoft.com/detail/9nblggh4nns1',
});

module.exports = { LATEST_SOURCES, SELF_UPDATES, DOWNLOAD_PAGES, extractVersion };
