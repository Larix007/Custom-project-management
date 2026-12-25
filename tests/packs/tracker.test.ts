// The Tracker v2 pack against its sources. `tracker-contract.json` is generated
// from the original (schema/tables.yaml, schema/settings.yaml and the VBA rules
// replayed independently): the pack must say exactly the same.
import { describe, expect, it } from 'vitest';
import { TRACKER_SCHEMA_VERSION } from '../../src/packs/tracker';
import contract from './tracker-contract.json';
import { byHeader, byTable, entity, field, list, pack, values, withRole } from './tracker-helpers';

describe('Tracker pack: tables and columns of schema/tables.yaml', () => {
  it('describes schema 23 with its 37 tables, in their order', () => {
    expect(TRACKER_SCHEMA_VERSION).toBe(contract.schemaVersion);
    expect(contract.tables).toHaveLength(37);
    expect(pack.entities.map((e) => e.exportTable)).toEqual(contract.tables.map((t) => t.name));
    expect(new Set(pack.entities.map((e) => e.key)).size).toBe(37);
  });

  it('holds one field per column: 432, same headers, same order, same types', () => {
    let total = 0;
    for (const table of contract.tables) {
      const def = byTable(table.name);
      expect(def.fields.map((f) => [f.export?.column, f.export?.type]), table.name).toEqual(table.columns);
      expect(def.fields.map((f) => f.label), table.name).toEqual(table.columns.map(([name]) => name));
      expect(new Set(def.fields.map((f) => f.key)).size, `${table.name}: field keys`).toBe(def.fields.length);
      total += def.fields.length;
    }
    expect(total).toBe(432);
  });

  it('keeps the sheet, the key column and the id format of each table', () => {
    for (const table of contract.tables) {
      const def = byTable(table.name);
      expect(def.options?.['sheet'], table.name).toBe(table.sheet);
      expect(def.options?.['idFormat'], table.name).toBe(table.idFormat);
      expect(def.options?.['keyColumn'] ?? null, table.name).toBe(table.key);
      // R-DAT-03: the key column of the Tracker is the id of the record.
      if (table.key) expect(def.fields.find((f) => f.label === table.key)?.key, table.name).toBe('id');
      else expect(def.fields.some((f) => f.key === 'id'), table.name).toBe(false);
      const kind = def.idSpec?.kind ?? 'uuid';
      expect(kind, table.name).toBe(table.idFormat === 'none' ? 'uuid' : table.idFormat);
      if (def.idSpec?.kind === 'sequence') expect(def.idSpec.prefix, table.name).toBe(table.keyPrefix);
    }
    expect(entity('stage').idSpec).toEqual({ kind: 'sequence', prefix: 'S', pad: 2, floor: 7 });
    expect(entity('scheduleBaselineLine').idSpec).toEqual({ kind: 'derived', parentField: 'baseline', pad: 4 });
  });

  it('marks soft deletion, undo, archive perimeter and cascade as the Tracker does', () => {
    // R-DAT-35: the tables that carry Deleted On / Deleted By.
    const marked = contract.tables.filter((t) => t.columns.some(([name]) => name === 'Deleted On')).map((t) => t.name);
    expect(pack.entities.filter((e) => e.removal === 'soft').map((e) => e.exportTable).sort()).toEqual([...marked].sort());
    for (const table of marked) {
      expect(byHeader(table, 'Deleted On').key).toBe('_deletedOn');
      expect(byHeader(table, 'Deleted By').key).toBe('_deletedBy');
    }
    // Adapted: R-DAT-31 (six tables out of the undo journal) is replaced - every gesture is journaled
    // (architecture § 8 bis A, docs/parite/remplacements.md). Only the log and the technical metadata,
    // which no gesture of the user writes, stay out.
    expect(pack.entities.filter((e) => !e.undo).map((e) => e.exportTable).sort()).toEqual(['tb_log', 'tb_meta']);
    // R-DAT-45: the 18 tables of an archive.
    expect(pack.entities.filter((e) => e.archiveScope === 'project').map((e) => e.exportTable).sort()).toEqual([
      'tb_activities', 'tb_activity_spread', 'tb_actual_corrections', 'tb_assignments', 'tb_baseline_versions',
      'tb_budget_entries', 'tb_ece', 'tb_external_refs', 'tb_po_lines', 'tb_project_events', 'tb_projects',
      'tb_purchase_orders', 'tb_quotes', 'tb_schedule_baseline_dates', 'tb_schedule_baselines', 'tb_sourcing',
      'tb_tasks', 'tb_transition',
    ]);
    // R-DAT-36: Project -> PN Level -> Activity -> Task.
    expect(entity('transition').parent).toEqual({ entity: 'project', field: 'project' });
    expect(entity('activity').parent).toEqual([
      { entity: 'project', field: 'project' }, { entity: 'transition', field: 'transition' },
    ]);
    expect(entity('task').parent).toEqual({ entity: 'activity', field: 'activity' });
    // R-DAT-37: a Schedule baseline is never hidden by a deletion.
    expect(entity('scheduleBaseline').parent).toEqual({ entity: 'project', field: 'project', cascade: false });
    expect(entity('employee').removal).toBe('deactivate');
  });

  it('declares the uniqueness rules of R-DAT-94', () => {
    expect(entity('project').businessKey).toEqual(['number']);
    expect(entity('part').businessKey).toEqual(['number']);
    expect(entity('supplier').businessKey).toEqual(['number']);
    const unique = (key: string): string[][] => (entity(key).uniques ?? []).map((u) => u.fields);
    expect(unique('transition')).toEqual([['project', 'part']]);
    expect(unique('activity')).toEqual([['transition', 'type'], ['project', 'type']]);
    expect(entity('activity').uniques?.[1]?.where).toEqual([{ field: 'transition', op: 'empty' }]);
    expect(unique('task')).toEqual([['activity', 'title']]);
    expect(unique('partDemand')).toEqual([['part', 'year']]);
    expect(unique('baselineVersion')).toEqual([['project', 'version']]);
    expect(unique('scheduleBaseline')).toEqual([['projectNumber', 'version']]);
    expect(unique('assignment')).toEqual([['project', 'transition', 'role', 'employee']]);
    expect(unique('employee')).toEqual([['number']]);
    expect(unique('activityType')).toEqual([['name']]);
    expect(unique('phaseTemplate')).toEqual([['name']]);
    expect(field('phaseTemplate', 'name').normalize).toBe('none');
    expect(unique('scheduleView')).toEqual([['sheet', 'name']]);
    expect(unique('valueList')).toEqual([['list', 'value']]);
    expect(unique('eceActivityMap')).toEqual([['eceCategory', 'eceType']]);
    expect(unique('poLine')).toEqual([['purchaseOrder', 'transition']]);
    expect(unique('sourcing')).toEqual([['transition', 'role', 'supplier']]);
    expect(unique('eceEntry')[0]).toHaveLength(7);
    expect(unique('budgetEntry')[0]).toContain('periodMonth');
  });

  it('replaces the links by name, number or natural key with references by id, and keeps the recipe', () => {
    const link = (entityKey: string, key: string): unknown => field(entityKey, key).options?.['link'];
    expect(field('activity', 'type')).toMatchObject({ kind: 'ref', ref: 'activityType', label: 'Activity Type' });
    expect(link('activity', 'type')).toEqual({ by: 'field', field: 'name' });
    expect(field('activity', 'transition')).toMatchObject({ kind: 'ref', ref: 'transition', label: 'Part ID' });
    expect(link('activity', 'transition')).toEqual({ by: 'path', path: 'part' });
    expect(link('budgetEntry', 'transition')).toEqual({ by: 'key', recipe: 'PROJECT|PART' });
    expect(link('assignment', 'transition')).toEqual({ by: 'key', recipe: 'PROJECT|PART' });
    expect(link('assignment', 'project')).toEqual({ by: 'field', field: 'number' });
    expect(link('assignment', 'role')).toEqual({ by: 'field', field: 'code' });
    expect(link('budgetEntry', 'baselineVersion')).toEqual({ by: 'field', field: 'version' });
    expect(entity('activity').options?.['naturalKey']).toBe('PROJECT|PART||TYPE');
    expect(entity('transition').options?.['naturalKey']).toBe('PROJECT|PART');
    expect(field('activityType', 'predecessors')).toMatchObject({ kind: 'multiref', ref: 'activityType' });
    expect(field('activityType', 'predecessors').options?.['separator']).toBe(';');
    expect(field('milestone', 'requiredTypes')).toMatchObject({ kind: 'multiref', ref: 'activityType' });
    expect(field('phaseTemplateItem', 'substantiationTypes')).toMatchObject({ kind: 'multilist', list: 'SUBSTANTIATION_TYPE' });
  });

  it('points every reference, list, inheritance step and default at something that exists', () => {
    const entityKeys = new Set(pack.entities.map((e) => e.key));
    const settingKeys = new Set(pack.settings.map((s) => s.key));
    for (const def of pack.entities) {
      for (const f of def.fields) {
        const where = `${def.key}.${f.key}`;
        if (f.kind === 'ref' || f.kind === 'multiref') expect(entityKeys.has(f.ref ?? ''), where).toBe(true);
        if (f.kind === 'list' || f.kind === 'multilist') {
          const known = values(f.list ?? '');
          for (const candidate of [f.default, f.emptyMeans]) {
            if (typeof candidate === 'string') expect(known, where).toContain(candidate);
          }
        }
        for (const step of f.inherit ?? []) {
          if ('via' in step) {
            const via = def.fields.find((x) => x.key === step.via);
            expect(via?.kind, `${where} via ${step.via}`).toBe('ref');
            expect(entity(via?.ref ?? '').fields.some((x) => x.key === step.field), `${where} -> ${step.field}`).toBe(true);
          } else if ('setting' in step) {
            expect(settingKeys.has(step.setting), where).toBe(true);
          }
        }
      }
    }
  });

  it('flags the copies, the supplier facade, the legacy columns and the derived values', () => {
    // R-DAT-85: copies of the project and of the part follow their link.
    expect(field('transition', 'projectNumber')).toMatchObject({ readOnly: true, inherit: [{ via: 'project', field: 'number' }] });
    expect(field('activity', 'partNumber')).toMatchObject({ readOnly: true, inherit: [{ via: 'transition', field: 'partNumber' }] });
    // R-DAT-97: 14 facade columns.
    const facade = entity('transition').fields.filter((f) => f.options?.['facade']);
    expect(facade).toHaveLength(14);
    expect(facade.every((f) => f.readOnly && f.derived === 'tracker.supplierFacade')).toBe(true);
    expect(facade.filter((f) => f.kind === 'money').map((f) => f.label)).toEqual([
      'Actual Cost (USD)', 'Actual NRE (USD)', 'Future Cost (USD)', 'Future NRE (USD)',
    ]);
    // C-DAT-112: 8 columns inherited from v1, empty and ignored.
    expect(entity('transition').fields.filter((f) => f.options?.['legacy']).map((f) => f.label)).toEqual([
      'Planning Parameters', 'Transition Decision', 'Contingency Cost', 'Contingency Hardware Required',
      'Tooling Required', 'Substantiation Requirements', 'Engineering Requirement', 'Risk Release Status',
    ]);
    expect(field('activity', 'startDate').derived).toBe('tracker.activityStartDate');
    expect(entity('budgetEntry').derivedRows).toEqual([{ field: 'sourceType', op: 'eq', value: 'DERIVED' }]);
  });

  it('keeps amounts in cents, quantities as integers and "empty follows the default"', () => {
    for (const [e, k] of [['activity', 'forecastedTotalCost'], ['budgetEntry', 'amount'], ['purchaseOrder', 'amount'],
      ['sourcing', 'unitCost'], ['quote', 'unitPrice'], ['actualCorrection', 'newAmount']] as const) {
      expect(field(e, k).kind, `${e}.${k}`).toBe('money');
    }
    expect(field('activity', 'leadTime')).toMatchObject({ kind: 'integer', inherit: [{ via: 'type', field: 'defaultLeadTime' }] });
    expect(field('activity', 'predecessors').inherit).toEqual([{ via: 'type', field: 'predecessors' }]);
    expect(field('activity', 'currency').inherit).toEqual([{ via: 'project', field: 'budgetCurrency' }]);
    expect(field('activity', 'expenseCategory')).toMatchObject({
      inherit: [{ via: 'type', field: 'defaultExpenseCategory' }], emptyMeans: 'OTHER',
    });
    expect(field('activity', 'budgetType').emptyMeans).toBe('MANAGED');
    expect(field('activity', 'spreadMode').emptyMeans).toBe('EQUAL');
    // R-DAT-56 (Dom_Rules.StoredCurrency): stored at the creation of the project; blank, it reads USD and follows no default.
    expect(field('project', 'budgetCurrency').emptyMeans).toBe('USD');
    expect(field('project', 'budgetCurrency').inherit).toBeUndefined();
    expect(field('activityType', 'level').emptyMeans).toBe('TRANSITION');
    expect(field('role', 'scope').emptyMeans).toBe('BOTH');
    // The delivered catalogue holds half steps: the Sort Order of a type is not an integer.
    expect(field('activityType', 'sortOrder').kind).toBe('number');
    expect(field('currency', 'rate').kind).toBe('text');
  });

  it('marks the customer-specific columns of projects and PN Levels as custom', () => {
    const custom = (table: string): string[] => byTable(table).fields.filter((f) => f.custom).map((f) => f.label);
    for (const header of ['MAM #', 'Business Case #', 'eCAR #', 'Project IO # (Budget and Capital)', 'Project Scope',
      'Project Leader name', 'WBS Number', 'SAP 200 000000', 'GWT Gate Status']) {
      expect(custom('tb_projects'), header).toContain(header);
    }
    for (const header of ['Project Number', 'Project Name', 'Project Status', 'Budget Currency', 'Milestone Template']) {
      expect(custom('tb_projects'), header).not.toContain(header);
    }
    for (const header of ['NNPO #', 'DVPM / CRAM / CR #', 'Project Space', 'PN Engine Model', 'PPAP PN Flag',
      'Development part QTY', 'PN NHA', 'PN RFA #', 'PN QN # Status', 'MA name', 'ECE QTY New HW']) {
      expect(custom('tb_transition'), header).toContain(header);
    }
    for (const header of ['Part Number', 'Status', 'Substantiation Type', 'Project ID', 'Part ID']) {
      expect(custom('tb_transition'), header).not.toContain(header);
    }
    const others = pack.entities.filter((e) => e.key !== 'project' && e.key !== 'transition');
    expect(others.flatMap((e) => e.fields).some((f) => f.custom)).toBe(false);
  });

  it('declares the two levels of the Tracker', () => {
    expect(pack.levels).toEqual([
      { key: 'PROJECT', label: 'Project', labelPlural: 'Projects', entity: 'project', workItemField: 'project' },
      {
        key: 'TRANSITION', label: 'PN Level', labelPlural: 'PN Levels', entity: 'transition',
        parent: 'PROJECT', parentField: 'project', workItemField: 'transition',
      },
    ]);
  });
});

