"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/index.ts
var src_exports = {};
__export(src_exports, {
  LocL: () => LocL,
  createRemoteLoader: () => createRemoteLoader,
  defineFastResources: () => defineFastResources,
  defineResources: () => defineResources,
  defineStrictResources: () => defineStrictResources,
  flattenDictionary: () => flattenDictionary,
  initLocL: () => initLocL,
  unflattenDictionary: () => unflattenDictionary
});
module.exports = __toCommonJS(src_exports);

// src/template.ts
function compileTemplate(text, accent) {
  const formatLit = (str) => {
    const unescaped = !str.includes("\\") ? str : str.replace(/\\([{}])/g, "$1");
    return accent ? accent(unescaped) : unescaped;
  };
  const chunks = [];
  let lastIndex = 0;
  let depth = 0;
  let start = -1;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\\" && (text[i + 1] === "{" || text[i + 1] === "}")) {
      i++;
      continue;
    }
    if (text[i] === "{") {
      if (depth === 0) {
        if (i > lastIndex) {
          const rawLit = text.slice(lastIndex, i);
          chunks.push({
            type: "lit",
            value: formatLit(rawLit)
          });
        }
        start = i;
      }
      depth++;
    } else if (text[i] === "}") {
      if (depth > 0) {
        depth--;
        if (depth === 0 && start >= 0) {
          const raw = text.slice(start, i + 1);
          let inner = raw.slice(1, -1);
          if (inner.startsWith("{") && inner.endsWith("}")) {
            inner = inner.slice(1, -1);
          }
          lastIndex = i + 1;
          start = -1;
          if (!inner.includes(",") && !inner.includes("|")) {
            chunks.push({ type: "var", name: inner.trim(), raw, formatters: [] });
            continue;
          }
          const selectMatch = inner.match(/^\s*([^,]+),\s*select\s*,\s*([\s\S]+)$/);
          if (selectMatch) {
            const field = selectMatch[1].trim();
            const cases = parseSelectCases(selectMatch[2], accent);
            chunks.push({ type: "select", field, cases });
          } else {
            const pluralMatch = inner.match(/^\s*([^,]+),\s*plural\s*,\s*([\s\S]+)$/);
            if (pluralMatch) {
              const field = pluralMatch[1].trim();
              let body = pluralMatch[2];
              let offset = 0;
              const offsetMatch = body.match(/^\s*offset\s*:\s*(\d+)\s*([\s\S]+)$/);
              if (offsetMatch) {
                offset = parseInt(offsetMatch[1], 10);
                body = offsetMatch[2];
              }
              const cases = parseSelectCases(body, accent);
              chunks.push({ type: "plural", field, cases, offset });
            } else {
              const [name, ...pipeParts] = inner.split("|").map((s) => s.trim());
              const formatters = pipeParts.map((segment) => {
                const colonIdx = segment.indexOf(":");
                return colonIdx === -1 ? { name: segment.trim(), args: [] } : {
                  name: segment.slice(0, colonIdx).trim(),
                  args: segment.slice(colonIdx + 1).split(",").map((a) => a.trim())
                };
              });
              chunks.push({ type: "var", name, raw, formatters });
            }
          }
        }
      }
    }
  }
  if (depth > 0 && start >= 0) {
    const remaining = text.slice(start);
    chunks.push({
      type: "lit",
      value: formatLit(remaining)
    });
  } else if (lastIndex < text.length) {
    const remaining = text.slice(lastIndex);
    chunks.push({
      type: "lit",
      value: formatLit(remaining)
    });
  }
  return chunks;
}
function parseSelectCases(casesBody, accent) {
  const cases = {};
  let i = 0;
  while (i < casesBody.length) {
    while (i < casesBody.length && /\s/.test(casesBody[i])) {
      i++;
    }
    if (i >= casesBody.length) {
      break;
    }
    const keyStart = i;
    while (i < casesBody.length && casesBody[i] !== "{" && !/\s/.test(casesBody[i])) {
      i++;
    }
    const caseKey = casesBody.slice(keyStart, i).trim();
    while (i < casesBody.length && casesBody[i] !== "{") {
      i++;
    }
    if (casesBody[i] === "{") {
      let depth = 1;
      const bodyStart = i + 1;
      i++;
      while (i < casesBody.length && depth > 0) {
        if (casesBody[i] === "\\" && (casesBody[i + 1] === "{" || casesBody[i + 1] === "}")) {
          i += 2;
          continue;
        }
        if (casesBody[i] === "{") {
          depth++;
        } else if (casesBody[i] === "}") {
          depth--;
        }
        i++;
      }
      let caseText = casesBody.slice(bodyStart, i - 1).trim();
      if (accent) {
        caseText = accent(caseText);
      }
      if (caseKey) {
        cases[caseKey] = caseText;
      }
    }
  }
  return cases;
}

