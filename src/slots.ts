const TIME_ZONE = "Europe/Paris";
const OPENS_AT_MINUTES = 9 * 60;
const CLOSES_AT_MINUTES = 17 * 60;
const SLOT_MINUTES = 30;

const offsetFormat = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, timeZoneName: "longOffset" });

// Minutes the clinic's clock is ahead of UTC at this instant, e.g. 60 for "GMT+01:00".
function clinicOffsetMinutes(instant: Date): number {
  const name = offsetFormat.formatToParts(instant).find((part) => part.type === "timeZoneName")?.value ?? "GMT";
  const match = /^GMT([+-])(\d{2}):(\d{2})$/.exec(name);
  if (!match) return 0;
  const [, sign, hours, minutes] = match;
  return (sign === "-" ? -1 : 1) * (Number(hours) * 60 + Number(minutes));
}

// The instant when the clinic's clock shows `minutes` past midnight on the given day.
// Opening hours never cross a daylight saving change (those happen at night), so one correction is enough.
function clinicTime(year: number, month: number, day: number, minutes: number): Date {
  const asIfUtc = Date.UTC(year, month - 1, day, 0, minutes);
  return new Date(asIfUtc - clinicOffsetMinutes(new Date(asIfUtc)) * 60_000);
}

/**
 * Free slot start times for a clinic day: opening hours (Monday to Friday, 9:00 to 17:00 Paris time, every half
 * hour) minus booked start times and minus slots that start at or before `now`. Earliest first.
 *
 * @param date the clinic day, as YYYY-MM-DD
 */
export function freeSlots(date: string, booked: readonly Date[], now: Date): Date[] {
  const [year, month, day] = date.split("-").map(Number);
  if (year === undefined || month === undefined || day === undefined) return [];

  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  if (weekday === 0 || weekday === 6) return [];

  const taken = new Set(booked.map((start) => start.getTime()));
  const slots: Date[] = [];
  for (let minutes = OPENS_AT_MINUTES; minutes + SLOT_MINUTES <= CLOSES_AT_MINUTES; minutes += SLOT_MINUTES) {
    const start = clinicTime(year, month, day, minutes);
    if (start.getTime() > now.getTime() && !taken.has(start.getTime())) slots.push(start);
  }
  return slots;
}
