        let currentPatrolDate = getTodayDateStr();
        let patrolHistoryStore = getLocal('work_cache_patrol_history', {});
        localStorage.removeItem('work_cache_patrol_records');

        window._patrolTempSaveTimer = null;
        window._patrolHistorySaveTimer = null;
        window._schedulePatrolTempCacheSave = () => {
            clearTimeout(window._patrolTempSaveTimer);
            window._patrolTempSaveTimer = setTimeout(() => {
                window._patrolTempSaveTimer = null;
                safeSetLocal('work_cache_patrol_temp_records', patrolTempRecords);
            }, 300);
        };
        window._schedulePatrolHistoryCacheSave = () => {
            clearTimeout(window._patrolHistorySaveTimer);
            window._patrolHistorySaveTimer = setTimeout(() => {
                window._patrolHistorySaveTimer = null;
                safeSetLocal('work_cache_patrol_history', patrolHistoryStore);
            }, 300);
        };
        window.addEventListener('pagehide', () => {
            if (window._patrolTempSaveTimer) {
                clearTimeout(window._patrolTempSaveTimer);
                window._patrolTempSaveTimer = null;
                safeSetLocal('work_cache_patrol_temp_records', patrolTempRecords);
            }
            if (window._patrolHistorySaveTimer) {
                clearTimeout(window._patrolHistorySaveTimer);
                window._patrolHistorySaveTimer = null;
                safeSetLocal('work_cache_patrol_history', patrolHistoryStore);
            }
        });

        let patrolState = patrolHistoryStore[currentPatrolDate] || {};
        const _initPatrolDateParts = currentPatrolDate.split('-').map(Number);
        let patrolCalViewYear = _initPatrolDateParts[0] || new Date().getFullYear();
        let patrolCalViewMonth = (_initPatrolDateParts[1] || (new Date().getMonth() + 1)) - 1;

        const PATROL_TIME_SLOTS = ['上午9點', '上午11點', '下午4點', '下午6點'];
        const PATROL_SLOT_SELECTED_COLORS = [
            'bg-amber-500 text-white shadow-xs',
            'bg-blue-600 text-white shadow-xs',
            'bg-indigo-600 text-white shadow-xs',
            'bg-purple-600 text-white shadow-xs'
        ];
        const PATROL_SLOT_MINUTES = {
            '上午9點': 9 * 60,
            '上午11點': 11 * 60,
            '下午4點': 16 * 60,
            '下午6點': 18 * 60
        };

        let lastAutoTriggeredSlot = '';
        let patrolSlotTimer = null;
        let patrolFloor = 'ALL';
        let patrolFocusIndex = 0;

window.getAutoPatrolSlot = () => {
            const now = window.getRealNow ? window.getRealNow() : new Date();
            const mins = now.getHours() * 60 + now.getMinutes();
            if (mins >= 18 * 60) return '下午6點';   // 18:00 起
            if (mins >= 16 * 60) return '下午4點';   // 16:00 起
            if (mins >= 11 * 60) return '上午11點';  // 11:00 起
            if (mins >= 9 * 60)  return '上午9點';   // 09:00 起
            return '上午9點';                        // 09:00 前預設
        };

        let patrolSlot = window.getAutoPatrolSlot();

        window.applyAutoPatrolSlot = (force = false, skipRender = false) => {
            const autoSlot = window.getAutoPatrolSlot();
            if (force || autoSlot !== lastAutoTriggeredSlot) {
                lastAutoTriggeredSlot = autoSlot;
                window.setPatrolSlot(autoSlot, skipRender);
            }
            window.scheduleNextPatrolSlotSwitch();
        };

window.scheduleNextPatrolSlotSwitch = () => {
            if (patrolSlotTimer) clearTimeout(patrolSlotTimer);
            const now = window.getRealNow ? window.getRealNow() : new Date();
            const curSecs = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
            const targets = [9 * 3600, 11 * 3600, 16 * 3600, 18 * 3600];
            let nextSecs = targets.find(t => t > curSecs);
            let waitMs = nextSecs !== undefined
                ? (nextSecs - curSecs) * 1000
                : (24 * 3600 - curSecs + targets[0]) * 1000;

            patrolSlotTimer = setTimeout(() => {
                window.applyAutoPatrolSlot(false);
            }, waitMs + 500);
        };

