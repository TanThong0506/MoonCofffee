const createConfig = require('@moon-coffee/mobile-common/config');

const config = createConfig('MoonManager', 'moon-manager', 'moonmanager', 'vn.mooncoffee.manager');

module.exports = {
  ...config,
  plugins: [
    ...config.plugins,
    ['expo-audio', { microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: false }],
  ],
};
