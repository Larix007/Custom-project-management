// What the Tracker says of its documents (`features.documents`): the
// documents (tb_external_refs) of a project or of a PN Level, filed under
// `<project number>\<type code>`, and the quotes of a PN Level, filed under
// `<project number>\QUOTE` (R-IMP-55, R-IMP-61); the catalogue of the 28
// delivered types (R-IMP-58, R-IMP-59); the sourcing lines that designate a
// quote (R-IMP-67, R-IMP-68). Data only: every value may be changed in the application.
import type { DocumentFeature } from '../../../domain/documents/options';
import type { ViewDef } from '../../../domain/model/schema';
import { REFERENCE_TYPE_TUPLES } from '../seeds/documents.data';

export const documentsFeature: DocumentFeature = {
  // C-IMP-36: the two limits of the library, options of the feature the workspace can change (Document Library…).
  // R-IMP-61: the 33 extensions of Doc_Files.BLOCKED_EXTENSIONS.
  maxFileMb: 25,
  blockedExtensions: 'exe, bat, cmd, com, scr, pif, msi, msp, ps1, psm1, vbs, vbe, js, jse, wsf, wsh, wsc, sct, hta, lnk, url, scf, reg, cpl, msc, inf, chm, xll, jar, gadget, application, appref-ms, settingcontent-ms',
  holders: [
    {
      entity: 'externalRef', noun: 'document', pathField: 'documentPath', exactlyOneParent: true,
      parents: [
        { field: 'project', entity: 'project', scope: 'PROJECT', container: ['number'] },
        { field: 'transition', entity: 'transition', scope: 'TRANSITION', container: ['project', 'number'] },
      ],
      folder: { field: 'type' },
      // Doc_References: editing a document freezes its type, its parent and its source.
      reference: {
        typeField: 'type', numberField: 'number', statusField: 'status', approvedOnField: 'approvedOn', approvedStatus: 'APPROVED',
        frozen: ['type', 'project', 'transition', 'sourceType'],
      },
    },
    {
      entity: 'quote', noun: 'quote', pathField: 'documentPath',
      parents: [{ field: 'transition', entity: 'transition', container: ['project', 'number'] }],
      folder: { code: 'QUOTE' },
      quote: {
        anyOf: ['supplier', 'number', 'receivedOn', 'expiresOn', 'unitPrice', 'nre', 'comments'],
        numberField: 'number', supplierField: 'supplier', supplierNumberField: 'supplierNumber', receivedOnField: 'receivedOn',
        expiresOnField: 'expiresOn', unitField: 'unitPrice', nreField: 'nre', currencyField: 'currency', defaultCurrency: 'USD',
        suppliers: { entity: 'supplier', numberField: 'number', nameField: 'name', statusField: 'status', activeStatus: 'Active' },
        // Doc_Rules.AMOUNT_TOLERANCE: two amounts closer than half a cent are the same.
        designation: {
          entity: 'sourcing', quoteField: 'quote', parentField: 'transition', roleField: 'role', supplierField: 'supplier',
          unitField: 'unitCost', nreField: 'nre', currencyField: 'currency', tolerance: 0.005,
        },
      },
    },
  ],
  types: {
    entity: 'referenceType', nameField: 'name', formField: 'formNumber', scopeField: 'scope', phaseField: 'phase', sortField: 'sortOrder',
    activeField: 'isActive', permanent: true,
    // V-113: TRANSITION is shown "PN Level" and the word reads back.
    scopes: [{ code: 'PROJECT' }, { code: 'TRANSITION', label: 'PN Level' }],
    defaults: REFERENCE_TYPE_TUPLES.map(([code, name, form, scope, phase, sort]) => ({ code, name, form, scope, phase, sort })),
  },
};

/**
 * The documents and the quotes of a project, on the shared grid, with the state of their file.
 * Doc_References.ReferenceHeaders: Type, Number, Status, Approved On, Doc; Doc_Quotes.QuoteHeaders:
 * Supplier, Quote #, Expires, Unit Price, State, Doc — the Doc and State columns are added by the view.
 */
export const documentViews: ViewDef[] = [
  {
    id: 'documents', label: 'Documents', kind: 'documents', scope: 'project', entity: 'externalRef', order: 80,
    columns: [
      { field: 'type', label: 'Type', width: 220 }, { field: 'number', label: 'Number', width: 150 }, { field: 'status', width: 110 },
      { field: 'approvedOn', width: 110 }, { field: 'transition', label: 'PN Level', width: 200 }, { field: 'owner', width: 130 },
      { field: 'comments', width: 240 },
    ],
  },
  {
    id: 'quotes', label: 'Quotes', kind: 'documents', scope: 'project', entity: 'quote', order: 81,
    columns: [
      { field: 'transition', label: 'PN Level', width: 200 }, { field: 'supplier', label: 'Supplier', width: 180 }, { field: 'number', label: 'Quote #', width: 130 },
      { field: 'receivedOn', label: 'Received', width: 100 }, { field: 'expiresOn', label: 'Expires', width: 100 }, { field: 'unitPrice', width: 110 },
      { field: 'nre', width: 100 }, { field: 'currency', width: 90 },
    ],
  },
];
