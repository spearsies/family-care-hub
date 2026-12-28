// Lets `node --experimental-strip-types` load app modules for tests (Node 22.13+).
import { register } from "node:module";
register("./ts-resolve-hooks.mjs", import.meta.url);
