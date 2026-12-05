import { useEffect, useRef, useState } from 'react';
import {
  ApiError,
  fetchEntityHistory,
  fetchFactHistory,
  fetchOrgDetail,
  setFactStatus,
  type AuditRow,
} from '../../lib/api';
import { mapEntryError } from '../entry/model';
import type { OrgDetailRow, OrgFactRow } from '../../lib/types';
import { factView, type FactSegment } from './triple';
import { formatFactWhen, precisionSpan } from './format';
import { PREDICATE_LABEL } from './layout';
import { groupFacts } from './facts';
import { SourceList } from './SourceList';

// Keys come from the pg enum public.org_kind (0001_init.sql).
const KIND_LABEL: Record<string, string> = {
  company: '公司',
  lab: '实验室',
  program: '项目',
  team: '团队',
  government: '政府',
  other: '其他',
  party: '政党',
};

interface DetailDrawerProps {
  orgId: string;
  nameById: Map<string, string>;
  /** Canonical share link for the current state, built by the URL-state controller. */
  copyUrl: string;
  onClose: () => void;
  onFocus: (id: string) => void;
  canEdit?: boolean;
}

/**
 * One end of a triple: emphasised when it is the object being viewed; a public
 * org or person is navigable (T-024 added the person screen), and a gated end
 * renders its explicit fallback text instead of disappearing.
 */
export function FactEndView({ seg, onFocus }: { seg: FactSegment; onFocus: (id: string) => void }) {
  if (seg.focusable && seg.end.id) {
    return (
      <button className={seg.emphasized ? 'linklike self-end' : 'linklike'} onClick={() => onFocus(seg.end.id!)}>
        {seg.text}
      </button>
    );
  }
  return <span className={seg.emphasized ? 'self-end' : undefined}>{seg.text}</span>;
}

/** One fact body: triple, when, sources/provenance or an explicit `无来源`. */
function FactBody({
  fact,
  orgId,
  onFocus,
  onStatus,
  canEdit,
}: {
  fact: OrgFactRow;
  orgId: string;
  onFocus: (id: string) => void;
  onStatus: (fact: OrgFactRow) => void;
  canEdit?: boolean;
}) {
  // org_detail resolves BOTH ends server-side. factView fixes the order
  // (subject first) so viewing the object side cannot invert the sentence.
  const view = factView(fact, orgId);
  const label = fact.label_zh ?? PREDICATE_LABEL[fact.predicate] ?? fact.predicate;
  const when = formatFactWhen(fact.start_date, fact.start_precision, fact.end_date, fact.end_precision);
  const interval = precisionSpan(fact.start_date, fact.start_precision);
  const unsourced = fact.no_source || fact.sources.length === 0;

  return (
    <div className="fact">
      <div className="fact-head">
        <span className="fact-triple">
          <FactEndView seg={view.subject} onFocus={onFocus} />
          <span className="predicate"> · {label}</span>
          {view.object && (
            <>
              <span className="predicate"> · </span>
              <FactEndView seg={view.object} onFocus={onFocus} />
            </>
          )}
        </span>
        <span className="fact-when" title={interval ? `${interval.from} – ${interval.to}` : undefined}>
          {when}
          {canEdit && (
            <button className="ghost fact-status" onClick={() => onStatus(fact)}>
              {fact.status === 'disputed' ? '恢复发布' : '标记争议'}
            </button>
          )}
          {fact.start_precision === 'unknown' && <span className="precision">（精度未知）</span>}
          {fact.status === 'disputed' && <span className="badge disputed">争议</span>}
        </span>
      </div>
      <SourceList sources={fact.sources} unsourced={unsourced} />
    </div>
  );
}

function FactItem({
  fact,
  orgId,
  onFocus,
  onStatus,
  canEdit,
}: {
  fact: OrgFactRow;
  orgId: string;
  onFocus: (id: string) => void;
  onStatus: (fact: OrgFactRow) => void;
  canEdit?: boolean;
}) {
  return (
    <li className="fact-row">
      <FactBody fact={fact} orgId={orgId} onFocus={onFocus} onStatus={onStatus} canEdit={canEdit} />
    </li>
  );
}

/** One conflict group: same conflict_key, equal columns, no winner (FR-004). */
function ConflictItem({
  facts,
  orgId,
  onFocus,
  onStatus,
  canEdit,
}: {
  facts: OrgFactRow[];
  orgId: string;
  onFocus: (id: string) => void;
  onStatus: (fact: OrgFactRow) => void;
  canEdit?: boolean;
}) {
  const view = factView(facts[0], orgId);
  const label = facts[0].label_zh ?? PREDICATE_LABEL[facts[0].predicate] ?? facts[0].predicate;
  return (
    <li className="fact-row conflict">
      <div className="conflict-title">
        {view.subject.text} · {label}
        {view.object ? ` · ${view.object.text}` : ''}
        <span className="muted"> · 两说并存</span>
      </div>
      <div className="conflict-grid">
        {facts.map((fact) => (
          <FactBody key={fact.id} fact={fact} orgId={orgId} onFocus={onFocus} onStatus={onStatus} canEdit={canEdit} />
        ))}
      </div>
    </li>
  );
}