document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible' && currentPatrolDate === getTodayDateStr()) {
                window.applyAutoPatrolSlot(false);
            }
        });

        const scaleStorageKey = 'patrol_scale_main';
        let patrolCardScale = sessionStorage.getItem(scaleStorageKey) || localStorage.getItem(scaleStorageKey) || '100';

        window.setPatrolCardScale = (scale) => {
            patrolCardScale = scale;
            sessionStorage.setItem(scaleStorageKey, scale);
            localStorage.setItem(scaleStorageKey, scale);
            window.updatePatrolCardScaleUI();
            window.renderPatrol();
        };

        window.updatePatrolCardScaleUI = () => {
            const list = $('patrolCardList');
            ['100', '125', '150'].forEach(s => {
                const btn = $(`btnScale${s}`);
                if (btn) {
                    btn.className = (patrolCardScale === s)
                        ? "px-1.5 py-0.5 rounded-md font-black bg-slate-800 text-white shadow-xs transition-all"
                        : "px-1.5 py-0.5 rounded-md font-bold text-slate-600 hover:text-slate-900 transition-all";
                }
            });
            if (list) {
                list.style.transform = 'none';
                list.style.zoom = '1';
                list.style.width = '100%';
                list.style.marginBottom = '0';
            }
        };

        const RAW_TEMPERATURE_POINTS = [
            { id: "p1", name: "一樓客服室側" },
            { id: "p2", name: "一樓23號對面" },
            { id: "p3", name: "地面73號對面" },
            { id: "p4", name: "地面40號對面" },
            { id: "p5", name: "花園仔36側" },
            { id: "p6", name: "花園仔24側" },
            { id: "p7", name: "A門" },
            { id: "p8", name: "B門" },
            { id: "p9", name: "F門" },
            { id: "p10", name: "C門" },
            { id: "p11", name: "D門" },
            { id: "p12", name: "E門" }
        ];

        let patrolTempRecords = getLocal('work_cache_patrol_temp_records', {});
        window.activeTempKeypadPointId = 'p1';

        // Fail-Closed 巡查與測溫權限守衛
        const _canAccessPatrol = () => {
            if (window.isAdminUnlocked?.()) return true;
            const eff = typeof window.getEffectiveTabVisibilityForCurrentUser === 'function'
                ? window.getEffectiveTabVisibilityForCurrentUser()
                : null;
            return !!(eff && eff.patrol === true);
        };

        const _requirePatrolAccess = (silent = false) => {
            if (_canAccessPatrol()) return true;
            if (!silent) window.showToast?.('🔒 此功能未開放權限', true);
            return false;
        };

        const _isPatrolHistoricalDate = (dateKey) => {
            const dk = String(dateKey || '').trim();
            if (!/^\d{4}-\d{2}-\d{2}$/.test(dk)) return false;
            return dk < getTodayDateStr();
        };

        window._pendingTempFields = getLocal('work_pending_temp_fields', {});
        const savePendingTempFields = () => safeSetLocal('work_pending_temp_fields', window._pendingTempFields);
        window.syncTempSlotFieldToCloud = async (dateKey, slotKey, fieldPayload) => {
            if (!_canAccessPatrol()) return false;
            if (_isPatrolHistoricalDate(dateKey) && !window.isAdminUnlocked?.()) return false;
            const queueKey = `${dateKey}||${slotKey}`;
            window._pendingTempFields[queueKey] = {
                ...(window._pendingTempFields[queueKey] || {}),
                ...fieldPayload
            };
            savePendingTempFields();
            if (!navigator.onLine || !currentUser || !db) return false;

const cloudPayload = { ...fieldPayload };
            Object.keys(cloudPayload).forEach(k => {
                if (!k.endsWith('_ts') && cloudPayload[k] === '') cloudPayload[k] = deleteField();
            });
            try {
                await setDoc(cfgDoc('patrol_temp_records'), {
                    records: { [dateKey]: { [slotKey]: cloudPayload } }
                }, { merge: true });
                const pending = window._pendingTempFields[queueKey];
                Object.keys(fieldPayload).forEach(k => {
                    if (pending && pending[k] === fieldPayload[k]) delete pending[k];
                });
                if (pending && Object.keys(pending).length === 0) delete window._pendingTempFields[queueKey];
                savePendingTempFields();
                return true;
            } catch (err) {
                console.error('溫度雲端寫入失敗，保留欄位級佇列：', dateKey, slotKey, err);
                return false;
            }
        };

        window.flushPendingTempSync = async () => {
            if (!navigator.onLine || !currentUser || !db) return;
            const snapshot = JSON.parse(JSON.stringify(window._pendingTempFields || {}));
            for (const [queueKey, payload] of Object.entries(snapshot)) {
                const sep = queueKey.indexOf('||');
                if (sep < 0) { console.error('無效溫度佇列鍵：', queueKey); continue; }
                const dateKey = queueKey.slice(0, sep);
                const slotKey = queueKey.slice(sep + 2);
                const ok = await window.syncTempSlotFieldToCloud(dateKey, slotKey, payload);
                if (!ok) break;
            }
        };

        window.ensureTempModalsMounted = () => {
            const allStats = document.querySelectorAll('#tempStatsModal');
            if (allStats.length > 1) {
                for (let i = 1; i < allStats.length; i++) allStats[i].remove();
            }
            const statsModal = document.getElementById('tempStatsModal');
            const keypadModal = document.getElementById('tempKeypadModal');
            if (statsModal && statsModal.parentElement !== document.body) {
                document.body.appendChild(statsModal);
            }
            if (keypadModal && keypadModal.parentElement !== document.body) {
                document.body.appendChild(keypadModal);
            }
        };

        window.selectTempPointTarget = (pointId, e) => {
            if (e && e.stopPropagation) e.stopPropagation();
            if (!_requirePatrolAccess()) return;
            const checkDate = currentPatrolDate || getTodayDateStr();
            if (_isPatrolHistoricalDate(checkDate) && !window.isAdminUnlocked?.()) {
                return window.showToast?.('🔒 過往歷史日期的測溫紀錄僅限管理員修改', true);
            }
            window._keypadOpenedAt = Date.now();
            window.activeTempKeypadPointId = pointId;

            document.querySelectorAll('[id^="tempDisplay-"]').forEach(el => {
                el.classList.remove('ring-2', 'ring-blue-500', 'bg-blue-100/60', 'border-blue-500');
            });
            document.querySelectorAll(`#tempDisplay-${pointId}`).forEach(curEl => {
                curEl.classList.add('ring-2', 'ring-blue-500', 'bg-blue-100/60', 'border-blue-500');
            });

            const pt = RAW_TEMPERATURE_POINTS.find(p => p.id === pointId);
            const date = currentPatrolDate || getTodayDateStr();
            const slot = patrolSlot || window.getAutoPatrolSlot();
            if (!patrolTempRecords[date]) patrolTempRecords[date] = {};
            if (!patrolTempRecords[date][slot]) patrolTempRecords[date][slot] = {};

            const curSlotTemps = patrolTempRecords[date][slot];
            const curVal = curSlotTemps[pointId] !== undefined ? String(curSlotTemps[pointId]).trim() : '';
            window.openSharedKeypadModal({
                mode: 'temp',
                title: pt ? pt.name : '測溫點',
                unit: '°C',
                value: curVal,
                altKey: 'CLEAR',
                altLabel: '清空',
                altCls: 'h-[42px] rounded-xl font-mono border border-rose-200 bg-rose-50 text-rose-600 text-xs font-black active:bg-rose-100 active:scale-95 cursor-pointer'
            });
        };

        window._keypadMode = 'temp';
        window.openSharedKeypadModal = ({ mode = 'temp', title = '數字輸入', unit = '', value = '', altKey = 'CLEAR', altLabel = '清空', altCls = '' } = {}) => {
            window._keypadMode = mode;
            const titleEl = $('tempKeypadTargetTitle');
            if (titleEl) titleEl.innerText = title;
            const unitEl = $('tempKeypadUnitLabel');
            if (unitEl) unitEl.innerText = unit;
            const displayEl = $('tempKeypadCurrentDisplay');
            if (displayEl) displayEl.innerText = value || '---';
            const altBtn = $('tempKeypadAltBtn');
            if (altBtn) {
                altBtn.dataset.key = altKey;
                altBtn.innerText = altLabel;
                if (altCls) altBtn.className = altCls;
            }
            const modal = $('tempKeypadModal');
            if (modal) {
                if (modal.parentElement !== document.body) document.body.appendChild(modal);
                modal.classList.remove('hidden');
                modal.classList.add('flex');
            }
        };

        window.onSharedKeypadPress = (key) => {
            if (window._keypadMode === 'coldRoom') return window.onCrKeypadPress?.(key);
            return window.onTempKeypadPress?.(key);
        };

        window.closeSharedKeypadModal = (force = false, e = null) => {
            if (window._keypadMode === 'coldRoom') return window.closeCrKeypadModal?.();
            return window.closeTempKeypadModal?.(force, e);
        };

        window.closeTempKeypadModal = (force = false, e = null) => {
            if (e) {
                e.stopPropagation?.();
                if (!force && e.target && e.target.id !== 'tempKeypadModal') {
                    return;
                }
            }
            if (!force && window._keypadOpenedAt && (Date.now() - window._keypadOpenedAt) < 400) {
                return;
            }

            const pointId = window.activeTempKeypadPointId;
            const date = currentPatrolDate || getTodayDateStr();
            const slot = patrolSlot || window.getAutoPatrolSlot();
            if (pointId && patrolTempRecords[date]?.[slot]?.[pointId]) {
                let curVal = String(patrolTempRecords[date][slot][pointId]).trim();
                if (curVal.endsWith('.')) {
                    curVal = curVal.slice(0, -1);
                    const nowTs = Date.now();
                    if (curVal === '') {
                        delete patrolTempRecords[date][slot][pointId];
                    } else {
                        patrolTempRecords[date][slot][pointId] = curVal;
                    }
                    patrolTempRecords[date][slot][`${pointId}_ts`] = nowTs;
                    safeSetLocal('work_cache_patrol_temp_records', patrolTempRecords);
                    window.syncTempSlotFieldToCloud(date, slot, {
                        [pointId]: curVal,
                        [`${pointId}_ts`]: nowTs
                    });
                    document.querySelectorAll(`#tempDisplay-${pointId}`).forEach(displayEl => {
                        displayEl.innerHTML = curVal ? `${curVal}<span class="text-[10px] font-bold text-slate-500 ml-0.5">°C</span>` : `---`;
                    });
                    window.updateTempProgressUI(date, slot);
                }
            }

            const modal = $('tempKeypadModal');
            if (modal) {
                modal.classList.add('hidden');
                modal.classList.remove('flex');
            }
            document.querySelectorAll('[id^="tempDisplay-"]').forEach(el => {
                el.classList.remove('ring-2', 'ring-blue-500', 'bg-blue-100/60', 'border-blue-500');
            });
        };


        window._tempCloudSyncTimers = window._tempCloudSyncTimers || {};
        window.onTempKeypadPress = (key) => {
            if (!_requirePatrolAccess()) return;
            const checkDate = currentPatrolDate || getTodayDateStr();
            if (_isPatrolHistoricalDate(checkDate) && !window.isAdminUnlocked?.()) {
                return window.showToast?.('🔒 過往歷史日期的測溫紀錄僅限管理員修改', true);
            }
            const nowTs = Date.now();
            window._lastTempInputTime = nowTs;

            const pointId = window.activeTempKeypadPointId || 'p1';
            const date = currentPatrolDate || getTodayDateStr();
            const slot = patrolSlot || window.getAutoPatrolSlot();

            if (!patrolTempRecords[date]) patrolTempRecords[date] = {};
            if (!patrolTempRecords[date][slot]) patrolTempRecords[date][slot] = {};

            let val = String(patrolTempRecords[date][slot][pointId] ?? '').trim();

            val = val.replace(/\..*$/, '').replace(/\D/g, '');
            if (key === 'CLEAR') {
                val = '';
            } else if (key === 'BACK') {
                val = val.slice(0, -1);
            } else if (/^\d+$/.test(String(key))) {
                const digit = String(key);
                if (val === '0') {
                    val = digit;
                } else if (val.length < 2) {
                    val += digit;
                }
            }

if (val === '') {
                delete patrolTempRecords[date][slot][pointId];
            } else {
                patrolTempRecords[date][slot][pointId] = val;
            }
            patrolTempRecords[date][slot][`${pointId}_ts`] = nowTs;

            window._schedulePatrolTempCacheSave?.();

const ptObj = RAW_TEMPERATURE_POINTS.find(p => p.id === pointId);
            const ptName = ptObj ? ptObj.name : pointId;
            const logTimerKey = `${date}|${slot}|${pointId}`;
            window._tempLogTimers = window._tempLogTimers || {};
            clearTimeout(window._tempLogTimers[logTimerKey]);
            window._tempLogTimers[logTimerKey] = setTimeout(() => {
                delete window._tempLogTimers[logTimerKey];
                const dateTag = date !== getTodayDateStr() ? `日期: ${date} · ` : '';
                if (val === '') {
                    window.writeGalleryLog('取消溫度', ptName, `${dateTag}時段: ${slot}`);
                } else {
                    window.writeGalleryLog('記錄溫度', ptName, `${dateTag}時段: ${slot} · 溫度: ${val}°C`);
                }
            }, 800);

            const popupDisplay = document.getElementById('tempKeypadCurrentDisplay');
            if (popupDisplay) {
                popupDisplay.textContent = val || '---';
            }

            document.querySelectorAll(`#tempDisplay-${pointId}`).forEach(displayEl => {
                displayEl.innerHTML = val ? `${val}<span class="text-[10px] font-bold text-slate-500 ml-0.5">°C</span>` : `---`;
                const rowCard = displayEl.parentElement;
                if (rowCard) {
                    rowCard.className = `py-1.5 px-2.5 rounded-xl border flex items-center justify-between cursor-pointer select-none transition-all ${val !== '' ? 'bg-slate-50 border-slate-200' : 'bg-white border-amber-300 shadow-2xs'}`;
                }
            });

            window.updateTempProgressUI(date, slot);

const syncVal = val;
            const queueKey = `${date}||${slot}`;
            window._pendingTempFields[queueKey] = {
                ...(window._pendingTempFields[queueKey] || {}),
                [pointId]: syncVal,
                [`${pointId}_ts`]: nowTs
            };
            savePendingTempFields();
            const timerKey = `${date}|${slot}|${pointId}`;
            clearTimeout(window._tempCloudSyncTimers[timerKey]);
            window._tempCloudSyncTimers[timerKey] = setTimeout(() => {
                delete window._tempCloudSyncTimers[timerKey];
                window.syncTempSlotFieldToCloud(date, slot, {
                    [pointId]: syncVal,
                    [`${pointId}_ts`]: nowTs
                });
            }, 250);
        };

        window.setPointTempRecorder = (val) => {
            if (!_requirePatrolAccess()) return;
            const checkDate = currentPatrolDate || getTodayDateStr();
            if (_isPatrolHistoricalDate(checkDate) && !window.isAdminUnlocked?.()) {
                return window.showToast?.('🔒 過往歷史日期的測溫紀錄僅限管理員修改', true);
            }
            const nowTs = Date.now();
            window._lastTempInputTime = nowTs;
            const date = currentPatrolDate || getTodayDateStr();
            const slot = patrolSlot || window.getAutoPatrolSlot();

            if (!patrolTempRecords[date]) patrolTempRecords[date] = {};
            if (!patrolTempRecords[date][slot]) patrolTempRecords[date][slot] = {};

            const cleanRecorder = String(val || '').trim();
            patrolTempRecords[date][slot]['recorder'] = cleanRecorder;
            patrolTempRecords[date][slot]['recorder_ts'] = nowTs;
            window._schedulePatrolTempCacheSave?.();

            const queueKey = `${date}||${slot}`;
            window._pendingTempFields[queueKey] = {
                ...(window._pendingTempFields[queueKey] || {}),
                recorder: cleanRecorder,
                recorder_ts: nowTs
            };
            savePendingTempFields();

            if (window._recorderSyncTimer) clearTimeout(window._recorderSyncTimer);
            window._recorderSyncTimer = setTimeout(() => {
                window.syncTempSlotFieldToCloud(date, slot, {
                    recorder: cleanRecorder,
                    recorder_ts: nowTs
                });
            }, 400);
        };

        window.updateTempProgressUI = (dateKey, slotKey) => {
            const d = dateKey || currentPatrolDate || getTodayDateStr();
            const s = slotKey || patrolSlot || window.getAutoPatrolSlot();
            const curSlotTemps = (patrolTempRecords[d] || {})[s] || {};
            const filledCount = RAW_TEMPERATURE_POINTS.filter(pt => {
                const v = curSlotTemps[pt.id];
                return v !== undefined && v !== null && String(v).trim() !== '';
            }).length;
            const total = RAW_TEMPERATURE_POINTS.length;

            if ($('tempModalProgress')) {
                $('tempModalProgress').innerText = `${filledCount}/${total}`;
            }
            if (window.updateFloatingTempBadgeUI) {
                window.updateFloatingTempBadgeUI();
            }
        };

        window.openTempModal = () => {
            if (!_requirePatrolAccess()) return;
            window.ensureTempModalsMounted();
            const modal = $('tempStatsModal');
            if (!modal) return;

            if (!currentPatrolDate) currentPatrolDate = getTodayDateStr();
            if (!patrolSlot) patrolSlot = window.getAutoPatrolSlot();

            if (!patrolTempRecords || typeof patrolTempRecords !== 'object' || Array.isArray(patrolTempRecords)) {
                patrolTempRecords = {};
            }
            if (!patrolTempRecords[currentPatrolDate] || typeof patrolTempRecords[currentPatrolDate] !== 'object') {
                patrolTempRecords[currentPatrolDate] = {};
            }
            if (!patrolTempRecords[currentPatrolDate][patrolSlot] || typeof patrolTempRecords[currentPatrolDate][patrolSlot] !== 'object') {
                patrolTempRecords[currentPatrolDate][patrolSlot] = {};
            }

            const floatBtn = $('floatingTempBtn');
            if (floatBtn) floatBtn.style.display = 'none';

            window.renderTempModalList();
            modal.classList.remove('hidden');
            modal.classList.add('flex');
        };

        window.closeTempModal = () => {
            window.closeTempKeypadModal(true);
            const modal = $('tempStatsModal');
            if (modal) {
                modal.classList.add('hidden');
                modal.classList.remove('flex');
            }
            const floatBtn = $('floatingTempBtn');
            if (floatBtn) floatBtn.style.display = '';
            window.updateFloatingTempBadgeUI?.();
        };

        window.updateFloatingTempBadgeUI = () => {
            const badge = $('floatingTempBadge');
            const inner = $('floatingTempInner');
            if (!badge || !inner) return;

            const date = currentPatrolDate || getTodayDateStr();
            const slot = patrolSlot || window.getAutoPatrolSlot();

            const curSlotTemps = (patrolTempRecords[date] || {})[slot] || {};
            const filledCount = RAW_TEMPERATURE_POINTS.filter(pt => {
                const val = curSlotTemps[pt.id];
                return val !== undefined && val !== null && String(val).trim() !== '';
            }).length;
            const total = RAW_TEMPERATURE_POINTS.length;

            badge.innerText = filledCount > 0 ? `${filledCount}/${total}` : '°C';
            if (filledCount === total && total > 0) {
                inner.className = "w-full h-full rounded-full bg-emerald-500 border-2 border-white flex flex-col items-center justify-center pt-0.5 shadow-sm";
            } else {
                inner.className = "w-full h-full rounded-full bg-[#38bdf8] border-2 border-white flex flex-col items-center justify-center pt-0.5 shadow-sm";
            }
        };

        window.renderTempModalList = () => {
            const list = $('tempModalList');
            if (!list) return;

            const date = currentPatrolDate || getTodayDateStr();
            const slot = patrolSlot || window.getAutoPatrolSlot();

            const curSlotTemps = (patrolTempRecords[date] || {})[slot] || {};
            const filled = RAW_TEMPERATURE_POINTS.filter(pt => {
                const val = curSlotTemps[pt.id];
                return val !== undefined && val !== null && String(val).trim() !== '';
            });

if ($('tempModalSlotLabel')) $('tempModalSlotLabel').innerText = slot;
            if ($('tempModalProgress')) $('tempModalProgress').innerText = `${filled.length}/${RAW_TEMPERATURE_POINTS.length}`;
            const recorderEl = $('tempModalRecorder');
            if (recorderEl && document.activeElement !== recorderEl) {
                const savedRec = curSlotTemps['recorder'] || '';
                const csList = ((Array.isArray(csMembersStore) && csMembersStore.length)
                    ? csMembersStore
                    : ['蔣開紅', '何雪芬', '黃美濃', '林浩霆', '黃永超', '李頌瑤', '譚建安', '甘永寧', '陳麗嬋', '姚桂菊', '嚴飛菲']
                ).filter(m => m !== '周靜儀');
                const allOptions = savedRec && !csList.includes(savedRec) ? [savedRec, ...csList] : csList;
                const optSig = allOptions.join('|');
                if (recorderEl.dataset.optSig !== optSig) {
                    recorderEl.dataset.optSig = optSig;
                    recorderEl.innerHTML = `<option value="">選擇客服人員</option>` +
                        allOptions.map(m => `<option value="${window.esc(m)}">${window.esc(m)}</option>`).join('');
                }
                if (recorderEl.value !== savedRec) recorderEl.value = savedRec;
            }

            const isKeypadOpen = window._keypadMode === 'temp' && !$('tempKeypadModal')?.classList.contains('hidden');

            const nextTempHtml = RAW_TEMPERATURE_POINTS.map(pt => {
                const tempVal = curSlotTemps[pt.id] !== undefined ? String(curSlotTemps[pt.id]).trim() : '';
                const hasVal = tempVal !== '';
                const isCurrentActive = isKeypadOpen && window.activeTempKeypadPointId === pt.id;

                return `
                <div onclick="window.selectTempPointTarget('${pt.id}', event)"
                     class="py-1.5 px-2.5 rounded-xl border flex items-center justify-between cursor-pointer select-none transition-colors ${hasVal ? 'bg-slate-50 border-slate-200' : 'bg-white border-amber-300 shadow-2xs'}">
                    <span class="text-xs font-black text-slate-800 truncate min-w-0 pr-2">${pt.name}</span>
                    <div id="tempDisplay-${pt.id}"
                         class="shrink-0 w-[4.5rem] h-7 bg-white border ${isCurrentActive ? 'border-blue-500 ring-2 ring-blue-500 bg-blue-100/60' : 'border-slate-300'} rounded-lg flex items-center justify-center font-mono font-black text-sm text-blue-700 select-none shadow-2xs">
                        ${hasVal ? `${tempVal}<span class="text-[10px] font-bold text-slate-500 ml-0.5">°C</span>` : `---`}
                    </div>
                </div>`;
            }).join('');
            if (list.dataset.renderSig !== nextTempHtml) {
                list.dataset.renderSig = nextTempHtml;
                list.innerHTML = nextTempHtml;
            }
        };
        window.getPatrolKey = (stall) => `${stall.floor}-${stall.id}`;

        window._tempWarnFlags = window._tempWarnFlags || {};

        window.getCsStaffList = (excludeChief = true) => {
            const fallback = ['周靜儀', '蔣開紅', '何雪芬', '黃美濃', '林浩霆', '黃永超', '李頌瑤', '譚建安', '甘永寧', '陳麗嬋', '姚桂菊', '嚴飛菲'];
            const list = (Array.isArray(csMembersStore) && csMembersStore.length) ? csMembersStore : fallback;
            return excludeChief ? list.filter(m => m !== '周靜儀') : [...list];
        };

        window.openSharedCsStaffPickerModal = ({ title = '👤 請選擇客服人員', titleCls = 'text-slate-800', descHtml = '', selected = '', excludeChief = true, onSelect, footerHtml = '' } = {}) => {
            document.getElementById('sharedCsStaffPickerModal')?.remove();
            window._sharedCsStaffOnSelect = onSelect;
            const csList = window.getCsStaffList(excludeChief);
            const btnsHtml = csList.map(name => {
                const isSel = selected === name;
                return `
                <button type="button" onclick="const fn = window._sharedCsStaffOnSelect; document.getElementById('sharedCsStaffPickerModal')?.remove(); fn?.('${window.jsAttr(name)}');"
                    class="py-2.5 px-2 rounded-xl text-xs font-black border transition-all active:scale-95 ${isSel ? 'bg-blue-600 text-white border-blue-600 shadow-md' : 'bg-slate-50 hover:bg-blue-50 text-slate-700 border-slate-200'}">
                    👤 ${window.esc(name)}
                </button>`;
            }).join('');

            const modalHtml = `
            <div id="sharedCsStaffPickerModal" class="fixed inset-0 bg-slate-900/65 backdrop-blur-xs z-[10060] flex items-center justify-center p-4" onclick="if(event.target === this) this.remove();">
                <div class="bg-white rounded-2xl p-4 w-full max-w-[330px] shadow-2xl border border-slate-200 animate-pop-in" onclick="event.stopPropagation()">
                    <div class="flex items-center justify-between pb-2 mb-2.5 border-b border-slate-100">
                        <h3 class="font-black text-sm ${titleCls} flex items-center gap-1">${title}</h3>
                        <button type="button" onclick="document.getElementById('sharedCsStaffPickerModal')?.remove()" class="text-slate-400 hover:text-slate-600 px-1 text-sm font-black">✕</button>
                    </div>
                    ${descHtml ? `<p class="text-[11px] font-bold text-slate-600 mb-2.5 leading-relaxed">${descHtml}</p>` : ''}
                    <div class="grid grid-cols-3 gap-2">${btnsHtml}</div>
                    ${footerHtml}
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
        };

        window.openTempRecorderStaffModal = (stageLabel = '50%', remainTemps = 12) => {
            const date = currentPatrolDate || getTodayDateStr();
            const slot = patrolSlot || window.getAutoPatrolSlot();
            const curRecorder = String(((patrolTempRecords[date] || {})[slot] || {})['recorder'] || '').trim();
            const tempStatusNote = remainTemps > 0
                ? `另外本時段溫度尚有 <strong class="text-rose-600">${remainTemps} 個測溫點</strong> 未填`
                : `本時段 12 個測溫點已填寫完成`;
            window.openSharedCsStaffPickerModal({
                title: `⚠️ 剔檔已達 ${stageLabel} · 請選擇客服人員`,
                titleCls: 'text-rose-600',
                descHtml: `【${slot}】溫度表的「記錄者姓名」目前為空白，請直接點選負責客服人員（${tempStatusNote}）：`,
                selected: curRecorder,
                excludeChief: true,
                onSelect: (name) => window.selectTempRecorderFromPopup(name),
                footerHtml: `
                    <div class="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                        <button type="button" onclick="document.getElementById('sharedCsStaffPickerModal')?.remove(); window.openTempModal();"
                            class="flex-1 py-2 rounded-xl text-xs font-black text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 active:scale-95">
                            🌡️ 前往填寫溫度表
                        </button>
                        <button type="button" onclick="document.getElementById('sharedCsStaffPickerModal')?.remove()"
                            class="px-3 py-2 rounded-xl text-xs font-bold text-slate-500 bg-slate-100 hover:bg-slate-200 active:scale-95">
                            稍後再選
                        </button>
                    </div>`
            });
        };

        window.selectTempRecorderFromPopup = (name) => {
            window.setPointTempRecorder(name);
            const recEl = $('tempModalRecorder');
            if (recEl) recEl.value = name;
            window.showToast(`✅ 已設定溫度記錄客服：${name}`);
        };

        window.checkPatrolTempCompletionReminder = (filledCount, totalCount, userFilledCount = 0) => {
            if (!totalCount) return;
            const date = currentPatrolDate || getTodayDateStr();
            const slot = patrolSlot || window.getAutoPatrolSlot();

            const curSlotTemps = (patrolTempRecords[date] || {})[slot] || {};
            const tempFilled = RAW_TEMPERATURE_POINTS.filter(pt => {
                const v = curSlotTemps[pt.id];
                return v !== undefined && v !== null && String(v).trim() !== '';
            }).length;
            const totalTemps = RAW_TEMPERATURE_POINTS.length; // 12 個
            const curRecorder = String(curSlotTemps['recorder'] || '').trim();

            const isTempIncomplete = tempFilled < totalTemps;
            const isNameBlank = !curRecorder;

            if (!isTempIncomplete && !isNameBlank) return;

            const remainTemps = totalTemps - tempFilled;
            const pct = Math.round((filledCount / totalCount) * 100);
            const halfKey = `${date}_${slot}_50`;
            const fullKey = `${date}_${slot}_100`;

            if (filledCount >= totalCount) {
                if (!window._tempWarnFlags[fullKey]) {
                    window._tempWarnFlags[fullKey] = true;

if ('speechSynthesis' in window) {
                        try {
                            window.speechSynthesis.cancel();
                            const utt = new SpeechSynthesisUtterance(isNameBlank ? '剔檔已完成，請選擇客服人員並填寫本時段溫度' : '剔檔已完成，請填寫本時段溫度');
                            if (window._lockedDeviceVoice) utt.voice = window._lockedDeviceVoice;
                            utt.lang = window._hasCantoneseVoice === false ? 'zh-CN' : 'zh-HK';
                            window.speechSynthesis.speak(utt);
                        } catch(e) {
                            console.error('完成提醒語音播報失敗:', e);
                        }
                    }

                    if (isNameBlank) {
                        window.openTempRecorderStaffModal('100%', remainTemps);
                    } else {
                        window.showConfirm(
                            '🌡️ 提醒：測溫尚未完成',
                            `🎉【${slot}】剔檔已全數完成！\n但本時段溫度尚有 ${remainTemps} 個測溫點未填寫（目前 ${tempFilled}/${totalTemps}），是否現在填寫？`,
                            () => {
                                window.openTempModal();
                            }
                        );
                    }
                }
                return;
            }

            if (pct >= 50 && pct < 100) {
                if (!window._tempWarnFlags[halfKey]) {
                    window._tempWarnFlags[halfKey] = true;

                    if (isNameBlank) {
                        window.openTempRecorderStaffModal('50%', remainTemps);
                    } else {
                        window.showToast(`⚠️ 巡查已過半！【${slot}】溫度尚有 ${remainTemps} 個點未填`, true);
                    }

                    const floatBtn = $('floatingTempBtn');
                    if (floatBtn) {
                        floatBtn.classList.add('ring-4', 'ring-rose-500', 'animate-bounce');
                        setTimeout(() => {
                            floatBtn.classList.remove('ring-4', 'ring-rose-500', 'animate-bounce');
                        }, 5000);
                    }
                }
            }
        };

        window.getPatrolStatus = (stall, slot) => {
            const dateRecords = patrolHistoryStore[currentPatrolDate] || {};
            return dateRecords[window.getPatrolKey(stall)]?.[slot || patrolSlot] || "";
        };

window.autoSyncClosedStallsToPatrol = async (silent = true, skipRender = false) => {
    if (!_canAccessPatrol()) return;
    const todayStr = getTodayDateStr();
    const isHistoricalDate = currentPatrolDate < todayStr;

    if (!patrolHistoryStore[currentPatrolDate]) {
        patrolHistoryStore[currentPatrolDate] = {};
    }

    const validClosedPhotos = (galleryItems || []).filter(item => {
        if (isHistoricalDate) {
            if (item.isDeleted && item.isManualDeleted === true) return false;
        } else {
            if (item.isDeleted) return false;
        }
        const cat = item.category || '';
        if (cat !== '提早收工' && cat !== '清潔' && cat !== '收工') return false;
        if (!item.createdAt) return false;
        const itemDateStr = window.formatDateStrHK ? window.formatDateStrHK(item.createdAt) : '';
        return itemDateStr === currentPatrolDate;
    });

    const currentExpectedMap = new Map();

    if (true) {
        validClosedPhotos.forEach(photo => {
            const title = (photo.title || '').trim().replace(/^#/, '');
            const photoTime = photo.time || '12:00';
            const [phH, phM] = photoTime.split(':').map(Number);
            const photoMins = (isNaN(phH) ? 12 : phH) * 60 + (isNaN(phM) ? 0 : phM);

            const matchedStalls = window.getPatrolStalls().filter(s => {
                const sId = s.id.trim();
                if (title.toUpperCase() === sId.toUpperCase()) return true;
                let titlePrefix = '';
                if (/^1-/i.test(title)) titlePrefix = '一樓';
                else if (/^R-?/i.test(title)) titlePrefix = '地下';
                else if (/^J-?/i.test(title)) titlePrefix = '花園仔';

                if (!titlePrefix && !photo.floor) return false;

const sNumMatch = sId.match(/^(?:1-|[RJ]-?)?0*(\d+)/i);
                const titleNumMatch = title.match(/^(?:1-|[RJ]-?)?0*(\d+)/i);
                const sNum = sNumMatch ? sNumMatch[1] : '';
                const titleNum = titleNumMatch ? titleNumMatch[1] : '';
                if (sNum && titleNum && sNum === titleNum) {
                    if (titlePrefix) return s.floor === titlePrefix;
                    if (photo.floor) return s.floor === photo.floor || s.floor.includes(photo.floor);
                }
                return false;
            });

            matchedStalls.forEach(stall => {
                const k = window.getPatrolKey(stall);
                if (!currentExpectedMap.has(k)) currentExpectedMap.set(k, new Map());

                PATROL_TIME_SLOTS.forEach(slotKey => {
                    const slotMins = PATROL_SLOT_MINUTES[slotKey] || 720;
                    if (slotMins + 45 >= photoMins) {
                        currentExpectedMap.get(k).set(slotKey, `${photoTime} ${photo.category}`);
                    }
                });
            });
        });
    }

    const dayRecords = patrolHistoryStore[currentPatrolDate];
    let changed = false;
    let autoFilledCount = 0;
    const affectedStallSlots = [];
    const syncTs = Date.now();

    if (!isHistoricalDate && window._galleryCloudLoaded && !window._galleryLastSnapshotFromCache) {
        Object.keys(dayRecords).forEach(stallKey => {
            PATROL_TIME_SLOTS.forEach(slotKey => {
                const reasonKey = `${slotKey}_reason`;
                const lockedKey = `${slotKey}_locked`;
                const tsKey = `${slotKey}_ts`;
                const hasAutoReason = !!dayRecords[stallKey]?.[reasonKey];
                const isUserLocked = !!dayRecords[stallKey]?.[lockedKey];

                const isStillValid = currentExpectedMap.has(stallKey) && currentExpectedMap.get(stallKey).has(slotKey);
                
                if (!isStillValid && hasAutoReason && !isUserLocked) {
                    if (dayRecords[stallKey][slotKey] === '0') {
                        dayRecords[stallKey][slotKey] = '';
                    }
                    dayRecords[stallKey][reasonKey] = '';
                    dayRecords[stallKey][tsKey] = syncTs;
                    changed = true;
                    affectedStallSlots.push({ stallKey, slotKey });
                }
            });
        });
    }

    currentExpectedMap.forEach((slots, stallKey) => {
        if (!dayRecords[stallKey]) dayRecords[stallKey] = {};
        slots.forEach((reasonStr, slotKey) => {
            const reasonKey = `${slotKey}_reason`;
            const lockedKey = `${slotKey}_locked`;
            const tsKey = `${slotKey}_ts`;
            const curVal = dayRecords[stallKey][slotKey];
            const isUserLocked = !!dayRecords[stallKey][lockedKey];

            if (!curVal && !isUserLocked) {
                dayRecords[stallKey][slotKey] = '0';
                dayRecords[stallKey][reasonKey] = reasonStr;
                dayRecords[stallKey][tsKey] = syncTs;
                autoFilledCount++;
                changed = true;
                affectedStallSlots.push({ stallKey, slotKey });
            }
        });
    });

    if (changed) {
        patrolState = patrolHistoryStore[currentPatrolDate];
safeSetLocal('work_cache_patrol_history', patrolHistoryStore);

        affectedStallSlots.forEach(({ stallKey, slotKey }) => {
            if (window.enqueuePatrolSync) window.enqueuePatrolSync(currentPatrolDate, stallKey, slotKey);
        });
        if (window.resumePatrolUploadQueue) window.resumePatrolUploadQueue(false);

if (!skipRender && !$('patrolPage')?.classList.contains('hidden')) {
            window.renderPatrol();
        }
    }
    return autoFilledCount;
};

window._patrolPendingQueue = getLocal('work_pending_patrol_queue', {});
window._isSyncingPatrol = false;
window._hasMorePatrolToSync = false;

window.getPendingPatrolCount = () => {
    let count = 0;
    Object.values(window._patrolPendingQueue || {}).forEach(dateMap => {
        Object.values(dateMap || {}).forEach(stallSlots => {
            count += Object.keys(stallSlots || {}).length;
        });
    });
    return count;
};

window.enqueuePatrolSync = (dateKey, stallKey, targetSlot = null) => {
    const stallData = patrolHistoryStore[dateKey]?.[stallKey] || {};
    if (!window._patrolPendingQueue[dateKey]) window._patrolPendingQueue[dateKey] = {};
    if (!window._patrolPendingQueue[dateKey][stallKey]) window._patrolPendingQueue[dateKey][stallKey] = {};

    const slotsToEnqueue = targetSlot ? [targetSlot] : PATROL_TIME_SLOTS;
    const nowTs = Date.now();

    slotsToEnqueue.forEach(sSlot => {
        const slotTs = stallData[`${sSlot}_ts`] || nowTs;
        window._patrolPendingQueue[dateKey][stallKey][sSlot] = {
            val: stallData[sSlot] || '',
            locked: !!stallData[`${sSlot}_locked`],
            reason: stallData[`${sSlot}_reason`] || '',
            user: stallData[`${sSlot}_user`] || '',
            ts: slotTs
        };
    });

    safeSetLocal('work_pending_patrol_queue', window._patrolPendingQueue);
};

window._patrolRetryTimer = null;

window.resumePatrolUploadQueue = async (showOnlineToast = false) => {
    if (!navigator.onLine || !currentUser || !db) return;
    if (window._patrolQuotaBlockedUntil && Date.now() < window._patrolQuotaBlockedUntil) return;
    if (window.getPendingPatrolCount() === 0) return;

    if (window._isSyncingPatrol) {
        window._hasMorePatrolToSync = true;
        return;
    }

    if (window._patrolRetryTimer) {
        clearTimeout(window._patrolRetryTimer);
        window._patrolRetryTimer = null;
    }

    window._isSyncingPatrol = true;

    try {
        do {
            window._hasMorePatrolToSync = false;
            const snapshotQueue = JSON.parse(JSON.stringify(window._patrolPendingQueue || {}));
            let batchCount = 0;
            const batch = writeBatch(db);

            Object.keys(snapshotQueue).forEach(dKey => {
                const stalls = snapshotQueue[dKey] || {};
                const dateRef = cfgDoc(`patrol_history_${dKey}`);

                if (stalls._CLEAR_ALL_DAY_) {
                    if (!window.isAdminUnlocked?.()) {
                        delete window._patrolPendingQueue?.[dKey]?._CLEAR_ALL_DAY_;
                        return;
                    }
                    const hasNewerStallEdits = Object.keys(stalls).some(k => k !== '_CLEAR_ALL_DAY_');
                    batch.set(dateRef, { [dKey]: {}, _clearedAt: stalls._CLEAR_ALL_DAY_.ts }, { merge: false });
                    batchCount++;
                    if (hasNewerStallEdits) {
                        window._hasMorePatrolToSync = true;
                        return;
                    }
                    return;
                }

const datePayload = {};
                Object.keys(stalls).forEach(sKey => {
                    const slots = stalls[sKey] || {};
                    datePayload[sKey] = {};
                    Object.keys(slots).forEach(slotName => {
                        const item = slots[slotName];
                        datePayload[sKey][slotName] = item.val || '';
                        datePayload[sKey][`${slotName}_locked`] = !!item.locked;
                        datePayload[sKey][`${slotName}_reason`] = item.reason || '';
                        datePayload[sKey][`${slotName}_user`] = item.user || '';
                        datePayload[sKey][`${slotName}_ts`] = item.ts;
                        batchCount++;
                    });
                });

                if (Object.keys(datePayload).length > 0) {
                    batch.set(dateRef, { [dKey]: datePayload }, { merge: true });
                }
            });

            if (batchCount === 0) break;

            await batch.commit();

            Object.keys(snapshotQueue).forEach(dKey => {
                const stalls = snapshotQueue[dKey] || {};
                if (stalls._CLEAR_ALL_DAY_) {
                    if (window._patrolPendingQueue?.[dKey]?._CLEAR_ALL_DAY_?.ts <= stalls._CLEAR_ALL_DAY_.ts) {
                        delete window._patrolPendingQueue[dKey]._CLEAR_ALL_DAY_;
                    }
                    const remainingKeys = Object.keys(window._patrolPendingQueue[dKey] || {});
                    if (remainingKeys.length > 0) window._hasMorePatrolToSync = true;
                    return;
                }
                Object.keys(stalls).forEach(sKey => {
                    if (sKey === '_CLEAR_ALL_DAY_') return;
                    const slots = stalls[sKey] || {};
                    Object.keys(slots).forEach(slotName => {
                        const uploadedTs = slots[slotName].ts;
                        const currentPending = window._patrolPendingQueue?.[dKey]?.[sKey]?.[slotName];
                        if (currentPending && currentPending.ts <= uploadedTs) {
                            delete window._patrolPendingQueue[dKey][sKey][slotName];
                        }
                    });
                    if (window._patrolPendingQueue[dKey]?.[sKey] && Object.keys(window._patrolPendingQueue[dKey][sKey]).length === 0) {
                        delete window._patrolPendingQueue[dKey][sKey];
                    }
                });
                if (window._patrolPendingQueue[dKey] && Object.keys(window._patrolPendingQueue[dKey]).length === 0) {
                    delete window._patrolPendingQueue[dKey];
                }
            });

            safeSetLocal('work_pending_patrol_queue', window._patrolPendingQueue);

            if (showOnlineToast && window.getPendingPatrolCount() === 0) {
                window.showToast(`✅ 離線剔檔紀錄（${batchCount} 筆）已自動同步至雲端！`);
            }
        } while (window._hasMorePatrolToSync && navigator.onLine);
window._patrolRetryCount = 0;
    } catch (e) {
        console.error('剔檔網路同步失敗:', e);
        const isQuotaErr = e?.code === 'resource-exhausted' || /resource[-_]?exhausted|quota|429/i.test(String(e?.message || e || ''));
        const nonRetryable = e?.code === 'permission-denied' || e?.code === 'invalid-argument';
        if (isQuotaErr) {
            window._patrolQuotaBlockedUntil = Date.now() + 60000;
            window.showToast('⚠️ 雲端配額已達上限，剔檔已暫存本機並暫停重試', true);
        } else if (nonRetryable) {
            window._patrolRetryBlocked = true;
            window.showToast(`⚠️ 剔檔雲端寫入遭拒絕 (${e.code})，已停止重試`, true);
        } else {
            window._patrolRetryCount = (window._patrolRetryCount || 0) + 1;
        }
    } finally {
        window._isSyncingPatrol = false;
        const quotaCooling = window._patrolQuotaBlockedUntil && Date.now() < window._patrolQuotaBlockedUntil;
        if (!window._patrolRetryBlocked && !quotaCooling && window.getPendingPatrolCount() > 0 && navigator.onLine && (window._patrolRetryCount || 0) <= 6) {
            const delayMs = Math.min(60000, 2000 * Math.pow(2, Math.max(0, (window._patrolRetryCount || 1) - 1)));
            if (window._patrolRetryTimer) clearTimeout(window._patrolRetryTimer);
            window._patrolRetryTimer = setTimeout(() => window.resumePatrolUploadQueue(false), delayMs);
        }
    }
};

window.syncPatrolStallToCloud = async (dateKey, stallKey, slotKey = null) => {
    window.enqueuePatrolSync(dateKey, stallKey, slotKey);
    await window.resumePatrolUploadQueue(false);
};

window._lastPatrolTapKey = '';
window._lastPatrolTapTime = 0;

window.setPatrolStatus = (stall, status, slot) => {
    if (!_requirePatrolAccess()) return;
    if (_isPatrolHistoricalDate(currentPatrolDate) && !window.isAdminUnlocked?.()) {
        return window.showToast?.('🔒 過往歷史日期的巡查紀錄僅限管理員修改', true);
    }
    const targetSlot = slot || patrolSlot;
    const key = window.getPatrolKey(stall);

    const existingRec = patrolHistoryStore?.[currentPatrolDate]?.[key];
    const existingLocked = !!existingRec?.[`${targetSlot}_locked`];
    const existingUser = String(existingRec?.[`${targetSlot}_user`] || '').trim();
    const curUserStr = String((typeof sysUserName !== 'undefined' ? sysUserName : '') || '').trim();
    if (existingLocked && existingUser && curUserStr && existingUser !== curUserStr && !window.isAdminUnlocked?.()) {
        return window.showToast?.(`🔒 此紀錄已由「${existingUser}」鎖定，僅限管理員修改`, true);
    }

    const nowMs = Date.now();
    const tapId = `${currentPatrolDate}_${key}_${targetSlot}_${status}`;
    if (window._lastPatrolTapKey === tapId && (nowMs - window._lastPatrolTapTime) < 350) {
        return;
    }
    window._lastPatrolTapKey = tapId;
    window._lastPatrolTapTime = nowMs;

    if (!patrolHistoryStore[currentPatrolDate]) {
        patrolHistoryStore[currentPatrolDate] = {};
    }
    if (!patrolHistoryStore[currentPatrolDate][key]) {
        patrolHistoryStore[currentPatrolDate][key] = {};
    }

    const currentVal = patrolHistoryStore[currentPatrolDate][key][targetSlot];
    const isCancelling = (currentVal === status);

if (isCancelling) {
        patrolHistoryStore[currentPatrolDate][key][targetSlot] = '';
        patrolHistoryStore[currentPatrolDate][key][`${targetSlot}_locked`] = true;
        patrolHistoryStore[currentPatrolDate][key][`${targetSlot}_reason`] = '';
        patrolHistoryStore[currentPatrolDate][key][`${targetSlot}_user`] = '';
        patrolHistoryStore[currentPatrolDate][key][`${targetSlot}_ts`] = nowMs;

        window.showToast(navigator.onLine ? `已取消 ${stall.floor} ${stall.id}` : `💾 已取消 ${stall.id} (離線待同步)`);
const datePrefix = currentPatrolDate !== getTodayDateStr() ? `日期: ${currentPatrolDate} · ` : '';
        window.writeGalleryLog('取消剔檔', `${stall.floor} ${stall.id}`, `${datePrefix}時段: ${targetSlot}`);
    } else {
        patrolHistoryStore[currentPatrolDate][key][targetSlot] = status;
        patrolHistoryStore[currentPatrolDate][key][`${targetSlot}_locked`] = true; 
        patrolHistoryStore[currentPatrolDate][key][`${targetSlot}_reason`] = '';
        patrolHistoryStore[currentPatrolDate][key][`${targetSlot}_user`] = sysUserName || '';
        patrolHistoryStore[currentPatrolDate][key][`${targetSlot}_ts`] = nowMs;

        const desc = status === 'A' ? 'A (檔主)' : status === '1' ? '1 (協作人)' : '0 (無人)';
        const statusName = status === 'A' ? '檔主' : status === '1' ? '協作人' : '無人';
        window.showToast(navigator.onLine ? `${stall.id}：${desc}` : `💾 ${stall.id}：${desc} (離線已存)`);
const datePrefix = currentPatrolDate !== getTodayDateStr() ? `日期: ${currentPatrolDate} · ` : '';
        window.writeGalleryLog('剔檔標記', `${stall.floor} ${stall.id}`, `${datePrefix}時段: ${targetSlot} · 狀態: [${status}] ${statusName}`);
      
       if ('speechSynthesis' in window) {
            try {
                if (window._speechSpeakTimer) {
                    clearTimeout(window._speechSpeakTimer);
                    window._speechSpeakTimer = null;
                }
                window.speechSynthesis.cancel();

                const cleanNum = String(stall.id).replace(/^[A-Za-z0-9]-?/, '').replace(/^0+/, '') || String(stall.id).replace(/\D/g, '').replace(/^0+/, '');
                const speechText = `${stall.floor} ${cleanNum}號 ${statusName}`;
                const utt = new SpeechSynthesisUtterance(speechText);

                utt.rate = 1.05;
                utt.pitch = 1.0;

                const applyVoiceAndSpeak = () => {
    const getBestVoice = () => {
        if (window._lockedDeviceVoice) return window._lockedDeviceVoice;

        const voices = window.speechSynthesis.getVoices() || [];
        if (!voices.length) return null;

        const cantonese = voices.find(v => {
            const l = (v.lang || '').toLowerCase();
            const n = (v.name || '').toLowerCase();
            return l === 'zh-hk' || l === 'zh-mo' || l.startsWith('yue') ||
                   n.includes('cantonese') || n.includes('hong kong') || n.includes('粵') || n.includes('廣東');
        });

        if (cantonese) {
            window._lockedDeviceVoice = cantonese;
            window._hasCantoneseVoice = true;
            return cantonese;
        }

        const mandarin = voices.find(v => {
            const l = (v.lang || '').toLowerCase();
            const n = (v.name || '').toLowerCase();
            return l.includes('zh') || l.includes('cmn') || n.includes('chinese') || n.includes('普通話') || n.includes('國語');
        });

        if (mandarin) {
            window._lockedDeviceVoice = mandarin;
            window._hasCantoneseVoice = false;
            return mandarin;
        }

        return null;
    };

    const targetVoice = getBestVoice();

    if (targetVoice) {
        utt.voice = targetVoice;
        utt.lang = targetVoice.lang;
    } else {
        utt.lang = window._hasCantoneseVoice === false ? 'zh-CN' : 'zh-HK';
    }

    window.speechSynthesis.speak(utt);
};

window._speechSpeakTimer = setTimeout(applyVoiceAndSpeak, 50);
            } catch(e) {
                console.warn("語音播報失敗:", e);
            }
        }
    }

patrolState = patrolHistoryStore[currentPatrolDate] || {};
    window._schedulePatrolHistoryCacheSave?.();

    window.enqueuePatrolSync(currentPatrolDate, key, targetSlot);
    if (typeof window.updateSinglePatrolCardUI === 'function') {
        window.updateSinglePatrolCardUI(stall);
    } else {
        window.renderPatrol();
    }
    window.resumePatrolUploadQueue(false);

    if (!isCancelling && typeof window.checkPatrolTempCompletionReminder === 'function') {
        const allStalls = window.getPatrolStalls();
        const totalCount = allStalls.length;
        const dayMap = patrolHistoryStore[currentPatrolDate] || {};
        const filledCount = allStalls.filter(s => !!dayMap[window.getPatrolKey(s)]?.[targetSlot]).length;
        const userFilledCount = allStalls.filter(s => {
            const rec = dayMap[window.getPatrolKey(s)];
            return rec && !!rec[targetSlot] && rec[`${targetSlot}_user`] === sysUserName;
        }).length;
        window.checkPatrolTempCompletionReminder(filledCount, totalCount, userFilledCount);
    }
};
        window.updatePatrolDateInputUI = () => {
            const parts = currentPatrolDate.split('-');
            if (parts.length === 3) {
                if ($('patrol_year'))$('patrol_year').innerText = parts[0];
                if ($('patrol_month'))$('patrol_month').innerText = parts[1];
                if ($('patrol_day'))$('patrol_day').innerText = parts[2];
            }
        };

        window.setPatrolDate = (dateKey) => {
            if (!_requirePatrolAccess()) return;
            currentPatrolDate = dateKey;
            if (window.listenPatrolDateDoc) {
                window.listenPatrolDateDoc(dateKey);
            }
            patrolState = patrolHistoryStore[currentPatrolDate] || {};
            patrolFocusIndex = 0;
            window.closeTempKeypadModal?.(true);
            window.updatePatrolDateInputUI();
            $('patrolCalendarPopover')?.classList.add('hidden');
            
            if (typeof window.applyAutoPatrolSlot === 'function') {
                window.applyAutoPatrolSlot(true, true);
            }

            window.autoSyncClosedStallsToPatrol(true, true);
            window.renderPatrol();
            if ($('tempStatsModal') && !$('tempStatsModal').classList.contains('hidden')) {
                window.renderTempModalList();
            }
            window.updateFloatingTempBadgeUI?.();
            window.showToast(`📅 已載入 ${dateKey} 巡查記錄`);
        };

        window.togglePatrolCalendar = (e) => {
            if (e) e.stopPropagation();
            const popover = $('patrolCalendarPopover');
            if (!popover) return;
            if (popover.classList.contains('hidden')) {
                const parts = currentPatrolDate.split('-');
                if (parts.length === 3) {
                    patrolCalViewYear = parseInt(parts[0], 10);
                    patrolCalViewMonth = parseInt(parts[1], 10) - 1;
                }
                window.renderPatrolCalendarGrid();
                popover.classList.remove('hidden');
            } else {
                popover.classList.add('hidden');
            }
        };

        window.changePatrolCalMonth = (delta, e) => {
            if (e) e.stopPropagation();
            patrolCalViewMonth += delta;
            if (patrolCalViewMonth < 0) {
                patrolCalViewMonth = 11;
                patrolCalViewYear--;
            } else if (patrolCalViewMonth > 11) {
                patrolCalViewMonth = 0;
                patrolCalViewYear++;
            }
            window.renderPatrolCalendarGrid();
        };

window.clearTodayPatrolData = (e) => {
    if (e) e.stopPropagation();
    if (!_requirePatrolAccess()) return;
    const targetDate = currentPatrolDate || getTodayDateStr();
    if (_isPatrolHistoricalDate(targetDate)) {
        return window.showToast?.('🔒 嚴禁清空過往歷史巡查紀錄', true);
    }
    if (!window.isAdminUnlocked?.()) {
        if (typeof window.openAdminAuthModal === 'function') {
            window.openAdminAuthModal({
                title: '管理員驗證（清除當日全部巡查紀錄）',
                forcePrompt: true,
                onSuccess: () => window.clearTodayPatrolData()
            });
        } else {
            window.showToast?.('🔒 清空當日巡查紀錄僅限管理員操作', true);
        }
        return;
    }
    const doClearPatrol = () => {
        const clearTs = Date.now();

        if (!window._patrolPendingQueue) window._patrolPendingQueue = {};
        window._patrolPendingQueue[targetDate] = {
            _CLEAR_ALL_DAY_: { ts: clearTs }
        };
        safeSetLocal('work_pending_patrol_queue', window._patrolPendingQueue);

        delete patrolHistoryStore[targetDate];
        patrolState = {};
        patrolFocusIndex = 0;
        Object.keys(window._tempWarnFlags || {}).forEach(k => {
            if (k.startsWith(`${targetDate}_`)) delete window._tempWarnFlags[k];
        });
        safeSetLocal('work_cache_patrol_history', patrolHistoryStore);

        window.resumePatrolUploadQueue(false);

        $('patrolCalendarPopover')?.classList.add('hidden');
        window.updatePatrolDateInputUI();
        window.renderPatrol();
        window.writeGalleryLog('清空剔檔', targetDate, '清空該日全部巡查紀錄');
        window.showToast(`已清除 ${targetDate} 全部剔檔記錄`);
    };
    if (typeof window.showConfirm === 'function') {
        window.showConfirm('清除全部剔檔記錄', `確定要清除【${targetDate}】全部剔檔記錄？\n此操作會同步到雲端，且無法復原。`, doClearPatrol);
    } else {
        doClearPatrol();
    }
};
        window.patrolJumpToToday = (e) => {
    if (e) e.stopPropagation();
    const todayStr = getTodayDateStr();
    const parts = todayStr.split('-');
    patrolCalViewYear = parseInt(parts[0], 10);
    patrolCalViewMonth = parseInt(parts[1], 10) - 1;
    window.setPatrolDate(todayStr);
    window.showToast(`已跳到今天：${todayStr}`);
};

        window.renderPatrolCalendarGrid = () => {
            const titleEl = $('patrolCalMonthTitle');
            const gridEl = $('patrolCalDaysGrid');
            if (!titleEl || !gridEl) return;

            titleEl.innerText = `${patrolCalViewYear}年 ${patrolCalViewMonth + 1}月`;
            gridEl.innerHTML = '';

            const todayStr = getTodayDateStr();
            const firstDayIndex = new Date(patrolCalViewYear, patrolCalViewMonth, 1).getDay();
            const totalDays = new Date(patrolCalViewYear, patrolCalViewMonth + 1, 0).getDate();

            const frag = document.createDocumentFragment();
            for (let i = 0; i < firstDayIndex; i++) {
                const emptyCell = document.createElement('div');
                emptyCell.className = 'h-8';
                frag.appendChild(emptyCell);
            }

            for (let day = 1; day <= totalDays; day++) {
                const mStr = String(patrolCalViewMonth + 1).padStart(2, '0');
                const dStr = String(day).padStart(2, '0');
                const cellDateKey = `${patrolCalViewYear}-${mStr}-${dStr}`;

                const isSelected = (cellDateKey === currentPatrolDate);
                const isToday = (cellDateKey === todayStr);

const recordsForDate = patrolHistoryStore[cellDateKey] || {};
                const hasSavedRecord = Object.keys(recordsForDate).some(k =>
                    PATROL_TIME_SLOTS.some(slot => Boolean(recordsForDate[k]?.[slot]))
                );

                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = `h-8 w-full rounded-xl flex flex-col items-center justify-center relative font-bold transition-colors ${
                    isSelected
                        ? 'bg-blue-600 text-white shadow-md shadow-blue-500/30'
                        : isToday
                            ? 'border-2 border-blue-500 text-blue-600 hover:bg-blue-50'
                            : 'hover:bg-slate-100 text-slate-800'
                }`;

                btn.innerHTML = `<span class="text-xs leading-none">${day}</span>${
                    hasSavedRecord
                        ? `<span class="w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-amber-300' : 'bg-emerald-500'} absolute bottom-1"></span>`
                        : ''
                }`;

                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    window.setPatrolDate(cellDateKey);
                });

                frag.appendChild(btn);
            }
            gridEl.appendChild(frag);
        };

        window.filterPatrolFloor = (flr) => {
            patrolFloor = flr;
            patrolFocusIndex = 0;

            const mapKeys = {
                'ALL': { id: 'all', idx: 0 },
                '花園仔': { id: 'garden', idx: 1 },
                '地下': { id: 'fish', idx: 2 },
                '一樓': { id: 'first', idx: 3 }
            };

            const target = mapKeys[flr] || mapKeys['ALL'];

            const thumb = $('floorSliderThumb');
            if (thumb) {
                thumb.style.transform = `translateX(${target.idx * 100}%)`;
            }

['all', 'garden', 'fish', 'first'].forEach(f => {
                const btn = $(`patrol-flt-${f}`);
                if (btn) {
                    const isSelected = (f === target.id);
                    btn.className = isSelected
                        ? "relative z-10 flex-1 text-center text-[12.5px] font-black text-white transition-colors duration-200 leading-none py-1 flex items-center justify-center pointer-events-auto"
                        : "relative z-10 flex-1 text-center text-[12.5px] font-bold text-slate-600 hover:text-slate-900 transition-colors duration-200 leading-none py-1 flex items-center justify-center pointer-events-auto";
                }
            });

window.renderPatrol();
        };

        (function initFloorSliderTouchSwipe() {
            const bindTrackSwipe = () => {
                const track = $('floorSliderTrack');
                if (!track || track._swipeBound) return;
                track._swipeBound = true;
                const floors = ['ALL', '花園仔', '地下', '一樓'];

                let cachedTrackRect = null;
                let swipeRaf = 0;
                let lastSwipeX = 0;

                const applySwipeAtX = (clientX) => {
                    const rect = cachedTrackRect || track.getBoundingClientRect();
                    if (!rect || !rect.width) return;
                    const offsetX = clientX - rect.left;
                    let idx = Math.floor((offsetX / rect.width) * 4);
                    idx = Math.max(0, Math.min(3, idx));
                    if (floors[idx] && patrolFloor !== floors[idx]) {
                        window.filterPatrolFloor(floors[idx]);
                    }
                };

                track.addEventListener('touchstart', (e) => {
                    const touch = e.touches ? e.touches[0] : e;
                    if (!touch) return;
                    cachedTrackRect = track.getBoundingClientRect();
                    applySwipeAtX(touch.clientX);
                }, { passive: true });

                track.addEventListener('touchmove', (e) => {
                    const touch = e.touches ? e.touches[0] : e;
                    if (!touch) return;
                    lastSwipeX = touch.clientX;
                    if (swipeRaf) return;
                    swipeRaf = requestAnimationFrame(() => {
                        swipeRaf = 0;
                        applySwipeAtX(lastSwipeX);
                    });
                }, { passive: true });

                track.addEventListener('touchend', () => {
                    cachedTrackRect = null;
                    if (swipeRaf) { cancelAnimationFrame(swipeRaf); swipeRaf = 0; }
                }, { passive: true });
            };

            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', bindTrackSwipe);
            } else {
                setTimeout(bindTrackSwipe, 100);
            }
        })();

window.setPatrolSlot = (slot, skipRender = false) => {
            patrolSlot = slot;
            
            const slotTimes = ['09:00', '11:00', '16:00', '18:00'];

            let needSlotIcons = false;
            PATROL_TIME_SLOTS.forEach((s, idx) => {
                const btn = $(`patrol-slot-${idx}`);
                if (btn) {
                    const isSelected = (s === slot);
                    const time = slotTimes[idx];
                    const nextBtnCls = isSelected
                        ? "flex-1 py-1 px-1 rounded-xl flex flex-col items-center justify-center transition-colors bg-gradient-to-b from-emerald-50 to-emerald-100/75 border-[1.5px] border-emerald-500 text-emerald-900 shadow-sm ring-2 ring-emerald-400/20"
                        : "flex-1 py-1 px-1 rounded-xl flex flex-col items-center justify-center transition-colors bg-white/85 hover:bg-white text-slate-600 border border-slate-200/70 shadow-2xs";
                    if (btn.className !== nextBtnCls) btn.className = nextBtnCls;

                    const timeSpan = btn.querySelector('[data-slot-time]');
                    const labelSpan = btn.querySelector('[data-slot-label]');
                    if (timeSpan && labelSpan) {
                        timeSpan.className = isSelected
                            ? "text-[9px] font-mono tracking-tighter text-emerald-600 leading-none mb-0.5 flex items-center gap-0.5 font-bold"
                            : "text-[9px] font-mono tracking-tighter text-slate-400 leading-none mb-0.5 flex items-center gap-0.5";
                        const ico = timeSpan.querySelector('svg, i');
                        if (ico) {
                            ico.classList.toggle('text-emerald-500', isSelected);
                            ico.classList.toggle('text-slate-400', !isSelected);
                        }
                        labelSpan.className = isSelected
                            ? "text-[12.5px] font-black leading-tight tracking-tight"
                            : "text-[12.5px] font-bold leading-tight tracking-tight";
                    } else {
                        needSlotIcons = true;
                        btn.innerHTML = isSelected
                            ? `<span data-slot-time class="text-[9px] font-mono tracking-tighter text-emerald-600 leading-none mb-0.5 flex items-center gap-0.5 font-bold"><i data-lucide="clock" class="w-2.5 h-2.5 text-emerald-500"></i>${time}</span><span data-slot-label class="text-[12.5px] font-black leading-tight tracking-tight">${s}</span>`
                            : `<span data-slot-time class="text-[9px] font-mono tracking-tighter text-slate-400 leading-none mb-0.5 flex items-center gap-0.5"><i data-lucide="clock" class="w-2.5 h-2.5 text-slate-400"></i>${time}</span><span data-slot-label class="text-[12.5px] font-bold leading-tight tracking-tight">${s}</span>`;
                    }
                }
            });

const slotBar = $('patrol-slot-0')?.parentElement;
            if (needSlotIcons && window.lucide && slotBar) lucide.createIcons({ root: slotBar });
            if (!skipRender && !$('patrolPage')?.classList.contains('hidden')) {
                window.autoSyncClosedStallsToPatrol(true, true);
                window.renderPatrol();
            }
            if ($('tempStatsModal') && !$('tempStatsModal').classList.contains('hidden')) {
                window.renderTempModalList();
            }
            window.updateFloatingTempBadgeUI?.();
        };

        window.getFilteredPatrolStalls = () => {
            const all = window.getPatrolStalls();
            if (patrolFloor === 'ALL') return all;
            return all.filter(s => s.floor === patrolFloor);
        };

        window.openPatrolFilledList = () => {
            const stalls = window.getFilteredPatrolStalls ? window.getFilteredPatrolStalls() : window.getPatrolStalls();
            const filled = stalls.filter(s => window.getPatrolStatus(s, patrolSlot));
            const list = $('patrolFilledList');
            const label = $('patrolFilledSlotLabel');
            const countEl = $('patrolFilledCount');
            if (label) label.innerText = patrolSlot;
            if (countEl) countEl.innerText = filled.length;
            if (!list) return;

            if (!filled.length) {
                list.innerHTML = `<div class="text-center py-10 text-slate-400 text-xs font-bold">本時段尚未有任何已剔選記錄</div>`;
            } else {
                list.innerHTML = filled.map(stall => {
                    const status = window.getPatrolStatus(stall, patrolSlot);
                    const reason = (patrolHistoryStore[currentPatrolDate] || {})[window.getPatrolKey(stall)]?.[`${patrolSlot}_reason`] || '';
                    let badge = '';
                    if (status === 'A') badge = `<span class="bg-emerald-500 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full">A 檔主</span>`;
                    else if (status === '1') badge = `<span class="bg-amber-500 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full">1 協作人</span>`;
                    else badge = `<span class="bg-slate-600 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full">0 無人</span>`;

                    const safeFloorJs = window.jsAttr ? window.jsAttr(stall.floor) : stall.floor;
                    const safeIdJs = window.jsAttr ? window.jsAttr(stall.id) : stall.id;
                    const escFn = window.esc || ((v) => String(v || ''));
                    return `
                    <button type="button" onclick="window.jumpToPatrolStall('${safeFloorJs}','${safeIdJs}')"
                        class="w-full flex items-center justify-between p-2.5 bg-slate-50 hover:bg-blue-50 border border-slate-200 rounded-xl text-left active:scale-[0.98] transition-all">
                        <div class="flex items-center space-x-1.5 min-w-0">
                            <span class="bg-slate-900 text-white font-black text-xs px-1.5 py-0.5 rounded-md shrink-0 tracking-tighter">${escFn(stall.id)}</span>
                            <span class="text-[11px] font-bold text-slate-600 truncate">${escFn(stall.floor)} · ${escFn(stall.name || '')}</span>
                        </div>
                        <div class="flex items-center space-x-1.5 shrink-0">
                            ${badge}
                            ${reason ? `<span class="text-[9px] text-amber-700 bg-amber-100 px-1 rounded">${escFn(reason)}</span>` : ''}
                        </div>
                    </button>`;
                }).join('');
            }
            $('patrolFilledModal')?.classList.replace('hidden', 'flex');
            if (window.lucide) lucide.createIcons({ root: $('patrolFilledModal') });
        };

        window.closePatrolFilledList = () => {
            $('patrolFilledModal')?.classList.replace('flex', 'hidden');
        };

window.jumpToPatrolStall = (targetFloor, targetId) => {
            if (!_requirePatrolAccess()) return;
            window.closePatrolFilledList();
            window.selectPatrolSearchResult(targetFloor, targetId);
        };


const PATROL_OWNER_EMPTY_SVG = `
            <svg class="w-5 h-5 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="10.5" cy="8.5" r="3.4"/>
                <path d="M4.5 19c.6-3.2 3-5 6-5s5.4 1.8 6 5"/>
                <path d="M18.5 7v5M16 9.5h5"/>
            </svg>`;

        window.closePatrolOwnerPhotoModal = () => {
            document.getElementById('patrolOwnerPhotoModal')?.remove();
        };

        window.openPatrolOwnerPhotoModal = (stallKey) => {
            if (!_requirePatrolAccess()) return;
            const key = String(stallKey || '').toUpperCase();
            if (!key) return;
            const stall = (window.getPatrolStalls ? window.getPatrolStalls().find(s => s.id === key) : null)
                || (window.getStallById ? window.getStallById(key) : null);
            const info = window.getStallOwnerInfo ? window.getStallOwnerInfo(stall || { id: key }) : {
                key,
                ownerName: stall?.name || stall?.owner || '',
                gender: stall?.gender || '',
                stallType: stall?.type || ''
            };
            const ownerName = info.ownerName || '未登記';
            const gender = info.gender || '';
            const floorText = stall?.floor || '';
            const typeText = info.stallType || stall?.type || '';
            const shopName = stall?.shopName || (stall?.name && stall.name !== ownerName ? stall.name : '');
            const photoUrl = window._stallOwnerPhotosMap?.[key] || '';
            const safeKeyAttr = window.escAttr ? window.escAttr(key) : key;
            const safeKeyJs = window.jsAttr ? window.jsAttr(key) : key;
            const escFn = window.esc || ((v) => String(v || ''));

            const genderBadge = gender
                ? `<span class="${gender === '男' ? 'bg-blue-600' : 'bg-rose-500'} text-white text-xs font-black px-1.5 py-0.5 rounded-md leading-none shrink-0">${escFn(gender)}</span>`
                : '';

            const subParts = [floorText, typeText, shopName].filter(Boolean);
            const previewHtml = photoUrl
                ? `<img src="${photoUrl}" alt="${escFn(ownerName)}" class="w-56 h-56 rounded-2xl object-cover border-2 border-slate-200 shadow-md bg-slate-50 mx-auto">`
                : `<div class="w-56 h-56 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center gap-2 text-slate-400 mx-auto">
                       <svg class="w-12 h-12 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8.5" r="3.8"/><path d="M5 19.5c.8-3.6 3.5-5.5 7-5.5s6.2 1.9 7 5.5"/></svg>
                       <span class="text-xs font-bold">尚未上傳檔主頭像</span>
                   </div>`;

            const existingModal = document.getElementById('patrolOwnerPhotoModal');
            const isFirstOpen = !existingModal;
            if (existingModal) existingModal.remove();
            const modalHtml = `
            <div id="patrolOwnerPhotoModal" data-stall-key="${safeKeyAttr}"
                class="fixed inset-0 bg-slate-900/65 backdrop-blur-sm z-[9900] flex items-center justify-center p-4"
                onclick="if(event.target === this) window.closePatrolOwnerPhotoModal()">
                <div class="bg-white rounded-2xl w-full max-w-[310px] shadow-2xl border border-slate-200 overflow-hidden ${isFirstOpen ? 'animate-pop-in' : ''}" onclick="event.stopPropagation()">
                    <div class="px-4 py-3 border-b border-slate-100 bg-slate-50/80 flex items-center justify-between gap-2">
                        <div class="min-w-0">
                            <div class="flex items-center gap-1.5 min-w-0">
                                <span class="bg-slate-950 text-white text-xs font-black px-1.5 py-0.5 rounded-md leading-none shrink-0">${escFn(key)}</span>
                                ${genderBadge}
                                <span class="text-base font-black text-slate-900 truncate">${escFn(ownerName)}</span>
                            </div>
                            ${subParts.length ? `<div class="text-[11px] font-bold text-slate-500 mt-1 truncate">${escFn(subParts.join(' · '))}</div>` : ''}
                        </div>
                        <button type="button" onclick="window.closePatrolOwnerPhotoModal()" class="w-7 h-7 rounded-full hover:bg-slate-200/70 flex items-center justify-center text-slate-400 shrink-0" title="關閉">
                            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
                        </button>
                    </div>
                    <div class="p-4 flex flex-col items-center">
                        ${previewHtml}
                        ${window.isAdminUnlocked?.() ? `
                        <div class="w-full mt-4 flex items-center gap-2">
                            <label class="flex-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black text-center cursor-pointer shadow-xs active:scale-95 transition-all">
                                ${photoUrl ? '拍照／更換頭像' : '拍照／上傳頭像'}
                                <input type="file" accept="image/*" class="hidden" onchange="window.handleUploadStallOwnerPhoto('${safeKeyJs}', this)">
                            </label>
                            ${photoUrl ? `<button type="button" onclick="window.deleteStallOwnerPhoto('${safeKeyJs}')" class="py-2 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-black active:scale-95 transition-all shrink-0">移除</button>` : ''}
                        </div>` : `<div class="w-full mt-3 text-center text-[11px] font-bold text-slate-400">僅供檢視（變更檔主照片需管理員權限）</div>`}
                    </div>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
        };

        window.refreshPatrolOwnerPhotoModal = (stallKey) => {
            const modal = document.getElementById('patrolOwnerPhotoModal');
            if (!modal) return;
            const currentKey = String(modal.dataset.stallKey || '').toUpperCase();
            if (!stallKey || currentKey === String(stallKey).toUpperCase()) {
                window.openPatrolOwnerPhotoModal(currentKey);
            }
        };

        window.buildPatrolCardHtml = (stall, idx) => {
            const cardBg = 'bg-slate-100 border-slate-300 shadow-none';
            const cardUnfilledBg = 'bg-white border-amber-400 shadow-sm';
            const status = window.getPatrolStatus(stall, patrolSlot);
            const isFilled = status !== '';

            const btnClsA = status === 'A'
                ? 'bg-emerald-500 text-white border-emerald-500 shadow-sm ring-1 ring-emerald-300'
                : 'bg-white text-emerald-600 border-emerald-400 hover:bg-emerald-50 shadow-2xs';
            const btnCls1 = status === '1'
                ? 'bg-amber-500 text-white border-amber-500 shadow-sm ring-1 ring-amber-300'
                : 'bg-white text-amber-700 border-amber-300 hover:bg-amber-50 shadow-2xs';
            const btnCls0 = status === '0'
                ? 'bg-slate-700 text-white border-slate-700 shadow-sm ring-1 ring-slate-400'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50 shadow-2xs';

            const scale = patrolCardScale || '100';
            const S = scale === '150' ? {
                card: 'p-2 px-2.5 gap-1.5 w-full', id: 'text-[27px] px-1.5 py-0.5 rounded-lg', gender: 'text-[18px] px-1.5 py-0.5',
                name: 'text-sm font-black', sub: 'text-[11px]', badge: 'text-[10px] px-1.5 py-0.5',
                btn: 'w-10 h-10 rounded-lg', btnMain: 'text-sm', btnSub: 'text-[9px] mt-0.5 scale-90',
                avatar: 'w-12 h-12 rounded-xl', layout: 'stack'
            } : scale === '125' ? {
                card: 'p-2 px-2.5 gap-1.5 w-full', id: 'text-[22.5px] px-1.5 py-0.5 rounded-md', gender: 'text-[15px] px-1 py-0.5',
                name: 'text-sm font-black', sub: 'text-[11px]', badge: 'text-[10px] px-1.5 py-0.5',
                btn: 'w-10 h-10 rounded-lg', btnMain: 'text-sm', btnSub: 'text-[9px] mt-0.5 scale-90',
                avatar: 'w-11 h-11 rounded-xl', layout: 'stack'
} : {
                card: 'p-2 px-2 gap-1 w-full', id: 'text-lg px-1.5 py-0.5 rounded-md', gender: 'text-xs px-1 py-0.5',
                name: 'text-sm font-black', sub: 'text-[11px]', badge: 'text-[10px] px-1.5 py-0.5',
                btn: 'w-10 h-10 rounded-lg', btnMain: 'text-sm', btnSub: 'text-[9px] mt-0.5 scale-90',
                avatar: 'w-[30px] h-[30px] rounded-lg', layout: 'inline'
            };

            const genderTagScaled = stall.gender === '男'
                ? `<span class="bg-blue-600 text-white font-black ${S.gender} rounded-md shrink-0 shadow-xs leading-none">男</span>`
                : `<span class="bg-rose-500 text-white font-black ${S.gender} rounded-md shrink-0 shadow-xs leading-none">女</span>`;

            let statusBadgeScaled = `<span class="font-bold text-rose-600 bg-rose-50 border border-rose-300 ${S.badge} rounded-full leading-none whitespace-nowrap">未填</span>`;
            if (status === 'A') statusBadgeScaled = `<span class="bg-emerald-500 text-white font-black ${S.badge} rounded-full shadow-xs leading-none whitespace-nowrap">[A] 檔主</span>`;
            else if (status === '1') statusBadgeScaled = `<span class="bg-amber-500 text-white font-black ${S.badge} rounded-full shadow-xs leading-none whitespace-nowrap">[1] 協作</span>`;
            else if (status === '0') statusBadgeScaled = `<span class="bg-slate-600 text-white font-black ${S.badge} rounded-full shadow-xs leading-none whitespace-nowrap">[0] 無人</span>`;

            const btnsHtml = `
                <div class="flex items-center gap-1.5 shrink-0">
                    <div data-patrol-badge-host class="flex items-center">${statusBadgeScaled}</div>
                    <button type="button" data-patrol-btn="A" onclick="window.setPatrolStatusByFilteredIndex(${idx}, 'A')" class="${S.btn} font-black flex flex-col items-center justify-center border active:scale-90 transition-colors ${btnClsA}">
                        <span class="${S.btnMain} leading-none">A</span><span class="${S.btnSub} font-bold">檔主</span>
                    </button>
                    <button type="button" data-patrol-btn="1" onclick="window.setPatrolStatusByFilteredIndex(${idx}, '1')" class="${S.btn} font-black flex flex-col items-center justify-center border active:scale-90 transition-colors ${btnCls1}">
                        <span class="${S.btnMain} leading-none">1</span><span class="${S.btnSub} font-bold">協作</span>
                    </button>
                    <button type="button" data-patrol-btn="0" onclick="window.setPatrolStatusByFilteredIndex(${idx}, '0')" class="${S.btn} font-black flex flex-col items-center justify-center border active:scale-90 transition-colors ${btnCls0}">
                        <span class="${S.btnMain} leading-none">0</span><span class="${S.btnSub} font-bold">無人</span>
                    </button>
                </div>`;

            const safeName = window.esc ? window.esc(stall.name || '無') : (stall.name || '無');
            const ownerInfo = window.getStallOwnerInfo ? window.getStallOwnerInfo(stall) : { key: stall.id };
            const stallKey = String(ownerInfo?.key || stall.id || '').toUpperCase();
            const safeStallKey = window.jsAttr ? window.jsAttr(stallKey) : stallKey;
            const photoUrl = window._stallOwnerPhotosMap?.[stallKey] || '';
            const photoBorderCls = stall.gender === '男'
                ? 'border-blue-300'
                : (stall.gender === '女' ? 'border-rose-300' : 'border-slate-300');
            const emptyToneCls = stall.gender === '男'
                ? 'bg-blue-50/70 border-blue-200 text-blue-400 hover:border-blue-400 hover:text-blue-600'
                : (stall.gender === '女'
                    ? 'bg-rose-50/70 border-rose-200 text-rose-400 hover:border-rose-400 hover:text-rose-600'
                    : 'bg-slate-50 border-slate-300 text-slate-400 hover:border-slate-400 hover:text-slate-600');

const ownerAvatarHtml = photoUrl
                ? `<button type="button" onclick="event.stopPropagation(); window.openPatrolOwnerPhotoModal('${safeStallKey}')"
                       class="${S.avatar} shrink-0 overflow-hidden border-2 ${photoBorderCls} bg-slate-50 shadow-2xs active:scale-95 transition-all cursor-zoom-in"
                       title="點擊放大或更換檔主頭像">
                       <img src="${photoUrl}" alt="${safeName}" class="w-full h-full object-cover block pointer-events-none">
                   </button>`
                : `<button type="button" onclick="event.stopPropagation(); window.openPatrolOwnerPhotoModal('${safeStallKey}')"
                       class="${S.avatar} shrink-0 border border-dashed ${emptyToneCls} flex items-center justify-center active:scale-95 transition-all"
                       title="點擊上傳檔主頭像">
                       ${PATROL_OWNER_EMPTY_SVG}
                   </button>`;

            if (S.layout === 'stack') {
                return `
                <div id="patrol-card-${stall.floor}-${stall.id}" class="${S.card} rounded-2xl border transition-all flex items-center justify-between ${isFilled ? cardBg : cardUnfilledBg}">
                    <div class="flex items-center gap-2 min-w-0 flex-1 pr-1.5 ${isFilled ? 'opacity-45' : ''}">
                        <div class="flex flex-col justify-center min-w-0">
                            <div class="flex items-center gap-1 mb-0.5">
                                <span class="bg-slate-950 text-white font-black ${S.id} shrink-0 shadow-xs leading-none tracking-tighter">${stall.id}</span>
                                ${genderTagScaled}
                            </div>
                            <div class="flex items-center gap-1.5 min-w-0">
                                <span class="${S.sub} text-slate-500 font-bold truncate shrink-0">${stall.floor} · ${stall.type}</span>
                                <span class="${S.name} font-black text-slate-900 truncate">${safeName}</span>
                            </div>
                        </div>
                        ${ownerAvatarHtml}
                    </div>
                    ${btnsHtml}
                </div>`;
            }

return `
            <div id="patrol-card-${stall.floor}-${stall.id}" class="${S.card} rounded-2xl border transition-all flex items-center justify-between ${isFilled ? cardBg : cardUnfilledBg}">
                <div class="flex flex-col justify-center min-w-0 pr-1 flex-1 -mt-1 -mb-1.5 ${isFilled ? 'opacity-45' : ''}">
                    <div class="flex items-center gap-1 min-w-0">
                        <span class="bg-slate-950 text-white font-black ${S.id} shrink-0 shadow-xs leading-none tracking-tighter">${stall.id}</span>
                        ${genderTagScaled}
                        <span class="${S.name} font-black text-slate-900 leading-none truncate ml-0.5">${safeName}</span>
                    </div>
                    <div class="flex items-center gap-2.5 -mt-0.5 min-w-0 pl-0.5">
                        <span class="${S.sub} text-slate-500 font-bold truncate">${stall.floor} · ${stall.type}</span>
                        ${ownerAvatarHtml}
                    </div>
                </div>
                ${btnsHtml}
            </div>`;
        };

        window.updatePatrolProgressUI = () => {
            const stalls = window.getFilteredPatrolStalls();
            const total = stalls.length;
            let filledCount = 0;
            stalls.forEach(s => { if (window.getPatrolStatus(s, patrolSlot)) filledCount++; });
            const pct = total === 0 ? 0 : Math.round((filledCount / total) * 100);
            if ($('patrolProgressText')) $('patrolProgressText').innerText = `${filledCount} / ${total} (${pct}%)`;
            if ($('patrolProgressBar')) $('patrolProgressBar').style.width = `${pct}%`;
            const remain = total - filledCount;
            if ($('patrolUnfilledBadge')) $('patrolUnfilledBadge').innerText = remain;
            const jumpBtn = $('patrolJumpUnfilledBtn');
            if (jumpBtn) {
                const isAllFull = (total > 0 && remain === 0);
                const nextFullState = isAllFull ? '1' : '0';
                if (jumpBtn.dataset.fullState !== nextFullState) {
                    jumpBtn.dataset.fullState = nextFullState;
                    if (isAllFull) {
                        jumpBtn.className = "bg-emerald-50 text-emerald-700 border border-emerald-300/90 px-2.5 py-0.5 rounded-full text-[11px] font-black shrink-0 active:scale-95 shadow-2xs flex items-center gap-0.5 transition-colors";
                        jumpBtn.innerHTML = '<span>✓ 全滿</span><span id="patrolUnfilledBadge" class="hidden">0</span>';
                    } else {
                        jumpBtn.className = "bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200/90 hover:border-rose-200 px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 active:scale-95 shadow-2xs flex items-center transition-colors";
                        jumpBtn.innerHTML = `<i data-lucide="arrow-down" class="w-3 h-3 mr-0.5 text-slate-400"></i>跳未填 (<span id="patrolUnfilledBadge" class="text-rose-600 font-black">${remain}</span>)`;
                        if (window.lucide) lucide.createIcons({ root: jumpBtn });
                    }
                } else if (!isAllFull && $('patrolUnfilledBadge')) {
                    $('patrolUnfilledBadge').innerText = remain;
                }
            }
        };

        window.updateSinglePatrolCardUI = (stall, forceReplace = false) => {
            window.updatePatrolProgressUI();
            if (!stall) {
                window.renderPatrol();
                return;
            }
            const stalls = window.getFilteredPatrolStalls();
            const idx = stalls.findIndex(s => s.floor === stall.floor && s.id === stall.id);
            const cardEl = document.getElementById(`patrol-card-${stall.floor}-${stall.id}`);
            if (idx !== -1 && cardEl) {
                const badgeHost = !forceReplace ? cardEl.querySelector('[data-patrol-badge-host]') : null;
                const btnA = !forceReplace ? cardEl.querySelector('[data-patrol-btn="A"]') : null;
                const btn1 = !forceReplace ? cardEl.querySelector('[data-patrol-btn="1"]') : null;
                const btn0 = !forceReplace ? cardEl.querySelector('[data-patrol-btn="0"]') : null;
                if (badgeHost && btnA && btn1 && btn0) {
                    const status = window.getPatrolStatus(stalls[idx], patrolSlot);
                    const isFilled = status !== '';
                    const scale = patrolCardScale || '100';
                    const cardPadCls = (scale === '150' || scale === '125') ? 'p-2 px-2.5 gap-1.5 w-full' : 'p-2 px-2 gap-1 w-full';
                    cardEl.className = `${cardPadCls} rounded-2xl border transition-colors flex items-center justify-between ${isFilled ? 'bg-slate-100 border-slate-300 shadow-none' : 'bg-white border-amber-400 shadow-sm'}`;
                    if (cardEl.firstElementChild) cardEl.firstElementChild.classList.toggle('opacity-45', isFilled);
                    const badgeSz = 'text-[10px] px-1.5 py-0.5';
                    let badgeHtml = `<span class="font-bold text-rose-600 bg-rose-50 border border-rose-300 ${badgeSz} rounded-full leading-none whitespace-nowrap">未填</span>`;
                    if (status === 'A') badgeHtml = `<span class="bg-emerald-500 text-white font-black ${badgeSz} rounded-full shadow-xs leading-none whitespace-nowrap">[A] 檔主</span>`;
                    else if (status === '1') badgeHtml = `<span class="bg-amber-500 text-white font-black ${badgeSz} rounded-full shadow-xs leading-none whitespace-nowrap">[1] 協作</span>`;
                    else if (status === '0') badgeHtml = `<span class="bg-slate-600 text-white font-black ${badgeSz} rounded-full shadow-xs leading-none whitespace-nowrap">[0] 無人</span>`;
                    badgeHost.innerHTML = badgeHtml;
                    const baseBtn = 'w-10 h-10 rounded-lg font-black flex flex-col items-center justify-center border active:scale-90 transition-colors';
                    btnA.className = `${baseBtn} ${status === 'A' ? 'bg-emerald-500 text-white border-emerald-500 shadow-sm ring-1 ring-emerald-300' : 'bg-white text-emerald-600 border-emerald-400 hover:bg-emerald-50 shadow-2xs'}`;
                    btn1.className = `${baseBtn} ${status === '1' ? 'bg-amber-500 text-white border-amber-500 shadow-sm ring-1 ring-amber-300' : 'bg-white text-amber-700 border-amber-300 hover:bg-amber-50 shadow-2xs'}`;
                    btn0.className = `${baseBtn} ${status === '0' ? 'bg-slate-700 text-white border-slate-700 shadow-sm ring-1 ring-slate-400' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50 shadow-2xs'}`;
                    const listEl = $('patrolCardList');
                    if (listEl) listEl._renderSig = '';
                } else {
                    cardEl.outerHTML = window.buildPatrolCardHtml(stalls[idx], idx);
                    const listEl = $('patrolCardList');
                    if (listEl) listEl._renderSig = '';
                }
            } else if (idx !== -1) {
                window.renderPatrol();
            }
        };

