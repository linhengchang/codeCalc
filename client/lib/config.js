'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const HOME_DIR = os.homedir();
const CODECALC_HOME = path.join(HOME_DIR, '.codecalc');
const DEFAULT_CONFIG = {
  serverUrl: 'http://127.0.0.1:8090',
  internalRepos: ['code.geesunn.com', '192.168.1.3'],
  track: {
    include: ['**'],
    excludeMode: 'append',
    exclude: ['**/.git/**', '**/node_modules/**', '**/vendor/**', '**/openspec/**', '**/*.md']
  },
  attribution: {
    whitespaceMode: 'strict',
    mergePolicy: 'conservative',
    allowUnknown: true
  }
};

function deepMerge(base, override) {
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [key, value] of Object.entries(override || {})) {
    if (value && typeof value === 'object' && !Array.isArray(value) && base[key] && typeof base[key] === 'object' && !Array.isArray(base[key])) {
      out[key] = deepMerge(base[key], value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

function normalizeTrackConfig(trackConfig) {
  const track = deepMerge({}, trackConfig || {});
  const excludeMode = track.excludeMode === 'replace' ? 'replace' : 'append';
  track.include = Array.isArray(track.include) && track.include.length > 0 ? track.include : [...DEFAULT_CONFIG.track.include];
  track.excludeMode = excludeMode;
  track.exclude = Array.isArray(track.exclude) ? [...new Set(track.exclude)] : [];
  return track;
}

function mergeTrackConfigs(...trackConfigs) {
  const current = {
    include: [...DEFAULT_CONFIG.track.include],
    excludeMode: DEFAULT_CONFIG.track.excludeMode,
    exclude: [...DEFAULT_CONFIG.track.exclude]
  };

  for (const trackConfig of trackConfigs) {
    if (!trackConfig || typeof trackConfig !== 'object') continue;

    const excludeMode = trackConfig.excludeMode === 'replace' ? 'replace' : 'append';
    if (Array.isArray(trackConfig.include) && trackConfig.include.length > 0) {
      current.include = [...trackConfig.include];
    }

    if (excludeMode === 'replace') {
      current.exclude = [];
    }

    if (Array.isArray(trackConfig.exclude) && trackConfig.exclude.length > 0) {
      current.exclude = [...new Set([...current.exclude, ...trackConfig.exclude])];
    }

    current.excludeMode = excludeMode;
  }

  return normalizeTrackConfig(current);
}

function getRepoRoot(cwd) {
  try {
    return execFileSync('git', ['rev-parse', '--show-toplevel'], {
      cwd: cwd || process.cwd(),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim();
  } catch (error) {
    return '';
  }
}

function readJsonIfExists(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    return null;
  }
}

function loadConfig(cwd) {
  const repoRoot = getRepoRoot(cwd);
  const repoConfigPath = repoRoot ? path.join(repoRoot, '.codecalc.json') : '';
  const userConfigPath = path.join(CODECALC_HOME, 'config.json');

  let config = deepMerge({}, DEFAULT_CONFIG);
  let configPath = '(default)';

  const userConfig = readJsonIfExists(userConfigPath);
  if (userConfig) {
    config = deepMerge(config, userConfig);
    configPath = userConfigPath;
  }

  const repoConfig = repoConfigPath ? readJsonIfExists(repoConfigPath) : null;
  if (repoConfig) {
    config = deepMerge(config, repoConfig);
    configPath = repoConfigPath;
  }

  config.track = mergeTrackConfigs(userConfig && userConfig.track, repoConfig && repoConfig.track);

  config.paths = {
    homeDir: CODECALC_HOME,
    dataDir: path.join(CODECALC_HOME, 'data'),
    configDir: CODECALC_HOME,
    repoRoot
  };
  config._meta = { configPath };
  return config;
}

module.exports = {
  CODECALC_HOME,
  DEFAULT_CONFIG,
  getRepoRoot,
  loadConfig,
  mergeTrackConfigs,
  normalizeTrackConfig
};
