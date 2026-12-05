import { useEffect, useState } from 'react';
import {
  fetchEditorOrgRow,
  fetchEditorPersonRow,
  fetchOrgCandidates,
  fetchOrgDetail,
  fetchPersonDetail,
  fetchRecentAudit,
  fetchStances,
  recordMergeDecision,
  submitFact,
  upsertFact,
  upsertOrg,
  upsertPerson,
  upsertRelationType,
  upsertSource,
  upsertStance,
  upsertStanceAxis,
  type AuditRow,
  type StanceRow,
} from '../../lib/api';
import {
  buildOrgPayload,
  buildPersonPayload,
  buildRelationPayload,
  buildRelationTypePayload,
  buildSourcePayload,
  mapEntryError,
  type OrgForm,
  type RelationForm,
  type PersonForm,
  type RelationTypeForm,
  type SourceForm,
} from './model';

type Tab = 'org' | 'person' | 'relation' | 'source' | 'registry' | 'stance' | 'audit';

const KINDS = ['company', 'lab', 'program', 'team', 'government', 'other', 'party'] as const;
const SOURCE_KINDS = ['article', 'interview', 'book', 'filing', 'dataset', 'video', 'other'] as const;

const EMPTY_ORG: OrgForm = {
  name: '',
  kind: 'company',
  country: '',
  foundedYear: '',
  sourceUrl: '',
  sourceTitle: '',
  noSource: false,
  visibility: 'public',
};
const EMPTY_PERSON: PersonForm = { name: '', country: '', birthYear: '', deathYear: '', visibility: 'public' };
const EMPTY_RELATION: RelationTypeForm = {
  code: '',
  labelZh: '',
  labelEn: '',
  impliedParent: true,
  parentEnd: 'subject',
  subjectKinds: 'org',
  objectKinds: 'org',
};
const EMPTY_RELATION_FORM: RelationForm = {
  subjectKind: 'org',
  subjectId: '',
  predicate: '',
  objectKind: 'org',
  objectId: '',
  startYear: '',
  endYear: '',
  sourceUrl: '',
  sourceTitle: '',
  noSource: false,
  visibility: 'public',
};

const EMPTY_SOURCE: SourceForm = { url: '', kind: 'article', title: '', author: '', page: '', quote: '', licence: '' };

/**
 * S-10 entry station (T-014a). An overlay, not a fourth URL view (CR-009 pins
 * the view set); editors create or revise orgs/persons/predicates/sources and
 * see the resulting id, with RPC errors mapped to actionable messages.
 */
