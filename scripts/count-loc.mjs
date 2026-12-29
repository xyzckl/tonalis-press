import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === "dist" || entry.name === ".cache") continue;
      walk(full, out);
    } else if (/\.(ts|tsx|css)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function stripComments(code, isCss) {
  let out = "";
  let i = 0;
  const n = code.length;
  let state = "code"; // code | sq | dq | tpl | line | block
  while (i < n) {
    const c = code[i];
    const next = code[i + 1];
    if (state === "code") {
      if (!isCss && c === "/" && next === "/") {
        state = "line";
        i += 2;
        continue;
      }
      if (c === "/" && next === "*") {
        state = "block";
        i += 2;
        continue;
      }
      if (c === "'") {
        state = "sq";
        out += c;
        i++;
        continue;
      }
      if (c === '"') {
        state = "dq";
        out += c;
        i++;
        continue;
      }
      if (!isCss && c === "`") {
        state = "tpl";
        out += c;
        i++;
        continue;
      }
      out += c;
      i++;
    } else if (state === "line") {
      if (c === "\n") {
        state = "code";
        out += "\n";
      }
      i++;
    } else if (state === "block") {
      if (c === "*" && next === "/") {
        state = "code";
        i += 2;
        continue;
      }
      if (c === "\n") out += "\n";
      i++;
    } else if (state === "sq") {
      out += c;
      if (c === "\\" && i + 1 < n) {
        out += next;
        i += 2;
        continue;
      }
      if (c === "'" || c === "\n") state = "code";
      i++;
    } else if (state === "dq") {
      out += c;
      if (c === "\\" && i + 1 < n) {
        out += next;
        i += 2;
        continue;
      }
      if (c === '"' || c === "\n") state = "code";
      i++;
    } else if (state === "tpl") {
      out += c;
      if (c === "\\" && i + 1 < n) {
        out += next;
        i += 2;
        continue;
      }
      if (c === "`") state = "code";
      i++;
    }
  }
  return out;
}

function countFile(file) {
  const raw = readFileSync(file, "utf8");
  const stripped = stripComments(raw, file.endsWith(".css"));
  const rawLines = raw.split(/\r?\n/).length;
  const effLines = stripped.split(/\r?\n/).filter((l) => l.trim().length > 0).length;
  return { rawLines, effLines };
}

function summarize(rootDir) {
  const files = walk(rootDir).sort();
  let totalRaw = 0;
  let totalEff = 0;
  const byGroup = {};
  const details = [];
  for (const f of files) {
    const { rawLines, effLines } = countFile(f);
    totalRaw += rawLines;
    totalEff += effLines;
    const parts = f.split(sep);
    const group = parts.slice(0, Math.min(3, parts.length - 1)).join("/");
    byGroup[group] = (byGroup[group] || 0) + effLines;
    details.push({ file: f.replace(/\\/g, "/"), effLines, rawLines });
  }
  return { fileCount: files.length, totalEff, totalRaw, byGroup, details };
}

const srcSummary = summarize("src");
const testSummary = summarize("tests");

if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ src: srcSummary, tests: testSummary }, null, 2));
} else {
  console.log("=== First-Party Production Source (src/**/*.{ts,tsx,css}) ===");
  console.log(`Files: ${srcSummary.fileCount} | Effective LOC: ${srcSummary.totalEff} | Raw LOC: ${srcSummary.totalRaw}`);
  console.log("By directory group:");
  for (const [k, v] of Object.entries(srcSummary.byGroup).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${String(v).padStart(6)}  ${k}`);
  }
  console.log("\n=== Test Source (tests/**/*.{ts,tsx,css}) ===");
  console.log(`Files: ${testSummary.fileCount} | Effective LOC: ${testSummary.totalEff} | Raw LOC: ${testSummary.totalRaw}`);
}
