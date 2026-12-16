import { context } from "esbuild";

const server = await context({ write: false });
const { port } = await server.serve({ servedir: "site", host: "127.0.0.1", port: 4173 });
console.log(`Arcade running at http://127.0.0.1:${port}/`);
