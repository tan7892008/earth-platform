import type { IncomingMessage, ServerResponse } from 'node:http';
import { openSync, closeSync, fstatSync, readFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { atlasImaCoverageLimit, atlasLocales } from '../packages/atlas3d/src/contract.ts';
import type { AtlasDataProvider, AtlasLocale } from '../packages/atlas3d/src/contract.ts';
import { createProjectionProvider } from './projection.ts';
import type { ProjectionOptions } from './projection.ts';

export const apiPrefix = '/api/mineralia-atlas/v1/';
const idPattern = /^(?:[a-z0-9][a-z0-9-]{0,79}|@unplaced)$/;
const isId = (value: string | null): value is string => value !== null && idPattern.test(value);
const previewOperations = {
  overview: ['locale'],
  children: ['locale', 'layer', 'parent', 'offset'],
  locate: ['locale', 'layer', 'id', 'path'],
  search: ['locale', 'layer', 'q'],
  detail: ['locale', 'layer', 'id'],
  relations: ['locale', 'layer', 'id', 'offset'],
  members: ['locale', 'layer', 'id', 'system', 'offset'],
  'ima-groups': ['locale', 'q'],
  'ima-coverage': ['locale', 'group', 'nodes'],
  'strunz-tree': ['locale', 'parent', 'group', 'around', 'offset'],
} as const;

function origin(value?: string): URL | undefined {
  if (!value) return;
  const parsed = new URL(value);
  if (!['https:', 'http:'].includes(parsed.protocol) || parsed.href !== parsed.origin + '/') {
    throw new Error('MINERALIA_SITE_URL must be an HTTP(S) origin');
  }
  return parsed;
}

function publishedCrystal(siteOrigin: URL): NonNullable<ProjectionOptions['resolveMedia']> {
  return async (record, signal) => {
    if (record.kind !== 'mineral') return {};
    const cifUrl = new URL('/api/platform/minerals/' + record.id + '/cif', siteOrigin);
    try {
      const response = await fetch(cifUrl, {
        method: 'HEAD', redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(2500)]),
      });
      if (!response.ok || !response.headers.get('content-type')?.startsWith('chemical/x-cif')) return {};
      const filename = response.headers.get('content-disposition') || '';
      const slug = /^attachment;\s*filename="?([a-z0-9][a-z0-9-]{0,79})\.cif"?$/i.exec(filename)?.[1];
      if (!slug) return {};
      return { crystal: { cifUrl: cifUrl.href, viewerUrl: new URL('/minerals/' + slug + '/crystal', siteOrigin).href } };
    } catch {
      signal.throwIfAborted();
      return {};
    }
  };
}

export function loadLocalProjection(file: string, site?: string): AtlasDataProvider {
  if (!isAbsolute(file)) throw new Error('MINERALIA_CATALOG_PATH must be absolute');
  const fd = openSync(file, 'r');
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size === 0 || stat.size > 32 * 1024 * 1024) throw new Error('Invalid projection size');
    const siteOrigin = origin(site);
    return createProjectionProvider(JSON.parse(readFileSync(fd, 'utf8')), {
      siteOrigin, resolveMedia: siteOrigin && publishedCrystal(siteOrigin),
    });
  } finally {
    closeSync(fd);
  }
}

export function atlasMiddleware(provider: AtlasDataProvider | undefined) {
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith(apiPrefix)) { next(); return; }
    const abort = new AbortController();
    res.on('close', () => abort.abort());
    const reply = (status: number, payload: unknown) => {
      if (res.destroyed) return;
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(JSON.stringify(payload));
    };
    async function run() {
      if (req.method !== 'GET') { reply(405, { error: 'method' }); return; }
      if (req.url!.length > 7000) { reply(400, { error: 'parameters' }); return; }
      const url = new URL(req.url!, 'http://localhost');
      const action = url.pathname.slice(apiPrefix.length);
      if (!Object.hasOwn(previewOperations, action)) { reply(404, { error: 'operation' }); return; }
      const operation = action as keyof typeof previewOperations;
      const params: readonly string[] = previewOperations[operation];
      const q = url.searchParams;
      const locale = q.get('locale') as AtlasLocale;
      const layer = q.get('layer');
      const id = q.get('id');
      const system = q.get('system');
      const group = q.get('group');
      const around = q.get('around');
      const visible = q.get('nodes')?.split('/') || [];
      const parent = q.get('parent');
      const rawOffset = q.get('offset') || '0';
      const offset = Number(rawOffset);
      const path = q.get('path')?.split('/');
      const query = q.get('q') || '';
      if ([...q.keys()].some(key => !params.includes(key) || q.getAll(key).length !== 1)
        || !atlasLocales.includes(locale)
        || (params.includes('layer') && layer !== 'strunz' && layer !== 'ima')
        || (params.includes('id') && !isId(id))
        || (params.includes('system') && !isId(system))
        || ((operation === 'ima-coverage' || group !== null) && !isId(group))
        || (around !== null && !isId(around))
        || visible.length > atlasImaCoverageLimit || visible.some(part => !isId(part))
        || (parent !== null && !isId(parent))
        || !/^\d{1,6}$/.test(rawOffset) || query.length > 160
        || (path && (path.length > 64 || path.some(part => !isId(part))))) {
        reply(400, { error: 'parameters' }); return;
      }
      if (!provider) { reply(503, { error: 'catalog-unavailable' }); return; }
      const signal = abort.signal;
      const context = { locale, layer: layer! };
      switch (operation) {
        case 'overview': reply(200, await provider.getOverview(locale, signal)); break;
        case 'children': reply(200, await provider.getChildren(context, parent, offset, signal)); break;
        case 'locate': reply(200, await provider.locate(context, id!, signal, path)); break;
        case 'search': reply(200, await provider.search(context, query, signal)); break;
        case 'detail': reply(200, await provider.getDetail(context, id!, signal)); break;
        case 'relations': reply(200, await provider.getRelations!(context, id!, offset, signal)); break;
        case 'members': reply(200, await provider.getRelationMembers!(context, id!, system!, offset, signal)); break;
        case 'ima-groups': reply(200, await provider.searchImaGroups!(locale, query, signal)); break;
        case 'ima-coverage': reply(200, await provider.getImaCoverage!(locale, group!, visible, signal)); break;
        case 'strunz-tree': reply(200, await provider.getStrunzTreeChildren!(locale, {
          parentId: parent, groupId: group ?? undefined, aroundId: around ?? undefined, offset,
        }, signal)); break;
      }
    }
    void run().catch(() => { if (!abort.signal.aborted) reply(500, { error: 'catalog-request' }); });
  };
}
