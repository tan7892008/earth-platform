import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { isAtlasImaKind } from './contract.ts';
import type {
  AtlasDataProvider, AtlasHit, AtlasImaCoverage, AtlasImaGroup, AtlasLocale, AtlasNode,
} from './contract.ts';
import { atlasCopy, kindCopy } from './copy.ts';
import { Icon } from './Icons.tsx';

export type ImaSelection = Pick<AtlasHit, 'id' | 'name'>;

export function useImaCoverage(provider: AtlasDataProvider, locale: AtlasLocale, groupId: string | undefined, ids: string[]) {
  const key = groupId ? JSON.stringify([locale, groupId, ids]) : '';
  const [result, setResult] = useState<{ provider: AtlasDataProvider; key: string; coverage: AtlasImaCoverage | null }>();
  useEffect(() => {
    if (!groupId || !provider.getImaCoverage) return;
    const abort = new AbortController();
    void provider.getImaCoverage(locale, groupId, ids, abort.signal).then(coverage => {
      if (!abort.signal.aborted) setResult({ provider, key, coverage });
    }).catch(() => {
      if (!abort.signal.aborted) setResult({ provider, key, coverage: null });
    });
    return () => abort.abort();
  }, [provider, locale, groupId, ids, key]);
  const current = result?.provider === provider && result.key === key ? result : undefined;
  const counts = useMemo(() => current?.coverage ? new Map(current.coverage.entries.map(entry => [entry.id, entry])) : undefined,
    [current]);
  return { group: current?.coverage?.group, counts, loading: Boolean(key && !current), failed: current?.coverage === null };
}

export function ImaPicker({ locale, provider, selection, match, loading, failed, onSelect }: {
  locale: AtlasLocale; provider: AtlasDataProvider; selection?: ImaSelection; match?: AtlasImaGroup;
  loading: boolean; failed: boolean; onSelect: (group: ImaSelection | undefined) => void;
}) {
  const copy = atlasCopy[locale];
  const popupId = useId();
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const key = JSON.stringify([locale, query.trim()]);
  const [packet, setPacket] = useState<{ provider: AtlasDataProvider; key: string; items: AtlasImaGroup[] | null }>();
  const current = packet?.provider === provider && packet.key === key ? packet : undefined;
  const numbers = new Intl.NumberFormat(locale);
  useEffect(() => { if (open) input.current?.focus(); }, [open]);

  useEffect(() => {
    if (!open || !provider.searchImaGroups) return;
    const abort = new AbortController();
    const timer = window.setTimeout(() => {
      void provider.searchImaGroups!(locale, query.trim(), abort.signal).then(items => {
        if (!abort.signal.aborted) setPacket({ provider, key, items });
      }).catch(() => { if (!abort.signal.aborted) setPacket({ provider, key, items: null }); });
    }, query.trim() ? 150 : 0);
    return () => { window.clearTimeout(timer); abort.abort(); };
  }, [provider, locale, open, query, key]);

  function select(group: AtlasImaGroup) {
    onSelect(group);
    setOpen(false);
    setQuery('');
    trigger.current?.focus();
  }

  return <div className="ma-ima-tool" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={event => {
    if (event.key !== 'Escape' || !open) return;
    event.preventDefault();
    setOpen(false);
    trigger.current?.focus();
  }}>
    <div className="ma-ima-control">
      <button type="button" ref={trigger} className="ma-ima-trigger" aria-label={copy.imaOverlay} title={copy.imaOverlay}
        aria-expanded={open} aria-controls={open ? popupId : undefined} data-group-selected={Boolean(selection)}
        onClick={() => setOpen(value => !value)}>
        <span className="ma-ima-symbol" aria-hidden="true" />
        <span>{match?.name || selection?.name || copy.imaOverlay}</span>
      </button>
      {selection && <button type="button" className="ma-ima-clear" aria-label={copy.imaClear} title={copy.imaClear}
        onClick={() => { onSelect(undefined); setOpen(false); trigger.current?.focus(); }}><Icon name="close" /></button>}
    </div>
    {open && <form id={popupId} className="ma-ima-popup" role="search" aria-label={copy.imaOverlay} onSubmit={event => {
      event.preventDefault();
      const first = current?.items?.[0];
      if (first) select(first);
    }}>
      <label className="ma-ima-input">
        <Icon name="search" />
        <input ref={input} type="search" aria-label={copy.imaSearch} placeholder={copy.imaSearch}
          maxLength={160} autoComplete="off" value={query} onChange={event => setQuery(event.target.value)} />
      </label>
      <ul className="ma-ima-options">
        {current?.items?.map(group => <li key={group.id}>
          <button type="button" onClick={() => select(group)} aria-pressed={selection?.id === group.id}>
            <span>{group.name}<small>{kindCopy[locale][group.kind]}</small></span>
            <span aria-label={copy.imaMembers + ' ' + numbers.format(group.memberCount)}>{numbers.format(group.memberCount)}</span>
          </button>
        </li>)}
      </ul>
      {!current?.items?.length && <p role="status">{!current ? copy.searchLoading : current.items ? copy.searchEmpty : copy.searchError}</p>}
    </form>}
    {selection && !open && <span className="ma-ima-status" role="status">
      {failed ? copy.requestError : loading ? copy.loading : match ? copy.imaMembers + ' · ' + numbers.format(match.memberCount) : ''}
    </span>}
  </div>;
}

