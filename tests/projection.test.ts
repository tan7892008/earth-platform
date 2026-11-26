import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { AtlasContext } from '../packages/atlas3d/src/contract.ts';
import { createProjectionProvider } from '../preview/projection.ts';

const fixture = () => JSON.parse(readFileSync(new URL('./fixtures/catalog.json', import.meta.url), 'utf8'));
const signal = AbortSignal.timeout(10_000);
const strunz: AtlasContext = { locale: 'en', layer: 'strunz' };
const ima: AtlasContext = { locale: 'en', layer: 'ima' };
const ids = (nodes: { id: string }[]) => nodes.map(({ id }) => id);

test('search hits the same mineral in three languages, including a diacritic-insensitive alias', async () => {
  const data = createProjectionProvider(fixture());
  for (const [locale, query] of [['ru', 'примерит'], ['de', 'beispielit'], ['en', 'example stone']] as const) {
    assert.equal((await data.search({ ...strunz, locale }, query, signal))[0]?.id, 'exampleite');
  }
});

test('address changes with classification while the mineral and declared alternative parent stay reachable', async () => {
  const data = createProjectionProvider(fixture());
  const overview = await data.getOverview('en', signal);
  assert.deepEqual(ids(overview.layers), ['strunz', 'ima']);
  assert.deepEqual(ids((await data.locate(strunz, 'exampleite', signal))!), ['class-a', 'division-a', 'subdivision-a', 'exampleite']);
  assert.deepEqual(ids((await data.getChildren(strunz, 'class-a', 0, signal)).items), ['division-a']);
  assert.deepEqual(ids((await data.locate(ima, 'exampleite', signal))!), ['group-b', 'subgroup-a', 'exampleite']);
  assert.deepEqual(ids((await data.getChildren(ima, 'supergroup-a', 0, signal)).items), ['subgroup-a']);
  assert.deepEqual(ids((await data.locate({ ...ima, locale: 'ru' }, 'exampleite', signal, ['supergroup-a', 'subgroup-a', 'exampleite']))!),
    ['supergroup-a', 'subgroup-a', 'exampleite']);
});

test('variety follows the source parent and unplaced and pending records stay searchable', async () => {
  const data = createProjectionProvider(fixture());
  const path = (await data.locate(strunz, 'example-variety', signal))!;
  assert.deepEqual(ids(path).slice(-2), ['exampleite', 'example-variety']);
  assert.equal(path.at(-1)?.code, undefined);
  assert.deepEqual(ids((await data.locate(strunz, 'sampleite', signal))!), ['@unplaced', 'sampleite']);
  assert.equal((await data.search(ima, 'Record Z', signal))[0]?.kind, 'pending');
  assert.equal((await data.getOverview('en', signal)).pendingCount, 1);
});

test('a typed relationship lists its explicit members and does not change the scientific address', async () => {
  const data = createProjectionProvider(fixture());
  const relations = await data.getRelations!(strunz, 'exampleite', 0, signal);
  assert.deepEqual(relations.items.map(({ id, category, memberCount }) => [id, category, memberCount]), [['series-a', 'chemical', 2]]);
  assert.deepEqual(ids((await data.getRelationMembers!(strunz, 'exampleite', 'series-a', 0, signal)).items), ['sampleite']);
  assert.equal((await data.getRelationMembers!(strunz, 'example-variety', 'series-a', 0, signal)).total, 0);
  assert.equal((await data.locate(strunz, 'series-a', signal)), null);
});

test('24,000 records keep page, search and off-page address payloads bounded', async () => {
  const input = fixture();
  input.minerals = Array.from({ length: 24_000 }, (_, index) => ({
    id: 'synthetic-' + String(index).padStart(5, '0'),
    slug: 'synthetic-' + String(index).padStart(5, '0'),
    kind: 'mineral',
    names: { de: 'Synthetic ' + index },
    strunzIds: [], groupIds: [], systemIds: [], baseIds: [],
  }));
  const data = createProjectionProvider(input);
  const page = await data.getChildren(ima, '@unplaced', 0, signal);
  assert.equal(page.total, 24_001);
  assert.ok(page.items.length <= 48);
  const next = await data.getChildren(ima, '@unplaced', page.nextOffset!, signal);
  assert.ok(next.items[0]!.slot > page.items.at(-1)!.slot);
  assert.ok((await data.search(ima, 'synthetic', signal)).length <= 8);
  assert.equal((await data.locate(ima, 'synthetic-23999', signal))?.at(-1)?.slot, 24_000);
});

