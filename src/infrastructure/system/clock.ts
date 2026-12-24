// The time of the machine as the application reads it: ISO-8601, UTC, to the second.
import type { Clock } from '../../application/ports/system';

export const systemClock: Clock = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');
