// The texts of what empties the cells of a matrix (fr + en): the three answers of a Delete over cells that mix
// records and values (R-SMX-66), and the refusals of a blank (R-SMX-52, R-SMX-54, R-SMX-64). The refusals carry
// their English message (domain/matrix/messages.ts): only French translates them. A pack words them its own way.
export const CLEAR_TEXTS_EN: Record<string, string> = {
  'matrix.delete.mixed': 'The selection mixes {cells} cell(s) to empty and {records} record(s) showing a state.\n\n'
    + 'Yes: delete the {records} record(s) AND empty the {cells} cell(s).\nNo: empty the {cells} cell(s) only, nothing is deleted.\nCancel: change nothing.\n\n'
    + 'Nothing is erased: Restore Deleted brings a deleted record back.',
  'matrix.delete.mixed.all': 'Delete and empty',
  'matrix.delete.mixed.keep': 'Empty only',
};

export const CLEAR_TEXTS_FR: Record<string, string> = {
  'matrix.delete.mixed': 'La sélection mêle {cells} cellule(s) à vider et {records} enregistrement(s) qui montrent un état.\n\n'
    + 'Oui : supprimer les {records} enregistrement(s) ET vider les {cells} cellule(s).\nNon : vider seulement les {cells} cellule(s), rien n\'est supprimé.\nAnnuler : ne rien changer.\n\n'
    + "Rien n'est effacé : « Restaurer les éléments supprimés » ramène un enregistrement supprimé.",
  'matrix.delete.mixed.all': 'Supprimer et vider',
  'matrix.delete.mixed.keep': 'Vider seulement',
  'refusal.MX_BLANK_REQUIRED': "{column} ne peut pas être vide (acceptés : {accepted}). Rien n'a été changé.",
  'refusal.MX_NAMES_UNKNOWN': "{column} : rien n'est enregistré sous « {value} ». Rien n'a été changé.",
  'refusal.MX_BLANK_ON_STATE': "Un vide écrit sur une cellule qui montre un état ({states}) ne change rien. Pour supprimer l'élément ({record}), sélectionnez cette cellule seule et appuyez sur Suppr.",
};
