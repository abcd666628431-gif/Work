// Cloudflare Worker：企業微信 24 小時雲端自動提醒（零 Firebase 讀取版，使用 Cloudflare 免費 KV 儲存空間）
// 部署方式：貼到 Cloudflare Dashboard -> Workers -> 你的 Worker -> Edit Code -> Deploy
// 必填設定（缺少任一項時服務會基於安全預設拒絕寫入與查詢）：
//   1. 環境變數（Secret）：WECOM_WEBHOOK_URL ＝ 企業微信群組機器人完整 Webhook 網址
//   2. 環境變數（Secret）：API_SECRET ＝ 至少 16–32 字元的隨機密鑰（必填，未設時所有受保護介面一律回傳 503）
//   3. 環境變數：ALLOWED_ORIGINS ＝ 允許呼叫的前端來源白名單，多個以逗號分隔（例如 https://你的帳號.github.io）
//   4. KV 綁定（Bindings）：變數名稱填 REMINDER_KV，選擇你建立的免費 KV 儲存空間
//   5. Cron Triggers：* * * * *（每分鐘自動檢查）
// 選填進階設定：
//   - 環境變數（Secret）：MANUAL_TEST_SECRET ＝ 手動測試發送專用密鑰（未設時沿用 API_SECRET）
// 唯讀診斷端點：GET /?diag=1（必須透過請求標頭 X-Worker-Secret 或 Authorization: Bearer 驗證，且已自動遮罩員工姓名與自訂內文）

const KV_SNAPSHOT_KEY = 'reminder_snapshot_v1';
const KV_SENT_KEY = 'sent_log_v1';
const KV_SENT_PREFIX = 'sent_v2:';
const KV_RATELIMIT_PREFIX = 'rl_manual_v1:';
const SENT_KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const SENT_KEEP_SEC = 7 * 24 * 60 * 60;
const MANUAL_TEST_PREFIX = '🔔【測試提醒】';
const SAFE_USERID_RE = /^[A-Za-z0-9_.-]{1,64}$/;

const LOC_NAMES = {
    pt_1: '客服室',
    pt_2: '一樓大清點',
    pt_3: '花園仔',
    pt_4: '魚檔',
    pt_5: '整體巡邏',
    pt_6: '地面層 大清點',
    pt_10: '活動',
    pt_7: '休息'
};

const BASE_SECURITY_HEADERS = {
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    'Vary': 'Origin'
};

const BASE_CORS_HEADERS = {
    ...BASE_SECURITY_HEADERS,
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Worker-Secret, Authorization'
};

function getAllowedOrigins(env) {
    const raw = String(env?.ALLOWED_ORIGINS || '').trim();
    if (!raw) return [];
    return raw.split(',').map(s => s.trim().replace(/\/+$/, '')).filter(Boolean);
}

function buildCorsHeaders(request, env) {
    const reqOrigin = String(request?.headers?.get('Origin') || '').trim().replace(/\/+$/, '');
    const allowed = getAllowedOrigins(env);
    if (allowed.length > 0 && reqOrigin && allowed.includes(reqOrigin)) {
        return { ...BASE_CORS_HEADERS, 'Access-Control-Allow-Origin': reqOrigin };
    }
    // 嚴禁退化為 '*' 或反射未經驗證的來源
    return { ...BASE_SECURITY_HEADERS };
}

function isOriginAllowed(request, env) {
    const allowed = getAllowedOrigins(env);
    const reqOrigin = String(request?.headers?.get('Origin') || '').trim().replace(/\/+$/, '');
    // 瀏覽器跨來源預檢或附帶 Origin 標頭時採預設拒絕（Fail-Closed）
    if (request.method === 'OPTIONS') {
        return !!(allowed.length > 0 && reqOrigin && allowed.includes(reqOrigin));
    }
    if (reqOrigin) {
        return !!(allowed.length > 0 && allowed.includes(reqOrigin));
    }
    // 無 Origin 標頭之非瀏覽器請求仍須通過嚴格 API_SECRET 驗證（健康檢查除外）
    return true;
}

function isApiSecretConfigured(env) {
    return String(env?.API_SECRET || '').trim().length > 0;
}

function extractRequestSecret(request) {
    const hdr = String(request?.headers?.get('X-Worker-Secret') || '').trim();
    if (hdr) return hdr;
    const authHdr = String(request?.headers?.get('Authorization') || '').trim();
    if (/^Bearer\s+/i.test(authHdr)) {
        return authHdr.replace(/^Bearer\s+/i, '').trim();
    }
    return '';
}

// 透過雙邊 SHA-256 摘要 + 常數時間比對，避免長度側漏與時序側通道攻擊
async function timingSafeEqualSecret(candidate, expected) {
    const a = String(candidate || '');
    const b = String(expected || '');
    if (!a || !b) return false;
    const enc = new TextEncoder();
    const [hashA, hashB] = await Promise.all([
        crypto.subtle.digest('SHA-256', enc.encode(a)),
        crypto.subtle.digest('SHA-256', enc.encode(b))
    ]);
    const viewA = new Uint8Array(hashA);
    const viewB = new Uint8Array(hashB);
    if (typeof crypto.subtle.timingSafeEqual === 'function') {
        return crypto.subtle.timingSafeEqual(viewA, viewB);
    }
    let diff = 0;
    for (let i = 0; i < viewA.length; i++) diff |= (viewA[i] ^ viewB[i]);
    return diff === 0;
}

// 預設拒絕（Fail-Closed）：未設 API_SECRET 一律回傳未授權，且完全移除 ?key= 網址參數支援
async function isWorkerAuthorized(request, env, allowManualSecret = false) {
    const apiSecret = String(env?.API_SECRET || '').trim();
    if (!apiSecret) return false;
    const supplied = extractRequestSecret(request);
    if (!supplied) return false;
    if (await timingSafeEqualSecret(supplied, apiSecret)) return true;
    if (allowManualSecret) {
        const manualSecret = String(env?.MANUAL_TEST_SECRET || '').trim();
        if (manualSecret && await timingSafeEqualSecret(supplied, manualSecret)) return true;
    }
    return false;
}

