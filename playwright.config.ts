import { defineConfig } from "@playwright/test";
// Backend reale per i test del Laboratorio: database usa e getta in .e2e-data, utente di prova.
// Storico (HOTFIX-01): import iniziale, piano applicato con changes --apply e righe pre-correzione.
const api = {
  DATABASE_PATH: ".e2e-data/atlante.sqlite",
  BACKUP_DIR: ".e2e-data/backups",
  PORT: "3100",
  COOKIE_SECURE: "false",
  LOG_LEVEL: "warn",
  ATLANTE_PASSWORD: "password-e2e-di-prova",
  // Ogni test sbaglia una volta di proposito: alziamo il limite solo per la suite.
  LOGIN_RATE_LIMIT: "30",
};
export default defineConfig({
  testDir: "e2e",
  use: {
    baseURL: "http://localhost:5173",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: [
    {
      command:
        "npm run build:server && rm -rf .e2e-data && node build/server/cli.js import src/data/demo.json && node build/server/cli.js changes e2e/fixtures/e2e-plan-storico.json --apply > /dev/null && node e2e/seed-legacy-history.mjs && node build/server/cli.js user:set e2e && node build/server/index.js",
      url: "http://127.0.0.1:3100/api/health",
      env: api,
      reuseExistingServer: false,
    },
    {
      command: "npm run dev -- --strictPort",
      url: "http://localhost:5173",
      env: { ATLANTE_API: "http://127.0.0.1:3100" },
      reuseExistingServer: true,
    },
    // VISUAL-01: fixture sintetica con la tassonomia RC2 (98 nodi, 497 voci), letta come file statico.
    {
      command: "npm run dev -- --port 5174 --strictPort --bypass-lock",
      url: "http://localhost:5174",
      env: { VITE_DATASET_URL: "/e2e/fixtures/visual-rc2.json" },
      reuseExistingServer: false,
    },
  ],
});
