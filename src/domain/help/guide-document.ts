// The whole guide as ONE Markdown document (the file kept beside the
// application, a print): a title, then each section and its topics in the
// order of the guide. The headings of a topic (written from `##`) are pushed down two levels so that the
// document keeps one outline; a link to another topic becomes a link to its
// heading in the document, a link that runs a command becomes plain text.
import type { Help } from './topics';

/** The anchor a heading gets in the usual Markdown renderers. */
export function headingAnchor(title: string): string {
  return title.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-');
}

function shiftHeadings(body: string, by: number): string {
  let fenced = false;
  return body.split('\n').map((line) => {
    if (/^\s*```/.test(line)) fenced = !fenced;
    const match = fenced ? null : /^(#{1,4})(\s+.*)$/.exec(line);
    return match ? `${'#'.repeat(Math.min(6, match[1]!.length + by))}${match[2]}` : line;
  }).join('\n');
}

export function guideDocument(help: Help, options: { title?: string; intro?: string } = {}): string {
  const anchors = new Map(help.topics.map((topic) => [topic.id, headingAnchor(topic.title)]));
  const relink = (body: string): string => body.replace(/\[([^\]\[]+)\]\((help:|#|cmd:)([^)]+)\)/g, (_whole, text: string, scheme: string, target: string) => {
    if (scheme === 'cmd:') return text;
    const anchor = anchors.get(target.trim());
    return anchor ? `[${text}](#${anchor})` : text;
  });
  const out: string[] = [`# ${options.title ?? help.title}`, ''];
  if (options.intro) out.push(options.intro, '');
  for (const section of help.sections) {
    if (section.title !== '') out.push(`## ${section.title}`, '');
    for (const topic of section.topics) {
      out.push(`### ${topic.title}`, '', relink(shiftHeadings(topic.body.trim(), 2)), '');
    }
  }
  return `${out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()}\n`;
}
