/**
 * FitBuddy's Android tweaks, applied on every `expo prebuild` so android/ never needs hand edits.
 *  - Lets React Native Firebase's Kotlin read Firebase's newer SDK metadata.
 *  - Uses the team debug keystore (its SHA-1 is registered in Firebase, so Google sign-in works in dev builds).
 *  - Lets the workout alarm show over the lock screen, and lets the app open WhatsApp for sharing lists.
 */
const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod, withProjectBuildGradle } = require('expo/config-plugins');

const KOTLIN_FLAG = `
// FitBuddy: React Native Firebase modules read Firebase SDKs built with a newer Kotlin.
subprojects {
    if (project.name.startsWith("react-native-firebase")) {
        tasks.withType(org.jetbrains.kotlin.gradle.tasks.KotlinCompile).configureEach {
            compilerOptions.freeCompilerArgs.add("-Xskip-metadata-version-check")
        }
    }
}
`;

const withKotlinFlag = (config) =>
  withProjectBuildGradle(config, (c) => {
    if (!c.modResults.contents.includes('-Xskip-metadata-version-check')) c.modResults.contents += KOTLIN_FLAG;
    return c;
  });

const withDebugKeystore = (config) =>
  withDangerousMod(config, [
    'android',
    (c) => {
      const from = path.join(c.modRequest.projectRoot, 'keystores', 'debug.keystore');
      if (fs.existsSync(from)) fs.copyFileSync(from, path.join(c.modRequest.platformProjectRoot, 'app', 'debug.keystore'));
      return c;
    },
  ]);

const withManifestTweaks = (config) =>
  withAndroidManifest(config, (c) => {
    const manifest = c.modResults.manifest;
    const activity = manifest.application?.[0]?.activity?.find((a) => a.$['android:name'] === '.MainActivity');
    if (activity) {
      activity.$['android:showWhenLocked'] = 'true';
      activity.$['android:turnScreenOn'] = 'true';
    }
    manifest.queries = manifest.queries ?? [{}];
    const q = manifest.queries[0];
    q.package = q.package ?? [];
    for (const name of ['com.whatsapp', 'com.google.android.apps.healthdata']) {
      if (!q.package.some((p) => p.$['android:name'] === name)) q.package.push({ $: { 'android:name': name } });
    }
    return c;
  });

module.exports = (config) => withManifestTweaks(withDebugKeystore(withKotlinFlag(config)));
