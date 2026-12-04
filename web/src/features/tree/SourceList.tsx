import { useEffect, useRef, useState } from 'react';
import type { OrgSourceRow } from '../../lib/types';
import { citationLine } from './facts';

/** Copy one source as a one-line citation (FR-002). */
export function CitationButton({ source }: { source: OrgSourceRow }) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle');
  const timer = useRef<number | null>(null);
  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(citationLine(source));
      setState('done');
    } catch {
      setState('failed');
    }
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), 2500);
  };
  return (
    <button className="ghost" onClick={() => void copy()}>
      {state === 'done' ? '已复制引文' : state === 'failed' ? '复制失败' : '复制引文'}
    </button>
  );
}

/**
 * Sources for one fact: author/page/published_at/accessed_at labelled
 * separately, or the explicit `无来源` marker (FR-001). Shared by the org and
 * person drawers so both screens state provenance the same way.
 */
export function SourceList({ sources, unsourced }: { sources: OrgSourceRow[]; unsourced: boolean }) {
  if (unsourced) {
    return (
      <div className="fact-source">
        <span className="badge nosource" title="这条事实没有来源记录">无来源</span>
      </div>
    );
  }
  return (
    <div className="fact-source">
      <ul className="sources">
        {sources.map((source, i) => (
          <li key={`${source.title}-${i}`}>
            {source.author && <span>{source.author} · </span>}
            {source.url ? (
              <a href={source.url} target="_blank" rel="noreferrer">{source.title}</a>
            ) : (
              <span>{source.title}</span>
            )}
            {source.kind && <span className="muted">（{source.kind}）</span>}
            {source.page && <span className="muted"> · {source.page}</span>}
            {source.locator && <span className="muted"> · {source.locator}</span>}
            {source.published_at && <span className="muted"> · 出版 {source.published_at.slice(0, 10)}</span>}
            {source.accessed_at && <span className="muted"> · 访问 {source.accessed_at.slice(0, 10)}</span>}
            {source.quote && <q className="quote">{source.quote}</q>}
            <CitationButton source={source} />
          </li>
        ))}
      </ul>
    </div>
  );
}
