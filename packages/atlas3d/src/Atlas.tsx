import { useEffect, useMemo, useRef, useState } from 'react';
import { atlasLocales, atlasModes, atlasName, isAtlasImaKind } from './contract.ts';
import type {
  AtlasContext, AtlasDataProvider, AtlasDetail, AtlasLocale, AtlasMode, AtlasNode, AtlasOverview, AtlasPage, AtlasRelation,
} from './contract.ts';
import { atlasCopy } from './copy.ts';
import { Icon } from './Icons.tsx';
import { AtlasCanvas } from './AtlasCanvas.tsx';
import { ImaPicker, MineralAddresses, useImaCoverage } from './AtlasIma.tsx';
import type { ImaSelection } from './AtlasIma.tsx';
import { AtlasSearch } from './AtlasSearch.tsx';
import { DetailCard, EntryRow, Pager, Relationships } from './AtlasPanel.tsx';
import { layoutStrunzTree } from './layout.ts';
import { loadStrunzTree } from './strunz-tree.ts';
import type { StrunzTreeDisplay, StrunzTreeGroup, StrunzTreeSelection } from './strunz-tree.ts';

export interface AtlasProps {
  provider: AtlasDataProvider;
  locale: AtlasLocale;
  onLocaleChange?: (locale: AtlasLocale) => void;
  initialMode?: AtlasMode;
  initialLayer?: string;
}

type Location = { layer: string | null; id: string | null; via?: string[]; offsets: number[]; manualPage?: boolean; group?: StrunzTreeGroup };
type AtlasView = { context: AtlasContext; path: AtlasNode[]; scope: AtlasNode[]; page: AtlasPage<AtlasNode>; offsets: number[]; tree?: StrunzTreeDisplay };
const noRelations: AtlasRelation[] = [];
const languages = { ru: 'Русский', de: 'Deutsch', en: 'English' };
const mineralKinds = new Set(['mineral', 'variety', 'pending']);

function useCatalogue(provider: AtlasDataProvider, locale: AtlasLocale, retry: number) {
  const [packet, setPacket] = useState<{ overview: AtlasOverview; provider: AtlasDataProvider }>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    setFailed(false);
    void provider.getOverview(locale, abort.signal).then(overview => {
      if (!abort.signal.aborted) setPacket({ overview, provider });
    }).catch(() => {
      if (!abort.signal.aborted) { setPacket(undefined); setFailed(true); }
    });
    return () => abort.abort();
  }, [provider, locale, retry]);
  return { overview: packet?.provider === provider ? packet.overview : undefined, failed };
}

function useView(provider: AtlasDataProvider, locale: AtlasLocale, layer: string | null, location: Location, retry: number, strunzTree: boolean) {
  const [result, setResult] = useState<{ view: AtlasView; provider: AtlasDataProvider }>();
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!layer) return;
    const abort = new AbortController();
    setBusy(true);
    setFailed(false);
    async function load() {
      const context = { locale, layer: layer! };
      const id = layer === 'strunz' && location.group && location.id === location.group.id ? location.group.parentId : location.id;
      const path = id ? await provider.locate(context, id, abort.signal, location.via) || [] : [];
      if (strunzTree) {
        const tree = await loadStrunzTree(provider, locale, path, location.id, location.group, location.offsets.at(-1)!, abort.signal);
        if (tree.page.items.length > 48) throw new RangeError('Atlas pages must contain at most 48 nodes');
        if (!abort.signal.aborted) setResult({
          provider, view: { context, path, scope: path, page: tree.page, offsets: location.offsets, tree },
        });
        return;
      }
      const target = path.at(-1);
      const isLeaf = target && mineralKinds.has(target.kind) && target.childCount === 0;
      const scope = isLeaf ? path.slice(0, -1) : path;
      const parent = scope.at(-1)?.id || null;
      let offsets = location.offsets;
      let page = await provider.getChildren(context, parent, offsets.at(-1)!, abort.signal);
      const firstWindow = page.nextOffset;
      if (!location.manualPage && isLeaf && firstWindow && target.slot >= firstWindow && target.slot < page.total) {
        const pageIndex = Math.floor(target.slot / firstWindow);
        const targetOffset = pageIndex * firstWindow;
        page = await provider.getChildren(context, parent, targetOffset, abort.signal);
        offsets = Array.from({ length: pageIndex + 1 }, (_, index) => index * firstWindow);
      }
      if (page.items.length > 48) throw new RangeError('Atlas pages must contain at most 48 nodes');
      if (!abort.signal.aborted) setResult({
        provider, view: { context, path, scope, offsets, page },
      });
    }
    void load().catch(() => { if (!abort.signal.aborted) setFailed(true); }).finally(() => {
      if (!abort.signal.aborted) setBusy(false);
    });
    return () => abort.abort();
  }, [provider, locale, layer, location, retry, strunzTree]);
  return { view: result?.provider === provider ? result.view : undefined, busy, failed };
}

