/**
 * BambooHR stage labels that mean a candidate has been screened out. Bulk actions
 * skip candidates in these stages, and scoring leaves them out of its queue.
 */

export const DUPLICATE_STATUS_LABEL = 'Duplicate';

/** Terminal/decided statuses: a candidate here has already been screened out. */
export const REJECTION_STATUSES: ReadonlySet<string> = new Set<string>([
  'Not a Fit',
  'P&C to Reject',
  'Wrong Geographical Location',
  'Lacking Skill(s)/Qualification(s)',
  'Over Qualified',
  DUPLICATE_STATUS_LABEL,
  'Never Replied',
  'Removed themselves from process',
  'Accepted another Role',
]);
