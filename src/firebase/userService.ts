import type { User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import type { PrivateUserProfile, PublicUserProfile, PreferredRole, SkillLevel } from '../domain/types';

export interface LoadedUserProfiles {
  publicProfile: PublicUserProfile;
  privateProfile: PrivateUserProfile;
}

function buildDefaultHandle(user: User): string {
  const base = (user.displayName || user.email?.split('@')[0] || 'joueur')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 20);
  const suffix = user.uid.slice(0, 6).replace(/[^a-zA-Z0-9_-]/g, '');
  const combined = `${base || 'joueur'}_${suffix}`;
  return combined.slice(0, 32);
}

function detectTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export async function ensureAndLoadUserProfiles(user: User): Promise<LoadedUserProfiles> {
  const publicPath = `users/${user.uid}`;
  const privatePath = `users/${user.uid}/private/info`;

  let publicSnap;
  try {
    publicSnap = await getDoc(doc(db, 'users', user.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, publicPath);
  }

  let publicProfile: PublicUserProfile;
  if (!publicSnap.exists()) {
    const newPublic: PublicUserProfile = {
      uid: user.uid,
      displayName: (user.displayName || 'Joueur Arène 228').trim().slice(0, 60),
      handle: buildDefaultHandle(user),
      skillLevel: 'intermediaire',
      preferredRole: 'les_deux',
      gameAccounts: [],
      bio: '',
      isDemo: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'users', user.uid), newPublic);
      publicProfile = newPublic;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, publicPath);
    }
  } else {
    const data = publicSnap.data() as PublicUserProfile;
    publicProfile = {
      ...data,
      gameAccounts: Array.isArray(data.gameAccounts) ? data.gameAccounts : [],
      bio: typeof data.bio === 'string' ? data.bio : '',
    };
  }

  let privateSnap;
  try {
    privateSnap = await getDoc(doc(db, 'users', user.uid, 'private', 'info'));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, privatePath);
  }

  let privateProfile: PrivateUserProfile;
  if (!privateSnap.exists()) {
    const newPrivate: PrivateUserProfile = {
      uid: user.uid,
      email: (user.email || 'inconnu@example.com').slice(0, 254),
      emailVerified: Boolean(user.emailVerified),
      timezone: detectTimezone().slice(0, 64),
      demoWalletCents: 100000,
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'users', user.uid, 'private', 'info'), newPrivate);
      privateProfile = newPrivate;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, privatePath);
    }
  } else {
    privateProfile = privateSnap.data() as PrivateUserProfile;
  }

  return { publicProfile, privateProfile };
}

export async function updatePublicUserProfile(
  uid: string,
  payload: {
    displayName: string;
    handle: string;
    skillLevel: SkillLevel;
    preferredRole: PreferredRole;
    bio: string;
    gameAccounts: string[];
  },
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: payload.displayName,
      handle: payload.handle,
      skillLevel: payload.skillLevel,
      preferredRole: payload.preferredRole,
      bio: payload.bio,
      gameAccounts: payload.gameAccounts,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
