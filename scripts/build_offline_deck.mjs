// Builds public/assets/js/ai_offline.js from the shared deck (single source of truth for server + client).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const deck = JSON.parse(readFileSync(join(root, "functions/_lib/offline_deck.json"), "utf8"));
const tpl = readFileSync(join(root, "scripts/ai_offline.template.js"), "utf8");
const out = tpl.replace("/*__DECK__*/null", () => JSON.stringify(deck));
writeFileSync(join(root, "public/assets/js/ai_offline.js"), out);
console.log("ai_offline.js built:", out.length, "bytes");
