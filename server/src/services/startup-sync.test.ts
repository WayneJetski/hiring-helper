import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runStartupSync, type StartupSyncLogger, type StartupSyncSource } from './startup-sync.js';

function recordingLogger(): StartupSyncLogger & { lines: string[] } {
  const lines: string[] = [];
  return {
    lines,
    info: (message) => lines.push(`info: ${message}`),
    warn: (message) => lines.push(`warn: ${message}`),
  };
}

function syncSource(
  sync: () => Promise<number>,
  lastSyncType: string | null = null
): StartupSyncSource {
  return {
    syncApplications: sync,
    getLastSync: () => (lastSyncType ? { syncType: lastSyncType } : null),
  };
}

test('reports how many applications the startup sync brought in', async () => {
  const logger = recordingLogger();

  await runStartupSync(syncSource(async () => 183), logger);

  assert.ok(logger.lines.includes('info: ✅ Initial sync complete: 183 applications synced'));
});

test('says nothing was new when the sync found no applications', async () => {
  const logger = recordingLogger();

  await runStartupSync(syncSource(async () => 0, 'incremental'), logger);

  assert.ok(logger.lines.includes('info: ✅ Initial sync complete: No new applications to sync'));
});

test('warns about the rate limit when BambooHR refused the sync', async () => {
  const logger = recordingLogger();

  await runStartupSync(syncSource(async () => 0, 'rate_limited'), logger);

  assert.ok(logger.lines.some((line) => line.includes('rate limit reached')));
  assert.ok(!logger.lines.some((line) => line.includes('Initial sync complete')));
});

test('a failed sync is logged and never rejects, so the running server is unaffected', async () => {
  const logger = recordingLogger();
  const failingSource = syncSource(async () => {
    throw new Error('BambooHR is down');
  });

  await assert.doesNotReject(runStartupSync(failingSource, logger));
  assert.ok(logger.lines.some((line) => line.includes('Initial sync failed')));
});
