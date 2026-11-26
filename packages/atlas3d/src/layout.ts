import type { AtlasMode, AtlasNode } from './contract.ts';

export type Vec3 = [number, number, number];
export const globeRadius = 4.05;
const goldenAngle = Math.PI * (3 - Math.sqrt(5));

export interface ScenePoint {
  node: AtlasNode;
  position: Vec3;
  role: 'scope' | 'child';
  key?: string;
  treeParent?: string;
  zoomable?: boolean;
  cell?: { width: number; depth: number; height: number };
}

export function sceneKey(point: ScenePoint) {
  return point.key ?? point.node.id;
}

export interface StrunzTreeSegment {
  key: string;
  parentKey: string | null;
  depth: number;
  node: AtlasNode;
}

export interface AtlasLayout {
  points: ScenePoint[];
  lines: [Vec3, Vec3][];
  home?: Vec3;
  mapExtent?: { width: number; depth: number };
  treeExtent?: { width: number; height: number };
}

export function layoutStrunzTree(segments: readonly StrunzTreeSegment[], selected: string | null): AtlasLayout {
  const byParent = new Map<string | null, StrunzTreeSegment[]>();
  for (const segment of segments) {
    const bucket = byParent.get(segment.parentKey);
    if (bucket) bucket.push(segment);
    else byParent.set(segment.parentKey, [segment]);
  }
  const points: ScenePoint[] = [];
  const lines: AtlasLayout['lines'] = [];
  const trunk: Vec3 = [-4.0, 0.2, 0];
  function branch(parent: ScenePoint | null) {
    const siblings = byParent.get(parent ? sceneKey(parent) : null) || [];
    for (const [index, segment] of siblings.entries()) {
      const centreY = parent ? Math.max(-1.35, Math.min(1.35, parent.position[1] * 0.5)) : 0;
      const x = -1.55 + segment.depth * 2.75;
      const y = centreY + ((siblings.length - 1) / 2 - index) * 0.76;
      const z = parent ? segment.depth * 0.24 + (index % 3 - 1) * 0.16 : 0;
      const point: ScenePoint = {
        node: segment.node, key: segment.key, position: [x, y, z],
        treeParent: parent?.node.id || (segment.node.kind === 'class' ? '@tree-root' : undefined),
        role: segment.key === selected && segment.node.childCount > 0 ? 'scope' : 'child',
        zoomable: segment.parentKey === selected || segment.key === selected && segment.node.childCount === 0,
      };
      points.push(point);
      if (parent || segment.node.kind === 'class') lines.push([parent?.position || trunk, point.position]);
      branch(point);
    }
  }
  branch(null);
  const right = Math.max(-1.55, ...points.map(point => point.position[0]));
  const top = Math.max(0, ...points.map(point => point.position[1]));
  const bottom = Math.min(0, ...points.map(point => point.position[1]));
  return {
    points, lines,
    home: [(trunk[0] + right) / 2, (top + bottom) / 2, 0],
    treeExtent: { width: right - trunk[0] + 2.8, height: top - bottom + 1.05 },
  };
}

function mapLayout(scope: AtlasNode[], entries: AtlasNode[]): AtlasLayout {
  const parent = scope.at(-1);
  const columns = Math.min(6, Math.max(1, Math.ceil(Math.sqrt(entries[0]?.siblings || 1))));
  const stepX = 2.05;
  const stepZ = 1.78;
  const rows = entries.map(entry => Math.floor(entry.slot / columns));
  const firstRow = rows.length ? Math.min(...rows) : 0;
  const lastRow = rows.length ? Math.max(...rows) : 0;
  const points: ScenePoint[] = [];
  if (parent) {
    points.push({
      node: parent, role: 'scope', position: [0, 0.4, firstRow * stepZ - 1.9],
      cell: { width: 2.28, depth: 1.2, height: 0.29 },
    });
  }
  const seen = new Set(parent ? [parent.id] : []);
  for (const node of entries) {
    if (seen.has(node.id)) continue;
    seen.add(node.id);
    const height = node.childCount ? 0.24 : 0.12;
    points.push({
      node, role: 'child',
      position: [(node.slot % columns - (columns - 1) / 2) * stepX, height + 0.11, Math.floor(node.slot / columns) * stepZ],
      cell: { width: stepX - 0.16, depth: stepZ - 0.16, height },
    });
  }
  return {
    points,
    lines: [],
    home: [0, 0.14, (firstRow + lastRow) / 2 * stepZ - (parent ? 0.4 : 0)],
    mapExtent: { width: Math.max(columns * stepX, parent ? 2.28 : 0), depth: (lastRow - firstRow + 1) * stepZ + (parent ? 1.9 : 0) },
  };
}

