import { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import type { RelationEdgeRow, TreeNodeRow } from '../../lib/types';
import type { RelationTypeMetaRow } from '../../lib/api';
import { buildNetwork, chainFor, edgeStyle, layoutNetwork, orgRelationTypes } from './model';

/**
 * S-04 network (T-012, CR-014). Registry-driven relation encodings, directional
 * lineage chain, hover neighbourhood, frozen seeded layout, and an Esc that
 * restores the pan/zoom snapshot captured when the focus was set.
 */
interface NetworkScreenProps {
  nodes: TreeNodeRow[];
  relations: RelationEdgeRow[];
  relationTypes: RelationTypeMetaRow[];
  relationsError: string | null;
  focusId: string | null;
  onFocus: (id: string | null) => void;
}

const WIDTH = 1100;
const HEIGHT = 760;

export function NetworkScreen({
  nodes,
  relations,
  relationTypes,
  relationsError,
  focusId,
  onFocus,
}: NetworkScreenProps) {
  // The legend must only list relations this view can actually show: org→org.
  const registry = useMemo(() => orgRelationTypes(relationTypes), [relationTypes]);
  const model = useMemo(() => buildNetwork(nodes, relations, registry), [nodes, relations, registry]);
  const [seed, setSeed] = useState(1);
  const layout = useMemo(() => layoutNetwork(model, seed), [model, seed]);
  const chain = useMemo(() => chainFor(model, focusId), [model, focusId]);
  const [hovered, setHovered] = useState<string | null>(null);
  const [scale, setScale] = useState(1);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const transformRef = useRef<d3.ZoomTransform>(d3.zoomIdentity);
  const prevTransformRef = useRef<d3.ZoomTransform | null>(null);
  const lastFocusRef = useRef<string | null>(null);
  const mountedRef = useRef(false);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.4, 2.5])
      .on('zoom', (event) => {
        transformRef.current = event.transform;
        setScale(event.transform.k);
        d3.select(svg).select('g.network').attr('transform', event.transform.toString());
      });
    zoomRef.current = zoom;
    d3.select(svg).call(zoom);
    return () => {
      d3.select(svg).on('.zoom', null);
      zoomRef.current = null;
    };
  }, []);

  // Esc/restore: snapshot the transform when focus is set by the user; restore
  // it when focus clears. A deep-linked focus has no "previous view" (null).
  useEffect(() => {
    if (focusId && lastFocusRef.current === null) {
      prevTransformRef.current = mountedRef.current ? transformRef.current : null;
    }
    if (!focusId && lastFocusRef.current !== null && prevTransformRef.current) {
      const svg = svgRef.current;
      if (svg && zoomRef.current) {
        d3.select(svg).transition().duration(180).call(zoomRef.current.transform, prevTransformRef.current);
      }
      prevTransformRef.current = null;
    }
    lastFocusRef.current = focusId;
    mountedRef.current = true;
  }, [focusId]);

  const active = hovered
    ? new Set([hovered, ...(model.neighbours.get(hovered) ?? [])])
    : focusId && chain.size > 0
      ? chain
      : null;

  const nameById = new Map(model.nodes.map((node) => [node.id, node.name]));
  const relationLabel = new Map(relationTypes.map((type) => [type.code, type.label_zh ?? type.code]));
  const legend = [
    ...model.predicates.map((predicate) => ({
      code: predicate.code,
      label: relationLabel.get(predicate.code) ?? predicate.label,
      present: true,
    })),
    ...model.registryOnly.map((code) => ({
      code,
      label: relationLabel.get(code) ?? code,
      present: false,
    })),
  ];

  return (
    <div className="network">
      {relationsError && (
        <p className="error" role="alert">
          {relationsError}
        </p>
      )}
      <div className="network-tools">
        <span className="muted">
          布局已冻结（paused layout） · {model.nodes.length} 个组织 · {model.edges.length} 条聚合关系
          {focusId && chain.size > 0 ? ` · 聚焦链 ${chain.size} 个组织` : ''}
        </span>
        <button className="ghost" onClick={() => setSeed((value) => value + 1)}>
          重排
        </button>
      </div>

      <div className="network-canvas">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          width="100%"
          height={Math.max(420, Math.min(720, window.innerHeight - 260))}
          role="img"
          aria-label="关系网：点击组织查看其血缘链，Esc 退出聚焦"
          className="network-svg"
        >
          <g className="network">
            {model.edges.map((edge) => {
              const from = layout.get(edge.from);
              const to = layout.get(edge.to);
              if (!from || !to) return null;
              const inActive = active === null || (active.has(edge.from) && active.has(edge.to));
              const dx = to.x - from.x;
              const dy = to.y - from.y;
              const length = Math.hypot(dx, dy) || 1;
              const shift = edge.offset * 7;
              const ox = (-dy / length) * shift;
              const oy = (dx / length) * shift;
              return (
                <line
                  key={edge.key}
                  x1={from.x + ox}
                  y1={from.y + oy}
                  x2={to.x + ox}
                  y2={to.y + oy}
                  className={`net-edge ${edgeStyle(edge.predicate)}${inActive ? '' : ' dim'}`}
                  markerEnd={edge.impliedParent ? 'url(#net-arrow)' : undefined}
                >
                  <title>
                    {edge.label} · {nameById.get(edge.from) ?? edge.from} → {nameById.get(edge.to) ?? edge.to} ·{' '}
                    {edge.factIds.length} 条事实
                    {edge.dates.length > 0 ? ` · ${edge.dates[0].slice(0, 4)}` : ''}
                  </title>
                </line>
              );
            })}
            <defs>
              <marker id="net-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M0,0 L8,4 L0,8 z" className="net-arrow-head" />
              </marker>
            </defs>
            {model.nodes.map((node) => {
              const point = layout.get(node.id);
              if (!point) return null;
              const inActive = active === null || active.has(node.id);
              const isFocus = focusId === node.id;
              const isChain = chain.has(node.id);
              // Label thinning: at low zoom only the active/focused names show.
              // Thin labels only on dense graphs; 24 real orgs keep their names.
              const dense = model.nodes.length > 40;
              const showLabel = !dense || scale >= 1.15 || isFocus || isChain || hovered === node.id;
              return (
                <g
                  key={node.id}
                  transform={`translate(${point.x},${point.y})`}
                  className={`net-node${isFocus ? ' focused' : ''}${isChain ? ' chain' : ''}${inActive ? '' : ' dim'}`}
                  tabIndex={0}
                  role="button"
                  aria-pressed={isFocus}
                  aria-label={`${node.name}${isFocus ? '（已聚焦）' : ''}`}
                  onClick={() => onFocus(node.id)}
                  onMouseEnter={() => setHovered(node.id)}
                  onMouseLeave={() => setHovered(null)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onFocus(node.id);
                    }
                  }}
                >
                  <title>{node.name}</title>
                  <circle r={9} />
                  {showLabel && (
                    <text dy={-14} textAnchor="middle">
                      {node.name}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      <ul className="network-legend" aria-label="关系类型图例">
        {legend.map((entry) => (
          <li key={entry.code} className={entry.present ? '' : 'muted'}>
            <svg className="legend-swatch" width="38" height="10" aria-hidden="true">
              <line x1="2" y1="5" x2="36" y2="5" className={`net-edge ${edgeStyle(entry.code)}`} />
            </svg>
            <span>{entry.label}</span>
            {!entry.present && <span className="muted">（本视图无实例）</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
