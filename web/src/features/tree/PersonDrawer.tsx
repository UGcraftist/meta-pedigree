import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, fetchPersonDetail, fetchRolePredicates } from '../../lib/api';
import type { OrgFactRow, PersonDetailRow } from '../../lib/types';
import { formatFactWhen } from './format';
import { PREDICATE_LABEL } from './layout';
import { factView } from './triple';
import { FactEndView } from './DetailDrawer';
import { latestRole, roleFreshness, roleTimeline, shiftDay, type RoleGap, type RoleSlot } from './roleTimeline';
import { SourceList } from './SourceList';

interface PersonDrawerProps {
  personId: string;
  copyUrl: string;
  onClose: () => void;
  onFocus: (id: string) => void;
  /** the id is not a visible person: clear the focus with a notice, never guess */
  onMissing: () => void;
  /** a person did resolve: the screen may drop a stale "ignored focus" notice */
  onLoaded: () => void;
}

const PRECISION_LETTER: Record<string, string> = { day: 'D', month: 'M', year: 'Y', unknown: '?' };

function precisionTag(precision: string | null): string {
  return precision ? `(${PRECISION_LETTER[precision] ?? precision})` : '';
}

function RoleItem({ slot, stale, onFocus }: { slot: RoleSlot; stale: boolean; onFocus: (id: string) => void }) {
  // AC lists 精度: every displayed date carries its precision letter.
  const when = `${slot.startText ?? '时间未知'}${precisionTag(slot.startPrecision)} – ${
    slot.endText ?? '时间未知'
  }${precisionTag(slot.endPrecision)}`;
  return (
    <li className={`role${slot.disputed ? ' disputed' : ''}`}>
      <div className="role-head">
        <span className="role-when">{when}</span>
        {/* FR-019: only the latest role carries the staleness badge */}
        {stale && (
          <span className="badge stale" title="最新来源的访问日期已超过一年">
            过期
          </span>
        )}
        {slot.disputed && <span className="badge disputed">争议</span>}
      </div>
      {slot.facts.map((fact) => {
        const factRole = typeof fact.attrs?.role === 'string' ? fact.attrs.role : null;
        return (
          <div className="role-fact" key={fact.id}>
            <div className="role-line">
              {slot.orgId ? (
                <button className="linklike" onClick={() => onFocus(slot.orgId!)}>
                  {slot.orgName ?? '组织不可见'}
                </button>
              ) : (
                <span className="muted">（组织未公开）</span>
              )}
              {factRole && <span className="muted"> · {factRole}</span>}
              {slot.disputed && (
                <span className="muted">
                  {' · '}
                  {formatFactWhen(fact.start_date, fact.start_precision, fact.end_date, fact.end_precision)}
                  {precisionTag(fact.start_precision)}
                  {fact.end_date ? precisionTag(fact.end_precision) : ''}
                </span>
              )}
            </div>
            <SourceList sources={fact.sources} unsourced={fact.no_source || fact.sources.length === 0} />
          </div>
        );
      })}
      {slot.undecidable && <p className="muted">这条角色的日期精度无法确定，不绘制时间带，也不在其两侧画缺口。</p>}
    </li>
  );
}

/** Facts that are not roles: kept visible so nothing on the person disappears (FR-009). */
function OtherFact({ fact, personId, onFocus }: { fact: OrgFactRow; personId: string; onFocus: (id: string) => void }) {
  const view = factView(fact, personId);
  const label = fact.label_zh ?? PREDICATE_LABEL[fact.predicate] ?? fact.predicate;
  return (
    <li className="fact-row">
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
          <span className="fact-when">
            {formatFactWhen(fact.start_date, fact.start_precision, fact.end_date, fact.end_precision)}
            {precisionTag(fact.start_precision)}
            {fact.end_date ? precisionTag(fact.end_precision) : ''}
            {fact.status === 'disputed' && <span className="badge disputed">争议</span>}
          </span>
        </div>
        <SourceList sources={fact.sources} unsourced={fact.no_source || fact.sources.length === 0} />
      </div>
    </li>
  );
}

