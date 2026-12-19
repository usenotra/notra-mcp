import module from "node:module";

module.enableCompileCache?.();
await import("./http-server.js");
