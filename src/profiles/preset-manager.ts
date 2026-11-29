import { SafeError } from "../security/errors.js";
import {
  type Profile,
  type Preset,
  profileSchema,
  presetSchema,
} from "./schema.js";
export function effectiveProfile(
  profile: Profile,
  name?: string,
  employer?: string,
): Profile {
  let result = profileSchema.parse(structuredClone(profile));
  for (const override of [
    name ? profile.presets[name] : undefined,
    employer ? profile.employerOverrides[employer] : undefined,
  ]) {
    if (!override) continue;
    result = profileSchema.parse({
      ...result,
      ...override,
      preferences: { ...result.preferences, ...override.preferences },
      answers: { ...result.answers, ...override.answers },
    });
  }
  if (name && !profile.presets[name]) throw new SafeError("Unknown preset");
  return result;
}
export function addPreset(
  profile: Profile,
  name: string,
  preset: Preset,
): Profile {
  return profileSchema.parse({
    ...profile,
    presets: { ...profile.presets, [name]: presetSchema.parse(preset) },
  });
}
