import {afterEach,describe,expect,it,vi} from 'vitest';
vi.mock('../../../src/lib/prisma.js',()=>({prisma:{}}));
vi.mock('node:fs/promises',async importOriginal=>({...await importOriginal<typeof import('node:fs/promises')>(),readFile:vi.fn()}));
import {readFile} from 'node:fs/promises';
import {guard,manifest,stateDirectory,targetFingerprint} from '../../../prisma/demo/seed.js';
afterEach(()=>{vi.unstubAllEnvs();vi.clearAllMocks()});
function hosted(){vi.stubEnv('DATABASE_URL','postgresql://postgres.demo:example@aws-0-ap-south-1.pooler.supabase.com:5432/postgres');vi.stubEnv('NODE_ENV','development');return {hostedTarget:targetFingerprint()};}
describe('demo database safeguards',()=>{
 it('keeps local seed and reset guarded even when a hosted target is configured',()=>{hosted();expect(()=>guard()).toThrow(/local build_proof_demo/)});
 it('rejects a fingerprint for a different project on the same Supabase pooler',()=>{const options=hosted();vi.stubEnv('DATABASE_URL','postgresql://postgres.other:example@aws-0-ap-south-1.pooler.supabase.com:5432/postgres');expect(()=>guard(options)).toThrow(/does not match/)});
 it('refuses production even with the exact hosted fingerprint',()=>{const options=hosted();vi.stubEnv('NODE_ENV','production');expect(()=>guard(options)).toThrow(/not permitted in production/)});
 it('rejects a hosted opt-in for an unrelated server',()=>{vi.stubEnv('DATABASE_URL','postgresql://postgres:example@other.example:5432/postgres');vi.stubEnv('NODE_ENV','development');expect(()=>guard({hostedTarget:targetFingerprint()})).toThrow(/does not match/)});
 it('separates rehearsal ownership manifests from the ordinary local demo',()=>{vi.stubEnv('DATABASE_URL','postgresql://postgres:example@127.0.0.1:5453/build_proof_demo');vi.stubEnv('NODE_ENV','development');expect(stateDirectory({stateNamespace:'rehearsal'})).not.toBe(stateDirectory());});
 it('does not discard a corrupt ownership manifest and silently change view dates',async()=>{vi.stubEnv('DATABASE_URL','postgresql://postgres:example@localhost:5453/build_proof_demo');vi.stubEnv('NODE_ENV','development');vi.mocked(readFile).mockResolvedValue('invalid JSON');await expect(manifest()).rejects.toBeInstanceOf(SyntaxError)});
 it('creates a fresh manifest only when the file is absent',async()=>{vi.stubEnv('DATABASE_URL','postgresql://postgres:example@localhost:5453/build_proof_demo');vi.stubEnv('NODE_ENV','development');vi.mocked(readFile).mockRejectedValue(Object.assign(new Error('missing'),{code:'ENOENT'}));expect((await manifest()).records).toEqual([])});
});