window.renderPatrol = () => {
            if (!window._stallPhotosHydrated && typeof window.hydrateStallOwnerPhotosFromIDB === 'function') {
                window.hydrateStallOwnerPhotosFromIDB();
            }
            const stalls = window.getFilteredPatrolStalls();
            window.updatePatrolProgressUI();
            const container = $('patrolCardList');
            if (!container) return;
            const nextHtml = stalls.map((stall, idx) => window.buildPatrolCardHtml(stall, idx)).join('');
            const nextSig = `${currentPatrolDate}|${patrolSlot}|${patrolFloor}|${patrolCardScale}|${nextHtml.length}|${nextHtml}`;
            if (container._renderSig !== nextSig) {
                container._renderSig = nextSig;
                container.innerHTML = nextHtml;
            }
            window.updatePatrolCardScaleUI();
            window.updateFloatingTempBadgeUI?.();
        };

        window.setPatrolStatusByFilteredIndex = (idx, status) => {
            const stalls = window.getFilteredPatrolStalls();
            const stall = stalls[idx];
            if (stall) window.setPatrolStatus(stall, status);
        };

        window.jumpToNextUnfilledPatrol = () => {
            const stalls = window.getFilteredPatrolStalls();
            const startIdx = (patrolFocusIndex || 0) % Math.max(1, stalls.length);
            for (let n = 0; n < stalls.length; n++) {
                const i = (startIdx + n) % stalls.length;
                if (!window.getPatrolStatus(stalls[i], patrolSlot)) {
                    const el = $(`patrol-card-${stalls[i].floor}-${stalls[i].id}`);
                    patrolFocusIndex = i + 1;
                    if (el) {
                        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        el.classList.add('ring-4', 'ring-rose-500');
                        setTimeout(() => el.classList.remove('ring-4', 'ring-rose-500'), 1500);
                        window.showToast(`已跳至未填：${stalls[i].id} ${stalls[i].name}`);
                    }
                    return;
                }
            }
            patrolFocusIndex = 0;
            window.showToast("【" + patrolSlot + "】所有攤位已全部填妥！");
        };

        window.openPatrolSearchModal = () => {
            const modal = $('patrolSearchModal');
            const input = $('patrolSearchInput');
            if (modal) {
                modal.classList.remove('hidden');
                modal.classList.add('flex');
                if (input) {
                    input.value = '';
                    window.renderPatrolSearchResults('');
                    setTimeout(() => input.focus(), 80);
                }
                window.safeCreateIcons?.({ root: modal });
            }
        };

        window.closePatrolSearchModal = () => {
            const modal = $('patrolSearchModal');
            if (modal) {
                modal.classList.add('hidden');
                modal.classList.remove('flex');
            }
        };