// src/formatters.ts
var listFormatCache = /* @__PURE__ */ new Map();
var displayNamesCache = /* @__PURE__ */ new Map();
function reuseFormatter(create) {
  let lastLocale;
  let lastOption;
  let formatter;
  return (locale, option) => {
    if (!formatter || lastLocale !== locale || lastOption !== option) {
      formatter = create(locale, option);
      lastLocale = locale;
      lastOption = option;
    }
    return formatter;
  };
}
var numberFormat = reuseFormatter((locale, style) => new Intl.NumberFormat(locale, { style }));
var currencyFormat = reuseFormatter((locale, currency) => new Intl.NumberFormat(locale, { style: "currency", currency }));
var relativeFormat = reuseFormatter((locale) => new Intl.RelativeTimeFormat(locale, { numeric: "auto" }));
var defaultFormatters = {
  /**
   * Converts a string to uppercase.
   * @param val - The value to format.
   * @returns The uppercased string.
   */
  upper: (val) => String(val).toUpperCase(),
  /**
   * Converts a string to lowercase.
   * @param val - The value to format.
   * @returns The lowercased string.
   */
  lower: (val) => String(val).toLowerCase(),
  /**
   * Capitalizes the first letter of a string.
   * @param val - The value to format.
   * @returns The capitalized string.
   */
  capitalize: (val) => String(val).charAt(0).toUpperCase() + String(val).slice(1),
  /**
   * Trims whitespace from the beginning and end of a string.
   * @param val - The value to format.
   * @returns The trimmed string.
   */
  trim: (val) => String(val).trim(),
  /**
   * Truncates a string to a specified length.
   * @param val - The value to format.
   * @param args - An array of arguments.
   * @param {number} [args[0]=10] - The maximum length of the string.
   * @param {string} [args[1]="..."] - The suffix to append if the string is truncated.
   * @returns The truncated string.
   */
  truncate: (val, args = []) => {
    const length = parseInt(args[0]) || 10;
    const suffix = args[1] || "...";
    const str = String(val);
    return str.length > length ? str.slice(0, length) + suffix : str;
  },
  /**
   * Formats a number using `Intl.NumberFormat`.
   * @param val - The value to format.
   * @param args - An array of arguments.
   * @param {string} [args[0]] - The locale to use.
   * @param {string} [args[1]] - The style of formatting to use (e.g., "decimal", "percent").
   * @returns The formatted number.
   */
  number: (val, args = []) => {
    const locales = args[0] || void 0;
    const style = args[1] || void 0;
    const num = Number(val);
    if (isNaN(num)) {
      return String(val);
    }
    return numberFormat(locales, style).format(num);
  },
  /**
   * Formats a number as a currency string using `Intl.NumberFormat`.
   * @param val - The value to format.
   * @param args - An array of arguments.
   * @param {string} [args[0]="USD"] - The currency code.
   * @param {string} [args[1]] - The locale to use.
   * @returns The formatted currency string.
   */
  currency: (val, args = []) => {
    const currency = args[0] || "USD";
    const locales = args[1] || void 0;
    const num = Number(val);
    if (isNaN(num)) {
      return String(val);
    }
    return currencyFormat(locales, currency).format(val);
  },
  /**
   * Formats a date using `Intl.DateTimeFormat`.
   * @param val - The value to format.
   * @param args - An array of arguments.
   * @param {string} [args[0]] - The locale to use.
   * @param {string} [args[1]] - The date style to use (e.g., "short", "long").
   * @returns The formatted date string.
   */
  date: (val, args = []) => {
    const locales = args[0] || void 0;
    const options = {};
    if (args[1]) options.dateStyle = args[1];
    const d = new Date(val);
    if (isNaN(d.getTime())) {
      return String(val);
    }
    return new Intl.DateTimeFormat(locales, options).format(d);
  },
  /**
   * Formats a date as a relative time string (e.g., "2 hours ago").
   * @param val - The value to format.
   * @param args - An array of arguments.
   * @param {string} [args[0]] - The locale to use.
   * @returns The relative time string.
   */
  relativeDate: (val, args = []) => {
    const locales = args[0] || void 0;
    const rtf = relativeFormat(locales);
    const time = new Date(val).getTime();
    if (isNaN(time)) {
      return String(val);
    }
    const diff = (time - Date.now()) / 1e3;
    if (Math.abs(diff) < 60) return rtf.format(Math.round(diff), "seconds");
    if (Math.abs(diff) < 3600) return rtf.format(Math.round(diff / 60), "minutes");
    if (Math.abs(diff) < 86400) return rtf.format(Math.round(diff / 3600), "hours");
    return rtf.format(Math.round(diff / 86400), "days");
  },
  /**
   * Converts a value to a JSON string.
   * @param val - The value to format.
   * @returns The JSON string.
   */
  json: (val) => JSON.stringify(val, null, 2),
  /**
   * Converts a boolean value to a "Yes" or "No" string.
   * @param val - The value to format.
   * @param args - An array of arguments.
   * @param {string} [args[0]="Yes"] - The string to return for a truthy value.
   * @param {string} [args[1]="No"] - The string to return for a falsy value.
   * @returns "Yes" or "No".
   */
  yesNo: (val, args = []) => {
    const [yesVal, noVal] = args || [];
    return val ? yesVal || "Yes" : noVal || "No";
  },
  /**
   * Converts a boolean value to a "true" or "false" string.
   * @param val - The value to format.
   * @param args - An array of arguments.
   * @param {string} [args[0]="true"] - The string to return for a truthy value.
   * @param {string} [args[1]="false"] - The string to return for a falsy value.
   * @returns "true" or "false".
   */
  boolean: (val, args = []) => {
    const [trueVal, falseVal] = args || [];
    return val ? trueVal || "true" : falseVal || "false";
  },
  /**
   * Pads the start of a string with another string.
   * @param val - The value to format.
   * @param args - An array of arguments.
   * @param {number} [args[0]=0] - The target length of the string.
   * @param {string} [args[1]=" "] - The string to pad with.
   * @returns The padded string.
   */
  padStart: (val, args = []) => {
    const length = parseInt(args[0]) || 0;
    const fill = args[1] || " ";
    return String(val).padStart(length, fill);
  },
  /**
   * Pads the end of a string with another string.
   * @param val - The value to format.
   * @param args - An array of arguments.
   * @param {number} [args[0]=0] - The target length of the string.
   * @param {string} [args[1]=" "] - The string to pad with.
   * @returns The padded string.
   */
  padEnd: (val, args = []) => {
    const length = parseInt(args[0]) || 0;
    const fill = args[1] || " ";
    return String(val).padEnd(length, fill);
  },
  /**
   * Formats a list of items using native `Intl.ListFormat`.
   * @example
   * `{users | list}` -> "Alice, Bob, and Charlie"
   * `{users | list:de,disjunction}` -> "Alice, Bob oder Charlie"
   */
  list: (val, args = []) => {
    const locales = args[0] || void 0;
    const type = args[1] || "conjunction";
    const style = args[2] || "long";
    const items = Array.isArray(val) ? val.map((v) => String(v)) : [String(val)];
    const key = `${locales || "default"}::${type}::${style}`;
    let fmt = listFormatCache.get(key);
    if (!fmt) {
      fmt = new Intl.ListFormat(locales, { type, style });
      listFormatCache.set(key, fmt);
    }
    return fmt.format(items);
  },
  /**
   * Formats a language code into its localized display name using `Intl.DisplayNames`.
   * @example
   * `{lang | languageName:en}` -> "German"
   * `{lang | languageName:de}` -> "Deutsch"
   */
  languageName: (val, args = []) => {
    const locale = args[0] || void 0;
    const code = String(val);
    const key = `${locale || "default"}::language`;
    try {
      let dn = displayNamesCache.get(key);
      if (!dn) {
        dn = new Intl.DisplayNames(locale, { type: "language" });
        displayNamesCache.set(key, dn);
      }
      return dn.of(code) || code;
    } catch {
      return code;
    }
  },
  /**
   * Formats a region/country code into its localized display name using `Intl.DisplayNames`.
   * @example
   * `{country | regionName:en}` -> "United States"
   */
  regionName: (val, args = []) => {
    const locale = args[0] || void 0;
    const code = String(val);
    const key = `${locale || "default"}::region`;
    try {
      let dn = displayNamesCache.get(key);
      if (!dn) {
        dn = new Intl.DisplayNames(locale, { type: "region" });
        displayNamesCache.set(key, dn);
      }
      return dn.of(code) || code;
    } catch {
      return code;
    }
  },
  /**
   * Formats a currency code into its localized display name using `Intl.DisplayNames`.
   * @example
   * `{curr | currencyName:en}` -> "US Dollar"
   */
  currencyName: (val, args = []) => {
    const locale = args[0] || void 0;
    const code = String(val);
    const key = `${locale || "default"}::currency`;
    try {
      let dn = displayNamesCache.get(key);
      if (!dn) {
        dn = new Intl.DisplayNames(locale, { type: "currency" });
        displayNamesCache.set(key, dn);
      }
      return dn.of(code) || code;
    } catch {
      return code;
    }
  },
  /**
   * Generalized display name resolver using `Intl.DisplayNames`.
   * @example
   * `{code | displayName:language,en}`
   */
  displayName: (val, args = []) => {
    const type = args[0] || "language";
    const locale = args[1] || void 0;
    const code = String(val);
    const key = `${locale || "default"}::${type}`;
    try {
      let dn = displayNamesCache.get(key);
      if (!dn) {
        dn = new Intl.DisplayNames(locale, { type });
        displayNamesCache.set(key, dn);
      }
      return dn.of(code) || code;
    } catch {
      return code;
    }
  }
};

