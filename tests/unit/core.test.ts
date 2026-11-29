import { describe, it, expect } from "vitest";
import { emptyProfile, profileSchema } from "../../src/profiles/schema.js";
import {
  effectiveProfile,
  addPreset,
} from "../../src/profiles/preset-manager.js";
import { normalize, matchField } from "../../src/core/field-matcher.js";
import { Workflow } from "../../src/core/workflow-state.js";
import { UrlPolicy } from "../../src/security/url-policy.js";
import { redact } from "../../src/security/redaction.js";
import { extractCandidates, parseResume } from "../../src/resume/parser.js";
import { reviewCandidates, wizard } from "../../src/profiles/wizard.js";
import { loadProfile, saveProfile } from "../../src/profiles/profile-store.js";
import type { Field } from "../../src/core/adapter.js";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
export const field = (label: string, extra: Partial<Field> = {}): Field => ({
  id: "1",
  label,
  aria: "",
  name: "",
  placeholder: "",
  type: "text",
  section: "",
  options: [],
  value: "",
  checked: false,
  ...extra,
});
describe("profiles", () => {
  it("keeps missing data unknown, rejects unknown secret properties recursively", () => {
    const p = emptyProfile();
    expect(p.preferences.authorizedToWork).toBeNull();
    expect(profileSchema.safeParse({ ...p, password: "bad" }).success).toBe(
      false,
    );
    expect(
      profileSchema.safeParse({
        ...p,
        personal: { ...p.personal, token: "bad" },
      }).success,
    ).toBe(false);
  });
  it("rejects invalid versions, dates, URLs and email", () => {
    const p = emptyProfile();
    for (const patch of [
      { schemaVersion: 2 },
      { personal: { ...p.personal, email: "x" } },
      { urls: { ...p.urls, portfolio: "javascript:alert(1)" } },
      { preferences: { ...p.preferences, availabilityDate: "2026-02-30" } },
    ])
      expect(profileSchema.safeParse({ ...p, ...patch }).success).toBe(false);
  });
  it("inherits contact, merges answers/preferences and applies employer last", () => {
    let p = emptyProfile();
    p.personal.firstName = "Alex";
    p.answers = { a: "base" };
    p.preferences.authorizedToWork = true;
    p = addPreset(p, "software", {
      summary: "Software",
      skills: ["TS"],
      answers: { b: "preset" },
      preferences: { willingToRelocate: false },
    });
    p.employerOverrides.employer = {
      summary: "Employer",
      answers: { b: "override" },
    };
    const result = effectiveProfile(p, "software", "employer");
    expect(result.personal.firstName).toBe("Alex");
    expect(result.summary).toBe("Employer");
    expect(result.answers).toEqual({ a: "base", b: "override" });
    expect(result.preferences.authorizedToWork).toBe(true);
    expect(result.preferences.willingToRelocate).toBe(false);
    expect(() => effectiveProfile(p, "missing")).toThrow();
  });
  it("round trips validated JSON with restricted permissions", async () => {
    const dir = await mkdtemp(join(tmpdir(), "aa-"));
    try {
      const file = join(dir, "profiles", "p.json");
      await saveProfile(file, emptyProfile());
      expect(await loadProfile(file)).toEqual(emptyProfile());
      if (process.platform !== "win32")
        expect((await stat(file)).mode & 0o777).toBe(0o600);
    } finally {
      await rm(dir, { recursive: true });
    }
  });
  it("wizard creates a preset and preserves values on blank input", async () => {
    const p = emptyProfile();
    p.personal.firstName = "Alex";
    const result = await wizard(
      p,
      async () => "",
      () => {},
    );
    expect(result.personal.firstName).toBe("Alex");
    expect(result.presets.default).toBeDefined();
    expect(profileSchema.safeParse(result).success).toBe(true);
  });
});
describe("resume review", () => {
  it("extracts conservative candidates and section notes", () => {
    const c = extractCandidates(
      "Alex Example\nalex@example.com\n555-010-0100\nhttps://github.com/example\nSkills\nTypeScript, SQL\nEducation\nExample University\nExperience\nExample Inc",
    );
    expect(c.find((x) => x.path === "personal.email")?.value).toBe(
      "alex@example.com",
    );
    expect(c.find((x) => x.path === "skills")?.value).toEqual([
      "TypeScript",
      "SQL",
    ]);
    expect(c.find((x) => x.path === "educationNotes")?.value).toBe(
      "Example University",
    );
    expect(c.every((x) => x.confidence === "candidate")).toBe(true);
  });
  it("preserves manual values unless overwrite is explicitly approved", async () => {
    const p = emptyProfile();
    p.personal.firstName = "Verified";
    const candidates = extractCandidates("Alex Example");
    const keep = await reviewCandidates(
      p,
      candidates,
      async () => "",
      () => {},
    );
    expect(keep.personal.firstName).toBe("Verified");
    const accepted = await reviewCandidates(
      p,
      candidates,
      async () => "y",
      () => {},
    );
    expect(accepted.personal.firstName).toBe("Alex");
    expect(p.personal.firstName).toBe("Verified");
  });
  it("parses local text and rejects unknown file types", async () => {
    const dir = await mkdtemp(join(tmpdir(), "resume-"));
    try {
      await writeFile(join(dir, "r.txt"), "Alex Example\nalex@example.com");
      expect((await parseResume(join(dir, "r.txt"))).length).toBeGreaterThan(0);
      await writeFile(join(dir, "r.exe"), "x");
      await expect(parseResume(join(dir, "r.exe"))).rejects.toThrow("formats");
    } finally {
      await rm(dir, { recursive: true });
    }
  });
});
describe("field matching", () => {
  it("normalizes names, classifies semantics, ambiguity and unknowns", () => {
    const p = emptyProfile();
    p.personal.firstName = "Alex";
    p.personal.email = "alex@example.com";
    expect(normalize("firstName *")).toBe("first name");
    expect(matchField(field("First Name *"), p).confidence).toBe("high");
    expect(matchField(field("", { name: "firstName" }), p).confidence).toBe(
      "ambiguous",
    );
    expect(
      matchField(field("Email", { name: "firstName" }), p).confidence,
    ).toBe("ambiguous");
    expect(matchField(field("Name"), p).confidence).toBe("unknown");
    expect(matchField(field("Phone"), p).value).toBeUndefined();
  });
  it.each([
    "Gender",
    "Disability",
    "Veteran status",
    "Password",
    "I certify",
    "Privacy consent",
    "Criminal history",
    "Date of birth",
  ])("never auto answers %s", (label) => {
    const p = emptyProfile();
    p.answers[label] = "approved";
    expect(matchField(field(label), p).confidence).toBe("manual");
  });
  it("requires confirmation even for approved recurring answers", () => {
    const p = emptyProfile();
    p.answers["Why this company?"] = "Fictional answer";
    expect(matchField(field("Why this company?"), p).confidence).toBe(
      "ambiguous",
    );
  });
});
describe("workflow and security", () => {
  it("rejects invalid transitions and treats review as terminal", () => {
    const w = new Workflow();
    expect(() => w.transition("FIELD_POPULATION")).toThrow();
    w.transition("PROFILE_LOADING");
    w.transition("REVIEW_REQUIRED");
    expect(() => w.transition("COMPLETED")).toThrow();
  });
  it("checks exact hosts, protocol, tenant, ports and encoded paths", () => {
    const p = new UrlPolicy(
      "https://recruiting2.ultipro.com/ACME/JobBoard/board/OpportunityDetail",
    );
    expect(
      p.allows(
        "https://recruiting2.ultipro.com/ACME/JobBoard/board/Account/Login",
      ),
    ).toBe(true);
    for (const url of [
      "https://recruiting2.ultipro.com.evil.test/ACME/JobBoard/a",
      "http://recruiting2.ultipro.com/ACME/JobBoard/a",
      "https://u:p@recruiting2.ultipro.com/ACME/JobBoard/a",
      "https://recruiting2.ultipro.com:444/ACME/JobBoard/a",
      "https://example.com/ACME/JobBoard/a",
    ])
      expect(() => new UrlPolicy(url)).toThrow();
    for (const url of [
      "https://recruiting2.ultipro.com/OTHER/job",
      "https://recruiting2.ultipro.com/ACME/%2e%2e/OTHER",
      "https://signin-us.ultipro.com/authorize",
    ])
      expect(p.allows(url)).toBe(false);
    expect(
      () => new UrlPolicy("http://localhost:4173/ACME/job", true),
    ).toThrow();
    expect(
      new UrlPolicy("http://127.0.0.1:4173/ACME/job", true).sessionKey,
    ).not.toBe(
      new UrlPolicy("http://127.0.0.1:4173/OTHER/job", true).sessionKey,
    );
  });
  it("redacts nested PII and secrets", () => {
    const result = JSON.stringify(
      redact({
        password: "secret",
        nested: { email: "alex@example.com", message: "private page text" },
        cookies: [{ value: "token" }],
      }),
    );
    expect(result).not.toContain("secret");
    expect(result).not.toContain("alex@");
    expect(result).not.toContain("private page text");
  });
});
describe("document formats", () => {
  it.each(["pdf", "docx", "txt"])(
    "locally extracts fictional %s text",
    async (extension) => {
      const candidates = await parseResume(
        `tests/fixtures/resume.${extension}`,
      );
      expect(candidates.find((c) => c.path === "personal.email")?.value).toBe(
        "alex@example.com",
      );
    },
  );
});

describe("record identity", () => {
  it("deduplicates identical processing records without editing saved source", async () => {
    const { uniqueRecords } = await import("../../src/profiles/records.js");
    const { fictionalProfile } = await import("../fixtures/profile.js");
    const p = fictionalProfile();
    const rows = [
      p.employmentHistory[0]!,
      structuredClone(p.employmentHistory[0]!),
    ];
    expect(uniqueRecords(rows)).toHaveLength(1);
    expect(rows).toHaveLength(2);
  });
  it("rejects credential-like recurring answer keys", () => {
    expect(
      profileSchema.safeParse({
        ...emptyProfile(),
        answers: { password: "secret" },
      }).success,
    ).toBe(false);
  });
});
