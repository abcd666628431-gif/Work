        // Fail-Closed 主頁區塊權限快照
        const _getDashPerms = () => {
            const isAdmin = !!window.isAdminUnlocked?.();
            const eff = typeof window.getEffectiveTabVisibilityForCurrentUser === 'function'
                ? window.getEffectiveTabVisibilityForCurrentUser()
                : null;
            const hasTab = (k) => isAdmin || !!(eff && eff[k] === true);
            const canLogs = isAdmin || (typeof window.canCurrentUserUseSettingsMenu === 'function' && window.canCurrentUserUseSettingsMenu('logs') === true);
            return {
                dashboard: hasTab('dashboard'),
                patrol: hasTab('patrol'),
                coldRoom: hasTab('coldRoom'),
                gallery: hasTab('gallery'),
                memo: hasTab('memo'),
                logs: canLogs
            };
        };

        window.expandedDashLogGroups = window.expandedDashLogGroups || new Set();
        window.toggleDashLogGroup = (groupId, event) => {
            if (event) {
                event.preventDefault();
                event.stopPropagation();
            }
            if (!_getDashPerms().logs) return;
            if (window.expandedDashLogGroups.has(groupId)) {
                window.expandedDashLogGroups.delete(groupId);
            } else {
                window.expandedDashLogGroups.add(groupId);
            }
            window.renderDashboard();
        };

        const DASH_SVGS = {
            pawBlue: `<svg class="w-[17px] h-[17px] shrink-0 opacity-85" viewBox="0 0 32 32" fill="#5b6d96"><ellipse cx="16" cy="21" rx="6.2" ry="5"/><circle cx="7.8" cy="14" r="2.7"/><circle cx="13.1" cy="9.6" r="2.7"/><circle cx="18.9" cy="9.6" r="2.7"/><circle cx="24.2" cy="14" r="2.7"/></svg>`,
            pawPink: `<svg class="w-[18px] h-[18px] shrink-0" viewBox="0 0 32 32" fill="#f3a4b5" stroke="#b8536a" stroke-width="1.5"><path d="M16 15.5 C12.5 15.5 9.8 18.2 9.8 21.3 C9.8 23.6 11.8 24.8 13.7 24.4 C14.6 24.2 15.3 23.8 16 23.8 C16.7 23.8 17.4 24.2 18.3 24.4 C20.2 24.8 22.2 23.6 22.2 21.3 C22.2 18.2 19.5 15.5 16 15.5 Z"/><circle cx="7.5" cy="14" r="2.4"/><circle cx="12.8" cy="9.8" r="2.4"/><circle cx="19.2" cy="9.8" r="2.4"/><circle cx="24.5" cy="14" r="2.4"/></svg>`,
            flowerOrange: `<svg class="w-[18px] h-[18px] shrink-0" viewBox="0 0 32 32" fill="none" stroke="#c86e60" stroke-width="1.7"><circle cx="16" cy="9.5" r="3.4" fill="#fde4de"/><circle cx="22.2" cy="14" r="3.4" fill="#fde4de"/><circle cx="19.8" cy="21.2" r="3.4" fill="#fde4de"/><circle cx="12.2" cy="21.2" r="3.4" fill="#fde4de"/><circle cx="9.8" cy="14" r="3.4" fill="#fde4de"/><circle cx="16" cy="16" r="3.1" fill="#f7d372" stroke="#c88d3a"/></svg>`,
            sparkles: `<svg class="w-[18px] h-[18px] shrink-0" viewBox="0 0 28 28" fill="none"><path d="M11 3 L12.8 9.2 L19 11 L12.8 12.8 L11 19 L9.2 12.8 L3 11 L9.2 9.2 Z" fill="#f7e2a0" stroke="#c99b2e" stroke-width="1.5" stroke-linejoin="round"/><path d="M21 15 L22 18.2 L25 19.2 L22 20.2 L21 23.5 L20 20.2 L17 19.2 L20 18.2 Z" fill="#d9e8f6" stroke="#6c94bd" stroke-width="1.3" stroke-linejoin="round"/></svg>`,
            catWhiskers: `<svg class="w-8 h-4 shrink-0" viewBox="0 0 56 24" fill="none" stroke-linecap="round"><path d="M28 17.5 C28 17.5 22.5 13.8 22.5 10.2 C22.5 8.3 23.9 7 25.6 7 C26.7 7 27.6 7.6 28 8.4 C28.4 7.6 29.3 7 30.4 7 C32.1 7 33.5 8.3 33.5 10.2 C33.5 13.8 28 17.5 28 17.5 Z" fill="#ef8fa4" stroke="#b54761" stroke-width="1.5"/><path d="M6 7 L18 9.5 M4 12.5 L17.5 12.5 M7 18 L18 15.2" stroke="#4b5563" stroke-width="1.7"/><path d="M50 7 L38 9.5 M52 12.5 L38.5 12.5 M49 18 L38 15.2" stroke="#4b5563" stroke-width="1.7"/></svg>`,
            footerDoodle: `<svg class="w-24 h-6 shrink-0 opacity-90" viewBox="0 0 120 28" fill="none"><path d="M26 16 Q 38 10, 46 16 Q 38 22, 26 16 Z" fill="#cde8d3" stroke="#5c9b6f" stroke-width="1.5"/><path d="M94 16 Q 82 10, 74 16 Q 82 22, 94 16 Z" fill="#cde8d3" stroke="#5c9b6f" stroke-width="1.5"/><circle cx="60" cy="9" r="3" fill="#e6ecf7" stroke="#6c7ea6" stroke-width="1.4"/><circle cx="65.5" cy="13" r="3" fill="#e6ecf7" stroke="#6c7ea6" stroke-width="1.4"/><circle cx="63.5" cy="19.5" r="3" fill="#e6ecf7" stroke="#6c7ea6" stroke-width="1.4"/><circle cx="56.5" cy="19.5" r="3" fill="#e6ecf7" stroke="#6c7ea6" stroke-width="1.4"/><circle cx="54.5" cy="13" r="3" fill="#e6ecf7" stroke="#6c7ea6" stroke-width="1.4"/><circle cx="60" cy="14.5" r="2.8" fill="#f7d372" stroke="#c88d3a" stroke-width="1.3"/></svg>`,
            wmClipboard: `<svg class="w-12 h-12 doodle-wm" viewBox="0 0 48 48" fill="none" stroke="#4c9967" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="10" y="9" width="28" height="33" rx="6" fill="#ccecd7"/><rect x="17" y="5" width="14" height="7" rx="3" fill="#ffffff"/><path d="M17 24 L22 29 L32 18" stroke-width="3"/></svg>`,
            wmSnowflake: `<svg class="w-14 h-14 doodle-wm" viewBox="0 0 56 56" fill="none" stroke="#3d9fb3" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><g transform="translate(28 28)"><path d="M0 -20 V20 M-17.3 -10 L17.3 10 M-17.3 10 L17.3 -10"/><path d="M-4.5 -14.5 L0 -10 L4.5 -14.5 M-4.5 14.5 L0 10 L4.5 14.5"/><path d="M-14.5 -3 L-8.7 -5 L-10.5 -11 M14.5 3 L8.7 5 L10.5 11"/><path d="M-10.5 11 L-8.7 5 L-14.5 3 M10.5 -11 L8.7 -5 L14.5 -3"/><circle cx="0" cy="0" r="4.2" fill="#d9f4f9"/><circle cx="0" cy="-21" r="2.2" fill="#bceaf2" stroke="none"/><circle cx="0" cy="21" r="2.2" fill="#bceaf2" stroke="none"/><circle cx="-18.2" cy="-10.5" r="2.2" fill="#bceaf2" stroke="none"/><circle cx="18.2" cy="10.5" r="2.2" fill="#bceaf2" stroke="none"/><circle cx="-18.2" cy="10.5" r="2.2" fill="#bceaf2" stroke="none"/><circle cx="18.2" cy="-10.5" r="2.2" fill="#bceaf2" stroke="none"/></g></svg>`
        };

        window.jumpToPatrolSlot = (slot, openTemp = false) => {
            if (!_getDashPerms().patrol) {
                window.showToast?.('🔒 巡查功能未開放權限', true);
                return;
            }
            window.switchTab('patrol');
            if (slot && typeof window.setPatrolSlot === 'function') {
                window.setPatrolSlot(slot);
            }
            if (openTemp && typeof window.openTempModal === 'function') {
                window.openTempModal();
            }
        };

        window.updateDashboardMemoCountdowns = () => {
            const container = document.getElementById('dashboardContent');
            if (!container) return;
            const nowMs = window.getNowMs ? window.getNowMs() : Date.now();
            container.querySelectorAll('[data-dash-memo-dt]').forEach(el => {
                const raw = String(el.dataset.dashMemoDt || '');
                const [dStr, tStr] = raw.split('T');
                const diff = (window.hkDateTimeToMs ? window.hkDateTimeToMs(dStr, tStr || '00:00') : 0) - nowMs;
                if (diff <= 0) {
                    const nextCls = 'bg-[#fde2e7] text-[#b54761] border border-[#e39eb0] px-1.5 py-0.5 text-[9px] font-black rounded-full shrink-0 animate-pulse';
                    const nextTxt = '已到期 / 進行中';
                    if (el.className !== nextCls) el.className = nextCls;
                    if (el.textContent !== nextTxt) el.textContent = nextTxt;
                } else {
                    const d = Math.floor(diff / 86400000);
                    const h = Math.floor((diff % 86400000) / 3600000);
                    const min = Math.floor((diff % 3600000) / 60000);
                    const nextCls = 'bg-[#fef0cc] text-[#9c6b14] border border-[#e3c173] px-1.5 py-0.5 text-[9px] font-mono font-black rounded-full shrink-0';
                    const nextTxt = `⏳ ${d > 0 ? d + '天 ' : ''}${h}h ${min}m`;
                    if (el.className !== nextCls) el.className = nextCls;
                    if (el.textContent !== nextTxt) el.textContent = nextTxt;
                }
            });
        };

        const DEFAULT_CHICKEN_STALL_IDS = ['J-018', 'J-022', 'J-024', 'J-025'];
        const getDashboardStandardStalls = () => {
            const all = window.getPatrolStalls();
            const idSet = new Set(all.map(s => s.id));
            const firstFloorBiz = all.filter(s => s.floor === '一樓' && s.type === '豬肉類').map(s => s.id);
            const cleanIceMeat = all.filter(s => s.floor === '花園仔' && s.type === '冰鮮肉類').map(s => s.id);
            const chicken = DEFAULT_CHICKEN_STALL_IDS.filter(id => idSet.has(id));
            return {
                all,
                firstFloor: firstFloorBiz.length ? firstFloorBiz : all.filter(s => s.floor === '一樓').map(s => s.id),
                clean: cleanIceMeat.length ? cleanIceMeat : ['J-018', 'J-020', 'J-021', 'J-022', 'J-024', 'J-025'],
                chicken: chicken.length ? chicken : DEFAULT_CHICKEN_STALL_IDS
            };
        };

        window._dashUpdateTimer = null;
        window.scheduleDashboardUpdate = () => {
            const page = $('dashboardPage');
            if (!page || page.classList.contains('hidden')) return;
            clearTimeout(window._dashUpdateTimer);
            window._dashUpdateTimer = setTimeout(() => {
                if (typeof window.renderDashboard === 'function') {
                    window.renderDashboard();
                }
            }, 200);
        };

