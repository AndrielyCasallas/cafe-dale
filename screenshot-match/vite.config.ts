// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  vite: { plugins: [VitePWA({
    strategies: 'generateSW', outDir: 'dist/client', filename: 'sw.js', registerType: 'autoUpdate', injectRegister: null,
    devOptions: { enabled: false },
    manifest: { name: 'Cosecha Conecta', short_name: 'Cosecha', lang: 'es', start_url: '/', scope: '/', display: 'standalone', theme_color: '#153f32', background_color: '#f7f9f8', icons: [{src:'/icons/icon-192.png',sizes:'192x192',type:'image/png'},{src:'/icons/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any maskable'}] },
    workbox: { navigateFallback: null, globPatterns: ['**/*.{js,css,png,svg,ico,woff2}'], maximumFileSizeToCacheInBytes: 4000000,
      runtimeCaching: [
        {urlPattern: ({request,url})=>request.mode==='navigate' && !url.pathname.startsWith('/~oauth'),handler:'NetworkFirst',options:{networkTimeoutSeconds:4}},
        {urlPattern: ({url,sameOrigin})=>sameOrigin && /\/assets\/.*[-.][a-zA-Z0-9_-]{8,}\.(js|css|woff2)$/.test(url.pathname),handler:'CacheFirst'},
      ],
    },
  })] },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
