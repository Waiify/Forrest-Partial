import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { API_ROOT as API } from "./apiUrl.js";

const originalConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "",
};

let clientKeysPromise;
let authPromise;

export function getClientKeys() {
  if (!clientKeysPromise) {
    clientKeysPromise = fetch(`${API}/client-keys`, { cache: "no-store" }).then(async (response) => {
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || `Could not load client API keys (${response.status}).`);
      }
      return data;
    });
  }
  return clientKeysPromise;
}

export function getFirebaseAuth() {
  if (!authPromise) {
    authPromise = getClientKeys().then((keys) => {
      const app = initializeApp({
        ...originalConfig,
        apiKey: keys.googleAuthApiKey || originalConfig.apiKey,
      });
      return getAuth(app);
    });
  }
  return authPromise;
}

export const googleProvider = new GoogleAuthProvider();
