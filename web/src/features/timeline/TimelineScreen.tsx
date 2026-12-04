import { useEffect, useMemo, useState } from 'react';
import { fetchOrgDetail } from '../../lib/api';
import type { OrgDetailRow, OrgFactRow } from '../../lib/types';
import { PREDICATE_LABEL } from '../tree/layout';
import { buildTimeline, parseTimeWindow, type TimelineEvent, type TimelineOrg } from './model';

/**
 * S-03 timeline (T-011, CR-013). Derived from the tree payload, no view and no
 * extra fetch for the ordinary case; only the focused org's conflicts come from
 * `org_detail` (the same facts the drawer shows), so the two surfaces agree.
 */
interface TimelineScreenProps {
  data: Parameters<typeof buildTimeline>[0];
  focusId: string | null;
  onFocus: (id: string | null) => void;
  time: string | null;
  onTime: (raw: string | null) => void;
}

const PX_PER_YEAR = 46;
const AUTHOR_TAG: Record<string, string> = { day: 'D', month: 'M', year: 'Y', unknown: '?' };

interface ConflictGroup {
  key: string;
  predicate: string;
  rows: OrgFactRow[];
}

function disputedGroups(facts: OrgFactRow[]): ConflictGroup[] {
  const groups = new Map<string, OrgFactRow[]>();
  for (const fact of facts) {
    const list = groups.get(fact.conflict_key);
    if (list) list.push(fact);
    else groups.set(fact.conflict_key, [fact]);
  }
  return [...groups.entries()]
    .filter(([, rows]) => rows.length > 1 || rows.some((row) => row.status === 'disputed'))
    .map(([key, rows]) => ({ key, predicate: rows[0].predicate, rows }));
}

function yearTag(precision: string): string {
  return `(${AUTHOR_TAG[precision] ?? precision})`;
}

function EventBand({ event, yearMin }: { event: TimelineEvent; yearMin: number }) {
  const left = (event.from - yearMin) * PX_PER_YEAR;
  const width = Math.max(8, (event.to - event.from + 1) * PX_PER_YEAR - 6);
  return (
    <span
      className="tl-event"
      style={{ left, width }}
      title={`${event.childName} · ${PREDICATE_LABEL[event.predicate] ?? event.predicate} · ${event.parentName}（${event.from}${event.to > event.from ? `–${event.to}` : ''}）`}
    />
  );
}

function OrgBand({
  org,
  yearMin,
  focusId,
  onFocus,
}: {
  org: TimelineOrg;
  yearMin: number;
  focusId: string | null;
  onFocus: (id: string) => void;
}) {
  const left = (org.startYear! - yearMin) * PX_PER_YEAR;
  const width = Math.max(PX_PER_YEAR - 4, (org.endYear! - org.startYear! + 1) * PX_PER_YEAR - 4);
  return (
    <button
      id={`tl-org-${org.id}`}
      className={`tl-band${focusId === org.id ? ' focused' : ''}`}
      style={{ left, width }}
      onClick={() => onFocus(org.id)}
      title={`${org.name} · ${org.startYear}${yearTag(org.precision)}`}
      aria-pressed={focusId === org.id}
    >
      <span className="tl-band-year">
        {org.startYear}
        {org.ranged ? `–${org.endYear}` : ''}
      </span>
      <span className="tl-band-label">
        {org.name} {yearTag(org.precision)}
      </span>
    </button>
  );
}

