/**
 * Which applications "Score new applicants" works through: active, not yet
 * scored, and not already rejected. A rejected candidate is decided, so scoring
 * them only spends tokens; one can still be scored on purpose from the row menu.
 *
 * Pure, so the SQL can be tested against an in-memory database. The stage is the
 * working (local) `status_id`, so a rejection not yet sent to BambooHR counts.
 */

import { REJECTION_STATUSES } from '../services/rejection-statuses.js';

export interface SqlCondition {
  sql: string;
  params: string[];
}

/** A WHERE condition for the application table aliased as `a`. */
export function buildAwaitingScoreCondition(): SqlCondition {
  const labels = [...REJECTION_STATUSES];
  const placeholders = labels.map(() => '?').join(', ');
  return {
    sql: `(a.active = 1
      AND NOT EXISTS (SELECT 1 FROM application_scores sq_score WHERE sq_score.application_id = a.id)
      AND NOT EXISTS (
        SELECT 1 FROM application_states sq_state
        WHERE sq_state.id = a.status_id AND sq_state.status IN (${placeholders})
      ))`,
    params: labels,
  };
}
