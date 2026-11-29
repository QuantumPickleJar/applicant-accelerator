import { SafeError } from "./errors.js";
import { createHash } from "node:crypto";
const hosts =
  /^(recruiting|recruiting2|recruiting3|recruiting4|recruiting5)\.ultipro\.com$/;
export class UrlPolicy {
  readonly origin: string;
  readonly tenant: string;
  readonly mock: boolean;
  constructor(raw: string, mock = false) {
    const u = new URL(raw);
    this.mock = mock;
    if (
      u.username ||
      u.password ||
      u.hash ||
      (mock
        ? u.protocol !== "http:" || u.hostname !== "127.0.0.1"
        : u.protocol !== "https:" ||
          !hosts.test(u.hostname) ||
          (u.port && u.port !== "443"))
    )
      throw new SafeError("Unsupported destination");
    const tenant = u.pathname.split("/")[1];
    if (
      !tenant ||
      !/^[a-zA-Z0-9_-]+$/.test(tenant) ||
      (!mock && !/^\/[\w-]+\/JobBoard\/[\w-]+(?:\/|$)/i.test(u.pathname))
    )
      throw new SafeError("Employer URL required");
    this.origin = u.origin;
    this.tenant = tenant;
  }
  allows(raw: string): boolean {
    try {
      const u = new URL(raw);
      return (
        !u.username &&
        !u.password &&
        u.origin === this.origin &&
        u.pathname.split("/")[1] === this.tenant &&
        !/%|\\/.test(u.pathname)
      );
    } catch {
      return false;
    }
  }
  assert(raw: string): void {
    if (!this.allows(raw))
      throw new SafeError(
        "Navigation outside the selected employer was blocked",
      );
  }
  get employerKey(): string {
    return `${this.origin}/${this.tenant}`;
  }
  get sessionKey(): string {
    return createHash("sha256").update(this.employerKey).digest("hex");
  }
}
