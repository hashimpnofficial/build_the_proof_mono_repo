import { describe, expect, it } from 'vitest';
import { updateProfileBody, updateExperienceBody, updateEducationBody } from '@/modules/builder-profile/builder-profile.schema.js';
import { updateOfficeBody } from '@/modules/company/company-office.schema.js';
import { updateCompanyBody } from '@/modules/company/company.schema.js';
import { updateOpportunityBody } from '@/modules/opportunity/opportunity.schema.js';
import { updateProofBody } from '@/modules/proof/proof.schema.js';
import { challengePatchBody } from '@/modules/workspace/workspace.schema.js';

// A PATCH must only change the fields it sends. zod 4 applies .default() values inside
// optional/partial fields, which would silently overwrite stored data with defaults.
// These schemas must keep zod 3's partial semantics: missing keys stay missing.
const patchSchemas = {
  updateProfileBody,
  updateExperienceBody,
  updateEducationBody,
  updateOfficeBody,
  updateCompanyBody,
  updateOpportunityBody,
  updateProofBody,
  challengePatchBody,
};

describe('PATCH schemas never fill in defaults for fields the client did not send', () => {
  for (const [name, schema] of Object.entries(patchSchemas)) {
    it(`${name}: an empty patch parses to an empty object`, () => {
      expect(schema.parse({})).toEqual({});
    });
  }

  it('updateProofBody keeps exactly the fields that were sent', () => {
    expect(updateProofBody.parse({ title: 'Example' })).toEqual({ title: 'Example' });
  });
});
