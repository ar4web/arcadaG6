// Attendance types and defaults for the browser. The server (server/attendance.mjs) makes every
// check-in decision; these defaults match its DEFAULT_ATTENDANCE_RULES.
export const ATTENDANCE_SETTINGS_KEY = 'arcada-attendance-settings-v1';
export const ATTENDANCE_RECORDS_KEY = 'arcada-attendance-v1';

export type CheckSite = {
  id: string; name: string; address: string; city: string; lat: number; lng: number; radiusM: number;
  workStart: string | null; workEnd: string | null; // null means the company hours apply
};

export type AttendanceRules = {
  workStart: string;
  workEnd: string;
  graceMinutes: number;
  maxAccuracyM: number;
  allowOutsideWithReason: boolean;
};

export type AttendanceSettings = { sites: CheckSite[]; rules: AttendanceRules };

export type AttendanceRecord = {
  id: string;
  employeeId: string;
  date: string;
  type: 'in' | 'out';
  at: string;
  siteId: string;
  distanceM: number;
  accuracyM: number;
  status: string;
  reason: string;
  /** Sequence number from the server log; new punches have a higher number. */
  seq?: number;
  /** Trust signals: weak-gps, impossible-travel, new-device, ip-changed. */
  flags?: string[];
  review?: 'none' | 'pending' | 'approved' | 'rejected';
  reviewNote?: string;
};

export const DEFAULT_RULES: AttendanceRules = {
  workStart: '08:00',
  workEnd: '17:00',
  graceMinutes: 10,
  maxAccuracyM: 50,
  allowOutsideWithReason: true,
};
