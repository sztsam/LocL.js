#!/usr/bin/env node
import { pathToFileURL } from "node:url";
import { runCli } from "./index.js";

export * from "./index.js";

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  runCli().then(code => { process.exitCode = code; });
}
