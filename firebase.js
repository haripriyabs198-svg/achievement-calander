import { initializeApp } from "firebase/app";
import {
  getAuth,
  initializeAuth,
  getReactNativePersistence,
} from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
const firebaseConfig = {
  apiKey: "AIzaSyApponeGmD_vaS4btRcd86v6nuKOP_XSp8",
  authDomain: "achievement-calander.firebaseapp.com",
  projectId: "achievement-calander",
  storageBucket: "achievement-calander.firebasestorage.app",
  messagingSenderId: "175372172869",
  appId: "1:175372172869:web:563d628bd170c658b32d2c",
};
const app = initializeApp(firebaseConfig);

const auth =
  Platform.OS === "web"
    ? getAuth(app)
    : initializeAuth(app, {
        persistence: getReactNativePersistence(AsyncStorage),
      });

export { auth };

export const db = getFirestore(app);