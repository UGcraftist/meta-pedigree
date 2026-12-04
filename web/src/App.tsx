import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import { LoginScreen } from './features/auth/LoginScreen';
import { TreeScreen } from './features/tree/TreeScreen';
import {
  ApiError,
  fetchRelationEdges,
  fetchRelationTypes,
  fetchTree,
  type RelationTypeMetaRow,
  type TreeData,
} from './lib/api';
import { SYNTHETIC_FIXTURE, syntheticRelationTypes, syntheticRelations, syntheticTree } from './lib/synthetic';
import type { RelationEdgeRow } from './lib/types';

function TreeLoader() {
  // Dev-only 100-org fixture for the T-011 browser check; never in a prod build.
  const fixture = import.meta.env.DEV ? window.localStorage.getItem('mp-fixture') : null;
  const syntheticData = fixture === SYNTHETIC_FIXTURE ? syntheticTree() : null;
  const [data, setData] = useState<TreeData | null>(syntheticData);
  const [version, setVersion] = useState(0);
  const [relations, setRelations] = useState<RelationEdgeRow[]>(() =>
    syntheticData ? syntheticRelations(syntheticData.nodes) : [],
  );
  const [relationTypes, setRelationTypes] = useState<RelationTypeMetaRow[]>(() =>
    syntheticData ? syntheticRelationTypes() : [],
  );
  const [relationsError, setRelationsError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (syntheticData) return;
    let alive = true;
    fetchTree()
      .then((tree) => {
        if (alive) setData(tree);
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof ApiError ? e.message : String(e));
      });
    return () => {
      alive = false;
    };
  }, [syntheticData, version]);

  // The network read model loads after the tree: a missing/failed
  // `relation_edges` must not blank the tree or the timeline (CR-014).
  useEffect(() => {
    if (!data || syntheticData) return;
    let alive = true;
    Promise.all([fetchRelationEdges(), fetchRelationTypes()])
      .then(([edges, types]) => {
        if (!alive) return;
        setRelations(edges);
        setRelationTypes(types);
        setRelationsError(null);
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setRelations([]);
        setRelationsError(e instanceof ApiError ? e.message : String(e));
      });
    return () => {
      alive = false;
    };
  }, [data, syntheticData]);

  if (error) {
    return (
      <main className="panel error-panel">
        <h2>读取谱系失败</h2>
        <p className="error" role="alert">
          {error}
        </p>
        <p className="muted">常见原因：迁移未应用、网络不可达，或当前账号不是编辑。刷新可重试。</p>
      </main>
    );
  }
  if (!data)
    return (
      <main className="panel">
        <p className="muted">载入谱系数据…</p>
      </main>
    );
  if (data.nodes.length === 0) {
    return (
      <main className="panel">
        <h2>还没有可显示的组织</h2>
        <p className="muted">
          数据可能尚未导入，或当前账号看不到任何公开组织。先重试；仍然为空的话，检查 seed 是否导入、迁移是否应用。
        </p>
        <div className="drawer-actions">
          <button className="ghost" onClick={() => window.location.reload()}>
            重试
          </button>
          <span className="muted">必要时运行 `make seed` 或联系管理员。</span>
        </div>
      </main>
    );
  }
  return (
    <TreeScreen
      data={data}
      relations={relations}
      relationTypes={relationTypes}
      relationsError={relationsError}
      onSaved={() => setVersion((value) => value + 1)}
    />
  );
}

function Gate() {
  const { session, appUser, loading, error } = useAuth();
  if (loading)
    return (
      <main className="panel">
        <p className="muted">检查登录状态…</p>
      </main>
    );
  if (error && !session)
    return (
      <main className="panel">
        <p className="error">{error}</p>
      </main>
    );
  if (!session) return <LoginScreen />;
  if (!appUser || (appUser.role !== 'editor' && appUser.role !== 'admin')) {
    return (
      <main className="panel">
        <h2>无访问权限</h2>
        <p className="muted">账号已登录，但未在 app_users 中登记为编辑（R1 访问门）。请联系管理员分配角色。</p>
        <p className="muted">已登录：{session.user.email}</p>
      </main>
    );
  }
  return <TreeLoader />;
}

export default function App() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  );
}
