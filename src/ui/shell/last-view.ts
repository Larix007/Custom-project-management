// The tab each project was left on, kept on this device: opening the project
// again leads back to it, as a workbook opens on the sheet it was left on.
// Pure but for the memory it is given.
import type { DeviceMemory } from '../../application/ports/system';

const KEY = 'jalons.projectTabs';
/** How many projects are remembered: the ones opened last. */
const KEPT = 60;

function read(memory: DeviceMemory): [string, string][] {
  try {
    const held: unknown = JSON.parse(memory.get(KEY) ?? '[]');
    return Array.isArray(held) ? held.filter((pair): pair is [string, string] => Array.isArray(pair) && typeof pair[0] === 'string' && typeof pair[1] === 'string') : [];
  } catch {
    return [];
  }
}

export function rememberView(memory: DeviceMemory, projectId: string, viewId: string): void {
  const held = read(memory);
  if (held[0]?.[0] === projectId && held[0][1] === viewId) return;
  memory.set(KEY, JSON.stringify([[projectId, viewId], ...held.filter(([id]) => id !== projectId)].slice(0, KEPT)));
}

/** The tab the project was left on, when it is still one of those offered. */
export function lastView(memory: DeviceMemory, projectId: string, offered: readonly string[]): string | undefined {
  const viewId = read(memory).find(([id]) => id === projectId)?.[1];
  return viewId !== undefined && offered.includes(viewId) ? viewId : undefined;
}
