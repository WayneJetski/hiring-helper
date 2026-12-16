/**
 * The scoring queue condition, run against a real (in-memory) database built by
 * the shipped migrations, so the test checks the SQL rather than its text.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';

import { migrateDatabase } from '../db/migrator.js';
import { MIGRATIONS } from '../db/migrations/index.js';
import { buildAwaitingScoreCondition } from './scoring-queue.js';

const STATUS_NEW = 1;
const STATUS_REVIEWED = 2;
const STATUS_NOT_A_FIT = 3;
const STATUS_DUPLICATE = 4;

async function createDatabase(): Promise<Database.Database> {
  const db = new Database(':memory:');
  const originalInfo = console.info;
  console.info = (): undefined => undefined;
  try {
    await migrateDatabase(db, MIGRATIONS);
  } finally {
    console.info = originalInfo;
  }
  db.prepare('INSERT INTO jobs (id, title) VALUES (1, ?)').run('Developer');
  const insertState = db.prepare('INSERT INTO application_states (id, status) VALUES (?, ?)');
  insertState.run(STATUS_NEW, 'New');
  insertState.run(STATUS_REVIEWED, 'Reviewed');
  insertState.run(STATUS_NOT_A_FIT, 'Not a Fit');
  insertState.run(STATUS_DUPLICATE, 'Duplicate');
  return db;
}

interface ApplicationSeed {
  id: number;
  statusId: number | null;
  bambooStatusId?: number | null;
  isActive?: boolean;
  score?: number;
}

function addApplication(db: Database.Database, seed: ApplicationSeed): void {
  db.prepare(
    "INSERT INTO applicants (id, first_name, last_name, email) VALUES (?, 'Test', 'Person', 'test@example.com')"
  ).run(seed.id);
  db.prepare(
    `INSERT INTO applications (id, applied_date, status_id, bamboo_status_id, applicant_id, job_id, active)
     VALUES (?, '2026-12-01', ?, ?, ?, 1, ?)`
  ).run(
    seed.id,
    seed.statusId,
    seed.bambooStatusId === undefined ? seed.statusId : seed.bambooStatusId,
    seed.id,
    seed.isActive === false ? 0 : 1
  );
  if (seed.score !== undefined) {
    db.prepare('INSERT INTO application_scores (application_id, score) VALUES (?, ?)').run(
      seed.id,
      seed.score
    );
  }
}

function idsAwaitingScore(db: Database.Database): number[] {
  const condition = buildAwaitingScoreCondition();
  return db
    .prepare<string[], { id: number }>(`SELECT a.id FROM applications a WHERE ${condition.sql} ORDER BY a.id`)
    .all(...condition.params)
    .map((row) => row.id);
}

test('an active, unscored candidate in an open stage is queued', async () => {
  const db = await createDatabase();
  addApplication(db, { id: 1, statusId: STATUS_NEW });
  addApplication(db, { id: 2, statusId: STATUS_REVIEWED });
  assert.deepEqual(idsAwaitingScore(db), [1, 2]);
});

test('a candidate with no stage is still queued', async () => {
  const db = await createDatabase();
  addApplication(db, { id: 1, statusId: null });
  assert.deepEqual(idsAwaitingScore(db), [1]);
});

test('rejected and duplicate candidates are left out', async () => {
  const db = await createDatabase();
  addApplication(db, { id: 1, statusId: STATUS_NEW });
  addApplication(db, { id: 2, statusId: STATUS_NOT_A_FIT });
  addApplication(db, { id: 3, statusId: STATUS_DUPLICATE });
  assert.deepEqual(idsAwaitingScore(db), [1]);
});

test('a local rejection not yet sent to BambooHR already leaves the queue', async () => {
  const db = await createDatabase();
  addApplication(db, { id: 1, statusId: STATUS_NOT_A_FIT, bambooStatusId: STATUS_NEW });
  assert.deepEqual(idsAwaitingScore(db), []);
});

test('scored and inactive candidates are left out, as before', async () => {
  const db = await createDatabase();
  addApplication(db, { id: 1, statusId: STATUS_NEW, score: 70 });
  addApplication(db, { id: 2, statusId: STATUS_NEW, isActive: false });
  assert.deepEqual(idsAwaitingScore(db), []);
});
