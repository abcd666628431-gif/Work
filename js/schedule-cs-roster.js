// 客服週排班表模組（按需延遲載入：週班表、筆刷設定、批次匯入）
        const _CS_PRESET_EDIT_FIELDS = new Set(['code', 'time', 'work', 'rest']);

        window._csRosterDebounceTimer = null;
        window._csRosterSyncDirty = false;
        window.flushCsWeeklyRosterSave = () => {
            if (!window.canCurrentUserEditScheduleRole('cs')) {
                window._csRosterSyncDirty = false;
                return;
            }
            if (window._csPresetSaveTimer) {
                clearTimeout(window._csPresetSaveTimer);
                window._csPresetSaveTimer = null;
                window._csRosterSyncDirty = true;
            }
            if (window._csRosterDebounceTimer) {
                clearTimeout(window._csRosterDebounceTimer);
                window._csRosterDebounceTimer = null;
                window._csRosterSyncDirty = true;
            }
            if (!window._csRosterSyncDirty) return;
            window._csRosterSyncDirty = false;
            window.pruneDateMapInPlace(window.csWeeklyRosterStore, CLOUD_HISTORY_KEEP_DAYS);
            safeSetLocal('work_cache_cs_weekly_roster', window.csWeeklyRosterStore);
            safeSetLocal('work_cache_cs_shift_presets', window.csShiftPresets);
            syncConfig('cs_weekly_roster', {
                roster: window.csWeeklyRosterStore,
                presets: window.csShiftPresets
            });
        };
        if (!window._csRosterFlushBound) {
            window._csRosterFlushBound = true;
            window.addEventListener('pagehide', () => window.flushCsWeeklyRosterSave?.());
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'hidden') window.flushCsWeeklyRosterSave?.();
            });
        }
        window.saveCsWeeklyRosterData = () => {
            if (!window.requireScheduleRoleAccess('cs', 'edit')) return;
            window._lastCsRosterLocalEditTs = Date.now();
            window._csRosterSyncDirty = true;
            window.pruneDateMapInPlace(window.csWeeklyRosterStore, CLOUD_HISTORY_KEEP_DAYS);
            safeSetLocal('work_cache_cs_weekly_roster', window.csWeeklyRosterStore);
            safeSetLocal('work_cache_cs_shift_presets', window.csShiftPresets);

            if (window._csRosterDebounceTimer) {
                clearTimeout(window._csRosterDebounceTimer);
            }
            window._csRosterDebounceTimer = setTimeout(() => {
                window._csRosterDebounceTimer = null;
                window._csRosterSyncDirty = false;
                syncConfig('cs_weekly_roster', {
                    roster: window.csWeeklyRosterStore,
                    presets: window.csShiftPresets
                });
            }, 600);
        };

        window.getCsWeekDates = (weekOffset = 0) => {
            const now = window.getNow ? window.getNow() : new Date();
            const curDay = now.getDay(); // 0 是週日, 1~6 是週一~週六
            const diffToMonday = curDay === 0 ? -6 : (1 - curDay);
            const mondayNoon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday + (weekOffset * 7), 12, 0, 0);
            const weekNames = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
            const todayStr = getNowInputStrs().date;

            return Array.from({ length: 7 }, (_, idx) => {
                const d = new Date(mondayNoon.getTime() + idx * 86400000);
                const y = d.getFullYear();
                const m = String(d.getMonth() + 1).padStart(2, '0');
                const day = String(d.getDate()).padStart(2, '0');
                const dateStr = `${y}-${m}-${day}`;
                return {
                    dateStr,
                    shortDate: `${m}/${day}`,
                    weekDay: weekNames[d.getDay()],
                    isToday: dateStr === todayStr,
                    isWeekend: d.getDay() === 0 || d.getDay() === 6
                };
            });
        };

        window.getCsRosterCellRenderData = (shiftId, isToday, presets) => {
            const list = presets || window.getCsShiftPresets();
            const matchedP = list.find(p => p.id === shiftId);
            let cellContent = `<span class="text-[11px] text-slate-300 font-bold select-none pointer-events-none">+ 點擊排班</span>`;
            let cellBg = isToday ? 'bg-blue-50/40' : 'bg-white';

            if (shiftId === 'OFF') {
                cellBg = 'bg-slate-100';
                cellContent = `
                    <div class="inline-flex flex-col items-center justify-center px-2.5 py-1 rounded-lg bg-slate-200 text-slate-600 border border-slate-300 font-black text-xs pointer-events-none">
                        <span>🏖️ 例休</span>
                    </div>`;
            } else if (matchedP) {
                cellBg = matchedP.cellBg || 'bg-slate-50';
                cellContent = `
                    <div class="inline-flex flex-col items-center justify-center px-2 py-0.5 rounded-lg border ${matchedP.bg} ${matchedP.text} ${matchedP.border} shadow-2xs w-[92%] mx-auto pointer-events-none">
                        <div class="font-black text-xs leading-tight">${window.esc(matchedP.code)}</div>
                        <div class="text-[9.5px] font-mono font-bold opacity-90 leading-tight mt-0.5">${window.esc(matchedP.time)}</div>
                        <div class="text-[9px] font-mono opacity-75 leading-none mt-0.5">上${window.esc(matchedP.work)} · 休${window.esc(matchedP.rest)}</div>
                    </div>`;
            }
            return { cellBg, cellContent };
        };

        window.buildCsBrushButtonsHtml = () => {
            const presets = window.getCsShiftPresets();
            const curBrush = window.activeCsShiftBrush;
            return `
                <span class="text-[11px] font-black text-slate-500 mr-1">1. 選取班次畫筆：</span>
                ${presets.map(p => {
                    const isSel = curBrush === p.id;
                    const safePidAttr = window.escAttr(p.id);
                    const safePidJs = window.jsAttr(p.id);
                    return `
                    <button type="button" id="cs-brush-btn-${safePidAttr}" onclick="window.selectCsShiftBrush('${safePidJs}')" class="px-2.5 py-1 rounded-xl border text-left transition-colors flex items-center gap-1.5 active:scale-95 ${p.bg} ${p.text} ${p.border} ${isSel ? `ring-2 ${p.activeRing} shadow-sm scale-[1.03]` : 'opacity-80 hover:opacity-100'}">
                        <span class="font-black text-xs" id="cs-brush-code-${safePidAttr}">${window.esc(p.code)}</span>
                        <span class="text-[10px] font-mono font-bold bg-white/75 px-1.5 py-0.2 rounded border border-black/5" id="cs-brush-meta-${safePidAttr}">${window.esc(p.time)} (上${window.esc(p.work)}·休${window.esc(p.rest)})</span>
                    </button>`;
                }).join('')}
                <button type="button" id="cs-brush-btn-OFF" onclick="window.selectCsShiftBrush('OFF')" class="px-3 py-1 rounded-xl border text-xs font-black transition-colors active:scale-95 ${curBrush === 'OFF' ? 'bg-slate-700 text-white border-slate-800 ring-2 ring-slate-500 shadow-sm scale-[1.03]' : 'bg-slate-200 text-slate-700 border-slate-300 opacity-80 hover:opacity-100'}">
                    🏖️ 例休 (OFF)
                </button>
                <button type="button" id="cs-brush-btn-CLEAR" onclick="window.selectCsShiftBrush('CLEAR')" class="px-2.5 py-1 rounded-xl border text-xs font-bold transition-colors active:scale-95 ${curBrush === 'CLEAR' ? 'bg-rose-500 text-white border-rose-600 ring-2 ring-rose-400 shadow-sm scale-[1.03]' : 'bg-white text-rose-600 border-rose-200 hover:bg-rose-50'}">
                    🧹 清除
                </button>
            `;
        };

        const CS_PRESET_COLOR_THEMES = [
            { bg: 'bg-sky-100',     cellBg: 'bg-sky-50',     text: 'text-sky-800',     border: 'border-sky-300',     activeRing: 'ring-sky-500' },
            { bg: 'bg-emerald-100', cellBg: 'bg-emerald-50', text: 'text-emerald-800', border: 'border-emerald-300', activeRing: 'ring-emerald-500' },
            { bg: 'bg-purple-100',  cellBg: 'bg-purple-50',  text: 'text-purple-800',  border: 'border-purple-300',  activeRing: 'ring-purple-500' },
            { bg: 'bg-amber-100',   cellBg: 'bg-amber-50',   text: 'text-amber-900',   border: 'border-amber-300',   activeRing: 'ring-amber-500' },
            { bg: 'bg-rose-100',    cellBg: 'bg-rose-50',    text: 'text-rose-800',    border: 'border-rose-300',    activeRing: 'ring-rose-500' },
            { bg: 'bg-teal-100',    cellBg: 'bg-teal-50',    text: 'text-teal-800',    border: 'border-teal-300',    activeRing: 'ring-teal-500' },
            { bg: 'bg-indigo-100',  cellBg: 'bg-indigo-50',  text: 'text-indigo-800',  border: 'border-indigo-300',  activeRing: 'ring-indigo-500' },
            { bg: 'bg-orange-100',  cellBg: 'bg-orange-50',  text: 'text-orange-900',  border: 'border-orange-300',  activeRing: 'ring-orange-500' },
            { bg: 'bg-cyan-100',    cellBg: 'bg-cyan-50',    text: 'text-cyan-900',    border: 'border-cyan-300',    activeRing: 'ring-cyan-500' },
            { bg: 'bg-fuchsia-100', cellBg: 'bg-fuchsia-50', text: 'text-fuchsia-800', border: 'border-fuchsia-300', activeRing: 'ring-fuchsia-500' }
        ];

        window.calcCsWorkHoursText = (timeStr, restStr) => {
            const norm = String(timeStr || '').replace(/[～~—–－至到]/g, '-').replace(/：/g, ':');
            const m = norm.match(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/);
            if (!m) return '7h';
            const startM = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
            let endM = parseInt(m[3], 10) * 60 + parseInt(m[4], 10);
            if (endM <= startM) endM += 1440;
            const restH = parseFloat(restStr) || 0;
            return `${Math.max(0, parseFloat(((endM - startM) / 60 - restH).toFixed(1)))}h`;
        };

        window.addCsPresetItem = () => {
            if (!window.requireScheduleRoleAccess('cs', 'edit')) return;
            if (!_requireScheduleAdmin('管理員驗證（新增客服預設班別）', () => window.addCsPresetItem())) return;
            const presets = window.getCsShiftPresets();
            const theme = CS_PRESET_COLOR_THEMES[presets.length % CS_PRESET_COLOR_THEMES.length];
            const newId = 'S_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 4);
            const newItem = {
                id: newId,
                code: `班次${presets.length + 1}`,
                time: '09:00-17:00',
                work: '7h',
                rest: '1h',
                ...theme
            };
            presets.push(newItem);
            window.activeCsShiftBrush = newId;
            window.saveCsWeeklyRosterData();

            const panel = document.getElementById('csRosterPresetPanel');
            if (panel) panel.innerHTML = window.buildCsPresetsPanelHtml();
            const brushBox = document.getElementById('csRosterBrushContainer');
            if (brushBox) brushBox.innerHTML = window.buildCsBrushButtonsHtml();
            window.showToast(`✅ 已新增「${newItem.code}」，可直接修改名稱與時間`);
        };

        window.removeCsPresetItem = (idx) => {
            if (!window.requireScheduleRoleAccess('cs', 'edit')) return;
            if (!_requireScheduleAdmin('管理員驗證（刪除客服預設班別）', () => window.removeCsPresetItem(idx))) return;
            const presets = window.getCsShiftPresets();
            if (presets.length <= 1) return window.showToast('⚠️ 至少需保留 1 個班次時段', true);
            const target = presets[idx];
            if (!target) return;

            window.showConfirm('刪除班次時段', `確定要刪除「${target.code} (${target.time})」嗎？（過往歷史日期班次將保留）`, () => {
                const removed = presets.splice(idx, 1)[0];
                if (removed && window.activeCsShiftBrush === removed.id) {
                    window.activeCsShiftBrush = presets[0]?.id || 'OFF';
                }
                const todayStr = getNowInputStrs().date;
                if (removed?.id && window.csWeeklyRosterStore && typeof window.csWeeklyRosterStore === 'object') {
                    Object.keys(window.csWeeklyRosterStore).forEach(dStr => {
                        if (dStr < todayStr) return; // 保護歷史日期紀錄不被破壞
                        const dayMap = window.csWeeklyRosterStore[dStr];
                        if (!dayMap || typeof dayMap !== 'object') return;
                        Object.keys(dayMap).forEach(mName => {
                            if (dayMap[mName] === removed.id) delete dayMap[mName];
                        });
                    });
                }
                window.saveCsWeeklyRosterData();
                const panel = document.getElementById('csRosterPresetPanel');
                if (panel) panel.innerHTML = window.buildCsPresetsPanelHtml();
                const brushBox = document.getElementById('csRosterBrushContainer');
                if (brushBox) brushBox.innerHTML = window.buildCsBrushButtonsHtml();
                window.refreshCsRosterViewOnly();
                window.showToast(`🗑️ 已刪除班次「${removed?.code || ''}」`);
            });
        };

        window.buildCsPresetsPanelHtml = () => {
            const presets = window.getCsShiftPresets();
            const cardsHtml = presets.map((p, idx) => `
                <div class="p-2 rounded-lg border ${p.border} ${p.bg} space-y-1.5 relative">
                    <div class="flex items-center justify-between gap-1">
                        <span class="text-[10.5px] font-black ${p.text} shrink-0">班次名稱：</span>
                        <div class="flex items-center gap-1">
                            <input type="text" value="${window.escAttr(p.code)}" oninput="window.updateCsPresetItem(${idx}, 'code', this.value)" class="w-20 bg-white border border-slate-300 rounded px-1.5 py-0.5 text-xs font-black text-center text-slate-800 focus:outline-none focus:border-indigo-500">
                            ${presets.length > 1 ? `<button type="button" onclick="window.removeCsPresetItem(${idx})" class="w-5 h-5 rounded bg-white/80 hover:bg-rose-500 hover:text-white text-slate-400 border border-slate-200 text-[10px] font-black flex items-center justify-center shrink-0 transition-colors" title="刪除此時段">✕</button>` : ''}
                        </div>
                    </div>
                    <div class="flex items-center justify-between">
                        <span class="text-[10.5px] font-bold ${p.text}">起訖時間：</span>
                        <input type="text" data-wheel-time="range" title="滑鼠移到左／右半邊滾動滾輪可快速加減 30 分鐘" value="${window.escAttr(p.time)}" placeholder="07:00-15:00" oninput="window.updateCsPresetItem(${idx}, 'time', this.value)" class="w-28 bg-white border border-slate-300 rounded px-1.5 py-0.5 text-[11px] font-mono font-bold text-center text-slate-800 focus:outline-none focus:border-indigo-500">
                    </div>
                    <div class="flex items-center justify-between">
                        <span class="text-[10.5px] font-bold ${p.text}">休息時數：</span>
                        <div class="flex items-center gap-1">
                            <input type="text" data-wheel-time="rest" title="滾動滑鼠滾輪可快速調整休息時數（0h ～ 4h）" value="${window.escAttr(p.rest)}" placeholder="1h" oninput="window.updateCsPresetItem(${idx}, 'rest', this.value)" class="w-14 bg-white border border-slate-300 rounded px-1.5 py-0.5 text-[11px] font-mono font-bold text-center text-slate-800 focus:outline-none focus:border-indigo-500">
                            <span id="cs-preset-work-label-${idx}" class="text-[10px] font-mono font-black ${p.text}">(上${p.work})</span>
                        </div>
                    </div>
                </div>
            `).join('');

            const addCardHtml = `
                <button type="button" onclick="window.addCsPresetItem()" class="min-h-[86px] p-2 rounded-lg border-2 border-dashed border-indigo-300 bg-indigo-50/40 hover:bg-indigo-50 hover:border-indigo-500 text-indigo-700 flex flex-col items-center justify-center gap-1 transition-all active:scale-95">
                    <span class="w-6 h-6 rounded-full bg-indigo-600 text-white text-sm font-black flex items-center justify-center leading-none">＋</span>
                    <span class="text-xs font-black">新增其他時段</span>
                </button>`;

            return cardsHtml + addCardHtml;
        };

        window.buildCsRosterTablePartsHtml = () => {
            const presets = window.getCsShiftPresets();
            const weekDays = window.getCsWeekDates(window.csRosterWeekOffset);
            const csList = (Array.isArray(csMembersStore) && csMembersStore.length > 0) ? csMembersStore : teamMembers;

            const theadHtml = `
                <tr class="bg-slate-100 border-b border-slate-300">
                    <th class="sticky left-0 z-20 bg-slate-100 p-2 border-r border-slate-300 w-[115px] min-w-[115px] text-xs font-black text-slate-700 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.08)]">
                        客服成員 \\ 日期
                    </th>
                    ${weekDays.map(d => `
                        <th class="p-1.5 border-r border-slate-300 min-w-[92px] ${d.isToday ? 'bg-blue-600 text-white' : (d.isWeekend ? 'bg-amber-50/70 text-amber-900' : 'text-slate-700')}">
                            <div class="text-[10px] font-bold opacity-85 leading-none">${d.weekDay} ${d.isToday ? '· 今日' : ''}</div>
                            <div class="text-xs font-mono font-black mt-0.5 leading-tight">${d.shortDate}</div>
                        </th>
                    `).join('')}
                </tr>`;

            const tbodyHtml = csList.map(memberName => {
                const col = window.getMemberColorClass(memberName);
                const safeName = window.jsAttr(memberName);
                const safeNameAttr = window.escAttr(memberName);
                return `
                <tr class="border-b border-slate-200 hover:bg-slate-50/60">
                    <td class="sticky left-0 z-10 bg-white p-1.5 border-r border-slate-300 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)]">
                        <div class="flex items-center justify-center px-1">
                            <span class="font-black text-xs px-2.5 py-0.5 rounded-md border ${col.bg} ${col.text} ${col.border} truncate">${window.esc(memberName)}</span>
                        </div>
                    </td>
                    ${weekDays.map(d => {
                        const shiftId = window.csWeeklyRosterStore?.[d.dateStr]?.[memberName] || '';
                        const { cellBg, cellContent } = window.getCsRosterCellRenderData(shiftId, d.isToday, presets);
                        return `
                        <td data-date="${d.dateStr}" data-member="${safeNameAttr}" data-is-today="${d.isToday}" onclick="window.applyCsRosterCell('${d.dateStr}', '${safeName}', this)" class="p-1 border-r border-slate-200 cursor-pointer hover:bg-indigo-50/40 select-none align-middle h-[54px] transition-colors ${cellBg}">
                            ${cellContent}
                        </td>`;
                    }).join('')}
                </tr>`;
            }).join('');

            return { theadHtml, tbodyHtml, weekDays };
        };

        window.refreshCsRosterViewOnly = () => {
            const card = document.getElementById('csRosterModalCard');
            if (!card) {
                window.renderCsWeeklyRosterModal();
                return;
            }

            const { theadHtml, tbodyHtml, weekDays } = window.buildCsRosterTablePartsHtml();
            const weekRangeLabel = `${weekDays[0].shortDate} ～ ${weekDays[6].shortDate}`;

            const weekBtn = document.getElementById('csRosterWeekBtn');
            if (weekBtn) {
                weekBtn.className = `px-2.5 py-1 text-xs font-mono font-black transition-colors ${window.csRosterWeekOffset === 0 ? 'text-indigo-700 bg-white rounded-lg shadow-2xs' : 'text-slate-700 hover:text-indigo-600'}`;
                weekBtn.textContent = `${window.csRosterWeekOffset === 0 ? '本週' : (window.csRosterWeekOffset < 0 ? `前${Math.abs(window.csRosterWeekOffset)}週` : `後${window.csRosterWeekOffset}週`)} (${weekRangeLabel})`;
            }

            const theadEl = document.getElementById('csRosterTableHead');
            const tbodyEl = document.getElementById('csRosterTableBody');
            if (theadEl) theadEl.innerHTML = theadHtml;
            if (tbodyEl) tbodyEl.innerHTML = tbodyHtml;
        };

        window.changeCsRosterWeek = (mode) => {
            if (mode === 0) window.csRosterWeekOffset = 0;
            else window.csRosterWeekOffset += mode;
            window.refreshCsRosterViewOnly();
        };

        window.toggleCsPresetsPanel = () => {
            window.isEditingCsPresets = !window.isEditingCsPresets;
            const panel = document.getElementById('csRosterPresetPanel');
            const btn = document.getElementById('btnToggleCsPresets');
            const span = document.getElementById('btnToggleCsPresetsText');

            if (panel) {
                if (window.isEditingCsPresets) {
                    panel.innerHTML = window.buildCsPresetsPanelHtml();
                    panel.classList.remove('hidden');
                } else {
                    panel.classList.add('hidden');
                }
            }
            if (btn) {
                btn.className = `px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors flex items-center ${window.isEditingCsPresets ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'}`;
            }
            if (span) {
                span.textContent = window.isEditingCsPresets ? '收起設定' : '設定班次時間';
            }
        };

        window.updateCsPresetItem = (idx, field, val) => {
            if (!window.requireScheduleRoleAccess('cs', 'edit')) return;
            if (!window.isAdminUnlocked?.()) return window.showToast?.('🔒 修改預設班別僅限管理員操作', true);
            if (!_CS_PRESET_EDIT_FIELDS.has(field)) return;
            const presets = window.getCsShiftPresets();
            const target = presets[idx];
            if (!target) return;

            target[field] = (val || '').trim();

            if (field === 'time' || field === 'rest') {
                const norm = String(target.time || '').replace(/[～~—–－至到]/g, '-').replace(/：/g, ':');
                const m = norm.match(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/);
                if (m) {
                    const startM = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
                    const endM = parseInt(m[3], 10) * 60 + parseInt(m[4], 10);
                    const restH = parseFloat(target.rest) || 0;
                    if (endM > startM) {
                        const workH = Math.max(0, parseFloat(((endM - startM) / 60 - restH).toFixed(1)));
                        target.work = `${workH}h`;
                    }
                }
                if (field === 'rest' && target.rest && !/h$/i.test(target.rest) && !isNaN(parseFloat(target.rest))) {
                    target.rest = `${parseFloat(target.rest)}h`;
                }
            }

            if (window._csPresetSaveTimer) clearTimeout(window._csPresetSaveTimer);
            window._csPresetSaveTimer = setTimeout(() => window.saveCsWeeklyRosterData(), 400);

            const workLabel = document.getElementById(`cs-preset-work-label-${idx}`);
            if (workLabel) workLabel.textContent = `(上${target.work})`;

            const codeEl = document.getElementById(`cs-brush-code-${target.id}`);
            const metaEl = document.getElementById(`cs-brush-meta-${target.id}`);
            if (codeEl) codeEl.textContent = target.code;
            if (metaEl) metaEl.textContent = `${target.time} (上${target.work}·休${target.rest})`;

            clearTimeout(window._csPresetCellsTimer);
            window._csPresetCellsTimer = setTimeout(() => {
                document.querySelectorAll('#csRosterTableBody td[data-date][data-member]').forEach(td => {
                    const dStr = td.dataset.date;
                    const mName = td.dataset.member;
                    const sId = window.csWeeklyRosterStore?.[dStr]?.[mName] || '';
                    if (sId === target.id) {
                        const isToday = td.dataset.isToday === 'true';
                        const { cellBg, cellContent } = window.getCsRosterCellRenderData(sId, isToday, presets);
                        td.className = `p-1 border-r border-slate-200 cursor-pointer hover:bg-indigo-50/40 select-none align-middle h-[54px] transition-colors ${cellBg}`;
                        td.innerHTML = cellContent;
                    }
                });
            }, 150);
        };


        window.copyPrevWeekCsRoster = () => {
            if (!window.requireScheduleRoleAccess('cs', 'edit')) return;
            const curWeek = window.getCsWeekDates(window.csRosterWeekOffset);
            const prevWeek = window.getCsWeekDates(window.csRosterWeekOffset - 1);

            const hasPrev = curWeek.some((_, idx) => {
                const prevDateStr = prevWeek[idx]?.dateStr;
                const prevData = window.csWeeklyRosterStore?.[prevDateStr];
                return prevData && Object.keys(prevData).length > 0;
            });
            if (!hasPrev) {
                return window.showToast('⚠️ 上一週尚無任何排班紀錄可複製', true);
            }

            const curRange = `${curWeek[0].shortDate} ～ ${curWeek[6].shortDate}`;
            window.showConfirm('複製上一週班表', `確定要將上一週的班表複製並覆蓋【${curRange}】的班次嗎？`, () => {
                curWeek.forEach((dayObj, idx) => {
                    const prevDateStr = prevWeek[idx]?.dateStr;
                    const prevData = window.csWeeklyRosterStore?.[prevDateStr];
                    if (prevData && Object.keys(prevData).length > 0) {
                        window.csWeeklyRosterStore[dayObj.dateStr] = { ...prevData };
                    }
                });
                window.saveCsWeeklyRosterData();
                window.refreshCsRosterViewOnly();
                window.showToast('📋 已成功將上一週的班表複製到本週！');
            });
        };

