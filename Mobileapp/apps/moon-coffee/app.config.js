const createConfig = require('@moon-coffee/mobile-common/config');

const config = createConfig('MoonCoffee', 'moon-coffee', 'mooncoffee', 'vn.mooncoffee.customer');

module.exports = {
  ...config,
  plugins: [
    ...config.plugins,
    ['expo-audio', { microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: false }],
  ],
};
