import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { AtlasContext, AtlasDataProvider, AtlasDetail, AtlasHit, AtlasImaCount, AtlasLocale, AtlasPage, AtlasRelation } from './contract.ts';
import { atlasCopy, kindCopy, relationName } from './copy.ts';
import { Icon } from './Icons.tsx';

export function EntryRow({ entry, locale, onClick, current, ima, contextualGroup }: {
  entry: AtlasHit; locale: AtlasLocale; onClick: () => void; current?: boolean; ima?: AtlasImaCount; contextualGroup?: boolean;
}) {
  const copy = atlasCopy[locale];
  const count = ima ? new Intl.NumberFormat(locale).format(ima.count) : '';
  return <li>
    <button type="button" className="ma-entry" data-kind={entry.kind} onClick={onClick} aria-current={current ? 'true' : undefined}
      data-ima-count={ima?.count} data-ima-member={ima?.member || undefined}>
      <span className="ma-entry-marker" aria-hidden="true" />
      <span className="ma-entry-label">{entry.name}<small>{kindCopy[locale][entry.kind]}{contextualGroup && ' IMA'}{entry.code && ' · ' + entry.code}</small></span>
      {ima && <span className="ma-ima-amount" aria-label={ima.member ? copy.imaMember : copy.imaMembers + ' ' + count}>{count}</span>}
      <Icon name="arrow" />
    </button>
  </li>;
}

export function Pager({ locale, offset, nextOffset, total, shown, previous, next, busy }: {
  locale: AtlasLocale; offset: number; nextOffset: number | null; total: number; shown: number;
  previous: () => void; next: () => void; busy?: boolean;
}) {
  const copy = atlasCopy[locale];
  if (!offset && nextOffset === null) return null;
  const numbers = new Intl.NumberFormat(locale);
  return <div className="ma-pager">
    <button type="button" title={copy.earlier} aria-label={copy.earlier}
      disabled={!offset || busy} onClick={previous}><Icon name="arrow" /></button>
    <span>{numbers.format(offset + 1)}–{numbers.format(offset + shown)} / {numbers.format(total)}</span>
    <button type="button" title={copy.later} aria-label={copy.later}
      disabled={nextOffset === null || busy} onClick={next}><Icon name="arrow" /></button>
  </div>;
}

function urlFor(value?: string) {
  if (!value) return undefined;
  try {
    if (value.startsWith('/')) {
      const base = 'https://atlas.invalid';
      const local = new URL(value, base);
      return local.origin === base ? local.pathname + local.search + local.hash : undefined;
    }
    const url = new URL(value);
    if ((url.protocol === 'http:' || url.protocol === 'https:') && !url.username && !url.password) return url.href;
  } catch { /* The host may omit unpublished assets. */ }
  return undefined;
}

export function DetailCard({ entry, locale, detail, failed, canShowRelations, relationsOpen, toggleRelations, viewer, toggleViewer, addresses }: {
  entry: AtlasHit; locale: AtlasLocale; detail: AtlasDetail | null | undefined; failed: boolean;
  canShowRelations: boolean; relationsOpen: boolean; toggleRelations: () => void;
  viewer: boolean; toggleViewer: () => void;
  addresses?: ReactNode;
}) {
  const copy = atlasCopy[locale];
  const viewerRoot = useRef<HTMLDivElement>(null);
  const profile = urlFor(detail?.profileUrl);
  const photo = urlFor(detail?.photo?.src);
  const crystal = urlFor(detail?.crystal?.viewerUrl);
  const cif = urlFor(detail?.crystal?.cifUrl);
  useEffect(() => {
    if (viewer && crystal) viewerRoot.current?.scrollIntoView({ block: 'nearest' });
  }, [viewer, crystal]);
  return <div className="ma-detail" data-selected={entry.id}>
    <p className="ma-detail-kind"><i className="ma-entry-marker" data-kind={entry.kind} aria-hidden="true" />
      {kindCopy[locale][entry.kind]}{entry.code && <span className="ma-code">{entry.code}</span>}</p>
    <h2>{entry.name}</h2>
    {entry.kind === 'unplaced' && <p className="ma-muted">{copy.noPosition}</p>}
    {detail?.formula && <dl className="ma-facts"><dt>{copy.formula}</dt><dd>{detail.formula}</dd></dl>}
    {detail?.reviewState && <p className="ma-review">{copy.statuses[detail.reviewState]}</p>}
    {addresses}
    {photo && detail?.photo && <figure className="ma-photo">
      <img src={photo} alt={detail.photo.alt || copy.photo} loading="lazy" referrerPolicy="no-referrer" />
      <figcaption>{detail.photo.credit}</figcaption>
    </figure>}
    {(profile || crystal || cif || canShowRelations) && <div className="ma-detail-actions">
      {profile && <a href={profile} target="_blank" rel="noreferrer">{copy.profile}<Icon name="external" /></a>}
      {canShowRelations && <button type="button" aria-expanded={relationsOpen} onClick={toggleRelations}>
        <Icon name="links" />{copy.relations}</button>}
      {crystal && <button type="button" aria-expanded={viewer} onClick={toggleViewer}>
        <Icon name={viewer ? 'close' : 'logo'} />{viewer ? copy.closeStructure : copy.openStructure}</button>}
      {cif && <a href={cif} target="_blank" rel="noreferrer">{copy.cif}<Icon name="external" /></a>}
    </div>}
    {detail?.crystal?.baseMineralName && <p className="ma-muted">{copy.baseStructure} · {detail.crystal.baseMineralName}</p>}
    {detail?.crystal?.scientificReview && <p className="ma-review">{copy.reviewModel}</p>}
    {viewer && crystal && <div className="ma-crystal" ref={viewerRoot}>
      <iframe src={crystal} title={copy.structure} loading="lazy" referrerPolicy="no-referrer" allow="fullscreen" />
      <a href={crystal} target="_blank" rel="noreferrer">{copy.structure}<Icon name="external" /></a>
    </div>}
    {failed && <p role="status" className="ma-muted">{copy.requestError}</p>}
  </div>;
}

