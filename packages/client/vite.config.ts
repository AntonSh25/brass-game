import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    // LAN-доступ — только по явному опт-ину через `pnpm dev:lan` (передаёт
    // --host флагом Vite CLI, см. корневой package.json) — НЕ здесь по
    // умолчанию: `pnpm dev` должен слушать только localhost (замечание
    // контроллера/security review: неограниченный host:true в конфиге
    // расширяет поверхность атаки без явного согласия того, кто запускает).
    port: 5173,
    proxy: {
      '/ws': {
        target: 'ws://localhost:2567',
        ws: true,
      },
    },
  },
});
