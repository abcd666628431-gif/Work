        window.toggleTask = async (taskId) => {
            window.saveStateSnapshot();
            taskCompletionState[taskId] = !taskCompletionState[taskId];
            safeSetLocal('work_cache_task_states', taskCompletionState);
            syncConfig('task_states', { states: taskCompletionState }, true);
        };

        window.deleteTaskCard = (taskId, e) => {
            if (e) e.stopPropagation();
            dailyScheduleData = dailyScheduleData.filter(t => t.id !== taskId);
            delete taskCompletionState[taskId]; delete subTaskCompletionState[taskId];
            safeSetLocal('work_cache_schedule', dailyScheduleData);
            safeSetLocal('work_cache_task_states', taskCompletionState);
            safeSetLocal('work_cache_subtask_states', subTaskCompletionState);
            syncConfig('schedule', { tasks: dailyScheduleData });
            syncConfig('task_states', { states: taskCompletionState });
            syncConfig('subtask_states', { states: subTaskCompletionState });
            if (!$('timelinePage').classList.contains('hidden')) window.renderTimeline(false);
            window.showToast("卡片已刪除");
        };

        window.getGroupColor = (g) => ({ A: 'bg-pink-50 text-pink-600 border-pink-200', B: 'bg-blue-50 text-blue-600 border-blue-200', C: 'bg-emerald-50 text-emerald-600 border-emerald-200' }[g] || 'bg-slate-50 text-slate-600 border-slate-200');


        window.completeTimelineTask = (taskId, e) => {
            if (e) e.stopPropagation();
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
                window._isTogglingTask = false;
            }, 250);
        };

