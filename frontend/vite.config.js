import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { networkInterfaces } from 'node:os'

function localNetworks() {
  return {
    name: 'moon-local-networks',
    configureServer(server) {
      server.middlewares.use('/__mooncoffee/lan-networks', (request, response) => {
        const client = (request.socket.remoteAddress || '').replace(/^::ffff:/, '');
        if (request.method !== 'GET' || (client !== '::1' && !client.startsWith('127.'))) {
          response.writeHead(404).end();
          return;
        }
        const networks = Object.entries(networkInterfaces()).filter(([name]) => networkPriority(name) > 0).flatMap(([name, addresses]) =>
          (addresses ?? []).filter(({ family, internal, address }) => family === 'IPv4' && !internal
            && /^(?:10\.|172\.(?:1[6-9]|2\d|3[01])\.|192\.168\.)/.test(address)).map(({ address, cidr, netmask }) => ({
            name, address, range: cidr && `${address.split('.').map((octet, index) => Number(octet)
              & Number(netmask.split('.')[index])).join('.')}/${cidr.split('/')[1]}`,
          }))).sort((a, b) => networkPriority(b.name) - networkPriority(a.name));
        response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        response.end(JSON.stringify(networks));
      });
    },
  };
}

function networkPriority(name) {
  if (/wi[- ]?fi|wlan|wireless/i.test(name)) return 2;
  if (/vmware|virtual|vethernet|vpn|radmin|loopback/i.test(name)) return 0;
  return 1;
}

// https://vite.dev/config/
export default defineConfig({
  server: { host: true },
  // Pre-bundle the entry used by dialogs that render through createPortal.
  optimizeDeps: { include: ['react-dom'] },
  plugins: [
    localNetworks(),
    react(),
    tailwindcss(),
  ],
  // BÙA HỘ MỆNH CHỐNG LỖI SOCKJS Ở ĐÂY ANH NHÉ:
  define: {
    global: 'window',
  },
})
