import { test, expect } from "@playwright/test";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { UkgAdapter } from "../../src/adapters/ukg/ukg-adapter.js";
import { UrlPolicy } from "../../src/security/url-policy.js";
import { ApplicationProcessor } from "../../src/core/application-processor.js";
import { fictionalProfile } from "../fixtures/profile.js";
import type { Interaction } from "../../src/core/adapter.js";
import { launch } from "../../src/browser/session.js";
const origin = "http://127.0.0.1:4173";
const policy = () => new UrlPolicy(`${origin}/ACME/job`, true);
test("vertical slice: job, login, verification, upload, repeats, screening and final review", async ({
  page,
}) => {
  const dir = await mkdtemp(join(tmpdir(), "aa-e2e-"));
  try {
    const resume = join(dir, "resume.txt");
    await writeFile(resume, "Alex Example — Fictional Resume");
    const profile = fictionalProfile();
    profile.resumePath = resume;
    const pauses: string[] = [];
    const logs: string[] = [];
    let submitted = false;
    page.on("request", (r) => {
      if (r.url().includes("/submitted")) submitted = true;
    });
    await page.goto(`${origin}/ACME/job`);
    const ui: Interaction = {
      log: (c) => logs.push(c),
      confirmField: async () => false,
      intervention: async (reason) => {
        pauses.push(reason);
        if (reason === "login") {
          await expect(page.getByLabel("Email", { exact: true })).toHaveValue(
            "alex@example.com",
          );
          await expect(
            page.getByLabel("Password", { exact: true }),
          ).toHaveValue("");
          await page
            .getByLabel("Password", { exact: true })
            .fill("fictional-only");
          await page
            .getByRole("button", { name: "Sign in", exact: true })
            .click();
        } else if (reason === "verification")
          await page.getByRole("link", { name: "I verified my email" }).click();
        else if (reason === "fields") {
          await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
            "",
          );
          await expect(page.getByLabel("Why this company?")).toHaveValue("");
          await expect(page.getByLabel("Veteran status")).toHaveValue("");
          await expect(
            page.getByLabel("I certify this application is accurate"),
          ).not.toBeChecked();
          await page.getByRole("link", { name: "Next" }).click();
        } else throw new Error(`Unexpected pause: ${reason}`);
      },
    };
    const engine = new ApplicationProcessor(new UkgAdapter(page, policy()), ui);
    expect(await engine.run(profile)).toBe("REVIEW_REQUIRED");
    expect(pauses).toEqual(["login", "verification", "fields"]);
    expect(submitted).toBe(false);
    expect(logs.join()).not.toMatch(/alex@|fictional-only/);
    await page.goto(`${origin}/ACME/history`);
    const adapter = new UkgAdapter(page, policy());
    await adapter.prepareRepeats(profile);
    expect(await page.locator("fieldset").count()).toBe(2);
  } finally {
    await rm(dir, { recursive: true });
  }
});
test("dry run makes no form mutations, clicks, uploads or registration", async ({
  page,
}) => {
  for (const path of [
    "job",
    "login",
    "register",
    "contact",
    "upload",
    "history",
    "verify",
    "review",
  ]) {
    await page.goto(`${origin}/ACME/${path}`);
    const before = await page.locator("body").innerHTML();
    let interventions = 0;
    const ui: Interaction = {
      log: () => {},
      confirmField: async () => {
        throw new Error("Must not confirm");
      },
      intervention: async () => {
        interventions++;
      },
    };
    await new ApplicationProcessor(new UkgAdapter(page, policy()), ui).run(
      fictionalProfile(),
      { dryRun: true },
    );
    expect(await page.locator("body").innerHTML()).toBe(before);
    expect(interventions).toBe(0);
    expect(page.url()).toBe(`${origin}/ACME/${path}`);
  }
});
test("registration populates identity, leaves password, consent and account creation manual", async ({
  page,
}) => {
  await page.goto(`${origin}/ACME/register`);
  const ui: Interaction = {
    log: () => {},
    confirmField: async () => false,
    intervention: async (reason) => {
      expect(reason).toBe("registration");
      await expect(page.getByLabel("First name")).toHaveValue("Alex");
      await expect(page.getByLabel("Password")).toHaveValue("");
      await expect(
        page.getByLabel("I agree to privacy terms"),
      ).not.toBeChecked();
      await page.goto(`${origin}/ACME/review`);
    },
  };
  expect(
    await new ApplicationProcessor(new UkgAdapter(page, policy()), ui).run(
      fictionalProfile(),
    ),
  ).toBe("REVIEW_REQUIRED");
});
test("preserves existing values and verifies upload, selection, date, textarea and checkbox", async ({
  page,
}) => {
  const dir = await mkdtemp(join(tmpdir(), "aa-upload-"));
  try {
    await page.goto(`${origin}/ACME/contact`);
    await page.getByLabel("First name").fill("Manually verified");
    const ui: Interaction = {
      log: () => {},
      confirmField: async () => false,
      intervention: async () => {
        await page.goto(`${origin}/ACME/review`);
      },
    };
    const adapter = new UkgAdapter(page, policy());
    const fields = await adapter.discover();
    await adapter.write(
      fields.find((f) => f.label === "First name")!,
      "Alex",
    );
    await expect(page.getByLabel("First name")).toHaveValue(
      "Manually verified",
    );
    await adapter.write(
      fields.find((f) => f.label === "Country")!,
      "US",
    );
    await expect(page.getByLabel("Country")).toHaveValue("US");
    await page.goto(`${origin}/ACME/upload`);
    const path = join(dir, "r.txt");
    await writeFile(path, "Fictional resume");
    await adapter.write((await adapter.discover())[0]!, path);
    expect(
      await page
        .locator("input[type=file]")
        .evaluate((e) => (e as HTMLInputElement).files?.length),
    ).toBe(1);
    await page.goto(`${origin}/ACME/preferences`);
    const prefs = await adapter.discover();
    await adapter.write(prefs[0]!, false);
    await expect(page.getByLabel("Willing to relocate")).not.toBeChecked();
    await adapter.write(prefs[1]!, "2026-12-01");
    await expect(page.getByLabel("Available start date")).toHaveValue(
      "2026-12-01",
    );
    await adapter.write(prefs[2]!, "Fictional summary");
    await expect(page.getByLabel("Professional summary")).toHaveValue(
      "Fictional summary",
    );
    expect(
      await new ApplicationProcessor(adapter, ui).run(fictionalProfile(), {
        dryRun: true,
      }),
    ).toBe("APPLICATION_DETECTED");
  } finally {
    await rm(dir, { recursive: true });
  }
});
test("employment and education repeats fill accurately and do not duplicate on resume", async ({
  page,
}) => {
  for (const kind of ["history", "education"]) {
    await page.goto(`${origin}/ACME/${kind}`);
    const profile = fictionalProfile();
    const adapter = new UkgAdapter(page, policy());
    const ui: Interaction = {
      log: () => {},
      confirmField: async () => false,
      intervention: async () => {
        throw new Error("Unexpected intervention");
      },
    };
    // Stop navigation after population to inspect fields.
    adapter.advance = async () => {
      await expect(page.locator("fieldset")).toHaveCount(2);
      await expect(
        page
          .locator("fieldset")
          .first()
          .getByLabel(kind === "history" ? "Employer" : "School", {
            exact: true,
          }),
      ).toHaveValue(
        kind === "history" ? "Fictional Labs" : "Example University",
      );
      await page.goto(`${origin}/ACME/review`);
      return true;
    };
    expect(await new ApplicationProcessor(adapter, ui).run(profile)).toBe(
      "REVIEW_REQUIRED",
    );
    await page.goto(`${origin}/ACME/${kind}`);
    await adapter.prepareRepeats(profile);
    const controls = await adapter.discover();
    for (const f of controls) {
      const { matchField } = await import("../../src/core/field-matcher.js");
      const match = matchField(f, profile);
      if (match.value !== undefined) await adapter.write(f, match.value);
    }
    await adapter.prepareRepeats(profile);
    expect(await page.locator("fieldset").count()).toBe(2);
  }
});
test("validation failures and expired sessions pause; challenge pages cannot be bypassed", async ({
  page,
}) => {
  for (const [path, reason] of [
    ["validation", "validation"],
    ["expired", "login"],
    ["verify", "verification"],
    ["mfa", "mfa"],
    ["captcha", "captcha"],
    ["reset", "reset"],
  ]) {
    await page.goto(`${origin}/ACME/${path}`);
    const reasons: string[] = [];
    const ui: Interaction = {
      log: () => {},
      confirmField: async () => false,
      intervention: async (r) => {
        reasons.push(r);
        await page.goto(`${origin}/ACME/review`);
      },
    };
    expect(
      await new ApplicationProcessor(new UkgAdapter(page, policy()), ui).run(
        fictionalProfile(),
      ),
    ).toBe("REVIEW_REQUIRED");
    expect(reasons).toEqual([reason]);
  }
});
test("bounds repeated states and rejects hostile actions, tenants and access denied", async ({
  page,
}) => {
  const ui: Interaction = {
    log: () => {},
    confirmField: async () => false,
    intervention: async () => {},
  };
  await page.goto(`${origin}/ACME/verify`);
  await expect(
    new ApplicationProcessor(new UkgAdapter(page, policy()), ui).run(
      fictionalProfile(),
    ),
  ).rejects.toThrow("Repeated page state");
  for (const path of ["untrusted", "hostile"]) {
    await page.goto(`${origin}/ACME/${path}`);
    await expect(
      new ApplicationProcessor(new UkgAdapter(page, policy()), ui).run(
        fictionalProfile(),
      ),
    ).rejects.toThrow();
    expect(page.url()).toBe(`${origin}/ACME/${path}`);
  }
  await page.goto(`${origin}/ACME/denied`);
  expect(
    await new ApplicationProcessor(new UkgAdapter(page, policy()), ui).run(
      fictionalProfile(),
    ),
  ).toBe("UNSUPPORTED_PAGE");
});
test("browser guard blocks cross-employer navigation and isolates opt-in sessions", async () => {
  const dir = await mkdtemp(join(tmpdir(), "aa-session-"));
  try {
    const first = await launch(policy(), {
      headless: true,
      persist: true,
      sessionDir: dir,
    });
    await first.page.goto(`${origin}/ACME/job`);
    await first.context.addCookies([
      { name: "fictional", value: "fake-session", url: origin },
    ]);
    await first.close();
    const other = await launch(new UrlPolicy(`${origin}/OTHER/job`, true), {
      headless: true,
      persist: true,
      sessionDir: dir,
    });
    expect(await other.context.cookies()).toEqual([]);
    await other.page.goto(`${origin}/OTHER/job`);
    await other.close();
    const resumed = await launch(policy(), {
      headless: true,
      persist: true,
      sessionDir: dir,
    });
    expect((await resumed.context.cookies())[0]?.value).toBe("fake-session");
    await resumed.page.goto(`${origin}/ACME/job`);
    await resumed.page.goto(`${origin}/OTHER/contact`).catch(() => {});
    expect(() => resumed.assertSafe()).toThrow();
    await resumed.close();
  } finally {
    await rm(dir, { recursive: true });
  }
});