window._patrolSearchTimer = null;
window.renderPatrolSearchResults = (queryStr, immediate = false) => {
            clearTimeout(window._patrolSearchTimer);
            const run = () => {
            const container = $('patrolSearchResultsList');
            if (!container) return;
            const q = (queryStr || '').trim().toLowerCase();
            const hasFloorPrefix = /^(?:1-|[rj]-?)/i.test(q);
            const cleanQ = q.replace(/^(?:1-|[rj]-?)/i, '').replace(/^0+/, '');

            const results = window.getPatrolStalls().filter(s => {
                if (!q) return true;
                const idLower = s.id.toLowerCase();
                const pureNum = s.id.replace(/^(?:1-|[rj]-?)/i, '').replace(/^0+/, '');
                if (hasFloorPrefix) {
                    const wantFloor = q.startsWith('1-') ? '一樓' : (q.startsWith('r') ? '地下' : '花園仔');
                    if (s.floor !== wantFloor) return false;
                    return !cleanQ || pureNum === cleanQ || idLower.includes(q);
                }
                const matchId = idLower.includes(q) || (cleanQ && pureNum === cleanQ);
                const matchName = (s.name || '').toLowerCase().includes(q);
                const matchFloor = (s.floor || '').toLowerCase().includes(q);
                const matchType = (s.type || '').toLowerCase().includes(q);
                return matchId || matchName || matchFloor || matchType;
            });

            if (!results.length) {
                container.innerHTML = `<div class="py-8 text-center text-slate-400 font-bold text-xs">查無符合「${window.esc(queryStr)}」的攤位</div>`;
                return;
            }

            const timeSlots = (typeof PATROL_TIME_SLOTS !== 'undefined' && Array.isArray(PATROL_TIME_SLOTS)) 
                ? PATROL_TIME_SLOTS 
                : ['上午9點', '上午11點', '下午4點', '下午6點'];

            const store = (typeof patrolHistoryStore !== 'undefined' && patrolHistoryStore) ? patrolHistoryStore : {};
            const curDate = (typeof currentPatrolDate !== 'undefined' && currentPatrolDate) ? currentPatrolDate : (window.formatDateStrHK ? window.formatDateStrHK() : '');
            const dayRecords = store[curDate] || {};

            container.innerHTML = results.map(stall => {
                const k = window.getPatrolKey ? window.getPatrolKey(stall) : `${stall.floor}-${stall.id}`;
                const stallRecord = dayRecords[k] || {};

                const slotBadgesHtml = timeSlots.map(slotKey => {
                    const st = stallRecord[slotKey] || '';
                    const shortName = slotKey.replace('上午', '上').replace('下午', '下');
                    
                    let badgeClass = 'bg-slate-100 text-slate-400 border-slate-200';
                    let labelText = '未填';

                    if (st === 'A') {
                        badgeClass = 'bg-emerald-500 text-white border-emerald-600 shadow-2xs font-black';
                        labelText = 'A 檔主';
                    } else if (st === '1') {
                        badgeClass = 'bg-amber-500 text-white border-amber-600 shadow-2xs font-black';
                        labelText = '1 協作';
                    } else if (st === '0') {
                        badgeClass = 'bg-slate-700 text-white border-slate-800 shadow-2xs font-black';
                        labelText = '0 無人';
                    }

                    return `
                    <div class="flex flex-col items-center justify-center py-0.5 px-1 rounded-md border text-[9.5px] leading-tight ${badgeClass}">
                        <span class="text-[8.5px] opacity-80 scale-90 leading-none">${shortName}</span>
                        <span class="mt-0.5">${labelText}</span>
                    </div>`;
                }).join('');

                const safeFloor = window.jsAttr ? window.jsAttr(stall.floor) : stall.floor;
                const safeId = window.jsAttr ? window.jsAttr(stall.id) : stall.id;

                return `
                <div onclick="window.selectPatrolSearchResult('${safeFloor}', '${safeId}')" class="w-full text-left p-2 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 transition-all flex flex-col space-y-1.5 active:scale-[0.99] cursor-pointer">
                    <div class="flex items-center justify-between">
                        <div class="flex items-center space-x-1.5 min-w-0">
                            <span class="bg-slate-900 text-white font-mono font-black text-xs px-1.5 py-0.5 rounded-md leading-tight shrink-0">${stall.id}</span>
                            <span class="text-xs font-black text-slate-800 truncate">${window.esc ? window.esc(stall.name) : stall.name}</span>
                            <span class="text-[10.5px] font-bold text-slate-500 truncate">${stall.floor} · ${stall.type}</span>
                        </div>
                    </div>
                    <div class="grid grid-cols-4 gap-1 w-full pt-0.5">
                        ${slotBadgesHtml}
                    </div>
                </div>`;
            }).join('');
            };
            if (immediate) run();
            else window._patrolSearchTimer = setTimeout(run, 120);
        };

        window.selectPatrolSearchResult = (targetFloor, targetId) => {
            if (!_requirePatrolAccess()) return;
            window.closePatrolSearchModal();

            let floorChanged = false;
            if (patrolFloor !== 'ALL' && patrolFloor !== targetFloor) {
                window.filterPatrolFloor(targetFloor);
                floorChanged = true;
            }

            const stalls = window.getFilteredPatrolStalls();
            const idx = stalls.findIndex(s => s.floor === targetFloor && s.id === targetId);

            if (idx !== -1) {
                if (!floorChanged) window.renderPatrol();
                setTimeout(() => {
                    const el = $(`patrol-card-${targetFloor}-${targetId}`);
                    if (el) {
                        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        el.classList.add('ring-4', 'ring-blue-500');
                        setTimeout(() => el.classList.remove('ring-4', 'ring-blue-500'), 1500);
                        window.showToast(`已定位至：${targetFloor} ${targetId}`);
                    }
                }, 100);
            }
        };

