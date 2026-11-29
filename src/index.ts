import { SafeError, diagnostic } from "./security/errors.js";
import { access } from "node:fs/promises";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { resolve, dirname } from "node:path";
import { emptyProfile } from "./profiles/schema.js";
import { loadProfile, saveProfile } from "./profiles/profile-store.js";
import { effectiveProfile, addPreset } from "./profiles/preset-manager.js";
import { wizard } from "./profiles/wizard.js";
import { UrlPolicy } from "./security/url-policy.js";
import { launch, clearSessions } from "./browser/session.js";
import { UkgAdapter } from "./adapters/ukg/ukg-adapter.js";
import { ApplicationProcessor } from "./core/application-processor.js";
import type { Interaction } from "./core/adapter.js";
const args = process.argv.slice(2);
function option(name: string, fallback?: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
}
const file = resolve(option("--profile", "profiles/default.json")!);
async function main(): Promise<void> {
  const [command, subcommand] = args;
  if (command === "sessions" && subcommand === "clear") {
    await clearSessions();
    console.log("[OK] Sessions cleared");
    return;
  }
  if (command === "profile" && subcommand === "validate") {
    await loadProfile(file);
    console.log("[OK] Profile valid");
    return;
  }
  if (command === "preset" && subcommand === "list") {
    console.log(Object.keys((await loadProfile(file)).presets).join("\n"));
    return;
  }
  if (command === "profile" || command === "preset") {
    if (!stdin.isTTY)
      throw new SafeError("Wizard needs an interactive terminal");
    if (command === "profile" && subcommand === "import" && !args[2])
      throw new SafeError("Provide a local PDF, DOCX or TXT resume path");
    const rl = createInterface({ input: stdin, output: stdout });
    const ask = async (q: string) => (await rl.question(q)).trim();
    try {
      let exists = true;
      try {
        await access(file);
      } catch {
        exists = false;
      }
      if (
        exists &&
        subcommand === "create" &&
        command === "profile" &&
        (await ask("Replace existing profile? [y/N] ")).toLowerCase() !== "y"
      )
        return;
      let profile =
        command === "profile" &&
        (subcommand === "create" || (subcommand === "import" && !exists))
          ? emptyProfile()
          : await loadProfile(file);
      if (command === "preset" && subcommand === "create") {
        const name = args[2] ?? (await ask("Preset name: "));
        profile = addPreset(profile, name, {
          summary: (await ask("Summary (optional): ")) || null,
          skills: (await ask("Skills, comma separated: "))
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          resumePath: (await ask("Resume path (optional): ")) || null,
        });
      } else if (
        command === "profile" &&
        ["create", "import", "edit"].includes(subcommand ?? "")
      )
        profile = await wizard(
          profile,
          ask,
          console.log,
          subcommand === "import" ? args[2] : undefined,
        );
      else throw new SafeError("Unknown command");
      await saveProfile(file, profile);
      console.log("[OK] Profile saved");
    } finally {
      rl.close();
    }
    return;
  }
  if (command === "inspect" || command === "apply") {
    if (command === "apply" && !args.includes("--dry-run") && !stdin.isTTY)
      throw new SafeError(
        "Application processing needs an interactive terminal",
      );
    const url = args[1];
    if (!url) throw new SafeError("Job URL required");
    const policy = new UrlPolicy(url, args.includes("--mock"));
    // Validate profiles and preset before launching the browser.
    const base = command === "apply" ? await loadProfile(file) : emptyProfile();
    const profile = effectiveProfile(
      base,
      option("--preset"),
      policy.employerKey,
    );
    for (const key of ["resumePath", "coverLetterPath"] as const)
      if (profile[key]) profile[key] = resolve(dirname(file), profile[key]!);
    const timeout = Number(option("--timeout", "300000"));
    const maxSteps = Number(option("--max-steps", "30"));
    if (
      !Number.isInteger(timeout) ||
      timeout < 1000 ||
      timeout > 3600000 ||
      !Number.isInteger(maxSteps) ||
      maxSteps < 1 ||
      maxSteps > 100
    )
      throw new SafeError(
        "Use a timeout of 1000–3600000 ms and 1–100 maximum steps",
      );
    const session = await launch(policy, {
      persist: args.includes("--persist-session"),
    });
    const rl = createInterface({ input: stdin, output: stdout });
    const abort = new AbortController();
    const timer = setTimeout(() => {
      abort.abort();
      void session.browser.close();
    }, timeout);
    const interrupt = () => {
      abort.abort();
      void session.browser.close();
    };
    process.once("SIGINT", interrupt);
    try {
      await session.page.goto(url, {
        waitUntil: "domcontentloaded",
        timeout: 30000,
      });
      session.assertSafe();
      const adapter = new UkgAdapter(session.page, policy);
      const guarded = new Proxy(adapter, {
        get(target, key, receiver) {
          const value = Reflect.get(target, key, receiver) as unknown;
          return typeof value === "function"
            ? (...parameters: unknown[]) => {
                session.assertSafe();
                return (value as (...a: unknown[]) => unknown).apply(
                  target,
                  parameters,
                );
              }
            : value;
        },
      });
      if (command === "inspect") {
        const observed = await guarded.observe();
        const fields = await guarded.discover();
        console.log(
          `[OK] Page kind: ${observed.kind}; visible controls: ${fields.length}. No forms modified.`,
        );
        return;
      }
      const ui: Interaction = {
        log: (code) => console.log(`[STATE] ${code}`),
        intervention: async (reason) => {
          console.log(
            `[ACTION] ${reason}: complete this step in the browser. Account creation, consent, verification and submission are manual.`,
          );
          await rl.question(
            "After the page advances, press Enter to resume (Ctrl+C stops): ",
            { signal: abort.signal },
          );
          session.assertSafe();
        },
        confirmField: async () => {
          console.log(
            "[REVIEW] Ambiguous field: inspect and fill it directly in the browser.",
          );
          return false;
        },
      };
      const result = await new ApplicationProcessor(guarded, ui).run(profile, {
        dryRun: args.includes("--dry-run"),
        signal: abort.signal,
        maxSteps,
      });
      if (!args.includes("--dry-run"))
        await rl.question(
          result === "REVIEW_REQUIRED"
            ? "[REVIEW] Application ready for manual review. Press Enter to close when finished: "
            : "[STOP] Unsupported page. Press Enter to close the browser: ",
          { signal: abort.signal },
        );
    } finally {
      clearTimeout(timer);
      process.removeListener("SIGINT", interrupt);
      rl.close();
      await session.close();
    }
    return;
  }
  console.log(
    "Commands: profile create|import <resume>|edit|validate; preset list|create <name>; inspect <url>; apply <url> [--preset name] [--dry-run] [--persist-session]; sessions clear. Use --profile <json> to select a profile. --mock permits only 127.0.0.1 for the local demo.",
  );
}
main().catch((error) => {
  console.error(`[ERROR] ${diagnostic(error)}`);
  process.exitCode = 1;
});
