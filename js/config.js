// Stillingar kosningakerfisins (Firebase-verkefnið hluthafakerfi).
// OWNER_EMAIL er alltaf admin, líka áður en notendur eru skráðir.
// Sama netfang stendur í öryggisreglunum (fallið isOwner).

export const firebaseConfig = {
  apiKey: "AIzaSyDW6UGU05IgrLlaKpa_N-gq9rEqPDVsD98",
  authDomain: "hluthafakerfi.firebaseapp.com",
  projectId: "hluthafakerfi",
  storageBucket: "hluthafakerfi.firebasestorage.app",
  messagingSenderId: "973355224100",
  appId: "1:973355224100:web:cddb82a4f4800c53ca1cb1"
};

export const OWNER_EMAIL = "davidscheving@gmail.com";

// Öll gögn kerfisins fara undir kosning/<MEETING> í Firestore.
export const ROOT = "kosning";
export const MEETING = "prufa";
