// 자료실(출입금지) 게시물 암호화
// 사용법: node scripts/archive-encrypt.mjs posts.json 비밀번호
//   posts.json = [{ "title": "제목", "date": "2026-12-02", "body": "내용" }, ...]
// 출력된 한 줄을 content/archive.html 의 SEALED 값으로 바꿔 넣으세요.
// 원문(posts.json)은 저장소에 올리지 마세요.
import { readFileSync } from "node:fs";
import { webcrypto as crypto } from "node:crypto";

const [file, password] = process.argv.slice(2);
if (!file || !password) { console.error("사용법: node scripts/archive-encrypt.mjs posts.json 비밀번호"); process.exit(1); }

const posts = JSON.parse(readFileSync(file, "utf8"));
const enc = new TextEncoder();
const salt = crypto.getRandomValues(new Uint8Array(16));
const iv = crypto.getRandomValues(new Uint8Array(12));
const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 200000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(posts))));
const b64 = u => Buffer.from(u).toString("base64");
console.log(JSON.stringify({ salt: b64(salt), iv: b64(iv), data: b64(data) }));