function globeSlot({ slot, siblings }: AtlasNode): Vec3 {
  const angle = slot * goldenAngle + 0.65;
  const radius = globeRadius + 0.23;
  if (siblings <= 13) {
    const spread = 0.88 * Math.sqrt((slot + 0.45) / Math.max(siblings, 1));
    return [radius * spread * Math.cos(angle), radius * spread * Math.sin(angle), radius * Math.sqrt(1 - spread ** 2)];
  }
  const y = 1 - 2 * ((slot * 0.754877666 + 0.5 / siblings) % 1);
  const spread = radius * Math.sqrt(1 - y * y);
  return [spread * Math.cos(angle), radius * y, spread * Math.sin(angle)];
}

function treeSlot({ slot, siblings }: AtlasNode): Vec3 {
  const columns = Math.min(siblings, 13, Math.max(4, Math.ceil(Math.sqrt(siblings))));
  const fraction = (slot % columns + 0.5) / columns;
  const row = (Math.floor(slot / columns) + 0.5) / Math.ceil(siblings / columns);
  return [9.6 * (fraction - 0.5), -0.35 - row * 2.4 + 0.35 * Math.sin(slot * 2.1), 3.5 * (row - 0.4)];
}

function universeSlot({ slot, siblings }: AtlasNode): Vec3 {
  const angle = slot * goldenAngle + 0.75;
  const spread = 1.35 + 3.95 * Math.sqrt((slot + 0.5) / siblings);
  return [spread * Math.cos(angle), 0.61 * spread * Math.sin(angle), 1.35 * Math.sin(slot * 1.4)];
}

export function layoutAtlas(mode: AtlasMode, scope: AtlasNode[], entries: AtlasNode[], focusId: string | null): AtlasLayout {
  if (mode === 'map') return mapLayout(scope, entries);
  const centre: Vec3 = mode === 'globe' ? [0, 0, globeRadius + 0.25] : mode === 'tree' ? [0, 1.9, 0] : [0, 0, 0.65];
  const points: ScenePoint[] = [];
  const lines: AtlasLayout['lines'] = [];
  const scopeNode = scope.at(-1);
  if (scopeNode) points.push({ node: scopeNode, position: centre, role: 'scope' });
  if (mode === 'tree' && scope.length > 1) {
    const previous: Vec3 = [-2.0, 3.35, -1.2];
    lines.push([previous, centre]);
  }
  const known = new Set(scopeNode ? [scopeNode.id] : []);
  const position = mode === 'globe' ? globeSlot : mode === 'tree' ? treeSlot : universeSlot;
  for (const node of entries) {
    if (known.has(node.id)) continue;
    known.add(node.id);
    // Leave space at the centre for the scope label in the globe's near hemisphere.
    const xyz = position(node);
    if (mode === 'globe' && scopeNode && node.siblings <= 13) {
      const angle = node.slot * goldenAngle + 0.65;
      const spread = 0.33 + 0.51 * Math.sqrt((node.slot + 0.45) / node.siblings);
      xyz[0] = (globeRadius + 0.23) * spread * Math.cos(angle);
      xyz[1] = (globeRadius + 0.23) * spread * Math.sin(angle);
      xyz[2] = (globeRadius + 0.23) * Math.sqrt(1 - spread * spread);
    }
    points.push({ node, position: xyz, role: 'child' });
    if (mode !== 'globe' || node.id === focusId && scopeNode && node.siblings <= 13) lines.push([centre, xyz]);
  }
  return { points, lines };
}

export function zoomIntent(ratio: number, targetId: string | null, hasParent: boolean): 'open' | 'up' | null {
  if (ratio < 0.69 && targetId) return 'open';
  if (ratio > 1.42 && hasParent) return 'up';
  return null;
}
