        // Fail-Closed 權限守衛（時間軸 / 備忘錄 / 客服值班 / 企微提醒）
        const _canAccessTabTM = (tabKey) => {
            if (window.isAdminUnlocked?.()) return true;
            const vis = typeof window.getEffectiveTabVisibilityForCurrentUser === 'function'
                ? window.getEffectiveTabVisibilityForCurrentUser()
                : null;
            return !!(vis && vis[tabKey] === true);
        };

        const _requireTabTM = (tabKey, silent = false) => {
            if (_canAccessTabTM(tabKey)) return true;
            if (!silent) window.showToast?.('🔒 此功能未開放權限', true);
            return false;
        };

        const _requireAdminTM = (title, onSuccess) => {
            if (window.isAdminUnlocked?.()) return true;
            if (typeof window.openAdminAuthModal === 'function' && typeof onSuccess === 'function') {
                window.openAdminAuthModal({ title, forcePrompt: true, onSuccess });
            } else {
                window.showToast?.('🔒 此操作僅限管理員執行', true);
            }
            return false;
        };

        const _canManageWecomReminders = () => {
            if (window.isAdminUnlocked?.()) return true;
            return typeof window.canCurrentUserUseSettingsMenu === 'function'
                ? window.canCurrentUserUseSettingsMenu('wecomReminder') === true
                : true;
        };

        const _requireWecomAdmin = (silent = false) => {
            if (_canManageWecomReminders()) return true;
            if (!silent) window.showToast?.('🔒 此功能未開放權限', true);
            return false;
        };

        const _canAccessCsDuty = () => {
            if (window.isAdminUnlocked?.()) return true;
            return typeof window.canCurrentUserViewCsMap === 'function'
                && window.canCurrentUserViewCsMap() === true;
        };

        window.toggleTask = async (taskId) => {
            if (!_requireTabTM('timeline')) return;
            window.saveStateSnapshot();
            taskCompletionState[taskId] = !taskCompletionState[taskId];
            safeSetLocal('work_cache_task_states', taskCompletionState);
            syncConfig('task_states', { states: taskCompletionState }, true);
            window.scheduleDashboardUpdate?.();
        };

        window.deleteTaskCard = (taskId, e, onConfirmed = null) => {
            if (e) e.stopPropagation();
            if (!_requireTabTM('timeline')) return;
            if (!_requireAdminTM('管理員驗證（刪除時間軸任務卡片）', () => window.deleteTaskCard(taskId, null, onConfirmed))) return;
            const t = dailyScheduleData.find(x => String(x.id) === String(taskId));
            const label = t?.title ? `「${t.title}」` : '這張動態任務卡片';
            window.showConfirm('刪除動態任務', `確定要刪除 ${label} 嗎？`, () => {
                dailyScheduleData = dailyScheduleData.filter(x => String(x.id) !== String(taskId));
                delete taskCompletionState[taskId]; delete subTaskCompletionState[taskId];
                safeSetLocal('work_cache_schedule', dailyScheduleData);
                safeSetLocal('work_cache_task_states', taskCompletionState);
                safeSetLocal('work_cache_subtask_states', subTaskCompletionState);
                syncConfig('schedule', { tasks: dailyScheduleData });
                syncConfig('task_states', { states: taskCompletionState });
                onConfirmed?.();
                if (!$('timelinePage')?.classList.contains('hidden')) window.renderTimeline(false);
                window.scheduleDashboardUpdate?.();
                window.showToast("卡片已刪除");
            });
        };

        window.getGroupColor = (g) => ({ A: 'bg-pink-50 text-pink-600 border-pink-200', B: 'bg-blue-50 text-blue-600 border-blue-200', C: 'bg-emerald-50 text-emerald-600 border-emerald-200' }[g] || 'bg-slate-50 text-slate-600 border-slate-200');


        window.completeTimelineTask = (taskId, e) => {
            if (e) e.stopPropagation();
            if (!_requireTabTM('timeline')) return;
            if (window._isTogglingTask) return;
            window._isTogglingTask = true;

            const clickedBtn = e?.currentTarget;
            const card = clickedBtn?.closest('.timeline-card');
            const page = $('timelinePage');
            
            const origClientY = clickedBtn ? clickedBtn.getBoundingClientRect().top : null;

            const currentWrapper = clickedBtn?.closest('.timeline-wrapper');
            let nextTaskId = null;
            if (currentWrapper) {
                let nextWrapper = currentWrapper.nextElementSibling;
                while (nextWrapper) {
                    if (nextWrapper.classList.contains('timeline-wrapper')) {
                        nextTaskId = nextWrapper.dataset.taskId;
                        break;
                    }
                    nextWrapper = nextWrapper.nextElementSibling;
                }
            }

            if (card) {
                card.style.transition = 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)';
                card.style.transform = 'translateY(-4px) scale(0.98)';
                card.style.opacity = '0.5';
            }

            setTimeout(() => {
                try {
                    window.toggleTask(taskId);
                    if (page && !page.classList.contains('hidden')) {
                        window.renderTimeline(false);

                        if (nextTaskId && origClientY !== null) {
                            requestAnimationFrame(() => {
                                const nextBtn = document.querySelector(`#tl-task-wrapper-${nextTaskId} button`);
                                if (nextBtn) {
                                    const newClientY = nextBtn.getBoundingClientRect().top;
                                    const diffY = newClientY - origClientY;
                                    page.scrollBy({
                                        top: diffY,
                                        behavior: 'smooth'
                                    });
                                }
                            });
                        }
                    }
                } finally {
                    window._isTogglingTask = false;
                }
            }, 250);
        };

window.editTimelineTask = (taskId, eOrIsNew, draftTask = null) => {
            if (eOrIsNew && typeof eOrIsNew === 'object' && eOrIsNew.stopPropagation) {
                eOrIsNew.stopPropagation();
            }
            if (!_requireTabTM('timeline')) return;
            if (!_requireAdminTM('管理員驗證（編輯時間軸任務）', () => window.editTimelineTask(taskId, eOrIsNew === true, draftTask))) return;
            const isNew = eOrIsNew === true;
            const t = draftTask || dailyScheduleData.find(x => String(x.id) === String(taskId));
            if (!t) return;

            document.getElementById('timelineEditModal')?.remove();
            const safeId = window.jsAttr(String(t.id));
            const curGroup = t.group || '';
            const curDesc = (t.content && t.content !== '點擊編輯...') ? t.content : (t.note || '');

            const modalHtml = `
            <div id="timelineEditModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9999] flex flex-col items-center justify-center p-3 sm:p-4" onclick="if(event.target === this) this.remove();">
                <div class="bg-white rounded-2xl p-4 sm:p-5 w-full max-w-[340px] max-h-[90dvh] overflow-y-auto scrollbar-hide shadow-2xl relative animate-pop-in" onclick="event.stopPropagation()">
                    <div class="flex items-center justify-between pb-2.5 mb-3 border-b border-slate-100">
                        <h3 class="font-bold text-base text-slate-800 flex items-center">
                            <i data-lucide="edit-3" class="w-4 h-4 mr-2 text-blue-500"></i>${isNew ? '新增動態任務' : '修改動態任務'}
                        </h3>
                        <button type="button" onclick="document.getElementById('timelineEditModal')?.remove()" class="text-slate-400 hover:text-slate-600 p-1">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </div>
                    <div class="space-y-3">
                        <div>
                            <label class="text-[11px] font-bold text-slate-500 block mb-1">任務標題</label>
                            <input type="text" id="tlEditTitle" value="${window.escAttr ? window.escAttr(t.title || '') : window.esc(t.title || '')}" placeholder="輸入任務名稱..." class="w-full border border-slate-300 rounded-xl p-2 text-sm font-bold text-slate-800 focus:border-blue-500 focus:outline-none text-center">
                        </div>
                        <div class="flex gap-2">
                            <div class="flex-1">
                                <label class="text-[11px] font-bold text-slate-500 block mb-1">開始時間</label>
                                <input type="time" id="tlEditStart" value="${window.esc(t.start || '09:00')}" class="w-full border border-slate-300 rounded-xl p-2 text-xs font-mono font-bold text-slate-800 focus:border-blue-500 focus:outline-none text-center">
                            </div>
                            <div class="flex-1">
                                <label class="text-[11px] font-bold text-slate-500 block mb-1">結束時間</label>
                                <input type="time" id="tlEditEnd" value="${window.esc(t.end || '10:00')}" class="w-full border border-slate-300 rounded-xl p-2 text-xs font-mono font-bold text-slate-800 focus:border-blue-500 focus:outline-none text-center">
                            </div>
                        </div>
                        <div>
                            <label class="text-[11px] font-bold text-slate-500 block mb-1">所屬組別</label>
                            <select id="tlEditGroup" class="w-full border border-slate-300 rounded-xl p-2 text-xs font-bold text-slate-700 bg-slate-50 focus:border-blue-500 focus:outline-none text-center">
                                <option value="" ${curGroup === '' ? 'selected' : ''}>無指定組別</option>
                                <option value="A" ${curGroup === 'A' ? 'selected' : ''}>A 組</option>
                                <option value="B" ${curGroup === 'B' ? 'selected' : ''}>B 組</option>
                                <option value="C" ${curGroup === 'C' ? 'selected' : ''}>C 組</option>
                            </select>
                        </div>
                        <div>
                            <label class="text-[11px] font-bold text-slate-500 block mb-1">詳細內容 / 備註 (選填)</label>
                            <textarea id="tlEditContent" placeholder="輸入任務補充說明..." class="w-full border border-slate-300 rounded-xl p-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-none h-20 resize-none">${window.esc(curDesc)}</textarea>
                        </div>
                    </div>
                    <div class="mt-4 pt-3 border-t border-slate-100 flex ${isNew ? 'justify-end' : 'justify-between'} items-center">
                        ${isNew ? '' : `<button type="button" onclick="window.deleteTaskCard('${safeId}', event, () => document.getElementById('timelineEditModal')?.remove());" class="text-red-500 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-xl text-xs font-bold active:scale-95 transition-all">刪除卡片</button>`}
                        <div class="space-x-1.5 flex">
                            <button type="button" onclick="document.getElementById('timelineEditModal')?.remove()" class="px-3 py-1.5 bg-slate-100 text-slate-600 rounded-xl text-xs font-bold">取消</button>
                            <button type="button" onclick="window.saveTimelineTaskEdit('${safeId}')" class="px-4 py-1.5 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-xs font-bold shadow-sm active:scale-95">儲存</button>
                        </div>
                    </div>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
            const modalEl = document.getElementById('timelineEditModal');
            if (window.lucide && modalEl) lucide.createIcons({ root: modalEl });
        };

        window.saveTimelineTaskEdit = (taskId) => {
            if (!_requireTabTM('timeline')) return;
            if (!window.isAdminUnlocked?.()) return window.showToast?.('🔒 儲存時間軸任務僅限管理員操作', true);
            const title = ($('tlEditTitle')?.value || '').trim();
            const start = ($('tlEditStart')?.value || '').trim();
            const end = ($('tlEditEnd')?.value || '').trim();
            const group = $('tlEditGroup')?.value || '';
            const content = ($('tlEditContent')?.value || '').trim();

            if (!title) return window.showToast('⚠️ 請填寫任務標題', true);
            if (!start || !end) return window.showToast('⚠️ 請設定開始與結束時間', true);
            if (parseTime(end) <= parseTime(start)) return window.showToast('⚠️ 結束時間必須晚於開始時間', true);

            let t = dailyScheduleData.find(x => String(x.id) === String(taskId));
            const isAdding = !t;
            if (isAdding) {
                t = { id: String(taskId), start, end, title, content, note: content, group, subSteps: [] };
                dailyScheduleData.push(t);
            } else {
                t.title = title;
                t.start = start;
                t.end = end;
                t.group = group;
                t.content = content;
                t.note = content;
            }

            safeSetLocal('work_cache_schedule', dailyScheduleData);
            syncConfig('schedule', { tasks: dailyScheduleData });
            document.getElementById('timelineEditModal')?.remove();
            if (!$('timelinePage')?.classList.contains('hidden')) window.renderTimeline(false);
            window.scheduleDashboardUpdate?.();
            window.showToast(isAdding ? '✅ 已新增動態任務' : '✅ 已更新動態任務');
        };

        window._lastTlCardTapId = '';
        window._lastTlCardTapTime = 0;
        window.onTimelineCardClick = (taskId, e) => {
            if (e) e.stopPropagation();
            const now = Date.now();
            const idStr = String(taskId);
            if (window._lastTlCardTapId === idStr && (now - window._lastTlCardTapTime) < 380) {
                window._lastTlCardTapId = '';
                window._lastTlCardTapTime = 0;
                window.editTimelineTask(taskId, e);
            } else {
                window._lastTlCardTapId = idStr;
                window._lastTlCardTapTime = now;
            }
        };

        window.addTimelineTask = () => {
            if (!_requireTabTM('timeline')) return;
            if (!_requireAdminTM('管理員驗證（新增時間軸任務）', () => window.addTimelineTask())) return;
            const { time: startStr } = getNowInputStrs();
            const later = new Date(window.getNow().getTime() + 1800000), endStr = `${pad(later.getHours())}:${pad(later.getMinutes())}`;
            const newId = 't_' + Date.now();
            const draftTask = { id: newId, start: startStr, end: endStr, title: '', content: '', note: '', group: '', subSteps: [] };
            window.editTimelineTask(newId, true, draftTask);
        };

window.updateConveyorBelt = () => {
            if ($('timelinePage').classList.contains('hidden') || window._isTogglingTask) return;
            const now = window.getNow(); let prev = now, needReRender = false;
            document.querySelectorAll('.active-task').forEach(w => {
                const status = calculateTaskStatus(w.dataset.start, w.dataset.end); if (status.state !== 'active') { needReRender = true; return; }
                const st = parseTime(w.dataset.start), et = parseTime(w.dataset.end), p = Math.min(1, Math.max(0, (now - st) / Math.max(1, et - st)));
                const tEl = w.querySelector('.time-text');
                const pStep = Math.round(p * 100);
                const sig = `a_${status.text}_${pStep}`;
                if (tEl && tEl.dataset.lastSig !== sig) {
                    tEl.dataset.lastSig = sig;
                    const txtSpan = tEl.querySelector('[data-tl-active-txt]');
                    const arcEl = tEl.querySelector('[data-tl-active-arc]');
                    if (txtSpan && arcEl) {
                        arcEl.setAttribute('stroke-dashoffset', (251.2 * pStep / 100).toFixed(1));
                        txtSpan.textContent = `當前任務 (${status.text.replace('進行中 (', '').replace(')', '')})`;
                    } else {
                        tEl.innerHTML = `<span class="text-green-600 font-bold flex items-center"><svg class="w-3.5 h-3.5 mr-1.5 shrink-0 transform -rotate-90 drop-shadow-sm" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="none" stroke="#dcfce7" stroke-width="16"></circle><circle data-tl-active-arc cx="50" cy="50" r="40" fill="none" stroke="#16a34a" stroke-width="16" stroke-dasharray="251.2" stroke-dashoffset="${(251.2 * pStep / 100).toFixed(1)}" stroke-linecap="round"></circle></svg><span data-tl-active-txt>當前任務 (${status.text.replace('進行中 (', '').replace(')', '')})</span></span>`;
                    }
                }
                prev = now;
            });
            if (needReRender) { window.renderTimeline(false); return; }
            document.querySelectorAll('.conveyor-task').forEach(w => {
                const status = calculateTaskStatus(w.dataset.start, w.dataset.end); if (status.state !== 'waiting') { needReRender = true; return; }
                const st = parseTime(w.dataset.start);
                const targetMarginNum = Math.round(Math.min(8 + Math.max(0, (st - prev) / 60000) * 0.1, 16));
                const nextMargin = `${targetMarginNum}px`;
                if (w.style.marginTop !== nextMargin) w.style.marginTop = nextMargin;
                const tEl = w.querySelector('.time-text');
                const sig = `w_${status.text}`;
                if (tEl && tEl.dataset.lastSig !== sig) {
                    tEl.dataset.lastSig = sig;
                    const txtSpan = tEl.querySelector('[data-tl-wait-txt]');
                    if (txtSpan) {
                        txtSpan.textContent = `⏳ ${status.text.replace('未開始 (', '還有 ').replace('後)', '')} 到來`;
                    } else {
                        tEl.innerHTML = `<span class="text-amber-600 font-bold flex items-center"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5 mr-1 shrink-0"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg><span data-tl-wait-txt>⏳ ${status.text.replace('未開始 (', '還有 ').replace('後)', '')} 到來</span></span>`;
                    }
                }
                prev = st;
            });
            if (needReRender) { window.renderTimeline(false); return; }
        };

window.updateClockUI = () => {
            const onTimeline = !$('timelinePage')?.classList.contains('hidden');
            const onMap = !$('mapPage')?.classList.contains('hidden');
            const onColdRoom = !$('coldRoomPage')?.classList.contains('hidden');
            const onClosing = !$('closingPage')?.classList.contains('hidden');
            if (!onTimeline && !onMap && !onColdRoom && !onClosing) return;

            const now = window.getNow(), timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
            if (onTimeline) {
                const clockEl = $('tlBigClock'), dateEl = $('tlBigDate');
                if (clockEl && clockEl.textContent !== timeStr) clockEl.textContent = timeStr;
                const dKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
                if (dateEl && dateEl.dataset.dateKey !== dKey) {
                    dateEl.dataset.dateKey = dKey;
                    dateEl.textContent = now.toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'long' });
                }
                window.updateCurrentTimeIndicator();
            }
            if (onMap || onColdRoom) {
                const hideRestore = timeOffset === 0 && !isFastForwarding;
                const scopeRoot = onMap ? $('mapPage') : $('coldRoomPage');
                if (scopeRoot) {
                    scopeRoot.querySelectorAll('.sync-clock-display').forEach(el => {
                        if (el.textContent !== timeStr) el.textContent = timeStr;
                    });
                    scopeRoot.querySelectorAll('.sim-restore-btn').forEach(b => b.classList.toggle('hidden', hideRestore));
                }
            }
            if (onClosing && $('currentTimeBadge')) {
                const nextBadge = `現在時間：${pad(now.getHours())}:${pad(now.getMinutes())}`;
                if ($('currentTimeBadge').textContent !== nextBadge) $('currentTimeBadge').textContent = nextBadge;
            }
        };

