import cron from 'node-cron';
import { ORPHAN_SWEEP_CRON, ORPHAN_SWEEP_MAX_AGE_MINUTES } from '@/config/constants.js';
import type { Logger } from 'pino';
import * as fileRepo from '@/modules/file/file.repository.js';
import type { StorageService } from '@/lib/storage/storage.service.js';
import { captureJobError } from '@/lib/sentry.js';

export interface SweepOrphansDeps {
  storage: Pick<StorageService, 'delete'>;
  now?: () => Date;
  maxAgeMinutes?: number;
  limit?: number;
}

export interface SweepResult {
  deletedCount: number;
}

// An upload URL issued and never used, or a client that dies between PUT and
// complete, leaves a PENDING row (and maybe bytes) with nothing pointing at it.
export async function sweepOrphans(deps: SweepOrphansDeps): Promise<SweepResult> {
  const now = deps.now?.() ?? new Date();
  const maxAgeMinutes = deps.maxAgeMinutes ?? ORPHAN_SWEEP_MAX_AGE_MINUTES;
  const cutoff = new Date(now.getTime() - maxAgeMinutes * 60_000);

  const orphans = await fileRepo.findPendingOlderThan(cutoff, deps.limit ?? 500);

  let deletedCount = 0;
  for (const orphan of orphans) {
    // Failed storage deletions retain the row so the next sweep retries.
    try { await deps.storage.delete(orphan.key); } catch { continue; }
    await fileRepo.deleteById(orphan.id);
    deletedCount += 1;
  }

  return { deletedCount };
}

// Thin production wiring — the logic above is what's tested.
export function startOrphanSweepJob(storage: Pick<StorageService, 'delete'>, logger: Logger): void {
  cron.schedule(ORPHAN_SWEEP_CRON, () => {
    sweepOrphans({ storage })
      .then((result) => {
        if (result.deletedCount > 0) {
          logger.info({ deletedCount: result.deletedCount }, 'orphan sweep: removed stale PENDING uploads');
        }
      })
      .catch((err: unknown) => {
        logger.error({ err }, 'orphan sweep failed');
        captureJobError('orphan-sweep', err);
      });
  });
}
