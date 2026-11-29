import { SafeError } from "./errors.js";
import { mkdir, chmod, writeFile, rename, rm, lstat } from "node:fs/promises";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";
export async function privateDirectory(path: string): Promise<void> {
  await mkdir(path, { recursive: true, mode: 0o700 });
  const stat = await lstat(path);
  if (stat.isSymbolicLink() || !stat.isDirectory())
    throw new SafeError("Unsafe storage directory");
  if (process.platform !== "win32") await chmod(path, 0o700);
}
export async function privateWrite(
  path: string,
  content: string,
): Promise<void> {
  await privateDirectory(dirname(path));
  const tmp = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(tmp, content, { mode: 0o600, flag: "wx" });
    await rename(tmp, path);
  } finally {
    await rm(tmp, { force: true });
  }
}
