/**
 * Ссылка-приглашение в комнату. Если игра открыта через интернет с ключом
 * доступа (сервер ставит cookie `brass_invite`), ключ добавляется в ссылку —
 * иначе друг увидит «только по ссылке-приглашению».
 */
export function inviteLink(origin: string, room: string, cookies: string): string {
  const key = cookies
    .split(';')
    .map((c) => c.trim().split('='))
    .find(([k]) => k === 'brass_invite')?.[1];
  const base = `${origin}?room=${room}`;
  return key ? `${base}&key=${key}` : base;
}
