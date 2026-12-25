// parity:ignore-file
// The user manual restated (inventory 01, C-MAN): each list, threshold, format
// or message of the manual and the entries of the other areas that carry it
// here, or the decision taken for it. Same notation as crosswalk-f.ts; not
// read by the parity tool.
export const C_MAN = `
C-MAN-01: C-APP-39 C-APP-71
C-MAN-02: C-CFG-43 R-CFG-36
C-MAN-03: F-CFG-27 C-CFG-43
C-MAN-04: R-CFG-38 F-CFG-37
C-MAN-05: C-CFG-19 C-CFG-18
C-MAN-06: C-PLN-44 C-CFG-16
C-MAN-07: C-CFG-45
C-MAN-08: C-CFG-47
C-MAN-09: C-SCH-30 C-DAT-92
C-MAN-10: C-CFG-55 R-CFG-09 +direct
C-MAN-11: C-SMX-02
C-MAN-12: C-SMX-03
C-MAN-13: C-CFG-02 C-DAT-104 +direct
C-MAN-14: C-CFG-01 C-DAT-103
C-MAN-15: C-VAR-07 C-VAR-11 C-DAT-76
C-MAN-16: C-CFG-29 C-SMX-22..26
C-MAN-17: C-VAR-05 C-CFG-27 +direct
C-MAN-18: C-VAR-06 C-CFG-28 +direct
C-MAN-19: C-CFG-26 C-DAT-19 C-APP-23
C-MAN-20: = remplacé: pas de dossier racine à régler : « Document Root... » ouvre la bibliothèque de fichiers de l'appareil (C-IMP-29)
C-MAN-21: C-IMP-30 C-DAT-110
C-MAN-22: C-CFG-12 C-DAT-109
C-MAN-23: C-IMP-51
C-MAN-24: C-IMP-50
C-MAN-25: = remplacé: pas de zone libre à droite des tables, donc pas de colonne de départ par feuille (F-APP-12)
C-MAN-26: C-PLN-56 C-PLN-57 C-SMX-81 +direct
C-MAN-27: C-SMX-44 C-PLN-58
C-MAN-28: C-PLN-59
C-MAN-29: C-SCH-02 C-DAT-84
C-MAN-30: C-PLN-61 R-PLN-72
C-MAN-31: R-SMX-09 C-SMX-29 R-SCH-82
C-MAN-32: C-SMX-01 C-SMX-05
C-MAN-33: C-SMX-27 C-CFG-30
C-MAN-34: C-DAT-03 C-DAT-20 C-SMX-05
C-MAN-35: C-SMX-16 C-DAT-98 C-SMX-17
C-MAN-36: C-SMX-12 C-SMX-13 C-DAT-21 C-DAT-22
C-MAN-37: C-SMX-11 C-DAT-09 C-DAT-10 C-DAT-23 C-DAT-24
C-MAN-38: C-SMX-28
C-MAN-39: R-CFG-27 C-CFG-13
C-MAN-40: C-SMX-41 C-SCH-10
C-MAN-41: = amélioré: plus de plafond de 2 000 cellules : un collage est un geste, tout ou rien, refus regroupés par motif (C-SMX-62)
C-MAN-42: = amélioré: plus de plafond de 50 000 cellules pour Mass Update : le décompte est montré avant d'écrire (C-SMX-65)
C-MAN-43: C-SMX-67
C-MAN-44: = amélioré: historique sans limite de nombre de gestes par défaut, conservé d'une session à l'autre et borné en taille (réglage history.maxChanges, 20 000 modifications gardées par défaut) ; plafond de gestes au réglage history.limit, les gestes les plus anciens étant compactés en point de contrôle
C-MAN-45: C-SMX-40
C-MAN-46: C-SCH-01 C-CFG-11
C-MAN-47: C-SCH-05 C-SCH-43
C-MAN-48: C-BUD-23 C-DAT-91
C-MAN-49: R-BUD-40 C-BUD-31
C-MAN-50: C-BUD-31
C-MAN-51: C-SCH-31
C-MAN-52: C-SCH-33
C-MAN-53: C-SCH-34
C-MAN-54: = remplacé: le formulaire PN Level est le tiroir d'enregistrement générique, dont les sections, les champs et leur ordre se règlent dans Configuration (C-SCH-38)
C-MAN-55: C-SCH-27
C-MAN-56: C-PLN-29
C-MAN-57: C-PLN-30
C-MAN-58: C-PLN-31
C-MAN-59: C-PLN-33
C-MAN-60: C-PLN-32
C-MAN-61: C-PLN-32 R-PLN-48
C-MAN-62: C-PLN-32 C-PLN-38
C-MAN-63: C-PLN-40 R-PLN-49
C-MAN-64: C-PLN-34
C-MAN-65: = remplacé: le Gantt est un dessin défilable et virtualisé : pas de seuil de 1 500 lignes pour amincir la baseline (C-PLN-42)
C-MAN-66: C-PLN-36
C-MAN-67: C-PLN-51 C-SMX-82
C-MAN-68: = remplacé: le filtre Project de Milestone Filters devient la bascule « ce projet / tous les projets » de la vue Milestones, qui vit dans l'onglet du projet (C-PLN-52, C-SMX-83)
C-MAN-69: C-PLN-48
C-MAN-70: C-PLN-47 +direct
C-MAN-71: C-PLN-49
C-MAN-72: C-PLN-18
C-MAN-73: C-BUD-17
C-MAN-74: C-BUD-02
C-MAN-75: C-BUD-18
C-MAN-76: C-BUD-19 +direct
C-MAN-77: C-BUD-13
C-MAN-78: C-BUD-12
C-MAN-79: C-BUD-04
C-MAN-80: C-BUD-05
C-MAN-81: C-BUD-08
C-MAN-82: C-BUD-06
C-MAN-83: C-BUD-07
C-MAN-84: C-BUD-11
C-MAN-85: C-BUD-09
C-MAN-86: C-BUD-10
C-MAN-87: C-BUD-26
C-MAN-88: C-BUD-15
C-MAN-89: C-BUD-16
C-MAN-90: C-BUD-29
C-MAN-91: C-BUD-33 C-VAR-32
C-MAN-92: C-VAR-31
C-MAN-93: C-PLN-26
C-MAN-94: R-PLN-35 R-BUD-83
C-MAN-95: C-BUD-35 C-PLN-25
C-MAN-96: C-VAR-04 C-VAR-40
C-MAN-97: C-VAR-28 C-BUD-36
C-MAN-98: C-VAR-33
C-MAN-99: R-SCH-76 C-SCH-55
C-MAN-100: C-SCH-55
C-MAN-101: C-VAR-45
C-MAN-102: = remplacé: la feuille de style de la vue Budget garde ce que disent les couleurs (éditable, verrouillé, total, hors cible, signalé), dans les deux thèmes et jamais par la couleur seule (C-BUD-46)
C-MAN-103: C-VAR-37
C-MAN-104: C-IMP-01
C-MAN-105: C-IMP-02
C-MAN-106: C-IMP-04 R-IMP-06
C-MAN-107: C-IMP-04 R-IMP-09
C-MAN-108: C-IMP-04 R-IMP-09
C-MAN-109: C-IMP-04 C-IMP-05
C-MAN-110: C-IMP-06
C-MAN-111: C-IMP-09 R-IMP-12
C-MAN-112: F-IMP-04 R-IMP-54
C-MAN-113: R-IMP-33 C-IMP-15
C-MAN-114: C-IMP-25
C-MAN-115: C-IMP-25
C-MAN-116: C-IMP-25
C-MAN-117: C-IMP-19
C-MAN-118: R-BUD-04 C-IMP-27
C-MAN-119: C-IMP-18
C-MAN-120: C-IMP-23
C-MAN-121: C-IMP-20
C-MAN-122: C-IMP-21
C-MAN-123: C-IMP-17
C-MAN-124: C-IMP-31
C-MAN-125: C-IMP-30 C-DAT-110 +direct
C-MAN-126: R-IMP-61 C-IMP-35
C-MAN-127: C-IMP-36
C-MAN-128: C-IMP-37
C-MAN-129: C-IMP-38
C-MAN-130: C-IMP-39
C-MAN-131: C-CFG-13 C-SCH-22 C-DAT-105
C-MAN-132: C-CFG-16 C-PLN-45
C-MAN-133: C-SCH-25 C-CFG-18
C-MAN-134: C-CFG-17 C-SCH-24
C-MAN-135: C-CFG-20 C-CFG-21 R-CFG-16
C-MAN-136: C-BUD-20 C-BUD-21 C-CFG-25
C-MAN-137: C-DAT-108 C-SCH-01
C-MAN-138: C-DAT-25 C-DAT-26
C-MAN-139: C-VAR-11 C-DAT-76
C-MAN-140: C-PLN-27 C-BUD-38
C-MAN-141: C-DAT-96
C-MAN-142: C-SCH-53
C-MAN-143: = remplacé: le journal n’est plus le fichier Tracker-log.txt du dossier temporaire : il est gardé dans le stockage de l'appareil, lu, filtré et exporté depuis Open Log (C-APP-18)
C-MAN-144: C-DAT-108 C-CFG-11 +direct
C-MAN-145: C-DAT-108 C-CFG-11 +direct
C-MAN-146: C-DAT-108 C-CFG-11 +direct
C-MAN-147: C-DAT-108 C-CFG-11 +direct
C-MAN-148: C-DAT-108 C-CFG-11 +direct
C-MAN-149: C-CFG-15 R-SCH-17 C-CFG-13
C-MAN-150: C-IMP-47 C-DAT-106 C-CFG-16 +direct
C-MAN-151: C-IMP-40
C-MAN-152: C-IMP-41
C-MAN-153: C-IMP-42
C-MAN-154: C-IMP-43
C-MAN-155: = sans objet: titres de checklists documentés par le manuel et non livrés par le Tracker v2 (C-SCH-26) : référence documentaire, rien à porter ; les tâches par type et par Phase Template restent offertes (F-MAN-130)
C-MAN-156: C-IMP-30 C-DAT-110
C-MAN-157: C-CFG-05 C-DAT-81 +direct
C-MAN-158: C-PLN-47
C-MAN-159: C-SCH-02 C-DAT-84
C-MAN-160: C-IMP-31
C-MAN-161: C-BUD-19 C-DAT-90
C-MAN-162: C-BUD-18 C-DAT-89
C-MAN-163: C-IMP-19 C-DAT-95
C-MAN-164: C-PLN-39
`;
