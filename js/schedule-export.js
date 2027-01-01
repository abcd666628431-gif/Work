// 排班匯出中心（按需延遲載入：全日崗位、6:00 崗位、圖片版、休息時間、客服 Excel 橫表）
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

            const getDispName = (canon) => window.getScheduleDisplayLabel ? window.getScheduleDisplayLabel(canon) : canon;

            const cleanStationMeta = {
                pt_8: { zh: '花園仔男廁', en: "Little garden Men's toilet" },
                pt_9: { zh: '花園仔女廁+傷健廁所', en: "Little garden Women's & Accessible toilet" },
                pt_3: { zh: '花園仔', en: 'Little garden public area' },
                pt_4: { zh: '魚檔', en: 'Ground floor public area' },
                pt_1: { zh: '一樓+廁所', en: 'First floor public area + toilet' },
                pt_6: { zh: '機動', en: 'On standby' }
            };
            const imageRows = [];
            let hasAnyData = false;
            const sectionsText = stationConfigs.map(cfg => {
                const pMap = locPersonSlots[cfg.id];
                const mainLines = [];
                const coverLines = [];
                const imgNames = [];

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
                        imgNames.push(dispName);
                    } else {
                        const timeRangesStr = merged.map(m => `${stripZeroTime(m.start)}-${stripZeroTime(m.end)}`).join('，');
                        coverLines.push(`        ${dispName} (${timeRangesStr}頂)`);
                    }
                });

                coverLines.forEach(l => imgNames.push(l.trim()));
                if (isClean && cleanStationMeta[cfg.id] && imgNames.length > 0) {
                    imageRows.push({ zh: cleanStationMeta[cfg.id].zh, en: cleanStationMeta[cfg.id].en, names: imgNames });
                }

                const allLines = [...mainLines, ...coverLines];
                return `${cfg.title}\n${allLines.length ? allLines.join('\n') : '        (未排人)'}`;
            }).join('\n\n');

            if (!hasAnyData) {
                return { ok: false, emptyMsg: `【${targetDateStr}】尚無任何排班資料可導出！` };
            }

            const roleTitle = isClean ? '清潔崗位/時間' : '客服崗位/時間';
            const roleTitleOut = isClean ? `${roleTitle}\nCleaning position / time` : roleTitle;
            return {
                ok: true,
                title: `${roleTitle} (${targetDateStr})`,
                text: `${targetDateStr}\n${roleTitleOut}\n\n${sectionsText}`,
                filename: `${roleTitle.replace('/', '_')}_${targetDateStr}.txt`,
                toast: '📋 已複製「崗位/時間」公告！可直接貼上群組',
                imageRows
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

                const displayLabel = window.getScheduleDisplayLabel ? window.getScheduleDisplayLabel(canonName) : canonName;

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
                toast: '📋 已複製休息時間公告！可直接貼上群組',
                imageRows: memberBlocks.map(b => ({ zh: b.label, en: '', names: b.intervals }))
            };
        };

        window.exportDayBreakScheduleText = (targetDateStr) => window.openSchedExportHub(targetDateStr, 'break', true);

        window.buildClean0630StationSummaryText = (targetDateStr) => {
            if (!window.canCurrentUserViewScheduleRole('clean')) {
                return { ok: false, emptyMsg: '🔒 此功能未開放權限' };
            }
            window.captureAll5DayDomValues();

            const stationConfigs = [
                { id: 'pt_8', zh: '花園仔男廁', en: "Little garden Men's toilet", title: "花園仔男廁Little garden Men's toilet" },
                { id: 'pt_9', zh: '花園仔女廁+傷健廁所', en: "Little garden Women's & Accessible toilet", title: "花園仔女廁+傷健廁所Little garden Women's & Accessible toilet" },
                { id: 'pt_3', zh: '花園仔', en: 'Little garden public area', title: "花園仔Little garden public area" },
                { id: 'pt_4', zh: '魚檔', en: 'Ground floor public area', title: "街市G層地面Ground floor public area" },
                { id: 'pt_1', zh: '一樓+廁所', en: 'First floor public area + toilet', title: "街市一樓+廁所First floor public area + toilet" },
                { id: 'pt_6', zh: '機動', en: 'On standby', title: "機動On standby" }
            ];

            const getDispName = (canon) => window.getScheduleDisplayLabel ? window.getScheduleDisplayLabel(canon) : canon;

            const cleanNames = (arr) => Array.from(new Set(
                (arr || [])
                    .map(n => String(n || '').trim())
                    .filter(n => n && n !== '休' && !n.includes('...'))
            ));

            const names0600Set = new Set();
            const sections0600 = [];
            const rows0600 = [];
            stationConfigs.forEach(cfg => {
                const rawNames = window.getSlotAssignedNamesLive
                    ? window.getSlotAssignedNamesLive(targetDateStr, cfg.id, '06:00', '07:00')
                    : [];
                const canons = cleanNames(rawNames);
                canons.forEach(c => names0600Set.add(c));
                if (canons.length > 0) {
                    const dispList = canons.map(c => getDispName(c));
                    const lines = dispList.map(n => `        ${n}`);
                    sections0600.push(`${cfg.title}\n${lines.join('\n')}`);
                    rows0600.push({ zh: cfg.zh, en: cfg.en, names: dispList });
                }
            });

            const names0700Set = new Set();
            const sections0700 = [];
            const rows0700 = [];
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
                    const dispList = canons.map(c => getDispName(c));
                    const lines = dispList.map(n => `        ${n}`);
                    sections0700.push(`${cfg.title}\n${lines.join('\n')}`);
                    rows0700.push({ zh: cfg.zh, en: cfg.en, names: dispList });
                }
            });

            if (names0600Set.size === 0 && names0700Set.size === 0) {
                return { ok: false, emptyMsg: `【${targetDateStr}】尚無 06:00 及 07:00–08:00 崗位排班資料！` };
            }

            const blocks = [];
            if (sections0600.length > 0) {
                blocks.push(`清潔崗位/時間 06:00（${names0600Set.size}人）\nCleaning position / time 06:00 (${names0600Set.size})\n\n${sections0600.join('\n\n')}`);
            }
            if (sections0700.length > 0) {
                blocks.push(`清潔崗位/時間 07:00–08:00（${names0700Set.size}人）\nCleaning position / time 07:00–08:00 (${names0700Set.size})\n\n${sections0700.join('\n\n')}`);
            }

            return {
                ok: true,
                title: `清潔崗位/時間 06:00 + 07:00–08:00 (${targetDateStr})`,
                text: `${targetDateStr}\n${blocks.join('\n─────────────────────────\n\n')}`,
                filename: `清潔崗位_0600_0700_${targetDateStr}.txt`,
                toast: '📋 已複製 06:00 + 07:00–08:00 清潔崗位公告！',
                imageGroups: [
                    ...(rows0600.length ? [{ key: '0600', label: `清潔崗位 06:00（${names0600Set.size}人）`, subLabel: `Cleaning position 06:00 (${names0600Set.size})`, rows: rows0600 }] : []),
                    ...(rows0700.length ? [{ key: '0700', label: `清潔崗位 07:00–08:00（${names0700Set.size}人）`, subLabel: `Cleaning position 07:00–08:00 (${names0700Set.size})`, rows: rows0700 }] : [])
                ]
            };
        };

        window._renderCleanStationTableCanvas = (dateStr, groups) => {
            const dpr = 2;
            const padX = 24;
            const padY = 22;
            const headerH = 42;
            const groupBannerH = 34;
            const rowPadY = 13;
            const lineH = 25;
            const fontStack = '"PingFang TC", "Microsoft JhengHei", "Noto Sans TC", sans-serif';

            // 依實際文字寬度自動計算緊湊欄寬，避免左右兩欄中間空一大塊
            const mCtx = document.createElement('canvas').getContext('2d');
            let maxLeftW = 90;
            let maxRightW = 90;
            groups.forEach(g => {
                mCtx.font = `700 17px ${fontStack}`;
                maxLeftW = Math.max(maxLeftW, mCtx.measureText(g.leftCol || '崗位').width);
                maxRightW = Math.max(maxRightW, mCtx.measureText(g.rightCol || '人員').width);
                g.rows.forEach(r => {
                    mCtx.font = `700 17px ${fontStack}`;
                    maxLeftW = Math.max(maxLeftW, mCtx.measureText(r.zh || '').width);
                    if (r.en) {
                        mCtx.font = `500 15.5px ${fontStack}`;
                        maxLeftW = Math.max(maxLeftW, mCtx.measureText(r.en).width);
                    }
                    mCtx.font = `700 17px ${fontStack}`;
                    (r.names || []).forEach(n => {
                        maxRightW = Math.max(maxRightW, mCtx.measureText(n || '').width);
                    });
                });
            });
            const colGap = 34;
            const rightColX = padX + 16 + Math.ceil(maxLeftW) + colGap;
            const W = Math.max(360, rightColX + Math.ceil(maxRightW) + padX + 16);

            let totalH = padY * 2 + 34;
            groups.forEach((g, gi) => {
                if (gi > 0) totalH += 18;
                totalH += (g.subLabel ? groupBannerH + 18 : groupBannerH) + headerH;
                g.rows.forEach(r => {
                    const leftLines = r.en ? 2 : 1;
                    const rightLines = Math.max(1, r.names.length);
                    totalH += Math.max(leftLines, rightLines) * lineH + rowPadY * 2;
                });
            });

            const canvas = document.createElement('canvas');
            canvas.width = W * dpr;
            canvas.height = totalH * dpr;
            const ctx = canvas.getContext('2d');
            ctx.scale(dpr, dpr);

            ctx.fillStyle = '#141414';
            ctx.fillRect(0, 0, W, totalH);

            const drawRoundRect = (x, y, w, h, r) => {
                ctx.beginPath();
                ctx.moveTo(x + r, y);
                ctx.arcTo(x + w, y, x + w, y + h, r);
                ctx.arcTo(x + w, y + h, x, y + h, r);
                ctx.arcTo(x, y + h, x, y, r);
                ctx.arcTo(x, y, x + w, y, r);
                ctx.closePath();
            };

            ctx.fillStyle = '#a3a3a3';
            ctx.font = `700 15px ${fontStack}`;
            ctx.textBaseline = 'middle';
            ctx.fillText(dateStr, padX, padY + 14);

            let curY = padY + 34;
            groups.forEach((g, gi) => {
                if (gi > 0) curY += 18;

                const bannerH = g.subLabel ? groupBannerH + 18 : groupBannerH;
                ctx.fillStyle = '#f5f5f5';
                ctx.font = `700 18px ${fontStack}`;
                ctx.fillText(g.label, padX, curY + (g.subLabel ? 14 : bannerH / 2));
                if (g.subLabel) {
                    ctx.fillStyle = '#a3a3a3';
                    ctx.font = `500 14.5px ${fontStack}`;
                    ctx.fillText(g.subLabel, padX, curY + 35);
                }
                curY += bannerH;

                const rowHeights = g.rows.map(r => Math.max(r.en ? 2 : 1, r.names.length) * lineH + rowPadY * 2);
                const boxH = headerH + rowHeights.reduce((a, b) => a + b, 0);

                drawRoundRect(padX - 4, curY, W - (padX - 4) * 2, boxH, 12);
                ctx.fillStyle = '#1c1c1c';
                ctx.fill();
                ctx.strokeStyle = '#333333';
                ctx.lineWidth = 1;
                ctx.stroke();

                ctx.fillStyle = '#f5f5f5';
                ctx.font = `700 17px ${fontStack}`;
                ctx.fillText(g.leftCol || '崗位', padX + 16, curY + headerH / 2);
                ctx.fillText(g.rightCol || '人員', rightColX, curY + headerH / 2);

                ctx.beginPath();
                ctx.moveTo(padX - 4, curY + headerH);
                ctx.lineTo(W - (padX - 4), curY + headerH);
                ctx.strokeStyle = '#333333';
                ctx.stroke();

                curY += headerH;

                g.rows.forEach((r, ri) => {
                    const rh = rowHeights[ri];
                    const midY = curY + rh / 2;

                    if (r.en) {
                        ctx.fillStyle = '#f5f5f5';
                        ctx.font = `700 17px ${fontStack}`;
                        ctx.fillText(r.zh, padX + 16, midY - 13);

                        ctx.fillStyle = '#d4d4d4';
                        ctx.font = `500 15.5px ${fontStack}`;
                        ctx.fillText(r.en, padX + 16, midY + 14);
                    } else {
                        ctx.fillStyle = '#f5f5f5';
                        ctx.font = `700 17px ${fontStack}`;
                        ctx.fillText(r.zh, padX + 16, midY);
                    }

                    ctx.fillStyle = '#f5f5f5';
                    ctx.font = `700 17px ${fontStack}`;
                    const namesStartY = midY - ((r.names.length - 1) * lineH) / 2;
                    r.names.forEach((name, ni) => {
                        ctx.fillText(name, rightColX, namesStartY + ni * lineH);
                    });

                    curY += rh;
                    if (ri < g.rows.length - 1) {
                        ctx.beginPath();
                        ctx.moveTo(padX + 12, curY);
                        ctx.lineTo(W - padX - 12, curY);
                        ctx.strokeStyle = '#2a2a2a';
                        ctx.stroke();
                    }
                });
            });

            return canvas;
        };

        window.copySchedExportHubImage = async () => {
            const canvas = window._schedExportHubLastCanvas;
            if (!canvas) return window.showToast?.('尚無可複製的圖片', true);
            try {
                const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
                if (!blob) throw new Error('無法產生圖片');
                if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
                    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
                    window.showToast('✅ 已複製圖片！可直接貼上至微信/WhatsApp');
                    return;
                }
                throw new Error('瀏覽器不支援剪貼簿圖片');
            } catch (_) {
                window.showToast('⚠️ 此瀏覽器不支援直接複製圖片，請長按圖片或按「下載圖片」', true);
            }
        };

        window.downloadSchedExportHubImage = () => {
            const canvas = window._schedExportHubLastCanvas;
            if (!canvas) return window.showToast?.('尚無可下載的圖片', true);
            const url = canvas.toDataURL('image/png');
            const a = document.createElement('a');
            a.href = url;
            a.download = `清潔崗位表_${window._schedExportHubState.dateStr || 'export'}.png`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.showToast('💾 已下載圖片 (.png)');
        };

        window.exportClean0630StationSummaryText = (targetDateStr) => window.openSchedExportHub(targetDateStr, 'clean0630', true);

        window._schedExportHubState = { dateStr: '', tab: 'station', filename: '排班匯出.txt', imgScope: 'full' };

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
                    { id: 'station', label: '全日崗位', icon: 'clipboard-list' },
                    { id: 'clean0630', label: '6:00 崗位', icon: 'clock' },
                    { id: 'break', label: '休息時間', icon: 'coffee' },
                    { id: 'clean_img', label: '圖片版', icon: 'image' }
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
            const isCleanImg = activeTab === 'clean_img';
            window._schedExportHubLastCanvas = null;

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
            } else if (isCleanImg) {
                const imgScope = ['full', 'early', 'break'].includes(window._schedExportHubState.imgScope)
                    ? window._schedExportHubState.imgScope
                    : 'full';
                let activeGroups = [];
                let emptyMsg = '此日暫無可匯出資料';
                if (imgScope === 'full') {
                    const fullRes = window.buildDayStationSummaryText(dateStr);
                    if (fullRes.ok && Array.isArray(fullRes.imageRows) && fullRes.imageRows.length) {
                        activeGroups = [{ key: 'full', label: '全日清潔崗位', subLabel: 'Cleaning position / time', rows: fullRes.imageRows }];
                    } else {
                        emptyMsg = fullRes.emptyMsg || emptyMsg;
                    }
                } else if (imgScope === 'break') {
                    const brkRes = window.buildDayBreakScheduleText(dateStr);
                    if (brkRes.ok && Array.isArray(brkRes.imageRows) && brkRes.imageRows.length) {
                        activeGroups = [{ key: 'break', label: '清潔休息時間', subLabel: "Colleague's break time today", leftCol: '人員', rightCol: '休息時間', rows: brkRes.imageRows }];
                    } else {
                        emptyMsg = brkRes.emptyMsg || `【${dateStr}】尚無休息時間資料！`;
                    }
                } else {
                    const res = window.buildClean0630StationSummaryText(dateStr);
                    activeGroups = res.ok && Array.isArray(res.imageGroups) ? res.imageGroups : [];
                    if (!activeGroups.length) {
                        emptyMsg = res.emptyMsg || `【${dateStr}】尚無 06:00 及 07:00–08:00 崗位排班資料！`;
                    }
                }
                let imgDataUrl = '';
                if (activeGroups.length) {
                    const cvs = window._renderCleanStationTableCanvas(dateStr, activeGroups);
                    window._schedExportHubLastCanvas = cvs;
                    imgDataUrl = cvs.toDataURL('image/png');
                }
                const scopeBtns = [
                    { k: 'full', l: '全日崗位' },
                    { k: 'early', l: '只看 6:00和7-8' },
                    { k: 'break', l: '休息時間' }
                ].map(b => `<button type="button" onclick="window._schedExportHubState.imgScope='${b.k}'; window.renderSchedExportHubModal();" class="px-2.5 py-0.5 rounded-lg text-[10.5px] font-black border transition-all ${imgScope === b.k ? 'bg-slate-800 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}">${b.l}</button>`).join('');
                bodyHtml = imgDataUrl
                    ? `<div class="px-3.5 py-1.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap shrink-0">
                           <div class="flex items-center gap-1 flex-wrap">${scopeBtns}</div>
                           <span class="text-[10.5px] font-bold text-slate-400">可點下方一鍵複製圖片或長按儲存</span>
                       </div>
                       <div class="flex-1 overflow-auto p-3 bg-slate-900/5 flex justify-center items-start">
                           <img src="${imgDataUrl}" alt="清潔崗位表" class="w-full max-w-[540px] rounded-xl shadow-lg border border-slate-300 select-all">
                       </div>`
                    : `<div class="px-3.5 py-1.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap shrink-0">
                           <div class="flex items-center gap-1 flex-wrap">${scopeBtns}</div>
                       </div>
                       <div class="flex-1 flex flex-col items-center justify-center p-10 bg-white text-center space-y-2"><span class="text-2xl">📭</span><div class="text-xs font-black text-slate-500">${window.esc(emptyMsg)}</div></div>`;
                footerHtml = `
                    <button type="button" ${imgDataUrl ? '' : 'disabled'} onclick="window.copySchedExportHubImage()" class="w-full py-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white rounded-xl text-xs font-black shadow-sm flex items-center justify-center active:scale-95 transition-all"><i data-lucide="copy" class="w-3.5 h-3.5 mr-1.5"></i>一鍵複製圖片</button>`;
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
            const nonLocalIsId = window.nonLocalDisplayMode === 'id';
            modal.innerHTML = `
                <div class="bg-[#fdfbf7] rounded-2xl w-full ${isExcel ? 'max-w-[98vw] sm:max-w-[96vw]' : (isCleanImg ? 'max-w-[600px]' : 'max-w-[460px]')} max-h-[92dvh] sm:max-h-[88dvh] shadow-2xl border-2 border-slate-200 flex flex-col overflow-hidden ${isFirstOpen ? 'animate-pop-in' : ''}" onclick="event.stopPropagation()">
                    <header class="px-3.5 py-2.5 bg-white border-b border-slate-200 space-y-2 shrink-0">
                        <div class="flex items-center justify-between gap-2">
                            <div class="flex items-center gap-2 min-w-0">
                                <span class="w-2.5 h-2.5 rounded-full bg-indigo-500 shrink-0"></span>
                                <h3 class="font-black text-sm text-slate-800 truncate">排班匯出中心（${isClean ? '清潔' : '客服'}）</h3>
                            </div>
                            <div class="flex items-center gap-1.5 shrink-0">
                                <button type="button" onclick="window.toggleNonLocalDisplayMode?.(); window.renderSchedExportHubModal();" class="px-2 py-0.5 rounded-lg text-[10.5px] font-black border inline-flex items-center gap-1 transition-all active:scale-95 ${nonLocalIsId ? 'bg-amber-500 text-white border-amber-600 shadow-2xs' : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'}" title="切換外地人員顯示編號或姓名">
                                    <span>外地人：${nonLocalIsId ? '顯示編號' : '顯示名稱'}</span>
                                </button>
                                <button type="button" onclick="document.getElementById('schedExportHubModal')?.remove()" class="text-slate-400 hover:text-slate-600 px-1.5 py-0.5 text-sm font-black">✕</button>
                            </div>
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
