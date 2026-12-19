import { execFileSync } from "node:child_process";
import { chmodSync } from "node:fs";

// Run explicitly when changing Rust sources. Ordinary arcade builds use the
// checked-in binary and do not need a Rust toolchain.
for (const name of ["engine", "rig"]) {
  execFileSync(
    "rustc",
    [
      `${name}.rs`,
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
      `${name}.wasm`,
    ],
    { cwd: import.meta.dirname, stdio: "inherit" },
  );
  chmodSync(new URL(`${name}.wasm`, import.meta.url), 0o644);
}