window.renderDashboard = () => {
            try {
                const dashPage = document.getElementById('dashboardPage');
                if (!dashPage || dashPage.classList.contains('hidden')) return;
                const container = document.getElementById('dashboardContent');


                if (!container) return;

                const perms = _getDashPerms();
                if (!perms.dashboard) {
                    container.innerHTML = '';
                    window._lastDashCoreSig = '';
                    window._lastDashLogsSig = '';
                    return;
                }


                const todayStr = (typeof getTodayDateStr === 'function') ? getTodayDateStr() : (window.formatDateStrHK ? window.formatDateStrHK() : '');
                const nowMs = window.getNowMs ? window.getNowMs() : Date.now();
                const curSlot = (typeof window.getAutoPatrolSlot === 'function') ? window.getAutoPatrolSlot() : ((typeof patrolSlot !== 'undefined' && patrolSlot) ? patrolSlot : '上午9點');

                const dayRecords = (typeof patrolHistoryStore !== 'undefined' && patrolHistoryStore[todayStr]) ? patrolHistoryStore[todayStr] : {};
                const { all: patrolStalls, firstFloor: STANDARD_FIRST_FLOOR_STALLS, clean: STANDARD_CLEAN_STALLS, chicken: STANDARD_CHICKEN_STALLS } = getDashboardStandardStalls();
                const patrolFilled = patrolStalls.filter(s => {
                    const k = window.getPatrolKey ? window.getPatrolKey(s) : `${s.floor}-${s.id}`;
                    return !!dayRecords[k]?.[curSlot];
                }).length;
                const patrolPct = patrolStalls.length > 0 ? Math.round((patrolFilled / patrolStalls.length) * 100) : 0;

                const curSlotTemps = (typeof patrolTempRecords !== 'undefined' && patrolTempRecords[todayStr]) ? (patrolTempRecords[todayStr][curSlot] || {}) : {};
                const tempPoints = (typeof RAW_TEMPERATURE_POINTS !== 'undefined') ? RAW_TEMPERATURE_POINTS : [];
                const tempFilled = tempPoints.filter(pt => {
                    const v = curSlotTemps[pt.id];
                    return v !== undefined && v !== null && String(v).trim() !== '';
                }).length;

                const activeCrRecords = (typeof crRecords !== 'undefined' && Array.isArray(crRecords)) ? crRecords.filter(r => r && r.status === 'active') : [];
                const crRemainBoxes = activeCrRecords.reduce((sum, r) => sum + (Number(r.remainingQuantity) || 0), 0);

                const todayPhotos = (typeof galleryItems !== 'undefined' && Array.isArray(galleryItems)) ? galleryItems.filter(i => {
                    if (!i || i.isDeleted) return false;
                    const idMatch = String(i.id || '').match(/img_(\d{13})/);
                    const rawTs = (typeof i.createdAt === 'number' && i.createdAt > 0) ? i.createdAt : (idMatch ? Number(idMatch[1]) : 0);
                    if (!rawTs) return false;
                    const pDate = window.formatDateStrHK ? window.formatDateStrHK(rawTs) : '';
                    return pDate === todayStr;
                }) : [];

                const earlyClosePhotos = todayPhotos.filter(i => i.category === '提早收工' || i.category === '收工');
                const earlyCloseCount = earlyClosePhotos.length;
                const earlyCloseStallSet = new Set(earlyClosePhotos.map(i => (i.title || '').trim().replace(/^#/, '').toUpperCase() || String(i.id || '')));
                const earlyCloseStallCount = earlyCloseStallSet.size;
                const cleanPhotoCount = todayPhotos.filter(i => i.category === '清潔').length;

                const uploadedCleanCodes = new Set();
                todayPhotos.forEach(i => {
                    if (i.category === '清潔') {
                        const clean = (i.title || '').trim().replace(/^#/, '').toUpperCase();
                        const isNotOtherFloor = !/^[1R]-?/i.test(clean);
                        STANDARD_CLEAN_STALLS.forEach(std => {
                            const stdNum = std.replace(/^J-0*/, '');
                            const cleanNum = clean.replace(/^[1RJ]-0*/, '');
                            if (isNotOtherFloor && (clean === std || (clean.startsWith('J-') && cleanNum === stdNum) || (!clean.includes('-') && cleanNum === stdNum))) {
                                uploadedCleanCodes.add(std);
                            }
                        });
                    }
                });
                const missingCleanStalls = STANDARD_CLEAN_STALLS.filter(std => !uploadedCleanCodes.has(std));
                const cleanReady = missingCleanStalls.length === 0;

                const uploadedFirstFloorCodes = new Set();
                todayPhotos.forEach(i => {
                    const isUncategorized = !i.category || i.category === '未分類';
                    const isBizCat = i.category === '營業相' || (isUncategorized && (i.time || '12:00') < '10:00');
                    if (isBizCat) {
                        const clean = (i.title || '').trim().replace(/^#/, '').toUpperCase();
                        const isNotOtherFloor = !/^[RJ]-?/i.test(clean);
                        STANDARD_FIRST_FLOOR_STALLS.forEach(std => {
                            const stdNum = std.replace(/^1-0*/, '');
                            const cleanNum = clean.replace(/^[1RJ]-0*/, '');
                            if (isNotOtherFloor && (clean === std || (clean.startsWith('1-') && cleanNum === stdNum) || (!clean.includes('-') && cleanNum === stdNum))) {
                                uploadedFirstFloorCodes.add(std);
                            }
                        });
                    }
                });
                const missingBusinessStalls = STANDARD_FIRST_FLOOR_STALLS.filter(std => !uploadedFirstFloorCodes.has(std));
                const businessReady = missingBusinessStalls.length === 0;

                const uploadedChickenCodes = new Set();
                todayPhotos.forEach(i => {
                    const clean = (i.title || '').trim().replace(/^#/, '').toUpperCase();
                    const isMorning = (i.time || '12:00') < '12:00';
                    const isChickenCat = i.category === '開工-雞相' || (i.category === '營業相' && isMorning && /^J-/i.test(clean));
                    if (isChickenCat) {
                        const isNotOtherFloor = !/^[1R]-?/i.test(clean);
                        STANDARD_CHICKEN_STALLS.forEach(std => {
                            const stdNum = std.replace(/^J-0*/, '');
                            const cleanNum = clean.replace(/^[1RJ]-0*/, '');
                            if (isNotOtherFloor && (clean === std || (clean.startsWith('J-') && cleanNum === stdNum) || (!clean.includes('-') && cleanNum === stdNum))) {
                                uploadedChickenCodes.add(std);
                            }
                        });
                    }
                });
                const missingChickenStalls = STANDARD_CHICKEN_STALLS.filter(std => !uploadedChickenCodes.has(std));
                const chickenReady = missingChickenStalls.length === 0;

                const amTempPhotos = todayPhotos.filter(i => {
                    const isUncategorized = !i.category || i.category === '未分類';
                    const isTemp = i.category === '測溫相' || (isUncategorized && i.title && i.title.includes('測溫'));
                    return isTemp && (i.time || '12:00') < '12:00';
                }).length;

                const pmTempPhotos = todayPhotos.filter(i => {
                    const isUncategorized = !i.category || i.category === '未分類';
                    const isTemp = i.category === '測溫相' || (isUncategorized && i.title && i.title.includes('測溫'));
                    return isTemp && (i.time || '12:00') >= '12:00';
                }).length;

                const sortedMemos = perms.memo
                    ? (typeof futureMemos !== 'undefined' && Array.isArray(futureMemos) ? futureMemos : []).filter(m => m && !m.completed).sort((a, b) => {
                        const tA = window.hkDateTimeToMs ? window.hkDateTimeToMs(a.date, a.time || '00:00') : 0;
                        const tB = window.hkDateTimeToMs ? window.hkDateTimeToMs(b.date, b.time || '00:00') : 0;
                        return tA - tB;
                    })
                    : [];

            const rawSortedLogs = perms.logs
                ? [...(galleryLogsStore || [])].map(log => {
                    const resolved = window.resolveLogUserDisplay ? window.resolveLogUserDisplay(log) : { user: log.user || '未知', color: log.color || '#38bdf8' };
                    return { ...log, user: resolved.user || '未知', color: resolved.color || '#38bdf8' };
                }).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
                : [];

            const TWENTY_MINS = 20 * 60 * 1000;
            const THIRTY_MINS = 30 * 60 * 1000;
            const preMergedDashLogs = typeof window.mergePatrolAndTempLogs === 'function'
                ? window.mergePatrolAndTempLogs(rawSortedLogs, THIRTY_MINS)
                : rawSortedLogs;
            const userBuckets = new Map();

            for (const log of preMergedDashLogs) {
                const uName = log.user || '未知';
                const itemLatest = log.latestTs || log.timestamp;
                const itemOldest = log.oldestTs || log.timestamp;
                const dateKey = window.formatDateStrHK(itemLatest || Date.now());
                const userKey = `${dateKey}_${uName}`;

                if (!userBuckets.has(userKey)) {
                    userBuckets.set(userKey, []);
                }
                const groups = userBuckets.get(userKey);
                let matched = groups.find(g => {
                    const nearLatest = Math.abs(g.latestTs - itemLatest) <= TWENTY_MINS;
                    const nearOldest = Math.abs(g.oldestTs - itemOldest) <= TWENTY_MINS;
                    const newSpan = Math.max(g.latestTs, itemLatest) - Math.min(g.oldestTs, itemOldest);
                    return (nearLatest || nearOldest) && newSpan <= THIRTY_MINS;
                });

                if (matched) {
                    matched.items.push(log);
                    if (itemLatest > matched.latestTs) matched.latestTs = itemLatest;
                    if (itemOldest < matched.oldestTs) matched.oldestTs = itemOldest;
                } else {
                    groups.push({
                        dateKey,
                        user: uName,
                        color: log.color || '#38bdf8',
                        latestTs: itemLatest,
                        oldestTs: itemOldest,
                        items: [log]
                    });
                }
            }

            let logGroups = [];
            let dashGrpSeq = 0;
            userBuckets.forEach(groups => {
                groups.forEach(g => {
                    g.id = `dash_grp_${g.dateKey.replace(/[^0-9]/g, '')}_${g.user}_${g.oldestTs}`;
                    logGroups.push(g);
                });
            });
            logGroups.sort((a, b) => b.latestTs - a.latestTs);
            logGroups = logGroups.slice(0, 5);
            if (window.expandedDashLogGroups && window.expandedDashLogGroups.size > 0) {
                const activeIds = new Set(logGroups.map(g => g.id));
                Array.from(window.expandedDashLogGroups).forEach(id => { if (!activeIds.has(id)) window.expandedDashLogGroups.delete(id); });
            }

                const allFourSlots = (typeof PATROL_SLOTS !== 'undefined' && Array.isArray(PATROL_SLOTS) && PATROL_SLOTS.length)
                    ? PATROL_SLOTS
                    : ((typeof patrolSlots !== 'undefined' && Array.isArray(patrolSlots) && patrolSlots.length)
                        ? patrolSlots
                        : ['上午9點', '上午11點', '下午4點', '下午6點']);
                const totalStallsCount = patrolStalls.length || 105;
                const totalTempCount = tempPoints.length || 12;

                // 單次遍歷計算全部 4 個時段的巡查與溫度填寫數（取代原本單次渲染重複掃描 9 次）
                const patrolFilledBySlot = {};
                allFourSlots.forEach(s => { patrolFilledBySlot[s] = 0; });
                for (let i = 0; i < patrolStalls.length; i++) {
                    const s = patrolStalls[i];
                    const k = window.getPatrolKey ? window.getPatrolKey(s) : `${s.floor}-${s.id}`;
                    const rec = dayRecords[k];
                    if (!rec) continue;
                    for (let j = 0; j < allFourSlots.length; j++) {
                        const sl = allFourSlots[j];
                        if (rec[sl]) patrolFilledBySlot[sl]++;
                    }
                }
                const getSlotPatrolFilled = (slot) => patrolFilledBySlot[slot] || 0;

                const dayTempRecords = (typeof patrolTempRecords !== 'undefined' && patrolTempRecords[todayStr]) ? patrolTempRecords[todayStr] : {};
                const tempFilledBySlot = {};
                for (let j = 0; j < allFourSlots.length; j++) {
                    const sl = allFourSlots[j];
                    const slotTemps = dayTempRecords[sl] || {};
                    let cnt = 0;
                    for (let i = 0; i < tempPoints.length; i++) {
                        const v = slotTemps[tempPoints[i].id];
                        if (v !== undefined && v !== null && String(v).trim() !== '') cnt++;
                    }
                    tempFilledBySlot[sl] = cnt;
                }
                const getSlotTempFilled = (slot) => tempFilledBySlot[slot] || 0;

                const dashCoreSig = JSON.stringify({
                    perms,
                    todayStr,
                    curSlot,
                    patrolSlots: perms.patrol ? allFourSlots.map(s => getSlotPatrolFilled(s)) : [],
                    tempSlots: perms.patrol ? allFourSlots.map(s => getSlotTempFilled(s)) : [],
                    cr: perms.coldRoom ? `${activeCrRecords.length}_${crRemainBoxes}` : '',
                    photos: perms.gallery ? `${uploadedFirstFloorCodes.size}_${uploadedChickenCodes.size}_${amTempPhotos}_${pmTempPhotos}_${earlyCloseStallCount}_${earlyCloseCount}_${uploadedCleanCodes.size}` : '',
                    memos: perms.memo ? sortedMemos.map(m => `${m.id}_${m.date}_${m.time}_${m.title}_${m.content || ''}`) : []
                });
                const dashLogsSig = JSON.stringify(
                    logGroups.map(g => `${g.id}_${g.user}_${g.color}_${g.latestTs}_${g.items.length}_${window.expandedDashLogGroups?.has(g.id) ? 1 : 0}`)
                );
                if (window._lastDashCoreSig === dashCoreSig && window._lastDashLogsSig === dashLogsSig && container.children.length > 0) return;
                const canPatchLogsOnly = (window._lastDashCoreSig === dashCoreSig && container.children.length > 0 && !!document.getElementById('dashLogsSectionHost'));
                window._lastDashCoreSig = dashCoreSig;
                window._lastDashLogsSig = dashLogsSig;

                const allPatrolSlotsHtml = allFourSlots.map(slot => {
                    const cnt = getSlotPatrolFilled(slot);
                    const isFull = cnt >= totalStallsCount;
                    const isCur = slot === curSlot;
                    const boxCls = isFull ? 'bg-[#dff3e4] border-[#84c599] text-[#28633e]' : (isCur ? 'bg-[#fef6e4] border-[#e2b66d] text-[#8f5d14] ring-1 ring-[#e2b66d]' : 'bg-white border-[#d6dce6] text-slate-500');
                    return `
                        <div onclick="event.stopPropagation(); window.jumpToPatrolSlot('${slot}', false)" title="點擊前往「${slot}」剔檔" class="rounded-lg px-1 py-0.5 border flex flex-col items-center justify-center leading-tight cursor-pointer hover:brightness-95 active:scale-95 transition-all ${boxCls}">
                            <span class="text-[8px] font-bold tracking-tighter">${slot}${isFull ? ' ✔' : ''}</span>
                            <span class="text-[9.5px] font-mono font-black">${cnt}/${totalStallsCount}</span>
                        </div>`;
                }).join('');

                const allTempSlotsHtml = allFourSlots.map(slot => {
                    const cnt = getSlotTempFilled(slot);
                    const isFull = cnt >= totalTempCount;
                    const isCur = slot === curSlot;
                    const boxCls = isFull ? 'bg-[#dff0fb] border-[#82bce0] text-[#235c82]' : (isCur ? 'bg-[#fef6e4] border-[#e2b66d] text-[#8f5d14] ring-1 ring-[#e2b66d]' : 'bg-white border-[#d6dce6] text-slate-500');
                    return `
                        <div onclick="event.stopPropagation(); window.jumpToPatrolSlot('${slot}', true)" title="點擊前往「${slot}」溫度記錄" class="rounded-lg px-1 py-0.5 border flex flex-col items-center justify-center leading-tight cursor-pointer hover:brightness-95 active:scale-95 transition-all ${boxCls}">
                            <span class="text-[8px] font-bold tracking-tighter">${slot}${isFull ? ' ✔' : ''}</span>
                            <span class="text-[9.5px] font-mono font-black ${!isFull && isCur && cnt === 0 ? 'text-rose-600' : ''}">${cnt}/${totalTempCount}</span>
                        </div>`;
                }).join('');

                const renderCheckBadge = (cur, total, isDone, pendingCls = 'bg-slate-200/80 text-slate-700 border-transparent') => {
                    const cls = isDone
                        ? 'bg-white text-emerald-700 border-emerald-500 shadow-2xs'
                        : pendingCls;
                    return `<span class="font-mono font-black text-[10px] px-1.5 py-0.5 rounded-full border shrink-0 leading-none inline-flex items-center gap-0.5 relative z-10 ${cls}">${cur}/${total}${isDone ? ' <span>✔</span>' : ''}</span>`;
                };

                const itemBoxCls = 'doodle-tile';

                const memosListHtml = sortedMemos.length === 0 ? `
                    <div class="${itemBoxCls} py-3 text-center text-[11px] font-bold text-slate-400">
                        目前沒有待辦的備忘任務
                    </div>` : sortedMemos.map(m => {
                    const diff = (window.hkDateTimeToMs ? window.hkDateTimeToMs(m.date, m.time || '00:00') : 0) - nowMs;
                    let cdBadge = '';
                    if (diff <= 0) {
                        cdBadge = `<span data-dash-memo-dt="${m.date}T${m.time || '00:00'}" class="bg-[#fde2e7] text-[#b54761] border border-[#e39eb0] px-1.5 py-0.5 text-[9px] font-black rounded-full shrink-0 animate-pulse">已到期 / 進行中</span>`;
                    } else {
                        const d = Math.floor(diff / 86400000);
                        const h = Math.floor((diff % 86400000) / 3600000);
                        const min = Math.floor((diff % 3600000) / 60000);
                        cdBadge = `<span data-dash-memo-dt="${m.date}T${m.time || '00:00'}" class="bg-[#fef0cc] text-[#9c6b14] border border-[#e3c173] px-1.5 py-0.5 text-[9px] font-mono font-black rounded-full shrink-0">⏳ ${d > 0 ? d + '天 ' : ''}${h}h ${min}m</span>`;
                    }
                    const safeMemoId = window.jsAttr ? window.jsAttr(m.id) : m.id;
                    return `
                    <div onclick="window.openMemoEditorForEdit('${safeMemoId}')" class="${itemBoxCls} p-2 cursor-pointer hover:border-[#8bc0e0] flex items-start justify-between gap-2">
                        <div class="min-w-0 flex-1">
                            <div class="text-xs font-black text-slate-800 truncate">${window.esc ? window.esc(m.title) : m.title}</div>
                            ${m.content ? `<div class="text-[10px] text-slate-500 line-clamp-1 mt-0.5 break-words">${window.esc ? window.esc(m.content) : m.content}</div>` : ''}
                            <div class="text-[9.5px] font-mono font-bold text-[#2f8296] mt-1 flex items-center">
                                <i data-lucide="calendar" class="w-3 h-3 mr-1 text-[#5aa5b8]"></i>${window.esc ? window.esc(m.date || '') : (m.date || '')} ${window.esc ? window.esc(m.time || '') : (m.time || '')}
                            </div>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                            ${cdBadge}
                            <button type="button" onclick="window.toggleCompleteMemo?.('${safeMemoId}', event)" title="標記完成並移入歷史記錄" class="w-6 h-6 rounded-full bg-[#e6f7ef] hover:bg-[#49ad81] text-[#27825a] hover:text-white border-[1.5px] border-[#8fd3b4] hover:border-[#3c966e] shadow-[0_1.5px_0_rgba(143,211,180,0.65)] flex items-center justify-center active:scale-90 transition-all cursor-pointer shrink-0">
                                <svg class="w-3.5 h-3.5 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                            </button>
                        </div>
                    </div>`;
                }).join('');

const dashLogCols = 'grid grid-cols-[26px_30px_54px_54px_minmax(0,1fr)] items-stretch divide-x divide-slate-200/80';
                const logsListHtml = logGroups.length === 0 ? `<div class="${itemBoxCls} text-[11px] text-slate-400 text-center py-3 font-bold">尚無操作紀錄</div>` : `
                <div class="${itemBoxCls} overflow-hidden w-full">
                    <div class="${dashLogCols} text-[8.5px] font-black text-slate-500 bg-slate-100/90 border-b border-slate-200/80 select-none">
                        <span class="py-1 flex items-center justify-center">日期</span>
                        <span class="py-1 flex items-center justify-center">時間</span>
                        <span class="py-1 flex items-center justify-center">人名</span>
                        <span class="py-1 flex items-center justify-center">操作</span>
                        <span class="py-1 px-1.5 flex items-center text-left">操作內容</span>
                    </div>
                    <div class="divide-y divide-slate-200/70">
                        ${logGroups.map(group => {
                            if (group.items.length === 1) {
                                const log = group.items[0];
                                const badgeCls = window.getLogBadgeStyle ? window.getLogBadgeStyle(log.action) : '';
                                const clearAction = window.getClearLogAction ? window.getClearLogAction(log.action) : log.action;
                                const [logDate, logTime] = (window.formatLogTime ? window.formatLogTime(log.timestamp) : '').split(' ');
                                return `
                                <div class="${dashLogCols} bg-white">
                                    <span class="py-1 flex items-center justify-center font-mono text-[8px] font-bold text-slate-400 tracking-tighter">${logDate || ''}</span>
                                    <span class="py-1 flex items-center justify-center font-mono text-[8px] font-bold text-slate-600 tracking-tighter">${logTime || ''}</span>
                                    <div class="py-1 px-0.5 flex items-center justify-center min-w-0">
                                        <span class="font-black text-[9.5px] text-center truncate" style="color: ${log.color || '#38bdf8'}" title="${window.esc ? window.esc(log.user || '未知') : log.user}">${window.esc ? window.esc(log.user || '未知') : log.user}</span>
                                    </div>
                                    <div class="py-1 px-[2px] flex items-center justify-center min-w-0">
                                        <span class="w-full font-black text-[8px] px-[1px] py-0.5 rounded border text-center truncate leading-tight ${badgeCls}" title="${window.esc ? window.esc(clearAction) : clearAction}">${window.esc ? window.esc(clearAction) : clearAction}</span>
                                    </div>
<div class="py-1 px-1.5 min-w-0 flex items-center text-left text-[9.5px] leading-[1.2]">
                                        <div class="min-w-0">
                                            <span class="font-black text-[9.5px] text-slate-800">${window.esc ? window.esc(log.targetName || '無標題') : log.targetName}</span>
                                            ${log.detail ? `<span class="text-slate-500 font-medium text-[8.5px] ml-1">${window.esc ? window.esc(log.detail) : log.detail}</span>` : ''}
                                        </div>
                                    </div>
                                </div>`;
                            }

                            const isExpanded = window.expandedDashLogGroups && window.expandedDashLogGroups.has(group.id);
                            const startFull = window.formatLogTime ? window.formatLogTime(group.oldestTs) : '';
                            const endFull = window.formatLogTime ? window.formatLogTime(group.latestTs) : '';
                            const startTime = startFull.split(' ')[1] || '';
                            const endTime = endFull.split(' ')[1] || '';
                            const datePrefix = endFull.split(' ')[0] || '';
                            const timeCellHtml = (startTime === endTime)
                                ? `<span>${endTime}</span>`
                                : `<span class="block leading-tight">${startTime}</span><span class="block leading-none text-[7px] text-slate-400">~${endTime}</span>`;
                            const previewActions = Array.from(new Set(group.items.map(it => window.getClearLogAction ? window.getClearLogAction(it.action) : (it.action || '')))).slice(0, 2).join('、');

const detailsHtml = group.items.map((log, idx) => {
                                const badgeCls = window.getLogBadgeStyle ? window.getLogBadgeStyle(log.action) : '';
                                const clearAction = window.getClearLogAction ? window.getClearLogAction(log.action) : log.action;
                                const [, tPart] = (window.formatLogTime ? window.formatLogTime(log.timestamp) : '').split(' ');
                                const branchChar = idx === group.items.length - 1 ? '└' : '├';
                                return `
                                <div class="${dashLogCols} bg-slate-100/90">
                                    <span class="py-0.5 flex items-center justify-center font-mono text-[9.5px] font-black text-blue-400 leading-none select-none">${branchChar}</span>
                                    <span class="py-0.5 flex items-center justify-center font-mono text-[8px] font-bold text-slate-600 tracking-tighter">${tPart || ''}</span>
                                    <div class="py-0.5 px-0.5 flex items-center justify-center min-w-0">
                                        <span class="font-bold text-[9px] text-center truncate opacity-60" style="color: ${group.color || '#38bdf8'}">${window.esc ? window.esc(group.user || '未知') : group.user}</span>
                                    </div>
                                    <div class="py-0.5 px-[2px] flex items-center justify-center min-w-0">
                                        <span class="w-full font-bold text-[8px] px-[1px] py-[1px] rounded border text-center truncate leading-none ${badgeCls}" title="${window.esc ? window.esc(clearAction) : clearAction}">${window.esc ? window.esc(clearAction) : clearAction}</span>
                                    </div>
<div class="py-0.5 px-1.5 min-w-0 flex items-center text-left text-[9px] leading-[1.15]">
                                        <span class="font-black text-slate-800">${window.esc ? window.esc(log.targetName || '無標題') : log.targetName}</span>
                                        ${log.detail ? `<span class="text-slate-500 font-medium text-[8.5px] ml-1">${window.esc ? window.esc(log.detail) : log.detail}</span>` : ''}
                                    </div>
                                </div>`;
                            }).join('');

                            return `
                            <div class="${isExpanded ? 'bg-blue-50/40 border-l-[3px] border-l-blue-500' : 'bg-white'}">
                                <div onclick="window.toggleDashLogGroup('${window.jsAttr ? window.jsAttr(group.id) : group.id}', event)" class="${dashLogCols} cursor-pointer transition-colors select-none ${isExpanded ? 'bg-blue-100/80 hover:bg-blue-100' : 'hover:bg-slate-50 active:bg-slate-100/70'}">
                                    <span class="py-1 flex items-center justify-center font-mono text-[8px] font-bold ${isExpanded ? 'text-blue-700' : 'text-slate-400'} tracking-tighter">${datePrefix}</span>
                                    <span class="py-1 flex flex-col items-center justify-center font-mono text-[8px] font-bold ${isExpanded ? 'text-blue-900' : 'text-slate-600'} tracking-tighter">${timeCellHtml}</span>
                                    <div class="py-1 px-0.5 flex items-center justify-center min-w-0">
                                        <span class="font-black text-[9.5px] text-center truncate" style="color: ${group.color || '#38bdf8'}" title="${window.esc ? window.esc(group.user || '未知') : group.user}">${window.esc ? window.esc(group.user || '未知') : group.user}</span>
                                    </div>
                                    <div class="py-1 px-[2px] flex items-center justify-center min-w-0">
                                        <span class="w-full text-[8px] font-black px-[1px] py-0.5 rounded border text-center truncate leading-tight ${isExpanded ? 'bg-blue-600 text-white border-blue-600 shadow-2xs' : 'bg-[#e8f2fc] text-[#3b6ea5] border-[#b4d0ee]'}">合併${group.items.length}筆</span>
                                    </div>
                                    <div class="py-1 px-1.5 min-w-0 flex items-center justify-between gap-1">
                                        <span class="text-[9px] font-bold ${isExpanded ? 'text-blue-900' : 'text-slate-500'} truncate min-w-0 flex-1">${window.esc ? window.esc(previewActions || '點擊查看明細') : previewActions}</span>
                                        <span class="inline-flex items-center text-[9px] font-black shrink-0 whitespace-nowrap ${isExpanded ? 'bg-blue-600 text-white px-1.5 py-0.5 rounded-md shadow-2xs' : 'text-[#5f598f]'}">
                                            <span>${isExpanded ? '收合' : '展開'}</span>
                                            <i data-lucide="${isExpanded ? 'chevron-up' : 'chevron-down'}" class="w-3 h-3"></i>
                                        </span>
                                    </div>
                                </div>
                                ${isExpanded ? `<div class="border-t border-blue-200 divide-y divide-slate-200/90">${detailsHtml}</div>` : ''}
                            </div>`;
                        }).join('')}
                    </div>
                </div>`;

                if (canPatchLogsOnly) {
                    const logsHost = document.getElementById('dashLogsSectionHost');
                    if (logsHost) {
                        logsHost.innerHTML = logsListHtml;
                        if (window.lucide) lucide.createIcons({ root: logsHost });
                        return;
                    }
                }

                const { pawBlue: svgPawBlue, pawPink: svgPawPink, flowerOrange: svgFlowerOrange, sparkles: svgSparkles, catWhiskers: svgCatWhiskers, footerDoodle: svgFooterDoodle, wmClipboard: svgWmClipboard, wmSnowflake: svgWmSnowflake } = DASH_SVGS;








                    const makeShopIcon = (ok) => `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="${ok ? '#388552' : '#746ea1'}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 9.5 L5.2 4.5 H18.8 L20.5 9.5 Z" fill="${ok ? '#cdebd7' : '#e6e2f5'}"/><path d="M3.5 9.5 C3.5 11.2 6.3 11.2 6.3 9.5 C6.3 11.2 9.1 11.2 9.1 9.5 C9.1 11.2 12 11.2 12 9.5 C12 11.2 14.9 11.2 14.9 9.5 C14.9 11.2 17.7 11.2 17.7 9.5 C17.7 11.2 20.5 11.2 20.5 9.5"/><path d="M5.5 11.2 V19.5 H18.5 V11.2" fill="#ffffff"/><rect x="9.5" y="14.2" width="5" height="5.3" rx="1" fill="${ok ? '#f7e2a0' : '#f2dfca'}"/></svg>`;
                    const makeLeafIcon = (ok) => `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="${ok ? '#388552' : '#746ea1'}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19 C5 10.5 11.5 5 19.5 4.8 C19.3 12.8 14 19 5 19 Z" fill="${ok ? '#cbead5' : '#e6e2f5'}"/><path d="M5 19 Q 11 13.5 15.5 9"/></svg>`;
                    const makeThermoMini = (ok) => `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="${ok ? '#388552' : '#c77234'}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 14.2 V5.5 A2.5 2.5 0 0 0 9.5 5.5 V14.2 A4.2 4.2 0 1 0 14.5 14.2 Z" fill="#ffffff"/><circle cx="12" cy="17.2" r="2.2" fill="${ok ? '#68bf84' : '#f29e6d'}" stroke="none"/><path d="M12 10.5 V16.5" stroke="${ok ? '#388552' : '#d96b38'}" stroke-width="2"/></svg>`;
                    const makeCleanSparkle = (ok) => `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="${ok ? '#388552' : '#2f8296'}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3.5 L11.6 8.4 L16.5 10 L11.6 11.6 L10 16.5 L8.4 11.6 L3.5 10 L8.4 8.4 Z" fill="${ok ? '#f7e2a0' : '#d4f0f5'}"/><path d="M18.5 13.5 L19.3 16 L21.8 16.8 L19.3 17.6 L18.5 20.1 L17.7 17.6 L15.2 16.8 L17.7 16 Z" fill="${ok ? '#cbead5' : '#fae1c3'}"/></svg>`;


                    const svgWmThermo = (strokeCol, bulbCol, sizeCls = 'w-11 h-11') => `<svg class="${sizeCls} doodle-wm" viewBox="0 0 48 48" fill="none" stroke="${strokeCol}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M29 28.5 V11 A5 5 0 0 0 19 11 V28.5 A8.5 8.5 0 1 0 29 28.5 Z" fill="#ffffff"/><circle cx="24" cy="34.5" r="4.6" fill="${bulbCol}" stroke="none"/><path d="M24 20 V33" stroke="${bulbCol}" stroke-width="3.2"/><path d="M31 14 H34 M31 19 H33.5 M31 24 H34" stroke-width="2"/></svg>`;


                    let dashSecNo = 0;
                    const dashSectionsHtml = [];

                    if (perms.patrol || perms.coldRoom) {
                        dashSecNo++;
                        const sec1Title = (perms.patrol && perms.coldRoom) ? '巡查與雪房！' : (perms.patrol ? '今日巡查！' : '雪房存放！');
                        const sec1Cols = (perms.patrol && perms.coldRoom) ? 'grid-cols-3' : (perms.patrol ? 'grid-cols-2' : 'grid-cols-1');
                        dashSectionsHtml.push(`
                            <section class="space-y-1.5">
                                <div class="flex items-center justify-between">
                                    <div class="flex items-center gap-1.5">
                                        <span class="doodle-num doodle-num-1">${dashSecNo}</span>
                                        <h3 class="text-[13px] font-black doodle-heading-1 leading-tight">${sec1Title}</h3>
                                        ${svgPawBlue}
                                    </div>
                                    <div class="flex items-center gap-1.5 pr-0.5">
                                        ${svgFlowerOrange}
                                    </div>
                                </div>
                                <div class="grid ${sec1Cols} gap-1.5">
                                    ${perms.patrol ? `
                                    <div onclick="window.switchTab('patrol')" class="doodle-tile doodle-tile-mint p-2 flex flex-col justify-between cursor-pointer relative overflow-hidden">
                                        ${svgWmClipboard}
                                        <div class="flex items-center justify-between w-full mb-1 relative z-10">
                                            <span class="text-[10.5px] font-black text-[#2e6b43]">剔檔進度</span>
                                            ${patrolPct >= 100 ? '<span class="text-[8.5px] font-black px-1.5 py-0.5 rounded-full bg-[#4ea86d] text-white leading-none">完成✔</span>' : `<span class="text-[9px] font-mono font-black text-[#2e6b43] bg-white px-1.5 py-0.5 rounded-full border border-[#9fd4b0] leading-none">${patrolPct}%</span>`}
                                        </div>
                                        <div class="grid grid-cols-2 gap-1 w-full relative z-10">${allPatrolSlotsHtml}</div>
                                    </div>
                                    <div onclick="window.jumpToPatrolSlot('${curSlot}', true)" class="doodle-tile doodle-tile-sky p-2 flex flex-col justify-between cursor-pointer relative overflow-hidden">
                                        ${svgWmThermo('#4d93c4', '#72b6e3', 'w-12 h-12')}
                                        <div class="flex items-center justify-between w-full mb-1 relative z-10">
                                            <span class="text-[10.5px] font-black text-[#2b658c]">溫度記錄</span>
                                            <span class="text-[8.5px] font-black px-1.5 py-0.5 rounded-full leading-none ${tempFilled === totalTempCount ? 'bg-[#4ea86d] text-white' : 'bg-white text-[#c4526d] border border-[#e3a2b3]'}">${tempFilled === totalTempCount ? '完成✔' : `差${totalTempCount - tempFilled}`}</span>
                                        </div>
                                        <div class="grid grid-cols-2 gap-1 w-full relative z-10">${allTempSlotsHtml}</div>
                                    </div>` : ''}
                                    ${perms.coldRoom ? `
                                    <div onclick="window.switchTab('coldRoom')" class="doodle-tile doodle-tile-cyan p-2 flex flex-col items-center justify-center cursor-pointer text-center relative overflow-hidden">
                                        ${svgWmSnowflake}
                                        <span class="text-[10.5px] font-black text-[#257282] mb-0.5 relative z-10">雪房存放</span>
                                        <div class="text-base font-black text-[#1d5663] leading-none my-0.5 relative z-10">${crRemainBoxes} <span class="text-[10px] font-bold text-[#3f8a99]">箱</span></div>
                                        <span class="mt-1 px-2 py-0.5 bg-white/95 text-[9px] font-black text-[#257282] rounded-full border border-[#8bd0dc] leading-none relative z-10">${activeCrRecords.length} 批存放</span>
                                    </div>` : ''}
                                </div>
                            </section>`);
                    }

                    if (perms.gallery) {
                        dashSecNo++;
                        dashSectionsHtml.push(`
                            <section class="space-y-1.5">
                                <div class="flex items-center justify-between gap-2">
                                    <div class="flex items-center gap-1.5">
                                        <span class="doodle-num doodle-num-2">${dashSecNo}</span>
                                        <h3 class="text-[13px] font-black doodle-heading-2 leading-tight">圖庫相片核對！</h3>
                                        ${svgPawPink}
                                    </div>
                                    <button type="button" onclick="window.switchTab('gallery')" class="doodle-pill-btn px-2.5 py-0.5 text-[10.5px] text-[#b8682d] border-[#dea872] shrink-0">前往圖庫 ▸</button>
                                </div>
                                <div class="space-y-1.5 text-xs">
                                    <div class="grid grid-cols-2 gap-1.5">
                                        <div onclick="window.jumpToGalleryCategory('營業相')" class="doodle-tile ${businessReady ? 'doodle-tile-mint' : 'doodle-tile-lavender'} p-2 flex flex-col justify-between cursor-pointer" title="點擊前往圖庫「營業相」分類">
                                            <div class="flex items-center justify-between gap-1 mb-1">
                                                <span class="font-black text-slate-800 text-[10.5px] flex items-center gap-1 truncate">
                                                    ${makeShopIcon(businessReady)}
                                                    <span class="truncate">營業相(一樓)</span>
                                                </span>
                                                ${renderCheckBadge(uploadedFirstFloorCodes.size, STANDARD_FIRST_FLOOR_STALLS.length, businessReady, 'bg-white text-[#5f598f] border-[#b5aed8]')}
                                            </div>
                                            ${!businessReady ? `<div class="text-[9.5px] text-[#c4526d] font-bold truncate" title="缺號: ${missingBusinessStalls.join(', ')}">缺: <span class="font-mono">${missingBusinessStalls.join(', ')}</span></div>` : `<div class="text-[9.5px] text-[#2e6b43] font-bold truncate">已全部拍攝齊全！</div>`}
                                        </div>
                                        <div onclick="window.jumpToGalleryCategory('營業相', 'J-')" class="doodle-tile ${chickenReady ? 'doodle-tile-mint' : 'doodle-tile-lavender'} p-2 flex flex-col justify-between cursor-pointer" title="點擊前往圖庫檢視雞檔營業相">
                                            <div class="flex items-center justify-between gap-1 mb-1">
                                                <span class="font-black text-slate-800 text-[10.5px] flex items-center gap-1 truncate">
                                                    ${makeLeafIcon(chickenReady)}
                                                    <span class="truncate">開工-雞相</span>
                                                </span>
                                                ${renderCheckBadge(uploadedChickenCodes.size, STANDARD_CHICKEN_STALLS.length, chickenReady, 'bg-white text-[#5f598f] border-[#b5aed8]')}
                                            </div>
                                            ${!chickenReady ? `<div class="text-[9.5px] text-[#c4526d] font-bold truncate" title="缺號: ${missingChickenStalls.join(', ')}">缺: <span class="font-mono">${missingChickenStalls.join(', ')}</span></div>` : `<div class="text-[9.5px] text-[#2e6b43] font-bold truncate">已全部拍攝齊全！</div>`}
                                        </div>
                                    </div>
                                    <div class="grid grid-cols-2 gap-1.5">
                                        <div onclick="window.jumpToGalleryCategory('測溫相')" class="doodle-tile ${amTempPhotos >= 6 ? 'doodle-tile-mint' : 'doodle-tile-peach'} p-2 flex flex-col justify-between relative overflow-hidden cursor-pointer" title="點擊前往圖庫「測溫相」分類">
                                            ${svgWmThermo(amTempPhotos >= 6 ? '#4c9967' : '#d6894b', amTempPhotos >= 6 ? '#6fc78d' : '#f2a66d', 'w-10 h-10')}
                                            <div class="flex items-center justify-between gap-1 mb-1 relative z-10">
                                                <span class="font-black text-slate-800 text-[10.5px] flex items-center gap-1 truncate">
                                                    ${makeThermoMini(amTempPhotos >= 6)}
                                                    <span class="truncate">上午測溫</span>
                                                </span>
                                                ${renderCheckBadge(amTempPhotos, 6, amTempPhotos >= 6, 'bg-white text-[#b8682d] border-[#e6b889]')}
                                            </div>
                                            <div class="text-[9.5px] font-bold truncate relative z-10 ${amTempPhotos >= 6 ? 'text-[#2e6b43]' : 'text-[#b8682d]'}">${amTempPhotos >= 6 ? '已達標（最少 6 張）' : '未達標（最少 6 張）'}</div>
                                        </div>
                                        <div onclick="window.jumpToGalleryCategory('測溫相')" class="doodle-tile ${pmTempPhotos >= 6 ? 'doodle-tile-mint' : 'doodle-tile-peach'} p-2 flex flex-col justify-between relative overflow-hidden cursor-pointer" title="點擊前往圖庫「測溫相」分類">
                                            ${svgWmThermo(pmTempPhotos >= 6 ? '#4c9967' : '#d6894b', pmTempPhotos >= 6 ? '#6fc78d' : '#f2a66d', 'w-10 h-10')}
                                            <div class="flex items-center justify-between gap-1 mb-1 relative z-10">
                                                <span class="font-black text-slate-800 text-[10.5px] flex items-center gap-1 truncate">
                                                    ${makeThermoMini(pmTempPhotos >= 6)}
                                                    <span class="truncate">下午測溫</span>
                                                </span>
                                                ${renderCheckBadge(pmTempPhotos, 6, pmTempPhotos >= 6, 'bg-white text-[#b8682d] border-[#e6b889]')}
                                            </div>
                                            <div class="text-[9.5px] font-bold truncate relative z-10 ${pmTempPhotos >= 6 ? 'text-[#2e6b43]' : 'text-[#b8682d]'}">${pmTempPhotos >= 6 ? '已達標（最少 6 張）' : '未達標（最少 6 張）'}</div>
                                        </div>
                                    </div>
                                    <div class="grid grid-cols-2 gap-1.5">
                                        <div onclick="window.jumpToGalleryCategory('提早收工')" class="doodle-tile p-2 flex items-center justify-between cursor-pointer" title="點擊前往圖庫「提早收工」分類">
                                            <span class="text-slate-700 font-black text-[10.5px]">提早收工</span>
                                            <span class="font-mono font-black text-[#b8682d] bg-[#fef5ea] border border-[#e6b889] px-2 py-0.5 rounded-full text-[10px] leading-none">${earlyCloseStallCount} 檔${earlyCloseCount > earlyCloseStallCount ? ` / ${earlyCloseCount} 張` : ''}</span>
                                        </div>
                                        <div onclick="window.jumpToGalleryCategory('清潔')" class="doodle-tile ${cleanReady ? 'doodle-tile-mint' : 'doodle-tile-cyan'} p-2 flex flex-col justify-between cursor-pointer" title="點擊前往圖庫「清潔」分類">
                                            <div class="flex items-center justify-between gap-1 mb-1">
                                                <span class="text-slate-800 font-black text-[10.5px] flex items-center gap-1 truncate">
                                                    ${makeCleanSparkle(cleanReady)}
                                                    <span class="truncate">清潔相</span>
                                                </span>
                                                ${renderCheckBadge(uploadedCleanCodes.size, STANDARD_CLEAN_STALLS.length, cleanReady, 'bg-white text-[#257282] border-[#7ccbd8]')}
                                            </div>
                                            ${!cleanReady && missingCleanStalls.length > 0 ? `<div class="text-[9.5px] text-[#c4526d] font-bold truncate" title="缺號: ${missingCleanStalls.join(', ')}">未齊: <span class="font-mono">${missingCleanStalls.join(', ')}</span></div>` : `<div class="text-[9.5px] text-[#2e6b43] font-bold truncate">${STANDARD_CLEAN_STALLS.length} 檔已全部拍齊！</div>`}
                                        </div>
                                    </div>
                                </div>
                            </section>`);
                    }

                    if (perms.memo) {
                        dashSecNo++;
                        dashSectionsHtml.push(`
                            <section class="space-y-1.5">
                                <div class="flex items-center justify-between gap-2">
                                    <div class="flex items-center gap-1.5">
                                        <span class="doodle-num doodle-num-3">${dashSecNo}</span>
                                        <h3 class="text-[13px] font-black doodle-heading-3 leading-tight">任務備忘錄 (${sortedMemos.length})</h3>
                                        ${svgSparkles}
                                    </div>
                                    <div class="flex items-center gap-1 shrink-0">
                                        <button type="button" onclick="window.openMemoEditor()" class="doodle-pill-btn px-2 py-0.5 text-[10px] text-[#2b7b8e] border-[#7ebdcc] flex items-center gap-0.5"><i data-lucide="plus" class="w-3 h-3"></i>新增</button>
                                        <button type="button" onclick="window.switchTab('memo')" class="doodle-pill-btn px-2 py-0.5 text-[10px]">管理</button>
                                    </div>
                                </div>
                                <div class="space-y-1.5">${memosListHtml}</div>
                            </section>`);
                    }

                    if (perms.logs) {
                        dashSecNo++;
                        dashSectionsHtml.push(`
                            <section class="space-y-1.5">
                                <div class="flex items-center justify-between gap-2">
                                    <div class="flex items-center gap-1.5">
                                        <span class="doodle-num doodle-num-4">${dashSecNo}</span>
                                        <h3 class="text-[13px] font-black doodle-heading-4 leading-tight">最近操作日誌</h3>
                                        ${svgCatWhiskers}
                                    </div>
                                    <button type="button" onclick="window.openLogsModal()" class="doodle-pill-btn px-2.5 py-0.5 text-[10px] text-[#b54761] border-[#df91a4] shrink-0">完整日誌 ▸</button>
                                </div>
                                <div id="dashLogsSectionHost" class="space-y-1.5">${logsListHtml}</div>
                            </section>`);
                    }

                    const nextDashHtml = `
                    <div class="pb-6">
                        <div class="doodle-card-frame p-2.5">
                            ${dashSectionsHtml.length ? dashSectionsHtml.join('<hr class="doodle-dot-divider">') : '<div class="py-8 text-center text-xs font-bold text-slate-400">目前帳號未開啟任何主頁總覽區塊</div>'}
                            <div class="pt-2 flex items-center justify-center gap-2.5">
                                ${svgPawPink}
                                ${svgFooterDoodle}
                                ${svgSparkles}
                            </div>
                        </div>
                    </div>`;

                if (container._renderSig !== nextDashHtml) {
                    container._renderSig = nextDashHtml;
                    container.innerHTML = nextDashHtml;
                    if (window.lucide) lucide.createIcons({ root: container });
                }
            } catch (err) {
                console.error("儀表板渲染出錯 (已攔截防止空白):", err);
            }
        };

