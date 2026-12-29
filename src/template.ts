import type { FormatterCall, TemplateChunk } from "./types.js";

export function compileTemplate(text: string, accent?: (value: string) => string): TemplateChunk[] {
  const formatLit = (str: string): string => {
    const unescaped = !str.includes("\\") ? str : str.replace(/\\([{}])/g, "$1");
    return accent ? accent(unescaped) : unescaped;
  };

  const chunks: TemplateChunk[] = [];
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
              const formatters: FormatterCall[] = pipeParts.map((segment) => {
                const colonIdx = segment.indexOf(":");
                return colonIdx === -1
                  ? { name: segment.trim(), args: [] }
                  : {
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

  // Prevent text duplication on unclosed curly brace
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

export function parseSelectCases(casesBody: string, accent?: (value: string) => string): Record<string, string> {
  const cases: Record<string, string> = {};
  let i = 0;
  while (i < casesBody.length) {
    while (i < casesBody.length && /\s/.test(casesBody[i])) { i++; }
    if (i >= casesBody.length) { break; }
    const keyStart = i;
    while (i < casesBody.length && casesBody[i] !== "{" && !/\s/.test(casesBody[i])) { i++; }
    const caseKey = casesBody.slice(keyStart, i).trim();
    while (i < casesBody.length && casesBody[i] !== "{") { i++; }
    if (casesBody[i] === "{") {
      let depth = 1;
      const bodyStart = i + 1;
      i++;
      while (i < casesBody.length && depth > 0) {
        if (casesBody[i] === "\\" && (casesBody[i + 1] === "{" || casesBody[i + 1] === "}")) {
          i += 2;
          continue;
        }
        if (casesBody[i] === "{") { depth++; }
        else if (casesBody[i] === "}") { depth--; }
        i++;
      }
      let caseText = casesBody.slice(bodyStart, i - 1).trim();
      if (accent) {
        caseText = accent(caseText);
      }
      if (caseKey) { cases[caseKey] = caseText; }
    }
  }
  return cases;
}
