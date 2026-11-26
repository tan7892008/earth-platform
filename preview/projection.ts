import { z } from 'zod';
import { atlasName, isAtlasImaKind } from '../packages/atlas3d/src/contract.ts';
import type {
  AtlasContext, AtlasDataProvider, AtlasDetail, AtlasHit, AtlasKind, AtlasLayer, AtlasNode,
  AtlasPage, AtlasRelation,
  AtlasStrunzTreePage,
} from '../packages/atlas3d/src/contract.ts';
import { createImaOverlay } from './ima-overlay.ts';
import { normalizeSearchTerm, searchRank } from './search-terms.ts';

const unplacedId = '@unplaced';
const pageSize = 36;
const treePageSize = 12;
const id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/);
const text = z.string().min(1).max(500);
const names = z.object({ de: text, ru: text.optional(), en: text.optional() });
const ids = z.array(id).max(128);
const nodeSchema = z.object({
  id, names, code: text.optional(), parents: ids, relationType: text.optional(),
  kind: z.enum(['class', 'division', 'subdivision', 'family', 'supergroup', 'group', 'subgroup', 'system']),
  properties: z.object({ originalName: text.optional() }).optional(),
});
const recordSchema = z.object({
  id, slug: id, names, kind: z.enum(['mineral', 'variety']), baseIds: ids,
  strunzIds: ids, groupIds: ids, systemIds: ids, strunzCode: text.optional(),
  aliases: z.array(text).max(40).optional(), formula: text.optional(),
});
const pendingSchema = z.object({
  id, slug: id, names, nodeIds: ids, baseIds: ids, reviewState: z.enum(['pending', 'in-review', 'deferred']),
});
const projectionSchema = z.object({
  schemaVersion: z.literal(1), generatedAt: z.iso.datetime({ offset: true }), sourceRevision: text.optional(),
  nodes: z.array(nodeSchema).max(40_000),
  minerals: z.array(recordSchema).max(60_000),
  pending: z.array(pendingSchema).max(60_000).default([]),
});

type SourceNode = z.infer<typeof nodeSchema>;
type SourceRecord = z.infer<typeof recordSchema> | (z.infer<typeof pendingSchema> & { kind: 'pending' });
type DisplayEntry = Omit<SourceNode, 'kind'> & { kind: Exclude<AtlasKind, 'mineral' | 'variety' | 'pending'> } | SourceRecord;
type LayerIndex = { entries: Map<string, DisplayEntry>; parents: Map<string, (string | null)[]>; children: Map<string | null, string[]>; };

const layers: AtlasLayer[] = [
  { id: 'strunz', names: { de: 'Strunz–Mindat 2026' } },
  { id: 'ima', names: { ru: 'Группы IMA', de: 'IMA-Gruppen', en: 'IMA groups' } },
];
const strunzKinds = new Set(['class', 'division', 'subdivision']);
const naturalOrder = new Intl.Collator('en', { numeric: true });

export interface ProjectionOptions {
  siteOrigin?: URL;
  resolveMedia?: (record: SourceRecord, signal: AbortSignal) => Promise<Pick<AtlasDetail, 'photo' | 'crystal'>>;
}

function checkAcyclic(parents: LayerIndex['parents'], children: LayerIndex['children']) {
  const unvisited = new Map([...parents].map(([key, refs]) => [key, refs.filter(ref => ref !== null).length]));
  const queue = [...children.get(null) || []];
  for (let index = 0; index < queue.length; index++) {
    for (const child of children.get(queue[index]!) || []) {
      const remaining = (unvisited.get(child) ?? 0) - 1;
      unvisited.set(child, remaining);
      if (remaining === 0) queue.push(child);
    }
  }
  if (queue.length !== parents.size) throw new Error('Atlas projection contains a navigation cycle');
}