// 記憶體快取（減少重複寫入、同實例防重與手動測試頻率限制）
let _lastSyncSig = '';
let _memSentMap = {};
const _inFlightKeys = new Set();
const _manualTestRateMap = new Map();

// 雙層限流：單節點記憶體 + KV 跨節點每分鐘計數，僅信任 Cloudflare 原生 CF-Connecting-IP
async function checkManualTestRateLimit(request, env) {
    const ip = String(request?.headers?.get('CF-Connecting-IP') || '').trim() || 'no-cf-ip';
    const now = Date.now();
    const windowMs = 60 * 1000;
    const maxPerIpPerMin = 6;
    const maxGlobalPerMin = 20;

    // 1. 本地節點記憶體快速攔截
    const list = (_manualTestRateMap.get(ip) || []).filter(ts => (now - ts) < windowMs);
    if (list.length >= maxPerIpPerMin) {
        _manualTestRateMap.set(ip, list);
        return false;
    }

    // 2. 跨節點 KV 持久限流（防止分散式節點繞過）
    if (env?.REMINDER_KV) {
        try {
            const minuteBucket = Math.floor(now / windowMs);
            const ipHash = (await computeSha256Hex(ip)).slice(0, 16);
            const ipKey = `${KV_RATELIMIT_PREFIX}ip:${ipHash}:${minuteBucket}`;
            const globalKey = `${KV_RATELIMIT_PREFIX}all:${minuteBucket}`;
            const [ipCountRaw, globalCountRaw] = await Promise.all([
                env.REMINDER_KV.get(ipKey),
                env.REMINDER_KV.get(globalKey)
            ]);
            const ipCount = parseInt(ipCountRaw || '0', 10) || 0;
            const globalCount = parseInt(globalCountRaw || '0', 10) || 0;
            if (ipCount >= maxPerIpPerMin || globalCount >= maxGlobalPerMin) {
                return false;
            }
            await Promise.all([
                env.REMINDER_KV.put(ipKey, String(ipCount + 1), { expirationTtl: 120 }),
                env.REMINDER_KV.put(globalKey, String(globalCount + 1), { expirationTtl: 120 })
            ]);
        } catch (err) {
            console.warn('[WeCom RateLimit] KV 限流寫入略過：', err);
        }
    }

    list.push(now);
    _manualTestRateMap.set(ip, list);
    if (_manualTestRateMap.size > 500) {
        for (const [k, v] of _manualTestRateMap.entries()) {
            if (!v.length || (now - v[v.length - 1]) >= windowMs) _manualTestRateMap.delete(k);
        }
    }
    return true;
}

function sanitizeMentionedList(rawList, maxCount = 30) {
    if (!Array.isArray(rawList)) return [];
    const seen = new Set();
    const out = [];
    for (const item of rawList) {
        const uid = String(item || '').trim().replace(/^@+/, '');
        if (!uid || /^all$/i.test(uid) || !SAFE_USERID_RE.test(uid)) continue;
        if (!seen.has(uid)) {
            seen.add(uid);
            out.push(uid);
            if (out.length >= maxCount) break;
        }
    }
    return out;
}

function maskStaffName(name) {
    const clean = String(name || '').trim();
    if (!clean) return '***';
    if (clean.length <= 1) return '*';
    return `${clean[0]}${'*'.repeat(Math.min(clean.length - 1, 2))}`;
}

