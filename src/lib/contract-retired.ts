/**
 * สัญญาตั้งต้นรุ่นเก่า (ก่อนเปลี่ยนเป็นแบบเลือกข้อ) ที่กิจการบันทึกไว้โดยไม่ได้แก้
 * เก็บเฉพาะลายนิ้วมือ (SHA-256) ของข้อความ ไม่เก็บเนื้อหา · ตรงกัน = ถือว่ายังไม่ได้แก้ ใช้สัญญาตั้งต้นใหม่แทน
 * ข้อความก่อนคิดลายนิ้วมือ: เปลี่ยน \r\n เป็น \n แล้วตัดช่องว่างหัวท้าย (เหมือน supabase/migrations/0033)
 */
export const RETIRED_DEFAULT_SHA256 = new Set([
  "0722d5563f97414c76bffe02386dbde084e6303ef58731b9bee9f6c67e49663e",
  "1006b2e120e175002be604b54db0dd10c94f6b92a338a44056e1b514fec2ecfa",
  "1013f3371bf54c9b4940ccd1d313cc14ee8a45cb49f0cd2a2b7bea384711bc4e",
  "1209fa42b11c34db98e77a045b14b0f406ce2b929d9290295d1652f02378bfaf",
  "1a4c2c24dd95c3483ae33f36d6699591afb1ef543e9e9b1bb1f3e65780c56e28",
  "20c017cf570dad990fc90c54476e665a05a048fee084e65439148816ca770ad9",
  "2160903e0d19f8c59018136bbdb21d5264ded47ac2cfb0a5c2ff0c2fa0acee68",
  "24e79e6732fb22800354cfedf0eec17f3574c18daad0562e3a96a471cc2af969",
  "2d11031b8ec375c6356832af1c12e222b59bb9123571bd1d9a628d44220425e1",
  "30640881fb14292fa0e57afab38aaecd75b5f13f9cf531d55d9ca0916cb80104",
  "3f5a917a14d593da3bd7da48f3ab70b4d4e297acb79c49e41e65cfca1a077a4b",
  "400d0f1250a03acd31c1b27a539b434b06b0dd67c104c855949db2a6cce71092",
  "43abf66b0b5ebcc64420e87a21af222d7bf8395c9aa1d879b884ae5b9871a695",
  "65b85b48e46a928f1adc0104573c5c8ca317591e141ee66281e92f0fbae3b9fc",
  "6ab24b7867156825119dd4a0b6bc4826c5beae0d30b026ffdee71f7e21fe5f5d",
  "72b11febd6c8434b105f701cabb1d12381d1418221da609544863fea67a3973a",
  "7323a2508fabccf10e892cb089f30add5233b2ac4a08ae523fa84ea3d36cd80b",
  "817ac240ab81b5dba44397ea5934e76a4a5b7d5874d18c9cbfabdf276bb5e668",
  "81e88d864963ce8f48827666dfad993f9d6d5c40a1fe13e0f5d53b886e102be1",
  "9a0fc0ffbedadfe2ccae2f6e925635f58b05f67b47b87690b00fccde625d6f26",
  "c132f94cc4ee83c8357a9d20b49beae83cfb7e898716598bd10f852c33572d6f",
  "c8779db1b4136200f582764d0981e9c27c2161bc104e1a5143006e1d415a288e",
  "d33c11a76b034f04a4188e469937eb8ef09513bb08519890bdfec1c3b3a58521",
  "d6273b90532a9edf88b8ced7e958be1fadd8d6a6007df49d61576076176305ab",
  "defcab23ea5d3dedf09df4b5639c8a8a3d5ac816cd687782f8258c434b2d8104",
  "e432458ffc2eb604d0a2bc6c751d717ba2e6814e64db6b3b7d320dadcac8cab5",
  "ecc5a136354be1dfdbd47a31138b06d43df919e223f7ab762c5f8244d324f480",
  "fa274121ce9fee65f73ba1dba58cb36165776396fd668242e1930eba862fd9ec",
]);

export function normalizeTemplate(body: string) {
  return body.replace(/\r\n?/g, "\n").trim();
}

export function isRetiredDefault(body: string | null | undefined) {
  if (!body?.trim() || body.trim().startsWith("{")) return false;
  return RETIRED_DEFAULT_SHA256.has(sha256Hex(normalizeTemplate(body)));
}

// SHA-256 แบบไม่ต้องรอ (ใช้ได้ทั้งเบราว์เซอร์และเซิร์ฟเวอร์)
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01,
  0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
  0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08,
  0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256Hex(text: string): string {
  const data = new TextEncoder().encode(text);
  const bitLen = data.length * 8;
  const padded = new Uint8Array(((data.length + 9 + 63) >> 6) << 6);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bitLen / 2 ** 32));
  view.setUint32(padded.length - 4, bitLen >>> 0);
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] += a;
    h[1] += b;
    h[2] += c;
    h[3] += d;
    h[4] += e;
    h[5] += f;
    h[6] += g;
    h[7] += hh;
  }
  return Array.from(h, (x) => x.toString(16).padStart(8, "0")).join("");
}
