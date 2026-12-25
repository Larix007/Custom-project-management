// A structured import as a pack describes it: the layout of the sheet, the
// attribute titles, the sentences, and where what it reads goes in the model
// of the workspace (the entities and fields of the projects, of the levels a
// part is worked under, of the types, of the items that receive an estimate,
// of the rows kept, of the mapping rules remembered). Plain data: the engine
// knows no entity by name (F-IMP-04, C-IMP-14..28).
import type { EstimateLayout } from './estimate';
import type { AttributeSetup, TypeSeedSetup } from './estimate-seed';

export interface EstimateModel {
  project: { entity: string; number: string; name?: string; comments?: string; currency?: string };
  /** The record a part is worked under in a project (its part is a reference to a record that carries the number). */
  level: { entity: string; project: string; part: string; partEntity: string; partNumber: string; status: string };
  /** The catalogue of the types a column maps to. */
  type: { entity: string; name: string; active?: string; level: string; projectLevel: string; partLevel?: string; category?: string; stage?: string; stageEntity?: string; stageName?: string };
  /** The records that receive the estimate: one per type and level (or project). */
  item: { entity: string; type: string; project: string; level: string; estimate: string; cost: string; costSource: string; sourceType?: string; sourceReference?: string; currency?: string };
  /** One row kept per part (or project), column and work. */
  entry: {
    entity: string; project: string; part: string; category: string; type: string; activity: string; workCategory: string; workType: string; hours: string; rate: string;
    value: string; sourceFile: string; importedOn: string; item: string; folder: string; scope: string; cost: string;
  };
  /** R-IMP-51: the rule remembered per column: its category and type, the type it went to. */
  memory?: { entity: string; category: string; type: string; target: string };
  /** R-IMP-50: the folder registered as a document of the project. */
  reference?: { entity: string; kind: string; kindValue: string; number: string; status: string; statusValue: string; source?: string; project: string; document?: string };
}

export interface EstimateImportSpec {
  id: string;
  label: string;
  description?: string;
  layout: EstimateLayout;
  attributes: AttributeSetup;
  seed?: TypeSeedSetup;
  /** The prefix of the name given to a column without one ("Empty activity ["). */
  generatedPrefix: string;
  /** The value that marks what the import wrote (the source of an estimate, of an item, of a reference). */
  source: string;
  /** C-IMP-26: the scope a new folder carries. */
  defaultScope: string;
  /** C-IMP-20: a total of the file that adds up several cost categories. */
  totals?: Record<string, string[]>;
  /** The cost categories the totals of the file leave out. */
  outsideTotals?: string[];
  /** C-IMP-28: the longest text a field holds, and what marks a cut. */
  maxText?: number;
  cutMark?: string;
  /** Sentences of the engine said in the words of the pack, by code. */
  messages?: Record<string, string>;
  /** The title of the gesture in the history. */
  gesture?: string;
  model: EstimateModel;
}
