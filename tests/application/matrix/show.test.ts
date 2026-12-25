// F-PLN-56 (Agd_Menu, Smx_ShowActivity): Show in Schedule - the sheet, the row
// and the column where an activity (or one of its tasks) stands.
import { describe, expect, it } from 'vitest';
import { deleteRecords } from '../../../src/application/records/actions';
import { scheduleTargetOf } from '../../../src/application/matrix/show';
import { matrixFixture } from './support';

describe('Show in Schedule (F-PLN-56)', () => {
  it('F-PLN-56 a PN Level activity is shown in the PN Level Schedule, a project activity in the Project Schedule; a task names its own column', async () => {
    const fx = await matrixFixture();
    const partType = fx.partTypes[0]!;
    const projectType = fx.projectTypes[0]!;
    const onLine = fx.activity({ transition: fx.x2.id, type: partType.id, forecastedCompletionDate: '2027-03-15' });
    const onProject = fx.activity({ type: projectType.id, forecastedCompletionDate: '2027-04-15' });
    expect(scheduleTargetOf(fx.ws, onLine.id)).toEqual({ projectId: fx.project.id, sheet: 'line', rowId: fx.x2.id, typeId: partType.id });
    expect(scheduleTargetOf(fx.ws, onProject.id)).toEqual({ projectId: fx.project.id, sheet: 'project', rowId: fx.project.id, typeId: projectType.id });
    // The cell exists in the matrix of that sheet: its row, and the column of its type.
    const model = fx.model('line');
    expect(model.rows.some((row) => row.id === fx.x2.id)).toBe(true);
    expect(model.item(fx.x2.id, partType.id)?.id).toBe(onLine.id);
    // A task: the column of the task in the mode that shows them, by its title.
    const task = fx.ws.store.tx({ label: 'New Task' }, (w) => w.insert('task', { activity: onLine.id, title: 'Send PO' }));
    const target = scheduleTargetOf(fx.ws, onLine.id, task.id)!;
    expect([target.typeId, target.subTitle]).toEqual([partType.id, 'Send PO']);
  });

  it('F-PLN-56 an activity deleted or unknown is in no Schedule: the view says so instead of selecting anything', async () => {
    const fx = await matrixFixture();
    const item = fx.activity({ transition: fx.x1.id, type: fx.partTypes[0]!.id });
    expect(scheduleTargetOf(fx.ws, 'nowhere')).toBeUndefined();
    deleteRecords(fx.ws.store, 'activity', [item.id], { label: 'Delete Activity' });
    expect(scheduleTargetOf(fx.ws, item.id)).toBeUndefined();
  });
});