export default {
    async fetch(request, env) {
        const corsHeaders = buildCorsHeaders(request, env);
        if (request.method === 'OPTIONS') {
            if (!isOriginAllowed(request, env)) {
                return new Response(null, { status: 403, headers: corsHeaders });
            }
            return new Response(null, { status: 204, headers: corsHeaders });
        }
        if (!isOriginAllowed(request, env)) {
            return jsonResponse({ ok: false, error: 'Forbidden Origin' }, 403, false, corsHeaders);
        }
        const url = new URL(request.url);
        const secretConfigured = isApiSecretConfigured(env);

        if (request.method === 'GET') {
            // 診斷端點：強制驗證且遮罩個資，不輸出安全組態情報
            if (url.searchParams.get('diag') === '1') {
                if (!secretConfigured) {
                    return jsonResponse({ ok: false, error: 'Service misconfigured: API_SECRET is required' }, 503, false, corsHeaders);
                }
                const authed = await isWorkerAuthorized(request, env, false);
                if (!authed) {
                    return jsonResponse({ ok: false, error: 'Unauthorized' }, 401, false, corsHeaders);
                }
                const diag = await runCloudReminders(env, { dryRun: true, redactPii: true });
                return jsonResponse(diag, 200, true, corsHeaders);
            }
            // 已發送狀態：強制驗證，未授權一律回傳 401 不洩露任何快照時間或發送紀錄
            if (url.pathname === '/sent-status' || url.searchParams.get('sent') === '1') {
                if (!secretConfigured) {
                    return jsonResponse({ ok: false, error: 'Service misconfigured: API_SECRET is required' }, 503, false, corsHeaders);
                }
                const authed = await isWorkerAuthorized(request, env, false);
                if (!authed) {
                    return jsonResponse({ ok: false, error: 'Unauthorized' }, 401, false, corsHeaders);
                }
                const hasKv = !!env.REMINDER_KV;
                const [sentMap, snap] = await Promise.all([readSentMap(env), readSnapshot(env)]);
                return jsonResponse({
                    ok: true,
                    hasKv,
                    snapshotUpdatedAt: snap?.updatedAt || 0,
                    sent: sentMap
                }, 200, false, corsHeaders);
            }
            // 根路徑僅回傳精簡健康訊號，不揭露系統架構、KV 或 Webhook 狀態
            return jsonResponse({ ok: true }, 200, false, corsHeaders);
        }

        if (request.method !== 'POST') {
            return jsonResponse({ ok: false, error: 'Method Not Allowed' }, 405, false, corsHeaders);
        }

        if (!secretConfigured) {
            return jsonResponse({ ok: false, error: 'Service misconfigured: API_SECRET is required' }, 503, false, corsHeaders);
        }

        const contentType = String(request.headers.get('Content-Type') || '').toLowerCase();
        if (contentType && !contentType.includes('application/json')) {
            return jsonResponse({ ok: false, error: 'Unsupported Media Type' }, 415, false, corsHeaders);
        }

        try {
            const rawText = await request.text();
            if (rawText.length > 524288) {
                return jsonResponse({ ok: false, error: 'Payload Too Large' }, 413, false, corsHeaders);
            }
            const body = JSON.parse(rawText || '{}');
            if (!body || typeof body !== 'object' || Array.isArray(body)) {
                return jsonResponse({ ok: false, error: 'Invalid JSON payload' }, 400, false, corsHeaders);
            }

            // 1. 網頁自動同步班表與提醒設定到 Cloudflare KV（強制要求 API_SECRET 驗證）
            if (url.pathname === '/sync-reminders' || body?.action === 'sync') {
                const authed = await isWorkerAuthorized(request, env, false);
                if (!authed) {
                    return jsonResponse({ ok: false, error: 'Unauthorized' }, 401, false, corsHeaders);
                }
                return await handleSyncReminders(env, body, corsHeaders);
            }

            // 2. 手動測試發送（先驗權，未授權一律回傳 401，不揭露 KV 啟用狀態）
            const authedManual = await isWorkerAuthorized(request, env, true);
            if (!authedManual) {
                return jsonResponse({ errcode: 401, errmsg: 'unauthorized' }, 401, false, corsHeaders);
            }

            const content = String(body?.content || '').trim();
            const dedupeKey = String(body?.dedupeKey || '').trim().slice(0, 128);
            const hasManualFlag = body?.manualTest === true;
            const hasTestPrefix = content.startsWith(MANUAL_TEST_PREFIX);

            if (!content) {
                return jsonResponse({ errcode: -1, errmsg: 'empty content' }, 400, false, corsHeaders);
            }

            if (env.REMINDER_KV && !hasManualFlag) {
                // 已啟用雲端排程時，全面攔截任何非手動測試的舊版客戶端發送
                return jsonResponse({
                    errcode: 0,
                    errmsg: 'handled_by_cloud_cron',
                    blockedLegacyClient: true
                }, 200, false, corsHeaders);
            }

            if (hasManualFlag) {
                // 手動測試強制要求具明確測試前綴、內容長度上限與防 @all 單人/少數人範圍保護
                if (!hasTestPrefix) {
                    return jsonResponse({ errcode: -1, errmsg: 'manual test must use test prefix' }, 400, false, corsHeaders);
                }
                if (content.length > 500) {
                    return jsonResponse({ errcode: -1, errmsg: 'manual test content too long' }, 400, false, corsHeaders);
                }
                if (!(await checkManualTestRateLimit(request, env))) {
                    return jsonResponse({ errcode: 429, errmsg: 'too_many_requests' }, 429, false, corsHeaders);
                }
            } else if (content.length > 1800) {
                return jsonResponse({ errcode: -1, errmsg: 'content too long' }, 400, false, corsHeaders);
            }

            const mentioned = sanitizeMentionedList(body?.mentioned_list, hasManualFlag ? 5 : 30);

            if (dedupeKey) {
                const sentMap = await readSentMap(env);
                const claimed = await claimSentLock(env, dedupeKey, sentMap);
                if (!claimed) {
                    return jsonResponse({ errcode: 0, errmsg: 'already_sent', duplicate: true }, 200, false, corsHeaders);
                }
                const res = await sendToWecom(env, content, mentioned);
                if (res.ok) {
                    const ts = Date.now();
                    _memSentMap[dedupeKey] = ts;
                    sentMap[dedupeKey] = ts;
                    await writeSentMap(env, sentMap);
                } else {
                    await releaseSentLock(env, dedupeKey);
                }
                _inFlightKeys.delete(dedupeKey);
                return jsonResponse(res.data, res.status, false, corsHeaders);
            }

            const res = await sendToWecom(env, content, mentioned);
            return jsonResponse(res.data, res.status, false, corsHeaders);
        } catch (err) {
            console.error('[WeCom Worker] 請求處理異常：', err);
            return jsonResponse({ errcode: -1, errmsg: 'bad_request' }, 400, false, corsHeaders);
        }
    },

    async scheduled(event, env, ctx) {
        ctx.waitUntil(runCloudReminders(env, { dryRun: false }));
    }
};

function jsonResponse(payload, status = 200, pretty = false, corsHeaders = null) {
    return new Response(pretty ? JSON.stringify(payload, null, 2) : JSON.stringify(payload), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            ...(corsHeaders || BASE_SECURITY_HEADERS)
        }
    });
}

async function computeSha256Hex(str) {
    try {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
        return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
    } catch (_) {
        let h = 2166136261;
        for (let i = 0; i < str.length; i++) {
            h ^= str.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return 'fnv_' + (h >>> 0).toString(16);
    }
}

function pruneOldSchedules(rawSchedules) {
    const out = {};
    if (!rawSchedules || typeof rawSchedules !== 'object' || Array.isArray(rawSchedules)) return out;
    const nowHkMs = Date.now() + 8 * 3600 * 1000;
    const yesterdayHk = new Date(nowHkMs - 24 * 3600 * 1000);
    const maxFutureHk = new Date(nowHkMs + 60 * 24 * 3600 * 1000);
    const minDate = `${yesterdayHk.getUTCFullYear()}-${String(yesterdayHk.getUTCMonth() + 1).padStart(2, '0')}-${String(yesterdayHk.getUTCDate()).padStart(2, '0')}`;
    const maxDate = `${maxFutureHk.getUTCFullYear()}-${String(maxFutureHk.getUTCMonth() + 1).padStart(2, '0')}-${String(maxFutureHk.getUTCDate()).padStart(2, '0')}`;
    let dateCount = 0;
    for (const [dateKey, list] of Object.entries(rawSchedules)) {
        if (dateCount >= 31) break;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || dateKey < minDate || dateKey > maxDate) continue;
        if (!Array.isArray(list)) continue;
        const cleanList = [];
        for (const item of list) {
            if (cleanList.length >= 200) break;
            if (!item || typeof item !== 'object') continue;
            const name = String(item.name || '').trim().slice(0, 40);
            const locationId = String(item.locationId || '').trim().slice(0, 32);
            const start = normalizeTime(item.start);
            const end = normalizeTime(item.end);
            if (!name || !locationId || !start || !end) continue;
            cleanList.push({ name, locationId, start, end });
        }
        out[dateKey] = cleanList;
        dateCount++;
    }
    return out;
}

