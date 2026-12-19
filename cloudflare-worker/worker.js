// Cloudflare Worker：企業微信 24 小時雲端自動提醒（極低讀取量版本，每日不到 150 次讀取）
// 部署方式：貼到 Cloudflare Dashboard -> Workers -> 你的 Worker -> Edit Code -> Deploy
// 環境變數：
//   - WECOM_WEBHOOK_URL（必填）：企業微信群組機器人完整 Webhook 網址
//   - FIREBASE_API_KEY（選填）：若未設定會自動使用下方預設專案金鑰
//   - FIREBASE_APP_ID（選填）：預設 default-app-id
// Cron Triggers：* * * * *（每分鐘自動執行）
// 唯讀診斷網址：直接用瀏覽器打開 https://你的網址/?diag=1

const DEFAULT_PROJECT_ID = 'work-eb62f';
const DEFAULT_APP_ID = 'default-app-id';
const DEFAULT_API_KEY = 'AIzaSyBsdBYBeJYqgeDDxF39lZ0pr785SMnwvJs';

const LOC_NAMES = {
    pt_1: '客服室',
    pt_2: '一樓大清點',
    pt_3: '花園仔',
    pt_4: '魚檔',
    pt_5: '整體巡邏',
    pt_6: '地面層 大清點',
    pt_7: '休息'
};

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
};

// 快取驗證 Token 與排班設定（大幅節省 Firebase 每日讀取額度）
let _cachedAuth = { idToken: '', refreshToken: '', expiresAt: 0 };
let _cachedDocs = { sched: null, cfg: null, sent: null, fetchedAt: 0, day: '' };
const DOC_CACHE_MS = 15 * 60 * 1000; // 15 分鐘快取（每天僅讀取約 100 次）

export default {
    async fetch(request, env) {
        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: CORS_HEADERS });
        }
        if (request.method === 'GET') {
            const url = new URL(request.url);
            if (url.searchParams.get('diag') === '1') {
                const diag = await runCloudReminders(env, { dryRun: true, forceFresh: true });
                return new Response(JSON.stringify(diag, null, 2), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
                });
            }
            return new Response(JSON.stringify({ ok: true, service: 'wecom-cloud-scheduler', tip: '加上 ?diag=1 可檢視唯讀診斷狀態' }), {
                status: 200,
                headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
            });
        }
        if (request.method !== 'POST') {
            return new Response(JSON.stringify({ ok: false, error: 'Method Not Allowed' }), {
                status: 405,
                headers: { 'Content-Type': 'application/json', ...CORS_HEADERS }
            });
        }
        try {
            const body = await request.json();
            const content = String(body?.content || '').trim();
            const mentioned = Array.isArray(body?.mentioned_list)
                ? body.mentioned_list.map(v => String(v || '').trim()).filter(Boolean)
                : [];
            if (!content) {
                return new Response(JSON.stringify({ errcode: -1, errmsg: 'empty content' }), {
                    status: 400,
                    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS }
                });
            }
            const res = await sendToWecom(env, content, mentioned);
            return new Response(JSON.stringify(res.data), {
                status: res.status,
                headers: { 'Content-Type': 'application/json', ...CORS_HEADERS }
            });
        } catch (err) {
            return new Response(JSON.stringify({ errcode: -1, errmsg: String(err?.message || err) }), {
                status: 500,
                headers: { 'Content-Type': 'application/json', ...CORS_HEADERS }
            });
        }
    },

    async scheduled(event, env, ctx) {
        ctx.waitUntil(runCloudReminders(env, { dryRun: false, forceFresh: false }));
    }
};

