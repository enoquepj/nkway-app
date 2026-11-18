// Guarda o token bearer (HMAC, 12h, marca "mob") no Keystore do Android via expo-secure-store.
// Nunca guardar senha, A1, CSC ou qualquer segredo do servidor aqui.
import * as SecureStore from "expo-secure-store";

const CHAVE_TOKEN = "nkway_token";
const CHAVE_EXPIRA = "nkway_token_expira_em";

export async function salvarToken(token: string, expiresInSegundos: number) {
  const expiraEm = Date.now() + expiresInSegundos * 1000;
  await SecureStore.setItemAsync(CHAVE_TOKEN, token, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
  });
  await SecureStore.setItemAsync(CHAVE_EXPIRA, String(expiraEm));
}

export async function lerToken(): Promise<string | null> {
  const token = await SecureStore.getItemAsync(CHAVE_TOKEN);
  if (!token) return null;
  const expira = Number(await SecureStore.getItemAsync(CHAVE_EXPIRA));
  if (expira && Date.now() >= expira) {
    await limparToken();
    return null;
  }
  return token;
}

export async function limparToken() {
  await SecureStore.deleteItemAsync(CHAVE_TOKEN);
  await SecureStore.deleteItemAsync(CHAVE_EXPIRA);
}
