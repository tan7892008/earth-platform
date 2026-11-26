import type { AtlasMode, AtlasNode } from './contract.ts';

export type Vec3 = [number, number, number];
export const globeRadius = 4.05;
const goldenAngle = Math.PI * (3 - Math.sqrt(5));

export interface ScenePoint {
  node: AtlasNode;
  position: Vec3;
  role: 'scope' | 'child';
}

export interface AtlasLayout {
  points: ScenePoint[];
  lines: [Vec3, Vec3][];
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