// === KV 讀寫工具 ===
async function readSnapshot(env) {
    if (!env.REMINDER_KV) return null;
    try {
        const raw = await env.REMINDER_KV.get(KV_SNAPSHOT_KEY, 'json');
        return (raw && typeof raw === 'object') ? raw : null;
    } catch (err) {
        console.warn('[WeCom KV] 讀取提醒快照失敗：', err);
        return null;
    }
}

async function readSentMap(env) {
    if (!env.REMINDER_KV) return { ..._memSentMap };
    try {
        const raw = await env.REMINDER_KV.get(KV_SENT_KEY, 'json');
        const map = (raw && typeof raw === 'object') ? { ..._memSentMap, ...raw } : { ..._memSentMap };
        return pruneSentMap(map);
    } catch (err) {
        console.warn('[WeCom KV] 讀取已發送紀錄失敗：', err);
        return { ..._memSentMap };
    }
}

async function writeSentMap(env, map, alreadyPruned = false) {
    const cleaned = alreadyPruned ? map : pruneSentMap(map);
    _memSentMap = cleaned;
    if (!env.REMINDER_KV) return false;
    try {
        await env.REMINDER_KV.put(KV_SENT_KEY, JSON.stringify(cleaned));
        return true;
    } catch (err) {
        console.warn('[WeCom KV] 寫入已發送紀錄失敗：', err);
        return false;
    }
}

async function isKeyAlreadySent(env, key, sentMap = null) {
    if (!key) return false;
    if (_inFlightKeys.has(key) || _memSentMap[key] || (sentMap && sentMap[key])) return true;
    if (!env.REMINDER_KV) return false;
    try {
        const single = await env.REMINDER_KV.get(KV_SENT_PREFIX + key);
        if (single) {
            _memSentMap[key] = Number(single) || Date.now();
            return true;
        }
    } catch (err) {
        console.warn('[WeCom KV] 讀取單鍵鎖定失敗：', err);
    }
    return false;
}

// 發送前先搶佔獨立 KV 鍵與記憶體鎖，防止並發雙發或整包 JSON 讀寫互蓋
async function claimSentLock(env, key, sentMap = null, skipKvRead = false) {
    if (!key) return false;
    if (skipKvRead) {
        if (_inFlightKeys.has(key) || _memSentMap[key] || (sentMap && sentMap[key])) return false;
    } else if (await isKeyAlreadySent(env, key, sentMap)) {
        return false;
    }
    const ts = Date.now();
    _inFlightKeys.add(key);
    _memSentMap[key] = ts;
    if (env.REMINDER_KV) {
        try {
            await env.REMINDER_KV.put(KV_SENT_PREFIX + key, String(ts), { expirationTtl: SENT_KEEP_SEC });
        } catch (err) {
            console.warn('[WeCom KV] 寫入單鍵鎖定失敗：', err);
        }
    }
    return true;
}

async function releaseSentLock(env, key) {
    if (!key) return;
    _inFlightKeys.delete(key);
    delete _memSentMap[key];
    if (env.REMINDER_KV) {
        try {
            await env.REMINDER_KV.delete(KV_SENT_PREFIX + key);
        } catch (err) {
            console.warn('[WeCom KV] 解除單鍵鎖定失敗：', err);
        }
    }
}

// 精準觸發視窗：只在觸發當分鐘(0)發送，第 1 分鐘冷卻等待 KV 跨節點同步(>60s)，僅於第 2 / 4 分鐘補漏
function isDueCronMinute(curMins, targetMins) {
    if (targetMins < 0) return false;
    const elapsed = curMins - targetMins;
    return elapsed === 0 || elapsed === 2 || elapsed === 4;
}

function pruneSentMap(map) {
    const now = Date.now();
    const out = {};
    for (const [k, ts] of Object.entries(map || {})) {
        const n = Number(ts) || 0;
        if (n > 0 && (now - n) <= SENT_KEEP_MS) {
            out[k] = n;
        }
    }
    return out;
}

// === 網頁自動同步處理 ===
async function handleSyncReminders(env, body, corsHeaders = null) {
    const hasKv = !!env.REMINDER_KV;
    if (!hasKv) {
        const sentMap = await readSentMap(env);
        return jsonResponse({
            ok: false,
            hasKv: false,
            error: '尚未在 Cloudflare 綁定 REMINDER_KV 儲存空間',
            sent: sentMap
        }, 200, false, corsHeaders);
    }

    if (!body?.schedules || typeof body.schedules !== 'object' || Array.isArray(body.schedules)) {
        return jsonResponse({ ok: false, error: 'Invalid schedules payload' }, 400, false, corsHeaders);
    }

    const schedules = pruneOldSchedules(body.schedules);
    const config = normalizeConfig(body?.config || {});
    // 一律由伺服器端以清理後的正式資料重新計算 SHA-256 簽章，不信任客戶端自傳 signature
    const signature = await computeSha256Hex(JSON.stringify({ schedules, config }));

    if (_lastSyncSig && _lastSyncSig === signature) {
        const sentMap = await readSentMap(env);
        return jsonResponse({ ok: true, hasKv: true, unchanged: true, sent: sentMap }, 200, false, corsHeaders);
    }

    const [sentMap, existing] = await Promise.all([readSentMap(env), readSnapshot(env)]);
    if (existing && existing.signature === signature) {
        _lastSyncSig = signature;
        return jsonResponse({
            ok: true,
            hasKv: true,
            unchanged: true,
            updatedAt: existing.updatedAt || 0,
            sent: sentMap
        }, 200, false, corsHeaders);
    }

    const snapshot = {
        updatedAt: Date.now(),
        signature,
        schedules,
        config
    };
    await env.REMINDER_KV.put(KV_SNAPSHOT_KEY, JSON.stringify(snapshot));
    _lastSyncSig = signature;

    return jsonResponse({
        ok: true,
        hasKv: true,
        updated: true,
        updatedAt: snapshot.updatedAt,
        datesCount: Object.keys(schedules).length,
        sent: sentMap
    }, 200, false, corsHeaders);
}