export function TimelineScreen({ data, focusId, onFocus, time, onTime }: TimelineScreenProps) {
  const window = useMemo(() => parseTimeWindow(time), [time]);
  const model = useMemo(() => buildTimeline(data, window), [data, window]);
  const [detail, setDetail] = useState<OrgDetailRow | null>(null);
  const [fromInput, setFromInput] = useState(window ? String(window.from) : '');
  const [toInput, setToInput] = useState(window ? String(window.to) : '');
  const [inputError, setInputError] = useState<string | null>(null);

  useEffect(() => {
    setFromInput(window ? String(window.from) : '');
    setToInput(window ? String(window.to) : '');
  }, [time, window]);

  // The focused org's disputed groups: same `org_detail` facts the drawer uses.
  useEffect(() => {
    if (!focusId) {
      setDetail(null);
      return;
    }
    let alive = true;
    fetchOrgDetail(focusId)
      .then((row) => {
        if (alive) setDetail(row);
      })
      .catch(() => {
        if (alive) setDetail(null);
      });
    return () => {
      alive = false;
    };
  }, [focusId]);

  // FR-025: arriving from the tree lands on the same org in this view.
  useEffect(() => {
    if (!focusId) return;
    document.getElementById(`tl-org-${focusId}`)?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [focusId, model]);

  const groups = detail ? disputedGroups(detail.facts) : [];
  const width = (model.yearMax - model.yearMin + 1) * PX_PER_YEAR;
  const ticks: number[] = [];
  for (let year = Math.ceil(model.yearMin / 5) * 5; year <= model.yearMax; year += 5) ticks.push(year);

  const applyWindow = () => {
    const from = fromInput.trim();
    const to = toInput.trim();
    const valid = (value: string) => value === '' || /^\d{4}$/.test(value);
    if (!valid(from) || !valid(to)) {
      setInputError('请输入四位年份，例如 2015，或留空表示不限制。');
      return;
    }
    setInputError(null);
    if (from === '' && to === '') onTime(null);
    else if (from !== '' && to !== '' && from !== to) onTime(`${from}-${to}`);
    else onTime(from || to);
  };

  return (
    <div className="timeline">
      <div className="timeline-tools">
        <form
          className="time-window"
          onSubmit={(event) => {
            event.preventDefault();
            applyWindow();
          }}
        >
          <span className="muted">时间窗</span>
          <label>
            起
            <input
              value={fromInput}
              inputMode="numeric"
              maxLength={4}
              aria-label="起始年份"
              onChange={(e) => setFromInput(e.target.value)}
              placeholder="YYYY"
            />
          </label>
          <label>
            止
            <input
              value={toInput}
              inputMode="numeric"
              maxLength={4}
              aria-label="结束年份"
              onChange={(e) => setToInput(e.target.value)}
              placeholder="YYYY"
            />
          </label>
          <button className="ghost" type="submit">
            应用
          </button>
          <button className="ghost" type="button" onClick={() => onTime(null)} disabled={window === null}>
            全部时间
          </button>
        </form>
        {inputError && (
          <p className="error" role="alert">
            {inputError}
          </p>
        )}
        {window && (
          <p className="muted" role="status">
            只显示 {window.from}–{window.to} 年内有事件（成立年或关系日期）的组织与关系。
          </p>
        )}
      </div>

      {model.emptyWindow ? (
        <div className="panel">
          <p className="muted">该时段没有记录。</p>
          <button className="ghost" onClick={() => onTime(null)}>
            查看全部时间
          </button>
        </div>
      ) : (
        <div className="tl-scroll" role="region" aria-label="时间轴">
          <div className="tl-inner" style={{ width }}>
            <div className="tl-axis" aria-hidden="true">
              {ticks.map((year) => (
                <span key={year} className="tl-tick" style={{ left: (year - model.yearMin) * PX_PER_YEAR }}>
                  {year}
                </span>
              ))}
            </div>

            {model.episodes.map((episode) => (
              <section key={episode.key} className="tl-episode">
                <header className="tl-episode-head">
                  <h3>
                    {episode.orgs.length} 个组织
                    <span className="muted">
                      {' '}
                      · {episode.startYear}–{episode.endYear}
                      {episode.events.length > 0 ? ` · 关系 ${episode.events.length} 条` : ''}
                    </span>
                  </h3>
                  <p className="tl-names muted">{episode.orgs.map((org) => org.name).join(' · ')}</p>
                </header>
                {episode.orgs.map((org) => (
                  <div key={org.id} className="tl-lane">
                    <OrgBand org={org} yearMin={model.yearMin} focusId={focusId} onFocus={onFocus} />
                  </div>
                ))}
                {episode.events.length > 0 && (
                  <div className="tl-lane tl-events-lane" aria-hidden="true">
                    {episode.events.map((event) => (
                      <EventBand key={event.id} event={event} yearMin={model.yearMin} />
                    ))}
                  </div>
                )}
              </section>
            ))}

            {model.isolated.length > 0 && (
              <section className="tl-episode">
                <header className="tl-episode-head">
                  <h3>
                    无谱系 <span className="muted">{model.isolated.length} 个组织（没有关系边）</span>
                  </h3>
                </header>
                <div className="tl-chips">
                  {model.isolated.map((org) => (
                    <button
                      key={org.id}
                      id={`tl-org-${org.id}`}
                      className={`tl-chip${focusId === org.id ? ' focused' : ''}`}
                      onClick={() => onFocus(org.id)}
                      aria-pressed={focusId === org.id}
                      title={org.name}
                    >
                      <span className="tl-band-name">{org.name}</span>
                      <span className="tl-band-year">
                        {org.startYear}
                        {yearTag(org.precision)}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {model.undated.length > 0 && (
              <section className="tl-episode">
                <header className="tl-episode-head">
                  <h3>
                    时间未知{' '}
                    <span className="muted">{model.undated.length} 个组织（成立年缺失或不可读，不参与定位）</span>
                  </h3>
                </header>
                <div className="tl-chips">
                  {model.undated.map((org) => (
                    <button
                      key={org.id}
                      id={`tl-org-${org.id}`}
                      className={`tl-chip${focusId === org.id ? ' focused' : ''}`}
                      onClick={() => onFocus(org.id)}
                      aria-pressed={focusId === org.id}
                      title={org.name}
                    >
                      <span className="tl-band-name">{org.name}</span>
                      <span className="tl-band-year">时间未知</span>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      {detail && (
        <aside className="tl-conflicts" aria-label="聚焦组织的争议">
          <h4>{detail.name} 的争议</h4>
          {groups.length === 0 ? (
            <p className="muted">该组织的已发布事实没有争议分组。</p>
          ) : (
            <ul>
              {groups.map((group) => (
                <li key={group.key}>
                  <span className="predicate">{PREDICATE_LABEL[group.predicate] ?? group.predicate}</span>
                  {group.rows.map((row) => (
                    <span key={row.id} className="tl-conflict-row muted">
                      {row.start_date ? row.start_date.slice(0, 4) : '时间未知'}
                      {row.end_date ? `–${row.end_date.slice(0, 4)}` : ''}
                      {row.no_source ? ' · 无来源' : ''}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          )}
          <p className="muted">其余组织按下表单一成立年显示；全量争议态留 T-017（CR-013）。</p>
        </aside>
      )}
    </div>
  );
}
