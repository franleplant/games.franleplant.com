import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// The room worker only needs engine.wasm. The client also loads motion.wasm.
const check = process.argv.includes("--check");
const output = check ? mkdtempSync(join(tmpdir(), "fusefall-")) : import.meta.dirname;
try {
  for (const name of ["engine", "motion"]) {
    const binary = join(output, name + ".wasm");
    execFileSync(
      "rustc",
      [
        name + ".rs",
        "--edition",
        "2021",
        "--crate-type",
        "cdylib",
        "--target",
        "wasm32-unknown-unknown",
        "-C",
        name === "engine" ? "opt-level=3" : "opt-level=s",
        // Each instance fits in one 64 KiB memory page with a 32 KiB stack.
        "-C",
        "link-arg=-zstack-size=32768",
        "-C",
        "panic=abort",
        "-C",
        "strip=symbols",
        "-o",
        binary,
      ],
      { cwd: import.meta.dirname, stdio: "inherit" },
    );
    if (check) {
      if (!readFileSync(binary).equals(readFileSync(join(import.meta.dirname, name + ".wasm")))) {
        throw new Error(
          name + ".wasm differs from the rebuild. Check the Rust version and recompile.",
        );
      }
      console.log(name + ".wasm matches its Rust sources");
    } else chmodSync(binary, 0o644);
  }
} finally {
  if (check) rmSync(output, { recursive: true });
}