export function EntryStation({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [tab, setTab] = useState<Tab>('org');
  const [org, setOrg] = useState<OrgForm>(EMPTY_ORG);
  const [person, setPerson] = useState<PersonForm>(EMPTY_PERSON);
  const [relation, setRelation] = useState<RelationTypeForm>(EMPTY_RELATION);
  const [source, setSource] = useState<SourceForm>(EMPTY_SOURCE);
  const [relationForm, setRelationForm] = useState<RelationForm>(EMPTY_RELATION_FORM);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editOrgId, setEditOrgId] = useState('');
  const [editPersonId, setEditPersonId] = useState('');
  const [baselineOrg, setBaselineOrg] = useState<OrgForm | null>(null);
  const [baselinePerson, setBaselinePerson] = useState<PersonForm | null>(null);
  const [candidates, setCandidates] = useState<{ id: string; name: string; kind: string }[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [axis, setAxis] = useState({ code: '', labelZh: '', labelEn: '', min: '-1', max: '1' });
  const [stance, setStance] = useState({ party: '', axisCode: '', value: '0' });
  const [stanceRows, setStanceRows] = useState<StanceRow[]>([]);
  const [stanceLoading, setStanceLoading] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = async (
    build: () => { ok: boolean; payload: Record<string, unknown> | null; errors: string[] },
    call: (payload: Record<string, unknown>) => Promise<string>,
  ) => {
    setSaved(null);
    const built = build();
    if (!built.ok || built.payload === null) {
      setErrors(built.errors);
      return;
    }
    setErrors([]);
    setBusy(true);
    try {
      const id = await call(built.payload);
      setSaved(id);
      window.setTimeout(onSaved, 600);
    } catch (e) {
      setErrors([mapEntryError(e instanceof Error ? e.message : String(e))]);
    } finally {
      setBusy(false);
    }
  };

  const submitRelation = async () => {
    setSaved(null);
    const built = buildRelationPayload(relationForm);
    if (!built.ok || built.payload === null) {
      setErrors(built.errors);
      return;
    }
    setErrors([]);
    setBusy(true);
    try {
      const id = await upsertFact(built.payload);
      await submitFact(id);
      setSaved(id);
      window.setTimeout(onSaved, 600);
    } catch (e) {
      setErrors([mapEntryError(e instanceof Error ? e.message : String(e))]);
    } finally {
      setBusy(false);
    }
  };

  const loadOrg = async () => {
    setErrors([]);
    try {
      // Editor row read first: the public view hides hidden rows, but an editor
      // must be able to load (and unhide) one they just hid.
      const row = (await fetchEditorOrgRow(editOrgId.trim())) ?? (await fetchOrgDetail(editOrgId.trim()));
      if (!row) {
        setErrors(['该组织不存在或对当前账号不可见。']);
        return;
      }
      const next: OrgForm = {
        ...EMPTY_ORG,
        id: row.id,
        name: row.name,
        kind: row.kind,
        country: row.country_code ?? '',
        foundedYear: row.founded_date ? row.founded_date.slice(0, 4) : '',
        visibility: 'visibility' in row ? row.visibility : 'public',
      };
      setOrg(next);
      setBaselineOrg(next);
      setCandidates([]);
      setSaved(null);
    } catch (e) {
      setErrors([mapEntryError(e instanceof Error ? e.message : String(e))]);
    }
  };

  const loadPerson = async () => {
    setErrors([]);
    try {
      const row = (await fetchEditorPersonRow(editPersonId.trim())) ?? (await fetchPersonDetail(editPersonId.trim()));
      if (!row) {
        setErrors(['该人物不存在或对当前账号不可见。']);
        return;
      }
      const next: PersonForm = {
        ...EMPTY_PERSON,
        id: row.id,
        name: row.name,
        country: row.country_code ?? '',
        birthYear: row.birth_date ? row.birth_date.slice(0, 4) : '',
        deathYear: row.death_date ? row.death_date.slice(0, 4) : '',
        visibility: 'visibility' in row ? row.visibility : 'public',
      };
      setPerson(next);
      setBaselinePerson(next);
      setSaved(null);
    } catch (e) {
      setErrors([mapEntryError(e instanceof Error ? e.message : String(e))]);
    }
  };

  const touchedOrg = (): string[] => {
    if (!org.id || !baselineOrg) return [];
    const keys: string[] = ['name'];
    if (org.kind !== baselineOrg.kind) keys.push('kind');
    if (org.country !== baselineOrg.country) keys.push('country_code');
    if (org.foundedYear !== baselineOrg.foundedYear) keys.push('founded_date');
    if (org.visibility !== baselineOrg.visibility) keys.push('visibility');
    if (org.noSource !== baselineOrg.noSource) keys.push('no_source');
    if (org.sourceUrl !== '' || org.sourceTitle !== '') {
      keys.push('sources');
      // attaching a real source must clear no_source, or the drawer hides it
      if (!org.noSource) keys.push('no_source');
    }
    return keys;
  };

  const touchedPerson = (): string[] => {
    if (!person.id || !baselinePerson) return [];
    const keys: string[] = ['name'];
    if (person.country !== baselinePerson.country) keys.push('country_code');
    if (person.birthYear !== baselinePerson.birthYear) keys.push('birth_date');
    if (person.deathYear !== baselinePerson.deathYear) keys.push('death_date');
    if (person.visibility !== baselinePerson.visibility) keys.push('visibility');
    return keys;
  };

  const findCandidates = async () => {
    setErrors([]);
    try {
      const rows = await fetchOrgCandidates(org.name);
      // Keep the loaded org in the candidate set: the decision is about all
      // same-name rows, including the one being viewed.
      setCandidates(rows);
    } catch (e) {
      setErrors([mapEntryError(e instanceof Error ? e.message : String(e))]);
    }
  };

  const recordDecision = async () => {
    if (candidates.length < 2 || org.sourceUrl.trim() === '') return;
    setErrors([]);
    setBusy(true);
    try {
      const sourceId = await upsertSource({
        url: org.sourceUrl.trim(),
        title: org.sourceTitle.trim() || '同名决策来源',
      });
      await recordMergeDecision(
        candidates.map((row) => row.id),
        sourceId,
        'keep_separate',
      );
      setSaved('已记录“保持独立”决策');
    } catch (e) {
      setErrors([mapEntryError(e instanceof Error ? e.message : String(e))]);
    } finally {
      setBusy(false);
    }
  };

  const field = (label: string, input: React.ReactNode) => (
    <label>
      {label}
      {input}
    </label>
  );

  return (
    <div className="station-backdrop" role="dialog" aria-modal="true" aria-label="数据录入与核验台">
      <div className="station">
        <header>
          <h2>数据录入与核验台</h2>
          <button className="ghost" onClick={onClose} aria-label="关闭数据录入与核验台">
            ×
          </button>
        </header>
        <div className="station-tabs" role="tablist" aria-label="录入类型">
          {(
            [
              ['org', '组织'],
              ['person', '人物'],
              ['relation', '关系'],
              ['source', '来源'],
              ['registry', '词语表'],
              ['stance', '立场'],
              ['audit', '审计'],
            ] as [Tab, string][]
          ).map(([value, label]) => (
            <button
              key={value}
              role="tab"
              aria-selected={tab === value}
              className={tab === value ? 'on' : ''}
              onClick={() => {
                setTab(value);
                setErrors([]);
                setSaved(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'org' && (
          <form
            className="station-form"
            onSubmit={(e) => {
              e.preventDefault();
              void submit(() => buildOrgPayload(org, touchedOrg()), upsertOrg);
            }}
          >
            <div className="station-load">
              <input value={editOrgId} onChange={(e) => setEditOrgId(e.target.value)} placeholder="已有组织 UUID" />
              <button type="button" className="ghost" onClick={() => void loadOrg()}>
                载入组织
              </button>
            </div>
            {field('名称', <input value={org.name} onChange={(e) => setOrg({ ...org, name: e.target.value })} />)}
            {field(
              '类型',
              <select value={org.kind} onChange={(e) => setOrg({ ...org, kind: e.target.value })}>
                {KINDS.map((kind) => (
                  <option key={kind}>{kind}</option>
                ))}
              </select>,
            )}
            {field(
              '国家',
              <input
                value={org.country}
                size={2}
                onChange={(e) => setOrg({ ...org, country: e.target.value })}
                placeholder="US"
              />,
            )}
            {field(
              '成立年',
              <input
                value={org.foundedYear}
                size={4}
                onChange={(e) => setOrg({ ...org, foundedYear: e.target.value })}
                placeholder="2019"
              />,
            )}
            {field(
              '来源 URL',
              <input
                value={org.sourceUrl}
                onChange={(e) => setOrg({ ...org, sourceUrl: e.target.value })}
                placeholder="https://…"
              />,
            )}
            {field(
              '来源标题',
              <input value={org.sourceTitle} onChange={(e) => setOrg({ ...org, sourceTitle: e.target.value })} />,
            )}
            <label className="inline">
              <input
                type="checkbox"
                checked={org.noSource}
                onChange={(e) => setOrg({ ...org, noSource: e.target.checked })}
              />
              无来源（记录为争议/无来源事实）
            </label>
            {field(
              '可见性',
              <select
                value={org.visibility}
                onChange={(e) => setOrg({ ...org, visibility: e.target.value as 'public' | 'hidden' })}
              >
                <option value="public">公开</option>
                <option value="hidden">隐藏</option>
              </select>,
            )}
            <button type="submit" disabled={busy}>
              {busy ? '保存中…' : '保存组织'}
            </button>
            <div className="station-candidates">
              <button type="button" className="ghost" onClick={() => void findCandidates()}>
                查找同名候选
              </button>
              {candidates.length > 0 && (
                <ul>
                  {candidates.map((row) => (
                    <li key={row.id}>
                      {row.name} · {row.kind} · <code>{row.id}</code>
                    </li>
                  ))}
                </ul>
              )}
              {candidates.length >= 2 && (
                <button
                  type="button"
                  className="ghost"
                  disabled={busy || org.sourceUrl.trim() === ''}
                  onClick={() => void recordDecision()}
                >
                  记录“保持独立”决策（需来源 URL）
                </button>
              )}
            </div>
          </form>
        )}

        {tab === 'person' && (
          <form
            className="station-form"
            onSubmit={(e) => {
              e.preventDefault();
              void submit(() => buildPersonPayload(person, touchedPerson()), upsertPerson);
            }}
          >
            <div className="station-load">
              <input
                value={editPersonId}
                onChange={(e) => setEditPersonId(e.target.value)}
                placeholder="已有人物 UUID"
              />
              <button type="button" className="ghost" onClick={() => void loadPerson()}>
                载入人物
              </button>
            </div>
            {field(
              '姓名',
              <input value={person.name} onChange={(e) => setPerson({ ...person, name: e.target.value })} />,
            )}
            {field(
              '国家',
              <input
                value={person.country}
                size={2}
                onChange={(e) => setPerson({ ...person, country: e.target.value })}
                placeholder="US"
              />,
            )}
            {field(
              '出生年',
              <input
                value={person.birthYear}
                size={4}
                onChange={(e) => setPerson({ ...person, birthYear: e.target.value })}
              />,
            )}
            {field(
              '去世年',
              <input
                value={person.deathYear}
                size={4}
                onChange={(e) => setPerson({ ...person, deathYear: e.target.value })}
              />,
            )}
            {field(
              '可见性',
              <select
                value={person.visibility}
                onChange={(e) => setPerson({ ...person, visibility: e.target.value as 'public' | 'hidden' })}
              >
                <option value="public">公开</option>
                <option value="hidden">隐藏</option>
              </select>,
            )}
            <p className="muted">别名不在这里填写：别名是带来源的 also_known_as 事实。</p>
            <button type="submit" disabled={busy}>
              {busy ? '保存中…' : '保存人物'}
            </button>
          </form>
        )}

        {tab === 'relation' && (
          <form
            className="station-form"
            onSubmit={(e) => {
              e.preventDefault();
              void submitRelation();
            }}
          >
            {field(
              '主体类型',
              <select
                value={relationForm.subjectKind}
                onChange={(e) => setRelationForm({ ...relationForm, subjectKind: e.target.value as 'org' | 'person' })}
              >
                <option value="org">组织</option>
                <option value="person">人物</option>
              </select>,
            )}
            {field(
              '主体 ID',
              <input
                value={relationForm.subjectId}
                onChange={(e) => setRelationForm({ ...relationForm, subjectId: e.target.value })}
                placeholder="UUID"
              />,
            )}
            {field(
              '谓词',
              <input
                value={relationForm.predicate}
                onChange={(e) => setRelationForm({ ...relationForm, predicate: e.target.value })}
                placeholder="founded / worked_at / acquired …"
              />,
            )}
            {field(
              '客体类型',
              <select
                value={relationForm.objectKind}
                onChange={(e) =>
                  setRelationForm({ ...relationForm, objectKind: e.target.value as '' | 'org' | 'person' })
                }
              >
                <option value="">无客体</option>
                <option value="org">组织</option>
                <option value="person">人物</option>
              </select>,
            )}
            {field(
              '客体 ID',
              <input
                value={relationForm.objectId}
                onChange={(e) => setRelationForm({ ...relationForm, objectId: e.target.value })}
                placeholder="UUID（可留空）"
              />,
            )}
            {field(
              '开始年',
              <input
                value={relationForm.startYear}
                size={4}
                onChange={(e) => setRelationForm({ ...relationForm, startYear: e.target.value })}
              />,
            )}
            {field(
              '结束年',
              <input
                value={relationForm.endYear}
                size={4}
                onChange={(e) => setRelationForm({ ...relationForm, endYear: e.target.value })}
              />,
            )}
            {field(
              '来源 URL',
              <input
                value={relationForm.sourceUrl}
                onChange={(e) => setRelationForm({ ...relationForm, sourceUrl: e.target.value })}
                placeholder="https://…"
              />,
            )}
            {field(
              '来源标题',
              <input
                value={relationForm.sourceTitle}
                onChange={(e) => setRelationForm({ ...relationForm, sourceTitle: e.target.value })}
              />,
            )}
            <label className="inline">
              <input
                type="checkbox"
                checked={relationForm.noSource}
                onChange={(e) => setRelationForm({ ...relationForm, noSource: e.target.checked })}
              />
              无来源
            </label>
            <button type="submit" disabled={busy}>
              {busy ? '保存中…' : '保存并发布关系'}
            </button>
          </form>
        )}

        {tab === 'source' && (
          <form
            className="station-form"
            onSubmit={(e) => {
              e.preventDefault();
              void submit(() => buildSourcePayload(source), upsertSource);
            }}
          >
            {field(
              'URL',
              <input
                value={source.url}
                onChange={(e) => setSource({ ...source, url: e.target.value })}
                placeholder="https://…"
              />,
            )}
            {field(
              '种类',
              <select value={source.kind} onChange={(e) => setSource({ ...source, kind: e.target.value })}>
                {SOURCE_KINDS.map((kind) => (
                  <option key={kind}>{kind}</option>
                ))}
              </select>,
            )}
            {field(
              '标题',
              <input value={source.title} onChange={(e) => setSource({ ...source, title: e.target.value })} />,
            )}
            {field(
              '作者',
              <input value={source.author} onChange={(e) => setSource({ ...source, author: e.target.value })} />,
            )}
            {field(
              '页码',
              <input value={source.page} onChange={(e) => setSource({ ...source, page: e.target.value })} />,
            )}
            {field(
              '引文',
              <textarea value={source.quote} onChange={(e) => setSource({ ...source, quote: e.target.value })} />,
            )}
            {field(
              '许可/条款',
              <input
                value={source.licence}
                onChange={(e) => setSource({ ...source, licence: e.target.value })}
                placeholder="official / party / news / unknown"
              />,
            )}
            <button type="submit" disabled={busy}>
              {busy ? '保存中…' : '保存来源'}
            </button>
          </form>
        )}

        {tab === 'registry' && (
          <form
            className="station-form"
            onSubmit={(e) => {
              e.preventDefault();
              void submit(() => buildRelationTypePayload(relation), upsertRelationType);
            }}
          >
            {field(
              '编码',
              <input
                value={relation.code}
                onChange={(e) => setRelation({ ...relation, code: e.target.value })}
                placeholder="electoral_alliance"
              />,
            )}
            {field(
              '中文标签',
              <input
                value={relation.labelZh}
                onChange={(e) => setRelation({ ...relation, labelZh: e.target.value })}
              />,
            )}
            {field(
              '英文标签',
              <input
                value={relation.labelEn}
                onChange={(e) => setRelation({ ...relation, labelEn: e.target.value })}
              />,
            )}
            <label className="inline">
              <input
                type="checkbox"
                checked={relation.impliedParent}
                onChange={(e) => setRelation({ ...relation, impliedParent: e.target.checked })}
              />
              在谱系中隐含父子
            </label>
            {field(
              '父端',
              <select
                value={relation.parentEnd}
                onChange={(e) => setRelation({ ...relation, parentEnd: e.target.value as 'subject' | 'object' })}
              >
                <option value="subject">subject 是父</option>
                <option value="object">object 是父</option>
              </select>,
            )}
            {field(
              '主体种类（逗号）',
              <input
                value={relation.subjectKinds}
                onChange={(e) => setRelation({ ...relation, subjectKinds: e.target.value })}
              />,
            )}
            {field(
              '客体种类（逗号）',
              <input
                value={relation.objectKinds}
                onChange={(e) => setRelation({ ...relation, objectKinds: e.target.value })}
              />,
            )}
            <button type="submit" disabled={busy}>
              {busy ? '保存中…' : '保存谓词'}
            </button>
          </form>
        )}

        {tab === 'stance' && (
          <div className="station-form">
            <h3>新建立场轴</h3>
            <label>
              编码
              <input
                value={axis.code}
                onChange={(e) => setAxis({ ...axis, code: e.target.value })}
                placeholder="left_right"
              />
            </label>
            <label>
              中文标签
              <input value={axis.labelZh} onChange={(e) => setAxis({ ...axis, labelZh: e.target.value })} />
            </label>
            <label>
              英文标签
              <input value={axis.labelEn} onChange={(e) => setAxis({ ...axis, labelEn: e.target.value })} />
            </label>
            <label>
              最小
              <input value={axis.min} onChange={(e) => setAxis({ ...axis, min: e.target.value })} />
            </label>
            <label>
              最大
              <input value={axis.max} onChange={(e) => setAxis({ ...axis, max: e.target.value })} />
            </label>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (
                  axis.min.trim() === '' ||
                  axis.max.trim() === '' ||
                  Number.isNaN(Number(axis.min)) ||
                  Number.isNaN(Number(axis.max))
                ) {
                  setErrors(['立场量程需填写数字。']);
                  return;
                }
                setErrors([]);
                setBusy(true);
                upsertStanceAxis({
                  code: axis.code.trim(),
                  label_zh: axis.labelZh.trim(),
                  label_en: axis.labelEn.trim(),
                  scale_min: Number(axis.min),
                  scale_max: Number(axis.max),
                })
                  .then((code) => setSaved(`已建立立场轴 ${code}`))
                  .catch((e: unknown) => setErrors([mapEntryError(e instanceof Error ? e.message : String(e))]))
                  .finally(() => setBusy(false));
              }}
            >
              保存立场轴
            </button>
            <h3>挂一条立场</h3>
            <label>
              政党/组织 ID
              <input
                value={stance.party}
                onChange={(e) => setStance({ ...stance, party: e.target.value })}
                placeholder="UUID"
              />
            </label>
            <button
              type="button"
              className="ghost"
              disabled={busy || stanceLoading}
              onClick={() => {
                setStanceLoading(true);
                setErrors([]);
                fetchStances(stance.party)
                  .then(setStanceRows)
                  .catch((e: unknown) => setErrors([mapEntryError(e instanceof Error ? e.message : String(e))]))
                  .finally(() => setStanceLoading(false));
              }}
            >
              {stanceLoading ? '读取中…' : '读取该组织立场'}
            </button>
            <label>
              轴编码
              <input value={stance.axisCode} onChange={(e) => setStance({ ...stance, axisCode: e.target.value })} />
            </label>
            <label>
              值
              <input value={stance.value} onChange={(e) => setStance({ ...stance, value: e.target.value })} />
            </label>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (stance.value.trim() === '' || Number.isNaN(Number(stance.value))) {
                  setErrors(['立场值需填写数字。']);
                  return;
                }
                setErrors([]);
                setBusy(true);
                upsertStance({
                  party_org_id: stance.party.trim(),
                  axis_code: stance.axisCode.trim(),
                  value: Number(stance.value),
                })
                  .then((id) => {
                    setSaved(`已建立立场 ${id}（草稿）`);
                    return fetchStances(stance.party).then(setStanceRows);
                  })
                  .catch((e: unknown) => setErrors([mapEntryError(e instanceof Error ? e.message : String(e))]))
                  .finally(() => setBusy(false));
              }}
            >
              保存立场（草稿）
            </button>
            <h3>立场与来源</h3>
            {stanceRows.length === 0 ? (
              <p className="muted">还没有立场；读取一个组织后显示。</p>
            ) : (
              <ul className="station-stances">
                {stanceRows.map((row) => (
                  <li key={row.id}>
                    <strong>{row.axis_code}</strong> · {row.value} · {row.status} / {row.visibility}
                    {row.sources.length === 0 ? (
                      <span> · 无来源</span>
                    ) : (
                      <ul>
                        {row.sources.map((source) => (
                          <li key={`${row.id}-${source.url ?? source.title}`}>
                            {source.title}
                            {source.url ? (
                              <>
                                {' '}
                                · <a href={source.url} target="_blank" rel="noopener noreferrer">{source.url}</a>
                              </>
                            ) : null}
                            {source.licence ? ` · ${source.licence}` : null}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {tab === 'audit' && (
          <div className="station-form">
            <button
              type="button"
              className="ghost"
              onClick={() => {
                fetchRecentAudit()
                  .then(setAudit)
                  .catch((e: unknown) => setErrors([mapEntryError(e instanceof Error ? e.message : String(e))]));
              }}
            >
              刷新审计
            </button>
            <ul className="station-audit">
              {audit.map((row) => (
                <li key={row.id}>
                  {new Date(row.at).toLocaleString()} · {row.actor_email ?? '—'} · {row.action} · {row.entity ?? '—'}{' '}
                  {row.entity_id ? row.entity_id.slice(0, 8) : ''} ·{' '}
                  {Object.entries(row.summary)
                    .map(([k, v]) => `${k}: ${JSON.stringify(v)}`)
                    .join(' · ')}
                </li>
              ))}
            </ul>
          </div>
        )}

        {errors.length > 0 && (
          <div className="station-error" role="alert">
            <p>
              <strong>操作未完成</strong>
            </p>
            <ul className="error">
              {errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
            <p className="muted">按上面的提示修正后重试；权限或网络问题请稍后再试或联系管理员。</p>
          </div>
        )}
        {saved && (
          <p className="station-saved" role="status">
            已保存：<code>{saved}</code>
          </p>
        )}
      </div>
    </div>
  );
}
