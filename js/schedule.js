        // Fail-Closed 排班權限與固定保護人員守衛
        window.canCurrentUserViewScheduleRole = (roleKey = null) => {
            const rk = roleKey || (window.currentMapRole === 'clean' ? 'clean' : 'cs');
            if (window.isAdminUnlocked?.()) return true;
            const eff = typeof window.getEffectiveTabVisibilityForCurrentUser === 'function'
                ? window.getEffectiveTabVisibilityForCurrentUser()
                : null;
            if (!eff || eff.map !== true) return false;
            if (rk === 'cs') {
                return typeof window.canCurrentUserViewCsMap === 'function' && window.canCurrentUserViewCsMap() === true;
            }
            return true;
        };

        window.canCurrentUserEditScheduleRole = (roleKey = null) => {
            const rk = roleKey || (window.currentMapRole === 'clean' ? 'clean' : 'cs');
            if (window.isAdminUnlocked?.()) return true;
            return window.canCurrentUserViewScheduleRole(rk);
        };

        window.requireScheduleRoleAccess = (roleKey = null, mode = 'edit', silent = false) => {
            const ok = mode === 'view'
                ? window.canCurrentUserViewScheduleRole(roleKey)
                : window.canCurrentUserEditScheduleRole(roleKey);
            if (ok) return true;
            if (!silent) window.showToast?.('🔒 此功能未開放權限', true);
            return false;
        };

        window.isProtectedFixedMemberBlocked = (name, roleKey = null) => {
            const rk = roleKey || (window.currentMapRole === 'clean' ? 'clean' : 'cs');
            if (rk === 'clean' || !name) return false;
            if (window.isAdminUnlocked?.()) return false;
            const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(name) : String(name).trim();
            if (!canon) return false;
            if (typeof window.SmartSched?.isProtectedFixedCsMember === 'function') {
                return window.SmartSched.isProtectedFixedCsMember(canon);
            }
            const prof = window.getMemberProfile ? window.getMemberProfile(canon) : null;
            if (prof && typeof prof.isFixedPreserve === 'boolean') return prof.isFixedPreserve;
            return canon === '周靜儀';
        };

        const _requireScheduleAdmin = (title, onSuccess) => {
            if (window.isAdminUnlocked?.()) return true;
            if (typeof window.openAdminAuthModal === 'function' && typeof onSuccess === 'function') {
                window.openAdminAuthModal({ title, forcePrompt: true, onSuccess });
            } else {
                window.showToast?.('🔒 此高危操作僅限管理員執行', true);
            }
            return false;
        };

        const _CS_PRESET_EDIT_FIELDS = new Set(['code', 'time', 'work', 'rest']);

        window._csExportState = { dateStr: '', includeStdNotes: true };

        window.getCsExcelExportColumns = () => {
            const cols = [];
            for (let h = 6; h < 19; h++) {
                cols.push({ label: `${h}:00-${h + 1}:00`, startM: h * 60, endM: (h + 1) * 60 });
            }
            cols.push({ label: '19:00-19:30', startM: 19 * 60, endM: 19 * 60 + 30 });
            cols.push({ label: '19:30-20:00', startM: 19 * 60 + 30, endM: 20 * 60 });
            cols.push({ label: '20:00-21:00', startM: 20 * 60, endM: 21 * 60 });
            cols.push({ label: '21:00-22:00', startM: 21 * 60, endM: 22 * 60 });
            return cols;
        };

        window.buildCsExcelMatrix = (dateStr, includeStdNotes = true) => {
            if (!window.canCurrentUserViewScheduleRole('cs')) return [['未授權']];
            if ($('scheduleManageModal')?.classList.contains('flex') && typeof window.captureAll5DayDomValues === 'function') {
                window.captureAll5DayDomValues();
            }

            const cols = window.getCsExcelExportColumns();
            const fmtHm = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
            const toMins = (t) => {
                const [h, mi] = String(t || '00:00').split(':').map(Number);
                return (h || 0) * 60 + (mi || 0);
            };

            const locIds = ['pt_1', 'pt_2', 'pt_3', 'pt_4', 'pt_5', 'pt_6', 'pt_7'];
            const slotPersonLocs = {}; // slotStartM -> Map<name, Set<locId>>
            const allNamesOrder = [];
            const addAssign = (slotM, rawName, locId) => {
                const name = window.resolveMemberIdentity ? window.resolveMemberIdentity(rawName) : String(rawName || '').trim();
                if (!name) return;
                if (!allNamesOrder.includes(name)) allNamesOrder.push(name);
                if (!slotPersonLocs[slotM]) slotPersonLocs[slotM] = new Map();
                if (!slotPersonLocs[slotM].has(name)) slotPersonLocs[slotM].set(name, new Set());
                slotPersonLocs[slotM].get(name).add(locId);
            };

            const hasTempForDate = window._tempGridValues && Object.keys(window._tempGridValues).some(k => k.startsWith(`${dateStr}_`));
            if (hasTempForDate) {
                for (let h = 6; h < 22; h++) {
                    const hStr = pad(h), nextHStr = pad(h + 1);
                    locIds.forEach(locId => {
                        const isSp = !!splitHoursState[`cs_${dateStr}_${locId}_${hStr}:00`];
                        if (isSp) {
                            const n1 = window.splitMemberNamesSafe(window._tempGridValues[`${dateStr}_${locId}_${hStr}:00_${hStr}:30`] || '');
                            const n2 = window.splitMemberNamesSafe(window._tempGridValues[`${dateStr}_${locId}_${hStr}:30_${nextHStr}:00`] || '');
                            n1.forEach(n => addAssign(h * 60, n, locId));
                            n2.forEach(n => addAssign(h * 60 + 30, n, locId));
                        } else {
                            const nAll = window.splitMemberNamesSafe(window._tempGridValues[`${dateStr}_${locId}_${hStr}:00_${nextHStr}:00`] || '');
                            nAll.forEach(n => {
                                addAssign(h * 60, n, locId);
                                addAssign(h * 60 + 30, n, locId);
                            });
                        }
                    });
                }
            } else {
                const dayList = (csMultiDaySchedules && csMultiDaySchedules[dateStr]) || [];
                dayList.forEach(sc => {
                    if (!sc || !sc.name || !sc.locationId) return;
                    const sM = toMins(sc.start);
                    let eM = toMins(sc.end);
                    if (eM <= sM) eM += 1440;
                    for (let t = 6 * 60; t < 22 * 60; t += 30) {
                        if (t >= sM && (t + 30) <= eM) addAssign(t, sc.name, sc.locationId);
                    }
                });
            }

            const baseOrder = Array.isArray(csMembersStore) ? csMembersStore : [];
            const sortNames = (arr) => [...arr].sort((a, b) => {
                const ia = baseOrder.indexOf(a), ib = baseOrder.indexOf(b);
                if (ia !== -1 && ib !== -1) return ia - ib;
                if (ia !== -1) return -1;
                if (ib !== -1) return 1;
                return allNamesOrder.indexOf(a) - allNamesOrder.indexOf(b);
            });

            const restMapByRowCol = { pt_3: {}, pt_4: {}, pt_5: {}, mobile: {} }; // rowKey -> colIdx -> [{ name, text }]
            const getFirstWorkLocAt = (name, slotM) => {
                const set = slotPersonLocs[slotM]?.get(name);
                if (!set) return '';
                for (const id of ['pt_3', 'pt_4', 'pt_5', 'pt_2', 'pt_6', 'pt_1']) {
                    if (set.has(id)) return id;
                }
                return '';
            };

            sortNames(allNamesOrder).forEach(name => {
                const restSlots = [];
                for (let t = 6 * 60; t < 22 * 60; t += 30) {
                    if (slotPersonLocs[t]?.get(name)?.has('pt_7')) restSlots.push(t);
                }
                if (!restSlots.length) return;

                const intervals = [];
                restSlots.forEach(t => {
                    const last = intervals[intervals.length - 1];
                    if (last && t === last[1]) last[1] = t + 30;
                    else intervals.push([t, t + 30]);
                });

                intervals.forEach(([rStart, rEnd]) => {
                    const colIdx = cols.findIndex(c => rStart >= c.startM && rStart < c.endM);
                    if (colIdx === -1) return;

                    let homeLoc = getFirstWorkLocAt(name, rStart - 30);
                    if (!homeLoc) homeLoc = getFirstWorkLocAt(name, rEnd);
                    const rowKey = ['pt_3', 'pt_4', 'pt_5'].includes(homeLoc) ? homeLoc : 'mobile';

                    if (!restMapByRowCol[rowKey][colIdx]) restMapByRowCol[rowKey][colIdx] = [];
                    restMapByRowCol[rowKey][colIdx].push({
                        name,
                        text: `${name}(${fmtHm(rStart)}-${fmtHm(rEnd)}休)`
                    });
                });
            });

            const rowDefs = [
                { key: 'pt_3', label: '花園仔' },
                { key: 'pt_4', label: '魚檔' },
                { key: 'pt_5', label: '整體巡邏' },
                { key: 'mobile', label: '機動' }
            ];

            const [, mm, dd] = String(dateStr || getTodayDateStr()).split('-').map(Number);
            const dateHeader = `${mm}月${dd}日`;
            const headerRow = [dateHeader, ...cols.map(c => c.label)];
            const bodyRows = rowDefs.map(r => [r.label]);

            cols.forEach((col, colIdx) => {
                const slotsInCol = [];
                for (let t = col.startM; t < col.endM; t += 30) slotsInCol.push(t);

                const shownInCoreThisCol = new Set();

                ['pt_3', 'pt_4', 'pt_5'].forEach((locId, rIdx) => {
                    const restItems = restMapByRowCol[locId][colIdx] || [];
                    const restNames = new Set(restItems.map(x => x.name));
                    const workersSet = new Set();
                    slotsInCol.forEach(t => {
                        slotPersonLocs[t]?.forEach((set, name) => {
                            if (set.has(locId)) workersSet.add(name);
                        });
                    });

                    const lines = [];
                    restItems.forEach(ri => {
                        lines.push(ri.text);
                        shownInCoreThisCol.add(ri.name);
                    });

                    const hasRestInCell = restItems.length > 0;
                    sortNames(Array.from(workersSet)).forEach(wName => {
                        shownInCoreThisCol.add(wName);
                        if (restNames.has(wName)) return;
                        lines.push(hasRestInCell ? `${wName}(頂)` : wName);
                    });

                    if (includeStdNotes && locId === 'pt_5' && lines.length > 0) {
                        if (col.startM === 11 * 60) lines.push('(巡邏後衛生巡查)');
                        else if (col.startM === 13 * 60 || col.startM === 14 * 60) lines.push('(巡邏後跟地面大清)');
                    }

                    bodyRows[rIdx].push(lines.join('\n'));
                });

                const mobileRestItems = restMapByRowCol.mobile[colIdx] || [];
                const mobileRestMap = new Map(mobileRestItems.map(x => [x.name, x.text]));
                const floor1Set = new Set();
                const groundSet = new Set();
                const csRoomSet = new Set();

                slotsInCol.forEach(t => {
                    slotPersonLocs[t]?.forEach((set, name) => {
                        if (set.has('pt_2')) floor1Set.add(name);
                        if (set.has('pt_6')) groundSet.add(name);
                        if (set.has('pt_1')) csRoomSet.add(name);
                    });
                });

                const mobileLines = [];
                const usedMobile = new Set();
                const isNightCol = col.startM >= (19 * 60 + 30);

                if (isNightCol) {
                    sortNames(Array.from(floor1Set)).forEach(n => { mobileLines.push(`${n}(跟一樓大清)`); usedMobile.add(n); });
                    sortNames(Array.from(groundSet)).forEach(n => { if (!usedMobile.has(n)) { mobileLines.push(`${n}(跟地面大清)`); usedMobile.add(n); } });
                    sortNames(Array.from(csRoomSet)).forEach(n => { if (!usedMobile.has(n) && !shownInCoreThisCol.has(n)) { mobileLines.push(mobileRestMap.get(n) || n); usedMobile.add(n); } });
                } else {
                    const candidateMobile = new Set([...floor1Set, ...groundSet, ...csRoomSet, ...mobileRestMap.keys()]);
                    sortNames(Array.from(candidateMobile)).forEach(n => {
                        if (usedMobile.has(n)) return;
                        if (floor1Set.has(n)) {
                            mobileLines.push(`${n}(跟一樓大清)`);
                            usedMobile.add(n);
                        } else if (groundSet.has(n)) {
                            mobileLines.push(`${n}(跟地面大清)`);
                            usedMobile.add(n);
                        } else if (mobileRestMap.has(n)) {
                            mobileLines.push(mobileRestMap.get(n));
                            usedMobile.add(n);
                        } else if (csRoomSet.has(n) && !shownInCoreThisCol.has(n)) {
                            mobileLines.push(n);
                            usedMobile.add(n);
                        }
                    });
                }

                bodyRows[3].push(mobileLines.join('\n'));
            });

            return [headerRow, ...bodyRows];
        };

        window.readCsExportPreviewMatrix = () => {
            const tbl = document.getElementById('csExportPreviewTable');
            if (!tbl) return window.buildCsExcelMatrix(window._csExportState.dateStr || getTodayDateStr(), window._csExportState.includeStdNotes);
            return Array.from(tbl.querySelectorAll('tr')).map(tr =>
                Array.from(tr.querySelectorAll('th, td')).map(cell =>
                    (cell.innerText || '').replace(/\r\n/g, '\n').replace(/\n+$/g, '').trim()
                )
            );
        };

        window.buildCsExportClipboardPayload = (matrix) => {
            const escCellHtml = (text) => String(text || '')
                .split('\n')
                .map(line => window.esc(line))
                .join('<br style="mso-data-placement:same-cell;">');

            const rowsHtml = matrix.map((row, rIdx) => {
                const cellsHtml = row.map((val, cIdx) => {
                    const isHeader = rIdx === 0;
                    const isFirstCol = cIdx === 0;
                    const align = isFirstCol ? 'right' : 'left';
                    const wrapStyle = (isHeader || isFirstCol) ? 'white-space:nowrap;' : 'white-space:pre-wrap;';
                    const style = `border:1px solid #000000;padding:4px 6px;text-align:${align};vertical-align:middle;font-family:'Microsoft JhengHei','PingFang TC',Arial,sans-serif;font-size:11pt;color:#000000;mso-number-format:'\\@';${wrapStyle}`;
                    return `<td style="${style}">${escCellHtml(val)}</td>`;
                }).join('');
                return `<tr>${cellsHtml}</tr>`;
            }).join('');

            const html = `<html><head><meta charset="utf-8"><style>br{mso-data-placement:same-cell;}</style></head><body><table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse;border:1px solid #000000;">${rowsHtml}</table></body></html>`;

            const tsv = matrix.map(row => row.map(val => {
                const s = String(val || '');
                return (s.includes('\n') || s.includes('\t') || s.includes('"'))
                    ? `"${s.replace(/"/g, '""')}"`
                    : s;
            }).join('\t')).join('\n');

            return { html, tsv };
        };

        window.copyCsScheduleForExcel = async () => {
            if (!window.requireScheduleRoleAccess('cs', 'view')) return;
            const matrix = window.readCsExportPreviewMatrix();
            const { html, tsv } = window.buildCsExportClipboardPayload(matrix);

            try {
                if (navigator.clipboard && window.ClipboardItem) {
                    await navigator.clipboard.write([
                        new ClipboardItem({
                            'text/html': new Blob([html], { type: 'text/html' }),
                            'text/plain': new Blob([tsv], { type: 'text/plain' })
                        })
                    ]);
                    window.showToast('📋 已複製帶框線 Excel 表格，直接到 Excel 按 Ctrl+V 貼上即可！');
                    return;
                }
            } catch (err) {
                console.warn('ClipboardItem 複製降級為選取複製:', err);
            }

            const host = document.createElement('div');
            host.style.cssText = 'position:fixed;left:-99999px;top:0;background:#fff;';
            host.innerHTML = html;
            document.body.appendChild(host);
            const range = document.createRange();
            range.selectNodeContents(host.querySelector('table') || host);
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
            try {
                document.execCommand('copy');
                window.showToast('📋 已複製帶框線 Excel 表格，直接到 Excel 按 Ctrl+V 貼上即可！');
            } catch (e) {
                window.showToast('⚠️ 複製失敗，請改用「下載 Excel」', true);
            } finally {
                sel.removeAllRanges();
                host.remove();
            }
        };

        window.downloadCsScheduleExcelFile = async () => {
            if (!window.requireScheduleRoleAccess('cs', 'view')) return;
            try { await window.ensureXlsxLoaded(); } catch (e) { return window.showToast(e.message, true); }
            const dateStr = window._csExportState.dateStr || getTodayDateStr();
            const matrix = window.readCsExportPreviewMatrix();

            const wb = XLSX.utils.book_new();
            const ws = XLSX.utils.aoa_to_sheet(matrix);
            ws['!cols'] = [
                { wch: 11 },
                ...Array(matrix[0].length - 1).fill({ wch: 18 })
            ];
            ws['!rows'] = matrix.map((row, idx) => {
                if (idx === 0) return { hpt: 22 };
                const maxLines = Math.max(2, ...row.map(v => String(v || '').split('\n').length));
                return { hpt: maxLines * 17 + 8 };
            });
            ws['!pageSetup'] = { orientation: 'landscape' };

            XLSX.utils.book_append_sheet(wb, ws, `${matrix[0][0] || dateStr}排班`);
            XLSX.writeFile(wb, `${dateStr}_客服排班表.xlsx`);
            window.writeGalleryLog('導出報表', `客服排班表 (${dateStr})`, '導出橫向排班 Excel');
            window.showToast(`✅ 已下載 ${dateStr}_客服排班表.xlsx！`);
        };

        window.renderCsScheduleExportModalBody = () => window.renderSchedExportHubModal?.();
        window.openCsScheduleExportModal = (dateStr = '') => window.openSchedExportHub?.(dateStr, 'cs_excel', false);


        const DEFAULT_CS_SHIFT_PRESETS = [
            { id: 'S_A', code: '早班', time: '07:00-15:00', work: '7h', rest: '1h', bg: 'bg-sky-100', cellBg: 'bg-sky-50', text: 'text-sky-800', border: 'border-sky-300', activeRing: 'ring-sky-500' },
            { id: 'S_B', code: '中班', time: '10:00-18:00', work: '7h', rest: '1h', bg: 'bg-emerald-100', cellBg: 'bg-emerald-50', text: 'text-emerald-800', border: 'border-emerald-300', activeRing: 'ring-emerald-500' },
            { id: 'S_C', code: '晚班', time: '14:00-22:00', work: '7h', rest: '1h', bg: 'bg-purple-100', cellBg: 'bg-purple-50', text: 'text-purple-800', border: 'border-purple-300', activeRing: 'ring-purple-500' },
            { id: 'S_D', code: '長班', time: '07:00-22:00', work: '13h', rest: '2h', bg: 'bg-amber-100', cellBg: 'bg-amber-50', text: 'text-amber-900', border: 'border-amber-300', activeRing: 'ring-amber-500' }
        ];

        window.csShiftPresets = getLocal('work_cache_cs_shift_presets', DEFAULT_CS_SHIFT_PRESETS);
        window.csWeeklyRosterStore = getLocal('work_cache_cs_weekly_roster', {});
        window.csRosterWeekOffset = 0; // 0 = 本週, -1 = 上週, 1 = 下週
        window.activeCsShiftBrush = 'S_A'; // 當前選取的班次畫筆
        window.isEditingCsPresets = false; // 是否展開班次時間設定面板
        window._lastCsRosterLocalEditTs = 0; // 🌟 元兇 5 防回音時間戳

        window.getCsShiftPresets = () => {
            if (!Array.isArray(window.csShiftPresets) || window.csShiftPresets.length === 0) {
                window.csShiftPresets = JSON.parse(JSON.stringify(DEFAULT_CS_SHIFT_PRESETS));
            }
            const fallbackCellBgs = { S_A: 'bg-sky-50', S_B: 'bg-emerald-50', S_C: 'bg-purple-50', S_D: 'bg-amber-50' };
            window.csShiftPresets.forEach((p, i) => {
                if (!p.cellBg) p.cellBg = fallbackCellBgs[p.id] || DEFAULT_CS_SHIFT_PRESETS[i]?.cellBg || 'bg-slate-50';
            });
            return window.csShiftPresets;
        };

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

        window.locPriorityMatrix = getLocal('work_cache_loc_priority', { cs: {}, clean: {} });
        window.currentPriorityRankIndex = 'ALL'; // 預設為合併全部顯示 ('ALL' 或 0, 1, 2)

        window.capturePriorityBoardDomState = () => {
            const board = $('positionPriorityBoard');
            if (!board) return false;
            const dropzones = board.querySelectorAll('.priority-col-dropzone[data-col-id]');
            if (!dropzones.length) return false;

            const isClean = window.currentMapRole === 'clean';
            const roleKey = isClean ? 'clean' : 'cs';
            if (!window.locPriorityMatrix[roleKey]) {
                window.locPriorityMatrix[roleKey] = { rank0: {}, rank1: {}, rank2: {}, allOrder: {} };
            }
            const roleMatrix = window.locPriorityMatrix[roleKey];
            if (!roleMatrix.rank0) roleMatrix.rank0 = {};
            if (!roleMatrix.rank1) roleMatrix.rank1 = {};
            if (!roleMatrix.rank2) roleMatrix.rank2 = {};
            if (!roleMatrix.allOrder) roleMatrix.allOrder = {};

            let totalAssigned = 0;
            let prefsChanged = false;

            dropzones.forEach(zone => {
                const colId = zone.dataset.colId;
                const cards = Array.from(zone.querySelectorAll('.priority-person-card'));

                const colWrapper = zone.parentElement;
                const countBadge = colWrapper ? colWrapper.querySelector('[data-col-count]') : null;
                if (countBadge) countBadge.textContent = cards.length;
                if (colId !== 'unassigned') totalAssigned += cards.length;

                cards.forEach((card, idx) => {
                    const numBadge = card.querySelector('[data-idx-badge]');
                    if (numBadge) numBadge.textContent = idx + 1;
                });

                if (window.currentPriorityRankIndex === 'ALL') {
                    const allOrderKeys = [];
                    const uniqueNamesInCol = [];

                    cards.forEach(card => {
                        const mName = card.dataset.member;
                        let rNum = parseInt(card.dataset.rank, 10) || 1;
                        const prevCol = card.dataset.col;

                        if (prevCol && prevCol !== colId) {
                            const prof = window.getMemberProfile(mName);
                            const prefs = Array.isArray(prof.prefs) ? [...prof.prefs] : ['', '', ''];
                            while (prefs.length < 3) prefs.push('');
                            const targetIdx = (rNum >= 1 && rNum <= 3) ? (rNum - 1) : 0;
                            const nextLocVal = colId === 'unassigned' ? '' : colId;
                            if (prefs[targetIdx] !== nextLocVal) {
                                prefs[targetIdx] = nextLocVal;
                                memberProfilesStore[mName] = Object.assign({ id: '', avatar: '', gender: '女', prefs: [] }, memberProfilesStore[mName] || {}, { prefs });
                                prefsChanged = true;
                            }
                            if (colId !== 'unassigned' && ! card.dataset.rank) {
                                rNum = 1;
                                card.dataset.rank = '1';
                            }
                            card.dataset.col = colId;
                        }

                        allOrderKeys.push(`${mName}::${rNum}`);
                        if (!uniqueNamesInCol.includes(mName)) {
                            uniqueNamesInCol.push(mName);
                        }
                    });

                    roleMatrix.allOrder[colId] = allOrderKeys;
                    roleMatrix[colId] = uniqueNamesInCol;

                    [0, 1, 2].forEach(rIdx => {
                        const rNum = rIdx + 1;
                        const namesForRank = cards
                            .filter(c => (parseInt(c.dataset.rank, 10) || 1) === rNum)
                            .map(c => c.dataset.member);
                        if (namesForRank.length > 0 || !roleMatrix[`rank${rIdx}`][colId]) {
                            roleMatrix[`rank${rIdx}`][colId] = namesForRank;
                        }
                    });
                } else {
                    const rIdx = Number(window.currentPriorityRankIndex) || 0;
                    const rankKey = `rank${rIdx}`;
                    const namesInCol = [];

                    cards.forEach(card => {
                        const mName = card.dataset.member;
                        if (!namesInCol.includes(mName)) namesInCol.push(mName);

                        const prof = window.getMemberProfile(mName);
                        const prefs = Array.isArray(prof.prefs) ? [...prof.prefs] : ['', '', ''];
                        while (prefs.length < 3) prefs.push('');
                        const nextLocVal = colId === 'unassigned' ? '' : colId;
                        if (prefs[rIdx] !== nextLocVal) {
                            prefs[rIdx] = nextLocVal;
                            memberProfilesStore[mName] = Object.assign({ id: '', avatar: '', gender: '女', prefs: [] }, memberProfilesStore[mName] || {}, { prefs });
                            prefsChanged = true;
                        }
                        card.dataset.col = colId;
                    });

                    roleMatrix[rankKey][colId] = namesInCol;
                    if (rIdx === 0) {
                        roleMatrix[colId] = [...namesInCol];
                    }
                }
            });

            const totalBadge = $('priorityTotalAssignedCount');
            if (totalBadge) {
                const modeStr = window.currentPriorityRankIndex === 'ALL' ? '1~3志願三合一' : `第${window.currentPriorityRankIndex + 1}優先`;
                totalBadge.textContent = `已配置: ${totalAssigned} 人 (${modeStr})`;
            }

            return prefsChanged;
        };

        window.setPriorityPrefRank = (rankVal) => {
            window.capturePriorityBoardDomState();
            window.currentPriorityRankIndex = rankVal; // 'ALL' 或是 0, 1, 2
            window.renderPositionPriorityBoard();
        };

        window.openPositionPriorityModal = () => {
            const isClean = window.currentMapRole === 'clean';
            if (!window.requireScheduleRoleAccess(isClean ? 'clean' : 'cs', 'edit')) return;
            if (!window.isAdminUnlocked?.() && !window.canCurrentUserEditMembers?.()) {
                return window.showToast?.('🔒 優先度看板僅限授權排班主管或管理員使用', true);
            }
            window.currentPriorityRankIndex = 'ALL'; // 每次打開預設顯示全部三合一
            const modal = $('positionPriorityModal');
            if (!modal) return;

            const roleText = $('priorityModalRoleText');
            if (roleText) roleText.textContent = isClean ? '清潔' : '客服';

            if (!window.locPriorityMatrix[isClean ? 'clean' : 'cs'] || !window.locPriorityMatrix[isClean ? 'clean' : 'cs'].rank0) {
                window.autoSyncPriorityMatrixFromPrefs(false);
            }

            window.renderPositionPriorityBoard();
            modal.classList.replace('hidden', 'flex');
            if (window.lucide) lucide.createIcons({ root: modal });
        };

        window.closePositionPriorityModal = () => {
            $('positionPriorityModal')?.classList.replace('flex', 'hidden');
        };

        window.autoSyncPriorityMatrixFromPrefs = (shouldToast = true) => {
            const isClean = window.currentMapRole === 'clean';
            if (!window.canCurrentUserEditScheduleRole(isClean ? 'clean' : 'cs')) return;
            if (!window.isAdminUnlocked?.() && !window.canCurrentUserEditMembers?.()) {
                if (shouldToast) window.showToast?.('🔒 優先度設定僅限授權主管或管理員修改', true);
                return;
            }
            const roleKey = isClean ? 'clean' : 'cs';
            const memberList = isClean ? cleanMembersStore : csMembersStore;
            
            if (!window.locPriorityMatrix[roleKey]) {
                window.locPriorityMatrix[roleKey] = { rank0: {}, rank1: {}, rank2: {}, allOrder: {} };
            }

            const order = isClean
                ? ['pt_8', 'pt_9', 'pt_3', 'pt_4', 'pt_1', 'pt_6', 'unassigned']
                : ['pt_3', 'pt_4', 'pt_5', 'pt_1', 'pt_2', 'pt_6', 'unassigned'];

            [0, 1, 2].forEach(rIdx => {
                const rankKey = `rank${rIdx}`;
                const subMatrix = {};
                order.forEach(k => subMatrix[k] = []);

                memberList.forEach(m => {
                    const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(m) : m;
                    const prof = window.getMemberProfile ? window.getMemberProfile(canon) : null;
                    const prefVal = prof?.prefs?.[rIdx];
                    const targetCol = (prefVal && subMatrix[prefVal]) ? prefVal : 'unassigned';
                    if (!subMatrix[targetCol].includes(canon)) {
                        subMatrix[targetCol].push(canon);
                    }
                });
                window.locPriorityMatrix[roleKey][rankKey] = subMatrix;
                if (rIdx === 0) {
                    order.forEach(k => {
                        window.locPriorityMatrix[roleKey][k] = [...subMatrix[k]];
                    });
                }
            });

            window.locPriorityMatrix[roleKey].allOrder = {};
            safeSetLocal('work_cache_loc_priority', window.locPriorityMatrix);
            syncConfig('loc_priority', { matrix: window.locPriorityMatrix });
            window.renderPositionPriorityBoard();
            if (shouldToast) window.showToast('🔄 已依成員各志願重整優先度矩陣');
        };

        window.renderPositionPriorityBoard = () => {
            const board = $('positionPriorityBoard');
            if (!board) return;

            const isClean = window.currentMapRole === 'clean';
            const roleKey = isClean ? 'clean' : 'cs';
            const memberList = isClean ? cleanMembersStore : csMembersStore;

            if (!window.locPriorityMatrix[roleKey] || !window.locPriorityMatrix[roleKey].rank0) {
                window.autoSyncPriorityMatrixFromPrefs(false);
            }

            const roleMatrix = window.locPriorityMatrix[roleKey] || {};
            const order = isClean
                ? ['pt_8', 'pt_9', 'pt_3', 'pt_4', 'pt_1', 'pt_6', 'unassigned']
                : ['pt_3', 'pt_4', 'pt_5', 'pt_1', 'pt_2', 'pt_6', 'unassigned'];

            const matrix = {};
            order.forEach(k => matrix[k] = []);

            if (window.currentPriorityRankIndex === 'ALL') {
                memberList.forEach(m => {
                    const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(m) : m;
                    const prof = window.getMemberProfile ? window.getMemberProfile(canon) : null;
                    const prefs = (prof && Array.isArray(prof.prefs)) ? prof.prefs : [];

                    prefs.forEach((prefLoc, pIdx) => {
                        if (!prefLoc) return;
                        const targetCol = matrix[prefLoc] ? prefLoc : 'unassigned';
                        const exists = matrix[targetCol].some(item => item.name === canon && item.rank === (pIdx + 1));
                        if (!exists) {
                            matrix[targetCol].push({ name: canon, rank: pIdx + 1, id: prof.id || '', gender: prof.gender || '女' });
                        }
                    });

                    if (!prefs.some(Boolean)) {
                        if (!matrix['unassigned'].some(item => item.name === canon)) {
                            matrix['unassigned'].push({ name: canon, rank: 0, id: prof.id || '', gender: prof.gender || '女' });
                        }
                    }
                });

                order.forEach(colId => {
                    const savedAllOrder = roleMatrix.allOrder?.[colId] || [];
                    const savedTopOrder = roleMatrix[colId] || roleMatrix.rank0?.[colId] || [];
                    matrix[colId].sort((a, b) => {
                        const keyA = `${a.name}::${a.rank}`;
                        const keyB = `${b.name}::${b.rank}`;
                        const idxA = savedAllOrder.indexOf(keyA);
                        const idxB = savedAllOrder.indexOf(keyB);
                        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
                        if (idxA !== -1) return -1;
                        if (idxB !== -1) return 1;

                        if (a.rank !== b.rank) return (a.rank || 9) - (b.rank || 9);
                        const rankList = roleMatrix[`rank${(a.rank || 1) - 1}`]?.[colId] || savedTopOrder;
                        const rA = rankList.indexOf(a.name);
                        const rB = rankList.indexOf(b.name);
                        if (rA !== -1 && rB !== -1) return rA - rB;
                        if (rA !== -1) return -1;
                        if (rB !== -1) return 1;
                        return 0;
                    });
                });
            } else {
                const rIdx = window.currentPriorityRankIndex;
                const rankKey = `rank${rIdx}`;
                memberList.forEach(m => {
                    const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(m) : m;
                    const prof = window.getMemberProfile ? window.getMemberProfile(canon) : null;
                    const prefVal = prof?.prefs?.[rIdx];
                    const targetCol = (prefVal && matrix[prefVal]) ? prefVal : 'unassigned';
                    
                    const exists = matrix[targetCol].some(item => item.name === canon);
                    if (!exists) {
                        matrix[targetCol].push({ name: canon, rank: rIdx + 1, id: prof?.id || '', gender: prof?.gender || '女' });
                    }
                });

                order.forEach(colId => {
                    const savedRankOrder = roleMatrix[rankKey]?.[colId] || [];
                    matrix[colId].sort((a, b) => {
                        const idxA = savedRankOrder.indexOf(a.name);
                        const idxB = savedRankOrder.indexOf(b.name);
                        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
                        if (idxA !== -1) return -1;
                        if (idxB !== -1) return 1;
                        return 0;
                    });
                });
            }

            const allBtn = $('btnPrefRankAll');
            if (allBtn) {
                const isAllSel = window.currentPriorityRankIndex === 'ALL';
                allBtn.className = isAllSel 
                    ? 'px-2.5 py-0.5 rounded-lg text-xs font-black bg-blue-600 text-white shadow-sm transition-all'
                    : 'px-2.5 py-0.5 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-200/60 transition-all';
            }

            [0, 1, 2].forEach(r => {
                const btn = $(`btnPrefRank${r}`);
                if (btn) {
                    const isSel = window.currentPriorityRankIndex === r;
                    btn.className = isSel
                        ? 'px-2.5 py-0.5 rounded-lg text-xs font-black bg-blue-600 text-white shadow-sm transition-all'
                        : 'px-2.5 py-0.5 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-200/60 transition-all';
                }
            });

            const rawChecked = window.getCheckedDutyList ? window.getCheckedDutyList() : (window.activeDutyMembersFilter?.[roleKey] || teamMembers);
            const checkedList = Array.isArray(rawChecked) ? rawChecked : [...teamMembers];
            const isFilterOn = window.dutyFilterModeEnabled?.[roleKey] !== false;

            const columnsConfig = isClean ? [
                { id: 'pt_8', name: '花園仔(男廁)', border: 'border-sky-300', bg: 'bg-sky-50/50', tagBg: 'bg-sky-600' },
                { id: 'pt_9', name: '女廁+傷健', border: 'border-rose-300', bg: 'bg-rose-50/50', tagBg: 'bg-rose-600' },
                { id: 'pt_3', name: '花園仔', border: 'border-green-300', bg: 'bg-green-50/50', tagBg: 'bg-green-600' },
                { id: 'pt_4', name: '魚檔', border: 'border-cyan-300', bg: 'bg-cyan-50/50', tagBg: 'bg-cyan-600' },
                { id: 'pt_1', name: '一樓+廁所', border: 'border-blue-300', bg: 'bg-blue-50/50', tagBg: 'bg-blue-600' },
                { id: 'pt_6', name: '機動', border: 'border-amber-300', bg: 'bg-amber-50/50', tagBg: 'bg-amber-600' },
                { id: 'unassigned', name: '待選/候補池', border: 'border-slate-300', bg: 'bg-slate-100/50', tagBg: 'bg-slate-600' }
            ] : [
                { id: 'pt_3', name: '花園仔', border: 'border-green-300', bg: 'bg-green-50/50', tagBg: 'bg-green-600' },
                { id: 'pt_4', name: '魚檔', border: 'border-cyan-300', bg: 'bg-cyan-50/50', tagBg: 'bg-cyan-600' },
                { id: 'pt_5', name: '整體巡邏', border: 'border-purple-300', bg: 'bg-purple-50/50', tagBg: 'bg-purple-600' },
                { id: 'pt_1', name: '客服室/機動', border: 'border-blue-300', bg: 'bg-blue-50/50', tagBg: 'bg-blue-600' },
                { id: 'unassigned', name: '待選/候補池', border: 'border-slate-300', bg: 'bg-slate-100/50', tagBg: 'bg-slate-600' }
            ];

            let totalAssigned = 0;

            board.innerHTML = columnsConfig.map(col => {
                const rawMembers = matrix[col.id] || [];
                const members = isFilterOn ? rawMembers.filter(it => checkedList.includes(it.name)) : rawMembers;
                totalAssigned += (col.id !== 'unassigned' ? members.length : 0);

                const personCardsHtml = members.map((it, pIdx) => {
                    const name = it.name;
                    const rankNum = it.rank || (pIdx + 1);
                    const prof = window.getMemberProfile(name) || {};
                    const isMale = (prof.gender === '男');
                    const isOnDuty = checkedList.includes(name);

                    const colStyle = window.getMemberColorClass(name);

                    const rankBadgeStyle = rankNum === 1 
                        ? 'bg-amber-100 text-amber-900 border-amber-300 text-[8px]' 
                        : (rankNum === 2 ? 'bg-emerald-100 text-emerald-900 border-emerald-300 text-[8px]' : 'bg-sky-100 text-sky-900 border-sky-300 text-[8px]');
                    const rankIcon = rankNum === 1 ? '🥇' : (rankNum === 2 ? '🥈' : '🥉');
                    const safeMemberAttr = window.escAttr(name);

                    return `
                    <div id="p-card-${col.id}-${safeMemberAttr}-${rankNum}" draggable="true" data-member="${safeMemberAttr}" data-col="${col.id}" data-rank="${rankNum}"
                         class="priority-person-card rounded-xl px-2 py-[7px] border ${colStyle.bg} ${colStyle.border} shadow-2xs hover:shadow-xs flex items-center justify-between gap-1 cursor-grab active:cursor-grabbing mb-1.5 ${isOnDuty ? '' : 'opacity-50'}">
                        <div class="flex items-center space-x-1.5 min-w-0 flex-1">
                            <span data-idx-badge="1" class="w-4.5 h-4.5 rounded-full bg-slate-800 text-white font-mono text-[9px] font-black flex items-center justify-center shrink-0 leading-none shadow-2xs">${pIdx + 1}</span>
                            <div class="min-w-0 flex-1">
                                <div class="text-[11.5px] font-black text-slate-900 truncate leading-tight">${window.esc(name)}</div>
                                <div class="flex items-center gap-0.5 mt-0.5">
                                    <span class="px-1 py-0.1 rounded border ${rankBadgeStyle} font-black leading-none">${rankIcon}${rankNum}</span>
                                    <span class="text-[7.5px] font-mono text-slate-400 truncate leading-none">${window.esc(prof.id || '')}</span>
                                </div>
                            </div>
                        </div>
                        <span class="text-[8px] px-1 py-0.1 rounded font-black ${isMale ? 'bg-blue-100 text-blue-700' : 'bg-rose-100 text-rose-700'} shrink-0 leading-none">${window.esc(prof.gender || '女')}</span>
                    </div>`;
                }).join('');

                return `
                <div class="w-[145px] min-w-[145px] flex flex-col rounded-xl border ${col.border} ${col.bg} overflow-hidden shadow-2xs shrink-0">
                    <div class="px-2 py-1.5 border-b border-black/5 flex items-center justify-between shrink-0 bg-white/90">
                        <div class="flex items-center space-x-1 min-w-0">
                            <span class="w-1.5 h-1.5 rounded-full ${col.tagBg} shrink-0"></span>
                            <span class="font-black text-[11px] text-slate-800 truncate">${col.name}</span>
                        </div>
                        <span data-col-count="1" class="text-[9.5px] font-mono font-black text-slate-600 bg-slate-200/80 px-1 rounded-full shrink-0">${members.length}</span>
                    </div>
                    <div data-col-id="${col.id}" class="priority-col-dropzone flex-1 p-1.5 overflow-y-auto scrollbar-hide">
                        ${personCardsHtml}
                    </div>
                </div>`;
            }).join('');

            const totalBadge = $('priorityTotalAssignedCount');
            if (totalBadge) {
                const modeStr = window.currentPriorityRankIndex === 'ALL' ? '1~3志願三合一' : `第${window.currentPriorityRankIndex + 1}優先`;
                totalBadge.textContent = `已配置: ${totalAssigned} 人 (${modeStr})`;
            }

            window.setupPriorityBoardDragEvents();
        };

        window.setupPriorityBoardDragEvents = () => {
            const dropzones = document.querySelectorAll('.priority-col-dropzone');
            let draggedCard = null;

            document.querySelectorAll('.priority-person-card').forEach(card => {
                card.addEventListener('dragstart', (e) => {
                    draggedCard = card;
                    card.classList.add('dragging');
                    e.dataTransfer.setData('text/plain', card.dataset.member);
                    e.dataTransfer.effectAllowed = 'move';
                });
                card.addEventListener('dragend', () => {
                    if (draggedCard) draggedCard.classList.remove('dragging');
                    draggedCard = null;
                    dropzones.forEach(dz => dz.classList.remove('drag-over'));
                    window.capturePriorityBoardDomState();
                });

                card.addEventListener('touchstart', () => {
                    draggedCard = card;
                    card.classList.add('dragging');
                }, { passive: true });

                let priorityTouchRaf = 0;
                let lastTouchX = 0;
                let lastTouchY = 0;
                card.addEventListener('touchmove', (e) => {
                    if (!draggedCard) return;
                    const touch = e.touches[0];
                    if (!touch) return;
                    if (e.cancelable) e.preventDefault();
                    lastTouchX = touch.clientX;
                    lastTouchY = touch.clientY;
                    if (priorityTouchRaf) return;
                    priorityTouchRaf = requestAnimationFrame(() => {
                        priorityTouchRaf = 0;
                        if (!draggedCard) return;
                        const elUnder = document.elementFromPoint(lastTouchX, lastTouchY);
                        const zone = elUnder ? elUnder.closest('.priority-col-dropzone') : null;
                        dropzones.forEach(dz => dz.classList.toggle('drag-over', dz === zone));
                        if (zone) {
                            const afterElement = getDragAfterElement(zone, lastTouchY);
                            if (afterElement == null) {
                                if (zone.lastElementChild !== draggedCard) zone.appendChild(draggedCard);
                            } else if (draggedCard.nextElementSibling !== afterElement) {
                                zone.insertBefore(draggedCard, afterElement);
                            }
                        }
                    });
                }, { passive: false });

                const finishTouchDrag = () => {
                    if (priorityTouchRaf) { cancelAnimationFrame(priorityTouchRaf); priorityTouchRaf = 0; }
                    if (!draggedCard) return;
                    draggedCard.classList.remove('dragging');
                    draggedCard = null;
                    dropzones.forEach(dz => dz.classList.remove('drag-over'));
                    window.capturePriorityBoardDomState();
                };
                card.addEventListener('touchend', finishTouchDrag);
                card.addEventListener('touchcancel', finishTouchDrag);
            });

            if (window._priorityDragBlurHandler) {
                window.removeEventListener('blur', window._priorityDragBlurHandler);
            }
            window._priorityDragBlurHandler = () => {
                if (draggedCard) {
                    draggedCard.classList.remove('dragging');
                    draggedCard = null;
                    dropzones.forEach(dz => dz.classList.remove('drag-over'));
                }
            };
            window.addEventListener('blur', window._priorityDragBlurHandler);

            dropzones.forEach(zone => {
                let dragOverRaf = 0;
                let lastDragY = 0;
                zone.addEventListener('dragover', (e) => {
                    e.preventDefault();
                    zone.classList.add('drag-over');
                    lastDragY = e.clientY;
                    if (dragOverRaf) return;
                    dragOverRaf = requestAnimationFrame(() => {
                        dragOverRaf = 0;
                        if (!draggedCard) return;
                        const afterElement = getDragAfterElement(zone, lastDragY);
                        if (afterElement == null) {
                            if (zone.lastElementChild !== draggedCard) zone.appendChild(draggedCard);
                        } else if (draggedCard.nextElementSibling !== afterElement) {
                            zone.insertBefore(draggedCard, afterElement);
                        }
                    });
                });
                zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
                zone.addEventListener('drop', (e) => {
                    e.preventDefault();
                    zone.classList.remove('drag-over');
                    window.capturePriorityBoardDomState();
                });
            });

            function getDragAfterElement(container, y) {
                const draggableElements = [...container.querySelectorAll('.priority-person-card:not(.dragging)')];
                return draggableElements.reduce((closest, child) => {
                    const box = child.getBoundingClientRect();
                    const offset = y - box.top - box.height / 2;
                    if (offset < 0 && offset > closest.offset) return { offset: offset, element: child };
                    else return closest;
                }, { offset: Number.NEGATIVE_INFINITY }).element;
            }
        };

        window.savePositionPriorityMatrix = async () => {
            const isClean = window.currentMapRole === 'clean';
            if (!window.requireScheduleRoleAccess(isClean ? 'clean' : 'cs', 'edit')) return;
            if (!window.isAdminUnlocked?.() && !window.canCurrentUserEditMembers?.()) {
                return window.showToast?.('🔒 儲存優先度設定僅限授權主管或管理員', true);
            }
            window.capturePriorityBoardDomState();

            safeSetLocal('work_cache_loc_priority', window.locPriorityMatrix);
            safeSetLocal('work_cache_member_profiles', memberProfilesStore);

if (currentUser && db) {
                syncConfig('loc_priority', { matrix: window.locPriorityMatrix });
                const slimProfiles = window.shrinkDataForLocalStorage('work_cache_member_profiles', memberProfilesStore);
                syncConfig('member_profiles', { profiles: slimProfiles });
            }

            if ($('memberRosterModal') && !$('memberRosterModal').classList.contains('hidden')) {
                window.renderMemberRosterListsOnly?.();
            }
            if ($('scheduleManageModal')?.classList.contains('flex')) {
                window.renderScheduleManager(true);
            }

            window.showToast('✅ 看板排位與志願設定已儲存並同步！');
            window.closePositionPriorityModal();
        };

        // === 手機版成員排班優化（檢視／編輯模式、縮放、高亮、底部選取列） ===
        window.mobileSchedMode = window.mobileSchedMode || 'view';
        window.mobileSchedZoom = (() => {
            const saved = parseFloat(getLocal ? getLocal('work_cache_mobile_sched_zoom', 1) : 1);
            return Number.isFinite(saved) ? Math.min(1.5, Math.max(0.6, saved)) : 1;
        })();
        window.mobileSchedHighlightMember = window.mobileSchedHighlightMember || '';
        window.mobileSchedRosterFilter = window.mobileSchedRosterFilter || 'all';
        window._mobileAllowSplit = false;

        window.isMobileSchedViewport = () => (window.innerWidth || document.documentElement.clientWidth || 1024) < 640;
        window.isMobileSchedViewMode = () => window.isMobileSchedViewport() && window.mobileSchedMode !== 'edit';

        window.applyMobileSchedZoom = (nextZoom, persist = false) => {
            const z = Math.min(1.5, Math.max(0.6, Math.round(Number(nextZoom || 1) * 100) / 100));
            window.mobileSchedZoom = z;
            const area = document.getElementById('scheduleGridScrollArea');
            if (area) area.style.setProperty('--m-sched-zoom', String(z));
            const label = document.getElementById('mobileSchedZoomLabel');
            if (label) label.textContent = `${Math.round(z * 100)}%`;
            if (persist && typeof safeSetLocal === 'function') {
                safeSetLocal('work_cache_mobile_sched_zoom', z);
            }
        };

        window.cycleMobileSchedZoom = () => {
            const steps = [0.75, 1, 1.25];
            const cur = window.mobileSchedZoom || 1;
            let next = steps[0];
            if (cur < 0.9) next = 1;
            else if (cur < 1.15) next = 1.25;
            else next = 0.75;
            window.applyMobileSchedZoom(next, true);
            window.showToast?.(`縮放比例：${Math.round(next * 100)}%`);
        };

        window.setMobileSchedMode = (mode) => {
            const nextMode = mode === 'edit' ? 'edit' : 'view';
            if (nextMode === 'edit' && !window.requireScheduleRoleAccess(null, 'edit')) return;
            if (window.mobileSchedMode === nextMode) return;
            window.mobileSchedMode = nextMode;
            if (nextMode === 'view') {
                if (typeof activeGridMember !== 'undefined' && activeGridMember) {
                    activeGridMember = null;
                }
                window.excelRestBrushActive = false;
            } else {
                window.mobileSchedHighlightMember = '';
            }
            window.SmartSchedUI?.closePopover?.();
            window.renderScheduleManager(true);
            window.showToast?.(nextMode === 'edit' ? '已切換編輯模式：先選下方人員再單點格子' : '已切換檢視模式：可自由捲動縮放');
        };

        window.toggleMobileSchedMode = () => {
            window.setMobileSchedMode(window.mobileSchedMode === 'edit' ? 'view' : 'edit');
        };

        window.stepMobileSchedDate = (delta) => {
            const fiveDays = window.get5DayScheduleDates ? window.get5DayScheduleDates() : [];
            if (!fiveDays.length || !window.SmartSchedUI) return;
            const cur = window.SmartSchedUI.getActiveDateStr();
            const idx = Math.max(0, fiveDays.findIndex(d => d.dateStr === cur));
            const nextIdx = Math.min(fiveDays.length - 1, Math.max(0, idx + delta));
            if (nextIdx === idx) return;
            window.mobileSchedHighlightMember = '';
            window.SmartSchedUI.setActiveDate(fiveDays[nextIdx].dateStr);
            setTimeout(() => window.scrollMobileScheduleToNow?.(true), 80);
        };

        window.toggleMobileDatePickerMenu = (e) => {
            if (e) e.stopPropagation();
            const existing = document.getElementById('mobileSchedDateMenu');
            if (existing) { existing.remove(); return; }
            const fiveDays = window.get5DayScheduleDates ? window.get5DayScheduleDates() : [];
            const cur = window.SmartSchedUI?.getActiveDateStr?.() || '';
            const btn = e?.currentTarget;
            const rect = btn ? btn.getBoundingClientRect() : { bottom: 48, left: 60 };
            const menu = document.createElement('div');
            menu.id = 'mobileSchedDateMenu';
            menu.style.top = `${Math.round(rect.bottom + 6)}px`;
            menu.style.left = `${Math.max(8, Math.min(window.innerWidth - 168, Math.round(rect.left)))}px`;
            menu.className = 'fixed z-[10070] bg-white rounded-xl shadow-2xl border border-slate-200 p-1.5 min-w-[156px] space-y-1 select-none';
            menu.onclick = (ev) => ev.stopPropagation();
            menu.innerHTML = fiveDays.map(d => {
                const isAct = d.dateStr === cur;
                return `<button type="button" onclick="document.getElementById('mobileSchedDateMenu')?.remove(); window.mobileSchedHighlightMember=''; window.SmartSchedUI?.setActiveDate('${d.dateStr}'); setTimeout(()=>window.scrollMobileScheduleToNow?.(true),80);" class="w-full px-2.5 py-2 rounded-lg text-[12px] font-bold flex items-center justify-between gap-2 text-left ${isAct ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-slate-100'}">
                    <span>${window.esc(d.relLabel.replace(' (當日)', ''))}</span>
                    <span class="font-mono text-[11px] ${isAct ? 'text-indigo-100' : 'text-slate-500'}">${window.esc(d.shortDate)} ${window.esc(d.weekDay.replace('週', ''))}</span>
                </button>`;
            }).join('');
            document.body.appendChild(menu);
            const onDoc = () => { menu.remove(); document.removeEventListener('click', onDoc); };
            setTimeout(() => document.addEventListener('click', onDoc), 0);
        };

        window.scrollMobileScheduleToNow = (instant = false) => {
            const area = document.getElementById('scheduleGridScrollArea');
            if (!area) return;
            const nowTh = area.querySelector('thead th.now-glowing-header') || area.querySelector('.now-glowing-slot');
            if (!nowTh) return;
            const areaRect = area.getBoundingClientRect();
            const thRect = nowTh.getBoundingClientRect();
            const stickyW = (area.querySelector('thead th:first-child')?.getBoundingClientRect().width) || 64;
            const targetLeft = area.scrollLeft + (thRect.left - areaRect.left) - stickyW - 12;
            area.scrollTo({ left: Math.max(0, targetLeft), behavior: instant ? 'auto' : 'smooth' });
        };

        window.mobileSchedPanelCollapsed = !!window.mobileSchedPanelCollapsed;

        window.toggleMobileSchedPanelCollapse = () => {
            window.mobileSchedPanelCollapsed = !window.mobileSchedPanelCollapsed;
            window.refreshMobileBottomBar?.();
            window.refreshMobileMemberInfoBar?.();
        };

        window.applyMobileSchedHighlightDom = (scrollToMemberRow = false) => {
            const area = document.getElementById('scheduleGridScrollArea');
            const name = window.isMobileSchedViewMode() ? (window.mobileSchedHighlightMember || '') : '';
            if (area) {
                area.classList.toggle('is-mobile-highlighting', !!name);
                area.querySelectorAll('.is-mobile-hl-match').forEach(el => el.classList.remove('is-mobile-hl-match'));
                if (name) {
                    area.querySelectorAll('.sub-line-item[data-empty="0"]').forEach(el => {
                        if ((el.dataset.name || '').trim() === name) el.classList.add('is-mobile-hl-match');
                    });
                    area.querySelectorAll('td[data-excel-cell="1"]').forEach(el => {
                        if ((el.dataset.cellCanon || '').trim() === name) el.classList.add('is-mobile-hl-match');
                    });
                }
            }
            window.refreshMobileBottomBar?.();
            window.refreshMobileMemberInfoBar?.();
            if (scrollToMemberRow && name && !window.mobileSchedPanelCollapsed) {
                const bar = document.getElementById('schedMobileBottomBar');
                const targetRow = bar ? Array.from(bar.querySelectorAll('[data-mobile-member-row]')).find(r => r.dataset.mobileMemberRow === name) : null;
                if (targetRow) {
                    targetRow.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
            }
        };

        window.toggleMobileSchedHighlight = (rawName) => {
            const canon = rawName ? (window.resolveMemberIdentity ? window.resolveMemberIdentity(rawName) : rawName) : '';
            if (!canon) {
                window.mobileSchedHighlightMember = '';
            } else {
                window.mobileSchedHighlightMember = (window.mobileSchedHighlightMember === canon) ? '' : canon;
            }
            window.applyMobileSchedHighlightDom(true);
        };

        window.refreshMobileMemberInfoBar = () => {
            const bar = document.getElementById('schedMobileMemberInfoBar');
            if (!bar) return;
            const name = (window.isMobileSchedViewMode() && window.mobileSchedPanelCollapsed)
                ? (window.mobileSchedHighlightMember || '')
                : '';
            if (!name) {
                bar.classList.add('hidden');
                bar.classList.remove('flex');
                return;
            }
            const isClean = window.currentMapRole === 'clean';
            const dStr = window.SmartSchedUI?.getActiveDateStr?.() || getNowInputStrs().date;
            const sw = window.getMemberShiftWindowOnDate ? window.getMemberShiftWindowOnDate(name, dStr, isClean) : { isOff: false, label: '' };
            const prof = window.getMemberProfile ? window.getMemberProfile(name) : {};
            const empId = (prof?.id || '').trim();
            const hasUniqueId = !!empId && empId.toUpperCase() !== name.trim().toUpperCase();
            const safeName = window.jsAttr ? window.jsAttr(name) : name;
            const restSlots = [];
            if (window.SmartSched?.buildDayStateMatrix) {
                const matrix = window.SmartSched.buildDayStateMatrix(dStr, isClean);
                const row = matrix.memberSlots.get(name) || [];
                let curR = null;
                matrix.slots.forEach((sl, i) => {
                    if ((row[i] || []).includes('pt_7')) {
                        if (curR && curR.eIdx === i - 1) { curR.eIdx = i; curR.end = sl.end; }
                        else { if (curR) restSlots.push(curR); curR = { start: sl.start, end: sl.end, eIdx: i }; }
                    } else if (curR) { restSlots.push(curR); curR = null; }
                });
                if (curR) restSlots.push(curR);
            }
            const coffeeSvg = '<svg class="w-3 h-3 inline-block text-emerald-700 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/></svg>';
            const restText = restSlots.length
                ? `<span class="inline-flex items-center gap-0.5 text-[10.5px] font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md">${coffeeSvg}${restSlots.map(r => `${r.start}-${r.end}`).join('、')}</span>`
                : '<span class="text-[10.5px] font-bold text-slate-400">未排休息</span>';
            bar.className = 'sm:hidden shrink-0 z-40 bg-white border-t border-indigo-200 shadow-[0_-4px_14px_rgba(15,23,42,0.12)] px-2.5 py-1.5 flex items-center justify-between gap-2';
            bar.innerHTML = `
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="text-[12.5px] font-black text-indigo-900 truncate">${window.esc(name)}</span>
                        ${hasUniqueId ? `<span class="text-[10px] font-mono font-bold text-slate-500">${window.esc(empId)}</span>` : ''}
                        <span class="text-[10.5px] font-mono font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded-md">${window.esc(sw.label || (sw.isOff ? '例休' : '班次未設'))}</span>
                        ${restText}
                    </div>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                    <button type="button" onclick="window.openMemberProfilePopup('${safeName}', '成員資料')" class="px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-black active:scale-95">資料</button>
                    <button type="button" onclick="window.toggleMobileSchedHighlight('')" class="px-2 py-1 rounded-lg bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-black active:scale-95">清除</button>
                </div>`;
        };

        window.setMobileSchedRosterFilter = (f) => {
            window.mobileSchedRosterFilter = f || 'all';
            window.refreshMobileBottomBar?.();
        };

        window.refreshMobileBottomBar = () => {
            const bar = document.getElementById('schedMobileBottomBar');
            if (!bar) return;
            const shellRoot = document.getElementById('schedShellRoot');
            const isMobile = window.isMobileSchedViewport ? window.isMobileSchedViewport() : false;
            const isCards = (window.scheduleViewLayout || 'station') === 'station' && window.SmartSchedUI?.subView === 'cards';
            if (!isMobile || isCards || !window.SmartSchedUI?.buildMobileMemberPanelHtml) {
                bar.classList.add('hidden');
                bar.classList.remove('flex');
                if (shellRoot) shellRoot.classList.add('is-mobile-panel-collapsed');
                return;
            }
            const isCollapsed = !!window.mobileSchedPanelCollapsed;
            if (shellRoot) shellRoot.classList.toggle('is-mobile-panel-collapsed', isCollapsed);

            const nextPanelHtml = window.SmartSchedUI.buildMobileMemberPanelHtml();
            bar.className = 'sm:hidden z-40 bg-[#faf8f4] border-t-2 border-[#d5cfc2] shadow-[0_-4px_16px_rgba(15,23,42,0.10)] flex flex-col overflow-hidden';
            if (bar._renderSig !== nextPanelHtml) {
                const prevScrollEl = bar.querySelector('[data-mobile-panel-scroll="1"]');
                const prevTop = prevScrollEl ? prevScrollEl.scrollTop : 0;
                bar._renderSig = nextPanelHtml;
                bar.innerHTML = nextPanelHtml;
                const nextScrollEl = bar.querySelector('[data-mobile-panel-scroll="1"]');
                if (nextScrollEl && prevTop > 0) nextScrollEl.scrollTop = prevTop;
            }
        };

        window.toggleMobileSchedMoreMenu = (e) => {
            if (e) e.stopPropagation();
            const existing = document.getElementById('mobileSchedMoreMenu');
            if (existing) { existing.remove(); return; }
            const dStr = window.SmartSchedUI?.getActiveDateStr?.() || getNowInputStrs().date;
            const isClean = window.currentMapRole === 'clean';
            const roleKey = isClean ? 'clean' : 'cs';
            const canEditThisRole = window.canCurrentUserEditScheduleRole(roleKey);
            const canEditMembers = !!(window.isAdminUnlocked?.() || window.canCurrentUserEditMembers?.());
            const canViewCs = window.canCurrentUserViewScheduleRole('cs');
            const isIdMode = window.nonLocalDisplayMode === 'id';
            const isStation = (window.scheduleViewLayout || 'station') === 'station';
            const isCards = isStation && window.SmartSchedUI?.subView === 'cards';
            const isSingle = window.SmartSchedUI?.classicSingleDayMode !== false;
            const menu = document.createElement('div');
            menu.id = 'mobileSchedMoreMenu';
            menu.className = 'fixed top-12 right-2 z-[10070] bg-white rounded-2xl shadow-2xl border border-slate-200 p-2 min-w-[216px] max-h-[82vh] overflow-y-auto space-y-1 select-none';
            menu.onclick = (ev) => ev.stopPropagation();
            const close = "document.getElementById('mobileSchedMoreMenu')?.remove();";
            menu.innerHTML = `
                <button type="button" onclick="${close} window.scrollMobileScheduleToNow();" class="w-full px-3 py-2 rounded-xl text-[12px] font-black text-sky-700 bg-sky-50 hover:bg-sky-100 text-left flex items-center justify-between">
                    <span>跳回現在時段</span><span class="text-[10px] font-mono text-sky-500">定位</span>
                </button>
                <div class="border-t border-slate-100 pt-1 grid grid-cols-2 gap-1">
                    <button type="button" onclick="${close} window.SmartSchedUI.subView='matrix'; window._mobileAllowSplit=false; window.setScheduleViewLayout('station');" class="px-2 py-1.5 rounded-lg text-[11px] font-black border ${isStation && !isCards ? 'bg-indigo-600 text-white border-indigo-700' : 'bg-slate-50 text-slate-700 border-slate-200'}">崗位表</button>
                    <button type="button" onclick="${close} window._mobileAllowSplit=false; window.setScheduleViewLayout('excel');" class="px-2 py-1.5 rounded-lg text-[11px] font-black border ${window.scheduleViewLayout === 'excel' ? 'bg-indigo-600 text-white border-indigo-700' : 'bg-slate-50 text-slate-700 border-slate-200'}">總表</button>
                    <button type="button" onclick="${close} window.SmartSchedUI.subView='cards'; window.setScheduleViewLayout('station');" class="px-2 py-1.5 rounded-lg text-[11px] font-black border ${isCards ? 'bg-indigo-600 text-white border-indigo-700' : 'bg-slate-50 text-slate-700 border-slate-200'}">卡片工作台</button>
                    <button type="button" onclick="${close} window.SmartSchedUI.toggleClassicSingleDayMode(${!isSingle});" class="px-2 py-1.5 rounded-lg text-[11px] font-black border bg-slate-50 text-slate-700 border-slate-200">${isSingle ? '看全部5日' : '只看單日'}</button>
                </div>
                <div class="border-t border-slate-100 pt-1 space-y-0.5">
                    ${canEditThisRole ? `<button type="button" onclick="${close} window.saveGridSchedule();" class="w-full px-3 py-2 rounded-lg text-[12px] font-black text-emerald-700 hover:bg-emerald-50 text-left">儲存排班</button>` : ''}
                    ${canEditThisRole ? `<button type="button" onclick="${close} window.SmartSched?.runLearnedAutoAssign('${dStr}');" class="w-full px-3 py-2 rounded-lg text-[12px] font-bold text-indigo-700 hover:bg-indigo-50 text-left">AI 學習排班</button>` : ''}
                    <button type="button" onclick="event.stopPropagation(); ${close} window.toggleDayCardActionMenu('${dStr}', null);" class="w-full px-3 py-2 rounded-lg text-[12px] font-bold text-slate-700 hover:bg-slate-100 text-left">排班工具／匯出</button>
                    ${canEditMembers ? `<button type="button" onclick="${close} window.openMemberRosterModal();" class="w-full px-3 py-2 rounded-lg text-[12px] font-bold text-slate-700 hover:bg-slate-100 text-left">管理成員名單</button>` : ''}
                </div>
                <div class="border-t border-slate-100 pt-1 space-y-0.5">
                    ${(!isClean && canViewCs) ? `<button type="button" onclick="${close} window.openCsWeeklyRosterModal();" class="w-full px-3 py-2 rounded-lg text-[12px] font-bold text-slate-700 hover:bg-slate-100 text-left">7日班次更表</button>` : ''}
                    ${canEditMembers ? `<button type="button" onclick="${close} window.SchedLearning.openModal();" class="w-full px-3 py-2 rounded-lg text-[12px] font-bold text-indigo-700 hover:bg-indigo-50 text-left">數據學習洞察中心</button>` : ''}
                    ${canEditMembers ? `<button type="button" onclick="${close} window.openPositionPriorityModal();" class="w-full px-3 py-2 rounded-lg text-[12px] font-bold text-slate-700 hover:bg-slate-100 text-left">優先度看板</button>` : ''}
                    <button type="button" onclick="${close} window.toggleNonLocalDisplayMode();" class="w-full px-3 py-2 rounded-lg text-[12px] font-bold text-slate-700 hover:bg-slate-100 flex items-center justify-between gap-2 text-left">
                        <span>外地人顯示編號</span>
                        <span class="w-7 h-4 rounded-full p-0.5 transition-colors flex items-center ${isIdMode ? 'bg-indigo-600 justify-end' : 'bg-slate-300 justify-start'}">
                            <span class="w-3 h-3 rounded-full bg-white shadow-2xs block"></span>
                        </span>
                    </button>
                </div>`;
            document.body.appendChild(menu);
            const onDoc = () => { menu.remove(); document.removeEventListener('click', onDoc); };
            setTimeout(() => document.addEventListener('click', onDoc), 0);
        };

window.openScheduleManager = () => {
            if (!window.canCurrentUserViewScheduleRole('clean') && !window.canCurrentUserViewScheduleRole('cs')) {
                window.showToast?.('🔒 此功能未開放權限', true);
                return;
            }
            if (window.currentMapRole !== 'clean' && !window.canCurrentUserViewScheduleRole('cs')) {
                if (typeof window.toggleMapRoleMode === 'function') {
                    window.toggleMapRoleMode('clean');
                } else {
                    window.currentMapRole = 'clean';
                }
            }
            window.flushDeferredSync?.();
            if (window.isMobileSchedViewport()) {
                window.mobileSchedMode = 'view';
                window.mobileSchedHighlightMember = '';
                window._mobileAllowSplit = false;
                if (typeof activeGridMember !== 'undefined') activeGridMember = null;
                window.excelRestBrushActive = false;
            }
            try {
                window.renderScheduleManager();
            } catch (err) {
                console.error("排班表渲染出錯：", err);
                window.showToast("⚠️ 排班資料載入異常，已重設顯示", true);
            }
            const modal = $('scheduleManageModal');
            if (modal) {
                modal.classList.remove('hidden');
                modal.classList.add('flex');
            }
            window.updateSchedLiveSyncBadge?.('synced');
            setTimeout(() => {
                if (window.isMobileSchedViewport()) {
                    window.applyMobileSchedZoom?.(window.mobileSchedZoom, false);
                    window.scrollMobileScheduleToNow?.(true);
                    return;
                }
                const todayStr = getNowInputStrs().date;
                const todayCard = document.getElementById(`sched-day-card-${todayStr}`);
                if (todayCard) {
                    todayCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
            }, 80);
        };

        // === 成員排班：多台電腦逐格即時協作同步（防互相覆蓋 + 遠端點擊亮起提示） ===
        window._schedPendingCellOps = window._schedPendingCellOps || { cs: new Map(), clean: new Map() };
        window._schedInFlightCellOps = window._schedInFlightCellOps || { cs: new Map(), clean: new Map() };
        window._schedCellSyncTimers = window._schedCellSyncTimers || { cs: null, clean: null };
        window._schedCellSyncInFlight = window._schedCellSyncInFlight || { cs: false, clean: false };
        window._schedCellSyncNeedReflush = window._schedCellSyncNeedReflush || { cs: false, clean: false };
        window._lastAppliedRemoteEditTs = window._lastAppliedRemoteEditTs || 0;

        window.updateSchedLiveSyncBadge = (state = 'synced', detail = '') => {
            const el = document.getElementById('schedLiveSyncBadge');
            if (!el) return;
            const prevState = el.dataset.syncState || '';
            const prevDetail = el.dataset.syncDetail || '';
            if (prevState === state && prevDetail === detail) return;
            el.dataset.syncState = state;
            el.dataset.syncDetail = detail;
            clearTimeout(window._schedLiveBadgeResetTimer);
            if (state === 'syncing') {
                el.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border bg-amber-50 text-amber-700 border-amber-200 whitespace-nowrap shrink-0';
                el.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span><span>同步中…</span>';
            } else if (state === 'remote') {
                el.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border bg-sky-50 text-sky-700 border-sky-300 whitespace-nowrap shrink-0';
                el.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-sky-500"></span><span>${window.esc(detail || '對方剛更新')}</span>`;
                window._schedLiveBadgeResetTimer = setTimeout(() => window.updateSchedLiveSyncBadge('synced'), 3200);
            } else if (state === 'offline') {
                el.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border bg-rose-50 text-rose-600 border-rose-200 whitespace-nowrap shrink-0';
                el.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-rose-500"></span><span>待同步</span>';
            } else {
                el.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border bg-emerald-50 text-emerald-700 border-emerald-200 whitespace-nowrap shrink-0';
                el.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span><span>即時協作</span>';
            }
        };

        window.queueScheduleCellSync = (dateStr, locId, start, end, rawVal = '', forceRoleKey = null) => {
            if (!dateStr || !locId || !start || !end) return;
            const roleKey = forceRoleKey || (window.currentMapRole === 'clean' ? 'clean' : 'cs');
            if (!window.canCurrentUserEditScheduleRole(roleKey)) return;
            const cellKey = `${dateStr}_${locId}_${start}_${end}`;
            const names = window.splitMemberNamesSafe ? window.splitMemberNamesSafe(rawVal || '') : String(rawVal || '').split('\n').map(s => s.trim()).filter(Boolean);
            window._schedPendingCellOps[roleKey].set(cellKey, {
                dateStr,
                locId,
                start,
                end,
                names,
                rawVal: names.join('\n'),
                ts: Date.now()
            });
            window.updateSchedLiveSyncBadge('syncing');
            clearTimeout(window._schedCellSyncTimers[roleKey]);
            // 若正在滑鼠拖曳塗抹中，等放開滑鼠再整批一次送出
            if (window._schedPaintState?.isPainting) return;
            window._schedCellSyncTimers[roleKey] = setTimeout(() => {
                window._schedCellSyncTimers[roleKey] = null;
                window.flushScheduleCellSync(roleKey);
            }, 400);
        };

        window.flushScheduleCellSync = async (targetRoleKey = null) => {
            const roleKey = targetRoleKey || (window.currentMapRole === 'clean' ? 'clean' : 'cs');
            if (!window.canCurrentUserEditScheduleRole(roleKey)) {
                window._schedPendingCellOps?.[roleKey]?.clear?.();
                return false;
            }
            const isClean = roleKey === 'clean';
            if (window._schedCellSyncTimers[roleKey]) {
                clearTimeout(window._schedCellSyncTimers[roleKey]);
                window._schedCellSyncTimers[roleKey] = null;
            }
            const opsMap = window._schedPendingCellOps[roleKey];
            if (!opsMap || opsMap.size === 0) return true;

            if (window._schedCellSyncInFlight[roleKey]) {
                window._schedCellSyncNeedReflush[roleKey] = true;
                return false;
            }

            window._schedCellSyncInFlight[roleKey] = true;
            const inFlightMap = window._schedInFlightCellOps[roleKey];
            const snapshotEntries = Array.from(opsMap.entries());
            const patches = snapshotEntries.map(([, v]) => v);
            snapshotEntries.forEach(([k, v]) => {
                opsMap.delete(k);
                inFlightMap.set(k, v);
            });
            window.updateSchedLiveSyncBadge('syncing');

            let ok = false;
            try {
                if (typeof window.commitScheduleCellPatches === 'function') {
                    const res = await window.commitScheduleCellPatches(isClean, patches);
                    ok = !!(res && res.ok);
                }
            } catch (err) {
                console.warn('[SchedCollab] 逐格同步異常：', err);
                ok = false;
            } finally {
                snapshotEntries.forEach(([k]) => inFlightMap.delete(k));
                window._schedCellSyncInFlight[roleKey] = false;
            }

            if (!ok) {
                snapshotEntries.forEach(([k, v]) => {
                    if (!opsMap.has(k)) opsMap.set(k, v);
                });
                window._hasUnsavedGridEdits = true;
                window.updateSchedLiveSyncBadge('offline');
                return false;
            }

            if (opsMap.size > 0 || window._schedCellSyncNeedReflush[roleKey]) {
                window._schedCellSyncNeedReflush[roleKey] = false;
                if (opsMap.size > 0) {
                    setTimeout(() => window.flushScheduleCellSync(roleKey), 60);
                    return true;
                }
            }

            window._hasUnsavedGridEdits = false;
            window.updateSchedLiveSyncBadge('synced');
            return true;
        };

        window.highlightRemoteScheduleCells = (cellKeys = [], actor = '') => {
            if (!Array.isArray(cellKeys) || !cellKeys.length) return;
            const parsed = cellKeys.map(k => {
                const m = String(k || '').match(/^(\d{4}-\d{2}-\d{2})_(.+)_(\d{2}:\d{2})_(\d{2}:\d{2})$/);
                return m ? { dateStr: m[1], locId: m[2], start: m[3], end: m[4] } : null;
            }).filter(Boolean);
            if (!parsed.length) return;

            const targets = new Set();
            parsed.forEach(({ dateStr, locId, start, end }) => {
                const exactSel = `td[data-date="${dateStr}"][data-loc="${locId}"][data-start="${start}"][data-end="${end}"], .grid-input-display[data-date="${dateStr}"][data-loc="${locId}"][data-start="${start}"][data-end="${end}"]`;
                document.querySelectorAll(exactSel).forEach(el => targets.add(el));
                const hourStart = `${start.slice(0, 2)}:00`;
                const hourSel = `td[data-date="${dateStr}"][data-loc="${locId}"][data-start="${hourStart}"]`;
                document.querySelectorAll(hourSel).forEach(el => targets.add(el));
                const excelSel = `[data-excel-cell][data-date="${dateStr}"][data-start="${start}"][data-end="${end}"], [data-excel-cell][data-date="${dateStr}"][data-start="${hourStart}"]`;
                document.querySelectorAll(excelSel).forEach(el => targets.add(el));
            });

            targets.forEach(el => el.classList.remove('sched-remote-flash'));
            if (targets.size > 0) {
                const targetArr = Array.from(targets);
                requestAnimationFrame(() => {
                    targetArr.forEach(el => el.classList.add('sched-remote-flash'));
                    setTimeout(() => {
                        targetArr.forEach(el => el.classList.remove('sched-remote-flash'));
                    }, 2400);
                });
            }

            const who = actor ? `${actor}剛更新` : '對方剛更新';
            window.updateSchedLiveSyncBadge('remote', `${who} ${parsed.length} 格`);
        };

        const _tryPatchRemoteCellsInPlace = (isClean, cellKeys = []) => {
            if (!isClean && !window.canCurrentUserViewScheduleRole('cs')) return false;
            if (!Array.isArray(cellKeys) || !cellKeys.length) return false;
            const layout = window.scheduleViewLayout || 'station';
            if (layout === 'station' && window.SmartSchedUI?.subView === 'cards') return false;
            if (layout === 'excel') return false;

            const multiStore = isClean ? (cleanMultiDaySchedules || {}) : (csMultiDaySchedules || {});
            const roleKey = isClean ? 'clean' : 'cs';
            const pendingMap = window._schedPendingCellOps[roleKey];
            const inFlightMap = window._schedInFlightCellOps[roleKey];
            const toM = (t) => {
                const m = String(t || '').match(/^(\d{1,2}):(\d{1,2})$/);
                return m ? (parseInt(m[1], 10) * 60 + parseInt(m[2], 10)) : -1;
            };

            const parsed = cellKeys.map(k => {
                const m = String(k || '').match(/^(\d{4}-\d{2}-\d{2})_(.+)_(\d{2}:\d{2})_(\d{2}:\d{2})$/);
                return m ? { key: k, dateStr: m[1], locId: m[2], start: m[3], end: m[4] } : null;
            }).filter(Boolean);
            if (!parsed.length) return false;

            const matchedPairs = [];
            for (const item of parsed) {
                const sel = `.grid-input-display[data-date="${item.dateStr}"][data-loc="${item.locId}"][data-start="${item.start}"][data-end="${item.end}"]`;
                let displayDiv = document.querySelector(sel);
                if (!displayDiv) {
                    const td = document.querySelector(`td[data-date="${item.dateStr}"][data-loc="${item.locId}"][data-start="${item.start}"][data-end="${item.end}"]`);
                    const disps = td ? td.querySelectorAll('.grid-input-display') : [];
                    if (disps.length === 1) displayDiv = disps[0];
                }
                if (!displayDiv) return false;
                matchedPairs.push({ item, displayDiv });
            }

            const touchedDates = new Set();
            const touchedTracks = new Set();
            window._tempGridValues = window._tempGridValues || {};

            matchedPairs.forEach(({ item, displayDiv }) => {
                const { key, dateStr, locId, start, end } = item;
                touchedDates.add(dateStr);
                touchedTracks.add(`${dateStr}||${locId}`);

                let joinedVal = '';
                if (pendingMap && pendingMap.has(key)) {
                    joinedVal = pendingMap.get(key).rawVal;
                } else if (inFlightMap && inFlightMap.has(key)) {
                    joinedVal = inFlightMap.get(key).rawVal;
                } else {
                    const pS = toM(start);
                    let pE = toM(end);
                    if (pE <= pS) pE += 1440;
                    const dayArr = Array.isArray(multiStore[dateStr]) ? multiStore[dateStr] : [];
                    const names = [];
                    dayArr.forEach(s => {
                        if (!s || s.locationId !== locId || !s.name) return;
                        const sS = toM(s.start);
                        let sE = toM(s.end);
                        if (sE <= sS) sE += 1440;
                        if (sS < pE && sE > pS && !names.includes(s.name)) {
                            names.push(s.name);
                        }
                    });
                    joinedVal = names.join('\n');
                }

                window._tempGridValues[key] = joinedVal;
                const minRows = window.getLocMinRows ? window.getLocMinRows(locId) : 1;
                const lineList = joinedVal ? joinedVal.split('\n').filter(Boolean) : [];
                const needRows = Math.max(minRows, lineList.length);
                displayDiv.innerHTML = window.renderCellLinesHtml(joinedVal, locId, dateStr, start, end, needRows);

                if (isClean) {
                    const hostCell = displayDiv.closest('td[data-loc][data-date]');
                    if (hostCell) {
                        const reqMin = (locId === 'pt_4') ? 2 : ((locId === 'pt_6' || locId === 'pt_7') ? 0 : 1);
                        if (lineList.length < reqMin) {
                            hostCell.classList.add('border-2', 'border-red-300/90', 'bg-red-50/30');
                            hostCell.classList.remove('bg-white');
                        } else {
                            hostCell.classList.remove('border-2', 'border-red-300/90', 'bg-red-50/30');
                            hostCell.classList.add('bg-white');
                        }
                    }
                }
            });

            touchedTracks.forEach(tk => {
                const [dStr, locId] = tk.split('||');
                window.syncLocTrackRows?.(dStr, locId);
            });
            touchedDates.forEach(dStr => {
                window.refreshRightExcelStationPane?.(dStr);
            });
            window.SmartSchedUI?.scheduleBannerRefresh?.();
            return true;
        };

        window.applyRemoteScheduleUpdate = (isClean, lastCellEdit = null) => {
            const roleKey = isClean ? 'clean' : 'cs';
            if (!window.canCurrentUserViewScheduleRole(roleKey)) return;
            const isSelfEcho = !!(lastCellEdit && lastCellEdit.clientId && lastCellEdit.clientId === window._schedCollabClientId);
            const pendingMap = window._schedPendingCellOps[roleKey];
            const inFlightMap = window._schedInFlightCellOps[roleKey];
            const hasLocalOverlay = (pendingMap && pendingMap.size > 0) || (inFlightMap && inFlightMap.size > 0);

            if (isSelfEcho) {
                return;
            }

            // 優先原地只更新變動的那幾格，完全不重繪整張表格、不重啟按鈕動畫
            const patchedInPlace = (lastCellEdit && Array.isArray(lastCellEdit.cells) && lastCellEdit.cells.length > 0)
                ? _tryPatchRemoteCellsInPlace(isClean, lastCellEdit.cells)
                : false;

            if (!patchedInPlace) {
                window._tempGridValues = {};
                window._seededTempDates = {};
                if (hasLocalOverlay) {
                    const touchedDates = new Set();
                    if (inFlightMap) inFlightMap.forEach(op => touchedDates.add(op.dateStr));
                    if (pendingMap) pendingMap.forEach(op => touchedDates.add(op.dateStr));
                    touchedDates.forEach(dStr => window.ensureDateSeededInTempGrid?.(dStr));
                    if (inFlightMap) inFlightMap.forEach((op, cellKey) => { window._tempGridValues[cellKey] = op.rawVal; });
                    if (pendingMap) pendingMap.forEach((op, cellKey) => { window._tempGridValues[cellKey] = op.rawVal; });
                } else {
                    window._tempGridValues = null;
                    window._hasUnsavedGridEdits = false;
                }
                window.renderScheduleManager(true);
            }

            if (lastCellEdit && lastCellEdit.ts && lastCellEdit.ts > (window._lastAppliedRemoteEditTs || 0)) {
                window._lastAppliedRemoteEditTs = lastCellEdit.ts;
                requestAnimationFrame(() => {
                    window.highlightRemoteScheduleCells(lastCellEdit.cells || [], lastCellEdit.actor || '');
                });
            }
        };

        if (!window._schedLiveFlushBound) {
            window._schedLiveFlushBound = true;
            const _flushAfterPaintUp = () => {
                ['cs', 'clean'].forEach(rk => {
                    if (window._schedPendingCellOps?.[rk]?.size > 0 && !window._schedCellSyncTimers?.[rk]) {
                        window._schedCellSyncTimers[rk] = setTimeout(() => {
                            window._schedCellSyncTimers[rk] = null;
                            window.flushScheduleCellSync(rk);
                        }, 180);
                    }
                });
            };
            window.addEventListener('mouseup', _flushAfterPaintUp);
            window.addEventListener('touchend', _flushAfterPaintUp);
            window.addEventListener('pagehide', () => {
                window.flushScheduleCellSync?.('cs');
                window.flushScheduleCellSync?.('clean');
            });
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'hidden') {
                    window.flushScheduleCellSync?.('cs');
                    window.flushScheduleCellSync?.('clean');
                }
            });
        }
        

        window.removeTeamMember = (idx, skipConfirm = false) => {
            const isClean = window.currentMapRole === 'clean';
            if (!window.requireScheduleRoleAccess(isClean ? 'clean' : 'cs', 'edit')) return;
            if (!_requireScheduleAdmin('管理員驗證（移除成員）', () => window.removeTeamMember(idx, false))) return;
            const removedName = teamMembers[idx];
            if (!removedName) return;

            const executeRemove = async () => {
                const removedId = (memberProfilesStore[removedName]?.id || '').trim().toUpperCase();
                teamMembers.splice(idx, 1);

                const roleKey = isClean ? 'clean' : 'cs';
                if (window.activeDutyMembersFilter && Array.isArray(window.activeDutyMembersFilter[roleKey])) {
                    window.activeDutyMembersFilter[roleKey] = window.activeDutyMembersFilter[roleKey].filter(m => m !== removedName && m !== removedId);
                    safeSetLocal('work_cache_duty_filter', window.activeDutyMembersFilter);
                    syncConfig('duty_filter', { filter: window.activeDutyMembersFilter });
                }

                if (isClean) {
                    cleanMembersStore = [...teamMembers];
                    safeSetLocal('work_cache_clean_members', cleanMembersStore);
                    syncConfig('clean_team_members', { members: cleanMembersStore });
                } else {
                    csMembersStore = [...teamMembers];
                    safeSetLocal('work_cache_team_members', csMembersStore);
                    syncConfig('team_members', { members: csMembersStore });
                }

                const otherStore = isClean ? csMembersStore : cleanMembersStore;
                if (!otherStore.includes(removedName)) {
                    delete memberProfilesStore[removedName];
                    if (window._cloudAvatarsMap) delete window._cloudAvatarsMap[removedName];
                    idbDel(`avatar_${removedName}`).catch(() => {});
                    safeSetLocal('work_cache_member_profiles', memberProfilesStore);
                    const slimProfiles = window.shrinkDataForLocalStorage('work_cache_member_profiles', memberProfilesStore);
                    syncConfig('member_profiles', { profiles: slimProfiles });
                    const delTs = Date.now();
                    try { localStorage.setItem('work_cache_avatars_ts', String(delTs)); } catch (e) {}
                    if (currentUser && db && navigator.onLine && typeof deleteField === 'function') {
                        setDoc(cfgDoc('member_avatars'), { avatars: { [removedName]: deleteField() }, updatedAt: delTs }, { merge: true })
                            .then(() => syncConfig('member_avatars_meta', { updatedAt: delTs }, true))
                            .catch(err => console.warn('移除雲端成員頭像失敗:', err));
                    }
                }

                if (!csMembersStore.includes(removedName)) {
                    if (typeof window.getWecomNotifyConfig === 'function' && typeof window.saveWecomNotifyConfig === 'function') {
                        const wc = window.getWecomNotifyConfig();
                        if (wc?.userIds && Object.prototype.hasOwnProperty.call(wc.userIds, removedName)) {
                            const nextUserIds = { ...wc.userIds };
                            delete nextUserIds[removedName];
                            window.saveWecomNotifyConfig({ ...wc, userIds: nextUserIds });
                        }
                    }
                    if (typeof window.getUserAccessConfig === 'function' && typeof window.saveUserAccessConfig === 'function') {
                        const uCfg = window.getUserAccessConfig();
                        if (uCfg?.users && Object.prototype.hasOwnProperty.call(uCfg.users, removedName)) {
                            const nextUsersMap = {};
                            Object.keys(uCfg.users).forEach(k => {
                                if (k !== removedName && uCfg.users[k]) {
                                    nextUsersMap[k] = uCfg.users[k];
                                }
                            });
                            window.saveUserAccessConfig(nextUsersMap).catch(() => {});
                        }
                    }
                }

                if (activeGridMember === removedName) {
                    activeGridMember = null;
                }

                window.syncActiveTodaySchedule();
                window.writeGalleryLog?.('移除團隊成員', `${isClean ? '清潔' : '客服'}：${removedName}`);

                document.querySelectorAll('.member-dynamic-marker').forEach(el => el.remove());
                window.updateMapSimulation();
                window.renderScheduleManager(true);
                window.showToast(`已自名單移除 ${removedName}`);
            };

            window.showConfirm('移除成員', `確定要將「${removedName}」從${isClean ? '清潔' : '客服'}成員名單中移除嗎？\n（該員過往的歷史排班紀錄將被完整保留）`, executeRemove);
        };
