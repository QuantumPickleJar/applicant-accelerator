import { z } from "zod";
const text = z.string().trim().min(1).nullable();
const url = z.url().refine((v) => /^https?:\/\//.test(v), "Use an HTTP(S) URL");
const month = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
  .nullable();
export const employmentSchema = z.strictObject({
  employer: text,
  title: text,
  startDate: month,
  endDate: month,
  current: z.boolean().nullable(),
  description: text,
});
export const educationSchema = z.strictObject({
  school: text,
  degree: text,
  field: text,
  startDate: month,
  endDate: month,
});
const preferences = z.strictObject({
  authorizedToWork: z.boolean().nullable(),
  requiresSponsorship: z.boolean().nullable(),
  willingToRelocate: z.boolean().nullable(),
  desiredSalary: text,
  availabilityDate: z.iso.date().nullable(),
  schedule: text,
  employmentType: text,
});
const answers = z.record(
  z
    .string()
    .refine(
      (key) =>
        !/(password|passcode|auth.?token|session.?cookie|recovery.?code|mfa.?code)/i.test(
          key,
        ),
      "Secrets cannot be stored as answers",
    ),
  z.union([z.string(), z.boolean()]),
);
export const presetSchema = z.strictObject({
  resumePath: text.optional(),
  coverLetterPath: text.optional(),
  summary: text.optional(),
  skills: z.array(z.string()).optional(),
  answers: answers.optional(),
  preferences: preferences.partial().optional(),
});
export const profileSchema = z.strictObject({
  schemaVersion: z.literal(1),
  profileName: z.string().min(1),
  personal: z.strictObject({
    firstName: text,
    lastName: text,
    email: z.email().nullable(),
    phone: text,
    username: text,
  }),
  address: z.strictObject({
    line1: text,
    line2: text,
    city: text,
    state: text,
    postalCode: text,
    country: text,
  }),
  summary: text,
  employmentHistory: z.array(employmentSchema),
  education: z.array(educationSchema),
  skills: z.array(z.string()),
  certifications: z.array(
    z.strictObject({
      name: text,
      issuer: text,
      licenseNumber: text,
      expiresOn: z.iso.date().nullable(),
    }),
  ),
  references: z.array(
    z.strictObject({
      name: text,
      relationship: text,
      email: z.email().nullable(),
      phone: text,
    }),
  ),
  urls: z.strictObject({
    portfolio: url.nullable(),
    linkedin: url.nullable(),
    github: url.nullable(),
  }),
  preferences,
  resumePath: text,
  coverLetterPath: text,
  answers,
  presets: z.record(
    z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
    presetSchema,
  ),
  employerOverrides: z.record(z.string(), presetSchema),
});
export type Profile = z.infer<typeof profileSchema>;
export type Preset = z.infer<typeof presetSchema>;
export function emptyProfile(): Profile {
  return profileSchema.parse({
    schemaVersion: 1,
    profileName: "New Candidate",
    personal: {
      firstName: null,
      lastName: null,
      email: null,
      phone: null,
      username: null,
    },
    address: {
      line1: null,
      line2: null,
      city: null,
      state: null,
      postalCode: null,
      country: null,
    },
    summary: null,
    employmentHistory: [],
    education: [],
    skills: [],
    certifications: [],
    references: [],
    urls: { portfolio: null, linkedin: null, github: null },
    preferences: {
      authorizedToWork: null,
      requiresSponsorship: null,
      willingToRelocate: null,
      desiredSalary: null,
      availabilityDate: null,
      schedule: null,
      employmentType: null,
    },
    resumePath: null,
    coverLetterPath: null,
    answers: {},
    presets: {},
    employerOverrides: {},
  });
}
