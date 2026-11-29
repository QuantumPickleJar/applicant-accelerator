import { SafeError } from "../security/errors.js";
import type { Profile } from "../profiles/schema.js";
import { profileSchema } from "../profiles/schema.js";
import type {
  RecruitingAdapter,
  Interaction,
  PageKind,
  InterventionReason,
} from "./adapter.js";
import { uniqueRecords } from "../profiles/records.js";
import { matchField } from "./field-matcher.js";
import { Workflow, type State } from "./workflow-state.js";
export interface ProcessorOptions {
  dryRun?: boolean;
  maxSteps?: number;
  signal?: AbortSignal;
}
const stateFor = (kind: PageKind): State =>
  kind === "job"
    ? "JOB_DETECTED"
    : kind === "login"
      ? "AUTHENTICATION_REQUIRED"
      : kind === "registration"
        ? "REGISTRATION_REQUIRED"
        : kind === "review"
          ? "REVIEW_REQUIRED"
          : ["profile", "application"].includes(kind)
            ? "APPLICATION_DETECTED"
            : ["mfa", "captcha", "reset", "verification"].includes(kind)
              ? "USER_INTERVENTION_REQUIRED"
              : "UNSUPPORTED_PAGE";
export class ApplicationProcessor {
  readonly workflow = new Workflow();
  constructor(
    private adapter: RecruitingAdapter,
    private ui: Interaction,
  ) {}
  async run(input: Profile, options: ProcessorOptions = {}): Promise<State> {
    const profile = profileSchema.parse(input);
    profile.employmentHistory = uniqueRecords(profile.employmentHistory);
    profile.education = uniqueRecords(profile.education);
    const seen = new Map<string, number>();
    const move = (s: State) => {
      this.workflow.transition(s);
      this.ui.log(s);
    };
    try {
      move("PROFILE_LOADING");
      for (let step = 0; step < (options.maxSteps ?? 30); step++) {
        options.signal?.throwIfAborted();
        this.adapter.assertDestination();
        const observation = await this.adapter.observe();
        const count = (seen.get(observation.fingerprint) ?? 0) + 1;
        seen.set(observation.fingerprint, count);
        if (count > 3)
          throw new SafeError(
            "Repeated page state; finish this step manually and restart",
          );
        const state = stateFor(observation.kind);
        // Every observed page controls the transition; authentication is never inferred from a click.
        if (
          this.workflow.state === "USER_INTERVENTION_REQUIRED" &&
          ["application", "profile"].includes(observation.kind)
        )
          move("AUTHENTICATED");
        move(state);
        if (state === "UNSUPPORTED_PAGE") return state;
        if (options.dryRun) {
          await this.adapter.discover();
          this.ui.log("DRY_RUN_NO_MUTATIONS");
          return state;
        }
        if (state === "REVIEW_REQUIRED") return state;
        if (
          [
            "login",
            "registration",
            "verification",
            "mfa",
            "captcha",
            "reset",
          ].includes(observation.kind)
        ) {
          // Populate only known public identity fields; never touch a password or account/consent button.
          if (
            observation.kind === "login" ||
            observation.kind === "registration"
          ) {
            for (const field of await this.adapter.discover()) {
              const match = matchField(field, profile);
              if (
                match.confidence === "high" &&
                match.path?.startsWith("personal.") &&
                match.value !== undefined &&
                !field.value
              )
                await this.adapter.write(field, match.value);
            }
          }
          if (state !== "USER_INTERVENTION_REQUIRED")
            move("USER_INTERVENTION_REQUIRED");
          await this.ui.intervention(observation.kind as InterventionReason);
          continue;
        }
        if (observation.kind === "job") {
          if (!(await this.adapter.advance("job"))) {
            move("USER_INTERVENTION_REQUIRED");
            await this.ui.intervention("navigation");
          }
          continue;
        }
        move("FIELD_DISCOVERY");
        const repeats = await this.adapter.prepareRepeats(profile);
        move("FIELD_POPULATION");
        let needsReview = !repeats;
        for (const field of await this.adapter.discover()) {
          options.signal?.throwIfAborted();
          const match = matchField(field, profile);
          if (field.group && !repeats) {
            needsReview = true;
            continue;
          }
          if (match.confidence === "manual" || match.confidence === "unknown") {
            needsReview = true;
            continue;
          }
          if (field.value || field.checked) continue;
          if (match.value === undefined) {
            needsReview = true;
            continue;
          }
          if (
            match.confidence === "ambiguous" &&
            !(await this.ui.confirmField(field, match.value))
          ) {
            needsReview = true;
            continue;
          }
          await this.adapter.write(field, match.value);
          this.ui.log("FIELD_VERIFIED");
        }
        if (needsReview) {
          move("USER_INTERVENTION_REQUIRED");
          await this.ui.intervention(repeats ? "fields" : "repeating");
          continue;
        }
        move("VALIDATION_REQUIRED");
        if (await this.adapter.validationErrors()) {
          move("USER_INTERVENTION_REQUIRED");
          await this.ui.intervention("validation");
          continue;
        }
        if (
          !(await this.adapter.advance(
            observation.kind as "application" | "profile",
          ))
        ) {
          move("USER_INTERVENTION_REQUIRED");
          await this.ui.intervention("navigation");
        }
      }
      throw new SafeError("Workflow step limit reached");
    } catch (error) {
      move("FAILED");
      if (error instanceof SafeError) throw error;
      throw new SafeError(
        "Processing stopped safely. Check the visible browser and complete unsupported controls manually.",
      );
    }
  }
}
