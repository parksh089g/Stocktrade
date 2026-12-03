// 웹앱 빌드 설정. 개발: npm run dev, 데모 데이터로 화면 보기: npm run demo, 시험: npm test
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// 기본 매매 종목과 이름은 엔진과 같은 목록(config/universe.toml)에서 읽어 빌드에 넣는다.
// 형식이 단순해서([[KR]] 아래 symbol = "...", name = "...") TOML 라이브러리 없이 읽는다.
interface TomlRow {
  market: string;
  symbol: string;
  name: string;
  exchange: string | null;
}

function defaultUniverse(): TomlRow[] {
  const path = fileURLToPath(new URL("../config/universe.toml", import.meta.url));
  const out: TomlRow[] = [];
  let block: Partial<TomlRow> | null = null;
  const flush = () => {
    if (block?.market && block.symbol) {
      out.push({ market: block.market, symbol: block.symbol, name: block.name ?? "", exchange: block.exchange ?? null });
    }
    block = null;
  };
  for (const raw of readFileSync(path, "utf8").split("\n")) {
    const line = raw.trim();
    const head = /^\[\[(\w+)\]\]/.exec(line);
    if (head) {
      flush();
      block = { market: head[1] };
      continue;
    }
    const m = /^(symbol|name|exchange)\s*=\s*"([^"]*)"/.exec(line);
    if (m && block) block[m[1] as "symbol" | "name" | "exchange"] = m[2];
  }
  flush();
  return out;
}

function symbolNames(rows: TomlRow[]): Record<string, string> {
  return Object.fromEntries(rows.filter((r) => r.name).map((r) => [r.symbol, r.name]));
}

const DEFAULT_UNIVERSE = defaultUniverse();

function appVersion(): string {
  try {
    return execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

export default defineConfig({
  define: {
    __SYMBOL_NAMES__: JSON.stringify(symbolNames(DEFAULT_UNIVERSE)),
    __DEFAULT_UNIVERSE__: JSON.stringify(DEFAULT_UNIVERSE),
    __APP_VERSION__: JSON.stringify(appVersion()),
    __BUILT_AT__: JSON.stringify(new Date().toISOString()),
  },
  esbuild: { jsx: "automatic", jsxImportSource: "preact" },
  build: { target: "es2022" },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
