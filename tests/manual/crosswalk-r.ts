// parity:ignore-file
// The user manual restated (inventory 01, R-MAN): each rule of the manual and
// the rules of the other areas that carry it here, or the decision taken for
// it. Same notation as crosswalk-f.ts; not read by the parity tool.
export const R_MAN = `
R-MAN-01: +direct
R-MAN-02: = remplacé: les vues sont réactives : tout se rafraîchit seul, sauf les calculs de dates (Update Line / Update All) qui restent à la demande
R-MAN-03: R-APP-07 R-APP-08 F-APP-05
R-MAN-04: F-APP-02 F-SMX-40 R-APP-08 F-DAT-05
R-MAN-05: F-DAT-08 R-DAT-35 R-DAT-36 R-DAT-38 R-DAT-40
R-MAN-06: R-CFG-10 R-CFG-11 R-SCH-12
R-MAN-07: = remplacé: le guide n'efface rien lui-même : la suppression normale des listes s'applique (un geste, annulable, Restore Deleted), avec la même cascade projet → PN Levels → activités ; pas de numéro redevenu libre (F-CFG-38, R-CFG-39)
R-MAN-08: R-CFG-09 C-CFG-55 +direct
R-MAN-09: R-SCH-137 R-CFG-40
R-MAN-10: R-CFG-40 F-SCH-28
R-MAN-11: R-SCH-121 R-CFG-41 C-CFG-47
R-MAN-12: R-CFG-42 R-SCH-70 R-SCH-132
R-MAN-13: R-CFG-45
R-MAN-14: F-IMP-13 R-IMP-53
R-MAN-15: R-SCH-107 R-CFG-43
R-MAN-16: R-CFG-43 F-SCH-23 C-CFG-45
R-MAN-17: R-CFG-37 R-CFG-38
R-MAN-18: R-SMX-08 C-SMX-02 C-SMX-03
R-MAN-19: R-IMP-22 F-IMP-02 R-IMP-09
R-MAN-20: R-IMP-81 R-IMP-85 R-DAT-44
R-MAN-21: R-VAR-49 R-VAR-50 R-DAT-54
R-MAN-22: = remplacé: pas de zone libre à côté des tables (F-APP-12) : rien à faire glisser ni à préserver au redessin ; champs personnalisés, commentaires et notes de vue la remplacent
R-MAN-23: R-PLN-64 R-PLN-72
R-MAN-24: R-PLN-65 R-PLN-70
R-MAN-25: R-SMX-35 C-SMX-44 R-PLN-70
R-MAN-26: R-PLN-75 C-PLN-57 +direct
R-MAN-27: R-PLN-76
R-MAN-28: F-PLN-55 C-PLN-65
R-MAN-29: R-SCH-52 R-SCH-08 R-PLN-03
R-MAN-30: R-SMX-28 R-SMX-29
R-MAN-31: R-SMX-11 C-SMX-06
R-MAN-32: R-SMX-06..08
R-MAN-33: R-SMX-31 R-SMX-32 R-SMX-51
R-MAN-34: R-CFG-34 C-SMX-22 C-SMX-27
R-MAN-35: R-SMX-87..89
R-MAN-36: R-SMX-10 R-SMX-81
R-MAN-37: R-SMX-76 R-SMX-79 R-SMX-80 R-SMX-83
R-MAN-38: R-SMX-40 R-APP-37
R-MAN-39: R-SMX-52 R-SMX-53 R-SCH-03
R-MAN-40: R-SMX-55..58
R-MAN-41: R-SMX-68..73
R-MAN-42: = amélioré: périmètre élargi : tout geste s'annule (suppressions, imports, réglages, configuration), historique illimité et persistant, import et nouvel espace récupérables par point de restauration
R-MAN-43: R-SMX-94 R-SCH-126 R-SCH-127..131
R-MAN-44: R-SCH-70 R-SCH-73 R-SCH-112 R-SCH-132
R-MAN-45: R-SCH-24..27
R-MAN-46: R-SCH-99 R-BUD-27
R-MAN-47: R-BUD-41 R-BUD-40
R-MAN-48: R-BUD-42
R-MAN-49: R-SCH-88 R-SCH-90 R-SCH-81
R-MAN-50: R-SCH-89
R-MAN-51: R-SCH-91
R-MAN-52: R-SMX-63 R-SMX-65..67
R-MAN-53: R-SCH-101 R-SCH-103 R-SCH-105
R-MAN-54: R-SCH-109 R-SCH-110
R-MAN-55: R-SCH-116 R-SCH-117
R-MAN-56: R-SCH-120 C-SCH-34
R-MAN-57: R-PLN-19
R-MAN-58: C-DAT-18 R-SMX-35
R-MAN-59: R-SMX-42..44
R-MAN-60: R-SCH-39 C-SCH-27
R-MAN-61: R-PLN-08..11
R-MAN-62: R-PLN-04
R-MAN-63: R-PLN-12 R-SCH-123
R-MAN-64: R-PLN-13
R-MAN-65: R-PLN-04 R-PLN-17
R-MAN-66: R-PLN-07 C-PLN-17
R-MAN-67: R-PLN-14 R-PLN-15
R-MAN-68: R-PLN-16 R-SCH-40
R-MAN-69: R-PLN-27..29
R-MAN-70: R-PLN-31..33
R-MAN-71: R-PLN-41 R-PLN-42
R-MAN-72: R-PLN-45 R-PLN-48..50
R-MAN-73: R-PLN-56 R-PLN-59
R-MAN-74: R-PLN-61
R-MAN-75: R-BUD-01
R-MAN-76: R-BUD-67 R-BUD-68
R-MAN-77: R-BUD-63 R-BUD-65 R-BUD-66
R-MAN-78: R-BUD-72
R-MAN-79: R-BUD-73
R-MAN-80: R-BUD-70
R-MAN-81: R-CFG-05 R-SCH-14 R-DAT-56
R-MAN-82: R-BUD-27..29 R-DAT-58
R-MAN-83: R-BUD-43 R-BUD-44
R-MAN-84: R-BUD-47 R-BUD-48 R-BUD-51
R-MAN-85: R-BUD-53 R-BUD-55 R-BUD-57
R-MAN-86: R-BUD-62
R-MAN-87: R-BUD-74
R-MAN-88: R-BUD-06 R-BUD-09 R-BUD-19
R-MAN-89: R-BUD-21..23
R-MAN-90: R-BUD-24 C-BUD-16
R-MAN-91: R-BUD-25
R-MAN-92: R-BUD-77 R-BUD-60 R-BUD-45
R-MAN-93: C-BUD-06 R-DAT-95 R-BUD-07
R-MAN-94: R-BUD-18 R-BUD-11
R-MAN-95: R-BUD-20
R-MAN-96: R-BUD-80 R-PLN-34
R-MAN-97: R-BUD-81 R-PLN-37
R-MAN-98: R-BUD-82 R-PLN-38
R-MAN-99: R-BUD-84 R-PLN-40
R-MAN-100: R-VAR-06 C-VAR-22
R-MAN-101: R-VAR-26 C-VAR-40
R-MAN-102: R-VAR-14
R-MAN-103: R-VAR-17..20
R-MAN-104: R-VAR-28 R-VAR-29
R-MAN-105: R-VAR-31 R-VAR-32 R-VAR-35
R-MAN-106: R-VAR-33
R-MAN-107: R-BUD-85..87 R-VAR-21
R-MAN-108: R-BUD-90 F-BUD-43
R-MAN-109: R-VAR-38..40
R-MAN-110: R-SCH-74 R-SCH-75 R-BUD-93
R-MAN-111: = remplacé: la matrice du Budget et le rapport d'écarts sont recalculés à chaque changement (vues réactives) : plus de redessin à l'activation ni de garde de fraîcheur (R-BUD-79, R-VAR-44) ; une activité ou un PN Level supprimé quitte les deux vues aussitôt
R-MAN-112: R-IMP-01 R-IMP-02 C-IMP-01 C-IMP-02
R-MAN-113: R-IMP-09 C-IMP-04
R-MAN-114: R-IMP-14 R-IMP-15
R-MAN-115: R-IMP-12 R-IMP-13
R-MAN-116: R-IMP-16 R-IMP-17
R-MAN-117: R-IMP-18 R-IMP-19 R-IMP-20
R-MAN-118: R-IMP-54
R-MAN-119: R-IMP-33
R-MAN-120: R-IMP-52
R-MAN-121: R-IMP-35 R-IMP-39
R-MAN-122: R-IMP-31
R-MAN-123: R-IMP-36
R-MAN-124: R-IMP-44
R-MAN-125: R-IMP-45 R-IMP-46
R-MAN-126: R-IMP-40 C-IMP-25
R-MAN-127: R-IMP-32 R-IMP-50
R-MAN-128: R-IMP-48 R-IMP-49
R-MAN-129: R-IMP-25 R-IMP-26 R-IMP-28 R-IMP-29
R-MAN-130: R-IMP-47
R-MAN-131: R-IMP-55..57
R-MAN-132: R-IMP-60 R-IMP-61 R-IMP-63 C-IMP-36 C-IMP-37
R-MAN-133: R-IMP-64..67
R-MAN-134: R-IMP-58 R-IMP-59
R-MAN-135: R-SCH-52 R-SCH-86
R-MAN-136: R-SCH-104
R-MAN-137: R-SCH-26 R-SCH-27
R-MAN-138: R-SCH-102
R-MAN-139: R-SMX-19 R-SMX-45
R-MAN-140: R-SMX-20 R-SMX-46
R-MAN-141: R-SMX-21 R-SMX-47
R-MAN-142: R-SMX-22 R-SMX-23 R-SMX-48 R-SMX-49
R-MAN-143: R-SMX-11 R-SMX-25 R-SMX-50
R-MAN-144: = remplacé: un seul rédacteur par espace de travail (verrou) et des transactions atomiques qui contrôlent la version de chaque enregistrement : plus de garde de fraîcheur par table ni de message « enregistrer, fermer, rouvrir » (R-APP-12, R-DAT-28)
R-MAN-145: R-APP-09 R-DAT-13 R-DAT-14 R-GAP-01 R-GAP-02
R-MAN-146: R-IMP-85 R-CFG-08 R-DAT-35
R-MAN-147: R-IMP-82 R-IMP-83 R-IMP-84 R-IMP-86 R-IMP-87
R-MAN-148: R-APP-57..59 R-APP-61 R-CFG-32
R-MAN-149: R-IMP-69 R-IMP-71 R-IMP-72 R-IMP-73 R-IMP-79 C-DAT-108 +direct
R-MAN-150: C-IMP-47 R-PLN-55 C-DAT-106
R-MAN-151: R-SCH-03 R-SMX-53 R-CFG-46
R-MAN-152: = sans objet: le presse-papiers du navigateur garde ce qui a été copié : on colle autant de fois que voulu, sans « copie active » d'Excel à entretenir (un Ctrl+X reste un seul collage côté source)
R-MAN-153: R-BUD-07 R-DAT-95
R-MAN-154: C-PLN-27 C-BUD-38
R-MAN-155: R-DAT-59 R-BUD-27
R-MAN-156: R-BUD-32 C-BUD-24 +direct
R-MAN-157: R-BUD-69 R-BUD-21
R-MAN-158: C-BUD-43 R-BUD-63
R-MAN-159: R-VAR-40 R-VAR-41 C-VAR-44
R-MAN-160: R-VAR-55..58
R-MAN-161: R-CFG-15 R-SCH-02 C-SCH-18
R-MAN-162: R-CFG-46 R-SCH-84
R-MAN-163: R-PLN-64 R-PLN-66 R-PLN-73
R-MAN-164: R-PLN-74
R-MAN-165: R-SCH-04 R-CFG-16 C-SCH-07 +direct
R-MAN-166: R-SCH-05 R-SCH-06 R-CFG-18
R-MAN-167: R-CFG-19 R-CFG-21 R-SCH-82
R-MAN-168: R-CFG-27 R-SCH-17
R-MAN-169: R-SCH-55..57 R-CFG-24..26
R-MAN-170: R-CFG-28 R-SCH-18
R-MAN-171: R-CFG-29 R-SCH-19
R-MAN-172: R-CFG-30 R-SCH-63..66
R-MAN-173: R-PLN-54 R-PLN-56
R-MAN-174: R-SCH-82 C-SMX-29 R-SMX-09
R-MAN-175: R-PLN-56 C-PLN-47 C-PLN-48
R-MAN-176: C-PLN-44 R-CFG-28 F-PLN-46
R-MAN-177: R-IMP-70 R-SCH-40
R-MAN-178: R-PLN-24 R-SCH-125
R-MAN-179: C-SCH-02 R-SMX-17 R-SCH-81 C-SMX-30
R-MAN-180: R-IMP-65 C-IMP-39
R-MAN-181: R-BUD-69 R-BUD-54
R-MAN-182: R-BUD-62 R-BUD-49 C-BUD-40
R-MAN-183: R-VAR-06 R-VAR-07 R-VAR-14
R-MAN-184: = remplacé: plus de Document Root réglé par classeur ni de chemin relatif à une bibliothèque SharePoint : les fichiers joints sont gardés dans la bibliothèque de l'appareil, classés par projet et type (R-IMP-60)
R-MAN-185: R-SCH-10 C-SCH-29
`;
