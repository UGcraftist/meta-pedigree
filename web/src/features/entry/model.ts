/**
 * S-10 entry station pure model (T-014a). Forms → RPC payloads, validation the
 * SQL cannot do kindly, and human messages for the exceptions the RPCs raise.
 */

export interface EntryFormBase {
  visibility: 'public' | 'hidden';
}

export interface OrgForm extends EntryFormBase {
  id?: string;
  name: string;
  kind: string;
  country: string;
  foundedYear: string;
  sourceUrl: string;
  sourceTitle: string;
  noSource: boolean;
}

export interface PersonForm extends EntryFormBase {
  id?: string;
  name: string;
  country: string;
  birthYear: string;
  deathYear: string;
}

export interface RelationTypeForm {
  code: string;
  labelZh: string;
  labelEn: string;
  impliedParent: boolean;
  parentEnd: 'subject' | 'object';
  subjectKinds: string;
  objectKinds: string;
}

export interface RelationForm extends EntryFormBase {
  subjectKind: 'org' | 'person';
  subjectId: string;
  predicate: string;
  objectKind: '' | 'org' | 'person';
  objectId: string;
  startYear: string;
  endYear: string;
  sourceUrl: string;
  sourceTitle: string;
  noSource: boolean;
}

export interface SourceForm {
  url: string;
  kind: string;
  title: string;
  author: string;
  page: string;
  quote: string;
  licence: string;
}

export interface Built<T> {
  ok: boolean;
  payload: T | null;
  errors: string[];
}

const YEAR = /^\d{4}$/;
const CODE = /^[a-z][a-z0-9_]*$/;
const COUNTRY = /^[A-Za-z]{2}$/;

function yearDate(value: string): string | null | 'invalid' {
  const year = value.trim();
  if (year === '') return null;
  return YEAR.test(year) ? `${year}-01-01` : 'invalid';
}

function dump(values: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) if (value) out[key] = value;
  return out;
}

export function buildOrgPayload(form: OrgForm, touched?: string[]): Built<Record<string, unknown>> {
  // On a prefilled edit (T-014b) only the touched keys are sent: the SQL update
  // is presence-based, so an untouched blank year must not supersede the fact
  // and must not demand a source for the prefilled year.
  const editing = form.id !== undefined;
  // Editing without an explicit touched list is a name-only save, never the
  // create payload: that fallback is what used to wipe fields.
  const effectiveTouched = touched ?? (editing ? ['name'] : undefined);
  const include = (key: string) => !editing || effectiveTouched === undefined || effectiveTouched.includes(key);
  const foundedTouched = include('founded_date');
  const sourceTouched = include('sources') || include('no_source');

  const errors: string[] = [];
  if (form.name.trim() === '') errors.push('名称必填。');
  if (include('country_code') && form.country.trim() !== '' && !COUNTRY.test(form.country.trim())) {
    errors.push('国家代码需两个字母，例如 US。');
  }
  const founded = yearDate(form.foundedYear);
  if (!editing || foundedTouched) {
    if (founded === 'invalid') errors.push('成立年份需四位数字。');
  }
  const foundedDate = founded && founded !== 'invalid' ? founded : null;
  if (!editing && foundedDate !== null && !form.noSource && form.sourceUrl.trim() === '') {
    errors.push('成立年份需要来源 URL，或勾选“无来源”。');
  }
  if (editing && foundedTouched && foundedDate !== null && !form.noSource && form.sourceUrl.trim() === '') {
    errors.push('修改成立年份需要来源 URL，或勾选“无来源”。');
  }
  if (form.sourceUrl.trim() !== '' && !/^https?:\/\//i.test(form.sourceUrl.trim())) {
    errors.push('来源 URL 需以 http(s):// 开头。');
  }
  if (foundedDate === null && form.sourceUrl.trim() !== '') {
    errors.push('没有成立年份时无法挂来源，请先填写成立年。');
  }
  if (form.sourceUrl.trim() !== '' && form.noSource) {
    errors.push('勾选“无来源”时不要再填来源 URL。');
  }
  if (errors.length > 0) return { ok: false, payload: null, errors };

  const payload: Record<string, unknown> = { ...(form.id ? { id: form.id } : {}), name: form.name.trim() };
  if (include('kind')) payload.kind = form.kind;
  if (include('country_code')) payload.country_code = form.country.trim().toUpperCase() || null;
  // A source/no-source decision on its own must reach the SQL same-date branch,
  // which needs the (unchanged) founded_date in the payload to attach it.
  if (foundedTouched || (sourceTouched && foundedDate !== null)) {
    payload.founded_date = foundedDate;
    payload.founded_precision = foundedDate ? 'year' : 'unknown';
  }
  if (include('visibility')) payload.visibility = form.visibility;
  if (include('no_source')) payload.no_source = form.noSource;
  if (include('sources') && form.sourceUrl.trim() !== '') {
    payload.sources = [dump({ url: form.sourceUrl.trim(), title: form.sourceTitle.trim() })];
  }
  return { ok: true, errors: [], payload };
}

