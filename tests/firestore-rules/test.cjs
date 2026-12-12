'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds
} = require('@firebase/rules-unit-testing');
const {
  doc,
  getDoc,
  getDocs,
  collection,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp
} = require('firebase/firestore');

const PROJECT_ID = 'demo-cancionero-rules';
const ADMIN_EMAIL = 'aldairmireles11@gmail.com';
const rules = fs.readFileSync(path.join(__dirname, '../../firestore.rules'), 'utf8');

function googleContext(env, uid, email) {
  return env.authenticatedContext(uid, {
    email,
    email_verified: true,
    name: 'Nombre ' + uid,
    picture: 'https://profiles.example.test/' + uid + '.jpg',
    // La cuenta tiene Google vinculado, aunque la sesión/token se haya
    // iniciado originalmente como anónimo.
    firebase: {
      sign_in_provider: 'anonymous',
      identities: { 'google.com': [uid + '-google-id'] }
    }
  }).firestore();
}

async function main() {
  const env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules
    }
  });

  try {
    const communityData = {
      id: 'community-one',
      title: 'Canción comunitaria',
      rawText: 'Letra de prueba',
      isOfficial: false
    };
    const officialData = {
      id: 'official_himnario-id7_1',
      title: 'Canto oficial',
      rawText: 'Letra oficial',
      isOfficial: true,
      officialCatalog: { slug: 'himnario-id7', number: 1 }
    };

    await env.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      await setDoc(doc(db, 'songs/community-one'), communityData);
      // Documento comunitario heredado sin campos oficiales explícitos.
      await setDoc(doc(db, 'songs/legacy-community'), {
        id: 'legacy-community',
        title: 'Canción comunitaria antigua',
        rawText: 'Letra heredada'
      });
      await setDoc(doc(db, 'songs/official_himnario-id7_1'), officialData);
      // ID reservado antiguo sin metadata explícita: también debe quedar protegido.
      await setDoc(doc(db, 'songs/official_legacy_without_flags'), {
        id: 'official_legacy_without_flags',
        title: 'Canto oficial heredado',
        rawText: 'Letra oficial antigua'
      });
    });

    const visitor = env.unauthenticatedContext().firestore();
    const userA = googleContext(env, 'user-a', 'a@example.com');
    const userB = googleContext(env, 'user-b', 'b@example.com');
    const userC = googleContext(env, 'user-c', 'c@example.com');
    const admin = googleContext(env, 'admin-user', ADMIN_EMAIL);

    // El correo del administrador por sí solo no concede privilegios:
    // también se exige identidad Google y correo verificado.
    const forgedAdminWithoutGoogle = env.authenticatedContext('forged-admin', {
      email: ADMIN_EMAIL,
      email_verified: true,
      firebase: { sign_in_provider: 'password', identities: {} }
    }).firestore();
    const unverifiedAdmin = env.authenticatedContext('unverified-admin', {
      email: ADMIN_EMAIL,
      email_verified: false,
      firebase: {
        sign_in_provider: 'google.com',
        identities: { 'google.com': ['unverified-google-id'] }
      }
    }).firestore();

    await assertFails(updateDoc(doc(forgedAdminWithoutGoogle, 'songs/community-one'), {
      title: 'Intento con correo sin proveedor Google'
    }));
    await assertFails(deleteDoc(doc(unverifiedAdmin, 'songs/community-one')));

    // La consulta pública sigue disponible sin iniciar sesión.
    await assertSucceeds(getDoc(doc(visitor, 'songs/community-one')));
    await assertSucceeds(getDoc(doc(visitor, 'songs/official_himnario-id7_1')));

    // Una sesión anónima sin identidad Google vinculada tampoco puede escribir.
    const anonymousUser = env.authenticatedContext('anonymous-user', {
      firebase: { sign_in_provider: 'anonymous', identities: {} }
    }).firestore();
    const guestUser = env.authenticatedContext('guest-user', {
      firebase: { sign_in_provider: 'anonymous', identities: {} }
    }).firestore();
    await assertFails(setDoc(doc(anonymousUser, 'songs/anonymous-create'), {
      title: 'No autorizado',
      rawText: 'Texto'
    }));

    // Presencia en vivo: el Director registra una sala ligada a su propio UID.
    await assertSucceeds(setDoc(doc(userA, 'liveRooms/AB12'), {
      ownerUid: 'user-a', roomCode: 'AB12', peerId: 'id7d-AB12',
      updatedAt: serverTimestamp()
    }));
    await assertSucceeds(setDoc(doc(userB, 'livePresence/musician-peer-123'), {
      uid: 'user-b', displayName: 'Nombre user-b',
      photoURL: 'https://profiles.example.test/user-b.jpg',
      identityType: 'google', roomCode: 'AB12',
      peerId: 'musician-peer-123', updatedAt: serverTimestamp()
    }));
    // La misma cuenta puede conectar dos dispositivos/sesiones simultáneamente.
    await assertSucceeds(setDoc(doc(userB, 'livePresence/musician-peer-456'), {
      uid: 'user-b', displayName: 'Nombre user-b',
      photoURL: 'https://profiles.example.test/user-b.jpg',
      identityType: 'google', roomCode: 'AB12',
      peerId: 'musician-peer-456', updatedAt: serverTimestamp()
    }));
    await assertSucceeds(getDoc(doc(userA, 'livePresence/musician-peer-123')));
    await assertSucceeds(getDoc(doc(userA, 'livePresence/musician-peer-456')));
    await assertSucceeds(getDoc(doc(userB, 'livePresence/musician-peer-123')));
    await assertFails(getDoc(doc(guestUser, 'livePresence/musician-peer-123')));
    await assertFails(getDoc(doc(userC, 'livePresence/musician-peer-123')));
    await assertFails(getDoc(doc(userB, 'liveRooms/AB12')));
    await assertFails(getDocs(collection(userA, 'livePresence')));
    await assertFails(setDoc(doc(userB, 'livePresence/musician-peer-123'), {
      uid: 'user-b', displayName: '',
      photoURL: 'https://profiles.example.test/falso.jpg',
      identityType: 'google', roomCode: 'AB12',
      peerId: 'musician-peer-123', updatedAt: serverTimestamp()
    }));
    await assertFails(setDoc(doc(userA, 'livePresence/musician-peer-123'), {
      uid: 'user-b', displayName: 'Nombre user-b',
      photoURL: 'https://profiles.example.test/user-b.jpg',
      identityType: 'google', roomCode: 'AB12',
      peerId: 'musician-peer-123', updatedAt: serverTimestamp()
    }));
    // Otro usuario no puede apropiarse de un Peer ID existente aunque publique
    // sus propios claims de Google en ese mismo documento.
    await assertFails(setDoc(doc(userA, 'livePresence/musician-peer-123'), {
      uid: 'user-a', displayName: 'Nombre user-a',
      photoURL: 'https://profiles.example.test/user-a.jpg',
      identityType: 'google', roomCode: 'AB12',
      peerId: 'musician-peer-123', updatedAt: serverTimestamp()
    }));
    await assertFails(setDoc(doc(guestUser, 'livePresence/guest-peer-123'), {
      uid: 'guest-user', displayName: 'Invitado', photoURL: null,
      identityType: 'google', roomCode: 'AB12',
      peerId: 'guest-peer-123', updatedAt: serverTimestamp()
    }));
    await assertSucceeds(setDoc(doc(guestUser, 'livePresence/guest-peer-123'), {
      uid: 'guest-user', displayName: 'Tecladista', photoURL: null,
      identityType: 'guest', roomCode: 'AB12',
      peerId: 'guest-peer-123', updatedAt: serverTimestamp()
    }));
    await assertSucceeds(getDoc(doc(userA, 'livePresence/guest-peer-123')));
    await assertFails(setDoc(doc(userB, 'liveRooms/CD34'), {
      ownerUid: 'user-a', roomCode: 'CD34',
      peerId: 'id7d-CD34', updatedAt: serverTimestamp()
    }));
    await assertSucceeds(deleteDoc(doc(userA, 'liveRooms/AB12')));
    await assertSucceeds(getDoc(doc(userB, 'livePresence/musician-peer-123')));
    await assertFails(getDoc(doc(userA, 'livePresence/musician-peer-123')));

    // El permiso de escritura no se extiende a colecciones ajenas a canciones.
    await assertFails(setDoc(doc(userA, 'private-data/record-one'), {
      value: 'No autorizado'
    }));
    await assertFails(setDoc(doc(admin, 'private-data/admin-record'), {
      value: 'Tampoco el administrador escribe fuera de songs'
    }));

    // Visitantes no pueden crear.
    await assertFails(setDoc(doc(visitor, 'songs/visitor-create'), {
      title: 'No autorizado',
      rawText: 'Texto'
    }));

    // Cualquier usuario Google verificado puede crear contenido comunitario.
    await assertSucceeds(setDoc(doc(userA, 'songs/community-created-by-a'), {
      title: 'Nueva canción',
      rawText: 'Letra',
      isOfficial: false
    }));
    await assertSucceeds(setDoc(doc(userA, 'songs/community-created-without-flag'), {
      title: 'Nueva canción sin bandera',
      rawText: 'Letra'
    }));
    await assertSucceeds(updateDoc(doc(userB, 'songs/legacy-community'), {
      rawText: 'Letra antigua corregida'
    }));

    // Otro usuario autenticado puede corregir la canción de A.
    await assertSucceeds(updateDoc(doc(userB, 'songs/community-created-by-a'), {
      title: 'Nueva canción corregida'
    }));
    await assertSucceeds(updateDoc(doc(userB, 'songs/community-one'), {
      rawText: 'Letra corregida por otro usuario'
    }));

    // Usuarios normales no pueden borrar canciones comunitarias.
    await assertFails(deleteDoc(doc(userB, 'songs/community-one')));

    // Usuarios normales no pueden editar ni borrar el catálogo oficial.
    await assertFails(updateDoc(doc(userB, 'songs/official_himnario-id7_1'), {
      title: 'Intento de alterar catálogo'
    }));
    await assertFails(deleteDoc(doc(userB, 'songs/official_himnario-id7_1')));
    await assertFails(updateDoc(doc(userB, 'songs/official_legacy_without_flags'), {
      title: 'Intento de alterar oficial heredado'
    }));

    // No pueden crear contenido con metadatos oficiales ni IDs reservados.
    await assertFails(setDoc(doc(userB, 'songs/fake-official'), {
      title: 'Falso oficial',
      rawText: 'Texto',
      isOfficial: true,
      officialCatalog: { slug: 'himnario-id7', number: 999 }
    }));
    await assertFails(setDoc(doc(userB, 'songs/official_himnario-id7_999'), {
      title: 'ID reservado',
      rawText: 'Texto',
      isOfficial: false
    }));

    // Tampoco pueden convertir una canción comunitaria existente en oficial.
    await assertFails(updateDoc(doc(userB, 'songs/community-one'), {
      isOfficial: true,
      officialCatalog: { slug: 'himnario-id7', number: 999 }
    }));

    // El administrador puede importar y corregir contenido oficial,
    // además de eliminar canciones comunitarias y oficiales.
    await assertSucceeds(setDoc(doc(admin, 'songs/official_himnario-id7_2'), {
      title: 'Nuevo canto oficial',
      rawText: 'Texto oficial',
      isOfficial: true,
      officialCatalog: { slug: 'himnario-id7', number: 2 }
    }));
    await assertSucceeds(updateDoc(doc(admin, 'songs/official_himnario-id7_1'), {
      title: 'Canto oficial corregido'
    }));
    await assertSucceeds(deleteDoc(doc(admin, 'songs/community-one')));
    await assertSucceeds(deleteDoc(doc(admin, 'songs/official_himnario-id7_1')));

    console.log('Firestore Emulator rules tests passed: public catalog, protected official songs, verified Google community writes, admin-only deletion, private live identity and guest privacy.');
  } finally {
    await env.cleanup();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
