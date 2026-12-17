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
            safeSetLocal('work_cache_future_memos', futureMemos);
            syncConfig('future_memos', { memos: futureMemos });
            $('memoEditModal')?.remove();
            window.renderMemos();
            window.renderDashboard?.();
            window.showToast(editId ? '已更新備忘' : '已新增備忘');
            window.checkMemoAlerts();
        };
        window.saveEditMemo = (id) => window.saveMemo(id);

        window.deleteMemo = (id) => {
            window.showConfirm('刪除備忘', '確定要刪除這筆未來備忘任務嗎？', () => { futureMemos = futureMemos.filter(m => m.id !== id); safeSetLocal('work_cache_future_memos', futureMemos); syncConfig('future_memos', { memos: futureMemos }); window.renderMemos(); window.renderDashboard?.(); });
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
            pt_7: { name: '休息', cls: 'bg-slate-50 border-slate-300 text-slate-600', dot: 'bg-slate-400' }
        };
const DUTY_COFFEE_SVG = '<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 8h1a4 4 0 0 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><path d="M7 2v3M11 2v3M15 2v3"/></svg>';
const buildDutyHandoffSvg = (colorCls = 'text-blue-500', sizeCls = 'w-[22px] h-3') =>
            `<svg class="${sizeCls} inline-block shrink-0 align-[-1.5px] mx-0.5 ${colorCls}" viewBox="0 0 30 12" fill="none" aria-hidden="true"><line x1="2" y1="6" x2="7" y2="6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" opacity="0.42"/><line x1="11.8" y1="6" x2="21.8" y2="6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M20.6 2.1 28 6l-7.4 3.9 1.6-3.9-1.6-3.9Z" fill="currentColor"/></svg>`;

        window.getMyDutyMe = () => {
            let saved = '';
            try { saved = localStorage.getItem('work_my_duty_member') || ''; } catch (e) {}
            if (saved && csMembersStore.includes(saved)) return saved;
            const guess = window.resolveMemberIdentity ? window.resolveMemberIdentity(sysUserName || '') : '';
            return csMembersStore.includes(guess) ? guess : '';
        };

        window.setMyDutyMe = (name) => {
            try { localStorage.setItem('work_my_duty_member', name); } catch (e) {}
            window._myDutyViewer = name;
            window.showToast(`已將「${name}」設為你的身份`);
            window.renderMyDutyModal();
        };