window.updateCurrentTimeIndicator = (force = false) => {
            const ind = $('nowTimeMarker'); if (!ind || $('timelinePage').classList.contains('hidden')) return;
            const realTs = Date.now();
            if (!force && !isFastForwarding && ind.style.display === 'flex' && (realTs - (window._lastTlIndicatorTs || 0)) < 15000) return;
            window._lastTlIndicatorTs = realTs;
            const tasks = [...dailyScheduleData].sort((a, b) => parseTime(a.start) - parseTime(b.start)); if (!tasks.length) { ind.style.display = 'none'; return; }
            const nowMs = window.getNow().getTime();
            const getCardY = (taskId, isBottom = false) => {
                const w = $(`tl-task-wrapper-${taskId}`); if (!w) return null;
                const card = w.querySelector('.timeline-card') || w, cardTop = w.offsetTop + card.offsetTop;
                return isBottom ? (cardTop + card.offsetHeight / 2) : (cardTop + 18);
            };
            const firstStart = parseTime(tasks[0].start).getTime(); let currentY = null;
            if (nowMs <= firstStart) { currentY = getCardY(tasks[0].id, false); }
            else {
                let lastStartedIdx = -1; for (let i = 0; i < tasks.length; i++) { if (nowMs >= parseTime(tasks[i].start).getTime()) lastStartedIdx = i; }
                if (lastStartedIdx !== -1) {
                    const curTask = tasks[lastStartedIdx], curStart = parseTime(curTask.start).getTime(), curY = getCardY(curTask.id, false);
                    let nextTask = null; for (let i = lastStartedIdx + 1; i < tasks.length; i++) { if (parseTime(tasks[i].start).getTime() > curStart) { nextTask = tasks[i]; break; } }
                    if (nextTask) { const nextStart = parseTime(nextTask.start).getTime(), nextY = getCardY(nextTask.id, false); if (curY !== null && nextY !== null) currentY = curY + (nextY - curY) * Math.min(1, Math.max(0, (nowMs - curStart) / (nextStart - curStart))); }
                    else { const curEnd = parseTime(curTask.end).getTime(), bottomY = getCardY(curTask.id, true); if (curY !== null && bottomY !== null) { const ratio = curEnd > curStart ? Math.min(1, Math.max(0, (nowMs - curStart) / (curEnd - curStart))) : 1; currentY = curY + (bottomY - curY) * ratio; } }
                }
            }
            if (currentY !== null && !isNaN(currentY)) { ind.style.display = 'flex'; ind.style.top = `${currentY}px`; } else { ind.style.display = 'none'; }
        };

        window._tlScrollRaf = 0;
        window.handleTimelineScroll = () => {
            if (window._tlScrollRaf) return;
            window._tlScrollRaf = requestAnimationFrame(() => {
                window._tlScrollRaf = 0;
                const page = $('timelinePage'), c = $('uncompleted-indicator-container'), cnt = $('uncompleted-count'), h = $('timelineStickyHeader');
                if (!page || !c || !cnt) return;
                // 先集中完成所有幾何讀取，再一次性寫入樣式，避免讀寫交替觸發同步重排
                const headerBottom = h ? h.getBoundingClientRect().bottom : (page.getBoundingClientRect().top + 88);
                const nextTopPx = h ? `${h.offsetHeight + 6}px` : null;
                let hidden = 0;
                const wrappers = page.querySelectorAll('.timeline-wrapper');
                for (let i = 0; i < wrappers.length; i++) {
                    const w = wrappers[i];
                    if (!taskCompletionState[w.dataset.taskId]) {
                        const card = w.querySelector('.timeline-card');
                        if (card && card.getBoundingClientRect().bottom < headerBottom) hidden++;
                    }
                }
                if (nextTopPx !== null && c.style.top !== nextTopPx) c.style.top = nextTopPx;
                const hiddenStr = String(hidden);
                if (cnt.textContent !== hiddenStr) cnt.textContent = hiddenStr;
                const shouldHide = hidden === 0;
                const hideFlag = shouldHide ? '1' : '0';
                if (c.dataset.indHidden !== hideFlag) {
                    c.dataset.indHidden = hideFlag;
                    c.classList.toggle('opacity-0', shouldHide);
                    c.classList.toggle('pointer-events-none', shouldHide);
                    c.classList.toggle('-translate-y-2', shouldHide);
                }
            });
        };

        window.scrollToTopUncompleted = (e) => {
            if (e) e.stopPropagation();
            const page = $('timelinePage'), h = $('timelineStickyHeader');
            const headerOffset = h ? (h.offsetHeight + 12) : 96;
            for (let w of page.querySelectorAll('.timeline-wrapper')) {
                if (!taskCompletionState[w.dataset.taskId]) {
                    const card = w.querySelector('.timeline-card');
                    if (card) {
                        page.scrollTo({ top: Math.max(0, page.scrollTop + (card.getBoundingClientRect().top - page.getBoundingClientRect().top) - headerOffset), behavior: 'smooth' });
                        break;
                    }
                }
            }
        };


        window.renderTimeline = (scrollToCenter = false) => {
            const container = $('timelineContainer'); if (!container) return; window.updateClockUI();
            let tasks = [...dailyScheduleData].sort((a, b) => parseTime(a.start) - parseTime(b.start)), now = window.getNow().getTime();
            if (!tasks.length) {
                if (container.dataset.tlSig !== '__empty__') {
                    container.dataset.tlSig = '__empty__';
                    container.innerHTML = '<div class="flex flex-col items-center justify-center pt-24 pb-32 text-slate-400"><i data-lucide="party-popper" class="w-16 h-16 mb-4 text-green-500 opacity-80"></i><span class="text-base font-black tracking-widest text-slate-600">目前沒有任何任務</span></div>';
                    if (window.lucide) lucide.createIcons({ root: container });
                }
                return;
            }
            let targetScrollId = null, minDiff = Infinity;
            const taskMeta = tasks.map(t => {
                const s = parseTime(t.start).getTime(), e = parseTime(t.end).getTime();
                if (now >= s && now <= e) { targetScrollId = `tl-task-wrapper-${t.id}`; minDiff = -1; }
                else if (minDiff !== -1 && Math.min(Math.abs(s - now), Math.abs(e - now)) < minDiff) { minDiff = Math.min(Math.abs(s - now), Math.abs(e - now)); targetScrollId = `tl-task-wrapper-${t.id}`; }
                const done = !!taskCompletionState[t.id];
                const status = calculateTaskStatus(t.start, t.end);
                return { t, done, status };
            });

            const scrollTargetToCenter = () => {
                if (!scrollToCenter || !targetScrollId) return;
                setTimeout(() => {
                    const page = $('timelinePage');
                    const el = $(targetScrollId);
                    if (page && el) {
                        window.scrollTo(0, 0);
                        const pageRect = page.getBoundingClientRect();
                        const elRect = el.getBoundingClientRect();
                        const stickyHeader = $('timelineStickyHeader');
                        const headerOffset = stickyHeader ? stickyHeader.offsetHeight : 60;
                        const targetScrollTop = page.scrollTop + (elRect.top - pageRect.top) - (page.clientHeight / 2) + (elRect.height / 2) - (headerOffset / 4);
                        page.scrollTo({
                            top: Math.max(0, targetScrollTop),
                            behavior: 'smooth'
                        });
                        setTimeout(() => window.handleTimelineScroll?.(), 450);
                    }
                }, 250);
            };

            const tlSig = taskMeta.map(({ t, done, status }) => `${t.id}|${t.start}|${t.end}|${t.title}|${t.group || ''}|${done ? 'done' : status.state}`).join(';;');
            if (container.dataset.tlSig === tlSig && container.querySelector('.timeline-wrapper')) {
                taskMeta.forEach(({ t, done, status }) => {
                    if (!done && status.state === 'overdue') {
                        const txtEl = document.querySelector(`#tl-task-wrapper-${CSS.escape ? CSS.escape(String(t.id)) : String(t.id)} [data-tl-overdue-txt]`);
                        const nextTxt = `🔴 已逾時 (${status.text.replace('已結束 (超時 ', '').replace(')', '')})`;
                        if (txtEl && txtEl.textContent !== nextTxt) txtEl.textContent = nextTxt;
                    }
                });
                window.updateConveyorBelt?.();
                window.handleTimelineScroll();
                scrollTargetToCenter();
                if (!window.conveyorInterval) {
                    window.conveyorInterval = setInterval(() => { if (!isFastForwarding) window.updateConveyorBelt(); }, 1000);
                }
                window.updateCurrentTimeIndicator(true);
                return;
            }

            let html = '<div class="relative pt-2 pb-[60vh] w-full max-w-full mx-auto flex flex-col overflow-x-clip">'
    + '<div class="absolute left-[24px] top-6 bottom-16 w-[4px] bg-[#d6d0c4] z-0 rounded-full"></div>';
            html += `<div id="uncompleted-indicator-container" class="sticky top-[88px] z-[60] w-0 h-0 overflow-visible transition-all duration-300 opacity-0 pointer-events-none -translate-y-2"><button type="button" onclick="window.scrollToTopUncompleted(event)" class="absolute left-[26px] -translate-x-1/2 top-0 pointer-events-auto bg-red-500 text-white border-2 border-white rounded-full pl-1.5 pr-2 py-1 flex items-center shadow-lg shadow-red-500/40 text-[10px] font-bold hover:bg-red-600 active:scale-95 transition-all whitespace-nowrap"><i data-lucide="arrow-up" class="w-3.5 h-3.5 mr-0.5"></i><span id="uncompleted-count">0</span></button></div>`;
            html += `<div id="nowTimeMarker" class="absolute left-0 right-0 z-0 flex items-center pointer-events-none -translate-y-1/2 transition-all duration-500" style="top:0px; display:none;"><span class="text-blue-600 text-lg font-black shrink-0 -ml-1 drop-shadow-md select-none leading-none">➤</span><div class="flex-1 h-[2px] bg-blue-500/80 shadow-[0_0_8px_rgba(59,130,246,0.8)] border-t border-b border-blue-300"></div></div>`;
            let lastWasStacked = false, prevGapTime = window.getNow();
            taskMeta.forEach(({ t, done, status }, index) => {
                let wStyle = `max-height: 250px; z-index: ${index + 1};`, wClass = 'timeline-wrapper mb-1 relative transition-all duration-500 ease-out';
                let cClass = '', dotClass = '', tText = '', checkBtn = '', activeLine = '';
                
                const grpBadge = t.group ? `<span class="text-[10px] px-1 py-0.5 rounded border font-bold mr-1 inline-flex items-center justify-center shadow-xs shrink-0 ${window.getGroupColor(t.group)}">${t.group}組</span>` : '';
                
                if (done) {
                    if (lastWasStacked) wStyle += ' margin-top: 10px;'; lastWasStacked = false; cClass = 'opacity-60 scale-[0.92] border-slate-200 bg-slate-100 grayscale-[0.5]';
                    dotClass = 'bg-slate-300 w-4 h-4 left-[18px] border-[3px] border-[#fdfbf7]'; tText = `<div class="time-text text-[11px] mt-1.5 tracking-widest"><span class="text-slate-500 font-bold">✔ 已完成</span></div>`;
                    checkBtn = `<button onclick="event.stopPropagation(); window.completeTimelineTask('${t.id}', event)" class="w-10 h-10 rounded-full bg-slate-200 text-white flex items-center justify-center shadow-inner z-10 relative hover:bg-slate-300 transition-colors active:scale-90 cursor-pointer" title="點擊取消"><i data-lucide="check" class="w-5 h-5 pointer-events-none"></i></button>`;
                } else if (status.state === 'overdue') {
                    if (lastWasStacked) wStyle += ` margin-top: -45px;`; lastWasStacked = true; cClass = 'opacity-90 scale-[0.95] border-[#d6d0c4] bg-[#fdfbf7] shadow-sm hover:translate-y-[-10px] hover:shadow-xl transition-all duration-300';
                    dotClass = 'bg-red-400 w-4 h-4 left-[18px] border-[3px] border-[#fdfbf7]'; tText = `<div class="time-text text-[11px] mt-1.5 tracking-widest"><span data-tl-overdue-txt class="text-red-500 font-bold opacity-80">🔴 已逾時 (${status.text.replace('已結束 (超時 ', '').replace(')', '')})</span></div>`;
                    checkBtn = `<button onclick="event.stopPropagation(); window.completeTimelineTask('${t.id}', event)" class="w-10 h-10 rounded-full bg-white border-2 border-[#d6d0c4] text-slate-400 hover:bg-green-500 hover:text-white hover:border-green-500 transition-all duration-300 flex items-center justify-center shadow-sm active:scale-90 group cursor-pointer z-10 relative"><i data-lucide="check" class="w-5 h-5 pointer-events-none group-hover:scale-110 transition-transform"></i></button>`;
                } else if (status.state === 'active') {
                    if (lastWasStacked) wStyle += ' margin-top: 15px;'; lastWasStacked = false; wClass += ' active-task';
                    cClass = 'border-blue-400 border-[2px] shadow-xl bg-blue-50 z-20 opacity-100'; dotClass = 'bg-green-500 w-6 h-6 left-[14px] border-[4px] border-[#fdfbf7] shadow-md';
                    const p = Math.min(1, Math.max(0, (now - parseTime(t.start)) / Math.max(1, parseTime(t.end) - parseTime(t.start))));
                    tText = `<div class="time-text text-[11px] mt-1.5 tracking-widest"><span class="text-green-600 font-bold flex items-center"><svg class="w-3.5 h-3.5 mr-1.5 shrink-0 transform -rotate-90 drop-shadow-sm" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="none" stroke="#dcfce7" stroke-width="16"></circle><circle data-tl-active-arc cx="50" cy="50" r="40" fill="none" stroke="#16a34a" stroke-width="16" stroke-dasharray="251.2" stroke-dashoffset="${(251.2 * p).toFixed(1)}" stroke-linecap="round"></circle></svg><span data-tl-active-txt>當前任務 (${status.text.replace('進行中 (', '').replace(')', '')})</span></span></div>`;
                    prevGapTime = window.getNow();
                    checkBtn = `<button onclick="event.stopPropagation(); window.completeTimelineTask('${t.id}', event)" class="w-10 h-10 rounded-full bg-white border-2 border-blue-200 text-blue-400 hover:bg-green-500 hover:text-white hover:border-green-500 transition-all duration-300 flex items-center justify-center shadow-sm active:scale-90 group cursor-pointer z-10 relative"><i data-lucide="check" class="w-5 h-5 pointer-events-none group-hover:scale-110 transition-transform"></i></button>`;
                    activeLine = `<div class="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[2px] bg-green-400 shadow-[0_0_12px_rgba(74,222,128,0.8)] z-0 pointer-events-none rounded-full flex justify-between items-center px-1"><div class="w-2 h-2 rounded-full bg-white shadow-[0_0_8px_rgba(74,222,128,1)]"></div><div class="w-2 h-2 rounded-full bg-white shadow-[0_0_8px_rgba(74,222,128,1)]"></div></div>`;
                } else {
                    wClass = 'timeline-wrapper relative transition-all duration-1000 ease-linear conveyor-task';
                    wStyle += ` margin-top: ${Math.min(8 + Math.max(0, (parseTime(t.start) - prevGapTime) / 60000) * 0.1, 16)}px;`;
                    lastWasStacked = false; cClass = 'opacity-85 scale-[0.92] border-[#d6d0c4] bg-white'; dotClass = 'bg-amber-400 w-4 h-4 left-[18px] border-[3px] border-[#fdfbf7]';
                    tText = `<div class="time-text text-[11px] mt-1.5 tracking-widest"><span class="text-amber-600 font-bold flex items-center"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5 mr-1 shrink-0"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg><span data-tl-wait-txt>⏳ ${status.text.replace('未開始 (', '還有 ').replace('後)', '')} 到來</span></span></div>`;
                    prevGapTime = parseTime(t.start);
                    checkBtn = `<button onclick="event.stopPropagation(); window.completeTimelineTask('${t.id}', event)" class="w-10 h-10 rounded-full bg-white border-2 border-[#d6d0c4] text-slate-400 hover:bg-green-500 hover:text-white hover:border-green-500 transition-all duration-300 flex items-center justify-center shadow-sm active:scale-95 group cursor-pointer z-10 relative"><i data-lucide="check" class="w-5 h-5 pointer-events-none group-hover:scale-110 transition-transform"></i></button>`;
                }
                
const safeTaskIdAttr = window.escAttr ? window.escAttr(String(t.id)) : window.esc(String(t.id));
                const safeTaskIdJs = window.jsAttr ? window.jsAttr(String(t.id)) : String(t.id);
                const safeTaskTitleAttr = window.escAttr ? window.escAttr(t.title || '') : window.esc(t.title || '');
                const safeStart = window.esc(t.start || '');
                const safeEnd = window.esc(t.end || '');
                html += `<div id="tl-task-wrapper-${safeTaskIdAttr}" class="${wClass}" style="${wStyle}" data-task-id="${safeTaskIdAttr}" data-start="${safeStart}" data-end="${safeEnd}">${activeLine}<div class="absolute top-1/2 -translate-y-1/2 rounded-full z-10 transition-all duration-500 ${dotClass}"></div><div class="timeline-card flex items-stretch rounded-2xl border-2 shadow-sm relative ml-[42px] mr-[3px] ${cClass} overflow-hidden cursor-pointer group/card hover:shadow-md transition-all duration-300" onclick="window.onTimelineCardClick('${safeTaskIdJs}', event)" title="雙擊修改"><div class="flex flex-col items-center justify-center shrink-0 w-[52px] bg-slate-100/50 border-r border-slate-200/60 p-2 text-center select-none"><span class="font-black text-[15px] text-slate-700 tracking-tighter ${done ? 'opacity-50 line-through decoration-slate-400' : ''}">${safeStart}</span><span class="text-[9px] text-slate-400 font-bold mt-0.5 tracking-tighter">${safeEnd}</span></div><div class="flex-1 p-3 min-w-0 flex flex-col justify-center select-none"><div class="flex items-center"><h3 class="font-bold text-slate-800 text-[14px] truncate flex-1 min-w-0 tracking-tight ${done ? 'opacity-50 line-through decoration-slate-400' : ''}" title="${safeTaskTitleAttr}">${grpBadge}${window.esc(t.title)}</h3></div>${tText}</div><div class="shrink-0 flex items-center justify-center pr-2 pl-0">${checkBtn}</div></div></div>`;
            });
html += '</div>';
            container.dataset.tlSig = tlSig;
            container.innerHTML = html;
            if (window.lucide) lucide.createIcons({ root: container });
            const page = $('timelinePage');
            if (page && !page.dataset.hasScrollListener) { page.addEventListener('scroll', window.handleTimelineScroll, { passive: true }); page.dataset.hasScrollListener = "true"; }
            window.handleTimelineScroll();
            scrollTargetToCenter();
            if (timelineUpdateInterval) clearInterval(timelineUpdateInterval);
            if (!window.conveyorInterval) {
                window.conveyorInterval = setInterval(() => { if (!document.hidden && !isFastForwarding) window.updateConveyorBelt(); }, 1000);
            }
            setTimeout(() => window.updateCurrentTimeIndicator(true), 100);
        };


        window._memoActiveTab = window._memoActiveTab || 'active';

        window.switchMemoTab = (tab) => {
            window._memoActiveTab = tab === 'history' ? 'history' : 'active';
            window.renderMemos();
        };

        const formatMemoDoneTime = (ts) => {
            if (!ts) return '';
            const hk = new Date(Number(ts) + 8 * 3600000);
            const y = hk.getUTCFullYear();
            const mo = String(hk.getUTCMonth() + 1).padStart(2, '0');
            const d = String(hk.getUTCDate()).padStart(2, '0');
            const hh = String(hk.getUTCHours()).padStart(2, '0');
            const mm = String(hk.getUTCMinutes()).padStart(2, '0');
            return `${y}-${mo}-${d} ${hh}:${mm}`;
        };

        window.toggleCompleteMemo = (id, e) => {
            if (e) e.stopPropagation();
            if (!_requireTabTM('memo')) return;
            const m = futureMemos.find(x => String(x.id) === String(id));
            if (!m) return;
            const willComplete = !m.completed;
            m.completed = willComplete;
            if (willComplete) {
                m.completedAt = Date.now();
                delete m.completedBy;
            } else {
                delete m.completedAt;
                delete m.completedBy;
                if (window.memoNotifiedSet && window.memoNotifiedSet.has(m.id)) {
                    window.memoNotifiedSet.delete(m.id);
                    try { sessionStorage.setItem('work_memo_notified', JSON.stringify([...window.memoNotifiedSet])); } catch (_) {}
                }
            }
            safeSetLocal('work_cache_future_memos', futureMemos);
            syncConfig('future_memos', { memos: futureMemos });
            window.renderMemos();
            window.renderDashboard?.();
            window.showToast(willComplete ? '✅ 已完成並移入歷史記錄' : '↩️ 已還原回進行中');
            if (!willComplete) window.checkMemoAlerts?.();
        };

        window.clearCompletedMemoHistory = () => {
            if (!_requireTabTM('memo')) return;
            if (!_requireAdminTM('管理員驗證（清空已完成備忘歷史）', () => window.clearCompletedMemoHistory())) return;
            const doneCount = futureMemos.filter(m => m?.completed).length;
            if (!doneCount) return;
            window.showConfirm('清空歷史記錄', `確定要永久刪除全部 ${doneCount} 筆已完成的備忘歷史記錄嗎？`, () => {
                futureMemos = futureMemos.filter(m => !m?.completed);
                safeSetLocal('work_cache_future_memos', futureMemos);
                syncConfig('future_memos', { memos: futureMemos });
                window.writeGalleryLog?.('清空備忘歷史', `共 ${doneCount} 筆`);
                window.renderMemos();
                window.renderDashboard?.();
                window.showToast('🗑️ 已清空備忘歷史記錄');
            });
        };

        window.renderMemos = () => {
            const container = $('memoContainer'); if (!container) return;
            if (!_canAccessTabTM('memo')) {
                container.innerHTML = '';
                return;
            }
            window.crUpdateNotificationBtn();
            const activeMemos = futureMemos.filter(m => m && !m.completed).sort((a, b) => {
                const tA = window.hkDateTimeToMs ? window.hkDateTimeToMs(a.date, a.time || '00:00') : 0;
                const tB = window.hkDateTimeToMs ? window.hkDateTimeToMs(b.date, b.time || '00:00') : 0;
                return tA - tB;
            });
            const historyMemos = futureMemos.filter(m => m && m.completed).sort((a, b) => (Number(b.completedAt) || 0) - (Number(a.completedAt) || 0));

            const isHistory = window._memoActiveTab === 'history';
            const tabActive = $('memoTabActive');
            const tabHistory = $('memoTabHistory');
            if (tabActive && tabHistory) {
                tabActive.className = !isHistory
                    ? 'flex-1 py-1.5 px-1 text-xs rounded bg-white text-blue-600 shadow-sm border border-[#d6d0c4] font-bold transition-all tracking-widest text-center'
                    : 'flex-1 py-1.5 px-1 text-xs text-slate-500 hover:text-slate-700 transition-all tracking-widest text-center font-medium';
                tabHistory.className = isHistory
                    ? 'flex-1 py-1.5 px-1 text-xs rounded bg-white text-emerald-600 shadow-sm border border-[#d6d0c4] font-bold transition-all tracking-widest text-center'
                    : 'flex-1 py-1.5 px-1 text-xs text-slate-500 hover:text-slate-700 transition-all tracking-widest text-center font-medium';
            }
            if ($('memoActiveCount')) $('memoActiveCount').textContent = activeMemos.length;
            if ($('memoHistoryCount')) $('memoHistoryCount').textContent = historyMemos.length;

            if (!isHistory) {
                const activeHtml = !activeMemos.length
                    ? '<div class="flex flex-col items-center justify-center py-20 text-slate-400"><i data-lucide="inbox" class="w-12 h-12 mb-3 opacity-30"></i><span class="text-xs font-bold tracking-widest text-center">目前沒有未來的備忘任務</span></div>'
                    : activeMemos.map(m => {
                    const safeIdJs = window.jsAttr(String(m.id));
                    const safeDateAttr = window.escAttr(`${m.date || ''}T${m.time || '00:00'}`);
                    return `
                    <div onclick="window.openMemoEditorForEdit('${safeIdJs}')" title="點擊修改" class="memo-card bg-white rounded-xl p-4 border border-slate-200 shadow-sm relative overflow-hidden cursor-pointer hover:border-blue-300 transition-colors" data-datetime="${safeDateAttr}">
                        <div class="absolute left-0 top-0 bottom-0 w-1.5 bg-indigo-400 opacity-80"></div>
                        <div class="flex justify-between items-start pl-2">
                            <div class="flex-1 min-w-0">
                                <h3 class="text-sm font-bold text-slate-800 mb-1 break-words">${window.esc(m.title)}</h3>
                                ${m.content ? `<p class="text-xs text-slate-600 leading-relaxed mb-3 break-words whitespace-pre-wrap">${window.esc(m.content)}</p>` : '<div class="mb-2"></div>'}
                                <div class="inline-flex items-center bg-indigo-50 text-indigo-600 px-2 py-1 rounded text-[10px] font-bold border border-indigo-100"><i data-lucide="calendar" class="w-3 h-3 mr-1"></i> ${window.esc(m.date || '')} ${window.esc(m.time || '')}</div>
                            </div>
                            <div class="flex flex-col items-end shrink-0 ml-3">
                                <div class="flex items-center gap-1.5">
                                    <button type="button" onclick="window.toggleCompleteMemo('${safeIdJs}', event)" title="標記完成" class="w-8 h-8 rounded-full bg-emerald-50 hover:bg-emerald-500 text-emerald-600 hover:text-white border border-emerald-200 hover:border-emerald-500 flex items-center justify-center shadow-2xs active:scale-90 transition-colors cursor-pointer">
                                        <i data-lucide="check" class="w-4 h-4 pointer-events-none"></i>
                                    </button>
                                    <button type="button" onclick="window.deleteMemo('${safeIdJs}'); event.stopPropagation();" title="刪除" class="w-8 h-8 rounded-lg text-slate-400 hover:text-red-500 flex items-center justify-center active:scale-95 bg-slate-50 hover:bg-red-50 border border-slate-200/70 transition-colors cursor-pointer">
                                        <i data-lucide="trash-2" class="w-4 h-4 pointer-events-none"></i>
                                    </button>
                                </div>
                                <div class="memo-countdown text-[11px] font-bold text-amber-600 mt-3 text-right whitespace-nowrap">計算中...</div>
                            </div>
                        </div>
                    </div>`;
                }).join('');
                if (container._renderSig !== `active|${activeHtml}`) {
                    container._renderSig = `active|${activeHtml}`;
                    container.innerHTML = activeHtml;
                    if (window.lucide) lucide.createIcons({ root: container });
                }
                if (activeMemos.length) window.updateMemoCountdowns();
                return;
            }

            const histFullHtml = !historyMemos.length
                ? '<div class="flex flex-col items-center justify-center py-20 text-slate-400"><i data-lucide="history" class="w-12 h-12 mb-3 opacity-30"></i><span class="text-xs font-bold tracking-widest text-center">尚無已完成的備忘歷史記錄</span></div>'
                : (`
                <div class="flex items-center justify-between px-1">
                    <span class="text-[11px] font-bold text-slate-500">已完成共 <span class="font-mono font-black text-emerald-600">${historyMemos.length}</span> 筆</span>
                    <button type="button" onclick="window.clearCompletedMemoHistory()" class="text-[11px] font-bold text-rose-500 hover:text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200/80 px-2.5 py-1 rounded-lg active:scale-95 transition-colors">清空歷史</button>
                </div>` + historyMemos.map(m => {
                const safeIdJs = window.jsAttr(String(m.id));
                const doneTimeStr = formatMemoDoneTime(m.completedAt);
                return `
                <div class="bg-slate-50/90 rounded-xl p-3.5 border border-slate-200/90 shadow-2xs relative overflow-hidden">
                    <div class="absolute left-0 top-0 bottom-0 w-1.5 bg-emerald-500/80"></div>
                    <div class="flex justify-between items-start pl-2 gap-2">
                        <div class="flex-1 min-w-0">
                            <div class="flex items-center gap-1.5 mb-1">
                                <span class="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-black shrink-0">✔ 已完成</span>
                                <h3 class="text-sm font-bold text-slate-500 line-through decoration-slate-400 truncate">${window.esc(m.title)}</h3>
                            </div>
                            ${m.content ? `<p class="text-xs text-slate-500 leading-relaxed mb-2 break-words whitespace-pre-wrap">${window.esc(m.content)}</p>` : ''}
                            <div class="flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-slate-400">
                                <span class="inline-flex items-center bg-white text-slate-500 px-2 py-0.5 rounded border border-slate-200"><i data-lucide="calendar" class="w-3 h-3 mr-1"></i>原訂 ${window.esc(m.date || '')} ${window.esc(m.time || '')}</span>
                                ${doneTimeStr ? `<span class="font-mono text-emerald-600/90">完成於 ${window.esc(doneTimeStr)}</span>` : ''}
                            </div>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                            <button type="button" onclick="window.toggleCompleteMemo('${safeIdJs}', event)" title="還原回進行中" class="w-8 h-8 rounded-lg bg-white hover:bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center active:scale-95 transition-colors cursor-pointer">
                                <i data-lucide="rotate-ccw" class="w-3.5 h-3.5 pointer-events-none"></i>
                            </button>
                            <button type="button" onclick="window.deleteMemo('${safeIdJs}'); event.stopPropagation();" title="永久刪除" class="w-8 h-8 rounded-lg bg-white hover:bg-red-50 text-slate-400 hover:text-red-500 border border-slate-200 flex items-center justify-center active:scale-95 transition-colors cursor-pointer">
                                <i data-lucide="trash-2" class="w-3.5 h-3.5 pointer-events-none"></i>
                            </button>
                        </div>
                    </div>
                </div>`;
            }).join(''));
            if (container._renderSig !== `history|${histFullHtml}`) {
                container._renderSig = `history|${histFullHtml}`;
                container.innerHTML = histFullHtml;
                if (window.lucide) lucide.createIcons({ root: container });
            }
        };

