import { assertConfigured, envStatus, isAuthed, json, sessionSecretWeak } from './_lib.mjs';

export default async function handler(req, res) {
  try {
    assertConfigured();
    const authenticated = isAuthed(req);
    return json(res, 200, {
      authenticated,
      // 環境變數設定狀態與警告只給已登入者看，避免未登入探測
      env: authenticated ? envStatus() : {},
      warnings: authenticated && sessionSecretWeak() ? ['weak_session_secret'] : [],
    });
  } catch (error) {
    return json(res, 500, { error: error.message });
  }
}