function indexLayer(nodes: SourceNode[], records: SourceRecord[], layer: string): LayerIndex {
  const entries = new Map<string, DisplayEntry>();
  const parents: LayerIndex['parents'] = new Map();
  const children: LayerIndex['children'] = new Map();
  const nodeIds = new Set(nodes.map(node => node.id));
  const recordIds = new Set(records.map(record => record.id));
  const put = (entry: DisplayEntry, refs: string[]) => {
    entries.set(entry.id, entry);
    const direct = refs.length ? refs : [null];
    parents.set(entry.id, direct);
    for (const ref of direct) {
      const branch = children.get(ref);
      if (branch) branch.push(entry.id);
      else children.set(ref, [entry.id]);
    }
  };
  for (const node of nodes) {
    if (node.kind === 'system') continue;
    if (node.parents.some(ref => !nodeIds.has(ref))) throw new Error('Atlas projection contains an invalid taxonomic parent');
    put({ ...node, kind: node.kind }, [...new Set(node.parents)].sort());
  }
  checkAcyclic(parents, children);

  const ancestorCache = new Map<string, Set<string>>();
  function ancestors(ref: string) {
    const cached = ancestorCache.get(ref);
    if (cached) return cached;
    const seen = new Set<string>();
    const remaining = [...parents.get(ref) || []];
    while (remaining.length) {
      const current = remaining.pop();
      if (!current || seen.has(current)) continue;
      seen.add(current);
      remaining.push(...parents.get(current) || []);
    }
    ancestorCache.set(ref, seen);
    return seen;
  }

  for (const record of records) {
    const links = record.kind === 'pending' ? record.nodeIds : layer === 'strunz' ? record.strunzIds : record.groupIds;
    const allowed = [...new Set(links.filter(ref => nodeIds.has(ref)))].sort();
    // In the canvas an address shows the most precise published anchor in each branch.
    const anchors = allowed.filter(ref => !allowed.some(other => other !== ref && ancestors(other).has(ref)));
    if (record.baseIds.some(ref => !recordIds.has(ref))) throw new Error('Atlas projection contains an invalid base record');
    const refs = [...new Set([...record.baseIds].sort().concat(anchors))];
    put(record, refs.length ? refs : [unplacedId]);
  }
  if (children.has(unplacedId)) {
    put({ id: unplacedId, kind: 'unplaced', names: { ru: 'Без позиции', de: 'Ohne Zuordnung', en: 'Unplaced' }, parents: [] }, []);
  }
  checkAcyclic(parents, children);
  for (const branch of children.values()) {
    branch.sort((a, b) => {
      if (a === unplacedId || b === unplacedId) return a === unplacedId ? 1 : -1;
      const left = entries.get(a)!;
      const right = entries.get(b)!;
      return left.kind === 'class' && right.kind === 'class'
        ? naturalOrder.compare(left.code || a, right.code || b) || a.localeCompare(b, 'en')
        : a.localeCompare(b, 'en');
    });
  }
  return { entries, parents, children };
}

function windowOf<T, U>(items: readonly T[], offset: number, summarize: (item: T, index: number) => U): AtlasPage<U> {
  const start = Number.isSafeInteger(offset) && offset >= 0 ? offset : 0;
  const end = start + pageSize;
  return {
    items: items.slice(start, end).map((item, index) => summarize(item, start + index)),
    total: items.length,
    nextOffset: items.length > end ? end : null,
  };
}

function searchTerms(entry: DisplayEntry) {
  const aliases = 'strunzIds' in entry ? entry.aliases || [] : [];
  const code = 'parents' in entry ? entry.code : 'strunzCode' in entry ? entry.strunzCode : undefined;
  const original = 'properties' in entry ? entry.properties?.originalName : undefined;
  return [...new Set([...Object.values(entry.names), ...aliases, code, original].flatMap(value => value ? [normalizeSearchTerm(value)] : []))];
}

function entryHit(entry: DisplayEntry, context: AtlasContext): AtlasHit {
  const code = 'parents' in entry ? entry.code : context.layer === 'strunz' && 'strunzCode' in entry ? entry.strunzCode : undefined;
  return { id: entry.id, kind: entry.kind, name: atlasName(entry.names, context.locale), ...(code ? { code } : {}) };
}

function summary(index: LayerIndex, context: AtlasContext, key: string, branch: string[], slot: number): AtlasNode {
  return { ...entryHit(index.entries.get(key)!, context), slot, siblings: branch.length, childCount: index.children.get(key)?.length || 0 };
}