// src/LocL.ts
var PSEUDO_ACCENT_MAP = {
  a: "\xE1",
  b: "\u1E05",
  c: "\xE7",
  d: "\u0111",
  e: "\xE9",
  f: "\u0192",
  g: "\u011F",
  h: "\u1E29",
  i: "\xED",
  j: "\u0135",
  k: "\u0137",
  l: "\u013C",
  m: "\u0271",
  n: "\xF1",
  o: "\xF6",
  p: "\xFE",
  q: "\u01EB",
  r: "\u0155",
  s: "\u0161",
  t: "\u0163",
  u: "\xFA",
  v: "\u1E7D",
  w: "\u0175",
  x: "\u1E8B",
  y: "\xFD",
  z: "\u017E",
  A: "\xC1",
  B: "\u1E04",
  C: "\xC7",
  D: "\xD0",
  E: "\xC9",
  F: "\u0191",
  G: "\u011E",
  H: "\u1E28",
  I: "\xCD",
  J: "\u0134",
  K: "\u0136",
  L: "\u013B",
  M: "\u1E42",
  N: "\xD1",
  O: "\xD6",
  P: "\xDE",
  Q: "\u01EA",
  R: "\u0154",
  S: "\u0160",
  T: "\u0162",
  U: "\xDA",
  V: "\u1E7C",
  W: "\u0174",
  X: "\u1E8A",
  Y: "\xDD",
  Z: "\u017D"
};
var RTL_SCRIPT_SUBTAGS = /* @__PURE__ */ new Set([
  "arab",
  "hebr",
  "syrc",
  "samr",
  "mand",
  "thaa",
  "mend",
  "nkoo",
  "adlm",
  "rohg",
  "yezi"
]);
var RTL_PRIMARY_LANGUAGES = /* @__PURE__ */ new Set([
  "ar",
  "arc",
  "bcc",
  "bqi",
  "ckb",
  "dv",
  "fa",
  "glk",
  "he",
  "iw",
  "khw",
  "ks",
  "ku",
  "mzn",
  "pnb",
  "ps",
  "sd",
  "ug",
  "ur",
  "yi",
  "ji"
]);
var MAX_TEMPLATE_CACHE = 1e3;
var MAX_SCOPE_CACHE = 500;
var MAX_KEY_PLANS = 1e3;
var PLURAL_CATEGORIES = ["zero", "one", "two", "few", "many", "other"];
var NO_SUFFIX = /* @__PURE__ */ Symbol();
var MISSING_PLURAL = /* @__PURE__ */ Symbol();
var PLURAL_SUFFIX = /_(?:zero|one|two|few|many|other)$/;
function trimCache(cache, limit) {
  if (cache.size < limit) {
    return;
  }
  let remaining = limit / 5;
  for (const key of cache.keys()) {
    cache.delete(key);
    if (--remaining === 0) {
      break;
    }
  }
}
var LocL = class _LocL {
  /**
   * Creates a new LocL instance.
   * @param config - The configuration object.
   */
  constructor(config) {
    this.rootInstance = this;
    this.cache = /* @__PURE__ */ new Map();
    this.lookupCache = {};
    this.templateCache = /* @__PURE__ */ new Map();
    this.subscribers = /* @__PURE__ */ new Set();
    this.version = 0;
    if (!config.resources) {
      throw new Error("[LocL] `resources` is required");
    }
    if (!config.fallbackLanguage) {
      throw new Error("[LocL] `fallbackLanguage` is required");
    }
    this.config = {
      useDefaultFormatters: true,
      devMode: false,
      useCache: true,
      autoSyncDocument: true,
      ...config
    };
    this.resources = { ...config.resources };
    this.fallbackLanguage = config.fallbackLanguage;
    this.language = this.validateSupportedLanguage(config.language) ?? config.fallbackLanguage;
    this.scope = config.scope;
    this.loader = config.loader;
    config.pseudoLocalization && this.setPseudoLocalization(config.pseudoLocalization);
    this.formatters = this.config.useDefaultFormatters ? { ...defaultFormatters, ...config.formatters ?? {} } : { ...config.formatters ?? {} };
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
  withConfig(config) {
    const root = this.rootInstance;
    const pinnedLanguage = config.language ?? this.pinnedLanguage;
    const requestedScope = config.scope ?? this.scope;
    const cacheKey = !root.config.useCache ? void 0 : requestedScope === void 0 && pinnedLanguage !== void 0 ? "pinned::" + pinnedLanguage : `proxy::${JSON.stringify([pinnedLanguage, requestedScope])}`;
    const cached = cacheKey && root.cache.get(cacheKey);
    if (cached) {
      return cached;
    }
    const scope = Array.isArray(requestedScope) ? requestedScope.slice() : requestedScope;
    const lookupCache = {};
    let view;
    const result = new Proxy(root, {
      get(target, prop, receiver) {
        if (prop === "translationView") {
          if (!lookupCache.chain) {
            return receiver;
          }
          if (!view) {
            if (scope) {
              lookupCache.scopeKeys = /* @__PURE__ */ new Map();
            }
            view = Object.create(root, {
              scope: { value: scope },
              lookupCache: { value: lookupCache },
              ...pinnedLanguage === void 0 ? {} : { language: { value: pinnedLanguage } }
            });
          }
          return view;
        }
        if (prop === "lookupCache") {
          return lookupCache;
        }
        if (prop === "pinnedLanguage") {
          return pinnedLanguage;
        }
        if (prop === "language") {
          return pinnedLanguage ?? target.language;
        }
        if (prop === "scope") {
          return scope;
        }
        if (prop === "getLanguage") {
          return () => pinnedLanguage ?? target.language;
        }
        if (prop === "getDirection") {
          return (lang) => target.getDirection(lang ?? pinnedLanguage ?? target.language);
        }
        if (prop === "isRTL") {
          return (lang) => target.isRTL(lang ?? pinnedLanguage ?? target.language);
        }
        if (prop === "getMetadata") {
          return (lang) => target.getMetadata(lang ?? pinnedLanguage ?? target.language);
        }
        if (prop === "subscribe" && pinnedLanguage !== void 0) {
          return (listener) => {
            try {
              listener(pinnedLanguage, pinnedLanguage, target.getMetadata(pinnedLanguage));
            } catch (err) {
              console.error("[LocL] Error in subscriber:", err);
            }
            return () => {
            };
          };
        }
        return Reflect.get(target, prop, receiver);
      }
    });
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
  clone(language = this.language, scope) {
    return new _LocL({
      ...this.config,
      resources: this.resources,
      language,
      scope
    });
  }
  /**
   * Subscribes a listener to language changes.
   * Conforms to the standard reactive store contract (e.g. Svelte stores).
   * Calls the listener immediately with the current language and returns an unsubscribe function.
   * @param listener - The subscriber callback function.
   * @returns An unsubscribe function.
   */
  subscribe(listener) {
    this.subscribers.add(listener);
    try {
      listener(this.language, this.language, this.getMetadata());
    } catch (err) {
      console.error("[LocL] Error in initial subscriber call:", err);
    }
    return () => {
      this.subscribers.delete(listener);
    };
  }
  /**
   * Gets the current active language.
   */
  getLanguage() {
    return this.language;
  }
  getVersion() {
    return this.version;
  }
  getDirection(lang = this.language) {
    if (!lang) {
      return "ltr";
    }
    try {
      const locale = new Intl.Locale(lang);
      const info = typeof locale.getTextInfo === "function" ? locale.getTextInfo() : locale.textInfo;
      if (info && (info.direction === "rtl" || info.direction === "ltr")) {
        return info.direction;
      }
    } catch {
    }
    const normalized = lang.toLowerCase().replace(/_/g, "-");
    const parts = normalized.split("-");
    const primary = parts[0];
    const script = parts.find((p) => p.length === 4);
    if (script) {
      return RTL_SCRIPT_SUBTAGS.has(script) ? "rtl" : "ltr";
    }
    return RTL_PRIMARY_LANGUAGES.has(primary) ? "rtl" : "ltr";
  }
  isRTL(lang = this.language) {
    return this.getDirection(lang) === "rtl";
  }
  getMetadata(lang = this.language) {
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
  getFallbackChain(lang = this.language) {
    const chain = [];
    let current = lang;
    while (current) {
      chain.push(current);
      const lastSeparator = Math.max(current.lastIndexOf("-"), current.lastIndexOf("_"));
      if (lastSeparator === -1) {
        break;
      }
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
  isLoaded(lang = this.language, namespace) {
    if (namespace) {
      const key = `${lang}::${namespace}`;
      if (this.loadedNamespaces?.has(key)) {
        return true;
      }
      const langObj = this.resources[lang];
      if (langObj && typeof langObj === "object") {
        return namespace.split(".").reduce((acc, k) => acc?.[k], langObj) !== void 0;
      }
      return false;
    }
    return this.loadedLanguages?.has(lang) || Object.keys(this.resources[lang] ?? {}).length > 0;
  }
  /**
   * Loads a full language file (e.g. `de.json`) or a namespace (e.g. `de/dashboard.json`).
   * Supports both monolithic files and modular namespaces.
   */
  async load(lang = this.language, namespace, loader = this.loader) {
    if (this.isLoaded(lang, namespace)) {
      return;
    }
    const key = namespace ? `${lang}::${namespace}` : `${lang}::*`;
    const loading = this.loadingPromises ?? (this.loadingPromises = /* @__PURE__ */ new Map());
    const existing = loading.get(key);
    if (existing) {
      return existing;
    }
    if (!loader) {
      throw new Error(`[LocL] No loader configured to load translations for "${lang}"${namespace ? ` ("${namespace}")` : ""}.`);
    }
    const loadPromise = (async () => {
      const raw = await loader(lang, namespace);
      const bundle = await this.resolveRawBundle(raw, namespace);
      if (namespace) {
        const nested = {};
        namespace.split(".").reduce((acc, k, i, arr) => {
          acc[k] = i === arr.length - 1 ? bundle : {};
          return acc[k];
        }, nested);
        this.addResources(lang, nested);
        (this.loadedNamespaces ?? (this.loadedNamespaces = /* @__PURE__ */ new Set())).add(key);
      } else {
        this.addResources(lang, bundle);
        (this.loadedLanguages ?? (this.loadedLanguages = /* @__PURE__ */ new Set())).add(lang);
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
  loadLanguage(lang, loader) {
    return this.load(lang, void 0, loader);
  }
  loadNamespace(namespace, lang = this.language, loader) {
    return this.load(lang, namespace, loader);
  }
  /**
   * Adds or overrides a single translation key at runtime.
   * @param lang - Target language code.
   * @param key - Dotted path key.
   * @param value - The translation value.
   */
  addResource(lang, key, value) {
    if (typeof lang !== "string" || typeof key !== "string" || this.isUnsafeObjectKey(lang)) {
      return;
    }
    if (!Object.prototype.hasOwnProperty.call(this.resources, lang) || !this.resources[lang] || typeof this.resources[lang] !== "object") {
      this.resources[lang] = /* @__PURE__ */ Object.create(null);
    }
    const keys = key.split(".");
    let current = this.resources[lang];
    for (let i = 0; i < keys.length - 1; i++) {
      const k = keys[i];
      if (this.isUnsafeObjectKey(k)) {
        return;
      }
      if (!Object.prototype.hasOwnProperty.call(current, k) || typeof current[k] !== "object" || current[k] === null) {
        current[k] = /* @__PURE__ */ Object.create(null);
      }
      current = current[k];
    }
    const lastKey = keys[keys.length - 1];
    if (this.isUnsafeObjectKey(lastKey)) {
      return;
    }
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
  addResources(lang, bundle) {
    if (typeof lang !== "string" || this.isUnsafeObjectKey(lang)) {
      return this;
    }
    if (!Object.prototype.hasOwnProperty.call(this.resources, lang) || !this.resources[lang] || typeof this.resources[lang] !== "object") {
      this.resources[lang] = /* @__PURE__ */ Object.create(null);
    }
    const deepMerge = (target, source) => {
      for (const k of Object.keys(source)) {
        if (this.isUnsafeObjectKey(k)) {
          continue;
        }
        if (source[k] && typeof source[k] === "object" && !Array.isArray(source[k])) {
          if (!Object.prototype.hasOwnProperty.call(target, k) || !target[k] || typeof target[k] !== "object") {
            target[k] = /* @__PURE__ */ Object.create(null);
          }
          deepMerge(target[k], source[k]);
        } else {
          target[k] = source[k];
        }
      }
    };
    deepMerge(this.resources[lang], bundle);
    this.invalidateCacheForLanguage(lang);
    this.version++;
    this.notifySubscribers();
    return this;
  }
  /**
   * Changes the current language of the translator.
   * @param lang - The new language to set.
   */
  changeLanguage(lang) {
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
        } catch (err) {
          console.error("[LocL] Error in subscriber:", err);
        }
      }
    }
  }
  t(key, values, format) {
    if (!key) {
      return this.get();
    }
    const view = this.translationView;
    const chain = view.lookupChain();
    const message = view.getKeyPlan(key);
    let result = view.lookupKeyWithFallback(message.path, chain);
    if (values?.count !== void 0) {
      message.isSuffix ?? (message.isSuffix = PLURAL_SUFFIX.test(key));
      if (!message.isSuffix) {
        result = view.resolvePluralKey(message, result, values, chain);
      }
    }
    if (result === void 0) {
      view.reportMissing(key, chain);
      result = key;
    } else if (result === MISSING_PLURAL) {
      result = key;
    } else if (typeof result === "string") {
      result = view.evaluateTemplate(result, values);
    }
    result ?? (result = key);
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
  tt(key, values, format) {
    return this.t(key, values, format);
  }
  /**
   * Formats a value using a specific formatter.
   * @param value - The value to format.
   * @param formatter - The name of the formatter to use.
   * @param args - An array of arguments to pass to the formatter.
   * @returns The formatted string.
   */
  format(value, formatter, args) {
    return this.applyNamedFormatter(value, formatter, args);
  }
  plural(key, values, format) {
    return this.t(key, values, format);
  }
  ordinal(key, values, format) {
    return this.t(key, { ...values || {}, ordinal: true }, format);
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
  rich(key, tags, values) {
    const rawStr = this.t(key, values);
    if (typeof rawStr !== "string") {
      return [rawStr];
    }
    const tagRegex = /<([a-zA-Z0-9_-]+)(?:\s+[^>]*)?>([\s\S]*?)<\/\1>|<([a-zA-Z0-9_-]+)(?:\s+[^>]*)?\/>/g;
    const result = [];
    let lastIndex = 0;
    let match;
    while ((match = tagRegex.exec(rawStr)) !== null) {
      if (match.index > lastIndex) {
        result.push(rawStr.slice(lastIndex, match.index));
      }
      const isSelfClosing = match[3] !== void 0;
      const tagName = isSelfClosing ? match[3] : match[1];
      const content = isSelfClosing ? "" : match[2];
      const renderer = tags[tagName];
      if (typeof renderer === "function") {
        result.push(renderer(content));
      } else if (renderer !== void 0) {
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
  get(key) {
    if (!key) {
      const base = this.buildScopedTranslationObject(this.language);
      return base ? this.makeReadOnly(base) : void 0;
    }
    const chain = this.lookupChain();
    const val = this.lookupKeyWithFallback(this.getKeyPlan(key).path, chain);
    if (val === void 0) {
      this.reportMissing(key, chain);
    }
    return val && typeof val === "object" ? this.makeReadOnly(val) : val;
  }
  /**
   * Gets a nested object from the translations.
   * This is a type-safe way to get a nested object.
   * @param key - The key of the object to get.
   * @returns The nested translation object, or `undefined` if not found.
   */
  getObj(key) {
    return this.get(key);
  }
  /**
   * Configures or toggles pseudo-localization at runtime.
   */
  setPseudoLocalization(options) {
    if (typeof options === "boolean") {
      this.pseudoOptions = options ? { enabled: true } : void 0;
    } else {
      this.pseudoOptions = options.enabled !== false ? { enabled: true, ...options } : void 0;
    }
    this.cache.clear();
    this.templateCache.clear();
    this.version++;
    this.notifySubscribers();
  }
  /* =========================================================================
   * Fast Template Compilation & Evaluation Engine & Plural Resolution
   * ========================================================================= */
  evaluateTemplate(template, values, isNested = false) {
    if (typeof template !== "string") {
      return template;
    }
    if (!this.pseudoOptions?.enabled && !template.includes("{") && !template.includes("\\}")) {
      return template;
    }
    let chunks = this.templateCache.get(template);
    if (!chunks) {
      const accent = this.pseudoOptions?.enabled && this.pseudoOptions.accents !== false ? this.applyPseudoAccents.bind(this) : void 0;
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
  evaluateVariableChunk(chunk, values) {
    if (!values) {
      return chunk.raw;
    }
    let val = values[chunk.name];
    if (val === void 0) {
      return chunk.raw;
    }
    if (chunk.formatters.length > 0) {
      for (const fmt of chunk.formatters) {
        const fn = this.formatters?.[fmt.name];
        if (fn) {
          val = fn(val, fmt.args);
        } else {
          this.config.devMode && console.warn(`[LocL] Formatter "${fmt.name}" not found.`);
        }
      }
      return val !== void 0 ? String(val) : chunk.raw;
    }
    if (typeof val === "string") {
      return val;
    }
    if (val instanceof Date) {
      return this.getDateTimeFormat(this.language).format(val);
    }
    if (typeof val === "number") {
      return this.formatNumber(val);
    }
    return String(val);
  }
  evaluateSelectChunk(chunk, values) {
    const val = values ? String(values[chunk.field] ?? "other") : "other";
    const caseText = chunk.cases[val] ?? chunk.cases.other ?? "";
    return caseText.includes("{") ? this.evaluateTemplate(caseText, values, true) : caseText;
  }
  evaluateInlinePluralChunk(chunk, values) {
    const rawCount = values ? values[chunk.field] : void 0;
    const count = typeof rawCount === "number" ? rawCount : Number(rawCount) || 0;
    const countForRules = count - chunk.offset;
    const exactKey = `=${count}`;
    let caseText;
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
  resolvePluralKey(message, base, values, chain) {
    const count = values.count;
    const ordinal = Boolean(values.ordinal || values.type === "ordinal");
    const key = message.path.key;
    const exact = `=${count}`;
    let other;
    if (base && typeof base === "object") {
      const forms = ordinal && base.ordinal && typeof base.ordinal === "object" ? base.ordinal : base;
      if (exact in forms) {
        return forms[exact];
      }
      if (count === 0 && "zero" in forms) {
        return forms.zero;
      }
      const category = this.selectPlural(count, ordinal);
      if (category in forms) {
        return forms[category];
      }
      other = forms.other;
    } else {
      const suffix = (suffix2) => {
        if (ordinal) {
          const value2 = this.lookupSuffix(message, "ordinal_" + suffix2, chain);
          if (value2 !== void 0) {
            return value2;
          }
        }
        return this.lookupSuffix(message, suffix2, chain);
      };
      let value;
      if (ordinal || exact.includes(".") || this.config.devMode) {
        value = suffix(exact);
        if (value !== void 0) {
          return value;
        }
        if (!ordinal && this.probeSuffixes(message, chain) === NO_SUFFIX) {
          return base;
        }
      } else {
        value = this.probeSuffixes(message, chain, exact);
        if (value === NO_SUFFIX) {
          return base;
        }
        if (value !== void 0) {
          return value;
        }
      }
      if (count === 0) {
        value = suffix("zero");
        if (value !== void 0) {
          return value;
        }
      }
      const category = this.selectPlural(count, ordinal);
      value = suffix(category);
      if (value !== void 0) {
        return value;
      }
      other = category === "other" ? void 0 : suffix("other");
      if (other === void 0 && !PLURAL_CATEGORIES.some((cat) => cat !== "other" && cat !== category && suffix(cat) !== void 0)) {
        return base;
      }
    }
    this.config.onMissingKey?.(key, this.language, chain.slice());
    this.config.devMode && console.warn(`[LocL] Missing plural: "${key}" in "${this.language}"`);
    return other ?? MISSING_PLURAL;
  }
  probeSuffixes(message, chain, exact) {
    let hasCategory = false;
    for (const lang of chain) {
      let tree = this.scope ? this.buildScopedTranslationObject(lang) : this.resources[lang];
      let step = message.path;
      while (tree && typeof tree === "object") {
        const { key, first, prefixes, unsafe } = step;
        if (exact !== void 0) {
          if (step.exact !== exact) {
            step.exact = exact;
            step.exactKey = key + "_" + exact;
          }
          const fullKey = step.exactKey;
          if (key === first) {
            const value = tree[fullKey];
            if (value !== void 0) {
              return value;
            }
          } else if (fullKey in tree && Object.prototype.hasOwnProperty.call(tree, fullKey)) {
            return this.lookupSuffix(message, exact, chain);
          }
        }
        if (!hasCategory) {
          const keys = step.suffixKeys ?? (step.suffixKeys = PLURAL_CATEGORIES.map((c) => key + "_" + c));
          for (const k of keys) {
            if (k in tree) {
              if (exact === void 0) {
                return void 0;
              }
              hasCategory = true;
              break;
            }
          }
        }
        if (key === first) {
          break;
        }
        if (prefixes) {
          for (const prefix of prefixes) {
            if (prefix in tree) {
              return exact === void 0 ? void 0 : this.lookupSuffix(message, exact, chain);
            }
          }
        }
        if (unsafe && !Object.prototype.hasOwnProperty.call(tree, first)) {
          break;
        }
        tree = tree[first];
        step = step.next ?? (step.next = this.createPath(key.slice(first.length + 1)));
      }
    }
    return hasCategory ? void 0 : NO_SUFFIX;
  }
  lookupSuffix(message, suffix, chain) {
    const suffixes = message.suffixes ?? (message.suffixes = /* @__PURE__ */ Object.create(null));
    const slot = suffix.includes("=") ? "=" : suffix;
    let path = suffixes[slot];
    if (!path || slot === "=" && path.key !== message.path.key + "_" + suffix) {
      path = suffixes[slot] = this.createPath(message.path.key + "_" + suffix);
    }
    return this.lookupKeyWithFallback(path, chain);
  }
  /* =========================================================================
   * Internal Lookups, Formatters & DOM Helpers
   * ========================================================================= */
  validateSupportedLanguage(value) {
    if (!value) {
      return null;
    }
    const available = Object.keys(this.resources);
    let current = value;
    while (current) {
      if (available.includes(current)) {
        return current;
      }
      const lastSeparator = Math.max(current.lastIndexOf("-"), current.lastIndexOf("_"));
      if (lastSeparator === -1) {
        break;
      }
      current = current.slice(0, lastSeparator);
    }
    const prefix = value.substring(0, 2);
    if (available.includes(prefix)) {
      return prefix;
    }
    return null;
  }
  buildLanguageScopeCacheKey(language) {
    const keys = this.lookupCache.scopeKeys;
    const cached = keys?.get(language);
    if (cached !== void 0) {
      return cached;
    }
    const scopeKey = typeof this.scope === "string" ? "single:" + this.scope : JSON.stringify(this.scope);
    const key = `${language}::${scopeKey}`;
    if (keys) {
      trimCache(keys, 10);
      keys.set(language, key);
    }
    return key;
  }
  invalidateCacheForLanguage(lang) {
    const prefix = `${lang}::`;
    for (const key of this.cache.keys()) {
      if (key.startsWith(prefix)) {
        this.cache.delete(key);
      }
    }
  }
  get translationView() {
    return this;
  }
  lookupChain() {
    if (!this.config.useCache) {
      return this.getFallbackChain();
    }
    const cache = this.lookupCache;
    if (cache.chain?.[0] !== this.language) {
      cache.chain = this.getFallbackChain();
    }
    return cache.chain;
  }
  getKeyPlan(key) {
    var _a;
    let message = this.keyPlans?.get(key);
    if (!message) {
      message = { path: this.createPath(key) };
      if (this.config.useCache) {
        const plans = (_a = this.rootInstance).keyPlans ?? (_a.keyPlans = /* @__PURE__ */ new Map());
        trimCache(plans, MAX_KEY_PLANS);
        plans.set(key, message);
      }
    }
    return message;
  }
  lookupKeyWithFallback(path, chain) {
    for (let i = 0; i < chain.length; i++) {
      const lang = chain[i];
      const langObj = this.scope ? this.buildScopedTranslationObject(lang) : this.resources[lang];
      if (!langObj) {
        continue;
      }
      const res = this.findNestedValue(path, langObj);
      if (res !== void 0) {
        return res;
      }
    }
    return void 0;
  }
  reportMissing(key, chain) {
    this.config.onMissingKey?.(key, this.language, chain.slice());
    if (this.config.devMode) {
      console.warn(`[LocL] Missing key: "${key}" in "${this.language}" (fallback chain: ${chain.join(" -> ")})`);
    }
  }
  buildScopedTranslationObject(language) {
    const langObject = this.resources[language];
    if (!this.scope) {
      return langObject;
    }
    const cacheKey = this.buildLanguageScopeCacheKey(language);
    if (this.config.useCache && this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey);
    }
    if (typeof this.scope === "string") {
      const result = this.scope.split(".").reduce((acc, k) => acc?.[k], langObject);
      if (this.config.useCache) {
        trimCache(this.cache, MAX_SCOPE_CACHE);
        this.cache.set(cacheKey, result);
      }
      result === void 0 && this.config.devMode && console.warn(`[LocL] Missing namespace: "${this.scope}" in "${this.language}"`);
      return result;
    }
    if (Array.isArray(this.scope)) {
      const combined = {};
      for (const mod of this.scope) {
        const val = mod.split(".").reduce((acc, k) => acc?.[k], langObject);
        if (val) {
          mod.split(".").reduce((acc, k, i, arr) => {
            if (i === arr.length - 1) {
              acc[k] = val;
            } else {
              acc[k] ?? (acc[k] = {});
            }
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
    if (this.config.useCache) {
      this.cache.set(cacheKey, void 0);
    }
    this.config.devMode && console.warn(`[LocL] Missing namespace: "${this.scope}" in "${this.language}"`);
    return void 0;
  }
  createPath(key) {
    const end = key.indexOf(".");
    const first = end < 0 ? key : key.slice(0, end);
    const step = { key, first, unsafe: this.isUnsafeObjectKey(first) };
    for (let dot = key.lastIndexOf("."); dot > end; dot = key.lastIndexOf(".", dot - 1)) {
      (step.prefixes ?? (step.prefixes = [])).push(key.slice(0, dot));
    }
    return step;
  }
  findNestedValue(path, tree) {
    while (tree && typeof tree === "object") {
      const { key, first, prefixes, unsafe } = path;
      if (first === key) {
        return !unsafe || Object.prototype.hasOwnProperty.call(tree, key) ? tree[key] : void 0;
      }
      if (key in tree && Object.prototype.hasOwnProperty.call(tree, key)) {
        return tree[key];
      }
      if (prefixes) {
        for (const prefix of prefixes) {
          if (Object.prototype.hasOwnProperty.call(tree, prefix)) {
            const result = this.findNestedValue(this.createPath(key.slice(prefix.length + 1)), tree[prefix]);
            if (result !== void 0) {
              return result;
            }
          }
        }
      }
      if (unsafe && !Object.prototype.hasOwnProperty.call(tree, first)) {
        break;
      }
      tree = tree[first];
      path = path.next ?? (path.next = this.createPath(key.slice(first.length + 1)));
    }
    return void 0;
  }
  getPluralRules(lang, type = "cardinal") {
    var _a;
    const key = type === "cardinal" ? lang : `${lang}::ordinal`;
    const cache = (_a = this.rootInstance).pluralRulesCache ?? (_a.pluralRulesCache = /* @__PURE__ */ new Map());
    let entry = cache.get(key);
    if (!entry) {
      entry = { rules: new Intl.PluralRules(lang, { type }), small: [] };
      cache.set(key, entry);
    }
    return entry;
  }
  selectPlural(count, ordinal) {
    const { rules, small } = this.getPluralRules(this.language, ordinal ? "ordinal" : "cardinal");
    if (this.config.useCache && Number.isInteger(count) && count >= 0 && count < 100) {
      return small[count] ?? (small[count] = rules.select(count));
    }
    return rules.select(count);
  }
  getDateTimeFormat(lang) {
    var _a;
    const cache = (_a = this.rootInstance).dateTimeFormatCache ?? (_a.dateTimeFormatCache = /* @__PURE__ */ new Map());
    let fmt = cache.get(lang);
    if (!fmt) {
      fmt = new Intl.DateTimeFormat(lang);
      cache.set(lang, fmt);
    }
    return fmt;
  }
  formatNumber(value) {
    var _a, _b;
    const lang = this.language;
    const cache = (_a = this.rootInstance).numberFormatCache ?? (_a.numberFormatCache = /* @__PURE__ */ new Map());
    let entry = cache.get(lang);
    if (!entry) {
      entry = { format: new Intl.NumberFormat(lang), small: [] };
      cache.set(lang, entry);
    }
    if (this.config.useCache && Number.isInteger(value) && value >= 0 && value < 1e3 && !Object.is(value, -0)) {
      return (_b = entry.small)[value] ?? (_b[value] = entry.format.format(value));
    }
    return entry.format.format(value);
  }
  applyNamedFormatter(value, formatter, args) {
    const formatterFn = this.formatters?.[formatter];
    if (!formatterFn) {
      this.config.devMode && console.warn(`[LocL] Formatter "${formatter.toString()}" not found.`);
      return value;
    }
    return formatterFn(value, args);
  }
  applyPseudoAccents(text) {
    let result = "";
    let i = 0;
    const len = text.length;
    while (i < len) {
      const ch = text[i];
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
          if (closeIdx !== -1 && (nextOpen === -1 || closeIdx < nextOpen)) {
            result += text.slice(i, closeIdx + 1);
            i = closeIdx + 1;
            continue;
          }
        }
      }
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
      result += PSEUDO_ACCENT_MAP[ch] ?? ch;
      i++;
    }
    return result;
  }
  syncBrowserDocumentAttributes() {
    if (this.config.autoSyncDocument === false) {
      return;
    }
    if (typeof document !== "undefined" && document.documentElement) {
      document.documentElement.setAttribute("dir", this.getDirection());
      document.documentElement.setAttribute("lang", this.language);
    }
  }
  notifySubscribers() {
    const meta = this.getMetadata();
    for (const sub of this.subscribers) {
      try {
        sub(this.language, this.language, meta);
      } catch (err) {
        console.error("[LocL] Error in subscriber:", err);
      }
    }
  }
  async resolveRawBundle(raw, namespace) {
    let data = raw;
    if (typeof Response !== "undefined" && data instanceof Response) {
      if (!data.ok) {
        throw new Error(`[LocL] Failed to load resource: ${data.status} ${data.statusText}`);
      }
      data = await data.json();
    }
    if (typeof data === "string") {
      try {
        data = JSON.parse(data);
      } catch {
      }
    }
    if (data && typeof data === "object" && "default" in data) {
      data = data.default;
    }
    if (typeof data === "function") {
      data = await data();
    }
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
    return data && typeof data === "object" && !Array.isArray(data) ? data : {};
  }
  makeReadOnly(obj) {
    const self = this;
    const cache = this.proxyCache ?? (this.proxyCache = /* @__PURE__ */ new WeakMap());
    const cached = cache.get(obj);
    if (cached) {
      return cached;
    }
    const proxy = new Proxy(obj, {
      get(target, prop, receiver) {
        const val = Reflect.get(target, prop, receiver);
        return val && typeof val === "object" ? self.makeReadOnly(val) : val;
      },
      set: () => false,
      deleteProperty: () => false,
      defineProperty: () => false,
      setPrototypeOf: () => false
    });
    cache.set(obj, proxy);
    return proxy;
  }
  isUnsafeObjectKey(key) {
    return key === "__proto__" || key === "constructor" || key === "prototype" || key === "__defineGetter__" || key === "__defineSetter__" || key === "__lookupGetter__" || key === "__lookupSetter__";
  }
};

// src/loader.ts
var memoryStore = /* @__PURE__ */ new Map();
function resolveStorage(type) {
  if (type && typeof type === "object") {
    return type;
  }
  if (type === "sessionStorage" && typeof window !== "undefined" && window.sessionStorage) {
    return {
      getItem: (k) => window.sessionStorage.getItem(k),
      setItem: (k, v) => window.sessionStorage.setItem(k, v),
      removeItem: (k) => window.sessionStorage.removeItem(k)
    };
  }
  if ((type === "localStorage" || type === void 0) && typeof window !== "undefined" && window.localStorage) {
    return {
      getItem: (k) => window.localStorage.getItem(k),
      setItem: (k, v) => window.localStorage.setItem(k, v),
      removeItem: (k) => window.localStorage.removeItem(k)
    };
  }
  return {
    getItem: (k) => memoryStore.get(k) ?? null,
    setItem: (k, v) => {
      memoryStore.set(k, v);
    },
    removeItem: (k) => {
      memoryStore.delete(k);
    }
  };
}
function createRemoteLoader(options) {
  const prefix = options.storagePrefix ?? "locl_ota_";
  const maxAge = options.maxAge ?? 864e5;
  const swr = options.staleWhileRevalidate !== false;
  const storage = resolveStorage(options.storage);
  const fetchFn = options.fetch ?? (typeof fetch !== "undefined" ? fetch : void 0);
  function getCacheKey(lang, ns) {
    return `${prefix}${lang}_${ns ?? "root"}`;
  }
  function resolveUrl(lang, ns) {
    if (typeof options.endpoint === "function") {
      return options.endpoint(lang, ns);
    }
    let url = options.endpoint.replace(/\{lang\}/g, encodeURIComponent(lang));
    if (ns) {
      url = url.replace(/\{ns\}/g, encodeURIComponent(ns));
    } else {
      url = url.replace(/\/?\{ns\}/g, "");
    }
    return url;
  }
  async function fetchFresh(lang, ns) {
    if (!fetchFn) {
      throw new Error("[LocL/remoteLoader] No fetch implementation available.");
    }
    const url = resolveUrl(lang, ns);
    let headers = {};
    if (options.headers) {
      headers = typeof options.headers === "function" ? await options.headers() : options.headers;
    }
    const res = await fetchFn(url, { headers });
    if (!res.ok) {
      throw new Error(`[LocL/remoteLoader] HTTP ${res.status} ${res.statusText} fetching "${url}"`);
    }
    const data = await res.json();
    const payload = data && typeof data === "object" && !Array.isArray(data) ? data : {};
    await storage.setItem(getCacheKey(lang, ns), JSON.stringify({
      timestamp: Date.now(),
      data: payload
    }));
    options.onSuccess?.(lang, ns, payload);
    return payload;
  }
  const loader = async function load(lang, ns) {
    const key = getCacheKey(lang, ns);
    let cachedRecord = null;
    try {
      const raw = await storage.getItem(key);
      if (raw) {
        cachedRecord = JSON.parse(raw);
      }
    } catch {
    }
    if (cachedRecord && typeof cachedRecord.timestamp === "number" && cachedRecord.data) {
      const isExpired = Date.now() - cachedRecord.timestamp > maxAge;
      if (!isExpired) {
        return cachedRecord.data;
      }
      if (swr) {
        fetchFresh(lang, ns).catch((err) => {
          options.onError?.(err instanceof Error ? err : new Error(String(err)), lang, ns);
        });
        return cachedRecord.data;
      }
    }
    try {
      return await fetchFresh(lang, ns);
    } catch (err) {
      if (cachedRecord?.data) {
        return cachedRecord.data;
      }
      const error = err instanceof Error ? err : new Error(String(err));
      options.onError?.(error, lang, ns);
      throw error;
    }
  };
  loader.clearCache = async (lang, ns) => {
    if (lang) {
      await storage.removeItem?.(getCacheKey(lang, ns));
    } else {
      memoryStore.clear();
    }
  };
  return loader;
}

// src/index.ts
function initLocL(config) {
  return new LocL(config);
}
function defineResources(resources) {
  return resources;
}
function defineStrictResources(resources) {
  return resources;
}
function defineFastResources(resources) {
  return resources;
}
function flattenDictionary(obj, prefix = "") {
  const result = {};
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    return result;
  }
  for (const [key, val] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (val && typeof val === "object" && !Array.isArray(val)) {
      const keys = Object.keys(val);
      const isPlural = keys.length > 0 && keys.every(
        (k) => ["zero", "one", "two", "few", "many", "other"].includes(k) || k.startsWith("=") || k === "ordinal"
      );
      if (isPlural) {
        result[fullKey] = val;
      } else {
        Object.assign(result, flattenDictionary(val, fullKey));
      }
    } else {
      result[fullKey] = val;
    }
  }
  return result;
}
function unflattenDictionary(flat) {
  const result = {};
  if (!flat || typeof flat !== "object" || Array.isArray(flat)) {
    return result;
  }
  for (const [keyPath, val] of Object.entries(flat)) {
    const parts = keyPath.split(".");
    let cur = result;
    for (let i = 0; i < parts.length - 1; i++) {
      const p = parts[i];
      if (p === "__proto__" || p === "constructor" || p === "prototype") {
        break;
      }
      if (!cur[p] || typeof cur[p] !== "object" || Array.isArray(cur[p])) {
        cur[p] = {};
      }
      cur = cur[p];
    }
    const last = parts[parts.length - 1];
    if (last !== "__proto__" && last !== "constructor" && last !== "prototype") {
      cur[last] = val;
    }
  }
  return result;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  LocL,
  createRemoteLoader,
  defineFastResources,
  defineResources,
  defineStrictResources,
  flattenDictionary,
  initLocL,
  unflattenDictionary
});
