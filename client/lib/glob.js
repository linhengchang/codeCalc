'use strict';

function globToRegExp(pattern) {
  if (pattern === '**') return /^.*$/;

  let source = pattern
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '__DOUBLE_STAR__')
    .replace(/\*/g, '[^/]*')
    .replace(/__DOUBLE_STAR__/g, '.*');

  if (pattern.startsWith('**/')) {
    source = '(?:.*\\/)?' + source.slice(4);
  }

  return new RegExp(`^${source}$`);
}

function matchGlob(pattern, filePath) {
  return globToRegExp(pattern).test(filePath);
}

function shouldTrackFile(filePath, trackConfig) {
  const config = trackConfig || { include: ['**'], exclude: [] };
  for (const pattern of config.exclude || []) {
    if (matchGlob(pattern, filePath)) return false;
  }

  const include = config.include || ['**'];
  if (include.length === 0) return true;
  if (include.length === 1 && include[0] === '**') return true;

  return include.some((pattern) => matchGlob(pattern, filePath));
}

module.exports = {
  matchGlob,
  shouldTrackFile
};
