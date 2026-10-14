module.exports = {
  root: true,
  extends: '@react-native',
  // Supabase Edge Functions run on Deno, not React Native.
  ignorePatterns: ['supabase/functions/'],
};