// === 主排程邏輯 ===
async function runCloudReminders(env, opts = {}) {
    const dryRun = !!opts.dryRun;
    const forceFresh = !!opts.forceFresh;
    const hasWebhookUrl = !!String(env.WECOM_WEBHOOK_URL || '').trim();
    const projectId = env.FIREBASE_PROJECT_ID || DEFAULT_PROJECT_ID;
    const appId = env.FIREBASE_APP_ID || DEFAULT_APP_ID;
    const apiKey = env.FIREBASE_API_KEY || DEFAULT_API_KEY;
    const hkNow = getHkNowParts();
    const { today, curMins, dow } = hkNow;

    const diag = {
        ok: true,
        mode: dryRun ? 'dry-run-readonly' : 'live',
        hasWebhookUrl,
        hkNow: { today, time: formatMinsToHHMM(curMins), curMins, dow },
        usedCache: false,
        auth: null,
        docs: {},
        shifts: {},
        dueNow: { handover: [], rest: [], custom: [] },
        upcomingNext: { handover: [], rest: [], custom: [] },
        sentResults: []
    };

    if (!hasWebhookUrl && !dryRun) {
        console.error('[WeCom Cron] 缺少環境變數 WECOM_WEBHOOK_URL');
        diag.ok = false;
        diag.error = 'Missing WECOM_WEBHOOK_URL';
        return diag;
    }

    // 夜間 22:30–06:00 零讀取休眠（除非手動診斷）
    if (!dryRun && (curMins >= 1350 || curMins < 360)) {
        diag.skipped = 'overnight-sleep';
        return diag;
    }

    const baseDocPath = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/artifacts/${appId}/public/data/config`;
    const authRes = await getAnonymousIdToken(apiKey);
    const idToken = authRes.idToken;
    diag.auth = { ok: authRes.ok, status: authRes.status, cached: authRes.cached, error: authRes.error || '' };

    const nowMs = Date.now();
    const cacheValid = !forceFresh
        && _cachedDocs.day === today
        && _cachedDocs.sched
        && _cachedDocs.cfg
        && (nowMs - _cachedDocs.fetchedAt) < DOC_CACHE_MS;

    let schedData = null;
    let cfgData = null;
    let sentMap = {};

    if (cacheValid) {
        diag.usedCache = true;
        schedData = _cachedDocs.sched;
        cfgData = _cachedDocs.cfg;
        sentMap = { ...(_cachedDocs.sent || {}) };
        diag.docs = { cached: true };
    } else {
        const [schedRes, cfgRes, sentRes] = await Promise.all([
            fetchFirestoreDoc(`${baseDocPath}/member_schedules`, idToken),
            fetchFirestoreDoc(`${baseDocPath}/wecom_notify_config`, idToken),
            fetchFirestoreDoc(`${baseDocPath}/wecom_handover_sent`, idToken)
        ]);
        diag.docs = {
            member_schedules: { ok: schedRes.ok, status: schedRes.status, error: schedRes.error || '' },
            wecom_notify_config: { ok: cfgRes.ok, status: cfgRes.status, error: cfgRes.error || '' },
            wecom_handover_sent: { ok: sentRes.ok, status: sentRes.status, error: sentRes.error || '' }
        };
        if (schedRes.ok && cfgRes.ok) {
            schedData = schedRes.data || {};
            cfgData = cfgRes.data || {};
            sentMap = (sentRes.ok && sentRes.data?.sent && typeof sentRes.data.sent === 'object') ? { ...sentRes.data.sent } : {};
            _cachedDocs = { sched: schedData, cfg: cfgData, sent: sentMap, fetchedAt: nowMs, day: today };
        } else {
            // 若遇暫時性 429／錯誤，退回使用舊快取繼續檢查（不放棄）
            schedData = _cachedDocs.day === today ? (_cachedDocs.sched || {}) : {};
            cfgData = _cachedDocs.day === today ? (_cachedDocs.cfg || {}) : {};
            sentMap = _cachedDocs.day === today ? { ...(_cachedDocs.sent || {}) } : {};
        }
    }

    const rawMultiDay = schedData?.multiDay || {};
    const rawTodayList = Array.isArray(rawMultiDay[today]) ? rawMultiDay[today] : [];
    const allShifts = mergeCsShifts(rawTodayList);
    const { fieldShifts, handoverShifts, restShifts } = getEligibleShifts(allShifts);

    const cfg = normalizeConfig(cfgData?.config || {});
    const overrides = cfg.overrides || {};

    diag.shifts = {
        availableDatesCount: Object.keys(rawMultiDay).length,
        rawTodayCount: rawTodayList.length,
        mergedCount: allShifts.length,
        handoverEligibleCount: handoverShifts.length,
        restEligibleCount: restShifts.length,
        customRulesCount: cfg.customReminders.length,
        overridesCount: Object.keys(overrides).length,
        todaySentKeys: Object.keys(sentMap).filter(k => k.startsWith(today))
    };

    // 準備待發送清單
    const toSend = [];

    // 1. 換崗提醒
    const handoverByStart = new Map();
    handoverShifts.forEach(s => {
        const sentKey = `${today}|${s.start}`;
        const ov = overrides[sentKey];
        const triggerMins = ov?.triggerTime ? parseTimeToMins(ov.triggerTime) : (s.sM - 15);
        if (!sentMap[sentKey] && !ov?.disabled && triggerMins >= curMins - 5) {
            diag.upcomingNext.handover.push(`${formatMinsToHHMM(triggerMins)} -> ${s.start} (${s.name})`);
        }
        if (ov?.disabled) return;
        if (ov?.triggerTime) {
            const tm = parseTimeToMins(ov.triggerTime);
            if (tm < 0 || curMins < tm || curMins > tm + 5) return;
        } else {
            const diff = s.sM - curMins;
            if (diff < 5 || diff > 15) return;
        }
        if (!handoverByStart.has(s.start)) handoverByStart.set(s.start, []);
        handoverByStart.get(s.start).push(s);
    });
    for (const [startStr, list] of handoverByStart.entries()) {
        const sentKey = `${today}|${startStr}`;
        diag.dueNow.handover.push({ sentKey, alreadySent: !!sentMap[sentKey], count: list.length });
        if (!sentMap[sentKey]) {
            const ov = overrides[sentKey];
            const built = buildHandoverPayload(startStr, list, fieldShifts, cfg);
            toSend.push({
                sentKey,
                content: (ov?.customContent && ov.customContent.trim()) ? ov.customContent : built.content,
                mentionedList: built.mentionedList
            });
        }
    }

    // 2. 休息提醒（獨立發送）
    const restByStart = new Map();
    restShifts.forEach(s => {
        const sentKey = `${today}|rest|${s.start}`;
        const ov = overrides[sentKey];
        const triggerMins = ov?.triggerTime ? parseTimeToMins(ov.triggerTime) : (s.sM - 15);
        if (!sentMap[sentKey] && !ov?.disabled && triggerMins >= curMins - 5) {
            diag.upcomingNext.rest.push(`${formatMinsToHHMM(triggerMins)} -> ${s.start} (${s.name})`);
        }
        if (ov?.disabled) return;
        if (ov?.triggerTime) {
            const tm = parseTimeToMins(ov.triggerTime);
            if (tm < 0 || curMins < tm || curMins > tm + 5) return;
        } else {
            const diff = s.sM - curMins;
            if (diff < 5 || diff > 15) return;
        }
        if (!restByStart.has(s.start)) restByStart.set(s.start, []);
        restByStart.get(s.start).push(s);
    });
    for (const [startStr, list] of restByStart.entries()) {
        const sentKey = `${today}|rest|${startStr}`;
        diag.dueNow.rest.push({ sentKey, alreadySent: !!sentMap[sentKey], count: list.length });
        if (!sentMap[sentKey]) {
            const ov = overrides[sentKey];
            const built = buildHandoverPayload(startStr, list, fieldShifts, cfg);
            toSend.push({
                sentKey,
                content: (ov?.customContent && ov.customContent.trim()) ? ov.customContent : built.content,
                mentionedList: built.mentionedList
            });
        }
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
                diag.upcomingNext.custom.push(`${activeTime} (${String(cr.message || '').slice(0, 16)})`);
            }
            if (sentMap[sentKey] || ov?.disabled) continue;
            if (tm < 0 || curMins < tm || curMins > tm + 5) continue;
            diag.dueNow.custom.push({ sentKey, alreadySent: !!sentMap[sentKey], activeTime });
            const built = buildCustomPayload(cr, allShifts, cfg, timeStr);
            toSend.push({
                sentKey,
                content: (ov?.customContent && ov.customContent.trim()) ? ov.customContent : built.content,
                mentionedList: built.mentionedList
            });
        }
    }

    // 真正有東西要發送時，才重讀一次已發送清單防重複
    if (!dryRun && toSend.length > 0) {
        const freshSentRes = await fetchFirestoreDoc(`${baseDocPath}/wecom_handover_sent`, idToken);
        const latestSent = (freshSentRes.ok && freshSentRes.data?.sent && typeof freshSentRes.data.sent === 'object')
            ? freshSentRes.data.sent
            : sentMap;
        for (const job of toSend) {
            if (latestSent[job.sentKey]) continue;
            const res = await sendToWecom(env, job.content, job.mentionedList);
            diag.sentResults.push({ sentKey: job.sentKey, ok: res.ok, status: res.status, data: res.data });
            if (res.ok) {
                const ts = Date.now();
                await markSentKey(baseDocPath, idToken, job.sentKey, ts);
                latestSent[job.sentKey] = ts;
                if (_cachedDocs.day === today) {
                    _cachedDocs.sent = { ...(_cachedDocs.sent || {}), [job.sentKey]: ts };
                }
            }
        }
    }

    diag.upcomingNext.handover = diag.upcomingNext.handover.slice(0, 5);
    diag.upcomingNext.rest = diag.upcomingNext.rest.slice(0, 5);
    diag.upcomingNext.custom = diag.upcomingNext.custom.slice(0, 5);
    return diag;
}

// === Firebase REST 工具（含 Token 快取與詳細錯誤回傳） ===
async function getAnonymousIdToken(apiKey) {
    if (!apiKey) return { ok: false, status: 0, idToken: '', cached: false, error: 'missing apiKey' };
    const now = Date.now();
    if (_cachedAuth.idToken && now < _cachedAuth.expiresAt) {
        return { ok: true, status: 200, idToken: _cachedAuth.idToken, cached: true };
    }

    if (_cachedAuth.refreshToken) {
        try {
            const rfRes = await fetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(apiKey)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(_cachedAuth.refreshToken)}`
            });
            if (rfRes.ok) {
                const rfData = await rfRes.json();
                if (rfData?.id_token) {
                    _cachedAuth = {
                        idToken: rfData.id_token,
                        refreshToken: rfData.refresh_token || _cachedAuth.refreshToken,
                        expiresAt: now + Math.max(300, (Number(rfData.expires_in) || 3600) - 300) * 1000
                    };
                    return { ok: true, status: 200, idToken: _cachedAuth.idToken, cached: true };
                }
            }
        } catch (_) {}
    }

    try {
        const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(apiKey)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ returnSecureToken: true })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.idToken) {
            return { ok: false, status: res.status, idToken: '', cached: false, error: data?.error?.message || `HTTP ${res.status}` };
        }
        _cachedAuth = {
            idToken: data.idToken,
            refreshToken: data.refreshToken || '',
            expiresAt: now + Math.max(300, (Number(data.expiresIn) || 3600) - 300) * 1000
        };
        return { ok: true, status: 200, idToken: _cachedAuth.idToken, cached: false };
    } catch (err) {
        return { ok: false, status: 0, idToken: '', cached: false, error: String(err?.message || err) };
    }
}

