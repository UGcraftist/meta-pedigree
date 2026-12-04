import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { useAuth } from '../../auth/AuthProvider';
import type { TreeData } from '../../lib/api';
import { useUrlState } from '../../lib/useUrlState';
import { buildForest, type ForestNode } from './layout';
import { DetailDrawer } from './DetailDrawer';
import { PersonDrawer } from './PersonDrawer';
import { useTheme } from '../../lib/theme';
import { TimelineScreen } from '../timeline/TimelineScreen';
import { NetworkScreen } from '../network/NetworkScreen';
import { FilterPanel } from '../search/FilterPanel';
import { SearchBox } from '../search/SearchBox';
import { EntryStation } from '../entry/EntryStation';
import { applyToTree, buildFacets, composeFilters, missingCounts, parseFilters, type OrgFacet } from '../search/model';
import type { RelationEdgeRow } from '../../lib/types';
import { ApiError, fetchOrgFactFacets, type RelationTypeMetaRow } from '../../lib/api';

interface LaidNode {
  id: string;
  label: string;
  kind: string;
  country: string | null;
  founded: string | null;
  precision: string;
  x: number;
  y: number;
  depth: number;
  parents: ForestNode['parents'];
  childCount: number;
  collapsed: boolean;
}

const YEAR_PRECISION: Record<string, string> = { day: 'D', month: 'M', year: 'Y', unknown: '?' };

function treeChildren(n: ForestNode, collapsed: Set<string>): ForestNode[] {
  return collapsed.has(n.id) ? [] : n.children;
}

