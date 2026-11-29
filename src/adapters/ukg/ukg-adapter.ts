import { SafeError } from "../../security/errors.js";
import type { Page, Locator } from "playwright";
import type {
  RecruitingAdapter,
  Field,
  Observation,
} from "../../core/adapter.js";
import type { Profile } from "../../profiles/schema.js";
import { UrlPolicy } from "../../security/url-policy.js";
import { normalize } from "../../core/field-matcher.js";
import { detectPage } from "./page-detector.js";
import { selectors } from "./selectors.js";
import { createHash } from "node:crypto";
export class UkgAdapter implements RecruitingAdapter {
  private locators = new Map<string, Locator>();
  constructor(
    private page: Page,
    private policy: UrlPolicy,
  ) {}
  assertDestination(): void {
    this.policy.assert(this.page.url());
  }
  async observe(): Promise<Observation> {
    this.assertDestination();
    const kind = await detectPage(this.page);
    // Hash only; neither page contents nor URL query parameters enter diagnostics.
    return {
      kind,
      fingerprint: createHash("sha256")
        .update(
          this.page.url() +
            kind +
            (await this.page.locator("body").innerText()),
        )
        .digest("hex"),
    };
  }
  async discover(): Promise<Field[]> {
    this.assertDestination();
    this.locators.clear();
    const controls = this.page.locator(selectors.controls);
    const fields: Field[] = [];
    for (let i = 0; i < (await controls.count()); i++) {
      const locator = controls.nth(i);
      if (!(await locator.isVisible()) || !(await locator.isEnabled()))
        continue;
      const metadata = await locator.evaluate((element) => {
        const e = element as HTMLInputElement;
        const fieldset = e.closest("fieldset");
        const section = fieldset?.querySelector("legend")?.textContent ?? "";
        const type =
          e.tagName === "SELECT"
            ? "select"
            : e.tagName === "TEXTAREA"
              ? "textarea"
              : e.type;
        const label = Array.from(e.labels ?? [])
          .map((l) => {
            const copy = l.cloneNode(true) as HTMLElement;
            copy
              .querySelectorAll("input,select,textarea,button")
              .forEach((control) => control.remove());
            return copy.textContent ?? "";
          })
          .join(" ")
          .trim();
        const group = /^employment(?: history)?\s*\d*$/i.test(section.trim())
          ? "employmentHistory"
          : /^education(?: history)?\s*\d*$/i.test(section.trim())
            ? "education"
            : undefined;
        const siblings = fieldset
          ? Array.from(document.querySelectorAll("fieldset")).filter(
              (f) =>
                (f.querySelector("legend")?.textContent ?? "").trim() ===
                  section.trim() ||
                (group === "employmentHistory"
                  ? /^employment(?: history)?\s*\d*$/i
                  : /^education(?: history)?\s*\d*$/i
                ).test((f.querySelector("legend")?.textContent ?? "").trim()),
            )
          : [];
        return {
          label,
          aria:
            e.getAttribute("aria-label") ??
            (e.getAttribute("aria-labelledby") ?? "")
              .split(/\s+/)
              .map((id) => document.getElementById(id)?.textContent ?? "")
              .join(" "),
          name: e.name ?? "",
          placeholder: e.getAttribute("placeholder") ?? "",
          type,
          section,
          options:
            e.tagName === "SELECT"
              ? Array.from((element as HTMLSelectElement).options).map(
                  (o) => o.text,
                )
              : [],
          value:
            type === "file"
              ? e.files?.length
                ? "attached"
                : ""
              : ["radio", "checkbox"].includes(type)
                ? ""
                : e.value,
          checked: ["radio", "checkbox"].includes(type) ? e.checked : false,
          group,
          record: group && fieldset ? siblings.indexOf(fieldset) : undefined,
        };
      });
      if (
        ["hidden", "submit", "button", "reset", "password"].includes(
          metadata.type,
        )
      )
        continue;
      const id = `field-${i}`;
      this.locators.set(id, locator);
      fields.push({ ...metadata, id, group: metadata.group as Field["group"] });
    }
    return fields;
  }
  async write(field: Field, value: string | boolean): Promise<void> {
    this.assertDestination();
    const locator = this.locators.get(field.id);
    if (!locator) throw new SafeError("Stale field");
    // Fail closed on hostile form actions, even if navigation has not yet happened.
    const action = await locator.evaluate(
      (e) => (e as HTMLInputElement).form?.action ?? "",
    );
    if (action) this.policy.assert(action);
    const fresh = await locator.inputValue();
    if (field.type !== "radio" && field.type !== "checkbox" && fresh) return;
    if (field.type === "file") {
      await locator.setInputFiles(String(value));
      if (
        (await locator.evaluate(
          (e) => (e as HTMLInputElement).files?.length ?? 0,
        )) !== 1
      )
        throw new SafeError("Upload verification failed");
      return;
    }
    if (field.type === "select") {
      const desired = [
        normalize(String(value)),
        ...(typeof value === "boolean" ? [value ? "yes" : "no"] : []),
      ];
      const options = await locator
        .locator("option")
        .evaluateAll((elements) =>
          elements.map((e) => ({
            text: e.textContent ?? "",
            value: (e as HTMLOptionElement).value,
          })),
        );
      const choices = options.filter((o) =>
        [o.text, o.value].some((v) => desired.includes(normalize(v))),
      );
      if (choices.length !== 1)
        throw new SafeError("Select value requires manual selection");
      await locator.selectOption({ value: choices[0]!.value });
      if ((await locator.inputValue()) !== choices[0]!.value)
        throw new SafeError("Select verification failed");
    } else if (field.type === "checkbox") {
      if (typeof value !== "boolean")
        throw new SafeError("Checkbox requires boolean");
      await locator.setChecked(value);
      if ((await locator.isChecked()) !== value)
        throw new SafeError("Checkbox verification failed");
    } else if (field.type === "radio") {
      const name = await locator.getAttribute("name");
      if (
        name &&
        (await this.page
          .locator('input[type="radio"]')
          .evaluateAll(
            (els, n) =>
              els.some(
                (e) =>
                  (e as HTMLInputElement).name === n &&
                  (e as HTMLInputElement).checked,
              ),
            name,
          ))
      )
        return;
      if (!name)
        throw new SafeError("Unnamed radio group requires applicant review");
      const desired =
        typeof value === "boolean"
          ? value
            ? "yes"
            : "no"
          : normalize(String(value));
      const radios = this.page.locator('input[type="radio"]');
      const choices = await radios.evaluateAll(
        (elements, { name, desired }) =>
          elements.flatMap((element, index) => {
            const input = element as HTMLInputElement;
            const labels = Array.from(input.labels ?? []).map(
              (l) => l.textContent ?? "",
            );
            const values = [input.value, ...labels].map((v) =>
              v
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, " ")
                .trim(),
            );
            return input.name === name && values.includes(desired)
              ? [index]
              : [];
          }),
        { name, desired },
      );
      if (choices.length !== 1)
        throw new SafeError("Radio choice requires applicant review");
      const choice = radios.nth(choices[0]!);
      const choiceAction = await choice.evaluate(
        (e) => (e as HTMLInputElement).form?.action ?? "",
      );
      if (choiceAction) this.policy.assert(choiceAction);
      await choice.check();
      if (!(await choice.isChecked()))
        throw new SafeError("Radio verification failed");
    } else {
      await locator.fill(String(value));
      if ((await locator.inputValue()) !== String(value))
        throw new SafeError("Field verification failed");
    }
  }
  async advance(kind: "job" | "application" | "profile"): Promise<boolean> {
    this.assertDestination();
    if ((await detectPage(this.page)) === "review") return false;
    const pattern = kind === "job" ? selectors.apply : selectors.next;
    const buttons = this.page
      .getByRole("button", { name: pattern })
      .or(this.page.getByRole("link", { name: pattern }));
    if ((await buttons.count()) !== 1) return false;
    const button = buttons.first();
    if (!(await button.isVisible()) || !(await button.isEnabled()))
      return false;
    const target = await button.getAttribute("href");
    if (target) this.policy.assert(new URL(target, this.page.url()).href);
    const action = await button.evaluate(
      (e) =>
        (e as HTMLButtonElement).formAction ||
        (e as HTMLButtonElement).form?.action ||
        "",
    );
    if (action) this.policy.assert(action);
    await button.click();
    await this.page.waitForLoadState("domcontentloaded");
    this.assertDestination();
    return true;
  }
  async validationErrors(): Promise<boolean> {
    if (
      await this.page
        .locator("input,select,textarea")
        .evaluateAll((elements) =>
          elements.some(
            (element) => !(element as HTMLInputElement).validity.valid,
          ),
        )
    )
      return true;
    for (const e of await this.page.locator(selectors.errors).all())
      if (
        (await e.isVisible()) &&
        ((await e.getAttribute("aria-invalid")) === "true" ||
          (await e.textContent())?.trim())
      )
        return true;
    return false;
  }
  async prepareRepeats(profile: Profile): Promise<boolean> {
    // Only the narrowly supported fieldset/legend layout can be expanded safely.
    for (const [group, heading, buttonName] of [
      [
        "employmentHistory",
        /^employment(?: history)?\s*\d*$/i,
        "Add employment",
      ],
      ["education", /^education(?: history)?\s*\d*$/i, "Add education"],
    ] as const) {
      const rows = this.page.locator("fieldset").filter({
        has: this.page.locator("legend").filter({ hasText: heading }),
      });
      let count = await rows.count();
      if (!count) continue;
      // Existing nonempty rows: verify an exact identity before deciding a record is present.
      const identity =
        group === "employmentHistory"
          ? ["employer", "title"]
          : ["school", "degree"];
      for (let index = 0; index < profile[group].length; index++) {
        const record = profile[group][index]! as Record<string, unknown>;
        if (identity.some((k) => !record[k])) return false;
        let exists = false;
        for (const row of await rows.all()) {
          const values = await row.locator("input").evaluateAll((es) =>
            es.map((e) =>
              (e as HTMLInputElement).value
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, " ")
                .trim(),
            ),
          );
          // Fixed browser collector uses no application closure variables.
          if (
            identity.every((k) => values.includes(normalize(String(record[k]))))
          ) {
            exists = true;
            break;
          }
        }
        if (exists) {
          if (index >= count) return false;
          const ordered = await rows
            .nth(index)
            .locator("input")
            .evaluateAll((es) =>
              es.map((e) =>
                (e as HTMLInputElement).value
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, " ")
                  .trim(),
              ),
            );
          if (
            !identity.every((k) =>
              ordered.includes(normalize(String(record[k]))),
            )
          )
            return false;
          continue;
        }
        if (index < count) {
          const values = await rows
            .nth(index)
            .locator("input,textarea")
            .evaluateAll((es) => es.map((e) => (e as HTMLInputElement).value));
          if (values.some(Boolean)) return false;
        } else {
          const add = this.page.getByRole("button", {
            name: buttonName,
            exact: true,
          });
          if ((await add.count()) !== 1) return false;
          this.assertDestination();
          if ((await add.getAttribute("type")) !== "button") return false;
          const action = await add.evaluate(
            (e) => (e as HTMLButtonElement).form?.action ?? "",
          );
          if (action) this.policy.assert(action);
          await add.click();
          if ((await rows.count()) !== count + 1) return false;
          count++;
        }
      }
    }
    return true;
  }
}
