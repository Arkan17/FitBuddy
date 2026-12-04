/** iOS home-screen widget (streak, water, today's workout). Built by @bacons/apple-targets during prebuild. */
/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = () => ({
  type: 'widget',
  name: 'FitBuddyWidget',
  bundleIdentifier: '.widget',
  deploymentTarget: '16.4',
  entitlements: {
    'com.apple.security.application-groups': ['group.com.fitbuddy'],
  },
});
