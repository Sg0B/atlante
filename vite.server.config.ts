import { defineConfig } from "vite";
// Bundle Node del backend: TypeScript compilato, dipendenze lasciate in node_modules.
export default defineConfig({
  publicDir: false,
  build: {
    ssr: true,
    outDir: "build/server",
    emptyOutDir: true,
    target: "node24",
    rollupOptions: {
      input: {
        index: "server/index.ts",
        cli: "server/cli.ts",
        leggimenu: "tools/leggimenu/cli.ts",
      },
      output: { entryFileNames: "[name].js" },
    },
  },
});