// === 主排程邏輯（完全不讀取 Firebase） ===
async function runCloudReminders(env, opts = {}) {
    const dryRun = !!opts.dryRun;
    const redactPii = !!opts.redactPii;
    const hasWebhookUrl = !!String(env.WECOM_WEBHOOK_URL || '').trim();
    const hasKv = !!env.REMINDER_KV;
    const hkNow = getHkNowParts();
    const { today, curMins, dow } = hkNow;

    const diag = {
        ok: true,
        mode: dryRun ? 'kv-dry-run-readonly' : 'kv-live',
        firebaseReads: 0,
        hasWebhookUrl,
        hasKv,
        hkNow: { today, time: formatMinsToHHMM(curMins), curMins, dow },
        snapshot: {
            exists: false,
            updatedAt: '',
            availableDates: []
        },
        shifts: {},
        dueNow: { handover: [], rest: [], custom: [] },
        upcomingNext: { handover: [], rest: [], custom: [] },
        sentResults: []
    };

    if (!hasWebhookUrl && !dryRun) {
        diag.ok = false;
        diag.error = 'Missing WECOM_WEBHOOK_URL';
        return diag;
    }

    if (!hasKv) {
        diag.ok = false;
        diag.error = '尚未綁定 REMINDER_KV（請至 Cloudflare Worker Settings -> Bindings 新增 KV 綁定，名稱填 REMINDER_KV）';
        return diag;
    }

    // 夜間 22:30–06:00 休眠（除非手動診斷）
    if (!dryRun && (curMins >= 1350 || curMins < 360)) {
        diag.skipped = 'overnight-sleep';
        return diag;
    }

    const [snap, sentMap] = await Promise.all([readSnapshot(env), readSentMap(env)]);
    if (!snap) {
        diag.snapshot.exists = false;
        diag.error = 'KV 尚未收到網頁同步資料，請打開一次網頁即會自動同步';
        return diag;
    }

    const rawSchedules = (snap.schedules && typeof snap.schedules === 'object') ? snap.schedules : {};
    const availableDates = Object.keys(rawSchedules).sort();
    diag.snapshot = {
        exists: true,
        updatedAt: snap.updatedAt ? formatHkTimestamp(snap.updatedAt) : '',
        availableDates
    };

    const rawTodayList = Array.isArray(rawSchedules[today]) ? rawSchedules[today] : [];
    const allShifts = mergeCsShifts(rawTodayList);
    const { fieldShifts, fieldByLoc, handoverShifts, restShifts } = getEligibleShifts(allShifts);

    const cfg = normalizeConfig(snap.config || {});
    const overrides = cfg.overrides || {};
    const todaySentKeys = Object.keys(sentMap).filter(k => k.startsWith(today));

    diag.shifts = {
        rawTodayCount: rawTodayList.length,
        mergedCount: allShifts.length,
        handoverEligibleCount: handoverShifts.length,
        restEligibleCount: restShifts.length,
        customRulesCount: cfg.customReminders.length,
        overridesCount: Object.keys(overrides).length,
        todaySentCount: todaySentKeys.length
    };
    if (!redactPii) {
        diag.shifts.todaySentKeys = todaySentKeys;
    }

    const candidates = [];

    // 1. 換崗提醒
    const handoverByStart = new Map();
    handoverShifts.forEach(s => {
        const sentKey = `${today}|${s.start}`;
        const ov = overrides[sentKey];
        const triggerMins = ov?.triggerTime ? parseTimeToMins(ov.triggerTime) : (s.sM - 10);
        if (!sentMap[sentKey] && !ov?.disabled && triggerMins >= curMins - 5) {
            const labelName = redactPii ? maskStaffName(s.name) : s.name;
            diag.upcomingNext.handover.push(`${formatMinsToHHMM(triggerMins)} -> ${s.start} (${labelName})`);
        }
        if (ov?.disabled) return;
        if (!isDueCronMinute(curMins, triggerMins)) return;
        if (!handoverByStart.has(s.start)) handoverByStart.set(s.start, []);
        handoverByStart.get(s.start).push(s);
    });
    for (const [startStr, list] of handoverByStart.entries()) {
        candidates.push({ type: 'handover', sentKey: `${today}|${startStr}`, startStr, list });
    }

    // 2. 休息提醒（獨立發送）
    const restByStart = new Map();
    restShifts.forEach(s => {
        const sentKey = `${today}|rest|${s.start}`;
        const ov = overrides[sentKey];
        const triggerMins = ov?.triggerTime ? parseTimeToMins(ov.triggerTime) : (s.sM - 10);
        if (!sentMap[sentKey] && !ov?.disabled && triggerMins >= curMins - 5) {
            const labelName = redactPii ? maskStaffName(s.name) : s.name;
            diag.upcomingNext.rest.push(`${formatMinsToHHMM(triggerMins)} -> ${s.start} (${labelName})`);
        }
        if (ov?.disabled) return;
        if (!isDueCronMinute(curMins, triggerMins)) return;
        if (!restByStart.has(s.start)) restByStart.set(s.start, []);
        restByStart.get(s.start).push(s);
    });
    for (const [startStr, list] of restByStart.entries()) {
        candidates.push({ type: 'rest', sentKey: `${today}|rest|${startStr}`, startStr, list });
    }

    // 3. 自訂提醒
    for (const cr of cfg.customReminders) {
        const times = expandCustomTimes(cr, today, dow);
        for (const timeStr of times) {
            const sentKey = `${today}|custom|${cr.id}|${timeStr}`;
            const ov = overrides[sentKey];
            const activeTime = ov?.triggerTime || timeStr;
            const tm = parseTimeToMins(activeTime);
            if (!sentMap[sentKey] && !ov?.disabled && tm >= curMins - 5) {
                const labelText = redactPii
                    ? `rule:${String(cr.id || 'custom').slice(0, 16)}`
                    : String(cr.message || '').slice(0, 16);
                diag.upcomingNext.custom.push(`${activeTime} (${labelText})`);
            }
            if (ov?.disabled) continue;
            if (!isDueCronMinute(curMins, tm)) continue;
            candidates.push({ type: 'custom', sentKey, cr, timeStr, activeTime });
        }
    }

    // 並行檢查所有候選鍵是否已發送（消除 N+1 循序 KV 讀取）
    const alreadySentFlags = candidates.length
        ? await Promise.all(candidates.map(c => isKeyAlreadySent(env, c.sentKey, sentMap)))
        : [];

    const toSend = [];
    candidates.forEach((c, idx) => {
        const alreadySent = !!alreadySentFlags[idx];
        const ov = overrides[c.sentKey];
        if (c.type === 'handover') {
            diag.dueNow.handover.push({ sentKey: c.sentKey, alreadySent, count: c.list.length });
            if (!alreadySent) {
                const built = buildHandoverPayload(c.startStr, c.list, fieldShifts, cfg, fieldByLoc);
                toSend.push({
                    sentKey: c.sentKey,
                    content: (ov?.customContent && ov.customContent.trim()) ? ov.customContent : built.content,
                    mentionedList: built.mentionedList
                });
            }
        } else if (c.type === 'rest') {
            diag.dueNow.rest.push({ sentKey: c.sentKey, alreadySent, count: c.list.length });
            if (!alreadySent) {
                const built = buildHandoverPayload(c.startStr, c.list, fieldShifts, cfg, fieldByLoc);
                toSend.push({
                    sentKey: c.sentKey,
                    content: (ov?.customContent && ov.customContent.trim()) ? ov.customContent : built.content,
                    mentionedList: built.mentionedList
                });
            }
        } else {
            diag.dueNow.custom.push({ sentKey: c.sentKey, alreadySent, activeTime: c.activeTime });
            if (!alreadySent) {
                const built = buildCustomPayload(c.cr, allShifts, cfg, c.timeStr);
                toSend.push({
                    sentKey: c.sentKey,
                    content: (ov?.customContent && ov.customContent.trim()) ? ov.customContent : built.content,
                    mentionedList: built.mentionedList
                });
            }
        }
    });

    // 真正發送：並行搶鎖與發送，避免單筆卡頓阻塞後續提醒
    if (!dryRun && toSend.length > 0) {
        let dirty = false;
        await Promise.allSettled(toSend.map(async (job) => {
            const claimed = await claimSentLock(env, job.sentKey, sentMap, true);
            if (!claimed) return;
            try {
                const res = await sendToWecom(env, job.content, job.mentionedList);
                diag.sentResults.push({ sentKey: job.sentKey, ok: res.ok, status: res.status, data: res.data });
                if (res.ok) {
                    const ts = Date.now();
                    sentMap[job.sentKey] = ts;
                    _memSentMap[job.sentKey] = ts;
                    dirty = true;
                } else {
                    await releaseSentLock(env, job.sentKey);
                }
            } finally {
                _inFlightKeys.delete(job.sentKey);
            }
        }));
        if (dirty) {
            await writeSentMap(env, sentMap, true);
        }
    }

    diag.upcomingNext.handover = diag.upcomingNext.handover.slice(0, 5);
    diag.upcomingNext.rest = diag.upcomingNext.rest.slice(0, 5);
    diag.upcomingNext.custom = diag.upcomingNext.custom.slice(0, 5);
    return diag;
}