async function fetchFirestoreDoc(url, idToken) {
    try {
        const headers = idToken ? { Authorization: `Bearer ${idToken}` } : {};
        const res = await fetch(url, { headers });
        if (!res.ok) {
            const errText = await res.text().catch(() => '');
            return { ok: false, status: res.status, data: null, error: errText.slice(0, 200) };
        }
        const json = await res.json();
        if (!json?.fields) return { ok: true, status: res.status, data: {} };
        return { ok: true, status: res.status, data: decodeFirestoreMap(json.fields) };
    } catch (err) {
        return { ok: false, status: 0, data: null, error: String(err?.message || err) };
    }
}

async function markSentKey(baseDocPath, idToken, sentKey, ts) {
    const escapedKey = '`' + String(sentKey).split('`').join('') + '`';
    const fieldPath = `sent.${escapedKey}`;
    const url = `${baseDocPath}/wecom_handover_sent?updateMask.fieldPaths=${encodeURIComponent(fieldPath)}`;
    const headers = { 'Content-Type': 'application/json' };
    if (idToken) headers.Authorization = `Bearer ${idToken}`;
    const body = {
        fields: {
            sent: {
                mapValue: {
                    fields: {
                        [sentKey]: { integerValue: String(Math.floor(ts)) }
                    }
                }
            }
        }
    };
    const res = await fetch(url, { method: 'PATCH', headers, body: JSON.stringify(body) });
    if (!res.ok) {
        console.warn('[WeCom Cron] 寫入已發送標記失敗：', res.status, await res.text().catch(() => ''));
    }
}

