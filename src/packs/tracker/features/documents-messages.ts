// The wording of the Tracker for its documents, its quotes and its project
// archives: the exact sentences of the original (Doc_Rules, Doc_Holders,
// Doc_Files, Doc_Quotes, Doc_Types, Dom_Archive, Set_Archive,
// Set_ArchiveImport, Set_Import), as labels that override the generic
// wording of the engine.
export const documentLabels: Record<string, string> = {
  'documents.replace.same': 'The file you picked has the same name as the document that is filed.\n{path}\n\nYes: overwrite it. The version filed now is lost.\nNo: change nothing.',
  'documents.replace.other': 'The new document will be filed beside the current one, which STAYS in the library with nothing pointing at it:\n{path}\n\nContinue?',
  // F-IMP-15 (Doc_References.DeleteReference, Doc_Quotes.DeleteQuote).
  'records.deleteOne.externalRef': 'Delete the document {title}?',
  'records.deleteOne.quote': 'Delete the quote {title}?',
  'records.deleteMany.externalRef': 'Delete the {count} selected documents?',
  'records.deleteMany.quote': 'Delete the {count} selected quotes?',
  'documents.types.restored_one': 'Document types: {count} type(s) added; the types already present are unchanged.',
  'documents.types.restored_other': 'Document types: {count} type(s) added; the types already present are unchanged.',
  'documents.command.restoreTypes': 'Restore Default Document Types',
  'refusal.DOC_PARENT_REQUIRED': 'The document must be attached to a project or a PN Level.',
  'refusal.DOC_PARENT_BOTH': 'The document cannot be attached to both a project and a PN Level.',
  'refusal.DOC_SCOPE_MISMATCH.PROJECT': "'{name}' is a project-level document; it must be attached to a project, not to a PN Level.",
  'refusal.DOC_SCOPE_MISMATCH.TRANSITION': "'{name}' is a PN Level document; it must be attached to a PN Level, not to a project.",
  'refusal.DOC_ALREADY_FILED': 'This {noun} already has a file.\n{path}\nUse Document... to replace it or to detach it.',
  'refusal.DOC_NOT_FILED': 'No file is attached to this {noun}.\nUse Document... to attach one.',
  'refusal.DOC_GONE': 'The document is no longer where the tool filed it.\nExpected document: {path}\nIt was moved or deleted outside the tool: attach it again where it is now.',
  'refusal.DOC_NO_FOLDER': 'The tool cannot tell where to file this document.\nProject number: {container}\nType code: {folder}',
  'refusal.DOC_PROGRAM_REFUSED': 'The tool does not open program files:\n{path}\n\nOpen it from File Explorer only if you trust it.',
  'refusal.QUOTE_PARENT_REQUIRED': 'A quote belongs to a PN Level: choose the PN Level.',
  'refusal.QUOTE_DESIGNATED': 'This quote is designated by the sourcing line {line} of the PN Level. Choose another quote on that line, save the PN Level, then delete this one.',
};
