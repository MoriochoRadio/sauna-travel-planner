/**
 * 받침에 따라 조사를 고른다. "광안리 온천 사우나" + 을/를 → "광안리 온천 사우나를".
 * 한글로 끝나지 않는 이름(영문·숫자·괄호)은 받침을 알 수 없어 "을(를)" 꼴 대신 뒤쪽 조사를 쓴다.
 */
export function josa(word: string, pair: "을/를" | "이/가" | "은/는" | "과/와" | "이에요/예요"): string {
  const [withFinal, withoutFinal] = pair.split("/");
  const last = word.trim().replace(/[\s)\]"'’”]+$/u, "").slice(-1);
  const code = last.charCodeAt(0);
  if (Number.isNaN(code) || code < 0xac00 || code > 0xd7a3) return withoutFinal;
  return (code - 0xac00) % 28 === 0 ? withoutFinal : withFinal;
}

/** 이름 뒤에 알맞은 조사를 붙여 돌려준다 */
export function withJosa(word: string, pair: Parameters<typeof josa>[1]): string {
  return `${word}${josa(word, pair)}`;
}