// === 企業微信發送 ===
async function sendToWecom(env, content, mentionedList = []) {
    const webhookUrl = String(env.WECOM_WEBHOOK_URL || '').trim();
    if (!webhookUrl) {
        return { ok: false, status: 500, data: { errcode: -1, errmsg: 'Missing WECOM_WEBHOOK_URL' } };
    }
    const payload = {
        msgtype: 'text',
        text: { content }
    };
    const users = Array.from(new Set((mentionedList || []).map(v => String(v || '').trim()).filter(Boolean)));
    if (users.length) payload.text.mentioned_list = users;

    try {
        const fetchOpts = {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        };
        if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
            fetchOpts.signal = AbortSignal.timeout(8000);
        }
        const res = await fetch(webhookUrl, fetchOpts);
        const data = await res.json().catch(() => ({}));
        const ok = res.ok && (typeof data.errcode !== 'number' || data.errcode === 0);
        if (!ok) {
            console.error('[WeCom] 發送失敗：', res.status, data);
        }
        return { ok, status: res.status, data };
    } catch (err) {
        console.error('[WeCom] 發送逾時或網路異常：', err);
        return { ok: false, status: 504, data: { errcode: -1, errmsg: String(err?.message || err) } };
    }
}

// === 時間與排班規則（與前端完全同步） ===
function getHkNowParts() {
    const hk = new Date(Date.now() + 8 * 3600 * 1000);
    const y = hk.getUTCFullYear();
    const m = String(hk.getUTCMonth() + 1).padStart(2, '0');
    const d = String(hk.getUTCDate()).padStart(2, '0');
    return {
        today: `${y}-${m}-${d}`,
        curMins: hk.getUTCHours() * 60 + hk.getUTCMinutes(),
        dow: hk.getUTCDay()
    };
}

