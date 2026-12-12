// The btp-builder theme. `astryx experimental theme editor` wrote this file once and never changes it again.
// The checked settings live in btp-builder.settings.json and the generated btp-builder.settings.ts;
// change them with `astryx experimental theme editor set btp-builder ...`. Add your own changes below: they win over the settings.
import {defineTheme} from '@astryxdesign/core/theme';
import {btpBuilderSettings} from './btp-builder.settings';

export const btpBuilderTheme = defineTheme({
  extends: btpBuilderSettings,
  name: 'btp-builder',
});
