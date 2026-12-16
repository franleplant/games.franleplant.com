const fixed = (n: number) => String(n).padStart(2, "0");

export function format(seconds: number) {
  const x = Math.round(seconds * 100);
  return fixed(Math.floor(x / 6000)) + ":" + fixed(Math.floor(x / 100) % 60) + "." + fixed(x % 100);
}
