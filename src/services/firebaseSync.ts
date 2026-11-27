import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { UserRole, VoiceLanguage } from '../types/hisaab.ts';

const BOOTSTRAP_ADMIN_EMAIL = 'vedantuj@gmail.com';
const VALID_LANGUAGES: VoiceLanguage[] = ['hi-IN', 'mr-IN', 'en-IN', 'hinglish'];

function clampString(val: string | undefined | null, maxLen: number, fallback = ''): string {
  const cleaned = String(val ?? '').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLen);
}

async function resolveSafeFirestoreRole(uid: string, email: string | null, requestedRole: UserRole): Promise<UserRole> {
  if (requestedRole !== 'admin') {
    return requestedRole;
  }
  if (email && email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) {
    return 'admin';
  }
  const adminDocPath = `admins/${uid}`;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    return adminSnap.exists() ? 'admin' : 'representative';
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, adminDocPath);
  }
}

export interface SyncUserProfileInput {
  role: UserRole;
  displayName?: string | null;
  groupId?: string | null;
  memberId?: string | null;
  preferredLanguage?: VoiceLanguage;
}

export async function syncUserProfileToFirestore(input: SyncUserProfileInput): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    return;
  }

  const uid = clampString(currentUser.uid, 128);
  if (!uid) return;

  const safeRole = await resolveSafeFirestoreRole(uid, currentUser.email, input.role);
  const displayName = clampString(
    input.displayName || currentUser.displayName || currentUser.email || 'HisaabSaathi User',
    120,
    'HisaabSaathi User'
  );
  const groupId = clampString(input.groupId || 'grp_sakhi_udyog', 128, 'grp_sakhi_udyog');
  const memberId = clampString(input.memberId, 128);
  const preferredLanguage =
    input.preferredLanguage && VALID_LANGUAGES.includes(input.preferredLanguage)
      ? input.preferredLanguage
      : undefined;

  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  const mutableFields: Record<string, unknown> = {
    displayName,
    role: safeRole,
    groupId,
    updatedAt: serverTimestamp(),
  };
  if (memberId) {
    mutableFields.memberId = memberId;
  }
  if (preferredLanguage) {
    mutableFields.preferredLanguage = preferredLanguage;
  }

  if (!existingSnap.exists()) {
    try {
      await setDoc(userRef, {
        uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userPath);
    }
  } else {
    try {
      await updateDoc(userRef, mutableFields);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, userPath);
    }
  }

  const privatePath = `users/${uid}/private/info`;
  const privateRef = doc(db, 'users', uid, 'private', 'info');
  const email = clampString(currentUser.email, 180);

  let privateSnap;
  try {
    privateSnap = await getDoc(privateRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, privatePath);
  }

  const privateUpdate: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (email) {
    privateUpdate.email = email;
  }

  if (!privateSnap.exists()) {
    try {
      await setDoc(privateRef, {
        uid,
        ...privateUpdate,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, privatePath);
    }
  } else {
    try {
      await updateDoc(privateRef, privateUpdate);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, privatePath);
    }
  }
}

export interface PersistVoiceSessionInput {
  language: VoiceLanguage;
  provider: string;
  transcript: string;
  intent?: string;
  confirmed: boolean;
}

export async function persistVoiceSessionToFirestore(
  input: PersistVoiceSessionInput
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    return;
  }

  const uid = clampString(currentUser.uid, 128);
  const id = `vs_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `users/${uid}/voiceSessions/${id}`;
  const docData: Record<string, unknown> = {
    id,
    userId: uid,
    language: clampString(input.language, 30, 'hi-IN'),
    provider: clampString(input.provider, 60, 'Voice Assistant'),
    transcript: clampString(input.transcript, 1000, '(voice input)'),
    confirmed: Boolean(input.confirmed),
    createdAt: serverTimestamp(),
  };
  const cleanIntent = clampString(input.intent, 80);
  if (cleanIntent) {
    docData.intent = cleanIntent;
  }

  try {
    await setDoc(doc(db, 'users', uid, 'voiceSessions', id), docData);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function persistNotificationToFirestore(input: {
  title: string;
  message: string;
}): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    return;
  }

  const uid = clampString(currentUser.uid, 128);
  const id = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `users/${uid}/notifications/${id}`;

  try {
    await setDoc(doc(db, 'users', uid, 'notifications', id), {
      id,
      userId: uid,
      title: clampString(input.title, 160, 'HisaabSaathi Update'),
      message: clampString(input.message, 500, 'Action completed.'),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}
