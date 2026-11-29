import fs from 'node:fs';
import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { buildSecurityHeaders } from './src/utils/csp';

/** Emit `_headers` for static hosts (Netlify / Cloudflare Pages) after each build. */
function staticHostHeaders(headers: Record<string, string>): Plugin {
  return {
    name: 'stockiq-static-security-headers',
    apply: 'build',
    writeBundle() {
      const outputDir = path.resolve(__dirname, 'dist');
      fs.mkdirSync(outputDir, { recursive: true });
      const lines = [
        '# Generated at build time. Do not edit by hand.',
        '/*',
        ...Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`),
        '',
      ];
      fs.writeFileSync(path.join(outputDir, '_headers'), lines.join('\n'));
    },
  };
}

/**
 * Vercel cannot interpolate env vars into `vercel.json` headers, so the HTTP CSP
 * there allows any HTTPS origin. This build-time meta policy narrows the
 * effective connect-src to the exact API origin supplied via VITE_API_URL.
 * `frame-ancestors` is omitted because browsers ignore it in meta policies;
 * X-Frame-Options is set as a real HTTP header on every host.
 */
function vercelCspMeta(csp: string): Plugin {
  const metaCsp = csp
    .split('; ')
    .filter((directive) => !directive.startsWith('frame-ancestors'))
    .join('; ')
    .replace(/"/g, '&quot;');

  return {
    name: 'stockiq-vercel-csp-meta',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        /<head>/i,
        `<head>\n    <meta http-equiv="Content-Security-Policy" content="${metaCsp}" />`,
      );
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const apiUrl = process.env.VITE_API_URL ?? env.VITE_API_URL;

  if (!apiUrl) {
    throw new Error('VITE_API_URL must be set in the build environment');
  }

  const devHeaders = buildSecurityHeaders({ apiUrl, isProduction: false });
  const productionHeaders = buildSecurityHeaders({ apiUrl, isProduction: true });

  return {
    plugins: [
      react(),
      staticHostHeaders(productionHeaders),
      vercelCspMeta(productionHeaders['Content-Security-Policy']),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      port: 5173,
      host: true,
      headers: devHeaders,
    },
    preview: {
      port: 4173,
      headers: productionHeaders,
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (
              id.includes('node_modules/recharts') ||
              id.includes('node_modules/d3-') ||
              id.includes('node_modules/victory-vendor')
            ) {
              return 'charts';
            }
            if (
              id.includes('node_modules/react-dom') ||
              id.includes('node_modules/react/') ||
              id.includes('node_modules/scheduler')
            ) {
              return 'react-vendor';
            }
            return undefined;
          },
        },
      },
    },
  };
});
