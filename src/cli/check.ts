import fs from "node:fs";
import path from "node:path";
import { flattenDictionary, unflattenDictionary } from "../index.js";
import { compileTemplate } from "../template.js";

export interface ParamMismatch {
  key: string;
  baseParams: string[];
  targetParams: string[];
}
export interface TagMismatch {
  key: string;
  baseTags: string[];
  targetTags: string[];
}

export interface CheckOptions {
  /** Locales directory path (default: "locales") */
  localesDir?: string;
  /** Base language filename without extension (default: "en") */
  baseLang?: string;
  /** Automatically add missing keys from base language into target languages */
  fix?: boolean;
  /** Fail on any extraneous keys in secondary files */
  strict?: boolean;
  /** Fail if translation parameters or tags mismatch between base and target */
  lintParams?: boolean;
}

export interface CheckLocaleResult {
  missing: string[];
  extraneous: string[];
  empty: string[];
  total: number;
  fixed?: number;
  paramMismatches?: ParamMismatch[];
  tagMismatches?: TagMismatch[];
}

export interface CheckResult {
  success: boolean;
  baseLang: string;
  totalBaseKeys: number;
  locales: Record<string, CheckLocaleResult>;
}

function extractTemplateTokens(value: unknown): string[] {
  if (typeof value !== "string") { return []; }
  const names = new Set<string>();
  const pending = [value];
  while (pending.length) {
    for (const chunk of compileTemplate(pending.pop()!)) {
      if (chunk.type === "var") {
        names.add(chunk.name.split(",", 1)[0].trim());
      } else if (chunk.type === "select" || chunk.type === "plural") {
        names.add(chunk.field);
        for (const text of Object.values(chunk.cases)) {
          if (text.includes("{")) { pending.push(text); }
        }
      }
    }
  }
  return Array.from(names).sort();
}
function extractXmlTags(str: any): string[] {
  if (typeof str !== "string") { return []; }
  const matches = str.match(/<\/?[a-zA-Z0-9_-]+(?:\s+[^>]*)?\/?>/g);
  if (!matches) { return []; }
  return Array.from(new Set(matches.map((t) => t.replace(/\s+[^>]*\/?/, "").replace(/[<>/]/g, "")))).sort();
}

export function passesCheck(info: Required<CheckLocaleResult>, options: CheckOptions): boolean {
  if (info.missing.length) { return false; }
  if (options.strict && (info.extraneous.length || info.empty.length)) { return false; }
  if (options.lintParams && (info.paramMismatches.length || info.tagMismatches.length)) { return false; }
  return true;
}

export function checkTranslations(options: CheckOptions = {}) {
  const localesDir = options.localesDir ?? "locales";
  const baseLang = options.baseLang ?? "en";
  const basePath = path.join(localesDir, `${baseLang}.json`);

  if (!fs.existsSync(basePath)) {
    throw new Error(`[LocL/check] Base language file not found: "${basePath}"`);
  }

  const baseContent = JSON.parse(fs.readFileSync(basePath, "utf8"));
  const flatBase = flattenDictionary(baseContent);
  const baseKeys = Object.keys(flatBase);

  const entries = fs.readdirSync(localesDir).filter((f) => {
    if (!f.endsWith(".json")) { return false; }
    if (f === `${baseLang}.json`) { return false; }
    if (f.startsWith(".") || f.includes(".compiled.")) { return false; }
    return true;
  });
  const locales: Record<string, Required<CheckLocaleResult>> = {};
  const baseEntries = baseKeys.map(key => ({
    key,
    baseParams: extractTemplateTokens(flatBase[key]),
    baseTags: extractXmlTags(flatBase[key])
  }));

  for (const file of entries) {
    const lang = file.replace(/\.json$/, "");
    const targetPath = path.join(localesDir, file);
    const targetContent = JSON.parse(fs.readFileSync(targetPath, "utf8"));
    const flatTarget = flattenDictionary(targetContent);

    const missing = baseKeys.filter((k) => flatTarget[k] === undefined);
    const extraneous = Object.keys(flatTarget).filter((k) => flatBase[k] === undefined);
    const empty = Object.keys(flatTarget).filter((k) => flatTarget[k] === "");

    let fixedCount = 0;
    if (options.fix && missing.length > 0) {
      for (const k of missing) {
        flatTarget[k] = flatBase[k];
      }
      const isTargetOriginallyNested = Object.values(targetContent).some(
        (v) => v && typeof v === "object" && !Array.isArray(v) && !Object.keys(v).every(
          (k) => ["zero", "one", "two", "few", "many", "other"].includes(k) || k.startsWith("=") || k === "ordinal"
        )
      );

      const fixedOutput = isTargetOriginallyNested ? unflattenDictionary(flatTarget) : flatTarget;
      fs.writeFileSync(targetPath, JSON.stringify(fixedOutput, null, 2) + "\n", "utf8");
      fixedCount = missing.length;
    }
    
    const paramMismatches: ParamMismatch[] = [];
    const tagMismatches: TagMismatch[] = [];

    for (const { key: k, baseParams, baseTags } of baseEntries) {
      const targetParams = extractTemplateTokens(flatTarget[k]);
      if (baseParams.join(",") !== targetParams.join(",")) {
        paramMismatches.push({ key: k, baseParams, targetParams });
      }

      const targetTags = extractXmlTags(flatTarget[k]);
      if (baseTags.join(",") !== targetTags.join(",")) {
        tagMismatches.push({ key: k, baseTags, targetTags });
      }
    }

    locales[lang] = {
      missing: options.fix ? [] : missing,
      extraneous,
      empty,
      total: Object.keys(flatTarget).length,
      fixed: fixedCount,
      paramMismatches,
      tagMismatches
    };
  }

  return {
    success: Object.values(locales).every(info => passesCheck(info, options)),
    baseLang,
    totalBaseKeys: baseKeys.length,
    locales
  } satisfies CheckResult;
}