function formatHkTimestamp(ts) {
    const hk = new Date(Number(ts) + 8 * 3600 * 1000);
    const y = hk.getUTCFullYear();
    const m = String(hk.getUTCMonth() + 1).padStart(2, '0');
    const d = String(hk.getUTCDate()).padStart(2, '0');
    const hh = String(hk.getUTCHours()).padStart(2, '0');
    const mm = String(hk.getUTCMinutes()).padStart(2, '0');
    const ss = String(hk.getUTCSeconds()).padStart(2, '0');
    return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

function normalizeTime(raw) {
    const m = String(raw || '').trim().match(/^(\d{1,2}):(\d{1,2})$/);
    if (!m) return '';
    const h = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    if (isNaN(h) || isNaN(min) || h < 0 || h > 23 || min < 0 || min > 59) return '';
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

function parseTimeToMins(str) {
    const n = normalizeTime(str);
    if (!n) return -1;
    const [h, m] = n.split(':').map(Number);
    return h * 60 + m;
}

function formatMinsToHHMM(mins) {
    const safe = ((Math.round(Number(mins) || 0) % 1440) + 1440) % 1440;
    return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

function formatSlotTime(timeStr) {
    const [hRaw, mRaw] = String(timeStr || '0:0').split(':').map(Number);
    const h = isNaN(hRaw) ? 0 : hRaw;
    const m = isNaN(mRaw) ? 0 : mRaw;
    const period = h < 12 ? '上午' : (h === 12 ? '中午' : (h < 18 ? '下午' : '晚上'));
    const h12 = h === 0 ? 12 : (h > 12 ? h - 12 : h);
    return m > 0 ? `${period}${h12}點${m}分` : `${period}${h12}點`;
}

function normalizeConfig(saved) {
    const cleanUserIds = {};
    if (saved?.userIds && typeof saved.userIds === 'object' && !Array.isArray(saved.userIds)) {
        let count = 0;
        for (const [k, v] of Object.entries(saved.userIds)) {
            if (count >= 200) break;
            const name = String(k || '').trim().slice(0, 40);
            const uid = String(v || '').trim().replace(/^@+/, '');
            if (!name || !uid || /^all$/i.test(uid) || !SAFE_USERID_RE.test(uid)) continue;
            cleanUserIds[name] = uid;
            count++;
        }
    }

    const cleanCustomReminders = [];
    if (Array.isArray(saved?.customReminders)) {
        for (const raw of saved.customReminders) {
            if (cleanCustomReminders.length >= 100) break;
            if (!raw || typeof raw !== 'object') continue;
            const mode = ['daily', 'once', 'interval'].includes(raw.mode) ? raw.mode : 'daily';
            const weekdays = Array.isArray(raw.weekdays)
                ? Array.from(new Set(raw.weekdays.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6)))
                : [0, 1, 2, 3, 4, 5, 6];
            cleanCustomReminders.push({
                id: String(raw.id || '').trim().slice(0, 64),
                enabled: raw.enabled !== false,
                mode,
                time: normalizeTime(raw.time),
                endTime: normalizeTime(raw.endTime),
                intervalMins: Math.max(5, Math.min(720, parseInt(raw.intervalMins, 10) || 60)),
                date: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date || '').trim()) ? String(raw.date).trim() : '',
                weekdays,
                loc: String(raw.loc || 'all').trim().slice(0, 32),
                customLocName: String(raw.customLocName || '').trim().slice(0, 40),
                autoIncludeOnDuty: raw.autoIncludeOnDuty !== false,
                message: String(raw.message || '').trim().slice(0, 500)
            });
        }
    }

    const cleanOverrides = {};
    if (saved?.overrides && typeof saved.overrides === 'object' && !Array.isArray(saved.overrides)) {
        let count = 0;
        for (const [k, v] of Object.entries(saved.overrides)) {
            if (count >= 300) break;
            const key = String(k || '').trim().slice(0, 100);
            if (!key || !v || typeof v !== 'object') continue;
            const entry = {};
            if (v.disabled === true) entry.disabled = true;
            const tt = normalizeTime(v.triggerTime);
            if (tt) entry.triggerTime = tt;
            if (typeof v.customContent === 'string' && v.customContent.trim()) {
                entry.customContent = v.customContent.trim().slice(0, 1200);
            }
            if (Object.keys(entry).length > 0) {
                cleanOverrides[key] = entry;
                count++;
            }
        }
    }

    return {
        showMentionLine: !!saved?.showMentionLine,
        titlePrefix: saved?.titlePrefix !== undefined ? String(saved.titlePrefix).trim().slice(0, 64) : '⏰【換崗位提醒',
        customTitlePrefix: saved?.customTitlePrefix !== undefined ? String(saved.customTitlePrefix).trim().slice(0, 64) : '🔔【崗位提醒',
        userIds: cleanUserIds,
        customReminders: cleanCustomReminders,
        overrides: cleanOverrides
    };
}

function mergeCsShifts(rawList) {
    const groups = new Map();
    rawList.forEach(s => {
        if (!s || !s.name || !s.locationId || !s.start || !s.end) return;
        const sM = parseTimeToMins(s.start);
        let eM = parseTimeToMins(s.end);
        if (sM < 0 || eM < 0) return;
        if (eM <= sM) eM += 1440;
        const k = `${s.name}||${s.locationId}`;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push({ name: s.name, loc: s.locationId, sM, eM, start: normalizeTime(s.start), end: normalizeTime(s.end) });
    });
    const merged = [];
    groups.forEach(list => {
        list.sort((a, b) => a.sM - b.sM);
        let cur = null;
        list.forEach(it => {
            if (!cur) cur = { ...it };
            else if (it.sM <= cur.eM) {
                if (it.eM > cur.eM) { cur.eM = it.eM; cur.end = it.end; }
            } else {
                merged.push(cur);
                cur = { ...it };
            }
        });
        if (cur) merged.push(cur);
    });
    return merged.sort((a, b) => a.sM - b.sM);
}

function findPrevShiftAtLoc(fieldByLoc, s) {
    const locList = fieldByLoc.get(s.loc);
    if (!locList) return null;
    for (let i = 0; i < locList.length; i++) {
        const o = locList[i];
        if (o.name !== s.name && Math.abs(o.eM - s.sM) <= 1) return o;
    }
    return null;
}

function getEligibleShifts(allShifts) {
    const fieldShifts = allShifts.filter(s => s && s.loc !== 'pt_7' && s.loc !== 'pt_1');
    const restShifts = allShifts.filter(s => s && s.loc === 'pt_7');
    const fieldByLoc = new Map();
    let firstStart = null;
    for (const s of fieldShifts) {
        if (firstStart === null || s.sM < firstStart) firstStart = s.sM;
        let arr = fieldByLoc.get(s.loc);
        if (!arr) { arr = []; fieldByLoc.set(s.loc, arr); }
        arr.push(s);
    }
    const handoverShifts = fieldShifts.filter(s => {
        if (firstStart !== null && s.sM === firstStart) {
            if (!findPrevShiftAtLoc(fieldByLoc, s)) return false;
        }
        return true;
    });
    return { fieldShifts, fieldByLoc, handoverShifts, restShifts };
}

