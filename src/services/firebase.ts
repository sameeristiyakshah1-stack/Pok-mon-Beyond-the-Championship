import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  orderBy,
  limit,
  onSnapshot,
  getDocFromServer,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  CloudSaveRecord,
  VaultAssetRecord,
  TelemetryEventRecord,
  TrainerNotificationRecord,
  TrainerArchetype,
  MentorStyle,
  LanguageCode,
} from '../types/rpg';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      return false;
    }
    return true;
  }
}

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuth(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, callback);
}

function formatTs(ts: unknown): string {
  if (ts instanceof Timestamp) {
    return ts.toDate().toISOString();
  }
  if (typeof ts === 'string') return ts;
  return new Date().toISOString();
}

export async function upsertUserProfile(
  userId: string,
  profile: {
    trainerName: string;
    archetype: TrainerArchetype;
    mentorStyle: MentorStyle;
    language: LanguageCode;
    darkMode: boolean;
    badgesCount: number;
    pokedexCaught: number;
  },
  isNew: boolean
): Promise<void> {
  const path = `users/${userId}`;
  try {
    const cleanData = {
      uid: userId.slice(0, 128),
      trainerName: (profile.trainerName || 'Trainer').slice(0, 40),
      archetype: profile.archetype,
      mentorStyle: profile.mentorStyle,
      language: profile.language,
      darkMode: Boolean(profile.darkMode),
      badgesCount: Math.max(0, Math.min(16, Math.floor(profile.badgesCount))),
      pokedexCaught: Math.max(0, Math.min(250, Math.floor(profile.pokedexCaught))),
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      await setDoc(doc(db, 'users', userId), {
        ...cleanData,
        createdAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        doc(db, 'users', userId),
        {
          ...cleanData,
          createdAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveEncryptedCloudSlot(
  userId: string,
  slot: Omit<CloudSaveRecord, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isExisting: boolean
): Promise<void> {
  const path = `users/${userId}/saves/${slot.saveId}`;
  try {
    const ref = doc(db, 'users', userId, 'saves', slot.saveId);
    const payload = {
      saveId: slot.saveId.slice(0, 128),
      ownerId: userId,
      slotName: slot.slotName.slice(0, 64),
      zoneName: slot.zoneName.slice(0, 64),
      badgesCount: Math.max(0, Math.min(16, Math.floor(slot.badgesCount))),
      playTimeSec: Math.max(0, Math.min(10000000, Math.floor(slot.playTimeSec))),
      isEncrypted: Boolean(slot.isEncrypted),
      encryptedPayload: slot.encryptedPayload.slice(0, 450000),
      iv: slot.iv.slice(0, 64),
      salt: slot.salt.slice(0, 64),
      checksum: slot.checksum.slice(0, 128),
      updatedAt: serverTimestamp(),
    };

    if (isExisting) {
      await updateDoc(ref, {
        slotName: payload.slotName,
        zoneName: payload.zoneName,
        badgesCount: payload.badgesCount,
        playTimeSec: payload.playTimeSec,
        isEncrypted: payload.isEncrypted,
        encryptedPayload: payload.encryptedPayload,
        iv: payload.iv,
        salt: payload.salt,
        checksum: payload.checksum,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCloudSlot(userId: string, saveId: string): Promise<void> {
  const path = `users/${userId}/saves/${saveId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'saves', saveId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeCloudSaves(
  userId: string,
  onData: (saves: CloudSaveRecord[]) => void,
  onError?: (err: unknown) => void
) {
  const path = `users/${userId}/saves`;
  const q = query(collection(db, 'users', userId, 'saves'), orderBy('updatedAt', 'desc'), limit(20));
  return onSnapshot(
    q,
    (snapshot) => {
      const rows: CloudSaveRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          saveId: data.saveId,
          ownerId: data.ownerId,
          slotName: data.slotName,
          zoneName: data.zoneName,
          badgesCount: data.badgesCount,
          playTimeSec: data.playTimeSec,
          isEncrypted: data.isEncrypted,
          encryptedPayload: data.encryptedPayload,
          iv: data.iv,
          salt: data.salt,
          checksum: data.checksum,
          createdAt: formatTs(data.createdAt),
          updatedAt: formatTs(data.updatedAt),
        };
      });
      onData(rows);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createVaultAsset(
  userId: string,
  asset: Omit<VaultAssetRecord, 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `users/${userId}/vault/${asset.assetId}`;
  try {
    await setDoc(doc(db, 'users', userId, 'vault', asset.assetId), {
      assetId: asset.assetId.slice(0, 128),
      ownerId: userId,
      fileName: asset.fileName.slice(0, 120),
      mimeType: asset.mimeType.slice(0, 80),
      category: asset.category,
      byteSize: Math.max(0, Math.min(400000, Math.floor(asset.byteSize))),
      encryptedContent: asset.encryptedContent.slice(0, 400000),
      iv: asset.iv.slice(0, 64),
      salt: asset.salt.slice(0, 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteVaultAsset(userId: string, assetId: string): Promise<void> {
  const path = `users/${userId}/vault/${assetId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'vault', assetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeVaultAssets(
  userId: string,
  onData: (assets: VaultAssetRecord[]) => void
) {
  const path = `users/${userId}/vault`;
  const q = query(collection(db, 'users', userId, 'vault'), orderBy('updatedAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const rows: VaultAssetRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          assetId: data.assetId,
          ownerId: data.ownerId,
          fileName: data.fileName,
          mimeType: data.mimeType,
          category: data.category,
          byteSize: data.byteSize,
          encryptedContent: data.encryptedContent,
          iv: data.iv,
          salt: data.salt,
          createdAt: formatTs(data.createdAt),
          updatedAt: formatTs(data.updatedAt),
        };
      });
      onData(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function logTelemetryEvent(
  userId: string,
  event: Omit<TelemetryEventRecord, 'ownerId' | 'createdAt'>
): Promise<void> {
  const path = `users/${userId}/analytics/${event.eventId}`;
  try {
    await setDoc(doc(db, 'users', userId, 'analytics', event.eventId), {
      eventId: event.eventId.slice(0, 128),
      ownerId: userId,
      eventType: event.eventType,
      zoneId: event.zoneId.slice(0, 64),
      pokemonType: event.pokemonType.slice(0, 32),
      mentorStyle: event.mentorStyle,
      xpGained: Math.max(0, Math.min(100000, Math.floor(event.xpGained))),
      durationSec: Math.max(0, Math.min(86400, Math.floor(event.durationSec))),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeTelemetryEvents(
  userId: string,
  onData: (events: TelemetryEventRecord[]) => void
) {
  const path = `users/${userId}/analytics`;
  const q = query(collection(db, 'users', userId, 'analytics'), orderBy('createdAt', 'desc'), limit(150));
  return onSnapshot(
    q,
    (snapshot) => {
      const rows: TelemetryEventRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          eventId: data.eventId,
          ownerId: data.ownerId,
          eventType: data.eventType,
          zoneId: data.zoneId,
          pokemonType: data.pokemonType,
          mentorStyle: data.mentorStyle,
          xpGained: data.xpGained,
          durationSec: data.durationSec,
          createdAt: formatTs(data.createdAt),
        };
      });
      onData(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function pushCloudNotification(
  userId: string,
  notif: Omit<TrainerNotificationRecord, 'ownerId' | 'createdAt'>
): Promise<void> {
  const path = `users/${userId}/notifications/${notif.notifId}`;
  try {
    await setDoc(doc(db, 'users', userId, 'notifications', notif.notifId), {
      notifId: notif.notifId.slice(0, 128),
      ownerId: userId,
      title: notif.title.slice(0, 80),
      message: notif.message.slice(0, 240),
      severity: notif.severity,
      read: Boolean(notif.read),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markCloudNotificationRead(userId: string, notifId: string): Promise<void> {
  const path = `users/${userId}/notifications/${notifId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'notifications', notifId), {
      read: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeNotifications(
  userId: string,
  onData: (notifs: TrainerNotificationRecord[]) => void
) {
  const path = `users/${userId}/notifications`;
  const q = query(
    collection(db, 'users', userId, 'notifications'),
    orderBy('createdAt', 'desc'),
    limit(25)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const rows: TrainerNotificationRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          notifId: data.notifId,
          ownerId: data.ownerId,
          title: data.title,
          message: data.message,
          severity: data.severity,
          read: Boolean(data.read),
          createdAt: formatTs(data.createdAt),
        };
      });
      onData(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}
