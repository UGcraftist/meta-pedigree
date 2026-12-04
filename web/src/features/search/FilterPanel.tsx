import { useEffect, useState } from 'react';
import { CONFIDENCES, KINDS, SOURCES, composeFilters, timeFilterValue, type FilterState } from './model';

interface FilterPanelProps {
  state: FilterState;
  /** the raw `f` so a no-op Apply keeps the link's author order */
  raw: string | null;
  /** countries present in the data; never a hard-coded vocabulary */
  regions: string[];
  onApply: (value: string | null) => void;
}

/**
 * S-06 filter panel (T-013a). It writes the sanitised `f` through the URL
 * controller; the axes it shows are the ones `tree_nodes` can answer (time,
 * region, kind) — confidence/source arrive with the fact-derived half (T-013b).
 */
const CONFIDENCE_LABEL: Record<string, string> = {
  exact: '确切',
  circa: '约',
  before: '早于',
  after: '晚于',
  between: '区间',
  unknown: '未知',
};

export function FilterPanel({ state, raw, regions, onApply }: FilterPanelProps) {
  const [region, setRegion] = useState(state.region ?? '');
  const [kind, setKind] = useState(state.kind ?? '');
  const [confidence, setConfidence] = useState(state.confidence ?? '');
  const [source, setSource] = useState(state.source ?? '');
  const [from, setFrom] = useState(state.time ? String(state.time.from) : '');
  const [to, setTo] = useState(state.time ? String(state.time.to) : '');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRegion(state.region ?? '');
    setKind(state.kind ?? '');
    setConfidence(state.confidence ?? '');
    setSource(state.source ?? '');
    setFrom(state.time ? String(state.time.from) : '');
    setTo(state.time ? String(state.time.to) : '');
  }, [state]);

  const apply = () => {
    const hasInput = from.trim() !== '' || to.trim() !== '';
    const time = timeFilterValue(from, to);
    if (hasInput && time === null) {
      setError('年份需为四位数字，例如 2015；区间可留空一端。');
      return;
    }
    setError(null);
    onApply(
      composeFilters(raw, {
        time,
        region: region || null,
        kind: kind || null,
        confidence: confidence || null,
        source: source || null,
      }),
    );
  };

  const reset = () => {
    setError(null);
    setFrom('');
    setTo('');
    setRegion('');
    setKind('');
    setConfidence('');
    setSource('');
    onApply(null);
  };

  return (
    <form
      className="filters"
      aria-label="筛选"
      onSubmit={(event) => {
        event.preventDefault();
        apply();
      }}
    >
      <span className="muted">筛选（成立年）</span>
      <label>
        时间
        <input
          value={from}
          inputMode="numeric"
          maxLength={4}
          aria-label="筛选起始年份"
          placeholder="YYYY"
          onChange={(e) => setFrom(e.target.value)}
        />
        –
        <input
          value={to}
          inputMode="numeric"
          maxLength={4}
          aria-label="筛选结束年份"
          placeholder="YYYY"
          onChange={(e) => setTo(e.target.value)}
        />
      </label>
      <label>
        地区
        <select value={region} onChange={(e) => setRegion(e.target.value)} aria-label="地区">
          <option value="">全部</option>
          {regions.map((code) => (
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
      <label>
        置信
        <select value={confidence} onChange={(e) => setConfidence(e.target.value)} aria-label="置信">
          <option value="">全部</option>
          {CONFIDENCES.map((value) => (
            <option key={value} value={value}>
              {CONFIDENCE_LABEL[value] ?? value}
            </option>
          ))}
        </select>
      </label>
      <label>
        来源
        <select value={source} onChange={(e) => setSource(e.target.value)} aria-label="来源">
          <option value="">全部</option>
          {SOURCES.map((value) => (
            <option key={value} value={value}>
              {value === 'none' ? '无来源事实' : '有来源事实'}
            </option>
          ))}
        </select>
      </label>
      <button className="ghost" type="submit" aria-label="应用筛选">
        应用
      </button>
      {error && (
        <span className="error" role="alert">
          {error}
        </span>
      )}
      <button className="ghost" type="button" onClick={reset}>
        重置
      </button>
    </form>
  );
}
