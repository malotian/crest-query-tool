import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import https from 'https'
import http from 'http'

// Dynamic proxy plugin: intercepts /monitoring/* in dev and forwards to
// whatever host the browser sends in the X-Proxy-Target header.
// This avoids CORS — the browser talks only to localhost.
function dynamicProxyPlugin() {
  return {
    name: 'dynamic-proxy',
    configureServer(server: any) {
      server.middlewares.use('/monitoring', (req: any, res: any, next: any) => {
        const target = req.headers['x-proxy-target'] as string | undefined;
        if (!target) return next();

        let targetUrl: URL;
        try { targetUrl = new URL(target); } catch { return next(); }

        const forwardPath = '/monitoring' + (req.url || '');
        const headers: Record<string, any> = { ...req.headers };
        delete headers['x-proxy-target'];
        delete headers['host'];
        headers['host'] = targetUrl.hostname;

        const options = {
          hostname: targetUrl.hostname,
          port: targetUrl.port || (targetUrl.protocol === 'https:' ? 443 : 80),
          path: forwardPath,
          method: req.method || 'GET',
          headers,
          rejectUnauthorized: false,
        };

        const protocol = targetUrl.protocol === 'https:' ? https : http;
        const proxyReq = protocol.request(options, (proxyRes: any) => {
          res.writeHead(proxyRes.statusCode || 200, {
            ...proxyRes.headers,
            'access-control-allow-origin': '*',
          });
          proxyRes.pipe(res, { end: true });
        });
        proxyReq.on('error', (err: Error) => {
          res.writeHead(502, { 'Content-Type': 'text/plain' });
          res.end('Proxy error: ' + err.message);
        });
        req.pipe(proxyReq, { end: true });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), dynamicProxyPlugin()],
});
