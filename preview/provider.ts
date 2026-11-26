import type {
  AtlasContext, AtlasDataProvider, AtlasDetail, AtlasHit, AtlasImaCoverage, AtlasImaGroup, AtlasNode, AtlasOverview, AtlasPage, AtlasRelation,
  AtlasStrunzTreePage,
} from '@mineralia/atlas3d/contract';

type Query = Record<string, string | number | null | undefined>;

async function request<T>(operation: string, parameters: Query, signal: AbortSignal): Promise<T> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(parameters)) {
    if (value !== null && value !== undefined) query.set(key, String(value));
  }
  const response = await fetch('/api/mineralia-atlas/v1/' + operation + '?' + query, { signal });
  if (!response.ok) throw new Error('Atlas request failed: ' + response.status);
  return await response.json() as T;
}

const args = ({ locale, layer }: AtlasContext) => ({ locale, layer });
export const previewProvider: AtlasDataProvider = {
  getOverview: (locale, signal) => request<AtlasOverview>('overview', { locale }, signal),
  getChildren: (context, parent, offset, signal) => request<AtlasPage<AtlasNode>>('children', { ...args(context), parent, offset }, signal),
  locate: (context, id, signal, path) => request<AtlasNode[] | null>('locate', { ...args(context), id, path: path?.join('/') }, signal),
  search: (context, q, signal) => request<AtlasHit[]>('search', { ...args(context), q }, signal),
  getDetail: (context, id, signal) => request<AtlasDetail | null>('detail', { ...args(context), id }, signal),
  getRelations: (context, id, offset, signal) => request<AtlasPage<AtlasRelation>>('relations', { ...args(context), id, offset }, signal),
  getRelationMembers: (context, id, system, offset, signal) => request<AtlasPage<AtlasHit>>('members', { ...args(context), id, system, offset }, signal),
  searchImaGroups: (locale, q, signal) => request<AtlasImaGroup[]>('ima-groups', { locale, q }, signal),
  getImaCoverage: (locale, group, visible, signal) => request<AtlasImaCoverage | null>('ima-coverage', {
    locale, group, nodes: visible.length ? visible.join('/') : undefined,
  }, signal),
  getStrunzTreeChildren: (locale, query, signal) => request<AtlasStrunzTreePage | null>('strunz-tree', {
    locale, parent: query.parentId, group: query.groupId, around: query.aroundId, offset: query.offset,
  }, signal),
};
