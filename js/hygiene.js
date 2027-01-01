        const HYGIENE_OPT1_LIST = ['清潔', '更換'];
        const HYGIENE_OPT2_LIST = ['牆身', '枱面', '地面'];
        const HYGIENE_OPT3_LIST = ['青苔', '污跡', '箱子'];

        var hygieneRecordsStore = (window.hygieneRecordsStore && Object.keys(window.hygieneRecordsStore).length) ? window.hygieneRecordsStore : getLocal('work_cache_hygiene_records', {});
        var currentHygieneDate = window.currentHygieneDate || getTodayDateStr();
        window._lastHygieneStaff = '';

        window.ensureHygienePageMounted = () => {
            if ($('hygienePage')) return;
            const refPage = $('patrolPage') || $('galleryPage');
            if (!refPage || !refPage.parentElement) return;
            const page = document.createElement('div');
            page.id = 'hygienePage';
            page.className = 'hidden flex-1 flex-col overflow-hidden h-full w-full px-2 pt-1.5 pb-2';
            refPage.parentElement.appendChild(page);
        };

        const _getStallHygieneWeekday = (s) => {
            const num = parseInt(String(s.code || s.id).replace(/\D/g, ''), 10) || 0;
            if (s.floor === '花園仔') return num <= 20 ? 1 : 2;
            if (s.floor === '地下') {
                if (num <= 9) return 2;
                if (num <= 29) return 3;
                if (num <= 50) return 4;
                if (num <= 67) return 5;
                return 6;
            }
            return 0; // 一樓（週日）
        };

        window.getHygieneDayStalls = (dateStr) => {
            const parts = String(dateStr || getTodayDateStr()).split('-').map(Number);
            const d = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1, 12, 0, 0);
            const dayIdx = isNaN(d.getDay()) ? new Date().getDay() : d.getDay();
            const weekNames = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
            const stalls = window.getPatrolStalls().filter(s => _getStallHygieneWeekday(s) === dayIdx).map(s => s.id);
            return { dayIdx, weekLabel: weekNames[dayIdx], stalls };
        };

        // Fail-Closed 衛生巡查權限守衛
        const _canAccessHygiene = () => {
            if (window.isAdminUnlocked?.()) return true;
            const eff = typeof window.getEffectiveTabVisibilityForCurrentUser === 'function'
                ? window.getEffectiveTabVisibilityForCurrentUser()
                : null;
            return !!(eff && eff.hygiene === true);
        };

        const _requireHygieneAccess = (silent = false) => {
            if (_canAccessHygiene()) return true;
            if (!silent) window.showToast?.('🔒 此功能未開放權限', true);
            return false;
        };

        const _isHygieneHistoricalDate = (dateKey) => {
            const dk = String(dateKey || '').trim();
            if (!/^\d{4}-\d{2}-\d{2}$/.test(dk)) return false;
            return dk < getTodayDateStr();
        };

        const _HYGIENE_EDIT_FIELDS = new Set(['opt1', 'opt2', 'opt3', 'remark', 'improveNote', 'notified', 'redo']);

window.changeHygieneDate = (deltaDays) => {
            if (!_requireHygieneAccess()) return;
            if (deltaDays === 0) {
                currentHygieneDate = getTodayDateStr();
            } else {
                const parts = currentHygieneDate.split('-').map(Number);
                const d = new Date(parts[0], parts[1] - 1, parts[2] + deltaDays, 12, 0, 0);
                currentHygieneDate = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
            }
            window.renderHygienePage();
        };

window.getHygieneDayStaff = (dateKey) => {
            const dayData = hygieneRecordsStore[dateKey] || {};
            if (dayData._meta && dayData._meta.staff) return dayData._meta.staff;
            const legacyRow = Object.keys(dayData).find(k => k !== '_meta' && dayData[k]?.staff);
            return legacyRow ? dayData[legacyRow].staff : '';
        };

        window.updateHygieneDailyStaff = (val) => {
            if (!_requireHygieneAccess()) return;
            const dateKey = currentHygieneDate || getTodayDateStr();
            if (_isHygieneHistoricalDate(dateKey) && !window.isAdminUnlocked?.()) {
                return window.showToast?.('🔒 過往歷史日期的衛生負責人僅限管理員修改', true);
            }
            if (!hygieneRecordsStore[dateKey]) hygieneRecordsStore[dateKey] = {};
            const nowTs = Date.now();
            hygieneRecordsStore[dateKey]._meta = { staff: val, ts: nowTs };
            if (val) window._lastHygieneStaff = val;
            window.writeGalleryLog?.('更新衛生負責人', `${dateKey} → ${val || '清除'}`);

            safeSetLocal('work_cache_hygiene_records', hygieneRecordsStore);
            if (currentUser && db) {
                setDoc(cfgDoc('hygiene_records'), {
                    records: { [dateKey]: { _meta: { staff: val, ts: nowTs } } }
                }, { merge: true }).catch(e => console.warn('衛生客服同步失敗:', e));
            }
            const staffSel = document.getElementById('hygieneDailyStaffSelect');
            if (staffSel) {
                staffSel.value = val || '';
                staffSel.className = `appearance-none text-center bg-white border-2 ${val ? 'border-blue-500 text-blue-700 bg-blue-50/70' : 'border-slate-300 text-slate-700'} rounded-full px-6 py-1.5 text-xs font-black shadow-md cursor-pointer focus:border-blue-600 focus:outline-none active:scale-95 transition-colors`;
                const page = $('hygienePage');
                if (page) page._renderSig = '';
            } else {
                window.renderHygienePage();
            }
        };

        (() => {
            const noop = () => {};
            ['checkTempReminder', 'checkTemperatureReminder', 'showTempReminder', 'triggerTempReminder', 'remindTemperature', 'initTempReminder'].forEach(fn => {
                try {
                    Object.defineProperty(window, fn, { get: () => noop, set: () => {}, configurable: true });
                } catch (e) { window[fn] = noop; }
            });
            const origToast = window.showToast;
            if (typeof origToast === 'function' && !origToast._noTempRemind) {
                const wrappedToast = function(msg, isErr) {
                    const s = String(msg || '');
                    if (s.includes('溫度') && (s.includes('提醒') || s.includes('未填') || s.includes('請填') || s.includes('尚未'))) return;
                    return origToast.apply(this, arguments);
                };
                wrappedToast._noTempRemind = true;
                window.showToast = wrappedToast;
            }
        })();

        window.openHygieneStaffModal = () => {
            if (!_requireHygieneAccess()) return;
            const dateKey = currentHygieneDate || getTodayDateStr();
            if (_isHygieneHistoricalDate(dateKey) && !window.isAdminUnlocked?.()) {
                return window.showToast?.('🔒 過往歷史日期的衛生負責人僅限管理員修改', true);
            }
            const curStaff = window.getHygieneDayStaff(dateKey);
            window.openSharedCsStaffPickerModal({
                title: '👤 請選擇今日巡查客服人員',
                selected: curStaff,
                excludeChief: true,
                onSelect: (name) => window.updateHygieneDailyStaff(name),
                footerHtml: curStaff
                    ? `<button type="button" onclick="window.updateHygieneDailyStaff(''); document.getElementById('sharedCsStaffPickerModal')?.remove();" class="mt-3 w-full py-1.5 rounded-xl text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100">清除已選客服</button>`
                    : ''
            });
        };

