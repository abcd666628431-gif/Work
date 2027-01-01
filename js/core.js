// 共用基礎核心：Firebase 雲端橋接、登入、即時同步、通用工具、設定與人員名單
let initializeApp, getApps, getApp;
let getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged;
let getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, getDoc, setDoc, updateDoc, getDocs, deleteDoc, onSnapshot, writeBatch, addDoc, query, where, orderBy, limit, deleteField, runTransaction;
let app = null, auth = null, db = null;
window.__firebaseBooted = false;
window.__workAppBooted = false;

window.ensureXlsxLoaded = () => {
            if (typeof window.XLSX !== 'undefined') return Promise.resolve(window.XLSX);
            if (window._xlsxLoadPromise) return window._xlsxLoadPromise;
            const loadScript = (src) => new Promise((resolve, reject) => {
                const s = document.createElement('script');
                s.src = src;
                s.onload = () => (typeof window.XLSX !== 'undefined' ? resolve(window.XLSX) : reject(new Error('XLSX 未載入')));
                s.onerror = () => reject(new Error('載入失敗'));
                document.head.appendChild(s);
            });
            window._xlsxLoadPromise = loadScript('https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js')
                .catch(() => loadScript('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'))
                .catch(() => {
                    window._xlsxLoadPromise = null;
                    throw new Error('Excel 匯出模組載入失敗，請檢查網路');
                });
            return window._xlsxLoadPromise;
        };

        window.splitMemberNamesSafe = (text) => {
            if (!text) return [];
            return String(text)
                .split(/[\r\n,，、;；/]+/)
                .map(n => n.trim())
                .filter(Boolean);
        };

window.detectCantoneseVoice = () => {
            if (!('speechSynthesis' in window)) return false;
            const voices = window.speechSynthesis.getVoices() || [];
            if (!voices.length) return undefined;
            const cantonese = voices.find(v => {
                const l = (v.lang || '').toLowerCase();
                const n = (v.name || '').toLowerCase();
                return l === 'zh-hk' || l === 'zh-mo' || l.startsWith('yue') ||
                       n.includes('cantonese') || n.includes('hong kong') || n.includes('粵') || n.includes('廣東');
            });
            if (cantonese) {
                window._lockedDeviceVoice = cantonese;
                window._hasCantoneseVoice = true;
                return true;
            }
            window._hasCantoneseVoice = false;
            return false;
        };
        if ('speechSynthesis' in window) {
            window.detectCantoneseVoice();
            window.speechSynthesis.addEventListener('voiceschanged', () => {
                window.detectCantoneseVoice();
            });
        }

        const CONFIG = { maxDim: 1200, quality: 0.6 };
        const firebaseConfig = {
            apiKey: "AIzaSyBsdBYBeJYqgeDDxF39lZ0pr785SMnwvJs",
            authDomain: "work-eb62f.firebaseapp.com",
            databaseURL: "https://work-eb62f-default-rtdb.asia-southeast1.firebasedatabase.app",
            projectId: "work-eb62f",
            storageBucket: "work-eb62f.firebasestorage.app",
            messagingSenderId: "428210130706",
            appId: "1:428210130706:web:142207595423bdf661adcb"
        };
        // app / auth / db 由 index.html 的 Firebase 模組載入完成後透過 window.__initFirebaseAndBoot 初始化
        const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
        let currentUser = null;

        window.sanitizeSafeImgSrc = (raw) => {
            const s = String(raw || '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
            if (!s) return '';
            // 安全防護：禁止 data:image/svg+xml，僅允許點陣圖片格式避免 SVG 內嵌腳本風險
            if (/^data:image\/(?:png|jpeg|jpg|webp|gif);/i.test(s)) return s;
            if (/^blob:/i.test(s)) return s;
            if (/^https?:\/\//i.test(s)) return s;
            return '';
        };

        window.setIdentityCookie = (k, v) => {
            try {
                const sec = (typeof location !== 'undefined' && location.protocol === 'https:') ? '; Secure' : '';
                document.cookie = `${k}=${encodeURIComponent(v || '')}; max-age=7776000; path=/; SameSite=Lax${sec}`;
            } catch (e) {}
        };
        window.getIdentityCookie = (k) => {
            try {
                const m = document.cookie.match(new RegExp('(?:^|; )' + k + '=([^;]*)'));
                return m ? decodeURIComponent(m[1]) : '';
            } catch (e) { return ''; }
        };

        try {
            if (!localStorage.getItem('work_identity_v3_clean')) {
                localStorage.removeItem('gallery_user_name');
                localStorage.setItem('work_identity_v3_clean', '1');
            }
        } catch (e) {}

        // 安全防護：禁止透過網址參數 (?u= / ?cid=) 覆寫或冒充本機身分與設備特徵
        const _urlUserName = '';
        const _urlUserColor = '';
        const _urlDeviceId = '';

        window.computeDeviceHardwareSignature = () => {
            const hashStr = (str) => {
                let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
                for (let i = 0; i < str.length; i++) {
                    const ch = str.charCodeAt(i);
                    h1 = Math.imul(h1 ^ ch, 2654435761);
                    h2 = Math.imul(h2 ^ ch, 1597334677);
                }
                h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
                h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
                return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
            };

const parts = [];
            const collect = (label, fn) => {
                try {
                    parts.push(fn());
                } catch (err) {
                    console.error(`裝置指紋特徵 [${label}] 擷取失敗:`, err);
                    parts.push(`${label}:err`);
                }
            };

            collect('screen', () => {
                const d1 = screen.width || 0, d2 = screen.height || 0;
                const dpr = window.devicePixelRatio || 1;
                const p3 = window.matchMedia && window.matchMedia('(color-gamut: p3)').matches ? 'p3' : 'srgb';
                return `${Math.min(d1, d2)}x${Math.max(d1, d2)}|${dpr}|${p3}`;
            });

            collect('nav', () => {
                const nav = navigator || {};
                const ua = (nav.userAgent || '').replace(/Version\/[\d.]+/g, '');
                const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
                return `${ua}|${nav.language}|${(nav.languages || []).join(',')}|${tz}|${nav.maxTouchPoints || 0}|${nav.hardwareConcurrency || 0}|${nav.deviceMemory || 0}`;
            });

            collect('math', () => `${Math.tan(-1e300)}|${Math.sinh(1)}|${Math.acos(0.5)}`);

            // 不把會隨日落自動切換的 prefers-color-scheme（深色模式）與動態偏好納入硬體指紋，避免手機換色瞬間拔除實名與圖庫權限
            collect('media', () => 'stable');

            collect('codecs', () => {
                const v = document.createElement('video');
                return ['video/mp4; codecs="hvc1"', 'video/webm; codecs="vp9"', 'video/mp4; codecs="av01.0.05M.08"']
                    .map(c => { try { return v.canPlayType(c) || '0'; } catch (e) { return '0'; } }).join('');
            });

            collect('canvas', () => {
                const cvs = document.createElement('canvas');
                cvs.width = 180; cvs.height = 36;
                const ctx = cvs.getContext('2d');
                if (!ctx) { cvs.width = 0; cvs.height = 0; return 'no-2d'; }
                ctx.textBaseline = 'top';
                ctx.font = '14px "PingFang TC", "Microsoft JhengHei", sans-serif';
                ctx.fillStyle = '#f60';
                ctx.fillRect(10, 2, 60, 18);
                ctx.fillStyle = '#069';
                ctx.fillText('街市巡查🔧🇲🇴', 4, 4);
                const m1 = ctx.measureText('龘靐Emoji🧪').width;
                const res = `${m1}|${hashStr(cvs.toDataURL())}`;
                cvs.width = 0; cvs.height = 0;
                return res;
            });

            collect('webgl', () => {
                const glCvs = document.createElement('canvas');
                const gl = glCvs.getContext('webgl') || glCvs.getContext('experimental-webgl');
                if (!gl) { glCvs.width = 0; glCvs.height = 0; return 'no-webgl'; }
                const dbg = gl.getExtension('WEBGL_debug_renderer_info');
                const renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
                const vendor = dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
                try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch (e) {}
                glCvs.width = 0; glCvs.height = 0;
                return `${vendor}|${renderer}`;
            });

            const fullHash = hashStr(parts.join('||'));
            let numSeed = 0;
            for (let i = 0; i < fullHash.length; i++) numSeed = (numSeed * 31 + fullHash.charCodeAt(i)) % 900;
            const fixedNum = 100 + numSeed;
            return { hwKey: 'hw_' + fullHash, fixedDefaultName: `成員_${fixedNum}` };
        };

        window._hwSigVerified = false;
        const _hwSig = (() => {
            let cached = null;
            try {
                const raw = JSON.parse(localStorage.getItem('work_cached_hw_sig') || 'null');
                if (raw && raw.hwKey && raw.fixedDefaultName) cached = raw;
            } catch (e) {}
            const fallbackSeed = Math.floor(100 + Math.random() * 900);
            const initObj = cached || {
                hwKey: 'hw_init_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7),
                fixedDefaultName: `成員_${fallbackSeed}`,
                _deferred: true
            };
            // 安全防護：每次啟動儘速強制即時重算真實硬體特徵碼，並同步校正被竄改的 clientDeviceId / Cookie
            const scheduleCompute = () => {
                try {
                    const fresh = window.computeDeviceHardwareSignature();
                    try { localStorage.setItem('work_cached_hw_sig', JSON.stringify(fresh)); } catch (e) {}
                    window.deviceHwKey = fresh.hwKey;
                    window._hwSigVerified = true;
                    // 強制以真實硬體指紋校正 clientDeviceId（防止僅竄改 work_client_device_id / work_cid 繞過）
                    if (window.clientDeviceId !== fresh.hwKey) {
                        clientDeviceId = fresh.hwKey;
                        window.clientDeviceId = fresh.hwKey;
                        try { localStorage.setItem('work_client_device_id', fresh.hwKey); } catch (e) {}
                        window.setIdentityCookie?.('work_cid', fresh.hwKey);
                    }
                    window._tryCloudAutoClaimIdentity?.();
                    window.applyCsMapAccessPolicy?.();
                } catch (err) {
                    window._hwSigVerified = true;
                    console.warn('延後計算裝置指紋失敗:', err);
                }
            };
            if (typeof requestIdleCallback === 'function') {
                requestIdleCallback(scheduleCompute, { timeout: 150 });
            } else {
                setTimeout(scheduleCompute, 20);
            }
            return initObj;
        })();
        window.deviceHwKey = _hwSig.hwKey;

        // 安全防護：儲存配額標籤僅供診斷參考，不得信任未經驗證的本機快取、不得納入設備白名單，亦不得匿名直寫雲端身分表
        window.deviceStorageQuotaTag = '';
        if (navigator.storage && navigator.storage.estimate) {
            navigator.storage.estimate().then(est => {
                if (est && est.quota && window._hwSigVerified && window.deviceHwKey) {
                    const gbBucket = Math.round(est.quota / (1024 * 1024 * 1024));
                    window.deviceStorageQuotaTag = `${window.deviceHwKey}_q${gbBucket}`;
                }
            }).catch(() => {});
        }

        let _winNameObj = {};

        let clientDeviceId = '';
        try {
            clientDeviceId = _urlDeviceId || localStorage.getItem('work_client_device_id') || window.getIdentityCookie('work_cid') || window.deviceHwKey;
        } catch (e) {
            clientDeviceId = window.deviceHwKey;
        }
        try { localStorage.setItem('work_client_device_id', clientDeviceId); } catch (e) {}
        window.setIdentityCookie('work_cid', clientDeviceId);

        const clientSessionId = 'sess_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);
        window.clientDeviceId = clientDeviceId;
        window.clientSessionId = clientSessionId;

        let sysUserName = '';
        try {
            sysUserName = _urlUserName || localStorage.getItem('gallery_user_name') || window.getIdentityCookie('work_uname') || _winNameObj.uname || '';
        } catch (e) {}
        if (!sysUserName) {
            sysUserName = _hwSig.fixedDefaultName;
        }
        try { localStorage.setItem('gallery_user_name', sysUserName); } catch (e) {}
        window.setIdentityCookie('work_uname', sysUserName);

        let sysUserColor = '';
        try {
            sysUserColor = _urlUserColor || localStorage.getItem('gallery_user_color') || window.getIdentityCookie('work_ucol') || _winNameObj.ucol || '';
        } catch (e) {}
        if (!sysUserColor) {
            sysUserColor = '#38bdf8';
        }
        try { localStorage.setItem('gallery_user_color', sysUserColor); } catch (e) {}
        window.setIdentityCookie('work_ucol', sysUserColor);

        // 內部身分寫入（一般呼叫必須具備管理員驗證，僅允許由雲端身分認領流程傳入 _fromCloudClaim 同步至本機）
        const _applyIdentityInternal = (name, color, customDeviceId = null, opts = {}) => {
            const cleanName = String(name || '').trim().replace(/[<>]/g, '').slice(0, 40);
            if (!cleanName) return false;
            const fromCloudClaim = !!opts._fromCloudClaim;
            const allowCloudWrite = !!opts._allowCloudWrite && !!window.isAdminUnlocked?.();
            if (!fromCloudClaim && !window.isAdminUnlocked?.()) {
                console.warn('[Security] 已攔截未授權之身分寫入請求');
                return false;
            }
            const prevName = sysUserName;
            sysUserName = cleanName;
            if (color && /^#[0-9a-fA-F]{3,8}$/.test(String(color).trim())) sysUserColor = String(color).trim();
            if (customDeviceId && allowCloudWrite) {
                const cleanDevId = String(customDeviceId).trim().slice(0, 64);
                if (cleanDevId) {
                    clientDeviceId = cleanDevId;
                    window.clientDeviceId = cleanDevId;
                }
            }
            try {
                localStorage.setItem('gallery_user_name', sysUserName);
                localStorage.setItem('gallery_user_color', sysUserColor);
                localStorage.setItem('work_client_device_id', window.clientDeviceId);
                localStorage.setItem('work_identity_v3_clean', '1');
            } catch (e) {}
            window.setIdentityCookie('work_uname', sysUserName);
            window.setIdentityCookie('work_ucol', sysUserColor);
            window.setIdentityCookie('work_cid', window.clientDeviceId);

            try {
                const u = new URL(window.location.href);
                if (u.searchParams.has('u') || u.searchParams.has('cid')) {
                    u.searchParams.delete('u');
                    u.searchParams.delete('cid');
                    window.history.replaceState({}, '', u.toString());
                }
            } catch (e) {}

            const userTag = document.getElementById('currentLogUserDisplay');
            if (userTag) {
                userTag.innerText = sysUserName;
                userTag.style.color = sysUserColor;
            }
            window.updateHeaderUserNameUI?.();
            window.applyCsMapAccessPolicy?.();

            if (typeof idbSet === 'function') {
                idbSet('_local_user_identity_v3', {
                    deviceId: window.clientDeviceId,
                    hwKey: window.deviceHwKey,
                    name: sysUserName,
                    color: sysUserColor,
                    updatedAt: Date.now()
                }).catch(err => {
                    console.error('本機身分寫入 IndexedDB 失敗:', err);
                });
            }

            if (allowCloudWrite && currentUser && db) {
                const payload = { name: sysUserName, color: sysUserColor, hwKey: window.deviceHwKey, deviceId: window.clientDeviceId, uid: currentUser?.uid || '', updatedAt: Date.now() };
                const devPatch = {
                    [window.clientDeviceId]: payload,
                    [window.deviceHwKey]: payload
                };
                if (currentUser?.uid) devPatch[currentUser.uid] = payload;
                if (typeof syncConfig === 'function') {
                    syncConfig('device_identities', { devices: devPatch }, true);
                } else {
                    setDoc(cfgDoc('device_identities'), { devices: devPatch }, { merge: true }).catch(err => {
                        window.markSyncError?.('device_identities', { devices: devPatch }, true, err);
                    });
                }

                if (prevName && /^成員_\d{3}$/.test(prevName) && prevName !== sysUserName && Array.isArray(galleryLogsStore)) {
                    const sessionLogs = galleryLogsStore.filter(l =>
                        l && (l.sessionId === window.clientSessionId || (l.deviceId === window.clientDeviceId && l.user === prevName))
                    );
                    sessionLogs.forEach(l => {
                        l.user = sysUserName;
                        l.color = sysUserColor;
                    });
                    if (sessionLogs.length > 0) {
                        (async () => {
                            try {
                                for (let i = 0; i < sessionLogs.length; i += 450) {
                                    const batch = writeBatch(db);
                                    sessionLogs.slice(i, i + 450).forEach(l => {
                                        if (l.id) {
                                            batch.update(doc(db, 'artifacts', appId, 'public', 'data', 'gallery_logs', l.id), { user: sysUserName, color: sysUserColor });
                                        }
                                    });
                                    await batch.commit();
                                }
                            } catch (err) {
                                window.reportCloudError?.('歸戶工作階段日誌失敗', err);
                            }
                        })();
                    }
                }
            }
            return true;
        };

        window.persistMyIdentityEverywhere = (name, color, customDeviceId = null) => {
            if (!window.isAdminUnlocked?.()) {
                window.showToast?.('🔒 需先通過管理員驗證才能變更身分', true);
                return false;
            }
            return _applyIdentityInternal(name, color, customDeviceId, { _allowCloudWrite: true });
        };

        // 僅還原本機顯示偏好（離線顯示用途），絕不將本機 IndexedDB 身分反寫覆蓋雲端 device_identities
        window.restoreMyIdentityOnBoot = async () => {
            try {
                if (typeof openIDB === 'function') await openIDB();
                if (typeof idbGet === 'function') {
                    const idbIdent = await idbGet('_local_user_identity_v3');
                    if (idbIdent && idbIdent.name && /^成員_\d{3}$/.test(sysUserName) && !/^成員_\d{3}$/.test(idbIdent.name)) {
                        sysUserName = String(idbIdent.name).trim().slice(0, 40);
                        if (idbIdent.color && /^#[0-9a-fA-F]{3,8}$/.test(String(idbIdent.color))) sysUserColor = idbIdent.color;
                        const userTag = document.getElementById('currentLogUserDisplay');
                        if (userTag) {
                            userTag.innerText = sysUserName;
                            userTag.style.color = sysUserColor;
                        }
                    }
                }
            } catch (e) {
                console.error('身分復原失敗:', e);
            }
        };
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => window.restoreMyIdentityOnBoot(), { once: true });
        } else {
            setTimeout(() => window.restoreMyIdentityOnBoot(), 0);
        }

        const DEVICE_IDENTITY_EXPIRE_MS = 7 * 24 * 60 * 60 * 1000;
        // 安全防護：僅允許已解鎖管理員於真實時鐘下執行雲端過期設備刪除，一般背景同步僅做畫面濾除
        window.pruneExpiredDeviceIdentities = (rawMap = null, allowCloudDelete = false) => {
            const srcMap = rawMap || window._latestCloudDevicesMap || {};
            const nowMs = Date.now();
            const cleanedMap = {};
            let removedCount = 0;

            const removedDeviceKeys = [];
            Object.entries(srcMap).forEach(([k, info]) => {
                if (!info || typeof info !== 'object') return;
                const isMe = (
                    k === window.deviceHwKey ||
                    k === window.clientDeviceId ||
                    (currentUser && k === currentUser.uid) ||
                    info.hwKey === window.deviceHwKey ||
                    info.deviceId === window.clientDeviceId
                );
                const lastActive = Math.max(Number(info.lastSeenAt) || 0, Number(info.updatedAt) || 0);
                if (!isMe && lastActive > 0 && (nowMs - lastActive) > DEVICE_IDENTITY_EXPIRE_MS) {
                    removedCount++;
                    removedDeviceKeys.push(k);
                    return;
                }
                cleanedMap[k] = info;
            });

            if (removedCount > 0) {
                window._latestCloudDevicesMap = cleanedMap;
                const canDeleteCloud = allowCloudDelete === true
                    && !!window.isAdminUnlocked?.()
                    && (typeof window.isUsingRealClockForPrune !== 'function' || window.isUsingRealClockForPrune());
                if (canDeleteCloud && db && currentUser && navigator.onLine && typeof deleteField === 'function') {
                    const delDevices = {};
                    removedDeviceKeys.forEach(dk => { delDevices[dk] = deleteField(); });
                    setDoc(cfgDoc('device_identities'), { devices: delDevices }, { merge: true }).catch(e => {
                        console.warn('清理逾 7 日設備名單同步失敗:', e);
                    });
                }
            }
            return cleanedMap;
        };

        window.openDeviceIdentityListModal = () => {
            window.openAdminAuthModal({
                title: '管理員驗證（設備用戶名單）',
                forcePrompt: true,
                onSuccess: () => {
                    window.pruneExpiredDeviceIdentities(null, true);
                    document.getElementById('deviceIdentityListModal')?.remove();

                    const wrapper = document.createElement('div');
                    wrapper.id = 'deviceIdentityListModal';
                    wrapper.className = 'fixed inset-0 bg-slate-900/70 backdrop-blur-xs z-[10080] flex items-center justify-center p-3 sm:p-4';
                    wrapper.onclick = (e) => { if (e.target === wrapper) wrapper.remove(); };
                    document.body.appendChild(wrapper);

                    window.renderDeviceIdentityListModal();
                }
            });
        };

        window.renderDeviceIdentityListModal = () => {
            const wrapper = document.getElementById('deviceIdentityListModal');
            if (!wrapper) return;
            if (!window.isAdminUnlocked?.()) {
                wrapper.remove();
                return;
            }

            const nowMs = Date.now();
            const rawMap = { ...(window._latestCloudDevicesMap || {}) };
            if (window.deviceHwKey) {
                rawMap[window.deviceHwKey] = {
                    ...(rawMap[window.deviceHwKey] || {}),
                    name: sysUserName,
                    color: sysUserColor,
                    hwKey: window.deviceHwKey,
                    lastSeenAt: nowMs,
                    updatedAt: rawMap[window.deviceHwKey]?.updatedAt || nowMs
                };
            }

const grouped = new Map();
            Object.entries(rawMap).forEach(([key, info]) => {
                if (!info || typeof info !== 'object' || !info.name) return;
                const groupKey = info.deviceId || key;
                const existing = grouped.get(groupKey);
                const infoLastSeen = Math.max(Number(info.lastSeenAt) || 0, Number(info.updatedAt) || 0);
                const existLastSeen = existing ? existing.lastSeenAt : 0;

                if (!existing || infoLastSeen >= existLastSeen) {
                    grouped.set(groupKey, {
                        groupKey,
                        keys: existing ? [...new Set([...existing.keys, key])] : [key],
                        name: info.name,
                        color: info.color || '#38bdf8',
                        hwKey: info.hwKey || key,
                        lastSeenAt: Math.max(infoLastSeen, existLastSeen)
                    });
                } else {
                    existing.keys.push(key);
                }
            });

            const list = Array.from(grouped.values()).sort((a, b) => {
                const aIsMe = (a.hwKey === window.deviceHwKey || a.keys.includes(window.clientDeviceId)) ? 1 : 0;
                const bIsMe = (b.hwKey === window.deviceHwKey || b.keys.includes(window.clientDeviceId)) ? 1 : 0;
                if (aIsMe !== bIsMe) return bIsMe - aIsMe;
                return (b.lastSeenAt || 0) - (a.lastSeenAt || 0);
            });

            const fmtLastOnline = (ts, isMe) => {
                if (isMe) return '<span class="text-emerald-600 font-black">● 剛剛在線</span>';
                if (!ts) return '<span class="text-slate-400">尚無紀錄</span>';
                const diffMins = Math.floor((nowMs - ts) / 60000);
                if (diffMins < 3) return '<span class="text-emerald-600 font-black">● 剛剛在線</span>';
                const d = new Date(ts);
                const dateStr = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                return `<span class="text-slate-500">最後上線: ${dateStr}</span>`;
            };

            const accessCfg = window.getUserAccessConfig ? window.getUserAccessConfig() : { users: {}, allowedDevices: {} };
            const allowedDevMap = accessCfg.allowedDevices || {};
            const rowsHtml = list.length ? list.map((item, idx) => {
                const isMe = (item.hwKey === window.deviceHwKey || item.keys.includes(window.clientDeviceId));
                const shortHw = String(item.hwKey).replace(/^hw_/, '').slice(0, 6);
                const safeGroupKey = window.jsAttr ? window.jsAttr(item.groupKey) : item.groupKey.replace(/'/g, "\\'");
                const allItemKeys = Array.from(new Set([item.groupKey, item.hwKey, ...(item.keys || [])].filter(Boolean)));
                const devAllowed = allItemKeys.some(k => !!allowedDevMap[k]?.allowed);
                const nameAllowed = !!accessCfg.users?.[item.name]?.canViewCsMap;
                const safeKeysJs = window.jsAttr ? window.jsAttr(allItemKeys.join(',')) : allItemKeys.join(',');
                const safeLabelJs = window.jsAttr ? window.jsAttr(item.name || '') : (item.name || '');

                const safeItemColor = /^#[0-9a-fA-F]{3,8}$/.test(String(item.color || '').trim()) ? String(item.color).trim() : '#38bdf8';

                return `
                <div class="p-2.5 rounded-xl border ${isMe ? 'bg-sky-50/90 border-sky-300' : 'bg-[#fdfbf7] border-slate-200'} flex items-center justify-between gap-2 shadow-2xs">
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-1.5 mb-1">
                            <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${safeItemColor}"></span>
                            <input id="dev-name-input-${idx}" type="text" value="${window.escAttr(item.name)}"
                                onkeydown="if(event.key==='Enter') window.saveDeviceIdentityName('${safeGroupKey}', ${idx})"
                                class="w-full max-w-[135px] px-2 py-1 text-xs font-black text-slate-800 bg-white border border-slate-300 rounded-lg focus:border-blue-500 focus:outline-none">
                            ${isMe ? '<span class="px-1.5 py-0.5 rounded bg-sky-100 text-sky-700 border border-sky-300 text-[9.5px] font-black shrink-0">本機</span>' : ''}
                        </div>
                        <div class="text-[10px] font-mono flex items-center gap-1.5 pl-4 flex-wrap">
                            ${fmtLastOnline(item.lastSeenAt, isMe)}
                            <span class="text-slate-300">|</span>
                            <span class="text-slate-400">ID:${window.esc(shortHw)}</span>
                            ${(!devAllowed && nameAllowed) ? '<span class="text-[9.5px] font-sans font-bold text-indigo-600">(已由姓名授權)</span>' : ''}
                        </div>
                    </div>

                    <div class="flex items-center gap-1 shrink-0">
                        <button type="button" onclick="window.toggleDeviceCsMapAccess('${safeKeysJs}', '${safeLabelJs}')"
                            class="px-2 py-1.5 rounded-lg text-[10.5px] font-black border active:scale-95 transition-all cursor-pointer ${devAllowed ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs' : 'bg-white text-slate-500 border-slate-300 hover:border-indigo-400 hover:text-indigo-600'}"
                            title="直接以手機／電腦硬體特徵碼授權或取消此設備的客服地圖與排班權限">
                            ${devAllowed ? '✓ 客服地圖' : '客服地圖'}
                        </button>
                        <button type="button" onclick="window.saveDeviceIdentityName('${safeGroupKey}', ${idx})"
                            class="px-2 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-300 rounded-lg text-[11px] font-black active:scale-95 transition-all">
                            儲存
                        </button>
                        ${!isMe ? `
                        <button type="button" onclick="window.deleteDeviceIdentityEntry('${safeGroupKey}')"
                            class="p-1.5 bg-white hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-slate-200 rounded-lg transition-colors" title="刪除此設備紀錄">
                            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                        </button>` : ''}
                    </div>
                </div>`;
            }).join('') : `<div class="text-center text-xs text-slate-400 py-8 font-bold">目前尚無雲端設備名單紀錄</div>`;

            wrapper.innerHTML = `
                <div class="bg-white rounded-2xl p-3.5 sm:p-4 w-full max-w-[400px] max-h-[88dvh] shadow-2xl border border-slate-200 flex flex-col animate-pop-in" onclick="event.stopPropagation()">
                    <div class="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-100 shrink-0">
                        <div class="flex items-center gap-1.5">
                            <i data-lucide="users" class="w-4 h-4 text-amber-600"></i>
                            <h3 class="font-black text-sm text-slate-800">設備用戶名單 (${list.length} 部設備)</h3>
                        </div>
                        <button type="button" onclick="document.getElementById('deviceIdentityListModal')?.remove()" class="text-slate-400 hover:text-slate-600 p-1">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </div>

                    <div class="text-[11px] text-slate-500 font-bold mb-2 shrink-0">
                        可直接修改任何手機／電腦的顯示名稱，對方重整或連線即自動套用：
                    </div>

                    <div class="flex-1 overflow-y-auto space-y-2 pr-0.5">
                        ${rowsHtml}
                    </div>

                    <div class="mt-3 pt-2.5 border-t border-slate-100 flex justify-end shrink-0">
                        <button type="button" onclick="document.getElementById('deviceIdentityListModal')?.remove()"
                            class="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-black active:scale-95">
                            關閉
                        </button>
                    </div>
                </div>`;

            if (window.lucide) lucide.createIcons({ root: wrapper });
        };

        window.resolveLogUserDisplay = (log) => {
            if (!log) return { user: '未知', color: '#38bdf8' };
            const rawUser = String(log.user || '未知').trim();
            const rawColor = log.color || '#38bdf8';
            if (rawUser === '系統自動' || log.deviceId === 'system') {
                return { user: rawUser, color: rawColor };
            }

            const devMap = window._latestCloudDevicesMap || {};
            const devId = log.deviceId || '';

            if (devId && devMap[devId] && devMap[devId].name) {
                return { user: devMap[devId].name, color: devMap[devId].color || rawColor };
            }

            let bestMatch = null;
            let bestTs = -1;
Object.entries(devMap).forEach(([k, v]) => {
                if (!v || typeof v !== 'object' || !v.name) return;
                const isSameDev = Boolean(devId) && (k === devId || v.hwKey === devId || v.deviceId === devId || v.uid === devId);
                const isOldNameMatch = !devId && Array.isArray(v.oldNames) && v.oldNames.includes(rawUser);
                if (isSameDev || isOldNameMatch) {
                    const ts = Math.max(Number(v.updatedAt) || 0, Number(v.lastSeenAt) || 0);
                    if (ts >= bestTs) {
                        bestTs = ts;
                        bestMatch = v;
                    }
                }
            });

            if (bestMatch && bestMatch.name) {
                return { user: bestMatch.name, color: bestMatch.color || rawColor };
            }
            return { user: rawUser, color: rawColor };
        };

        window.saveDeviceIdentityName = async (groupKey, idx) => {
            if (!window.isAdminUnlocked?.()) {
                window.showToast('🔒 需先通過管理員驗證才能修改設備名稱', true);
                window.openAdminAuthModal?.({ title: '管理員驗證（修改設備名稱）' });
                return;
            }
            const inputEl = document.getElementById(`dev-name-input-${idx}`);
            const newName = (inputEl?.value || '').trim().replace(/[<>]/g, '');
            if (!newName) return window.showToast('⚠️ 名稱不能為空', true);

            const nowTs = Date.now();
            const curMap = { ...(window._latestCloudDevicesMap || {}) };
            const devPatch = {};
            const relatedKeys = new Set([groupKey]);
            const oldNames = new Set();
            let matchedColor = '#38bdf8';

            const isMe = (groupKey === window.deviceHwKey || groupKey === window.clientDeviceId);
            if (isMe) {
                if (sysUserName && sysUserName !== newName && sysUserName !== '系統自動') {
                    oldNames.add(sysUserName);
                }
                if (window.deviceHwKey) relatedKeys.add(window.deviceHwKey);
                if (window.clientDeviceId) relatedKeys.add(window.clientDeviceId);
                if (window.deviceStorageQuotaTag) relatedKeys.add(window.deviceStorageQuotaTag);
                if (currentUser?.uid) relatedKeys.add(currentUser.uid);
                matchedColor = sysUserColor || matchedColor;
            }

            Object.entries(curMap).forEach(([k, v]) => {
                if (v && (v.hwKey === groupKey || k === groupKey || (isMe && relatedKeys.has(k)))) {
                    relatedKeys.add(k);
                    if (v.hwKey) relatedKeys.add(v.hwKey);
                    if (v.deviceId) relatedKeys.add(v.deviceId);
                    if (v.uid) relatedKeys.add(v.uid);
                    if (v.name && v.name !== newName && v.name !== '系統自動') {
                        oldNames.add(v.name);
                    }
                    if (Array.isArray(v.oldNames)) {
                        v.oldNames.forEach(on => { if (on && on !== newName) oldNames.add(on); });
                    }
                    matchedColor = v.color || matchedColor;
                }
            });

            const oldNamesArr = Array.from(oldNames);

            Object.entries(curMap).forEach(([k, v]) => {
                if (v && (relatedKeys.has(k) || relatedKeys.has(v.hwKey))) {
                    const mergedOld = Array.from(new Set([...(v.oldNames || []), ...oldNamesArr])).filter(n => n && n !== newName);
                    devPatch[k] = {
                        ...v,
                        name: newName,
                        color: v.color || matchedColor,
                        oldNames: mergedOld,
                        updatedAt: nowTs,
                        renamedByListAt: nowTs
                    };
                }
            });

            if (!Object.keys(devPatch).length) {
                devPatch[groupKey] = {
                    name: newName,
                    color: matchedColor,
                    hwKey: groupKey,
                    oldNames: oldNamesArr,
                    updatedAt: nowTs,
                    renamedByListAt: nowTs
                };
            }

            window._latestCloudDevicesMap = { ...curMap, ...devPatch };

            if (isMe) {
                window._lastLocalIdentitySaveTs = nowTs;
                window.persistMyIdentityEverywhere(newName, sysUserColor);
            }

            // 嚴格依裝置鍵比對日誌，不依同名舊名跨裝置誤改他人紀錄
            const logsToUpdate = (galleryLogsStore || []).filter(l => {
                if (!l || l.deviceId === 'system' || l.user === '系統自動') return false;
                return !!(l.deviceId && relatedKeys.has(l.deviceId));
            });

            logsToUpdate.forEach(l => {
                l.user = newName;
                l.color = matchedColor;
            });

            window.renderDeviceIdentityListModal();
            if (typeof window.renderGalleryLogs === 'function') window.renderGalleryLogs();
            if (typeof window.scheduleDashboardUpdate === 'function') window.scheduleDashboardUpdate();

if (db && currentUser) {
                try {
                    await setDoc(cfgDoc('device_identities'), { devices: devPatch }, { merge: true });
                } catch (e) {
                    console.error('雲端設備名稱同步失敗:', e);
                    window.showToast('⚠️ 雲端設備名單同步失敗，請檢查網路', true);
                }

                if (logsToUpdate.length > 0) {
                    try {
                        for (let i = 0; i < logsToUpdate.length; i += 450) {
                            const chunk = logsToUpdate.slice(i, i + 450);
                            const batch = writeBatch(db);
                            chunk.forEach(l => {
                                if (l.id) {
                                    const ref = doc(db, 'artifacts', appId, 'public', 'data', 'gallery_logs', l.id);
                                    batch.update(ref, { user: newName, color: matchedColor });
                                }
                            });
                            await batch.commit();
                        }
} catch (e) {
                        console.error('批次同步歷史日誌名稱失敗:', e);
                        window.showToast(`⚠️ 部分歷史日誌名稱同步失敗（共 ${logsToUpdate.length} 筆）`, true);
                    }
                }
            }

            window.showToast(isMe ? `✅ 本機與操作日誌已同步更新為「${newName}」` : `✅ 已將該設備與操作日誌同步改為「${newName}」`);
        };

        window.deleteDeviceIdentityEntry = async (groupKey) => {
            if (!window.isAdminUnlocked?.()) {
                window.showToast('🔒 需先通過管理員驗證才能移除設備紀錄', true);
                window.openAdminAuthModal?.({ title: '管理員驗證（移除設備紀錄）' });
                return;
            }
            window.showConfirm('移除設備紀錄', '確定要從名單中移除這筆設備紀錄並同步撤銷其設備授權嗎？', async () => {
                // 防止確認視窗開啟期間管理員驗證逾時（TOCTOU）
                if (!window.isAdminUnlocked?.()) {
                    window.showToast('🔒 管理員驗證已過期，請重新解鎖後再操作', true);
                    return;
                }
                const curMap = { ...(window._latestCloudDevicesMap || {}) };
                const cleanedMap = {};
                const removedKeys = new Set([groupKey]);
                const removedDocKeys = [];
                Object.entries(curMap).forEach(([k, v]) => {
                    if (!v || v.hwKey === groupKey || v.deviceId === groupKey || k === groupKey) {
                        removedKeys.add(k);
                        removedDocKeys.push(k);
                        if (v?.hwKey) removedKeys.add(v.hwKey);
                        if (v?.deviceId) removedKeys.add(v.deviceId);
                        if (v?.uid) removedKeys.add(v.uid);
                        return;
                    }
                    cleanedMap[k] = v;
                });

                const detachedId = 'removed_' + Date.now();
                (galleryLogsStore || []).forEach(l => {
                    if (l.deviceId && removedKeys.has(l.deviceId)) l.deviceId = detachedId;
                });

                window._latestCloudDevicesMap = cleanedMap;
                if (db && currentUser) {
                    try {
                        if (removedDocKeys.length > 0 && typeof deleteField === 'function') {
                            const delDevices = {};
                            removedDocKeys.forEach(dk => { delDevices[dk] = deleteField(); });
                            await setDoc(cfgDoc('device_identities'), { devices: delDevices }, { merge: true });
                        } else {
                            await setDoc(cfgDoc('device_identities'), { devices: cleanedMap });
                        }
                    } catch (e) {
                        console.error('移除雲端設備紀錄失敗:', e);
                        window.showToast('⚠️ 移除雲端設備紀錄失敗', true);
                    }
                }
                // 同步撤銷 user_access_passwords.allowedDevices 內對應的所有裝置鍵，防止舊設備保留白名單權限
                try {
                    const curSaved = getLocal('work_cache_user_access_passwords', null);
                    if (curSaved && curSaved.allowedDevices && typeof curSaved.allowedDevices === 'object') {
                        const nextAllowed = { ...curSaved.allowedDevices };
                        let revokedAny = false;
                        removedKeys.forEach(rk => {
                            if (Object.prototype.hasOwnProperty.call(nextAllowed, rk)) {
                                delete nextAllowed[rk];
                                revokedAny = true;
                            }
                        });
                        if (revokedAny) {
                            const nextAccessPayload = {
                                ...curSaved,
                                allowedDevices: nextAllowed,
                                updatedAt: Date.now()
                            };
                            safeSetLocal('work_cache_user_access_passwords', nextAccessPayload);
                            await syncConfig('user_access_passwords', nextAccessPayload, false);
                        }
                    }
                } catch (e) {
                    console.warn('撤銷設備白名單同步失敗:', e);
                }
                window.showToast('🗑️ 已移除該設備紀錄並撤銷設備授權');
                window.renderDeviceIdentityListModal();
                if (typeof window.renderGalleryLogs === 'function') window.renderGalleryLogs();
            });
        };
const LOG_KEEP_MS = 5 * 24 * 60 * 60 * 1000;
        let galleryLogsStore = (() => {
            try {
                const raw = JSON.parse(localStorage.getItem('work_cache_gallery_logs_5d') || '[]');
                const cutoff = Date.now() - LOG_KEEP_MS;
                return Array.isArray(raw) ? raw.filter(l => (Number(l?.timestamp) || 0) >= cutoff) : [];
            } catch (e) {
                console.error('讀取本機操作日誌快取失敗:', e);
                return [];
            }
        })();
        window.saveAndPruneLogs5Days = async (logs, syncCloudDelete = false) => {
            const cutoff = Date.now() - LOG_KEEP_MS;
            const kept = [];
            const expired = [];
            (logs || []).forEach(l => {
                if ((Number(l?.timestamp) || 0) >= cutoff) kept.push(l);
                else expired.push(l);
            });
            galleryLogsStore = kept;
            if (!safeSetLocal('work_cache_gallery_logs_5d', kept)) {
                if (typeof idbSet === 'function') idbSet('work_cache_gallery_logs_5d', kept).catch(err => console.error('IDB 日誌快取寫入失敗:', err));
            }
            // 安全防護：僅允許已解鎖管理員於真實時鐘下清理雲端過期日誌，避免非管理員透過改系統時間清空稽核紀錄
            const canDeleteCloudLogs = syncCloudDelete === true
                && !!window.isAdminUnlocked?.()
                && (typeof window.isUsingRealClockForPrune !== 'function' || window.isUsingRealClockForPrune());
            if (canDeleteCloudLogs && currentUser && db && expired.length > 0) {
                const safeDeleteCutoff = (window.getServerAlignedNowMs ? window.getServerAlignedNowMs() : Date.now()) - LOG_KEEP_MS - 120000;
                const safeExpired = expired.filter(l => l.id && (Number(l.timestamp) || 0) < safeDeleteCutoff);
                for (let i = 0; i < safeExpired.length; i += 450) {
                    const batch = writeBatch(db);
                    safeExpired.slice(i, i + 450).forEach(l => {
                        if (l.id) batch.delete(doc(db, 'artifacts', appId, 'public', 'data', 'gallery_logs', l.id));
                    });
                    await batch.commit().catch(err => console.error('清除雲端逾 5 日日誌失敗:', err));
                }
            }
            return kept;
        };
        window.expandedLogGroups = new Set();

        window.toggleLogGroup = (groupId, event) => {
            if (event) {
                event.preventDefault();
                event.stopPropagation();
            }
            if (window.expandedLogGroups.has(groupId)) {
                window.expandedLogGroups.delete(groupId);
            } else {
                window.expandedLogGroups.add(groupId);
            }
            window.renderGalleryLogs();
        };

        window._pendingGalleryLogs = [];
        const _logQueue = () => {
            if (!window._pendingGalleryLogs.length) {
                try { window._pendingGalleryLogs = JSON.parse(localStorage.getItem('work_pending_gallery_logs') || '[]'); } catch (e) { window._pendingGalleryLogs = []; }
            }
            return window._pendingGalleryLogs;
        };
const _saveLogQueue = () => {
            if (typeof idbSet === 'function') {
                idbSet('_pending_gallery_logs_v1', window._pendingGalleryLogs).catch(e => console.error('IndexedDB 日誌佇列寫入失敗:', e));
            }
            try {
                localStorage.setItem('work_pending_gallery_logs', JSON.stringify(window._pendingGalleryLogs.slice(-50)));
            } catch (e) {
                console.warn('localStorage 日誌佇列寫入受限，已保留於 IndexedDB:', e);
            }
        };
        window._isFlushingGalleryLogs = false;
        const _sanitizeLogEntryForWrite = (raw) => {
            if (!raw || typeof raw !== 'object') return null;
            const action = String(raw.action || '').trim().slice(0, 60);
            if (!action) return null;
            const isSystemArchive = (action === '每日歸檔' && raw.user === '系統自動' && raw.deviceId === 'system');
            const verifiedName = window.getCurrentVerifiedUser?.() || sysUserName || '未知';
            const nowAligned = window.getServerAlignedNowMs ? window.getServerAlignedNowMs() : Date.now();
            const ts = Number(raw.timestamp);
            // 超過 5 天保留窗的過期日誌直接跳過，避免撞規則卡死佇列隊頭
            if (Number.isFinite(ts) && ts > 0 && ts < (nowAligned - LOG_KEEP_MS + 60000)) return null;
            const safeTs = (Number.isFinite(ts) && ts > 0 && ts <= nowAligned + 300000) ? ts : nowAligned;
            return {
                timestamp: safeTs,
                user: isSystemArchive ? '系統自動' : String(verifiedName).slice(0, 40),
                color: isSystemArchive ? '#64748b' : (/^#[0-9a-fA-F]{3,8}$/.test(String(sysUserColor || '')) ? sysUserColor : '#38bdf8'),
                deviceId: isSystemArchive ? 'system' : String(window.clientDeviceId || clientDeviceId || '').slice(0, 120),
                sessionId: String(clientSessionId || '').slice(0, 120),
                action,
                targetName: String(raw.targetName || '無標題').slice(0, 120),
                detail: String(raw.detail || '').slice(0, 300)
            };
        };
        window.flushPendingGalleryLogs = async () => {
            if (!currentUser || !db || !navigator.onLine || window._isFlushingGalleryLogs) return;
            window._isFlushingGalleryLogs = true;
            try {
                const q = _logQueue();
                while (q.length && navigator.onLine) {
                    const nextItem = q[0];
                    const cleanEntry = _sanitizeLogEntryForWrite(nextItem);
                    if (cleanEntry) {
                        const docId = (typeof nextItem._logId === 'string' && /^[A-Za-z0-9_-]{8,80}$/.test(nextItem._logId))
                            ? nextItem._logId
                            : `log_${cleanEntry.timestamp}_${Math.random().toString(36).slice(2, 10)}`;
                        try {
                            await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'gallery_logs', docId), cleanEntry);
                        } catch (itemErr) {
                            const code = String(itemErr?.code || '');
                            if (code === 'permission-denied' || code === 'invalid-argument') {
                                console.warn('略過異常操作日誌條目：', code, cleanEntry.action);
                            } else {
                                throw itemErr;
                            }
                        }
                    }
                    if (q[0] === nextItem) q.shift();
                    _saveLogQueue();
                }
            } catch (e) {
                console.error('日誌補傳失敗，保留佇列：', e);
            } finally {
                window._isFlushingGalleryLogs = false;
            }
        };
        window.writeGalleryLog = async (action, targetName, detail = '', customUser = null, customColor = null) => {
            const allowSystemTag = (customUser === '系統自動' && String(action || '').trim() === '每日歸檔');
            const verifiedName = window.getCurrentVerifiedUser?.() || sysUserName || '未知';
            const nowAligned = window.getServerAlignedNowMs ? window.getServerAlignedNowMs() : Date.now();
            const safeColorRaw = allowSystemTag ? (customColor || '#64748b') : sysUserColor;
            const safeColor = /^#[0-9a-fA-F]{3,8}$/.test(String(safeColorRaw || '')) ? String(safeColorRaw) : '#38bdf8';
            const logDocId = `log_${nowAligned}_${Math.random().toString(36).slice(2, 10)}`;
            const entry = {
                timestamp: nowAligned,
                user: allowSystemTag ? '系統自動' : String(verifiedName).slice(0, 40),
                color: safeColor,
                deviceId: allowSystemTag ? 'system' : String(window.clientDeviceId || clientDeviceId || '').slice(0, 120),
                sessionId: String(clientSessionId || '').slice(0, 120),
                action: String(action || '').trim().slice(0, 60),
                targetName: String(targetName || '無標題').slice(0, 120),
                detail: String(detail || '').slice(0, 300)
            };
            if (!entry.action) return;
            if (!navigator.onLine || !currentUser || !db) { _logQueue().push({ ...entry, _logId: logDocId }); _saveLogQueue(); return; }
            let timer;
            try {
                await Promise.race([
                    setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'gallery_logs', logDocId), entry),
                    new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('log-timeout-8s')), 8000); })
                ]);
            } catch (e) {
                const code = String(e?.code || '');
                if (code !== 'permission-denied' && code !== 'invalid-argument') {
                    console.error('日誌寫入失敗或逾時，已排入補傳佇列：', e);
                    _logQueue().push({ ...entry, _logId: logDocId });
                    _saveLogQueue();
                }
            } finally {
                clearTimeout(timer);
            }
        };

        window.openLogsModal = () => {
            if (!window.isAdminUnlocked?.() && !window.canCurrentUserUseSettingsMenu?.('logs')) {
                window.showToast?.('🔒 此功能未開放權限', true);
                return;
            }
            window.ensureGalleryLogsSubscribed?.();
            // 僅管理員才觸發雲端過期日誌刪除，一般用戶僅整理本機顯示
            window.saveAndPruneLogs5Days(galleryLogsStore, !!window.isAdminUnlocked?.());
            const userSpan = $('currentLogUserDisplay');
            const userBtn = userSpan?.closest('button');
            const existingListBtn = document.getElementById('btnOpenDeviceIdentityList');
            if (window.isAdminUnlocked?.()) {
                if (userBtn && userBtn.parentElement && !existingListBtn) {
                    const listBtn = document.createElement('button');
                    listBtn.id = 'btnOpenDeviceIdentityList';
                    listBtn.type = 'button';
                    listBtn.onclick = () => window.openDeviceIdentityListModal();
                    listBtn.className = 'px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg text-[11px] font-black flex items-center gap-1 shadow-2xs active:scale-95 transition-all';
                    listBtn.title = '查看與修改所有設備綁定的用戶名單';
                    listBtn.innerHTML = '<i data-lucide="users" class="w-3.5 h-3.5 text-amber-600"></i><span>名單</span>';
                    userBtn.insertAdjacentElement('afterend', listBtn);
                }
            } else if (existingListBtn) {
                existingListBtn.remove();
            }

            window.renderGalleryLogs();
            $('galleryLogsModal')?.classList.replace('hidden', 'flex');
            if (window.lucide) lucide.createIcons({ root: $('galleryLogsModal') });
        };
        window.closeLogsModal = () => $('galleryLogsModal')?.classList.replace('flex', 'hidden');

        const _hkLogTimeFmt = (typeof Intl !== 'undefined' && Intl.DateTimeFormat)
            ? new Intl.DateTimeFormat('en-GB', {
                timeZone: 'Asia/Hong_Kong', month: '2-digit', day: '2-digit',
                hour: '2-digit', minute: '2-digit', hour12: false
            })
            : null;

        window.formatLogTime = (ts) => {
            try {
                if (!_hkLogTimeFmt) throw new Error('no Intl');
                const parts = _hkLogTimeFmt.formatToParts(new Date(ts));
                const get = (t) => (parts.find(p => p.type === t) || {}).value || '';
                return `${get('month')}/${get('day')} ${get('hour')}:${get('minute')}`;
            } catch (e) {
                const d = new Date(ts);
                return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
            }
        };

        window.expandedLogDates = window.expandedLogDates || new Set();
        window.toggleLogDateSection = (dateKey, event) => {
            if (event) {
                event.preventDefault();
                event.stopPropagation();
            }
            if (window.expandedLogDates.has(dateKey)) {
                window.expandedLogDates.delete(dateKey);
            } else {
                window.expandedLogDates.add(dateKey);
            }
            window.renderGalleryLogs();
        };

window.getClearLogAction = (action) => {
            const map = {
                '取消剔檔': '取消剔檔',
                '剔檔標記': '標記剔檔',
                '清空剔檔': '清空當日巡查紀錄',
                '導出巡查報表': '匯出巡查與溫度表',

                '記錄溫度': '記錄溫度',
                '取消溫度': '取消溫度',

                '發布圖片': '發布照片',
                '修改圖片': '修改照片/改名',
                '旋轉圖片': '旋轉照片',
                '移至垃圾桶': '移除照片',
                '批次移至垃圾桶': '批次移除照片',
                '還原圖片': '還原照片',
                '還原整日': '還原整日',
                '全部還原': '還原全部照片',
                '永久清空': '永久清空垃圾桶照片',
'每日歸檔': '系統跨日歸檔',

                '導出圖片': '導出圖片',
                '導出報表': '匯出提早收工',
                '導出系統備份': '導出系統備份',

                '雪房存入': '雪房存入',
                '雪房取出': '雪房取出',
                '導出雪房表': '匯出雪房記錄'
            };
            return map[action] || action || '其他操作';
        };

window.getLogBadgeStyle = (action) => {
            const act = String(action || '').trim();
            const dangerActions = new Set(['清空剔檔', '移至垃圾桶', '批次移至垃圾桶', '永久清空', '取消剔檔', '取消溫度']);
            if (dangerActions.has(act)) {
                return 'bg-red-100 text-red-700 border-red-300 font-black';
            }
            if (act.includes('導出') || act.includes('匯出')) {
                return 'bg-amber-100 text-amber-800 border-amber-300 font-black';
            }
            if (act.includes('上傳') || act.includes('發布') || act.includes('存入')) {
                return 'bg-emerald-100 text-emerald-700 border-emerald-300 font-black';
            }
            if (act.includes('還原')) {
                return 'bg-blue-100 text-blue-700 border-blue-300 font-bold';
            }
            if (act.includes('修改') || act.includes('旋轉') || act.includes('改名')) {
                return 'bg-purple-100 text-purple-700 border-purple-300 font-bold';
            }
            if (act.includes('取出')) {
                return 'bg-orange-100 text-orange-800 border-orange-300 font-bold';
            }
            if (act.includes('溫度')) {
                return 'bg-cyan-100 text-cyan-800 border-cyan-300 font-bold';
            }
            if (act.includes('剔檔')) {
                return 'bg-teal-100 text-teal-800 border-teal-300 font-bold';
            }
            return 'bg-slate-100 text-slate-700 border-slate-300 font-bold';
        };

window.mergePatrolAndTempLogs = (items, windowMs = 30 * 60 * 1000) => {
            const patrolGroups = new Map();
            const tempGroups = new Map();
            const others = [];
            const sorted = [...(items || [])].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

            sorted.forEach(log => {
                const ts = Number(log.timestamp) || Date.now();
                const dateKey = window.formatDateStrHK ? window.formatDateStrHK(ts) : '';

                if (log.action === '剔檔標記' || log.action === '取消剔檔') {
                    const slotMatch = String(log.detail || '').match(/時段:\s*([^\s·]+)/);
                    const slotLabel = slotMatch ? slotMatch[1] : '未指定時段';
                    const key = `${dateKey}__${log.user}__patrol__${slotLabel}`;
                    if (!patrolGroups.has(key)) patrolGroups.set(key, []);
                    const list = patrolGroups.get(key);
                    const matched = list.find(agg => {
                        const newSpan = Math.max(agg.latestTs, ts) - Math.min(agg.oldestTs, ts);
                        return newSpan <= windowMs;
                    });
                    if (matched) {
                        matched.count += 1;
                        if (ts > matched.latestTs) matched.latestTs = ts;
                        if (ts < matched.oldestTs) matched.oldestTs = ts;
                        matched.timestamp = matched.latestTs;
                    } else {
                        list.push({
                            ...log,
                            action: '剔檔標記',
                            targetName: slotLabel,
                            count: 1,
                            latestTs: ts,
                            oldestTs: ts,
                            timestamp: ts
                        });
                    }
                } else if (log.action === '記錄溫度' || log.action === '取消溫度') {
                    const slotMatch = String(log.detail || '').match(/時段:\s*([^\s·]+)/);
                    const slotLabel = slotMatch ? slotMatch[1] : '未指定時段';
                    const key = `${dateKey}__${log.user}__temp__${slotLabel}`;
                    if (!tempGroups.has(key)) tempGroups.set(key, []);
                    const list = tempGroups.get(key);
                    const matched = list.find(agg => {
                        const newSpan = Math.max(agg.latestTs, ts) - Math.min(agg.oldestTs, ts);
                        return newSpan <= windowMs;
                    });
                    if (matched) {
                        matched.count += 1;
                        if (ts > matched.latestTs) matched.latestTs = ts;
                        if (ts < matched.oldestTs) matched.oldestTs = ts;
                        matched.timestamp = matched.latestTs;
                    } else {
                        list.push({
                            ...log,
                            action: '記錄溫度',
                            targetName: slotLabel,
                            count: 1,
                            latestTs: ts,
                            oldestTs: ts,
                            timestamp: ts
                        });
                    }
                } else {
                    others.push(log);
                }
            });

            const mergedPatrol = [];
            patrolGroups.forEach(list => {
                list.forEach(agg => mergedPatrol.push({ ...agg, detail: `共剔了 ${agg.count} 次` }));
            });

            const mergedTemp = [];
            tempGroups.forEach(list => {
                list.forEach(agg => mergedTemp.push({ ...agg, detail: `共記錄 ${agg.count} 次` }));
            });

            return [...mergedPatrol, ...mergedTemp, ...others].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        };

        window.renderGalleryLogs = () => {
            const container = $('galleryLogsList');
            const userTag = $('currentLogUserDisplay');
            if (userTag) {
                userTag.innerText = sysUserName;
                userTag.style.color = sysUserColor;
            }
            if (!container) return;
            if (!window.isAdminUnlocked?.() && !window.canCurrentUserUseSettingsMenu?.('logs')) {
                container.innerHTML = '';
                return;
            }
            // 同步更新名單按鈕顯示狀態（僅已解鎖管理員顯示）
            const listBtn = document.getElementById('btnOpenDeviceIdentityList');
            if (!window.isAdminUnlocked?.() && listBtn) {
                listBtn.remove();
            } else if (window.isAdminUnlocked?.() && !listBtn) {
                const userBtn = userTag?.closest('button');
                if (userBtn && userBtn.parentElement) {
                    const btn = document.createElement('button');
                    btn.id = 'btnOpenDeviceIdentityList';
                    btn.type = 'button';
                    btn.onclick = () => window.openDeviceIdentityListModal();
                    btn.className = 'px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg text-[11px] font-black flex items-center gap-1 shadow-2xs active:scale-95 transition-all';
                    btn.title = '查看與修改所有設備綁定的用戶名單';
                    btn.innerHTML = '<i data-lucide="users" class="w-3.5 h-3.5 text-amber-600"></i><span>名單</span>';
                    userBtn.insertAdjacentElement('afterend', btn);
                    if (window.lucide) lucide.createIcons({ root: btn });
                }
            }

            if (!galleryLogsStore.length) {
                container.innerHTML = `
                    <div class="flex flex-col items-center justify-center py-16 text-slate-400">
                        <i data-lucide="scroll-text" class="w-10 h-10 mb-2 opacity-30"></i>
                        <span class="text-xs font-bold tracking-widest text-center">尚無任何操作記錄</span>
                    </div>`;
                if (window.lucide) lucide.createIcons({ root: container });
                return;
            }

const sortedLogs = [...galleryLogsStore].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
            const weekNames = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
            const isAdminUser = window.isAdminUnlocked ? window.isAdminUnlocked() : false;

            const logsSig = JSON.stringify({
                isAdminUser,
                expDates: Array.from(window.expandedLogDates || []).sort(),
                expGrps: Array.from(window.expandedLogGroups || []).sort(),
                devSig: window._lastDevicesIdentSig || '',
                items: sortedLogs.map(l => `${l.id || ''}_${l.timestamp || 0}_${l.user || ''}_${l.action || ''}`)
            });
            if (window._lastLogsRenderSig === logsSig && container.children.length > 0) return;
            window._lastLogsRenderSig = logsSig;

            const dayBuckets = new Map();
sortedLogs.forEach(log => {
                const ts = log.timestamp || Date.now();
                const dateKey = window.formatDateStrHK(ts);
                const [yP, mP, dP] = dateKey.split('-').map(Number);
                const hkNoon = new Date(Date.UTC(yP, (mP || 1) - 1, dP || 1, 4, 0, 0));
                const weekDay = weekNames[hkNoon.getUTCDay()];
                if (!dayBuckets.has(dateKey)) {
                    dayBuckets.set(dateKey, { dateKey, weekDay, rawLogs: [], groups: [] });
                }
                dayBuckets.get(dateKey).rawLogs.push(log);
            });

            const TWENTY_MINS = 20 * 60 * 1000;
            const THIRTY_MINS = 30 * 60 * 1000;
            dayBuckets.forEach(bucket => {
                const resolvedLogs = bucket.rawLogs.map(log => {
                    const resolved = window.resolveLogUserDisplay ? window.resolveLogUserDisplay(log) : { user: log.user || '未知', color: log.color || '#38bdf8' };
                    return { ...log, user: resolved.user || '未知', color: resolved.color || '#38bdf8' };
                });

                const preMergedLogs = window.mergePatrolAndTempLogs(resolvedLogs, THIRTY_MINS);
                const userBuckets = new Map();

                preMergedLogs.forEach(displayLog => {
                    const uName = displayLog.user;
                    const itemLatest = displayLog.latestTs || displayLog.timestamp;
                    const itemOldest = displayLog.oldestTs || displayLog.timestamp;

                    if (!userBuckets.has(uName)) {
                        userBuckets.set(uName, []);
                    }
                    const groupsForUser = userBuckets.get(uName);
                    let matchedGrp = groupsForUser.find(g => {
                        const nearLatest = Math.abs(g.latestTs - itemLatest) <= TWENTY_MINS;
                        const nearOldest = Math.abs(g.oldestTs - itemOldest) <= TWENTY_MINS;
                        const newSpan = Math.max(g.latestTs, itemLatest) - Math.min(g.oldestTs, itemOldest);
                        return (nearLatest || nearOldest) && newSpan <= THIRTY_MINS;
                    });

                    if (matchedGrp) {
                        matchedGrp.items.push(displayLog);
                        if (itemLatest > matchedGrp.latestTs) matchedGrp.latestTs = itemLatest;
                        if (itemOldest < matchedGrp.oldestTs) matchedGrp.oldestTs = itemOldest;
                    } else {
                        groupsForUser.push({
                            user: uName,
                            color: displayLog.color || '#38bdf8',
                            latestTs: itemLatest,
                            oldestTs: itemOldest,
                            items: [displayLog]
                        });
                    }
                });

                const allGroups = [];
                let grpSeq = 0;
                userBuckets.forEach(groups => {
                    groups.forEach(g => {
                        g.id = `grp_${bucket.dateKey.replace(/[^0-9]/g, '')}_${grpSeq++}_${g.latestTs}_${g.oldestTs}`;
                        allGroups.push(g);
                    });
                });
                allGroups.sort((a, b) => b.latestTs - a.latestTs);
                bucket.groups = allGroups;
            });

const logGridCols = 'grid grid-cols-[26px_30px_54px_54px_minmax(0,1fr)] items-stretch divide-x divide-slate-200/80';

            const prevScrollTop = container.scrollTop;
            container.innerHTML = Array.from(dayBuckets.values()).map(bucket => {
                const isDayCollapsed = !window.expandedLogDates.has(bucket.dateKey);

                const groupsHtml = bucket.groups.map(group => {
                    if (group.items.length === 1) {
                        const log = group.items[0];
                        const actionBadge = window.getLogBadgeStyle(log.action);
                        const clearAction = window.getClearLogAction(log.action);
                        const [logDate, logTime] = (window.formatLogTime(log.timestamp) || '').split(' ');
                        const safeU = window.jsAttr(log.user || '未知');
                        const safeC = /^#[0-9a-fA-F]{3,8}$/.test(String(log.color || '').trim()) ? String(log.color).trim() : '#38bdf8';
                        const safeGrpId = window.jsAttr(group.id);
                        const userClickAttr = isAdminUser ? `onclick="event.stopPropagation(); window.openEditOtherUserModal('${safeU}', '${safeC}', '${safeGrpId}')" title="點擊修改或清除此用戶名稱"` : '';
                        const userCursorCls = isAdminUser ? 'cursor-pointer underline decoration-dotted hover:opacity-80' : '';

                        return `
                        <div class="${logGridCols} bg-white hover:bg-slate-50/80 transition-colors">
                            <span class="py-1 flex items-center justify-center font-mono text-[8px] font-bold text-slate-400 tracking-tighter">${logDate || ''}</span>
                            <span class="py-1 flex items-center justify-center font-mono text-[8px] font-bold text-slate-600 tracking-tighter">${logTime || ''}</span>
                            <div class="py-1 px-0.5 flex items-center justify-center min-w-0">
                                <span ${userClickAttr} class="font-black text-[9.5px] text-center truncate ${userCursorCls}" style="color: ${safeC}" title="${window.esc(log.user || '未知')}">${window.esc(log.user || '未知')}</span>
                            </div>
                            <div class="py-1 px-[2px] flex items-center justify-center min-w-0">
                                <span class="w-full font-black text-[8px] px-[1px] py-0.5 rounded border text-center truncate leading-tight ${actionBadge}" title="${window.esc(clearAction)}">${window.esc(clearAction)}</span>
                            </div>
<div class="py-1 px-1.5 min-w-0 flex items-center text-left text-[9.5px] [overflow-wrap:anywhere]" style="line-height:1.15">
                                <div class="min-w-0">
                                    <span class="font-black text-[10px] text-slate-800">${window.esc(log.targetName || '無標題')}</span>
                                    ${log.detail ? `<span class="text-slate-500 font-medium text-[9px] ml-1">${window.esc(log.detail)}</span>` : ''}
                                </div>
                            </div>
                        </div>`;
                    }

                    const isExpanded = window.expandedLogGroups.has(group.id);
                    const startFull = window.formatLogTime(group.oldestTs);
                    const endFull = window.formatLogTime(group.latestTs);
                    const startTime = startFull.split(' ')[1] || '';
                    const endTime = endFull.split(' ')[1] || '';
                    const datePrefix = endFull.split(' ')[0] || '';
                    const timeCellHtml = (startTime === endTime)
                        ? `<span>${endTime}</span>`
                        : `<span class="block leading-tight">${startTime}</span><span class="block leading-none text-[7px] text-slate-400">~${endTime}</span>`;

                    const safeGrpU = window.jsAttr(group.user || '未知');
                    const safeGrpC = /^#[0-9a-fA-F]{3,8}$/.test(String(group.color || '').trim()) ? String(group.color).trim() : '#38bdf8';
                    const safeGrpId = window.jsAttr(group.id);
                    const grpUserClickAttr = isAdminUser ? `onclick="event.stopPropagation(); window.openEditOtherUserModal('${safeGrpU}', '${safeGrpC}', '${safeGrpId}')" title="點擊修改或清除此用戶名稱"` : '';
                    const grpUserCursorCls = isAdminUser ? 'cursor-pointer underline decoration-dotted hover:opacity-80' : '';
                    const previewActions = Array.from(new Set(group.items.map(it => window.getClearLogAction(it.action)))).slice(0, 2).join('、');

const detailsHtml = group.items.map((log, idx) => {
                        const actionBadge = window.getLogBadgeStyle(log.action);
                        const clearAction = window.getClearLogAction(log.action);
                        const [, tPart] = (window.formatLogTime(log.timestamp) || '').split(' ');
                        const branchChar = idx === group.items.length - 1 ? '└' : '├';
                        return `
                        <div class="${logGridCols} bg-slate-100/90 hover:bg-blue-50/70 transition-colors">
                            <span class="py-0.5 flex items-center justify-center font-mono text-[9.5px] font-black text-blue-400 leading-none select-none">${branchChar}</span>
                            <span class="py-0.5 flex items-center justify-center font-mono text-[8.5px] font-bold text-slate-600 tracking-tighter">${tPart || ''}</span>
                            <div class="py-0.5 px-0.5 flex items-center justify-center min-w-0">
                                <span class="font-bold text-[9.5px] text-center truncate opacity-60" style="color: ${safeGrpC}">${window.esc(group.user || '未知')}</span>
                            </div>
                            <div class="py-0.5 px-[2px] flex items-center justify-center min-w-0">
                                <span class="w-full font-bold text-[8px] px-[1px] py-[1px] rounded border text-center truncate leading-none ${actionBadge}" title="${window.esc(clearAction)}">${window.esc(clearAction)}</span>
                            </div>
<div class="py-0.5 px-1.5 min-w-0 flex items-center text-left text-[9.5px] leading-[1.15]">
                                <span class="font-black text-slate-800">${window.esc(log.targetName || '無標題')}</span>
                                ${log.detail ? `<span class="text-slate-500 font-medium text-[9px] ml-1">${window.esc(log.detail)}</span>` : ''}
                            </div>
                        </div>`;
                    }).join('');

                    return `
                    <div class="${isExpanded ? 'bg-blue-50/40 border-l-[2px] border-l-blue-500' : 'bg-white'}">
                        <div onclick="window.toggleLogGroup('${safeGrpId}', event)" class="${logGridCols} cursor-pointer transition-colors select-none ${isExpanded ? 'bg-blue-100/80 hover:bg-blue-100' : 'hover:bg-slate-50 active:bg-slate-100'}">
                            <span class="py-1 flex items-center justify-center font-mono text-[8px] font-bold ${isExpanded ? 'text-blue-700' : 'text-slate-400'} tracking-tighter">${datePrefix}</span>
                            <span class="py-1 flex flex-col items-center justify-center font-mono text-[8px] font-bold ${isExpanded ? 'text-blue-900' : 'text-slate-600'} tracking-tighter">${timeCellHtml}</span>
                            <div class="py-1 px-0.5 flex items-center justify-center min-w-0">
                                <span ${grpUserClickAttr} class="font-black text-[9.5px] text-center truncate ${grpUserCursorCls}" style="color: ${safeGrpC}" title="${window.esc(group.user || '未知')}">${window.esc(group.user || '未知')}</span>
                            </div>
                            <div class="py-1 px-[2px] flex items-center justify-center min-w-0">
                                <span class="w-full text-[8px] font-black px-[1px] py-0.5 rounded border text-center truncate leading-tight ${isExpanded ? 'bg-blue-600 text-white border-blue-600 shadow-2xs' : 'bg-blue-50 text-blue-700 border-blue-200'}">合併${group.items.length}筆</span>
                            </div>
                            <div class="py-1 px-1.5 min-w-0 flex items-center justify-between gap-1">
                                <span class="text-[9.5px] font-bold ${isExpanded ? 'text-blue-900' : 'text-slate-500'} truncate min-w-0 flex-1">${window.esc(previewActions || '點擊查看明細')}</span>
                                <span class="inline-flex items-center text-[9px] font-black shrink-0 whitespace-nowrap ${isExpanded ? 'bg-blue-600 text-white px-1 py-0.5 rounded-md shadow-2xs' : 'text-blue-600'}">
                                    <span>${isExpanded ? '收合' : '展開'}</span>
                                    <i data-lucide="${isExpanded ? 'chevron-up' : 'chevron-down'}" class="w-3 h-3"></i>
                                </span>
                            </div>
                        </div>
                        ${isExpanded ? `<div class="border-t border-blue-200 divide-y divide-slate-200/90">${detailsHtml}</div>` : ''}
                    </div>`;
                }).join('');

                return `
                <div class="mb-1.5 bg-slate-100/70 p-1 rounded-xl border border-slate-200/80">
                    <button type="button" onclick="window.toggleLogDateSection('${bucket.dateKey}', event)" class="w-full flex items-center justify-between px-1 py-0.5 text-left select-none hover:bg-slate-200/50 rounded-lg transition-colors">
                        <div class="text-[11px] font-black text-blue-700 flex items-center space-x-1">
                            <i data-lucide="calendar" class="w-3.5 h-3.5 text-blue-600"></i>
                            <span>${bucket.dateKey} (${bucket.weekDay})</span>
                            <span class="text-[9.5px] font-bold text-slate-500 bg-white px-1.5 py-0.2 rounded-full border border-slate-200/80">${bucket.rawLogs.length} 筆</span>
                        </div>
                        <div class="flex items-center space-x-0.5 text-[10px] font-bold text-slate-500">
                            <span>${isDayCollapsed ? '展開' : '收合'}</span>
                            <i data-lucide="${isDayCollapsed ? 'chevron-down' : 'chevron-up'}" class="w-3.5 h-3.5"></i>
                        </div>
                    </button>
                    ${!isDayCollapsed ? `
                    <div class="mt-1 rounded-lg border border-slate-200/90 bg-white overflow-hidden shadow-2xs w-full">
                        <div class="${logGridCols} text-[8.5px] font-black text-slate-500 bg-slate-100 border-b border-slate-200 select-none">
                            <span class="py-1 flex items-center justify-center">日期</span>
                            <span class="py-1 flex items-center justify-center">時間</span>
                            <span class="py-1 flex items-center justify-center">人名</span>
                            <span class="py-1 flex items-center justify-center">操作</span>
                            <span class="py-1 px-1.5 flex items-center text-left">操作內容</span>
                        </div>
                        <div class="divide-y divide-slate-200/70">${groupsHtml}</div>
                    </div>` : ''}
                </div>`;
            }).join('');

            if (window.lucide) lucide.createIcons({ root: container });
            if (prevScrollTop > 0) container.scrollTop = prevScrollTop;
        };

        window._editingTargetLogUser = null;
        window._editingTargetGroupId = null;
        window._editingTargetDeviceId = null;

        window.openUserNameModal = () => {
            window.openAdminAuthModal({
                title: '管理員驗證（修改身分名稱）',
                forcePrompt: true,
                onSuccess: () => {
                    window._editingTargetLogUser = null;
                    window._editingTargetGroupId = null;
                    window._editingTargetDeviceId = null;
                    const nameInput = document.getElementById('newUserNameInput');
                    const colorInput = document.getElementById('newUserColorInput');
                    if (nameInput) nameInput.value = sysUserName;
                    if (colorInput) colorInput.value = sysUserColor;
                    document.getElementById('userNameModal')?.classList.replace('hidden', 'flex');
                }
            });
        };

        window.openEditOtherUserModal = (targetUser, targetColor, groupId = null, targetDeviceId = null) => {
            if (!window.isAdminUnlocked?.()) {
                window.showToast('需要先解鎖權限才能修改此紀錄', true);
                window.openAdminAuthModal({ forcePrompt: true });
                return;
            }
            window._editingTargetLogUser = targetUser;
            window._editingTargetGroupId = groupId;
            window._editingTargetDeviceId = targetDeviceId || null;
            const nameInput = document.getElementById('newUserNameInput');
            const colorInput = document.getElementById('newUserColorInput');
            if (nameInput) nameInput.value = targetUser;
            if (colorInput) colorInput.value = targetColor || '#38bdf8';
            document.getElementById('userNameModal')?.classList.replace('hidden', 'flex');
        };

        window.closeUserNameModal = () => {
            window._editingTargetLogUser = null;
            window._editingTargetGroupId = null;
            window._editingTargetDeviceId = null;
            document.getElementById('userNameModal')?.classList.replace('flex', 'hidden');
        };

        window.getTargetLogsForUserEdit = (oldName, isEditingOtherUser, targetGroupId) => {
            if (isEditingOtherUser && window._editingTargetDeviceId && window._editingTargetDeviceId !== 'system') {
                return galleryLogsStore.filter(l => l.deviceId === window._editingTargetDeviceId);
            }
            if (isEditingOtherUser && targetGroupId) {
                const m = String(targetGroupId).match(/_(\d+)_(\d+)$/);
                if (m) {
                    const latestTs = Number(m[1]);
                    const oldestTs = Number(m[2]);
                    const groupLogs = galleryLogsStore.filter(l =>
                        l.user === oldName &&
                        l.timestamp >= oldestTs &&
                        l.timestamp <= latestTs
                    );
                    const targetDevId = groupLogs.find(l => l.deviceId && l.deviceId !== 'system')?.deviceId;
                    if (targetDevId && targetDevId !== window.clientDeviceId) {
                        return galleryLogsStore.filter(l => l.deviceId === targetDevId);
                    }
                    return groupLogs;
                }
            }
            if (isEditingOtherUser) {
                return galleryLogsStore.filter(l => l.user === oldName && l.deviceId && l.deviceId !== window.clientDeviceId && l.deviceId !== 'system');
            }
            return galleryLogsStore.filter(l => l.deviceId === window.clientDeviceId);
        };

        window.clearUserNameToRandom = async () => {
            if (!window.isAdminUnlocked?.()) {
                window.showToast('🔒 僅限管理員修改或重置身分名稱', true);
                return;
            }
            const randomName = '成員_' + Math.floor(Math.random() * 900 + 100);
            const randomColors = ['#38bdf8', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316'];
            const randomColor = randomColors[Math.floor(Math.random() * randomColors.length)];

            const isEditingOtherUser = Boolean(window._editingTargetLogUser !== null);
            const oldName = isEditingOtherUser ? window._editingTargetLogUser : sysUserName;
            const logsToUpdate = window.getTargetLogsForUserEdit(oldName, isEditingOtherUser, window._editingTargetGroupId);
            const targetDevIdsBeforeDetach = new Set(
                logsToUpdate.map(l => l.deviceId).filter(d => d && d !== 'system')
            );
            const detachedDeviceId = 'detached_' + Date.now();

            logsToUpdate.forEach(l => {
                l.user = randomName;
                l.color = randomColor;
                if (isEditingOtherUser) l.deviceId = detachedDeviceId;
            });

            if (currentUser && db && logsToUpdate.length > 0) {
                try {
                    for (let i = 0; i < logsToUpdate.length; i += 450) {
                        const chunk = logsToUpdate.slice(i, i + 450);
                        const batch = writeBatch(db);
                        chunk.forEach(l => {
                            if (l.id) {
                                const ref = doc(db, 'artifacts', appId, 'public', 'data', 'gallery_logs', l.id);
                                const payload = { user: randomName, color: randomColor };
                                if (isEditingOtherUser) payload.deviceId = detachedDeviceId;
                                batch.update(ref, payload);
                            }
                        });
                        await batch.commit();
                    }
                } catch (e) {
                    console.error("重置隨機名稱失敗:", e);
                }
            }

if (!isEditingOtherUser) {
                window.persistMyIdentityEverywhere(randomName, randomColor);
            } else {
                const targetDevIds = targetDevIdsBeforeDetach;
                const curMap = { ...(window._latestCloudDevicesMap || {}) };
                const devPatch = {};
                const nowTs = Date.now();
                Object.entries(curMap).forEach(([k, v]) => {
                    if (v && targetDevIds.size > 0 && (targetDevIds.has(k) || targetDevIds.has(v.hwKey) || targetDevIds.has(v.deviceId))) {
                        devPatch[k] = { ...v, name: randomName, color: randomColor, updatedAt: nowTs, renamedByListAt: nowTs };
                    }
                });
                if (Object.keys(devPatch).length > 0) {
                    window._latestCloudDevicesMap = { ...curMap, ...devPatch };
                    syncConfig('device_identities', { devices: devPatch }, true);
                }
            }

            window.closeUserNameModal();
            window.renderGalleryLogs();
            window.showToast(
                isEditingOtherUser
                    ? `🎲 已將「${oldName}」清除並重置為隨機「${randomName}」！`
                    : `🎲 已將您的名稱清除並重置為隨機「${randomName}」！`
            );
        };

window.saveUserName = async () => {
            if (!window.isAdminUnlocked?.()) {
                window.showToast('🔒 僅限管理員修改身分名稱', true);
                return;
            }
            const name = document.getElementById('newUserNameInput')?.value.trim().replace(/[<>]/g, '');
            const color = document.getElementById('newUserColorInput')?.value || '#38bdf8';
            if (!name) return window.showToast("請輸入姓名/暱稱", true);

            const isEditingOtherUser = Boolean(window._editingTargetLogUser !== null);
            const oldName = isEditingOtherUser ? window._editingTargetLogUser : sysUserName;
            const logsToUpdate = window.getTargetLogsForUserEdit(oldName, isEditingOtherUser, window._editingTargetGroupId);

            logsToUpdate.forEach(l => {
                l.user = name;
                l.color = color;
            });

            if (currentUser && db && logsToUpdate.length > 0) {
                try {
                    for (let i = 0; i < logsToUpdate.length; i += 450) {
                        const chunk = logsToUpdate.slice(i, i + 450);
                        const batch = writeBatch(db);
                        chunk.forEach(l => {
                            if (l.id) {
                                const ref = doc(db, 'artifacts', appId, 'public', 'data', 'gallery_logs', l.id);
                                batch.update(ref, { user: name, color: color });
                            }
                        });
                        await batch.commit();
                    }
                } catch (e) {
                    console.error("更新歷史日誌失敗:", e);
                }
            }

            if (!isEditingOtherUser) {
                window._lastLocalIdentitySaveTs = Date.now();
                window.persistMyIdentityEverywhere(name, color);
            } else {
                const nowTs = Date.now();
                const targetDevIds = new Set(logsToUpdate.map(l => l.deviceId).filter(d => d && d !== 'system'));
                const curMap = { ...(window._latestCloudDevicesMap || {}) };
                const devPatch = {};

                Object.entries(curMap).forEach(([k, v]) => {
                    if (!v || typeof v !== 'object') return;
                    const matchById = targetDevIds.size > 0 && (targetDevIds.has(k) || targetDevIds.has(v.hwKey) || targetDevIds.has(v.deviceId));
                    if (matchById) {
                        const mergedOld = Array.from(new Set([...(v.oldNames || []), oldName])).filter(n => n && n !== name);
                        devPatch[k] = {
                            ...v,
                            name: name,
                            color: color,
                            oldNames: mergedOld,
                            updatedAt: nowTs,
                            renamedByListAt: nowTs
                        };
                    }
                });

                if (!Object.keys(devPatch).length && targetDevIds.size > 0) {
                    targetDevIds.forEach(dId => {
                        devPatch[dId] = {
                            name: name,
                            color: color,
                            hwKey: dId,
                            oldNames: [oldName],
                            updatedAt: nowTs,
                            renamedByListAt: nowTs
                        };
                    });
                }

                if (Object.keys(devPatch).length > 0) {
                    window._latestCloudDevicesMap = { ...curMap, ...devPatch };
                    if (db && currentUser) {
                        setDoc(cfgDoc('device_identities'), { devices: devPatch }, { merge: true }).catch(err => {
                            window.reportCloudError?.('更新雲端設備名稱失敗', err);
                        });
                    }
                }
            }

            window.closeUserNameModal();
            window.renderGalleryLogs();
            if (document.getElementById('deviceIdentityListModal')) {
                window.renderDeviceIdentityListModal?.();
            }
            if (typeof window.scheduleDashboardUpdate === 'function') window.scheduleDashboardUpdate();
            window.showToast(
                isEditingOtherUser
                    ? `✅ 已將「${oldName}」同步改為「${name}」（名單與日誌已同步）`
                    : `✅ 已將您的身分儲存為「${name}」！`
            );
        };

        const $ = id => document.getElementById(id);
        const getLocal = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
        const safeGetLocal = getLocal;

        window.shrinkDataForLocalStorage = (k, d) => {
            if (!d || typeof d !== 'object') return d;
            try {
                if (k === 'work_cache_member_profiles') {
                    const slimProfiles = {};
                    Object.keys(d).forEach(name => {
                        const prof = d[name];
                        if (prof && typeof prof === 'object') {
                            slimProfiles[name] = { ...prof };
                            if (typeof slimProfiles[name].avatar === 'string' && slimProfiles[name].avatar.startsWith('data:image')) {
                                delete slimProfiles[name].avatar;
                            }
                        }
                    });
                    return slimProfiles;
                }

                const dateMapKeys = [
                    'work_cache_patrol_history',
                    'work_cache_patrol_temp_records',
                    'work_cache_cs_multiday_schedules',
                    'work_cache_clean_multiday_schedules',
                    'work_cache_cs_weekly_roster'
                ];
                if (dateMapKeys.includes(k) && !Array.isArray(d)) {
                    const cutoffMs = Date.now() - 7 * 86400000;
                    const slimMap = {};
                    Object.keys(d).forEach(dateStr => {
                        const dMs = new Date(dateStr).getTime();
                        if (isNaN(dMs) || dMs >= cutoffMs) {
                            slimMap[dateStr] = d[dateStr];
                        }
                    });
                    return slimMap;
                }

if (k === 'coldRoomRecords' && Array.isArray(d)) {
                    const activeList = d.filter(r => r && r.status === 'active');
                    const getTs = (r) => Number(r?.outTime || r?.updatedAt || r?.inTime || r?.timestamp || 0);
                    const historyList = d
                        .filter(r => r && r.status !== 'active')
                        .sort((a, b) => getTs(b) - getTs(a))
                        .slice(0, 30);
                    return [...activeList, ...historyList];
                }

                if (k === 'work_pending_config_sync' && Array.isArray(d)) {
                    return d.filter(item => !(item && item.data && item.data.dataUrl)).slice(-15);
                }

                if (k === 'market_reports_all_data') {
                    return {};
                }
            } catch (err) {
                console.warn('資料瘦身處理異常：', err);
            }
            return d;
        };

        window.purgeObsoleteLocalStorage = (aggressive = false) => {
            try {
                const obsoleteKeys = [
                    'work_cache_patrol_records',
                    'work_cache_gallery_items',
                    'stall_db_stable_v1',
                    'stall_db_stable',
                    'market_reports_all_data'
                ];
                obsoleteKeys.forEach(k => localStorage.removeItem(k));

                const allKeys = [];
                for (let i = 0; i < localStorage.length; i++) {
                    const keyName = localStorage.key(i);
                    if (keyName) allKeys.push(keyName);
                }

                const cutoff14Days = Date.now() - 14 * 86400000;
                allKeys.forEach(keyName => {
                    try {
                        const rawVal = localStorage.getItem(keyName) || '';
                        if (keyName.startsWith('market_report_') && keyName !== 'market_reports_index') {
                            const datePart = keyName.replace('market_report_', '');
                            const dMs = new Date(datePart).getTime();
                            if (!isNaN(dMs) && dMs < cutoff14Days) {
                                localStorage.removeItem(keyName);
                                return;
                            }
                        }
if (aggressive && rawVal.length > 150000 && !keyName.startsWith('work_pending_') && keyName !== 'work_client_device_id') {
                            localStorage.removeItem(keyName);
                            return;
                        }
                    } catch (e) {}
                });

                [
                    'work_cache_member_profiles',
                    'work_cache_patrol_history',
                    'work_cache_patrol_temp_records',
                    'work_cache_cs_multiday_schedules',
                    'work_cache_clean_multiday_schedules',
                    'coldRoomRecords',
                    'work_pending_config_sync'
                ].forEach(storageKey => {
                    try {
                        const rawStr = localStorage.getItem(storageKey);
                        if (rawStr) {
                            const parsed = JSON.parse(rawStr);
                            const slimmed = window.shrinkDataForLocalStorage(storageKey, parsed);
                            localStorage.setItem(storageKey, JSON.stringify(slimmed));
                        }
                    } catch (e) {
                        if (aggressive) localStorage.removeItem(storageKey);
                    }
                });
            } catch (e) {
                console.error('清理過期本機快取時發生異常：', e);
            }
        };
if (localStorage.getItem('work_last_ls_purge_day') !== new Date().toISOString().slice(0, 10)) {
            const runPurge = () => {
                window.purgeObsoleteLocalStorage(false);
                try { localStorage.setItem('work_last_ls_purge_day', new Date().toISOString().slice(0, 10)); } catch (e) {}
            };
            if ('requestIdleCallback' in window) requestIdleCallback(runPurge, { timeout: 3000 });
            else setTimeout(runPurge, 2500);
        }

        const _fastFpHash = (str) => {
            const s = String(str || '');
            let h1 = 0x811c9dc5;
            let h2 = 0x811c9dc5;
            for (let i = 0; i < s.length; i++) {
                const c = s.charCodeAt(i);
                h1 ^= c;
                h1 = Math.imul(h1, 0x01000193);
                h2 ^= (c + i);
                h2 = Math.imul(h2, 0x01000193);
            }
            return `${s.length}_${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}`;
        };
        const _safeLocalHashMap = new Map();
        window._clearSafeLocalHash = (k) => { if (k) _safeLocalHashMap.delete(k); else _safeLocalHashMap.clear(); };

        const safeSetLocal = (k, d) => {
            if (k === 'market_reports_all_data') {
                localStorage.removeItem('market_reports_all_data');
                _safeLocalHashMap.delete('market_reports_all_data');
                return true;
            }
            const slimData = window.shrinkDataForLocalStorage(k, d);
            const jsonStr = JSON.stringify(slimData);
            const hash = _fastFpHash(jsonStr);
            let existingRaw = null;
            try { existingRaw = localStorage.getItem(k); } catch (_) {}
            if (existingRaw !== null && _safeLocalHashMap.get(k) === hash) return true;
            try {
                localStorage.setItem(k, jsonStr);
                _safeLocalHashMap.set(k, hash);
                if (typeof idbDel === 'function' && k.startsWith('work_pending_')) {
                    idbDel(`ls_backup_${k}`).catch(() => {});
                }
                return true;
            } catch (e) {
                window.purgeObsoleteLocalStorage(true);
                _safeLocalHashMap.clear();
                try {
                    localStorage.setItem(k, jsonStr);
                    _safeLocalHashMap.set(k, hash);
                    return true;
                } catch (retryErr) {
                    try {
                        ['work_cache_patrol_history', 'work_cache_cs_multiday_schedules', 'work_cache_clean_multiday_schedules', 'work_cache_member_profiles'].forEach(ck => {
                            if (ck !== k) { localStorage.removeItem(ck); _safeLocalHashMap.delete(ck); }
                        });
                        localStorage.setItem(k, jsonStr);
                        _safeLocalHashMap.set(k, hash);
                        return true;
                    } catch (finalErr) {
                        console.warn('localStorage 已達手機瀏覽器硬性上限，自動轉存 IndexedDB：', k);
                        try {
                            if (typeof idbSet === 'function') idbSet(`ls_backup_${k}`, slimData);
                        } catch (idbErr) {}
                        return false;
                    }
                }
            }
        };

const RESTORE_KEEP_DAYS = 5;
        const RESTORE_KEEP_MS = RESTORE_KEEP_DAYS * 86400000;
        const CLOUD_HISTORY_KEEP_DAYS = 90;
        window.isUsingRealClockForPrune = () => {
            const curOffset = (typeof timeOffset !== 'undefined' ? Number(timeOffset) : 0) || (Number(window.timeOffset) || 0);
            return curOffset === 0 && !(typeof isFastForwarding !== 'undefined' && isFastForwarding);
        };
        window.getCloudRetentionCutoffDateStr = (keepDays = CLOUD_HISTORY_KEEP_DAYS) => {
            const hkNowMs = Date.now() + 8 * 3600000;
            const cutoffMs = hkNowMs - (Math.max(1, Number(keepDays) || CLOUD_HISTORY_KEEP_DAYS) - 1) * 86400000;
            const d = new Date(cutoffMs);
            return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
        };
        window.pruneDateMapInPlace = (mapObj, keepDays = CLOUD_HISTORY_KEEP_DAYS) => {
            if (!mapObj || typeof mapObj !== 'object' || Array.isArray(mapObj)) return [];
            if (!window.isUsingRealClockForPrune()) return [];
            const cutoff = window.getCloudRetentionCutoffDateStr(keepDays);
            const removed = [];
            Object.keys(mapObj).forEach(k => {
                if (/^\d{4}-\d{2}-\d{2}$/.test(k) && k < cutoff) {
                    delete mapObj[k];
                    removed.push(k);
                }
            });
            return removed;
        };
        window.getRestoreCutoffDateStr = () => {
            const cutoffMs = Date.now() - (RESTORE_KEEP_DAYS - 1) * 86400000;
            return window.formatDateStrHK ? window.formatDateStrHK(cutoffMs) : new Date(cutoffMs + 8 * 3600000).toISOString().slice(0, 10);
        };
window.isRestoreItemExpired = (it) => {
            if (!it?.isDeleted) return false;
            const parseTs = (v) => {
                if (typeof v === 'number' && v > 0) return v;
                if (typeof v === 'string' && v.trim()) {
                    const n = Number(v) || Date.parse(v);
                    if (!isNaN(n) && n > 0) return n;
                }
                return 0;
            };
            const idMatch = String(it.id || '').match(/img_(\d{13})/);
            const ts = parseTs(it.deletedAt) || parseTs(it.archivedAt) || parseTs(it.createdAt) || (idMatch ? Number(idMatch[1]) : 0);
            if (!ts) return true;
            const itemDateStr = window.formatDateStrHK ? window.formatDateStrHK(ts) : new Date(ts + 8 * 3600000).toISOString().slice(0, 10);
            return itemDateStr < window.getRestoreCutoffDateStr();
        };

        window.pruneExpiredRestoreItems = async (syncCloudDelete = true) => {
            const expired = (galleryItems || []).filter(it => window.isRestoreItemExpired(it));
            if (!expired.length) return false;

            // 安全防護：僅允許已解鎖管理員於真實時鐘下執行雲端永久刪除，避免一般訪客或改時鐘誤刪雲端圖片
            const canDeleteCloudRestore = syncCloudDelete === true
                && !!window.isAdminUnlocked?.()
                && (typeof window.isUsingRealClockForPrune !== 'function' || window.isUsingRealClockForPrune());
            if (canDeleteCloudRestore && currentUser && db && navigator.onLine) {
                try {
                    // 每次僅刪 5 張（<=10 次規則 parent 查詢且 <=30 筆寫入），避免突破 Firestore 單批 20 次規則查詢上限
                    for (let i = 0; i < expired.length; i += 5) {
                        const batch = writeBatch(db);
                        expired.slice(i, i + 5).forEach(it => {
                            const idStr = String(it.id);
                            batch.delete(doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', idStr));
                            const chunkCount = Math.max(4, Number(it.chunkCount) || 4);
                            for (let p = 0; p < chunkCount; p++) {
                                batch.delete(doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', idStr, 'chunks', `part_${p}`));
                            }
                        });
                        await batch.commit();
                    }
                } catch (e) {
                    console.error('刪除雲端逾 5 日還原項目失敗:', e);
                    return false;
                }
            }

const expiredIds = new Set(expired.map(it => String(it.id)));
            window.removeIdsFromUploadQueue?.(Array.from(expiredIds));
            galleryItems = galleryItems.filter(it => !expiredIds.has(String(it.id)));
            window._lastTrashRenderFingerprint = '';
            await saveGalleryItemsSafe(galleryItems);
            expired.forEach(it => {
                const idStr = String(it.id);
                const imgVer = window.getGalleryImgVer ? window.getGalleryImgVer(it) : (it.imgVersion || it.createdAt || 0);
                Promise.allSettled([
                    idbDel(idStr),
                    idbDel(`${idStr}_v_${imgVer}`),
                    idbDel(`${idStr}_v_${it.createdAt || 0}`),
                    idbDel(`${idStr}_v_${it.updatedAt || 0}`),
                    idbDel(`thumb_${idStr}_v_${imgVer}`),
                    idbDel(`thumb_${idStr}_v_${it.createdAt || 0}`),
                    idbDel(`thumb_${idStr}_v_${it.updatedAt || it.createdAt || 0}`)
                ]).catch(e => console.error('清除過期還原圖失敗:', e));
            });
            return true;
        };

        let _saveGalleryItemsLock = Promise.resolve();
        const saveGalleryItemsSafe = (items) => {
            const cleanList = (items || [])
                .filter(it => !window.isRestoreItemExpired(it))
                .map(it => {
                    const copy = { ...it };
                    delete copy.src;
                    delete copy.chunks;
                    return copy;
                });
            _saveGalleryItemsLock = _saveGalleryItemsLock.then(async () => {
                try {
                    await idbSet('app_gallery_metadata_list', cleanList);
                    await idbSet('app_restore_list_5d_cache', cleanList.filter(it => it.isDeleted));
                    try { localStorage.removeItem('work_cache_gallery_items'); } catch (_) {}
                    try { localStorage.setItem('work_gallery_sync_ping', String(Date.now())); } catch (err) {}
                } catch (e) {
                    console.error('圖庫清單寫入 IndexedDB 失敗：', e);
                    if (!window._idbRetryGcDone && typeof window.cleanupOrphanedGalleryIdbCache === 'function') {
                        window._idbRetryGcDone = true;
                        try {
                            await window.cleanupOrphanedGalleryIdbCache(true);
                            await idbSet('app_gallery_metadata_list', cleanList);
                            return;
                        } catch (_) {}
                    }
                    if (!window._idbWarned) {
                        window._idbWarned = true;
                        window.showToast('⚠️ 本機圖庫索引寫入失敗，請檢查瀏覽器儲存空間', true);
                    }
                }
            });
            return _saveGalleryItemsLock;
        };

        const cfgDoc = (key) => doc(db, 'artifacts', appId, 'public', 'data', 'config', key);
        // 禁止寫入未簽章本機重試佇列的高敏感設定鍵
        const _NO_OFFLINE_QUEUE_KEYS = new Set(['admin_auth', 'user_access_passwords', 'tab_visibility', 'wecom_notify_config']);
        const _ADMIN_ONLY_CONFIG_KEYS = new Set(['user_access_passwords', 'tab_visibility', 'wecom_notify_config', 'gallery_categories']);
        const _CS_CONFIG_KEYS = new Set(['team_members', 'member_schedules', 'cs_weekly_roster', 'duty_checks']);
        const _MAP_CONFIG_KEYS = new Set(['clean_team_members', 'clean_member_schedules', 'member_profiles', 'member_avatars', 'member_avatars_meta', 'duty_filter', 'loc_priority', 'schedule_learning_model']);

        const _canWriteConfigKey = (key, data) => {
            const k = String(key || '').trim();
            if (!k || !data || typeof data !== 'object') return false;
            // admin_auth 絕不透過通用 syncConfig 寫入（僅能由內部交易初始化）
            if (k === 'admin_auth') return false;
            const isAdmin = !!window.isAdminUnlocked?.();
            if (_ADMIN_ONLY_CONFIG_KEYS.has(k)) {
                return isAdmin;
            }
            if (k === 'device_identities') {
                return isAdmin;
            }
            if (k === 'attendance_records') {
                return isAdmin || !!window.canCurrentUserUseSettingsMenu?.('attendance');
            }
            if (k === 'cleaner_workflow') {
                return isAdmin || !!window.canCurrentUserUseSettingsMenu?.('cleanerFlow');
            }
            if (k === 'meeting_report_data') {
                return isAdmin || !!window.canCurrentUserUseSettingsMenu?.('meetingReport');
            }
            const eff = window.getEffectiveTabVisibilityForCurrentUser ? window.getEffectiveTabVisibilityForCurrentUser() : null;
            if (_CS_CONFIG_KEYS.has(k)) {
                return isAdmin || ((eff?.map !== false) && !!window.canCurrentUserViewCsMap?.());
            }
            if (_MAP_CONFIG_KEYS.has(k)) {
                return isAdmin || (eff?.map !== false);
            }
            if (k === 'coldRoom') return isAdmin || (eff?.coldRoom !== false);
            if (k === 'procurement_records') return isAdmin || (eff?.procurement !== false);
            if (k === 'stall_database' || /^stall_owner_photos_[a-zA-Z0-9_-]{1,32}$/.test(k)) {
                return isAdmin || (eff?.closing !== false) || (eff?.patrol !== false);
            }
            if (k === 'schedule' || k === 'task_states' || k === 'subtask_states') {
                return isAdmin || (eff?.timeline !== false);
            }
            if (k === 'future_memos') return isAdmin || (eff?.memo !== false);
            if (k === 'patrol_temp_records') return isAdmin || (eff?.patrol !== false);
            if (k === 'hygiene_records') return isAdmin || (eff?.hygiene !== false);
            return false;
        };

        window._syncQueue = (getLocal('work_pending_config_sync', []) || []).filter(
            item => item && typeof item.key === 'string' && !_NO_OFFLINE_QUEUE_KEYS.has(item.key) && item.key !== 'admin_auth'
        );
        const persistSyncQueue = () => safeSetLocal('work_pending_config_sync', window._syncQueue);
        window.reportCloudError = (msg, err) => {
            console.error(msg, err);
            if (Date.now() - (window._lastCloudErrToast || 0) < 5000) return;
            window._lastCloudErrToast = Date.now();
            window.showToast('⚠️ 雲端同步失敗：' + msg, true);
        };
        window._isFlushingSyncQueue = false;
        window._syncRetryCount = 0;
        window._syncQuotaBlockedUntil = 0;
        const _isQuotaOrPermErr = (err) => {
            const code = String(err?.code || '').toLowerCase();
            const msg = String(err?.message || '').toLowerCase();
            return code.includes('resource-exhausted') || code.includes('permission-denied')
                || msg.includes('quota') || msg.includes('resource-exhausted') || msg.includes('permission-denied');
        };
        window._flushSyncQueue = async (forceNow = false) => {
            if (!navigator.onLine || !currentUser || !db || !window._syncQueue.length || window._isFlushingSyncQueue) return;
            if (!window.isAdminUnlocked?.() && !window._userAccessCloudLoaded && !getLocal('work_cache_user_access_passwords', null)) return;
            if (!forceNow && window._syncQuotaBlockedUntil && Date.now() < window._syncQuotaBlockedUntil) return;
            window._isFlushingSyncQueue = true;
            try {
                while (window._syncQueue.length) {
                    const item = window._syncQueue[0];
                    // 安全防護：重連補傳前強制核對白名單與當前用戶權限，剔除未授權或高敏感鍵
                    if (!item || _NO_OFFLINE_QUEUE_KEYS.has(item.key) || !_canWriteConfigKey(item.key, item.data)) {
                        console.warn('[Security] 已略過未授權之離線補傳項目：', item?.key);
                        window._syncQueue.shift();
                        persistSyncQueue();
                        continue;
                    }
                    await setDoc(cfgDoc(item.key), item.data, { merge: !!item.merge });
                    const idx = window._syncQueue.indexOf(item);
                    if (idx >= 0) window._syncQueue.splice(idx, 1);
                    persistSyncQueue();
                }
                window._syncRetryCount = 0;
                window._syncQuotaBlockedUntil = 0;
                const st = document.getElementById('connectionStatus');
                const dot = document.getElementById('connectionDot');
                if (st) st.textContent = '系統已連線並同步';
                window._lastCloudSyncAt = Date.now();
                if (dot) { dot.classList.remove('bg-amber-500', 'bg-red-500'); dot.classList.add('bg-green-500'); }
            } catch (e) {
                console.error('同步重試失敗，保留佇列：', e);
                clearTimeout(window._syncRetryTimer);
                if (_isQuotaOrPermErr(e)) {
                    window._syncQuotaBlockedUntil = Date.now() + 60000;
                    const st = document.getElementById('connectionStatus');
                    if (st) st.textContent = '雲端配額暫限，稍後補傳';
                    window._syncRetryTimer = setTimeout(() => window._flushSyncQueue(), 60000);
                } else {
                    window._syncRetryCount = Math.min(5, (window._syncRetryCount || 0) + 1);
                    const delayMs = Math.min(60000, 5000 * Math.pow(2, window._syncRetryCount - 1));
                    window._syncRetryTimer = setTimeout(() => window._flushSyncQueue(), delayMs);
                }
            } finally {
                window._isFlushingSyncQueue = false;
            }
        };
        window.markSyncError = (key, data, merge, err) => {
            console.error(`雲端同步失敗 (${key}):`, err);
            if (_NO_OFFLINE_QUEUE_KEYS.has(key) || !_canWriteConfigKey(key, data)) return;
            const idx = window._syncQueue.findIndex(x => x.key === key);
            let finalData = data;
            let finalMerge = !!merge;
            if (idx >= 0) {
                const prev = window._syncQueue[idx];
                if (key === 'member_avatars' && prev?.data?.avatars && data?.avatars) {
                    finalData = {
                        ...prev.data,
                        ...data,
                        avatars: { ...prev.data.avatars, ...data.avatars }
                    };
                    finalMerge = !!prev.merge && !!merge;
                } else if (finalMerge && prev?.data && typeof prev.data === 'object' && data && typeof data === 'object') {
                    finalData = { ...prev.data, ...data };
                    finalMerge = !!prev.merge;
                }
            }
            const queued = { key, data: finalData, merge: finalMerge, queuedAt: Date.now() };
            if (idx >= 0) window._syncQueue[idx] = queued;
            else window._syncQueue.push(queued);
            persistSyncQueue();
            const st = document.getElementById('connectionStatus');
            const dot = document.getElementById('connectionDot');
            const isQuota = _isQuotaOrPermErr(err);
            if (isQuota) window._syncQuotaBlockedUntil = Date.now() + 60000;
            if (st) st.textContent = isQuota ? '雲端配額暫限，稍後補傳' : '同步失敗，已排隊重試…';
            if (dot) { dot.classList.remove('bg-green-500'); dot.classList.add('bg-amber-500'); }
            clearTimeout(window._syncRetryTimer);
            const delayMs = isQuota ? 60000 : Math.min(60000, 5000 * Math.pow(2, Math.min(4, window._syncRetryCount || 0)));
            window._syncRetryTimer = setTimeout(() => window._flushSyncQueue(), delayMs);
        };
        const syncConfig = async (key, data, merge = false) => {
            if (!_canWriteConfigKey(key, data)) {
                console.warn('[Security] 已攔截未授權設定寫入：', key);
                return false;
            }
            if ((key === 'clean_member_schedules' || key === 'member_schedules') && data?.multiDay) {
                window.pruneDateMapInPlace(data.multiDay, CLOUD_HISTORY_KEEP_DAYS);
            } else if (key === 'cs_weekly_roster' && data?.roster) {
                window.pruneDateMapInPlace(data.roster, CLOUD_HISTORY_KEEP_DAYS);
            }
            if (key === 'member_schedules' || key === 'wecom_notify_config') {
                window.scheduleCloudflareReminderSync?.(false);
            }
            if (!navigator.onLine || !currentUser || !db) {
                window.markSyncError(key, data, merge, new Error('offline-or-not-authenticated'));
                return false;
            }
            try {
                await setDoc(cfgDoc(key), data, { merge });
                const idx = window._syncQueue.findIndex(x => x.key === key);
                window._lastCloudSyncAt = Date.now();
                if (idx >= 0) { window._syncQueue.splice(idx, 1); persistSyncQueue(); }
                return true;
            } catch (err) {
                window.markSyncError(key, data, merge, err);
                return false;
            }
        };
        window.syncConfig = syncConfig;

        // 限制可透過通用函式讀取的設定鍵，封鎖 admin_auth / user_access_passwords / wecom_notify_config / device_identities
        window.fetchConfigDoc = async (key) => {
            const k = String(key || '').trim();
            if (!k || k === 'admin_auth') return null;
            const isAdmin = !!window.isAdminUnlocked?.();
            if (k === 'user_access_passwords' || k === 'device_identities') {
                if (!isAdmin) return null;
            } else if (k === 'wecom_notify_config' || k === 'wecom_handover_sent') {
                if (!isAdmin && !window.canCurrentUserUseSettingsMenu?.('wecomReminder')) return null;
            } else if (k === 'attendance_records') {
                if (!isAdmin && !window.canCurrentUserUseSettingsMenu?.('attendance')) return null;
            } else if (k === 'meeting_report_data') {
                if (!isAdmin && !window.canCurrentUserUseSettingsMenu?.('meetingReport')) return null;
            } else if (_CS_CONFIG_KEYS.has(k)) {
                if (!isAdmin && !window.canCurrentUserViewCsMap?.()) return null;
            } else if (!isAdmin) {
                return null;
            }
            if (!navigator.onLine || !currentUser || !db || typeof getDoc !== 'function') return null;
            try {
                const snap = await getDoc(cfgDoc(k));
                return snap.exists() ? snap.data() : null;
            } catch (e) {
                console.warn('讀取雲端設定失敗:', k, e);
                return null;
            }
        };

        // 成員排班：每分頁獨立客戶端識別碼 + Firestore 原子交易逐格合併（多台電腦同時互點互不覆蓋）
        window._schedCollabClientId = window._schedCollabClientId
            || ('cli_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7));

        window.commitScheduleCellPatches = async (isClean, cellPatches = []) => {
            if (!Array.isArray(cellPatches) || !cellPatches.length) return { ok: true, skipped: true };
            const isAdmin = !!window.isAdminUnlocked?.();
            const eff = window.getEffectiveTabVisibilityForCurrentUser ? window.getEffectiveTabVisibilityForCurrentUser() : null;
            if (!isAdmin && eff && eff.map === false) {
                return { ok: false, reason: 'forbidden_map' };
            }
            if (!isClean && !isAdmin && !window.canCurrentUserViewCsMap?.()) {
                return { ok: false, reason: 'forbidden_cs_map' };
            }
            if (!navigator.onLine || !currentUser || !db || typeof runTransaction !== 'function') {
                return { ok: false, reason: 'offline_or_not_ready' };
            }

            const docKey = isClean ? 'clean_member_schedules' : 'member_schedules';
            const ref = cfgDoc(docKey);
            const toMins = (t) => {
                const m = String(t || '').trim().match(/^(\d{1,2}):(\d{1,2})$/);
                if (!m) return -1;
                return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
            };
            const toHHMM = (mins) => {
                const safe = ((Math.round(mins) % 1440) + 1440) % 1440;
                return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
            };

            const nowTs = Date.now();
            const todayStr = getNowInputStrs().date;
            // 僅採用經驗證的雲端裝置身分，不信任可隨意竄改的全域變數
            const actorName = String(window.getCurrentVerifiedUser?.() || '').trim();
            const touchedCellKeys = cellPatches.map(p => `${p.dateStr}_${p.locId}_${p.start}_${p.end}`);

            try {
                const txResult = await runTransaction(db, async (tx) => {
                    const snap = await tx.get(ref);
                    const fallbackMulti = isClean ? (cleanMultiDaySchedules || {}) : (csMultiDaySchedules || {});
                    const hasRemoteMulti = snap.exists() && snap.data()?.multiDay && typeof snap.data().multiDay === 'object';
                    const sourceMulti = hasRemoteMulti ? snap.data().multiDay : fallbackMulti;
                    // 僅淺拷貝頂層日期映射，只針對受影響日期克隆陣列，避免每格編輯深拷貝整份 90 天資料
                    const multiDay = { ...sourceMulti };
                    const clonedDates = new Set();
                    const ensureDayCloned = (dStr) => {
                        if (clonedDates.has(dStr)) return;
                        clonedDates.add(dStr);
                        const orig = multiDay[dStr];
                        multiDay[dStr] = Array.isArray(orig) ? orig.map(item => (item && typeof item === 'object' ? { ...item } : item)) : [];
                    };

                    const touchedDates = new Set();
                    cellPatches.forEach(patch => {
                        const { dateStr, locId, start, end, names } = patch;
                        if (!dateStr || !locId || !start || !end) return;
                        const pS = toMins(start);
                        let pE = toMins(end);
                        if (pS < 0 || pE < 0) return;
                        if (pE <= pS) pE += 1440;
                        touchedDates.add(dateStr);
                        ensureDayCloned(dateStr);

                        const rawDay = Array.isArray(multiDay[dateStr]) ? multiDay[dateStr] : [];
                        const nextDay = [];
                        rawDay.forEach(s => {
                            if (!s || !s.name || !s.locationId || !s.start || !s.end) return;
                            if (s.locationId !== locId) {
                                nextDay.push(s);
                                return;
                            }
                            const sS = toMins(s.start);
                            let sE = toMins(s.end);
                            if (sS < 0 || sE < 0) return;
                            if (sE <= sS) sE += 1440;
                            if (sE <= pS || sS >= pE) {
                                nextDay.push(s);
                                return;
                            }
                            if (sS < pS) {
                                nextDay.push({ ...s, start: toHHMM(sS), end: toHHMM(pS) });
                            }
                            if (sE > pE) {
                                nextDay.push({ ...s, id: 'sch_sp_' + nowTs + '_' + Math.random().toString(36).slice(2, 6), start: toHHMM(pE), end: toHHMM(sE) });
                            }
                        });

                        const cleanNames = Array.from(new Set((Array.isArray(names) ? names : []).map(n => String(n || '').trim()).filter(Boolean)));
                        cleanNames.forEach(nm => {
                            nextDay.push({
                                id: 'sch_live_' + nowTs + '_' + Math.random().toString(36).slice(2, 6),
                                name: nm,
                                locationId: locId,
                                start: toHHMM(pS),
                                end: toHHMM(pE)
                            });
                        });

                        multiDay[dateStr] = nextDay;
                    });

                    // 重新合併受影響日期中同一崗位同一人員的相鄰連續時段
                    touchedDates.forEach(dStr => {
                        const dayArr = Array.isArray(multiDay[dStr]) ? multiDay[dStr] : [];
                        const groups = new Map();
                        dayArr.forEach(s => {
                            const k = `${s.locationId}||${s.name}`;
                            if (!groups.has(k)) groups.set(k, []);
                            groups.get(k).push(s);
                        });
                        const merged = [];
                        groups.forEach(list => {
                            list.sort((a, b) => toMins(a.start) - toMins(b.start));
                            let cur = null;
                            list.forEach(item => {
                                const iS = toMins(item.start);
                                let iE = toMins(item.end);
                                if (iE <= iS) iE += 1440;
                                if (!cur) {
                                    cur = { ...item, _sM: iS, _eM: iE };
                                } else if (cur._eM >= iS) {
                                    if (iE > cur._eM) {
                                        cur._eM = iE;
                                        cur.end = item.end;
                                    }
                                } else {
                                    const { _sM, _eM, ...cleanCur } = cur;
                                    merged.push(cleanCur);
                                    cur = { ...item, _sM: iS, _eM: iE };
                                }
                            });
                            if (cur) {
                                const { _sM, _eM, ...cleanCur } = cur;
                                merged.push(cleanCur);
                            }
                        });
                        multiDay[dStr] = merged;
                    });

                    const prunedDates = window.pruneDateMapInPlace(multiDay, CLOUD_HISTORY_KEEP_DAYS);
                    const todaySchedules = multiDay[todayStr] || [];
                    const lastCellEdit = {
                        clientId: window._schedCollabClientId,
                        actor: actorName,
                        cells: touchedCellKeys,
                        ts: nowTs
                    };
                    if (hasRemoteMulti && prunedDates.length === 0) {
                        // 局部點路徑寫入：僅上傳本次異動的日期欄位，不再重傳整份 90 天 multiDay
                        const updatePayload = {
                            date: todayStr,
                            lastCellEdit
                        };
                        if (touchedDates.has(todayStr) || snap.data()?.date !== todayStr) {
                            updatePayload.schedules = todaySchedules;
                        }
                        touchedDates.forEach(dStr => {
                            updatePayload[`multiDay.${dStr}`] = multiDay[dStr];
                        });
                        tx.update(ref, updatePayload);
                    } else {
                        tx.set(ref, {
                            schedules: todaySchedules,
                            multiDay,
                            date: todayStr,
                            lastCellEdit
                        }, { merge: true });
                    }
                    return { multiDay, todaySchedules, lastCellEdit };
                });

                window._lastCloudSyncAt = Date.now();
                if (isClean) {
                    cleanMultiDaySchedules = txResult.multiDay;
                    cleanSchedulesStore = txResult.todaySchedules;
                    safeSetLocal('work_cache_clean_multiday_schedules', cleanMultiDaySchedules);
                    safeSetLocal('work_cache_clean_schedules', cleanSchedulesStore);
                } else {
                    csMultiDaySchedules = txResult.multiDay;
                    csSchedulesStore = txResult.todaySchedules;
                    safeSetLocal('work_cache_cs_multiday_schedules', csMultiDaySchedules);
                    safeSetLocal('work_cache_member_schedules', csSchedulesStore);
                    window.scheduleCloudflareReminderSync?.(false);
                }
                window.syncActiveTodaySchedule?.();
                return { ok: true, ...txResult };
            } catch (err) {
                console.warn('[SchedCollab] 逐格即時交易同步失敗：', err);
                return { ok: false, reason: 'tx_error', error: err };
            }
        };

        // 企業微信換崗提醒：透過雲端原子交易搶佔發送名額（強制檢核提醒權限或管理員權限）
        window.claimWecomHandoverSendSlot = async (sentKey) => {
            if (!window.isAdminUnlocked?.() && !window.canCurrentUserUseSettingsMenu?.('wecomReminder')) {
                return { claimed: false, reason: 'forbidden' };
            }
            if (!sentKey || !db || !currentUser || typeof runTransaction !== 'function') {
                return { claimed: false, reason: 'not_ready' };
            }
            try {
                const sentRef = cfgDoc('wecom_handover_sent');
                const cfgRef = cfgDoc('wecom_notify_config');
                const result = await runTransaction(db, async (tx) => {
                    const sentSnap = await tx.get(sentRef);
                    const cfgSnap = await tx.get(cfgRef);
                    const remoteSent = sentSnap.exists() ? (sentSnap.data()?.sent || {}) : {};
                    if (remoteSent[sentKey]) {
                        return { claimed: false, alreadySent: true, sentAt: remoteSent[sentKey], remoteSent };
                    }
                    const nowTs = Date.now();
                    tx.set(sentRef, { sent: { [sentKey]: nowTs } }, { merge: true });
                    return {
                        claimed: true,
                        sentAt: nowTs,
                        remoteSent: { ...remoteSent, [sentKey]: nowTs },
                        remoteConfig: cfgSnap.exists() ? (cfgSnap.data()?.config || null) : null
                    };
                });
                if (result?.remoteSent && typeof result.remoteSent === 'object') {
                    window._wecomHandoverSentMap = { ...(window._wecomHandoverSentMap || {}), ...result.remoteSent };
                    safeSetLocal('work_cache_wecom_handover_sent', window._wecomHandoverSentMap);
                }
                if (result?.remoteConfig && typeof result.remoteConfig === 'object') {
                    safeSetLocal('work_cache_wecom_notify_config', result.remoteConfig);
                }
                return result;
            } catch (err) {
                console.warn('[WeCom] 雲端搶佔發送名額失敗，本次略過避免重複：', err);
                return { claimed: false, reason: 'tx_error' };
            }
        };
        window.releaseWecomHandoverSendSlot = async (sentKey) => {
            if (!window.isAdminUnlocked?.() && !window.canCurrentUserUseSettingsMenu?.('wecomReminder')) return false;
            if (!sentKey || !db || !currentUser || typeof updateDoc !== 'function') return false;
            try {
                if (window._wecomHandoverSentMap) delete window._wecomHandoverSentMap[sentKey];
                const localSent = getLocal('work_cache_wecom_handover_sent', {});
                if (localSent && localSent[sentKey]) {
                    delete localSent[sentKey];
                    safeSetLocal('work_cache_wecom_handover_sent', localSent);
                }
                await updateDoc(cfgDoc('wecom_handover_sent'), { [`sent.${sentKey}`]: deleteField() });
                return true;
            } catch (err) {
                console.warn('[WeCom] 解除發送鎖定失敗：', err);
                return false;
            }
        };
window.safeSetLocal = safeSetLocal;

        // === 管理員驗證（私有閉包狀態，禁止外部直接竄改到期時間或回呼，驗證以雲端為唯一基準） ===
        let _adminUnlockedUntil = 0;
        let _pendingAdminAuthCallback = null;
        let _cloudAdminAuthDoc = null;
        let _cloudAdminAuthExists = false;
        let _adminLockFailsMem = 0;
        let _adminLockedUntilMem = 0;
        let _adminLockStrikesMem = 0;

        const _closeAllAdminModalsAndDrafts = () => {
            ['adminAuthModal', 'userManageModal', 'userTabPermModal', 'deviceIdentityListModal',
             'tabVisibilityModal', 'userNameModal', 'resetOptionsModal', 'wecomFormatModal', 'dataBackupModal'].forEach(id => {
                const el = document.getElementById(id);
                if (!el) return;
                if (id === 'tabVisibilityModal' || id === 'userNameModal') {
                    el.classList.replace('flex', 'hidden');
                } else {
                    el.remove();
                }
            });
            document.getElementById('btnOpenDeviceIdentityList')?.remove();
            _pendingAdminAuthCallback = null;
            if (window._userManageState) {
                window._userManageState = {
                    showPasswords: false,
                    searchQuery: '',
                    drafts: {},
                    csMapPerms: {},
                    tabPerms: {},
                    guestTabVis: null
                };
            }
            window._editingTabPermTarget = null;
            window._editingTabPermDraft = null;
        };

        const _setCloudAdminAuthFromSnapshot = (exists, docData) => {
            _cloudAdminAuthExists = !!exists && !!(docData && docData.hash && docData.salt);
            _cloudAdminAuthDoc = _cloudAdminAuthExists
                ? { salt: String(docData.salt), hash: String(docData.hash), updatedAt: Number(docData.updatedAt) || 0 }
                : null;
            if (_cloudAdminAuthDoc) _adminAuthSave(_cloudAdminAuthDoc);
            window._adminAuthReady = true;
        };

        window.isAdminUnlocked = () => {
            if (_adminUnlockedUntil > 0 && Date.now() < _adminUnlockedUntil) return true;
            if (_adminUnlockedUntil > 0) {
                _adminUnlockedUntil = 0;
                _closeAllAdminModalsAndDrafts();
            }
            return false;
        };
        window._cancelAdminAuthModal = () => {
            _pendingAdminAuthCallback = null;
            document.getElementById('adminAuthModal')?.remove();
        };
        const _adminAuthLocal = () => {
            if (_cloudAdminAuthDoc) return _cloudAdminAuthDoc;
            try { return JSON.parse(localStorage.getItem('work_cache_admin_auth') || 'null'); } catch (e) { return null; }
        };
        const _adminAuthSave = (obj) => { try { localStorage.setItem('work_cache_admin_auth', JSON.stringify(obj)); } catch (e) { console.warn('管理員設定儲存失敗', e); } };
        window._adminAuthReady = false;
        const _timingSafeStrEqual = (a, b) => {
            const sa = String(a || '');
            const sb = String(b || '');
            const len = Math.max(sa.length, sb.length);
            let diff = sa.length ^ sb.length;
            for (let i = 0; i < len; i++) {
                diff |= (sa.charCodeAt(i) || 0) ^ (sb.charCodeAt(i) || 0);
            }
            return diff === 0 && sa.length > 0;
        };
        const _hashPwdLegacy = async (pwd, salt) => {
            const raw = salt + '::' + pwd;
            if (!window.crypto || !window.crypto.subtle) {
                throw new Error('目前環境不支援安全加密雜湊');
            }
            const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
            return 'sha256_' + Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
        };
        const _hashPwd = async (pwd, salt) => {
            if (!window.crypto || !window.crypto.subtle) {
                throw new Error('目前環境不支援安全加密雜湊');
            }
            const enc = new TextEncoder();
            const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(String(pwd || '')), 'PBKDF2', false, ['deriveBits']);
            const bits = await crypto.subtle.deriveBits(
                { name: 'PBKDF2', salt: enc.encode(String(salt || '') + '::work_pbkdf2_v2'), iterations: 100000, hash: 'SHA-256' },
                keyMaterial,
                256
            );
            return 'pbkdf2_100k_' + Array.from(new Uint8Array(bits)).map(b => b.toString(16).padStart(2, '0')).join('');
        };
        const _verifyPwd = async (pwd, salt, storedHash) => {
            if (!storedHash || !salt) return false;
            if (String(storedHash).startsWith('pbkdf2_100k_')) {
                return _timingSafeStrEqual(await _hashPwd(pwd, salt), storedHash);
            }
            if (String(storedHash).startsWith('sha256_')) {
                return _timingSafeStrEqual(await _hashPwdLegacy(pwd, salt), storedHash);
            }
            return false;
        };

        window.openAdminAuthModal = (options = {}) => {
            document.getElementById('adminAuthModal')?.remove();
            const cfg = _cloudAdminAuthDoc || _adminAuthLocal();
            // 安全防護：若雲端尚未完成同步且找不到設定，絕不因清除本機快取就允許進入初次密碼設定
            if (!window._adminAuthReady && !cfg) {
                window.showToast('需先連線並完成權限設定同步，才能驗證管理員密碼', true);
                return;
            }
            const canShowInitialSetup = !!(window._adminAuthReady && !_cloudAdminAuthExists && !cfg);
            const forcePrompt = !!options?.forcePrompt;
            if (!forcePrompt && window.isAdminUnlocked() && typeof options?.onSuccess === 'function') {
                options.onSuccess();
                return;
            }
            const titleText = options?.title ? String(options.title) : '管理員 / 專屬密碼登入';
            window._adminAuthModalForceAdminOnly = forcePrompt;
            _pendingAdminAuthCallback = typeof options?.onSuccess === 'function' ? options.onSuccess : null;

            const body = (!forcePrompt && window.isAdminUnlocked())
                ? `<p class="text-xs text-emerald-700 font-bold text-center mb-3">✅ 已解鎖（剩餘 ${Math.max(1, Math.ceil((_adminUnlockedUntil - Date.now()) / 60000))} 分鐘）</p>
                   <button type="button" onclick="window.lockAdminMode()" class="w-full py-2 bg-slate-800 text-white rounded-xl text-xs font-black">立即鎖定</button>`
                : !canShowInitialSetup
                ? `<div class="space-y-2.5">
                     <p class="text-[11px] font-bold text-slate-500 text-center">${forcePrompt ? '請輸入管理員密碼以繼續' : '輸入管理員密碼或個人專屬密碼'}</p>
                     <input type="password" id="adminPwdInput" autocomplete="current-password" placeholder="${forcePrompt ? '請輸入管理員密碼' : '管理員密碼 / 個人專屬密碼'}" onkeydown="if(event.key==='Enter'){event.preventDefault();window._adminLogin();}" class="w-full border border-slate-300 rounded-lg p-2 text-sm text-center focus:border-indigo-500 focus:outline-none">
                     <button type="button" onclick="window._adminLogin()" class="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black active:scale-95 transition-all">${forcePrompt ? '驗證並進入' : '驗證登入'}</button>
                   </div>`
                : `<div class="space-y-2">
                     <p class="text-[11px] text-slate-500 text-center">第一次使用：設定管理員密碼（至少 8 位）</p>
                     <input type="password" id="adminPwd1" autocomplete="new-password" placeholder="設定管理員密碼（至少 8 位）" class="w-full border border-slate-300 rounded-lg p-2 text-sm text-center focus:border-indigo-500 focus:outline-none">
                     <input type="password" id="adminPwd2" autocomplete="new-password" placeholder="再輸入一次" onkeydown="if(event.key==='Enter'){event.preventDefault();window._adminSetup();}" class="w-full border border-slate-300 rounded-lg p-2 text-sm text-center focus:border-indigo-500 focus:outline-none">
                     <button type="button" onclick="window._adminSetup()" class="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black active:scale-95 transition-all">設定並啟用</button>
                   </div>`;
            const html = `<div id="adminAuthModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[10480] flex items-center justify-center p-4" onclick="if(event.target===this){window._cancelAdminAuthModal();}"><div class="bg-white rounded-2xl p-4 w-full max-w-[320px] shadow-2xl animate-pop-in" onclick="event.stopPropagation()"><div class="flex items-center justify-between pb-2 mb-3 border-b border-slate-100"><h3 class="font-black text-sm text-slate-800">🔑 ${window.esc(titleText)}</h3><button type="button" onclick="window._cancelAdminAuthModal()" class="text-slate-400 hover:text-slate-600 p-1">✕</button></div>${body}</div></div>`;
            document.body.insertAdjacentHTML('beforeend', html);
            setTimeout(() => {
                (document.getElementById('adminPwdInput') || document.getElementById('adminPwd1'))?.focus();
            }, 30);
        };
        const _readAdminLockState = () => {
            let ls = { fails: 0, lockedUntil: 0, strikes: 0 };
            let ss = { fails: 0, lockedUntil: 0, strikes: 0 };
            try { const r = JSON.parse(localStorage.getItem('work_admin_login_lock') || 'null'); if (r && typeof r === 'object') ls = r; } catch (_) {}
            try { const r = JSON.parse(sessionStorage.getItem('work_admin_login_lock') || 'null'); if (r && typeof r === 'object') ss = r; } catch (_) {}
            return {
                fails: Math.max(_adminLockFailsMem, Number(ls.fails) || 0, Number(ss.fails) || 0),
                lockedUntil: Math.max(_adminLockedUntilMem, Number(ls.lockedUntil) || 0, Number(ss.lockedUntil) || 0),
                strikes: Math.max(_adminLockStrikesMem, Number(ls.strikes) || 0, Number(ss.strikes) || 0)
            };
        };
        const _saveAdminLockState = (fails, lockedUntil, strikes = 0) => {
            _adminLockFailsMem = fails;
            _adminLockedUntilMem = lockedUntil;
            _adminLockStrikesMem = strikes;
            const rec = JSON.stringify({ fails, lockedUntil, strikes });
            try { localStorage.setItem('work_admin_login_lock', rec); } catch (_) {}
            try { sessionStorage.setItem('work_admin_login_lock', rec); } catch (_) {}
        };
        const _genCryptoSalt = () => {
            if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
                const bytes = new Uint8Array(16);
                window.crypto.getRandomValues(bytes);
                return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
            }
            throw new Error('目前瀏覽器不支援安全隨機數產生器');
        };
        window._adminSetup = async () => {
            const p1 = document.getElementById('adminPwd1')?.value || '';
            const p2 = document.getElementById('adminPwd2')?.value || '';
            if (p1.length < 8) return window.showToast('管理員密碼至少需 8 位字元', true);
            if (p1 !== p2) return window.showToast('兩次輸入不一致', true);
            if (!navigator.onLine || !currentUser || !db || typeof runTransaction !== 'function') {
                return window.showToast('⚠️ 須在線上連線狀態才能初始化管理員密碼', true);
            }
            if (_cloudAdminAuthExists) {
                return window.showToast('⚠️ 雲端已設定過管理員密碼，禁止重複初始化', true);
            }
            const salt = _genCryptoSalt();
            const hash = await _hashPwd(p1, salt);
            const cfg = { salt, hash, updatedAt: Date.now() };
            try {
                // 透過雲端原子交易確認 admin_auth 確實不存在才允許建立，杜絕覆蓋既有的管理員密碼
                await runTransaction(db, async (tx) => {
                    const ref = cfgDoc('admin_auth');
                    const snap = await tx.get(ref);
                    if (snap.exists() && snap.data()?.hash) {
                        throw new Error('ADMIN_ALREADY_EXISTS');
                    }
                    tx.set(ref, cfg);
                });
            } catch (err) {
                if (String(err?.message || '').includes('ADMIN_ALREADY_EXISTS')) {
                    _cloudAdminAuthExists = true;
                    return window.showToast('⚠️ 雲端已存在管理員密碼，請重新整理後直接輸入密碼登入', true);
                }
                return window.showToast('⚠️ 無法同步管理員密碼至雲端，請連線後再試', true);
            }
            _setCloudAdminAuthFromSnapshot(true, cfg);
            _adminUnlockedUntil = Date.now() + 15 * 60 * 1000;
            const cb = _pendingAdminAuthCallback;
            _pendingAdminAuthCallback = null;
            document.getElementById('adminAuthModal')?.remove();
            window.showToast('✅ 管理員密碼已設定');
            window.applyUserTabVisibilityPolicy?.();
            if (typeof window.renderGalleryLogs === 'function') window.renderGalleryLogs();
            // 安全防護：不將明文管理員密碼傳遞給外部回呼函式
            if (typeof cb === 'function') cb();
        };
        window._adminLogin = async () => {
            const now = Date.now();
            const lockSt = _readAdminLockState();
            if (lockSt.lockedUntil && now < lockSt.lockedUntil) {
                const waitSec = Math.ceil((lockSt.lockedUntil - now) / 1000);
                return window.showToast(`⚠️ 密碼錯誤次數過多，請 ${waitSec} 秒後再試`, true);
            }
            // 安全防護：在線時一律直接向雲端讀取最新 admin_auth 驗證，絕不輕信可被本機竄改的 localStorage
            let cfg = _cloudAdminAuthDoc;
            let verifiedFromCloud = false;
            if (navigator.onLine && currentUser && db && typeof getDoc === 'function') {
                try {
                    const snap = await getDoc(cfgDoc('admin_auth'));
                    if (snap.exists() && snap.data()?.hash && snap.data()?.salt) {
                        const d = snap.data();
                        _setCloudAdminAuthFromSnapshot(true, d);
                        cfg = _cloudAdminAuthDoc;
                        verifiedFromCloud = true;
                    } else {
                        _setCloudAdminAuthFromSnapshot(false, null);
                        return window.showToast('⚠️ 雲端尚未初始化管理員密碼', true);
                    }
                } catch (e) {
                    console.warn('即時讀取雲端管理員設定失敗，暫用記憶體備份:', e);
                }
            }
            if (!cfg) cfg = _adminAuthLocal();
            const pwd = document.getElementById('adminPwdInput')?.value || '';
            if (!pwd.trim()) return window.showToast('請輸入密碼', true);
            if (!cfg || !cfg.hash || !cfg.salt) return window.showToast('⚠️ 無法取得管理員設定，請連線後重試', true);
            const matched = await _verifyPwd(pwd, cfg.salt, cfg.hash);
            if (!matched) {
                // 若非強制管理員驗證，比對「用戶管理」中的個人專屬密碼：命中後直接登入該員工並綁定此裝置
                if (!window._adminAuthModalForceAdminOnly) {
                    let accessCfg = window.getUserAccessConfig ? window.getUserAccessConfig() : null;
                    if (navigator.onLine && currentUser && db && typeof getDoc === 'function') {
                        try {
                            const accSnap = await getDoc(cfgDoc('user_access_passwords'));
                            if (accSnap.exists() && accSnap.data()?.users) {
                                accessCfg = {
                                    gateEnabled: !!accSnap.data().gateEnabled,
                                    users: accSnap.data().users || {},
                                    allowedDevices: accSnap.data().allowedDevices || {},
                                    guestTabVisibility: accSnap.data().guestTabVisibility || null,
                                    updatedAt: Number(accSnap.data().updatedAt) || 0
                                };
                                safeSetLocal('work_cache_user_access_passwords', accessCfg);
                            }
                        } catch (accErr) {
                            console.warn('讀取雲端專屬密碼設定失敗，改用本機快取:', accErr);
                        }
                    }
                    const usersObj = (accessCfg && accessCfg.users && typeof accessCfg.users === 'object') ? accessCfg.users : {};
                    let matchedStaffName = '';
                    for (const [staffName, uInfo] of Object.entries(usersObj)) {
                        if (!staffName || !uInfo || typeof uInfo !== 'object') continue;
                        if (uInfo.salt && uInfo.pwdHash) {
                            const okStaff = await _verifyPwd(pwd, uInfo.salt, uInfo.pwdHash);
                            if (okStaff) { matchedStaffName = staffName; break; }
                        } else if (uInfo.password && String(uInfo.password).trim() === pwd.trim()) {
                            matchedStaffName = staffName;
                            break;
                        }
                    }
                    if (matchedStaffName) {
                        _saveAdminLockState(0, 0, 0);
                        _adminUnlockedUntil = 0;
                        const palette = ['#2563eb', '#059669', '#d97706', '#dc2626', '#7c3aed', '#0891b2', '#db2777', '#4f46e5'];
                        const prevCloudMap = window._latestCloudDevicesMap || {};
                        const existingEntry = prevCloudMap[window.deviceHwKey] || prevCloudMap[window.clientDeviceId] || null;
                        const boundColor = (existingEntry && existingEntry.color && /^#[0-9a-fA-F]{3,8}$/.test(existingEntry.color))
                            ? existingEntry.color
                            : palette[Math.abs(matchedStaffName.split('').reduce((a, c) => a + c.charCodeAt(0), 0)) % palette.length];
                        const nowBindTs = Date.now();
                        const bindPayload = {
                            name: matchedStaffName,
                            color: boundColor,
                            hwKey: window.deviceHwKey || window.clientDeviceId || '',
                            deviceId: window.clientDeviceId || '',
                            uid: currentUser?.uid || '',
                            updatedAt: nowBindTs,
                            lastSeenAt: nowBindTs,
                            boundByPwdAt: nowBindTs
                        };
                        const devPatch = {};
                        if (window.deviceHwKey) devPatch[window.deviceHwKey] = bindPayload;
                        if (window.clientDeviceId) devPatch[window.clientDeviceId] = bindPayload;
                        if (currentUser?.uid) devPatch[currentUser.uid] = bindPayload;

                        window._latestCloudDevicesMap = { ...prevCloudMap, ...devPatch };
                        window._devicesCloudLoaded = true;
                        _applyIdentityInternal(matchedStaffName, boundColor, null, { _fromCloudClaim: true });
                        if (db && currentUser && Object.keys(devPatch).length > 0) {
                            setDoc(cfgDoc('device_identities'), { devices: devPatch }, { merge: true }).catch(err => {
                                console.warn('寫入裝置身分綁定失敗:', err);
                            });
                        }
                        document.getElementById('adminAuthModal')?.remove();
                        _pendingAdminAuthCallback = null;
                        window.applyCsMapAccessPolicy?.();
                        window.applyUserTabVisibilityPolicy?.();
                        window.updateHeaderUserNameUI?.();
                        window.writeGalleryLog?.('專屬密碼登入', matchedStaffName, '已綁定目前裝置');
                        return window.showToast(`✅ 已登入「${matchedStaffName}」並綁定此裝置，下次開啟將自動載入權限`);
                    }
                }
                const nextFails = lockSt.fails + 1;
                if (nextFails >= 5) {
                    const nextStrikes = Math.min(3, (lockSt.strikes || 0) + 1);
                    const lockSec = nextStrikes === 1 ? 60 : (nextStrikes === 2 ? 180 : 600);
                    _saveAdminLockState(0, Date.now() + lockSec * 1000, nextStrikes);
                    return window.showToast(`⚠️ 連續錯誤 5 次，已暫時鎖定 ${lockSec} 秒`, true);
                }
                _saveAdminLockState(nextFails, 0, lockSt.strikes || 0);
                return window.showToast(`密碼不正確（剩餘 ${5 - nextFails} 次機會）`, true);
            }
            // 僅當憑證直接來自雲端驗證通過時，才以原子交易將舊版單次雜湊升級為 PBKDF2（防止本機偽造覆寫雲端）
            if (verifiedFromCloud && !String(cfg.hash || '').startsWith('pbkdf2_100k_') && typeof runTransaction === 'function') {
                try {
                    const newSalt = _genCryptoSalt();
                    const newHash = await _hashPwd(pwd, newSalt);
                    const upgraded = { salt: newSalt, hash: newHash, updatedAt: Date.now() };
                    await runTransaction(db, async (tx) => {
                        const ref = cfgDoc('admin_auth');
                        const snap = await tx.get(ref);
                        if (snap.exists() && snap.data()?.hash === cfg.hash) {
                            tx.set(ref, upgraded);
                        }
                    });
                    _setCloudAdminAuthFromSnapshot(true, upgraded);
                } catch (_) {}
            }
            _saveAdminLockState(0, 0, 0);
            _adminUnlockedUntil = Date.now() + 15 * 60 * 1000;
            const cb = _pendingAdminAuthCallback;
            _pendingAdminAuthCallback = null;
            document.getElementById('adminAuthModal')?.remove();
            window.showToast(typeof cb === 'function' ? '✅ 驗證通過' : '✅ 已解鎖（15 分鐘）');
            window.applyUserTabVisibilityPolicy?.();
            if (typeof window.renderGalleryLogs === 'function') window.renderGalleryLogs();
            if (typeof cb === 'function') cb(pwd);
        };
        window.lockAdminMode = () => {
            _adminUnlockedUntil = 0;
            _closeAllAdminModalsAndDrafts();
            window.applyUserTabVisibilityPolicy?.();
            window.applyCsMapAccessPolicy?.();
            window.showToast('🔒 已鎖定管理員模式');
            if (typeof window.renderGalleryLogs === 'function') window.renderGalleryLogs();
        };

        // === 用戶管理（僅存高疊代加鹽雜湊，全面移除可逆編碼與明文欄位讀取） ===
        window.getUserAccessConfig = () => {
            const saved = getLocal('work_cache_user_access_passwords', null);
            const rawUsers = (saved && typeof saved.users === 'object' && saved.users) ? saved.users : {};
            const users = {};
            Object.keys(rawUsers).forEach(name => {
                const entry = rawUsers[name];
                if (!name || !entry || typeof entry !== 'object') return;
                const hasHash = !!(entry.pwdHash && entry.salt);
                const hasTabVis = !!(entry.tabVisibility && typeof entry.tabVisibility === 'object');
                const hasCsMapProp = Object.prototype.hasOwnProperty.call(entry, 'canViewCsMap');
                if (hasHash || hasCsMapProp || hasTabVis) {
                    users[name] = {
                        password: '',
                        hasPassword: hasHash,
                        salt: entry.salt || '',
                        pwdHash: entry.pwdHash || '',
                        canViewCsMap: !!entry.canViewCsMap,
                        hasExplicitCsMap: hasCsMapProp,
                        tabVisibility: hasTabVis ? { ...entry.tabVisibility } : null,
                        updatedAt: Number(entry.updatedAt) || 0
                    };
                }
            });
            const rawAllowedDevices = (saved && typeof saved.allowedDevices === 'object' && saved.allowedDevices) ? saved.allowedDevices : {};
            const allowedDevices = {};
            Object.keys(rawAllowedDevices).forEach(dk => {
                const v = rawAllowedDevices[dk];
                if (v === true || (v && typeof v === 'object' && v.allowed)) {
                    allowedDevices[dk] = {
                        allowed: true,
                        label: (v && typeof v === 'object' && v.label) ? String(v.label) : '',
                        updatedAt: Number(v?.updatedAt) || 0
                    };
                }
            });
            const guestTabVisibility = (saved && typeof saved.guestTabVisibility === 'object' && saved.guestTabVisibility)
                ? { ...saved.guestTabVisibility }
                : null;
            return {
                gateEnabled: false,
                users,
                allowedDevices,
                guestTabVisibility,
                updatedAt: Number(saved?.updatedAt) || 0
            };
        };

        window.saveUserAccessConfig = async (nextUsersMap, nextCsMapPerms = {}, nextAllowedDevices = null, nextTabPerms = null, nextGuestTabVis = undefined) => {
            if (!window.isAdminUnlocked?.()) {
                window.showToast?.('🔒 需先通過管理員驗證才能修改用戶權限設定', true);
                return { payload: null, synced: false };
            }
            const cleaned = {};
            const nowTs = Date.now();
            const curSaved = getLocal('work_cache_user_access_passwords', null);
            const prevUsers = (curSaved && typeof curSaved.users === 'object' && curSaved.users) ? curSaved.users : {};
            const allNames = new Set([
                ...Object.keys(nextUsersMap || {}),
                ...Object.keys(nextCsMapPerms || {}),
                ...Object.keys(nextTabPerms || {})
            ]);
            for (const name of allNames) {
                const rawDraft = String((nextUsersMap || {})[name] || '').trim();
                const hasCsMapKey = nextCsMapPerms && Object.prototype.hasOwnProperty.call(nextCsMapPerms, name);
                const canViewCsMap = hasCsMapKey ? !!nextCsMapPerms[name] : !!prevUsers[name]?.canViewCsMap;
                const prevEntry = prevUsers[name] || null;
                const tabVisibility = (nextTabPerms && Object.prototype.hasOwnProperty.call(nextTabPerms, name))
                    ? (nextTabPerms[name] && typeof nextTabPerms[name] === 'object' ? { ...nextTabPerms[name] } : null)
                    : (prevEntry?.tabVisibility && typeof prevEntry.tabVisibility === 'object' ? { ...prevEntry.tabVisibility } : null);
                if (rawDraft === '__CLEAR__') {
                    if (canViewCsMap || tabVisibility || hasCsMapKey) cleaned[name] = { salt: '', pwdHash: '', canViewCsMap, tabVisibility, updatedAt: nowTs };
                    continue;
                }
                if (name && rawDraft) {
                    // 安全強化：保留完整 128-bit 隨機鹽值，雜湊失敗立即中止寫入絕不存空雜湊
                    let salt = '';
                    let pwdHash = '';
                    try {
                        salt = _genCryptoSalt();
                        pwdHash = await _hashPwd(rawDraft, salt);
                    } catch (e) {
                        console.error('密碼加密雜湊失敗，已中止儲存：', e);
                        window.showToast?.('⚠️ 瀏覽器不支援安全加密雜湊，已取消儲存以防密碼受損', true);
                        return { payload: null, synced: false };
                    }
                    if (!pwdHash) {
                        window.showToast?.('⚠️ 密碼雜湊產生異常，已取消儲存', true);
                        return { payload: null, synced: false };
                    }
                    cleaned[name] = { salt, pwdHash, canViewCsMap, tabVisibility, updatedAt: nowTs };
                } else if (name && prevEntry && (prevEntry.pwdHash || canViewCsMap || tabVisibility || hasCsMapKey)) {
                    cleaned[name] = {
                        salt: prevEntry.salt || '',
                        pwdHash: prevEntry.pwdHash || '',
                        canViewCsMap,
                        tabVisibility,
                        updatedAt: nowTs
                    };
                } else if (name && (canViewCsMap || tabVisibility || hasCsMapKey)) {
                    cleaned[name] = { salt: '', pwdHash: '', canViewCsMap, tabVisibility, updatedAt: nowTs };
                }
            }
            const allowedDevices = (nextAllowedDevices && typeof nextAllowedDevices === 'object')
                ? nextAllowedDevices
                : ((curSaved && typeof curSaved.allowedDevices === 'object' && curSaved.allowedDevices) ? curSaved.allowedDevices : {});
            const guestTabVisibility = nextGuestTabVis !== undefined
                ? (nextGuestTabVis && typeof nextGuestTabVis === 'object' ? { ...nextGuestTabVis } : null)
                : ((curSaved && typeof curSaved.guestTabVisibility === 'object' && curSaved.guestTabVisibility) ? { ...curSaved.guestTabVisibility } : null);
            const payload = {
                gateEnabled: false,
                users: cleaned,
                allowedDevices,
                guestTabVisibility,
                updatedAt: nowTs
            };
            const synced = await syncConfig('user_access_passwords', payload, false);
            if (synced) {
                safeSetLocal('work_cache_user_access_passwords', payload);
            }
            return { payload, synced };
        };

        window.toggleDeviceCsMapAccess = async (keysCsv, label = '') => {
            if (!window.isAdminUnlocked?.()) {
                window.showToast('🔒 需先通過管理員驗證才能調整設備權限', true);
                return;
            }
            const baseKeys = String(keysCsv || '').split(',').map(s => s.trim()).filter(Boolean);
            if (!baseKeys.length) return;
            // 一併收集所有關聯次要裝置鍵（hwKey / deviceId / uid），確保撤銷授權無殘留
            const expandedKeys = new Set(baseKeys);
            const devMap = window._latestCloudDevicesMap || {};
            Object.entries(devMap).forEach(([k, v]) => {
                if (!v || typeof v !== 'object') return;
                if (expandedKeys.has(k) || (v.hwKey && expandedKeys.has(v.hwKey)) || (v.deviceId && expandedKeys.has(v.deviceId)) || (v.uid && expandedKeys.has(v.uid))) {
                    expandedKeys.add(k);
                    if (v.hwKey) expandedKeys.add(v.hwKey);
                    if (v.deviceId) expandedKeys.add(v.deviceId);
                    if (v.uid) expandedKeys.add(v.uid);
                }
            });
            const keys = Array.from(expandedKeys);
            const curSaved = getLocal('work_cache_user_access_passwords', null) || {};
            const nextAllowed = { ...((curSaved && typeof curSaved.allowedDevices === 'object' && curSaved.allowedDevices) ? curSaved.allowedDevices : {}) };
            const isCurrentlyAllowed = keys.some(k => !!nextAllowed[k]?.allowed);
            const nowTs = Date.now();
            if (isCurrentlyAllowed) {
                keys.forEach(k => { delete nextAllowed[k]; });
            } else {
                baseKeys.forEach(k => { nextAllowed[k] = { allowed: true, label: String(label || ''), updatedAt: nowTs }; });
            }
            const payload = {
                gateEnabled: !!curSaved.gateEnabled,
                users: (curSaved.users && typeof curSaved.users === 'object') ? curSaved.users : {},
                allowedDevices: nextAllowed,
                guestTabVisibility: (curSaved.guestTabVisibility && typeof curSaved.guestTabVisibility === 'object') ? curSaved.guestTabVisibility : null,
                updatedAt: nowTs
            };
            safeSetLocal('work_cache_user_access_passwords', payload);
            const synced = await syncConfig('user_access_passwords', payload, false);
            window.applyCsMapAccessPolicy?.();
            window.renderDeviceIdentityListModal?.();
            const nameTag = label ? `「${label}」` : '此設備';
            window.showToast(isCurrentlyAllowed
                ? `🔒 已取消 ${nameTag} 的客服地圖與排班權限${synced ? '' : '（雲端未同步）'}`
                : `✅ 已授權 ${nameTag} 使用客服地圖與排班${synced ? '' : '（雲端未同步）'}`);
        };

        // 安全防護：移出可偽造的 deviceStorageQuotaTag，且於指紋尚未即時核實前不以未驗快取授權
        window.getCurrentDeviceKeys = () => {
            const keys = [];
            if (window._hwSigVerified && window.deviceHwKey) keys.push(String(window.deviceHwKey));
            if (window._hwSigVerified && window.clientDeviceId) keys.push(String(window.clientDeviceId));
            if (currentUser?.uid) keys.push(String(currentUser.uid));
            return Array.from(new Set(keys.filter(Boolean)));
        };

        window._devicesCloudLoaded = false;
        window.getCurrentVerifiedUser = () => {
            if (window._pwdVerifiedUser && String(window._pwdVerifiedUser).trim()) {
                return String(window._pwdVerifiedUser).trim();
            }
            try {
                const savedPwdUser = String(localStorage.getItem('work_pwd_verified_user') || '').trim();
                if (savedPwdUser) {
                    window._pwdVerifiedUser = savedPwdUser;
                    return savedPwdUser;
                }
            } catch (_) {}
            const devKeys = window.getCurrentDeviceKeys();
            const cloudMap = window._latestCloudDevicesMap || {};
            const cloudCandidates = devKeys.map(k => cloudMap[k]).filter(c => c && typeof c === 'object' && c.name);
            if (cloudCandidates.length > 0) {
                cloudCandidates.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
                const cloudName = String(cloudCandidates[0].name || '').trim();
                if (cloudName && !/^成員_\d{3}$/.test(cloudName)) return cloudName;
                return '';
            }
            // 安全防護：在線且雲端設備名單已載入時，絕不退回信任未簽章的本機 sysUserName（防止竄改 localStorage/Cookie 冒名）
            if (window._devicesCloudLoaded || navigator.onLine) {
                return '';
            }
            const name = String(typeof sysUserName !== 'undefined' ? sysUserName : '').trim();
            if (!name || /^成員_\d{3}$/.test(name)) return '';
            return name;
        };

        window._userAccessCloudLoaded = false;

        window.canCurrentUserViewCsMap = () => {
            const cfg = window.getUserAccessConfig();
            const name = window.getCurrentVerifiedUser();
            if (name) {
                const userEntry = cfg.users?.[name];
                if (userEntry) {
                    if (userEntry.tabVisibility && typeof userEntry.tabVisibility === 'object') {
                        return userEntry.tabVisibility.map === true && !!userEntry.canViewCsMap;
                    }
                    // 修正優先序漏洞：若此用戶已明確建立紀錄（即使 tabVisibility 為 null），以該用戶自身 canViewCsMap 為準，不再退回訪客開放
                    if (userEntry.hasExplicitCsMap) {
                        return !!userEntry.canViewCsMap;
                    }
                    if (userEntry.canViewCsMap) return true;
                }
            }
            if (window.isAdminUnlocked?.()) return true;
            if (name) {
                return !!(cfg.guestTabVisibility && cfg.guestTabVisibility.map === true && cfg.guestTabVisibility._csMap);
            }
            if (cfg.guestTabVisibility && typeof cfg.guestTabVisibility === 'object') {
                return cfg.guestTabVisibility.map === true && !!cfg.guestTabVisibility._csMap;
            }
            const devKeys = window.getCurrentDeviceKeys();
            if (cfg.allowedDevices && devKeys.some(k => !!cfg.allowedDevices[k]?.allowed)) {
                return true;
            }
            return false;
        };

        const SETTINGS_MENU_PERM_ITEMS = [
            { key: 'meetingReport', name: '開會記錄' },
            { key: 'logs', name: '操作日誌' },
            { key: 'cleanerFlow', name: '清潔員流程' },
            { key: 'attendance', name: '打卡出勤計算' },
            { key: 'userManage', name: '用戶管理' },
            { key: 'wecomReminder', name: '提醒設定' },
            { key: 'tabVisibility', name: '調整分頁顯示' },
            { key: 'clickSound', name: '按鍵音效' },
            { key: 'dataBackup', name: '資料備份與還原' }
        ];
        const _SENSITIVE_SETTINGS_MENUS = new Set(['meetingReport', 'logs', 'cleanerFlow', 'attendance', 'userManage', 'wecomReminder', 'tabVisibility', 'dataBackup']);

        const _purgeRevokedLocalSensitiveCaches = (eff, allowCsMap) => {
            const isAdmin = !!window.isAdminUnlocked?.();
            if (isAdmin) return;
            try {
                if (!eff || eff.menu_meetingReport !== true) {
                    const idx = getLocal('market_reports_index', []);
                    if (Array.isArray(idx) && idx.length) {
                        idx.forEach(k => { try { localStorage.removeItem('market_report_' + k); } catch (_) {} });
                        localStorage.removeItem('market_reports_index');
                    }
                }
                if (!eff || eff.menu_wecomReminder !== true) {
                    localStorage.removeItem('work_cache_wecom_notify_config');
                }
                if (!allowCsMap) {
                    localStorage.removeItem('work_cache_cs_multiday_schedules');
                    localStorage.removeItem('work_cache_member_schedules');
                    localStorage.removeItem('work_cache_cs_weekly_roster');
                }
            } catch (_) {}
        };

        window.getEffectiveTabVisibilityForCurrentUser = () => {
            const allKeys = (typeof defaultTabOrder !== 'undefined' && Array.isArray(defaultTabOrder)) ? defaultTabOrder : [];
            const closedAll = {};
            allKeys.forEach(k => { closedAll[k] = false; });
            SETTINGS_MENU_PERM_ITEMS.forEach(m => { closedAll[`menu_${m.key}`] = (m.key === 'clickSound'); });

            const base = (typeof defaultTabVisibility === 'object' && defaultTabVisibility) ? { ...defaultTabVisibility } : {};
            const globalVis = (typeof tabVisibilityState === 'object' && tabVisibilityState) ? tabVisibilityState : {};
            const rawSaved = getLocal('work_cache_user_access_passwords', null);
            const cfg = window.getUserAccessConfig ? window.getUserAccessConfig() : {};
            const curName = window.getCurrentVerifiedUser ? window.getCurrentVerifiedUser() : '';
            const isAdmin = !!window.isAdminUnlocked?.();

            // 預設拒絕（Fail-Closed）：權限尚未從雲端載入且無有效快取時（包含離線），鎖定全部敏感分頁與管理選單（已解鎖管理員除外）
            if (!isAdmin && !rawSaved && !window._userAccessCloudLoaded) {
                return { ...closedAll };
            }

            const buildFromPolicy = (policyObj) => {
                const out = { ...closedAll };
                allKeys.forEach(k => { out[k] = policyObj[k] === true; });
                SETTINGS_MENU_PERM_ITEMS.forEach(m => {
                    const mk = `menu_${m.key}`;
                    out[mk] = _SENSITIVE_SETTINGS_MENUS.has(m.key) ? (policyObj[mk] === true) : (policyObj[mk] !== false);
                });
                if (Object.prototype.hasOwnProperty.call(policyObj, '_csMap')) out._csMap = !!policyObj._csMap;
                // 管理員解鎖時保留「用戶管理」入口避免自鎖，但主分頁仍嚴格照個人設定顯示
                if (isAdmin) out.menu_userManage = true;
                return out;
            };

            if (curName && cfg.users?.[curName]?.tabVisibility && typeof cfg.users[curName].tabVisibility === 'object') {
                return buildFromPolicy(cfg.users[curName].tabVisibility);
            }
            if (isAdmin) {
                const fullAdmin = {};
                allKeys.forEach(k => { fullAdmin[k] = true; });
                SETTINGS_MENU_PERM_ITEMS.forEach(m => { fullAdmin[`menu_${m.key}`] = true; });
                return fullAdmin;
            }
            if (cfg.guestTabVisibility && typeof cfg.guestTabVisibility === 'object') {
                return buildFromPolicy(cfg.guestTabVisibility);
            }

            // 雲端已載入但尚未於用戶管理設定任何訪客規則時：主分頁依全站設定，敏感設定選單一律預設關閉（須先解鎖管理員）
            const fallbackOut = { ...closedAll };
            allKeys.forEach(k => { fallbackOut[k] = (globalVis[k] !== undefined ? globalVis[k] : base[k]) === true; });
            return fallbackOut;
        };

        window.canCurrentUserUseSettingsMenu = (menuKey) => {
            if (!menuKey) return false;
            if (window.isAdminUnlocked?.()) return true;
            const eff = window.getEffectiveTabVisibilityForCurrentUser ? window.getEffectiveTabVisibilityForCurrentUser() : null;
            if (!eff) return false;
            if (_SENSITIVE_SETTINGS_MENUS.has(menuKey)) {
                return eff[`menu_${menuKey}`] === true;
            }
            return eff[`menu_${menuKey}`] !== false;
        };

        window.applyUserTabVisibilityPolicy = () => {
            if (typeof tabOrderList === 'undefined' || typeof tabMetadataMap === 'undefined') return;
            const eff = window.getEffectiveTabVisibilityForCurrentUser();
            const isAdmin = !!window.isAdminUnlocked?.();
            const sig = (isAdmin ? 'A|' : 'U|') + tabOrderList.map(k => `${k}:${eff[k] === true ? '1' : '0'}`).join('|');
            if (window._lastAppliedUserTabVisSig !== sig) {
                window._lastAppliedUserTabVisSig = sig;
                if (typeof window.applyTabVisibility === 'function') window.applyTabVisibility();
            }
            const dropdown = document.getElementById('settingsDropdown');
            if (dropdown) {
                dropdown.querySelectorAll('[data-settings-item]').forEach(btn => {
                    const key = btn.getAttribute('data-settings-item');
                    const allow = window.canCurrentUserUseSettingsMenu(key);
                    btn.classList.toggle('hidden', !allow);
                    btn.classList.toggle('flex', allow);
                    btn.style.display = allow ? '' : 'none';
                });
        // 恢復連點 3 下設定齒輪鍵叫出管理員／專屬密碼登入視窗；未解鎖時不於選單顯示「管理員登入」按鈕
                let adminEntryBtn = document.getElementById('settingsAdminAuthEntryBtn');
                if (isAdmin) {
                    if (!adminEntryBtn) {
                        adminEntryBtn = document.createElement('button');
                        adminEntryBtn.id = 'settingsAdminAuthEntryBtn';
                        adminEntryBtn.type = 'button';
                        adminEntryBtn.onclick = () => {
                            $('settingsDropdown')?.classList.add('hidden');
                            window.openAdminAuthModal?.({ title: '管理員狀態' });
                        };
                        dropdown.appendChild(adminEntryBtn);
                    }
                    adminEntryBtn.className = 'w-full px-3 py-2 text-left text-xs font-black flex items-center gap-2 rounded-xl transition-colors border-t border-slate-100 mt-1 pt-2 text-emerald-700 hover:bg-emerald-50';
                    adminEntryBtn.innerHTML = '<i data-lucide="shield-check" class="w-3.5 h-3.5 text-emerald-600 shrink-0"></i><span>管理員已解鎖（點擊鎖定）</span>';
                    if (window.lucide) lucide.createIcons({ root: adminEntryBtn });
                } else if (adminEntryBtn) {
                    adminEntryBtn.remove();
                }

                // 自動隱藏多餘分隔線（上方或下方無可見按鈕時隱藏）
                const children = Array.from(dropdown.children).filter(el => el.id !== 'settingsIdentityStatus' && el.id !== 'settingsAdminAuthEntryBtn' && el.tagName !== 'INPUT');
                let seenVisibleBefore = false;
                children.forEach((el, idx) => {
                    if (el.hasAttribute('data-settings-divider')) {
                        const hasVisibleAfter = children.slice(idx + 1).some(nxt => nxt.hasAttribute('data-settings-item') && nxt.style.display !== 'none');
                        const showDiv = seenVisibleBefore && hasVisibleAfter;
                        el.classList.toggle('hidden', !showDiv);
                        el.style.display = showDiv ? '' : 'none';
                        if (showDiv) seenVisibleBefore = false;
                    } else if (el.hasAttribute('data-settings-item') && el.style.display !== 'none') {
                        seenVisibleBefore = true;
                    }
                });
            }
            const curTab = localStorage.getItem('activeTab') || 'gallery';
            const hasVisibleMainPage = !!document.querySelector('main:not(.hidden)');
            if (eff[curTab] !== true) {
                const firstVisible = tabOrderList.find(k => tabMetadataMap[k] && eff[k] === true);
                if (typeof window.switchTab === 'function') {
                    window.switchTab(firstVisible || '__NO_ACCESS__');
                }
            } else if (!hasVisibleMainPage && typeof window.switchTab === 'function') {
                window.switchTab(curTab);
            }
            if (window._userAccessCloudLoaded && window._devicesCloudLoaded) {
                _purgeRevokedLocalSensitiveCaches(eff, window.canCurrentUserViewCsMap?.());
            }
            if (window._userAccessCloudLoaded && window._syncQueue?.length > 0 && navigator.onLine) {
                window._flushSyncQueue?.();
            }
            // 若啟動初期因權限未就緒導致待傳相片佇列被略過，權限開放為 gallery=true 後立即補啟上傳
            if (eff.gallery === true && navigator.onLine && (window._uploadQueue || []).some(q => q && !q._uploadFailed) && !window.isUploading) {
                window.resumeBatchUploadQueue?.();
            }
        };

        window.updateHeaderUserNameUI = () => {
            const nameEl = document.getElementById('headerUserNameText');
            const dotEl = document.getElementById('headerUserColorDot');
            const badgeEl = document.getElementById('headerUserNameBadge');
            if (!nameEl) return;
            const verified = typeof window.getCurrentVerifiedUser === 'function' ? window.getCurrentVerifiedUser() : '';
            const displayName = (verified || '訪客').trim();
            const color = (typeof sysUserColor !== 'undefined' && /^#[0-9a-fA-F]{3,8}$/.test(String(sysUserColor))) ? sysUserColor : '#38bdf8';
            nameEl.textContent = displayName;
            if (dotEl) dotEl.style.backgroundColor = color;
            if (badgeEl) {
                badgeEl.title = `目前使用者：${displayName}（點擊輸入專屬密碼識別）`;
                badgeEl.classList.add('cursor-pointer');
                badgeEl.onclick = () => window.openUserPwdIdentifyModal?.();
            }
        };

        window.applyCsMapAccessPolicy = () => {
            window.updateHeaderUserNameUI?.();
            const allowed = window.canCurrentUserViewCsMap();
            const roleBtn = document.getElementById('mapRoleToggleBtn');
            if (roleBtn) roleBtn.classList.toggle('hidden', !allowed);
            const cleanLayer = document.getElementById('mapCleanLayer');
            if (cleanLayer) cleanLayer.classList.toggle('cursor-pointer', allowed);
            if (!allowed) {
                if (window.currentMapRole !== 'clean') {
                    window.toggleMapRoleMode?.('clean', true);
                }
                document.getElementById('mapCsLayer')?.classList.add('hidden');
                document.getElementById('mapCleanLayer')?.classList.remove('hidden');
                document.getElementById('mapMyDutyBtn')?.classList.add('hidden');
                if (document.getElementById('myDutyModal')) {
                    window.closeMyDutyModal?.();
                }
                // 修正原清除函式名稱不符問題，同步呼叫實際存在之清除函式並清空模擬快照
                window.hideMapMemberRoute?.();
                window.clearMapRouteOverlayDom?.();
                window.clearMapMemberRouteOverlay?.();
                window._liveMapSimSnapshot = null;
            }
            window.applyUserTabVisibilityPolicy?.();
        };

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => {
                setTimeout(() => window.applyCsMapAccessPolicy?.(), 0);
            }, { once: true });
        } else {
            setTimeout(() => window.applyCsMapAccessPolicy?.(), 0);
        }

        // 預留給日後開啟登入鎖使用：輸入密碼自動辨識對應的客服人員姓名
        window.matchUserByAccessPassword = async (inputPwd) => {
            const pwd = String(inputPwd || '').trim();
            if (!pwd) return null;
            const cfg = window.getUserAccessConfig();
            for (const name of Object.keys(cfg.users)) {
                const u = cfg.users[name];
                if (u?.pwdHash && u?.salt) {
                    try {
                        if (await _verifyPwd(pwd, u.salt, u.pwdHash)) return name;
                    } catch (e) {}
                }
            }
            return null;
        };

        // 點擊左上角使用者膠囊：輸入專屬密碼識別用戶身分並即時套用權限
        window.openUserPwdIdentifyModal = () => {
            document.getElementById('userPwdIdentifyModal')?.remove();
            const curName = window.getCurrentVerifiedUser ? window.getCurrentVerifiedUser() : '';
            const modalHtml = `
            <div id="userPwdIdentifyModal" class="fixed inset-0 bg-slate-900/55 backdrop-blur-xs z-[10550] flex items-center justify-center p-4" onclick="if(event.target === this) this.remove()">
                <div class="bg-[#fdfbf7] rounded-2xl w-full max-w-[340px] shadow-2xl border-2 border-slate-200 overflow-hidden animate-pop-in" onclick="event.stopPropagation()">
                    <header class="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                            <div class="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                                <i data-lucide="user-check" class="w-4 h-4"></i>
                            </div>
                            <h3 class="font-black text-sm text-slate-800">輸入專屬密碼識別用戶</h3>
                        </div>
                        <button type="button" onclick="document.getElementById('userPwdIdentifyModal')?.remove()" class="w-7 h-7 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </header>
                    <div class="p-4 space-y-3">
                        <div class="text-[11px] font-bold text-slate-600 bg-slate-100/80 border border-slate-200/80 rounded-xl px-3 py-2 flex items-center justify-between">
                            <span>目前識別身分：</span>
                            <span class="font-black text-indigo-700">${window.esc(curName || '訪客（未識別）')}</span>
                        </div>
                        <div class="space-y-1">
                            <label class="block text-[11px] font-black text-slate-700">個人專屬密碼</label>
                            <input id="userPwdIdentifyInput" type="password" autocomplete="off" placeholder="請輸入您的專屬密碼..."
                                onkeydown="if(event.key==='Enter'){event.preventDefault();window.submitUserPwdIdentify();}"
                                class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-800 focus:outline-none focus:border-indigo-500">
                        </div>
                        <div class="flex items-center justify-between gap-2 pt-1">
                            ${curName ? `<button type="button" onclick="window.logoutUserPwdIdentify()" class="px-3 py-2 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600 text-xs font-bold transition-colors">清除識別</button>` : '<div></div>'}
                            <div class="flex items-center gap-1.5">
                                <button type="button" onclick="document.getElementById('userPwdIdentifyModal')?.remove()" class="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold">取消</button>
                                <button type="button" onclick="window.submitUserPwdIdentify()" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-xs active:scale-95">確認識別</button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
            window.safeCreateIcons?.({ root: document.getElementById('userPwdIdentifyModal') });
            setTimeout(() => document.getElementById('userPwdIdentifyInput')?.focus(), 40);
        };

        window.submitUserPwdIdentify = async () => {
            const inp = document.getElementById('userPwdIdentifyInput');
            const pwd = String(inp?.value || '').trim();
            if (!pwd) return window.showToast?.('請輸入專屬密碼', true);
            const matched = await window.matchUserByAccessPassword(pwd);
            if (!matched) {
                if (inp) { inp.value = ''; inp.focus(); }
                return window.showToast?.('⚠️ 密碼不正確，查無對應人員', true);
            }
            window._pwdVerifiedUser = matched;
            if (typeof sysUserName !== 'undefined') sysUserName = matched;
            try {
                localStorage.setItem('work_pwd_verified_user', matched);
                localStorage.setItem('work_sys_user_name', matched);
            } catch (_) {}
            // 同步更新本機裝置綁定至雲端，重新整理後也能維持識別
            try {
                const devKeys = window.getCurrentDeviceKeys?.() || [];
                const patch = {};
                const nowTs = Date.now();
                devKeys.forEach(k => {
                    patch[k] = { name: matched, color: (typeof sysUserColor !== 'undefined' ? sysUserColor : '#38bdf8'), updatedAt: nowTs };
                });
                if (Object.keys(patch).length && typeof syncConfig === 'function') {
                    window._latestCloudDevicesMap = Object.assign({}, window._latestCloudDevicesMap || {}, patch);
                    syncConfig('device_identities', { devices: patch }, true);
                }
            } catch (_) {}
            document.getElementById('userPwdIdentifyModal')?.remove();
            window.updateHeaderUserNameUI?.();
            window.applyCsMapAccessPolicy?.();
            window.renderTabBar?.();
            // 若新識別的用戶有客服地圖權限，立即從雲端補回客服班表並重繪地圖（避免先前訪客狀態清掉快取導致無數據）
            if (window.canCurrentUserViewCsMap?.()) {
                try {
                    const hasCsData = typeof csMultiDaySchedules === 'object' && csMultiDaySchedules && Object.keys(csMultiDaySchedules).length > 0;
                    if (!hasCsData && typeof window.fetchConfigDoc === 'function') {
                        const csDoc = await window.fetchConfigDoc('member_schedules');
                        if (csDoc && csDoc.multiDay && typeof csDoc.multiDay === 'object') {
                            csMultiDaySchedules = csDoc.multiDay;
                            if (typeof safeSetLocal === 'function') safeSetLocal('work_cache_cs_multiday', csMultiDaySchedules);
                        }
                    }
                    if (window.currentMapRole === 'cs') {
                        document.getElementById('mapCsLayer')?.classList.remove('hidden');
                        document.getElementById('mapCleanLayer')?.classList.add('hidden');
                        document.getElementById('mapMyDutyBtn')?.classList.remove('hidden');
                    }
                    window.updateMapSimulation?.();
                } catch (_) {}
            }
            window.showToast?.(`✅ 已識別為「${matched}」並套用專屬權限`);
        };

        window.logoutUserPwdIdentify = () => {
            window._pwdVerifiedUser = '';
            try {
                localStorage.removeItem('work_pwd_verified_user');
                localStorage.removeItem('work_sys_user_name');
                localStorage.removeItem('sysUserName');
            } catch (_) {}
            if (typeof sysUserName !== 'undefined') sysUserName = '';
            document.getElementById('userPwdIdentifyModal')?.remove();
            window.updateHeaderUserNameUI?.();
            window.applyCsMapAccessPolicy?.();
            window.renderTabBar?.();
            window.showToast?.('已清除識別，目前為訪客身分');
        };

        window._userManageState = {
            showPasswords: false,
            searchQuery: '',
            drafts: {},
            csMapPerms: {},
            tabPerms: {},
            guestTabVis: null
        };

        window._formatUserTabPermBtnText = (tabVisObj, isGuest = false, canCsMap = false) => {
            const allKeys = (typeof defaultTabOrder !== 'undefined' && Array.isArray(defaultTabOrder)) ? defaultTabOrder : [];
            const totalAll = (allKeys.length || 10) + SETTINGS_MENU_PERM_ITEMS.length;
            const effCs = isGuest ? !!(tabVisObj && tabVisObj.map !== false && tabVisObj._csMap) : !!canCsMap;
            const mapTag = (tabVisObj && tabVisObj.map === false) ? '' : (effCs ? ' · 客服+清潔' : '');
            if (!tabVisObj || typeof tabVisObj !== 'object') {
                return isGuest ? `全部 (${totalAll}/${totalAll})` : `跟隨訪客${mapTag}`;
            }
            const onTabs = allKeys.filter(k => tabVisObj[k] !== false).length;
            const onMenus = SETTINGS_MENU_PERM_ITEMS.filter(m => tabVisObj[`menu_${m.key}`] !== false).length;
            const onTotal = onTabs + onMenus;
            if (onTotal === totalAll) return `全部 (${totalAll}/${totalAll})${mapTag}`;
            return `已開 (${onTotal}/${totalAll})${mapTag}`;
        };

        window.openUserTabPermModal = (targetKey) => {
            if (!window.isAdminUnlocked?.()) {
                window.showToast?.('🔒 需先通過管理員驗證', true);
                return;
            }
            document.getElementById('userTabPermModal')?.remove();
            const isGuest = targetKey === '__GUEST__';
            const st = window._userManageState;
            const allKeys = (typeof defaultTabOrder !== 'undefined' && Array.isArray(defaultTabOrder)) ? defaultTabOrder : [];
            const defaultAll = {};
            allKeys.forEach(k => { defaultAll[k] = true; });
            SETTINGS_MENU_PERM_ITEMS.forEach(m => { defaultAll[`menu_${m.key}`] = true; });
            const curObj = isGuest
                ? (st.guestTabVis ? { ...defaultAll, ...st.guestTabVis } : { ...defaultAll })
                : (st.tabPerms?.[targetKey] ? { ...defaultAll, ...st.tabPerms[targetKey] } : (st.guestTabVis ? { ...defaultAll, ...st.guestTabVis } : { ...defaultAll }));

            window._editingTabPermTarget = targetKey;
            window._editingTabPermDraft = { ...curObj };
            window._editingTabPermCsMap = isGuest
                ? !!(curObj._csMap)
                : !!(st.csMapPerms && st.csMapPerms[targetKey]);

            const renderPills = () => {
                const wrap = document.getElementById('userTabPermPills');
                if (!wrap) return;
                const mapOn = window._editingTabPermDraft.map !== false;
                const mapMode = !mapOn ? 'off' : (window._editingTabPermCsMap ? 'both' : 'clean');
                const nonMapKeys = allKeys.filter(k => k !== 'map');

                const mapSectionHtml = `
                    <div class="col-span-2 bg-white border border-slate-200 rounded-xl p-2 space-y-1.5">
                        <div class="text-[11px] font-black text-slate-600">🗺️ 地圖顯示模式</div>
                        <div class="grid grid-cols-3 gap-1">
                            <button type="button" onclick="window._setEditingMapMode('off')"
                                class="py-1.5 rounded-lg border text-[11px] font-black transition-all active:scale-95 cursor-pointer ${mapMode === 'off' ? 'bg-slate-700 text-white border-slate-700 shadow-2xs' : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'}">關閉地圖</button>
                            <button type="button" onclick="window._setEditingMapMode('clean')"
                                class="py-1.5 rounded-lg border text-[11px] font-black transition-all active:scale-95 cursor-pointer ${mapMode === 'clean' ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs' : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-emerald-300'}">只有清潔</button>
                            <button type="button" onclick="window._setEditingMapMode('both')"
                                class="py-1.5 rounded-lg border text-[11px] font-black transition-all active:scale-95 cursor-pointer ${mapMode === 'both' ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs' : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-indigo-300'}">客服+清潔</button>
                        </div>
                    </div>`;

                const tabsHeaderHtml = `<div class="col-span-2 text-[11px] font-black text-slate-500 pt-1">主分頁</div>`;
                const tabsHtml = nonMapKeys.map(k => {
                    const meta = (typeof tabMetadataMap !== 'undefined' && tabMetadataMap[k]) ? tabMetadataMap[k] : { name: k };
                    const on = window._editingTabPermDraft[k] !== false;
                    return `
                        <button type="button" onclick="window._toggleEditingTabPerm('${k}')"
                            class="px-2.5 py-1.5 rounded-xl border text-xs font-black flex items-center justify-between transition-all active:scale-95 cursor-pointer ${on ? 'bg-amber-500 text-white border-amber-500 shadow-2xs' : 'bg-slate-50 text-slate-400 border-slate-200 hover:border-slate-300'}">
                            <span>${window.esc(meta.name)}</span>
                            <span>${on ? '✓' : '✕'}</span>
                        </button>`;
                }).join('');

                const menuHeaderHtml = `<div class="col-span-2 text-[11px] font-black text-slate-500 pt-1.5 border-t border-slate-200/80">設定選單功能</div>`;
                const menusHtml = SETTINGS_MENU_PERM_ITEMS.map(m => {
                    const mk = `menu_${m.key}`;
                    const on = window._editingTabPermDraft[mk] !== false;
                    return `
                        <button type="button" onclick="window._toggleEditingTabPerm('${mk}')"
                            class="px-2.5 py-1.5 rounded-xl border text-xs font-black flex items-center justify-between transition-all active:scale-95 cursor-pointer ${on ? 'bg-sky-600 text-white border-sky-600 shadow-2xs' : 'bg-slate-50 text-slate-400 border-slate-200 hover:border-slate-300'}">
                            <span class="truncate">${window.esc(m.name)}</span>
                            <span class="shrink-0 ml-1">${on ? '✓' : '✕'}</span>
                        </button>`;
                }).join('');

                wrap.innerHTML = mapSectionHtml + tabsHeaderHtml + tabsHtml + menuHeaderHtml + menusHtml;
            };
            window._setEditingMapMode = (mode) => {
                if (mode === 'off') {
                    const otherOn = allKeys.filter(x => x !== 'map' && window._editingTabPermDraft[x] !== false).length;
                    if (otherOn < 1) {
                        window.showToast('⚠️ 至少要保留 1 個可觀看主分頁', true);
                        return;
                    }
                    window._editingTabPermDraft.map = false;
                    window._editingTabPermCsMap = false;
                } else if (mode === 'clean') {
                    window._editingTabPermDraft.map = true;
                    window._editingTabPermCsMap = false;
                } else {
                    window._editingTabPermDraft.map = true;
                    window._editingTabPermCsMap = true;
                }
                renderPills();
            };
            window._toggleEditingTabPerm = (k) => {
                const cur = window._editingTabPermDraft[k] !== false;
                if (!k.startsWith('menu_') && cur) {
                    const onCount = allKeys.filter(x => window._editingTabPermDraft[x] !== false).length;
                    if (onCount <= 1) {
                        window.showToast('⚠️ 至少要保留 1 個可觀看主分頁', true);
                        return;
                    }
                }
                window._editingTabPermDraft[k] = !cur;
                renderPills();
            };
            window._setEditingTabPermPreset = (mode) => {
                if (mode === 'all') {
                    allKeys.forEach(k => { window._editingTabPermDraft[k] = true; });
                    SETTINGS_MENU_PERM_ITEMS.forEach(m => { window._editingTabPermDraft[`menu_${m.key}`] = true; });
                }
                renderPills();
            };
            window._saveEditingTabPerm = (resetToGuest = false) => {
                const tk = window._editingTabPermTarget;
                if (tk === '__GUEST__') {
                    st.guestTabVis = { ...window._editingTabPermDraft, _csMap: !!window._editingTabPermCsMap };
                } else {
                    if (!st.tabPerms) st.tabPerms = {};
                    if (!st.csMapPerms) st.csMapPerms = {};
                    st.tabPerms[tk] = resetToGuest ? null : { ...window._editingTabPermDraft };
                    st.csMapPerms[tk] = resetToGuest ? false : !!window._editingTabPermCsMap;
                }
                document.getElementById('userTabPermModal')?.remove();
                window.renderUserManageRows?.();
            };

            const titleTxt = isGuest ? '預設訪客 · 可觀看分頁與功能' : `${targetKey} · 可觀看分頁與功能`;
            const html = `
            <div id="userTabPermModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[10470] flex items-center justify-center p-3" onclick="if(event.target===this)this.remove()">
                <div class="bg-[#fdfbf7] rounded-2xl w-full max-w-[380px] max-h-[88dvh] flex flex-col shadow-2xl border-2 border-slate-200 overflow-hidden animate-pop-in" onclick="event.stopPropagation()">
                    <header class="px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
                        <h4 class="text-xs font-black text-slate-800">${window.esc(titleTxt)}</h4>
                        <button type="button" onclick="document.getElementById('userTabPermModal')?.remove()" class="text-slate-400 hover:text-slate-600 p-1">✕</button>
                    </header>
                    <div class="p-3.5 space-y-2.5 overflow-y-auto scrollbar-hide flex-1">
                        <div class="flex items-center gap-1.5 flex-wrap">
                            <button type="button" onclick="window._setEditingTabPermPreset('all')" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold">全部開啟</button>
                            ${!isGuest ? '<button type="button" onclick="window._saveEditingTabPerm(true)" class="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-[11px] font-bold ml-auto">恢復跟隨訪客</button>' : ''}
                        </div>
                        <div id="userTabPermPills" class="grid grid-cols-2 gap-1.5"></div>
                    </div>
                    <div class="px-3.5 py-2.5 bg-white border-t border-slate-200 flex justify-end gap-1.5 shrink-0">
                        <button type="button" onclick="document.getElementById('userTabPermModal')?.remove()" class="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold">取消</button>
                        <button type="button" onclick="window._saveEditingTabPerm(false)" class="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black">套用</button>
                    </div>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', html);
            renderPills();
        };

        window.toggleUserManageCsMap = (name) => {
            if (!window.isAdminUnlocked?.()) {
                window.showToast?.('🔒 需先通過管理員驗證', true);
                return;
            }
            const st = window._userManageState;
            if (!st.csMapPerms) st.csMapPerms = {};
            const nextVal = !st.csMapPerms[name];
            st.csMapPerms[name] = nextVal;
            const listEl = document.getElementById('userManageList');
            const row = listEl?.querySelector(`[data-um-row="${(window.CSS && CSS.escape) ? CSS.escape(name) : name.replace(/"/g, '\\"')}"]`);
            const btn = row?.querySelector('[data-um-csmap]');
            if (btn) {
                btn.textContent = nextVal ? '✓ 客服地圖' : '客服地圖';
                btn.className = `text-[10px] font-black px-2 py-0.5 rounded-full border transition-all active:scale-95 shrink-0 cursor-pointer ${nextVal ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs' : 'bg-slate-50 text-slate-400 border-slate-200 hover:border-indigo-300 hover:text-indigo-600'}`;
            }
            window._refreshUserManageStatusUI?.();
        };

        window.getUserManageMemberList = () => {
            const cfg = window.getUserAccessConfig();
            const csList = (Array.isArray(csMembersStore) && csMembersStore.length)
                ? csMembersStore
                : getLocal('work_cache_team_members', []);
            const isValidIdentityName = (raw) => {
                const n = String(raw || '').trim();
                return !!n && n !== '系統自動' && !/^成員_\d{3}$/.test(n);
            };
            const deviceNamesSet = new Set();
            const rawDevMap = window._latestCloudDevicesMap || {};
            Object.values(rawDevMap).forEach(info => {
                if (info && typeof info === 'object' && isValidIdentityName(info.name)) {
                    deviceNamesSet.add(String(info.name).trim());
                }
            });
            // 安全防護：不將未經雲端驗證的本機 sysUserName 混入管理名單

            const csSet = new Set((Array.isArray(csList) ? csList : []).map(n => String(n || '').trim()).filter(Boolean));
            const seen = new Set();
            const result = [];
            const pushOne = (name) => {
                const n = String(name || '').trim();
                if (!n || seen.has(n)) return;
                seen.add(n);
                result.push({
                    name: n,
                    inCsList: csSet.has(n),
                    hasDeviceIdentity: deviceNamesSet.has(n)
                });
            };

            // 優先顯示已辨識出裝置身分的人名，接著顯示其餘客服名單、已設定紀錄與本次新增用戶
            Array.from(deviceNamesSet).forEach(pushOne);
            (Array.isArray(csList) ? csList : []).forEach(pushOne);
            Object.keys(cfg.users || {}).forEach(pushOne);
            Object.keys(window._userManageState?.drafts || {}).forEach(pushOne);
            return result;
        };

        window._getUserManageDuplicateMap = (drafts) => {
            const pwdOwners = {};
            Object.keys(drafts || {}).forEach(name => {
                const pwd = String(drafts[name] || '').trim();
                if (!pwd || pwd === '__CLEAR__') return;
                if (!pwdOwners[pwd]) pwdOwners[pwd] = [];
                pwdOwners[pwd].push(name);
            });
            const dupByName = {};
            Object.keys(pwdOwners).forEach(pwd => {
                const owners = pwdOwners[pwd];
                if (owners.length > 1) {
                    owners.forEach(name => {
                        dupByName[name] = owners.filter(o => o !== name);
                    });
                }
            });
            return dupByName;
        };

        window._refreshUserManageStatusUI = () => {
            const modal = document.getElementById('userManageModal');
            if (!modal) return;
            const st = window._userManageState;
            const members = window.getUserManageMemberList();
            const dupMap = window._getUserManageDuplicateMap(st.drafts);

            const savedCfg = window.getUserAccessConfig();
            const csMembers = members.filter(m => m.inCsList);
            const setCount = csMembers.filter(m => {
                const d = String(st.drafts[m.name] || '').trim();
                if (d === '__CLEAR__') return false;
                return d.length > 0 || !!savedCfg.users?.[m.name]?.hasPassword;
            }).length;
            const csMapCount = members.filter(m => !!(st.csMapPerms && st.csMapPerms[m.name])).length;
            const summaryEl = document.getElementById('userManageSummaryBadge');
            if (summaryEl) {
                summaryEl.textContent = `密碼 ${setCount}/${csMembers.length} · 地圖 ${csMapCount} 人`;
            }

            const dupCount = Object.keys(dupMap).length;
            const warnEl = document.getElementById('userManageDupWarn');
            if (warnEl) {
                if (dupCount > 0) {
                    warnEl.classList.remove('hidden');
                    warnEl.textContent = `⚠️ 有 ${dupCount} 位成員密碼重複（每人密碼必須唯一，輸入後才能精準辨識身分）`;
                } else {
                    warnEl.classList.add('hidden');
                    warnEl.textContent = '';
                }
            }

            modal.querySelectorAll('[data-um-row]').forEach(row => {
                const name = row.dataset.umRow;
                const rawDraft = String(st.drafts[name] || '').trim();
                const isCleared = rawDraft === '__CLEAR__';
                const pwd = isCleared ? '' : rawDraft;
                const hasExistingPwd = !isCleared && !!savedCfg.users?.[name]?.hasPassword;
                const hasAnyPwd = !!(pwd || hasExistingPwd);
                const hasCsMap = !!(st.csMapPerms && st.csMapPerms[name]);
                const dups = dupMap[name];
                const badge = row.querySelector('[data-um-badge]');
                const input = row.querySelector('[data-um-input]');
                const clearBtn = row.querySelector('[data-um-clear]');
                const dupHint = row.querySelector('[data-um-dup-hint]');
                if (clearBtn) clearBtn.classList.toggle('hidden', !hasAnyPwd);
                if (input && hasExistingPwd && !pwd) {
                    input.placeholder = '已設加密密碼（留空不變更，輸入新密碼即覆蓋）';
                } else if (input) {
                    input.placeholder = `輸入 ${name} 的專屬密碼...`;
                }

                if (dups && dups.length) {
                    if (badge) {
                        badge.className = 'text-[10px] font-black px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200 shrink-0';
                        badge.textContent = '密碼重複';
                    }
                    if (input) {
                        input.classList.remove('border-slate-300', 'border-emerald-300');
                        input.classList.add('border-rose-400', 'bg-rose-50/40');
                    }
                    if (dupHint) {
                        dupHint.classList.remove('hidden');
                        dupHint.textContent = `與 ${dups.join('、')} 密碼相同`;
                    }
                } else if (hasAnyPwd) {
                    if (badge) {
                        badge.className = 'text-[10px] font-black px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 shrink-0';
                        badge.textContent = '已設定';
                    }
                    if (input) {
                        input.classList.remove('border-rose-400', 'bg-rose-50/40', 'border-slate-300');
                        input.classList.add('border-emerald-300');
                    }
                    if (dupHint) dupHint.classList.add('hidden');
                } else if (hasCsMap) {
                    if (badge) {
                        badge.className = 'text-[10px] font-black px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 shrink-0';
                        badge.textContent = '已授權地圖';
                    }
                    if (input) {
                        input.classList.remove('border-rose-400', 'bg-rose-50/40', 'border-emerald-300');
                        input.classList.add('border-slate-300');
                    }
                    if (dupHint) dupHint.classList.add('hidden');
                } else {
                    if (badge) {
                        badge.className = 'text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200 shrink-0';
                        badge.textContent = '未設定';
                    }
                    if (input) {
                        input.classList.remove('border-rose-400', 'bg-rose-50/40', 'border-emerald-300');
                        input.classList.add('border-slate-300');
                    }
                    if (dupHint) dupHint.classList.add('hidden');
                }
            });
        };

        window.onUserManagePwdInput = (name, val) => {
            if (!name || !window.isAdminUnlocked?.()) return;
            window._userManageState.drafts[name] = String(val || '');
            window._refreshUserManageStatusUI();
        };

        window.clearUserManagePwdRow = (name) => {
            if (!name || !window.isAdminUnlocked?.()) return;
            window._userManageState.drafts[name] = '__CLEAR__';
            const modal = document.getElementById('userManageModal');
            if (modal) {
                const row = Array.from(modal.querySelectorAll('[data-um-row]')).find(el => el.dataset.umRow === name);
                const inp = row?.querySelector('[data-um-input]');
                if (inp) inp.value = '';
            }
            window._refreshUserManageStatusUI();
        };

        window.toggleUserManagePwdVisibility = () => {
            window._userManageState.showPasswords = !window._userManageState.showPasswords;
            const show = window._userManageState.showPasswords;
            const modal = document.getElementById('userManageModal');
            if (modal) {
                modal.querySelectorAll('[data-um-input]').forEach(inp => {
                    inp.type = show ? 'text' : 'password';
                });
                const btn = document.getElementById('userManageToggleVisBtn');
                if (btn) {
                    btn.innerHTML = show
                        ? '<i data-lucide="eye-off" class="w-3.5 h-3.5"></i><span>隱藏密碼</span>'
                        : '<i data-lucide="eye" class="w-3.5 h-3.5"></i><span>顯示密碼</span>';
                    if (window.lucide) lucide.createIcons({ root: btn });
                }
            }
        };

        window._userManageSearchTimer = null;
        window.setUserManageSearch = (q) => {
            window._userManageState.searchQuery = String(q || '');
            clearTimeout(window._userManageSearchTimer);
            window._userManageSearchTimer = setTimeout(() => {
                window.renderUserManageRows();
            }, 150);
        };

        window.grantAllUserMatrixPerms = (targetKey) => {
            if (!window.isAdminUnlocked?.()) {
                window.showToast?.('🔒 需先通過管理員驗證', true);
                return;
            }
            const st = window._userManageState;
            const allKeys = (typeof defaultTabOrder !== 'undefined' && Array.isArray(defaultTabOrder)) ? defaultTabOrder : [];
            const fullObj = {};
            allKeys.forEach(k => { fullObj[k] = true; });
            SETTINGS_MENU_PERM_ITEMS.forEach(m => { fullObj[`menu_${m.key}`] = true; });
            if (targetKey === '__GUEST__') {
                st.guestTabVis = { ...fullObj, _csMap: true };
            } else {
                if (!st.tabPerms) st.tabPerms = {};
                if (!st.csMapPerms) st.csMapPerms = {};
                st.tabPerms[targetKey] = { ...fullObj };
                st.csMapPerms[targetKey] = true;
            }
            window.renderUserManageRows?.();
        };

        window.toggleUserMatrixPerm = (targetKey, permKey) => {
            if (!window.isAdminUnlocked?.()) {
                window.showToast?.('🔒 需先通過管理員驗證', true);
                return;
            }
            const st = window._userManageState;
            const allKeys = (typeof defaultTabOrder !== 'undefined' && Array.isArray(defaultTabOrder)) ? defaultTabOrder : [];
            const defaultAll = {};
            allKeys.forEach(k => { defaultAll[k] = true; });
            SETTINGS_MENU_PERM_ITEMS.forEach(m => { defaultAll[`menu_${m.key}`] = true; });

            const isGuest = targetKey === '__GUEST__';
            let obj;
            if (isGuest) {
                if (!st.guestTabVis) st.guestTabVis = { ...defaultAll };
                obj = st.guestTabVis;
            } else {
                if (!st.tabPerms) st.tabPerms = {};
                if (!st.tabPerms[targetKey]) {
                    st.tabPerms[targetKey] = st.guestTabVis ? { ...defaultAll, ...st.guestTabVis } : { ...defaultAll };
                }
                obj = st.tabPerms[targetKey];
            }

            if (permKey === 'map') {
                const mapOn = obj.map !== false;
                const csOn = isGuest ? !!obj._csMap : !!(st.csMapPerms && st.csMapPerms[targetKey]);
                const curMode = !mapOn ? 'off' : (csOn ? 'both' : 'clean');
                const nextMode = curMode === 'clean' ? 'both' : (curMode === 'both' ? 'off' : 'clean');
                if (nextMode === 'off') {
                    const otherOn = allKeys.filter(x => x !== 'map' && obj[x] !== false).length;
                    if (otherOn < 1) {
                        window.showToast('⚠️ 至少要保留 1 個可觀看主分頁', true);
                        return;
                    }
                    obj.map = false;
                    if (isGuest) obj._csMap = false;
                    else { if (!st.csMapPerms) st.csMapPerms = {}; st.csMapPerms[targetKey] = false; }
                } else if (nextMode === 'clean') {
                    obj.map = true;
                    if (isGuest) obj._csMap = false;
                    else { if (!st.csMapPerms) st.csMapPerms = {}; st.csMapPerms[targetKey] = false; }
                } else {
                    obj.map = true;
                    if (isGuest) obj._csMap = true;
                    else { if (!st.csMapPerms) st.csMapPerms = {}; st.csMapPerms[targetKey] = true; }
                }
            } else {
                const cur = obj[permKey] !== false;
                if (!permKey.startsWith('menu_') && cur) {
                    const onCount = allKeys.filter(x => obj[x] !== false).length;
                    if (onCount <= 1) {
                        window.showToast('⚠️ 至少要保留 1 個可觀看主分頁', true);
                        return;
                    }
                }
                obj[permKey] = !cur;
            }
            window.renderUserManageRows?.();
        };

        window.renderUserManageRows = () => {
            if (!window.isAdminUnlocked?.()) {
                document.getElementById('userManageModal')?.remove();
                return;
            }
            const listEl = document.getElementById('userManageList');
            if (!listEl) return;
            const st = window._userManageState;
            const q = st.searchQuery.trim().toLowerCase();
            const members = window.getUserManageMemberList();
            const filtered = members.filter(({ name }) => {
                if (!q) return true;
                const prof = window.getMemberProfile ? window.getMemberProfile(name) : {};
                const empId = String(prof?.id || '').toLowerCase();
                return name.toLowerCase().includes(q) || empId.includes(q);
            });

            const inputType = st.showPasswords ? 'text' : 'password';
            const toggleBtn = document.getElementById('userManageToggleVisBtn');
            if (toggleBtn) {
                toggleBtn.innerHTML = st.showPasswords
                    ? '<i data-lucide="eye-off" class="w-3.5 h-3.5"></i><span>隱藏密碼</span>'
                    : '<i data-lucide="eye" class="w-3.5 h-3.5"></i><span>顯示密碼</span>';
            }

            const allTabKeys = (typeof defaultTabOrder !== 'undefined' && Array.isArray(defaultTabOrder)) ? defaultTabOrder : [];
            const nonMapTabs = allTabKeys.filter(k => k !== 'map').map(k => ({
                key: k,
                name: (typeof tabMetadataMap !== 'undefined' && tabMetadataMap[k]) ? tabMetadataMap[k].name : k,
                isMenu: false
            }));
            const menuCols = SETTINGS_MENU_PERM_ITEMS.map(m => ({
                key: `menu_${m.key}`,
                name: m.name,
                isMenu: true
            }));
            const tabCols = [
                { key: 'map', name: '地圖', isMap: true },
                ...nonMapTabs
            ];
            const menuShortNames = {
                menu_meetingReport: '開會記錄',
                menu_logs: '操作日誌',
                menu_cleanerFlow: '清潔流程',
                menu_attendance: '打卡出勤',
                menu_userManage: '用戶管理',
                menu_wecomReminder: '提醒設定',
                menu_tabVisibility: '分頁顯示',
                menu_clickSound: '按鍵音效',
                menu_dataBackup: '備份還原'
            };

            const buildPillHtml = (targetKey, effObj, canCsMap, isGuest, col) => {
                const safeKeyJs = window.jsAttr(targetKey);
                if (col.isMap) {
                    const mapOn = effObj.map !== false;
                    const csOn = isGuest ? !!(effObj._csMap) : !!canCsMap;
                    const mode = !mapOn ? 'off' : (csOn ? 'both' : 'clean');
                    const lbl = mode === 'both' ? '地圖·客服+清潔' : (mode === 'clean' ? '地圖·只清潔' : '地圖·關');
                    const cls = mode === 'both'
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                        : (mode === 'clean'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs hover:bg-emerald-700'
                            : 'bg-slate-200/85 text-slate-400 border-slate-300/90 hover:bg-slate-200');
                    return `
                        <button type="button" onclick="window.toggleUserMatrixPerm('${safeKeyJs}', 'map')"
                            class="inline-flex items-center gap-0.5 px-2 py-[2px] rounded-full border text-[10px] font-black leading-tight active:scale-95 transition-all cursor-pointer whitespace-nowrap ${cls}"
                            title="點擊切換地圖模式：只清潔 → 客服+清潔 → 關閉">${lbl}</button>`;
                }
                const on = effObj[col.key] !== false;
                const label = col.isMenu ? (menuShortNames[col.key] || col.name) : col.name;
                if (col.isMenu) {
                    const cls = on
                        ? 'bg-sky-600 text-white border-sky-600 shadow-2xs hover:bg-sky-700'
                        : 'bg-slate-200/75 text-slate-400 border-dashed border-slate-300 hover:bg-slate-200 hover:text-slate-500';
                    return `
                        <button type="button" onclick="window.toggleUserMatrixPerm('${safeKeyJs}', '${col.key}')"
                            class="inline-flex items-center gap-0.5 px-1.5 py-[2px] rounded-[5px] border text-[10px] font-bold leading-tight active:scale-95 transition-all cursor-pointer whitespace-nowrap ${cls}"
                            title="${window.escAttr(col.name)}（點擊切換顯示／隱藏）">
                            ${on ? '<span class="text-[9px] font-black text-sky-100">✓</span>' : ''}
                            <span>${window.esc(label)}</span>
                        </button>`;
                }
                const cls = on
                    ? 'bg-amber-500 text-white border-amber-500 shadow-2xs hover:bg-amber-600'
                    : 'bg-slate-200/85 text-slate-400 border-slate-300/90 hover:bg-slate-200 hover:text-slate-500';
                return `
                    <button type="button" onclick="window.toggleUserMatrixPerm('${safeKeyJs}', '${col.key}')"
                        class="inline-flex items-center gap-0.5 px-2 py-[2px] rounded-full border text-[10px] font-bold leading-tight active:scale-95 transition-all cursor-pointer whitespace-nowrap ${cls}"
                        title="${window.escAttr(col.name)}（點擊切換顯示／隱藏）">
                        ${on ? '<span class="text-[9px] font-black text-amber-100">✓</span>' : ''}
                        <span>${window.esc(label)}</span>
                    </button>`;
            };

            const isFullPerm = (effObj, canCsMap, isGuest) => {
                const mapOn = effObj.map !== false;
                const csOn = isGuest ? !!(effObj._csMap) : !!canCsMap;
                if (!mapOn || !csOn) return false;
                if (nonMapTabs.some(c => effObj[c.key] === false)) return false;
                if (menuCols.some(c => effObj[c.key] === false)) return false;
                return true;
            };

            const buildPermRowsBlock = (targetKey, effObj, canCsMap, isGuest) => {
                const full = isFullPerm(effObj, canCsMap, isGuest);
                const safeKeyJs = window.jsAttr(targetKey);
                return `
                <div class="flex-1 min-w-0 flex items-center gap-2">
                    <button type="button" onclick="window.grantAllUserMatrixPerms('${safeKeyJs}')"
                        class="text-[9.5px] font-black px-2 py-1.5 rounded-lg border transition-all active:scale-95 cursor-pointer shrink-0 whitespace-nowrap self-stretch flex items-center justify-center ${full ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs' : 'bg-slate-200/85 text-slate-500 border-slate-300 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-300'}"
                        title="一鍵開啟全部主分頁、客服+清潔地圖與所有設定功能">${full ? '✓ 全權限' : '全權限'}</button>
                    <div class="flex-1 min-w-0 space-y-1.5">
                        <div class="flex items-center gap-1 flex-wrap">
                            <span class="text-[9.5px] font-black text-amber-800 border-l-2 border-amber-500 pl-1.5 pr-1 shrink-0 select-none w-[36px]">分頁</span>
                            ${tabCols.map(c => buildPillHtml(targetKey, effObj, canCsMap, isGuest, c)).join('')}
                        </div>
                        <div class="flex items-center gap-1 flex-wrap pt-1 border-t border-dashed border-slate-200/90">
                            <span class="text-[9.5px] font-black text-sky-800 border-l-2 border-sky-500 pl-1.5 pr-1 shrink-0 select-none w-[36px]">設定</span>
                            ${menuCols.map(c => buildPillHtml(targetKey, effObj, false, isGuest, c)).join('')}
                        </div>
                    </div>
                </div>`;
            };

            const curVerifiedName = window.getCurrentVerifiedUser ? window.getCurrentVerifiedUser() : '';
            const guestEff = st.guestTabVis || {};
            const guestCardHtml = `
                <div class="space-y-1.5">
                    <div class="flex items-center gap-1.5 px-1">
                        <span class="w-1.5 h-3.5 rounded-full bg-amber-500 shrink-0"></span>
                        <span class="text-[11px] font-black text-amber-900 tracking-wide">預設訪客</span>
                        <span class="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-700">未個別設定者套用</span>
                        ${!curVerifiedName ? '<span class="text-[9.5px] font-black px-1.5 py-0.2 rounded bg-sky-100 text-sky-700 border border-sky-300">目前本機</span>' : ''}
                    </div>
                    <div class="rounded-xl border border-[#e2dacb] bg-[#fffdf8] px-2.5 py-2 shadow-2xs flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                        <div class="flex items-center gap-2 sm:w-[170px] shrink-0">
                            <span class="w-5 h-5 rounded-md bg-amber-100 text-amber-700 text-[10px] font-black flex items-center justify-center shrink-0">訪</span>
                            <div class="min-w-0">
                                <div class="text-xs font-black text-amber-900 leading-tight">預設訪客</div>
                                <div class="text-[9.5px] font-bold text-slate-400 leading-tight mt-0.5">一般裝置預設權限</div>
                            </div>
                        </div>
                        <div class="hidden sm:block w-[1px] self-stretch bg-[#ece5d8] shrink-0"></div>
                        ${buildPermRowsBlock('__GUEST__', guestEff, !!(guestEff._csMap), true)}
                    </div>
                </div>`;

            const buildMemberCardsHtml = (rows) => rows.map(({ name, inCsList, hasDeviceIdentity }, idx) => {
                const prof = window.getMemberProfile ? window.getMemberProfile(name) : {};
                const empId = String(prof?.id || '').trim();
                const hasUniqueId = empId && empId !== name;
                const val = String(st.drafts[name] || '') === '__CLEAR__' ? '' : String(st.drafts[name] || '');
                const canCsMap = !!(st.csMapPerms && st.csMapPerms[name]);
                const effObj = st.tabPerms?.[name] || st.guestTabVis || {};
                const safeNameAttr = window.escAttr(name);
                const safeNameJs = window.jsAttr(name);
                return `
                    <div data-um-row="${safeNameAttr}" class="px-2.5 py-2 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 border-t border-[#ece5d8] first:border-t-0 hover:bg-[#faf8f3] transition-colors">
                        <div class="flex items-center gap-2 sm:w-[170px] shrink-0">
                            <span class="w-5 text-center text-[10.5px] font-mono font-bold text-slate-400 shrink-0">${idx + 1}</span>
                            <div class="flex-1 min-w-0 space-y-1">
                                <div class="flex items-center gap-1 flex-wrap">
                                    <span class="text-xs font-black text-slate-800 truncate">${window.esc(name)}</span>
                                    ${curVerifiedName && curVerifiedName === name ? '<span class="text-[9px] font-black px-1 rounded bg-sky-100 text-sky-700 border border-sky-300">本機</span>' : ''}
                                    ${hasUniqueId ? `<span class="text-[9.5px] font-mono font-bold text-slate-400">${window.esc(empId)}</span>` : ''}
                                    ${!inCsList && !hasDeviceIdentity ? '<span class="text-[9px] font-bold px-1 rounded bg-amber-50 text-amber-700 border border-amber-200">非客服</span>' : ''}
                                </div>
                                <div class="relative flex items-center">
                                    <input type="${inputType}" data-um-input autocomplete="new-password" spellcheck="false"
                                        value="${window.escAttr(val)}"
                                        placeholder="專屬密碼"
                                        oninput="window.onUserManagePwdInput('${safeNameJs}', this.value)"
                                        class="w-full bg-slate-50/90 focus:bg-white border border-slate-200 rounded-md pl-2 pr-5 py-0.5 text-[10.5px] font-mono font-bold text-slate-700 placeholder-slate-400 focus:border-indigo-400 focus:outline-none transition-colors">
                                    <button type="button" data-um-clear onclick="window.clearUserManagePwdRow('${safeNameJs}')" title="清除此人密碼"
                                        class="${val ? '' : 'hidden'} absolute right-0.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full hover:bg-slate-200/80 text-slate-400 hover:text-rose-600 flex items-center justify-center">
                                        <i data-lucide="x" class="w-2.5 h-2.5"></i>
                                    </button>
                                </div>
                                <div data-um-dup-hint class="hidden text-[9.5px] font-black text-rose-600 leading-tight"></div>
                            </div>
                        </div>
                        <div class="hidden sm:block w-[1px] self-stretch bg-[#ece5d8] shrink-0"></div>
                        ${buildPermRowsBlock(name, effObj, canCsMap, false)}
                    </div>`;
            }).join('');

            const buildGroupBox = (title, badgeHtml, dotCls, bodyHtml, extraTopCls = '') => `
                <div class="space-y-1.5 ${extraTopCls}">
                    <div class="flex items-center gap-1.5 px-1">
                        <span class="w-1.5 h-3.5 rounded-full ${dotCls} shrink-0"></span>
                        <span class="text-[11px] font-black text-slate-700 tracking-wide">${title}</span>
                        ${badgeHtml}
                    </div>
                    <div class="rounded-xl border border-[#e2dacb] bg-white overflow-hidden shadow-2xs">
                        ${bodyHtml}
                    </div>
                </div>`;

            const deviceGroup = filtered.filter(m => m.hasDeviceIdentity);
            const rosterGroup = filtered.filter(m => !m.hasDeviceIdentity);
            const sections = [
                guestCardHtml,
                deviceGroup.length ? buildGroupBox('已辨識裝置身分', `<span class="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-sky-100 text-sky-700">${deviceGroup.length} 人</span>`, 'bg-sky-500', buildMemberCardsHtml(deviceGroup), 'pt-1.5') : '',
                rosterGroup.length ? buildGroupBox('客服人員名單', `<span class="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-slate-200/80 text-slate-600">${rosterGroup.length} 人</span>`, 'bg-indigo-500', buildMemberCardsHtml(rosterGroup), 'pt-1.5') : ''
            ].filter(Boolean);
            listEl.innerHTML = sections.join('');

            if (window.lucide) lucide.createIcons({ root: listEl });
            window._refreshUserManageStatusUI();
        };

        window.saveUserManageFromModal = async () => {
            if (!window.isAdminUnlocked?.()) {
                window.showToast?.('🔒 需先通過管理員驗證才能儲存用戶管理設定', true);
                return;
            }
            const st = window._userManageState;
            const dupMap = window._getUserManageDuplicateMap(st.drafts);
            const dupNames = Object.keys(dupMap);
            if (dupNames.length > 0) {
                window._refreshUserManageStatusUI();
                window.showToast(`⚠️ 無法儲存：${dupNames[0]} 與 ${dupMap[dupNames[0]].join('、')} 的密碼重複，每人密碼必須不同`, true);
                return;
            }
            // 安全強化：比對新輸入密碼與其他成員既有雲端雜湊密碼，杜絕跨人碰撞冒充
            const curAccess = window.getUserAccessConfig ? window.getUserAccessConfig() : {};
            const existingUsers = curAccess.users || {};
            for (const targetName of Object.keys(st.drafts || {})) {
                const newPwd = String(st.drafts[targetName] || '').trim();
                if (!newPwd || newPwd === '__CLEAR__') continue;
                for (const otherName of Object.keys(existingUsers)) {
                    if (otherName === targetName) continue;
                    const otherDraft = String(st.drafts[otherName] || '').trim();
                    if (otherDraft === '__CLEAR__' || otherDraft.length > 0) continue;
                    const otherEntry = existingUsers[otherName];
                    if (otherEntry?.pwdHash && otherEntry?.salt) {
                        try {
                            if (await _verifyPwd(newPwd, otherEntry.salt, otherEntry.pwdHash)) {
                                window.showToast(`⚠️ 無法儲存：「${targetName}」的新密碼與「${otherName}」的既有密碼相同，每人密碼必須唯一`, true);
                                return;
                            }
                        } catch (_) {}
                    }
                }
            }
            // 同步清理舊設備名單中與用戶管理衝突的殘留客服地圖授權（含全部次要裝置鍵）
            const nextAllowedDevices = { ...(curAccess.allowedDevices || {}) };
            const devMap = window._latestCloudDevicesMap || {};
            Object.entries(devMap).forEach(([dk, info]) => {
                const devName = String(info?.name || '').trim();
                if (devName && Object.prototype.hasOwnProperty.call(st.csMapPerms || {}, devName) && !st.csMapPerms[devName]) {
                    delete nextAllowedDevices[dk];
                    if (info?.hwKey) delete nextAllowedDevices[info.hwKey];
                    if (info?.deviceId) delete nextAllowedDevices[info.deviceId];
                    if (info?.uid) delete nextAllowedDevices[info.uid];
                }
            });
            Object.keys(nextAllowedDevices).forEach(dk => {
                const devName = String(devMap[dk]?.name || nextAllowedDevices[dk]?.label || '').trim();
                if (devName && Object.prototype.hasOwnProperty.call(st.csMapPerms || {}, devName) && !st.csMapPerms[devName]) {
                    delete nextAllowedDevices[dk];
                }
            });
            const { payload, synced } = await window.saveUserAccessConfig(st.drafts, st.csMapPerms || {}, nextAllowedDevices, st.tabPerms || {}, st.guestTabVis);
            if (!payload) return;
            const totalSet = Object.keys(payload.users).filter(k => payload.users[k]?.pwdHash).length;
            const totalCsMap = Object.keys(payload.users).filter(k => payload.users[k]?.canViewCsMap).length;
            window.applyCsMapAccessPolicy?.();
            window._refreshUserManageStatusUI?.();
            window.showToast(synced
                ? `✅ 已儲存並同步雲端（密碼 ${totalSet} 位 · 客服地圖權限 ${totalCsMap} 位）`
                : `⚠️ 雲端同步失敗，設定未生效，請檢查連線後重試`, !synced);
        };

        window.addCustomUserToManage = () => {
            const st = window._userManageState;
            if (!st) return;
            const rawName = prompt('請輸入新用戶名稱（例如：主管-手機、巡查員A）：');
            const name = String(rawName || '').trim();
            if (!name) return;
            if (name === '系統自動' || /^成員_\d{3}$/.test(name)) {
                return window.showToast?.('⚠️ 此名稱為系統保留名稱，請換一個名稱', true);
            }
            const existing = window.getUserManageMemberList().some(m => m.name === name);
            if (existing) {
                return window.showToast?.(`「${name}」已在用戶名單中`, true);
            }
            st.drafts[name] = '';
            st.csMapPerms = st.csMapPerms || {};
            st.csMapPerms[name] = false;
            st.tabPerms = st.tabPerms || {};
            st.tabPerms[name] = null;
            st.searchQuery = '';
            const searchInp = document.getElementById('userManageSearchInput');
            if (searchInp) searchInp.value = '';
            window.renderUserManageRows?.();
            window._refreshUserManageStatusUI?.();
            const listEl = document.getElementById('userManageList');
            if (listEl) listEl.scrollTop = listEl.scrollHeight;
            window.showToast?.(`✅ 已新增用戶「${name}」，請設定專屬密碼與權限後按「儲存並同步雲端」`);
        };

        window.resetUserManageDrafts = () => {
            const st = window._userManageState;
            if (!st) return;
            const cfg = window.getUserAccessConfig();
            const drafts = {};
            const csMapPerms = {};
            const tabPerms = {};
            const members = window.getUserManageMemberList();
            members.forEach(({ name }) => {
                drafts[name] = cfg.users?.[name]?.password || '';
                csMapPerms[name] = !!cfg.users?.[name]?.canViewCsMap;
                tabPerms[name] = cfg.users?.[name]?.tabVisibility ? { ...cfg.users[name].tabVisibility } : null;
            });
            st.drafts = drafts;
            st.csMapPerms = csMapPerms;
            st.tabPerms = tabPerms;
            st.guestTabVis = cfg.guestTabVisibility ? { ...cfg.guestTabVisibility } : null;
            if (typeof window.renderUserManageList === 'function') window.renderUserManageList();
            if (typeof window._refreshUserManageStatusUI === 'function') window._refreshUserManageStatusUI();
            window.showToast?.('↩️ 已取消本次未儲存的改動');
        };

        window.openUserManageModal = () => {
            if (!window.isAdminUnlocked?.() && !window.canCurrentUserUseSettingsMenu?.('userManage')) {
                window.showToast?.('🔒 此功能未開放權限', true);
                return;
            }
            window.openAdminAuthModal({
                title: '用戶管理驗證',
                forcePrompt: true,
                onSuccess: () => window._openUserManageModalUnlocked()
            });
        };

        window._openUserManageModalUnlocked = () => {
            if (!window.isAdminUnlocked?.()) {
                window.showToast?.('🔒 需先通過管理員驗證才能開啟用戶管理', true);
                return;
            }
            document.getElementById('userManageModal')?.remove();
            const cfg = window.getUserAccessConfig();
            const drafts = {};
            const csMapPerms = {};
            const tabPerms = {};
            const members = window.getUserManageMemberList();
            members.forEach(({ name }) => {
                drafts[name] = cfg.users?.[name]?.password || '';
                csMapPerms[name] = !!cfg.users?.[name]?.canViewCsMap;
                tabPerms[name] = cfg.users?.[name]?.tabVisibility ? { ...cfg.users[name].tabVisibility } : null;
            });
            window._userManageState = {
                showPasswords: false,
                searchQuery: '',
                drafts,
                csMapPerms,
                tabPerms,
                guestTabVis: cfg.guestTabVisibility ? { ...cfg.guestTabVisibility } : null
            };

            const modalHtml = `
            <div id="userManageModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[10450] flex items-center justify-center p-2 sm:p-4">
                <div class="bg-[#fdfbf7] rounded-2xl w-full max-w-[96vw] sm:max-w-[1100px] max-h-[92dvh] sm:max-h-[88dvh] shadow-2xl border-2 border-slate-200 flex flex-col overflow-hidden animate-pop-in" onclick="event.stopPropagation()">
                    <header class="px-3.5 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
                        <div class="flex items-center gap-2 min-w-0">
                            <div class="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                                <i data-lucide="key-round" class="w-4 h-4"></i>
                            </div>
                            <div class="flex items-center gap-1.5 min-w-0 flex-wrap">
                                <h3 class="font-black text-sm text-slate-800 whitespace-nowrap">用戶管理</h3>
                                <span id="userManageSummaryBadge" class="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap">已設 0/0 人</span>
                            </div>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                            <button type="button" id="userManageToggleVisBtn" onclick="window.toggleUserManagePwdVisibility()"
                                class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 active:scale-95 transition-colors">
                                <i data-lucide="eye" class="w-3.5 h-3.5"></i><span>顯示密碼</span>
                            </button>
                            <button type="button" onclick="document.getElementById('userManageModal')?.remove()" class="w-7 h-7 rounded-full hover:bg-slate-200/70 flex items-center justify-center text-slate-400">
                                <i data-lucide="x" class="w-4 h-4"></i>
                            </button>
                        </div>
                    </header>

                    <div class="px-3.5 py-2 bg-indigo-50/70 border-b border-indigo-200/70 text-[11px] font-bold text-indigo-900 leading-snug shrink-0">
                        🔓 網頁密碼入口目前<strong>尚未開啟</strong>（不影響進入網頁）。請先依客服人員名單設定每人專屬密碼；每人密碼不可重複，日後開啟時輸入該密碼即代表本人。
                    </div>

                    <div class="px-3.5 py-2 bg-white border-b border-slate-200 flex items-center gap-1.5 shrink-0">
                        <div class="relative flex-1 min-w-0">
                            <i data-lucide="search" class="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"></i>
                            <input type="text" id="userManageSearchInput" oninput="window.setUserManageSearch(this.value)" placeholder="搜尋客服人員姓名或編號..."
                                class="w-full bg-slate-50 border border-slate-300 rounded-xl pl-8 pr-3 py-1.5 text-xs font-bold text-slate-800 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none">
                        </div>
                        <button type="button" onclick="window.addCustomUserToManage()" class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center gap-1 shadow-2xs active:scale-95 transition-all shrink-0">
                            <i data-lucide="user-plus" class="w-3.5 h-3.5"></i><span>新增用戶</span>
                        </button>
                    </div>

                    <div id="userManageDupWarn" class="hidden px-3.5 py-1.5 bg-rose-50 border-b border-rose-200 text-[11px] font-black text-rose-700 shrink-0"></div>

                    <div id="userManageList" class="flex-1 min-h-0 overflow-y-auto p-3 space-y-2 scrollbar-hide"></div>

                    <footer class="px-3.5 py-2.5 bg-white border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
                        <button type="button" onclick="window.resetUserManageDrafts()" class="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold active:scale-95">取消改動</button>
                        <button type="button" onclick="window.saveUserManageFromModal()" class="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-xs active:scale-95 flex items-center gap-1">
                            <i data-lucide="check" class="w-3.5 h-3.5"></i><span>儲存並同步雲端</span>
                        </button>
                        <button type="button" onclick="document.getElementById('userManageModal')?.remove()" title="關閉視窗" class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-rose-100 text-slate-500 hover:text-rose-600 flex items-center justify-center transition-colors active:scale-95 shrink-0">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </footer>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
            if (window.lucide) lucide.createIcons({ root: document.getElementById('userManageModal') || undefined });
            window.renderUserManageRows();
        };
        window.getLocal = getLocal;
        const pad = (n) => String(n).padStart(2, '0');

        const IDB_STORE = 'hd_full_images';
        let _idbInstancePromise = null;
        const openIDB = () => {
            if (!_idbInstancePromise) {
                _idbInstancePromise = new Promise((resolve, reject) => {
                    const req = indexedDB.open('QuadChunk_Gallery_DB_V2', 1);
                    req.onupgradeneeded = () => {
                        if (!req.result.objectStoreNames.contains(IDB_STORE)) req.result.createObjectStore(IDB_STORE);
                    };
                    req.onblocked = () => reject(new Error('IndexedDB 被其他分頁阻擋'));
                    req.onsuccess = () => {
                        const instance = req.result;
                        instance.onclose = () => {
                            _idbInstancePromise = null;
                        };
                        instance.onversionchange = () => {
                            instance.close();
                            _idbInstancePromise = null;
                            window.showToast('⚠️ 資料庫結構已更新，請重新操作', true);
                        };
                        instance.onerror = (ev) => {
                            console.error('IndexedDB 執行階段錯誤:', ev?.target?.error || ev);
                        };
                        resolve(instance);
                    };
                    req.onerror = () => { _idbInstancePromise = null; reject(req.error || new Error('IndexedDB 開啟失敗')); };
                }).catch(err => { _idbInstancePromise = null; throw err; });
            }
            return _idbInstancePromise;
        };

        const _runIdbOpWithReconnect = async (opFn) => {
            try {
                const dbInstance = await openIDB();
                return await opFn(dbInstance);
            } catch (err) {
                const name = String(err?.name || '');
                const msg = String(err?.message || '');
                if (name === 'InvalidStateError' || /closing|closed|database connection is closing/i.test(msg)) {
                    _idbInstancePromise = null;
                    const freshDb = await openIDB();
                    return await opFn(freshDb);
                }
                throw err;
            }
        };

        const idbSet = (key, val) => _runIdbOpWithReconnect((dbInstance) => new Promise((resolve, reject) => {
            const tx = dbInstance.transaction(IDB_STORE, 'readwrite');
            tx.objectStore(IDB_STORE).put(val, key);
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => reject(tx.error || new Error(`IndexedDB 寫入失敗：${key}`));
            tx.onabort = () => reject(tx.error || new Error(`IndexedDB 寫入中止：${key}`));
        }));
        const idbSetMany = (entries) => {
            if (!Array.isArray(entries) || !entries.length) return Promise.resolve(true);
            return _runIdbOpWithReconnect((dbInstance) => new Promise((resolve, reject) => {
                const tx = dbInstance.transaction(IDB_STORE, 'readwrite');
                const store = tx.objectStore(IDB_STORE);
                entries.forEach(([k, v]) => { if (k && v !== undefined) store.put(v, k); });
                tx.oncomplete = () => resolve(true);
                tx.onerror = () => reject(tx.error || new Error('IndexedDB 批次寫入失敗'));
                tx.onabort = () => reject(tx.error || new Error('IndexedDB 批次寫入中止'));
            }));
        };
        const idbGet = (key) => _runIdbOpWithReconnect((dbInstance) => new Promise((resolve, reject) => {
            const tx = dbInstance.transaction(IDB_STORE, 'readonly');
            const req = tx.objectStore(IDB_STORE).get(key);
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error || new Error(`IndexedDB 讀取失敗：${key}`));
            tx.onabort = () => reject(tx.error || new Error(`IndexedDB 讀取中止：${key}`));
        }));
        const idbDel = (key) => _runIdbOpWithReconnect((dbInstance) => new Promise((resolve, reject) => {
            const tx = dbInstance.transaction(IDB_STORE, 'readwrite');
            tx.objectStore(IDB_STORE).delete(key);
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => reject(tx.error || new Error(`IndexedDB 刪除失敗：${key}`));
            tx.onabort = () => reject(tx.error || new Error(`IndexedDB 刪除中止：${key}`));
        }));
        const idbGetAllKeys = () => _runIdbOpWithReconnect((dbInstance) => new Promise((resolve, reject) => {
            const tx = dbInstance.transaction(IDB_STORE, 'readonly');
            const req = tx.objectStore(IDB_STORE).getAllKeys();
            req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
            req.onerror = () => reject(req.error || new Error('IndexedDB 讀取鍵值清單失敗'));
            tx.onabort = () => reject(tx.error || new Error('IndexedDB 讀取鍵值清單中止'));
        }));
        window.cleanupOrphanedGalleryIdbCache = async (force = false) => {
            try {
                if (!window._galleryCloudLoaded || window._galleryLastSnapshotFromCache || !navigator.onLine) return 0;
                const lastRun = Number(localStorage.getItem('work_last_idb_gc_ts') || 0);
                if (!force && (Date.now() - lastRun) < 12 * 3600 * 1000) return 0;
                localStorage.setItem('work_last_idb_gc_ts', String(Date.now()));

                const keepVerSetById = new Map();
                const addKeepVer = (idStr, ver) => {
                    if (!idStr) return;
                    if (!keepVerSetById.has(idStr)) keepVerSetById.set(idStr, new Set());
                    if (ver !== undefined && ver !== null && String(ver)) keepVerSetById.get(idStr).add(String(ver));
                };
                (galleryItems || []).forEach(it => {
                    if (!it?.id) return;
                    const idStr = String(it.id);
                    const ver = window.getGalleryImgVer ? window.getGalleryImgVer(it) : (it.imgVersion || it.createdAt || 0);
                    addKeepVer(idStr, ver);
                });
                const protectedIds = new Set(keepVerSetById.keys());
                const pendingSources = [
                    ...(window._uploadQueue || []),
                    ...(window.pendingUploadImages || []),
                    ...(getLocal('work_pending_offline_uploads', []) || [])
                ];
                pendingSources.forEach(q => {
                    const qid = String(q?.tempId || q?.id || '');
                    if (!qid) return;
                    protectedIds.add(qid);
                    const qVer = window.getGalleryImgVer ? window.getGalleryImgVer(q) : (q.imgVersion || q.createdAt || 0);
                    addKeepVer(qid, qVer);
                });
                if (window._recentlyUploadedIds instanceof Map) {
                    window._recentlyUploadedIds.forEach((_, k) => { if (k) protectedIds.add(String(k)); });
                }

                const allKeys = await idbGetAllKeys();
                const toDelete = [];
                allKeys.forEach(k => {
                    if (typeof k !== 'string') return;
                    const body = k.startsWith('thumb_') ? k.slice(6) : k;
                    if (!body.startsWith('img_')) return;
                    const vIdx = body.lastIndexOf('_v_');
                    const baseId = vIdx > 0 ? body.slice(0, vIdx) : body;
                    const verStr = vIdx > 0 ? body.slice(vIdx + 3) : '';
                    if (!protectedIds.has(baseId)) {
                        toDelete.push(k);
                    } else if (verStr && keepVerSetById.has(baseId) && keepVerSetById.get(baseId).size > 0 && !keepVerSetById.get(baseId).has(verStr)) {
                        toDelete.push(k);
                    }
                });
                if (!toDelete.length) return 0;

                const dbInstance = await openIDB();
                await new Promise((resolve, reject) => {
                    const tx = dbInstance.transaction(IDB_STORE, 'readwrite');
                    const store = tx.objectStore(IDB_STORE);
                    toDelete.forEach(k => store.delete(k));
                    tx.oncomplete = () => resolve(true);
                    tx.onerror = () => reject(tx.error);
                    tx.onabort = () => reject(tx.error);
                });
                return toDelete.length;
            } catch (e) {
                console.warn('清理過期本機圖庫快取略過:', e);
                return 0;
            }
        };

const dataURLToBlob = (dataURL) => {
            if (typeof dataURL !== 'string' || !dataURL.includes(';base64,')) {
                throw new Error('無效的 DataURL 格式');
            }
            const arr = dataURL.split(',');
            const mimeMatch = arr[0].match(/:(.*?);/);
            if (!mimeMatch || !mimeMatch[1] || !arr[1]) {
                throw new Error('無法解析 DataURL MIME 類型或內容');
            }
            const bstr = atob(arr[1]);
            let n = bstr.length;
            const u8arr = new Uint8Array(n);
            while (n--) u8arr[n] = bstr.charCodeAt(n);
            return new Blob([u8arr], { type: mimeMatch[1] });
        };

const saveDirHandleToIDB = async (handle) => {
            try {
                const dbInstance = await openIDB();
                return await new Promise((res) => {
                    const tx = dbInstance.transaction(IDB_STORE, 'readwrite');
                    tx.objectStore(IDB_STORE).put(handle, '_cached_export_dir_handle_');
                    tx.oncomplete = () => res(true);
                    tx.onerror = () => {
                        console.error('儲存匯出資料夾設定失敗:', tx.error);
                        window.showToast('⚠️ 無法記住匯出資料夾設定', true);
                        res(false);
                    };
                    tx.onabort = () => {
                        window.showToast('⚠️ 匯出資料夾設定已中止', true);
                        res(false);
                    };
                });
            } catch (e) {
                console.error('開啟資料庫儲存匯出資料夾失敗:', e);
                window.showToast('⚠️ 無法記住匯出資料夾設定', true);
                return false;
            }
        };

        const getDirHandleFromIDB = async () => {
            const dbInstance = await openIDB();
            return new Promise((res) => {
                const tx = dbInstance.transaction(IDB_STORE, 'readonly');
                const req = tx.objectStore(IDB_STORE).get('_cached_export_dir_handle_');
                req.onsuccess = () => res(req.result);
                req.onerror = () => res(null);
            });
        };

        let dailyScheduleData = [], taskCompletionState = {}, subTaskCompletionState = {};
        
       window.formatStallCode = (codeVal) => {
            if (!codeVal) return '';
const clean = String(codeVal).trim().replace(/^#/, '').replace(/^(?:1-|[RJ]-?)/i, '');
            const numMatch = clean.match(/\d+/);
            if (numMatch) {
                return numMatch[0].padStart(3, '0'); // 例如 14 變成 014
            }
            return clean;
        };
        const formatStallCode = window.formatStallCode;

        const DEFAULT_GALLERY_CATS = ['全部', '未導出', '提早收工', '清潔', '營業相', '測溫相', '返豬相'];
        window.sanitizeGalleryCategories = (cats) => {
            if (!Array.isArray(cats)) return [...DEFAULT_GALLERY_CATS];
            const cleaned = cats
                .map(c => (c === '收工' ? '提早收工' : (c === '開工-雞相' ? '營業相' : c)))
                .filter(c => c && c !== '未分類' && c !== '開工-雞相');
            DEFAULT_GALLERY_CATS.forEach(c => { if (!cleaned.includes(c)) cleaned.push(c); });
            return Array.from(new Set(cleaned));
        };

        let galleryCategories = window.sanitizeGalleryCategories(getLocal('work_cache_gallery_categories', DEFAULT_GALLERY_CATS));
        safeSetLocal('work_cache_gallery_categories', galleryCategories);
let galleryItems = [];
        let memoryImageCache = new Map();
        let currentGalleryCategory = '全部';
        window.pendingUploadImages = [];
        window.isUploading = false;
        window._isTogglingTask = false;

const defaultTabVisibility = { dashboard: true, patrol: true, hygiene: true, gallery: true, timeline: true, memo: true, map: true, coldRoom: true, closing: true, procurement: true };
const defaultTabOrder = ['dashboard', 'patrol', 'hygiene', 'gallery', 'timeline', 'memo', 'map', 'coldRoom', 'closing', 'procurement'];

const tabMetadataMap = {
    dashboard: { name: '儀表板', btnId: 'tabDashboard', icon: 'layout-dashboard' },
    patrol: { name: '剔檔', btnId: 'tabPatrol', icon: 'clipboard-check' },
    hygiene: { name: '衛生', btnId: 'tabHygiene', icon: 'sparkles' },
    gallery: { name: '圖庫', btnId: 'tabGallery', icon: 'image' },
    timeline: { name: '動態', btnId: 'tabTimeline', icon: 'activity' },
    memo: { name: '備忘', btnId: 'tabMemo', icon: 'calendar-clock' },
    map: { name: '地圖', btnId: 'tabMap', icon: 'map' },
    coldRoom: { name: '雪房', btnId: 'tabColdRoom', icon: 'snowflake' },
    closing: { name: '檔主', btnId: 'tabClosing', icon: 'store' },
    procurement: { name: '採購', btnId: 'tabProcurement', icon: 'shopping-cart' },
};

const _rawTabVis = getLocal('work_cache_tab_visibility', defaultTabVisibility);
let tabVisibilityState = (_rawTabVis && typeof _rawTabVis === 'object' && !Array.isArray(_rawTabVis)) ? { ...defaultTabVisibility, ..._rawTabVis } : { ...defaultTabVisibility };
const _rawTabOrder = getLocal('work_tab_order_ids', defaultTabOrder);
let tabOrderList = Array.isArray(_rawTabOrder) ? [..._rawTabOrder] : [...defaultTabOrder];

(function ensureAllTabsPresent() {
    let changed = false;
    if (tabVisibilityState['dashboard'] === undefined) {
        tabVisibilityState['dashboard'] = true;
        changed = true;
    }
    if (!tabOrderList.includes('dashboard')) {
        tabOrderList.unshift('dashboard');
        changed = true;
    }
    Object.keys(defaultTabVisibility).forEach(k => {
        if (tabVisibilityState[k] === undefined) {
            tabVisibilityState[k] = defaultTabVisibility[k];
            changed = true;
        }
    });
    defaultTabOrder.forEach(k => {
        if (!tabOrderList.includes(k)) {
            tabOrderList.push(k);
            changed = true;
        }
    });
    tabOrderList = tabOrderList.filter(k => !!tabMetadataMap[k]);
    if (changed) {
        safeSetLocal('work_cache_tab_visibility', tabVisibilityState);
        safeSetLocal('work_tab_order_ids', tabOrderList);
    }
})();

window.getSplitTabLists = () => {
            const effVis = window.getEffectiveTabVisibilityForCurrentUser ? window.getEffectiveTabVisibilityForCurrentUser() : tabVisibilityState;
            const visibleTabs = tabOrderList.filter(k => tabMetadataMap[k] && effVis[k] === true);
            if (visibleTabs.length > 5) {
                return {
                    primaryTabs: visibleTabs.slice(0, 5),
                    overflowTabs: visibleTabs.slice(5)
                };
            }
            return { primaryTabs: visibleTabs, overflowTabs: [] };
        };

        window.closeMoreTabsMenu = () => {
            document.getElementById('moreTabsDropdown')?.remove();
        };

        window.toggleMoreTabsMenu = (e) => {
            if (e) e.stopPropagation();
            const existing = document.getElementById('moreTabsDropdown');
            if (existing) {
                existing.remove();
                return;
            }
            const { overflowTabs } = window.getSplitTabLists();
            if (!overflowTabs.length) return;

            const moreBtn = $('tabMoreBtn');
            const rect = moreBtn ? moreBtn.getBoundingClientRect() : { bottom: 48, right: window.innerWidth - 8 };
            const curActive = localStorage.getItem('activeTab') || 'gallery';

            const menu = document.createElement('div');
            menu.id = 'moreTabsDropdown';
            menu.style.top = `${Math.round(rect.bottom + 6)}px`;
            menu.style.right = `${Math.max(8, Math.round(window.innerWidth - rect.right))}px`;
            menu.className = 'fixed z-[9990] bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border border-slate-200 p-1.5 min-w-[132px] space-y-1 animate-pop-in';
            menu.onclick = (ev) => ev.stopPropagation();

menu.innerHTML = overflowTabs.map(k => {
                const meta = tabMetadataMap[k];
                const isAct = curActive === k;
                return `
                    <button type="button" onclick="window.closeMoreTabsMenu(); window.onIosMainTabClick('${k}');"
                        class="w-full px-3 py-2 rounded-xl text-xs font-black flex items-center justify-between gap-2 transition-colors ${isAct ? 'bg-blue-50 text-blue-600 border border-blue-200' : 'text-slate-700 hover:bg-slate-100'}">
                        <span class="flex items-center gap-2">
                            <i data-lucide="${meta.icon}" class="w-3.5 h-3.5 ${isAct ? 'text-blue-600' : 'text-slate-500'}"></i>
                            <span>${meta.name}</span>
                        </span>
                        ${isAct ? '<span class="text-[10px] text-blue-600">✔</span>' : ''}
                    </button>`;
            }).join('');

            document.body.appendChild(menu);
            if (window.lucide) lucide.createIcons({ root: menu });
        };

        window.syncMainTabIosSlider = (activeKey, animate = true) => {
            const container = $('tabBarContainer');
            if (!container || !container.classList.contains('ios-main-tabs')) return;
            const { overflowTabs } = window.getSplitTabLists();
            const targetKey = activeKey || localStorage.getItem('activeTab') || 'gallery';
            const btns = Array.from(container.querySelectorAll('button'));
            let activeIdx = -1;

            btns.forEach((btn, idx) => {
                const isAct = (btn.id === 'tabMoreBtn')
                    ? overflowTabs.includes(targetKey)
                    : (btn.dataset.tabKey === targetKey);
                btn.className = isAct ? 'ios-main-tab-btn is-active' : 'ios-main-tab-btn';
                if (isAct) activeIdx = idx;
            });

            const thumb = $('mainTabIosThumb');
            if (!thumb) return;
            if (activeIdx < 0) {
                thumb.style.opacity = '0';
                return;
            }
            thumb.style.opacity = '1';
            if (!animate) {
                thumb.classList.add('no-anim');
                container.style.setProperty('--tab-idx', String(activeIdx));
                void thumb.offsetWidth;
                thumb.classList.remove('no-anim');
            } else {
                container.style.setProperty('--tab-idx', String(activeIdx));
            }
        };

window.onIosMainTabClick = (tabKey) => {
            if (typeof window.switchTab === 'function') window.switchTab(tabKey);
        };

        window._wrapSwitchTabForIos = () => {};

        window.applyTabVisibility = () => {
            const container = $('tabBarContainer');
            if (!container) return;
            window.closeMoreTabsMenu();
            window._wrapSwitchTabForIos();

            const curActive = localStorage.getItem('activeTab') || 'gallery';
            const { primaryTabs, overflowTabs } = window.getSplitTabLists();
            const totalSlots = primaryTabs.length + (overflowTabs.length > 0 ? 1 : 0);
            const sig = primaryTabs.join(',') + '|' + (overflowTabs.length > 0 ? '1' : '0');

            container.classList.add('ios-main-tabs');
            container.style.setProperty('--tab-count', String(Math.max(1, totalSlots)));

            if (container.dataset.tabsSig === sig && $('mainTabIosThumb')) {
                window.syncMainTabIosSlider(curActive, true);
            } else {
                let html = `<div id="mainTabIosThumb" class="ios-main-tabs-thumb" aria-hidden="true"></div>`;
                html += primaryTabs.map(tabKey => {
                    const meta = tabMetadataMap[tabKey];
                    const isCurrent = curActive === tabKey;
                    return `<button id="${meta.btnId}" type="button" data-tab-key="${tabKey}" onclick="window.onIosMainTabClick('${tabKey}')" class="ios-main-tab-btn${isCurrent ? ' is-active' : ''}">${meta.name}</button>`;
                }).join('');

                if (overflowTabs.length > 0) {
                    const isMoreActive = overflowTabs.includes(curActive);
                    html += `<button id="tabMoreBtn" type="button" data-tab-key="__more__" onclick="window.toggleMoreTabsMenu(event)" class="ios-main-tab-btn${isMoreActive ? ' is-active' : ''}">更多▾</button>`;
                }

                container.innerHTML = html;
                container.dataset.tabsSig = sig;
                window.syncMainTabIosSlider(curActive, false);
            }

            const effVis = window.getEffectiveTabVisibilityForCurrentUser ? window.getEffectiveTabVisibilityForCurrentUser() : tabVisibilityState;
            if (effVis[curActive] !== true) {
                const firstVisible = tabOrderList.find(k => tabMetadataMap[k] && effVis[k] === true);
                window.switchTab(firstVisible || '__NO_ACCESS__');
            }
        };

        queueMicrotask(() => {
            window._wrapSwitchTabForIos();
            window.syncMainTabIosSlider(localStorage.getItem('activeTab') || 'gallery', false);
        });

        window.tempModalTabOrder = [];

window.openTabVisibilityModal = () => {
    $('settingsDropdown')?.classList.add('hidden');
    if (!window.isAdminUnlocked?.() && !window.canCurrentUserUseSettingsMenu?.('tabVisibility')) {
        window.showToast?.('🔒 此功能未開放權限', true);
        return;
    }
    window.openAdminAuthModal({
        title: '管理員驗證（調整分頁顯示）',
        forcePrompt: true,
        onSuccess: () => {
            if (!tabOrderList.includes('dashboard')) tabOrderList.unshift('dashboard');
            if (tabVisibilityState['dashboard'] === undefined) tabVisibilityState['dashboard'] = true;

            defaultTabOrder.forEach(k => {
                if (!tabOrderList.includes(k)) tabOrderList.push(k);
                if (tabVisibilityState[k] === undefined) tabVisibilityState[k] = true;
            });
            tabOrderList = tabOrderList.filter(k => !!tabMetadataMap[k]);

            window.tempModalTabOrder = [...tabOrderList];
            window.renderTabVisibilityList();
            $('tabVisibilityModal')?.classList.replace('hidden', 'flex');
        }
    });
};

        window.renderTabVisibilityList = () => {
    if (!window.isAdminUnlocked?.()) return;
    const list = $('tabVisibilityList');
    if (!list) return;

    defaultTabOrder.forEach(k => {
        if (!window.tempModalTabOrder.includes(k)) {
            window.tempModalTabOrder.push(k);
        }
    });
    window.tempModalTabOrder = window.tempModalTabOrder.filter(k => !!tabMetadataMap[k]);

    list.innerHTML = window.tempModalTabOrder.map((key, idx) => {
        const meta = tabMetadataMap[key];
        if (!meta) return '';
        const checked = tabVisibilityState[key] !== false;
        const isFirst = idx === 0;
        const isLast = idx === window.tempModalTabOrder.length - 1;

        return `
        <div class="flex items-center justify-between px-2 py-1 bg-slate-50 rounded-lg border border-slate-200">
            <div class="flex items-center gap-1.5 min-w-0">
                <div class="flex items-center gap-0.5 shrink-0">
                    <button type="button" onclick="window.moveTabRow(${idx}, -1)" class="p-0.5 rounded bg-white hover:bg-blue-50 text-slate-500 hover:text-blue-600 border border-slate-200 shadow-2xs ${isFirst ? 'opacity-30 pointer-events-none' : 'active:scale-90'}">
                        <i data-lucide="chevron-up" class="w-3 h-3"></i>
                    </button>
                    <button type="button" onclick="window.moveTabRow(${idx}, 1)" class="p-0.5 rounded bg-white hover:bg-blue-50 text-slate-500 hover:text-blue-600 border border-slate-200 shadow-2xs ${isLast ? 'opacity-30 pointer-events-none' : 'active:scale-90'}">
                        <i data-lucide="chevron-down" class="w-3 h-3"></i>
                    </button>
                </div>
                <i data-lucide="${meta.icon}" class="w-3.5 h-3.5 text-slate-500 shrink-0"></i>
                <span class="text-xs font-bold text-slate-800">${meta.name}</span>
            </div>
            <input type="checkbox" id="tab_chk_${key}" ${checked ? 'checked' : ''} class="w-3.5 h-3.5 rounded text-blue-600 focus:ring-0 cursor-pointer shrink-0">
        </div>`;
    }).join('');

    lucide.createIcons({ root: list });
};

window.tempModalTabVisibility = {};
        window.captureTempTabCheckboxes = () => {
            window.tempModalTabOrder.forEach(key => {
                const chk = $(`tab_chk_${key}`);
                if (chk) window.tempModalTabVisibility[key] = !!chk.checked;
            });
        };
        window.moveTabRow = (index, dir) => {
            if (!window.isAdminUnlocked?.()) {
                window.showToast?.('🔒 需先通過管理員驗證', true);
                return;
            }
            const targetIdx = index + dir;
            if (targetIdx < 0 || targetIdx >= window.tempModalTabOrder.length) return;
            window.captureTempTabCheckboxes();
            const temp = window.tempModalTabOrder[index];
            window.tempModalTabOrder[index] = window.tempModalTabOrder[targetIdx];
            window.tempModalTabOrder[targetIdx] = temp;
            window.renderTabVisibilityList();
        };

        window.closeTabVisibilityModal = () => {
            $('tabVisibilityModal')?.classList.replace('flex', 'hidden');
        };

        window.saveTabVisibility = () => {
            if (!window.isAdminUnlocked?.() || !window.canCurrentUserUseSettingsMenu?.('tabVisibility')) {
                window.showToast?.('🔒 需先通過管理員驗證才能儲存分頁設定', true);
                return;
            }
            let hasOne = false;
            let newState = {};

            window.tempModalTabOrder.forEach(key => {
                const isChecked = $(`tab_chk_${key}`)?.checked;
                newState[key] = !!isChecked;
                if (isChecked) hasOne = true;
            });

            if (!hasOne) return window.showToast("至少需保留一個可見分頁！", true);

            tabVisibilityState = newState;
            tabOrderList = [...window.tempModalTabOrder];
            safeSetLocal('work_cache_tab_visibility', tabVisibilityState);
            safeSetLocal('work_tab_order_ids', tabOrderList);

            syncConfig('tab_visibility', { 
                visibility: tabVisibilityState,
                order: tabOrderList 
            });

            window.applyTabVisibility();
            window.closeTabVisibilityModal();
            window.showToast("✅ 分頁排列與顯示已更新！");
        };

        const defaultMapPoints = {
            'pt_1': { name: '客服室', x: 50, y: 16 }, 'pt_2': { name: '一樓大清點', x: 0, y: 0 },
            'pt_3': { name: '花園仔', x: 27.5, y: 64 }, 'pt_4': { name: '魚檔', x: 72.5, y: 64 },
            'pt_5': { name: '整體巡邏', x: 50, y: 88 }, 'pt_6': { name: '地面層 大清點', x: 0, y: 0 },
            'pt_10': { name: '活動', x: 0, y: 0 },
            'pt_7': { name: '休息中', x: 0, y: 0 }
        };
const defaultCleanMapPoints = {
            'pt_1': { name: '一樓+廁所', x: 50, y: 27 },
            'pt_4': { name: '魚檔', x: 50, y: 58 },
            'pt_8': { name: '花園仔(男廁)', x: 15.5, y: 90 },
            'pt_3': { name: '花園仔', x: 45, y: 90 },
            'pt_9': { name: '花園仔(女廁)+(傷健廁所)', x: 79, y: 90 },
            'pt_6': { name: '機動', x: 0, y: 0 },
            'pt_7': { name: '休息中', x: 0, y: 0 }
        };
        window.currentMapRole = 'clean'; // 預設為清潔地圖；客服地圖僅開放給已授權之特定用戶
        let mapData = { points: JSON.parse(JSON.stringify(defaultCleanMapPoints)) }, memberSchedules = [], teamMembers = [];
        let csSchedulesStore = [], cleanSchedulesStore = [];
        let csMembersStore = [], cleanMembersStore = [];
        let csMultiDaySchedules = {}, cleanMultiDaySchedules = {};

        let memberProfilesStore = getLocal('work_cache_member_profiles', {});

        window.isStaffIdFormat = (str) => {
            if (!str) return false;
            return /^[A-Za-z]{1,4}-?\d{2,6}(?:-\d+)?$/.test(str.trim());
        };

        window.activeDutyMembersFilter = getLocal('work_cache_duty_filter', { cs: null, clean: null });
        window.dutyFilterModeEnabled = { cs: true, clean: true };
        window.rosterOnlyCheckedMode = getLocal('work_cache_roster_only_checked', { cs: true, clean: true });

        let _resolveIdxSig = '';
        let _resolveExactSet = null;
        let _resolveIdMap = null;
        let _resolveCleanUpperMap = null;
        let _resolveCsUpperMap = null;
        const _ensureResolveMemberIndex = () => {
            const csArr = Array.isArray(csMembersStore) ? csMembersStore : [];
            const clArr = Array.isArray(cleanMembersStore) ? cleanMembersStore : [];
            const profObj = memberProfilesStore || {};
            const profKeys = Object.keys(profObj);
            const sig = `${csArr.length}|${clArr.length}|${profKeys.length}|${csArr[0] || ''}|${csArr[csArr.length - 1] || ''}|${clArr[0] || ''}|${clArr[clArr.length - 1] || ''}`;
            if (_resolveIdxSig === sig && _resolveExactSet) return;
            _resolveIdxSig = sig;
            _resolveExactSet = new Set();
            _resolveCleanUpperMap = new Map();
            _resolveCsUpperMap = new Map();
            const idBuckets = new Map();
            for (let i = 0; i < clArr.length; i++) {
                const n = clArr[i];
                if (!n) continue;
                _resolveExactSet.add(n);
                const u = n.trim().toUpperCase();
                if (!_resolveCleanUpperMap.has(u)) _resolveCleanUpperMap.set(u, n);
            }
            for (let i = 0; i < csArr.length; i++) {
                const n = csArr[i];
                if (!n) continue;
                _resolveExactSet.add(n);
                const u = n.trim().toUpperCase();
                if (!_resolveCsUpperMap.has(u)) _resolveCsUpperMap.set(u, n);
            }
            _resolveExactSet.forEach(mName => {
                const prof = profObj[mName];
                const rawId = prof && prof.id ? prof.id.trim().replace(/^#/, '').toUpperCase() : '';
                if (!rawId) return;
                if (!idBuckets.has(rawId)) idBuckets.set(rawId, mName);
                else idBuckets.set(rawId, null);
            });
            _resolveIdMap = idBuckets;
        };

        window.resolveMemberIdentity = (rawInput) => {
            if (!rawInput) return '';
            const clean = String(rawInput).trim().replace(/^#/, '');
            if (!clean) return '';
            _ensureResolveMemberIndex();
            if (_resolveExactSet.has(clean)) {
                return clean;
            }
            const upper = clean.toUpperCase();
            const byId = _resolveIdMap.get(upper);
            if (byId) return byId;

            const isClean = window.currentMapRole === 'clean';
            const primaryMap = isClean ? _resolveCleanUpperMap : _resolveCsUpperMap;
            const matchedName = primaryMap.get(upper);
            if (matchedName) {
                return matchedName;
            }

            if (window.isStaffIdFormat(clean)) {
                return upper;
            }

            return clean;
        };

        window.nonLocalDisplayMode = getLocal('work_cache_nonlocal_disp_mode', 'name');

        window.toggleNonLocalDisplayMode = () => {
            window.nonLocalDisplayMode = window.nonLocalDisplayMode === 'name' ? 'id' : 'name';
            safeSetLocal('work_cache_nonlocal_disp_mode', window.nonLocalDisplayMode);
            
            document.querySelectorAll('.sub-line-item').forEach(el => {
                const canon = el.dataset.name;
                if (canon) {
                    el.textContent = window.getScheduleDisplayLabel(canon);
                }
            });

            const btn = document.getElementById('btnToggleNonLocalDisp');
            if (btn) {
                btn.className = `px-2.5 py-1 rounded-lg text-[10.5px] font-black border transition-colors flex items-center gap-1 shadow-2xs ${window.nonLocalDisplayMode === 'id' ? 'bg-amber-500 text-white border-amber-600' : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'}`;
                const span = btn.querySelector('span');
                if (span) span.textContent = `外地人：${window.nonLocalDisplayMode === 'id' ? '顯示編號' : '顯示名稱'}`;
            }
            
            window.showToast(window.nonLocalDisplayMode === 'id' ? '🔢 外地人員已切換顯示為【員工編號】' : '👤 外地人員已切換顯示為【真實姓名】');
        };

        window.getScheduleDisplayLabel = (nameOrId) => {
            if (!nameOrId) return '';
            const clean = nameOrId.trim();
            const canonical = window.resolveMemberIdentity ? window.resolveMemberIdentity(clean) : clean;
            if (window.nonLocalDisplayMode === 'id') {
                const prof = window.getMemberProfile ? window.getMemberProfile(canonical) : null;
                if (prof && prof.residency === '外地' && prof.id && prof.id.trim()) {
                    return prof.id.trim();
                }
            }
            return canonical;
        };

        // 統一成員與排班名單編輯權限守衛（與性別修改、頭像上傳、更名規則保持一致）
        window.canCurrentUserEditMembers = (roleOverride = null) => {
            if (window.isAdminUnlocked?.()) return true;
            const eff = window.getEffectiveTabVisibilityForCurrentUser ? window.getEffectiveTabVisibilityForCurrentUser() : null;
            if (!eff || eff.map !== true) return false;
            return !!window.canCurrentUserViewCsMap?.();
        };

        window.replaceMemberKeyEverywhere = (oldKey, newKey) => {
            if (!window.canCurrentUserEditMembers?.()) return;
            if (!oldKey || !newKey || oldKey === newKey) return;

            [csMultiDaySchedules, cleanMultiDaySchedules].forEach(multiStore => {
                if (!multiStore) return;
                Object.keys(multiStore).forEach(dStr => {
                    let dayList = multiStore[dStr] || [];
                    let changed = false;
                    dayList.forEach(s => {
                        if (s.name === oldKey) {
                            s.name = newKey;
                            changed = true;
                        }
                    });
                    if (changed) {
                        const merged = [];
                        const locIds = Array.from(new Set(dayList.map(s => s.locationId)));
                        locIds.forEach(locId => {
                            const uNames = Array.from(new Set(dayList.filter(s => s.locationId === locId).map(s => s.name)));
                            uNames.forEach(uName => {
                                const slots = dayList.filter(s => s.locationId === locId && s.name === uName).sort((a, b) => a.start.localeCompare(b.start));
                                let cur = null;
                                slots.forEach(s => {
if (!cur) cur = { ...s };
                                    else if (cur.end === s.start) {
                                        cur.end = s.end;
                                    } else {
                                        merged.push(cur);
                                        cur = { ...s };
                                    }
                                });
                                if (cur) merged.push(cur);
                            });
                        });
                        multiStore[dStr] = merged;
                    }
                });
            });

            [csSchedulesStore, cleanSchedulesStore, memberSchedules].forEach(store => {
                if (Array.isArray(store)) {
                    store.forEach(s => { 
                        if (s.name === oldKey || (s.name || '').trim() === oldKey.trim()) {
                            s.name = newKey; 
                        }
                    });
                }
            });

            document.querySelectorAll('.member-dynamic-marker').forEach(el => {
                el.remove();
            });
            if (window.updateMapSimulation) {
                window.updateMapSimulation();
            }

            if (window.csWeeklyRosterStore) {
                Object.keys(window.csWeeklyRosterStore).forEach(dStr => {
                    if (window.csWeeklyRosterStore[dStr] && window.csWeeklyRosterStore[dStr][oldKey] !== undefined) {
                        window.csWeeklyRosterStore[dStr][newKey] = window.csWeeklyRosterStore[dStr][oldKey];
                        delete window.csWeeklyRosterStore[dStr][oldKey];
                    }
                });
            }

            if (window._tempGridValues) {
                Object.keys(window._tempGridValues).forEach(k => {
                    const val = window._tempGridValues[k];
                    if (val) {
                        const arr = String(val).split(/[\r\n,，、;；/]+/).map(n => n.trim()).filter(Boolean);
                        const replaced = arr.map(n => n === oldKey ? newKey : n);
                        window._tempGridValues[k] = Array.from(new Set(replaced)).join('\n');
                    }
                });
            }

            document.querySelectorAll('.sub-line-item').forEach(el => {
                if (el.dataset.name === oldKey) {
                    el.dataset.name = newKey;
                    el.textContent = window.getScheduleDisplayLabel ? window.getScheduleDisplayLabel(newKey) : newKey;
                }
            });
            document.querySelectorAll('.member-btn-container').forEach(el => {
                if (el.dataset.name === oldKey) {
                    el.dataset.name = newKey;
                }
            });
        };

       window.getMemberProfile = (name) => {
            if (!name) return { id: '', avatar: '', gender: '女', residency: '本地', prefs: [] };
            const canonical = window.resolveMemberIdentity ? window.resolveMemberIdentity(name) : name;
            const defaultMales = ['林浩霆', '黃永超', '譚建安', '甘永寧'];
            const prof = memberProfilesStore[canonical];
            if (!prof) {
                return { id: window.isStaffIdFormat(canonical) ? canonical.toUpperCase() : '', avatar: '', gender: defaultMales.includes(canonical) ? '男' : '女', residency: '本地', prefs: [] };
            }
            if (prof.id) prof.id = prof.id.replace(/^#/, '');
            if (!prof.gender) prof.gender = defaultMales.includes(canonical) ? '男' : '女';
            if (!prof.residency) prof.residency = '本地';
            if (!Array.isArray(prof.prefs)) prof.prefs = [];
            return prof;
        };

        window.saveMemberProfile = (name, profileData, skipCloudSync = false, skipLocalSave = false) => {
            if (!window.canCurrentUserEditMembers?.()) {
                window.showToast?.('🔒 目前為唯讀檢視模式，無法修改成員檔案', true);
                return false;
            }
            if (!name) return false;
            let hasMergedDuplicates = false;
            if (profileData && typeof profileData.id === 'string') {
                profileData.id = profileData.id.trim().replace(/^#/, '').toUpperCase();
            }
            const newId = profileData?.id;

            if (newId) {
                const isClean = window.currentMapRole === 'clean';
                let list = isClean ? cleanMembersStore : csMembersStore;
                const dupKeys = new Set();

                list.forEach(m => {
                    if (m !== name && (m.trim().toUpperCase() === newId || (memberProfilesStore[m]?.id || '').toUpperCase() === newId)) {
                        dupKeys.add(m);
                    }
                });
                Object.keys(memberProfilesStore || {}).forEach(k => {
                    if (k !== name && (k.trim().toUpperCase() === newId || (memberProfilesStore[k]?.id || '').toUpperCase() === newId)) {
                        dupKeys.add(k);
                    }
                });

                if (dupKeys.size > 0) {
                    // 安全防護：重複工號自動合併會刪除既有成員並重寫全站多日排班，僅限已解鎖管理員執行
                    if (!window.isAdminUnlocked?.()) {
                        window.showToast?.(`⚠️ 工號「${newId}」已被其他成員使用，合併重複成員需先解鎖管理員`, true);
                        return false;
                    }
                    dupKeys.forEach(dupKey => {
                        const otherList = isClean ? csMembersStore : cleanMembersStore;
                        if (otherList.includes(dupKey)) return;
                        const dupProf = memberProfilesStore[dupKey];
                        if (dupProf && dupProf.id && dupProf.id.toUpperCase() !== newId) return;
                        if (!profileData.avatar && !memberProfilesStore[name]?.avatar && memberProfilesStore[dupKey]?.avatar) {
                            profileData.avatar = memberProfilesStore[dupKey].avatar;
                        }
                        if (!profileData.gender && !memberProfilesStore[name]?.gender && memberProfilesStore[dupKey]?.gender) {
                            profileData.gender = memberProfilesStore[dupKey].gender;
                        }
                        if (!profileData.prefs && !memberProfilesStore[name]?.prefs?.length && memberProfilesStore[dupKey]?.prefs?.length) {
                            profileData.prefs = memberProfilesStore[dupKey].prefs;
                        }
delete memberProfilesStore[dupKey];
                        window.replaceMemberKeyEverywhere(dupKey, name);
                        hasMergedDuplicates = true;
                    });
                    list = list.filter(m => !dupKeys.has(m));
                    if (isClean) {
                        cleanMembersStore = [...list];
                        teamMembers = [...cleanMembersStore];
                        safeSetLocal('work_cache_clean_members', cleanMembersStore);
                        syncConfig('clean_team_members', { members: cleanMembersStore });
                    } else {
                        csMembersStore = [...list];
                        teamMembers = [...csMembersStore];
                        safeSetLocal('work_cache_team_members', csMembersStore);
                        syncConfig('team_members', { members: csMembersStore });
                    }
                }
            }

const hasNewAvatar = !!(profileData && typeof profileData.avatar === 'string' && profileData.avatar.startsWith('data:image'));
            const incomingAvatar = hasNewAvatar
                ? profileData.avatar
                : ((memberProfilesStore[name]?.avatar && memberProfilesStore[name].avatar.startsWith('data:image'))
                    ? memberProfilesStore[name].avatar
                    : (window._cloudAvatarsMap?.[name] || ''));

            if (incomingAvatar && typeof idbSet === 'function') {
                idbSet(`avatar_${name}`, incomingAvatar).catch(err => {
                    console.error('頭像寫入 IndexedDB 失敗:', name, err);
                });
            }

            memberProfilesStore[name] = Object.assign(
                { id: '', avatar: '', gender: '女', residency: '本地', prefs: [] },
                memberProfilesStore[name] || {},
                profileData,
                incomingAvatar ? { avatar: incomingAvatar } : {}
            );
            if (!skipLocalSave) {
                safeSetLocal('work_cache_member_profiles', memberProfilesStore);
            }

            if (hasNewAvatar && !skipCloudSync) {
                window.syncAvatarToCloud({ [name]: incomingAvatar });
            }
            if (!skipCloudSync) {
                if (hasMergedDuplicates) {
                    const cloudSlimProfiles = window.shrinkDataForLocalStorage('work_cache_member_profiles', memberProfilesStore);
                    syncConfig('member_profiles', { profiles: cloudSlimProfiles });
                } else {
                    const slimSingle = window.shrinkDataForLocalStorage('work_cache_member_profiles', { [name]: memberProfilesStore[name] })[name];
                    syncConfig('member_profiles', { profiles: { [name]: slimSingle } }, true);
                }
            }

            if (hasMergedDuplicates) {
                const todayStr = getNowInputStrs().date;
                window.syncActiveTodaySchedule();
                if (window.currentMapRole === 'clean') {
                    safeSetLocal('work_cache_clean_multiday_schedules', cleanMultiDaySchedules);
                    safeSetLocal('work_cache_clean_schedules', cleanSchedulesStore);
                    syncConfig('clean_member_schedules', { schedules: cleanSchedulesStore, multiDay: cleanMultiDaySchedules, date: todayStr });
                } else {
                    safeSetLocal('work_cache_cs_multiday_schedules', csMultiDaySchedules);
                    safeSetLocal('work_cache_member_schedules', csSchedulesStore);
                    syncConfig('member_schedules', { schedules: csSchedulesStore, multiDay: csMultiDaySchedules, date: todayStr });
                }
            }
        };

        window.syncAvatarToCloud = async (avatarsPatch) => {
            if (!window.canCurrentUserEditMembers?.()) return false;
            if (!avatarsPatch || !Object.keys(avatarsPatch).length) return false;
            const avTs = Date.now();
            window._cloudAvatarsMap = window._cloudAvatarsMap || {};
            Object.assign(window._cloudAvatarsMap, avatarsPatch);
            try { localStorage.setItem('work_cache_avatars_ts', String(avTs)); } catch (e) {}
            const ok = await syncConfig('member_avatars', { avatars: avatarsPatch, updatedAt: avTs }, true);
            await syncConfig('member_avatars_meta', { updatedAt: avTs }, true);
            return ok;
        };

        window.readAllAvatarsFromIDB = async () => {
            const result = {};
            try {
                const dbInst = await openIDB();
                await new Promise((resolve) => {
                    const tx = dbInst.transaction(IDB_STORE, 'readonly');
                    const store = tx.objectStore(IDB_STORE);
                    const range = typeof IDBKeyRange !== 'undefined' ? IDBKeyRange.bound('avatar_', 'avatar_\uffff') : undefined;
                    const keysReq = store.getAllKeys(range);
                    const valsReq = store.getAll(range);
                    tx.oncomplete = () => {
                        const keys = keysReq.result || [];
                        const vals = valsReq.result || [];
                        keys.forEach((k, idx) => {
                            const keyStr = String(k || '');
                            const val = vals[idx];
                            if (keyStr.startsWith('avatar_') && typeof val === 'string' && val.startsWith('data:image')) {
                                result[keyStr.slice('avatar_'.length)] = val;
                            }
                        });
                        resolve();
                    };
                    tx.onerror = () => resolve();
                });
            } catch (e) {}
            return result;
        };

        window.hydrateAvatarsFromIDB = async (silent = false) => {
            const localAvs = await window.readAllAvatarsFromIDB();
            window._localAvatarCount = Object.keys(localAvs).length;
            window._cloudAvatarsMap = window._cloudAvatarsMap || {};
            let changed = false;
            Object.entries(localAvs).forEach(([rawName, av]) => {
                const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(rawName) : rawName;
                window._cloudAvatarsMap[canon] = av;
                if (memberProfilesStore[canon]?.avatar !== av) {
                    memberProfilesStore[canon] = Object.assign(
                        { id: '', avatar: '', gender: '女', residency: '本地', prefs: [] },
                        memberProfilesStore[canon] || {},
                        { avatar: av }
                    );
                    changed = true;
                }
            });
            if (changed && !silent) {
                if (!$('mapPage')?.classList.contains('hidden')) window.updateMapSimulation?.();
                if ($('memberRosterModal') && !$('memberRosterModal').classList.contains('hidden')) window.renderMemberRosterListsOnly?.();
                if ($('scheduleManageModal')?.classList.contains('flex')) window.renderScheduleManager?.(true);
            }
        };

        window.updateMemberPref = (name, idx, locVal) => {
            if (!window.canCurrentUserEditMembers?.()) {
                window.showToast('🔒 目前為唯讀檢視模式', true);
                return;
            }
            const prof = window.getMemberProfile(name);
            const prefs = Array.isArray(prof.prefs) ? [...prof.prefs] : ['', '', ''];
            prefs[idx] = locVal;
            window.saveMemberProfile(name, { prefs });
            if ($('memberRosterModal') && !$('memberRosterModal').classList.contains('hidden')) window.renderMemberRosterModal();
            if ($('scheduleManageModal')?.classList.contains('flex')) window.renderScheduleManager();
        };

        window.setMemberGender = (name, gender) => {
            if (!window.canCurrentUserViewCsMap?.() && !window.isAdminUnlocked?.()) {
                window.showToast('🔒 目前為唯讀檢視模式', true);
                return;
            }
            window.saveMemberProfile(name, { gender });
            if ($('memberProfileModal') && !$('memberProfileModal').classList.contains('hidden')) {
                window.openMemberProfilePopup(name, window._currentPopupLocation);
            }
            if ($('memberRosterModal') && !$('memberRosterModal').classList.contains('hidden')) {
                window.renderMemberRosterModal();
            }
            if ($('scheduleManageModal')?.classList.contains('flex')) {
                window.renderScheduleManager();
            }
        };

        const _refreshMemberToggleUI = (name) => {
            if ($('memberProfileModal') && !$('memberProfileModal').classList.contains('hidden')) {
                window.openMemberProfilePopup(name, window._currentPopupLocation);
            }
            if ($('memberRosterModal') && !$('memberRosterModal').classList.contains('hidden')) {
                window.renderMemberRosterListsOnly();
            }
            if ($('scheduleManageModal')?.classList.contains('flex')) {
                const scrollArea = document.getElementById('scheduleGridScrollArea');
                const savedScroll = scrollArea ? scrollArea.scrollTop : 0;
                window.renderScheduleManager();
                const newScrollArea = document.getElementById('scheduleGridScrollArea');
                if (newScrollArea) newScrollArea.scrollTop = savedScroll;
            }
        };

        window.setMemberResidency = (name, residency, e) => {
            if (e) e.stopPropagation();
            if (!window.canCurrentUserEditMembers?.()) {
                window.showToast('🔒 目前為唯讀檢視模式', true);
                return;
            }
            const curProf = window.getMemberProfile(name);
            window.saveMemberProfile(name, { residency: residency || (curProf.residency === '外地' ? '本地' : '外地') });
            _refreshMemberToggleUI(name);
        };

        window.setMemberResident = (name, isResident, e) => {
            if (e) e.stopPropagation();
            if (!window.canCurrentUserEditMembers?.()) {
                window.showToast('🔒 目前為唯讀檢視模式', true);
                return;
            }
            const curProf = window.getMemberProfile(name);
            window.saveMemberProfile(name, { isResident: (typeof isResident === 'boolean') ? isResident : !curProf.isResident });
            _refreshMemberToggleUI(name);
        };

       

        window.getScheduleActiveRosterDate = () => {
            if (window.SmartSchedUI && typeof window.SmartSchedUI.getActiveDateStr === 'function') {
                const d = window.SmartSchedUI.getActiveDateStr();
                if (d) return d;
            }
            return typeof getNowInputStrs === 'function' ? getNowInputStrs().date : '';
        };

        window.getCheckedDutyList = (targetDateStr = '') => {
            const roleKey = window.currentMapRole === 'clean' ? 'clean' : 'cs';
            if (!window.activeDutyMembersFilter || typeof window.activeDutyMembersFilter !== 'object') {
                window.activeDutyMembersFilter = { cs: null, clean: null, byDate: { cs: {}, clean: {} } };
            }
            if (!Array.isArray(window.activeDutyMembersFilter[roleKey])) {
                window.activeDutyMembersFilter[roleKey] = [...teamMembers];
            }
            const dStr = String(targetDateStr || window.getScheduleActiveRosterDate() || '').trim();
            if (!dStr) return window.activeDutyMembersFilter[roleKey];
            if (!window.activeDutyMembersFilter.byDate || typeof window.activeDutyMembersFilter.byDate !== 'object') {
                window.activeDutyMembersFilter.byDate = { cs: {}, clean: {} };
            }
            if (!window.activeDutyMembersFilter.byDate[roleKey] || typeof window.activeDutyMembersFilter.byDate[roleKey] !== 'object') {
                window.activeDutyMembersFilter.byDate[roleKey] = {};
            }
            if (!Array.isArray(window.activeDutyMembersFilter.byDate[roleKey][dStr])) {
                window.activeDutyMembersFilter.byDate[roleKey][dStr] = [...window.activeDutyMembersFilter[roleKey]];
                // 清理超過 30 天的舊日期紀錄，保持資料輕量
                const keys = Object.keys(window.activeDutyMembersFilter.byDate[roleKey]).sort();
                if (keys.length > 35) {
                    keys.slice(0, keys.length - 35).forEach(oldK => delete window.activeDutyMembersFilter.byDate[roleKey][oldK]);
                }
                safeSetLocal('work_cache_duty_filter', window.activeDutyMembersFilter);
            }
            return window.activeDutyMembersFilter.byDate[roleKey][dStr];
        };

        window.updateRosterHeaderButtonsUI = () => {
            const roleKey = window.currentMapRole === 'clean' ? 'clean' : 'cs';
            const dStr = window.getScheduleActiveRosterDate ? window.getScheduleActiveRosterDate() : '';
            const list = window.getCheckedDutyList(dStr);
            const validCheckedCount = teamMembers.filter(m => list.includes(m)).length;
            const hasChecked = validCheckedCount > 0;
            if (!window.rosterOnlyCheckedMode) window.rosterOnlyCheckedMode = { cs: true, clean: true };
            const isOnlyChecked = window.rosterOnlyCheckedMode[roleKey] !== false;

            const sumEl = $('rosterDutySummary');
            if (sumEl) {
                const dateTag = dStr ? `${dStr.slice(5)} ` : '';
                sumEl.textContent = `${dateTag}已剔選：${validCheckedCount} / ${teamMembers.length} 人`;
            }

            const btnCheckAll = $('btnToggleCheckAll');
            if (btnCheckAll) {
                btnCheckAll.innerHTML = '<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg><span>取消剔選</span>';
                btnCheckAll.disabled = !hasChecked;
                btnCheckAll.className = hasChecked
                    ? 'px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-black active:scale-95 transition-all inline-flex items-center gap-1'
                    : 'px-2.5 py-1 bg-slate-100 text-slate-400 border border-slate-200 rounded-lg text-xs font-bold cursor-not-allowed inline-flex items-center gap-1';
            }

            const btnFilterMode = $('btnToggleFilterMode');
            if (btnFilterMode) {
                btnFilterMode.innerHTML = isOnlyChecked ? '🎯 僅顯示剔選' : '👁️ 顯示全部';
                btnFilterMode.className = isOnlyChecked
                    ? 'px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white border border-indigo-600 rounded-lg text-xs font-black shadow-2xs active:scale-95 transition-all'
                    : 'px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-lg text-xs font-bold active:scale-95 transition-all';
            }
        };

        window.toggleDutyMemberActive = (name, cardEl) => {
            if (!window.canCurrentUserEditMembers?.()) {
                window.showToast('🔒 目前為唯讀檢視模式，無法修改出勤名單', true);
                return;
            }
            const roleKey = window.currentMapRole === 'clean' ? 'clean' : 'cs';
            const list = window.getCheckedDutyList();
            const idx = list.indexOf(name);
            let isNowChecked = false;
            if (idx === -1) {
                list.push(name);
                isNowChecked = true;
            } else {
                list.splice(idx, 1);
                isNowChecked = false;
            }
            safeSetLocal('work_cache_duty_filter', window.activeDutyMembersFilter);
            syncConfig('duty_filter', { filter: window.activeDutyMembersFilter }); // 👈 新增：同步至雲端

            if (cardEl) {
                const chk = cardEl.querySelector('input[type="checkbox"]');
                if (chk) chk.checked = isNowChecked;
                cardEl.className = `px-1.5 py-1.5 rounded-xl border transition-all ${isNowChecked ? 'bg-white border-slate-200 shadow-2xs' : 'bg-slate-100/70 border-slate-200 opacity-50'} flex items-center justify-between gap-1`;
            } else {
                window.renderMemberRosterListsOnly();
            }
            window.updateRosterHeaderButtonsUI();
            if ($('scheduleManageModal')?.classList.contains('flex')) {
                window.renderScheduleManager();
            }
        };

        window.toggleAllDutyMembers = () => {
            if (!window.canCurrentUserEditMembers?.()) {
                window.showToast('🔒 目前為唯讀檢視模式，無法取消剔選', true);
                return;
            }
            const roleKey = window.currentMapRole === 'clean' ? 'clean' : 'cs';
            const list = window.getCheckedDutyList();
            const validCheckedCount = teamMembers.filter(m => list.includes(m)).length;
            if (validCheckedCount === 0) return;

            window.activeDutyMembersFilter[roleKey] = [];
            safeSetLocal('work_cache_duty_filter', window.activeDutyMembersFilter);
            syncConfig('duty_filter', { filter: window.activeDutyMembersFilter });
            window.renderMemberRosterListsOnly();
            window.updateRosterHeaderButtonsUI();
            if (window.lucide) lucide.createIcons({ root: modal });
            if ($('scheduleManageModal')?.classList.contains('flex')) {
                window.renderScheduleManager();
            }
            window.showToast('已取消全部剔選');
        };

        window.toggleDutyDisplayFilterMode = () => {
            const roleKey = window.currentMapRole === 'clean' ? 'clean' : 'cs';
            if (!window.rosterOnlyCheckedMode) window.rosterOnlyCheckedMode = { cs: true, clean: true };
            const nextOnlyChecked = !(window.rosterOnlyCheckedMode[roleKey] !== false);
            window.rosterOnlyCheckedMode[roleKey] = nextOnlyChecked;
            safeSetLocal('work_cache_roster_only_checked', window.rosterOnlyCheckedMode);

            window.dutyFilterModeEnabled = { cs: true, clean: true };
            window.updateRosterHeaderButtonsUI();
            window.renderMemberRosterListsOnly();
            window.showToast(nextOnlyChecked ? '🎯 僅顯示有剔選的人員' : '👁️ 已切換為顯示全部人員');
        };

        window.addTeamMemberWithGender = (gender = '女') => {
            if (!window.canCurrentUserEditMembers?.()) {
                window.showToast('🔒 目前為唯讀檢視模式，無法新增成員', true);
                return;
            }
            const isClean = window.currentMapRole === 'clean';
            document.getElementById('addTeamMemberModal')?.remove();
            const roleLabel = isClean ? '清潔' : '客服';
            const modal = document.createElement('div');
            modal.id = 'addTeamMemberModal';
            modal.className = 'fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[10490] flex items-center justify-center p-4';
            modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
            modal.innerHTML = `
                <div class="bg-white rounded-2xl p-4 w-full max-w-[330px] shadow-2xl border border-slate-200 space-y-3 animate-pop-in" onclick="event.stopPropagation()">
                    <div class="flex items-center justify-between border-b border-slate-100 pb-2">
                        <h3 class="font-black text-sm text-slate-800">新增${window.esc(gender)}性${roleLabel}成員</h3>
                        <button type="button" onclick="document.getElementById('addTeamMemberModal')?.remove()" class="text-slate-400 hover:text-slate-600 p-1">✕</button>
                    </div>
                    <p class="text-[11px] font-bold text-slate-500">請輸入成員姓名（支援括號，附帶工號請寫「姓名-工號」）：</p>
                    <input type="text" id="addTeamMemberNameInput" placeholder="例：陳大文 或 陳大文-EH0047"
                        onkeydown="if(event.key==='Enter'){event.preventDefault();window._confirmAddTeamMember('${window.jsAttr(gender)}');}"
                        class="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:border-indigo-500 focus:outline-none">
                    <div class="flex justify-end gap-1.5 pt-1">
                        <button type="button" onclick="document.getElementById('addTeamMemberModal')?.remove()" class="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold">取消</button>
                        <button type="button" onclick="window._confirmAddTeamMember('${window.jsAttr(gender)}')" class="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black active:scale-95">確認新增</button>
                    </div>
                </div>`;
            document.body.appendChild(modal);
            setTimeout(() => document.getElementById('addTeamMemberNameInput')?.focus(), 30);
        };

        window._confirmAddTeamMember = (gender = '女') => {
            if (!window.canCurrentUserEditMembers?.()) {
                window.showToast('🔒 目前為唯讀檢視模式，無法新增成員', true);
                return;
            }
            const isClean = window.currentMapRole === 'clean';
            const rawInput = document.getElementById('addTeamMemberNameInput')?.value || '';
            if (!rawInput.trim()) return window.showToast('⚠️ 請輸入成員姓名', true);
            const trimmed = rawInput.trim();
            const idMatch = trimmed.match(/^(.*?)\s*[-—_]\s*([A-Za-z]{1,4}-?\d{2,6}(?:-\d+)?)$/);
            const name = (idMatch ? idMatch[1].trim() : trimmed).replace(/[<>]/g, '');
            const staffId = idMatch ? idMatch[2].trim().toUpperCase() : '';
            if (!name) return window.showToast('⚠️ 請輸入有效的成員姓名', true);

            if (teamMembers.includes(name)) {
                window.showToast(`⚠️ 成員「${name}」已存在，請直接點鉛筆圖示編輯`, true);
                return;
            }
            document.getElementById('addTeamMemberModal')?.remove();
            teamMembers.push(name);
            const list = window.getCheckedDutyList();
            if (!list.includes(name)) list.push(name);
            safeSetLocal('work_cache_duty_filter', window.activeDutyMembersFilter);
            syncConfig('duty_filter', { filter: window.activeDutyMembersFilter });

            if (isClean) {
                cleanMembersStore = [...teamMembers];
                safeSetLocal('work_cache_clean_members', cleanMembersStore);
                syncConfig('clean_team_members', { members: cleanMembersStore });
            } else {
                csMembersStore = [...teamMembers];
                safeSetLocal('work_cache_team_members', csMembersStore);
                syncConfig('team_members', { members: csMembersStore });
            }
            window.saveMemberProfile(name, { gender, ...(staffId ? { id: staffId } : {}) });
            if ($('memberRosterModal') && !$('memberRosterModal').classList.contains('hidden')) {
                window.renderMemberRosterListsOnly();
                window.updateRosterHeaderButtonsUI();
            }
            if ($('scheduleManageModal')?.classList.contains('flex')) window.renderScheduleManager();
            window.showToast(`✅ 已新增${gender}性成員「${name}」`);
        };

        window.deleteMemberByName = (name) => {
            if (!window.isAdminUnlocked?.()) {
                window.showToast('🔒 刪除成員屬於高危操作，需先通過管理員驗證', true);
                window.openAdminAuthModal?.({ title: '管理員驗證（刪除成員）', forcePrompt: true });
                return;
            }
            window.showConfirm('刪除成員', `確定要從名單中刪除「${name}」嗎？`, () => {
                if (!window.isAdminUnlocked?.()) {
                    window.showToast('🔒 管理員驗證已過期，請重新解鎖', true);
                    return;
                }
                const idx = teamMembers.indexOf(name);
                if (idx !== -1) window.removeTeamMember(idx, true);
                const roleKey = window.currentMapRole === 'clean' ? 'clean' : 'cs';
                if (Array.isArray(window.activeDutyMembersFilter?.[roleKey])) {
                    window.activeDutyMembersFilter[roleKey] = window.activeDutyMembersFilter[roleKey].filter(m => m !== name);
                    safeSetLocal('work_cache_duty_filter', window.activeDutyMembersFilter);
                    syncConfig('duty_filter', { filter: window.activeDutyMembersFilter });
                }
                if (!csMembersStore.includes(name) && !cleanMembersStore.includes(name) && memberProfilesStore[name]) {
                    delete memberProfilesStore[name];
                    if (window._cloudAvatarsMap) delete window._cloudAvatarsMap[name];
                    idbDel(`avatar_${name}`).catch(() => {});
                    safeSetLocal('work_cache_member_profiles', memberProfilesStore);
                    const slimProfiles = window.shrinkDataForLocalStorage('work_cache_member_profiles', memberProfilesStore);
                    syncConfig('member_profiles', { profiles: slimProfiles });
                    const delTs = Date.now();
                    try { localStorage.setItem('work_cache_avatars_ts', String(delTs)); } catch (e) {}
                    if (currentUser && db && navigator.onLine && typeof deleteField === 'function') {
                        setDoc(cfgDoc('member_avatars'), { avatars: { [name]: deleteField() }, updatedAt: delTs }, { merge: true })
                            .then(() => syncConfig('member_avatars_meta', { updatedAt: delTs }, true))
                            .catch(err => console.warn('移除雲端成員頭像失敗:', err));
                    }
                }
                if (!csMembersStore.includes(name) && typeof window.getWecomNotifyConfig === 'function' && typeof window.saveWecomNotifyConfig === 'function') {
                    const wc = window.getWecomNotifyConfig();
                    if (wc?.userIds && Object.prototype.hasOwnProperty.call(wc.userIds, name)) {
                        const nextUserIds = { ...wc.userIds };
                        delete nextUserIds[name];
                        window.saveWecomNotifyConfig({ ...wc, userIds: nextUserIds });
                    }
                }
                // 僅移除被刪成員的存取紀錄，完整保留其餘成員的加鹽雜湊密碼與權限表
                if (!csMembersStore.includes(name)) {
                    const curSaved = getLocal('work_cache_user_access_passwords', null);
                    if (curSaved && curSaved.users && Object.prototype.hasOwnProperty.call(curSaved.users, name)) {
                        const nextUsers = { ...curSaved.users };
                        delete nextUsers[name];
                        const nextPayload = { ...curSaved, users: nextUsers, updatedAt: Date.now() };
                        safeSetLocal('work_cache_user_access_passwords', nextPayload);
                        syncConfig('user_access_passwords', nextPayload, false);
                    }
                }
                if ($('memberRosterModal') && !$('memberRosterModal').classList.contains('hidden')) {
                    window.renderMemberRosterListsOnly();
                    window.updateRosterHeaderButtonsUI();
                }
            });
        };

        window.parseBatchScheduleText = (text) => {
            if (!text || !text.trim()) return [];
            const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
            const results = [];
            let currentItem = null;

            for (let i = 0; i < lines.length; i++) {
                const line = lines[i];
                const timeMatches = [...line.matchAll(/(\d{1,2}:\d{2})\s*[-~～—至到–－]\s*(\d{1,2}:\d{2})/g)];
                const restMatch = !line.includes(':') && line.match(/^(?:(?:休|休息)\s*(\d+(?:\.\d+)?)\s*(?:[Hh]|小時)?|(\d+(?:\.\d+)?)\s*(?:[Hh]|小時))$/i);
                const restVal = restMatch ? parseFloat(restMatch[1] || restMatch[2]) : NaN;

                if (restMatch && currentItem) {
                    if (!isNaN(restVal)) currentItem.restHours += restVal;
                } else if (timeMatches.length > 0 && currentItem) {
                    timeMatches.forEach(m => currentItem.shifts.push(`${m[1]}-${m[2]}`));
                    const lineWithoutTime = line.replace(/(\d{1,2}:\d{2})\s*[-~～—至到–－]\s*(\d{1,2}:\d{2})/g, '');
                    const inlineRest = lineWithoutTime.match(/(\d+(?:\.\d+)?)\s*[Hh小時]/i);
                    if (inlineRest) currentItem.restHours += parseFloat(inlineRest[1]);
                } else {
                    if (currentItem) {
                        if (currentItem.shifts.length > 0) results.push(currentItem);
                        else console.warn(`批次排程略過無時段項目：${currentItem.rawId}`);
                    }
                    currentItem = {
                        rawId: line.replace(/^#/, '').trim(),
                        shifts: [],
                        restHours: 0
                    };
                }
            }
            if (currentItem) {
                if (currentItem.shifts.length > 0) results.push(currentItem);
                else console.warn(`批次排程略過無時段項目：${currentItem.rawId}`);
            }

            return results.map(item => ({
                rawId: item.rawId,
                shiftTime: item.shifts.join(', '),
                restDurationNum: item.restHours,
                restHours: item.restHours > 0 ? `${item.restHours}h` : '0h'
            }));
        };

        window.openBatchFutureScheduleModal = (defaultDate = '') => {
            if (!window.canCurrentUserEditMembers?.('clean')) {
                window.showToast('🔒 目前為唯讀檢視模式，無法使用批次排程', true);
                return;
            }
            let modal = document.getElementById('batchFutureScheduleModal');
            const isFirstOpen = !modal || modal.classList.contains('hidden');
            if (!modal) {
                modal = document.createElement('div');
                modal.id = 'batchFutureScheduleModal';
                modal.className = 'fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-[10030] flex items-center justify-center p-3 sm:p-4';
                modal.onclick = (e) => { if (e.target === modal) modal.classList.add('hidden'); };
                document.body.appendChild(modal);
            }

            const todayStr = (typeof getTodayDateStr === 'function') ? getTodayDateStr() : new Date().toISOString().slice(0, 10);
            const targetDate = defaultDate || todayStr;

            modal.innerHTML = `
                <div class="bg-white rounded-2xl p-3.5 sm:p-4 shadow-2xl border border-slate-200 w-full max-w-[420px] max-h-[92dvh] flex flex-col ${isFirstOpen ? 'animate-pop-in' : ''} relative select-none" onclick="event.stopPropagation()">
                    <div class="flex items-center justify-between pb-2 border-b border-slate-100 shrink-0">
                        <div class="flex items-center gap-1.5 min-w-0">
                            <span class="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
                            <h3 class="font-black text-sm text-slate-800">批次匯入清潔特定排程</h3>
                        </div>
                        <button type="button" onclick="document.getElementById('batchFutureScheduleModal').classList.add('hidden')" class="text-slate-400 hover:text-slate-600 p-1">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </div>

                    <div class="flex items-center justify-between gap-2 py-2 shrink-0">
                        <span class="text-xs font-bold text-slate-600">套用指定日期：</span>
                        <input type="date" id="batchTargetDateInput" value="${targetDate}" class="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-mono font-bold text-center focus:outline-none focus:border-amber-500">
                    </div>

                    <div class="text-[11px] font-bold text-slate-500 mb-1 shrink-0">
                        請在下方直接貼上工號、上下班時段與休息時數：
                    </div>

                    <textarea id="batchScheduleTextarea" placeholder="EH0041&#10;06:30-22:00&#10;4H&#10;&#10;EH0047&#10;06:30-15:30&#10;1H..." class="w-full h-48 bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-mono font-bold text-slate-800 leading-relaxed focus:outline-none focus:border-amber-500 resize-none scrollbar-hide"></textarea>

                    <div id="batchParsePreviewBox" class="mt-2 p-2 bg-amber-50/70 border border-amber-200 rounded-xl text-[10.5px] max-h-24 overflow-y-auto scrollbar-hide hidden"></div>

                    <div class="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 shrink-0">
                        <button type="button" onclick="window.previewBatchScheduleAction()" class="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold active:scale-95 transition-all">
                            預覽解析
                        </button>
                        <div class="flex items-center gap-1.5">
                            <button type="button" onclick="document.getElementById('batchFutureScheduleModal').classList.add('hidden')" class="px-3 py-1.5 bg-slate-100 text-slate-600 rounded-xl text-xs font-bold">
                                取消
                            </button>
                            <button type="button" onclick="window.applyBatchScheduleAction()" class="px-4 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-black shadow-xs active:scale-95 transition-all flex items-center gap-1">
                                <i data-lucide="check" class="w-3.5 h-3.5"></i>
                                <span>確認代入排程</span>
                            </button>
                        </div>
                    </div>
                </div>
            `;

            modal.classList.remove('hidden');
            modal.classList.add('flex');
            if (window.lucide) lucide.createIcons({ root: modal });
        };

        window.previewBatchScheduleAction = () => {
            const text = document.getElementById('batchScheduleTextarea')?.value || '';
            const parsed = window.parseBatchScheduleText(text);
            const box = document.getElementById('batchParsePreviewBox');
            if (!box) return;

            if (!parsed.length) {
                box.classList.remove('hidden');
                box.innerHTML = `<span class="text-rose-600 font-bold">⚠️ 無法辨識出有效排程，請確認格式（工號、時間如 06:30-15:30、時數如 1H）。</span>`;
                return;
            }

            box.classList.remove('hidden');
            box.innerHTML = `
                <div class="font-black text-amber-900 mb-1">已成功解析 ${parsed.length} 位人員排程：</div>
                <div class="space-y-0.5">
                    ${parsed.map(p => `
                        <div class="flex justify-between border-b border-amber-200/50 pb-0.5">
                            <span class="font-mono font-bold text-slate-800">${window.esc(p.rawId)}</span>
                            <span class="font-mono text-slate-600">${window.esc(p.shiftTime)}</span>
                            <span class="font-mono font-black text-emerald-700">休 ${window.esc(p.restHours)}</span>
                        </div>
                    `).join('')}
                </div>
            `;
        };

        window.applyBatchScheduleAction = () => {
            if (!window.canCurrentUserEditMembers?.('clean')) {
                window.showToast('🔒 目前為唯讀檢視模式，無法寫入批次排程', true);
                return;
            }
            const text = document.getElementById('batchScheduleTextarea')?.value || '';
            const targetDate = document.getElementById('batchTargetDateInput')?.value || '';
            if (!targetDate) return window.showToast('⚠️ 請選擇指定日期！', true);

            const parsed = window.parseBatchScheduleText(text);
            if (!parsed.length) return window.showToast('⚠️ 未輸入任何可解析的排程內容！', true);

            let updatedCount = 0;

            parsed.forEach(item => {
                const canonical = window.resolveMemberIdentity ? window.resolveMemberIdentity(item.rawId) : item.rawId;
                const prof = window.getMemberProfile(canonical);
                const schedules = Array.isArray(prof.futureSchedules) ? [...prof.futureSchedules] : [];

                const filtered = schedules.filter(sc => sc.date !== targetDate);
                filtered.push({
                    date: targetDate,
                    shiftTime: item.shiftTime,
                    restDurationNum: item.restDurationNum,
                    restHours: item.restHours
                });

                filtered.sort((a, b) => (a.date || '').localeCompare(b.date || ''));

                const profileUpdates = { futureSchedules: filtered };
                if (window.isStaffIdFormat(item.rawId) && (!prof.id || prof.id.trim() === '')) {
                    profileUpdates.id = item.rawId.toUpperCase();
                }

                window.saveMemberProfile(canonical, profileUpdates, true, true);

                if (!cleanMembersStore.includes(canonical)) {
                    cleanMembersStore.push(canonical);
                }

                if (!window.activeDutyMembersFilter || typeof window.activeDutyMembersFilter !== 'object') {
                    window.activeDutyMembersFilter = { cs: [...csMembersStore], clean: [...cleanMembersStore] };
                }
                if (!Array.isArray(window.activeDutyMembersFilter.clean)) {
                    window.activeDutyMembersFilter.clean = [...cleanMembersStore];
                }
                if (!window.activeDutyMembersFilter.clean.includes(canonical)) {
                    window.activeDutyMembersFilter.clean.push(canonical);
                }

                updatedCount++;
            });

            safeSetLocal('work_cache_member_profiles', memberProfilesStore);
            safeSetLocal('work_cache_duty_filter', window.activeDutyMembersFilter);
            safeSetLocal('work_cache_clean_members', cleanMembersStore);
            const cloudSlimBatchProfiles = window.shrinkDataForLocalStorage('work_cache_member_profiles', memberProfilesStore);
            syncConfig('member_profiles', { profiles: cloudSlimBatchProfiles });
            syncConfig('clean_team_members', { members: cleanMembersStore });
            syncConfig('duty_filter', { filter: window.activeDutyMembersFilter });
            if (window.currentMapRole === 'clean') {
                teamMembers = [...cleanMembersStore];
            }

            document.getElementById('batchFutureScheduleModal')?.classList.add('hidden');

            if ($('memberRosterModal') && !$('memberRosterModal').classList.contains('hidden')) {
                window.renderMemberRosterListsOnly();
                window.updateRosterHeaderButtonsUI();
            }
            if ($('scheduleManageModal')?.classList.contains('flex')) {
                window.renderScheduleManager();
            }

            window.showToast(`✅ 已成功為 ${updatedCount} 位清潔同仁代入【${targetDate}】特定排程！`);
        };


        window.openMemberRosterModal = () => {
            const eff = window.getEffectiveTabVisibilityForCurrentUser ? window.getEffectiveTabVisibilityForCurrentUser() : null;
            if (!window.isAdminUnlocked?.() && (!eff || eff.map !== true)) {
                window.showToast('🔒 此功能未開放權限', true);
                return;
            }
            if (!window.canCurrentUserViewCsMap?.() && window.currentMapRole !== 'clean') {
                window.toggleMapRoleMode?.('clean', true);
            }
            const scrollArea = document.getElementById('scheduleGridScrollArea');
            if (scrollArea) {
                window._lastSchedScrollTop = scrollArea.scrollTop;
            }

            let modal = $('memberRosterModal');
            if (!modal) {
                modal = document.createElement('div');
                modal.id = 'memberRosterModal';
                modal.className = 'fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[280] hidden flex-col items-center justify-center p-1 sm:p-4';
                document.body.appendChild(modal);
            }
            modal.onclick = null;
            window.renderMemberRosterModal();
            modal.classList.remove('hidden');
            modal.classList.add('flex');
        };

        window.closeMemberRosterModal = () => {
            const modal = $('memberRosterModal');
            if (modal) {
                modal.classList.add('hidden');
                modal.classList.remove('flex');
            }

            if ($('scheduleManageModal')?.classList.contains('flex')) {
                const scrollArea = document.getElementById('scheduleGridScrollArea');
                const savedScrollTop = (scrollArea && scrollArea.scrollTop > 0) 
                    ? scrollArea.scrollTop 
                    : window._lastSchedScrollTop;

                if (scrollArea) {
                    scrollArea.style.scrollBehavior = 'auto'; // 關閉平滑滾動，避免回滾動畫
                }

                window.renderScheduleManager();

                const newScrollArea = document.getElementById('scheduleGridScrollArea');
                if (newScrollArea && savedScrollTop !== undefined) {
                    newScrollArea.scrollTop = savedScrollTop; // 同步立即賦值，肉眼完全看不到跳頂
                }
            }
        };

        window._rosterSearchQuery = '';
        window._rosterSearchDebounceTimer = null;

        window.filterMemberRosterSearch = (val) => {
            window._rosterSearchQuery = (val || '').trim().toLowerCase();
            clearTimeout(window._rosterSearchDebounceTimer);
            window._rosterSearchDebounceTimer = setTimeout(() => {
                window._rosterSearchDebounceTimer = null;
                window.renderMemberRosterListsOnly();
            }, 150);
        };

        window.getCleanAttendanceStats = () => {
            const todayStr = (typeof getNowInputStrs === 'function') ? getNowInputStrs().date : new Date().toISOString().slice(0, 10);
            const allDates = new Set();
            const memberDates = new Map();
            const addDateFor = (rawName, dStr) => {
                if (!rawName || !dStr) return;
                const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(rawName) : String(rawName).trim();
                if (!canon || canon === '休') return;
                if (!memberDates.has(canon)) memberDates.set(canon, new Set());
                memberDates.get(canon).add(dStr);
            };

            const multiStore = cleanMultiDaySchedules || {};
            Object.keys(multiStore).forEach(dStr => {
                if (!/^\d{4}-\d{2}-\d{2}$/.test(dStr)) return;
                const list = Array.isArray(multiStore[dStr]) ? multiStore[dStr] : [];
                const dayNames = new Set();
                list.forEach(item => {
                    if (!item || !item.name || !item.locationId || !item.start || !item.end) return;
                    if (item.locationId === 'pt_7') return;
                    const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(item.name) : String(item.name).trim();
                    if (canon && canon !== '休') dayNames.add(canon);
                });
                if (dayNames.size > 0) {
                    allDates.add(dStr);
                    dayNames.forEach(canon => addDateFor(canon, dStr));
                }
            });

            const cutoff90 = window.isUsingRealClockForPrune?.() ? window.getCloudRetentionCutoffDateStr(CLOUD_HISTORY_KEEP_DAYS) : '';
            const cleanSet = new Set(Array.isArray(cleanMembersStore) ? cleanMembersStore : []);
            Object.entries(memberProfilesStore || {}).forEach(([rawKey, prof]) => {
                if (!prof || !Array.isArray(prof.futureSchedules) || !prof.futureSchedules.length) return;
                const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(rawKey) : rawKey;
                if (cleanSet.size > 0 && !cleanSet.has(canon)) return;
                prof.futureSchedules.forEach(sc => {
                    const dStr = sc?.date;
                    const st = String(sc?.shiftTime || '').trim();
                    if (!dStr || !/^\d{4}-\d{2}-\d{2}$/.test(dStr)) return;
                    if (cutoff90 && dStr < cutoff90) return;
                    if (dStr > todayStr && !allDates.has(dStr)) return;
                    if (!st || /^(休|OFF|放假|例假)$/i.test(st)) return;
                    allDates.add(dStr);
                    addDateFor(canon, dStr);
                });
            });

            const totalDays = allDates.size;
            const byMember = {};
            memberDates.forEach((dSet, canon) => {
                const days = dSet.size;
                byMember[canon] = {
                    days,
                    totalDays,
                    rate: totalDays > 0 ? Math.round((days / totalDays) * 100) : 0
                };
            });
            return { totalDays, byMember };
        };

        window.renderMemberRosterListsOnly = () => {
            const isClean = window.currentMapRole === 'clean';
            const roleKey = isClean ? 'clean' : 'cs';
            const isOnlyChecked = window.rosterOnlyCheckedMode?.[roleKey] !== false;
            const activeFilterList = window.getCheckedDutyList();
            const q = window._rosterSearchQuery || '';
            const cleanAttStats = isClean ? window.getCleanAttendanceStats() : { totalDays: 0, byMember: {} };
            const origOrderMap = new Map();
            teamMembers.forEach((m, idx) => origOrderMap.set(m, idx));
            const getCleanAtt = (name) => {
                const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(name) : name;
                return cleanAttStats.byMember[canon] || { days: 0, totalDays: cleanAttStats.totalDays, rate: 0 };
            };

            const maleMembers = [];
            const femaleMembers = [];
            teamMembers.forEach(m => {
                if (isOnlyChecked && !activeFilterList.includes(m)) return;
                const prof = window.getMemberProfile(m);
                const staffIdStr = (prof.id || '').trim().toLowerCase();
                if (q && !m.toLowerCase().includes(q) && !staffIdStr.includes(q)) return;

                if (prof.gender === '男') maleMembers.push(m);
                else femaleMembers.push(m);
            });

            const sortRosterMembers = (arr) => arr.sort((a, b) => {
                const resDiff = (window.getMemberProfile(b).isResident ? 1 : 0) - (window.getMemberProfile(a).isResident ? 1 : 0);
                if (resDiff !== 0) return resDiff;
                if (isClean) {
                    const attDiff = getCleanAtt(b).days - getCleanAtt(a).days;
                    if (attDiff !== 0) return attDiff;
                }
                return (origOrderMap.get(a) ?? 0) - (origOrderMap.get(b) ?? 0);
            });
            sortRosterMembers(maleMembers);
            sortRosterMembers(femaleMembers);

            const renderMemberCard = (name) => {
                const prof = window.getMemberProfile(name);
                const col = window.getMemberColorClass(name);
                const safeName = window.jsAttr(name);
                const isChecked = activeFilterList.includes(name);
                const staffIdStr = (prof.id || '').trim();
                const displayTitle = staffIdStr && staffIdStr.toUpperCase() !== name.toUpperCase()
                    ? `${window.esc(name)}-<span class="font-mono text-[10.5px] text-slate-600">${window.esc(staffIdStr)}</span>`
                    : `${window.esc(name)}`;

                const isCleanRole = window.currentMapRole === 'clean';
                const avatarHtml = isCleanRole
                    ? window.buildCleanAvatarBadgeHtml(prof, { sizeCls: 'w-7 h-7', haloInset: '-inset-[2px]' })
                    : (prof.avatar
                        ? `<img src="${window.escAttr(window.sanitizeSafeImgSrc ? window.sanitizeSafeImgSrc(prof.avatar) : prof.avatar)}" class="w-7 h-7 rounded-full object-cover border border-slate-300 shrink-0 shadow-2xs bg-[#fdfbf7]">`
                        : `<div class="w-7 h-7 rounded-full ${col.bg} ${col.border} border flex items-center justify-center shrink-0 shadow-2xs"><i data-lucide="user" class="w-3.5 h-3.5 text-slate-700"></i></div>`);

                const cardOpacityCls = isChecked
                    ? 'bg-white border-slate-200 shadow-2xs'
                    : 'bg-slate-100/70 border-slate-200 opacity-50';

                const resType = prof.residency || '本地';
                const isResident = !!prof.isResident;
                const attInfo = isCleanRole ? getCleanAtt(name) : null;
                const attBadgeCls = !attInfo ? ''
                    : attInfo.rate >= 80 ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : attInfo.rate >= 50 ? 'bg-sky-50 text-sky-700 border-sky-200'
                    : attInfo.rate > 0 ? 'bg-slate-100 text-slate-600 border-slate-200'
                    : 'bg-slate-50 text-slate-400 border-slate-200';
                const attBadgeHtml = (isCleanRole && cleanAttStats.totalDays > 0)
                    ? `<span class="px-1 py-0.5 rounded-md text-[9.5px] font-mono font-black border shrink-0 ${attBadgeCls}" title="歷史出勤：${attInfo.days}/${attInfo.totalDays} 天（${attInfo.rate}%）">${attInfo.rate}%</span>`
                    : '';
                const canEditRoster = !!window.canCurrentUserEditMembers?.();
                const isAdminUser = !!window.isAdminUnlocked?.();
                const residentBtnHtml = canEditRoster
                    ? `<button type="button" onclick="window.setMemberResident('${safeName}', null, event)" class="w-5 h-5 rounded-md flex items-center justify-center text-sm leading-none transition-all active:scale-90 shrink-0 ${isResident ? 'text-amber-500 hover:bg-amber-50' : 'text-slate-300 hover:text-amber-400 hover:bg-slate-100'}" title="${isCleanRole ? '點擊切換常駐（常駐置頂並依出勤率由高至低排序）' : '點擊切換常駐（常駐人員自動置頂）'}">${isResident ? '★' : '☆'}</button>`
                    : (isResident ? '<span class="w-5 h-5 flex items-center justify-center text-sm text-amber-500 shrink-0" title="常駐">★</span>' : '');
                const residencyBtnHtml = isCleanRole
                    ? (canEditRoster
                        ? `<button type="button" onclick="window.setMemberResidency('${safeName}', null, event)" class="px-1 py-0.5 rounded-md text-[9.5px] font-black border transition-all active:scale-95 shrink-0 ${resType === '外地' ? 'bg-amber-500 text-white border-amber-600 shadow-2xs' : 'bg-teal-50 text-teal-700 border-teal-300 hover:bg-teal-100'}" title="點擊切換：本地人 / 外地人">${resType}人</button>`
                        : `<span class="px-1 py-0.5 rounded-md text-[9.5px] font-black border shrink-0 ${resType === '外地' ? 'bg-amber-500 text-white border-amber-600' : 'bg-teal-50 text-teal-700 border-teal-300'}">${resType}人</span>`)
                    : '';

                return `
                <div class="px-1.5 py-1.5 rounded-xl border transition-all ${cardOpacityCls} flex items-center justify-between gap-1">
                    <div class="flex items-center gap-1.5 min-w-0 flex-1 ${canEditRoster ? 'cursor-pointer' : 'cursor-default'} select-none" ${canEditRoster ? `onclick="window.toggleDutyMemberActive('${safeName}', this.parentElement)" title="點擊勾選/取消當日出勤"` : ''}>
                        <input type="checkbox" ${isChecked ? 'checked' : ''} ${canEditRoster ? '' : 'disabled'} class="w-3.5 h-3.5 rounded text-emerald-600 pointer-events-none shrink-0">
                        ${avatarHtml}
                        <span class="font-black text-[11.5px] text-slate-900 ${col.bg} px-1.5 py-0.5 rounded-md border ${col.border} truncate">${displayTitle}</span>
                    </div>
                    <div class="flex items-center gap-0.5 shrink-0">
                        ${attBadgeHtml}
                        ${residentBtnHtml}
                        ${residencyBtnHtml}
                        <button type="button" onclick="window.openMemberProfilePopup('${safeName}', '人員名單設定')" class="p-1 rounded-lg bg-slate-50 hover:bg-blue-50 text-blue-600 border border-slate-200/80 active:scale-95 transition-all" title="${canEditRoster ? '修改名稱、編號、性別、頭像與優先級' : '檢視成員資料'}"><i data-lucide="${canEditRoster ? 'edit-3' : 'eye'}" class="w-3.5 h-3.5"></i></button>
                        ${isAdminUser ? `<button type="button" onclick="window.deleteMemberByName('${safeName}')" class="p-1 rounded-lg bg-slate-50 hover:bg-red-50 text-slate-400 hover:text-red-500 border border-slate-200/80 active:scale-95 transition-all" title="刪除成員（需管理員）"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>` : ''}
                    </div>
                </div>`;
            };

            const maleListEl = $('rosterMaleList');
            const femaleListEl = $('rosterFemaleList');
            if ($('rosterMaleCount'))$('rosterMaleCount').textContent = maleMembers.length;
            if ($('rosterFemaleCount'))$('rosterFemaleCount').textContent = femaleMembers.length;

            if (maleListEl) {
                const nextMaleHtml = maleMembers.length ? maleMembers.map(m => renderMemberCard(m)).join('') : '<div class="text-center py-8 text-xs font-bold text-slate-400">無相符男性成員</div>';
                if (maleListEl._renderSig !== nextMaleHtml) {
                    const prevMaleScroll = maleListEl.scrollTop;
                    maleListEl._renderSig = nextMaleHtml;
                    maleListEl.innerHTML = nextMaleHtml;
                    if (prevMaleScroll > 0) maleListEl.scrollTop = prevMaleScroll;
                    if (window.lucide) lucide.createIcons({ root: maleListEl });
                }
            }
            if (femaleListEl) {
                const nextFemaleHtml = femaleMembers.length ? femaleMembers.map(m => renderMemberCard(m)).join('') : '<div class="text-center py-8 text-xs font-bold text-slate-400">無相符女性成員</div>';
                if (femaleListEl._renderSig !== nextFemaleHtml) {
                    const prevFemaleScroll = femaleListEl.scrollTop;
                    femaleListEl._renderSig = nextFemaleHtml;
                    femaleListEl.innerHTML = nextFemaleHtml;
                    if (prevFemaleScroll > 0) femaleListEl.scrollTop = prevFemaleScroll;
                    if (window.lucide) lucide.createIcons({ root: femaleListEl });
                }
            }
        };

        window.renderMemberRosterModal = () => {
            const modal = $('memberRosterModal');
            if (!modal) return;
            const canViewCs = !!window.canCurrentUserViewCsMap?.();
            const canEditRoster = !!window.canCurrentUserEditMembers?.();
            if (!canViewCs && window.currentMapRole !== 'clean') {
                window.toggleMapRoleMode?.('clean', true);
            }
            const isClean = window.currentMapRole === 'clean';
            const isFirstOpen = !modal.firstElementChild || modal.classList.contains('hidden');

            modal.innerHTML = `
                <div class="bg-[#fdfbf7] rounded-2xl w-full max-w-[760px] h-[94dvh] sm:h-[82dvh] max-h-[96dvh] sm:max-h-[85dvh] shadow-2xl border-2 border-slate-200 flex flex-col overflow-hidden ${isFirstOpen ? 'animate-pop-in' : ''}" onclick="event.stopPropagation()">
                    <header class="px-3 sm:px-3.5 py-2 sm:py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                        <div class="flex items-center gap-1.5 min-w-0">
                            <div class="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                                <i data-lucide="users" class="w-4 h-4"></i>
                            </div>
                            <h3 class="font-black text-sm text-slate-800 flex items-center gap-1.5 flex-wrap">
                                人員名單
                                ${canViewCs ? `
                                <div class="inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                                    <button type="button" onclick="if(window.currentMapRole!=='cs'){window.toggleMapRoleMode('cs');window.renderMemberRosterModal();}" class="px-2 py-0.5 rounded-md text-[11px] font-black transition-all ${!isClean ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-500 hover:text-slate-700'}">客服</button>
                                    <button type="button" onclick="if(window.currentMapRole!=='clean'){window.toggleMapRoleMode('clean');window.renderMemberRosterModal();}" class="px-2 py-0.5 rounded-md text-[11px] font-black transition-all ${isClean ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-500 hover:text-slate-700'}">清潔</button>
                                </div>` : `<span class="text-[11px] font-black px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">清潔</span>`}
                                <span id="rosterDutySummary" class="text-[11px] font-bold px-2 py-0.2 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200"></span>
                            </h3>
                        </div>

                        <div class="flex items-center gap-1.5 flex-wrap">
                            ${canEditRoster ? `<button type="button" id="btnToggleCheckAll" onclick="window.toggleAllDutyMembers()" class="px-2.5 py-1 rounded-lg text-xs font-black active:scale-95 transition-all"></button>` : ''}
                            <button type="button" id="btnToggleFilterMode" onclick="window.toggleDutyDisplayFilterMode()" class="px-2.5 py-1 rounded-lg text-xs font-black active:scale-95 transition-all"></button>

${(isClean && canEditRoster) ? `
                            <button type="button" onclick="window.openBatchFutureScheduleModal()" class="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg text-xs font-black active:scale-95 transition-all flex items-center gap-1 shadow-2xs" title="批次貼上清潔工號、上下班時間與休息時數">
                                <i data-lucide="clipboard-paste" class="w-3.5 h-3.5 text-amber-600"></i>
                                <span>批次排程</span>
                            </button>` : ''}

                            <button type="button" onclick="window.closeMemberRosterModal()" class="p-1 text-slate-400 hover:text-slate-600 rounded-lg"><i data-lucide="x" class="w-5 h-5"></i></button>
                        </div>
                    </header>

                    <div class="px-3.5 py-2 bg-white border-b border-slate-200 shrink-0">
                        <div class="relative flex items-center w-48">
                            <i data-lucide="search" class="absolute left-3 w-4 h-4 text-slate-400"></i>
<input type="text" id="rosterSearchInput" value="${window.escAttr(window._rosterSearchQuery || '')}" oninput="window.filterMemberRosterSearch(this.value)" placeholder="搜尋姓名或編號..." class="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-8 py-1.5 text-xs font-bold text-slate-800 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none">
                            <button type="button" onclick="document.getElementById('rosterSearchInput').value=''; window.filterMemberRosterSearch('');" class="absolute right-2 text-slate-400 hover:text-slate-600 p-1">
                                <i data-lucide="x" class="w-3.5 h-3.5"></i>
                            </button>
                        </div>
                    </div>

                    <div class="flex-1 overflow-y-auto p-2.5 sm:p-3 min-h-0">
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch min-h-full">
                            <div class="bg-blue-50/40 border-2 border-blue-200/80 rounded-2xl p-2.5 flex flex-col h-full">
                                <div class="flex items-center justify-between pb-2 mb-2 border-b border-blue-200/60 shrink-0">
                                    <div class="flex items-center gap-1.5">
                                        <span class="bg-blue-600 text-white text-xs font-black px-2 py-0.5 rounded-md shadow-2xs">男</span>
                                        <span class="text-xs font-black text-blue-950">男性成員 (<span id="rosterMaleCount">0</span>人)</span>
                                    </div>
                                    ${canEditRoster ? `<button type="button" onclick="window.addTeamMemberWithGender('男')" class="px-2 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold flex items-center shadow-2xs active:scale-95"><i data-lucide="plus" class="w-3 h-3 mr-0.5"></i>新增男員</button>` : ''}
                                </div>
                                <div id="rosterMaleList" class="space-y-2 flex-1"></div>
                            </div>

                            <div class="bg-rose-50/40 border-2 border-rose-200/80 rounded-2xl p-2.5 flex flex-col h-full">
                                <div class="flex items-center justify-between pb-2 mb-2 border-b border-rose-200/60 shrink-0">
                                    <div class="flex items-center gap-1.5">
                                        <span class="bg-rose-500 text-white text-xs font-black px-2 py-0.5 rounded-md shadow-2xs">女</span>
                                        <span class="text-xs font-black text-rose-950">女性成員 (<span id="rosterFemaleCount">0</span>人)</span>
                                    </div>
                                    ${canEditRoster ? `<button type="button" onclick="window.addTeamMemberWithGender('女')" class="px-2 py-1 bg-rose-500 hover:bg-rose-600 text-white rounded-lg text-[11px] font-bold flex items-center shadow-2xs active:scale-95"><i data-lucide="plus" class="w-3 h-3 mr-0.5"></i>新增女員</button>` : ''}
                                </div>
                                <div id="rosterFemaleList" class="space-y-2 flex-1"></div>
                            </div>
                        </div>
                    </div>

                    <footer class="px-3 sm:px-4 py-2 sm:py-2.5 bg-white border-t border-slate-200 flex flex-wrap justify-between items-center gap-2 shrink-0">
                        <span class="text-[11px] font-bold text-slate-500">${canEditRoster ? '💡 點擊鉛筆圖示可設定性別、員工編號與排班優先級' : '🔒 目前為唯讀檢視模式'}</span>
                        <button type="button" onclick="window.closeMemberRosterModal()" class="px-4 sm:px-5 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-black shadow-sm active:scale-95 ml-auto">
                            完成並返回排班
                        </button>
                    </footer>
                </div>
            `;
            window.renderMemberRosterListsOnly();
            window.updateRosterHeaderButtonsUI();
            if (window.lucide) lucide.createIcons({ root: modal });
        };

        window.refreshScheduleOverlapHighlights = () => {
            const modal = $('scheduleManageModal');
            if (!modal || modal.classList.contains('hidden')) return;

            const toMins = (t) => {
                const [h, m] = String(t || '').split(':').map(Number);
                return (isNaN(h) || isNaN(m)) ? null : h * 60 + m;
            };

            const parseHeaderCols = (table) => {
                const headRows = table.querySelectorAll('thead tr');
                const headRow = headRows[headRows.length - 1];
                if (!headRow) return [];
                const cols = [];
                let colCursor = 0;
                Array.from(headRow.cells || []).forEach(th => {
                    const span = Math.max(1, Number(th.colSpan) || 1);
                    const matches = (th.textContent || '').match(/\d{1,2}:\d{2}/g) || [];
                    const sM = matches[0] ? toMins(matches[0]) : null;
                    const eM = matches[1] ? toMins(matches[1]) : (sM !== null ? sM + 60 : null);
                    for (let i = 0; i < span; i++) {
                        if (sM !== null && eM !== null && span > 1) {
                            const step = (eM - sM) / span;
                            cols[colCursor + i] = { sM: Math.round(sM + step * i), eM: Math.round(sM + step * (i + 1)) };
                        } else {
                            cols[colCursor + i] = (sM !== null && eM !== null) ? { sM, eM } : null;
                        }
                    }
                    colCursor += span;
                });
                return cols;
            };

            const extractItemRange = (el, fallbackRange) => {
                const timedEl = el.dataset.start && el.dataset.end ? el : el.closest('[data-start][data-end]');
                if (timedEl) {
                    const sM = toMins(timedEl.dataset.start);
                    const eM = toMins(timedEl.dataset.end);
                    if (sM !== null && eM !== null && eM > sM) return { sM, eM };
                }
                const keyEl = (el.dataset.key || el.dataset.slotKey) ? el : el.closest('[data-key],[data-slot-key]');
                const keyStr = keyEl ? (keyEl.dataset.key || keyEl.dataset.slotKey || '') : '';
                const km = keyStr.match(/(\d{1,2}:\d{2})[_~-](\d{1,2}:\d{2})/);
                if (km) {
                    const sM = toMins(km[1]), eM = toMins(km[2]);
                    if (sM !== null && eM !== null && eM > sM) return { sM, eM };
                }
                return fallbackRange;
            };

            modal.querySelectorAll('table').forEach(table => {
                const allItems = Array.from(table.querySelectorAll('tbody .sub-line-item'));
                if (!allItems.length) return;

                const headerCols = parseHeaderCols(table);
                const byPerson = new Map();

                Array.from(table.querySelectorAll('tbody tr')).forEach((tr, rowIdx) => {
                    const firstCellText = (tr.cells[0]?.textContent || '').replace(/\s+/g, '');
                    const locId = tr.dataset.loc || tr.dataset.locId || '';
                    const isMobile = locId === 'pt_6' || firstCellText.includes('機動');
                    const isRest = locId === 'pt_7' || firstCellText.includes('休息');

                    let colCursor = 0;
                    Array.from(tr.cells || []).forEach(td => {
                        const span = Math.max(1, Number(td.colSpan) || 1);
                        if (colCursor > 0) {
                            const fallbackRange = headerCols[colCursor] || null;
                            td.querySelectorAll('.sub-line-item').forEach(el => {
                                const rawName = (el.dataset.name || '').trim();
                                if (!rawName) return;
                                const range = extractItemRange(el, fallbackRange);
                                if (!range) return;
                                const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(rawName) : rawName;
                                if (!byPerson.has(canon)) byPerson.set(canon, []);
                                byPerson.get(canon).push({
                                    el,
                                    canon,
                                    rowIdx,
                                    rowLabel: firstCellText || locId || `第${rowIdx + 1}列`,
                                    isMobile,
                                    isRest,
                                    sM: range.sM,
                                    eM: range.eM
                                });
                            });
                        }
                        colCursor += span;
                    });
                });

                const conflictReasonMap = new Map();
                byPerson.forEach((entries) => {
                    if (entries.length < 2) return;
                    entries.forEach(a => {
                        const overlaps = entries.filter(b => b.el !== a.el && a.sM < b.eM && b.sM < a.eM);
                        if (!overlaps.length) return;

                        const nonMobileRows = new Set(overlaps.filter(x => !x.isMobile).map(x => x.rowIdx));
                        const realConflicts = overlaps.filter(b => {
                            if (b.rowIdx === a.rowIdx) return true;
                            const ovEnd = Math.min(a.eM, b.eM);
                            if (a.isMobile) {
                                return ovEnd > 8 * 60 || b.isRest || nonMobileRows.size > 1;
                            }
                            return !b.isMobile || a.isRest || ovEnd > 8 * 60;
                        });

                        if (realConflicts.length > 0) {
                            const locNames = Array.from(new Set([a.rowLabel, ...realConflicts.map(x => x.rowLabel)]));
                            conflictReasonMap.set(a.el, `⚠️ 疊位提醒：${a.canon} 同時出現在【${locNames.join('、')}】`);
                        }
                    });
                });

                allItems.forEach(el => {
                    const reason = conflictReasonMap.get(el);
                    if (reason) {
                        if (!el.classList.contains('slot-overlap-warn')) el.classList.add('slot-overlap-warn');
                        if (el.getAttribute('title') !== reason) el.setAttribute('title', reason);
                    } else {
                        if (el.classList.contains('slot-overlap-warn')) el.classList.remove('slot-overlap-warn');
                        if (el.getAttribute('title')?.startsWith('⚠️ 疊位提醒：')) el.removeAttribute('title');
                    }
                });
            });
        };

        (function initScheduleOverlapObserver() {
            const bind = () => {
                const modal = $('scheduleManageModal');
                if (!modal || modal._overlapObsBound) return;
                modal._overlapObsBound = true;
                let rafId = 0;
                const scheduleCheck = () => {
                    if (rafId) return;
                    rafId = requestAnimationFrame(() => {
                        rafId = 0;
                        window.refreshScheduleOverlapHighlights();
                    });
                };
                const obs = new MutationObserver(scheduleCheck);
                obs.observe(modal, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-name'] });
                scheduleCheck();
            };
            if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, { once: true });
            else bind();
        })();

        window.getCleanScheduleSlots = () => {
            const slots = [{
                start: '06:00',
                end: '07:00',
                label: '06:00~07:00',
                isHalf: false
            }];
            let curMins = 7 * 60;      // 07:00
            const endMins = 20 * 60;   // 20:00
            
            while (curMins < endMins) {
                const nextMins = curMins + 30;
                const sH = String(Math.floor(curMins / 60)).padStart(2, '0');
                const sM = String(curMins % 60).padStart(2, '0');
                const eH = String(Math.floor(nextMins / 60)).padStart(2, '0');
                const eM = String(nextMins % 60).padStart(2, '0');
                slots.push({
                    start: `${sH}:${sM}`,
                    end: `${eH}:${eM}`,
                    label: `${sH}:${sM}`,
                    isHalf: true
                });
                curMins = nextMins;
            }
            
            slots.push({
                start: '20:00',
                end: '22:00',
                label: '20:00~22:00',
                isHalf: false
            });
            return slots;
        };

        const _readSquareImageDataUrl = (file, size, quality) => new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                const img = new Image();
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    canvas.width = size;
                    canvas.height = size;
                    const ctx = canvas.getContext('2d');
                    ctx.fillStyle = '#fdfbf7';
                    ctx.fillRect(0, 0, size, size);
                    const minSide = Math.min(img.width, img.height);
                    ctx.drawImage(img, (img.width - minSide) / 2, (img.height - minSide) / 2, minSide, minSide, 0, 0, size, size);
                    const outUrl = canvas.toDataURL('image/jpeg', quality);
                    canvas.width = 0;
                    canvas.height = 0;
                    resolve(outUrl);
                };
                img.onerror = () => reject(new Error('圖片讀取失敗'));
                img.src = e.target.result;
            };
            reader.onerror = () => reject(new Error('檔案讀取失敗'));
            reader.readAsDataURL(file);
        });

        window.handleUploadMemberAvatar = async (name, input) => {
            if (!window.canCurrentUserViewCsMap?.() && !window.isAdminUnlocked?.()) {
                if (input) input.value = '';
                window.showToast('🔒 目前為唯讀檢視模式', true);
                return;
            }
            const file = input.files?.[0];
            if (!file) return;
            if (!file.type.startsWith('image/')) {
                input.value = '';
                return window.showToast('⚠️ 請選擇圖片檔案', true);
            }
            if (file.size > 10 * 1024 * 1024) {
                input.value = '';
                return window.showToast('⚠️ 圖片檔案過大（上限 10MB）', true);
            }

            try {
                const avatarDataUrl = await _readSquareImageDataUrl(file, 120, 0.85);

                window.saveMemberProfile(name, { avatar: avatarDataUrl });
window.openMemberProfilePopup(name, window._currentPopupLocation);

                window.updateMapSimulation();
                if ($('memberRosterModal') && !$('memberRosterModal').classList.contains('hidden')) window.renderMemberRosterModal();
                if ($('scheduleManageModal')?.classList.contains('flex')) window.renderScheduleManager();
                window.showToast(`✅ 已更新 ${name} 的個人頭像！`);
            } catch (err) {
                console.error('頭像上傳失敗:', err);
                window.showToast('⚠️ 頭像上傳失敗，請重試', true);
            } finally {
                input.value = '';
            }
        };

        window.confirmRenameMember = async (oldName) => {
            if (!window.canCurrentUserViewCsMap?.() && !window.isAdminUnlocked?.()) {
                window.showToast('🔒 目前為唯讀檢視模式', true);
                return;
            }
            const input = $('popupMemberNameInput');
            if (!input) return;
            const newName = input.value.trim().replace(/^#/, '').replace(/[<>]/g, '');

            if (!newName) {
                window.showToast("⚠️ 姓名不能為空", true);
                input.value = oldName;
                return;
            }
            if (newName === oldName) {
                window.showToast("⚠️ 名稱沒有改變");
                return;
            }

            const isClean = window.currentMapRole === 'clean';

            const oldProf = memberProfilesStore[oldName] || { id: '', avatar: '', gender: '女', residency: '本地', prefs: [] };
            const targetProf = memberProfilesStore[newName] || {};

            let preservedId = oldProf.id || targetProf.id || '';
            if (!preservedId && window.isStaffIdFormat(oldName)) {
                preservedId = oldName.trim().toUpperCase();
            }

            memberProfilesStore[newName] = {
                id: preservedId,
                avatar: oldProf.avatar || targetProf.avatar || '',
                gender: oldProf.gender || targetProf.gender || '女',
                residency: oldProf.residency || targetProf.residency || '本地',
                isResident: oldProf.isResident !== undefined ? !!oldProf.isResident : !!targetProf.isResident,
                prefs: (oldProf.prefs && oldProf.prefs.length) ? oldProf.prefs : (targetProf.prefs || []),
                fixedShiftTime: oldProf.fixedShiftTime || targetProf.fixedShiftTime || '',
                fixedRestHours: oldProf.fixedRestHours !== undefined ? oldProf.fixedRestHours : (targetProf.fixedRestHours ?? ''),
                idealRestTime: oldProf.idealRestTime || targetProf.idealRestTime || '',
                futureSchedules: oldProf.futureSchedules || targetProf.futureSchedules || []
            };
            delete memberProfilesStore[oldName];
            safeSetLocal('work_cache_member_profiles', memberProfilesStore);
            idbGet(`avatar_${oldName}`).then(oldAv => {
                if (oldAv) return idbSet(`avatar_${newName}`, oldAv).then(() => idbDel(`avatar_${oldName}`));
            }).catch(err => console.error('遷移成員頭像備份失敗:', err));

            if (activeGridMember === oldName) {
                activeGridMember = newName;
            }

            csMembersStore = Array.from(new Set(csMembersStore.map(m => m === oldName ? newName : m)));
            cleanMembersStore = Array.from(new Set(cleanMembersStore.map(m => m === oldName ? newName : m)));
            teamMembers = isClean ? [...cleanMembersStore] : [...csMembersStore];

            safeSetLocal('work_cache_team_members', csMembersStore);
            safeSetLocal('work_cache_clean_members', cleanMembersStore);

            if (window.activeDutyMembersFilter) {
                ['cs', 'clean'].forEach(role => {
                    if (Array.isArray(window.activeDutyMembersFilter[role])) {
                        window.activeDutyMembersFilter[role] = Array.from(new Set(
                            window.activeDutyMembersFilter[role].map(m => m === oldName ? newName : m)
                        ));
                    }
                });
                safeSetLocal('work_cache_duty_filter', window.activeDutyMembersFilter);
            }

            window.replaceMemberKeyEverywhere(oldName, newName);

            if (window._tempGridValues) {
                Object.keys(window._tempGridValues).forEach(k => {
                    const val = window._tempGridValues[k];
                    if (val && typeof val === 'string' && val.includes(oldName)) {
                        const lines = val.split('\n').map(item => item.trim() === oldName ? newName : item);
                        window._tempGridValues[k] = lines.join('\n');
                    }
                });
            }

            const todayStr = getNowInputStrs().date;
            window.syncActiveTodaySchedule();
            safeSetLocal('work_cache_clean_multiday_schedules', cleanMultiDaySchedules);
            safeSetLocal('work_cache_clean_schedules', cleanSchedulesStore);
            safeSetLocal('work_cache_cs_multiday_schedules', csMultiDaySchedules);
            safeSetLocal('work_cache_member_schedules', csSchedulesStore);

            const curId = (memberProfilesStore[newName]?.id || '').trim().toUpperCase();
            if (curId) {
                Object.keys(memberProfilesStore).forEach(k => {
                    if (k !== newName && (k.toUpperCase() === curId || (memberProfilesStore[k]?.id || '').trim().toUpperCase() === curId)) {
                        delete memberProfilesStore[k];
                        window.replaceMemberKeyEverywhere(k, newName);
                    }
                });
                safeSetLocal('work_cache_member_profiles', memberProfilesStore);
            }

            document.getElementById('memberProfileModal')?.classList.add('hidden');
            window.updateMapSimulation();
            window.showToast(`✅ 已將「${oldName}」修改為「${newName}」（已儲存並同步）`);

            if (typeof window.getWecomNotifyConfig === 'function' && typeof window.saveWecomNotifyConfig === 'function') {
                const wc = window.getWecomNotifyConfig();
                if (wc?.userIds && Object.prototype.hasOwnProperty.call(wc.userIds, oldName)) {
                    const nextUserIds = { ...wc.userIds };
                    if (!nextUserIds[newName]) nextUserIds[newName] = nextUserIds[oldName];
                    delete nextUserIds[oldName];
                    window.saveWecomNotifyConfig({ ...wc, userIds: nextUserIds });
                }
            }
            if (typeof window.getUserAccessConfig === 'function' && typeof window.saveUserAccessConfig === 'function') {
                const uCfg = window.getUserAccessConfig();
                if (uCfg?.users && Object.prototype.hasOwnProperty.call(uCfg.users, oldName)) {
                    const nextPwdMap = {};
                    Object.keys(uCfg.users).forEach(k => {
                        const pwd = uCfg.users[k]?.password;
                        if (!pwd) return;
                        if (k === oldName) {
                            if (!nextPwdMap[newName]) nextPwdMap[newName] = pwd;
                        } else {
                            nextPwdMap[k] = pwd;
                        }
                    });
                    window.saveUserAccessConfig(nextPwdMap).catch(() => {});
                }
            }

            if (currentUser && db) {
                syncConfig('team_members', { members: csMembersStore });
                syncConfig('clean_team_members', { members: cleanMembersStore });
                syncConfig('duty_filter', { filter: window.activeDutyMembersFilter });
                syncConfig('cs_weekly_roster', { roster: window.csWeeklyRosterStore, presets: window.csShiftPresets });
                syncConfig('clean_member_schedules', { schedules: cleanSchedulesStore, multiDay: cleanMultiDaySchedules, date: todayStr });
                syncConfig('member_schedules', { schedules: csSchedulesStore, multiDay: csMultiDaySchedules, date: todayStr });
                const cloudSlimProfiles = window.shrinkDataForLocalStorage('work_cache_member_profiles', memberProfilesStore);
                syncConfig('member_profiles', { profiles: cloudSlimProfiles }, false);
                const renamedAv = memberProfilesStore[newName]?.avatar || window._cloudAvatarsMap?.[oldName] || '';
                if (typeof renamedAv === 'string' && renamedAv.startsWith('data:image')) {
                    memberProfilesStore[newName].avatar = renamedAv;
                    if (window._cloudAvatarsMap) delete window._cloudAvatarsMap[oldName];
                    window.syncAvatarToCloud({ [newName]: renamedAv });
                    if (navigator.onLine && typeof deleteField === 'function') {
                        const delTs = Date.now();
                        setDoc(cfgDoc('member_avatars'), { avatars: { [oldName]: deleteField() }, updatedAt: delTs }, { merge: true })
                            .then(() => syncConfig('member_avatars_meta', { updatedAt: delTs }, true))
                            .catch(err => console.warn('移除舊成員雲端頭像失敗:', err));
                    }
                }
            }

            if ($('memberRosterModal') && !$('memberRosterModal').classList.contains('hidden')) {
                window.renderMemberRosterModal();
            }

            if ($('scheduleManageModal')?.classList.contains('flex')) {
                window.renderScheduleManager(true);
                if (activeGridMember) {
                    window.selectGridMember(activeGridMember);
                }
            }
        };




        window.setMemberRoleCategory = (name, targetRole) => {
            if (!window.canCurrentUserEditMembers?.('cs')) {
                window.showToast('🔒 目前為唯讀檢視模式，無法調整成員組別', true);
                return;
            }
            const canonical = window.resolveMemberIdentity ? window.resolveMemberIdentity(name) : name;
            
csMembersStore = csMembersStore.filter(m => m !== canonical);
            cleanMembersStore = cleanMembersStore.filter(m => m !== canonical);

            if (targetRole === 'clean') {
                if (!cleanMembersStore.includes(canonical)) cleanMembersStore.push(canonical);
            } else {
                if (!csMembersStore.includes(canonical)) csMembersStore.push(canonical);
            }

            const fromRole = targetRole === 'clean' ? 'cs' : 'clean';
            if (window.activeDutyMembersFilter) {
                if (Array.isArray(window.activeDutyMembersFilter[fromRole])) {
                    window.activeDutyMembersFilter[fromRole] = window.activeDutyMembersFilter[fromRole].filter(m => m !== canonical);
                }
                if (Array.isArray(window.activeDutyMembersFilter[targetRole]) && !window.activeDutyMembersFilter[targetRole].includes(canonical)) {
                    window.activeDutyMembersFilter[targetRole].push(canonical);
                }
                safeSetLocal('work_cache_duty_filter', window.activeDutyMembersFilter);
                syncConfig('duty_filter', { filter: window.activeDutyMembersFilter });
            }
            if (memberProfilesStore[canonical]) {
                memberProfilesStore[canonical].prefs = [];
                safeSetLocal('work_cache_member_profiles', memberProfilesStore);
                syncConfig('member_profiles', { profiles: window.shrinkDataForLocalStorage('work_cache_member_profiles', memberProfilesStore) });
            }

            safeSetLocal('work_cache_team_members', csMembersStore);
            safeSetLocal('work_cache_clean_members', cleanMembersStore);
            syncConfig('team_members', { members: csMembersStore });
            syncConfig('clean_team_members', { members: cleanMembersStore });

            teamMembers = (window.currentMapRole === 'clean') ? [...cleanMembersStore] : [...csMembersStore];

            if ($('memberProfileModal') && !$('memberProfileModal').classList.contains('hidden')) {
                window.openMemberProfilePopup(canonical, window._currentPopupLocation);
            }
            if ($('memberRosterModal') && !$('memberRosterModal').classList.contains('hidden')) {
                window.renderMemberRosterListsOnly();
                window.updateRosterHeaderButtonsUI();
            }
            if ($('scheduleManageModal')?.classList.contains('flex')) {
                window.renderScheduleManager();
            }

            window.showToast(`✅ 已將「${canonical}」成功歸類至【${targetRole === 'clean' ? '清潔' : '客服'}】名單！`);
        };

        window._parseTimeRangeMins = (str) => {
            if (!str) return 0;
            const norm = String(str).replace(/[～~—–－至到]/g, '-').replace(/：/g, ':');
            const regex = /(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/g;
            let total = 0, m;
            while ((m = regex.exec(norm)) !== null) {
                const sH = Number(m[1]), sM = Number(m[2]), eH = Number(m[3]), eM = Number(m[4]);
                if (sM > 59 || eM > 59 || sH > 24 || eH > 24) continue;
                const sTot = sH * 60 + sM, eTot = eH * 60 + eM;
                if (eTot > sTot) total += (eTot - sTot);
            }
            return total;
        };

        window._refreshOpenPersonTables = () => {
            if ($('scheduleManageModal')?.classList.contains('flex') && typeof window.renderScheduleManager === 'function') {
                window.renderScheduleManager(true);
            }
            window.SmartSchedUI?.refreshLeftDrawerOnly?.();
        };

        window.calcAndSaveFixedShift = (memberName, shouldSave = false) => {
            const inputs = Array.from(document.querySelectorAll('.fixed-shift-input'));
            const tag = document.getElementById('fixedShiftHoursTag');
            const values = inputs.map(inp => inp.value.trim());

            let totalMinutes = 0;
            values.forEach(v => { totalMinutes += window._parseTimeRangeMins(v); });
            const totalHours = parseFloat((totalMinutes / 60).toFixed(2));
            if (tag) tag.innerText = totalHours > 0 ? `${totalHours}h` : '常態';

            if (shouldSave && memberName) {
                if (!window.canCurrentUserEditMembers?.()) {
                    window.showToast('🔒 目前為唯讀檢視模式，無法修改固定上班時間', true);
                    return;
                }
                const combined = values.filter(Boolean).join(', ');
                window.saveMemberProfile(memberName, { fixedShiftTime: combined });
                window._refreshOpenPersonTables();
                window.showToast(combined ? `✅ 已儲存固定上班時間（共 ${totalHours}h）` : '🧹 已恢復常態上班時間');
            }
        };

        window.addFixedShiftSlot = (memberName) => {
            if (!window.canCurrentUserEditMembers?.()) {
                window.showToast('🔒 目前為唯讀檢視模式', true);
                return;
            }
            const inputs = Array.from(document.querySelectorAll('.fixed-shift-input')).map(i => i.value.trim());
            inputs.push('');
            window._tempFixedShiftSlots = inputs;
            window.openMemberProfilePopup(memberName, window._currentPopupLocation);
        };

        window.removeFixedShiftSlot = (memberName, idx) => {
            if (!window.canCurrentUserEditMembers?.()) {
                window.showToast('🔒 目前為唯讀檢視模式', true);
                return;
            }
            const inputs = Array.from(document.querySelectorAll('.fixed-shift-input')).map(i => i.value.trim());
            if (inputs.length <= 1) {
                inputs[0] = '';
            } else {
                inputs.splice(idx, 1);
            }
            window._tempFixedShiftSlots = inputs;
            const combined = inputs.filter(Boolean).join(', ');
            window.saveMemberProfile(memberName, { fixedShiftTime: combined });
            window._refreshOpenPersonTables();
            window.openMemberProfilePopup(memberName, window._currentPopupLocation);
        };

        window.calcAndSaveFixedRest = (memberName, shouldSave = false) => {
            const inp = document.getElementById('fixedRestTimeInput');
            const tag = document.getElementById('fixedRestHoursTag');
            const val = (inp?.value || '').trim();

            const rangeMins = window._parseTimeRangeMins(val);
            let restHours = '';
            let idealRestTime = '';

            if (rangeMins > 0) {
                restHours = parseFloat((rangeMins / 60).toFixed(2));
                idealRestTime = val;
            } else if (val) {
                const numMatch = val.match(/(\d+(?:\.\d+)?)/);
                if (numMatch) {
                    const num = parseFloat(numMatch[1]);
                    if (!isNaN(num) && num >= 0) restHours = num;
                }
            }

            if (tag) {
                tag.innerText = restHours !== '' ? `${restHours}h` : '自動';
            }

            if (shouldSave && memberName) {
                if (!window.canCurrentUserEditMembers?.()) {
                    window.showToast('🔒 目前為唯讀檢視模式，無法修改固定休息時間', true);
                    return;
                }
                window.saveMemberProfile(memberName, {
                    fixedRestHours: restHours,
                    idealRestTime: idealRestTime
                });
                window._refreshOpenPersonTables();
                window.showToast(val ? `✅ 已儲存休息時間（${restHours !== '' ? restHours + 'h' : val}）` : '🧹 已恢復自動計算休息時間');
            }
        };

        window.handleTimeInputWheel = (e, inputEl, memberName = '', kind = 'range') => {
            if (!inputEl || inputEl.disabled || inputEl.readOnly) return;
            e.preventDefault();
            const dir = e.deltaY < 0 ? 1 : -1;
            const pad2 = (n) => String(Math.max(0, Math.floor(n))).padStart(2, '0');
            const toM = (s) => { const [h, m] = s.split(':').map(Number); return (h || 0) * 60 + (m || 0); };
            const fromM = (m) => `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
            const val = String(inputEl.value || '').trim().replace(/[～~—–－]/g, '-').replace(/：/g, ':');

            if (kind === 'shift' || kind === 'range') {
                const m = val.match(/^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/);
                let sM = m ? toM(m[1]) : 360; // 06:00
                let eM = m ? toM(m[2]) : 900; // 15:00
                const rect = inputEl.getBoundingClientRect();
                const adjustEnd = (e.clientX - rect.left) >= rect.width * 0.5;
                const minStart = 360;  // 06:00
                const maxEnd = 1320;   // 22:00
                const minSpan = kind === 'shift' ? 60 : 30;
                if (adjustEnd) {
                    eM = Math.max(sM + minSpan, Math.min(maxEnd, eM + dir * 30));
                } else {
                    sM = Math.max(minStart, Math.min(eM - minSpan, sM + dir * 30));
                }
                const nextVal = `${fromM(sM)}-${fromM(eM)}`;
                if (inputEl.value === nextVal) return;
                inputEl.value = nextVal;
                if (memberName) {
                    window._tempFixedShiftSlots = null;
                    window.calcAndSaveFixedShift?.(memberName, false);
                    clearTimeout(inputEl._wheelSaveTimer);
                    inputEl._wheelSaveTimer = setTimeout(() => {
                        inputEl._wheelSaveTimer = null;
                        window.calcAndSaveFixedShift?.(memberName, true);
                    }, 900);
                } else {
                    inputEl.dispatchEvent(new Event('input', { bubbles: true }));
                    clearTimeout(inputEl._wheelChangeTimer);
                    inputEl._wheelChangeTimer = setTimeout(() => {
                        inputEl._wheelChangeTimer = null;
                        inputEl.dispatchEvent(new Event('change', { bubbles: true }));
                    }, 900);
                }
            } else if (kind === 'rest') {
                const m = val.match(/^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/);
                let nextVal = inputEl.value;
                if (m) {
                    let sM = toM(m[1]), eM = toM(m[2]);
                    const dur = Math.max(30, eM - sM);
                    sM = Math.max(360, Math.min(1320 - dur, sM + dir * 30));
                    eM = sM + dur;
                    nextVal = `${fromM(sM)}-${fromM(eM)}`;
                } else {
                    const hm = val.match(/(\d+(?:\.\d+)?)/);
                    const curH = hm ? parseFloat(hm[1]) : 1;
                    const nextH = Math.max(0, Math.min(4, Math.round((curH + dir * 0.5) * 2) / 2));
                    nextVal = `${nextH}h`;
                }
                if (inputEl.value === nextVal) return;
                inputEl.value = nextVal;
                if (memberName) {
                    window.calcAndSaveFixedRest?.(memberName, false);
                    clearTimeout(inputEl._wheelSaveTimer);
                    inputEl._wheelSaveTimer = setTimeout(() => {
                        inputEl._wheelSaveTimer = null;
                        window.calcAndSaveFixedRest?.(memberName, true);
                    }, 900);
                } else {
                    inputEl.dispatchEvent(new Event('input', { bubbles: true }));
                    clearTimeout(inputEl._wheelChangeTimer);
                    inputEl._wheelChangeTimer = setTimeout(() => {
                        inputEl._wheelChangeTimer = null;
                        inputEl.dispatchEvent(new Event('change', { bubbles: true }));
                    }, 900);
                }
            }
        };

        if (!window._globalTimeWheelBound) {
            window._globalTimeWheelBound = true;
            const _pad2Wheel = (n) => String(Math.max(0, Math.floor(n))).padStart(2, '0');
            const _onTimeInputWheel = function (e) {
                const el = this;
                if (!el || el.disabled || el.readOnly) return;
                const inlineWheel = el.getAttribute('onwheel') || '';
                if (inlineWheel.includes('handleTimeInputWheel')) return;

                const adjustHHMM = (rawStr) => {
                    e.preventDefault();
                    const dir = e.deltaY < 0 ? 1 : -1;
                    const m = String(rawStr || '').match(/^(\d{1,2}):(\d{2})/);
                    let totalMins = m ? (parseInt(m[1], 10) * 60 + parseInt(m[2], 10)) : (9 * 60);
                    const rect = el.getBoundingClientRect();
                    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
                    const step = relX < 0.48 ? 60 : (e.shiftKey ? 5 : 1);
                    totalMins = ((totalMins + dir * step) % 1440 + 1440) % 1440;
                    const nextVal = `${_pad2Wheel(Math.floor(totalMins / 60))}:${_pad2Wheel(totalMins % 60)}`;
                    if (el.value !== nextVal) {
                        el.value = nextVal;
                        el.dispatchEvent(new Event('input', { bubbles: true }));
                        el.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                };

                if (el.type === 'time') {
                    adjustHHMM(el.value);
                    return;
                }

                if (el.type === 'text') {
                    const wheelKind = el.dataset.wheelTime || '';
                    const raw = String(el.value || '').trim().replace(/[～~—–－]/g, '-').replace(/：/g, ':');
                    if (wheelKind === 'rest') {
                        window.handleTimeInputWheel(e, el, '', 'rest');
                        return;
                    }
                    if (wheelKind === 'range' || /^\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}$/.test(raw)) {
                        window.handleTimeInputWheel(e, el, '', 'range');
                        return;
                    }
                    if (wheelKind === 'time' || /^\d{1,2}:\d{2}$/.test(raw)) {
                        adjustHHMM(raw);
                    }
                }
            };
            // 僅在指標移入或聚焦時間欄位時動態掛載於該 input 元素本身，徹底消除 document 層級非被動 wheel 監聽對全站合成器滾動的阻塞
            const _attachTimeWheelIfEligible = (e) => {
                const el = e.target;
                if (!el || el.tagName !== 'INPUT' || el._timeWheelAttached) return;
                if (el.type !== 'time' && el.type !== 'text') return;
                const inlineWheel = el.getAttribute('onwheel') || '';
                if (inlineWheel.includes('handleTimeInputWheel')) return;
                if (el.type === 'text') {
                    const wk = el.dataset.wheelTime || '';
                    const raw = String(el.value || '').trim().replace(/[～~—–－]/g, '-').replace(/：/g, ':');
                    const looksTime = wk === 'rest' || wk === 'range' || wk === 'time'
                        || /^\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?$/.test(raw);
                    if (!looksTime) return;
                }
                el._timeWheelAttached = true;
                el.addEventListener('wheel', _onTimeInputWheel, { passive: false });
            };
            document.addEventListener('pointerover', _attachTimeWheelIfEligible, { passive: true });
            document.addEventListener('focusin', _attachTimeWheelIfEligible, { passive: true });
        }

        // === 全站精簡浮動數字鍵盤（支援檔號搜尋、修改圖片與時間輸入，保留一鍵切換文字鍵盤） ===
        window._globalNumPadTarget = null;
        window._globalNumPadMode = 'stall'; // 'stall' | 'time'
        window._globalNumPadTimeBuf = '';
        window._globalNumPadTimeFresh = true;

        const _formatTimeBufDisplay = (buf, fallbackVal) => {
            if (!buf) return fallbackVal || '--:--';
            const d = buf.padEnd(4, '_');
            return `${d.slice(0, 2)}:${d.slice(2, 4)}`;
        };

        const _pushTimeDigit = (buf, digit) => {
            let b = String(buf || '');
            const d = String(digit);
            if (b.length >= 4) b = '';
            if (b.length === 0) {
                if (d >= '3' && d <= '9') return '0' + d;
                return d;
            }
            if (b.length === 1) {
                if (b === '2' && d > '3') return b;
                return b + d;
            }
            if (b.length === 2) {
                if (d >= '6' && d <= '9') return b + '0' + d;
                return b + d;
            }
            return b + d;
        };

        const _commitTimeBufToInput = (inp, buf, finalize = false) => {
            if (!inp) return;
            let b = String(buf || '');
            if (!b) return;
            if (finalize && b.length < 4) {
                if (b.length === 1) b = `0${b}00`;
                else if (b.length === 2) b = `${b}00`;
                else if (b.length === 3) b = `${b}0`;
            }
            if (b.length === 4) {
                const h = Math.min(23, parseInt(b.slice(0, 2), 10) || 0);
                const m = Math.min(59, parseInt(b.slice(2, 4), 10) || 0);
                const formatted = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
                if (inp.value !== formatted) {
                    inp.value = formatted;
                    inp.dispatchEvent(new Event('input', { bubbles: true }));
                    inp.dispatchEvent(new Event('change', { bubbles: true }));
                }
            }
        };

        window._pushSmartTimeDigit = _pushTimeDigit;
        window._formatSmartTimeBuf = _formatTimeBufDisplay;
        window._commitSmartTimeBuf = _commitTimeBufToInput;

        window.closeGlobalNumPad = (finalizeTime = true) => {
            if (finalizeTime && window._globalNumPadMode === 'time' && window._globalNumPadTarget && window._globalNumPadTimeBuf) {
                _commitTimeBufToInput(window._globalNumPadTarget, window._globalNumPadTimeBuf, true);
            }
            const padEl = document.getElementById('globalNumericKeypad');
            if (padEl) padEl.classList.add('hidden');
            window._globalNumPadTarget = null;
            window._globalNumPadTimeBuf = '';
            window._globalNumPadTimeFresh = true;
        };

        window.switchGlobalNumPadToText = () => {
            const inp = window._globalNumPadTarget;
            window.closeGlobalNumPad(false);
            if (!inp) return;
            inp.dataset.textModeOnce = '1';
            inp.setAttribute('inputmode', 'text');
            inp.focus();
            try {
                const len = inp.value.length;
                inp.setSelectionRange(len, len);
            } catch (_) {}
        };

        window.onGlobalNumPadPress = (key) => {
            const inp = window._globalNumPadTarget;
            if (!inp || !document.body.contains(inp)) {
                window.closeGlobalNumPad(false);
                return;
            }
            const dispEl = document.getElementById('globalNumPadPreview');

            if (window._globalNumPadMode === 'time') {
                if (key === 'NOW') {
                    const now = window.getNow ? window.getNow() : new Date();
                    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
                    inp.value = hhmm;
                    inp.dispatchEvent(new Event('input', { bubbles: true }));
                    inp.dispatchEvent(new Event('change', { bubbles: true }));
                    window._globalNumPadTimeBuf = '';
                    window._globalNumPadTimeFresh = true;
                    if (dispEl) dispEl.textContent = hhmm;
                    return;
                }
                if (key === 'CLEAR') {
                    window._globalNumPadTimeBuf = '';
                    window._globalNumPadTimeFresh = true;
                    if (dispEl) dispEl.textContent = '--:--';
                    return;
                }
                if (key === 'BACK') {
                    if (window._globalNumPadTimeFresh) {
                        const curDigits = String(inp.value || '').replace(/\D/g, '').slice(0, 4);
                        window._globalNumPadTimeBuf = curDigits.slice(0, -1);
                        window._globalNumPadTimeFresh = false;
                    } else {
                        window._globalNumPadTimeBuf = window._globalNumPadTimeBuf.slice(0, -1);
                    }
                    if (dispEl) dispEl.textContent = _formatTimeBufDisplay(window._globalNumPadTimeBuf, '--:--');
                    return;
                }
                if (/^\d$/.test(String(key))) {
                    if (window._globalNumPadTimeFresh) {
                        window._globalNumPadTimeBuf = '';
                        window._globalNumPadTimeFresh = false;
                    }
                    window._globalNumPadTimeBuf = _pushTimeDigit(window._globalNumPadTimeBuf, key);
                    if (dispEl) dispEl.textContent = _formatTimeBufDisplay(window._globalNumPadTimeBuf, inp.value || '--:--');
                    if (window._globalNumPadTimeBuf.length === 4) {
                        _commitTimeBufToInput(inp, window._globalNumPadTimeBuf, true);
                        window._globalNumPadTimeFresh = true;
                    }
                }
                return;
            }

            // stall / 檔號模式
            let val = String(inp.value || '');
            if (key === 'CLEAR') {
                val = '';
            } else if (key === 'BACK') {
                val = val.slice(0, -1);
            } else if (key === '1-' || key === 'R-' || key === 'J-') {
                const prefixRe = /^(?:1-|R-|J-)/i;
                if (prefixRe.test(val)) {
                    const curPre = val.match(prefixRe)[0].toUpperCase();
                    val = (curPre === key.toUpperCase()) ? val.replace(prefixRe, '') : (key + val.replace(prefixRe, ''));
                } else {
                    val = key + val;
                }
            } else {
                val += String(key);
            }
            inp.value = val;
            inp.dispatchEvent(new Event('input', { bubbles: true }));
            if (dispEl) dispEl.textContent = val || '---';
        };

        window.openGlobalNumPad = (inp) => {
            if (!inp) return;
            const mode = inp.dataset.numpad === 'time' ? 'time' : 'stall';
            const title = inp.dataset.numpadTitle || (mode === 'time' ? '時間數字鍵盤' : '數字鍵盤');

            let padEl = document.getElementById('globalNumericKeypad');
            if (!padEl) {
                padEl = document.createElement('div');
                padEl.id = 'globalNumericKeypad';
                padEl.className = 'hidden fixed z-[10120] select-none';
                document.body.appendChild(padEl);
            }

            const wasHidden = padEl.classList.contains('hidden');
            // 同一輸入框重複觸發 focusin + click 時不重建 DOM、不重播動畫，徹底杜絕閃動
            if (!wasHidden && window._globalNumPadTarget === inp && window._globalNumPadMode === mode) {
                const dispEl = document.getElementById('globalNumPadPreview');
                if (dispEl && window._globalNumPadTimeFresh) {
                    dispEl.textContent = inp.value || (mode === 'time' ? '--:--' : '---');
                }
                return;
            }

            window._globalNumPadTarget = inp;
            window._globalNumPadMode = mode;
            window._globalNumPadTimeBuf = '';
            window._globalNumPadTimeFresh = true;

            const isTime = mode === 'time';
            const prefixRowHtml = isTime ? '' : `
                <div class="grid grid-cols-3 gap-1.5 mb-1.5">
                    <button type="button" onmousedown="event.preventDefault()" onclick="window.onGlobalNumPadPress('1-')" class="h-[34px] rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-mono text-xs font-black active:scale-95 transition-all cursor-pointer">1- <span class="font-sans text-[10px] font-bold opacity-80">一樓</span></button>
                    <button type="button" onmousedown="event.preventDefault()" onclick="window.onGlobalNumPadPress('R-')" class="h-[34px] rounded-xl bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 font-mono text-xs font-black active:scale-95 transition-all cursor-pointer">R- <span class="font-sans text-[10px] font-bold opacity-80">地下</span></button>
                    <button type="button" onmousedown="event.preventDefault()" onclick="window.onGlobalNumPadPress('J-')" class="h-[34px] rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-mono text-xs font-black active:scale-95 transition-all cursor-pointer">J- <span class="font-sans text-[10px] font-bold opacity-80">花園</span></button>
                </div>`;
            const leftBottomBtn = isTime
                ? `<button type="button" onmousedown="event.preventDefault()" onclick="window.onGlobalNumPadPress('NOW')" class="h-[40px] rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-black active:scale-95 transition-all cursor-pointer">現在</button>`
                : `<button type="button" onmousedown="event.preventDefault()" onclick="window.onGlobalNumPadPress('CLEAR')" class="h-[40px] rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-black active:scale-95 transition-all cursor-pointer">清空</button>`;
            const textSwitchBtn = isTime
                ? `<button type="button" onmousedown="event.preventDefault()" onclick="window.onGlobalNumPadPress('CLEAR')" class="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-[11px] font-black active:scale-95 cursor-pointer">清空</button>`
                : '';

            const keyBtnCls = 'h-[40px] rounded-xl font-mono border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-[19px] font-black shadow-2xs active:bg-blue-100 active:scale-95 transition-all cursor-pointer';
            padEl.innerHTML = `
                <div class="w-full bg-[#faf8f4]/98 backdrop-blur-md rounded-2xl border-2 border-slate-300/90 shadow-[0_12px_32px_rgba(15,23,42,0.2)] p-2.5 pointer-events-auto" onclick="event.stopPropagation()">
                    <div class="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-slate-200/80">
                        <div class="flex items-center gap-1.5 min-w-0">
                            <span class="w-2 h-2 rounded-full bg-blue-500 shrink-0"></span>
                            <span class="text-[11px] font-black text-slate-600 truncate">${window.esc(title)}</span>
                            <span id="globalNumPadPreview" class="font-mono text-xs font-black text-blue-700 bg-white border border-blue-200 rounded-md px-1.5 py-0.5 leading-none truncate max-w-[96px]">${window.esc(inp.value || (isTime ? '--:--' : '---'))}</span>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                            ${textSwitchBtn}
                            <button type="button" onmousedown="event.preventDefault()" onclick="window.closeGlobalNumPad(true)" class="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-black shadow-2xs active:scale-95 cursor-pointer">完成</button>
                        </div>
                    </div>
                    ${prefixRowHtml}
                    <div class="grid grid-cols-3 gap-1.5">
                        <button type="button" onmousedown="event.preventDefault()" onclick="window.onGlobalNumPadPress('1')" class="${keyBtnCls}">1</button>
                        <button type="button" onmousedown="event.preventDefault()" onclick="window.onGlobalNumPadPress('2')" class="${keyBtnCls}">2</button>
                        <button type="button" onmousedown="event.preventDefault()" onclick="window.onGlobalNumPadPress('3')" class="${keyBtnCls}">3</button>
                        <button type="button" onmousedown="event.preventDefault()" onclick="window.onGlobalNumPadPress('4')" class="${keyBtnCls}">4</button>
                        <button type="button" onmousedown="event.preventDefault()" onclick="window.onGlobalNumPadPress('5')" class="${keyBtnCls}">5</button>
                        <button type="button" onmousedown="event.preventDefault()" onclick="window.onGlobalNumPadPress('6')" class="${keyBtnCls}">6</button>
                        <button type="button" onmousedown="event.preventDefault()" onclick="window.onGlobalNumPadPress('7')" class="${keyBtnCls}">7</button>
                        <button type="button" onmousedown="event.preventDefault()" onclick="window.onGlobalNumPadPress('8')" class="${keyBtnCls}">8</button>
                        <button type="button" onmousedown="event.preventDefault()" onclick="window.onGlobalNumPadPress('9')" class="${keyBtnCls}">9</button>
                        ${leftBottomBtn}
                        <button type="button" onmousedown="event.preventDefault()" onclick="window.onGlobalNumPadPress('0')" class="${keyBtnCls}">0</button>
                        <button type="button" onmousedown="event.preventDefault()" onclick="window.onGlobalNumPadPress('BACK')" class="h-[40px] rounded-xl font-mono border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 text-base font-black active:scale-95 transition-all cursor-pointer">⌫</button>
                    </div>
                </div>`;
            const padW = Math.min(316, window.innerWidth - 16);
            padEl.style.width = `${Math.round(padW)}px`;
            padEl.style.visibility = 'hidden';
            padEl.classList.remove('hidden');

            const rect = inp.getBoundingClientRect();
            const padH = padEl.offsetHeight || (isTime ? 240 : 280);
            const centerX = rect.left + rect.width / 2;
            const left = Math.max(8, Math.min(window.innerWidth - padW - 8, centerX - padW / 2));
            let top = rect.bottom + 8;
            if (top + padH > window.innerHeight - 10) {
                const aboveTop = rect.top - padH - 8;
                top = aboveTop >= 10 ? aboveTop : Math.max(10, window.innerHeight - padH - 10);
            }
            padEl.style.left = `${Math.round(left)}px`;
            padEl.style.top = `${Math.round(top)}px`;
            padEl.style.visibility = 'visible';
        };

        if (!window._globalNumPadEventsBound) {
            window._globalNumPadEventsBound = true;
            const handleNumPadTrigger = (e) => {
                const inp = e.target?.closest?.('input[data-numpad]');
                if (!inp || inp.disabled) return;
                if (inp.dataset.textModeOnce === '1') return;
                inp.setAttribute('inputmode', 'none');
                inp.setAttribute('autocomplete', 'off');
                if (inp.dataset.numpad === 'time' && inp.type === 'time') {
                    // 避免行動端或部分瀏覽器彈出原生時間選擇器蓋住數字鍵盤
                    if (e.type === 'click') e.preventDefault();
                }
                window.openGlobalNumPad(inp);
            };
            document.addEventListener('focusin', handleNumPadTrigger);
            document.addEventListener('click', handleNumPadTrigger);
            document.addEventListener('focusout', (e) => {
                const inp = e.target?.closest?.('input[data-numpad]');
                if (inp && inp.dataset.textModeOnce === '1') {
                    delete inp.dataset.textModeOnce;
                    inp.setAttribute('inputmode', 'none');
                }
            });
            document.addEventListener('input', (e) => {
                if (window._globalNumPadTarget && e.target === window._globalNumPadTarget) {
                    const dispEl = document.getElementById('globalNumPadPreview');
                    if (dispEl) dispEl.textContent = e.target.value || (window._globalNumPadMode === 'time' ? '--:--' : '---');
                }
            });
            document.addEventListener('mousedown', (e) => {
                const padEl = document.getElementById('globalNumericKeypad');
                if (!padEl || padEl.classList.contains('hidden')) return;
                if (padEl.contains(e.target)) return;
                if (e.target?.closest?.('input[data-numpad]')) return;
                window.closeGlobalNumPad(true);
            });
            document.addEventListener('touchstart', (e) => {
                const padEl = document.getElementById('globalNumericKeypad');
                if (!padEl || padEl.classList.contains('hidden')) return;
                if (padEl.contains(e.target)) return;
                if (e.target?.closest?.('input[data-numpad]')) return;
                window.closeGlobalNumPad(true);
            }, { passive: true });
        }

        window.openMemberProfilePopup = (name, locationName) => {
            const canonicalName = window.resolveMemberIdentity ? window.resolveMemberIdentity(name) : (name || '').trim();
            if (window._lastPopupMemberName !== canonicalName) {
                window._tempFixedShiftSlots = null;
                window._lastPopupMemberName = canonicalName;
            }
            const profile = window.getMemberProfile(canonicalName);
            window._currentPopupLocation = (locationName || '當前崗位').trim();

            let popup = $('memberProfileModal');
            const isFirstOpen = !popup || popup.classList.contains('hidden');
            if (!popup) {
                popup = document.createElement('div');
                popup.id = 'memberProfileModal';
                popup.className = 'fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[320] flex items-center justify-center p-4';
                popup.onclick = (e) => { if (e.target === popup) { window._tempFixedShiftSlots = null; popup.classList.add('hidden'); } };
                document.body.appendChild(popup);
            }

            const safeNameAttr = window.jsAttr(canonicalName);
            const prefs = profile.prefs || ['', '', ''];
            const curGender = profile.gender || '女';
            const order = ['pt_8', 'pt_9', 'pt_3', 'pt_4', 'pt_1', 'pt_5', 'pt_2', 'pt_6'];
            const locEntries = Object.entries(mapData.points)
                .filter(([k]) => k !== 'pt_7')
                .sort(([a], [b]) => (order.indexOf(a) === -1 ? 999 : order.indexOf(a)) - (order.indexOf(b) === -1 ? 999 : order.indexOf(b)));

            const legacyShift = (profile.futureSchedules && profile.futureSchedules.length > 0)
                ? (profile.futureSchedules[profile.futureSchedules.length - 1].shiftTime || '')
                : '';
            const rawFixedShift = (profile.fixedShiftTime !== undefined ? profile.fixedShiftTime : legacyShift)
                .replace(/[～~—–－]/g, '-').replace(/：/g, ':');
            const savedShiftParts = rawFixedShift.split(/[,，、/]+/).map(s => s.trim()).filter(Boolean);
            const shiftSlots = Array.isArray(window._tempFixedShiftSlots) && window._tempFixedShiftSlots.length > 0
                ? window._tempFixedShiftSlots
                : (savedShiftParts.length > 0 ? savedShiftParts : ['']);

            const curRestDisplay = profile.idealRestTime
                ? profile.idealRestTime
                : (profile.fixedRestHours !== undefined && profile.fixedRestHours !== '' ? `${profile.fixedRestHours}h` : '');

            const canEditMemberProfile = !!(window.canCurrentUserViewCsMap?.() || window.isAdminUnlocked?.());
            if (!canEditMemberProfile) {
                const safeAvRead = window.sanitizeSafeImgSrc ? window.sanitizeSafeImgSrc(profile.avatar) : (profile.avatar || '');
                popup.innerHTML = `
                <div class="bg-white rounded-2xl p-4 shadow-2xl border border-slate-200 w-full max-w-[260px] flex flex-col items-center text-center ${isFirstOpen ? 'animate-pop-in' : ''} relative" onclick="event.stopPropagation()">
                    <button type="button" onclick="window._tempFixedShiftSlots=null; document.getElementById('memberProfileModal').classList.add('hidden')" class="absolute top-2.5 right-2.5 text-slate-400 hover:text-slate-600 p-1">
                        <i data-lucide="x" class="w-4 h-4"></i>
                    </button>
                    <div class="mb-2 mt-1">
                        ${window.buildCleanAvatarBadgeHtml({ ...profile, avatar: safeAvRead }, {
                            sizeCls: 'w-20 h-20',
                            haloInset: '-inset-[3.5px]',
                            borderCls: 'border-2 border-white shadow-md'
                        })}
                    </div>
                    <div class="text-base font-black text-slate-800">${window.esc(canonicalName)}</div>
                    ${profile.id && profile.id !== canonicalName ? `<div class="text-xs font-mono font-bold text-slate-400 mt-0.5">${window.esc(profile.id)}</div>` : ''}
                    <div class="mt-2 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-bold">${window.esc(window._currentPopupLocation || '當前崗位')} · ${curGender === '男' ? '男' : '女'}</div>
                </div>`;
                popup.classList.remove('hidden');
                if (window.lucide) lucide.createIcons({ root: popup });
                return;
            }

            popup.innerHTML = `
                <div class="bg-white rounded-2xl p-4 shadow-2xl border border-slate-200 w-full max-w-[300px] flex flex-col items-center text-center ${isFirstOpen ? 'animate-pop-in' : ''} relative" onclick="event.stopPropagation()">
                    <button type="button" onclick="window._tempFixedShiftSlots=null; document.getElementById('memberProfileModal').classList.add('hidden')" class="absolute top-2.5 right-2.5 text-slate-400 hover:text-slate-600 p-1">
                        <i data-lucide="x" class="w-4 h-4"></i>
                    </button>
                    
                    <div class="relative group cursor-pointer mb-2 mt-1">
                        ${window.currentMapRole === 'clean' ? `
                            ${window.buildCleanAvatarBadgeHtml(profile, {
                                sizeCls: 'w-20 h-20',
                                haloInset: '-inset-[3.5px]',
                                borderCls: 'border-2 border-white shadow-md',
                                imgId: 'popupMemberAvatarImg'
                            })}
                            <label class="absolute inset-0 bg-black/40 text-white rounded-full flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-xs font-bold cursor-pointer z-20">
                                <i data-lucide="camera" class="w-5 h-5 mb-1"></i>
                                <span>更換頭像</span>
                                <input type="file" accept="image/*" class="hidden" onchange="window.handleUploadMemberAvatar('${safeNameAttr}', this)">
                            </label>
                        ` : `
                            <div class="w-20 h-20 rounded-2xl border-2 border-slate-200 overflow-hidden shadow-inner flex items-center justify-center bg-[#fdfbf7]">
                                ${profile.avatar 
                                    ? `<img id="popupMemberAvatarImg" src="${window.escAttr(profile.avatar)}" class="w-full h-full object-cover">` 
                                    : `<div id="popupMemberAvatarImg" class="w-full h-full flex flex-col items-center justify-center text-slate-300">
                                        <i data-lucide="user" class="w-10 h-10"></i>
                                        <span class="text-[9px] font-bold text-slate-400 mt-0.5">未上傳</span>
                                       </div>`
                                }
                            </div>
                            <label class="absolute inset-0 bg-black/40 text-white rounded-2xl flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-xs font-bold cursor-pointer">
                                <i data-lucide="camera" class="w-5 h-5 mb-1"></i>
                                <span>更換頭像</span>
                                <input type="file" accept="image/*" class="hidden" onchange="window.handleUploadMemberAvatar('${safeNameAttr}', this)">
                            </label>
                        `}
                    </div>

                    <div class="w-full mb-1.5 flex items-center gap-1">
<input type="text" id="popupMemberNameInput" value="${window.escAttr(canonicalName)}" placeholder="輸入成員姓名"
                            onkeydown="if(event.key==='Enter'){ event.preventDefault(); if(!window._isRenaming){ window._isRenaming=true; window.confirmRenameMember('${safeNameAttr}').finally(()=>{ window._isRenaming=false; }); } }"
                            class="bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-sm font-black text-slate-800 text-center flex-1 min-w-0 focus:outline-none focus:border-blue-500">
                        <button type="button" onclick="if(!window._isRenaming){ window._isRenaming=true; window.confirmRenameMember('${safeNameAttr}').finally(()=>{ window._isRenaming=false; }); }" 
                            class="bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1 rounded-lg text-xs font-bold active:scale-95 transition-all shrink-0 shadow-xs">
                            修改名稱
                        </button>
                    </div>

                    <div class="w-full mt-1.5 bg-slate-50 p-2 rounded-xl border border-slate-200 space-y-2">
                        <div class="flex items-center justify-between">
                            <span class="text-[11px] font-bold text-slate-500">性別分組：</span>
                            <div class="flex gap-1">
                                <button type="button" onclick="window.setMemberGender('${safeNameAttr}', '男')" class="px-3 py-0.5 rounded-md text-xs font-black border transition-all ${curGender === '男' ? 'bg-blue-600 text-white border-blue-600 shadow-2xs' : 'bg-white text-slate-600 border-slate-200'}">男</button>
                                <button type="button" onclick="window.setMemberGender('${safeNameAttr}', '女')" class="px-3 py-0.5 rounded-md text-xs font-black border transition-all ${curGender === '女' ? 'bg-rose-500 text-white border-rose-500 shadow-2xs' : 'bg-white text-slate-600 border-slate-200'}">女</button>
                            </div>
                        </div>

                        <div class="flex items-center justify-between">
                            <span class="text-[11px] font-bold text-slate-500">所屬分類：</span>
                            <div class="flex gap-1">
                                <button type="button" onclick="window.setMemberRoleCategory('${safeNameAttr}', 'cs')" class="px-2.5 py-0.5 rounded-md text-xs font-black border transition-all ${cleanMembersStore.includes(canonicalName) ? 'bg-white text-slate-600 border-slate-200' : 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'}">客服</button>
                                <button type="button" onclick="window.setMemberRoleCategory('${safeNameAttr}', 'clean')" class="px-2.5 py-0.5 rounded-md text-xs font-black border transition-all ${cleanMembersStore.includes(canonicalName) ? 'bg-teal-600 text-white border-teal-600 shadow-2xs' : 'bg-white text-slate-600 border-slate-200'}">清潔</button>
                            </div>
                        </div>

${profile.residency !== undefined || window.currentMapRole === 'clean' ? `
                        <div class="flex items-center justify-between">
                            <span class="text-[11px] font-bold text-slate-500">人員身分別：</span>
                            <div class="flex gap-1">
                                <button type="button" onclick="window.setMemberResidency('${safeNameAttr}', '本地', event)" class="px-2.5 py-0.5 rounded-md text-xs font-black border transition-all ${(profile.residency || '本地') === '本地' ? 'bg-teal-600 text-white border-teal-600 shadow-2xs' : 'bg-white text-slate-600 border-slate-200'}">本地人</button>
                                <button type="button" onclick="window.setMemberResidency('${safeNameAttr}', '外地', event)" class="px-2.5 py-0.5 rounded-md text-xs font-black border transition-all ${profile.residency === '外地' ? 'bg-amber-500 text-white border-amber-500 shadow-2xs' : 'bg-white text-slate-600 border-slate-200'}">外地人</button>
                            </div>
                        </div>` : ''}

                        <div class="flex items-center justify-between">
                            <span class="text-[11px] font-bold text-slate-500">是否常駐：</span>
                            <div class="flex gap-1">
                                <button type="button" onclick="window.setMemberResident('${safeNameAttr}', true, event)" class="px-2.5 py-0.5 rounded-md text-xs font-black border transition-all ${profile.isResident ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs' : 'bg-white text-slate-600 border-slate-200'}">★ 常駐</button>
                                <button type="button" onclick="window.setMemberResident('${safeNameAttr}', false, event)" class="px-2.5 py-0.5 rounded-md text-xs font-black border transition-all ${!profile.isResident ? 'bg-slate-600 text-white border-slate-600 shadow-2xs' : 'bg-white text-slate-600 border-slate-200'}">一般</button>
                            </div>
                        </div>
                        
                        <div class="flex items-center justify-between">
                            <span class="text-[11px] font-bold text-slate-500">員工編號：</span>
<input type="text" id="popupMemberIdInput" value="${window.escAttr((profile.id || '').replace(/^#/, ''))}" placeholder="例如: EH0047"
                                onchange="window.saveMemberProfile('${safeNameAttr}', { id: this.value.trim() }); window.showToast('✅ 已更新編號'); window.openMemberProfilePopup('${safeNameAttr}', window._currentPopupLocation); window.updateMapSimulation(); if(document.getElementById('memberRosterModal') && !document.getElementById('memberRosterModal').classList.contains('hidden')) window.renderMemberRosterModal(); if(document.getElementById('scheduleManageModal')?.classList.contains('flex')) window.renderScheduleManager();"
                                class="bg-white border border-slate-300 rounded-md px-2 py-0.5 text-xs font-mono font-bold text-center w-28 focus:outline-none focus:border-blue-500">
                        </div>
                    </div>

                    <div class="w-full mt-2 bg-indigo-50/60 p-2.5 rounded-xl border border-indigo-200/80 text-left space-y-2">
                        <div class="space-y-1.5 pb-2 border-b border-indigo-200/60">
                            <div class="flex items-center justify-between">
                                <span class="text-[11px] font-black text-indigo-800 flex items-center shrink-0">
                                    <i data-lucide="clock" class="w-3.5 h-3.5 mr-1 text-indigo-600"></i>固定上班時間
                                </span>
                                <div class="flex items-center gap-1">
                                    <span id="fixedShiftHoursTag" class="text-[10px] font-mono font-black text-indigo-700 bg-indigo-100 border border-indigo-300 px-1.5 py-0.2 rounded">常態</span>
                                    <button type="button" onclick="window.addFixedShiftSlot('${safeNameAttr}')" class="px-1.5 py-0.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[10px] font-black flex items-center active:scale-95">
                                        <i data-lucide="plus" class="w-2.5 h-2.5 mr-0.5"></i>新增
                                    </button>
                                </div>
                            </div>
                            <div class="space-y-1">
                                ${shiftSlots.map((slotVal, sIdx) => `
                                    <div class="flex items-center justify-between gap-1">
                                        ${shiftSlots.length > 1 ? `<span class="text-[10px] font-bold text-slate-600 shrink-0">第 ${sIdx + 1} 段：</span>` : ''}
                                        <input type="text" value="${window.escAttr(slotVal)}" placeholder="例: 06:30-15:30"
                                            onwheel="window.handleTimeInputWheel?.(event, this, '${safeNameAttr}', 'shift')"
                                            oninput="window.calcAndSaveFixedShift('${safeNameAttr}', false)"
                                            onchange="window._tempFixedShiftSlots=null; window.calcAndSaveFixedShift('${safeNameAttr}', true)"
                                            title="可輸入時間，或將滑鼠移到左／右半邊用滾輪上下快速加減 30 分鐘"
                                            class="fixed-shift-input flex-1 min-w-0 bg-white border border-indigo-300 rounded-md px-2 py-1 text-xs font-mono font-bold text-center focus:outline-none focus:border-indigo-500">
                                        <button type="button" onclick="window.removeFixedShiftSlot('${safeNameAttr}', ${sIdx})" class="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors shrink-0" title="刪除此段">
                                            <i data-lucide="trash-2" class="w-3.5 h-3.5 pointer-events-none"></i>
                                        </button>
                                    </div>
                                `).join('')}
                            </div>

                            <div class="flex items-center justify-between gap-1.5 pt-1">
                                <span class="text-[10.5px] font-black text-emerald-800 flex items-center shrink-0">
                                    <i data-lucide="coffee" class="w-3 h-3 mr-1 text-emerald-600"></i>休息時間
                                </span>
                                <input type="text" id="fixedRestTimeInput" value="${window.escAttr(curRestDisplay)}" placeholder="例: 1h 或 10:00-11:00"
                                    onwheel="window.handleTimeInputWheel?.(event, this, '${safeNameAttr}', 'rest')"
                                    oninput="window.calcAndSaveFixedRest('${safeNameAttr}', false)"
                                    onchange="window.calcAndSaveFixedRest('${safeNameAttr}', true)"
                                    title="可輸入時數或時段，或用滾輪上下快速調整（±0.5h／±30分）"
                                    class="flex-1 min-w-0 bg-white border border-emerald-300 rounded-md px-2 py-0.5 text-xs font-mono font-bold text-center focus:outline-none focus:border-emerald-500">
                                <span id="fixedRestHoursTag" class="text-[10px] font-mono font-black text-emerald-700 bg-emerald-100 border border-emerald-300 px-1.5 py-0.2 rounded shrink-0">自動</span>
                            </div>
                        </div>

                        <div class="text-[11px] font-black text-indigo-800 flex items-center pt-0.5">
                            <i data-lucide="sparkles" class="w-3.5 h-3.5 mr-1 text-indigo-600"></i>優先排班崗位 (自動排班用)
                        </div>
                        ${[0, 1, 2].map(idx => `
                            <div class="flex items-center justify-between gap-2">
                                <span class="text-[10.5px] font-bold text-slate-600 shrink-0">第 ${idx + 1} 優先：</span>
                                <select onchange="window.updateMemberPref('${safeNameAttr}',${idx}, this.value)" class="flex-1 bg-white border border-slate-300 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-800 focus:outline-none focus:border-indigo-500">
                                    <option value="">-- 未指定 --</option>
${locEntries.map(([locKey, locObj]) => `<option value="${window.esc(locKey)}" ${prefs[idx] === locKey ? 'selected' : ''}>${window.esc(locObj.name)}</option>`).join('')}
                                </select>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
            popup.classList.remove('hidden');
            if (window.lucide) lucide.createIcons({ root: popup });

            window.calcAndSaveFixedShift(canonicalName, false);
            window.calcAndSaveFixedRest(canonicalName, false);
        };

        window.get5DayScheduleDates = () => {
            const baseNow = window.getNow ? window.getNow() : new Date();
            const baseNoon = new Date(baseNow.getFullYear(), baseNow.getMonth(), baseNow.getDate(), 12, 0, 0);
            const weekNames = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
            const relLabels = { '-2': '前二日', '-1': '昨日', '0': '今日 (當日)', '1': '明日', '2': '後二日' };
            return [-2, -1, 0, 1, 2].map(offset => {
                const d = new Date(baseNoon.getTime() + offset * 86400000);
                const y = d.getFullYear();
                const m = String(d.getMonth() + 1).padStart(2, '0');
                const day = String(d.getDate()).padStart(2, '0');
                return {
                    offset,
                    dateStr: `${y}-${m}-${day}`,
                    shortDate: `${m}/${day}`,
                    weekDay: weekNames[d.getDay()],
                    relLabel: relLabels[String(offset)],
                    isToday: offset === 0
                };
            });
        };

        window.syncActiveTodaySchedule = () => {
            const todayStr = getNowInputStrs().date;
            const isClean = window.currentMapRole === 'clean';
            const multiStore = isClean ? cleanMultiDaySchedules : csMultiDaySchedules;
            memberSchedules = [...(multiStore[todayStr] || [])];
            if (isClean) cleanSchedulesStore = [...memberSchedules];
            else csSchedulesStore = [...memberSchedules];
        };

       window.toggleMapRoleMode = (forceMode, skipUnsavedConfirm = false) => {
            const _nextRole = forceMode || (window.currentMapRole === 'cs' ? 'clean' : 'cs');
            if (_nextRole === 'cs' && !window.canCurrentUserViewCsMap?.()) {
                return;
            }
            if (_nextRole !== window.currentMapRole && window._hasUnsavedGridEdits && !skipUnsavedConfirm) {
                window.showConfirm('切換角色', '你有尚未儲存的排班修改，切換角色會丟失，確定要繼續嗎？', () => {
                    window._hasUnsavedGridEdits = false;
                    window.toggleMapRoleMode(_nextRole, true);
                });
                return;
            }
            const _prevRoleKey = window.currentMapRole === 'clean' ? 'clean' : 'cs';
            window._mapPointsByRole = window._mapPointsByRole || {};
            window._mapPointsByRole[_prevRoleKey] = JSON.parse(JSON.stringify(mapData.points || {}));
            window.currentMapRole = _nextRole;
            const isClean = window.currentMapRole === 'clean';
            const canViewCs = !!window.canCurrentUserViewCsMap?.();

            const roleBtn = $('mapRoleToggleBtn') || document.querySelector('[onclick*="toggleMapRoleMode"]');
            if (roleBtn) {
                roleBtn.innerText = isClean ? '清潔' : '客服';
                roleBtn.className = isClean
                    ? 'absolute top-1.5 right-1.5 z-[60] bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-black text-xs px-2 py-0.5 rounded-lg border border-emerald-500 shadow-xs active:scale-95 transition-all cursor-pointer select-none tracking-wider leading-tight'
                    : 'absolute top-1.5 right-1.5 z-[60] bg-white hover:bg-indigo-50 text-indigo-700 font-black text-xs px-2 py-0.5 rounded-lg border border-indigo-400 shadow-xs active:scale-95 transition-all cursor-pointer select-none tracking-wider leading-tight';
                roleBtn.classList.toggle('hidden', !canViewCs);
            }

$('mapCsLayer')?.classList.toggle('hidden', isClean);
            $('mapCleanLayer')?.classList.toggle('hidden', !isClean);
            $('mapMyDutyBtn')?.classList.toggle('hidden', isClean);

            $('station-pt_2')?.classList.toggle('hidden', isClean);
            $('station-pt_10')?.classList.toggle('hidden', isClean);
            const pt6Station = $('station-pt_6');
            const pt6Title = $('stationPt6Title');
            const restStation = $('station-pt_7');

            if (pt6Title) {
                pt6Title.innerHTML = isClean ? '機動' : '地面層<br>大清點';
            }
            if (pt6Station && restStation) {
                if (isClean) {
                    pt6Station.classList.replace('min-h-[90px]', 'min-h-[139px]');
                    restStation.classList.replace('min-h-[90px]', 'min-h-[139px]');
                } else {
                    pt6Station.classList.replace('min-h-[139px]', 'min-h-[90px]');
                    restStation.classList.replace('min-h-[139px]', 'min-h-[90px]');
                }
            }

            if ($('scheduleBtnText')) $('scheduleBtnText').innerText = isClean ? '清潔排班' : '成員排班';
            const _rolePts = (window._mapPointsByRole || {})[isClean ? 'clean' : 'cs'];
            mapData.points = (_rolePts && Object.keys(_rolePts).length)
                ? JSON.parse(JSON.stringify(_rolePts))
                : JSON.parse(JSON.stringify(isClean ? defaultCleanMapPoints : defaultMapPoints));
            
            if (isClean && !Array.isArray(cleanMembersStore)) {
                cleanMembersStore = [];
            }
            teamMembers = isClean ? [...cleanMembersStore] : [...csMembersStore];
            
activeGridMember = null;
            window.syncActiveTodaySchedule();
            window._tempGridValues = null;

            const container = $('mapPointsContainer');
            if (container) container.innerHTML = '';
            window._lastMapSimRenderKey = '';

            window.updateMapSimulation();

const modal = $('scheduleManageModal');
            if (modal && modal.classList.contains('flex')) {
                requestAnimationFrame(() => {
                    window.renderScheduleManager();
                });
            }
        };
        let activeGridMember = null, isEditingMembers = false, splitHoursState = {};
        window.lastTouchedEl = null;


        window.timeOffset = Number(window.timeOffset) || 0;
        window.isFastForwarding = false;


        window._serverClockOffsetMs = 0;
        window._serverClockSynced = false;
        window.syncServerClockOnce = async (force = false) => {
            if (!navigator.onLine || typeof fetch !== 'function' || location.protocol === 'file:') return;
            const nowLocal = Date.now();
            if (!force && window._lastClockSyncAttempt && (nowLocal - window._lastClockSyncAttempt) < 10 * 60 * 1000) return;
            window._lastClockSyncAttempt = nowLocal;
            try {
                const t0 = Date.now();
                const resp = await fetch(`index.html?_clk=${t0}`, { method: 'HEAD', cache: 'no-store' });
                const dateHdr = resp.headers?.get?.('Date');
                if (dateHdr) {
                    const srvMs = Date.parse(dateHdr);
                    const t1 = Date.now();
                    if (Number.isFinite(srvMs) && srvMs > 1700000000000) {
                        const rttHalf = Math.round((t1 - t0) / 2);
                        const offset = (srvMs + rttHalf) - t1;
                        window._serverClockOffsetMs = Math.abs(offset) > 3000 ? offset : 0;
                        window._serverClockSynced = true;
                    }
                }
            } catch (_) {}
        };
        window.getServerAlignedNowMs = () => Date.now() + (Number(window._serverClockOffsetMs) || 0);

        window.getRealNow = () => {
            const alignedMs = window.getServerAlignedNowMs();
            const now = new Date(alignedMs);
            const utcMs = now.getTime() + (now.getTimezoneOffset() * 60000);
            return new Date(utcMs + (8 * 3600000));
        };

        window.getRealTimeTs = () => window.getServerAlignedNowMs();

        window.getNow = () => {
            return new Date(window.getRealNow().getTime() + (Number(window.timeOffset) || 0));
        };

const _hkDateStrFmt = (typeof Intl !== 'undefined' && Intl.DateTimeFormat)
    ? new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Hong_Kong',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    })
    : null;

window.formatDateStrHK = (msOrDate) => {
            const d = msOrDate !== undefined && msOrDate !== null ? new Date(msOrDate) : new Date();
            if (_hkDateStrFmt) {
                const parts = _hkDateStrFmt.formatToParts(d);
                const get = (t) => (parts.find(p => p.type === t) || {}).value || '';
                return `${get('year')}-${get('month')}-${get('day')}`;
            }
            const hk = new Date(d.getTime() + 8 * 3600000);
            return `${hk.getUTCFullYear()}-${String(hk.getUTCMonth() + 1).padStart(2, '0')}-${String(hk.getUTCDate()).padStart(2, '0')}`;
        };

        const getTodayDateStr = () => window.formatDateStrHK(Date.now());

        const memberColorPalettes = [
            { bg: 'bg-yellow-300', text: 'text-yellow-950', border: 'border-yellow-500', activeBg: 'bg-yellow-500' },
            { bg: 'bg-sky-300',    text: 'text-sky-950',    border: 'border-sky-500',    activeBg: 'bg-sky-600' },
            { bg: 'bg-red-300',    text: 'text-red-950',    border: 'border-red-500',    activeBg: 'bg-red-600' },
            { bg: 'bg-emerald-300',text: 'text-emerald-950',border: 'border-emerald-500',activeBg: 'bg-emerald-600' },
            { bg: 'bg-purple-300', text: 'text-purple-950', border: 'border-purple-500', activeBg: 'bg-purple-600' },
            { bg: 'bg-orange-300', text: 'text-orange-950', border: 'border-orange-500', activeBg: 'bg-orange-500' },
            { bg: 'bg-[#d6b588]',  text: 'text-stone-950',  border: 'border-[#a47c48]',  activeBg: 'bg-[#8c6239]' },
            { bg: 'bg-pink-300',   text: 'text-pink-950',   border: 'border-pink-500',   activeBg: 'bg-pink-600' },
            { bg: 'bg-lime-300',   text: 'text-lime-950',   border: 'border-lime-600',   activeBg: 'bg-lime-600' },
            { bg: 'bg-slate-300',  text: 'text-slate-900',  border: 'border-slate-500',  activeBg: 'bg-slate-600' },
            { bg: 'bg-indigo-300', text: 'text-indigo-950', border: 'border-indigo-500', activeBg: 'bg-indigo-600' },
            { bg: 'bg-teal-300',   text: 'text-teal-950',   border: 'border-teal-600',   activeBg: 'bg-teal-600' },
            { bg: 'bg-fuchsia-300',text: 'text-fuchsia-950',border: 'border-fuchsia-500',activeBg: 'bg-fuchsia-600' },
            { bg: 'bg-[#d9d27e]',  text: 'text-stone-950',  border: 'border-[#9e9438]',  activeBg: 'bg-[#807724]' },
            { bg: 'bg-[#e2a396]',  text: 'text-stone-950',  border: 'border-[#b56252]',  activeBg: 'bg-[#a04c3c]' },
            { bg: 'bg-[#9db4c0]',  text: 'text-slate-950',  border: 'border-[#5c7887]',  activeBg: 'bg-[#466170]' }
        ];

        window.getMemberColorClass = (name) => {
            if (!name) return { bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-200', activeBg: 'bg-blue-500' };
            const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(name) : String(name).trim();
            const isClean = window.currentMapRole === 'clean';
            const primaryList = isClean
                ? (Array.isArray(cleanMembersStore) && cleanMembersStore.length ? cleanMembersStore : teamMembers)
                : (Array.isArray(csMembersStore) && csMembersStore.length ? csMembersStore : teamMembers);

            let idx = primaryList.indexOf(canon);
            if (idx === -1) {
                const allMembers = Array.from(new Set([...(csMembersStore || []), ...(cleanMembersStore || []), ...(teamMembers || [])]));
                idx = allMembers.indexOf(canon);
            }
            if (idx === -1) {
                let seed = 0;
                for (let i = 0; i < canon.length; i++) seed = (seed * 31 + canon.charCodeAt(i)) | 0;
                idx = Math.abs(seed);
            }
            return memberColorPalettes[idx % memberColorPalettes.length];
        };


        let actionHistory = [], futureMemos = [], timeOffset = 0, isFastForwarding = false, simInterval = null, timelineUpdateInterval;

window.getNowMs = () => Date.now() + timeOffset;

        window.hkDateTimeToMs = (dateStr, timeStr) => {
            const d = String(dateStr || '').trim().split('-').map(Number);
            if (d.length !== 3 || !d[0]) return NaN;
            const t = String(timeStr || '00:00').trim().split(':').map(Number);
            const h = Number.isFinite(t[0]) ? t[0] : 0;
            const mi = Number.isFinite(t[1]) ? t[1] : 0;
            return Date.UTC(d[0], d[1] - 1, d[2], h - 8, mi, 0, 0);
        };
        window.esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        window.escAttr = (s) => window.esc(s).replace(/\\/g, '&#92;');
        window.jsAttr = (s) => window.esc(String(s ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
        window.getScheduleRange = (startStr, endStr, nowMs) => {
            const base = new Date(nowMs);
            const mk = (str) => { const p = String(str || '').split(':').map(Number); const d = new Date(base); d.setHours(p[0] || 0, p[1] || 0, 0, 0); return d; };
            let s = mk(startStr);
            let e = mk(endStr);
            if (e <= s) {
                const e0 = e.getTime();
                e = new Date(e.getTime() + 86400000);
                if (nowMs < s.getTime() && nowMs < e0) {
                    s = new Date(s.getTime() - 86400000);
                    e = new Date(e.getTime() - 86400000);
                }
            }
            return { s, e };
        };

        function parseTime(tStr) {
            const d = window.getNow();
            if (!tStr || typeof tStr !== 'string' || !tStr.includes(':')) { d.setHours(0, 0, 0, 0); return d; }
            const [h, m] = tStr.split(':').map(Number);
            d.setHours(isNaN(h) ? 0 : h, isNaN(m) ? 0 : m, 0, 0);
            return d;
        }

        function calculateTaskStatus(startStr, endStr) {
            const now = window.getNow();
            const { s, e } = window.getScheduleRange(startStr, endStr, now.getTime());
            const fmt = (diff) => `${Math.floor(diff/60) > 0 ? Math.floor(diff/60) + '小時' : ''}${diff % 60}分`;
            if (now < s) return { state: 'waiting', text: `未開始 (約 ${fmt(Math.floor((s - now) / 60000))}後)` };
            if (now >= s && now <= e) return { state: 'active', text: `進行中 (剩餘 ${fmt(Math.floor((e - now) / 60000))})` };
            return { state: 'overdue', text: `已結束 (超時 ${fmt(Math.floor((now - e) / 60000))})` };
        }

        window.memoNotifiedSet = (() => {
            try {
                const parsed = JSON.parse(sessionStorage.getItem('work_memo_notified') || '[]');
                return new Set(Array.isArray(parsed) ? parsed : []);
            } catch (e) {
                return new Set();
            }
        })();
        let crAudioCtx = null, crSoundIntervalId = null, crBannerTimeoutId = null;

        const _unlockAudioCtxOnce = () => {
            try {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return;
                if (!crAudioCtx || crAudioCtx.state === 'closed') crAudioCtx = new AudioCtx();
                if (crAudioCtx.state === 'suspended') crAudioCtx.resume().catch(() => {});
            } catch (e) {}
            document.removeEventListener('pointerdown', _unlockAudioCtxOnce);
            document.removeEventListener('keydown', _unlockAudioCtxOnce);
        };
        document.addEventListener('pointerdown', _unlockAudioCtxOnce, { passive: true });
        document.addEventListener('keydown', _unlockAudioCtxOnce, { passive: true });

        window.playAlertSound = async () => {
            try {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return;
                if (!crAudioCtx || crAudioCtx.state === 'closed') crAudioCtx = new AudioCtx();
                const ctx = crAudioCtx;
                if (ctx.state === 'suspended') {
                    await ctx.resume();
                }

                const startAt = ctx.currentTime + 0.04;
                const duration = 0.42;

                const osc = ctx.createOscillator();
                const gain = ctx.createGain();

                osc.type = 'sine';
                osc.frequency.setValueAtTime(1046.50, startAt); // C6
                osc.frequency.exponentialRampToValueAtTime(1318.51, startAt + 0.12); // E6

                gain.gain.setValueAtTime(0.0001, startAt);
                gain.gain.linearRampToValueAtTime(0.24, startAt + 0.015);
                gain.gain.exponentialRampToValueAtTime(0.0008, startAt + duration);

                osc.connect(gain);
                gain.connect(ctx.destination);

                osc.onended = () => {
                    try { osc.disconnect(); gain.disconnect(); } catch (e) {}
                };

                osc.start(startAt);
                osc.stop(startAt + duration + 0.01);
            } catch (e) { console.error('提示音播放失敗：', e); }
        };

window.stopOverdueAlarm = () => {
            if (crBannerTimeoutId) { clearTimeout(crBannerTimeoutId); crBannerTimeoutId = null; }
            const banner = $('crOverdueAlertBanner');
            if (banner) { banner.style.opacity = '0'; setTimeout(() => banner.classList.add('hidden'), 300); }
        };

        window.showOverdueAlertBanner = (itemsText, title = "📌 備忘任務到期提醒！") => {
            let banner = $('crOverdueAlertBanner');
            if (!banner) {
                banner = document.createElement('div'); banner.id = 'crOverdueAlertBanner';
                banner.className = 'fixed top-4 inset-x-0 mx-auto z-[10000] w-[92%] max-w-[390px] bg-red-600 text-white p-3.5 rounded-2xl shadow-2xl flex items-center justify-between border-2 border-white/90 backdrop-blur-md transition-all duration-300 animate-bounce cursor-pointer';
                banner.onclick = window.stopOverdueAlarm; document.body.appendChild(banner);
            }
            const safeTitle = window.esc(title || '📌 備忘任務到期提醒！');
            const safeItemsText = window.esc(itemsText || '');
            banner.innerHTML = `<div class="flex items-center space-x-2.5 min-w-0 flex-1"><div class="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0 animate-pulse"><i data-lucide="bell-ring" class="w-4 h-4 text-white"></i></div><div class="min-w-0 flex-1"><div class="text-xs font-black tracking-wide flex items-center space-x-1.5"><span>${safeTitle}</span><span class="bg-white text-red-600 text-[9px] px-1.5 py-0.2 rounded font-bold">10秒</span></div><div class="text-[11px] text-red-100 font-bold truncate mt-0.5">${safeItemsText}</div></div></div><button onclick="event.stopPropagation(); window.stopOverdueAlarm();" class="ml-2 bg-white/20 hover:bg-white/30 text-white px-2.5 py-1 rounded-lg text-[10px] font-black shrink-0 border border-white/40 active:scale-95 transition-all">關閉/靜音</button>`;
            banner.style.opacity = '1'; 
            banner.style.transform = 'none'; // 👈 移除 translate(-50%, 0)
            banner.classList.remove('hidden');
            if (window.lucide) lucide.createIcons({ root: banner });
            if (crBannerTimeoutId) clearTimeout(crBannerTimeoutId);
            crBannerTimeoutId = setTimeout(window.stopOverdueAlarm, 10000);
        };

        window.toggleNotificationState = async () => {
            let isEnabled = getLocal('work_cache_cr_notify', false);
            if (!isEnabled) {
                if ("Notification" in window && await Notification.requestPermission() === "granted") {
                    safeSetLocal('work_cache_cr_notify', true); window.showToast("✅ 已開啟備忘推播！"); window.playAlertSound();
                } else {
                    safeSetLocal('work_cache_cr_notify', true); window.showToast("✅ 已開啟備忘提示音！"); window.playAlertSound();
                }
            } else { safeSetLocal('work_cache_cr_notify', false); window.stopOverdueAlarm(); window.showToast("🔕 已關閉提醒"); }
            window.crUpdateNotificationBtn();
        };

        window.crUpdateNotificationBtn = () => {
            const isEnabled = getLocal('work_cache_cr_notify', false);
            const btn = $('memoNotifyToggleBtn'); 
            if (!btn) return;
            if (isEnabled) {
                btn.className = "flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-emerald-100 border border-emerald-300 text-emerald-700 shadow-xs hover:bg-emerald-200 transition-all active:scale-95 cursor-pointer";
                btn.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span><i data-lucide="bell" class="w-3.5 h-3.5 text-emerald-600 pointer-events-none"></i><span class="text-[10px] font-black">提醒中</span>`;
            } else {
                btn.className = "flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-400 shadow-xs hover:bg-slate-200 transition-all active:scale-95 cursor-pointer";
                btn.innerHTML = `<i data-lucide="bell-off" class="w-3.5 h-3.5 text-slate-400 pointer-events-none"></i><span class="text-[10px] font-bold">靜音</span>`;
            }
window.safeCreateIcons({ root: btn });
        };

window.checkMemoAlerts = () => {
            if (!getLocal('work_cache_cr_notify', false)) return;
            if (timeOffset !== 0 || window.timeOffset !== 0 || isFastForwarding) return;
            const now = window.getNowMs(); let newDueMemos = [];
            futureMemos.forEach(m => {
                if (!m || m.completed) return;
                if (now >= window.hkDateTimeToMs(m.date, m.time || '00:00') && !window.memoNotifiedSet.has(m.id)) {
                    window.memoNotifiedSet.add(m.id);
                    try { sessionStorage.setItem('work_memo_notified', JSON.stringify([...window.memoNotifiedSet])); } catch (e) {}
                    newDueMemos.push(m);
                }
            });
            if (newDueMemos.length > 0) { window.playAlertSound(); window.showOverdueAlertBanner(newDueMemos.map(x => x.title).join('、'), "📌 備忘任務到期提醒！"); }
        };

let _settingsGearClickCount = 0;
let _settingsGearClickTimer = null;
window.toggleSettingsMenu = (e) => {
    if (e) e.stopPropagation();
    // 連點 3 下設定齒輪鍵直接叫出「管理員 / 專屬密碼」登入視窗
    if (e && e.currentTarget && e.currentTarget.id === 'settingsMenuBtn') {
        _settingsGearClickCount++;
        clearTimeout(_settingsGearClickTimer);
        if (_settingsGearClickCount >= 3) {
            _settingsGearClickCount = 0;
            $('settingsDropdown')?.classList.add('hidden');
            window.openAdminAuthModal?.({ title: window.isAdminUnlocked?.() ? '管理員狀態' : '管理員 / 專屬密碼登入' });
            return;
        }
        _settingsGearClickTimer = setTimeout(() => { _settingsGearClickCount = 0; }, 700);
    }
    window.applyUserTabVisibilityPolicy?.();
    $('settingsDropdown')?.classList.toggle('hidden');
};
        document.addEventListener('click', (e) => {
         const dropdown = $('settingsDropdown'), btn = $('settingsMenuBtn');
         if (dropdown && !dropdown.classList.contains('hidden') && !dropdown.contains(e.target) && e.target !== btn) dropdown.classList.add('hidden');
         const calPop = $('patrolCalendarPopover'), calBtn = $('btnTogglePatrolCal');
         if (calPop && !calPop.classList.contains('hidden') && !calPop.contains(e.target) && e.target !== calBtn) calPop.classList.add('hidden');
         const moreMenu = document.getElementById('moreTabsDropdown'), moreBtn = $('tabMoreBtn');
         if (moreMenu && !moreMenu.contains(e.target) && e.target !== moreBtn) moreMenu.remove();
     });

        const getNowInputStrs = (targetMs) => {
            const d = targetMs ? new Date(targetMs) : window.getRealNow();
            return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
        };



        function checkAndResetDailySchedule() {
            if (timeOffset !== 0 || window.timeOffset !== 0 || isFastForwarding) return;
            const realNowMs = window.getRealNow().getTime();
            const todayStr = getNowInputStrs(realNowMs).date;
            const lastSavedDate = getLocal('work_cache_schedule_date', '');
            if (lastSavedDate !== todayStr) {
                safeSetLocal('work_cache_schedule_date', todayStr);
                window.syncActiveTodaySchedule();
                if (!$('mapPage')?.classList.contains('hidden')) window.updateMapSimulation();
            }

            const patrolToday = window.formatDateStrHK(Date.now());
            const lastPatrolDate = getLocal('work_last_active_patrol_date', '');
            if (lastPatrolDate && lastPatrolDate !== patrolToday && currentPatrolDate === lastPatrolDate) {
                currentPatrolDate = patrolToday;
                patrolState = patrolHistoryStore[currentPatrolDate] || {};
                if (window.listenPatrolDateDoc) window.listenPatrolDateDoc(currentPatrolDate);
                window.updatePatrolDateInputUI?.();
                window.autoSyncClosedStallsToPatrol?.(true, currentPatrolDate);
                if (!$('patrolPage')?.classList.contains('hidden')) window.renderPatrol?.();
            }
            if (currentPatrolDate === patrolToday) safeSetLocal('work_last_active_patrol_date', patrolToday);

            window.autoCleanupGalleryToTrash();
        }


        window.saveStateSnapshot = () => {
            actionHistory.push({ tasks: { ...taskCompletionState }, subtasks: JSON.parse(JSON.stringify(subTaskCompletionState || {})) });
            if (actionHistory.length > 30) actionHistory.shift();
        };


        window.showToast = (msg, isErr = false) => {
            document.querySelectorAll('.work-toast-item').forEach(el => el.remove());
            const t = document.createElement('div');
            t.className = `work-toast-item fixed top-16 left-1/2 transform -translate-x-1/2 px-5 py-3 rounded-full shadow-lg text-sm font-bold z-[20050] transition-all duration-300 ${isErr ? 'bg-red-500 text-white' : 'bg-slate-800 text-white'}`;
            t.textContent = msg; document.body.appendChild(t);
            setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translate(-50%, -20px)'; setTimeout(() => t.remove(), 300); }, 3000);
        };

        window._confirmQueue = window._confirmQueue || [];
        window.showConfirm = (title, message, onConfirm, onCancel) => {
            const modal = $('customConfirmModal');
            if (modal && modal.classList.contains('flex')) {
                window._confirmQueue.push({ title, message, onConfirm, onCancel });
                return;
            }
            $('confirmModalTitle').innerHTML = `<i data-lucide="alert-triangle" class="w-5 h-5 mr-2 text-amber-500"></i> ${window.esc(title)}`;
            $('confirmModalMessage').textContent = message;
            const cancelBtn = $('confirmBtnCancel'), okBtn = $('confirmBtnOk');
            const _closeAndNext = () => {
                modal.classList.replace('flex', 'hidden');
                if (window._confirmQueue.length) {
                    const nx = window._confirmQueue.shift();
                    setTimeout(() => window.showConfirm(nx.title, nx.message, nx.onConfirm, nx.onCancel), 60);
                }
            };
            cancelBtn.onclick = () => {
                _closeAndNext();
                if (typeof onCancel === 'function') onCancel();
            };
okBtn.onclick = () => {
                if (okBtn.dataset.busy === '1') return;
                okBtn.dataset.busy = '1';
                setTimeout(() => { okBtn.dataset.busy = ''; }, 800);
                _closeAndNext();
                if (typeof onConfirm === 'function') onConfirm();
            };
            const _cModal = $('customConfirmModal');
            if (_cModal) {
                if (_cModal.parentElement !== document.body) document.body.appendChild(_cModal);
                if (window.safeCreateIcons) window.safeCreateIcons({ root: _cModal });
                else if (window.lucide) lucide.createIcons({ root: _cModal });
                _cModal.classList.remove('hidden');
                _cModal.classList.add('flex');
            }
        };


        window.setUploadProgress = (percent, text) => {
            const c = $('globalProgressContainer');
            if (!c) return;
            if (percent < 0) return c.classList.add('hidden');
            c.classList.remove('hidden');
            const safePercent = Math.min(100, Math.max(0, percent));
            $('globalProgressBar').style.width = `${safePercent}%`;
            $('globalProgressText').textContent = text;
        };


        let _resolveAuthReady = null;
        window._authReadyPromise = new Promise((res) => { _resolveAuthReady = res; });
        window.waitForAuthReady = (timeoutMs = 8000) => {
            if (currentUser) return Promise.resolve(currentUser);
            return Promise.race([
                window._authReadyPromise,
                new Promise((res) => setTimeout(() => res(null), timeoutMs))
            ]);
        };


window.safeCreateIcons = (opts) => {
            if (!window.lucide || typeof window.lucide.createIcons !== 'function') return;
            const rootEl = opts?.root || document;
            if (typeof rootEl.querySelector === 'function' && !rootEl.querySelector('[data-lucide]')) return;
            try {
                opts ? window.lucide.createIcons(opts) : window.lucide.createIcons();
            } catch (err) {
                console.warn('圖示渲染異常:', err);
            }
        };


window.addEventListener('storage', async (e) => {
            if (e.key === 'work_gallery_sync_ping') {
                try {
                    const latestList = await idbGet('app_gallery_metadata_list');
                    if (Array.isArray(latestList)) {
                        const keepLocalIds = new Set((window._uploadQueue || []).map(q => String(q?.tempId || q?.id || '')).filter(Boolean));
                        if (window._recentlyUploadedIds instanceof Map) {
                            window._recentlyUploadedIds.forEach((_, k) => keepLocalIds.add(String(k)));
                        }
                        const merged = new Map();
                        latestList.forEach(it => { if (it?.id) merged.set(String(it.id), it); });
                        (galleryItems || []).forEach(it => {
                            const idStr = String(it?.id || '');
                            if (!idStr) return;
                            const existing = merged.get(idStr);
                            if (keepLocalIds.has(idStr) && (!existing || (it.updatedAt || 0) >= (existing.updatedAt || 0))) {
                                merged.set(idStr, it);
                            }
                        });
                        galleryItems = Array.from(merged.values()).sort((a, b) => (b.id || '').localeCompare(a.id || ''));
                        window._lastRenderFingerprint = '';
                        if (!$('galleryPage')?.classList.contains('hidden')) window.renderGallery();
                        window.renderDashboard?.();
                    }
                } catch (err) {}
            } else if (e.key) {
                window._clearSafeLocalHash?.(e.key);
            }
        });

window.addEventListener('online', () => {
            window._uploadRetryCount = 0;
            window._patrolRetryCount = 0;
            window.syncServerClockOnce?.(true);
            window.checkAppVersionUpdate?.(false);
            if (!currentUser && auth) {
                initAuth();
            }
            const offlinePending = getLocal('work_pending_offline_uploads', []);
            if (offlinePending.length > 0) {
                window.enqueueGalleryUploads?.(offlinePending);
            }
            if (Array.isArray(window._uploadQueue) && window._uploadQueue.length > 0) {
                let revived = false;
                window._uploadQueue = window._uploadQueue.map(q => {
                    if (q && q._uploadFailed && q._uploadError !== 'permission-denied' && q._uploadError !== 'invalid-argument') {
                        revived = true;
                        return { ...q, _uploadFailed: false, _uploadError: '' };
                    }
                    return q;
                });
                if (revived) window.persistUploadQueueSafe?.();
            }
            const hasGalleryPending = (window._uploadQueue || []).some(q => q && !q._uploadFailed);
            const hasPatrolPending = window.getPendingPatrolCount && window.getPendingPatrolCount() > 0;

            if (hasGalleryPending || hasPatrolPending) {
                window.showToast("🌐 網路已恢復，正在自動上傳離線資料...");
            }
            if (hasGalleryPending && currentUser) {
                window.resumeBatchUploadQueue?.();
            }
            if (hasPatrolPending) {
                window.resumePatrolUploadQueue(true);
            }
            window.flushPendingGalleryLogs?.();
            window.flushGalleryMetadataPatches?.();
            window.flushPendingTempSync?.();
            window._flushSyncQueue?.(true);
            window.retryMissingGalleryThumbs?.();
            const dot = $('connectionDot'), st = $('connectionStatus');
            if (currentUser && !window._gallerySnapshotDead) {
                if (dot) { dot.classList.remove('bg-red-500', 'bg-amber-500'); dot.classList.add('bg-green-500'); }
                if (st) st.textContent = '系統已連線並同步';
            }
            if (document.getElementById('connectionStatusModal')) window.measureCloudLatency?.();
        });

        window.checkAppVersionUpdate = async (force = false) => {
            if (!navigator.onLine || typeof fetch !== 'function' || location.protocol === 'file:' || !window.APP_BUILD_VERSION) return;
            const nowTs = Date.now();
            if (!force && window._lastVersionCheckTs && (nowTs - window._lastVersionCheckTs) < 10 * 60 * 1000) return;
            window._lastVersionCheckTs = nowTs;
            try {
                const resp = await fetch(`index.html?_ver=${nowTs}`, { cache: 'no-store' });
                if (!resp.ok) return;
                const txt = await resp.text();
                const m = txt.match(/APP_BUILD_VERSION\s*=\s*['"]([A-Za-z0-9_.-]+)['"]/);
                if (m && m[1] && m[1] !== window.APP_BUILD_VERSION && !window._staleVersionNotified) {
                    window._staleVersionNotified = true;
                    window.showToast('🔄 偵測到新版網頁，建議重新整理以確保圖庫同步正常', true);
                }
            } catch (_) {}
        };

        const _onAppResumeSyncAll = (evt) => {
            if (document.visibilityState === 'hidden') return;
            if (!navigator.onLine) return;
            window.syncServerClockOnce?.(false);
            window.checkAppVersionUpdate?.(!!(evt && evt.persisted));
            if (!currentUser && auth) {
                initAuth();
            }
            if (window.getPendingPatrolCount && window.getPendingPatrolCount() > 0) {
                window.resumePatrolUploadQueue(true);
            }
            if (currentUser && (window._uploadQueue || []).some(q => q && !q._uploadFailed) && !window.isUploading) {
                window._uploadRetryCount = 0;
                window.resumeBatchUploadQueue?.();
            }
            window.flushPendingGalleryLogs?.();
            window.flushGalleryMetadataPatches?.();
            window._flushSyncQueue?.();
        };
        document.addEventListener('visibilitychange', _onAppResumeSyncAll);
        window.addEventListener('pageshow', (e) => {
            if (e && e.persisted) _onAppResumeSyncAll(e);
        });


        async function loadLocalFastCache() {
            dailyScheduleData = getLocal('work_cache_schedule', []);
            taskCompletionState = getLocal('work_cache_task_states', {});
            subTaskCompletionState = getLocal('work_cache_subtask_states', {});
            galleryCategories = window.sanitizeGalleryCategories(getLocal('work_cache_gallery_categories', DEFAULT_GALLERY_CATS));

            splitHoursState = getLocal('work_cache_split_hours', {});
            futureMemos = getLocal('work_cache_future_memos', []);
            mapData = getLocal('work_cache_map_data', { points: {} });
            csMembersStore = getLocal('work_cache_team_members', ['周靜儀', '蔣開紅', '何雪芬', '黃美濃', '林浩霆', '黃永超', '李頌瑤', '譚建安', '甘永寧', '陳麗嬋', '姚桂菊', '嚴飛菲']);
            cleanMembersStore = getLocal('work_cache_clean_members', ['清潔員A', '清潔員B', '清潔員C', '清潔員D', '清潔員E', '清潔員F']);
            teamMembers = window.currentMapRole === 'clean' ? [...cleanMembersStore] : [...csMembersStore];

            crRecords = getLocal('coldRoomRecords', []);
            crItemTypes = getLocal('coldRoomTypes', ['海鮮', '肉類', '蔬果', '包裝冰', '其他']);
            if (!crItemTypes.includes('包裝冰')) crItemTypes.push('包裝冰');

            const _savedPts = (mapData && mapData.points) || {};
            const _savedIsClean = !!(_savedPts.pt_8 || _savedPts.pt_9);
            const _wantClean = window.currentMapRole === 'clean';
            const _basePts = JSON.parse(JSON.stringify(_wantClean ? defaultCleanMapPoints : defaultMapPoints));
            mapData.points = (_savedIsClean === _wantClean) ? Object.assign(_basePts, _savedPts) : _basePts;
            if (_savedIsClean) {
                if (mapData.points.pt_1) mapData.points.pt_1.y = 27;
                if (mapData.points.pt_4 && mapData.points.pt_4.y < 58) mapData.points.pt_4.y = 58;
                if (mapData.points.pt_8) mapData.points.pt_8.y = 90;
                if (mapData.points.pt_3) { mapData.points.pt_3.x = 45; mapData.points.pt_3.y = 90; }
                if (mapData.points.pt_9) mapData.points.pt_9.y = 90;
            }

            const todayInitStr = getNowInputStrs().date;
            csSchedulesStore = getLocal('work_cache_member_schedules', []);
            cleanSchedulesStore = getLocal('work_cache_clean_schedules', []);
            csMultiDaySchedules = getLocal('work_cache_cs_multiday_schedules', {});
            cleanMultiDaySchedules = getLocal('work_cache_clean_multiday_schedules', {});

            if (!csMultiDaySchedules[todayInitStr] && csSchedulesStore.length > 0) {
                csMultiDaySchedules[todayInitStr] = csSchedulesStore;
            }
            if (!cleanMultiDaySchedules[todayInitStr] && cleanSchedulesStore.length > 0) {
                cleanMultiDaySchedules[todayInitStr] = cleanSchedulesStore;
            }

            window.syncActiveTodaySchedule();
            window.applyCsMapAccessPolicy?.();
            window.SchedLearning?.init?.();

            tabVisibilityState = getLocal('work_cache_tab_visibility', defaultTabVisibility);
            tabOrderList = getLocal('work_tab_order_ids', defaultTabOrder);
            if (tabVisibilityState['dashboard'] === undefined) tabVisibilityState['dashboard'] = true;
            if (!tabOrderList.includes('dashboard')) tabOrderList.unshift('dashboard');

            let idbGallery;
            let cachedRestore5d;
            const [galRes, restRes, upBakRes, patchBakRes, logBakRes, logCacheBakRes] = await Promise.allSettled([
                idbGet('app_gallery_metadata_list'),
                idbGet('app_restore_list_5d_cache'),
                idbGet('ls_backup_work_pending_offline_uploads'),
                idbGet('ls_backup_work_pending_gallery_patches'),
                idbGet('_pending_gallery_logs_v1'),
                idbGet('work_cache_gallery_logs_5d')
            ]);
            if (upBakRes.status === 'fulfilled' && Array.isArray(upBakRes.value) && upBakRes.value.length > 0) {
                window.enqueueGalleryUploads?.(upBakRes.value);
            }
            if (patchBakRes.status === 'fulfilled' && patchBakRes.value && typeof patchBakRes.value === 'object') {
                const curPatches = getLocal('work_pending_gallery_patches', {});
                const mergedPatches = { ...patchBakRes.value, ...(curPatches && typeof curPatches === 'object' ? curPatches : {}) };
                safeSetLocal('work_pending_gallery_patches', mergedPatches);
            }
            if (logBakRes.status === 'fulfilled' && Array.isArray(logBakRes.value) && logBakRes.value.length > 0) {
                const q = _logQueue();
                const seen = new Set(q.map(x => `${x.timestamp}_${x.action}_${x.targetName}`));
                logBakRes.value.forEach(x => {
                    const sig = `${x?.timestamp}_${x?.action}_${x?.targetName}`;
                    if (x && !seen.has(sig)) { q.push(x); seen.add(sig); }
                });
            }
            if (logCacheBakRes.status === 'fulfilled' && Array.isArray(logCacheBakRes.value) && logCacheBakRes.value.length > galleryLogsStore.length) {
                const cutoffLog = Date.now() - LOG_KEEP_MS;
                galleryLogsStore = logCacheBakRes.value.filter(l => (Number(l?.timestamp) || 0) >= cutoffLog);
            }
            if (galRes.status === 'fulfilled') {
                idbGallery = galRes.value;
            } else {
                console.error('讀取 IndexedDB 圖庫索引失敗，改讀 localStorage：', galRes.reason);
                window.showToast('⚠️ 圖庫本機索引讀取失敗，暫以備用快取載入', true);
            }
            const localSeed = Array.isArray(idbGallery) ? idbGallery : getLocal('work_cache_gallery_items', []);
            if (window._galleryCloudLoaded && Array.isArray(galleryItems) && galleryItems.length > 0) {
                const mergeSeed = new Map();
                localSeed.forEach(x => { if (x?.id) mergeSeed.set(String(x.id), x); });
                galleryItems.forEach(x => { if (x?.id) mergeSeed.set(String(x.id), x); });
                galleryItems = Array.from(mergeSeed.values());
            } else {
                galleryItems = localSeed;
            }
            if (restRes.status === 'fulfilled') {
                cachedRestore5d = restRes.value;
                if (Array.isArray(cachedRestore5d) && cachedRestore5d.length) {
                    const map = new Map();
                    galleryItems.forEach(x => { if (x?.id) map.set(String(x.id), x); });
                    cachedRestore5d.forEach(r => {
                        if (r?.id && !window.isRestoreItemExpired(r) && !map.has(String(r.id))) {
                            map.set(String(r.id), r);
                        }
                    });
                    galleryItems = Array.from(map.values());
                }
            } else {
                console.error('讀取本機 5 日還原清單記憶失敗:', restRes.reason);
            }
            galleryItems.forEach(i => { delete i.src; delete i.chunks; });
            galleryItems.sort((a, b) => (b.id || '').localeCompare(a.id || ''));
            
            const runAfterFirstPaint = () => {
                window.hydrateAvatarsFromIDB?.(false);
                checkAndResetDailySchedule();
            };
            if ('requestIdleCallback' in window) requestIdleCallback(runAfterFirstPaint, { timeout: 1200 });
            else setTimeout(runAfterFirstPaint, 300);
        }

function setupPureRealtimeSync() {
            if (!currentUser) return;
            if (window._syncBound) return;
            window._syncBound = true;

            const savedPendingUploads = getLocal('work_pending_offline_uploads', []);
            if (savedPendingUploads.length > 0 && !(window._uploadQueue && window._uploadQueue.length)) {
                window._uploadQueue = savedPendingUploads;
            }
            if (window._uploadQueue && window._uploadQueue.length > 0 && navigator.onLine) {
                setTimeout(() => window.resumeBatchUploadQueue(), 300);
            }

            window.pingDeviceLastOnline = (force = false) => {
                if (!db || !currentUser || !window.deviceHwKey || !window._hwSigVerified || !window._devicesCloudLoaded) return;
                const now = Date.now();
                const lastPing = Number(localStorage.getItem('work_last_online_ping_ts') || window._lastDeviceOnlinePingTs || 0);
                if (!force && lastPing && (now - lastPing) < 4 * 3600000) return;
                window._lastDeviceOnlinePingTs = now;
                try { localStorage.setItem('work_last_online_ping_ts', String(now)); } catch (e) {}

                // 安全防護：僅允許更新本機既有的雲端名稱或預設編號，禁止匿名端以本機竄改之任意員工名稱自報覆寫雲端
                const cloudMap = window._latestCloudDevicesMap || {};
                const existingCloud = cloudMap[window.deviceHwKey] || cloudMap[window.clientDeviceId] || null;
                const safeOnlineName = (existingCloud && existingCloud.name)
                    ? String(existingCloud.name).trim()
                    : (window.isAdminUnlocked?.() ? sysUserName : (_hwSig?.fixedDefaultName || '成員_000'));
                const safeOnlineColor = (existingCloud && existingCloud.color) ? existingCloud.color : sysUserColor;

                const onlinePayload = {
                    name: safeOnlineName,
                    color: safeOnlineColor,
                    hwKey: window.deviceHwKey,
                    deviceId: window.clientDeviceId,
                    uid: currentUser.uid,
                    lastSeenAt: now
                };
                const devPatch = {
                    [window.deviceHwKey]: onlinePayload,
                    [window.clientDeviceId]: onlinePayload
                };
                setDoc(cfgDoc('device_identities'), { devices: devPatch }, { merge: true }).catch(() => {});
            };

            window._latestCloudDevicesMap = {};
            window._tryCloudAutoClaimIdentity = () => {
                if (!window._hwSigVerified) return;
                const devices = window._latestCloudDevicesMap || {};
                const candidates = [
                    devices[window.deviceHwKey],
                    devices[window.clientDeviceId],
                    currentUser ? devices[currentUser.uid] : null
                ].filter(Boolean);

                candidates.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));

                const matched = candidates.find(c => c.name && !/^成員_\d{3}$/.test(c.name)) || candidates[0];
                if (matched && matched.name && !/^成員_\d{3}$/.test(matched.name)) {
                    const isRemoteAdminRenamed = (Number(matched.renamedByListAt) || 0) > (window._lastLocalIdentitySaveTs || 0);
                    if (/^成員_\d{3}$/.test(sysUserName) || (isRemoteAdminRenamed && matched.name !== sysUserName) || matched.name !== sysUserName) {
                        window._lastLocalIdentitySaveTs = Number(matched.renamedByListAt) || Date.now();
                        _applyIdentityInternal(matched.name, matched.color || sysUserColor, null, { _fromCloudClaim: true });
                    }
                }
                window.pingDeviceLastOnline(false);
            };

            onSnapshot(cfgDoc('device_identities'), (snap) => {
                window._devicesCloudLoaded = true;
                if (!snap.exists()) {
                    window.pingDeviceLastOnline(true);
                    window.applyCsMapAccessPolicy?.();
                    return;
                }
                const rawDevices = snap.data()?.devices || {};
                // 背景同步僅做記憶體檢視過濾，絕不從一般訪客觸發雲端刪除
                const nextDevices = window.pruneExpiredDeviceIdentities ? window.pruneExpiredDeviceIdentities(rawDevices, false) : rawDevices;
                const nextIdentSig = Object.keys(nextDevices).sort().map(k => `${k}:${nextDevices[k]?.name || ''}:${nextDevices[k]?.color || ''}`).join('|');
                const isIdentityChanged = nextIdentSig !== window._lastDevicesIdentSig;
                window._lastDevicesIdentSig = nextIdentSig;

                window._latestCloudDevicesMap = nextDevices;
                window._tryCloudAutoClaimIdentity();
                window.applyCsMapAccessPolicy?.();
                if (document.getElementById('deviceIdentityListModal')) {
                    window.renderDeviceIdentityListModal?.();
                }
                if (isIdentityChanged) {
                    if ($('galleryLogsModal') && !$('galleryLogsModal').classList.contains('hidden')) {
                        window.renderGalleryLogs?.();
                    }
                    window.scheduleDashboardUpdate?.();
                }
            }, () => {
                window._devicesCloudLoaded = true;
            });

            onSnapshot(cfgDoc('admin_auth'), (snap) => {
                if (snap.exists()) {
                    const d = snap.data() || {};
                    _setCloudAdminAuthFromSnapshot(!!(d.hash && d.salt), d);
                } else {
                    _setCloudAdminAuthFromSnapshot(false, null);
                }
            }, err => {
                window._adminAuthReady = true;
                window.reportCloudError('管理員設定監聽中斷', err);
            });
window._bindSyncFpMap = window._bindSyncFpMap || {};
            window._deferredSyncQueue = window._deferredSyncQueue || [];
            window.flushDeferredSync = (immediate = false) => {
                if (immediate) {
                    window._deferredSyncFlushed = true;
                    while (window._deferredSyncQueue.length) {
                        try { window._deferredSyncQueue.shift()(); } catch (e) { console.error(e); }
                    }
                    return;
                }
                if (window._deferredSyncFlushing) return;
                window._deferredSyncFlushing = true;
                // 分批錯峰啟動非首屏即時監聽（每次 4 條），避免開機 1.5 秒瞬間建立 30+ 條快照造成主執行緒凍結
                const pumpNextBatch = () => {
                    const BATCH_SIZE = 4;
                    let ran = 0;
                    while (ran < BATCH_SIZE && window._deferredSyncQueue.length) {
                        ran++;
                        try { window._deferredSyncQueue.shift()(); } catch (e) { console.error(e); }
                    }
                    if (window._deferredSyncQueue.length) {
                        if ('requestIdleCallback' in window) requestIdleCallback(pumpNextBatch, { timeout: 220 });
                        else setTimeout(pumpNextBatch, 90);
                    } else {
                        window._deferredSyncFlushing = false;
                        window._deferredSyncFlushed = true;
                    }
                };
                pumpNextBatch();
            };
            const IMMEDIATE_SYNC_KEYS = new Set(['gallery_categories', 'tab_visibility', 'member_profiles', 'stall_database', 'wecom_notify_config', 'wecom_handover_sent', 'user_access_passwords']);

            const bindSync = (key, localKey, onUpdate) => {
                const startListen = () => {
                    onSnapshot(cfgDoc(key), (snap) => {
                        if (!snap.exists()) {
                            if (key === 'user_access_passwords') {
                                window._userAccessCloudLoaded = true;
                                window.applyCsMapAccessPolicy?.();
                            }
                            return;
                        }
                        const data = snap.data();
                        const fp = _fastFpHash(JSON.stringify(data));
                        if (window._bindSyncFpMap[key] === fp) return;
                        window._bindSyncFpMap[key] = fp;
                        onUpdate(data);
                    }, (err) => {
                        console.error(err);
                        if (key === 'user_access_passwords') {
                            window._userAccessCloudLoaded = true;
                            window.applyCsMapAccessPolicy?.();
                        }
                    });
                };
                if (IMMEDIATE_SYNC_KEYS.has(key) || window._deferredSyncFlushed) {
                    startListen();
                } else {
                    window._deferredSyncQueue.push(startListen);
                }
            };

            if (!window._deferredSyncFlushed) {
                const scheduleFlush = () => window.flushDeferredSync();
                if ('requestIdleCallback' in window) requestIdleCallback(scheduleFlush, { timeout: 1500 });
                else setTimeout(scheduleFlush, 1200);
            }

           window.getAllLocalMeetingReports = () => {
               const cutoff90 = window.isUsingRealClockForPrune?.() ? window.getCloudRetentionCutoffDateStr(CLOUD_HISTORY_KEEP_DAYS) : '';
               const index = getLocal('market_reports_index', []);
               const all = {};
               index.forEach(k => {
                   if (cutoff90 && /^\d{4}-\d{2}-\d{2}$/.test(k) && k < cutoff90) return;
                   const r = getLocal('market_report_' + k, null);
                   if (r && r.data) all[k] = r;
               });
               return all;
           };

           onSnapshot(cfgDoc('meeting_report_data'), (snap) => {
               if (!snap.exists()) return;
               // 安全防護：未具備開會記錄權限者禁止將歷史開會紀錄同步寫入本機快取，避免直開 meeting-report.html 繞過
               if (!window.isAdminUnlocked?.() && !window.canCurrentUserUseSettingsMenu?.('meetingReport')) {
                   return;
               }
               const d = snap.data();
               const remoteReports = d?.reports || {};
               const cutoff90 = window.isUsingRealClockForPrune?.() ? window.getCloudRetentionCutoffDateStr(CLOUD_HISTORY_KEEP_DAYS) : '';
               const expiredRemoteKeys = cutoff90
                   ? Object.keys(remoteReports).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k) && k < cutoff90)
                   : [];
               const expiredRemoteSet = new Set(expiredRemoteKeys);

               let index = getLocal('market_reports_index', []);
               let indexChanged = false;
               let anyUpdated = false;

               if (Array.isArray(d?.inquiryOptions)) {
                   const remoteOpts = Array.from(new Set(d.inquiryOptions.map(s => String(s || '').trim()).filter(Boolean)));
                   const localOptsRaw = localStorage.getItem('report_cs_inquiry_options_v1');
                   if (localOptsRaw !== JSON.stringify(remoteOpts)) {
                       safeSetLocal('report_cs_inquiry_options_v1', remoteOpts);
                       anyUpdated = true;
                   }
               }

               if (cutoff90) {
                   const nextIndex = [];
                   index.forEach(k => {
                       if (/^\d{4}-\d{2}-\d{2}$/.test(k) && k < cutoff90) {
                           localStorage.removeItem('market_report_' + k);
                           indexChanged = true;
                           anyUpdated = true;
                       } else {
                           nextIndex.push(k);
                       }
                   });
                   index = nextIndex;
               }

               Object.keys(remoteReports).forEach(k => {
                   if (expiredRemoteSet.has(k)) return;
                   const remote = remoteReports[k];
                   if (remote && remote.data) {
                       const localRec = getLocal('market_report_' + k, null);
                       if (!localRec || localRec.updatedAt !== remote.updatedAt) {
                           safeSetLocal('market_report_' + k, remote);
                           anyUpdated = true;
                       }
                       if (!index.includes(k)) {
                           index.push(k);
                           indexChanged = true;
                       }
                   }
               });
               if (indexChanged) {
                   index.sort((a, b) => b.localeCompare(a));
                   safeSetLocal('market_reports_index', index);
               }
               // 僅已解鎖管理員於真實時鐘下才清理雲端逾 90 日開會記錄
               if (expiredRemoteKeys.length > 0 && window.isAdminUnlocked?.() && currentUser && db && navigator.onLine && !window._didPruneCloudMeetingReports) {
                   window._didPruneCloudMeetingReports = true;
                   const delPatch = {};
                   expiredRemoteKeys.forEach(k => { delPatch[`reports.${k}`] = deleteField(); });
                   updateDoc(cfgDoc('meeting_report_data'), delPatch).catch(err => {
                       window._didPruneCloudMeetingReports = false;
                       console.error('清理逾 90 日開會記錄失敗:', err);
                   });
               }
               if (anyUpdated) {
                   const iframe = document.getElementById('meetingReportIframe');
                   if (iframe && (iframe.getAttribute('src') || iframe.srcdoc)) {
                       window.pushMeetingReportsToAllIframes(window.getAllLocalMeetingReports());
                   }
               }
           }, console.error);

bindSync('gallery_categories', 'work_cache_gallery_categories', d => { 
                if (!d.categories || !Array.isArray(d.categories)) return;
                const nextCats = window.sanitizeGalleryCategories(d.categories);
                if (JSON.stringify(nextCats) === JSON.stringify(galleryCategories)) return;
                galleryCategories = nextCats;
                safeSetLocal('work_cache_gallery_categories', galleryCategories);
                window._lastRenderCategory = '';
                if (!$('galleryPage')?.classList.contains('hidden')) window.renderGallery();
            });

            bindSync('schedule', 'work_cache_schedule', d => {
                if (d && d.tasks) {
                    const same = JSON.stringify(d.tasks) === JSON.stringify(dailyScheduleData);
                    dailyScheduleData = d.tasks;
                    safeSetLocal('work_cache_schedule', dailyScheduleData);
                    if (!same && !$('timelinePage')?.classList.contains('hidden')) window.renderTimeline(false);
                }
            });

            bindSync('task_states', 'work_cache_task_states', d => {
                if (d && d.states) {
                    const same = JSON.stringify(d.states) === JSON.stringify(taskCompletionState);
                    taskCompletionState = d.states;
                    safeSetLocal('work_cache_task_states', taskCompletionState);
                    if (!same && !$('timelinePage')?.classList.contains('hidden')) window.renderTimeline(false);
                }
            });
bindSync('future_memos', 'work_cache_future_memos', d => { 
                const nextMemos = d.memos || [];
                const same = JSON.stringify(nextMemos) === JSON.stringify(futureMemos);
                futureMemos = nextMemos; 
                safeSetLocal('work_cache_future_memos', futureMemos); 
                if (!same && !$('memoPage')?.classList.contains('hidden')) window.renderMemos(); 
                if (!same) {
                    window.checkMemoAlerts(); 
                    window.scheduleDashboardUpdate?.(); 
                }
            });

            bindSync('duty_checks', 'work_cache_duty_checks', d => {
                if (!d || !d.checks) return;
                Object.keys(d.checks).forEach(dateKey => {
                    window.dutyChecksStore[dateKey] = { ...(window.dutyChecksStore[dateKey] || {}), ...d.checks[dateKey] };
                });
                safeSetLocal('work_cache_duty_checks', window.dutyChecksStore);
                window.refreshMyDutyIfOpen?.();
            });

            bindSync('wecom_notify_config', 'work_cache_wecom_notify_config', d => {
                if (!d || !d.config || typeof d.config !== 'object') return;
                if (!window.isAdminUnlocked?.() && !window.canCurrentUserUseSettingsMenu?.('wecomReminder')) return;
                const prevCfg = getLocal('work_cache_wecom_notify_config', null);
                const same = JSON.stringify(prevCfg) === JSON.stringify(d.config);
                safeSetLocal('work_cache_wecom_notify_config', d.config);
                if (same) return;
                const modal = document.getElementById('wecomFormatModal');
                if (modal && !window._wecomModalDirty && !modal.contains(document.activeElement)) {
                    window.refreshWecomFormatPreview?.(false);
                }
            });

            bindSync('wecom_handover_sent', 'work_cache_wecom_handover_sent', d => {
                if (!d || !d.sent || typeof d.sent !== 'object') return;
                if (!window.isAdminUnlocked?.() && !window.canCurrentUserUseSettingsMenu?.('wecomReminder')) return;
                window._wecomHandoverSentMap = { ...(window._wecomHandoverSentMap || {}), ...d.sent };
                safeSetLocal('work_cache_wecom_handover_sent', window._wecomHandoverSentMap);
                if (document.getElementById('wecomFormatModal')) {
                    window.refreshWecomFormatPreview?.(false);
                }
            });

            bindSync('user_access_passwords', 'work_cache_user_access_passwords', d => {
                window._userAccessCloudLoaded = true;
                if (!d || typeof d !== 'object') return;
                const nextObj = {
                    gateEnabled: !!d.gateEnabled,
                    users: (d.users && typeof d.users === 'object') ? d.users : {},
                    allowedDevices: (d.allowedDevices && typeof d.allowedDevices === 'object') ? d.allowedDevices : {},
                    guestTabVisibility: (d.guestTabVisibility && typeof d.guestTabVisibility === 'object') ? d.guestTabVisibility : null,
                    updatedAt: Number(d.updatedAt) || 0
                };
                const prevObj = getLocal('work_cache_user_access_passwords', null);
                const same = JSON.stringify(prevObj?.users || {}) === JSON.stringify(nextObj.users)
                    && JSON.stringify(prevObj?.allowedDevices || {}) === JSON.stringify(nextObj.allowedDevices)
                    && JSON.stringify(prevObj?.guestTabVisibility || null) === JSON.stringify(nextObj.guestTabVisibility)
                    && !!prevObj?.gateEnabled === nextObj.gateEnabled;
                safeSetLocal('work_cache_user_access_passwords', nextObj);
                window.applyCsMapAccessPolicy?.();
                if (same) return;
                if (document.getElementById('deviceIdentityListModal')) {
                    window.renderDeviceIdentityListModal?.();
                }
                const modal = document.getElementById('userManageModal');
                if (modal && !modal.contains(document.activeElement) && window._userManageState) {
                    const parsedCfg = window.getUserAccessConfig();
                    const drafts = {};
                    const csMapPerms = {};
                    const tabPerms = {};
                    window.getUserManageMemberList().forEach(({ name }) => {
                        drafts[name] = parsedCfg.users?.[name]?.password || '';
                        csMapPerms[name] = !!parsedCfg.users?.[name]?.canViewCsMap;
                        tabPerms[name] = parsedCfg.users?.[name]?.tabVisibility ? { ...parsedCfg.users[name].tabVisibility } : null;
                    });
                    window._userManageState.drafts = drafts;
                    window._userManageState.csMapPerms = csMapPerms;
                    window._userManageState.tabPerms = tabPerms;
                    window._userManageState.guestTabVis = parsedCfg.guestTabVisibility ? { ...parsedCfg.guestTabVisibility } : null;
                    window.renderUserManageRows?.();
                }
            });

            bindSync('cleaner_workflow', 'work_cache_cleaner_workflow', d => {
                if (d && Array.isArray(d.tasks)) {
                    const nextData = { tasks: d.tasks, logs: d.logs || {}, moves: d.moves || {} };
                    const same = JSON.stringify(nextData) === JSON.stringify(window.cleanerFlowData || {});
                    window.cleanerFlowData = nextData;
                    safeSetLocal('work_cache_cleaner_workflow', window.cleanerFlowData);
                    if (!same && document.getElementById('cleanerFlowModal')) window.renderCleanerFlowModal();
                }
            });

            bindSync('team_members', 'work_cache_team_members', d => {
                if (!window.isAdminUnlocked?.() && !window.canCurrentUserViewCsMap?.()) return;
                csMembersStore = d.members || [];
                safeSetLocal('work_cache_team_members', csMembersStore);
                if (window.currentMapRole !== 'clean') {
                    teamMembers = [...csMembersStore];
                    if ($('scheduleManageModal')?.classList.contains('flex')) window.renderScheduleManager();
                }
            });
            bindSync('member_schedules', 'work_cache_member_schedules', d => {
                if (!window.isAdminUnlocked?.() && !window.canCurrentUserViewCsMap?.()) return;
                const isSelfEcho = !!(d.lastCellEdit && d.lastCellEdit.clientId && d.lastCellEdit.clientId === window._schedCollabClientId);
                if (d.multiDay) {
                    csMultiDaySchedules = d.multiDay;
                } else if (d.schedules && d.date) {
                    csMultiDaySchedules[d.date] = d.schedules;
                }
                if (isSelfEcho) return;
                const prunedCs = window.pruneDateMapInPlace(csMultiDaySchedules, CLOUD_HISTORY_KEEP_DAYS);
                safeSetLocal('work_cache_cs_multiday_schedules', csMultiDaySchedules);
                if (prunedCs.length > 0 && window.isAdminUnlocked?.() && currentUser && db && navigator.onLine && !window._didPruneCloudCsSched) {
                    window._didPruneCloudCsSched = true;
                    syncConfig('member_schedules', { schedules: csSchedulesStore, multiDay: csMultiDaySchedules, date: getNowInputStrs().date });
                }
                window.SchedLearning?.rebuildFromMultiDay('cs', { persist: false, silent: true });
                if (window.currentMapRole !== 'clean') {
                    window.syncActiveTodaySchedule();
                    if (!$('mapPage')?.classList.contains('hidden')) window.updateMapSimulation();
                    if ($('scheduleManageModal')?.classList.contains('flex')) {
                        if (typeof window.applyRemoteScheduleUpdate === 'function') {
                            window.applyRemoteScheduleUpdate(false, d.lastCellEdit || null);
                        } else {
                            if (!window._hasUnsavedGridEdits) window._tempGridValues = null;
                            window.renderScheduleManager(true);
                        }
                    } else if (!window._hasUnsavedGridEdits) {
                        window._tempGridValues = null;
                    }
                }
                if (!$('timelinePage')?.classList.contains('hidden')) window.renderTimeline(false);
                window.scheduleCloudflareReminderSync?.(false);
            });

            bindSync('cs_weekly_roster', 'work_cache_cs_weekly_roster', d => {
                if (!window.isAdminUnlocked?.() && !window.canCurrentUserViewCsMap?.()) return;
                if (window._lastCsRosterLocalEditTs && (Date.now() - window._lastCsRosterLocalEditTs) < 3500) {
                    return;
                }
                if (d && d.roster) {
                    window.csWeeklyRosterStore = d.roster;
                    const prunedRoster = window.pruneDateMapInPlace(window.csWeeklyRosterStore, CLOUD_HISTORY_KEEP_DAYS);
                    safeSetLocal('work_cache_cs_weekly_roster', window.csWeeklyRosterStore);
                    if (prunedRoster.length > 0 && window.isAdminUnlocked?.() && currentUser && db && navigator.onLine && !window._didPruneCloudCsRoster) {
                        window._didPruneCloudCsRoster = true;
                        syncConfig('cs_weekly_roster', { roster: window.csWeeklyRosterStore, presets: window.csShiftPresets });
                    }
                }
                if (d && Array.isArray(d.presets) && d.presets.length > 0) {
                    window.csShiftPresets = d.presets;
                    safeSetLocal('work_cache_cs_shift_presets', window.csShiftPresets);
                }
                if ($('csWeeklyRosterModal') && !$('csWeeklyRosterModal').classList.contains('hidden')) {
                    const brushBox = document.getElementById('csRosterBrushContainer');
                    if (brushBox) brushBox.innerHTML = window.buildCsBrushButtonsHtml();
                    window.refreshCsRosterViewOnly();
                }
            });

            bindSync('clean_team_members', 'work_cache_clean_members', d => {
                cleanMembersStore = d.members || [];
                safeSetLocal('work_cache_clean_members', cleanMembersStore);
                if (window.currentMapRole === 'clean') {
                    teamMembers = [...cleanMembersStore];
                    if ($('scheduleManageModal')?.classList.contains('flex')) window.renderScheduleManager();
                }
            });
            bindSync('clean_member_schedules', 'work_cache_clean_schedules', d => {
                const isSelfEcho = !!(d.lastCellEdit && d.lastCellEdit.clientId && d.lastCellEdit.clientId === window._schedCollabClientId);
                if (d.multiDay) {
                    cleanMultiDaySchedules = d.multiDay;
                } else if (d.schedules && d.date) {
                    cleanMultiDaySchedules[d.date] = d.schedules;
                }
                if (isSelfEcho) return;
                const prunedClean = window.pruneDateMapInPlace(cleanMultiDaySchedules, CLOUD_HISTORY_KEEP_DAYS);
                safeSetLocal('work_cache_clean_multiday_schedules', cleanMultiDaySchedules);
                if (prunedClean.length > 0 && currentUser && db && navigator.onLine && !window._didPruneCloudCleanSched) {
                    window._didPruneCloudCleanSched = true;
                    syncConfig('clean_member_schedules', { schedules: cleanSchedulesStore, multiDay: cleanMultiDaySchedules, date: getNowInputStrs().date });
                }
                window.SchedLearning?.rebuildFromMultiDay('clean', { persist: false, silent: true });
                if (window.currentMapRole === 'clean') {
                    window.syncActiveTodaySchedule();
                    if (!$('mapPage')?.classList.contains('hidden')) window.updateMapSimulation();
                    if ($('scheduleManageModal')?.classList.contains('flex')) {
                        if (typeof window.applyRemoteScheduleUpdate === 'function') {
                            window.applyRemoteScheduleUpdate(true, d.lastCellEdit || null);
                        } else {
                            if (!window._hasUnsavedGridEdits) window._tempGridValues = null;
                            window.renderScheduleManager(true);
                        }
                    } else if (!window._hasUnsavedGridEdits) {
                        window._tempGridValues = null;
                    }
                    if ($('memberRosterModal') && !$('memberRosterModal').classList.contains('hidden')) window.renderMemberRosterListsOnly?.();
                }
            });

            window._cloudAvatarsMap = window._cloudAvatarsMap || {};
            window._didInitialAvatarCloudPush = false;
            window._lastProfilesSyncFp = JSON.stringify(window.shrinkDataForLocalStorage('work_cache_member_profiles', memberProfilesStore));

            bindSync('member_profiles', 'work_cache_member_profiles', d => {
                if (d.profiles) {
                    const nextFp = _fastFpHash(JSON.stringify(d.profiles));
                    const isSameData = (nextFp === window._lastProfilesSyncFp);
                    window._lastProfilesSyncFp = nextFp;

                    const merged = { ...d.profiles };
                    Object.keys(merged).forEach(k => {
                        const pId = String(merged[k]?.id || '').trim().toUpperCase();
                        const keepAv = memberProfilesStore[k]?.avatar
                            || window._cloudAvatarsMap[k]
                            || (pId ? window._cloudAvatarsMap[pId] : '');
                        if (typeof keepAv === 'string' && keepAv.startsWith('data:image')) {
                            merged[k] = { ...merged[k], avatar: keepAv };
                        }
                    });
                    memberProfilesStore = merged;
                    safeSetLocal('work_cache_member_profiles', memberProfilesStore);
                    if (!isSameData) {
                        if (!$('mapPage')?.classList.contains('hidden')) window.updateMapSimulation();
                        if ($('memberRosterModal') && !$('memberRosterModal').classList.contains('hidden')) window.renderMemberRosterListsOnly?.();
                        if ($('scheduleManageModal')?.classList.contains('flex')) window.renderScheduleManager();
                    }
                }
            });

            onSnapshot(cfgDoc('member_avatars_meta'), async (metaSnap) => {
                const remoteTs = metaSnap.exists() ? Number(metaSnap.data()?.updatedAt || 0) : 0;
                const localTs = Number(localStorage.getItem('work_cache_avatars_ts') || 0);
                const hasLocalAvatars = (window._localAvatarCount || 0) > 0;

                if (hasLocalAvatars && localTs > 0 && remoteTs > 0 && remoteTs <= localTs) {
                    return;
                }

                try {
                    const avSnap = await getDoc(cfgDoc('member_avatars'));
                    const cloudAvs = (avSnap.exists() && avSnap.data()?.avatars) ? avSnap.data().avatars : {};
                    const docTs = avSnap.exists() ? Number(avSnap.data()?.updatedAt || 0) : 0;
                    const finalTs = Math.max(remoteTs, docTs) || Date.now();
                    const localAvs = await window.readAllAvatarsFromIDB();
                    const toWriteIdb = [];
                    let uiChanged = false;

                    for (const [rawName, av] of Object.entries(cloudAvs)) {
                        if (typeof av !== 'string' || !av.startsWith('data:image')) continue;
                        const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(rawName) : rawName;
                        window._cloudAvatarsMap[canon] = av;
                        if (memberProfilesStore[canon]?.avatar !== av) {
                            memberProfilesStore[canon] = Object.assign(
                                { id: '', avatar: '', gender: '女', residency: '本地', prefs: [] },
                                memberProfilesStore[canon] || {},
                                { avatar: av }
                            );
                            uiChanged = true;
                        }
                        if (localAvs[canon] !== av) {
                            toWriteIdb.push([`avatar_${canon}`, av]);
                        }
                    }

                    if (!window._didInitialAvatarCloudPush) {
                        window._didInitialAvatarCloudPush = true;
                        if (!avSnap.exists()) {
                            const missingInCloud = {};
                            Object.entries(localAvs).forEach(([rawName, av]) => {
                                const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(rawName) : rawName;
                                if (!cloudAvs[canon] && !cloudAvs[rawName]) {
                                    missingInCloud[canon] = av;
                                }
                            });
                            if (Object.keys(missingInCloud).length > 0) {
                                await window.syncAvatarToCloud(missingInCloud);
                            }
                        } else {
                            // 雲端頭像庫已存在時以雲端為準，清除他機已刪除的殘留頭像避免「復活」
                            const cloudCanonSet = new Set(Object.keys(cloudAvs).map(k => (window.resolveMemberIdentity ? window.resolveMemberIdentity(k) : k)));
                            Object.keys(localAvs).forEach(rawName => {
                                const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(rawName) : rawName;
                                if (!cloudCanonSet.has(canon) && !cloudAvs[rawName]) {
                                    if (window._cloudAvatarsMap) delete window._cloudAvatarsMap[canon];
                                    if (memberProfilesStore[canon]?.avatar) {
                                        memberProfilesStore[canon] = { ...memberProfilesStore[canon], avatar: '' };
                                        uiChanged = true;
                                    }
                                    idbDel(`avatar_${rawName}`).catch(() => {});
                                    if (canon !== rawName) idbDel(`avatar_${canon}`).catch(() => {});
                                }
                            });
                        }
                    }

                    if (toWriteIdb.length > 0) {
                        const dbInst = await openIDB();
                        await new Promise((resolve) => {
                            const tx = dbInst.transaction(IDB_STORE, 'readwrite');
                            const store = tx.objectStore(IDB_STORE);
                            toWriteIdb.forEach(([k, v]) => store.put(v, k));
                            tx.oncomplete = () => resolve();
                            tx.onerror = () => resolve();
                        });
                        window._localAvatarCount = Object.keys({ ...localAvs, ...cloudAvs }).length;
                    }

                    try { localStorage.setItem('work_cache_avatars_ts', String(finalTs)); } catch (e) {}
                    if (!metaSnap.exists() && Object.keys(cloudAvs).length > 0) {
                        syncConfig('member_avatars_meta', { updatedAt: finalTs }, true);
                    }

                    if (uiChanged) {
                        if (!$('mapPage')?.classList.contains('hidden')) window.updateMapSimulation();
                        if ($('memberRosterModal') && !$('memberRosterModal').classList.contains('hidden')) window.renderMemberRosterListsOnly?.();
                        if ($('scheduleManageModal')?.classList.contains('flex')) window.renderScheduleManager();
                    }
                } catch (e) {
                    console.error('按需同步頭像失敗:', e);
                }
            }, () => {});

            bindSync('loc_priority', 'work_cache_loc_priority', d => {
                if (d && d.matrix) {
                    window.locPriorityMatrix = d.matrix;
                    safeSetLocal('work_cache_loc_priority', window.locPriorityMatrix);
                    if ($('positionPriorityModal') && !$('positionPriorityModal').classList.contains('hidden')) {
                        window.renderPositionPriorityBoard();
                    }
                }
            });

            bindSync('duty_filter', 'work_cache_duty_filter', d => {
                if (d && d.filter) {
                    const same = JSON.stringify(d.filter) === JSON.stringify(window.activeDutyMembersFilter || {});
                    window.activeDutyMembersFilter = d.filter;
                    safeSetLocal('work_cache_duty_filter', window.activeDutyMembersFilter);
                    if (same) return;
                    if ($('memberRosterModal') && !$('memberRosterModal').classList.contains('hidden')) {
                        window.renderMemberRosterListsOnly();
                        window.updateRosterHeaderButtonsUI();
                    }
                    if ($('scheduleManageModal')?.classList.contains('flex')) {
                        window.renderScheduleManager();
                    }
                }
            });

            bindSync('stall_database', STALL_STORAGE_KEY, d => {
                if (d && Array.isArray(d.stalls) && d.stalls.length > 0) {
                    const remoteTs = Number(d.updatedAt || 0);
                    const localTs = Number(window._stallDbUpdatedAt || 0);
                    if (localTs === 0 || remoteTs > localTs) {
                        window.stallList = window.normalizeStallList(d.stalls);
                        window._stallDbUpdatedAt = remoteTs || Date.now();
                        _invalidateStallCaches();
                        safeSetLocal(STALL_STORAGE_KEY, window.stallList);
                        safeSetLocal('work_cache_stall_db_updated_at', window._stallDbUpdatedAt);
                        window.refreshAllStallDependentViews();
                    }
                }
            });

            ['1', 'J', 'R', 'X'].forEach(prefix => {
                bindSync(`stall_owner_photos_${prefix}`, `work_cache_stall_owner_photos_${prefix}`, d => {
                    const remotePhotos = (d && d.photos && typeof d.photos === 'object') ? d.photos : {};
                    window._stallOwnerPhotosMap = window._stallOwnerPhotosMap || {};
                    const changedKeys = [];

                    Object.keys(window._stallOwnerPhotosMap).forEach(k => {
                        if (k.startsWith(`${prefix}-`) && !remotePhotos[k]) {
                            delete window._stallOwnerPhotosMap[k];
                            idbDel(`stall_photo_${k}`).catch(() => {});
                            changedKeys.push(k);
                        }
                    });
                    const idbBatchEntries = [];
                    Object.entries(remotePhotos).forEach(([k, val]) => {
                        if (typeof val === 'string' && val.startsWith('data:image') && window._stallOwnerPhotosMap[k] !== val) {
                            window._stallOwnerPhotosMap[k] = val;
                            idbBatchEntries.push([`stall_photo_${k}`, val]);
                            changedKeys.push(k);
                        }
                    });
                    if (idbBatchEntries.length > 0 && typeof idbSetMany === 'function') {
                        idbSetMany(idbBatchEntries).catch(() => {});
                    }

if (changedKeys.length > 0) {
                        if (!$('closingPage')?.classList.contains('hidden') && $('stallQueryInput')?.value.trim()) {
                            window.searchStall();
                        }
                        if (!$('patrolPage')?.classList.contains('hidden')) {
                            if (changedKeys.length <= 8 && typeof window.updateSinglePatrolCardUI === 'function' && typeof window.getPatrolStalls === 'function') {
                                const allSt = window.getPatrolStalls();
                                changedKeys.forEach(k => {
                                    const st = allSt.find(s => s.id === k.toUpperCase());
                                    if (st) window.updateSinglePatrolCardUI(st, true);
                                });
                            } else {
                                window.renderPatrol?.();
                            }
                        }
                        const openModalKey = document.getElementById('patrolOwnerPhotoModal')?.dataset?.stallKey;
                        if (openModalKey && changedKeys.some(k => k.toUpperCase() === openModalKey.toUpperCase())) {
                            window.refreshPatrolOwnerPhotoModal?.(openModalKey);
                        }
                    }
                });
            });

            bindSync('duty_filter_mode', 'work_cache_duty_filter_mode', d => {
                if (d && d.mode) {
                    const same = JSON.stringify(d.mode) === JSON.stringify(window.dutyFilterModeEnabled || {});
                    window.dutyFilterModeEnabled = d.mode;
                    safeSetLocal('work_cache_duty_filter_mode', window.dutyFilterModeEnabled);
                    if (same) return;
                    if ($('memberRosterModal') && !$('memberRosterModal').classList.contains('hidden')) {
                        window.renderMemberRosterListsOnly();
                        window.updateRosterHeaderButtonsUI();
                    }
                    if ($('scheduleManageModal')?.classList.contains('flex')) {
                        window.renderScheduleManager();
                    }
                }
            });

            bindSync('schedule_learning_model', 'work_cache_schedule_learning_model', d => {
                if (d && d.model && typeof d.model === 'object') {
                    const localTs = Number(window.schedLearningModel?.updatedAt || 0);
                    const remoteTs = Number(d.model.updatedAt || 0);
                    if (localTs === 0 || remoteTs > localTs) {
                        const base = typeof createDefaultLearningModel === 'function'
                            ? createDefaultLearningModel()
                            : { version: 2, updatedAt: 0, settings: { enabled: true, weight: 0.65 }, roles: { cs: { learnedDates: {}, members: {} }, clean: { learnedDates: {}, members: {} } } };
                        window.schedLearningModel = {
                            ...base,
                            ...d.model,
                            settings: { ...base.settings, ...(d.model.settings || {}) },
                            roles: {
                                cs: { learnedDates: {}, members: {}, ...(d.model.roles?.cs || {}) },
                                clean: { learnedDates: {}, members: {}, ...(d.model.roles?.clean || {}) }
                            }
                        };
                        safeSetLocal('work_cache_schedule_learning_model', window.schedLearningModel);
                        if (document.getElementById('learningInsightsModal')) window.SchedLearning?.renderModal?.();
                        window.SmartSchedUI?.refreshDrawerAndBanner?.();
                    }
                }
            });

bindSync('tab_visibility', 'work_cache_tab_visibility', d => {
                const prevSig = JSON.stringify({ v: tabVisibilityState, o: tabOrderList });
                let nextVis = tabVisibilityState;
                let nextOrder = tabOrderList;

                if (d.visibility) {
                    nextVis = { ...defaultTabVisibility, ...d.visibility };
                    if (nextVis['dashboard'] === undefined) nextVis['dashboard'] = true;
                }
                if (d.order && Array.isArray(d.order)) {
                    nextOrder = d.order.filter(k => !!tabMetadataMap[k]);
                    if (!nextOrder.includes('dashboard')) nextOrder.unshift('dashboard');
                    defaultTabOrder.forEach(k => {
                        if (!nextOrder.includes(k)) nextOrder.push(k);
                    });
                }

                if (JSON.stringify({ v: nextVis, o: nextOrder }) === prevSig) return;
                tabVisibilityState = nextVis;
                tabOrderList = nextOrder;
                safeSetLocal('work_cache_tab_visibility', tabVisibilityState);
                safeSetLocal('work_tab_order_ids', tabOrderList);
                window.applyTabVisibility();
            });

            window._patrolDateUnsubs = window._patrolDateUnsubs || {};
window.listenPatrolDateDoc = (dateKey) => {
                if (!currentUser || !db || !dateKey) return;

                const todayKey = getTodayDateStr();
                Object.keys(window._patrolDateUnsubs).forEach(oldKey => {
                    if (oldKey !== dateKey && oldKey !== todayKey) {
                        try { window._patrolDateUnsubs[oldKey](); } catch (e) {}
                        delete window._patrolDateUnsubs[oldKey];
                    }
                });

                if (window._patrolDateUnsubs[dateKey]) return;

                const dateRef = cfgDoc(`patrol_history_${dateKey}`);
                window._patrolDateUnsubs[dateKey] = onSnapshot(dateRef, (snap) => {
                    let hasUpdated = false;
                    let patrolNeedFullRender = false;
                    const changedPatrolKeys = new Set();

                    if (!snap.exists()) {
                        return;
                    }

                    const docData = snap.data() || {};
                    const rawRemote = docData[dateKey] !== undefined ? docData[dateKey] : (docData.stalls || docData);
                    const remoteDay = (rawRemote && typeof rawRemote === 'object') ? { ...rawRemote } : {};
                    const clearedAt = Number(docData._clearedAt) || 0;

                    delete remoteDay._clearedAt;
                    delete remoteDay._ts;

                    const localQueueClearTs = window._patrolPendingQueue?.[dateKey]?._CLEAR_ALL_DAY_?.ts || 0;
                    if (clearedAt > 0 && clearedAt >= localQueueClearTs) {
                        if (patrolHistoryStore[dateKey] && Object.keys(patrolHistoryStore[dateKey]).length > 0) {
                            delete patrolHistoryStore[dateKey];
                            hasUpdated = true;
                            patrolNeedFullRender = true;
                        }
                        if (window._patrolPendingQueue?.[dateKey]?._CLEAR_ALL_DAY_) {
                            delete window._patrolPendingQueue[dateKey]._CLEAR_ALL_DAY_;
                            safeSetLocal('work_pending_patrol_queue', window._patrolPendingQueue);
                        }
                    }

                    if (!patrolHistoryStore[dateKey]) patrolHistoryStore[dateKey] = {};
                    const localDay = patrolHistoryStore[dateKey];

                    Object.keys(localDay).forEach(sKey => {
                        const hasPendingChange = window._patrolPendingQueue?.[dateKey]?.[sKey];
                        if (!remoteDay[sKey] && !hasPendingChange) {
                            delete localDay[sKey];
                            hasUpdated = true;
                            changedPatrolKeys.add(sKey);
                        }
                    });

                    Object.keys(remoteDay).forEach(sKey => {
                        const remoteStall = remoteDay[sKey];
                        if (!remoteStall || typeof remoteStall !== 'object') return;

                        if (!localDay[sKey]) localDay[sKey] = {};
                        const targetLocalStall = localDay[sKey];

                        PATROL_TIME_SLOTS.forEach(slotName => {
                            if (window._patrolPendingQueue?.[dateKey]?.[sKey]?.[slotName]) return;

                            const rTs = Number(remoteStall[`${slotName}_ts`]) || 0;
                            const lTs = Number(targetLocalStall[`${slotName}_ts`]) || 0;

if (rTs > lTs || (lTs === 0 && remoteStall[slotName] !== undefined)) {
                                const rVal = remoteStall[slotName] || '';
                                const rLoc = !!remoteStall[`${slotName}_locked`];
                                const rRea = remoteStall[`${slotName}_reason`] || '';
                                const rUsr = remoteStall[`${slotName}_user`] || '';
                                if (targetLocalStall[slotName] !== rVal || 
                                    !!targetLocalStall[`${slotName}_locked`] !== rLoc || 
                                    (targetLocalStall[`${slotName}_reason`] || '') !== rRea || 
                                    (targetLocalStall[`${slotName}_user`] || '') !== rUsr || 
                                    targetLocalStall[`${slotName}_ts`] !== rTs) {
                                    targetLocalStall[slotName] = rVal;
                                    targetLocalStall[`${slotName}_locked`] = rLoc;
                                    targetLocalStall[`${slotName}_reason`] = rRea;
                                    targetLocalStall[`${slotName}_user`] = rUsr;
                                    targetLocalStall[`${slotName}_ts`] = rTs;
                                    hasUpdated = true;
                                    changedPatrolKeys.add(sKey);
                                }
                            }
                        });
                    });

if (hasUpdated) {
                        safeSetLocal('work_cache_patrol_history', patrolHistoryStore);
                        if (currentPatrolDate === dateKey) {
                            patrolState = patrolHistoryStore[currentPatrolDate] || {};
                            if (!$('patrolPage')?.classList.contains('hidden')) {
                                if (!patrolNeedFullRender && changedPatrolKeys.size > 0 && changedPatrolKeys.size <= 8 && typeof window.updateSinglePatrolCardUI === 'function' && typeof window.getPatrolStalls === 'function') {
                                    const allStalls = window.getPatrolStalls();
                                    let anyUpdated = false;
                                    changedPatrolKeys.forEach(sKey => {
                                        const st = allStalls.find(s => `${s.floor}-${s.id}` === sKey || s.id === sKey);
                                        if (st) {
                                            window.updateSinglePatrolCardUI(st);
                                            anyUpdated = true;
                                        }
                                    });
                                    if (!anyUpdated) window.updatePatrolProgressUI?.();
                                } else {
                                    window.renderPatrol();
                                }
                            }
                        }
                        window.scheduleDashboardUpdate?.();
                    }
                }, console.error);
            };

            window.listenPatrolDateDoc(currentPatrolDate);

            onSnapshot(cfgDoc('hygiene_records'), (snap) => {
                if (!snap.exists()) return;
                const remoteRecords = snap.data()?.records || {};
                const activeHygDate = currentHygieneDate || getTodayDateStr();
                let hygUpdated = false;
                let hygNeedFull = false;
                const changedHygIds = new Set();
                Object.keys(remoteRecords).forEach(dKey => {
                    if (!hygieneRecordsStore[dKey]) hygieneRecordsStore[dKey] = {};
                    const rDay = remoteRecords[dKey] || {};
                    Object.keys(rDay).forEach(sId => {
                        const rItem = rDay[sId];
                        if (!rItem || typeof rItem !== 'object') return;
                        const lItem = hygieneRecordsStore[dKey][sId];
                        if (!lItem || (Number(rItem.ts) || 0) > (Number(lItem.ts) || 0)) {
                            hygieneRecordsStore[dKey][sId] = { ...rItem };
                            hygUpdated = true;
                            if (dKey === activeHygDate) {
                                if (sId === '_meta') hygNeedFull = true;
                                else changedHygIds.add(sId);
                            }
                        }
                    });
                });
                if (hygUpdated) {
                    safeSetLocal('work_cache_hygiene_records', hygieneRecordsStore);
                    if ($('hygienePage') && !$('hygienePage').classList.contains('hidden')) {
                        if (!hygNeedFull && changedHygIds.size > 0 && changedHygIds.size <= 12 && typeof window.updateSingleHygieneRowUI === 'function') {
                            changedHygIds.forEach(sId => window.updateSingleHygieneRowUI(sId));
                        } else if (hygNeedFull || changedHygIds.size > 12) {
                            window.renderHygienePage();
                        }
                    }
                }
            }, err => console.warn('衛生紀錄監聽異常:', err));

            window.flushPendingTempSync?.();

            const _ALL_PATROL_TEMP_FIELDS = [...RAW_TEMPERATURE_POINTS.map(p => p.id), 'recorder'];

            onSnapshot(cfgDoc('patrol_temp_records'), (snap) => {
                if (!snap.exists()) return;
                const remoteRecords = snap.data()?.records || {};
                let tempUpdated = false;

                Object.keys(remoteRecords).forEach(dKey => {
                    const remoteSlots = remoteRecords[dKey] || {};
                    if (!patrolTempRecords[dKey]) patrolTempRecords[dKey] = {};

                    Object.keys(remoteSlots).forEach(sName => {
                        const rSlotObj = remoteSlots[sName] || {};
                        if (!patrolTempRecords[dKey][sName]) patrolTempRecords[dKey][sName] = {};
                        const lSlotObj = patrolTempRecords[dKey][sName];

                        for (let fi = 0; fi < _ALL_PATROL_TEMP_FIELDS.length; fi++) {
                            const fKey = _ALL_PATROL_TEMP_FIELDS[fi];
                            const rTs = Number(rSlotObj[`${fKey}_ts`]) || 0;
                            const lTs = Number(lSlotObj[`${fKey}_ts`]) || 0;

                            if (rTs > lTs || (lTs === 0 && rSlotObj[fKey] !== undefined)) {
                                const newVal = String(rSlotObj[fKey] || '').trim();
                                const curLocalVal = String(lSlotObj[fKey] || '').trim();
                                if (curLocalVal !== newVal || lSlotObj[`${fKey}_ts`] !== rTs) {
                                    if (newVal === '') {
                                        delete lSlotObj[fKey];
                                    } else {
                                        lSlotObj[fKey] = newVal;
                                    }
                                    lSlotObj[`${fKey}_ts`] = rTs;
                                    tempUpdated = true;
                                }
                            }
                        }
                    });
                });

                if (tempUpdated) {
                    safeSetLocal('work_cache_patrol_temp_records', patrolTempRecords);
                    if ($('tempStatsModal') && !$('tempStatsModal').classList.contains('hidden')) {
                        window.renderTempModalList();
                    }
                    if (window._keypadMode === 'temp' && !$('tempKeypadModal')?.classList.contains('hidden') && window.activeTempKeypadPointId) {
                        const curSlotTemps = (patrolTempRecords[currentPatrolDate] || {})[patrolSlot] || {};
                        const curVal = curSlotTemps[window.activeTempKeypadPointId] || '';
                        const popupDisplay = $('tempKeypadCurrentDisplay');
                        if (popupDisplay) popupDisplay.innerText = curVal || '---';
                    }
                    window.updateFloatingTempBadgeUI?.();
                    window.scheduleDashboardUpdate?.();
                }
            }, err => console.warn('溫度即時監聽異常:', err));

bindSync('coldRoom', 'coldRoomRecords', d => {
                if (d.records) { crRecords = d.records; safeSetLocal('coldRoomRecords', crRecords); }
                if (Array.isArray(d.types) && d.types.length > 0) {
                    const delList = getLocal('coldRoomDeletedTypes', []);
                    const mergedTypes = Array.from(new Set([...crItemTypes, ...d.types])).filter(t => !delList.includes(t));
                    if (mergedTypes.length > 0) {
                        crItemTypes = mergedTypes;
                        safeSetLocal('coldRoomTypes', crItemTypes);
                    }
                    if ($('crAddModal')?.classList.contains('flex')) window.crRenderTypesInModal();
                }
                if (Array.isArray(d.stalls) && d.stalls.length > 0) {
                    const map = new Map();
                    d.stalls.forEach(s => {
                        if (s && s.id) map.set(String(s.id).toUpperCase(), s);
                    });
                    crStallList = Array.from(map.values());
                    safeSetLocal('coldRoomStalls', crStallList);
                    if ($('crAddModal')?.classList.contains('flex')) window.crRenderTenantSelect?.();
                }
                if (!$('coldRoomPage')?.classList.contains('hidden')) {
            if (typeof window.crUpdateCountdownsOnly === 'function') window.crUpdateCountdownsOnly();
            else window.crRenderList();
        }
                window.scheduleDashboardUpdate?.();

            });

            bindSync('procurement_records', 'work_cache_procurement_records', d => {
                if (Array.isArray(d.records)) {
                    const isSelfEcho = d.updatedAt && window._prLastSavedUpdatedAt && d.updatedAt === window._prLastSavedUpdatedAt;
                    window.procurementRecords = d.records;
                    safeSetLocal('work_cache_procurement_records', window.procurementRecords);
                    if (!isSelfEcho && $('procurementPage') && !$('procurementPage').classList.contains('hidden')) {
                        window.renderProcurementPage?.();
                    }
                }
            });

            const galleryItemsQuery = query(
                collection(db, 'artifacts', appId, 'public', 'data', 'gallery_items'),
                orderBy('id', 'desc'),
                limit(600)
            );
            const _galleryRemoteMap = new Map();
            window._galleryRemoteMetaMap = _galleryRemoteMap;
            window._galleryConfirmedRemoteIds = window._galleryConfirmedRemoteIds || new Set();
            window._galleryPendingWriteIds = window._galleryPendingWriteIds || new Set();
            window._galleryLastSnapshotFromCache = true;
            window._gallerySnapshotDead = false;
            let _gallerySnapshotInited = false;
            let _galleryIdbSaveTimer = null;
            let _galleryUnsub = null;
            let _galleryResubDelayMs = 3000;
            let _galleryResubTimer = null;

            window.addEventListener('pagehide', () => {
                if (_galleryIdbSaveTimer) {
                    clearTimeout(_galleryIdbSaveTimer);
                    _galleryIdbSaveTimer = null;
                    saveGalleryItemsSafe(galleryItems);
                }
            });

            const subscribeGalleryItems = () => {
                if (_galleryUnsub) { try { _galleryUnsub(); } catch (_) {} _galleryUnsub = null; }
                window._gallerySnapshotDead = false;
                _galleryUnsub = onSnapshot(galleryItemsQuery, { includeMetadataChanges: true }, (snap) => {
                    _galleryResubDelayMs = 3000;
                    const isFromCache = !!(snap.metadata && snap.metadata.fromCache);
                    const cacheStateFlipped = (window._galleryLastSnapshotFromCache !== isFromCache);
                    window._galleryLastSnapshotFromCache = isFromCache;

                    const changes = _gallerySnapshotInited && typeof snap.docChanges === 'function'
                        ? snap.docChanges({ includeMetadataChanges: true })
                        : null;
                    if (changes && changes.length === 0 && !cacheStateFlipped) return;

                    const currentLocalMap = new Map();
                    const currentLocalDeleted = new Map();
                    for (let i = 0; i < galleryItems.length; i++) {
                        const it = galleryItems[i];
                        if (!it?.id) continue;
                        const idStr = String(it.id);
                        currentLocalMap.set(idStr, it);
                        if (it.isDeleted) currentLocalDeleted.set(idStr, it);
                    }

                    const newIncomingItems = [];
                    let syncStatusFlipped = cacheStateFlipped;
                    const blobVersionsToEvictAfterMerge = [];
                    window._notifiedPhotoIds = window._notifiedPhotoIds || new Set();

                    const processRemoteDoc = (d) => {
                        const it = d.data();
                        if (!it) return;
                        const idStr = String(it.id || d.id || '');
                        if (!idStr) return;
                        if (!it.id) it.id = idStr;
                        const hasPendingWrite = !!(d.metadata && d.metadata.hasPendingWrites);
                        const wasPendingWrite = window._galleryPendingWriteIds.has(idStr);
                        if (hasPendingWrite) {
                            window._galleryPendingWriteIds.add(idStr);
                            if (!wasPendingWrite) syncStatusFlipped = true;
                        } else {
                            if (wasPendingWrite) syncStatusFlipped = true;
                            window._galleryPendingWriteIds.delete(idStr);
                            if (!isFromCache) window._galleryConfirmedRemoteIds.add(idStr);
                        }

                        if (it.isDeleted === true) {
                            it.isDeleted = true;
                            it.deletedAt = it.deletedAt || currentLocalDeleted.get(idStr)?.deletedAt || it.updatedAt || it.createdAt || Date.now();
                        } else if (it.isDeleted === false) {
                            it.isDeleted = false;
                            delete it.deletedAt;
                        } else if (currentLocalDeleted.has(idStr)) {
                            it.isDeleted = true;
                            it.deletedAt = currentLocalDeleted.get(idStr)?.deletedAt || it.updatedAt || Date.now();
                        } else {
                            it.isDeleted = false;
                        }

                        const existingLocal = currentLocalMap.get(idStr);
                        if (existingLocal && window.getGalleryImgVer(it) !== window.getGalleryImgVer(existingLocal)) {
                            blobVersionsToEvictAfterMerge.push({ idStr, oldVer: window.getGalleryImgVer(existingLocal) });
                        }

                        const ageMs = (window.getServerAlignedNowMs ? window.getServerAlignedNowMs() : Date.now()) - (Number(it.createdAt) || 0);
                        const isBrandNew = ageMs >= -60000 && ageMs < 60000;
                        const isNotMe = !isFromCache && !hasPendingWrite && (!it.sessionId || it.sessionId !== window.clientSessionId) && (!it.deviceId || it.deviceId !== window.clientDeviceId);
                        const alreadyExistsLocally = currentLocalMap.has(idStr);

                        if (isBrandNew && isNotMe && !alreadyExistsLocally && !it.isDeleted && !window._notifiedPhotoIds.has(idStr)) {
                            window._notifiedPhotoIds.add(idStr);
                            newIncomingItems.push(it);
                        }

                        _galleryRemoteMap.set(idStr, it);
                    };

                    if (!_gallerySnapshotInited || !changes || cacheStateFlipped) {
                        _galleryRemoteMap.clear();
                        if (!isFromCache) window._galleryConfirmedRemoteIds.clear();
                        window._galleryPendingWriteIds.clear();
                        snap.docs.forEach(processRemoteDoc);
                        _gallerySnapshotInited = true;
                    } else {
                        for (let ci = 0; ci < changes.length; ci++) {
                            const ch = changes[ci];
                            if (ch.type === 'removed') {
                                const remId = String(ch.doc.data()?.id || ch.doc.id);
                                _galleryRemoteMap.delete(remId);
                                window._galleryConfirmedRemoteIds.delete(remId);
                                if (window._galleryPendingWriteIds.delete(remId)) syncStatusFlipped = true;
                            } else {
                                processRemoteDoc(ch.doc);
                            }
                        }
                    }
                    const remoteMap = _galleryRemoteMap;

                    const pendingUploadIdSet = new Set();
                    (window._uploadQueue || []).forEach(q => { if (q) pendingUploadIdSet.add(String(q.tempId || q.id || '')); });
                    const diskOfflineUploads = getLocal('work_pending_offline_uploads', []);
                    if (Array.isArray(diskOfflineUploads)) {
                        diskOfflineUploads.forEach(q => { if (q) pendingUploadIdSet.add(String(q.tempId || q.id || '')); });
                    }

                    const nowMergeTs = Date.now();
                    const recentUpMap = window._recentlyUploadedIds instanceof Map ? window._recentlyUploadedIds : null;
                    if (recentUpMap) {
                        recentUpMap.forEach((ts, k) => { if (nowMergeTs - ts > 120000) recentUpMap.delete(k); });
                    }

                    const mergedMap = new Map();
                    const remoteWonIds = new Set();
                    galleryItems.forEach(localIt => {
                        const idStr = String(localIt.id);
                        if (remoteMap.has(idStr)) {
                            const remoteIt = remoteMap.get(idStr);
                            if (localIt.isDeleted === true && localIt.isManualDeleted === false && remoteIt.isDeleted === false && !remoteIt.restored && (localIt.updatedAt || 0) > (remoteIt.updatedAt || 0)) {
                                mergedMap.set(idStr, localIt);
                            } else if ((remoteIt.updatedAt || 0) >= (localIt.updatedAt || 0)) {
                                mergedMap.set(idStr, remoteIt);
                                remoteWonIds.add(idStr);
                            } else {
                                mergedMap.set(idStr, localIt);
                            }
                        } else if (pendingUploadIdSet.has(idStr) || (recentUpMap && recentUpMap.has(idStr))) {
                            mergedMap.set(idStr, localIt);
                        }
                    });

                    remoteMap.forEach((remoteIt, idStr) => {
                        if (!mergedMap.has(idStr)) {
                            mergedMap.set(idStr, remoteIt);
                            remoteWonIds.add(idStr);
                        }
                    });

                    blobVersionsToEvictAfterMerge.forEach(({ idStr, oldVer }) => {
                        if (remoteWonIds.has(idStr) && !pendingUploadIdSet.has(idStr)) {
                            memoryImageCache.delete(`${idStr}_v_${oldVer}`);
                            thumbImageCache.delete(`thumb_${idStr}_v_${oldVer}`);
                            idbDel(`${idStr}_v_${oldVer}`).catch(() => {});
                            idbDel(`thumb_${idStr}_v_${oldVer}`).catch(() => {});
                        }
                    });

                    const _makeGallerySig = (arr) => (arr || []).map(x => `${x.id}_${x.title || ''}_${x.time || ''}_${x.category || ''}_${x.updatedAt || 0}_${x.imgVersion || 0}_${x.chunkCount || 0}_${x.thumb ? x.thumb.length : 0}_${!!x.isDeleted}_${!!x.isManualDeleted}_${!!x.restored}_${x.deletedAt || 0}_${!!x.isExported}`).join('|');
                    const _prevGallerySig = _makeGallerySig(galleryItems);
                    const _nextGalleryList = Array.from(mergedMap.values()).sort((a, b) => (b.id || '').localeCompare(a.id || ''));
                    const _galleryChanged = (_makeGallerySig(_nextGalleryList) !== _prevGallerySig);

                    galleryItems = _nextGalleryList;
                    if (_galleryChanged) {
                        clearTimeout(_galleryIdbSaveTimer);
                        _galleryIdbSaveTimer = setTimeout(() => {
                            _galleryIdbSaveTimer = null;
                            saveGalleryItemsSafe(galleryItems);
                        }, 300);
                    }

                    if (!isFromCache) {
                        window._galleryCloudLoaded = true;
                        if (!window._scheduledIdbGc) {
                            window._scheduledIdbGc = true;
                            setTimeout(() => window.cleanupOrphanedGalleryIdbCache?.(false), 4500);
                        }
                        if ((Number(window.timeOffset) || 0) === 0 && !isFastForwarding) {
                            window._lastAutoArchiveRunTs = 0;
                            window.autoCleanupGalleryToTrash();
                        }
                    }
                    if (_galleryChanged || syncStatusFlipped) {
                        if (!$('galleryPage')?.classList.contains('hidden')) window.renderGallery();
                        window.updateGalleryUploadStatusBanner?.();
                        if (_galleryChanged) {
                            window.autoSyncClosedStallsToPatrol(true);
                            if ($('galleryTrashModal') && !$('galleryTrashModal').classList.contains('hidden')) {
                                window.renderTrashList();
                            }
                        }
                    }

                    if (newIncomingItems.length > 0) {
                        window.playAlertSound();
                        window.showGalleryTopNotification(newIncomingItems.length, '', newIncomingItems);
                    }
                    if (_galleryChanged) {
                        window.scheduleDashboardUpdate?.();
                    }
                }, (err) => {
                    console.error('圖庫即時監聽中斷，將自動重新訂閱：', err);
                    window._gallerySnapshotDead = true;
                    window.reportCloudError?.('圖庫即時監聽中斷', err);
                    clearTimeout(_galleryResubTimer);
                    const waitMs = _galleryResubDelayMs;
                    _galleryResubDelayMs = Math.min(30000, _galleryResubDelayMs * 2);
                    _galleryResubTimer = setTimeout(() => {
                        if (currentUser && db && navigator.onLine) subscribeGalleryItems();
                    }, waitMs);
                });
            };
            window.resubscribeGalleryItems = subscribeGalleryItems;
            subscribeGalleryItems();

            // 操作日誌依權限訂閱（無 menu_logs 權限者不下載日誌，且嚴禁匿名訪客在背景執行雲端日誌刪除）
            window._galleryLogsSubscribed = false;
            window.ensureGalleryLogsSubscribed = () => {
                if (window._galleryLogsSubscribed || !currentUser || !db) return;
                if (!window.isAdminUnlocked?.() && !window.canCurrentUserUseSettingsMenu?.('logs')) return;
                window._galleryLogsSubscribed = true;
                try {
                    const LOG_RETENTION_MS = 5 * 24 * 60 * 60 * 1000;
                    const cutoffTs = Date.now() - LOG_RETENTION_MS;
                    const logColRef = collection(db, 'artifacts', appId, 'public', 'data', 'gallery_logs');
                    const logQuery = query(logColRef, where('timestamp', '>=', cutoffTs), orderBy('timestamp', 'desc'), limit(200));

                    // 僅已解鎖管理員於真實時鐘下才允許觸發雲端逾 5 日日誌清理
                    const todayPruneKey = getNowInputStrs().date;
                    let lastPruneDay = '';
                    try { lastPruneDay = localStorage.getItem('work_last_cloud_log_prune_day') || ''; } catch (_) {}
                    if (window.isAdminUnlocked?.() && window.isUsingRealClockForPrune?.() && !window._didPruneCloudOldLogs && lastPruneDay !== todayPruneKey) {
                        window._didPruneCloudOldLogs = true;
                        const safeExpiredCutoff = (window.getServerAlignedNowMs ? window.getServerAlignedNowMs() : Date.now()) - LOG_RETENTION_MS - 120000;
                        const expiredLogQuery = query(logColRef, where('timestamp', '<', safeExpiredCutoff), limit(400));
                        getDocs(expiredLogQuery).then(expSnap => {
                            try { localStorage.setItem('work_last_cloud_log_prune_day', todayPruneKey); } catch (_) {}
                            if (expSnap.empty) return;
                            const batch = writeBatch(db);
                            expSnap.forEach(d => batch.delete(d.ref));
                            return batch.commit();
                        }).catch(err => console.warn('背景清理逾 5 日雲端日誌略過:', err));
                    }

                    onSnapshot(logQuery, (snap) => {
                        let list = [];
                        const nowTs = Date.now();

                        snap.forEach(d => {
                            const data = d.data();
                            if (data.timestamp && (nowTs - data.timestamp) <= LOG_RETENTION_MS) {
                                list.push({ id: d.id, ...data });
                            }
                        });

                        window.saveAndPruneLogs5Days(list, false);
                        if ($('galleryLogsModal') && !$('galleryLogsModal').classList.contains('hidden')) {
                            window.renderGalleryLogs();
                        }
                        window.scheduleDashboardUpdate?.();
                    }, err => {
                        window._galleryLogsSubscribed = false;
                        window.reportCloudError('操作日誌監聽中斷', err);
                    });
                } catch (e) {
                    window._galleryLogsSubscribed = false;
                    window.reportCloudError('操作日誌初始化失敗', e);
                }
            };
            if ($('galleryLogsModal') && !$('galleryLogsModal').classList.contains('hidden')) {
                window.ensureGalleryLogsSubscribed();
            } else if (window._deferredSyncFlushed) {
                window.ensureGalleryLogsSubscribed();
            } else {
                // 排入開機閒置佇列自動背景同步，讓儀表板「最近操作日誌」即時更新，且點開操作日誌時不會再出現補刪跳動
                window._deferredSyncQueue.push(() => window.ensureGalleryLogsSubscribed());
            }

}

        window.openDataBackupModal = () => {
            if (!window.canCurrentUserUseSettingsMenu?.('dataBackup')) {
                window.showToast?.('🔒 此功能未開放權限', true);
                return;
            }
            document.getElementById('dataBackupModal')?.remove();
            const modalHtml = `
            <div id="dataBackupModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[10120] flex items-center justify-center p-4" onclick="if(event.target===this)this.remove()">
                <div class="bg-white rounded-2xl w-full max-w-[320px] shadow-2xl border border-slate-200 overflow-hidden animate-pop-in" onclick="event.stopPropagation()">
                    <header class="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                        <h3 class="font-black text-sm text-slate-800 flex items-center gap-1.5">
                            <i data-lucide="hard-drive" class="w-4 h-4 text-blue-600"></i>
                            <span>資料備份與還原</span>
                        </h3>
                        <button type="button" onclick="document.getElementById('dataBackupModal')?.remove()" class="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer">✕</button>
                    </header>
                    <div class="p-3.5 space-y-2.5">
                        <button type="button" onclick="document.getElementById('dataBackupModal')?.remove(); window.exportData();" class="w-full flex items-center gap-3 p-3 rounded-xl bg-blue-50 hover:bg-blue-100/80 border border-blue-200 text-left transition-colors active:scale-98 cursor-pointer">
                            <span class="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                                <i data-lucide="download" class="w-4 h-4"></i>
                            </span>
                            <div class="min-w-0">
                                <div class="text-xs font-black text-blue-900">導出資料備份</div>
                                <div class="text-[10.5px] font-bold text-blue-700/80 mt-0.5">下載完整 JSON 備份檔到本機</div>
                            </div>
                        </button>
                        <button type="button" onclick="document.getElementById('dataBackupModal')?.remove(); document.getElementById('importInput')?.click();" class="w-full flex items-center gap-3 p-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-left transition-colors active:scale-98 cursor-pointer">
                            <span class="w-9 h-9 rounded-xl bg-slate-700 text-white flex items-center justify-center shrink-0">
                                <i data-lucide="upload" class="w-4 h-4"></i>
                            </span>
                            <div class="min-w-0">
                                <div class="text-xs font-black text-slate-800">導入資料 (JSON)</div>
                                <div class="text-[10.5px] font-bold text-slate-500 mt-0.5">選擇備份檔還原系統資料</div>
                            </div>
                        </button>
                    </div>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
            if (window.safeCreateIcons) window.safeCreateIcons({ root: document.getElementById('dataBackupModal') || undefined });
            else if (window.lucide) lucide.createIcons({ root: document.getElementById('dataBackupModal') || undefined });
        };

        window.exportData = async () => {
            if (!window.isAdminUnlocked?.() && !window.canCurrentUserUseSettingsMenu?.('dataBackup')) {
                window.showToast?.('🔒 此功能未開放權限', true);
                return;
            }
            if (!window.isAdminUnlocked?.()) {
                window.showToast?.('🔒 導出完整系統備份需先通過管理員驗證', true);
                window.openAdminAuthModal?.({
                    title: '管理員驗證（導出系統備份）',
                    forcePrompt: true,
                    onSuccess: () => window.exportData()
                });
                return;
            }
            try {
                const slimProfiles = window.shrinkDataForLocalStorage('work_cache_member_profiles', memberProfilesStore);
                // 排除敏感密鑰欄位，僅備份必要營運資料
                const rawWc = getLocal('work_cache_wecom_notify_config', null);
                const safeWc = (rawWc && typeof rawWc === 'object') ? (() => {
                    const copy = { ...rawWc };
                    delete copy.workerSecret;
                    delete copy.apiSecret;
                    return copy;
                })() : null;
                const blob = new Blob([JSON.stringify({
                    version: "7.0",
                    exportDate: new Date().toISOString(),
                    dailyScheduleData,
                    taskCompletionState,
                    futureMemos,
                    galleryCategories,
                    galleryItems,
                    tabVisibilityState,
                    tabOrderList,
                    crRecords,
                    crItemTypes,
                    crStallList: typeof crStallList !== 'undefined' ? crStallList : [],
                    patrolHistoryStore,
                    patrolTempRecords,
                    hygieneRecordsStore: typeof hygieneRecordsStore !== 'undefined' ? hygieneRecordsStore : {},
                    stallList: window.stallList,
                    csMembersStore,
                    cleanMembersStore,
                    csMultiDaySchedules,
                    cleanMultiDaySchedules,
                    csWeeklyRosterStore: window.csWeeklyRosterStore || {},
                    csShiftPresets: window.csShiftPresets || [],
                    memberProfilesStore: slimProfiles,
                    activeDutyMembersFilter: window.activeDutyMembersFilter || {},
                    locPriorityMatrix: window.locPriorityMatrix || {},
                    cleanerFlowData: window.cleanerFlowData || { tasks: [], logs: {}, moves: {} },
                    procurementRecords: Array.isArray(window.procurementRecords) ? window.procurementRecords : [],
                    wecomNotifyConfig: safeWc,
                    schedLearningModel: window.schedLearningModel || null,
                    meetingReports: window.getAllLocalMeetingReports ? window.getAllLocalMeetingReports() : {}
                }, null, 2)], { type: 'application/json' });
                const blobUrl = URL.createObjectURL(blob);
                const a = document.createElement('a'); a.href = blobUrl; a.download = `工作記錄本_備份_${window.formatDateStrHK()}.json`; a.click();
                setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
                
                window.writeGalleryLog('導出系統備份', 'JSON 檔案', '完整系統數據備份匯出');
                window.showToast("導出成功！"); $('settingsDropdown')?.classList.add('hidden');
            } catch(e) { window.showToast("導出失敗", true); }
        };

        const _sanitizeJsonObject = (val, depth = 0) => {
            if (depth > 20 || val === null || typeof val !== 'object') return val;
            if (Array.isArray(val)) return val.map(v => _sanitizeJsonObject(v, depth + 1));
            const out = {};
            for (const k of Object.keys(val)) {
                if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
                out[k] = _sanitizeJsonObject(val[k], depth + 1);
            }
            return out;
        };

        window.importData = (event) => {
            const f = event.target.files[0]; if (!f) return;
            if (!window.isAdminUnlocked?.() && !window.canCurrentUserUseSettingsMenu?.('dataBackup')) {
                event.target.value = '';
                window.showToast('🔒 此功能未開放權限', true);
                return;
            }
            if (!window.isAdminUnlocked?.()) {
                event.target.value = '';
                window.showToast('🔒 導入系統備份需先通過管理員驗證', true);
                window.openAdminAuthModal?.({ title: '管理員驗證（導入系統備份）', forcePrompt: true });
                return;
            }
            if (f.size > 25 * 1024 * 1024) {
                event.target.value = '';
                window.showToast('⚠️ 備份檔案過大（上限 25MB）', true);
                return;
            }
            const reader = new FileReader();
            reader.onload = async (e) => {
                let imp = null;
                try {
                    imp = _sanitizeJsonObject(JSON.parse(e.target.result));
                    if (!imp || typeof imp !== 'object' || Array.isArray(imp) || (!imp.dailyScheduleData && !imp.galleryItems && !imp.patrolHistoryStore && !imp.crRecords && !imp.tabVisibilityState && !imp.csMultiDaySchedules && !imp.cleanMultiDaySchedules && !imp.futureMemos && !imp.procurementRecords)) {
                        throw new Error('備份檔格式不正確或不是本系統的備份');
                    }
                } catch (parseErr) {
                    window.showToast("導入失敗：檔案格式不正確", true);
                    event.target.value = '';
                    return;
                }
                event.target.value = '';
                const backupDateTxt = imp.exportDate ? String(imp.exportDate).slice(0, 10) : '未知日期';
                window.showConfirm(
                    '確認導入系統備份',
                    `即將導入【${backupDateTxt}】的備份檔案，這會覆蓋目前的本機與雲端資料，確定要繼續嗎？`,
                    async () => {
                        if (!window.isAdminUnlocked?.()) {
                            window.showToast('🔒 管理員驗證已過期，已取消導入', true);
                            return;
                        }
                        try {
                            if (Array.isArray(imp.dailyScheduleData)) dailyScheduleData = imp.dailyScheduleData;
                            if (imp.taskCompletionState && typeof imp.taskCompletionState === 'object' && !Array.isArray(imp.taskCompletionState)) taskCompletionState = imp.taskCompletionState;
                            if (Array.isArray(imp.futureMemos)) {
                                futureMemos = imp.futureMemos;
                                safeSetLocal('work_cache_future_memos', futureMemos);
                                syncConfig('future_memos', { memos: futureMemos });
                            }
                            if (Array.isArray(imp.galleryItems)) {
                                galleryItems = imp.galleryItems;
                                const withSrc = imp.galleryItems.filter(it => it && it.id && it.src);
                                if (withSrc.length > 0) window.enqueueGalleryUploads?.(withSrc);
                            }
                            if (imp.tabVisibilityState && typeof imp.tabVisibilityState === 'object' && !Array.isArray(imp.tabVisibilityState)) {
                                const cleanTabVis = { ...defaultTabVisibility };
                                Object.keys(defaultTabVisibility).forEach(k => {
                                    if (typeof imp.tabVisibilityState[k] === 'boolean') cleanTabVis[k] = imp.tabVisibilityState[k];
                                });
                                tabVisibilityState = cleanTabVis;
                            }
                            if (Array.isArray(imp.tabOrderList)) {
                                const validOrder = imp.tabOrderList.filter(k => typeof k === 'string' && !!tabMetadataMap[k]);
                                defaultTabOrder.forEach(k => { if (!validOrder.includes(k)) validOrder.push(k); });
                                tabOrderList = validOrder;
                                safeSetLocal('work_tab_order_ids', tabOrderList);
                            }
                            if (Array.isArray(imp.crRecords)) crRecords = imp.crRecords;
                            if (Array.isArray(imp.crItemTypes)) crItemTypes = imp.crItemTypes;
                            if (Array.isArray(imp.crStallList) && imp.crStallList.length) {
                                crStallList = imp.crStallList;
                                safeSetLocal('coldRoomStalls', crStallList);
                            }
                            if (imp.patrolHistoryStore && typeof imp.patrolHistoryStore === 'object') {
                                patrolHistoryStore = imp.patrolHistoryStore;
                                patrolState = patrolHistoryStore[currentPatrolDate] || {};
                                safeSetLocal('work_cache_patrol_history', patrolHistoryStore);
                                safeSetLocal('work_cache_patrol_records', patrolState);
                                Object.keys(patrolHistoryStore).forEach(dKey => {
                                    Object.keys(patrolHistoryStore[dKey] || {}).forEach(sKey => {
                                        const rec = patrolHistoryStore[dKey][sKey] || {};
                                        PATROL_TIME_SLOTS.forEach(slot => {
                                            if (rec[slot] || rec[`${slot}_locked`] || rec[`${slot}_reason`]) window.enqueuePatrolSync(dKey, sKey, slot);
                                        });
                                    });
                                });
                                window.resumePatrolUploadQueue(false);
                            }
                            if (imp.patrolTempRecords && typeof imp.patrolTempRecords === 'object') {
                                patrolTempRecords = imp.patrolTempRecords;
                                safeSetLocal('work_cache_patrol_temp_records', patrolTempRecords);
                                syncConfig('patrol_temp_records', { records: patrolTempRecords }, true);
                            }
                            if (imp.hygieneRecordsStore && typeof imp.hygieneRecordsStore === 'object' && typeof hygieneRecordsStore !== 'undefined') {
                                hygieneRecordsStore = imp.hygieneRecordsStore;
                                safeSetLocal('work_cache_hygiene_records', hygieneRecordsStore);
                                syncConfig('hygiene_records', { records: hygieneRecordsStore }, true);
                            }
                            if (Array.isArray(imp.stallList)) { window.stallList = window.normalizeStallList(imp.stallList); saveStallDatabase(true); }
                            if (Array.isArray(imp.csMembersStore)) {
                                csMembersStore = imp.csMembersStore;
                                safeSetLocal('work_cache_team_members', csMembersStore);
                                syncConfig('team_members', { members: csMembersStore });
                            }
                            if (Array.isArray(imp.cleanMembersStore)) {
                                cleanMembersStore = imp.cleanMembersStore;
                                safeSetLocal('work_cache_clean_members', cleanMembersStore);
                                syncConfig('clean_team_members', { members: cleanMembersStore });
                            }
                            teamMembers = window.currentMapRole === 'clean' ? [...cleanMembersStore] : [...csMembersStore];
                            const todayStr = getNowInputStrs().date;
                            if (imp.csMultiDaySchedules && typeof imp.csMultiDaySchedules === 'object') {
                                csMultiDaySchedules = imp.csMultiDaySchedules;
                                safeSetLocal('work_cache_cs_multiday_schedules', csMultiDaySchedules);
                                window.syncActiveTodaySchedule();
                                syncConfig('member_schedules', { schedules: csSchedulesStore, multiDay: csMultiDaySchedules, date: todayStr });
                            }
                            if (imp.cleanMultiDaySchedules && typeof imp.cleanMultiDaySchedules === 'object') {
                                cleanMultiDaySchedules = imp.cleanMultiDaySchedules;
                                safeSetLocal('work_cache_clean_multiday_schedules', cleanMultiDaySchedules);
                                window.syncActiveTodaySchedule();
                                syncConfig('clean_member_schedules', { schedules: cleanSchedulesStore, multiDay: cleanMultiDaySchedules, date: todayStr });
                            }
                            if (imp.csWeeklyRosterStore && typeof imp.csWeeklyRosterStore === 'object') {
                                window.csWeeklyRosterStore = imp.csWeeklyRosterStore;
                                if (Array.isArray(imp.csShiftPresets) && imp.csShiftPresets.length) {
                                    window.csShiftPresets = imp.csShiftPresets;
                                    safeSetLocal('work_cache_cs_shift_presets', window.csShiftPresets);
                                }
                                safeSetLocal('work_cache_cs_weekly_roster', window.csWeeklyRosterStore);
                                syncConfig('cs_weekly_roster', { roster: window.csWeeklyRosterStore, presets: window.csShiftPresets || [] });
                            }
                            if (imp.memberProfilesStore && typeof imp.memberProfilesStore === 'object') {
                                const mergedProfiles = { ...imp.memberProfilesStore };
                                Object.keys(mergedProfiles).forEach(k => {
                                    if (memberProfilesStore[k]?.avatar && !mergedProfiles[k].avatar) {
                                        mergedProfiles[k] = { ...mergedProfiles[k], avatar: memberProfilesStore[k].avatar };
                                    }
                                });
                                memberProfilesStore = mergedProfiles;
                                safeSetLocal('work_cache_member_profiles', memberProfilesStore);
                                syncConfig('member_profiles', { profiles: window.shrinkDataForLocalStorage('work_cache_member_profiles', memberProfilesStore) });
                            }
                            if (imp.activeDutyMembersFilter && typeof imp.activeDutyMembersFilter === 'object') {
                                window.activeDutyMembersFilter = imp.activeDutyMembersFilter;
                                safeSetLocal('work_cache_duty_filter', window.activeDutyMembersFilter);
                                syncConfig('duty_filter', { filter: window.activeDutyMembersFilter });
                            }
                            if (imp.locPriorityMatrix && typeof imp.locPriorityMatrix === 'object') {
                                window.locPriorityMatrix = imp.locPriorityMatrix;
                                safeSetLocal('work_cache_loc_priority', window.locPriorityMatrix);
                                syncConfig('loc_priority', { matrix: window.locPriorityMatrix });
                            }
                            if (imp.cleanerFlowData && typeof imp.cleanerFlowData === 'object' && Array.isArray(imp.cleanerFlowData.tasks)) {
                                window.cleanerFlowData = { tasks: imp.cleanerFlowData.tasks, logs: imp.cleanerFlowData.logs || {}, moves: imp.cleanerFlowData.moves || {} };
                                safeSetLocal('work_cache_cleaner_workflow', window.cleanerFlowData);
                                syncConfig('cleaner_workflow', window.cleanerFlowData);
                            }
                            if (Array.isArray(imp.procurementRecords)) {
                                window.procurementRecords = imp.procurementRecords;
                                safeSetLocal('work_cache_procurement_records', window.procurementRecords);
                                syncConfig('procurement_records', { records: window.procurementRecords, updatedAt: Date.now() });
                                if ($('procurementPage') && !$('procurementPage').classList.contains('hidden')) window.renderProcurementPage?.();
                            }
                            if (imp.wecomNotifyConfig && typeof imp.wecomNotifyConfig === 'object' && typeof window.saveWecomNotifyConfig === 'function') {
                                window.saveWecomNotifyConfig(imp.wecomNotifyConfig);
                            }
                            if (imp.schedLearningModel && typeof imp.schedLearningModel === 'object') {
                                window.schedLearningModel = imp.schedLearningModel;
                                safeSetLocal('work_cache_schedule_learning_model', window.schedLearningModel);
                                syncConfig('schedule_learning_model', { model: window.schedLearningModel });
                            }
                            if (imp.meetingReports && typeof imp.meetingReports === 'object' && !Array.isArray(imp.meetingReports)) {
                                const idx = getLocal('market_reports_index', []);
                                const cleanReports = {};
                                Object.keys(imp.meetingReports).forEach(dk => {
                                    if (/^\d{4}-\d{2}-\d{2}$/.test(dk) && imp.meetingReports[dk]?.data && typeof imp.meetingReports[dk].data === 'object') {
                                        cleanReports[dk] = imp.meetingReports[dk];
                                        safeSetLocal('market_report_' + dk, imp.meetingReports[dk]);
                                        if (!idx.includes(dk)) idx.push(dk);
                                    }
                                });
                                idx.sort((a, b) => b.localeCompare(a));
                                safeSetLocal('market_reports_index', idx);
                                if (Object.keys(cleanReports).length > 0) {
                                    syncConfig('meeting_report_data', { reports: cleanReports }, true);
                                }
                            }

                            galleryCategories = window.sanitizeGalleryCategories(Array.isArray(imp.galleryCategories) ? imp.galleryCategories : galleryCategories);
                            
                            safeSetLocal('work_cache_schedule', dailyScheduleData);
                            safeSetLocal('work_cache_task_states', taskCompletionState);
                            safeSetLocal('work_cache_gallery_categories', galleryCategories);
                            await saveGalleryItemsSafe(galleryItems);
                            safeSetLocal('work_cache_tab_visibility', tabVisibilityState);
                            safeSetLocal('coldRoomRecords', crRecords);
                            safeSetLocal('coldRoomTypes', crItemTypes);
                            syncConfig('schedule', { tasks: dailyScheduleData });
                            syncConfig('task_states', { states: taskCompletionState });
                            syncConfig('gallery_categories', { categories: galleryCategories });
                            syncConfig('tab_visibility', { visibility: tabVisibilityState, order: tabOrderList });
                            syncConfig('coldRoom', { records: crRecords, types: crItemTypes, stalls: typeof crStallList !== 'undefined' ? crStallList : [] });
                            window.applyTabVisibility();
                            window.showToast("導入成功！");
                            window.checkColdRoomOverdueAlerts();
                            window.checkMemoAlerts();
                            if (!$('closingPage')?.classList.contains('hidden')) window.searchStall();
                            if (!$('dashboardPage')?.classList.contains('hidden')) window.renderDashboard?.();
                            window.refreshMyDutyIfOpen?.();
                            $('settingsDropdown')?.classList.add('hidden');
                        } catch (err) {
                            console.error('導入系統備份失敗:', err);
                            window.showToast("導入失敗", true);
                        }
                    }
                );
            };
            reader.readAsText(f);
        };


window.switchTab = (tab) => {
            const pages = {
                dashboard: 'dashboardPage',
                patrol: 'patrolPage',
                hygiene: 'hygienePage',
                gallery: 'galleryPage',
                timeline: 'timelinePage',
                memo: 'memoPage',
                map: 'mapPage',
                coldRoom: 'coldRoomPage',
                closing: 'closingPage',
                procurement: 'procurementPage'
            };
            const eff = window.getEffectiveTabVisibilityForCurrentUser ? window.getEffectiveTabVisibilityForCurrentUser() : null;
            const isTabAllowed = (k) => !!(k && pages[k] && eff && eff[k] === true);
            if (!isTabAllowed(tab)) {
                const fallbackTab = (typeof tabOrderList !== 'undefined' ? tabOrderList : []).find(k => tabMetadataMap?.[k] && isTabAllowed(k));
                if (fallbackTab && fallbackTab !== tab) {
                    if (tab && tab !== '__NO_ACCESS__') window.showToast?.('🔒 此分頁未開放權限', true);
                    tab = fallbackTab;
                } else {
                    // 預設拒絕（Fail-Closed）：若全部分頁均未開放，隱藏所有頁面絕不退回圖庫
                    Object.values(pages).forEach(id => {
                        const el = $(id);
                        if (el) { el.classList.add('hidden'); el.classList.remove('flex', 'block'); }
                    });
                    if (tab && tab !== '__NO_ACCESS__') window.showToast?.('🔒 目前沒有任何已開放的分頁權限', true);
                    return;
                }
            }
            if (tab !== 'gallery') {
                window._deferredSyncFlushed = true;
                window.flushDeferredSync?.();
            }
            window.ensureHygienePageMounted?.();
            window.ensureProcurementPageMounted?.();

            const actCls = "flex-1 py-1.5 px-1 text-xs rounded-md bg-white text-blue-600 shadow-sm border border-[#d6d0c4] font-semibold transition-all uppercase tracking-wider text-center whitespace-nowrap";
            const inactCls = "flex-1 py-1.5 px-1 text-xs text-slate-500 hover:text-slate-700 transition-all uppercase tracking-wider text-center whitespace-nowrap";
            window.closeMoreTabsMenu?.();
            
            Object.values(pages).forEach(id => { 
                const el = $(id); 
                if (el) { el.classList.add('hidden'); el.classList.remove('flex', 'block'); } 
            });

            const targetPage = $(pages[tab]);
            if (targetPage) { 
                targetPage.classList.remove('hidden'); 
                targetPage.classList.add(['dashboard', 'hygiene', 'map', 'gallery', 'coldRoom', 'closing', 'procurement'].includes(tab) ? 'flex' : 'block'); 
            }

const tabContainer = $('tabBarContainer');
            if (tabContainer && tabContainer.classList.contains('ios-main-tabs')) {
                window.syncMainTabIosSlider?.(tab, true);
            } else {
                const { overflowTabs } = window.getSplitTabLists ? window.getSplitTabLists() : { overflowTabs: [] };
                tabOrderList.forEach(k => {
                    const btn = $(tabMetadataMap[k]?.btnId);
                    if (btn) btn.className = inactCls;
                });
                const targetBtn = $(tabMetadataMap[tab]?.btnId);
                if (targetBtn) targetBtn.className = actCls;
                const moreBtn = $('tabMoreBtn');
                if (moreBtn) moreBtn.className = overflowTabs.includes(tab) ? actCls : inactCls;
            }

            ({
                dashboard: window.renderDashboard, // 👈 補在 patrol 的正上方這一行
patrol: () => {
                    const autoSlot = window.getAutoPatrolSlot ? window.getAutoPatrolSlot() : patrolSlot;
                    lastAutoTriggeredSlot = autoSlot;
                    window.setPatrolSlot(autoSlot, true);
                    window.scheduleNextPatrolSlotSwitch?.();
                    window.autoSyncClosedStallsToPatrol(true, true);
                    window.renderPatrol();
                },
                hygiene: window.renderHygienePage,
                gallery: window.renderGallery,
                timeline: () => window.renderTimeline(true),
                memo: window.renderMemos,
                map: () => { window.applyCsMapAccessPolicy?.(); window.renderMap(); },
                coldRoom: () => window.crSwitchTab(crCurrentTab || 'active'),
                closing: () => { window.searchStall?.(); },
                procurement: window.renderProcurementPage,
            })[tab]?.();

            if (targetPage && targetPage.querySelector('i[data-lucide]')) window.safeCreateIcons?.({ root: targetPage });
            localStorage.setItem('activeTab', tab);
        };


window._dyJumpTimeBuf = '';
        window._dyJumpTimeFresh = true;

        window.onDyJumpNumPress = (key) => {
            const inp = $('dyJumpTime');
            const disp = $('dyJumpTimeDisplay');
            if (!inp) return;
            if (key === 'CLEAR') {
                window._dyJumpTimeBuf = '';
                window._dyJumpTimeFresh = true;
                if (disp) disp.textContent = '--:--';
                return;
            }
            if (key === 'NOW') {
                const rn = window.getRealNow ? window.getRealNow() : new Date();
                const cur = `${pad(rn.getHours())}:${pad(rn.getMinutes())}`;
                inp.value = cur;
                window._dyJumpTimeBuf = '';
                window._dyJumpTimeFresh = true;
                if (disp) disp.textContent = cur;
                return;
            }
            if (key === 'BACK') {
                if (window._dyJumpTimeFresh) {
                    const curDigits = String(inp.value || '').replace(/\D/g, '').slice(0, 4);
                    window._dyJumpTimeBuf = curDigits.slice(0, -1);
                    window._dyJumpTimeFresh = false;
                } else {
                    window._dyJumpTimeBuf = window._dyJumpTimeBuf.slice(0, -1);
                }
                if (disp) disp.textContent = window._formatSmartTimeBuf(window._dyJumpTimeBuf, '--:--');
                return;
            }
            if (/^\d$/.test(String(key))) {
                if (window._dyJumpTimeFresh) {
                    window._dyJumpTimeBuf = '';
                    window._dyJumpTimeFresh = false;
                }
                window._dyJumpTimeBuf = window._pushSmartTimeDigit(window._dyJumpTimeBuf, key);
                if (disp) disp.textContent = window._formatSmartTimeBuf(window._dyJumpTimeBuf, inp.value || '--:--');
                if (window._dyJumpTimeBuf.length === 4) {
                    window._commitSmartTimeBuf(inp, window._dyJumpTimeBuf, true);
                    window._dyJumpTimeFresh = true;
                    if (disp) disp.textContent = inp.value;
                }
            }
        };

        window.promptChangeTime = () => {
            if (!window.canCurrentUserEditMembers?.() && !window.isAdminUnlocked?.()) {
                window.showToast?.('🔒 模擬時間功能僅限已授權排班人員或管理員使用', true);
                return;
            }
            window.closeGlobalNumPad?.(false);
            document.getElementById('dynamicTimeModal')?.remove();
            const simNow = window.getNow();
            const curSimTimeStr = `${pad(simNow.getHours())}:${pad(simNow.getMinutes())}`;
            window._dyJumpTimeBuf = '';
            window._dyJumpTimeFresh = true;
            const keyCls = 'h-[40px] rounded-xl font-mono border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-lg font-black shadow-2xs active:bg-blue-100 active:scale-95 transition-all cursor-pointer';
            const modalHtml = `
            <div id="dynamicTimeModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9999] flex flex-col items-center justify-center p-3 sm:p-4 select-none" onclick="if(event.target === this) this.remove();">
                <div class="bg-white rounded-2xl p-4 w-full max-w-[300px] shadow-2xl border border-slate-200 relative animate-pop-in" onclick="event.stopPropagation()">
                    <h3 class="font-bold text-base mb-1.5 text-slate-800 flex items-center"><i data-lucide="clock" class="w-4 h-4 mr-1.5 text-blue-500"></i>時間跳躍 (純模擬)</h3>
                    <p class="text-[10.5px] text-slate-500 mb-3 text-center">僅預覽地圖走位與動態任務，<strong>絕不影響任何實際資料</strong>。</p>
                    <div class="relative mb-2.5">
                        <input type="time" id="dyJumpTime" inputmode="none" oninput="const d=$('dyJumpTimeDisplay'); if(d) d.textContent=this.value||'--:--'; window._dyJumpTimeBuf=''; window._dyJumpTimeFresh=true;" class="w-full border-2 border-blue-400 bg-slate-50 rounded-xl px-3 h-12 text-2xl focus:border-blue-500 focus:outline-none font-mono font-black text-center shadow-inner text-blue-700">
                        <div id="dyJumpTimeDisplay" class="pointer-events-none absolute inset-0 flex items-center justify-center font-mono font-black text-2xl text-blue-700 bg-slate-50 rounded-xl border-2 border-blue-400 tracking-wider">${curSimTimeStr}</div>
                    </div>
                    <div class="grid grid-cols-3 gap-1.5">
                        <button type="button" onclick="window.onDyJumpNumPress('1')" class="${keyCls}">1</button>
                        <button type="button" onclick="window.onDyJumpNumPress('2')" class="${keyCls}">2</button>
                        <button type="button" onclick="window.onDyJumpNumPress('3')" class="${keyCls}">3</button>
                        <button type="button" onclick="window.onDyJumpNumPress('4')" class="${keyCls}">4</button>
                        <button type="button" onclick="window.onDyJumpNumPress('5')" class="${keyCls}">5</button>
                        <button type="button" onclick="window.onDyJumpNumPress('6')" class="${keyCls}">6</button>
                        <button type="button" onclick="window.onDyJumpNumPress('7')" class="${keyCls}">7</button>
                        <button type="button" onclick="window.onDyJumpNumPress('8')" class="${keyCls}">8</button>
                        <button type="button" onclick="window.onDyJumpNumPress('9')" class="${keyCls}">9</button>
                        <button type="button" onclick="window.onDyJumpNumPress('NOW')" class="h-[40px] rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-black active:scale-95 transition-all cursor-pointer">現在</button>
                        <button type="button" onclick="window.onDyJumpNumPress('0')" class="${keyCls}">0</button>
                        <button type="button" onclick="window.onDyJumpNumPress('BACK')" class="h-[40px] rounded-xl font-mono border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 text-base font-black active:scale-95 transition-all cursor-pointer">⌫</button>
                    </div>
                    <div class="mt-3.5 flex justify-end space-x-2 border-t border-slate-100 pt-3">
                        <button type="button" onclick="document.getElementById('dynamicTimeModal').remove()" class="px-3.5 py-2 bg-slate-100 text-slate-600 rounded-xl text-xs font-bold active:scale-95">取消</button>
                        <button type="button" onclick="window.confirmChangeTime()" class="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black shadow-sm flex items-center active:scale-95"><i data-lucide="zap" class="w-3.5 h-3.5 mr-1"></i>穿越</button>
                    </div>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
            const modalEl = document.getElementById('dynamicTimeModal');
            if (window.lucide && modalEl) lucide.createIcons({ root: modalEl });
            $('dyJumpTime').value = curSimTimeStr;
            if (!window._dyJumpKeyBound) {
                window._dyJumpKeyBound = true;
                window.addEventListener('keydown', (e) => {
                    if (!document.getElementById('dynamicTimeModal')) return;
                    if (e.key >= '0' && e.key <= '9') { e.preventDefault(); window.onDyJumpNumPress(e.key); }
                    else if (e.key === 'Backspace') { e.preventDefault(); window.onDyJumpNumPress('BACK'); }
                    else if (e.key === 'Enter') { e.preventDefault(); window.confirmChangeTime(); }
                    else if (e.key === 'Escape') { e.preventDefault(); document.getElementById('dynamicTimeModal')?.remove(); }
                });
            }
        };

        window.syncAllViewsAfterTimeJump = (shouldCenterTimeline = false, isFastTick = false) => {
            window.updateClockUI();
            if (!$('timelinePage')?.classList.contains('hidden')) {
                if (isFastTick) {
                    window.updateConveyorBelt();
                } else {
                    window.renderTimeline(shouldCenterTimeline);
                    window.updateCurrentTimeIndicator();
                }
            }
            if (!$('mapPage')?.classList.contains('hidden')) {
                window.updateMapSimulation();
            }
            if (!isFastTick && !$('coldRoomPage')?.classList.contains('hidden')) {
                if (typeof window.crUpdateCountdownsOnly === 'function') window.crUpdateCountdownsOnly();
                else window.crRenderList();
            }
            if (!$('memoPage')?.classList.contains('hidden')) window.updateMemoCountdowns();
            if (!isFastTick && !$('closingPage')?.classList.contains('hidden')) window.searchStall();
        };

        window.confirmChangeTime = () => {
            if (!window.canCurrentUserEditMembers?.() && !window.isAdminUnlocked?.()) {
                window.showToast?.('🔒 模擬時間功能僅限已授權排班人員或管理員使用', true);
                return;
            }
            const inpEl = $('dyJumpTime');
            if (inpEl && window._dyJumpTimeBuf) {
                window._commitSmartTimeBuf?.(inpEl, window._dyJumpTimeBuf, true);
                window._dyJumpTimeBuf = '';
            }
            const input = inpEl?.value;
            if (!input) return;
            const [h, m] = input.split(':').map(Number);
            if (isNaN(h) || isNaN(m)) return;

            const realNow = window.getRealNow();
            const target = new Date(realNow);
            target.setHours(h, m, 0, 0);
            timeOffset = target.getTime() - realNow.getTime();
            window.timeOffset = timeOffset;

            $('dynamicTimeModal')?.remove();
            window.showToast(`🕒 模擬時間已跳躍至 ${input}（不影響實際資料）`);
            window.syncAllViewsAfterTimeJump(true, false);
        };

        window.toggleSimulation = () => {
            if (!window.canCurrentUserEditMembers?.() && !window.isAdminUnlocked?.()) {
                window.showToast?.('🔒 模擬加速功能僅限已授權排班人員或管理員使用', true);
                return;
            }
            isFastForwarding = !isFastForwarding;
            window.isFastForwarding = isFastForwarding;
            document.querySelectorAll('.sim-toggle-btn').forEach(b => {
                b.classList.toggle('bg-white', !isFastForwarding); b.classList.toggle('text-slate-600', !isFastForwarding);
                b.classList.toggle('bg-amber-500', isFastForwarding); b.classList.toggle('text-white', isFastForwarding); b.classList.toggle('animate-pulse', isFastForwarding);
            });
            if (isFastForwarding) {
                if (simInterval) clearInterval(simInterval);
                window.showToast("🚀 時間模擬加速中");
                document.querySelectorAll('.sim-restore-btn').forEach(b => b.classList.remove('hidden'));
                simInterval = setInterval(() => {
                    timeOffset += 60000;
                    window.timeOffset = timeOffset;
                    window.syncAllViewsAfterTimeJump(false, true);
                }, 200);
            } else {
                if (simInterval) { clearInterval(simInterval); simInterval = null; }
                window.showToast("⏸️ 暫停加速");
                window.syncAllViewsAfterTimeJump(false, false);
            }
        };

window.restoreRealTime = () => {
            isFastForwarding = false;
            window.isFastForwarding = false;
            if (simInterval) { clearInterval(simInterval); simInterval = null; }
            timeOffset = 0;
            window.timeOffset = 0;
            document.querySelectorAll('.sim-toggle-btn').forEach(b => { b.classList.remove('bg-amber-500', 'text-white', 'border-transparent', 'animate-pulse'); b.classList.add('bg-white', 'text-slate-600', 'border-slate-200'); });
            document.querySelectorAll('.sim-restore-btn').forEach(b => b.classList.add('hidden'));
            window.showToast("🌍 已回到現實時間");
            window.syncAllViewsAfterTimeJump(true, false);
        };

        window.promptResetOptions = () => {
            window.openAdminAuthModal({
                title: '管理員驗證（狀態還原與重置）',
                onSuccess: () => {
                    const modalHtml = `<div id="resetOptionsModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9999] flex flex-col items-center justify-center p-4" onclick="if(event.target === this) this.remove();"><div class="bg-white rounded-2xl p-5 w-full max-w-[280px] shadow-2xl relative" onclick="event.stopPropagation()"><h3 class="font-bold text-lg mb-2 text-slate-800 flex items-center"><i data-lucide="list-restart" class="w-5 h-5 mr-2 text-red-500"></i>狀態還原</h3><p class="text-[11px] text-slate-500 mb-4 text-center">選擇您要執行的還原動作。</p><div class="space-y-3"><button onclick="window.undoLastAction()" class="w-full flex items-center justify-center p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold"><i data-lucide="undo-2" class="w-4 h-4 mr-2 text-slate-500"></i>還原上一步 (Undo)</button><button onclick="window.resetToNewDay()" class="w-full flex items-center justify-center p-3 rounded-xl border-2 border-red-100 bg-red-50 hover:bg-red-100 text-red-600 font-bold"><i data-lucide="sun" class="w-4 h-4 mr-2 text-red-500"></i>清除狀態 (新的一天)</button></div><div class="mt-4 pt-3 border-t border-slate-100"><button onclick="document.getElementById('resetOptionsModal').remove()" class="w-full p-2.5 bg-white border border-slate-200 text-slate-500 rounded-xl text-sm font-bold">取消</button></div></div></div>`;
                    document.body.insertAdjacentHTML('beforeend', modalHtml); if (window.lucide) lucide.createIcons({ root: document.getElementById('resetOptionsModal') || undefined });
                }
            });
        };

        window.undoLastAction = () => {
            if (!window.isAdminUnlocked?.()) {
                window.showToast?.('🔒 需先通過管理員驗證才能還原任務狀態', true);
                return;
            }
            if (actionHistory.length > 0) {
                const prev = actionHistory.pop(); taskCompletionState = prev.tasks || {}; subTaskCompletionState = prev.subtasks || {};
                syncConfig('task_states', { states: taskCompletionState }); syncConfig('subtask_states', { states: subTaskCompletionState });
                safeSetLocal('work_cache_task_states', taskCompletionState); safeSetLocal('work_cache_subtask_states', subTaskCompletionState);
                $('resetOptionsModal')?.remove(); window.showToast("↩️ 已還原");
                if (!$('timelinePage').classList.contains('hidden')) window.renderTimeline(false);
            } else window.showToast("已經是最初狀態", true);
        };

        window.resetToNewDay = () => {
            if (!window.isAdminUnlocked?.()) {
                window.showToast?.('🔒 需先通過管理員驗證才能清空每日任務進度', true);
                return;
            }
            window.saveStateSnapshot(); taskCompletionState = {}; subTaskCompletionState = {};
            safeSetLocal('work_cache_task_states', taskCompletionState); safeSetLocal('work_cache_subtask_states', subTaskCompletionState);
            syncConfig('task_states', { states: {} }); syncConfig('subtask_states', { states: {} });
            $('resetOptionsModal')?.remove(); window.showToast("🌅 新的一天開始！");
            if (!$('timelinePage').classList.contains('hidden')) window.renderTimeline(true);
        };

if (window._globalClockInterval) clearInterval(window._globalClockInterval);
if (window._globalClockTimeout) clearTimeout(window._globalClockTimeout);

window._lastClockMinuteKey = '';
window._lastClockDateKey = '';

window.syncVisibleTimeViews = (force = false) => {
    if (isFastForwarding) return;
    window.updateClockUI();

    const now = window.getNow();
    const dateKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const minuteKey = `${dateKey} ${pad(now.getHours())}:${pad(now.getMinutes())}`;

    if (window._lastClockDateKey && window._lastClockDateKey !== dateKey) {
        checkAndResetDailySchedule();
    }
    window._lastClockDateKey = dateKey;

    if (force || minuteKey !== window._lastClockMinuteKey) {
        window._lastClockMinuteKey = minuteKey;
        if (!$('mapPage')?.classList.contains('hidden')) window.updateMapSimulation();
        if (!$('memoPage')?.classList.contains('hidden')) window.updateMemoCountdowns();
        if (!$('coldRoomPage')?.classList.contains('hidden')) {
            if (typeof window.crUpdateCountdownsOnly === 'function') window.crUpdateCountdownsOnly();
            else window.crRenderList();
        }
        if (!$('closingPage')?.classList.contains('hidden')) window.searchStall();
        if (!$('dashboardPage')?.classList.contains('hidden')) window.updateDashboardMemoCountdowns?.();
        window.refreshMyDutyIfOpen?.();
        window.checkMemoAlerts();
    }
};

window.startAlignedClockLoop = () => {
    clearTimeout(window._globalClockTimeout);
    if (document.hidden) return;
    window.syncVisibleTimeViews(false);
    const delayMs = Math.max(50, 1000 - (Date.now() % 1000) + 15);
    window._globalClockTimeout = setTimeout(window.startAlignedClockLoop, delayMs);
};
// 時鐘循環於 bootstrapApp() 全部腳本就緒後啟動

let _lastAppResumeSyncTs = 0;
const _onAppResumeSyncTime = () => {
    if (document.visibilityState === 'hidden') return;
    const nowTs = Date.now();
    if (nowTs - _lastAppResumeSyncTs < 800) return;
    _lastAppResumeSyncTs = nowTs;
    checkAndResetDailySchedule();
    window.syncVisibleTimeViews(true);
    window.startAlignedClockLoop();
};
document.addEventListener('visibilitychange', _onAppResumeSyncTime);
window.addEventListener('focus', _onAppResumeSyncTime);
window.addEventListener('pageshow', _onAppResumeSyncTime);


        let _authRetryTimer = null;
        let _authRetryCount = 0;
        async function initAuth() {
            if (!auth) return;
            clearTimeout(_authRetryTimer);
            _authRetryTimer = null;
            try {
                if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) await signInWithCustomToken(auth, __initial_auth_token);
                else await signInAnonymously(auth);
                _authRetryCount = 0;
            } catch (e) {
                console.error('連線驗證失敗，排程自動重試:', e);
                window.showToast("連線驗證失敗，將自動重試", true);
                _authRetryCount = Math.min(8, _authRetryCount + 1);
                const delayMs = Math.min(30000, 2000 * Math.pow(2, _authRetryCount - 1));
                _authRetryTimer = setTimeout(() => {
                    if (!currentUser && navigator.onLine) initAuth();
                }, delayMs);
            }
        }

        function setupPatrolSync() {
            if (!currentUser) return;

            if (window.getPendingPatrolCount && window.getPendingPatrolCount() > 0) {
                window.resumePatrolUploadQueue(true);
            }

            if (window.listenPatrolDateDoc) {
                window.listenPatrolDateDoc(currentPatrolDate);
            }
        }


        window.__initFirebaseAndBoot = (fb) => {
            if (window.__firebaseBooted || !fb) return;
            window.__firebaseBooted = true;
            // 安全防護：立即清除全域暴露的原始資料庫寫刪原語
            try { delete window.__pendingFirebaseSdk; } catch (_) { window.__pendingFirebaseSdk = null; }
            ({
                initializeApp, getApps, getApp,
                getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged,
                getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
                collection, doc, getDoc, setDoc, updateDoc, getDocs, deleteDoc,
                onSnapshot, writeBatch, addDoc, query, where, orderBy, limit, deleteField, runTransaction
            } = fb);

            app = getApps().length ? getApp() : initializeApp(firebaseConfig);
            auth = getAuth(app);
            let dbInst = null;
            try {
                if (typeof initializeFirestore === 'function' && typeof persistentLocalCache === 'function') {
                    const uaStr = String(navigator.userAgent || '');
                    const isMobileOrWebView = /MicroMessenger|wxwork|iPhone|iPad|iPod|Mobile/i.test(uaStr);
                    const cacheCfg = (!isMobileOrWebView && typeof persistentMultipleTabManager === 'function')
                        ? { cacheSizeBytes: 50 * 1024 * 1024, tabManager: persistentMultipleTabManager() }
                        : { cacheSizeBytes: 50 * 1024 * 1024 };
                    dbInst = initializeFirestore(app, {
                        experimentalAutoDetectLongPolling: true,
                        localCache: persistentLocalCache(cacheCfg)
                    });
                }
            } catch (cacheErr) {
                console.warn('Firestore 持久快取降級為預設模式:', cacheErr);
            }
            db = dbInst || getFirestore(app);
            window.syncServerClockOnce?.(true);

            onAuthStateChanged(auth, (user) => {
                currentUser = user; const dot = $('connectionDot'), st = $('connectionStatus');
                if (user) { 
                    _authRetryCount = 0;
                    if (typeof _resolveAuthReady === 'function') { _resolveAuthReady(user); _resolveAuthReady = null; }
                    window._lastCloudSyncAt = Date.now();
                    if (dot) { dot.classList.remove('bg-red-500', 'bg-amber-500'); dot.classList.add('bg-green-500'); }
                    if (st) st.textContent = '系統已連線並同步'; 
                    window.retryMissingGalleryThumbs?.();
                    setupPureRealtimeSync();
                    if (window._gallerySnapshotDead) window.resubscribeGalleryItems?.();
                    if (window._deferredSyncFlushed) setupPatrolSync();
                    else window._deferredSyncQueue.push(() => setupPatrolSync());
                    window.flushPendingGalleryLogs?.();
                    window.flushGalleryMetadataPatches?.();
                    window.flushPendingTempSync?.();
                    window.checkCsWecomHandoverReminders?.();
                    window._flushSyncQueue?.();
                    const offlinePending = getLocal('work_pending_offline_uploads', []);
                    if (offlinePending.length > 0) {
                        window.enqueueGalleryUploads?.(offlinePending);
                    }
                    if (navigator.onLine && (window._uploadQueue || []).some(q => q && !q._uploadFailed)) {
                        window._uploadRetryCount = 0;
                        window.resumeBatchUploadQueue?.();
                    }
                    window.updateGalleryUploadStatusBanner?.();
                } else {
                    window._authReadyPromise = new Promise((res) => { _resolveAuthReady = res; });
                    if (dot) { dot.classList.remove('bg-green-500', 'bg-amber-500'); dot.classList.add('bg-red-500'); }
                    if (st) st.textContent = '連線中...';
                    if (navigator.onLine) {
                        clearTimeout(_authRetryTimer);
                        _authRetryTimer = setTimeout(() => { if (!currentUser && navigator.onLine) initAuth(); }, 2500);
                    }
                }
            });

            return initAuth();
        };

        async function bootstrapApp() {
            if (window.__workAppBooted) return;
            window.__workAppBooted = true;
            try {
                const authPromise = window.__pendingFirebaseSdk
                    ? window.__initFirebaseAndBoot(window.__pendingFirebaseSdk)
                    : Promise.resolve();
                await loadLocalFastCache();
                window.applyTabVisibility();
                window.applyUserTabVisibilityPolicy?.();
                window.updatePatrolDateInputUI();
                const initEffVis = window.getEffectiveTabVisibilityForCurrentUser ? window.getEffectiveTabVisibilityForCurrentUser() : tabVisibilityState;
                const defaultTab = initEffVis['gallery'] === true
                    ? 'gallery'
                    : (tabOrderList.find(k => tabMetadataMap[k] && initEffVis[k] === true) || '__NO_ACCESS__');
                window.switchTab(defaultTab);
                if (window.lucide) lucide.createIcons({ root: document.querySelector('header') });
                window.startAlignedClockLoop();
                setTimeout(() => window.scheduleNextPatrolSlotSwitch?.(), 400);
                await authPromise;
            } catch (e) {
                console.error('應用程式初始化失敗：', e);
                window.showToast('初始化失敗，請重新載入頁面', true);
            }
        }

        if (document.readyState === 'complete') {
            bootstrapApp();
        } else {
            window.addEventListener('DOMContentLoaded', bootstrapApp, { once: true });
        }

        window._galleryNewCount = 0;
        window._galleryNewItemsQueue = []; // 用來累積存放所有新上傳的圖片資訊

        window.showGalleryTopNotification = async (count, uploaderSessionId = '', explicitItems = null) => {
            if (uploaderSessionId && uploaderSessionId === clientSessionId) {
                return;
            }
            const eff = window.getEffectiveTabVisibilityForCurrentUser ? window.getEffectiveTabVisibilityForCurrentUser() : null;
            if (!eff || eff.gallery !== true) return;

            window._galleryNewCount = (window._galleryNewCount || 0) + count;
            
            const rawItems = (Array.isArray(explicitItems) && explicitItems.length > 0)
                ? explicitItems.slice(0, Math.max(1, count))
                : galleryItems.filter(i => !i.isDeleted).slice(0, Math.max(1, count));

            const newlyAdded = await Promise.all(rawItems.map(async (it) => {
                let imgUrl = it.src || '';
                if (!imgUrl && it.id) {
                    imgUrl = await getLowResThumbUrlAsync(it);
                }
                return {
                    src: imgUrl,
                    title: it.title || '無標題',
                    time: it.time || '12:00'
                };
            }));
            
            window._galleryNewItemsQueue = [...newlyAdded, ...window._galleryNewItemsQueue].slice(0, 4);

            let banner = $('galleryTopNotificationBanner');
            
            if (!banner) {
                banner = document.createElement('div');
                banner.id = 'galleryTopNotificationBanner';
                banner.className = 'fixed inset-0 z-[11000] pointer-events-none flex items-center justify-center p-4 transition-all duration-300';
                document.body.appendChild(banner);
            }

            const itemsListHtml = window._galleryNewItemsQueue.map((item) => `
                <div class="flex items-center space-x-2.5 bg-slate-50 border border-slate-200/80 p-2 rounded-xl">
                    <div class="w-10 h-10 rounded-lg bg-slate-200 overflow-hidden shrink-0 border border-slate-300 flex items-center justify-center">
                        ${item.src ? `<img src="${window.escAttr(item.src)}" class="w-full h-full object-cover">` : `<i data-lucide="image" class="w-4 h-4 text-slate-400"></i>`}
                    </div>
                    <div class="min-w-0 flex-1 flex items-center space-x-2">
                        <span class="text-xs font-mono font-bold text-blue-600 shrink-0">${window.esc(item.time || '12:00')}</span>
                        <span class="text-xs font-black text-slate-800 truncate tracking-wide">${window.esc(item.title || '無標題')}</span>
                    </div>
                </div>
            `).join('');

            banner.innerHTML = `
                <div class="relative p-[2px] rounded-2xl shadow-2xl w-full max-w-[340px] animate-pop-in pointer-events-auto cursor-pointer overflow-hidden group" style="background: linear-gradient(60deg, #38bdf8, #6366f1, #ec4899, #38bdf8); background-size: 300% 300%; animation: border-gradient-move 4s ease infinite;" onclick="window._galleryNewCount = 0; window._galleryNewItemsQueue = []; document.getElementById('galleryTopNotificationBanner')?.remove(); window.switchTab('gallery');">
                    <div class="bg-white/95 text-slate-800 p-4 rounded-[14px] flex flex-col backdrop-blur-md space-y-3">
                        <div class="flex justify-between items-center border-b border-slate-100 pb-2">
                            <div class="flex items-center gap-1.5 min-w-0">
                                <span class="text-xs font-black text-slate-900 tracking-wide">新相片已成功上傳</span>
                                <span class="bg-blue-600 text-white text-[10px] font-black px-2 py-0.2 rounded-full shadow-xs">+${window._galleryNewCount} 張</span>
                            </div>
                            <button onclick="event.stopPropagation(); window._galleryNewCount=0; window._galleryNewItemsQueue=[]; document.getElementById('galleryTopNotificationBanner')?.remove();" class="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors">
                                <i data-lucide="x" class="w-4 h-4"></i>
                            </button>
                        </div>
                        <div class="space-y-1.5 max-h-[190px] overflow-y-auto scrollbar-hide pr-0.5">
                            ${itemsListHtml}
                        </div>
                        <div class="text-center text-[10px] font-bold text-blue-600 pt-1 border-t border-slate-100">
                            點擊此處立即前往圖庫檢視
                        </div>
                    </div>
                </div>`;

            banner.style.opacity = '1';
            banner.classList.remove('hidden');
            try { lucide.createIcons({ root: banner }); } catch (e) {}
        };

        // 開會記錄子頁跨視窗安全通訊：私有工作階段權杖 + 每次寫刪複檢權限與欄位格式
        let _meetingReportSessionToken = '';
        const _ensureMeetingReportSessionToken = () => {
            if (!_meetingReportSessionToken) {
                try {
                    const bytes = new Uint8Array(16);
                    crypto.getRandomValues(bytes);
                    _meetingReportSessionToken = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
                } catch (_) {
                    _meetingReportSessionToken = 'mr_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2);
                }
            }
            return _meetingReportSessionToken;
        };

        window.addEventListener('message', async (event) => {
            const reportFrame = document.getElementById('meetingReportIframe');
            const isReportFrame = !!(event.source && reportFrame && event.source === reportFrame.contentWindow);
            if (!isReportFrame) return;
            // 沙盒隔離之子頁（無 allow-same-origin）來源為 'null'；同源載入時則須完全一致
            const allowedOrigin = window.location.origin;
            if (event.origin !== 'null' && allowedOrigin !== 'null' && event.origin !== allowedOrigin) return;

            const hasMeetingPerm = !!window.isAdminUnlocked?.() || !!window.canCurrentUserUseSettingsMenu?.('meetingReport');
            if (!hasMeetingPerm) return;

            if (event.data?.type === 'REQUEST_MEETING_REPORTS') {
                window.pushMeetingReportsToAllIframes(window.getAllLocalMeetingReports());
                return;
            }

            // 所有寫入／刪除／選項變更訊息必須攜帶本次工作階段權杖
            if (!_meetingReportSessionToken || event.data?.token !== _meetingReportSessionToken) {
                console.warn('[Security] 已攔截未攜帶有效權杖之開會記錄訊息');
                return;
            }

            if (event.data?.type === 'SAVE_MEETING_REPORT') {
                const { dateKey, report: rawReport } = event.data;
                if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey)) || !rawReport || typeof rawReport !== 'object') return;
                const report = _sanitizeJsonObject(rawReport);
                try {
                    if (JSON.stringify(report).length > 200000) return;
                } catch (_) { return; }

                const cutoff90 = window.isUsingRealClockForPrune?.() ? window.getCloudRetentionCutoffDateStr(CLOUD_HISTORY_KEEP_DAYS) : '';
                let index = getLocal('market_reports_index', []);
                const expiredLocalKeys = [];
                if (cutoff90) {
                    index = index.filter(k => {
                        if (/^\d{4}-\d{2}-\d{2}$/.test(k) && k < cutoff90 && k !== dateKey) {
                            localStorage.removeItem('market_report_' + k);
                            expiredLocalKeys.push(k);
                            return false;
                        }
                        return true;
                    });
                }
                if (!index.includes(dateKey)) {
                    index.push(dateKey);
                }
                index.sort((a, b) => b.localeCompare(a));
                safeSetLocal('market_reports_index', index);
                safeSetLocal('market_report_' + dateKey, report);

                if (currentUser && db && navigator.onLine) {
                    try {
                        const ref = cfgDoc('meeting_report_data');
                        const patch = { [`reports.${dateKey}`]: report };
                        if (window.isAdminUnlocked?.()) {
                            expiredLocalKeys.forEach(k => { patch[`reports.${k}`] = deleteField(); });
                        }
                        await updateDoc(ref, patch).catch(async () => {
                            await setDoc(ref, { reports: { [dateKey]: report } }, { merge: true });
                        });
                    } catch (err) {
                        console.error("開會記錄雲端同步失敗，已排隊補傳:", err);
                        window.markSyncError('meeting_report_data', { reports: { [dateKey]: report } }, true, err);
                    }
                } else {
                    window.markSyncError('meeting_report_data', { reports: { [dateKey]: report } }, true, new Error('offline-meeting-report'));
                }
            } else if (event.data?.type === 'DELETE_MEETING_REPORT') {
                // 嚴格驗證日期格式（杜絕巢狀點號欄位路徑注入）且僅限已解鎖管理員刪除歷史紀錄
                const { dateKey } = event.data;
                if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey))) return;
                if (!window.isAdminUnlocked?.()) {
                    window.showToast?.('🔒 刪除歷史開會記錄需先解鎖管理員模式', true);
                    return;
                }
                localStorage.removeItem('market_report_' + dateKey);
                let index = getLocal('market_reports_index', []).filter(k => k !== dateKey);
                safeSetLocal('market_reports_index', index);
                if (currentUser && db && navigator.onLine) {
                    updateDoc(cfgDoc('meeting_report_data'), { [`reports.${dateKey}`]: deleteField() }).catch(err => {
                        console.warn('刪除開會記錄失敗，改排隊同步最新全量:', err);
                        window.markSyncError('meeting_report_data', { reports: window.getAllLocalMeetingReports() }, false, err);
                    });
                } else {
                    window.markSyncError('meeting_report_data', { reports: window.getAllLocalMeetingReports() }, false, new Error('offline-delete-meeting-report'));
                }
            } else if (event.data?.type === 'SAVE_INQUIRY_OPTIONS') {
                if (!window.isAdminUnlocked?.() && !window.canCurrentUserViewCsMap?.()) {
                    window.showToast?.('🔒 管理共用諮詢選項需具備主管或管理員權限', true);
                    return;
                }
                const rawOpts = Array.isArray(event.data.options) ? event.data.options : [];
                const cleanedOpts = Array.from(new Set(rawOpts.map(s => String(s || '').trim().slice(0, 40)).filter(Boolean))).slice(0, 50);
                safeSetLocal('report_cs_inquiry_options_v1', cleanedOpts);
                if (currentUser && db && navigator.onLine) {
                    try {
                        const ref = cfgDoc('meeting_report_data');
                        await updateDoc(ref, { inquiryOptions: cleanedOpts }).catch(async () => {
                            await setDoc(ref, { inquiryOptions: cleanedOpts }, { merge: true });
                        });
                    } catch (err) {
                        console.error("諮詢協助選項雲端同步失敗:", err);
                        window.markSyncError('meeting_report_data', { inquiryOptions: cleanedOpts }, true, err);
                    }
                } else {
                    window.markSyncError('meeting_report_data', { inquiryOptions: cleanedOpts }, true, new Error('offline-inquiry-opts'));
                }
            }
        });

        window.pushMeetingReportsToAllIframes = (reports) => {
            const isAdmin = !!window.isAdminUnlocked?.();
            const hasMeetingPerm = isAdmin || !!window.canCurrentUserUseSettingsMenu?.('meetingReport');
            if (!hasMeetingPerm) return;
            const data = reports || (window.getAllLocalMeetingReports ? window.getAllLocalMeetingReports() : {});
            let inquiryOptions = null;
            try {
                const rawOpts = JSON.parse(localStorage.getItem('report_cs_inquiry_options_v1') || 'null');
                if (Array.isArray(rawOpts)) inquiryOptions = rawOpts;
            } catch (e) {}
            const token = _ensureMeetingReportSessionToken();
            const permissions = {
                canEdit: hasMeetingPerm,
                canDelete: isAdmin,
                canManageOptions: isAdmin || !!window.canCurrentUserViewCsMap?.(),
                canExport: isAdmin || !!window.canCurrentUserUseSettingsMenu?.('dataBackup')
            };
            const iframe = document.getElementById('meetingReportIframe');
            if (iframe && iframe.contentWindow) {
                try {
                    // 沙盒隔離之子頁來源為 opaque origin，僅定點傳送給已驗證之專屬 iframe.contentWindow 並附帶隨機權杖
                    iframe.contentWindow.postMessage({
                        type: 'SYNC_MEETING_REPORTS',
                        token,
                        permissions,
                        parentOrigin: window.location.origin,
                        reports: data,
                        inquiryOptions
                    }, '*');
                } catch (e) {}
            }
        };

        window.openMeetingReportModal = () => {
            if (!window.isAdminUnlocked?.() && !window.canCurrentUserUseSettingsMenu?.('meetingReport')) {
                window.showToast?.('🔒 此功能未開放權限', true);
                return;
            }
            const modal = document.getElementById('meetingReportModal');
            const iframe = document.getElementById('meetingReportIframe');
            if (modal && iframe) {
                _ensureMeetingReportSessionToken();
                const pushLatest = () => window.pushMeetingReportsToAllIframes();

                if (!iframe.getAttribute('src')) {
                    iframe.src = 'meeting-report.html';
                    iframe.onload = () => setTimeout(pushLatest, 150);
                } else {
                    pushLatest();
                }
                modal.classList.replace('hidden', 'flex');
                if (window.safeCreateIcons) window.safeCreateIcons({ root: modal });
                else if (window.lucide) lucide.createIcons({ root: modal });
            }
        };

        window.closeMeetingReportModal = () => {
            const iframe = document.getElementById('meetingReportIframe');
            if (iframe && iframe.contentWindow && _meetingReportSessionToken) {
                try {
                    iframe.contentWindow.postMessage({ type: 'FLUSH_MEETING_REPORT', token: _meetingReportSessionToken }, '*');
                } catch (e) {}
            }
            document.getElementById('meetingReportModal')?.classList.replace('flex', 'hidden');
        };


        // === 連線狀態與雲端延遲檢測視窗 ===
        window._lastCloudSyncAt = window._lastCloudSyncAt || 0;
        window._lastPingResult = window._lastPingResult || null;
        window._isPingingCloud = false;
        window._cachedStorageEstimateText = '';

        window.measureCloudLatency = async () => {
            if (!navigator.onLine) {
                window._lastPingResult = { ok: false, ms: null, offline: true, at: Date.now(), reason: '裝置目前處於離線狀態' };
                return window._lastPingResult;
            }
            window._isPingingCloud = true;
            if (document.getElementById('connectionStatusModal')) window.renderConnectionStatusModal();
            const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = ctrl ? setTimeout(() => ctrl.abort(), 6000) : null;
            const t0 = performance.now();
            try {
                await fetch('https://firestore.googleapis.com/?ping=' + Date.now(), {
                    mode: 'no-cors',
                    cache: 'no-store',
                    signal: ctrl ? ctrl.signal : undefined
                });
                const ms = Math.max(1, Math.round(performance.now() - t0));
                window._lastPingResult = { ok: true, ms, offline: false, at: Date.now(), reason: '' };
            } catch (err) {
                const isTimeout = err && err.name === 'AbortError';
                window._lastPingResult = {
                    ok: false,
                    ms: null,
                    offline: false,
                    at: Date.now(),
                    reason: isTimeout ? '雲端回應逾時（超過 6 秒）' : '無法連接雲端伺服器'
                };
            } finally {
                if (timer) clearTimeout(timer);
                window._isPingingCloud = false;
                if (document.getElementById('connectionStatusModal')) window.renderConnectionStatusModal();
            }
            return window._lastPingResult;
        };

        window.getPendingSyncSummary = () => {
            const galleryMem = Array.isArray(window._uploadQueue) ? window._uploadQueue : [];
            const galleryDisk = getLocal('work_pending_offline_uploads', []);
            const galleryIds = new Set();
            [...galleryMem, ...(Array.isArray(galleryDisk) ? galleryDisk : [])].forEach((q, idx) => {
                galleryIds.add(String(q?.tempId || q?.id || ('u_' + idx)));
            });
            const galleryPatches = Object.keys(getLocal('work_pending_gallery_patches', {}) || {}).length;
            const patrolCount = typeof window.getPendingPatrolCount === 'function' ? window.getPendingPatrolCount() : 0;
            const tempCount = Object.keys(window._pendingTempFields || {}).length;
            const configCount = Array.isArray(window._syncQueue) ? window._syncQueue.length : 0;
            const logCount = Array.isArray(window._pendingGalleryLogs) ? window._pendingGalleryLogs.length : 0;

            const allItems = [
                { label: '圖庫相片上傳', count: galleryIds.size },
                { label: '圖庫編輯修正', count: galleryPatches },
                { label: '剔檔巡查紀錄', count: patrolCount },
                { label: '溫度紀錄同步', count: tempCount },
                { label: '排班與設定同步', count: configCount },
                { label: '操作日誌補傳', count: logCount }
            ];
            const items = allItems.filter(it => it.count > 0);
            const total = items.reduce((sum, it) => sum + it.count, 0);
            return { total, items };
        };

        window._getLocalStorageUsageKb = () => {
            try {
                let bytes = 0;
                for (let i = 0; i < localStorage.length; i++) {
                    const k = localStorage.key(i) || '';
                    const v = localStorage.getItem(k) || '';
                    bytes += (k.length + v.length) * 2;
                }
                return (bytes / 1024).toFixed(1);
            } catch (e) {
                return '--';
            }
        };

        window._formatSyncClock = (ts) => {
            if (!ts) return '尚未紀錄';
            const d = new Date(ts);
            const p = (n) => String(n).padStart(2, '0');
            return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
        };

        window._getNetworkTypeLabel = () => {
            if (!navigator.onLine) return '已斷線';
            const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
            if (!conn) return '在線（正常）';
            const map = { '4g': '4G／Wi-Fi', '3g': '3G 行動網路', '2g': '2G 慢速網路', 'slow-2g': '極慢網路' };
            const base = map[conn.effectiveType] || (conn.type && conn.type !== 'unknown' ? conn.type.toUpperCase() : '在線');
            const dl = typeof conn.downlink === 'number' && conn.downlink > 0 ? ` · ${conn.downlink} Mbps` : '';
            return base + dl;
        };

        window._formatLatencyMeta = (res, isPinging) => {
            if (isPinging) {
                return { value: '測速中', badge: '檢測中', badgeCls: 'bg-blue-100 text-blue-700', valCls: 'text-blue-600' };
            }
            if (!res) {
                return { value: '--', badge: '未檢測', badgeCls: 'bg-slate-100 text-slate-600', valCls: 'text-slate-500' };
            }
            if (!res.ok || res.ms === null) {
                return { value: '--', badge: res.offline ? '已離線' : '無法連線', badgeCls: 'bg-red-100 text-red-700', valCls: 'text-red-600' };
            }
            if (res.ms < 150) {
                return { value: `${res.ms} ms`, badge: '極快', badgeCls: 'bg-emerald-100 text-emerald-700', valCls: 'text-emerald-600' };
            }
            if (res.ms < 400) {
                return { value: `${res.ms} ms`, badge: '流暢', badgeCls: 'bg-teal-100 text-teal-700', valCls: 'text-teal-600' };
            }
            if (res.ms < 900) {
                return { value: `${res.ms} ms`, badge: '略慢', badgeCls: 'bg-amber-100 text-amber-700', valCls: 'text-amber-600' };
            }
            return { value: `${res.ms} ms`, badge: '延遲偏高', badgeCls: 'bg-rose-100 text-rose-700', valCls: 'text-rose-600' };
        };

        window.flushAllPendingSyncsNow = async () => {
            const effConn = window.getEffectiveTabVisibilityForCurrentUser ? window.getEffectiveTabVisibilityForCurrentUser() : null;
            const hasAnyWriteTab = !!(effConn && (effConn.gallery === true || effConn.patrol === true || effConn.hygiene === true || effConn.coldRoom === true || effConn.timeline === true || effConn.memo === true));
            if (!window.isAdminUnlocked?.() && !window.canCurrentUserEditMembers?.() && !hasAnyWriteTab) {
                window.showToast('🔒 目前為唯讀檢視模式，系統會自動管理連線狀態', true);
                return;
            }
            if (!navigator.onLine) {
                window.showToast('目前處於離線狀態，請先檢查網路連線', true);
                window.renderConnectionStatusModal();
                return;
            }
            const btn = document.getElementById('connModalSyncBtn');
            if (btn) {
                btn.disabled = true;
                btn.classList.add('opacity-60');
            }
            try {
                if (!currentUser && auth) {
                    await initAuth();
                }
                if (window._gallerySnapshotDead) window.resubscribeGalleryItems?.();
                const offlinePending = getLocal('work_pending_offline_uploads', []);
                if (Array.isArray(offlinePending) && offlinePending.length > 0 && typeof window.enqueueGalleryUploads === 'function') {
                    window.enqueueGalleryUploads(offlinePending);
                }
                if ((window._uploadQueue || []).length > 0) {
                    window.retryFailedGalleryUploads?.();
                }
                if (typeof window.getPendingPatrolCount === 'function' && window.getPendingPatrolCount() > 0) {
                    window.resumePatrolUploadQueue?.(true);
                }
                await window.flushPendingGalleryLogs?.();
                await window.flushGalleryMetadataPatches?.();
                await window.flushPendingTempSync?.();
                await window._flushSyncQueue?.();
                await window.measureCloudLatency();
                const summary = window.getPendingSyncSummary();
                if (summary.total === 0) {
                    window.showToast('✅ 雲端連線正常，所有資料皆已同步');
                } else {
                    window.showToast(`⏳ 已觸發補傳，目前尚有 ${summary.total} 項背景處理中`);
                }
            } catch (e) {
                window.showToast('⚠️ 補傳過程中發生錯誤，請稍後再試', true);
            } finally {
                if (document.getElementById('connectionStatusModal')) {
                    window.renderConnectionStatusModal();
                }
            }
        };

        window.renderConnectionStatusModal = () => {
            const modal = document.getElementById('connectionStatusModal');
            if (!modal) return;
            const online = navigator.onLine;
            const authed = !!currentUser;
            const pending = window.getPendingSyncSummary();
            const lat = window._formatLatencyMeta(window._lastPingResult, window._isPingingCloud);
            const lsKb = window._getLocalStorageUsageKb();
            const storageSub = window._cachedStorageEstimateText ? ` · ${window._cachedStorageEstimateText}` : '';

            let heroBg = 'bg-emerald-50/90 border-emerald-200';
            let dotCls = 'bg-emerald-500';
            let heroTitle = '雲端已連線並即時同步';
            let heroSub = '資料變更會自動同步至雲端與其他裝置';

            if (!online) {
                heroBg = 'bg-red-50/90 border-red-200';
                dotCls = 'bg-red-500';
                heroTitle = '目前處於離線模式';
                heroSub = '操作會先暫存在本機，待網路恢復後自動補傳';
            } else if (!authed) {
                heroBg = 'bg-amber-50/90 border-amber-200';
                dotCls = 'bg-amber-500 animate-pulse';
                heroTitle = '尚未完成雲端驗證';
                heroSub = '可點擊下方「重試連線」重新建立同步通道';
            } else if (pending.total > 0) {
                heroBg = 'bg-amber-50/90 border-amber-200';
                dotCls = 'bg-amber-500';
                heroTitle = `尚有 ${pending.total} 項資料待同步`;
                heroSub = '系統會自動排隊補傳，亦可點擊下方按鈕立即補傳';
            } else if (window._lastPingResult && !window._lastPingResult.ok) {
                heroBg = 'bg-rose-50/90 border-rose-200';
                dotCls = 'bg-rose-500';
                heroTitle = '雲端回應異常';
                heroSub = window._lastPingResult.reason || '請檢查網路環境或重新測速';
            }

            const isAdminConn = !!window.isAdminUnlocked?.();
            const effConnModal = window.getEffectiveTabVisibilityForCurrentUser ? window.getEffectiveTabVisibilityForCurrentUser() : null;
            const canUseGalleryConn = !!(effConnModal && (effConnModal.gallery === true || effConnModal.patrol === true));
            const canForceSyncConn = isAdminConn || !!window.canCurrentUserEditMembers?.() || canUseGalleryConn;
            const pendingHtml = (!isAdminConn && !canUseGalleryConn)
                ? `<div class="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-slate-600 text-[11px] font-bold">
                        <span class="flex items-center gap-1.5"><i data-lucide="shield-check" class="w-3.5 h-3.5 text-emerald-600"></i>${pending.total === 0 ? '系統同步狀態正常' : '背景同步處理中'}</span>
                   </div>`
                : (pending.total === 0
                ? `<div class="flex items-center justify-between px-3 py-2 rounded-xl bg-emerald-50/70 border border-emerald-200/80 text-emerald-700 text-[11px] font-bold">
                        <span class="flex items-center gap-1.5"><i data-lucide="check-circle-2" class="w-3.5 h-3.5 text-emerald-600"></i>所有資料皆已同步完成</span>
                        <span class="text-[10px] font-mono bg-white/80 px-1.5 py-0.5 rounded-md border border-emerald-200">0 待傳</span>
                   </div>`
                : `<div class="rounded-xl bg-amber-50/80 border border-amber-200 p-2.5 space-y-1.5">
                        <div class="flex items-center justify-between text-[11px] font-black text-amber-800">
                            <span class="flex items-center gap-1"><i data-lucide="clock" class="w-3.5 h-3.5 text-amber-600"></i>待補傳佇列</span>
                            <span class="font-mono bg-amber-200/70 px-1.5 py-0.5 rounded-md text-[10px]">共 ${pending.total} 項</span>
                        </div>
                        <div class="space-y-1">
                            ${pending.items.map(it => `
                                <div class="flex items-center justify-between text-[11px] text-amber-900/90 bg-white/75 px-2.5 py-1 rounded-lg border border-amber-200/60">
                                    <span class="font-bold">${window.esc(it.label)}</span>
                                    <span class="font-mono font-black text-amber-700">${it.count} 筆</span>
                                </div>
                            `).join('')}
                        </div>
                   </div>`);

            const syncBtnLabel = !authed ? '重試連線' : (pending.total > 0 ? `立即補傳 (${pending.total})` : '立即檢查同步');

            const isFirstConnRender = !modal.firstElementChild;
            modal.innerHTML = `
                <div class="bg-white rounded-2xl w-full max-w-[330px] max-h-[90dvh] overflow-y-auto scrollbar-hide shadow-2xl border border-slate-200/90 ${isFirstConnRender ? 'animate-pop-in' : ''}" onclick="event.stopPropagation()">
                    <div class="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                        <div class="flex items-center gap-2">
                            <div class="w-7 h-7 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
                                <i data-lucide="activity" class="w-4 h-4"></i>
                            </div>
                            <div>
                                <h3 class="text-sm font-black text-slate-800 leading-tight">連線與同步狀態</h3>
                                <p class="text-[10px] text-slate-400 font-bold">即時測速（唯讀檢測，不影響雲端資料）</p>
                            </div>
                        </div>
                        <button type="button" onclick="window.closeConnectionStatusModal()" class="w-7 h-7 rounded-full hover:bg-slate-200/70 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </div>

                    <div class="p-3.5 space-y-3">
                        <div class="rounded-xl border ${heroBg} p-3 flex items-center justify-between gap-2.5">
                            <div class="min-w-0">
                                <div class="flex items-center gap-1.5">
                                    <span class="w-2 h-2 rounded-full ${dotCls} shrink-0"></span>
                                    <span class="text-xs font-black text-slate-800 truncate">${heroTitle}</span>
                                </div>
                                <p class="text-[10px] text-slate-500 mt-1 leading-snug">${window.esc(heroSub)}</p>
                            </div>
                            <div class="shrink-0 text-right pl-2 border-l border-slate-200/70">
                                <div class="text-base font-black font-mono leading-none ${lat.valCls}">${lat.value}</div>
                                <span class="inline-block mt-1 px-1.5 py-0.5 rounded-full text-[9.5px] font-black ${lat.badgeCls}">${lat.badge}</span>
                            </div>
                        </div>

                        <div class="grid grid-cols-2 gap-2">
                            <div class="rounded-xl bg-slate-50/90 border border-slate-200/80 px-2.5 py-2">
                                <div class="text-[10px] font-bold text-slate-400">網路環境</div>
                                <div class="text-[11.5px] font-black text-slate-700 mt-0.5 truncate">${window.esc(window._getNetworkTypeLabel())}</div>
                            </div>
                            <div class="rounded-xl bg-slate-50/90 border border-slate-200/80 px-2.5 py-2">
                                <div class="text-[10px] font-bold text-slate-400">雲端連線狀態</div>
                                <div class="text-[11.5px] font-black ${authed ? 'text-slate-700' : 'text-red-600'} mt-0.5 truncate">${authed ? (isAdminConn ? window.esc(sysUserName || '已連線') : '已連線') : '未連線'}</div>
                            </div>
                            <div class="rounded-xl bg-slate-50/90 border border-slate-200/80 px-2.5 py-2">
                                <div class="text-[10px] font-bold text-slate-400">最近同步時間</div>
                                <div class="text-[11.5px] font-black font-mono text-slate-700 mt-0.5">${window._formatSyncClock(window._lastCloudSyncAt)}</div>
                            </div>
                            ${isAdminConn ? `
                            <div class="rounded-xl bg-slate-50/90 border border-slate-200/80 px-2.5 py-2">
                                <div class="text-[10px] font-bold text-slate-400">本機快取佔用</div>
                                <div class="text-[11.5px] font-black font-mono text-slate-700 mt-0.5 truncate">${lsKb} KB${window.esc(storageSub)}</div>
                            </div>` : ''}
                        </div>

                        ${pendingHtml}

                        ${window._lastPingResult && window._lastPingResult.at ? `<div class="text-[10px] text-center text-slate-400 font-medium">上次測速：${window._formatSyncClock(window._lastPingResult.at)}（雲端資料庫節點）</div>` : ''}

                        <div class="flex items-center gap-2 pt-0.5">
                            <button type="button" onclick="window.measureCloudLatency()" ${window._isPingingCloud ? 'disabled' : ''} class="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-black transition-colors active:scale-95 ${window._isPingingCloud ? 'opacity-60' : ''}">
                                <i data-lucide="gauge" class="w-3.5 h-3.5 text-blue-600"></i>
                                <span>${window._isPingingCloud ? '測速中...' : '重新測速'}</span>
                            </button>
                            ${canForceSyncConn ? `
                            <button id="connModalSyncBtn" type="button" onclick="window.flushAllPendingSyncsNow()" class="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black shadow-xs transition-colors active:scale-95">
                                <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>
                                <span>${syncBtnLabel}</span>
                            </button>` : ''}
                        </div>
                    </div>
                </div>
            `;
            if (window.lucide) lucide.createIcons({ root: modal });
        };

        window.openConnectionStatusModal = async () => {
            let modal = document.getElementById('connectionStatusModal');
            if (!modal) {
                modal = document.createElement('div');
                modal.id = 'connectionStatusModal';
                modal.className = 'fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-[10500] flex items-center justify-center p-4';
                modal.onclick = (e) => { if (e.target === modal) window.closeConnectionStatusModal(); };
                document.body.appendChild(modal);
            }
            window.renderConnectionStatusModal();
            if (navigator.storage && navigator.storage.estimate) {
                navigator.storage.estimate().then(est => {
                    if (est && typeof est.usage === 'number') {
                        const usedMb = (est.usage / (1024 * 1024)).toFixed(1);
                        window._cachedStorageEstimateText = `總計 ${usedMb} MB`;
                        if (document.getElementById('connectionStatusModal')) window.renderConnectionStatusModal();
                    }
                }).catch(() => {});
            }
            await window.measureCloudLatency();
        };

        window.closeConnectionStatusModal = () => {
            document.getElementById('connectionStatusModal')?.remove();
        };

        window.addEventListener('offline', () => {
            const dot = $('connectionDot'), st = $('connectionStatus');
            if (dot) { dot.classList.remove('bg-green-500', 'bg-amber-500'); dot.classList.add('bg-red-500'); }
            if (st) st.textContent = '目前離線（本機暫存）';
            window._lastPingResult = { ok: false, ms: null, offline: true, at: Date.now(), reason: '裝置目前處於離線狀態' };
            if (document.getElementById('connectionStatusModal')) window.renderConnectionStatusModal();
        });

        // === 全站按鍵觸覺音效引擎（輕音・風鈴雙音，預設關閉，零外部檔案、支援離線） ===
        (function initGlobalClickSoundEngine() {
            const SOUND_STORAGE_KEY = 'work_ui_click_sound_style';
            const VOL_STORAGE_KEY = 'work_ui_click_sound_vol';

            const PRESETS = [
                { id: 'chime', name: '輕音・風鈴雙音', desc: '空靈柔和的極短五度輕鳴' },
                { id: 'off',   name: '關閉音效',       desc: '預設靜音模式' }
            ];

            let currentStyle = 'off';
            let currentVol = 0.55;
            try {
                const savedStyle = localStorage.getItem(SOUND_STORAGE_KEY);
                if (savedStyle === 'chime' || savedStyle === 'off') currentStyle = savedStyle;
                const savedVol = parseFloat(localStorage.getItem(VOL_STORAGE_KEY));
                if (!isNaN(savedVol) && savedVol >= 0.1 && savedVol <= 1) currentVol = savedVol;
            } catch (_) {}

            let audioCtx = null;
            const getCtx = () => {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) return null;
                if (!audioCtx) audioCtx = new AC();
                if (audioCtx.state === 'suspended') {
                    audioCtx.resume().catch(() => {});
                }
                return audioCtx;
            };

            let lastPlayTs = 0;
            window.playUiClickSound = (overrideStyle = null, force = false) => {
                const style = overrideStyle || currentStyle;
                if (style !== 'chime') return;
                const nowMs = performance.now();
                if (!force && nowMs - lastPlayTs < 38) return;
                lastPlayTs = nowMs;

                const ctx = getCtx();
                if (!ctx) return;
                const t = ctx.currentTime;
                const v = currentVol;

                try {
                    [[1046.5, 0, 0.16, 0.12], [1567.98, 0.016, 0.11, 0.11]].forEach(([f, delay, amp, dur]) => {
                        const osc = ctx.createOscillator();
                        const g = ctx.createGain();
                        osc.type = 'sine';
                        osc.frequency.setValueAtTime(f, t + delay);
                        g.gain.setValueAtTime(0.001, t + delay);
                        g.gain.linearRampToValueAtTime(amp * v, t + delay + 0.004);
                        g.gain.exponentialRampToValueAtTime(0.001, t + delay + dur);
                        osc.connect(g).connect(ctx.destination);
                        osc.start(t + delay);
                        osc.stop(t + delay + dur + 0.01);
                    });
                } catch (_) {}
            };

            window.setUiClickSoundStyle = (styleId) => {
                if (!PRESETS.some(p => p.id === styleId)) return;
                currentStyle = styleId;
                try { localStorage.setItem(SOUND_STORAGE_KEY, styleId); } catch (_) {}
                if (styleId !== 'off') window.playUiClickSound(styleId, true);
                window.renderClickSoundModal?.();
            };

            window.setUiClickSoundVolume = (volVal) => {
                const n = Math.max(0.1, Math.min(1, parseFloat(volVal) || 0.55));
                currentVol = n;
                try { localStorage.setItem(VOL_STORAGE_KEY, String(n)); } catch (_) {}
                const lbl = document.getElementById('clickSoundVolLabel');
                if (lbl) lbl.textContent = `${Math.round(n * 100)}%`;
            };

            window.renderClickSoundModal = () => {
                const modal = document.getElementById('clickSoundModal');
                if (!modal) return;
                const rowsHtml = PRESETS.map(p => {
                    const active = p.id === currentStyle;
                    return `
                        <div onclick="window.setUiClickSoundStyle('${p.id}')" class="no-click-sound flex items-center justify-between gap-2 px-3 py-2 rounded-xl border cursor-pointer transition-colors ${active ? 'bg-emerald-50 border-emerald-400 ring-1 ring-emerald-300' : 'bg-white border-slate-200 hover:bg-slate-50'}">
                            <div class="min-w-0">
                                <div class="text-xs font-black ${active ? 'text-emerald-800' : 'text-slate-800'} flex items-center gap-1.5">
                                    <span>${p.name}</span>
                                    ${active ? '<span class="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-600 text-white">使用中</span>' : ''}
                                </div>
                                <div class="text-[10.5px] text-slate-500 mt-0.5">${p.desc}</div>
                            </div>
                            ${p.id !== 'off' ? `<button type="button" onclick="event.stopPropagation(); window.playUiClickSound('${p.id}', true)" class="no-click-sound px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-100 text-slate-700 hover:text-emerald-800 text-[11px] font-black shrink-0 active:scale-95">試聽</button>` : ''}
                        </div>`;
                }).join('');

                modal.innerHTML = `
                    <div class="bg-[#fdfbf7] rounded-2xl w-full max-w-[360px] shadow-2xl border border-slate-200 overflow-hidden" onclick="event.stopPropagation()">
                        <div class="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between">
                            <div class="flex items-center gap-2">
                                <div class="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                                    <i data-lucide="volume-2" class="w-4 h-4"></i>
                                </div>
                                <div>
                                    <h3 class="text-sm font-black text-slate-800">全站按鍵音效</h3>
                                    <p class="text-[10.5px] text-slate-500">點選項目即可切換並立即試聽</p>
                                </div>
                            </div>
                            <button type="button" onclick="document.getElementById('clickSoundModal')?.remove()" class="p-1 text-slate-400 hover:text-slate-700 rounded-lg">
                                <i data-lucide="x" class="w-4 h-4"></i>
                            </button>
                        </div>
                        <div class="p-3 space-y-2 max-h-[65dvh] overflow-y-auto">${rowsHtml}</div>
                        <div class="px-4 py-2.5 bg-white border-t border-slate-200 flex items-center justify-between gap-3">
                            <span class="text-xs font-bold text-slate-600 shrink-0">音量</span>
                            <input type="range" min="0.1" max="1" step="0.05" value="${currentVol}" oninput="window.setUiClickSoundVolume(this.value)" onchange="window.playUiClickSound(null, true)" class="flex-1 accent-emerald-600 cursor-pointer">
                            <span id="clickSoundVolLabel" class="text-xs font-mono font-black text-emerald-700 w-9 text-right">${Math.round(currentVol * 100)}%</span>
                        </div>
                    </div>`;
                if (window.lucide) lucide.createIcons({ root: modal });
            };

            window.openClickSoundModal = () => {
                if (!window.canCurrentUserUseSettingsMenu?.('clickSound')) {
                    window.showToast?.('🔒 此功能未開放權限', true);
                    return;
                }
                let modal = document.getElementById('clickSoundModal');
                if (!modal) {
                    modal = document.createElement('div');
                    modal.id = 'clickSoundModal';
                    modal.className = 'fixed inset-0 bg-slate-900/55 z-[10095] flex items-center justify-center p-3';
                    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
                    document.body.appendChild(modal);
                }
                window.renderClickSoundModal();
            };

            // 全站單一被動事件委派：點擊任何按鈕或可互動元素自動播放
            if (!window._globalClickSoundBound) {
                window._globalClickSoundBound = true;
                document.addEventListener('pointerdown', (e) => {
                    if (currentStyle === 'off') return;
                    const t = e.target;
                    if (!t || !t.closest) return;
                    if (t.closest('.no-click-sound')) return;
                    const btn = t.closest('button, [role="button"], a[href], input[type="checkbox"], input[type="radio"], select, [onclick], .cursor-pointer');
                    if (!btn || btn.disabled) return;
                    window.playUiClickSound();
                }, { passive: true });
            }
        })();
