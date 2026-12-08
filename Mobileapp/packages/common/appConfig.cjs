const { existsSync } = require('node:fs');
const { resolve } = require('node:path');

module.exports = function createConfig(name, slug, scheme, bundleId) {
  const envFile = resolve(__dirname, '../../.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const apiOrigin = process.env.MOON_API_URL?.trim();
  const customerOrigin = process.env.MOON_CUSTOMER_URL?.trim();
  const allowLocalHttp = process.env.MOON_LOCAL_HTTP === '1';
  if (apiOrigin) {
    const url = new URL(apiOrigin);
    if (url.username || url.password || url.search || url.hash) {
      throw new Error('MOON_API_URL phải là địa chỉ backend.');
    }
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && allowLocalHttp)) {
      throw new Error('Dùng HTTPS cho backend hoặc bật MOON_LOCAL_HTTP=1 để thử qua mạng nội bộ.');
    }
  }
  return {
    name, slug, scheme, version: '1.0.0', orientation: 'portrait', userInterfaceStyle: 'light',
    icon: './assets/icon.png',
    ios: {
      bundleIdentifier: bundleId,
      ...(allowLocalHttp && { infoPlist: {
        NSLocalNetworkUsageDescription: 'Kết nối backend MOON COFFEE trong mạng nội bộ.',
        NSAppTransportSecurity: { NSAllowsArbitraryLoads: true },
      } }),
    },
    android: { package: bundleId },
    web: { bundler: 'metro', favicon: './assets/icon.png' },
    plugins: [
      'expo-secure-store',
      ['expo-image-picker', { photosPermission: 'Cho phép MOON COFFEE chọn ảnh từ thư viện.', microphonePermission: false }],
      ...(slug === 'moon-coffee'
        ? [['expo-camera', { cameraPermission: 'Cho phép MoonCoffee quét mã QR tại bàn.', recordAudioAndroid: false }]] : []),
      ...(allowLocalHttp ? [['expo-build-properties', { android: { usesCleartextTraffic: true } }]] : []),
    ],
    extra: { apiOrigin, customerOrigin },
  };
};
