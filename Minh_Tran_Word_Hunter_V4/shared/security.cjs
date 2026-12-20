'use strict';

const crypto = require('node:crypto');
const ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
const SESSION_COOKIE = '__Host-reasy_session';
const MAX_BODY = 10_000_000;

function validId(value) {
  return typeof value === 'string' && ID.test(value);
}

function sessionToken(event) {
  const headers = event.headers || {};
  const authorization = headers.authorization || headers.Authorization;
  if (authorization) return String(authorization).replace(/^Bearer\s+/i, '');
  if ((headers['x-reasy-session'] || headers['X-Reasy-Session']) !== '1') return '';
  const cookie = String(headers.cookie || headers.Cookie || '');
  return cookie.split(';').map(value => value.trim()).find(value => value.startsWith(SESSION_COOKIE + '='))?.slice(SESSION_COOKIE.length + 1) || '';
}

function cookie(token, remember, maxAge) {
  return SESSION_COOKIE + '=' + token + '; Path=/; Secure; HttpOnly; SameSite=Strict' +
    (token ? (remember ? '; Max-Age=' + maxAge : '') : '; Max-Age=0');
}

function requestOriginAllowed(event) {
  const headers = event.headers || {};
  const origin = headers.origin || headers.Origin;
  if (!origin) return true;
  try {
    const host = headers.host || headers.Host;
    return Boolean(host) && new URL(origin).host === host &&
      ['https:', 'http:'].includes(new URL(origin).protocol);
  } catch { return false; }
}

const budgets = new Map();
function localBudget(key, limit, seconds, now = Date.now()) {
  const current = budgets.get(key);
  if (current && current.until > now) {
    if (current.count >= limit) return false;
    current.count++;
    return true;
  }
  if (budgets.size >= 4096 && !budgets.has(key)) {
    for (const [oldKey, entry] of budgets) {
      if (entry.until <= now) budgets.delete(oldKey);
    }
    if (budgets.size >= 4096) budgets.delete(budgets.keys().next().value);
  }
  budgets.set(key, {count: 1, until: now + seconds * 1000});
  return true;
}

function hashedKey(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function clientIp(event) {
  const headers = event.headers || {};
  return String(headers['cf-connecting-ip'] || headers['CF-Connecting-IP'] || headers['x-nf-client-connection-ip'] || 'unknown').slice(0, 128);
}

function imageDimensions(bytes,type) {
  if(type==='png'&&bytes.length>=24&&bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))&&bytes.toString('ascii',12,16)==='IHDR'){
    return [bytes.readUInt32BE(16),bytes.readUInt32BE(20)];
  }
  if(type==='jpeg'&&bytes.length>=4&&bytes.readUInt16BE(0)===0xffd8){
    let index=2;
    while(index+4<=bytes.length&&bytes[index]===0xff){
      while(bytes[index]===0xff)index++;
      const marker=bytes[index++];
      if(marker===0xda||marker===0xd9)break;
      if(index+2>bytes.length)break;
      const length=bytes.readUInt16BE(index);
      if(length<2||index+length>bytes.length)break;
      if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)&&length>=8){
        return [bytes.readUInt16BE(index+5),bytes.readUInt16BE(index+3)];
      }
      index+=length;
    }
  }
  if(type==='webp'&&bytes.length>=30&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'){
    const kind=bytes.toString('ascii',12,16);
    if(kind==='VP8X')return [1+bytes.readUIntLE(24,3),1+bytes.readUIntLE(27,3)];
    if(kind==='VP8L'&&bytes[20]===0x2f){const bits=bytes.readUInt32LE(21);return [1+(bits&0x3fff),1+((bits>>>14)&0x3fff)];}
    if(kind==='VP8 '&&bytes.subarray(23,26).equals(Buffer.from('9d012a','hex')))return [bytes.readUInt16LE(26)&0x3fff,bytes.readUInt16LE(28)&0x3fff];
  }
  return null;
}

function validImage(value,maxBytes) {
  if(typeof value!=='string'||value.length>Math.ceil(maxBytes/3)*4+60)return false;
  const match=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if(!match)return false;
  const bytes=Buffer.from(match[2],'base64');
  if(bytes.length>maxBytes||bytes.toString('base64')!==match[2])return false;
  const dimensions=imageDimensions(bytes,match[1]);
  return Boolean(dimensions&&dimensions.every(n=>n>0&&n<=8192)&&dimensions[0]*dimensions[1]<=16000000);
}

module.exports = {validId, sessionToken, cookie, requestOriginAllowed, localBudget, hashedKey, clientIp, validImage, MAX_BODY};