window.updateMemoCountdowns = () => {
            if ($('memoPage')?.classList.contains('hidden')) return;
            const nowMs = window.getNowMs();
            document.querySelectorAll('.memo-card').forEach(card => {
                const dtRaw = String(card.dataset.datetime || '');
                const dtParts = dtRaw.split('T');
                const diff = window.hkDateTimeToMs(dtParts[0], dtParts[1]) - nowMs, cdEl = card.querySelector('.memo-countdown'); if (!cdEl) return;
                if (diff <= 0) {
                    const nextTxt = '已過期 / 進行中';
                    const nextCls = 'memo-countdown text-[11px] font-bold text-red-500 mt-3 text-right animate-pulse whitespace-nowrap';
                    if (cdEl.textContent !== nextTxt) cdEl.textContent = nextTxt;
                    if (cdEl.className !== nextCls) cdEl.className = nextCls;
                } else {
                    const d = Math.floor(diff / 86400000), h = Math.floor((diff % 86400000) / 3600000), m = Math.floor((diff % 3600000) / 60000);
                    const nextTxt = `⏳ ${d > 0 ? d + '天 ' : ''}${h}小時 ${m}分`;
                    if (cdEl.textContent !== nextTxt) cdEl.textContent = nextTxt;
                }
            });
        };

        window.openMemoEditor = (editId = null) => {
            if (!_requireTabTM('memo')) return;
            document.getElementById('memoEditModal')?.remove();
            const m = editId ? futureMemos.find(x => x.id === editId) : null;
            if (editId && !m) return;
            const now = getNowInputStrs();
            const isEdit = !!m;
            const titleVal = isEdit ? (window.escAttr ? window.escAttr(m.title || '') : window.esc(m.title || '')) : '';
            const contentVal = isEdit ? window.esc(m.content || '') : '';
            const dateVal = isEdit ? m.date : now.date;
            const timeVal = isEdit ? (m.time || '09:00') : now.time;
            const safeId = isEdit ? window.jsAttr(m.id) : '';
            const modalHtml = `
            <div id="memoEditModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9999] flex flex-col items-center justify-center p-3 sm:p-4" onclick="if(event.target === this) this.remove()">
                <div class="bg-white rounded-2xl p-4 sm:p-5 w-full max-w-[340px] max-h-[90dvh] overflow-y-auto scrollbar-hide shadow-2xl relative" onclick="event.stopPropagation()">
                    <h3 class="font-bold text-lg mb-4 text-slate-800 flex items-center">
                        <i data-lucide="${isEdit ? 'edit' : 'calendar-plus'}" class="w-5 h-5 mr-2 text-blue-500"></i>${isEdit ? '修改備忘錄' : '新增備忘錄'}
                    </h3>
                    <div class="space-y-3">
                        <div>
                            <label class="text-[11px] font-bold text-slate-500 block mb-1">任務標題</label>
                            <input type="text" id="memoTitle" value="${titleVal}" class="w-full border border-slate-300 rounded-lg p-2 text-sm focus:border-blue-500 focus:outline-none text-center ${isEdit ? 'font-bold' : ''}">
                        </div>
                        <div>
                            <label class="text-[11px] font-bold text-slate-500 block mb-1">詳細內容 (選填)</label>
                            <textarea id="memoContent" class="w-full border border-slate-300 rounded-lg p-2 text-sm focus:border-blue-500 focus:outline-none h-20 resize-none">${contentVal}</textarea>
                        </div>
                        <div class="flex gap-2">
                            <div class="flex-1"><label class="text-[11px] font-bold text-slate-500 block mb-1">日期</label><input type="date" id="memoDate" value="${dateVal}" class="w-full border border-slate-300 rounded-lg p-1.5 text-xs focus:border-blue-500 focus:outline-none text-center"></div>
                            <div class="flex-1"><label class="text-[11px] font-bold text-slate-500 block mb-1">時間</label><input type="time" id="memoTime" value="${timeVal}" class="w-full border border-slate-300 rounded-lg p-2 text-sm focus:border-blue-500 focus:outline-none text-center"></div>
                        </div>
                    </div>
                    <div class="mt-5 flex ${isEdit ? 'justify-between' : 'justify-end'} items-center border-t border-slate-100 pt-4">
                        ${isEdit ? `<button onclick="window.deleteMemo('${safeId}', () => document.getElementById('memoEditModal')?.remove());" class="text-red-500 bg-red-50 hover:bg-red-100 px-3 py-2 rounded-lg text-xs font-bold">刪除</button>` : ''}
                        <div class="space-x-2 flex">
                            <button onclick="document.getElementById('memoEditModal')?.remove()" class="px-3.5 py-2 bg-slate-100 text-slate-600 rounded-lg text-xs font-bold">取消</button>
                            <button onclick="window.saveMemo(${isEdit ? `'${safeId}'` : ''})" class="px-4 py-2 bg-blue-500 text-white rounded-lg text-xs font-bold shadow-sm">儲存</button>
                        </div>
                    </div>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
            if (window.lucide) lucide.createIcons({ root: document.getElementById('memoEditModal') || undefined });
        };

        window.openMemoEditorForEdit = (id) => window.openMemoEditor(id);

        window.saveMemo = (editId = null) => {
            if (!_requireTabTM('memo')) return;
            const title = $('memoTitle').value.trim(), content = $('memoContent').value.trim();
            const date = $('memoDate').value, time = $('memoTime').value;
            if (!title || !date) return window.showToast('請填寫標題與日期', true);
            const curAuthor = String(window.getCurrentDeviceLabel?.() || window.currentIdentityName || '').trim();
            if (editId) {
                const m = futureMemos.find(x => x.id === editId);
                if (!m) return;
                const timeChanged = m.date !== date || (m.time || '') !== (time || '');
                m.title = title; m.content = content; m.date = date; m.time = time;
                if (timeChanged && window.memoNotifiedSet && window.memoNotifiedSet.has(m.id)) {
                    window.memoNotifiedSet.delete(m.id);
                    try { sessionStorage.setItem('work_memo_notified', JSON.stringify([...window.memoNotifiedSet])); } catch (_) {}
                }
            } else {
                futureMemos.push({ id: 'm_' + Date.now(), title, content, date, time, completed: false, createdBy: curAuthor });
            }
            safeSetLocal('work_cache_future_memos', futureMemos);
            syncConfig('future_memos', { memos: futureMemos });
            $('memoEditModal')?.remove();
            window.renderMemos();
            window.renderDashboard?.();
            window.showToast(editId ? '已更新備忘' : '已新增備忘');
            window.checkMemoAlerts();
        };
        window.saveEditMemo = (id) => window.saveMemo(id);

        window.deleteMemo = (id, onConfirmed = null) => {
            if (!_requireTabTM('memo')) return;
            const target = futureMemos.find(m => m.id === id);
            const curAuthor = String(window.getCurrentDeviceLabel?.() || window.currentIdentityName || '').trim();
            if (target && target.createdBy && curAuthor && target.createdBy !== curAuthor && !window.isAdminUnlocked?.()) {
                return window.showToast?.('🔒 刪除他人建立的備忘僅限管理員操作', true);
            }
            window.showConfirm('刪除備忘', '確定要刪除這筆未來備忘任務嗎？', () => {
                futureMemos = futureMemos.filter(m => m.id !== id);
                safeSetLocal('work_cache_future_memos', futureMemos);
                syncConfig('future_memos', { memos: futureMemos });
                onConfirmed?.();
                window.renderMemos();
                window.renderDashboard?.();
            });
        };



        // === 我的今日崗位（客服組個人流程圖） ===
        window.dutyChecksStore = getLocal('work_cache_duty_checks', {});
        if (typeof window.pruneDateMapInPlace === 'function' && typeof CLOUD_HISTORY_KEEP_DAYS !== 'undefined') {
            window.pruneDateMapInPlace(window.dutyChecksStore, CLOUD_HISTORY_KEEP_DAYS);
        }
        window._myDutyViewer = '';

        const DUTY_LOC_STYLE = {
            pt_1: { name: '客服室', cls: 'bg-blue-50 border-blue-300 text-blue-800', dot: 'bg-blue-500' },
            pt_3: { name: '花園仔', cls: 'bg-emerald-50 border-emerald-300 text-emerald-800', dot: 'bg-emerald-500' },
            pt_4: { name: '魚檔', cls: 'bg-cyan-50 border-cyan-300 text-cyan-800', dot: 'bg-cyan-500' },
            pt_5: { name: '整體巡邏', cls: 'bg-violet-50 border-violet-300 text-violet-800', dot: 'bg-violet-500' },
            pt_2: { name: '一樓大清點', cls: 'bg-amber-50 border-amber-300 text-amber-800', dot: 'bg-amber-500' },
            pt_6: { name: '地面層 大清點', cls: 'bg-orange-50 border-orange-300 text-orange-800', dot: 'bg-orange-500' },
            pt_10: { name: '活動', cls: 'bg-rose-50 border-rose-300 text-rose-800', dot: 'bg-rose-500' },
            pt_7: { name: '休息', cls: 'bg-slate-50 border-slate-300 text-slate-600', dot: 'bg-slate-400' }
        };
const DUTY_COFFEE_SVG = '<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 8h1a4 4 0 0 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><path d="M7 2v3M11 2v3M15 2v3"/></svg>';
const buildDutyHandoffSvg = (colorCls = 'text-blue-500', sizeCls = 'w-[14px] h-2.5 sm:w-[17px] sm:h-3') =>
            `<svg class="${sizeCls} inline-block shrink-0 align-[-1.5px] mx-[1px] sm:mx-0.5 ${colorCls}" viewBox="0 0 30 12" fill="none" aria-hidden="true"><line x1="2" y1="6" x2="7" y2="6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" opacity="0.42"/><line x1="11.8" y1="6" x2="21.8" y2="6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M20.6 2.1 28 6l-7.4 3.9 1.6-3.9-1.6-3.9Z" fill="currentColor"/></svg>`;

        window.getMyDutyMe = () => {
            let saved = '';
            try { saved = localStorage.getItem('work_my_duty_member') || ''; } catch (e) {}
            if (saved && csMembersStore.includes(saved)) return saved;
            const guess = window.resolveMemberIdentity ? window.resolveMemberIdentity(sysUserName || '') : '';
            return csMembersStore.includes(guess) ? guess : '';
        };

        window.setMyDutyMe = (name) => {
            if (!_canAccessCsDuty()) return window.showToast?.('🔒 此功能未開放權限', true);
            const curMe = window.getMyDutyMe?.() || '';
            if (curMe && name && name !== curMe && !window.isAdminUnlocked?.()) {
                return window.showToast?.('🔒 更改他人身份僅限管理員操作', true);
            }
            try { localStorage.setItem('work_my_duty_member', name); } catch (e) {}
            window._myDutyViewer = name;
            window.showToast(`已將「${name}」設為你的身份`);
            window.renderMyDutyModal();
        };

window.setMyDutyViewer = (name) => {
            if (!_canAccessCsDuty()) return window.showToast?.('🔒 此功能未開放權限', true);
            const curMe = window.getMyDutyMe?.() || '';
            if (name && curMe && name !== curMe && !window.isAdminUnlocked?.()) {
                window.showToast?.('🔒 檢視他人值班僅限管理員操作', true);
                window.renderMyDutyModal();
                return;
            }
            window._myDutyViewer = name || '';
            if (!curMe || window.isAdminUnlocked?.()) {
                try {
                    if (name) localStorage.setItem('work_my_duty_member', name);
                    else localStorage.removeItem('work_my_duty_member');
                } catch (e) {}
            }
            window.renderMyDutyModal();
        };

        window.getCsTodayMergedShifts = () => {
            if (!_canAccessCsDuty() && !_canManageWecomReminders()) return [];
            const today = getNowInputStrs().date;
            const toM = (t) => { const [h, m] = String(t || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
            const raw = (csMultiDaySchedules[today] || []).map(s => ({
                ...s,
                name: window.resolveMemberIdentity ? window.resolveMemberIdentity(s.name || '') : s.name
            })).filter(s => s && s.name && s.locationId && s.start && s.end);
            const groups = new Map();
            const normPadTime = (t) => {
                const m = String(t || '').trim().match(/^(\d{1,2}):(\d{1,2})$/);
                if (!m) return String(t || '').trim();
                return `${String(parseInt(m[1], 10)).padStart(2, '0')}:${String(parseInt(m[2], 10)).padStart(2, '0')}`;
            };
            raw.forEach(s => {
                const sNorm = normPadTime(s.start);
                const eNorm = normPadTime(s.end);
                const sM = toM(sNorm);
                let eM = toM(eNorm);
                if (eM <= sM) eM += 1440;
                const k = `${s.name}||${s.locationId}`;
                if (!groups.has(k)) groups.set(k, []);
                groups.get(k).push({ name: s.name, loc: s.locationId, sM, eM, start: sNorm, end: eNorm });
            });
            const merged = [];
            groups.forEach(list => {
                list.sort((a, b) => a.sM - b.sM);
                let cur = null;
                list.forEach(it => {
                    if (!cur) cur = { ...it };
                    else if (it.sM <= cur.eM) {
                        if (it.eM > cur.eM) { cur.eM = it.eM; cur.end = it.end; }
                    } else { merged.push(cur); cur = { ...it }; }
                });
                if (cur) merged.push(cur);
            });
            return merged.sort((a, b) => a.sM - b.sM);
        };

        window.toggleMyDutyCheck = (key) => {
            if (!_canAccessCsDuty()) return window.showToast?.('🔒 此功能未開放權限', true);
            const ownerName = String(key || '').split('|')[0] || '';
            const curMe = window.getMyDutyMe?.() || '';
            if (ownerName && (!curMe || ownerName !== curMe) && !window.isAdminUnlocked?.()) {
                return window.showToast?.('🔒 僅可勾選本人的值班進度', true);
            }
            const today = getNowInputStrs().date;
            const store = window.dutyChecksStore;
            store[today] = store[today] || {};
            const nextChecked = !store[today][key];
            store[today][key] = nextChecked;
            safeSetLocal('work_cache_duty_checks', store);
            syncConfig('duty_checks', { checks: { [today]: store[today] } }, true);

            const wrap = document.getElementById('myDutyMetroWrap');
            const nodeEl = wrap ? wrap.querySelector(`[data-duty-key="${CSS.escape(String(key))}"]`) : null;
            if (nodeEl) {
                const titleEl = nodeEl.querySelector('[data-duty-title]');
                const btnEl = nodeEl.querySelector('button[data-duty-dot]');
                const rippleEl = nodeEl.querySelector('.duty-now-ripple');
                const isCur = nodeEl.dataset.dutyCur === '1';
                const isDimPast = nodeEl.dataset.dutyPast === '1';
                if (titleEl) {
                    titleEl.classList.toggle('line-through', nextChecked);
                    titleEl.classList.toggle('decoration-2', nextChecked);
                }
                if (rippleEl) rippleEl.classList.toggle('is-done', nextChecked);
                if (btnEl) {
                    const dotSizeCls = isCur ? 'w-6 h-6 border-[2.5px]' : 'w-5 h-5 border-[2px]';
                    const dotCls = nextChecked
                        ? `${isDimPast ? 'bg-slate-400 border-slate-500' : 'bg-emerald-500'} ${isCur ? 'border-white duty-now-dot-core is-done' : (isDimPast ? '' : 'border-emerald-700')} text-white`
                        : (isCur
                            ? 'bg-blue-600 border-white duty-now-dot-core'
                            : (isDimPast ? 'bg-slate-100 border-slate-400 hover:border-slate-500' : 'bg-white border-[#1e3a5f] hover:border-emerald-600'));
                    btnEl.className = `${dotSizeCls} rounded-full flex items-center justify-center shadow-xs transition-transform active:scale-90 ${dotCls}`;
                    btnEl.title = nextChecked ? '取消完成' : '標記完成';
                    btnEl.innerHTML = nextChecked
                        ? '<svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7"/></svg>'
                        : `<span class="w-2 h-2 rounded-full ${isCur ? 'bg-white shadow-xs' : (isDimPast ? 'bg-slate-400' : 'bg-[#1e3a5f]')}"></span>`;
                }
                wrap.dataset.renderSig = '';
                return;
            }
            window.renderMyDutyModal();
        };

const DUTY_WALKER_SVG = `
            <div class="duty-walker-bob">
                <svg class="w-6 h-6 duty-walker-svg" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <g transform="translate(12.0, 8.5)"><g class="duty-walker-arm-a"><path d="M 0 0 L -0.4 2.8 L 1.1 4.9" stroke="#93c5fd" stroke-width="1.9"/></g></g>
                    <g transform="translate(11.2, 13.5)"><g class="duty-walker-leg-b"><path d="M 0 0 L 0.6 3.7 L -0.3 7.5" stroke="#60a5fa" stroke-width="2.2"/></g></g>
                    <circle cx="12.8" cy="4.6" r="2.2" fill="#1d4ed8" stroke="#ffffff" stroke-width="0.9"/>
                    <path d="M 12.3 7.2 L 11.2 13.5" stroke="#1d4ed8" stroke-width="2.7"/>
                    <g transform="translate(11.2, 13.5)"><g class="duty-walker-leg-a"><path d="M 0 0 L 0.6 3.7 L -0.3 7.5" stroke="#1e40af" stroke-width="2.2"/></g></g>
                    <g transform="translate(12.0, 8.5)"><g class="duty-walker-arm-b"><path d="M 0 0 L -0.4 2.8 L 1.1 4.9" stroke="#2563eb" stroke-width="1.9"/></g></g>
                </svg>
            </div>`;

window.openMyDutyModal = () => {
            if (!_canAccessCsDuty()) return;
            if (!window._myDutyViewer) window._myDutyViewer = window.getMyDutyMe();
            let modal = document.getElementById('myDutyModal');
            if (!modal) {
                modal = document.createElement('div');
                modal.id = 'myDutyModal';
                modal.className = 'fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-[10400] flex items-center justify-center p-1.5 sm:p-2';
                modal.onclick = (e) => { if (e.target === modal) window.closeMyDutyModal(); };
                modal.innerHTML = `
                    <div class="bg-white rounded-2xl w-full max-w-[420px] max-h-[92dvh] sm:max-h-[88dvh] shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-pop-in" onclick="event.stopPropagation()">
<div class="px-3 sm:px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/80 shrink-0">
                            <h3 class="text-sm font-black text-slate-800 flex items-center gap-1.5 min-w-0 truncate"><i data-lucide="route" class="w-4 h-4 text-blue-600 shrink-0"></i><span class="truncate">我的今日崗位</span></h3>
                            <button type="button" onclick="window.closeMyDutyModal()" class="w-7 h-7 rounded-full hover:bg-slate-200/70 flex items-center justify-center text-slate-400 shrink-0"><i data-lucide="x" class="w-4 h-4"></i></button>
                        </div>
                        <div id="myDutyChips" class="px-3.5 py-2 border-b border-slate-100 flex items-center justify-between gap-2 bg-white shrink-0"></div>
                        <div id="myDutyBody" class="px-1 sm:px-1.5 pb-3 pt-2 overflow-y-auto scrollbar-hide flex-1"></div>
                    </div>`;
                document.body.appendChild(modal);
                if (window.lucide) lucide.createIcons({ root: modal });
            }
            if (!window._myDutyResizeBound) {
                window._myDutyResizeBound = true;
                let _dutyResizeRaf = 0;
                window.addEventListener('resize', () => {
                    if (!document.getElementById('myDutyModal') || _dutyResizeRaf) return;
                    _dutyResizeRaf = requestAnimationFrame(() => {
                        _dutyResizeRaf = 0;
                        if (document.getElementById('myDutyModal')) window.drawMyDutyMetroTrack?.(false);
                    });
                });
            }
            if (window._myDutyWalkerTimer) clearInterval(window._myDutyWalkerTimer);
            window._myDutyWalkerTimer = setInterval(() => {
                if (!document.getElementById('myDutyModal')) {
                    clearInterval(window._myDutyWalkerTimer);
                    window._myDutyWalkerTimer = null;
                    return;
                }
                window.updateMyDutyMetroProgress?.(true);
            }, 1000);
            window.renderMyDutyModal();
        };

window.closeMyDutyModal = () => {
            if (window._myDutyWalkerTimer) {
                clearInterval(window._myDutyWalkerTimer);
                window._myDutyWalkerTimer = null;
            }
            if (window._myDutyResizeObs) {
                window._myDutyResizeObs.disconnect();
                window._myDutyResizeObs = null;
            }
            document.getElementById('myDutyModal')?.remove();
        };

        window.refreshMyDutyIfOpen = () => {
            if (!document.getElementById('myDutyModal')) return;
            if (!_canAccessCsDuty()) {
                window.closeMyDutyModal?.();
                return;
            }
            const wrap = document.getElementById('myDutyMetroWrap');
            if (wrap && wrap._metroCache) {
                const today = getNowInputStrs().date;
                const viewer = window._myDutyViewer || '';
                const all = window.getCsTodayMergedShifts();
                const nodes = all.filter(s => s.name === viewer);
                const now = window.getNow();
                const curMins = now.getHours() * 60 + now.getMinutes();
                const activeIdx = nodes.findIndex(n => curMins >= n.sM && curMins < n.eM);
                const checks = (window.dutyChecksStore || {})[today] || {};
                const nextSig = JSON.stringify({
                    viewer,
                    activeIdx,
                    nodes: nodes.map(n => `${n.loc}|${n.start}|${n.end}|${!!checks[`${n.name}|${n.start}|${n.loc}`]}`)
                });
// 同一時段內僅更新小人與軌道進度，不重建 DOM 避免閃動與跳頂
                if (wrap.dataset.renderSig === nextSig) {
                    window.updateMyDutyMetroProgress?.(false);
                    return;
                }
            }
            window.renderMyDutyModal();
        };

window.updateMyDutyMetroProgress = (checkStageChange = false) => {
            const wrap = document.getElementById('myDutyMetroWrap');
            const walker = document.getElementById('myDutyWalker');
            const cache = wrap?._metroCache;
            const curW = wrap ? (wrap.clientWidth || wrap.offsetWidth) : 0;
            const curH = wrap ? (wrap.clientHeight || wrap.offsetHeight) : 0;
            if (!wrap || !cache || cache.wrapW !== curW || cache.wrapH !== curH) {
                window.drawMyDutyMetroTrack?.();
                return;
            }
const { pts, segLens, cumLens, totalLen, arrows, basePathEl, curPathEl, curFlowPathEl, curMaskPathEl, greyPathEl, segPathsD } = cache;
            const now = window.getNow();
            const curMins = now.getHours() * 60 + now.getMinutes();
            const curExactMins = curMins + now.getSeconds() / 60;

            if (checkStageChange) {
                const liveIdx = pts.findIndex(p => curMins >= p.sM && curMins < p.eM);
                if (String(liveIdx) !== String(wrap.dataset.activeNodeIdx ?? '')) {
                    window.renderMyDutyModal();
                    return;
                }
            }

            const placeWalker = (x, y, facingLeft, isWalking) => {
                if (!walker) return;
                if (!walker.dataset.svgReady) {
                    walker.innerHTML = `<div class="duty-walker-flip" style="display:inline-block;transform-origin:center;transition:transform 0.2s ease;">${DUTY_WALKER_SVG}</div>`;
                    walker.style.position = 'absolute';
                    walker.style.left = '0px';
                    walker.style.top = '0px';
                    walker.style.zIndex = '25';
                    walker.style.pointerEvents = 'none';
                    walker.dataset.svgReady = '1';
                }
                const hadPos = walker.dataset.positioned === '1';
                const nextTrans = hadPos ? 'transform 1s linear' : 'none';
                const nextTransform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -76%)`;
                if (walker.style.transition !== nextTrans) walker.style.transition = nextTrans;
                if (walker.style.transform !== nextTransform) walker.style.transform = nextTransform;
                if (walker.classList.contains('hidden')) walker.classList.remove('hidden');
                const walkFlag = isWalking ? '1' : '0';
                if (walker.dataset.walking !== walkFlag) {
                    walker.dataset.walking = walkFlag;
                    walker.classList.toggle('is-walking', !!isWalking);
                }
                walker.dataset.positioned = '1';
                const flipEl = walker.querySelector('.duty-walker-flip');
                const faceFlag = facingLeft ? '1' : '0';
                if (flipEl && flipEl.dataset.facingLeft !== faceFlag) {
                    flipEl.dataset.facingLeft = faceFlag;
                    flipEl.classList.toggle('is-left', !!facingLeft);
                    flipEl.style.transform = facingLeft ? 'scaleX(-1)' : 'scaleX(1)';
                }
            };

            if (pts.length === 1) {
                const p0 = pts[0];
                placeWalker(p0.cx, p0.cy, false, curExactMins >= p0.sM && curExactMins < p0.eM);
                return;
            }

