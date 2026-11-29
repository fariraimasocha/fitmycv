// Founder birthday sale. Typed in at Polar checkout, same pattern as JOB.
// Must exist as a Polar discount on the lifetime product.
export const BIRTHDAY_CODE = "30TH";
export const BIRTHDAY_PERCENT = 50;

// End of 30 November in Africa/Harare (UTC+2). Everything hides itself after.
export const BIRTHDAY_ENDS_AT = new Date("2026-11-30T23:59:59+02:00");

export function msUntilBirthdayEnds(now = Date.now()) {
  return Math.max(0, BIRTHDAY_ENDS_AT.getTime() - now);
}

export function countdownParts(ms) {
  const totalSec = Math.floor(ms / 1000);
  return {
    hours: Math.floor(totalSec / 3600),
    minutes: Math.floor((totalSec % 3600) / 60),
    seconds: totalSec % 60,
    ended: ms <= 0,
  };
}
