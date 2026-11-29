import type { Page } from "playwright";
import type { PageKind } from "../../core/adapter.js";
import { selectors } from "./selectors.js";
export async function detectPage(page: Page): Promise<PageKind> {
  const text = (await page.locator("body").innerText()).slice(0, 120000);
  const headings = await page.getByRole("heading").allTextContents();
  if (
    /access denied|too many requests|rate limit|you have been blocked/i.test(
      text,
    )
  )
    return "denied";
  if (
    /captcha|verify you are human|security challenge/i.test(text) ||
    (await page.locator('iframe[src*="captcha"]').count())
  )
    return "captcha";
  if (/reset (your )?password|password (has )?expired/i.test(text))
    return "reset";
  if (/verify your email|email verification|check your email/i.test(text))
    return "verification";
  if (
    /multi.factor|authentication code|one.time (code|password)|verification code/i.test(
      text,
    )
  )
    return "mfa";
  if (
    headings.some((h) => selectors.review.test(h.trim())) ||
    (await page.getByRole("button", { name: selectors.finalSubmit }).count())
  )
    return "review";
  if (/register|create (an? )?account|almost there/i.test(headings.join(" ")))
    return "registration";
  if (
    (await page.locator('input[type="password"]').count()) ||
    /sign in|log in|welcome, come on in/i.test(headings.join(" "))
  )
    return "login";
  if (
    /employment history|education history|screening|application|contact information|resume upload/i.test(
      headings.join(" "),
    )
  )
    return "application";
  if (/candidate profile|my profile/i.test(headings.join(" ")))
    return "profile";
  if (
    (await page.getByRole("button", { name: selectors.apply }).count()) ||
    (await page.getByRole("link", { name: selectors.apply }).count())
  )
    return "job";
  return "unsupported";
}