/** S-07 detail drawer (T-006): one org, its published and disputed facts and their sources. */
export function DetailDrawer({ orgId, nameById, copyUrl, onClose, onFocus, canEdit }: DetailDrawerProps) {
  const [detail, setDetail] = useState<OrgDetailRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [copyState, setCopyState] = useState<'idle' | 'done' | 'failed'>('idle');
  const [statusError, setStatusError] = useState<string | null>(null);
  const [history, setHistory] = useState<AuditRow[]>([]);
  const copyTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    setDetail(null);
    setCopyState('idle');
    fetchOrgDetail(orgId)
      .then((d) => {
        if (alive) setDetail(d);
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof ApiError ? e.message : String(e));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [orgId, attempt]);

  useEffect(() => {
    if (!detail) return;
    let alive = true;
    Promise.all([fetchFactHistory(detail.facts.map((fact) => fact.id)), fetchEntityHistory('org', orgId)])
      .then(([factRows, orgRows]) => {
        if (alive) setHistory([...factRows, ...orgRows].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 50));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [detail, orgId]);

  const changeStatus = async (fact: OrgFactRow) => {
    setStatusError(null);
    try {
      await setFactStatus(fact.id, fact.status === 'disputed' ? 'published' : 'disputed', null);
      setAttempt((n) => n + 1);
    } catch (e) {
      setStatusError(mapEntryError(e instanceof Error ? e.message : String(e)));
    }
  };

  const copy = async () => {
    setCopyState('idle');
    try {
      await navigator.clipboard.writeText(copyUrl);
      setCopyState('done');
    } catch {
      setCopyState('failed');
    }
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopyState('idle'), 2500);
  };

  return (
    <aside className="drawer" aria-label="对象详情">
      <div className="drawer-head">
        <h2>{detail?.name ?? nameById.get(orgId) ?? '对象详情'}</h2>
        <button className="ghost" onClick={onClose} aria-label="关闭详情">
          ×
        </button>
      </div>

      {loading && <p className="muted">载入详情…</p>}
      {error && (
        <div role="alert">
          <p className="error">{error}</p>
          <button className="ghost" onClick={() => setAttempt((n) => n + 1)}>
            重试
          </button>
        </div>
      )}
      {!loading && !error && !detail && <p className="muted">该对象不存在，或当前账号看不到它的详情。</p>}

      {detail && (
        <>
          <p className="meta">
            {KIND_LABEL[detail.kind] ?? detail.kind}
            {' · '}
            {detail.country_code ?? '国家未知'}
            {' · 成立 '}
            {formatFactWhen(detail.founded_date, detail.founded_precision, null, null)}
          </p>
          <div className="drawer-actions">
            <button className="ghost" onClick={() => void copy()}>
              {copyState === 'done' ? '已复制' : copyState === 'failed' ? '复制失败' : '复制链接'}
            </button>
            <span className="muted">{copyState === 'failed' ? '请手动复制地址栏' : '地址栏链接可直接分享'}</span>
          </div>

          <h3>
            事实与来源 <span className="muted">({detail.facts.length})</span>
          </h3>
          {detail.facts.length === 0 ? (
            <p className="muted">暂无已发布或争议事实（可能未录入，或对当前账号不可见）。</p>
          ) : (
            <ul className="facts">
              {groupFacts(detail.facts).map((group) =>
                group.conflict ? (
                  <ConflictItem
                    key={`conflict-${group.key}`}
                    facts={group.facts}
                    orgId={orgId}
                    onFocus={onFocus}
                    onStatus={(fact) => void changeStatus(fact)}
                    canEdit={canEdit}
                  />
                ) : (
                  <FactItem
                    key={group.facts[0].id}
                    fact={group.facts[0]}
                    orgId={orgId}
                    onFocus={onFocus}
                    onStatus={(fact) => void changeStatus(fact)}
                    canEdit={canEdit}
                  />
                ),
              )}
            </ul>
          )}
          {statusError && (
            <p className="error" role="alert">
              {statusError}
            </p>
          )}
          {history.length > 0 && (
            <>
              <h3>编辑历史</h3>
              <ul className="history">
                {history.map((row) => (
                  <li key={row.id}>
                    <span className="muted">{new Date(row.at).toLocaleString()}</span> · {row.actor_email ?? '—'} ·{' '}
                    {row.action} · {historySummary(row.summary)}
                  </li>
                ))}
              </ul>
            </>
          )}
          {detail.notes && <p className="notes">{detail.notes}</p>}
        </>
      )}
    </aside>
  );
}

/** Render an audit summary ({field:{from,to}}) as one short line (FR-007). */
function historySummary(summary: Record<string, unknown>): string {
  return Object.entries(summary)
    .map(([key, value]) => {
      if (value && typeof value === 'object' && 'from' in (value as object) && 'to' in (value as object)) {
        const pair = value as { from: unknown; to: unknown };
        return `${key}: ${String(pair.from ?? '—')} → ${String(pair.to ?? '—')}`;
      }
      return `${key}: ${String(value ?? '—')}`;
    })
    .join(' · ');
}
