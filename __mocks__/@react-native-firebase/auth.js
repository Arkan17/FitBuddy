// Jest stand-in for native Firebase Auth: nobody is signed in.
const auth = { currentUser: null };
module.exports = {
  getAuth: jest.fn(() => auth),
  onAuthStateChanged: jest.fn(() => () => {}),
  signInWithCredential: jest.fn(),
  createUserWithEmailAndPassword: jest.fn(),
  signInWithEmailAndPassword: jest.fn(),
  sendPasswordResetEmail: jest.fn(),
  signOut: jest.fn(async () => {}),
  deleteUser: jest.fn(async () => {}),
  GoogleAuthProvider: { credential: jest.fn() },
  AppleAuthProvider: { credential: jest.fn() },
};