window.selectGridMember = (name) => {
            window.excelRestBrushActive = false;
            document.querySelectorAll('.excel-rest-brush-btn').forEach(b => {
                b.className = 'excel-rest-brush-btn px-2 py-0.5 rounded-md text-[10px] font-black border transition-all inline-flex items-center gap-1 active:scale-95 bg-[#cbead6] text-[#14532d] border-[#82c59a] hover:bg-[#b5dfc4]';
            });
            activeGridMember = (activeGridMember === name) ? null : name;

            document.querySelectorAll('.member-btn-container').forEach(c => {
                const cName = c.dataset.name, sel = cName === activeGridMember, isEraser = cName === 'ERASER', isSplitter = cName === 'SPLITTER';
                const div = c.querySelector('[data-drawer-card-box="1"]') || c.querySelector('div');
                if (!div) return;
                if (isSplitter) {
                    div.className = `w-full px-2 py-1 text-[10.5px] font-bold rounded-lg border transition-all flex items-center justify-center ${sel ? 'bg-indigo-600 text-white border-indigo-700 shadow-md' : 'bg-[#faf8f3] text-indigo-600 border-indigo-200 hover:border-indigo-400 shadow-2xs'}`;
                } else if (isEraser) {
                    div.className = `w-full px-2 py-1 text-[10.5px] font-bold rounded-lg border transition-all flex items-center justify-center gap-1 ${sel ? 'bg-pink-500 text-white border-pink-600 shadow-md' : 'bg-[#faf8f3] text-pink-600 border-pink-200 hover:border-pink-400 shadow-2xs'}`;
                } else {
                    const col = window.getMemberColorClass(cName);
                    const isDetail = c.dataset.detailMode === '1';
                    const isOff = c.dataset.off === '1';
                    if (isDetail) {
                        const isMale = c.dataset.gender === '男';
                        const genderBg = isMale ? 'bg-sky-50/95 hover:bg-sky-100/90' : 'bg-rose-50/95 hover:bg-rose-100/90';
                        div.className = `relative w-full pl-2 pr-1.5 py-[2px] transition-colors flex items-center gap-1.5 ${isOff ? 'bg-slate-50/90 opacity-55' : (sel ? 'bg-indigo-100/95 ring-2 ring-inset ring-indigo-500' : genderBg)}`;
                    } else {
                        div.className = `relative w-full pl-2 pr-1.5 py-[2.5px] text-[11px] font-bold transition-colors flex items-center justify-between gap-1 ${sel ? `${col.activeBg} text-white` : `${col.bg} ${col.text} hover:brightness-95`}`;
                        const affPill = div.querySelector('[data-ai-affinity="1"]');
                        if (affPill) {
                            affPill.className = `text-[8px] font-black px-1 py-0 rounded cursor-pointer transition-colors ${sel ? 'bg-white/25 hover:bg-white/35 text-white' : 'bg-indigo-100/80 hover:bg-indigo-200/80 text-indigo-700'} shrink-0 leading-[13px]`;
                        }
                    }
                    c.dataset.paintSelected = sel ? '1' : '0';
                }
            });

            document.querySelectorAll('#scheduleManageList tr').forEach(tr => {
                tr.classList.remove('pref-row-highlight-1', 'pref-row-highlight-2', 'pref-row-highlight-3');
            });

            const isMemberFocus = activeGridMember && activeGridMember !== 'ERASER' && activeGridMember !== 'SPLITTER';
            if (isMemberFocus) {
                const canonical = window.resolveMemberIdentity ? window.resolveMemberIdentity(activeGridMember) : activeGridMember;
                const memberProfile = window.getMemberProfile ? window.getMemberProfile(canonical) : null;
                const prefs = (memberProfile && Array.isArray(memberProfile.prefs)) ? memberProfile.prefs : [];

                prefs.forEach((locId, rankIdx) => {
                    if (!locId || locId === 'pt_7') return;
                    const rank = rankIdx + 1;
                    const highlightClass = `pref-row-highlight-${rank}`;
                    document.querySelectorAll(`#scheduleManageList [data-loc="${locId}"]`).forEach(el => {
                        const tr = el.closest('tr');
                        if (tr && !tr.classList.contains('pref-row-highlight-1') && !tr.classList.contains('pref-row-highlight-2') && !tr.classList.contains('pref-row-highlight-3')) {
                            tr.classList.add(highlightClass);
                        }
                    });
                });
            }

            document.querySelectorAll('.sub-line-item').forEach(el => {
                const canon = el.dataset.name || el.textContent.trim();
                el.draggable = !activeGridMember && !!el.dataset.name;
                if (!canon) return;
                const col = window.getMemberColorClass(canon);
                el.className = el.className.replace(/\bbg-\S+/g, '').replace(/\btext-slate-\S+/g, '');
                if (isMemberFocus) {
                    if (canon === activeGridMember) {
                        el.classList.add(col ? col.bg : 'bg-blue-100', 'text-slate-900');
                        el.classList.remove('bg-white', 'text-slate-400');
                    } else {
                        el.classList.add('bg-white', 'text-slate-400');
                        el.classList.remove('text-slate-900');
                    }
                } else {
                    el.classList.add(col ? col.bg : 'bg-white', 'text-slate-900');
                    el.classList.remove('text-slate-400');
                }
            });

            document.querySelectorAll('.grid-input').forEach(ta => {
                ta.classList.toggle('cursor-pointer', !!activeGridMember);
                ta.classList.toggle('select-none', !!activeGridMember);
            });
        };




                        window.getLocMinRows = (locId) => {
            const isClean = window.currentMapRole === 'clean';
            if (locId === 'pt_4') return isClean ? 3 : 1; // 魚檔預設 3 行
            if (locId === 'pt_6') return isClean ? 4 : 1; // 機動預設 4 行
            if (locId === 'pt_1') return isClean ? 1 : 2;
            return 1;
        };

