/** Public version numbering: major/minor are 0-9; patch is 0-99. */
export function isValidStableVersion(value) {
  return /^(?:[0-9])\.(?:[0-9])\.(?:0|[1-9][0-9]?)$/.test(String(value || ''));
}

export function isValidStableTag(value) {
  const match = /^v(.+)$/.exec(String(value || ''));
  return Boolean(match && isValidStableVersion(match[1]));
}

/** 严格按序进位：第三位逐次加一，到 99 才进第二位；第二位到 9 后才进第一位。 */
export function validateVersionAdvance(next, previous) {
  const target = String(next || ''), current = String(previous || '');
  if (!isValidStableVersion(target) || !isValidStableVersion(current)) throw new Error('版本号必须为 X.Y.Z 正式版');
  const [nmaj, nmin, npat] = target.split('.').map(Number);
  const [pmaj, pmin, ppat] = current.split('.').map(Number);
  if (ppat < 99) {
    if (nmaj === pmaj && nmin === pmin && npat === ppat + 1) return;
    throw new Error(`v${current} 的第三位尚未到 99，下一版只能是 v${pmaj}.${pmin}.${ppat + 1}；不得跳过第三位或升第一、二位`);
  }
  if (pmin < 9) {
    if (nmaj === pmaj && nmin === pmin + 1 && npat === 0) return;
    throw new Error(`v${current} 的第三位已到 99，下一版只能是 v${pmaj}.${pmin + 1}.0；不得跳号`);
  }
  if (pmaj < 9) {
    if (nmaj === pmaj + 1 && nmin === 0 && npat === 0) return;
    throw new Error(`v${current} 已到达当前第二位上限，下一版只能是 v${pmaj + 1}.0.0；不得跳号`);
  }
  throw new Error(`v${current} 已达到当前版本格式上限，需先调整版本格式`);
}
