export function createProject(): string;
export function putFile(root: string, file: string, text: string): void;
export function readFile(root: string, file: string): string;
export function removeProject(root: string): void;
