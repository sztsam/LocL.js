// Exercise the declarations consumed by editors. Run after building the package.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import ts from "typescript";

const file = resolve("test/editor-consumer.mts");
const prelude = `
import { initLocL, defineResources } from "locl-js";
import { createLocLReact } from "locl-js/react";
import { createLocLServer } from "locl-js/server";
const resources = defineResources({
  en: {
    welcome: "Welcome, {name}!",
    dashboard: { title: "Dashboard", note: "{name} has {count} messages" },
    messages: { one: "Message from {sender}", other: "{count} from {sender}" },
    car_one: "One {color} car", car_other: "{count} {color} cars"
  },
  de: { welcome: "Hallo {name}!" }
});
const tr = initLocL({ resources, fallbackLanguage: "en", formatters: { custom: String } });
const scoped = tr.withConfig({ scope: "dashboard" });
const extended = tr.addResources("en", { settings: { profile: "Profile of {name}" } });
const { t } = createLocLReact(tr).useTranslation("dashboard");
const server = createLocLServer(tr).getSyncTranslator("dashboard");
`;
let source = prelude + `
tr.t("welcome", { name: "Samuel" });
scoped.t("note", { name: "Sam", count: 2 });
const title: "Dashboard" = scoped.t("title");
tr.plural("messages", { count: 1, sender: "Sam" });
extended.t("settings.profile", { name: "Sam" });
// @ts-expect-error missing name
tr.t("welcome");
// @ts-expect-error key is outside the scope
scoped.t("welcome", { name: "Samuel" });
// @ts-expect-error invalid formatter
tr.t("welcome", { name: "Samuel" }, { formatter: "unknown" });
// @ts-expect-error count must be numeric
tr.plural("messages", { count: "1", sender: "Sam" });
// @ts-expect-error unknown resource
tr.t("missing");
// @ts-expect-error name still required after extending resources
extended.t("settings.profile");
`;

let version = 0;
const service = ts.createLanguageService({
  ...ts.sys,
  useCaseSensitiveFileNames: () => ts.sys.useCaseSensitiveFileNames,
  getScriptFileNames: () => [file],
  getScriptVersion: path => String(path === file ? version : 0),
  getScriptSnapshot(path) {
    const text = path === file ? source : ts.sys.readFile(path);
    return text === undefined ? undefined : ts.ScriptSnapshot.fromString(text);
  },
  getCompilationSettings: () => ({
    strict: true, skipLibCheck: true, types: ["node"], target: ts.ScriptTarget.ES2021,
    module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext
  }),
  getDefaultLibFileName: ts.getDefaultLibFilePath
});

const errors = [...service.getSyntacticDiagnostics(file), ...service.getSemanticDiagnostics(file)];
assert.deepEqual(errors.map(d => ts.flattenDiagnosticMessageText(d.messageText, "\n")), []);

const checks = [
  ['tr.t("§")', "welcome", "dashboard.note", "messages"],
  ['tr.t("dashboard.§")', "dashboard.title", "dashboard.note"],
  ['tr.t("welcome", { § })', "name"],
  ['tr.t("dashboard.note", { name: "Sam", § })', "count"],
  ['tr.plural("messages", { § })', "count", "sender"],
  ['tr.plural("car", { § })', "count", "color"],
  ['tr.format("text", "§")', "custom", "upper"],
  ['tr.changeLanguage("§")', "de", "en"],
  ['tr.withConfig({ scope: "§" })', "dashboard"],
  ['extended.t("§")', "settings.profile"],
  ['scoped.t("§")', "title", "note"],
  ['t("§")', "title", "note"],
  ['server("§")', "title", "note"]
];
for (const [snippet, ...expected] of checks) {
  source = prelude + snippet.replace("§", "");
  version++;
  const position = prelude.length + snippet.indexOf("§");
  const completions = service.getCompletionsAtPosition(file, position, {});
  const names = completions?.entries.map(e => e.name).sort() ?? [];
  console.log(snippet, names.join(", "));
  for (const name of expected) assert.ok(names.includes(name), `Missing ${name} in ${snippet}`);
}
service.dispose();
