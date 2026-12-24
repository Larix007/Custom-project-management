// The report on paper: the whole of it as plain tables (the grids only draw
// the rows on screen), built when printing is asked and removed afterwards.
// The style sheet of the feature shows this sheet alone to the printer.
import { cellIsBad, cellText, type Report, type Signs } from '../../../domain/variance/report';

function node<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

/** The sheet handed to the printer. */
export function printSheet(report: Report, signs: Signs): HTMLElement {
  const sheet = node('div', undefined, 'variance-print');
  sheet.setAttribute('data-testid', 'variance-print');
  sheet.append(node('h1', report.title), node('p', report.info.join('  --  '), 'variance-print__info'));
  for (const section of report.sections) {
    const table = node('table');
    const head = node('tr');
    head.append(node('th', section.labelTitle), ...section.columns.map((column) => node('th', column.title, column.format === 'text' ? undefined : 'variance-print__number')));
    const thead = node('thead');
    thead.append(head);
    const body = node('tbody');
    for (const row of section.rows) {
      const line = node('tr', undefined, [row.bold ? 'variance-print__bold' : '', row.muted ? 'variance-print__muted' : ''].join(' ').trim());
      const label = node('td', row.label);
      label.style.paddingLeft = `${4 + row.depth * 12}px`;
      line.append(label, ...section.columns.map((column) => {
        const cell = row.cells[column.id];
        const classes = [column.format === 'text' ? '' : 'variance-print__number', cellIsBad(column, cell) || cell?.tone === 'alert' ? 'variance-print__bad' : ''];
        return node('td', cellText(column, cell, signs), classes.join(' ').trim());
      }));
      body.append(line);
    }
    table.append(thead, body);
    const block = node('section');
    block.append(node('h2', section.title), table, ...section.notes.map((note) => node('p', note, 'variance-print__note')));
    sheet.append(block);
  }
  return sheet;
}

/** C-VAR-55: prints the report alone on the page. */
export function printReport(report: Report, signs: Signs): void {
  document.querySelectorAll('.variance-print').forEach((old) => old.remove());
  const sheet = printSheet(report, signs);
  document.body.append(sheet);
  document.documentElement.classList.add('variance-printing');
  const done = (): void => {
    document.documentElement.classList.remove('variance-printing');
    sheet.remove();
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
}
