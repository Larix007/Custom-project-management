#!/usr/bin/env python3
"""Extracts the delivered content of the Tracker v2 from its sources (read only).

    python3 tools/tracker-extract.py <tracker-v2 checkout> [<project root>]

Writes (a) the generated data files of the pack, src/packs/tracker/seeds/*.data.ts
(activity types, roles, document types, eSync table, former names and checklists,
parsed from the VBA modules), and (b) the oracle of the pack tests,
tests/packs/tracker-contract.json (tables and columns of schema/tables.yaml,
settings of schema/settings.yaml, and the rules of the source replayed here,
independently of the TypeScript: default chain of predecessors, eSync items).
A development tool, needed only when the original changes: Python 3 and PyYAML.
"""
import json, os, re, sys, yaml

if len(sys.argv) < 2:
    sys.exit(__doc__)
SRC = sys.argv[1].rstrip('/')
OUT = (sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')).rstrip('/')

def read(p):
    return open(f'{SRC}/{p}', encoding='utf-8', errors='replace').read()

def vba_value(tok):
    tok = tok.strip()
    if tok.startswith('"'): return tok[1:-1].replace('""', '"')
    if tok == 'True': return True
    if tok == 'False': return False
    if tok == 'Empty': return None
    return float(tok) if '.' in tok else int(tok)

def split_args(text):
    args, cur, inq = [], '', False
    for ch in text:
        if ch == '"': inq = not inq; cur += ch
        elif ch == ',' and not inq: args.append(cur); cur = ''
        else: cur += ch
    args.append(cur)
    return [vba_value(a) for a in args]

def function_body(text, name):
    m = re.search(r'(?:Public|Private) Function ' + name + r'\(.*?\n(.*?)\nEnd Function', text, re.S)
    assert m, name
    return m.group(1)

def arrays(body, prefix=r'[cr]\.Add Array\('):
    rows = []
    for line in body.split('\n'):
        m = re.match(r'\s*' + prefix + r'(.*)\)\s*$', line)
        if m: rows.append(split_args(m.group(1)))
    return rows

cat = read('src/features/setup/Set_Catalog.bas')
types = arrays(function_body(cat, 'TypeDefinitions'))
roles = arrays(function_body(cat, 'RoleDefinitions'))
ref_types = arrays(function_body(read('src/features/documents/Doc_Rules.bas'), 'DefaultTypeDefinitions'))

# --- eSync definition (Dom_ESync.ESyncDefinition), the generated loop included
es = read('src/domain/Dom_ESync.bas')
consts = dict(re.findall(r'Private Const (ESYNC_\w+) As String = "(.*?)"', es))
body = function_body(es, 'ESyncDefinition')
suffixes = re.search(r'suffixes = Array\((.*?)\)', body.replace(' _\n', ' '), re.S).group(1)
suffixes = [vba_value(s) for s in suffixes.split(',')]
esync = []
dvp_plan = None
lines = body.split('\n')
i = 0
while i < len(lines):
    line = lines[i]
    m = re.match(r'\s*AddESyncRow c, (.*)$', line)
    if m and 'code, 1' not in line:
        raw = [a.strip() for a in m.group(1).split(',')]
        code = consts.get(raw[0]) or vba_value(raw[0])
        lead = vba_value(raw[1])
        preds = raw[2]
        preds = dvp_plan if preds == 'dvpPlan' else vba_value(preds)
        subst = consts.get(raw[3]) if raw[3] in consts else vba_value(raw[3])
        esync.append([code, lead, preds, subst])
    elif 'dvpPlan = ESYNC_FAIR_VALIDATION' in line:
        dvp_plan = consts['ESYNC_FAIR_VALIDATION']
    elif re.match(r'\s*For i = LBound\(suffixes\)', line):
        for s in suffixes:
            code = 'SUBSTANTIATION_' + s
            esync.append([code, 1, 'DEV_DVP;DEV_HPOD', consts['ESYNC_CR']])
            dvp_plan += ';' + code
    i += 1

# --- former task lists (Dom_TaskLists.DeliveredTaskList)
tl = function_body(read('src/domain/Dom_TaskLists.bas'), 'DeliveredTaskList').replace(' & _\n', ' & ')
task_lists = []
for m in re.finditer(r'Case "(\w+)"\s*\n\s*titles = (.*)', tl):
    text = ''.join(re.findall(r'"((?:[^"]|"")*)"', m.group(2)))
    task_lists.append([m.group(1), text.split('|')])

# --- renames (Dom_ESyncList.TypeRenames)
renames = arrays(function_body(read('src/domain/Dom_ESyncList.bas'), 'TypeRenames'))

# --- oracle: the rules replayed in Python (Set_Rules.ChainedPredecessors, Dom_ESync)
order = sorted(range(len(types)), key=lambda k: (types[k][2], k))
chain = {}
prev = ''
for k in order:
    chain[types[k][0]] = prev
    prev = types[k][0]
lead_of = {t[0]: t[3] for t in types}
def with_default_preds(rows):
    out, last_by, last_common = [], {}, ''
    for code, lead, preds, subst in rows:
        key = subst.strip().upper()
        if not preds:
            preds = last_common if not key else last_by.get(key, last_common)
        if not key: last_common = code
        else: last_by[key] = code
        out.append([code, lead, preds, subst])
    return out
items = []
for code, lead, preds, subst in with_default_preds(esync):
    assert code in lead_of, code
    stored_lead = None if lead is None or lead == lead_of[code] else lead
    own = '' if preds.upper() == chain[code].upper() else preds
    items.append({'code': code, 'lead': stored_lead, 'preds': own.split(';') if own else [],
                  'subst': [s.strip() for s in subst.split(';') if s.strip()]})

tables = yaml.safe_load(read('schema/tables.yaml'))
settings = yaml.safe_load(read('schema/settings.yaml'))
contract = {
    'source': 'Generated by tools/tracker-extract.py from tracker-v2: schema/tables.yaml, schema/settings.yaml and the VBA modules. Do not edit.',
    'schemaVersion': tables['schema_version'],
    'tables': [{'name': t['name'], 'sheet': t.get('sheet'), 'key': t.get('key') or None,
                'keyPrefix': t.get('key_prefix') or None, 'idFormat': t.get('id_format'),
                'columns': [[c['name'], c['type']] for c in t['columns']]} for t in tables['tables']],
    'settings': [{'key': s['key'], 'type': s['type'], 'default': s.get('default')}
                 for sec in ('settings', 'v2_settings') for s in settings[sec]],
    'activityTypeCodesInOrder': [types[k][0] for k in order],
    'chainedPredecessors': chain,
    'esyncItems': items,
    'counts': {'activityTypes': len(types), 'roles': len(roles), 'referenceTypes': len(ref_types),
               'esyncRows': len(esync), 'formerTaskLists': len(task_lists), 'typeRenames': len(renames)},
}
def compact(obj):
    one = lambda v: json.dumps(v, ensure_ascii=False)
    lines = ['{']
    keys = list(obj)
    for k in keys:
        v = obj[k]
        end = '' if k == keys[-1] else ','
        if isinstance(v, list):
            lines.append(f' {one(k)}: [')
            lines += [f'  {one(x)}' + (',' if i < len(v) - 1 else '') for i, x in enumerate(v)]
            lines.append(' ]' + end)
        else:
            lines.append(f' {one(k)}: {one(v)}{end}')
    lines.append('}')
    return '\n'.join(lines) + '\n'
open(f'{OUT}/tests/packs/tracker-contract.json', 'w').write(compact(contract))

def ts(v):
    return 'null' if v is None else json.dumps(v, ensure_ascii=False).replace('"', "'") if isinstance(v, str) and "'" not in v else json.dumps(v, ensure_ascii=False)
def ts_rows(rows):
    return '\n'.join('  [' + ', '.join(ts(v) for v in r) + '],' for r in rows)
HEAD = '// GENERATED by tools/tracker-extract.py from the Tracker v2 sources: do not edit by hand.\n'
open(f'{OUT}/src/packs/tracker/seeds/catalogue.data.ts', 'w').write(HEAD + f'''// Source: src/features/setup/Set_Catalog.bas (TypeDefinitions, RoleDefinitions).

/** code, name, sort order, default lead time (days), level, reference type code, is active, stage id. */
export type ActivityTypeTuple = readonly [string, string, number, number, string, string, boolean, string];

/** The {len(types)} delivered Activity Types, in the order of the source (C-CFG-11). */
export const ACTIVITY_TYPE_TUPLES: readonly ActivityTypeTuple[] = [
{ts_rows(types)}
];

/** code, name, scope (PROJECT / BOTH), sort order. */
export type RoleTuple = readonly [string, string, string, number];

/** The {len(roles)} delivered Roles (v1 modRoleSeed). */
export const ROLE_TUPLES: readonly RoleTuple[] = [
{ts_rows(roles)}
];
''')
open(f'{OUT}/src/packs/tracker/seeds/documents.data.ts', 'w').write(HEAD + f'''// Source: src/features/documents/Doc_Rules.bas (DefaultTypeDefinitions).

/** code, name, form number, scope, phase, sort order. */
export type ReferenceTypeTuple = readonly [string, string, string, string, string, number];

/** The {len(ref_types)} delivered Reference (document) Types. */
export const REFERENCE_TYPE_TUPLES: readonly ReferenceTypeTuple[] = [
{ts_rows(ref_types)}
];
''')
open(f'{OUT}/src/packs/tracker/seeds/esync.data.ts', 'w').write(HEAD + f'''// Source: src/domain/Dom_ESync.bas (ESyncDefinition), src/domain/Dom_ESyncList.bas (TypeRenames),
// src/domain/Dom_TaskLists.bas (DeliveredTaskList).

/** code, lead time in days (null: the type's), predecessors joined by ";" ("": the default one), Substantiation Types joined by ";" ("": all). */
export type ESyncTuple = readonly [string, number | null, string, string];

/** The {len(esync)} rows of the delivered eSync table: 11 common project steps, then the CR, CRAM / MD-CRAM and QS variants. */
export const ESYNC_TUPLES: readonly ESyncTuple[] = [
{ts_rows(esync)}
];

/** code, name delivered before the revised eSync list, name of the list. */
export const TYPE_RENAME_TUPLES: readonly (readonly [string, string, string])[] = [
{ts_rows(renames)}
];

/** The checklists delivered until the Tracker stopped delivering any (data update 10): type code, titles. */
export const FORMER_TASK_LISTS: readonly (readonly [string, readonly string[]])[] = [
{ts_rows(task_lists)}
];
''')
print(contract['counts'], 'tables', len(contract['tables']), 'columns', sum(len(t['columns']) for t in contract['tables']),
      'settings', len(contract['settings']), 'eSync items', len(items))