function useDetail(provider: AtlasDataProvider, context: AtlasContext | undefined, id: string | undefined) {
  const [packet, setPacket] = useState<{ key: string; data?: AtlasDetail | null; failed?: boolean }>();
  const key = context && id ? JSON.stringify([context.locale, context.layer, id]) : '';
  useEffect(() => {
    if (!context || !id) return;
    const abort = new AbortController();
    void provider.getDetail(context, id, abort.signal).then(data => {
      if (!abort.signal.aborted) setPacket({ key, data });
    }).catch(() => { if (!abort.signal.aborted) setPacket({ key, failed: true }); });
    return () => abort.abort();
  }, [provider, context, id, key]);
  return packet?.key === key ? packet : undefined;
}

export function Atlas({ provider, locale, onLocaleChange, initialMode = 'map', initialLayer }: AtlasProps) {
  const copy = atlasCopy[locale];
  const [mode, setMode] = useState(initialMode);
  const [location, setLocation] = useState<Location>({ layer: initialLayer || null, id: null, offsets: [0] });
  const [retry, setRetry] = useState(0);
  const [relationshipId, setRelationshipId] = useState<string | null>(null);
  const [crystalId, setCrystalId] = useState<string | null>(null);
  const [overlay, setOverlay] = useState<AtlasRelation[]>([]);
  const [imaSelection, setImaSelection] = useState<ImaSelection>();
  const breadcrumbs = useRef<HTMLElement>(null);
  const { overview, failed: noSource } = useCatalogue(provider, locale, retry);
  const currentLayer = (overview?.layers.some(layer => layer.id === location.layer) && location.layer)
    || overview?.layers[0]?.id || null;
  const strunzTree = mode === 'tree' && currentLayer === 'strunz' && Boolean(provider.getStrunzTreeChildren);
  const { view, busy, failed } = useView(provider, locale, currentLayer, location, retry, strunzTree);
  const tree = strunzTree ? view?.tree : undefined;
  const selected = tree?.trail.at(-1)?.node ?? view?.path.at(-1);
  const detailContext = useMemo(() => {
    if (tree && selected && isAtlasImaKind(selected.kind) && view) return { ...view.context, layer: 'ima' };
    return view?.context;
  }, [tree, selected, view]);
  const detail = useDetail(provider, detailContext, selected?.id);
  const trail = tree ? tree.trail.map(entry => entry.node) : view?.path || [];
  const addressKey = JSON.stringify(trail.map(node => node.id));
  const focusId = tree ? tree.trail.at(-1)?.key ?? null : selected?.id ?? null;
  const treeLayout = useMemo(() => tree && layoutStrunzTree(tree.segments, focusId), [tree, focusId]);
  useEffect(() => {
    const nav = breadcrumbs.current;
    if (nav) nav.scrollLeft = nav.scrollWidth;
  }, [addressKey]);
  const searchContext = useMemo(() => currentLayer ? { locale, layer: currentLayer } : undefined, [locale, currentLayer]);
  const canvasEntries = useMemo(() => {
    if (!view) return [];
    if (selected && selected.id !== view.scope.at(-1)?.id && !view.page.items.some(node => node.id === selected.id)
      && (mode !== 'map' || !location.manualPage)) {
      return [...view.page.items, selected];
    }
    return view.page.items;
  }, [view, selected, mode, location.manualPage]);
  const hasBothAddresses = Boolean(overview?.layers.some(layer => layer.id === 'strunz') && overview.layers.some(layer => layer.id === 'ima'));
  const imaAvailable = Boolean(mode === 'map' && currentLayer === 'strunz' && hasBothAddresses && provider.searchImaGroups && provider.getImaCoverage);
  const visibleIds = useMemo(() => [...new Set([
    ...canvasEntries.map(node => node.id), ...view?.scope.slice(-1).map(node => node.id) || [],
  ])], [canvasEntries, view?.scope]);
  const ima = useImaCoverage(provider, locale, imaAvailable ? imaSelection?.id : undefined, visibleIds);
  const numbers = new Intl.NumberFormat(locale);

  function navigate(id: string | null, via?: string[], layer = currentLayer, group?: StrunzTreeGroup) {
    setRelationshipId(null);
    if (selected?.id !== id) setCrystalId(null);
    setOverlay([]);
    setLocation({ id, via, layer, offsets: [0], group });
  }

  function navigateTree(route: StrunzTreeSelection | undefined) {
    if (route) navigate(route.id, route.via, currentLayer, route.group);
    else navigate(null);
  }

  function chooseCanvas(id: string) {
    if (tree) {
      const route = tree.routes.get(id);
      if (route && id !== focusId) navigateTree(route);
      return;
    }
    if (!view || selected?.id === id) return;
    const path = [...view.scope.map(node => node.id), id];
    navigate(id, path);
  }

  function goUp() {
    if (tree) { navigateTree(tree.trail.at(-2)?.location); return; }
    const path = view?.path.slice(0, -1) || [];
    navigate(path.at(-1)?.id || null, path.length ? path.map(node => node.id) : undefined);
  }

  function switchLayer(layer: string) {
    const knownKind = selected?.id === location.id ? selected.kind : undefined;
    const identity = !knownKind || mineralKinds.has(knownKind) || layer === 'ima' && isAtlasImaKind(knownKind) ? location.id : null;
    navigate(identity, undefined, layer);
  }

  const relationOpen = Boolean(selected && relationshipId === selected.id);
  const mayShowRelations = Boolean(provider.getRelations && selected && ['mineral', 'variety'].includes(selected.kind));
  const count = overview ? overview.mineralCount + overview.varietyCount + overview.pendingCount : 0;
  return <section className="ma-root" lang={locale} aria-label="Mineralia Atlas 3D">
    <header className="ma-header">
      <div className="ma-brand">
        <span className="ma-brand-symbol"><Icon name="logo" /></span>
        <div><p>MINERALIA</p><h1>Atlas 3D</h1></div>
      </div>
      {searchContext && <AtlasSearch provider={provider} context={searchContext} onPick={navigate} />}
      {onLocaleChange && <div className="ma-locales" role="group" aria-label={copy.locale}>
        {atlasLocales.map(language => <button type="button" key={language} lang={language}
          aria-label={languages[language]} aria-pressed={locale === language} onClick={() => onLocaleChange(language)}>
          {language.toUpperCase()}
        </button>)}
      </div>}
    </header>
    <div className="ma-toolbar">
      <div className="ma-modes" role="group" aria-label={copy.viewOptions}>
        {atlasModes.map(value => <button type="button" key={value} aria-pressed={mode === value} onClick={() => setMode(value)}>
          <Icon name={value} /><span>{copy.modes[value]}</span>
        </button>)}
      </div>
      <div className="ma-view-tools">
        {overview && currentLayer && <label className="ma-classification">
          <span>{copy.coordinateSystem}</span>
          <select aria-label={copy.coordinateSystem} value={currentLayer} onChange={event => switchLayer(event.target.value)}>
            {overview.layers.map(layer => <option key={layer.id} value={layer.id}>{atlasName(layer.names, locale) || layer.id}</option>)}
          </select>
        </label>}
        {imaAvailable && <ImaPicker locale={locale} provider={provider} selection={imaSelection} match={ima.group}
          loading={ima.loading} failed={ima.failed} onSelect={setImaSelection} />}
      </div>
    </div>
    {view ? <>
      <nav className="ma-breadcrumbs" aria-label={copy.address} ref={breadcrumbs}>
        <ol>
          <li><button type="button" onClick={() => navigate(null)} aria-current={trail.length === 0 ? 'location' : undefined}>{copy.overview}</button></li>
          {trail.map((node, index) => <li key={tree?.trail[index]?.key || node.id}>
            <Icon name="arrow" />
            <button type="button" aria-current={index === trail.length - 1 ? 'location' : undefined}
              title={node.name} onClick={() => {
                if (tree) navigateTree(tree.trail[index]?.location);
                else navigate(node.id, view.path.slice(0, index + 1).map(part => part.id));
              }}>
              {node.name}
            </button>
          </li>)}
        </ol>
      </nav>
      <div className="ma-workspace" aria-busy={busy}>
        <AtlasCanvas locale={locale} mode={mode} entries={canvasEntries} scope={view.scope}
          focusId={focusId} treeLayout={treeLayout}
          viewKey={JSON.stringify([view.context.layer, ...trail.map(node => node.id), mode === 'map' || tree ? view.offsets.at(-1) : 0])}
          canGoUp={trail.length > 0} onPick={chooseCanvas} onUp={goUp} busy={busy}
          onInspect={() => { if (selected) setCrystalId(selected.id); }}
          relations={relationOpen ? overlay : noRelations} imaCounts={ima.counts} />
        <aside className="ma-panel" aria-label={copy.browse}>
          {selected ? <DetailCard key={selected.id} entry={selected} locale={locale} detail={detail?.data} failed={Boolean(detail?.failed)}
            canShowRelations={mayShowRelations} relationsOpen={relationOpen}
            viewer={crystalId === selected.id} toggleViewer={() => setCrystalId(crystalId === selected.id ? null : selected.id)}
            addresses={hasBothAddresses && mineralKinds.has(selected.kind) && (view.context.layer === 'strunz' || view.context.layer === 'ima')
              && <MineralAddresses provider={provider} locale={locale} id={selected.id} layer={view.context.layer} path={view.path}
                activeGroup={imaSelection?.id} onShowGroup={imaAvailable ? setImaSelection : undefined} />}
            toggleRelations={() => setRelationshipId(relationOpen ? null : selected.id)} /> : <div className="ma-panel-overview">
            <h2>{copy.overview}</h2>
            <p>{numbers.format(count)} {copy.records}</p>
            {overview && <ul className="ma-counts">
              <li><i data-kind="mineral" />{numbers.format(overview.mineralCount)} {copy.minerals}</li>
              <li><i data-kind="variety" />{numbers.format(overview.varietyCount)} {copy.varieties}</li>
              <li><i data-kind="pending" />{numbers.format(overview.pendingCount)} {copy.pending}</li>
            </ul>}
          </div>}
          {relationOpen && selected && <Relationships key={view.context.layer + ':' + selected.id} provider={provider}
            context={view.context} id={selected.id} onOverlay={setOverlay} onPick={id => navigate(id)} />}
          <section className="ma-branch">
            <div className="ma-section-heading"><h3>{copy.browse}</h3><span>{numbers.format(view.page.total)}</span></div>
            {ima.counts && view.scope.at(-1) && <p className="ma-area-count">
              {copy.imaInArea} <strong>{numbers.format(ima.counts.get(view.scope.at(-1)!.id)?.count || 0)}</strong>
            </p>}
            {view.page.items.length > 0 ? <ul className="ma-entry-list">
              {view.page.items.map((node, index) => <EntryRow key={tree?.children[index]?.key || node.id} entry={node} locale={locale}
                current={node.id === selected?.id} ima={ima.counts?.get(node.id)} contextualGroup={Boolean(tree && isAtlasImaKind(node.kind))}
                onClick={() => tree ? navigateTree(tree.children[index]?.location) : chooseCanvas(node.id)} />)}
            </ul> : <p className="ma-muted">{copy.empty}</p>}
            <Pager locale={locale} offset={view.offsets.at(-1)!} nextOffset={view.page.nextOffset}
              total={view.page.total} shown={view.page.items.length} busy={busy}
              previous={() => setLocation({ ...location, offsets: view.offsets.slice(0, -1), manualPage: true })}
              next={() => setLocation({ ...location, offsets: [...view.offsets, view.page.nextOffset!], manualPage: true })} />
          </section>
        </aside>
      </div>
    </> : <div className="ma-initial" role="status">
      <Icon name="globe" />
      <p>{noSource || overview?.layers.length === 0 ? copy.noCatalogue : failed ? copy.requestError : copy.loading}</p>
      {(noSource || failed) && <button type="button" onClick={() => setRetry(value => value + 1)}>{copy.retry}</button>}
    </div>}
    {view && failed && <div className="ma-alert" role="status">
      {copy.requestError}<button type="button" onClick={() => setRetry(value => value + 1)}>{copy.retry}</button>
    </div>}
  </section>;
}
