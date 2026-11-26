import { useEffect, useId, useState } from 'react';
import type { AtlasContext, AtlasDataProvider, AtlasHit } from './contract.ts';
import { atlasCopy, kindCopy } from './copy.ts';
import { Icon } from './Icons.tsx';

export function AtlasSearch({ context, provider, onPick }: {
  context: AtlasContext; provider: AtlasDataProvider; onPick: (id: string) => void;
}) {
  const listId = useId();
  const locale = context.locale;
  const copy = atlasCopy[locale];
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const normalized = query.trim();
  const key = JSON.stringify([locale, context.layer, normalized]);
  const [result, setResult] = useState<{ key: string; status: 'result' | 'error'; items: AtlasHit[] }>();
  useEffect(() => {
    if (!open || !normalized) return;
    const abort = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const items = await provider.search(context, normalized, abort.signal);
        if (!abort.signal.aborted) setResult({ key, status: 'result', items: items.slice(0, 12) });
      } catch {
        if (!abort.signal.aborted) setResult({ key, status: 'error', items: [] });
      }
    }, 170);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [provider, key, open, normalized, context]);
  const expanded = open && !!normalized;
  const current = result?.key === key ? result : undefined;
  const hits = current?.items || [];

  function pick(hit: AtlasHit) {
    setQuery('');
    setOpen(false);
    setActive(-1);
    onPick(hit.id);
  }

  return <form className="ma-search" role="search" onSubmit={event => {
    event.preventDefault();
    const hit = hits[Math.max(active, 0)];
    if (expanded && hit) pick(hit);
  }} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setActive(-1); }
  }}>
    <Icon name="search" />
    <input role="combobox" type="search" aria-label={copy.search} placeholder={copy.search} value={query} maxLength={160}
      aria-autocomplete="list" aria-expanded={expanded} aria-controls={expanded ? listId : undefined}
      aria-activedescendant={expanded && hits[active] ? listId + '-' + active : undefined}
      autoComplete="off" spellCheck={false} onFocus={() => setOpen(true)}
      onChange={event => { setQuery(event.target.value); setOpen(true); setActive(-1); }}
      onKeyDown={event => {
        if (event.key === 'Escape') { setOpen(false); setActive(-1); }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          setOpen(true);
          if (hits.length) setActive(index => event.key === 'ArrowDown' ? (index + 1) % hits.length
            : (index <= 0 ? hits.length - 1 : index - 1));
        }
      }} />
    {expanded && <div className="ma-suggestions">
      <ul id={listId} role="listbox" aria-label={copy.search} aria-busy={!current}>
        {hits.map((hit, index) => <li key={hit.id} role="presentation">
          <button type="button" role="option" id={listId + '-' + index} onClick={() => pick(hit)}
            tabIndex={-1} aria-selected={index === active}>
            <span>{hit.name}<small>{kindCopy[locale][hit.kind]}</small></span>
            {hit.code && <span className="ma-code">{hit.code}</span>}
          </button>
        </li>)}
      </ul>
      {!hits.length && <p role="status">{!current ? copy.searchLoading : current.status === 'error' ? copy.searchError : copy.searchEmpty}</p>}
    </div>}
  </form>;
}