window.setHygieneCheck = (stallId, checkType) => {
            if (!_requireHygieneAccess()) return;
            const dateKey = currentHygieneDate || getTodayDateStr();
            if (_isHygieneHistoricalDate(dateKey) && !window.isAdminUnlocked?.()) {
                return window.showToast?.('🔒 過往歷史日期的衛生巡查紀錄僅限管理員修改', true);
            }
            if (!hygieneRecordsStore[dateKey]) hygieneRecordsStore[dateKey] = {};
            if (!hygieneRecordsStore[dateKey][stallId]) {
                hygieneRecordsStore[dateKey][stallId] = { opt1: '', opt2: '', opt3: '', remark: '', improveNote: '', notified: false, checked: false, checkVal: '', redo: false, ts: 0 };
            }
            const rec = hygieneRecordsStore[dateKey][stallId];
            const curVal = rec.checkVal || (rec.checked ? 'V' : '');
            const nextVal = (curVal === checkType) ? '' : checkType;

            rec.checkVal = nextVal;
            rec.checked = (nextVal === 'V');
            rec.ts = Date.now();

            let shouldOpenStaffModal = false;
            if (nextVal && !window.getHygieneDayStaff(dateKey)) {
                const { stalls } = window.getHygieneDayStalls(dateKey);
                const dayData = hygieneRecordsStore[dateKey] || {};
                const inspectedCount = stalls.filter(sId => {
                    const c = dayData[sId]?.checkVal || (dayData[sId]?.checked ? 'V' : '');
                    return c === 'V' || c === 'X';
                }).length;
                if (inspectedCount >= Math.ceil(stalls.length * 0.5)) {
                    shouldOpenStaffModal = true;
                }
            }

            safeSetLocal('work_cache_hygiene_records', hygieneRecordsStore);
            if (currentUser && db) {
                const payload = { [stallId]: { ...rec } };
                if (hygieneRecordsStore[dateKey]._meta) {
                    payload._meta = { ...hygieneRecordsStore[dateKey]._meta };
                }
                setDoc(cfgDoc('hygiene_records'), { records: { [dateKey]: payload } }, { merge: true }).catch(() => {});
            }

if (typeof window.updateSingleHygieneRowUI === 'function') {
                window.updateSingleHygieneRowUI(stallId);
            } else {
                window.renderHygienePage();
            }
            if (shouldOpenStaffModal) {
                window.openHygieneStaffModal();
            }
        };

        window.updateHygieneField = (stallId, field, val) => {
            if (!_requireHygieneAccess()) return;
            if (!_HYGIENE_EDIT_FIELDS.has(field)) return;
            const dateKey = currentHygieneDate || getTodayDateStr();
            if (_isHygieneHistoricalDate(dateKey) && !window.isAdminUnlocked?.()) {
                return window.showToast?.('🔒 過往歷史日期的衛生巡查紀錄僅限管理員修改', true);
            }
            if (!hygieneRecordsStore[dateKey]) hygieneRecordsStore[dateKey] = {};
            if (!hygieneRecordsStore[dateKey][stallId]) {
                hygieneRecordsStore[dateKey][stallId] = { opt1: '', opt2: '', opt3: '', remark: '', notified: false, checked: false, checkVal: '', ts: 0 };
            }
            const rec = hygieneRecordsStore[dateKey][stallId];
            const nowTs = Date.now();

            if (field === 'notified') {
                rec.notified = !rec.notified;
            } else {
                rec[field] = val;
            }
            rec.ts = nowTs;

            const pushHygieneToCloud = () => {
                if (!currentUser || !db) return;
                const latestRec = hygieneRecordsStore[dateKey]?.[stallId];
                if (!latestRec) return;
                const payload = { [stallId]: { ...latestRec } };
                if (hygieneRecordsStore[dateKey]._meta) {
                    payload._meta = { ...hygieneRecordsStore[dateKey]._meta };
                }
                setDoc(cfgDoc('hygiene_records'), {
                    records: { [dateKey]: payload }
                }, { merge: true }).catch(e => console.warn('衛生紀錄雲端同步失敗:', e));
            };

            if (field === 'remark') {
                window._hygieneRemarkTimers = window._hygieneRemarkTimers || {};
                const tKey = `${dateKey}_${stallId}`;
                clearTimeout(window._hygieneRemarkTimers[tKey]);
                window._hygieneRemarkTimers[tKey] = setTimeout(() => {
                    delete window._hygieneRemarkTimers[tKey];
                    safeSetLocal('work_cache_hygiene_records', hygieneRecordsStore);
                    pushHygieneToCloud();
                }, 600);
            } else {
                safeSetLocal('work_cache_hygiene_records', hygieneRecordsStore);
                pushHygieneToCloud();
            }

if (field === 'remark') {
                const card = document.getElementById(`hyg-card-${stallId}`);
                if (card) {
                    const curCheck = rec.checkVal || (rec.checked ? 'V' : '');
                    const hasProblem = Boolean(rec.opt1 || rec.opt2 || rec.opt3 || rec.remark);
                    const rowBgCls = rec.notified
                        ? 'bg-emerald-50/90 border-emerald-500 ring-1 ring-emerald-300'
                        : (hasProblem
                            ? 'bg-rose-50/90 border-rose-400 ring-1 ring-rose-300'
                            : (curCheck === 'V'
                                ? 'bg-emerald-50/75 border-emerald-400'
                                : (curCheck === 'X' ? 'bg-rose-50/60 border-rose-300' : 'bg-white border-slate-200')));
                    card.className = `w-full px-1.5 py-1 rounded-xl border ${rowBgCls} shadow-2xs flex items-center gap-1 whitespace-nowrap overflow-hidden transition-all`;
                }
                window.updateHygieneStatsBar?.();
                return;
            }

            if (typeof window.updateSingleHygieneRowUI === 'function') {
                window.updateSingleHygieneRowUI(stallId);
            } else {
                window.renderHygienePage();
            }
        };

