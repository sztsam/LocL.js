import { initLocL } from "../src/index.js";

describe.each([true, false])("translation resolution with useCache=%s", useCache => {
  it("keeps literal, longest matching prefix, and shorter-prefix precedence", () => {
    const t = initLocL({ fallbackLanguage: "en", useCache, resources: { en: {
      "a.b.c": "literal", "a.b": { c: "wrong", d: "prefix" },
      a: { b: { d: "nested", e: "shorter" }, "b.f": "dotted leaf" }
    } } });
    for (let i = 0; i < 2; i++) {
      expect(t.tt("a.b.c")).toBe("literal");
      expect(t.tt("a.b.d")).toBe("prefix");
      expect(t.tt("a.b.e")).toBe("shorter");
      expect(t.tt("a.b.f")).toBe("dotted leaf");
    }
  });

  it("keeps exact, ordinal, zero and fallback suffix precedence alongside plain strings", () => {
    const onMissingKey = jest.fn();
    const t = initLocL({ language: "en-GB", fallbackLanguage: "en", useCache, onMissingKey, resources: {
      "en-GB": { label: "{count} Einträge", label_one: "eins", label_other: "viele", label_zero: "null" },
      en: { label_ordinal_one: "first", "label_=0": "none", "label_=1.5": "half", "label_ordinal_=0": "zeroth",
        "a.b_=7": "lucky", a: { b: "value {count}" }, car_one: "one", car_other: "many" }
    } });
    expect(t.tt("label")).toBe("{count} Einträge");
    expect(t.tt("label", { count: 1 })).toBe("eins");
    expect(t.tt("label", { count: 1, ordinal: true })).toBe("first");
    expect(t.tt("label", { count: 0 })).toBe("none");
    expect(t.tt("label", { count: 0, ordinal: true })).toBe("zeroth");
    expect(t.tt("label", { count: 1.5 })).toBe("half");
    for (const n of [2, 7, 42, 7]) {
      expect(t.tt("a.b", { count: n })).toBe(n === 7 ? "lucky" : `value ${n}`);
      expect(t.tt("car", { count: n })).toBe("many");
    }
    expect(onMissingKey).not.toHaveBeenCalled();
  });

  it("reports genuine misses once per call and protects internal fallback chains", () => {
    const onMissingKey = jest.fn((_key, _lang, chain: string[]) => { chain.length = 0; });
    const t = initLocL({ language: "de-AT", fallbackLanguage: "en", useCache, onMissingKey, resources: {
      "de-AT": {}, de: {}, en: { normal: "Bill {count}", item_other: "other", name: "fallback" }
    } });
    for (let i = 0; i < 2; i++) {
      expect(t.tt("normal", { count: i })).toBe(`Bill ${i}`);
      expect(t.tt("item", { count: 1 })).toBe("other");
      expect(t.tt("absent", { count: i })).toBe("absent");
      expect(t.tt("name")).toBe("fallback");
    }
    expect(onMissingKey.mock.calls.map(args => args[0])).toEqual(["item", "absent", "item", "absent"]);
    expect(t.getFallbackChain()).toEqual(["de-AT", "de", "en"]);
  });

  it("refreshes warmed proxies, clones and fallback results after resource changes", async () => {
    const root = initLocL({ language: "de-AT", fallbackLanguage: "en", useCache, resources: {
      "de-AT": {}, de: {}, en: { nav: { title: "title", num: "{count}" } }
    } });
    const view = root.withConfig({ scope: "nav" });
    const pinned = view.withConfig({ language: "de-AT" });
    const clone = root.clone();
    expect(view.t("title")).toBe("title");
    expect(pinned.t("title")).toBe("title");
    expect(clone.t("nav.title")).toBe("title");
    root.addResource("en", "nav.title", "new");
    expect(clone.t("nav.title")).toBe("new");
    expect(pinned.t("title")).toBe("new");
    expect(root.tt("nav.num", { count: 3 })).toBe("3");
    root.addResources("en", { nav: { num_other: "plural" } });
    expect(root.tt("nav.num", { count: 3 })).toBe("plural");
    await root.loadNamespace("nav", "de", async () => ({ title: "Titel" }));
    expect(pinned.t("title")).toBe("Titel");
    root.changeLanguage("en");
    expect(view.t("title")).toBe("new");
    expect(pinned.t("title")).toBe("Titel");
    root.setPseudoLocalization({ enabled: true, accents: false, prefix: "<", suffix: ">" });
    expect(pinned.t("title")).toBe("<Titel>");
    root.setPseudoLocalization(false);
    expect(view.t("title")).toBe("new");
  });

  it.each(["en", "sv-SE", "fa", "ar-EG", "bn", "ar-EG-u-nu-latn"])("preserves Intl output for %s", lang => {
    const t = initLocL({ resources: { [lang]: { num: "{n}", inline: "{n, plural, other {#}}" } },
      fallbackLanguage: lang, useCache });
    const fmt = new Intl.NumberFormat(lang);
    for (const n of [0, -0, -12, 0, 1, 23, 999, 1000, 1.25, NaN, Infinity, 23, -0]) {
      expect(t.tt("num", { n })).toBe(fmt.format(n));
      expect(t.tt("inline", { n })).toBe(fmt.format(n));
    }
  });
});

