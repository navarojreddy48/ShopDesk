// Bind the year four times. Imported records run from their own year through the last year they were carried into.
export const inYear="COALESCE(json_extract(m.snapshot,'$.period'),?)<=? AND COALESCE(json_extract(m.snapshot,'$.through'),json_extract(m.snapshot,'$.period'),?)>=?"
