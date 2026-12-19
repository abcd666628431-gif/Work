// Cloudflare Worker：企業微信 24 小時雲端自動提醒（支援換崗／休息／自訂提醒）
// 部署方式：直接貼到 Cloudflare Dashboard -> Workers -> 你的 Worker -> Edit Code，
// 並新增環境變數：
//   - WECOM_WEBHOOK_URL（必填）：企業微信群組機器人完整 Webhook 網址
//   - FIREBASE_API_KEY（選填）：若未設定會自動使用下方預設專案金鑰
//   - FIREBASE_APP_ID（選填）：預設 default-app-id
// 接著在 Settings -> Triggers -> Cron Triggers 新增每分鐘排程：* * * * *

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
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
};

export default {
    // 保留原本網頁呼叫的 POST 轉發介面
    async fetch(request, env) {
        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: CORS_HEADERS });
        }
        if (request.method === 'GET') {
            return new Response(JSON.stringify({ ok: true, service: 'wecom-cloud-scheduler' }), {
                status: 200,
                headers: { 'Content-Type': 'application/json', ...CORS_HEADERS }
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

    // Cloudflare Cron Trigger：每分鐘自動執行（關機、關網頁也會準時推播）
    async scheduled(event, env, ctx) {
        ctx.waitUntil(runCloudReminders(env));
    }
};

// === 主排程邏輯 ===
async function runCloudReminders(env) {
    if (!env.WECOM_WEBHOOK_URL) {
        console.error('[WeCom Cron] 缺少環境變數 WECOM_WEBHOOK_URL');
        return;
    }

    const projectId = env.FIREBASE_PROJECT_ID || DEFAULT_PROJECT_ID;
    const appId = env.FIREBASE_APP_ID || DEFAULT_APP_ID;
    const apiKey = env.FIREBASE_API_KEY || DEFAULT_API_KEY;

    const idToken = await getAnonymousIdToken(apiKey);
    const { today, curMins, dow } = getHkNowParts();

    const baseDocPath = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/artifacts/${appId}/public/data/config`;

    const [schedDoc, cfgDoc, sentDoc] = await Promise.all([
        fetchFirestoreDoc(`${baseDocPath}/member_schedules`, idToken),
        fetchFirestoreDoc(`${baseDocPath}/wecom_notify_config`, idToken),
        fetchFirestoreDoc(`${baseDocPath}/wecom_handover_sent`, idToken)
    ]);

    const rawMultiDay = schedDoc?.multiDay || {};
    const rawTodayList = Array.isArray(rawMultiDay[today]) ? rawMultiDay[today] : [];
    const allShifts = mergeCsShifts(rawTodayList);
    const { fieldShifts, handoverShifts, restShifts } = getEligibleShifts(allShifts);

    const cfg = normalizeConfig(cfgDoc?.config || {});
    const sentMap = sentDoc?.sent && typeof sentDoc.sent === 'object' ? { ...sentDoc.sent } : {};
    const overrides = cfg.overrides || {};

    // 1. 換崗提醒（排除朝早第一轉無接替班次，提前 5–15 分鐘內或自訂時間發送）
    const handoverByStart = new Map();
    handoverShifts.forEach(s => {
        const sentKey = `${today}|${s.start}`;
        const ov = overrides[sentKey];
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
        if (sentMap[sentKey]) continue;
        const ov = overrides[sentKey];
        const built = buildHandoverPayload(startStr, list, fieldShifts, cfg);
        const content = (ov?.customContent && ov.customContent.trim()) ? ov.customContent : built.content;
        const res = await sendToWecom(env, content, built.mentionedList);
        if (res.ok) {
            await markSentKey(baseDocPath, idToken, sentKey, Date.now());
            sentMap[sentKey] = Date.now();
        }
    }

    // 2. 人員休息提醒（獨立發送）
    const restByStart = new Map();
    restShifts.forEach(s => {
        const sentKey = `${today}|rest|${s.start}`;
        const ov = overrides[sentKey];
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
        if (sentMap[sentKey]) continue;
        const ov = overrides[sentKey];
        const built = buildHandoverPayload(startStr, list, fieldShifts, cfg);
        const content = (ov?.customContent && ov.customContent.trim()) ? ov.customContent : built.content;
        const res = await sendToWecom(env, content, built.mentionedList);
        if (res.ok) {
            await markSentKey(baseDocPath, idToken, sentKey, Date.now());
            sentMap[sentKey] = Date.now();
        }
    }

    // 3. 自訂提醒（循環／單次／定時）
    for (const cr of cfg.customReminders) {
        const times = expandCustomTimes(cr, today, dow);
        for (const timeStr of times) {
            const sentKey = `${today}|custom|${cr.id}|${timeStr}`;
            if (sentMap[sentKey]) continue;
            const ov = overrides[sentKey];
            if (ov?.disabled) continue;
            const activeTime = ov?.triggerTime || timeStr;
            const tm = parseTimeToMins(activeTime);
            if (tm < 0 || curMins < tm || curMins > tm + 5) continue;

            const built = buildCustomPayload(cr, allShifts, cfg, timeStr);
            const content = (ov?.customContent && ov.customContent.trim()) ? ov.customContent : built.content;
            const res = await sendToWecom(env, content, built.mentionedList);
            if (res.ok) {
                await markSentKey(baseDocPath, idToken, sentKey, Date.now());
                sentMap[sentKey] = Date.now();
            }
        }
    }
}

// === Firebase REST 工具 ===
async function getAnonymousIdToken(apiKey) {
    if (!apiKey) return '';
    try {
        const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(apiKey)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ returnSecureToken: true })
        });
        if (!res.ok) return '';
        const data = await res.json();
        return data?.idToken || '';
    } catch (_) {
        return '';
    }
}

async function fetchFirestoreDoc(url, idToken) {
    try {
        const headers = idToken ? { Authorization: `Bearer ${idToken}` } : {};
        const res = await fetch(url, { headers });
        if (!res.ok) return null;
        const json = await res.json();
        if (!json?.fields) return null;
        return decodeFirestoreMap(json.fields);
    } catch (_) {
        return null;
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
