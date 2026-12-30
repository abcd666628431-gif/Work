window.cleanerFlowData = getLocal('work_cache_cleaner_workflow', { tasks: [], logs: {}, moves: {} });
        if (!window.cleanerFlowData || !Array.isArray(window.cleanerFlowData.tasks)) {
            window.cleanerFlowData = { tasks: [], logs: {}, moves: {} };
        }
        if (!window.cleanerFlowData.moves || typeof window.cleanerFlowData.moves !== 'object') {
            window.cleanerFlowData.moves = {};
        }
        const _cfInitTodayStr = getTodayDateStr();
        const [_cfInitY, _cfInitM] = _cfInitTodayStr.split('-').map(Number);
        window._cfState = {
            viewMode: 'day', // 'day' | 'week' | 'month'
            dayOffset: 0,
            weekOffset: 0,
            monthYear: _cfInitY || new Date().getFullYear(),
            monthIdx: (_cfInitM ? _cfInitM - 1 : new Date().getMonth()),
            selectedDate: _cfInitTodayStr,
            searchQuery: ''
        };
        window._cfRenderStatusCache = null;

        window._cfSearchTimer = null;
        window.setCleanerFlowSearch = (val) => {
            window._cfState.searchQuery = String(val || '');
            const inp = document.getElementById('cfSearchInput');
            if (inp && inp.value !== window._cfState.searchQuery) inp.value = window._cfState.searchQuery;
            const clr = document.getElementById('cfSearchClearBtn');
            if (clr) clr.classList.toggle('hidden', !window._cfState.searchQuery.trim());
            clearTimeout(window._cfSearchTimer);
            if (!window._cfState.searchQuery.trim()) {
                window.renderCleanerFlowModal();
            } else {
                window._cfSearchTimer = setTimeout(() => window.renderCleanerFlowModal(), 150);
            }
        };

        // Fail-Closed 清潔排程權限守衛
        const _canUseCleanerFlow = () => {
            if (window.isAdminUnlocked?.()) return true;
            return typeof window.canCurrentUserUseSettingsMenu === 'function'
                && window.canCurrentUserUseSettingsMenu('cleanerFlow') === true;
        };

        const _requireCleanerFlowAccess = (silent = false) => {
            if (_canUseCleanerFlow()) return true;
            if (!silent) window.showToast?.('🔒 此功能未開放權限', true);
            return false;
        };

        window.saveCleanerFlowData = () => {
            if (!_canUseCleanerFlow()) return false;
            safeSetLocal('work_cache_cleaner_workflow', window.cleanerFlowData);
            syncConfig('cleaner_workflow', window.cleanerFlowData);
            return true;
        };

        window._cfParseUTC = (dateStr) => {
            const [y, m, d] = String(dateStr || getTodayDateStr()).split('-').map(Number);
            return Date.UTC(y || 2026, (m || 1) - 1, d || 1);
        };
        window._cfAddDays = (dateStr, delta) => {
            const dt = new Date(window._cfParseUTC(dateStr) + delta * 86400000);
            return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
        };
        window._cfDiffDays = (fromStr, toStr) => Math.round((window._cfParseUTC(toStr) - window._cfParseUTC(fromStr)) / 86400000);
        window._cfGetWeekday = (dateStr) => new Date(window._cfParseUTC(dateStr)).getUTCDay();

        window._cfGetMonthlyDate = (year, month1Based, dayOfMonth) => {
            const maxDay = new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
            return `${year}-${pad(month1Based)}-${pad(Math.min(Math.max(1, dayOfMonth), maxDay))}`;
        };
        window._cfIsOnceTask = (task) => task?.repeatMode ? task.repeatMode === 'once' : task?.type === 'date';

        window._cfFindOrigDate = (taskId, displayDate) => {
            const tm = (window.cleanerFlowData?.moves || {})[taskId] || {};
            for (const [orig, target] of Object.entries(tm)) {
                if (target === displayDate) return orig;
            }
            return displayDate;
        };
        window._cfIsMovedDate = (taskId, displayDate) => {
            const tm = (window.cleanerFlowData?.moves || {})[taskId] || {};
            return Object.values(tm).includes(displayDate);
        };

        window.getCleanerTaskStatus = (task, todayStr = getTodayDateStr()) => {
            const cache = window._cfRenderStatusCache;
            const cacheKey = cache && task?.id ? `${task.id}|${todayStr}` : '';
            if (cache && cacheKey && cache.has(cacheKey)) {
                return cache.get(cacheKey);
            }
            const storeAndReturn = (res) => {
                if (cache && cacheKey) cache.set(cacheKey, res);
                return res;
            };
            const taskLogs = (window.cleanerFlowData.logs || {})[task.id] || {};
            const taskMoves = (window.cleanerFlowData.moves || {})[task.id] || {};
            const doneDates = Object.keys(taskLogs).filter(d => taskLogs[d]?.done).sort();
            const lastDone = doneDates.length ? doneDates[doneDates.length - 1] : null;
            const doneToday = !!taskLogs[todayStr]?.done;
            const isOnce = window._cfIsOnceTask(task);

            if (task.type === 'date') {
                const startStr = task.date || todayStr;
                if (isOnce) {
                    const effDate = taskMoves[startStr] || startStr;
                    const isDone = !!taskLogs[effDate]?.done;
                    const diff = window._cfDiffDays(effDate, todayStr);
                    return storeAndReturn({
                        doneToday: isDone,
                        overdueDays: (!isDone && diff > 0) ? diff : 0,
                        overdueDate: (!isDone && diff > 0) ? effDate : null,
                        nextDueDate: effDate,
                        remainDays: diff < 0 ? Math.abs(diff) : 0
                    });
                }

                const minBound = [startStr, ...Object.values(taskMoves)].filter(Boolean).sort()[0];
                let overdueDays = 0;
                let overdueDate = null;
                for (let i = 1; i <= 90; i++) {
                    const checkD = window._cfAddDays(todayStr, -i);
                    if (checkD < minBound) break;
                    if (window.isCleanerTaskOnDate(task, checkD)) {
                        if (!taskLogs[checkD]?.done) {
                            overdueDays = i;
                            overdueDate = checkD;
                        }
                        break;
                    }
                }
                return storeAndReturn({ doneToday, overdueDays, overdueDate, nextDueDate: todayStr, remainDays: 0 });
            }

            if (task.type === 'interval') {
                const n = Math.max(1, parseInt(task.intervalDays, 10) || 7);
                if (isOnce && doneDates.length > 0) {
                    return storeAndReturn({ doneToday, overdueDays: 0, overdueDate: null, nextDueDate: lastDone, baseDueDate: lastDone, remainDays: 0 });
                }
                const logicalDoneDates = doneDates.map(d => window._cfFindOrigDate(task.id, d)).sort();
                const lastLogicalDone = logicalDoneDates.length ? logicalDoneDates[logicalDoneDates.length - 1] : null;
                const baseAnchor = (!isOnce && lastLogicalDone) ? window._cfAddDays(lastLogicalDone, n) : (task.startDate || todayStr);
                const effAnchor = taskMoves[baseAnchor] || baseAnchor;
                const diff = window._cfDiffDays(effAnchor, todayStr);
                return storeAndReturn({
                    doneToday,
                    overdueDays: diff > 0 ? diff : 0,
                    overdueDate: diff > 0 ? effAnchor : null,
                    nextDueDate: effAnchor,
                    baseDueDate: baseAnchor,
                    remainDays: diff < 0 ? Math.abs(diff) : 0
                });
            }

            const createdDate = task.createdDate || todayStr;
            const minBound = [createdDate, ...Object.values(taskMoves)].filter(Boolean).sort()[0];
            const maxLookback = task.type === 'monthly' ? 90 : (isOnce ? 60 : 30);
            let overdueDays = 0;
            let overdueDate = null;
            for (let i = 1; i <= maxLookback; i++) {
                const checkD = window._cfAddDays(todayStr, -i);
                if (checkD < minBound) break;
                if (window.isCleanerTaskOnDate(task, checkD)) {
                    if (!taskLogs[checkD]?.done) {
                        overdueDays = i;
                        overdueDate = checkD;
                    }
                    break;
                }
            }
            return storeAndReturn({
                doneToday,
                overdueDays,
                overdueDate,
                nextDueDate: todayStr,
                remainDays: 0
            });
        };

        window._cfIsBaseTaskOnDate = (task, dateStr) => {
            const isOnce = window._cfIsOnceTask(task);
            if (task.type === 'date') {
                const startStr = task.date || '';
                if (isOnce) return startStr === dateStr;
                if (!startStr || dateStr < startStr) return false;
                const targetDay = Number(startStr.split('-')[2]) || 1;
                const [y, m] = dateStr.split('-').map(Number);
                return dateStr === window._cfGetMonthlyDate(y, m, targetDay);
            }
            if (task.type === 'monthly') {
                const days = Array.isArray(task.monthDays) ? task.monthDays : [];
                if (!days.length) return false;
                const [y, m, d] = String(dateStr || '').split('-').map(Number);
                const maxDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
                const hit = days.some(md => Math.min(Math.max(1, Number(md) || 1), maxDay) === d);
                if (!hit) return false;
                if (!isOnce) return true;
                const start = task.createdDate || getTodayDateStr();
                const [sy, sm, sd] = start.split('-').map(Number);
                const endExcl = window._cfGetMonthlyDate(sm === 12 ? sy + 1 : sy, sm === 12 ? 1 : sm + 1, sd);
                return dateStr >= start && dateStr < endExcl;
            }
            if (task.type === 'weekday') {
                if (!Array.isArray(task.weekdays) || !task.weekdays.includes(window._cfGetWeekday(dateStr))) return false;
                if (!isOnce) return true;
                const start = task.createdDate || getTodayDateStr();
                return dateStr >= start && dateStr < window._cfAddDays(start, 7);
            }
            if (task.type === 'interval') {
                const taskLogs = (window.cleanerFlowData.logs || {})[task.id] || {};
                if (taskLogs[dateStr]?.done) return true;
                if (isOnce) {
                    const hasAnyDone = Object.values(taskLogs).some(v => v?.done);
                    if (hasAnyDone) return false;
                    return dateStr === (task.startDate || getTodayDateStr());
                }
                const st = window.getCleanerTaskStatus(task, getTodayDateStr());
                const n = Math.max(1, parseInt(task.intervalDays, 10) || 7);
                const baseDue = st.baseDueDate || st.nextDueDate;
                if (dateStr === baseDue) return true;
                const diff = window._cfDiffDays(baseDue, dateStr);
                return diff > 0 && diff % n === 0;
            }
            return false;
        };

        window.isCleanerTaskOnDate = (task, dateStr) => {
            const taskMoves = (window.cleanerFlowData.moves || {})[task.id] || {};
            if (Object.values(taskMoves).includes(dateStr)) return true;
            if (taskMoves[dateStr] && taskMoves[dateStr] !== dateStr) return false;
            return window._cfIsBaseTaskOnDate(task, dateStr);
        };

        window.moveCleanerTaskOccurrence = (taskId, fromDate, toDate) => {
            if (!_requireCleanerFlowAccess()) return false;
            if (!taskId || !fromDate || !toDate || fromDate === toDate) return false;
            const task = (window.cleanerFlowData.tasks || []).find(t => t.id === taskId);
            if (!task) return false;
            if (window.isCleanerTaskOnDate(task, toDate)) {
                window.showToast(`「${task.title}」在 ${toDate} 已有排程，無需重複移動`, true);
                return false;
            }
            if (!window.cleanerFlowData.moves) window.cleanerFlowData.moves = {};
            if (!window.cleanerFlowData.moves[taskId]) window.cleanerFlowData.moves[taskId] = {};

            const origDate = window._cfFindOrigDate(taskId, fromDate);
            if (toDate === origDate) {
                delete window.cleanerFlowData.moves[taskId][origDate];
                if (!Object.keys(window.cleanerFlowData.moves[taskId]).length) delete window.cleanerFlowData.moves[taskId];
            } else {
                window.cleanerFlowData.moves[taskId][origDate] = toDate;
            }

            const tLogs = (window.cleanerFlowData.logs || {})[taskId];
            if (tLogs && tLogs[fromDate]) {
                tLogs[toDate] = tLogs[fromDate];
                delete tLogs[fromDate];
            }

            window._cfJustDropped = { taskId, dateStr: toDate, at: Date.now() };
            window.saveCleanerFlowData();
            window.writeGalleryLog('清潔流程單次改期', task.title, `${fromDate} → ${toDate}`);
            window.renderCleanerFlowModal();
            window.showToast(toDate === origDate
                ? `↩️ 已將「${task.title}」恢復原定日期 (${origDate})`
                : `📅 已將「${task.title}」單次移至 ${toDate}（不影響下次循環）`);
            return true;
        };

        window.initCleanerFlowDrag = (bodyEl) => {
            if (!bodyEl || bodyEl.dataset.cfDragReady === '1') return;
            bodyEl.dataset.cfDragReady = '1';

            bodyEl.addEventListener('pointerdown', (e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                if (e.target.closest('button')) return; // 保留完成/編輯按鈕點擊
                const dragEl = e.target.closest('[data-cf-drag-task]');
                if (!dragEl) return;

                const taskId = dragEl.dataset.cfDragTask;
                const fromDate = dragEl.dataset.cfDragDate;
                const isTouch = e.pointerType !== 'mouse';
                const pointerId = e.pointerId;
                const startX = e.clientX;
                const startY = e.clientY;
                let lastX = startX, lastY = startY;
                let active = false;
                let ghost = null;
                let hoveredCell = null;
                let originLeft = 0, originTop = 0, offX = 0, offY = 0;
                let holdTimer = null;

                const clearCellHighlight = (cell) => {
                    if (!cell) return;
                    cell.style.boxShadow = '';
                    cell.style.transform = '';
                };

                const startDrag = (curX, curY) => {
                    if (active) return;
                    active = true;
                    const rect = dragEl.getBoundingClientRect();
                    originLeft = rect.left;
                    originTop = rect.top;
                    offX = curX - rect.left;
                    offY = curY - rect.top;

                    ghost = dragEl.cloneNode(true);
                    ghost.style.position = 'fixed';
                    ghost.style.left = `${originLeft}px`;
                    ghost.style.top = `${originTop}px`;
                    ghost.style.width = `${rect.width}px`;
                    ghost.style.margin = '0';
                    ghost.style.zIndex = '1700';
                    ghost.style.pointerEvents = 'none';
                    ghost.style.boxShadow = '0 18px 34px -8px rgba(15, 23, 42, 0.35), 0 0 0 2px #0d9488';
                    ghost.style.willChange = 'transform';
                    ghost.style.transition = 'transform 120ms cubic-bezier(0.2, 0.8, 0.2, 1)';
                    ghost.style.transform = 'translate3d(0, 0, 0) scale(1.06) rotate(-1.5deg)';
                    document.body.appendChild(ghost);
                    setTimeout(() => { if (ghost && active) ghost.style.transition = 'none'; }, 130);

                    dragEl.style.transition = 'opacity 150ms, transform 150ms';
                    dragEl.style.opacity = '0.28';
                    dragEl.style.transform = 'scale(0.95)';
                    document.body.style.userSelect = 'none';
                    dropCellRects = Array.from(document.querySelectorAll('[data-cf-drop-date]')).map(el => ({
                        el,
                        rect: el.getBoundingClientRect()
                    }));
                    if (isTouch && navigator.vibrate) navigator.vibrate(15);
                };

                let dropCellRects = [];
                const findDropCellAtPoint = (x, y) => {
                    for (let i = 0; i < dropCellRects.length; i++) {
                        const r = dropCellRects[i].rect;
                        if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
                            return dropCellRects[i].el;
                        }
                    }
                    return null;
                };

                const blockTouchScroll = (ev) => { if (active) ev.preventDefault(); };

                let dragMoveRaf = 0;
                const onMove = (ev) => {
                    if (ev.pointerId !== pointerId) return;
                    lastX = ev.clientX;
                    lastY = ev.clientY;

                    if (!active) {
                        const dist = Math.hypot(lastX - startX, lastY - startY);
                        if (isTouch) {
                            if (dist > 8) cancelAll(); // 手機滑動時視為捲頁
                        } else if (dist > 6) {
                            startDrag(lastX, lastY);
                        }
                    }

                    if (!active || !ghost) return;
                    ev.preventDefault();
                    if (dragMoveRaf) return;
                    dragMoveRaf = requestAnimationFrame(() => {
                        dragMoveRaf = 0;
                        if (!active || !ghost) return;
                        const dx = (lastX - offX) - originLeft;
                        const dy = (lastY - offY) - originTop;
                        ghost.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(1.06) rotate(-1.5deg)`;

                        const cell = findDropCellAtPoint(lastX, lastY);
                        if (cell !== hoveredCell) {
                            clearCellHighlight(hoveredCell);
                            if (cell && cell.dataset.cfDropDate !== fromDate) {
                                cell.style.transition = 'transform 150ms, box-shadow 150ms';
                                cell.style.boxShadow = '0 0 0 2.5px #0d9488, inset 0 0 0 240px rgba(20, 184, 166, 0.13)';
                                cell.style.transform = 'scale(1.015)';
                            }
                            hoveredCell = cell;
                        }
                    });
                };

                const cleanupListeners = () => {
                    if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
                    if (dragMoveRaf) { cancelAnimationFrame(dragMoveRaf); dragMoveRaf = 0; }
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                    window.removeEventListener('pointercancel', onUp);
                    window.removeEventListener('touchmove', blockTouchScroll);
                    window.removeEventListener('blur', cancelAll);
                    document.body.style.userSelect = '';
                };

                const flyBackAndRemove = () => {
                    if (!ghost) return;
                    const g = ghost;
                    ghost = null;
                    g.style.transition = 'transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 180ms';
                    g.style.transform = 'translate3d(0, 0, 0) scale(1) rotate(0deg)';
                    g.style.opacity = '0.85';
                    setTimeout(() => {
                        g.remove();
                        dragEl.style.opacity = '';
                        dragEl.style.transform = '';
                    }, 185);
                };

                const cancelAll = () => {
                    cleanupListeners();
                    clearCellHighlight(hoveredCell);
                    hoveredCell = null;
                    active = false;
                    flyBackAndRemove();
                };

                const onUp = (ev) => {
                    if (ev.pointerId !== pointerId) return;
                    cleanupListeners();
                    const dropCell = hoveredCell;
                    clearCellHighlight(dropCell);
                    hoveredCell = null;

                    if (!active) return;
                    active = false;
                    window._cfSuppressClickUntil = Date.now() + 260;

                    const targetDate = dropCell?.dataset?.cfDropDate || '';
                    const taskObj = (window.cleanerFlowData.tasks || []).find(t => t.id === taskId);
                    const canDrop = !!(targetDate && targetDate !== fromDate && taskObj && !window.isCleanerTaskOnDate(taskObj, targetDate));

                    if (canDrop && ghost) {
                        const g = ghost;
                        ghost = null;
                        const tRect = dropCell.getBoundingClientRect();
                        const landDx = (tRect.left + 8) - originLeft;
                        const landDy = (tRect.top + 28) - originTop;
                        g.style.transition = 'transform 160ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 160ms';
                        g.style.transform = `translate3d(${landDx}px, ${landDy}px, 0) scale(0.95) rotate(0deg)`;
                        g.style.opacity = '0.2';
                        setTimeout(() => {
                            g.remove();
                            window.moveCleanerTaskOccurrence(taskId, fromDate, targetDate);
                        }, 160);
                    } else {
                        if (targetDate && targetDate !== fromDate && taskObj) {
                            window.showToast(`「${taskObj.title}」在 ${targetDate} 已有排程，無需重複移動`, true);
                        }
                        flyBackAndRemove();
                    }
                };

                if (isTouch) {
                    holdTimer = setTimeout(() => startDrag(lastX, lastY), 180);
                }
                window.addEventListener('pointermove', onMove, { passive: false });
                window.addEventListener('pointerup', onUp);
                window.addEventListener('pointercancel', onUp);
                window.addEventListener('touchmove', blockTouchScroll, { passive: false });
                window.addEventListener('blur', cancelAll);
            });
        };

        window.getCleanerRuleLabel = (task) => {
            const wdMap = { 1: '一', 2: '二', 3: '三', 4: '四', 5: '五', 6: '六', 0: '日' };
            const isOnce = window._cfIsOnceTask(task);
            if (task.type === 'date') {
                if (isOnce) return `單次 · ${task.date}`;
                const dayNum = Number((task.date || '').split('-')[2]) || 1;
                return `每月 ${dayNum} 日 (循環)`;
            }
            if (task.type === 'monthly') {
                const days = [...(task.monthDays || [])].sort((a, b) => a - b);
                const dayText = days.length ? `${days.join('、')} 號` : '未指定';
                return isOnce ? `單次 · ${dayText}` : `每月 ${dayText} (循環)`;
            }
            if (task.type === 'interval') {
                return isOnce ? `單次 · ${task.startDate || ''}` : `每 ${task.intervalDays || 7} 天 (循環)`;
            }
const wds = (task.weekdays || []).map(w => wdMap[w]).filter(Boolean);
            const wdText = wds.length === 7 ? '每日' : `週${wds.join('、')}`;
            return isOnce ? `單次 · ${wdText}` : `每${wdText} (循環)`;
        };

        window.CLEANER_TASK_COLOR_PRESETS = [
            '#2563eb', '#ea580c', '#9333ea', '#ca8a04', '#db2777',
            '#0891b2', '#65a30d', '#92400e', '#475569', '#4f46e5'
        ];

        window._cfHexToRgba = (hex, alpha) => {
            const clean = String(hex || '').replace('#', '');
            if (!/^[0-9a-fA-F]{6}$/.test(clean)) return `rgba(37, 99, 235, ${alpha})`;
            const r = parseInt(clean.slice(0, 2), 16);
            const g = parseInt(clean.slice(2, 4), 16);
            const b = parseInt(clean.slice(4, 6), 16);
            return `rgba(${r}, ${g}, ${b}, ${alpha})`;
        };

        let _cfColorCacheSig = '';
        let _cfTitleHexMap = null;
        const _cfStyleCache = new Map();

        const _ensureCfColorCache = (tasks) => {
            let sig = String(tasks.length);
            for (let i = 0; i < tasks.length; i++) {
                sig += '|' + (tasks[i]?.title || '') + ':' + (tasks[i]?.color || '');
            }
            if (_cfColorCacheSig === sig && _cfTitleHexMap) return;
            _cfColorCacheSig = sig;
            _cfTitleHexMap = new Map();
            const uniqueTitles = [];
            const seenTitles = new Set();
            for (let i = 0; i < tasks.length; i++) {
                const k = String(tasks[i]?.title || '').trim();
                if (!k) continue;
                if (!seenTitles.has(k)) {
                    seenTitles.add(k);
                    uniqueTitles.push(k);
                }
                const c = tasks[i]?.color || '';
                if (!_cfTitleHexMap.has(k) && /^#[0-9a-fA-F]{6}$/.test(c)) {
                    _cfTitleHexMap.set(k, c);
                }
            }
            const presets = window.CLEANER_TASK_COLOR_PRESETS;
            for (let i = 0; i < uniqueTitles.length; i++) {
                const k = uniqueTitles[i];
                if (!_cfTitleHexMap.has(k)) {
                    _cfTitleHexMap.set(k, presets[i % presets.length]);
                }
            }
        };

        window.getCleanerTaskColor = (taskOrTitle) => {
            const isObj = taskOrTitle && typeof taskOrTitle === 'object';
            const key = String(isObj ? taskOrTitle.title : taskOrTitle || '').trim();
            const tasks = window.cleanerFlowData?.tasks || [];

            let hex = (isObj && /^#[0-9a-fA-F]{6}$/.test(taskOrTitle.color || '')) ? taskOrTitle.color : '';
            if (!hex) {
                _ensureCfColorCache(tasks);
                hex = _cfTitleHexMap.get(key) || window.CLEANER_TASK_COLOR_PRESETS[0];
            }

            let styleObj = _cfStyleCache.get(hex);
            if (!styleObj) {
                styleObj = {
                    hex,
                    pillStyle: `background-color:${window._cfHexToRgba(hex, 0.16)};border-color:${window._cfHexToRgba(hex, 0.55)};border-left:3px solid ${hex};color:#0f172a;`,
                    cardStyle: `background-color:${window._cfHexToRgba(hex, 0.11)};border-color:${window._cfHexToRgba(hex, 0.4)};border-left-color:${hex};`
                };
                _cfStyleCache.set(hex, styleObj);
            }
            return styleObj;
        };

        window.toggleCleanerTaskDone = (taskId, dateStr) => {
            if (!_requireCleanerFlowAccess()) return;
            const task = (window.cleanerFlowData.tasks || []).find(t => t.id === taskId);
            if (!task) return;
            if (!window.cleanerFlowData.logs) window.cleanerFlowData.logs = {};
            if (!window.cleanerFlowData.logs[taskId]) window.cleanerFlowData.logs[taskId] = {};

            const cur = window.cleanerFlowData.logs[taskId][dateStr];
            if (cur && cur.done) {
                delete window.cleanerFlowData.logs[taskId][dateStr];
                window.showToast(`已取消「${task.title}」(${dateStr}) 完成狀態`);
            } else {
                window.cleanerFlowData.logs[taskId][dateStr] = { done: true, by: sysUserName || '成員', at: Date.now() };
                window.writeGalleryLog('清潔流程完成', task.title, `日期: ${dateStr}`);
                window.showToast(`✅ 已標記「${task.title}」完成！`);
            }
            window.saveCleanerFlowData();
            window.renderCleanerFlowModal();
        };

window.openCleanerFlowModal = () => {
            if (!_requireCleanerFlowAccess()) return;
            document.getElementById('cleanerFlowModal')?.remove();
            const todayStr = getTodayDateStr();
            const [y, m] = todayStr.split('-').map(Number);
            window._cfState.selectedDate = '';
            window._cfState.searchQuery = '';
            window._cfState.monthYear = y;
            window._cfState.monthIdx = (m || 1) - 1;

            const modal = document.createElement('div');
            modal.id = 'cleanerFlowModal';
            modal.className = 'fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-[1550] flex items-center justify-center p-1 sm:p-4';
            modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
            document.body.appendChild(modal);
            window.renderCleanerFlowModal();
        };

        window.renderCleanerFlowModal = () => {
            const modal = document.getElementById('cleanerFlowModal');
            if (!modal) return;
            if (!_canUseCleanerFlow()) {
                modal.remove();
                return;
            }
            window._cfRenderStatusCache = new Map();
            try {
            const st = window._cfState;
            const todayStr = getTodayDateStr();
            const allTasks = window.cleanerFlowData.tasks || [];
            const q = String(st.searchQuery || '').trim().toLowerCase();
            const tasks = q
                ? allTasks.filter(t => {
                    const title = String(t.title || '').toLowerCase();
                    const note = String(t.note || '').toLowerCase();
                    const rule = String(window.getCleanerRuleLabel(t) || '').toLowerCase();
                    return title.includes(q) || note.includes(q) || rule.includes(q);
                })
                : allTasks;
            const logs = window.cleanerFlowData.logs || {};

            const searchResultHtml = q ? `
                <div class="bg-white border-2 border-teal-400 rounded-xl p-2.5 space-y-1.5 shrink-0 shadow-xs">
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-xs font-black text-teal-800">🔍 搜尋「${window.esc(st.searchQuery.trim())}」結果（共 ${tasks.length} 項）</span>
                        <button type="button" onclick="window.setCleanerFlowSearch('')" class="text-[11px] font-bold text-teal-700 hover:underline shrink-0">清除搜尋</button>
                    </div>
                    ${tasks.length ? `
                    <div class="space-y-1.5 max-h-56 overflow-y-auto">
                        ${tasks.map(t => {
                            const info = window.getCleanerTaskStatus(t, todayStr);
                            const ruleTag = window.getCleanerRuleLabel(t);
                            const tCol = window.getCleanerTaskColor(t);
                            const isOnToday = window.isCleanerTaskOnDate(t, todayStr);
                            let badge = '';
                            if (info.overdueDays > 0) badge = `<span class="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9.5px] font-black">過期 ${info.overdueDays} 日</span>`;
                            else if (t.type === 'interval' && info.remainDays > 0) badge = `<span class="px-1.5 py-0.5 rounded bg-sky-100 text-sky-700 text-[9.5px] font-black">剩 ${info.remainDays} 日</span>`;
                            else if (isOnToday) badge = info.doneToday
                                ? `<span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[9.5px] font-black">今日已完成</span>`
                                : `<span class="px-1.5 py-0.5 rounded bg-teal-100 text-teal-700 text-[9.5px] font-black">今日排程</span>`;
                            const fixDate = info.overdueDays > 0 ? (t.type === 'interval' ? todayStr : (info.overdueDate || todayStr)) : todayStr;
                            const quickDoneBtn = (info.overdueDays > 0 || isOnToday)
                                ? `<button type="button" onclick="window.toggleCleanerTaskDone('${window.jsAttr(t.id)}', '${fixDate}')" class="px-2 py-1 rounded-lg text-[10.5px] font-black border active:scale-95 transition-all ${info.doneToday && !info.overdueDays ? 'bg-emerald-600 text-white border-emerald-700' : 'bg-white hover:bg-emerald-50 text-emerald-700 border-emerald-300'}">${info.doneToday && !info.overdueDays ? '✔ 已完成' : '✔ 完成'}</button>`
                                : '';
                            return `
                            <div style="${tCol.cardStyle}" class="p-2 rounded-xl border border-l-4 flex items-center justify-between gap-2">
                                <div class="min-w-0 flex-1">
                                    <div class="flex items-center flex-wrap gap-1">
                                        <span class="text-xs font-black text-slate-800">${window.esc(t.title)}</span>
                                        <span class="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 border border-slate-200 text-[9.5px] font-bold">${window.esc(ruleTag)}</span>
                                        ${badge}
                                    </div>
                                    ${t.note ? `<div class="text-[10.5px] text-slate-500 mt-0.5">${window.esc(t.note)}</div>` : ''}
                                </div>
                                <div class="flex items-center gap-1 shrink-0">
                                    ${quickDoneBtn}
                                    <button type="button" onclick="window.openCleanerTaskEditor('${window.jsAttr(t.id)}')" class="p-1.5 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-blue-50" title="編輯">
                                        <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
                                    </button>
                                </div>
                            </div>`;
                        }).join('')}
                    </div>` : '<div class="text-center py-3 text-xs font-bold text-slate-400 bg-slate-50 rounded-lg border border-slate-200">找不到符合的清潔流程項目</div>'}
                </div>` : '';

            const overdueList = tasks
                .map(t => ({ task: t, info: window.getCleanerTaskStatus(t, todayStr) }))
                .filter(x => x.info.overdueDays > 0)
                .sort((a, b) => b.info.overdueDays - a.info.overdueDays);

            const overdueBannerHtml = overdueList.length > 0 ? `
                <div class="bg-rose-50 border border-rose-300 rounded-xl p-2.5 space-y-1.5 shrink-0">
                    <div class="text-xs font-black text-rose-700 flex items-center gap-1">
                        <span>⚠️ 有 ${overdueList.length} 項清潔流程已過期</span>
                    </div>
                    <div class="space-y-1 max-h-28 overflow-y-auto">
                        ${overdueList.map(({ task, info }) => {
                            const fixDate = task.type === 'interval' ? todayStr : (info.overdueDate || todayStr);
                            return `
                            <div class="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-rose-200 text-xs">
                                <div class="min-w-0 flex-1">
                                    <span class="font-black text-slate-800">${window.esc(task.title)}</span>
                                    <span class="ml-1.5 px-1.5 py-0.5 rounded bg-rose-600 text-white font-mono text-[10px] font-black">過期 ${info.overdueDays} 日</span>
                                    ${info.overdueDate ? `<span class="text-[10px] text-slate-400 font-mono ml-1">(${info.overdueDate})</span>` : ''}
                                </div>
                                <button type="button" onclick="window.toggleCleanerTaskDone('${window.jsAttr(task.id)}', '${fixDate}')"
                                    class="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10.5px] font-black shrink-0 active:scale-95">
                                    ✔ 標記完成
                                </button>
                            </div>`;
                        }).join('')}
                    </div>
                </div>` : '';

            const renderTaskRow = (task, dateStr) => {
                const isDone = !!logs[task.id]?.[dateStr]?.done;
                const doneBy = logs[task.id]?.[dateStr]?.by || '';
                const info = window.getCleanerTaskStatus(task, todayStr);
                const ruleTag = window.getCleanerRuleLabel(task);

                let statusBadge = '';
                if (!isDone && dateStr < todayStr) {
                    const od = window._cfDiffDays(dateStr, todayStr);
                    statusBadge = `<span class="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9.5px] font-black">過期 ${od} 日</span>`;
                } else if (task.type === 'interval' && !isDone && info.overdueDays > 0 && dateStr === todayStr) {
                    statusBadge = `<span class="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9.5px] font-black">過期 ${info.overdueDays} 日</span>`;
                } else if (task.type === 'interval' && !isDone && info.remainDays > 0) {
                    statusBadge = `<span class="px-1.5 py-0.5 rounded bg-sky-100 text-sky-700 text-[9.5px] font-black">剩 ${info.remainDays} 日</span>`;
                }

const tCol = window.getCleanerTaskColor(task);
                return `
                <div style="${isDone ? '' : tCol.cardStyle}" class="p-2 rounded-xl border border-l-4 flex items-center justify-between gap-2 transition-all ${isDone ? 'bg-emerald-50/70 border-emerald-300 border-l-emerald-500' : ''}">
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center flex-wrap gap-1">
                            <span class="text-xs font-black ${isDone ? 'line-through text-slate-400' : 'text-slate-800'}">${window.esc(task.title)}</span>
                            <span class="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 border border-slate-200 text-[9.5px] font-bold">${window.esc(ruleTag)}</span>
                            ${statusBadge}
                        </div>
                        ${task.note ? `<div class="text-[10.5px] text-slate-500 mt-0.5">${window.esc(task.note)}</div>` : ''}
                        ${isDone && doneBy ? `<div class="text-[9.5px] text-emerald-700 font-bold mt-0.5">✔ 已完成（${window.esc(doneBy)}）</div>` : ''}
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                        <button type="button" onclick="window.toggleCleanerTaskDone('${window.jsAttr(task.id)}', '${dateStr}')"
                            class="px-2.5 py-1.5 rounded-lg text-[11px] font-black border active:scale-95 transition-all ${isDone ? 'bg-emerald-600 text-white border-emerald-700' : 'bg-white hover:bg-emerald-50 text-emerald-700 border-emerald-300'}">
                            ${isDone ? '✔ 已完成' : '✔ 完成'}
                        </button>
                        <button type="button" onclick="window.openCleanerTaskEditor('${window.jsAttr(task.id)}')" class="p-1.5 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-blue-50" title="編輯">
                            <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
                        </button>
                    </div>
                </div>`;
            };

let mainBodyHtml = '';

            if (st.viewMode === 'day') {
                const targetDate = window._cfAddDays(todayStr, st.dayOffset || 0);
                const weekNames = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
                const wdName = weekNames[window._cfGetWeekday(targetDate)];
                const isToday = targetDate === todayStr;
                const dayTasks = tasks.filter(t => window.isCleanerTaskOnDate(t, targetDate));
                const doneCnt = dayTasks.filter(t => logs[t.id]?.[targetDate]?.done).length;

                mainBodyHtml = `
                    <div class="flex items-center justify-between bg-slate-100 rounded-xl p-1.5 mb-2.5 shrink-0">
                        <button type="button" onclick="window._cfState.dayOffset--; window.renderCleanerFlowModal();" class="px-2.5 py-1 bg-white rounded-lg text-xs font-black text-slate-700 shadow-2xs active:scale-95">◀ 前一日</button>
                        <button type="button" onclick="window._cfState.dayOffset=0; window.renderCleanerFlowModal();" class="text-xs font-mono font-black ${isToday ? 'text-teal-700' : 'text-slate-800'}">${targetDate} (${wdName}) ${isToday ? '· 今日' : ''}</button>
                        <button type="button" onclick="window._cfState.dayOffset++; window.renderCleanerFlowModal();" class="px-2.5 py-1 bg-white rounded-lg text-xs font-black text-slate-700 shadow-2xs active:scale-95">下一日 ▶</button>
                    </div>
<div class="rounded-xl border ${isToday ? 'border-teal-500 ring-2 ring-teal-200/70 bg-teal-50/30' : 'border-slate-400/70 bg-slate-50/60'} p-2.5 space-y-2">
                        <div class="flex items-center justify-between border-b border-slate-200/70 pb-1.5">
                            <span class="text-xs font-black text-slate-800">📋 當日清潔任務</span>
                            <span class="text-[11px] font-mono font-black ${dayTasks.length && doneCnt === dayTasks.length ? 'text-emerald-600' : 'text-slate-500'}">${dayTasks.length ? `${doneCnt}/${dayTasks.length} 完成` : '無排程'}</span>
                        </div>
                        ${dayTasks.length
                            ? `<div class="space-y-1.5">${dayTasks.map(t => renderTaskRow(t, targetDate)).join('')}</div>`
                            : '<div class="text-center py-8 text-xs font-bold text-slate-400">此日沒有安排清潔流程</div>'}
                    </div>`;
} else if (st.viewMode === 'week') {
                const curWd = window._cfGetWeekday(todayStr);
                const diffToMon = curWd === 0 ? -6 : 1 - curWd;
                const mondayStr = window._cfAddDays(todayStr, diffToMon + st.weekOffset * 7);
                const weekNames = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
                const weekDates = Array.from({ length: 7 }, (_, i) => {
                    const dStr = window._cfAddDays(mondayStr, i);
                    return { dStr, short: dStr.slice(5), wdName: weekNames[window._cfGetWeekday(dStr)], isToday: dStr === todayStr };
                });

const renderCompactCard = (task, dateStr) => {
                    const isDone = !!logs[task.id]?.[dateStr]?.done;
                    const doneBy = logs[task.id]?.[dateStr]?.by || '';
                    const isOverdue = !isDone && dateStr < todayStr;
                    const od = isOverdue ? window._cfDiffDays(dateStr, todayStr) : 0;
const tCol = window.getCleanerTaskColor(task);
                    const isMoved = window._cfIsMovedDate(task.id, dateStr);
                    const origDate = isMoved ? window._cfFindOrigDate(task.id, dateStr) : '';

                    return `
                    <div data-cf-drag-task="${window.escAttr(task.id)}" data-cf-drag-date="${dateStr}" style="${isDone ? '' : tCol.cardStyle}" class="p-2 rounded-xl border border-l-4 transition-all flex flex-col gap-1.5 cursor-grab active:cursor-grabbing select-none ${isDone ? 'bg-emerald-50/80 border-emerald-300 border-l-emerald-500' : (isOverdue ? 'ring-1 ring-rose-500' : 'shadow-2xs')}">
                        <div class="flex items-start justify-between gap-1">
                            <span class="text-[11.5px] font-black leading-snug break-words ${isDone ? 'line-through text-slate-400' : 'text-slate-800'}">${isMoved ? `<span title="原定 ${origDate}，單次改期" class="text-teal-700 mr-0.5">↪</span>` : ''}${window.esc(task.title)}</span>
                            <button type="button" onclick="window.openCleanerTaskEditor('${window.jsAttr(task.id)}')" class="p-0.5 text-slate-400 hover:text-blue-600 shrink-0" title="編輯">
                                <i data-lucide="edit-3" class="w-3 h-3"></i>
                            </button>
                        </div>
                        ${task.note ? `<div class="text-[10px] text-slate-500 leading-tight break-words">${window.esc(task.note)}</div>` : ''}
                        <div class="flex items-center justify-between gap-1 pt-0.5">
                            ${isOverdue ? `<span class="px-1 py-0.2 rounded bg-rose-600 text-white text-[9px] font-black">過期${od}日</span>` : (isDone && doneBy ? `<span class="text-[9px] text-emerald-700 font-bold truncate">${window.esc(doneBy)}</span>` : '<span></span>')}
                            <button type="button" onclick="window.toggleCleanerTaskDone('${window.jsAttr(task.id)}', '${dateStr}')"
                                class="px-2 py-0.5 rounded-md text-[10px] font-black border active:scale-95 transition-all shrink-0 ${isDone ? 'bg-emerald-600 text-white border-emerald-700' : 'bg-white hover:bg-emerald-50 text-emerald-700 border-emerald-300'}">
                                ${isDone ? '✔ 已完成' : '✔ 完成'}
                            </button>
                        </div>
                    </div>`;
                };

                mainBodyHtml = `
                    <div class="flex items-center justify-between bg-slate-100 rounded-xl p-1.5 mb-2.5 shrink-0">
                        <button type="button" onclick="window._cfState.weekOffset--; window.renderCleanerFlowModal();" class="px-2.5 py-1 bg-white rounded-lg text-xs font-black text-slate-700 shadow-2xs active:scale-95">◀ 上週</button>
                        <button type="button" onclick="window._cfState.weekOffset=0; window.renderCleanerFlowModal();" class="text-xs font-mono font-black text-slate-800">${weekDates[0].short} ～ ${weekDates[6].short}${st.weekOffset === 0 ? '(本週)' : ''}</button>
                        <button type="button" onclick="window._cfState.weekOffset++; window.renderCleanerFlowModal();" class="px-2.5 py-1 bg-white rounded-lg text-xs font-black text-slate-700 shadow-2xs active:scale-95">下週 ▶</button>
                    </div>
                    <div class="overflow-x-auto pb-2">
                        <div class="grid grid-cols-7 gap-2 min-w-[910px] items-stretch">
                            ${weekDates.map(day => {
                                const dayTasks = tasks.filter(t => window.isCleanerTaskOnDate(t, day.dStr));
                                const doneCnt = dayTasks.filter(t => logs[t.id]?.[day.dStr]?.done).length;
                                return `
<div data-cf-drop-date="${day.dStr}" class="rounded-xl border flex flex-col min-h-[340px] ${day.isToday ? 'border-teal-500 ring-2 ring-teal-200/70 bg-teal-50/40' : 'border-slate-400/70 bg-slate-50/70'} overflow-hidden">
                                    <div class="px-2 py-1.5 border-b ${day.isToday ? 'bg-teal-600 text-white border-teal-600' : 'bg-white text-slate-800 border-slate-300'} flex items-center justify-between shrink-0">
                                        <div class="flex items-center gap-1">
                                            <span class="text-xs font-black">${day.wdName}</span>
                                            <span class="text-[10.5px] font-mono ${day.isToday ? 'text-teal-100' : 'text-slate-500'} font-bold">${day.short}</span>
                                        </div>
                                        <span class="text-[9.5px] font-mono font-black px-1.5 py-0.2 rounded-full ${day.isToday ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'}">${doneCnt}/${dayTasks.length}</span>
                                    </div>
                                    <div class="p-1.5 space-y-1.5 flex-1">
                                        ${dayTasks.length
                                            ? dayTasks.map(t => renderCompactCard(t, day.dStr)).join('')
                                            : '<div class="text-center py-10 text-[10.5px] font-bold text-slate-300">無排程</div>'}
                                    </div>
                                </div>`;
                            }).join('')}
                        </div>
                    </div>`;
} else {
                const y = st.monthYear, m = st.monthIdx;
                const firstWd = new Date(Date.UTC(y, m, 1)).getUTCDay();
                const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
                let cellsHtml = '';
for (let i = 0; i < firstWd; i++) cellsHtml += `<div class="min-h-[112px] bg-slate-100/50 border border-dashed border-slate-300/70 rounded-lg"></div>`;
                for (let d = 1; d <= daysInMonth; d++) {
                    const dStr = `${y}-${pad(m + 1)}-${pad(d)}`;
                    const dTasks = tasks.filter(t => window.isCleanerTaskOnDate(t, dStr));
                    const dDone = dTasks.filter(t => logs[t.id]?.[dStr]?.done).length;
                    const hasOverdue = dStr < todayStr && dTasks.length > dDone;
                    const isSel = st.selectedDate === dStr;
                    const isToday = dStr === todayStr;

                    const badgeHtml = dTasks.length > 0
                        ? `<span class="text-[9px] font-mono font-black px-1 rounded ${dDone === dTasks.length ? 'bg-emerald-500 text-white' : (hasOverdue ? 'bg-rose-500 text-white' : 'bg-teal-600 text-white')}">${dDone}/${dTasks.length}</span>`
                        : '';

                    const taskLinesHtml = dTasks.slice(0, 5).map(t => {
                        const isDone = !!logs[t.id]?.[dStr]?.done;
                        const isOd = !isDone && dStr < todayStr;
                        const isMoved = window._cfIsMovedDate(t.id, dStr);
                        const tCol = window.getCleanerTaskColor(t);
                        const lineCls = isDone
                            ? 'bg-emerald-50 text-emerald-700 line-through border-emerald-300 opacity-75'
                            : `font-bold ${isOd ? 'ring-1 ring-rose-500' : ''}`;
                        const prefix = (isMoved ? '↪' : '') + (isDone ? '✔ ' : (isOd ? '⚠ ' : ''));
                        return `<div data-cf-drag-task="${window.escAttr(t.id)}" data-cf-drag-date="${dStr}" style="${isDone ? '' : tCol.pillStyle}" class="text-[9.5px] leading-tight px-1 py-[1px] rounded border truncate w-full cursor-grab active:cursor-grabbing select-none ${lineCls}">${prefix}${window.esc(t.title)}</div>`;
                    }).join('');
                    const moreHtml = dTasks.length > 5
                        ? `<div class="text-[8.5px] font-mono font-black text-teal-600 text-right leading-none">+${dTasks.length - 5} 項</div>`
                        : '';

                    cellsHtml += `
                    <div role="button" tabindex="0" data-cf-drop-date="${dStr}" onclick="if(Date.now()<(window._cfSuppressClickUntil||0))return; window._cfState.selectedDate = (window._cfState.selectedDate === '${dStr}' ? '' : '${dStr}'); window.renderCleanerFlowModal();"
                        class="min-h-[112px] p-1 rounded-lg border text-left flex flex-col justify-start gap-0.5 cursor-pointer transition-all ${isSel ? 'border-teal-600 ring-2 ring-teal-300 bg-teal-50/70' : (isToday ? 'border-blue-500 ring-1 ring-blue-200 bg-blue-50/40' : 'border-slate-400/70 bg-white hover:bg-slate-50 hover:border-slate-400')}">
                        <div class="flex items-center justify-between w-full mb-0.5 shrink-0">
                            <span class="text-[11px] font-mono font-black ${isToday ? 'text-blue-600' : 'text-slate-700'}">${d}</span>
                            ${badgeHtml}
                        </div>
<div class="w-full space-y-0.5 flex-1 overflow-hidden">
                            ${taskLinesHtml}
                            ${moreHtml}
                        </div>
                    </div>`;
                }

                const renderAllTaskRow = (task) => {
                    const info = window.getCleanerTaskStatus(task, todayStr);
                    const ruleTag = window.getCleanerRuleLabel(task);
                    const tCol = window.getCleanerTaskColor(task);
                    const isOnToday = window.isCleanerTaskOnDate(task, todayStr);

                    let statusBadge = '';
                    if (info.overdueDays > 0) {
                        statusBadge = `<span class="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9.5px] font-black">過期 ${info.overdueDays} 日</span>`;
                    } else if (task.type === 'interval' && info.remainDays > 0) {
                        statusBadge = `<span class="px-1.5 py-0.5 rounded bg-sky-100 text-sky-700 text-[9.5px] font-black">剩 ${info.remainDays} 日</span>`;
                    } else if (isOnToday) {
                        statusBadge = info.doneToday
                            ? `<span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[9.5px] font-black">今日已完成</span>`
                            : `<span class="px-1.5 py-0.5 rounded bg-teal-100 text-teal-700 text-[9.5px] font-black">今日排程</span>`;
                    }

                    return `
                    <div style="${tCol.cardStyle}" class="p-2 rounded-xl border border-l-4 flex items-center justify-between gap-2 transition-all">
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center flex-wrap gap-1">
                                <span class="text-xs font-black text-slate-800">${window.esc(task.title)}</span>
                                <span class="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 border border-slate-200 text-[9.5px] font-bold">${window.esc(ruleTag)}</span>
                                ${statusBadge}
                            </div>
                            ${task.note ? `<div class="text-[10.5px] text-slate-500 mt-0.5">${window.esc(task.note)}</div>` : ''}
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                            <button type="button" onclick="window.openCleanerTaskEditor('${window.jsAttr(task.id)}')" class="p-1.5 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-blue-50" title="編輯">
                                <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
                            </button>
                            <button type="button" onclick="window.deleteCleanerTask('${window.jsAttr(task.id)}')" class="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50" title="刪除">
                                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                            </button>
                        </div>
                    </div>`;
                };

                const selTasks = st.selectedDate ? tasks.filter(t => window.isCleanerTaskOnDate(t, st.selectedDate)) : [];
                const selDetailHtml = st.selectedDate ? `
                    <div class="border-t border-slate-200 pt-2.5 space-y-1.5">
                        <div class="flex items-center justify-between">
                            <div class="text-xs font-black text-slate-800">📅 ${st.selectedDate} 清潔項目（${selTasks.length} 項）</div>
                            <button type="button" onclick="window._cfState.selectedDate=''; window.renderCleanerFlowModal();" class="text-[11px] font-bold text-teal-700 hover:underline">顯示所有任務</button>
                        </div>
                        ${selTasks.length ? selTasks.map(t => renderTaskRow(t, st.selectedDate)).join('') : '<div class="text-center py-4 text-xs font-bold text-slate-400">此日沒有安排清潔流程</div>'}
                    </div>` : `
                    <div class="border-t border-slate-200 pt-2.5 space-y-1.5">
                        <div class="text-xs font-black text-slate-800">📋 所有任務清單（共 ${tasks.length} 項）</div>
                        ${tasks.length ? tasks.map(t => renderAllTaskRow(t)).join('') : '<div class="text-center py-4 text-xs font-bold text-slate-400">尚未建立任何清潔流程任務</div>'}
                    </div>`;
                mainBodyHtml = `
                    <div class="flex items-center justify-between bg-slate-100 rounded-xl p-1.5 mb-2 shrink-0">
                        <button type="button" onclick="window._cfState.monthIdx--; if(window._cfState.monthIdx<0){window._cfState.monthIdx=11;window._cfState.monthYear--;} window.renderCleanerFlowModal();" class="px-2.5 py-1 bg-white rounded-lg text-xs font-black text-slate-700 shadow-2xs">◀ 上月</button>
                        <span class="text-xs font-mono font-black text-slate-800">${y} 年 ${m + 1} 月</span>
                        <button type="button" onclick="window._cfState.monthIdx++; if(window._cfState.monthIdx>11){window._cfState.monthIdx=0;window._cfState.monthYear++;} window.renderCleanerFlowModal();" class="px-2.5 py-1 bg-white rounded-lg text-xs font-black text-slate-700 shadow-2xs">下月 ▶</button>
                    </div>
                    <div class="overflow-x-auto pb-1 mb-3">
                        <div class="min-w-[300px] sm:min-w-[520px]">
                            <div class="grid grid-cols-7 gap-0.5 sm:gap-1 text-center text-[10px] font-black text-slate-500 mb-1">
                                <span class="text-rose-500">日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span class="text-blue-500">六</span>
                            </div>
<div class="grid grid-cols-7 gap-0.5 sm:gap-1">${cellsHtml}</div>
                        </div>
                    </div>
                    ${selDetailHtml}`;
            }

            const widthCls = st.viewMode === 'week'
                ? 'max-w-[96vw] xl:max-w-[1180px]'
                : (st.viewMode === 'month' ? 'max-w-[95vw] sm:max-w-[950px]' : 'max-w-[680px]');
            let card = modal.querySelector('#cfModalCard');

            if (!card) {
                modal.innerHTML = `
                    <div id="cfModalCard" class="bg-[#fdfbf7] rounded-2xl shadow-2xl w-full ${widthCls} h-[94dvh] sm:h-[90dvh] flex flex-col overflow-hidden border-2 border-slate-200 animate-pop-in" onclick="event.stopPropagation()">
                        <header class="px-2.5 sm:px-3.5 py-2 sm:py-2.5 bg-white border-b border-slate-200 flex flex-wrap sm:grid sm:grid-cols-[1fr_auto_1fr] items-center justify-between gap-2 shrink-0">
                            <div class="flex items-center gap-2 min-w-0">
                                <span class="w-7 h-7 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0"><i data-lucide="sparkles" class="w-4 h-4"></i></span>
                                <h3 class="font-black text-sm text-slate-800 truncate">清潔員工作流程</h3>
                            </div>
                            <div class="flex items-center justify-end gap-1.5 shrink-0 sm:order-3">
                                <button type="button" onclick="window.openCleanerTaskEditor()" class="px-2.5 sm:px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-black flex items-center gap-1 active:scale-95 shadow-2xs">
                                    <i data-lucide="plus" class="w-3.5 h-3.5"></i><span class="hidden sm:inline">新增排程</span><span class="sm:hidden">新增</span>
                                </button>
                                <button type="button" onclick="document.getElementById('cleanerFlowModal')?.remove()" class="p-1 text-slate-400 hover:text-slate-600"><i data-lucide="x" class="w-5 h-5"></i></button>
                            </div>
                            <div class="w-full sm:w-auto flex justify-center sm:order-2">
                                <div class="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 shrink-0 w-full sm:w-auto justify-center">
                                    <button type="button" data-cf-mode="day" onclick="window._cfState.viewMode='day'; window.renderCleanerFlowModal();" class="flex-1 sm:flex-initial px-3 sm:px-2.5 py-1 sm:py-0.5 rounded-md text-[11px] font-black">每日</button>
                                    <button type="button" data-cf-mode="week" onclick="window._cfState.viewMode='week'; window.renderCleanerFlowModal();" class="flex-1 sm:flex-initial px-3 sm:px-2.5 py-1 sm:py-0.5 rounded-md text-[11px] font-black">每週</button>
                                    <button type="button" data-cf-mode="month" onclick="window._cfState.viewMode='month'; window.renderCleanerFlowModal();" class="flex-1 sm:flex-initial px-3 sm:px-2.5 py-1 sm:py-0.5 rounded-md text-[11px] font-black">每月</button>
                                </div>
                            </div>
                        </header>
                        <div id="cfSearchBar" class="px-2.5 sm:px-3.5 py-2 bg-slate-50/90 border-b border-slate-200 shrink-0">
                            <div class="relative flex items-center">
                                <i data-lucide="search" class="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none"></i>
                                <input id="cfSearchInput" type="text" value="${window.escAttr(st.searchQuery || '')}"
                                    oninput="window.setCleanerFlowSearch(this.value)"
                                    placeholder="搜尋清潔項目名稱、備註或排程規則（例：洗地、隔塵網、每月）..."
                                    class="w-full bg-white border border-slate-300 rounded-xl pl-8 pr-8 py-1.5 text-xs font-bold text-slate-800 placeholder-slate-400 focus:border-teal-500 focus:outline-none">
                                <button id="cfSearchClearBtn" type="button" onclick="window.setCleanerFlowSearch('')"
                                    class="${st.searchQuery ? '' : 'hidden'} absolute right-2 text-slate-400 hover:text-slate-600 p-0.5 rounded">
                                    <i data-lucide="x" class="w-3.5 h-3.5"></i>
                                </button>
                            </div>
                        </div>
                        <div id="cfModalBody" class="flex-1 overflow-y-auto p-2.5 sm:p-3 space-y-2.5"></div>
                    </div>`;
                card = modal.querySelector('#cfModalCard');
                if (window.lucide) lucide.createIcons({ root: card });
            } else {
                card.className = `bg-[#fdfbf7] rounded-2xl shadow-2xl w-full ${widthCls} h-[94dvh] sm:h-[90dvh] flex flex-col overflow-hidden border-2 border-slate-200`;
            }

            card.querySelectorAll('[data-cf-mode]').forEach(btn => {
                const isAct = btn.dataset.cfMode === st.viewMode;
                btn.className = `flex-1 sm:flex-initial px-3 sm:px-2.5 py-1 sm:py-0.5 rounded-md text-[11px] font-black transition-colors ${isAct ? 'bg-teal-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'}`;
            });

            const clrBtn = card.querySelector('#cfSearchClearBtn');
            if (clrBtn) clrBtn.classList.toggle('hidden', !q);

            const bodyEl = card.querySelector('#cfModalBody');
            if (bodyEl) {
                const nextBodyHtml = `${searchResultHtml}${overdueBannerHtml}${mainBodyHtml}`;
                if (bodyEl._renderSig !== nextBodyHtml) {
                    const prevScroll = bodyEl.scrollTop;
                    bodyEl._renderSig = nextBodyHtml;
                    bodyEl.innerHTML = nextBodyHtml;
                    bodyEl.scrollTop = prevScroll;
                    if (window.lucide) lucide.createIcons({ root: bodyEl });
                    window.initCleanerFlowDrag(bodyEl);
                }

                if (window._cfJustDropped && (Date.now() - window._cfJustDropped.at) < 1200) {
                    const { taskId, dateStr } = window._cfJustDropped;
                    window._cfJustDropped = null;
                    const landed = bodyEl.querySelector(`[data-cf-drag-task="${CSS.escape(taskId)}"][data-cf-drag-date="${CSS.escape(dateStr)}"]`);
                    if (landed && landed.animate) {
                        landed.animate(
                            [
                                { transform: 'scale(0.9)', opacity: 0.5 },
                                { transform: 'scale(1.05)', opacity: 1 },
                                { transform: 'scale(1)', opacity: 1 }
                            ],
                            { duration: 240, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
                        );
                    }
                }
            }
            } finally {
                window._cfRenderStatusCache = null;
            }
        };

        window.openCleanerTaskEditor = (taskId = null) => {
            if (!_requireCleanerFlowAccess()) return;
            document.getElementById('cleanerTaskEditModal')?.remove();
            const existing = taskId ? (window.cleanerFlowData.tasks || []).find(t => t.id === taskId) : null;
            const todayStr = getTodayDateStr();
            const curType = existing?.type || '';
            const curRepeat = existing ? (existing.repeatMode || (existing.type === 'date' ? 'once' : 'repeat')) : '';
            const curWds = existing?.weekdays || [];
            const curMonthDays = existing?.monthDays || [];
            const curColor = /^#[0-9a-fA-F]{6}$/.test(existing?.color || '') ? existing.color.toLowerCase() : '';
            const colorSwatchButtons = window.CLEANER_TASK_COLOR_PRESETS.map(hex => `
                <button type="button" data-cf-swatch="${hex}" onclick="window.selectCleanerTaskColor('${hex}')"
                    style="background-color:${hex};"
                    class="w-6 h-6 rounded-full border-2 border-white shadow-xs transition-transform active:scale-90 ${curColor.toLowerCase() === hex.toLowerCase() ? 'ring-2 ring-slate-900 scale-110' : 'hover:scale-105'}"
                    title="${hex}"></button>`).join('');

            const wdButtons = [
                { v: 1, l: '一' }, { v: 2, l: '二' }, { v: 3, l: '三' }, { v: 4, l: '四' },
                { v: 5, l: '五' }, { v: 6, l: '六' }, { v: 0, l: '日' }
            ].map(w => `
                <label class="flex-1 text-center cursor-pointer select-none">
                    <input type="checkbox" class="cf-wd-chk hidden peer" value="${w.v}" ${curWds.includes(w.v) ? 'checked' : ''}>
                    <span class="block py-1.5 rounded-lg border text-xs font-black bg-white text-slate-600 border-slate-300 peer-checked:bg-teal-600 peer-checked:text-white peer-checked:border-teal-600">${w.l}</span>
                </label>`).join('');

            const monthDayButtons = Array.from({ length: 31 }, (_, i) => i + 1).map(d => `
                <label class="text-center cursor-pointer select-none">
                    <input type="checkbox" class="cf-md-chk hidden peer" value="${d}" onchange="window.updateCleanerRepeatHint()" ${curMonthDays.includes(d) ? 'checked' : ''}>
                    <span class="block py-1 rounded-md border text-[11px] font-mono font-black bg-white text-slate-600 border-slate-300 peer-checked:bg-teal-600 peer-checked:text-white peer-checked:border-teal-600 transition-colors">${d}</span>
                </label>`).join('');

            const html = `
            <div id="cleanerTaskEditModal" class="fixed inset-0 bg-slate-900/70 backdrop-blur-xs z-[1600] flex items-center justify-center p-3 sm:p-4" onclick="if(event.target===this)this.remove()">
                <div class="bg-white rounded-2xl p-4 w-full max-w-[340px] max-h-[90dvh] overflow-y-auto shadow-2xl space-y-3 animate-pop-in" onclick="event.stopPropagation()">
                    <div class="flex items-center justify-between border-b pb-2">
                        <h3 class="font-black text-sm text-slate-800">${existing ? '編輯清潔排程' : '新增清潔排程'}</h3>
                        <button type="button" onclick="document.getElementById('cleanerTaskEditModal')?.remove()" class="text-slate-400 hover:text-slate-600">✕</button>
                    </div>
                    <div class="space-y-2.5 text-xs">
                        <div>
                            <label class="font-bold text-slate-500 block mb-1">清潔項目名稱</label>
                            <input id="cfEditTitle" type="text" value="${window.escAttr(existing?.title || '')}" placeholder="例：魚檔高壓洗地、清洗冷氣隔塵網" class="w-full border border-slate-300 rounded-lg p-2 font-bold">
                        </div>
<div>
                            <label class="font-bold text-slate-500 block mb-1">備註 / 負責區域（選填）</label>
                            <input id="cfEditNote" type="text" value="${window.escAttr(existing?.note || '')}" placeholder="例：一樓＋花園仔男廁" class="w-full border border-slate-300 rounded-lg p-2">
                        </div>
                        <div>
                            <div class="flex items-center justify-between mb-1">
                                <label class="font-bold text-slate-500">標籤顏色（選填，不選自動配色）</label>
                                <button type="button" id="cfColorClearBtn" onclick="window.selectCleanerTaskColor('')" class="text-[10.5px] font-bold text-slate-400 hover:text-rose-600 ${curColor ? '' : 'hidden'}">重設為自動</button>
                            </div>
                            <input type="hidden" id="cfEditColor" value="${window.escAttr(curColor)}">
                            <div class="flex items-center flex-wrap gap-1.5 p-2 rounded-lg border border-slate-200 bg-slate-50/70">
                                ${colorSwatchButtons}
                                <label class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-slate-300 bg-white text-[10.5px] font-black text-slate-700 cursor-pointer hover:bg-slate-100 active:scale-95 transition-all" title="開啟調色盤自定任意顏色">
                                    <span id="cfCustomColorDot" class="w-3 h-3 rounded-full border border-slate-300 inline-block" style="background:${curColor || 'conic-gradient(red,yellow,lime,aqua,blue,magenta,red)'};"></span>
                                    <span>自定</span>
                                    <input type="color" id="cfEditColorPicker" value="${curColor || '#2563eb'}" oninput="window.selectCleanerTaskColor(this.value)" class="sr-only">
                                </label>
                            </div>
                        </div>
                        <div>
                            <label class="font-bold text-slate-500 block mb-1">排程模式</label>
                            <select id="cfEditType" onchange="window.toggleCleanerEditorFields()" class="w-full border border-slate-300 rounded-lg p-2 font-bold bg-slate-50">
                                <option value="" ${!curType ? 'selected' : ''}>-- 請選擇排程模式 --</option>
                                <option value="weekday" ${curType === 'weekday' ? 'selected' : ''}>指定星期幾</option>
                                <option value="monthly" ${curType === 'monthly' ? 'selected' : ''}>每月幾號</option>
                                <option value="date" ${curType === 'date' ? 'selected' : ''}>指定日期</option>
                                <option value="interval" ${curType === 'interval' ? 'selected' : ''}>倒數每 N 天一次</option>
                            </select>
                        </div>
                        <div>
                            <label class="font-bold text-slate-500 block mb-1">單次 / 循環</label>
                            <div class="grid grid-cols-2 gap-1.5">
                                <label class="cursor-pointer select-none">
                                    <input type="radio" name="cfRepeatMode" value="once" onchange="window.updateCleanerRepeatHint()" class="hidden peer" ${curRepeat === 'once' ? 'checked' : ''}>
                                    <span class="block text-center py-1.5 rounded-lg border text-xs font-black bg-white text-slate-600 border-slate-300 peer-checked:bg-amber-500 peer-checked:text-white peer-checked:border-amber-500 transition-colors">單次</span>
                                </label>
                                <label class="cursor-pointer select-none">
                                    <input type="radio" name="cfRepeatMode" value="repeat" onchange="window.updateCleanerRepeatHint()" class="hidden peer" ${curRepeat === 'repeat' ? 'checked' : ''}>
                                    <span class="block text-center py-1.5 rounded-lg border text-xs font-black bg-white text-slate-600 border-slate-300 peer-checked:bg-teal-600 peer-checked:text-white peer-checked:border-teal-600 transition-colors">循環</span>
                                </label>
                            </div>
                            <div id="cfRepeatHint" class="text-[10.5px] font-bold text-slate-500 mt-1"></div>
                        </div>
                        <div id="cfFieldWeekday" class="${curType === 'weekday' ? '' : 'hidden'}">
                            <label class="font-bold text-slate-500 block mb-1">選擇星期（可複選）</label>
                            <div class="flex gap-1">${wdButtons}</div>
                        </div>
                        <div id="cfFieldMonthly" class="${curType === 'monthly' ? '' : 'hidden'}">
                            <label class="font-bold text-slate-500 block mb-1">選擇每月幾號（可複選，遇小月自動對齊月底）</label>
                            <div class="grid grid-cols-7 gap-1">${monthDayButtons}</div>
                        </div>
                        <div id="cfFieldDate" class="${curType === 'date' ? '' : 'hidden'}">
                            <label class="font-bold text-slate-500 block mb-1">指定執行日期</label>
                            <input id="cfEditDate" type="date" value="${window.escAttr(existing?.date || '')}" onchange="window.updateCleanerRepeatHint()" class="w-full border border-slate-300 rounded-lg p-2 font-mono font-bold text-center">
                        </div>
                        <div id="cfFieldInterval" class="${curType === 'interval' ? '' : 'hidden'} space-y-2">
                            <div class="flex gap-2">
                                <div class="flex-1">
                                    <label class="font-bold text-slate-500 block mb-1">每隔幾天一次</label>
                                    <input id="cfEditInterval" type="number" min="1" max="365" placeholder="例：7" value="${window.escAttr(existing?.intervalDays ?? '')}" oninput="window.updateCleanerRepeatHint()" class="w-full border border-slate-300 rounded-lg p-2 font-mono font-bold text-center">
                                </div>
                                <div class="flex-1">
                                    <label class="font-bold text-slate-500 block mb-1">起始／下次日期</label>
                                    <input id="cfEditStartDate" type="date" value="${window.escAttr(existing?.startDate || '')}" class="w-full border border-slate-300 rounded-lg p-2 font-mono font-bold text-center">
                                </div>
                            </div>
                        </div>
                    </div>
                    <div class="pt-2 border-t flex items-center justify-between">
                        ${existing ? `<button type="button" onclick="window.deleteCleanerTask('${window.jsAttr(existing.id)}')" class="px-2.5 py-1.5 bg-rose-50 text-rose-600 rounded-lg text-xs font-bold">刪除</button>` : '<div></div>'}
                        <div class="flex gap-1.5">
                            <button type="button" onclick="document.getElementById('cleanerTaskEditModal')?.remove()" class="px-3 py-1.5 bg-slate-100 text-slate-600 rounded-lg text-xs font-bold">取消</button>
                            <button type="button" onclick="window.saveCleanerTaskEditor('${existing ? window.jsAttr(existing.id) : ''}')" class="px-4 py-1.5 bg-teal-600 text-white rounded-lg text-xs font-black">儲存</button>
                        </div>
                    </div>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', html);
            window.updateCleanerRepeatHint();
        };

        window.updateCleanerRepeatHint = () => {
            const hint = $('cfRepeatHint');
            if (!hint) return;
            const t = $('cfEditType')?.value || '';
            const mode = document.querySelector('input[name="cfRepeatMode"]:checked')?.value || '';
            if (!t) { hint.textContent = '請先選擇排程模式'; return; }
            if (!mode) { hint.textContent = '請選擇「單次」或「循環」'; return; }
            if (t === 'date') {
                const rawD = $('cfEditDate')?.value || '';
                const dNum = rawD ? Number(rawD.split('-')[2]) : null;
                hint.textContent = mode === 'once' ? '僅在指定日期執行一次' : (dNum ? `每月 ${dNum} 日自動循環執行` : '每月同日自動循環執行');
            } else if (t === 'monthly') {
                const picked = Array.from(document.querySelectorAll('.cf-md-chk:checked')).map(el => Number(el.value)).sort((a, b) => a - b);
                const dText = picked.length ? picked.join('、') + ' 號' : '未選擇';
                hint.textContent = mode === 'once' ? `僅最近一個月內（${dText}）執行一次` : `每月 ${dText} 固定循環執行`;
            } else if (t === 'interval') {
                const n = parseInt($('cfEditInterval')?.value, 10);
                hint.textContent = mode === 'once' ? '執行完成一次後即結束，不再循環' : `每次完成後每隔 ${n > 0 ? n : 'N'} 天自動循環`;
            } else {
                hint.textContent = mode === 'once' ? '僅本週內所選星期執行一次' : '每週所選星期固定循環執行';
            }
        };

        window.toggleCleanerEditorFields = () => {
            const t = $('cfEditType')?.value || '';
            $('cfFieldWeekday')?.classList.toggle('hidden', t !== 'weekday');
            $('cfFieldMonthly')?.classList.toggle('hidden', t !== 'monthly');
            $('cfFieldDate')?.classList.toggle('hidden', t !== 'date');
            $('cfFieldInterval')?.classList.toggle('hidden', t !== 'interval');
            window.updateCleanerRepeatHint();
        };

window.selectCleanerTaskColor = (hex) => {
            const val = /^#[0-9a-fA-F]{6}$/.test(hex || '') ? hex.toLowerCase() : '';
            const hidden = $('cfEditColor');
            if (hidden) hidden.value = val;
            const picker = $('cfEditColorPicker');
            if (picker && val) picker.value = val;
            const dot = $('cfCustomColorDot');
            if (dot) dot.style.background = val || 'conic-gradient(red,yellow,lime,aqua,blue,magenta,red)';
            const clearBtn = $('cfColorClearBtn');
            if (clearBtn) clearBtn.classList.toggle('hidden', !val);

            document.querySelectorAll('[data-cf-swatch]').forEach(btn => {
                const isSel = val && btn.dataset.cfSwatch.toLowerCase() === val;
                btn.classList.toggle('ring-2', isSel);
                btn.classList.toggle('ring-slate-900', isSel);
                btn.classList.toggle('scale-110', isSel);
            });
        };

        window.saveCleanerTaskEditor = (taskId = '') => {
            if (!_requireCleanerFlowAccess()) return;
            const title = ($('cfEditTitle')?.value || '').trim();
            if (!title) return window.showToast('請輸入清潔項目名稱', true);
            const note = ($('cfEditNote')?.value || '').trim();
            const rawColor = ($('cfEditColor')?.value || '').trim();
            const color = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor.toLowerCase() : '';
            const type = $('cfEditType')?.value || '';
            if (!type) return window.showToast('請選擇排程模式', true);
            const repeatMode = document.querySelector('input[name="cfRepeatMode"]:checked')?.value || '';
            if (!repeatMode) return window.showToast('請選擇「單次」或「循環」', true);

            const weekdays = Array.from(document.querySelectorAll('.cf-wd-chk:checked')).map(el => Number(el.value));
            const monthDays = Array.from(document.querySelectorAll('.cf-md-chk:checked')).map(el => Number(el.value)).sort((a, b) => a - b);
            const date = ($('cfEditDate')?.value || '').trim();
            const parsedInterval = parseInt($('cfEditInterval')?.value, 10);
            const startDate = ($('cfEditStartDate')?.value || '').trim();

            if (type === 'weekday' && !weekdays.length) return window.showToast('請至少勾選一天星期', true);
            if (type === 'monthly' && !monthDays.length) return window.showToast('請至少選擇一個日期（1～31號）', true);
            if (type === 'date' && !date) return window.showToast('請選擇指定執行日期', true);
            if (type === 'interval' && (!parsedInterval || parsedInterval < 1 || !startDate)) {
                return window.showToast('請填寫間隔天數與起始日期', true);
            }
            const intervalDays = type === 'interval' ? parsedInterval : null;

            const tasks = window.cleanerFlowData.tasks || [];
            if (taskId) {
                const idx = tasks.findIndex(t => t.id === taskId);
                if (idx >= 0) tasks[idx] = { ...tasks[idx], title, note, color, type, repeatMode, weekdays, monthDays, date, intervalDays, startDate };
            } else {
                tasks.push({ id: 'cf_' + Date.now(), title, note, color, type, repeatMode, weekdays, monthDays, date, intervalDays, startDate, createdDate: getTodayDateStr() });
            }
            window.cleanerFlowData.tasks = tasks;
            window.saveCleanerFlowData();
            document.getElementById('cleanerTaskEditModal')?.remove();
            window.renderCleanerFlowModal();
            window.showToast('✅ 已儲存清潔排程');
        };

        window.deleteCleanerTask = (taskId) => {
            if (!_requireCleanerFlowAccess()) return;
            if (!window.isAdminUnlocked?.()) {
                if (typeof window.openAdminAuthModal === 'function') {
                    window.openAdminAuthModal({
                        title: '管理員驗證（刪除清潔排程項目）',
                        forcePrompt: true,
                        onSuccess: () => window.deleteCleanerTask(taskId)
                    });
                } else {
                    window.showToast?.('🔒 刪除清潔排程項目僅限管理員操作', true);
                }
                return;
            }
            const target = (window.cleanerFlowData.tasks || []).find(t => t.id === taskId);
            window.showConfirm('刪除排程', '確定要刪除這個清潔流程項目嗎？', () => {
window.cleanerFlowData.tasks = (window.cleanerFlowData.tasks || []).filter(t => t.id !== taskId);
                if (window.cleanerFlowData.logs) delete window.cleanerFlowData.logs[taskId];
                if (window.cleanerFlowData.moves) delete window.cleanerFlowData.moves[taskId];
                window.saveCleanerFlowData();
                window.writeGalleryLog?.('刪除清潔排程', target ? target.title : String(taskId));
                document.getElementById('cleanerTaskEditModal')?.remove();
                window.renderCleanerFlowModal();
                window.showToast('🗑️ 已刪除排程');
            });
        };