export function buildPersonPayload(form: PersonForm, touched?: string[]): Built<Record<string, unknown>> {
  const errors: string[] = [];
  if (form.name.trim() === '') errors.push('姓名必填。');
  if (form.country.trim() !== '' && !COUNTRY.test(form.country.trim())) errors.push('国家代码需两个字母。');
  const birth = yearDate(form.birthYear);
  const death = yearDate(form.deathYear);
  if (birth === 'invalid') errors.push('出生年份需四位数字。');
  if (death === 'invalid') errors.push('去世年份需四位数字。');
  if (errors.length > 0) return { ok: false, payload: null, errors };
  const editing = form.id !== undefined;
  const effectiveTouched = touched ?? (editing ? ['name'] : undefined);
  const include = (key: string) => !editing || effectiveTouched === undefined || effectiveTouched.includes(key);
  const payload: Record<string, unknown> = { ...(form.id ? { id: form.id } : {}), name: form.name.trim() };
  if (include('country_code')) payload.country_code = form.country.trim().toUpperCase() || null;
  if (include('birth_date')) {
    payload.birth_date = birth && birth !== 'invalid' ? birth : null;
    payload.birth_precision = birth && birth !== 'invalid' ? 'year' : 'unknown';
  }
  if (include('death_date')) {
    payload.death_date = death && death !== 'invalid' ? death : null;
    payload.death_precision = death && death !== 'invalid' ? 'year' : 'unknown';
  }
  if (include('visibility')) payload.visibility = form.visibility;
  return { ok: true, errors: [], payload };
}

function kindList(value: string): string[] {
  return value
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

export function buildRelationTypePayload(form: RelationTypeForm): Built<Record<string, unknown>> {
  const errors: string[] = [];
  if (!CODE.test(form.code.trim())) errors.push('编码需小写字母开头，仅小写字母/数字/下划线。');
  if (form.labelZh.trim() === '') errors.push('中文标签必填。');
  if (errors.length > 0) return { ok: false, payload: null, errors };
  return {
    ok: true,
    errors: [],
    payload: {
      code: form.code.trim(),
      label_zh: form.labelZh.trim(),
      label_en: form.labelEn.trim(),
      implied_parent: form.impliedParent,
      parent_end: form.parentEnd,
      subject_kinds: kindList(form.subjectKinds),
      object_kinds: kindList(form.objectKinds),
      is_active: true,
    },
  };
}

export function buildRelationPayload(form: RelationForm): Built<Record<string, unknown>> {
  const errors: string[] = [];
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(form.subjectId.trim())) errors.push('主体 ID 需是 UUID。');
  if (form.predicate.trim() === '') errors.push('谓词必填（先在词语表登记）。');
  if (form.objectKind !== '' && form.objectId.trim() !== '' && !uuid.test(form.objectId.trim())) {
    errors.push('客体 ID 需是 UUID。');
  }
  if (form.objectKind !== '' && form.objectId.trim() === '') errors.push('选择了客体类型就要填客体 ID。');
  const start = yearDate(form.startYear);
  const end = yearDate(form.endYear);
  if (start === 'invalid') errors.push('开始年份需四位数字。');
  if (end === 'invalid') errors.push('结束年份需四位数字。');
  if (!form.noSource && form.sourceUrl.trim() === '') errors.push('需要来源 URL，或勾选“无来源”。');
  if (form.sourceUrl.trim() !== '' && !/^https?:\/\//i.test(form.sourceUrl.trim())) {
    errors.push('来源 URL 需以 http(s):// 开头。');
  }
  if (errors.length > 0) return { ok: false, payload: null, errors };
  return {
    ok: true,
    errors: [],
    payload: {
      subject_kind: form.subjectKind,
      subject_id: form.subjectId.trim(),
      predicate_code: form.predicate.trim(),
      object_kind: form.objectKind || null,
      object_id: form.objectKind !== '' ? form.objectId.trim() : null,
      start_date: start && start !== 'invalid' ? start : null,
      start_precision: start && start !== 'invalid' ? 'year' : 'unknown',
      end_date: end && end !== 'invalid' ? end : null,
      end_precision: end && end !== 'invalid' ? 'year' : 'unknown',
      no_source: form.noSource,
      visibility: form.visibility,
      sources:
        form.sourceUrl.trim() !== '' ? [dump({ url: form.sourceUrl.trim(), title: form.sourceTitle.trim() })] : [],
    },
  };
}

