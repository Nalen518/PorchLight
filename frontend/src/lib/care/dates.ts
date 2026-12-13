// Local-calendar dates as YYYY-MM-DD. Day maths goes through UTC noon so DST never shifts a day.
export const isoDate = (d = new Date()) => d.toLocaleDateString("en-CA");

const toUtcNoon = (iso: string) => Date.parse(`${iso}T12:00:00Z`);

export const addDays = (iso: string, days: number) =>
  new Date(toUtcNoon(iso) + days * 86_400_000).toISOString().slice(0, 10);

export const daysBetween = (from: string, to: string) => Math.round((toUtcNoon(to) - toUtcNoon(from)) / 86_400_000);
