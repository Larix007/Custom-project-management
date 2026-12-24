// Demonstration data of the generic pack: one project under way, dated
// around today so that the screens have something current to show.

export interface DemoRecord {
  entity: string;
  values: Record<string, unknown>;
}

function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * The records of the demonstration, in an order that satisfies the
 * references. Ids are given so that the records can point to each other;
 * `suffix` keeps them apart when the demonstration is loaded more than once.
 */
export function demoRecords(today: string, suffix = ''): DemoRecord[] {
  const day = (offset: number): string => addDays(today, offset);
  const id = (base: string): string => `${base}${suffix}`;
  const project = id('P-DEMO');
  const people = [
    { id: id('U-DEMO1'), name: `Camille Roy${suffix}`, role: 'Cheffe de projet', sort: 10 },
    { id: id('U-DEMO2'), name: `Noah Tremblay${suffix}`, role: 'Analyste', sort: 20 },
    { id: id('U-DEMO3'), name: `Léa Gagnon${suffix}`, role: 'Développeuse', sort: 30 },
    { id: id('U-DEMO4'), name: `Marc Lavoie${suffix}`, role: 'Commanditaire', sort: 40 },
  ];
  const [lead, analyst, developer, sponsor] = people.map((person) => person.id) as [string, string, string, string];
  const phases = [
    { id: `${project}-01`, name: 'Cadrage', status: 'DONE', start: day(-40), end: day(-21), sort: 10 },
    { id: `${project}-02`, name: 'Conception', status: 'ACTIVE', start: day(-20), end: day(10), sort: 20 },
    { id: `${project}-03`, name: 'Réalisation', status: 'PLANNED', start: day(11), end: day(60), sort: 30 },
    { id: `${project}-04`, name: 'Clôture', status: 'PLANNED', start: day(61), end: day(75), sort: 40 },
  ];
  const [framing, design, build, closing] = phases.map((phase) => phase.id) as [string, string, string, string];
  const task = (n: number, values: Record<string, unknown>): DemoRecord => ({
    entity: 'workItem', values: { id: id(`T-DEMO${String(n).padStart(2, '0')}`), project, sort: n * 10, ...values },
  });
  const taskId = (n: number): string => id(`T-DEMO${String(n).padStart(2, '0')}`);
  const gate1 = id('G-DEMO1');
  const gate2 = id('G-DEMO2');
  return [
    ...people.map((values) => ({ entity: 'person', values })),
    {
      entity: 'project',
      values: {
        id: project, code: `ATLAS${suffix}`, name: `Refonte du portail client${suffix}`, status: 'ACTIVE', owner: lead,
        start: day(-40), end: day(75), budget: 18500000,
        description: 'Projet de démonstration : refonte du portail client, du cadrage à la mise en service.',
      },
    },
    ...phases.map((values) => ({ entity: 'phase', values: { project, ...values } })),
    task(1, { title: 'Recueillir les besoins', status: 'DONE', priority: 'HIGH', assignee: analyst, phase: framing, start: day(-40), due: day(-30), estimate: 8, progress: 100 }),
    task(2, { title: 'Entrevues avec les utilisateurs', parent: taskId(1), status: 'DONE', assignee: analyst, phase: framing, start: day(-40), due: day(-34), estimate: 4, progress: 100 }),
    task(3, { title: 'Synthèse des besoins', parent: taskId(1), status: 'DONE', assignee: analyst, phase: framing, start: day(-33), due: day(-30), estimate: 4, progress: 100 }),
    task(4, { title: 'Charte de projet', status: 'DONE', assignee: lead, phase: framing, start: day(-29), due: day(-22), estimate: 3, progress: 100 }),
    task(5, { title: 'Maquettes des écrans', status: 'IN_PROGRESS', priority: 'HIGH', assignee: developer, phase: design, start: day(-20), due: day(3), estimate: 12, progress: 60 }),
    task(6, { title: 'Page d’accueil', parent: taskId(5), status: 'DONE', assignee: developer, phase: design, start: day(-20), due: day(-12), estimate: 4, progress: 100 }),
    task(7, { title: 'Espace client', parent: taskId(5), status: 'IN_PROGRESS', assignee: developer, phase: design, start: day(-11), due: day(1), estimate: 5, progress: 50 }),
    task(8, { title: 'Formulaire de demande', parent: taskId(7), status: 'TODO', assignee: developer, phase: design, start: day(-2), due: day(3), estimate: 2, progress: 0 }),
    task(9, { title: 'Architecture technique', status: 'BLOCKED', priority: 'HIGH', assignee: lead, phase: design, start: day(-15), due: day(-2), estimate: 6, progress: 30, notes: 'En attente du choix de l’hébergement.' }),
    task(10, { title: 'Plan de tests', status: 'TODO', assignee: analyst, phase: design, start: day(2), due: day(9), estimate: 4, progress: 0 }),
    task(11, { title: 'Développement du portail', status: 'TODO', assignee: developer, phase: build, start: day(11), due: day(50), estimate: 30, progress: 0 }),
    task(12, { title: 'Reprise des données', status: 'TODO', priority: 'LOW', phase: build, start: day(30), due: day(55), estimate: 8, progress: 0 }),
    task(13, { title: 'Recette et bilan', status: 'TODO', assignee: lead, phase: closing, start: day(61), due: day(75), estimate: 6, progress: 0 }),
    { entity: 'gate', values: { id: gate1, project, name: 'Lancement approuvé', status: 'APPROVED', phase: framing, date: day(-21), decidedOn: day(-21), decision: 'Périmètre et budget approuvés.' } },
    { entity: 'gate', values: { id: gate2, project, name: 'Conception approuvée', status: 'IN_REVIEW', phase: design, date: day(10) } },
    { entity: 'gateCriterion', values: { gate: gate1, label: 'Charte signée', met: true, sort: 10 } },
    { entity: 'gateCriterion', values: { gate: gate1, label: 'Budget confirmé', met: true, sort: 20 } },
    { entity: 'gateCriterion', values: { gate: gate2, label: 'Maquettes validées par les utilisateurs', met: false, sort: 10 } },
    { entity: 'gateCriterion', values: { gate: gate2, label: 'Architecture revue', met: false, note: 'Dépend du choix de l’hébergement', sort: 20 } },
    { entity: 'gateCriterion', values: { gate: gate2, label: 'Plan de tests approuvé', met: false, sort: 30 } },
    { entity: 'gateApprover', values: { gate: gate1, person: sponsor, role: 'Commanditaire', decision: 'APPROVED', decidedOn: day(-21) } },
    { entity: 'gateApprover', values: { gate: gate2, person: sponsor, role: 'Commanditaire', decision: 'PENDING' } },
    { entity: 'gateApprover', values: { gate: gate2, person: lead, role: 'Cheffe de projet', decision: 'APPROVED', decidedOn: day(-1) } },
  ];
}
