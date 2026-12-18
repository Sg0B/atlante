import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
const api = process.env.ATLANTE_API ?? "http://127.0.0.1:3000";
export default defineConfig({
  plugins: [react()],
  // In sviluppo /api viene inoltrato al server Fastify locale (npm run dev:server).
  // changeOrigin false: l'Host resta quello del browser e il controllo Origin del server lo accetta.
  server: { proxy: { "/api": { target: api, changeOrigin: false } } },
  preview: { proxy: { "/api": { target: api, changeOrigin: false } } },
});
