// Builds the next state for several keys at once, so one write commits all of them.
// Pure: the input state is never changed, so a failure before the write leaves nothing half-saved.
const REVISIONS = '__revisions';

export function withValues(state, updates) {
  const revisions = { ...(state[REVISIONS] || {}) };
  const next = { ...state };
  for (const [key, value] of updates) {
    next[key] = value;
    revisions[key] = (state[REVISIONS]?.[key] || 0) + 1;
  }
  next[REVISIONS] = revisions;
  return next;
}
