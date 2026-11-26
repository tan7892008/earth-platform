export function normalizeSearchTerm(value: string) {
  return value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '').replaceAll('ß', 'ss').trim();
}

export function searchRank(terms: readonly string[], query: string) {
  let rank = 3;
  for (const term of terms) {
    if (term === query) return 0;
    if (term.startsWith(query)) rank = 1;
    else if (rank > 1 && term.includes(query)) rank = 2;
  }
  return rank;
}
