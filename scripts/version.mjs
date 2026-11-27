/** Public version numbering: major/minor are 0-9; patch is 0-99. */
export function isValidStableVersion(value) {
  return /^(?:[0-9])\.(?:[0-9])\.(?:0|[1-9][0-9]?)$/.test(String(value || ''));
}

export function isValidStableTag(value) {
  const match = /^v(.+)$/.exec(String(value || ''));
  return Boolean(match && isValidStableVersion(match[1]));
}
