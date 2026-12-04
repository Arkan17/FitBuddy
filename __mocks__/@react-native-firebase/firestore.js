// Jest stand-in for native Firestore. Calls reject so nothing pretends to have saved.
const offline = jest.fn(async () => {
  throw Object.assign(new Error('Firestore is not available in tests'), { code: 'firestore/unavailable' });
});
module.exports = {
  getFirestore: jest.fn(() => ({})),
  collection: jest.fn(() => ({})),
  doc: jest.fn(() => ({})),
  getDoc: offline,
  getDocs: offline,
  setDoc: offline,
  deleteDoc: offline,
  updateDoc: offline,
  runTransaction: offline,
  writeBatch: jest.fn(() => ({ set: jest.fn(), delete: jest.fn(), update: jest.fn(), commit: offline })),
  query: jest.fn(() => ({})),
  where: jest.fn(() => ({})),
  serverTimestamp: jest.fn(() => new Date()),
  Timestamp: { fromDate: (d) => ({ toDate: () => d }) },
};
