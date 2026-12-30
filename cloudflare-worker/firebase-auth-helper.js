// ============================================================================
// Cloudflare Worker 零相依 Firebase Auth 驗證模組（純 Web Crypto API）
// ----------------------------------------------------------------------------
// 用途：配合 Phase B 升級，讓免費方案的 Cloudflare Worker（summer-cherry-d66e）
//       免裝任何 npm 套件即可完成兩件核心安全工作：
//   1. createFirebaseCustomToken()：驗證員工帳密後，簽發標準 RS256 Firebase Custom Token
//      前端直接呼叫既有已載入的 signInWithCustomToken(auth, token)，即可獲得受 Firestore Rules 認證的身分。
//   2. verifyFirebaseIdToken()：驗證前端帶來的 Authorization: Bearer <Firebase ID Token>
//      讓 Worker 端點（提醒同步、手動測試、未來 AI 代理）不再依賴前端明文靜態密鑰。
//   3. hashPbkdf2Password() / verifyPasswordHash()：與 js/core.js 的 pbkdf2_100k_ 格式 100% 相容，
//      現有員工密碼雜湊可直接移至後端驗證，無須強迫全員重設密碼。
//
// 執行環境相容：Cloudflare Workers（V8 Isolate）與 Node.js 18+（globalThis.crypto.subtle）
// ============================================================================

export const FIREBASE_CUSTOM_TOKEN_AUD =
    'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit';

export const GOOGLE_SECURETOKEN_JWKS_URL =
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

export const PBKDF2_PREFIX = 'pbkdf2_100k_';
const LEGACY_SHA256_PREFIX = 'sha256_';
const PBKDF2_ITERATIONS = 100000;
const PBKDF2_SALT_SUFFIX = '::work_pbkdf2_v2';

// Firebase Custom Claims 禁止覆寫的保留鍵名稱
const RESERVED_FIREBASE_CLAIMS = new Set([
    'acr', 'amr', 'at_hash', 'aud', 'auth_time', 'azp', 'cnf', 'c_hash',
    'exp', 'firebase', 'iat', 'iss', 'jti', 'nbf', 'nonce', 'sub'
]);

// 允許嵌入 Custom Claims 的主分頁與進階選單白名單（與 js/core.js / firestore.rules 一致）
export const ALLOWED_TAB_KEYS = new Set([
    'map', 'gallery', 'patrol', 'hygiene', 'coldRoom', 'closing', 'timeline', 'memo', 'procurement'
]);

export const ALLOWED_MENU_KEYS = new Set([
    'meetingReport', 'logs', 'cleanerFlow', 'attendance',
    'userManage', 'wecomReminder', 'tabVisibility', 'clickSound', 'dataBackup'
]);

