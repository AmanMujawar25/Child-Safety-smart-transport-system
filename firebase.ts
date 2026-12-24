import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApp, getApps, initializeApp } from "firebase/app";
import {
  getAuth,
  getReactNativePersistence,
  initializeAuth,
} from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// Apna existing Firebase configuration yahan rakho
const firebaseConfig = {
  apiKey: "AIzaSyAOz_2SYTKyOwUAmErB4bOE6Ako701oAEw",
  authDomain: "childsafetytransport.firebaseapp.com",
  projectId: "childsafetytransport",
  storageBucket: "childsafetytransport.firebasestorage.app",
  messagingSenderId: "70609540687",
  appId: "1:70609540687:web:d792ffbdf9db5ae9cf3c3a",
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

let auth;

try {
  auth = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage),
  });
} catch (error) {
  // Auth pehle se initialize ho chuka ho to existing instance use karo
  auth = getAuth(app);
}

const db = getFirestore(app);

export { auth, db };