window.hygieneCalOpen = false;
        window.hygieneCalViewYear = 0;
        window.hygieneCalViewMonth = 0;

        window.hasHygieneRecordOnDate = (dKey) => {
            const dayObj = hygieneRecordsStore?.[dKey];
            if (!dayObj || typeof dayObj !== 'object') return false;
            return Object.keys(dayObj).some(k => {
                if (k === '_meta') return Boolean(dayObj._meta?.staff);
                const r = dayObj[k];
                return r && (r.checked || r.checkVal || r.redo || r.opt1 || r.opt2 || r.opt3 || (r.remark && r.remark.trim()));
            });
        };

        window.toggleHygieneCalendar = (e) => {
            if (e) e.stopPropagation();
            window.hygieneCalOpen = !window.hygieneCalOpen;
            window._hygieneCalFirstOpen = window.hygieneCalOpen;
            if (window.hygieneCalOpen) {
                const parts = String(currentHygieneDate || getTodayDateStr()).split('-').map(Number);
                window.hygieneCalViewYear = parts[0] || new Date().getFullYear();
                window.hygieneCalViewMonth = parts[1] || (new Date().getMonth() + 1);
            }
            const calHost = document.getElementById('hygieneCalHost');
            if (calHost) calHost.innerHTML = window.buildHygieneCalendarHtml();
            else window.renderHygienePage();
        };

        window.changeHygieneCalMonth = (delta, e) => {
            if (e) e.stopPropagation();
            let y = window.hygieneCalViewYear || new Date().getFullYear();
            let m = (window.hygieneCalViewMonth || (new Date().getMonth() + 1)) + delta;
            if (m < 1) { m = 12; y--; }
            if (m > 12) { m = 1; y++; }
            window.hygieneCalViewYear = y;
            window.hygieneCalViewMonth = m;
            window._hygieneCalFirstOpen = false;
            const calHost = document.getElementById('hygieneCalHost');
            if (calHost) calHost.innerHTML = window.buildHygieneCalendarHtml();
            else window.renderHygienePage();
        };

        window.selectHygieneCalDate = (dStr, e) => {
            if (e) e.stopPropagation();
            if (!_requireHygieneAccess()) return;
            currentHygieneDate = dStr;
            window.hygieneCalOpen = false;
            window.renderHygienePage();
        };

        window.jumpHygieneToday = (e) => {
            if (e) e.stopPropagation();
            if (!_requireHygieneAccess()) return;
            currentHygieneDate = getTodayDateStr();
            window.hygieneCalOpen = false;
            window.renderHygienePage();
        };

