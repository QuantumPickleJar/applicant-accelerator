// Fallbacks live here. DOM inspection runs only our fixed metadata collector.
export const selectors = {
  finalSubmit:
    /^(submit|submit application|send application|finish application|complete application)$/i,
  controls: "input, textarea, select",
  rows: "fieldset",
  errors:
    '[aria-invalid="true"], [role="alert"], .field-validation-error, .validation-summary-errors',
  review:
    /^(review application|application review|review and submit|review your application)$/i,
  apply: /^(apply|apply now|apply for this job)$/i,
  next: /^(next|save and continue|continue|review application)$/i,
};
