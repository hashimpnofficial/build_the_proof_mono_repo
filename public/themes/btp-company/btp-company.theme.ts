// The btp-company theme. `astryx experimental theme editor` wrote this file once and never changes it again.
// The checked settings live in btp-company.settings.json and the generated btp-company.settings.ts;
// change them with `astryx experimental theme editor set btp-company ...`. Add your own changes below: they win over the settings.
import {defineTheme} from '@astryxdesign/core/theme';
import {btpCompanySettings} from './btp-company.settings';

export const btpCompanyTheme = defineTheme({
  extends: btpCompanySettings,
  name: 'btp-company',
});
