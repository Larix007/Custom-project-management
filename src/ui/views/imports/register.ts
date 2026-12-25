// The imports feature of the interface: the wizard that reads a file under a
// profile, shows what it would do and writes it as one gesture; the editor of
// the profiles. The text readers are plugged in here; the workbook reader is
// plugged in by the composition root.
import { registerTextReaders } from '../../../application/imports/readers';
import type { Register } from '../../shell/plugins';
import { importCommands } from './commands';
import { estimatePart } from './form-part';
import './imports.css';
import { ImportOverlays } from './ImportOverlays';

export const register: Register = (plugins) => {
  registerTextReaders(plugins);
  plugins.overlays.register('imports.overlays', ImportOverlays);
  plugins.commands.register('imports', importCommands);
  plugins.formParts.register('imports.estimate', estimatePart);
};
