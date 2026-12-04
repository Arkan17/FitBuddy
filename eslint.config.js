// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const globals = require('globals');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/*', 'android/*', 'ios/*', 'cloudflare/*', 'coverage/*'] },
  {
    // These rules check code for the React Compiler, which FitBuddy doesn't turn on. The
    // classic `useRef(new Animated.Value(0)).current` pattern trips them, so keep them as hints.
    rules: {
      'react-hooks/refs': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/purity': 'warn',
    },
  },
  {
    files: ['__mocks__/**', '**/__tests__/**', 'jest.*.js'],
    languageOptions: { globals: { ...globals.jest } },
  },
]);
