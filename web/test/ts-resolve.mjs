// Lets `node --test` run web/src TypeScript directly: resolves "@/x" and extensionless relative imports to .ts/.tsx.
import { register } from "node:module";
register("data:text/javascript," + encodeURIComponent(`
  import { existsSync } from "node:fs";
  import { fileURLToPath, pathToFileURL } from "node:url";
  const SRC = ${JSON.stringify(new URL("../src/", import.meta.url).href)};
  export async function resolve(spec, ctx, next) {
    let s = spec.startsWith("@/") ? SRC + spec.slice(2) : spec;
    if ((s.startsWith(".") || s.startsWith("file:")) && !/\.[cm]?[jt]sx?$/.test(s)) {
      for (const ext of [".ts", ".tsx", "/index.ts"]) {
        const u = new URL(s + ext, ctx.parentURL);
        if (existsSync(fileURLToPath(u))) return next(u.href, ctx);
      }
    }
    return next(s, ctx);
  }
`));
