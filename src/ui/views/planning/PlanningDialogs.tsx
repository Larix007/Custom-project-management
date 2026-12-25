// The overlay of the planning: shows the dialog a command asked for.
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { BaselineVersionsDialog, TakeBaselineDialog } from './BaselineDialogs';
import { DependenciesDialog } from './DependenciesDialog';
import { OptionsDialog } from './OptionsDialog';
import { PreviewDialog } from './PreviewDialog';
import { planningDialogs } from './state';

export function PlanningDialogs(): JSX.Element | null {
  const [, refresh] = useState(0);
  useEffect(() => planningDialogs.subscribe(() => refresh((n) => n + 1)), []);
  const { preview, take, versions, options, deps } = planningDialogs.get();
  const close = (): void => planningDialogs.set({});
  if (preview) return <PreviewDialog heading={preview.heading} preview={preview.preview} onClose={close} />;
  if (take) return <TakeBaselineDialog projectId={take.projectId} onClose={close} />;
  if (versions) return <BaselineVersionsDialog projectId={versions.projectId} onClose={close} />;
  if (options) return <OptionsDialog onClose={close} />;
  if (deps) return <DependenciesDialog itemId={deps.itemId} line={deps.line} onClose={close} />;
  return null;
}
