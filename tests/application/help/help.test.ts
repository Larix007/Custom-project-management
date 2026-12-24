// The help use cases on real workspaces: the guide of the pack in the language
// of the interface; a topic rewritten, restored, or added by the team is kept
// in the workspace as ONE gesture each, undone like any other.
import { describe, expect, it } from 'vitest';
import { deliveredHelp, helpOf, newTopicId, restoreTopicText, saveTopicText, type HelpGestureTexts } from '../../../src/application/help/help';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { trackerPack } from '../../../src/packs/tracker';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { openWorkspace } from '../../support/workspace';

const TEXTS: HelpGestureTexts = { edit: 'Edit help: {title}', restore: 'Restore help: {title}', add: 'Add help: {title}', remove: 'Remove help: {title}', needTitle: 'Give the topic a title.' };
const open = (pack: typeof trackerPack) => openWorkspace({ pack, adapter: new MemoryAdapter(), persist: false, clock: () => '2027-01-15T10:00:00.000Z', user: () => 'Ana' });

describe('the help of a workspace', () => {
  it('reads the guide of the pack in the language asked for', async () => {
    const ws = await open(trackerPack);
    const en = helpOf(ws, 'en');
    const fr = helpOf(ws, 'fr');
    expect([en.title, fr.title]).toEqual(['Project Tracker — user guide', 'Project Tracker — guide utilisateur']);
    expect(en.topics.map((topic) => topic.id)).toEqual(fr.topics.map((topic) => topic.id));
    expect([en.topics.find((topic) => topic.id === en.home)!.title, fr.topics.find((topic) => topic.id === fr.home)!.title]).toEqual(['At a glance', 'En un coup d’œil']);
    const generic = await open(GENERIC_PACK);
    expect(helpOf(generic, 'fr').topics[0]!.title).toBe('Bien démarrer');
  });

  it('rewrites a topic in one language as ONE gesture, and undo brings the delivered text back', async () => {
    const ws = await open(trackerPack);
    const before = ws.store.undoStack().length;
    const delivered = helpOf(ws, 'en').topics.find((topic) => topic.id === 'agenda')!;
    expect(saveTopicText(ws, { id: 'agenda', locale: 'en', title: 'Agenda (our team)', body: 'We look at it **every Monday**.' }, TEXTS).ok).toBe(true);
    expect(ws.store.undoStack().length).toBe(before + 1);
    expect(ws.store.undoStack().at(-1)!.label).toBe('Edit help: Agenda (our team)');
    expect(helpOf(ws, 'en').topics.find((topic) => topic.id === 'agenda')).toMatchObject({ title: 'Agenda (our team)', body: 'We look at it **every Monday**.', custom: true, added: false });
    // The French text was not rewritten: it stays the delivered one; so does the delivered guide.
    expect(helpOf(ws, 'fr').topics.find((topic) => topic.id === 'agenda')!.custom).toBe(false);
    expect(deliveredHelp(ws, 'en').topics.find((topic) => topic.id === 'agenda')!.body).toBe(delivered.body);
    ws.store.undo();
    expect(helpOf(ws, 'en').topics.find((topic) => topic.id === 'agenda')).toMatchObject({ title: 'Agenda', body: delivered.body, custom: false });
  });

  it('restores the delivered text, adds a topic of the team and removes it, each as one gesture', async () => {
    const ws = await open(trackerPack);
    saveTopicText(ws, { id: 'agenda', locale: 'en', title: 'Agenda X', body: 'x' }, TEXTS);
    const before = ws.store.undoStack().length;
    expect(restoreTopicText(ws, 'agenda', 'en', TEXTS).ok).toBe(true);
    expect([ws.store.undoStack().length, ws.store.undoStack().at(-1)!.label]).toEqual([before + 1, 'Restore help: Agenda X']);
    expect(helpOf(ws, 'en').topics.find((topic) => topic.id === 'agenda')).toMatchObject({ title: 'Agenda', custom: false });
    // Restoring a topic nobody rewrote writes nothing.
    expect(restoreTopicText(ws, 'budget', 'en', TEXTS).ok).toBe(true);
    expect(ws.store.undoStack().length).toBe(before + 1);

    const id = newTopicId(helpOf(ws, 'en'), 'Our habits');
    expect([id, newTopicId(helpOf(ws, 'en'), 'Agenda'), newTopicId(helpOf(ws, 'en'), '???')]).toEqual(['our-habits', 'agenda-2', 'topic']);
    expect(saveTopicText(ws, { id, locale: 'en', title: 'Our habits', body: 'See [Agenda](help:agenda).', section: 'work' }, TEXTS).ok).toBe(true);
    expect(ws.store.undoStack().at(-1)!.label).toBe('Add help: Our habits');
    const help = helpOf(ws, 'en');
    expect(help.topics.find((topic) => topic.id === id)).toMatchObject({ section: 'work', custom: true, added: true });
    expect(help.sections.find((section) => section.id === 'work')!.topics.at(-1)!.id).toBe(id);
    expect(restoreTopicText(ws, id, 'en', TEXTS).ok).toBe(true);
    expect(ws.store.undoStack().at(-1)!.label).toBe('Remove help: Our habits');
    expect(helpOf(ws, 'en').topics.some((topic) => topic.id === id)).toBe(false);
    expect(ws.config.overrides().features?.help).toBeUndefined();
  });

  it('refuses a topic without title and writes nothing', async () => {
    const ws = await open(GENERIC_PACK);
    const before = ws.store.undoStack().length;
    const result = saveTopicText(ws, { id: 'start', locale: 'fr', title: '   ', body: 'x' }, TEXTS);
    expect(result.ok ? '' : result.refusal.message).toBe('Give the topic a title.');
    expect(ws.store.undoStack().length).toBe(before);
  });
});
