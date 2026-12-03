export interface PronunciationEntry {
  original_text: string;
  pronunciation: string;
  source: 'user' | 'verified' | 'inferred' | 'unconfirmed';
  dialogue_id?: string;
}

const digits = '零一二三四五六七八九';
function cardinal(value: string) {
  const [whole, fraction] = value.split('.');
  let spoken = '';
  for (const [index, digit] of Array.from(whole).entries()) {
    if (digit === '0') {
      if (spoken && !spoken.endsWith('零')) spoken += '零';
    } else spoken += digits[Number(digit)] + '千百十个'[4 - whole.length + index].replace('个', '');
  }
  spoken = spoken.replace(/零$/, '').replace(/^一十/, '十') || '零';
  return fraction ? spoken + '点' + Array.from(fraction).map(digit => digits[Number(digit)]).join('') : spoken;
}

/** Offer only unambiguous common quantities; IDs, phone numbers and brand names stay literal. */
export function mandarinNumberHints(text: string) {
  return [...new Set([...text.matchAll(/(?<![A-Za-z0-9.])((?:0|[1-9]\d{0,3})(?:\.\d{1,3})?)(年|元|秒|分钟|摄氏度|毫升|公里|米|%)(?![A-Za-z0-9])/g)]
    .filter(([, value, unit]) => unit !== '年' || /^\d{4}$/.test(value))
    .map(([original, value, unit]) => {
      const spoken = unit === '年' ? Array.from(value).map(digit => digits[Number(digit)]).join('') + '年'
        : unit === '%' ? '百分之' + cardinal(value) : cardinal(value) + unit;
      return `${original}读作${spoken}`;
    }))];
}

function rank(entry: PronunciationEntry) {
  return entry.source === 'user' ? 2 : entry.source === 'verified' ? 1 : 0;
}

/** Unknown candidates remain in project data and never enter the executable prompt. */
export function pronunciationHints(entries: PronunciationEntry[], id: string, text: string) {
  const selected = new Map<string, PronunciationEntry>();
  for (const item of entries) {
    if (!rank(item) || item.dialogue_id && item.dialogue_id !== id || !text.includes(item.original_text)) continue;
    const previous = selected.get(item.original_text);
    if (previous && rank(previous) === rank(item) && Boolean(previous.dialogue_id) === Boolean(item.dialogue_id) &&
        previous.pronunciation !== item.pronunciation) throw Error('AUDIO_PRONUNCIATION_CONFLICT:' + id + ':' + item.original_text);
    if (!previous || rank(item) > rank(previous) || rank(item) === rank(previous) && item.dialogue_id)
      selected.set(item.original_text, item);
  }
  return [...selected.values()].map(item => `${item.original_text}读音为${item.pronunciation}`);
}