describe('Tracker pack: settings of schema/settings.yaml', () => {
  it('declares the 50 keys with their original type and default', () => {
    expect(pack.settings).toHaveLength(50);
    expect(pack.settings.map((s) => s.key)).toEqual(contract.settings.map((s) => s.key));
    for (const [index, original] of contract.settings.entries()) {
      const def = pack.settings[index]!;
      expect(def.options?.['tracker'], def.key).toEqual({ type: original.type, default: original.default });
      expect(def.help?.length ?? 0, def.key).toBeGreaterThan(10);
    }
  });

  it('keeps the same default, converted where the unit changes', () => {
    for (const def of pack.settings) {
      const tracker = def.options?.['tracker'] as { type: string; default: unknown };
      if (def.kind === 'color') {
        // The Tracker stores the BGR number of the colour.
        const n = tracker.default as number;
        const hex = [n & 255, (n >> 8) & 255, (n >> 16) & 255].map((c) => c.toString(16).padStart(2, '0')).join('');
        expect(def.default, def.key).toBe(`#${hex}`);
      } else if (def.kind === 'money') {
        expect(def.default, def.key).toBe((tracker.default as number) * 100);
      } else if (def.kind === 'multilist') {
        expect(def.default, def.key).toEqual(String(tracker.default).split('|'));
      } else if (tracker.default === null) {
        expect('default' in def, def.key).toBe(false);
      } else {
        expect(def.default, def.key).toBe(tracker.default);
      }
      if (def.list) {
        const known = values(def.list);
        for (const value of Array.isArray(def.default) ? def.default : [def.default]) expect(known, def.key).toContain(value);
      }
    }
  });

  it('gives every setting a scope: shared results in the workspace, display preferences per user', () => {
    expect(pack.settings.filter((s) => s.scope === 'workspace').map((s) => s.key)).toEqual([
      'Tracker_PredecessorsSeeded', 'Tracker_ScheduleToday', 'Tracker_DefaultCurrency', 'Tracker_ActualsClosedThrough',
      'Tracker_VarianceAlertAmount', 'Tracker_VarianceAlertPercent',
    ]);
    expect(pack.settings.every((s) => s.scope === 'workspace' || s.scope === 'user')).toBe(true);
    // C-DAT-52: forgotten when the workspace is emptied.
    const forgotten = pack.settings.filter((s) => s.forgetOnReset).map((s) => s.key);
    expect(forgotten).toEqual(
      pack.settings.map((s) => s.key).filter((k) => k.startsWith('Tracker_Budget') || k === 'Tracker_VarianceStatusMonth'),
    );
    expect(forgotten).toHaveLength(15);
  });
});

