import { SafeError } from "../security/errors.js";
import { chromium, type BrowserContext } from "playwright";
import { join } from "node:path";
import { access, readFile, readdir, rm } from "node:fs/promises";
import { UrlPolicy } from "../security/url-policy.js";
import { privateDirectory, privateWrite } from "../security/storage.js";
export async function launch(
  policy: UrlPolicy,
  options: { headless?: boolean; persist?: boolean; sessionDir?: string } = {},
) {
  const browser = await chromium.launch({
    headless: options.headless ?? false,
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
  });
  const path = join(
    options.sessionDir ?? "sessions",
    policy.sessionKey + ".json",
  );
  let storageState:
    Awaited<ReturnType<BrowserContext["storageState"]>> | undefined;
  if (options.persist) {
    await privateDirectory(options.sessionDir ?? "sessions");
    try {
      await access(path);
      storageState = JSON.parse(
        await readFile(path, "utf8"),
      ) as typeof storageState;
    } catch {
      /* no session */
    }
  }
  const context = await browser.newContext({
    storageState,
    acceptDownloads: false,
    serviceWorkers: "block",
  });
  let blocked = false;
  let denied = false;
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = request.url();
    // Cross-tenant document requests and data-bearing network calls are blocked.
    if (
      !policy.allows(url) &&
      !(
        new URL(url).origin === policy.origin &&
        ["GET", "HEAD"].includes(request.method()) &&
        !request.isNavigationRequest() &&
        /^\/(?:bundles|Content|Scripts|assets)\//i.test(new URL(url).pathname)
      )
    ) {
      blocked = true;
      await route.abort();
      return;
    }
    await route.continue();
  });
  context.on("response", (r) => {
    if (policy.allows(r.url()) && [403, 429].includes(r.status()))
      denied = true;
  });
  context.on("page", (p) => {
    if (context.pages().length > 1) {
      blocked = true;
      void p.close();
    }
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  return {
    browser,
    context,
    page,
    assertSafe: () => {
      if (blocked || denied)
        throw new SafeError("Blocked destination or access restriction");
      policy.assert(page.url());
    },
    close: async () => {
      try {
        if (options.persist && !blocked && !denied && browser.isConnected())
          await privateWrite(
            path,
            JSON.stringify(await context.storageState()),
          );
      } finally {
        await browser.close();
      }
    },
  };
}
export async function clearSessions(dir = "sessions"): Promise<void> {
  await privateDirectory(dir);
  for (const file of await readdir(dir))
    if (/^[a-f0-9]{64}\.json$/.test(file)) await rm(join(dir, file));
}
