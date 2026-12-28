#!/usr/bin/env node
interface ExtractOptions {
    /** Source directory or directories to scan (default: ["src", "app", "pages", "components"]) */
    src?: string | string[];
    /** File extensions to scan (default: [".ts", ".tsx", ".js", ".jsx", ".vue", ".svelte"]) */
    extensions?: string[];
    /** Locales directory path (default: "locales") */
    localesDir?: string;
    /** Base language code (default: "en") */
    baseLang?: string;
    /** Output file override */
    outputFile?: string;
    /** Output flat keys instead of nested objects (default: false) */
    flat?: boolean;
    /** Sort keys alphabetically (default: true) */
    sort?: boolean;
    /** Default value generator */
    defaultValue?: string | ((key: string) => string);
    /** Dry run without writing to disk */
    dryRun?: boolean;
    /** Cleans unused localization pairs */
    clean?: boolean;
}
interface ExtractResult {
    filesScanned: number;
    keysFound: string[];
    newKeysCount: number;
    totalKeysCount: number;
    outputFile: string;
}
declare function extractKeys(options?: ExtractOptions): ExtractResult;

interface ParamMismatch {
    key: string;
    baseParams: string[];
    targetParams: string[];
}
interface TagMismatch {
    key: string;
    baseTags: string[];
    targetTags: string[];
}
interface CheckOptions {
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
interface CheckLocaleResult {
    missing: string[];
    extraneous: string[];
    empty: string[];
    total: number;
    fixed?: number;
    paramMismatches?: ParamMismatch[];
    tagMismatches?: TagMismatch[];
}
interface CheckResult {
    success: boolean;
    baseLang: string;
    totalBaseKeys: number;
    locales: Record<string, CheckLocaleResult>;
}
declare function checkTranslations(options?: CheckOptions): {
    success: boolean;
    baseLang: string;
    totalBaseKeys: number;
    locales: Record<string, Required<CheckLocaleResult>>;
};

interface CompileOptions {
    /** Locales directory containing JSON files (default: "locales") */
    localesDir?: string;
    /** Output file path (default: "src/locales.compiled.ts") */
    output?: string;
    /** Output format: "ts" | "esm" | "cjs" | "json" (default: "ts") */
    format?: "ts" | "esm" | "cjs" | "json";
}
interface CompileResult {
    outputFile: string;
    localesCount: number;
    keysCount: number;
}
declare function compileTranslations(options?: CompileOptions): CompileResult;

interface StatusOptions {
    localesDir?: string;
    baseLang?: string;
}
interface LocaleStatus {
    total: number;
    translated: number;
    missing: number;
    percentage: number;
}
interface StatusResult {
    baseLang: string;
    totalKeys: number;
    locales: Record<string, LocaleStatus>;
}
declare function getTranslationStatus(options?: StatusOptions): StatusResult;

type TranslationProvider = "deepl" | "openai" | "google" | "ollama" | "custom";
interface TranslateOptions {
    /** Target language code or list of language codes (e.g. "es", ["es", "de"]) */
    target: string | string[];
    /** Locales directory path (default: "locales") */
    localesDir?: string;
    /** Base language filename without extension (default: "en") */
    baseLang?: string;
    /** Translation provider service (default: "deepl") */
    provider?: TranslationProvider;
    /** Provider API key (defaults to environment variables) */
    apiKey?: string;
    /** Model name override (for OpenAI or Ollama) */
    model?: string;
    /** Ollama host URL (default: "http://localhost:11434") */
    ollamaHost?: string;
    /** Custom async translation function */
    customTranslator?: (texts: string[], from: string, to: string) => Promise<string[]>;
    /** Re-translate all keys even if already translated (default: false) */
    force?: boolean;
    /** Dry run without writing changes to disk */
    dryRun?: boolean;
    /** Maximum number of strings to send in a single batch request (default: 50) */
    batchSize?: number;
}
interface TranslateLocaleReport {
    translated: number;
    skipped: number;
    total: number;
    file: string;
}
interface TranslateResult {
    success: boolean;
    provider: string;
    baseLang: string;
    locales: Record<string, TranslateLocaleReport>;
}
declare function maskTokens(text: string): {
    masked: string;
    tokens: string[];
};
declare function unmaskTokens(text: string, tokens: string[]): string;
declare function translateBatchWithProvider(texts: string[], from: string, to: string, options: TranslateOptions): Promise<string[]>;
declare function translateTranslations(options: TranslateOptions): Promise<TranslateResult>;

declare function runCli(argv?: string[]): Promise<number>;

export { type CheckOptions, type CheckResult, type CompileOptions, type CompileResult, type ExtractOptions, type ExtractResult, type StatusOptions, type StatusResult, type TranslateOptions, type TranslateResult, checkTranslations, compileTranslations, extractKeys, getTranslationStatus, maskTokens, runCli, translateBatchWithProvider, translateTranslations, unmaskTokens };
