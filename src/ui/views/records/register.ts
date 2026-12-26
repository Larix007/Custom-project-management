// The generic records feature: the "grid" kind of view, the record drawer
// above every page and the commands of a list of records.
import { pageOf, type Register } from '../../shell/plugins';
import { recordCommands } from './commands';
import { GridLab } from './GridLab';
import { PickManyDialogs } from './PickManyDialog';
import { RecordDrawer } from './RecordDrawer';
import './records.css';
import { RecordsView } from './RecordsView';

export const register: Register = (plugins) => {
  plugins.views.register('grid', RecordsView);
  plugins.overlays.register('record.drawer', RecordDrawer);
  // F-CFG-21: the "pick many" window of an entity that describes one (`options.pickMany`).
  plugins.overlays.register('record.pickMany', PickManyDialogs);
  plugins.commands.register('records', recordCommands);
  // The workbench of the grid lives with the screens that use it; it has no entry in the navigation.
  plugins.pages.register('dev', pageOf('dev', GridLab));
};
