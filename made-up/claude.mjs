#!/usr/bin/env node
// Stands in for the claude program in tests. The files in the account's folder say how it behaves:
//   limit    every call answers that the account is at its limit
//   haiku    another model took part
//   hold     so many calls go on, and all later ones wait until the file is gone
//   wrong    the first answer for each game is refused, and its correction is fine
//   invents  every answer names a choice that the list lacks
//   week     how much of the week's limit is used, from 0 to 1, or "hidden"
//   stubborn the answers for the game with this number are always refused
import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";

const account = process.env.CLAUDE_CONFIG_DIR;
const read = (name) => (existsSync(join(account, name)) ? readFileSync(join(account, name), "utf8").trim() : null);
const option = (name) => process.argv[process.argv.indexOf(name) + 1];
let prompt = "";
for await (const part of process.stdin.setEncoding("utf8")) prompt += part;
const facts = JSON.parse(prompt.split("\n").find((line) => line.startsWith("{")));
const isCorrection = prompt.includes("This answer was refused:");
const calls = join(account, "calls.jsonl");
const id = randomUUID();
appendFileSync(calls, `${JSON.stringify({ id, game: facts.game, model: option("--model"), effort: option("--effort"), isCorrection, prompt, variables: Object.keys(process.env) })}\n`);

const say = (event) => console.log(JSON.stringify(event));
if (read("limit") !== null) {
  say({ type: "result", subtype: "success", is_error: true, api_error_status: 429, result: "You've hit your weekly limit · resets 3am (Europe/Berlin)", modelUsage: {} });
  process.exit(1);
}
// The place of its own line. Others may have written theirs since, and with all lines counted two calls could have the same number.
const number = readFileSync(calls, "utf8").split("\n").findIndex((line) => line.includes(id)) + 1;
while (number > Number(read("hold") ?? Infinity)) await setTimeout(20);
const isWrong = read("stubborn") === String(facts.game) || (read("wrong") !== null && !isCorrection);
const answer = { game: facts.game, version: "0.0.1-made-up", knows: "well", scores: { creatures: isWrong ? { dragons: 5 } : { birds: 5 } }, ...(read("invents") === null ? {} : { choices: { weather: { seasons: ["monsoon"] } } }) };
const week = read("week") ?? "0.4";
say({ type: "rate_limit_event", rate_limit_info: { status: "allowed", isUsingOverage: false, unifiedWindows: week === "hidden" ? {} : { seven_day: { utilization: Number(week) } } } });
say({
  type: "result", subtype: "success", is_error: false, result: `Here it is:\n${JSON.stringify(answer)}`, usage: { output_tokens: 100 }, total_cost_usd: 0.01,
  modelUsage: { "claude-opus-5-6": {}, ...(read("haiku") === null ? {} : { "claude-haiku-5-5": {} }) },
});
