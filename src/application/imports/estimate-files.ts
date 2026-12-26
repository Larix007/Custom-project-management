// R-CFG-45: the files of an estimate, project by project, as a list another screen shows (a step of the setup
// guide): read from the rows of the estimate themselves - nothing is kept beside them, so the list always says
// what the workspace holds (a file whose rows were deleted since leaves the list, as in Set_GuideEce.EceRows).
import type { EstimateImportSpec } from '../../domain/imports/estimate-spec';
import { folderKey } from '../../domain/imports/estimate-entries';
import { fileCells, fileRows, type FileRow } from '../../domain/imports/estimate-files';
import type { DerivedList } from '../plugins/plugins';
import { EstimateWorld, type EstimateServices } from './estimate-world';

/** One row per file of each living project, "none" for a project without file; the projects in table order. */
export function estimateFiles(services: EstimateServices, spec: EstimateImportSpec): FileRow[] {
  const world = new EstimateWorld(services, spec);
  const projects = world.projects().map((project) => ({ id: world.projectRecord(project.number)?.id ?? project.number, number: project.number }));
  return fileRows(projects, (number) => world.folders(number), folderKey);
}

/** The list as a screen shows it: the captions of the pack, the cost as a whole number, the day of the last import. */
export function estimateFileList(services: EstimateServices, spec: EstimateImportSpec, format: { group: string; date(iso: string): string }): DerivedList {
  const say = new EstimateWorld(services, spec).say;
  const words = { none: say('EST_FILES_NONE'), noFileName: say('EST_FILES_NO_NAME') };
  return {
    columns: [
      { id: 'project', title: say('EST_FILES_PROJECT'), width: 110 }, { id: 'file', title: say('EST_FILES_FILE'), width: 260 },
      { id: 'rows', title: say('EST_FILES_ROWS'), kind: 'integer', width: 70 }, { id: 'cost', title: say('EST_FILES_COST'), kind: 'number', width: 120 },
      { id: 'imported', title: say('EST_FILES_IMPORTED'), kind: 'date', width: 120 },
    ],
    rows: estimateFiles(services, spec).map((row) => ({
      id: row.key, record: { entity: spec.model.project.entity, id: row.projectId }, part: row.hasFile ? row.folder : '', cells: fileCells(row, words, format),
    })),
  };
}
