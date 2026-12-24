// F-PLN-46: when a project receives a template of checkpoints (in its form, in a
// grid, by a paste), says how many required items it would miss with it. Nothing
// is blocked: the view lists them. Silent when several projects change at once.
import { useEffect, useRef } from 'preact/hooks';
import { followedTemplates, missingWithTemplate } from '../../../application/checkpoints/derived';
import { chosenTemplate } from '../../../domain/checkpoints/derived';
import { useApp, useDataVersion } from '../../shell/app-context';
import { servicesOf } from './state';

export function TemplateAnnouncer(): null {
  const app = useApp();
  const version = useDataVersion();
  const seen = useRef<Map<string, string> | null>(null);
  useEffect(() => {
    const services = servicesOf(app);
    const now = followedTemplates(services);
    const before = seen.current;
    seen.current = now;
    const project = before ? chosenTemplate(before, now) : undefined;
    if (project === undefined) return;
    const check = missingWithTemplate(services, project);
    if (check.ok) app.notifier.note(app.t(check.value.missing === 0 ? 'checkpoints.announce.none' : 'checkpoints.announce.some', { count: check.value.missing }), { level: 'info' });
  }, [version, app]);
  return null;
}
