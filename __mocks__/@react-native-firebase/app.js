// Jest stand-in for the native Firebase app module; tests that need data mock src/services/firebase.
module.exports = { getApp: jest.fn(() => ({})) };