window.clearCurrentWeekCsRoster = () => {
            if (!window.requireScheduleRoleAccess('cs', 'edit')) return;
            if (!_requireScheduleAdmin('管理員驗證（清空整週客服更表）', () => window.clearCurrentWeekCsRoster())) return;
            const curWeek = window.getCsWeekDates(window.csRosterWeekOffset);
            const rangeText = `${curWeek[0].shortDate} ～ ${curWeek[6].shortDate}`;
            window.showConfirm('清空本週更表', `確定要清空【${rangeText}】整週的客服固定班次嗎？\n注意：這將會同步清除該週在 5日排班表中的對應班次。`, () => {
                curWeek.forEach(d => {
                    delete window.csWeeklyRosterStore[d.dateStr];
                    delete csMultiDaySchedules[d.dateStr];
                    if (window._tempGridValues) {
                        Object.keys(window._tempGridValues).forEach(k => {
                            if (k.startsWith(`${d.dateStr}_`)) delete window._tempGridValues[k];
                        });
                    }
                });

                const todayStr = getNowInputStrs().date;
                window.syncActiveTodaySchedule();
                safeSetLocal('work_cache_cs_multiday_schedules', csMultiDaySchedules);
                syncConfig('member_schedules', { schedules: csSchedulesStore, multiDay: csMultiDaySchedules, date: todayStr });
                window.writeGalleryLog?.('清空本週客服更表', rangeText);

                window.saveCsWeeklyRosterData();
                window.refreshCsRosterViewOnly();
                document.querySelectorAll('.member-dynamic-marker').forEach(el => el.remove());
                window.updateMapSimulation();
                if ($('scheduleManageModal')?.classList.contains('flex')) {
                    window.renderScheduleManager(true);
                }
                window.showToast(`🧹 已清空【${rangeText}】本週更表與連動排班`);
            });
        };

        window.openCsWeeklyRosterModal = () => {
            if (!window.requireScheduleRoleAccess('cs', 'view')) return;
            let modal = $('csWeeklyRosterModal');
            if (!modal) {
                modal = document.createElement('div');
                modal.id = 'csWeeklyRosterModal';
                modal.className = 'fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[290] hidden flex-col items-center justify-center p-1 sm:p-4';
                modal.onclick = (e) => { if (e.target === modal) window.closeCsWeeklyRosterModal(); };
                document.body.appendChild(modal);
            }
            if (document.getElementById('csRosterModalCard')) {
                window.refreshCsRosterViewOnly();
            } else {
                window.renderCsWeeklyRosterModal();
            }
            modal.classList.remove('hidden');
            modal.classList.add('flex');
        };

        window.closeCsWeeklyRosterModal = () => {
            window.flushCsWeeklyRosterSave?.();
            const modal = $('csWeeklyRosterModal');
            if (modal) {
                modal.classList.add('hidden');
                modal.classList.remove('flex');
            }
        };

        window._csImportParsedCache = null;

        window._normalizeCsTimeRange = (rawStr) => {
            const norm = String(rawStr || '').replace(/[～~—–－至到]/g, '-').replace(/：/g, ':');
            const mColon = norm.match(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/);
            if (mColon) {
                return `${pad(Number(mColon[1]))}:${pad(Number(mColon[2]))}-${pad(Number(mColon[3]))}:${pad(Number(mColon[4]))}`;
            }
            const mCompact = norm.match(/\b(\d{2})(\d{2})\s*-\s*(\d{2})(\d{2})\b/);
            if (mCompact) {
                return `${mCompact[1]}:${mCompact[2]}-${mCompact[3]}:${mCompact[4]}`;
            }
            return '';
        };

        window._parseCsImportDateHeader = (rawHeader, weekDays) => {
            const s = String(rawHeader || '').trim();
            if (!s) return '';
            const fullM = s.match(/(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
            if (fullM) return `${fullM[1]}-${pad(Number(fullM[2]))}-${pad(Number(fullM[3]))}`;

            const mdM = s.match(/(\d{1,2})[\/\-月.](\d{1,2})/);
            if (mdM) {
                const mNum = Number(mdM[1]), dNum = Number(mdM[2]);
                if (mNum >= 1 && mNum <= 12 && dNum >= 1 && dNum <= 31) {
                    const hitInWeek = weekDays.find(w => w.shortDate === `${pad(mNum)}/${pad(dNum)}`);
                    if (hitInWeek) return hitInWeek.dateStr;
                    const baseYear = Number(weekDays[0]?.dateStr?.slice(0, 4)) || new Date().getFullYear();
                    return `${baseYear}-${pad(mNum)}-${pad(dNum)}`;
                }
            }

            const wdMap = { '一': 0, '二': 1, '三': 2, '四': 3, '五': 4, '六': 5, '日': 6, '天': 6, 'mon': 0, 'tue': 1, 'wed': 2, 'thu': 3, 'fri': 4, 'sat': 5, 'sun': 6 };
            const low = s.toLowerCase();
            for (const [k, idx] of Object.entries(wdMap)) {
                if (low === k || low === `週${k}` || low === `星期${k}` || low === `周${k}`) {
                    return weekDays[idx]?.dateStr || '';
                }
            }
            return '';
        };

        window._parseCsvLinesSafe = (text) => {
            const rows = [];
            const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim() !== '');
            const sep = (lines[0] && lines[0].includes('\t') && !lines[0].includes(',')) ? '\t' : ',';
            for (const line of lines) {
                const cols = [];
                let cur = '', inQ = false;
                for (let i = 0; i < line.length; i++) {
                    const ch = line[i];
                    if (ch === '"') {
                        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
                        else inQ = !inQ;
                    } else if (ch === sep && !inQ) {
                        cols.push(cur.trim());
                        cur = '';
                    } else {
                        cur += ch;
                    }
                }
                cols.push(cur.trim());
                rows.push(cols);
            }
            return rows;
        };

        window.parseCsRosterImportText = (rawText) => {
            const cleaned = String(rawText || '')
                .replace(/^\uFEFF/, '')
                .trim()
                .replace(/^```(?:json|csv|txt)?\s*/i, '')
                .replace(/\s*```$/i, '')
                .trim();

            if (!cleaned) return { ok: false, error: '請先上傳檔案或貼上更表內容' };

            const weekDays = window.getCsWeekDates(window.csRosterWeekOffset);
            const existingPresets = window.getCsShiftPresets();
            const existingMembers = (Array.isArray(csMembersStore) && csMembersStore.length) ? csMembersStore : teamMembers;
            const rawEntries = []; // { dateStr, memberName, rawToken }
            const incomingPresetDefs = []; // { code, time, rest }

            if (cleaned.startsWith('{') || cleaned.startsWith('[')) {
                let obj;
                try {
                    obj = JSON.parse(cleaned);
                } catch (e) {
                    return { ok: false, error: `JSON 格式語法錯誤：${e.message}` };
                }

                if (Array.isArray(obj.presets)) {
                    obj.presets.forEach(p => {
                        if (p && (p.code || p.time)) {
                            incomingPresetDefs.push({
                                code: String(p.code || '').trim(),
                                time: window._normalizeCsTimeRange(p.time || ''),
                                rest: String(p.rest || '').trim()
                            });
                        }
                    });
                }

                const rosterNode = (obj && typeof obj === 'object' && !Array.isArray(obj) && obj.roster && typeof obj.roster === 'object') ? obj.roster : obj;
                if (Array.isArray(rosterNode)) {
                    rosterNode.forEach(row => {
                        if (!row || typeof row !== 'object') return;
                        const nameKey = Object.keys(row).find(k => /^(姓名|人名|成員|員工|name|staff)$/i.test(k.trim()));
                        const rawName = nameKey ? String(row[nameKey] || '').trim() : '';
                        if (!rawName) return;
                        Object.entries(row).forEach(([k, v]) => {
                            if (k === nameKey) return;
                            const dStr = window._parseCsImportDateHeader(k, weekDays);
                            if (dStr) rawEntries.push({ dateStr: dStr, memberName: rawName, rawToken: String(v ?? '').trim() });
                        });
                    });
                } else if (rosterNode && typeof rosterNode === 'object') {
                    Object.entries(rosterNode).forEach(([k1, v1]) => {
                        if (!v1 || typeof v1 !== 'object' || k1 === 'presets') return;
                        const k1Date = window._parseCsImportDateHeader(k1, weekDays);
                        if (k1Date) {
                            Object.entries(v1).forEach(([mName, tok]) => {
                                if (mName.trim()) rawEntries.push({ dateStr: k1Date, memberName: mName.trim(), rawToken: String(tok ?? '').trim() });
                            });
                        } else {
                            Object.entries(v1).forEach(([dKey, tok]) => {
                                const dStr = window._parseCsImportDateHeader(dKey, weekDays);
                                if (dStr) rawEntries.push({ dateStr: dStr, memberName: k1.trim(), rawToken: String(tok ?? '').trim() });
                            });
                        }
                    });
                }
            } else {
                const rows = window._parseCsvLinesSafe(cleaned);
                if (rows.length < 2) return { ok: false, error: 'CSV 至少需要 1 行日期表頭與 1 行人員資料' };
                const headerIdx = rows.findIndex(r => r.slice(1).some(c => !!window._parseCsImportDateHeader(c, weekDays)));
                if (headerIdx === -1) return { ok: false, error: '找不到有效的日期表頭（請用 YYYY-MM-DD 或 MM/DD）' };

                const headers = rows[headerIdx];
                const colDates = headers.map((h, i) => (i === 0 ? '' : window._parseCsImportDateHeader(h, weekDays)));

                for (let r = headerIdx + 1; r < rows.length; r++) {
                    const row = rows[r];
                    const mName = String(row[0] || '').trim();
                    if (!mName || /^(姓名|人名|成員|日期|備註|合計|小計)/.test(mName)) continue;
                    for (let c = 1; c < colDates.length; c++) {
                        if (!colDates[c]) continue;
                        rawEntries.push({ dateStr: colDates[c], memberName: mName, rawToken: String(row[c] ?? '').trim() });
                    }
                }
            }

            if (!rawEntries.length) return { ok: false, error: '未解析到任何有效排班資料，請檢查日期與格式' };

            const workingPresets = existingPresets.map(p => ({ ...p, _normTime: window._normalizeCsTimeRange(p.time) }));
            const newPresetsToCreate = [];
            const warnings = [];
            const parsedEntries = [];
            const dateSet = new Set();
            const memberSet = new Set();
            const newMemberSet = new Set();

            const ensurePresetForDef = (code, normTime, restStr) => {
                let found = workingPresets.find(p => (code && p.code === code) || (normTime && p._normTime === normTime));
                if (found) return found;
                const restVal = restStr || (() => {
                    const [s, e] = (normTime || '09:00-17:00').split('-');
                    const [sh, sm] = s.split(':').map(Number), [eh, em] = e.split(':').map(Number);
                    let mins = (eh * 60 + em) - (sh * 60 + sm);
                    if (mins <= 0) mins += 1440;
                    return mins >= 780 ? '2h' : (mins >= 360 ? '1h' : '0h');
                })();
                const theme = CS_PRESET_COLOR_THEMES[workingPresets.length % CS_PRESET_COLOR_THEMES.length];
                const finalCode = code || `${normTime.slice(0, 5)}班`;
                const created = {
                    id: 'S_imp_' + Date.now().toString(36) + '_' + newPresetsToCreate.length,
                    code: finalCode,
                    time: normTime,
                    work: window.calcCsWorkHoursText(normTime, restVal),
                    rest: restVal,
                    ...theme,
                    _normTime: normTime
                };
                workingPresets.push(created);
                newPresetsToCreate.push(created);
                return created;
            };

            incomingPresetDefs.forEach(def => {
                if (def.time) ensurePresetForDef(def.code, def.time, def.rest);
            });

            const offRe = /^(off|o|休|例休|休息|放假|假|年假|病假|補假|勞假|al|sl|ph|rest|day\s*off)$/i;

            rawEntries.forEach(({ dateStr, memberName, rawToken }) => {
                const canonName = window.resolveMemberIdentity ? window.resolveMemberIdentity(memberName) : memberName;
                if (!canonName) return;
                if (!rawToken || /^(-|--|—|無|空白)$/.test(rawToken)) return;

                dateSet.add(dateStr);
                memberSet.add(canonName);
                if (!existingMembers.includes(canonName)) newMemberSet.add(canonName);

                if (offRe.test(rawToken)) {
                    parsedEntries.push({ dateStr, memberName: canonName, shiftId: 'OFF', display: '例休' });
                    return;
                }

                const exactByCode = workingPresets.find(p => p.id.toLowerCase() === rawToken.toLowerCase() || p.code.toLowerCase() === rawToken.toLowerCase());
                if (exactByCode) {
                    parsedEntries.push({ dateStr, memberName: canonName, shiftId: exactByCode.id, display: exactByCode.code });
                    return;
                }

                const normTime = window._normalizeCsTimeRange(rawToken);
                if (normTime) {
                    const restMatch = rawToken.match(/(?:休|\/)\s*(\d+(?:\.\d+)?)\s*h?/i);
                    const restStr = restMatch ? `${restMatch[1]}h` : '';
                    const prefixCodeMatch = rawToken.match(/^([^\d(\s\/\-]+)\s*[\(\[]?/);
                    const customCode = prefixCodeMatch ? prefixCodeMatch[1].trim() : '';
                    const matchedOrCreated = ensurePresetForDef(customCode, normTime, restStr);
                    parsedEntries.push({ dateStr, memberName: canonName, shiftId: matchedOrCreated.id, display: matchedOrCreated.code });
                    return;
                }

                warnings.push(`${dateStr} ${canonName}：無法辨識「${rawToken}」`);
            });

            if (!parsedEntries.length) {
                return { ok: false, error: warnings[0] || '沒有可寫入的班次，請確認班次名稱或時間格式（例：早班 / 07:00-15:00 / OFF）' };
            }

            const sortedDates = Array.from(dateSet).sort();
            return {
                ok: true,
                entries: parsedEntries,
                dates: sortedDates,
                members: Array.from(memberSet),
                newMembers: Array.from(newMemberSet),
                newPresets: newPresetsToCreate,
                warnings
            };
        };

        window.downloadCsRosterTemplateCsv = () => {
            if (!window.requireScheduleRoleAccess('cs', 'view')) return;
            const weekDays = window.getCsWeekDates(window.csRosterWeekOffset);
            const csList = (Array.isArray(csMembersStore) && csMembersStore.length) ? csMembersStore : teamMembers;
            const csvCell = (val) => {
                const s = String(val ?? '');
                return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
            };
            const header = ['姓名', ...weekDays.map(d => d.dateStr)].map(csvCell).join(',');
            const rows = csList.map(m => [m, ...weekDays.map(d => {
                const sid = window.csWeeklyRosterStore?.[d.dateStr]?.[m] || '';
                if (sid === 'OFF') return 'OFF';
                const p = window.getCsShiftPresets().find(x => x.id === sid);
                return p ? p.code : '';
            })].map(csvCell).join(','));
            const csv = '\uFEFF' + [header, ...rows].join('\n');
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `客服更表範本_${weekDays[0].dateStr}.csv`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            window.showToast('📄 已下載本週更表 CSV 範本');
        };

        window.openCsRosterImportModal = () => {
            if (!window.requireScheduleRoleAccess('cs', 'edit')) return;
            document.getElementById('csRosterImportModal')?.remove();
            window._csImportParsedCache = null;

            const modal = document.createElement('div');
            modal.id = 'csRosterImportModal';
            modal.className = 'fixed inset-0 bg-slate-900/70 backdrop-blur-xs z-[310] flex items-center justify-center p-2 sm:p-4';
            modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
            modal.innerHTML = `
                <div class="bg-white rounded-2xl p-3.5 sm:p-4 w-full max-w-[460px] max-h-[92dvh] shadow-2xl border border-slate-200 flex flex-col gap-2.5 animate-pop-in" onclick="event.stopPropagation()">
                    <div class="flex items-center justify-between pb-2 border-b border-slate-100 shrink-0">
                        <div class="flex items-center gap-1.5">
                            <span class="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                            <h3 class="font-black text-sm text-slate-800">匯入客服 7日班次更表</h3>
                        </div>
                        <button type="button" onclick="document.getElementById('csRosterImportModal')?.remove()" class="text-slate-400 hover:text-slate-600 p-1 font-black">✕</button>
                    </div>

                    <div class="flex items-center justify-between gap-2 shrink-0">
                        <label class="flex-1 py-2 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-2 border-dashed border-emerald-300 rounded-xl text-xs font-black text-center cursor-pointer active:scale-95 transition-all">
                            📂 選擇檔案（支援 .csv / .xlsx / .json）
                            <input type="file" accept=".csv,.json,.txt,.xlsx,.xls" onchange="window.handleCsRosterImportFile(this)" class="hidden">
                        </label>
                        <button type="button" onclick="window.downloadCsRosterTemplateCsv()" class="py-2 px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl text-[11px] font-black shrink-0 active:scale-95">
                            📄 範本
                        </button>
                    </div>

                    <div class="text-[11px] font-bold text-slate-500 shrink-0">
                        或直接貼上其他 AI 轉好的 <b>CSV / JSON</b> 內容（支援班名、時間如 <code>08:30-16:30</code> 與 <code>OFF</code>）：
                    </div>

                    <textarea id="csImportTextarea" oninput="window.previewCsRosterImport()" placeholder="姓名,2026-12-07,2026-12-08,2026-12-09&#10;蔣開紅,早班,08:30-16:30,OFF&#10;何雪芬,中班,晚班,長班" class="w-full h-36 bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-[11px] font-mono font-bold text-slate-800 leading-relaxed focus:outline-none focus:border-emerald-500 resize-none"></textarea>

                    <div class="flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-600 shrink-0">
                        <label class="inline-flex items-center gap-1 cursor-pointer select-none ${window.isAdminUnlocked?.() ? '' : 'opacity-50'}">
                            <input type="checkbox" id="csImportAutoAddMembers" ${window.isAdminUnlocked?.() ? '' : 'disabled'} class="rounded text-emerald-600">
                            <span>自動加入名單外的新成員（限管理員）</span>
                        </label>
                        <label class="inline-flex items-center gap-1 cursor-pointer select-none">
                            <input type="checkbox" id="csImportOverwrite" checked class="rounded text-emerald-600">
                            <span>覆蓋同日原有班次</span>
                        </label>
                    </div>

                    <div id="csImportPreviewBox" class="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] max-h-36 overflow-y-auto text-slate-400 font-bold">
                        尚未載入檔案或內容
                    </div>

                    <div class="pt-2 border-t border-slate-100 flex items-center justify-end gap-1.5 shrink-0">
                        <button type="button" onclick="document.getElementById('csRosterImportModal')?.remove()" class="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold">取消</button>
                        <button type="button" id="csImportConfirmBtn" onclick="window.confirmCsRosterImport()" disabled class="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white rounded-xl text-xs font-black shadow-xs active:scale-95 transition-all">
                            ✔ 確認匯入並同步
                        </button>
                    </div>
                </div>`;
            document.body.appendChild(modal);
        };

        window.handleCsRosterImportFile = async (input) => {
            if (!window.requireScheduleRoleAccess('cs', 'edit')) {
                if (input) input.value = '';
                return;
            }
            const file = input?.files?.[0];
            if (!file) return;
            try {
                let text = '';
                if (/\.(xlsx|xls)$/i.test(file.name)) {
                    await window.ensureXlsxLoaded();
                    const buf = await file.arrayBuffer();
                    const wb = XLSX.read(buf, { type: 'array' });
                    const firstSheet = wb.Sheets[wb.SheetNames[0]];
                    text = XLSX.utils.sheet_to_csv(firstSheet);
                } else {
                    text = await file.text();
                }
                const ta = document.getElementById('csImportTextarea');
                if (ta) ta.value = text;
                window.previewCsRosterImport();
            } catch (err) {
                console.error('讀取更表檔案失敗:', err);
                window.showToast(`⚠️ 讀取檔案失敗：${err.message || '格式不支援'}`, true);
            } finally {
                input.value = '';
            }
        };

        window.previewCsRosterImport = () => {
            const box = document.getElementById('csImportPreviewBox');
            const btn = document.getElementById('csImportConfirmBtn');
            const text = document.getElementById('csImportTextarea')?.value || '';
            if (!box) return;

            if (!text.trim()) {
                window._csImportParsedCache = null;
                box.className = 'p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] max-h-36 overflow-y-auto text-slate-400 font-bold';
                box.textContent = '尚未載入檔案或內容';
                if (btn) btn.disabled = true;
                return;
            }

            const res = window.parseCsRosterImportText(text);
            window._csImportParsedCache = res.ok ? res : null;
            if (btn) btn.disabled = !res.ok;

            if (!res.ok) {
                box.className = 'p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-[11px] max-h-36 overflow-y-auto text-rose-700 font-bold';
                box.textContent = `⚠️ ${res.error}`;
                return;
            }

            box.className = 'p-2.5 bg-emerald-50/70 border border-emerald-200 rounded-xl text-[11px] max-h-36 overflow-y-auto text-slate-700 space-y-1';
            box.innerHTML = `
                <div class="font-black text-emerald-800">✅ 解析成功：共 ${res.entries.length} 格班次（${res.members.length} 位人員，${res.dates[0]} ～ ${res.dates[res.dates.length - 1]}）</div>
                ${res.newPresets.length ? `<div class="text-indigo-700 font-bold">🆕 將自動新增 ${res.newPresets.length} 個新時段：${res.newPresets.map(p => `${window.esc(p.code)}(${window.esc(p.time)})`).join('、')}</div>` : ''}
                ${res.newMembers.length ? `<div class="text-amber-700 font-bold">👤 偵測到新成員（${res.newMembers.length} 人）：${window.esc(res.newMembers.join('、'))}</div>` : ''}
                ${res.warnings.length ? `<div class="text-rose-600 font-bold">⚠️ 略過 ${res.warnings.length} 格無法辨識：${window.esc(res.warnings.slice(0, 3).join('；'))}${res.warnings.length > 3 ? '…' : ''}</div>` : ''}
            `;
        };

        window.confirmCsRosterImport = () => {
            if (!window.requireScheduleRoleAccess('cs', 'edit')) return;
            const res = window._csImportParsedCache;
            if (!res || !res.ok) return window.showToast('⚠️ 尚未有可匯入的資料', true);

            const autoAddMembers = !!window.isAdminUnlocked?.() && !!document.getElementById('csImportAutoAddMembers')?.checked;
            const overwrite = !!document.getElementById('csImportOverwrite')?.checked;

            if (res.newPresets.length > 0 && window.isAdminUnlocked?.()) {
                const presets = window.getCsShiftPresets();
                res.newPresets.forEach(np => {
                    const cleanPreset = { ...np };
                    delete cleanPreset._normTime;
                    if (!presets.some(p => p.id === cleanPreset.id)) presets.push(cleanPreset);
                });
            }

            if (autoAddMembers && res.newMembers.length > 0) {
                let memberAdded = false;
                let dutyUpdated = false;
                res.newMembers.forEach(m => {
                    if (!csMembersStore.includes(m)) {
                        csMembersStore.push(m);
                        memberAdded = true;
                    }
                    if (Array.isArray(window.activeDutyMembersFilter?.cs) && !window.activeDutyMembersFilter.cs.includes(m)) {
                        window.activeDutyMembersFilter.cs.push(m);
                        dutyUpdated = true;
                    }
                });
                if (memberAdded) {
                    safeSetLocal('work_cache_team_members', csMembersStore);
                    syncConfig('team_members', { members: csMembersStore });
                    if (window.currentMapRole !== 'clean') teamMembers = [...csMembersStore];
                }
                if (dutyUpdated) {
                    safeSetLocal('work_cache_duty_filter', window.activeDutyMembersFilter);
                    syncConfig('duty_filter', { filter: window.activeDutyMembersFilter });
                }
            }

            const allowedMemberSet = new Set(Array.isArray(csMembersStore) ? csMembersStore : []);
            let appliedCount = 0;
            res.entries.forEach(({ dateStr, memberName, shiftId }) => {
                if (!window.isAdminUnlocked?.() && !allowedMemberSet.has(memberName)) return;
                if (window.isProtectedFixedMemberBlocked(memberName, 'cs')) return;
                if (!window.csWeeklyRosterStore[dateStr]) window.csWeeklyRosterStore[dateStr] = {};
                if (!overwrite && window.csWeeklyRosterStore[dateStr][memberName]) return;
                window.csWeeklyRosterStore[dateStr][memberName] = shiftId;
                appliedCount++;
            });

            if (res.dates.length > 0) {
                const now = window.getNow ? window.getNow() : new Date();
                const curDay = now.getDay();
                const diffToMon = curDay === 0 ? -6 : (1 - curDay);
                const thisMonUTC = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon);
                const [iy, im, id] = res.dates[0].split('-').map(Number);
                const impDateUTC = Date.UTC(iy, im - 1, id);
                const impDay = new Date(impDateUTC).getUTCDay();
                const impDiffToMon = impDay === 0 ? -6 : (1 - impDay);
                const impMonUTC = impDateUTC + impDiffToMon * 86400000;
                window.csRosterWeekOffset = Math.round((impMonUTC - thisMonUTC) / (7 * 86400000));
            }

            window.saveCsWeeklyRosterData();
            document.getElementById('csRosterImportModal')?.remove();

            const brushBox = document.getElementById('csRosterBrushContainer');
            if (brushBox) brushBox.innerHTML = window.buildCsBrushButtonsHtml();
            const panel = document.getElementById('csRosterPresetPanel');
            if (panel && !panel.classList.contains('hidden')) panel.innerHTML = window.buildCsPresetsPanelHtml();
            window.refreshCsRosterViewOnly();

            window.writeGalleryLog('匯入客服更表', `${res.dates[0]} ～ ${res.dates[res.dates.length - 1]}`, `匯入 ${appliedCount} 筆班次`);
            window.showToast(`✅ 已成功匯入 ${appliedCount} 筆客服班次並同步雲端！`);
        };

        window.selectCsShiftBrush = (brushId) => {
            window.activeCsShiftBrush = brushId;
            const presets = window.getCsShiftPresets();
            presets.forEach(p => {
                const btn = document.getElementById(`cs-brush-btn-${p.id}`);
                if (btn) {
                    const isSel = brushId === p.id;
                    btn.className = `px-2.5 py-1 rounded-xl border text-left transition-colors flex items-center gap-1.5 active:scale-95 ${p.bg} ${p.text} ${p.border} ${isSel ? `ring-2 ${p.activeRing} shadow-sm scale-[1.03]` : 'opacity-80 hover:opacity-100'}`;
                }
            });

            const offBtn = document.getElementById('cs-brush-btn-OFF');
            if (offBtn) {
                offBtn.className = `px-3 py-1 rounded-xl border text-xs font-black transition-colors active:scale-95 ${brushId === 'OFF' ? 'bg-slate-700 text-white border-slate-800 ring-2 ring-slate-500 shadow-sm scale-[1.03]' : 'bg-slate-200 text-slate-700 border-slate-300 opacity-80 hover:opacity-100'}`;
            }

            const clearBtn = document.getElementById('cs-brush-btn-CLEAR');
            if (clearBtn) {
                clearBtn.className = `px-2.5 py-1 rounded-xl border text-xs font-bold transition-colors active:scale-95 ${brushId === 'CLEAR' ? 'bg-rose-500 text-white border-rose-600 ring-2 ring-rose-400 shadow-sm scale-[1.03]' : 'bg-white text-rose-600 border-rose-200 hover:bg-rose-50'}`;
            }
        };

        window.applyCsRosterCell = (dateStr, memberName, cellEl) => {
            if (!window.requireScheduleRoleAccess('cs', 'edit')) return;
            if (window.isProtectedFixedMemberBlocked(memberName, 'cs')) {
                return window.showToast?.('🔒 固定保護人員班次僅限管理員修改', true);
            }
            const brush = window.activeCsShiftBrush;
            if (!brush) return window.showToast('請先在上方選取要填入的班次畫筆！', true);

            if (!window.csWeeklyRosterStore[dateStr]) {
                window.csWeeklyRosterStore[dateStr] = {};
            }

            const curVal = window.csWeeklyRosterStore[dateStr][memberName];
            let nextVal = '';
            if (brush === 'CLEAR' || curVal === brush) {
                delete window.csWeeklyRosterStore[dateStr][memberName];
                nextVal = '';
            } else {
                window.csWeeklyRosterStore[dateStr][memberName] = brush;
                nextVal = brush;
            }

            window.saveCsWeeklyRosterData();

            if (cellEl) {
                const isToday = cellEl.dataset.isToday === 'true';
                const { cellBg, cellContent } = window.getCsRosterCellRenderData(nextVal, isToday);
                cellEl.className = `p-1 border-r border-slate-200 cursor-pointer hover:bg-indigo-50/40 select-none align-middle h-[54px] transition-colors ${cellBg}`;
                cellEl.innerHTML = cellContent;
                return;
            }

            window.refreshCsRosterViewOnly();
        };

        window.renderCsWeeklyRosterModal = () => {
            const modal = $('csWeeklyRosterModal');
            if (!modal) return;
            if (!window.canCurrentUserViewScheduleRole('cs')) {
                window.closeCsWeeklyRosterModal?.();
                return;
            }

            if (document.getElementById('csRosterModalCard') && !modal.classList.contains('hidden')) {
                window.refreshCsRosterViewOnly();
                return;
            }

            const { theadHtml, tbodyHtml, weekDays } = window.buildCsRosterTablePartsHtml();
            const weekRangeLabel = `${weekDays[0].shortDate} ～ ${weekDays[6].shortDate}`;

            modal.innerHTML = `
                <div id="csRosterModalCard" class="bg-[#fdfbf7] rounded-2xl w-full max-w-[920px] max-h-[95dvh] sm:max-h-[92dvh] shadow-2xl border-2 border-slate-200 flex flex-col overflow-hidden" onclick="event.stopPropagation()">
                    <header class="px-2.5 sm:px-3.5 py-2 sm:py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                        <div class="flex items-center space-x-2">
                            <div class="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><rect width="18" height="18" x="3" y="4" rx="2" ry="2" stroke-width="2"/><line x1="16" x2="16" y1="2" y2="6" stroke-width="2" stroke-linecap="round"/><line x1="8" x2="8" y1="2" y2="6" stroke-width="2" stroke-linecap="round"/><line x1="3" x2="21" y1="10" y2="10" stroke-width="2"/></svg>
                            </div>
                            <div>
                                <h3 class="font-black text-sm text-slate-800 flex items-center gap-1.5">
                                    客服 7日班次更表
                                    <span class="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">固定班次 · 連動智慧排班</span>
                                </h3>
                            </div>
                        </div>

                        <div class="flex items-center gap-1.5 flex-wrap">
                            <div class="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200">
                                <button type="button" onclick="window.changeCsRosterWeek(-1)" class="px-2 py-1 hover:bg-white rounded-lg text-xs font-black text-slate-700 active:scale-95 transition-colors" title="上一週">◀</button>
                                <button type="button" id="csRosterWeekBtn" onclick="window.changeCsRosterWeek(0)" class="px-2.5 py-1 text-xs font-mono font-black transition-colors ${window.csRosterWeekOffset === 0 ? 'text-indigo-700 bg-white rounded-lg shadow-2xs' : 'text-slate-700 hover:text-indigo-600'}">
                                    ${window.csRosterWeekOffset === 0 ? '本週' : (window.csRosterWeekOffset < 0 ? `前${Math.abs(window.csRosterWeekOffset)}週` : `後${window.csRosterWeekOffset}週`)} (${weekRangeLabel})
                                </button>
                                <button type="button" onclick="window.changeCsRosterWeek(1)" class="px-2 py-1 hover:bg-white rounded-lg text-xs font-black text-slate-700 active:scale-95 transition-colors" title="下一週">▶</button>
                            </div>

<button type="button" onclick="window.openCsRosterImportModal()" class="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-300 rounded-xl text-[11px] font-black flex items-center active:scale-95 transition-colors">
                                <svg class="w-3 h-3 mr-1 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2M7 10l5-5 5 5M12 5v10"/></svg>匯入更表
                            </button>
                            <button type="button" onclick="window.copyPrevWeekCsRoster()" class="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-[11px] font-black flex items-center active:scale-95 transition-colors">
                                <svg class="w-3 h-3 mr-1 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><rect width="14" height="14" x="8" y="8" rx="2" ry="2" stroke-width="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" stroke-width="2" stroke-linecap="round"/></svg>複製上週
                            </button>
                            <button type="button" onclick="window.clearCurrentWeekCsRoster()" class="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-xl text-[11px] font-black flex items-center active:scale-95 transition-colors">
                                <svg class="w-3 h-3 mr-1 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>清空本週
                            </button>
                            <button type="button" onclick="window.closeCsWeeklyRosterModal()" class="p-1 text-slate-400 hover:text-slate-600 rounded-lg ml-1">
                                <svg class="w-5 h-5 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18 6 6 18M6 6l12 12"/></svg>
                            </button>
                        </div>
                    </header>

                    <div class="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex flex-col gap-2 shrink-0">
                        <div class="flex items-center justify-between gap-2 flex-wrap">
                            <div id="csRosterBrushContainer" class="flex items-center gap-1.5 flex-wrap">
                                ${window.buildCsBrushButtonsHtml()}
                            </div>

                            <button type="button" id="btnToggleCsPresets" onclick="window.toggleCsPresetsPanel()" class="px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors flex items-center ${window.isEditingCsPresets ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'}">
                                <svg class="w-3 h-3 mr-1 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><line x1="21" x2="14" y1="4" y2="4" stroke-width="2" stroke-linecap="round"/><line x1="10" x2="3" y1="4" y2="4" stroke-width="2" stroke-linecap="round"/><line x1="21" x2="12" y1="12" y2="12" stroke-width="2" stroke-linecap="round"/><line x1="8" x2="3" y1="12" y2="12" stroke-width="2" stroke-linecap="round"/><line x1="21" x2="16" y1="20" y2="20" stroke-width="2" stroke-linecap="round"/><line x1="12" x2="3" y1="20" y2="20" stroke-width="2" stroke-linecap="round"/><line x1="14" x2="14" y1="2" y2="6" stroke-width="2" stroke-linecap="round"/><line x1="8" x2="8" y1="10" y2="14" stroke-width="2" stroke-linecap="round"/><line x1="16" x2="16" y1="18" y2="22" stroke-width="2" stroke-linecap="round"/></svg>
                                <span id="btnToggleCsPresetsText">${window.isEditingCsPresets ? '收起設定' : '設定班次時間'}</span>
                            </button>
                        </div>

                        <div id="csRosterPresetPanel" class="${window.isEditingCsPresets ? '' : 'hidden'} p-2.5 bg-white rounded-xl border border-indigo-200 shadow-inner grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 max-h-[210px] overflow-y-auto">
                            ${window.buildCsPresetsPanelHtml()}
                        </div>
                    </div>

                    <div id="csRosterTableScrollArea" class="flex-1 overflow-auto p-2.5 sm:p-3 min-h-0" style="scroll-behavior: auto;">
                        <table class="w-full border-collapse text-center bg-white rounded-xl overflow-hidden shadow-xs border border-slate-300">
                            <thead id="csRosterTableHead">${theadHtml}</thead>
                            <tbody id="csRosterTableBody">${tbodyHtml}</tbody>
                        </table>
                    </div>

                    <footer class="px-4 py-2.5 bg-white border-t border-slate-200 flex flex-wrap justify-between items-center gap-2 shrink-0">
                        <span class="text-[11px] font-bold text-slate-500">💡 點擊格子即可填入班次；排妥後至 5日排班表按「✨ 智慧排班」即自動套用！</span>
                        <button type="button" onclick="window.closeCsWeeklyRosterModal()" class="px-5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black shadow-sm active:scale-95 transition-transform">
                            完成並關閉
                        </button>
                    </footer>
                </div>
            `;
        };
