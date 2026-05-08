'use strict';

function escapeRegExp(value) {
  return value.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
}

function segmentToRegExp(segment) {
  const source = escapeRegExp(segment).replace(/\*/g, '[^/]*');
  return new RegExp(`^${source}$`);
}

function splitSegments(value) {
  return String(value || '')
    .replace(/\\/g, '/')
    .split('/')
    .filter(Boolean);
}

function matchSegments(patternSegments, pathSegments, patternIndex, pathIndex) {
  if (patternIndex >= patternSegments.length) {
    return pathIndex >= pathSegments.length;
  }

  const patternSegment = patternSegments[patternIndex];
  if (patternSegment === '**') {
    if (patternIndex === patternSegments.length - 1) return true;
    for (let nextPathIndex = pathIndex; nextPathIndex <= pathSegments.length; nextPathIndex += 1) {
      if (matchSegments(patternSegments, pathSegments, patternIndex + 1, nextPathIndex)) {
        return true;
      }
    }
    return false;
  }

  if (pathIndex >= pathSegments.length) return false;
  if (!segmentToRegExp(patternSegment).test(pathSegments[pathIndex])) return false;
  return matchSegments(patternSegments, pathSegments, patternIndex + 1, pathIndex + 1);
}

function matchGlob(pattern, filePath) {
  const patternSegments = splitSegments(pattern);
  const pathSegments = splitSegments(filePath);
  return matchSegments(patternSegments, pathSegments, 0, 0);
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
