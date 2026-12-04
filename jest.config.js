module.exports = {
  preset: 'jest-expo',
  // Screen tests render whole screens; under a full parallel run they can pass 5 s on slower machines.
  testTimeout: 20000,
  testMatch: ['**/__tests__/**/*-test.[jt]s?(x)'],
  testPathIgnorePatterns: ['/node_modules/', '/cloudflare/'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-native-async-storage|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|expo-router|standard-navigation|zustand|zod))',
  ],
};
