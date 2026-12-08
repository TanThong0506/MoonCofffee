const createConfig = require('@moon-coffee/mobile-common/config');

const config = createConfig('MoonStaff', 'moon-staff', 'moonstaff', 'vn.mooncoffee.staff');

module.exports = {
  ...config,
  plugins: [
    ...config.plugins,
    ['expo-audio', { microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: false }],
  ],
};