type PageState<T> = { offset: number; value?: AtlasPage<T>; error?: boolean };

export function Relationships({ provider, context, id, onOverlay, onPick }: {
  provider: AtlasDataProvider; context: AtlasContext; id: string;
  onOverlay: (value: AtlasRelation[]) => void; onPick: (id: string) => void;
}) {
  const copy = atlasCopy[context.locale];
  const [relation, setRelation] = useState<AtlasRelation>();
  const [relationOffsets, setRelationOffsets] = useState([0]);
  const [memberOffsets, setMemberOffsets] = useState([0]);
  const [list, setList] = useState<PageState<AtlasRelation>>();
  const [members, setMembers] = useState<PageState<AtlasHit>>();
  const offset = relationOffsets.at(-1)!;
  const memberOffset = memberOffsets.at(-1)!;
  useEffect(() => {
    if (!provider.getRelations) return;
    const abort = new AbortController();
    void provider.getRelations(context, id, offset, abort.signal).then(value => {
      if (!abort.signal.aborted) { setList({ value, offset }); onOverlay(value.items); }
    }).catch(() => {
      if (!abort.signal.aborted) { setList({ error: true, offset }); onOverlay([]); }
    });
    return () => { abort.abort(); onOverlay([]); };
  }, [provider, context, id, offset, onOverlay]);
  useEffect(() => {
    if (!provider.getRelationMembers || !relation) return;
    const abort = new AbortController();
    void provider.getRelationMembers(context, id, relation.id, memberOffset, abort.signal).then(value => {
      if (!abort.signal.aborted) setMembers({ value, offset: memberOffset });
    }).catch(() => { if (!abort.signal.aborted) setMembers({ error: true, offset: memberOffset }); });
    return () => abort.abort();
  }, [provider, context, id, relation, memberOffset]);

  const current = list?.offset === offset ? list : undefined;
  const currentMembers = members?.offset === memberOffset ? members : undefined;
  return <section className="ma-relations" aria-label={copy.relations}>
    {!current && <p role="status" className="ma-muted">{copy.loading}</p>}
    {current?.error && <p role="status" className="ma-muted">{copy.requestError}</p>}
    {current?.value && <>
      {current.value.items.length === 0 && <p className="ma-muted">{copy.noRelations}</p>}
      <ul className="ma-entry-list">
        {current.value.items.map(item => <li key={item.id}>
          <button type="button" className="ma-entry" data-relation={item.category}
            aria-expanded={relation?.id === item.id}
            onClick={() => {
              setMembers(undefined); setMemberOffsets([0]);
              setRelation(relation?.id === item.id ? undefined : item);
            }}>
            <span className="ma-entry-marker" aria-hidden="true" />
            <span className="ma-entry-label">{item.name}<small>{relationName(item.type, context.locale)} · {item.memberCount}</small></span>
            <Icon name="arrow" />
          </button>
          {relation?.id === item.id && provider.getRelationMembers && <div className="ma-members">
            {currentMembers?.error ? <p role="status" className="ma-muted">{copy.requestError}</p>
              : !currentMembers?.value ? <p role="status" className="ma-muted">{copy.loading}</p>
              : currentMembers.value.items.length === 0 ? <p className="ma-muted">{copy.empty}</p>
              : <>
                <ul className="ma-entry-list" aria-label={copy.relationMembers}>
                  {currentMembers.value.items.map(member => <EntryRow key={member.id} entry={member} locale={context.locale} onClick={() => onPick(member.id)} />)}
                </ul>
                <Pager locale={context.locale} offset={memberOffset} total={currentMembers.value.total}
                  shown={currentMembers.value.items.length} nextOffset={currentMembers.value.nextOffset}
                  previous={() => setMemberOffsets(memberOffsets.slice(0, -1))}
                  next={() => setMemberOffsets([...memberOffsets, currentMembers.value!.nextOffset!])} />
              </>}
          </div>}
        </li>)}
      </ul>
      <Pager locale={context.locale} offset={offset} total={current.value.total}
        shown={current.value.items.length} nextOffset={current.value.nextOffset}
        previous={() => { setRelation(undefined); setRelationOffsets(relationOffsets.slice(0, -1)); }}
        next={() => { setRelation(undefined); setRelationOffsets([...relationOffsets, current.value!.nextOffset!]); }} />
    </>}
  </section>;
}