function createStrunzTree(strunz: LayerIndex, ima: LayerIndex): NonNullable<AtlasDataProvider['getStrunzTreeChildren']> {
  type Branch = { children: string[]; groups: Map<string, string[]>; groupFor: Map<string, string> };
  const cache = new Map<string | null, Branch>();
  function partition(parentId: string | null): Branch {
    const plain = strunz.children.get(parentId) || [];
    if (!parentId || !strunzKinds.has(strunz.entries.get(parentId)?.kind || '')) {
      return { children: plain, groups: new Map(), groupFor: new Map() };
    }
    const cached = cache.get(parentId);
    if (cached) return cached;
    const groups = new Map<string, string[]>();
    const groupFor = new Map<string, string>();
    const nodes: string[] = [];
    const ungrouped: string[] = [];
    for (const id of plain) {
      const entry = strunz.entries.get(id)!;
      if (strunzKinds.has(entry.kind)) { nodes.push(id); continue; }
      const publishedGroups = 'groupIds' in entry
        ? ima.parents.get(id)?.filter((key): key is string => Boolean(key && isAtlasImaKind(ima.entries.get(key)!.kind))) || []
        : [];
      if (!publishedGroups.length) { ungrouped.push(id); continue; }
      groupFor.set(id, publishedGroups[0]!);
      for (const key of publishedGroups) {
        const members = groups.get(key);
        if (members) members.push(id);
        else groups.set(key, [id]);
      }
    }
    const orderedGroups = [...groups.keys()].sort((a, b) =>
      naturalOrder.compare(ima.entries.get(a)!.names.de || '', ima.entries.get(b)!.names.de || '') || a.localeCompare(b, 'en'));
    const result = { children: [...nodes, ...orderedGroups, ...ungrouped], groups, groupFor };
    cache.set(parentId, result);
    return result;
  }

  return async (locale, query, signal): Promise<AtlasStrunzTreePage | null> => {
    signal.throwIfAborted();
    const { parentId, groupId, aroundId } = query;
    if (parentId && !strunz.entries.has(parentId)) return null;
    const branch = partition(parentId);
    const children = groupId ? branch.groups.get(groupId) : branch.children;
    if (!children) return null;
    const context = { layer: 'strunz', locale };
    const chosenGroup = groupId || (aroundId ? branch.groupFor.get(aroundId) : undefined);
    const target = groupId ? aroundId : chosenGroup || aroundId;
    const aroundSlot = target ? children.indexOf(target) : -1;
    const requested = query.offset ?? 0;
    const offset = aroundSlot >= 0 ? Math.floor(aroundSlot / treePageSize) * treePageSize
      : Number.isSafeInteger(requested) && requested >= 0 ? requested : 0;
    const end = offset + treePageSize;
    function groupNode(id: string, slot: number): AtlasNode {
      return {
        ...entryHit(ima.entries.get(id)!, { layer: 'ima', locale }),
        childCount: branch.groups.get(id)!.length, slot, siblings: branch.children.length,
      };
    }
    return {
      items: children.slice(offset, end).map((id, index) => branch.groups.has(id)
        ? groupNode(id, offset + index) : summary(strunz, context, id, children, offset + index)),
      offset, total: children.length, nextOffset: children.length > end ? end : null,
      ...(chosenGroup ? { group: groupNode(chosenGroup, branch.children.indexOf(chosenGroup)) } : {}),
    };
  };
}

const structures = new Set(['Polymorphiebeziehung', 'isostrukturelle Beziehung', 'Isotypiereihe', 'Strukturtyp', 'Topologiegruppe']);
function relationCategory(type: string): AtlasRelation['category'] {
  if (type === 'Mischkristall-/Solid-Solution-Serie') return 'chemical';
  return structures.has(type) ? 'structural' : 'other';
}