window.exportSingleDayPatrolExcel = async (targetDate) => {
            if (!_requirePatrolAccess()) return;
            try { await window.ensureXlsxLoaded(); } catch (e) { return window.showToast(e.message, true); }
            const dateStr = targetDate || currentPatrolDate || getTodayDateStr();
            const currentRecords = patrolHistoryStore[dateStr] || {};
            const dayTemps = patrolTempRecords[dateStr] || {};

            const patrolRows = [
                ['巡查日期', dateStr],
                ['樓層', '攤位編號', '售賣種類', '承租人姓名', '性別', '上午9點', '上午11點', '下午4點', '下午6點']
            ];
            window.getPatrolStalls().forEach(s => {
                const k = window.getPatrolKey(s);
                const d = currentRecords[k] || {};
                patrolRows.push([
                    s.floor, s.id, s.type, s.name, s.gender,
                    d['上午9點'] || '',
                    d['上午11點'] || '',
                    d['下午4點'] || '',
                    d['下午6點'] || ''
                ]);
            });

const tempSlotLabels = ['9:00', '12:00', '15:00', '18:00'];
            const tempHeader = [
                '日期', '時間',
                ...RAW_TEMPERATURE_POINTS.map((pt, idx) => idx === 0 ? '一樓稽查室對面' : pt.name),
                '姓名'
            ];
            const dayNum = parseInt(dateStr.split('-')[2], 10) || 1;
            const tempRows = [
                ['紅街市溫度統計表 (月度詳細數據)'],
                tempHeader
            ];
            const pointSums = RAW_TEMPERATURE_POINTS.map(() => ({ sum: 0, cnt: 0 }));

            PATROL_TIME_SLOTS.forEach((slot, sIdx) => {
                const slotData = dayTemps[slot] || {};
                const vals = RAW_TEMPERATURE_POINTS.map((pt, pIdx) => {
                    const raw = slotData[pt.id];
                    const num = parseFloat(raw);
                    if (raw !== undefined && raw !== null && String(raw).trim() !== '' && !isNaN(num)) {
                        pointSums[pIdx].sum += num;
                        pointSums[pIdx].cnt += 1;
                        return num;
                    }
                    return '';
                });
                tempRows.push([
                    sIdx === 0 ? `${dayNum}日` : '',
                    tempSlotLabels[sIdx] || slot,
                    ...vals,
                    slotData.recorder || ''
                ]);
            });
tempRows.push([
                '',
                '日平均',
                ...RAW_TEMPERATURE_POINTS.map((_, pIdx) => {
                    const col = XLSX.utils.encode_col(pIdx + 2);
                    return { t: 'n', f: `IFERROR(AVERAGE(${col}3:${col}6),"")` };
                }),
                ''
            ]);

            if (typeof XLSX !== 'undefined') {
                const wb = XLSX.utils.book_new();
                const wsPatrol = XLSX.utils.aoa_to_sheet(patrolRows);
                const wsTemp = XLSX.utils.aoa_to_sheet(tempRows);
                wsPatrol['!cols'] = [{ wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 6 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }];
                wsTemp['!cols'] = [{ wch: 8 }, { wch: 9 }, ...RAW_TEMPERATURE_POINTS.map(pt => ({ wch: Math.max(9, pt.name.length * 2 + 1) })), { wch: 10 }];
                wsTemp['!merges'] = [
                    { s: { r: 0, c: 0 }, e: { r: 0, c: RAW_TEMPERATURE_POINTS.length + 2 } },
                    { s: { r: 2, c: 0 }, e: { r: 6, c: 0 } }
                ];
                wsTemp['!pageSetup'] = { orientation: 'landscape' };
                XLSX.utils.book_append_sheet(wb, wsPatrol, '剔檔表');
                XLSX.utils.book_append_sheet(wb, wsTemp, '溫度');
                XLSX.writeFile(wb, `${dateStr} 剔檔與溫度.xlsx`);
                window.writeGalleryLog('導出巡查報表', `單日: ${dateStr}`, '剔檔與溫度雙分頁 Excel 報表');
                window.showToast(`✅ 已匯出單日報表 (${dateStr})！`);
            } else {
                window.showToast('匯出模組尚未載入，請稍候再試', true);
            }
        };