window.renderCellLinesHtml = (rawText, locId, dateStr = '', start = '', end = '', forceRows = 0) => {
            const minRows = window.getLocMinRows(locId);
            let lines = [];
            if (rawText !== undefined && rawText !== null && rawText !== '') {
                lines = String(rawText).split('\n').map(n => {
                    const clean = n.trim();
                    return clean ? (window.resolveMemberIdentity ? window.resolveMemberIdentity(clean) : clean) : '';
                });
                while (lines.length && !lines[lines.length - 1]) lines.pop();
            }

            const totalRows = Math.max(minRows, lines.length, forceRows || 0);
            while (lines.length < totalRows) {
                lines.push('');
            }

            const isMemberFocus = activeGridMember && activeGridMember !== 'ERASER' && activeGridMember !== 'SPLITTER';

            let html = '';
            for (let i = 0; i < totalRows; i++) {
                const n = lines[i] || '';
                const canon = n ? (window.resolveMemberIdentity ? window.resolveMemberIdentity(n) : n) : '';
                const col = canon ? window.getMemberColorClass(canon) : null;
                const borderCls = i < totalRows - 1 ? 'border-b border-slate-300' : '';
                const dispText = canon ? (window.getScheduleDisplayLabel ? window.getScheduleDisplayLabel(canon) : canon) : '';

                let bgCls = col ? col.bg : 'bg-white hover:bg-blue-50/60';
                let textCls = 'text-slate-900 font-black';

                if (canon && isMemberFocus) {
                    if (canon === activeGridMember) {
                        bgCls = col ? col.bg : 'bg-blue-100';
                        textCls = 'text-slate-900 font-black';
                    } else {
                        bgCls = 'bg-white';
                        textCls = 'text-slate-400 font-normal';
                    }
                }

                let nameSize = 'text-[11.5px] font-black';
                const str = String(dispText || canon).trim();
                if (/^[A-Za-z0-9\-_]+$/.test(str)) {
                    nameSize = 'text-[11px] font-mono font-black tracking-tighter';
                } else if (str.length >= 4) {
                    nameSize = 'text-[10px] font-black tracking-tighter';
                }

                const canDragToken = !activeGridMember && !!canon && !(window.isMobileSchedViewport && window.isMobileSchedViewport());
                html += `<div ${canDragToken ? `draggable="true" data-drag-type="member"` : 'draggable="false"'} data-smart-subline="1" data-empty="${canon ? '0' : '1'}" data-member="${window.escAttr(canon)}" data-from-loc="${locId}" data-name="${window.escAttr(canon)}" data-line-idx="${i}" onclick="window.handleSubLineClick(event, this, '${dateStr}', '${locId}', '${start}', '${end}', ${i})" class="sub-line-item w-full h-[22px] min-h-[22px] flex items-center justify-center ${borderCls} ${bgCls} ${textCls} ${nameSize} leading-none truncate px-0.5 select-none ${canDragToken ? 'cursor-grab' : 'cursor-pointer'} transition-colors active:scale-95 pointer-events-auto">${window.esc(dispText)}</div>`;
            }
            return html;
        };

      window.extractCellText = (containerEl) => {
            if (!containerEl) return '';
            const items = containerEl.querySelectorAll('.sub-line-item');
            if (items.length > 0) {
                const arr = Array.from(items).map(el => el.dataset.previewInjected ? '' : (el.dataset.name || el.textContent || '').trim());
                while (arr.length && !arr[arr.length - 1]) arr.pop();
                return arr.join('\n');
            }
            return (containerEl.textContent || '').trim();
        };

        window.handleSubLineClick = (e, lineEl, dateStr, locId, start, end, lineIdx) => {
            if (e) {
                e.preventDefault();
                e.stopPropagation();
            }

            if (window.isMobileSchedViewMode && window.isMobileSchedViewMode()) {
                const clickedCanon = (lineEl?.dataset?.name || '').trim();
                window.toggleMobileSchedHighlight?.(clickedCanon);
                return;
            }

            if (activeGridMember === 'SPLITTER') {
                window.toggleSplitHour(dateStr, locId, start);
                return;
            }

            if (!window.requireScheduleRoleAccess(null, 'edit')) return;

            if (!activeGridMember) {
                const clickedCanon = (lineEl?.dataset?.name || '').trim();
                const hostCell = lineEl?.closest ? lineEl.closest('[data-matrix-cell="1"]') : null;
                if (clickedCanon && hostCell && window.SmartSchedUI) {
                    const sIdx = Number(hostCell.dataset.slotIdx);
                    const eIdx = Number(hostCell.dataset.slotEndIdx ?? sIdx);
                    if (locId === 'pt_7') {
                        window.SmartSchedUI.openRestPickerPopover(e, dateStr, clickedCanon);
                    } else if (!Number.isNaN(sIdx)) {
                        window.SmartSchedUI.openQuickPopover(e, dateStr, clickedCanon, sIdx, eIdx);
                    }
                    return;
                }
                if (!clickedCanon && hostCell && hostCell.className.includes('border-red-300') && window.SmartSchedUI) {
                    const sIdx = Number(hostCell.dataset.slotIdx);
                    if (!Number.isNaN(sIdx)) {
                        window.SmartSchedUI.openRadarGapPopover(e, dateStr, locId, sIdx);
                        return;
                    }
                }
                window.showToast(window.isMobileSchedViewport?.() ? "👉 請先從底部選取人員或橡皮擦，再點格子！" : "👉 請先從左側「人員」抽屜點選成員（或直接拖曳人員／崗位排班）！", true);
                return;
            }

            const now = Date.now();
            const tapKey = `${dateStr}_${locId}_${start}_${end}_${lineIdx}_${activeGridMember}`;
            if (window._lastSubLineTapKey === tapKey && (now - window._lastSubLineTapTime) < 250) {
                return;
            }
            window._lastSubLineTapTime = now;
            window._lastSubLineTapKey = tapKey;

            const displayDiv = lineEl.closest ? lineEl.closest('.grid-input-display') : null;
            if (!displayDiv) return;

            const hostCell = lineEl.closest ? lineEl.closest('[data-loc][data-date]') : null;
            if (hostCell && hostCell.dataset) {
                dateStr = hostCell.dataset.date || dateStr;
                locId   = hostCell.dataset.loc  || locId;
                start   = hostCell.dataset.start || start;
                end     = hostCell.dataset.end   || end;
            }

            const cellKey = `${dateStr}_${locId}_${start}_${end}`;
            window._tempGridValues = window._tempGridValues || {};
            window.SmartSched?.pushUndoDebounced?.('崗位編輯');

const subItems = Array.from(displayDiv.querySelectorAll('.sub-line-item'));
            const minRows = window.getLocMinRows(locId);
            
            let currentLines = subItems.map(item => {
                const rawName = item.dataset.name !== undefined ? item.dataset.name : item.textContent;
                return (rawName || '').trim();
            });

            while (currentLines.length < minRows) {
                currentLines.push('');
            }

            if (minRows === 1 && currentLines.length === 1) {
                lineIdx = 0;
            }

            while (currentLines.length <= lineIdx) {
                currentLines.push('');
            }

            if (activeGridMember === 'ERASER') {
                if (currentLines[lineIdx]) {
                    const oldName = currentLines[lineIdx];
                    if (window.isProtectedFixedMemberBlocked(oldName)) {
                        window.showToast?.(`🔒 固定保護人員「${oldName}」班次僅限管理員修改`, true);
                        return;
                    }
                    currentLines[lineIdx] = '';
                    window.showToast(`🧹 已清除第 ${lineIdx + 1} 行「${oldName}」`);
                } else {
                    window.showToast(`🧹 此行目前已是空的`);
                }
            } else {
                const targetCanonical = window.resolveMemberIdentity ? window.resolveMemberIdentity(activeGridMember) : activeGridMember;
                if (window.isProtectedFixedMemberBlocked(targetCanonical)) {
                    window.showToast?.(`🔒 固定保護人員「${targetCanonical}」班次僅限管理員修改`, true);
                    return;
                }
                const resolve = (n) => n ? (window.resolveMemberIdentity ? window.resolveMemberIdentity(n) : n) : '';

                const existingIndex = currentLines.findIndex(line => resolve(line) === targetCanonical);

                if (existingIndex !== -1) {
                    currentLines[existingIndex] = '';
                    window.showToast(`➖ 已移除「${targetCanonical}」`);
               } else {
                   const currentInLine = resolve(currentLines[lineIdx]);
                   if (currentInLine) {
                       currentLines.push(targetCanonical);
                   } else {
                       currentLines[lineIdx] = targetCanonical;
                   }

                   window.showToast(`➕ 已指派「${targetCanonical}」`);
               }
            }

            while (currentLines.length > minRows && !currentLines[currentLines.length - 1] && !currentLines[currentLines.length - 2]) {
                currentLines.pop();
            }

            const hasAny = currentLines.some(n => !!n);
            const _outLines = [...currentLines];
            while (_outLines.length && !_outLines[_outLines.length - 1]) _outLines.pop();
            const joinedVal = hasAny ? _outLines.join('\n') : '';
            window._tempGridValues[cellKey] = joinedVal;
            window._hasUnsavedGridEdits = true; // 🌟 標記目前有未儲存的手動修改，保護不被雲端洗掉
            window.queueScheduleCellSync?.(dateStr, locId, start, end, joinedVal);
            const needRows = Math.max(minRows, currentLines.filter(Boolean).length);
            displayDiv.innerHTML = window.renderCellLinesHtml(joinedVal, locId, dateStr, start, end, needRows);

            if (window.currentMapRole === 'clean' && hostCell) {
                let reqMin = (locId === 'pt_4') ? 2 : ((locId === 'pt_6' || locId === 'pt_7') ? 0 : 1);
                const filledCnt = currentLines.filter(Boolean).length;
                if (filledCnt < reqMin) {
                    hostCell.classList.add('border-2', 'border-red-300/90', 'bg-red-50/30');
                    hostCell.classList.remove('bg-white');
                } else {
                    hostCell.classList.remove('border-2', 'border-red-300/90', 'bg-red-50/30');
                    hostCell.classList.add('bg-white');
                }
            }

if (window.syncLocTrackRows) {
                window.syncLocTrackRows(dateStr, locId, needRows);
            }
            if (window.scheduleRightExcelStationPaneRefresh) {
                window.scheduleRightExcelStationPaneRefresh(dateStr);
            } else if (window.refreshRightExcelStationPane) {
                window.refreshRightExcelStationPane(dateStr);
            }
            window.SmartSchedUI?.scheduleBannerRefresh?.();
        };

        window._excelPaneRefreshRafMap = window._excelPaneRefreshRafMap || {};
        window.scheduleRightExcelStationPaneRefresh = (dateStr) => {
            if (!dateStr || typeof window.refreshRightExcelStationPane !== 'function') return;
            if (window._excelPaneRefreshRafMap[dateStr]) return;
            window._excelPaneRefreshRafMap[dateStr] = requestAnimationFrame(() => {
                delete window._excelPaneRefreshRafMap[dateStr];
                window.refreshRightExcelStationPane(dateStr);
            });
        };

        window.syncLocTrackRows = (dateStr, locId) => {
            const minRows = window.getLocMinRows(locId);
            const allDisplays = Array.from(document.querySelectorAll(`td[data-date="${dateStr}"][data-loc="${locId}"] .grid-input-display, .grid-input-display[data-date="${dateStr}"][data-loc="${locId}"]`));
            if (!allDisplays.length) return;

            let maxFilledRows = minRows;
            const extractedList = new Array(allDisplays.length);
            for (let i = 0; i < allDisplays.length; i++) {
                const raw = window.extractCellText(allDisplays[i]);
                extractedList[i] = raw;
                const cnt = raw ? String(raw).split('\n').map(n => n.trim()).filter(Boolean).length : 0;
                if (cnt > maxFilledRows) maxFilledRows = cnt;
            }

            for (let i = 0; i < allDisplays.length; i++) {
                const div = allDisplays[i];
                const curLineCount = div.querySelectorAll('.sub-line-item').length;
                if (curLineCount === maxFilledRows) continue;
                const host = div.closest('[data-loc][data-date]') || div;
                const s = host.dataset.start || '';
                const e = host.dataset.end || '';
                div.innerHTML = window.renderCellLinesHtml(extractedList[i], locId, dateStr, s, e, maxFilledRows);
            }
        };

                       window.handleCellMobileClick = (el, dateStr, locId, start, end) => {
            const cell = (el && el.closest) ? (el.closest('[data-loc][data-date]') || el) : el;
            const d = (cell && cell.dataset) ? cell.dataset : {};
            dateStr = d.date || dateStr;
            locId   = d.loc  || locId;
            start   = d.start || start;
            end     = d.end   || end;

            const displayDiv = (cell && cell.classList && cell.classList.contains('grid-input-display'))
                ? cell
                : ((cell && cell.querySelector) ? (cell.querySelector('.grid-input-display') || cell) : el);

            const subItems = displayDiv ? Array.from(displayDiv.querySelectorAll('.sub-line-item')) : [];

            let targetIdx = 0;
            const lineEl = (el && el.closest) ? el.closest('.sub-line-item') : null;
            if (lineEl && lineEl.dataset && lineEl.dataset.lineIdx !== undefined && lineEl.dataset.lineIdx !== '') {
                targetIdx = parseInt(lineEl.dataset.lineIdx, 10) || 0;
            } else if (subItems.length > 0) {
                let foundEmpty = false;
                for (let i = 0; i < subItems.length; i++) {
                    if (!subItems[i].textContent.trim()) {
                        targetIdx = i;
                        foundEmpty = true;
                        break;
                    }
                }
                if (!foundEmpty) targetIdx = subItems.length - 1;
            }

            const targetEl = subItems[targetIdx] || displayDiv;
            window.handleSubLineClick(null, targetEl, dateStr, locId, start, end, targetIdx);
        };


        window.captureAll5DayDomValues = () => {
            window._tempGridValues = window._tempGridValues || {};
            window._seededTempDates = window._seededTempDates || {};
            const normCellText = (txt) => {
                if (!txt) return '';
                return String(txt).split('\n').map(n => {
                    const t = n.trim();
                    if (!t) return '';
                    return window.resolveMemberIdentity ? window.resolveMemberIdentity(t) : t;
                }).join('\n');
            };
            document.querySelectorAll('.grid-input').forEach(i => {
                if (i.dataset.date) {
                    window._seededTempDates[i.dataset.date] = true;
                    window._tempGridValues[`${i.dataset.date}_${i.dataset.loc}_${i.dataset.start}_${i.dataset.end}`] = normCellText(i.value);
                }
            });
            document.querySelectorAll('td[data-loc][data-date]:not([data-excel-cell])').forEach(td => {
                const disps = td.querySelectorAll('.grid-input-display');
                if (disps.length === 1) {
                    window._seededTempDates[td.dataset.date] = true;
                    window._tempGridValues[`${td.dataset.date}_${td.dataset.loc}_${td.dataset.start}_${td.dataset.end}`] = normCellText(window.extractCellText(disps[0]));
                }
            });
            document.querySelectorAll('.grid-input-display[data-loc][data-date]').forEach(div => {
                if (div.dataset.date) window._seededTempDates[div.dataset.date] = true;
                window._tempGridValues[`${div.dataset.date}_${div.dataset.loc}_${div.dataset.start}_${div.dataset.end}`] = normCellText(window.extractCellText(div));
            });
        };

        window.toggleSplitHour = (dateStr, locId, hourStr) => {
            if (!window.requireScheduleRoleAccess(null, 'edit')) return;
            const rolePrefix = window.currentMapRole === 'clean' ? 'clean_' : 'cs_';
            const [startH] = hourStr.split(':'), endH = String(parseInt(startH, 10) + 1).padStart(2, '0');
            const stateKey = `${rolePrefix}${dateStr}_${locId}_${hourStr}`, willBeSplit = !splitHoursState[stateKey];
            window.captureAll5DayDomValues();
            window.SmartSched?.pushUndoSnapshot?.('拆分/合併時段');

            const fullKey = `${dateStr}_${locId}_${hourStr}_${endH}:00`, hA = `${dateStr}_${locId}_${startH}:00_${startH}:30`, hB = `${dateStr}_${locId}_${startH}:30_${endH}:00`;
            if (willBeSplit) {
                const existingVal = window._tempGridValues[fullKey] || '';
                window._tempGridValues[hA] = existingVal;
                window._tempGridValues[hB] = '';
                delete window._tempGridValues[fullKey];
                window.queueScheduleCellSync?.(dateStr, locId, `${startH}:00`, `${startH}:30`, existingVal);
                window.queueScheduleCellSync?.(dateStr, locId, `${startH}:30`, `${endH}:00`, '');
            } else {
                const listA = String(window._tempGridValues[hA] || '').split('\n').map(s => s.trim()).filter(Boolean);
                const listB = String(window._tempGridValues[hB] || '').split('\n').map(s => s.trim()).filter(Boolean);
                const mergedNames = Array.from(new Set([...listA, ...listB]));
                const mergedStr = mergedNames.join('\n');
                window._tempGridValues[fullKey] = mergedStr;
                delete window._tempGridValues[hA];
                delete window._tempGridValues[hB];
                window.queueScheduleCellSync?.(dateStr, locId, hourStr, `${endH}:00`, mergedStr);
            }
            window._hasUnsavedGridEdits = true;
            splitHoursState[stateKey] = willBeSplit;
            safeSetLocal('work_cache_split_hours', splitHoursState);
            window.renderScheduleManager(true);
        };


        window.buildDayStationSummaryText = (targetDateStr) => {
            const isClean = window.currentMapRole === 'clean';
            if (!window.canCurrentUserViewScheduleRole(isClean ? 'clean' : 'cs')) {
                return { ok: false, emptyMsg: '🔒 此功能未開放權限' };
            }
            window.captureAll5DayDomValues();
            const slots = isClean
                ? (window.getCleanScheduleSlots ? window.getCleanScheduleSlots() : [])
                : Array.from({ length: 32 }, (_, i) => {
                    const totalM = 6 * 60 + i * 30;
                    const nextM = totalM + 30;
                    return {
                        start: `${pad(Math.floor(totalM / 60))}:${pad(totalM % 60)}`,
                        end: `${pad(Math.floor(nextM / 60))}:${pad(nextM % 60)}`
                    };
                });

            const stationConfigs = isClean
                ? [
                    { id: 'pt_8', title: "花園仔男廁Little garden Men's toilet" },
                    { id: 'pt_9', title: "花園仔女廁+傷健廁所Little garden Women's & Accessible toilet" },
                    { id: 'pt_3', title: "花園仔Little garden public area" },
                    { id: 'pt_4', title: "街市G層地面Ground floor public area" },
                    { id: 'pt_1', title: "街市一樓+廁所First floor public area + toilet" },
                    { id: 'pt_6', title: "機動On standby" }
                ]
                : [
                    { id: 'pt_3', title: "花園仔Little garden public area" },
                    { id: 'pt_4', title: "魚檔Fish stalls" },
                    { id: 'pt_5', title: "整體巡邏General patrol" },
                    { id: 'pt_1', title: "客服室Customer service office" }
                ];

            const toMins = (t) => {
                const [h, m] = String(t || '00:00').split(':').map(Number);
                return (h || 0) * 60 + (m || 0);
            };
            const stripZeroTime = (t) => String(t || '').replace(/^0(\d:)/, '$1');

            const locPersonSlots = {}; // locId -> Map(canonName -> [{start, end, dur}])
            const personLocMins = new Map(); // canonName -> Map(locId -> totalMins)

            stationConfigs.forEach(cfg => {
                locPersonSlots[cfg.id] = new Map();
            });

            slots.forEach(slot => {
                const dur = Math.max(30, toMins(slot.end) - toMins(slot.start));
                stationConfigs.forEach(cfg => {
                    let names = [];
                    if (!isClean) {
                        const startH = slot.start.split(':')[0];
                        const endH = pad( parseInt(startH, 10) + 1 );
                        const isSplit = !!splitHoursState[`cs_${targetDateStr}_${cfg.id}_${startH}:00`];
                        if (isSplit) {
                            names = window.getSlotAssignedNamesLive(targetDateStr, cfg.id, slot.start, slot.end);
                        } else {
                            names = window.getSlotAssignedNamesLive(targetDateStr, cfg.id, `${startH}:00`, `${endH}:00`);
                        }
                    } else {
                        names = window.getSlotAssignedNamesLive(targetDateStr, cfg.id, slot.start, slot.end);
                    }

                    names.forEach(rawName => {
                        const clean = (rawName || '').trim();
                        if (!clean || clean === '休' || clean.includes('...')) return;
                        const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(clean) : clean;

                        if (!locPersonSlots[cfg.id].has(canon)) {
                            locPersonSlots[cfg.id].set(canon, []);
                        }
                        locPersonSlots[cfg.id].get(canon).push({ start: slot.start, end: slot.end, dur });

                        if (!personLocMins.has(canon)) personLocMins.set(canon, new Map());
                        const pMap = personLocMins.get(canon);
                        pMap.set(cfg.id, (pMap.get(cfg.id) || 0) + dur);
                    });
                });
            });

            const primaryLocByPerson = new Map();
            personLocMins.forEach((locMap, canon) => {
                if (isClean && (locMap.get('pt_6') || 0) > 0) {
                    primaryLocByPerson.set(canon, 'pt_6');
                    return;
                }
                let bestLoc = null;
                let maxMins = -1;
                const prof = window.getMemberProfile ? window.getMemberProfile(canon) : null;
                const firstPref = prof?.prefs?.[0] || '';

                locMap.forEach((mins, locId) => {
                    if (mins > maxMins || (mins === maxMins && locId === firstPref)) {
                        maxMins = mins;
                        bestLoc = locId;
                    }
                });
                if (bestLoc) primaryLocByPerson.set(canon, bestLoc);
            });

            const getDispName = (canon) => {
                const prof = window.getMemberProfile ? window.getMemberProfile(canon) : null;
                if (prof && prof.residency === '外地' && prof.id && prof.id.trim()) {
                    return prof.id.trim();
                }
                return canon;
            };

            let hasAnyData = false;
            const sectionsText = stationConfigs.map(cfg => {
                const pMap = locPersonSlots[cfg.id];
                const mainLines = [];
                const coverLines = [];

                pMap.forEach((slotList, canon) => {
                    if (!slotList || !slotList.length) return;
                    hasAnyData = true;
                    const dispName = getDispName(canon);
                    const primaryLoc = primaryLocByPerson.get(canon);

                    const sorted = [...slotList].sort((a, b) => a.start.localeCompare(b.start));
                    const merged = [];
                    let cur = null;
                    sorted.forEach(s => {
                        if (!cur) cur = { start: s.start, end: s.end };
                        else if (cur.end >= s.start) {
                            if (s.end > cur.end) cur.end = s.end;
                        } else {
                            merged.push(cur);
                            cur = { start: s.start, end: s.end };
                        }
                    });
                    if (cur) merged.push(cur);

                    const isMainHere = (primaryLoc === cfg.id);

                    if (isMainHere) {
                        mainLines.push(`        ${dispName}`);
                    } else {
                        const timeRangesStr = merged.map(m => `${stripZeroTime(m.start)}-${stripZeroTime(m.end)}`).join('，');
                        coverLines.push(`        ${dispName} (${timeRangesStr}頂)`);
                    }
                });

                const allLines = [...mainLines, ...coverLines];
                return `${cfg.title}\n${allLines.length ? allLines.join('\n') : '        (未排人)'}`;
            }).join('\n\n');

            if (!hasAnyData) {
                return { ok: false, emptyMsg: `【${targetDateStr}】尚無任何排班資料可導出！` };
            }

            const roleTitle = isClean ? '清潔崗位/時間' : '客服崗位/時間';
            return {
                ok: true,
                title: `${roleTitle} (${targetDateStr})`,
                text: `${targetDateStr}\n${roleTitle}\n\n${sectionsText}`,
                filename: `${roleTitle.replace('/', '_')}_${targetDateStr}.txt`,
                toast: '📋 已複製「崗位/時間」公告！可直接貼上群組'
            };
        };

        window.exportDayStationSummaryText = (targetDateStr) => window.openSchedExportHub(targetDateStr, 'station', true);

        window.buildDayBreakScheduleText = (targetDateStr) => {
            const isClean = window.currentMapRole === 'clean';
            if (!window.canCurrentUserViewScheduleRole(isClean ? 'clean' : 'cs')) {
                return { ok: false, emptyMsg: '🔒 此功能未開放權限' };
            }
            window.captureAll5DayDomValues();
            const domVals = window._tempGridValues || {};
            const multiStore = isClean ? cleanMultiDaySchedules : csMultiDaySchedules;
            const daySchedules = multiStore[targetDateStr] || [];

            let rawRestSlots = []; // 格式: { name, start, end }
            const prefix = `${targetDateStr}_pt_7_`;
            let foundInDom = false;

            Object.keys(domVals).forEach(k => {
                if (k.startsWith(prefix)) {
                    foundInDom = true;
                    const restPart = k.slice(prefix.length); // 例如 08:00_08:30
                    const [start, end] = restPart.split('_');
                    const text = domVals[k] || '';
                    window.splitMemberNamesSafe(text).forEach(rawName => {
                        const clean = rawName.trim();
                        if (clean && !clean.includes('休') && !clean.includes('...')) {
                            const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(clean) : clean;
                            rawRestSlots.push({ name: canon, start, end });
                        }
                    });
                }
            });

            if (!foundInDom && daySchedules.length > 0) {
                daySchedules.filter(s => s.locationId === 'pt_7').forEach(s => {
                    const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(s.name) : s.name;
                    rawRestSlots.push({ name: canon, start: s.start, end: s.end });
                });
            }

            if (rawRestSlots.length === 0) {
                return { ok: false, emptyMsg: `【${targetDateStr}】尚無任何「休息中」的排班資料！` };
            }

            const memberRestMap = new Map();
            rawRestSlots.forEach(slot => {
                if (!memberRestMap.has(slot.name)) memberRestMap.set(slot.name, []);
                memberRestMap.get(slot.name).push({ start: slot.start, end: slot.end });
            });

            const memberBlocks = [];
            memberRestMap.forEach((slots, canonName) => {
                slots.sort((a, b) => a.start.localeCompare(b.start));
                const merged = [];
                let cur = null;
                slots.forEach(s => {
                    if (!cur) {
                        cur = { ...s };
                    } else if (cur.end >= s.start) {
                        if (s.end > cur.end) cur.end = s.end;
                    } else {
                        merged.push(cur);
                        cur = { ...s };
                    }
                });
                if (cur) merged.push(cur);

                const prof = window.getMemberProfile ? window.getMemberProfile(canonName) : null;
                let displayLabel = canonName;
                if (prof && prof.residency === '外地' && prof.id && prof.id.trim()) {
                    displayLabel = prof.id.trim();
                }

                memberBlocks.push({
                    label: displayLabel,
                    firstStart: merged[0]?.start || '99:99',
                    intervals: merged.map(m => `(${m.start}-${m.end})`)
                });
            });

            memberBlocks.sort((a, b) => a.firstStart.localeCompare(b.firstStart) || a.label.localeCompare(b.label));

            const bodySections = memberBlocks.map(b => `${b.label}\n${b.intervals.join('\n')}`).join('\n\n');
            return {
                ok: true,
                title: `當日休息時間公告 (${targetDateStr})`,
                text: `${targetDateStr}\n同事本日休息時間\nColleague's break time today\n\n${bodySections}\n\n麻煩大家留意自己的休息時間以及互相告知，謝謝`,
                filename: `同事休息時間_${targetDateStr}.txt`,
                toast: '📋 已複製休息時間公告！可直接貼上群組'
            };
        };

        window.exportDayBreakScheduleText = (targetDateStr) => window.openSchedExportHub(targetDateStr, 'break', true);


        window.clearSingleDaySchedule = (targetDateStr) => {
            const isCleanRoleCheck = window.currentMapRole === 'clean';
            if (!window.requireScheduleRoleAccess(isCleanRoleCheck ? 'clean' : 'cs', 'edit')) return;
            if (!_requireScheduleAdmin('管理員驗證（清空當日排班）', () => window.clearSingleDaySchedule(targetDateStr))) return;
            window.showConfirm('清空當日排班', `確定要清空【${targetDateStr}】當天的排班內容嗎？\n（其他日子不受影響）`, () => {
                window.captureAll5DayDomValues();
                window.ensureDateSeededInTempGrid(targetDateStr);
                window.SmartSched?.pushUndoSnapshot?.(`清空 ${targetDateStr}`);

                Object.keys(window._tempGridValues).forEach(k => {
                    if (k.startsWith(`${targetDateStr}_`)) {
                        window._tempGridValues[k] = '';
                    }
                });

                const isClean = window.currentMapRole === 'clean';
                const rolePrefix = isClean ? 'clean_' : 'cs_';
                Object.keys(splitHoursState).forEach(sk => {
                    if (sk.startsWith(`${rolePrefix}${targetDateStr}_`)) {
                        delete splitHoursState[sk];
                    }
                });
                safeSetLocal('work_cache_split_hours', splitHoursState);

                const multiStore = isClean ? cleanMultiDaySchedules : csMultiDaySchedules;
                multiStore[targetDateStr] = [];

                const todayStr = getNowInputStrs().date;
                window.syncActiveTodaySchedule();

                if (isClean) {
                    safeSetLocal('work_cache_clean_multiday_schedules', cleanMultiDaySchedules);
                    safeSetLocal('work_cache_clean_schedules', cleanSchedulesStore);
                    syncConfig('clean_member_schedules', { schedules: cleanSchedulesStore, multiDay: cleanMultiDaySchedules, date: todayStr });
                } else {
                    safeSetLocal('work_cache_cs_multiday_schedules', csMultiDaySchedules);
                    safeSetLocal('work_cache_member_schedules', csSchedulesStore);
                    syncConfig('member_schedules', { schedules: csSchedulesStore, multiDay: csMultiDaySchedules, date: todayStr });
                }
                window.writeGalleryLog?.('清空當日排班', `${isClean ? '清潔' : '客服'} ${targetDateStr}`);

                window._hasUnsavedGridEdits = false;
                window.renderScheduleManager(true);
                window.updateMapSimulation();
                window.showToast(`🧹 已清空並儲存【${targetDateStr}】排班！`);
            });
        };


