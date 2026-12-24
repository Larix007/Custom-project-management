// Use case: the data of the workspace for a reporting tool (F-DAT-24): one
// file with every business table of the external reading contract, in loading
// order, without the deleted rows (R-DAT-87..93). It replaces the reading of
// the closed Excel workbook by a pipeline.
import { contractExtract, type ContractExtract } from '../../domain/data/contract';
import { META } from '../../domain/model/kernel';
import type { Environment } from '../ports/environment';
import type { KernelServices } from '../ports/services';
import { fileNameOf } from './export';

type ContractServices = Pick<KernelServices, 'store' | 'config' | 'settings' | 'lists' | 'clock'>;

/** The extract of the workspace as it is now. */
export function dataExtract(services: ContractServices, source: string): ContractExtract {
  const stored = services.store.getMeta<number>(META.schemaVersion);
  return contractExtract(services.store, services.settings, services.config.pack().entities, services.lists, {
    source, extractedOn: services.clock(), schemaVersion: typeof stored === 'number' ? stored : 1,
  });
}

/** Saves the extract as "<name> data.json"; returns the name of the file and what a loader would log. */
export function exportData(env: Pick<Environment, 'files'>, services: ContractServices, name: string): { fileName: string; tables: number; rows: number; checks: string[] } {
  const extract = dataExtract(services, name);
  const fileName = fileNameOf(`${name} data`, 'json');
  env.files.saveText(fileName, JSON.stringify(extract), 'application/json');
  return { fileName, tables: extract.tables.length, rows: extract.tables.reduce((sum, table) => sum + table.rows.length, 0), checks: extract.checks };
}
