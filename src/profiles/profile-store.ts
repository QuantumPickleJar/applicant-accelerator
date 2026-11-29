import { SafeError } from "../security/errors.js";
import { readFile } from "node:fs/promises";
import { profileSchema, type Profile } from "./schema.js";
import { privateWrite } from "../security/storage.js";
export async function loadProfile(path: string): Promise<Profile> {
  try {
    return profileSchema.parse(JSON.parse(await readFile(path, "utf8")));
  } catch {
    throw new SafeError(
      "Profile could not be read or failed validation. Check schemaVersion and field types locally.",
    );
  }
}
export async function saveProfile(
  path: string,
  profile: Profile,
): Promise<void> {
  await privateWrite(
    path,
    JSON.stringify(profileSchema.parse(profile), null, 2) + "\n",
  );
}