test("radio groups select verified boolean choices and preserve a prior choice", async ({
  page,
}) => {
  await page.goto(`${origin}/ACME/radio`);
  const p = fictionalProfile();
  p.preferences.willingToRelocate = false;
  const adapter = new UkgAdapter(page, policy());
  const ui: Interaction = {
    log: () => {},
    confirmField: async () => false,
    intervention: async () => {
      throw new Error("No intervention expected");
    },
  };
  adapter.advance = async () => {
    await expect(page.getByLabel("No", { exact: true })).toBeChecked();
    await page.goto(`${origin}/ACME/review`);
    return true;
  };
  expect(await new ApplicationProcessor(adapter, ui).run(p)).toBe(
    "REVIEW_REQUIRED",
  );
  await page.goto(`${origin}/ACME/radio`);
  await page.getByLabel("Yes", { exact: true }).check();
  await adapter.write((await adapter.discover())[1]!, false);
  await expect(page.getByLabel("Yes", { exact: true })).toBeChecked();
});
test("native invalid values trigger manual validation and protected prefilled fields still pause", async ({
  page,
}) => {
  await page.goto(`${origin}/ACME/native`);
  let paused = false;
  const ui: Interaction = {
    log: () => {},
    confirmField: async () => false,
    intervention: async (reason) => {
      expect(reason).toBe("validation");
      paused = true;
      await page.goto(`${origin}/ACME/review`);
    },
  };
  expect(
    await new ApplicationProcessor(new UkgAdapter(page, policy()), ui).run(
      fictionalProfile(),
    ),
  ).toBe("REVIEW_REQUIRED");
  expect(paused).toBe(true);
  await page.goto(`${origin}/ACME/screening`);
  await page.getByLabel("Name", { exact: true }).fill("Manual");
  await page.getByLabel("Why this company?").fill("Manual");
  await page.getByLabel("Desired salary").fill("Manual");
  await page.getByLabel("Veteran status").fill("Manual");
  await page.getByLabel("I certify this application is accurate").check();
  ui.intervention = async (reason) => {
    expect(reason).toBe("fields");
    await page.goto(`${origin}/ACME/review`);
  };
  expect(
    await new ApplicationProcessor(new UkgAdapter(page, policy()), ui).run(
      fictionalProfile(),
    ),
  ).toBe("REVIEW_REQUIRED");
});
test("duplicate profile history records are not inserted twice", async ({
  page,
}) => {
  await page.goto(`${origin}/ACME/history`);
  const p = fictionalProfile();
  p.employmentHistory = [
    p.employmentHistory[0]!,
    structuredClone(p.employmentHistory[0]!),
  ];
  const adapter = new UkgAdapter(page, policy());
  adapter.advance = async () => {
    await expect(page.locator("fieldset")).toHaveCount(1);
    await page.goto(`${origin}/ACME/review`);
    return true;
  };
  const ui: Interaction = {
    log: () => {},
    confirmField: async () => false,
    intervention: async () => {
      throw new Error("Unexpected pause");
    },
  };
  expect(await new ApplicationProcessor(adapter, ui).run(p)).toBe(
    "REVIEW_REQUIRED",
  );
  expect(p.employmentHistory).toHaveLength(2);
});

test("final submit control stops automation even without an exact review heading", async ({
  page,
}) => {
  await page.goto(`${origin}/ACME/final`);
  let mutations = 0;
  page.on("request", (r) => {
    if (r.url().includes("/submitted")) mutations++;
  });
  const ui: Interaction = {
    log: () => {},
    confirmField: async () => false,
    intervention: async () => {
      throw new Error("No automatic continuation");
    },
  };
  expect(
    await new ApplicationProcessor(new UkgAdapter(page, policy()), ui).run(
      fictionalProfile(),
    ),
  ).toBe("REVIEW_REQUIRED");
  expect(page.url()).toBe(`${origin}/ACME/final`);
  expect(mutations).toBe(0);
});
