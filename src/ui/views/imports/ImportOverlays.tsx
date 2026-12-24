// The overlay of the imports: the wizard or the editor of the profiles, whichever is open.
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { ImportWizard } from './ImportWizard';
import { ProfileEditor } from './ProfileEditor';
import { importUi } from './state';

export function ImportOverlays(): JSX.Element | null {
  const [, redraw] = useState(0);
  useEffect(() => importUi.subscribe(() => redraw((n) => n + 1)), []);
  const state = importUi.get();
  if (state.wizard) return <ImportWizard profileId={state.wizard.profileId} onClose={() => importUi.set({})} />;
  if (state.profiles) return <ProfileEditor onClose={() => importUi.set({})} onRun={(profileId) => importUi.set({ wizard: { profileId } })} />;
  return null;
}
