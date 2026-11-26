import { useEffect, useMemo, useRef, useState } from 'react';
import { isAtlasImaKind } from './contract.ts';
import type { AtlasImaCount, AtlasLocale, AtlasMode, AtlasNode, AtlasRelation } from './contract.ts';
import { atlasCopy, kindCopy } from './copy.ts';
import { Icon } from './Icons.tsx';
import { layoutAtlas, sceneKey } from './layout.ts';
import type { AtlasLayout } from './layout.ts';
import type { SceneController } from './scene.ts';

export function AtlasCanvas({ locale, mode, entries, scope, focusId, viewKey, canGoUp, busy, relations, imaCounts, treeLayout, onPick, onUp, onInspect }: {
  locale: AtlasLocale; mode: AtlasMode; entries: AtlasNode[]; scope: AtlasNode[];
  focusId: string | null; viewKey: string; canGoUp: boolean; busy: boolean;
  imaCounts?: ReadonlyMap<string, AtlasImaCount>;
  treeLayout?: AtlasLayout;
  relations: AtlasRelation[]; onPick: (id: string) => void; onUp: () => void; onInspect: () => void;
}) {
  const copy = atlasCopy[locale];
  const numbers = new Intl.NumberFormat(locale);
  const stage = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const scene = useRef<SceneController | null>(null);
  const labelMap = useRef(new Map<string, HTMLButtonElement>());
  const callbacks = useRef({ onPick, onUp, onInspect });
  const previousFlight = useRef<string | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const layout = useMemo(() => treeLayout ?? layoutAtlas(mode, scope, entries, focusId), [mode, scope, entries, focusId, treeLayout]);

  useEffect(() => { callbacks.current = { onPick, onUp, onInspect }; }, [onPick, onUp, onInspect]);
  useEffect(() => {
    let mounted = true;
    const unavailable = () => {
      if (!mounted) return;
      scene.current?.destroy();
      scene.current = null;
      setStatus('unavailable');
    };
    void import('./scene.ts').then(({ createScene }) => {
      if (!mounted || !surface.current) return;
      scene.current = createScene(surface.current, {
        onPick: id => callbacks.current.onPick(id),
        onUp: () => callbacks.current.onUp(),
        onInspect: () => callbacks.current.onInspect(),
        onFocus: id => {
          if (!stage.current) return;
          stage.current.dataset.cameraFocus = id || '';
          stage.current.removeAttribute('data-flying');
        },
        onFailure: unavailable,
      });
      setStatus('ready');
    }).catch(unavailable);
    return () => { mounted = false; scene.current?.destroy(); scene.current = null; };
  }, []);

  useEffect(() => {
    if (status !== 'ready') return;
    const flightKey = mode + ':' + viewKey;
    const fly = previousFlight.current !== flightKey;
    if (fly && stage.current) stage.current.dataset.flying = '';
    previousFlight.current = flightKey;
    scene.current?.setLayout(layout, mode, focusId, canGoUp, labelMap.current, fly);
  }, [status, mode, viewKey, layout, focusId, canGoUp]);
  useEffect(() => { if (status === 'ready') scene.current?.setRelations(relations); }, [status, layout, relations]);
  useEffect(() => { if (status === 'ready') scene.current?.setImaCoverage(imaCounts); }, [status, imaCounts]);
  useEffect(() => { if (!busy) scene.current?.unlockZoom(); }, [busy]);

  const arrows = { ArrowLeft: 0.14, ArrowRight: -0.14, ArrowUp: -0.11, ArrowDown: 0.11 };
  return <div className="ma-stage" data-mode={mode} data-scene-status={status} data-strunz-tree={treeLayout ? 'true' : undefined} ref={stage}>
    <div className="ma-view" ref={surface} role="region" aria-label={copy.modes[mode]}
      tabIndex={status === 'ready' ? 0 : undefined}
      onKeyDown={event => {
        if (event.key === '+' || event.key === '=' || event.key === '-') {
          event.preventDefault();
          scene.current?.zoom(event.key === '-' ? 'out' : 'in');
        }
        const key = event.key as keyof typeof arrows;
        if (Object.hasOwn(arrows, key)) {
          event.preventDefault();
          scene.current?.rotate(key === 'ArrowLeft' || key === 'ArrowRight' ? arrows[key] : 0,
            key === 'ArrowUp' || key === 'ArrowDown' ? arrows[key] : 0);
        }
      }} />
    {status === 'ready' && <>
      <div className="ma-node-layer" aria-label={copy.browse}>
        {layout.points.map(point => {
          const { node, role, treeParent } = point;
          const key = sceneKey(point);
          const count = imaCounts?.get(node.id);
          const amount = count ? numbers.format(count.count) : '';
          const membership = count?.member ? copy.imaMember : count ? copy.imaMembers + ' ' + amount : '';
          return <button key={key} type="button"
            className="ma-node" data-node-id={node.id} data-node-key={key} data-tree-parent={treeParent}
            data-kind={node.kind} data-active={key === focusId} data-scope={role === 'scope'}
            data-ima-count={imaCounts ? count?.count || 0 : undefined} data-ima-member={count?.member || undefined}
            aria-label={node.name + ', ' + kindCopy[locale][node.kind] + (treeLayout && isAtlasImaKind(node.kind) ? ' IMA' : '')
              + (membership ? ', ' + membership : '')}
            title={node.name} tabIndex={-1}
            ref={element => {
              if (element) labelMap.current.set(key, element);
              else labelMap.current.delete(key);
            }}
            onClick={() => onPick(key)}>
            <span className="ma-node-hit" aria-hidden="true" />
            <span className="ma-node-name">{node.code && !carriesCode(node) && <span>{node.code} · </span>}{node.name}</span>
            {count && <span className="ma-node-ima" aria-hidden="true">{amount}</span>}
          </button>;
        })}
      </div>
      <div className="ma-camera" role="group" aria-label={copy.zoom}>
        <button type="button" title={copy.zoomIn} aria-label={copy.zoomIn} onClick={() => scene.current?.zoom('in')}><Icon name="plus" /></button>
        <button type="button" title={copy.zoomOut} aria-label={copy.zoomOut} onClick={() => scene.current?.zoom('out')}><Icon name="minus" /></button>
        <button type="button" title={copy.reset} aria-label={copy.reset} onClick={() => scene.current?.reset()}><Icon name="reset" /></button>
      </div>
      <p className="ma-gesture-help">{copy.navigationHelp}</p>
    </>}
    {status === 'unavailable' && <div className="ma-stage-fallback" role="status">
      <Icon name={mode} /><p>{copy.unavailable}</p>
    </div>}
    {status === 'loading' && <p className="ma-stage-status" role="status">{copy.loading}</p>}
  </div>;
}

function carriesCode(node: AtlasNode) {
  if (!node.code || !node.name.startsWith(node.code)) return false;
  return /^(?:[.\s:–-]|$)/.test(node.name.slice(node.code.length));
}
