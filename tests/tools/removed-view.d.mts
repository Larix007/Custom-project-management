export interface StepResult {
  ok: boolean;
  output: string;
}
export interface BuildWithoutView {
  /** The lines taken out of src/main.tsx, trimmed. */
  removedLines: string[];
  typecheck: StepResult;
  bundle: StepResult;
}
export function viewFolders(): string[];
export function buildWithoutView(view: string): Promise<BuildWithoutView>;
