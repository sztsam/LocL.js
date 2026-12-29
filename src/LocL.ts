import {
  ScopeType, Formatter, Language, EffectiveFormatters, FormatOptions, InterpolationOptions,
  NestedKeyOf, NestedKeyOfObj, PathValue, TranslationObjectFor, PluralKeys, DeepMergeResources, 
  TagInterpolationOptions, PluralParamsFor, TArgs, TResult, Subscriber, Unsubscribe, ResourceLoader,
  PseudoLocalizationOptions, Direction, LocaleMetadata, TemplateChunk
} from "./types.js";
import { compileTemplate } from "./template.js";
import { type DefaultFormatters, defaultFormatters } from "./formatters.js";

const PSEUDO_ACCENT_MAP: Record<string, string> = {
  a: "á", b: "ḅ", c: "ç", d: "đ", e: "é", f: "ƒ", g: "ğ", h: "ḩ", i: "í",
  j: "ĵ", k: "ķ", l: "ļ", m: "ɱ", n: "ñ", o: "ö", p: "þ", q: "ǫ", r: "ŕ",
  s: "š", t: "ţ", u: "ú", v: "ṽ", w: "ŵ", x: "ẋ", y: "ý", z: "ž",
  A: "Á", B: "Ḅ", C: "Ç", D: "Ð", E: "É", F: "Ƒ", G: "Ğ", H: "Ḩ", I: "Í",
  J: "Ĵ", K: "Ķ", L: "Ļ", M: "Ṃ", N: "Ñ", O: "Ö", P: "Þ", Q: "Ǫ", R: "Ŕ",
  S: "Š", T: "Ţ", U: "Ú", V: "Ṽ", W: "Ŵ", X: "Ẋ", Y: "Ý", Z: "Ž"
};
const RTL_SCRIPT_SUBTAGS = new Set([
  "arab", "hebr", "syrc", "samr", "mand", "thaa", "mend", "nkoo", "adlm", "rohg", "yezi"
]);
const RTL_PRIMARY_LANGUAGES = new Set([
  "ar", "arc", "bcc", "bqi", "ckb", "dv", "fa", "glk", "he", "iw", "khw", "ks", "ku", "mzn", "pnb", "ps", "sd", "ug", "ur", "yi", "ji"
]);

const MAX_TEMPLATE_CACHE = 1000;
const MAX_SCOPE_CACHE = 500;
const MAX_KEY_PLANS = 1000;
const PLURAL_CATEGORIES = ["zero", "one", "two", "few", "many", "other"] as const;
const NO_SUFFIX = Symbol();
const MISSING_PLURAL = Symbol();
const PLURAL_SUFFIX = /_(?:zero|one|two|few|many|other)$/;

interface PathStep {
  key: string;
  first: string;
  unsafe: boolean;
  prefixes?: string[];
  next?: PathStep;
  suffixKeys?: string[];
  exact?: string;
  exactKey?: string;
}

interface KeyPlan {
  path: PathStep;
  suffixes?: Record<string, PathStep>;
  isSuffix?: boolean;
}

interface LookupCache {
  chain?: string[];
  scopeKeys?: Map<string, string>;
}

function trimCache(cache: Map<string, unknown>, limit: number) {
  if (cache.size < limit) { return; }
  let remaining = limit / 5;
  for (const key of cache.keys()) {
    cache.delete(key);
    if (--remaining === 0) { break; }
  }
}

/**
 * Configuration for the LocL instance.
 * @template T - The type of the resources object.
 * @template Fallback - The fallback language.
 * @template F - The type of the custom formatters.
 */
export interface LocLConfig<T extends Record<string, any>, Fallback extends keyof T & string, F extends Record<string, Formatter> = {}> {
  /** An object containing all language translations. */
  resources: T;
  /** The initial language to use. */
  language?: (keyof T & string) | string;
  /** The default language to use if a translation is missing. */
  fallbackLanguage: Fallback;
  /** Narrows the translation object to a specific scope(s) (e.g., "common"). */
  scope?: ScopeType<T, Fallback>;
  /** A map of custom formatting functions. */
  formatters?: F;
  /** Whether to include the built-in formatters. Defaults to `true`. */
  useDefaultFormatters?: boolean;
  /** Enables warnings for missing keys and scopes. Defaults to `false`. */
  devMode?: boolean;
  /** Enables caching of scopes, proxies, and compiled templates. Defaults to `true`. */
  useCache?: boolean;
  /** Default async loader function for lazy loading namespaces */
  loader?: ResourceLoader;
  /** Built-in Pseudo-Localization for enterprise layout & QA testing */
  pseudoLocalization?: boolean | PseudoLocalizationOptions;
  /** Automatically syncs document.documentElement dir and lang attributes in browser environments. Defaults to `true`. */
  autoSyncDocument?: boolean;
  /** When false, disables recursive template-literal parsing for large dictionaries to maximize tsc performance */
  strictParams?: boolean;
  /** Optional telemetry hook triggered when a key cannot be found */
  onMissingKey?: (key: string, language: string, fallbackChain: string[]) => void;
}

/**
 * The main class for handling translations.
 * It provides methods for translating keys, handling plurals, and formatting values.
 * @template T - The type of the resources object.
 * @template Fallback - The fallback language.
 * @template S - The type of the scope.
 * @template F - The type of the custom formatters.
 * @template UseDefaultFormatter - Whether to use the default formatters.
 */
export class LocL<
  T extends Record<string, any>,
  Fallback extends keyof T & string,
  S extends ScopeType<T, Fallback> = undefined,
  F extends Record<string, Formatter> = {},
  UseDefaultFormatter extends boolean = true,
  StrictParams extends boolean = true
