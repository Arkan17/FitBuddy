module.exports = {
  preset: '@react-native/jest-preset',
  // Screen tests render whole screens; under a full parallel run they can pass 5 s on slower machines.
  testTimeout: 20000,
  testMatch: ['**/__tests__/**/*-test.[jt]s?(x)'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community|-async-storage)?|@react-native-vector-icons|@react-navigation)/)',
  ],
};