it("reads live dictionaries and suffixes even after warming a key", () => {
  const en: Record<string, any> = { a: { b: { n: "{count}" } } };
  const t = initLocL({ resources: { en }, fallbackLanguage: "en" });
  const render = () => t.tt("a.b.n", { count: 2 });
  expect(render()).toBe("2");
  en.a.b.n = "new {count}";
  expect(render()).toBe("new 2");
  en["a.b"] = { n_other: "prefix" };
  expect(render()).toBe("prefix");
  en["a.b.n_=2"] = "exact";
  expect(render()).toBe("exact");
  delete en["a.b.n_=2"];
  delete en["a.b"];
  en["a.b.n"] = "literal";
  expect(render()).toBe("literal");
  Object.defineProperty(en, "a.b.n", { get: () => en.a.b.n });
  expect(render()).toBe("new 2");
  en.a.b.n = "updated";
  expect(render()).toBe("updated");
});

it("bounds path and template caches while preserving escaped braces and repeated misses", () => {
  const en: Record<string, string> = { close: "escaped \\}" };
  const onMissingKey = jest.fn();
  const t = initLocL({ resources: { en }, fallbackLanguage: "en", onMissingKey });
  for (let i = 0; i < 1100; i++) {
    en[`k.${i}`] = `${i} {v}`;
    expect(t.tt(`k.${i}`, { v: "yes" })).toBe(`${i} yes`);
  }
  expect(t["keyPlans"]!.size).toBeLessThanOrEqual(1000);
  expect(t["templateCache"].size).toBeLessThanOrEqual(1000);
  expect(t.tt("k.0", { v: "again" })).toBe("0 again");
  expect(t.tt("close")).toBe("escaped }");
  expect(t.tt("missing")).toBe("missing");
  expect(t.tt("missing")).toBe("missing");
  expect(onMissingKey).toHaveBeenCalledTimes(2);
});

it("leaves missing plural keys unformatted in pseudo-localization mode", () => {
  const t = initLocL({ resources: { en: { item_one: "one", plain: "x", plain_ordinal_one: "first" } },
    fallbackLanguage: "en", pseudoLocalization: true });
  expect(t.tt("item", { count: 2 })).toBe("item");
  expect(t.tt("plain", { count: 2, ordinal: true })).toBe("plain");
  expect(t.tt("plain", { count: 1, ordinal: true })).toBe("[!!! ƒíŕšţ !!!]");
});

