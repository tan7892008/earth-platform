import { isAtlasImaKind } from './contract.ts';
import type { AtlasDataProvider, AtlasLocale, AtlasNode, AtlasStrunzTreePage, AtlasStrunzTreeQuery } from './contract.ts';
import type { StrunzTreeSegment } from './layout.ts';

export type StrunzTreeGroup = { id: string; parentId: string };
export type StrunzTreeSelection = { id: string; via: string[]; group?: StrunzTreeGroup };
export type StrunzTreeEntry = StrunzTreeSegment & { location: StrunzTreeSelection };
export type StrunzTreeDisplay = {
  page: AtlasStrunzTreePage;
  trail: StrunzTreeEntry[];
  children: StrunzTreeEntry[];
  segments: StrunzTreeEntry[];
  routes: Map<string, StrunzTreeSelection>;
};

const recordKinds = new Set(['mineral', 'variety', 'pending']);
const classifications = new Set(['class', 'division', 'subdivision']);
const empty: AtlasStrunzTreePage = { items: [], total: 0, nextOffset: null, offset: 0 };

function treeEntry(node: AtlasNode, parent?: StrunzTreeEntry): StrunzTreeEntry {
  const ancestors = parent?.location.via || [];
  const contextualGroup = isAtlasImaKind(node.kind);
  const group = contextualGroup ? { id: node.id, parentId: ancestors.at(-1)! } : parent?.location.group;
  const via = contextualGroup ? ancestors : [...ancestors, node.id];
  const key = (parent ? parent.key + '/' : '') + node.id;
  return { key, parentKey: parent?.key ?? null, depth: parent ? parent.depth + 1 : 0, node,
    location: { id: node.id, via, ...(group ? { group } : {}) } };
}

export async function loadStrunzTree(
  provider: AtlasDataProvider, locale: AtlasLocale, path: AtlasNode[], id: string | null,
  group: StrunzTreeGroup | undefined, offset: number, signal: AbortSignal,
): Promise<StrunzTreeDisplay> {
  const read = (query: AtlasStrunzTreeQuery) => provider.getStrunzTreeChildren!(locale, query, signal);
  const tail = path.at(-1);
  const openGroup = group && id === group.id && tail?.id === group.parentId ? group : undefined;
  const rootsRequest = read({ parentId: null });

  async function contextualGroup(): Promise<AtlasNode | undefined> {
    const firstRecord = path.findIndex(node => recordKinds.has(node.kind));
    const parent = path[firstRecord - 1];
    const child = path[firstRecord];
    if (!parent || !child || !classifications.has(parent.kind)) return;
    if (group?.parentId === parent.id) {
      const known = await read({ parentId: parent.id, groupId: group.id, aroundId: child.id });
      if (known?.items.some(node => node.id === child.id)) return known.group;
    }
    return (await read({ parentId: parent.id, aroundId: child.id }))?.group;
  }

  const pageRequest = openGroup ? read({ parentId: openGroup.parentId, groupId: openGroup.id, offset })
    : !tail ? rootsRequest
      : tail.childCount > 0 ? read({ parentId: tail.id, offset }) : Promise.resolve(empty);
  const [roots, page, memberGroup] = await Promise.all([rootsRequest, pageRequest, openGroup ? undefined : contextualGroup()]);
  if (!roots || !page || openGroup && !page.group) throw new Error('Strunz tree branch unavailable');

  const rootBranches = roots.items.filter(node => node.kind === 'class').map(node => treeEntry(node));
  const trail: StrunzTreeEntry[] = [];
  for (const node of path) {
    const previous = trail.at(-1);
    if (memberGroup && previous && classifications.has(previous.node.kind) && recordKinds.has(node.kind)) {
      trail.push(treeEntry(memberGroup, previous));
    }
    trail.push(treeEntry(node, trail.at(-1)));
  }
  if (openGroup && page.group) trail.push(treeEntry(page.group, trail.at(-1)));
  const current = trail.at(-1);
  const children = page.items.map(node => treeEntry(node, current));
  const unique = new Map([...rootBranches, ...trail, ...(tail ? children : [])].map(segment => [segment.key, segment]));
  const routes = new Map([...unique].map(([key, segment]) => [key, segment.location]));
  return { page, trail, children, segments: [...unique.values()], routes };
}
