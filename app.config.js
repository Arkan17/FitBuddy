/**
 * app.json holds the config. This only swaps in the Firebase files on EAS, where they come from
 * file environment variables (they are kept out of git): GOOGLE_SERVICES_JSON and GOOGLE_SERVICE_INFO_PLIST.
 */
module.exports = ({ config }) => ({
  ...config,
  android: { ...config.android, googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? config.android.googleServicesFile },
  ios: { ...config.ios, googleServicesFile: process.env.GOOGLE_SERVICE_INFO_PLIST ?? config.ios.googleServicesFile },
});
