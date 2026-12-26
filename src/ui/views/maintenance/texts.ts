// The wording the maintenance use cases receive, read from the texts of the
// interface: a pack that words a line (the Tracker keeps its own) wins.
import type { RebuildTexts } from '../../../application/maintenance';
import type { Finding, TailTexts, VerifyTexts } from '../../../domain/maintenance';
import type { Translate } from '../../kit/context';

const FINDINGS: Finding['code'][] = ['unknownTable', 'unknownFields', 'duplicateId', 'blankId', 'duplicateKey', 'orphans', 'noSchema', 'schemaDiffers', 'packDiffers', 'pendingUpdates'];

export function verifyTexts(t: Translate): VerifyTexts {
  return {
    complete: t('maintenance.verify.complete'), found: t('maintenance.verify.found'), readOnly: t('maintenance.verify.readOnly'), more: t('maintenance.verify.more'),
    findings: Object.fromEntries(FINDINGS.map((code) => [code, t(`maintenance.verify.f.${code}`, { rebuild: t('maintenance.cmd.rebuild') })])) as VerifyTexts['findings'],
  };
}

export function rebuildTexts(t: Translate): RebuildTexts {
  return {
    updates: t('maintenance.rebuild.updates'), delivered: t('maintenance.rebuild.delivered'), derived: t('maintenance.rebuild.derived'), kept: t('maintenance.rebuild.kept'),
    failed: t('maintenance.rebuild.failed'), nothing: t('maintenance.rebuild.nothing'), readOnly: t('maintenance.rebuild.readOnly'),
  };
}

export function tailTexts(t: Translate): TailTexts {
  return {
    header: t('maintenance.log.header'), older: t('maintenance.log.older'), empty: t('maintenance.log.empty'), noLine: t('maintenance.log.noLine'), end: t('maintenance.log.end'),
  };
}
