module.exports = {
  preset: '@react-native/jest-preset',
  testMatch: ['**/__tests__/**/*-test.[jt]s?(x)'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community|-async-storage)?|@react-native-vector-icons|@react-navigation)/)',
  ],
};
