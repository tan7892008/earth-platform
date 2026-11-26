import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AtlasNode } from '../packages/atlas3d/src/contract.ts';
import { layoutAtlas, layoutStrunzTree, zoomIntent } from '../packages/atlas3d/src/layout.ts';

const node: AtlasNode = { id: 'exampleite', name: 'Exampleite', kind: 'mineral', slot: 49, siblings: 100, childCount: 0 };

test('the same slot has the same coordinates when found alone, relabelled or shown on its normal page', () => {
  for (const mode of ['map', 'globe', 'tree', 'universe'] as const) {
    const one = layoutAtlas(mode, [], [node], node.id).points[0]!;
    const two = layoutAtlas(mode, [], [{ ...node, id: 'nearby', slot: 48 }, { ...node, name: 'Примерит' }], node.id).points[1]!;
    assert.deepEqual(one.position, two.position);
  }
});

test('map children form a tiled surface with stable positions across pages', () => {
  const otherPage = { ...node, id: 'off-page', slot: 86 };
  const map = layoutAtlas('map', [], [node, { ...node, id: 'next', slot: 50 }], null);
  const nextPage = layoutAtlas('map', [], [otherPage], null);
  const tiles = map.points.filter(point => point.cell);
  assert.equal(tiles.length, 2);
  assert.equal(tiles[0]!.position[1], tiles[1]!.position[1]);
  assert.ok((tiles[0]!.cell?.width || 0) > 0);
  assert.ok((nextPage.home?.[2] || 0) > (map.home?.[2] || 0));
});

test('layouts give the mineral different coordinates and leave one selectable point per id', () => {
  const modes = ['globe', 'tree', 'universe'] as const;
  const coordinates = modes.map(mode => {
    const scene = layoutAtlas(mode, [node], [node], node.id);
    assert.equal(scene.points.length, 1);
    return scene.points[0]!.position.join(',');
  });
  assert.equal(new Set(coordinates).size, modes.length);
});

test('zoom exposes one deeper level near a target and ascends only beyond the outer threshold', () => {
  assert.equal(zoomIntent(0.62, 'exampleite', true), 'open');
  assert.equal(zoomIntent(0.62, null, true), null);
  assert.equal(zoomIntent(1.15, 'exampleite', true), null);
  assert.equal(zoomIntent(1.6, null, true), 'up');
  assert.equal(zoomIntent(1.6, null, false), null);
});

test('the Strunz tree connects each level to its parent while keeping all classes at the trunk', () => {
  const classes = Array.from({ length: 10 }, (_, slot) => ({
    ...node, id: 'class-' + slot, kind: 'class' as const, slot, siblings: 10,
  }));
  const segments = [
    ...classes.map(item => ({ key: item.id, node: item, parentKey: null, depth: 0 })),
    { key: 'division', node: { ...node, id: 'division', kind: 'division' as const }, parentKey: 'class-2', depth: 1 },
    { key: 'subdivision', node: { ...node, id: 'subdivision', kind: 'subdivision' as const }, parentKey: 'division', depth: 2 },
    { key: 'group', node: { ...node, id: 'group', kind: 'group' as const }, parentKey: 'subdivision', depth: 3 },
    { key: node.id, node, parentKey: 'group', depth: 4 },
  ];
  const layout = layoutStrunzTree(segments, node.id);
  assert.equal(layout.points.filter(point => point.node.kind === 'class').length, 10);
  const group = layout.points.find(point => point.node.id === 'group')!;
  const mineral = layout.points.find(point => point.node.id === node.id)!;
  assert.ok(mineral.position[0] > group.position[0]);
  assert.ok(layout.lines.some(([start, end]) => start === group.position && end === mineral.position));
  assert.equal(layout.lines.length, segments.length);
});