/** S-07 person screen (T-024): roles over time, gaps, the latest as-of, other facts. */
export function PersonDrawer({ personId, copyUrl, onClose, onFocus, onMissing, onLoaded }: PersonDrawerProps) {
  const [detail, setDetail] = useState<PersonDetailRow | null>(null);
  const [rolePredicates, setRolePredicates] = useState<Set<string> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [copyState, setCopyState] = useState<'idle' | 'done' | 'failed'>('idle');
  const copyTimer = useRef<number | null>(null);
  const missingRef = useRef(false);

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
    missingRef.current = false;
    Promise.all([fetchPersonDetail(personId), fetchRolePredicates()])
      .then(([row, predicates]) => {
        if (!alive) return;
        setDetail(row);
        setRolePredicates(predicates);
        if (row) onLoaded();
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
  }, [personId, attempt, onLoaded]);

  // An unknown id must clear the focus with a notice; a network error must not.
  useEffect(() => {
    if (loading || error || detail !== null || missingRef.current) return;
    missingRef.current = true;
    onMissing();
  }, [loading, error, detail, onMissing]);

  const timeline = useMemo(
    () => (detail && rolePredicates ? roleTimeline(detail.facts, rolePredicates) : null),
    [detail, rolePredicates],
  );
  const latest = useMemo(() => (timeline ? latestRole(timeline.roles) : null), [timeline]);
  const freshness = useMemo(() => roleFreshness(latest, new Date()), [latest]);
  const gapByAfter = useMemo(() => {
    const map = new Map<string, RoleGap>();
    for (const gap of timeline?.gaps ?? []) map.set(gap.afterKey, gap);
    return map;
  }, [timeline]);
  // Derived inside roleTimeline so a fact never falls between the two lists.
  const otherFacts = timeline?.others ?? [];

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
    <aside className="drawer" aria-label="人物详情">
      <div className="drawer-head">
        <h2>{detail?.name ?? '人物详情'}</h2>
        <button className="ghost" onClick={onClose} aria-label="关闭详情">
          ×
        </button>
      </div>

      {loading && <p className="muted">载入人物详情…</p>}
      {error && (
        <div role="alert">
          <p className="error">{error}</p>
          <button className="ghost" onClick={() => setAttempt((n) => n + 1)}>
            重试
          </button>
        </div>
      )}

      {detail && timeline && (
        <>
          <p className="meta">
            {detail.country_code ?? '国家未知'}
            {detail.aliases && detail.aliases.length > 0 && ` · 别名：${detail.aliases.join('、')}`}
            {detail.birth_date && ` · 生 ${detail.birth_date.slice(0, 4)}`}
            {detail.death_date && ` · 卒 ${detail.death_date.slice(0, 4)}`}
          </p>
          <div className="drawer-actions">
            <button className="ghost" onClick={() => void copy()}>
              {copyState === 'done' ? '已复制' : copyState === 'failed' ? '复制失败' : '复制链接'}
            </button>
            <span className="muted">{copyState === 'failed' ? '请手动复制地址栏' : '地址栏链接可直接分享'}</span>
          </div>

          <p className="muted freshness">
            {freshness.asOf
              ? `最新角色（${latest?.orgName ?? '组织不可见'}）最近确认 ${freshness.asOf}${
                  freshness.stale ? '（过期：超过一年未复核）' : ''
                }`
              : '最近确认：无来源访问日期'}
          </p>

          <h3>
            角色与时间 <span className="muted">({timeline.roles.length})</span>
          </h3>
          {timeline.roles.length === 0 && timeline.undated.length === 0 ? (
            <p className="muted">本库还没有该人物的已发布角色。</p>
          ) : (
            <ul className="roles">
              {timeline.roles.map((slot) => {
                const gap = gapByAfter.get(slot.key);
                return (
                  <Fragment key={slot.key}>
                    <RoleItem slot={slot} stale={freshness.stale && slot.key === latest?.key} onFocus={onFocus} />
                    {gap && (
                      <li
                        className="gap"
                        aria-label={`本库无记录 ${gap.from} 至 ${shiftDay(gap.to, -1)}`}
                        title="本库无记录：这段时间没有已发布的事实；它不等于职业中断。"
                      >
                        <span className="gap-label">本库无记录</span>
                        <span className="muted">
                          {gap.from} – {shiftDay(gap.to, -1)}
                        </span>
                      </li>
                    )}
                  </Fragment>
                );
              })}
            </ul>
          )}
          {timeline.undated.length > 0 && (
            <>
              <p className="muted">时间未知的角色（不参与时间排序；它们可能落进任何一段，因此这里不绘制缺口带）：</p>
              <ul className="roles">
                {timeline.undated.map((slot) => (
                  <RoleItem key={slot.key} slot={slot} stale={false} onFocus={onFocus} />
                ))}
              </ul>
            </>
          )}

          {otherFacts.length > 0 && (
            <>
              <h3>
                其他事实 <span className="muted">({otherFacts.length})</span>
              </h3>
              <ul className="facts">
                {otherFacts.map((fact) => (
                  <OtherFact key={fact.id} fact={fact} personId={detail.id} onFocus={onFocus} />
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