window.clearCurrentHygieneDay = (e) => {
            if (e) e.stopPropagation();
            if (!_requireHygieneAccess()) return;
            const dateKey = currentHygieneDate || getTodayDateStr();
            if (_isHygieneHistoricalDate(dateKey)) {
                return window.showToast?.('🔒 嚴禁清除過往歷史衛生稽查紀錄', true);
            }
            if (!window.isAdminUnlocked?.()) {
                if (typeof window.openAdminAuthModal === 'function') {
                    window.openAdminAuthModal({
                        title: '管理員驗證（清除當日衛生紀錄）',
                        forcePrompt: true,
                        onSuccess: () => window.clearCurrentHygieneDay()
                    });
                } else {
                    window.showToast?.('🔒 清除衛生巡查紀錄僅限管理員操作', true);
                }
                return;
            }
            const doClearHygiene = () => {
                const { stalls } = window.getHygieneDayStalls(dateKey);
                const nowTs = Date.now();
                const clearedDay = { _meta: { staff: '', ts: nowTs } };
                stalls.forEach(sId => {
                    clearedDay[sId] = { opt1: '', opt2: '', opt3: '', remark: '', notified: false, checked: false, checkVal: '', ts: nowTs };
                });
                hygieneRecordsStore[dateKey] = clearedDay;
                safeSetLocal('work_cache_hygiene_records', hygieneRecordsStore);
                if (currentUser && db) {
                    setDoc(cfgDoc('hygiene_records'), {
                        records: { [dateKey]: clearedDay }
                    }, { merge: true }).catch(() => {});
                }
                window.writeGalleryLog?.('清空衛生巡查', dateKey, '清空當日全部衛生紀錄');
                window.hygieneCalOpen = false;
                window.renderHygienePage();
                window.showToast(`🗑️ 已清除 ${dateKey} 的衛生紀錄`);
            };
            if (typeof window.showConfirm === 'function') {
                window.showConfirm('清除衛生巡查紀錄', `確定要清除【${dateKey}】全部衛生巡查紀錄嗎？\n此操作會同步到雲端，且無法復原。`, doClearHygiene);
            } else {
                doClearHygiene();
            }
        };

        window.buildHygieneCalendarHtml = () => {
            if (!window.hygieneCalOpen) return '';
            const y = window.hygieneCalViewYear || new Date().getFullYear();
            const m = window.hygieneCalViewMonth || (new Date().getMonth() + 1);
            const firstDayWeek = new Date(y, m - 1, 1).getDay();
            const daysInMonth = new Date(y, m, 0).getDate();
            const selDate = currentHygieneDate || getTodayDateStr();

            let cellsHtml = '';
            for (let i = 0; i < firstDayWeek; i++) {
                cellsHtml += `<div class="h-9"></div>`;
            }
            for (let d = 1; d <= daysInMonth; d++) {
                const dStr = `${y}-${pad(m)}-${pad(d)}`;
                const isSel = dStr === selDate;
                const hasRec = window.hasHygieneRecordOnDate(dStr);
                const btnCls = isSel
                    ? 'bg-blue-600 text-white shadow-md rounded-2xl font-black'
                    : 'text-slate-800 hover:bg-slate-100 rounded-xl font-bold';
                const dotHtml = hasRec
                    ? `<span class="w-1.5 h-1.5 rounded-full ${isSel ? 'bg-amber-400' : 'bg-emerald-500'} mt-0.5"></span>`
                    : `<span class="w-1.5 h-1.5 mt-0.5 opacity-0"></span>`;

                cellsHtml += `
                    <button type="button" onclick="window.selectHygieneCalDate('${dStr}', event)"
                        class="h-10 w-full flex flex-col items-center justify-center text-sm transition-all active:scale-95 ${btnCls}">
                        <span class="leading-none">${d}</span>
                        ${dotHtml}
                    </button>`;
            }

            const calAnimCls = window._hygieneCalFirstOpen ? 'animate-pop-in' : '';
            window._hygieneCalFirstOpen = false;
            return `
            <div class="fixed inset-0 z-[9980]" onclick="window.hygieneCalOpen=false; const h=document.getElementById('hygieneCalHost'); if(h) h.innerHTML=''; else window.renderHygienePage();"></div>
            <div class="absolute left-2 top-12 z-[9990] bg-white rounded-3xl shadow-2xl border border-slate-200 p-3.5 sm:p-4 w-[290px] max-w-[calc(100vw-1rem)] ${calAnimCls} select-none" onclick="event.stopPropagation()">
                <div class="flex items-center justify-between pb-3 mb-2 border-b border-slate-100">
                    <button type="button" onclick="window.changeHygieneCalMonth(-1, event)" class="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg font-black text-sm">❮</button>
                    <span class="font-black text-base text-slate-900 tracking-tight">${y}年 ${m}月</span>
                    <button type="button" onclick="window.changeHygieneCalMonth(1, event)" class="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg font-black text-sm">❯</button>
                </div>
                <div class="grid grid-cols-7 text-center text-xs font-black mb-1.5">
                    <span class="text-rose-500">日</span>
                    <span class="text-slate-400">一</span>
                    <span class="text-slate-400">二</span>
                    <span class="text-slate-400">三</span>
                    <span class="text-slate-400">四</span>
                    <span class="text-slate-400">五</span>
                    <span class="text-blue-500">六</span>
                </div>
                <div class="grid grid-cols-7 gap-y-1 text-center">
                    ${cellsHtml}
                </div>
                <div class="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs font-black">
                    <span class="flex items-center gap-1.5 text-slate-500">
                        <span class="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>有存檔記錄
                    </span>
                    <div class="flex items-center gap-3">
                        <button type="button" onclick="window.clearCurrentHygieneDay(event)" class="text-rose-600 hover:text-rose-700 active:scale-95">清除此日</button>
                        <button type="button" onclick="window.jumpHygieneToday(event)" class="text-blue-600 hover:text-blue-700 active:scale-95">跳回今天</button>
                    </div>
                </div>
            </div>`;
        };

window.exportSingleDayHygieneExcel = async (targetDate) => {
            if (!_requireHygieneAccess()) return;
            try { await window.ensureXlsxLoaded(); } catch (e) { return window.showToast(e.message, true); }
            const dateKey = targetDate || currentHygieneDate || getTodayDateStr();
            const { weekLabel, stalls } = window.getHygieneDayStalls(dateKey);
            const dayData = hygieneRecordsStore[dateKey] || {};
            const dayStaff = window.getHygieneDayStaff(dateKey);

            let inspectCnt = 0, needImpCnt = 0, doneImpCnt = 0;
            const rows = [
                ['巡查日期', `${dateKey} (${weekLabel})`, '負責客服', dayStaff || ''],
                [],
                ['檔號', '承租人', '選單1(清潔/更換)', '選單2(牆身/枱面/地面)', '選單3(青苔/污跡/箱子)', '備註', '是否完成通知', '巡查(V/X)', '負責客服']
            ];

            stalls.forEach(sId => {
                const ownerName = window.getStallOwnerName(sId);
                const r = dayData[sId] || {};
                const checkText = r.checkVal || (r.checked ? 'V' : '');
                if (checkText === 'V') inspectCnt++;
                const hasProblem = Boolean(r.opt1 || r.opt2 || r.opt3 || r.remark);
                if (hasProblem) {
                    needImpCnt++;
                    if (r.notified) doneImpCnt++;
                }
                rows.push([
                    sId,
                    ownerName || '',
                    r.opt1 || '',
                    r.opt2 || '',
                    r.opt3 || '',
                    r.remark || '',
                    r.notified ? '已完成通知' : (hasProblem ? '未通知' : ''),
                    checkText || '',
                    dayStaff || r.staff || ''
                ]);
            });

            rows[1] = ['單日統計', `已巡(V): ${inspectCnt}/${stalls.length}`, `問題個案數: ${needImpCnt}`, `已完成通知: ${doneImpCnt}`];

            const wb = XLSX.utils.book_new();
            const ws = XLSX.utils.aoa_to_sheet(rows);
            ws['!cols'] = [{ wch: 10 }, { wch: 12 }, { wch: 16 }, { wch: 18 }, { wch: 16 }, { wch: 22 }, { wch: 14 }, { wch: 10 }, { wch: 12 }];
            XLSX.utils.book_append_sheet(wb, ws, '單日衛生巡查');
            XLSX.writeFile(wb, `${dateKey} 衛生巡查單日報表.xlsx`);
            window.writeGalleryLog('導出巡查報表', `衛生單日: ${dateKey}`, `巡查:${inspectCnt} · 問題個案:${needImpCnt}`);
            window.showToast(`✅ 已匯出單日衛生巡查表 (${dateKey})！`);
        };