function buildHandoverPayload(startStr, list, allFieldShifts, cfg, fieldByLoc = null) {
    const blocks = [];
    const mentionIds = new Set();
    let hasHandover = false;
    let hasRest = false;

    const addUid = (name) => {
        const uid = String(cfg.userIds?.[name] || '').trim().replace(/^@+/, '');
        if (uid) mentionIds.add(uid);
    };

    const locGroups = new Map();
    const restGroups = new Map();

    list.forEach(s => {
        if (s.loc === 'pt_7') {
            hasRest = true;
            addUid(s.name);
            const timeRange = `${s.start}–${s.end}`;
            if (!restGroups.has(timeRange)) restGroups.set(timeRange, []);
            restGroups.get(timeRange).push(`👤 ${s.name}`);
            return;
        }
        hasHandover = true;
        const locName = LOC_NAMES[s.loc] || s.loc;
        const prev = fieldByLoc
            ? findPrevShiftAtLoc(fieldByLoc, s)
            : allFieldShifts.find(o => o.loc === s.loc && o.name !== s.name && Math.abs(o.eM - s.sM) <= 1);
        addUid(s.name);
        let personLine = `👤 ${s.name}`;
        if (prev) {
            addUid(prev.name);
            personLine = `👤 ${s.name} 接替→ ${prev.name}`;
        }
        const timeRange = `${s.start}–${s.end}`;
        if (!locGroups.has(locName)) locGroups.set(locName, { locId: s.loc, entries: [] });
        locGroups.get(locName).entries.push({ personLine, timeRange });
    });

    // 排序：一樓大清點(pt_2)固定倒數第二、地面層 大清點(pt_6)固定最底
    const locRank = (locId, locName) => {
        if (locId === 'pt_6' || locName === '地面層 大清點') return 2;
        if (locId === 'pt_2' || locName === '一樓大清點') return 1;
        return 0;
    };
    const orderedLocGroups = Array.from(locGroups.entries()).sort((a, b) => {
        return locRank(a[1].locId, a[0]) - locRank(b[1].locId, b[0]);
    });

    orderedLocGroups.forEach(([locName, group]) => {
        const entries = group.entries;
        const uniqueTimes = new Set(entries.map(e => e.timeRange));
        if (uniqueTimes.size === 1) {
            const personLines = entries.map(e => e.personLine).join('\n');
            blocks.push(`📍 ${locName}\n${personLines}\n🕒 ${entries[0].timeRange}`);
        } else {
            const detailLines = entries.map(e => `${e.personLine}\n🕒 ${e.timeRange}`).join('\n');
            blocks.push(`📍 ${locName}\n${detailLines}`);
        }
    });
    restGroups.forEach((personLines, timeRange) => {
        blocks.push(`${personLines.join('\n')}\n🕒 ${timeRange}`);
    });

    const slotTime = formatSlotTime(startStr);
    const uids = Array.from(mentionIds);
    const mentionText = (cfg.showMentionLine && uids.length) ? '\n\n────────────\n🔔 提醒對象：\n' : '';
    const rawTitle = (!hasHandover && hasRest) ? '☕【休息提醒' : String(cfg.titlePrefix || '⏰【換崗位提醒').trim();
    const headerLine = rawTitle.includes('【')
        ? `${rawTitle.replace(/】+$/, '')}｜${slotTime}】`
        : `${rawTitle}｜${slotTime}`;
    return {
        content: `${headerLine}\n\n${blocks.join('\n\n')}${mentionText}`,
        mentionedList: cfg.showMentionLine ? uids : []
    };
}

function expandCustomTimes(cr, today, dow) {
    if (!cr || cr.enabled === false || !String(cr.message || '').trim()) return [];
    const mode = cr.mode || 'daily';
    const startTime = normalizeTime(cr.time);
    if (!startTime) return [];
    if (mode === 'once') {
        return String(cr.date || '').trim() === today ? [startTime] : [];
    }
    const wds = Array.isArray(cr.weekdays) && cr.weekdays.length ? cr.weekdays.map(Number) : [0, 1, 2, 3, 4, 5, 6];
    if (!wds.includes(dow)) return [];
    if (mode === 'interval') {
        const sM = parseTimeToMins(startTime);
        const eM = parseTimeToMins(normalizeTime(cr.endTime) || '18:00');
        const step = Math.max(5, Math.min(720, parseInt(cr.intervalMins, 10) || 60));
        if (sM < 0) return [];
        if (eM < sM) return [startTime];
        const out = [];
        for (let t = sM; t <= eM && out.length < 96; t += step) out.push(formatMinsToHHMM(t));
        return out;
    }
    return [startTime];
}

function buildCustomPayload(cr, allShifts, cfg, timeStr) {
    const locName = cr.loc === 'all'
        ? '全部崗位'
        : (cr.loc === 'custom' ? (String(cr.customLocName || '').trim() || '自訂崗位') : (LOC_NAMES[cr.loc] || cr.loc));
    const targetMins = parseTimeToMins(timeStr);
    const mentionIds = new Set();
    const lines = [`📍 ${locName}`];

    if (cr.autoIncludeOnDuty !== false && cr.loc !== 'all' && cr.loc !== 'custom' && targetMins >= 0) {
        const seen = new Set();
        const onDuty = allShifts.filter(s => {
            if (s.loc !== cr.loc || targetMins < s.sM || targetMins >= s.eM || seen.has(s.name)) return false;
            seen.add(s.name);
            return true;
        });
        if (onDuty.length) {
            onDuty.forEach(s => {
                const uid = String(cfg.userIds?.[s.name] || '').trim().replace(/^@+/, '');
                if (uid) mentionIds.add(uid);
            });
            lines.push(`👤 當值人員：${onDuty.map(s => `${s.name}（${s.start}–${s.end}）`).join('、')}`);
        }
    }

    lines.push(`📝 ${String(cr.message || '').trim()}`);
    const slotTime = formatSlotTime(timeStr);
    const uids = Array.from(mentionIds);
    const mentionText = (cfg.showMentionLine && uids.length) ? '\n\n────────────\n🔔 提醒對象：\n' : '';
    const rawTitle = String(cfg.customTitlePrefix || '🔔【崗位提醒').trim();
    const headerLine = rawTitle.includes('【')
        ? `${rawTitle.replace(/】+$/, '')}｜${slotTime}】`
        : `${rawTitle}｜${slotTime}`;
    return {
        content: `${headerLine}\n\n${lines.join('\n')}${mentionText}`,
        mentionedList: cfg.showMentionLine ? uids : []
    };
}