window.exportMonthlyPatrolExcel = async (yearNum, monthNum) => {
            if (!_requirePatrolAccess()) return;
            try { await window.ensureXlsxLoaded(); } catch (e) { return window.showToast(e.message, true); }
            const yStr = String(yearNum);
            const mStr = pad(monthNum);
            const monthPrefix = `${yStr}-${mStr}`;
            const daysInMonth = new Date(yearNum, monthNum, 0).getDate();
            const weekNames = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];

            document.getElementById('patrolExportModal')?.remove();
            window.showToast(`⏳ 正在讀取並彙整 ${yearNum}年${monthNum}月 全月資料...`);

window.deepMergePatrolDay = (remoteDay, localDay) => {
                const merged = {};
                const keys = new Set([...Object.keys(remoteDay || {}), ...Object.keys(localDay || {})]);
                keys.forEach(sKey => {
                    const rS = remoteDay?.[sKey] || {};
                    const lS = localDay?.[sKey] || {};
                    const out = { ...rS, ...lS };
                    PATROL_TIME_SLOTS.forEach(slot => {
                        const rTs = Number(rS[`${slot}_ts`]) || 0;
                        const lTs = Number(lS[`${slot}_ts`]) || 0;
                        const pick = (rTs > lTs || (!lS[slot] && rS[slot] && !lS[`${slot}_locked`])) ? rS : lS;
                        out[slot] = pick[slot] || '';
                        out[`${slot}_ts`] = Math.max(rTs, lTs);
                        out[`${slot}_locked`] = !!pick[`${slot}_locked`];
                        out[`${slot}_reason`] = pick[`${slot}_reason`] || '';
                        out[`${slot}_user`] = pick[`${slot}_user`] || '';
                    });
                    merged[sKey] = out;
                });
                return merged;
            };
            window.deepMergeTempDay = (remoteDay, localDay) => {
                const merged = {};
                PATROL_TIME_SLOTS.forEach(slot => {
                    const rS = remoteDay?.[slot] || {};
                    const lS = localDay?.[slot] || {};
                    const out = { ...rS, ...lS };
                    [...RAW_TEMPERATURE_POINTS.map(p => p.id), 'recorder'].forEach(f => {
                        const rTs = Number(rS[`${f}_ts`]) || 0;
                        const lTs = Number(lS[`${f}_ts`]) || 0;
                        const pick = (rTs > lTs || (lS[f] === undefined && rS[f] !== undefined)) ? rS : lS;
                        if (pick[f] !== undefined) out[f] = pick[f];
                        if (Math.max(rTs, lTs) > 0) out[`${f}_ts`] = Math.max(rTs, lTs);
                    });
                    merged[slot] = out;
                });
                return merged;
            };
            const monthPatrolData = {};
            for (let d = 1; d <= daysInMonth; d++) {
                const dKey = `${monthPrefix}-${pad(d)}`;
                if (patrolHistoryStore[dKey] && Object.keys(patrolHistoryStore[dKey]).length > 0) {
                    monthPatrolData[dKey] = patrolHistoryStore[dKey];
                }
            }

            if (currentUser && db && navigator.onLine) {
                try {
                    const todayStr = getTodayDateStr();
                    const dayKeys = Array.from({ length: daysInMonth }, (_, i) => `${monthPrefix}-${pad(i + 1)}`)
                        .filter(dKey => dKey <= todayStr);
                    if (dayKeys.length) {
                        const daySnaps = await Promise.all(dayKeys.map(dKey => getDoc(cfgDoc(`patrol_history_${dKey}`))));
                        daySnaps.forEach((docSnap, idx) => {
                            if (!docSnap.exists()) return;
                            const dKey = dayKeys[idx];
                            const docData = docSnap.data() || {};
                            const rawRemote = docData[dKey] !== undefined ? docData[dKey] : (docData.stalls || docData);
                            if (rawRemote && typeof rawRemote === 'object') {
                                monthPatrolData[dKey] = window.deepMergePatrolDay(rawRemote, monthPatrolData[dKey] || {});
                            }
                        });
                    }
                    const tempSnap = await getDoc(cfgDoc('patrol_temp_records'));
                    if (tempSnap.exists()) {
                        const remoteTemps = tempSnap.data()?.records || {};
                        Object.keys(remoteTemps).forEach(tk => {
                            if (tk.startsWith(monthPrefix)) {
                                patrolTempRecords[tk] = window.deepMergeTempDay(remoteTemps[tk] || {}, patrolTempRecords[tk] || {});
                            }
                        });
                    }
                } catch (e) {
                    console.warn('雲端剔檔整月同步略過，改以本機資料匯出:', e);
                }
            }

            const matrixHeader1 = ['樓層', '攤位編號', '售賣種類', '承租人姓名', '性別', '全月A(檔主)', '全月1(協作)', '全月0(無人)'];
            const matrixHeader2 = ['', '', '', '', '', '', '', ''];

            for (let d = 1; d <= daysInMonth; d++) {
                const dKey = `${monthPrefix}-${pad(d)}`;
                const wName = weekNames[new Date(yearNum, monthNum - 1, d).getDay()];
                matrixHeader1.push(`${monthNum}/${d}(${wName})`, '', '', '');
                matrixHeader2.push('上9', '上11', '下4', '下6');
            }

            const matrixRows = [
                [`${yearNum}年${monthNum}月 剔檔整月統計總表`],
                matrixHeader1,
                matrixHeader2
            ];

            window.getPatrolStalls().forEach(s => {
                const k = window.getPatrolKey(s);
                let cntA = 0, cnt1 = 0, cnt0 = 0;
                const dailyCells = [];

                for (let d = 1; d <= daysInMonth; d++) {
                    const dKey = `${monthPrefix}-${pad(d)}`;
                    const rec = (monthPatrolData[dKey] || {})[k] || {};
                    PATROL_TIME_SLOTS.forEach(slot => {
                        const val = rec[slot] || '';
                        if (val === 'A') cntA++;
                        else if (val === '1') cnt1++;
                        else if (val === '0') cnt0++;
                        dailyCells.push(val);
                    });
                }

                matrixRows.push([
                    s.floor, s.id, s.type, s.name, s.gender,
                    cntA, cnt1, cnt0,
                    ...dailyCells
                ]);
            });

            const listRows = [
                [`${yearNum}年${monthNum}月 剔檔每日明細表`],
                ['日期', '星期', '樓層', '攤位編號', '售賣種類', '承租人姓名', '性別', '上午9點', '上午11點', '下午4點', '下午6點']
            ];

            for (let d = 1; d <= daysInMonth; d++) {
                const dKey = `${monthPrefix}-${pad(d)}`;
                const wName = weekNames[new Date(yearNum, monthNum - 1, d).getDay()];
                const dayRecs = monthPatrolData[dKey] || {};
                const hasAny = Object.keys(dayRecs).some(k => k !== '_clearedAt' && k !== '_ts');
                if (!hasAny) continue;

                window.getPatrolStalls().forEach(s => {
                    const k = window.getPatrolKey(s);
                    const rec = dayRecs[k] || {};
                    listRows.push([
                        dKey, wName, s.floor, s.id, s.type, s.name, s.gender,
                        rec['上午9點'] || '',
                        rec['上午11點'] || '',
                        rec['下午4點'] || '',
                        rec['下午6點'] || ''
                    ]);
                });
            }

            const tempSlotLabels = ['9:00', '12:00', '15:00', '18:00'];
            const tempHeader = [
                '日期', '時間',
                ...RAW_TEMPERATURE_POINTS.map((pt, idx) => idx === 0 ? '一樓稽查室對面' : pt.name),
                '姓名'
            ];
            const tempRows = [
                ['紅街市溫度統計表 (月度詳細數據)'],
                tempHeader
            ];
            const tempMerges = [
                { s: { r: 0, c: 0 }, e: { r: 0, c: RAW_TEMPERATURE_POINTS.length + 2 } }
            ];

            for (let d = 1; d <= daysInMonth; d++) {
                const dKey = `${monthPrefix}-${pad(d)}`;
                const dayTemps = patrolTempRecords[dKey] || {};
                const startRowIdx = tempRows.length;
                const pointSums = RAW_TEMPERATURE_POINTS.map(() => ({ sum: 0, cnt: 0 }));

                PATROL_TIME_SLOTS.forEach((slot, sIdx) => {
                    const slotData = dayTemps[slot] || {};
                    const vals = RAW_TEMPERATURE_POINTS.map((pt, pIdx) => {
                        const raw = slotData[pt.id];
                        const num = parseFloat(raw);
                        if (raw !== undefined && raw !== null && String(raw).trim() !== '' && !isNaN(num)) {
                            pointSums[pIdx].sum += num;
                            pointSums[pIdx].cnt += 1;
                            return num;
                        }
                        return '';
                    });
                    tempRows.push([
                        sIdx === 0 ? `${d}日` : '',
                        tempSlotLabels[sIdx] || slot,
                        ...vals,
                        slotData.recorder || ''
                    ]);
                });

const excelStartRow = startRowIdx + 1;
                const excelEndRow = startRowIdx + PATROL_TIME_SLOTS.length;
                tempRows.push([
                    '',
                    '日平均',
                    ...RAW_TEMPERATURE_POINTS.map((_, pIdx) => {
                        const col = XLSX.utils.encode_col(pIdx + 2);
                        return { t: 'n', f: `IFERROR(AVERAGE(${col}${excelStartRow}:${col}${excelEndRow}),"")` };
                    }),
                    ''
                ]);

                tempMerges.push({ s: { r: startRowIdx, c: 0 }, e: { r: startRowIdx + PATROL_TIME_SLOTS.length, c: 0 } });
            }

            const wb = XLSX.utils.book_new();
            const wsMatrix = XLSX.utils.aoa_to_sheet(matrixRows);
            const wsList = XLSX.utils.aoa_to_sheet(listRows);
            const wsTemp = XLSX.utils.aoa_to_sheet(tempRows);

            wsMatrix['!cols'] = [
                { wch: 8 }, { wch: 9 }, { wch: 10 }, { wch: 10 }, { wch: 5 },
                { wch: 11 }, { wch: 11 }, { wch: 11 },
                ...Array(daysInMonth * 4).fill({ wch: 5 })
            ];
            wsMatrix['!merges'] = [
                { s: { r: 0, c: 0 }, e: { r: 0, c: 7 + daysInMonth * 4 } },
                ...Array.from({ length: 8 }, (_, c) => ({ s: { r: 1, c }, e: { r: 2, c } })),
                ...Array.from({ length: daysInMonth }, (_, d) => ({ s: { r: 1, c: 8 + d * 4 }, e: { r: 1, c: 11 + d * 4 } }))
            ];
            wsList['!cols'] = [{ wch: 12 }, { wch: 6 }, { wch: 8 }, { wch: 9 }, { wch: 10 }, { wch: 10 }, { wch: 6 }, { wch: 9 }, { wch: 9 }, { wch: 9 }, { wch: 9 }];
            wsTemp['!cols'] = [{ wch: 8 }, { wch: 9 }, ...RAW_TEMPERATURE_POINTS.map(pt => ({ wch: Math.max(9, pt.name.length * 2 + 1) })), { wch: 10 }];
            wsTemp['!merges'] = tempMerges;
            wsTemp['!pageSetup'] = { orientation: 'landscape' };

            XLSX.utils.book_append_sheet(wb, wsMatrix, `${monthNum}月剔檔總表(橫表)`);
            XLSX.utils.book_append_sheet(wb, wsList, `${monthNum}月剔檔明細(直表)`);
            XLSX.utils.book_append_sheet(wb, wsTemp, `${monthNum}月溫度統計`);

            XLSX.writeFile(wb, `${yearNum}年${mStr}月_剔檔與溫度整月報表.xlsx`);
            window.writeGalleryLog('導出巡查報表', `整月: ${yearNum}年${mStr}月`, '整月剔檔與溫度 Excel 報表');
            window.showToast(`✅ 已成功匯出【${yearNum}年${monthNum}月】整月剔檔與溫度報表！`);
        };

        window.exportPatrolExcelCSV = () => {
            if (!_requirePatrolAccess()) return;
            document.getElementById('patrolExportModal')?.remove();
            const baseDate = currentPatrolDate || getTodayDateStr();
            const [initY, initM] = baseDate.split('-').map(Number);
            window._patrolExportYear = window._patrolExportYear || initY || new Date().getFullYear();

            const renderModalContent = () => {
                const y = window._patrolExportYear;
                const monthsHtml = Array.from({ length: 12 }, (_, idx) => {
                    const m = idx + 1;
                    const isCurMonth = (y === initY && m === initM);
                    return `
                        <button type="button" onclick="window.exportMonthlyPatrolExcel(${y}, ${m})"
                            class="py-2.5 px-2 rounded-xl border text-xs font-black transition-all active:scale-95 flex flex-col items-center justify-center gap-0.5 ${
                                isCurMonth
                                    ? 'bg-emerald-600 text-white border-emerald-700 shadow-md ring-2 ring-emerald-300'
                                    : 'bg-slate-50 hover:bg-emerald-50 text-slate-800 border-slate-200 hover:border-emerald-300'
                            }">
                            <span class="text-sm font-mono">${m}月</span>
                            <span class="text-[9.5px] ${isCurMonth ? 'text-emerald-100' : 'text-slate-400'}">整月匯出</span>
                        </button>`;
                }).join('');

                const modalEl = document.getElementById('patrolExportModal');
                if (!modalEl) return;
                const isFirstExpRender = !modalEl.firstElementChild;
                modalEl.innerHTML = `
                    <div class="bg-white rounded-2xl p-4 w-full max-w-[340px] shadow-2xl border border-slate-200 ${isFirstExpRender ? 'animate-pop-in' : ''} select-none" onclick="event.stopPropagation()">
                        <div class="flex items-center justify-between pb-2.5 mb-3 border-b border-slate-100">
                            <div class="flex items-center gap-1.5">
                                <span class="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                                <h3 class="font-black text-sm text-slate-800">匯出剔檔與溫度 Excel</h3>
                            </div>
                            <button type="button" onclick="document.getElementById('patrolExportModal')?.remove()" class="text-slate-400 hover:text-slate-600 px-1.5 py-0.5 text-sm font-black">✕</button>
                        </div>

                        <div class="flex items-center justify-between bg-slate-100 rounded-xl p-1.5 mb-3">
                            <button type="button" onclick="window._patrolExportYear--; window._refreshPatrolExportModal();" class="px-3 py-1 bg-white hover:bg-slate-50 rounded-lg text-xs font-black text-slate-700 shadow-2xs active:scale-95">◀ 上一年</button>
                            <span class="font-mono font-black text-sm text-slate-800">${y} 年</span>
                            <button type="button" onclick="window._patrolExportYear++; window._refreshPatrolExportModal();" class="px-3 py-1 bg-white hover:bg-slate-50 rounded-lg text-xs font-black text-slate-700 shadow-2xs active:scale-95">下一年 ▶</button>
                        </div>

                        <div class="text-[11px] font-bold text-slate-500 mb-2 text-center">👇 點擊月份直接匯出【該月整月】報表：</div>

                        <div class="grid grid-cols-3 gap-2 mb-3">
                            ${monthsHtml}
                        </div>

                        <div class="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                            <button type="button" onclick="document.getElementById('patrolExportModal')?.remove(); window.exportSingleDayPatrolExcel('${baseDate}');"
                                class="flex-1 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-black active:scale-95 transition-all">
                                📄 僅匯出單日 (${baseDate})
                            </button>
                            <button type="button" onclick="document.getElementById('patrolExportModal')?.remove()"
                                class="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold active:scale-95">
                                取消
                            </button>
                        </div>
                    </div>`;
            };

            window._refreshPatrolExportModal = renderModalContent;

            const wrapper = document.createElement('div');
            wrapper.id = 'patrolExportModal';
            wrapper.className = 'fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[9999] flex items-center justify-center p-4';
            wrapper.onclick = (e) => { if (e.target === wrapper) wrapper.remove(); };
            document.body.appendChild(wrapper);
            renderModalContent();
        };


