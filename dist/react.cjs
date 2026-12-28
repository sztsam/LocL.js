"use client";
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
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
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/react/index.tsx
var react_exports = {};
__export(react_exports, {
  Link: () => Link,
  LocLContext: () => LocLContext,
  LocLHydrate: () => LocLHydrate,
  LocLProvider: () => LocLProvider,
  Trans: () => Trans,
  createLocLReact: () => createLocLReact,
  useLocL: () => useLocL,
  useLocalizedPath: () => useLocalizedPath,
  useTranslation: () => useTranslation
});
module.exports = __toCommonJS(react_exports);
var import_react2 = require("react");

// src/react/Trans.tsx
var import_react = __toESM(require("react"), 1);
var import_jsx_runtime = require("react/jsx-runtime");
function renderNodes(rawText, components = {}) {
  const tagRegex = /<([a-zA-Z0-9_-]+)(?:\s+[^>]*)?>([\s\S]*?)<\/\1>|<([a-zA-Z0-9_-]+)(?:\s+[^>]*)?\/>/g;
  const nodes = [];
  let lastIndex = 0;
  let match;
  let counter = 0;
  while ((match = tagRegex.exec(rawText)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(rawText.slice(lastIndex, match.index));
    }
    const isSelfClosing = match[3] !== void 0;
    const tagName = isSelfClosing ? match[3] : match[1];
    const rawContent = isSelfClosing ? void 0 : match[2];
    const component = components[tagName];
    const key = `trans-${tagName}-${counter++}`;
    if (component !== void 0) {
      const children = rawContent !== void 0 ? rawContent.includes("<") ? renderNodes(rawContent, components) : rawContent : void 0;
      if ((0, import_react.isValidElement)(component)) {
        nodes.push(
          children !== void 0 ? (0, import_react.cloneElement)(component, { key }, children) : (0, import_react.cloneElement)(component, { key })
        );
      } else if (typeof component === "function") {
        nodes.push(
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.default.Fragment, { children: component(children ?? "") }, key)
        );
      } else {
        nodes.push(match[0]);
      }
    } else {
      nodes.push(match[0]);
    }
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < rawText.length) {
    nodes.push(rawText.slice(lastIndex));
  }
  return nodes;
}
function Trans(props) {
  const {
    i18nKey,
    values,
    components,
    translator: customTranslator,
    scope,
    fallback
  } = props;
  const contextTranslator = (0, import_react.useContext)(LocLContext);
  const activeTranslator = customTranslator ?? contextTranslator;
  const getSnapshot = () => {
    if (!activeTranslator) {
      return "";
    }
    return typeof activeTranslator.getVersion === "function" ? activeTranslator.getVersion() : activeTranslator.getLanguage?.() || "";
  };
  const version = (0, import_react.useSyncExternalStore)(
    (onStoreChange) => activeTranslator ? activeTranslator.subscribe(onStoreChange) : () => {
    },
    getSnapshot,
    getSnapshot
  );
  const scopeKey = JSON.stringify(scope);
  const scopedTranslator = (0, import_react.useMemo)(() => {
    if (!activeTranslator) {
      return null;
    }
    return scope !== void 0 ? activeTranslator.withConfig({ scope }) : activeTranslator;
  }, [activeTranslator, scopeKey]);
  const raw = (0, import_react.useMemo)(() => {
    if (!scopedTranslator) {
      return String(fallback ?? i18nKey);
    }
    const tInstance = scopedTranslator;
    const res = tInstance.t(i18nKey, values);
    if (res !== i18nKey && res !== void 0) {
      return String(res);
    }
    const keyExists = tInstance.get(i18nKey) !== void 0 || tInstance.get(`${i18nKey}_other`) !== void 0 || tInstance.get(`${i18nKey}_ordinal_other`) !== void 0;
    if (keyExists) {
      return String(res);
    }
    return String(fallback ?? i18nKey);
  }, [scopedTranslator, i18nKey, values, fallback, version]);
  const nodes = (0, import_react.useMemo)(() => {
    return renderNodes(raw, components);
  }, [raw, components]);
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_jsx_runtime.Fragment, { children: nodes });
}

// src/detector/middleware.ts
function getLocalizedPath(pathname, locale, defaultLocale, prefixStrategy = "as-needed", locales) {
  const cleanPath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const segments = cleanPath.split("/").filter(Boolean);
  const first = segments[0]?.toLowerCase();
  const isLocaleInPath = locales ? locales.some((l) => l.toLowerCase() === first) : first === locale.toLowerCase() || first === defaultLocale.toLowerCase() || first !== void 0 && /^[a-z]{2}(-[a-z0-9]+)*$/i.test(first);
  const pathWithoutLocale = isLocaleInPath ? "/" + segments.slice(1).join("/") : cleanPath;
  if (prefixStrategy === "as-needed") {
    if (locale.toLowerCase() === defaultLocale.toLowerCase()) {
      return pathWithoutLocale;
    }
    return `/${locale}${pathWithoutLocale === "/" ? "" : pathWithoutLocale}`;
  }
  if (prefixStrategy === "always") {
    return `/${locale}${pathWithoutLocale === "/" ? "" : pathWithoutLocale}`;
  }
  return pathWithoutLocale;
}

