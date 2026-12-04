/**
 * Dev-only fixture for the T-011 100-org browser check (CR-013). Never used in
 * a production build: `App.tsx` reads the `mp-fixture` localStorage flag only
 * when `import.meta.env.DEV` is true. Deterministic so two runs compare.
 */
import type { TreeData } from './api';
import type { TreeEdgeRow, TreeNodeRow } from './types';

export const SYNTHETIC_FIXTURE = 'synthetic-100';

const KINDS = ['company', 'lab', 'program'] as const;
const COUNTRIES = ['US', 'CN', 'DE', 'JP'] as const;
const PRECISIONS = ['year', 'month', 'day'] as const;

export function syntheticTree(orgCount = 100): TreeData {
  const nodes: TreeNodeRow[] = [];
  const edges: TreeEdgeRow[] = [];
  for (let i = 0; i < orgCount; i += 1) {
    const year = 1950 + ((i * 7) % 70);
    const precision = PRECISIONS[i % PRECISIONS.length];
    const founded =
      precision === 'year'
        ? `${year}-01-01`
        : precision === 'month'
          ? `${year}-0${(i % 9) + 1}-01`
          : `${year}-0${(i % 9) + 1}-${String((i % 27) + 1).padStart(2, '0')}`;
    nodes.push({
      id: `syn-${i}`,
      name: `合成组织 ${String(i + 1).padStart(3, '0')}`,
      kind: KINDS[i % KINDS.length],
      country_code: COUNTRIES[i % COUNTRIES.length],
      founded_date: founded,
      founded_precision: precision,
      depth: null,
      is_root: true,
      child_count: 0,
      parent_count: 0,
    });
  }
  // Ten components of four orgs (indices 0–39); the remaining orgs are isolated.
  // One edge is a range so the S-03 "ranges" state has a fixture on screen.
  for (let group = 0; group < 10; group += 1) {
    const base = group * 4;
    for (let step = 0; step < 3; step += 1) {
      const child = base + step;
      const parent = base + step + 1;
      const relationYear = 1965 + ((child * 11) % 50);
      edges.push({
        fact_id: `syn-f-${child}`,
        parent_org_id: `syn-${parent}`,
        child_org_id: `syn-${child}`,
        predicate_code: 'split_from',
        relation_date: `${relationYear}-01-01`,
        start_precision: 'year',
        end_date: group === 0 && step === 0 ? `${relationYear + 9}-01-01` : null,
        end_precision: group === 0 && step === 0 ? 'year' : 'unknown',
        qualifier: 'exact',
        amount: null,
      });
    }
  }
  return { nodes, edges };
}
