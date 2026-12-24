// parity:ignore-file
// The user manual restated (inventory 01, F-MAN): each entry of the manual and
// the entries of the other areas that carry the SAME behaviour in this
// application, or the decision taken for it (`= status: reason`). `+direct`
// says a test of tests/manual checks the example of the manual itself.
// This file is data for crosswalk.test.ts; the parity tool does not read it
// (the ids of the other areas written here are references, not citations).
export const F_MAN = `
F-MAN-01: F-APP-06 F-SMX-01 F-SMX-02 F-BUD-01 F-VAR-01 F-PLN-39 +direct
F-MAN-02: F-APP-08
F-MAN-03: F-APP-07 F-APP-38
F-MAN-04: F-CFG-01 F-APP-38
F-MAN-05: F-CFG-01 R-CFG-22
F-MAN-06: F-CFG-07 F-CFG-08 R-CFG-10 R-CFG-11
F-MAN-07: F-CFG-02 R-CFG-04
F-MAN-08: F-SCH-05
F-MAN-09: F-PLN-45 R-PLN-62
F-MAN-10: F-CFG-05 F-CFG-07 F-SCH-24
F-MAN-11: F-CFG-25 F-CFG-26 R-CFG-36 R-CFG-37
F-MAN-12: F-CFG-27 F-CFG-28
F-MAN-13: F-CFG-29 F-CFG-30
F-MAN-14: R-CFG-09 C-CFG-55 F-CFG-30 +direct
F-MAN-15: F-CFG-31 R-CFG-40 F-SCH-28
F-MAN-16: F-CFG-32 R-CFG-41 F-SCH-33
F-MAN-17: F-CFG-33 R-CFG-42
F-MAN-18: F-CFG-34 R-CFG-45
F-MAN-19: F-CFG-35 R-CFG-43 F-SCH-23 F-SCH-22
F-MAN-20: F-CFG-36 R-CFG-44
F-MAN-21: F-CFG-37 R-CFG-38
F-MAN-22: F-APP-38 F-SCH-10 F-SCH-11 F-SCH-35 F-SCH-12 F-SCH-13
F-MAN-23: F-SCH-16 F-SCH-17 F-SCH-18 F-SMX-10 F-SMX-34
F-MAN-24: F-APP-10 F-SMX-31 F-BUD-46 F-VAR-14
F-MAN-25: = remplacé: les fiches s'ouvrent dans un panneau latéral non modal : la page reste lisible et utilisable derrière, sans seconde instance d'Excel à ouvrir ; un texte copié se colle dans un champ comme dans toute page web
F-MAN-26: = remplacé: la zone libre de cellules à droite des tables n'existe pas dans une grille web : champs personnalisés (Configuration), commentaires par enregistrement, widget Note et export tableur la remplacent ; formules libres : écart assumé (F-APP-12)
F-MAN-27: F-APP-03 F-APP-04 F-CFG-40 F-IMP-24
F-MAN-28: F-APP-17 F-APP-18 F-APP-19
F-MAN-29: F-APP-14 F-APP-15 F-APP-16
F-MAN-30: F-IMP-18 F-IMP-19 F-IMP-20
F-MAN-31: F-CFG-09 F-CFG-10 R-CFG-12 R-CFG-13
F-MAN-32: F-APP-21 F-DAT-09 F-IMP-23
F-MAN-33: F-IMP-21 F-IMP-22
F-MAN-34: F-CFG-23 R-CFG-33
F-MAN-35: F-APP-24 F-APP-25
F-MAN-36: F-CFG-24 R-CFG-34
F-MAN-37: F-VAR-19..23
F-MAN-38: F-CFG-11 R-CFG-15
F-MAN-39: F-APP-20 R-APP-48 R-APP-51 R-APP-52
F-MAN-40: F-PLN-51 R-PLN-68
F-MAN-41: F-PLN-52 R-PLN-75
F-MAN-42: F-PLN-53 R-PLN-76
F-MAN-43: F-PLN-54 F-PLN-57
F-MAN-44: F-PLN-56
F-MAN-45: F-PLN-55
F-MAN-46: F-SMX-01 F-SMX-02 F-SMX-04 R-SMX-01
F-MAN-47: F-SMX-11 F-SMX-12 R-SMX-06
F-MAN-48: F-SMX-32 R-SMX-88
F-MAN-49: F-SMX-13 R-SMX-81
F-MAN-50: F-SMX-14..17 R-SMX-79
F-MAN-51: F-SMX-05..10
F-MAN-52: F-SMX-18 R-SMX-40
F-MAN-53: F-SMX-26 R-SMX-51
F-MAN-54: F-SMX-29 R-SMX-75
F-MAN-55: = amélioré: annuler et rétablir sans limite, partout (Ctrl+Z, Ctrl+Y, Ctrl+Maj+Z) ; panneau Historique (Ctrl+Maj+H) : annuler jusqu'ici, annuler seulement ceci, rétablir
F-MAN-56: F-SCH-35..37
F-MAN-57: F-SCH-09 F-SMX-31
F-MAN-58: F-SCH-08
F-MAN-59: F-SCH-13 F-SCH-14
F-MAN-60: F-BUD-49 R-BUD-40..42
F-MAN-61: F-SCH-10 R-SCH-88
F-MAN-62: R-SCH-89 C-PLN-55
F-MAN-63: F-SCH-11 F-SMX-28 R-SCH-92
F-MAN-64: F-SCH-16 F-SCH-17 F-SCH-18
F-MAN-65: F-SCH-24 F-SCH-25 F-SCH-39
F-MAN-66: F-SCH-30 F-SCH-31
F-MAN-67: R-SCH-120 R-IMP-68 F-IMP-17
F-MAN-68: F-SCH-27 R-SCH-113
F-MAN-69: F-SMX-20 F-APP-28
F-MAN-70: F-SMX-20 R-SMX-43 R-SMX-44
F-MAN-71: F-SCH-20 F-PLN-01..03
F-MAN-72: F-SCH-21 F-PLN-04..06
F-MAN-73: F-SCH-34 R-SCH-39
F-MAN-74: F-PLN-10 F-PLN-11
F-MAN-75: F-PLN-12 F-PLN-13 F-PLN-16
F-MAN-76: F-PLN-14 R-PLN-31
F-MAN-77: F-PLN-23 F-PLN-25 F-PLN-27 F-PLN-28
F-MAN-78: F-PLN-32 R-PLN-51
F-MAN-79: F-PLN-35
F-MAN-80: F-PLN-39 F-PLN-40
F-MAN-81: F-PLN-42 R-PLN-60
F-MAN-82: F-PLN-43
F-MAN-83: F-PLN-44 R-PLN-61
F-MAN-84: F-BUD-01 R-BUD-67
F-MAN-85: F-BUD-03 R-BUD-72
F-MAN-86: F-BUD-11 R-BUD-76
F-MAN-87: F-BUD-13 R-BUD-18
F-MAN-88: F-BUD-16 R-BUD-20
F-MAN-89: F-BUD-17 F-BUD-18 R-BUD-23
F-MAN-90: F-BUD-20 R-BUD-25
F-MAN-91: F-BUD-21 R-BUD-26
F-MAN-92: F-BUD-14 R-BUD-17
F-MAN-93: F-BUD-23 R-BUD-44
F-MAN-94: F-BUD-25 R-BUD-46
F-MAN-95: F-BUD-26 F-BUD-27 R-BUD-47
F-MAN-96: F-BUD-28 R-BUD-55
F-MAN-97: F-BUD-29 R-BUD-62
F-MAN-98: F-BUD-08 F-VAR-24 R-BUD-74
F-MAN-99: F-BUD-12 F-BUD-24 R-BUD-77
F-MAN-100: F-BUD-10 C-BUD-06
F-MAN-101: F-BUD-32 F-BUD-34 F-BUD-35 F-BUD-36 R-BUD-80
F-MAN-102: F-BUD-33 R-BUD-82
F-MAN-103: F-BUD-38
F-MAN-104: F-BUD-37 R-BUD-84
F-MAN-105: F-VAR-01 F-VAR-04
F-MAN-106: F-VAR-03 R-VAR-43
F-MAN-107: F-VAR-11 R-VAR-42
F-MAN-108: F-BUD-45 F-VAR-13 R-BUD-93
F-MAN-109: F-BUD-39..41
F-MAN-110: F-BUD-42 R-BUD-89
F-MAN-111: F-BUD-48 R-BUD-39 F-DAT-15 F-DAT-24
F-MAN-112: F-IMP-01..03
F-MAN-113: F-IMP-04..12
F-MAN-114: F-IMP-06
F-MAN-115: F-IMP-14 F-IMP-15
F-MAN-116: F-IMP-16 R-IMP-63
F-MAN-117: F-IMP-17 R-IMP-64
F-MAN-118: F-IMP-19 F-IMP-20
F-MAN-119: F-CFG-12 F-CFG-13
F-MAN-120: F-CFG-14 F-SCH-41 R-CFG-23
F-MAN-121: F-CFG-15 F-CFG-16
F-MAN-122: F-CFG-17 F-CFG-19
F-MAN-123: F-CFG-18 R-CFG-29
F-MAN-124: F-CFG-20 R-CFG-30
F-MAN-125: F-CFG-21 R-CFG-31
F-MAN-126: R-SCH-73 F-SCH-38 R-SMX-54
F-MAN-127: F-APP-22 F-DAT-03 R-APP-57
F-MAN-128: F-CFG-22 C-DAT-108 +direct
F-MAN-129: F-IMP-25 R-IMP-69 +direct
F-MAN-130: R-SCH-103 C-SCH-26 +direct
F-MAN-131: C-DAT-81 C-CFG-05 +direct
F-MAN-132: = sans objet: feuille de route du manuel (évolutions annoncées, non livrées par le Tracker v2)
`;