window.exportMonthlyHygieneExcel = async (yearNum, monthNum) => {
            if (!_requireHygieneAccess()) return;
            try { await window.ensureXlsxLoaded(); } catch (e) { return window.showToast(e.message, true); }
            const yStr = String(yearNum);
            const mStr = pad(monthNum);
            const monthPrefix = `${yStr}-${mStr}`;
            const daysInMonth = new Date(yearNum, monthNum, 0).getDate();

            document.getElementById('hygieneExportModal')?.remove();
            window.showToast(`⏳ 正在讀取並彙整 ${yearNum}年${monthNum}月 衛生巡查資料...`);

            if (currentUser && db && navigator.onLine) {
                try {
                    const docSnap = await getDoc(cfgDoc('hygiene_records'));
                    if (docSnap.exists()) {
                        const remoteRecords = docSnap.data()?.records || {};
                        Object.keys(remoteRecords).forEach(dKey => {
                            if (!dKey.startsWith(monthPrefix)) return;
                            const rDay = remoteRecords[dKey] || {};
                            const lDay = hygieneRecordsStore[dKey] || {};
                            const mergedDay = { ...rDay, ...lDay };
                            const allKeys = new Set([...Object.keys(rDay), ...Object.keys(lDay)]);
                            allKeys.forEach(k => {
                                const rItem = rDay[k];
                                const lItem = lDay[k];
                                if (rItem && lItem && typeof rItem === 'object' && typeof lItem === 'object') {
                                    const rTs = Number(rItem.ts) || 0;
                                    const lTs = Number(lItem.ts) || 0;
                                    mergedDay[k] = rTs > lTs ? { ...rItem } : { ...lItem };
                                } else if (rItem !== undefined && lItem === undefined) {
                                    mergedDay[k] = rItem;
                                }
                            });
                            hygieneRecordsStore[dKey] = mergedDay;
                        });
                    }
                } catch (e) {
                    console.warn('雲端衛生巡查紀錄同步略過，使用本機資料:', e);
                }
            }

            let monthInspectTotal = 0;
            let monthNeedImproveTotal = 0;
            let monthImprovedTotal = 0;

            const dailySummaryRows = [];
            const caseDetailRows = [
                [`${yearNum}年${monthNum}月 衛生巡查問題個案明細表`],
                ['日期', '星期', '檔號', '承租人', '問題項目 (選單1/2/3)', '備註', '是否完成通知', '負責客服']
            ];

            let totalCasesCount = 0;

            for (let d = 1; d <= daysInMonth; d++) {
                const dKey = `${monthPrefix}-${pad(d)}`;
                const { weekLabel, stalls } = window.getHygieneDayStalls(dKey);
                const dayData = hygieneRecordsStore[dKey] || {};
                const dayStaff = window.getHygieneDayStaff(dKey);

                let dayInspect = 0, dayNeedImp = 0, dayDoneImp = 0;

                stalls.forEach(sId => {
                    const ownerName = window.getStallOwnerName(sId);
                    const r = dayData[sId] || {};
                    const checkText = r.checkVal || (r.checked ? 'V' : '');
                    if (checkText === 'V') dayInspect++;

                    const hasProblem = Boolean(r.opt1 || r.opt2 || r.opt3 || r.remark);
                    if (hasProblem) {
                        dayNeedImp++;
                        totalCasesCount++;
                        if (r.notified) dayDoneImp++;

                        const issueParts = [r.opt1, r.opt2, r.opt3].filter(Boolean).join(' / ');
                        caseDetailRows.push([
                            dKey,
                            weekLabel,
                            sId,
                            ownerName || '',
                            issueParts || '其他問題',
                            r.remark || '',
                            r.notified ? '已完成通知' : '未通知',
                            dayStaff || r.staff || ''
                        ]);
                    }
                });

                monthInspectTotal += dayInspect;
                monthNeedImproveTotal += dayNeedImp;
                monthImprovedTotal += dayDoneImp;

                dailySummaryRows.push([
                    dKey,
                    weekLabel,
                    stalls.length,
                    dayInspect,
                    dayNeedImp,
                    dayDoneImp,
                    dayStaff || ''
                ]);
            }

            const summarySheetRows = [
                [`${yearNum}年${monthNum}月 衛生巡查整月統計總表`],
                ['全月巡查總次數', monthInspectTotal, '問題個案總數', monthNeedImproveTotal, '已完成通知個案數', monthImprovedTotal],
                [],
                ['日期', '星期', '應巡檔數', '巡查次數', '問題個案數', '已完成通知數', '負責客服'],
                ...dailySummaryRows,
                ['全月合計', '', dailySummaryRows.reduce((s, r) => s + r[2], 0), monthInspectTotal, monthNeedImproveTotal, monthImprovedTotal, '']
            ];

            caseDetailRows.splice(1, 0, ['問題個案總數 (總共多少個)', totalCasesCount]);
            caseDetailRows.splice(2, 0, []);

            const wb = XLSX.utils.book_new();
            const wsSummary = XLSX.utils.aoa_to_sheet(summarySheetRows);
            const wsDetail = XLSX.utils.aoa_to_sheet(caseDetailRows);

            wsSummary['!cols'] = [{ wch: 14 }, { wch: 10 }, { wch: 14 }, { wch: 12 }, { wch: 18 }, { wch: 12 }, { wch: 14 }];
            wsDetail['!cols'] = [{ wch: 12 }, { wch: 8 }, { wch: 9 }, { wch: 10 }, { wch: 24 }, { wch: 20 }, { wch: 14 }, { wch: 12 }];

            XLSX.utils.book_append_sheet(wb, wsSummary, `${monthNum}月統計總表`);
            XLSX.utils.book_append_sheet(wb, wsDetail, `${monthNum}月問題個案明細`);
            XLSX.writeFile(wb, `${yearNum}年${mStr}月_衛生巡查整月統計及個案明細.xlsx`);
            window.writeGalleryLog('導出巡查報表', `衛生整月: ${yearNum}年${mStr}月`, `巡查:${monthInspectTotal} · 問題個案:${monthNeedImproveTotal}`);
            window.showToast(`✅ 已匯出【${yearNum}年${monthNum}月】統計表與個案明細（共 ${totalCasesCount} 個案）！`);
        };

        window.exportHygieneExcel = () => {
            if (!_requireHygieneAccess()) return;
            document.getElementById('hygieneExportModal')?.remove();
            const baseDate = currentHygieneDate || getTodayDateStr();
            const [initY, initM] = baseDate.split('-').map(Number);
            window._hygieneExportYear = window._hygieneExportYear || initY || new Date().getFullYear();

            const renderModalContent = () => {
                const y = window._hygieneExportYear;
                const monthsHtml = Array.from({ length: 12 }, (_, idx) => {
                    const m = idx + 1;
                    const isCurMonth = (y === initY && m === initM);
                    return `
                        <button type="button" onclick="window.exportMonthlyHygieneExcel(${y}, ${m})"
                            class="py-2.5 px-2 rounded-xl border text-xs font-black transition-all active:scale-95 flex flex-col items-center justify-center gap-0.5 ${
                                isCurMonth
                                    ? 'bg-emerald-600 text-white border-emerald-700 shadow-md ring-2 ring-emerald-300'
                                    : 'bg-slate-50 hover:bg-emerald-50 text-slate-800 border-slate-200 hover:border-emerald-300'
                            }">
                            <span class="text-sm font-mono">${m}月</span>
                            <span class="text-[9.5px] ${isCurMonth ? 'text-emerald-100' : 'text-slate-400'}">整月匯出</span>
                        </button>`;
                }).join('');

                const modalEl = document.getElementById('hygieneExportModal');
                if (!modalEl) return;
                const isFirstHygExp = !modalEl.firstElementChild;
                modalEl.innerHTML = `
                    <div class="bg-white rounded-2xl p-4 w-full max-w-[340px] shadow-2xl border border-slate-200 ${isFirstHygExp ? 'animate-pop-in' : ''} select-none" onclick="event.stopPropagation()">
                        <div class="flex items-center justify-between pb-2.5 mb-3 border-b border-slate-100">
                            <div class="flex items-center gap-1.5">
                                <span class="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                                <h3 class="font-black text-sm text-slate-800">匯出衛生巡查統計與個案明細</h3>
                            </div>
                            <button type="button" onclick="document.getElementById('hygieneExportModal')?.remove()" class="text-slate-400 hover:text-slate-600 px-1.5 py-0.5 text-sm font-black">✕</button>
                        </div>

                        <div class="flex items-center justify-between bg-slate-100 rounded-xl p-1.5 mb-3">
                            <button type="button" onclick="window._hygieneExportYear--; window._refreshHygieneExportModal();" class="px-3 py-1 bg-white hover:bg-slate-50 rounded-lg text-xs font-black text-slate-700 shadow-2xs active:scale-95">◀ 上一年</button>
                            <span class="font-mono font-black text-sm text-slate-800">${y} 年</span>
                            <button type="button" onclick="window._hygieneExportYear++; window._refreshHygieneExportModal();" class="px-3 py-1 bg-white hover:bg-slate-50 rounded-lg text-xs font-black text-slate-700 shadow-2xs active:scale-95">下一年 ▶</button>
                        </div>

                        <div class="text-[11px] font-bold text-slate-500 mb-2 text-center">👇 點擊月份直接匯出【該月整月統計＋個案明細】：</div>

                        <div class="grid grid-cols-3 gap-2 mb-3">
                            ${monthsHtml}
                        </div>

                        <div class="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                            <button type="button" onclick="document.getElementById('hygieneExportModal')?.remove(); window.exportSingleDayHygieneExcel('${baseDate}');"
                                class="flex-1 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-black active:scale-95 transition-all">
                                📄 僅匯出單日 (${baseDate})
                            </button>
                            <button type="button" onclick="document.getElementById('hygieneExportModal')?.remove()"
                                class="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold active:scale-95">
                                取消
                            </button>
                        </div>
                    </div>`;
            };

            window._refreshHygieneExportModal = renderModalContent;

            const wrapper = document.createElement('div');
            wrapper.id = 'hygieneExportModal';
            wrapper.className = 'fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[9999] flex items-center justify-center p-4';
            wrapper.onclick = (e) => { if (e.target === wrapper) wrapper.remove(); };
            document.body.appendChild(wrapper);
            renderModalContent();
        };