let walkDist = 0;
            let greyDist = 0;
            let segWalkDist = 0;
            let isWalking = false;
            let fallbackLeft = false;
            let activeSegIdx = -1;
            const lastPt = pts[pts.length - 1];

            if (curExactMins <= pts[0].sM) {
                walkDist = 0;
                greyDist = 0;
                isWalking = false;
                fallbackLeft = false;
            } else if (curExactMins >= lastPt.eM) {
                walkDist = totalLen;
                greyDist = totalLen;
                isWalking = false;
                fallbackLeft = lastPt.row % 2 === 1;
            } else if (curExactMins >= lastPt.sM) {
                walkDist = totalLen;
                greyDist = totalLen;
                isWalking = true;
                fallbackLeft = lastPt.row % 2 === 1;
            } else {
                for (let i = 0; i < pts.length - 1; i++) {
                    if (curExactMins >= pts[i].sM && curExactMins < pts[i + 1].sM) {
                        const span = Math.max(1, pts[i + 1].sM - pts[i].sM);
                        const frac = Math.min(1, Math.max(0, (curExactMins - pts[i].sM) / span));
                        greyDist = cumLens[i];
                        segWalkDist = segLens[i] * frac;
                        walkDist = greyDist + segWalkDist;
                        isWalking = true;
                        activeSegIdx = i;
                        fallbackLeft = pts[i].row % 2 === 1;
                        break;
                    }
                }
            }

            walkDist = Math.min(totalLen, Math.max(0, walkDist));
            greyDist = Math.min(totalLen, Math.max(0, greyDist));

            if (curPathEl && curFlowPathEl) {
                const activeD = (activeSegIdx >= 0 && segPathsD) ? segPathsD[activeSegIdx] : '';
                const segLen = activeSegIdx >= 0 ? (segLens[activeSegIdx] || 0) : 0;
                if (activeD && segWalkDist > 0.5) {
                    if (curPathEl.dataset.lastD !== activeD) {
                        curPathEl.dataset.lastD = activeD;
                        curPathEl.setAttribute('d', activeD);
                        curFlowPathEl.setAttribute('d', activeD);
                        if (curMaskPathEl) curMaskPathEl.setAttribute('d', activeD);
                    }
                    const dash = `${segWalkDist.toFixed(1)} ${(segLen + 16).toFixed(1)}`;
                    if (curPathEl.dataset.lastDash !== dash) {
                        curPathEl.dataset.lastDash = dash;
                        curPathEl.setAttribute('stroke-dasharray', dash);
                        if (curMaskPathEl) curMaskPathEl.setAttribute('stroke-dasharray', dash);
                    }
                    if (curPathEl.style.display !== '') curPathEl.style.display = '';
                    if (curFlowPathEl.style.display !== '') curFlowPathEl.style.display = '';
                } else {
                    if (curPathEl.style.display !== 'none') curPathEl.style.display = 'none';
                    if (curFlowPathEl.style.display !== 'none') curFlowPathEl.style.display = 'none';
                }
            }

            if (greyPathEl) {
                if (greyDist > 0.5) {
                    const gDash = `${greyDist.toFixed(1)} ${(totalLen + 16).toFixed(1)}`;
                    if (greyPathEl.dataset.lastDash !== gDash) {
                        greyPathEl.dataset.lastDash = gDash;
                        greyPathEl.setAttribute('stroke-dasharray', gDash);
                    }
                    if (greyPathEl.style.display !== '') greyPathEl.style.display = '';
                } else {
                    if (greyPathEl.style.display !== 'none') greyPathEl.style.display = 'none';
                }
            }

            arrows.forEach(ar => {
                if (!ar.el) return;
                const nextStroke = (ar.dist <= greyDist) ? '#94a3b8' : '#ffffff';
                if (ar.lastStroke !== nextStroke) {
                    ar.lastStroke = nextStroke;
                    ar.el.setAttribute('stroke', nextStroke);
                }
            });

            if (basePathEl && typeof basePathEl.getPointAtLength === 'function') {
                const walkerPt = basePathEl.getPointAtLength(walkDist);
                const prevPt = basePathEl.getPointAtLength(Math.max(0, walkDist - 3));
                const nextPt = basePathEl.getPointAtLength(Math.min(totalLen, walkDist + 3));
                const dx = nextPt.x - prevPt.x;
                const dy = nextPt.y - prevPt.y;
                // 水平移動時嚴格跟隨前進方向；垂直過彎向下時自動朝向下一排前進方向
                const facingLeft = Math.abs(dx) > 0.25
                    ? (dx < 0)
                    : (dy > 0.25 ? !fallbackLeft : fallbackLeft);
                placeWalker(walkerPt.x, walkerPt.y, facingLeft, isWalking);
            }
        };

        window.drawMyDutyMetroTrack = () => {
            const wrap = document.getElementById('myDutyMetroWrap');
            const svg = document.getElementById('myDutyMetroSvg');
            const walker = document.getElementById('myDutyWalker');
            if (!wrap || !svg) return;
            const dots = Array.from(wrap.querySelectorAll('[data-duty-dot]'))
                .sort((a, b) => Number(a.dataset.dutyDot) - Number(b.dataset.dutyDot));
            const wrapW = wrap.clientWidth || wrap.offsetWidth;
            const wrapH = wrap.clientHeight || wrap.offsetHeight;
            if (!wrapW || !wrapH || !dots.length) {
                svg.innerHTML = '';
                wrap._metroCache = null;
                if (walker) walker.classList.add('hidden');
                return;
            }

            // 以純佈局偏移計算圓心，完全不受 CSS 縮放與呼吸動畫影響
            const getLayoutCenter = (el) => {
                let x = el.offsetWidth / 2;
                let y = el.offsetHeight / 2;
                let cur = el;
                let reached = false;
                while (cur) {
                    if (cur === wrap) { reached = true; break; }
                    x += cur.offsetLeft;
                    y += cur.offsetTop;
                    cur = cur.offsetParent;
                }
                if (reached) return { cx: x, cy: y };
                const wr = wrap.getBoundingClientRect();
                const r = el.getBoundingClientRect();
                const sx = wr.width ? (wr.width / wrapW) : 1;
                const sy = wr.height ? (wr.height / wrapH) : 1;
                return { cx: (r.left - wr.left + r.width / 2) / sx, cy: (r.top - wr.top + r.height / 2) / sy };
            };

            const pts = dots.map(dot => {
                const { cx, cy } = getLayoutCenter(dot);
                return {
                    cx,
                    cy,
                    row: Number(dot.dataset.dutyRow) || 0,
                    sM: Number(dot.dataset.dutyStart) || 0,
                    eM: Number(dot.dataset.dutyEnd) || 0
                };
            });

if (pts.length === 1) {
                svg.innerHTML = '';
                wrap._metroCache = { pts, segLens: [], cumLens: [0], totalLen: 0, arrows: [], basePathEl: null, curPathEl: null, curFlowPathEl: null, curMaskPathEl: null, greyPathEl: null, segPathsD: [], wrapW, wrapH };
                window.updateMyDutyMetroProgress(false);
                return;
            }

            const dParts = [`M ${pts[0].cx.toFixed(1)} ${pts[0].cy.toFixed(1)}`];
            const segPathsD = [];
            const arrows = [];

            for (let i = 0; i < pts.length - 1; i++) {
                const a = pts[i];
                const b = pts[i + 1];
                const segCmds = [`M ${a.cx.toFixed(1)} ${a.cy.toFixed(1)}`];
                if (a.row === b.row) {
                    const lineCmd = `L ${b.cx.toFixed(1)} ${b.cy.toFixed(1)}`;
                    dParts.push(lineCmd);
                    segCmds.push(lineCmd);
                    arrows.push({ segIdx: i, x: (a.cx + b.cx) / 2, y: a.cy, dir: b.cx > a.cx ? 'right' : 'left' });
                } else {
                    const turnRight = a.row % 2 === 0;
                    const railX = turnRight ? (wrapW - 5.5) : 5.5;
                    const dy = Math.abs(b.cy - a.cy);
                    const r = Math.max(4, Math.min(16, dy / 2, Math.abs(railX - a.cx), Math.abs(railX - b.cx)));
                    const cmds = turnRight
                        ? [
                            `L ${(railX - r).toFixed(1)} ${a.cy.toFixed(1)}`,
                            `Q ${railX.toFixed(1)} ${a.cy.toFixed(1)} ${railX.toFixed(1)} ${(a.cy + r).toFixed(1)}`,
                            `L ${railX.toFixed(1)} ${(b.cy - r).toFixed(1)}`,
                            `Q ${railX.toFixed(1)} ${b.cy.toFixed(1)} ${(railX - r).toFixed(1)} ${b.cy.toFixed(1)}`,
                            `L ${b.cx.toFixed(1)} ${b.cy.toFixed(1)}`
                        ]
                        : [
                            `L ${(railX + r).toFixed(1)} ${a.cy.toFixed(1)}`,
                            `Q ${railX.toFixed(1)} ${a.cy.toFixed(1)} ${railX.toFixed(1)} ${(a.cy + r).toFixed(1)}`,
                            `L ${railX.toFixed(1)} ${(b.cy - r).toFixed(1)}`,
                            `Q ${railX.toFixed(1)} ${b.cy.toFixed(1)} ${(railX + r).toFixed(1)} ${b.cy.toFixed(1)}`,
                            `L ${b.cx.toFixed(1)} ${b.cy.toFixed(1)}`
                        ];
                    dParts.push(...cmds);
                    segCmds.push(...cmds);
                    arrows.push({ segIdx: i, x: railX, y: (a.cy + b.cy) / 2, dir: 'down' });
                }
                segPathsD.push(segCmds.join(' '));
            }

            const fullD = dParts.join(' ');
            const segMeasureHtml = segPathsD.map((d, idx) => `<path data-duty-seg="${idx}" d="${d}" fill="none" stroke="none"/>`).join('');
            const arrowHtml = arrows.map((ar, idx) => {
                const rot = ar.dir === 'right' ? 0 : (ar.dir === 'down' ? 90 : 180);
                return `<path data-duty-arrow="${idx}" d="M -2.2 -3 L 2.2 0 L -2.2 3" transform="translate(${ar.x.toFixed(1)}, ${ar.y.toFixed(1)}) rotate(${rot})" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" opacity="0.95"/>`;
            }).join('');

svg.setAttribute('viewBox', `0 0 ${wrapW} ${wrapH}`);
            svg.innerHTML = `
                <defs>
                    <mask id="myDutyCurMask" maskUnits="userSpaceOnUse" x="-20" y="-20" width="${wrapW + 40}" height="${wrapH + 40}">
                        <path id="myDutyCurMaskPath" d="" fill="none" stroke="#ffffff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
                    </mask>
                </defs>
                <path id="myDutyBasePath" d="${fullD}" fill="none" stroke="#8cc63f" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
                <path id="myDutyCurPath" d="" fill="none" stroke="#2563eb" stroke-width="7.4" stroke-linecap="round" stroke-linejoin="round" style="display:none;"/>
                <path id="myDutyCurFlowPath" class="duty-route-flow" d="" fill="none" stroke="#dbeafe" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="9 15" opacity="0.85" mask="url(#myDutyCurMask)" style="display:none;"/>
                <path id="myDutyGreyPath" d="${fullD}" fill="none" stroke="#cbd5e1" stroke-width="7.6" stroke-linecap="round" stroke-linejoin="round" style="display:none;"/>
                ${segMeasureHtml}
                ${arrowHtml}`;

            const basePathEl = svg.querySelector('#myDutyBasePath');
            const curPathEl = svg.querySelector('#myDutyCurPath');
            const curFlowPathEl = svg.querySelector('#myDutyCurFlowPath');
            const curMaskPathEl = svg.querySelector('#myDutyCurMaskPath');
            const greyPathEl = svg.querySelector('#myDutyGreyPath');
            const segLens = segPathsD.map((_, idx) => svg.querySelector(`[data-duty-seg="${idx}"]`)?.getTotalLength() || 0);
            const cumLens = [0];
            for (let i = 0; i < segLens.length; i++) cumLens.push(cumLens[i] + segLens[i]);
            const totalLen = basePathEl?.getTotalLength() || cumLens[cumLens.length - 1] || 1;

            arrows.forEach((ar, idx) => {
                ar.dist = cumLens[ar.segIdx] + segLens[ar.segIdx] * 0.5;
                ar.el = svg.querySelector(`[data-duty-arrow="${idx}"]`);
            });

            wrap._metroCache = { pts, segLens, cumLens, totalLen, arrows, basePathEl, curPathEl, curFlowPathEl, curMaskPathEl, greyPathEl, segPathsD, wrapW, wrapH };
            if (typeof ResizeObserver !== 'undefined') {
                if (window._myDutyResizeObs) window._myDutyResizeObs.disconnect();
                window._myDutyResizeObs = new ResizeObserver(() => {
                    const el = document.getElementById('myDutyMetroWrap');
                    if (!el || !el._metroCache) return;
                    const w = el.clientWidth || el.offsetWidth;
                    const h = el.clientHeight || el.offsetHeight;
                    if (w && h && (w !== el._metroCache.wrapW || h !== el._metroCache.wrapH)) {
                        window.drawMyDutyMetroTrack?.();
                    }
                });
                window._myDutyResizeObs.observe(wrap);
            }
            window.updateMyDutyMetroProgress(false);
        };

        window.renderMyDutyModal = () => {
            const modal = document.getElementById('myDutyModal');
            const chipsEl = document.getElementById('myDutyChips');
            const bodyEl = document.getElementById('myDutyBody');
            if (!modal || !chipsEl || !bodyEl) return;
            if (!_canAccessCsDuty()) {
                window.closeMyDutyModal?.();
                return;
            }
            const today = getNowInputStrs().date;
            const now = window.getNow();
            const curMins = now.getHours() * 60 + now.getMinutes();
            const me = window.getMyDutyMe();
            const viewer = window._myDutyViewer || '';
            const all = window.getCsTodayMergedShifts();
            const scheduledNames = Array.from(new Set(all.map(s => s.name)));
            const fmt = (mins) => {
                const h = Math.floor(mins / 60), m = mins % 60;
                return h > 0 ? `${h} 小時 ${m} 分` : `${m} 分鐘`;
            };
            const avatar = (name, sz) => window.buildCleanAvatarBadgeHtml
                ? window.buildCleanAvatarBadgeHtml(window.getMemberProfile(name), { sizeCls: sz || 'w-6 h-6' })
                : '';
            const label = (n) => window.esc(window.getScheduleDisplayLabel ? window.getScheduleDisplayLabel(n) : n);

            const chipNames = Array.from(new Set([...scheduledNames, ...(me ? [me] : [])]));
            chipsEl.innerHTML = chipNames.length
                ? `
                    <span class="text-[11px] font-black text-slate-500 shrink-0">客服人員</span>
                    <select id="myDutyMemberSelect" onchange="window.setMyDutyViewer(this.value)"
                        style="text-align-last: center;"
                        class="bg-white border border-slate-300 focus:border-rose-400 rounded-full px-3.5 py-1 text-xs font-black text-slate-800 text-center min-w-[136px] focus:outline-none cursor-pointer shadow-2xs transition-colors">
<option value="" ${!viewer ? 'selected' : ''}>選擇客服人員</option>
                        ${chipNames.map(n => `<option value="${window.escAttr(n)}" ${n === viewer ? 'selected' : ''}>${label(n)}</option>`).join('')}
                    </select>`
                : '<span class="text-[11px] font-bold text-slate-400">今天尚無客服排班</span>';

            let bodyHtml = '';
            if (!viewer) {
                bodyHtml = `<div class="py-8 text-center text-xs font-bold text-slate-500 leading-relaxed">請先在上方選單選擇客服人員，<br>系統會記住並顯示今天完整的崗位路線。</div>`;
            } else {
                const nodes = all.filter(s => s.name === viewer);
                const checks = (window.dutyChecksStore || {})[today] || {};
                if (!nodes.length) {
                    bodyHtml = `<div class="py-8 text-center text-xs font-bold text-slate-400">${label(viewer)} 今天沒有排班</div>`;
                } else {
                    const keyOf = (n) => `${n.name}|${n.start}|${n.loc}`;

                    const renderNodeItem = (n, globalIdx, rowIdx) => {
                        const st = DUTY_LOC_STYLE[n.loc] || { name: n.loc, cls: 'bg-slate-50 border-slate-300 text-slate-700', dot: 'bg-slate-400' };
                        const isRest = n.loc === 'pt_7';
                        const isCur = curMins >= n.sM && curMins < n.eM;
                        const isPast = curMins >= n.eM;
                        const key = keyOf(n);
                        const checked = !!checks[key];
                        const skipSwap = isRest || n.loc === 'pt_1';
                        const takeFrom = skipSwap ? null : all.find(o => o.loc === n.loc && o.name !== viewer && Math.abs(o.eM - n.sM) <= 1);
                        const handTo = skipSwap ? null : all.find(o => o.loc === n.loc && o.name !== viewer && Math.abs(o.sM - n.eM) <= 1);

                        const swapTimeCls = isCur ? 'text-[9px] sm:text-[10px] px-[2px] sm:px-[3px]' : 'text-[8.5px] sm:text-[9px] px-[2px]';
                        const swapNameCls = isCur ? 'text-[10px] sm:text-[11px]' : 'text-[9.5px] sm:text-[10px]';
                        const swapTagCls = isCur ? 'text-[8px] sm:text-[9px]' : 'text-[7.5px] sm:text-[8.5px]';
                        const swapIconSize = isCur ? 'w-[14px] h-2.5 sm:w-[17px] sm:h-3' : 'w-[13px] h-2.5 sm:w-[15px] sm:h-2.5';

                        const swapLines = [];
                        if (takeFrom) {
                            const isTakePassed = isCur && curMins > n.sM;
                            swapLines.push(
                                `<div class="flex flex-wrap items-center justify-center gap-x-0.5 gap-y-0 leading-tight ${isTakePassed ? 'opacity-70' : ''}" title="${n.start} 上崗：${label(viewer)} 接替 ${label(takeFrom.name)}">
                                    <span class="font-mono ${swapTimeCls} font-black py-0 rounded bg-blue-100 text-blue-700 tracking-tighter shrink-0">${n.start}</span>
                                    <span class="inline-flex items-center whitespace-nowrap ${swapNameCls} font-bold text-slate-800 tracking-tighter"><span class="text-blue-700 font-black">${label(viewer)}</span><span class="${swapTagCls} text-slate-700 font-bold">(接替)</span>${buildDutyHandoffSvg('text-blue-600', swapIconSize)}<span>${label(takeFrom.name)}</span></span>
                                </div>`
                            );
                        }
                        if (handTo) {
                            swapLines.push(
                                `<div class="flex flex-wrap items-center justify-center gap-x-0.5 gap-y-0 leading-tight ${isCur ? 'bg-emerald-50 rounded px-0.5 py-[1px] ring-1 ring-emerald-300/80' : ''}" title="${n.end} 交班：${label(handTo.name)} 接替 ${label(viewer)}">
                                    <span class="font-mono ${swapTimeCls} font-black py-0 rounded bg-emerald-100 text-emerald-700 tracking-tighter shrink-0">${n.end}</span>
                                    <span class="inline-flex items-center whitespace-nowrap ${swapNameCls} font-bold text-slate-800 tracking-tighter"><span class="text-emerald-700 font-black">${label(handTo.name)}</span><span class="${swapTagCls} text-slate-700 font-bold">(接替)</span>${buildDutyHandoffSvg('text-emerald-600', swapIconSize)}<span>${label(viewer)}</span></span>
                                </div>`
                            );
                        }
                        const swapHtml = swapLines.length
                            ? `<div class="${isCur ? 'mt-1.5 bg-white/90 rounded-lg px-0.5 sm:px-1 py-1 space-y-1' : 'mt-1 bg-white/80 rounded-md px-0.5 py-0.5 space-y-0.5'} border border-black/5">${swapLines.join('')}</div>`
                            : '';

                        const isDimPast = isPast && !isCur;
                        const dotSizeCls = isCur ? 'w-6 h-6 border-[2.5px]' : 'w-5 h-5 border-[2px]';
                        const dotInner = checked
                            ? '<svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7"/></svg>'
                            : `<span class="w-2 h-2 rounded-full ${isCur ? 'bg-white shadow-xs' : (isDimPast ? 'bg-slate-400' : 'bg-[#1e3a5f]')}"></span>`;
                        const dotCls = checked
                            ? `${isDimPast ? 'bg-slate-400 border-slate-500' : 'bg-emerald-500'} ${isCur ? 'border-white duty-now-dot-core is-done' : (isDimPast ? '' : 'border-emerald-700')} text-white`
                            : (isCur
                                ? 'bg-blue-600 border-white duty-now-dot-core'
                                : (isDimPast
                                    ? 'bg-slate-100 border-slate-400 hover:border-slate-500'
                                    : 'bg-white border-[#1e3a5f] hover:border-emerald-600'));
                        const dotAttrs = `data-duty-dot="${globalIdx}" data-duty-row="${rowIdx}" data-duty-start="${n.sM}" data-duty-end="${n.eM}"`;

                        const rawCircle = isRest
                            ? `<div ${dotAttrs} class="${dotSizeCls} rounded-full ${isCur ? 'bg-blue-600 border-white text-white duty-now-dot-core' : (isDimPast ? 'bg-slate-100 border-slate-400 text-slate-400' : 'bg-white border-slate-600 text-slate-600')} flex items-center justify-center shadow-xs">${DUTY_COFFEE_SVG}</div>`
                            : `<button type="button" ${dotAttrs} onclick="window.toggleMyDutyCheck('${window.jsAttr(key)}')" class="${dotSizeCls} rounded-full flex items-center justify-center shadow-xs transition-transform active:scale-90 ${dotCls}" title="${checked ? '取消完成' : '標記完成'}">${dotInner}</button>`;

                        const rippleCls = checked ? 'duty-now-ripple is-done' : 'duty-now-ripple';
                        const circle = isCur
                            ? `<div class="duty-now-dot-wrap"><span class="${rippleCls}"></span>${rawCircle}</div>`
                            : rawCircle;

                        const cardSizeCls = isCur
                            ? 'w-full min-h-[88px] rounded-2xl border-2 px-1 sm:px-2 py-2 sm:py-2.5'
                            : 'w-[96%] sm:w-[92%] rounded-xl border px-1 py-1';
                        const cardStyleCls = isDimPast
                            ? 'bg-slate-100/90 border-slate-300 text-slate-400 grayscale opacity-75'
                            : `${st.cls} ${isCur ? 'ring-2 ring-blue-500 shadow-md' : 'opacity-90'}`;
                        const titleCls = isCur ? 'text-[17px]' : 'text-[13px]';
                        const timeCls = isCur ? 'text-[13.5px]' : 'text-[11px]';

                        return `
                            <div data-duty-key="${window.escAttr(key)}" data-duty-cur="${isCur ? '1' : '0'}" data-duty-past="${isDimPast ? '1' : '0'}" class="flex-1 min-w-0 flex flex-col items-center justify-end px-0.5">
                                <div class="${cardSizeCls} flex flex-col justify-center text-center transition-colors ${cardStyleCls}">
                                    <div class="flex items-center justify-center gap-1 min-w-0">
                                        <span data-duty-title class="${titleCls} font-black truncate leading-tight ${checked ? 'line-through decoration-2' : ''}">${window.esc(st.name)}</span>
                                        ${isCur ? '<span class="text-[10.5px] font-black bg-blue-600 text-white px-1.5 py-[1px] rounded-full shrink-0 shadow-xs">現在</span>' : ''}
                                    </div>
                                    <div class="font-mono ${timeCls} font-black opacity-85 leading-tight mt-0.5">${n.start}–${n.end}</div>
                                    ${swapHtml}
                                </div>
                                <div class="mt-0.5 h-6 flex items-center justify-center relative z-10">${circle}</div>
                            </div>`;
                    };

                    const rows = [];
                    for (let i = 0; i < nodes.length; i += 2) rows.push(nodes.slice(i, i + 2));
                    const activeNodeIdx = nodes.findIndex(n => curMins >= n.sM && curMins < n.eM);
                    const renderSig = JSON.stringify({
                        viewer,
                        activeIdx: activeNodeIdx,
                        nodes: nodes.map(n => `${n.loc}|${n.start}|${n.end}|${!!checks[keyOf(n)]}`)
                    });

                    const flowHtml = `
                        <div id="myDutyMetroWrap" data-active-node-idx="${activeNodeIdx}" data-render-sig="${window.escAttr(renderSig)}" class="relative px-2 pt-0.5 pb-1">
                            <svg id="myDutyMetroSvg" class="absolute inset-0 w-full h-full pointer-events-none z-0 overflow-visible"></svg>
                            <div id="myDutyWalker" class="duty-walker-anchor absolute pointer-events-none z-[25] hidden" style="transform: translate(-50%, -76%);"></div>
                            <div class="relative z-10 flex flex-col" style="gap: 28px;">
                                ${rows.map((row, rIdx) => {
                                    const isRev = rIdx % 2 === 1;
                                    const isSingle = row.length === 1;
                                    const cellsHtml = row.map((n, cIdx) => renderNodeItem(n, rIdx * 2 + cIdx, rIdx)).join('')
                                        + (isSingle ? '<div class="flex-1 px-0.5"></div>' : '');
                                    return `<div class="flex ${isRev ? 'flex-row-reverse' : 'flex-row'} items-end">${cellsHtml}</div>`;
                                }).join('')}
                            </div>
                        </div>`;

                    bodyHtml = `
                        <div class="flex items-center gap-2 mb-2.5 px-0.5 min-w-0">
                            ${avatar(viewer, 'w-8 h-8')}
                            <div class="min-w-0">
                                <div class="text-sm font-black text-slate-800 truncate">${label(viewer)}</div>
                                <div class="text-[10px] font-bold text-slate-500">${today}</div>
                            </div>
                        </div>
                        ${flowHtml}`;
                }
            }

const prevScrollTop = bodyEl.scrollTop;
            bodyEl.innerHTML = bodyHtml;
            bodyEl.scrollTop = prevScrollTop;
            requestAnimationFrame(() => window.drawMyDutyMetroTrack?.());
        };

