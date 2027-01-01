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
                for (let m = 6 * 60; m < 22 * 60; m += 30) {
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
                    const isEarlyMorning = sM >= 360 && eM <= 480;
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
                    if (sM < 420) return { min: 0, max: 1, closed: false };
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

            async runLearnedAutoAssign(targetDateStr) {
                if (typeof window.ensureLazyModule === 'function') {
                    try { await window.ensureLazyModule('js/smart-schedule-wizard.js'); } catch (_) { return; }
                }
                if (typeof this.openAiStationWizardModal === 'function') {
                    return this.runLearnedAutoAssign(targetDateStr);
                }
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
                    const extraSlotIdxs = [];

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
                        } else if (!inShift && locs.length > 0) {
                            extraSlotIdxs.push(idx);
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

                    if (extraSlotIdxs.length > 0) {
                        issues.push({
                            type: 'extra_slot',
                            severity: 'warn',
                            canon,
                            idxs: extraSlotIdxs,
                            title: `${canon} 多排 ${extraSlotIdxs.length} 格`,
                            detail: `班表外時段 ${slots[extraSlotIdxs[0]].start} 起被排班`
                        });
                    }

                    let status = 'ok';
                    if (overlapCount > 0 || genderErrCount > 0) status = 'conflict';
                    else if (unassignedIdxs.length > 0) status = 'missing';
                    else if (extraSlotIdxs.length > 0) status = 'extra';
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
                        extraSlotCount: extraSlotIdxs.length,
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
