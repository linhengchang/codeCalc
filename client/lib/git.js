'use strict';

const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

function git(args, cwd) {
  return execFileSync('git', args, {
    cwd: cwd || process.cwd(),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  }).trimEnd();
}

function safeGit(args, cwd) {
  try {
    return git(args, cwd);
  } catch (error) {
    return '';
  }
}

function getRepoRoot(cwd) {
  return safeGit(['rev-parse', '--show-toplevel'], cwd);
}

function getCurrentBranch(cwd) {
  let branch = safeGit(['rev-parse', '--abbrev-ref', 'HEAD'], cwd);
  if (branch === 'HEAD') {
    branch = safeGit(['rev-parse', '--short', 'HEAD'], cwd);
  }
  return branch || 'unknown';
}

function getAuthorName(cwd) {
  return safeGit(['config', 'user.name'], cwd) || 'unknown';
}

function getAuthorEmail(cwd) {
  return safeGit(['config', 'user.email'], cwd);
}

function getRemoteOrigin(cwd) {
  return safeGit(['remote', 'get-url', 'origin'], cwd);
}

function getProjectName(cwd) {
  const root = getRepoRoot(cwd);
  return root ? path.basename(root) : 'unknown';
}

function getRepoId(cwd) {
  const root = getRepoRoot(cwd);
  const origin = getRemoteOrigin(cwd);
  const raw = origin || root || 'unknown';
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);
}

function getStagedDiff(cwd) {
  return safeGit(['diff', '--cached', '--no-ext-diff', '--unified=3'], cwd);
}

function getHeadCommit(cwd) {
  return safeGit(['rev-parse', 'HEAD'], cwd);
}

module.exports = {
  getAuthorEmail,
  getAuthorName,
  getCurrentBranch,
  getHeadCommit,
  getProjectName,
  getRemoteOrigin,
  getRepoId,
  getRepoRoot,
  getStagedDiff,
  git,
  safeGit
};