window.editTimelineTask = (taskId, eOrIsNew, draftTask = null) => {
            if (eOrIsNew && typeof eOrIsNew === 'object' && eOrIsNew.stopPropagation) {
                eOrIsNew.stopPropagation();
            }
            const isNew = eOrIsNew === true;
            const t = draftTask || dailyScheduleData.find(x => String(x.id) === String(taskId));
            if (!t) return;

            document.getElementById('timelineEditModal')?.remove();
            const safeId = window.jsAttr(String(t.id));
            const curGroup = t.group || '';
            const curDesc = (t.content && t.content !== '點擊編輯...') ? t.content : (t.note || '');

            const modalHtml = `
            <div id="timelineEditModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9999] flex flex-col items-center justify-center p-4" onclick="if(event.target === this) this.remove();">
                <div class="bg-white rounded-2xl p-5 w-full max-w-[330px] shadow-2xl relative animate-pop-in" onclick="event.stopPropagation()">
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
                            <input type="text" id="tlEditTitle" value="${window.esc(t.title || '')}" placeholder="輸入任務名稱..." class="w-full border border-slate-300 rounded-xl p-2 text-sm font-bold text-slate-800 focus:border-blue-500 focus:outline-none text-center">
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
                        ${isNew ? '' : `<button type="button" onclick="window.deleteTaskCard('${safeId}', event); document.getElementById('timelineEditModal')?.remove();" class="text-red-500 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-xl text-xs font-bold active:scale-95 transition-all">刪除卡片</button>`}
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
            const title = ($('tlEditTitle')?.value || '').trim();
            const start = ($('tlEditStart')?.value || '').trim();
            const end = ($('tlEditEnd')?.value || '').trim();
            const group = $('tlEditGroup')?.value || '';
            const content = ($('tlEditContent')?.value || '').trim();

            if (!title) return window.showToast('⚠️ 請填寫任務標題', true);
            if (!start || !end) return window.showToast('⚠️ 請設定開始與結束時間', true);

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
                const st = parseTime(w.dataset.start), et = parseTime(w.dataset.end), p = Math.min(1, Math.max(0, (now - st) / (et - st)));
                const tEl = w.querySelector('.time-text');
                const pStep = Math.round(p * 100);
                const sig = `a_${status.text}_${pStep}`;
                if (tEl && tEl.dataset.lastSig !== sig) {
                    tEl.dataset.lastSig = sig;
                    tEl.innerHTML = `<span class="text-green-600 font-bold flex items-center"><svg class="w-3.5 h-3.5 mr-1.5 shrink-0 transform -rotate-90 drop-shadow-sm" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="none" stroke="#dcfce7" stroke-width="16"></circle><circle cx="50" cy="50" r="40" fill="none" stroke="#16a34a" stroke-width="16" stroke-dasharray="251.2" stroke-dashoffset="${(251.2 * pStep / 100).toFixed(1)}" stroke-linecap="round"></circle></svg>當前任務 (${status.text.replace('進行中 (', '').replace(')', '')})</span>`;
                }
                prev = now;
            });
            if (needReRender) { window.renderTimeline(false); return; }
            document.querySelectorAll('.conveyor-task').forEach(w => {
                const status = calculateTaskStatus(w.dataset.start, w.dataset.end); if (status.state !== 'waiting') { needReRender = true; return; }
                const st = parseTime(w.dataset.start);
                const nextMargin = `${Math.min(8 + Math.max(0, (st - prev) / 60000) * 0.1, 16).toFixed(1)}px`;
                if (w.style.marginTop !== nextMargin) w.style.marginTop = nextMargin;
                const tEl = w.querySelector('.time-text');
                const sig = `w_${status.text}`;
                if (tEl && tEl.dataset.lastSig !== sig) {
                    tEl.dataset.lastSig = sig;
                    tEl.innerHTML = `<span class="text-amber-600 font-bold flex items-center"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5 mr-1 shrink-0"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>⏳ ${status.text.replace('未開始 (', '還有 ').replace('後)', '')} 到來</span>`;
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
                if (clockEl) clockEl.textContent = timeStr;
                if (dateEl) dateEl.textContent = now.toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'long' });
                window.updateCurrentTimeIndicator();
            }
            if (onMap || onColdRoom) {
                document.querySelectorAll('.sync-clock-display').forEach(el => el.textContent = timeStr);
                document.querySelectorAll('.sim-restore-btn').forEach(b => b.classList.toggle('hidden', timeOffset === 0 && !isFastForwarding));
            }
            if (onClosing && $('currentTimeBadge')) {
                $('currentTimeBadge').textContent = `現在時間：${pad(now.getHours())}:${pad(now.getMinutes())}`;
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

        window.handleTimelineScroll = () => {
            const page = $('timelinePage'), c = $('uncompleted-indicator-container'), cnt = $('uncompleted-count'), h = $('timelineStickyHeader');
            if (!page || !c || !cnt) return; const thresh = h ? h.getBoundingClientRect().top + 60 : 60; let hidden = 0;
            page.querySelectorAll('.timeline-wrapper').forEach(w => { if (!taskCompletionState[w.dataset.taskId]) { const card = w.querySelector('.timeline-card'); if (card && card.getBoundingClientRect().bottom < thresh) hidden++; } });
            cnt.textContent = hidden; c.classList.toggle('opacity-0', hidden === 0); c.classList.toggle('pointer-events-none', hidden === 0); c.classList.toggle('-translate-y-2', hidden === 0);
        };

        window.scrollToTopUncompleted = (e) => {
            if (e) e.stopPropagation(); const page = $('timelinePage');
            for (let w of page.querySelectorAll('.timeline-wrapper')) { 
                if (!taskCompletionState[w.dataset.taskId]) { 
                    const card = w.querySelector('.timeline-card'); 
                    if (card) { 
                        page.scrollTo({ top: Math.max(0, page.scrollTop + (card.getBoundingClientRect().top - page.getBoundingClientRect().top) - 75), behavior: 'smooth' }); 
                        break; 
                    } 
                } 
            }
        };


        window.renderTimeline = (scrollToCenter = false) => {
            const container = $('timelineContainer'); if (!container) return; window.updateClockUI();
            let tasks = [...dailyScheduleData].sort((a, b) => parseTime(a.start) - parseTime(b.start)), now = window.getNow().getTime();
            if (!tasks.length) { container.innerHTML = '<div class="flex flex-col items-center justify-center pt-24 pb-32 text-slate-400"><i data-lucide="party-popper" class="w-16 h-16 mb-4 text-green-500 opacity-80"></i><span class="text-base font-black tracking-widest text-slate-600">目前沒有任何任務</span></div>'; if (window.lucide) lucide.createIcons({ root: container }); return; }
            let targetScrollId = null, minDiff = Infinity;
            tasks.forEach(t => { const s = parseTime(t.start).getTime(), e = parseTime(t.end).getTime(); if (now >= s && now <= e) { targetScrollId = `tl-task-wrapper-${t.id}`; minDiff = -1; } else if (minDiff !== -1 && Math.min(Math.abs(s - now), Math.abs(e - now)) < minDiff) { minDiff = Math.min(Math.abs(s - now), Math.abs(e - now)); targetScrollId = `tl-task-wrapper-${t.id}`; } });
            let html = '<div class="relative pt-2 pb-[60vh] w-full max-w-full mx-auto flex flex-col overflow-hidden">'
    + '<div class="absolute left-[24px] top-6 bottom-16 w-[4px] bg-[#d6d0c4] z-0 rounded-full"></div>';
            html += `<div id="uncompleted-indicator-container" class="sticky top-[125px] z-[60] w-0 h-0 overflow-visible transition-all duration-300 opacity-0 pointer-events-none -translate-y-2"><button type="button" onclick="window.scrollToTopUncompleted(event)" class="absolute left-[13px] -translate-y-full pointer-events-auto bg-red-500 text-white border-2 border-white rounded-full pl-1.5 pr-2 py-1 flex items-center shadow-lg shadow-red-500/40 text-[10px] font-bold hover:bg-red-600 active:scale-95 transition-all whitespace-nowrap"><i data-lucide="arrow-up" class="w-3.5 h-3.5 mr-0.5"></i><span id="uncompleted-count">0</span></button></div>`;
            html += `<div id="nowTimeMarker" class="absolute left-0 right-0 z-0 flex items-center pointer-events-none -translate-y-1/2 transition-all duration-500" style="top:0px; display:none;"><span class="text-blue-600 text-lg font-black shrink-0 -ml-1 drop-shadow-md select-none leading-none">➤</span><div class="flex-1 h-[2px] bg-blue-500/80 shadow-[0_0_8px_rgba(59,130,246,0.8)] border-t border-b border-blue-300"></div></div>`;
            let lastWasStacked = false, prevGapTime = window.getNow();
            tasks.forEach((t, index) => {
                const done = taskCompletionState[t.id], status = calculateTaskStatus(t.start, t.end), isLast = index === tasks.length - 1;
                let wStyle = `max-height: 250px; z-index: ${index + 1};`, wClass = 'timeline-wrapper mb-1 relative transition-all duration-500 ease-out';
                let cClass = '', dotClass = '', tText = '', checkBtn = '', activeLine = '';
                
                const grpBadge = t.group ? `<span class="text-[10px] px-1 py-0.5 rounded border font-bold mr-1 inline-flex items-center justify-center shadow-xs shrink-0 ${window.getGroupColor(t.group)}">${t.group}組</span>` : '';
                
                if (done) {
                    if (lastWasStacked) wStyle += ' margin-top: 10px;'; lastWasStacked = false; cClass = 'opacity-60 scale-[0.92] border-slate-200 bg-slate-100 grayscale-[0.5]';
                    dotClass = 'bg-slate-300 w-4 h-4 left-[18px] border-[3px] border-[#fdfbf7]'; tText = `<div class="time-text text-[11px] mt-1.5 tracking-widest"><span class="text-slate-500 font-bold">✔ 已完成</span></div>`;
                    checkBtn = `<button onclick="event.stopPropagation(); window.completeTimelineTask('${t.id}', event)" class="w-10 h-10 rounded-full bg-slate-200 text-white flex items-center justify-center shadow-inner z-10 relative hover:bg-slate-300 transition-colors active:scale-90 cursor-pointer" title="點擊取消"><i data-lucide="check" class="w-5 h-5 pointer-events-none"></i></button>`;
                } else if (status.state === 'overdue') {
                    if (lastWasStacked) wStyle += ` margin-top: -45px;`; lastWasStacked = true; cClass = 'opacity-90 scale-[0.95] border-[#d6d0c4] bg-[#fdfbf7] shadow-sm hover:translate-y-[-10px] hover:shadow-xl transition-all duration-300';
                    dotClass = 'bg-red-400 w-4 h-4 left-[18px] border-[3px] border-[#fdfbf7]'; tText = `<div class="time-text text-[11px] mt-1.5 tracking-widest"><span class="text-red-500 font-bold opacity-80">🔴 已逾時 (${status.text.replace('已結束 (超時 ', '').replace(')', '')})</span></div>`;
                    checkBtn = `<button onclick="event.stopPropagation(); window.completeTimelineTask('${t.id}', event)" class="w-10 h-10 rounded-full bg-white border-2 border-[#d6d0c4] text-slate-400 hover:bg-green-500 hover:text-white hover:border-green-500 transition-all duration-300 flex items-center justify-center shadow-sm active:scale-90 group cursor-pointer z-10 relative"><i data-lucide="check" class="w-5 h-5 pointer-events-none group-hover:scale-110 transition-transform"></i></button>`;
                } else if (status.state === 'active') {
                    if (lastWasStacked) wStyle += ' margin-top: 15px;'; lastWasStacked = false; wClass += ' active-task';
                    cClass = 'border-blue-400 border-[2px] shadow-xl bg-blue-50 z-20 opacity-100'; dotClass = 'bg-green-500 w-6 h-6 left-[14px] border-[4px] border-[#fdfbf7] shadow-md';
                    const p = Math.min(1, Math.max(0, (now - parseTime(t.start)) / (parseTime(t.end) - parseTime(t.start))));
                    tText = `<div class="time-text text-[11px] mt-1.5 tracking-widest"><span class="text-green-600 font-bold flex items-center"><svg class="w-3.5 h-3.5 mr-1.5 shrink-0 transform -rotate-90 drop-shadow-sm" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="none" stroke="#dcfce7" stroke-width="16"></circle><circle cx="50" cy="50" r="40" fill="none" stroke="#16a34a" stroke-width="16" stroke-dasharray="251.2" stroke-dashoffset="${251.2 * p}" stroke-linecap="round"></circle></svg>當前任務 (${status.text.replace('進行中 (', '').replace(')', '')})</span></div>`;
                    prevGapTime = window.getNow();
                    checkBtn = `<button onclick="event.stopPropagation(); window.completeTimelineTask('${t.id}', event)" class="w-10 h-10 rounded-full bg-white border-2 border-blue-200 text-blue-400 hover:bg-green-500 hover:text-white hover:border-green-500 transition-all duration-300 flex items-center justify-center shadow-sm active:scale-90 group cursor-pointer z-10 relative"><i data-lucide="check" class="w-5 h-5 pointer-events-none group-hover:scale-110 transition-transform"></i></button>`;
                    activeLine = `<div class="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[2px] bg-green-400 shadow-[0_0_12px_rgba(74,222,128,0.8)] z-0 pointer-events-none rounded-full flex justify-between items-center px-1"><div class="w-2 h-2 rounded-full bg-white shadow-[0_0_8px_rgba(74,222,128,1)]"></div><div class="w-2 h-2 rounded-full bg-white shadow-[0_0_8px_rgba(74,222,128,1)]"></div></div>`;
                } else {
                    wClass = 'timeline-wrapper relative transition-all duration-1000 ease-linear conveyor-task';
                    wStyle += ` margin-top: ${Math.min(8 + Math.max(0, (parseTime(t.start) - prevGapTime) / 60000) * 0.1, 16)}px;`;
                    lastWasStacked = false; cClass = 'opacity-85 scale-[0.92] border-[#d6d0c4] bg-white'; dotClass = 'bg-amber-400 w-4 h-4 left-[18px] border-[3px] border-[#fdfbf7]';
                    tText = `<div class="time-text text-[11px] mt-1.5 tracking-widest"><span class="text-amber-600 font-bold flex items-center"><i data-lucide="clock" class="w-3.5 h-3.5 mr-1 shrink-0"></i>⏳ ${status.text.replace('未開始 (', '還有 ').replace('後)', '')} 到來</span></div>`;
                    prevGapTime = parseTime(t.start);
                    checkBtn = `<button onclick="event.stopPropagation(); window.completeTimelineTask('${t.id}', event)" class="w-10 h-10 rounded-full bg-white border-2 border-[#d6d0c4] text-slate-400 hover:bg-green-500 hover:text-white hover:border-green-500 transition-all duration-300 flex items-center justify-center shadow-sm active:scale-95 group cursor-pointer z-10 relative"><i data-lucide="check" class="w-5 h-5 pointer-events-none group-hover:scale-110 transition-transform"></i></button>`;
                }
                
html += `<div id="tl-task-wrapper-${t.id}" class="${wClass}" style="${wStyle}" data-task-id="${t.id}" data-start="${t.start}" data-end="${t.end}">${activeLine}<div class="absolute top-1/2 -translate-y-1/2 rounded-full z-10 transition-all duration-500 ${dotClass}"></div><div class="timeline-card flex items-stretch rounded-2xl border-2 shadow-sm relative ml-[42px] mr-[3px] ${cClass} overflow-hidden cursor-pointer group/card hover:shadow-md transition-all duration-300" onclick="window.onTimelineCardClick('${t.id}', event)" title="雙擊修改"><div class="flex flex-col items-center justify-center shrink-0 w-[52px] bg-slate-100/50 border-r border-slate-200/60 p-2 text-center select-none"><span class="font-black text-[15px] text-slate-700 tracking-tighter ${done ? 'opacity-50 line-through decoration-slate-400' : ''}">${t.start}</span><span class="text-[9px] text-slate-400 font-bold mt-0.5 tracking-tighter">${t.end}</span></div><div class="flex-1 p-3 min-w-0 flex flex-col justify-center select-none"><div class="flex items-center"><h3 class="font-bold text-slate-800 text-[14px] truncate flex-1 min-w-0 tracking-tight ${done ? 'opacity-50 line-through decoration-slate-400' : ''}" title="${window.esc(t.title)}">${grpBadge}${window.esc(t.title)}</h3></div>${tText}</div><div class="shrink-0 flex items-center justify-center pr-2 pl-0">${checkBtn}</div></div></div>`;
            });
html += '</div>'; container.innerHTML = html;
            if (window.lucide) lucide.createIcons({ root: container });
            const page = $('timelinePage');
            if (page && !page.dataset.hasScrollListener) { page.addEventListener('scroll', window.handleTimelineScroll); page.dataset.hasScrollListener = "true"; }
            window.handleTimelineScroll();
            if (scrollToCenter && targetScrollId) {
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
                    }
                }, 250);
            }
            if (timelineUpdateInterval) clearInterval(timelineUpdateInterval);
            if (!window.conveyorInterval) {
                window.conveyorInterval = setInterval(() => { if (!isFastForwarding) window.updateConveyorBelt(); }, 1000);
            }
            setTimeout(window.updateCurrentTimeIndicator, 100);
        };


        window.renderMemos = () => {
            const container = $('memoContainer'); if (!container) return; window.crUpdateNotificationBtn();
            let sorted = [...futureMemos].sort((a, b) => new Date(`${a.date}T${a.time || '00:00'}`) - new Date(`${b.date}T${b.time || '00:00'}`));
            if (!sorted.length) { container.innerHTML = '<div class="flex flex-col items-center justify-center py-20 text-slate-400"><i data-lucide="inbox" class="w-12 h-12 mb-3 opacity-30"></i><span class="text-xs font-bold tracking-widest text-center">目前沒有未來的備忘任務</span></div>'; if (window.lucide) lucide.createIcons({ root: container }); return; }
            container.innerHTML = sorted.map(m => `<div onclick="window.openMemoEditorForEdit('${m.id}')" title="點擊修改" class="memo-card bg-white rounded-xl p-4 border border-slate-200 shadow-sm relative overflow-hidden cursor-pointer hover:border-blue-300 transition-colors" data-datetime="${m.date}T${m.time || '00:00'}"><div class="absolute left-0 top-0 bottom-0 w-1.5 bg-indigo-400 opacity-80"></div><div class="flex justify-between items-start pl-2"><div class="flex-1"><h3 class="text-sm font-bold text-slate-800 mb-1">${window.esc(m.title)}</h3><p class="text-xs text-slate-600 leading-relaxed mb-3 break-words whitespace-pre-wrap">${window.esc(m.content || '')}</p><div class="inline-flex items-center bg-indigo-50 text-indigo-600 px-2 py-1 rounded text-[10px] font-bold border border-indigo-100"><i data-lucide="calendar" class="w-3 h-3 mr-1"></i> ${m.date} ${m.time || ''}</div></div><div class="flex flex-col items-end shrink-0 ml-3"><button onclick="window.deleteMemo('${m.id}'); event.stopPropagation();" class="text-slate-400 hover:text-red-500 p-1.5 rounded active:scale-95 bg-slate-50 hover:bg-red-50"><i data-lucide="trash-2" class="w-4 h-4"></i></button><div class="memo-countdown text-[11px] font-bold text-amber-600 mt-3 text-right whitespace-nowrap">計算中...</div></div></div></div>`).join('');
if (window.lucide) lucide.createIcons({ root: container });
            window.updateMemoCountdowns();
        };

