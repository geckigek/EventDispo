import { DayDispositionKind, ShiftKind } from "@prisma/client";

/**
 * Darf sich ein Helfer auf diesem Platz (Schicht-Art + Tageseinstellungen) selbst anmelden?
 */
export function isShiftOpenForSelfSignup(
  dayKind: DayDispositionKind,
  setupSignupEnabled: boolean,
  teardownSignupEnabled: boolean,
  shiftKind: ShiftKind,
): boolean {
  if (shiftKind === ShiftKind.SETUP) {
    return setupSignupEnabled;
  }
  if (shiftKind === ShiftKind.TEARDOWN) {
    return teardownSignupEnabled;
  }
  // EVENT-Schichten: an reinen Auf-/Abbau-Tagen keine freie Selbstanmeldung auf „Event“-Schichten
  if (shiftKind === ShiftKind.EVENT) {
    if (dayKind === DayDispositionKind.SETUP || dayKind === DayDispositionKind.TEARDOWN) {
      return false;
    }
    return true;
  }
  return false;
}
