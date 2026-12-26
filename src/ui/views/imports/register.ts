// The imports feature of the interface: the wizard that reads a file under a
// profile, shows what it would do and writes it as one gesture; the editor of
// the profiles. The text readers are plugged in here; the workbook reader is
// plugged in by the composition root.
import { registerTextReaders } from '../../../application/imports/readers';
import { estimateSpec, estimateSpecs } from '../../../application/imports/estimate';
import { estimateFileList } from '../../../application/imports/estimate-files';
import type { Register } from '../../shell/plugins';
import { servicesOf } from './state';
import { importCommands } from './commands';
import { estimatePart } from './form-part';
import './imports.css';
import { ImportOverlays } from './ImportOverlays';
import { IMPORT_OPTION_SCHEMA } from '../../../domain/imports/option-schema';

export const register: Register = (plugins) => {
  plugins.optionSchemas.register('imports', IMPORT_OPTION_SCHEMA);
  registerTextReaders(plugins);
  plugins.overlays.register('imports.overlays', ImportOverlays);
  plugins.commands.register('imports', importCommands);
  plugins.formParts.register('imports.estimate', estimatePart);
  // R-CFG-45: the files of an estimate, project by project (`args.spec`: the estimate of the pack), for the screens that ask for them by name.
  plugins.listSources.register('imports.estimateFiles', (app, args) => {
    const spec = estimateSpec(app.ws.config, typeof args.spec === 'string' ? args.spec : '') ?? estimateSpecs(app.ws.config)[0];
    const formats = app.formats();
    return spec ? estimateFileList(servicesOf(app), spec, { group: formats.group, date: formats.date }) : undefined;
  });
};
