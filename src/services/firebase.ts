import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  Auth,
  getAuth,
  initializeAuth,
} from 'firebase/auth';
import { Database, getDatabase } from 'firebase/database';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_FIREBASE_CONFIG,
  FirebaseConfigType,
  getSavedFirebaseConfig,
} from './firebaseConfig';

let currentApp: FirebaseApp | null = null;
let currentAuth: Auth | null = null;
let currentDb: Database | null = null;
let activeConfig: FirebaseConfigType = DEFAULT_FIREBASE_CONFIG;

// Lấy getReactNativePersistence tương thích React Native
const getPersistenceHandler = (): any => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const rnAuth = require('@firebase/auth/dist/rn/index.js');
    return rnAuth.getReactNativePersistence;
  } catch {
    return null;
  }
};

export const initFirebase = async (
  customConfig?: FirebaseConfigType
): Promise<{
  app: FirebaseApp;
  auth: Auth;
  db: Database;
}> => {
  const config = customConfig || (await getSavedFirebaseConfig());
  activeConfig = config;

  if (getApps().length > 0) {
    currentApp = getApp();
  } else {
    currentApp = initializeApp(config);
  }

  if (!currentAuth) {
    try {
      const getRNPersistence = getPersistenceHandler();
      if (getRNPersistence) {
        currentAuth = initializeAuth(currentApp, {
          persistence: getRNPersistence(AsyncStorage),
        });
      } else {
        currentAuth = getAuth(currentApp);
      }
    } catch {
      currentAuth = getAuth(currentApp);
    }
  }

  if (!currentDb) {
    currentDb = getDatabase(currentApp, config.databaseURL);
  }

  return { app: currentApp, auth: currentAuth, db: currentDb };
};

export const getAppInstance = (): FirebaseApp => {
  if (!currentApp) {
    if (getApps().length > 0) {
      currentApp = getApp();
    } else {
      currentApp = initializeApp(activeConfig);
    }
  }
  return currentApp;
};

export const getAuthInstance = (): Auth => {
  const app = getAppInstance();
  if (!currentAuth) {
    try {
      const getRNPersistence = getPersistenceHandler();
      if (getRNPersistence) {
        currentAuth = initializeAuth(app, {
          persistence: getRNPersistence(AsyncStorage),
        });
      } else {
        currentAuth = getAuth(app);
      }
    } catch {
      currentAuth = getAuth(app);
    }
  }
  return currentAuth;
};

export const getDbInstance = (): Database => {
  const app = getAppInstance();
  if (!currentDb) {
    currentDb = getDatabase(app, activeConfig.databaseURL);
  }
  return currentDb;
};

export const getActiveConfig = (): FirebaseConfigType => activeConfig;