export function buildSourcePayload(form: SourceForm): Built<Record<string, unknown>> {
  const errors: string[] = [];
  const url = form.url.trim();
  if (url === '') errors.push('URL 必填。');
  else if (!/^https?:\/\//i.test(url)) errors.push('URL 需以 http(s):// 开头。');
  if (errors.length > 0) return { ok: false, payload: null, errors };
  return {
    ok: true,
    errors: [],
    payload: {
      url,
      kind: form.kind,
      ...dump({
        title: form.title.trim(),
        author: form.author.trim(),
        page: form.page.trim(),
        quote: form.quote.trim(),
        licence: form.licence.trim(),
      }),
    },
  };
}

/** Turn an RPC exception into something a curator can act on (NFR UX). */
export function mapEntryError(message: string): string {
  const text = message.toLowerCase();
  if (text.includes('editor role required')) return '需要编辑权限（当前账号不是 editor）。';
  if (text.includes('dangling')) return '引用的对象不存在（悬空 ID），请检查后再提交。';
  if (text.includes('needs a source')) return '需要至少一个来源，或勾选“无来源”。';
  if (text.includes('only published') || text.includes('cannot be')) return '只允许在“发布”和“争议”之间切换。';
  if (text.includes('already published')) return '该事实已发布。';
  if (text.includes('unknown predicate')) return '谓词未注册或已停用，请先在词语表登记。';
  if (text.includes('inactive')) return '该谓词已停用。';
  if (text.includes('duplicate key')) return '编码已存在，请换一个。';
  if (text.includes('does not accept')) return '谓词不接受这种主体/客体类型，请检查登记的主客体种类。';
  if (text.includes('requires an object')) return '该谓词需要一个客体，请填写客体类型与 ID。';
  if (text.includes('cannot extract elements')) return '数组字段格式不对（应传数组）。';
  if (text.includes('axis code must match')) return '立场轴编码需小写字母/数字/下划线。';
  if (text.includes('scale_min')) return '立场量程需满足 min < max。';
  if (text.includes('decision must be')) return '决策类型无效。';
  if (text.includes('at least two candidates')) return '同名决策至少需要两个候选组织。';
  if (text.includes('unknown stance axis')) return '立场轴不存在。';
  if (text.includes('country_code')) return '国家代码格式不正确。';
  if (text.includes('not-null') || text.includes('null value in column')) return '有必填字段为空，请补全后再提交。';
  if (text.includes('violates check constraint')) return '字段组合不符合约束（例如日期与精度需同时填写）。';
  // Keep the raw PostgREST text in the console for diagnosis, never on screen.
  console.error('unmapped entry RPC error:', message);
  return '操作未完成，请稍后重试；若持续失败请联系管理员。';
}
