        // === 打卡出勤計算模組（匯入打卡表 + 嚴格缺人/保安互補/遲到/漏打卡 + 單頁互動編輯 + 雲端同步 + 異常表匯出） ===
        const ATT_CACHE_KEY = 'work_cache_attendance_records';

        const ATT_SHIFT_RULES = {
            clean: [390, 480, 780, 930],     // 06:30, 08:00, 13:00, 15:30
            cs: [420, 780, 960],             // 07:00, 13:00, 16:00
            security: [420, 1140]            // 07:00, 19:00
        };

        const ATT_DEPT_META = {
            clean: {
                key: 'clean',
                label: '清潔人員',
                short: '清潔',
                pillCls: 'bg-teal-50 text-teal-700 border-teal-200',
                badgeCls: 'bg-teal-600 text-white'
            },
            cs: {
                key: 'cs',
                label: '客服人員',
                short: '客服',
                pillCls: 'bg-blue-50 text-blue-700 border-blue-200',
                badgeCls: 'bg-blue-600 text-white'
            },
            security: {
                key: 'security',
                label: '保安人員',
                short: '保安',
                pillCls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
                badgeCls: 'bg-indigo-600 text-white'
            }
        };

        // Fail-Closed 權限守衛：僅管理員或明確開放 attendance 選單權限者可存取
        const _canUseAttendance = () => {
            if (window.isAdminUnlocked?.()) return true;
            return typeof window.canCurrentUserUseSettingsMenu === 'function'
                && window.canCurrentUserUseSettingsMenu('attendance') === true;
        };

        const _requireAttendanceAccess = (silent = false) => {
            if (_canUseAttendance()) return true;
            if (!silent) window.showToast?.('🔒 此功能未開放權限', true);
            return false;
        };

        const _ATT_META_FIELDS = new Set(['name', 'dept', 'empNo']);
        const _ATT_LATE_FIELDS = new Set(['displayPerson', 'expectedStr', 'reason', 'note']);

        // 打卡出勤資料僅保留於記憶體（不落盤 localStorage，避免共用裝置殘留員工明文個資）
        try { localStorage.removeItem(ATT_CACHE_KEY); } catch (_) {}
        window.attendanceStore = { months: {}, activeMonth: '', updatedAt: 0 };

        const _attBytesToB64 = (bytes) => {
            let bin = '';
            const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
            for (let i = 0; i < arr.length; i += 0x8000) {
                bin += String.fromCharCode.apply(null, arr.subarray(i, i + 0x8000));
            }
            return btoa(bin);
        };

        const _attB64ToBytes = (b64) => {
            const bin = atob(String(b64 || ''));
            const arr = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
            return arr;
        };

        const _attDeriveAesKey = async (pwd, saltBytes) => {
            if (!window.crypto || !window.crypto.subtle) {
                throw new Error('瀏覽器不支援安全加密模組（請使用 HTTPS 或現代瀏覽器）');
            }
            const enc = new TextEncoder();
            const keyMaterial = await window.crypto.subtle.importKey(
                'raw',
                enc.encode(String(pwd || '')),
                'PBKDF2',
                false,
                ['deriveKey']
            );
            return window.crypto.subtle.deriveKey(
                { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
                keyMaterial,
                { name: 'AES-GCM', length: 256 },
                false,
                ['encrypt', 'decrypt']
            );
        };

        const _attEncryptPayload = async (plainObj, pwd) => {
            const salt = window.crypto.getRandomValues(new Uint8Array(16));
            const iv = window.crypto.getRandomValues(new Uint8Array(12));
            const key = await _attDeriveAesKey(pwd, salt);
            const enc = new TextEncoder();
            const cipherBuf = await window.crypto.subtle.encrypt(
                { name: 'AES-GCM', iv },
                key,
                enc.encode(JSON.stringify(plainObj))
            );
            return {
                encrypted: true,
                v: 1,
                alg: 'AES-GCM-256',
                salt: _attBytesToB64(salt),
                iv: _attBytesToB64(iv),
                cipher: _attBytesToB64(new Uint8Array(cipherBuf)),
                updatedAt: plainObj.updatedAt || Date.now()
            };
        };

        const _attDecryptPayload = async (docData, pwd) => {
            const salt = _attB64ToBytes(docData.salt);
            const iv = _attB64ToBytes(docData.iv);
            const cipher = _attB64ToBytes(docData.cipher);
            const key = await _attDeriveAesKey(pwd, salt);
            const plainBuf = await window.crypto.subtle.decrypt(
                { name: 'AES-GCM', iv },
                key,
                cipher
            );
            const dec = new TextDecoder();
            return JSON.parse(dec.decode(plainBuf));
        };

        const _attLoadLayoutPrefs = () => {
            const p = (typeof getLocal === 'function') ? getLocal('work_att_layout_prefs', null) : null;
            return {
                rowPy: (p && Number.isFinite(Number(p.rowPy))) ? Number(p.rowPy) : 1,
                colW: (p && Number.isFinite(Number(p.colW))) ? Number(p.colW) : 78,
                fontSize: (p && Number.isFinite(Number(p.fontSize))) ? Number(p.fontSize) : 10
            };
        };
        const _attInitLayout = _attLoadLayoutPrefs();

        const _attLoadUiPrefs = () => {
            const p = (typeof getLocal === 'function') ? getLocal('work_att_ui_prefs', null) : null;
            return (p && typeof p === 'object') ? p : {};
        };
        const _attSaveUiPrefs = () => {
            if (typeof safeSetLocal !== 'function') return;
            const u = window._attUI || {};
            safeSetLocal('work_att_ui_prefs', {
                deptFilter: u.deptFilter,
                statusFilter: u.statusFilter,
                markLate: !!u.markLate,
                markMissing: !!u.markMissing,
                markShortage: !!u.markShortage,
                hideOffInRange: !!u.hideOffInRange,
                lateMaxMins: Number(u.lateMaxMins) || 15,
                needSecurityNight: !!u.needSecurityNight,
                searchQuery: String(u.searchQuery || ''),
                dayFrom: u.dayFrom,
                dayTo: u.dayTo
            });
        };
        const _attInitUi = _attLoadUiPrefs();

        window._attUI = {
            deptFilter: _attInitUi.deptFilter || 'all',
            statusFilter: _attInitUi.statusFilter || 'all',
            markLate: _attInitUi.markLate !== undefined ? !!_attInitUi.markLate : true,
            markMissing: _attInitUi.markMissing !== undefined ? !!_attInitUi.markMissing : true,
            markShortage: _attInitUi.markShortage !== undefined ? !!_attInitUi.markShortage : true,
            hideOffInRange: !!_attInitUi.hideOffInRange,
            lateMaxMins: Number(_attInitUi.lateMaxMins) || 15,
            needSecurityNight: !!_attInitUi.needSecurityNight,
            searchQuery: String(_attInitUi.searchQuery || ''),
            dayFrom: _attInitUi.dayFrom !== undefined ? _attInitUi.dayFrom : null,
            dayTo: _attInitUi.dayTo !== undefined ? _attInitUi.dayTo : null,
            rowPy: _attInitLayout.rowPy,
            colW: _attInitLayout.colW,
            fontSize: _attInitLayout.fontSize,
            mobileZoom: Math.max(0.65, Math.min(1.45, Number(_attInitLayout.mobileZoom) || 0.85)),
            mobileFiltersOpen: false,
            selectedDayIdx: null,
            showExportPanel: true,
            editingCell: null
        };

        window.attAdjustMobileZoom = (delta, exactVal = null) => {
            const cur = Number(window._attUI.mobileZoom) || 0.85;
            const next = Math.max(0.65, Math.min(1.45, Math.round(((exactVal !== null ? exactVal : (cur + delta))) * 20) / 20));
            window._attUI.mobileZoom = next;
            const wrap = document.getElementById('attTableScrollWrap');
            if (wrap) wrap.style.setProperty('--att-m-zoom', String(next));
            const lbl = document.getElementById('attMobileZoomLabel');
            if (lbl) lbl.textContent = `${Math.round(next * 100)}%`;
            if (typeof safeSetLocal === 'function') {
                safeSetLocal('work_att_layout_prefs', {
                    rowPy: window._attUI.rowPy,
                    colW: window._attUI.colW,
                    fontSize: window._attUI.fontSize,
                    mobileZoom: window._attUI.mobileZoom
                });
            }
        };

        window.attToggleMobileFilters = () => {
            window._attUI.mobileFiltersOpen = !window._attUI.mobileFiltersOpen;
            window.renderAttendanceModal();
        };

        window.attUpdateLayoutVar = (key, val) => {
            const num = Number(val);
            if (!Number.isFinite(num)) return;
            window._attUI[key] = num;
            const wrap = document.getElementById('attTableScrollWrap');
            if (wrap) {
                if (key === 'rowPy') wrap.style.setProperty('--att-py', `${num}px`);
                if (key === 'colW') wrap.style.setProperty('--att-col-w', `${num}px`);
                if (key === 'fontSize') wrap.style.setProperty('--att-fs', `${num}px`);
            }
            const lbl = document.getElementById(`attSliderVal_${key}`);
            if (lbl) lbl.textContent = `${num}`;
            if (typeof safeSetLocal === 'function') {
                safeSetLocal('work_att_layout_prefs', {
                    rowPy: window._attUI.rowPy,
                    colW: window._attUI.colW,
                    fontSize: window._attUI.fontSize,
                    mobileZoom: window._attUI.mobileZoom
                });
            }
        };

        const _attPad2 = (n) => String(Math.max(0, Math.floor(Number(n) || 0))).padStart(2, '0');

        const _attMinsToHHMM = (mins, padHour = true) => {
            const m = Math.max(0, Math.round(Number(mins) || 0));
            const hh = Math.floor(m / 60);
            const mm = m % 60;
            return `${padHour ? _attPad2(hh) : hh}:${_attPad2(mm)}`;
        };

        const _attMinsToDuration = (mins) => {
            const m = Math.max(0, Math.round(Number(mins) || 0));
            const hh = Math.floor(m / 60);
            const mm = m % 60;
            return `${hh}:${_attPad2(mm)}:00`;
        };

        const _attNormDeptKey = (deptStr) => {
            const s = String(deptStr || '').trim();
            if (/清潔|清洁/.test(s)) return 'clean';
            if (/客服/.test(s)) return 'cs';
            if (/保安/.test(s)) return 'security';
            return 'other';
        };

        const _attParsePunches = (rawText) => {
            const str = String(rawText || '').trim();
            if (!str || str === '-') return [];
            const norm = str.replace(/：/g, ':').replace(/\r/g, '');
            const tokens = norm.split(/[\n,;\/\s]+/).map(t => t.trim()).filter(Boolean);
            const mins = [];
            tokens.forEach(tok => {
                const m = tok.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
                if (!m) return;
                const h = parseInt(m[1], 10);
                const mm = parseInt(m[2], 10);
                if (h >= 0 && h <= 24 && mm >= 0 && mm <= 59) {
                    const tot = h === 24 && mm === 0 ? 1440 : h * 60 + mm;
                    if (tot <= 1440) mins.push(tot);
                }
            });
            mins.sort((a, b) => a - b);
            return mins;
        };

        const _attFormatDayHeader = (dayObj, idx) => {
            if (!dayObj) return { short: `${idx + 1}日`, sub: '', fullDate: '', isWeekend: false };
            const dateStr = String(dayObj.date || '');
            const week = String(dayObj.week || '');
            const dayNum = dayObj.dayNum || (idx + 1);
            const isWeekend = /六|日/.test(week);
            const short = dateStr ? dateStr.slice(5).replace('-', '/') : `${dayNum}日`;
            return { short, sub: week, fullDate: dateStr, isWeekend, dayNum };
        };

        const _attExtractDisplayCode = (emp) => {
            const nm = String(emp?.name || '').trim();
            const no = String(emp?.empNo || '').trim();
            // 若員工編號是 CS01703 -> 保留原編號或自動格式，使用者也可在預覽直接修改
            const mPrefix = nm.match(/^([A-Za-z]{2,}\d+(?:-\d+)?)/);
            if (mPrefix) return mPrefix[1];
            if (no && /[A-Za-z]/.test(no)) {
                const csMatch = no.match(/^(CS|EH|YL)(\d{3,4})(0\d)$/i);
                if (csMatch) {
                    return `${csMatch[1].toUpperCase()}${csMatch[2]}-${parseInt(csMatch[3], 10)}`;
                }
                return no;
            }
            return nm || no;
        };

        const _attGetActiveMonthKey = () => {
            const months = window.attendanceStore?.months || {};
            const keys = Object.keys(months).sort().reverse();
            if (!keys.length) return '';
            if (window.attendanceStore.activeMonth && months[window.attendanceStore.activeMonth]) {
                return window.attendanceStore.activeMonth;
            }
            window.attendanceStore.activeMonth = keys[0];
            return keys[0];
        };

        const _attGetActiveDataset = () => {
            const k = _attGetActiveMonthKey();
            return k ? (window.attendanceStore.months[k] || null) : null;
        };

        window.saveAttendanceStore = async (silentToast = false) => {
            if (!_requireAttendanceAccess(silentToast)) return false;
            if (!window.attendanceStore || typeof window.attendanceStore !== 'object') {
                window.attendanceStore = { months: {}, activeMonth: '', updatedAt: 0 };
            }
            const nowTs = Date.now();
            window.attendanceStore.updatedAt = nowTs;
            window._attLastSavedUpdatedAt = nowTs;
            const payload = {
                months: window.attendanceStore.months,
                activeMonth: window.attendanceStore.activeMonth || '',
                updatedAt: nowTs
            };
            try {
                if (typeof syncConfig === 'function') {
                    await syncConfig('attendance_records', payload);
                }
                if (!silentToast && typeof window.showToast === 'function') {
                    window.showToast('✅ 打卡資料已同步至雲端');
                }
                return true;
            } catch (err) {
                console.error('儲存打卡資料失敗：', err);
                window.showToast?.(`⚠️ 儲存失敗：${err?.message || '請稍後再試'}`, true);
                return false;
            }
        };

        // === 核心分析引擎（逐分鐘計算：嚴格缺人、保安互補、遲到 1 分鐘起算、漏打卡） ===
        const _attMergeShortageRanges = (headcount, reqFn, startMin, endMin) => {
            const ranges = [];
            let cur = null;
            for (let m = startMin; m < endMin; m++) {
                const req = reqFn(m);
                const actual = headcount[m] || 0;
                if (actual < req) {
                    const lack = req - actual;
                    if (cur && cur.end === m && cur.actual === actual && cur.req === req) {
                        cur.end = m + 1;
                    } else {
                        if (cur) ranges.push(cur);
                        cur = { start: m, end: m + 1, actual, req, lack };
                    }
                } else if (cur) {
                    ranges.push(cur);
                    cur = null;
                }
            }
            if (cur) ranges.push(cur);
            return ranges;
        };

        const _attAnalyzeDataset = (ds) => {
            if (!ds || !Array.isArray(ds.days) || !Array.isArray(ds.employees)) {
                return {
                    dayStats: [],
                    empStats: [],
                    cellMeta: {},
                    lateRecords: [],
                    missingRecords: [],
                    totals: { days: 0, perfectDays: 0, shortageDays: 0, lateCount: 0, missingCount: 0, activeEmployees: 0 }
                };
            }

            const ui = window._attUI;
            const lateMin = 1;
            const lateMax = Math.max(1, Number(ui.lateMaxMins) || 15);
            const needSecNight = !!ui.needSecurityNight;
            const overrides = ds.overrides || {}; // key `${empId}_${dayIdx}` -> { expectedStr, reason, note, ignoreLate, displayPerson }

            const dayCount = ds.days.length;
            const empCount = ds.employees.length;

            // 先準備所有人員各日打卡解析與跨日配對（保安用）
            const parsedMatrix = [];
            const secAllTimesByEmp = [];

            for (let eIdx = 0; eIdx < empCount; eIdx++) {
                const emp = ds.employees[eIdx];
                const deptKey = _attNormDeptKey(emp.dept);
                const rowPunches = [];
                const secTimes = [];
                for (let dIdx = 0; dIdx < dayCount; dIdx++) {
                    const rawCell = (emp.cells && emp.cells[dIdx] != null) ? String(emp.cells[dIdx]) : '';
                    const mins = _attParsePunches(rawCell);
                    rowPunches.push(mins);
                    if (deptKey === 'security') {
                        mins.forEach(mm => secTimes.push({ day: dIdx, min: mm }));
                    }
                }
                parsedMatrix.push(rowPunches);
                secTimes.sort((a, b) => (a.day !== b.day ? a.day - b.day : a.min - b.min));
                secAllTimesByEmp.push(secTimes);
            }

            const cellMeta = {};      // `${eIdx}_${dIdx}` -> { punches, isMissing, isLate, lateItems, rawText }
            const lateRecords = [];
            const missingRecords = [];
            const empStats = ds.employees.map((emp, eIdx) => ({
                eIdx,
                deptKey: _attNormDeptKey(emp.dept),
                lateCount: 0,
                missingCount: 0,
                workDays: 0
            }));

            // 1. 掃描每個人、每一天的遲到與漏打卡
            for (let eIdx = 0; eIdx < empCount; eIdx++) {
                const emp = ds.employees[eIdx];
                const deptKey = empStats[eIdx].deptKey;
                const shiftStarts = ATT_SHIFT_RULES[deptKey] || [420, 450, 480, 780, 930];

                for (let dIdx = 0; dIdx < dayCount; dIdx++) {
                    const punches = parsedMatrix[eIdx][dIdx];
                    const rawText = (emp.cells && emp.cells[dIdx] != null) ? String(emp.cells[dIdx]).trim() : '';
                    if (punches.length > 0) empStats[eIdx].workDays++;

                    const isMissing = punches.length > 0 && (punches.length % 2 !== 0);
                    const cellKey = `${emp.id}_${dIdx}`;
                    const ov = overrides[cellKey] || {};

                    const lateItems = [];
                    if (!ov.ignoreLate && !isMissing && punches.length > 0) {
                        for (let pIdx = 0; pIdx < punches.length; pIdx += 2) {
                            const punchM = punches[pIdx];
                            // 若使用者有手動覆寫「應返時間」
                            if (pIdx === 0 && ov.expectedStr) {
                                const ep = _attParsePunches(ov.expectedStr);
                                if (ep.length > 0 && punchM > ep[0]) {
                                    lateItems.push({
                                        expectedMins: ep[0],
                                        expectedStr: _attMinsToHHMM(ep[0], false),
                                        actualMins: punchM,
                                        actualStr: _attMinsToHHMM(punchM, false),
                                        lateMins: punchM - ep[0]
                                    });
                                    continue;
                                }
                            }
                            if (pIdx === 0 && ov.forceLate) {
                                // 手動強制標記遲到：找最接近且早於打卡時間的班別整點
                                let bestS = shiftStarts[0] || 420;
                                for (let s = 0; s < shiftStarts.length; s++) {
                                    if (shiftStarts[s] < punchM) bestS = shiftStarts[s];
                                }
                                const lMins = Math.max(1, punchM - bestS);
                                lateItems.push({
                                    expectedMins: bestS,
                                    expectedStr: _attMinsToHHMM(bestS, false),
                                    actualMins: punchM,
                                    actualStr: _attMinsToHHMM(punchM, false),
                                    lateMins: lMins
                                });
                                continue;
                            }
                            let matchedShift = null;
                            for (let s = 0; s < shiftStarts.length; s++) {
                                const diff = punchM - shiftStarts[s];
                                if (diff >= lateMin && diff <= lateMax) {
                                    matchedShift = shiftStarts[s];
                                    break;
                                }
                            }
                            if (matchedShift !== null) {
                                lateItems.push({
                                    expectedMins: matchedShift,
                                    expectedStr: _attMinsToHHMM(matchedShift, false),
                                    actualMins: punchM,
                                    actualStr: _attMinsToHHMM(punchM, false),
                                    lateMins: punchM - matchedShift
                                });
                            }
                        }
                    }

                    const isLate = lateItems.length > 0;
                    if (isMissing) {
                        empStats[eIdx].missingCount++;
                        missingRecords.push({
                            eIdx,
                            dIdx,
                            emp,
                            deptKey,
                            day: ds.days[dIdx],
                            punches,
                            rawText
                        });
                    }
                    if (isLate) {
                        empStats[eIdx].lateCount += lateItems.length;
                        lateItems.forEach(item => {
                            lateRecords.push({
                                cellKey,
                                eIdx,
                                dIdx,
                                emp,
                                deptKey,
                                day: ds.days[dIdx],
                                displayPerson: ov.displayPerson || _attExtractDisplayCode(emp),
                                expectedStr: item.expectedStr,
                                actualStr: item.actualStr,
                                lateMins: item.lateMins,
                                reason: ov.reason || '',
                                note: ov.note || ''
                            });
                        });
                    }

                    cellMeta[`${eIdx}_${dIdx}`] = {
                        cellKey,
                        punches,
                        rawText,
                        isMissing,
                        isLate,
                        lateItems,
                        ignoredLate: !!ov.ignoreLate,
                        reason: ov.reason || '',
                        note: ov.note || ''
                    };
                }
            }

            // 依日期、部門排序遲到清單
            lateRecords.sort((a, b) => (a.dIdx !== b.dIdx ? a.dIdx - b.dIdx : a.eIdx - b.eIdx));

            // 2. 逐日、逐部門計算缺人與精準缺人時間段
            const dayStats = [];
            let perfectDays = 0;
            let shortageDays = 0;

            for (let dIdx = 0; dIdx < dayCount; dIdx++) {
                const hcClean = new Array(1440).fill(0);
                const hcCs = new Array(1440).fill(0);
                const hcSec = new Array(1440).fill(0);

                let cleanHasAny = false;
                let csHasAny = false;
                let secHasAny = false;

                for (let eIdx = 0; eIdx < empCount; eIdx++) {
                    const deptKey = empStats[eIdx].deptKey;
                    const punches = parsedMatrix[eIdx][dIdx];

                    if (deptKey === 'clean' && punches.length > 0) {
                        cleanHasAny = true;
                        for (let j = 0; j < punches.length - 1; j += 2) {
                            const s = punches[j], e = punches[j + 1] === 0 ? 1440 : punches[j + 1];
                            for (let m = s; m < e && m < 1440; m++) hcClean[m]++;
                        }
                    } else if (deptKey === 'cs' && punches.length > 0) {
                        csHasAny = true;
                        for (let j = 0; j < punches.length - 1; j += 2) {
                            const s = punches[j], e = punches[j + 1] === 0 ? 1440 : punches[j + 1];
                            for (let m = s; m < e && m < 1440; m++) hcCs[m]++;
                        }
                    } else if (deptKey === 'security') {
                        const allT = secAllTimesByEmp[eIdx];
                        if (punches.length > 0) secHasAny = true;
                        for (let j = 0; j < allT.length - 1; j += 2) {
                            const st = allT[j], ed = allT[j + 1];
                            if (st.day === dIdx && ed.day === dIdx) {
                                for (let m = st.min; m < ed.min && m < 1440; m++) hcSec[m]++;
                            } else if (st.day < dIdx && ed.day === dIdx) {
                                secHasAny = true;
                                for (let m = 0; m < ed.min && m < 1440; m++) hcSec[m]++;
                            } else if (st.day === dIdx && ed.day > dIdx) {
                                for (let m = st.min; m < 1440; m++) hcSec[m]++;
                            } else if (st.day < dIdx && ed.day > dIdx) {
                                secHasAny = true;
                                for (let m = 0; m < 1440; m++) hcSec[m]++;
                            }
                        }
                    }
                }

                const dayHasAnyData = cleanHasAny || csHasAny || secHasAny;

                // --- 清潔計算（嚴格 06:30 起算，無緩衝） ---
                let minCleanA = 9999, minCleanB = 9999, minCleanC = 9999;
                for (let m = 390; m < 1320; m++) if (hcClean[m] < minCleanA) minCleanA = hcClean[m];
                for (let m = 390; m < 1200; m++) if (hcClean[m] < minCleanB) minCleanB = hcClean[m];
                for (let m = 480; m < 1140; m++) if (hcClean[m] < minCleanC) minCleanC = hcClean[m];
                if (minCleanA === 9999) minCleanA = 0;
                if (minCleanB === 9999) minCleanB = 0;
                if (minCleanC === 9999) minCleanC = 0;
                const cleanA = minCleanA;
                const cleanB = Math.max(0, minCleanB - minCleanA);
                const cleanC = Math.max(0, minCleanC - minCleanB);
                const cleanReqFn = (m) => {
                    if (m >= 480 && m < 1140) return 10;
                    if ((m >= 390 && m < 480) || (m >= 1140 && m < 1200)) return 8;
                    if (m >= 1200 && m < 1320) return 6;
                    return 0;
                };
                const cleanShortages = dayHasAnyData ? _attMergeShortageRanges(hcClean, cleanReqFn, 390, 1320) : [];
                const cleanOk = !dayHasAnyData || cleanShortages.length === 0;

                // --- 客服計算（嚴格 07:00 起算，無緩衝） ---
                let minCs1900 = 9999, minCs1930 = 9999, minCs2200 = 9999;
                for (let m = 420; m < 1140; m++) if (hcCs[m] < minCs1900) minCs1900 = hcCs[m];
                for (let m = 420; m < 1170; m++) if (hcCs[m] < minCs1930) minCs1930 = hcCs[m];
                for (let m = 1170; m < 1320; m++) if (hcCs[m] < minCs2200) minCs2200 = hcCs[m];
                if (minCs1900 === 9999) minCs1900 = 0;
                if (minCs1930 === 9999) minCs1930 = 0;
                if (minCs2200 === 9999) minCs2200 = 0;
                const cs2200 = minCs2200;
                const cs1930 = Math.max(0, minCs1930 - minCs2200);
                const cs1900 = Math.max(0, minCs1900 - minCs1930);
                const csReqFn = (m) => {
                    if (m >= 420 && m < 1140) return 7;
                    if (m >= 1140 && m < 1170) return 6;
                    if (m >= 1170 && m < 1320) return 2;
                    return 0;
                };
                const csShortages = dayHasAnyData ? _attMergeShortageRanges(hcCs, csReqFn, 420, 1320) : [];
                const csOk = !dayHasAnyData || csShortages.length === 0;

                // --- 保安計算（支援早到互補早收：若 07:15-18:40 核心滿 2 人且總工時/早到抵銷交接差額即互補達標） ---
                const secRawDayShortages = dayHasAnyData ? _attMergeShortageRanges(hcSec, () => 2, 420, 1140) : [];
                let secEarlyCredit = 0; // 06:00-07:00 早到分鐘 + 19:00-19:45 延後分鐘
                for (let m = 360; m < 420; m++) secEarlyCredit += hcSec[m];
                for (let m = 1140; m < 1185; m++) secEarlyCredit += hcSec[m];

                let secRawLackMins = 0;
                let secCoreHasGap = false; // 07:30 (450) ~ 18:30 (1110) 以外才算早到互補早收區
                for (let m = 420; m < 1140; m++) {
                    if (hcSec[m] < 2) {
                        secRawLackMins += (2 - hcSec[m]);
                        if (m >= 450 && m < 1110) secCoreHasGap = true;
                    }
                }

                let secComplemented = false;
                let secShortages = secRawDayShortages;
                if (dayHasAnyData && secRawDayShortages.length > 0 && !secCoreHasGap && secEarlyCredit >= secRawLackMins) {
                    secComplemented = true;
                    secShortages = [];
                }

                if (dayHasAnyData && needSecNight) {
                    const nightPre = _attMergeShortageRanges(hcSec, () => 1, 0, 410);     // 00:00-06:50
                    const nightPost = _attMergeShortageRanges(hcSec, () => 1, 1145, 1440); // 19:05-24:00
                    secShortages = [...secShortages, ...nightPre, ...nightPost];
                }

                let secMinCore = 9999;
                for (let m = 450; m < 1110; m++) if (hcSec[m] < secMinCore) secMinCore = hcSec[m];
                if (secMinCore === 9999) secMinCore = 0;
                const secOk = !dayHasAnyData || secShortages.length === 0;

                const dayLateList = lateRecords.filter(r => r.dIdx === dIdx);
                const dayMissingList = missingRecords.filter(r => r.dIdx === dIdx);

                // 依目前部門篩選判斷該日整體是否達標
                const anyDeptShort = !cleanOk || !csOk || !secOk;
                if (dayHasAnyData) {
                    if (anyDeptShort) shortageDays++;
                    else perfectDays++;
                }

                dayStats.push({
                    dIdx,
                    day: ds.days[dIdx],
                    hasData: dayHasAnyData,
                    clean: {
                        ok: cleanOk,
                        a: cleanA,
                        b: cleanB,
                        c: cleanC,
                        shortages: cleanShortages
                    },
                    cs: {
                        ok: csOk,
                        c2200: cs2200,
                        c1930: cs1930,
                        c1900: cs1900,
                        shortages: csShortages
                    },
                    security: {
                        ok: secOk,
                        complemented: secComplemented,
                        earlyCredit: secEarlyCredit,
                        rawLackMins: secRawLackMins,
                        minCore: secMinCore,
                        shortages: secShortages
                    },
                    lateList: dayLateList,
                    missingList: dayMissingList
                });
            }

            return {
                dayStats,
                empStats,
                cellMeta,
                lateRecords,
                missingRecords,
                totals: {
                    days: dayStats.filter(d => d.hasData).length,
                    perfectDays,
                    shortageDays,
                    lateCount: lateRecords.length,
                    missingCount: missingRecords.length,
                    activeEmployees: empCount
                }
            };
        };

        // === 解析匯入的打卡表（支援 .xlsm / .xlsx / .xls / .csv） ===
        const _attParseImportedMatrix = (matrix, fileName = '') => {
            if (!Array.isArray(matrix) || matrix.length < 2) {
                throw new Error('檔案內容過少，無法辨識打卡表');
            }

            // 尋找表頭列（包含「姓名」與「部门名称/部門名稱」）
            let headerRowIdx = 0;
            for (let r = 0; r < Math.min(8, matrix.length); r++) {
                const row = matrix[r] || [];
                const joined = row.map(c => String(c || '').trim()).join('|');
                if (joined.includes('姓名') && (/部门|部門/.test(joined) || /工号|工號|編號/.test(joined))) {
                    headerRowIdx = r;
                    break;
                }
            }

            const header = (matrix[headerRowIdx] || []).map(c => String(c == null ? '' : c).trim());
            const colName = header.findIndex(h => /姓名/.test(h));
            const colDept = header.findIndex(h => /部门|部門/.test(h));
            const colEmpNo = header.findIndex(h => /工号|工號|員工編號|編號/.test(h));

            if (colName === -1 || colDept === -1) {
                throw new Error('找不到「姓名」或「部門名稱」欄位，請確認為考勤打卡時間表');
            }

            // 從檔名或表頭推斷年月 (例如 20261201-20261231 或 2026-12-01)
            let inferredYM = '';
            const fnMatch = String(fileName || '').match(/(20\d{2})[-_年]?(\d{2})/);
            if (fnMatch) inferredYM = `${fnMatch[1]}-${fnMatch[2]}`;

            const dayCols = [];
            const weekNames = ['日', '一', '二', '三', '四', '五', '六'];

            for (let c = 0; c < header.length; c++) {
                if (c === colName || c === colDept || c === colEmpNo) continue;
                const h = header[c];
                if (!h || /考勤规则|考勤規則/.test(h)) continue;

                // 格式 1: 2026-12-01（周二） / 2026/12/01
                const fullM = h.match(/(20\d{2})[-\/](\d{1,2})[-\/](\d{1,2})(?:[（(]?周?([一二三四五六日天])[)）]?)?/);
                if (fullM) {
                    const y = fullM[1];
                    const mo = _attPad2(fullM[2]);
                    const d = _attPad2(fullM[3]);
                    if (!inferredYM) inferredYM = `${y}-${mo}`;
                    let wk = fullM[4] || '';
                    if (!wk) {
                        const dt = new Date(Number(y), Number(mo) - 1, Number(d));
                        wk = weekNames[dt.getDay()];
                    }
                    dayCols.push({ colIdx: c, date: `${y}-${mo}-${d}`, dayNum: Number(d), week: wk });
                    continue;
                }

                // 格式 2: 1, 2, 5周六, 6周日
                const shortM = h.match(/^(\d{1,2})(?:[（(]?周?([一二三四五六日天])[)）]?)?$/);
                if (shortM) {
                    const dNum = parseInt(shortM[1], 10);
                    if (dNum >= 1 && dNum <= 31) {
                        const ym = inferredYM || (new Date().toISOString().slice(0, 7));
                        const [y, mo] = ym.split('-');
                        let wk = shortM[2] || '';
                        if (!wk) {
                            const dt = new Date(Number(y), Number(mo) - 1, dNum);
                            wk = weekNames[dt.getDay()];
                        }
                        dayCols.push({ colIdx: c, date: `${y}-${mo}-${_attPad2(dNum)}`, dayNum: dNum, week: wk });
                    }
                }
            }

            if (!dayCols.length) {
                throw new Error('找不到日期欄位，請確認打卡表格式');
            }

            const monthKey = inferredYM || dayCols[0].date.slice(0, 7);
            const employees = [];
            let skippedInactive = 0;

            for (let r = headerRowIdx + 1; r < matrix.length; r++) {
                const row = matrix[r];
                if (!row || !row.length) continue;
                const name = String(row[colName] == null ? '' : row[colName]).trim();
                const dept = String(row[colDept] == null ? '' : row[colDept]).trim();
                const empNo = colEmpNo >= 0 ? String(row[colEmpNo] == null ? '' : row[colEmpNo]).trim() : '';

                // 略過空白列與表尾統計列
                if (!name || !dept) continue;

                const cells = [];
                let hasAnyPunch = false;
                for (let i = 0; i < dayCols.length; i++) {
                    const rawVal = row[dayCols[i].colIdx];
                    const txt = String(rawVal == null ? '' : rawVal).replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
                    const normalized = (txt === '-' || txt === '') ? '' : txt;
                    if (normalized && _attParsePunches(normalized).length > 0) {
                        hasAnyPunch = true;
                    }
                    cells.push(normalized);
                }

                const cleanId = `emp_${(empNo || name).replace(/[^A-Za-z0-9\u4e00-\u9fff_-]/g, '').slice(0, 24)}_${employees.length}`;
                employees.push({
                    id: cleanId,
                    name,
                    dept,
                    empNo,
                    cells
                });
            }

            // 保留打卡表匯入時的原始人員順序

            return {
                monthKey,
                fileName: String(fileName || ''),
                importedAt: Date.now(),
                days: dayCols.map(d => ({ date: d.date, dayNum: d.dayNum, week: d.week })),
                employees,
                overrides: {},
                skippedInactive
            };
        };

        // === 復原 / 重做（Undo / Redo）歷史堆疊 ===
        window._attUndoStack = window._attUndoStack || [];
        window._attRedoStack = window._attRedoStack || [];

        window.attPushUndoSnapshot = () => {
            if (!_requireAttendanceAccess(true)) return;
            const mk = _attGetActiveMonthKey();
            const ds = _attGetActiveDataset();
            if (!mk || !ds) return;
            try {
                const snap = JSON.stringify(ds);
                window._attUndoStack.push({ mk, snap });
                if (window._attUndoStack.length > 30) window._attUndoStack.shift();
                window._attRedoStack = [];
            } catch (_) {}
        };

        window.attUndo = () => {
            if (!_requireAttendanceAccess()) return;
            if (!window._attUndoStack.length) return window.showToast?.('沒有可復原的步驟');
            const prev = window._attUndoStack.pop();
            const curDs = window.attendanceStore?.months?.[prev.mk];
            if (curDs) {
                try { window._attRedoStack.push({ mk: prev.mk, snap: JSON.stringify(curDs) }); } catch (_) {}
            }
            try {
                window.attendanceStore.months[prev.mk] = JSON.parse(prev.snap);
                window.attendanceStore.activeMonth = prev.mk;
                window.saveAttendanceStore(true);
                window.renderAttendanceModal();
                window.showToast?.('↶ 已復原上一步');
            } catch (_) {}
        };

        window.attRedo = () => {
            if (!_requireAttendanceAccess()) return;
            if (!window._attRedoStack.length) return window.showToast?.('沒有可重做的步驟');
            const next = window._attRedoStack.pop();
            const curDs = window.attendanceStore?.months?.[next.mk];
            if (curDs) {
                try { window._attUndoStack.push({ mk: next.mk, snap: JSON.stringify(curDs) }); } catch (_) {}
            }
            try {
                window.attendanceStore.months[next.mk] = JSON.parse(next.snap);
                window.attendanceStore.activeMonth = next.mk;
                window.saveAttendanceStore(true);
                window.renderAttendanceModal();
                window.showToast?.('↷ 已重做下一步');
            } catch (_) {}
        };

        window.attDeleteEmployee = (eIdx, ev) => {
            if (ev) ev.stopPropagation();
            if (!_requireAttendanceAccess()) return;
            const ds = _attGetActiveDataset();
            if (!ds || !ds.employees[eIdx]) return;
            const emp = ds.employees[eIdx];
            const doDeleteEmp = () => {
                window.attPushUndoSnapshot();
                ds.employees.splice(eIdx, 1);
                if (ds.overrides && emp.id) {
                    Object.keys(ds.overrides).forEach(k => {
                        if (k.startsWith(`${emp.id}_`)) delete ds.overrides[k];
                    });
                }
                window.writeGalleryLog?.('刪除打卡人員', emp.name);
                window.saveAttendanceStore(true);
                window.renderAttendanceModal();
            };
            if (typeof window.showConfirm === 'function') {
                window.showConfirm('刪除打卡人員', `確定要刪除人員「${emp.name}」及本月打卡數據嗎？`, doDeleteEmp);
            } else {
                doDeleteEmp();
            }
            window.showToast?.(`🗑️ 已刪除「${emp.name}」並同步雲端`);
        };

        window.startAttendanceInlineMetaEdit = (tdEl, eIdx, field) => {
            if (!_requireAttendanceAccess()) return;
            if (!_ATT_META_FIELDS.has(field)) return;
            if (!tdEl || tdEl.querySelector('input')) return;
            const ds = _attGetActiveDataset();
            if (!ds || !ds.employees[eIdx]) return;
            const curVal = String(ds.employees[eIdx][field] || '');
            tdEl.innerHTML = `<input type="text" value="${window.escAttr(curVal)}" onclick="event.stopPropagation()"
                onblur="window.commitAttendanceInlineMetaEdit(${eIdx}, '${field}', this.value)"
                onkeydown="if(event.key==='Enter'){event.preventDefault();this.blur();}else if(event.key==='Escape'){event.preventDefault();window.renderAttendanceModal();}"
                class="w-full min-w-[60px] rounded border border-indigo-500 bg-white px-1.5 py-0.5 text-[11px] font-bold text-slate-900 focus:outline-none">`;
            const inp = tdEl.querySelector('input');
            if (inp) {
                inp.focus();
                inp.select();
            }
        };

        window.commitAttendanceInlineMetaEdit = (eIdx, field, rawVal) => {
            if (!_requireAttendanceAccess()) return;
            if (!_ATT_META_FIELDS.has(field)) return;
            const ds = _attGetActiveDataset();
            if (!ds || !ds.employees[eIdx]) return;
            const nextVal = String(rawVal || '').trim();
            if (field === 'name' && !nextVal) {
                window.renderAttendanceModal();
                return;
            }
            const prevVal = String(ds.employees[eIdx][field] || '');
            if (nextVal !== prevVal) {
                window.attPushUndoSnapshot();
                ds.employees[eIdx][field] = nextVal;
                window.saveAttendanceStore(true);
            }
            window.renderAttendanceModal();
        };

        window.closeAttendanceAddEmployeeModal = () => {
            const m = document.getElementById('attAddEmpModal');
            if (m) m.remove();
        };

        window.openAttendanceAddEmployeeModal = () => {
            if (!_requireAttendanceAccess()) return;
            const ds = _attGetActiveDataset();
            if (!ds) return window.showToast?.('請先匯入打卡表', true);
            const defaultDept = window._attUI.deptFilter === 'cs'
                ? '客服人員'
                : (window._attUI.deptFilter === 'security' ? '保安人員' : '清潔人員');

            let pop = document.getElementById('attAddEmpModal');
            if (!pop) {
                pop = document.createElement('div');
                pop.id = 'attAddEmpModal';
                pop.className = 'fixed inset-0 z-[10650] bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-3';
                pop.onclick = (ev) => { if (ev.target === pop) window.closeAttendanceAddEmployeeModal(); };
                document.body.appendChild(pop);
            }
            pop.innerHTML = `
                <div class="w-full max-w-[360px] bg-[#fdfbf7] rounded-2xl shadow-2xl border border-[#dcd5c7] overflow-hidden animate-flag-in">
                    <div class="px-4 py-3 bg-gradient-to-r from-indigo-700 to-blue-600 text-white flex items-center justify-between">
                        <span class="text-sm font-black">手動新增人員</span>
                        <button type="button" onclick="window.closeAttendanceAddEmployeeModal()" class="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </div>
                    <div class="p-4 space-y-3">
                        <div>
                            <label class="block text-[11px] font-black text-slate-700 mb-1">姓名 *</label>
                            <input id="attAddEmpName" type="text" placeholder="例如：CS025 王小明"
                                onkeydown="if(event.key==='Enter'){event.preventDefault();window.confirmAttendanceAddEmployee();}"
                                class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500">
                        </div>
                        <div class="grid grid-cols-2 gap-2">
                            <div>
                                <label class="block text-[11px] font-black text-slate-700 mb-1">部門名稱</label>
                                <select id="attAddEmpDept" class="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500">
                                    <option value="清潔人員" ${defaultDept === '清潔人員' ? 'selected' : ''}>清潔人員</option>
                                    <option value="客服人員" ${defaultDept === '客服人員' ? 'selected' : ''}>客服人員</option>
                                    <option value="保安人員" ${defaultDept === '保安人員' ? 'selected' : ''}>保安人員</option>
                                </select>
                            </div>
                            <div>
                                <label class="block text-[11px] font-black text-slate-700 mb-1">員工編號</label>
                                <input id="attAddEmpNo" type="text" placeholder="選填"
                                    onkeydown="if(event.key==='Enter'){event.preventDefault();window.confirmAttendanceAddEmployee();}"
                                    class="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-sans tabular-nums font-bold text-slate-800 focus:outline-none focus:border-indigo-500">
                            </div>
                        </div>
                        <div class="flex items-center justify-end gap-2 pt-1">
                            <button type="button" onclick="window.closeAttendanceAddEmployeeModal()" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold">取消</button>
                            <button type="button" onclick="window.confirmAttendanceAddEmployee()" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-sm active:scale-95">新增並同步</button>
                        </div>
                    </div>
                </div>
            `;
            window.safeCreateIcons?.({ root: pop });
            setTimeout(() => document.getElementById('attAddEmpName')?.focus(), 30);
        };

        window.confirmAttendanceAddEmployee = () => {
            if (!_requireAttendanceAccess()) return;
            const ds = _attGetActiveDataset();
            if (!ds) return;
            const name = String(document.getElementById('attAddEmpName')?.value || '').trim();
            const dept = String(document.getElementById('attAddEmpDept')?.value || '清潔人員').trim();
            const empNo = String(document.getElementById('attAddEmpNo')?.value || '').trim();
            if (!name) return window.showToast?.('請輸入姓名', true);
            window.attPushUndoSnapshot();
            const newId = `emp_manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            ds.employees.push({
                id: newId,
                name,
                dept,
                empNo,
                cells: new Array(ds.days.length).fill('')
            });
            window.closeAttendanceAddEmployeeModal();
            window.saveAttendanceStore(true);
            window.renderAttendanceModal();
            window.showToast?.(`✅ 已新增「${name}」並同步雲端`);
        };

        window.attClearSingleDay = (dIdx, ev) => {
            if (ev) ev.stopPropagation();
            if (!_requireAttendanceAccess()) return;
            if (!window.isAdminUnlocked?.()) {
                if (typeof window.openAdminAuthModal === 'function') {
                    window.openAdminAuthModal({
                        title: '管理員驗證（清空整日打卡數據）',
                        forcePrompt: true,
                        onSuccess: () => window.attClearSingleDay(dIdx)
                    });
                } else {
                    window.showToast?.('🔒 清空整日打卡數據需管理員權限', true);
                }
                return;
            }
            const ds = _attGetActiveDataset();
            if (!ds || !ds.days[dIdx]) return;
            const hdr = _attFormatDayHeader(ds.days[dIdx], dIdx);
            const doClearDay = () => {
                window.attPushUndoSnapshot();
                ds.employees.forEach(emp => {
                    if (Array.isArray(emp.cells)) emp.cells[dIdx] = '';
                });
                if (ds.overrides) {
                    Object.keys(ds.overrides).forEach(k => {
                        if (k.endsWith(`_${dIdx}`)) delete ds.overrides[k];
                    });
                }
                window.writeGalleryLog?.('清空單日打卡數據', hdr.short);
                window.saveAttendanceStore(true);
                window.renderAttendanceModal();
                window.showToast?.(`🧹 已取消 ${hdr.short} 當日打卡數據並同步雲端`);
            };
            if (typeof window.showConfirm === 'function') {
                window.showConfirm('清空單日打卡數據', `確定要取消「${hdr.short}${hdr.sub ? '（週' + hdr.sub + '）' : ''}」當天的全部打卡數據嗎？`, doClearDay);
            } else {
                doClearDay();
            }
        };

        window.closeAttendanceImportOptions = () => {
            const m = document.getElementById('attImportOptionsModal');
            if (m) m.remove();
            window._attPendingImport = null;
        };

        window.confirmAttendanceImport = (mode) => {
            if (!_requireAttendanceAccess()) return window.closeAttendanceImportOptions();
            const parsed = window._attPendingImport;
            if (!parsed) return window.closeAttendanceImportOptions();
            const scope = document.getElementById('attImpScopeSel')?.value || 'all';
            const fDay = Number(document.getElementById('attImpFromSel')?.value || 1);
            const tDay = Number(document.getElementById('attImpToSel')?.value || 31);
            const lo = Math.min(fDay, tDay);
            const hi = Math.max(fDay, tDay);

            const prevDs = window.attendanceStore.months[parsed.monthKey];

            // 篩選出本次要套用的日期索引（在 parsed.days 中的位置）
            const inRange = (dObj, idx) => {
                if (scope === 'all') return true;
                const dn = Number(dObj?.dayNum || (idx + 1));
                return dn >= lo && dn <= hi;
            };

            if (!prevDs) {
                // 全新月份：若只匯入指定區間，將非區間日期清空
                if (scope !== 'all') {
                    parsed.employees.forEach(emp => {
                        emp.cells = emp.cells.map((v, i) => (inRange(parsed.days[i], i) ? v : ''));
                    });
                    parsed.employees = parsed.employees.filter(emp => emp.cells.some(c => _attParsePunches(c).length > 0));
                }
                window.attendanceStore.months[parsed.monthKey] = parsed;
            } else {
                // 合併到既有月份：先對齊日期欄（若有新日期自動補齊）
                const dayKeyMap = new Map();
                prevDs.days.forEach((d, i) => dayKeyMap.set(d.date || String(d.dayNum), i));
                const parsedToPrevDayIdx = [];
                parsed.days.forEach((d, pIdx) => {
                    const dk = d.date || String(d.dayNum);
                    if (dayKeyMap.has(dk)) {
                        parsedToPrevDayIdx[pIdx] = dayKeyMap.get(dk);
                    } else if (inRange(d, pIdx)) {
                        const newIdx = prevDs.days.length;
                        prevDs.days.push(d);
                        prevDs.employees.forEach(e => {
                            if (!Array.isArray(e.cells)) e.cells = [];
                            e.cells[newIdx] = '';
                        });
                        dayKeyMap.set(dk, newIdx);
                        parsedToPrevDayIdx[pIdx] = newIdx;
                    } else {
                        parsedToPrevDayIdx[pIdx] = -1;
                    }
                });

                // 依員工編號或姓名比對既有員工，保留原始排序並補入新員工
                const findPrevEmp = (pEmp) => {
                    if (pEmp.empNo) {
                        const byNo = prevDs.employees.find(e => e.empNo && e.empNo === pEmp.empNo && _attNormDeptKey(e.dept) === _attNormDeptKey(pEmp.dept));
                        if (byNo) return byNo;
                    }
                    return prevDs.employees.find(e => e.name === pEmp.name);
                };

                let updatedCells = 0;
                let addedEmps = 0;
                const orderedEmps = [];
                const seenTargets = new Set();
                parsed.employees.forEach(pEmp => {
                    let target = findPrevEmp(pEmp);
                    if (!target) {
                        target = {
                            id: pEmp.id,
                            name: pEmp.name,
                            dept: pEmp.dept,
                            empNo: pEmp.empNo,
                            cells: new Array(prevDs.days.length).fill('')
                        };
                        prevDs.employees.push(target);
                        addedEmps++;
                    }
                    if (!seenTargets.has(target)) {
                        seenTargets.add(target);
                        orderedEmps.push(target);
                    }
                    pEmp.cells.forEach((val, pIdx) => {
                        if (!inRange(parsed.days[pIdx], pIdx)) return;
                        const destIdx = parsedToPrevDayIdx[pIdx];
                        if (destIdx < 0) return;
                        const oldVal = String(target.cells[destIdx] || '').trim();
                        if (mode === 'overwrite') {
                            if (oldVal !== val) {
                                target.cells[destIdx] = val;
                                updatedCells++;
                            }
                        } else {
                            // 只新增沒有的：原本空白才填入
                            if (!oldVal && val) {
                                target.cells[destIdx] = val;
                                updatedCells++;
                            }
                        }
                    });
                });
                // 將未出現在匯入檔案中的手動新增人員保留在最後，其餘完全照匯入檔案順序排列
                prevDs.employees.forEach(e => {
                    if (!seenTargets.has(e)) orderedEmps.push(e);
                });
                prevDs.employees = orderedEmps;
                prevDs.fileName = parsed.fileName || prevDs.fileName;
                prevDs.importedAt = Date.now();
                window.showToast?.(`✅ ${mode === 'overwrite' ? '已覆蓋更新' : '已只補入缺漏'}（異動 ${updatedCells} 格${addedEmps ? `、新增 ${addedEmps} 人` : ''}）`);
            }

            window.attendanceStore.activeMonth = parsed.monthKey;
            window._attUI.selectedDayIdx = null;
            window.closeAttendanceImportOptions();
            window.saveAttendanceStore(true);
            window.renderAttendanceModal();
        };

        window.openAttendanceImportOptions = (parsed) => {
            if (!_requireAttendanceAccess()) return;
            window._attPendingImport = parsed;
            const prevDs = window.attendanceStore.months[parsed.monthKey];
            const firstDay = Number(parsed.days[0]?.dayNum || 1);
            const lastDay = Number(parsed.days[parsed.days.length - 1]?.dayNum || parsed.days.length);

            let pop = document.getElementById('attImportOptionsModal');
            if (!pop) {
                pop = document.createElement('div');
                pop.id = 'attImportOptionsModal';
                pop.className = 'fixed inset-0 z-[10650] bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-3';
                pop.onclick = (ev) => { if (ev.target === pop) window.closeAttendanceImportOptions(); };
                document.body.appendChild(pop);
            }

            const dayOpts = parsed.days.map((d, i) => {
                const dn = Number(d?.dayNum || (i + 1));
                return `<option value="${dn}">${dn}號${d?.week ? ` (週${d.week})` : ''}</option>`;
            }).join('');

            pop.innerHTML = `
                <div class="w-full max-w-[400px] bg-[#fdfbf7] rounded-2xl shadow-2xl border border-[#dcd5c7] overflow-hidden animate-flag-in">
                    <div class="px-4 py-3 bg-gradient-to-r from-indigo-700 to-blue-600 text-white flex items-center justify-between gap-2">
                        <div class="min-w-0">
                            <div class="text-sm font-black">匯入打卡數據選項</div>
                            <div class="text-[10.5px] text-indigo-100 truncate mt-0.5">${window.esc(parsed.monthKey)} · ${window.esc(parsed.fileName)}（${parsed.employees.length} 人）</div>
                        </div>
                        <button type="button" onclick="window.closeAttendanceImportOptions()" class="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </div>
                    <div class="p-4 space-y-3">
                        <div class="space-y-1.5">
                            <label class="block text-[11px] font-black text-slate-700">1. 匯入日期範圍</label>
                            <select id="attImpScopeSel" onchange="document.getElementById('attImpRangeBox')?.classList.toggle('hidden', this.value === 'all')"
                                class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500">
                                <option value="all">整份檔案全部日期（${firstDay}號 ～ ${lastDay}號）</option>
                                <option value="range">只匯入指定某日／日期區間</option>
                            </select>
                            <div id="attImpRangeBox" class="hidden flex items-center gap-2 pt-1">
                                <select id="attImpFromSel" class="flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-sans tabular-nums font-bold text-slate-800">
                                    ${dayOpts}
                                </select>
                                <span class="text-xs font-black text-slate-400">～</span>
                                <select id="attImpToSel" class="flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-sans tabular-nums font-bold text-slate-800">
                                    ${dayOpts}
                                </select>
                            </div>
                        </div>

                        <div class="space-y-1.5">
                            <label class="block text-[11px] font-black text-slate-700">2. ${prevDs ? '偵測到本月已有舊資料，請選擇合併方式' : '確認匯入'}</label>
                            ${prevDs ? `
                            <div class="grid grid-cols-2 gap-2">
                                <button type="button" onclick="window.confirmAttendanceImport('fill_missing')"
                                    class="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-left shadow-xs active:scale-95 transition-all">
                                    <div class="text-xs font-black">只新增沒有的</div>
                                    <div class="text-[10px] text-emerald-100 mt-0.5">保留已修改的舊資料，只補入空白格</div>
                                </button>
                                <button type="button" onclick="window.confirmAttendanceImport('overwrite')"
                                    class="p-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-left shadow-xs active:scale-95 transition-all">
                                    <div class="text-xs font-black">蓋過舊的</div>
                                    <div class="text-[10px] text-rose-100 mt-0.5">用新檔案覆蓋所選日期的舊數據</div>
                                </button>
                            </div>` : `
                            <button type="button" onclick="window.confirmAttendanceImport('overwrite')"
                                class="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-sm active:scale-95 transition-all">
                                確認匯入並同步雲端
                            </button>`}
                        </div>
                    </div>
                </div>
            `;
            const toSel = document.getElementById('attImpToSel');
            if (toSel) toSel.value = String(lastDay);
            window.safeCreateIcons?.({ root: pop });
        };

        window.handleAttendanceImportFile = async (inputEl) => {
            if (!_requireAttendanceAccess()) {
                if (inputEl) inputEl.value = '';
                return;
            }
            const file = inputEl?.files?.[0];
            if (!file) return;
            try {
                window.showToast?.('⏳ 正在解析打卡時間表...');
                await window.ensureXlsxLoaded();
                const buf = await file.arrayBuffer();
                const wb = XLSX.read(buf, { type: 'array', cellDates: false });
                if (!wb.SheetNames || !wb.SheetNames.length) {
                    throw new Error('檔案中沒有可讀取的工作表');
                }
                const targetSheetName = wb.SheetNames.find(n => /打卡/.test(n)) || wb.SheetNames[0];
                const ws = wb.Sheets[targetSheetName];
                const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
                const parsed = _attParseImportedMatrix(matrix, file.name);
                window.openAttendanceImportOptions(parsed);
            } catch (err) {
                console.error('匯入打卡表失敗：', err);
                window.showToast?.(`⚠️ 匯入失敗：${err?.message || '檔案格式不正確'}`, true);
            } finally {
                if (inputEl) inputEl.value = '';
            }
        };

        // === 導出遲到人員名單 Excel（完全依「紅街市駐場員工上下班異常情況記錄」格式） ===
        window.exportAttendanceLateExcel = async () => {
            if (!_requireAttendanceAccess()) return;
            const ds = _attGetActiveDataset();
            if (!ds) return window.showToast?.('尚未匯入任何打卡資料', true);
            const analysis = _attAnalyzeDataset(ds);
            const deptFilter = window._attUI.deptFilter;
            const records = analysis.lateRecords.filter(r => deptFilter === 'all' || r.deptKey === deptFilter);

            if (!records.length) {
                return window.showToast?.('目前篩選條件下沒有遲到紀錄可導出', true);
            }

            try {
                await window.ensureXlsxLoaded();
                const [yr, mo] = String(ds.monthKey || '2026-12').split('-');
                const moNum = parseInt(mo, 10) || 1;
                const titleText = `紅街市駐場員工上下班異常情況記錄（${yr}年${moNum}月）`;
                const sheetName = `${moNum}月`;

                const aoa = [
                    [titleText, '', '', '', '', '', '', '', ''],
                    ['序號', '日期', '人員', '工種', '應返時間', '實際到達', '遲到時長', '遲到原因', '備註']
                ];
                const merges = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 8 } }];
                const formulaRows = [];

                const sections = [
                    { key: 'cs', title: '【客服】' },
                    { key: 'clean', title: '【清潔】' },
                    { key: 'security', title: '【保安】' }
                ];

                let hasPrevSection = false;
                sections.forEach(sec => {
                    const secRecs = records.filter(r => r.deptKey === sec.key);
                    if (!secRecs.length) return;
                    if (hasPrevSection) {
                        aoa.push(['', '', '', '', '', '', '', '', '']);
                    }
                    hasPrevSection = true;

                    const secHeaderRowIdx = aoa.length;
                    aoa.push([sec.title, '', '', '', '', '', '', '', '']);
                    merges.push({ s: { r: secHeaderRowIdx, c: 0 }, e: { r: secHeaderRowIdx, c: 8 } });

                    secRecs.forEach((rec, idx) => {
                        const dParts = String(rec.day?.date || '').split('-');
                        const dateDisplay = dParts.length === 3
                            ? `${parseInt(dParts[1], 10)}/${parseInt(dParts[2], 10)}/${dParts[0]}`
                            : String(rec.day?.dayNum || '');
                        const jobShort = ATT_DEPT_META[rec.deptKey]?.short || rec.emp.dept;
                        const excelRowNum = aoa.length + 1;
                        aoa.push([
                            idx + 1,
                            dateDisplay,
                            rec.displayPerson,
                            jobShort,
                            rec.expectedStr,
                            rec.actualStr,
                            `${rec.lateMins}分鐘`,
                            rec.reason || '',
                            rec.note || ''
                        ]);
                        formulaRows.push({ rowNum: excelRowNum, rec });
                    });
                });

                const wb = XLSX.utils.book_new();
                const ws = XLSX.utils.aoa_to_sheet(aoa);
                ws['!merges'] = merges;
                ws['!cols'] = [
                    { wch: 7 },   // 序號
                    { wch: 13 },  // 日期
                    { wch: 16 },  // 人員
                    { wch: 9 },   // 工種
                    { wch: 11 },  // 應返時間
                    { wch: 11 },  // 實際到達
                    { wch: 11 },  // 遲到時長
                    { wch: 18 },  // 遲到原因
                    { wch: 18 }   // 備註
                ];

                // 設定遲到時長公式（=F{row}-E{row}）與時間格式
                formulaRows.forEach(({ rowNum, rec }) => {
                    const expParts = rec.expectedStr.split(':').map(Number);
                    const actParts = rec.actualStr.split(':').map(Number);
                    const expFrac = ((expParts[0] || 0) * 60 + (expParts[1] || 0)) / 1440;
                    const actFrac = ((actParts[0] || 0) * 60 + (actParts[1] || 0)) / 1440;
                    ws[`E${rowNum}`] = { t: 'n', v: expFrac, z: 'h:mm' };
                    ws[`F${rowNum}`] = { t: 'n', v: actFrac, z: 'h:mm' };
                    ws[`G${rowNum}`] = { t: 's', v: `${rec.lateMins}分鐘` };
                });

                XLSX.utils.book_append_sheet(wb, ws, sheetName);
                const deptSuffix = deptFilter === 'all' ? '' : `_${ATT_DEPT_META[deptFilter]?.short || deptFilter}`;
                XLSX.writeFile(wb, `紅街市駐場員工上下班異常情況記錄_${yr}年${moNum}月${deptSuffix}.xlsx`);
                window.writeGalleryLog?.('導出遲到名單', `${yr}年${moNum}月（${records.length}筆）`);
                window.showToast?.(`📥 已導出遲到人員名單（共 ${records.length} 筆）`);
            } catch (err) {
                console.error('導出 Excel 失敗：', err);
                window.showToast?.(`⚠️ 導出失敗：${err?.message || '請稍後再試'}`, true);
            }
        };

        // === 原版「打卡时间表」.xlsm 模板（完整保留 WPS 巨集、底部按鈕、字型、框線、欄寬、列高與條件格式） ===
        const ATT_XLSM_TEMPLATE_B64 = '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dG8+PHhkcjpjb2w+MzwveGRyOmNvbD48eGRyOmNvbE9mZj41NTExODA8L3hkcjpjb2xPZmY+PHhkcjpyb3c+MTExPC94ZHI6cm93Pjx4ZHI6cm93T2ZmPjQwMTMyMDwveGRyOnJvd09mZj48L3hkcjp0bz48eGRyOnNwIG1hY3JvPSJbMF0hTWFya0xhdGUiPjx4ZHI6bnZTcFByPjx4ZHI6Y052UHIgaWQ9IjIiIG5hbWU9IuWck+inkuefqeW9oiAxIi8+PHhkcjpjTnZTcFByLz48L3hkcjpudlNwUHI+PHhkcjpzcFByPjxhOnhmcm0+PGE6b2ZmIHg9IjI1NDEyNzAiIHk9IjM0OTkyOTQ1Ii8+PGE6ZXh0IGN4PSI1ODQ4MzUiIGN5PSI0MjEwMDUiLz48L2E6eGZybT48YTpwcnN0R2VvbSBwcnN0PSJyb3VuZFJlY3QiPjxhOmF2THN0Lz48L2E6cHJzdEdlb20+PGE6ZWZmZWN0THN0PjxhOmdsb3cgcmFkPSI2MzUwMCI+PGE6c2NoZW1lQ2xyIHZhbD0iYWNjZW50NCI+PGE6c2F0TW9kIHZhbD0iMTc1MDAwIi8+PGE6YWxwaGEgdmFsPSI0MDAwMCIvPjwvYTpzY2hlbWVDbHI+PC9hOmdsb3c+PGE6aW5uZXJTaGR3IGJsdXJSYWQ9IjYzNTAwIiBkaXN0PSI1MDgwMCIgZGlyPSIxMDgwMDAwMCI+PGE6cHJzdENsciB2YWw9ImJsYWNrIj48YTphbHBoYSB2YWw9IjUwMDAwIi8+PC9hOnByc3RDbHI+PC9hOmlubmVyU2hkdz48L2E6ZWZmZWN0THN0PjxhOnNjZW5lM2Q+PGE6Y2FtZXJhIHByc3Q9InBlcnNwZWN0aXZlQWJvdmUiLz48YTpsaWdodFJpZyByaWc9InRocmVlUHQiIGRpcj0idCIvPjwvYTpzY2VuZTNkPjwveGRyOnNwUHI+PHhkcjpzdHlsZT48YTpsblJlZiBpZHg9IjAiPjxhOnNyZ2JDbHIgdmFsPSJGRkZGRkYiLz48L2E6bG5SZWY+PGE6ZmlsbFJlZiBpZHg9IjMiPjxhOnNjaGVtZUNsciB2YWw9ImFjY2VudDEiLz48L2E6ZmlsbFJlZj48YTplZmZlY3RSZWYgaWR4PSIwIj48YTpzcmdiQ2xyIHZhbD0iRkZGRkZGIi8+PC9hOmVmZmVjdFJlZj48YTpmb250UmVmIGlkeD0ibWlub3IiPjxhOnNjaGVtZUNsciB2YWw9Imx0MSIvPjwvYTpmb250UmVmPjwveGRyOnN0eWxlPjx4ZHI6dHhCb2R5PjxhOmJvZHlQciB2ZXJ0T3ZlcmZsb3c9ImNsaXAiIGhvcnpPdmVyZmxvdz0iY2xpcCIgd3JhcD0ic3F1YXJlIiBydGxDb2w9IjAiIGFuY2hvcj0iY3RyIiBhbmNob3JDdHI9IjAiLz48YTpwPjxhOnBQciBhbGduPSJjdHIiLz48YTpyPjxhOnJQciBsYW5nPSJ6aC1UVyIgYWx0TGFuZz0iemgtSEsiIHN6PSIyMDAwIiBiPSIxIj48YTpzb2xpZEZpbGw+PGE6c3JnYkNsciB2YWw9IkZGMzUzNSIvPjwvYTpzb2xpZEZpbGw+PGE6bGF0aW4gdHlwZWZhY2U9IkFyaWFsIiBwYW5vc2U9IjAyMEIwNjA0MDIwMjAyMDIwMjA0IiBwaXRjaEZhbWlseT0iNyIgY2hhcnNldD0iMCIvPjwvYTpyUHI+PGE6dD7mipPpgbLliLA8L2E6dD48L2E6cj48YTplbmRQYXJhUlByIGxhbmc9InpoLVRXIiBhbHRMYW5nPSJ6aC1ISyIgc3o9IjIwMDAiIGI9IjEiPjxhOnNvbGlkRmlsbD48YTpzcmdiQ2xyIHZhbD0iRkYzNTM1Ii8+PC9hOnNvbGlkRmlsbD48YTpsYXRpbiB0eXBlZmFjZT0iQXJpYWwiIHBhbm9zZT0iMDIwQjA2MDQwMjAyMDIwMjAyMDQiIHBpdGNoRmFtaWx5PSI3IiBjaGFyc2V0PSIwIi8+PC9hOmVuZFBhcmFSUHI+PC9hOnA+PC94ZHI6dHhCb2R5PjwveGRyOnNwPjx4ZHI6Y2xpZW50RGF0YS8+PC94ZHI6dHdvQ2VsbEFuY2hvcj48eGRyOnR3b0NlbGxBbmNob3I+PHhkcjpmcm9tPjx4ZHI6Y29sPjQ8L3hkcjpjb2w+PHhkcjpjb2xPZmY+OTIwNzUwPC94ZHI6Y29sT2ZmPjx4ZHI6cm93PjExNjwveGRyOnJvdz48eGRyOnJvd09mZj4xNjE5MjU8L3hkcjpyb3dPZmY+PC94ZHI6ZnJvbT48eGRyOnRvPjx4ZHI6Y29sPjY8L3hkcjpjb2w+PHhkcjpjb2xPZmY+MTcxNDUwPC94ZHI6Y29sT2ZmPjx4ZHI6cm93PjEyMTwveGRyOnJvdz48eGRyOnJvd09mZj4yNTQwPC94ZHI6cm93T2ZmPjwveGRyOnRvPjx4ZHI6c3AgbWFjcm89IlswXSHmqJnoqJjmvI/miZPljaEiPjx4ZHI6bnZTcFByPjx4ZHI6Y052UHIgaWQ9IjMiIG5hbWU9IuapouWckyAyIi8+PHhkcjpjTnZTcFByLz48L3hkcjpudlNwUHI+PHhkcjpzcFByPjxhOnhmcm0+PGE6b2ZmIHg9IjMxMjYxMDUiIHk9IjM3NjgwOTAwIi8+PGE6ZXh0IGN4PSIwIiBjeT0iODQwNzQwIi8+PC9hOnhmcm0+PGE6cHJzdEdlb20gcHJzdD0iZWxsaXBzZSI+PGE6YXZMc3QvPjwvYTpwcnN0R2VvbT48YTpzb2xpZEZpbGw+PGE6c2NoZW1lQ2xyIHZhbD0iYWNjZW50NCI+PGE6bHVtTW9kIHZhbD0iNjAwMDAiLz48YTpsdW1PZmYgdmFsPSI0MDAwMCIvPjwvYTpzY2hlbWVDbHI+PC9hOnNvbGlkRmlsbD48YTpsbj48YTpzb2xpZEZpbGw+PGE6c2NoZW1lQ2xyIHZhbD0iYmcyIi8+PC9hOnNvbGlkRmlsbD48L2E6bG4+PGE6ZWZmZWN0THN0PjxhOm91dGVyU2hkdyBibHVyUmFkPSI1MDgwMCIgZGlzdD0iMzgxMDAiIGRpcj0iMjcwMDAwMCIgYWxnbj0idGwiIHJvdFdpdGhTaGFwZT0iMCI+PGE6cHJzdENsciB2YWw9ImJsYWNrIj48YTphbHBoYSB2YWw9IjQwMDAwIi8+PC9hOnByc3RDbHI+PC9hOm91dGVyU2hkdz48L2E6ZWZmZWN0THN0PjxhOnNjZW5lM2Q+PGE6Y2FtZXJhIHByc3Q9Im9ydGhvZ3JhcGhpY0Zyb250Ii8+PGE6bGlnaHRSaWcgcmlnPSJ0aHJlZVB0IiBkaXI9InQiLz48L2E6c2NlbmUzZD48YTpzcDNkIGV4dHJ1c2lvbkg9IjEyMDY1MCIgY29udG91clc9IjI1NDAwIi8+PC94ZHI6c3BQcj48eGRyOnN0eWxlPjxhOmxuUmVmIGlkeD0iMCI+PGE6c3JnYkNsciB2YWw9IkZGRkZGRiIvPjwvYTpsblJlZj48YTpmaWxsUmVmIGlkeD0iMyI+PGE6c2NoZW1lQ2xyIHZhbD0iYWNjZW50MSIvPjwvYTpmaWxsUmVmPjxhOmVmZmVjdFJlZiBpZHg9IjAiPjxhOnNyZ2JDbHIgdmFsPSJGRkZGRkYiLz48L2E6ZWZmZWN0UmVmPjxhOmZvbnRSZWYgaWR4PSJtaW5vciI+PGE6c2NoZW1lQ2xyIHZhbD0ibHQxIi8+PC9hOmZvbnRSZWY+PC94ZHI6c3R5bGU+PHhkcjp0eEJvZHk+PGE6Ym9keVByIHZlcnRPdmVyZmxvdz0iY2xpcCIgaG9yek92ZXJmbG93PSJjbGlwIiB3cmFwPSJzcXVhcmUiIHJ0bENvbD0iMCIgYW5jaG9yPSJjdHIiIGFuY2hvckN0cj0iMCIvPjxhOnA+PGE6cFByIGFsZ249ImN0ciIvPjxhOnI+PGE6clByIGxhbmc9InpoLUhLIiBhbHRMYW5nPSJlbi1VUyIgc3o9IjMyMDAiIGI9IjEiPjxhOnNvbGlkRmlsbD48YTpzY2hlbWVDbHIgdmFsPSJ0eDEiLz48L2E6c29saWRGaWxsPjwvYTpyUHI+PGE6dD7mvI/miZPljaE8L2E6dD48L2E6cj48YTplbmRQYXJhUlByIGxhbmc9InpoLUhLIiBhbHRMYW5nPSJlbi1VUyIgc3o9IjMyMDAiIGI9IjEiPjxhOnNvbGlkRmlsbD48YTpzY2hlbWVDbHIgdmFsPSJ0eDEiLz48L2E6c29saWRGaWxsPjwvYTplbmRQYXJhUlByPjwvYTpwPjwveGRyOnR4Qm9keT48L3hkcjpzcD48eGRyOmNsaWVudERhdGEvPjwveGRyOnR3b0NlbGxBbmNob3I+PHhkcjp0d29DZWxsQW5jaG9yPjx4ZHI6ZnJvbT48eGRyOmNvbD42PC94ZHI6Y29sPjx4ZHI6Y29sT2ZmPjM4MTYzNTwveGRyOmNvbE9mZj48eGRyOnJvdz4xMTY8L3hkcjpyb3c+PHhkcjpyb3dPZmY+MzY4MzA8L3hkcjpyb3dPZmY+PC94ZHI6ZnJvbT48eGRyOnRvPjx4ZHI6Y29sPjc8L3hkcjpjb2w+PHhkcjpjb2xPZmY+ODUyODA1PC94ZHI6Y29sT2ZmPjx4ZHI6cm93PjEyMDwveGRyOnJvdz48eGRyOnJvd09mZj4xNDg1OTA8L3hkcjpyb3dPZmY+PC94ZHI6dG8+PHhkcjpzcCBtYWNybz0iWzBdIeS4gOmNtemChOWOnyI+PHhkcjpudlNwUHI+PHhkcjpjTnZQciBpZD0iNSIgbmFtZT0i5ZyT6KeS55+p5b2iIDQiLz48eGRyOmNOdlNwUHIvPjwveGRyOm52U3BQcj48eGRyOnNwUHI+PGE6eGZybT48YTpvZmYgeD0iMzEyNjEwNSIgeT0iMzc1NTU4MDUiLz48YTpleHQgY3g9IjAiIGN5PSI5MTE4NjAiLz48L2E6eGZybT48YTpwcnN0R2VvbSBwcnN0PSJyb3VuZFJlY3QiPjxhOmF2THN0Lz48L2E6cHJzdEdlb20+PGE6c29saWRGaWxsPjxhOnNjaGVtZUNsciB2YWw9ImFjY2VudDQiPjxhOmx1bU1vZCB2YWw9IjYwMDAwIi8+PGE6bHVtT2ZmIHZhbD0iNDAwMDAiLz48L2E6c2NoZW1lQ2xyPjwvYTpzb2xpZEZpbGw+PGE6c2NlbmUzZD48YTpjYW1lcmEgcHJzdD0ib3J0aG9ncmFwaGljRnJvbnQiLz48YTpsaWdodFJpZyByaWc9InRocmVlUHQiIGRpcj0idCI+PGE6cm90IGxhdD0iMCIgbG9uPSIwIiByZXY9Ijc4MDAwMDAiLz48L2E6bGlnaHRSaWc+PC9hOnNjZW5lM2Q+PGE6c3AzZCBjb250b3VyVz0iMzgxMDAiLz48L3hkcjpzcFByPjx4ZHI6c3R5bGU+PGE6bG5SZWYgaWR4PSIyIj48YTpzY2hlbWVDbHIgdmFsPSJhY2NlbnQxIj48YTpsdW1Nb2QgdmFsPSI3NTAwMCIvPjwvYTpzY2hlbWVDbHI+PC9hOmxuUmVmPjxhOmZpbGxSZWYgaWR4PSIxIj48YTpzY2hlbWVDbHIgdmFsPSJhY2NlbnQxIi8+PC9hOmZpbGxSZWY+PGE6ZWZmZWN0UmVmIGlkeD0iMCI+PGE6c3JnYkNsciB2YWw9IkZGRkZGRiIvPjwvYTplZmZlY3RSZWY+PGE6Zm9udFJlZiBpZHg9Im1pbm9yIj48YTpzY2hlbWVDbHIgdmFsPSJsdDEiLz48L2E6Zm9udFJlZj48L3hkcjpzdHlsZT48eGRyOnR4Qm9keT48YTpib2R5UHIgdmVydE92ZXJmbG93PSJjbGlwIiBob3J6T3ZlcmZsb3c9ImNsaXAiIHdyYXA9InNxdWFyZSIgcnRsQ29sPSIwIiBhbmNob3I9ImN0ciIgYW5jaG9yQ3RyPSIwIi8+PGE6bHN0U3R5bGU+PGE6ZGVmUFByPjxhOmRlZlJQciBsYW5nPSJ6aC1ISyI+PGE6c29saWRGaWxsPjxhOnNjaGVtZUNsciB2YWw9Imx0MSIvPjwvYTpzb2xpZEZpbGw+PC9hOmRlZlJQcj48L2E6ZGVmUFByPjxhOmx2bDFwUHIgbWFyTD0iMCIgYWxnbj0ibCIgZGVmVGFiU3o9IjkxNDQwMCIgcnRsPSIwIiBlYUxuQnJrPSIxIiBsYXRpbkxuQnJrPSIwIiBoYW5naW5nUHVuY3Q9IjEiPjxhOmRlZlJQciBzej0iMTEwMCI+PGE6c29saWRGaWxsPjxhOnNjaGVtZUNsciB2YWw9Imx0MSIvPjwvYTpzb2xpZEZpbGw+PGE6bGF0aW4gdHlwZWZhY2U9Iittbi1sdCIvPjxhOmVhIHR5cGVmYWNlPSIrbW4tZWEiLz48YTpjcyB0eXBlZmFjZT0iK21uLWNzIi8+PC9hOmRlZlJQcj48L2E6bHZsMXBQcj48YTpsdmwycFByIG1hckw9IjQ1NzIwMCIgYWxnbj0ibCIgZGVmVGFiU3o9IjkxNDQwMCIgcnRsPSIwIiBlYUxuQnJrPSIxIiBsYXRpbkxuQnJrPSIwIiBoYW5naW5nUHVuY3Q9IjEiPjxhOmRlZlJQciBzej0iMTEwMCI+PGE6c29saWRGaWxsPjxhOnNjaGVtZUNsciB2YWw9Imx0MSIvPjwvYTpzb2xpZEZpbGw+PGE6bGF0aW4gdHlwZWZhY2U9Iittbi1sdCIvPjxhOmVhIHR5cGVmYWNlPSIrbW4tZWEiLz48YTpjcyB0eXBlZmFjZT0iK21uLWNzIi8+PC9hOmRlZlJQcj48L2E6bHZsMnBQcj48YTpsdmwzcFByIG1hckw9IjkxNDQwMCIgYWxnbj0ibCIgZGVmVGFiU3o9IjkxNDQwMCIgcnRsPSIwIiBlYUxuQnJrPSIxIiBsYXRpbkxuQnJrPSIwIiBoYW5naW5nUHVuY3Q9IjEiPjxhOmRlZlJQciBzej0iMTEwMCI+PGE6c29saWRGaWxsPjxhOnNjaGVtZUNsciB2YWw9Imx0MSIvPjwvYTpzb2xpZEZpbGw+PGE6bGF0aW4gdHlwZWZhY2U9Iittbi1sdCIvPjxhOmVhIHR5cGVmYWNlPSIrbW4tZWEiLz48YTpjcyB0eXBlZmFjZT0iK21uLWNzIi8+PC9hOmRlZlJQcj48L2E6bHZsM3BQcj48YTpsdmw0cFByIG1hckw9IjEzNzE2MDAiIGFsZ249ImwiIGRlZlRhYlN6PSI5MTQ0MDAiIHJ0bD0iMCIgZWFMbkJyaz0iMSIgbGF0aW5MbkJyaz0iMCIgaGFuZ2luZ1B1bmN0PSIxIj48YTpkZWZSUHIgc3o9IjExMDAiPjxhOnNvbGlkRmlsbD48YTpzY2hlbWVDbHIgdmFsPSJsdDEiLz48L2E6c29saWRGaWxsPjxhOmxhdGluIHR5cGVmYWNlPSIrbW4tbHQiLz48YTplYSB0eXBlZmFjZT0iK21uLWVhIi8+PGE6Y3MgdHlwZWZhY2U9Iittbi1jcyIvPjwvYTpkZWZSUHI+PC9hOmx2bDRwUHI+PGE6bHZsNXBQciBtYXJMPSIxODI4ODAwIiBhbGduPSJsIiBkZWZUYWJTej0iOTE0NDAwIiBydGw9IjAiIGVhTG5Ccms9IjEiIGxhdGluTG5Ccms9IjAiIGhhbmdpbmdQdW5jdD0iMSI+PGE6ZGVmUlByIHN6PSIxMTAwIj48YTpzb2xpZEZpbGw+PGE6c2NoZW1lQ2xyIHZhbD0ibHQxIi8+PC9hOnNvbGlkRmlsbD48YTpsYXRpbiB0eXBlZmFjZT0iK21uLWx0Ii8+PGE6ZWEgdHlwZWZhY2U9Iittbi1lYSIvPjxhOmNzIHR5cGVmYWNlPSIrbW4tY3MiLz48L2E6ZGVmUlByPjwvYTpsdmw1cFByPjxhOmx2bDZwUHIgbWFyTD0iMjI4NjAwMCIgYWxnbj0ibCIgZGVmVGFiU3o9IjkxNDQwMCIgcnRsPSIwIiBlYUxuQnJrPSIxIiBsYXRpbkxuQnJrPSIwIiBoYW5naW5nUHVuY3Q9IjEiPjxhOmRlZlJQciBzej0iMTEwMCI+PGE6c29saWRGaWxsPjxhOnNjaGVtZUNsciB2YWw9Imx0MSIvPjwvYTpzb2xpZEZpbGw+PGE6bGF0aW4gdHlwZWZhY2U9Iittbi1sdCIvPjxhOmVhIHR5cGVmYWNlPSIrbW4tZWEiLz48YTpjcyB0eXBlZmFjZT0iK21uLWNzIi8+PC9hOmRlZlJQcj48L2E6bHZsNnBQcj48YTpsdmw3cFByIG1hckw9IjI3NDMyMDAiIGFsZ249ImwiIGRlZlRhYlN6PSI5MTQ0MDAiIHJ0bD0iMCIgZWFMbkJyaz0iMSIgbGF0aW5MbkJyaz0iMCIgaGFuZ2luZ1B1bmN0PSIxIj48YTpkZWZSUHIgc3o9IjExMDAiPjxhOnNvbGlkRmlsbD48YTpzY2hlbWVDbHIgdmFsPSJsdDEiLz48L2E6c29saWRGaWxsPjxhOmxhdGluIHR5cGVmYWNlPSIrbW4tbHQiLz48YTplYSB0eXBlZmFjZT0iK21uLWVhIi8+PGE6Y3MgdHlwZWZhY2U9Iittbi1jcyIvPjwvYTpkZWZSUHI+PC9hOmx2bDdwUHI+PGE6bHZsOHBQciBtYXJMPSIzMjAwNDAwIiBhbGduPSJsIiBkZWZUYWJTej0iOTE0NDAwIiBydGw9IjAiIGVhTG5Ccms9IjEiIGxhdGluTG5Ccms9IjAiIGhhbmdpbmdQdW5jdD0iMSI+PGE6ZGVmUlByIHN6PSIxMTAwIj48YTpzb2xpZEZpbGw+PGE6c2NoZW1lQ2xyIHZhbD0ibHQxIi8+PC9hOnNvbGlkRmlsbD48YTpsYXRpbiB0eXBlZmFjZT0iK21uLWx0Ii8+PGE6ZWEgdHlwZWZhY2U9Iittbi1lYSIvPjxhOmNzIHR5cGVmYWNlPSIrbW4tY3MiLz48L2E6ZGVmUlByPjwvYTpsdmw4cFByPjxhOmx2bDlwUHIgbWFyTD0iMzY1NzYwMCIgYWxnbj0ibCIgZGVmVGFiU3o9IjkxNDQwMCIgcnRsPSIwIiBlYUxuQnJrPSIxIiBsYXRpbkxuQnJrPSIwIiBoYW5naW5nUHVuY3Q9IjEiPjxhOmRlZlJQciBzej0iMTEwMCI+PGE6c29saWRGaWxsPjxhOnNjaGVtZUNsciB2YWw9Imx0MSIvPjwvYTpzb2xpZEZpbGw+PGE6bGF0aW4gdHlwZWZhY2U9Iittbi1sdCIvPjxhOmVhIHR5cGVmYWNlPSIrbW4tZWEiLz48YTpjcyB0eXBlZmFjZT0iK21uLWNzIi8+PC9hOmRlZlJQcj48L2E6bHZsOXBQcj48L2E6bHN0U3R5bGU+PGE6cD48YTpwUHIgYWxnbj0iY3RyIi8+PGE6cj48YTpyUHIgbGFuZz0iemgtSEsiIGFsdExhbmc9ImVuLVVTIiBzej0iMjgwMCIgYj0iMSI+PGE6c29saWRGaWxsPjxhOnNjaGVtZUNsciB2YWw9InR4MSIvPjwvYTpzb2xpZEZpbGw+PGE6bGF0aW4gdHlwZWZhY2U9IlNlZ29lIFVJIEVtb2ppIiBwYW5vc2U9IjAyMEIwNTAyMDQwMjA0MDIwMjAzIiBjaGFyc2V0PSIwIi8+PGE6ZWEgdHlwZWZhY2U9Ik1pY3Jvc29mdCBZYUhlaSIgcGFub3NlPSIwMjBCMDUwMzAyMDIwNDAyMDIwNCIgY2hhcnNldD0iLTEyMiIvPjxhOnN5bSB0eXBlZmFjZT0iK21uLWVhIi8+PC9hOnJQcj48YTp0PvCflIQ8L2E6dD48L2E6cj48YTpyPjxhOnJQciBsYW5nPSJ6aC1ISyIgYWx0TGFuZz0iZW4tVVMiIHN6PSIyMDAwIiBiPSIxIj48YTpzb2xpZEZpbGw+PGE6c2NoZW1lQ2xyIHZhbD0idHgxIi8+PC9hOnNvbGlkRmlsbD48YTpsYXRpbiB0eXBlZmFjZT0iU2Vnb2UgVUkgRW1vamkiIHBhbm9zZT0iMDIwQjA1MDIwNDAyMDQwMjAyMDMiIGNoYXJzZXQ9IjAiLz48YTplYSB0eXBlZmFjZT0iTWljcm9zb2Z0IFlhSGVpIiBwYW5vc2U9IjAyMEIwNTAzMDIwMjA0MDIwMjA0IiBjaGFyc2V0PSItMTIyIi8+PGE6c3ltIHR5cGVmYWNlPSIrbW4tZWEiLz48L2E6clByPjxhOnQ+5LiA6Y216YKE5Y6fPC9hOnQ+PC9hOnI+PGE6ZW5kUGFyYVJQciBsYW5nPSJlbi1VUyIgYWx0TGFuZz0iemgtSEsiIHN6PSIyODAwIiBiPSIxIj48YTpzb2xpZEZpbGw+PGE6c2NoZW1lQ2xyIHZhbD0idHgxIi8+PC9hOnNvbGlkRmlsbD48YTpsYXRpbiB0eXBlZmFjZT0iU2Vnb2UgVUkgRW1vamkiIHBhbm9zZT0iMDIwQjA1MDIwNDAyMDQwMjAyMDMiIGNoYXJzZXQ9IjAiLz48L2E6ZW5kUGFyYVJQcj48L2E6cD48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DkBEBSxfKvYfE4k5oiRWua6HgSYlt3qjU3tzyXVrb57n3NUg48kE+7JiphyqtUKJdfUVwdmAzRTpoyg4Q2M644egHOV16pkDAyLk0psB4Vpyl15caVeLUjS+ACtLFGgaweJE0Zt5Ac+fl3S0feRMV3fl2lw4DkebOHVfLLTSNCsOkE5lF3t9h7zGqmln5Vl7XXer9vxT4tUPBI3alp1a006t6uzY4IVAM9eu8FujMpqveBqsZq2r3Svz0dp/Gtj4rsr8gbquzqgUbgna+RtQSwMEFAAAAAgAsYOeXU6zP6d9BgAAeAYAAA8AAAB4bC93b3JrYm9vay54bWwBeAaH+Tw/eG1sIHZlcnNpb249IjEuMCIgZW5jb2Rpbmc9IlVURi04IiBzdGFuZGFsb25lPSJ5ZXMiPz4NCjx3b3JrYm9vayB4bWxucz0iaHR0cDovL3NjaGVtYXMub3BlbnhtbGZvcm1hdHMub3JnL3NwcmVhZHNoZWV0bWwvMjAwNi9tYWluIiB4bWxuczpyPSJodHRwOi8vc2NoZW1hcy5vcGVueG1sZm9ybWF0cy5vcmcvb2ZmaWNlRG9jdW1lbnQvMjAwNi9yZWxhdGlvbnNoaXBzIiB4bWxuczpkYnNoZWV0PSJodHRwOi8vd2ViLndwcy5jbi9ldC8yMDIxL2Ric2hlZXQiIHhtbG5zOm1jPSJodHRwOi8vc2NoZW1hcy5vcGVueG1sZm9ybWF0cy5vcmcvbWFya3VwLWNvbXBhdGliaWxpdHkvMjAwNiIgbWM6SWdub3JhYmxlPSJ4MTUiIHhtbG5zOngxNT0iaHR0cDovL3NjaGVtYXMubWljcm9zb2Z0LmNvbS9vZmZpY2Uvc3ByZWFkc2hlZXRtbC8yMDEwLzExL21haW4iPjxmaWxlVmVyc2lvbiBhcHBOYW1lPSJ4bCIgbGFzdEVkaXRlZD0iMyIgbG93ZXN0RWRpdGVkPSI1IiBydXBCdWlsZD0iOTMwMiIvPjx3b3JrYm9va1ByIGNvZGVOYW1lPSJUaGlzV29ya2Jvb2siLz48bWM6QWx0ZXJuYXRlQ29udGVudCB4bWxuczptYz0iaHR0cDovL3NjaGVtYXMub3BlbnhtbGZvcm1hdHMub3JnL21hcmt1cC1jb21wYXRpYmlsaXR5LzIwMDYiPjxtYzpDaG9pY2UgUmVxdWlyZXM9IngxNSI+PHgxNWFjOmFic1BhdGggdXJsPSJDOlxVc2Vyc1xQdWJsaWNcRG9jdW1lbnRzXCIgeG1sbnM6eDE1YWM9Imh0dHA6Ly9zY2hlbWFzLm1pY3Jvc29mdC5jb20vb2ZmaWNlL3NwcmVhZHNoZWV0bWwvMjAxMC8xMS9hYyIvPjwvbWM6Q2hvaWNlPjwvbWM6QWx0ZXJuYXRlQ29udGVudD48Ym9va1ZpZXdzPjx3b3JrYm9va1ZpZXcgd2luZG93V2lkdGg9IjIyNDI1IiB3aW5kb3dIZWlnaHQ9IjE0MTAwIi8+PC9ib29rVmlld3M+PHNoZWV0cz48c2hlZXQgbmFtZT0i5omT5Y2h5pe26Ze06KGoIiBzaGVldElkPSIxIiByOmlkPSJySWQxIi8+PC9zaGVldHM+PGRlZmluZWROYW1lcz48ZGVmaW5lZE5hbWUgbmFtZT0iX3hsbm0uX0ZpbHRlckRhdGFiYXNlIiBsb2NhbFNoZWV0SWQ9IjAiIGhpZGRlbj0iMSI+5omT5Y2h5pe26Ze06KGoISRBJDE6JEFJJDEwMjwvZGVmaW5lZE5hbWU+PC9kZWZpbmVkTmFtZXM+PGNhbGNQciBjYWxjSWQ9IjE5MTAyOSIvPjxleHRMc3Q+PGV4dCB1cmk9IntCNThCMDM5Mi00RjFGLTQxOTAtQkI2NC01REYzNTcxRENFNUZ9IiB4bWxuczp4Y2FsY2Y9Imh0dHA6Ly9zY2hlbWFzLm1pY3Jvc29mdC5jb20vb2ZmaWNlL3NwcmVhZHNoZWV0bWwvMjAxOC9jYWxjZmVhdHVyZXMiPjx4Y2FsY2Y6Y2FsY0ZlYXR1cmVzPjx4Y2FsY2Y6ZmVhdHVyZSBuYW1lPSJtaWNyb3NvZnQuY29tOlJEIi8+PHhjYWxjZjpmZWF0dXJlIG5hbWU9Im1pY3Jvc29mdC5jb206U2luZ2xlIi8+PHhjYWxjZjpmZWF0dXJlIG5hbWU9Im1pY3Jvc29mdC5jb206RlYiLz48eGNhbGNmOmZlYXR1cmUgbmFtZT0ibWljcm9zb2Z0LmNvbTpDTk1UTSIvPjx4Y2FsY2Y6ZmVhdHVyZSBuYW1lPSJtaWNyb3NvZnQuY29tOkxFVF9XRiIvPjx4Y2FsY2Y6ZmVhdHVyZSBuYW1lPSJtaWNyb3NvZnQuY29tOkxBTUJEQV9XRiIvPjx4Y2FsY2Y6ZmVhdHVyZSBuYW1lPSJtaWNyb3NvZnQuY29tOkFSUkFZVEVYVF9XRiIvPjwveGNhbGNmOmNhbGNGZWF0dXJlcz48L2V4dD48L2V4dExzdD48L3dvcmtib29rPlBLAwQUAAAACACxg55dFa+qPLUAAAArAQAAIwAAAHhsL3dvcmtzaGVldHMvX3JlbHMvc2hlZXQxLnhtbC5yZWxzjc/LCsIwEAXQveA/hNmbtC5EpGk3InQr9QOGZPrANglJfPTvzUax4MLlzGXOcIvqOY3sTj4M1kjIeQaMjLJ6MJ2ES3Pa7IGFiEbjaA1JmClAVa5XxZlGjOko9IMLLCkmSOhjdAchguppwsCtI5OS1voJYxp9JxyqK3Yktlm2E/7bgHJhslpL8LXOgTWzo39s27aDoqNVt4lM/PFCaI+P1CyR6DuKEjh/7z5hzhMLoizEomL5AlBLAQIUABQAAAAIALGDnl3BVirbmgEAAD8GAAATAAAAAAAAAAAAAAAAAAAAAABbQ29udGVudF9UeXBlc10ueG1sUEsBAhQAFAAAAAgAsYOeXXs4drz5AAAA3wIAAAsAAAAAAAAAAAAAAAAAywEAAF9yZWxzLy5yZWxzUEsBAhQAFAAAAAgAsYOeXe2cak43AQAAPQIAABAAAAAAAAAAAAAAAAAA7QIAAGRvY1Byb3BzL2FwcC54bWxQSwECFAAUAAAACACxg55di+qit04BAABhAgAAEQAAAAAAAAAAAAAAAABSBAAAZG9jUHJvcHMvY29yZS54bWxQSwECFAAUAAAACACxg55dNJCjFUIBAACEAgAAEwAAAAAAAAAAAAAAAADPBQAAZG9jUHJvcHMvY3VzdG9tLnhtbFBLAQIUABQAAAAIALGDnl1u+52oIQEAAKoDAAAaAAAAAAAAAAAAAAAAAEIHAAB4bC9fcmVscy93b3JrYm9vay54bWwucmVsc1BLAQIUABQAAAAIALGDnl3fAlQ3pCEAAJ8hAAAYAAAAAAAAAAAAAAAAAJsIAAB4bC9kcmF3aW5ncy9kcmF3aW5nMS54bWxQSwECFAAUAAAACACxg55dC2RFXUkUAAAlYAAADgAAAAAAAAAAAAAAAAB1KgAAeGwvSkRFRGF0YS5iaW5QSwECFAAUAAAACACxg55dIvIYNqYBAAAqAwAADwAAAAAAAAAAAAAAAADqPgAAeGwvbWV0YWRhdGEueG1sUEsBAhQAFAAAAAgAsYOeXclkNcBvCwAANnUAAA0AAAAAAAAAAAAAAAAAvUAAAHhsL3N0eWxlcy54bWxQSwECFAAUAAAACACxg55dfCgApCIFAAAoGQAAEwAAAAAAAAAAAAAAAABXTAAAeGwvdGhlbWUvdGhlbWUxLnhtbFBLAQIUABQAAAAIALGDnl1Osz+nfQYAAHgGAAAPAAAAAAAAAAAAAAAAAKpRAAB4bC93b3JrYm9vay54bWxQSwECFAAUAAAACACxg55dFa+qPLUAAAArAQAAIwAAAAAAAAAAAAAAAABUWAAAeGwvd29ya3NoZWV0cy9fcmVscy9zaGVldDEueG1sLnJlbHNQSwUGAAAAAA0ADQBJAwAASlkAAAAA';

        const _attCrc32Table = (() => {
            const tbl = new Uint32Array(256);
            for (let n = 0; n < 256; n++) {
                let c = n;
                for (let k = 0; k < 8; k++) {
                    c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
                }
                tbl[n] = c >>> 0;
            }
            return tbl;
        })();

        const _attCrc32 = (bytes) => {
            let c = 0xFFFFFFFF;
            for (let i = 0; i < bytes.length; i++) {
                c = _attCrc32Table[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
            }
            return (c ^ 0xFFFFFFFF) >>> 0;
        };

        const _attBase64ToBytes = (b64) => {
            const bin = atob(b64);
            const out = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
            return out;
        };

        // 零外部依賴 PKZIP 解析與局部替換：未改動項目（JDEData.bin / styles.xml / theme1.xml 等）逐位元原樣保留
        const _attInflateRaw = async (compBytes) => {
            if (typeof DecompressionStream !== 'function') return null;
            try {
                const ds = new DecompressionStream('deflate-raw');
                const writer = ds.writable.getWriter();
                writer.write(compBytes);
                writer.close();
                const buf = await new Response(ds.readable).arrayBuffer();
                return new Uint8Array(buf);
            } catch (_) {
                return null;
            }
        };

        const _attPatchZipEntries = async (zipBytes, replacementsMap) => {
            const dv = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
            const dec = new TextDecoder('utf-8');
            const enc = new TextEncoder();

            // 1. 尋找 End of Central Directory (0x06054b50)
            let eocdPos = -1;
            const minSearch = Math.max(0, zipBytes.length - 65557);
            for (let p = zipBytes.length - 22; p >= minSearch; p--) {
                if (dv.getUint32(p, true) === 0x06054b50) {
                    eocdPos = p;
                    break;
                }
            }
            if (eocdPos < 0) throw new Error('模板壓縮檔格式無效');

            const cdCount = dv.getUint16(eocdPos + 10, true);
            const cdOffset = dv.getUint32(eocdPos + 16, true);
            const entries = [];
            let ptr = cdOffset;
            for (let i = 0; i < cdCount; i++) {
                if (dv.getUint32(ptr, true) !== 0x02014b50) throw new Error('模板目錄表損毀');
                const verMade = dv.getUint16(ptr + 4, true);
                const verNeed = dv.getUint16(ptr + 6, true);
                const flags = dv.getUint16(ptr + 8, true) & ~0x0008;
                const method = dv.getUint16(ptr + 10, true);
                const modTime = dv.getUint16(ptr + 12, true);
                const modDate = dv.getUint16(ptr + 14, true);
                const crc32 = dv.getUint32(ptr + 16, true);
                const compSize = dv.getUint32(ptr + 20, true);
                const uncompSize = dv.getUint32(ptr + 24, true);
                const nameLen = dv.getUint16(ptr + 28, true);
                const extraLen = dv.getUint16(ptr + 30, true);
                const commentLen = dv.getUint16(ptr + 32, true);
                const localOffset = dv.getUint32(ptr + 42, true);
                const nameBytes = zipBytes.subarray(ptr + 46, ptr + 46 + nameLen);
                const name = dec.decode(nameBytes);

                const lfhNameLen = dv.getUint16(localOffset + 26, true);
                const lfhExtraLen = dv.getUint16(localOffset + 28, true);
                const dataStart = localOffset + 30 + lfhNameLen + lfhExtraLen;
                const rawPayload = zipBytes.subarray(dataStart, dataStart + compSize);

                entries.push({
                    name, nameBytes, verMade, verNeed, flags, method, modTime, modDate,
                    crc32, compSize, uncompSize, payload: rawPayload
                });
                ptr += 46 + nameLen + extraLen + commentLen;
            }

            // 2. 套用替換或新增項目（使用標準 STORE method=0，計算精確 CRC-32）
            const now = new Date();
            const dosTime = ((now.getHours() & 0x1F) << 11) | ((now.getMinutes() & 0x3F) << 5) | ((now.getSeconds() >> 1) & 0x1F);
            const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7F) << 9) | (((now.getMonth() + 1) & 0x0F) << 5) | (now.getDate() & 0x1F);

            const byName = new Map(entries.map(e => [e.name, e]));
            for (const [name, content] of Object.entries(replacementsMap || {})) {
                if (content == null) continue;
                let payload = null;
                if (typeof content === 'function') {
                    const existing = byName.get(name);
                    let origText = '';
                    if (existing) {
                        if (existing.method === 0) {
                            origText = dec.decode(existing.payload);
                        } else if (existing.method === 8) {
                            const inflated = await _attInflateRaw(existing.payload);
                            if (inflated) origText = dec.decode(inflated);
                        }
                    }
                    // 若無法解壓原檔內容，保留原壓縮檔不覆蓋，避免寫出 0 位元組損毀檔
                    if (!origText) continue;
                    payload = enc.encode(String(content(origText)));
                } else {
                    payload = (content instanceof Uint8Array ? content : enc.encode(String(content)));
                }
                const nameBytes = enc.encode(name);
                const nextEntry = {
                    name,
                    nameBytes,
                    verMade: 20,
                    verNeed: 20,
                    flags: 0x0800,
                    method: 0,
                    modTime: dosTime,
                    modDate: dosDate,
                    crc32: _attCrc32(payload),
                    compSize: payload.length,
                    uncompSize: payload.length,
                    payload
                };
                const existing = byName.get(name);
                if (existing) {
                    Object.assign(existing, nextEntry);
                } else {
                    entries.push(nextEntry);
                    byName.set(name, nextEntry);
                }
            }

            // 3. 重新組裝標準 PKZIP 位元組
            let totalLocalSize = 0;
            let totalCdSize = 0;
            entries.forEach(e => {
                totalLocalSize += 30 + e.nameBytes.length + e.payload.length;
                totalCdSize += 46 + e.nameBytes.length;
            });
            const out = new Uint8Array(totalLocalSize + totalCdSize + 22);
            const odv = new DataView(out.buffer);
            let offset = 0;
            const localOffsets = [];

            entries.forEach(e => {
                localOffsets.push(offset);
                odv.setUint32(offset, 0x04034b50, true);
                odv.setUint16(offset + 4, e.verNeed || 20, true);
                odv.setUint16(offset + 6, e.flags, true);
                odv.setUint16(offset + 8, e.method, true);
                odv.setUint16(offset + 10, e.modTime, true);
                odv.setUint16(offset + 12, e.modDate, true);
                odv.setUint32(offset + 14, e.crc32, true);
                odv.setUint32(offset + 18, e.compSize, true);
                odv.setUint32(offset + 22, e.uncompSize, true);
                odv.setUint16(offset + 26, e.nameBytes.length, true);
                odv.setUint16(offset + 28, 0, true);
                out.set(e.nameBytes, offset + 30);
                offset += 30 + e.nameBytes.length;
                out.set(e.payload, offset);
                offset += e.payload.length;
            });

            const newCdOffset = offset;
            entries.forEach((e, idx) => {
                odv.setUint32(offset, 0x02014b50, true);
                odv.setUint16(offset + 4, e.verMade || 20, true);
                odv.setUint16(offset + 6, e.verNeed || 20, true);
                odv.setUint16(offset + 8, e.flags, true);
                odv.setUint16(offset + 10, e.method, true);
                odv.setUint16(offset + 12, e.modTime, true);
                odv.setUint16(offset + 14, e.modDate, true);
                odv.setUint32(offset + 16, e.crc32, true);
                odv.setUint32(offset + 20, e.compSize, true);
                odv.setUint32(offset + 24, e.uncompSize, true);
                odv.setUint16(offset + 28, e.nameBytes.length, true);
                odv.setUint16(offset + 30, 0, true);
                odv.setUint16(offset + 32, 0, true);
                odv.setUint16(offset + 34, 0, true);
                odv.setUint16(offset + 36, 0, true);
                odv.setUint32(offset + 38, 0, true);
                odv.setUint32(offset + 42, localOffsets[idx], true);
                out.set(e.nameBytes, offset + 46);
                offset += 46 + e.nameBytes.length;
            });

            const newCdSize = offset - newCdOffset;
            odv.setUint32(offset, 0x06054b50, true);
            odv.setUint16(offset + 4, 0, true);
            odv.setUint16(offset + 6, 0, true);
            odv.setUint16(offset + 8, entries.length, true);
            odv.setUint16(offset + 10, entries.length, true);
            odv.setUint32(offset + 12, newCdSize, true);
            odv.setUint32(offset + 16, newCdOffset, true);
            odv.setUint16(offset + 20, 0, true);
            return out;
        };

        const _attColLetter = (col1) => {
            let n = col1;
            let s = '';
            while (n > 0) {
                const r = (n - 1) % 26;
                s = String.fromCharCode(65 + r) + s;
                n = Math.floor((n - 1) / 26);
            }
            return s;
        };

        const _attXmlEsc = (str) => String(str == null ? '' : str)
            .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');

        // 依原版 .xlsm 結構產生完整工作表與共用字串（完整保留巨集、按鈕、樣式、框線與公式）
        const _attBuildPunchXlsmBytes = async (ds, analysis, deptFilter = 'all') => {
            const allEmps = Array.isArray(ds.employees) ? ds.employees : [];
            const [yrStr, moStr] = String(ds.monthKey || '2026-12').split('-');
            const yr = parseInt(yrStr, 10) || new Date().getFullYear();
            const mo = parseInt(moStr, 10) || (new Date().getMonth() + 1);
            const daysInMonth = new Date(yr, mo, 0).getDate();
            const totalCols = Math.max(daysInMonth, (ds.days || []).length);
            const lastColIdx = 4 + totalCols;
            const lastColLetter = _attColLetter(lastColIdx);

            // 共用字串表（去重）
            const ssList = [];
            const ssMap = new Map();
            let ssRefCount = 0;
            const addSS = (val) => {
                const s = String(val == null ? '' : val);
                ssRefCount++;
                let idx = ssMap.get(s);
                if (idx === undefined) {
                    idx = ssList.length;
                    ssList.push(s);
                    ssMap.set(s, idx);
                }
                return idx;
            };
            const sCell = (ref, styleId, text) => `<c r="${ref}" s="${styleId}" t="s"><v>${addSS(text)}</v></c>`;

            // 建立表頭列（Row 1）
            const dayHeaders = [];
            for (let i = 0; i < totalCols; i++) {
                const dObj = ds.days?.[i];
                const dayNum = Number(dObj?.dayNum || (i + 1));
                let dow = -1;
                if (dObj?.date && /^\d{4}-\d{2}-\d{2}$/.test(dObj.date)) {
                    const [y2, m2, d2] = dObj.date.split('-').map(Number);
                    dow = new Date(y2, (m2 || 1) - 1, d2 || 1).getDay();
                } else if (dayNum >= 1 && dayNum <= daysInMonth) {
                    dow = new Date(yr, mo - 1, dayNum).getDay();
                }
                const wkSuffix = dow === 6 ? '周六' : (dow === 0 ? '周日' : '');
                dayHeaders.push(`${dayNum}${wkSuffix}`);
            }

            const filterDeptLabel = deptFilter === 'clean' ? '清潔人員'
                : (deptFilter === 'cs' ? '客服人員' : (deptFilter === 'security' ? '保安人員' : ''));

            const rowsXml = [];
            // Row 1: 標題列
            let r1Cells = sCell('A1', 3, '姓名') + sCell('B1', 3, '部门名称') + sCell('C1', 3, '工号') + sCell('D1', 3, '考勤规则');
            for (let i = 0; i < totalCols; i++) {
                r1Cells += sCell(`${_attColLetter(5 + i)}1`, 3, dayHeaders[i]);
            }
            rowsXml.push(`<row r="1" spans="1:${lastColIdx}">${r1Cells}</row>`);

            // Rows 2..lastEmpRow: 全部員工打卡數據（套用遲到 s=5 淺紅底、漏打卡 s=6 黃底、正常 s=4）
            const lastEmpRow = Math.max(2, 1 + allEmps.length);
            for (let eIdx = 0; eIdx < allEmps.length; eIdx++) {
                const emp = allEmps[eIdx];
                const rNum = eIdx + 2;
                const empDeptKey = _attNormDeptKey(emp.dept);
                const isHiddenRow = !!(filterDeptLabel && empDeptKey !== deptFilter);
                const hiddenAttr = isHiddenRow ? ' hidden="1"' : '';
                let rowCells = ''
                    + sCell(`A${rNum}`, 4, String(emp.name || ''))
                    + sCell(`B${rNum}`, 4, String(emp.dept || ''))
                    + sCell(`C${rNum}`, 4, String(emp.empNo || ''))
                    + sCell(`D${rNum}`, 4, String(emp.rule || '紅街市考勤'));

                for (let dIdx = 0; dIdx < totalCols; dIdx++) {
                    const col = _attColLetter(5 + dIdx);
                    const cellRef = `${col}${rNum}`;
                    const raw = emp.cells ? emp.cells[dIdx] : '';
                    const punches = _attParsePunches(raw);
                    const meta = analysis?.cellMeta?.[`${eIdx}_${dIdx}`] || null;
                    const dayHasData = !!analysis?.dayStats?.[dIdx]?.hasData;

                    // 樣式完全對齊原檔：s=5 遲到淺紅底 (#FF9999)、s=6 漏打卡黃底 (#FFCC00)、s=4 正常格
                    const styleId = meta?.isLate ? 5 : (meta?.isMissing ? 6 : 4);
                    if (punches.length > 0) {
                        const valText = punches.map(m => _attMinsToHHMM(m, true)).join('\n');
                        rowCells += sCell(cellRef, styleId, valText);
                    } else if (raw && String(raw).trim() && String(raw).trim() !== '-') {
                        rowCells += sCell(cellRef, styleId, String(raw).trim());
                    } else if (dayHasData) {
                        rowCells += sCell(cellRef, styleId, '-');
                    } else {
                        rowCells += `<c r="${cellRef}" s="4"/>`;
                    }
                }
                rowsXml.push(`<row r="${rNum}" ht="31.5"${hiddenAttr} spans="1:${lastColIdx}">${rowCells}</row>`);
            }

            // 保留與原檔一致的底部第 113–115 列統計區（若員工數超過 111 人則自動順延並同步平移按鈕）
            const summaryStart = Math.max(113, allEmps.length + 5);
            const dataEndRow = summaryStart - 1;
            const rowShiftDelta = summaryStart - 113;

            // 緩衝列（最後一列保留原檔分隔樣式）
            rowsXml.push(`<row r="${dataEndRow}" ht="16.5" spans="1:${lastColIdx}"><c r="B${dataEndRow}" s="8"/><c r="C${dataEndRow}" s="2"/><c r="D${dataEndRow}" s="8"/></row>`);

            // 底部 3 列達標公式與即時計算快取值（支援 WPS 巨集即時重算，且在未啟用巨集時直接顯示正確結果）
            const rClean = summaryStart;
            const rCs = summaryStart + 1;
            const rSec = summaryStart + 2;

            let cleanCells = sCell(`B${rClean}`, 9, '清潔人員') + `<c r="C${rClean}" s="10"/><c r="D${rClean}" s="10"/>`;
            let csCells = sCell(`B${rCs}`, 13, '客服人員') + `<c r="C${rCs}" s="14"/><c r="D${rCs}" s="14"/>`;
            let secCells = sCell(`B${rSec}`, 17, '保安人員') + `<c r="C${rSec}" s="18"/><c r="D${rSec}" s="18"/>`;

            for (let dIdx = 0; dIdx < totalCols; dIdx++) {
                const col = _attColLetter(5 + dIdx);
                const isLastCol = dIdx === totalCols - 1;
                const dStat = analysis?.dayStats?.[dIdx] || null;
                const hasData = !!dStat?.hasData;

                // 1. 清潔人員達標統計列
                const cl = dStat?.clean || { ok: false, a: 0, b: 0, c: 0 };
                const cleanVal = (hasData && cl.ok)
                    ? `✅ 完美達標！\nA時段人數：${cl.a}\nB時段人數：${cl.b}\nC時段人數：${cl.c}`
                    : `❌ 有人缺席\nA時段人數：${cl.a}\nB時段人數：${cl.b}\nC時段人數：${cl.c}`;
                cleanCells += `<c r="${col}${rClean}" s="${isLastCol ? 12 : 11}" t="str" cm="1"><f ca="1" t="array" ref="${col}${rClean}">CheckShiftGaps(${col}2:${col}${dataEndRow},$B$2:$B$${dataEndRow})</f><v>${_attXmlEsc(cleanVal)}</v></c>`;

                // 2. 客服人員達標統計列
                const cs = dStat?.cs || { ok: false, c2200: 0, c1930: 0, c1900: 0 };
                const csVal = (hasData && cs.ok)
                    ? `✅完美達標\n07:00-22:00：${cs.c2200}人\n07:00-19:30：${cs.c1930}人\n07:00-19:00：${cs.c1900}人`
                    : `❌有人缺席\n07:00-22:00：${cs.c2200}人\n07:00-19:30：${cs.c1930}人\n07:00-19:00：${cs.c1900}人`;
                csCells += `<c r="${col}${rCs}" s="${isLastCol ? 16 : 15}" t="str" cm="1"><f ca="1" t="array" ref="${col}${rCs}">CheckCSGaps(${col}2:${col}${dataEndRow},$B$2:$B$${dataEndRow})</f><v>${_attXmlEsc(csVal)}</v></c>`;

                // 3. 保安人員達標統計列
                const sec = dStat?.security || { ok: false, minCore: 0, shortages: [] };
                let secVal = '✅ 完美達標！';
                if (!hasData) {
                    secVal = '❌ 保安缺席\n07:00-19:00：少2人 (0/2)';
                } else if (!sec.ok) {
                    const lackNum = Math.max(1, 2 - (sec.minCore || 0));
                    const firstGap = Array.isArray(sec.shortages) && sec.shortages.length
                        ? `${_attMinsToHHMM(sec.shortages[0].start)}-${_attMinsToHHMM(sec.shortages[0].end)}`
                        : '07:00-19:00';
                    secVal = `❌ 保安缺席\n${firstGap}：少${lackNum}人 (${sec.minCore || 0}/2)`;
                }
                secCells += `<c r="${col}${rSec}" s="19" t="str" cm="1"><f ca="1" t="array" ref="${col}${rSec}">CheckSecurityGaps($E$2:$${lastColLetter}$${dataEndRow},$B$2:$B$${dataEndRow},COLUMN(${col}2)-COLUMN($E$2)+1)</f><v>${_attXmlEsc(secVal)}</v></c>`;
            }

            rowsXml.push(`<row r="${rClean}" ht="50" customHeight="1" spans="2:${lastColIdx}">${cleanCells}</row>`);
            rowsXml.push(`<row r="${rCs}" ht="50" customHeight="1" spans="2:${lastColIdx}">${csCells}</row>`);
            rowsXml.push(`<row r="${rSec}" ht="50" customHeight="1" spans="2:${lastColIdx}">${secCells}</row>`);

            // 底部兩列保留原檔格式佔位
            const rFoot1 = summaryStart + 3;
            const rFoot2 = summaryStart + 4;
            const footCells1 = ['E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'].map(c => `<c r="${c}${rFoot1}" s="7"/>`).join('');
            const footCells2 = ['E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'].map(c => `<c r="${c}${rFoot2}" s="7"/>`).join('');
            rowsXml.push(`<row r="${rFoot1}" spans="2:${lastColIdx}">${footCells1}</row>`);
            rowsXml.push(`<row r="${rFoot2}" spans="2:${lastColIdx}">${footCells2}</row>`);

            // 自動篩選設定（與原檔結構一致）
            const sheetPrXml = filterDeptLabel ? '<sheetPr filterMode="1"/>' : '<sheetPr/>';
            const autoFilterXml = filterDeptLabel
                ? `<autoFilter ref="A1:${lastColLetter}${lastEmpRow}" xmlns:etc="http://www.wps.cn/officeDocument/2017/etCustomData" etc:filterBottomFollowUsedRange="0"><filterColumn colId="1"><customFilters><customFilter operator="equal" val="${_attXmlEsc(filterDeptLabel)}"/></customFilters></filterColumn><extLst/></autoFilter>`
                : `<autoFilter ref="A1:${lastColLetter}${lastEmpRow}" xmlns:etc="http://www.wps.cn/officeDocument/2017/etCustomData" etc:filterBottomFollowUsedRange="0"><extLst/></autoFilter>`;

            // 組裝完整 sheet1.xml
            const sheet1Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`
                + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:x14="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:etc="http://www.wps.cn/officeDocument/2017/etCustomData">`
                + sheetPrXml
                + `<dimension ref="A1:${lastColLetter}${rFoot2}"/>`
                + `<sheetViews><sheetView tabSelected="1" zoomScale="85" zoomScaleNormal="85" topLeftCell="A1" workbookViewId="0"><selection activeCell="A1" sqref="A1"/></sheetView></sheetViews>`
                + `<sheetFormatPr defaultColWidth="9" defaultRowHeight="15.75"/>`
                + `<cols>`
                + `<col min="1" max="1" width="20.8857142857143" customWidth="1"/>`
                + `<col min="2" max="2" width="15" customWidth="1"/>`
                + `<col min="3" max="3" width="11" customWidth="1"/>`
                + `<col min="4" max="4" width="14.2666666666667" hidden="1" customWidth="1"/>`
                + `<col min="5" max="${lastColIdx}" width="8.62857142857143" style="2" customWidth="1"/>`
                + `</cols>`
                + `<sheetData>${rowsXml.join('')}</sheetData>`
                + autoFilterXml
                + `<conditionalFormatting sqref="E${rClean}:${lastColLetter}${rSec}"><cfRule type="containsText" dxfId="0" priority="1" operator="between" text="❌"><formula>NOT(ISERROR(SEARCH(&quot;❌&quot;,E${rClean})))</formula></cfRule></conditionalFormatting>`
                + `<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>`
                + `<pageSetup paperSize="9" orientation="portrait"/>`
                + `<headerFooter/>`
                + `<drawing r:id="rId1"/>`
                + `</worksheet>`;

            // 組裝完整 sharedStrings.xml
            const ssItemsXml = ssList.map(s => {
                const esc = _attXmlEsc(s);
                const preserve = (/^\s|\s$|\n/.test(s)) ? ' xml:space="preserve"' : '';
                return `<si><t${preserve}>${esc}</t></si>`;
            }).join('');
            const sharedStringsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`
                + `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${ssRefCount}" uniqueCount="${ssList.length}">${ssItemsXml}</sst>`;

            const replacements = {
                'xl/worksheets/sheet1.xml': sheet1Xml,
                'xl/sharedStrings.xml': sharedStringsXml,
                'xl/workbook.xml': (origXml) => origXml.replace(
                    /打卡时间表!\$A\$1:\$[A-Z]+\$\d+/,
                    `打卡时间表!$A$1:$${lastColLetter}$${lastEmpRow}`
                )
            };
            if (rowShiftDelta > 0) {
                replacements['xl/drawings/drawing1.xml'] = (origDr) => origDr.replace(
                    /<xdr:row>(\d+)<\/xdr:row>/g,
                    (_, n) => `<xdr:row>${parseInt(n, 10) + rowShiftDelta}</xdr:row>`
                );
            }

            const tplBytes = _attBase64ToBytes(ATT_XLSM_TEMPLATE_B64);
            return {
                bytes: await _attPatchZipEntries(tplBytes, replacements),
                yr,
                mo,
                totalCols,
                empCount: allEmps.length
            };
        };

        // === 導出完整打卡時間表 .xlsm（以原版「打卡时间表_已更新.xlsm」為底板，只更新數據並完整保留格式、巨集、公式與按鈕） ===
        window.exportAttendancePunchSheetExcel = async () => {
            if (!_requireAttendanceAccess()) return;
            const ds = _attGetActiveDataset();
            if (!ds) return window.showToast?.('尚未匯入任何打卡資料', true);
            const allEmps = Array.isArray(ds.employees) ? ds.employees : [];
            if (!allEmps.length) {
                return window.showToast?.('目前沒有人員打卡資料可導出', true);
            }

            try {
                const deptFilter = window._attUI.deptFilter || 'all';
                const analysis = _attAnalyzeDataset(ds);
                const { bytes, yr, mo, totalCols, empCount } = await _attBuildPunchXlsmBytes(ds, analysis, deptFilter);

                const ym = `${yr}${_attPad2(mo)}`;
                const deptSuffix = deptFilter === 'all' ? '' : `_${ATT_DEPT_META[deptFilter]?.short || deptFilter}`;
                const fileName = `打卡时间表${ym}01-${ym}${_attPad2(totalCols)}${deptSuffix}_已更新.xlsm`;

                const blob = new Blob([bytes], { type: 'application/vnd.ms-excel.sheet.macroEnabled.12' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = fileName;
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 5000);
                window.writeGalleryLog?.('導出原格式打卡表', `${ym}（${empCount}人）`);
                window.showToast?.(`📥 已導出原格式打卡表 .xlsm（共 ${empCount} 人，已保留巨集、公式與紅黃標記）`);
            } catch (err) {
                console.error('導出打卡表失敗：', err);
                window.showToast?.(`⚠️ 導出打卡表失敗：${err?.message || '請稍後再試'}`, true);
            }
        };

        window.toggleAttendanceExportMenu = (e) => {
            if (e) e.stopPropagation();
            const menu = document.getElementById('attExportDropdown');
            if (!menu) return;
            const willOpen = menu.classList.contains('hidden');
            menu.classList.toggle('hidden', !willOpen);
            if (willOpen && !window._attExportMenuOutsideBound) {
                window._attExportMenuOutsideBound = true;
                document.addEventListener('click', (ev) => {
                    const m = document.getElementById('attExportDropdown');
                    if (m && !m.classList.contains('hidden') && !ev.target.closest?.('#attExportMenuWrap')) {
                        m.classList.add('hidden');
                    }
                });
            }
        };

        // === 手動編輯儲存格（打卡時間 / 應返時間 / 遲到原因 / 備註 / 排除遲到） ===
        // === 行內直接修改打卡時間（不跳彈窗） ===
        window.startAttendanceInlineEdit = (tdEl, eIdx, dIdx) => {
            if (!_requireAttendanceAccess()) return;
            if (!tdEl || tdEl.querySelector('textarea')) return;
            const ds = _attGetActiveDataset();
            if (!ds || !ds.employees[eIdx]) return;
            const rawVal = (ds.employees[eIdx].cells && ds.employees[eIdx].cells[dIdx] != null)
                ? String(ds.employees[eIdx].cells[dIdx])
                : '';
            const lineCnt = Math.max(2, Math.min(5, (rawVal ? rawVal.split('\n').length : 1) + 1));
            tdEl.innerHTML = `<div class="flex flex-col gap-0.5" onclick="event.stopPropagation()">
                <textarea rows="${lineCnt}"
                    onblur="window.commitAttendanceInlineEdit(${eIdx}, ${dIdx}, this.value)"
                    onkeydown="if((event.ctrlKey||event.metaKey)&&event.key==='Enter'){event.preventDefault();this.blur();}else if(event.key==='Escape'){event.preventDefault();window.renderAttendanceModal();}"
                    placeholder="07:00\n19:00"
                    class="w-full min-w-[54px] rounded border border-indigo-500 bg-white px-1 py-0.5 text-center font-sans tabular-nums text-[10px] font-bold leading-tight text-slate-900 focus:outline-none resize-none">${window.esc(rawVal)}</textarea>
                <button type="button" onmousedown="event.preventDefault(); window.openAttendanceCellEditor(${eIdx}, ${dIdx});"
                    class="w-full py-0.5 rounded bg-rose-500 hover:bg-rose-600 text-white text-[9px] font-black leading-none">標記遲到／備註</button>
            </div>`;
            const ta = tdEl.querySelector('textarea');
            if (ta) {
                ta.focus();
                ta.setSelectionRange(ta.value.length, ta.value.length);
            }
        };

        window.commitAttendanceInlineEdit = (eIdx, dIdx, rawVal) => {
            if (!_requireAttendanceAccess()) return;
            const ds = _attGetActiveDataset();
            if (!ds || !ds.employees[eIdx]) return;
            const nextVal = String(rawVal || '').replace(/\r\n/g, '\n').trim();
            const prevVal = (ds.employees[eIdx].cells && ds.employees[eIdx].cells[dIdx] != null)
                ? String(ds.employees[eIdx].cells[dIdx]).trim()
                : '';
            const normalized = nextVal === '-' ? '' : nextVal;
            if (normalized !== prevVal) {
                window.attPushUndoSnapshot();
                ds.employees[eIdx].cells[dIdx] = normalized;
                window.saveAttendanceStore(true);
            }
            window.renderAttendanceModal();
        };

        window.openAttendanceCellEditor = (eIdx, dIdx) => {
            if (!_requireAttendanceAccess()) return;
            const ds = _attGetActiveDataset();
            if (!ds || !ds.employees[eIdx] || !ds.days[dIdx]) return;
            window._attUI.editingCell = { eIdx, dIdx };
            const emp = ds.employees[eIdx];
            const day = ds.days[dIdx];
            const rawVal = (emp.cells && emp.cells[dIdx] != null) ? String(emp.cells[dIdx]) : '';
            const cellKey = `${emp.id}_${dIdx}`;
            const ov = (ds.overrides && ds.overrides[cellKey]) || {};
            const punches = _attParsePunches(rawVal);

            // 檢查是否有疑似重複卡（相鄰兩筆 <= 15 分鐘且為單數）
            let dupSuggestIdx = -1;
            if (punches.length >= 3 && punches.length % 2 !== 0) {
                for (let i = 0; i < punches.length - 1; i++) {
                    if (punches[i + 1] - punches[i] <= 15) {
                        dupSuggestIdx = i + 1;
                        break;
                    }
                }
            }

            let pop = document.getElementById('attCellEditorModal');
            if (!pop) {
                pop = document.createElement('div');
                pop.id = 'attCellEditorModal';
                pop.className = 'fixed inset-0 z-[10600] bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-3';
                pop.onclick = (ev) => { if (ev.target === pop) window.closeAttendanceCellEditor(); };
                document.body.appendChild(pop);
            }

            const dispDate = day.date ? `${day.date}（週${day.week || ''}）` : `${day.dayNum}日`;
            const defaultPerson = ov.displayPerson || _attExtractDisplayCode(emp);

            pop.innerHTML = `
                <div class="w-full max-w-[390px] bg-[#fdfbf7] rounded-2xl shadow-2xl border border-[#dcd5c7] overflow-hidden animate-flag-in">
                    <div class="px-4 py-3 bg-gradient-to-r from-slate-800 to-slate-700 text-white flex items-center justify-between gap-2">
                        <div class="min-w-0">
                            <div class="text-xs font-black truncate">${window.esc(emp.name)}</div>
                            <div class="text-[10.5px] text-slate-300 font-sans tabular-nums mt-0.5">${window.esc(emp.dept)} · ${window.esc(emp.empNo || '無編號')} · ${window.esc(dispDate)}</div>
                        </div>
                        <button type="button" onclick="window.closeAttendanceCellEditor()" class="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </div>
                    <div class="p-4 space-y-3">
                        <div>
                            <div class="flex items-center justify-between mb-1">
                                <label class="text-[11px] font-black text-slate-700">打卡時間（一行一個時間，例如 06:24）</label>
                                <div class="flex items-center gap-1">
                                    ${dupSuggestIdx !== -1 ? `<button type="button" onclick="window.attDedupeEditorPunches()" class="px-2 py-0.5 rounded-md bg-amber-100 hover:bg-amber-200 text-amber-800 text-[10px] font-black border border-amber-300">去除重複卡</button>` : ''}
                                    <button type="button" onclick="const ta=document.getElementById('attEditPunchesTa'); if(ta) ta.value='';" class="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-bold">清空</button>
                                </div>
                            </div>
                            <textarea id="attEditPunchesTa" rows="4" placeholder="例如：\n06:24\n22:00"
                                class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-sans tabular-nums font-bold text-slate-800 focus:outline-none focus:border-indigo-500">${window.esc(rawVal)}</textarea>
                        </div>

                        <div class="grid grid-cols-2 gap-2">
                            <div>
                                <label class="block text-[10.5px] font-bold text-slate-600 mb-1">導出人員名稱</label>
                                <input id="attEditPersonInp" type="text" value="${window.escAttr(defaultPerson)}"
                                    class="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500">
                            </div>
                            <div>
                                <label class="block text-[10.5px] font-bold text-slate-600 mb-1">指定應返時間（選填）</label>
                                <input id="attEditExpInp" type="text" value="${window.escAttr(ov.expectedStr || '')}" placeholder="例：07:00"
                                    class="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-sans tabular-nums font-bold text-slate-800 focus:outline-none focus:border-indigo-500">
                            </div>
                        </div>

                        <div class="grid grid-cols-2 gap-2">
                            <div>
                                <label class="block text-[10.5px] font-bold text-slate-600 mb-1">遲到原因（導出用）</label>
                                <input id="attEditReasonInp" type="text" value="${window.escAttr(ov.reason || '')}" placeholder="例：塞車、請假"
                                    class="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500">
                            </div>
                            <div>
                                <label class="block text-[10.5px] font-bold text-slate-600 mb-1">備註（導出用）</label>
                                <input id="attEditNoteInp" type="text" value="${window.escAttr(ov.note || '')}" placeholder="選填"
                                    class="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500">
                            </div>
                        </div>

                        <div class="space-y-1.5">
                            <label class="flex items-center gap-2 px-3 py-2 rounded-xl bg-rose-50/90 border border-rose-200 cursor-pointer select-none">
                                <input id="attEditForceLateChk" type="checkbox" ${ov.forceLate ? 'checked' : ''} onchange="if(this.checked){const ig=document.getElementById('attEditIgnoreLateChk');if(ig)ig.checked=false;}" class="w-4 h-4 rounded text-rose-600">
                                <span class="text-[11px] font-black text-rose-800">手動標記為遲到（自動帶入應返時間並納入導出）</span>
                            </label>
                            <label class="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-100/80 border border-slate-200 cursor-pointer select-none">
                                <input id="attEditIgnoreLateChk" type="checkbox" ${ov.ignoreLate ? 'checked' : ''} onchange="if(this.checked){const fl=document.getElementById('attEditForceLateChk');if(fl)fl.checked=false;}" class="w-4 h-4 rounded text-indigo-600">
                                <span class="text-[11px] font-bold text-slate-700">此筆不計為遲到（例如核准特別班／換班）</span>
                            </label>
                        </div>

                        <div class="flex items-center justify-end gap-2 pt-1">
                            <button type="button" onclick="window.closeAttendanceCellEditor()" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold">取消</button>
                            <button type="button" onclick="window.saveAttendanceCellEditor()" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-sm active:scale-95">儲存並同步</button>
                        </div>
                    </div>
                </div>
            `;
            pop.classList.remove('hidden');
            window.safeCreateIcons?.({ root: pop });
        };

        window.attDedupeEditorPunches = () => {
            const ta = document.getElementById('attEditPunchesTa');
            if (!ta) return;
            const punches = _attParsePunches(ta.value);
            if (punches.length < 3) return;
            const kept = [punches[0]];
            for (let i = 1; i < punches.length; i++) {
                if (punches[i] - kept[kept.length - 1] <= 15) continue;
                kept.push(punches[i]);
            }
            ta.value = kept.map(m => _attMinsToHHMM(m, true)).join('\n');
        };

        window.closeAttendanceCellEditor = () => {
            const pop = document.getElementById('attCellEditorModal');
            if (pop) pop.remove();
            window._attUI.editingCell = null;
        };

        window.saveAttendanceCellEditor = () => {
            if (!_requireAttendanceAccess()) return;
            const edit = window._attUI.editingCell;
            const ds = _attGetActiveDataset();
            if (!edit || !ds || !ds.employees[edit.eIdx]) return;

            const emp = ds.employees[edit.eIdx];
            const taVal = String(document.getElementById('attEditPunchesTa')?.value || '').replace(/\r\n/g, '\n').trim();
            const personVal = String(document.getElementById('attEditPersonInp')?.value || '').trim();
            const expVal = String(document.getElementById('attEditExpInp')?.value || '').trim();
            const reasonVal = String(document.getElementById('attEditReasonInp')?.value || '').trim();
            const noteVal = String(document.getElementById('attEditNoteInp')?.value || '').trim();
            const forceLate = !!document.getElementById('attEditForceLateChk')?.checked;
            const ignoreLate = !!document.getElementById('attEditIgnoreLateChk')?.checked;

            window.attPushUndoSnapshot();
            emp.cells[edit.dIdx] = taVal === '-' ? '' : taVal;
            ds.overrides = ds.overrides || {};
            const cellKey = `${emp.id}_${edit.dIdx}`;
            if (personVal || expVal || reasonVal || noteVal || forceLate || ignoreLate) {
                ds.overrides[cellKey] = {
                    displayPerson: personVal,
                    expectedStr: expVal,
                    reason: reasonVal,
                    note: noteVal,
                    forceLate,
                    ignoreLate
                };
            } else {
                delete ds.overrides[cellKey];
            }

            window.closeAttendanceCellEditor();
            window.saveAttendanceStore(false);
            window.renderAttendanceModal();
        };

        // 底部遲到預覽表內直接編輯遲到原因／備註／人員名稱
        window.updateAttendanceLateField = (cellKey, field, val) => {
            if (!_requireAttendanceAccess()) return;
            if (!_ATT_LATE_FIELDS.has(field)) return;
            if (!cellKey || cellKey === '__proto__' || cellKey === 'constructor' || cellKey === 'prototype') return;
            const ds = _attGetActiveDataset();
            if (!ds) return;
            ds.overrides = ds.overrides || {};
            ds.overrides[cellKey] = ds.overrides[cellKey] || {};
            ds.overrides[cellKey][field] = String(val || '').trim();
            clearTimeout(window._attInlineSaveTimer);
            window._attInlineSaveTimer = setTimeout(() => {
                window.saveAttendanceStore(true);
            }, 400);
        };

        window.toggleAttendanceLateIgnore = (cellKey) => {
            if (!_requireAttendanceAccess()) return;
            if (!cellKey || cellKey === '__proto__' || cellKey === 'constructor' || cellKey === 'prototype') return;
            const ds = _attGetActiveDataset();
            if (!ds) return;
            ds.overrides = ds.overrides || {};
            ds.overrides[cellKey] = ds.overrides[cellKey] || {};
            ds.overrides[cellKey].ignoreLate = !ds.overrides[cellKey].ignoreLate;
            window.saveAttendanceStore(true);
            window.renderAttendanceModal();
        };

        // === 控制動作 ===
        window.attSelectMonth = (mk) => {
            if (!_requireAttendanceAccess()) return;
            if (!window.attendanceStore?.months?.[mk]) return;
            window.attendanceStore.activeMonth = mk;
            window._attUI.selectedDayIdx = null;
            window.renderAttendanceModal();
        };

        window.attDeleteCurrentMonth = () => {
            if (!_requireAttendanceAccess()) return;
            if (!window.isAdminUnlocked?.()) {
                if (typeof window.openAdminAuthModal === 'function') {
                    window.openAdminAuthModal({
                        title: '管理員驗證（刪除整月打卡紀錄）',
                        forcePrompt: true,
                        onSuccess: () => window.attDeleteCurrentMonth()
                    });
                } else {
                    window.showToast?.('🔒 刪除整月打卡紀錄需管理員權限', true);
                }
                return;
            }
            const mk = _attGetActiveMonthKey();
            if (!mk) return;
            const doDeleteMonth = () => {
                delete window.attendanceStore.months[mk];
                const remain = Object.keys(window.attendanceStore.months).sort().reverse();
                window.attendanceStore.activeMonth = remain[0] || '';
                window._attUI.selectedDayIdx = null;
                window.writeGalleryLog?.('刪除整月打卡紀錄', mk);
                window.saveAttendanceStore(true);
                window.renderAttendanceModal();
                window.showToast?.(`🗑️ 已刪除 ${mk} 打卡紀錄`);
            };
            if (typeof window.showConfirm === 'function') {
                window.showConfirm('刪除整月打卡紀錄', `確定要刪除 ${mk} 的打卡出勤紀錄嗎？（將同步從雲端移除）`, doDeleteMonth);
            } else {
                doDeleteMonth();
            }
        };

        window.attSetFilter = (key, val) => {
            window._attUI[key] = val;
            _attSaveUiPrefs();
            window.renderAttendanceModal();
        };

        window.attToggleFlag = (key) => {
            window._attUI[key] = !window._attUI[key];
            _attSaveUiPrefs();
            window.renderAttendanceModal();
        };

        window.attSelectDay = (dIdx) => {
            window._attUI.selectedDayIdx = (window._attUI.selectedDayIdx === dIdx) ? null : dIdx;
            window.renderAttendanceModal();
        };

        const _openAttendanceModalUnlocked = async () => {
            if (!_requireAttendanceAccess()) return;
            let modal = document.getElementById('attendanceModal');
            if (!modal) {
                modal = document.createElement('div');
                modal.id = 'attendanceModal';
                modal.className = 'hidden fixed inset-0 z-[10500] bg-[#f4f1ea] flex-col overflow-hidden';
                document.body.appendChild(modal);
            }
            modal.classList.remove('hidden');
            modal.classList.add('flex');

            const hasLocal = !!(window.attendanceStore && window.attendanceStore.months && Object.keys(window.attendanceStore.months).length);
            if (hasLocal) {
                window.renderAttendanceModal();
            } else {
                modal.innerHTML = `<div class="flex-1 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs font-black">
                    <div class="w-8 h-8 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin"></div>
                    <div>正在從雲端讀取打卡資料...</div>
                </div>`;
            }

            try {
                const cloudDoc = typeof window.fetchConfigDoc === 'function'
                    ? await window.fetchConfigDoc('attendance_records')
                    : null;
                if (!_canUseAttendance()) {
                    window.closeAttendanceModal();
                    return;
                }
                if (cloudDoc && cloudDoc.months && typeof cloudDoc.months === 'object') {
                    window.attendanceStore = {
                        months: cloudDoc.months,
                        activeMonth: cloudDoc.activeMonth || '',
                        updatedAt: cloudDoc.updatedAt || Date.now()
                    };
                } else if (cloudDoc && cloudDoc.encrypted && cloudDoc.cipher) {
                    window._attLegacyEncryptedDoc = cloudDoc;
                    window.showToast?.('🔒 偵測到舊版加密資料，請輸入管理員密碼一鍵還原');
                    if (typeof window.openAdminAuthModal === 'function') {
                        window.openAdminAuthModal({
                            title: '輸入管理員密碼還原舊版打卡資料',
                            forcePrompt: true,
                            onSuccess: async (pwd) => {
                                try {
                                    const b64ToBytes = (b64) => {
                                        const bin = atob(String(b64 || ''));
                                        const arr = new Uint8Array(bin.length);
                                        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
                                        return arr;
                                    };
                                    const salt = b64ToBytes(cloudDoc.salt);
                                    const iv = b64ToBytes(cloudDoc.iv);
                                    const cipher = b64ToBytes(cloudDoc.cipher);
                                    const enc = new TextEncoder();
                                    const keyMat = await window.crypto.subtle.importKey('raw', enc.encode(String(pwd || '')), 'PBKDF2', false, ['deriveKey']);
                                    const aesKey = await window.crypto.subtle.deriveKey(
                                        { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
                                        keyMat,
                                        { name: 'AES-GCM', length: 256 },
                                        false,
                                        ['decrypt']
                                    );
                                    const plainBuf = await window.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, cipher);
                                    const decrypted = JSON.parse(new TextDecoder().decode(plainBuf));
                                    if (decrypted && decrypted.months && typeof decrypted.months === 'object') {
                                        window.attendanceStore = {
                                            months: decrypted.months,
                                            activeMonth: decrypted.activeMonth || '',
                                            updatedAt: Date.now()
                                        };
                                        window._attLegacyEncryptedDoc = null;
                                        await window.saveAttendanceStore(true);
                                        window.renderAttendanceModal();
                                        window.showToast?.('✅ 已成功還原全部舊版打卡資料並同步雲端！');
                                    }
                                } catch (decErr) {
                                    console.error('還原舊版加密打卡資料失敗：', decErr);
                                    window.showToast?.('⚠️ 解密失敗：請確認輸入的是當初加密時的管理員密碼', true);
                                }
                            }
                        });
                    }
                }
            } catch (err) {
                console.error('讀取雲端打卡資料失敗：', err);
            }
            window.renderAttendanceModal();
        };

        window.openAttendanceModal = () => {
            if (!_requireAttendanceAccess()) return;
            _openAttendanceModalUnlocked();
        };

        window.closeAttendanceModal = () => {
            clearTimeout(window._attInlineSaveTimer);
            const modal = document.getElementById('attendanceModal');
            if (modal) {
                modal.classList.add('hidden');
                modal.classList.remove('flex');
                modal.innerHTML = '';
            }
            window.attendanceStore = { months: {}, activeMonth: '', updatedAt: 0 };
            window._attPendingImport = null;
            window._attUndoStack = [];
            window._attRedoStack = [];
            window.closeAttendanceCellEditor();
            window.closeAttendanceAddEmployeeModal();
            window.closeAttendanceImportOptions();
        };

        // === 單頁主畫面渲染 ===
        window.renderAttendanceModal = () => {
            const modal = document.getElementById('attendanceModal');
            if (!modal || modal.classList.contains('hidden')) return;
            if (!_canUseAttendance()) {
                window.closeAttendanceModal();
                return;
            }

            const ui = window._attUI;
            const monthsMap = window.attendanceStore?.months || {};
            const monthKeys = Object.keys(monthsMap).sort().reverse();
            const activeMK = _attGetActiveMonthKey();
            const ds = _attGetActiveDataset();
            const analysis = _attAnalyzeDataset(ds);

            const prevScrollEl = document.getElementById('attMainScrollArea');
            const prevScrollTop = prevScrollEl ? prevScrollEl.scrollTop : 0;
            const prevTableEl = document.getElementById('attTableScrollWrap');
            const prevTableLeft = prevTableEl ? prevTableEl.scrollLeft : 0;
            const activeEl = document.activeElement;
            const wasSearchFocused = !!(activeEl && activeEl.id === 'attSearchInput');
            const searchSelStart = wasSearchFocused ? activeEl.selectionStart : null;
            const searchSelEnd = wasSearchFocused ? activeEl.selectionEnd : null;

            const isDeptShortOnDay = (daySt, deptFilter) => {
                if (!daySt || !daySt.hasData) return false;
                if (deptFilter === 'clean') return !daySt.clean.ok;
                if (deptFilter === 'cs') return !daySt.cs.ok;
                if (deptFilter === 'security') return !daySt.security.ok;
                return !daySt.clean.ok || !daySt.cs.ok || !daySt.security.ok;
            };

            const fmtShortagePills = (shortages) => {
                if (!shortages || !shortages.length) return '';
                return shortages.map(s =>
                    `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 border border-rose-200 text-[10.5px] font-sans tabular-nums font-black">${_attMinsToHHMM(s.start)}–${_attMinsToHHMM(s.end)} 少${s.lack}人 (${s.actual}/${s.req})</span>`
                ).join('');
            };

            // 先篩選日期，再依目前顯示的日期區間篩選人員與統計
            let visibleDays = ds ? ds.days.map((d, dIdx) => ({ d, dIdx, st: analysis.dayStats[dIdx] })) : [];
            if (ui.dayFrom !== null || ui.dayTo !== null) {
                const fDay = ui.dayFrom !== null ? Number(ui.dayFrom) : 1;
                const tDay = ui.dayTo !== null ? Number(ui.dayTo) : 31;
                const lo = Math.min(fDay, tDay);
                const hi = Math.max(fDay, tDay);
                visibleDays = visibleDays.filter(({ d, dIdx }) => {
                    const dn = Number(d?.dayNum || (dIdx + 1));
                    return dn >= lo && dn <= hi;
                });
            }
            if (ui.statusFilter === 'shortage_days') {
                visibleDays = visibleDays.filter(({ st }) => isDeptShortOnDay(st, ui.deptFilter));
            }
            const visibleDayIdxSet = new Set(visibleDays.map(v => v.dIdx));

            const q = String(ui.searchQuery || '').trim().toLowerCase();
            let filteredEmps = [];
            if (ds) {
                filteredEmps = ds.employees.map((emp, eIdx) => ({ emp, eIdx, stat: analysis.empStats[eIdx] })).filter(({ emp, eIdx, stat }) => {
                    if (ui.deptFilter !== 'all' && stat.deptKey !== ui.deptFilter) return false;
                    if (q) {
                        const hay = `${emp.name} ${emp.dept} ${emp.empNo}`.toLowerCase();
                        if (!hay.includes(q)) return false;
                    }
                    if (ui.hideOffInRange) {
                        let hasAnyPunchInScope = false;
                        for (let i = 0; i < visibleDays.length; i++) {
                            const cm = analysis.cellMeta[`${eIdx}_${visibleDays[i].dIdx}`];
                            if (cm && cm.punches && cm.punches.length > 0) {
                                hasAnyPunchInScope = true;
                                break;
                            }
                        }
                        if (!hasAnyPunchInScope) return false;
                    }
                    if (ui.statusFilter === 'abnormal' || ui.statusFilter === 'late' || ui.statusFilter === 'missing') {
                        let hasLateInScope = false;
                        let hasMissInScope = false;
                        for (let i = 0; i < visibleDays.length; i++) {
                            const cm = analysis.cellMeta[`${eIdx}_${visibleDays[i].dIdx}`];
                            if (!cm) continue;
                            if (cm.isLate && !cm.isMissing) hasLateInScope = true;
                            if (cm.isMissing) hasMissInScope = true;
                        }
                        if (ui.statusFilter === 'abnormal') return hasLateInScope || hasMissInScope;
                        if (ui.statusFilter === 'late') return hasLateInScope;
                        if (ui.statusFilter === 'missing') return hasMissInScope;
                    }
                    return true;
                });
            }

            // 統計數字（隨部門與目前日期區間動態變化）
            const scopedDaysWithData = visibleDays.map(v => v.st).filter(d => d && d.hasData);
            const scopedShortageDays = scopedDaysWithData.filter(d => isDeptShortOnDay(d, ui.deptFilter)).length;
            const scopedPerfectDays = scopedDaysWithData.length - scopedShortageDays;
            const scopedLateRecords = analysis.lateRecords.filter(r => visibleDayIdxSet.has(r.dIdx) && (ui.deptFilter === 'all' || r.deptKey === ui.deptFilter));
            const scopedMissingRecords = analysis.missingRecords.filter(r => visibleDayIdxSet.has(r.dIdx) && (ui.deptFilter === 'all' || r.deptKey === ui.deptFilter));

            // 選中日的缺人詳情卡 HTML
            let selectedDayDetailHtml = '';
            if (ds && ui.selectedDayIdx !== null && analysis.dayStats[ui.selectedDayIdx]) {
                const st = analysis.dayStats[ui.selectedDayIdx];
                const hdr = _attFormatDayHeader(st.day, st.dIdx);
                const deptsToShow = ui.deptFilter === 'all' ? ['clean', 'cs', 'security'] : [ui.deptFilter];

                const deptCardsHtml = deptsToShow.map(dk => {
                    const meta = ATT_DEPT_META[dk];
                    if (dk === 'clean') {
                        const c = st.clean;
                        return `
                            <div class="rounded-xl border ${c.ok ? 'border-emerald-200 bg-emerald-50/40' : 'border-rose-200 bg-rose-50/50'} p-2.5 space-y-1.5">
                                <div class="flex items-center justify-between gap-2">
                                    <span class="px-2 py-0.5 rounded-md text-[11px] font-black border ${meta.pillCls}">${meta.label}</span>
                                    <span class="text-[11px] font-black ${c.ok ? 'text-emerald-700' : 'text-rose-700'}">${c.ok ? '✅ 完美達標' : '❌ 缺人異常'}</span>
                                </div>
                                <div class="text-[11px] font-sans tabular-nums font-bold text-slate-700">
                                    A(06:30-22:00): <b>${c.a}</b>/6 · B(06:30-20:00): <b>${c.b}</b>/2 · C(08:00-19:00): <b>${c.c}</b>/2
                                </div>
                                ${c.shortages.length ? `<div class="flex flex-wrap gap-1 pt-0.5">${fmtShortagePills(c.shortages)}</div>` : ''}
                            </div>`;
                    }
                    if (dk === 'cs') {
                        const c = st.cs;
                        return `
                            <div class="rounded-xl border ${c.ok ? 'border-emerald-200 bg-emerald-50/40' : 'border-rose-200 bg-rose-50/50'} p-2.5 space-y-1.5">
                                <div class="flex items-center justify-between gap-2">
                                    <span class="px-2 py-0.5 rounded-md text-[11px] font-black border ${meta.pillCls}">${meta.label}</span>
                                    <span class="text-[11px] font-black ${c.ok ? 'text-emerald-700' : 'text-rose-700'}">${c.ok ? '✅ 完美達標' : '❌ 缺人異常'}</span>
                                </div>
                                <div class="text-[11px] font-sans tabular-nums font-bold text-slate-700">
                                    07:00-22:00: <b>${c.c2200}</b>/2 · 07:00-19:30: <b>${c.c1930}</b>/4 · 07:00-19:00: <b>${c.c1900}</b>/1
                                </div>
                                ${c.shortages.length ? `<div class="flex flex-wrap gap-1 pt-0.5">${fmtShortagePills(c.shortages)}</div>` : ''}
                            </div>`;
                    }
                    const s = st.security;
                    return `
                        <div class="rounded-xl border ${s.ok ? 'border-emerald-200 bg-emerald-50/40' : 'border-rose-200 bg-rose-50/50'} p-2.5 space-y-1.5">
                            <div class="flex items-center justify-between gap-2">
                                <span class="px-2 py-0.5 rounded-md text-[11px] font-black border ${meta.pillCls}">${meta.label}</span>
                                <span class="text-[11px] font-black ${s.ok ? 'text-emerald-700' : 'text-rose-700'}">
                                    ${s.ok ? (s.complemented ? '✅ 早到互補達標' : '✅ 完美達標') : '❌ 缺人異常'}
                                </span>
                            </div>
                            <div class="text-[11px] font-sans tabular-nums font-bold text-slate-700">
                                早班 07:00-19:00 核心最低 <b>${s.minCore}</b>/2 人
                                ${s.complemented ? `<span class="ml-1 text-emerald-700">（早到/延後互補 +${s.earlyCredit}分 抵銷 -${s.rawLackMins}分）</span>` : ''}
                            </div>
                            ${s.shortages.length ? `<div class="flex flex-wrap gap-1 pt-0.5">${fmtShortagePills(s.shortages)}</div>` : ''}
                        </div>`;
                }).join('');

                const dayLateFiltered = st.lateList.filter(r => ui.deptFilter === 'all' || r.deptKey === ui.deptFilter);
                const dayMissFiltered = st.missingList.filter(r => ui.deptFilter === 'all' || r.deptKey === ui.deptFilter);

                selectedDayDetailHtml = `
                    <div class="bg-white rounded-2xl border-2 border-indigo-200 shadow-sm p-3 space-y-2.5">
                        <div class="flex items-center justify-between gap-2">
                            <div class="flex items-center gap-2">
                                <span class="px-2.5 py-0.5 rounded-lg bg-indigo-600 text-white text-xs font-sans tabular-nums font-black">${window.esc(st.day.date || `${hdr.dayNum}日`)} 週${window.esc(hdr.sub)}</span>
                                <span class="text-xs font-black text-slate-700">當日各時段人數與異常明細</span>
                            </div>
                            <button type="button" onclick="window.attSelectDay(${st.dIdx})" class="text-[11px] font-bold text-slate-500 hover:text-slate-800 px-2 py-0.5 rounded-lg hover:bg-slate-100">收起 ✕</button>
                        </div>
                        <div class="grid grid-cols-1 md:grid-cols-3 gap-2">
                            ${deptCardsHtml}
                        </div>
                        ${(dayLateFiltered.length || dayMissFiltered.length) ? `
                        <div class="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
                            ${dayLateFiltered.map(r => `
                                <button type="button" onclick="window.openAttendanceCellEditor(${r.eIdx}, ${r.dIdx})" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-[11px] font-bold text-rose-800 transition-colors">
                                    <span>🔴 ${window.esc(r.emp.name)}</span>
                                    <span class="font-sans tabular-nums text-rose-600">${r.actualStr} (遲${r.lateMins}分)</span>
                                </button>`).join('')}
                            ${dayMissFiltered.map(r => `
                                <button type="button" onclick="window.openAttendanceCellEditor(${r.eIdx}, ${r.dIdx})" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-[11px] font-bold text-amber-900 transition-colors">
                                    <span>🟠 ${window.esc(r.emp.name)}</span>
                                    <span class="font-sans tabular-nums text-amber-700">漏打卡 (${r.punches.map(m => _attMinsToHHMM(m)).join('/')})</span>
                                </button>`).join('')}
                        </div>` : `<div class="text-[11px] font-bold text-emerald-700 pt-1 border-t border-slate-100">✨ 當日無遲到、無漏打卡紀錄</div>`}
                    </div>`;
            }

            // 空白引導畫面 vs 精簡單頁內容（保留篩選與標記開關 + 滿版互動出勤表格）
            const mainBodyHtml = !ds ? `
                <div class="flex-1 flex flex-col items-center justify-center p-6 text-center">
                    <div class="max-w-md w-full bg-white rounded-3xl border border-[#e0d9cc] shadow-sm p-8 space-y-4">
                        <div class="w-16 h-16 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center mx-auto">
                            <i data-lucide="calendar-check-2" class="w-8 h-8"></i>
                        </div>
                        <div class="space-y-1">
                            <h3 class="text-base font-black text-slate-800">尚未匯入打卡時間表</h3>
                            <p class="text-xs font-bold text-slate-500 leading-relaxed">
                                直接匯入考勤機導出的 <span class="text-indigo-600">.xlsm / .xlsx / .csv</span> 檔案，<br>
                                系統會自動過濾無打卡人員、精準計算每日缺人時段、遲到與漏打卡，<br>
                                並同步至雲端讓所有手機一起檢視。
                            </p>
                        </div>
                        <label class="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-black shadow-md cursor-pointer active:scale-95 transition-all">
                            <i data-lucide="upload" class="w-4 h-4"></i>
                            <span>立即匯入打卡時間表</span>
                            <input type="file" accept=".xlsm,.xlsx,.xls,.csv" class="hidden" onchange="window.handleAttendanceImportFile(this)">
                        </label>
                    </div>
                </div>
            ` : `
                <div id="attMainScrollArea" class="flex-1 min-h-0 flex flex-col p-1.5 sm:p-3.5 gap-1.5 sm:gap-2.5 overflow-hidden">
                    <!-- 0. 手機版單行快捷列（預設收合大型篩選區，把最大螢幕空間留給表格，並支援即時縮放） -->
                    <div class="sm:hidden bg-white rounded-xl border border-[#e5dfd3] shadow-2xs px-2 py-1.5 flex items-center justify-between gap-1.5 shrink-0">
                        <div class="flex items-center gap-1 overflow-x-auto scrollbar-hide min-w-0 flex-1">
                            ${[
                                { k: 'all', label: '全部' },
                                { k: 'clean', label: '清潔' },
                                { k: 'cs', label: '客服' },
                                { k: 'security', label: '保安' }
                            ].map(item => `
                                <button type="button" onclick="window.attSetFilter('deptFilter', '${item.k}')"
                                    class="px-2 py-1 rounded-lg text-[11px] font-black shrink-0 transition-all ${ui.deptFilter === item.k ? 'bg-slate-800 text-white shadow-2xs' : 'bg-[#f4f1ea] text-slate-700'}">
                                    ${item.label}
                                </button>
                            `).join('')}
                            <button type="button" onclick="window.attToggleMobileFilters()"
                                class="px-2 py-1 rounded-lg text-[11px] font-black shrink-0 border transition-all ${ui.mobileFiltersOpen ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-indigo-50 text-indigo-700 border-indigo-200'}">
                                ${ui.mobileFiltersOpen ? '收合篩選' : '篩選/搜尋'}
                            </button>
                        </div>
                        <div class="flex items-center gap-0.5 bg-[#f4f1ea] rounded-lg px-1 py-0.5 border border-[#e0d9cc] shrink-0">
                            <button type="button" onclick="window.attAdjustMobileZoom(-0.1)" class="w-5 h-5 rounded bg-white text-slate-700 font-black text-xs flex items-center justify-center active:scale-90">－</button>
                            <span id="attMobileZoomLabel" onclick="window.attAdjustMobileZoom(0, 0.85)" title="點擊重設縮放" class="text-[10px] font-mono font-black text-slate-700 w-8 text-center">${Math.round((ui.mobileZoom || 0.85) * 100)}%</span>
                            <button type="button" onclick="window.attAdjustMobileZoom(0.1)" class="w-5 h-5 rounded bg-white text-slate-700 font-black text-xs flex items-center justify-center active:scale-90">＋</button>
                        </div>
                    </div>

                    <!-- 1. 篩選列 + 異常標記開關（桌機常駐顯示，手機可折疊） -->
                    <div class="${ui.mobileFiltersOpen ? 'block' : 'hidden'} sm:block bg-white rounded-2xl border border-[#e5dfd3] shadow-2xs p-2.5 space-y-2 shrink-0 max-h-[42dvh] sm:max-h-none overflow-y-auto sm:overflow-visible">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <!-- 部門篩選 -->
                            <div class="flex items-center gap-1 flex-wrap">
                                ${[
                                    { k: 'all', label: `全部 (${ds.employees.length})` },
                                    { k: 'clean', label: '清潔人員' },
                                    { k: 'cs', label: '客服人員' },
                                    { k: 'security', label: '保安人員' }
                                ].map(item => `
                                    <button type="button" onclick="window.attSetFilter('deptFilter', '${item.k}')"
                                        class="px-2.5 py-1 rounded-xl text-[11px] font-black transition-all ${ui.deptFilter === item.k ? 'bg-slate-800 text-white shadow-xs' : 'bg-[#f4f1ea] hover:bg-slate-200/70 text-slate-700'}">
                                        ${item.label}
                                    </button>
                                `).join('')}
                            </div>

                            <!-- 搜尋框 -->
                            <div class="relative flex-1 min-w-[160px] max-w-[260px]">
                                <i data-lucide="search" class="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"></i>
                                <input id="attSearchInput" type="text" value="${window.escAttr(ui.searchQuery)}" placeholder="搜尋姓名或員工編號..."
                                    oncompositionstart="window._attSearchComposing=true;"
                                    oncompositionend="window._attSearchComposing=false; window._attUI.searchQuery=this.value; _attSaveUiPrefs(); window.renderAttendanceModal();"
                                    oninput="window._attUI.searchQuery=this.value; _attSaveUiPrefs(); if(window._attSearchComposing) return; clearTimeout(window._attSearchT); window._attSearchT=setTimeout(()=>window.renderAttendanceModal(),180);"
                                    class="w-full pl-8 pr-7 py-1 rounded-xl bg-[#f8f6f0] border border-[#e0d9cc] text-xs font-bold text-slate-700 focus:outline-none focus:border-indigo-400">
                                ${ui.searchQuery ? `<button type="button" onclick="window.attSetFilter('searchQuery', '')" class="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs font-black">✕</button>` : ''}
                            </div>
                        </div>

                        <!-- 標記開關列 + 快速篩選 + 規則調整 -->
                        <div class="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
                            <div class="flex items-center gap-1.5 flex-wrap">
                                <span class="text-[10.5px] font-black text-slate-400 mr-0.5">標記開關：</span>
                                <button type="button" onclick="window.attToggleFlag('markLate')"
                                    class="px-2 py-0.5 rounded-lg text-[11px] font-black border transition-all flex items-center gap-1 ${ui.markLate ? 'bg-rose-500 text-white border-rose-500 shadow-2xs' : 'bg-white text-slate-500 border-slate-200'}">
                                    <span>${ui.markLate ? '●' : '○'}</span> 遲到 (${scopedLateRecords.length})
                                </button>
                                <button type="button" onclick="window.attToggleFlag('markMissing')"
                                    class="px-2 py-0.5 rounded-lg text-[11px] font-black border transition-all flex items-center gap-1 ${ui.markMissing ? 'bg-amber-500 text-white border-amber-500 shadow-2xs' : 'bg-white text-slate-500 border-slate-200'}">
                                    <span>${ui.markMissing ? '●' : '○'}</span> 漏打卡 (${scopedMissingRecords.length})
                                </button>
                                <button type="button" onclick="window.attToggleFlag('markShortage')"
                                    class="px-2 py-0.5 rounded-lg text-[11px] font-black border transition-all flex items-center gap-1 ${ui.markShortage ? 'bg-purple-600 text-white border-purple-600 shadow-2xs' : 'bg-white text-slate-500 border-slate-200'}">
                                    <span>${ui.markShortage ? '●' : '○'}</span> 缺人 (${scopedShortageDays}日)
                                </button>

                                <span class="text-slate-200">|</span>
                                ${[
                                    { k: 'all', label: '全部' },
                                    { k: 'abnormal', label: '異常人員' },
                                    { k: 'late', label: '只看遲到' },
                                    { k: 'missing', label: '只看漏卡' },
                                    { k: 'shortage_days', label: '只看缺人日' }
                                ].map(f => `
                                    <button type="button" onclick="window.attSetFilter('statusFilter', '${ui.statusFilter === f.k && f.k !== 'all' ? 'all' : f.k}')"
                                        class="px-2 py-0.5 rounded-lg text-[11px] font-black border transition-all ${ui.statusFilter === f.k ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-indigo-50/60 text-indigo-700 border-indigo-200 hover:bg-indigo-100'}">
                                        ${f.label}
                                    </button>
                                `).join('')}
                                <button type="button" onclick="window.attToggleFlag('hideOffInRange')"
                                    class="px-2 py-0.5 rounded-lg text-[11px] font-black border transition-all ${ui.hideOffInRange ? 'bg-slate-800 text-white border-slate-800 shadow-2xs' : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'}"
                                    title="隱藏目前日期範圍內沒有任何打卡紀錄的人員">
                                    ${ui.hideOffInRange ? '✓ ' : ''}隱藏未上班
                                </button>
                            </div>

                            <div class="flex items-center gap-2 flex-wrap text-[11px]">
                                <label class="inline-flex items-center gap-1 font-bold text-slate-600">
                                    <span>日期：</span>
                                    <select onchange="window.attSetFilter('dayFrom', this.value === '' ? null : Number(this.value))" class="rounded-lg border border-slate-300 bg-white px-1 py-0.5 text-[11px] font-sans tabular-nums font-black text-slate-800">
                                        <option value="">起</option>
                                        ${ds.days.map((d, i) => {
                                            const dn = Number(d?.dayNum || (i + 1));
                                            return `<option value="${dn}" ${ui.dayFrom === dn ? 'selected' : ''}>${dn}號</option>`;
                                        }).join('')}
                                    </select>
                                    <span>～</span>
                                    <select onchange="window.attSetFilter('dayTo', this.value === '' ? null : Number(this.value))" class="rounded-lg border border-slate-300 bg-white px-1 py-0.5 text-[11px] font-sans tabular-nums font-black text-slate-800">
                                        <option value="">迄</option>
                                        ${ds.days.map((d, i) => {
                                            const dn = Number(d?.dayNum || (i + 1));
                                            return `<option value="${dn}" ${ui.dayTo === dn ? 'selected' : ''}>${dn}號</option>`;
                                        }).join('')}
                                    </select>
                                    ${(ui.dayFrom !== null || ui.dayTo !== null) ? `<button type="button" onclick="window._attUI.dayFrom=null;window._attUI.dayTo=null;window.renderAttendanceModal();" class="text-[10px] font-black text-rose-600 hover:underline">全部</button>` : ''}
                                </label>
                                <label class="inline-flex items-center gap-1 font-bold text-slate-600" title="拉動調整上下列高">
                                    <span>上下</span>
                                    <input type="range" min="0" max="10" step="1" value="${ui.rowPy}" oninput="window.attUpdateLayoutVar('rowPy', this.value)" class="w-14 accent-indigo-600 cursor-pointer">
                                    <span id="attSliderVal_rowPy" class="font-sans tabular-nums text-[10px] text-slate-500 w-3">${ui.rowPy}</span>
                                </label>
                                <label class="inline-flex items-center gap-1 font-bold text-slate-600" title="拉動調整左右欄寬">
                                    <span>左右</span>
                                    <input type="range" min="32" max="120" step="2" value="${ui.colW}" oninput="window.attUpdateLayoutVar('colW', this.value)" class="w-14 accent-indigo-600 cursor-pointer">
                                    <span id="attSliderVal_colW" class="font-sans tabular-nums text-[10px] text-slate-500 w-5">${ui.colW}</span>
                                </label>
                                <label class="inline-flex items-center gap-1 font-bold text-slate-600" title="拉動調整表格字號">
                                    <span>字號</span>
                                    <input type="range" min="8.5" max="14" step="0.5" value="${ui.fontSize}" oninput="window.attUpdateLayoutVar('fontSize', this.value)" class="w-14 accent-indigo-600 cursor-pointer">
                                    <span id="attSliderVal_fontSize" class="font-sans tabular-nums text-[10px] text-slate-500 w-6">${ui.fontSize}</span>
                                </label>
                                <label class="inline-flex items-center gap-1 font-bold text-slate-600">
                                    <span>遲到範圍：1～</span>
                                    <select onchange="window.attSetFilter('lateMaxMins', Number(this.value))" class="rounded-lg border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] font-sans tabular-nums font-black text-slate-800">
                                        ${[10, 15, 30, 60].map(v => `<option value="${v}" ${ui.lateMaxMins === v ? 'selected' : ''}>${v}分</option>`).join('')}
                                    </select>
                                </label>
                                <button type="button" onclick="window.attToggleFlag('needSecurityNight')"
                                    class="px-2 py-0.5 rounded-lg text-[10.5px] font-bold border transition-colors ${ui.needSecurityNight ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'}"
                                    title="保安早班自動啟用早到互補早收；點此可額外檢查 19:00-07:00 夜班">
                                    保安夜班：${ui.needSecurityNight ? '開' : '關'}
                                </button>
                            </div>
                        </div>
                    </div>

                    <!-- 2. 全月出勤主表格（滿版顯示，點擊任意格手動修改） -->
                    <div class="flex-1 min-h-0 bg-white rounded-2xl border border-[#e0d9cc] shadow-xs flex flex-col overflow-hidden">
                        <div class="px-2.5 sm:px-3.5 py-1.5 sm:py-2 bg-[#f8f6f0] border-b border-[#e5dfd3] flex items-center justify-between gap-2 shrink-0">
                            <span class="text-[11px] sm:text-xs font-black text-slate-800 truncate">出勤總表（${filteredEmps.length} 人<span class="hidden sm:inline"> · 點擊姓名／編號／日期格皆可直接修改</span>）</span>
                            <div class="flex items-center gap-1 sm:gap-1.5 shrink-0">
                                <button type="button" onclick="window.attUndo()" ${(window._attUndoStack || []).length ? '' : 'disabled'}
                                    class="px-1.5 sm:px-2 py-1 rounded-lg border text-[10.5px] sm:text-[11px] font-black transition-all ${(window._attUndoStack || []).length ? 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300 active:scale-95' : 'bg-slate-100 text-slate-300 border-slate-200 cursor-not-allowed'}"
                                    title="復原上一步修改">↶<span class="hidden sm:inline"> 復原</span>${(window._attUndoStack || []).length ? ` (${window._attUndoStack.length})` : ''}</button>
                                <button type="button" onclick="window.attRedo()" ${(window._attRedoStack || []).length ? '' : 'disabled'}
                                    class="px-1.5 sm:px-2 py-1 rounded-lg border text-[10.5px] sm:text-[11px] font-black transition-all ${(window._attRedoStack || []).length ? 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300 active:scale-95' : 'bg-slate-100 text-slate-300 border-slate-200 cursor-not-allowed'}"
                                    title="重做下一步修改">↷<span class="hidden sm:inline"> 重做</span></button>
                                <button type="button" onclick="window.openAttendanceAddEmployeeModal()" class="px-2 sm:px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10.5px] sm:text-[11px] font-black flex items-center gap-1 shadow-2xs active:scale-95 transition-all">
                                    <span>＋<span class="hidden sm:inline"> 新增人員</span><span class="sm:hidden">人員</span></span>
                                </button>
                                ${ui.statusFilter !== 'all' ? `<button type="button" onclick="window.attSetFilter('statusFilter', 'all')" class="text-[10.5px] font-black text-indigo-600 hover:underline">重置</button>` : ''}
                            </div>
                        </div>
                        <div id="attTableScrollWrap" class="flex-1 min-h-0 overflow-auto" style="--att-py:${ui.rowPy}px; --att-col-w:${ui.colW}px; --att-fs:${ui.fontSize}px; --att-m-zoom:${ui.mobileZoom || 0.85}; -webkit-overflow-scrolling: touch;">
                            <style>
                                #attTableScrollWrap td.att-data-cell { padding-top: var(--att-py); padding-bottom: var(--att-py); font-size: var(--att-fs); line-height: 1.15; min-width: var(--att-col-w); width: var(--att-col-w); }
                                #attTableScrollWrap th.att-day-th { min-width: var(--att-col-w); width: var(--att-col-w); font-size: var(--att-fs); }
                                #attTableScrollWrap td.att-meta-cell { padding-top: var(--att-py); padding-bottom: var(--att-py); font-size: var(--att-fs); }
                                #attTableScrollWrap tfoot td.att-foot-cell { min-width: var(--att-col-w); width: var(--att-col-w); font-size: calc(var(--att-fs) - 0.5px); }
                                @media (max-width: 639px) {
                                    #attTableScrollWrap td.att-data-cell,
                                    #attTableScrollWrap th.att-day-th,
                                    #attTableScrollWrap tfoot td.att-foot-cell {
                                        min-width: calc(56px * var(--att-m-zoom));
                                        width: calc(56px * var(--att-m-zoom));
                                        font-size: calc(10.5px * var(--att-m-zoom));
                                        padding-top: calc(4px * var(--att-m-zoom));
                                        padding-bottom: calc(4px * var(--att-m-zoom));
                                    }
                                    #attTableScrollWrap th.att-name-th,
                                    #attTableScrollWrap td.att-name-td {
                                        left: 0 !important;
                                        min-width: calc(94px * var(--att-m-zoom));
                                        max-width: calc(106px * var(--att-m-zoom));
                                        width: calc(98px * var(--att-m-zoom));
                                        font-size: calc(10.5px * var(--att-m-zoom));
                                    }
                                    #attTableScrollWrap .att-foot-label-td {
                                        min-width: calc(94px * var(--att-m-zoom));
                                        max-width: calc(106px * var(--att-m-zoom));
                                        font-size: calc(10px * var(--att-m-zoom));
                                    }
                                }
                            </style>
                            <table class="w-max border-collapse text-[11px]">
                                <thead class="sticky top-0 z-30">
                                    <tr class="bg-[#efeae0] text-slate-700 border-b border-[#d9d1c3]">
                                        <th class="hidden sm:table-cell sticky left-0 z-40 bg-[#efeae0] py-1 px-1 text-center font-black border-r border-[#d9d1c3] w-[36px] min-w-[36px] max-w-[36px]">序號</th>
                                        <th class="att-name-th sticky left-0 sm:left-[36px] z-40 bg-[#efeae0] py-1 px-1.5 sm:px-2 text-left font-black border-r border-[#d9d1c3] min-w-[92px] sm:min-w-[128px] max-w-[168px]">姓名</th>
                                        <th class="hidden sm:table-cell py-1 px-1.5 text-center font-black border-r border-[#d9d1c3] whitespace-nowrap min-w-[66px]">部門名稱</th>
                                        <th class="hidden sm:table-cell py-1 px-1.5 text-center font-black border-r border-[#d9d1c3] whitespace-nowrap min-w-[64px]">員工編號</th>
                                        ${visibleDays.map(({ d, dIdx, st }) => {
                                            const hdr = _attFormatDayHeader(d, dIdx);
                                            const isShort = isDeptShortOnDay(st, ui.deptFilter);
                                            const isSel = ui.selectedDayIdx === dIdx;
                                            return `
                                            <th onclick="window.attSelectDay(${dIdx})" title="點擊標示當日"
                                                class="att-day-th group relative py-1 px-0.5 text-center font-sans tabular-nums font-black border-r border-[#d9d1c3] cursor-pointer transition-colors ${isSel ? 'bg-indigo-600 text-white' : (isShort && ui.markShortage ? 'bg-purple-100/90 text-purple-900 hover:bg-purple-200/80' : (hdr.isWeekend ? 'bg-amber-50/90 text-amber-900 hover:bg-amber-100' : 'hover:bg-slate-200/60'))}">
                                                <button type="button" onclick="window.attClearSingleDay(${dIdx}, event)" title="取消 ${hdr.short} 當日打卡數據"
                                                    class="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-rose-500/90 hover:bg-rose-600 text-white text-[9px] leading-none flex items-center justify-center transition-opacity">×</button>
                                                <div class="leading-tight">${hdr.short}</div>
                                                <div class="text-[9px] font-bold opacity-80 leading-tight">${hdr.sub}</div>
                                            </th>`;
                                        }).join('')}
                                    </tr>
                                </thead>
                                <tbody class="divide-y divide-slate-200/80">
                                    ${filteredEmps.length ? filteredEmps.map(({ emp, eIdx, stat }, rowIdx) => {
                                        const meta = ATT_DEPT_META[stat.deptKey] || { short: emp.dept, pillCls: 'bg-slate-100 text-slate-700 border-slate-200' };
                                        return `
                                        <tr class="hover:bg-[#faf7f0] transition-colors">
                                            <td class="hidden sm:table-cell att-meta-cell sticky left-0 z-20 bg-[#f8f6f0] px-1 text-center font-sans tabular-nums font-bold text-slate-500 border-r border-slate-200 w-[36px] min-w-[36px] max-w-[36px]">${rowIdx + 1}</td>
                                            <td onclick="window.startAttendanceInlineMetaEdit(this, ${eIdx}, 'name')" title="點擊直接修改姓名"
                                                class="att-meta-cell att-name-td group sticky left-0 sm:left-[36px] z-20 bg-white hover:bg-indigo-50/60 px-1.5 sm:px-2 border-r border-slate-200 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)] cursor-pointer">
                                                <div class="flex items-center justify-between gap-1">
                                                    <div class="min-w-0">
                                                        <div class="font-black text-slate-800 leading-tight truncate max-w-[86px] sm:max-w-[144px]" title="${window.escAttr(emp.name)}">${window.esc(emp.name)}</div>
                                                        <div class="sm:hidden flex items-center gap-1 mt-0.5 text-[8.5px] font-bold text-slate-500 leading-none truncate">
                                                            <span class="px-1 py-[1px] rounded border ${meta.pillCls}">${window.esc(meta.short || emp.dept)}</span>
                                                            ${emp.empNo ? `<span class="font-mono">${window.esc(emp.empNo)}</span>` : ''}
                                                        </div>
                                                    </div>
                                                    <button type="button" onclick="window.attDeleteEmployee(${eIdx}, event)" title="刪除此人員"
                                                        class="opacity-0 group-hover:opacity-100 focus:opacity-100 shrink-0 w-4 h-4 rounded-full bg-rose-100 hover:bg-rose-500 text-rose-600 hover:text-white text-[10px] font-black leading-none flex items-center justify-center transition-all">×</button>
                                                </div>
                                            </td>
                                            <td class="hidden sm:table-cell att-meta-cell px-1 text-center border-r border-slate-200 whitespace-nowrap">
                                                <span class="px-1 py-0 rounded-md border font-black ${meta.pillCls}">${window.esc(emp.dept)}</span>
                                            </td>
                                            <td onclick="window.startAttendanceInlineMetaEdit(this, ${eIdx}, 'empNo')" title="點擊直接修改員工編號"
                                                class="hidden sm:table-cell att-meta-cell px-1 text-center font-sans tabular-nums font-bold text-slate-600 hover:bg-indigo-50/60 border-r border-slate-200 whitespace-nowrap cursor-pointer">${window.esc(emp.empNo || '-')}</td>
                                            ${visibleDays.map(({ dIdx }) => {
                                                const cm = analysis.cellMeta[`${eIdx}_${dIdx}`] || { punches: [], rawText: '', isMissing: false, isLate: false, lateItems: [] };
                                                const showMissCls = ui.markMissing && cm.isMissing;
                                                const showLateCls = ui.markLate && cm.isLate;
                                                let tdCls = 'bg-white text-slate-700 hover:bg-indigo-50/70';
                                                if (showMissCls) tdCls = 'bg-amber-100/95 text-amber-950 hover:bg-amber-200/80 ring-1 ring-inset ring-amber-300';
                                                else if (showLateCls) tdCls = 'bg-rose-100/90 text-rose-900 hover:bg-rose-200/80 ring-1 ring-inset ring-rose-300';

                                                const linesHtml = cm.punches.length
                                                    ? cm.punches.map(m => `<div>${_attMinsToHHMM(m, true)}</div>`).join('')
                                                    : '<span class="text-slate-300">-</span>';

                                                const badgeHtml = showMissCls
                                                    ? '<div class="text-[8.5px] font-black text-amber-800 leading-none mt-0.5">漏卡</div>'
                                                    : (showLateCls
                                                        ? `<div class="text-[8.5px] font-black text-rose-700 leading-none mt-0.5">遲${cm.lateItems[0].lateMins}分</div>`
                                                        : '');

                                                return `
                                                <td onclick="window.startAttendanceInlineEdit(this, ${eIdx}, ${dIdx})"
                                                    oncontextmenu="event.preventDefault(); window.openAttendanceCellEditor(${eIdx}, ${dIdx});"
                                                    title="左鍵直接修改打卡時間；右鍵或點下方按鈕可手動標記遲到／備註"
                                                    class="att-data-cell px-0.5 text-center font-sans tabular-nums font-bold border-r border-slate-200/80 cursor-pointer transition-colors align-middle ${tdCls}">
                                                    ${linesHtml}${badgeHtml}
                                                </td>`;
                                            }).join('')}
                                        </tr>`;
                                    }).join('') : `
                                        <tr><td colspan="${visibleDays.length + 4}" class="py-10 text-center text-xs font-bold text-slate-400">沒有符合目前篩選條件的人員</td></tr>
                                    `}
                                </tbody>
                                <tfoot class="sticky bottom-0 z-30 bg-[#f4f1ea] border-t-2 border-[#cfc6b4] shadow-[0_-3px_10px_-2px_rgba(0,0,0,0.12)]">
                                    ${(ui.deptFilter === 'all' ? ['clean', 'cs', 'security'] : [ui.deptFilter]).map(dk => {
                                        const meta = ATT_DEPT_META[dk];
                                        return `
                                        <tr class="border-b border-[#d6cfc0]">
                                            <td colspan="4" class="hidden sm:table-cell sticky left-0 z-40 bg-[#f4f1ea] py-1.5 px-2.5 font-black text-[10.5px] text-slate-700 border-r border-[#cfc6b4] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">
                                                <div class="flex items-center gap-1.5">
                                                    <span class="px-1.5 py-0.5 rounded border ${meta.pillCls}">${meta.label}</span>
                                                </div>
                                            </td>
                                            <td class="sm:hidden att-foot-label-td sticky left-0 z-40 bg-[#f4f1ea] py-1 px-1.5 font-black text-[10px] text-slate-700 border-r border-[#cfc6b4] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">
                                                <span class="px-1 py-0.5 rounded border ${meta.pillCls}">${meta.short || meta.label}</span>
                                            </td>
                                            ${visibleDays.map(({ dIdx, st }) => {
                                                if (!st.hasData) return `<td class="py-1 px-1 text-center text-slate-300 bg-[#f8f6f0] border-r border-[#e0d9cc] text-[10px]">-</td>`;
                                                const obj = st[dk];
                                                const ok = obj.ok;
                                                const cellBg = (!ok && ui.markShortage)
                                                    ? 'bg-rose-100/95 text-rose-900 hover:bg-rose-200/90'
                                                    : 'bg-emerald-50/95 text-emerald-900 hover:bg-emerald-100/90';

                                                let detailHtml = '';
                                                if (dk === 'clean') {
                                                    detailHtml = `
                                                        <div class="font-black text-[10px] leading-snug ${ok ? 'text-emerald-700' : 'text-rose-700'}">${ok ? '✅完美達標' : '❌有人缺席'}</div>
                                                        <div class="text-[9.5px] leading-snug ${obj.a < 6 ? 'text-rose-700 font-black' : 'text-slate-700'}">A時段人數：${obj.a}</div>
                                                        <div class="text-[9.5px] leading-snug ${obj.b < 2 ? 'text-rose-700 font-black' : 'text-slate-700'}">B時段人數：${obj.b}</div>
                                                        <div class="text-[9.5px] leading-snug ${obj.c < 2 ? 'text-rose-700 font-black' : 'text-slate-700'}">C時段人數：${obj.c}</div>`;
                                                } else if (dk === 'cs') {
                                                    detailHtml = `
                                                        <div class="font-black text-[10px] leading-snug ${ok ? 'text-emerald-700' : 'text-rose-700'}">${ok ? '✅完美達標' : '❌有人缺席'}</div>
                                                        <div class="text-[9.5px] leading-snug ${obj.c2200 < 2 ? 'text-rose-700 font-black' : 'text-slate-700'}">07:00-22:00：${obj.c2200}人</div>
                                                        <div class="text-[9.5px] leading-snug ${obj.c1930 < 4 ? 'text-rose-700 font-black' : 'text-slate-700'}">07:00-19:30：${obj.c1930}人</div>
                                                        <div class="text-[9.5px] leading-snug ${obj.c1900 < 1 ? 'text-rose-700 font-black' : 'text-slate-700'}">07:00-19:00：${obj.c1900}人</div>`;
                                                } else {
                                                    detailHtml = `
                                                        <div class="font-black text-[10px] leading-snug ${ok ? 'text-emerald-700' : 'text-rose-700'}">${ok ? (obj.complemented ? '✅互補達標' : '✅完美達標') : '❌保安缺席'}</div>
                                                        <div class="text-[9.5px] leading-snug ${!ok ? 'text-rose-700 font-black' : 'text-slate-700'}">${ok ? `07:00-19:00：${obj.minCore}人` : `07:00-19:00：少${Math.max(0, 2 - obj.minCore)}人`}</div>`;
                                                }

                                                const shortageLinesHtml = (!ok && obj.shortages && obj.shortages.length)
                                                    ? `<div class="mt-0.5 pt-0.5 border-t border-rose-300/80 space-y-[1px]">${obj.shortages.map(s => `<div class="text-[8.5px] leading-tight font-black text-rose-700">${_attMinsToHHMM(s.start)}-${_attMinsToHHMM(s.end)} 少${s.lack}人</div>`).join('')}</div>`
                                                    : '';

                                                return `
                                                <td onclick="window.attSelectDay(${dIdx})" title="點擊標示當日"
                                                    class="att-foot-cell py-1 px-0.5 text-center font-sans tabular-nums border-r border-[#d6cfc0] cursor-pointer transition-colors align-top whitespace-nowrap ${cellBg}">
                                                    ${detailHtml}${shortageLinesHtml}
                                                </td>`;
                                            }).join('')}
                                        </tr>`;
                                    }).join('')}
                                </tfoot>
                            </table>
                        </div>
                    </div>
                </div>
            `;

            modal.innerHTML = `
                <div class="px-3 sm:px-5 py-2.5 bg-[#fdfbf7] border-b border-[#e0d9cc] shadow-2xs flex flex-wrap items-center justify-between gap-2 shrink-0">
                    <div class="flex items-center gap-2.5 min-w-0">
                        <div class="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center shadow-xs shrink-0">
                            <i data-lucide="calendar-check-2" class="w-4 h-4"></i>
                        </div>
                        <div class="min-w-0">
                            <div class="flex items-center gap-2">
                                <h2 class="text-sm sm:text-base font-black text-slate-800 tracking-wide truncate">打卡出勤計算</h2>
                            </div>
                            ${ds ? `<div class="text-[10px] font-bold text-slate-400 truncate">${window.esc(ds.fileName || activeMK)} · 共 ${ds.employees.length} 位有打卡人員</div>` : ''}
                        </div>
                    </div>

                    <div class="flex items-center gap-1.5 flex-wrap justify-end ml-auto">
                        ${monthKeys.length ? `
                        <select onchange="window.attSelectMonth(this.value)" class="rounded-xl border border-[#d6cfc0] bg-white px-2.5 py-1.5 text-xs font-sans tabular-nums font-black text-slate-800 focus:outline-none focus:border-indigo-400">
                            ${monthKeys.map(mk => `<option value="${window.escAttr(mk)}" ${mk === activeMK ? 'selected' : ''}>${window.esc(mk)}</option>`).join('')}
                        </select>
                        <button type="button" onclick="window.attDeleteCurrentMonth()" title="刪除此月份資料" class="p-1.5 rounded-xl bg-white hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-[#e0d9cc] transition-colors">
                            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                        </button>` : ''}

                        <label class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95 transition-all">
                            <i data-lucide="upload" class="w-3.5 h-3.5"></i>
                            <span>匯入打卡表</span>
                            <input type="file" accept=".xlsm,.xlsx,.xls,.csv" class="hidden" onchange="window.handleAttendanceImportFile(this)">
                        </label>

                        ${ds ? `
                        <div id="attExportMenuWrap" class="relative">
                            <button type="button" onclick="window.toggleAttendanceExportMenu(event)" class="px-2.5 sm:px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1 shadow-xs active:scale-95 transition-all">
                                <i data-lucide="download" class="w-3.5 h-3.5"></i>
                                <span>導出</span>
                                <i data-lucide="chevron-down" class="w-3 h-3 opacity-85"></i>
                            </button>
                            <div id="attExportDropdown" class="hidden absolute right-0 mt-1.5 w-44 bg-white rounded-2xl shadow-xl border border-slate-200 p-1.5 z-[10090] space-y-1">
                                <button type="button" onclick="document.getElementById('attExportDropdown')?.classList.add('hidden'); window.exportAttendanceLateExcel();" class="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs font-black text-rose-700 hover:bg-rose-50 transition-colors">
                                    <i data-lucide="clock-alert" class="w-3.5 h-3.5 text-rose-500 shrink-0"></i>
                                    <div>
                                        <div>導出遲到</div>
                                        <div class="text-[9.5px] font-bold text-slate-400">異常情況記錄表</div>
                                    </div>
                                </button>
                                <button type="button" onclick="document.getElementById('attExportDropdown')?.classList.add('hidden'); window.exportAttendancePunchSheetExcel();" class="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs font-black text-emerald-700 hover:bg-emerald-50 transition-colors">
                                    <i data-lucide="file-spreadsheet" class="w-3.5 h-3.5 text-emerald-600 shrink-0"></i>
                                    <div>
                                        <div>導出打卡表 (.xlsm)</div>
                                        <div class="text-[9.5px] font-bold text-slate-400">原版格式（含巨集與公式）</div>
                                    </div>
                                </button>
                            </div>
                        </div>` : ''}

                        <button type="button" onclick="window.closeAttendanceModal()" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-black active:scale-95 transition-all">關閉</button>
                    </div>
                </div>
                ${mainBodyHtml}
            `;

            const nextScrollEl = document.getElementById('attMainScrollArea');
            if (nextScrollEl && prevScrollTop > 0) nextScrollEl.scrollTop = prevScrollTop;
            const nextTableEl = document.getElementById('attTableScrollWrap');
            if (nextTableEl) {
                if (prevTableLeft > 0) nextTableEl.scrollLeft = prevTableLeft;
                // 手機雙指捏合平滑縮放（與排班表一致）
                if (!nextTableEl._attPinchBound) {
                    nextTableEl._attPinchBound = true;
                    let pinchStartDist = 0;
                    let pinchStartZoom = 0.85;
                    let pinchRaf = 0;
                    let pendingZoom = 0.85;
                    const getDist = (t1, t2) => Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
                    nextTableEl.addEventListener('touchstart', (e) => {
                        if (window.innerWidth >= 640) return;
                        if (e.touches && e.touches.length === 2) {
                            pinchStartDist = Math.max(10, getDist(e.touches[0], e.touches[1]));
                            pinchStartZoom = Number(window._attUI.mobileZoom) || 0.85;
                        }
                    }, { passive: true });
                    nextTableEl.addEventListener('touchmove', (e) => {
                        if (window.innerWidth >= 640 || !pinchStartDist || !e.touches || e.touches.length !== 2) return;
                        if (e.cancelable) e.preventDefault();
                        const ratio = getDist(e.touches[0], e.touches[1]) / pinchStartDist;
                        pendingZoom = Math.max(0.65, Math.min(1.45, Math.round(pinchStartZoom * ratio * 20) / 20));
                        if (!pinchRaf) {
                            pinchRaf = requestAnimationFrame(() => {
                                pinchRaf = 0;
                                window.attAdjustMobileZoom(0, pendingZoom);
                            });
                        }
                    }, { passive: false });
                    const endPinch = () => { pinchStartDist = 0; };
                    nextTableEl.addEventListener('touchend', endPinch, { passive: true });
                    nextTableEl.addEventListener('touchcancel', endPinch, { passive: true });
                }
            }
            if (wasSearchFocused) {
                const nextSearchInp = document.getElementById('attSearchInput');
                if (nextSearchInp) {
                    nextSearchInp.focus();
                    try {
                        const pos = searchSelStart !== null ? searchSelStart : nextSearchInp.value.length;
                        const endPos = searchSelEnd !== null ? searchSelEnd : pos;
                        nextSearchInp.setSelectionRange(pos, endPos);
                    } catch (_) {}
                }
            }

            window.safeCreateIcons?.({ root: modal });
        };
