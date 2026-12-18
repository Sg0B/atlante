import { readFileSync, writeFileSync } from "node:fs";
import { buildPlan } from "./plan";

const USAGE = `Prepara il piano di modifiche DATA-03 (non tocca il database).

Uso:
  node build/server/data03.js --decisions DATA-03-DECISIONS.json --audit atlante-audit-data-qa-01.json [--out piano.json]

Il piano si verifica e si applica con: node build/server/cli.js changes <piano.json|-> [--apply]`;

const args = process.argv.slice(2);
const option = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const decisions = option("--decisions"),
  audit = option("--audit");
if (!decisions || !audit) {
  console.log(USAGE);
  process.exitCode = 1;
} else {
  const plan = buildPlan(
    JSON.parse(readFileSync(decisions, "utf8")),
    JSON.parse(readFileSync(audit, "utf8")),
  );
  const text = JSON.stringify(plan, null, 2) + "\n";
  const out = option("--out");
  if (out) writeFileSync(out, text);
  else process.stdout.write(text);
}
