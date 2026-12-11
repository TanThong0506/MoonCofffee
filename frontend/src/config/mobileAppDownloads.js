const releaseAsset = (fileName) =>
  `https://github.com/TanThong0506/MoonCofffee/releases/latest/download/${fileName}`;

export const MOBILE_APP_DOWNLOADS = {
  customer: releaseAsset('mooncoffee-customer.apk'),
  staff: releaseAsset('mooncoffee-staff.apk'),
  management: releaseAsset('mooncoffee-manager.apk'),
};