export function TreeScreen({
  data,
  relations,
  relationTypes,
  relationsError,
  onSaved,
}: {
  data: TreeData;
  relations: RelationEdgeRow[];
  relationTypes: RelationTypeMetaRow[];
  relationsError: string | null;
  onSaved?: () => void;
}) {
  const { signOut, appUser } = useAuth();
  const [station, setStation] = useState(false);
  const [theme, toggleTheme] = useTheme();
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [table, setTable] = useState(false);
  const [zoomReset, setZoomReset] = useState(0);
  const [url, urlController] = useUrlState();
  const focusId = url.state.focus;
  const view = url.state.view;
  const setView = (next: 'tree' | 'timeline' | 'network') => {
    urlController.set({ ...urlController.get().state, view: next });
  };
  const setTime = (raw: string | null) => {
    urlController.set({ ...urlController.get().state, time: raw });
  };
  const [focusNotice, setFocusNotice] = useState<string | null>(null);
  const [filterNotice, setFilterNotice] = useState<string | null>(null);
  // Stable so PersonDrawer's fetch effect does not re-run when the parent renders.
  const clearFocusNotice = useCallback(() => setFocusNotice(null), []);
  const [noticesHidden, setNoticesHidden] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const prevTransformRef = useRef<d3.ZoomTransform | null>(null);
  const lastFocusRef = useRef<string | null>(null);
  const mountedRef = useRef(false);
  const [box, setBox] = useState({ width: 900, height: 600 });
  const [facets, setFacets] = useState<Map<string, OrgFacet> | null>(null);
  const [facetsError, setFacetsError] = useState<string | null>(null);
  const [facetAttempt, setFacetAttempt] = useState(0);

  // S-06 (T-013a): the filter layer sits upstream of every rendering, so the
  // tree, table, timeline and network all show the same filtered dataset.
  const filterParse = useMemo(() => parseFilters(url.state.filters), [url.state.filters]);
  const predicateLabels = useMemo(() => {
    const map = new Map<string, string>();
    for (const type of relationTypes) if (type.label_zh) map.set(type.code, type.label_zh);
    return map;
  }, [relationTypes]);
  const labelFor = useCallback((code: string) => predicateLabels.get(code) ?? code, [predicateLabels]);
  const regionOptions = useMemo(
    () =>
      [...new Set(data.nodes.map((node) => node.country_code).filter((code): code is string => Boolean(code)))].sort(),
    [data.nodes],
  );
  // A region with no org in the current data is dropped (and said), so the
  // active filter can never be invisible in the select (CR-015).
  const regionKnown = filterParse.state.region === null || regionOptions.includes(filterParse.state.region);
  const filterState = useMemo(
    () => ({ ...filterParse.state, region: regionKnown ? filterParse.state.region : null }),
    [filterParse.state, regionKnown],
  );
  const filtered = useMemo(
    () => applyToTree(data.nodes, data.edges, filterState, facets ?? undefined),
    [data.nodes, data.edges, filterState, facets],
  );
  const filteredRelations = useMemo(() => {
    const ids = new Set(filtered.nodes.map((node) => node.id));
    return relations.filter((relation) => ids.has(relation.subject_id) && ids.has(relation.object_id));
  }, [relations, filtered.nodes]);
  const missing = useMemo(() => missingCounts(data.nodes, facets ?? undefined), [data.nodes, facets]);
  const setFilters = (value: string | null) => {
    setFilterNotice(null);
    urlController.set({ ...urlController.get().state, filters: value });
  };

  const urlNotices = [
    ...url.notices.map((n) => n.text),
    ...filterParse.notices,
    ...(filterNotice ? [filterNotice] : []),
    ...(focusNotice ? [focusNotice] : []),
  ];
  const noticeKey = urlNotices.join(' | ');
  useEffect(() => setNoticesHidden(false), [noticeKey]);

  // A partially invalid `f` is rewritten to the accepted parts (T-009 contract:
  // a shared link is preserved, but an unparseable value cannot stay applied).
  useEffect(() => {
    if (url.state.filters === null) return;
    const target = regionKnown
      ? filterParse.normalized
      : composeFilters(url.state.filters, {
          time: filterState.time
            ? `${filterState.time.from}${filterState.time.to !== filterState.time.from ? `-${filterState.time.to}` : ''}`
            : null,
          region: null,
          kind: filterState.kind,
          confidence: filterState.confidence,
          source: filterState.source,
        });
    if (target !== url.state.filters) {
      const reasons = [
        ...filterParse.notices,
        ...(regionKnown ? [] : [`地区 ${filterParse.state.region} 不在当前数据中，已忽略。`]),
      ];
      setFilterNotice(reasons.length > 0 ? reasons.join(' ') : `筛选已规范化：${url.state.filters}。`);
      urlController.set({ ...urlController.get().state, filters: target });
    }
  }, [url.state.filters, filterState, regionKnown, filterParse, urlController]);

  // T-013b: confidence/source facets from the documented facts read surface
  // (one paged request), not a per-org detail fetch.
  useEffect(() => {
    if (import.meta.env.DEV && window.localStorage.getItem('mp-fixture') !== null) return;
    let alive = true;
    setFacets(null);
    setFacetsError(null);
    fetchOrgFactFacets()
      .then((rows) => {
        if (alive) setFacets(buildFacets(rows));
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setFacets(null);
        setFacetsError(e instanceof ApiError ? e.message : String(e));
      });
    return () => {
      alive = false;
    };
  }, [facetAttempt]);

  const forest = useMemo(() => buildForest(filtered.nodes, filtered.edges), [filtered]);
  // Parent/child facts come from the full graph: a filtered view must not claim
  // an org has no parent just because the parent is hidden (CR-015).
  const fullForest = useMemo(() => buildForest(data.nodes, data.edges), [data]);

  const nameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const n of data.nodes) map.set(n.id, n.name);
    return map;
  }, [data.nodes]);

  const focusNode = useCallback(
    (id: string | null, push = false) => {
      urlController.set({ ...urlController.get().state, focus: id }, push);
    },
    [urlController],
  );

  // An id that is not an org may still be a person (T-024); PersonDrawer resolves
  // it and calls onMissing for an id that is neither. A stale link is dropped
  // with a one-line notice, never guessed or re-pointed at another object.
  useEffect(() => {
    if (focusId && nameById.has(focusId)) setFocusNotice(null);
  }, [focusId, nameById]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && focusId) focusNode(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusId, focusNode]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setBox({ width: el.clientWidth, height: Math.max(520, Math.min(880, window.innerHeight - 220)) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [table, view]);

  const { laid, links, contentWidth, contentHeight } = useMemo(() => {
    // Each connected component (a root and its descendants) is laid out as its
    // own small tree, then components are packed into rows that fit the canvas
    // width. Packing keeps ~20 isolated roots readable instead of forcing one
    // 4000px-wide row that the SVG scales down to unreadable text.
    const NODE_W = 210;
    const NODE_H = 132;
    const PAD = 48;
    const GAP_X = 152;
    const GAP_Y = 72;

    interface Component {
      root: ForestNode;
      nodes: { data: ForestNode; x: number; depth: number }[];
      width: number;
      height: number;
    }

    const components: Component[] = [];
    for (const root of forest.roots) {
      const h = d3.hierarchy<ForestNode>(root, (n) => treeChildren(n, collapsed));
      d3.tree<ForestNode>().nodeSize([NODE_W, NODE_H])(h);
      let minX = Infinity;
      let maxX = -Infinity;
      let maxDepth = 0;
      h.each((d) => {
        minX = Math.min(minX, d.x ?? 0);
        maxX = Math.max(maxX, d.x ?? 0);
        maxDepth = Math.max(maxDepth, d.depth ?? 0);
      });
      const shift = minX === Infinity ? 0 : -minX;
      components.push({
        root,
        nodes: h.descendants().map((d) => ({ data: d.data, x: (d.x ?? 0) + shift, depth: d.depth ?? 0 })),
        width: maxX - minX,
        height: maxDepth * NODE_H,
      });
    }

    const avail = Math.max(box.width - PAD * 2, 640);
    const placed: { comp: Component; ox: number; oy: number }[] = [];
    let cursorX = PAD;
    let cursorY = PAD;
    let rowHeight = 0;
    for (const comp of components) {
      const span = comp.width + NODE_W;
      if (cursorX > PAD && cursorX + span > PAD + avail) {
        cursorX = PAD;
        cursorY += rowHeight + GAP_Y;
        rowHeight = 0;
      }
      placed.push({ comp, ox: cursorX + NODE_W / 2, oy: cursorY + NODE_H / 2 });
      cursorX += span + GAP_X;
      rowHeight = Math.max(rowHeight, comp.height);
    }

    const nodes: LaidNode[] = [];
    const l: { from: LaidNode; to: LaidNode; label: string }[] = [];
    for (const { comp, ox, oy } of placed) {
      const local = new Map<string, LaidNode>();
      for (const { data, x, depth } of comp.nodes) {
        const node: LaidNode = {
          id: data.id,
          label: data.name,
          kind: data.kind,
          country: data.country,
          founded: data.founded,
          precision: data.foundedPrecision,
          x: ox + x,
          y: oy + depth * NODE_H,
          depth,
          parents: data.parents,
          childCount: data.children.length,
          collapsed: collapsed.has(data.id),
        };
        local.set(data.id, node);
        nodes.push(node);
      }
      for (const node of local.values()) {
        for (const child of forest.all.get(node.id)?.children ?? []) {
          const to = local.get(child.id);
          if (!to) continue;
          const edge = to.parents.find((p) => p.parentName === node.label);
          l.push({ from: node, to, label: edge ? labelFor(edge.predicate) : '' });
        }
      }
    }

    const rightmost = placed.reduce((m, p) => Math.max(m, p.ox - NODE_W / 2 + p.comp.width + NODE_W + PAD), box.width);
    const bottom = placed.length === 0 ? box.height : cursorY + rowHeight + NODE_H * 2 + PAD;
    return { laid: nodes, links: l, contentWidth: rightmost, contentHeight: bottom };
  }, [forest, collapsed, box.width, box.height, labelFor]);

  const zoomTo = useCallback((k: number) => {
    const svg = svgRef.current;
    const z = zoomRef.current;
    if (!svg || !z) return;
    d3.select(svg).transition().duration(220).call(z.transform, d3.zoomIdentity.scale(k));
  }, []);

  // CR-014 #6: Esc restores the exact previous view. Snapshot the zoom transform
  // when a focus is set by the user; a deep-linked focus has no previous view.
  useEffect(() => {
    if (focusId && lastFocusRef.current === null) {
      const svg = svgRef.current as (SVGSVGElement & { __zoom?: d3.ZoomTransform }) | null;
      prevTransformRef.current = mountedRef.current ? (svg?.__zoom ?? null) : null;
    }
    if (!focusId && lastFocusRef.current !== null && prevTransformRef.current && zoomRef.current && svgRef.current) {
      d3.select(svgRef.current).transition().duration(180).call(zoomRef.current.transform, prevTransformRef.current);
      prevTransformRef.current = null;
    }
    lastFocusRef.current = focusId;
    mountedRef.current = true;
  }, [focusId]);

  useEffect(() => {
    if (view !== 'tree' || table) return; // canvas unmounted: nothing to arm
    const svg = svgRef.current;
    if (!svg) return;
    const z = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.4, 2.2])
      .on('zoom', (ev) => {
        d3.select(svg).select('g.canvas').attr('transform', ev.transform.toString());
      });
    zoomRef.current = z;
    d3.select(svg).call(z);
    d3.select(svg).select('g.canvas').attr('transform', d3.zoomIdentity.toString());
    return () => {
      // the tree table/table-view switch detaches the old SVG: drop the behaviour and the
      // stale ref so a later zoomTo() can never transform a detached node
      d3.select(svg).on('.zoom', null);
      zoomRef.current = null;
    };
  }, [table, view]);

  useEffect(() => {
    if (zoomReset > 0) zoomTo(1);
  }, [zoomReset, zoomTo]);

  const toggle = useCallback((id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const linkPath = d3
    .linkVertical<{ source: [number, number]; target: [number, number] }, [number, number]>()
    .x((p) => p[0])
    .y((p) => p[1]);

  return (
    <div className="screen">
      <header className="screen-head">
        <div>
          <h1>
            Meta Pedigree <span className="tag">内部预览</span>
          </h1>
          <p className="muted">
            具身智能谱系 · {filtered.nodes.length}/{data.nodes.length} 个组织 · {filtered.edges.length}/
            {data.edges.length} 条亲缘边
          </p>
        </div>
        <div className="head-actions">
          <SearchBox onPick={(id) => focusNode(id, true)} />
          <div className="switcher" role="tablist" aria-label="视图切换">
            <button
              role="tab"
              aria-selected={view === 'tree'}
              className={view === 'tree' ? 'on' : ''}
              onClick={() => setView('tree')}
            >
              谱系树
            </button>
            <button
              role="tab"
              aria-selected={view === 'timeline'}
              className={view === 'timeline' ? 'on' : ''}
              onClick={() => setView('timeline')}
            >
              时间轴
            </button>
            <button
              role="tab"
              aria-selected={view === 'network'}
              className={view === 'network' ? 'on' : ''}
              onClick={() => setView('network')}
            >
              关系网
            </button>
          </div>
          <button
            className="ghost"
            onClick={() => {
              setCollapsed(new Set());
              setZoomReset((v) => v + 1);
            }}
          >
            全部展开
          </button>
          <button
            className="ghost"
            onClick={() => {
              setCollapsed(new Set(forest.all.keys()));
              setZoomReset((v) => v + 1);
            }}
          >
            全部收起
          </button>
          {view === 'tree' && (
            <button className="ghost" onClick={() => setTable((v) => !v)}>
              {table ? '返回图表' : '表格视图'}
            </button>
          )}
          <button className="ghost" onClick={toggleTheme} title="切换深浅色">
            {theme === 'dark' ? '浅色' : '深色'}
          </button>
          {appUser && (appUser.role === 'editor' || appUser.role === 'admin') && (
            <button className="ghost" onClick={() => setStation(true)} aria-haspopup="dialog">
              录入
            </button>
          )}
          <button className="ghost" onClick={() => void signOut()}>
            退出
          </button>
        </div>
      </header>

      {urlNotices.length > 0 && !noticesHidden && (
        <div className="banner" role="status">
          <span>{urlNotices.join(' ')}</span>
          <button className="ghost" onClick={() => setNoticesHidden(true)}>
            知道了
          </button>
        </div>
      )}

      <FilterPanel state={filterState} raw={url.state.filters} regions={regionOptions} onApply={setFilters} />
      <p className="muted" role="status">
        缺失：时间 {missing.time} · 地区 {missing.region} · 类型 {missing.kind} · 置信{' '}
        {facets === null ? (facetsError ? '读取失败' : '载入中') : missing.confidence} · 来源{' '}
        {facets === null ? (facetsError ? '读取失败' : '载入中') : missing.source}
      </p>
      {facetsError && (
        <p className="error" role="alert">
          事实属性读取失败：{facetsError}
          <button className="ghost" onClick={() => setFacetAttempt((value) => value + 1)}>
            重试
          </button>
        </p>
      )}

      {filtered.nodes.length === 0 && data.nodes.length > 0 && (
        <div className="empty-state">
          <p role="status">当前筛选没有匹配的组织{url.state.filters ? `（${url.state.filters}）` : ''}。</p>
          <div className="drawer-actions">
            <button className="ghost" onClick={() => setFilters(null)}>
              清除筛选
            </button>
            <span className="muted">也可以调整上方的时间、地区、类型或事实属性。</span>
          </div>
        </div>
      )}

      <div className={`screen-body${focusId ? ' with-drawer' : ''}`}>
        {view === 'network' ? (
          <NetworkScreen
            nodes={filtered.nodes}
            relations={filteredRelations}
            relationTypes={relationTypes}
            relationsError={relationsError}
            focusId={focusId}
            onFocus={focusNode}
          />
        ) : view === 'timeline' && filtered.nodes.length === 0 ? null : view === 'timeline' ? (
          <TimelineScreen
            data={filtered}
            focusId={focusId}
            onFocus={focusNode}
            time={url.state.time}
            onTime={setTime}
          />
        ) : table ? (
          <div className="table-wrap">
            <table>
              <caption>谱系数据（与图表同一数据源；无障碍替代）</caption>
              <thead>
                <tr>
                  <th>组织</th>
                  <th>国家</th>
                  <th>成立</th>
                  <th>父组织（全部）</th>
                  <th>子组织数</th>
                </tr>
              </thead>
              <tbody>
                {filtered.nodes.map((n) => {
                  const f = fullForest.all.get(n.id)!;
                  return (
                    <tr key={n.id}>
                      <td>{n.name}</td>
                      <td>{n.country_code ?? '—'}</td>
                      <td>
                        {n.founded_date
                          ? `${n.founded_date.slice(0, 4)} (${YEAR_PRECISION[n.founded_precision]})`
                          : '—'}
                      </td>
                      <td>
                        {f.parents.length
                          ? f.parents
                              .map(
                                (p) =>
                                  `${p.parentName}（${labelFor(p.predicate)}${p.date ? ` ${p.date.slice(0, 4)}` : ''}）`,
                              )
                              .join('；')
                          : '根节点'}
                      </td>
                      <td>{n.child_count}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="canvas-wrap" ref={wrapRef}>
            <svg
              ref={svgRef}
              viewBox={`0 0 ${contentWidth} ${contentHeight}`}
              width="100%"
              height={box.height}
              role="img"
              aria-label="组织谱系树：点击节点查看详情，节点上的 + / − 展开或收起"
              className="tree-svg"
            >
              <g className="canvas">
                {links.map((l, i) => (
                  <g key={`${l.from.id}-${l.to.id}-${i}`}>
                    <path
                      className="link"
                      d={linkPath({ source: [l.from.x, l.from.y], target: [l.to.x, l.to.y] }) ?? ''}
                    />
                    {l.label && (
                      <text className="link-label" x={(l.from.x + l.to.x) / 2 + 6} y={(l.from.y + l.to.y) / 2 - 2}>
                        {l.label}
                      </text>
                    )}
                  </g>
                ))}
                {laid.map((n) => (
                  <g
                    key={n.id}
                    className={`node${focusId === n.id ? ' focused' : ''}`}
                    transform={`translate(${n.x},${n.y})`}
                    tabIndex={0}
                    role="button"
                    aria-pressed={focusId === n.id}
                    aria-expanded={n.childCount > 0 ? !n.collapsed : undefined}
                    onClick={() => focusNode(n.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        focusNode(n.id);
                      }
                    }}
                  >
                    <title>
                      {n.label}
                      {n.parents.length > 1
                        ? `\n全部父组织：${n.parents.map((p) => `${p.parentName}（${labelFor(p.predicate)}）`).join('；')}`
                        : ''}
                    </title>
                    <circle className="dot" r={7} />
                    {n.founded && (
                      <text className="year" dy={-13} textAnchor="middle">
                        {n.founded.slice(0, 4)}
                        {n.precision === 'year'
                          ? ''
                          : n.precision === 'month'
                            ? '·M'
                            : n.precision === 'day'
                              ? '·D'
                              : '?'}
                      </text>
                    )}
                    <text className="name" dy={20} textAnchor="middle">
                      {n.label}
                    </text>
                    {n.childCount > 0 && (
                      <g
                        className="toggle"
                        transform={`translate(0,9)`}
                        tabIndex={0}
                        role="button"
                        aria-label={n.collapsed ? `展开 ${n.label} 的子组织` : `收起 ${n.label} 的子组织`}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggle(n.id);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            toggle(n.id);
                          }
                        }}
                      >
                        <circle r={5.5} />
                        <text dy={3.2} textAnchor="middle">
                          {n.collapsed ? '+' : '−'}
                        </text>
                      </g>
                    )}
                    {n.parents.length > 1 && <circle className="multi" cx={10} cy={-9} r={2.6} />}
                  </g>
                ))}
              </g>
            </svg>
            <p className="legend">
              点击节点 = 查看详情（Esc 关闭）；节点上的 + / − =
              展开或收起。多父节点（蓝点）在表格视图中列出全部父边。树按控制权优先归属（Franka 归 Agile Robots，DLR
              边保留在数据中）。
            </p>
          </div>
        )}
        {/* Org vs person comes from the full dataset: the filtered set is a view,
            not an existence test (CR-015). */}
        {focusId &&
          (nameById.has(focusId) ? (
            <DetailDrawer
              orgId={focusId}
              canEdit={appUser?.role === 'editor' || appUser?.role === 'admin'}
              nameById={nameById}
              copyUrl={urlController.link()}
              onClose={() => focusNode(null)}
              onFocus={focusNode}
            />
          ) : (
            <PersonDrawer
              personId={focusId}
              copyUrl={urlController.link()}
              onClose={() => focusNode(null)}
              onFocus={focusNode}
              onMissing={() => {
                setFocusNotice(`链接里的对象 ${focusId} 不在当前可见数据中，已忽略该焦点。`);
                focusNode(null);
              }}
              onLoaded={clearFocusNotice}
            />
          ))}
      </div>
      {station && (
        <EntryStation
          onClose={() => setStation(false)}
          onSaved={() => {
            setStation(false);
            onSaved?.();
          }}
        />
      )}
    </div>
  );
}
