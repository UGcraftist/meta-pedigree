import { useEffect, useState } from 'react';
import { KINDS, REGIONS, timeFilterValue, type FilterState } from './model';

interface FilterPanelProps {
  state: FilterState;
  /** countries present in the data, so the region menu never offers an empty value */
  regions: string[];
  onApply: (value: string | null) => void;
}

/**
 * S-06 filter panel (T-013a). It writes the sanitised `f` through the URL
 * controller; the axes it shows are the ones `tree_nodes` can answer (time,
 * region, kind) — confidence/source arrive with the fact-derived half (T-013b).
 */
export function FilterPanel({ state, regions, onApply }: FilterPanelProps) {
  const [region, setRegion] = useState(state.region ?? '');
  const [kind, setKind] = useState(state.kind ?? '');
  const [from, setFrom] = useState(state.time ? String(state.time.from) : '');
  const [to, setTo] = useState(state.time ? String(state.time.to) : '');

  useEffect(() => {
    setRegion(state.region ?? '');
    setKind(state.kind ?? '');
    setFrom(state.time ? String(state.time.from) : '');
    setTo(state.time ? String(state.time.to) : '');
  }, [state]);

  const apply = () => {
    const parts: string[] = [];
    const time = timeFilterValue(from, to);
    if (time) parts.push(`time:${time}`);
    if (region) parts.push(`region:${region}`);
    if (kind) parts.push(`kind:${kind}`);
    onApply(parts.length > 0 ? parts.join(',') : null);
  };

  const reset = () => onApply(null);

  return (
    <form
      className="filters"
      aria-label="筛选"
      onSubmit={(event) => {
        event.preventDefault();
        apply();
      }}
    >
      <span className="muted">筛选</span>
      <label>
        时间
        <input
          value={from}
          inputMode="numeric"
          maxLength={4}
          aria-label="起始年份"
          placeholder="YYYY"
          onChange={(e) => setFrom(e.target.value)}
        />
        –
        <input
          value={to}
          inputMode="numeric"
          maxLength={4}
          aria-label="结束年份"
          placeholder="YYYY"
          onChange={(e) => setTo(e.target.value)}
        />
      </label>
      <label>
        地区
        <select value={region} onChange={(e) => setRegion(e.target.value)} aria-label="地区">
          <option value="">全部</option>
          {(regions.length > 0 ? regions : REGIONS).map((code) => (
            <option key={code} value={code}>
              {code}
            </option>
          ))}
        </select>
      </label>
      <label>
        类型
        <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="类型">
          <option value="">全部</option>
          {KINDS.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
      <button className="ghost" type="submit">
        应用
      </button>
      <button className="ghost" type="button" onClick={reset}>
        重置
      </button>
    </form>
  );
}