describe('Tracker pack: value lists and semantic roles', () => {
  it('has unique list ids and unique values in each list', () => {
    expect(new Set(pack.lists.map((l) => l.id)).size).toBe(pack.lists.length);
    for (const l of pack.lists) {
      const spellings = l.values.flatMap((v) => [v.value, ...(v.aliases ?? [])]).map((s) => s.toUpperCase());
      expect(new Set(spellings).size, l.id).toBe(spellings.length);
    }
  });

  it('delivers the two editable lists exactly (Dom_Rules.DefaultValues)', () => {
    expect(values('PROJECT_TYPE')).toEqual([
      'TRANSFER', 'RESOURCING', 'INSOURCING', 'NEW_SOURCE', 'OTHER', 'P&WC Strategic Transition',
      'Supplier Initiated - T1 Subtier Resourcing', 'Low Level Spares Transition', 'Supplier Initiated - T1 Relocation',
      'Supplier Initiated - T1 Subtier Relocation', 'Non-WT/ Distributor VC Change (Add, Remove, Change)', 'Unknown',
    ]);
    expect(values('SUBSTANTIATION_TYPE')).toEqual(['CR', 'CRAM', 'MD-CRAM', 'QS', 'MID-TRACK', 'REMOVED', 'REJECT', 'LLS-NPI-MRP']);
    expect(list('PROJECT_TYPE').locked ?? false).toBe(false);
    expect(list('SUBSTANTIATION_TYPE').locked ?? false).toBe(false);
  });

  it('delivers the closed vocabularies in the order of the source', () => {
    expect(values('PROJECT_STATUS')).toEqual(['ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED']);
    expect(values('PROJECT_PHASE')).toEqual(['INITIATING', 'DEFINING', 'PLANNING', 'LAUNCHING', 'EXECUTING', 'CLOSING']);
    expect(values('GWT_GATE_STATUS')).toEqual(['NOT_STARTED', 'IN_PROGRESS', 'PASSED', 'ON_HOLD']);
    expect(values('RECORD_STATUS')).toEqual(['Active', 'Inactive']);
    expect(values('WORK_STATUS')).toEqual(['OPEN', 'IN PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED']);
    expect(values('PO_STATUS')).toEqual(['OPEN', 'ISSUED', 'RECEIVED', 'CLOSED', 'CANCELLED']);
    expect(values('BASELINE_STATUS')).toEqual(['DRAFT', 'CURRENT', 'SUPERSEDED']);
    expect(values('REFERENCE_STATUS')).toEqual(['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED']);
    expect(values('QUOTE_STATE')).toEqual(['Valid', 'Expired', 'No expiry']);
    expect(values('ENTRY_TYPE')).toEqual(['BASELINE', 'FORECAST', 'ACTUAL']);
    expect(values('BUDGET_TYPE')).toEqual(['MANAGED', 'CAPITAL', 'UNKNOWN']);
    expect(values('EXPENSE_CATEGORY')).toEqual([
      'SUBSTANTIATION', 'QUALITY', 'TRAVEL_EXPENSES', 'TOOLING', 'RAW_MATERIALS', 'ENGINEERING', 'OTHER', 'ADJUSTMENT',
    ]);
    expect(values('SPREAD_MODE')).toEqual(['START', 'END', 'EQUAL', 'MANUAL']);
    expect(list('SPREAD_MODE').values.map((v) => v.label)).toEqual(['Start', 'End', 'Even', 'Manual']);
    expect(values('SOURCING_ROLE')).toEqual(['CURRENT', 'FUTURE']);
    expect(values('LEVEL')).toEqual(['PROJECT', 'TRANSITION']);
    expect(list('LEVEL').values[1]?.label).toBe('PN Level');
    expect(values('ROLE_SCOPE')).toEqual(['PROJECT', 'TRANSITION', 'BOTH']);
    expect(values('REFERENCE_SCOPE')).toEqual(['PROJECT', 'TRANSITION']);
    expect(values('ECE_SCOPE')).toEqual(['LEGACY', 'APU', 'OTHER']);
    expect(values('COST_CATEGORY')).toEqual(['Labour', 'Direct services', 'Material', 'Tooling', 'Information']);
    expect(values('SCHEDULE_MODE')).toEqual(['Dates', 'Next Deadline', 'Comments', 'Dates + Tasks', 'Comments + Tasks']);
    expect(values('SOURCE_TYPE').slice(0, 5)).toEqual(['MANUAL', 'ECE', 'WATS', 'DERIVED', 'ADJUSTMENT']);
    expect(values('SOURCE_TYPE')).toHaveLength(18);
    // A provenance is never refused.
    expect(list('SOURCE_TYPE').strict).toBe(false);
  });

  it('gives the statuses their semantic roles and reads the legacy spellings', () => {
    expect(withRole('WORK_STATUS', 'open')).toEqual(['OPEN', 'IN PROGRESS', 'BLOCKED']);
    expect(withRole('WORK_STATUS', 'closed')).toEqual(['COMPLETED', 'CANCELLED']);
    expect(withRole('WORK_STATUS', 'done')).toEqual(['COMPLETED']);
    expect(withRole('WORK_STATUS', 'cancelled')).toEqual(['CANCELLED']);
    expect(withRole('WORK_STATUS', 'blocked')).toEqual(['BLOCKED']);
    expect(withRole('WORK_STATUS', 'default')).toEqual(['OPEN']);
    expect(withRole('WORK_STATUS', 'archivable')).toEqual(['COMPLETED', 'CANCELLED']);
    expect(list('WORK_STATUS').values.map((v) => v.aliases ?? [])).toEqual([[], [], [], ['COMPLETE'], ['CANCELED']]);
    expect(withRole('PROJECT_STATUS', 'archivable')).toEqual(['COMPLETED', 'CANCELLED']);
    expect(withRole('PROJECT_STATUS', 'default')).toEqual(['ACTIVE']);
    expect(withRole('PO_STATUS', 'closed')).toEqual(['CLOSED', 'CANCELLED']);
    expect(withRole('BUDGET_TYPE', 'reserved')).toEqual(['UNKNOWN']);
    expect(withRole('EXPENSE_CATEGORY', 'reserved')).toEqual(['ADJUSTMENT']);
    expect(withRole('SPREAD_MODE', 'default')).toEqual(['EQUAL']);
    expect(withRole('LEVEL', 'default')).toEqual(['TRANSITION']);
    expect(withRole('ROLE_SCOPE', 'default')).toEqual(['BOTH']);
    expect(list('BUDGET_LEVEL').values.find((v) => v.value === 'CATEGORY')?.aliases).toEqual(['TRANSITION']);
    // Every status list names exactly one default.
    for (const id of ['PROJECT_STATUS', 'WORK_STATUS', 'PO_STATUS', 'REFERENCE_STATUS']) {
      expect(withRole(id, 'default'), id).toHaveLength(1);
      expect(list(id).emptyIsFirst && withRole(id, 'default')[0] === values(id)[0], id).toBe(true);
    }
  });
});
