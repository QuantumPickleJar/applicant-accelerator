import type { Profile } from "../profiles/schema.js";
export type PageKind =
  | "job"
  | "login"
  | "registration"
  | "verification"
  | "mfa"
  | "captcha"
  | "reset"
  | "profile"
  | "application"
  | "review"
  | "denied"
  | "unsupported";
export interface Observation {
  kind: PageKind;
  fingerprint: string;
}
export interface Field {
  id: string;
  label: string;
  aria: string;
  name: string;
  placeholder: string;
  type: string;
  section: string;
  options: string[];
  value: string;
  checked: boolean;
  record?: number;
  group?: "employmentHistory" | "education";
}
export interface RecruitingAdapter {
  observe(): Promise<Observation>;
  discover(): Promise<Field[]>;
  write(field: Field, value: string | boolean): Promise<void>;
  advance(kind: "job" | "application" | "profile"): Promise<boolean>;
  validationErrors(): Promise<boolean>;
  prepareRepeats(profile: Profile): Promise<boolean>;
  assertDestination(): void;
}
export type InterventionReason =
  | "login"
  | "registration"
  | "verification"
  | "mfa"
  | "captcha"
  | "reset"
  | "fields"
  | "validation"
  | "navigation"
  | "repeating";
export interface Interaction {
  intervention(reason: InterventionReason): Promise<void>;
  confirmField(field: Field, value: string | boolean): Promise<boolean>;
  log(code: string): void;
}
