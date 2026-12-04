import { useEffect, useRef, useState } from 'react';
import { searchEntities, type SearchHitRow } from '../../lib/api';
import { groupHits } from './model';

interface SearchBoxProps {
  onPick: (id: string) => void;
}

/**
 * S-05 search (T-013b). `/` focuses the box (ux.md); results are grouped
 * org/person with an alias-hit label. Selecting a result focuses it and pushes
 * a history entry (FR-024) — the caller decides the focus write.
 */
export function SearchBox({ onPick }: SearchBoxProps) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHitRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/') return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      inputRef.current?.focus();
    };
    const onDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q === '') {
      setHits([]);
      setError(null);
      setPending(false);
      return;
    }
    setPending(true);
    let alive = true;
    const timer = window.setTimeout(() => {
      searchEntities(q)
        .then((rows) => {
          if (!alive) return;
          setHits(rows);
          setError(null);
          setPending(false);
        })
        .catch((e: unknown) => {
          if (!alive) return;
          setError(e instanceof Error ? e.message : String(e));
          setPending(false);
        });
    }, 200);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  const { orgs, persons } = groupHits(hits);

  const pick = (hit: SearchHitRow) => {
    setOpen(false);
    setQuery('');
    onPick(hit.entity_id);
  };

  const group = (title: string, rows: SearchHitRow[]) =>
    rows.length > 0 && (
      <div className="search-group" role="group" aria-label={title}>
        <p className="muted">{title}</p>
        <ul>
          {rows.map((hit) => (
            <li key={`${hit.entity_kind}-${hit.entity_id}`}>
              <button className="linklike" onClick={() => pick(hit)}>
                {hit.name}
                {hit.matched_alias && <span className="badge alias">别名 {hit.matched_alias}</span>}
              </button>
            </li>
          ))}
        </ul>
      </div>
    );

  return (
    <div className="search" ref={containerRef}>
      <input
        ref={inputRef}
        value={query}
        aria-label="搜索组织或人物"
        aria-expanded={open}
        placeholder="搜索组织或人物（/ 聚焦）"
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            // Closing the results must not also clear the focused object.
            e.stopPropagation();
            setOpen(false);
            inputRef.current?.blur();
          }
        }}
      />
      {open && query.trim() !== '' && (
        <div className="search-results" aria-live="polite">
          {error ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : pending && hits.length === 0 ? (
            <p className="muted">搜索中…</p>
          ) : hits.length === 0 ? (
            <p className="muted">没有匹配的组织或人物。</p>
          ) : (
            <>
              {pending && <p className="muted">搜索中…</p>}
              {group('组织', orgs)}
              {group('人物', persons)}
            </>
          )}
        </div>
      )}
    </div>
  );
}
