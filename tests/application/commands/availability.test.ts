// TRACKER-CONCEPTS-AND-UNEXPLAINED-DISABLED-COMMANDS-IN-GENERIC-PACK: a command about something the workspace does
// not have (no currencies, no purchase orders, no guide in its pack) is offered nowhere, instead of being listed
// greyed with its own name as the reason.
import { describe, expect, it } from 'vitest';
import { createCommandRegistry, type Command, type Ctx } from '../../../src/application/commands';
import type { Services } from '../../../src/application/ports/services';
import { harness } from '../../support/store';

function setup() {
  const services = { store: harness().store } as unknown as Services;
  const ctx: Ctx = { services };
  const ran: string[] = [];
  let declared = false;
  const commands: Command[] = [
    { id: 'orders.check', label: 'Check Orders', writes: true, shortcut: 'Ctrl+Shift+O', group: 'budget', available: () => declared, run: () => void ran.push('orders.check') },
    { id: 'view.refresh', label: 'Refresh', writes: false, group: 'view', run: () => void ran.push('view.refresh') },
  ];
  const registry = createCommandRegistry();
  registry.registerAll(commands);
  return { registry, ctx, ran, declare: (on: boolean) => { declared = on; } };
}

describe('a command the workspace has no use for (TRACKER-CONCEPTS-AND-UNEXPLAINED-DISABLED-COMMANDS-IN-GENERIC-PACK)', () => {
  it('is left out of the lists, the menus and the keys while its pack declares nothing for it', async () => {
    const { registry, ctx, ran } = setup();
    expect(registry.list().map((command) => command.id)).toEqual(['view.refresh']);
    expect(registry.list({ includeUnavailable: true }).map((command) => command.id)).toEqual(['orders.check', 'view.refresh']);
    expect(registry.menu(['orders.check', '-', 'view.refresh'], ctx).map((item) => (item.kind === 'command' ? item.id : '-'))).toEqual(['view.refresh']);
    expect(registry.commandForKey({ key: 'o', ctrlKey: true, shiftKey: true, altKey: false, metaKey: false }, ctx)).toBeUndefined();
    // Run by its id all the same, it answers with a sentence, never with its own label.
    const state = registry.state('orders.check', ctx);
    expect(state.enabled).toBe(false);
    expect(state.reason).toBeTruthy();
    expect(state.reason).not.toBe(registry.label('orders.check', ctx));
    expect((await registry.run('orders.check', ctx)).ok).toBe(false);
    expect(ran).toEqual([]);
  });

  it('is offered as any other as soon as the workspace has what it is about', async () => {
    const { registry, ctx, ran, declare } = setup();
    declare(true);
    expect(registry.list().map((command) => command.id)).toEqual(['orders.check', 'view.refresh']);
    expect(registry.menu(['orders.check'], ctx)).toHaveLength(1);
    expect(registry.commandForKey({ key: 'o', ctrlKey: true, shiftKey: true, altKey: false, metaKey: false }, ctx)).toBe('orders.check');
    expect((await registry.run('orders.check', ctx)).ok).toBe(true);
    expect(ran).toEqual(['orders.check']);
  });
});