window.updateHygieneStatsBar = () => {
            const bar = document.getElementById('hygieneStatsSummaryBar');
            if (!bar) return;
            const dateKey = currentHygieneDate || getTodayDateStr();
            const { stalls } = window.getHygieneDayStalls(dateKey);
            const dayData = hygieneRecordsStore[dateKey] || {};

            let inspectedCount = 0;
            let needImproveCount = 0;
            let improvedCount = 0;

            stalls.forEach(sId => {
                const r = dayData[sId] || {};
                const cur = r.checkVal || (r.checked ? 'V' : '');
                if (cur === 'V') inspectedCount++;
const hasProblem = Boolean(r.opt1 || r.opt2 || r.opt3 || r.remark);
                if (hasProblem) {
                    needImproveCount++;
                    if (r.notified) improvedCount++;
                }
            });

            const nextSig = `${inspectedCount}/${stalls.length}/${needImproveCount}/${improvedCount}`;
            if (bar.dataset.statsSig === nextSig) return;
            bar.dataset.statsSig = nextSig;
            bar.innerHTML = `
                <span class="text-[10.5px] font-black px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">巡查 ${inspectedCount}/${stalls.length}</span>
                <span class="text-[10.5px] font-black px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-300">需改善 ${needImproveCount}</span>
                <span class="text-[10.5px] font-black px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-300">已改善 ${improvedCount}</span>
            `;
        };

