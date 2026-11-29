import type { Profile } from "./schema.js";
/** Drop exact duplicate records in a processing copy; never rewrite the saved profile. */
export function uniqueRecords<
  T extends Profile["employmentHistory"][number] | Profile["education"][number],
>(records: T[]): T[] {
  const seen = new Set<string>();
  return records.filter((record) => {
    const key = JSON.stringify(
      Object.entries(record).map(([k, v]) => [
        k,
        typeof v === "string" ? v.trim().toLowerCase() : v,
      ]),
    );
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