// === 企業微信 Webhook：客服組提前 15 分鐘換崗提醒（走 Cloudflare Worker 轉發） ===
        window.WECOM_NOTIFY_PROXY_URL = 'https://summer-cherry-d66e.abcd666628431.workers.dev';
        window._wecomHandoverSentMap = getLocal('work_cache_wecom_handover_sent', {});

        const DEFAULT_WECOM_CONFIG = {
            showMentionLine: false,
            titlePrefix: '⏰【換崗位提醒',
            customTitlePrefix: '🔔【崗位提醒',
            userIds: {}, // { [name]: 'CS011-2' }（企微帳號 userid，用於自動觸發藍色 @ 提醒）
            customReminders: [],
            overrides: {} // { [sentKey]: { disabled?, triggerTime?, customContent? } }
        };

        const normalizeWecomOverrides = (raw) => {
            if (!raw || typeof raw !== 'object') return {};
            const out = {};
            const todayStr = (typeof getNowInputStrs === 'function' ? getNowInputStrs().date : '') || '';
            const todayMs = todayStr ? Date.parse(`${todayStr}T00:00:00Z`) : NaN;
            Object.entries(raw).forEach(([k, v]) => {
                if (!k || !v || typeof v !== 'object') return;
                const datePart = k.slice(0, 10);
                if (!isNaN(todayMs) && /^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
                    const dMs = Date.parse(`${datePart}T00:00:00Z`);
                    if (!isNaN(dMs) && (todayMs - dMs) > 7 * 86400000) return;
                }
                const entry = {};
                if (v.disabled === true) entry.disabled = true;
                const normT = normalizeWecomTimeStr(v.triggerTime);
                if (normT) entry.triggerTime = normT;
                if (typeof v.customContent === 'string' && v.customContent.trim()) {
                    entry.customContent = v.customContent;
                }
                if (Object.keys(entry).length > 0) out[k] = entry;
            });
            return out;
        };

        const CUSTOM_REMINDER_LOC_OPTIONS = [
            { value: 'all', label: '全部崗位' },
            { value: 'pt_1', label: '客服室' },
            { value: 'pt_3', label: '花園仔' },
            { value: 'pt_4', label: '魚檔' },
            { value: 'pt_5', label: '整體巡邏' },
            { value: 'pt_2', label: '一樓大清點' },
            { value: 'pt_6', label: '地面層 大清點' },
            { value: 'pt_10', label: '活動' },
            { value: 'custom', label: '自訂崗位名稱...' }
        ];

        const CUSTOM_REMINDER_MODES = [
            { value: 'daily', label: '循環', desc: '每天或指定星期重複' },
            { value: 'once', label: '1次', desc: '指定日期只發一次' },
            { value: 'interval', label: '定時', desc: '時段內每隔固定時間發送' }
        ];

        const CUSTOM_REMINDER_WEEKDAYS = [
            { day: 1, label: '一' },
            { day: 2, label: '二' },
            { day: 3, label: '三' },
            { day: 4, label: '四' },
            { day: 5, label: '五' },
            { day: 6, label: '六' },
            { day: 0, label: '日' }
        ];

        const CUSTOM_REMINDER_INTERVALS = [15, 30, 45, 60, 90, 120, 180];
        const ALL_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

        const normalizeWecomTimeStr = (raw) => {
            const m = String(raw || '').trim().match(/^(\d{1,2}):(\d{1,2})$/);
            if (!m) return '';
            const h = parseInt(m[1], 10);
            const min = parseInt(m[2], 10);
            if (isNaN(h) || isNaN(min) || h < 0 || h > 23 || min < 0 || min > 59) return '';
            return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
        };

        const normalizeWecomDateStr = (raw) => {
            const m = String(raw || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
            return m ? m[0] : '';
        };

        const parseWecomTimeToMins = (timeStr) => {
            const norm = normalizeWecomTimeStr(timeStr);
            if (!norm) return -1;
            const [h, m] = norm.split(':').map(Number);
            return h * 60 + m;
        };

        const getDateStrWeekday = (dateStr) => {
            const norm = normalizeWecomDateStr(dateStr);
            if (!norm) return new Date().getDay();
            const [y, m, d] = norm.split('-').map(Number);
            return new Date(y, m - 1, d).getDay();
        };

        const normalizeWeekdays = (arr) => {
            if (!Array.isArray(arr) || !arr.length) return [...ALL_WEEKDAYS];
            const set = new Set();
            arr.forEach(v => {
                const n = parseInt(v, 10);
                if (!isNaN(n) && n >= 0 && n <= 6) set.add(n);
            });
            return set.size ? Array.from(set).sort((a, b) => a - b) : [...ALL_WEEKDAYS];
        };

        const formatWeekdaysShort = (weekdays) => {
            const norm = normalizeWeekdays(weekdays);
            if (norm.length === 7) return '每天';
            const ordered = CUSTOM_REMINDER_WEEKDAYS.filter(w => norm.includes(w.day)).map(w => w.label);
            return `每週${ordered.join('、')}`;
        };

        const expandWecomCustomReminderTimesForDate = (cr, dateStr) => {
            if (!cr || !cr.enabled || !String(cr.message || '').trim()) return [];
            const mode = cr.mode || 'daily';
            const startTime = normalizeWecomTimeStr(cr.time);
            if (!startTime) return [];

            if (mode === 'once') {
                const targetDate = normalizeWecomDateStr(cr.date);
                if (!targetDate || targetDate !== dateStr) return [];
                return [startTime];
            }

            const dow = getDateStrWeekday(dateStr);
            const weekdays = normalizeWeekdays(cr.weekdays);
            if (!weekdays.includes(dow)) return [];

            if (mode === 'interval') {
                const startM = parseWecomTimeToMins(startTime);
                const endTime = normalizeWecomTimeStr(cr.endTime) || '18:00';
                const endM = parseWecomTimeToMins(endTime);
                const step = Math.max(5, Math.min(720, parseInt(cr.intervalMins, 10) || 60));
                if (startM < 0) return [];
                if (endM < startM) return [startTime];
                const out = [];
                for (let t = startM; t <= endM && out.length < 96; t += step) {
                    out.push(window._formatWecomMinsToHHMM(t));
                }
                return out;
            }

            return [startTime];
        };

        const normalizeWecomCustomReminders = (list) => {
            if (!Array.isArray(list)) return [];
            const validLocs = new Set(CUSTOM_REMINDER_LOC_OPTIONS.map(o => o.value));
            const validModes = new Set(['daily', 'once', 'interval']);
            const fallbackDate = (typeof getNowInputStrs === 'function' ? getNowInputStrs().date : '') || '';
            return list.map((item, idx) => {
                if (!item || typeof item !== 'object') return null;
                const loc = validLocs.has(item.loc) ? item.loc : 'all';
                const mode = validModes.has(item.mode) ? item.mode : 'daily';
                const time = normalizeWecomTimeStr(item.time) || '09:00';
                const endTime = normalizeWecomTimeStr(item.endTime) || '18:00';
                const intervalMins = Math.max(5, Math.min(720, parseInt(item.intervalMins, 10) || 60));
                const date = mode === 'once' ? (normalizeWecomDateStr(item.date) || fallbackDate) : '';
                const weekdays = normalizeWeekdays(item.weekdays);
                const message = String(item.message || '').trim();
                const id = String(item.id || `cr_${Date.now()}_${idx}`).trim();
                return {
                    id,
                    enabled: item.enabled !== false,
                    loc,
                    customLocName: loc === 'custom' ? String(item.customLocName || '').trim() : '',
                    mode,
                    time,
                    endTime,
                    intervalMins,
                    date,
                    weekdays,
                    message,
                    autoIncludeOnDuty: item.autoIncludeOnDuty !== false
                };
            }).filter(Boolean).sort((a, b) => parseWecomTimeToMins(a.time) - parseWecomTimeToMins(b.time));
        };

        window.getWecomCustomLocLabel = (item) => {
            if (!item) return '全部崗位';
            if (item.loc === 'all') return '全部崗位';
            if (item.loc === 'custom') return String(item.customLocName || '').trim() || '自訂崗位';
            return DUTY_LOC_STYLE[item.loc]?.name || item.loc || '全部崗位';
        };

        window.getWecomCustomModeBadge = (mode) => {
            if (mode === 'once') return '單次提醒';
            if (mode === 'interval') return '定時提醒';
            return '循環提醒';
        };

        window.getWecomNotifyConfig = (overrideCfg = null) => {
            const saved = (overrideCfg && typeof overrideCfg === 'object')
                ? overrideCfg
                : getLocal('work_cache_wecom_notify_config', null);
            return {
                showMentionLine: saved?.showMentionLine !== undefined ? !!saved.showMentionLine : DEFAULT_WECOM_CONFIG.showMentionLine,
                titlePrefix: saved?.titlePrefix !== undefined ? String(saved.titlePrefix) : DEFAULT_WECOM_CONFIG.titlePrefix,
                customTitlePrefix: saved?.customTitlePrefix !== undefined ? String(saved.customTitlePrefix) : DEFAULT_WECOM_CONFIG.customTitlePrefix,
                userIds: {
                    ...DEFAULT_WECOM_CONFIG.userIds,
                    ...(saved?.userIds && typeof saved.userIds === 'object' ? saved.userIds : {})
                },
                customReminders: normalizeWecomCustomReminders(saved?.customReminders),
                overrides: normalizeWecomOverrides(saved?.overrides)
            };
        };

        window.saveWecomNotifyConfig = (nextCfg) => {
            if (!_requireWecomAdmin()) return null;
            const merged = {
                showMentionLine: nextCfg?.showMentionLine !== undefined ? !!nextCfg.showMentionLine : false,
                titlePrefix: nextCfg?.titlePrefix !== undefined ? String(nextCfg.titlePrefix) : DEFAULT_WECOM_CONFIG.titlePrefix,
                customTitlePrefix: nextCfg?.customTitlePrefix !== undefined ? String(nextCfg.customTitlePrefix) : DEFAULT_WECOM_CONFIG.customTitlePrefix,
                userIds: {
                    ...(nextCfg?.userIds && typeof nextCfg.userIds === 'object' ? nextCfg.userIds : {})
                },
                customReminders: normalizeWecomCustomReminders(nextCfg?.customReminders),
                overrides: normalizeWecomOverrides(nextCfg?.overrides)
            };
            safeSetLocal('work_cache_wecom_notify_config', merged);
            syncConfig('wecom_notify_config', { config: merged }, false);
            window.scheduleCloudflareReminderSync?.(true);
            return merged;
        };

        window._cfReminderSyncTimer = null;
        window._cfReminderSyncInFlight = false;
        window._lastCfReminderSyncSig = '';

        const _fastWecomHash = (str) => {
            let h1 = 0x811c9dc5;
            let h2 = 0x811c9dc5;
            for (let i = 0; i < str.length; i++) {
                const c = str.charCodeAt(i);
                h1 ^= c;
                h1 = Math.imul(h1, 0x01000193);
                h2 ^= (c + i);
                h2 = Math.imul(h2, 0x01000193);
            }
            return `v2_${str.length}_${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}`;
        };

        window.buildCloudflareReminderSnapshot = () => {
            const baseDateStr = getNowInputStrs().date;
            const [y, m, d] = baseDateStr.split('-').map(Number);
            const schedules = {};
            const multi = (typeof csMultiDaySchedules === 'object' && csMultiDaySchedules) ? csMultiDaySchedules : {};
            for (let offset = 0; offset < 7; offset++) {
                const dt = new Date(y, (m || 1) - 1, (d || 1) + offset);
                const ds = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
                let list = Array.isArray(multi[ds]) ? multi[ds] : [];
                if (offset === 0 && !list.length && Array.isArray(csSchedulesStore) && csSchedulesStore.length) {
                    list = csSchedulesStore;
                }
                if (list.length) schedules[ds] = list;
            }
            const config = window.getWecomNotifyConfig();
            const signature = _fastWecomHash(JSON.stringify({ schedules, config }));
            return { schedules, config, signature };
        };

        // 保存 Worker 密鑰於本機（僅具備提醒設定權限之裝置可讀取／寫入，避免重整網頁後自動同步 401 失效）
        let _wecomWorkerSecretMem = (() => {
            try { return String(localStorage.getItem('work_wecom_worker_secret') || '').trim(); } catch (_) { return ''; }
        })();

        const _getWecomWorkerSecret = () => {
            if (!_canManageWecomReminders()) return '';
            if (!_wecomWorkerSecretMem) {
                try { _wecomWorkerSecretMem = String(localStorage.getItem('work_wecom_worker_secret') || '').trim(); } catch (_) {}
            }
            return _wecomWorkerSecretMem;
        };
        window.setWecomWorkerSecret = (val) => {
            if (!_requireWecomAdmin()) return;
            _wecomWorkerSecretMem = String(val || '').trim();
            try {
                if (_wecomWorkerSecretMem) localStorage.setItem('work_wecom_worker_secret', _wecomWorkerSecretMem);
                else localStorage.removeItem('work_wecom_worker_secret');
            } catch (_) {}
        };
        const _updateWecomCloudSyncBadge = () => {
            const el = document.getElementById('wecomCloudSyncBadge');
            if (!el) return;
            const st = window._cfReminderSyncStatus || null;
            if (!st) {
                const lastOk = (() => { try { return localStorage.getItem('work_cf_last_sync_ok_time') || ''; } catch (_) { return ''; } })();
                el.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full border bg-slate-50 text-slate-500 border-slate-200 shrink-0';
                el.textContent = lastOk ? `☁️ 上次同步 ${lastOk}` : '☁️ 待同步';
                return;
            }
            if (st.ok) {
                el.className = 'text-[10px] font-black px-2 py-0.5 rounded-full border bg-emerald-50 text-emerald-700 border-emerald-200 shrink-0';
                el.textContent = `✅ 雲端已同步 ${st.time}`;
            } else {
                el.className = 'text-[10px] font-black px-2 py-0.5 rounded-full border bg-rose-50 text-rose-700 border-rose-200 shrink-0';
                el.textContent = `⚠️ 同步失敗 (${st.reason || '請檢查密鑰'})`;
            }
        };
        const _buildWecomWorkerHeaders = (withJson = true) => {
            const headers = withJson ? { 'Content-Type': 'application/json' } : {};
            const sec = _getWecomWorkerSecret();
            if (sec) headers['X-Worker-Secret'] = sec;
            return headers;
        };

        window.syncRemindersToCloudflare = async (force = false) => {
            if (!_canManageWecomReminders()) return false;
            const url = (window.WECOM_NOTIFY_PROXY_URL || '').trim();
            if (!url || !navigator.onLine || window._cfReminderSyncInFlight) return false;
            const snap = window.buildCloudflareReminderSnapshot();
            let savedSig = window._lastCfReminderSyncSig;
            if (!savedSig) {
                try { savedSig = localStorage.getItem('work_cf_last_sync_sig') || ''; } catch (_) {}
            }
            if (!force && savedSig && savedSig === snap.signature) return true;

            window._cfReminderSyncInFlight = true;
            try {
                const res = await fetch(url, {
                    method: 'POST',
                    headers: _buildWecomWorkerHeaders(true),
                    body: JSON.stringify({
                        action: 'sync',
                        schedules: snap.schedules,
                        config: snap.config,
                        signature: snap.signature
                    })
                });
                const data = await res.json().catch(() => ({}));
                if (typeof data?.hasKv === 'boolean') {
                    window._cfCloudSchedulerActive = data.hasKv;
                    try { localStorage.setItem('work_cf_cloud_scheduler_active', data.hasKv ? '1' : '0'); } catch (_) {}
                }
                if (data?.sent && typeof data.sent === 'object') {
                    const prevLocal = getLocal('work_cache_wecom_handover_sent', {});
                    const mergedSent = { ...(prevLocal || {}), ...(window._wecomHandoverSentMap || {}), ...data.sent };
                    window._wecomHandoverSentMap = mergedSent;
                    safeSetLocal('work_cache_wecom_handover_sent', mergedSent);
                    if (document.getElementById('wecomFormatModal') && typeof window.refreshWecomFormatPreview === 'function') {
                        window.refreshWecomFormatPreview();
                    }
                }
                if (data?.ok) {
                    window._lastCfReminderSyncSig = snap.signature;
                    const nowStr = window.getNow ? `${String(window.getNow().getHours()).padStart(2, '0')}:${String(window.getNow().getMinutes()).padStart(2, '0')}` : '';
                    window._cfReminderSyncStatus = { ok: true, time: nowStr, reason: '' };
                    try {
                        localStorage.setItem('work_cf_last_sync_sig', snap.signature);
                        if (nowStr) localStorage.setItem('work_cf_last_sync_ok_time', nowStr);
                    } catch (_) {}
                    _updateWecomCloudSyncBadge();
                    return true;
                }
                const errReason = res.status === 401 ? '密鑰不符' : (data?.error || `HTTP ${res.status}`);
                window._cfReminderSyncStatus = { ok: false, time: '', reason: errReason };
                _updateWecomCloudSyncBadge();
                return false;
            } catch (err) {
                console.warn('[WeCom] 自動同步提醒至 Cloudflare 略過：', err?.message || err);
                window._cfReminderSyncStatus = { ok: false, time: '', reason: '網路異常' };
                _updateWecomCloudSyncBadge();
                return false;
            } finally {
                window._cfReminderSyncInFlight = false;
            }
        };

        window.refreshWecomCloudSentStatus = async (force = false) => {
            if (!_canManageWecomReminders()) return null;
            const url = (window.WECOM_NOTIFY_PROXY_URL || '').trim();
            if (!url || !navigator.onLine) return null;
            const now = Date.now();
            if (!force && window._lastCfSentPollAt && (now - window._lastCfSentPollAt) < 45000) {
                return window._cfCloudSchedulerActive;
            }
            window._lastCfSentPollAt = now;
            try {
                const res = await fetch(`${url.replace(/\/+$/, '')}/sent-status`, { method: 'GET', headers: _buildWecomWorkerHeaders(false) });
                const data = await res.json().catch(() => ({}));
                if (typeof data?.hasKv === 'boolean') {
                    window._cfCloudSchedulerActive = data.hasKv;
                    try { localStorage.setItem('work_cf_cloud_scheduler_active', data.hasKv ? '1' : '0'); } catch (_) {}
                }
                if (data?.sent && typeof data.sent === 'object') {
                    const prevLocal = getLocal('work_cache_wecom_handover_sent', {});
                    const mergedSent = { ...(prevLocal || {}), ...(window._wecomHandoverSentMap || {}), ...data.sent };
                    window._wecomHandoverSentMap = mergedSent;
                    safeSetLocal('work_cache_wecom_handover_sent', mergedSent);
                    if (document.getElementById('wecomFormatModal') && typeof window.refreshWecomFormatPreview === 'function') {
                        window.refreshWecomFormatPreview();
                    }
                }
                return typeof data?.hasKv === 'boolean' ? data.hasKv : null;
            } catch (_) {
                return null;
            }
        };

        window.scheduleCloudflareReminderSync = (force = false) => {
            if (!_canManageWecomReminders()) return;
            clearTimeout(window._cfReminderSyncTimer);
            window._cfReminderSyncTimer = setTimeout(() => {
                window.syncRemindersToCloudflare(force);
            }, force ? 300 : 1000);
        };

        window._formatWecomSlotTime = window._formatWecomSlotTime || ((timeStr) => {
            const [hRaw, mRaw] = String(timeStr || '0:0').split(':').map(Number);
            const h = isNaN(hRaw) ? 0 : hRaw;
            const m = isNaN(mRaw) ? 0 : mRaw;
            const period = h < 12 ? '上午' : (h === 12 ? '中午' : (h < 18 ? '下午' : '晚上'));
            const h12 = h === 0 ? 12 : (h > 12 ? h - 12 : h);
            return m > 0 ? `${period}${h12}點${m}分` : `${period}${h12}點`;
        });

        window._formatWecomMinsToHHMM = window._formatWecomMinsToHHMM || ((mins) => {
            const safe = ((Math.round(Number(mins) || 0) % 1440) + 1440) % 1440;
            const h = String(Math.floor(safe / 60)).padStart(2, '0');
            const m = String(safe % 60).padStart(2, '0');
            return `${h}:${m}`;
        });

        window.getWecomMemberUserId = (name, cfg = null) => {
            const c = cfg || window.getWecomNotifyConfig();
            return String(c.userIds?.[name] || '').trim().replace(/^@+/, '');
        };

        const getWecomEligibleShifts = (allShifts) => {
            const all = Array.isArray(allShifts) ? allShifts : [];
            const fieldShifts = all.filter(s => s && s.loc !== 'pt_7' && s.loc !== 'pt_1');
            const restShifts = all.filter(s => s && s.loc === 'pt_7');
            const firstFieldStartMins = fieldShifts.length
                ? Math.min(...fieldShifts.map(s => s.sM))
                : null;

            // 排除朝早第一轉（全天最早時段且無前一手接替）的現場班次
            const handoverShifts = fieldShifts.filter(s => {
                if (firstFieldStartMins !== null && s.sM === firstFieldStartMins) {
                    const prev = fieldShifts.find(o => o.loc === s.loc && o.name !== s.name && Math.abs(o.eM - s.sM) <= 1);
                    if (!prev) return false;
                }
                return true;
            });

            return { fieldShifts, handoverShifts, restShifts };
        };

        window.buildWecomHandoverPayload = (startStr, list, allFieldShifts, cfg = null) => {
            const c = cfg || window.getWecomNotifyConfig();
            const blocks = [];
            const mentionUserIds = new Set();
            let hasHandover = false;
            let hasRest = false;

            const addMember = (name) => {
                if (!name) return;
                const uid = window.getWecomMemberUserId(name, c);
                if (uid) mentionUserIds.add(uid);
            };

            const locGroups = new Map();
            const restGroups = new Map();

            (list || []).forEach(s => {
                if (s.loc === 'pt_7') {
                    hasRest = true;
                    addMember(s.name);
                    const timeRange = `${s.start}–${s.end}`;
                    if (!restGroups.has(timeRange)) restGroups.set(timeRange, []);
                    restGroups.get(timeRange).push(`👤 ${s.name}`);
                    return;
                }
                hasHandover = true;
                const locName = DUTY_LOC_STYLE[s.loc]?.name || s.loc;
                const prev = (allFieldShifts || []).find(o => o.loc === s.loc && o.name !== s.name && Math.abs(o.eM - s.sM) <= 1);
                addMember(s.name);
                let personLine = `👤 ${s.name}`;
                if (prev) {
                    addMember(prev.name);
                    personLine = `👤 ${s.name} 接替→ ${prev.name}`;
                }
                const timeRange = `${s.start}–${s.end}`;
                if (!locGroups.has(locName)) locGroups.set(locName, { locId: s.loc, entries: [] });
                locGroups.get(locName).entries.push({ personLine, timeRange });
            });

            // 排序：一樓大清點(pt_2)固定倒數第二、地面層 大清點(pt_6)固定最底
            const locRank = (locId, locName) => {
                if (locId === 'pt_6' || locName === '地面層 大清點') return 2;
                if (locId === 'pt_2' || locName === '一樓大清點') return 1;
                return 0;
            };
            const orderedLocGroups = Array.from(locGroups.entries()).sort((a, b) => {
                return locRank(a[1].locId, a[0]) - locRank(b[1].locId, b[0]);
            });

            orderedLocGroups.forEach(([locName, group]) => {
                const entries = group.entries;
                const uniqueTimes = new Set(entries.map(e => e.timeRange));
                if (uniqueTimes.size === 1) {
                    const personLines = entries.map(e => e.personLine).join('\n');
                    blocks.push(`📍 ${locName}\n${personLines}\n🕒 ${entries[0].timeRange}`);
                } else {
                    const detailLines = entries.map(e => `${e.personLine}\n🕒 ${e.timeRange}`).join('\n');
                    blocks.push(`📍 ${locName}\n${detailLines}`);
                }
            });
            restGroups.forEach((personLines, timeRange) => {
                blocks.push(`${personLines.join('\n')}\n🕒 ${timeRange}`);
            });

            const slotTime = window._formatWecomSlotTime(startStr);
            const uids = Array.from(mentionUserIds);
            const mentionText = (c.showMentionLine && uids.length)
                ? `\n\n────────────\n🔔 提醒對象：\n`
                : '';

            let rawTitle = String(c.titlePrefix || DEFAULT_WECOM_CONFIG.titlePrefix).trim();
            if (!hasHandover && hasRest) {
                rawTitle = '☕【休息提醒';
            }
            const headerLine = rawTitle.includes('【')
                ? `${rawTitle.replace(/】+$/, '')}｜${slotTime}】`
                : `${rawTitle}｜${slotTime}`;
            const content = `${headerLine}\n\n${blocks.join('\n\n')}${mentionText}`;

            return {
                content,
                mentionedList: c.showMentionLine ? uids : []
            };
        };

        window.buildWecomCustomReminderPayload = (item, allShifts = [], cfg = null, overrideTimeStr = null) => {
            const c = cfg || window.getWecomNotifyConfig();
            const locName = window.getWecomCustomLocLabel(item);
            const activeTime = normalizeWecomTimeStr(overrideTimeStr || item.time) || item.time || '09:00';
            const targetMins = parseWecomTimeToMins(activeTime);
            const mentionUserIds = new Set();
            const lines = [`📍 ${locName}`];

            if (item.autoIncludeOnDuty !== false && item.loc !== 'all' && item.loc !== 'custom' && targetMins >= 0) {
                const seenNames = new Set();
                const onDuty = (allShifts || []).filter(s => {
                    if (s.loc !== item.loc) return false;
                    if (targetMins < s.sM || targetMins >= s.eM) return false;
                    if (seenNames.has(s.name)) return false;
                    seenNames.add(s.name);
                    return true;
                });
                if (onDuty.length) {
                    onDuty.forEach(s => {
                        const uid = window.getWecomMemberUserId(s.name, c);
                        if (uid) mentionUserIds.add(uid);
                    });
                    lines.push(`👤 當值人員：${onDuty.map(s => `${s.name}（${s.start}–${s.end}）`).join('、')}`);
                }
            }

            const msgText = String(item.message || '').trim() || '（未填寫提醒內容）';
            lines.push(`📝 ${msgText}`);

            const slotTime = window._formatWecomSlotTime(activeTime);
            const uids = Array.from(mentionUserIds);
            const mentionText = (c.showMentionLine && uids.length)
                ? `\n\n────────────\n🔔 提醒對象：\n`
                : '';

            const rawTitle = String(c.customTitlePrefix || DEFAULT_WECOM_CONFIG.customTitlePrefix).trim();
            const headerLine = rawTitle.includes('【')
                ? `${rawTitle.replace(/】+$/, '')}｜${slotTime}】`
                : `${rawTitle}｜${slotTime}`;
            const content = `${headerLine}\n\n${lines.join('\n')}${mentionText}`;

            return {
                content,
                mentionedList: c.showMentionLine ? uids : []
            };
        };

        window.buildWecomSamplePayload = (cfg) => {
            return window.buildWecomHandoverPayload(
                '10:00',
                [
                    { name: '譚建安', loc: 'pt_3', start: '10:00', end: '11:00', sM: 600, eM: 660 },
                    { name: '小華', loc: 'pt_4', start: '10:00', end: '11:00', sM: 600, eM: 660 }
                ],
                [
                    { name: '阿明', loc: 'pt_3', start: '09:00', end: '10:00', sM: 540, eM: 600 },
                    { name: '譚建安', loc: 'pt_3', start: '10:00', end: '11:00', sM: 600, eM: 660 },
                    { name: '小華', loc: 'pt_4', start: '10:00', end: '11:00', sM: 600, eM: 660 }
                ],
                cfg
            );
        };

        // 計算今日一整天所有會自動發送的提醒（分為「換崗」與「自訂」兩組，各自排序與標記下一則）
        window.getTodayWecomHandoverPlans = (cfg = null) => {
            if (!_canAccessCsDuty() && !_canManageWecomReminders()) {
                return { summary: '', restSummary: '', customSummary: '', handoverItems: [], restItems: [], customItems: [], items: [] };
            }
            const c = cfg || window.getWecomNotifyConfig();
            const all = window.getCsTodayMergedShifts ? window.getCsTodayMergedShifts() : [];
            const { fieldShifts, handoverShifts, restShifts } = getWecomEligibleShifts(all);
            const today = getNowInputStrs().date;
            const now = window.getNow();
            const curMins = now.getHours() * 60 + now.getMinutes();
            const sentMap = window._wecomHandoverSentMap || {};

            const assignGroupStatuses = (rawList, nextLabel) => {
                const overrides = c.overrides || {};
                const processed = rawList.map(item => {
                    const ov = (item.sentKey && overrides[item.sentKey]) ? overrides[item.sentKey] : null;
                    const triggerTimeStr = ov?.triggerTime || item.triggerTimeStr;
                    const triggerMins = ov?.triggerTime ? parseWecomTimeToMins(ov.triggerTime) : item.triggerMins;
                    const isDisabled = !!ov?.disabled;
                    const hasCustomContent = !!(ov?.customContent && ov.customContent.trim());
                    const isModified = !!(isDisabled || ov?.triggerTime || hasCustomContent);
                    const built = hasCustomContent
                        ? { ...item.built, content: ov.customContent }
                        : item.built;
                    const canStillFire = ov?.triggerTime
                        ? (!item.isSent && !isDisabled && curMins <= (triggerMins + 1))
                        : (!isDisabled && item.canStillFire);
                    return {
                        ...item,
                        defaultTriggerTimeStr: item.triggerTimeStr,
                        defaultContent: item.built.content,
                        triggerTimeStr,
                        triggerMins,
                        isDisabled,
                        isModified,
                        hasCustomContent,
                        override: ov,
                        canStillFire,
                        built
                    };
                });

                processed.sort((a, b) => a.triggerMins - b.triggerMins);
                let foundNext = false;
                return processed.map(item => {
                    let status = 'upcoming';
                    let badgeText = '待發送';
                    let statusLabel = `預計 ${item.triggerTimeStr} 自動發送（${item.detailNote}）`;

                    if (item.isDisabled) {
                        status = 'disabled';
                        badgeText = '已停用';
                        statusLabel = `已手動停用此則提醒（${item.detailNote}）`;
                    } else if (item.isSent) {
                        status = 'sent';
                        badgeText = '已發送';
                        statusLabel = `${item.triggerTimeStr} 已發送（${item.detailNote}）`;
                    } else if (item.canStillFire) {
                        if (!foundNext) {
                            foundNext = true;
                            const diffTrigger = item.triggerMins - curMins;
                            const countdown = diffTrigger <= 0 ? '即將觸發' : `約 ${diffTrigger} 分鐘後`;
                            status = 'next';
                            badgeText = nextLabel;
                            statusLabel = `預計 ${item.triggerTimeStr} 自動發送（${countdown}｜${item.detailNote}）`;
                        }
                    } else if (item.isMissed) {
                        status = 'missed';
                        badgeText = '已過時機';
                        statusLabel = `${item.triggerTimeStr} 已過提前提醒時機（${item.detailNote}）`;
                    } else {
                        status = 'passed';
                        badgeText = '已過時段';
                        statusLabel = `原訂 ${item.triggerTimeStr} 發送（${item.detailNote}）`;
                    }

                    return {
                        id: item.id,
                        sentKey: item.sentKey || '',
                        type: item.type,
                        typeLabel: item.typeLabel,
                        startStr: item.startStr,
                        triggerMins: item.triggerMins,
                        triggerTimeStr: item.triggerTimeStr,
                        defaultTriggerTimeStr: item.defaultTriggerTimeStr,
                        defaultContent: item.defaultContent,
                        locSummary: item.locSummary,
                        contentSummary: item.contentSummary,
                        isDisabled: item.isDisabled,
                        isModified: item.isModified,
                        hasCustomContent: item.hasCustomContent,
                        override: item.override,
                        status,
                        badgeText,
                        statusLabel,
                        built: item.built
                    };
                });
            };

            // 1. 換崗位提醒（跳過朝早第一轉無接替班次）
            const handoverMap = new Map();
            handoverShifts.forEach(s => {
                if (!handoverMap.has(s.start)) {
                    handoverMap.set(s.start, { startStr: s.start, sM: s.sM, list: [] });
                }
                const g = handoverMap.get(s.start);
                if (s.sM < g.sM) g.sM = s.sM;
                g.list.push(s);
            });

            const rawHandover = Array.from(handoverMap.values()).map(g => {
                const triggerMins = g.sM - 10;
                const triggerTimeStr = window._formatWecomMinsToHHMM(triggerMins);
                const sentKey = `${today}|${g.startStr}`;
                const isSent = !!sentMap[sentKey];
                const locNames = Array.from(new Set(g.list.map(s => DUTY_LOC_STYLE[s.loc]?.name || s.loc).filter(Boolean)));
                const briefParts = g.list.map(s => {
                    const prev = fieldShifts.find(o => o.loc === s.loc && o.name !== s.name && Math.abs(o.eM - s.sM) <= 1);
                    return prev ? `${s.name}接替${prev.name}` : s.name;
                });
                return {
                    id: `ho_${g.startStr}`,
                    sentKey,
                    type: 'handover',
                    typeLabel: '換崗',
                    startStr: g.startStr,
                    triggerMins,
                    triggerTimeStr,
                    locSummary: locNames.join('、') || '現場崗位',
                    contentSummary: `${briefParts.join('、')}（${g.startStr} 換崗）`,
                    isSent,
                    canStillFire: !isSent && (g.sM - curMins) >= 5,
                    isMissed: !isSent && (g.sM - curMins) < 5 && g.sM > curMins,
                    detailNote: `對應 ${g.startStr} 換崗`,
                    built: window.buildWecomHandoverPayload(g.startStr, g.list, fieldShifts, c)
                };
            });

            const isHandoverSample = rawHandover.length === 0;
            const handoverItems = isHandoverSample
                ? [{
                    id: 'ho_sample',
                    type: 'handover',
                    typeLabel: '換崗',
                    startStr: '10:00',
                    triggerMins: 585,
                    triggerTimeStr: '09:45',
                    locSummary: '花園仔、魚檔',
                    contentSummary: '譚建安接替阿明、小華（10:00 換崗範例）',
                    status: 'sample',
                    badgeText: '範例',
                    statusLabel: '今日無換崗排班（以下為格式範例）',
                    built: window.buildWecomSamplePayload(c)
                }]
                : assignGroupStatuses(rawHandover, '下一班');

            // 2. 人員休息提醒（獨立分組，休息開始前 15 分鐘提醒）
            const restMap = new Map();
            restShifts.forEach(s => {
                if (!restMap.has(s.start)) {
                    restMap.set(s.start, { startStr: s.start, sM: s.sM, list: [] });
                }
                const g = restMap.get(s.start);
                if (s.sM < g.sM) g.sM = s.sM;
                g.list.push(s);
            });

            const rawRest = Array.from(restMap.values()).map(g => {
                const triggerMins = g.sM - 10;
                const triggerTimeStr = window._formatWecomMinsToHHMM(triggerMins);
                const sentKey = `${today}|rest|${g.startStr}`;
                const isSent = !!sentMap[sentKey];
                const briefParts = g.list.map(s => `[休]${s.name}`);
                return {
                    id: `rs_${g.startStr}`,
                    sentKey,
                    type: 'rest',
                    typeLabel: '休息',
                    startStr: g.startStr,
                    triggerMins,
                    triggerTimeStr,
                    locSummary: '休息',
                    contentSummary: `${briefParts.join('、')}（${g.startStr} 休息）`,
                    isSent,
                    canStillFire: !isSent && (g.sM - curMins) >= 5,
                    isMissed: !isSent && (g.sM - curMins) < 5 && g.sM > curMins,
                    detailNote: `對應 ${g.startStr} 休息`,
                    built: window.buildWecomHandoverPayload(g.startStr, g.list, fieldShifts, c)
                };
            });
            const restItems = assignGroupStatuses(rawRest, '下一休');

            // 3. 自訂崗位提醒（展開循環／1次／定時的所有今日觸發時段）
            const allEnabledCustom = (c.customReminders || []).filter(r => r && r.enabled && String(r.message || '').trim());
            const rawCustom = [];
            let otherDayCustomCount = 0;

            allEnabledCustom.forEach(cr => {
                const times = expandWecomCustomReminderTimesForDate(cr, today);
                if (!times.length) {
                    otherDayCustomCount += 1;
                    return;
                }
                const locLabel = window.getWecomCustomLocLabel(cr);
                const modeNote = cr.mode === 'once'
                    ? '僅此 1 次'
                    : (cr.mode === 'interval' ? `每 ${cr.intervalMins} 分鐘定時` : formatWeekdaysShort(cr.weekdays));
                const msgBrief = String(cr.message || '').trim().replace(/\s+/g, ' ');
                times.forEach(timeStr => {
                    const triggerMins = parseWecomTimeToMins(timeStr);
                    const sentKey = `${today}|custom|${cr.id}|${timeStr}`;
                    const isSent = !!sentMap[sentKey];
                    rawCustom.push({
                        id: `cu_${cr.id}_${timeStr}`,
                        sentKey,
                        type: 'custom',
                        typeLabel: window.getWecomCustomModeBadge(cr.mode),
                        startStr: timeStr,
                        triggerMins,
                        triggerTimeStr: timeStr,
                        locSummary: locLabel,
                        contentSummary: msgBrief,
                        isSent,
                        canStillFire: !isSent && curMins <= (triggerMins + 5),
                        isMissed: false,
                        detailNote: `${locLabel}｜${modeNote}`,
                        built: window.buildWecomCustomReminderPayload(cr, all, c, timeStr)
                    });
                });
            });

            const customItems = assignGroupStatuses(rawCustom, '下一則');
            const items = [...(isHandoverSample ? [] : handoverItems), ...restItems, ...customItems]
                .sort((a, b) => a.triggerMins - b.triggerMins);

            const handoverPending = isHandoverSample ? 0 : handoverItems.filter(it => it.status === 'next' || it.status === 'upcoming').length;
            const restPending = restItems.filter(it => it.status === 'next' || it.status === 'upcoming').length;
            const customPending = customItems.filter(it => it.status === 'next' || it.status === 'upcoming').length;

            return {
                isSample: isHandoverSample && restItems.length === 0 && customItems.length === 0,
                isHandoverSample,
                today,
                otherDayCustomCount,
                handoverCount: isHandoverSample ? 0 : handoverItems.length,
                restCount: restItems.length,
                customCount: customItems.length,
                handoverSummary: isHandoverSample
                    ? '今日無客服換崗排班（以下為格式範例）'
                    : `今日換崗共 ${handoverItems.length} 則（待發送 ${handoverPending} 則）`,
                restSummary: restItems.length > 0
                    ? `今日休息提醒共 ${restItems.length} 則（待發送 ${restPending} 則）`
                    : '今日無排定休息時段',
                customSummary: customItems.length > 0
                    ? `今日自訂共 ${customItems.length} 則（待發送 ${customPending} 則）`
                    : '今日無排定發送的自訂提醒',
                handoverItems,
                restItems,
                customItems,
                items
            };
        };

        window.sendWecomNotification = async (content, mentionedList = [], dedupeKey = '', opts = {}) => {
            if (!_requireWecomAdmin()) return false;
            const url = (window.WECOM_NOTIFY_PROXY_URL || '').trim();
            if (!url) return false;
            try {
                const users = Array.from(new Set((mentionedList || []).map(v => String(v || '').trim()).filter(Boolean)));
                const payload = {
                    content,
                    mentioned_list: users
                };
                if (dedupeKey) payload.dedupeKey = String(dedupeKey);
                if (opts && opts.manualTest === true) payload.manualTest = true;
                const res = await fetch(url, {
                    method: 'POST',
                    headers: _buildWecomWorkerHeaders(true),
                    body: JSON.stringify(payload)
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok || (typeof data.errcode === 'number' && data.errcode !== 0)) {
                    console.error('[WeCom] 通知發送失敗：', res.status, data);
                    window.showToast?.(`⚠️ 推送失敗：${data.errmsg || ('HTTP ' + res.status)}`, true);
                    return false;
                }
                return true;
            } catch (err) {
                console.error('[WeCom] 通知發送異常：', err);
                window.showToast?.('⚠️ 發送異常，請看主控台（F12）', true);
                return false;
            }
        };

        const markLocalWecomSent = (sentKey) => {
            const ts = Date.now();
            window._wecomHandoverSentMap = { ...(window._wecomHandoverSentMap || {}), [sentKey]: ts };
            const localSent = getLocal('work_cache_wecom_handover_sent', {});
            safeSetLocal('work_cache_wecom_handover_sent', { ...(localSent || {}), [sentKey]: ts });
        };

        const acquireWecomSendPermission = async (sentKey) => {
            if (typeof window.claimWecomHandoverSendSlot === 'function') {
                const claim = await window.claimWecomHandoverSendSlot(sentKey);
                if (claim?.claimed) return { ok: true, usedFirebase: true, remoteConfig: claim.remoteConfig || null };
                if (claim?.alreadySent) return { ok: false, alreadySent: true };
            }
            // Firebase 無法存取（如配額超限或離線）時，改交由 Cloudflare 端去重發送，不中斷提醒
            return { ok: true, usedFirebase: false, remoteConfig: null };
        };

        window.checkCsWecomHandoverReminders = async () => {
            if (window._wecomCheckInFlight) return false;
            window._wecomCheckInFlight = true;
            try {
                if (typeof isFastForwarding !== 'undefined' && isFastForwarding) return false;
                if (typeof timeOffset !== 'undefined' && timeOffset !== 0) return false;

                // 單一主控防重複：若 Cloudflare Worker 雲端排程（KV）已啟用，由雲端單一負責自動發送，
                // 網頁端僅同步最新班表與「已發送」狀態，絕不與雲端同時搶發造成雙重通知
                let cfActive = typeof window._cfCloudSchedulerActive === 'boolean' ? window._cfCloudSchedulerActive : null;
                if (cfActive === null) {
                    const cachedFlag = (() => { try { return localStorage.getItem('work_cf_cloud_scheduler_active'); } catch (_) { return null; } })();
                    if (cachedFlag === '1') cfActive = true;
                    else if (cachedFlag === '0') cfActive = false;
                }
                if (cfActive === null || cfActive === true) {
                    const probed = await window.refreshWecomCloudSentStatus?.(cfActive === null);
                    if (typeof probed === 'boolean') cfActive = probed;
                }
                if (cfActive !== false) {
                    // 只要雲端已啟用（或尚未確認雲端停用），網頁端就不自動搶發，杜絕雙重通知
                    return false;
                }

                const all = window.getCsTodayMergedShifts ? window.getCsTodayMergedShifts() : [];
                const today = getNowInputStrs().date;
                const now = window.getNow();
                const curMins = now.getHours() * 60 + now.getMinutes();
                let sentAny = false;

                // 1. 檢查客服組現場崗位換崗提醒（跳過朝早第一轉無接替班次，與休息提醒分開發送）
                const localCfg = window.getWecomNotifyConfig();
                const localOverrides = localCfg.overrides || {};
                const { fieldShifts, handoverShifts, restShifts } = getWecomEligibleShifts(all);
                const handoverByStart = new Map();
                handoverShifts.forEach(s => {
                    const sentKey = `${today}|${s.start}`;
                    const ov = localOverrides[sentKey];
                    if (ov?.disabled) return;
                    if (ov?.triggerTime) {
                        const targetMins = parseWecomTimeToMins(ov.triggerTime);
                        if (targetMins < 0 || curMins < targetMins || curMins > targetMins + 5) return;
                    } else {
                        const diff = s.sM - curMins;
                        if (diff < 5 || diff > 10) return;
                    }
                    if (!handoverByStart.has(s.start)) handoverByStart.set(s.start, []);
                    handoverByStart.get(s.start).push(s);
                });

                for (const [startStr, list] of handoverByStart.entries()) {
                    const sentKey = `${today}|${startStr}`;
                    const latestLocalSent = getLocal('work_cache_wecom_handover_sent', {});
                    if (window._wecomHandoverSentMap?.[sentKey] || latestLocalSent?.[sentKey]) continue;
                    if (!list.length) continue;

                    const perm = await acquireWecomSendPermission(sentKey);
                    if (!perm.ok) continue;

                    const cfg = window.getWecomNotifyConfig(perm.remoteConfig || null);
                    const ov = cfg.overrides?.[sentKey];
                    if (ov?.disabled) continue;
                    const built = window.buildWecomHandoverPayload(startStr, list, fieldShifts, cfg);
                    const finalContent = (ov?.customContent && ov.customContent.trim()) ? ov.customContent : built.content;

                    const ok = await window.sendWecomNotification(finalContent, built.mentionedList, sentKey);
                    if (ok) {
                        markLocalWecomSent(sentKey);
                        sentAny = true;
                    } else if (perm.usedFirebase) {
                        await window.releaseWecomHandoverSendSlot?.(sentKey);
                    }
                }

                // 2. 檢查客服人員休息提醒（獨立發送，休息開始前 15 分鐘或自訂時間觸發）
                const restByStart = new Map();
                restShifts.forEach(s => {
                    const sentKey = `${today}|rest|${s.start}`;
                    const ov = localOverrides[sentKey];
                    if (ov?.disabled) return;
                    if (ov?.triggerTime) {
                        const targetMins = parseWecomTimeToMins(ov.triggerTime);
                        if (targetMins < 0 || curMins < targetMins || curMins > targetMins + 5) return;
                    } else {
                        const diff = s.sM - curMins;
                        if (diff < 5 || diff > 10) return;
                    }
                    if (!restByStart.has(s.start)) restByStart.set(s.start, []);
                    restByStart.get(s.start).push(s);
                });

                for (const [startStr, list] of restByStart.entries()) {
                    const sentKey = `${today}|rest|${startStr}`;
                    const latestLocalSent = getLocal('work_cache_wecom_handover_sent', {});
                    if (window._wecomHandoverSentMap?.[sentKey] || latestLocalSent?.[sentKey]) continue;
                    if (!list.length) continue;

                    const perm = await acquireWecomSendPermission(sentKey);
                    if (!perm.ok) continue;

                    const cfg = window.getWecomNotifyConfig(perm.remoteConfig || null);
                    const ov = cfg.overrides?.[sentKey];
                    if (ov?.disabled) continue;
                    const built = window.buildWecomHandoverPayload(startStr, list, fieldShifts, cfg);
                    const finalContent = (ov?.customContent && ov.customContent.trim()) ? ov.customContent : built.content;

                    const ok = await window.sendWecomNotification(finalContent, built.mentionedList, sentKey);
                    if (ok) {
                        markLocalWecomSent(sentKey);
                        sentAny = true;
                    } else if (perm.usedFirebase) {
                        await window.releaseWecomHandoverSendSlot?.(sentKey);
                    }
                }

                // 3. 檢查自訂崗位提醒（支援循環／1次／定時，即使今日沒有排班仍可正常觸發）
                const dueCustomSlots = [];
                (localCfg.customReminders || []).forEach(cr => {
                    const times = expandWecomCustomReminderTimesForDate(cr, today);
                    times.forEach(timeStr => {
                        const sentKey = `${today}|custom|${cr.id}|${timeStr}`;
                        const ov = localOverrides[sentKey];
                        if (ov?.disabled) return;
                        const activeTimeStr = ov?.triggerTime || timeStr;
                        const targetMins = parseWecomTimeToMins(activeTimeStr);
                        if (targetMins >= 0 && curMins >= targetMins && curMins <= (targetMins + 5)) {
                            dueCustomSlots.push({ cr, timeStr });
                        }
                    });
                });

                for (const { cr, timeStr } of dueCustomSlots) {
                    const sentKey = `${today}|custom|${cr.id}|${timeStr}`;
                    const latestLocalSent = getLocal('work_cache_wecom_handover_sent', {});
                    if (window._wecomHandoverSentMap?.[sentKey] || latestLocalSent?.[sentKey]) continue;

                    const perm = await acquireWecomSendPermission(sentKey);
                    if (!perm.ok) continue;

                    const cfg = window.getWecomNotifyConfig(perm.remoteConfig || null);
                    const ov = cfg.overrides?.[sentKey];
                    if (ov?.disabled) continue;
                    const remoteItem = (cfg.customReminders || []).find(item => item.id === cr.id);
                    const targetItem = perm.remoteConfig ? remoteItem : cr;
                    if (!targetItem || !expandWecomCustomReminderTimesForDate(targetItem, today).includes(timeStr)) {
                        continue;
                    }

                    const built = window.buildWecomCustomReminderPayload(targetItem, all, cfg, timeStr);
                    const finalContent = (ov?.customContent && ov.customContent.trim()) ? ov.customContent : built.content;
                    const ok = await window.sendWecomNotification(finalContent, built.mentionedList, sentKey);
                    if (ok) {
                        markLocalWecomSent(sentKey);
                        sentAny = true;
                    } else if (perm.usedFirebase) {
                        await window.releaseWecomHandoverSendSlot?.(sentKey);
                    }
                }

                return sentAny;
            } catch (err) {
                console.error('[WeCom] 檢查換崗提醒異常：', err);
                return false;
            } finally {
                window._wecomCheckInFlight = false;
            }
        };

        window._wecomModalDraft = null;
        window._wecomModalDirty = false;
        window._wecomModalActiveTab = 'preview';

        window.closeWecomFormatModal = () => {
            window._wecomModalDirty = false;
            window._wecomModalDraft = null;
            document.getElementById('wecomFormatModal')?.remove();
        };

        window.collectWecomFormatModalInput = () => {
            const base = window._wecomModalDraft || window.getWecomNotifyConfig();
            const showMentionEl = document.getElementById('wecomShowMentionLine');
            const titleEl = document.getElementById('wecomTitlePrefix');
            const customTitleEl = document.getElementById('wecomCustomTitlePrefix');

            const showMentionLine = showMentionEl ? !!showMentionEl.checked : !!base.showMentionLine;
            const titlePrefix = titleEl ? titleEl.value.trim() : String(base.titlePrefix || DEFAULT_WECOM_CONFIG.titlePrefix);
            const customTitlePrefix = customTitleEl ? customTitleEl.value.trim() : String(base.customTitlePrefix || DEFAULT_WECOM_CONFIG.customTitlePrefix);
            const activeSet = new Set(Array.isArray(csMembersStore) ? csMembersStore.filter(Boolean) : []);
            const userIds = {};
            Object.entries(base.userIds || {}).forEach(([k, v]) => {
                const cleanVal = String(v || '').trim().replace(/^@+/, '');
                if (!cleanVal) return;
                if (activeSet.size > 0 && !activeSet.has(k)) return;
                userIds[k] = cleanVal;
            });

            document.querySelectorAll('#wecomFormatModal [data-wecom-member]').forEach(row => {
                const name = row.dataset.wecomMember;
                if (!name) return;
                const cleanVal = (row.querySelector('.wecom-member-userid')?.value || '').trim().replace(/^@+/, '');
                if (cleanVal) userIds[name] = cleanVal;
                else delete userIds[name];
            });

            const customReminders = normalizeWecomCustomReminders(base.customReminders || []);
            const overrides = normalizeWecomOverrides(base.overrides || {});
            const next = { showMentionLine, titlePrefix, customTitlePrefix, userIds, customReminders, overrides };
            window._wecomModalDraft = next;
            return next;
        };

        window.updateWecomCustomBadge = () => {
            const badge = document.getElementById('wecomCustomTabCount');
            if (!badge) return;
            const draft = window._wecomModalDraft || window.getWecomNotifyConfig();
            const enabledCount = (draft.customReminders || []).filter(r => r && r.enabled && String(r.message || '').trim()).length;
            badge.textContent = String(enabledCount);
            badge.className = enabledCount > 0
                ? 'ml-1 px-1.5 py-[1px] rounded-full text-[10px] font-black bg-purple-100 text-purple-700 leading-tight'
                : 'ml-1 px-1.5 py-[1px] rounded-full text-[10px] font-black bg-slate-200/80 text-slate-500 leading-tight';
        };

        window.switchWecomModalTab = (tabName) => {
            window.collectWecomFormatModalInput();
            window._wecomModalActiveTab = tabName || 'preview';

            ['preview', 'custom', 'format'].forEach(t => {
                const panel = document.getElementById(`wecomTabPanel_${t}`);
                const btn = document.getElementById(`wecomTabBtn_${t}`);
                const active = t === window._wecomModalActiveTab;
                if (panel) panel.classList.toggle('hidden', !active);
                if (btn) {
                    btn.className = active
                        ? 'flex-1 py-1.5 px-2.5 rounded-lg text-xs font-black bg-white text-slate-800 shadow-xs border border-slate-200/60 transition-all cursor-pointer flex items-center justify-center whitespace-nowrap'
                        : 'flex-1 py-1.5 px-2.5 rounded-lg text-xs font-bold text-slate-500 hover:text-slate-700 border border-transparent transition-all cursor-pointer flex items-center justify-center whitespace-nowrap';
                }
            });

            if (window._wecomModalActiveTab === 'preview') {
                window.refreshWecomFormatPreview(true);
            } else if (window._wecomModalActiveTab === 'custom') {
                window.renderWecomCustomRemindersList();
            }
        };

        window._wecomNewMode = 'daily';
        window._wecomNewWeekdays = [...ALL_WEEKDAYS];

        window.onWecomNewLocChange = () => {
            const sel = document.getElementById('wecomNewLoc');
            const customInput = document.getElementById('wecomNewCustomLoc');
            const autoWrap = document.getElementById('wecomNewAutoDutyWrap');
            const val = sel?.value || 'all';
            if (customInput) customInput.classList.toggle('hidden', val !== 'custom');
            if (autoWrap) autoWrap.classList.toggle('hidden', val === 'all' || val === 'custom');
        };

        window.updateWecomNewIntervalPreview = () => {
            const hint = document.getElementById('wecomNewIntervalHint');
            if (!hint) return;
            const start = normalizeWecomTimeStr(document.getElementById('wecomNewTime')?.value || '');
            const end = normalizeWecomTimeStr(document.getElementById('wecomNewEndTime')?.value || '');
            const step = Math.max(5, Math.min(720, parseInt(document.getElementById('wecomNewIntervalMins')?.value, 10) || 60));
            const sM = parseWecomTimeToMins(start);
            const eM = parseWecomTimeToMins(end);
            if (sM < 0 || eM < 0) {
                hint.textContent = '請選擇開始與結束時間';
                return;
            }
            if (eM < sM) {
                hint.textContent = '⚠️ 結束時間需晚於開始時間';
                return;
            }
            const slots = [];
            for (let t = sM; t <= eM && slots.length < 96; t += step) {
                slots.push(window._formatWecomMinsToHHMM(t));
            }
            const sample = slots.length > 5
                ? `${slots.slice(0, 4).join('、')} … ${slots[slots.length - 1]}`
                : slots.join('、');
            hint.textContent = `預計發送：${sample}（共 ${slots.length} 次）`;
        };

        window._wecomNewWeekdaysPreset = 'all';

        window._wecomCustomExpandedWeekdays = new Set();

        const getWecomWeekdaysPresetKey = (days) => {
            const norm = normalizeWeekdays(days);
            const key = norm.join(',');
            if (key === '0,1,2,3,4,5,6') return 'all';
            if (key === '1,2,3,4,5') return 'weekdays';
            if (key === '0,6') return 'weekend';
            return 'custom';
        };

        const buildWecomRepeatPresetOptionsHtml = (selectedPreset) => [
            { value: 'all', label: '每天' },
            { value: 'weekdays', label: '平日（一至五）' },
            { value: 'weekend', label: '週末（六、日）' },
            { value: 'custom', label: '自訂星期…' }
        ].map(o => `<option value="${o.value}" ${selectedPreset === o.value ? 'selected' : ''}>${o.label}</option>`).join('');

        window.onWecomNewRepeatPresetChange = (preset) => {
            window._wecomNewWeekdaysPreset = preset || 'all';
            if (preset === 'all') window._wecomNewWeekdays = [...ALL_WEEKDAYS];
            else if (preset === 'weekdays') window._wecomNewWeekdays = [1, 2, 3, 4, 5];
            else if (preset === 'weekend') window._wecomNewWeekdays = [0, 6];
            else if (getWecomWeekdaysPresetKey(window._wecomNewWeekdays) !== 'custom') {
                window._wecomNewWeekdays = [1, 2, 3, 4, 5];
            }
            window.renderWecomNewWeekdaysPicker();
        };

        window.renderWecomNewWeekdaysPicker = () => {
            const wrap = document.getElementById('wecomNewWeekdaysWrap');
            const presetSel = document.getElementById('wecomNewRepeatPreset');
            const selected = normalizeWeekdays(window._wecomNewWeekdays);
            const preset = window._wecomNewWeekdaysPreset === 'custom' ? 'custom' : getWecomWeekdaysPresetKey(selected);
            if (presetSel) presetSel.value = preset;
            if (!wrap) return;
            if (preset !== 'custom') {
                wrap.innerHTML = '';
                wrap.classList.add('hidden');
                return;
            }
            wrap.classList.remove('hidden');
            wrap.innerHTML = `
                <div class="flex items-center justify-between gap-2 mb-1">
                    <span class="text-[10.5px] font-bold text-slate-500">選擇重複星期</span>
                    <span class="text-[10.5px] font-black text-purple-700">${window.esc(formatWeekdaysShort(selected))}</span>
                </div>
                <div class="flex items-center gap-1.5 flex-wrap">
                    ${CUSTOM_REMINDER_WEEKDAYS.map(w => {
                        const on = selected.includes(w.day);
                        return `<button type="button" onclick="window.toggleWecomNewWeekday(${w.day})" class="w-7 h-7 rounded-full text-[11px] font-black border transition-all cursor-pointer ${on ? 'bg-purple-600 text-white border-purple-600' : 'bg-white text-slate-500 border-slate-300 hover:border-purple-300'}">${w.label}</button>`;
                    }).join('')}
                </div>`;
        };

        window.toggleWecomNewWeekday = (day) => {
            const cur = normalizeWeekdays(window._wecomNewWeekdays);
            if (cur.includes(day)) {
                if (cur.length <= 1) {
                    window.showToast?.('⚠️ 至少需保留一天', true);
                    return;
                }
                window._wecomNewWeekdays = cur.filter(d => d !== day);
            } else {
                window._wecomNewWeekdays = [...cur, day].sort((a, b) => a - b);
            }
            window._wecomNewWeekdaysPreset = 'custom';
            window.renderWecomNewWeekdaysPicker();
        };

        window.setWecomNewMode = (mode) => {
            window._wecomNewMode = (mode === 'once' || mode === 'interval') ? mode : 'daily';
            const modeSel = document.getElementById('wecomNewModeSelect');
            if (modeSel) modeSel.value = window._wecomNewMode;

            const timeLabel = document.getElementById('wecomNewTimeLabel');
            const onceDateWrap = document.getElementById('wecomNewOnceDateWrap');
            const repeatColWrap = document.getElementById('wecomNewRepeatColWrap');
            const intervalWrap = document.getElementById('wecomNewIntervalWrap');
            const weekdaysWrap = document.getElementById('wecomNewWeekdaysWrap');

            if (timeLabel) {
                timeLabel.textContent = window._wecomNewMode === 'interval' ? '開始時間' : '提醒時間';
            }
            if (onceDateWrap) onceDateWrap.classList.toggle('hidden', window._wecomNewMode !== 'once');
            if (repeatColWrap) repeatColWrap.classList.toggle('hidden', window._wecomNewMode === 'once');
            if (intervalWrap) intervalWrap.classList.toggle('hidden', window._wecomNewMode !== 'interval');

            if (window._wecomNewMode === 'interval') {
                window.updateWecomNewIntervalPreview();
            }
            if (window._wecomNewMode === 'once') {
                if (weekdaysWrap) weekdaysWrap.classList.add('hidden');
            } else {
                window.renderWecomNewWeekdaysPicker();
            }
        };

        window.addWecomCustomReminderFromForm = (silentIfEmpty = false) => {
            if (!_requireWecomAdmin()) return false;
            const loc = document.getElementById('wecomNewLoc')?.value || 'all';
            const customLocName = (document.getElementById('wecomNewCustomLoc')?.value || '').trim();
            const mode = window._wecomNewMode || 'daily';
            const time = normalizeWecomTimeStr(document.getElementById('wecomNewTime')?.value || '');
            const endTime = normalizeWecomTimeStr(document.getElementById('wecomNewEndTime')?.value || '') || '18:00';
            const intervalMins = Math.max(5, Math.min(720, parseInt(document.getElementById('wecomNewIntervalMins')?.value, 10) || 60));
            const date = normalizeWecomDateStr(document.getElementById('wecomNewDate')?.value || '') || getNowInputStrs().date;
            const weekdays = normalizeWeekdays(window._wecomNewWeekdays);
            const message = (document.getElementById('wecomNewMessage')?.value || '').trim();
            const autoIncludeOnDuty = !!document.getElementById('wecomNewAutoDuty')?.checked;

            if (!message) {
                if (!silentIfEmpty) window.showToast?.('⚠️ 請輸入要提醒的內容', true);
                return false;
            }
            if (!time) {
                if (!silentIfEmpty) window.showToast?.('⚠️ 請選擇提醒時間', true);
                return false;
            }
            if (mode === 'interval' && parseWecomTimeToMins(endTime) < parseWecomTimeToMins(time)) {
                if (!silentIfEmpty) window.showToast?.('⚠️ 定時結束時間需晚於開始時間', true);
                return false;
            }
            if (loc === 'custom' && !customLocName) {
                if (!silentIfEmpty) window.showToast?.('⚠️ 請輸入自訂崗位名稱', true);
                return false;
            }

            const draft = window.collectWecomFormatModalInput();
            draft.customReminders = normalizeWecomCustomReminders([
                ...(draft.customReminders || []),
                {
                    id: `cr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                    enabled: true,
                    loc,
                    customLocName: loc === 'custom' ? customLocName : '',
                    mode,
                    time,
                    endTime,
                    intervalMins,
                    date: mode === 'once' ? date : '',
                    weekdays,
                    message,
                    autoIncludeOnDuty
                }
            ]);
            window._wecomModalDraft = draft;
            window._wecomModalDirty = true;

            const msgEl = document.getElementById('wecomNewMessage');
            if (msgEl) msgEl.value = '';
            const customLocEl = document.getElementById('wecomNewCustomLoc');
            if (customLocEl && loc === 'custom') customLocEl.value = '';

            window.updateWecomCustomBadge();
            window.renderWecomCustomRemindersList();
            window.refreshWecomFormatPreview(false);
            if (!silentIfEmpty) window.showToast?.('✅ 已加入自訂提醒（記得按下方「儲存」同步到雲端）');
            return true;
        };

        window.updateWecomCustomReminderField = (id, field, value, needRerender = false) => {
            if (!_requireWecomAdmin()) return;
            const draft = window.collectWecomFormatModalInput();
            const target = (draft.customReminders || []).find(r => r.id === id);
            if (!target) return;

            if (field === 'enabled' || field === 'autoIncludeOnDuty') {
                target[field] = !!value;
            } else if (field === 'mode') {
                target.mode = (value === 'once' || value === 'interval') ? value : 'daily';
                if (target.mode === 'once' && !normalizeWecomDateStr(target.date)) {
                    target.date = getNowInputStrs().date;
                }
            } else if (field === 'time' || field === 'endTime') {
                const norm = normalizeWecomTimeStr(value);
                if (norm) target[field] = norm;
            } else if (field === 'intervalMins') {
                const num = parseInt(value, 10);
                if (!isNaN(num)) target.intervalMins = Math.max(5, Math.min(720, num));
            } else if (field === 'date') {
                const normD = normalizeWecomDateStr(value);
                if (normD) target.date = normD;
            } else if (field === 'repeatPreset') {
                if (value === 'all') { target.weekdays = [...ALL_WEEKDAYS]; window._wecomCustomExpandedWeekdays.delete(id); }
                else if (value === 'weekdays') { target.weekdays = [1, 2, 3, 4, 5]; window._wecomCustomExpandedWeekdays.delete(id); }
                else if (value === 'weekend') { target.weekdays = [0, 6]; window._wecomCustomExpandedWeekdays.delete(id); }
                else {
                    if (getWecomWeekdaysPresetKey(target.weekdays) !== 'custom') target.weekdays = [1, 2, 3, 4, 5];
                    window._wecomCustomExpandedWeekdays.add(id);
                }
            } else if (field === 'toggleWeekday') {
                const day = parseInt(value, 10);
                const cur = normalizeWeekdays(target.weekdays);
                if (cur.includes(day)) {
                    if (cur.length <= 1) {
                        window.showToast?.('⚠️ 至少需保留一天', true);
                        return;
                    }
                    target.weekdays = cur.filter(d => d !== day);
                } else {
                    target.weekdays = [...cur, day].sort((a, b) => a - b);
                }
                window._wecomCustomExpandedWeekdays.add(id);
            } else if (field === 'loc') {
                target.loc = value;
                if (value !== 'custom') target.customLocName = '';
            } else if (field === 'customLocName') {
                target.customLocName = String(value || '').trim();
            } else if (field === 'message') {
                target.message = String(value || '');
            }

            window._wecomModalDraft = draft;
            window._wecomModalDirty = true;
            window.updateWecomCustomBadge();
            if (needRerender) {
                draft.customReminders = normalizeWecomCustomReminders(draft.customReminders);
                window.renderWecomCustomRemindersList();
            }
            if (window._wecomModalActiveTab === 'preview') {
                if (typeof window.debouncedRefreshWecomPreview === 'function') {
                    window.debouncedRefreshWecomPreview();
                } else {
                    window.refreshWecomFormatPreview(false);
                }
            }
        };

        window.deleteWecomCustomReminder = (id) => {
            if (!_requireWecomAdmin()) return;
            const draft = window.collectWecomFormatModalInput();
            draft.customReminders = (draft.customReminders || []).filter(r => r.id !== id);
            window._wecomModalDraft = draft;
            window._wecomModalDirty = true;
            window.updateWecomCustomBadge();
            window.renderWecomCustomRemindersList();
            window.refreshWecomFormatPreview(false);
        };

        window.renderWecomCustomRemindersList = () => {
            const container = document.getElementById('wecomCustomRemindersList');
            const countLabel = document.getElementById('wecomCustomListHeading');
            if (!container) return;

            const draft = window._wecomModalDraft || window.getWecomNotifyConfig();
            const list = draft.customReminders || [];
            if (countLabel) countLabel.textContent = `已設定的自訂提醒（${list.length} 則）`;

            if (!list.length) {
                container.innerHTML = '<div class="text-xs text-slate-400 text-center py-5 bg-slate-50 border border-dashed border-slate-200 rounded-xl">尚未加入任何自訂提醒，可在上方選擇崗位、模式、時間與提醒內容新增</div>';
                return;
            }

            container.innerHTML = list.map(item => {
                const locOpts = CUSTOM_REMINDER_LOC_OPTIONS.map(o =>
                    `<option value="${window.escAttr(o.value)}" ${item.loc === o.value ? 'selected' : ''}>${window.esc(o.label)}</option>`
                ).join('');
                const intervalOpts = CUSTOM_REMINDER_INTERVALS.map(m =>
                    `<option value="${m}" ${Number(item.intervalMins) === m ? 'selected' : ''}>每 ${m} 分鐘</option>`
                ).join('');
                const isCustomLoc = item.loc === 'custom';
                const showAutoDuty = item.loc !== 'all' && item.loc !== 'custom';
                const mode = item.mode || 'daily';
                const cardOpacity = item.enabled ? 'bg-white border-[#e5dfd3] shadow-2xs' : 'bg-slate-50/80 border-slate-200 opacity-65';
                const modeOptsHtml = CUSTOM_REMINDER_MODES.map(m =>
                    `<option value="${m.value}" ${mode === m.value ? 'selected' : ''}>${m.label}提醒</option>`
                ).join('');
                const repeatPreset = window._wecomCustomExpandedWeekdays.has(item.id) ? 'custom' : getWecomWeekdaysPresetKey(item.weekdays);
                const weekdaysHtml = CUSTOM_REMINDER_WEEKDAYS.map(w => {
                    const on = normalizeWeekdays(item.weekdays).includes(w.day);
                    return `<button type="button" onclick="window.updateWecomCustomReminderField('${window.escAttr(item.id)}', 'toggleWeekday', ${w.day}, true)" class="w-6 h-6 rounded-full text-[10px] font-black border transition-all cursor-pointer ${on ? 'bg-purple-600 text-white border-purple-600' : 'bg-white text-slate-400 border-slate-300'}">${w.label}</button>`;
                }).join('');

                return `
                    <div class="border rounded-2xl p-3 space-y-2 ${cardOpacity}">
                        <div class="flex items-center justify-between gap-2">
                            <label class="flex items-center gap-1.5 cursor-pointer select-none">
                                <input type="checkbox" ${item.enabled ? 'checked' : ''} onchange="window.updateWecomCustomReminderField('${window.escAttr(item.id)}', 'enabled', this.checked, true)" class="rounded border-slate-300 text-purple-600">
                                <span class="text-[11px] font-black ${item.enabled ? 'text-slate-700' : 'text-slate-400'}">${item.enabled ? '已啟用' : '已停用'}</span>
                            </label>
                            <button type="button" onclick="window.deleteWecomCustomReminder('${window.escAttr(item.id)}')" class="px-2 py-0.5 rounded-lg text-[11px] font-bold text-rose-500 hover:bg-rose-50 cursor-pointer">刪除</button>
                        </div>
                        <div class="grid grid-cols-2 gap-1.5">
                            <select onchange="window.updateWecomCustomReminderField('${window.escAttr(item.id)}', 'mode', this.value, true)" class="w-full border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl px-2 py-1.5 text-xs font-bold text-slate-700 focus:border-purple-500 focus:outline-none">
                                ${modeOptsHtml}
                            </select>
                            <select onchange="window.updateWecomCustomReminderField('${window.escAttr(item.id)}', 'loc', this.value, true)" class="w-full border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl px-2 py-1.5 text-xs font-bold text-slate-700 focus:border-purple-500 focus:outline-none">
                                ${locOpts}
                            </select>
                        </div>
                        <div class="grid grid-cols-2 gap-1.5">
                            <input type="time" value="${window.escAttr(item.time)}" onchange="window.updateWecomCustomReminderField('${window.escAttr(item.id)}', 'time', this.value, true)" class="w-full border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl px-2 py-1.5 text-xs font-mono font-bold text-slate-800 focus:border-purple-500 focus:outline-none">
                            ${mode === 'once'
                                ? `<input type="date" value="${window.escAttr(item.date || getNowInputStrs().date)}" onchange="window.updateWecomCustomReminderField('${window.escAttr(item.id)}', 'date', this.value, true)" class="w-full border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl px-2 py-1.5 text-xs font-mono font-bold text-slate-800 focus:border-purple-500 focus:outline-none">`
                                : `<select onchange="window.updateWecomCustomReminderField('${window.escAttr(item.id)}', 'repeatPreset', this.value, true)" class="w-full border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl px-2 py-1.5 text-xs font-bold text-slate-700 focus:border-purple-500 focus:outline-none">${buildWecomRepeatPresetOptionsHtml(repeatPreset)}</select>`}
                        </div>
                        ${mode === 'interval' ? `
                        <div class="grid grid-cols-2 gap-1.5">
                            <div>
                                <div class="text-[10px] font-bold text-slate-400 mb-0.5">結束時間</div>
                                <input type="time" value="${window.escAttr(item.endTime || '18:00')}" onchange="window.updateWecomCustomReminderField('${window.escAttr(item.id)}', 'endTime', this.value, true)" class="w-full border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl px-2 py-1.5 text-xs font-mono font-bold text-slate-800 focus:border-purple-500 focus:outline-none">
                            </div>
                            <div>
                                <div class="text-[10px] font-bold text-slate-400 mb-0.5">重複間隔</div>
                                <select onchange="window.updateWecomCustomReminderField('${window.escAttr(item.id)}', 'intervalMins', this.value, true)" class="w-full border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl px-2 py-1.5 text-xs font-bold text-slate-700 focus:border-purple-500 focus:outline-none">
                                    ${intervalOpts}
                                </select>
                            </div>
                        </div>` : ''}
                        ${mode !== 'once' && repeatPreset === 'custom' ? `
                        <div class="flex items-center justify-between gap-1 flex-wrap pt-0.5">
                            <div class="flex items-center gap-1">${weekdaysHtml}</div>
                            <span class="text-[10px] font-bold text-purple-600">${window.esc(formatWeekdaysShort(item.weekdays))}</span>
                        </div>` : ''}
                        ${isCustomLoc ? `<input type="text" value="${window.escAttr(item.customLocName || '')}" placeholder="輸入自訂崗位名稱，例如：雪房、收銀處" oninput="window.updateWecomCustomReminderField('${window.escAttr(item.id)}', 'customLocName', this.value, false)" class="w-full border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl px-2.5 py-1.5 text-xs focus:border-purple-500 focus:outline-none">` : ''}
                        <textarea rows="2" placeholder="輸入要提醒的內容..." oninput="window.updateWecomCustomReminderField('${window.escAttr(item.id)}', 'message', this.value, false)" class="w-full border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl px-2.5 py-1.5 text-xs focus:border-purple-500 focus:outline-none resize-none">${window.esc(item.message || '')}</textarea>
                        ${showAutoDuty ? `
                        <label class="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 cursor-pointer select-none">
                            <input type="checkbox" ${item.autoIncludeOnDuty !== false ? 'checked' : ''} onchange="window.updateWecomCustomReminderField('${window.escAttr(item.id)}', 'autoIncludeOnDuty', this.checked, false)" class="rounded border-slate-300 text-purple-600">
                            <span>自動帶入該時間當值人員</span>
                        </label>` : ''}
                    </div>`;
            }).join('');
        };

        window._wecomPreviewSubTab = 'handover';
        window._wecomPreviewExpandedIds = new Set();
        window._wecomPreviewEditingIds = new Set();

        window.toggleWecomPreviewEdit = (itemId) => {
            if (!itemId) return;
            if (!(window._wecomPreviewEditingIds instanceof Set)) {
                window._wecomPreviewEditingIds = new Set();
            }
            if (window._wecomPreviewEditingIds.has(itemId)) {
                window._wecomPreviewEditingIds.delete(itemId);
            } else {
                window._wecomPreviewEditingIds.add(itemId);
            }
            window.refreshWecomFormatPreview(false);
        };

        window.updateWecomOverrideField = (sentKey, field, value, needRerender = false) => {
            if (!_requireWecomAdmin()) return;
            if (!sentKey) return;
            const draft = window.collectWecomFormatModalInput();
            draft.overrides = { ...(draft.overrides || {}) };
            const cur = { ...(draft.overrides[sentKey] || {}) };
            if (field === 'disabled') {
                if (value) cur.disabled = true;
                else delete cur.disabled;
            } else if (field === 'triggerTime') {
                const norm = normalizeWecomTimeStr(value);
                if (norm) cur.triggerTime = norm;
                else delete cur.triggerTime;
            } else if (field === 'customContent') {
                const text = String(value || '');
                if (text.trim()) cur.customContent = text;
                else delete cur.customContent;
            }
            if (Object.keys(cur).length > 0) draft.overrides[sentKey] = cur;
            else delete draft.overrides[sentKey];
            window._wecomModalDraft = draft;
            window._wecomModalDirty = true;
            if (needRerender) {
                window.refreshWecomFormatPreview(false);
            }
        };

        window.resetWecomOverride = (sentKey, itemId = '') => {
            if (!_requireWecomAdmin()) return;
            if (!sentKey) return;
            const draft = window.collectWecomFormatModalInput();
            draft.overrides = { ...(draft.overrides || {}) };
            delete draft.overrides[sentKey];
            window._wecomModalDraft = draft;
            window._wecomModalDirty = true;
            if (itemId && window._wecomPreviewEditingIds instanceof Set) {
                window._wecomPreviewEditingIds.delete(itemId);
            }
            window.showToast?.('已還原為系統預設內容（記得按下方「儲存設定」）');
            window.refreshWecomFormatPreview(false);
        };

        window.switchWecomPreviewSubTab = (subTab) => {
            window._wecomPreviewSubTab = (subTab === 'custom' || subTab === 'rest') ? subTab : 'handover';
            window.refreshWecomFormatPreview(true);
        };

        window.toggleWecomPreviewItem = (itemId) => {
            if (!itemId) return;
            if (!(window._wecomPreviewExpandedIds instanceof Set)) {
                window._wecomPreviewExpandedIds = new Set();
            }
            const willExpand = !window._wecomPreviewExpandedIds.has(itemId);
            if (willExpand) {
                window._wecomPreviewExpandedIds.add(itemId);
            } else {
                window._wecomPreviewExpandedIds.delete(itemId);
            }
            const cardEl = document.querySelector(`[data-wecom-item-id="${CSS.escape(String(itemId))}"]`);
            const detailEl = cardEl ? cardEl.querySelector('[data-wecom-item-detail]') : null;
            if (cardEl && detailEl) {
                detailEl.classList.toggle('hidden', !willExpand);
                const chev = cardEl.querySelector('[data-wecom-item-chev]');
                if (chev) {
                    chev.classList.toggle('rotate-180', willExpand);
                    chev.classList.toggle('text-slate-600', willExpand);
                }
                return;
            }
            window.refreshWecomFormatPreview(false);
        };

        window.toggleAllWecomPreviewItems = () => {
            const cfg = window.collectWecomFormatModalInput?.() || window.getWecomNotifyConfig();
            const dayPlan = window.getTodayWecomHandoverPlans(cfg);
            const activeList = window._wecomPreviewSubTab === 'custom'
                ? dayPlan.customItems
                : (window._wecomPreviewSubTab === 'rest' ? dayPlan.restItems : dayPlan.handoverItems);
            if (!(window._wecomPreviewExpandedIds instanceof Set)) {
                window._wecomPreviewExpandedIds = new Set();
            }
            const allExpanded = activeList.length > 0 && activeList.every(it => window._wecomPreviewExpandedIds.has(it.id));
            if (allExpanded) {
                activeList.forEach(it => window._wecomPreviewExpandedIds.delete(it.id));
            } else {
                activeList.forEach(it => window._wecomPreviewExpandedIds.add(it.id));
            }
            window.refreshWecomFormatPreview(false);
        };

        window._wecomPreviewInputTimer = null;
        window.debouncedRefreshWecomPreview = () => {
            clearTimeout(window._wecomPreviewInputTimer);
            window._wecomPreviewInputTimer = setTimeout(() => {
                window.refreshWecomFormatPreview?.(false);
            }, 180);
        };

        window.refreshWecomFormatPreview = (scrollToNext = false) => {
            const listEl = document.getElementById('wecomFormatPreviewList');
            if (!listEl) return;
            const cfg = window.collectWecomFormatModalInput?.() || window.getWecomNotifyConfig();
            const dayPlan = window.getTodayWecomHandoverPlans(cfg);
            const subTab = (window._wecomPreviewSubTab === 'custom' || window._wecomPreviewSubTab === 'rest') ? window._wecomPreviewSubTab : 'handover';
            if (!(window._wecomPreviewExpandedIds instanceof Set)) {
                window._wecomPreviewExpandedIds = new Set();
            }

            // 更新「換崗 / 休息 / 自訂」精巧篩選膠囊樣式與數量
            const hoBtn = document.getElementById('wecomPreviewSubBtn_handover');
            const rsBtn = document.getElementById('wecomPreviewSubBtn_rest');
            const cuBtn = document.getElementById('wecomPreviewSubBtn_custom');
            const hoCountEl = document.getElementById('wecomPreviewSubCount_handover');
            const rsCountEl = document.getElementById('wecomPreviewSubCount_rest');
            const cuCountEl = document.getElementById('wecomPreviewSubCount_custom');
            if (hoCountEl) {
                hoCountEl.textContent = String(dayPlan.handoverCount || 0);
                hoCountEl.className = subTab === 'handover'
                    ? 'px-1.5 py-[1px] rounded-full text-[10px] font-black bg-white/25 text-white leading-tight'
                    : 'px-1.5 py-[1px] rounded-full text-[10px] font-black bg-slate-200/90 text-slate-600 leading-tight';
            }
            if (rsCountEl) {
                rsCountEl.textContent = String(dayPlan.restCount || 0);
                rsCountEl.className = subTab === 'rest'
                    ? 'px-1.5 py-[1px] rounded-full text-[10px] font-black bg-white/25 text-white leading-tight'
                    : 'px-1.5 py-[1px] rounded-full text-[10px] font-black bg-slate-200/90 text-slate-600 leading-tight';
            }
            if (cuCountEl) {
                cuCountEl.textContent = String(dayPlan.customCount || 0);
                cuCountEl.className = subTab === 'custom'
                    ? 'px-1.5 py-[1px] rounded-full text-[10px] font-black bg-white/25 text-white leading-tight'
                    : 'px-1.5 py-[1px] rounded-full text-[10px] font-black bg-slate-200/90 text-slate-600 leading-tight';
            }
            if (hoBtn) {
                hoBtn.className = subTab === 'handover'
                    ? 'py-1 px-2.5 rounded-full text-[11.5px] font-black bg-sky-600 text-white shadow-xs transition-all cursor-pointer flex items-center gap-1 shrink-0'
                    : 'py-1 px-2.5 rounded-full text-[11.5px] font-bold bg-white text-slate-600 border border-[#e5dfd3] hover:border-sky-300 transition-all cursor-pointer flex items-center gap-1 shrink-0';
            }
            if (rsBtn) {
                rsBtn.className = subTab === 'rest'
                    ? 'py-1 px-2.5 rounded-full text-[11.5px] font-black bg-amber-500 text-white shadow-xs transition-all cursor-pointer flex items-center gap-1 shrink-0'
                    : 'py-1 px-2.5 rounded-full text-[11.5px] font-bold bg-white text-slate-600 border border-[#e5dfd3] hover:border-amber-300 transition-all cursor-pointer flex items-center gap-1 shrink-0';
            }
            if (cuBtn) {
                cuBtn.className = subTab === 'custom'
                    ? 'py-1 px-2.5 rounded-full text-[11.5px] font-black bg-purple-600 text-white shadow-xs transition-all cursor-pointer flex items-center gap-1 shrink-0'
                    : 'py-1 px-2.5 rounded-full text-[11.5px] font-bold bg-white text-slate-600 border border-[#e5dfd3] hover:border-purple-300 transition-all cursor-pointer flex items-center gap-1 shrink-0';
            }

            const activeList = subTab === 'custom'
                ? dayPlan.customItems
                : (subTab === 'rest' ? dayPlan.restItems : dayPlan.handoverItems);

            const summaryEl = document.getElementById('wecomDaySummary');
            if (summaryEl) {
                if (subTab === 'custom') {
                    summaryEl.textContent = dayPlan.customSummary;
                    summaryEl.className = dayPlan.customItems.length > 0
                        ? 'text-[11px] font-bold text-purple-700'
                        : 'text-[11px] font-bold text-slate-500';
                } else if (subTab === 'rest') {
                    summaryEl.textContent = dayPlan.restSummary;
                    summaryEl.className = dayPlan.restItems.length > 0
                        ? 'text-[11px] font-bold text-amber-700'
                        : 'text-[11px] font-bold text-slate-500';
                } else {
                    summaryEl.textContent = dayPlan.handoverSummary;
                    summaryEl.className = dayPlan.isHandoverSample
                        ? 'text-[11px] font-bold text-amber-700'
                        : 'text-[11px] font-bold text-slate-600';
                }
            }

            const toggleAllBtn = document.getElementById('wecomPreviewToggleAllBtn');
            if (toggleAllBtn) {
                const allExpanded = activeList.length > 0 && activeList.every(it => window._wecomPreviewExpandedIds.has(it.id));
                toggleAllBtn.textContent = allExpanded ? '全部收合' : '全部展開';
                toggleAllBtn.classList.toggle('hidden', activeList.length === 0);
            }

            const badgeStyleMap = {
                next: 'bg-emerald-500 text-white shadow-2xs',
                upcoming: 'bg-sky-50 text-sky-700 border border-sky-200',
                sent: 'bg-slate-100 text-slate-500 border border-slate-200',
                disabled: 'bg-slate-200 text-slate-600 border border-slate-300',
                missed: 'bg-amber-100 text-amber-800 border border-amber-200',
                passed: 'bg-slate-100 text-slate-400 border border-slate-200',
                sample: 'bg-amber-100 text-amber-800 border border-amber-200'
            };

            const locToneMap = {
                '花園仔': 'bg-emerald-50 text-emerald-700 border-emerald-200',
                '魚檔': 'bg-cyan-50 text-cyan-700 border-cyan-200',
                '整體巡邏': 'bg-violet-50 text-violet-700 border-violet-200',
                '一樓大清點': 'bg-amber-50 text-amber-700 border-amber-200',
                '地面層 大清點': 'bg-orange-50 text-orange-700 border-orange-200',
                '客服室': 'bg-blue-50 text-blue-700 border-blue-200',
                '活動': 'bg-rose-50 text-rose-700 border-rose-200',
                '休息': 'bg-amber-50 text-amber-800 border-amber-300'
            };

            const prevScrollTop = listEl.scrollTop;
            const otherDayHtml = (subTab === 'custom' && dayPlan.otherDayCustomCount > 0)
                ? `<div class="text-[11px] font-bold text-slate-500 bg-white/70 border border-[#e5dfd3] rounded-xl px-3 py-2 text-center">另有 ${dayPlan.otherDayCustomCount} 則已啟用但非今日發送的自訂提醒</div>`
                : '';

            if (!activeList.length) {
                if (subTab === 'rest') {
                    listEl.innerHTML = `
                        <div class="text-xs text-slate-400 text-center py-8 bg-white border border-dashed border-[#dfd8ca] rounded-2xl space-y-2">
                            <div class="w-10 h-10 mx-auto rounded-full bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-500">
                                ${DUTY_COFFEE_SVG}
                            </div>
                            <div class="font-bold text-slate-500">今日無排定休息時段</div>
                        </div>`;
                } else {
                    listEl.innerHTML = `
                        <div class="text-xs text-slate-400 text-center py-8 bg-white border border-dashed border-[#dfd8ca] rounded-2xl space-y-2.5">
                            <div class="w-10 h-10 mx-auto rounded-full bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-400">
                                <i data-lucide="bell-plus" class="w-5 h-5"></i>
                            </div>
                            <div class="font-bold text-slate-500">今日尚無自訂提醒</div>
                            <button type="button" onclick="window.switchWecomModalTab('custom')" class="px-3.5 py-1.5 rounded-full bg-purple-600 hover:bg-purple-700 text-white text-xs font-black cursor-pointer shadow-xs active:scale-95 transition-all">＋ 前往新增自訂提醒</button>
                        </div>` + otherDayHtml;
                }
                if (window.lucide) lucide.createIcons({ root: listEl });
                listEl.scrollTop = 0;
                return;
            }

            listEl.innerHTML = activeList.map((item, idx) => {
                const isExpanded = window._wecomPreviewExpandedIds.has(item.id);
                const isEditing = !!(window._wecomPreviewEditingIds instanceof Set && window._wecomPreviewEditingIds.has(item.id));
                const isNext = item.status === 'next';
                const isDim = item.status === 'sent' || item.status === 'passed' || item.status === 'disabled';
                const canEdit = !!item.sentKey && item.status !== 'sample';
                const badgeCls = badgeStyleMap[item.status] || 'bg-slate-100 text-slate-600 border border-slate-200';
                const cardCls = isNext
                    ? 'bg-emerald-50/75 border-emerald-400 ring-1 ring-emerald-200/80 shadow-xs'
                    : (isDim
                        ? 'bg-slate-50/80 border-slate-200/80 opacity-70'
                        : (item.type === 'custom'
                            ? 'bg-white border-purple-200/90 hover:border-purple-300 shadow-2xs'
                            : 'bg-white border-[#e5dfd3] hover:border-sky-300 shadow-2xs'));

                const timeColCls = isNext
                    ? 'bg-emerald-100/75 border-emerald-200/90 text-emerald-800'
                    : (isDim
                        ? 'bg-slate-100/80 border-slate-200/70 text-slate-400'
                        : (item.type === 'custom'
                            ? 'bg-purple-50/70 border-purple-100 text-purple-800'
                            : 'bg-[#f6f2ea] border-[#eae3d6] text-slate-800'));

                const coffeeMiniSvg = `<svg class="w-3 h-3 shrink-0 mr-0.5 ${isDim ? 'text-slate-400' : 'text-amber-600'}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 8h1a4 4 0 0 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><path d="M7 2v3M11 2v3M15 2v3"/></svg>`;
                const locParts = String(item.locSummary || '').split('、').map(s => s.trim()).filter(Boolean);
                const locsHtml = locParts.map(loc => {
                    const tone = isDim ? 'bg-slate-100 text-slate-500 border-slate-200' : (locToneMap[loc] || 'bg-slate-100 text-slate-700 border-slate-200');
                    const icon = loc === '休息' ? coffeeMiniSvg : '';
                    return `<span class="inline-flex items-center px-1.5 py-[1px] rounded-md border text-[10px] font-black leading-snug ${tone}">${icon}${window.esc(loc)}</span>`;
                }).join('');

                const rawBrief = String(item.contentSummary || '').replace(/（\d{2}:\d{2}\s*(?:換崗與休息|換崗|休息)(?:範例)?）/g, '').trim();
                const handoffParts = (item.type === 'handover' || item.type === 'rest')
                    ? rawBrief.split('、').map(s => s.trim()).filter(Boolean)
                    : [];
                const userMiniSvg = `<svg class="w-3 h-3 shrink-0 mr-0.5 ${isNext ? 'text-emerald-600' : (isDim ? 'text-slate-400' : 'text-sky-500')}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>`;
                const briefHtml = (item.type === 'handover' || item.type === 'rest') && handoffParts.length > 0
                    ? `<div class="flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] font-bold ${isDim ? 'text-slate-400' : 'text-slate-700'} leading-snug">
                        ${handoffParts.map(part => {
                            if (part.startsWith('[休]')) {
                                const rName = part.slice(3);
                                return `<span class="inline-flex items-center whitespace-nowrap ${isDim ? 'text-slate-400' : 'text-amber-700'}">${coffeeMiniSvg}<span class="font-black">${window.esc(rName)}</span><span class="ml-0.5 text-[9.5px] font-bold opacity-80">休息</span></span>`;
                            }
                            const m = part.match(/^(.+?)接替(.+)$/);
                            if (m) {
                                return `<span class="inline-flex items-center whitespace-nowrap">${userMiniSvg}<span class="${isDim ? 'text-slate-500' : 'text-slate-900'} font-black">${window.esc(m[1])}</span><span class="mx-0.5 text-[10px] font-black ${isNext ? 'text-emerald-600' : (isDim ? 'text-slate-400' : 'text-sky-500')}">⇄</span><span>${window.esc(m[2])}</span></span>`;
                            }
                            return `<span class="inline-flex items-center whitespace-nowrap">${userMiniSvg}<span>${window.esc(part)}</span></span>`;
                        }).join('')}
                       </div>`
                    : `<div class="text-[11px] font-bold ${isDim ? 'text-slate-400' : 'text-slate-600'} truncate">${window.esc(rawBrief)}</div>`;

                const targetSubHtml = (item.type === 'handover' || item.type === 'rest') && item.startStr
                    ? `<span class="text-[9.5px] font-mono font-bold ${isNext ? 'text-emerald-700/80' : 'text-slate-400'} leading-none mt-0.5">→ ${window.esc(item.startStr)}</span>`
                    : `<span class="text-[9px] font-black ${isDim ? 'text-slate-400' : 'text-purple-500'} leading-none mt-0.5">${window.esc(item.typeLabel || '提醒')}</span>`;

                let mentionHtml = '';
                if (!cfg.showMentionLine) {
                    mentionHtml = '<div class="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full"><span>原生 @ 已關閉</span></div>';
                } else if (item.built.mentionedList.length) {
                    mentionHtml = `<div class="inline-flex items-center flex-wrap gap-1 text-[10.5px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full"><span>自動 @：${window.esc(item.built.mentionedList.join('、'))}</span></div>`;
                } else {
                    mentionHtml = '<div class="inline-flex items-center gap-1 text-[10.5px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full"><span>此則無對應企微帳號，暫不 @</span></div>';
                }

                return `
                    <div data-wecom-item-id="${window.escAttr(item.id)}" data-wecom-preview-idx="${idx}" data-wecom-status="${window.escAttr(item.status)}" class="border rounded-xl overflow-hidden transition-colors ${cardCls}">
                        <button type="button" onclick="window.toggleWecomPreviewItem('${window.escAttr(item.id)}')" class="w-full text-left flex items-stretch hover:bg-slate-900/[0.015] cursor-pointer">
                            <div class="w-[62px] shrink-0 border-r flex flex-col items-center justify-center py-2 px-1 ${timeColCls}">
                                <span class="text-[13px] font-mono font-black leading-none tracking-tight">${window.esc(item.triggerTimeStr)}</span>
                                ${targetSubHtml}
                            </div>
                            <div class="flex-1 min-w-0 px-2.5 py-2 flex items-start justify-between gap-2">
                                <div class="min-w-0 flex-1 space-y-1">
                                    <div class="flex items-center flex-wrap gap-1">${locsHtml}</div>
                                    ${briefHtml}
                                </div>
                                <div class="flex flex-col items-end justify-between gap-1 shrink-0 self-stretch">
                                    <div class="flex items-center gap-1">
                                        ${item.isModified && !item.isDisabled ? '<span class="text-[9px] font-black px-1.5 py-[1px] rounded-full bg-amber-100 text-amber-800 border border-amber-200 leading-tight whitespace-nowrap">已修改</span>' : ''}
                                        <span class="text-[9.5px] font-black px-1.5 py-[2px] rounded-full leading-tight whitespace-nowrap flex items-center gap-1 ${badgeCls}">
                                            ${isNext ? '<span class="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>' : ''}
                                            <span>${window.esc(item.badgeText)}</span>
                                        </span>
                                    </div>
                                    <i data-lucide="chevron-down" data-wecom-item-chev class="w-3.5 h-3.5 text-slate-400 transition-transform ${isExpanded ? 'rotate-180 text-slate-600' : ''}"></i>
                                </div>
                            </div>
                        </button>
                        <div data-wecom-item-detail class="${isExpanded ? '' : 'hidden'} px-3 pb-2.5 pt-2 border-t border-slate-200/70 space-y-2 bg-white/90">
                            <div class="flex items-center justify-between gap-2">
                                <div class="text-[10.5px] font-bold text-slate-500 min-w-0 truncate">${window.esc(item.statusLabel)}</div>
                                ${canEdit ? `
                                <div class="flex items-center gap-1 shrink-0">
                                    ${item.type === 'custom' ? `<button type="button" onclick="window.switchWecomModalTab('custom')" class="px-2 py-0.5 rounded-lg text-[10.5px] font-bold bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 cursor-pointer">編輯規則</button>` : ''}
                                    <button type="button" onclick="window.toggleWecomPreviewEdit('${window.escAttr(item.id)}')" class="px-2 py-0.5 rounded-lg text-[10.5px] font-black cursor-pointer transition-colors ${isEditing ? 'bg-blue-600 text-white' : 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100'}">${isEditing ? '預覽' : '修改'}</button>
                                </div>` : ''}
                            </div>
                            ${canEdit && isEditing ? `
                            <div class="space-y-2 bg-[#faf8f4] border border-[#e5dfd3] rounded-xl p-2.5">
                                <div class="flex items-center justify-between gap-2 flex-wrap">
                                    <label class="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 cursor-pointer select-none">
                                        <input type="checkbox" ${!item.isDisabled ? 'checked' : ''} onchange="window.updateWecomOverrideField('${window.escAttr(item.sentKey)}', 'disabled', !this.checked, true)" class="rounded border-slate-300 text-blue-600">
                                        <span>${item.isDisabled ? '目前停用（不發送）' : '啟用發送這則提醒'}</span>
                                    </label>
                                    ${item.isModified ? `<button type="button" onclick="window.resetWecomOverride('${window.escAttr(item.sentKey)}', '${window.escAttr(item.id)}')" class="px-2 py-0.5 rounded-lg text-[10.5px] font-bold text-rose-600 bg-rose-50 border border-rose-200 hover:bg-rose-100 cursor-pointer">還原預設</button>` : ''}
                                </div>
                                <div class="flex items-center gap-2">
                                    <span class="text-[11px] font-bold text-slate-600 shrink-0">發送時間</span>
                                    <input type="time" value="${window.escAttr(item.triggerTimeStr)}" onchange="window.updateWecomOverrideField('${window.escAttr(item.sentKey)}', 'triggerTime', this.value, true)" class="flex-1 border border-slate-200 bg-white rounded-lg px-2 py-1 text-xs font-mono font-bold text-slate-800 focus:border-blue-500 focus:outline-none">
                                    ${item.triggerTimeStr !== item.defaultTriggerTimeStr ? `<span class="text-[10px] font-mono text-slate-400 shrink-0">原 ${window.esc(item.defaultTriggerTimeStr)}</span>` : ''}
                                </div>
                                <div>
                                    <div class="text-[11px] font-bold text-slate-600 mb-1">發送內容</div>
                                    <textarea rows="5" oninput="window.updateWecomOverrideField('${window.escAttr(item.sentKey)}', 'customContent', this.value, false)" class="w-full border border-slate-200 bg-white rounded-lg px-2.5 py-2 text-[11px] font-mono leading-relaxed text-slate-800 focus:border-blue-500 focus:outline-none resize-y">${window.esc(item.built.content)}</textarea>
                                </div>
                                <div class="text-[10px] font-bold text-slate-400">修改後請記得按右下角「儲存設定」才會同步至雲端。</div>
                            </div>` : `
                            <pre class="bg-slate-800 text-slate-100 rounded-xl p-2.5 text-[11px] font-mono whitespace-pre-wrap break-words leading-relaxed shadow-inner">${window.esc(item.built.content)}</pre>`}
                            <div>${mentionHtml}</div>
                        </div>
                    </div>`;
            }).join('') + otherDayHtml;

            if (window.lucide) lucide.createIcons({ root: listEl });

            if (scrollToNext) {
                requestAnimationFrame(() => {
                    const targetEl = listEl.querySelector('[data-wecom-status="next"]')
                        || listEl.querySelector('[data-wecom-status="upcoming"]')
                        || listEl.lastElementChild;
                    if (targetEl) {
                        const listRect = listEl.getBoundingClientRect();
                        const targetRect = targetEl.getBoundingClientRect();
                        listEl.scrollTop = Math.max(0, listEl.scrollTop + (targetRect.top - listRect.top) - 4);
                    } else {
                        listEl.scrollTop = 0;
                    }
                });
            } else {
                listEl.scrollTop = prevScrollTop;
            }
        };

        window.sendWecomTestNow = async () => {
            if (!_requireWecomAdmin()) return;
            const btn = document.getElementById('wecomTestSendBtn');
            if (btn) {
                btn.disabled = true;
                btn.classList.add('opacity-60');
            }
            try {
                const now = window.getNow ? window.getNow() : new Date();
                const hh = String(now.getHours()).padStart(2, '0');
                const mm = String(now.getMinutes()).padStart(2, '0');
                const ss = String(now.getSeconds()).padStart(2, '0');
                const testText = `🔔【測試提醒】\n✅ 企業微信提醒通道連線正常！\n🕒 測試時間：${hh}:${mm}:${ss}\n（此為手動測試訊息，不影響正式排程）`;
                const ok = await window.sendWecomNotification(testText, [], '', { manualTest: true });
                if (ok) {
                    window.showToast?.('✅ 測試訊息已送出，請查看企業微信群組！');
                }
            } finally {
                if (btn) {
                    btn.disabled = false;
                    btn.classList.remove('opacity-60');
                }
            }
        };

        window.sendWecomMemberTest = async (btnEl) => {
            if (!_requireWecomAdmin()) return;
            const row = btnEl?.closest?.('[data-wecom-member]');
            const name = row?.getAttribute?.('data-wecom-member') || '';
            const input = row?.querySelector?.('.wecom-member-userid');
            const uid = String(input?.value || '').trim().replace(/^@+/, '');
            if (!uid) {
                window.showToast?.(`⚠️ 請先輸入「${name}」的企微帳號`, true);
                input?.focus?.();
                return;
            }
            if (btnEl) {
                btnEl.disabled = true;
                btnEl.classList.add('opacity-60');
            }
            try {
                const now = window.getNow ? window.getNow() : new Date();
                const hh = String(now.getHours()).padStart(2, '0');
                const mm = String(now.getMinutes()).padStart(2, '0');
                const ss = String(now.getSeconds()).padStart(2, '0');
                const testText = `🔔【測試提醒】單人 @ 測試\n👤 對象：${name}\n🪪 帳號：${uid}\n🕒 測試時間：${hh}:${mm}:${ss}`;
                const ok = await window.sendWecomNotification(testText, [uid], '', { manualTest: true });
                if (ok) {
                    window.showToast?.(`✅ 已送出「${name}」(${uid}) 的測試 @ 提醒，請查看群組`);
                }
            } finally {
                if (btnEl) {
                    btnEl.disabled = false;
                    btnEl.classList.remove('opacity-60');
                }
            }
        };

        window.saveWecomFormatFromModal = () => {
            if (!_requireWecomAdmin()) return;
            // 若上方新增表單有填寫內容但尚未按「加入」，儲存時自動幫使用者一併加入
            const pendingMsg = (document.getElementById('wecomNewMessage')?.value || '').trim();
            if (pendingMsg) {
                const added = window.addWecomCustomReminderFromForm(false);
                if (!added) return;
            }
            const nextCfg = window.collectWecomFormatModalInput();
            const invalidItem = (nextCfg.customReminders || []).find(r => !String(r.message || '').trim());
            if (invalidItem) {
                window.switchWecomModalTab('custom');
                window.showToast?.('⚠️ 有自訂提醒尚未填寫內容，請補填或刪除後再儲存', true);
                return;
            }
            window.saveWecomNotifyConfig(nextCfg);
            window.closeWecomFormatModal();
            window.showToast?.('✅ 已儲存提醒設定並同步到雲端');
        };

        window.openWecomFormatModal = (initialTab = 'preview') => {
            const hasMenu = typeof window.canCurrentUserUseSettingsMenu === 'function'
                && window.canCurrentUserUseSettingsMenu('wecomReminder') === true;
            if (!window.isAdminUnlocked?.() && !hasMenu) {
                window.showToast?.('🔒 此功能未開放權限', true);
                return;
            }
            _openWecomFormatModalUnlocked(initialTab);
        };

        const _openWecomFormatModalUnlocked = (initialTab = 'preview') => {
            if (!_requireWecomAdmin()) return;
            document.getElementById('wecomFormatModal')?.remove();
            const cfg = window.getWecomNotifyConfig();
            window._wecomModalDraft = {
                showMentionLine: !!cfg.showMentionLine,
                titlePrefix: cfg.titlePrefix,
                customTitlePrefix: cfg.customTitlePrefix,
                userIds: { ...(cfg.userIds || {}) },
                customReminders: (cfg.customReminders || []).map(r => ({ ...r })),
                overrides: JSON.parse(JSON.stringify(cfg.overrides || {}))
            };
            window._wecomPreviewEditingIds = new Set();
            window._wecomModalDirty = false;
            window._wecomModalActiveTab = initialTab || 'preview';

            const names = Array.from(new Set(
                Array.isArray(csMembersStore) ? csMembersStore : []
            )).filter(Boolean);

            const memberRowsHtml = names.length
                ? names.map(n => {
                    const uidVal = window.escAttr(cfg.userIds?.[n] ?? '');
                    return `
                        <div data-wecom-member="${window.escAttr(n)}" class="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
                            <span class="text-xs font-black text-slate-800 w-16 truncate shrink-0">${window.esc(n)}</span>
                            <input type="text" value="${uidVal}" placeholder="企微帳號，例如：CS011-2" oninput="window._wecomModalDirty=true; window.debouncedRefreshWecomPreview()" class="wecom-member-userid flex-1 min-w-0 bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-mono focus:border-blue-400 focus:outline-none">
                            <button type="button" onclick="window.sendWecomMemberTest(this)" class="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-[11px] font-black shrink-0 cursor-pointer transition-colors active:scale-95" title="測試原生 @ ${window.escAttr(n)}">測試</button>
                        </div>`;
                }).join('')
                : '<div class="text-xs text-slate-400 py-3 text-center">目前無客服成員名單</div>';

            const newLocOptionsHtml = CUSTOM_REMINDER_LOC_OPTIONS.map(o =>
                `<option value="${window.escAttr(o.value)}">${window.esc(o.label)}</option>`
            ).join('');
            const newIntervalOptionsHtml = CUSTOM_REMINDER_INTERVALS.map(m =>
                `<option value="${m}" ${m === 60 ? 'selected' : ''}>每 ${m} 分鐘</option>`
            ).join('');
            const todayDateStr = getNowInputStrs().date;
            window._wecomNewMode = 'daily';
            window._wecomNewWeekdays = [...ALL_WEEKDAYS];
            window._wecomNewWeekdaysPreset = 'all';
            window._wecomPreviewExpandedIds = new Set();

            const modalHtml = `
            <div id="wecomFormatModal" class="fixed inset-0 bg-slate-900/45 backdrop-blur-[3px] z-[10500] flex items-end sm:items-center justify-center p-0 sm:p-3" onclick="if(event.target===this) window.closeWecomFormatModal()">
                <div class="w-full sm:max-w-[460px] h-[95dvh] sm:h-[92dvh] sm:max-h-[920px] bg-[#faf8f4] rounded-t-3xl sm:rounded-2xl shadow-2xl border border-[#e5dfd3] flex flex-col overflow-hidden animate-pop-in" onclick="event.stopPropagation()">
                    <div class="px-4 py-3 border-b border-[#e8e2d6] bg-white flex items-center justify-between gap-2 shrink-0">
                        <div class="flex items-center gap-2.5 min-w-0">
                            <div class="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200/80 flex items-center justify-center text-amber-500 shrink-0">
                                <i data-lucide="bell-ring" class="w-4 h-4"></i>
                            </div>
                            <div class="min-w-0">
                                <div class="flex items-center gap-1.5 flex-wrap">
                                    <h3 class="text-sm font-black text-slate-800 leading-tight">提醒設定</h3>
                                    <span id="wecomCloudSyncBadge" class="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-slate-50 text-slate-500 border-slate-200 shrink-0">☁️ 檢查中</span>
                                </div>
                                <p class="text-[10.5px] font-bold text-slate-400 leading-tight mt-0.5">${window.esc(todayDateStr)} · 提前 10 分鐘自動推送</p>
                            </div>
                        </div>
                        <button type="button" onclick="window.closeWecomFormatModal()" class="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200/80 flex items-center justify-center text-slate-500 hover:text-slate-700 transition-colors cursor-pointer shrink-0" title="關閉">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </div>

                    <div class="px-3.5 pt-2.5 pb-2 bg-white border-b border-[#ebe5d9] shrink-0">
                        <div class="flex bg-[#f0ebe1] p-1 rounded-xl gap-1 border border-[#e5dfd3]/70">
                            <button id="wecomTabBtn_preview" type="button" onclick="window.switchWecomModalTab('preview')">一整天預覽</button>
                            <button id="wecomTabBtn_custom" type="button" onclick="window.switchWecomModalTab('custom')"><span>自訂提醒</span><span id="wecomCustomTabCount" class="ml-1 px-1.5 py-[1px] rounded-full text-[10px] font-black bg-slate-200/80 text-slate-500 leading-tight">0</span></button>
                            <button id="wecomTabBtn_format" type="button" onclick="window.switchWecomModalTab('format')">格式與帳號</button>
                        </div>
                    </div>

                    <div class="px-3.5 py-3 overflow-y-auto text-xs flex-1 min-h-0 flex flex-col scrollbar-hide">
                        <div id="wecomTabPanel_preview" class="w-full flex-1 min-h-0 flex flex-col space-y-2">
                            <div class="flex items-center justify-between gap-2 shrink-0">
                                <div class="flex items-center gap-1.5">
                                    <button id="wecomPreviewSubBtn_handover" type="button" onclick="window.switchWecomPreviewSubTab('handover')"><span>換崗</span><span id="wecomPreviewSubCount_handover">0</span></button>
                                    <button id="wecomPreviewSubBtn_rest" type="button" onclick="window.switchWecomPreviewSubTab('rest')"><span>休息</span><span id="wecomPreviewSubCount_rest">0</span></button>
                                    <button id="wecomPreviewSubBtn_custom" type="button" onclick="window.switchWecomPreviewSubTab('custom')"><span>自訂</span><span id="wecomPreviewSubCount_custom">0</span></button>
                                </div>
                                <button id="wecomPreviewToggleAllBtn" type="button" onclick="window.toggleAllWecomPreviewItems()" class="text-[11px] font-bold text-slate-600 bg-white hover:bg-slate-100 border border-[#e5dfd3] px-2.5 py-1 rounded-full transition-colors cursor-pointer shrink-0">全部展開</button>
                            </div>
                            <div class="px-1 shrink-0">
                                <div id="wecomDaySummary" class="text-[11px] font-bold text-slate-600"></div>
                            </div>
                            <div id="wecomFormatPreviewList" class="space-y-1.5 flex-1 min-h-0 overflow-y-auto pr-0.5 scrollbar-hide"></div>
                        </div>

                        <div id="wecomTabPanel_custom" class="hidden w-full space-y-3 pb-2">
                            <div class="bg-white border border-[#e5dfd3] rounded-2xl p-3 space-y-2.5 shadow-2xs">
                                <div class="flex items-center justify-between gap-2">
                                    <div class="text-xs font-black text-slate-800">新增自訂提醒</div>
                                    <span class="text-[10px] font-bold text-slate-400">可切換循環／單次／定時</span>
                                </div>
                                <div class="grid grid-cols-2 gap-1.5">
                                    <div>
                                        <div class="text-[10.5px] font-bold text-slate-500 mb-1">提醒模式</div>
                                        <select id="wecomNewModeSelect" onchange="window.setWecomNewMode(this.value)" class="w-full border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl px-2 py-1.5 text-xs font-bold text-slate-700 focus:border-purple-500 focus:outline-none">
                                            ${CUSTOM_REMINDER_MODES.map(m => `<option value="${m.value}">${m.label}提醒</option>`).join('')}
                                        </select>
                                    </div>
                                    <div>
                                        <div class="text-[10.5px] font-bold text-slate-500 mb-1">提醒崗位</div>
                                        <select id="wecomNewLoc" onchange="window.onWecomNewLocChange()" class="w-full border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl px-2 py-1.5 text-xs font-bold text-slate-700 focus:border-purple-500 focus:outline-none">
                                            ${newLocOptionsHtml}
                                        </select>
                                    </div>
                                </div>
                                <div class="grid grid-cols-2 gap-1.5">
                                    <div>
                                        <div id="wecomNewTimeLabel" class="text-[10.5px] font-bold text-slate-500 mb-1">提醒時間</div>
                                        <input type="time" id="wecomNewTime" value="10:00" onchange="window.updateWecomNewIntervalPreview()" class="w-full border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl px-2 py-1.5 text-xs font-mono font-bold text-slate-800 focus:border-purple-500 focus:outline-none">
                                    </div>
                                    <div id="wecomNewRepeatColWrap">
                                        <div class="text-[10.5px] font-bold text-slate-500 mb-1">重複週期</div>
                                        <select id="wecomNewRepeatPreset" onchange="window.onWecomNewRepeatPresetChange(this.value)" class="w-full border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl px-2 py-1.5 text-xs font-bold text-slate-700 focus:border-purple-500 focus:outline-none">
                                            ${buildWecomRepeatPresetOptionsHtml('all')}
                                        </select>
                                    </div>
                                    <div id="wecomNewOnceDateWrap" class="hidden">
                                        <div class="text-[10.5px] font-bold text-slate-500 mb-1">指定日期</div>
                                        <input type="date" id="wecomNewDate" value="${window.escAttr(todayDateStr)}" class="w-full border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl px-2 py-1.5 text-xs font-mono font-bold text-slate-800 focus:border-purple-500 focus:outline-none">
                                    </div>
                                </div>
                                <div id="wecomNewIntervalWrap" class="hidden space-y-1.5">
                                    <div class="grid grid-cols-2 gap-1.5">
                                        <div>
                                            <div class="text-[10.5px] font-bold text-slate-500 mb-1">結束時間</div>
                                            <input type="time" id="wecomNewEndTime" value="18:00" onchange="window.updateWecomNewIntervalPreview()" class="w-full border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl px-2 py-1.5 text-xs font-mono font-bold text-slate-800 focus:border-purple-500 focus:outline-none">
                                        </div>
                                        <div>
                                            <div class="text-[10.5px] font-bold text-slate-500 mb-1">每隔多久</div>
                                            <select id="wecomNewIntervalMins" onchange="window.updateWecomNewIntervalPreview()" class="w-full border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl px-2 py-1.5 text-xs font-bold text-slate-700 focus:border-purple-500 focus:outline-none">
                                                ${newIntervalOptionsHtml}
                                            </select>
                                        </div>
                                    </div>
                                    <div id="wecomNewIntervalHint" class="text-[10.5px] font-bold text-purple-700 bg-purple-50/70 border border-purple-200/80 rounded-xl px-2.5 py-1"></div>
                                </div>
                                <div id="wecomNewWeekdaysWrap" class="hidden"></div>
                                <input type="text" id="wecomNewCustomLoc" placeholder="輸入自訂崗位名稱，例如：雪房、收銀處" class="hidden w-full border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl px-2.5 py-1.5 text-xs focus:border-purple-500 focus:outline-none">
                                <div>
                                    <div class="text-[10.5px] font-bold text-slate-500 mb-1">提醒內容</div>
                                    <textarea id="wecomNewMessage" rows="2" placeholder="輸入要提醒什麼，例如：埋欄開燈、巡查地面積水" class="w-full border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl px-2.5 py-1.5 text-xs focus:border-purple-500 focus:outline-none resize-none"></textarea>
                                </div>
                                <div class="flex items-center justify-between gap-2 flex-wrap pt-0.5">
                                    <label id="wecomNewAutoDutyWrap" class="hidden flex items-center gap-1.5 text-[11px] font-bold text-slate-600 cursor-pointer select-none">
                                        <input type="checkbox" id="wecomNewAutoDuty" checked class="rounded border-slate-300 text-purple-600">
                                        <span>自動帶入該時間當值人員</span>
                                    </label>
                                    <button type="button" onclick="window.addWecomCustomReminderFromForm(false)" class="ml-auto px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black shadow-xs active:scale-95 transition-all cursor-pointer">＋ 加入提醒</button>
                                </div>
                            </div>

                            <div class="space-y-2">
                                <div id="wecomCustomListHeading" class="font-black text-slate-700">已設定的自訂提醒</div>
                                <div id="wecomCustomRemindersList" class="space-y-2"></div>
                            </div>
                        </div>

                        <div id="wecomTabPanel_format" class="hidden w-full space-y-3 pb-2">
                            <div class="bg-white border border-[#e5dfd3] rounded-2xl p-3 space-y-2.5 shadow-2xs">
                                <div class="text-xs font-black text-slate-700">通知標題格式</div>
                                <div>
                                    <div class="text-[11px] font-bold text-slate-500 mb-1">換崗通知標題（系統會自動加上時間）</div>
                                    <input type="text" id="wecomTitlePrefix" value="${window.escAttr(cfg.titlePrefix)}" oninput="window._wecomModalDirty=true; window.debouncedRefreshWecomPreview()" class="w-full border border-slate-200 bg-slate-50/80 focus:bg-white rounded-xl px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none">
                                </div>

                                <div>
                                    <div class="text-[11px] font-bold text-slate-500 mb-1">自訂提醒標題（系統會自動加上時間）</div>
                                    <input type="text" id="wecomCustomTitlePrefix" value="${window.escAttr(cfg.customTitlePrefix)}" oninput="window._wecomModalDirty=true; window.debouncedRefreshWecomPreview()" class="w-full border border-slate-200 bg-slate-50/80 focus:bg-white rounded-xl px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none">
                                </div>

                                <label class="flex items-center gap-2 pt-1 text-[11.5px] font-bold text-slate-700 cursor-pointer select-none">
                                    <input type="checkbox" id="wecomShowMentionLine" ${cfg.showMentionLine ? 'checked' : ''} onchange="window._wecomModalDirty=true; window.refreshWecomFormatPreview()" class="rounded border-slate-300 text-blue-600">
                                    <span>在訊息底部加入原生 @ 提醒</span>
                                </label>

                                <div class="pt-1 border-t border-slate-100">
                                    <div class="text-[11px] font-bold text-slate-500 mb-1">雲端推播同步密鑰（僅暫存記憶體，重新整理後需重填）</div>
                                    <input type="password" id="wecomWorkerSecretInput" value="" placeholder="${_getWecomWorkerSecret() ? '已設定（輸入新密鑰覆蓋）' : '未設定則留空'}" autocomplete="off" onchange="window.setWecomWorkerSecret?.(this.value)" class="w-full border border-slate-200 bg-slate-50/80 focus:bg-white rounded-xl px-2.5 py-1.5 text-xs font-mono focus:border-blue-500 focus:outline-none">
                                </div>
                            </div>

                            <div class="bg-white border border-[#e5dfd3] rounded-2xl p-3 space-y-2 shadow-2xs">
                                <div class="text-xs font-black text-slate-700">人員企微帳號（用於藍色 @ 提醒）</div>
                                <div class="space-y-1.5 pr-0.5">${memberRowsHtml}</div>
                            </div>
                        </div>
                    </div>

                    <div class="px-4 py-2.5 border-t border-[#e8e2d6] bg-white shrink-0" style="padding-bottom: max(0.625rem, env(safe-area-inset-bottom));">
                        <div class="w-full flex items-center justify-between gap-2">
                            <button id="wecomTestSendBtn" type="button" onclick="window.sendWecomTestNow()" class="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-xs font-black cursor-pointer transition-colors active:scale-95 flex items-center gap-1 shrink-0" title="發送一則測試訊息到企業微信群組（不影響正式排程）">
                                <i data-lucide="send" class="w-3.5 h-3.5"></i><span>測試發送</span>
                            </button>
                            <div class="flex items-center gap-2">
                                <button type="button" onclick="window.closeWecomFormatModal()" class="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-bold cursor-pointer transition-colors">取消</button>
                                <button type="button" onclick="window.saveWecomFormatFromModal()" class="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black shadow-xs cursor-pointer transition-colors active:scale-95">儲存設定</button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
            if (window.lucide) lucide.createIcons({ root: document.getElementById('wecomFormatModal') || undefined });
            window.onWecomNewLocChange();
            window.setWecomNewMode('daily');
            window.updateWecomCustomBadge();
            window.renderWecomCustomRemindersList();
            window.switchWecomModalTab(window._wecomModalActiveTab);
            _updateWecomCloudSyncBadge();
            window.syncRemindersToCloudflare?.(false);
        };

        if (!window._wecomHandoverTimer) {
            window._wecomHandoverTimer = setInterval(() => {
                if (document.hidden) return;
                window.checkCsWecomHandoverReminders();
            }, 30000);
            setTimeout(async () => {
                await window.syncRemindersToCloudflare?.(false);
                await window.refreshWecomCloudSentStatus?.(true);
                window.checkCsWecomHandoverReminders?.();
            }, 2500);
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible') {
                    window.scheduleCloudflareReminderSync?.(false);
                    window.refreshWecomCloudSentStatus?.(false);
                    window.checkCsWecomHandoverReminders?.();
                }
            });
            window.addEventListener('focus', () => {
                window.scheduleCloudflareReminderSync?.(false);
                window.refreshWecomCloudSentStatus?.(false);
                window.checkCsWecomHandoverReminders?.();
            });
        }
