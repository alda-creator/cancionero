const { readFileSync } = require("node:fs");
const path = require("node:path");
const {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails
} = require("@firebase/rules-unit-testing");
const {
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc
} = require("firebase/firestore");

const PROJECT_ID = "demo-cancionero-rules";
const RULES = readFileSync(path.resolve(__dirname, "../firestore.rules"), "utf8");
const ADMIN_EMAIL = "aldairmireles11@gmail.com";

let testEnv;

function googleUser(uid = "google-user", email = "usuario@gmail.com", verified = true) {
  return testEnv.authenticatedContext(uid, {
    email,
    email_verified: verified,
    firebase: {
      identities: { "google.com": [email] },
      sign_in_provider: "google.com"
    }
  }).firestore();
}

function adminUser() {
  return googleUser("admin-user", ADMIN_EMAIL, true);
}

function communitySong(title = "Canción comunitaria") {
  return { title, isOfficial: false, rawText: "Letra comunitaria" };
}

function officialSong() {
  return {
    title: "Canto oficial",
    isOfficial: true,
    officialCatalog: { collectionTitle: "Himnario ID7", number: 1 },
    rawText: "Letra oficial"
  };
}

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: RULES }
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, "songs", "community_1"), communitySong());
    await setDoc(doc(db, "songs", "official_test_1"), officialSong());
  });
});

after(async () => {
  if (testEnv) await testEnv.cleanup();
});

describe("Reglas Firestore Cancionero - producción", () => {
  it("permite lectura pública de canciones", async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(db, "songs", "community_1")));
    await assertSucceeds(getDoc(doc(db, "songs", "official_test_1")));
  });

  it("deniega escritura a visitantes sin sesión", async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(setDoc(doc(db, "songs", "community_new"), communitySong()));
    await assertFails(updateDoc(doc(db, "songs", "community_1"), { title: "Cambio" }));
    await assertFails(deleteDoc(doc(db, "songs", "community_1")));
  });

  it("permite a Google verificado crear y editar canciones comunitarias", async () => {
    const db = googleUser();
    await assertSucceeds(setDoc(doc(db, "songs", "community_new"), communitySong("Nueva")));
    await assertSucceeds(updateDoc(doc(db, "songs", "community_1"), { title: "Editada" }));
    await assertFails(deleteDoc(doc(db, "songs", "community_1")));
  });

  it("deniega escritura a Google no verificado", async () => {
    const db = googleUser("unverified", "no-verificado@gmail.com", false);
    await assertFails(setDoc(doc(db, "songs", "community_unverified"), communitySong()));
    await assertFails(updateDoc(doc(db, "songs", "community_1"), { title: "Cambio" }));
    await assertFails(deleteDoc(doc(db, "songs", "community_1")));
  });

  it("deniega cambios de canciones oficiales a usuarios normales", async () => {
    const db = googleUser();
    await assertFails(setDoc(doc(db, "songs", "official_nuevo"), officialSong()));
    await assertFails(updateDoc(doc(db, "songs", "official_test_1"), { title: "Alterado" }));
    await assertFails(updateDoc(doc(db, "songs", "official_test_1"), { isOfficial: false }));
    await assertFails(updateDoc(doc(db, "songs", "community_1"), { isOfficial: true }));
    await assertFails(updateDoc(doc(db, "songs", "community_1"), { officialCatalog: { number: 1 } }));
    await assertFails(deleteDoc(doc(db, "songs", "official_test_1")));
  });

  it("impide que un usuario normal cree IDs reservados o se atribuya oficialidad", async () => {
    const db = googleUser();
    await assertFails(setDoc(doc(db, "songs", "official_322"), communitySong()));
    await assertFails(setDoc(doc(db, "songs", "community_falso_oficial"), {
      title: "Falso oficial",
      isOfficial: true
    }));
    await assertFails(setDoc(doc(db, "songs", "community_catalogo"), {
      title: "Falso catálogo",
      officialCatalog: { number: 999 }
    }));
  });

  it("permite al administrador editar y eliminar canciones oficiales y comunitarias", async () => {
    const db = adminUser();
    await assertSucceeds(updateDoc(doc(db, "songs", "official_test_1"), { title: "Oficial revisado" }));
    await assertSucceeds(deleteDoc(doc(db, "songs", "community_1")));
    await assertSucceeds(deleteDoc(doc(db, "songs", "official_test_1")));
  });

  it("no concede privilegios de administrador a otra cuenta", async () => {
    const db = googleUser("lookalike", "aldairmireles11+otro@gmail.com", true);
    await assertFails(deleteDoc(doc(db, "songs", "community_1")));
    await assertFails(updateDoc(doc(db, "songs", "official_test_1"), { title: "Cambio" }));
  });

  it("deniega acceso a otras colecciones", async () => {
    const db = googleUser();
    await assertFails(getDoc(doc(db, "private", "documento")));
    await assertFails(setDoc(doc(db, "private", "documento"), { value: 1 }));
  });
});