window.saveGridSchedule = async () => {
    const isClean = window.currentMapRole === 'clean';
    if (!window.requireScheduleRoleAccess(isClean ? 'clean' : 'cs', 'edit')) return false;
    window.captureAll5DayDomValues();

    const multiStore = isClean ? cleanMultiDaySchedules : csMultiDaySchedules;
    
    const locKeys = Array.from(new Set([
        ...Object.keys(defaultMapPoints),
        ...Object.keys(defaultCleanMapPoints),
        ...Object.keys(mapData.points || {})
    ]));
    const fiveDays = window.get5DayScheduleDates();
    const locKeySet = new Set(locKeys);
    let rawByDate = {};
    const rawSeenByDate = {};
    fiveDays.forEach(d => {
        rawByDate[d.dateStr] = [];
        rawSeenByDate[d.dateStr] = new Set();
    });

    const addSlotRecord = (date, loc, start, end, text) => {
        if (!date || !text || !start || !end) return;
        if (!rawByDate[date]) {
            rawByDate[date] = [];
            rawSeenByDate[date] = new Set();
        }
        const seenSet = rawSeenByDate[date];
        window.splitMemberNamesSafe(text).forEach(r => {
            let rawClean = r
                .replace(/\(\d{1,2}:\d{2}-\d{1,2}:\d{2}休\)/g, '')
                .replace(/\(頂\)/g, '')
                .replace(/\(巡邏後.*?\)/g, '')
                .replace(/\(跟.*?大清\)/g, '')
                .trim();
            if (rawClean && rawClean !== '休' && !rawClean.includes('...')) {
                let clean = window.resolveMemberIdentity ? window.resolveMemberIdentity(rawClean) : rawClean;
                const dedupeKey = `${clean}\x1f${loc}\x1f${start}\x1f${end}`;
                if (!seenSet.has(dedupeKey)) {
                    seenSet.add(dedupeKey);
                    rawByDate[date].push({
                        id: 'sch_grid_' + Date.now() + Math.random().toString(36).substr(2, 5),
                        name: clean,
                        locationId: loc,
                        start,
                        end
                    });
                }
            }
        });
    };

    const hasClassicDomCells = document.querySelectorAll('.grid-input-display, .grid-input').length > 0;
    const domCapturedDates = new Set();

    if (hasClassicDomCells) {
        document.querySelectorAll('td[data-loc][data-date]:not([data-excel-cell])').forEach(td => {
            const { date, loc, start, end } = td.dataset;
            if (date) domCapturedDates.add(date);
            const disps = td.querySelectorAll('.grid-input-display');
            if (disps.length !== 1) return;
            addSlotRecord(date, loc, start, end, window.extractCellText(disps[0]));
        });

        document.querySelectorAll('.grid-input-display[data-loc][data-date]').forEach(div => {
            const { date, loc, start, end } = div.dataset;
            if (date) domCapturedDates.add(date);
            const text = window.extractCellText(div);
            addSlotRecord(date, loc, start, end, text);
        });

        document.querySelectorAll('.grid-input').forEach(i => {
            const { date, loc, start, end } = i.dataset;
            if (date) domCapturedDates.add(date);
            const text = (i.value || '').trim();
            addSlotRecord(date, loc, start, end, text);
        });
    }

    const tempMap = window._tempGridValues || {};
    const seededMap = window._seededTempDates || {};
    fiveDays.forEach(dObj => {
        const dStr = dObj.dateStr;
        if (domCapturedDates.has(dStr)) return;
        const prefix = `${dStr}_`;
        const hasTempKeysForDate = Object.keys(tempMap).some(k => k.startsWith(prefix));

        if (!seededMap[dStr] && !hasTempKeysForDate) {
            rawByDate[dStr] = [...(multiStore[dStr] || [])];
            return;
        }
        Object.keys(tempMap).forEach(k => {
            if (!k.startsWith(prefix)) return;
            const rest = k.slice(prefix.length);
            const m = rest.match(/^(.+)_(\d{2}:\d{2})_(\d{2}:\d{2})$/);
            if (m) {
                addSlotRecord(dStr, m[1], m[2], m[3], tempMap[k]);
            }
        });
    });
    window._seededTempDates = {};

    let totalSavedSlots = 0;
    Object.keys(rawByDate).forEach(dStr => {
        const dayScheds = rawByDate[dStr];
        const grouped = new Map();
        for (let i = 0; i < dayScheds.length; i++) {
            const s = dayScheds[i];
            if (!s || !locKeySet.has(s.locationId)) continue;
            const gk = `${s.locationId}\x1f${s.name}`;
            let arr = grouped.get(gk);
            if (!arr) { arr = []; grouped.set(gk, arr); }
            arr.push(s);
        }
        const merged = [];
        grouped.forEach(slots => {
            slots.sort((a, b) => a.start.localeCompare(b.start));
            let cur = null;
            for (let i = 0; i < slots.length; i++) {
                const s = slots[i];
                if (!cur) cur = { ...s };
                else if (cur.end >= s.start) { if (s.end > cur.end) cur.end = s.end; }
                else { merged.push(cur); cur = { ...s }; }
            }
            if (cur) merged.push(cur);
        });
        multiStore[dStr] = merged;
        totalSavedSlots += merged.length;
    });

    const roleKeySave = isClean ? 'clean' : 'cs';
    if (window._schedCellSyncTimers?.[roleKeySave]) {
        clearTimeout(window._schedCellSyncTimers[roleKeySave]);
        window._schedCellSyncTimers[roleKeySave] = null;
    }
    window._schedPendingCellOps?.[roleKeySave]?.clear?.();
    window._hasUnsavedGridEdits = false;
    window._tempGridValues = null;

    const todayStr = getNowInputStrs().date;
    safeSetLocal('work_cache_schedule_date', todayStr);
    window.syncActiveTodaySchedule();
    safeSetLocal('work_cache_split_hours', splitHoursState);

    let cloudSynced = false;
    if (isClean) {
        window.pruneDateMapInPlace(cleanMultiDaySchedules, CLOUD_HISTORY_KEEP_DAYS);
        safeSetLocal('work_cache_clean_multiday_schedules', cleanMultiDaySchedules);
        safeSetLocal('work_cache_clean_schedules', cleanSchedulesStore);
        cloudSynced = await syncConfig('clean_member_schedules', { schedules: cleanSchedulesStore, multiDay: cleanMultiDaySchedules, date: todayStr });
    } else {
        window.pruneDateMapInPlace(csMultiDaySchedules, CLOUD_HISTORY_KEEP_DAYS);
        safeSetLocal('work_cache_cs_multiday_schedules', csMultiDaySchedules);
        safeSetLocal('work_cache_member_schedules', csSchedulesStore);
        window.scheduleCloudflareReminderSync?.(false);
        cloudSynced = await syncConfig('member_schedules', { schedules: csSchedulesStore, multiDay: csMultiDaySchedules, date: todayStr });
    }

    if (cloudSynced) {
        window.showToast(`✅ 5日${isClean ? '清潔' : '客服'}排班已儲存並同步！（共 ${totalSavedSlots} 筆時段）`);
    } else {
        window.showToast(`⚠️ 5日${isClean ? '清潔' : '客服'}排班已暫存本機（共 ${totalSavedSlots} 筆），恢復連線後將自動同步`, true);
    }
    window.SchedLearning?.learnAfterSave(isClean ? 'clean' : 'cs', fiveDays.map(d => d.dateStr));
    window.updateMapSimulation?.();
};

       window.closeScheduleManager = () => {
            window.flushScheduleCellSync?.('cs');
            window.flushScheduleCellSync?.('clean');
            const m = $('scheduleManageModal');
            if (m) { m.classList.remove('flex'); m.classList.add('hidden'); }
            window.SmartSchedUI?.closePopover?.();
            window.updateMapSimulation?.();
       };



        window._csvImportTargetDate = '';
        window.triggerDayCSVImport = (dateStr) => {
            if (!window.requireScheduleRoleAccess(null, 'edit')) return;
            window._csvImportTargetDate = dateStr;
            $('scheduleExcelImportInput')?.click();
        };

        window.importScheduleCSV = (event) => {
            if (!window.requireScheduleRoleAccess(null, 'edit')) {
                if (event?.target) event.target.value = '';
                return;
            }
            const file = event.target.files[0]; if (!file) return;
            const targetDateStr = window._csvImportTargetDate || getNowInputStrs().date;
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    window.captureAll5DayDomValues();
                    const text = (e.target.result || '').replace(/^\uFEFF/, '');
                    const rows = []; let row = [], cur = '', inQuotes = false;
                    for (let i = 0; i < text.length; i++) {
                        const c = text[i], next = text[i+1];
                        if (c === '"') { if (inQuotes && next === '"') { cur += '"'; i++; } else inQuotes = !inQuotes; }
                        else if (c === ',' && !inQuotes) { row.push(cur.trim()); cur = ''; }
                        else if ((c === '\r' && next === '\n') && !inQuotes) { row.push(cur.trim()); rows.push(row); row = []; cur = ''; i++; }
                        else if ((c === '\n' || c === '\r') && !inQuotes) { row.push(cur.trim()); rows.push(row); row = []; cur = ''; }
                        else cur += c;
                    }
                    if (cur || row.length) { row.push(cur.trim()); rows.push(row); }
                    const validRows = rows.filter(r => r.length > 0 && r.some(Boolean));
if (validRows.length < 2) return window.showToast("匯入檔案內容格式不正確", true);
                    
                    const headers = validRows[0].map(h => h.replace(/^"+|"+$/g, '').trim());
                    const isClean = window.currentMapRole === 'clean';
                    const rolePrefix = isClean ? 'clean_' : 'cs_';
                    const locMap = isClean
                        ? { '一樓+廁所': 'pt_1', '一樓': 'pt_1', '魚檔': 'pt_4', '花園仔(男廁)': 'pt_8', '男廁': 'pt_8', '花園仔(女廁)+(傷健廁所)': 'pt_9', '花園仔(女廁)': 'pt_9', '女廁': 'pt_9', '傷健廁所': 'pt_9', '花園仔': 'pt_3', '機動': 'pt_6', '人員休息中': 'pt_7', '休息中': 'pt_7', '休息': 'pt_7' }
                        : { '花園仔': 'pt_3', '魚檔': 'pt_4', '整體巡邏': 'pt_5', '客服室': 'pt_1', '一樓大清點': 'pt_2', '一樓': 'pt_2', '地面層大清點': 'pt_6', '地面層': 'pt_6', '活動': 'pt_10', '人員休息中': 'pt_7', '休息中': 'pt_7', '休息': 'pt_7' };
                    
                    const tempGridBuffer = {};
                    const tempSplitStateBuffer = {};
                    let validParsedSlotsCount = 0;

                    const normTime = (tStr) => {
                        const parts = (tStr || '').trim().split(':');
                        if (parts.length < 2) return '';
                        const h = parseInt(parts[0], 10), m = parseInt(parts[1], 10);
                        if (isNaN(h) || isNaN(m)) return '';
                        return `${pad(h)}:${pad(m)}`;
                    };

                    const importedRawDay = [];

                    for (let rowIdx = 1; rowIdx < validRows.length; rowIdx++) {
                        const cols = validRows[rowIdx]; if (!cols.length) continue;
                        const stationRaw = (cols[0] || '').replace(/\s+/g, '');
                        let matchedLocId = null;
                        for (let [k, v] of Object.entries(locMap)) {
                            if (stationRaw.includes(k)) { matchedLocId = v; break; }
                        }
                        if (!matchedLocId) continue;

                        for (let c = 1; c < headers.length; c++) {
                            const timeCol = (headers[c] || '').replace(/[~～—–]/g, '-');
                            const rawCellVal = cols[c] ? cols[c].replace(/^"+|"+$/g, '').trim() : '';
                            const resolvedArr = rawCellVal
                                ? window.splitMemberNamesSafe(rawCellVal).map(token => {
                                    const stripped = token
                                        .replace(/\(\d{1,2}:\d{2}-\d{1,2}:\d{2}休\)/g, '')
                                        .replace(/\(頂\)/g, '')
                                        .replace(/\(巡邏後.*?\)/g, '')
                                        .replace(/\(跟.*?大清\)/g, '')
                                        .trim();
                                    if (!stripped || stripped === '休' || stripped.includes('...')) return '';
                                    return window.resolveMemberIdentity ? window.resolveMemberIdentity(stripped) : stripped;
                                }).filter(Boolean)
                                : [];
                            const cellVal = Array.from(new Set(resolvedArr)).join('\n');
                            if (!timeCol || !timeCol.includes('-')) continue;

                            const [rawStart, rawEnd] = timeCol.split('-');
                            const slotStart = normTime(rawStart);
                            const slotEnd = normTime(rawEnd);
                            if (!slotStart || !slotEnd) continue;

                            const [sH, sM] = slotStart.split(':').map(Number);
                            const [eH, eM] = slotEnd.split(':').map(Number);
                            const diffMins = (eH * 60 + eM) - (sH * 60 + sM);
                            const hStr = pad(sH);
                            const nextHStr = pad(sH + 1);

                            if (diffMins === 30) {
                                const baseStartHour = `${hStr}:00`;
                                tempSplitStateBuffer[`${rolePrefix}${targetDateStr}_${matchedLocId}_${baseStartHour}`] = true;
                                tempGridBuffer[`${targetDateStr}_${matchedLocId}_${slotStart}_${slotEnd}`] = cellVal;
                                validParsedSlotsCount++;
                            } else if (diffMins === 60) {
                                const spKey = `${rolePrefix}${targetDateStr}_${matchedLocId}_${hStr}:00`;
                                if (tempSplitStateBuffer[spKey] ?? splitHoursState[spKey]) {
                                    tempGridBuffer[`${targetDateStr}_${matchedLocId}_${hStr}:00_${hStr}:30`] = cellVal;
                                    tempGridBuffer[`${targetDateStr}_${matchedLocId}_${hStr}:30_${nextHStr}:00`] = cellVal;
                                } else {
                                    tempSplitStateBuffer[spKey] = false;
                                    tempGridBuffer[`${targetDateStr}_${matchedLocId}_${slotStart}_${slotEnd}`] = cellVal;
                                }
                                validParsedSlotsCount++;
                            } else if (diffMins > 0) {
                                tempGridBuffer[`${targetDateStr}_${matchedLocId}_${slotStart}_${slotEnd}`] = cellVal;
                                validParsedSlotsCount++;
                            }

                            resolvedArr.forEach(cleanName => {
                                importedRawDay.push({
                                    id: 'sch_csv_' + Date.now() + Math.random().toString(36).substr(2, 5),
                                    name: cleanName,
                                    locationId: matchedLocId,
                                    start: slotStart,
                                    end: slotEnd
                                });
                            });
                        }
                    }

                    if (validParsedSlotsCount === 0 && importedRawDay.length === 0) {
                        return window.showToast("匯入檔案內沒有可辨識的崗位與時段", true);
                    }

                    const applyImportedCsv = () => {
                        window._tempGridValues = window._tempGridValues || {};
                        Object.keys(window._tempGridValues).forEach(k => {
                            if (k.startsWith(`${targetDateStr}_`)) delete window._tempGridValues[k];
                        });
                        Object.assign(splitHoursState, tempSplitStateBuffer);
                        Object.assign(window._tempGridValues, tempGridBuffer);
                        if (!isClean) {
                            window._expandedActivityRows = window._expandedActivityRows || {};
                            if (importedRawDay.some(s => s && s.locationId === 'pt_10')) {
                                window._expandedActivityRows[targetDateStr] = true;
                            } else {
                                delete window._expandedActivityRows[targetDateStr];
                            }
                        }

                        const multiStore = isClean ? cleanMultiDaySchedules : csMultiDaySchedules;
                        const existingProtectedSlots = (!isClean && !window.isAdminUnlocked?.())
                            ? (Array.isArray(multiStore[targetDateStr]) ? multiStore[targetDateStr].filter(s => s && window.isProtectedFixedMemberBlocked(s.name, 'cs')) : [])
                            : [];
                        const knownMemberSet = new Set(teamMembers.map(m => window.resolveMemberIdentity ? window.resolveMemberIdentity(m) : m));
                        const filteredImportedRaw = importedRawDay.filter(s => {
                            if (!s || !s.name) return false;
                            if (!isClean && window.isProtectedFixedMemberBlocked(s.name, 'cs')) return false;
                            if (!window.isAdminUnlocked?.() && !knownMemberSet.has(s.name)) return false;
                            return true;
                        });
                        const mergedDay = [...existingProtectedSlots];
                        const allLocIds = Array.from(new Set([
                            ...Object.keys(defaultMapPoints || {}),
                            ...Object.keys(defaultCleanMapPoints || {}),
                            ...Object.keys(mapData.points || {}),
                            ...filteredImportedRaw.map(s => s.locationId)
                        ]));
                        allLocIds.forEach(locId => {
                            const uNames = Array.from(new Set(filteredImportedRaw.filter(s => s.locationId === locId).map(s => s.name)));
                            uNames.forEach(name => {
                                const slots = filteredImportedRaw.filter(s => s.locationId === locId && s.name === name).sort((a, b) => a.start.localeCompare(b.start));
                                let cur = null;
                                slots.forEach(s => {
                                    if (!cur) cur = { ...s };
                                    else if (cur.end >= s.start) { if (s.end > cur.end) cur.end = s.end; }
                                    else { mergedDay.push(cur); cur = { ...s }; }
                                });
                                if (cur) mergedDay.push(cur);
                            });
                        });
                        multiStore[targetDateStr] = mergedDay;

                        if (window.isAdminUnlocked?.()) {
                            const importedMemberSet = new Set(teamMembers.map(m => window.resolveMemberIdentity ? window.resolveMemberIdentity(m) : m));
                            filteredImportedRaw.forEach(r => {
                                if (isClean && csMembersStore.includes(r.name)) return;
                                importedMemberSet.add(r.name);
                            });
                            teamMembers = Array.from(importedMemberSet);
                        }
                        const todayStr = getNowInputStrs().date;
                        window.syncActiveTodaySchedule();

                        if (isClean) {
                            cleanMembersStore = [...teamMembers];
                            safeSetLocal('work_cache_clean_members', cleanMembersStore);
                            syncConfig('clean_team_members', { members: cleanMembersStore });
                            safeSetLocal('work_cache_clean_multiday_schedules', cleanMultiDaySchedules);
                            safeSetLocal('work_cache_clean_schedules', cleanSchedulesStore);
                            syncConfig('clean_member_schedules', { schedules: cleanSchedulesStore, multiDay: cleanMultiDaySchedules, date: todayStr });
                        } else {
                            csMembersStore = [...teamMembers];
                            safeSetLocal('work_cache_team_members', csMembersStore);
                            syncConfig('team_members', { members: csMembersStore });
                            safeSetLocal('work_cache_cs_multiday_schedules', csMultiDaySchedules);
                            safeSetLocal('work_cache_member_schedules', csSchedulesStore);
                            syncConfig('member_schedules', { schedules: csSchedulesStore, multiDay: csMultiDaySchedules, date: todayStr });
                        }

                        safeSetLocal('work_cache_split_hours', splitHoursState);
                        window._hasUnsavedGridEdits = false;
                        window.renderScheduleManager(true);
                        window.updateMapSimulation();
                        window.showToast(`✅ 已匯入並自動儲存【${targetDateStr}】排班！`);
                    };

                    window.showConfirm(
                        '匯入排班表',
                        `確定要匯入「${file.name}」（共解析 ${importedRawDay.length} 筆時段）並覆蓋【${targetDateStr}】原有的排班嗎？`,
                        applyImportedCsv
                    );
                } catch(err) { 
                    window.showToast("解析失敗", true); 
                }
                event.target.value = '';
            };
            reader.readAsText(file);
        };

        const getLocColorClass = (id) => ({
            pt_1: 'bg-blue-50 text-blue-700 border-r border-blue-200', pt_3: 'bg-emerald-50 text-emerald-700 border-r border-emerald-200',
            pt_4: 'bg-cyan-50 text-cyan-700 border-r border-cyan-200', pt_8: 'bg-sky-50 text-sky-700 border-r border-sky-200',
            pt_9: 'bg-rose-50 text-rose-700 border-r border-rose-200', pt_5: 'bg-purple-50 text-purple-700 border-r border-purple-200',
            pt_2: 'bg-amber-50 text-amber-800 border-r border-amber-200', pt_6: 'bg-amber-100 text-amber-900 border-r border-amber-300',
            pt_10: 'bg-rose-50 text-rose-700 border-r border-rose-200',
            pt_7: 'bg-slate-100 text-slate-700 border-r border-slate-200'
        }[id] || 'bg-white text-slate-700');

        window.getLocCategoryGroup = (locId, isClean) => {
            if (isClean) {
                if (locId === 'pt_8') return 'clean_r8';       // 花園仔(男廁)
                if (locId === 'pt_9') return 'clean_r9';       // 花園仔(女廁)+(傷健)
                if (locId === 'pt_3') return 'clean_r3';       // 花園仔
                if (locId === 'pt_4') return 'clean_r4';       // 魚檔
                if (locId === 'pt_5') return 'clean_r5';       // 整體巡邏
                if (locId === 'pt_1') return 'clean_r1';       // 一樓+廁所
                if (locId === 'pt_6') return 'clean_r6';       // 機動
                if (locId === 'pt_10') return 'clean_r10';     // 活動
                if (locId === 'pt_7') return 'clean_r7';       // 休息中
            } else {
                if (locId === 'pt_3') return 'cs_r3';          // 花園仔
                if (locId === 'pt_4') return 'cs_r4';          // 魚檔
                if (locId === 'pt_5') return 'cs_r5';          // 整體巡邏
                if (locId === 'pt_1') return 'cs_r1';          // 客服室
                if (locId === 'pt_2') return 'cs_r2';          // 一樓大清點
                if (locId === 'pt_6') return 'cs_r6';          // 地面層大清點
                if (locId === 'pt_10') return 'cs_r10';        // 活動
                if (locId === 'pt_7') return 'cs_r7';          // 休息中
            }
            return locId;
        };