function decodeFirestoreValue(v) {
    if (!v || typeof v !== 'object') return undefined;
    if ('stringValue' in v) return v.stringValue;
    if ('booleanValue' in v) return v.booleanValue;
    if ('integerValue' in v) return Number(v.integerValue);
    if ('doubleValue' in v) return Number(v.doubleValue);
    if ('nullValue' in v) return null;
    if ('arrayValue' in v) {
        const vals = v.arrayValue?.values;
        return Array.isArray(vals) ? vals.map(decodeFirestoreValue) : [];
    }
    if ('mapValue' in v) {
        return decodeFirestoreMap(v.mapValue?.fields || {});
    }
    return undefined;
}

function decodeFirestoreMap(fields) {
    const out = {};
    for (const [k, v] of Object.entries(fields || {})) {
        out[k] = decodeFirestoreValue(v);
    }
    return out;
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

    const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    const ok = res.ok && (typeof data.errcode !== 'number' || data.errcode === 0);
    if (!ok) {
        console.error('[WeCom] 發送失敗：', res.status, data);
    }
    return { ok, status: res.status, data };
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
    return {
        showMentionLine: !!saved?.showMentionLine,
        titlePrefix: saved?.titlePrefix !== undefined ? String(saved.titlePrefix) : '⏰【換崗位提醒',
        customTitlePrefix: saved?.customTitlePrefix !== undefined ? String(saved.customTitlePrefix) : '🔔【崗位提醒',
        userIds: (saved?.userIds && typeof saved.userIds === 'object') ? saved.userIds : {},
        customReminders: Array.isArray(saved?.customReminders) ? saved.customReminders : [],
        overrides: (saved?.overrides && typeof saved.overrides === 'object') ? saved.overrides : {}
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

function getEligibleShifts(allShifts) {
    const fieldShifts = allShifts.filter(s => s && s.loc !== 'pt_7' && s.loc !== 'pt_1');
    const restShifts = allShifts.filter(s => s && s.loc === 'pt_7');
    const firstStart = fieldShifts.length ? Math.min(...fieldShifts.map(s => s.sM)) : null;
    const handoverShifts = fieldShifts.filter(s => {
        if (firstStart !== null && s.sM === firstStart) {
            const prev = fieldShifts.find(o => o.loc === s.loc && o.name !== s.name && Math.abs(o.eM - s.sM) <= 1);
            if (!prev) return false;
        }
        return true;
    });
    return { fieldShifts, handoverShifts, restShifts };
}

function buildHandoverPayload(startStr, list, allFieldShifts, cfg) {
    const blocks = [];
    const mentionIds = new Set();
    let hasHandover = false;
    let hasRest = false;

    const addUid = (name) => {
        const uid = String(cfg.userIds?.[name] || '').trim().replace(/^@+/, '');
        if (uid) mentionIds.add(uid);
    };

    list.forEach(s => {
        if (s.loc === 'pt_7') {
            hasRest = true;
            addUid(s.name);
            blocks.push(`👤 ${s.name}\n🕒 ${s.start}–${s.end}`);
            return;
        }
        hasHandover = true;
        const locName = LOC_NAMES[s.loc] || s.loc;
        const prev = allFieldShifts.find(o => o.loc === s.loc && o.name !== s.name && Math.abs(o.eM - s.sM) <= 1);
        addUid(s.name);
        if (prev) {
            addUid(prev.name);
            blocks.push(`📍 ${locName}\n👤 ${s.name} 接替→ ${prev.name}\n🕒 ${s.start}–${s.end}`);
        } else {
            blocks.push(`📍 ${locName}\n👤 ${s.name}\n🕒 ${s.start}–${s.end}`);
        }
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
