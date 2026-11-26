import { atlasImaCoverageLimit, atlasName, isAtlasImaKind } from '../packages/atlas3d/src/contract.ts';
import type {
  AtlasDataProvider, AtlasImaGroup, AtlasImaKind, AtlasKind, AtlasLocale, AtlasNames,
} from '../packages/atlas3d/src/contract.ts';
import { normalizeSearchTerm, searchRank } from './search-terms.ts';

type SourceGroup = { id: string; kind: AtlasKind | 'system'; names: AtlasNames; parents: readonly string[] };
type SourceMember = { id: string; groupIds: readonly string[] };
type AddressParents = ReadonlyMap<string, readonly (string | null)[]>;

const kindOrder: Record<AtlasImaKind, number> = { supergroup: 0, family: 1, group: 2, subgroup: 3 };

function visitAddress(start: string, parents: AddressParents) {
  const visited = new Set<string>();
  const remaining: (string | null)[] = [start];
  while (remaining.length) {
    const id = remaining.pop();
    if (!id || visited.has(id) || !parents.has(id)) continue;
    visited.add(id);
    for (const parent of parents.get(id)!) remaining.push(parent);
  }
  return visited;
}

export function createImaOverlay(
  nodes: readonly SourceGroup[], records: readonly SourceMember[], strunzParents: AddressParents,
  terms: ReadonlyMap<string, readonly string[]>,
): Pick<AtlasDataProvider, 'searchImaGroups' | 'getImaCoverage'> {
  const groups = new Map(nodes.flatMap(node => isAtlasImaKind(node.kind) ? [[node.id, { ...node, kind: node.kind }] as const] : []));
  const groupParents = new Map([...groups].map(([id, group]) => [id, group.parents]));
  const groupMembers = new Map<string, Set<string>>();
  const memberGroups = new Map<string, Set<string>>();
  const ancestorCache = new Map<string, Set<string>>();
  for (const record of records) {
    const memberships = new Set<string>();
    for (const id of record.groupIds) {
      let ancestors = ancestorCache.get(id);
      if (!ancestors) {
        ancestors = visitAddress(id, groupParents);
        ancestorCache.set(id, ancestors);
      }
      for (const groupId of ancestors) memberships.add(groupId);
    }
    if (memberships.size === 0) continue;
    memberGroups.set(record.id, memberships);
    for (const groupId of memberships) {
      const members = groupMembers.get(groupId);
      if (members) members.add(record.id);
      else groupMembers.set(groupId, new Set([record.id]));
    }
  }

  function groupSummary(id: string, locale: AtlasLocale): AtlasImaGroup {
    const group = groups.get(id)!;
    return { id, kind: group.kind, name: atlasName(group.names, locale), memberCount: groupMembers.get(id)?.size || 0 };
  }

  const coverageCache = new Map<string, Map<string, number>>();
  function countsFor(groupId: string) {
    const cached = coverageCache.get(groupId);
    if (cached) {
      coverageCache.delete(groupId);
      coverageCache.set(groupId, cached);
      return cached;
    }
    const counts = new Map<string, number>();
    for (const id of groupMembers.get(groupId) || []) {
      for (const ancestor of visitAddress(id, strunzParents)) {
        counts.set(ancestor, (counts.get(ancestor) || 0) + 1);
      }
    }
    coverageCache.set(groupId, counts);
    if (coverageCache.size > 8) coverageCache.delete(coverageCache.keys().next().value!);
    return counts;
  }

  return {
    async searchImaGroups(locale, query, signal) {
      signal.throwIfAborted();
      const wanted = normalizeSearchTerm(query);
      if (wanted.length > 160) return [];
      const fromMember = new Map<string, number>();
      if (wanted) {
        for (const [recordId, memberships] of memberGroups) {
          const rank = searchRank(terms.get(recordId) || [], wanted);
          if (rank > 1) continue;
          for (const groupId of memberships) {
            fromMember.set(groupId, Math.min(fromMember.get(groupId) ?? Infinity, 3 + rank));
          }
        }
      }
      const matches: { group: AtlasImaGroup; rank: number }[] = [];
      for (const id of groups.keys()) {
        const group = groupSummary(id, locale);
        const direct = searchRank(terms.get(id) || [], wanted);
        const rank = wanted ? direct === 3 ? fromMember.get(id) : direct : group.memberCount ? 0 : undefined;
        if (rank !== undefined) matches.push({ group, rank });
      }
      const collator = new Intl.Collator(locale);
      return matches.sort((a, b) => a.rank - b.rank
        || kindOrder[a.group.kind] - kindOrder[b.group.kind]
        || b.group.memberCount - a.group.memberCount
        || collator.compare(a.group.name, b.group.name) || a.group.id.localeCompare(b.group.id, 'en'))
        .slice(0, 8).map(({ group }) => group);
    },
    async getImaCoverage(locale, groupId, visibleIds, signal) {
      signal.throwIfAborted();
      if (visibleIds.length > atlasImaCoverageLimit) throw new RangeError('Too many Atlas coverage cells');
      if (!groups.has(groupId)) return null;
      const counts = visibleIds.length ? countsFor(groupId) : undefined;
      const members = groupMembers.get(groupId);
      return {
        group: groupSummary(groupId, locale),
        entries: [...new Set(visibleIds)].flatMap(id => {
          const count = counts?.get(id);
          return count ? [{ id, count, member: members?.has(id) || false }] : [];
        }),
      };
    },
  };
}