window.scheduleViewLayout = (() => {
            const saved = getLocal('work_cache_sched_layout', 'station');
            if (!saved || saved === 'smart' || saved === 'person') {
                safeSetLocal('work_cache_sched_layout', 'station');
                return 'station';
            }
            return ['split', 'station', 'excel'].includes(saved) ? saved : 'station';
        })(); // 'split' | 'station' | 'excel'
        window.dualSplitLeftPct = parseFloat(getLocal('work_cache_sched_split_pct', '53')) || 53;

window.startDualPaneResize = (e) => {
            e.preventDefault();
            const container = e.currentTarget.closest('.dual-split-container');
            if (!container) return;
            const rect = container.getBoundingClientRect();
            const startX = e.touches ? e.touches[0].clientX : e.clientX;
            let latestX = startX;

            const guide = document.createElement('div');
            guide.style.cssText = `position:fixed;top:0;bottom:0;left:${startX}px;width:3px;background:#4f46e5;z-index:9999;pointer-events:none;box-shadow:0 0 8px rgba(79,70,229,0.5);`;
            document.body.appendChild(guide);
            document.body.style.cursor = 'col-resize';
            document.body.style.userSelect = 'none';

            const onMove = (ev) => {
                const cx = ev.touches ? ev.touches[0].clientX : ev.clientX;
                const minX = rect.left + rect.width * 0.25;
                const maxX = rect.left + rect.width * 0.75;
                latestX = Math.min(maxX, Math.max(minX, cx));
                guide.style.transform = `translate3d(${latestX - startX}px, 0, 0)`;
            };

            const onUp = () => {
                guide.remove();
                document.body.style.cursor = '';
                document.body.style.userSelect = '';
                const pct = ((latestX - rect.left) / rect.width) * 100;
                window.dualSplitLeftPct = parseFloat(Math.min(75, Math.max(25, pct)).toFixed(1));
                document.querySelectorAll('.dual-split-container').forEach(el => {
                    el.style.setProperty('--dual-left-pct', `${window.dualSplitLeftPct}%`);
                });
                safeSetLocal('work_cache_sched_split_pct', String(window.dualSplitLeftPct));
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
                window.removeEventListener('touchmove', onMove);
                window.removeEventListener('touchend', onUp);
                window.removeEventListener('touchcancel', onUp);
                window.removeEventListener('blur', onUp);
            };

            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
            window.addEventListener('touchmove', onMove, { passive: true });
            window.addEventListener('touchend', onUp);
            window.addEventListener('touchcancel', onUp);
            window.addEventListener('blur', onUp);
        };

window.ensureScheduleScrollbarStyle = () => {
            if (document.getElementById('schedVisibleScrollbarCss')) return;
            const styleEl = document.createElement('style');
            styleEl.id = 'schedVisibleScrollbarCss';
            document.head.appendChild(styleEl);
            styleEl.textContent = `
                #scheduleManageModal {
                    padding: 0 !important;
                }
#scheduleManageModal > div {
                    display: flex !important;
                    flex-direction: column !important;
                    width: 100vw !important;
                    max-width: 100vw !important;
                    height: 100vh !important;
                    height: 100dvh !important;
                    max-height: 100vh !important;
                    max-height: 100dvh !important;
                    overflow: hidden !important;
                    border-radius: 0 !important;
                    border: none !important;
                    background-color: #e8e3d9 !important;
                }
                #scheduleManageList {
                    display: flex !important;
                    flex-direction: column !important;
                    flex: 1 1 0% !important;
                    min-height: 0 !important;
                    width: 100% !important;
                    padding: 0 !important;
                    margin: 0 !important;
                    overflow: hidden !important;
                }
                #scheduleManageModal > div > header,
                #scheduleManageModal > div > div:first-child:not(#scheduleManageList) {
                    display: none !important;
                }
                #scheduleManageModal .sub-line-item.bg-white,
                #scheduleManageModal td.bg-white {
                    background-color: #f8f6f0 !important;
                }
                #scheduleManageModal .sub-line-item.bg-white:hover {
                    background-color: #ede9df !important;
                }
                @media (min-width: 1024px) {
                    .dual-left-pane { width: calc(var(--dual-left-pct, 53%) - 3px) !important; }
                    .dual-right-pane { width: calc(100% - var(--dual-left-pct, 53%) - 3px) !important; }
                }
                .sched-scroll-area {
                    scrollbar-width: thin !important;
                    scrollbar-color: #94a3b8 #e8e3d9 !important;
                    -ms-overflow-style: auto !important;
                }
                .sched-scroll-area::-webkit-scrollbar {
                    display: block !important;
                    height: 9px !important;
                    width: 9px !important;
                }
                .sched-scroll-area::-webkit-scrollbar-track {
                    background: #e8e3d9 !important;
                    border-radius: 6px !important;
                }
                .sched-scroll-area::-webkit-scrollbar-thumb {
                    background: #94a3b8 !important;
                    border-radius: 6px !important;
                    border: 2px solid #e8e3d9 !important;
                }
.sched-scroll-area::-webkit-scrollbar-thumb:hover {
                    background: #64748b !important;
                }
                .ios-seg {
                    position: relative;
                    display: inline-grid;
                    align-items: center;
                    padding: 2px;
                    border-radius: 9px;
                    background: rgba(118, 118, 128, 0.14);
                    box-shadow: inset 0 0.5px 1px rgba(0, 0, 0, 0.06);
                    user-select: none;
                }
                .ios-seg-thumb {
                    position: absolute;
                    top: 2px;
                    bottom: 2px;
                    left: 2px;
                    width: calc((100% - 4px) / var(--seg-count, 4));
                    border-radius: 7px;
                    background: #ffffff;
                    border: 0.5px solid rgba(0, 0, 0, 0.04);
                    box-shadow: 0 3px 8px rgba(0, 0, 0, 0.12), 0 3px 1px rgba(0, 0, 0, 0.04);
                    transform: translateX(calc(var(--seg-idx, 0) * 100%));
                    transition: transform 0.24s cubic-bezier(0.32, 0.72, 0, 1);
                    pointer-events: none;
                    z-index: 0;
                    box-sizing: border-box;
                }
                .ios-seg-btn {
                    position: relative;
                    z-index: 1;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 4px;
                    padding: 4px 10px;
                    font-size: 11.5px;
                    font-weight: 600;
                    letter-spacing: -0.01em;
                    color: rgba(60, 60, 67, 0.78);
                    white-space: nowrap;
                    border-radius: 7px;
                    background: transparent;
                    transition: color 0.18s ease, opacity 0.12s ease;
                    cursor: pointer;
                }
                .ios-seg-btn:hover {
                    color: #111827;
                }
                .ios-seg-btn:active {
                    opacity: 0.45;
                }
                .ios-seg-btn.is-active {
                    color: #000000;
                    font-weight: 700;
                }
                .ios-seg-btn.is-active svg {
                    color: #007AFF;
                }
                .ios-seg-btn:not(:last-child)::after {
                    content: '';
                    position: absolute;
                    right: 0;
                    top: 24%;
                    bottom: 24%;
                    width: 1px;
                    background: rgba(60, 60, 67, 0.22);
                    border-radius: 1px;
                    transition: opacity 0.18s ease;
                    pointer-events: none;
                }
                .ios-seg-btn.is-active::after,
                .ios-seg-btn:has(+ .is-active)::after {
                    opacity: 0;
                }
                .sched-excel-compact-table {
                    zoom: 0.78;
                }
                @supports not (zoom: 0.78) {
                    .sched-excel-compact-table {
                        font-size: 80%;
                    }
                }
                @keyframes schedRemoteCellPulse {
                    0% { box-shadow: inset 0 0 0 2px #0ea5e9, 0 0 0 3px rgba(14, 165, 233, 0.35); background-color: #e0f2fe !important; }
                    45% { box-shadow: inset 0 0 0 2px #0284c7, 0 0 0 1px rgba(14, 165, 233, 0.2); background-color: #f0f9ff !important; }
                    100% { box-shadow: inset 0 0 0 0 rgba(14, 165, 233, 0); }
                }
                .sched-remote-flash {
                    animation: schedRemoteCellPulse 2.3s ease-out 1;
                    position: relative;
                    z-index: 5;
                }
            `;
        };

        window.cancelScheduleEdits = () => {
            const doCancel = () => {
                window.SmartSchedUI?.closePopover?.();
                const rk = window.currentMapRole === 'clean' ? 'clean' : 'cs';
                if (window._schedCellSyncTimers?.[rk]) {
                    clearTimeout(window._schedCellSyncTimers[rk]);
                    window._schedCellSyncTimers[rk] = null;
                }
                window._schedPendingCellOps?.[rk]?.clear?.();
                window._tempGridValues = {};
                window._seededTempDates = {};
                window._hasUnsavedGridEdits = false;
                if (window.SmartSched) {
                    window.SmartSched.undoStack = [];
                    window.SmartSched.redoStack = [];
                }
                window.renderScheduleManager(true);
                if (window.showToast) window.showToast('已取消剛剛的改動並還原');
            };
            if (window._hasUnsavedGridEdits) {
                window.showConfirm('放棄尚未儲存的修改', '確定要取消目前所有尚未儲存的排班改動並還原嗎？', doCancel);
            } else {
                doCancel();
            }
        };

window.closeDayCardActionMenu = () => {
            document.getElementById('dayCardActionFloatingMenu')?.remove();
        };

        window.closeSchedMoreSettingsMenu = () => {
            document.getElementById('schedMoreSettingsFloatingMenu')?.remove();
        };

        window.toggleSchedMoreSettingsMenu = (e) => {
            if (e) e.stopPropagation();
            window.closeDayCardActionMenu?.();
            const existing = document.getElementById('schedMoreSettingsFloatingMenu');
            if (existing) {
                existing.remove();
                return;
            }

            const btn = e?.currentTarget;
            const rect = btn ? btn.getBoundingClientRect() : { bottom: 48, right: window.innerWidth - 16 };
            const isClean = window.currentMapRole === 'clean';
            const canViewCs = window.canCurrentUserViewScheduleRole('cs');
            const canEditMembers = !!(window.isAdminUnlocked?.() || window.canCurrentUserEditMembers?.());
            const isIdMode = window.nonLocalDisplayMode === 'id';

            const menu = document.createElement('div');
            menu.id = 'schedMoreSettingsFloatingMenu';
            menu.style.top = `${Math.round(rect.bottom + 6)}px`;
            menu.style.right = `${Math.max(8, Math.round(window.innerWidth - rect.right))}px`;
            menu.className = 'fixed z-[10065] bg-white rounded-xl shadow-2xl border border-slate-200 p-1.5 min-w-[188px] space-y-1 animate-pop-in select-none';
            menu.onclick = (ev) => ev.stopPropagation();

            menu.innerHTML = `
                ${(!isClean && canViewCs) ? `
                <button type="button" onclick="window.closeSchedMoreSettingsMenu(); window.openCsWeeklyRosterModal();"
                    class="w-full px-2.5 py-2 rounded-lg text-[11.5px] font-bold text-slate-700 hover:bg-slate-100 flex items-center gap-2 transition-colors text-left">
                    <i data-lucide="calendar-days" class="w-3.5 h-3.5 text-indigo-600 shrink-0"></i><span>7日班次更表</span>
                </button>` : ''}
                ${canEditMembers ? `
                <button type="button" onclick="window.closeSchedMoreSettingsMenu(); window.SchedLearning.openModal();"
                    class="w-full px-2.5 py-2 rounded-lg text-[11.5px] font-bold text-indigo-700 hover:bg-indigo-50 flex items-center gap-2 transition-colors text-left">
                    <i data-lucide="brain-circuit" class="w-3.5 h-3.5 text-indigo-600 shrink-0"></i><span>數據學習洞察中心</span>
                </button>
                <button type="button" onclick="window.closeSchedMoreSettingsMenu(); window.openPositionPriorityModal();"
                    class="w-full px-2.5 py-2 rounded-lg text-[11.5px] font-bold text-slate-700 hover:bg-slate-100 flex items-center gap-2 transition-colors text-left">
                    <i data-lucide="kanban" class="w-3.5 h-3.5 text-sky-600 shrink-0"></i><span>優先度看板</span>
                </button>` : ''}
                <button type="button" id="btnToggleNonLocalDisp" onclick="window.toggleNonLocalDisplayMode(); window.closeSchedMoreSettingsMenu();"
                    class="w-full px-2.5 py-2 rounded-lg text-[11.5px] font-bold text-slate-700 hover:bg-slate-100 flex items-center justify-between gap-3 transition-colors text-left border-t border-slate-100 pt-2">
                    <span class="flex items-center gap-2">
                        <i data-lucide="repeat" class="w-3.5 h-3.5 text-amber-600 shrink-0"></i>
                        <span>外地人顯示編號</span>
                    </span>
                    <span class="w-7 h-4 rounded-full p-0.5 transition-colors flex items-center ${isIdMode ? 'bg-indigo-600 justify-end' : 'bg-slate-300 justify-start'}">
                        <span class="w-3 h-3 rounded-full bg-white shadow-2xs block"></span>
                    </span>
                </button>
            `;

            document.body.appendChild(menu);
            if (window.lucide) lucide.createIcons({ root: menu });
            const mRect = menu.getBoundingClientRect();
            const maxTop = Math.max(8, window.innerHeight - mRect.height - 8);
            const desiredTop = Math.round(rect.bottom + 6);
            menu.style.top = `${desiredTop > maxTop ? Math.max(8, Math.round((rect.top || desiredTop) - mRect.height - 6)) : desiredTop}px`;
        };

        window.buildClean0630StationSummaryText = (targetDateStr) => {
            if (!window.canCurrentUserViewScheduleRole('clean')) {
                return { ok: false, emptyMsg: '🔒 此功能未開放權限' };
            }
            window.captureAll5DayDomValues();

            const stationConfigs = [
                { id: 'pt_8', title: "花園仔男廁Little garden Men's toilet" },
                { id: 'pt_9', title: "花園仔女廁+傷健廁所Little garden Women's & Accessible toilet" },
                { id: 'pt_3', title: "花園仔Little garden public area" },
                { id: 'pt_4', title: "街市G層地面Ground floor public area" },
                { id: 'pt_1', title: "街市一樓+廁所First floor public area + toilet" },
                { id: 'pt_6', title: "機動On standby" }
            ];

            const getDispName = (canon) => {
                const prof = window.getMemberProfile ? window.getMemberProfile(canon) : null;
                if (prof && prof.residency === '外地' && prof.id && prof.id.trim()) {
                    return prof.id.trim();
                }
                return canon;
            };

            const cleanNames = (arr) => Array.from(new Set(
                (arr || [])
                    .map(n => String(n || '').trim())
                    .filter(n => n && n !== '休' && !n.includes('...'))
            ));

            const names0600Set = new Set();
            const sections0600 = [];
            stationConfigs.forEach(cfg => {
                const rawNames = window.getSlotAssignedNamesLive
                    ? window.getSlotAssignedNamesLive(targetDateStr, cfg.id, '06:00', '07:00')
                    : [];
                const canons = cleanNames(rawNames);
                canons.forEach(c => names0600Set.add(c));
                if (canons.length > 0) {
                    const lines = canons.map(c => `        ${getDispName(c)}`);
                    sections0600.push(`${cfg.title}\n${lines.join('\n')}`);
                }
            });

            const names0700Set = new Set();
            const sections0700 = [];
            stationConfigs.forEach(cfg => {
                const r1 = window.getSlotAssignedNamesLive
                    ? window.getSlotAssignedNamesLive(targetDateStr, cfg.id, '07:00', '07:30')
                    : [];
                const r2 = window.getSlotAssignedNamesLive
                    ? window.getSlotAssignedNamesLive(targetDateStr, cfg.id, '07:30', '08:00')
                    : [];
                const canons = cleanNames([...r1, ...r2]).filter(c => !names0600Set.has(c));
                canons.forEach(c => names0700Set.add(c));
                if (canons.length > 0) {
                    const lines = canons.map(c => `        ${getDispName(c)}`);
                    sections0700.push(`${cfg.title}\n${lines.join('\n')}`);
                }
            });

            if (names0600Set.size === 0 && names0700Set.size === 0) {
                return { ok: false, emptyMsg: `【${targetDateStr}】尚無 06:00 及 07:00–08:00 崗位排班資料！` };
            }

            const blocks = [];
            if (sections0600.length > 0) {
                blocks.push(`清潔崗位/時間 06:00（${names0600Set.size}人）\n\n${sections0600.join('\n\n')}`);
            }
            if (sections0700.length > 0) {
                blocks.push(`清潔崗位/時間 07:00–08:00（${names0700Set.size}人）\n\n${sections0700.join('\n\n')}`);
            }

            return {
                ok: true,
                title: `清潔崗位/時間 06:00 + 07:00–08:00 (${targetDateStr})`,
                text: `${targetDateStr}\n${blocks.join('\n\n────────────\n\n')}`,
                filename: `清潔崗位_0600_0700_${targetDateStr}.txt`,
                toast: '📋 已複製 06:00 + 07:00–08:00 清潔崗位公告！'
            };
        };

        window.exportClean0630StationSummaryText = (targetDateStr) => window.openSchedExportHub(targetDateStr, 'clean0630', true);

        window._schedExportHubState = { dateStr: '', tab: 'station', filename: '排班匯出.txt' };

        window.copySchedExportHubText = async () => {
            const ta = document.getElementById('schedExportHubTextarea');
            if (!ta) return;
            const text = ta.value || '';
            let ok = false;
            if (navigator.clipboard?.writeText) {
                try {
                    await navigator.clipboard.writeText(text);
                    ok = true;
                } catch (_) {}
            }
            if (!ok) {
                try {
                    ta.focus();
                    ta.select();
                    ok = document.execCommand('copy');
                } catch (_) {
                    ok = false;
                }
            }
            if (ok) {
                window.showToast('✅ 已複製！可直接貼上至微信/WhatsApp');
            } else {
                window.showToast('⚠️ 瀏覽器不支援自動複製，請手動全選複製', true);
            }
        };

        window.downloadSchedExportHubText = () => {
            const ta = document.getElementById('schedExportHubTextarea');
            if (!ta) return;
            const blob = new Blob([ta.value], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = window._schedExportHubState.filename || '排班匯出.txt';
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            window.showToast('💾 已下載 .txt 檔案');
        };

        window.renderSchedExportHubModal = (autoCopy = false) => {
            const modal = document.getElementById('schedExportHubModal');
            if (!modal) return;
            const isClean = window.currentMapRole === 'clean';
            if (!window.canCurrentUserViewScheduleRole(isClean ? 'clean' : 'cs')) {
                modal.remove();
                return;
            }
            const tabs = isClean
                ? [
                    { id: 'station', label: '崗位摘要', icon: 'clipboard-list' },
                    { id: 'clean0630', label: '6:00 崗位', icon: 'clock' },
                    { id: 'break', label: '休息時間', icon: 'coffee' }
                ]
                : [
                    { id: 'cs_excel', label: 'Excel 橫表', icon: 'file-spreadsheet' },
                    { id: 'station', label: '崗位文字', icon: 'clipboard-list' },
                    { id: 'break', label: '休息時間', icon: 'coffee' }
                ];
            if (!tabs.some(t => t.id === window._schedExportHubState.tab)) {
                window._schedExportHubState.tab = tabs[0].id;
            }
            const activeTab = window._schedExportHubState.tab;
            const dateStr = window._schedExportHubState.dateStr || getNowInputStrs().date;
            if (window._csExportState) window._csExportState.dateStr = dateStr;

            const fiveDays = window.get5DayScheduleDates ? window.get5DayScheduleDates() : [{ dateStr, shortDate: dateStr.slice(5), weekDay: '' }];
            const dayTabsHtml = fiveDays.map(d => {
                const isAct = d.dateStr === dateStr;
                return `<button type="button" onclick="window._schedExportHubState.dateStr='${d.dateStr}'; window.renderSchedExportHubModal();" class="px-2 py-0.5 rounded-lg text-[10.5px] font-black border transition-all ${isAct ? 'bg-indigo-600 text-white border-indigo-700 shadow-2xs' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}">${d.shortDate} ${d.weekDay}${d.isToday ? '(今)' : ''}</button>`;
            }).join('');

            const reportTabsHtml = tabs.map(t => {
                const isAct = t.id === activeTab;
                return `<button type="button" onclick="window._schedExportHubState.tab='${t.id}'; window.renderSchedExportHubModal();" class="px-2.5 py-1 rounded-lg text-[11px] font-black border inline-flex items-center gap-1 transition-all ${isAct ? 'bg-slate-800 text-white border-slate-900 shadow-xs' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'}"><i data-lucide="${t.icon}" class="w-3.5 h-3.5"></i><span>${t.label}</span></button>`;
            }).join('');

            let bodyHtml = '';
            let footerHtml = '';
            const isExcel = activeTab === 'cs_excel';

            if (isExcel) {
                const includeNotes = !!window._csExportState?.includeStdNotes;
                const matrix = window.buildCsExcelMatrix(dateStr, includeNotes);
                const tableHtml = `
                    <table id="csExportPreviewTable" class="border-collapse bg-white text-[11px] text-black select-text min-w-[1480px]">
                        <thead>
                            <tr>${matrix[0].map((cell, idx) => `<th contenteditable="true" class="border border-black px-2 py-1 font-normal whitespace-nowrap ${idx === 0 ? 'text-right bg-slate-50' : 'text-left bg-slate-50'}">${window.esc(cell)}</th>`).join('')}</tr>
                        </thead>
                        <tbody>
                            ${matrix.slice(1).map(row => `<tr>${row.map((cell, idx) => `<td contenteditable="true" class="border border-black px-2 py-1.5 align-middle leading-snug ${idx === 0 ? 'text-right whitespace-nowrap font-normal bg-slate-50/40' : 'text-left whitespace-pre-wrap min-w-[92px]'}">${window.esc(cell)}</td>`).join('')}</tr>`).join('')}
                        </tbody>
                    </table>`;
                bodyHtml = `
                    <div class="px-3.5 py-1.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
                        <label class="inline-flex items-center gap-1.5 font-bold text-slate-700 cursor-pointer select-none">
                            <input type="checkbox" ${includeNotes ? 'checked' : ''} onchange="window._csExportState.includeStdNotes=this.checked; window.renderSchedExportHubModal();" class="rounded text-emerald-600">
                            <span>附帶整體巡邏固定備註（11:00 巡邏後衛生巡查、13:00-15:00 巡邏後跟地面大清）</span>
                        </label>
                        <span class="text-[11px] font-bold text-slate-400">點任意儲存格可直接微調文字</span>
                    </div>
                    <div class="flex-1 overflow-auto p-3 bg-white">${tableHtml}</div>`;
                footerHtml = `
                    <span class="text-[11px] font-bold text-slate-500">支援直接貼到試算表（自動保留黑框線與格內換行）</span>
                    <div class="flex items-center gap-2">
                        <button type="button" onclick="document.getElementById('schedExportHubModal')?.remove()" class="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold">關閉</button>
                        <button type="button" onclick="window.downloadCsScheduleExcelFile()" class="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black shadow-xs active:scale-95 transition-all">📥 下載試算表</button>
                        <button type="button" onclick="window.copyCsScheduleForExcel()" class="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow-sm active:scale-95 transition-all">📋 複製貼到試算表</button>
                    </div>`;
            } else {
                const res = activeTab === 'break'
                    ? window.buildDayBreakScheduleText(dateStr)
                    : (activeTab === 'clean0630' ? window.buildClean0630StationSummaryText(dateStr) : window.buildDayStationSummaryText(dateStr));
                window._schedExportHubState.filename = res.filename || `排班匯出_${dateStr}.txt`;
                if (res.ok && autoCopy && navigator.clipboard?.writeText) {
                    navigator.clipboard.writeText(res.text).then(() => window.showToast(res.toast || '📋 已自動複製！')).catch(() => {});
                }
                bodyHtml = res.ok
                    ? `<div class="flex-1 flex flex-col p-3.5 bg-white min-h-0"><textarea id="schedExportHubTextarea" class="w-full flex-1 min-h-[320px] bg-slate-50 border border-slate-300 rounded-xl p-3 text-xs font-mono font-bold text-slate-800 leading-relaxed focus:outline-none focus:border-indigo-500 resize-none scrollbar-hide">${window.esc(res.text)}</textarea></div>`
                    : `<div class="flex-1 flex flex-col items-center justify-center p-10 bg-white text-center space-y-2"><span class="text-2xl">📭</span><div class="text-xs font-black text-slate-500">${window.esc(res.emptyMsg || '此日暫無可匯出資料')}</div></div>`;
                footerHtml = `
                    <button type="button" ${res.ok ? '' : 'disabled'} onclick="window.downloadSchedExportHubText()" class="px-3 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 rounded-xl text-xs font-bold flex items-center active:scale-95 transition-all"><i data-lucide="download" class="w-3.5 h-3.5 mr-1"></i>下載檔案</button>
                    <button type="button" ${res.ok ? '' : 'disabled'} onclick="window.copySchedExportHubText()" class="flex-1 py-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white rounded-xl text-xs font-black shadow-sm flex items-center justify-center active:scale-95 transition-all"><i data-lucide="copy" class="w-3.5 h-3.5 mr-1.5"></i>一鍵複製全文</button>`;
            }

            const isFirstOpen = !modal.firstElementChild;
            modal.innerHTML = `
                <div class="bg-[#fdfbf7] rounded-2xl w-full ${isExcel ? 'max-w-[98vw] sm:max-w-[96vw]' : 'max-w-[460px]'} max-h-[92dvh] sm:max-h-[88dvh] shadow-2xl border-2 border-slate-200 flex flex-col overflow-hidden ${isFirstOpen ? 'animate-pop-in' : ''}" onclick="event.stopPropagation()">
                    <header class="px-3.5 py-2.5 bg-white border-b border-slate-200 space-y-2 shrink-0">
                        <div class="flex items-center justify-between gap-2">
                            <div class="flex items-center gap-2 min-w-0">
                                <span class="w-2.5 h-2.5 rounded-full bg-indigo-500 shrink-0"></span>
                                <h3 class="font-black text-sm text-slate-800 truncate">排班匯出中心（${isClean ? '清潔' : '客服'}）</h3>
                            </div>
                            <button type="button" onclick="document.getElementById('schedExportHubModal')?.remove()" class="text-slate-400 hover:text-slate-600 px-1.5 py-0.5 text-sm font-black">✕</button>
                        </div>
                        <div class="flex flex-wrap items-center justify-between gap-1.5">
                            <div class="flex items-center gap-1 flex-wrap">${reportTabsHtml}</div>
                            <div class="flex items-center gap-1 flex-wrap">${dayTabsHtml}</div>
                        </div>
                    </header>
                    ${bodyHtml}
                    <footer class="px-3.5 py-2.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">${footerHtml}</footer>
                </div>`;
            if (window.lucide) lucide.createIcons({ root: modal });
        };

        window.openSchedExportHub = (dateStr = '', tab = '', autoCopy = false) => {
            const isClean = window.currentMapRole === 'clean';
            if (!window.requireScheduleRoleAccess(isClean ? 'clean' : 'cs', 'view')) return;
            if (tab === 'cs_excel' && !window.requireScheduleRoleAccess('cs', 'view')) return;
            document.getElementById('schedExportHubModal')?.remove();
            window._schedExportHubState = {
                dateStr: dateStr || getNowInputStrs().date,
                tab: tab || (isClean ? 'station' : 'cs_excel'),
                filename: '排班匯出.txt'
            };
            const modal = document.createElement('div');
            modal.id = 'schedExportHubModal';
            modal.className = 'fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-[10050] flex items-center justify-center p-1.5 sm:p-4';
            modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
            document.body.appendChild(modal);
            window.renderSchedExportHubModal(autoCopy);
        };

        window.toggleDayCardActionMenu = (dStr, e) => {
            if (e) e.stopPropagation();
            const existing = document.getElementById('dayCardActionFloatingMenu');
            if (existing) {
                const isSame = existing.dataset.dateStr === dStr;
                existing.remove();
                if (isSame) return;
            }

            const btn = e?.currentTarget;
            const rect = btn ? btn.getBoundingClientRect() : { bottom: 80, right: window.innerWidth - 16 };

            const menu = document.createElement('div');
            menu.id = 'dayCardActionFloatingMenu';
            menu.dataset.dateStr = dStr;
            menu.style.top = `${Math.round(rect.bottom + 5)}px`;
            menu.style.right = `${Math.max(8, Math.round(window.innerWidth - rect.right))}px`;
            menu.className = 'fixed z-[10060] bg-white rounded-xl shadow-2xl border border-slate-200 p-1.5 min-w-[152px] space-y-1 animate-pop-in select-none';
            menu.onclick = (ev) => ev.stopPropagation();

            menu.innerHTML = `
                <button type="button" onclick="window.closeDayCardActionMenu(); window.openSchedExportHub('${dStr}');"
                    class="w-full px-2.5 py-1.5 rounded-lg text-[11px] font-black text-indigo-700 bg-indigo-50/70 hover:bg-indigo-100 flex items-center gap-2 transition-colors text-left">
                    <i data-lucide="share" class="w-3.5 h-3.5 text-indigo-600 shrink-0"></i><span>排班匯出中心</span>
                </button>
                <button type="button" onclick="window.closeDayCardActionMenu(); window.SmartSched.copyPreviousDay('${dStr}');"
                    class="w-full px-2.5 py-1.5 rounded-lg text-[11px] font-black text-slate-700 hover:bg-slate-100 flex items-center gap-2 transition-colors text-left border-t border-slate-100 pt-1.5">
                    <i data-lucide="copy" class="w-3.5 h-3.5 text-slate-500 shrink-0"></i><span>複製昨日</span>
                </button>
                <button type="button" onclick="window.closeDayCardActionMenu(); window.triggerDayCSVImport('${dStr}');"
                    class="w-full px-2.5 py-1.5 rounded-lg text-[11px] font-black text-emerald-700 hover:bg-emerald-50 flex items-center gap-2 transition-colors text-left">
                    <i data-lucide="file-up" class="w-3.5 h-3.5 text-emerald-600 shrink-0"></i><span>匯入此日</span>
                </button>
            `;

            document.body.appendChild(menu);
            if (window.lucide) lucide.createIcons({ root: menu });
            const mRect = menu.getBoundingClientRect();
            const maxTop = Math.max(8, window.innerHeight - mRect.height - 8);
            const desiredTop = Math.round(rect.bottom + 5);
            menu.style.top = `${desiredTop > maxTop ? Math.max(8, Math.round((rect.top || desiredTop) - mRect.height - 5)) : desiredTop}px`;
        };

document.addEventListener('click', (e) => {
            window.closeDayCardActionMenu?.();
            window.closeSchedMoreSettingsMenu?.();
            if (e?.target?.closest && e.target.closest('#smartQuickPopover')) return;
            if (window.SmartSchedUI?._popoverState && (Date.now() - (window.SmartSchedUI._popoverState.openedAt || 0)) < 350) return;
            window.SmartSchedUI?.closePopover?.();
        });

window.captureScheduleViewportAnchor = () => {
            const scroller = document.getElementById('scheduleGridScrollArea');
            if (!scroller) return null;
            if (scroller.scrollTop <= 5) return { atTop: true };

            const areaRect = scroller.getBoundingClientRect();
            const focalY = areaRect.top + Math.min(160, areaRect.height * 0.35);
            const cards = Array.from(scroller.querySelectorAll('[id^="sched-day-card-"]'));
            if (!cards.length) return null;

            let targetCard = cards.find(c => {
                const r = c.getBoundingClientRect();
                return r.top <= focalY && r.bottom >= focalY;
            });
            if (!targetCard) {
                targetCard = cards.find(c => c.getBoundingClientRect().bottom >= focalY) || cards[cards.length - 1];
            }

            const rect = targetCard.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (focalY - rect.top) / Math.max(1, rect.height)));
            return { cardId: targetCard.id, ratio };
        };

window.setScheduleViewLayout = (mode) => {
            const rawMode = (!mode || mode === 'smart' || mode === 'person') ? 'station' : mode;
            const modes = ['split', 'station', 'excel'];
            const nextMode = modes.includes(rawMode) ? rawMode : 'station';
            if (nextMode === window.scheduleViewLayout) return;

            const seg = document.getElementById('schedIosSegControl');
            const nextIdx = Math.max(0, modes.indexOf(nextMode));

            if (seg) {
                seg.style.setProperty('--seg-idx', String(nextIdx));
                seg.querySelectorAll('.ios-seg-btn').forEach(btn => {
                    btn.classList.toggle('is-active', btn.dataset.segMode === nextMode);
                });
            }

            requestAnimationFrame(() => {
                window.SmartSchedUI?.closePopover?.();
                window.captureAll5DayDomValues();
                window.get5DayScheduleDates().forEach(d => window.ensureDateSeededInTempGrid(d.dateStr));
                window._pendingSchedAnchor = window.captureScheduleViewportAnchor();
                window.scheduleViewLayout = nextMode;
                safeSetLocal('work_cache_sched_layout', window.scheduleViewLayout);
                window.renderScheduleManager(true);
            });
        };

        window.switchSchedRoleIos = (role) => {
            if (role === 'cs' && !window.requireScheduleRoleAccess('cs', 'view')) return;
            if (role === 'clean' && !window.requireScheduleRoleAccess('clean', 'view')) return;
            const curRole = window.currentMapRole === 'clean' ? 'clean' : 'cs';
            if (role === curRole) return;

            const seg = document.getElementById('schedRoleIosSeg');
            if (seg) {
                seg.style.setProperty('--seg-idx', role === 'clean' ? '1' : '0');
                seg.querySelectorAll('.ios-seg-btn').forEach(btn => {
                    btn.classList.toggle('is-active', btn.dataset.roleMode === role);
                });
            }

            requestAnimationFrame(() => {
                window.toggleMapRoleMode(role);
                window.renderScheduleManager();
            });
        };

