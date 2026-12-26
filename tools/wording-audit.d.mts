// Types of tools/wording-audit.mjs, for the Vitest suite (tests/tools/wording-audit.test.ts).
export interface Literal { text: string; line: number; constant?: string }
export interface ModuleRef { name: string; file: string }
export interface ModuleReport { module: string; total: number; accepted: number; absent: Literal[] }
export type Accepted = Record<string, string | Record<string, string>>;

export const AREAS: Record<string, string[]>;
export function vbaLiterals(source: string): Literal[];
export function normalise(text: string): string;
export function isWording(text: string): boolean;
export function menuCaption(text: string): string | null;
export function wordingOf(source: string, options?: { constantsOnly?: boolean }): Literal[];
export function withConstants(source: string): string;
export function appText(source: string): string;
export function readCorpus(root: string): string;
export function globToRegExp(glob: string): RegExp;
export function findModules(trackerDir: string, globs: string[]): ModuleRef[];
export function readAccepted(file: string | undefined): Accepted;
export function audit(modules: ModuleRef[], corpus: string, options?: { constantsOnly?: boolean; accepted?: Accepted }): ModuleReport[];
export function main(argv: string[]): number;
