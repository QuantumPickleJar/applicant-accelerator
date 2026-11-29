import { SafeError } from "../security/errors.js";
import { readFile, stat } from "node:fs/promises";
import { extname } from "node:path";
export interface Candidate {
  path: string;
  value: string | string[];
  confidence: "candidate";
  source: "resume";
}
export function extractCandidates(text: string): Candidate[] {
  const result: Candidate[] = [];
  const add = (path: string, value: string | string[] | undefined) => {
    if (value && value.length)
      result.push({ path, value, confidence: "candidate", source: "resume" });
  };
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const name = lines[0];
  if (name && /^[\p{L}'’-]+(?: [\p{L}'’-]+){1,3}$/u.test(name)) {
    add("personal.firstName", name.split(" ")[0]);
    add("personal.lastName", name.split(" ").slice(1).join(" "));
  }
  add("personal.email", text.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0]);
  add(
    "personal.phone",
    text.match(
      /(?:\+\d{1,3}[ .-]?)?(?:\(\d{3}\)|\d{3})[ .-]\d{3}[ .-]\d{4}/,
    )?.[0],
  );
  for (const u of text.match(/https?:\/\/[^\s<>]+/g) ?? []) {
    try {
      const url = new URL(u.replace(/[),.;]+$/, ""));
      const host = url.hostname.replace(/^www\./, "");
      add(
        host === "github.com"
          ? "urls.github"
          : host === "linkedin.com"
            ? "urls.linkedin"
            : "urls.portfolio",
        url.href,
      );
    } catch {
      /* malformed URL remains unknown */
    }
  }
  const skills = lines.findIndex((l) => /^skills:?$/i.test(l));
  if (skills >= 0)
    add(
      "skills",
      lines[skills + 1]
        ?.split(/[,;|]/)
        .map((v) => v.trim())
        .filter(Boolean),
    );
  // Layout-dependent sections are displayed verbatim as candidates, never silently structured.
  for (const [heading, path] of [
    ["education", "educationNotes"],
    ["experience|employment(?: history)?|work experience", "employmentNotes"],
  ] as const) {
    const start = lines.findIndex((l) =>
      new RegExp(`^(?:${heading}):?$`, "i").test(l),
    );
    if (start >= 0) {
      const section: string[] = [];
      for (const l of lines.slice(start + 1)) {
        if (
          /^(skills|education|experience|certifications|projects|references):?$/i.test(
            l,
          )
        )
          break;
        section.push(l);
      }
      add(path, section.join("\n"));
    }
  }
  return result;
}
export async function parseResume(path: string): Promise<Candidate[]> {
  if ((await stat(path)).size > 10 * 1024 * 1024)
    throw new SafeError("Resume exceeds 10 MiB limit");
  const buffer = await readFile(path);
  let text: string;
  switch (extname(path).toLowerCase()) {
    case ".txt":
      text = buffer.toString("utf8");
      break;
    case ".docx": {
      const { extractRawText } = await import("mammoth");
      text = (await extractRawText({ buffer })).value;
      break;
    }
    case ".pdf": {
      const { PDFParse } = await import("pdf-parse");
      const parser = new PDFParse({ data: buffer });
      try {
        text = (await parser.getText()).text;
      } finally {
        await parser.destroy();
      }
      break;
    }
    default:
      throw new SafeError("Supported resume formats: PDF, DOCX, TXT");
  }
  return extractCandidates(text);
}