function pathLabel(nodes: AtlasNode[]) {
  return nodes.map(node => {
    if (node.code && !node.name.startsWith(node.code)) return node.code + ' · ' + node.name;
    return node.name;
  }).join(' › ');
}

export function MineralAddresses({ provider, locale, id, layer, path, activeGroup, onShowGroup }: {
  provider: AtlasDataProvider; locale: AtlasLocale; id: string; layer: 'strunz' | 'ima'; path: AtlasNode[];
  activeGroup?: string; onShowGroup?: (group: ImaSelection) => void;
}) {
  const copy = atlasCopy[locale];
  const other = layer === 'strunz' ? 'ima' : 'strunz';
  const key = JSON.stringify([other, id, locale]);
  const [packet, setPacket] = useState<{ provider: AtlasDataProvider; key: string; path: AtlasNode[] | null; failed?: boolean }>();
  const current = packet?.provider === provider && packet.key === key ? packet : undefined;
  useEffect(() => {
    const abort = new AbortController();
    void provider.locate({ layer: other, locale }, id, abort.signal).then(address => {
      if (!abort.signal.aborted) setPacket({ provider, key, path: address });
    }).catch(() => { if (!abort.signal.aborted) setPacket({ provider, key, path: null, failed: true }); });
    return () => abort.abort();
  }, [provider, other, locale, id, key]);
  const strunz = layer === 'strunz' ? path : current?.path;
  const ima = layer === 'ima' ? path : current?.path;
  const groups = ima?.filter(node => isAtlasImaKind(node.kind));
  return <section className="ma-addresses" aria-label={copy.mineralAddresses}>
    <dl>
      <dt>Strunz</dt>
      <dd>{strunz?.length ? pathLabel(strunz) : current?.failed ? copy.requestError : strunz || current ? copy.noPosition : copy.loading}</dd>
      <dt>{copy.imaRoute}</dt>
      <dd>{groups?.length ? <ol className="ma-group-path">
        {groups.map(node => <li key={node.id}>
          {onShowGroup ? <button type="button" aria-pressed={node.id === activeGroup} onClick={() => onShowGroup(node)}>
            {node.name}
          </button> : <span>{node.name}</span>}
        </li>)}
      </ol> : current?.failed ? copy.requestError : ima || current ? copy.noImaRoute : copy.loading}</dd>
    </dl>
  </section>;
}
