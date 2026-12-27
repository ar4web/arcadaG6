// Server-only attendance log. Raw punches live in their own file, not in the shared workspace state,
// so no browser downloads them. Each employee-day also gets a summary (kept after raw records are archived),
// which is what payroll reads. Old raw punches move to monthly archive files by retention.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const readJsonFile = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : fallback);
function writeJsonFile(file, value) {
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(value));
  renameSync(tmp, file);
}

/** One employee-day from its punches (sorted by time). Pairs each check-in with the next check-out. */
export function summarizeDay(records) {
  const sorted = [...records].sort((a, b) => a.at.localeCompare(b.at));
  let minutesWorked = 0, sessions = 0, lateCount = 0, flagged = 0;
  let firstIn = null, lastOut = null, open = null;
  for (const r of sorted) {
    if (r.type === 'in') {
      sessions += 1;
      open = r;
      if (!firstIn) firstIn = r.at;
      if (String(r.status).startsWith('Late')) lateCount += 1;
    } else if (r.type === 'out') {
      lastOut = r.at;
      if (open) {
        minutesWorked += Math.max(0, Math.round((Date.parse(r.at) - Date.parse(open.at)) / 60000));
        open = null;
      }
    }
    if (r.review === 'pending') flagged += 1;
  }
  return { firstIn, lastOut, sessions, minutesWorked, lateCount, flagged, openSession: open !== null };
}

export function createAttendanceLog({ dir, retentionDays = 365 }) {
  mkdirSync(join(dir, 'archive'), { recursive: true });
  const logFile = join(dir, 'attendance-log.json');
  const sumFile = join(dir, 'attendance-summary.json');
  const archiveFile = month => join(dir, 'archive', `attendance-${month}.json`);
  let log = readJsonFile(logFile, { seq: 0, records: [] });
  let summaries = readJsonFile(sumFile, { days: {} });

  const saveLog = () => writeJsonFile(logFile, log);
  function refreshSummary(employeeId, date) {
    const day = log.records.filter(r => r.employeeId === employeeId && r.date === date);
    summaries.days[`${employeeId}|${date}`] = { employeeId, date, ...summarizeDay(day), updatedAt: new Date().toISOString() };
    writeJsonFile(sumFile, summaries);
  }

  return {
    /** Store one punch, give it a sequence number, and update that day's summary. */
    append(record) {
      log.seq += 1;
      const saved = { ...record, seq: log.seq };
      log.records.push(saved);
      saveLog();
      refreshSummary(saved.employeeId, saved.date);
      return saved;
    },
    /** The employee's most recent punches (oldest first). */
    forEmployee(employeeId, limit = 50) {
      return log.records.filter(r => r.employeeId === employeeId).slice(-limit);
    },
    /** Staff view: punches after a sequence number, oldest first, with a page limit. */
    page({ afterSeq = 0, limit = 50 } = {}) {
      const rows = log.records.filter(r => r.seq > afterSeq).slice(0, limit);
      return { records: rows, latestSeq: log.seq, total: log.records.length };
    },
    /** Most recent punches first, for the first page on screen. */
    latest(limit = 50) {
      return { records: log.records.slice(-limit).reverse(), latestSeq: log.seq, total: log.records.length };
    },
    setReview(id, { review, note = '', reviewer = '' }) {
      const row = log.records.find(r => r.id === id);
      if (!row || row.review !== 'pending') return null;
      row.review = review;
      row.reviewNote = String(note).slice(0, 200);
      row.reviewedBy = String(reviewer).slice(0, 80);
      row.reviewedAt = new Date().toISOString();
      saveLog();
      refreshSummary(row.employeeId, row.date);
      return row;
    },
    /** Employee-day summaries for one month (YYYY-MM). Kept after raw punches are archived. */
    summaries(month) {
      return Object.values(summaries.days).filter(s => s.date.startsWith(month)).sort((a, b) => (a.date + a.employeeId).localeCompare(b.date + b.employeeId));
    },
    /** Move raw punches older than the retention period into monthly archive files. Summaries stay. */
    archiveOld(today) {
      const cutoff = new Date(Date.parse(`${today}T00:00:00Z`) - retentionDays * 86400000).toISOString().slice(0, 10);
      const old = log.records.filter(r => r.date < cutoff);
      if (old.length === 0) return 0;
      const byMonth = {};
      for (const r of old) (byMonth[r.date.slice(0, 7)] ||= []).push(r);
      for (const [month, rows] of Object.entries(byMonth)) {
        const file = archiveFile(month);
        const existing = readJsonFile(file, { records: [] });
        const have = new Set(existing.records.map(r => r.id));
        existing.records.push(...rows.filter(r => !have.has(r.id)));
        writeJsonFile(file, existing);
      }
      log.records = log.records.filter(r => r.date >= cutoff);
      saveLog();
      return old.length;
    },
    /** One-time move of punches from the old shared state (keeps every record; skips duplicates). */
    importRecords(rows) {
      const have = new Set(log.records.map(r => r.id));
      let added = 0;
      for (const r of rows) {
        if (!r || have.has(r.id)) continue;
        log.seq += 1;
        log.records.push({ ...r, seq: log.seq });
        have.add(r.id);
        added += 1;
      }
      if (added) {
        saveLog();
        const days = new Set(rows.map(r => `${r.employeeId}|${r.date}`));
        for (const key of days) {
          const [employeeId, date] = key.split('|');
          refreshSummary(employeeId, date);
        }
      }
      return added;
    },
  };
}