// src/react/index.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
var LocLContext = (0, import_react2.createContext)(null);
var methodCache = /* @__PURE__ */ new WeakMap();
function bindApi(translator) {
  const cached = methodCache.get(translator);
  if (cached) {
    return cached;
  }
  const methods = {
    changeLanguage: (lang) => translator.changeLanguage(lang),
    getLanguage: () => translator.getLanguage(),
    t: translator.t.bind(translator),
    tt: translator.tt.bind(translator),
    plural: translator.plural.bind(translator),
    ordinal: translator.ordinal.bind(translator),
    rich: translator.rich.bind(translator),
    format: translator.format.bind(translator),
    get: translator.get.bind(translator),
    getObj: translator.getObj.bind(translator),
    getDirection: translator.getDirection.bind(translator),
    isRTL: translator.isRTL.bind(translator),
    getMetadata: translator.getMetadata.bind(translator)
  };
  methodCache.set(translator, methods);
  return methods;
}
function useTranslatorSubscription(translator) {
  const subscribe = (0, import_react2.useMemo)(() => (onStoreChange) => translator.subscribe(onStoreChange), [translator]);
  const getSnapshot = () => typeof translator.getVersion === "function" ? translator.getVersion() : translator.getLanguage?.() || "";
  (0, import_react2.useSyncExternalStore)(subscribe, getSnapshot, getSnapshot);
}
function toResult(translator) {
  return {
    translator,
    language: translator.getLanguage(),
    direction: translator.getDirection(),
    ...bindApi(translator)
  };
}
var SUSPENSE_FAILURE_TTL_MS = 2e3;
var suspenseLoads = /* @__PURE__ */ new WeakMap();
function suspendUntilLoaded(translator, language, scopes, loader) {
  const root = translator.rootInstance ?? translator;
  let loads = suspenseLoads.get(root);
  if (!loads) {
    loads = /* @__PURE__ */ new Map();
    suspenseLoads.set(root, loads);
  }
  for (const s of scopes) {
    const key = `${language}::${s ?? "*"}`;
    const state = loads.get(key);
    if (state && state.status === "failed") {
      if (Date.now() - state.failedAt < SUSPENSE_FAILURE_TTL_MS) {
        throw state.error;
      }
      loads.delete(key);
    }
  }
  const promises = [];
  for (const s of scopes) {
    if (translator.isLoaded(language, s)) {
      continue;
    }
    const key = `${language}::${s ?? "*"}`;
    const state = loads.get(key);
    if (state && state.status === "pending") {
      promises.push(state.promise);
      continue;
    }
    const loadPromise = translator.load(language, s, loader).then(
      () => {
        if (loads.get(key)?.status === "pending") {
          loads.delete(key);
        }
      },
      (error) => {
        loads.set(key, {
          status: "failed",
          error: error ?? new Error(`[LocL] Failed to load translations for "${language}"${s ? ` ("${s}")` : ""}.`),
          failedAt: Date.now()
        });
      }
    );
    loads.set(key, { status: "pending", promise: loadPromise });
    promises.push(loadPromise);
  }
  throw Promise.all(promises);
}
function useScopedTranslation(base, scope, options) {
  const { translator, language } = base;
  const scopeKey = JSON.stringify(scope);
  const scopes = Array.isArray(scope) ? scope : typeof scope === "string" ? [scope] : [void 0];
  const isReady = scopes.every((s) => translator.isLoaded(language, s));
  if (!isReady && options?.suspense) {
    suspendUntilLoaded(translator, language, scopes, options.loader);
  }
  (0, import_react2.useEffect)(() => {
    if (!isReady && !options?.suspense) {
      const pendingScopes = scopes.filter((s) => !translator.isLoaded(language, s));
      if (pendingScopes.length > 0) {
        Promise.all(pendingScopes.map((s) => translator.load(language, s, options?.loader))).catch((err) => {
          console.error(`[LocL] Failed to load translations for "${scope}":`, err);
        });
      }
    }
  }, [translator, language, scopeKey, isReady, options?.loader, options?.suspense]);
  const scopedTranslator = (0, import_react2.useMemo)(() => {
    return scope !== void 0 ? translator.withConfig({ scope }) : translator;
  }, [translator, scopeKey]);
  return {
    ...toResult(scopedTranslator),
    ready: isReady
  };
}
function LocLHydrate({ state, children, translator: customTranslator }) {
  const contextTranslator = (0, import_react2.useContext)(LocLContext);
  const translator = customTranslator ?? contextTranslator;
  if (translator && state) {
    if (state.resources && state.locale && state.resources[state.locale]) {
      translator.addResources(state.locale, state.resources[state.locale]);
    }
    if (state.locale && translator.getLanguage() !== state.locale) {
      translator.changeLanguage(state.locale);
    }
  }
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
      "script",
      {
        id: "__LOCL_DATA__",
        type: "application/json",
        dangerouslySetInnerHTML: { __html: JSON.stringify(state) }
      }
    ),
    children
  ] });
}
function Link({ href, locale, prefixStrategy = "as-needed", ...rest }) {
  const translator = (0, import_react2.useContext)(LocLContext);
  const activeLocale = locale ?? (translator?.getLanguage() || "en");
  const fallbackLocale = translator?.fallbackLanguage || "en";
  const localizedHref = getLocalizedPath(href, activeLocale, fallbackLocale, prefixStrategy);
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("a", { href: localizedHref, ...rest });
}
function useLocalizedPath(prefixStrategy = "as-needed") {
  const translator = (0, import_react2.useContext)(LocLContext);
  const activeLocale = translator?.getLanguage() || "en";
  const fallbackLocale = translator?.fallbackLanguage || "en";
  return (pathname, localeOverride) => getLocalizedPath(pathname, localeOverride ?? activeLocale, fallbackLocale, prefixStrategy);
}
function LocLProvider({ translator, children }) {
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(LocLContext.Provider, { value: translator, children });
}
function useLocL(customTranslator) {
  const contextTranslator = (0, import_react2.useContext)(LocLContext);
  const translator = customTranslator ?? contextTranslator;
  if (!translator) {
    throw new Error("[LocL] `useLocL` must be used within a `<LocLProvider>`.");
  }
  useTranslatorSubscription(translator);
  return toResult(translator);
}
function useTranslation(scope, options, customTranslator) {
  const base = useLocL(customTranslator);
  return useScopedTranslation(base, scope, options);
}
function createLocLReact(defaultTranslator) {
  const BoundContext = (0, import_react2.createContext)(null);
  function BoundLocLProvider({
    translator = defaultTranslator,
    children
  }) {
    return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(LocLContext.Provider, { value: translator, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(BoundContext.Provider, { value: translator, children }) });
  }
  function useBoundLocL(customTranslator) {
    const contextTranslator = (0, import_react2.useContext)(BoundContext);
    const translator = customTranslator ?? contextTranslator ?? defaultTranslator;
    useTranslatorSubscription(translator);
    return toResult(translator);
  }
  function useBoundTranslation(scope, options, customTranslator) {
    const base = useBoundLocL(customTranslator);
    return useScopedTranslation(base, scope, options);
  }
  function BoundTrans(props) {
    const contextTranslator = (0, import_react2.useContext)(BoundContext);
    const activeTranslator = props.translator ?? contextTranslator ?? defaultTranslator;
    return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
      Trans,
      {
        ...props,
        translator: activeTranslator
      }
    );
  }
  function useBoundLocalizedPath(prefixStrategy = "as-needed") {
    const contextTranslator = (0, import_react2.useContext)(BoundContext);
    const translator = contextTranslator ?? defaultTranslator;
    const activeLocale = translator.getLanguage();
    const fallbackLocale = translator.fallbackLanguage;
    return (pathname, localeOverride) => getLocalizedPath(pathname, localeOverride ?? activeLocale, fallbackLocale, prefixStrategy);
  }
  function BoundLink({ href, locale, prefixStrategy = "as-needed", ...rest }) {
    const getPath = useBoundLocalizedPath(prefixStrategy);
    return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("a", { href: getPath(href, locale), ...rest });
  }
  function BoundHydrate(props) {
    const contextTranslator = (0, import_react2.useContext)(BoundContext);
    const activeTranslator = props.translator ?? contextTranslator ?? defaultTranslator;
    return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(LocLHydrate, { ...props, translator: activeTranslator });
  }
  return {
    LocLContext: BoundContext,
    LocLProvider: BoundLocLProvider,
    useLocL: useBoundLocL,
    useTranslation: useBoundTranslation,
    Trans: BoundTrans,
    Hydrate: BoundHydrate,
    Link: BoundLink,
    useLocalizedPath: useBoundLocalizedPath,
    translator: defaultTranslator
  };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  Link,
  LocLContext,
  LocLHydrate,
  LocLProvider,
  Trans,
  createLocLReact,
  useLocL,
  useLocalizedPath,
  useTranslation
});
