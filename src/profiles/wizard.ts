import { resolve } from "node:path";
import { type Profile, profileSchema } from "./schema.js";
import { type Candidate, parseResume } from "../resume/parser.js";
import { addPreset } from "./preset-manager.js";
export type Ask = (question: string) => Promise<string>;
export type Show = (message: string) => void;
function get(object: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (v, k) =>
        v && typeof v === "object"
          ? (v as Record<string, unknown>)[k]
          : undefined,
      object,
    );
}
function set(object: object, path: string, value: unknown): void {
  const parts = path.split(".");
  const key = parts.pop()!;
  const parent = parts.reduce(
    (v, k) => v[k] as Record<string, unknown>,
    object as Record<string, unknown>,
  );
  parent[key] = value;
}
export async function reviewCandidates(
  profile: Profile,
  candidates: Candidate[],
  ask: Ask,
  show: Show,
): Promise<Profile> {
  const draft = structuredClone(profile);
  for (const c of candidates) {
    show(
      `Candidate for ${c.path}: ${Array.isArray(c.value) ? c.value.join(", ") : c.value}`,
    );
    if (c.path.endsWith("Notes")) {
      show("Review this section and enter structured records in the wizard.");
      continue;
    }
    const existing = get(draft, c.path);
    const answer = await ask(
      `${c.path}: ${existing ? "existing value preserved unless approved; " : ""}accept/overwrite candidate? [y/N] `,
    );
    if (answer.toLowerCase() === "y") set(draft, c.path, c.value);
  }
  return profileSchema.parse(draft);
}
export async function wizard(
  initial: Profile,
  ask: Ask,
  show: Show,
  resume?: string,
  presetName = "default",
): Promise<Profile> {
  let p = structuredClone(initial);
  if (resume)
    p = await reviewCandidates(p, await parseResume(resume), ask, show);
  for (const path of [
    "profileName",
    "personal.firstName",
    "personal.lastName",
    "personal.email",
    "personal.phone",
    "personal.username",
    "address.line1",
    "address.line2",
    "address.city",
    "address.state",
    "address.postalCode",
    "address.country",
    "summary",
    "urls.portfolio",
    "urls.linkedin",
    "urls.github",
    "preferences.desiredSalary",
    "preferences.availabilityDate",
    "preferences.schedule",
    "preferences.employmentType",
  ]) {
    const value = await ask(
      `${path} (Enter keeps current/unknown; '-' clears): `,
    );
    if (value) set(p, path, value === "-" ? null : value);
  }
  for (const path of [
    "preferences.authorizedToWork",
    "preferences.requiresSponsorship",
    "preferences.willingToRelocate",
  ]) {
    const answer = await ask(`${path} [y/n/Enter unknown or keep]: `);
    if (/^[yn]$/i.test(answer)) set(p, path, answer.toLowerCase() === "y");
  }
  const skills = await ask("Skills, comma separated (Enter keeps current): ");
  if (skills)
    p.skills = skills
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  for (const kind of ["employmentHistory", "education"] as const) {
    while ((await ask(`Add ${kind} record? [y/N] `)).toLowerCase() === "y") {
      const keys =
        kind === "employmentHistory"
          ? ["employer", "title", "startDate", "endDate", "description"]
          : ["school", "degree", "field", "startDate", "endDate"];
      const row: Record<string, unknown> = {};
      for (const key of keys)
        row[key] =
          (await ask(`${key}${key.endsWith("Date") ? " (YYYY-MM)" : ""}: `)) ||
          null;
      if (kind === "employmentHistory") row.current = null;
      (p[kind] as unknown[]).push(row);
    }
  }
  const named = (await ask(`Preset name [${presetName}]: `)) || presetName;
  const resumePath =
    (await ask("Preset resume path (Enter keeps imported/current path): ")) ||
    resume ||
    p.presets[named]?.resumePath ||
    null;
  const coverLetterPath =
    (await ask("Preset cover letter path (optional): ")) ||
    p.presets[named]?.coverLetterPath ||
    null;
  p = addPreset(p, named, {
    resumePath: resumePath ? resolve(resumePath) : null,
    coverLetterPath: coverLetterPath ? resolve(coverLetterPath) : null,
    summary: p.summary,
    skills: p.skills,
    answers: {},
  });
  show(
    "Profile reviewed locally. Additional certifications, references, approved answers and overrides can be edited in JSON.",
  );
  return profileSchema.parse(p);
}
