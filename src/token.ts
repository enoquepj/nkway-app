import * as SecureStore from "expo-secure-store";

// Guardado no Android Keystore. Nunca em AsyncStorage, SQLite ou log.
const CHAVE = "nkway.token";

export const lerToken = () => SecureStore.getItemAsync(CHAVE);
export const salvarToken = (token: string) => SecureStore.setItemAsync(CHAVE, token);
export const apagarToken = () => SecureStore.deleteItemAsync(CHAVE);
