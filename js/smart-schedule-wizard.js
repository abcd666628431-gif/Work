// 智慧排班・逐崗選員精靈模組（按需延遲載入：點擊「智慧排班」才載入）
Object.assign(window.SmartSched, {
            getAiWizardStations(isClean) {
                if (isClean) {
                    return [
                        { locId: 'pt_8', title: '花園仔（男廁）', short: '男廁', ruleText: '限男 · 06:00–20:00 · 固定 1 人' },
                        { locId: 'pt_9', title: '花園仔（女廁＋傷健）', short: '女廁', ruleText: '限女 · 06:00–22:00 · 固定 1 人' },
                        { locId: 'pt_1', title: '一樓＋廁所', short: '一樓', ruleText: '限女 · 06:00–22:00 · 固定 1 人' },
                        { locId: 'pt_3', title: '花園仔', short: '花園仔', ruleText: '不限性別 · 06:00–19:00 · 固定 1 人' },
                        { locId: 'pt_4', title: '魚檔（G層地面）', short: '魚檔', ruleText: '早 06:00–08:00 需 3 人 · 平時 2–3 人 · 尖峰(13–15/19–22)不限' },
                        { locId: 'pt_6', title: '機動', short: '機動', ruleText: '不限性別 · 06:00–22:00 · 核心缺人優先頂更 · 06:00–08:00 早班兼崗' }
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
                    // 嚴格禁止無機動意願（prefs 不含 pt_6）者進入機動頂更／後備名單
                    if (isMobileStation && !(st.prefs || []).includes('pt_6')) return false;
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
                        const isEarlyMorning = sM >= 360 && eM <= 480;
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

                        // 階段 2：核心缺口補位（嚴格僅從該崗位「頂更 → 後備」名單補位，禁止拉入名單外人員）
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

                                break;
                            }
                        });

                        // 階段 2.5：機動崗位（pt_6）主力歸位、06:00–08:00 早班兼崗與指定頂更／後備補位（嚴格僅限具備機動意願者）
                        const dualMobileCanons = new Set();
                        workingNow.forEach(st => {
                            if (!mobileSet.has(st.canon)) return;
                            if (!(st.prefs || []).includes('pt_6')) return;
                            if (!placed.has(st.canon)) {
                                buckets.pt_6.push(st);
                                placed.add(st.canon);
                                slotReason[st.canon] = '⭐ 機動主力';
                                slotTier[st.canon] = 'primary';
                            } else if (isEarlyMorning) {
                                // 固有規則：06:00–08:00 早班機動支援核心／魚檔時，同時保留於機動崗位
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
                                if (!st || !(st.prefs || []).includes('pt_6')) return false;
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

                        // 階段 3：剩餘未派人員僅可落位於其有列入「主力／頂更／後備」名單的未滿崗位，絕不硬塞至名單外崗位
                        const remaining = workingNow.filter(st => !placed.has(st.canon));
                        const fishQ = quotaOf('pt_4');
                        const fishEntry = plan.pt_4 || { primary: [], relievers: [], backups: [] };
                        const fishAllowedSet = new Set([...(fishEntry.primary || []), ...(fishEntry.relievers || []), ...(fishEntry.backups || [])]);
                        const fishPrimSet = new Set(fishEntry.primary || []);
                        remaining.forEach(st => {
                            const myPrimLoc = coreOrder.find(l => (plan[l]?.primary || []).includes(st.canon)) || '';
                            const homeClosed = myPrimLoc && quotaOf(myPrimLoc).closed;
                            if (fishAllowedSet.has(st.canon) && buckets.pt_4.length < fishQ.max) {
                                buckets.pt_4.push(st);
                                placed.add(st.canon);
                                slotReason[st.canon] = homeClosed
                                    ? '🌙 原崗關閉支援魚檔'
                                    : (isFishPeak ? '🔥 尖峰支援魚檔' : (fishPrimSet.has(st.canon) ? '⭐ 魚檔主力' : '🛡️ 魚檔支援'));
                                slotTier[st.canon] = fishPrimSet.has(st.canon) ? 'primary' : 'reliever';
                                return;
                            }

                            const openOther = coreOrder
                                .filter(l => {
                                    if (l === 'pt_4' || quotaOf(l).closed) return false;
                                    if (!smartIsGenderAllowed(st.canon, l, true) || buckets[l].length >= quotaOf(l).max) return false;
                                    const ent = plan[l] || {};
                                    return (ent.primary || []).includes(st.canon) || (ent.relievers || []).includes(st.canon) || (ent.backups || []).includes(st.canon);
                                })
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

                const barStartMin = 360;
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
                                        <span>智慧排班・逐崗選員（${targetDateStr}）</span>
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

            _dayHealthCache: new Map()
});