export function createProjectionProvider(input: unknown, options: ProjectionOptions = {}): AtlasDataProvider {
  const data = projectionSchema.parse(input);
  const records: SourceRecord[] = [...data.minerals, ...data.pending.map(record => ({ ...record, kind: 'pending' as const }))];
  const allIds = [...data.nodes, ...records].map(entry => entry.id);
  if (new Set(allIds).size !== allIds.length || new Set(records.map(record => record.slug)).size !== records.length) {
    throw new Error('Atlas projection contains duplicate identities');
  }
  const indexes = new Map(layers.map(layer => {
    const nodes = data.nodes.filter(node => node.kind !== 'system' && strunzKinds.has(node.kind) === (layer.id === 'strunz'));
    return [layer.id, indexLayer(nodes, records, layer.id)];
  }));
  const overview = {
    layers, revision: data.sourceRevision ?? data.generatedAt,
    mineralCount: data.minerals.filter(record => record.kind === 'mineral').length,
    varietyCount: data.minerals.filter(record => record.kind === 'variety').length,
    pendingCount: data.pending.length,
  };
  const terms = new Map([...indexes.values()].flatMap(index => [...index.entries.values()].map(entry => [entry.id, searchTerms(entry)])));
  const systems = new Map(data.nodes.filter(node => node.kind === 'system' && node.relationType).map(node => [node.id, node]));
  const memberIds = new Map<string, string[]>();
  const systemIds = new Map<string, string[]>();
  for (const record of data.minerals) {
    const existing = [...new Set(record.systemIds.filter(ref => systems.has(ref)))].sort();
    systemIds.set(record.id, existing);
    for (const ref of existing) {
      const members = memberIds.get(ref);
      if (members) members.push(record.id);
      else memberIds.set(ref, [record.id]);
    }
  }
  for (const members of memberIds.values()) members.sort();

  function indexFor(context: AtlasContext, signal: AbortSignal) {
    signal.throwIfAborted();
    const index = indexes.get(context.layer);
    if (!index) throw new RangeError('Unknown Atlas classification');
    return index;
  }

  return {
    ...createImaOverlay(data.nodes, data.minerals, indexes.get('strunz')!.parents, terms),
    getStrunzTreeChildren: createStrunzTree(indexes.get('strunz')!, indexes.get('ima')!),
    async getOverview(_locale, signal) {
      signal.throwIfAborted();
      return overview;
    },
    async getChildren(context, parentId, offset, signal) {
      const index = indexFor(context, signal);
      const branch = index.children.get(parentId) || [];
      return windowOf(branch, offset, (key, slot) => summary(index, context, key, branch, slot));
    },
    async locate(context, key, signal, preferredPath) {
      const index = indexFor(context, signal);
      if (!index.entries.has(key)) return null;
      if (preferredPath?.at(-1) === key) {
        let parent: string | null = null;
        const path: AtlasNode[] = [];
        for (const entry of preferredPath) {
          const siblings: string[] = index.children.get(parent) || [];
          const slot = siblings.indexOf(entry);
          if (slot < 0) break;
          path.push(summary(index, context, entry, siblings, slot));
          parent = entry;
        }
        if (path.length === preferredPath.length) return path;
      }
      const path: AtlasNode[] = [];
      let current: string | null = key;
      while (current !== null) {
        const parent: string | null = index.parents.get(current)?.[0] ?? null;
        const branch = index.children.get(parent)!;
        path.push(summary(index, context, current, branch, branch.indexOf(current)));
        current = parent;
      }
      return path.reverse();
    },
    async search(context, query, signal) {
      const index = indexFor(context, signal);
      const wanted = normalizeSearchTerm(query);
      if (!wanted || wanted.length > 160) return [];
      const matches: { hit: AtlasHit; rank: number }[] = [];
      for (const entry of index.entries.values()) {
        if (entry.kind === 'unplaced') continue;
        const rank = searchRank(terms.get(entry.id) || [], wanted);
        if (rank === 3) continue;
        matches.push({ hit: entryHit(entry, context), rank });
      }
      const collator = new Intl.Collator(context.locale);
      return matches.sort((a, b) => a.rank - b.rank || collator.compare(a.hit.name, b.hit.name) || a.hit.id.localeCompare(b.hit.id, 'en'))
        .slice(0, 8).map(match => match.hit);
    },
    async getDetail(context, key, signal) {
      const entry = indexFor(context, signal).entries.get(key);
      if (!entry) return null;
      if (entry.kind === 'unplaced') return {};
      const route = 'slug' in entry ? 'minerals/' + entry.slug
        : strunzKinds.has(entry.kind) ? 'systematics/' + (entry.kind === 'class' && entry.code ? encodeURIComponent(entry.code) : entry.id)
          : 'groups/' + entry.id;
      const profileUrl = options.siteOrigin ? new URL('/' + context.locale + '/' + route, options.siteOrigin).href : undefined;
      const detail: AtlasDetail = profileUrl ? { profileUrl } : {};
      if ('reviewState' in entry) detail.reviewState = entry.reviewState;
      if ('formula' in entry && entry.formula) detail.formula = entry.formula;
      if ('slug' in entry && options.resolveMedia) Object.assign(detail, await options.resolveMedia(entry, signal));
      return detail;
    },
    async getRelations(context, key, offset, signal) {
      indexFor(context, signal);
      return windowOf(systemIds.get(key) || [], offset, ref => {
        const system = systems.get(ref)!;
        const type = system.relationType!;
        return { id: ref, name: atlasName(system.names, context.locale), type, category: relationCategory(type), memberCount: memberIds.get(ref)?.length || 0 };
      });
    },
    async getRelationMembers(context, key, systemId, offset, signal) {
      const index = indexFor(context, signal);
      const members = systemIds.get(key)?.includes(systemId) ? memberIds.get(systemId)!.filter(ref => ref !== key) : [];
      return windowOf(members, offset, ref => entryHit(index.entries.get(ref)!, context));
    },
  };
}
