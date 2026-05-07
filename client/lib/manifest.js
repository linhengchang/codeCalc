'use strict';

const fs = require('fs');
const path = require('path');

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function getManifestPath(homeDir) {
  return path.join(homeDir, 'install-manifest.json');
}

function loadManifest(homeDir) {
  const manifestPath = getManifestPath(homeDir);
  try {
    if (!fs.existsSync(manifestPath)) {
      return {
        version: 1,
        installedAt: '',
        updatedAt: '',
        repos: [],
        files: [],
        configPath: '',
        hookMarker: 'CODECALC_HOOK'
      };
    }
    return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (error) {
    return {
      version: 1,
      installedAt: '',
      updatedAt: '',
      repos: [],
      files: [],
      configPath: '',
      hookMarker: 'CODECALC_HOOK'
    };
  }
}

function saveManifest(homeDir, manifest) {
  ensureDir(homeDir);
  const manifestPath = getManifestPath(homeDir);
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  return manifestPath;
}

function upsertRepo(manifest, repoEntry) {
  const repos = manifest.repos || [];
  const index = repos.findIndex((item) => item.repoPath === repoEntry.repoPath);
  if (index >= 0) {
    repos[index] = { ...repos[index], ...repoEntry };
  } else {
    repos.push(repoEntry);
  }
  manifest.repos = repos;
}

module.exports = {
  getManifestPath,
  loadManifest,
  saveManifest,
  upsertRepo
};