window.renderHygienePage = () => {
            window.ensureHygienePageMounted();
            const page = $('hygienePage');
            if (!page) return;
            if (!_canAccessHygiene()) {
                page.innerHTML = '';
                return;
            }

            const oldScrollEl = document.getElementById('hygieneListScrollArea');
            const savedScrollTop = oldScrollEl ? oldScrollEl.scrollTop : (window._hygieneSavedScrollTop || 0);

            const dateKey = currentHygieneDate || getTodayDateStr();
            const { weekLabel, stalls } = window.getHygieneDayStalls(dateKey);
            const dayData = hygieneRecordsStore[dateKey] || {};
            const dayStaff = window.getHygieneDayStaff(dateKey);
            const csList = ((Array.isArray(csMembersStore) && csMembersStore.length)
                ? csMembersStore
                : ['蔣開紅', '何雪芬', '黃美濃', '林浩霆', '黃永超', '李頌瑤', '譚建安', '甘永寧', '陳麗嬋', '姚桂菊', '嚴飛菲']
            ).filter(m => m !== '周靜儀');

            const bottomStaffOptions = [`<option value="">👤 客服人員 ▾</option>`]
                .concat(csList.map(m => `<option value="${window.esc(m)}" ${dayStaff === m ? 'selected' : ''}>👤 ${window.esc(m)} ▾</option>`))
                .join('');

            window.buildHygieneRowHtml = (sId, dayDataMap) => {
                const r = (dayDataMap || {})[sId] || {};
                const ownerName = window.getStallOwnerName(sId);
                const curCheck = r.checkVal || (r.checked ? 'V' : '');
                const isNotified = !!r.notified;
                const hasProblem = Boolean(r.opt1 || r.opt2 || r.opt3 || r.remark);

                const rowBgCls = isNotified
                    ? 'bg-emerald-50/90 border-emerald-500 ring-1 ring-emerald-300'
                    : (hasProblem
                        ? 'bg-rose-50/90 border-rose-400 ring-1 ring-rose-300'
                        : (curCheck === 'V'
                            ? 'bg-emerald-50/75 border-emerald-400'
                            : (curCheck === 'X' ? 'bg-rose-50/60 border-rose-300' : 'bg-white border-slate-200')));

                const notifyBtnCls = isNotified
                    ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs'
                    : 'bg-white text-slate-600 border-slate-300 hover:bg-emerald-50 hover:text-emerald-700';

                return `
                <div id="hyg-card-${sId}" class="w-full px-1.5 py-1 rounded-xl border ${rowBgCls} shadow-2xs flex items-center gap-1 whitespace-nowrap overflow-hidden transition-all">
                    <span class="w-[36px] sm:w-[40px] h-[26px] flex items-center justify-center bg-slate-900 text-white font-mono font-black text-[10px] sm:text-[10.5px] rounded-md shrink-0 leading-none" title="${window.escAttr ? window.escAttr(ownerName) : window.esc(ownerName)}">${sId}</span>
                    <select onchange="window.updateHygieneField('${sId}', 'opt1', this.value)" style="text-align-last: center;"
                        class="w-[30px] sm:w-[34px] h-[26px] appearance-none text-center bg-slate-50 border ${r.opt1 ? 'border-blue-400 text-blue-700 bg-blue-50/40' : 'border-slate-300 text-slate-500'} rounded-md p-0 text-[10px] sm:text-[10.5px] font-black shrink-0 cursor-pointer leading-none focus:border-blue-500 focus:outline-none">
                        <option value="">--</option>
                        ${HYGIENE_OPT1_LIST.map(o => `<option value="${o}" ${r.opt1 === o ? 'selected' : ''}>${o}</option>`).join('')}
                    </select>
                    <select onchange="window.updateHygieneField('${sId}', 'opt2', this.value)" style="text-align-last: center;"
                        class="w-[30px] sm:w-[34px] h-[26px] appearance-none text-center bg-slate-50 border ${r.opt2 ? 'border-blue-400 text-blue-700 bg-blue-50/40' : 'border-slate-300 text-slate-500'} rounded-md p-0 text-[10px] sm:text-[10.5px] font-black shrink-0 cursor-pointer leading-none focus:border-blue-500 focus:outline-none">
                        <option value="">--</option>
                        ${HYGIENE_OPT2_LIST.map(o => `<option value="${o}" ${r.opt2 === o ? 'selected' : ''}>${o}</option>`).join('')}
                    </select>
                    <select onchange="window.updateHygieneField('${sId}', 'opt3', this.value)" style="text-align-last: center;"
                        class="w-[30px] sm:w-[34px] h-[26px] appearance-none text-center bg-slate-50 border ${r.opt3 ? 'border-blue-400 text-blue-700 bg-blue-50/40' : 'border-slate-300 text-slate-500'} rounded-md p-0 text-[10px] sm:text-[10.5px] font-black shrink-0 cursor-pointer leading-none focus:border-blue-500 focus:outline-none">
                        <option value="">--</option>
                        ${HYGIENE_OPT3_LIST.map(o => `<option value="${o}" ${r.opt3 === o ? 'selected' : ''}>${o}</option>`).join('')}
                    </select>
                    <input type="text" value="${window.escAttr ? window.escAttr(r.remark || '') : window.esc(r.remark || '')}" placeholder="備註"
                        oninput="window.updateHygieneField('${sId}', 'remark', this.value)"
                        class="flex-1 min-w-[32px] w-0 h-[26px] bg-slate-50 border border-slate-300 rounded-md px-1 sm:px-1.5 py-0 text-[11px] font-bold text-slate-800 leading-none transition-all focus:bg-white focus:border-blue-500 focus:outline-none">
                    <div class="flex items-center gap-0.5 shrink-0 h-[26px]">
                        <span class="hidden sm:inline text-[10px] font-black text-slate-600 select-none mr-0.5">巡查</span>
                        <button type="button" onclick="window.setHygieneCheck('${sId}', 'V')" title="正常 / 合格"
                            class="w-[24px] h-[26px] flex items-center justify-center rounded-md border shrink-0 active:scale-90 transition-all ${curCheck === 'V' ? 'bg-emerald-500 text-white border-emerald-600 shadow-2xs' : 'bg-white text-slate-400 border-slate-300 hover:text-emerald-600 hover:bg-emerald-50/50'}">
                            <svg class="w-3.5 h-3.5 pointer-events-none" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"></polyline></svg>
                        </button>
                        <button type="button" onclick="window.setHygieneCheck('${sId}', 'X')" title="沒有查"
                            class="w-[24px] h-[26px] flex items-center justify-center rounded-md border shrink-0 active:scale-90 transition-all ${curCheck === 'X' ? 'bg-rose-500 text-white border-rose-600 shadow-2xs' : 'bg-white text-slate-400 border-slate-300 hover:text-rose-600 hover:bg-rose-50/50'}">
                            <svg class="w-3.5 h-3.5 pointer-events-none" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                        </button>
                    </div>
                    <button type="button" onclick="window.updateHygieneField('${sId}', 'notified')"
                        class="w-[46px] sm:w-[52px] h-[26px] flex items-center justify-center rounded-md text-[9.5px] sm:text-[10px] font-black border shrink-0 leading-none active:scale-95 transition-all ${notifyBtnCls}">
                        ${isNotified ? '✔已通知' : '完成通知'}
                    </button>
                </div>`;
            };

            window.updateSingleHygieneRowUI = (sId) => {
                const card = document.getElementById(`hyg-card-${sId}`);
                if (!card) return window.renderHygienePage();
                const dKey = currentHygieneDate || getTodayDateStr();
                card.outerHTML = window.buildHygieneRowHtml(sId, hygieneRecordsStore[dKey] || {});
                const page = $('hygienePage');
                if (page) page._renderSig = '';
                window.updateHygieneStatsBar?.();
            };

            const rowsHtml = stalls.map(sId => window.buildHygieneRowHtml(sId, dayData)).join('');
            const nextPageHtml = `
                <div class="relative bg-white rounded-2xl px-2.5 py-1.5 mb-2 border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-1.5 shrink-0">
                    <div class="flex items-center gap-1 shrink-0">
                        <button type="button" onclick="window.changeHygieneDate(-1)" class="px-1.5 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-[11px] font-black text-slate-700 active:scale-95">◀</button>
                        <button type="button" onclick="window.toggleHygieneCalendar(event)" class="flex items-center gap-1 px-2 py-1 bg-slate-50 hover:bg-blue-50/60 border border-slate-200 rounded-xl text-xs font-black text-blue-700 active:scale-95 transition-colors" title="${dateKey}">
                            <span class="text-slate-800">衛生巡查</span>
                            <span>${weekLabel}</span>
                            <span class="w-4 h-4 rounded bg-blue-100 text-blue-600 inline-flex items-center justify-center text-[11px]">📅</span>
                        </button>
                        <button type="button" onclick="window.changeHygieneDate(1)" class="px-1.5 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-[11px] font-black text-slate-700 active:scale-95">▶</button>
                    </div>

                    <div class="flex items-center gap-1 flex-wrap justify-end">
                        <div id="hygieneStatsSummaryBar" class="flex items-center gap-1 flex-wrap"></div>
                        <button type="button" onclick="window.exportHygieneExcel()" class="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-black shadow-2xs active:scale-95">匯出</button>
                    </div>

                    <div id="hygieneCalHost" class="contents">${window.buildHygieneCalendarHtml()}</div>
                </div>

                <div id="hygieneListScrollArea" class="flex-1 overflow-y-auto space-y-1.5 pb-20 pr-0.5">
                    ${rowsHtml}
                </div>

                <div class="pt-2 pb-2 flex justify-center shrink-0">
                    <select id="hygieneDailyStaffSelect" onchange="window.updateHygieneDailyStaff(this.value)"
                        class="appearance-none text-center bg-white border-2 ${dayStaff ? 'border-blue-500 text-blue-700 bg-blue-50/70' : 'border-slate-300 text-slate-700'} rounded-full px-6 py-1.5 text-xs font-black shadow-md cursor-pointer focus:border-blue-600 focus:outline-none active:scale-95 transition-colors">
                        ${bottomStaffOptions}
                    </select>
                </div>
            `;
            if (page._renderSig !== nextPageHtml) {
                page._renderSig = nextPageHtml;
                page.innerHTML = nextPageHtml;
                window.updateHygieneStatsBar();
                const newScrollEl = document.getElementById('hygieneListScrollArea');
                if (newScrollEl && savedScrollTop > 0) {
                    newScrollEl.scrollTop = savedScrollTop;
                }
            } else {
                window.updateHygieneStatsBar();
            }
        };