it("guards inherited prototype keys without hiding explicit translations", () => {
  const t = initLocL({ fallbackLanguage: "en", resources: {
    en: { empty: null, allowed: { constructor: { label: "literal" } }, "nav.title": "full" }
  } });
  expect(t.tt("empty")).toBe("empty");
  expect(t.tt("constructor")).toBe("constructor");
  expect(t.tt("__proto__.toString", { count: 3 })).toBe("__proto__.toString");
  expect(t.tt("allowed.constructor.label", { count: 2 })).toBe("literal");
  expect(t.tt("allowed.constructor")).toEqual({ label: "literal" });
  expect(t.tt("nav.title", { count: 1 })).toBe("full");
  expect(t.tt("nav.title", { count: 2, ordinal: true })).toBe("full");
  expect(t["evaluateTemplate"](null)).toBeNull();
});

it("retains unmatched closing braces before compiled tokens", () => {
  const t = initLocL({ resources: { en: { txt: "} {name}" } }, fallbackLanguage: "en" });
  expect(t.t("txt", { name: "Alex" })).toBe("} Alex");
});

describe.each([true, false])("translation lookup with useCache=%s", useCache => {
  it("keeps pinned and inherited languages separate as resources change", () => {
    const tr = initLocL({
      resources: {
        en: { nav: { title: "Home", label_one: "One", label_other: "{count} items" } },
        de: { nav: { title: "Start", label_one: "Eins" } }
      },
      fallbackLanguage: "en", useCache
    });
    const nav = tr.withConfig({ scope: "nav" });
    const pinned = nav.withConfig({ language: "en" });
    for (const view of [nav, pinned]) {
      expect(view.t("title")).toBe("Home");
      expect(view.tt("label", { count: 1 })).toBe("One");
      expect(view.tt("label", { count: 3 })).toBe("3 items");
    }
    tr.changeLanguage("de");
    expect(nav.t("title")).toBe("Start");
    expect(pinned.t("title")).toBe("Home");
    expect(nav.tt("label", { count: 1 })).toBe("Eins");
    tr.addResource("en", "nav.label_=1", "Exact fallback");
    expect(nav.tt("label", { count: 1 })).toBe("Exact fallback");
    tr.addResources("de", { nav: { "label_=1": "Genau eins" } });
    expect(nav.tt("label", { count: 1 })).toBe("Genau eins");
    expect(pinned.tt("label", { count: 1 })).toBe("Exact fallback");
  });

  it("reads exact translations live and handles fractional counts and dotted prefixes", () => {
    let exact = "First";
    const en = {
      get "label_=2"() { return exact; },
      label_other: "Plural {count}",
      item_one: "{count} explicit",
      normal: "Count {count}",
      "a.b": { text: "Count {count}" },
      flag: "{value}"
    };
    const tr = initLocL({ resources: { en }, fallbackLanguage: "en", useCache });
    expect(tr.tt("label", { count: 2 })).toBe("First");
    exact = "Updated";
    expect(tr.tt("label", { count: 2 })).toBe("Updated");
    expect(tr.tt("label", { count: 1.5 })).toBe("Plural 1.5");
    expect(tr.tt("item_one", { count: 1 })).toBe("1 explicit");
    expect(tr.tt("normal", { count: 1.5 })).toBe("Count 1.5");
    expect(tr.tt("a.b.text", { count: 1.5 })).toBe("Count 1.5");
    expect(tr.tt("flag", { value: false })).toBe("false");
  });
});

it("retains namespace diagnostics for uncached development lookups", () => {
  const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
  try {
    const tr = initLocL({
      resources: { en: { nav: { title: "Page {count}" } }, de: {} },
      fallbackLanguage: "en", language: "de", devMode: true, useCache: false
    }).withConfig({ scope: "nav" });
    expect(tr.t("title", { count: 9 })).toBe("Page 9");
    expect(warn.mock.calls).toEqual(Array(3).fill(['[LocL] Missing namespace: "nav" in "de"']));
  } finally {
    warn.mockRestore();
  }
});
