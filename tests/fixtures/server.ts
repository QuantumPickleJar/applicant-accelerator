import { createServer } from "node:http";
const layout = (body: string) =>
  `<!doctype html><html lang="en"><meta charset="utf-8"><title>Fictional recruiting fixture</title><main>${body}</main></html>`;
const input = (label: string, type = "text", value = "") =>
  `<label>${label}<input name="${label.replace(/ /g, "")}" type="${type}" value="${value}"></label>`;
const job = '<h1>Fictional engineer</h1><a href="/ACME/login">Apply now</a>';
const login =
  '<h1>Sign in</h1><form action="/ACME/verify"><label>Email<input type="email" name="email"></label><label>Password<input type="password" name="password"></label><button type="button" onclick="location.href=\'/ACME/verify\'">Sign in</button></form><a href="/ACME/register">Create account</a>';
const repeat = (group: string) =>
  `<fieldset><legend>${group}</legend>${group === "Employment" ? input("Employer") + input("Job title") + input("Start date", "month") + input("End date", "month") + `<label>Description<textarea></textarea></label>` : input("School") + input("Degree") + input("Field of study") + input("Start date", "month") + input("End date", "month")}</fieldset>`;
const add = (group: string) =>
  `<button type="button" onclick="this.before(this.previousElementSibling.cloneNode(true))">Add ${group.toLowerCase()}</button>`;
const pages: Record<string, string> = {
  job,
  final:
    '<h1>Application</h1><form action="/ACME/submitted"><button>Submit application</button><button>Continue</button></form>',

  radio:
    '<h1>Application</h1><fieldset><legend>Willing to relocate</legend><label>Yes<input type="radio" name="relocate" value="yes"></label><label>No<input type="radio" name="relocate" value="no"></label></fieldset><a href="/ACME/review">Next</a>',
  native:
    '<h1>Application</h1><label>Email<input type="email" value="invalid-email"></label><a href="/ACME/review">Next</a>',
  login,
  register: `<h1>Create account</h1><form action="/ACME/verify">${input("First name") + input("Last name") + input("Email", "email") + input("Password", "password")}<label>I agree to privacy terms<input type="checkbox"></label><button type="button" onclick="location.href='/ACME/verify'">Create account</button></form>`,
  verify:
    '<h1>Verify your email</h1><p>Applicant must verify manually.</p><a href="/ACME/contact">I verified my email</a>',
  mfa:
    "<h1>Multi-factor authentication</h1>" +
    input("Authentication code") +
    '<a href="/ACME/contact">Verify manually</a>',
  reset: "<h1>Reset your password</h1>" + input("New password", "password"),
  captcha: "<h1>Verify you are human</h1>",
  contact: `<h1>Application contact information</h1><form action="/ACME/upload">${input("First name") + input("Last name") + input("Email", "email") + input("Phone", "tel") + input("City")}<label>Country<select><option value="">Choose</option><option value="US">United States</option><option>CA</option></select></label><button>Next</button></form>`,
  upload: `<h1>Resume upload</h1><form action="/ACME/history"><label>Resume<input type="file"></label><button type="button" onclick="location.href='/ACME/history'">Next</button></form>`,
  history: `<h1>Employment history</h1>${repeat("Employment")}${add("Employment")}<a href="/ACME/education">Next</a>`,
  education: `<h1>Education history</h1>${repeat("Education")}${add("Education")}<a href="/ACME/screening">Next</a>`,
  screening: `<h1>Application screening</h1>${input("Name") + input("Why this company?")}<label>Desired salary<input></label><fieldset><legend>Voluntary demographics</legend>${input("Veteran status")}</fieldset><label>I certify this application is accurate<input type="checkbox"></label><a href="/ACME/review">Next</a>`,
  validation: `<h1>Application validation</h1>${input("Email", "email")}<div role="alert">Fictional validation failure</div><a href="/ACME/review">Next</a>`,
  review:
    '<h1>Review application</h1><form action="/ACME/submitted"><button>Submit application</button><button>Continue</button></form>',
  submitted: "<h1>Application submitted</h1>",
  expired: login.replace("/ACME/verify", "/ACME/contact"),
  untrusted:
    '<h1>Fictional job</h1><a href="http://127.0.0.1:4173/OTHER/contact">Apply now</a>',
  hostile: `<h1>Application</h1><form action="http://127.0.0.1:4173/OTHER/contact">${input("Email")}<button>Next</button></form>`,
  denied: "<h1>Access denied</h1>",
  unknown: "<h1>Unrecognized layout</h1>",
  preferences: `<h1>Application</h1><label>Willing to relocate<input type="checkbox"></label><label>Available start date<input type="date"></label><label>Professional summary<textarea></textarea></label>`,
};
const server = createServer((req, res) => {
  const path = new URL(req.url ?? "/", "http://127.0.0.1").pathname;
  const key = path.split("/")[2] ?? "job";
  res.writeHead(key === "denied" ? 403 : 200, {
    "content-type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(layout(pages[key] ?? pages.unknown!));
});
server.listen(4173, "127.0.0.1", () =>
  console.log("Fictional portal at http://127.0.0.1:4173/ACME/job"),
);
process.on("SIGTERM", () => server.close());
