# Profile contract

`schemaVersion: 1` is the only accepted version. Unknown nested keys are rejected rather than silently discarded. There is no automatic migration yet. All optional applicant facts are represented by `null` or empty arrays. Do not use made-up values to pass validation.

The schema in `src/profiles/schema.ts` is authoritative. Categories include contact information, mailing address, summary, history, education, certifications/licenses, skills, references, professional URLs, work authorization, sponsorship, relocation, salary, availability, schedule/employment type, document paths, approved recurring answers, named presets and employer overrides.

Preset and employer overrides can change summary, skills, document paths, answers and preference subsets. Contact and histories are shared. Resolution order is base → named preset → exact employer key. Skills replace rather than concatenate. Preferences and answers shallow-merge. Missing override keys inherit; explicit null clears. Multiple presets are selected with `--preset`.

Example override (fictional):

```json
{
  "https://recruiting.ultipro.com/ACME": {
    "resumePath": "../resumes/example.pdf",
    "preferences": { "desiredSalary": null },
    "answers": { "Why this company?": "An applicant-reviewed answer." }
  }
}
```

Recurring answers always require field-level confirmation/manual browser work. Demographic, criminal, credential, consent and attestation fields remain manual even if an answer exists. References and licenses are stored for reuse but their portal entry is currently manual. Generic free-text answers cannot be perfectly scanned for secrets: never paste credentials into them.

The wizard covers the common categories. Use a trusted text editor for the remaining JSON categories, then run `profile validate`. Imports show extracted history/education section notes but leave record structuring to the applicant. Import review does not silently turn résumé claims into verified application answers. The profile itself is the applicant-reviewed source of truth.
