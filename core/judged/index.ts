/** Lists of what judges find good answers, and how close the recommendations come to them. docs/judged.md says how it is used. */
export { answer, LOOKED_AT, slugsOf } from "./answers.ts";
export { extractDatabase, loadExtract, writeExtract } from "./extract.ts";
export { agreement, type Judgement, KINDS, type Kind, type Question, readJudgements, readQuestions, settled, SURFACES, type Surface, surfaceOf, writeJudgements } from "./lists.ts";
export { measure, type Measured, ofKind, total, type Total } from "./measure.ts";
export { findNamed, names, pool } from "./pool.ts";
export { onSurface, report, tell } from "./report.ts";
export { readSaved, save, type Saved } from "./saved.ts";
export { disputed, NAMING_TASK, type Open, readAnswers, readNamed, takeAnswers, TASK, THIRD, writeQuestions, writeSheets } from "./sheets.ts";
