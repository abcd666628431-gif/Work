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

        // 打卡出勤資料免密碼直接讀取與同步，並於本機保留快取以秒開
        window.attendanceStore = (() => {
            try {
                const cached = typeof getLocal === 'function' ? getLocal(ATT_CACHE_KEY, null) : JSON.parse(localStorage.getItem(ATT_CACHE_KEY) || 'null');
                if (cached && cached.months && typeof cached.months === 'object') {
                    return {
                        months: cached.months,
                        activeMonth: cached.activeMonth || '',
                        updatedAt: Number(cached.updatedAt) || 0
                    };
                }
            } catch (_) {}
            return { months: {}, activeMonth: '', updatedAt: 0 };
        })();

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
                if (typeof safeSetLocal === 'function') {
                    safeSetLocal(ATT_CACHE_KEY, payload);
                } else {
                    localStorage.setItem(ATT_CACHE_KEY, JSON.stringify(payload));
                }
            } catch (_) {}
            try {
                if (typeof syncConfig === 'function') {
                    await syncConfig('attendance_records', payload);
                }
                if (!silentToast && typeof window.showToast === 'function') {
                    window.showToast('✅ 打卡資料已同步至雲端');
                }
            } catch (err) {
                console.error('儲存打卡資料失敗：', err);
                window.showToast?.(`⚠️ 儲存失敗：${err?.message || '請稍後再試'}`, true);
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
            const ds = _attGetActiveDataset();
            if (!ds || !ds.employees[eIdx]) return;
            const emp = ds.employees[eIdx];
            if (!confirm(`確定要刪除人員「${emp.name}」及本月打卡數據嗎？`)) return;
            window.attPushUndoSnapshot();
            ds.employees.splice(eIdx, 1);
            if (ds.overrides && emp.id) {
                Object.keys(ds.overrides).forEach(k => {
                    if (k.startsWith(`${emp.id}_`)) delete ds.overrides[k];
                });
            }
            window.saveAttendanceStore(true);
            window.renderAttendanceModal();
            window.showToast?.(`🗑️ 已刪除「${emp.name}」並同步雲端`);
        };

        window.startAttendanceInlineMetaEdit = (tdEl, eIdx, field) => {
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
            const ds = _attGetActiveDataset();
            if (!ds || !ds.employees[eIdx]) return;
            const nextVal = String(rawVal || '').trim();
            if (field === 'name' && !nextVal) {
                window.renderAttendanceModal();
                return;
            }
            const prevVal = String(ds.employees[eIdx][field] || '');
            if (nextVal !== prevVal) {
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
            const ds = _attGetActiveDataset();
            if (!ds) return;
            const name = String(document.getElementById('attAddEmpName')?.value || '').trim();
            const dept = String(document.getElementById('attAddEmpDept')?.value || '清潔人員').trim();
            const empNo = String(document.getElementById('attAddEmpNo')?.value || '').trim();
            if (!name) return window.showToast?.('請輸入姓名', true);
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
            const ds = _attGetActiveDataset();
            if (!ds || !ds.days[dIdx]) return;
            const hdr = _attFormatDayHeader(ds.days[dIdx], dIdx);
            if (!confirm(`確定要取消「${hdr.short}${hdr.sub ? '（週' + hdr.sub + '）' : ''}」當天的全部打卡數據嗎？`)) return;
            window.attPushUndoSnapshot();
            ds.employees.forEach(emp => {
                if (Array.isArray(emp.cells)) emp.cells[dIdx] = '';
            });
            if (ds.overrides) {
                Object.keys(ds.overrides).forEach(k => {
                    if (k.endsWith(`_${dIdx}`)) delete ds.overrides[k];
                });
            }
            window.saveAttendanceStore(true);
            window.renderAttendanceModal();
            window.showToast?.(`🧹 已取消 ${hdr.short} 當日打卡數據並同步雲端`);
        };

        window.closeAttendanceImportOptions = () => {
            const m = document.getElementById('attImportOptionsModal');
            if (m) m.remove();
            window._attPendingImport = null;
        };

        window.confirmAttendanceImport = (mode) => {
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
                window.showToast?.(`📥 已導出遲到人員名單（共 ${records.length} 筆）`);
            } catch (err) {
                console.error('導出 Excel 失敗：', err);
                window.showToast?.(`⚠️ 導出失敗：${err?.message || '請稍後再試'}`, true);
            }
        };

        // === 導出完整打卡時間表 Excel（完全比照考勤機「打卡时间表」標準格式，支援再次匯入） ===
        window.exportAttendancePunchSheetExcel = async () => {
            const ds = _attGetActiveDataset();
            if (!ds) return window.showToast?.('尚未匯入任何打卡資料', true);
            const deptFilter = window._attUI.deptFilter;
            const targetEmps = (ds.employees || []).filter(emp => deptFilter === 'all' || _attNormDeptKey(emp.dept) === deptFilter);
            if (!targetEmps.length) {
                return window.showToast?.('目前篩選條件下沒有人員可導出', true);
            }

            try {
                await window.ensureXlsxLoaded();
                const [yrStr, moStr] = String(ds.monthKey || '2026-12').split('-');
                const yr = parseInt(yrStr, 10) || new Date().getFullYear();
                const mo = parseInt(moStr, 10) || (new Date().getMonth() + 1);
                const daysInMonth = new Date(yr, mo, 0).getDate();
                const totalCols = Math.max(daysInMonth, (ds.days || []).length);

                // 建立表頭：姓名 | 部门名称 | 工号 | 考勤规则 | 1 | 2 | ... | 5周六 | 6周日 ...
                const dayHeaders = [];
                for (let i = 0; i < totalCols; i++) {
                    const dObj = ds.days[i];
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

                const aoa = [['姓名', '部门名称', '工号', '考勤规则', ...dayHeaders]];

                targetEmps.forEach(emp => {
                    const row = [
                        String(emp.name || ''),
                        String(emp.dept || ''),
                        String(emp.empNo || ''),
                        String(emp.rule || '紅街市考勤')
                    ];
                    for (let i = 0; i < totalCols; i++) {
                        const raw = emp.cells ? emp.cells[i] : '';
                        const punches = _attParsePunches(raw);
                        row.push(punches.length ? punches.map(m => _attMinsToHHMM(m, true)).join('\n') : '-');
                    }
                    aoa.push(row);
                });

                const wb = XLSX.utils.book_new();
                const ws = XLSX.utils.aoa_to_sheet(aoa);
                ws['!cols'] = [
                    { wch: 28 }, // 姓名
                    { wch: 11 }, // 部门名称
                    { wch: 10 }, // 工号
                    { wch: 13 }, // 考勤规则
                    ...Array.from({ length: totalCols }, () => ({ wch: 9 }))
                ];

                XLSX.utils.book_append_sheet(wb, ws, '打卡时间表');
                const ym = `${yr}${_attPad2(mo)}`;
                const deptSuffix = deptFilter === 'all' ? '' : `_${ATT_DEPT_META[deptFilter]?.short || deptFilter}`;
                XLSX.writeFile(wb, `打卡时间表${ym}01-${ym}${_attPad2(totalCols)}${deptSuffix}.xlsx`);
                window.showToast?.(`📥 已導出打卡表（共 ${targetEmps.length} 人）`);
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
            const ds = _attGetActiveDataset();
            if (!ds || !cellKey) return;
            ds.overrides = ds.overrides || {};
            ds.overrides[cellKey] = ds.overrides[cellKey] || {};
            ds.overrides[cellKey][field] = String(val || '').trim();
            clearTimeout(window._attInlineSaveTimer);
            window._attInlineSaveTimer = setTimeout(() => {
                window.saveAttendanceStore(true);
            }, 400);
        };

        window.toggleAttendanceLateIgnore = (cellKey) => {
            const ds = _attGetActiveDataset();
            if (!ds || !cellKey) return;
            ds.overrides = ds.overrides || {};
            ds.overrides[cellKey] = ds.overrides[cellKey] || {};
            ds.overrides[cellKey].ignoreLate = !ds.overrides[cellKey].ignoreLate;
            window.saveAttendanceStore(true);
            window.renderAttendanceModal();
        };

        // === 控制動作 ===
        window.attSelectMonth = (mk) => {
            if (!window.attendanceStore?.months?.[mk]) return;
            window.attendanceStore.activeMonth = mk;
            window._attUI.selectedDayIdx = null;
            if (typeof safeSetLocal === 'function') safeSetLocal(ATT_CACHE_KEY, window.attendanceStore);
            window.renderAttendanceModal();
        };

        window.attDeleteCurrentMonth = () => {
            const mk = _attGetActiveMonthKey();
            if (!mk) return;
            if (!confirm(`確定要刪除 ${mk} 的打卡出勤紀錄嗎？（將同步從雲端移除）`)) return;
            delete window.attendanceStore.months[mk];
            const remain = Object.keys(window.attendanceStore.months).sort().reverse();
            window.attendanceStore.activeMonth = remain[0] || '';
            window._attUI.selectedDayIdx = null;
            window.saveAttendanceStore(true);
            window.renderAttendanceModal();
            window.showToast?.(`🗑️ 已刪除 ${mk} 打卡紀錄`);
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

        window._openAttendanceModalUnlocked = async () => {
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
                if (cloudDoc && cloudDoc.months && typeof cloudDoc.months === 'object') {
                    window.attendanceStore = {
                        months: cloudDoc.months,
                        activeMonth: cloudDoc.activeMonth || '',
                        updatedAt: cloudDoc.updatedAt || Date.now()
                    };
                    if (typeof safeSetLocal === 'function') {
                        safeSetLocal(ATT_CACHE_KEY, window.attendanceStore);
                    }
                } else if (cloudDoc && cloudDoc.encrypted && cloudDoc.cipher) {
                    // 若雲端仍保留舊版加密資料，僅在第一次提供輸入舊密碼自動解密並轉存回免密碼格式
                    if (typeof window.openAdminAuthModal === 'function') {
                        window.openAdminAuthModal({
                            title: '偵測到舊版加密打卡資料（輸入一次舊密碼即可永久解除）',
                            forcePrompt: true,
                            onSuccess: async (oldPwd) => {
                                try {
                                    const decrypted = await _attDecryptPayload(cloudDoc, oldPwd);
                                    window.attendanceStore = {
                                        months: (decrypted && decrypted.months && typeof decrypted.months === 'object') ? decrypted.months : {},
                                        activeMonth: decrypted?.activeMonth || '',
                                        updatedAt: Date.now()
                                    };
                                    await window.saveAttendanceStore(true);
                                    window.showToast?.('✅ 已永久解除加密，之後開啟不再需要密碼');
                                    window.renderAttendanceModal();
                                } catch (decErr) {
                                    console.error('舊版加密資料解密失敗：', decErr);
                                    window.showToast?.('⚠️ 舊密碼不符，可直接重新匯入打卡表覆蓋', true);
                                    window.renderAttendanceModal();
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
            if (window.canCurrentUserUseSettingsMenu && !window.canCurrentUserUseSettingsMenu('attendance')) {
                window.showToast?.('🔒 此功能未開放權限', true);
                return;
            }
            window._openAttendanceModalUnlocked();
        };

        window.closeAttendanceModal = () => {
            const modal = document.getElementById('attendanceModal');
            if (modal) {
                modal.classList.add('hidden');
                modal.classList.remove('flex');
                modal.innerHTML = '';
            }
            window._attUndoStack = [];
            window._attRedoStack = [];
            window.closeAttendanceCellEditor();
        };

        // === 單頁主畫面渲染 ===
        window.renderAttendanceModal = () => {
            const modal = document.getElementById('attendanceModal');
            if (!modal || modal.classList.contains('hidden')) return;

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
                                        <div>導出打卡表</div>
                                        <div class="text-[9.5px] font-bold text-slate-400">考勤機標準格式</div>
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