window.setMyDutyViewer = (name) => {
            window._myDutyViewer = name || '';
            try {
                if (name) localStorage.setItem('work_my_duty_member', name);
                else localStorage.removeItem('work_my_duty_member');
            } catch (e) {}
            window.renderMyDutyModal();
        };

        window.getCsTodayMergedShifts = () => {
            const today = getNowInputStrs().date;
            const toM = (t) => { const [h, m] = String(t || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
            const raw = (csMultiDaySchedules[today] || []).map(s => ({
                ...s,
                name: window.resolveMemberIdentity ? window.resolveMemberIdentity(s.name || '') : s.name
            })).filter(s => s && s.name && s.locationId && s.start && s.end);
            const groups = new Map();
            raw.forEach(s => {
                const sM = toM(s.start);
                let eM = toM(s.end);
                if (eM <= sM) eM += 1440;
                const k = `${s.name}||${s.locationId}`;
                if (!groups.has(k)) groups.set(k, []);
                groups.get(k).push({ name: s.name, loc: s.locationId, sM, eM, start: s.start, end: s.end });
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
            const today = getNowInputStrs().date;
            const store = window.dutyChecksStore;
            store[today] = store[today] || {};
            store[today][key] = !store[today][key];
            safeSetLocal('work_cache_duty_checks', store);
            syncConfig('duty_checks', { checks: { [today]: store[today] } }, true);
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
            if (!window._myDutyViewer) window._myDutyViewer = window.getMyDutyMe();
            let modal = document.getElementById('myDutyModal');
            if (!modal) {
                modal = document.createElement('div');
                modal.id = 'myDutyModal';
                modal.className = 'fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-[10400] flex items-center justify-center p-2';
                modal.onclick = (e) => { if (e.target === modal) window.closeMyDutyModal(); };
                modal.innerHTML = `
                    <div class="bg-white rounded-2xl w-full max-w-[420px] max-h-[88vh] shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-pop-in" onclick="event.stopPropagation()">
<div class="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/80 shrink-0">
                            <h3 class="text-sm font-black text-slate-800 flex items-center gap-1.5"><i data-lucide="route" class="w-4 h-4 text-blue-600"></i>我的今日崗位</h3>
                            <div class="flex items-center gap-1.5">
                                <button type="button" onclick="window.openWecomFormatModal()" class="px-2.5 py-1 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-black active:scale-95 transition-all cursor-pointer">@與格式</button>
                                <button type="button" onclick="window.testWecomHandoverNotify()" class="px-2.5 py-1 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-black active:scale-95 transition-all cursor-pointer">測試推送</button>
                                <button type="button" onclick="window.closeMyDutyModal()" class="w-7 h-7 rounded-full hover:bg-slate-200/70 flex items-center justify-center text-slate-400"><i data-lucide="x" class="w-4 h-4"></i></button>
                            </div>
                        </div>
                        <div id="myDutyChips" class="px-3.5 py-2 border-b border-slate-100 flex items-center justify-between gap-2 bg-white shrink-0"></div>
                        <div id="myDutyBody" class="px-1.5 pb-3 pt-2 overflow-y-auto scrollbar-hide flex-1"></div>
                    </div>`;
                document.body.appendChild(modal);
                if (window.lucide) lucide.createIcons({ root: modal });
            }
            if (!window._myDutyResizeBound) {
                window._myDutyResizeBound = true;
                window.addEventListener('resize', () => window.drawMyDutyMetroTrack?.(false));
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
                    walker.dataset.svgReady = '1';
                }
                const hadPos = walker.dataset.positioned === '1';
                walker.style.position = 'absolute';
                walker.style.zIndex = '25';
                walker.style.pointerEvents = 'none';
                walker.style.transform = 'translate(-50%, -76%)';
walker.style.transition = hadPos ? 'left 1s linear, top 1s linear' : 'none';
                walker.style.left = `${x.toFixed(1)}px`;
                walker.style.top = `${y.toFixed(1)}px`;
                walker.classList.remove('hidden');
                walker.classList.toggle('is-walking', !!isWalking);
                walker.dataset.positioned = '1';
                const flipEl = walker.querySelector('.duty-walker-flip');
                if (flipEl) {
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
                    if (curPathEl.getAttribute('d') !== activeD) {
                        curPathEl.setAttribute('d', activeD);
                        curFlowPathEl.setAttribute('d', activeD);
                        if (curMaskPathEl) curMaskPathEl.setAttribute('d', activeD);
                    }
                    const dash = `${segWalkDist.toFixed(1)} ${(segLen + 16).toFixed(1)}`;
                    curPathEl.setAttribute('stroke-dasharray', dash);
                    if (curMaskPathEl) curMaskPathEl.setAttribute('stroke-dasharray', dash);
                    curPathEl.style.display = '';
                    curFlowPathEl.style.display = '';
                } else {
                    curPathEl.style.display = 'none';
                    curFlowPathEl.style.display = 'none';
                }
            }

            if (greyPathEl) {
                if (greyDist > 0.5) {
                    greyPathEl.setAttribute('stroke-dasharray', `${greyDist.toFixed(1)} ${(totalLen + 16).toFixed(1)}`);
                    greyPathEl.style.display = '';
                } else {
                    greyPathEl.style.display = 'none';
                }
            }

            arrows.forEach(ar => {
                if (!ar.el) return;
                const walked = ar.dist <= greyDist;
                ar.el.setAttribute('stroke', walked ? '#94a3b8' : '#ffffff');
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

                        const swapTimeCls = isCur ? 'text-[10.5px] px-[3px]' : 'text-[9px] px-[2px]';
                        const swapNameCls = isCur ? 'text-[11.5px]' : 'text-[10px]';
                        const swapTagCls = isCur ? 'text-[9.5px]' : 'text-[8.5px]';
const swapIconSize = isCur ? 'w-[22px] h-3' : 'w-[18px] h-2.5';

                        const swapLines = [];
                        if (takeFrom) {
                            const isTakePassed = isCur && curMins > n.sM;
                            swapLines.push(
                                `<div class="flex items-center justify-center gap-0.5 leading-tight ${isTakePassed ? 'opacity-70' : ''}" title="${n.start} 上崗：${label(viewer)} 接替 ${label(takeFrom.name)}">
                                    <span class="font-mono ${swapTimeCls} font-black py-0 rounded bg-blue-100 text-blue-700 tracking-tighter shrink-0">${n.start}</span>
                                    <span class="min-w-0 truncate ${swapNameCls} font-bold text-slate-800 tracking-tighter"><span class="text-blue-700 font-black">${label(viewer)}</span><span class="${swapTagCls} text-slate-700 font-bold">(接替)</span>${buildDutyHandoffSvg('text-blue-600', swapIconSize)}${label(takeFrom.name)}</span>
                                </div>`
                            );
                        }
                        if (handTo) {
                            swapLines.push(
                                `<div class="flex items-center justify-center gap-0.5 leading-tight ${isCur ? 'bg-emerald-50 rounded px-0.5 py-[1px] ring-1 ring-emerald-300/80' : ''}" title="${n.end} 交班：${label(handTo.name)} 接替 ${label(viewer)}">
                                    <span class="font-mono ${swapTimeCls} font-black py-0 rounded bg-emerald-100 text-emerald-700 tracking-tighter shrink-0">${n.end}</span>
                                    <span class="min-w-0 truncate ${swapNameCls} font-bold text-slate-800 tracking-tighter"><span class="text-emerald-700 font-black">${label(handTo.name)}</span><span class="${swapTagCls} text-slate-700 font-bold">(接替)</span>${buildDutyHandoffSvg('text-emerald-600', swapIconSize)}${label(viewer)}</span>
                                </div>`
                            );
                        }
                        const swapHtml = swapLines.length
                            ? `<div class="${isCur ? 'mt-1.5 bg-white/90 rounded-lg px-1 py-1 space-y-1' : 'mt-1 bg-white/80 rounded-md px-0.5 py-0.5 space-y-0.5'} border border-black/5">${swapLines.join('')}</div>`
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
                            ? 'w-full min-h-[88px] rounded-2xl border-2 px-2 py-2.5'
                            : 'w-[90%] rounded-xl border px-1 py-1';
                        const cardStyleCls = isDimPast
                            ? 'bg-slate-100/90 border-slate-300 text-slate-400 grayscale opacity-75'
                            : `${st.cls} ${isCur ? 'ring-2 ring-blue-500 shadow-md' : 'opacity-90'}`;
                        const titleCls = isCur ? 'text-[17px]' : 'text-[13px]';
                        const timeCls = isCur ? 'text-[13.5px]' : 'text-[11px]';

                        return `
                            <div class="flex-1 min-w-0 flex flex-col items-center justify-end px-0.5">
                                <div class="${cardSizeCls} flex flex-col justify-center text-center transition-all ${cardStyleCls}">
                                    <div class="flex items-center justify-center gap-1 min-w-0">
                                        <span class="${titleCls} font-black truncate leading-tight ${checked ? 'line-through decoration-2' : ''}">${window.esc(st.name)}</span>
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
            showMentionLine: true,
            titlePrefix: '⏰【換崗位提醒',
            testText: '',
            testWithMentions: false,
            userIds: {
                '譚建安': 'CS011-2'
            } // { [name]: 'CS011-2' }（企微帳號 userid，用於自動觸發藍色 @ 提醒）
        };

        window.getWecomNotifyConfig = () => {
            const saved = getLocal('work_cache_wecom_notify_config', null);
            return {
                showMentionLine: saved?.showMentionLine !== undefined ? !!saved.showMentionLine : DEFAULT_WECOM_CONFIG.showMentionLine,
                titlePrefix: saved?.titlePrefix !== undefined ? String(saved.titlePrefix) : DEFAULT_WECOM_CONFIG.titlePrefix,
                testText: saved?.testText !== undefined ? String(saved.testText) : '',
                testWithMentions: saved?.testWithMentions !== undefined ? !!saved.testWithMentions : false,
                userIds: {
                    ...DEFAULT_WECOM_CONFIG.userIds,
                    ...(saved?.userIds && typeof saved.userIds === 'object' ? saved.userIds : {})
                }
            };
        };

        window.saveWecomNotifyConfig = (nextCfg) => {
            const merged = {
                showMentionLine: nextCfg?.showMentionLine !== undefined ? !!nextCfg.showMentionLine : true,
                titlePrefix: nextCfg?.titlePrefix !== undefined ? String(nextCfg.titlePrefix) : DEFAULT_WECOM_CONFIG.titlePrefix,
                testText: nextCfg?.testText !== undefined ? String(nextCfg.testText) : '',
                testWithMentions: !!nextCfg?.testWithMentions,
                userIds: {
                    ...(nextCfg?.userIds && typeof nextCfg.userIds === 'object' ? nextCfg.userIds : {})
                }
            };
            safeSetLocal('work_cache_wecom_notify_config', merged);
            syncConfig('wecom_notify_config', { config: merged }, true);
            return merged;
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

        window.buildWecomHandoverPayload = (startStr, list, allFieldShifts, cfg = null) => {
            const c = cfg || window.getWecomNotifyConfig();
            const blocks = [];
            const mentionUserIds = new Set();

            const addMember = (name) => {
                if (!name) return;
                const uid = window.getWecomMemberUserId(name, c);
                if (uid) mentionUserIds.add(uid);
            };

            (list || []).forEach(s => {
                const locName = DUTY_LOC_STYLE[s.loc]?.name || s.loc;
                const prev = (allFieldShifts || []).find(o => o.loc === s.loc && o.name !== s.name && Math.abs(o.eM - s.sM) <= 1);
                addMember(s.name);
                if (prev) {
                    addMember(prev.name);
                    blocks.push(`📍 ${locName}\n${s.name} 接替→ ${prev.name}\n🕒 ${s.start}–${s.end}`);
                } else {
                    blocks.push(`📍 ${locName}\n${s.name}\n🕒 ${s.start}–${s.end}`);
                }
            });

            const slotTime = window._formatWecomSlotTime(startStr);
            const uids = Array.from(mentionUserIds);
            const mentionText = (c.showMentionLine && uids.length)
                ? `\n\n────────────\n🔔 提醒對象：\n`
                : '';

            const rawTitle = String(c.titlePrefix || DEFAULT_WECOM_CONFIG.titlePrefix).trim();
            const headerLine = rawTitle.includes('【')
                ? `${rawTitle.replace(/】+$/, '')}｜${slotTime}】`
                : `${rawTitle}｜${slotTime}`;
            const content = `${headerLine}\n\n${blocks.join('\n\n')}${mentionText}`;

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

        // 計算下一次實際會自動發送的換崗提醒（可視化用）
        window.getNextWecomHandoverPlan = (cfg = null) => {
            const c = cfg || window.getWecomNotifyConfig();
            const all = window.getCsTodayMergedShifts ? window.getCsTodayMergedShifts() : [];
            const fieldShifts = all.filter(s => s.loc !== 'pt_7' && s.loc !== 'pt_1');

            if (!fieldShifts.length) {
                return {
                    mode: 'sample',
                    startStr: '10:00',
                    statusLabel: '今日無客服現場崗位（以下為格式範例）',
                    built: window.buildWecomSamplePayload(c)
                };
            }

            const groupsMap = new Map();
            fieldShifts.forEach(s => {
                if (!groupsMap.has(s.start)) {
                    groupsMap.set(s.start, { startStr: s.start, sM: s.sM, list: [] });
                }
                const g = groupsMap.get(s.start);
                if (s.sM < g.sM) g.sM = s.sM;
                g.list.push(s);
            });
            const groups = Array.from(groupsMap.values()).sort((a, b) => a.sM - b.sM);

            const today = getNowInputStrs().date;
            const now = window.getNow();
            const curMins = now.getHours() * 60 + now.getMinutes();
            const sentMap = window._wecomHandoverSentMap || {};

            const upcoming = groups.filter(g => (g.sM - curMins) >= 14 && !sentMap[`${today}|${g.startStr}`]);
            if (upcoming.length) {
                const target = upcoming[0];
                const triggerMins = target.sM - 15;
                const triggerTimeStr = window._formatWecomMinsToHHMM(triggerMins);
                const diffTrigger = triggerMins - curMins;
                const countdown = diffTrigger <= 0 ? '即將觸發' : `約 ${diffTrigger} 分鐘後`;
                return {
                    mode: 'next',
                    startStr: target.startStr,
                    statusLabel: `預計 ${triggerTimeStr} 自動發送（${countdown}｜對應 ${target.startStr} 換崗）`,
                    built: window.buildWecomHandoverPayload(target.startStr, target.list, fieldShifts, c)
                };
            }

            const futureUnsent = groups.filter(g => g.sM > curMins && !sentMap[`${today}|${g.startStr}`]);
            if (futureUnsent.length) {
                const target = futureUnsent[0];
                return {
                    mode: 'missed',
                    startStr: target.startStr,
                    statusLabel: `已過提前 15 分鐘時機，不會自動發送（參考 ${target.startStr} 換崗）`,
                    built: window.buildWecomHandoverPayload(target.startStr, target.list, fieldShifts, c)
                };
            }

            const handoverGroup = groups.find(g =>
                g.list.some(s => fieldShifts.some(o => o.loc === s.loc && o.name !== s.name && Math.abs(o.eM - s.sM) <= 1))
            );
            const fallback = handoverGroup || groups[0];
            return {
                mode: 'done',
                startStr: fallback.startStr,
                statusLabel: `今日已無待發送提醒（以下以 ${fallback.startStr} 換崗作參考）`,
                built: window.buildWecomHandoverPayload(fallback.startStr, fallback.list, fieldShifts, c)
            };
        };

        window.sendWecomNotification = async (content, mentionedList = []) => {
            const url = (window.WECOM_NOTIFY_PROXY_URL || '').trim();
            if (!url) return false;
            try {
                const users = Array.from(new Set((mentionedList || []).map(v => String(v || '').trim()).filter(Boolean)));
                const res = await fetch(url, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        content,
                        mentioned_list: users
                    })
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

        window.checkCsWecomHandoverReminders = async (forceTimeStr = null) => {
            try {
                if (typeof isFastForwarding !== 'undefined' && isFastForwarding && !forceTimeStr) return false;
                if (typeof timeOffset !== 'undefined' && timeOffset !== 0 && !forceTimeStr) return false;

                const all = window.getCsTodayMergedShifts ? window.getCsTodayMergedShifts() : [];
                if (!all.length) return false;

                const today = getNowInputStrs().date;
                const now = window.getNow();
                const curMins = now.getHours() * 60 + now.getMinutes();

                // 篩選客服組現場崗位（排除休息 pt_7 與客服室 pt_1）
                const fieldShifts = all.filter(s => s.loc !== 'pt_7' && s.loc !== 'pt_1');
                const groupedByStart = new Map();

                fieldShifts.forEach(s => {
                    const diff = s.sM - curMins;
                    const hit = forceTimeStr ? (s.start === forceTimeStr) : (diff >= 14 && diff <= 15);
                    if (!hit) return;
                    if (!groupedByStart.has(s.start)) groupedByStart.set(s.start, []);
                    groupedByStart.get(s.start).push(s);
                });

                const cfg = window.getWecomNotifyConfig();
                let sentAny = false;

                for (const [startStr, list] of groupedByStart.entries()) {
                    const sentKey = `${today}|${startStr}`;
                    if (!forceTimeStr && window._wecomHandoverSentMap?.[sentKey]) continue;
                    if (!list.length) continue;

                    const built = window.buildWecomHandoverPayload(startStr, list, fieldShifts, cfg);

                    if (!forceTimeStr) {
                        window._wecomHandoverSentMap = window._wecomHandoverSentMap || {};
                        window._wecomHandoverSentMap[sentKey] = Date.now();
                        safeSetLocal('work_cache_wecom_handover_sent', window._wecomHandoverSentMap);
                        syncConfig('wecom_handover_sent', { sent: { [sentKey]: window._wecomHandoverSentMap[sentKey] } }, true);
                    }

                    const ok = await window.sendWecomNotification(built.content, built.mentionedList);
                    if (ok) {
                        sentAny = true;
                        if (forceTimeStr) window.showToast?.(`✅ 已送出 ${startStr} 換崗提醒測試`);
                    }
                }
                return sentAny;
            } catch (err) {
                console.error('[WeCom] 檢查換崗提醒異常：', err);
                return false;
            }
        };

        window.testWecomHandoverNotify = async (timeStr = '') => {
            let targetTime = String(timeStr || '').trim();
            if (!targetTime) {
                const plan = window.getNextWecomHandoverPlan();
                if (plan.mode === 'sample') {
                    window.showToast?.('⚠️ 今天沒有可測試的客服現場崗位', true);
                    return false;
                }
                targetTime = plan.startStr;
            }
            window.showToast?.(`📤 正在測試推送 ${targetTime} 換崗提醒...`);
            return await window.checkCsWecomHandoverReminders(targetTime);
        };

        window.collectWecomFormatModalInput = () => {
            const base = window.getWecomNotifyConfig();
            const showMentionLine = !!document.getElementById('wecomShowMentionLine')?.checked;
            const titlePrefix = (document.getElementById('wecomTitlePrefix')?.value ?? base.titlePrefix).trim();
            const testText = document.getElementById('wecomTestText')?.value ?? '';
            const testWithMentions = !!document.getElementById('wecomTestWithMentions')?.checked;
            const userIds = { ...base.userIds };

            document.querySelectorAll('[data-wecom-member]').forEach(row => {
                const name = row.dataset.wecomMember;
                if (!name) return;
                userIds[name] = (row.querySelector('.wecom-member-userid')?.value || '').trim().replace(/^@+/, '');
            });

            return { showMentionLine, titlePrefix, testText, testWithMentions, userIds };
        };

        window.refreshWecomTestHint = () => {
            const hintEl = document.getElementById('wecomTestHint');
            if (!hintEl) return;
            const cfg = window.collectWecomFormatModalInput();
            const rawText = String(cfg.testText || '').trim();
            if (!rawText) {
                hintEl.textContent = '目前未輸入內容；按「送出我打的字」前請先打字，或點右上角「複製預覽到此」。';
                return;
            }
            const uids = Array.from(new Set(Object.values(cfg.userIds || {}).map(v => String(v || '').trim()).filter(Boolean)));
            if (cfg.testWithMentions && uids.length) {
                hintEl.textContent = `將會原封不動送出你打的文字，並在底部 @：${uids.join('、')}`;
            } else if (cfg.testWithMentions) {
                hintEl.textContent = '將會原封不動送出你打的文字（尚未填任何企微帳號，不會 @ 人）。';
            } else {
                hintEl.textContent = '將會原封不動送出你打的文字（不帶 @ 提醒）。';
            }
        };

        window.refreshWecomFormatPreview = () => {
            const prevEl = document.getElementById('wecomFormatPreview');
            if (!prevEl) return;
            const cfg = window.collectWecomFormatModalInput?.() || window.getWecomNotifyConfig();
            const plan = window.getNextWecomHandoverPlan(cfg);

            const statusEl = document.getElementById('wecomNextStatus');
            if (statusEl) {
                statusEl.textContent = plan.statusLabel;
                statusEl.className = plan.mode === 'next'
                    ? 'text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 inline-block'
                    : 'text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 inline-block';
            }

            prevEl.textContent = plan.built.content;

            const mentionsEl = document.getElementById('wecomNextMentions');
            if (mentionsEl) {
                if (!cfg.showMentionLine) {
                    mentionsEl.textContent = '原生 @：已關閉（不會 @ 任何人）';
                } else if (plan.built.mentionedList.length) {
                    mentionsEl.textContent = `企微會自動補上藍色 @：${plan.built.mentionedList.join('、')}`;
                } else {
                    mentionsEl.textContent = '原生 @：此班次人員尚未填企微帳號，暫不會觸發藍色 @';
                }
            }

            window.refreshWecomTestHint();
        };

        window.copyWecomNextPreviewToTest = () => {
            const cfg = window.collectWecomFormatModalInput();
            const plan = window.getNextWecomHandoverPlan(cfg);
            const textarea = document.getElementById('wecomTestText');
            if (textarea) {
                textarea.value = plan.built.content;
                window.refreshWecomTestHint();
                textarea.focus();
                window.showToast?.('已把上方預覽複製到測試輸入框');
            }
        };

        window.saveWecomFormatFromModal = () => {
            window.saveWecomNotifyConfig(window.collectWecomFormatModalInput());
            document.getElementById('wecomFormatModal')?.remove();
            window.showToast?.('✅ 已儲存提醒設定');
        };

        window.sendWecomNextPreviewTestFromModal = async () => {
            const cfg = window.collectWecomFormatModalInput();
            window.saveWecomNotifyConfig(cfg);
            const plan = window.getNextWecomHandoverPlan(cfg);
            window.showToast?.('📤 正在送出上方預覽內容...');
            const ok = await window.sendWecomNotification(plan.built.content, plan.built.mentionedList);
            if (ok) window.showToast?.('✅ 已送出預覽內容到企微');
        };

        window.sendWecomCustomTestFromModal = async () => {
            const cfg = window.collectWecomFormatModalInput();
            window.saveWecomNotifyConfig(cfg);
            const rawText = String(cfg.testText || '');
            if (!rawText.trim()) {
                window.showToast?.('⚠️ 請先在「自訂測試文字」輸入內容', true);
                document.getElementById('wecomTestText')?.focus();
                return false;
            }
            const sendMentions = cfg.testWithMentions
                ? Array.from(new Set(Object.values(cfg.userIds || {}).map(v => String(v || '').trim()).filter(Boolean)))
                : [];
            const sendText = (sendMentions.length && !rawText.endsWith('\n')) ? `${rawText}\n` : rawText;
            window.showToast?.('📤 正在送出你打的測試文字...');
            const ok = await window.sendWecomNotification(sendText, sendMentions);
            if (ok) window.showToast?.('✅ 已送出你打的文字到企微');
            return ok;
        };

        window.openWecomFormatModal = () => {
            document.getElementById('wecomFormatModal')?.remove();
            const cfg = window.getWecomNotifyConfig();
            const todayShifts = window.getCsTodayMergedShifts ? window.getCsTodayMergedShifts() : [];
            const names = Array.from(new Set([
                ...(Array.isArray(csMembersStore) ? csMembersStore : []),
                ...todayShifts.map(s => s.name),
                ...Object.keys(cfg.userIds || {})
            ])).filter(Boolean);

            const memberRowsHtml = names.length
                ? names.map(n => {
                    const uidVal = window.escAttr(cfg.userIds?.[n] ?? '');
                    return `
                        <div data-wecom-member="${window.escAttr(n)}" class="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
                            <span class="text-xs font-black text-slate-800 w-16 truncate shrink-0">${window.esc(n)}</span>
                            <input type="text" value="${uidVal}" placeholder="企微帳號，例如：CS011-2" oninput="window.refreshWecomFormatPreview()" class="wecom-member-userid flex-1 min-w-0 bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-mono focus:border-blue-400 focus:outline-none">
                        </div>`;
                }).join('')
                : '<div class="text-xs text-slate-400 py-3 text-center">目前無客服成員名單</div>';

            const modalHtml = `
            <div id="wecomFormatModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[10500] flex items-center justify-center p-3" onclick="if(event.target === this) this.remove()">
                <div class="bg-white rounded-2xl w-full max-w-[420px] max-h-[90vh] shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-pop-in" onclick="event.stopPropagation()">
                    <div class="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/80 shrink-0">
                        <h3 class="text-sm font-black text-slate-800">提醒設定</h3>
                        <button type="button" onclick="document.getElementById('wecomFormatModal')?.remove()" class="w-7 h-7 rounded-full hover:bg-slate-200/70 flex items-center justify-center text-slate-400 cursor-pointer"><i data-lucide="x" class="w-4 h-4"></i></button>
                    </div>
                    <div class="p-3.5 overflow-y-auto space-y-3.5 text-xs flex-1">
                        <div class="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-2">
                            <div class="font-black text-slate-800">下一次自動發送預覽</div>
                            <div id="wecomNextStatus" class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 inline-block"></div>
                            <pre id="wecomFormatPreview" class="bg-slate-900 text-slate-100 rounded-xl p-2.5 text-[11px] whitespace-pre-wrap break-words leading-relaxed"></pre>
                            <div id="wecomNextMentions" class="text-[11px] font-bold text-blue-700"></div>
                            <button type="button" onclick="window.sendWecomNextPreviewTestFromModal()" class="w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer">測試送出這段預覽</button>
                        </div>

                        <div class="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-2">
                            <div class="flex items-center justify-between gap-2">
                                <span class="font-black text-slate-800">自訂測試文字（打什麼就送什麼）</span>
                                <button type="button" onclick="window.copyWecomNextPreviewToTest()" class="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer shrink-0">複製預覽到此</button>
                            </div>
                            <textarea id="wecomTestText" rows="3" oninput="window.refreshWecomTestHint()" placeholder="輸入想直接送到企微測試的文字" class="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs leading-relaxed focus:border-blue-500 focus:outline-none">${window.esc(cfg.testText)}</textarea>
                            <label class="flex items-center gap-2 font-bold text-slate-700 cursor-pointer select-none">
                                <input type="checkbox" id="wecomTestWithMentions" ${cfg.testWithMentions ? 'checked' : ''} onchange="window.refreshWecomTestHint()" class="rounded border-slate-300 text-blue-600">
                                <span>測試這段字時順便 @ 下方已填帳號</span>
                            </label>
                            <div id="wecomTestHint" class="text-[11px] text-slate-500"></div>
                            <button type="button" onclick="window.sendWecomCustomTestFromModal()" class="w-full py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer">送出我打的字</button>
                        </div>

                        <div class="space-y-2 pt-1 border-t border-slate-100">
                            <div>
                                <div class="font-bold text-slate-600 mb-1">通知標題（系統會自動在後面加上時間）</div>
                                <input type="text" id="wecomTitlePrefix" value="${window.escAttr(cfg.titlePrefix)}" oninput="window.refreshWecomFormatPreview()" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none">
                            </div>

                            <label class="flex items-center gap-2 font-bold text-slate-700 cursor-pointer select-none">
                                <input type="checkbox" id="wecomShowMentionLine" ${cfg.showMentionLine ? 'checked' : ''} onchange="window.refreshWecomFormatPreview()" class="rounded border-slate-300 text-blue-600">
                                <span>在底部加入原生 @ 提醒</span>
                            </label>

                            <div>
                                <div class="font-bold text-slate-600 mb-1.5">人員企微帳號（用於藍色 @ 提醒）</div>
                                <div class="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">${memberRowsHtml}</div>
                            </div>
                        </div>
                    </div>
                    <div class="px-3.5 py-2.5 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50 shrink-0">
                        <button type="button" onclick="document.getElementById('wecomFormatModal')?.remove()" class="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold cursor-pointer">取消</button>
                        <button type="button" onclick="window.saveWecomFormatFromModal()" class="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-black cursor-pointer">儲存</button>
                    </div>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
            if (window.lucide) lucide.createIcons({ root: document.getElementById('wecomFormatModal') || undefined });
            window.refreshWecomFormatPreview();
        };

        if (!window._wecomHandoverTimer) {
            window._wecomHandoverTimer = setInterval(() => {
                window.checkCsWecomHandoverReminders();
            }, 30000);
        }
