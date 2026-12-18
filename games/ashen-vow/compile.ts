import { execFileSync } from "node:child_process";
import { chmodSync } from "node:fs";

// Run explicitly when changing engine.rs. Ordinary arcade builds use the
// checked-in binary and do not need a Rust toolchain.
execFileSync(
  "rustc",
  [
    "engine.rs",
    "--edition",
    "2021",
    "--crate-type",
    "cdylib",
    "--target",
    "wasm32-unknown-unknown",
    "-C",
    "opt-level=3",
    "-C",
    "panic=abort",
    "-C",
    "strip=symbols",
    "-o",
    "engine.wasm",
  ],
  { cwd: import.meta.dirname, stdio: "inherit" },
);
chmodSync(new URL("engine.wasm", import.meta.url), 0o644);
