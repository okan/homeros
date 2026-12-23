import { defineManifest } from '@crxjs/vite-plugin';
import pkg from './package.json';

// Tighter than the MV3 default: the new tab page and the background worker load everything from
// the extension itself and can't connect anywhere
const EXTENSION_PAGES_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

export default defineManifest(({ command }) => ({
  manifest_version: 3,
  name: 'Homeros',
  version: pkg.version,
  description: 'Your "New Tab" page',
  // activeTab and contextMenus show no install warning, so updating doesn't disable the extension
  permissions: ['storage', 'favicon', 'activeTab', 'contextMenus'],
  chrome_url_overrides: {
    newtab: 'index.html',
  },
  action: {
    default_title: 'Save page to Homeros',
  },
  background: {
    service_worker: 'src/background.ts',
    type: 'module',
  },
  icons: {
    '128': 'icon-128.png',
  },
  // Not in dev: the dev server's hot reload needs to reach localhost
  ...(command === 'build'
    ? { content_security_policy: { extension_pages: EXTENSION_PAGES_CSP } }
    : {}),
}));
