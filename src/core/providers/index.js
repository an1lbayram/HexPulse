'use strict';

const npm = require('./npm');
const pip = require('./pip');
const choco = require('./choco');
const git = require('./git');
const vscode = require('./vscode');

const PROVIDERS = Object.freeze({ npm, pip, choco, git, vscode });

async function scanProviders(providerIds = Object.keys(PROVIDERS), { onProgress = () => {} } = {}) {
  let current = 0;
  return Promise.all(providerIds.map(async (providerId) => {
    const provider = PROVIDERS[providerId];
    if (!provider) {
      current += 1;
      const error = `Tanınmayan sağlayıcı: ${providerId}`;
      onProgress({ provider: providerId, current, total: providerIds.length, error });
      return { provider: providerId, updates: [], inventory: [], error };
    }
    try {
      const result = await provider.scan();
      current += 1;
      onProgress({ provider: providerId, current, total: providerIds.length });
      return result;
    } catch (error) {
      current += 1;
      onProgress({ provider: providerId, current, total: providerIds.length, error: error.message });
      return {
        provider: provider.id,
        updates: [],
        inventory: [],
        error: error.message || 'Sağlayıcı taraması başarısız oldu.',
      };
    }
  }));
}

async function updateProvider(providerId, candidate, options = {}) {
  const provider = PROVIDERS[providerId];
  if (!provider) throw new Error(`Tanınmayan sağlayıcı: ${providerId}`);
  return provider.update(candidate, options);
}

module.exports = { PROVIDERS, scanProviders, updateProvider };
