/**
 * DOKUYUCU - Aile Profilleri ve Sifreli Oturum Yonetimi
 * Her aile ferdi kendi sifresiyle giris yapar ve izole IndexedDB veritabanini kullanir.
 */

import { createVaultVerifier, verifyMasterPassword } from './crypto.js';
import { db } from './db.js';
import { uuid, nowIso } from './utils.js';

const FAMILY_DB_NAME = 'dokuyucu_family_db';
const FAMILY_DB_VERSION = 1;
const STORE = 'profiles';
const SESSION_KEY = 'dokuyucu_active_profile_id';

export const AVATAR_OPTIONS = ['user-circle', 'users-four'];

let familyDb = null;
let currentProfile = null;

function openFamilyDb() {
  if (familyDb) return Promise.resolve(familyDb);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(FAMILY_DB_NAME, FAMILY_DB_VERSION);
    req.onupgradeneeded = (e) => {
      const database = e.target.result;
      if (!database.objectStoreNames.contains(STORE)) {
        database.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      familyDb = req.result;
      resolve(familyDb);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function listProfiles() {
  const fdb = await openFamilyDb();
  return new Promise((resolve, reject) => {
    const req = fdb.transaction(STORE, 'readonly').objectStore(STORE).getAll();
    req.onsuccess = () => {
      const list = req.result || [];
      list.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getProfile(id) {
  const fdb = await openFamilyDb();
  return new Promise((resolve, reject) => {
    const req = fdb.transaction(STORE, 'readonly').objectStore(STORE).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function createProfile({
  name,
  role = 'Aile Ferdi',
  avatar = 'user-circle',
  email = '',
  authUserId = '',
  password,
  useDefaultDb = false
}) {
  if (!name || !name.trim()) throw new Error('Ad Soyad boş olamaz.');
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail) throw new Error('E-posta adresi boş olamaz.');
  if (password && password.length < 4) throw new Error('Giriş şifresi en az 4 karakter olmalıdır.');

  const existing = (await listProfiles()).find(
    (profile) => String(profile.email || '').trim().toLowerCase() === normalizedEmail
  );
  if (existing) throw new Error('Bu e-posta adresiyle aile ferdi zaten eklenmiş.');

  const id = uuid();
  const credentials = password ? await createVaultVerifier(password) : null;
  const profile = {
    id,
    name: name.trim(),
    email: normalizedEmail,
    role,
    avatar,
    ...(authUserId ? { authUserId } : {}),
    ...(credentials ? { salt: credentials.salt, verifier: credentials.verifier } : {}),
    dbName: useDefaultDb ? 'dokuyucu_db' : `dokuyucu_db_${id}`,
    createdAt: nowIso(),
    updatedAt: nowIso()
  };

  const fdb = await openFamilyDb();
  await new Promise((resolve, reject) => {
    const req = fdb.transaction(STORE, 'readwrite').objectStore(STORE).put(profile);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
  return profile;
}

export async function authenticateProfile(profileId, password) {
  const profile = await getProfile(profileId);
  if (!profile) throw new Error('Aile ferdi bulunamadı.');
  try {
    await verifyMasterPassword(password, { salt: profile.salt, verifier: profile.verifier });
  } catch {
    throw new Error('Giriş şifresi hatalı.');
  }
  currentProfile = profile;
  sessionStorage.setItem(SESSION_KEY, profile.id);
  db.setDatabaseName(profile.dbName);
  await db.open();
  return profile;
}

export async function activateSupabaseProfile({ email, name, profileId = '', authUserId = '' }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail) throw new Error('E-posta adresi bulunamadı.');

  const profiles = await listProfiles();
  const selectedProfile = profiles.find((item) => item.id === profileId) || null;
  const matchingProfile = profiles.find(
    (item) => String(item.email || '').trim().toLowerCase() === normalizedEmail
  );
  if (selectedProfile?.email && String(selectedProfile.email).trim().toLowerCase() !== normalizedEmail) {
    throw new Error('Seçili aile ferdinin e-posta adresiyle giriş yapın.');
  }
  if (selectedProfile && matchingProfile && matchingProfile.id !== selectedProfile.id) {
    throw new Error('Bu e-posta adresi başka bir aile ferdine eklenmiş.');
  }
  let profile = selectedProfile || matchingProfile;

  if (!profile && profiles.length === 1 && !profiles[0].email) {
    profile = profiles[0];
  }

  if (!profile) {
    profile = await createProfile({
      name: String(name || normalizedEmail.split('@')[0]).trim(),
      role: 'Kullanıcı',
      avatar: 'user-circle',
      email: normalizedEmail,
      authUserId,
      useDefaultDb: false
    });
  } else {
    const isLegacyProfile = !profile.email;
    profile.email = normalizedEmail;
    if (authUserId) profile.authUserId = authUserId;
    if (name && isLegacyProfile) profile.name = String(name).trim();
    profile.updatedAt = nowIso();

    const fdb = await openFamilyDb();
    await new Promise((resolve, reject) => {
      const req = fdb.transaction(STORE, 'readwrite').objectStore(STORE).put(profile);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  currentProfile = profile;
  sessionStorage.setItem(SESSION_KEY, profile.id);
  db.setDatabaseName(profile.dbName);
  await db.open();
  return profile;
}

export async function restoreSessionIfAny() {
  const savedId = sessionStorage.getItem(SESSION_KEY);
  if (!savedId) return null;
  const profile = await getProfile(savedId);
  if (!profile) {
    sessionStorage.removeItem(SESSION_KEY);
    return null;
  }
  currentProfile = profile;
  db.setDatabaseName(profile.dbName);
  await db.open();
  return profile;
}

export function getActiveProfile() {
  return currentProfile;
}

export function logoutProfile() {
  currentProfile = null;
  sessionStorage.removeItem(SESSION_KEY);
  db.close();
}

export async function changeProfilePassword(profileId, newPassword) {
  if (!newPassword || newPassword.length < 4) {
    throw new Error('Yeni şifre en az 4 karakter olmalıdır.');
  }
  const profile = await getProfile(profileId);
  if (!profile) throw new Error('Profil bulunamadı.');
  const { salt, verifier } = await createVaultVerifier(newPassword);
  profile.salt = salt;
  profile.verifier = verifier;
  profile.updatedAt = nowIso();

  const fdb = await openFamilyDb();
  await new Promise((resolve, reject) => {
    const req = fdb.transaction(STORE, 'readwrite').objectStore(STORE).put(profile);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function deleteProfile(profileId) {
  if (currentProfile?.id === profileId) {
    throw new Error('Aktif oturumdaki kendi profilinizi silemezsiniz.');
  }
  const profile = await getProfile(profileId);
  if (!profile) return;

  const fdb = await openFamilyDb();
  await new Promise((resolve, reject) => {
    const req = fdb.transaction(STORE, 'readwrite').objectStore(STORE).delete(profileId);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });

  if (profile.dbName && profile.dbName !== 'dokuyucu_db') {
    indexedDB.deleteDatabase(profile.dbName);
  }
}
