import type { Field } from "./adapter.js";
import type { Profile } from "../profiles/schema.js";
export type Match = {
  confidence: "high" | "ambiguous" | "unknown" | "manual";
  path?: string;
  value?: string | boolean;
};
export const normalize = (s: string): string =>
  s
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
const aliases: Record<string, string[]> = {
  "personal.firstName": ["first name", "given name"],
  "personal.lastName": ["last name", "surname", "family name"],
  "personal.email": ["email", "email address"],
  "personal.phone": ["phone", "phone number", "telephone", "mobile phone"],
  "personal.username": ["username", "user name"],
  "address.line1": ["address line 1", "street address"],
  "address.line2": ["address line 2"],
  "address.city": ["city"],
  "address.state": ["state", "state province"],
  "address.postalCode": ["zip code", "postal code", "zip postal code"],
  "address.country": ["country"],
  summary: ["professional summary", "summary"],
  "urls.linkedin": ["linkedin", "linkedin url"],
  "urls.github": ["github", "github url"],
  "urls.portfolio": ["portfolio", "portfolio url", "website"],
  resumePath: ["resume", "upload resume", "resume upload"],
  coverLetterPath: ["cover letter", "upload cover letter"],
  "preferences.authorizedToWork": [
    "authorized to work",
    "are you authorized to work",
  ],
  "preferences.requiresSponsorship": [
    "requires sponsorship",
    "require sponsorship",
  ],
  "preferences.willingToRelocate": ["willing to relocate"],
  "preferences.desiredSalary": ["desired salary", "compensation expectation"],
  "preferences.availabilityDate": ["available start date", "availability date"],
  "preferences.schedule": ["schedule preference"],
};
const protectedPattern =
  /\b(gender|sex|race|ethnic|disab|disability|veteran|military|criminal|convict|felon|birth|age|religio|marital|demograph|consent|agree|certif|attest|signature|privacy|terms|password|passcode|mfa|token|captcha|ssn|social security|recovery|verification code)\w*\b/i;
const repeating: Record<string, string[]> = {
  employer: ["employer", "company", "company name"],
  title: ["job title", "position"],
  school: ["school", "school name", "institution"],
  degree: ["degree"],
  field: ["field of study"],
  startDate: ["start date"],
  endDate: ["end date"],
  description: ["description", "responsibilities"],
  current: ["current employment"],
};
function pathValue(p: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (o, k) =>
        o && typeof o === "object"
          ? (o as Record<string, unknown>)[k]
          : undefined,
      p,
    );
}
export function matchField(field: Field, profile: Profile): Match {
  const evidence = [
    field.label,
    field.aria,
    field.name,
    field.placeholder,
    ...(field.type === "radio" && !field.group ? [field.section] : []),
  ].map(normalize);
  if (
    protectedPattern.test(
      [
        field.label,
        field.aria,
        field.name,
        field.placeholder,
        field.section,
      ].join(" "),
    ) ||
    ["password", "hidden"].includes(field.type)
  )
    return { confidence: "manual" };
  let paths: string[] = [];
  const find = (text: string) =>
    Object.entries(field.group ? repeating : aliases)
      .filter(([, names]) => names.includes(text))
      .map(([path]) => path);
  for (const text of evidence) paths.push(...find(text));
  if (field.group && field.record !== undefined)
    paths = paths.map((k) => `${field.group}.${field.record}.${k}`);
  paths = [...new Set(paths)];
  if (paths.length !== 1) {
    const approved = Object.entries(profile.answers).find(
      ([q]) => normalize(q) === evidence[0],
    );
    if (approved)
      return { confidence: "ambiguous", value: approved[1], path: "answers" };
    return { confidence: paths.length ? "ambiguous" : "unknown" };
  }
  const path = paths[0]!;
  const value = pathValue(profile, path);
  if (
    value === null ||
    value === undefined ||
    (typeof value !== "string" && typeof value !== "boolean")
  )
    return { confidence: "unknown", path };
  const semantic = [
    evidence[0],
    evidence[1],
    ...(field.type === "radio" ? [normalize(field.section)] : []),
  ].some((t) => find(t ?? "").length === 1);
  return { confidence: semantic ? "high" : "ambiguous", path, value };
}
