'use strict';

const npm = require('./npm');
const pip = require('./pip');
const git = require('./git');
const vscode = require('./vscode');

const PROVIDERS = Object.freeze({ npm, pip, git, vscode });

async function scanProviders() {
  return Promise.all(Object.values(PROVIDERS).map(async (provider) => {
    try {
      return await provider.scan();
    } catch (error) {
      return {
        provider: provider.id,
        updates: [],
        inventory: [],
        error: error.message || 'Sağlayıcı taraması başarısız oldu.',
      };
    }
  }));
}

async function updateProvider(providerId, candidate) {
  const provider = PROVIDERS[providerId];
  if (!provider) throw new Error(`Tanınmayan sağlayıcı: ${providerId}`);
  return provider.update(candidate);
}

module.exports = { PROVIDERS, scanProviders, updateProvider };
