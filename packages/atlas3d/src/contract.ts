export const atlasLocales = ['ru', 'de', 'en'] as const;
export const atlasModes = ['map', 'globe', 'tree', 'universe'] as const;
export const atlasImaKinds = ['family', 'supergroup', 'group', 'subgroup'] as const;
export const atlasImaCoverageLimit = 50;

export type AtlasLocale = typeof atlasLocales[number];
export type AtlasMode = typeof atlasModes[number];
export type AtlasImaKind = typeof atlasImaKinds[number];
export type AtlasNames = Partial<Record<AtlasLocale, string>>;
export type AtlasKind =
  | 'class' | 'division' | 'subdivision' | AtlasImaKind
  | 'mineral' | 'variety' | 'pending' | 'unplaced';
export type AtlasReviewState = 'pending' | 'in-review' | 'deferred';

export interface AtlasLayer {
  id: string;
  names: AtlasNames;
}

export interface AtlasContext {
  locale: AtlasLocale;
  layer: string;
}

export interface AtlasOverview {
  layers: AtlasLayer[];
  revision: string;
  mineralCount: number;
  varietyCount: number;
  pendingCount: number;
}

export interface AtlasHit {
  id: string;
  name: string;
  kind: AtlasKind;
  code?: string;
}

export interface AtlasNode extends AtlasHit {
  /** Zero-based position in an entire sibling list, including unloaded pages. */
  slot: number;
  siblings: number;
  childCount: number;
}

export interface AtlasPage<T> {
  items: T[];
  total: number;
  nextOffset: number | null;
}

export interface AtlasPhoto {
  src: string;
  alt: string;
  credit: string;
}

export interface AtlasCrystal {
  viewerUrl: string;
  cifUrl?: string;
  baseMineralName?: string;
  scientificReview?: boolean;
}

export interface AtlasDetail {
  formula?: string;
  reviewState?: AtlasReviewState;
  profileUrl?: string;
  photo?: AtlasPhoto;
  crystal?: AtlasCrystal;
}

export interface AtlasRelation {
  id: string;
  name: string;
  type: string;
  category: 'chemical' | 'structural' | 'other';
  memberCount: number;
}

export interface AtlasImaGroup extends AtlasHit {
  kind: AtlasImaKind;
  memberCount: number;
}

export interface AtlasImaCount {
  id: string;
  /** Unique members reached through this node's Strunz navigation routes. */
  count: number;
  /** This record itself has an explicit membership or belongs to a subgroup. */
  member: boolean;
}

export interface AtlasImaCoverage {
  group: AtlasImaGroup;
  /** Positive counts only, restricted to requested node IDs. */
  entries: AtlasImaCount[];
}

export interface AtlasStrunzTreeQuery {
  parentId: string | null;
  groupId?: string;
  aroundId?: string;
  offset?: number;
}

export interface AtlasStrunzTreePage extends AtlasPage<AtlasNode> {
  offset: number;
  /** The scoped IMA node, or the group containing the requested record. */
  group?: AtlasNode;
}

export interface AtlasDataProvider {
  getOverview(locale: AtlasLocale, signal: AbortSignal): Promise<AtlasOverview>;
  getChildren(context: AtlasContext, parentId: string | null, offset: number, signal: AbortSignal): Promise<AtlasPage<AtlasNode>>;
  locate(context: AtlasContext, id: string, signal: AbortSignal, preferredPath?: readonly string[]): Promise<AtlasNode[] | null>;
  search(context: AtlasContext, query: string, signal: AbortSignal): Promise<AtlasHit[]>;
  getDetail(context: AtlasContext, id: string, signal: AbortSignal): Promise<AtlasDetail | null>;
  getRelations?(context: AtlasContext, id: string, offset: number, signal: AbortSignal): Promise<AtlasPage<AtlasRelation>>;
  getRelationMembers?(context: AtlasContext, id: string, systemId: string, offset: number, signal: AbortSignal): Promise<AtlasPage<AtlasHit>>;
  searchImaGroups?(locale: AtlasLocale, query: string, signal: AbortSignal): Promise<AtlasImaGroup[]>;
  getImaCoverage?(locale: AtlasLocale, groupId: string, visibleIds: readonly string[], signal: AbortSignal): Promise<AtlasImaCoverage | null>;
  getStrunzTreeChildren?(locale: AtlasLocale, query: AtlasStrunzTreeQuery, signal: AbortSignal): Promise<AtlasStrunzTreePage | null>;
}

export function atlasName(names: AtlasNames, locale: AtlasLocale): string {
  return names[locale] || names.de || names.en || names.ru || '';
}

export function isAtlasImaKind(kind: AtlasKind | 'system'): kind is AtlasImaKind {
  return atlasImaKinds.some(value => value === kind);
}
