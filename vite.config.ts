import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { VitePWA } from 'vite-plugin-pwa'

// The jade table colour, as in src/index.css
const BACKGROUND = '#0c3a2c'

// https://vite.dev/config/
export default defineConfig({
    plugins: [
        react(),
        basicSsl(),
        VitePWA({
            strategies: 'injectManifest',
            srcDir: 'src',
            filename: 'sw.js',
            // main.tsx registers it, and only on the website
            injectRegister: false,
            injectManifest: {
                // The Expert's model (.bin) is left out on purpose, see sw.js
                globPatterns: ['**/*.{js,css,html,woff2,svg,png,wasm}'],
                globIgnores: ['bigtwo.png'],
            },
            manifest: {
                name: 'Big Two',
                short_name: 'Big Two',
                description: 'Play Big Two with friends or bots, and review your moves.',
                display: 'standalone',
                theme_color: BACKGROUND,
                background_color: BACKGROUND,
                icons: [
                    { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
                    { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
                    { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
                ],
            },
        }),
    ],
})
