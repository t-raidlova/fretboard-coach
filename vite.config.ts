import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// Content Security Policy for the built app. Everything is served from the app's own origin:
// no external scripts, styles, fonts or requests. Audio from the microphone is analysed
// in the browser and never leaves the device. Added only to the build, because the dev
// server injects inline scripts for hot reload.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "media-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

const csp = (): Plugin => ({
  name: 'csp',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
})

export default defineConfig({
  // Relative paths, so the build works on GitHub Pages (/<repo>/) and on a custom domain.
  base: './',
  plugins: [react(), csp()],
  build: { sourcemap: false },
})