test('invalid cyclic navigation is rejected at source loading', () => {
  const input = fixture();
  input.nodes.find((node: {id: string}) => node.id === 'group-b').parents = ['group-b'];
  assert.throws(() => createProjectionProvider(input), /cycle/i);
});

test('one IMA supergroup counts members across Strunz classes without colouring the base variety', async () => {
  const data = createProjectionProvider(fixture());
  const view = await data.getImaCoverage!('en', 'supergroup-a',
    ['class-a', 'class-b', 'exampleite', 'example-variety', 'sampleite'], signal);
  assert.equal(view?.group.memberCount, 2);
  assert.deepEqual(view?.entries.map(({ id, count, member }) => [id, count, member]),
    [['class-a', 1, false], ['class-b', 1, false], ['exampleite', 1, true]]);
});

test('the same member reached along two routes contributes once to a Strunz area', async () => {
  const input = fixture();
  input.nodes.push({
    id: 'division-a-secondary', kind: 'division', names: { de: 'Secondary branch' }, code: '1.B', parents: ['class-a'],
  });
  input.minerals[0].strunzIds.push('division-a-secondary');
  input.pending[0].nodeIds.push('subgroup-a');
  const data = createProjectionProvider(input);
  const view = await data.getImaCoverage!('en', 'supergroup-a',
    ['class-a', 'division-a', 'division-a-secondary', 'record-z'], signal);
  assert.deepEqual(view?.entries.map(({ id, count }) => [id, count]),
    [['class-a', 1], ['division-a', 1], ['division-a-secondary', 1]]);
  assert.equal(await data.getImaCoverage!('en', 'series-a', ['class-a'], signal), null);
});

test('a localized mineral name can find its IMA supergroup', async () => {
  const data = createProjectionProvider(fixture());
  const byGroup = await data.searchImaGroups!('ru', 'Тестовая супергруппа', signal);
  assert.equal(byGroup[0]?.id, 'supergroup-a');
  const byMember = await data.searchImaGroups!('ru', 'Примерит', signal);
  assert.equal(byMember[0]?.id, 'supergroup-a');
  assert.ok(byMember.every(item => item.memberCount === 2));
});

test('group branches contain the explicit members of their own Strunz division', async () => {
  const input = fixture();
  input.minerals[1].strunzIds.push('subdivision-a');
  input.pending[0].nodeIds.push('subdivision-a', 'subgroup-a');
  const data = createProjectionProvider(input);
  const read = data.getStrunzTreeChildren!;
  assert.equal((await read('en', { parentId: null }, signal))?.items.filter(n => n.kind === 'class').length, 10);
  const subdivision = await read('en', { parentId: 'subdivision-a', aroundId: 'exampleite' }, signal);
  assert.deepEqual(ids(subdivision!.items), ['subgroup-a', 'record-z', 'sampleite']);
  assert.equal(subdivision?.group?.id, 'subgroup-a');
  const group = await read('en', { parentId: 'subdivision-a', groupId: 'subgroup-a' }, signal);
  assert.deepEqual(ids(group!.items), ['exampleite']);
  assert.equal(group?.group?.childCount, 1);
  assert.deepEqual(ids((await read('en', { parentId: 'exampleite' }, signal))!.items), ['example-variety']);
  assert.equal(await read('en', { parentId: 'class-a', groupId: 'subgroup-a' }, signal), null);
});

test('a tree request finds a late member in one bounded page', async () => {
  const input = fixture();
  const records = Array.from({ length: 80 }, (_, offset) => ({
    id: 'test-tree-' + String(offset).padStart(2, '0'), slug: 'test-tree-' + offset,
    names: { de: 'Tree record ' + offset }, kind: 'mineral', strunzIds: ['subdivision-a'],
    groupIds: ['subgroup-a'], systemIds: [], baseIds: [],
  }));
  input.minerals.push(...records);
  const data = createProjectionProvider(input);
  const branch = await data.getStrunzTreeChildren!('en',
    { parentId: 'subdivision-a', groupId: 'subgroup-a', aroundId: 'test-tree-79' }, signal);
  assert.equal(branch?.total, 81);
  assert.ok(branch!.offset > 0 && branch!.items.length <= 12);
  assert.equal(branch?.items.at(-1)?.id, 'test-tree-79');
});
