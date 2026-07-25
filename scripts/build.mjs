import { readFile, mkdir } from "node:fs/promises"
import { context } from "esbuild"

const watch = process.argv.includes("--watch")
const metadata = await readFile(new URL("../src/metadata.txt", import.meta.url), "utf8")
await mkdir(new URL("../dist", import.meta.url), { recursive: true })

const buildContext = await context({
  entryPoints: [new URL("../src/index.ts", import.meta.url).pathname],
  outfile: new URL("../dist/read-frog-release.user.js", import.meta.url).pathname,
  bundle: true,
  format: "iife",
  target: ["safari17"],
  platform: "browser",
  charset: "utf8",
  legalComments: "inline",
  banner: { js: metadata.trimEnd() },
  loader: { ".png": "dataurl" },
  define: { "process.env.NODE_ENV": JSON.stringify(watch ? "development" : "production") },
  minify: !watch,
  sourcemap: watch ? "inline" : false,
  logLevel: "info",
})

if (watch) {
  await buildContext.watch()
  console.log("Watching userscript sources...")
} else {
  await buildContext.rebuild()
  await buildContext.dispose()
}
