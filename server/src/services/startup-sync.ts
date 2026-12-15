/**
 * The sync the REST server runs when it starts. It runs after the server is already
 * listening, never before: a backlog of new applicants means one BambooHR request per
 * applicant, which can take minutes, and until the server listens `/health` cannot answer,
 * so `hiring-helper start` reported "did not start" and the web app could not open.
 */

export interface StartupSyncSource {
  syncApplications(): Promise<number>;
  getLastSync(): { syncType: string } | null | undefined;
}

export interface StartupSyncLogger {
  info(message: string): void;
  warn(message: string, detail?: unknown): void;
}

/** Runs one incremental sync and logs how it went. Never rejects: the server keeps serving cached data. */
export async function runStartupSync(
  syncSource: StartupSyncSource,
  logger: StartupSyncLogger = console
): Promise<void> {
  logger.info('🔄 Performing initial sync from BambooHR...');
  try {
    const syncedCount = await syncSource.syncApplications();
    logSyncOutcome(syncedCount, syncSource, logger);
  } catch (syncError) {
    logger.warn('⚠️  Initial sync failed, but server will continue:', syncError);
    logger.warn('You can manually trigger sync via POST /api/sync');
  }
}

function logSyncOutcome(
  syncedCount: number,
  syncSource: StartupSyncSource,
  logger: StartupSyncLogger
): void {
  if (syncedCount > 0) {
    logger.info(`✅ Initial sync complete: ${syncedCount} applications synced`);
    return;
  }
  if (syncSource.getLastSync()?.syncType === 'rate_limited') {
    logger.warn('⚠️  BambooHR API rate limit reached. Using cached local data.');
    logger.warn('Sync will be automatically retried on next manual sync.');
    return;
  }
  logger.info('✅ Initial sync complete: No new applications to sync');
}