// ----------------------------------------------------------------------------
// Base64URL / PEM / 常數時間比對底層工具
// ----------------------------------------------------------------------------
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToBase64Url(bytes) {
    let binary = '';
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    for (let i = 0; i < arr.length; i++) {
        binary += String.fromCharCode(arr[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(str) {
    if (typeof str !== 'string' || !/^[A-Za-z0-9_-]+$/.test(str)) {
        throw new Error('無效的 Base64URL 編碼格式');
    }
    let b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4 !== 0) b64 += '=';
    const binary = atob(b64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        out[i] = binary.charCodeAt(i);
    }
    return out;
}

function jsonToBase64Url(obj) {
    return bytesToBase64Url(textEncoder.encode(JSON.stringify(obj)));
}

function base64UrlToJson(segment) {
    const raw = textDecoder.decode(base64UrlToBytes(segment));
    return JSON.parse(raw);
}

function bytesToHex(bytes) {
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let hex = '';
    for (let i = 0; i < arr.length; i++) {
        hex += arr[i].toString(16).padStart(2, '0');
    }
    return hex;
}

async function constantTimeEqualString(a, b) {
    const sA = String(a || '');
    const sB = String(b || '');
    if (!sA || !sB) return false;
    const [hA, hB] = await Promise.all([
        crypto.subtle.digest('SHA-256', textEncoder.encode(sA)),
        crypto.subtle.digest('SHA-256', textEncoder.encode(sB))
    ]);
    const vA = new Uint8Array(hA);
    const vB = new Uint8Array(hB);
    if (typeof crypto.subtle.timingSafeEqual === 'function') {
        return crypto.subtle.timingSafeEqual(vA, vB);
    }
    let diff = 0;
    for (let i = 0; i < vA.length; i++) diff |= (vA[i] ^ vB[i]);
    return diff === 0;
}

function pemPrivateKeyToDer(pem) {
    const normalized = String(pem || '').replace(/\\n/g, '\n').trim();
    const match = normalized.match(
        /-----BEGIN PRIVATE KEY-----([\s\S]+?)-----END PRIVATE KEY-----/
    );
    if (!match) {
        throw new Error('Service Account 私鑰必須為 PKCS#8 PEM 格式（BEGIN PRIVATE KEY）');
    }
    const cleanB64 = match[1].replace(/\s+/g, '');
    const binary = atob(cleanB64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
}

// ----------------------------------------------------------------------------
// 1. 與 js/core.js 完全相容的 PBKDF2 密碼雜湊與驗證
// ----------------------------------------------------------------------------
export async function hashPbkdf2Password(password, salt) {
    const pwdStr = String(password || '');
    const saltStr = String(salt || '');
    if (!pwdStr || !saltStr) {
        throw new Error('密碼與鹽值不可為空');
    }
    const keyMaterial = await crypto.subtle.importKey(
        'raw',
        textEncoder.encode(pwdStr),
        'PBKDF2',
        false,
        ['deriveBits']
    );
    const bits = await crypto.subtle.deriveBits(
        {
            name: 'PBKDF2',
            salt: textEncoder.encode(saltStr + PBKDF2_SALT_SUFFIX),
            iterations: PBKDF2_ITERATIONS,
            hash: 'SHA-256'
        },
        keyMaterial,
        256
    );
    return PBKDF2_PREFIX + bytesToHex(bits);
}

/**
 * 驗證使用者密碼雜湊（相容現有 pbkdf2_100k_ 與舊版 sha256_）
 * @returns {Promise<{ ok: boolean, needsUpgrade: boolean }>}
 */
export async function verifyPasswordHash(password, salt, expectedHash, options = {}) {
    const allowLegacySha256 = options.allowLegacySha256 !== false;
    const expected = String(expectedHash || '').trim();
    if (!password || !salt || !expected) {
        return { ok: false, needsUpgrade: false };
    }
    if (expected.startsWith(PBKDF2_PREFIX)) {
        const derived = await hashPbkdf2Password(password, salt);
        const ok = await constantTimeEqualString(derived, expected);
        return { ok, needsUpgrade: false };
    }
    if (allowLegacySha256 && expected.startsWith(LEGACY_SHA256_PREFIX)) {
        const raw = `${salt}::${password}`;
        const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(raw));
        const derived = LEGACY_SHA256_PREFIX + bytesToHex(digest);
        const ok = await constantTimeEqualString(derived, expected);
        return { ok, needsUpgrade: ok };
    }
    return { ok: false, needsUpgrade: false };
}

// ----------------------------------------------------------------------------
// 2. 將 Work-main 員工權限結構轉成緊湊 Custom Claims（遠低於 Firebase 1,000 bytes 上限）
// ----------------------------------------------------------------------------
export function buildCompactUserClaims(userRecord) {
    if (!userRecord || typeof userRecord !== 'object') {
        throw new Error('userRecord 必須為物件');
    }
    const role = userRecord.role === 'admin' ? 'admin' : 'staff';
    const name = String(userRecord.name || '').trim().slice(0, 40);
    if (!name) {
        throw new Error('使用者姓名不可為空');
    }

    if (role === 'admin') {
        return {
            role: 'admin',
            name,
            csMap: true,
            tabs: Array.from(ALLOWED_TAB_KEYS),
            menus: Array.from(ALLOWED_MENU_KEYS)
        };
    }

    const vis = (userRecord.tabVisibility && typeof userRecord.tabVisibility === 'object')
        ? userRecord.tabVisibility
        : {};
    const tabs = [];
    for (const key of ALLOWED_TAB_KEYS) {
        if (vis[key] === true) tabs.push(key);
    }
    const menus = [];
    for (const key of ALLOWED_MENU_KEYS) {
        if (vis[`menu_${key}`] === true) menus.push(key);
    }
    return {
        role: 'staff',
        name,
        csMap: userRecord.canViewCsMap === true,
        tabs,
        menus
    };
}

// ----------------------------------------------------------------------------
// 3. 簽發 Firebase Custom Token（供前端呼叫 signInWithCustomToken）
// ----------------------------------------------------------------------------
const _importedPrivateKeyCache = new Map();

async function getSigningPrivateKey(privateKeyPem) {
    const cacheKey = String(privateKeyPem || '').slice(0, 96) + ':' + String(privateKeyPem || '').length;
    if (_importedPrivateKeyCache.has(cacheKey)) {
        return _importedPrivateKeyCache.get(cacheKey);
    }
    const der = pemPrivateKeyToDer(privateKeyPem);
    const key = await crypto.subtle.importKey(
        'pkcs8',
        der,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['sign']
    );
    if (_importedPrivateKeyCache.size > 4) _importedPrivateKeyCache.clear();
    _importedPrivateKeyCache.set(cacheKey, key);
    return key;
}

/**
 * 產生標準 Firebase Custom Token（RS256）
 * @param {{ client_email: string, private_key: string }} serviceAccount Firebase 服務帳戶 JSON
 * @param {string} uid 使用者唯一識別碼（1~128 字元）
 * @param {Record<string, any>} [claims] 寫入 token 的自訂權限聲明（序列化後須 <= 1000 bytes）
 * @param {{ ttlSeconds?: number, nowSeconds?: number }} [options]
 * @returns {Promise<{ token: string, expiresAt: number }>}
 */
export async function createFirebaseCustomToken(serviceAccount, uid, claims = {}, options = {}) {
    const clientEmail = String(serviceAccount?.client_email || '').trim();
    const privateKeyPem = String(serviceAccount?.private_key || '').trim();
    if (!clientEmail || !privateKeyPem) {
        throw new Error('缺少 Firebase Service Account 的 client_email 或 private_key');
    }

    const cleanUid = String(uid || '').trim();
    if (!cleanUid || cleanUid.length > 128) {
        throw new Error('uid 必須為 1 至 128 字元的非空字串');
    }

    const safeClaims = {};
    if (claims && typeof claims === 'object') {
        for (const [k, v] of Object.entries(claims)) {
            if (RESERVED_FIREBASE_CLAIMS.has(k)) {
                throw new Error(`Custom Claims 不可使用 Firebase 保留欄位：${k}`);
            }
            if (v !== undefined) safeClaims[k] = v;
        }
    }
    const serializedClaimsBytes = textEncoder.encode(JSON.stringify(safeClaims)).length;
    if (serializedClaimsBytes > 1000) {
        throw new Error(`Custom Claims 大小為 ${serializedClaimsBytes} bytes，超過 Firebase 1,000 bytes 上限`);
    }

    const nowSec = Number.isFinite(options.nowSeconds)
        ? Math.floor(options.nowSeconds)
        : Math.floor(Date.now() / 1000);
    // Firebase 規定 Custom Token 效期不可超過 3600 秒（1 小時）
    const ttlSec = Math.max(60, Math.min(3600, Math.floor(options.ttlSeconds || 3600)));
    const expSec = nowSec + ttlSec;

    const header = { alg: 'RS256', typ: 'JWT' };
    const payload = {
        iss: clientEmail,
        sub: clientEmail,
        aud: FIREBASE_CUSTOM_TOKEN_AUD,
        iat: nowSec,
        exp: expSec,
        uid: cleanUid
    };
    if (Object.keys(safeClaims).length > 0) {
        payload.claims = safeClaims;
    }

    const signingInput = `${jsonToBase64Url(header)}.${jsonToBase64Url(payload)}`;
    const signingKey = await getSigningPrivateKey(privateKeyPem);
    const sigBuf = await crypto.subtle.sign(
        { name: 'RSASSA-PKCS1-v1_5' },
        signingKey,
        textEncoder.encode(signingInput)
    );
    const token = `${signingInput}.${bytesToBase64Url(sigBuf)}`;
    return { token, expiresAt: expSec * 1000 };
}

// ----------------------------------------------------------------------------
// 4. 驗證前端送來的 Firebase ID Token（供 Worker 保護 API 端點與 AI 代理）
// ----------------------------------------------------------------------------
let _jwksCache = {
    keysByKid: new Map(),
    expiresAtMs: 0
};

export function clearJwksCache() {
    _jwksCache = { keysByKid: new Map(), expiresAtMs: 0 };
}

function parseMaxAgeMs(cacheControlHeader) {
    const m = String(cacheControlHeader || '').match(/max-age\s*=\s*(\d+)/i);
    if (!m) return 5 * 60 * 1000;
    const sec = Math.max(60, Math.min(24 * 3600, parseInt(m[1], 10) || 300));
    return sec * 1000;
}

async function importRsaVerifyKeyFromJwk(jwk) {
    return crypto.subtle.importKey(
        'jwk',
        jwk,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify']
    );
}

async function getGooglePublicKeyByKid(kid, options = {}) {
    // 支援於單元測試或離線驗證直接注入 JWK 集合（不需連網）
    if (options.jwksOverride && Array.isArray(options.jwksOverride.keys)) {
        const matched = options.jwksOverride.keys.find(k => k && k.kid === kid);
        if (!matched) return null;
        return importRsaVerifyKeyFromJwk(matched);
    }

    const nowMs = Date.now();
    if (_jwksCache.expiresAtMs > nowMs && _jwksCache.keysByKid.has(kid)) {
        return _jwksCache.keysByKid.get(kid);
    }

    const fetchImpl = options.fetchImpl || fetch;
    const jwksUrl = options.jwksUrl || GOOGLE_SECURETOKEN_JWKS_URL;
    const resp = await fetchImpl(jwksUrl, { method: 'GET' });
    if (!resp.ok) {
        throw new Error(`無法取得 Google 公鑰清單（HTTP ${resp.status}）`);
    }
    const body = await resp.json();
    const keys = Array.isArray(body?.keys) ? body.keys : [];
    const nextMap = new Map();
    for (const jwk of keys) {
        if (jwk && jwk.kid && jwk.kty === 'RSA') {
            nextMap.set(jwk.kid, await importRsaVerifyKeyFromJwk(jwk));
        }
    }
    _jwksCache = {
        keysByKid: nextMap,
        expiresAtMs: nowMs + parseMaxAgeMs(resp.headers?.get?.('Cache-Control'))
    };
    return nextMap.get(kid) || null;
}

export function extractBearerToken(request) {
    const authHdr = String(request?.headers?.get?.('Authorization') || '').trim();
    const match = authHdr.match(/^Bearer\s+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i);
    return match ? match[1] : '';
}

/**
 * 完整驗證 Firebase ID Token（簽章、發行者、專案受眾、效期、非匿名檢查）
 * @param {string} idToken 前端 auth.currentUser.getIdToken() 取得之 JWT
 * @param {string} projectId Firebase 專案 ID（本專案為 'work-eb62f'）
 * @param {{ clockSkewSec?: number, nowSeconds?: number, rejectAnonymous?: boolean, jwksOverride?: { keys: any[] }, fetchImpl?: Function }} [options]
 */
export async function verifyFirebaseIdToken(idToken, projectId, options = {}) {
    const cleanProjectId = String(projectId || '').trim();
    if (!cleanProjectId) {
        throw new Error('缺少 Firebase projectId');
    }
    if (typeof idToken !== 'string') {
        throw new Error('ID Token 格式錯誤');
    }
    const parts = idToken.trim().split('.');
    if (parts.length !== 3) {
        throw new Error('ID Token 必須包含標準 3 段 JWT 結構');
    }

    const [headerSeg, payloadSeg, sigSeg] = parts;
    const header = base64UrlToJson(headerSeg);
    const payload = base64UrlToJson(payloadSeg);

    if (header?.alg !== 'RS256') {
        throw new Error(`不允許的簽章演算法：${header?.alg || 'unknown'}`);
    }
    if (!header?.kid || typeof header.kid !== 'string') {
        throw new Error('ID Token 缺少公鑰識別碼（kid）');
    }

    const expectedIss = `https://securetoken.google.com/${cleanProjectId}`;
    const nowSec = Number.isFinite(options.nowSeconds)
        ? Math.floor(options.nowSeconds)
        : Math.floor(Date.now() / 1000);
    const clockSkewSec = Number.isFinite(options.clockSkewSec) ? Math.max(0, options.clockSkewSec) : 60;

    if (payload?.aud !== cleanProjectId) {
        throw new Error('ID Token 專案受眾（aud）不符');
    }
    if (payload?.iss !== expectedIss) {
        throw new Error('ID Token 發行者（iss）不符');
    }
    if (typeof payload?.sub !== 'string' || !payload.sub.trim() || payload.sub.length > 128) {
        throw new Error('ID Token 缺少合法使用者主體（sub）');
    }
    if (!Number.isFinite(payload?.exp) || payload.exp <= (nowSec - clockSkewSec)) {
        throw new Error('ID Token 已過期');
    }
    if (!Number.isFinite(payload?.iat) || payload.iat > (nowSec + clockSkewSec)) {
        throw new Error('ID Token 簽發時間（iat）異常');
    }
    if (payload?.auth_time !== undefined && (!Number.isFinite(payload.auth_time) || payload.auth_time > (nowSec + clockSkewSec))) {
        throw new Error('ID Token 認證時間（auth_time）異常');
    }

    const signInProvider = String(payload?.firebase?.sign_in_provider || '');
    if (options.rejectAnonymous !== false && signInProvider === 'anonymous') {
        throw new Error('已拒絕匿名登入權杖，請使用正式帳號登入');
    }

    const verifyKey = await getGooglePublicKeyByKid(header.kid, options);
    if (!verifyKey) {
        throw new Error(`找不到對應的 Google 驗證公鑰（kid=${header.kid}）`);
    }

    const signingInputBytes = textEncoder.encode(`${headerSeg}.${payloadSeg}`);
    const sigBytes = base64UrlToBytes(sigSeg);
    const signatureValid = await crypto.subtle.verify(
        { name: 'RSASSA-PKCS1-v1_5' },
        verifyKey,
        sigBytes,
        signingInputBytes
    );
    if (!signatureValid) {
        throw new Error('ID Token 數位簽章驗證失敗');
    }

    return {
        uid: payload.sub,
        role: payload.role === 'admin' ? 'admin' : (payload.role === 'staff' ? 'staff' : 'guest'),
        name: typeof payload.name === 'string' ? payload.name : '',
        csMap: payload.csMap === true,
        tabs: Array.isArray(payload.tabs) ? payload.tabs : [],
        menus: Array.isArray(payload.menus) ? payload.menus : [],
        signInProvider,
        exp: payload.exp,
        claims: payload
    };
}