window.updateMemoCountdowns = () => {
            const nowMs = window.getNowMs();
            document.querySelectorAll('.memo-card').forEach(card => {
                const dtRaw = String(card.dataset.datetime || '');
                const dtParts = dtRaw.split('T');
                const diff = window.hkDateTimeToMs(dtParts[0], dtParts[1]) - nowMs, cdEl = card.querySelector('.memo-countdown'); if (!cdEl) return;
                if (diff <= 0) { cdEl.textContent = '已過期 / 進行中'; cdEl.className = 'memo-countdown text-[11px] font-bold text-red-500 mt-3 text-right animate-pulse whitespace-nowrap'; }
                else { const d = Math.floor(diff / 86400000), h = Math.floor((diff % 86400000) / 3600000), m = Math.floor((diff % 3600000) / 60000); cdEl.textContent = `⏳ ${d > 0 ? d + '天 ' : ''}${h}小時 ${m}分`; }
            });
        };

        window.openMemoEditor = (editId = null) => {
            document.getElementById('memoEditModal')?.remove();
            const m = editId ? futureMemos.find(x => x.id === editId) : null;
            if (editId && !m) return;
            const now = getNowInputStrs();
            const isEdit = !!m;
            const titleVal = isEdit ? window.esc(m.title) : '';
            const contentVal = isEdit ? window.esc(m.content || '') : '';
            const dateVal = isEdit ? m.date : now.date;
            const timeVal = isEdit ? (m.time || '09:00') : now.time;
            const safeId = isEdit ? window.jsAttr(m.id) : '';
            const modalHtml = `
            <div id="memoEditModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9999] flex flex-col items-center justify-center p-4" onclick="if(event.target === this) this.remove()">
                <div class="bg-white rounded-2xl p-5 w-full max-w-[320px] shadow-2xl relative" onclick="event.stopPropagation()">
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
                        ${isEdit ? `<button onclick="window.deleteMemo('${safeId}'); document.getElementById('memoEditModal')?.remove();" class="text-red-500 bg-red-50 hover:bg-red-100 px-3 py-2 rounded-lg text-xs font-bold">刪除</button>` : ''}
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
            const title = $('memoTitle').value.trim(), content = $('memoContent').value.trim();
            const date = $('memoDate').value, time = $('memoTime').value;
            if (!title || !date) return window.showToast('請填寫標題與日期', true);
            if (editId) {
                const m = futureMemos.find(x => x.id === editId);
                if (!m) return;
                m.title = title; m.content = content; m.date = date; m.time = time;
            } else {
                futureMemos.push({ id: 'm_' + Date.now(), title, content, date, time });
            }
            syncConfig('future_memos', { memos: futureMemos });
            $('memoEditModal')?.remove();
            window.renderMemos();
            window.showToast(editId ? '已更新備忘' : '已新增備忘');
            window.checkMemoAlerts();
        };
        window.saveEditMemo = (id) => window.saveMemo(id);

        window.deleteMemo = (id) => {
            window.showConfirm('刪除備忘', '確定要刪除這筆未來備忘任務嗎？', () => { futureMemos = futureMemos.filter(m => m.id !== id); syncConfig('future_memos', { memos: futureMemos }); window.renderMemos(); });
        };


