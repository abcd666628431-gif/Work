        const SMART_STATION_META = {
            pt_8: { short: '男廁', grid: '男廁', full: '花園仔(男廁)', bg: 'bg-blue-200', border: 'border-blue-500', text: 'text-blue-950', dot: '#2563eb', bar: '#3b82f6', pillCss: 'background:#bfdbfe;border-color:#60a5fa;color:#1e3a8a;', cellCss: 'background:#bfdbfe;color:#1e3a8a;' },
            pt_9: { short: '女廁+傷健', grid: '女廁', full: '花園仔(女廁)+(傷健)', bg: 'bg-pink-200', border: 'border-pink-500', text: 'text-pink-950', dot: '#db2777', bar: '#ec4899', pillCss: 'background:#fbcfe8;border-color:#f472b6;color:#831843;', cellCss: 'background:#fbcfe8;color:#831843;' },
            pt_3: { short: '花園仔', grid: '花園', full: '花園仔', bg: 'bg-orange-200', border: 'border-orange-500', text: 'text-orange-950', dot: '#ea580c', bar: '#f97316', pillCss: 'background:#fed7aa;border-color:#fb923c;color:#7c2d12;', cellCss: 'background:#fed7aa;color:#7c2d12;' },
            pt_4: { short: '魚檔', grid: '魚檔', full: '魚檔', bg: 'bg-cyan-200', border: 'border-cyan-500', text: 'text-cyan-950', dot: '#0891b2', bar: '#06b6d4', pillCss: 'background:#a5f3fc;border-color:#22d3ee;color:#164e63;', cellCss: 'background:#a5f3fc;color:#164e63;' },
            pt_5: { short: '整體巡邏', grid: '巡邏', full: '整體巡邏', bg: 'bg-fuchsia-200', border: 'border-fuchsia-500', text: 'text-fuchsia-950', dot: '#c026d3', bar: '#d946ef', pillCss: 'background:#f5d0fe;border-color:#e879f9;color:#701a75;', cellCss: 'background:#f5d0fe;color:#701a75;' },
            pt_1: { short: '客服室', grid: '客服', full: '客服室 / 一樓', bg: 'bg-violet-200', border: 'border-violet-500', text: 'text-violet-950', dot: '#7c3aed', bar: '#8b5cf6', pillCss: 'background:#ddd6fe;border-color:#a78bfa;color:#4c1d95;', cellCss: 'background:#ddd6fe;color:#4c1d95;' },
            pt_2: { short: '一樓大清', grid: '一大', full: '一樓大清點', bg: 'bg-amber-200', border: 'border-amber-500', text: 'text-amber-950', dot: '#d97706', bar: '#f59e0b', pillCss: 'background:#fde68a;border-color:#fbbf24;color:#78350f;', cellCss: 'background:#fde68a;color:#78350f;' },
            pt_6: { short: '地面大清', grid: '地大', full: '地面層大清點 / 機動', bg: 'bg-yellow-200', border: 'border-yellow-500', text: 'text-yellow-950', dot: '#ca8a04', bar: '#eab308', pillCss: 'background:#fef08a;border-color:#eab308;color:#713f12;', cellCss: 'background:#fef08a;color:#713f12;' },
            pt_10: { short: '活動', grid: '活動', full: '活動', bg: 'bg-rose-200', border: 'border-rose-500', text: 'text-rose-950', dot: '#e11d48', bar: '#f43f5e', pillCss: 'background:#fecdd3;border-color:#f43f5e;color:#881337;', cellCss: 'background:#fecdd3;color:#881337;' },
            pt_7: { short: '休息', grid: '休', full: '休息中', bg: 'bg-emerald-300', border: 'border-emerald-600', text: 'text-emerald-950', dot: '#16a34a', bar: '#22c55e', pillCss: 'background:#86efac;border-color:#22c55e;color:#14532d;', cellCss: 'background:#86efac;color:#14532d;' }
        };

        const getSmartStationLabel = (locId, isClean) => {
            if (locId === 'pt_1') return isClean ? '一樓+廁所' : '客服室';
            if (locId === 'pt_6') return isClean ? '機動' : '地面大清';
            if (locId === 'pt_7') return '休息';
            return SMART_STATION_META[locId]?.short || mapData?.points?.[locId]?.name || locId;
        };

        const getSmartCellShortLabel = (locId, isClean) => {
            if (locId === 'pt_1') return isClean ? '一樓' : '客服';
            if (locId === 'pt_6') return isClean ? '機動' : '地大';
            if (locId === 'pt_7') return '休';
            return SMART_STATION_META[locId]?.grid || getSmartStationLabel(locId, isClean).slice(0, 2);
        };

        const getSmartStationOrder = (isClean) => isClean
            ? ['pt_8', 'pt_9', 'pt_3', 'pt_4', 'pt_1', 'pt_6', 'pt_7']
            : ['pt_3', 'pt_4', 'pt_5', 'pt_1', 'pt_2', 'pt_6', 'pt_7'];

        const getSmartPeriodKey = (startMins) => {
            if (startMins < 780) return 'morning';    // < 13:00
            if (startMins < 1140) return 'afternoon'; // 13:00 - 19:00
            return 'evening';                         // >= 19:00
        };

        const SMART_PERIOD_LABELS = {
            morning: { short: '早', label: '早段 (<13:00)', icon: '🌅' },
            afternoon: { short: '午', label: '午段 (13-19)', icon: '☀️' },
            evening: { short: '晚', label: '晚段 (19-22)', icon: '🌙' }
        };

        const smartToMins = (t) => {
            const cleanT = String(t || '00:00').replace(/[^\d:：]/g, '').replace(/：/g, ':');
            const [h, m] = cleanT.split(':').map(Number);
            return (h || 0) * 60 + (m || 0);
        };

        const smartMinsToStr = (mins) => `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;

        const smartIsGenderAllowed = (memberName, locId, isClean) => {
            if (!isClean) return true;
            const g = (window.getMemberProfile ? window.getMemberProfile(memberName)?.gender : '女') || '女';
            if (locId === 'pt_8') return g === '男';
            if (locId === 'pt_9' || locId === 'pt_1') return g === '女';
            return true;
        };

        const createDefaultLearningModel = () => ({
            version: 1,
            updatedAt: 0,
            settings: {
                enabled: true,
                weight: 0.65,
                decayHalfLifeDays: 21,
                autoLearnOnSave: true
            },
            roles: {
                cs: { learnedDates: {}, members: {} },
                clean: { learnedDates: {}, members: {} }
            }
        });

        window.schedLearningModel = (() => {
            const saved = getLocal('work_cache_schedule_learning_model', null);
            const base = createDefaultLearningModel();
            if (!saved || typeof saved !== 'object') return base;
            return {
                ...base,
                ...saved,
                settings: { ...base.settings, ...(saved.settings || {}) },
                roles: {
                    cs: { learnedDates: {}, members: {}, ...(saved.roles?.cs || {}) },
                    clean: { learnedDates: {}, members: {}, ...(saved.roles?.clean || {}) }
                }
            };
        })();

        // Fail-Closed 智慧排班權限與固定保護人員守衛
        const _smartCanView = (roleKey = null) => {
            const rk = roleKey || (window.currentMapRole === 'clean' ? 'clean' : 'cs');
            if (typeof window.canCurrentUserViewScheduleRole === 'function') {
                return window.canCurrentUserViewScheduleRole(rk);
            }
            if (window.isAdminUnlocked?.()) return true;
            const eff = typeof window.getEffectiveTabVisibilityForCurrentUser === 'function'
                ? window.getEffectiveTabVisibilityForCurrentUser()
                : null;
            if (!eff || eff.map !== true) return false;
            return rk === 'cs' ? (window.canCurrentUserViewCsMap?.() === true) : true;
        };

        const _smartCanEdit = (roleKey = null) => {
            const rk = roleKey || (window.currentMapRole === 'clean' ? 'clean' : 'cs');
            if (typeof window.canCurrentUserEditScheduleRole === 'function') {
                return window.canCurrentUserEditScheduleRole(rk);
            }
            return _smartCanView(rk);
        };

        const _smartCanManagePrefs = () => !!(window.isAdminUnlocked?.() || window.canCurrentUserEditMembers?.());

        const _smartIsFixedBlocked = (canon, isClean) => {
            if (isClean || !canon) return false;
            if (window.isAdminUnlocked?.()) return false;
            return !!window.SmartSched?.isProtectedFixedCsMember?.(canon);
        };

        const _LEARNING_SETTING_KEYS = new Set(['enabled', 'weight', 'decayHalfLifeDays', 'usePeriodAffinity', 'respectManualCorrections']);
        try { localStorage.removeItem('work_cache_pref_sync_backup'); } catch (_) {}

        window._smartLastAiDraft = window._smartLastAiDraft || { cs: {}, clean: {} };
        window._smartAiReasons = window._smartAiReasons || { cs: {}, clean: {} };

        window.SchedLearning = {
            _memPrefSyncBackup: {},

            init() {
                if (_smartCanView('cs')) this.rebuildFromMultiDay('cs', { persist: false, silent: true });
                if (_smartCanView('clean')) this.rebuildFromMultiDay('clean', { persist: false, silent: true });
            },

            saveModel(syncCloud = true) {
                if (syncCloud && !_smartCanManagePrefs()) {
                    window.showToast?.('🔒 儲存排班學習模型僅限授權主管或管理員', true);
                    return false;
                }
                window.schedLearningModel.updatedAt = Date.now();
                safeSetLocal('work_cache_schedule_learning_model', window.schedLearningModel);
                if (syncCloud && currentUser && db) {
                    syncConfig('schedule_learning_model', { model: window.schedLearningModel }, false);
                }
                return true;
            },

            rebuildFromMultiDay(roleKey, opts = {}) {
                const { persist = false, silent = true } = opts;
                if (!_smartCanView(roleKey)) return;
                if (persist && !_smartCanManagePrefs()) {
                    if (!silent) window.showToast?.('🔒 重建並同步學習模型僅限授權主管或管理員', true);
                    return;
                }
                const isClean = roleKey === 'clean';
                const multiStore = (isClean ? cleanMultiDaySchedules : csMultiDaySchedules) || {};
                const settings = window.schedLearningModel.settings || createDefaultLearningModel().settings;
                const halfLife = Math.max(7, Number(settings.decayHalfLifeDays) || 21);

                const prevRole = window.schedLearningModel.roles[roleKey] || { learnedDates: {}, members: {} };
                const prevMembers = prevRole.members || {};

                const realTodayStr = (typeof window.getTodayDateStr === 'function' ? window.getTodayDateStr() : getNowInputStrs().date);
                const todayMs = Date.UTC(
                    ...realTodayStr.split('-').map((v, idx) => idx === 1 ? Number(v) - 1 : Number(v))
                );

                const nextMembers = {};
                const learnedDates = {};
                const dateKeys = Object.keys(multiStore).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();

                const ensureMemberBucket = (canon) => {
                    if (!nextMembers[canon]) {
                        const prevCorr = prevMembers[canon]?.manualCorrections || {};
                        nextMembers[canon] = {
                            totalMins: 0,
                            rawDays: 0,
                            lastSeenDate: '',
                            stations: {},
                            periods: {
                                morning: { total: 0, stations: {} },
                                afternoon: { total: 0, stations: {} },
                                evening: { total: 0, stations: {} }
                            },
                            restHours: {},
                            manualCorrections: { ...prevCorr }
                        };
                    }
                    return nextMembers[canon];
                };

                dateKeys.forEach(dStr => {
                    const list = Array.isArray(multiStore[dStr]) ? multiStore[dStr] : [];
                    if (!list.length) return;

                    const parts = dStr.split('-').map(Number);
                    const dMs = Date.UTC(parts[0], parts[1] - 1, parts[2]);
                    if (dMs > todayMs) return;
                    const ageDays = Math.max(0, (todayMs - dMs) / 86400000);
                    const decay = Math.pow(0.5, ageDays / halfLife);
                    if (decay < 0.04) return;

                    const seenOnDate = new Set();
                    let validSlots = 0;

                    list.forEach(item => {
                        if (!item || !item.name || !item.locationId || !item.start || !item.end) return;
                        const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(item.name) : String(item.name).trim();
                        if (!canon || canon === '休') return;
                        const sM = smartToMins(item.start);
                        const eM = smartToMins(item.end);
                        if (eM <= sM) return;

                        const bucket = ensureMemberBucket(canon);
                        seenOnDate.add(canon);
                        validSlots++;

                        if (item.locationId === 'pt_7') {
                            const rKey = smartMinsToStr(Math.floor(sM / 30) * 30);
                            bucket.restHours[rKey] = Number(((bucket.restHours[rKey] || 0) + decay).toFixed(3));
                            return;
                        }

                        const locId = item.locationId;
                        const durMins = eM - sM;
                        const weightedMins = durMins * decay;
                        bucket.totalMins += weightedMins;
                        bucket.stations[locId] = (bucket.stations[locId] || 0) + weightedMins;

                        const periodSlices = [
                            ['morning', 0, 780],
                            ['afternoon', 780, 1140],
                            ['evening', 1140, 1440]
                        ];
                        periodSlices.forEach(([pKey, pS, pE]) => {
                            const ov = Math.max(0, Math.min(eM, pE) - Math.max(sM, pS));
                            if (ov > 0) {
                                const wOv = ov * decay;
                                bucket.periods[pKey].total += wOv;
                                bucket.periods[pKey].stations[locId] = (bucket.periods[pKey].stations[locId] || 0) + wOv;
                            }
                        });
                    });

                    if (validSlots > 0) {
                        learnedDates[dStr] = Date.now();
                        seenOnDate.forEach(canon => {
                            const b = nextMembers[canon];
                            b.rawDays += 1;
                            if (!b.lastSeenDate || dStr > b.lastSeenDate) b.lastSeenDate = dStr;
                        });
                    }
                });

                Object.keys(prevMembers).forEach(canon => {
                    const mc = prevMembers[canon]?.manualCorrections;
                    if (!nextMembers[canon] && mc && Object.keys(mc).length > 0) {
                        ensureMemberBucket(canon);
                    }
                });

                Object.values(nextMembers).forEach(b => {
                    b.totalMins = Math.round(b.totalMins * 10) / 10;
                    Object.keys(b.stations).forEach(k => { b.stations[k] = Math.round(b.stations[k] * 10) / 10; });
                    ['morning', 'afternoon', 'evening'].forEach(pKey => {
                        b.periods[pKey].total = Math.round(b.periods[pKey].total * 10) / 10;
                        Object.keys(b.periods[pKey].stations).forEach(k => {
                            b.periods[pKey].stations[k] = Math.round(b.periods[pKey].stations[k] * 10) / 10;
                        });
                    });
                });

                window.schedLearningModel.roles[roleKey] = {
                    learnedDates,
                    members: nextMembers
                };

                if (persist) this.saveModel(true);
                if (!silent) {
                    const dayCnt = Object.keys(learnedDates).length;
                    const memCnt = Object.keys(nextMembers).length;
                    window.showToast(`🧠 已完成${isClean ? '清潔' : '客服'}歷史班表掃描：共學習 ${dayCnt} 天、${memCnt} 位成員習慣`);
                }
                return { dayCount: Object.keys(learnedDates).length, memberCount: Object.keys(nextMembers).length };
            },

            recordAiDraft(roleKey, dateStr, assignmentMap) {
                window._smartLastAiDraft[roleKey] = window._smartLastAiDraft[roleKey] || {};
                window._smartLastAiDraft[roleKey][dateStr] = assignmentMap;
            },

            learnAfterSave(roleKey, savedDates = []) {
                const settings = window.schedLearningModel.settings;
                if (!settings?.autoLearnOnSave) return;
                const isClean = roleKey === 'clean';
                const multiStore = (isClean ? cleanMultiDaySchedules : csMultiDaySchedules) || {};
                const roleData = window.schedLearningModel.roles[roleKey] || { learnedDates: {}, members: {} };
                const drafts = window._smartLastAiDraft[roleKey] || {};

                let correctionEvents = 0;

                savedDates.forEach(dStr => {
                    const aiDraft = drafts[dStr];
                    if (!aiDraft) return;
                    const actualList = multiStore[dStr] || [];
                    const actualByMember = {};
                    actualList.forEach(item => {
                        if (!item || !item.name || !item.locationId || item.locationId === 'pt_7') return;
                        const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(item.name) : item.name;
                        const sM = smartToMins(item.start), eM = smartToMins(item.end);
                        if (!actualByMember[canon]) actualByMember[canon] = {};
                        for (let t = sM; t < eM; t += 30) {
                            actualByMember[canon][smartMinsToStr(t)] = item.locationId;
                        }
                    });

                    Object.entries(aiDraft).forEach(([canon, slotMap]) => {
                        const actSlots = actualByMember[canon] || {};
                        if (!roleData.members[canon]) {
                            roleData.members[canon] = {
                                totalMins: 0, rawDays: 0, lastSeenDate: dStr, stations: {},
                                periods: { morning: { total: 0, stations: {} }, afternoon: { total: 0, stations: {} }, evening: { total: 0, stations: {} } },
                                restHours: {}, manualCorrections: {}
                            };
                        }
                        const mc = roleData.members[canon].manualCorrections || (roleData.members[canon].manualCorrections = {});
                        Object.entries(slotMap).forEach(([slotStart, aiLoc]) => {
                            if (!aiLoc || aiLoc === 'pt_7') return;
                            const actLoc = actSlots[slotStart];
                            if (actLoc && actLoc !== 'pt_7' && actLoc !== aiLoc) {
                                mc[actLoc] = Math.min(28, Number(((mc[actLoc] || 0) + 1.8).toFixed(2)));
                                mc[aiLoc] = Math.max(-18, Number(((mc[aiLoc] || 0) - 0.9).toFixed(2)));
                                correctionEvents++;
                            }
                        });
                    });
                    delete drafts[dStr];
                });

                this.rebuildFromMultiDay(roleKey, { persist: true, silent: true });
                if (correctionEvents > 0) {
                    setTimeout(() => {
                        window.showToast(`🧠 數據學習已更新（吸收本次排班與 ${correctionEvents} 處手動調整偏好）`);
                    }, 450);
                }
            },

            _memberStatsCache: new Map(),
            _memberStatsCacheEpoch: '',

            getMemberStats(roleKey, memberName) {
                const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(memberName) : memberName;
                const b = window.schedLearningModel?.roles?.[roleKey]?.members?.[canon];
                if (!b || !b.totalMins) {
                    return {
                        canon, rawDays: 0, totalMins: 0, confidence: 0,
                        topStations: [],
                        periodTop: { morning: null, afternoon: null, evening: null },
                        favoriteRestHour: null,
                        manualCorrections: b?.manualCorrections || {}
                    };
                }

                const epoch = String(window.schedLearningModel?.updatedAt || 0);
                if (this._memberStatsCacheEpoch !== epoch) {
                    this._memberStatsCache.clear();
                    this._memberStatsCacheEpoch = epoch;
                }
                const cacheKey = `${roleKey}|${canon}|${b.totalMins}|${b.rawDays || 0}`;
                const cached = this._memberStatsCache.get(cacheKey);
                if (cached) return cached;

                const topStations = Object.entries(b.stations || {})
                    .filter(([locId, mins]) => locId !== 'pt_7' && mins > 0)
                    .map(([locId, mins]) => ({
                        locId,
                        mins,
                        pct: Math.round((mins / b.totalMins) * 100)
                    }))
                    .sort((a, b2) => b2.mins - a.mins);

                const periodTop = {};
                ['morning', 'afternoon', 'evening'].forEach(pKey => {
                    const pObj = b.periods?.[pKey];
                    if (!pObj || !pObj.total) {
                        periodTop[pKey] = null;
                        return;
                    }
                    const best = Object.entries(pObj.stations || {})
                        .filter(([locId, m]) => locId !== 'pt_7' && m > 0)
                        .sort((a, b2) => b2[1] - a[1])[0];
                    periodTop[pKey] = best ? { locId: best[0], pct: Math.round((best[1] / pObj.total) * 100), mins: best[1] } : null;
                });

                const bestRest = Object.entries(b.restHours || {}).sort((a, b2) => b2[1] - a[1])[0];
                const favoriteRestHour = bestRest ? bestRest[0] : null;

                const dayScore = Math.min(1, b.rawDays / 5) * 70;
                const focusScore = topStations.length ? Math.min(1, topStations[0].pct / 75) * 30 : 0;
                const confidence = Math.round(Math.min(99, dayScore + focusScore));

                const result = {
                    canon,
                    rawDays: b.rawDays || 0,
                    totalMins: b.totalMins || 0,
                    lastSeenDate: b.lastSeenDate || '',
                    confidence,
                    topStations,
                    periodTop,
                    favoriteRestHour,
                    manualCorrections: b.manualCorrections || {}
                };
                this._memberStatsCache.set(cacheKey, result);
                return result;
            },

            getRoleSummary(roleKey) {
                const roleObj = window.schedLearningModel?.roles?.[roleKey] || { learnedDates: {}, members: {} };
                const dayCount = Object.keys(roleObj.learnedDates || {}).length;
                const memKeys = Object.keys(roleObj.members || {}).filter(k => (roleObj.members[k]?.totalMins || 0) > 0);
                const avgConf = memKeys.length
                    ? Math.round(memKeys.reduce((s, m) => s + this.getMemberStats(roleKey, m).confidence, 0) / memKeys.length)
                    : 0;
                return { dayCount, memberCount: memKeys.length, avgConf };
            },

            getAffinityScore(roleKey, memberName, locId, periodKey = 'morning') {
                const isClean = roleKey === 'clean';
                const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(memberName) : memberName;
                if (!smartIsGenderAllowed(canon, locId, isClean)) {
                    return { total: -9999, manualScore: -9999, learnedStationScore: 0, learnedPeriodScore: 0, correctionScore: 0, confidence: 0, reason: '性別不符' };
                }

                const prof = window.getMemberProfile ? window.getMemberProfile(canon) : {};
                const prefs = Array.isArray(prof.prefs) ? prof.prefs : [];
                let manualScore = 18;
                let manualTag = '';
                const prefIdx = prefs.indexOf(locId);
                if (prefIdx === 0) { manualScore = 92; manualTag = '⭐ 第1志願'; }
                else if (prefIdx === 1) { manualScore = 68; manualTag = '⭐ 第2志願'; }
                else if (prefIdx === 2) { manualScore = 46; manualTag = '⭐ 第3志願'; }

                const mat = window.locPriorityMatrix?.[roleKey];
                if (mat) {
                    for (let r = 0; r < 3; r++) {
                        const bucket = mat[`rank${r}`] || (r === 0 ? mat : null);
                        const arr = bucket && Array.isArray(bucket[locId]) ? bucket[locId] : [];
                        const idx = arr.indexOf(canon);
                        if (idx !== -1) {
                            manualScore += Math.max(1, 8 - idx * 1.5) * (r === 0 ? 1 : (r === 1 ? 0.6 : 0.3));
                            break;
                        }
                    }
                }

                const stats = this.getMemberStats(roleKey, canon);
                const stEntry = stats.topStations.find(x => x.locId === locId);
                const learnedStationScore = stEntry ? stEntry.pct : 0;

                const pBucket = window.schedLearningModel?.roles?.[roleKey]?.members?.[canon]?.periods?.[periodKey];
                const learnedPeriodScore = (pBucket && pBucket.total > 0)
                    ? Math.round(((pBucket.stations?.[locId] || 0) / pBucket.total) * 100)
                    : learnedStationScore;

                const correctionScore = Number(stats.manualCorrections?.[locId] || 0);
                const settings = window.schedLearningModel.settings || {};
                const enabled = settings.enabled !== false;
                const baseWeight = enabled ? Math.max(0, Math.min(1, Number(settings.weight ?? 0.65))) : 0;
                const confFactor = Math.min(1, stats.rawDays / 4);
                const effWeight = baseWeight * confFactor;

                const learnedComposite = learnedStationScore * 0.62 + learnedPeriodScore * 0.38;
                const total = Number(((1 - effWeight) * manualScore + effWeight * learnedComposite + correctionScore).toFixed(1));

                let reason = '';
                if (effWeight > 0.1 && learnedComposite >= 35) {
                    const pLabel = SMART_PERIOD_LABELS[periodKey]?.short || '';
                    reason = manualTag
                        ? `${manualTag} · 🧠 學習 ${Math.round(learnedComposite)}%`
                        : `🧠 數據學習 ${Math.round(learnedComposite)}% (${pLabel}段習慣)`;
                } else if (manualTag) {
                    reason = manualTag;
                } else if (correctionScore >= 3) {
                    reason = '✋ 手動修正偏好';
                } else {
                    reason = '🔄 智慧配位';
                }

                return {
                    total,
                    manualScore: Math.round(manualScore),
                    learnedStationScore,
                    learnedPeriodScore,
                    correctionScore,
                    confidence: stats.confidence,
                    reason
                };
            },

            setSetting(key, val) {
                if (!_smartCanManagePrefs()) {
                    window.showToast?.('🔒 修改學習模型設定僅限授權主管或管理員', true);
                    return;
                }
                if (!_LEARNING_SETTING_KEYS.has(key)) return;
                window.schedLearningModel.settings[key] = val;
                this.saveModel(true);
                if (document.getElementById('learningInsightsModal')) this.renderModal();
                window.SmartSchedUI?.refreshDrawerAndBanner?.();
            },

            _getPrefSyncBackup(roleKey) {
                const rec = this._memPrefSyncBackup?.[roleKey];
                return (rec && Array.isArray(rec.items) && rec.items.length > 0) ? rec : null;
            },

            _savePrefSyncBackup(roleKey, items) {
                this._memPrefSyncBackup = this._memPrefSyncBackup || {};
                if (items && items.length > 0) {
                    const now = new Date();
                    const timeLabel = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
                    this._memPrefSyncBackup[roleKey] = { ts: Date.now(), timeLabel, items };
                } else {
                    delete this._memPrefSyncBackup[roleKey];
                }
                try { localStorage.removeItem('work_cache_pref_sync_backup'); } catch (_) {}
            },

            _pendingPrefSync: null,

            syncLearnedToPrefs(roleKey, singleMemberName = null) {
                if (!_smartCanEdit(roleKey) || !_smartCanManagePrefs()) {
                    window.showToast?.('🔒 同步學習結果至人員志願僅限授權主管或管理員', true);
                    return;
                }
                const isClean = roleKey === 'clean';
                const members = singleMemberName
                    ? [singleMemberName]
                    : ((isClean ? cleanMembersStore : csMembersStore) || teamMembers || []);

                const norm3 = (arr) => [arr?.[0] || '', arr?.[1] || '', arr?.[2] || ''];
                const diffs = [];
                let unchangedCount = 0;

                members.forEach(m => {
                    const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(m) : m;
                    const prof = window.getMemberProfile ? window.getMemberProfile(canon) : {};
                    const stats = this.getMemberStats(roleKey, canon);
                    const validTop = stats.topStations
                        .filter(s => s.locId !== 'pt_7' && mapData?.points?.[s.locId] && smartIsGenderAllowed(canon, s.locId, isClean))
                        .slice(0, 3)
                        .map(s => s.locId);
                    if (!validTop.length) return;
                    const oldPrefs = norm3(prof.prefs);
                    const newPrefs = norm3(validTop);
                    const changed = oldPrefs.some((v, idx) => v !== newPrefs[idx]);
                    if (changed) {
                        diffs.push({ canon, prof, oldPrefs, newPrefs, checked: true });
                    } else {
                        unchangedCount++;
                    }
                });

                if (!diffs.length) {
                    window.showToast(unchangedCount > 0 ? '✅ 所有有紀錄成員的個人志願都已和學習結果一致，無需更新' : '⚠️ 尚無足夠歷史班表可供同步', unchangedCount === 0);
                    return;
                }

                this._pendingPrefSync = { roleKey, isClean, singleMemberName, diffs, unchangedCount };
                this.openPrefSyncPreviewModal();
            },

            openPrefSyncPreviewModal() {
                const state = this._pendingPrefSync;
                if (!state) return;
                let modal = document.getElementById('prefSyncPreviewModal');
                const isFirstOpen = !modal;
                const prevScrollTop = document.getElementById('prefSyncListScroll')?.scrollTop || 0;
                if (!modal) {
                    modal = document.createElement('div');
                    modal.id = 'prefSyncPreviewModal';
                    modal.className = 'fixed inset-0 bg-slate-900/65 backdrop-blur-sm z-[360] flex items-center justify-center p-2 sm:p-3';
                    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
                    document.body.appendChild(modal);
                }

                const { isClean, diffs, unchangedCount } = state;
                const rankIcons = ['①', '②', '③'];
                const fmtLoc = (locId) => locId ? getSmartStationLabel(locId, isClean) : '未設';
                const checkedCount = diffs.filter(d => d.checked).length;

                const rowsHtml = diffs.map((item, idx) => {
                    const col = window.getMemberColorClass(item.canon);
                    const changesHtml = [0, 1, 2].map(r => {
                        const o = item.oldPrefs[r], n = item.newPrefs[r];
                        if (!o && !n) return '';
                        if (o === n) {
                            return `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[10.5px] font-bold">${rankIcons[r]} ${window.esc(fmtLoc(o))}</span>`;
                        }
                        return `
                        <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-indigo-50/90 border border-indigo-200 text-[10.5px] font-black">
                            <span class="text-indigo-500">${rankIcons[r]}</span>
                            <span class="text-slate-500 line-through">${window.esc(fmtLoc(o))}</span>
                            <span class="text-indigo-500">→</span>
                            <span class="text-indigo-800">${window.esc(fmtLoc(n))}</span>
                        </span>`;
                    }).filter(Boolean).join('');

                    return `
                    <label data-pref-sync-row="${idx}" class="flex items-start gap-2.5 p-2.5 rounded-xl border transition-colors cursor-pointer ${item.checked ? 'bg-white border-indigo-200 hover:border-indigo-400 shadow-2xs' : 'bg-slate-50/70 border-slate-200 opacity-60'}">
                        <input type="checkbox" ${item.checked ? 'checked' : ''} onchange="window.SchedLearning.togglePrefSyncItem(${idx}, this.checked)"
                            class="mt-1 w-4 h-4 rounded text-indigo-600 cursor-pointer shrink-0">
                        ${isClean
                            ? window.buildCleanAvatarBadgeHtml(item.prof, { sizeCls: 'w-7 h-7', haloInset: '-inset-[2px]', wrapExtra: 'mt-0.5' })
                            : (item.prof.avatar
                                ? `<img src="${window.escAttr(item.prof.avatar)}" class="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0 mt-0.5">`
                                : `<div class="w-7 h-7 rounded-full ${col.bg} ${col.border} border flex items-center justify-center text-[11px] font-black ${col.text} shrink-0 mt-0.5">${window.esc(item.canon.slice(0, 1))}</div>`)}
                        <div class="min-w-0 flex-1 space-y-1">
                            <div class="flex items-center gap-1.5">
                                <span class="font-black text-xs text-slate-900 truncate">${window.esc(item.canon)}</span>
                                <span class="text-[9.5px] font-black px-1 py-[1px] rounded ${item.prof.gender === '男' ? 'bg-sky-100 text-sky-700' : 'bg-rose-100 text-rose-700'}">${item.prof.gender || '女'}</span>
                            </div>
                            <div class="flex flex-wrap items-center gap-1.5">${changesHtml}</div>
                        </div>
                    </label>`;
                }).join('');

                modal.innerHTML = `
                <div class="bg-[#fdfbf7] rounded-2xl w-full max-w-[640px] max-h-[90dvh] sm:max-h-[85dvh] shadow-2xl border-2 border-indigo-200 flex flex-col overflow-hidden ${isFirstOpen ? 'animate-pop-in' : ''}" onclick="event.stopPropagation()">
                    <header class="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
                        <div class="flex items-center gap-2">
                            <div class="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                                <i data-lucide="git-compare-arrows" class="w-4 h-4"></i>
                            </div>
                            <div>
                                <h4 class="font-black text-sm text-slate-900">預覽：同步學習結果至個人志願（舊志願 → 新志願）</h4>
                                <p class="text-[11px] font-bold text-slate-500">共 ${diffs.length} 位將變動${unchangedCount > 0 ? `（另有 ${unchangedCount} 位已一致略過）` : ''}；套用後隨時可點「還原上次同步」回復</p>
                            </div>
                        </div>
                        <button type="button" onclick="document.getElementById('prefSyncPreviewModal')?.remove()" class="p-1 text-slate-400 hover:text-slate-700 rounded-lg">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </header>
                    <div id="prefSyncListScroll" class="flex-1 overflow-y-auto p-3 space-y-2">
                        ${rowsHtml}
                    </div>
                    <footer class="px-4 py-2.5 bg-white border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
                        <div class="flex items-center gap-2 text-[11px] font-bold text-slate-500">
                            <button type="button" onclick="window.SchedLearning.toggleAllPrefSyncItems(true)" class="text-indigo-600 hover:underline font-black">全選</button>
                            <span>/</span>
                            <button type="button" onclick="window.SchedLearning.toggleAllPrefSyncItems(false)" class="text-slate-500 hover:underline font-bold">全不選</button>
                        </div>
                        <div class="flex items-center gap-2">
                            <button type="button" onclick="document.getElementById('prefSyncPreviewModal')?.remove()"
                                class="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold active:scale-95">取消</button>
                            <button type="button" id="prefSyncConfirmBtn" ${checkedCount === 0 ? 'disabled' : ''} onclick="window.SchedLearning.confirmPrefSync()"
                                class="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white text-xs font-black shadow-xs flex items-center gap-1 active:scale-95">
                                <i data-lucide="check" class="w-3.5 h-3.5"></i><span id="prefSyncConfirmLabel">確認套用 (${checkedCount} 人)</span>
                            </button>
                        </div>
                    </footer>
                </div>`;
                const scrollEl = document.getElementById('prefSyncListScroll');
                if (scrollEl && prevScrollTop) scrollEl.scrollTop = prevScrollTop;
                if (window.lucide) lucide.createIcons({ root: modal });
            },

            _updatePrefSyncSelectionDom() {
                const diffs = this._pendingPrefSync?.diffs || [];
                const checkedCount = diffs.filter(d => d.checked).length;
                diffs.forEach((item, idx) => {
                    const row = document.querySelector(`#prefSyncPreviewModal [data-pref-sync-row="${idx}"]`);
                    if (!row) return;
                    const cb = row.querySelector('input[type="checkbox"]');
                    if (cb) cb.checked = !!item.checked;
                    row.className = `flex items-start gap-2.5 p-2.5 rounded-xl border transition-colors cursor-pointer ${item.checked ? 'bg-white border-indigo-200 hover:border-indigo-400 shadow-2xs' : 'bg-slate-50/70 border-slate-200 opacity-60'}`;
                });
                const btn = document.getElementById('prefSyncConfirmBtn');
                const lbl = document.getElementById('prefSyncConfirmLabel');
                if (btn) btn.disabled = checkedCount === 0;
                if (lbl) lbl.textContent = `確認套用 (${checkedCount} 人)`;
            },

            togglePrefSyncItem(idx, checked) {
                if (!this._pendingPrefSync?.diffs?.[idx]) return;
                this._pendingPrefSync.diffs[idx].checked = !!checked;
                this._updatePrefSyncSelectionDom();
            },

            toggleAllPrefSyncItems(checked) {
                if (!this._pendingPrefSync?.diffs) return;
                this._pendingPrefSync.diffs.forEach(d => { d.checked = !!checked; });
                this._updatePrefSyncSelectionDom();
            },

            confirmPrefSync() {
                const state = this._pendingPrefSync;
                if (!state) return;
                if (!_smartCanEdit(state.roleKey) || !_smartCanManagePrefs()) {
                    document.getElementById('prefSyncPreviewModal')?.remove();
                    this._pendingPrefSync = null;
                    window.showToast?.('🔒 同步人員志願僅限授權主管或管理員', true);
                    return;
                }
                const selected = state.diffs.filter(d => d.checked);
                if (!selected.length) return;

                const backupItems = selected.map(d => ({
                    canon: d.canon,
                    oldPrefs: [...d.oldPrefs],
                    newPrefs: [...d.newPrefs]
                }));
                this._savePrefSyncBackup(state.roleKey, backupItems);

                selected.forEach(d => {
                    window.saveMemberProfile(d.canon, { prefs: [...d.newPrefs] }, true);
                });
                const slimProfiles = window.shrinkDataForLocalStorage('work_cache_member_profiles', memberProfilesStore);
                syncConfig('member_profiles', { profiles: slimProfiles });

                document.getElementById('prefSyncPreviewModal')?.remove();
                this._pendingPrefSync = null;
                if (document.getElementById('learningInsightsModal')) this.renderModal();
                window.SmartSchedUI?.refreshDrawerAndBanner?.();
                window.showToast(`✨ 已同步 ${selected.length} 位成員的個人志願（可隨時按「還原上次同步」復原）`);
            },

            restoreLastPrefSync(roleKey) {
                if (!_smartCanEdit(roleKey) || !_smartCanManagePrefs()) {
                    window.showToast?.('🔒 還原志願同步僅限授權主管或管理員', true);
                    return;
                }
                const backup = this._getPrefSyncBackup(roleKey);
                if (!backup || !backup.items.length) {
                    window.showToast('⚠️ 目前沒有可還原的同步紀錄', true);
                    return;
                }
                backup.items.forEach(item => {
                    window.saveMemberProfile(item.canon, { prefs: [...item.oldPrefs] }, true);
                });
                const slimProfiles = window.shrinkDataForLocalStorage('work_cache_member_profiles', memberProfilesStore);
                syncConfig('member_profiles', { profiles: slimProfiles });
                const count = backup.items.length;
                this._savePrefSyncBackup(roleKey, null);
                if (document.getElementById('learningInsightsModal')) this.renderModal();
                window.SmartSchedUI?.refreshDrawerAndBanner?.();
                window.showToast(`↩ 已還原 ${count} 位成員同步前的個人志願！`);
            },

            _modalFilter: 'all',
            _modalSearch: '',

            openModal(focusMember = '') {
                const roleKey = window.currentMapRole === 'clean' ? 'clean' : 'cs';
                if (!_smartCanView(roleKey)) {
                    window.showToast?.('🔒 此功能未開放權限', true);
                    return;
                }
                this.rebuildFromMultiDay(roleKey, { persist: false, silent: true });
                if (focusMember && typeof focusMember === 'string') {
                    this._modalFilter = 'all';
                    this._modalSearch = focusMember.trim();
                } else {
                    this._modalSearch = '';
                }
                let modal = document.getElementById('learningInsightsModal');
                if (!modal) {
                    modal = document.createElement('div');
                    modal.id = 'learningInsightsModal';
                    modal.className = 'fixed inset-0 bg-slate-900/65 backdrop-blur-sm z-[330] flex items-center justify-center p-2 sm:p-4';
                    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
                    document.body.appendChild(modal);
                }
                this.renderModal();
            },

            _buildLearningInsightsCardsHtml(roleKey, isClean) {
                const baseMembers = (isClean ? cleanMembersStore : csMembersStore) || teamMembers || [];
                const q = (this._modalSearch || '').trim().toLowerCase();

                const rows = baseMembers.map(m => {
                    const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(m) : m;
                    const prof = window.getMemberProfile(canon);
                    const stats = this.getMemberStats(roleKey, canon);
                    const pref0 = (prof.prefs || [])[0] || '';
                    const learned0 = stats.topStations[0]?.locId || '';
                    const hasDiff = !!(learned0 && pref0 !== learned0);
                    return { canon, prof, stats, pref0, learned0, hasDiff };
                }).filter(r => {
                    if (q && !r.canon.toLowerCase().includes(q) && !(r.prof.id || '').toLowerCase().includes(q)) return false;
                    if (this._modalFilter === 'learned') return r.stats.rawDays > 0;
                    if (this._modalFilter === 'diff') return r.hasDiff;
                    return true;
                }).sort((a, b) => b.stats.rawDays - a.stats.rawDays || b.stats.confidence - a.stats.confidence);

                return rows.length ? rows.map(r => {
                    const col = window.getMemberColorClass(r.canon);
                    const safeName = window.jsAttr(r.canon);
                    const top3 = r.stats.topStations.slice(0, 3);
                    const barSegments = top3.length
                        ? top3.map(s => `<div style="width:${Math.max(4, s.pct)}%;background:${SMART_STATION_META[s.locId]?.bar || '#94a3b8'};" title="${window.esc(getSmartStationLabel(s.locId, isClean))} ${s.pct}%"></div>`).join('')
                        : `<div class="w-full bg-slate-200"></div>`;
                    const topLabels = top3.length
                        ? top3.map(s => `
                            <span class="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-700">
                                <span class="w-2 h-2 rounded-full inline-block" style="background:${SMART_STATION_META[s.locId]?.dot || '#64748b'};"></span>
                                ${window.esc(getSmartStationLabel(s.locId, isClean))} <strong class="font-mono text-slate-900">${s.pct}%</strong>
                            </span>`).join('')
                        : '<span class="text-[10.5px] font-bold text-slate-400">尚無歷史班表紀錄（儲存排班後自動學習）</span>';

                    const periodPills = ['morning', 'afternoon', 'evening'].map(pKey => {
                        const pTop = r.stats.periodTop[pKey];
                        const meta = SMART_PERIOD_LABELS[pKey];
                        if (!pTop) {
                            return `<span class="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-400 text-[10px] font-bold">${meta.icon} ${meta.short}: -</span>`;
                        }
                        return `<span class="px-1.5 py-0.5 rounded-md border text-[10px] font-black" style="${SMART_STATION_META[pTop.locId]?.pillCss || ''}">${meta.icon} ${meta.short}: ${window.esc(getSmartStationLabel(pTop.locId, isClean))} ${pTop.pct}%</span>`;
                    }).join('');

                    const diffBadge = !r.learned0
                        ? ''
                        : (r.hasDiff
                            ? `<button type="button" onclick="window.SchedLearning.syncLearnedToPrefs('${roleKey}', '${safeName}')" class="px-2 py-0.5 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-black transition-colors" title="目前第1志願：${window.esc(r.pref0 ? getSmartStationLabel(r.pref0, isClean) : '未設')}">💡 套用至志願</button>`
                            : `<span class="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">✅ 與志願一致</span>`);

                    return `
                    <div class="bg-white rounded-xl border border-slate-200 p-3 flex flex-col gap-2 shadow-2xs hover:border-indigo-300 transition-colors">
                        <div class="flex items-center justify-between gap-2">
                            <div class="flex items-center gap-2 min-w-0">
                                ${isClean
                                    ? window.buildCleanAvatarBadgeHtml(r.prof, { sizeCls: 'w-8 h-8', haloInset: '-inset-[2px]' })
                                    : (r.prof.avatar
                                        ? `<img src="${window.escAttr(r.prof.avatar)}" class="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0">`
                                        : `<div class="w-8 h-8 rounded-full ${col.bg} ${col.border} border flex items-center justify-center text-xs font-black ${col.text} shrink-0">${window.esc(r.canon.slice(0, 1))}</div>`)}
                                <div class="min-w-0">
                                    <div class="flex items-center gap-1.5">
                                        <span class="font-black text-xs text-slate-900 truncate">${window.esc(r.canon)}</span>
                                        <span class="text-[9.5px] font-black px-1 py-[1px] rounded ${r.prof.gender === '男' ? 'bg-blue-50 text-blue-700' : 'bg-rose-50 text-rose-700'}">${r.prof.gender || '女'}</span>
                                        ${r.stats.rawDays > 0 ? `<span class="text-[10px] font-mono font-black px-1.5 py-[1px] rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">信心 ${r.stats.confidence}% · ${r.stats.rawDays}天</span>` : ''}
                                    </div>
                                    <div class="text-[10px] text-slate-500 font-bold flex items-center gap-2 mt-0.5">
                                        <span>手動首選：${r.pref0 ? window.esc(getSmartStationLabel(r.pref0, isClean)) : '未指定'}</span>
                                        ${r.stats.favoriteRestHour ? `<span class="text-emerald-700">☕ 常休 ${r.stats.favoriteRestHour}</span>` : ''}
                                    </div>
                                </div>
                            </div>
                            <div class="shrink-0">${diffBadge}</div>
                        </div>

                        <div class="smart-affinity-bar">${barSegments}</div>
                        <div class="flex flex-wrap items-center gap-x-3 gap-y-1">${topLabels}</div>
                        <div class="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">${periodPills}</div>
                    </div>`;
                }).join('') : '<div class="col-span-full py-12 text-center text-xs font-bold text-slate-400">找不到符合條件的成員</div>';
            },

            _modalSearchTimer: null,
            debouncedUpdateModalCardsOnly() {
                clearTimeout(this._modalSearchTimer);
                this._modalSearchTimer = setTimeout(() => {
                    this._modalSearchTimer = null;
                    this.updateModalCardsOnly();
                }, 150);
            },

            updateModalCardsOnly() {
                const cardListEl = document.getElementById('learningInsightsCardList');
                if (!cardListEl) return this.renderModal();
                const isClean = window.currentMapRole === 'clean';
                const roleKey = isClean ? 'clean' : 'cs';
                cardListEl.innerHTML = this._buildLearningInsightsCardsHtml(roleKey, isClean);
                const clearBtn = document.querySelector('#learningInsightsModal [data-clear-learning-search="1"]');
                const searchInput = document.getElementById('learningInsightsSearchInput');
                const hasQuery = !!this._modalSearch;
                if (clearBtn) clearBtn.classList.toggle('hidden', !hasQuery);
                if (searchInput) {
                    searchInput.classList.toggle('pr-14', hasQuery);
                    searchInput.classList.toggle('pr-3', !hasQuery);
                }
            },

            renderModal() {
                const modal = document.getElementById('learningInsightsModal');
                if (!modal) return;
                const isClean = window.currentMapRole === 'clean';
                const roleKey = isClean ? 'clean' : 'cs';
                if (!_smartCanView(roleKey)) {
                    modal.remove();
                    return;
                }
                const summary = this.getRoleSummary(roleKey);
                const settings = window.schedLearningModel.settings;
                const weightPct = Math.round((settings.weight ?? 0.65) * 100);
                const cardsHtml = this._buildLearningInsightsCardsHtml(roleKey, isClean);

                const isFirstOpen = !modal.firstElementChild;
                const prevScrollTop = document.getElementById('learningInsightsCardList')?.scrollTop || 0;

                modal.innerHTML = `
                <div class="bg-[#fdfbf7] rounded-2xl w-full max-w-[920px] h-[94dvh] sm:h-[88dvh] max-h-[95dvh] sm:max-h-[92dvh] shadow-2xl border-2 border-slate-200 flex flex-col overflow-hidden ${isFirstOpen ? 'animate-pop-in' : ''}" onclick="event.stopPropagation()">
                    <header class="px-3 sm:px-4 py-2.5 sm:py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                        <div class="flex items-center gap-2.5">
                            <div class="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-sm">
                                <i data-lucide="brain-circuit" class="w-5 h-5"></i>
                            </div>
                            <div>
                                <h3 class="font-black text-sm sm:text-base text-slate-900 flex items-center gap-2 flex-wrap">
                                    數據學習洞察中心 (${isClean ? '清潔' : '客服'})
                                    <span class="text-[11px] font-mono font-black px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                                        已學習 ${summary.dayCount} 天 · ${summary.memberCount} 人 · 平均信心 ${summary.avgConf}%
                                    </span>
                                </h3>
                                <p class="text-[11px] font-bold text-slate-500">自動分析歷史班表的「個人崗位偏好」與「早／午／晚段習慣」，每次儲存與微調皆持續學習</p>
                            </div>
                        </div>
                        <button type="button" onclick="document.getElementById('learningInsightsModal')?.remove()" class="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg">
                            <i data-lucide="x" class="w-5 h-5"></i>
                        </button>
                    </header>

                    <div class="px-4 py-2.5 bg-indigo-50/60 border-b border-indigo-200/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
                        <div class="flex flex-wrap items-center gap-3">
                            <label class="inline-flex items-center gap-2 cursor-pointer select-none">
                                <input type="checkbox" ${settings.enabled !== false ? 'checked' : ''} onchange="window.SchedLearning.setSetting('enabled', this.checked)" class="w-4 h-4 rounded text-indigo-600 cursor-pointer">
                                <span class="text-xs font-black text-slate-800">智慧排班啟用數據學習</span>
                            </label>
                            <div class="flex items-center gap-2 bg-white px-2.5 py-1 rounded-xl border border-indigo-200">
                                <span class="text-[11px] font-black text-indigo-900 whitespace-nowrap">數據權重：</span>
                                <input type="range" min="0" max="100" step="5" value="${weightPct}"
                                    oninput="const sp=document.getElementById('learningWeightLabel'); if(sp) sp.textContent=this.value+'%';"
                                    onchange="window.SchedLearning.setSetting('weight', Number(this.value)/100)"
                                    class="w-24 accent-indigo-600 cursor-pointer">
                                <span id="learningWeightLabel" class="font-mono text-xs font-black text-indigo-700 w-9 text-right">${weightPct}%</span>
                            </div>
                        </div>
                        <div class="flex items-center gap-1.5 flex-wrap">
                            <button type="button" onclick="window.SchedLearning.rebuildFromMultiDay('${roleKey}', { persist: true, silent: false }); window.SchedLearning.renderModal();"
                                class="px-2.5 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold flex items-center gap-1 active:scale-95">
                                <i data-lucide="refresh-cw" class="w-3.5 h-3.5 text-indigo-600"></i>重掃歷史班表
                            </button>
                            ${(() => {
                                const bk = this._getPrefSyncBackup(roleKey);
                                return bk ? `<button type="button" onclick="window.SchedLearning.restoreLastPrefSync('${roleKey}')"
                                    class="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-xl text-xs font-black flex items-center gap-1 active:scale-95"
                                    title="還原 ${bk.timeLabel || ''} 同步前的 ${bk.items.length} 位成員個人志願">
                                    <i data-lucide="undo-2" class="w-3.5 h-3.5"></i>還原上次同步 (${bk.items.length})
                                </button>` : '';
                            })()}
                            <button type="button" onclick="window.SchedLearning.syncLearnedToPrefs('${roleKey}')"
                                class="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black flex items-center gap-1 shadow-xs active:scale-95">
                                <i data-lucide="sparkles" class="w-3.5 h-3.5"></i>一鍵同步至個人志願
                            </button>
                        </div>
                    </div>

                    <div class="px-4 py-2 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                        <div class="relative flex-1 min-w-[180px] max-w-[300px]">
                            <i data-lucide="search" class="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2"></i>
                            <input id="learningInsightsSearchInput" type="text" value="${window.escAttr(this._modalSearch || '')}" placeholder="搜尋成員姓名或編號..."
                                oninput="window.SchedLearning._modalSearch=this.value; window.SchedLearning.debouncedUpdateModalCardsOnly();"
                                class="w-full pl-8 ${this._modalSearch ? 'pr-14' : 'pr-3'} py-1 bg-slate-50 border border-slate-300 rounded-lg text-xs font-bold focus:outline-none focus:border-indigo-500">
                            <button type="button" data-clear-learning-search="1" onclick="window.SchedLearning._modalSearch=''; const inp=document.getElementById('learningInsightsSearchInput'); if(inp){ inp.value=''; inp.focus(); } window.SchedLearning.updateModalCardsOnly();" class="${this._modalSearch ? '' : 'hidden'} absolute right-1.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-700 text-[10px] font-black">全部</button>
                        </div>
                        <div class="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                            ${[['all', '全部成員'], ['learned', '已有數據'], ['diff', '與志願不同']].map(([k, lbl]) => `
                                <button type="button" onclick="window.SchedLearning._modalFilter='${k}'; window.SchedLearning.renderModal();"
                                    class="px-2.5 py-1 rounded-md text-[11px] font-black transition-all ${this._modalFilter === k ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}">${lbl}</button>
                            `).join('')}
                        </div>
                    </div>

                    <div id="learningInsightsCardList" class="flex-1 overflow-y-auto p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 gap-3 content-start">
                        ${cardsHtml}
                    </div>
                </div>`;
                const cardListEl = document.getElementById('learningInsightsCardList');
                if (cardListEl && prevScrollTop) cardListEl.scrollTop = prevScrollTop;
                if (window.lucide) lucide.createIcons({ root: modal });
            }
        };

        window.SmartSched = {
            undoStack: [],
            redoStack: [],

            isProtectedFixedCsMember(canon) {
                if (!canon) return false;
                const prof = window.getMemberProfile ? window.getMemberProfile(canon) : null;
                if (prof && typeof prof.isFixedPreserve === 'boolean') return prof.isFixedPreserve;
                return canon === '周靜儀';
            },

            getRoleSlots(isClean) {
                if (isClean) {
                    return window.getCleanScheduleSlots ? window.getCleanScheduleSlots() : [];
                }
                const slots = [];
                for (let m = 7 * 60; m < 22 * 60; m += 30) {
                    slots.push({ start: smartMinsToStr(m), end: smartMinsToStr(m + 30), isHalf: true });
                }
                return slots;
            },

            getDutyMembers(isClean) {
                const roleKey = isClean ? 'clean' : 'cs';
                const base = (isClean ? cleanMembersStore : csMembersStore)?.length
                    ? (isClean ? cleanMembersStore : csMembersStore)
                    : (teamMembers || []);
                const rawChecked = window.getCheckedDutyList ? window.getCheckedDutyList() : base;
                const checkedSet = new Set((Array.isArray(rawChecked) ? rawChecked : base).map(m => window.resolveMemberIdentity ? window.resolveMemberIdentity(m) : m));
                const isFilterOn = window.dutyFilterModeEnabled?.[roleKey] !== false;
                return Array.from(new Set(
                    base.map(m => window.resolveMemberIdentity ? window.resolveMemberIdentity(m) : m)
                        .filter(Boolean)
                        .filter(m => !isFilterOn || checkedSet.has(m))
                ));
            },

            getSubSlotNames(dStr, locId, subS, subE, isClean) {
                const domVals = window._tempGridValues || {};
                const exactKey = `${dStr}_${locId}_${subS}_${subE}`;
                if (domVals[exactKey] !== undefined) {
                    return String(domVals[exactKey] || '').split('\n').map(n => n.trim()).filter(Boolean)
                        .map(n => window.resolveMemberIdentity ? window.resolveMemberIdentity(n) : n);
                }
                if (!isClean) {
                    const hh = subS.slice(0, 2);
                    const nextHh = pad(Number(hh) + 1);
                    const wholeKey = `${dStr}_${locId}_${hh}:00_${nextHh}:00`;
                    if (domVals[wholeKey] !== undefined) {
                        return String(domVals[wholeKey] || '').split('\n').map(n => n.trim()).filter(Boolean)
                            .map(n => window.resolveMemberIdentity ? window.resolveMemberIdentity(n) : n);
                    }
                }
                const multiStore = (isClean ? cleanMultiDaySchedules : csMultiDaySchedules) || {};
                const dayList = multiStore[dStr] || [];
                const sM = smartToMins(subS), eM = smartToMins(subE);
                const res = [];
                dayList.forEach(s => {
                    if (s.locationId === locId && smartToMins(s.start) <= sM && smartToMins(s.end) >= eM) {
                        const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(s.name) : s.name;
                        if (canon && !res.includes(canon)) res.push(canon);
                    }
                });
                return res;
            },

            buildDayStateMatrix(dStr, isClean) {
                const slots = this.getRoleSlots(isClean);
                const allLocs = getSmartStationOrder(isClean);
                const members = this.getDutyMembers(isClean);
                const memberSlots = new Map();
                const stationCounts = {};

                allLocs.forEach(locId => {
                    stationCounts[locId] = slots.map(() => []);
                });

                const ensureRow = (canon) => {
                    if (!memberSlots.has(canon)) memberSlots.set(canon, slots.map(() => []));
                };
                members.forEach(ensureRow);

                slots.forEach((sl, idx) => {
                    allLocs.forEach(locId => {
                        const names = this.getSubSlotNames(dStr, locId, sl.start, sl.end, isClean);
                        names.forEach(canon => {
                            if (!canon || canon === '休') return;
                            ensureRow(canon);
                            const cellArr = memberSlots.get(canon)[idx];
                            if (!cellArr.includes(locId)) cellArr.push(locId);
                            if (!stationCounts[locId][idx].includes(canon)) stationCounts[locId][idx].push(canon);
                        });
                    });
                });

                return { slots, allLocs, members: Array.from(memberSlots.keys()), memberSlots, stationCounts };
            },

            _lastDebouncedUndoTs: 0,
            pushUndoDebounced(label = '手動編輯', windowMs = 480) {
                const now = Date.now();
                if (now - (this._lastDebouncedUndoTs || 0) < windowMs) return;
                this._lastDebouncedUndoTs = now;
                this.pushUndoSnapshot(label);
            },

            pushUndoSnapshot(label = '') {
                const roleKey = window.currentMapRole === 'clean' ? 'clean' : 'cs';
                window.captureAll5DayDomValues?.();
                window.get5DayScheduleDates().forEach(d => window.ensureDateSeededInTempGrid(d.dateStr));
                this.undoStack.push({
                    label,
                    roleKey,
                    tempGrid: { ...(window._tempGridValues || {}) },
                    seeded: { ...(window._seededTempDates || {}) },
                    splitState: { ...(splitHoursState || {}) }
                });
                if (this.undoStack.length > 30) this.undoStack.shift();
                this.redoStack = [];
            },

            undo() {
                const roleKey = window.currentMapRole === 'clean' ? 'clean' : 'cs';
                if (!_smartCanEdit(roleKey)) {
                    this.undoStack = [];
                    this.redoStack = [];
                    return window.showToast?.('🔒 權限不足，已清空操作紀錄', true);
                }
                if (!this.undoStack.length) return window.showToast('目前沒有可復原的步驟');
                const snap = this.undoStack.pop();
                if (!_smartCanEdit(snap.roleKey)) {
                    this.undoStack = [];
                    this.redoStack = [];
                    return window.showToast?.('🔒 原操作角色權限已失效，無法復原', true);
                }
                if (snap.roleKey !== roleKey) {
                    this.undoStack.push(snap);
                    return window.showToast('⚠️ 請切換回原本角色後再復原', true);
                }
                window.captureAll5DayDomValues?.();
                this.redoStack.push({
                    label: snap.label,
                    roleKey,
                    tempGrid: { ...(window._tempGridValues || {}) },
                    seeded: { ...(window._seededTempDates || {}) },
                    splitState: { ...(splitHoursState || {}) }
                });
                window._tempGridValues = snap.tempGrid;
                window._seededTempDates = snap.seeded;
                splitHoursState = snap.splitState;
                window._hasUnsavedGridEdits = true;
                window.SmartSchedUI?.refreshActiveView();
                window.showToast(`↶ 已復原${snap.label ? '：' + snap.label : ''}`);
            },

            redo() {
                const roleKey = window.currentMapRole === 'clean' ? 'clean' : 'cs';
                if (!_smartCanEdit(roleKey)) {
                    this.undoStack = [];
                    this.redoStack = [];
                    return window.showToast?.('🔒 權限不足，已清空操作紀錄', true);
                }
                if (!this.redoStack.length) return window.showToast('目前沒有可重做的步驟');
                const snap = this.redoStack.pop();
                if (!_smartCanEdit(snap.roleKey)) {
                    this.undoStack = [];
                    this.redoStack = [];
                    return window.showToast?.('🔒 原操作角色權限已失效，無法重做', true);
                }
                if (snap.roleKey !== roleKey) {
                    this.redoStack.push(snap);
                    return window.showToast('⚠️ 請切換回原本角色後再重做', true);
                }
                window.captureAll5DayDomValues?.();
                this.undoStack.push({
                    label: snap.label,
                    roleKey,
                    tempGrid: { ...(window._tempGridValues || {}) },
                    seeded: { ...(window._seededTempDates || {}) },
                    splitState: { ...(splitHoursState || {}) }
                });
                window._tempGridValues = snap.tempGrid;
                window._seededTempDates = snap.seeded;
                splitHoursState = snap.splitState;
                window._hasUnsavedGridEdits = true;
                window.SmartSchedUI?.refreshActiveView();
                window.showToast(`↷ 已重做${snap.label ? '：' + snap.label : ''}`);
            },

            writeMemberSubSlot(dStr, canon, subS, subE, targetLocId, isClean, clearOthers = true, _allowFixedRestore = false) {
                const syncRoleKey = isClean ? 'clean' : 'cs';
                if (!_smartCanEdit(syncRoleKey)) return false;
                if (!_allowFixedRestore && _smartIsFixedBlocked(canon, isClean)) return false;
                window.ensureDateSeededInTempGrid(dStr);
                const allLocs = getSmartStationOrder(isClean);
                if (isClean) {
                    allLocs.forEach(locId => {
                        const k = `${dStr}_${locId}_${subS}_${subE}`;
                        let list = this.getSubSlotNames(dStr, locId, subS, subE, true);
                        const prevVal = list.join('\n');
                        if (locId === targetLocId) {
                            if (!list.includes(canon)) list = [...list, canon];
                            const nextVal = list.join('\n');
                            window._tempGridValues[k] = nextVal;
                            if (nextVal !== prevVal) window.queueScheduleCellSync?.(dStr, locId, subS, subE, nextVal, syncRoleKey);
                        } else if (clearOthers && list.includes(canon)) {
                            const nextVal = list.filter(n => n !== canon).join('\n');
                            window._tempGridValues[k] = nextVal;
                            if (nextVal !== prevVal) window.queueScheduleCellSync?.(dStr, locId, subS, subE, nextVal, syncRoleKey);
                        }
                    });
                    return;
                }

                const hh = subS.slice(0, 2);
                const nextHh = pad(Number(hh) + 1);
                const hStart = `${hh}:00`, hMid = `${hh}:30`, hEnd = `${nextHh}:00`;
                const isFirstHalf = subS === hStart && subE === hMid;
                const isSecondHalf = subS === hMid && subE === hEnd;

                const setsEqual = (a, b) => {
                    if (a.length !== b.length) return false;
                    const s = new Set(a);
                    return b.every(x => s.has(x));
                };

                allLocs.forEach(locId => {
                    let listA = this.getSubSlotNames(dStr, locId, hStart, hMid, false);
                    let listB = this.getSubSlotNames(dStr, locId, hMid, hEnd, false);
                    const prevA = listA.join('\n');
                    const prevB = listB.join('\n');

                    const applyTo = (arr) => {
                        if (locId === targetLocId) {
                            return arr.includes(canon) ? arr : [...arr, canon];
                        } else if (clearOthers) {
                            return arr.filter(n => n !== canon);
                        }
                        return arr;
                    };

                    if (isFirstHalf) listA = applyTo(listA);
                    else if (isSecondHalf) listB = applyTo(listB);
                    else { listA = applyTo(listA); listB = applyTo(listB); }

                    const nextA = listA.join('\n');
                    const nextB = listB.join('\n');
                    if (nextA === prevA && nextB === prevB) return;

                    const stateKey = `cs_${dStr}_${locId}_${hStart}`;
                    const kWhole = `${dStr}_${locId}_${hStart}_${hEnd}`;
                    const kA = `${dStr}_${locId}_${hStart}_${hMid}`;
                    const kB = `${dStr}_${locId}_${hMid}_${hEnd}`;

                    if (setsEqual(listA, listB)) {
                        delete splitHoursState[stateKey];
                        delete window._tempGridValues[kA];
                        delete window._tempGridValues[kB];
                        window._tempGridValues[kWhole] = nextA;
                        window.queueScheduleCellSync?.(dStr, locId, hStart, hEnd, nextA, syncRoleKey);
                    } else {
                        splitHoursState[stateKey] = true;
                        delete window._tempGridValues[kWhole];
                        window._tempGridValues[kA] = nextA;
                        window._tempGridValues[kB] = nextB;
                        window.queueScheduleCellSync?.(dStr, locId, hStart, hMid, nextA, syncRoleKey);
                        window.queueScheduleCellSync?.(dStr, locId, hMid, hEnd, nextB, syncRoleKey);
                    }
                });
            },


            applyRangeAction(dStr, canon, startIdx, endIdx, targetLocId, opts = {}) {
                const { batch = false } = opts || {};
                const isClean = window.currentMapRole === 'clean';
                if (!_smartCanEdit(isClean ? 'clean' : 'cs')) {
                    if (!batch) window.showToast?.('🔒 此功能未開放權限', true);
                    return false;
                }
                if (_smartIsFixedBlocked(canon, isClean)) {
                    if (!batch) window.showToast?.(`🔒 固定保護人員「${canon}」班次僅限管理員修改`, true);
                    return false;
                }
                const slots = this.getRoleSlots(isClean);
                const sIdx = Math.max(0, Math.min(startIdx, endIdx));
                const eIdx = Math.min(slots.length - 1, Math.max(startIdx, endIdx));

                if (targetLocId && targetLocId !== 'CLEAR' && !smartIsGenderAllowed(canon, targetLocId, isClean)) {
                    if (!batch) window.showToast(`⚠️ ${canon} 性別不符合「${getSmartStationLabel(targetLocId, isClean)}」規定`, true);
                    return false;
                }

                if (!batch) {
                    const lbl = targetLocId === 'CLEAR' ? `清除 ${canon}` : `${canon} → ${getSmartStationLabel(targetLocId, isClean)}`;
                    this.pushUndoSnapshot(lbl);
                }

                for (let i = sIdx; i <= eIdx; i++) {
                    const sl = slots[i];
                    this.writeMemberSubSlot(dStr, canon, sl.start, sl.end, targetLocId === 'CLEAR' ? null : targetLocId, isClean, true);
                }
                window._hasUnsavedGridEdits = true;
                if (!batch) {
                    window.SmartSchedUI?.closePopover();
                    window.SmartSchedUI?.refreshActiveView();
                }
                return true;
            },

            swapMembersRange(dStr, memberA, memberB, startIdx, endIdx) {
                const isClean = window.currentMapRole === 'clean';
                if (!_smartCanEdit(isClean ? 'clean' : 'cs')) {
                    return window.showToast?.('🔒 此功能未開放權限', true);
                }
                if (_smartIsFixedBlocked(memberA, isClean) || _smartIsFixedBlocked(memberB, isClean)) {
                    return window.showToast?.('🔒 固定保護人員禁止參與班次互換', true);
                }
                const slots = this.getRoleSlots(isClean);
                const sIdx = Math.max(0, Math.min(startIdx, endIdx));
                const eIdx = Math.min(slots.length - 1, Math.max(startIdx, endIdx));
                const matrix = this.buildDayStateMatrix(dStr, isClean);
                const rowA = matrix.memberSlots.get(memberA) || [];
                const rowB = matrix.memberSlots.get(memberB) || [];

                for (let i = sIdx; i <= eIdx; i++) {
                    const locA = (rowA[i] || [])[0] || null;
                    const locB = (rowB[i] || [])[0] || null;
                    if (locB && !smartIsGenderAllowed(memberA, locB, isClean)) {
                        return window.showToast(`⚠️ 無法互換：${memberA} 性別不符「${getSmartStationLabel(locB, isClean)}」`, true);
                    }
                    if (locA && !smartIsGenderAllowed(memberB, locA, isClean)) {
                        return window.showToast(`⚠️ 無法互換：${memberB} 性別不符「${getSmartStationLabel(locA, isClean)}」`, true);
                    }
                }

                this.pushUndoSnapshot(`互換 ${memberA} ⇄ ${memberB}`);
                for (let i = sIdx; i <= eIdx; i++) {
                    const sl = slots[i];
                    const locA = (rowA[i] || [])[0] || null;
                    const locB = (rowB[i] || [])[0] || null;
                    this.writeMemberSubSlot(dStr, memberA, sl.start, sl.end, locB, isClean, true);
                    this.writeMemberSubSlot(dStr, memberB, sl.start, sl.end, locA, isClean, true);
                }
                window._hasUnsavedGridEdits = true;
                window.SmartSchedUI?.closePopover();
                window.SmartSchedUI?.refreshActiveView();
                window.showToast(`⚡ 已互換 ${memberA} ⇄ ${memberB} (${slots[sIdx].start}–${slots[eIdx].end})`);
            },

            copyPreviousDay(targetDateStr) {
                const isClean = window.currentMapRole === 'clean';
                if (!_smartCanEdit(isClean ? 'clean' : 'cs')) {
                    return window.showToast?.('🔒 此功能未開放權限', true);
                }
                const fiveDays = window.get5DayScheduleDates();
                const idx = fiveDays.findIndex(d => d.dateStr === targetDateStr);
                const prevDateStr = idx > 0 ? fiveDays[idx - 1].dateStr : (() => {
                    const p = targetDateStr.split('-').map(Number);
                    const prev = new Date(Date.UTC(p[0], p[1] - 1, p[2]) - 86400000);
                    return `${prev.getUTCFullYear()}-${pad(prev.getUTCMonth() + 1)}-${pad(prev.getUTCDate())}`;
                })();

                const prevMatrix = this.buildDayStateMatrix(prevDateStr, isClean);
                const hasAny = prevMatrix.members.some(m => (prevMatrix.memberSlots.get(m) || []).some(arr => arr.length > 0));
                if (!hasAny) return window.showToast(`⚠️ 前一日 (${prevDateStr}) 尚無排班資料可複製`, true);

                this.pushUndoSnapshot(`複製 ${prevDateStr} 排班`);
                window.ensureDateSeededInTempGrid(targetDateStr);
                const slots = prevMatrix.slots;
                const syncRoleKey = isClean ? 'clean' : 'cs';

                // 先於記憶體按 (locId, sIdx) 聚合全員名單，一次寫入 _tempGridValues 與同步佇列（取代原本上千次逐人 writeMemberSubSlot）
                const cellNamesByLocSlot = new Map();
                prevMatrix.allLocs.forEach(locId => {
                    cellNamesByLocSlot.set(locId, slots.map(() => []));
                });
                const targetMatrixBefore = (!isClean && !window.isAdminUnlocked?.())
                    ? this.buildDayStateMatrix(targetDateStr, false)
                    : null;
                prevMatrix.members.forEach(canon => {
                    if (_smartIsFixedBlocked(canon, isClean)) return;
                    const row = prevMatrix.memberSlots.get(canon) || [];
                    row.forEach((locs, sIdx) => {
                        if (!locs.length) return;
                        locs.forEach(locId => {
                            const locArr = cellNamesByLocSlot.get(locId);
                            if (locArr && locArr[sIdx] && !locArr[sIdx].includes(canon)) {
                                locArr[sIdx].push(canon);
                            }
                        });
                    });
                });
                if (targetMatrixBefore) {
                    targetMatrixBefore.members.forEach(canon => {
                        if (!_smartIsFixedBlocked(canon, false)) return;
                        const row = targetMatrixBefore.memberSlots.get(canon) || [];
                        row.forEach((locs, sIdx) => {
                            if (!locs.length) return;
                            locs.forEach(locId => {
                                const locArr = cellNamesByLocSlot.get(locId);
                                if (locArr && locArr[sIdx] && !locArr[sIdx].includes(canon)) {
                                    locArr[sIdx].push(canon);
                                }
                            });
                        });
                    });
                }

                if (isClean) {
                    prevMatrix.allLocs.forEach(locId => {
                        const locArr = cellNamesByLocSlot.get(locId) || [];
                        slots.forEach((sl, sIdx) => {
                            const nextVal = (locArr[sIdx] || []).join('\n');
                            const k = `${targetDateStr}_${locId}_${sl.start}_${sl.end}`;
                            window._tempGridValues[k] = nextVal;
                            window.queueScheduleCellSync?.(targetDateStr, locId, sl.start, sl.end, nextVal, syncRoleKey);
                        });
                    });
                } else {
                    const setsEqual = (a, b) => {
                        if (a.length !== b.length) return false;
                        const s = new Set(a);
                        return b.every(x => s.has(x));
                    };
                    const slotIdxByStart = new Map(slots.map((sl, i) => [sl.start, i]));
                    prevMatrix.allLocs.forEach(locId => {
                        const locArr = cellNamesByLocSlot.get(locId) || [];
                        for (let h = 7; h < 22; h++) {
                            const hStart = `${pad(h)}:00`, hMid = `${pad(h)}:30`, hEnd = `${pad(h + 1)}:00`;
                            const idxA = slotIdxByStart.get(hStart);
                            const idxB = slotIdxByStart.get(hMid);
                            const listA = idxA !== undefined ? (locArr[idxA] || []) : [];
                            const listB = idxB !== undefined ? (locArr[idxB] || []) : [];
                            const nextA = listA.join('\n');
                            const nextB = listB.join('\n');
                            const stateKey = `cs_${targetDateStr}_${locId}_${hStart}`;
                            const kWhole = `${targetDateStr}_${locId}_${hStart}_${hEnd}`;
                            const kA = `${targetDateStr}_${locId}_${hStart}_${hMid}`;
                            const kB = `${targetDateStr}_${locId}_${hMid}_${hEnd}`;
                            if (setsEqual(listA, listB)) {
                                delete splitHoursState[stateKey];
                                delete window._tempGridValues[kA];
                                delete window._tempGridValues[kB];
                                window._tempGridValues[kWhole] = nextA;
                                window.queueScheduleCellSync?.(targetDateStr, locId, hStart, hEnd, nextA, syncRoleKey);
                            } else {
                                splitHoursState[stateKey] = true;
                                delete window._tempGridValues[kWhole];
                                window._tempGridValues[kA] = nextA;
                                window._tempGridValues[kB] = nextB;
                                window.queueScheduleCellSync?.(targetDateStr, locId, hStart, hMid, nextA, syncRoleKey);
                                window.queueScheduleCellSync?.(targetDateStr, locId, hMid, hEnd, nextB, syncRoleKey);
                            }
                        }
                    });
                }

                window._hasUnsavedGridEdits = true;
                window.SmartSchedUI?.refreshActiveView();
                window.showToast(`📋 已複製 ${prevDateStr} 排班至 ${targetDateStr}（可按復原取消）`);
            },

            getStationSlotQuota(locId, sM, eM, isClean = (window.currentMapRole === 'clean')) {
                if (isClean) {
                    const isEarlyMorning = sM >= 390 && eM <= 480;
                    const isEveningGardenClosed = sM >= 1140;
                    const isNightMaleToiletClosed = sM >= 1200;
                    const isFishPeak = (sM >= 780 && eM <= 900) || (sM >= 1140);
                    if (locId === 'pt_3') {
                        return isEveningGardenClosed ? { min: 0, max: 0, closed: true } : { min: 1, max: 1, closed: false };
                    }
                    if (locId === 'pt_8') {
                        return isNightMaleToiletClosed ? { min: 0, max: 0, closed: true } : { min: 1, max: 1, closed: false };
                    }
                    if (locId === 'pt_9' || locId === 'pt_1') {
                        return { min: 1, max: 1, closed: false };
                    }
                    if (locId === 'pt_4') {
                        return { min: isEarlyMorning ? 3 : 2, max: isFishPeak ? 99 : 3, closed: false };
                    }
                    if (locId === 'pt_6' || locId === 'pt_7') {
                        return { min: 0, max: 99, closed: false };
                    }
                    return { min: 0, max: 2, closed: false };
                }
                if (locId === 'pt_3' || locId === 'pt_4' || locId === 'pt_5') {
                    return sM < 1170 ? { min: 1, max: 1, closed: false } : { min: 0, max: 0, closed: true };
                }
                if (locId === 'pt_2' || locId === 'pt_6') {
                    return sM >= 1170 ? { min: 1, max: 1, closed: false } : { min: 0, max: 0, closed: true };
                }
                if (locId === 'pt_1' || locId === 'pt_7') {
                    return { min: 0, max: 99, closed: false };
                }
                return { min: 0, max: 2, closed: false };
            },

            getSlotRequiredList(sl, isClean = (window.currentMapRole === 'clean')) {
                const sM = smartToMins(sl.start), eM = smartToMins(sl.end);
                const order = isClean ? ['pt_8', 'pt_9', 'pt_1', 'pt_3', 'pt_4'] : ['pt_3', 'pt_4', 'pt_5', 'pt_2', 'pt_6'];
                return order
                    .map(locId => {
                        const q = this.getStationSlotQuota(locId, sM, eM, isClean);
                        return { locId, min: q.min, max: q.max, closed: q.closed };
                    })
                    .filter(r => r.min > 0);
            },

            getMemberTargetRestMins(canon, dStr, shiftIvs, isClean, rawName = '') {
                const prof = window.getMemberProfile ? window.getMemberProfile(canon) : {};
                const ivs = shiftIvs || [];
                const totalShiftMins = ivs.reduce((s, [a, b]) => s + Math.max(0, b - a), 0);
                if (totalShiftMins < 240) return 0;

                if (!isClean) {
                    const dayRoster = (window.csWeeklyRosterStore && window.csWeeklyRosterStore[dStr]) || {};
                    let shiftId = dayRoster[canon] || (rawName ? dayRoster[rawName] : undefined);
                    if (!shiftId && window.resolveMemberIdentity) {
                        for (const k of Object.keys(dayRoster)) {
                            if (window.resolveMemberIdentity(k) === canon) {
                                shiftId = dayRoster[k];
                                break;
                            }
                        }
                    }
                    const presets = window.getCsShiftPresets ? window.getCsShiftPresets() : [];
                    const matched = presets.find(p => p.id === shiftId);
                    if (matched && matched.rest) {
                        const m = String(matched.rest).match(/(\d+(?:\.\d+)?)/);
                        if (m) return Math.round(parseFloat(m[1]) * 60);
                    }
                }
                const special = (prof.futureSchedules || []).find(sc => sc.date === dStr);
                if (special && (special.restDurationNum !== undefined || (special.restHours !== undefined && special.restHours !== ''))) {
                    const spVal = special.restDurationNum !== undefined ? parseFloat(special.restDurationNum) : parseFloat(special.restHours);
                    if (!isNaN(spVal) && spVal >= 0) return Math.round(spVal * 60);
                }
                if (prof.fixedRestHours !== undefined && prof.fixedRestHours !== '') {
                    const n = parseFloat(prof.fixedRestHours);
                    if (!isNaN(n) && n >= 0) return Math.round(n * 60);
                }
                if (isClean) {
                    if (totalShiftMins >= 13 * 60) return 240;
                    if (totalShiftMins >= 11 * 60) return 180;
                    if (totalShiftMins >= 6 * 60) return 60;
                    return 0;
                }
                if (totalShiftMins >= 11 * 60) return 120;
                if (totalShiftMins >= 6 * 60) return 60;
                return 0;
            },

            splitRestBlocks(totalMins) {
                const rem = Math.floor(Math.max(0, Number(totalMins) || 0) / 30) * 30;
                if (rem < 30) return [];
                if (rem === 30) return [30];
                if (rem === 60) return [60];
                if (rem === 90) return [60, 30];
                if (rem === 120) return [60, 60];
                if (rem === 150) return [90, 60];
                if (rem === 180) return [120, 60];
                if (rem === 210) return [120, 90];
                if (rem === 240) return [120, 120];
                const out = [];
                let left = rem;
                while (left > 120) {
                    out.push(120);
                    left -= 120;
                }
                if (left >= 30) out.push(left);
                return out;
            },

            parseIdealRestPairs(idealRestTime) {
                if (!idealRestTime) return [];
                const pairs = [];
                const re = /(\d{1,2}:\d{2})\s*[-~至]\s*(\d{1,2}:\d{2})/g;
                let m;
                while ((m = re.exec(String(idealRestTime))) !== null) {
                    const s = smartToMins(m[1]), e = smartToMins(m[2]);
                    if (e > s) pairs.push([s, e]);
                }
                return pairs;
            },

            pickBestRestSlotIdxs(dStr, canon, needMins, isClean, matrix, restrictRange = null) {
                const roleKey = isClean ? 'clean' : 'cs';
                const slots = matrix.slots;
                const sw = window.getMemberShiftWindowOnDate(canon, dStr, isClean);
                if (sw.isOff || !sw.intervals?.length || needMins < 30) {
                    return { idxs: [], ranges: [], addedMins: 0 };
                }
                const prof = window.getMemberProfile ? window.getMemberProfile(canon) : {};
                const gender = prof.gender || '女';
                const stats = window.SchedLearning.getMemberStats(roleKey, canon);
                const favRestMins = stats.favoriteRestHour ? smartToMins(stats.favoriteRestHour) : null;
                const row = matrix.memberSlots.get(canon) || [];

                const forbiddenRest = isClean
                    ? [[0, 480], [780, 900], [1140, 1320]]
                    : [[780, 900], [1140, 1320]];
                const isForbidden = (sM, eM) => forbiddenRest.some(([a, b]) => sM < b && eM > a);

                const inShift = slots.map((sl, i) => {
                    const sM = smartToMins(sl.start), eM = smartToMins(sl.end);
                    return sw.intervals.some(([a, b]) => sM >= a && eM <= b);
                });

                const restLoad = slots.map((_, i) => (matrix.stationCounts['pt_7']?.[i] || []).length);
                const genderAvail = slots.map(() => 0);
                const genderRest = slots.map(() => 0);
                matrix.members.forEach(m => {
                    if ((window.getMemberProfile(m)?.gender || '女') !== gender) return;
                    const msw = window.getMemberShiftWindowOnDate(m, dStr, isClean);
                    if (msw.isOff) return;
                    const mRow = matrix.memberSlots.get(m) || [];
                    slots.forEach((sl, i) => {
                        const sM = smartToMins(sl.start), eM = smartToMins(sl.end);
                        if (msw.intervals.some(([a, b]) => sM >= a && eM <= b)) {
                            genderAvail[i]++;
                            if ((mRow[i] || []).includes('pt_7')) genderRest[i]++;
                        }
                    });
                });

                const pickedSet = new Set();
                const pickedRanges = [];
                let remaining = Math.round(needMins / 30) * 30;

                const canUseIdx = (i) => {
                    if (i < 0 || i >= slots.length) return false;
                    if (!inShift[i] || pickedSet.has(i)) return false;
                    if ((row[i] || []).includes('pt_7')) return false;
                    if (restrictRange && (i < restrictRange[0] || i > restrictRange[1])) return false;
                    return true;
                };

                const idealPairs = this.parseIdealRestPairs(prof.idealRestTime);
                for (const [rs, re] of idealPairs) {
                    if (remaining < 30) break;
                    if (isForbidden(rs, re)) continue;
                    const idxs = [];
                    slots.forEach((sl, i) => {
                        const sM = smartToMins(sl.start), eM = smartToMins(sl.end);
                        if (sM >= rs && eM <= re && canUseIdx(i)) idxs.push(i);
                    });
                    const dur = idxs.reduce((sum, i) => sum + (smartToMins(slots[i].end) - smartToMins(slots[i].start)), 0);
                    if (idxs.length && dur === (re - rs) && dur <= remaining + 30) {
                        idxs.forEach(i => { pickedSet.add(i); restLoad[i]++; genderRest[i]++; });
                        pickedRanges.push([slots[idxs[0]].start, slots[idxs[idxs.length - 1]].end, rs]);
                        remaining -= dur;
                    }
                }

                const blocks = this.splitRestBlocks(remaining);
                blocks.forEach((segMins, bIdx) => {
                    if (remaining < 30) return;
                    const actualSeg = Math.min(segMins, remaining);
                    let bestStart = -1, bestEnd = -1, bestCost = Infinity;
                    const idealFallback = blocks.length > 1
                        ? (bIdx === 0 ? 600 : 960)
                        : (sw.intervals[0][0] <= 540 ? 660 : 960);
                    const anchorMins = (bIdx === 0 && favRestMins !== null && !isForbidden(favRestMins, favRestMins + actualSeg))
                        ? favRestMins
                        : idealFallback;

                    for (let i = 0; i < slots.length; i++) {
                        const sM = smartToMins(slots[i].start);
                        let accMins = 0;
                        let endIdx = i;
                        let ok = true;
                        while (endIdx < slots.length) {
                            if (!canUseIdx(endIdx)) { ok = false; break; }
                            if (endIdx > i && slots[endIdx - 1].end !== slots[endIdx].start) { ok = false; break; }
                            const slDur = smartToMins(slots[endIdx].end) - smartToMins(slots[endIdx].start);
                            accMins += slDur;
                            if (accMins >= actualSeg) break;
                            endIdx++;
                        }
                        if (!ok || endIdx >= slots.length || accMins !== actualSeg) continue;
                        const eM = smartToMins(slots[endIdx].end);
                        if (eM - sM !== actualSeg) continue;
                        if (isForbidden(sM, eM)) continue;
                        if (pickedRanges.some(([, , cs]) => Math.abs(sM - cs) < 150)) continue;

                        let cost = 0;
                        if (sM % 60 !== 0 && actualSeg >= 60) cost += 26;
                        const isEdge = (i === 0 || !inShift[i - 1]) || (endIdx + 1 >= slots.length || !inShift[endIdx + 1]);
                        if (isEdge) cost += 42;

                        for (let k = i; k <= endIdx; k++) {
                            cost += restLoad[k] * 95;
                            if (isClean) {
                                const rem = genderAvail[k] - genderRest[k] - 1;
                                if (gender === '男' && rem <= 0) cost += 6000;
                                if (gender === '女' && rem <= 1) cost += (rem <= 0 ? 8000 : 3500);
                            }
                        }
                        cost += Math.abs(sM - anchorMins) * ((bIdx === 0 && favRestMins !== null) ? 0.55 : 0.25);

                        if (cost < bestCost) {
                            bestCost = cost;
                            bestStart = i;
                            bestEnd = endIdx;
                        }
                    }

                    if (bestStart !== -1 && bestEnd >= bestStart) {
                        const sM = smartToMins(slots[bestStart].start);
                        for (let k = bestStart; k <= bestEnd; k++) {
                            pickedSet.add(k);
                            restLoad[k]++;
                            genderRest[k]++;
                        }
                        pickedRanges.push([slots[bestStart].start, slots[bestEnd].end, sM]);
                        remaining -= actualSeg;
                    }
                });

                const idxs = Array.from(pickedSet).sort((a, b) => a - b);
                const addedMins = idxs.reduce((sum, i) => sum + (smartToMins(slots[i].end) - smartToMins(slots[i].start)), 0);
                return {
                    idxs,
                    ranges: pickedRanges.map(([s, e]) => [s, e]),
                    addedMins
                };
            },

            assignGapCandidate(dStr, canon, startIdx, endIdx, locId, withAutoRest = true) {
                const isClean = window.currentMapRole === 'clean';
                if (!_smartCanEdit(isClean ? 'clean' : 'cs')) {
                    return window.showToast?.('🔒 此功能未開放權限', true);
                }
                if (_smartIsFixedBlocked(canon, isClean)) {
                    return window.showToast?.(`🔒 固定保護人員「${canon}」班次僅限管理員修改`, true);
                }
                const slots = this.getRoleSlots(isClean);
                const sIdx = Math.max(0, Math.min(startIdx, endIdx));
                const eIdx = Math.min(slots.length - 1, Math.max(startIdx, endIdx));

                if (locId && locId !== 'CLEAR' && !smartIsGenderAllowed(canon, locId, isClean)) {
                    return window.showToast(`⚠️ ${canon} 性別不符合「${getSmartStationLabel(locId, isClean)}」規定`, true);
                }

                const sw = window.getMemberShiftWindowOnDate(canon, dStr, isClean);
                const matrixBefore = this.buildDayStateMatrix(dStr, isClean);
                const rowBefore = matrixBefore.memberSlots.get(canon) || [];

                const targetIdxs = [];
                for (let i = sIdx; i <= eIdx; i++) {
                    const sM = smartToMins(slots[i].start), eM = smartToMins(slots[i].end);
                    const inShift = !sw.isOff && sw.intervals.some(([a, b]) => sM >= a && eM <= b);
                    if (!inShift) continue;
                    if (locId !== 'pt_7' && (rowBefore[i] || []).includes('pt_7')) continue;
                    targetIdxs.push(i);
                }

                if (!targetIdxs.length) {
                    return window.showToast(`⚠️ ${canon} 在此時段沒有可指派的上班格`, true);
                }

                this.pushUndoSnapshot(`補位 ${canon} → ${getSmartStationLabel(locId, isClean)}`);
                targetIdxs.forEach(i => {
                    const sl = slots[i];
                    this.writeMemberSubSlot(dStr, canon, sl.start, sl.end, locId, isClean, true);
                });

                let restRanges = [];
                if (withAutoRest && locId !== 'pt_7' && !sw.isOff) {
                    const targetRest = this.getMemberTargetRestMins(canon, dStr, sw.intervals, isClean);
                    const matrixMid = this.buildDayStateMatrix(dStr, isClean);
                    const rowMid = matrixMid.memberSlots.get(canon) || [];
                    let curRestMins = 0;
                    slots.forEach((sl, i) => {
                        if ((rowMid[i] || []).includes('pt_7')) {
                            curRestMins += (smartToMins(sl.end) - smartToMins(sl.start));
                        }
                    });
                    const lackMins = targetRest - curRestMins;
                    const assignedDur = targetIdxs.reduce((sum, i) => sum + (smartToMins(slots[i].end) - smartToMins(slots[i].start)), 0);
                    if (lackMins >= 30 && assignedDur >= 180) {
                        let picked = this.pickBestRestSlotIdxs(dStr, canon, lackMins, isClean, matrixMid, [targetIdxs[0], targetIdxs[targetIdxs.length - 1]]);
                        if (picked.addedMins < lackMins) {
                            picked = this.pickBestRestSlotIdxs(dStr, canon, lackMins, isClean, matrixMid, null);
                        }
                        picked.idxs.forEach(i => {
                            const sl = slots[i];
                            this.writeMemberSubSlot(dStr, canon, sl.start, sl.end, 'pt_7', isClean, true);
                        });
                        restRanges = picked.ranges;
                    }
                }

                window._hasUnsavedGridEdits = true;
                window.SmartSchedUI?.closePopover();
                window.SmartSchedUI?.refreshActiveView();

                const spanLabel = `${slots[targetIdxs[0]].start}–${slots[targetIdxs[targetIdxs.length - 1]].end}`;
                const restSuffix = restRanges.length
                    ? `，並自動排休 ${restRanges.map(([s, e]) => `${s}-${e}`).join('、')}`
                    : '';
                window.showToast(`✅ 已指派 ${canon} → ${getSmartStationLabel(locId, isClean)} (${spanLabel})${restSuffix}`);
            },

            autoFillMemberRest(dStr, canon, opts = {}) {
                const { batch = false } = opts || {};
                const isClean = window.currentMapRole === 'clean';
                if (!_smartCanEdit(isClean ? 'clean' : 'cs')) {
                    if (!batch) window.showToast?.('🔒 此功能未開放權限', true);
                    return false;
                }
                if (_smartIsFixedBlocked(canon, isClean)) {
                    if (!batch) window.showToast?.(`🔒 固定保護人員「${canon}」休息時段僅限管理員修改`, true);
                    return false;
                }
                const matrix = this.buildDayStateMatrix(dStr, isClean);
                const sw = window.getMemberShiftWindowOnDate(canon, dStr, isClean);
                if (sw.isOff) {
                    if (!batch) window.showToast(`⚠️ ${canon} 今日為例休`, true);
                    return false;
                }
                const targetRest = this.getMemberTargetRestMins(canon, dStr, sw.intervals, isClean);
                const row = matrix.memberSlots.get(canon) || [];
                let curRest = 0;
                matrix.slots.forEach((sl, i) => {
                    if ((row[i] || []).includes('pt_7')) curRest += (smartToMins(sl.end) - smartToMins(sl.start));
                });
                const lackMins = targetRest - curRest;
                if (lackMins < 30) {
                    if (!batch) window.showToast(`✅ ${canon} 休息時間已足夠 (${curRest / 60}h)`);
                    return false;
                }

                const picked = this.pickBestRestSlotIdxs(dStr, canon, lackMins, isClean, matrix, null);
                if (!picked.idxs.length) {
                    if (!batch) window.showToast(`⚠️ 找不到 ${canon} 可安排的合法休息時段`, true);
                    return false;
                }

                if (!batch) this.pushUndoSnapshot(`補排休息 ${canon}`);
                picked.idxs.forEach(i => {
                    const sl = matrix.slots[i];
                    this.writeMemberSubSlot(dStr, canon, sl.start, sl.end, 'pt_7', isClean, true);
                });
                window._hasUnsavedGridEdits = true;
                if (!batch) {
                    window.SmartSchedUI?.refreshActiveView();
                    window.showToast(`☕ 已為 ${canon} 補排休息：${picked.ranges.map(([s, e]) => `${s}–${e}`).join('、')}`);
                }
                return true;
            },


            assignWholeRowToStation(dStr, canon, locId, scope = 'full', withAutoRest = true) {
                const isClean = window.currentMapRole === 'clean';
                if (!_smartCanEdit(isClean ? 'clean' : 'cs')) {
                    return window.showToast?.('🔒 此功能未開放權限', true);
                }
                if (_smartIsFixedBlocked(canon, isClean)) {
                    return window.showToast?.(`🔒 固定保護人員「${canon}」班次僅限管理員修改`, true);
                }
                const slots = this.getRoleSlots(isClean);
                const sw = window.getMemberShiftWindowOnDate(canon, dStr, isClean);
                if (sw.isOff || !sw.intervals?.length) {
                    return window.showToast(`⚠️ ${canon} 今日為例休，無上班時段可排`, true);
                }

                if (locId === 'AUTO_REST' || locId === 'pt_7') {
                    return this.autoFillMemberRest(dStr, canon);
                }

                const matchScope = (sl) => {
                    const sM = smartToMins(sl.start);
                    const eM = smartToMins(sl.end);
                    const eveCut = isClean ? 1140 : 1170;
                    if (scope === 'morning') return eM <= 780;
                    if (scope === 'afternoon') return sM >= 780 && eM <= eveCut;
                    if (scope === 'evening') return sM >= eveCut;
                    return true;
                };

                const inShiftIdxs = [];
                slots.forEach((sl, i) => {
                    const sM = smartToMins(sl.start), eM = smartToMins(sl.end);
                    if (sw.intervals.some(([a, b]) => sM >= a && eM <= b) && matchScope(sl)) {
                        inShiftIdxs.push(i);
                    }
                });

                const scopeLabels = { full: '整班', morning: '早段', afternoon: '午段', evening: '晚段', single: '單格' };
                const isMatrixView = this.subView !== 'cards';
                const scopeLabel = scopeLabels[scope] || '整班';

                if (!inShiftIdxs.length) {
                    return window.showToast(`⚠️ ${canon} 在【${scopeLabel}】沒有上班時段`, true);
                }

                if (locId === 'CLEAR') {
                    this.pushUndoSnapshot(`清空 ${canon} (${scopeLabel})`);
                    inShiftIdxs.forEach(i => {
                        const sl = slots[i];
                        this.writeMemberSubSlot(dStr, canon, sl.start, sl.end, null, isClean, true);
                    });
                    window._hasUnsavedGridEdits = true;
                    window.SmartSchedUI?.closePopover();
                    window.SmartSchedUI?.refreshActiveView();
                    window.showToast(`🧹 已清空 ${canon} 的${scopeLabel}排班`);
                    return;
                }

                if (!smartIsGenderAllowed(canon, locId, isClean)) {
                    return window.showToast(`⛔ ${canon} 性別不符合「${getSmartStationLabel(locId, isClean)}」規定`, true);
                }

                const matrixBefore = this.buildDayStateMatrix(dStr, isClean);
                const rowBefore = matrixBefore.memberSlots.get(canon) || [];

                this.pushUndoSnapshot(`排整行：${canon} → ${getSmartStationLabel(locId, isClean)} (${scopeLabel})`);
                inShiftIdxs.forEach(i => {
                    if ((rowBefore[i] || []).includes('pt_7')) return;
                    const sl = slots[i];
                    this.writeMemberSubSlot(dStr, canon, sl.start, sl.end, locId, isClean, true);
                });

                let restRanges = [];
                if (withAutoRest) {
                    const targetRest = this.getMemberTargetRestMins(canon, dStr, sw.intervals, isClean);
                    const matrixMid = this.buildDayStateMatrix(dStr, isClean);
                    const rowMid = matrixMid.memberSlots.get(canon) || [];
                    let curRest = 0;
                    slots.forEach((sl, i) => {
                        if ((rowMid[i] || []).includes('pt_7')) curRest += (smartToMins(sl.end) - smartToMins(sl.start));
                    });
                    const lackMins = targetRest - curRest;
                    if (lackMins >= 30 && (scope === 'full' || inShiftIdxs.length >= 6)) {
                        const rangeRestrict = scope === 'full' ? null : [inShiftIdxs[0], inShiftIdxs[inShiftIdxs.length - 1]];
                        let picked = this.pickBestRestSlotIdxs(dStr, canon, lackMins, isClean, matrixMid, rangeRestrict);
                        if (scope === 'full' && picked.addedMins < lackMins) {
                            picked = this.pickBestRestSlotIdxs(dStr, canon, lackMins, isClean, matrixMid, null);
                        }
                        picked.idxs.forEach(i => {
                            const sl = slots[i];
                            this.writeMemberSubSlot(dStr, canon, sl.start, sl.end, 'pt_7', isClean, true);
                        });
                        restRanges = picked.ranges;
                    }
                }

                window._hasUnsavedGridEdits = true;
                window.SmartSchedUI?.closePopover();
                window.SmartSchedUI?.refreshActiveView();
                const restSuffix = restRanges.length
                    ? ` ＋ 休 ${restRanges.map(([s, e]) => `${s}-${e}`).join('、')}`
                    : '';
                window.showToast(`🎯 已排入：${canon} (${scopeLabel}) → ${getSmartStationLabel(locId, isClean)}${restSuffix}`);
            },

            swapWholeDayMembers(dStr, memberA, memberB, scope = 'full') {
                if (!memberA || !memberB || memberA === memberB) return;
                const isClean = window.currentMapRole === 'clean';
                if (!_smartCanEdit(isClean ? 'clean' : 'cs')) {
                    return window.showToast?.('🔒 此功能未開放權限', true);
                }
                if (_smartIsFixedBlocked(memberA, isClean) || _smartIsFixedBlocked(memberB, isClean)) {
                    return window.showToast?.('🔒 固定保護人員禁止參與整日對調', true);
                }
                const slots = this.getRoleSlots(isClean);
                const matrix = this.buildDayStateMatrix(dStr, isClean);
                const rowA = matrix.memberSlots.get(memberA) || [];
                const rowB = matrix.memberSlots.get(memberB) || [];
                const swA = window.getMemberShiftWindowOnDate(memberA, dStr, isClean);
                const swB = window.getMemberShiftWindowOnDate(memberB, dStr, isClean);
                if (swA.isOff || swB.isOff) {
                    return window.showToast('⚠️ 例休人員無法進行互換', true);
                }

                const inShiftA = slots.map(sl => swA.intervals.some(([a, b]) => smartToMins(sl.start) >= a && smartToMins(sl.end) <= b));
                const inShiftB = slots.map(sl => swB.intervals.some(([a, b]) => smartToMins(sl.start) >= a && smartToMins(sl.end) <= b));
                const sameShift = inShiftA.every((v, i) => v === inShiftB[i]);

                if (sameShift) {
                    for (let i = 0; i < slots.length; i++) {
                        if (!inShiftA[i]) continue;
                        const locA = (rowA[i] || [])[0] || null;
                        const locB = (rowB[i] || [])[0] || null;
                        if (locB && !smartIsGenderAllowed(memberA, locB, isClean)) {
                            return window.showToast(`⛔ 無法互換：${memberA} 性別不符「${getSmartStationLabel(locB, isClean)}」`, true);
                        }
                        if (locA && !smartIsGenderAllowed(memberB, locA, isClean)) {
                            return window.showToast(`⛔ 無法互換：${memberB} 性別不符「${getSmartStationLabel(locA, isClean)}」`, true);
                        }
                    }
                    this.pushUndoSnapshot(`互換排班：${memberA} ⇄ ${memberB}`);
                    for (let i = 0; i < slots.length; i++) {
                        if (!inShiftA[i]) continue;
                        const locA = (rowA[i] || [])[0] || null;
                        const locB = (rowB[i] || [])[0] || null;
                        this.writeMemberSubSlot(dStr, memberA, slots[i].start, slots[i].end, locB, isClean, true);
                        this.writeMemberSubSlot(dStr, memberB, slots[i].start, slots[i].end, locA, isClean, true);
                    }
                } else {
                    const mainLocOf = (row) => {
                        const cnt = {};
                        row.forEach(locs => {
                            const l = (locs || []).find(x => x && x !== 'pt_7');
                            if (l) cnt[l] = (cnt[l] || 0) + 1;
                        });
                        const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
                        return top ? top[0] : null;
                    };
                    const mainA = mainLocOf(rowA);
                    const mainB = mainLocOf(rowB);
                    if (!mainA && !mainB) return window.showToast('⚠️ 兩位成員目前都尚未排班，無崗位可互換', true);
                    if (mainB && !smartIsGenderAllowed(memberA, mainB, isClean)) {
                        return window.showToast(`⛔ 無法互換：${memberA} 性別不符「${getSmartStationLabel(mainB, isClean)}」`, true);
                    }
                    if (mainA && !smartIsGenderAllowed(memberB, mainA, isClean)) {
                        return window.showToast(`⛔ 無法互換：${memberB} 性別不符「${getSmartStationLabel(mainA, isClean)}」`, true);
                    }
                    this.pushUndoSnapshot(`互換主崗：${memberA} ⇄ ${memberB}`);
                    slots.forEach((sl, i) => {
                        if (inShiftA[i] && !(rowA[i] || []).includes('pt_7')) {
                            this.writeMemberSubSlot(dStr, memberA, sl.start, sl.end, mainB, isClean, true);
                        }
                        if (inShiftB[i] && !(rowB[i] || []).includes('pt_7')) {
                            this.writeMemberSubSlot(dStr, memberB, sl.start, sl.end, mainA, isClean, true);
                        }
                    });
                }

                window._hasUnsavedGridEdits = true;
                window.SmartSchedUI?.closePopover();
                window.SmartSchedUI?.refreshActiveView();
                window.showToast(`⇄ 已互換排班：${memberA} ⇄ ${memberB}`);
            },

            moveMemberRestToHour(dStr, canon, startHourStr, durMins = 60) {
                const isClean = window.currentMapRole === 'clean';
                if (!_smartCanEdit(isClean ? 'clean' : 'cs')) {
                    return window.showToast?.('🔒 此功能未開放權限', true);
                }
                if (_smartIsFixedBlocked(canon, isClean)) {
                    return window.showToast?.(`🔒 固定保護人員「${canon}」休息時段僅限管理員修改`, true);
                }
                const slots = this.getRoleSlots(isClean);
                const sw = window.getMemberShiftWindowOnDate(canon, dStr, isClean);
                if (sw.isOff || !sw.intervals?.length) {
                    return window.showToast(`⚠️ ${canon} 今日為例休`, true);
                }
                const sM = smartToMins(startHourStr);
                const eM = sM + durMins;
                const forbidden = isClean ? [[0, 480], [780, 900], [1140, 1320]] : [[780, 900], [1140, 1320]];
                if (forbidden.some(([a, b]) => sM < b && eM > a)) {
                    return window.showToast(`⚠️ ${startHourStr}–${smartMinsToStr(eM)} 為大清／禁休時段`, true);
                }
                const targetIdxs = [];
                slots.forEach((sl, i) => {
                    const sm = smartToMins(sl.start), em = smartToMins(sl.end);
                    if (sm >= sM && em <= eM && sw.intervals.some(([a, b]) => sm >= a && em <= b)) {
                        targetIdxs.push(i);
                    }
                });
                const coveredDur = targetIdxs.reduce((s, i) => s + (smartToMins(slots[i].end) - smartToMins(slots[i].start)), 0);
                if (!targetIdxs.length || coveredDur < durMins) {
                    return window.showToast(`⚠️ ${canon} 在 ${startHourStr}–${smartMinsToStr(eM)} 非完整上班時段`, true);
                }

                const matrix = this.buildDayStateMatrix(dStr, isClean);
                const row = matrix.memberSlots.get(canon) || [];
                const targetRest = this.getMemberTargetRestMins(canon, dStr, sw.intervals, isClean);

                const workCnt = {};
                const restBlocks = [];
                let curRest = null;
                let curRestMins = 0;
                slots.forEach((sl, i) => {
                    const locs = row[i] || [];
                    if (locs.includes('pt_7')) {
                        curRestMins += (smartToMins(sl.end) - smartToMins(sl.start));
                        if (curRest && curRest.eIdx === i - 1) curRest.eIdx = i;
                        else { if (curRest) restBlocks.push(curRest); curRest = { sIdx: i, eIdx: i }; }
                    } else {
                        if (curRest) { restBlocks.push(curRest); curRest = null; }
                        const w = locs.find(l => l && l !== 'pt_7');
                        if (w) workCnt[w] = (workCnt[w] || 0) + 1;
                    }
                });
                if (curRest) restBlocks.push(curRest);
                const mainWorkLoc = Object.entries(workCnt).sort((a, b) => b[1] - a[1])[0]?.[0] || null;

                const alreadyRestingTarget = targetIdxs.every(i => (row[i] || []).includes('pt_7'));
                this.pushUndoSnapshot(`調整休息：${canon} (${startHourStr})`);
                if (alreadyRestingTarget) {
                    targetIdxs.forEach(i => {
                        this.writeMemberSubSlot(dStr, canon, slots[i].start, slots[i].end, mainWorkLoc, isClean, true);
                    });
                    window._hasUnsavedGridEdits = true;
                    window.SmartSchedUI?.closePopover();
                    window.SmartSchedUI?.refreshActiveView();
                    window.showToast(`☕ 已取消 ${canon} ${startHourStr}–${smartMinsToStr(eM)} 休息`);
                    return;
                }

                if (restBlocks.length && curRestMins >= targetRest && targetRest > 0) {
                    const targetSet = new Set(targetIdxs);
                    const needFree = targetIdxs.filter(i => !(row[i] || []).includes('pt_7')).length;
                    if (needFree > 0) {
                        const tMid = (targetIdxs[0] + targetIdxs[targetIdxs.length - 1]) / 2;
                        const sortedBlks = [...restBlocks].sort((a, b) => Math.abs((a.sIdx + a.eIdx) / 2 - tMid) - Math.abs((b.sIdx + b.eIdx) / 2 - tMid));
                        let leftToFree = needFree;
                        for (const blk of sortedBlks) {
                            if (leftToFree <= 0) break;
                            const fromRight = tMid <= (blk.sIdx + blk.eIdx) / 2;
                            if (fromRight) {
                                for (let i = blk.eIdx; i >= blk.sIdx && leftToFree > 0; i--) {
                                    if (targetSet.has(i)) continue;
                                    this.writeMemberSubSlot(dStr, canon, slots[i].start, slots[i].end, mainWorkLoc, isClean, true);
                                    leftToFree--;
                                }
                            } else {
                                for (let i = blk.sIdx; i <= blk.eIdx && leftToFree > 0; i++) {
                                    if (targetSet.has(i)) continue;
                                    this.writeMemberSubSlot(dStr, canon, slots[i].start, slots[i].end, mainWorkLoc, isClean, true);
                                    leftToFree--;
                                }
                            }
                        }
                    }
                }
                targetIdxs.forEach(i => {
                    this.writeMemberSubSlot(dStr, canon, slots[i].start, slots[i].end, 'pt_7', isClean, true);
                });

                window._hasUnsavedGridEdits = true;
                window.SmartSchedUI?.closePopover();
                window.SmartSchedUI?.refreshActiveView();
                window.showToast(`☕ 已將 ${canon} 休息設為 ${startHourStr}–${smartMinsToStr(eM)}`);
            },

            removeMemberFromStation(dStr, canon, locId) {
                const isClean = window.currentMapRole === 'clean';
                if (!_smartCanEdit(isClean ? 'clean' : 'cs')) {
                    return window.showToast?.('🔒 此功能未開放權限', true);
                }
                if (_smartIsFixedBlocked(canon, isClean)) {
                    return window.showToast?.(`🔒 固定保護人員「${canon}」班次僅限管理員修改`, true);
                }
                const slots = this.getRoleSlots(isClean);
                const matrix = this.buildDayStateMatrix(dStr, isClean);
                const row = matrix.memberSlots.get(canon) || [];
                const hitIdxs = [];
                row.forEach((locs, i) => { if ((locs || []).includes(locId)) hitIdxs.push(i); });
                if (!hitIdxs.length) return;
                this.pushUndoSnapshot(`移出崗位：${canon} (${getSmartStationLabel(locId, isClean)})`);
                hitIdxs.forEach(i => {
                    const sl = slots[i];
                    this.writeMemberSubSlot(dStr, canon, sl.start, sl.end, null, isClean, true);
                });
                window._hasUnsavedGridEdits = true;
                window.SmartSchedUI?.closePopover();
                window.SmartSchedUI?.refreshActiveView();
                window.showToast(`➖ 已將 ${canon} 從「${getSmartStationLabel(locId, isClean)}」移出`);
            },

            fillRemainingGapsOnly(dStr) {
                const isClean = window.currentMapRole === 'clean';
                const roleKey = isClean ? 'clean' : 'cs';
                if (!_smartCanEdit(roleKey)) {
                    return window.showToast?.('🔒 此功能未開放權限', true);
                }
                const health0 = this.analyzeDayHealth(dStr, isClean);
                const gaps0 = health0.issues.filter(i => i.type === 'gap');
                if (!gaps0.length) {
                    return window.showToast('✅ 所有必守崗位都已經夠人了！');
                }

                window.ensureDateSeededInTempGrid(dStr);
                const backupTemp = { ...(window._tempGridValues || {}) };
                const backupSplit = { ...(splitHoursState || {}) };
                const rawSteps = [];

                try {
                    let curHealth = health0;
                    for (let step = 0; step < 30; step++) {
                        const health = step === 0 ? curHealth : this.analyzeDayHealth(dStr, isClean);
                        curHealth = health;
                        const gap = health.issues.find(i => i.type === 'gap');
                        if (!gap) break;
                        const matrix = health.matrix || this.buildDayStateMatrix(dStr, isClean);
                        const slots = matrix.slots;
                        const pKey = getSmartPeriodKey(smartToMins(slots[gap.sIdx].start));
                        let best = null;
                        matrix.members.forEach(canon => {
                            if (!isClean && this.isProtectedFixedCsMember(canon)) return;
                            if (!smartIsGenderAllowed(canon, gap.locId, isClean)) return;
                            const sw = window.getMemberShiftWindowOnDate(canon, dStr, isClean);
                            if (sw.isOff) return;
                            const row = matrix.memberSlots.get(canon) || [];
                            const coverIdxs = [];
                            for (let k = gap.sIdx; k <= gap.eIdx; k++) {
                                const sm = smartToMins(slots[k].start), em = smartToMins(slots[k].end);
                                if (!sw.intervals.some(([a, b]) => sm >= a && em <= b)) continue;
                                const locs = row[k] || [];
                                if (locs.includes('pt_7') || locs.includes(gap.locId)) continue;
                                const movable = locs.length === 0
                                    || (!isClean && locs.every(l => l === 'pt_1'))
                                    || (isClean && locs.every(l => {
                                        if (l === 'pt_6') return true;
                                        const q = this.getStationSlotQuota(l, sm, em, true);
                                        return (matrix.stationCounts[l]?.[k]?.length || 0) > q.min;
                                    }));
                                if (movable) coverIdxs.push(k);
                            }
                            if (!coverIdxs.length) return;
                            const scObj = window.SchedLearning.getAffinityScore(roleKey, canon, gap.locId, pKey);
                            const idleCnt = coverIdxs.filter(k => (row[k] || []).length === 0).length;
                            const fromLoc = (row[coverIdxs[0]] || [])[0] || '';
                            const score = scObj.total + coverIdxs.length * 4 + idleCnt * 6;
                            if (!best || score > best.score) best = { canon, coverIdxs, score, fromLoc, reason: scObj.reason };
                        });
                        if (!best) break;
                        best.coverIdxs.forEach(i => {
                            const sl = slots[i];
                            this.writeMemberSubSlot(dStr, best.canon, sl.start, sl.end, gap.locId, isClean, true);
                        });
                        let segStart = best.coverIdxs[0], segEnd = best.coverIdxs[0];
                        const pushSeg = (sI, eI) => {
                            const idxs = [];
                            for (let x = sI; x <= eI; x++) idxs.push(x);
                            rawSteps.push({
                                locId: gap.locId,
                                canon: best.canon,
                                fromLoc: best.fromLoc,
                                reason: best.reason,
                                start: slots[sI].start,
                                end: slots[eI].end,
                                idxs,
                                checked: true
                            });
                        };
                        for (let j = 1; j < best.coverIdxs.length; j++) {
                            if (best.coverIdxs[j] === segEnd + 1) segEnd = best.coverIdxs[j];
                            else { pushSeg(segStart, segEnd); segStart = best.coverIdxs[j]; segEnd = best.coverIdxs[j]; }
                        }
                        pushSeg(segStart, segEnd);
                    }
                    const afterH = this.analyzeDayHealth(dStr, isClean);
                    const afterGapCnt = afterH.issues.filter(i => i.type === 'gap').length;
                    this._pendingGapFill = {
                        dStr, isClean, roleKey,
                        beforeCov: health0.coveragePct,
                        afterCov: afterH.coveragePct,
                        beforeGaps: gaps0.length,
                        afterGaps: afterGapCnt,
                        plans: rawSteps
                    };
                } finally {
                    window._tempGridValues = backupTemp;
                    Object.keys(splitHoursState).forEach(k => delete splitHoursState[k]);
                    Object.assign(splitHoursState, backupSplit);
                }

                if (!rawSteps.length) {
                    this._pendingGapFill = null;
                    return window.showToast('⚠️ 目前缺口尚無符合性別與班次條件的空閒／待命人員可自動補入', true);
                }

                this.openGapFillPreviewModal();
            },

            openGapFillPreviewModal() {
                const st = this._pendingGapFill;
                if (!st) return;
                let modal = document.getElementById('smartActionPreviewModal');
                const isFirstOpen = !modal;
                if (!modal) {
                    modal = document.createElement('div');
                    modal.id = 'smartActionPreviewModal';
                    modal.className = 'fixed inset-0 bg-slate-900/65 backdrop-blur-sm z-[360] flex items-center justify-center p-2 sm:p-3';
                    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
                    document.body.appendChild(modal);
                }

                const { dStr, isClean, beforeCov, afterCov, beforeGaps, afterGaps, plans } = st;
                const checkedCount = plans.filter(p => p.checked).length;

                const rowsHtml = plans.map((item, idx) => {
                    const prof = window.getMemberProfile(item.canon);
                    const col = window.getMemberColorClass(item.canon);
                    const fromLabel = item.fromLoc ? getSmartStationLabel(item.fromLoc, isClean) : '空檔';
                    const toLabel = getSmartStationLabel(item.locId, isClean);
                    const meta = SMART_STATION_META[item.locId] || {};
                    return `
                    <label data-gap-plan-row="${idx}" class="flex items-center gap-2 p-2 rounded-xl border transition-colors cursor-pointer ${item.checked ? 'bg-white border-indigo-200 hover:border-indigo-400 shadow-2xs' : 'bg-slate-50/70 border-slate-200 opacity-55'}">
                        <input type="checkbox" ${item.checked ? 'checked' : ''} onchange="window.SmartSched.toggleGapPlanItem(${idx}, this.checked)"
                            class="w-4 h-4 rounded text-indigo-600 cursor-pointer shrink-0">
                        ${isClean
                            ? window.buildCleanAvatarBadgeHtml(prof, { sizeCls: 'w-7 h-7', haloInset: '-inset-[2px]' })
                            : (prof.avatar
                                ? `<img src="${window.escAttr(prof.avatar)}" class="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0">`
                                : `<div class="w-7 h-7 rounded-full ${col.bg} ${col.border} border flex items-center justify-center text-[11px] font-black ${col.text} shrink-0">${window.esc(item.canon.slice(0, 1))}</div>`)}
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center gap-1.5 flex-wrap">
                                <span class="font-black text-xs text-slate-900">${window.esc(item.canon)}</span>
                                <span class="text-[10px] font-mono font-bold px-1.5 py-[1px] rounded bg-slate-100 text-slate-700">${item.start}–${item.end}</span>
                                <span class="text-[10px] text-slate-400 font-bold">${window.esc(fromLabel)}</span>
                                <span class="text-indigo-500 font-black text-[10px]">→</span>
                                <span class="text-[10.5px] font-black px-1.5 py-[1px] rounded-md border" style="${meta.pillCss || 'background:#eef2ff;color:#3730a3;border-color:#c7d2fe;'}">${window.esc(toLabel)}</span>
                                ${item.reason ? `<span class="text-[9.5px] font-bold text-slate-500">${window.esc(item.reason)}</span>` : ''}
                            </div>
                        </div>
                    </label>`;
                }).join('');

                modal.innerHTML = `
                <div class="bg-[#fdfbf7] rounded-2xl w-full max-w-[640px] max-h-[90dvh] sm:max-h-[85dvh] shadow-2xl border-2 border-indigo-200 flex flex-col overflow-hidden ${isFirstOpen ? 'animate-pop-in' : ''}" onclick="event.stopPropagation()">
                    <header class="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
                        <div class="flex items-center gap-2.5 min-w-0">
                            <div class="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0">
                                <i data-lucide="wand-2" class="w-4 h-4"></i>
                            </div>
                            <div class="min-w-0">
                                <h4 class="font-black text-sm text-slate-900 flex items-center gap-2 flex-wrap">
                                    <span>預覽：補齊缺口（${dStr}）</span>
                                    <span class="text-[10.5px] font-mono font-black px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">覆蓋率 ${beforeCov}% → ${afterCov}%</span>
                                    <span class="text-[10.5px] font-mono font-black px-2 py-0.5 rounded-full ${afterGaps === 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-50 text-amber-800 border border-amber-200'}">缺口 ${beforeGaps}段 → ${afterGaps}段</span>
                                </h4>
                                <p class="text-[11px] font-bold text-slate-500">保留現有排班，僅補入以下 ${plans.length} 項空缺（套用後亦可隨時按 ↶ 復原）</p>
                            </div>
                        </div>
                        <button type="button" onclick="document.getElementById('smartActionPreviewModal')?.remove()" class="p-1 text-slate-400 hover:text-slate-700 rounded-lg shrink-0">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </header>
                    <div class="flex-1 overflow-y-auto p-3 space-y-1.5">
                        ${rowsHtml}
                    </div>
                    <footer class="px-4 py-2.5 bg-white border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
                        <div class="flex items-center gap-2 text-[11px] font-bold text-slate-500">
                            <button type="button" onclick="window.SmartSched.toggleAllGapPlanItems(true)" class="text-indigo-600 hover:underline font-black">全選</button>
                            <span>/</span>
                            <button type="button" onclick="window.SmartSched.toggleAllGapPlanItems(false)" class="text-slate-500 hover:underline font-bold">全不選</button>
                        </div>
                        <div class="flex items-center gap-2">
                            <button type="button" onclick="document.getElementById('smartActionPreviewModal')?.remove()"
                                class="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold active:scale-95">取消</button>
                            <button type="button" id="gapPlanConfirmBtn" ${checkedCount === 0 ? 'disabled' : ''} onclick="window.SmartSched.confirmGapFill()"
                                class="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white text-xs font-black shadow-xs flex items-center gap-1 active:scale-95">
                                <i data-lucide="check" class="w-3.5 h-3.5"></i><span id="gapPlanConfirmLabel">確認補齊 (${checkedCount} 項)</span>
                            </button>
                        </div>
                    </footer>
                </div>`;
                if (window.lucide) lucide.createIcons({ root: modal });
            },

            _updateGapPlanDom() {
                const plans = this._pendingGapFill?.plans || [];
                const cnt = plans.filter(p => p.checked).length;
                plans.forEach((item, idx) => {
                    const row = document.querySelector(`#smartActionPreviewModal [data-gap-plan-row="${idx}"]`);
                    if (!row) return;
                    const cb = row.querySelector('input[type="checkbox"]');
                    if (cb) cb.checked = !!item.checked;
                    row.className = `flex items-center gap-2 p-2 rounded-xl border transition-colors cursor-pointer ${item.checked ? 'bg-white border-indigo-200 hover:border-indigo-400 shadow-2xs' : 'bg-slate-50/70 border-slate-200 opacity-55'}`;
                });
                const btn = document.getElementById('gapPlanConfirmBtn');
                const lbl = document.getElementById('gapPlanConfirmLabel');
                if (btn) btn.disabled = cnt === 0;
                if (lbl) lbl.textContent = `確認補齊 (${cnt} 項)`;
            },

            toggleGapPlanItem(idx, checked) {
                if (!this._pendingGapFill?.plans?.[idx]) return;
                this._pendingGapFill.plans[idx].checked = !!checked;
                this._updateGapPlanDom();
            },

            toggleAllGapPlanItems(checked) {
                if (!this._pendingGapFill?.plans) return;
                this._pendingGapFill.plans.forEach(p => { p.checked = !!checked; });
                this._updateGapPlanDom();
            },

            confirmGapFill() {
                const st = this._pendingGapFill;
                if (!st) return;
                if (!_smartCanEdit(st.roleKey || (st.isClean ? 'clean' : 'cs'))) {
                    document.getElementById('smartActionPreviewModal')?.remove();
                    this._pendingGapFill = null;
                    return window.showToast?.('🔒 此功能未開放權限', true);
                }
                const selected = st.plans.filter(p => p.checked);
                if (!selected.length) return;
                const { dStr, isClean } = st;
                const slots = this.getRoleSlots(isClean);
                this.pushUndoSnapshot(`一鍵補齊剩餘缺口 (${dStr})`);
                selected.forEach(item => {
                    item.idxs.forEach(i => {
                        const sl = slots[i];
                        if (sl) this.writeMemberSubSlot(dStr, item.canon, sl.start, sl.end, item.locId, isClean, true);
                    });
                });
                document.getElementById('smartActionPreviewModal')?.remove();
                this._pendingGapFill = null;
                window._hasUnsavedGridEdits = true;
                window.SmartSchedUI?.refreshActiveView();
                const afterH = this.analyzeDayHealth(dStr, isClean);
                window.showToast(`✨ 已補齊 ${selected.length} 處缺口！目前覆蓋率 ${afterH.coveragePct}%（可按復原取消）`);
            },

            simulateDragPreview(dStr, canon, targetLocId, scope = 'full', withAutoRest = true, singleRange = null) {
                const isClean = window.currentMapRole === 'clean';
                const slots = this.getRoleSlots(isClean);
                const sw = window.getMemberShiftWindowOnDate(canon, dStr, isClean);
                if (sw.isOff || !sw.intervals?.length) {
                    return { allowed: false, reason: `⚠️ ${canon} 今日為例休，無上班時段`, member: canon, targetLocId, workSlots: [], restSlots: [], clearSlots: [] };
                }

                const matrix = this.buildDayStateMatrix(dStr, isClean);
                const rowBefore = matrix.memberSlots.get(canon) || [];
                const reqMinFor = (locId, sM, eM) => this.getStationSlotQuota(locId, sM, eM, isClean).min;

                if (targetLocId === 'AUTO_REST' || targetLocId === 'pt_7') {
                    const targetRest = this.getMemberTargetRestMins(canon, dStr, sw.intervals, isClean);
                    let curRest = 0;
                    slots.forEach((sl, i) => { if ((rowBefore[i] || []).includes('pt_7')) curRest += (smartToMins(sl.end) - smartToMins(sl.start)); });
                    const lack = targetRest - curRest;
                    if (lack < 30) {
                        return { allowed: true, member: canon, targetLocId: 'pt_7', workSlots: [], restSlots: [], clearSlots: [], summaryText: `✅ ${canon} 休息時間已足夠 (${parseFloat((curRest / 60).toFixed(1))}h)` };
                    }
                    const picked = this.pickBestRestSlotIdxs(dStr, canon, lack, isClean, matrix, null);
                    const clearSlots = [];
                    picked.idxs.forEach(i => {
                        (rowBefore[i] || []).forEach(oldLoc => { if (oldLoc && oldLoc !== 'pt_7') clearSlots.push({ locId: oldLoc, idx: i }); });
                    });
                    const rTxt = picked.ranges.map(([s, e]) => `${s}-${e}`).join('、');
                    return {
                        allowed: true,
                        member: canon,
                        targetLocId: 'pt_7',
                        workSlots: [],
                        restSlots: picked.idxs.map(idx => ({ locId: 'pt_7', idx })),
                        clearSlots,
                        summaryText: picked.idxs.length ? `☕ 放手預覽：為 ${canon} 自動排休 ${rTxt}` : `⚠️ 找不到 ${canon} 可排的合法休息時段`
                    };
                }

                if (targetLocId === 'CLEAR') {
                    const clearSlots = [];
                    slots.forEach((sl, i) => {
                        const sM = smartToMins(sl.start), eM = smartToMins(sl.end);
                        const eveCut = isClean ? 1140 : 1170;
                        const inSc = scope === 'morning' ? eM <= 780 : (scope === 'afternoon' ? (sM >= 780 && eM <= eveCut) : (scope === 'evening' ? sM >= eveCut : true));
                        if (!inSc) return;
                        (rowBefore[i] || []).forEach(oldLoc => { if (oldLoc) clearSlots.push({ locId: oldLoc, idx: i }); });
                    });
                    return {
                        allowed: true,
                        member: canon,
                        targetLocId: 'CLEAR',
                        workSlots: [],
                        restSlots: [],
                        clearSlots,
                        summaryText: `🧹 放手預覽：清空 ${canon} 共 ${clearSlots.length} 格排班`
                    };
                }

                if (!smartIsGenderAllowed(canon, targetLocId, isClean)) {
                    return {
                        allowed: false,
                        reason: `⛔ ${canon} 性別不符合「${getSmartStationLabel(targetLocId, isClean)}」規定`,
                        member: canon,
                        targetLocId,
                        workSlots: [],
                        restSlots: [],
                        clearSlots: []
                    };
                }

                const matchScope = (sl, i) => {
                    if (scope === 'single' && singleRange) {
                        return i >= singleRange[0] && i <= singleRange[1];
                    }
                    const sM = smartToMins(sl.start), eM = smartToMins(sl.end);
                    const eveCut = isClean ? 1140 : 1170;
                    if (scope === 'morning') return eM <= 780;
                    if (scope === 'afternoon') return sM >= 780 && eM <= eveCut;
                    if (scope === 'evening') return sM >= eveCut;
                    return true;
                };

                const inShiftIdxs = [];
                slots.forEach((sl, i) => {
                    const sM = smartToMins(sl.start), eM = smartToMins(sl.end);
                    const inShift = sw.intervals.some(([a, b]) => sM >= a && eM <= b);
                    if (scope === 'single' && singleRange) {
                        if (matchScope(sl, i)) inShiftIdxs.push(i);
                    } else if (inShift && matchScope(sl, i)) {
                        inShiftIdxs.push(i);
                    }
                });

                if (!inShiftIdxs.length) {
                    const scopeLbl = { full: '整班', morning: '早段', afternoon: '午段', evening: '晚段', single: '單格' }[scope] || '此時段';
                    return { allowed: false, reason: `⚠️ ${canon} 在【${scopeLbl}】無上班時段`, member: canon, targetLocId, workSlots: [], restSlots: [], clearSlots: [] };
                }

                const workIdxSet = new Set();
                const clearSlots = [];
                inShiftIdxs.forEach(i => {
                    if (scope !== 'single' && (rowBefore[i] || []).includes('pt_7')) return;
                    workIdxSet.add(i);
                    (rowBefore[i] || []).forEach(oldLoc => {
                        if (oldLoc && oldLoc !== targetLocId) clearSlots.push({ locId: oldLoc, idx: i });
                    });
                });

                let restIdxs = [];
                let restRanges = [];
                if (withAutoRest && scope !== 'single') {
                    const targetRest = this.getMemberTargetRestMins(canon, dStr, sw.intervals, isClean);
                    let curRest = 0;
                    slots.forEach((sl, i) => { if ((rowBefore[i] || []).includes('pt_7')) curRest += (smartToMins(sl.end) - smartToMins(sl.start)); });
                    const lackMins = targetRest - curRest;
                    if (lackMins >= 30 && (scope === 'full' || inShiftIdxs.length >= 6)) {
                        const rangeRestrict = scope === 'full' ? null : [inShiftIdxs[0], inShiftIdxs[inShiftIdxs.length - 1]];
                        let picked = this.pickBestRestSlotIdxs(dStr, canon, lackMins, isClean, matrix, rangeRestrict);
                        if (scope === 'full' && picked.addedMins < lackMins) {
                            picked = this.pickBestRestSlotIdxs(dStr, canon, lackMins, isClean, matrix, null);
                        }
                        restIdxs = picked.idxs;
                        restRanges = picked.ranges;
                        restIdxs.forEach(i => workIdxSet.delete(i));
                    }
                }

                let gapsFilled = 0;
                const workSlots = Array.from(workIdxSet).sort((a, b) => a - b).map(idx => {
                    const sM = smartToMins(slots[idx].start), eM = smartToMins(slots[idx].end);
                    const req = reqMinFor(targetLocId, sM, eM);
                    const existingNames = matrix.stationCounts[targetLocId]?.[idx] || [];
                    const alreadyHere = existingNames.includes(canon);
                    const beforeCnt = existingNames.length;
                    const afterCnt = alreadyHere ? beforeCnt : beforeCnt + 1;
                    const willFulfillGap = req > 0 && beforeCnt < req && afterCnt >= req;
                    if (willFulfillGap) gapsFilled++;
                    return { locId: targetLocId, idx, willFulfillGap };
                });

                const spanTxt = inShiftIdxs.length
                    ? `${slots[inShiftIdxs[0]].start}–${slots[inShiftIdxs[inShiftIdxs.length - 1]].end}`
                    : '';
                const restTxt = restRanges.length ? ` ＋ 休 ${restRanges.map(([s, e]) => `${s}-${e}`).join('、')}` : '';
                const gapTxt = gapsFilled > 0 ? ` · 立即補滿 ${gapsFilled} 格缺口` : '';

                return {
                    allowed: true,
                    member: canon,
                    targetLocId,
                    workSlots,
                    restSlots: restIdxs.map(idx => ({ locId: 'pt_7', idx })),
                    clearSlots,
                    gapsFilled,
                    summaryText: `✨ 放手預覽：${canon} → ${getSmartStationLabel(targetLocId, isClean)} (${spanTxt})${restTxt}${gapTxt}`
                };
            },

            simulateRestMovePreview(dStr, canon, startHourStr, durMins = 60) {
                const isClean = window.currentMapRole === 'clean';
                const slots = this.getRoleSlots(isClean);
                const sw = window.getMemberShiftWindowOnDate(canon, dStr, isClean);
                if (sw.isOff || !sw.intervals?.length) {
                    return { allowed: false, reason: `⚠️ ${canon} 今日為例休`, member: canon, targetLocId: 'pt_7', workSlots: [], restSlots: [], clearSlots: [] };
                }
                const sM = smartToMins(startHourStr), eM = sM + durMins;
                const forbidden = isClean ? [[0, 480], [780, 900], [1140, 1320]] : [[780, 900], [1140, 1320]];
                if (forbidden.some(([a, b]) => sM < b && eM > a)) {
                    return { allowed: false, reason: `⛔ ${startHourStr}–${smartMinsToStr(eM)} 為大清／禁休時段`, member: canon, targetLocId: 'pt_7', workSlots: [], restSlots: [], clearSlots: [] };
                }
                const targetIdxs = [];
                slots.forEach((sl, i) => {
                    const sm = smartToMins(sl.start), em = smartToMins(sl.end);
                    if (sm >= sM && em <= eM && sw.intervals.some(([a, b]) => sm >= a && em <= b)) targetIdxs.push(i);
                });
                const coveredDur = targetIdxs.reduce((s, i) => s + (smartToMins(slots[i].end) - smartToMins(slots[i].start)), 0);
                if (!targetIdxs.length || coveredDur < durMins) {
                    return { allowed: false, reason: `⚠️ ${canon} 在 ${startHourStr}–${smartMinsToStr(eM)} 非完整上班時段`, member: canon, targetLocId: 'pt_7', workSlots: [], restSlots: [], clearSlots: [] };
                }

                const matrix = this.buildDayStateMatrix(dStr, isClean);
                const row = matrix.memberSlots.get(canon) || [];
                const targetRest = this.getMemberTargetRestMins(canon, dStr, sw.intervals, isClean);
                const workCnt = {};
                const restBlocks = [];
                let curRest = null, curRestMins = 0;
                slots.forEach((sl, i) => {
                    const locs = row[i] || [];
                    if (locs.includes('pt_7')) {
                        curRestMins += (smartToMins(sl.end) - smartToMins(sl.start));
                        if (curRest && curRest.eIdx === i - 1) curRest.eIdx = i;
                        else { if (curRest) restBlocks.push(curRest); curRest = { sIdx: i, eIdx: i }; }
                    } else {
                        if (curRest) { restBlocks.push(curRest); curRest = null; }
                        const w = locs.find(l => l && l !== 'pt_7');
                        if (w) workCnt[w] = (workCnt[w] || 0) + 1;
                    }
                });
                if (curRest) restBlocks.push(curRest);
                const mainWorkLoc = Object.entries(workCnt).sort((a, b) => b[1] - a[1])[0]?.[0] || null;

                const alreadyRestingTarget = targetIdxs.every(i => (row[i] || []).includes('pt_7'));
                if (alreadyRestingTarget) {
                    return {
                        allowed: true,
                        member: canon,
                        targetLocId: mainWorkLoc || 'CLEAR',
                        workSlots: mainWorkLoc ? targetIdxs.map(idx => ({ locId: mainWorkLoc, idx, willFulfillGap: false })) : [],
                        restSlots: [],
                        clearSlots: targetIdxs.map(idx => ({ locId: 'pt_7', idx })),
                        summaryText: `☕ 放手預覽：取消 ${canon} ${startHourStr}–${smartMinsToStr(eM)} 休息${mainWorkLoc ? `並補回 ${getSmartStationLabel(mainWorkLoc, isClean)}` : ''}`
                    };
                }

                const clearSlots = [];
                const workSlots = [];
                targetIdxs.forEach(i => {
                    (row[i] || []).forEach(l => { if (l && l !== 'pt_7') clearSlots.push({ locId: l, idx: i }); });
                });
                if (restBlocks.length && curRestMins >= targetRest && targetRest > 0) {
                    const targetSet = new Set(targetIdxs);
                    const needFree = targetIdxs.filter(i => !(row[i] || []).includes('pt_7')).length;
                    if (needFree > 0) {
                        const tMid = (targetIdxs[0] + targetIdxs[targetIdxs.length - 1]) / 2;
                        const sortedBlks = [...restBlocks].sort((a, b) => Math.abs((a.sIdx + a.eIdx) / 2 - tMid) - Math.abs((b.sIdx + b.eIdx) / 2 - tMid));
                        let leftToFree = needFree;
                        for (const blk of sortedBlks) {
                            if (leftToFree <= 0) break;
                            const fromRight = tMid <= (blk.sIdx + blk.eIdx) / 2;
                            if (fromRight) {
                                for (let i = blk.eIdx; i >= blk.sIdx && leftToFree > 0; i--) {
                                    if (targetSet.has(i)) continue;
                                    clearSlots.push({ locId: 'pt_7', idx: i });
                                    if (mainWorkLoc) workSlots.push({ locId: mainWorkLoc, idx: i, willFulfillGap: false });
                                    leftToFree--;
                                }
                            } else {
                                for (let i = blk.sIdx; i <= blk.eIdx && leftToFree > 0; i++) {
                                    if (targetSet.has(i)) continue;
                                    clearSlots.push({ locId: 'pt_7', idx: i });
                                    if (mainWorkLoc) workSlots.push({ locId: mainWorkLoc, idx: i, willFulfillGap: false });
                                    leftToFree--;
                                }
                            }
                        }
                    }
                }
                return {
                    allowed: true,
                    member: canon,
                    targetLocId: 'pt_7',
                    workSlots,
                    restSlots: targetIdxs.map(idx => ({ locId: 'pt_7', idx })),
                    clearSlots,
                    summaryText: `☕ 放手預覽：將 ${canon} 休息改至 ${startHourStr}–${smartMinsToStr(eM)}${mainWorkLoc && workSlots.length ? `（原休息時段補回 ${getSmartStationLabel(mainWorkLoc, isClean)}）` : ''}`
                };
            },

            getAiWizardStations(isClean) {
                if (isClean) {
                    return [
                        { locId: 'pt_8', title: '花園仔（男廁）', short: '男廁', ruleText: '限男 · 06:30–20:00 · 固定 1 人' },
                        { locId: 'pt_9', title: '花園仔（女廁＋傷健）', short: '女廁', ruleText: '限女 · 06:30–22:00 · 固定 1 人' },
                        { locId: 'pt_1', title: '一樓＋廁所', short: '一樓', ruleText: '限女 · 06:30–22:00 · 固定 1 人' },
                        { locId: 'pt_3', title: '花園仔', short: '花園仔', ruleText: '不限性別 · 06:30–19:00 · 固定 1 人' },
                        { locId: 'pt_4', title: '魚檔（G層地面）', short: '魚檔', ruleText: '早 06:30–08:00 需 3 人 · 平時 2–3 人 · 尖峰(13–15/19–22)不限' },
                        { locId: 'pt_6', title: '機動', short: '機動', ruleText: '不限性別 · 06:30–22:00 · 核心缺人優先頂更 · 06:30–08:00 早班兼崗' }
                    ];
                }
                return [
                    { locId: 'pt_3', title: '花園仔', short: '花園仔', ruleText: '07:00–19:30 · 固定 1 人 · 13:00 上下午換班接力' },
                    { locId: 'pt_4', title: '魚檔', short: '魚檔', ruleText: '07:00–19:30 · 固定 1 人 · 13:00 上下午換班接力' },
                    { locId: 'pt_5', title: '整體巡邏', short: '整體巡邏', ruleText: '07:00–19:30 · 固定 1 人 · 13:00 上下午換班接力' },
                    { locId: 'pt_2', title: '一樓大清點', short: '一樓大清', ruleText: '19:30–22:00 · 夜間大清固定 1 人（不排客服室）' },
                    { locId: 'pt_6', title: '地面層大清點', short: '地面大清', ruleText: '19:30–22:00 · 夜間大清固定 1 人（不排客服室）' }
                ];
            },

            _getBoardOrderIdx(rankIdx, locId, memberName, roleKey) {
                const mat = window.locPriorityMatrix?.[roleKey];
                if (!mat) return 9999;
                const rKey = `rank${rankIdx}`;
                const list = (mat[rKey] && Array.isArray(mat[rKey][locId]))
                    ? mat[rKey][locId]
                    : (rankIdx === 0 && Array.isArray(mat[locId]) ? mat[locId] : []);
                const idx = list.indexOf(memberName);
                return idx === -1 ? 9999 : idx;
            },

            _getStrictPrefs(memberName, isClean) {
                const roleKey = isClean ? 'clean' : 'cs';
                const allLocs = getSmartStationOrder(isClean).filter(l => l !== 'pt_7');
                const prof = window.getMemberProfile ? window.getMemberProfile(memberName) : {};
                const raw = Array.isArray(prof.prefs) ? prof.prefs : [];
                const cleaned = [0, 1, 2].map(i => {
                    const loc = String(raw[i] || '').trim();
                    if (!loc || loc === 'pt_7' || !allLocs.includes(loc)) return '';
                    if (!smartIsGenderAllowed(memberName, loc, isClean)) return '';
                    return loc;
                });

                if (cleaned.every(x => !x)) {
                    const mat = window.locPriorityMatrix?.[roleKey];
                    if (mat) {
                        [0, 1, 2].forEach(r => {
                            const bucket = mat[`rank${r}`] || (r === 0 ? mat : null);
                            if (!bucket || typeof bucket !== 'object') return;
                            for (const locId of allLocs) {
                                if (!smartIsGenderAllowed(memberName, locId, isClean)) continue;
                                if (Array.isArray(bucket[locId]) && bucket[locId].includes(memberName)) {
                                    if (!cleaned.includes(locId)) {
                                        cleaned[r] = locId;
                                        break;
                                    }
                                }
                            }
                        });
                    }
                }

                const uniquePrefs = [];
                cleaned.forEach(loc => { if (loc && !uniquePrefs.includes(loc)) uniquePrefs.push(loc); });
                return uniquePrefs;
            },

            _doStationsOverlap(locA, locB, slots, isClean) {
                if (locA === locB) return true;
                return slots.some(sl => {
                    const sM = smartToMins(sl.start), eM = smartToMins(sl.end);
                    const qA = this.getStationSlotQuota(locA, sM, eM, isClean);
                    const qB = this.getStationSlotQuota(locB, sM, eM, isClean);
                    return qA.max > 0 && qB.max > 0;
                });
            },

            _compressSlotIdxsToRanges(slots, idxs) {
                if (!idxs || !idxs.length) return [];
                const sorted = Array.from(new Set(idxs)).sort((a, b) => a - b);
                const ranges = [];
                let s = sorted[0], e = sorted[0];
                for (let i = 1; i < sorted.length; i++) {
                    if (sorted[i] === e + 1) e = sorted[i];
                    else {
                        ranges.push(`${slots[s].start}–${slots[e].end}`);
                        s = sorted[i]; e = sorted[i];
                    }
                }
                ranges.push(`${slots[s].start}–${slots[e].end}`);
                return ranges;
            },

            _computeStationGapInfo(wizard, locId) {
                const { slots, isClean, staffMap, plan } = wizard;
                const entry = plan[locId] || { primary: [], relievers: [], backups: [] };
                const isMobileStation = isClean && locId === 'pt_6';
                const primaryGapIdxs = [];
                const uncoveredGapIdxs = [];
                const openIdxs = [];

                slots.forEach((sl, idx) => {
                    const sM = smartToMins(sl.start), eM = smartToMins(sl.end);
                    const q = this.getStationSlotQuota(locId, sM, eM, isClean);
                    const effMin = isMobileStation ? 1 : q.min;
                    if (q.closed || effMin <= 0) return;
                    openIdxs.push(idx);
                    const primCnt = entry.primary.filter(c => staffMap.get(c)?.workable[idx]).length;
                    const deficit = Math.max(0, effMin - primCnt);
                    if (deficit > 0) {
                        primaryGapIdxs.push(idx);
                        const relCnt = entry.relievers.filter(c => staffMap.get(c)?.workable[idx]).length;
                        const bakCnt = entry.backups.filter(c => staffMap.get(c)?.workable[idx]).length;
                        if (primCnt + relCnt + bakCnt < effMin) {
                            uncoveredGapIdxs.push(idx);
                        }
                    }
                });

                return {
                    openIdxs,
                    primaryGapIdxs,
                    uncoveredGapIdxs,
                    primaryGapRanges: this._compressSlotIdxsToRanges(slots, primaryGapIdxs),
                    uncoveredRanges: this._compressSlotIdxsToRanges(slots, uncoveredGapIdxs)
                };
            },

            _autoSuggestStationRelievers(wizard, locId) {
                const { slots, isClean, roleKey, activeStaff, plan } = wizard;
                const entry = plan[locId];
                if (!entry) return;
                const isMobileStation = isClean && locId === 'pt_6';
                entry.relievers = [];
                entry.backups = [];

                const gapInfo = this._computeStationGapInfo(wizard, locId);
                const primSet = new Set(entry.primary);
                const mobilePoolSet = new Set(isClean ? (plan.pt_6?.primary || []) : []);
                const otherOverlapPrimSet = new Set();
                const fishPrimSet = new Set(isClean ? (plan.pt_4?.primary || []) : []);
                Object.entries(plan).forEach(([otherLoc, otherEntry]) => {
                    if (otherLoc === locId || (isClean && otherLoc === 'pt_6')) return;
                    if (this._doStationsOverlap(locId, otherLoc, slots, isClean)) {
                        (otherEntry.primary || []).forEach(c => otherOverlapPrimSet.add(c));
                    }
                });

                const openIdxs = gapInfo.openIdxs;
                const eligible = activeStaff.filter(st => {
                    if (primSet.has(st.canon)) return false;
                    if (!smartIsGenderAllowed(st.canon, locId, isClean)) return false;
                    return openIdxs.some(i => st.workable[i]);
                });
                if (!eligible.length) return;

                const needDeficit = {};
                gapInfo.primaryGapIdxs.forEach(idx => {
                    const sl = slots[idx];
                    const q = this.getStationSlotQuota(locId, smartToMins(sl.start), smartToMins(sl.end), isClean);
                    const effMin = isMobileStation ? 1 : q.min;
                    const primCnt = entry.primary.filter(c => wizard.staffMap.get(c)?.workable[idx]).length;
                    needDeficit[idx] = Math.max(0, effMin - primCnt);
                });

                const pickedRelSet = new Set();
                const maxRelievers = 2;
                for (let step = 0; step < maxRelievers; step++) {
                    const remainGapIdxs = Object.keys(needDeficit).map(Number).filter(i => needDeficit[i] > 0);
                    if (!remainGapIdxs.length) break;

                    const scored = eligible
                        .filter(st => !pickedRelSet.has(st.canon))
                        .map(st => {
                            const coverCnt = remainGapIdxs.filter(i => st.workable[i]).length;
                            if (coverCnt === 0) return null;
                            const firstPKey = getSmartPeriodKey(smartToMins(slots[remainGapIdxs[0]].start));
                            const aff = window.SchedLearning.getAffinityScore(roleKey, st.canon, locId, firstPKey).total;
                            const prefIdx = (st.prefs || []).indexOf(locId);
                            const prefBonus = prefIdx === 1 ? 26 : (prefIdx === 2 ? 16 : (prefIdx === 0 ? 18 : 0));
                            const isMobile = isClean && mobilePoolSet.has(st.canon);
                            const isFreeFromOverlapPrim = !otherOverlapPrimSet.has(st.canon);
                            const isFishSurplus = isClean && fishPrimSet.has(st.canon) && locId !== 'pt_4';
                            // 固有規則：清潔組優先調派「機動組後備池」補位，其次非主力彈性人手／魚檔餘額
                            const poolBonus = isMobile ? 72 : (isFreeFromOverlapPrim ? 44 : (isFishSurplus ? 22 : 0));
                            return { st, coverCnt, score: coverCnt * 18 + poolBonus + prefBonus + aff * 0.45 };
                        })
                        .filter(Boolean)
                        .sort((a, b) => b.score - a.score);

                    if (!scored.length) break;
                    const best = scored[0].st;
                    entry.relievers.push(best.canon);
                    pickedRelSet.add(best.canon);
                    remainGapIdxs.forEach(i => { if (best.workable[i]) needDeficit[i] = Math.max(0, needDeficit[i] - 1); });
                }

                const backupCands = eligible
                    .filter(st => !pickedRelSet.has(st.canon))
                    .map(st => {
                        const gapCov = gapInfo.primaryGapIdxs.filter(i => st.workable[i]).length;
                        const openCov = openIdxs.filter(i => st.workable[i]).length;
                        const pKey = getSmartPeriodKey(smartToMins(slots[openIdxs[0] || 0].start));
                        const aff = window.SchedLearning.getAffinityScore(roleKey, st.canon, locId, pKey).total;
                        const prefBonus = (st.prefs || []).includes(locId) ? 16 : 0;
                        const isMobile = isClean && mobilePoolSet.has(st.canon);
                        const poolBonus = isMobile ? 48 : (!otherOverlapPrimSet.has(st.canon) ? 28 : (isClean && fishPrimSet.has(st.canon) && locId !== 'pt_4' ? 14 : 0));
                        return { st, score: gapCov * 14 + openCov * 1.2 + poolBonus + prefBonus + aff * 0.4 };
                    })
                    .sort((a, b) => b.score - a.score);

                if (backupCands.length) {
                    entry.backups.push(backupCands[0].st.canon);
                }
            },

            simulateAiWizardSchedule(wizard) {
                const { isClean, roleKey, slots, activeStaff, staffMap, restAssigned, restReason, plan, stations } = wizard;
                const assigned = {};
                const alsoMobile = {};
                const reasons = {};
                const slotSourceByLoc = {};

                activeStaff.forEach(st => {
                    assigned[st.canon] = slots.map((_, i) => restAssigned[st.canon][i] ? 'pt_7' : null);
                    alsoMobile[st.canon] = slots.map(() => false);
                    reasons[st.canon] = slots.map((_, i) => restAssigned[st.canon][i] ? (restReason[st.canon][i] || '☕ 排休') : '');
                });
                stations.forEach(s => {
                    slotSourceByLoc[s.locId] = slots.map(() => ({ kind: 'closed', names: [], reqMin: 0 }));
                });

                const prevLocOf = {};
                const allLocsList = getSmartStationOrder(isClean).filter(l => l !== 'pt_7');
                const mobileSet = new Set(isClean ? (plan.pt_6?.primary || []) : []);
                const csGlobalRelievers = [];

                slots.forEach((sl, idx) => {
                    const sM = smartToMins(sl.start), eM = smartToMins(sl.end);
                    const pKey = getSmartPeriodKey(sM);
                    const workingNow = activeStaff.filter(st => st.workable[idx]);
                    const workingSet = new Set(workingNow.map(st => st.canon));
                    const buckets = {};
                    allLocsList.forEach(l => { buckets[l] = []; });
                    const placed = new Set();
                    const slotReason = {};
                    const slotTier = {};

                    const quotaOf = (locId) => this.getStationSlotQuota(locId, sM, eM, isClean);

                    if (isClean) {
                        const isEarlyMorning = sM >= 390 && eM <= 480;
                        const isFishPeak = (sM >= 780 && eM <= 900) || (sM >= 1140);
                        const coreOrder = ['pt_8', 'pt_9', 'pt_1', 'pt_3', 'pt_4'];

                        // 階段 1：固定崗主力歸位（遵守關閉時段與魚檔上限）
                        coreOrder.forEach(locId => {
                            const q = quotaOf(locId);
                            if (q.closed || q.max <= 0) return;
                            const primNames = (plan[locId]?.primary || []).filter(c => workingSet.has(c) && !placed.has(c) && smartIsGenderAllowed(c, locId, true));
                            if (!primNames.length) return;

                            const orderedPrims = primNames.map((canon, orderIdx) => {
                                const st = staffMap.get(canon);
                                const aff = window.SchedLearning.getAffinityScore('clean', canon, locId, pKey).total;
                                const firstStart = st.shiftIvs[0]?.[0] ?? 0;
                                const lastEnd = st.shiftIvs[st.shiftIvs.length - 1]?.[1] ?? 1440;
                                let relayBonus = 0;
                                if (primNames.length > 1 && q.max === 1) {
                                    relayBonus = sM < 780
                                        ? (1440 - firstStart) * 0.15 + (orderIdx === 0 ? 18 : 0)
                                        : lastEnd * 0.15 + (orderIdx > 0 ? 18 : 0);
                                }
                                const cont = prevLocOf[canon] === locId ? 14 : 0;
                                return { st, rank: aff + relayBonus + cont };
                            }).sort((a, b) => b.rank - a.rank);

                            const takeCap = Math.min(q.max, orderedPrims.length);
                            for (let k = 0; k < takeCap; k++) {
                                const st = orderedPrims[k].st;
                                buckets[locId].push(st);
                                placed.add(st.canon);
                                slotReason[st.canon] = '⭐ 主力崗位';
                                slotTier[st.canon] = 'primary';
                            }
                        });

                        // 協助函式：讓指定頂更／後備到位（優先未派、其次有餘額崗位、再其次暫代原崗）
                        const tryAssignDesignated = (locId, canon, tierKey, reasonText) => {
                            if (!workingSet.has(canon) || !smartIsGenderAllowed(canon, locId, true)) return false;
                            if (buckets[locId].some(s => s.canon === canon)) return false;
                            const st = staffMap.get(canon);
                            if (!st) return false;

                            if (!placed.has(canon)) {
                                buckets[locId].push(st);
                                placed.add(canon);
                                slotReason[canon] = reasonText;
                                slotTier[canon] = tierKey;
                                return true;
                            }

                            const donorLoc = coreOrder.find(l => l !== locId && buckets[l].some(s => s.canon === canon));
                            if (!donorLoc) return false;
                            const donorQ = quotaOf(donorLoc);
                            const donorIdx = buckets[donorLoc].findIndex(s => s.canon === canon);
                            if (donorIdx === -1) return false;

                            if (buckets[donorLoc].length > donorQ.min) {
                                buckets[donorLoc].splice(donorIdx, 1);
                                buckets[locId].push(st);
                                slotReason[canon] = reasonText;
                                slotTier[canon] = tierKey;
                                return true;
                            }

                            const donorEntry = plan[donorLoc] || {};
                            const donorRelSet = new Set(donorEntry.relievers || []);
                            const donorBakSet = new Set(donorEntry.backups || []);
                            const repCands = workingNow
                                .filter(c => !placed.has(c.canon) && smartIsGenderAllowed(c.canon, donorLoc, true))
                                .map(c => ({
                                    st: c,
                                    score: window.SchedLearning.getAffinityScore('clean', c.canon, donorLoc, pKey).total
                                        + (mobileSet.has(c.canon) ? 90 : 0)
                                        + (donorRelSet.has(c.canon) ? 120 : (donorBakSet.has(c.canon) ? 60 : 0))
                                        + (prevLocOf[c.canon] === donorLoc ? 25 : 0)
                                }))
                                .sort((a, b) => b.score - a.score);

                            if (repCands.length) {
                                const rep = repCands[0].st;
                                buckets[donorLoc].splice(donorIdx, 1, rep);
                                placed.add(rep.canon);
                                slotReason[rep.canon] = `🔄 暫代${getSmartCellShortLabel(donorLoc, true)}`;
                                slotTier[rep.canon] = 'auto';
                                buckets[locId].push(st);
                                slotReason[canon] = reasonText;
                                slotTier[canon] = tierKey;
                                return true;
                            }
                            return false;
                        };

                        // 階段 2：核心缺口補位（頂更 → 後備 → 機動後備池優先 → 非機動空閒人員）
                        coreOrder.forEach(locId => {
                            const q = quotaOf(locId);
                            if (q.closed || q.min <= 0) return;
                            const entry = plan[locId] || { primary: [], relievers: [], backups: [] };
                            const stShort = getSmartCellShortLabel(locId, true);

                            let guard = 0;
                            while (buckets[locId].length < q.min && guard++ < 12) {
                                let filled = false;

                                for (const relCanon of (entry.relievers || [])) {
                                    if (tryAssignDesignated(locId, relCanon, 'reliever', `🛡️ 頂更${stShort}`)) {
                                        filled = true;
                                        break;
                                    }
                                }
                                if (filled) continue;

                                for (const bakCanon of (entry.backups || [])) {
                                    if (tryAssignDesignated(locId, bakCanon, 'backup', `🧰 後備${stShort}`)) {
                                        filled = true;
                                        break;
                                    }
                                }
                                if (filled) continue;

                                // 固有規則：核心人數不足時，優先從「機動組後備池」依志願與延續性補位
                                const mobileCands = workingNow
                                    .filter(st => !placed.has(st.canon) && mobileSet.has(st.canon) && smartIsGenderAllowed(st.canon, locId, true))
                                    .map(st => {
                                        const prefIdx = (st.prefs || []).indexOf(locId);
                                        const prefBonus = prefIdx === 1 ? 45 : (prefIdx === 2 ? 30 : (prefIdx === 0 ? 50 : 0));
                                        const cont = prevLocOf[st.canon] === locId ? 36 : 0;
                                        const sc = window.SchedLearning.getAffinityScore('clean', st.canon, locId, pKey);
                                        return { st, score: sc.total + prefBonus + cont, reason: sc.reason };
                                    })
                                    .sort((a, b) => b.score - a.score);

                                if (mobileCands.length) {
                                    const pick = mobileCands[0];
                                    buckets[locId].push(pick.st);
                                    placed.add(pick.st.canon);
                                    slotReason[pick.st.canon] = isEarlyMorning && locId === 'pt_4'
                                        ? '⚡ 早班機動兼崗補魚檔'
                                        : `🛡️ 機動補位${stShort}`;
                                    slotTier[pick.st.canon] = 'reliever';
                                    continue;
                                }

                                // 其次從非機動空閒人員補位
                                const freeNonMob = workingNow
                                    .filter(st => !placed.has(st.canon) && !mobileSet.has(st.canon) && smartIsGenderAllowed(st.canon, locId, true))
                                    .map(st => {
                                        const prefIdx = (st.prefs || []).indexOf(locId);
                                        const prefBonus = prefIdx === 0 ? 45 : (prefIdx === 1 ? 28 : (prefIdx === 2 ? 16 : 0));
                                        const cont = prevLocOf[st.canon] === locId ? 32 : 0;
                                        const sc = window.SchedLearning.getAffinityScore('clean', st.canon, locId, pKey);
                                        return { st, score: sc.total + prefBonus + cont, reason: sc.reason };
                                    })
                                    .sort((a, b) => b.score - a.score);

                                if (freeNonMob.length) {
                                    const pick = freeNonMob[0];
                                    buckets[locId].push(pick.st);
                                    placed.add(pick.st.canon);
                                    slotReason[pick.st.canon] = (isEarlyMorning && locId === 'pt_4')
                                        ? `🌅 早班魚檔保障 (${pick.reason})`
                                        : `🔄 自動補位 (${pick.reason})`;
                                    slotTier[pick.st.canon] = 'auto';
                                    continue;
                                }
                                break;
                            }
                        });

                        // 原版固有規則：性別鎖定崗（男廁／女廁／一樓）雙層保底換位
                        const genderLockedLocs = ['pt_8', 'pt_9', 'pt_1'];
                        genderLockedLocs.forEach(toiletLoc => {
                            const tq = quotaOf(toiletLoc);
                            if (tq.closed || tq.min <= 0 || buckets[toiletLoc].length >= tq.min) return;

                            // 第一層：從多人崗位（如魚檔 >=2 人）調同性別支援，不足再由機動補回原崗
                            const directPool = [];
                            ['pt_4', 'pt_3'].forEach(dLoc => {
                                const dList = buckets[dLoc] || [];
                                if (dList.length < 2) return;
                                const surplus = dList.length > quotaOf(dLoc).min ? 1 : 0;
                                dList.forEach((st, dIdx) => {
                                    if (!smartIsGenderAllowed(st.canon, toiletLoc, true)) return;
                                    directPool.push({
                                        st, dLoc, dIdx, surplus,
                                        hasPref: (st.prefs || []).includes(toiletLoc) ? 1 : 0,
                                        cont: prevLocOf[st.canon] === toiletLoc ? 1 : 0
                                    });
                                });
                            });
                            if (directPool.length) {
                                directPool.sort((a, b) => (b.hasPref - a.hasPref) || (b.surplus - a.surplus) || (b.cont - a.cont));
                                const pick = directPool[0];
                                buckets[pick.dLoc] = buckets[pick.dLoc].filter(x => x.canon !== pick.st.canon);
                                buckets[toiletLoc].push(pick.st);
                                slotReason[pick.st.canon] = '🆘 性別崗保底支援';
                                slotTier[pick.st.canon] = 'auto';
                                if (buckets[pick.dLoc].length < quotaOf(pick.dLoc).min) {
                                    const refill = workingNow.find(st => !placed.has(st.canon) && smartIsGenderAllowed(st.canon, pick.dLoc, true));
                                    if (refill) {
                                        buckets[pick.dLoc].push(refill);
                                        placed.add(refill.canon);
                                        slotReason[refill.canon] = mobileSet.has(refill.canon) ? '🛡️ 機動補回空缺' : '🔄 換位補守';
                                        slotTier[refill.canon] = mobileSet.has(refill.canon) ? 'reliever' : 'auto';
                                    }
                                }
                                return;
                            }

                            // 第二層：從單人非性別崗（花園仔）借調同性別，再由機動或魚檔餘額接手花園仔
                            if (buckets.pt_3.length === 1 && smartIsGenderAllowed(buckets.pt_3[0].canon, toiletLoc, true)) {
                                const donor = buckets.pt_3[0];
                                let repl = workingNow
                                    .filter(st => !placed.has(st.canon) && smartIsGenderAllowed(st.canon, 'pt_3', true))
                                    .sort((a, b) => (mobileSet.has(b.canon) ? 1 : 0) - (mobileSet.has(a.canon) ? 1 : 0))[0] || null;
                                let replFromFish = false;
                                if (!repl && buckets.pt_4.length >= 2) {
                                    repl = buckets.pt_4[buckets.pt_4.length - 1];
                                    replFromFish = true;
                                }
                                if (repl) {
                                    buckets.pt_3 = [repl];
                                    if (replFromFish) {
                                        buckets.pt_4 = buckets.pt_4.filter(x => x.canon !== repl.canon);
                                    } else {
                                        placed.add(repl.canon);
                                    }
                                    slotReason[repl.canon] = replFromFish ? '🔄 換位接守花園仔' : '🛡️ 機動接守花園仔';
                                    slotTier[repl.canon] = replFromFish ? 'auto' : 'reliever';
                                    buckets[toiletLoc].push(donor);
                                    slotReason[donor.canon] = '🆘 性別崗保底換位';
                                    slotTier[donor.canon] = 'auto';
                                }
                            }
                        });

                        // 階段 2.5：機動崗位（pt_6）主力歸位、06:30–08:00 早班兼崗與指定頂更／後備補位
                        const dualMobileCanons = new Set();
                        workingNow.forEach(st => {
                            if (!mobileSet.has(st.canon)) return;
                            if (!placed.has(st.canon)) {
                                buckets.pt_6.push(st);
                                placed.add(st.canon);
                                slotReason[st.canon] = '⭐ 機動主力';
                                slotTier[st.canon] = 'primary';
                            } else if (isEarlyMorning) {
                                // 固有規則：06:30–08:00 早班機動支援核心／魚檔時，同時保留於機動崗位
                                alsoMobile[st.canon][idx] = true;
                                dualMobileCanons.add(st.canon);
                                if (!buckets.pt_6.some(x => x.canon === st.canon)) {
                                    buckets.pt_6.push(st);
                                }
                            }
                        });

                        if (buckets.pt_6.length < 1) {
                            const mobEntry = plan.pt_6 || { relievers: [], backups: [] };
                            const tryFillMobile = (canon, tierKey, reasonText) => {
                                if (!workingSet.has(canon) || buckets.pt_6.some(x => x.canon === canon)) return false;
                                const st = staffMap.get(canon);
                                if (!st) return false;
                                if (!placed.has(canon)) {
                                    buckets.pt_6.push(st);
                                    placed.add(canon);
                                    slotReason[canon] = reasonText;
                                    slotTier[canon] = tierKey;
                                    return true;
                                }
                                // 僅在核心崗高於最低人數時借調，絕不破壞核心崗最低人數
                                const donorLoc = coreOrder.find(l => buckets[l].some(x => x.canon === canon) && buckets[l].length > quotaOf(l).min);
                                if (donorLoc) {
                                    buckets[donorLoc] = buckets[donorLoc].filter(x => x.canon !== canon);
                                    buckets.pt_6.push(st);
                                    slotReason[canon] = reasonText;
                                    slotTier[canon] = tierKey;
                                    return true;
                                }
                                return false;
                            };
                            let mobFilled = false;
                            for (const rc of (mobEntry.relievers || [])) {
                                if (tryFillMobile(rc, 'reliever', '🛡️ 頂更機動')) { mobFilled = true; break; }
                            }
                            if (!mobFilled) {
                                for (const bc of (mobEntry.backups || [])) {
                                    if (tryFillMobile(bc, 'backup', '🧰 後備機動')) { mobFilled = true; break; }
                                }
                            }
                        }

                        // 階段 3：剩餘未派人員依原版固有規則分流（非機動優先落位魚檔，絕不亂丟機動）
                        const remaining = workingNow.filter(st => !placed.has(st.canon));
                        const fishQ = quotaOf('pt_4');
                        const fishPrimSet = new Set(plan.pt_4?.primary || []);
                        remaining.forEach(st => {
                            const myPrimLoc = coreOrder.find(l => (plan[l]?.primary || []).includes(st.canon)) || '';
                            const homeClosed = myPrimLoc && quotaOf(myPrimLoc).closed;
                            if (buckets.pt_4.length < fishQ.max) {
                                buckets.pt_4.push(st);
                                placed.add(st.canon);
                                slotReason[st.canon] = homeClosed
                                    ? '🌙 原崗關閉支援魚檔'
                                    : (isFishPeak ? '🔥 尖峰支援魚檔' : (fishPrimSet.has(st.canon) ? '⭐ 魚檔主力' : '🐟 非機動優先落位魚檔'));
                                slotTier[st.canon] = fishPrimSet.has(st.canon) ? 'primary' : 'auto';
                                return;
                            }

                            // 魚檔平時滿 3 人時，先檢查其他非機動未滿崗位，全場滿額仍併入魚檔支援
                            const openOther = coreOrder
                                .filter(l => l !== 'pt_4' && !quotaOf(l).closed && smartIsGenderAllowed(st.canon, l, true) && buckets[l].length < quotaOf(l).max)
                                .sort((a, b) => buckets[a].length - buckets[b].length);
                            if (openOther.length) {
                                const targetLoc = openOther[0];
                                buckets[targetLoc].push(st);
                                placed.add(st.canon);
                                slotReason[st.canon] = `🔄 魚檔滿額轉補${getSmartCellShortLabel(targetLoc, true)}`;
                                slotTier[st.canon] = 'auto';
                            } else {
                                buckets.pt_4.push(st);
                                placed.add(st.canon);
                                slotReason[st.canon] = homeClosed ? '🌙 原崗關閉支援魚檔' : '🐟 全場滿額併入魚檔支援';
                                slotTier[st.canon] = fishPrimSet.has(st.canon) ? 'primary' : 'auto';
                            }
                        });

                        // 先寫入固定 5 崗主要崗位，再寫入機動崗位（早班兼崗保留原支援崗位主值）
                        coreOrder.forEach(locId => {
                            (buckets[locId] || []).forEach(st => {
                                assigned[st.canon][idx] = locId;
                                reasons[st.canon][idx] = slotReason[st.canon] || '⭐ 主力崗位';
                                prevLocOf[st.canon] = locId;
                            });
                        });
                        (buckets.pt_6 || []).forEach(st => {
                            if (dualMobileCanons.has(st.canon)) {
                                reasons[st.canon][idx] = `${reasons[st.canon][idx]}（兼機動）`;
                            } else {
                                assigned[st.canon][idx] = 'pt_6';
                                reasons[st.canon][idx] = slotReason[st.canon] || '⭐ 機動主力';
                                prevLocOf[st.canon] = 'pt_6';
                            }
                        });

                        // 記錄全 6 崗（含機動崗位）的時段條狀態
                        stations.forEach(s => {
                            if (s.locId === 'pt_6') {
                                const arr = buckets.pt_6 || [];
                                const names = arr.map(st => st.canon);
                                const deployedMobile = workingNow
                                    .filter(st => mobileSet.has(st.canon) && !arr.some(x => x.canon === st.canon))
                                    .map(st => ({ canon: st.canon, locId: assigned[st.canon][idx] || '' }));
                                if (arr.length < 1) {
                                    slotSourceByLoc.pt_6[idx] = { kind: 'gap', names: [], reqMin: 1, deployedMobile };
                                } else {
                                    const hasPrimary = arr.some(st => mobileSet.has(st.canon));
                                    const firstTier = slotTier[arr[0].canon] || 'reliever';
                                    const kind = hasPrimary ? 'primary' : firstTier;
                                    slotSourceByLoc.pt_6[idx] = {
                                        kind,
                                        names,
                                        reqMin: 1,
                                        isDualEarly: isEarlyMorning && names.some(c => alsoMobile[c][idx]),
                                        deployedMobile
                                    };
                                }
                                return;
                            }
                            const q = quotaOf(s.locId);
                            if (q.closed || q.min <= 0) {
                                slotSourceByLoc[s.locId][idx] = { kind: 'closed', names: [], reqMin: 0 };
                                return;
                            }
                            const arr = buckets[s.locId] || [];
                            const names = arr.map(st => st.canon);
                            let kind = 'primary';
                            if (arr.length < q.min) {
                                kind = 'gap';
                            } else {
                                const coreTiers = arr.slice(0, q.min).map(st => slotTier[st.canon] || 'primary');
                                if (coreTiers.includes('auto')) kind = 'auto';
                                else if (coreTiers.includes('backup')) kind = 'backup';
                                else if (coreTiers.includes('reliever')) kind = 'reliever';
                                else kind = 'primary';
                            }
                            slotSourceByLoc[s.locId][idx] = { kind, names, reqMin: q.min };
                        });
                    } else {
                        // ===== 客服組（CS）固有規則排班 =====
                        const isNightClean = sM >= 1170; // 19:30–22:00 夜間大清專屬
                        if (isNightClean) {
                            const nightLocs = ['pt_2', 'pt_6'];
                            // 1) 主力（優先延續上段大清）
                            nightLocs.forEach(locId => {
                                const primNames = (plan[locId]?.primary || []).filter(c => workingSet.has(c) && !placed.has(c));
                                if (!primNames.length) return;
                                const pickCanon = primNames.find(c => prevLocOf[c] === locId) || primNames[0];
                                const st = staffMap.get(pickCanon);
                                if (st) {
                                    buckets[locId].push(st);
                                    placed.add(st.canon);
                                    slotReason[st.canon] = '🌙 夜間大清主力';
                                    slotTier[st.canon] = 'primary';
                                }
                            });
                            // 2) 頂更 → 後備 → 延續／志願／習慣補齊 1 人
                            nightLocs.forEach(locId => {
                                if (buckets[locId].length >= 1) return;
                                const entry = plan[locId] || { relievers: [], backups: [] };
                                const tryPick = (c, tier, rTxt) => {
                                    if (!workingSet.has(c) || placed.has(c)) return false;
                                    const st = staffMap.get(c);
                                    if (!st) return false;
                                    buckets[locId].push(st);
                                    placed.add(c);
                                    slotReason[c] = rTxt;
                                    slotTier[c] = tier;
                                    return true;
                                };
                                for (const rc of (entry.relievers || [])) {
                                    if (tryPick(rc, 'reliever', `🛡️ 頂更${getSmartCellShortLabel(locId, false)}`)) return;
                                }
                                for (const bc of (entry.backups || [])) {
                                    if (tryPick(bc, 'backup', `🧰 後備${getSmartCellShortLabel(locId, false)}`)) return;
                                }
                                const autoCands = workingNow
                                    .filter(st => !placed.has(st.canon))
                                    .map(st => {
                                        const cont = prevLocOf[st.canon] === locId ? 60 : 0;
                                        const prefIdx = (st.prefs || []).indexOf(locId);
                                        const prefB = prefIdx === 0 ? 40 : (prefIdx === 1 ? 24 : (prefIdx === 2 ? 12 : 0));
                                        const sc = window.SchedLearning.getAffinityScore('cs', st.canon, locId, 'evening');
                                        return { st, score: cont + prefB + sc.total };
                                    })
                                    .sort((a, b) => b.score - a.score);
                                if (autoCands.length) {
                                    const pick = autoCands[0].st;
                                    buckets[locId].push(pick);
                                    placed.add(pick.canon);
                                    slotReason[pick.canon] = '🌙 補齊夜間大清';
                                    slotTier[pick.canon] = 'auto';
                                }
                            });
                            // 固有規則：19:30–22:00 僅排一樓大清與地面大清各 1 人，其餘不排入客服室！
                        } else {
                            // 07:00–19:30 日間：13:00 上下午強制換班接力 ＋ 主力休息由專責頂位（不拉搭檔）
                            const isPmHalf = sM >= 780;
                            const dayCores = ['pt_3', 'pt_4', 'pt_5'];
                            const dayPrimaryOwnerOf = {};
                            const dayHomePostOf = new Map();
                            dayCores.forEach(locId => {
                                (plan[locId]?.primary || []).forEach(c => dayHomePostOf.set(c, locId));
                            });

                            // 階段 1：13:00 分界主力上崗
                            dayCores.forEach(locId => {
                                const pair = plan[locId]?.primary || [];
                                const primaryOwner = pair.length >= 2 ? (isPmHalf ? pair[1] : pair[0]) : (pair[0] || '');
                                dayPrimaryOwnerOf[locId] = primaryOwner;
                                if (primaryOwner && workingSet.has(primaryOwner) && !placed.has(primaryOwner)) {
                                    const st = staffMap.get(primaryOwner);
                                    buckets[locId].push(st);
                                    placed.add(primaryOwner);
                                    slotReason[primaryOwner] = pair.length >= 2
                                        ? (isPmHalf ? '⭐ 下午主力(13:00換班)' : '⭐ 上午主力(07:00–13:00)')
                                        : '⭐ 主力崗位';
                                    slotTier[primaryOwner] = 'primary';
                                }
                            });

                            // 階段 2：同崗搭檔銜接班次（僅主力未上班／已下班時銜接；主力休息時留給頂更專責頂位！）
                            dayCores.forEach(locId => {
                                if (buckets[locId].length >= 1) return;
                                const pair = plan[locId]?.primary || [];
                                const primaryOwner = dayPrimaryOwnerOf[locId];
                                if (primaryOwner && restAssigned[primaryOwner]?.[idx]) return; // 固有規則：主力休息時交由頂更專責頂位
                                const partner = pair.find(c => c !== primaryOwner && workingSet.has(c) && !placed.has(c));
                                if (partner) {
                                    const st = staffMap.get(partner);
                                    buckets[locId].push(st);
                                    placed.add(partner);
                                    slotReason[partner] = '⭐ 同崗搭檔銜接班次';
                                    slotTier[partner] = 'primary';
                                }
                            });

                            // 階段 3：本崗頂更 → 本崗後備 → 單人專責連續頂位 → 其餘空閒人員
                            dayCores.forEach(locId => {
                                if (buckets[locId].length >= 1) return;
                                const entry = plan[locId] || { relievers: [], backups: [] };
                                const stShort = getSmartCellShortLabel(locId, false);
                                const tryPick = (c, tier, rTxt) => {
                                    if (!workingSet.has(c) || placed.has(c)) return false;
                                    const st = staffMap.get(c);
                                    if (!st) return false;
                                    buckets[locId].push(st);
                                    placed.add(c);
                                    slotReason[c] = rTxt;
                                    slotTier[c] = tier;
                                    return true;
                                };
                                for (const rc of (entry.relievers || [])) {
                                    if (tryPick(rc, 'reliever', `🛡️ 頂更${stShort}`)) return;
                                }
                                for (const bc of (entry.backups || [])) {
                                    if (tryPick(bc, 'backup', `🧰 後備${stShort}`)) return;
                                }
                                const autoCands = workingNow
                                    .filter(st => !placed.has(st.canon))
                                    .sort((a, b) => {
                                        const aRel = csGlobalRelievers.indexOf(a.canon);
                                        const bRel = csGlobalRelievers.indexOf(b.canon);
                                        const aRelRank = aRel === -1 ? 999 : aRel;
                                        const bRelRank = bRel === -1 ? 999 : bRel;
                                        if (aRelRank !== bRelRank) return aRelRank - bRelRank;

                                        const aFree = dayHomePostOf.has(a.canon) ? 0 : 1;
                                        const bFree = dayHomePostOf.has(b.canon) ? 0 : 1;
                                        if (aFree !== bFree) return bFree - aFree;

                                        const aCont = prevLocOf[a.canon] === locId ? 1 : 0;
                                        const bCont = prevLocOf[b.canon] === locId ? 1 : 0;
                                        if (aCont !== bCont) return bCont - aCont;

                                        const scA = window.SchedLearning.getAffinityScore('cs', a.canon, locId, pKey).total;
                                        const scB = window.SchedLearning.getAffinityScore('cs', b.canon, locId, pKey).total;
                                        return scB - scA;
                                    });
                                if (autoCands.length) {
                                    const pick = autoCands[0];
                                    buckets[locId].push(pick);
                                    placed.add(pick.canon);
                                    if (!csGlobalRelievers.includes(pick.canon)) csGlobalRelievers.push(pick.canon);
                                    slotReason[pick.canon] = `🔄 專責頂位 #${csGlobalRelievers.indexOf(pick.canon) + 1}`;
                                    slotTier[pick.canon] = 'auto';
                                }
                            });

                            // 階段 4：日間剩餘人員歸位「客服室 (pt_1)」
                            workingNow.forEach(st => {
                                if (placed.has(st.canon)) return;
                                buckets.pt_1.push(st);
                                placed.add(st.canon);
                                const ownPost = dayHomePostOf.get(st.canon);
                                slotReason[st.canon] = ownPost ? `🎧 客服室（${getSmartCellShortLabel(ownPost, false)}搭檔待命）` : '🎧 客服室執勤';
                                slotTier[st.canon] = 'csroom';
                            });
                        }

                        Object.entries(buckets).forEach(([locId, arr]) => {
                            arr.forEach(st => {
                                assigned[st.canon][idx] = locId;
                                reasons[st.canon][idx] = slotReason[st.canon] || '⭐ 主力崗位';
                                prevLocOf[st.canon] = locId;
                            });
                        });

                        stations.forEach(s => {
                            const q = quotaOf(s.locId);
                            if (q.closed || q.min <= 0) {
                                slotSourceByLoc[s.locId][idx] = { kind: 'closed', names: [], reqMin: 0 };
                                return;
                            }
                            const arr = buckets[s.locId] || [];
                            const names = arr.map(st => st.canon);
                            let kind = 'primary';
                            if (arr.length < q.min) {
                                kind = 'gap';
                            } else {
                                const coreTiers = arr.slice(0, q.min).map(st => slotTier[st.canon] || 'primary');
                                if (coreTiers.includes('auto')) kind = 'auto';
                                else if (coreTiers.includes('backup')) kind = 'backup';
                                else if (coreTiers.includes('reliever')) kind = 'reliever';
                                else kind = 'primary';
                            }
                            slotSourceByLoc[s.locId][idx] = { kind, names, reqMin: q.min };
                        });
                    }
                });

                let totReq = 0, metReq = 0, totalGapSegs = 0;
                const gapCountByLoc = {};
                stations.forEach(s => {
                    let prevOpen = false;
                    let locGaps = 0;
                    slotSourceByLoc[s.locId].forEach(cell => {
                        if (cell.reqMin <= 0) { prevOpen = false; return; }
                        totReq++;
                        if (cell.kind !== 'gap') {
                            metReq++;
                            prevOpen = false;
                        } else {
                            if (!prevOpen) { locGaps++; totalGapSegs++; }
                            prevOpen = true;
                        }
                    });
                    gapCountByLoc[s.locId] = locGaps;
                });
                const coveragePct = totReq > 0 ? Math.round((metReq / totReq) * 100) : 100;

                return { assigned, alsoMobile, reasons, slotSourceByLoc, gapCountByLoc, totalGapSegs, coveragePct };
            },

            _buildAiWizardState(targetDateStr) {
                const isClean = window.currentMapRole === 'clean';
                const roleKey = isClean ? 'clean' : 'cs';
                window.SchedLearning.rebuildFromMultiDay(roleKey, { persist: false, silent: true });

                let dutyMembers = this.getDutyMembers(isClean).filter(m => isClean || !this.isProtectedFixedCsMember(m));
                // 客服組固有規則：若當日 7 日更表有填班次，合併納入（排除 OFF 與保留固定排班人員）
                if (!isClean && window.csWeeklyRosterStore?.[targetDateStr]) {
                    const rosterNames = Object.entries(window.csWeeklyRosterStore[targetDateStr])
                        .filter(([rawNm, v]) => {
                            const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(rawNm) : String(rawNm || '').trim();
                            const val = String(v || '').trim().toUpperCase();
                            return canon && !this.isProtectedFixedCsMember(canon) && val && val !== 'OFF';
                        })
                        .map(([rawNm]) => window.resolveMemberIdentity ? window.resolveMemberIdentity(rawNm) : String(rawNm || '').trim());
                    if (rosterNames.length) {
                        dutyMembers = Array.from(new Set([...rosterNames, ...dutyMembers])).filter(m => !this.isProtectedFixedCsMember(m));
                    }
                }
                if (!dutyMembers.length) {
                    window.showToast(isClean ? '⚠️ 請先在「名單」勾選今日出勤人員！' : '⚠️ 請先在「名單」勾選今日出勤人員，或在 7 日更表填入班次！', true);
                    return null;
                }

                const slots = this.getRoleSlots(isClean);
                const activeStaff = [];
                const staffMap = new Map();

                const isRangeInsideShift = (rs, re, shiftIvs) => (shiftIvs || []).some(([s, e]) => rs >= s && re <= e);
                const sumIvsMins = (ivs) => (ivs || []).reduce((sum, [s, e]) => sum + Math.max(0, e - s), 0);

                dutyMembers.forEach((canon, mIdx) => {
                    const sw = window.getMemberShiftWindowOnDate(canon, targetDateStr, isClean);
                    if (sw.isOff || !sw.intervals?.length) return;
                    const shiftIvs = sw.intervals.map(([s, e]) => [s, e]);
                    const prof = window.getMemberProfile(canon);
                    const totalWorkMins = sumIvsMins(shiftIvs);
                    const targetRestMins = this.getMemberTargetRestMins(canon, targetDateStr, shiftIvs, isClean);
                    const stats = window.SchedLearning.getMemberStats(roleKey, canon);
                    const prefs = this._getStrictPrefs(canon, isClean);
                    const manualRest = this.parseIdealRestPairs(prof?.idealRestTime).filter(([rs, re]) => isRangeInsideShift(rs, re, shiftIvs));
                    const st = {
                        canon,
                        mIdx,
                        gender: prof.gender || '女',
                        prof,
                        prefs,
                        primaryPref: prefs[0] || '',
                        swLabel: sw.label || shiftIvs.map(([s, e]) => `${smartMinsToStr(s)}-${smartMinsToStr(e)}`).join(','),
                        shiftIvs,
                        totalWorkMins,
                        manualRest,
                        targetRestMins,
                        favoriteRestMins: stats.favoriteRestHour ? smartToMins(stats.favoriteRestHour) : null,
                        stats,
                        inShift: slots.map(sl => {
                            const sM = smartToMins(sl.start), eM = smartToMins(sl.end);
                            return shiftIvs.some(([a, b]) => sM >= a && eM <= b);
                        }),
                        workable: slots.map(() => false),
                        restRanges: []
                    };
                    activeStaff.push(st);
                    staffMap.set(canon, st);
                });

                if (!activeStaff.length) {
                    window.showToast('⚠️ 當日所有勾選人員皆為例休或無排班時段！', true);
                    return null;
                }

                // ===== 完整保留原版智慧排班排休演算法（4 層成對錯峰＋性別／廁所／核心保護）＋融合 AI 歷史習慣 =====
                const restAssigned = {};
                const restReason = {};
                activeStaff.forEach(st => {
                    restAssigned[st.canon] = slots.map(() => false);
                    restReason[st.canon] = slots.map(() => '');
                });

                const totalRestLoad = {};
                const locRestLoad = {};
                const coreRestLoad = {};
                const genderRestLoad = { '男': {}, '女': {} };
                const availGenderBySlot = { '男': {}, '女': {} };
                const availToiletPrefBySlot = { pt_8: {}, pt_9: {}, pt_1: {} };
                const toiletPrefRestLoad = { pt_8: {}, pt_9: {}, pt_1: {} };

                const recordRestLoad = (restIvs, primaryLoc, gender, prefs = []) => {
                    if (primaryLoc && !locRestLoad[primaryLoc]) locRestLoad[primaryLoc] = {};
                    const hasMaleToilet = isClean && gender === '男' && (prefs.includes('pt_8') || primaryLoc === 'pt_8');
                    const hasFemaleToilet = isClean && gender === '女' && (prefs.includes('pt_9') || primaryLoc === 'pt_9');
                    const hasFirstFloor = isClean && gender === '女' && (prefs.includes('pt_1') || primaryLoc === 'pt_1');
                    (restIvs || []).forEach(([rs, re]) => {
                        for (let t = rs; t < re; t += 30) {
                            totalRestLoad[t] = (totalRestLoad[t] || 0) + 1;
                            if (primaryLoc) locRestLoad[primaryLoc][t] = (locRestLoad[primaryLoc][t] || 0) + 1;
                            if (!isClean && ['pt_3', 'pt_4', 'pt_5'].includes(primaryLoc)) {
                                coreRestLoad[t] = (coreRestLoad[t] || 0) + 1;
                            }
                            if (gender && genderRestLoad[gender]) genderRestLoad[gender][t] = (genderRestLoad[gender][t] || 0) + 1;
                            if (hasMaleToilet) toiletPrefRestLoad.pt_8[t] = (toiletPrefRestLoad.pt_8[t] || 0) + 1;
                            if (hasFemaleToilet) toiletPrefRestLoad.pt_9[t] = (toiletPrefRestLoad.pt_9[t] || 0) + 1;
                            if (hasFirstFloor) toiletPrefRestLoad.pt_1[t] = (toiletPrefRestLoad.pt_1[t] || 0) + 1;
                        }
                    });
                };

                activeStaff.forEach(st => {
                    st.shiftIvs.forEach(([ivS, ivE]) => {
                        for (let t = ivS; t < ivE; t += 30) {
                            if (availGenderBySlot[st.gender]) availGenderBySlot[st.gender][t] = (availGenderBySlot[st.gender][t] || 0) + 1;
                            if (isClean) {
                                if (st.gender === '男' && st.prefs.includes('pt_8')) availToiletPrefBySlot.pt_8[t] = (availToiletPrefBySlot.pt_8[t] || 0) + 1;
                                if (st.gender === '女' && st.prefs.includes('pt_9')) availToiletPrefBySlot.pt_9[t] = (availToiletPrefBySlot.pt_9[t] || 0) + 1;
                                if (st.gender === '女' && st.prefs.includes('pt_1')) availToiletPrefBySlot.pt_1[t] = (availToiletPrefBySlot.pt_1[t] || 0) + 1;
                            }
                        }
                    });
                    if (st.manualRest.length > 0) {
                        recordRestLoad(st.manualRest, st.primaryPref, st.gender, st.prefs);
                    }
                });

                const forbiddenRestZones = isClean
                    ? [[0, 8 * 60], [13 * 60, 15 * 60], [19 * 60, 22 * 60]]
                    : [[13 * 60, 15 * 60], [19 * 60, 22 * 60]];
                const hitsForbiddenRest = (cs, ce) => forbiddenRestZones.some(([zs, ze]) => cs < ze && ce > zs);

                const pickAutoRestIntervals = (st, primaryLoc, avoid2000Block) => {
                    const { shiftIvs, targetRestMins, gender, mIdx, prefs, favoriteRestMins } = st;
                    if (!targetRestMins || targetRestMins <= 0 || !shiftIvs.length) return [];

                    const ownGenderLocks = isClean
                        ? [
                            ...(gender === '男' && (prefs.includes('pt_8') || primaryLoc === 'pt_8') ? ['pt_8'] : []),
                            ...(gender === '女' && (prefs.includes('pt_9') || primaryLoc === 'pt_9') ? ['pt_9'] : []),
                            ...(gender === '女' && (prefs.includes('pt_1') || primaryLoc === 'pt_1') ? ['pt_1'] : [])
                        ]
                        : [];

                    const shMin = shiftIvs[0][0];
                    const shMax = shiftIvs[shiftIvs.length - 1][1];
                    const isCsLongShift = !isClean && (st.totalWorkMins >= 11 * 60 || targetRestMins >= 120);
                    const minAllowedRestStart = isClean ? 8 * 60 : (isCsLongShift ? 11 * 60 : 0);

                    const getValidStarts = (segMins, respect2000, padEdge) => {
                        const list = [];
                        shiftIvs.forEach(([ivS, ivE]) => {
                            const startBound = Math.max(ivS + (padEdge ? 60 : 0), minAllowedRestStart);
                            const endBound = ivE - segMins - (padEdge ? 30 : 0);
                            for (let cand = startBound; cand <= endBound; cand += 30) {
                                const cEnd = cand + segMins;
                                if (hitsForbiddenRest(cand, cEnd)) continue;
                                if (respect2000 && segMins < 120 && cEnd > 1200) continue;
                                list.push(cand);
                            }
                        });
                        return list;
                    };

                    const scoreSingleSegment = (cand, segMins, idealAnchor, useAiFav = false) => {
                        let score = 0;
                        if (cand % 60 !== 0) score += (segMins <= 30 ? 4 : 28);

                        for (let t = cand; t < cand + segMins; t += 30) {
                            const curTot = totalRestLoad[t] || 0;
                            score += curTot === 0 ? 0 : (curTot === 1 ? 25 : (curTot === 2 ? 95 : curTot * 260));

                            if (primaryLoc && locRestLoad[primaryLoc]?.[t]) {
                                score += locRestLoad[primaryLoc][t] * 140;
                            }
                            if (!isClean && coreRestLoad[t]) {
                                const isCorePost = ['pt_3', 'pt_4', 'pt_5'].includes(primaryLoc);
                                score += coreRestLoad[t] * (isCorePost ? 1200 : 180);
                            }
                            if (isClean && gender && availGenderBySlot[gender]) {
                                const remainGender = (availGenderBySlot[gender][t] || 0) - (genderRestLoad[gender][t] || 0) - 1;
                                if (gender === '女') {
                                    if (remainGender <= 0) score += 9000;
                                    else if (remainGender === 1) score += 4500;
                                    else if (remainGender === 2) score += 220;
                                    else if (genderRestLoad[gender][t]) score += genderRestLoad[gender][t] * 70;
                                } else {
                                    if (remainGender <= 0) score += 8000;
                                    else if (remainGender === 1) score += 450;
                                    else if (genderRestLoad[gender][t]) score += genderRestLoad[gender][t] * 70;
                                }
                            }
                            ownGenderLocks.forEach(lockKey => {
                                if (availToiletPrefBySlot[lockKey]) {
                                    const remainPref = (availToiletPrefBySlot[lockKey][t] || 0) - (toiletPrefRestLoad[lockKey][t] || 0) - 1;
                                    if (remainPref <= 0) score += 3000;
                                    else if (remainPref === 1) score += 180;
                                }
                            });
                        }

                        if (!isClean && segMins <= 30 && ['pt_3', 'pt_4', 'pt_5'].includes(primaryLoc)) {
                            if (coreRestLoad[cand - 30] || coreRestLoad[cand + segMins]) {
                                score -= 22;
                            }
                        }

                        const anchor = (useAiFav && favoriteRestMins !== null && !hitsForbiddenRest(favoriteRestMins, favoriteRestMins + segMins))
                            ? favoriteRestMins
                            : idealAnchor;
                        score += Math.abs(cand - anchor) / (useAiFav && favoriteRestMins !== null ? 18 : 40);
                        score += ((cand / 30 + mIdx) % 3) * 0.4;
                        return score;
                    };

                    const pickBestSingle = (segMins) => {
                        const isPtHalfRest = segMins > 0 && segMins <= 30;
                        const idealAnchor = isPtHalfRest ? (10 * 60 + 30) : (shMin <= 9 * 60 ? 11 * 60 : 16 * 60);

                        let cands = [];
                        if (isPtHalfRest) {
                            const in10to12 = (arr) => arr.filter(c => c >= 10 * 60 && (c + segMins) <= 12 * 60 && c >= shMin + 30);
                            cands = in10to12(getValidStarts(segMins, avoid2000Block, true));
                            if (!cands.length) cands = in10to12(getValidStarts(segMins, avoid2000Block, false));
                        }
                        if (!cands.length) cands = getValidStarts(segMins, avoid2000Block, true);
                        if (!cands.length) cands = getValidStarts(segMins, avoid2000Block, false);
                        if (!cands.length) cands = getValidStarts(segMins, false, false);
                        if (!cands.length) return [];

                        let bestStart = cands[0], bestScore = Infinity;
                        cands.forEach(cand => {
                            const sc = scoreSingleSegment(cand, segMins, idealAnchor, true);
                            if (sc < bestScore) { bestScore = sc; bestStart = cand; }
                        });
                        return [[bestStart, bestStart + segMins]];
                    };

                    const pickBestPair = (planPairs) => {
                        const gapTiers = [
                            { minGap: 120, respect2000: avoid2000Block, padEdge: true,  tierPenalty: 0 },
                            { minGap: 120, respect2000: avoid2000Block, padEdge: false, tierPenalty: 20 },
                            { minGap: 60,  respect2000: avoid2000Block, padEdge: false, tierPenalty: 55 },
                            { minGap: 30,  respect2000: false,          padEdge: false, tierPenalty: 120 }
                        ];

                        let globalBestPair = null;
                        let globalBestScore = Infinity;

                        gapTiers.forEach(tier => {
                            planPairs.forEach(([seg1, seg2]) => {
                                if (seg1 <= 0 || seg2 <= 0) return;
                                const starts1 = getValidStarts(seg1, tier.respect2000, tier.padEdge);
                                const starts2 = getValidStarts(seg2, tier.respect2000, tier.padEdge);
                                if (!starts1.length || !starts2.length) return;

                                const anchor1 = Math.max(shMin + 120, 10 * 60, minAllowedRestStart);
                                const anchor2 = Math.min(shMax - seg2 - 60, 16 * 60);

                                // 預先計算各單段評分，避免內層雙迴圈重複計算 scores2 達 starts1.length 倍
                                const scores1 = starts1.map(s1 => scoreSingleSegment(s1, seg1, anchor1, true));
                                const scores2 = starts2.map(s2 => scoreSingleSegment(s2, seg2, anchor2, false));

                                for (let i1 = 0; i1 < starts1.length; i1++) {
                                    const s1 = starts1[i1];
                                    const e1 = s1 + seg1;
                                    const sc1 = scores1[i1];
                                    const minS2 = e1 + tier.minGap;
                                    for (let i2 = 0; i2 < starts2.length; i2++) {
                                        const s2 = starts2[i2];
                                        if (s2 < minS2) continue;
                                        let sc = sc1 + scores2[i2] + tier.tierPenalty;
                                        if (e1 <= 13 * 60 && s2 >= 15 * 60) sc -= 18;
                                        if (sc < globalBestScore) {
                                            globalBestScore = sc;
                                            globalBestPair = [[s1, e1], [s2, s2 + seg2]];
                                        }
                                    }
                                }
                            });
                        });

                        return globalBestPair;
                    };

                    if (targetRestMins < 120) return pickBestSingle(targetRestMins);
                    if (targetRestMins >= 240) {
                        const capped = Math.min(targetRestMins, 240);
                        const pair22 = pickBestPair([[120, capped - 120]]);
                        if (pair22) return pair22;
                        const pair31 = pickBestPair([[180, capped - 180], [capped - 180, 180]]);
                        if (pair31) return pair31;
                        return pickBestSingle(180);
                    }
                    if (targetRestMins >= 180) {
                        const rem = targetRestMins - 120;
                        const pair21 = pickBestPair(rem === 120 ? [[120, 120]] : [[120, rem], [rem, 120]]);
                        if (pair21) return pair21;
                        if (targetRestMins > 180) {
                            const rem3 = targetRestMins - 180;
                            const pair3x = pickBestPair([[180, rem3], [rem3, 180]]);
                            if (pair3x) return pair3x;
                        }
                        return pickBestSingle(180);
                    }
                    const rem2 = targetRestMins - 60;
                    const pair11 = pickBestPair(rem2 === 60 ? [[60, 60]] : [[60, rem2], [rem2, 60]]);
                    if (pair11) return pair11;
                    return pickBestSingle(targetRestMins);
                };

                const isSlotInRest = (sStartM, sEndM, intervals) => {
                    const slotLen = Math.max(1, sEndM - sStartM);
                    const overlapMins = (intervals || []).reduce((sum, [rS, rE]) => {
                        const ov = Math.min(sEndM, rE) - Math.max(sStartM, rS);
                        return sum + (ov > 0 ? ov : 0);
                    }, 0);
                    return overlapMins >= (slotLen >= 120 ? 90 : slotLen / 2);
                };

                const applyRestForStaff = (st, primaryLoc, avoid2000Block) => {
                    const restIvs = st.manualRest.length > 0
                        ? st.manualRest
                        : pickAutoRestIntervals(st, primaryLoc, avoid2000Block);
                    if (st.manualRest.length === 0 && restIvs.length > 0) {
                        recordRestLoad(restIvs, primaryLoc, st.gender, st.prefs);
                    }
                    const isManual = st.manualRest.length > 0;
                    slots.forEach((sl, i) => {
                        if (!st.inShift[i]) return;
                        const sM = smartToMins(sl.start), eM = smartToMins(sl.end);
                        if (isSlotInRest(sM, eM, restIvs)) {
                            restAssigned[st.canon][i] = true;
                            const hitFav = !isManual && st.favoriteRestMins !== null && restIvs.some(([rs]) => Math.abs(rs - st.favoriteRestMins) <= 30);
                            restReason[st.canon][i] = isManual
                                ? '☕ 個人固定休息時段'
                                : (hitFav ? `☕ 符合歷史習慣休 ${st.stats.favoriteRestHour}` : '☕ 智慧錯峰排休');
                        }
                    });
                };

                const stations = this.getAiWizardStations(isClean);
                const plan = {};
                stations.forEach(s => { plan[s.locId] = { primary: [], relievers: [], backups: [], _relieverTouched: false }; });

                if (!isClean) {
                    const coreStations = ['pt_3', 'pt_4', 'pt_5'];
                    const countCov = (ivs, sB, eB) => {
                        let c = 0;
                        for (let t = sB; t < eB; t += 30) {
                            if ((ivs || []).some(([s, e]) => t >= s && (t + 30) <= e)) c++;
                        }
                        return c;
                    };
                    const AM_START = 7 * 60, SPLIT_NOON = 13 * 60, PM_END = 19 * 60 + 30;
                    const morningLeads = {};
                    const usedPair = new Set();
                    const csHomePostOf = new Map();

                    // 上午搭檔（07:00–13:00）：融合原版志願／早班加分與 AI 上午習慣
                    coreStations.forEach(locId => {
                        let best = null, bestSc = -Infinity;
                        activeStaff.forEach(st => {
                            if (usedPair.has(st.canon)) return;
                            const amCov = countCov(st.shiftIvs, AM_START, SPLIT_NOON);
                            if (amCov === 0) return;
                            const pmCov = countCov(st.shiftIvs, SPLIT_NOON, PM_END);
                            const prefIdx = st.prefs.indexOf(locId);
                            const prefSc = prefIdx === 0 ? 52 : (prefIdx === 1 ? 34 : (prefIdx === 2 ? 18 : 0));
                            const csRoomPen = (prefIdx === -1 && st.prefs[0] === 'pt_1') ? -24 : 0;
                            const start7Bonus = countCov(st.shiftIvs, AM_START, AM_START + 30) > 0 ? 18 : 0;
                            const pureAmBonus = pmCov <= 4 ? 14 : 0;
                            const aiSc = window.SchedLearning.getAffinityScore('cs', st.canon, locId, 'morning').total;
                            const sc = prefSc + csRoomPen + start7Bonus + pureAmBonus + amCov * 4.5 + aiSc * 0.8;
                            if (sc > bestSc) { bestSc = sc; best = st; }
                        });
                        if (best) {
                            morningLeads[locId] = best.canon;
                            usedPair.add(best.canon);
                            csHomePostOf.set(best.canon, locId);
                        }
                    });

                    // 下午搭檔（13:00–19:30）：13:00 準時換班接力
                    const afternoonLeads = {};
                    coreStations.forEach(locId => {
                        let best = null, bestSc = -Infinity;
                        activeStaff.forEach(st => {
                            if (usedPair.has(st.canon)) return;
                            const pmCov = countCov(st.shiftIvs, SPLIT_NOON, PM_END);
                            if (pmCov === 0) return;
                            const prefIdx = st.prefs.indexOf(locId);
                            const prefSc = prefIdx === 0 ? 52 : (prefIdx === 1 ? 34 : (prefIdx === 2 ? 18 : 0));
                            const csRoomPen = (prefIdx === -1 && st.prefs[0] === 'pt_1') ? -24 : 0;
                            const on1300Bonus = countCov(st.shiftIvs, SPLIT_NOON, SPLIT_NOON + 30) > 0 ? 18 : 0;
                            const aiSc = window.SchedLearning.getAffinityScore('cs', st.canon, locId, 'afternoon').total;
                            const sc = prefSc + csRoomPen + on1300Bonus + pmCov * 5 + aiSc * 0.8;
                            if (sc > bestSc) { bestSc = sc; best = st; }
                        });
                        if (best) {
                            afternoonLeads[locId] = best.canon;
                            usedPair.add(best.canon);
                            csHomePostOf.set(best.canon, locId);
                        }
                    });

                    coreStations.forEach(locId => {
                        if (morningLeads[locId]) plan[locId].primary.push(morningLeads[locId]);
                        if (afternoonLeads[locId] && !plan[locId].primary.includes(afternoonLeads[locId])) {
                            plan[locId].primary.push(afternoonLeads[locId]);
                        }
                    });

                    // 客服排休順序：核心 3 崗（30 分鐘短休最先）→ 其他客服室人員
                    const csRestOrder = [...activeStaff].sort((a, b) => {
                        const pri = (x) => csHomePostOf.has(x.canon) ? ((x.targetRestMins > 0 && x.targetRestMins <= 30) ? 0 : 1) : 2;
                        return (pri(a) - pri(b)) || (a.mIdx - b.mIdx);
                    });
                    csRestOrder.forEach(st => {
                        applyRestForStaff(st, csHomePostOf.get(st.canon) || st.primaryPref || 'pt_1', false);
                    });

                    // 晚間大清（19:30–22:00）：一樓大清、地面大清各 1 人
                    const eveningStaff = activeStaff.filter(st => slots.some((sl, i) => st.inShift[i] && !restAssigned[st.canon][i] && smartToMins(sl.start) >= 1170));
                    const ePairs = [];
                    ['pt_2', 'pt_6'].forEach(locId => {
                        eveningStaff.forEach(st => {
                            const prefIdx = st.prefs.indexOf(locId);
                            const prefB = prefIdx === 0 ? 45 : (prefIdx === 1 ? 26 : (prefIdx === 2 ? 14 : 0));
                            const sc = window.SchedLearning.getAffinityScore('cs', st.canon, locId, 'evening');
                            ePairs.push({ locId, st, score: prefB + sc.total });
                        });
                    });
                    ePairs.sort((a, b) => b.score - a.score);
                    const usedEve = new Set();
                    ePairs.forEach(p => {
                        if (!plan[p.locId].primary.length && !usedEve.has(p.st.canon)) {
                            plan[p.locId].primary.push(p.st.canon);
                            usedEve.add(p.st.canon);
                        }
                    });
                } else {
                    // 清潔排休順序：性別鎖定崗（男廁／女廁／一樓）優先排休，保護同性別人數不撞休
                    const cleanRestOrder = [...activeStaff].sort((a, b) => {
                        const aT = (a.prefs.includes('pt_8') || a.prefs.includes('pt_9') || a.prefs.includes('pt_1')) ? 1 : 0;
                        const bT = (b.prefs.includes('pt_8') || b.prefs.includes('pt_9') || b.prefs.includes('pt_1')) ? 1 : 0;
                        return (bT - aT) || (a.mIdx - b.mIdx);
                    });
                    cleanRestOrder.forEach(st => {
                        applyRestForStaff(st, st.primaryPref, true);
                    });
                }

                activeStaff.forEach(st => {
                    const restIdxs = [];
                    slots.forEach((_, i) => {
                        st.workable[i] = st.inShift[i] && !restAssigned[st.canon][i];
                        if (restAssigned[st.canon][i]) restIdxs.push(i);
                    });
                    st.restRanges = this._compressSlotIdxsToRanges(slots, restIdxs);
                });

                if (isClean) {
                    const lockedPrimary = new Set();
                    const countOpenWork = (st, locId) => slots.reduce((sum, sl, i) => {
                        if (!st.workable[i]) return sum;
                        const q = this.getStationSlotQuota(locId, smartToMins(sl.start), smartToMins(sl.end), true);
                        return sum + (q.max > 0 ? 1 : 0);
                    }, 0);

                    // 固有規則 1：第 1 志願為「機動 (pt_6)」者先鎖入機動組後備池，不被固定崗搶走
                    activeStaff.forEach(st => {
                        if (st.prefs[0] === 'pt_6') {
                            plan.pt_6.primary.push(st.canon);
                            lockedPrimary.add(st.canon);
                        }
                    });

                    // 固有規則 2＋AI 演化：核心 5 崗依「個人志願＋板塊順序＋AI 歷史習慣＋覆蓋時數」預選主力
                    const pickOrder = [
                        { locId: 'pt_8', need: 1 },
                        { locId: 'pt_9', need: 1 },
                        { locId: 'pt_1', need: 1 },
                        { locId: 'pt_3', need: 1 },
                        { locId: 'pt_4', need: 2 }
                    ];
                    pickOrder.forEach(({ locId, need }) => {
                        for (let c = 0; c < need; c++) {
                            const cands = activeStaff
                                .filter(st => !lockedPrimary.has(st.canon) && smartIsGenderAllowed(st.canon, locId, true) && countOpenWork(st, locId) > 0)
                                .map(st => {
                                    const prefIdx = st.prefs.indexOf(locId);
                                    const prefBonus = prefIdx === 0 ? 44 : (prefIdx === 1 ? 22 : (prefIdx === 2 ? 10 : 0));
                                    const boardPen = prefIdx >= 0 ? Math.min(8, this._getBoardOrderIdx(prefIdx, locId, st.canon, 'clean') * 0.6) : 0;
                                    const sc = window.SchedLearning.getAffinityScore('clean', st.canon, locId, 'morning');
                                    return { st, score: prefBonus - boardPen + sc.total + Math.min(18, countOpenWork(st, locId) * 0.9) };
                                })
                                .sort((a, b) => b.score - a.score);
                            if (cands.length) {
                                plan[locId].primary.push(cands[0].st.canon);
                                lockedPrimary.add(cands[0].st.canon);
                            }
                        }
                    });

                    // 魚檔第 3 位主力（保留早班 3 人保障，排除明顯偏機動者）
                    const fish3Cands = activeStaff
                        .filter(st => !lockedPrimary.has(st.canon) && countOpenWork(st, 'pt_4') > 0)
                        .map(st => {
                            const hasMobPref = st.prefs.includes('pt_6');
                            const fishPrefB = st.prefs[0] === 'pt_4' ? 36 : (st.prefs.includes('pt_4') ? 16 : 0);
                            const fishSc = window.SchedLearning.getAffinityScore('clean', st.canon, 'pt_4', 'morning');
                            const mobSc = window.SchedLearning.getAffinityScore('clean', st.canon, 'pt_6', 'morning');
                            return { st, score: fishPrefB + fishSc.total - (hasMobPref ? 28 : 0), diff: (fishPrefB + fishSc.total) - (hasMobPref ? 30 : 0) - mobSc.total };
                        })
                        .filter(x => x.diff >= -5)
                        .sort((a, b) => b.score - a.score);
                    if (fish3Cands.length) {
                        plan.pt_4.primary.push(fish3Cands[0].st.canon);
                        lockedPrimary.add(fish3Cands[0].st.canon);
                    }

                    // 固有規則 3：預選「機動」主力——含第 2/3 志願為機動，或 AI 歷史明顯常任機動者；若仍無任何機動主力且尚有餘員，挑 1 位最適合者擔任機動主力，其餘非機動人員自動彈性支援魚檔
                    activeStaff.forEach(st => {
                        if (lockedPrimary.has(st.canon)) return;
                        const hasMobPref = st.prefs.includes('pt_6');
                        const mobAff = window.SchedLearning.getAffinityScore('clean', st.canon, 'pt_6', 'morning');
                        const fishAff = window.SchedLearning.getAffinityScore('clean', st.canon, 'pt_4', 'morning');
                        const strongAiMob = (mobAff.learnedStationScore || 0) >= 25 && mobAff.total > fishAff.total;
                        if (hasMobPref || strongAiMob) {
                            plan.pt_6.primary.push(st.canon);
                            lockedPrimary.add(st.canon);
                        }
                    });
                    if (!plan.pt_6.primary.length) {
                        const fallbackMob = activeStaff
                            .filter(st => !lockedPrimary.has(st.canon) && countOpenWork(st, 'pt_6') > 0)
                            .map(st => ({
                                st,
                                score: window.SchedLearning.getAffinityScore('clean', st.canon, 'pt_6', 'morning').total + Math.min(18, countOpenWork(st, 'pt_6') * 0.8)
                            }))
                            .sort((a, b) => b.score - a.score);
                        if (fallbackMob.length) {
                            plan.pt_6.primary.push(fallbackMob[0].st.canon);
                            lockedPrimary.add(fallbackMob[0].st.canon);
                        }
                    }
                }

                const summary = window.SchedLearning.getRoleSummary(roleKey);
                const wizard = {
                    targetDateStr, isClean, roleKey, slots, activeStaff, staffMap,
                    restAssigned, restReason, stations, plan,
                    stepIdx: 0,
                    historyDays: summary.dayCount,
                    candidateOrder: {}
                };

                stations.forEach(s => this._autoSuggestStationRelievers(wizard, s.locId));

                stations.forEach(s => {
                    const locId = s.locId;
                    const openIdxs = (isClean && locId === 'pt_6')
                        ? slots.map((_, i) => i)
                        : slots.reduce((arr, sl, i) => {
                            const q = this.getStationSlotQuota(locId, smartToMins(sl.start), smartToMins(sl.end), isClean);
                            if (q.max > 0) arr.push(i);
                            return arr;
                        }, []);
                    const pKey = getSmartPeriodKey(smartToMins(slots[openIdxs[0] || 0].start));
                    const entry = plan[locId];
                    const roleWeight = (canon) => {
                        if (entry.primary.includes(canon)) return 3000;
                        if (entry.relievers.includes(canon)) return 2000 - entry.relievers.indexOf(canon) * 20;
                        if (entry.backups.includes(canon)) return 1000 - entry.backups.indexOf(canon) * 20;
                        return 0;
                    };
                    wizard.candidateOrder[locId] = activeStaff
                        .filter(st => smartIsGenderAllowed(st.canon, locId, isClean) && openIdxs.some(i => st.workable[i]))
                        .sort((a, b) => {
                            const wDiff = roleWeight(b.canon) - roleWeight(a.canon);
                            if (wDiff !== 0) return wDiff;
                            const prefA = (a.prefs || []).includes(locId) ? 15 : 0;
                            const prefB = (b.prefs || []).includes(locId) ? 15 : 0;
                            const scA = window.SchedLearning.getAffinityScore(roleKey, a.canon, locId, pKey).total + prefA;
                            const scB = window.SchedLearning.getAffinityScore(roleKey, b.canon, locId, pKey).total + prefB;
                            if (scB !== scA) return scB - scA;
                            return a.canon.localeCompare(b.canon, 'zh-Hant');
                        })
                        .map(st => st.canon);
                });

                return wizard;
            },

            runLearnedAutoAssign(targetDateStr) {
                const roleKey = window.currentMapRole === 'clean' ? 'clean' : 'cs';
                if (!_smartCanEdit(roleKey)) {
                    return window.showToast?.('🔒 此功能未開放權限', true);
                }
                const wizard = this._buildAiWizardState(targetDateStr);
                if (!wizard) return;
                this._aiWizard = wizard;
                this.openAiStationWizardModal(true);
            },

            resetAiWizardDefaults() {
                if (!this._aiWizard) return;
                if (!_smartCanEdit(this._aiWizard.roleKey)) {
                    document.getElementById('smartActionPreviewModal')?.remove();
                    this._aiWizard = null;
                    return window.showToast?.('🔒 此功能未開放權限', true);
                }
                const prevIdx = this._aiWizard.stepIdx || 0;
                const fresh = this._buildAiWizardState(this._aiWizard.targetDateStr);
                if (!fresh) return;
                fresh.stepIdx = Math.min(prevIdx, fresh.stations.length - 1);
                this._aiWizard = fresh;
                this.openAiStationWizardModal(true);
                window.showToast('↺ 已恢復各崗位 AI 推薦陣容');
            },

            setAiWizardStep(stepIdx) {
                if (!this._aiWizard) return;
                const maxIdx = this._aiWizard.stations.length - 1;
                this._aiWizard.stepIdx = Math.max(0, Math.min(maxIdx, Number(stepIdx) || 0));
                this.openAiStationWizardModal(true);
            },

            autoSuggestCurrentStationRelievers(locId) {
                const wiz = this._aiWizard;
                if (!wiz || !wiz.plan[locId]) return;
                wiz.plan[locId]._relieverTouched = false;
                this._autoSuggestStationRelievers(wiz, locId);
                this.openAiStationWizardModal(false);
                window.showToast(`✨ 已依「${getSmartStationLabel(locId, wiz.isClean)}」目前空檔重新推薦頂更與後備`);
            },

            toggleAiWizardPick(locId, canon, roleType) {
                const wiz = this._aiWizard;
                if (!wiz || !wiz.plan[locId]) return;
                if (!_smartCanEdit(wiz.roleKey)) {
                    document.getElementById('smartActionPreviewModal')?.remove();
                    this._aiWizard = null;
                    return window.showToast?.('🔒 此功能未開放權限', true);
                }
                if (_smartIsFixedBlocked(canon, wiz.isClean)) {
                    return window.showToast?.(`🔒 固定保護人員「${canon}」不參與 AI 自動指派`, true);
                }
                if (!smartIsGenderAllowed(canon, locId, wiz.isClean)) {
                    return window.showToast?.(`⛔ ${canon} 性別不符合「${getSmartStationLabel(locId, wiz.isClean)}」規定`, true);
                }
                const entry = wiz.plan[locId];
                const arrKey = roleType === 'primary' ? 'primary' : (roleType === 'reliever' ? 'relievers' : 'backups');
                const alreadyIn = entry[arrKey].includes(canon);

                if (alreadyIn) {
                    entry[arrKey] = entry[arrKey].filter(c => c !== canon);
                    if (roleType !== 'primary') entry._relieverTouched = true;
                } else {
                    entry.primary = entry.primary.filter(c => c !== canon);
                    entry.relievers = entry.relievers.filter(c => c !== canon);
                    entry.backups = entry.backups.filter(c => c !== canon);
                    entry[arrKey].push(canon);

                    if (roleType === 'primary') {
                        const movedFrom = [];
                        wiz.stations.forEach(s => {
                            if (s.locId === locId) return;
                            if (!this._doStationsOverlap(locId, s.locId, wiz.slots, wiz.isClean)) return;
                            const other = wiz.plan[s.locId];
                            if (other && other.primary.includes(canon)) {
                                other.primary = other.primary.filter(c => c !== canon);
                                movedFrom.push(s.short);
                                if (!other._relieverTouched) this._autoSuggestStationRelievers(wiz, s.locId);
                            }
                        });
                        if (movedFrom.length) {
                            const disp = window.getScheduleDisplayLabel ? window.getScheduleDisplayLabel(canon) : canon;
                            window.showToast(`🔄 已將 ${disp} 從「${movedFrom.join('、')}」改任「${getSmartStationLabel(locId, wiz.isClean)}」主力`);
                        }
                    } else {
                        entry._relieverTouched = true;
                    }
                }

                if (wiz.isClean && locId === 'pt_6' && roleType === 'primary') {
                    wiz.stations.forEach(s => {
                        if (!wiz.plan[s.locId]?._relieverTouched) {
                            this._autoSuggestStationRelievers(wiz, s.locId);
                        }
                    });
                } else if (roleType === 'primary' && !entry._relieverTouched) {
                    this._autoSuggestStationRelievers(wiz, locId);
                }

                this.openAiStationWizardModal(false);
            },

            openAiStationWizardModal(resetScroll = false) {
                const wiz = this._aiWizard;
                if (!wiz) return;
                if (!_smartCanEdit(wiz.roleKey)) {
                    document.getElementById('smartActionPreviewModal')?.remove();
                    this._aiWizard = null;
                    return window.showToast?.('🔒 此功能未開放權限', true);
                }
                let modal = document.getElementById('smartActionPreviewModal');
                const isFirstOpen = !modal;
                const prevScroll = resetScroll ? 0 : (document.getElementById('aiWizardScrollArea')?.scrollTop || 0);
                if (!modal) {
                    modal = document.createElement('div');
                    modal.id = 'smartActionPreviewModal';
                    modal.className = 'fixed inset-0 bg-slate-900/65 backdrop-blur-sm z-[360] flex items-center justify-center p-2 sm:p-3';
                    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
                    document.body.appendChild(modal);
                }

                const { targetDateStr, isClean, roleKey, slots, activeStaff, staffMap, stations, plan, stepIdx, historyDays } = wiz;
                const sim = this.simulateAiWizardSchedule(wiz);
                const curSt = stations[stepIdx] || stations[0];
                const curLocId = curSt.locId;
                const isFishVertical = Boolean(isClean && curLocId === 'pt_4');
                const curEntry = plan[curLocId] || { primary: [], relievers: [], backups: [] };
                const curMeta = SMART_STATION_META[curLocId] || {};
                const gapInfo = this._computeStationGapInfo(wiz, curLocId);
                const dispOf = (c) => window.getScheduleDisplayLabel ? window.getScheduleDisplayLabel(c) : c;
                const restSvgIcon = '<svg class="w-2.5 h-2.5 shrink-0 opacity-80" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/></svg>';

                const stepTabsHtml = stations.map((s, idx) => {
                    const isAct = idx === stepIdx;
                    const m = SMART_STATION_META[s.locId] || {};
                    const stGaps = sim.gapCountByLoc[s.locId] || 0;
                    const pCnt = (plan[s.locId]?.primary || []).length;
                    const statusBadge = stGaps === 0
                        ? `<span class="text-[9.5px] font-black px-1 py-0 rounded-full ${isAct ? 'bg-emerald-400/25 text-emerald-100' : 'bg-emerald-50 text-emerald-700'}">✓</span>`
                        : `<span class="text-[9.5px] font-black px-1 py-0 rounded-full ${isAct ? 'bg-rose-400/35 text-rose-100' : 'bg-rose-50 text-rose-600'}">缺${stGaps}</span>`;
                    return `
                    <button type="button" onclick="window.SmartSched.setAiWizardStep(${idx})"
                        class="px-2.5 py-1.5 rounded-xl border text-xs font-black flex items-center gap-1.5 shrink-0 transition-colors active:scale-95 ${isAct ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs' : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'}">
                        <span class="w-4 h-4 rounded-full text-[10px] font-mono flex items-center justify-center shrink-0 ${isAct ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'}">${idx + 1}</span>
                        <span class="w-2 h-2 rounded-full shrink-0" style="background:${isAct ? '#ffffff' : (m.dot || '#64748b')};"></span>
                        <span>${window.esc(s.short)}</span>
                        <span class="text-[10px] font-mono ${isAct ? 'text-indigo-100' : 'text-slate-400'}">${pCnt}人</span>
                        ${statusBadge}
                    </button>`;
                }).join('');

                const barStartMin = isClean ? 390 : 420;
                const barEndMin = 1320;
                const halfHourCells = [];
                const locSimCells = sim.slotSourceByLoc[curLocId] || [];
                const curPrimSet = new Set(curEntry.primary || []);
                const curRelSet = new Set(curEntry.relievers || []);
                const curBakSet = new Set(curEntry.backups || []);
                const rankStaffInBar = (c) => curPrimSet.has(c) ? 0 : (curRelSet.has(c) ? 1 : (curBakSet.has(c) ? 2 : 3));
                const isCsSplitCore = !isClean && ['pt_3', 'pt_4', 'pt_5'].includes(curLocId) && (curEntry.primary || []).length >= 2;

                for (let m = barStartMin; m < barEndMin; m += 30) {
                    const segStart = smartMinsToStr(m);
                    const segEnd = smartMinsToStr(m + 30);
                    let matchedIdx = slots.findIndex(sl => smartToMins(sl.start) <= m && smartToMins(sl.end) >= m + 30);
                    if (matchedIdx === -1) {
                        matchedIdx = slots.findIndex(sl => smartToMins(sl.start) < m + 30 && smartToMins(sl.end) > m);
                    }
                    const cell = matchedIdx >= 0 ? locSimCells[matchedIdx] : null;
                    let state = 'closed';
                    if (cell) {
                        if (cell.kind === 'primary') state = 'primary';
                        else if (cell.kind === 'reliever' || cell.kind === 'backup' || cell.kind === 'auto') state = 'reliever';
                        else if (cell.kind === 'gap') state = 'gap';
                    }
                    const orderedNames = cell && Array.isArray(cell.names)
                        ? [...cell.names].sort((a, b) => {
                            const rDiff = rankStaffInBar(a) - rankStaffInBar(b);
                            return rDiff !== 0 ? rDiff : a.localeCompare(b, 'zh-Hant');
                        })
                        : [];
                    let restingPrims = [];
                    if (state !== 'closed' && matchedIdx >= 0) {
                        const activeHalfPrim = m < 780 ? curEntry.primary[0] : curEntry.primary[1];
                        const relevantPrims = isCsSplitCore
                            ? (activeHalfPrim && wiz.restAssigned?.[activeHalfPrim]?.[matchedIdx]
                                ? [activeHalfPrim]
                                : (state !== 'primary' ? curEntry.primary : []))
                            : (curEntry.primary || []);
                        restingPrims = relevantPrims.filter(c => Boolean(wiz.restAssigned?.[c]?.[matchedIdx]));
                    }
                    halfHourCells.push({
                        m, segStart, segEnd, cell, state,
                        names: orderedNames,
                        namesKey: orderedNames.join('|'),
                        reqMin: cell ? (cell.reqMin || 0) : 0,
                        isDualEarly: Boolean(cell?.isDualEarly),
                        deployedMobile: Array.isArray(cell?.deployedMobile) ? cell.deployedMobile : [],
                        restingPrims,
                        restKey: restingPrims.join('|'),
                        restMode: restingPrims.length ? (state === 'reliever' ? 'handoff' : (state === 'gap' ? 'gap' : 'partial')) : 'none'
                    });
                }

                const totalHalfSlots = halfHourCells.length;
                const restRuns = [];
                halfHourCells.forEach((hc, idx) => {
                    const prev = restRuns[restRuns.length - 1];
                    if (prev && prev.restKey === hc.restKey && prev.restMode === hc.restMode) {
                        prev.endIdx = idx;
                        prev.count++;
                        prev.endTime = hc.segEnd;
                    } else {
                        restRuns.push({
                            startIdx: idx,
                            endIdx: idx,
                            count: 1,
                            startTime: hc.segStart,
                            endTime: hc.segEnd,
                            names: hc.restingPrims,
                            restKey: hc.restKey,
                            restMode: hc.restMode
                        });
                    }
                });

                const hasAnyRestInTrack = restRuns.some(rr => rr.names.length > 0);
                const restTrackHtml = hasAnyRestInTrack
                    ? restRuns.map(rr => {
                        const widthPct = ((rr.count / totalHalfSlots) * 100).toFixed(4);
                        if (!rr.names.length) {
                            return `<div class="h-full shrink-0" style="width:${widthPct}%;"></div>`;
                        }
                        const dispNames = rr.names.map(dispOf).join('、');
                        let label = '休';
                        if (rr.restMode === 'handoff') {
                            label = rr.count >= 4 ? `${dispNames} 休息 → 換人` : (rr.count === 3 ? `${dispNames} 休·換人` : (rr.count === 2 ? `${dispNames} 休` : '休'));
                        } else if (rr.restMode === 'gap') {
                            label = rr.count >= 4 ? `${dispNames} 休息 · 缺人` : (rr.count === 3 ? `${dispNames} 休·缺` : (rr.count === 2 ? `${dispNames} 休` : '休'));
                        } else {
                            label = rr.count >= 4 ? `${dispNames} 休息` : (rr.count >= 2 ? `${dispNames} 休` : '休');
                        }
                        const pillCls = rr.restMode === 'gap'
                            ? 'bg-rose-50 border-rose-300 text-rose-700'
                            : (rr.restMode === 'handoff'
                                ? 'bg-emerald-50 border-emerald-300/95 text-emerald-800'
                                : 'bg-emerald-50/80 border-emerald-200 text-emerald-700');
                        const tipSuffix = rr.restMode === 'handoff'
                            ? '，此時段改由頂更人員換人接手'
                            : (rr.restMode === 'gap' ? '，此時段尚缺人頂更' : '，同崗尚有其他主力留守');
                        const tip = `${rr.startTime}–${rr.endTime} 主力休息（${dispNames}）${tipSuffix}`;
                        return `
                        <div class="h-full flex items-center justify-center shrink-0 px-[1px]" style="width:${widthPct}%;" title="${window.escAttr(tip)}">
                            <div class="w-full h-[18px] rounded-md border ${pillCls} text-[9.5px] font-black flex items-center justify-center gap-0.5 px-1 overflow-hidden shadow-2xs">
                                ${restSvgIcon}
                                <span class="truncate leading-none select-none">${window.esc(label)}</span>
                            </div>
                        </div>`;
                    }).join('')
                    : `<div class="w-full h-full flex items-center gap-1 text-[9.5px] font-bold text-slate-400 px-1 select-none">${restSvgIcon}<span>本崗開放時段主力無休息換人</span></div>`;

                const timelineSegsHtml = halfHourCells.map(({ m, state }, idx) => {
                    const cls = state === 'primary'
                        ? 'bg-indigo-500'
                        : (state === 'reliever'
                            ? 'bg-amber-400'
                            : (state === 'gap' ? 'bg-rose-500' : 'bg-slate-200/80'));
                    const dividerCls = idx === 0
                        ? ''
                        : (m % 60 === 0 ? 'border-l border-l-slate-900/15' : 'border-l border-l-white/30');
                    return `<div class="flex-1 h-full ${cls} ${dividerCls}"></div>`;
                }).join('');

                const timelineRuns = [];
                halfHourCells.forEach((hc, idx) => {
                    const prev = timelineRuns[timelineRuns.length - 1];
                    if (prev && prev.state === hc.state && prev.namesKey === hc.namesKey && prev.isDualEarly === hc.isDualEarly) {
                        prev.endIdx = idx;
                        prev.count++;
                        prev.endTime = hc.segEnd;
                        if (hc.reqMin > prev.reqMin) prev.reqMin = hc.reqMin;
                        hc.restingPrims.forEach(c => { if (!prev.restingPrims.includes(c)) prev.restingPrims.push(c); });
                        hc.deployedMobile.forEach(item => {
                            if (!prev.deployedMobile.some(x => x.canon === item.canon && x.locId === item.locId)) {
                                prev.deployedMobile.push(item);
                            }
                        });
                    } else {
                        timelineRuns.push({
                            startIdx: idx,
                            endIdx: idx,
                            count: 1,
                            startTime: hc.segStart,
                            endTime: hc.segEnd,
                            state: hc.state,
                            names: hc.names,
                            namesKey: hc.namesKey,
                            reqMin: hc.reqMin,
                            isDualEarly: hc.isDualEarly,
                            restingPrims: [...hc.restingPrims],
                            deployedMobile: [...hc.deployedMobile]
                        });
                    }
                });

                const fishMaxRows = isFishVertical
                    ? Math.max(2, ...timelineRuns.map(r => r.state === 'closed' ? 0 : (r.state === 'gap' ? r.names.length + 1 : r.names.length)))
                    : 1;
                const fishRowH = fishMaxRows >= 7 ? 22 : 24;
                const fishAvSize = fishMaxRows >= 7 ? 'w-[20px] h-[20px]' : 'w-[22px] h-[22px]';
                const fishRowGap = fishMaxRows >= 7 ? 2 : 3;
                const barHeightPx = isFishVertical
                    ? (fishMaxRows * fishRowH + Math.max(0, fishMaxRows - 1) * fishRowGap + 14)
                    : 36;

                const renderBarMiniAvatar = (canon, extraCls = '', sizeCls = 'w-[25px] h-[25px]') => {
                    const stObj = staffMap.get(canon);
                    const prof = stObj?.prof || (window.getMemberProfile ? window.getMemberProfile(canon) : {}) || {};
                    const disp = dispOf(canon);
                    if (isClean && window.buildCleanAvatarBadgeHtml) {
                        return `<span class="shrink-0 relative ${extraCls}" title="${window.escAttr(disp)}">${window.buildCleanAvatarBadgeHtml(prof, { sizeCls, haloInset: '-inset-[1.5px]', borderCls: 'border-[1.5px] border-white shadow-xs' })}</span>`;
                    }
                    const col = window.getMemberColorClass ? window.getMemberColorClass(canon) : { bg: 'bg-slate-100', text: 'text-slate-700' };
                    if (prof.avatar) {
                        return `<img src="${window.escAttr(prof.avatar)}" title="${window.escAttr(disp)}" class="${sizeCls} rounded-full object-cover border-[1.5px] border-white shadow-xs shrink-0 bg-white ${extraCls}">`;
                    }
                    return `<span title="${window.escAttr(disp)}" class="${sizeCls} rounded-full ${col.bg} border-[1.5px] border-white shadow-xs flex items-center justify-center text-[10px] font-black ${col.text} shrink-0 ${extraCls}">${window.esc(disp.slice(0, 1))}</span>`;
                };

                const timelineRunsHtml = timelineRuns.map((run, rIdx) => {
                    const widthPct = ((run.count / totalHalfSlots) * 100).toFixed(4);
                    const namesTxt = run.names.map(dispOf).join('、');
                    const restNamesTxt = run.restingPrims.map(dispOf).join('、');
                    const deployTxt = (isClean && curLocId === 'pt_6' && run.deployedMobile.length)
                        ? `機動主力支援他崗：${run.deployedMobile.map(d => `${dispOf(d.canon)}${d.locId ? '→' + getSmartCellShortLabel(d.locId, true) : ''}`).join('、')}`
                        : '';
                    let tip = `${run.startTime}–${run.endTime} 非開放／關閉`;
                    if (run.state === 'primary') {
                        const dualNote = run.isDualEarly ? '（早班兼崗支援）' : '';
                        const coRestNote = restNamesTxt ? `（同期主力休息：${restNamesTxt}）` : '';
                        tip = `${run.startTime}–${run.endTime} 主力${dualNote}：${namesTxt}${coRestNote}`;
                    } else if (run.state === 'reliever') {
                        const reasonParts = [];
                        if (restNamesTxt) reasonParts.push(`因主力 ${restNamesTxt} 休息換人`);
                        if (deployTxt) reasonParts.push(deployTxt);
                        tip = `${run.startTime}–${run.endTime} 頂更：${namesTxt}${reasonParts.length ? `（${reasonParts.join('；')}）` : ''}`;
                    } else if (run.state === 'gap') {
                        const gapParts = [];
                        if (restNamesTxt) gapParts.push(`因主力 ${restNamesTxt} 休息`);
                        if (deployTxt) gapParts.push(deployTxt);
                        tip = `⚠️ ${run.startTime}–${run.endTime} 沒人（現 ${run.names.length}/${run.reqMin} 人${namesTxt ? '：' + namesTxt : ''}${gapParts.length ? `；${gapParts.join('；')}` : ''}）`;
                    }

                    const sepCls = rIdx > 0 ? 'border-l-[2px] border-l-white/95' : '';
                    let innerHtml = '';

                    if (run.state === 'closed') {
                        innerHtml = run.count >= 2
                            ? `<span class="text-[10px] font-bold text-slate-400 select-none truncate px-1">關閉</span>`
                            : '';
                    } else if (isFishVertical) {
                        if (run.state === 'gap' && run.names.length === 0) {
                            innerHtml = run.count >= 2
                                ? `<span class="text-[10.5px] font-black text-white drop-shadow-2xs select-none truncate px-1">沒人</span>`
                                : `<span class="text-[10.5px] font-black text-white select-none">!</span>`;
                        } else {
                            const nameCls = run.state === 'reliever' ? 'text-amber-950' : 'text-white';
                            const showName = run.count >= 2;
                            const rowsHtml = run.names.map(canon => `
                                <div class="flex items-center justify-center gap-1 min-w-0 max-w-full px-1 shrink-0" style="height:${fishRowH}px;">
                                    ${renderBarMiniAvatar(canon, '', fishAvSize)}
                                    ${showName ? `<span class="text-[10px] font-black ${nameCls} truncate leading-none select-none">${window.esc(dispOf(canon))}</span>` : ''}
                                </div>`).join('');
                            const gapRowHtml = run.state === 'gap'
                                ? `<div class="flex items-center justify-center shrink-0" style="height:${fishRowH}px;"><span class="text-[9.5px] font-black bg-white/95 text-rose-600 px-1.5 py-[1px] rounded-full leading-tight select-none">${run.count >= 2 ? `缺 ${Math.max(1, run.reqMin - run.names.length)} 人` : '缺'}</span></div>`
                                : '';
                            innerHtml = `<div class="w-full h-full flex flex-col items-center justify-start py-[5px] px-0.5 overflow-hidden" style="gap:${fishRowGap}px;">${rowsHtml}${gapRowHtml}</div>`;
                        }
                    } else if (run.state === 'gap') {
                        if (run.names.length > 0 && run.count >= 2) {
                            const maxAv = Math.min(run.names.length, run.count >= 3 ? 3 : 1);
                            const avs = run.names.slice(0, maxAv).map(c => renderBarMiniAvatar(c)).join('');
                            innerHtml = `<div class="flex items-center justify-center gap-1 min-w-0 px-1"><div class="flex items-center -space-x-1 shrink-0">${avs}</div><span class="text-[9.5px] font-black bg-white/95 text-rose-600 px-1.5 rounded-full leading-tight shrink-0">缺</span></div>`;
                        } else {
                            innerHtml = run.count >= 2
                                ? `<span class="text-[10.5px] font-black text-white drop-shadow-2xs select-none truncate px-1">沒人</span>`
                                : `<span class="text-[10.5px] font-black text-white select-none">!</span>`;
                        }
                    } else if (run.names.length === 1) {
                        const canon = run.names[0];
                        const nameCls = run.state === 'primary' ? 'text-white' : 'text-amber-950';
                        const showName = run.count >= 2;
                        innerHtml = `
                        <div class="flex items-center justify-center gap-1.5 min-w-0 max-w-full px-1.5">
                            ${renderBarMiniAvatar(canon)}
                            ${showName ? `<span class="text-[10.5px] font-black ${nameCls} truncate leading-none select-none">${window.esc(dispOf(canon))}</span>` : ''}
                        </div>`;
                    } else if (run.names.length > 1) {
                        const maxAv = run.count <= 1
                            ? 1
                            : (run.count === 2 ? 2 : Math.min(run.names.length, Math.floor((run.count * 34 - 26) / 22) + 1, 6));
                        const shown = run.names.slice(0, maxAv);
                        const extra = run.names.length - shown.length;
                        const avs = shown.map(c => renderBarMiniAvatar(c)).join('');
                        const overlapCls = run.count >= 3 ? '-space-x-1' : '-space-x-1.5';
                        const extraBadgeCls = run.state === 'primary'
                            ? 'bg-white/25 text-white'
                            : 'bg-amber-950/15 text-amber-950';
                        if (run.count <= 1 && extra > 0) {
                            innerHtml = `<div class="relative flex items-center justify-center">${avs}<span class="absolute right-0 bottom-0 text-[8.5px] font-black px-1 rounded-full bg-slate-900/85 text-white leading-tight z-20">+${extra}</span></div>`;
                        } else {
                            innerHtml = `
                            <div class="flex items-center justify-center min-w-0 max-w-full px-1">
                                <div class="flex items-center ${overlapCls} shrink-0">${avs}</div>
                                ${extra > 0 ? `<span class="ml-1 text-[9.5px] font-black px-1.5 rounded-full ${extraBadgeCls} leading-tight shrink-0">+${extra}</span>` : ''}
                            </div>`;
                        }
                    }

                    return `<div class="h-full flex items-center justify-center overflow-hidden shrink-0 ${sepCls}" style="width:${widthPct}%;" title="${window.escAttr(tip)}">${innerHtml}</div>`;
                }).join('');

                const halfHourTicksHtml = (() => {
                    const out = [];
                    for (let i = 0; i <= totalHalfSlots; i++) {
                        const m = barStartMin + i * 30;
                        const label = smartMinsToStr(m);
                        const isWhole = m % 60 === 0;
                        const pct = (i / totalHalfSlots) * 100;
                        const tickStyle = i === totalHalfSlots
                            ? 'right:0;'
                            : `left:${pct.toFixed(4)}%;`;
                        const labelPosStyle = i === 0
                            ? 'left:0;'
                            : (i === totalHalfSlots
                                ? 'right:0;'
                                : `left:${pct.toFixed(4)}%;transform:translateX(-50%);`);
                        out.push(
                            `<span class="absolute top-0 ${isWhole ? 'h-[4px] bg-slate-400' : 'h-[3px] bg-slate-300/90'} w-[1px] pointer-events-none" style="${tickStyle}"></span>` +
                            `<span class="absolute ${isWhole ? 'top-[5px] text-[10px] font-bold text-slate-700' : 'top-[18px] text-[9.5px] font-semibold text-slate-400'} font-mono leading-none whitespace-nowrap select-none" style="${labelPosStyle}">${label}</span>`
                        );
                    }
                    return out.join('');
                })();

                const renderPickedChips = (list, roleType, chipCls, prefixNums = false) => {
                    if (!list.length) return '<span class="text-[11px] font-bold text-slate-400 shrink-0 whitespace-nowrap">尚未指定</span>';
                    const circNums = ['①', '②', '③', '④', '⑤'];
                    return list.map((c, i) => {
                        const safeC = window.jsAttr(c);
                        return `
                        <button type="button" onclick="window.SmartSched.toggleAiWizardPick('${curLocId}', '${safeC}', '${roleType}')"
                            class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-black shrink-0 whitespace-nowrap transition-colors active:scale-95 ${chipCls}" title="點擊移除">
                            ${prefixNums ? `<span class="opacity-80">${circNums[i] || `${i + 1}.`}</span>` : ''}
                            <span>${window.esc(dispOf(c))}</span>
                            <span class="opacity-65 text-[10px]">✕</span>
                        </button>`;
                    }).join('');
                };

                const mobilePoolSet = new Set(isClean ? (plan.pt_6?.primary || []) : []);
                const otherPrimaryMap = {};
                stations.forEach(s => {
                    if (s.locId === curLocId) return;
                    (plan[s.locId]?.primary || []).forEach(c => {
                        if (!otherPrimaryMap[c]) otherPrimaryMap[c] = [];
                        otherPrimaryMap[c].push(s.short);
                    });
                });

                const openFirstPKey = getSmartPeriodKey(smartToMins(slots[gapInfo.openIdxs[0] || 0].start));
                const candNames = wiz.candidateOrder[curLocId] || [];
                const candRowsHtml = candNames.length ? candNames.map(canon => {
                    const st = staffMap.get(canon);
                    if (!st) return '';
                    const safeC = window.jsAttr(canon);
                    const disp = dispOf(canon);
                    const prof = st.prof || {};
                    const col = window.getMemberColorClass(canon);
                    const isPrimary = curEntry.primary.includes(canon);
                    const relIdx = curEntry.relievers.indexOf(canon);
                    const bakIdx = curEntry.backups.indexOf(canon);
                    const isRel = relIdx !== -1;
                    const isBak = bakIdx !== -1;
                    const aff = window.SchedLearning.getAffinityScore(roleKey, canon, curLocId, openFirstPKey);
                    const learnedPct = Math.round(aff.learnedStationScore || 0);
                    const otherPrims = otherPrimaryMap[canon] || [];
                    const isMobilePrimaryElsewhere = isClean && curLocId !== 'pt_6' && mobilePoolSet.has(canon);
                    const hasMobPref = isClean && curLocId === 'pt_6' && (st.prefs || []).includes('pt_6');
                    const hasUniqueId = prof.id && prof.id.trim() !== '' && prof.id.trim().toUpperCase() !== disp.trim().toUpperCase();

                    let gapHintHtml = '';
                    if (!isPrimary && gapInfo.primaryGapIdxs.length > 0) {
                        const canCoverIdxs = gapInfo.primaryGapIdxs.filter(i => st.workable[i]);
                        if (canCoverIdxs.length === gapInfo.primaryGapIdxs.length) {
                            const rgs = this._compressSlotIdxsToRanges(slots, canCoverIdxs);
                            gapHintHtml = `<span class="text-[10.5px] font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-[1px] rounded-md">✓ 可頂全部空檔（${window.esc(rgs.join('、'))}）</span>`;
                        } else if (canCoverIdxs.length > 0) {
                            const rgs = this._compressSlotIdxsToRanges(slots, canCoverIdxs);
                            gapHintHtml = `<span class="text-[10.5px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-[1px] rounded-md">可頂 ${window.esc(rgs.join('、'))}</span>`;
                        } else {
                            gapHintHtml = `<span class="text-[10px] font-bold text-slate-400">目前空檔撞休或未上班</span>`;
                        }
                    }

                    const roleStatusTag = isMobilePrimaryElsewhere
                        ? `<span class="text-[9.5px] font-black px-1.5 py-[0.5px] rounded-md bg-violet-50 text-violet-700 border border-violet-200">⚡ 機動主力（優先頂更）</span>`
                        : (otherPrims.length
                            ? `<span class="text-[9.5px] font-bold px-1.5 py-[0.5px] rounded-md bg-slate-100 text-slate-600 border border-slate-200">他崗主力：${window.esc(otherPrims.join('、'))}</span>`
                            : (!isPrimary ? `<span class="text-[9.5px] font-bold px-1.5 py-[0.5px] rounded-md bg-slate-50 text-slate-500 border border-slate-200/80">${isClean ? '未任主力→魚檔支援' : '客服室'}</span>` : ''));

                    const cardBorder = isPrimary
                        ? 'bg-indigo-50/55 border-indigo-300 shadow-2xs'
                        : (isRel
                            ? 'bg-amber-50/55 border-amber-300 shadow-2xs'
                            : (isBak
                                ? 'bg-teal-50/50 border-teal-300 shadow-2xs'
                                : 'bg-white border-slate-200 hover:border-slate-300'));

                    const circNums = ['①', '②', '③', '④', '⑤'];
                    const actionBtnsHtml = `<button type="button" onclick="window.SmartSched.toggleAiWizardPick('${curLocId}', '${safeC}', 'primary')"
                                class="px-2.5 py-1.5 rounded-lg border text-[11px] font-black transition-colors active:scale-95 ${isPrimary ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs' : 'bg-white hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border-slate-300'}">
                                ${isPrimary ? '✓ 主力' : '主力'}
                            </button>
                            <button type="button" onclick="window.SmartSched.toggleAiWizardPick('${curLocId}', '${safeC}', 'reliever')"
                                class="px-2.5 py-1.5 rounded-lg border text-[11px] font-black transition-colors active:scale-95 ${isRel ? 'bg-amber-500 text-white border-amber-600 shadow-xs' : 'bg-white hover:bg-amber-50 text-slate-700 hover:text-amber-700 border-slate-300'}">
                                ${isRel ? `✓ 頂更${circNums[relIdx] || ''}` : '頂更'}
                            </button>
                            <button type="button" onclick="window.SmartSched.toggleAiWizardPick('${curLocId}', '${safeC}', 'backup')"
                                class="px-2.5 py-1.5 rounded-lg border text-[11px] font-black transition-colors active:scale-95 ${isBak ? 'bg-teal-600 text-white border-teal-700 shadow-xs' : 'bg-white hover:bg-teal-50 text-slate-700 hover:text-teal-700 border-slate-300'}">
                                ${isBak ? `✓ 後備${circNums[bakIdx] || ''}` : '後備'}
                            </button>`;

                    return `
                    <div class="rounded-xl border px-2.5 py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 transition-colors ${cardBorder}">
                        <div class="flex items-center gap-2.5 min-w-0 flex-1">
                            ${isClean
                                ? window.buildCleanAvatarBadgeHtml(prof, { sizeCls: 'w-8 h-8', haloInset: '-inset-[2px]' })
                                : (prof.avatar
                                    ? `<img src="${window.escAttr(prof.avatar)}" class="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0">`
                                    : `<div class="w-8 h-8 rounded-full ${col.bg} ${col.border} border flex items-center justify-center text-xs font-black ${col.text} shrink-0">${window.esc(canon.slice(0, 1))}</div>`)}
                            <div class="min-w-0 flex-1 space-y-0.5">
                                <div class="flex items-center gap-1.5 flex-wrap">
                                    <span class="font-black text-xs text-slate-900">${window.esc(disp)}</span>
                                    ${hasUniqueId ? `<span class="text-[9.5px] font-mono font-bold text-slate-400">${window.esc(prof.id.trim())}</span>` : ''}
                                    <span class="text-[9.5px] font-black px-1 py-[0.5px] rounded ${st.gender === '男' ? 'bg-sky-100 text-sky-700' : 'bg-rose-100 text-rose-700'}">${st.gender}</span>
                                    ${learnedPct >= 15
                                        ? `<span class="text-[9.5px] font-black px-1.5 py-[0.5px] rounded-full bg-indigo-100/80 text-indigo-700">習慣 ${learnedPct}%</span>`
                                        : (aff.reason && aff.reason.includes('志願') ? `<span class="text-[9.5px] font-black px-1.5 py-[0.5px] rounded-full bg-amber-100 text-amber-800">${window.esc(aff.reason.split('·')[0].trim())}</span>` : '')}
                                    ${hasMobPref ? `<span class="text-[9.5px] font-black px-1.5 py-[0.5px] rounded-full bg-violet-100 text-violet-700">志願機動</span>` : ''}
                                    ${roleStatusTag}
                                </div>
                                <div class="flex items-center gap-1.5 flex-wrap text-[10.5px] font-mono font-bold text-slate-500">
                                    <span>${window.esc(st.swLabel)}</span>
                                    ${st.restRanges.length
                                        ? `<span class="inline-flex items-center gap-0.5 text-emerald-800 bg-emerald-50 border border-emerald-200/80 px-1.5 py-0 rounded">${restSvgIcon}<span>休 ${window.esc(st.restRanges.join('、'))}</span></span>`
                                        : ''}
                                    ${gapHintHtml}
                                </div>
                            </div>
                        </div>

                        <div class="flex items-center gap-1 shrink-0 ml-auto">
                            ${actionBtnsHtml}
                        </div>
                    </div>`;
                }).join('') : '<div class="py-10 text-center text-xs font-bold text-slate-400">今日沒有符合性別與時段條件的出勤人員</div>';

                const allPickedPrims = new Set();
                stations.forEach(s => { (plan[s.locId]?.primary || []).forEach(c => allPickedPrims.add(c)); });
                const fishFlexNames = isClean
                    ? activeStaff.filter(st => !allPickedPrims.has(st.canon)).map(st => dispOf(st.canon))
                    : [];
                const csStandbyStaff = !isClean
                    ? activeStaff.filter(st => !allPickedPrims.has(st.canon)).map(st => dispOf(st.canon))
                    : [];

                const actualGapCnt = sim.gapCountByLoc[curLocId] || 0;
                const uncoveredTail = actualGapCnt > 0 ? '（目前有沒人時段）' : '（排班時會自動頂更）';
                const gapBannerHtml = gapInfo.primaryGapRanges.length === 0
                    ? `<div class="text-[11px] font-black text-emerald-700 flex items-center gap-1 min-w-0 flex-1"><i data-lucide="check-circle-2" class="w-3.5 h-3.5 shrink-0"></i><span class="truncate">主力已完整覆蓋本崗所有開放時段，無空檔需要頂更</span></div>`
                    : (gapInfo.uncoveredRanges.length === 0
                        ? `<div class="text-[11px] font-bold text-emerald-800 flex items-center gap-1 min-w-0 flex-1"><i data-lucide="check-circle-2" class="w-3.5 h-3.5 text-emerald-600 shrink-0"></i><span class="truncate" title="主力空檔（${window.escAttr(gapInfo.primaryGapRanges.join('、'))}）已由頂更／後備 100% 覆蓋">主力空檔（${window.esc(gapInfo.primaryGapRanges.join('、'))}）已由頂更／後備 <strong class="text-emerald-700">100% 覆蓋</strong></span></div>`
                        : `<div class="text-[11px] font-bold text-amber-900 flex items-center gap-1 min-w-0 flex-1"><i data-lucide="alert-circle" class="w-3.5 h-3.5 text-amber-600 shrink-0"></i><span class="truncate" title="主力空檔：${window.escAttr(gapInfo.primaryGapRanges.join('、'))} · 尚餘 ${window.escAttr(gapInfo.uncoveredRanges.join('、'))} 未指定頂更${uncoveredTail}">主力空檔：${window.esc(gapInfo.primaryGapRanges.join('、'))} · <strong class="text-rose-600">尚餘 ${window.esc(gapInfo.uncoveredRanges.join('、'))} 未指定頂更</strong>${uncoveredTail}</span></div>`);

                const pickedChipsRowHtml = `<div class="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-xs">
                            <div class="h-[38px] bg-indigo-50/60 border border-indigo-200/80 rounded-xl px-2.5 flex items-center gap-1.5 flex-nowrap overflow-x-auto scrollbar-hide">
                                <span class="text-[10.5px] font-black text-indigo-700 shrink-0 whitespace-nowrap">主力：</span>
                                ${renderPickedChips(curEntry.primary, 'primary', 'bg-indigo-600 text-white border-indigo-700 hover:bg-indigo-700', false)}
                            </div>
                            <div class="h-[38px] bg-amber-50/70 border border-amber-200/80 rounded-xl px-2.5 flex items-center gap-1.5 flex-nowrap overflow-x-auto scrollbar-hide">
                                <span class="text-[10.5px] font-black text-amber-800 shrink-0 whitespace-nowrap">頂更：</span>
                                ${renderPickedChips(curEntry.relievers, 'reliever', 'bg-amber-500 text-white border-amber-600 hover:bg-amber-600', true)}
                            </div>
                            <div class="h-[38px] bg-teal-50/70 border border-teal-200/80 rounded-xl px-2.5 flex items-center gap-1.5 flex-nowrap overflow-x-auto scrollbar-hide">
                                <span class="text-[10.5px] font-black text-teal-800 shrink-0 whitespace-nowrap">後備：</span>
                                ${renderPickedChips(curEntry.backups, 'backup', 'bg-teal-600 text-white border-teal-700 hover:bg-teal-700', true)}
                            </div>
                        </div>`;

                const footerSummaryHtml = isClean
                    ? `<span class="font-black text-slate-800">其餘未任 6 崗主力自動彈性支援「魚檔」（${fishFlexNames.length} 人）：</span><span>${fishFlexNames.length ? window.esc(fishFlexNames.join('、')) : '無（全員皆已分配各崗主力）'}</span>`
                    : `<span class="font-black text-slate-800">其餘未任日間主力駐守「客服室」（${csStandbyStaff.length} 人 · 19:30 後僅排兩大清點）：</span><span>${csStandbyStaff.length ? window.esc(csStandbyStaff.join('、')) : '無（全員皆已分配主力崗位）'}</span>`;

                const isFirstPage = stepIdx === 0;
                const isLastPage = stepIdx === stations.length - 1;
                const nextStation = !isLastPage ? stations[stepIdx + 1] : null;

                modal.innerHTML = `
                <div class="bg-[#fdfbf7] rounded-2xl w-full max-w-[1200px] shadow-2xl border-2 border-indigo-200 flex flex-col overflow-hidden ${isFirstOpen ? 'animate-pop-in' : ''}" style="height: min(92dvh, 780px);" onclick="event.stopPropagation()">
                    <header class="px-3 sm:px-4 py-2 sm:py-2.5 bg-white border-b border-slate-200 space-y-1.5 sm:space-y-2 shrink-0">
                        <div class="flex items-center justify-between gap-2">
                            <div class="flex items-center gap-2 min-w-0">
                                <div class="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0">
                                    <i data-lucide="sparkles" class="w-4 h-4"></i>
                                </div>
                                <div class="min-w-0">
                                    <h4 class="font-black text-xs sm:text-sm text-slate-900 flex items-center gap-1.5 flex-wrap">
                                        <span>AI 學習排班・逐崗選員（${targetDateStr}）</span>
                                        <span class="text-[10.5px] font-mono font-black px-2 py-0.5 rounded-full ${sim.coveragePct >= 100 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">全場覆蓋 ${sim.coveragePct}%</span>
                                    </h4>
                                    <p class="hidden sm:block text-[10.5px] font-bold text-slate-500 truncate">已按 ${historyDays} 天歷史習慣預選，可逐頁點選各崗位的「主力、頂更、後備」，完成後直接寫入班表</p>
                                </div>
                            </div>
                            <button type="button" onclick="document.getElementById('smartActionPreviewModal')?.remove()" class="p-1 text-slate-400 hover:text-slate-700 rounded-lg shrink-0">
                                <i data-lucide="x" class="w-4 h-4"></i>
                            </button>
                        </div>

                        <div class="flex items-center gap-1.5 overflow-x-auto scrollbar-hide pb-0.5">
                            ${stepTabsHtml}
                        </div>
                    </header>

                    <div class="px-3 sm:px-4 py-2 sm:py-2.5 bg-white/95 border-b border-slate-200 space-y-1.5 sm:space-y-2 shrink-0">
                        <div class="flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 sm:gap-2 min-h-[28px]">
                            <div class="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
                                <span class="w-3 h-3 rounded-sm shrink-0" style="background:${curMeta.dot || '#64748b'};"></span>
                                <span class="font-black text-xs sm:text-sm text-slate-900 shrink-0 whitespace-nowrap">第 ${stepIdx + 1}/${stations.length} 頁：${window.esc(curSt.title)}</span>
                                <span class="text-[10.5px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md truncate" title="${window.escAttr(curSt.ruleText)}">${window.esc(curSt.ruleText)}</span>
                            </div>
                            <button type="button" onclick="window.SmartSched.autoSuggestCurrentStationRelievers('${curLocId}')"
                                class="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[10.5px] font-black flex items-center gap-1 shrink-0 whitespace-nowrap active:scale-95 transition-colors">
                                <i data-lucide="wand-2" class="w-3 h-3 shrink-0"></i><span>自動推頂更／後備</span>
                            </button>
                        </div>

                        ${pickedChipsRowHtml}

                        <div class="space-y-1">
                            <div class="flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 sm:gap-2 min-h-[22px]">
                                ${gapBannerHtml}
                                <div class="flex items-center gap-2 sm:gap-2.5 text-[10px] font-bold text-slate-600 shrink-0 whitespace-nowrap">
                                    <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-xs bg-indigo-500"></span>主力</span>
                                    <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-xs bg-amber-400"></span>頂更</span>
                                    <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-xs bg-rose-500"></span>沒人</span>
                                    <span class="text-slate-300">|</span>
                                    <span class="inline-flex items-center gap-1 text-emerald-700">${restSvgIcon}<span>主力休息</span></span>
                                </div>
                            </div>
                            <div class="overflow-x-auto scrollbar-hide">
                                <div class="min-w-[840px]">
                                    <div class="relative w-full h-[20px] mb-1 flex items-center">${restTrackHtml}</div>
                                    <div class="relative w-full rounded-lg overflow-hidden border border-slate-200/90" style="height:${barHeightPx}px;">
                                        <div class="absolute inset-0 flex">${timelineSegsHtml}</div>
                                        <div class="absolute inset-0 flex">${timelineRunsHtml}</div>
                                    </div>
                                    <div class="relative w-full h-[30px]">${halfHourTicksHtml}</div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div id="aiWizardScrollArea" class="flex-1 min-h-[120px] overflow-y-auto p-2.5 sm:p-3 space-y-1.5" style="scrollbar-gutter: stable;">
                        ${candRowsHtml}
                    </div>

                    <footer class="bg-white border-t border-slate-200 shrink-0">
                        <div class="px-3 sm:px-4 py-1.5 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between gap-2 text-[10.5px] font-bold text-slate-600">
                            <div class="truncate">
                                ${footerSummaryHtml}
                            </div>
                        </div>
                        <div class="px-3 sm:px-4 py-2 sm:py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 sm:gap-2 min-h-[48px]">
                            <div class="flex items-center gap-1.5">
                                <button type="button" onclick="window.SmartSched.resetAiWizardDefaults()"
                                    class="px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1 active:scale-95">
                                    <i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i><span>恢復 AI 推薦</span>
                                </button>
                                <button type="button" onclick="document.getElementById('smartActionPreviewModal')?.remove()"
                                    class="px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-xs font-bold active:scale-95">取消</button>
                            </div>
                            <div class="flex items-center gap-1.5 flex-wrap justify-end ml-auto">
                                ${!isFirstPage ? `
                                <button type="button" onclick="window.SmartSched.setAiWizardStep(${stepIdx - 1})"
                                    class="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-black flex items-center gap-1 active:scale-95">
                                    <i data-lucide="chevron-left" class="w-3.5 h-3.5"></i><span>上一崗</span>
                                </button>` : ''}
                                ${!isLastPage ? `
                                <button type="button" onclick="window.SmartSched.applyAiWizardSchedule()"
                                    class="px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-black active:scale-95">
                                    直接排入班表
                                </button>
                                <button type="button" onclick="window.SmartSched.setAiWizardStep(${stepIdx + 1})"
                                    class="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-xs flex items-center gap-1 active:scale-95">
                                    <span>下一崗：${window.esc(nextStation.short)}</span><i data-lucide="chevron-right" class="w-3.5 h-3.5"></i>
                                </button>` : `
                                <button type="button" onclick="window.SmartSched.applyAiWizardSchedule()"
                                    class="px-4 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-xs font-black shadow-xs flex items-center gap-1.5 active:scale-95">
                                    <i data-lucide="check" class="w-3.5 h-3.5"></i><span>完成並直接排入班表</span>
                                </button>`}
                            </div>
                        </div>
                    </footer>
                </div>`;

                const sc = document.getElementById('aiWizardScrollArea');
                if (sc && prevScroll) sc.scrollTop = prevScroll;
                if (window.safeCreateIcons) window.safeCreateIcons({ root: modal });
                else if (window.lucide) lucide.createIcons({ root: modal });
            },

            applyAiWizardSchedule() {
                const wiz = this._aiWizard;
                if (!wiz) return;
                if (!_smartCanEdit(wiz.roleKey)) {
                    document.getElementById('smartActionPreviewModal')?.remove();
                    this._aiWizard = null;
                    return window.showToast?.('🔒 此功能未開放權限', true);
                }
                const { targetDateStr, isClean, roleKey, slots, activeStaff, historyDays } = wiz;
                const sim = this.simulateAiWizardSchedule(wiz);
                const { assigned, reasons } = sim;

                this.pushUndoSnapshot(`AI 逐崗學習排班 (${targetDateStr})`);
                window.ensureDateSeededInTempGrid(targetDateStr);
                const allLocs = getSmartStationOrder(isClean);

                // 客服組固有規則：保留固定手動排班人員原先已排定的格子不被覆蓋
                const preservedFixedSlots = [];
                if (!isClean) {
                    allLocs.forEach(locId => {
                        slots.forEach(sl => {
                            const existing = this.getSubSlotNames(targetDateStr, locId, sl.start, sl.end, false);
                            existing.forEach(nm => {
                                if (this.isProtectedFixedCsMember(nm)) {
                                    preservedFixedSlots.push({ canon: nm, locId, start: sl.start, end: sl.end });
                                }
                            });
                        });
                    });
                }

                allLocs.forEach(locId => {
                    slots.forEach(sl => {
                        window._tempGridValues[`${targetDateStr}_${locId}_${sl.start}_${sl.end}`] = '';
                    });
                    if (!isClean) {
                        for (let h = 7; h < 22; h++) {
                            const hStr = `${pad(h)}:00`, hEnd = `${pad(h + 1)}:00`;
                            delete splitHoursState[`cs_${targetDateStr}_${locId}_${hStr}`];
                            window._tempGridValues[`${targetDateStr}_${locId}_${hStr}_${hEnd}`] = '';
                        }
                    }
                });

                const draftSnapshot = {};
                activeStaff.forEach(mem => {
                    draftSnapshot[mem.canon] = {};
                    slots.forEach((sl, idx) => {
                        const locId = assigned[mem.canon][idx];
                        if (locId) {
                            this.writeMemberSubSlot(targetDateStr, mem.canon, sl.start, sl.end, locId, isClean, true);
                            draftSnapshot[mem.canon][sl.start] = locId;
                        }
                        // 清潔組固有規則：06:30–08:00 早班機動兼崗（同時保留於機動與支援崗位）
                        if (isClean && sim.alsoMobile?.[mem.canon]?.[idx] && locId !== 'pt_6') {
                            this.writeMemberSubSlot(targetDateStr, mem.canon, sl.start, sl.end, 'pt_6', true, false);
                        }
                    });
                });

                if (preservedFixedSlots.length) {
                    preservedFixedSlots.forEach(item => {
                        this.writeMemberSubSlot(targetDateStr, item.canon, item.start, item.end, item.locId, false, false, true);
                    });
                }

                window._smartAiReasons[roleKey][targetDateStr] = reasons;
                window.SchedLearning.recordAiDraft(roleKey, targetDateStr, draftSnapshot);
                window._hasUnsavedGridEdits = true;

                document.getElementById('smartActionPreviewModal')?.remove();
                this._aiWizard = null;
                const health = this.analyzeDayHealth(targetDateStr, isClean);
                window.SmartSchedUI?.refreshActiveView();
                window.showToast(
                    `✨ 已依各崗位挑選完成排班！覆蓋率 ${health.coveragePct}%（參考 ${historyDays} 天習慣 · 可點 ↶ 復原）`
                );
            },

            confirmAiAssign() {
                this.applyAiWizardSchedule();
            },

            _dayHealthCache: new Map(),

            _computeDayHealthCacheKey(dStr, isClean) {
                const domVals = window._tempGridValues || {};
                const prefix = dStr + '_';
                const parts = [dStr, isClean ? '1' : '0', String(window.schedLearningModel?.updatedAt || 0)];
                const domKeys = Object.keys(domVals);
                for (let i = 0; i < domKeys.length; i++) {
                    const k = domKeys[i];
                    if (k.startsWith(prefix)) parts.push(k + '=' + String(domVals[k] || ''));
                }
                const multiStore = (isClean ? cleanMultiDaySchedules : csMultiDaySchedules) || {};
                const dayList = multiStore[dStr] || [];
                parts.push('dl:' + dayList.length);
                const duty = this.getDutyMembers(isClean);
                parts.push('dm:' + duty.join(','));
                return parts.join('|');
            },

            analyzeDayHealth(dStr, isClean = (window.currentMapRole === 'clean')) {
                const cacheKey = this._computeDayHealthCacheKey(dStr, isClean);
                const cachedHealth = this._dayHealthCache.get(cacheKey);
                if (cachedHealth) return cachedHealth;
                if (this._dayHealthCache.size > 24) this._dayHealthCache.clear();
                const roleKey = isClean ? 'clean' : 'cs';
                const matrix = this.buildDayStateMatrix(dStr, isClean);
                const { slots, members, memberSlots, stationCounts } = matrix;
                const issues = [];
                const slotStatus = slots.map(() => 'ok');

                const reqsForSlot = (sl) => this.getSlotRequiredList(sl, isClean);

                let totalReqChecks = 0, metReqChecks = 0;

                const gapCollector = {};
                slots.forEach((sl, idx) => {
                    reqsForSlot(sl).forEach(req => {
                        totalReqChecks++;
                        const cnt = (stationCounts[req.locId]?.[idx] || []).length;
                        if (cnt >= req.min) {
                            metReqChecks++;
                        } else {
                            slotStatus[idx] = 'err';
                            const arr = gapCollector[req.locId] || (gapCollector[req.locId] = []);
                            const last = arr[arr.length - 1];
                            if (last && last.eIdx === idx - 1 && last.deficit === (req.min - cnt)) {
                                last.eIdx = idx;
                            } else {
                                arr.push({ sIdx: idx, eIdx: idx, deficit: req.min - cnt });
                            }
                        }
                    });
                });

                Object.entries(gapCollector).forEach(([locId, ranges]) => {
                    ranges.forEach(rg => {
                        const pKey = getSmartPeriodKey(smartToMins(slots[rg.sIdx].start));
                        const candidates = members.filter(canon => {
                            if (!isClean && this.isProtectedFixedCsMember(canon)) return false;
                            if (!smartIsGenderAllowed(canon, locId, isClean)) return false;
                            const sw = window.getMemberShiftWindowOnDate(canon, dStr, isClean);
                            if (sw.isOff) return false;
                            const row = memberSlots.get(canon) || [];
                            for (let k = rg.sIdx; k <= rg.eIdx; k++) {
                                const sM = smartToMins(slots[k].start), eM = smartToMins(slots[k].end);
                                if (!sw.intervals.some(([a, b]) => sM >= a && eM <= b)) return false;
                                const locs = row[k] || [];
                                if (locs.includes('pt_7') || locs.includes(locId)) return false;
                                const movable = locs.length === 0
                                    || (!isClean && locs.every(l => l === 'pt_1'))
                                    || (isClean && locs.every(l => {
                                        if (l === 'pt_6') return true;
                                        const q = this.getStationSlotQuota(l, sM, eM, true);
                                        return (stationCounts[l]?.[k]?.length || 0) > q.min;
                                    }));
                                if (!movable) return false;
                            }
                            return true;
                        }).map(canon => {
                            const sc = window.SchedLearning.getAffinityScore(roleKey, canon, locId, pKey);
                            const curLoc = (memberSlots.get(canon)?.[rg.sIdx] || [])[0] || '';
                            const idleBonus = !curLoc ? 25 : (curLoc === 'pt_6' || (!isClean && curLoc === 'pt_1') ? 12 : 0);
                            return { canon, score: sc.total + idleBonus, reason: sc.reason, fromLoc: curLoc };
                        }).sort((a, b) => b.score - a.score).slice(0, 3);

                        issues.push({
                            type: 'gap',
                            severity: 'err',
                            locId,
                            sIdx: rg.sIdx,
                            eIdx: rg.eIdx,
                            deficit: rg.deficit,
                            title: `${getSmartStationLabel(locId, isClean)} 缺 ${rg.deficit} 人`,
                            detail: `${slots[rg.sIdx].start}–${slots[rg.eIdx].end}`,
                            candidates
                        });
                    });
                });

                let restScheduledCount = 0;
                let restExpectedCount = 0;
                let onDutyCount = 0;
                const memberSummaries = new Map();

                members.forEach(canon => {
                    const sw = window.getMemberShiftWindowOnDate(canon, dStr, isClean);
                    if (sw.isOff) {
                        memberSummaries.set(canon, {
                            isOff: true, workMins: 0, restMins: 0, targetRestMins: 0,
                            totalShiftSlots: 0, missingCount: 0, overlapCount: 0, genderErrCount: 0, status: 'off'
                        });
                        return;
                    }
                    onDutyCount++;
                    const row = memberSlots.get(canon) || [];
                    const targetRest = this.getMemberTargetRestMins(canon, dStr, sw.intervals, isClean);
                    let workMins = 0;
                    let actualRestMins = 0;
                    let totalShiftSlots = 0;
                    let overlapCount = 0;
                    let genderErrCount = 0;
                    const unassignedIdxs = [];

                    slots.forEach((sl, idx) => {
                        const sM = smartToMins(sl.start), eM = smartToMins(sl.end);
                        const durMins = eM - sM;
                        const inShift = sw.intervals.some(([a, b]) => sM >= a && eM <= b);
                        if (inShift) totalShiftSlots++;
                        const locs = row[idx] || [];

                        if (locs.includes('pt_7')) actualRestMins += durMins;
                        if (locs.some(l => l !== 'pt_7')) workMins += durMins;

                        if (locs.length > 1) {
                            const allowedMobile = isClean && eM <= 480 && locs.length === 2 && locs.includes('pt_6') && !locs.includes('pt_7');
                            if (!allowedMobile) {
                                overlapCount++;
                                if (slotStatus[idx] !== 'err') slotStatus[idx] = 'warn';
                                issues.push({
                                    type: 'overlap',
                                    severity: 'err',
                                    canon,
                                    sIdx: idx,
                                    eIdx: idx,
                                    locs,
                                    title: `${canon} 疊位衝突`,
                                    detail: `${sl.start}–${sl.end} 同時在 ${locs.map(l => getSmartStationLabel(l, isClean)).join('、')}`
                                });
                            }
                        }

                        locs.forEach(locId => {
                            if (!smartIsGenderAllowed(canon, locId, isClean)) {
                                genderErrCount++;
                                slotStatus[idx] = 'err';
                                issues.push({
                                    type: 'gender',
                                    severity: 'err',
                                    canon,
                                    locId,
                                    sIdx: idx,
                                    eIdx: idx,
                                    title: `${canon} 性別不符崗位`,
                                    detail: `${sl.start}–${sl.end} 被排入「${getSmartStationLabel(locId, isClean)}」`
                                });
                            }
                        });

                        const isCsNightCleanFull = !isClean && sM >= 1170
                            && (stationCounts.pt_2?.[idx]?.length || 0) >= 1
                            && (stationCounts.pt_6?.[idx]?.length || 0) >= 1;
                        if (inShift && locs.length === 0 && !isCsNightCleanFull) {
                            unassignedIdxs.push(idx);
                        }
                    });

                    const isRestExact = Math.abs(actualRestMins - targetRest) <= 5;
                    const isRestLack = actualRestMins < targetRest - 5;
                    const isRestOver = actualRestMins > targetRest + 5;

                    if (targetRest >= 30) {
                        restExpectedCount++;
                        if (!isRestLack) restScheduledCount++;
                        else {
                            const actH = parseFloat((actualRestMins / 60).toFixed(1));
                            const tgtH = parseFloat((targetRest / 60).toFixed(1));
                            issues.push({
                                type: 'missing_rest',
                                severity: 'warn',
                                canon,
                                targetRest,
                                actualRest: actualRestMins,
                                title: actualRestMins === 0 ? `${canon} 尚未排休` : `${canon} 休息不足`,
                                detail: `應休 ${tgtH}h，目前 ${actH}h（少 ${parseFloat(((targetRest - actualRestMins) / 60).toFixed(1))}h）`
                            });
                        }
                    }

                    if (unassignedIdxs.length > 0 && unassignedIdxs.length < slots.length) {
                        issues.push({
                            type: 'unassigned',
                            severity: 'warn',
                            canon,
                            idxs: unassignedIdxs,
                            title: `${canon} 有 ${unassignedIdxs.length} 格未指派`,
                            detail: `首段空檔 ${slots[unassignedIdxs[0]].start} 起`
                        });
                    }

                    let status = 'ok';
                    if (overlapCount > 0 || genderErrCount > 0) status = 'conflict';
                    else if (unassignedIdxs.length > 0) status = 'missing';
                    else if (isRestLack) status = 'lack_rest';
                    else if (isRestOver) status = 'over_rest';
                    else if (workMins === 0 && actualRestMins === 0) status = 'missing';

                    memberSummaries.set(canon, {
                        isOff: false,
                        workMins,
                        restMins: actualRestMins,
                        targetRestMins: targetRest,
                        totalShiftSlots,
                        missingCount: unassignedIdxs.length,
                        overlapCount,
                        genderErrCount,
                        isRestExact,
                        isRestLack,
                        isRestOver,
                        status
                    });
                });

                const coveragePct = totalReqChecks > 0 ? Math.round((metReqChecks / totalReqChecks) * 100) : 100;
                const errCount = issues.filter(i => i.severity === 'err').length;
                const warnCount = issues.filter(i => i.severity === 'warn').length;

                const healthResult = {
                    dStr,
                    isClean,
                    onDutyCount,
                    coveragePct,
                    restScheduledCount,
                    restExpectedCount,
                    errCount,
                    warnCount,
                    issues,
                    slotStatus,
                    memberSummaries,
                    matrix,
                    hasAnyData: members.some(m => (memberSlots.get(m) || []).some(a => a.length > 0))
                };
                this._dayHealthCache.set(cacheKey, healthResult);
                return healthResult;
            },

            autoFixIssue(dStr, issueIdx, opts = {}) {
                const { batch = false, precomputedHealth = null } = opts || {};
                const isClean = window.currentMapRole === 'clean';
                const roleKey = isClean ? 'clean' : 'cs';
                if (!_smartCanEdit(roleKey)) {
                    if (!batch) window.showToast?.('🔒 此功能未開放權限', true);
                    return false;
                }
                const health = precomputedHealth || this.analyzeDayHealth(dStr, isClean);
                const iss = health.issues[issueIdx];
                if (!iss) return false;
                if (iss.canon && _smartIsFixedBlocked(iss.canon, isClean)) return false;
                const slots = this.getRoleSlots(isClean);

                if (iss.type === 'gap') {
                    if (!iss.candidates || !iss.candidates.length) {
                        if (!batch) window.showToast('⚠️ 此時段目前沒有空閒且符合資格的候選人', true);
                        return false;
                    }
                    const best = iss.candidates[0];
                    const ok = this.applyRangeAction(dStr, best.canon, iss.sIdx, iss.eIdx, iss.locId, { batch });
                    if (ok && !batch) window.showToast(`✅ 已自動補位：${best.canon} → ${getSmartStationLabel(iss.locId, isClean)} (${iss.detail})`);
                    return ok;
                }

                if (iss.type === 'overlap') {
                    const keepLoc = iss.locs.includes('pt_7') ? 'pt_7' : iss.locs[0];
                    const ok = this.applyRangeAction(dStr, iss.canon, iss.sIdx, iss.eIdx, keepLoc, { batch });
                    if (ok && !batch) window.showToast(`✅ 已解除疊位：保留 ${iss.canon} 於 ${getSmartStationLabel(keepLoc, isClean)}`);
                    return ok;
                }

                if (iss.type === 'gender') {
                    const fallback = isClean ? 'pt_6' : 'pt_1';
                    const ok = this.applyRangeAction(dStr, iss.canon, iss.sIdx, iss.eIdx, fallback, { batch });
                    if (ok && !batch) window.showToast(`✅ 已改派 ${iss.canon} 至 ${getSmartStationLabel(fallback, isClean)}`);
                    return ok;
                }

                if (iss.type === 'missing_rest') {
                    return this.autoFillMemberRest(dStr, iss.canon, { batch });
                }

                if (iss.type === 'unassigned') {
                    const workLocs = getSmartStationOrder(isClean).filter(l => l !== 'pt_7' && smartIsGenderAllowed(iss.canon, l, isClean));
                    const pKey = getSmartPeriodKey(smartToMins(slots[iss.idxs[0]].start));
                    const bestLoc = workLocs
                        .map(l => ({ l, sc: window.SchedLearning.getAffinityScore(roleKey, iss.canon, l, pKey).total }))
                        .sort((a, b) => b.sc - a.sc)[0]?.l || (isClean ? 'pt_6' : 'pt_1');
                    if (!batch) this.pushUndoSnapshot(`補齊 ${iss.canon} 空白時段`);
                    iss.idxs.forEach(idx => {
                        const sl = slots[idx];
                        this.writeMemberSubSlot(dStr, iss.canon, sl.start, sl.end, bestLoc, isClean, true);
                    });
                    window._hasUnsavedGridEdits = true;
                    if (!batch) {
                        window.SmartSchedUI?.refreshActiveView();
                        window.showToast(`✅ 已依習慣補齊 ${iss.canon} → ${getSmartStationLabel(bestLoc, isClean)}`);
                    }
                    return true;
                }
                return false;
            },

            autoFixAll(dStr) {
                const isClean = window.currentMapRole === 'clean';
                if (!_smartCanEdit(isClean ? 'clean' : 'cs')) {
                    return window.showToast?.('🔒 此功能未開放權限', true);
                }
                const buildSig = (h) => `${h.issues.length}|` + h.issues.map(i => `${i.type}:${i.canon || ''}:${i.locId || ''}:${i.sIdx ?? ''}:${i.eIdx ?? ''}`).join(';');
                const findFixableIdx = (h, skippedKeys) => h.issues.findIndex(iss => {
                    const k = `${iss.type}:${iss.canon || ''}:${iss.locId || ''}:${iss.sIdx ?? ''}:${iss.eIdx ?? ''}`;
                    if (skippedKeys.has(k)) return false;
                    return iss.type !== 'gap' || (iss.candidates && iss.candidates.length > 0);
                });

                const initHealth = this.analyzeDayHealth(dStr, isClean);
                const skippedKeys = new Set();
                if (findFixableIdx(initHealth, skippedKeys) === -1) {
                    window.showToast('✅ 目前沒有可自動修復的項目');
                    return;
                }

                this.pushUndoSnapshot(`一鍵自動修復 (${dStr})`);
                const seenSigs = new Set();
                let fixed = 0;
                let curHealth = initHealth;

                for (let step = 0; step < 25; step++) {
                    const health = curHealth;
                    const sigBefore = buildSig(health);
                    const fixableIdx = findFixableIdx(health, skippedKeys);
                    if (fixableIdx === -1) break;
                    const targetIss = health.issues[fixableIdx];
                    const issKey = `${targetIss.type}:${targetIss.canon || ''}:${targetIss.locId || ''}:${targetIss.sIdx ?? ''}:${targetIss.eIdx ?? ''}`;

                    const applied = this.autoFixIssue(dStr, fixableIdx, { batch: true, precomputedHealth: health });
                    if (!applied) {
                        skippedKeys.add(issKey);
                        continue;
                    }
                    const afterHealth = this.analyzeDayHealth(dStr, isClean);
                    curHealth = afterHealth;
                    const sigAfter = buildSig(afterHealth);
                    if (sigAfter === sigBefore || seenSigs.has(sigAfter)) {
                        skippedKeys.add(issKey);
                        if (sigAfter === sigBefore) continue;
                        break;
                    }
                    seenSigs.add(sigBefore);
                    fixed++;
                }

                if (fixed > 0) {
                    window._hasUnsavedGridEdits = true;
                    window.SmartSchedUI?.closePopover();
                    window.SmartSchedUI?.refreshActiveView();
                    window.showToast(`✨ 已自動完成 ${fixed} 項排班修復！`);
                } else {
                    window.showToast('✅ 目前沒有可自動修復的項目');
                }
            }
        };

        window.SmartSchedUI = {
            activeDateStr: '',
            subView: getLocal('work_cache_smart_studio_view', 'matrix'), // 'matrix' (原版崗位表) | 'cards' (卡片工作台)
            showDetailMode: getLocal('work_cache_smart_detail_mode', false), // 圖3模式開關：開啟展開班次／休息時間／完排狀態／⚡排整行
            activeBrush: 'POPOVER',
            activePaintMember: null,
            dragScope: 'full', // 預設全天整班
            rosterFilter: 'all', // 'all' | 'todo' | 'male' | 'female'
            showRestBar: getLocal('work_cache_smart_restbar', true),
            classicSingleDayMode: getLocal('work_cache_classic_single_day', true),
            showCoverageRadar: getLocal('work_cache_smart_radar', true),
            autoRestOnGapAssign: getLocal('work_cache_smart_gap_autorest', true),
            searchQuery: '',
            onlyIssueMembers: false,
            showHealthDrawer: false,
            _studioDrag: null,
            _popoverState: null,

            setDragScope(scope) {
                const valid = ['full', 'morning', 'afternoon', 'evening', 'single'];
                this.dragScope = valid.includes(scope) ? scope : 'full';
                safeSetLocal('work_cache_smart_drag_scope', this.dragScope);
                this.refreshActiveView();
                if (['morning', 'afternoon', 'evening'].includes(this.dragScope)) {
                    requestAnimationFrame(() => {
                        const dStr = this.getActiveDateStr();
                        const sc = document.getElementById(`single-scroll-${dStr}`) || document.querySelector('#scheduleGridScrollArea .overflow-x-auto');
                        const firstActiveTh = sc?.querySelector('th[data-scope-active="1"]');
                        if (sc && firstActiveTh) {
                            sc.scrollTo({ left: Math.max(0, firstActiveTh.offsetLeft - 76), behavior: 'smooth' });
                        }
                    });
                }
            },

            _drawerCollapsedCls: '-translate-x-[calc(100%-34px)]',
            _drawerHoldUntil: 0,

            hasOpenDrawerOverlay() {
                if (document.getElementById('smartQuickPopover')) return true;
                if (document.getElementById('learningInsightsModal')) return true;
                const mp = document.getElementById('memberProfileModal');
                if (mp && !mp.classList.contains('hidden')) return true;
                return Array.from(document.body.children).some(el => {
                    if (!el || el.id === 'scheduleManageModal' || el.classList.contains('hidden')) return false;
                    return el.classList.contains('fixed') && el.classList.contains('inset-0');
                });
            },

            setLeftDrawerOpen(shouldOpen, { force = false } = {}) {
                const drawer = document.getElementById('schedLeftDrawer');
                if (!drawer) return;
                const collapsedCls = this._drawerCollapsedCls;
                if (shouldOpen) {
                    drawer.classList.remove(collapsedCls, '-translate-x-[calc(100%-22px)]');
                    drawer.classList.add('translate-x-0');
                } else {
                    if (!force && (drawer.dataset.pinned || this._studioDrag || this.hasOpenDrawerOverlay() || Date.now() < (this._drawerHoldUntil || 0))) {
                        return;
                    }
                    delete drawer.dataset.holdOpenAfterOverlay;
                    drawer.classList.add(collapsedCls);
                    drawer.classList.remove('translate-x-0');
                }
            },

            handleDrawerMouseEnter(drawer) {
                if (!drawer) return;
                delete drawer.dataset.holdOpenAfterOverlay;
                this.setLeftDrawerOpen(true);
            },

            handleDrawerMouseLeave(drawer) {
                if (!drawer) return;
                if (this._studioDrag) return;
                if (this.hasOpenDrawerOverlay() || Date.now() < (this._drawerHoldUntil || 0)) {
                    drawer.dataset.holdOpenAfterOverlay = '1';
                    return;
                }
                this.setLeftDrawerOpen(false);
            },

            toggleDetailMode(forceVal = null) {
                this.showDetailMode = (typeof forceVal === 'boolean') ? forceVal : !this.showDetailMode;
                safeSetLocal('work_cache_smart_detail_mode', this.showDetailMode);
                this._drawerHoldUntil = Date.now() + 400;
                this.refreshDrawerAndBanner();
                if (this.showDetailMode) {
                    this.setLeftDrawerOpen(true);
                }
            },

            toggleCardsView(forceVal = null) {
                const nextCards = (typeof forceVal === 'boolean') ? forceVal : (this.subView !== 'cards');
                this.setSubView(nextCards ? 'cards' : 'matrix');
            },


            setRosterFilter(f) {
                this.rosterFilter = f || 'all';
                this._drawerHoldUntil = Date.now() + 350;
                this.refreshDrawerAndBanner();
            },



            setAutoRestOnGapAssign(val) {
                this.autoRestOnGapAssign = !!val;
                safeSetLocal('work_cache_smart_gap_autorest', this.autoRestOnGapAssign);
            },

            openRadarGapPopover(e, dStr, locId, slotIdx) {
                if (this.activePaintMember) return;
                if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
                const isClean = window.currentMapRole === 'clean';
                const matrix = window.SmartSched.buildDayStateMatrix(dStr, isClean);
                const slots = matrix.slots;
                const reqFor = (i) => {
                    const sM = smartToMins(slots[i].start), eM = smartToMins(slots[i].end);
                    return window.SmartSched.getStationSlotQuota(locId, sM, eM, isClean).min;
                };
                const isShort = (i) => {
                    const req = reqFor(i);
                    return req > 0 && (matrix.stationCounts[locId]?.[i] || []).length < req;
                };
                let sIdx = slotIdx, eIdx = slotIdx;
                if (isShort(slotIdx)) {
                    while (sIdx > 0 && isShort(sIdx - 1)) sIdx--;
                    while (eIdx < slots.length - 1 && isShort(eIdx + 1)) eIdx++;
                }
                this.openGapCandidatePopover(e, dStr, locId, sIdx, eIdx);
            },

            getActiveDateStr() {
                const fiveDays = window.get5DayScheduleDates();
                const valid = fiveDays.map(d => d.dateStr);
                if (!this.activeDateStr || !valid.includes(this.activeDateStr)) {
                    this.activeDateStr = getNowInputStrs().date;
                    if (!valid.includes(this.activeDateStr)) this.activeDateStr = valid[2] || valid[0];
                }
                return this.activeDateStr;
            },

            setActiveDate(dStr) {
                this.closePopover();
                this.activeDateStr = dStr;
                if ($('memberRosterModal') && !$('memberRosterModal').classList.contains('hidden')) {
                    window.renderMemberRosterListsOnly?.();
                    window.updateRosterHeaderButtonsUI?.();
                }
                const isStationCards = window.scheduleViewLayout === 'station' && this.subView === 'cards';
                if (isStationCards || this.classicSingleDayMode) {
                    window.renderScheduleManager(false);
                } else {
                    window.renderScheduleManager(false);
                    const card = document.getElementById(`sched-day-card-${dStr}`);
                    const scroller = document.getElementById('scheduleGridScrollArea');
                    if (card && scroller) {
                        const sRect = scroller.getBoundingClientRect();
                        const cRect = card.getBoundingClientRect();
                        scroller.scrollTo({
                            top: Math.max(0, scroller.scrollTop + (cRect.top - sRect.top) - 6),
                            behavior: 'smooth'
                        });
                    }
                }
            },

            toggleClassicSingleDayMode(forceSingle = null) {
                this.classicSingleDayMode = (typeof forceSingle === 'boolean') ? forceSingle : !this.classicSingleDayMode;
                safeSetLocal('work_cache_classic_single_day', this.classicSingleDayMode);
                window.renderScheduleManager(false);
            },



            setSubView(mode) {
                this.closePopover();
                this.subView = mode === 'cards' ? 'cards' : 'matrix';
                safeSetLocal('work_cache_smart_studio_view', this.subView);
                this.refreshActiveView();
            },

            toggleHealthDrawer() {
                this.showHealthDrawer = !this.showHealthDrawer;
                this.refreshSharedBannerOnly();
            },



            closePopover() {
                document.getElementById('smartQuickPopover')?.remove();
                this._popoverState = null;
                document.querySelectorAll('.smart-slot-cell.is-drag-selected').forEach(el => el.classList.remove('is-drag-selected'));
            },

            _bannerRefreshRaf: null,
            scheduleBannerRefresh() {
                if (this._bannerRefreshRaf) return;
                this._bannerRefreshRaf = requestAnimationFrame(() => {
                    this._bannerRefreshRaf = null;
                    this.refreshDrawerAndBanner(false);
                });
            },

            refreshDrawerAndBanner(preserveSearchFocus = false) {
                this.refreshSharedBannerOnly(preserveSearchFocus);
                this.refreshLeftDrawerOnly();
            },

            refreshLeftDrawerOnly() {
                window.refreshMobileBottomBar?.();
                const drawerInner = document.getElementById('schedLeftDrawerInner');
                if (!drawerInner) return;
                const isClean = window.currentMapRole === 'clean';
                const dStr = this.getActiveDateStr();
                const isDetail = !!this.showDetailMode;
                const widthCls = isDetail ? 'w-[244px]' : 'w-[214px]';
                const nextDrawerCls = `${widthCls} bg-[#f4f1ea]/95 backdrop-blur-xs border-r border-slate-300 shadow-2xl flex flex-col h-full overflow-hidden transition-[width] duration-150`;
                if (drawerInner.className !== nextDrawerCls) drawerInner.className = nextDrawerCls;

                // 若左側抽屜已在畫面且結構相同（同一組別、日期、詳情模式、篩選與成員順序），改原地修補狀態徽章與完排數字，避免重建所有人員頭像！
                const visibleMembers = window.SmartSched.getDutyMembers(isClean);
                const baseStructSig = `${isClean ? 'clean' : 'cs'}|${dStr}|${isDetail ? 1 : 0}|${this.rosterFilter}|${activeGridMember || ''}|${visibleMembers.join(',')}`;
                if (!isDetail && drawerInner.dataset.drawerStructSig === baseStructSig && drawerInner.firstElementChild) {
                    return;
                }
                if (isDetail && drawerInner.dataset.drawerStructSig === baseStructSig && this.rosterFilter !== 'todo' && drawerInner.firstElementChild) {
                    const matrix = window.SmartSched.buildDayStateMatrix(dStr, isClean);
                    const health = window.SmartSched.analyzeDayHealth(dStr, isClean);
                    const { slots, memberSlots } = matrix;
                    let onDutyCnt = 0, doneCnt = 0;
                    let canPatchAll = true;
                    const patches = [];
                    for (const name of visibleMembers) {
                        const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(name) : name;
                        const sw = window.getMemberShiftWindowOnDate(canon, dStr, isClean);
                        const sum = health.memberSummaries?.get(canon) || { isOff: sw.isOff, workMins: 0, restMins: 0, targetRestMins: 0, missingCount: 0, status: sw.isOff ? 'off' : 'missing' };
                        if (!sw.isOff) {
                            onDutyCnt++;
                            if (sum.status === 'ok') doneCnt++;
                        }
                        const safeAttr = canon.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
                        const cardEl = drawerInner.querySelector(`[data-studio-avatar-card="1"][data-member="${safeAttr}"]`);
                        if (!cardEl) {
                            const prof = window.getMemberProfile(canon);
                            const g = prof.gender || '女';
                            if ((this.rosterFilter === 'male' && g !== '男') || (this.rosterFilter === 'female' && g === '男')) continue;
                            canPatchAll = false;
                            break;
                        }
                        const rowSlots = memberSlots.get(canon) || [];
                        const restRanges = [];
                        let curR = null;
                        slots.forEach((sl, i) => {
                            if ((rowSlots[i] || []).includes('pt_7')) {
                                if (curR && curR.eIdx === i - 1) { curR.eIdx = i; curR.end = sl.end; }
                                else { if (curR) restRanges.push(curR); curR = { start: sl.start, end: sl.end, eIdx: i }; }
                            } else if (curR) { restRanges.push(curR); curR = null; }
                        });
                        if (curR) restRanges.push(curR);
                        patches.push({ cardEl, canon, sw, sum, restRanges });
                    }
                    if (canPatchAll) {
                        const compEl = drawerInner.querySelector('[data-drawer-complete-badge]');
                        if (compEl) {
                            const nextCompTxt = `完排 ${doneCnt}/${onDutyCnt}`;
                            if (compEl.textContent !== nextCompTxt) compEl.textContent = nextCompTxt;
                            const nextCompCls = `text-[9.5px] font-mono font-black px-1.5 py-[1px] rounded-full ${doneCnt === onDutyCnt && onDutyCnt > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-indigo-50 text-indigo-700'}`;
                            if (compEl.className !== nextCompCls) compEl.className = nextCompCls;
                        }
                        const todoBtn = drawerInner.querySelector('[data-drawer-todo-btn]');
                        if (todoBtn) {
                            const nextTodoTxt = `待${onDutyCnt - doneCnt}`;
                            if (todoBtn.textContent !== nextTodoTxt) todoBtn.textContent = nextTodoTxt;
                        }
                        const restSvgIcon = '<svg class="w-2.5 h-2.5 shrink-0 opacity-80" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/></svg>';
                        patches.forEach(({ cardEl, canon, sw, sum, restRanges }) => {
                            const safeNameAttr = window.jsAttr(canon);
                            const workH = parseFloat(((sum.workMins || 0) / 60).toFixed(1));
                            const restH = parseFloat(((sum.restMins || 0) / 60).toFixed(1));
                            const tgtH = parseFloat(((sum.targetRestMins || 0) / 60).toFixed(1));
                            let dotCls = 'bg-rose-500', statusHtml = '';
                            if (sum.isOff) {
                                dotCls = '';
                                statusHtml = '<span class="px-1 py-0 rounded bg-slate-200/90 text-slate-600 text-[8px] font-black leading-[13px]">例休</span>';
                            } else if (sum.status === 'ok') {
                                dotCls = 'bg-emerald-600/80';
                                statusHtml = `<span class="px-1 py-0 rounded bg-emerald-100/85 text-emerald-900 text-[8px] font-mono font-black leading-[13px]">上${workH}h·休${restH}h✓</span>`;
                            } else if (sum.status === 'conflict') {
                                statusHtml = `<span class="px-1 py-0 rounded bg-rose-100 text-rose-700 text-[8px] font-black leading-[13px]">⚠️衝突</span>`;
                            } else if (sum.status === 'lack_rest') {
                                const lackH = parseFloat(Math.max(0, tgtH - restH).toFixed(1));
                                statusHtml = `<span class="px-1 py-0 rounded bg-rose-100 text-rose-700 text-[8px] font-mono font-black leading-[13px]">少休${lackH}h</span><button type="button" onclick="event.stopPropagation(); window.SmartSched.autoFillMemberRest('${dStr}', '${safeNameAttr}')" class="px-1 py-0 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[8px] font-black leading-[13px] active:scale-95">補休</button>`;
                            } else if (sum.status === 'over_rest') {
                                const overH = parseFloat(Math.max(0, restH - tgtH).toFixed(1));
                                dotCls = 'bg-amber-400';
                                statusHtml = `<span class="px-1 py-0 rounded bg-amber-100 text-amber-800 text-[8px] font-mono font-black leading-[13px]">多休${overH}h</span>`;
                            } else {
                                const restTxt = tgtH > 0 ? `休${restH}/${tgtH}h` : `休${restH}h`;
                                statusHtml = `<span class="px-1 py-0 rounded bg-rose-100/85 text-rose-700 text-[8px] font-mono font-black leading-[13px]">漏${sum.missingCount}·${restTxt}</span>` + (sum.isRestLack ? `<button type="button" onclick="event.stopPropagation(); window.SmartSched.autoFillMemberRest('${dStr}', '${safeNameAttr}')" class="px-1 py-0 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[8px] font-black leading-[13px] active:scale-95">補休</button>` : '');
                            }
                            const dotEl = cardEl.querySelector('[data-smart-person-dot="1"]');
                            if (dotEl) {
                                const zCls = isClean ? 'z-20' : 'z-10';
                                const nextDotCls = dotCls
                                    ? `absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full ${dotCls} border border-white ${zCls} pointer-events-none`
                                    : `hidden`;
                                if (dotEl.className !== nextDotCls) dotEl.className = nextDotCls;
                            }
                            const shiftEl = cardEl.querySelector('[data-smart-person-shift="1"]');
                            if (shiftEl && sw) {
                                const nextLabel = String(sw.label || '');
                                if (shiftEl.textContent !== nextLabel) shiftEl.textContent = nextLabel;
                                if (shiftEl.title !== nextLabel) shiftEl.title = nextLabel;
                            }
                            const stHost = cardEl.querySelector('[data-smart-person-status]');
                            if (stHost && stHost.dataset.stSig !== statusHtml) {
                                stHost.dataset.stSig = statusHtml;
                                stHost.innerHTML = statusHtml;
                            }
                            const restHost = cardEl.querySelector('[data-smart-person-rest]');
                            if (restHost) {
                                const restChipHtml = restRanges.length
                                    ? `<button type="button" onclick="event.stopPropagation(); window.SmartSchedUI.openRestPickerPopover(event, '${dStr}', '${safeNameAttr}')" class="inline-flex items-center gap-0.5 px-1 py-0 rounded bg-emerald-100/75 hover:bg-emerald-200/80 text-emerald-900 text-[8px] font-mono font-black leading-[13px] transition-colors shrink-0" title="點擊調整休息時段">${restSvgIcon}<span>${restRanges.map(r => r.start.slice(0, 5)).join(',')}</span></button>`
                                    : '';
                                if (restHost.dataset.rSig !== restChipHtml) {
                                    restHost.dataset.rSig = restChipHtml;
                                    restHost.innerHTML = restChipHtml;
                                }
                            }
                            cardEl.dataset.statusOk = sum.status === 'ok' ? '1' : '0';
                        });
                        return;
                    }
                }

                const nextHtml = this.buildLeftDrawerHtml();
                if (drawerInner.dataset.renderSig !== nextHtml) {
                    const prevListEl = drawerInner.querySelector('[data-drawer-scroll-list="1"]');
                    const prevTop = prevListEl ? prevListEl.scrollTop : drawerInner.scrollTop;
                    drawerInner.dataset.drawerStructSig = baseStructSig;
                    drawerInner.dataset.renderSig = nextHtml;
                    drawerInner.innerHTML = nextHtml;
                    const nextListEl = drawerInner.querySelector('[data-drawer-scroll-list="1"]');
                    if (nextListEl) nextListEl.scrollTop = prevTop;
                    if (window.lucide) lucide.createIcons({ root: drawerInner });
                }
            },

            refreshSharedBannerOnly(preserveSearchFocus = false) {
                const host = document.getElementById('schedSharedBannerHost');
                if (!host) return;
                const layoutMode = window.scheduleViewLayout || 'station';
                const normLayout = layoutMode === 'smart' ? 'station' : layoutMode;
                const isStation = normLayout === 'station';
                const isStationCards = isStation && this.subView === 'cards';
                const isClean = window.currentMapRole === 'clean';
                const roleKey = isClean ? 'clean' : 'cs';
                const fiveDays = window.get5DayScheduleDates();
                const dStr = this.getActiveDateStr();
                const autoRestOn = this.autoRestOnGapAssign !== false;
                const bannerStructSig = `${normLayout}|${isStationCards ? 1 : 0}|${roleKey}|${dStr}|${this.classicSingleDayMode ? 1 : 0}|${autoRestOn ? 1 : 0}|${fiveDays.map(d => d.dateStr).join(',')}|${this.showHealthDrawer ? 1 : 0}`;

                // 結構相同時原地修補計數、復原/重做狀態與補缺口按鈕顯隱，完全不拆掉發光按鈕與輸入框！
                if (host.dataset.bannerStructSig === bannerStructSig && host.querySelector('[data-banner-root="1"]')) {
                    const health = window.SmartSched.analyzeDayHealth(dStr, isClean);
                    const learnSettings = window.schedLearningModel.settings || {};
                    const weightPct = Math.round((learnSettings.weight ?? 0.65) * 100);
                    const totalGapCount = health.issues.filter(i => i.type === 'gap').length;
                    const undoCount = window.SmartSched.undoStack.length;
                    const redoCount = window.SmartSched.redoStack.length;

                    const aiW = host.querySelector('[data-banner-ai-weight]');
                    const nextAiW = learnSettings.enabled !== false ? `${weightPct}%` : '關';
                    if (aiW && aiW.textContent !== nextAiW) aiW.textContent = nextAiW;

                    const undoBtn = host.querySelector('[data-banner-undo]');
                    if (undoBtn) {
                        undoBtn.disabled = !undoCount;
                        const nextUndoCls = `px-2 py-0.5 rounded-full text-[11px] font-black flex items-center gap-1 whitespace-nowrap ${undoCount ? 'text-slate-700 hover:bg-slate-900/5 active:scale-95' : 'text-slate-300 cursor-not-allowed'}`;
                        if (undoBtn.className !== nextUndoCls) undoBtn.className = nextUndoCls;
                    }
                    const redoBtn = host.querySelector('[data-banner-redo]');
                    if (redoBtn) {
                        redoBtn.disabled = !redoCount;
                        const nextRedoCls = `px-2 py-0.5 rounded-full text-[11px] font-black flex items-center gap-1 whitespace-nowrap ${redoCount ? 'text-slate-700 hover:bg-slate-900/5 active:scale-95' : 'text-slate-300 cursor-not-allowed'}`;
                        if (redoBtn.className !== nextRedoCls) redoBtn.className = nextRedoCls;
                    }
                    const gapBtn = host.querySelector('[data-banner-gap-btn]');
                    const gapCnt = host.querySelector('[data-banner-gap-count]');
                    const fullBadge = host.querySelector('[data-banner-full-badge]');
                    if (gapBtn && fullBadge) {
                        gapBtn.classList.toggle('hidden', totalGapCount <= 0);
                        fullBadge.classList.toggle('hidden', totalGapCount > 0);
                        if (gapCnt && gapCnt.textContent !== String(totalGapCount)) gapCnt.textContent = String(totalGapCount);
                    }
                    return;
                }

                const searchEl = document.getElementById('smartMemberSearchInput');
                const selStart = preserveSearchFocus && searchEl ? searchEl.selectionStart : null;
                const prevHealthScroll = document.querySelector('#smartHealthPanel .overflow-y-auto')?.scrollTop || 0;
                const nextBannerHtml = this.buildSharedBannerHtml(layoutMode);
                if (host.dataset.renderSig !== nextBannerHtml) {
                    host.dataset.bannerStructSig = bannerStructSig;
                    host.dataset.renderSig = nextBannerHtml;
                    host.innerHTML = nextBannerHtml;
                    const nextHealthScroll = document.querySelector('#smartHealthPanel .overflow-y-auto');
                    if (nextHealthScroll && prevHealthScroll > 0) nextHealthScroll.scrollTop = prevHealthScroll;
                    if (window.lucide) lucide.createIcons({ root: host });
                }
                if (preserveSearchFocus) {
                    const newSearch = document.getElementById('smartMemberSearchInput');
                    if (newSearch) {
                        newSearch.focus();
                        if (selStart !== null) {
                            try { newSearch.setSelectionRange(selStart, selStart); } catch (e) {}
                        }
                    }
                }
            },

            refreshActiveView(preserveSearchFocus = false) {
                const searchEl = preserveSearchFocus ? document.getElementById('smartMemberSearchInput') : null;
                const selStart = searchEl ? searchEl.selectionStart : null;
                window.renderScheduleManager(true);
                if (preserveSearchFocus) {
                    const newSearch = document.getElementById('smartMemberSearchInput');
                    if (newSearch) {
                        newSearch.focus();
                        if (selStart !== null) {
                            try { newSearch.setSelectionRange(selStart, selStart); } catch (e) {}
                        }
                    }
                }
            },

            buildSharedBannerHtml(layoutMode = window.scheduleViewLayout || 'station') {
                const normLayout = layoutMode === 'smart' ? 'station' : layoutMode;
                const isStation = normLayout === 'station';
                const isStationCards = isStation && this.subView === 'cards';
                const isClean = window.currentMapRole === 'clean';
                const roleKey = isClean ? 'clean' : 'cs';
                const fiveDays = window.get5DayScheduleDates();
                const dStr = this.getActiveDateStr();

                const matrix = window.SmartSched.buildDayStateMatrix(dStr, isClean);
                const health = window.SmartSched.analyzeDayHealth(dStr, isClean);
                const learnSummary = window.SchedLearning.getRoleSummary(roleKey);
                const learnSettings = window.schedLearningModel.settings || {};
                const weightPct = Math.round((learnSettings.weight ?? 0.65) * 100);
                const totalIssues = health.errCount + health.warnCount;
                const totalGapCount = health.issues.filter(i => i.type === 'gap').length;
                const curScope = this.dragScope || 'full';
                const autoRestOn = this.autoRestOnGapAssign !== false;

                const dayPillsHtml = fiveDays.map(d => {
                    const isAct = d.dateStr === dStr;
                    const dotCls = d.isToday
                        ? (isAct ? 'bg-emerald-400 ring-2 ring-emerald-200/80' : 'bg-emerald-500')
                        : (isAct ? 'bg-orange-400 ring-2 ring-orange-200/70' : 'bg-slate-400');
                    return `
                    <button type="button" onclick="window.SmartSchedUI.setActiveDate('${d.dateStr}')"
                        class="smart-day-pill px-2.5 py-1 rounded-full border text-left flex items-center gap-1.5 shrink-0 active:scale-95 ${isAct ? 'is-active' : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'}">
                        <span data-day-pill-dot="1" class="w-2 h-2 rounded-full ${dotCls} shrink-0"></span>
                        <span class="text-[11px] font-black leading-none">${d.relLabel.replace(' (當日)', '')}</span>
                        <span class="text-[10px] font-mono font-bold ${isAct ? 'text-indigo-100' : 'text-slate-400'}">${d.shortDate} ${d.weekDay.replace('週', '')}</span>
                    </button>`;
                }).join('');

                const isHealthFirstOpen = this.showHealthDrawer && !document.getElementById('smartHealthPanel');
                const healthDrawerHtml = this.showHealthDrawer ? `
                <div id="smartHealthPanel" class="mx-2 sm:mx-3 my-1.5 rounded-2xl bg-white border-2 ${health.errCount > 0 ? 'border-rose-200' : (health.warnCount > 0 ? 'border-amber-200' : 'border-emerald-200')} shadow-sm overflow-hidden shrink-0 ${isHealthFirstOpen ? 'animate-pop-in' : ''}">
                    <div class="px-3 py-2 ${health.errCount > 0 ? 'bg-rose-50/70' : (health.warnCount > 0 ? 'bg-amber-50/70' : 'bg-emerald-50/70')} border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2 text-xs font-black text-slate-800">
                            <i data-lucide="stethoscope" class="w-4 h-4 ${health.errCount > 0 ? 'text-rose-600' : 'text-emerald-600'}"></i>
                            <span>排班健康診斷（${dStr}）</span>
                            <span class="text-[10.5px] font-mono px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700">
                                嚴重 ${health.errCount} · 提醒 ${health.warnCount}
                            </span>
                        </div>
                        <div class="flex items-center gap-1.5">
                            ${totalIssues > 0 ? `
                            <button type="button" onclick="window.SmartSched.autoFixAll('${dStr}')"
                                class="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-black flex items-center gap-1 shadow-2xs active:scale-95">
                                <i data-lucide="wand-2" class="w-3.5 h-3.5"></i>一鍵全部修復
                            </button>` : ''}
                            <button type="button" onclick="window.SmartSchedUI.toggleHealthDrawer()" class="p-1 text-slate-400 hover:text-slate-700 rounded-lg">
                                <i data-lucide="x" class="w-4 h-4"></i>
                            </button>
                        </div>
                    </div>
                    <div class="p-2.5 max-h-[210px] overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        ${health.issues.length === 0
                            ? '<div class="col-span-full py-4 text-center text-xs font-black text-emerald-700 flex items-center justify-center gap-1.5"><i data-lucide="check-circle-2" class="w-4 h-4"></i>太棒了！此日所有核心崗位、性別規範與休息皆完美無缺！</div>'
                            : health.issues.map((iss, idx) => {
                                const isErr = iss.severity === 'err';
                                const topCand = iss.candidates && iss.candidates[0];
                                const btnLabel = iss.type === 'gap'
                                    ? (topCand ? `補入 ${topCand.canon}` : '無空閒人選')
                                    : (iss.type === 'missing_rest' ? '依習慣排休' : (iss.type === 'unassigned' ? '依習慣補齊' : '一鍵修復'));
                                const disabled = iss.type === 'gap' && !topCand;
                                return `
                                <div class="p-2 rounded-xl border ${isErr ? 'bg-rose-50/50 border-rose-200' : 'bg-amber-50/50 border-amber-200'} flex items-center justify-between gap-2">
                                    <div class="min-w-0">
                                        <div class="text-[11.5px] font-black ${isErr ? 'text-rose-800' : 'text-amber-900'} truncate">${window.esc(iss.title)}</div>
                                        <div class="text-[10px] font-bold text-slate-600 truncate">${window.esc(iss.detail)}${topCand ? ` · AI推薦：${window.esc(topCand.canon)}` : ''}</div>
                                    </div>
                                    <button type="button" ${disabled ? 'disabled' : `onclick="window.SmartSched.autoFixIssue('${dStr}', ${idx})"`}
                                        class="px-2 py-1 rounded-lg text-[10.5px] font-black shrink-0 transition-all active:scale-95 ${disabled ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'bg-white hover:bg-indigo-600 hover:text-white text-indigo-700 border border-indigo-200 shadow-2xs'}">
                                        ${window.esc(btnLabel)}
                                    </button>
                                </div>`;
                            }).join('')}
                    </div>
                </div>` : '';

                const undoCount = window.SmartSched.undoStack.length;
                const redoCount = window.SmartSched.redoStack.length;
                const maleDutyCnt = matrix.members.filter(m => {
                    const sw = window.getMemberShiftWindowOnDate(m, dStr, isClean);
                    return !sw.isOff && (window.getMemberProfile(m)?.gender || '女') === '男';
                }).length;
                const femaleDutyCnt = Math.max(0, health.onDutyCount - maleDutyCnt);

                return `
                <div data-banner-root="1" class="w-full bg-[#faf8f4] border-b border-[#dfd8ca]">
                    <div class="px-2 sm:px-3 py-1.5 border-b border-[#ebe5d9] flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
                        <div class="flex items-center gap-1.5 overflow-x-auto scrollbar-hide py-0.5 max-w-full">
                            ${dayPillsHtml}
                            ${!isStationCards ? `
                            <div class="h-4 w-[1px] bg-slate-300/70 mx-0.5 shrink-0"></div>
                            <div class="inline-flex bg-slate-200/75 p-0.5 rounded-full border border-slate-300/60 shrink-0">
                                <button type="button" onclick="window.SmartSchedUI.toggleClassicSingleDayMode(true)"
                                    class="px-2 py-0.5 rounded-full text-[10.5px] font-black transition-all ${this.classicSingleDayMode ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}">單日</button>
                                <button type="button" onclick="window.SmartSchedUI.toggleClassicSingleDayMode(false)"
                                    class="px-2 py-0.5 rounded-full text-[10.5px] font-black transition-all ${!this.classicSingleDayMode ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}">全部5日</button>
                            </div>` : ''}
                        </div>

                        <div class="flex items-center gap-1.5 sm:gap-2 flex-wrap ml-auto">
                            <button type="button" onclick="window.SmartSched.runLearnedAutoAssign('${dStr}')"
                                class="apple-ai-neon-btn px-3.5 py-1 rounded-full text-[11.5px] font-black flex items-center gap-1.5"
                                title="逐個崗位選擇今日主力、頂更與後備人選，完成後直接排入班表">
                                <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                                    <defs>
                                        <linearGradient id="aiNeonStarGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                                            <stop offset="0%" stop-color="#14b8a6"/>
                                            <stop offset="50%" stop-color="#6366f1"/>
                                            <stop offset="100%" stop-color="#d946ef"/>
                                        </linearGradient>
                                    </defs>
                                    <path d="M12 2.5C12.5 8.2 15.8 11.5 21.5 12C15.8 12.5 12.5 15.8 12 21.5C11.5 15.8 8.2 12.5 2.5 12C8.2 11.5 11.5 8.2 12 2.5Z" fill="url(#aiNeonStarGrad)"/>
                                </svg>
                                <span class="apple-ai-text tracking-tight">AI 學習排班</span>
                                <span data-banner-ai-weight class="text-[9.5px] bg-indigo-50 text-indigo-700 border border-indigo-200/80 px-1.5 py-[0.5px] rounded-full font-mono">${learnSettings.enabled !== false ? `${weightPct}%` : '關'}</span>
                            </button>

                            <button type="button" onclick="window.toggleDayCardActionMenu('${dStr}', event)"
                                class="apple-glass-pill px-2.5 py-1 rounded-full text-slate-700 text-[11px] font-bold flex items-center gap-1"
                                title="導出 Excel、導出崗位／休息文字、複製昨日、智慧排班、匯入 CSV">
                                <i data-lucide="sliders-horizontal" class="w-3.5 h-3.5 text-slate-500"></i>
                                <span class="hidden md:inline">排班工具</span>
                                <i data-lucide="chevron-down" class="w-3 h-3 text-slate-400"></i>
                            </button>
                        </div>
                    </div>

                    <div class="px-2 sm:px-3 py-1.5 bg-[#f7f4ed] flex items-center justify-between gap-1.5 sm:gap-2 overflow-x-auto scrollbar-hide">
                        <div class="flex items-center gap-1.5 shrink-0">
                            <div class="apple-glass-pill inline-flex items-center rounded-full px-1 py-0.5">
                                <button type="button" data-banner-undo onclick="window.SmartSched.undo()" ${undoCount ? '' : 'disabled'}
                                    class="px-2 py-0.5 rounded-full text-[11px] font-black flex items-center gap-1 whitespace-nowrap ${undoCount ? 'text-slate-700 hover:bg-slate-900/5 active:scale-95' : 'text-slate-300 cursor-not-allowed'}" title="復原 (Ctrl+Z)">
                                    <i data-lucide="undo-2" class="w-3.5 h-3.5"></i><span>復原</span>
                                </button>
                                <div class="w-[1px] h-3.5 bg-slate-200 mx-0.5"></div>
                                <button type="button" data-banner-redo onclick="window.SmartSched.redo()" ${redoCount ? '' : 'disabled'}
                                    class="px-2 py-0.5 rounded-full text-[11px] font-black flex items-center gap-1 whitespace-nowrap ${redoCount ? 'text-slate-700 hover:bg-slate-900/5 active:scale-95' : 'text-slate-300 cursor-not-allowed'}" title="重做 (Ctrl+Y)">
                                    <i data-lucide="redo-2" class="w-3.5 h-3.5"></i><span>重做</span>
                                </button>
                            </div>
                        </div>

                        <div class="flex items-center gap-1.5 shrink-0">
                            ${isStation ? `
                            <button type="button" data-cards-view-toggle="1" onclick="window.SmartSchedUI.toggleCardsView()"
                                class="apple-glass-pill px-2.5 py-1 rounded-full text-[11px] font-black flex items-center gap-1.5 ${isStationCards ? 'ring-1 ring-sky-400/70 text-sky-700' : 'text-slate-700'}"
                                title="切換原版崗位表與卡片工作台">
                                <i data-lucide="layout-grid" class="w-3.5 h-3.5 ${isStationCards ? 'text-sky-500' : 'text-indigo-500'}"></i>
                                <span>${isStationCards ? '回崗位表' : '卡片工作台'}</span>
                                <span class="apple-ios-switch ${isStationCards ? 'is-on' : ''}" aria-hidden="true"></span>
                            </button>

                            <label class="apple-glass-pill inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-black text-slate-700 cursor-pointer select-none" title="拖放排整行時自動為該員預留合法休息時間">
                                <input type="checkbox" class="sr-only" ${autoRestOn ? 'checked' : ''} onchange="window.SmartSchedUI.setAutoRestOnGapAssign(this.checked); window.SmartSchedUI.refreshSharedBannerOnly();">
                                <span>自動排休</span>
                                <span class="apple-ios-switch ${autoRestOn ? 'is-on' : ''}" aria-hidden="true"></span>
                            </label>

                            <button type="button" data-banner-gap-btn onclick="window.SmartSched.fillRemainingGapsOnly('${dStr}')"
                                class="gap-earth-bezel-btn text-[11px] font-black ${totalGapCount > 0 ? '' : 'hidden'}"
                                title="保留你已排好的崗位，只把剩餘缺口自動補滿">
                                <span class="gap-earth-bezel-inner">
                                    <svg class="w-3.5 h-3.5 shrink-0 text-slate-400" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                        <path d="M10.2 3.2C10.7 7.8 13.2 10.3 17.8 10.8C13.2 11.3 10.7 13.8 10.2 18.4C9.7 13.8 7.2 11.3 2.6 10.8C7.2 10.3 9.7 7.8 10.2 3.2Z"/>
                                        <path d="M18.2 13.6C18.5 15.8 19.6 16.9 21.8 17.2C19.6 17.5 18.5 18.6 18.2 20.8C17.9 18.6 16.8 17.5 14.6 17.2C16.8 16.9 17.9 15.8 18.2 13.6Z" opacity="0.85"/>
                                        <path d="M11.6 18.4C11.8 19.6 12.4 20.2 13.6 20.4C12.4 20.6 11.8 21.2 11.6 22.4C11.4 21.2 10.8 20.6 9.6 20.4C10.8 20.2 11.4 19.6 11.6 18.4Z" opacity="0.72"/>
                                    </svg>
                                    <span class="text-slate-900 tracking-tight">補齊缺口</span>
                                    <span data-banner-gap-count class="text-[9.5px] bg-stone-100 text-stone-700 border border-stone-200 px-1.5 py-[0.5px] rounded-full font-mono">${totalGapCount}</span>
                                </span>
                            </button>
                            <span data-banner-full-badge class="apple-glass-pill px-2.5 py-1 rounded-full text-emerald-700 text-[10.5px] font-black inline-flex items-center gap-1 ${totalGapCount > 0 ? 'hidden' : ''}"><span class="w-2 h-2 rounded-full bg-emerald-500"></span><span>全場夠人</span></span>
                            ` : ''}

                            <button type="button" onclick="window.clearSingleDaySchedule('${dStr}')"
                                class="apple-glass-pill px-2.5 py-1 rounded-full text-rose-600 text-[10.5px] font-bold flex items-center gap-1"
                                title="清空此日排班">
                                <i data-lucide="trash-2" class="w-3 h-3 text-rose-500"></i><span>清空此日</span>
                            </button>
                        </div>
                    </div>
                </div>`;
            },

            buildLeftDrawerHtml() {
                const isClean = window.currentMapRole === 'clean';
                const roleKey = isClean ? 'clean' : 'cs';
                const dStr = this.getActiveDateStr();
                const isDetail = !!this.showDetailMode;
                const matrix = window.SmartSched.buildDayStateMatrix(dStr, isClean);
                const health = window.SmartSched.analyzeDayHealth(dStr, isClean);
                const { slots, memberSlots } = matrix;

                const visibleMembers = window.SmartSched.getDutyMembers(isClean);

                const memberMetaList = visibleMembers.map(name => {
                    const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(name) : name;
                    const prof = window.getMemberProfile(canon);
                    const sw = window.getMemberShiftWindowOnDate(canon, dStr, isClean);
                    const stats = window.SchedLearning.getMemberStats(roleKey, canon);
                    const sum = health.memberSummaries?.get(canon) || { isOff: sw.isOff, workMins: 0, restMins: 0, targetRestMins: 0, missingCount: 0, status: sw.isOff ? 'off' : 'missing' };
                    const rowSlots = memberSlots.get(canon) || [];
                    const restRanges = [];
                    let curR = null;
                    slots.forEach((sl, i) => {
                        if ((rowSlots[i] || []).includes('pt_7')) {
                            if (curR && curR.eIdx === i - 1) { curR.eIdx = i; curR.end = sl.end; }
                            else { if (curR) restRanges.push(curR); curR = { start: sl.start, end: sl.end, eIdx: i }; }
                        } else if (curR) { restRanges.push(curR); curR = null; }
                    });
                    if (curR) restRanges.push(curR);
                    return { name, canon, prof, sw, stats, sum, restRanges };
                });

                const onDutyAll = memberMetaList.filter(m => !m.sw.isOff);
                const completedCount = onDutyAll.filter(m => m.sum.status === 'ok').length;
                const todoCount = onDutyAll.length - completedCount;

                const filtered = memberMetaList.filter(item => {
                    if (!isDetail) return true;
                    if (this.rosterFilter === 'todo' && (item.sw.isOff || item.sum.status === 'ok')) return false;
                    if (this.rosterFilter === 'male' && (item.prof.gender || '女') !== '男') return false;
                    if (this.rosterFilter === 'female' && (item.prof.gender || '女') === '男') return false;
                    return true;
                });

                const maleList = filtered.filter(m => (isDetail ? !m.sw.isOff : true) && (m.prof.gender || '女') === '男');
                const femaleList = filtered.filter(m => (isDetail ? !m.sw.isOff : true) && (m.prof.gender || '女') !== '男');
                const offList = isDetail ? filtered.filter(m => m.sw.isOff) : [];

                const renderDrawerMember = ({ name, canon, prof, sw, stats, sum, restRanges }) => {
                    const col = window.getMemberColorClass(canon);
                    const sel = activeGridMember === canon || activeGridMember === name;
                    const safeNameAttr = window.jsAttr(canon);
                    const dispName = window.getScheduleDisplayLabel ? window.getScheduleDisplayLabel(canon) : canon;
                    const topLearned = stats.topStations[0];
                    const hasUniqueId = prof.id && prof.id.trim() !== '' && prof.id.trim().toUpperCase() !== canon.trim().toUpperCase();
                    const gender = prof.gender || '女';

                    const affinityPillHtml = topLearned
                        ? `<button type="button" draggable="false" data-ai-affinity="1" onmousedown="event.stopPropagation()" onclick="event.stopPropagation(); window.SchedLearning.openModal('${safeNameAttr}')" class="text-[8px] font-black px-1 py-0 rounded cursor-pointer transition-colors ${sel && !isDetail ? 'bg-white/25 hover:bg-white/35 text-white' : 'bg-indigo-100/80 hover:bg-indigo-200/80 text-indigo-700'} shrink-0 leading-[13px]" title="點擊查看 ${window.escAttr(canon)} 的 AI 數據學習習慣詳情（最常排：${window.escAttr(getSmartStationLabel(topLearned.locId, isClean))} ${topLearned.pct}%）">🧠${window.esc(getSmartCellShortLabel(topLearned.locId, isClean))}${topLearned.pct}%</button>`
                        : '';

                    if (!isDetail) {
                        return `
                        <div draggable="${sum.isOff ? 'false' : 'true'}"
                            data-studio-avatar-card="1"
                            data-drag-type="member"
                            data-member="${window.escAttr(canon)}"
                            data-name="${window.escAttr(canon)}"
                            data-gender="${gender}"
                            data-off="${sum.isOff ? '1' : '0'}"
                            data-detail-mode="0"
                            data-top-loc="${topLearned ? topLearned.locId : ''}"
                            data-date="${dStr}"
                            class="w-full cursor-pointer member-btn-container relative"
                            onclick="window.selectGridMember('${safeNameAttr}')"
                            title="點擊選取單格點選／拖選排班；按住拖曳到右側崗位表整行排入（放手前即時預覽）">
                            <div data-drawer-card-box="1" class="relative w-full pl-2 pr-1.5 py-[2.5px] text-[11px] font-bold transition-colors flex items-center justify-between gap-1 ${sel ? `${col.activeBg} text-white` : `${col.bg} ${col.text} hover:brightness-95`}">
                                <div class="flex items-center gap-1.5 min-w-0" ondblclick="event.stopPropagation(); window.openMemberProfilePopup('${safeNameAttr}', '成員資料')">
                                    ${isClean
                                        ? window.buildCleanAvatarBadgeHtml(prof, {
                                            sizeCls: 'w-[20px] h-[20px]',
                                            haloInset: '-inset-[1.5px]',
                                            borderCls: 'border border-white',
                                            wrapExtra: 'sched-avatar-trigger cursor-pointer',
                                            attrs: `draggable="false" onmousedown="event.stopPropagation()" onclick="event.stopPropagation(); window.openMemberProfilePopup('${safeNameAttr}', '成員資料')" title="點擊進入個人資料"`
                                        })
                                        : (prof.avatar
                                            ? `<img src="${window.escAttr(prof.avatar)}" draggable="false" onmousedown="event.stopPropagation()" onclick="event.stopPropagation(); window.openMemberProfilePopup('${safeNameAttr}', '成員資料')" title="點擊進入個人資料" class="sched-avatar-trigger w-[20px] h-[20px] rounded-full object-cover shrink-0 border border-white/70 cursor-pointer">`
                                            : `<span draggable="false" onmousedown="event.stopPropagation()" onclick="event.stopPropagation(); window.openMemberProfilePopup('${safeNameAttr}', '成員資料')" title="點擊進入個人資料" class="sched-avatar-trigger w-[20px] h-[20px] rounded-full bg-white/75 text-slate-800 border border-white/80 flex items-center justify-center text-[9.5px] font-black shrink-0 cursor-pointer">${window.esc(canon.slice(0, 1))}</span>`)}
                                    <span class="truncate">${window.esc(hasUniqueId ? canon : dispName)}</span>
                                    ${hasUniqueId && !topLearned ? `<span class="text-[8px] font-mono opacity-75 shrink-0">${window.esc(prof.id.trim())}</span>` : ''}
                                </div>
                                ${affinityPillHtml}
                                <div data-drop-hint="1" class="hidden pointer-events-none absolute inset-0 bg-indigo-600/92 text-white font-black text-[10px] items-center justify-center gap-1"></div>
                            </div>
                        </div>`;
                    }

                    const workH = parseFloat(((sum.workMins || 0) / 60).toFixed(1));
                    const restH = parseFloat(((sum.restMins || 0) / 60).toFixed(1));
                    const tgtH = parseFloat(((sum.targetRestMins || 0) / 60).toFixed(1));
                    let ringCls = 'border-slate-300', dotCls = 'bg-rose-500', statusHtml = '';
                    if (sum.isOff) {
                        dotCls = '';
                        statusHtml = '<span class="px-1 py-0 rounded bg-slate-200/90 text-slate-600 text-[8px] font-black leading-[13px]">例休</span>';
                    } else if (sum.status === 'ok') {
                        ringCls = 'border-emerald-600/45';
                        dotCls = 'bg-emerald-600/80';
                        statusHtml = `<span class="px-1 py-0 rounded bg-emerald-100/85 text-emerald-900 text-[8px] font-mono font-black leading-[13px]">上${workH}h·休${restH}h✓</span>`;
                    } else if (sum.status === 'conflict') {
                        ringCls = 'border-rose-500';
                        statusHtml = `<span class="px-1 py-0 rounded bg-rose-100 text-rose-700 text-[8px] font-black leading-[13px]">⚠️衝突</span>`;
                    } else if (sum.status === 'lack_rest') {
                        const lackH = parseFloat(Math.max(0, tgtH - restH).toFixed(1));
                        ringCls = 'border-amber-400';
                        statusHtml = `<span class="px-1 py-0 rounded bg-rose-100 text-rose-700 text-[8px] font-mono font-black leading-[13px]">少休${lackH}h</span>`
                            + `<button type="button" onclick="event.stopPropagation(); window.SmartSched.autoFillMemberRest('${dStr}', '${safeNameAttr}')" class="px-1 py-0 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[8px] font-black leading-[13px] active:scale-95">補休</button>`;
                    } else if (sum.status === 'over_rest') {
                        const overH = parseFloat(Math.max(0, restH - tgtH).toFixed(1));
                        ringCls = 'border-amber-400';
                        dotCls = 'bg-amber-400';
                        statusHtml = `<span class="px-1 py-0 rounded bg-amber-100 text-amber-800 text-[8px] font-mono font-black leading-[13px]">多休${overH}h</span>`;
                    } else {
                        ringCls = 'border-rose-300';
                        const restTxt = tgtH > 0 ? `休${restH}/${tgtH}h` : `休${restH}h`;
                        statusHtml = `<span class="px-1 py-0 rounded bg-rose-100/85 text-rose-700 text-[8px] font-mono font-black leading-[13px]">漏${sum.missingCount}·${restTxt}</span>`
                            + (sum.isRestLack ? `<button type="button" onclick="event.stopPropagation(); window.SmartSched.autoFillMemberRest('${dStr}', '${safeNameAttr}')" class="px-1 py-0 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[8px] font-black leading-[13px] active:scale-95">補休</button>` : '');
                    }

                    const restSvgIcon = '<svg class="w-2.5 h-2.5 shrink-0 opacity-80" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/></svg>';
                    const restChipHtml = restRanges.length
                        ? `<button type="button" onclick="event.stopPropagation(); window.SmartSchedUI.openRestPickerPopover(event, '${dStr}', '${safeNameAttr}')"
                            class="inline-flex items-center gap-0.5 px-1 py-0 rounded bg-emerald-100/75 hover:bg-emerald-200/80 text-emerald-900 text-[8px] font-mono font-black leading-[13px] transition-colors shrink-0"
                            title="點擊調整休息時段">${restSvgIcon}<span>${restRanges.map(r => r.start.slice(0, 5)).join(',')}</span></button>`
                        : '';

                    const isMaleCard = gender === '男';
                    const detailGenderBg = isMaleCard ? 'bg-sky-50/95 hover:bg-sky-100/90' : 'bg-rose-50/95 hover:bg-rose-100/90';
                    const detailBoxCls = sum.isOff
                        ? 'bg-slate-50/90 opacity-55'
                        : (sel
                            ? 'bg-indigo-100/95 ring-2 ring-inset ring-indigo-500'
                            : detailGenderBg);

                    return `
                    <div draggable="${sum.isOff ? 'false' : 'true'}"
                        data-studio-avatar-card="1"
                        data-drag-type="member"
                        data-member="${window.escAttr(canon)}"
                        data-name="${window.escAttr(canon)}"
                        data-gender="${gender}"
                        data-off="${sum.isOff ? '1' : '0'}"
                        data-detail-mode="1"
                        data-status-ok="${sum.status === 'ok' ? '1' : '0'}"
                        data-paint-selected="${sel ? '1' : '0'}"
                        data-top-loc="${topLearned ? topLearned.locId : ''}"
                        data-date="${dStr}"
                        class="w-full cursor-pointer member-btn-container relative"
                        onclick="${sum.isOff ? '' : `window.selectGridMember('${safeNameAttr}')`}"
                        title="${sum.isOff ? '今日例休' : '點擊選取單格點選／拖選排班；拖曳到右側崗位表整行排入'}">
                        <div data-drawer-card-box="1" class="relative w-full pl-2 pr-1.5 py-[2px] transition-colors flex items-center gap-1.5 ${detailBoxCls}">
                            ${isClean
                                ? window.buildCleanAvatarBadgeHtml(prof, {
                                    sizeCls: 'w-6 h-6',
                                    haloInset: '-inset-[2px]',
                                    borderCls: `border-[1.5px] ${sel ? 'border-indigo-600' : 'border-white'}`,
                                    wrapExtra: 'sched-avatar-trigger cursor-pointer',
                                    attrs: `draggable="false" onmousedown="event.stopPropagation()" onclick="event.stopPropagation(); window.openMemberProfilePopup('${safeNameAttr}', '成員資料')" title="點擊進入個人資料"`,
                                    overlayHtml: `<div class="sched-avatar-hover-mask"><svg class="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg></div>`,
                                    badgeHtml: `<span data-smart-person-dot="1" class="${dotCls ? `absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full ${dotCls} border border-white z-20 pointer-events-none` : 'hidden'}"></span>`
                                })
                                : `<div draggable="false" onmousedown="event.stopPropagation()" onclick="event.stopPropagation(); window.openMemberProfilePopup('${safeNameAttr}', '成員資料')" class="sched-avatar-trigger shrink-0 cursor-pointer" title="點擊進入個人資料">
                                    <div class="relative w-6 h-6 rounded-full overflow-hidden border-[1.5px] ${sel ? 'border-indigo-600' : ringCls}">
                                        ${prof.avatar
                                            ? `<img src="${window.escAttr(prof.avatar)}" class="w-full h-full object-cover">`
                                            : `<div class="w-full h-full ${col.bg} flex items-center justify-center text-[9.5px] font-black ${col.text}">${window.esc(canon.slice(0, 1))}</div>`}
                                        <div class="sched-avatar-hover-mask">
                                            <svg class="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>
                                        </div>
                                    </div>
                                    <span data-smart-person-dot="1" class="${dotCls ? `absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full ${dotCls} border border-white z-10 pointer-events-none` : 'hidden'}"></span>
                                </div>`}
                            <div class="min-w-0 flex-1 leading-none">
                                <div class="flex items-center justify-between gap-1 leading-[13px]">
                                    <div class="flex items-center gap-1 min-w-0">
                                        <span class="font-black text-[10.5px] ${sel ? 'text-indigo-900' : 'text-slate-900'} truncate">${window.esc(hasUniqueId ? canon : dispName)}</span>
                                        ${hasUniqueId ? `<span class="text-[8px] font-mono font-bold text-slate-500 shrink-0">${window.esc(prof.id.trim())}</span>` : ''}
                                    </div>
                                    ${affinityPillHtml}
                                </div>
                                <div data-drawer-detail-block="1" class="flex items-center justify-between gap-1 mt-[1.5px] leading-[13px] whitespace-nowrap">
                                    <div class="flex items-center gap-1 min-w-0 overflow-hidden">
                                        <span data-smart-person-shift="1" class="text-[8px] font-mono font-bold text-slate-600 truncate" title="${window.escAttr(sw.label)}">${window.esc(sw.label)}</span>
                                        <span data-smart-person-rest class="inline-flex items-center shrink-0">${restChipHtml}</span>
                                    </div>
                                    <span data-smart-person-status="${window.escAttr(canon)}" class="inline-flex items-center gap-0.5 shrink-0">${statusHtml}</span>
                                </div>
                            </div>
                            <div data-drop-hint="1" class="hidden pointer-events-none absolute inset-0 bg-indigo-600/92 text-white font-black text-[11px] items-center justify-center gap-1"></div>
                        </div>
                    </div>`;
                };

                const filterRowHtml = isDetail ? `
                    <div class="flex items-center justify-between gap-1 pt-0.5">
                        <span data-drawer-complete-badge class="text-[9.5px] font-mono font-black px-1.5 py-[1px] rounded-full ${completedCount === onDutyAll.length && onDutyAll.length > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-indigo-50 text-indigo-700'}">完排 ${completedCount}/${onDutyAll.length}</span>
                        <div class="inline-flex bg-slate-200/75 p-0.5 rounded-lg text-[9.5px] font-black">
                            ${[['all', '全'], ['todo', `待${todoCount}`], ['male', '男'], ['female', '女']].map(([k, lbl]) => `
                                <button type="button" ${k === 'todo' ? 'data-drawer-todo-btn' : ''} onclick="window.SmartSchedUI.setRosterFilter('${k}')"
                                    class="px-1.5 py-0.5 rounded-md transition-colors ${this.rosterFilter === k ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}">${lbl}</button>
                            `).join('')}
                        </div>
                    </div>` : '';

                return `
                <div class="space-y-1 shrink-0 px-1.5 pt-1.5 pb-1.5 border-b border-slate-300/80">
                    <div class="text-[10px] font-black text-slate-500 px-0.5 tracking-wider">排班工具</div>
                    <div class="flex gap-1">
                        ${!isClean ? `
                        <div class="flex-1 cursor-pointer member-btn-container" data-name="SPLITTER" onclick="window.selectGridMember('SPLITTER')">
                            <div data-drawer-card-box="1" class="w-full px-2 py-1 text-[10.5px] font-bold rounded-lg border transition-all flex items-center justify-center ${activeGridMember === 'SPLITTER' ? 'bg-indigo-600 text-white border-indigo-700 shadow-md' : 'bg-[#faf8f3] text-indigo-600 border-indigo-200 hover:border-indigo-400 shadow-2xs'}">
                                ✂️ 拆半格
                            </div>
                        </div>` : ''}
                        <div class="flex-1 cursor-pointer member-btn-container" data-name="ERASER" onclick="window.selectGridMember('ERASER')">
                            <div data-drawer-card-box="1" class="w-full px-2 py-1 text-[10.5px] font-bold rounded-lg border transition-all flex items-center justify-center gap-1 ${activeGridMember === 'ERASER' ? 'bg-pink-500 text-white border-pink-600 shadow-md' : 'bg-[#faf8f3] text-pink-600 border-pink-200 hover:border-pink-400 shadow-2xs'}">
                                <i data-lucide="eraser" class="w-3 h-3"></i><span>橡皮擦</span>
                            </div>
                        </div>
                    </div>
                    <button type="button" data-detail-mode-toggle="1" onclick="window.SmartSchedUI.toggleDetailMode()"
                        class="w-full px-2 py-1 text-[10.5px] font-black rounded-lg border transition-all flex items-center justify-center gap-1 active:scale-95 ${isDetail ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm' : 'bg-[#faf8f3] hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border-slate-300 shadow-2xs'}"
                        title="開關左側人員的班次、休息時間與排班／排休詳情模式">
                        <i data-lucide="clipboard-check" class="w-3 h-3"></i><span>班次詳情</span>
                    </button>
                    ${filterRowHtml}
                </div>
                <div data-drawer-scroll-list="1" class="flex-1 overflow-y-auto scrollbar-hide">
                    <div data-roster-gender-section="male">
                        <div class="flex items-center justify-between px-2 text-[9.5px] font-black text-blue-700 bg-blue-100/80 py-[1.5px] border-b border-sky-200/90">
                            <span>👨 男性成員</span>
                            <span class="font-mono text-[8.5px] text-blue-700">${maleList.length}人</span>
                        </div>
                        <div class="divide-y divide-sky-200/80">
                            ${maleList.length > 0 ? maleList.map(renderDrawerMember).join('') : '<div class="text-[9.5px] text-slate-400 text-center py-1 font-bold">無符合男員</div>'}
                        </div>
                    </div>
                    <div data-roster-gender-section="female" class="border-t border-rose-200/90">
                        <div class="flex items-center justify-between px-2 text-[9.5px] font-black text-rose-700 bg-rose-100/80 py-[1.5px] border-b border-rose-200/90">
                            <span>👩 女性成員</span>
                            <span class="font-mono text-[8.5px] text-rose-700">${femaleList.length}人</span>
                        </div>
                        <div class="divide-y divide-rose-200/80">
                            ${femaleList.length > 0 ? femaleList.map(renderDrawerMember).join('') : '<div class="text-[9.5px] text-slate-400 text-center py-1 font-bold">無符合女員</div>'}
                        </div>
                    </div>
                    ${offList.length > 0 ? `
                    <div data-roster-gender-section="off" class="border-t border-slate-300/80">
                        <div class="flex items-center justify-between px-2 text-[9.5px] font-black text-slate-600 bg-slate-200/75 py-[1.5px] border-b border-slate-300/70">
                            <span>🌙 今日例休</span>
                            <span class="font-mono text-[8.5px]">${offList.length}人</span>
                        </div>
                        <div class="divide-y divide-slate-200">
                            ${offList.map(renderDrawerMember).join('')}
                        </div>
                    </div>` : ''}
                </div>`;
            },

            buildMobileMemberPanelHtml() {
                const isClean = window.currentMapRole === 'clean';
                const roleKey = isClean ? 'clean' : 'cs';
                const dStr = this.getActiveDateStr();
                const isEdit = window.mobileSchedMode === 'edit';
                const isCollapsed = !!window.mobileSchedPanelCollapsed;
                const layoutMode = window.scheduleViewLayout || 'station';
                const showExcelRest = isEdit && layoutMode === 'excel';
                const filter = window.mobileSchedRosterFilter || 'all';
                const hlName = !isEdit ? (window.mobileSchedHighlightMember || '') : '';

                const matrix = window.SmartSched.buildDayStateMatrix(dStr, isClean);
                const health = window.SmartSched.analyzeDayHealth(dStr, isClean);
                const { slots, memberSlots } = matrix;
                const visibleMembers = window.SmartSched.getDutyMembers(isClean);

                const memberMetaList = visibleMembers.map(name => {
                    const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(name) : name;
                    const prof = window.getMemberProfile(canon);
                    const sw = window.getMemberShiftWindowOnDate(canon, dStr, isClean);
                    const stats = window.SchedLearning.getMemberStats(roleKey, canon);
                    const sum = health.memberSummaries?.get(canon) || { isOff: sw.isOff, workMins: 0, restMins: 0, targetRestMins: 0, missingCount: 0, status: sw.isOff ? 'off' : 'missing' };
                    const rowSlots = memberSlots.get(canon) || [];
                    const restRanges = [];
                    let curR = null;
                    slots.forEach((sl, i) => {
                        if ((rowSlots[i] || []).includes('pt_7')) {
                            if (curR && curR.eIdx === i - 1) { curR.eIdx = i; curR.end = sl.end; }
                            else { if (curR) restRanges.push(curR); curR = { start: sl.start, end: sl.end, eIdx: i }; }
                        } else if (curR) { restRanges.push(curR); curR = null; }
                    });
                    if (curR) restRanges.push(curR);
                    return { name, canon, prof, sw, stats, sum, restRanges };
                });

                const onDutyAll = memberMetaList.filter(m => !m.sw.isOff);
                const completedCount = onDutyAll.filter(m => m.sum.status === 'ok').length;
                const todoCount = onDutyAll.length - completedCount;

                const filtered = memberMetaList.filter(item => {
                    if (filter === 'todo' && (item.sw.isOff || item.sum.status === 'ok')) return false;
                    if (filter === 'male' && (item.prof.gender || '女') !== '男') return false;
                    if (filter === 'female' && (item.prof.gender || '女') === '男') return false;
                    return true;
                });

                const maleList = filtered.filter(m => !m.sw.isOff && (m.prof.gender || '女') === '男');
                const femaleList = filtered.filter(m => !m.sw.isOff && (m.prof.gender || '女') !== '男');
                const offList = filtered.filter(m => m.sw.isOff);

                const coffeeSvg = '<svg class="w-3 h-3 shrink-0 opacity-85" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/></svg>';

                const renderMobileRow = ({ name, canon, prof, sw, stats, sum, restRanges }) => {
                    const col = window.getMemberColorClass(canon);
                    const isSelected = isEdit
                        ? (activeGridMember === canon || activeGridMember === name)
                        : (hlName === canon);
                    const safeNameAttr = window.jsAttr(canon);
                    const empId = (prof.id || '').trim();
                    const hasUniqueId = !!empId && empId.toUpperCase() !== canon.trim().toUpperCase();
                    const topLearned = stats.topStations[0];
                    const gender = prof.gender || '女';

                    const workH = parseFloat(((sum.workMins || 0) / 60).toFixed(1));
                    const restH = parseFloat(((sum.restMins || 0) / 60).toFixed(1));
                    const tgtH = parseFloat(((sum.targetRestMins || 0) / 60).toFixed(1));
                    let ringCls = 'border-slate-300', dotCls = 'bg-rose-500', statusHtml = '';
                    if (sum.isOff) {
                        dotCls = '';
                        statusHtml = '<span class="px-1.5 py-0.5 rounded bg-slate-200/90 text-slate-600 text-[9.5px] font-black leading-none">例休</span>';
                    } else if (sum.status === 'ok') {
                        ringCls = 'border-emerald-600/45';
                        dotCls = 'bg-emerald-600/85';
                        statusHtml = `<span class="px-1.5 py-0.5 rounded bg-emerald-100/90 text-emerald-900 text-[9.5px] font-mono font-black leading-none">上${workH}h·休${restH}h✓</span>`;
                    } else if (sum.status === 'conflict') {
                        ringCls = 'border-rose-500';
                        statusHtml = '<span class="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9.5px] font-black leading-none">衝突</span>';
                    } else if (sum.status === 'lack_rest') {
                        const lackH = parseFloat(Math.max(0, tgtH - restH).toFixed(1));
                        ringCls = 'border-amber-400';
                        statusHtml = `<span class="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9.5px] font-mono font-black leading-none">少休${lackH}h</span>`
                            + (isEdit ? `<button type="button" onclick="event.stopPropagation(); window.SmartSched.autoFillMemberRest('${dStr}', '${safeNameAttr}')" class="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9.5px] font-black leading-none active:scale-95">補休</button>` : '');
                    } else if (sum.status === 'over_rest') {
                        const overH = parseFloat(Math.max(0, restH - tgtH).toFixed(1));
                        ringCls = 'border-amber-400';
                        dotCls = 'bg-amber-400';
                        statusHtml = `<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9.5px] font-mono font-black leading-none">多休${overH}h</span>`;
                    } else {
                        ringCls = 'border-rose-300';
                        const restTxt = tgtH > 0 ? `休${restH}/${tgtH}h` : `休${restH}h`;
                        statusHtml = `<span class="px-1.5 py-0.5 rounded bg-rose-100/90 text-rose-700 text-[9.5px] font-mono font-black leading-none">漏${sum.missingCount}·${restTxt}</span>`
                            + (isEdit && sum.isRestLack ? `<button type="button" onclick="event.stopPropagation(); window.SmartSched.autoFillMemberRest('${dStr}', '${safeNameAttr}')" class="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9.5px] font-black leading-none active:scale-95">補休</button>` : '');
                    }

                    const affinityHtml = topLearned
                        ? `<button type="button" onclick="event.stopPropagation(); window.SchedLearning.openModal('${safeNameAttr}')" class="px-1.5 py-0.5 rounded bg-indigo-100/85 text-indigo-700 text-[9.5px] font-black leading-none shrink-0 active:scale-95">🧠${window.esc(getSmartCellShortLabel(topLearned.locId, isClean))}${topLearned.pct}%</button>`
                        : '';

                    const restChipHtml = restRanges.length
                        ? (isEdit
                            ? `<button type="button" onclick="event.stopPropagation(); window.SmartSchedUI.openRestPickerPopover(event, '${dStr}', '${safeNameAttr}')" class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-100/85 text-emerald-900 text-[9.5px] font-mono font-black leading-none shrink-0 active:scale-95">${coffeeSvg}<span>${restRanges.map(r => r.start.slice(0, 5)).join(',')}</span></button>`
                            : `<span class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-100/85 text-emerald-900 text-[9.5px] font-mono font-black leading-none shrink-0">${coffeeSvg}<span>${restRanges.map(r => r.start.slice(0, 5)).join(',')}</span></span>`)
                        : '';

                    const isMaleCard = gender === '男';
                    const rowBg = sum.isOff
                        ? 'bg-slate-50/90 opacity-60'
                        : (isSelected
                            ? 'bg-indigo-100/95 ring-2 ring-inset ring-indigo-500'
                            : (isMaleCard ? 'bg-sky-50/90' : 'bg-rose-50/90'));

                    const rowClick = isEdit
                        ? (sum.isOff ? '' : `window.selectGridMember('${safeNameAttr}'); window.refreshMobileBottomBar();`)
                        : `window.toggleMobileSchedHighlight('${safeNameAttr}');`;

                    const avatarHtml = isClean
                        ? window.buildCleanAvatarBadgeHtml(prof, {
                            sizeCls: 'w-7 h-7',
                            haloInset: '-inset-[2px]',
                            borderCls: `border-[1.5px] ${isSelected ? 'border-indigo-600' : 'border-white'}`,
                            wrapExtra: 'shrink-0 cursor-pointer',
                            attrs: `onclick="event.stopPropagation(); window.openMemberProfilePopup('${safeNameAttr}', '成員資料')"`,
                            badgeHtml: dotCls ? `<span class="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ${dotCls} border border-white z-20 pointer-events-none"></span>` : ''
                        })
                        : `<div onclick="event.stopPropagation(); window.openMemberProfilePopup('${safeNameAttr}', '成員資料')" class="relative shrink-0 cursor-pointer">
                            <div class="w-7 h-7 rounded-full overflow-hidden border-[1.5px] ${isSelected ? 'border-indigo-600' : ringCls}">
                                ${prof.avatar
                                    ? `<img src="${window.escAttr(prof.avatar)}" class="w-full h-full object-cover">`
                                    : `<div class="w-full h-full ${col.bg} flex items-center justify-center text-[10px] font-black ${col.text}">${window.esc(canon.slice(0, 1))}</div>`}
                            </div>
                            ${dotCls ? `<span class="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ${dotCls} border border-white z-10 pointer-events-none"></span>` : ''}
                        </div>`;

                    return `
                    <div data-mobile-member-row="${window.escAttr(canon)}" onclick="${rowClick}" class="w-full px-2.5 py-1.5 flex items-center gap-2 transition-colors active:brightness-95 ${rowBg}">
                        ${avatarHtml}
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center justify-between gap-1.5">
                                <div class="flex items-center gap-1.5 min-w-0">
                                    <span class="font-black text-[12px] ${isSelected ? 'text-indigo-900' : 'text-slate-900'} truncate">${window.esc(canon)}</span>
                                    ${hasUniqueId ? `<span class="text-[10px] font-mono font-bold text-slate-500 shrink-0">${window.esc(empId)}</span>` : ''}
                                </div>
                                ${affinityHtml}
                            </div>
                            <div class="flex items-center justify-between gap-1.5 mt-1">
                                <div class="flex items-center gap-1.5 min-w-0 overflow-hidden">
                                    <span class="text-[10px] font-mono font-bold text-slate-600 truncate">${window.esc(sw.label || '')}</span>
                                    ${restChipHtml}
                                </div>
                                <div class="inline-flex items-center gap-1 shrink-0">${statusHtml}</div>
                            </div>
                        </div>
                    </div>`;
                };

                const headerBarHtml = `
                <div class="shrink-0 px-2 py-1.5 bg-[#f7f5f0] border-b border-[#dfd8ca] flex items-center justify-between gap-1.5 overflow-x-auto scrollbar-hide">
                    <div class="flex items-center gap-1.5 shrink-0">
                        <span class="text-[10px] font-mono font-black px-1.5 py-0.5 rounded-full ${completedCount === onDutyAll.length && onDutyAll.length > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-indigo-50 text-indigo-700'}">完排 ${completedCount}/${onDutyAll.length}</span>
                        <div class="inline-flex bg-slate-200/80 p-0.5 rounded-lg text-[10px] font-black">
                            ${[['all', '全'], ['todo', `待${todoCount}`], ['male', '男'], ['female', '女']].map(([k, lbl]) => `
                                <button type="button" onclick="window.setMobileSchedRosterFilter('${k}')" class="px-1.5 py-0.5 rounded-md ${filter === k ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600'}">${lbl}</button>
                            `).join('')}
                        </div>
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                        ${isEdit ? `
                            <button type="button" onclick="window.selectGridMember('ERASER'); window.refreshMobileBottomBar();" class="px-2 py-1 rounded-lg border text-[10px] font-black active:scale-95 ${activeGridMember === 'ERASER' ? 'bg-pink-500 text-white border-pink-600' : 'bg-white text-pink-600 border-pink-200'}">橡皮擦</button>
                            ${!isClean ? `<button type="button" onclick="window.selectGridMember('SPLITTER'); window.refreshMobileBottomBar();" class="px-2 py-1 rounded-lg border text-[10px] font-black active:scale-95 ${activeGridMember === 'SPLITTER' ? 'bg-indigo-600 text-white border-indigo-700' : 'bg-white text-indigo-700 border-indigo-200'}">拆半格</button>` : ''}
                            ${showExcelRest ? `<button type="button" onclick="window.toggleExcelRestBrush(); window.refreshMobileBottomBar();" class="px-2 py-1 rounded-lg border text-[10px] font-black inline-flex items-center gap-0.5 active:scale-95 ${window.excelRestBrushActive ? 'bg-emerald-600 text-white border-emerald-700' : 'bg-[#cbead6] text-[#14532d] border-[#82c59a]'}">${coffeeSvg}<span>抹休息</span></button>` : ''}
                            <button type="button" onclick="window.saveGridSchedule()" class="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-black shadow-xs active:scale-95">儲存</button>
                        ` : (hlName ? `<button type="button" onclick="window.toggleMobileSchedHighlight('')" class="px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-black active:scale-95">清除高亮</button>` : '')}
                        <button type="button" onclick="window.toggleMobileSchedPanelCollapse()" class="px-1.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-600 text-[10px] font-black active:scale-95" title="${isCollapsed ? '展開人員詳情' : '收合人員詳情'}">
                            ${isCollapsed ? '展開' : '收合'}
                        </button>
                    </div>
                </div>`;

                if (isCollapsed) {
                    return headerBarHtml;
                }

                return `
                ${headerBarHtml}
                <div data-mobile-panel-scroll="1" class="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[#faf8f4]">
                    ${maleList.length > 0 ? `
                    <div>
                        <div class="sticky top-0 z-10 flex items-center justify-between px-2.5 py-0.5 text-[10px] font-black text-blue-700 bg-blue-100/95 border-b border-sky-200">
                            <span>男性成員</span>
                            <span class="font-mono text-[9.5px]">${maleList.length}人</span>
                        </div>
                        <div class="divide-y divide-sky-200/80">${maleList.map(renderMobileRow).join('')}</div>
                    </div>` : ''}
                    ${femaleList.length > 0 ? `
                    <div class="border-t border-rose-200/90">
                        <div class="sticky top-0 z-10 flex items-center justify-between px-2.5 py-0.5 text-[10px] font-black text-rose-700 bg-rose-100/95 border-b border-rose-200">
                            <span>女性成員</span>
                            <span class="font-mono text-[9.5px]">${femaleList.length}人</span>
                        </div>
                        <div class="divide-y divide-rose-200/80">${femaleList.map(renderMobileRow).join('')}</div>
                    </div>` : ''}
                    ${offList.length > 0 ? `
                    <div class="border-t border-slate-300/80">
                        <div class="sticky top-0 z-10 flex items-center justify-between px-2.5 py-0.5 text-[10px] font-black text-slate-600 bg-slate-200/90 border-b border-slate-300">
                            <span>今日例休</span>
                            <span class="font-mono text-[9.5px]">${offList.length}人</span>
                        </div>
                        <div class="divide-y divide-slate-200">${offList.map(renderMobileRow).join('')}</div>
                    </div>` : ''}
                    ${(maleList.length + femaleList.length + offList.length) === 0 ? '<div class="py-6 text-center text-xs font-bold text-slate-400">無符合條件的人員</div>' : ''}
                </div>`;
            },

            buildCardsWorkbenchHtml() {
                const isClean = window.currentMapRole === 'clean';
                const dStr = this.getActiveDateStr();
                const matrix = window.SmartSched.buildDayStateMatrix(dStr, isClean);
                const health = window.SmartSched.analyzeDayHealth(dStr, isClean);
                const { slots, memberSlots, stationCounts } = matrix;
                const workLocs = getSmartStationOrder(isClean).filter(l => l !== 'pt_7');
                const curScope = this.dragScope || 'full';
                const eveCutCard = isClean ? 1140 : 1170;
                const isSubScopeCard = ['morning', 'afternoon', 'evening'].includes(curScope);

                const gapsByLoc = {};
                health.issues.forEach(iss => {
                    if (iss.type === 'gap') {
                        if (!gapsByLoc[iss.locId]) gapsByLoc[iss.locId] = [];
                        gapsByLoc[iss.locId].push(iss);
                    }
                });

                const getReqMin = (locId, sl) => window.SmartSched.getStationSlotQuota(locId, smartToMins(sl.start), smartToMins(sl.end), isClean).min;

                const timeTicks = isClean
                    ? ['06:30', '10:00', '13:00', '15:00', '19:00', '22:00']
                    : ['07:00', '10:00', '13:00', '15:00', '19:30', '22:00'];

                const stationCardsHtml = workLocs.map(locId => {
                    const meta = SMART_STATION_META[locId] || {};
                    const stLabel = getSmartStationLabel(locId, isClean);
                    const locGaps = gapsByLoc[locId] || [];
                    const isStandby = (isClean && locId === 'pt_6') || (!isClean && locId === 'pt_1');
                    const reqLabel = isStandby
                        ? '備援待命'
                        : (isClean
                            ? (locId === 'pt_4' ? '早3 / 平時2-3人' : (locId === 'pt_3' ? '06:30-19:00 固定1人' : (locId === 'pt_8' ? '06:30-20:00 固定1人' : '固定 1 人')))
                            : ((locId === 'pt_2' || locId === 'pt_6') ? '19:30起 固定1人' : '07-19:30 固定1人'));

                    const byPerson = new Map();
                    slots.forEach((sl, idx) => {
                        (stationCounts[locId]?.[idx] || []).forEach(canon => {
                            if (!byPerson.has(canon)) byPerson.set(canon, []);
                            const arr = byPerson.get(canon);
                            const last = arr[arr.length - 1];
                            if (last && last.eIdx === idx - 1) { last.eIdx = idx; last.end = sl.end; }
                            else arr.push({ sIdx: idx, eIdx: idx, start: sl.start, end: sl.end });
                        });
                    });

                    let reqSlotCnt = 0, metSlotCnt = 0;
                    const barSegsHtml = slots.map((sl, idx) => {
                        const sM = smartToMins(sl.start), eM = smartToMins(sl.end);
                        const inScCard = curScope === 'morning' ? eM <= 780 : (curScope === 'afternoon' ? (sM >= 780 && eM <= eveCutCard) : (curScope === 'evening' ? sM >= eveCutCard : true));
                        const cardMaskCls = (isSubScopeCard && !inScCard) ? 'smart-col-masked' : '';
                        const req = getReqMin(locId, sl);
                        const names = stationCounts[locId]?.[idx] || [];
                        const cnt = names.length;
                        const isMajorEdge = sl.start === '13:00' || sl.start === '15:00' || sl.start === (isClean ? '19:00' : '19:30');
                        const edgeCls = isMajorEdge ? 'border-l-2 border-l-sky-600' : '';
                        if (isStandby) {
                            return `<div class="flex-1 ${cnt > 0 ? 'bg-amber-300/90' : 'bg-slate-200/70'} border-r border-white/50 ${edgeCls} ${cardMaskCls}" title="${sl.start}–${sl.end} 備援 ${cnt} 人"></div>`;
                        }
                        if (req === 0) {
                            return `<div class="flex-1 bg-slate-200/70 border-r border-white/50 ${edgeCls} ${cardMaskCls}" title="${sl.start}–${sl.end} 非必守時段"></div>`;
                        }
                        reqSlotCnt++;
                        if (cnt < req) {
                            return `<button type="button" data-radar-gap="1" data-loc="${locId}" data-slot-idx="${idx}"
                                onclick="event.stopPropagation(); window.SmartSchedUI.openRadarGapPopover(event, '${dStr}', '${locId}', ${idx})"
                                class="flex-1 bg-rose-400 hover:bg-rose-600 border-r border-white/50 ${edgeCls} ${cardMaskCls} cursor-pointer transition-colors"
                                title="⚠️ ${window.escAttr(stLabel)} ${sl.start}–${sl.end} 缺 ${req - cnt} 人｜點擊立即補位"></button>`;
                        }
                        metSlotCnt++;
                        return `<div class="flex-1 ${cnt > req ? 'bg-sky-400' : 'bg-emerald-500'} border-r border-white/50 ${edgeCls} ${cardMaskCls}" title="✓ ${window.escAttr(stLabel)} ${sl.start}–${sl.end}（${cnt}人）：${window.escAttr(names.join('、'))}"></div>`;
                    }).join('');
                    const covPct = reqSlotCnt > 0 ? Math.round((metSlotCnt / reqSlotCnt) * 100) : 100;

                    const staffRowsHtml = [];
                    byPerson.forEach((ranges, canon) => {
                        const prof = window.getMemberProfile(canon);
                        const col = window.getMemberColorClass(canon);
                        const safeName = window.jsAttr(canon);
                        const dispName = window.getScheduleDisplayLabel ? window.getScheduleDisplayLabel(canon) : canon;
                        const sum = health.memberSummaries?.get(canon);
                        const rowSlots = memberSlots.get(canon) || [];
                        const restRanges = [];
                        let curR = null;
                        slots.forEach((sl, i) => {
                            if ((rowSlots[i] || []).includes('pt_7')) {
                                if (curR && curR.eIdx === i - 1) { curR.eIdx = i; curR.end = sl.end; }
                                else { if (curR) restRanges.push(curR); curR = { start: sl.start, end: sl.end, eIdx: i }; }
                            } else if (curR) { restRanges.push(curR); curR = null; }
                        });
                        if (curR) restRanges.push(curR);

                        const spanText = ranges.map(r => `${r.start}–${r.end}`).join(' / ');
                        const firstRg = ranges[0];
                        const restSvgIcon = '<svg class="w-2.5 h-2.5 shrink-0 opacity-80" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/></svg>';
                        const restPillHtml = restRanges.length
                            ? `<button type="button" onclick="event.stopPropagation(); window.SmartSchedUI.openRestPickerPopover(event, '${dStr}', '${safeName}')"
                                class="inline-flex items-center gap-0.5 px-1 py-[0.5px] rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-700/20 text-[9px] font-mono font-black transition-colors shrink-0"
                                title="點擊調整休息時段">${restSvgIcon}<span>${restRanges.map(r => `${r.start}-${r.end}`).join('、')}</span></button>`
                            : (sum && sum.isRestLack
                                ? `<button type="button" onclick="event.stopPropagation(); window.SmartSchedUI.openRestPickerPopover(event, '${dStr}', '${safeName}')"
                                    class="px-1 py-[0.5px] rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 text-[9px] font-black transition-colors shrink-0">缺休${parseFloat(((sum.targetRestMins - sum.restMins) / 60).toFixed(1))}h</button>`
                                : '');

                        staffRowsHtml.push(`
                        <div draggable="true" data-drag-type="member" data-member="${window.escAttr(canon)}" data-gender="${prof.gender || '女'}" data-from-loc="${locId}"
                            class="studio-drag-token flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg bg-slate-50/90 hover:bg-indigo-50/60 border border-slate-200/90">
                            <div class="flex items-center gap-1.5 min-w-0 flex-1">
                                ${isClean
                                    ? window.buildCleanAvatarBadgeHtml(prof, {
                                        sizeCls: 'w-5 h-5',
                                        haloInset: '-inset-[1.5px]',
                                        borderCls: 'border border-white',
                                        wrapExtra: 'sched-avatar-trigger cursor-pointer',
                                        attrs: `draggable="false" onmousedown="event.stopPropagation()" onclick="event.stopPropagation(); window.openMemberProfilePopup('${safeName}', '成員資料')" title="點擊進入個人資料"`
                                    })
                                    : (prof.avatar
                                        ? `<img src="${window.escAttr(prof.avatar)}" draggable="false" onmousedown="event.stopPropagation()" onclick="event.stopPropagation(); window.openMemberProfilePopup('${safeName}', '成員資料')" title="點擊進入個人資料" class="sched-avatar-trigger w-5 h-5 rounded-full object-cover border border-slate-300 shrink-0 cursor-pointer">`
                                        : `<div draggable="false" onmousedown="event.stopPropagation()" onclick="event.stopPropagation(); window.openMemberProfilePopup('${safeName}', '成員資料')" title="點擊進入個人資料" class="sched-avatar-trigger w-5 h-5 rounded-full ${col.bg} ${col.border} border flex items-center justify-center text-[9.5px] font-black ${col.text} shrink-0 cursor-pointer">${window.esc(canon.slice(0, 1))}</div>`)}
                                <div class="min-w-0 flex-1 flex items-center gap-1 flex-wrap">
                                    <span class="font-black text-[11px] text-slate-900 truncate">${window.esc(dispName)}</span>
                                    <button type="button" onclick="event.stopPropagation(); window.SmartSchedUI.openQuickPopover(event, '${dStr}', '${safeName}', ${firstRg.sIdx}, ${firstRg.eIdx})"
                                        class="text-[9px] font-mono font-bold px-1 py-[0.5px] rounded bg-white hover:bg-indigo-100 text-slate-700 border border-slate-200 transition-colors"
                                        title="點擊微調時段或與同事互換">${spanText}</button>
                                    ${restPillHtml}
                                </div>
                            </div>
                            <button type="button" onclick="event.stopPropagation(); window.SmartSched.removeMemberFromStation('${dStr}', '${safeName}', '${locId}')"
                                class="p-0.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0" title="從此崗位移出">
                                <i data-lucide="x" class="w-3 h-3"></i>
                            </button>
                        </div>`);
                    });

                    const gapQuickChips = locGaps.slice(0, 3).map(g => `
                        <button type="button" onclick="event.stopPropagation(); window.SmartSchedUI.openGapCandidatePopover(event, '${dStr}', '${locId}', ${g.sIdx}, ${g.eIdx})"
                            class="smart-gap-chip px-1.5 py-0.5 rounded-lg border border-dashed text-rose-700 text-[9.5px] font-black inline-flex items-center gap-0.5 hover:bg-rose-100 active:scale-95">
                            <i data-lucide="plus-circle" class="w-2.5 h-2.5"></i><span>缺${g.deficit}人 ${g.detail}</span>
                        </button>`).join('');

                    const genderLimitTag = isClean
                        ? (locId === 'pt_8' ? '<span class="text-[9px] font-black px-1 py-[0.5px] rounded bg-blue-50 text-blue-700 border border-blue-200">限男</span>'
                            : ((locId === 'pt_9' || locId === 'pt_1') ? '<span class="text-[9px] font-black px-1 py-[0.5px] rounded bg-pink-50 text-pink-700 border border-pink-200">限女</span>' : ''))
                        : '';

                    return `
                    <div data-studio-station-card="1" data-drop-station="${locId}" data-date="${dStr}"
                        class="studio-station-card bg-white rounded-xl border ${locGaps.length > 0 ? 'border-rose-300' : 'border-slate-200/95'} shadow-2xs p-2 flex flex-col sm:flex-row sm:items-stretch gap-2">
                        <div class="w-full sm:w-[265px] md:w-[290px] shrink-0 flex flex-col justify-between gap-1.5">
                            <div class="flex items-center justify-between gap-1.5 flex-wrap">
                                <div class="flex items-center gap-1 min-w-0">
                                    <span class="w-2.5 h-2.5 rounded-sm shrink-0 shadow-2xs" style="background:${meta.dot || '#64748b'};"></span>
                                    <h4 class="font-black text-[12.5px] text-slate-900 truncate">${window.esc(stLabel)}</h4>
                                    <span class="text-[9px] font-bold text-slate-500 bg-slate-100 px-1 py-[0.5px] rounded shrink-0">${reqLabel}</span>
                                    ${genderLimitTag}
                                </div>
                                <div class="flex items-center gap-1 shrink-0">
                                    ${isStandby
                                        ? `<span class="text-[9.5px] font-mono font-black px-1.5 py-[1px] rounded-full bg-amber-50 text-amber-800 border border-amber-200">${byPerson.size}人</span>`
                                        : (locGaps.length > 0
                                            ? `<span class="text-[9.5px] font-black px-1.5 py-[1px] rounded-full bg-rose-100 text-rose-700 border border-rose-300">缺${locGaps.length}段 (${covPct}%)</span>`
                                            : '<span class="text-[9.5px] font-black px-1.5 py-[1px] rounded-full bg-emerald-50 text-emerald-800 border border-emerald-700/20">✓ 夠人</span>')}
                                </div>
                            </div>
                            <div>
                                <div class="flex h-2 w-full rounded-md overflow-hidden border border-slate-200 bg-slate-100">${barSegsHtml}</div>
                                <div class="flex justify-between text-[8.5px] font-mono font-bold text-slate-400 mt-0.5 px-0.5">
                                    ${timeTicks.map(t => `<span>${t}</span>`).join('')}
                                </div>
                            </div>
                            ${gapQuickChips ? `<div class="flex flex-wrap gap-1">${gapQuickChips}</div>` : ''}
                            <div class="pt-1 border-t border-slate-100 flex items-center justify-between gap-1 text-[9.5px] font-black">
                                <span class="text-slate-400 shrink-0">拖入：</span>
                                <div class="flex items-center gap-1 flex-wrap justify-end">
                                    ${[['full', '整班'], ['morning', '早段'], ['afternoon', '午段'], ['evening', '晚段']].map(([sc, lbl]) => `
                                        <div data-drop-station="${locId}" data-drop-scope="${sc}" data-date="${dStr}"
                                            class="studio-subdrop-pill px-1.5 py-[1px] rounded-md border border-slate-200 bg-slate-50 text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
                                            title="把人員拖放到「${lbl}」，只排入該時段！">${lbl}</div>
                                    `).join('')}
                                </div>
                            </div>
                        </div>
                        <div class="flex-1 min-w-0 sm:border-l sm:border-slate-100 sm:pl-2.5 flex flex-col justify-center">
                            ${staffRowsHtml.length
                                ? `<div class="grid grid-cols-1 lg:grid-cols-2 gap-1">${staffRowsHtml.join('')}</div>`
                                : `<div class="h-full min-h-[42px] rounded-lg border border-dashed border-slate-200 bg-slate-50/60 flex items-center justify-center text-[10px] font-bold text-slate-400 px-2 text-center">
                                    拖入左側人員立即排入
                                  </div>`}
                        </div>
                    </div>`;
                }).join('');

                return `
                <div class="flex-1 min-h-0 overflow-y-auto p-2 grid grid-cols-1 2xl:grid-cols-2 gap-1.5 content-start pb-10">
                    ${stationCardsHtml}
                </div>`;
            },




            _restPickerDurMins: 60,

            setRestPickerDuration(durMins, dStr, canon) {
                this._restPickerDurMins = durMins === 30 ? 30 : 60;
                const oldPop = document.getElementById('smartQuickPopover');
                const rect = oldPop ? oldPop.getBoundingClientRect() : null;
                const fakeEv = rect ? { clientX: rect.left + rect.width / 2, clientY: rect.top } : null;
                this.openRestPickerPopover(fakeEv, dStr, canon);
            },

            openRestPickerPopover(e, dStr, canon) {
                if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
                this.closePopover();
                const isClean = window.currentMapRole === 'clean';
                if (!_smartCanEdit(isClean ? 'clean' : 'cs')) {
                    return window.showToast?.('🔒 此功能未開放權限', true);
                }
                if (_smartIsFixedBlocked(canon, isClean)) {
                    return window.showToast?.(`🔒 固定保護人員「${canon}」休息時段僅限管理員修改`, true);
                }
                this._popoverState = { openedAt: Date.now() };
                const durMins = this._restPickerDurMins === 30 ? 30 : 60;
                const matrix = window.SmartSched.buildDayStateMatrix(dStr, isClean);
                const sw = window.getMemberShiftWindowOnDate(canon, dStr, isClean);
                const targetRest = window.SmartSched.getMemberTargetRestMins(canon, dStr, sw.intervals, isClean);
                const row = matrix.memberSlots.get(canon) || [];
                const slots = matrix.slots;
                let curRestMins = 0;
                slots.forEach((sl, i) => { if ((row[i] || []).includes('pt_7')) curRestMins += (smartToMins(sl.end) - smartToMins(sl.start)); });

                const safeName = window.jsAttr(canon);
                const baseHours = isClean
                    ? ['08:00', '09:00', '10:00', '11:00', '12:00', '15:00', '16:00', '17:00', '18:00']
                    : ['07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '15:00', '16:00', '17:00', '18:00'];
                const legalTimes = durMins === 30
                    ? baseHours.flatMap(h => [h, `${h.slice(0, 2)}:30`])
                    : baseHours;
                const hourBtnsHtml = legalTimes.map(hStr => {
                    const hM = smartToMins(hStr);
                    const inShift = !sw.isOff && sw.intervals.some(([a, b]) => hM >= a && (hM + durMins) <= b);
                    let cntHere = 0;
                    let matchedSlots = 0;
                    let selfRestSlots = 0;
                    slots.forEach((sl, i) => {
                        const sm = smartToMins(sl.start);
                        if (sm >= hM && sm < hM + durMins) {
                            matchedSlots++;
                            const names = matrix.stationCounts['pt_7']?.[i] || [];
                            cntHere = Math.max(cntHere, names.length);
                            if (names.includes(canon)) selfRestSlots++;
                        }
                    });
                    const isSelfRest = matchedSlots > 0 && selfRestSlots === matchedSlots;
                    return `
                    <button type="button" ${inShift ? `onclick="window.SmartSched.moveMemberRestToHour('${dStr}', '${safeName}', '${hStr}', ${durMins})"` : 'disabled'}
                        class="px-2 py-1.5 rounded-xl border text-left flex flex-col items-center justify-center transition-all ${!inShift ? 'opacity-30 cursor-not-allowed bg-slate-100 border-slate-200 text-slate-400' : (isSelfRest ? 'bg-emerald-500 text-white border-emerald-600 shadow-sm font-black' : 'bg-slate-50 hover:bg-emerald-50 border-slate-200 hover:border-emerald-300 text-slate-800 active:scale-95')}">
                        <span class="font-mono text-xs font-black">${hStr}</span>
                        <span class="text-[9.5px] font-bold ${isSelfRest ? 'text-emerald-100' : 'text-slate-500'}">${isSelfRest ? '已排休(點取消)' : `已有${cntHere}人`}</span>
                    </button>`;
                }).join('');

                const pop = document.createElement('div');
                pop.id = 'smartQuickPopover';
                pop.className = 'fixed z-[10070] w-[320px] max-w-[94vw] bg-white rounded-2xl p-3 border border-emerald-200 smart-popover-shadow animate-pop-in select-none';
                pop.onclick = (ev) => ev.stopPropagation();
                pop.innerHTML = `
                    <div class="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                        <div>
                            <div class="text-xs font-black text-slate-900">☕ 調整休息：${window.esc(canon)}</div>
                            <div class="text-[10.5px] font-mono font-bold text-slate-500">已休 ${parseFloat((curRestMins / 60).toFixed(1))}h ／ 應休 ${parseFloat((targetRest / 60).toFixed(1))}h</div>
                        </div>
                        <button type="button" onclick="window.SmartSchedUI.closePopover()" class="p-1 text-slate-400 hover:text-slate-700 rounded-lg">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </div>
                    <div class="flex items-center gap-1.5 mb-2">
                        <button type="button" onclick="window.SmartSched.autoFillMemberRest('${dStr}', '${safeName}'); window.SmartSchedUI.closePopover();"
                            class="flex-1 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black active:scale-[0.98] transition-all">
                            ✨ AI 自動錯峰排足休息
                        </button>
                        <div class="inline-flex bg-slate-100 p-0.5 rounded-xl border border-slate-200 shrink-0 text-[10.5px] font-black">
                            <button type="button" onclick="window.SmartSchedUI.setRestPickerDuration(60, '${dStr}', '${safeName}')" class="px-2 py-1 rounded-lg transition-all ${durMins === 60 ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'}">60分</button>
                            <button type="button" onclick="window.SmartSchedUI.setRestPickerDuration(30, '${dStr}', '${safeName}')" class="px-2 py-1 rounded-lg transition-all ${durMins === 30 ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'}">30分</button>
                        </div>
                    </div>
                    <div class="grid ${durMins === 30 ? 'grid-cols-4 max-h-[240px] overflow-y-auto pr-0.5' : 'grid-cols-3'} gap-1.5">${hourBtnsHtml}</div>`;
                document.body.appendChild(pop);
                if (window.lucide) lucide.createIcons({ root: pop });

                const cx = (e && e.clientX) ? e.clientX : window.innerWidth / 2;
                const cy = (e && e.clientY) ? e.clientY : window.innerHeight / 2;
                const pRect = pop.getBoundingClientRect();
                pop.style.left = `${Math.round(Math.max(8, Math.min(window.innerWidth - pRect.width - 8, cx - pRect.width / 2)))}px`;
                pop.style.top = `${Math.round((cy + pRect.height + 16 < window.innerHeight) ? cy + 12 : Math.max(8, cy - pRect.height - 12))}px`;
            },


            _lastPreviewKey: '',

            clearLiveDragPreview(container) {
                this._lastPreviewKey = '';
                const root = container || document.getElementById('schedMainWorkspace') || document.getElementById('smartSchedRootContainer');
                if (!root) return;
                const hud = root.querySelector('#smartLivePreviewHud') || document.getElementById('smartLivePreviewHud');
                if (hud) {
                    hud.classList.add('hidden');
                    hud.textContent = '';
                }
                root.querySelectorAll('.smart-preview-cell-work, .smart-preview-cell-filled, .smart-preview-cell-rest').forEach(el => {
                    el.classList.remove('smart-preview-cell-work', 'smart-preview-cell-filled', 'smart-preview-cell-rest');
                });
                root.querySelectorAll('.smart-preview-moving-out').forEach(el => {
                    el.classList.remove('smart-preview-moving-out');
                });
                root.querySelectorAll('[data-preview-temp="1"]').forEach(el => el.remove());
                root.querySelectorAll('[data-smart-subline="1"][data-preview-injected="1"]').forEach(el => {
                    if (el.dataset.origClass !== undefined) {
                        el.className = el.dataset.origClass;
                        delete el.dataset.origClass;
                    }
                    el.textContent = '';
                    delete el.dataset.previewInjected;
                });
            },

            renderLiveDragPreview(container, preview, key, targetDateStr = '') {
                const root = container || document.getElementById('schedMainWorkspace') || document.getElementById('smartSchedRootContainer');
                if (!root) return;
                if (key && this._lastPreviewKey === key) return;
                this.clearLiveDragPreview(root);
                this._lastPreviewKey = key || '';
                if (!preview) return;

                const hud = root.querySelector('#smartLivePreviewHud') || document.getElementById('smartLivePreviewHud');
                if (hud) {
                    hud.classList.remove('hidden', 'bg-indigo-700', 'border-indigo-300', 'bg-emerald-700', 'border-emerald-300', 'bg-rose-600', 'border-rose-300', 'bg-amber-600', 'border-amber-300', 'text-white');
                    if (!preview.allowed) {
                        hud.classList.add('bg-rose-600', 'border-rose-300', 'text-white');
                        hud.textContent = preview.reason || '⛔ 無法排入此崗位';
                    } else if (preview.isSwap) {
                        hud.classList.add('bg-amber-600', 'border-amber-300', 'text-white');
                        hud.textContent = preview.summaryText || '⇄ 放手互換排班';
                    } else if (preview.targetLocId === 'pt_7' || preview.targetLocId === 'AUTO_REST') {
                        hud.classList.add('bg-emerald-700', 'border-emerald-300', 'text-white');
                        hud.textContent = preview.summaryText || '☕ 放手預覽：排入休息';
                    } else {
                        hud.classList.add('bg-indigo-700', 'border-indigo-300', 'text-white');
                        hud.textContent = preview.summaryText || '✨ 放手預覽';
                    }
                }

                if (!preview.allowed || preview.isSwap) return;

                const disp = window.getScheduleDisplayLabel ? window.getScheduleDisplayLabel(preview.member) : preview.member;
                const escId = (id) => (window.CSS && typeof window.CSS.escape === 'function') ? window.CSS.escape(id) : String(id).replace(/["\\]/g, '\\$&');
                const dateSel = targetDateStr ? `[data-date="${escId(targetDateStr)}"]` : '';
                const rowCellsCache = new Map();
                const findCellsCovering = (locId, slotIdx) => {
                    let cachedCells = rowCellsCache.get(locId);
                    if (cachedCells === undefined) {
                        const rowEl = root.querySelector(`tr[data-matrix-row="1"]${dateSel}[data-drop-station="${escId(locId)}"]`)
                            || root.querySelector(`tr[data-matrix-row="1"][data-drop-station="${escId(locId)}"]`);
                        cachedCells = rowEl
                            ? Array.from(rowEl.querySelectorAll('[data-matrix-cell="1"]')).map(cell => {
                                const s = Number(cell.dataset.slotIdx);
                                const e = Number(cell.dataset.slotEndIdx ?? s);
                                return { cell, s, e };
                            })
                            : [];
                        rowCellsCache.set(locId, cachedCells);
                    }
                    const matched = [];
                    for (let i = 0; i < cachedCells.length; i++) {
                        const it = cachedCells[i];
                        if (!Number.isNaN(it.s) && slotIdx >= it.s && slotIdx <= it.e) matched.push(it.cell);
                    }
                    return matched;
                };

                const injectGhostIntoCell = (cell, kind, labelText) => {
                    if (cell.querySelector('[data-preview-injected="1"], [data-preview-temp="1"]')) return;
                    const alreadyInCell = Array.from(cell.querySelectorAll('[data-smart-subline="1"][data-empty="0"]'))
                        .some(el => el.dataset.member === preview.member && !el.classList.contains('smart-preview-moving-out'));
                    if (alreadyInCell) return;

                    const ghostBg = kind === 'rest'
                        ? 'bg-emerald-200/95 text-emerald-950 ring-1 ring-inset ring-emerald-600'
                        : (kind === 'filled'
                            ? 'bg-emerald-100/95 text-emerald-900 ring-1 ring-inset ring-emerald-500'
                            : 'bg-indigo-100/95 text-indigo-900 ring-1 ring-inset ring-indigo-500');
                    const sTxt = String(labelText || '').trim();
                    let ghostSize = 'text-[10.5px] font-black';
                    if (/^[A-Za-z0-9\-_]+$/.test(sTxt)) ghostSize = sTxt.length >= 7 ? 'text-[9px] font-mono font-black tracking-tighter' : 'text-[10px] font-mono font-black tracking-tighter';
                    else if (sTxt.length >= 4) ghostSize = 'text-[9px] font-black tracking-tighter';

                    const emptyLine = cell.querySelector('[data-smart-subline="1"][data-empty="1"]:not([data-preview-injected="1"])');
                    if (emptyLine) {
                        emptyLine.dataset.origClass = emptyLine.className;
                        emptyLine.dataset.previewInjected = '1';
                        const keepBorder = emptyLine.classList.contains('border-b') ? 'border-b border-dashed border-indigo-300' : '';
                        emptyLine.className = `smart-drag-preview-line block w-full h-[22px] min-h-[22px] leading-[22px] text-center ${keepBorder} ${ghostBg} ${ghostSize} truncate px-0.5 select-none`;
                        emptyLine.textContent = labelText;
                    } else {
                        const wrap = cell.querySelector('.grid-input-display') || cell.querySelector('div') || cell;
                        const temp = document.createElement('div');
                        temp.dataset.previewTemp = '1';
                        temp.className = `smart-drag-preview-line block w-full h-[22px] min-h-[22px] leading-[22px] text-center border-t border-dashed border-indigo-300 ${ghostBg} ${ghostSize} truncate px-0.5 select-none`;
                        temp.textContent = labelText;
                        wrap.appendChild(temp);
                    }
                };

                const seenClear = new Set();
                (preview.clearSlots || []).forEach(item => {
                    findCellsCovering(item.locId, item.idx).forEach(cell => {
                        if (seenClear.has(cell)) return;
                        seenClear.add(cell);
                        cell.querySelectorAll('[data-smart-subline="1"][data-empty="0"]').forEach(line => {
                            if (line.dataset.member === preview.member) {
                                line.classList.add('smart-preview-moving-out');
                            }
                        });
                    });
                });

                const workCellMap = new Map();
                (preview.workSlots || []).forEach(item => {
                    findCellsCovering(item.locId, item.idx).forEach(cell => {
                        const prevFill = workCellMap.get(cell) || false;
                        workCellMap.set(cell, prevFill || !!item.willFulfillGap);
                    });
                });
                workCellMap.forEach((willFulfillGap, cell) => {
                    cell.classList.add(willFulfillGap ? 'smart-preview-cell-filled' : 'smart-preview-cell-work');
                    injectGhostIntoCell(cell, willFulfillGap ? 'filled' : 'work', `${disp}`);
                });

                const seenRest = new Set();
                (preview.restSlots || []).forEach(item => {
                    findCellsCovering('pt_7', item.idx).forEach(cell => {
                        if (seenRest.has(cell)) return;
                        seenRest.add(cell);
                        cell.classList.add('smart-preview-cell-rest');
                        injectGhostIntoCell(cell, 'rest', `${disp}`);
                    });
                });
            },

            bindTimelineInteractions(container) {
                if (!container || container._studioBound) return;
                container._studioBound = true;

                const setDrawerOpenDuringDrag = (shouldOpen) => {
                    const drawer = document.getElementById('schedLeftDrawer');
                    if (!drawer || drawer.dataset.pinned) return;
                    window.SmartSchedUI.setLeftDrawerOpen(shouldOpen, { force: !shouldOpen });
                };

                const gridAreaEl = document.getElementById('scheduleGridScrollArea');
                if (gridAreaEl && !gridAreaEl._drawerDismissBound) {
                    gridAreaEl._drawerDismissBound = true;
                    gridAreaEl.addEventListener('mousedown', () => {
                        const drawer = document.getElementById('schedLeftDrawer');
                        if (drawer && drawer.classList.contains('translate-x-0') && !drawer.dataset.pinned && !window.SmartSchedUI.hasOpenDrawerOverlay() && !window.SmartSchedUI._studioDrag) {
                            window.SmartSchedUI._drawerHoldUntil = 0;
                            window.SmartSchedUI.setLeftDrawerOpen(false);
                        }
                    });
                    gridAreaEl.addEventListener('wheel', (e) => {
                        if (e.ctrlKey || e.metaKey || !e.shiftKey) return;
                        const hScroller = e.target.closest?.('.overflow-x-auto');
                        if (!hScroller || hScroller.scrollWidth <= hScroller.clientWidth + 2) return;
                        const rawDelta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
                        if (rawDelta !== 0) {
                            e.preventDefault();
                            hScroller.scrollLeft += rawDelta * 1.45;
                        }
                    }, { passive: false });
                }

                const clearVisualDragStates = () => {
                    container.querySelectorAll('.is-dragging').forEach(el => el.classList.remove('is-dragging'));
                    container.querySelectorAll('.studio-drop-hover').forEach(el => el.classList.remove('studio-drop-hover'));
                    container.querySelectorAll('.studio-drop-swap').forEach(el => el.classList.remove('studio-drop-swap'));
                    container.querySelectorAll('.studio-drop-rest-hover').forEach(el => el.classList.remove('studio-drop-rest-hover'));
                    container.querySelectorAll('.studio-drop-denied').forEach(el => el.classList.remove('studio-drop-denied'));
                    container.querySelectorAll('.studio-recommended').forEach(el => el.classList.remove('studio-recommended'));
                    container.querySelectorAll('[data-drop-hint="1"]').forEach(el => {
                        el.classList.add('hidden');
                        el.classList.remove('flex');
                        el.textContent = '';
                    });
                    window.SmartSchedUI.clearLiveDragPreview(container);
                };

                const clearHoverOnly = (exceptEl = null) => {
                    container.querySelectorAll('.studio-drop-hover,.studio-drop-swap,.studio-drop-rest-hover').forEach(el => {
                        if (el !== exceptEl) el.classList.remove('studio-drop-hover', 'studio-drop-swap', 'studio-drop-rest-hover');
                    });
                    container.querySelectorAll('[data-drop-hint="1"]').forEach(h => {
                        if (!exceptEl || !exceptEl.contains(h)) {
                            h.classList.add('hidden');
                            h.classList.remove('flex');
                        }
                    });
                };

                const updateDragHoverAndPreview = (info, targetEl, dragEvent = null) => {
                    if (!info || !targetEl) return;
                    const isClean = window.currentMapRole === 'clean';
                    const scope = window.SmartSchedUI.dragScope || 'full';
                    const autoRest = window.SmartSchedUI.autoRestOnGapAssign !== false;

                    const inDrawer = !!(targetEl.closest && targetEl.closest('#schedLeftDrawer'));
                    if (inDrawer) {
                        setDrawerOpenDuringDrag(true);
                    } else if (info.type === 'member' && targetEl.closest && targetEl.closest('#scheduleGridScrollArea')) {
                        setDrawerOpenDuringDrag(false);
                    }

                    const avatarCard = targetEl.closest ? targetEl.closest('[data-studio-avatar-card="1"]') : null;
                    if (avatarCard) {
                        const targetMember = avatarCard.dataset.member;
                        const dStr = info.date || avatarCard.dataset.date || window.SmartSchedUI.getActiveDateStr();
                        if (info.type === 'station' && targetMember) {
                            if (dragEvent) dragEvent.preventDefault();
                            const rowScope = scope === 'single' ? 'full' : scope;
                            const key = `st2mem|${dStr}|${info.locId}|${targetMember}|${rowScope}|${autoRest ? 1 : 0}`;
                            const preview = window.SmartSchedUI._lastPreviewKey === key
                                ? null
                                : window.SmartSched.simulateDragPreview(dStr, targetMember, info.locId, rowScope, autoRest);
                            const allowed = info.locId === 'AUTO_REST' || info.locId === 'CLEAR' || smartIsGenderAllowed(targetMember, info.locId, isClean);
                            clearHoverOnly(avatarCard);
                            if (allowed) {
                                avatarCard.classList.add('studio-drop-hover');
                                const hint = avatarCard.querySelector('[data-drop-hint="1"]');
                                if (hint) {
                                    hint.textContent = info.locId === 'AUTO_REST' ? '☕ 放開自動排休' : (info.locId === 'CLEAR' ? '🧹 放開清空此人' : `✨ 放開排入【${info.label}】`);
                                    hint.classList.remove('hidden');
                                    hint.classList.add('flex');
                                }
                            }
                            if (preview) window.SmartSchedUI.renderLiveDragPreview(container, preview, key, dStr);
                            return;
                        }
                        if (info.type === 'member' && targetMember && targetMember !== info.member) {
                            if (dragEvent) dragEvent.preventDefault();
                            clearHoverOnly(avatarCard);
                            avatarCard.classList.add('studio-drop-swap');
                            const hint = avatarCard.querySelector('[data-drop-hint="1"]');
                            if (hint) {
                                hint.textContent = `⇄ 放開互換 ${info.member} ⇄ ${targetMember}`;
                                hint.classList.remove('hidden');
                                hint.classList.add('flex');
                            }
                            const key = `swap|${dStr}|${info.member}|${targetMember}`;
                            window.SmartSchedUI.renderLiveDragPreview(container, {
                                allowed: true,
                                isSwap: true,
                                summaryText: `⇄ 放手預覽：互換 ${info.member} ⇄ ${targetMember} 的排班`
                            }, key, dStr);
                            return;
                        }
                    }

                    if (inDrawer && info.type === 'station') {
                        if (dragEvent) dragEvent.preventDefault();
                        return;
                    }

                    const matrixCell = targetEl.closest ? targetEl.closest('[data-matrix-cell="1"]') : null;
                    if (matrixCell && info.type === 'member') {
                        const locId = matrixCell.dataset.dropStation;
                        const dStr = matrixCell.dataset.date || window.SmartSchedUI.getActiveDateStr();
                        const sIdx = Number(matrixCell.dataset.slotIdx);
                        const eIdx = Number(matrixCell.dataset.slotEndIdx ?? sIdx);
                        const startStr = matrixCell.dataset.slotStart || '';
                        if (locId === 'pt_7') {
                            if (dragEvent) dragEvent.preventDefault();
                            clearHoverOnly(matrixCell);
                            matrixCell.classList.add('studio-drop-rest-hover');
                            const hStr = startStr ? `${startStr.slice(0, 2)}:00` : '';
                            const key = `cellRest|${dStr}|${info.member}|${hStr || 'auto'}`;
                            if (window.SmartSchedUI._lastPreviewKey !== key) {
                                const preview = hStr
                                    ? window.SmartSched.simulateRestMovePreview(dStr, info.member, hStr, 60)
                                    : window.SmartSched.simulateDragPreview(dStr, info.member, 'AUTO_REST', 'full', true);
                                window.SmartSchedUI.renderLiveDragPreview(container, preview, key, dStr);
                            }
                            return;
                        }
                        const allowed = smartIsGenderAllowed(info.member, locId, isClean);
                        if (allowed && dragEvent) dragEvent.preventDefault();
                        const hiTarget = scope === 'single'
                            ? matrixCell
                            : (matrixCell.closest('tr[data-matrix-row="1"]') || matrixCell);
                        clearHoverOnly(allowed ? hiTarget : null);
                        if (allowed) hiTarget.classList.add('studio-drop-hover');
                        const key = `cellWork|${dStr}|${info.member}|${locId}|${scope}|${scope === 'single' ? `${sIdx}-${eIdx}` : 'row'}|${autoRest ? 1 : 0}`;
                        if (window.SmartSchedUI._lastPreviewKey !== key) {
                            const preview = window.SmartSched.simulateDragPreview(dStr, info.member, locId, scope, autoRest, [sIdx, eIdx]);
                            window.SmartSchedUI.renderLiveDragPreview(container, preview, key, dStr);
                        }
                        return;
                    }

                    const subDrop = targetEl.closest ? targetEl.closest('[data-drop-station][data-drop-scope]') : null;
                    const stationCard = targetEl.closest ? targetEl.closest('[data-drop-station]') : null;
                    const dropTarget = subDrop || stationCard;
                    if (dropTarget && info.type === 'member') {
                        const locId = dropTarget.dataset.dropStation;
                        const dStr = dropTarget.dataset.date || window.SmartSchedUI.getActiveDateStr();
                        const dropScope = subDrop ? subDrop.dataset.dropScope : (scope === 'single' ? 'full' : scope);
                        const allowed = locId === 'pt_7' || smartIsGenderAllowed(info.member, locId, isClean);
                        if (allowed && dragEvent) dragEvent.preventDefault();
                        const hiTarget = dropTarget.closest('tr[data-matrix-row="1"]') || dropTarget;
                        clearHoverOnly(allowed ? hiTarget : null);
                        if (allowed) hiTarget.classList.add(locId === 'pt_7' ? 'studio-drop-rest-hover' : 'studio-drop-hover');
                        const key = `rowDrop|${dStr}|${info.member}|${locId}|${dropScope}|${autoRest ? 1 : 0}`;
                        if (window.SmartSchedUI._lastPreviewKey !== key) {
                            const preview = window.SmartSched.simulateDragPreview(dStr, info.member, locId === 'pt_7' ? 'AUTO_REST' : locId, dropScope, autoRest);
                            window.SmartSchedUI.renderLiveDragPreview(container, preview, key, dStr);
                        }
                        return;
                    }

                    clearHoverOnly(null);
                    window.SmartSchedUI.clearLiveDragPreview(container);
                };

                const applyDragGuidance = (dragInfo) => {
                    if (!dragInfo) return;
                    const isClean = window.currentMapRole === 'clean';
                    if (dragInfo.type === 'station' && dragInfo.locId !== 'AUTO_REST' && dragInfo.locId !== 'CLEAR') {
                        container.querySelectorAll('[data-studio-avatar-card="1"]').forEach(card => {
                            const mem = card.dataset.member;
                            if (mem && !smartIsGenderAllowed(mem, dragInfo.locId, isClean)) {
                                card.classList.add('studio-drop-denied');
                            }
                        });
                    } else if (dragInfo.type === 'member') {
                        const topLoc = dragInfo.topLoc || '';
                        container.querySelectorAll('[data-studio-station-card="1"], tr[data-matrix-row="1"]').forEach(el => {
                            const locId = el.dataset.dropStation;
                            if (!locId || locId === 'pt_7') return;
                            if (!smartIsGenderAllowed(dragInfo.member, locId, isClean)) {
                                el.classList.add('studio-drop-denied');
                            } else if (topLoc && locId === topLoc) {
                                el.classList.add('studio-recommended');
                            }
                        });
                    }
                };

                const executeDrop = (dragInfo, targetEl) => {
                    if (!dragInfo || !targetEl) return false;
                    if (window.isMobileSchedViewMode && window.isMobileSchedViewMode()) return false;
                    const isClean = window.currentMapRole === 'clean';
                    if (!_smartCanEdit(isClean ? 'clean' : 'cs')) return false;
                    if (dragInfo.type !== 'member' && dragInfo.type !== 'station') return false;
                    if (dragInfo.type === 'member' && _smartIsFixedBlocked(dragInfo.member, isClean)) {
                        window.showToast?.(`🔒 固定保護人員「${dragInfo.member}」班次僅限管理員修改`, true);
                        return false;
                    }
                    const scope = window.SmartSchedUI.dragScope || 'full';
                    const autoRest = window.SmartSchedUI.autoRestOnGapAssign !== false;

                    const avatarCard = targetEl.closest ? targetEl.closest('[data-studio-avatar-card="1"]') : null;
                    if (avatarCard) {
                        const targetMember = avatarCard.dataset.member;
                        const dStr = dragInfo.date || avatarCard.dataset.date || window.SmartSchedUI.getActiveDateStr();
                        if (dragInfo.type === 'station' && targetMember) {
                            const rowScope = scope === 'single' ? 'full' : scope;
                            window.SmartSched.assignWholeRowToStation(dStr, targetMember, dragInfo.locId, rowScope, autoRest);
                            return true;
                        }
                        if (dragInfo.type === 'member' && targetMember && targetMember !== dragInfo.member) {
                            window.SmartSched.swapWholeDayMembers(dStr, dragInfo.member, targetMember, scope === 'single' ? 'full' : scope);
                            return true;
                        }
                    }

                    const matrixCell = targetEl.closest ? targetEl.closest('[data-matrix-cell="1"]') : null;
                    if (matrixCell && dragInfo.type === 'member') {
                        const locId = matrixCell.dataset.dropStation;
                        const dStr = matrixCell.dataset.date || window.SmartSchedUI.getActiveDateStr();
                        const sIdx = Number(matrixCell.dataset.slotIdx);
                        const eIdx = Number(matrixCell.dataset.slotEndIdx ?? sIdx);
                        const startStr = matrixCell.dataset.slotStart || '';
                        if (locId === 'pt_7') {
                            if (startStr) {
                                const hStr = `${startStr.slice(0, 2)}:00`;
                                window.SmartSched.moveMemberRestToHour(dStr, dragInfo.member, hStr, 60);
                            } else {
                                window.SmartSched.autoFillMemberRest(dStr, dragInfo.member);
                            }
                            return true;
                        }
                        if (scope === 'single') {
                            window.SmartSched.applyRangeAction(dStr, dragInfo.member, sIdx, eIdx, locId);
                        } else {
                            window.SmartSched.assignWholeRowToStation(dStr, dragInfo.member, locId, scope, autoRest);
                        }
                        return true;
                    }

                    const subDrop = targetEl.closest ? targetEl.closest('[data-drop-station][data-drop-scope]') : null;
                    if (subDrop && dragInfo.type === 'member') {
                        const dStr = subDrop.dataset.date || window.SmartSchedUI.getActiveDateStr();
                        window.SmartSched.assignWholeRowToStation(dStr, dragInfo.member, subDrop.dataset.dropStation, subDrop.dataset.dropScope, autoRest);
                        return true;
                    }
                    const stationTarget = targetEl.closest ? targetEl.closest('[data-drop-station]') : null;
                    if (stationTarget && dragInfo.type === 'member') {
                        const locId = stationTarget.dataset.dropStation;
                        const dStr = stationTarget.dataset.date || window.SmartSchedUI.getActiveDateStr();
                        if (locId === 'pt_7') {
                            window.SmartSched.autoFillMemberRest(dStr, dragInfo.member);
                        } else {
                            window.SmartSched.assignWholeRowToStation(dStr, dragInfo.member, locId, scope === 'single' ? 'full' : scope, autoRest);
                        }
                        return true;
                    }
                    return false;
                };

                container.addEventListener('dragstart', (e) => {
                    if ((window.isMobileSchedViewMode && window.isMobileSchedViewMode()) || !_smartCanEdit()) {
                        e.preventDefault();
                        return;
                    }
                    const src = e.target?.closest ? e.target.closest('[data-drag-type]') : null;
                    if (!src) return;
                    const type = src.dataset.dragType;
                    const info = type === 'station'
                        ? { type: 'station', locId: src.dataset.locId, label: src.dataset.label || '', date: src.dataset.date || '' }
                        : { type: 'member', member: src.dataset.member, topLoc: src.dataset.topLoc || '', fromLoc: src.dataset.fromLoc || '', date: src.dataset.date || '' };
                    window.SmartSchedUI._studioDrag = info;
                    src.classList.add('is-dragging');
                    if (e.dataTransfer) {
                        e.dataTransfer.effectAllowed = 'move';
                        try { e.dataTransfer.setData('text/plain', JSON.stringify(info)); } catch (err) {}
                    }
                    applyDragGuidance(info);
                });

                let _studioDragOverRaf = 0;
                let _studioLastHoverTarget = null;
                container.addEventListener('dragover', (e) => {
                    const info = window.SmartSchedUI._studioDrag;
                    if (!info) return;
                    if (e.target?.closest && e.target.closest('[data-matrix-cell="1"], [data-drop-station], [data-drop-member], [data-drop-remove]')) {
                        e.preventDefault();
                        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
                    }
                    if (e.target === _studioLastHoverTarget) return;
                    _studioLastHoverTarget = e.target;
                    if (_studioDragOverRaf) return;
                    _studioDragOverRaf = requestAnimationFrame(() => {
                        _studioDragOverRaf = 0;
                        const curInfo = window.SmartSchedUI._studioDrag;
                        if (!curInfo || !_studioLastHoverTarget) return;
                        updateDragHoverAndPreview(curInfo, _studioLastHoverTarget, null);
                    });
                });

                container.addEventListener('dragleave', (e) => {
                    if (!window.SmartSchedUI._studioDrag) return;
                    if (e.relatedTarget && container.contains(e.relatedTarget)) return;
                    _studioLastHoverTarget = null;
                    if (_studioDragOverRaf) { cancelAnimationFrame(_studioDragOverRaf); _studioDragOverRaf = 0; }
                    clearHoverOnly(null);
                    window.SmartSchedUI.clearLiveDragPreview(container);
                });

                container.addEventListener('drop', (e) => {
                    // 安全防護：僅信任內部 dragstart 建立的 _studioDrag 狀態，拒絕解析外部任意剪貼簿/拖放字串
                    const info = window.SmartSchedUI._studioDrag;
                    if (!info) return;
                    if ((window.isMobileSchedViewMode && window.isMobileSchedViewMode()) || !_smartCanEdit()) {
                        window.SmartSchedUI._studioDrag = null;
                        clearVisualDragStates();
                        return;
                    }
                    e.preventDefault();
                    e.stopPropagation();
                    _studioLastHoverTarget = null;
                    if (_studioDragOverRaf) { cancelAnimationFrame(_studioDragOverRaf); _studioDragOverRaf = 0; }
                    window.SmartSchedUI._studioDrag = null;
                    clearVisualDragStates();
                    setDrawerOpenDuringDrag(false);
                    executeDrop(info, e.target);
                });

                container.addEventListener('dragend', () => {
                    _studioLastHoverTarget = null;
                    if (_studioDragOverRaf) { cancelAnimationFrame(_studioDragOverRaf); _studioDragOverRaf = 0; }
                    window.SmartSchedUI._studioDrag = null;
                    clearVisualDragStates();
                    setDrawerOpenDuringDrag(false);
                });

                if (!window._smartEscClearBrushBound) {
                    window._smartEscClearBrushBound = true;
                    window.addEventListener('keydown', (e) => {
                        if (e.key === 'Escape' && typeof activeGridMember !== 'undefined' && activeGridMember) {
                            window.selectGridMember(activeGridMember);
                        }
                    });
                }

                let touchDrag = null;
                container.addEventListener('touchstart', (e) => {
                    if (window.isMobileSchedViewport && window.isMobileSchedViewport()) return;
                    const t = e.touches?.[0];
                    if (!t) return;
                    if (typeof activeGridMember !== 'undefined' && activeGridMember && e.target?.closest && e.target.closest('[data-matrix-cell="1"]')) {
                        return; // 畫筆模式交給原版觸控塗抹處理
                    }
                    const src = e.target?.closest ? e.target.closest('[data-drag-type]') : null;
                    if (!src) return;
                    const type = src.dataset.dragType;
                    touchDrag = {
                        info: type === 'station'
                            ? { type: 'station', locId: src.dataset.locId, label: src.dataset.label || '', date: src.dataset.date || '' }
                            : { type: 'member', member: src.dataset.member, topLoc: src.dataset.topLoc || '', date: src.dataset.date || '' },
                        startX: t.clientX,
                        startY: t.clientY,
                        active: false,
                        ghost: null
                    };
                }, { passive: true });

                let _touchDragRaf = 0;
                let _touchDragX = 0;
                let _touchDragY = 0;
                container.addEventListener('touchmove', (e) => {
                    if (window.isMobileSchedViewport && window.isMobileSchedViewport()) return;
                    if (!touchDrag) return;
                    const t = e.touches?.[0];
                    if (!t) return;
                    const dist = Math.hypot(t.clientX - touchDrag.startX, t.clientY - touchDrag.startY);
                    if (!touchDrag.active && dist > 14) {
                        touchDrag.active = true;
                        const g = document.createElement('div');
                        g.className = 'studio-touch-ghost px-3 py-1.5 rounded-full bg-indigo-600 text-white text-xs font-black';
                        g.style.left = '0px';
                        g.style.top = '0px';
                        g.style.willChange = 'transform';
                        g.textContent = touchDrag.info.type === 'station' ? `🎯 ${touchDrag.info.label}` : `👤 ${touchDrag.info.member}`;
                        document.body.appendChild(g);
                        touchDrag.ghost = g;
                        applyDragGuidance(touchDrag.info);
                    }
                    if (touchDrag.active && touchDrag.ghost) {
                        if (e.cancelable) e.preventDefault();
                        _touchDragX = t.clientX;
                        _touchDragY = t.clientY;
                        if (_touchDragRaf) return;
                        _touchDragRaf = requestAnimationFrame(() => {
                            _touchDragRaf = 0;
                            if (!touchDrag || !touchDrag.active || !touchDrag.ghost) return;
                            touchDrag.ghost.style.transform = `translate3d(${_touchDragX}px, ${_touchDragY}px, 0) translate(-50%, -115%)`;
                            const overEl = document.elementFromPoint(_touchDragX, _touchDragY);
                            if (overEl && container.contains(overEl)) {
                                updateDragHoverAndPreview(touchDrag.info, overEl, null);
                            } else {
                                clearHoverOnly(null);
                                window.SmartSchedUI.clearLiveDragPreview(container);
                            }
                        });
                    }
                }, { passive: false });

                const cancelTouchDrag = () => {
                    if (_touchDragRaf) { cancelAnimationFrame(_touchDragRaf); _touchDragRaf = 0; }
                    if (!touchDrag) return;
                    const st = touchDrag;
                    touchDrag = null;
                    if (st.ghost) st.ghost.remove();
                    clearVisualDragStates();
                    setDrawerOpenDuringDrag(false);
                };

                container.addEventListener('touchend', (e) => {
                    if (!touchDrag) return;
                    const st = touchDrag;
                    touchDrag = null;
                    if (st.ghost) st.ghost.remove();
                    clearVisualDragStates();
                    setDrawerOpenDuringDrag(false);
                    if (st.active) {
                        const t = e.changedTouches?.[0];
                        if (t) {
                            const dropEl = document.elementFromPoint(t.clientX, t.clientY);
                            if (dropEl) executeDrop(st.info, dropEl);
                        }
                    }
                });
                container.addEventListener('touchcancel', cancelTouchDrag);
                if (window._smartTouchDragBlurHandler) {
                    window.removeEventListener('blur', window._smartTouchDragBlurHandler);
                }
                window._smartTouchDragBlurHandler = cancelTouchDrag;
                window.addEventListener('blur', window._smartTouchDragBlurHandler);
            },

            openQuickPopover(e, dStr, memberName, startIdx, endIdx) {
                if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
                document.getElementById('smartQuickPopover')?.remove();

                const isClean = window.currentMapRole === 'clean';
                const roleKey = isClean ? 'clean' : 'cs';
                if (!_smartCanEdit(roleKey)) {
                    return window.showToast?.('🔒 目前為唯讀檢視模式', true);
                }
                if (_smartIsFixedBlocked(memberName, isClean)) {
                    return window.showToast?.(`🔒 固定保護人員「${memberName}」班次僅限管理員修改`, true);
                }
                const slots = window.SmartSched.getRoleSlots(isClean);
                const sIdx = Math.max(0, Math.min(startIdx, endIdx));
                const eIdx = Math.min(slots.length - 1, Math.max(startIdx, endIdx));
                const matrix = window.SmartSched.buildDayStateMatrix(dStr, isClean);
                const row = matrix.memberSlots.get(memberName) || [];
                const curLoc = (row[sIdx] || [])[0] || '';
                const sw = window.getMemberShiftWindowOnDate(memberName, dStr, isClean);

                let segS = sIdx, segE = eIdx;
                while (segS > 0 && ((row[segS - 1] || [])[0] || '') === curLoc) segS--;
                while (segE < slots.length - 1 && ((row[segE + 1] || [])[0] || '') === curLoc) segE++;

                const findShiftRange = (minM, maxM) => {
                    let lo = -1, hi = -1;
                    slots.forEach((sl, i) => {
                        const sm = smartToMins(sl.start), em = smartToMins(sl.end);
                        const inShift = !sw.isOff && sw.intervals.some(([a, b]) => sm >= a && em <= b);
                        if (inShift && sm >= minM && em <= maxM) {
                            if (lo === -1) lo = i;
                            hi = i;
                        }
                    });
                    return lo !== -1 ? [lo, hi] : null;
                };

                const scopes = [
                    { key: 'sel', label: sIdx === eIdx ? '此時段' : '圈選範圍', range: [sIdx, eIdx] }
                ];
                if (segS !== sIdx || segE !== eIdx) {
                    scopes.push({ key: 'seg', label: '整段連續', range: [segS, segE] });
                }
                const rMorn = findShiftRange(0, 780);
                const rAft = findShiftRange(780, isClean ? 1140 : 1170);
                const rEve = findShiftRange(isClean ? 1140 : 1170, 1440);
                const rFull = findShiftRange(0, 1440);
                if (rMorn) scopes.push({ key: 'morn', label: '上午', range: rMorn });
                if (rAft) scopes.push({ key: 'aft', label: '下午', range: rAft });
                if (rEve) scopes.push({ key: 'eve', label: '晚間', range: rEve });
                if (rFull) scopes.push({ key: 'full', label: '全天班次', range: rFull });

                this._popoverState = {
                    openedAt: Date.now(),
                    dStr,
                    memberName,
                    startIdx: sIdx,
                    endIdx: eIdx,
                    activeScope: 'sel',
                    scopes
                };

                const renderInner = () => {
                    const st = this._popoverState;
                    if (!st) return '';
                    const aStart = slots[st.startIdx].start;
                    const aEnd = slots[st.endIdx].end;
                    const durMins = smartToMins(aEnd) - smartToMins(aStart);
                    const durText = durMins >= 60 ? `${parseFloat((durMins / 60).toFixed(1))}h` : `${durMins}m`;
                    const pKey = getSmartPeriodKey(smartToMins(aStart));
                    const safeName = window.jsAttr(memberName);

                    const allLocs = getSmartStationOrder(isClean);
                    const workLocs = allLocs.filter(l => l !== 'pt_7').map(locId => {
                        const allowed = smartIsGenderAllowed(memberName, locId, isClean);
                        const aff = window.SchedLearning.getAffinityScore(roleKey, memberName, locId, pKey);
                        return { locId, allowed, aff };
                    });
                    workLocs.sort((a, b) => {
                        if (a.allowed !== b.allowed) return a.allowed ? -1 : 1;
                        return b.aff.total - a.aff.total;
                    });

                    const scopeBtnsHtml = st.scopes.map(sc => `
                        <button type="button" onclick="window.SmartSchedUI.selectPopoverScope('${sc.key}')"
                            class="px-2 py-0.5 rounded-lg text-[10.5px] font-black border transition-all ${st.activeScope === sc.key ? 'bg-indigo-600 text-white border-indigo-700 shadow-2xs' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}">
                            ${sc.label}
                        </button>`).join('');

                    const stationBtnsHtml = workLocs.map(({ locId, allowed, aff }, idx) => {
                        const meta = SMART_STATION_META[locId] || {};
                        const isCur = curLoc === locId;
                        const showAiBadge = allowed && idx === 0 && aff.learnedStationScore >= 20;
                        return `
                        <button type="button" ${allowed ? `onclick="window.SmartSched.applyRangeAction('${dStr}', '${safeName}', ${st.startIdx}, ${st.endIdx}, '${locId}')"` : 'disabled'}
                            class="px-2.5 py-1.5 rounded-xl border text-left transition-all flex items-center justify-between gap-1.5 ${!allowed ? 'opacity-35 cursor-not-allowed bg-slate-100 border-slate-200 text-slate-400' : 'hover:brightness-95 active:scale-95 cursor-pointer'} ${isCur ? 'ring-2 ring-indigo-500' : ''}"
                            style="${allowed ? meta.pillCss : ''}">
                            <span class="text-[11.5px] font-black truncate">${window.esc(getSmartStationLabel(locId, isClean))}</span>
                            ${showAiBadge
                                ? `<span class="text-[9.5px] font-mono font-black bg-white/75 text-indigo-700 px-1 rounded shrink-0">🧠${aff.learnedStationScore}%</span>`
                                : (allowed && aff.learnedStationScore >= 15 ? `<span class="text-[9px] font-mono opacity-75 shrink-0">${aff.learnedStationScore}%</span>` : '')}
                        </button>`;
                    }).join('');

                    const swapPeers = matrix.members.filter(other => {
                        if (other === memberName || (!isClean && window.SmartSched.isProtectedFixedCsMember(other))) return false;
                        const osw = window.getMemberShiftWindowOnDate(other, dStr, isClean);
                        if (osw.isOff) return false;
                        const sM = smartToMins(aStart), eM = smartToMins(aEnd);
                        return osw.intervals.some(([a, b]) => sM >= a && eM <= b);
                    }).slice(0, 8);

                    const swapHtml = swapPeers.length ? `
                        <div class="pt-2 mt-2 border-t border-slate-100">
                            <div class="text-[10px] font-black text-slate-500 mb-1 flex items-center gap-1">
                                <i data-lucide="arrow-left-right" class="w-3 h-3 text-indigo-500"></i>與同事一鍵互換此時段崗位：
                            </div>
                            <div class="flex flex-wrap gap-1 max-h-[68px] overflow-y-auto">
                                ${swapPeers.map(other => {
                                    const oLoc = (matrix.memberSlots.get(other)?.[st.startIdx] || [])[0] || '';
                                    const safeOther = window.jsAttr(other);
                                    return `
                                    <button type="button" onclick="window.SmartSched.swapMembersRange('${dStr}', '${safeName}', '${safeOther}', ${st.startIdx}, ${st.endIdx})"
                                        class="px-2 py-0.5 rounded-lg bg-slate-50 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 hover:border-indigo-300 text-[10.5px] font-bold transition-colors">
                                        ${window.esc(other)} <span class="text-[9.5px] opacity-70">(${oLoc ? window.esc(getSmartStationLabel(oLoc, isClean)) : '空'})</span>
                                    </button>`;
                                }).join('')}
                            </div>
                        </div>` : '';

                    return `
                    <div class="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                        <div class="min-w-0">
                            <div class="text-xs font-black text-slate-900 flex items-center gap-1.5">
                                <span>${window.esc(memberName)}</span>
                                <span class="font-mono text-[10.5px] px-1.5 py-[1px] rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">${aStart}–${aEnd} (${durText})</span>
                            </div>
                        </div>
                        <button type="button" onclick="window.SmartSchedUI.closePopover()" class="p-1 text-slate-400 hover:text-slate-700 rounded-lg">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </div>

                    <div class="flex flex-wrap items-center gap-1 mb-2.5">
                        <span class="text-[10px] font-bold text-slate-400 mr-0.5">套用範圍：</span>
                        ${scopeBtnsHtml}
                    </div>

                    <div class="grid grid-cols-2 gap-1.5 mb-2">
                        ${stationBtnsHtml}
                    </div>

                    <div class="grid grid-cols-2 gap-1.5">
                        <button type="button" onclick="window.SmartSched.applyRangeAction('${dStr}', '${safeName}', ${st.startIdx}, ${st.endIdx}, 'pt_7')"
                            class="px-2.5 py-1.5 rounded-xl border text-xs font-black flex items-center justify-center gap-1 hover:brightness-95 active:scale-95 transition-all"
                            style="${SMART_STATION_META.pt_7.pillCss}">
                            <span>☕ 設為休息</span>
                        </button>
                        <button type="button" onclick="window.SmartSched.applyRangeAction('${dStr}', '${safeName}', ${st.startIdx}, ${st.endIdx}, 'CLEAR')"
                            class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-600 border border-slate-200 hover:border-rose-200 text-xs font-black flex items-center justify-center gap-1 active:scale-95 transition-all">
                            <i data-lucide="eraser" class="w-3.5 h-3.5"></i><span>清除時段</span>
                        </button>
                    </div>

                    ${swapHtml}`;
                };

                const pop = document.createElement('div');
                pop.id = 'smartQuickPopover';
                pop.className = 'fixed z-[10070] w-[320px] max-w-[94vw] bg-white rounded-2xl p-3 border border-slate-200 smart-popover-shadow animate-pop-in select-none';
                pop.onclick = (ev) => ev.stopPropagation();
                pop.innerHTML = renderInner();
                pop._renderInner = renderInner;
                document.body.appendChild(pop);
                if (window.lucide) lucide.createIcons({ root: pop });

                const cx = (e && e.clientX) ? e.clientX : window.innerWidth / 2;
                const cy = (e && e.clientY) ? e.clientY : window.innerHeight / 2;
                const pRect = pop.getBoundingClientRect();
                const left = Math.max(8, Math.min(window.innerWidth - pRect.width - 8, cx - pRect.width / 2));
                const top = (cy + pRect.height + 16 < window.innerHeight)
                    ? cy + 12
                    : Math.max(8, cy - pRect.height - 12);
                pop.style.left = `${Math.round(left)}px`;
                pop.style.top = `${Math.round(top)}px`;
            },

            selectPopoverScope(scopeKey) {
                const st = this._popoverState;
                const pop = document.getElementById('smartQuickPopover');
                if (!st || !pop) return;
                const found = st.scopes.find(s => s.key === scopeKey);
                if (!found) return;
                st.activeScope = scopeKey;
                st.startIdx = found.range[0];
                st.endIdx = found.range[1];
                st.openedAt = Date.now();
                if (typeof pop._renderInner === 'function') {
                    pop.innerHTML = pop._renderInner();
                    if (window.lucide) lucide.createIcons({ root: pop });
                }
            },

            openGapCandidatePopover(e, dStr, locId, sIdx, eIdx) {
                if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
                this.closePopover();
                this._popoverState = { openedAt: Date.now() };
                const isClean = window.currentMapRole === 'clean';
                const roleKey = isClean ? 'clean' : 'cs';
                const slots = window.SmartSched.getRoleSlots(isClean);
                const matrix = window.SmartSched.buildDayStateMatrix(dStr, isClean);
                const health = window.SmartSched.analyzeDayHealth(dStr, isClean);
                const pKey = getSmartPeriodKey(smartToMins(slots[sIdx].start));
                const totalGapSlots = eIdx - sIdx + 1;

                const cands = [];
                matrix.members.forEach(canon => {
                    if (!isClean && window.SmartSched.isProtectedFixedCsMember(canon)) return;
                    if (!smartIsGenderAllowed(canon, locId, isClean)) return;
                    const sw = window.getMemberShiftWindowOnDate(canon, dStr, isClean);
                    if (sw.isOff || !sw.intervals?.length) return;
                    const row = matrix.memberSlots.get(canon) || [];

                    const coverIdxs = [];
                    for (let k = sIdx; k <= eIdx; k++) {
                        const sm = smartToMins(slots[k].start), em = smartToMins(slots[k].end);
                        if (!sw.intervals.some(([a, b]) => sm >= a && em <= b)) continue;
                        if ((row[k] || []).includes(locId)) continue;
                        coverIdxs.push(k);
                    }
                    if (!coverIdxs.length) return;

                    const ovS = coverIdxs[0];
                    const ovE = coverIdxs[coverIdxs.length - 1];
                    const isFullCover = coverIdxs.length === totalGapSlots;
                    const firstLoc = (row[ovS] || [])[0] || '';
                    const isRestAtStart = firstLoc === 'pt_7';
                    const idleSlots = coverIdxs.filter(k => (row[k] || []).length === 0).length;
                    const standbySlots = coverIdxs.filter(k => (row[k] || []).includes(isClean ? 'pt_6' : 'pt_1')).length;

                    const sc = window.SchedLearning.getAffinityScore(roleKey, canon, locId, pKey);
                    const sum = health.memberSummaries?.get(canon);
                    const lackRestH = (sum && sum.isRestLack) ? parseFloat(((sum.targetRestMins - sum.restMins) / 60).toFixed(1)) : 0;

                    const coverRatio = coverIdxs.length / Math.max(1, totalGapSlots);
                    const idleRatio = idleSlots / coverIdxs.length;
                    const standbyRatio = standbySlots / coverIdxs.length;
                    const score = sc.total
                        + (isFullCover ? 16 : Math.round(coverRatio * 12))
                        + Math.round(idleRatio * 34)
                        + Math.round(standbyRatio * 18)
                        + (isRestAtStart ? -55 : 0);

                    cands.push({
                        canon,
                        ovS,
                        ovE,
                        spanText: `${slots[ovS].start}–${slots[ovE].end}`,
                        isFullCover,
                        curLabel: idleRatio >= 0.8 ? '空閒' : (firstLoc ? getSmartStationLabel(firstLoc, isClean) : '部分空閒'),
                        isRestAtStart,
                        lackRestH,
                        score,
                        aff: sc
                    });
                });
                cands.sort((a, b) => b.score - a.score);

                const autoRestChecked = this.autoRestOnGapAssign !== false;
                const pop = document.createElement('div');
                pop.id = 'smartQuickPopover';
                pop.className = 'fixed z-[10070] w-[340px] max-w-[95vw] bg-white rounded-2xl p-3 border border-rose-200 smart-popover-shadow animate-pop-in select-none';
                pop.onclick = (ev) => ev.stopPropagation();
                pop.innerHTML = `
                    <div class="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                        <div>
                            <div class="text-xs font-black text-rose-700">AI 推薦補位：${window.esc(getSmartStationLabel(locId, isClean))}</div>
                            <div class="text-[10.5px] font-mono font-bold text-slate-500">缺口 ${slots[sIdx].start}–${slots[eIdx].end}（依數據學習親和度排序）</div>
                        </div>
                        <button type="button" onclick="window.SmartSchedUI.closePopover()" class="p-1 text-slate-400 hover:text-slate-700 rounded-lg">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </div>
                    ${locId !== 'pt_7' ? `
                    <label class="flex items-center gap-2 px-2.5 py-1.5 mb-2 rounded-xl bg-emerald-50/80 border border-emerald-200/90 cursor-pointer text-[11px] font-black text-emerald-900">
                        <input id="smartGapAutoRestChk" type="checkbox" ${autoRestChecked ? 'checked' : ''}
                            onchange="window.SmartSchedUI.setAutoRestOnGapAssign(this.checked)"
                            class="w-3.5 h-3.5 accent-emerald-600 rounded cursor-pointer shrink-0">
                        <span>☕ 指派長時段時，自動預留該員應休時間（避開大清）</span>
                    </label>` : ''}
                    <div class="space-y-1.5 max-h-[270px] overflow-y-auto">
                        ${cands.length ? cands.map((c, idx) => {
                            const safeName = window.jsAttr(c.canon);
                            return `
                            <button type="button" onclick="window.SmartSched.assignGapCandidate('${dStr}', '${safeName}', ${c.ovS}, ${c.ovE}, '${locId}', !!document.getElementById('smartGapAutoRestChk')?.checked)"
                                class="w-full p-2 rounded-xl border ${idx === 0 ? 'bg-indigo-50/70 border-indigo-300' : 'bg-slate-50/70 border-slate-200'} hover:bg-indigo-100/70 text-left flex items-center justify-between gap-2 transition-colors active:scale-[0.98]">
                                <div class="min-w-0">
                                    <div class="text-xs font-black text-slate-900 flex items-center gap-1 flex-wrap">
                                        <span>${idx === 0 ? '🏆 ' : ''}${window.esc(c.canon)}</span>
                                        <span class="text-[9.5px] font-mono font-bold px-1.5 rounded bg-indigo-100/80 text-indigo-800">${c.spanText}${c.isFullCover ? '' : ' (部分)'}</span>
                                        <span class="text-[9.5px] font-bold px-1.5 rounded ${c.isRestAtStart ? 'bg-emerald-100 text-emerald-700' : 'bg-white border border-slate-200 text-slate-600'}">${window.esc(c.curLabel)}</span>
                                        ${c.lackRestH > 0 ? `<span class="text-[9px] font-mono font-bold px-1 rounded bg-amber-100 text-amber-800">缺休${c.lackRestH}h</span>` : ''}
                                    </div>
                                    <div class="text-[10px] font-bold text-indigo-700 mt-0.5 truncate">${window.esc(c.aff.reason)}</div>
                                </div>
                                <span class="px-2 py-1 rounded-lg bg-indigo-600 text-white text-[10.5px] font-black shrink-0">指派</span>
                            </button>`;
                        }).join('') : '<div class="py-6 text-center text-xs font-bold text-slate-400">此時段尚無符合資格的在班人選</div>'}
                    </div>`;
                document.body.appendChild(pop);
                if (window.lucide) lucide.createIcons({ root: pop });

                const cx = (e && e.clientX) ? e.clientX : window.innerWidth / 2;
                const cy = (e && e.clientY) ? e.clientY : window.innerHeight / 2;
                const pRect = pop.getBoundingClientRect();
                pop.style.left = `${Math.round(Math.max(8, Math.min(window.innerWidth - pRect.width - 8, cx - pRect.width / 2)))}px`;
                pop.style.top = `${Math.round((cy + pRect.height + 16 < window.innerHeight) ? cy + 12 : Math.max(8, cy - pRect.height - 12))}px`;
            }
        };

        if (!window._smartGlobalKeydownBound) {
            window._smartGlobalKeydownBound = true;
            window.addEventListener('keydown', (e) => {
                const _sm = document.getElementById('scheduleManageModal');
                if (!_sm || !_sm.classList.contains('flex')) return;
                if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
                    e.preventDefault();
                    window.SmartSched?.undo?.();
                } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
                    e.preventDefault();
                    window.SmartSched?.redo?.();
                } else if (e.key === 'Escape') {
                    window.SmartSchedUI?.closePopover?.();
                }
            });
        }

