import { execFileSync } from "node:child_process";
import { chmodSync, rmSync } from "node:fs";

// Run explicitly when changing Rust sources. Ordinary arcade builds use the
// checked-in binaries and do not need a Rust toolchain.
const target = "wasm32-unknown-unknown";
const options = { cwd: import.meta.dirname, stdio: "inherit" } as const;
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
      target,
      "-C",
      "opt-level=3",
      "-C",
      "panic=abort",
      "-C",
      "strip=symbols",
      "-o",
      `${name}.wasm`,
    ],
    options,
  );
  chmodSync(new URL(`${name}.wasm`, import.meta.url), 0o644);
}

// Emit declarations alongside the web glue. Pass the binary loader's bytes
// to initSync({ module: bytes }) so the arcade never fetches a sidecar.
execFileSync("cargo", ["build", "--target", target, "--release"], options);
execFileSync(
  "wasm-bindgen",
  [
    "--target",
    "web",
    "--out-dir",
    "pkg",
    "--omit-default-module-path",
    `target/${target}/release/ashen_vow.wasm`,
  ],
  options,
);
// The raw module declaration shadows the arcade's "*.wasm" bytes type.
rmSync(new URL("pkg/ashen_vow_bg.wasm.d.ts", import.meta.url), { force: true });
