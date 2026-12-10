'use strict';

const TOOLS = Object.freeze({
  npm: Object.freeze({
    id: 'npm',
    name: 'npm global packages',
    command: 'npm.cmd',
    description: 'Global npm paketlerini tarar ve günceller.',
    timeout: 120000,
  }),
  pip: Object.freeze({
    id: 'pip',
    name: 'Python/pip packages',
    command: 'python.exe',
    description: 'Python paketlerini tarar ve pip ile günceller.',
    timeout: 120000,
  }),
  choco: Object.freeze({
    id: 'choco',
    name: 'Chocolatey packages',
    command: 'choco.exe',
    description: 'Chocolatey paketlerini tarar ve günceller.',
    timeout: 120000,
  }),
  git: Object.freeze({
    id: 'git',
    name: 'Git',
    command: 'git.exe',
    description: 'Git sürümünü Winget üzerinden günceller.',
    packageId: 'Git.Git',
    timeout: 120000,
  }),
  winget: Object.freeze({
    id: 'winget',
    name: 'Windows Package Manager',
    command: 'winget.exe',
    description: 'Windows uygulamalarını tarar ve günceller.',
    timeout: 120000,
  }),
  vscode: Object.freeze({
    id: 'vscode',
    name: 'VS Code extensions',
    command: 'code.cmd',
    description: 'Yüklü VS Code eklentilerini listeler ve günceller.',
    timeout: 120000,
  }),
});

module.exports = TOOLS;