> {
  private readonly rootInstance: LocL<T, Fallback, any, F, UseDefaultFormatter, StrictParams> = this;
  private readonly pinnedLanguage?: Language<T>;
  private config: LocLConfig<T, Fallback, F>;
  private resources: T & Record<string, any>;
  private language: Language<T>;
  private fallbackLanguage: Language<T>;
  private scope?: S;
  private formatters: EffectiveFormatters<F, UseDefaultFormatter>;
  private cache: Map<string, object | LocL<T, Fallback, any, any, any, any> | undefined> = new Map();
  private readonly lookupCache: LookupCache = {};
  private keyPlans?: Map<string, KeyPlan>;
  private templateCache: Map<string, TemplateChunk[]> = new Map();
  private proxyCache?: WeakMap<object, any>;
  private pluralRulesCache?: Map<string, { rules: Intl.PluralRules; small: string[] }>;
  private dateTimeFormatCache?: Map<string, Intl.DateTimeFormat>;
  private numberFormatCache?: Map<string, { format: Intl.NumberFormat; small: string[] }>;
  private subscribers: Set<Subscriber<T>> = new Set();
  private loader?: ResourceLoader;
  private loadedNamespaces?: Set<string>;
  private loadedLanguages?: Set<string>;
  private loadingPromises?: Map<string, Promise<void>>;
  private version: number = 0;
  private pseudoOptions?: PseudoLocalizationOptions;

  /**
   * Creates a new LocL instance.
   * @param config - The configuration object.
   */
  constructor(config: LocLConfig<T, Fallback, F> & { fallbackLanguage: Fallback; formatters?: F; useDefaultFormatters?: UseDefaultFormatter; scope?: S; strictParams?: StrictParams }) {
    if (!config.resources) { throw new Error("[LocL] `resources` is required"); }
    if (!config.fallbackLanguage) { throw new Error("[LocL] `fallbackLanguage` is required"); }
    this.config = {
      useDefaultFormatters: true as UseDefaultFormatter,
      devMode: false,
      useCache: true,
      autoSyncDocument: true,
      ...config
    };
    this.resources = { ...config.resources } as const;
    this.fallbackLanguage = config.fallbackLanguage;
    this.language = this.validateSupportedLanguage(config.language) ?? config.fallbackLanguage;
    this.scope = config.scope as S;
    this.loader = config.loader;
    config.pseudoLocalization && this.setPseudoLocalization(config.pseudoLocalization);
    this.formatters = (this.config.useDefaultFormatters
      ? { ...(defaultFormatters as DefaultFormatters), ...(config.formatters ?? {}) }
      : { ...(config.formatters ?? {}) }) as EffectiveFormatters<F, UseDefaultFormatter>;

    this.syncBrowserDocumentAttributes();
  }

  /**
   * Creates a new proxy translator instance with a different configuration.
   * This is a lightweight way to create a translator with a different scope or language
   * without creating a completely new instance.
   * @param config - The configuration object.
   * @param {N} [config.scope] - The scope to load translations from.
   * @param {Language<T>} [config.language] - The language to use.
   * @returns A new proxy `LocL` instance.
   */
  public withConfig<N extends ScopeType<T, Fallback> = S>(config: { scope?: N, language?: Language<T> }): LocL<T, Fallback, N, F, UseDefaultFormatter, StrictParams> {
    const root = this.rootInstance;
    const pinnedLanguage = config.language ?? this.pinnedLanguage;
    const requestedScope = config.scope ?? this.scope;
    const cacheKey = !root.config.useCache ? undefined
      : requestedScope === undefined && pinnedLanguage !== undefined
        ? "pinned::" + pinnedLanguage
        : `proxy::${JSON.stringify([pinnedLanguage, requestedScope])}`;
    const cached = cacheKey && root.cache.get(cacheKey);
    if (cached) {
      return cached as LocL<T, Fallback, N, F, UseDefaultFormatter, StrictParams>;
    }
    const scope = Array.isArray(requestedScope) ? requestedScope.slice() : requestedScope;
    const lookupCache: LookupCache = {};
    let view: typeof root | undefined;
    const result = new Proxy(root, {
      get(target, prop, receiver) {
        if (prop === "translationView") {
          if (!lookupCache.chain) { return receiver; }
          if (!view) {
            if (scope) { lookupCache.scopeKeys = new Map(); }
            view = Object.create(root, {
              scope: { value: scope },
              lookupCache: { value: lookupCache },
              ...(pinnedLanguage === undefined ? {} : { language: { value: pinnedLanguage } })
            });
          }
          return view;
        }
        if (prop === "lookupCache") { return lookupCache; }
        if (prop === "pinnedLanguage") { return pinnedLanguage; }
        if (prop === "language") { return pinnedLanguage ?? target.language; }
        if (prop === "scope") { return scope; }
        if (prop === "getLanguage") {
          return () => pinnedLanguage ?? target.language;
        }
        if (prop === "getDirection") {
          return (lang?: string) => target.getDirection(lang ?? pinnedLanguage ?? target.language);
        }
        if (prop === "isRTL") {
          return (lang?: string) => target.isRTL(lang ?? pinnedLanguage ?? target.language);
        }
        if (prop === "getMetadata") {
          return (lang?: string) => target.getMetadata(lang ?? pinnedLanguage ?? target.language);
        }
        if (prop === "subscribe" && pinnedLanguage !== undefined) {
          return (listener: Subscriber<T>) => {
            try {
              listener(pinnedLanguage, pinnedLanguage, target.getMetadata(pinnedLanguage));
            }
            catch (err) {
              console.error("[LocL] Error in subscriber:", err);
            }
            return () => { };
          };
        }
        return Reflect.get(target, prop, receiver);
      }
    }) as unknown as LocL<T, Fallback, N, F, UseDefaultFormatter, StrictParams>;

    if (cacheKey) {
      trimCache(root.cache, MAX_SCOPE_CACHE);
      root.cache.set(cacheKey, result);
    }

    return result;
  }

  /**
   * Creates a new `LocL` instance with a different language or scope.
   * @param language - The language to use for the new instance. Defaults to the current language.
   * @param scope - The scope to use for the new instance.
   * @returns A new `LocL` instance.
   */
  public clone<N extends ScopeType<T, Fallback> = undefined>(language: Language<T> = this.language, scope?: N): LocL<T, Fallback, N, F, UseDefaultFormatter, StrictParams> {
    return new LocL({
      ...this.config,
      resources: this.resources as T,
      language: language as any,
      scope: scope as any,
    }) as any;
  }

  /**
   * Subscribes a listener to language changes.
   * Conforms to the standard reactive store contract (e.g. Svelte stores).
   * Calls the listener immediately with the current language and returns an unsubscribe function.
   * @param listener - The subscriber callback function.
   * @returns An unsubscribe function.
   */
  public subscribe(listener: Subscriber<T>): Unsubscribe {
    this.subscribers.add(listener);
    try {
      listener(this.language, this.language, this.getMetadata());
    }
    catch (err) {
      console.error("[LocL] Error in initial subscriber call:", err);
    }
    return () => {
      this.subscribers.delete(listener);
    };
  }

  /**
   * Gets the current active language.
   */
  public getLanguage(): Language<T> {
    return this.language;
  }
  public getVersion(): number {
    return this.version;
  }
  public getDirection(lang: string = this.language): Direction {
    if (!lang) { return "ltr"; }
    try {
      const locale = new Intl.Locale(lang);
      const info = typeof (locale as any).getTextInfo === "function"
        ? (locale as any).getTextInfo()
        : (locale as any).textInfo;
      if (info && (info.direction === "rtl" || info.direction === "ltr")) {
        return info.direction;
      }
    } catch { }

    const normalized = lang.toLowerCase().replace(/_/g, "-");
    const parts = normalized.split("-");
    const primary = parts[0];

    const script = parts.find((p) => p.length === 4);
    if (script) {
      return RTL_SCRIPT_SUBTAGS.has(script) ? "rtl" : "ltr";
    }
    return RTL_PRIMARY_LANGUAGES.has(primary) ? "rtl" : "ltr";
  }
  public isRTL(lang: string = this.language): boolean {
    return this.getDirection(lang) === "rtl";
  }
  public getMetadata(lang: string = this.language): LocaleMetadata {
    const dir = this.getDirection(lang);
    return {
      language: lang,
      direction: dir,
      isRTL: dir === "rtl"
    };
  }

  /**
   * Generates a BCP 47 hierarchical fallback chain:
   * e.g. "de-AT-Vienna" -> ["de-AT-Vienna", "de-AT", "de", "en"]
   */
  public getFallbackChain(lang: string = this.language): string[] {
    const chain: string[] = [];
    let current = lang;

    while (current) {
      chain.push(current);
      const lastSeparator = Math.max(current.lastIndexOf("-"), current.lastIndexOf("_"));
      if (lastSeparator === -1) { break; }
      current = current.slice(0, lastSeparator);
    }

    if (!chain.includes(this.fallbackLanguage)) {
      chain.push(this.fallbackLanguage);
    }
    return chain;
  }

  /**
   * Checks if an entire language or specific namespace is loaded.
   */
  public isLoaded(lang: string = this.language, namespace?: string): boolean {
    if (namespace) {
      const key = `${lang}::${namespace}`;
      if (this.loadedNamespaces?.has(key)) { return true; }
      const langObj = this.resources[lang];
      if (langObj && typeof langObj === "object") {
        return namespace.split(".").reduce((acc, k) => acc?.[k], langObj) !== undefined;
      }
      return false;
    }
    return this.loadedLanguages?.has(lang) || Object.keys(this.resources[lang] ?? {}).length > 0;
  }
  /**
   * Loads a full language file (e.g. `de.json`) or a namespace (e.g. `de/dashboard.json`).
   * Supports both monolithic files and modular namespaces.
   */
  public async load(lang: string = this.language, namespace?: string, loader: ResourceLoader | undefined = this.loader): Promise<void> {
    if (this.isLoaded(lang, namespace)) { return; }

    const key = namespace ? `${lang}::${namespace}` : `${lang}::*`;
    const loading = this.loadingPromises ??= new Map();
    const existing = loading.get(key);
    if (existing) { return existing; }

    if (!loader) {
      throw new Error(`[LocL] No loader configured to load translations for "${lang}"${namespace ? ` ("${namespace}")` : ""}.`);
    }

    const loadPromise = (async () => {
      const raw = await loader(lang, namespace);
      const bundle = await this.resolveRawBundle(raw, namespace);

      if (namespace) {
        // Namespaced file: nest under namespace path
        const nested: Record<string, any> = {};
        namespace.split(".").reduce((acc, k, i, arr) => {
          acc[k] = (i === arr.length - 1) ? bundle : {};
          return acc[k];
        }, nested);
        this.addResources(lang, nested);
        (this.loadedNamespaces ??= new Set()).add(key);
      }
      else {
        // Monolithic language file: merge directly at root of language!
        this.addResources(lang, bundle);
        (this.loadedLanguages ??= new Set()).add(lang);
      }
    })();

    loading.set(key, loadPromise);
    const settled = () => {
      if (loading.get(key) === loadPromise) {
        loading.delete(key);
      }
    };
    loadPromise.then(settled, settled);
    return loadPromise;
  }
  public loadLanguage(lang: string, loader?: ResourceLoader): Promise<void> {
    return this.load(lang, undefined, loader);
  }
  public loadNamespace(namespace: string, lang: string = this.language, loader?: ResourceLoader): Promise<void> {
    return this.load(lang, namespace, loader);
  }

  /**
   * Adds or overrides a single translation key at runtime.
   * @param lang - Target language code.
   * @param key - Dotted path key.
   * @param value - The translation value.
   */
  public addResource(lang: Language<T> | string, key: string, value: any): void {
    if (typeof lang !== "string" || typeof key !== "string" || this.isUnsafeObjectKey(lang)) {
      return;
    }
    if (!Object.prototype.hasOwnProperty.call(this.resources, lang) || !this.resources[lang] || typeof this.resources[lang] !== "object") {
      this.resources[lang] = Object.create(null);
    }

    const keys = key.split(".");
    let current = this.resources[lang];

    for (let i = 0; i < keys.length - 1; i++) {
      const k = keys[i];
      if (this.isUnsafeObjectKey(k)) { return; }
      if (!Object.prototype.hasOwnProperty.call(current, k) || typeof current[k] !== "object" || current[k] === null) {
        current[k] = Object.create(null);
      }
      current = current[k];
    }

    const lastKey = keys[keys.length - 1];
    if (this.isUnsafeObjectKey(lastKey)) { return; }

    current[lastKey] = value;
    this.invalidateCacheForLanguage(lang);
    this.version++;
    this.notifySubscribers();
  }

  /**
   * Deeply merges a resource bundle into the specified language at runtime.
   * @param lang - Target language code.
   * @param bundle - Object of translations to merge.
   * @returns DeepMergedResource LocL type
   */
  public addResources<const L extends Language<T> | string, const B extends Record<string, any>>(lang: L, bundle: B): LocL<DeepMergeResources<T, L, B>, Fallback, S, F, UseDefaultFormatter, StrictParams> {
    if (typeof lang !== "string" || this.isUnsafeObjectKey(lang)) {
      return this as any;
    }
    if (!Object.prototype.hasOwnProperty.call(this.resources, lang) || !this.resources[lang] || typeof this.resources[lang] !== "object") {
      this.resources[lang] = Object.create(null);
    }

    const deepMerge = (target: any, source: any) => {
      for (const k of Object.keys(source)) {
        if (this.isUnsafeObjectKey(k)) { continue; }
        if (source[k] && typeof source[k] === "object" && !Array.isArray(source[k])) {
          if (!Object.prototype.hasOwnProperty.call(target, k) || !target[k] || typeof target[k] !== "object") {
            target[k] = Object.create(null);
          }
          deepMerge(target[k], source[k]);
        }
        else {
          target[k] = source[k];
        }
      }
    };
    deepMerge(this.resources[lang], bundle);
    this.invalidateCacheForLanguage(lang);
    this.version++;
    this.notifySubscribers();
    return this as any;
  }

  /**
   * Changes the current language of the translator.
   * @param lang - The new language to set.
   */
  public changeLanguage(lang: Language<T>) {
    const validated = this.validateSupportedLanguage(lang);
    if (validated && validated !== this.language) {
      const prev = this.language;
      this.language = validated;
      this.version++;
      this.syncBrowserDocumentAttributes();
      const meta = this.getMetadata(this.language);
      for (const sub of this.subscribers) {
        try {
          sub(this.language, prev, meta);
        }
        catch (err) {
          console.error("[LocL] Error in subscriber:", err);
        }
      }
    }
  }

  /**
   * Translates a key.
   * If no key is provided, it returns the entire translation object for the current scope.
   * @param key - The key to translate.
   * @param values - An object with values to interpolate into the translation.
   * @param format - An object with formatting options.
   * @returns The translated and formatted string, or the translation object.
   */
  public t<K extends (NestedKeyOf<TranslationObjectFor<S, T, Fallback>> | PluralKeys<S, T, Fallback>) & string>(
    key: K,
    ...args: TArgs<K, TranslationObjectFor<S, T, Fallback>, PluralKeys<S, T, Fallback>, F, UseDefaultFormatter, StrictParams>
  ): TResult<K, TranslationObjectFor<S, T, Fallback>, PluralKeys<S, T, Fallback>, StrictParams>;
  public t(key?: string, values?: any, format?: FormatOptions<F, UseDefaultFormatter>): any {
    if (!key) { return this.get(); }
    const view = this.translationView;
    const chain = view.lookupChain();
    const message = view.getKeyPlan(key);
    let result = view.lookupKeyWithFallback(message.path, chain);
    if (values?.count !== undefined) {
      message.isSuffix ??= PLURAL_SUFFIX.test(key);
      if (!message.isSuffix) { result = view.resolvePluralKey(message, result, values, chain); }
    }
    if (result === undefined) {
      view.reportMissing(key, chain);
      result = key;
    } else if (result === MISSING_PLURAL) {
      result = key;
    } else if (typeof result === "string") {
      result = view.evaluateTemplate(result, values);
    }
    result ??= key;
    return format?.formatter ? view.applyNamedFormatter(result, format.formatter, format.args) : result;
  }
  
  /**
   * Translates a key without strict type checking.
   * This is useful for compatibility with other i18n libraries or dynamic keys.
   * @param key - The key to translate.
   * @param values - An object with values to interpolate into the translation.
   * @param format - An object with formatting options.
   * @returns The translated and formatted string.
   */
  public tt(key?: any, values?: InterpolationOptions, format?: FormatOptions<F, UseDefaultFormatter>): any {
    return this.t(key as any, values as any, format as any);
  }

  /**
   * Formats a value using a specific formatter.
   * @param value - The value to format.
   * @param formatter - The name of the formatter to use.
   * @param args - An array of arguments to pass to the formatter.
   * @returns The formatted string.
   */
  public format(value: string, formatter: keyof EffectiveFormatters<F, UseDefaultFormatter>, args?: string[]): string {
    return this.applyNamedFormatter(value, formatter, args);
  }

  /**
   * Translates a key with pluralization.
   * It automatically selects the correct plural form based on the `count` value.
   * @param key - The base key for the pluralization.
   * @param values - An object with a `count` property and other values to interpolate.
   * @param format - An object with formatting options.
   * @returns The translated, pluralized, and formatted string.
   */
  public plural<K extends PluralKeys<S, T, Fallback>>(
    key: K,
    values: StrictParams extends false
      ? { count: number; ordinal?: boolean; type?: "cardinal" | "ordinal" } & InterpolationOptions
      : PluralParamsFor<K, TranslationObjectFor<S, T, Fallback>>,
    format?: FormatOptions<F, UseDefaultFormatter>
  ): string;
  public plural(key: any, values: any, format?: any): string {
    return this.t(key as any, values as any, format as any) as string;
  }

  /**
   * Translates a key using native ordinal pluralization (`1st`, `2nd`, `3rd`, `4th`).
   * Automatically configures `Intl.PluralRules({ type: "ordinal" })`.
   */
  public ordinal<K extends PluralKeys<S, T, Fallback>>(
    key: K,
    values: StrictParams extends false
      ? { count: number } & InterpolationOptions
      : PluralParamsFor<K, TranslationObjectFor<S, T, Fallback>>,
    format?: FormatOptions<F, UseDefaultFormatter>
  ): string;
  public ordinal(key: any, values: any, format?: any): string {
    return this.t(key as any, { ...(values || {}), ordinal: true } as any, format as any) as string;
  }

  /**
   * Translates a key and interpolates rich elements using tag functions.
   * Matches `<tag>content</tag>` in translation templates.
   * @param key - The key to translate.
   * @param tags - An object mapping tag names to functions that transform their inner content.
   * @param values - Values to interpolate into variable placeholders ({name}, {{name}}).
   * @returns An array of chunks (strings and custom rendered tag values).
   * @example
   * ```ts
   * translator.rich("terms", {
   *   link: (content) => `<a href="/terms">${content}</a>`
   * }, { name: "Alice" });
   * ```
   */
  public rich<TOutput = any>(key: string, tags: TagInterpolationOptions<TOutput>, values?: InterpolationOptions): (string | TOutput)[] {
    const rawStr = this.t(key as any, values as any);
    if (typeof rawStr !== "string") {
      return [rawStr as any];
    }

    const tagRegex = /<([a-zA-Z0-9_-]+)(?:\s+[^>]*)?>([\s\S]*?)<\/\1>|<([a-zA-Z0-9_-]+)(?:\s+[^>]*)?\/>/g;
    const result: (string | TOutput)[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = tagRegex.exec(rawStr)) !== null) {
      if (match.index > lastIndex) {
        result.push(rawStr.slice(lastIndex, match.index));
      }
      const isSelfClosing = match[3] !== undefined;
      const tagName = isSelfClosing ? match[3] : match[1];
      const content = isSelfClosing ? "" : match[2];
      const renderer = tags[tagName];

      if (typeof renderer === "function") {
        result.push(renderer(content));
      } else if (renderer !== undefined) {
        result.push(String(renderer));
      } else {
        result.push(match[0]);
      }
      lastIndex = match.index + match[0].length;
    }
    if (lastIndex < rawStr.length) {
      result.push(rawStr.slice(lastIndex));
    }

    return result;
  }

  /**
   * Gets a translation object or a specific translation value.
   * If no key is provided, it returns the entire translation object for the current language and scope.
   * @param key - The key of the translation to get.
   * @returns The translation object or value, or `undefined` if not found.
   */
  public get(): TranslationObjectFor<S, T, Fallback>;
  public get<K extends NestedKeyOf<TranslationObjectFor<S, T, Fallback>>>(key: K): PathValue<TranslationObjectFor<S, T, Fallback>, K> | undefined;
  public get(key?: string): any {
    if (!key) {
      const base = this.buildScopedTranslationObject(this.language);
      return base ? this.makeReadOnly(base) : undefined;
    }
    const chain = this.lookupChain();
    const val = this.lookupKeyWithFallback(this.getKeyPlan(key).path, chain);
    if (val === undefined) { this.reportMissing(key, chain); }
    return (val && typeof val === "object") ? this.makeReadOnly(val) : val;
  }

  /**
   * Gets a nested object from the translations.
   * This is a type-safe way to get a nested object.
   * @param key - The key of the object to get.
   * @returns The nested translation object, or `undefined` if not found.
   */
  public getObj<K extends NestedKeyOfObj<TranslationObjectFor<S, T, Fallback>, false>>(key: K): PathValue<TranslationObjectFor<S, T, Fallback>, K> | undefined {
    return this.get(key as never) as any;
  }

  /**
   * Configures or toggles pseudo-localization at runtime.
   */
  public setPseudoLocalization(options: boolean | PseudoLocalizationOptions): void {
    if (typeof options === "boolean") {
      this.pseudoOptions = options ? { enabled: true } : undefined;
    } else {
      this.pseudoOptions = options.enabled !== false ? { enabled: true, ...options } : undefined;
    }
    this.cache.clear();
    this.templateCache.clear();
    this.version++;
    this.notifySubscribers();
  }


  /* =========================================================================
   * Fast Template Compilation & Evaluation Engine & Plural Resolution
   * ========================================================================= */

  private evaluateTemplate(template: any, values?: InterpolationOptions, isNested = false): string {
    if (typeof template !== "string") { return template; }
    if (!this.pseudoOptions?.enabled && !template.includes("{") && !template.includes("\\}")) {
      return template;
    }

    let chunks = this.templateCache.get(template);
    if (!chunks) {
      const accent = this.pseudoOptions?.enabled && this.pseudoOptions.accents !== false
        ? this.applyPseudoAccents.bind(this)
        : undefined;
      chunks = compileTemplate(template, accent);
      if (this.config.useCache) {
        trimCache(this.templateCache, MAX_TEMPLATE_CACHE);
        this.templateCache.set(template, chunks);
      }
    }

    if (chunks.length === 1 && chunks[0].type === "lit" && !this.pseudoOptions?.enabled) {
      return chunks[0].value;
    }

    let output = "";
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      if (chunk.type === "lit") {
        output += chunk.value;
      } else if (chunk.type === "var") {
        output += this.evaluateVariableChunk(chunk, values);
      } else if (chunk.type === "select") {
        output += this.evaluateSelectChunk(chunk, values);
      } else if (chunk.type === "plural") {
        output += this.evaluateInlinePluralChunk(chunk, values);
      }
    }

    if (this.pseudoOptions?.enabled && !isNested) {
      const prefix = this.pseudoOptions.prefix ?? "[!!! ";
      const suffix = this.pseudoOptions.suffix ?? " !!!]";
      return `${prefix}${output}${suffix}`;
    }

    return output;
  }

  private evaluateVariableChunk(chunk: TemplateChunk & { type: "var" }, values?: InterpolationOptions): string {
    if (!values) { return chunk.raw; }
    let val = values[chunk.name];
    if (val === undefined) { return chunk.raw; }

    if (chunk.formatters.length > 0) {
      for (const fmt of chunk.formatters) {
        const fn = this.formatters?.[fmt.name];
        if (fn) {
          val = fn(val, fmt.args);
        } else {
          this.config.devMode && console.warn(`[LocL] Formatter "${fmt.name}" not found.`);
        }
      }
      return val !== undefined ? String(val) : chunk.raw;
    }

    if (typeof val === "string") { return val; }
    if (val instanceof Date) { return this.getDateTimeFormat(this.language).format(val); }
    if (typeof val === "number") { return this.formatNumber(val); }
    return String(val);
  }

  private evaluateSelectChunk(chunk: TemplateChunk & { type: "select" }, values?: InterpolationOptions): string {
    const val = values ? String(values[chunk.field] ?? "other") : "other";
    const caseText = chunk.cases[val] ?? chunk.cases.other ?? "";
    return caseText.includes("{") ? this.evaluateTemplate(caseText, values, true) : caseText;
  }

  private evaluateInlinePluralChunk(chunk: TemplateChunk & { type: "plural" }, values?: InterpolationOptions): string {
    const rawCount = values ? values[chunk.field] : undefined;
    const count = typeof rawCount === "number" ? rawCount : Number(rawCount) || 0;
    const countForRules = count - chunk.offset;
    const exactKey = `=${count}`;

    let caseText: string | undefined;
    if (exactKey in chunk.cases) {
      caseText = chunk.cases[exactKey];
    } else {
      const category = this.selectPlural(countForRules, false);
      caseText = chunk.cases[category] ?? chunk.cases.other ?? "";
    }

    const hash = caseText.indexOf("#");
    if (hash !== -1) {
      const formattedNum = this.formatNumber(countForRules);
      if ((hash === 0 || caseText[hash - 1] !== "\\") && caseText.indexOf("#", hash + 1) === -1) {
        caseText = caseText.slice(0, hash) + formattedNum + caseText.slice(hash + 1);
      } else {
        caseText = caseText.replace(/(^|[^\\])#/g, (_match, prefix) => `${prefix}${formattedNum}`);
        caseText = caseText.replace(/\\#/g, "#");
      }
    }

    return caseText.includes("{") ? this.evaluateTemplate(caseText, values, true) : caseText;
  }

  private resolvePluralKey(message: KeyPlan, base: any, values: InterpolationOptions, chain: string[]): any {
    const count = values.count!;
    const ordinal = Boolean(values.ordinal || values.type === "ordinal");
    const key = message.path.key;
    const exact = `=${count}`;
    let other: any;
    if (base && typeof base === "object") {
      const forms = ordinal && base.ordinal && typeof base.ordinal === "object" ? base.ordinal : base;
      if (exact in forms) { return forms[exact]; }
      if (count === 0 && "zero" in forms) { return forms.zero; }
      const category = this.selectPlural(count, ordinal);
      if (category in forms) { return forms[category]; }
      other = forms.other;
    } else {
      const suffix = (suffix: string) => {
        if (ordinal) {
          const value = this.lookupSuffix(message, "ordinal_" + suffix, chain);
          if (value !== undefined) { return value; }
        }
        return this.lookupSuffix(message, suffix, chain);
      };

      let value: unknown;
      if (ordinal || exact.includes(".") || this.config.devMode) {
        value = suffix(exact);
        if (value !== undefined) { return value; }
        if (!ordinal && this.probeSuffixes(message, chain) === NO_SUFFIX) { return base; }
      } else {
        value = this.probeSuffixes(message, chain, exact);
        if (value === NO_SUFFIX) { return base; }
        if (value !== undefined) { return value; }
      }
      if (count === 0) {
        value = suffix("zero");
        if (value !== undefined) { return value; }
      }
      const category = this.selectPlural(count, ordinal);
      value = suffix(category);
      if (value !== undefined) { return value; }
      other = category === "other" ? undefined : suffix("other");
      if (other === undefined && !PLURAL_CATEGORIES.some(cat =>
        cat !== "other" && cat !== category && suffix(cat) !== undefined)) {
        return base;
      }
    }
    this.config.onMissingKey?.(key, this.language, chain.slice());
    this.config.devMode && console.warn(`[LocL] Missing plural: "${key}" in "${this.language}"`);
    return other ?? MISSING_PLURAL;
  }

  private probeSuffixes(message: KeyPlan, chain: string[], exact?: string): unknown {
    let hasCategory = false;
    for (const lang of chain) {
      let tree: any = this.scope ? this.buildScopedTranslationObject(lang) : this.resources[lang];
      let step = message.path;
      while (tree && typeof tree === "object") {
        const { key, first, prefixes, unsafe } = step;
        if (exact !== undefined) {
          if (step.exact !== exact) {
            step.exact = exact;
            step.exactKey = key + "_" + exact;
          }
          const fullKey = step.exactKey!;
          if (key === first) {
            const value = tree[fullKey];
            if (value !== undefined) { return value; }
          } else if (fullKey in tree && Object.prototype.hasOwnProperty.call(tree, fullKey)) {
            return this.lookupSuffix(message, exact, chain);
          }
        }
        if (!hasCategory) {
          const keys = step.suffixKeys ??= PLURAL_CATEGORIES.map(c => key + "_" + c);
          for (const k of keys) {
            if (k in tree) {
              if (exact === undefined) { return undefined; }
              hasCategory = true;
              break;
            }
          }
        }
        if (key === first) { break; }
        if (prefixes) {
          for (const prefix of prefixes) {
            if (prefix in tree) {
              return exact === undefined ? undefined : this.lookupSuffix(message, exact, chain);
            }
          }
        }
        if (unsafe && !Object.prototype.hasOwnProperty.call(tree, first)) { break; }
        tree = tree[first];
        step = step.next ??= this.createPath(key.slice(first.length + 1));
      }
    }
    return hasCategory ? undefined : NO_SUFFIX;
  }

  private lookupSuffix(message: KeyPlan, suffix: string, chain: string[]) {
    const suffixes = message.suffixes ??= Object.create(null);
    const slot = suffix.includes("=") ? "=" : suffix;
    let path = suffixes[slot];
    if (!path || (slot === "=" && path.key !== message.path.key + "_" + suffix)) {
      path = suffixes[slot] = this.createPath(message.path.key + "_" + suffix);
    }
    return this.lookupKeyWithFallback(path, chain);
  }

  /* =========================================================================
   * Internal Lookups, Formatters & DOM Helpers
   * ========================================================================= */

  private validateSupportedLanguage(value?: string): Language<T> | null {
    if (!value) { return null; }
    const available = Object.keys(this.resources);

    // Check exact match and BCP 47 truncated subtags
    let current = value;
    while (current) {
      if (available.includes(current)) {
        return current as Language<T>;
      }
      const lastSeparator = Math.max(current.lastIndexOf("-"), current.lastIndexOf("_"));
      if (lastSeparator === -1) { break; }
      current = current.slice(0, lastSeparator);
    }

    // 2-letter fallback
    const prefix = value.substring(0, 2);
    if (available.includes(prefix)) {
      return prefix as Language<T>;
    }
    return null;
  }

  private buildLanguageScopeCacheKey(language: Language<T>): string {
    const keys = this.lookupCache.scopeKeys;
    const cached = keys?.get(language);
    if (cached !== undefined) { return cached; }
    const scopeKey = typeof this.scope === "string" ? "single:" + this.scope : JSON.stringify(this.scope);
    const key = `${language}::${scopeKey}`;
    if (keys) {
      trimCache(keys, 10);
      keys.set(language, key);
    }
    return key;
  }

  private invalidateCacheForLanguage(lang: Language<T> | string) {
    const prefix = `${lang}::`;
    for (const key of this.cache.keys()) {
      if (key.startsWith(prefix)) {
        this.cache.delete(key);
      }
    }
  }

  private get translationView() { return this; }

  private lookupChain(): string[] {
    if (!this.config.useCache) { return this.getFallbackChain(); }
    const cache = this.lookupCache;
    if (cache.chain?.[0] !== this.language) { cache.chain = this.getFallbackChain(); }
    return cache.chain;
  }

  private getKeyPlan(key: string): KeyPlan {
    let message = this.keyPlans?.get(key);
    if (!message) {
      message = { path: this.createPath(key) };
      if (this.config.useCache) {
        const plans = this.rootInstance.keyPlans ??= new Map();
        trimCache(plans, MAX_KEY_PLANS);
        plans.set(key, message);
      }
    }
    return message;
  }

  private lookupKeyWithFallback(path: PathStep, chain: string[]) {
    for (let i = 0; i < chain.length; i++) {
      const lang = chain[i];
      const langObj = this.scope ? this.buildScopedTranslationObject(lang) : this.resources[lang];
      if (!langObj) { continue; }
      const res = this.findNestedValue(path, langObj);
      if (res !== undefined) { return res; }
    }
    return undefined;
  }

  private reportMissing(key: string, chain: string[]) {
    this.config.onMissingKey?.(key, this.language, chain.slice());
    if (this.config.devMode) {
      console.warn(`[LocL] Missing key: "${key}" in "${this.language}" (fallback chain: ${chain.join(" -> ")})`);
    }
  }

  private buildScopedTranslationObject(language: Language<T>): object | undefined {
    const langObject = this.resources[language];
    if (!this.scope) { return langObject; }

    const cacheKey = this.buildLanguageScopeCacheKey(language);
    if (this.config.useCache && this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey);
    }

    if (typeof this.scope === "string") {
      const result = this.scope.split(".")
        .reduce<Record<string, any> | undefined>((acc, k) => acc?.[k], langObject);
      if (this.config.useCache) {
        trimCache(this.cache, MAX_SCOPE_CACHE);
        this.cache.set(cacheKey, result);
      }
      result === undefined && this.config.devMode && console.warn(`[LocL] Missing namespace: "${this.scope}" in "${this.language}"`);
      return result;
    }

    if (Array.isArray(this.scope)) {
      const combined: any = {};
      for (const mod of this.scope) {
        const val = mod.split(".").reduce((acc, k) => acc?.[k], langObject);
        if (val) {
          mod.split(".").reduce((acc, k, i, arr) => {
            if (i === arr.length - 1) { acc[k] = val; }
            else { acc[k] ??= {}; }
            return acc[k];
          }, combined);
        }
      }
      if (this.config.useCache) {
        trimCache(this.cache, MAX_SCOPE_CACHE);
        this.cache.set(cacheKey, combined);
      }
      return combined;
    }
    if (this.config.useCache) { this.cache.set(cacheKey, undefined); }
    this.config.devMode && console.warn(`[LocL] Missing namespace: "${this.scope}" in "${this.language}"`);

    return undefined;
  }

  private createPath(key: string): PathStep {
    const end = key.indexOf(".");
    const first = end < 0 ? key : key.slice(0, end);
    const step: PathStep = { key, first, unsafe: this.isUnsafeObjectKey(first) };
    for (let dot = key.lastIndexOf("."); dot > end; dot = key.lastIndexOf(".", dot - 1)) {
      (step.prefixes ??= []).push(key.slice(0, dot));
    }
    return step;
  }

  private findNestedValue(path: PathStep, tree: any): any {
    while (tree && typeof tree === "object") {
      const { key, first, prefixes, unsafe } = path;
      if (first === key) {
        return !unsafe || Object.prototype.hasOwnProperty.call(tree, key) ? tree[key] : undefined;
      }
      if (key in tree && Object.prototype.hasOwnProperty.call(tree, key)) { return tree[key]; }
      if (prefixes) {
        for (const prefix of prefixes) {
          if (Object.prototype.hasOwnProperty.call(tree, prefix)) {
            const result = this.findNestedValue(this.createPath(key.slice(prefix.length + 1)), tree[prefix]);
            if (result !== undefined) { return result; }
          }
        }
      }
      if (unsafe && !Object.prototype.hasOwnProperty.call(tree, first)) { break; }
      tree = tree[first];
      path = path.next ??= this.createPath(key.slice(first.length + 1));
    }
    return undefined;
  }

  private getPluralRules(lang: string, type: "cardinal" | "ordinal" = "cardinal") {
    const key = type === "cardinal" ? lang : `${lang}::ordinal`;
    const cache = this.rootInstance.pluralRulesCache ??= new Map();
    let entry = cache.get(key);
    if (!entry) {
      entry = { rules: new Intl.PluralRules(lang, { type }), small: [] };
      cache.set(key, entry);
    }
    return entry;
  }

  private selectPlural(count: number, ordinal: boolean): string {
    const { rules, small } = this.getPluralRules(this.language, ordinal ? "ordinal" : "cardinal");
    if (this.config.useCache && Number.isInteger(count) && count >= 0 && count < 100) {
      return small[count] ??= rules.select(count);
    }
    return rules.select(count);
  }

  private getDateTimeFormat(lang: string): Intl.DateTimeFormat {
    const cache = this.rootInstance.dateTimeFormatCache ??= new Map();
    let fmt = cache.get(lang);
    if (!fmt) {
      fmt = new Intl.DateTimeFormat(lang);
      cache.set(lang, fmt);
    }
    return fmt;
  }

  private formatNumber(value: number): string {
    const lang = this.language;
    const cache = this.rootInstance.numberFormatCache ??= new Map();
    let entry = cache.get(lang);
    if (!entry) {
      entry = { format: new Intl.NumberFormat(lang), small: [] };
      cache.set(lang, entry);
    }
    if (this.config.useCache && Number.isInteger(value) && value >= 0 && value < 1000 && !Object.is(value, -0)) {
      return entry.small[value] ??= entry.format.format(value);
    }
    return entry.format.format(value);
  }

  private applyNamedFormatter(value: string, formatter: keyof EffectiveFormatters<F, UseDefaultFormatter>, args?: any): string {
    const formatterFn = this.formatters?.[formatter];
    if (!formatterFn) {
      this.config.devMode && console.warn(`[LocL] Formatter "${formatter.toString()}" not found.`);
      return value;
    }
    return formatterFn(value, args);
  }

  private applyPseudoAccents(text: string): string {
    let result = "";
    let i = 0;
    const len = text.length;

    while (i < len) {
      const ch = text[i];

      // Preserve HTML/JSX tags: <tag>, </tag>, <tag attr="..."/>, etc.
      if (ch === "<") {
        let next = i + 1;
        if (next < len && text[next] === "/") {
          next++;
        }
        const tagStart = next;
        while (next < len && /[a-zA-Z0-9_-]/.test(text[next])) {
          next++;
        }
        if (next > tagStart) {
          const closeIdx = text.indexOf(">", next);
          const nextOpen = text.indexOf("<", next);
          // Only match if '>' exists and no subsequent '<' appears before it
          if (closeIdx !== -1 && (nextOpen === -1 || closeIdx < nextOpen)) {
            result += text.slice(i, closeIdx + 1);
            i = closeIdx + 1;
            continue;
          }
        }
      }

      // Preserve variable interpolation tokens: {{name}} or {name}
      if (ch === "{") {
        if (i + 1 < len && text[i + 1] === "{") {
          const doubleClose = text.indexOf("}}", i + 2);
          if (doubleClose !== -1) {
            const inner = text.slice(i + 2, doubleClose);
            if (!inner.includes("{") && !inner.includes("}")) {
              result += text.slice(i, doubleClose + 2);
              i = doubleClose + 2;
              continue;
            }
          }
        }
        const singleClose = text.indexOf("}", i + 1);
        if (singleClose !== -1) {
          const inner = text.slice(i + 1, singleClose);
          if (!inner.includes("{") && !inner.includes("}")) {
            result += text.slice(i, singleClose + 1);
            i = singleClose + 1;
            continue;
          }
        }
      }

      // Convert standard characters with accent map
      result += PSEUDO_ACCENT_MAP[ch] ?? ch;
      i++;
    }

    return result;
  }

  private syncBrowserDocumentAttributes() {
    if (this.config.autoSyncDocument === false) { return; }
    if (typeof document !== "undefined" && document.documentElement) {
      document.documentElement.setAttribute("dir", this.getDirection());
      document.documentElement.setAttribute("lang", this.language);
    }
  }

  private notifySubscribers() {
    const meta = this.getMetadata();
    for (const sub of this.subscribers) {
      try {
        sub(this.language, this.language, meta);
      } catch (err) {
        console.error("[LocL] Error in subscriber:", err);
      }
    }
  }

  private async resolveRawBundle(raw: any, namespace?: string): Promise<Record<string, any>> {
    // Resolves raw data from JSON, TS/JS modules, functions, or fetch Responses into a clean dictionary object.
    let data = raw;

    // Direct fetch() Response object: automatically call .json()
    if (typeof Response !== "undefined" && data instanceof Response) {
      if (!data.ok) {
        throw new Error(`[LocL] Failed to load resource: ${data.status} ${data.statusText}`);
      }
      data = await data.json();
    }
    // Raw JSON string: parse it
    if (typeof data === "string") {
      try { data = JSON.parse(data); } catch { }
    }
    // ES Module default export (dynamic import('./file.ts') or import('./file.json'))
    if (data && typeof data === "object" && "default" in data) {
      data = data.default;
    }
    // Function / Factory export: export default () => ({ ... })
    if (typeof data === "function") {
      data = await data();
    }
    // Named export from a TS module: e.g. `export const user = { ... }` or `export const translations = { ... }`
    if (data && typeof data === "object" && namespace && !(namespace in data)) {
      if (typeof data.translations === "object") {
        data = data.translations;
      } else if (typeof data.messages === "object") {
        data = data.messages;
      } else if (typeof data.resources === "object") {
        data = data.resources;
      }
    } else if (data && typeof data === "object" && namespace && typeof data[namespace] === "object") {
      data = data[namespace];
    }

    return (data && typeof data === "object" && !Array.isArray(data)) ? data : {};
  }

  private makeReadOnly<T extends object>(obj: T): T {
    const self = this;
    const cache = this.proxyCache ??= new WeakMap();
    const cached = cache.get(obj);
    if (cached) { return cached; }
    const proxy = new Proxy(obj, {
      get(target, prop, receiver) {
        const val = Reflect.get(target, prop, receiver);
        return (val && typeof val === "object") ? self.makeReadOnly(val) : val;
      },
      set: () => false,
      deleteProperty: () => false,
      defineProperty: () => false,
      setPrototypeOf: () => false
    });
    cache.set(obj, proxy);
    return proxy;
  }

  private isUnsafeObjectKey(key: string): boolean {
    return (
      key === "__proto__" ||
      key === "constructor" ||
      key === "prototype" ||
      key === "__defineGetter__" ||
      key === "__defineSetter__" ||
      key === "__lookupGetter__" ||
      key === "__lookupSetter__"
    );
  }
}