window.syncDualTableScroll = (sourceEl, targetId) => {
            if (window._activeDualScrollSource && window._activeDualScrollSource !== sourceEl) return;
            window._activeDualScrollSource = sourceEl;
            window._pendingDualScrollTargetId = targetId;
            if (!window._dualScrollRaf) {
                window._dualScrollRaf = requestAnimationFrame(() => {
                    window._dualScrollRaf = 0;
                    const src = window._activeDualScrollSource;
                    const tId = window._pendingDualScrollTargetId;
                    if (!src || !tId) return;
                    const targetEl = document.getElementById(tId);
                    if (targetEl && targetEl.scrollLeft !== src.scrollLeft) {
                        targetEl.scrollLeft = src.scrollLeft;
                    }
                });
            }
            clearTimeout(window._dualScrollUnlockTimer);
            window._dualScrollUnlockTimer = setTimeout(() => {
                window._activeDualScrollSource = null;
            }, 80);
        };

        const _shiftWinToM = (t) => {
            const cleanT = String(t || '00:00').replace(/[^\d:：]/g, '').replace(/：/g, ':');
            const [h, m] = cleanT.split(':').map(Number);
            return (h || 0) * 60 + (m || 0);
        };
        const _shiftWinPairsCache = new Map();
        const _shiftWinParsePairs = (str) => {
            if (!str) return [];
            const key = String(str);
            const cached = _shiftWinPairsCache.get(key);
            if (cached) return cached;
            if (_shiftWinPairsCache.size > 256) _shiftWinPairsCache.clear();
            const norm = key.replace(/[～~—–－至到]/g, '-').replace(/：/g, ':');
            const regex = /(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/g;
            const res = [];
            let m;
            while ((m = regex.exec(norm)) !== null) {
                const s = _shiftWinToM(m[1]), e = _shiftWinToM(m[2]);
                if (!isNaN(s) && !isNaN(e) && e > s) res.push([s, e, `${m[1]}-${m[2]}`]);
            }
            _shiftWinPairsCache.set(key, res);
            return res;
        };

        window.getMemberShiftWindowOnDate = (memberName, dStr, isCleanRole) => {
            const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(memberName) : memberName;
            const prof = window.getMemberProfile ? window.getMemberProfile(canon) : {};

            const special = (prof.futureSchedules || []).find(sc => sc.date === dStr);
            if (!isCleanRole) {
                const dayRoster = (window.csWeeklyRosterStore && window.csWeeklyRosterStore[dStr]) || {};
                const shiftId = dayRoster[canon] || dayRoster[memberName];
                if (shiftId === 'OFF') {
                    return { isOff: true, label: '🏖️ 例休', intervals: [] };
                }
                const presets = window.getCsShiftPresets ? window.getCsShiftPresets() : [];
                const matchedP = presets.find(p => p.id === shiftId);
                if (matchedP && matchedP.time) {
                    const pairs = _shiftWinParsePairs(matchedP.time);
                    if (pairs.length) return { isOff: false, label: `${matchedP.code} ${pairs[0][2]}`, intervals: pairs };
                }
            }

            if (special && special.shiftTime) {
                const pairs = _shiftWinParsePairs(special.shiftTime);
                if (pairs.length) return { isOff: false, label: pairs.map(p => p[2]).join(','), intervals: pairs };
            }
            if (prof.fixedShiftTime) {
                const pairs = _shiftWinParsePairs(prof.fixedShiftTime);
                if (pairs.length) return { isOff: false, label: pairs.map(p => p[2]).join(','), intervals: pairs };
            }

            const idealRestPairs = _shiftWinParsePairs(prof.idealRestTime);
            if (isCleanRole && idealRestPairs.length >= 2) {
                return { isOff: false, label: '06:30-20:00', intervals: [[390, 1200, '06:30-20:00']] };
            }

            const defLabel = '06:00-22:00';
            const defStart = isCleanRole ? 390 : 420;
            return { isOff: false, label: defLabel, intervals: [[defStart, 1320, defLabel]] };
        };

        window.getSlotAssignedNamesLive = (dStr, locId, startStr, endStr) => {
            const domVals = window._tempGridValues || {};
            const cKey = `${dStr}_${locId}_${startStr}_${endStr}`;
            if (domVals[cKey] !== undefined) {
                return String(domVals[cKey] || '').split('\n').map(n => n.trim()).filter(Boolean).map(n => window.resolveMemberIdentity ? window.resolveMemberIdentity(n) : n);
            }
            const isCleanRole = window.currentMapRole === 'clean';
            const multiStore = (isCleanRole ? cleanMultiDaySchedules : csMultiDaySchedules) || {};
            const daySchedules = multiStore[dStr] || [];
            const [sH, sM] = startStr.split(':').map(Number);
            const [eH, eM] = endStr.split(':').map(Number);
            const sNum = sH * 60 + sM, eNum = eH * 60 + eM;
            const res = [];
            daySchedules.forEach(s => {
                if (s.locationId === locId) {
                    const [sh, sm] = s.start.split(':').map(Number);
                    const [eh, em] = s.end.split(':').map(Number);
                    if ((sh * 60 + sm) <= sNum && (eh * 60 + em) >= eNum) {
                        const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(s.name) : s.name;
                        if (!res.includes(canon)) res.push(canon);
                    }
                }
            });
            return res;
        };

        window._schedRefreshDates = window._schedRefreshDates || new Set();
        window._schedRefreshRaf = null;
        window.scheduleSchedulePaneRefresh = (dStr) => {
            window._schedRefreshDates.add(dStr);
            if (window._schedRefreshRaf) return;
            window._schedRefreshRaf = requestAnimationFrame(() => {
                window._schedRefreshRaf = null;
                const dates = Array.from(window._schedRefreshDates);
                window._schedRefreshDates.clear();
                dates.forEach(d => {
                    window.refreshRightExcelStationPane?.(d);
                });
                window.SmartSchedUI?.refreshSharedBannerOnly?.();
            });
        };

window.handleExcelRightCellClick = (dStr, locId, startStr, endStr, forcedMode = null, cellEl = null) => {
            if (window.isMobileSchedViewMode && window.isMobileSchedViewMode()) {
                const targetCanon = cellEl?.dataset?.cellCanon || '';
                window.toggleMobileSchedHighlight?.(targetCanon);
                return;
            }
            if (forcedMode === null && window._lastExcelPaintTs && (Date.now() - window._lastExcelPaintTs) < 400) {
                return;
            }
            if (activeGridMember === 'SPLITTER') {
                window.toggleSplitHour(dStr, locId, startStr);
                return;
            }
            if (!window.requireScheduleRoleAccess(null, 'edit')) return;

            if (window.excelRestBrushActive) {
                const targetPerson = cellEl?.dataset?.cellCanon || cellEl?.dataset?.trackCanon || '';
                if (!targetPerson) {
                    if (forcedMode === null) window.showToast('👉 請點擊或拖曳「有排班人員」的那一列來抹休息！', true);
                    return;
                }
                if (window.isProtectedFixedMemberBlocked(targetPerson)) {
                    if (forcedMode === null) window.showToast?.(`🔒 固定保護人員「${targetPerson}」班次僅限管理員修改`, true);
                    return;
                }
                if (forcedMode === null) {
                    window.captureAll5DayDomValues();
                }
                window.ensureDateSeededInTempGrid(dStr);
                window.SmartSched?.pushUndoDebounced?.('Excel抹休息');
                const isCleanRole = window.currentMapRole === 'clean';
                const rolePrefix = isCleanRole ? 'clean_' : 'cs_';
                let targetIntervals = [[startStr, endStr]];
                if (!isCleanRole) {
                    const startH = startStr.split(':')[0];
                    const endH = endStr.split(':')[0];
                    if (splitHoursState[`${rolePrefix}${dStr}_pt_7_${startStr}`]) {
                        targetIntervals = [[`${startH}:00`, `${startH}:30`], [`${startH}:30`, `${endH}:00`]];
                    }
                }
                const curRest = window.getSlotAssignedNamesLive(dStr, 'pt_7', targetIntervals[0][0], targetIntervals[0][1]).includes(targetPerson);
                const setRest = forcedMode !== null ? (forcedMode === 'assign') : !curRest;
                const homeLoc = cellEl?.dataset?.homeLoc || locId;

                targetIntervals.forEach(([s, e]) => {
                    const restKey = `${dStr}_pt_7_${s}_${e}`;
                    const restList = window.getSlotAssignedNamesLive(dStr, 'pt_7', s, e);
                    if (setRest) {
                        Object.keys(mapData.points || {}).forEach(lid => {
                            if (lid === 'pt_7') return;
                            const lk = `${dStr}_${lid}_${s}_${e}`;
                            const lList = window.getSlotAssignedNamesLive(dStr, lid, s, e);
                            if (lList.includes(targetPerson)) {
                                const nextStr = lList.filter(n => n !== targetPerson).join('\n');
                                window._tempGridValues[lk] = nextStr;
                                window.queueScheduleCellSync?.(dStr, lid, s, e, nextStr);
                            }
                        });
                        if (!restList.includes(targetPerson)) {
                            const nextRest = [...restList, targetPerson].join('\n');
                            window._tempGridValues[restKey] = nextRest;
                            window.queueScheduleCellSync?.(dStr, 'pt_7', s, e, nextRest);
                        }
                    } else {
                        const nextRest = restList.filter(n => n !== targetPerson).join('\n');
                        window._tempGridValues[restKey] = nextRest;
                        window.queueScheduleCellSync?.(dStr, 'pt_7', s, e, nextRest);
                        if (homeLoc && homeLoc !== 'pt_7') {
                            const hKey = `${dStr}_${homeLoc}_${s}_${e}`;
                            const hList = window.getSlotAssignedNamesLive(dStr, homeLoc, s, e);
                            if (!hList.includes(targetPerson)) {
                                const nextHome = [...hList, targetPerson].join('\n');
                                window._tempGridValues[hKey] = nextHome;
                                window.queueScheduleCellSync?.(dStr, homeLoc, s, e, nextHome);
                            }
                        }
                    }
                });

                window._hasUnsavedGridEdits = true;
                if (window.scheduleRightExcelStationPaneRefresh) {
                    window.scheduleRightExcelStationPaneRefresh(dStr);
                } else {
                    window.refreshRightExcelStationPane(dStr);
                }
                window.SmartSchedUI?.scheduleBannerRefresh?.();
                return;
            }

            if (!activeGridMember) {
                window.showToast('👉 請先點選左側人名、「抹休息」或「橡皮擦」當畫筆，再點擊此處排班！', true);
                return;
            }

            if (forcedMode === null) {
                window.captureAll5DayDomValues();
            }
            window.ensureDateSeededInTempGrid(dStr);
            window.SmartSched?.pushUndoDebounced?.('Excel總覽編輯');
            const isCleanRole = window.currentMapRole === 'clean';
            const rolePrefix = isCleanRole ? 'clean_' : 'cs_';

            let targetIntervals = [[startStr, endStr]];
            if (!isCleanRole) {
                const startH = startStr.split(':')[0];
                const endH = endStr.split(':')[0];
                const isSplit = !!splitHoursState[`${rolePrefix}${dStr}_${locId}_${startStr}`];
                if (isSplit) {
                    targetIntervals = [[`${startH}:00`, `${startH}:30`], [`${startH}:30`, `${endH}:00`]];
                }
            }

            const canon = activeGridMember === 'ERASER'
                ? 'ERASER'
                : (window.resolveMemberIdentity ? window.resolveMemberIdentity(activeGridMember) : activeGridMember);

            const curFirstList = window.getSlotAssignedNamesLive(dStr, locId, targetIntervals[0][0], targetIntervals[0][1]);
            const shouldAssign = forcedMode !== null
                ? (forcedMode === 'assign')
                : (canon !== 'ERASER' && !curFirstList.includes(canon));

            const cellCanon = cellEl?.dataset?.cellCanon || '';
            const actualLoc = cellEl?.dataset?.actualLoc || locId;

            if (canon !== 'ERASER' && window.isProtectedFixedMemberBlocked(canon)) {
                if (forcedMode === null) window.showToast?.(`🔒 固定保護人員「${canon}」班次僅限管理員修改`, true);
                return;
            }
            if (canon === 'ERASER' && cellCanon && window.isProtectedFixedMemberBlocked(cellCanon)) {
                if (forcedMode === null) window.showToast?.(`🔒 固定保護人員「${cellCanon}」班次僅限管理員修改`, true);
                return;
            }

            targetIntervals.forEach(([s, e]) => {
                const k = `${dStr}_${locId}_${s}_${e}`;
                const curList = window.getSlotAssignedNamesLive(dStr, locId, s, e);
                if (canon === 'ERASER') {
                    if (cellCanon && actualLoc && actualLoc !== locId) {
                        const aKey = `${dStr}_${actualLoc}_${s}_${e}`;
                        const aList = window.getSlotAssignedNamesLive(dStr, actualLoc, s, e);
                        const nextA = aList.filter(n => n !== cellCanon).join('\n');
                        window._tempGridValues[aKey] = nextA;
                        window.queueScheduleCellSync?.(dStr, actualLoc, s, e, nextA);
                    } else if (cellCanon) {
                        const nextCur = curList.filter(n => n !== cellCanon).join('\n');
                        window._tempGridValues[k] = nextCur;
                        window.queueScheduleCellSync?.(dStr, locId, s, e, nextCur);
                    } else {
                        window._tempGridValues[k] = '';
                        window.queueScheduleCellSync?.(dStr, locId, s, e, '');
                    }
                } else if (!shouldAssign) {
                    const nextCur = curList.filter(n => n !== canon).join('\n');
                    window._tempGridValues[k] = nextCur;
                    window.queueScheduleCellSync?.(dStr, locId, s, e, nextCur);
                } else {
                    Object.keys(mapData.points || {}).forEach(otherLoc => {
                        if (otherLoc === locId) return;
                        const oKey = `${dStr}_${otherLoc}_${s}_${e}`;
                        const oList = window.getSlotAssignedNamesLive(dStr, otherLoc, s, e);
                        if (oList.includes(canon)) {
                            const nextO = oList.filter(n => n !== canon).join('\n');
                            window._tempGridValues[oKey] = nextO;
                            window.queueScheduleCellSync?.(dStr, otherLoc, s, e, nextO);
                        }
                    });
                    if (!curList.includes(canon)) {
                        const nextCur = [...curList, canon].join('\n');
                        window._tempGridValues[k] = nextCur;
                        window.queueScheduleCellSync?.(dStr, locId, s, e, nextCur);
                    }
                }
            });

window._hasUnsavedGridEdits = true;
            window.scheduleSchedulePaneRefresh(dStr);
        };

window.splitLeftPaneMode = (() => {
            const saved = getLocal('work_cache_sched_left_mode', 'station');
            return ['station', 'excel'].includes(saved) ? saved : 'station';
        })(); // 'station' | 'excel'
        window.splitRightPaneMode = (() => {
            const saved = getLocal('work_cache_sched_right_mode', (getLocal('work_cache_right_station_style', 'excel') === 'classic' ? 'station' : 'excel'));
            return ['station', 'excel'].includes(saved) ? saved : 'excel';
        })();
        window.excelRestBrushActive = false;
        window._seededTempDates = window._seededTempDates || {};

        window.setSplitPaneMode = (side, mode) => {
            const validModes = ['station', 'excel'];
            const nextMode = validModes.includes(mode) ? mode : 'station';
            if (side === 'left' && window.splitLeftPaneMode === nextMode) return;
            if (side === 'right' && window.splitRightPaneMode === nextMode) return;

            window.captureAll5DayDomValues();
            window.get5DayScheduleDates().forEach(d => window.ensureDateSeededInTempGrid(d.dateStr));

            if (side === 'left') {
                window.splitLeftPaneMode = nextMode;
                safeSetLocal('work_cache_sched_left_mode', nextMode);
            } else {
                window.splitRightPaneMode = nextMode;
                safeSetLocal('work_cache_sched_right_mode', nextMode);
            }
            window._pendingSchedAnchor = window.captureScheduleViewportAnchor();
            window.renderScheduleManager(true);
        };

        window.toggleExcelRestBrush = () => {
            window.excelRestBrushActive = !window.excelRestBrushActive;
            if (window.excelRestBrushActive) {
                activeGridMember = null;
            }
            document.querySelectorAll('.excel-rest-brush-btn').forEach(b => {
                b.className = window.excelRestBrushActive
                    ? 'excel-rest-brush-btn px-2 py-0.5 rounded-md text-[10px] font-black border transition-all inline-flex items-center gap-1 active:scale-95 bg-emerald-600 text-white border-emerald-700 ring-2 ring-emerald-300 shadow-xs'
                    : 'excel-rest-brush-btn px-2 py-0.5 rounded-md text-[10px] font-black border transition-all inline-flex items-center gap-1 active:scale-95 bg-[#cbead6] text-[#14532d] border-[#82c59a] hover:bg-[#b5dfc4]';
            });
        };

        window.ensureDateSeededInTempGrid = (dStr) => {
            window._tempGridValues = window._tempGridValues || {};
            window._seededTempDates = window._seededTempDates || {};
            if (window._seededTempDates[dStr]) return;
            window._seededTempDates[dStr] = true;

            const isCleanRole = window.currentMapRole === 'clean';
            const rolePrefix = isCleanRole ? 'clean_' : 'cs_';
            const multiStore = (isCleanRole ? cleanMultiDaySchedules : csMultiDaySchedules) || {};
            const daySchedules = multiStore[dStr] || [];
            const slots = isCleanRole
                ? (window.getCleanScheduleSlots ? window.getCleanScheduleSlots() : [])
                : Array.from({ length: 16 }, (_, i) => ({ start: `${pad(i + 6)}:00`, end: `${pad(i + 7)}:00` }));

            Object.keys(mapData.points || {}).forEach(locId => {
                slots.forEach(slot => {
                    const [sH, sM] = slot.start.split(':').map(Number);
                    const [eH, eM] = slot.end.split(':').map(Number);
                    const isSplit = !isCleanRole && !!splitHoursState[`${rolePrefix}${dStr}_${locId}_${slot.start}`];
                    const subIntervals = isSplit
                        ? [[`${pad(sH)}:00`, `${pad(sH)}:30`], [`${pad(sH)}:30`, `${pad(eH)}:00`]]
                        : [[slot.start, slot.end]];

                    subIntervals.forEach(([subS, subE]) => {
                        const k = `${dStr}_${locId}_${subS}_${subE}`;
                        if (window._tempGridValues[k] !== undefined) return;
                        const [subSH, subSM] = subS.split(':').map(Number);
                        const [subEH, subEM] = subE.split(':').map(Number);
                        const sNum = subSH * 60 + subSM;
                        const eNum = subEH * 60 + subEM;
                        const names = [];
                        daySchedules.forEach(s => {
                            if (s.locationId === locId) {
                                const [sh, sm] = s.start.split(':').map(Number);
                                const [eh, em] = s.end.split(':').map(Number);
                                if ((sh * 60 + sm) <= sNum && (eh * 60 + em) >= eNum) {
                                    const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(s.name) : s.name;
                                    if (!names.includes(canon)) names.push(canon);
                                }
                            }
                        });
                        window._tempGridValues[k] = names.join('\n');
                    });
                });
            });
        };

        window.refreshRightExcelStationPane = (dStr) => {
            document.querySelectorAll(`[data-excel-pane="${dStr}"]`).forEach(host => {
                host.innerHTML = window.buildExcelStyleStationTableHtml(dStr);
            });
            window.refreshCleanHeadcountUI?.(dStr);
        };

        window.buildExcelStyleStationTableHtml = (dStr) => {
            const isCleanRole = window.currentMapRole === 'clean';
            const rolePrefix = isCleanRole ? 'clean_' : 'cs_';
            const isToday = dStr === getNowInputStrs().date;
            const curTotalMins = window.getNow().getHours() * 60 + window.getNow().getMinutes();

            const slots = isCleanRole
                ? (window.getCleanScheduleSlots ? window.getCleanScheduleSlots() : [])
                : Array.from({ length: 16 }, (_, i) => ({ start: `${pad(i + 6)}:00`, end: `${pad(i + 7)}:00` }));

            const stationConfigs = isCleanRole
                ? [
                    { id: 'pt_8', label: "花園仔男廁Little garden Men's toilet", short: '花園仔男廁', minTracks: 1 },
                    { id: 'pt_9', label: "花園仔女廁+傷健廁所Little garden Women's & Accessible toilet", short: '花園仔女廁+傷健', minTracks: 1 },
                    { id: 'pt_3', label: "花園仔Little garden public area", short: '花園仔', minTracks: 1 },
                    { id: 'pt_4', label: "街市G層地面Ground floor public area", short: '街市G層地面', minTracks: 4 },
                    { id: 'pt_1', label: "街市一樓+廁所First floor public area + toilet", short: '街市一樓+廁所', minTracks: 1 },
                    { id: 'pt_6', label: "機動On standby", short: '機動', minTracks: 4 }
                ]
                : [
                    { id: 'pt_3', label: "花園仔Little garden public area", short: '花園仔', minTracks: 1 },
                    { id: 'pt_4', label: "魚檔Fish stalls", short: '魚檔', minTracks: 1 },
                    { id: 'pt_5', label: "整體巡邏General patrol", short: '整體巡邏', minTracks: 1 },
                    { id: 'pt_1', label: "客服室Customer service office", short: '客服室', minTracks: 3 }
                ];

            const stationIds = stationConfigs.map(s => s.id);
            const allQueryLocs = [...stationIds, 'pt_7'];
            const shortNameMap = {};
            stationConfigs.forEach(s => { shortNameMap[s.id] = s.short; });

            const toMins = (t) => {
                const [h, m] = String(t || '00:00').split(':').map(Number);
                return (h || 0) * 60 + (m || 0);
            };
            const stripZero = (t) => String(t || '').replace(/^0(\d:)/, '$1');
            const getDispLabel = (canon) => {
                const prof = window.getMemberProfile ? window.getMemberProfile(canon) : null;
                if (prof && prof.residency === '外地' && prof.id && prof.id.trim()) return prof.id.trim();
                return canon;
            };

            const personTimeline = new Map(); // canon -> Array(slots.length)
            slots.forEach((slot, sIdx) => {
                allQueryLocs.forEach(locId => {
                    let names = [];
                    if (!isCleanRole) {
                        const startH = slot.start.split(':')[0];
                        const endH = slot.end.split(':')[0];
                        const isSplit = !!splitHoursState[`${rolePrefix}${dStr}_${locId}_${slot.start}`];
                        if (isSplit) {
                            names = Array.from(new Set([
                                ...window.getSlotAssignedNamesLive(dStr, locId, `${startH}:00`, `${startH}:30`),
                                ...window.getSlotAssignedNamesLive(dStr, locId, `${startH}:30`, `${endH}:00`)
                            ]));
                        } else {
                            names = window.getSlotAssignedNamesLive(dStr, locId, slot.start, slot.end);
                        }
                    } else {
                        names = window.getSlotAssignedNamesLive(dStr, locId, slot.start, slot.end);
                    }

                    names.forEach(raw => {
                        const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(raw) : raw;
                        if (!canon || canon === '休') return;
                        if (!personTimeline.has(canon)) personTimeline.set(canon, Array(slots.length).fill(null));
                        const arr = personTimeline.get(canon);
                        if (arr[sIdx] !== 'pt_7') arr[sIdx] = locId;
                    });
                });
            });

            const blocksByStation = {};
            stationIds.forEach(id => { blocksByStation[id] = []; });

            personTimeline.forEach((arr, canon) => {
                const disp = getDispLabel(canon);
                const segments = [];
                let cur = null;

                arr.forEach((locId, idx) => {
                    if (!locId) {
                        if (cur) { segments.push(cur); cur = null; }
                        return;
                    }
                    const dur = Math.max(30, toMins(slots[idx].end) - toMins(slots[idx].start));
                    if (cur && cur.locId === locId) {
                        cur.endIdx = idx;
                        cur.endTime = slots[idx].end;
                        cur.mins += dur;
                    } else {
                        if (cur) segments.push(cur);
                        cur = { locId, startIdx: idx, endIdx: idx, startTime: slots[idx].start, endTime: slots[idx].end, mins: dur };
                    }
                });
                if (cur) segments.push(cur);

                const minsByLoc = {};
                segments.forEach(seg => {
                    if (seg.locId !== 'pt_7') minsByLoc[seg.locId] = (minsByLoc[seg.locId] || 0) + seg.mins;
                });
                let homeLoc = null, maxM = -1;
                if (isCleanRole && (minsByLoc['pt_6'] || 0) >= 240) {
                    homeLoc = 'pt_6';
                } else {
                    Object.entries(minsByLoc).forEach(([lid, m]) => {
                        if (m > maxM) { maxM = m; homeLoc = lid; }
                    });
                }
                if (!homeLoc) homeLoc = stationIds[stationIds.length - 1];

                const stationPieces = {}; // locId -> Array of { startIdx, endIdx, kind, disp, restRange, coverTarget }
                const pushPiece = (targetLoc, piece) => {
                    if (!stationPieces[targetLoc]) stationPieces[targetLoc] = [];
                    stationPieces[targetLoc].push(piece);
                };

                segments.forEach((seg, segIdx) => {
                    if (seg.locId === 'pt_7') {
                        const prevWork = segments.slice(0, segIdx).reverse().find(x => x.locId !== 'pt_7');
                        const nextWork = segments.slice(segIdx + 1).find(x => x.locId !== 'pt_7');
                        const hostLoc = (prevWork && prevWork.locId === homeLoc) || (nextWork && nextWork.locId === homeLoc)
                            ? homeLoc
                            : (prevWork?.locId || nextWork?.locId || homeLoc);
pushPiece(hostLoc, {
                            startIdx: seg.startIdx,
                            endIdx: seg.endIdx,
                            kind: 'rest',
                            canon,
                            actualLoc: 'pt_7',
                            disp,
                            restRange: `(${stripZero(seg.startTime)}-<br>${stripZero(seg.endTime)})`
                        });
                    } else if (seg.locId !== homeLoc && seg.mins <= 120 && blocksByStation[homeLoc]) {
                        pushPiece(homeLoc, {
                            startIdx: seg.startIdx,
                            endIdx: seg.endIdx,
                            kind: 'cover',
                            canon,
                            actualLoc: seg.locId,
                            disp,
                            coverTarget: shortNameMap[seg.locId] || ''
                        });
                    } else {
                        pushPiece(seg.locId, {
                            startIdx: seg.startIdx,
                            endIdx: seg.endIdx,
                            kind: 'work',
                            canon,
                            actualLoc: seg.locId,
                            disp
                        });
                    }
                });

                Object.entries(stationPieces).forEach(([locId, pieces]) => {
                    if (!blocksByStation[locId]) return;
                    pieces.sort((a, b) => a.startIdx - b.startIdx);
                    pieces.forEach((p, pIdx) => {
                        const prevP = pieces[pIdx - 1];
                        p.isFirstSlotPink = (p.kind !== 'rest') && (!prevP || prevP.endIdx + 1 < p.startIdx);
                    });
                    blocksByStation[locId].push({
                        canon,
                        disp,
                        firstSlot: pieces[0].startIdx,
                        pieces
                    });
                });
            });

            const headerCellsHtml = slots.map(slot => {
                const [sH, sM] = slot.start.split(':').map(Number);
                const [eH, eM] = slot.end.split(':').map(Number);
                const isCur = isToday && curTotalMins >= (sH * 60 + sM) && curTotalMins < (eH * 60 + eM);
                const isMajorClean = isCleanRole
                    ? ((slot.start >= '13:30' && slot.end <= '15:30') || (slot.start >= '19:30' && slot.end <= '22:00'))
                    : ((slot.start >= '13:00' && slot.end <= '15:00') || (slot.start >= '19:00' && slot.end <= '22:00'));

                const colW = isCleanRole
                    ? (slot.start === '20:00' ? 'w-[56px] min-w-[56px]' : 'w-[44px] min-w-[44px]')
                    : 'w-[52px] min-w-[52px]';
                const textCls = isCur
                    ? 'bg-sky-600 text-white'
                    : (isMajorClean ? 'bg-white text-red-600 font-black' : 'bg-white text-slate-800 font-bold');

                return `<th class="border border-slate-500 p-0.5 text-center align-middle font-mono text-[9.5px] leading-tight ${colW} ${textCls}">
                    <div>${slot.start}</div>
                    <div>${slot.end}</div>
                </th>`;
            }).join('');

            const stationBlocksHtml = stationConfigs.map((cfg, cfgIdx) => {
                const blocks = (blocksByStation[cfg.id] || []).sort((a, b) => a.firstSlot - b.firstSlot);
                const tracks = []; // 每個 track 為 Array(slots.length)

                blocks.forEach(blk => {
                    let targetTrack = tracks.find(tr =>
                        blk.pieces.every(p => {
                            for (let i = p.startIdx; i <= p.endIdx; i++) {
                                if (tr[i]) return false;
                            }
                            return true;
                        })
                    );
                    if (!targetTrack) {
                        targetTrack = Array(slots.length).fill(null);
                        tracks.push(targetTrack);
                    }
if (!targetTrack._ownerCanon) {
                        targetTrack._ownerCanon = blk.canon;
                        targetTrack._homeLoc = cfg.id;
                    }
                    blk.pieces.forEach(p => {
                        for (let i = p.startIdx; i <= p.endIdx; i++) {
                            targetTrack[i] = {
                                ...p,
                                isSegStart: i === p.startIdx,
                                segSpan: p.endIdx - p.startIdx + 1
                            };
                        }
                    });
                });

                while (tracks.length < cfg.minTracks) {
                    tracks.push(Array(slots.length).fill(null));
                }

                const isMultiTrack = tracks.length > 1;
                const totalSubRows = tracks.length * 2;
                let blockHtml = '';

                if (cfgIdx > 0) {
                    blockHtml += `<tr class="h-[6px] bg-white"><td colspan="${slots.length + 1}" class="p-0 border-0 bg-white"></td></tr>`;
                }

                tracks.forEach((trSlots, trIdx) => {
                    const isFirstTrack = trIdx === 0;
                    const isLastTrack = trIdx === tracks.length - 1;

                    let personCellsHtml = '';
                    trSlots.forEach((cell, sIdx) => {
                        const slot = slots[sIdx];
                        const isLastCol = sIdx === slots.length - 1;
                        const rightBorder = isLastCol ? 'border-r-2 border-r-black' : 'border-r border-r-slate-400';
                        const topBorder = isFirstTrack ? 'border-t-2 border-t-black' : 'border-t border-t-slate-400';

                        let bgCls = 'bg-white hover:bg-amber-50/60';
                        let contentHtml = '&nbsp;';

if (cell) {
                            if (cell.kind === 'rest') {
                                bgCls = 'bg-[#7cb342] text-slate-950 font-black';
                                contentHtml = cell.isSegStart
                                    ? `<div class="leading-[1.05] text-[8.5px] whitespace-nowrap">${window.esc(cell.disp)}<br><span class="font-mono text-[8px] leading-[1.05]">${cell.restRange}</span></div>`
                                    : `<div class="leading-tight text-[9px] truncate">${window.esc(cell.disp)}</div>`;
                            } else {
                                bgCls = cell.isSegStart && cell.isFirstSlotPink
                                    ? 'bg-[#f9d6d5] text-slate-900 font-bold'
                                    : (isMultiTrack ? 'bg-[#e3f2fd] text-slate-900 font-bold' : 'bg-white text-slate-900 font-bold');
                                contentHtml = `<div class="leading-tight text-[9px] truncate">${window.esc(cell.disp)}</div>`;
                            }
                        }

                        const trackCanon = cell?.canon || trSlots._ownerCanon || '';
                        const trackHomeLoc = trSlots._homeLoc || cfg.id;
                        const cellTitle = `${cfg.short} ${slot.start}-${slot.end}${cell ? '：' + cell.disp : ' (點擊或拖曳排入)'}`;
                        personCellsHtml += `<td data-excel-cell="1" data-date="${dStr}" data-loc="${cfg.id}" data-start="${slot.start}" data-end="${slot.end}" data-cell-canon="${cell ? window.escAttr(cell.canon || '') : ''}" data-track-canon="${window.escAttr(trackCanon)}" data-home-loc="${trackHomeLoc}" data-actual-loc="${cell ? (cell.actualLoc || cfg.id) : cfg.id}"
                            onclick="window.handleExcelRightCellClick('${dStr}', '${cfg.id}', '${slot.start}', '${slot.end}', null, this)"
                            class="${topBorder} ${rightBorder} border-b border-b-slate-400 ${bgCls} h-[32px] px-0.5 text-center align-middle cursor-pointer select-none transition-colors overflow-hidden"
                            title="${window.escAttr(cellTitle)}">${contentHtml}</td>`;
                    });

                    blockHtml += `<tr>
                        ${isFirstTrack ? `<td rowspan="${totalSubRows}" class="sticky left-0 z-20 bg-white border-2 border-black p-1 text-center align-middle font-bold text-[9.5px] leading-snug text-slate-900 w-[86px] min-w-[86px] max-w-[86px] break-words">${window.esc(cfg.label)}</td>` : ''}
                        ${personCellsHtml}
                    </tr>`;

                    let subCellsHtml = '';
                    const bottomBorder = isLastTrack ? 'border-b-2 border-b-black' : 'border-b border-b-slate-500';
                    let sIdx = 0;
                    while (sIdx < slots.length) {
                        const cell = trSlots[sIdx];
                        if (cell && cell.kind === 'cover' && cell.isSegStart) {
                            const span = cell.segSpan || 1;
                            const isEndBlock = (sIdx + span) >= slots.length;
                            const rBorder = isEndBlock ? 'border-r-2 border-r-black' : 'border-r border-r-slate-400';
                            subCellsHtml += `<td colspan="${span}" class="${bottomBorder} ${rBorder} bg-white h-[12px] px-0.5 text-center align-middle text-[8.5px] font-black text-red-600 leading-none whitespace-nowrap">${window.esc(cell.coverTarget)}</td>`;
                            sIdx += span;
                        } else {
                            const isLastCol = sIdx === slots.length - 1;
                            const rBorder = isLastCol ? 'border-r-2 border-r-black' : 'border-r border-r-slate-400';
                            subCellsHtml += `<td class="${bottomBorder} ${rBorder} bg-white h-[12px] p-0"></td>`;
                            sIdx++;
                        }
                    }

                    blockHtml += `<tr>${subCellsHtml}</tr>`;
                });

                return blockHtml;
            }).join('');

            return `
                <table class="sched-excel-compact-table w-full text-center border-collapse bg-white">
                    <thead>
                        <tr>
                            <th class="sticky left-0 z-30 bg-white border-2 border-black p-1 text-center align-middle font-black text-[9.5px] text-slate-900 w-[86px] min-w-[86px] max-w-[86px]">
                                ${isCleanRole ? '清潔崗位/時間' : '客服崗位/時間'}
                            </th>
                            ${headerCellsHtml}
                        </tr>
                    </thead>
                    <tbody>${stationBlocksHtml}</tbody>
                </table>`;
        };

        // === 清潔排班夠不夠人提醒（06:30–08:00／19:00–20:00 需 8 人，20:00–22:00 需 6 人，其他時段需 10 人） ===
        window.getCleanRequiredHeadcount = (startStr) => {
            const [h, m] = String(startStr || '0:0').split(':').map(Number);
            const sTot = (h || 0) * 60 + (m || 0);
            if (sTot >= 360 && sTot < 480) return 8;    // 06:00 - 08:00
            if (sTot >= 1140 && sTot < 1200) return 8;  // 19:00 - 20:00
            if (sTot >= 1200 && sTot < 1320) return 6;  // 20:00 - 22:00
            return 10;                                  // 08:00 - 19:00
        };

        window.computeCleanDayHeadcountSummary = (dStr) => {
            const slots = window.getCleanScheduleSlots ? window.getCleanScheduleSlots() : [];
            const daySchedules = (cleanMultiDaySchedules || {})[dStr] || [];
            const domVals = window._tempGridValues || {};
            const baseLocIds = ['pt_8', 'pt_9', 'pt_3', 'pt_4', 'pt_1', 'pt_6', 'pt_7'];
            const extraLocIds = Object.keys((mapData && mapData.points) || {});
            const locIds = Array.from(new Set([...baseLocIds, ...extraLocIds]));

            // 預先單次解析當日所有班次並依 locationId 分桶，將複雜度從 O(S×L×D) 降至 O(D + S×L)
            const parsedByLoc = new Map();
            for (let i = 0; i < daySchedules.length; i++) {
                const s = daySchedules[i];
                if (!s || !s.locationId || !s.name || !s.start || !s.end) continue;
                const [sh, sm] = s.start.split(':').map(Number);
                const [eh, em] = s.end.split(':').map(Number);
                const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(String(s.name).trim()) : String(s.name).trim();
                if (!canon) continue;
                let bucket = parsedByLoc.get(s.locationId);
                if (!bucket) { bucket = []; parsedByLoc.set(s.locationId, bucket); }
                bucket.push({ sM: (sh || 0) * 60 + (sm || 0), eM: (eh || 0) * 60 + (em || 0), canon });
            }

            const details = slots.map(slot => {
                const [sH, sM] = slot.start.split(':').map(Number);
                const [eH, eM] = slot.end.split(':').map(Number);
                const sTot = sH * 60 + sM, eTot = eH * 60 + eM;
                const req = window.getCleanRequiredHeadcount(slot.start);
                const workSet = new Set();
                const restSet = new Set();

                for (let li = 0; li < locIds.length; li++) {
                    const locId = locIds[li];
                    const cKey = `${dStr}_${locId}_${slot.start}_${slot.end}`;
                    if (domVals[cKey] !== undefined) {
                        const rawVal = String(domVals[cKey] || '');
                        if (rawVal) {
                            const parts = rawVal.split('\n');
                            for (let pi = 0; pi < parts.length; pi++) {
                                const raw = parts[pi].trim();
                                if (!raw) continue;
                                const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(raw) : raw;
                                if (!canon) continue;
                                if (locId === 'pt_7') restSet.add(canon);
                                else workSet.add(canon);
                            }
                        }
                    } else {
                        const bucket = parsedByLoc.get(locId);
                        if (bucket) {
                            for (let bi = 0; bi < bucket.length; bi++) {
                                const item = bucket[bi];
                                if (item.sM <= sTot && item.eM >= eTot) {
                                    if (locId === 'pt_7') restSet.add(item.canon);
                                    else workSet.add(item.canon);
                                }
                            }
                        }
                    }
                }

                const unionSet = new Set([...workSet, ...restSet]);
                const workCount = workSet.size;
                const restCount = restSet.size;
                const totalCount = unionSet.size;
                const diffWork = workCount - req;
                const isOk = workCount >= req;
                const isCoveredByRest = !isOk && totalCount >= req;
                const isShort = totalCount < req;

                return {
                    start: slot.start,
                    end: slot.end,
                    sTot,
                    eTot,
                    req,
                    workCount,
                    restCount,
                    totalCount,
                    shortWork: Math.max(0, req - workCount),
                    shortTotal: Math.max(0, req - totalCount),
                    diffWork,
                    isOk,
                    isCoveredByRest,
                    isShort
                };
            });

            const trueShortSlots = details.filter(d => d.isShort);
            const restGapSlots = details.filter(d => d.isCoveredByRest);
            const shortSlots = details.filter(d => !d.isOk);

            const mergeRanges = (list) => {
                const ranges = [];
                list.forEach(item => {
                    const last = ranges[ranges.length - 1];
                    if (last && last.end === item.start && last.shortTotal === item.shortTotal) {
                        last.end = item.end;
                    } else {
                        ranges.push({ ...item });
                    }
                });
                return ranges;
            };

            return {
                dStr,
                details,
                shortSlots,
                trueShortSlots,
                restGapSlots,
                shortRanges: mergeRanges(trueShortSlots),
                restGapRanges: mergeRanges(restGapSlots)
            };
        };

        window.buildCleanHeadcountBadgeHtml = (dStr) => {
            const sum = window.computeCleanDayHeadcountSummary(dStr);
            const ranges = sum.shortRanges;

            if (!ranges.length) {
                return `<button type="button" data-clean-hc-badge="${dStr}" onclick="window.openCleanHeadcountDetailModal('${dStr}')" title="所有時段人數皆已達標（06:30–08:00／19:00–20:00 需 8 人，20:00–22:00 需 6 人，其餘 10 人）" class="text-[11px] font-black text-emerald-700 hover:underline cursor-pointer whitespace-nowrap">✓ 人數足夠</button>`;
            }
            const shortLine = ranges.map(r => `${r.start}-${r.end} 缺${r.shortTotal}`).join(' · ');
            return `<button type="button" data-clean-hc-badge="${dStr}" onclick="window.openCleanHeadcountDetailModal('${dStr}')" title="點擊查看完整人數明細（06:30–08:00／19:00–20:00 需 8 人，20:00–22:00 需 6 人，其餘 10 人）" class="text-[11px] font-black text-rose-600 hover:underline cursor-pointer truncate max-w-[60vw] text-right">${window.esc(`⚠ 缺人：${shortLine}`)}</button>`;
        };

        window.refreshCleanHeadcountUI = (dStr) => {
            if (window.currentMapRole !== 'clean' || !dStr) return;
            const badgeEl = document.querySelector(`[data-clean-hc-badge="${dStr}"]`);
            if (badgeEl) {
                badgeEl.outerHTML = window.buildCleanHeadcountBadgeHtml(dStr);
            }
        };

        window.openCleanHeadcountDetailModal = (dStr) => {
            document.getElementById('cleanHeadcountDetailModal')?.remove();
            const sum = window.computeCleanDayHeadcountSummary(dStr);
            const issueRanges = sum.shortRanges;
            const bodyHtml = issueRanges.length === 0
                ? `<div class="py-6 text-center space-y-1.5">
                        <div class="w-10 h-10 mx-auto rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center font-black text-lg">✓</div>
                        <div class="text-sm font-black text-emerald-700">全日各時段人數皆已足夠</div>
                        <div class="text-[11px] font-bold text-slate-500">06:30–08:00 與 19:00–20:00 達 8 人，20:00–22:00 達 6 人，其餘達 10 人</div>
                   </div>`
                : `<div class="space-y-1.5 max-h-[55dvh] overflow-y-auto pr-0.5 scrollbar-hide">
                    ${issueRanges.map(item => `
                        <div class="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border bg-rose-50 border-rose-200">
                            <div>
                                <div class="font-mono text-xs font-black text-slate-800">${item.start}–${item.end}</div>
                                <div class="text-[10.5px] font-bold text-slate-500 mt-0.5">總人數 ${item.totalCount} 人（在崗 ${item.workCount}${item.restCount ? ` · 休息 ${item.restCount}` : ''}）</div>
                            </div>
                            <div class="text-right shrink-0">
                                <div class="font-mono text-xs font-black text-rose-700">${item.totalCount}/${item.req}</div>
                                <div class="text-[10px] font-black text-rose-600">缺 ${item.shortTotal} 人</div>
                            </div>
                        </div>`).join('')}
                   </div>`;

            const modalHtml = `
            <div id="cleanHeadcountDetailModal" class="fixed inset-0 bg-slate-900/45 backdrop-blur-[2px] z-[10600] flex items-center justify-center p-4" onclick="if(event.target===this) this.remove()">
                <div class="bg-[#faf8f4] border border-[#e5dfd3] rounded-2xl w-full max-w-[340px] shadow-2xl overflow-hidden animate-pop-in" onclick="event.stopPropagation()">
                    <div class="px-4 py-3 bg-white border-b border-[#e8e2d6] flex items-center justify-between">
                        <div>
                            <h3 class="text-sm font-black text-slate-800">清潔人數檢查</h3>
                            <p class="text-[10.5px] font-bold text-slate-400 mt-0.5">${window.esc(dStr)} · 06:30–08:00／19:00–20:00 8人 · 20:00–22:00 6人 · 其餘 10人</p>
                        </div>
                        <button type="button" onclick="document.getElementById('cleanHeadcountDetailModal')?.remove()" class="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center font-black cursor-pointer">×</button>
                    </div>
                    <div class="p-3.5 space-y-2.5">${bodyHtml}</div>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
        };

        window.renderScheduleManager = (skipDomCapture = false) => {
            if (!window.canCurrentUserViewScheduleRole('clean') && !window.canCurrentUserViewScheduleRole('cs')) {
                window.closeScheduleManager?.();
                return;
            }
            if (window.currentMapRole !== 'clean' && !window.canCurrentUserViewScheduleRole('cs')) {
                window.currentMapRole = 'clean';
            }
            window.ensureScheduleScrollbarStyle();
            const list = $('scheduleManageList');
            if (!list) return;

            const modalEl = $('scheduleManageModal');
            if (modalEl) modalEl.classList.add('!p-0');
            const modalInnerCard = modalEl?.firstElementChild;
            if (modalInnerCard) {
                modalInnerCard.classList.add('!w-screen', '!max-w-none', '!h-screen', '!max-h-none', '!rounded-none', '!border-0');
            }

const existingScrollArea = document.getElementById('scheduleGridScrollArea');
            const viewportAnchor = window._pendingSchedAnchor || window.captureScheduleViewportAnchor();
            window._pendingSchedAnchor = null;
            const savedScrollTop = (existingScrollArea && existingScrollArea.scrollTop > 0)
                ? existingScrollArea.scrollTop
                : (window._lastSchedScrollTop || 0);
            const savedHorizScrolls = {};
            document.querySelectorAll('[id^="sched-day-card-"]').forEach(card => {
                const rWrap = card.querySelector('[id^="right-scroll-"]') || card.querySelector('[id^="left-scroll-"]') || card.querySelector('.overflow-x-auto');
                if (rWrap) savedHorizScrolls[card.id] = rWrap.scrollLeft;
            });

            const isCleanRole = window.currentMapRole === 'clean';
            const roleKey = isCleanRole ? 'clean' : 'cs';
            if (!skipDomCapture && existingScrollArea && window._lastRenderedRoleKey === roleKey && window._tempGridValues) {
                window.captureAll5DayDomValues();
            }
            window._lastRenderedRoleKey = roleKey;

            const rolePrefix = isCleanRole ? 'clean_' : 'cs_';
            const multiStore = (isCleanRole ? cleanMultiDaySchedules : csMultiDaySchedules) || {};

            let domVals = window._tempGridValues || {};
            const curTotalMins = window.getNow().getHours() * 60 + window.getNow().getMinutes();

            const cleanSlots = window.getCleanScheduleSlots ? window.getCleanScheduleSlots() : [];
            const csTimeSlots = Array.from({length: 16}, (_, i) => `${pad(i + 6)}:00-${pad(i + 7)}:00`);
            const validCountSlots = ['13:00-14:00', '14:00-15:00', '19:00-20:00', '20:00-21:00', '21:00-22:00'];

            if (!mapData || !mapData.points || Object.keys(mapData.points).length === 0) {
                mapData = { points: JSON.parse(JSON.stringify(isCleanRole ? defaultCleanMapPoints : defaultMapPoints)) };
            }

            const order = ['pt_8', 'pt_9', 'pt_3', 'pt_4', 'pt_5', 'pt_1', 'pt_2', 'pt_6', 'pt_10', 'pt_7'];
            let sortedLocs = Object.entries(mapData.points || {}).sort(([a], [b]) => (order.indexOf(a) === -1 ? 999 : order.indexOf(a)) - (order.indexOf(b) === -1 ? 999 : order.indexOf(b)));

            const fiveDays = window.get5DayScheduleDates();
            const isMobileVp = window.isMobileSchedViewport ? window.isMobileSchedViewport() : false;
            const rawLayout = window.scheduleViewLayout || 'station';
            const baseLayoutMode = ['split', 'station', 'excel'].includes(rawLayout) ? rawLayout : 'station';
            if (window.scheduleViewLayout !== baseLayoutMode) window.scheduleViewLayout = baseLayoutMode;
            const layoutMode = (isMobileVp && baseLayoutMode === 'split' && !window._mobileAllowSplit) ? 'station' : baseLayoutMode;
            const isStation = layoutMode === 'station';
            const isStationCards = isStation && window.SmartSchedUI?.subView === 'cards';
            const isSplit = layoutMode === 'split';
            const activeSmartDate = window.SmartSchedUI ? window.SmartSchedUI.getActiveDateStr() : getNowInputStrs().date;
            const daysToRender = (!isStationCards && window.SmartSchedUI?.classicSingleDayMode)
                ? fiveDays.filter(d => d.dateStr === activeSmartDate)
                : fiveDays;
            const effectiveDays = daysToRender.length ? daysToRender : fiveDays;

            const curScope = (isStation && window.SmartSchedUI?.dragScope) ? window.SmartSchedUI.dragScope : 'full';
            const isSubScopeFilter = isStation && ['morning', 'afternoon', 'evening'].includes(curScope);
            const eveCutMins = isCleanRole ? 1140 : 1170;
            const isSlotInScope = (sM, eM) => {
                if (!isSubScopeFilter) return true;
                if (curScope === 'morning') return eM <= 780;
                if (curScope === 'afternoon') return sM >= 780 && eM <= eveCutMins;
                if (curScope === 'evening') return sM >= eveCutMins;
                return true;
            };

            const fiveDayTablesHtml = isStationCards
                ? `<div id="smartSchedRootContainer" class="flex-1 min-h-0 h-full w-full flex flex-col overflow-hidden">${window.SmartSchedUI.buildCardsWorkbenchHtml()}</div>`
                : effectiveDays.map((dayInfo) => {
                const dStr = dayInfo.dateStr;
                const isToday = dayInfo.isToday;
                const daySchedules = multiStore[dStr] || [];
                const origDayIdx = fiveDays.findIndex(x => x.dateStr === dStr);
                const prevDateStr = origDayIdx > 0 ? fiveDays[origDayIdx - 1].dateStr : null;

                let thRight = `<th class="sticky left-0 bg-[#ded8cc] p-1.5 z-30 w-[68px] min-w-[68px] max-w-[68px] border border-slate-400 text-slate-900 font-black text-[10.5px] text-center align-middle whitespace-nowrap shadow-[2px_0_5px_-2px_rgba(0,0,0,0.15)]">崗位 \\ 時間</th>`;

                if (isCleanRole) {
                    cleanSlots.forEach(slot => {
                        const [sH, sM] = slot.start.split(':').map(Number);
                        const [eH, eM] = slot.end.split(':').map(Number);
                        const sTot = sH * 60 + sM, eTot = eH * 60 + eM;
                        const inSc = isSlotInScope(sTot, eTot);
                        const maskHdr = (isSubScopeFilter && !inSc) ? 'smart-col-masked' : '';
                        const focusHdr = (isSubScopeFilter && inSc) ? 'smart-col-focused-hdr' : '';
                        const isCurrentSlot = isToday && curTotalMins >= sTot && curTotalMins < eTot;
                        const isMajorClean = (slot.start >= '13:00' && slot.end <= '15:00') || (slot.start >= '19:00' && slot.end <= '22:00');
                        
                        const colWidthRight = slot.start === '20:00' ? 'w-[65px] min-w-[65px] max-w-[65px]' : 'w-[40px] min-w-[40px] max-w-[40px]';

                        let headerBgClass = isCurrentSlot 
                            ? 'now-glowing-header bg-sky-600 text-white font-black shadow-md' 
                            : (isMajorClean ? 'bg-[#d8e8f2] text-sky-950 font-black border-sky-300' : 'text-slate-800 bg-[#eae5db]');

                        const thInner = `
                            ${isCurrentSlot ? '<div class="text-[8px] bg-amber-300 text-slate-950 rounded font-black leading-none mb-0.5 px-0.5 py-0.2 shadow-2xs">現在</div>' : ''}
                            <div class="text-[11px] font-black leading-tight tracking-tighter">${slot.start}</div>
                            <div class="text-[9.5px] ${isCurrentSlot ? 'text-sky-100' : (isMajorClean ? 'text-sky-800' : 'text-slate-600')} font-bold leading-none mt-0.5">~${slot.end}</div>`;

                        thRight += `<th data-scope-active="${inSc ? '1' : '0'}" class="p-0.5 border border-slate-300 ${colWidthRight} font-mono ${headerBgClass} ${maskHdr} ${focusHdr} whitespace-nowrap text-center align-middle">${thInner}</th>`;
                    });
                } else {
                    csTimeSlots.forEach(ts => {
                        const [tStart, tEnd] = ts.split('-');
                        const [sH, sM] = tStart.split(':').map(Number), [eH, eM] = tEnd.split(':').map(Number);
                        const sTot = sH * 60 + sM, eTot = eH * 60 + eM;
                        const inScA = isSlotInScope(sTot, sTot + 30);
                        const inScB = isSlotInScope(sTot + 30, eTot);
                        const inSc = inScA || inScB;
                        const maskHdr = (isSubScopeFilter && !inSc) ? 'smart-col-masked' : '';
                        const focusHdr = (isSubScopeFilter && inSc) ? 'smart-col-focused-hdr' : '';
                        const isCurrentHour = isToday && curTotalMins >= sTot && curTotalMins < eTot;
                        const headerCls = isCurrentHour ? 'now-glowing-header bg-sky-600 text-white font-black shadow-md' : 'text-slate-800 bg-[#eae5db]';
                        const thInner = `
                            ${isCurrentHour ? '<div class="flex items-center justify-center space-x-0.5 mb-0.5"><span class="w-1.5 h-1.5 rounded-full bg-amber-300 animate-ping"></span><span class="text-[8px] bg-amber-300 text-slate-950 px-1 py-0.2 rounded font-black tracking-tight leading-none shadow-2xs">現在</span></div>' : ''}
                            <div class="text-[11px] font-black leading-tight tracking-tight">${tStart}</div>
                            <div class="text-[9.5px] ${isCurrentHour ? 'text-sky-100' : 'text-slate-600'} font-extrabold leading-none mt-0.5">~${tEnd}</div>`;
                        thRight += `<th data-scope-active="${inSc ? '1' : '0'}" class="p-1 border border-slate-300 w-[58px] min-w-[58px] font-mono ${headerCls} ${maskHdr} ${focusHdr} whitespace-nowrap text-center align-middle">${thInner}</th>`;
                    });
                }

                let rows = '';
                let prevCategoryGroup = null;
                const hasActInStore = !isCleanRole && (Array.isArray(multiStore[dStr]) ? multiStore[dStr] : []).some(s => s && s.locationId === 'pt_10');
                const hasActInDom = !isCleanRole && Object.keys(domVals || {}).some(k => k.startsWith(`${dStr}_pt_10_`) && String(domVals[k] || '').trim() !== '');
                const hasActDataForDay = hasActInStore || hasActInDom;
                window._expandedActivityRows = window._expandedActivityRows || {};
                const isActExpandedForDay = (typeof window._expandedActivityRows[dStr] === 'boolean')
                    ? window._expandedActivityRows[dStr]
                    : hasActDataForDay;

                sortedLocs.forEach(([locId, pt], locIdx) => {
                    if (isCleanRole && locId === 'pt_10') return;
                    const isHiddenActivityRow = (locId === 'pt_10') && !isActExpandedForDay;
                    const isLastLoc = locIdx === sortedLocs.length - 1;
                    const curCategoryGroup = window.getLocCategoryGroup(locId, isCleanRole);
                    if (!isHiddenActivityRow && prevCategoryGroup !== null && prevCategoryGroup !== curCategoryGroup) {
                        let sepCells = `<td class="sticky left-0 z-20 bg-[#e6e1d6] p-0 h-[7px] border-y border-slate-300/90"></td>`;
                        if (isCleanRole) {
                            cleanSlots.forEach(slot => {
                                const [sH, sM] = slot.start.split(':').map(Number);
                                const [eH, eM] = slot.end.split(':').map(Number);
                                const sTot = sH * 60 + sM, eTot = eH * 60 + eM;
                                const sepMask = (isSubScopeFilter && !isSlotInScope(sTot, eTot)) ? 'smart-col-masked' : '';
                                const isCurrentSlot = isToday && curTotalMins >= sTot && curTotalMins < eTot;
                                sepCells += `<td class="p-0 h-[7px] border-y border-slate-300/90 ${isCurrentSlot ? 'now-glowing-slot bg-sky-100/50' : 'bg-[#e6e1d6]'} ${sepMask}"></td>`;
                            });
                        } else {
                            csTimeSlots.forEach(ts => {
                                const [sH, sM] = ts.split('-')[0].split(':').map(Number), [eH, eM] = ts.split('-')[1].split(':').map(Number);
                                const sTot = sH * 60 + sM, eTot = eH * 60 + eM;
                                const sepMask = (isSubScopeFilter && !(isSlotInScope(sTot, sTot + 30) || isSlotInScope(sTot + 30, eTot))) ? 'smart-col-masked' : '';
                                const isCurrentHour = isToday && curTotalMins >= sTot && curTotalMins < eTot;
                                sepCells += `<td class="p-0 h-[7px] border-y border-slate-300/90 ${isCurrentHour ? 'now-glowing-slot bg-sky-100/50' : 'bg-[#e6e1d6]'} ${sepMask}"></td>`;
                            });
                        }
                        rows += `<tr class="h-[7px] pointer-events-none select-none">${sepCells}</tr>`;
                    }
                    if (!isHiddenActivityRow) prevCategoryGroup = curCategoryGroup;

                    const minRows = window.getLocMinRows(locId);
                    const minH = minRows * 22;

                    const ptNameStr = (pt && pt.name) ? String(pt.name) : (locId || '崗位');
                    let formattedRoleName = ptNameStr;
                    if (ptNameStr.includes('花園仔') && ptNameStr.includes('男廁')) {
                        formattedRoleName = '花園仔<br><span class="text-[9px] text-sky-800 font-bold leading-tight">(男廁)</span>';
                    } else if (ptNameStr.includes('花園仔') && (ptNameStr.includes('女廁') || ptNameStr.includes('傷健'))) {
                        formattedRoleName = '花園仔<br><span class="text-[8.5px] text-rose-800 font-bold leading-tight">(女廁)+(傷健)</span>';
                    } else if (ptNameStr.includes('一樓') && ptNameStr.includes('廁所')) {
                        formattedRoleName = '一樓<br><span class="text-[9px] text-blue-800 font-bold leading-tight">廁所</span>';
                    } else {
                        formattedRoleName = ptNameStr.replace(/\s*大清點/, '<br>大清點');
                    }

                    const dragLocId = locId === 'pt_7' ? 'AUTO_REST' : locId;
                    const dragLocLabel = locId === 'pt_7' ? '自動排休' : ptNameStr;
                    if (locId === 'pt_10') {
                        rows += `<tr data-matrix-row="1" data-drop-station="${locId}" data-date="${dStr}" class="${isHiddenActivityRow ? 'hidden' : ''}"><td draggable="true" data-drag-type="station" data-loc-id="${dragLocId}" data-label="${window.escAttr(dragLocLabel)}" data-drop-station="${locId}" data-date="${dStr}" onclick="window._expandedActivityRows=window._expandedActivityRows||{}; window._expandedActivityRows['${dStr}']=false; window.renderScheduleManager();" title="點擊收起「活動」列；或按住拖到左側人員可排整行" class="studio-drag-token cursor-pointer sticky left-0 ${getLocColorClass(locId)} border border-slate-300 font-black text-[10px] p-0.5 z-20 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] text-center align-middle break-words leading-tight w-[64px] min-w-[64px] max-w-[64px]">活動 ▾</td>`;
                    } else {
                        rows += `<tr data-matrix-row="1" data-drop-station="${locId}" data-date="${dStr}"><td draggable="true" data-drag-type="station" data-loc-id="${dragLocId}" data-label="${window.escAttr(dragLocLabel)}" data-drop-station="${locId}" data-date="${dStr}" title="按住拖到左側人員可排整行！也可直接將人員拖到此列排入！" class="studio-drag-token cursor-grab sticky left-0 ${getLocColorClass(locId)} border border-slate-300 font-black text-[10px] p-0.5 z-20 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] text-center align-middle break-words leading-tight w-[64px] min-w-[64px] max-w-[64px]">${formattedRoleName}</td>`;
                    }

                    if (isCleanRole) {
                        cleanSlots.forEach((slot, slotIdx) => {
                            const [sH, sM] = slot.start.split(':').map(Number);
                            const [eH, eM] = slot.end.split(':').map(Number);
                            const sTot = sH * 60 + sM, eTot = eH * 60 + eM;
                            const maskCls = (isSubScopeFilter && !isSlotInScope(sTot, eTot)) ? 'smart-col-masked' : '';
                            const isCurrentSlot = isToday && curTotalMins >= sTot && curTotalMins < eTot;
                            const isMajorClean = (slot.start >= '13:00' && slot.end <= '15:00') || (slot.start >= '19:00' && slot.end <= '22:00');

                            const cellSlotClass = isCurrentSlot ? `now-glowing-slot ${isLastLoc ? 'slot-table-bottom' : ''} bg-sky-50/30 border border-slate-300` : 'border border-slate-300';
                            const colWidth = slot.start === '20:00' ? 'w-[65px] min-w-[65px] max-w-[65px]' : 'w-[40px] min-w-[40px] max-w-[40px]';

                            const cKey = `${dStr}_${locId}_${slot.start}_${slot.end}`;
                            let val = domVals[cKey];
                            if (val === undefined) {
                                let names = [];
                                const sNum = sTot;
                                const eNum = eTot;
                                daySchedules.forEach(s => {
                                    if (s.locationId === locId) {
                                        const [sh, sm] = s.start.split(':').map(Number);
                                        const [eh, em] = s.end.split(':').map(Number);
                                        if ((sh * 60 + sm) <= sNum && (eh * 60 + em) >= eNum) {
                                            names.push(s.name);
                                        }
                                    }
                                });
                                val = names.join('\n');
                            }

                            let requiredMinStaff = 1;
                            if (locId === 'pt_4') requiredMinStaff = 2;
                            else if (locId === 'pt_6' || locId === 'pt_7') requiredMinStaff = 0;

                            const filledNamesCount = String(val || '').split('\n').map(n => n.trim()).filter(Boolean).length;
                            const isUnderstaffed = filledNamesCount < requiredMinStaff;

                            const defaultBg = isMajorClean ? 'bg-sky-50/50' : 'bg-[#f8f6f0]';
                            const alertBorderClass = isUnderstaffed 
                                ? `border-2 border-red-300/90 bg-red-50/30 ${isCurrentSlot ? `now-glowing-slot ${isLastLoc ? 'slot-table-bottom' : ''}` : ''}`
                                : `${cellSlotClass} ${defaultBg}`;

                            const htmlFull = window.renderCellLinesHtml(val, locId, dStr, slot.start, slot.end);
                            rows += `<td data-matrix-cell="1" data-drop-station="${locId}" data-slot-idx="${slotIdx}" data-slot-end-idx="${slotIdx}" data-slot-start="${slot.start}" onclick="window.handleCellMobileClick(this, '${dStr}', '${locId}', '${slot.start}', '${slot.end}')" class="p-0 ${alertBorderClass} ${maskCls} relative align-top ${colWidth} cursor-pointer select-none transition-colors" data-date="${dStr}" data-loc="${locId}" data-start="${slot.start}" data-end="${slot.end}"><div class="grid-input-display w-full flex flex-col justify-start overflow-hidden pointer-events-auto">${htmlFull}</div></td>`;
                        });
                    } else {
                        csTimeSlots.forEach((ts, hOff) => {
                            const [tStart, tEnd] = ts.split('-');
                            const [sH, sM] = tStart.split(':').map(Number), [eH, eM] = tEnd.split(':').map(Number);
                            const sTot = sH * 60 + sM, eTot = eH * 60 + eM;
                            const inScA = isSlotInScope(sTot, sTot + 30);
                            const inScB = isSlotInScope(sTot + 30, eTot);
                            const maskA = (isSubScopeFilter && !inScA) ? 'smart-col-masked' : '';
                            const maskB = (isSubScopeFilter && !inScB) ? 'smart-col-masked' : '';
                            const maskWhole = (isSubScopeFilter && !(inScA || inScB)) ? 'smart-col-masked' : '';
                            const isCurrentHour = isToday && curTotalMins >= sTot && curTotalMins < eTot;
                            const isHalfAActive = isCurrentHour && (curTotalMins < sTot + 30);
                            const isHalfBActive = isCurrentHour && (curTotalMins >= sTot + 30);
                            const cellSlotClass = isCurrentHour ? `now-glowing-slot ${isLastLoc ? 'slot-table-bottom' : ''} bg-sky-50/30 border border-slate-300` : 'border border-slate-300';
                            const idxA = hOff * 2, idxB = hOff * 2 + 1;

                            if ((locId === 'pt_2' || locId === 'pt_6') && !validCountSlots.includes(ts)) {
                                const cKey = `${dStr}_${locId}_${tStart}_${tEnd}`;
                                const existingVal = domVals[cKey] || '';
                                rows += `<td class="p-0 border border-slate-300 bg-slate-300/60 ${isCurrentHour ? `now-glowing-slot ${isLastLoc ? 'slot-table-bottom' : ''}` : ''} pointer-events-none align-middle w-[52px] min-w-[52px] ${maskWhole}" data-date="${dStr}" data-loc="${locId}" data-start="${tStart}" data-end="${tEnd}"><div class="grid-input-display hidden">${window.esc(existingVal)}</div><div class="w-full h-full" style="min-height:${minH}px"></div></td>`;
                            } else {
                                const [startH] = tStart.split(':'), [endH] = tEnd.split(':');
                                const hA_s = `${startH}:00`, hA_e = `${startH}:30`, hB_s = `${startH}:30`, hB_e = `${endH}:00`;
                                const getNamesForHalf = (sStr, eStr) => {
                                    const sNum = parseInt(sStr.replace(':',''), 10), eNum = parseInt(eStr.replace(':',''), 10), res = [];
                                    daySchedules.forEach(s => { if (s.locationId === locId && parseInt(s.start.replace(':',''), 10) <= sNum && parseInt(s.end.replace(':',''), 10) >= eNum) res.push(s.name); });
                                    return res.join('\n');
                                };
                                const namesHalfA = getNamesForHalf(hA_s, hA_e);
                                const namesHalfB = getNamesForHalf(hB_s, hB_e);
                                const stateKey = `${rolePrefix}${dStr}_${locId}_${tStart}`;
                                const _storedSplit = splitHoursState[stateKey];
                                const isSplit = _storedSplit !== undefined ? !!_storedSplit : (namesHalfA !== namesHalfB || (isSubScopeFilter && inScA !== inScB));

                                if (isSplit) {
                                    const kA = `${dStr}_${locId}_${hA_s}_${hA_e}`, kB = `${dStr}_${locId}_${hB_s}_${hB_e}`;
                                    let cA = domVals[kA], cB = domVals[kB];
                                    if (cA === undefined) cA = domVals[`${dStr}_${locId}_${tStart}_${tEnd}`] !== undefined ? domVals[`${dStr}_${locId}_${tStart}_${tEnd}`] : namesHalfA;
                                    if (cB === undefined) cB = domVals[`${dStr}_${locId}_${tStart}_${tEnd}`] !== undefined ? domVals[`${dStr}_${locId}_${tStart}_${tEnd}`] : namesHalfB;

                                    const htmlA = window.renderCellLinesHtml(cA, locId, dStr, hA_s, hA_e);
                                    const htmlB = window.renderCellLinesHtml(cB, locId, dStr, hB_s, hB_e);

                                    rows += `<td class="p-0 ${cellSlotClass} bg-[#f8f6f0] relative align-top w-[52px] min-w-[52px]">
                                        <div class="flex w-full h-full">
                                            <div data-matrix-cell="1" data-drop-station="${locId}" data-slot-idx="${idxA}" data-slot-end-idx="${idxA}" data-slot-start="${hA_s}" onclick="window.handleCellMobileClick(this, '${dStr}', '${locId}', '${hA_s}', '${hA_e}')" class="grid-input-display flex-1 min-w-[26px] border-r border-slate-300 flex flex-col justify-start ${isHalfAActive ? 'now-glowing-sub ring-1 ring-sky-400' : ''} ${maskA} cursor-pointer select-none overflow-hidden" data-date="${dStr}" data-loc="${locId}" data-start="${hA_s}" data-end="${hA_e}">${htmlA}</div>
                                            <div data-matrix-cell="1" data-drop-station="${locId}" data-slot-idx="${idxB}" data-slot-end-idx="${idxB}" data-slot-start="${hB_s}" onclick="window.handleCellMobileClick(this, '${dStr}', '${locId}', '${hB_s}', '${hB_e}')" class="grid-input-display flex-1 min-w-[26px] flex flex-col justify-start ${isHalfBActive ? 'now-glowing-sub ring-1 ring-sky-400' : ''} ${maskB} cursor-pointer select-none overflow-hidden" data-date="${dStr}" data-loc="${locId}" data-start="${hB_s}" data-end="${hB_e}">${htmlB}</div>
                                        </div>
                                    </td>`;
                                } else {
                                    const cKey = `${dStr}_${locId}_${tStart}_${tEnd}`; let val = domVals[cKey];
                                    if (val === undefined) {
                                        const kA = `${startH}:00_${startH}:30`, kB = `${startH}:30_${endH}:00`;
                                        if (domVals[`${dStr}_${locId}_${kA}`] !== undefined || domVals[`${dStr}_${locId}_${kB}`] !== undefined) {
                                            val = Array.from(new Set([...window.splitMemberNamesSafe(domVals[`${dStr}_${locId}_${kA}`] || ''), ...window.splitMemberNamesSafe(domVals[`${dStr}_${locId}_${kB}`] || '')])).map(n => n.trim()).filter(Boolean).join('\n');
                                        } else {
                                            let names = []; daySchedules.forEach(s => { if (s.locationId === locId && parseInt(s.start.replace(':',''), 10) <= parseInt(tStart.replace(':',''), 10) && parseInt(s.end.replace(':',''), 10) >= parseInt(tEnd.replace(':',''), 10)) names.push(s.name); });
                                            val = names.join('\n');
                                        }
                                    }

                                    const htmlFull = window.renderCellLinesHtml(val, locId, dStr, tStart, tEnd);
                                    rows += `<td data-matrix-cell="1" data-drop-station="${locId}" data-slot-idx="${idxA}" data-slot-end-idx="${idxB}" data-slot-start="${tStart}" onclick="window.handleCellMobileClick(this, '${dStr}', '${locId}', '${tStart}', '${tEnd}')" class="p-0 ${cellSlotClass} ${maskWhole} bg-[#f8f6f0] relative align-top w-[52px] min-w-[52px] cursor-pointer select-none" data-date="${dStr}" data-loc="${locId}" data-start="${tStart}" data-end="${tEnd}"><div class="grid-input-display w-full flex flex-col justify-start overflow-hidden pointer-events-auto">${htmlFull}</div></td>`;
                                }
                            }
                        });
                    }
                    rows += `</tr>`;
                });

                const badgeStyle = isToday
                    ? 'bg-blue-600 text-white shadow-xs'
                    : (dayInfo.offset < 0 ? 'bg-slate-300 text-slate-700' : 'bg-amber-500 text-white shadow-xs');
                const cardBorderStyle = isToday
                    ? 'border-2 border-blue-500 ring-2 ring-blue-200/50 shadow-md'
                    : (dayInfo.offset < 0 ? 'border border-[#d5cfc2] opacity-95' : 'border border-amber-300 shadow-sm');
                const headerBgStyle = isToday
                    ? 'bg-[#e3edf7] border-b border-blue-200'
                    : (dayInfo.offset < 0 ? 'bg-[#e6e1d6] border-b border-[#d5cfc2]' : 'bg-[#f5ebd6] border-b border-amber-200');

const leftPaneMode = ['station', 'excel'].includes(window.splitLeftPaneMode) ? window.splitLeftPaneMode : 'station';
                const rightPaneMode = ['station', 'excel'].includes(window.splitRightPaneMode) ? window.splitRightPaneMode : 'excel';

                const buildPaneSwitcherHtml = (side, curMode) => `
                    <div class="flex bg-white/85 p-0.5 rounded-md border border-indigo-200 shrink-0">
                        <button type="button" onclick="window.setSplitPaneMode('${side}', 'station')" class="px-1.5 py-0.5 rounded text-[9.5px] font-black transition-all inline-flex items-center gap-0.5 ${curMode === 'station' ? 'bg-indigo-600 text-white shadow-2xs' : 'text-indigo-700 hover:bg-indigo-50'}"><i data-lucide="map-pin" class="w-3 h-3"></i><span>崗位</span></button>
                        <button type="button" onclick="window.setSplitPaneMode('${side}', 'excel')" class="px-1.5 py-0.5 rounded text-[9.5px] font-black transition-all inline-flex items-center gap-0.5 ${curMode === 'excel' ? 'bg-indigo-600 text-white shadow-2xs' : 'text-indigo-700 hover:bg-indigo-50'}"><i data-lucide="table" class="w-3 h-3"></i><span>Excel總覽</span></button>
                    </div>`;

                const renderSinglePaneContent = (paneMode, sidePrefix, isInSplit) => {
                    const scrollId = `${sidePrefix}-scroll-${dStr}`;
                    const otherScrollId = sidePrefix === 'left' ? `right-scroll-${dStr}` : `left-scroll-${dStr}`;
                    const syncAttr = isInSplit ? `onscroll="window.syncDualTableScroll(this, '${otherScrollId}')"` : '';
                    const switcherHtml = isInSplit ? buildPaneSwitcherHtml(sidePrefix, paneMode) : '';

                    if (paneMode === 'excel') {
                        const restBtnCls = window.excelRestBrushActive
                            ? 'excel-rest-brush-btn px-2 py-0.5 rounded-md text-[10px] font-black border transition-all inline-flex items-center gap-1 active:scale-95 bg-emerald-600 text-white border-emerald-700 ring-2 ring-emerald-300 shadow-xs'
                            : 'excel-rest-brush-btn px-2 py-0.5 rounded-md text-[10px] font-black border transition-all inline-flex items-center gap-1 active:scale-95 bg-[#cbead6] text-[#14532d] border-[#82c59a] hover:bg-[#b5dfc4]';
                        return `
                            <div class="px-2 py-1 bg-[#e4e8f2] border-b border-indigo-200 text-indigo-950 text-[9.5px] font-black flex items-center justify-between gap-1.5 flex-wrap shrink-0">
                                <div class="flex items-center gap-1.5 flex-wrap">
                                    ${switcherHtml}
                                    <button type="button" onclick="window.toggleExcelRestBrush()" class="${restBtnCls}" title="開啟後點擊或連拖人員列即可抹上/取消休息">
                                        <i data-lucide="coffee" class="w-3 h-3"></i><span>抹休息</span>
                                    </button>
                                    <span class="truncate text-[9px] text-indigo-800/80">粉紅首格上工 · 亮綠休息 · 紅字外出頂位</span>
                                </div>
                            </div>
                            <div id="${scrollId}" ${syncAttr} class="sched-scroll-area sched-mobile-table-wrap overflow-x-auto w-full pb-0.5">
                                <div data-excel-pane="${dStr}" class="p-1 bg-white">${window.buildExcelStyleStationTableHtml(dStr)}</div>
                            </div>`;
                    }

                    const focusStripHtml = (!isInSplit && isSubScopeFilter)
                        ? `<div class="px-2.5 py-1 bg-indigo-50 border-b border-indigo-200 text-indigo-900 text-[10.5px] font-black flex items-center justify-between gap-2">
                            <span>🔍 目前聚焦【${curScope === 'morning' ? '🌅 早段 (<13:00)' : (curScope === 'afternoon' ? '☀️ 午段 (13:00–19:00)' : '🌙 晚段 (19:00–22:00)')}】— 其他時段已遮罩，拖放只套用此段</span>
                            <button type="button" onclick="window.SmartSchedUI.setDragScope('full')" class="px-2 py-0.5 rounded-lg bg-white hover:bg-indigo-100 text-indigo-700 border border-indigo-300 text-[10px] font-black shrink-0">顯示整天</button>
                           </div>`
                        : '';
                    return `
                        ${isInSplit ? `
                        <div class="px-2 py-1 bg-[#e4e8f2] border-b border-indigo-200 text-indigo-950 text-[9.5px] font-black flex items-center justify-between gap-1.5 shrink-0">
                            <div class="flex items-center gap-1.5 min-w-0">
                                ${switcherHtml}
                                <span class="truncate">崗位排班表 (點人名當畫筆，即可點/拖排班)</span>
                            </div>
                        </div>` : focusStripHtml}
                        <div id="${scrollId}" ${syncAttr} class="sched-scroll-area sched-mobile-table-wrap overflow-x-auto w-full pb-0.5">
                            <table class="sched-mobile-table w-full text-center border-collapse" style="${isInSplit ? 'zoom: 0.75;' : ''}">
                                <thead><tr>${thRight}</tr></thead>
                                <tbody>${rows}</tbody>
                            </table>
                        </div>`;
                };

                return `
                <div id="sched-day-card-${dStr}" class="bg-[#f4f1ea] rounded-xl mb-3 overflow-hidden flex flex-col relative w-full ${cardBorderStyle}">
                    <div class="sched-day-card-header px-2.5 py-1.5 ${headerBgStyle} flex flex-wrap justify-between items-center gap-2 shrink-0">
                        <div class="flex items-center space-x-2">
                            <span class="px-2 py-0.5 rounded-md text-[11px] font-black tracking-wide ${badgeStyle}">${dayInfo.relLabel}</span>
                            <span class="text-xs font-mono font-black text-slate-800">${dayInfo.dateStr} (${dayInfo.weekDay})</span>
                            ${isToday ? '<span class="text-[10px] font-black text-blue-700 bg-[#f8f6f0] px-1.5 py-0.2 rounded border border-blue-200">📍 地圖即時生效中</span>' : ''}
                        </div>
                        <div class="flex items-center gap-2 flex-wrap justify-end ml-auto">
                            ${!isCleanRole ? `<button type="button" onclick="window._expandedActivityRows=window._expandedActivityRows||{}; window._expandedActivityRows['${dStr}']=${isActExpandedForDay ? 'false' : 'true'}; window.renderScheduleManager();" class="${isActExpandedForDay ? 'bg-rose-500 text-white border-rose-500' : 'bg-[#f8f6f0] hover:bg-rose-50 text-rose-600 border-rose-200'} font-bold text-[10px] px-2 py-0.5 rounded-lg border transition-colors flex items-center gap-1 active:scale-95" title="${isActExpandedForDay ? '收起「活動」崗位列' : '展開「活動」崗位列'}"><i data-lucide="sparkles" class="w-3 h-3"></i><span>活動${isActExpandedForDay ? ' ▾' : ''}</span>${hasActDataForDay && !isActExpandedForDay ? '<span class="w-1.5 h-1.5 rounded-full bg-rose-500"></span>' : ''}</button>` : ''}
                            ${isCleanRole ? window.buildCleanHeadcountBadgeHtml(dStr) : ''}
                            ${window.SmartSchedUI?.classicSingleDayMode === false ? `
                            <div class="flex items-center gap-1.5 flex-wrap">
                                <div class="relative inline-block">
                                    <button type="button" onclick="window.toggleDayCardActionMenu('${dStr}', event)" class="bg-slate-700 hover:bg-slate-800 text-white font-black text-[10px] px-2.5 py-1 rounded-lg shadow-xs transition-all flex items-center gap-1 active:scale-95" title="導出崗位、導出全表、導出休息、複製昨日、智慧排班、匯入此日">
                                        <i data-lucide="sliders-horizontal" class="w-3 h-3"></i>
                                        <span>排班工具</span>
                                        <i data-lucide="chevron-down" class="w-3 h-3"></i>
                                    </button>
                                </div>

                                <button type="button" onclick="window.clearSingleDaySchedule('${dStr}')" class="bg-[#f8f6f0] hover:bg-rose-50 text-rose-600 font-bold text-[10px] px-2 py-1 rounded-lg border border-rose-200 transition-colors flex items-center active:scale-95"><i data-lucide="trash-2" class="w-3 h-3 mr-0.5"></i>清空此日</button>
                            </div>` : ''}
                        </div>
                    </div>

                    ${layoutMode === 'split' ? `
                    <div class="dual-split-container flex flex-col lg:flex-row divide-y lg:divide-y-0 w-full" style="--dual-left-pct: ${window.dualSplitLeftPct || 53}%;">
                        <div class="dual-left-pane flex flex-col min-w-0 ${leftPaneMode === 'excel' ? 'bg-white' : 'bg-[#f4f1ea]'}">
                            ${renderSinglePaneContent(leftPaneMode, 'left', true)}
                        </div>
                        <div onmousedown="window.startDualPaneResize(event)" ontouchstart="window.startDualPaneResize(event)" title="按住左右拖動可調節左／右介面寬度"
                            class="hidden lg:flex w-[6px] shrink-0 bg-slate-300 hover:bg-indigo-500 active:bg-indigo-600 cursor-col-resize items-center justify-center transition-colors select-none group">
                            <div class="w-[2px] h-8 rounded-full bg-slate-500 group-hover:bg-white"></div>
                        </div>
                        <div class="dual-right-pane flex flex-col min-w-0 ${rightPaneMode === 'excel' ? 'bg-white' : 'bg-[#f4f1ea]'}">
                            ${renderSinglePaneContent(rightPaneMode, 'right', true)}
                        </div>
                    </div>` : `
                    <div class="flex flex-col w-full ${layoutMode === 'excel' ? 'bg-white' : 'bg-[#f4f1ea]'}">
                        ${renderSinglePaneContent(layoutMode, 'single', false)}
                    </div>`}
                </div>`;
            }).join('');

            const rawChecked = window.getCheckedDutyList ? window.getCheckedDutyList() : (window.activeDutyMembersFilter?.[roleKey] || teamMembers);
            const checkedList = Array.isArray(rawChecked) ? rawChecked : [...teamMembers];
            const isFilterOn = window.dutyFilterModeEnabled?.[roleKey] !== false;
            const visibleMembers = !isFilterOn
                ? [...teamMembers]
                : teamMembers.filter(m => checkedList.includes(m));

            const isDetailDrawer = !!window.SmartSchedUI?.showDetailMode;
            const drawerWidthCls = isDetailDrawer ? 'w-[244px]' : 'w-[214px]';
            const drawerInnerHtml = window.SmartSchedUI?.buildLeftDrawerHtml
                ? window.SmartSchedUI.buildLeftDrawerHtml()
                : '';

            const activeDayObj = fiveDays.find(d => d.dateStr === activeSmartDate) || fiveDays[0] || { shortDate: '', weekDay: '', relLabel: '' };
            const isMobileEditNow = window.mobileSchedMode === 'edit';
            const isMobileSingleDayNow = !isStationCards && window.SmartSchedUI?.classicSingleDayMode !== false;
            const mobileModeRootCls = `${isMobileEditNow ? 'sched-mobile-edit' : 'sched-mobile-view'} ${isMobileSingleDayNow ? 'sched-mobile-single-day' : ''}`;
            const mobileDateShort = activeDayObj.shortDate || activeSmartDate.slice(5);
            const mobileDayLabel = `${activeDayObj.relLabel ? activeDayObj.relLabel.replace(' (當日)', '') + ' ' : ''}${mobileDateShort}`;
            const zoomPctLabel = `${Math.round((window.mobileSchedZoom || 1) * 100)}%`;

            const existingTopBar = document.getElementById('schedTopBar');
            const existingGridArea = document.getElementById('scheduleGridScrollArea');
            const showDrawerNow = true;

            if (existingTopBar && existingGridArea) {
                const shellRoot = document.getElementById('schedShellRoot');
                if (shellRoot) {
                    shellRoot.classList.toggle('sched-mobile-edit', isMobileEditNow);
                    shellRoot.classList.toggle('sched-mobile-view', !isMobileEditNow);
                    shellRoot.classList.toggle('sched-mobile-single-day', isMobileSingleDayNow);
                }
                const mRoleSeg = document.getElementById('schedMobileRoleSeg');
                if (mRoleSeg) {
                    mRoleSeg.style.setProperty('--seg-idx', isCleanRole ? '1' : '0');
                    mRoleSeg.querySelectorAll('.ios-seg-btn').forEach(btn => {
                        btn.classList.toggle('is-active', btn.dataset.roleMode === (isCleanRole ? 'clean' : 'cs'));
                    });
                }
                const mDateLbl = document.getElementById('mobileSchedDateLabel');
                if (mDateLbl) mDateLbl.textContent = mobileDayLabel;
                const mModeBtn = document.getElementById('mobileSchedModeBtn');
                if (mModeBtn) {
                    mModeBtn.className = isMobileEditNow
                        ? 'px-2 py-1 rounded-full text-[11px] font-black border shrink-0 flex items-center gap-1 active:scale-95 bg-indigo-600 text-white border-indigo-700 shadow-xs'
                        : 'px-2 py-1 rounded-full text-[11px] font-black border shrink-0 flex items-center gap-1 active:scale-95 bg-white text-slate-700 border-slate-300 shadow-2xs';
                    mModeBtn.innerHTML = isMobileEditNow
                        ? '<i data-lucide="pencil" class="w-3 h-3"></i><span>編輯中</span>'
                        : '<i data-lucide="eye" class="w-3 h-3 text-slate-500"></i><span>檢視</span>';
                }
                const mZoomLbl = document.getElementById('mobileSchedZoomLabel');
                if (mZoomLbl) mZoomLbl.textContent = zoomPctLabel;

                const roleSeg = document.getElementById('schedRoleIosSeg');
                if (roleSeg) {
                    roleSeg.style.setProperty('--seg-idx', isCleanRole ? '1' : '0');
                    roleSeg.querySelectorAll('.ios-seg-btn').forEach(btn => {
                        btn.classList.toggle('is-active', btn.dataset.roleMode === (isCleanRole ? 'clean' : 'cs'));
                    });
                }
                const layoutSeg = document.getElementById('schedIosSegControl');
                if (layoutSeg) {
                    layoutSeg.style.setProperty('--seg-idx', String(Math.max(0, ['split', 'station', 'excel'].indexOf(layoutMode))));
                    layoutSeg.querySelectorAll('.ios-seg-btn').forEach(btn => {
                        btn.classList.toggle('is-active', btn.dataset.segMode === layoutMode);
                    });
                }
                const rosterCountEl = document.getElementById('schedRosterCountLabel');
                if (rosterCountEl) rosterCountEl.textContent = `${visibleMembers.length}/${teamMembers.length}`;

                const drawerEl = document.getElementById('schedLeftDrawer');
                const drawerInner = document.getElementById('schedLeftDrawerInner');
                if (drawerEl) {
                    drawerEl.classList.toggle('flex', showDrawerNow);
                    drawerEl.classList.toggle('hidden', !showDrawerNow);
                }
                if (window.SmartSchedUI) {
                    window.SmartSchedUI.refreshLeftDrawerOnly?.();
                    window.SmartSchedUI.refreshSharedBannerOnly?.(false);
                }

                const drawerOffsetCls = showDrawerNow ? 'ml-[38px]' : '';
                existingGridArea.className = isStationCards
                    ? `flex-1 min-h-0 flex flex-col overflow-hidden p-0 ${drawerOffsetCls}`
                    : `sched-scroll-area flex-1 overflow-auto p-1 pb-3 ${drawerOffsetCls}`;
                existingGridArea.style.setProperty('--m-sched-zoom', String(window.mobileSchedZoom || 1));
                existingGridArea.innerHTML = fiveDayTablesHtml;
                const workspaceEl = document.getElementById('schedMainWorkspace');
                if (workspaceEl && window.SmartSchedUI) {
                    window.SmartSchedUI.bindTimelineInteractions(workspaceEl);
                }
                if (window.lucide) {
                    lucide.createIcons({ root: existingGridArea });
                    const mTop = document.getElementById('schedMobileTopBar');
                    if (mTop) lucide.createIcons({ root: mTop });
                }
                window.refreshMobileBottomBar?.();
                window.applyMobileSchedHighlightDom?.();
            } else {
                list.innerHTML = `
                <div id="schedShellRoot" class="relative flex flex-col flex-1 min-h-0 w-full h-full overflow-hidden bg-[#e8e3d9] ${mobileModeRootCls}">
                    
                    <div id="schedMobileTopBar" class="hidden shrink-0 z-40 px-1.5 py-1 bg-[#f7f5f0] border-b border-[#d5cfc2] items-center justify-between gap-1 w-full flex-nowrap">
                        <div class="flex items-center gap-1 min-w-0">
                            ${window.canCurrentUserViewScheduleRole('cs') ? `
                            <div id="schedMobileRoleSeg" class="ios-seg grid-cols-2 shrink-0" style="--seg-count: 2; --seg-idx: ${isCleanRole ? 1 : 0};">
                                <div class="ios-seg-thumb" aria-hidden="true"></div>
                                <button type="button" data-role-mode="cs" onclick="window.switchSchedRoleIos('cs')" class="ios-seg-btn ${!isCleanRole ? 'is-active' : ''}">客服</button>
                                <button type="button" data-role-mode="clean" onclick="window.switchSchedRoleIos('clean')" class="ios-seg-btn ${isCleanRole ? 'is-active' : ''}">清潔</button>
                            </div>` : `<span class="px-2.5 py-1 rounded-full bg-teal-600 text-white text-[11px] font-black shrink-0">清潔</span>`}
                            <div class="inline-flex items-center rounded-full bg-white border border-slate-300 shadow-2xs shrink-0 overflow-hidden">
                                <button type="button" onclick="window.stepMobileSchedDate(-1)" class="px-1.5 py-1 text-slate-600 active:bg-slate-100" title="前一日">
                                    <i data-lucide="chevron-left" class="w-3.5 h-3.5"></i>
                                </button>
                                <button type="button" onclick="window.toggleMobileDatePickerMenu(event)" class="px-1 py-1 text-[11px] font-black text-slate-800 whitespace-nowrap active:bg-slate-100" title="點選日期">
                                    <span id="mobileSchedDateLabel">${window.esc(mobileDayLabel)}</span>
                                </button>
                                <button type="button" onclick="window.stepMobileSchedDate(1)" class="px-1.5 py-1 text-slate-600 active:bg-slate-100" title="後一日">
                                    <i data-lucide="chevron-right" class="w-3.5 h-3.5"></i>
                                </button>
                            </div>
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                            <button id="mobileSchedModeBtn" type="button" onclick="window.toggleMobileSchedMode()" class="${isMobileEditNow ? 'px-2 py-1 rounded-full text-[11px] font-black border shrink-0 flex items-center gap-1 active:scale-95 bg-indigo-600 text-white border-indigo-700 shadow-xs' : 'px-2 py-1 rounded-full text-[11px] font-black border shrink-0 flex items-center gap-1 active:scale-95 bg-white text-slate-700 border-slate-300 shadow-2xs'}">
                                <i data-lucide="${isMobileEditNow ? 'pencil' : 'eye'}" class="w-3 h-3 ${isMobileEditNow ? '' : 'text-slate-500'}"></i><span>${isMobileEditNow ? '編輯中' : '檢視'}</span>
                            </button>
                            <button type="button" onclick="window.cycleMobileSchedZoom()" class="px-1.5 py-1 rounded-full bg-white border border-slate-300 text-[10.5px] font-mono font-black text-slate-700 shadow-2xs active:scale-95 shrink-0" title="切換縮放比例">
                                <span id="mobileSchedZoomLabel">${zoomPctLabel}</span>
                            </button>
                            <button type="button" onclick="window.toggleMobileSchedMoreMenu(event)" class="p-1.5 rounded-full bg-white border border-slate-300 text-slate-700 shadow-2xs active:scale-95 shrink-0" title="更多功能">
                                <i data-lucide="ellipsis-vertical" class="w-3.5 h-3.5"></i>
                            </button>
                            <button type="button" onclick="window.closeScheduleManager()" class="p-1.5 rounded-full bg-white border border-slate-300 text-slate-500 active:scale-95 shrink-0" title="關閉">
                                <i data-lucide="x" class="w-3.5 h-3.5"></i>
                            </button>
                        </div>
                    </div>

                    <div id="schedTopBar" class="shrink-0 z-40 px-2 sm:px-2.5 py-1.5 bg-[#f7f5f0] border-b border-[#d5cfc2] flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 w-full">
                        <div class="flex items-center gap-1.5 sm:gap-2 min-w-0 max-w-full overflow-x-auto scrollbar-hide">
                            <div class="hidden sm:flex items-center gap-1.5 font-black text-[13px] text-slate-800 shrink-0 pr-1" title="5日上下對照排班總表 (前2日・當日・後2日)">
                                <i data-lucide="calendar-range" class="w-4 h-4 text-indigo-600"></i>
                                <span>成員排班</span>
                            </div>
                            ${window.canCurrentUserViewScheduleRole('cs') ? `
                            <div id="schedRoleIosSeg" class="ios-seg grid-cols-2 shrink-0" style="--seg-count: 2; --seg-idx: ${isCleanRole ? 1 : 0};">
                                <div class="ios-seg-thumb" aria-hidden="true"></div>
                                <button type="button" data-role-mode="cs" onclick="window.switchSchedRoleIos('cs')" class="ios-seg-btn !px-2.5 sm:!px-3 ${!isCleanRole ? 'is-active' : ''}">客服</button>
                                <button type="button" data-role-mode="clean" onclick="window.switchSchedRoleIos('clean')" class="ios-seg-btn !px-2.5 sm:!px-3 ${isCleanRole ? 'is-active' : ''}">清潔</button>
                            </div>` : `<span class="px-2.5 py-1 rounded-full bg-teal-600 text-white text-[11px] font-black shrink-0">清潔</span>`}

                            <div class="h-4 w-[1px] bg-slate-300/80 hidden md:block"></div>

                            <div id="schedIosSegControl" class="ios-seg grid-cols-3 shrink-0" style="--seg-count: 3; --seg-idx: ${Math.max(0, ['split', 'station', 'excel'].indexOf(layoutMode))};">
                                <div class="ios-seg-thumb" aria-hidden="true"></div>
                                <button type="button" data-seg-mode="split" onclick="window.setScheduleViewLayout('split')" class="ios-seg-btn ${layoutMode === 'split' ? 'is-active' : ''}"><i data-lucide="columns-2" class="w-3.5 h-3.5"></i><span>雙介面</span></button>
                                <button type="button" data-seg-mode="station" onclick="window.setScheduleViewLayout('station')" class="ios-seg-btn ${layoutMode === 'station' ? 'is-active' : ''}"><i data-lucide="map-pin" class="w-3.5 h-3.5"></i><span>崗位</span></button>
                                <button type="button" data-seg-mode="excel" onclick="window.setScheduleViewLayout('excel')" class="ios-seg-btn ${layoutMode === 'excel' ? 'is-active' : ''}"><i data-lucide="table" class="w-3.5 h-3.5"></i><span>Excel</span></button>
                            </div>
                        </div>

                        <div class="flex items-center gap-1 sm:gap-1.5 flex-wrap ml-auto">
                            <span id="schedLiveSyncBadge" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border bg-emerald-50 text-emerald-700 border-emerald-200 whitespace-nowrap shrink-0" title="逐格原子合併即時同步：多台電腦同時互點互不覆蓋"><span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span><span>即時協作</span></span>
                            <input type="file" id="scheduleExcelImportInput" accept=".csv" class="hidden" onchange="window.importScheduleCSV(event)">
                            <button type="button" onclick="window.openMemberRosterModal()" class="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold flex items-center gap-1 active:scale-95 transition-colors" title="管理出勤與成員名單">
                                <i data-lucide="users" class="w-3.5 h-3.5 text-slate-500"></i>
                                <span>名單 <span id="schedRosterCountLabel" class="font-mono text-slate-500">${visibleMembers.length}/${teamMembers.length}</span></span>
                            </button>
                            <button type="button" onclick="window.toggleSchedMoreSettingsMenu(event)" class="px-2 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold flex items-center gap-1 active:scale-95 transition-colors" title="優先度看板、外地人編號與更多設定">
                                <i data-lucide="settings" class="w-3.5 h-3.5 text-slate-500"></i>
                                <span class="hidden md:inline">更多</span>
                                <i data-lucide="chevron-down" class="w-3 h-3 text-slate-400"></i>
                            </button>

                            <div class="h-4 w-[1px] bg-slate-300/90 mx-0.5"></div>

                            <button type="button" onclick="window.cancelScheduleEdits()" class="px-2.5 py-1 rounded-lg text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 font-bold text-[11px] transition-colors flex items-center active:scale-95" title="放棄尚未儲存的修改並還原">取消改動</button>
                            <button type="button" onclick="window.saveGridSchedule()" class="save-mint-bezel-btn font-black text-[11.5px]">
                                <span class="save-mint-bezel-inner">
                                    <i data-lucide="save" class="w-3.5 h-3.5"></i><span>儲存排班</span>
                                </span>
                            </button>
                            <button type="button" onclick="window.closeScheduleManager()" class="apple-glass-pill p-1.5 ml-0.5 rounded-full text-slate-500 hover:text-slate-800 transition-colors shrink-0" title="關閉排班總表">
                                <i data-lucide="x" class="w-4 h-4"></i>
                            </button>
                        </div>
                    </div>

                    <div id="schedSharedBannerHost" class="shrink-0 z-30">
                        ${window.SmartSchedUI ? window.SmartSchedUI.buildSharedBannerHtml(layoutMode) : ''}
                    </div>

                    <div id="schedMainWorkspace" class="relative flex-1 min-h-0 flex overflow-hidden">
                        <div id="smartLivePreviewHud" class="hidden absolute top-2 left-1/2 -translate-x-1/2 z-[70] max-w-[94%] px-3.5 py-1.5 rounded-full text-[11.5px] font-black shadow-xl border-2 whitespace-nowrap truncate pointer-events-none transition-all"></div>

                        <div id="schedLeftDrawer"
                             onmouseenter="window.SmartSchedUI?.handleDrawerMouseEnter(this)"
                             onmouseleave="window.SmartSchedUI?.handleDrawerMouseLeave(this)"
                             onclick="window.SmartSchedUI?.setLeftDrawerOpen(true)"
                             class="${showDrawerNow ? 'flex' : 'hidden'} absolute left-0 top-0 bottom-0 z-50 items-stretch -translate-x-[calc(100%-34px)] transition-transform duration-200 ease-out pointer-events-auto">
                            <div id="schedLeftDrawerInner" class="${drawerWidthCls} bg-[#f4f1ea]/95 backdrop-blur-xs border-r-2 border-slate-300 shadow-2xl flex flex-col h-full overflow-hidden transition-[width] duration-150">
                                ${drawerInnerHtml}
                            </div>
                        </div>

                        <div id="scheduleGridScrollArea" style="--m-sched-zoom: ${window.mobileSchedZoom || 1};" class="${isStationCards ? `flex-1 min-h-0 flex flex-col overflow-hidden p-0 ${showDrawerNow ? 'ml-[38px]' : ''}` : `sched-scroll-area flex-1 overflow-auto p-1 pb-3 ${showDrawerNow ? 'ml-[38px]' : ''}`}">
                            ${fiveDayTablesHtml}
                        </div>
                    </div>

                    <div id="schedMobileMemberInfoBar" class="hidden sm:hidden"></div>
                    <div id="schedMobileBottomBar" class="hidden sm:hidden"></div>
                </div>`;
                if (window.lucide) lucide.createIcons({ root: $('scheduleManageModal') });
                window.refreshMobileBottomBar?.();
                window.applyMobileSchedHighlightDom?.();
                const workspaceEl = document.getElementById('schedMainWorkspace');
                if (workspaceEl && window.SmartSchedUI) {
                    window.SmartSchedUI.bindTimelineInteractions(workspaceEl);
                }
                window.syncConnectionStatusUI?.();
            }

const newScrollArea = document.getElementById('scheduleGridScrollArea');
            if (newScrollArea) {
                const applyAnchoredScroll = () => {
                    newScrollArea.style.scrollBehavior = 'auto';
                    if (viewportAnchor && viewportAnchor.atTop) {
                        newScrollArea.scrollTop = 0;
                    } else if (viewportAnchor && viewportAnchor.cardId) {
                        const targetCard = document.getElementById(viewportAnchor.cardId);
                        if (targetCard) {
                            const areaRect = newScrollArea.getBoundingClientRect();
                            const cardRect = targetCard.getBoundingClientRect();
                            const focalY = areaRect.top + Math.min(160, areaRect.height * 0.35);
                            const desiredCardTop = focalY - (viewportAnchor.ratio * cardRect.height);
                            newScrollArea.scrollTop += (cardRect.top - desiredCardTop);
                        }
                    } else if (savedScrollTop > 0) {
                        newScrollArea.scrollTop = savedScrollTop;
                    }
                    window._lastSchedScrollTop = newScrollArea.scrollTop;
                };

                applyAnchoredScroll();
                if (newScrollArea.clientHeight === 0) {
                    requestAnimationFrame(applyAnchoredScroll);
                }

                if (!newScrollArea._scrollTrackBound) {
                    newScrollArea._scrollTrackBound = true;
                    newScrollArea.addEventListener('scroll', () => {
                        window._lastSchedScrollTop = newScrollArea.scrollTop;
                    }, { passive: true });
                }
            }
            Object.entries(savedHorizScrolls).forEach(([cardId, sLeft]) => {
                const card = document.getElementById(cardId);
                if (card && sLeft > 0) {
                    const dStr = cardId.replace('sched-day-card-', '');
                    const lWrap = document.getElementById(`left-scroll-${dStr}`);
                    const rWrap = document.getElementById(`right-scroll-${dStr}`);
                    if (lWrap) lWrap.scrollLeft = sLeft;
                    if (rWrap) rWrap.scrollLeft = sLeft;
                }
            });

window._schedPaintState = window._schedPaintState || { isPainting: false, leftPaintMode: null, excelPaintMode: null };
            if (!window._schedGlobalPaintUpBound) {
                window._schedGlobalPaintUpBound = true;
                const resetSchedPaint = () => {
                    window._schedPaintState.isPainting = false;
                    window._schedPaintState.leftPaintMode = null;
                    window._schedPaintState.excelPaintMode = null;
                    window._lastPaintedSubItem = null;
                    window._lastPaintedPCell = null;
                    window._lastPaintedExcelKey = null;
                };
                window.addEventListener('mouseup', resetSchedPaint);
                window.addEventListener('touchend', resetSchedPaint);
            }

            if (newScrollArea && !newScrollArea._paintEventsBound) {
                newScrollArea._paintEventsBound = true;
                const ps = window._schedPaintState;

const getExcelActionForCell = (cellEl) => {
                    if (window.excelRestBrushActive) {
                        const targetPerson = cellEl.dataset.cellCanon || cellEl.dataset.trackCanon || '';
                        if (!targetPerson) return 'assign';
                        const { date, start, end } = cellEl.dataset;
                        return window.getSlotAssignedNamesLive(date, 'pt_7', start, end).includes(targetPerson) ? 'clear' : 'assign';
                    }
                    if (!activeGridMember || activeGridMember === 'ERASER') return 'clear';
                    const { date, loc, start, end } = cellEl.dataset;
                    const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(activeGridMember) : activeGridMember;
                    const curList = window.getSlotAssignedNamesLive(date, loc, start, end);
                    return curList.includes(canon) ? 'clear' : 'assign';
                };

                const paintTarget = (targetEl) => {
                    if (!window.excelRestBrushActive && (!activeGridMember || activeGridMember === 'SPLITTER')) return;

                    const excelCell = targetEl?.closest ? targetEl.closest('td[data-excel-cell="1"]') : null;
                    if (excelCell) {
                        const { date, loc, start, end, trackCanon } = excelCell.dataset;
                        const cellKey = `${date}_${loc}_${trackCanon}_${start}_${end}`;
                        if (cellKey !== window._lastPaintedExcelKey) {
                            window._lastPaintedExcelKey = cellKey;
                            window._lastExcelPaintTs = Date.now();
                            if (!ps.excelPaintMode) {
                                ps.excelPaintMode = getExcelActionForCell(excelCell);
                            }
                            window.handleExcelRightCellClick(date, loc, start, end, ps.excelPaintMode, excelCell);
                        }
                        return;
                    }

                    if (!activeGridMember || activeGridMember === 'SPLITTER') return;
                    const subItem = targetEl?.closest ? targetEl.closest('.sub-line-item') : null;
                    if (subItem && subItem !== window._lastPaintedSubItem) {
                        window._lastPaintedSubItem = subItem;
                        subItem.click();
                    }
                };

                newScrollArea.addEventListener('mousedown', (e) => {
                    if (window.isMobileSchedViewMode && window.isMobileSchedViewMode()) return;
                    if (!window.canCurrentUserEditScheduleRole()) return;
                    const excelCell = e.target?.closest ? e.target.closest('td[data-excel-cell="1"]') : null;
                    if (excelCell && (window.excelRestBrushActive || (activeGridMember && activeGridMember !== 'SPLITTER'))) {
                        ps.isPainting = true;
                        ps.excelPaintMode = getExcelActionForCell(excelCell);
                        paintTarget(excelCell);
                        return;
                    }
                    if (activeGridMember && activeGridMember !== 'SPLITTER') {
                        ps.isPainting = true;
                        paintTarget(e.target);
                    }
                });
                let _paintMoveRaf = 0;
                let _pendingPaintMouseTarget = null;
                let _lastPaintedEl = null;
                newScrollArea.addEventListener('mousemove', (e) => {
                    if (window.isMobileSchedViewMode && window.isMobileSchedViewMode()) return;
                    if (!ps.isPainting) return;
                    if (e.target === _lastPaintedEl) return;
                    _pendingPaintMouseTarget = e.target;
                    if (_paintMoveRaf) return;
                    _paintMoveRaf = requestAnimationFrame(() => {
                        _paintMoveRaf = 0;
                        if (!ps.isPainting || !_pendingPaintMouseTarget) return;
                        _lastPaintedEl = _pendingPaintMouseTarget;
                        paintTarget(_pendingPaintMouseTarget);
                    });
                });

                // 手機版停用滑動連塗（手指滑動 100% 拿來捲動畫面），改由明確單點操作
                newScrollArea.addEventListener('touchstart', (e) => {
                    if (window.isMobileSchedViewport && window.isMobileSchedViewport()) return;
                    if (window.excelRestBrushActive || (activeGridMember && activeGridMember !== 'SPLITTER')) {
                        const touch = e.touches[0];
                        const el = document.elementFromPoint(touch.clientX, touch.clientY);
                        const excelCell = el?.closest ? el.closest('td[data-excel-cell="1"]') : null;
                        if (excelCell) {
                            ps.isPainting = true;
                            ps.excelPaintMode = getExcelActionForCell(excelCell);
                            paintTarget(excelCell);
                            return;
                        }
                        ps.isPainting = true;
                        paintTarget(el);
                    }
                }, { passive: true });

                let _paintTouchRaf = 0;
                let _paintTouchX = 0;
                let _paintTouchY = 0;
                newScrollArea.addEventListener('touchmove', (e) => {
                    if (window.isMobileSchedViewport && window.isMobileSchedViewport()) return;
                    if (!ps.isPainting || (!window.excelRestBrushActive && (!activeGridMember || activeGridMember === 'SPLITTER'))) return;
                    const touch = e.touches[0];
                    if (!touch) return;
                    if (e.cancelable) e.preventDefault();
                    _paintTouchX = touch.clientX;
                    _paintTouchY = touch.clientY;
                    if (_paintTouchRaf) return;
                    _paintTouchRaf = requestAnimationFrame(() => {
                        _paintTouchRaf = 0;
                        if (!ps.isPainting) return;
                        const el = document.elementFromPoint(_paintTouchX, _paintTouchY);
                        if (el) paintTarget(el);
                    });
                }, { passive: false });

                // 手機版雙指捏合平滑縮放（僅作用於表格容器，不影響頂列與底部工具列）
                let pinchState = null;
                let pinchRaf = 0;
                const getPinchDist = (t1, t2) => Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
                newScrollArea.addEventListener('touchstart', (e) => {
                    if (!(window.isMobileSchedViewport && window.isMobileSchedViewport())) return;
                    if (e.touches && e.touches.length === 2) {
                        pinchState = {
                            startDist: Math.max(10, getPinchDist(e.touches[0], e.touches[1])),
                            startZoom: window.mobileSchedZoom || 1,
                            latestZoom: window.mobileSchedZoom || 1
                        };
                    }
                }, { passive: true });
                newScrollArea.addEventListener('touchmove', (e) => {
                    if (!pinchState || !e.touches || e.touches.length !== 2) return;
                    if (e.cancelable) e.preventDefault();
                    const ratio = getPinchDist(e.touches[0], e.touches[1]) / pinchState.startDist;
                    pinchState.latestZoom = Math.min(1.5, Math.max(0.6, pinchState.startZoom * ratio));
                    if (!pinchRaf) {
                        pinchRaf = requestAnimationFrame(() => {
                            pinchRaf = 0;
                            if (pinchState) window.applyMobileSchedZoom?.(pinchState.latestZoom, false);
                        });
                    }
                }, { passive: false });
                const endPinch = () => {
                    if (!pinchState) return;
                    window.applyMobileSchedZoom?.(pinchState.latestZoom, true);
                    pinchState = null;
                };
                newScrollArea.addEventListener('touchend', (e) => {
                    if (!e.touches || e.touches.length < 2) endPinch();
                }, { passive: true });
                newScrollArea.addEventListener('touchcancel', endPinch, { passive: true });
            }
        };

