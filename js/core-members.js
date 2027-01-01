// 成員名單管理與批次未來排班模組（按需延遲載入：點開「管理成員名單」才載入）
        window.openBatchFutureScheduleModal = (defaultDate = '') => {
            if (!window.canCurrentUserEditMembers?.('clean')) {
                window.showToast('🔒 目前為唯讀檢視模式，無法使用批次排程', true);
                return;
            }
            let modal = document.getElementById('batchFutureScheduleModal');
            const isFirstOpen = !modal || modal.classList.contains('hidden');
            if (!modal) {
                modal = document.createElement('div');
                modal.id = 'batchFutureScheduleModal';
                modal.className = 'fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-[10030] flex items-center justify-center p-3 sm:p-4';
                modal.onclick = (e) => { if (e.target === modal) modal.classList.add('hidden'); };
                document.body.appendChild(modal);
            }

            const todayStr = (typeof getTodayDateStr === 'function') ? getTodayDateStr() : new Date().toISOString().slice(0, 10);
            const targetDate = defaultDate || todayStr;

            modal.innerHTML = `
                <div class="bg-white rounded-2xl p-3.5 sm:p-4 shadow-2xl border border-slate-200 w-full max-w-[420px] max-h-[92dvh] flex flex-col ${isFirstOpen ? 'animate-pop-in' : ''} relative select-none" onclick="event.stopPropagation()">
                    <div class="flex items-center justify-between pb-2 border-b border-slate-100 shrink-0">
                        <div class="flex items-center gap-1.5 min-w-0">
                            <span class="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
                            <h3 class="font-black text-sm text-slate-800">批次匯入清潔特定排程</h3>
                        </div>
                        <button type="button" onclick="document.getElementById('batchFutureScheduleModal').classList.add('hidden')" class="text-slate-400 hover:text-slate-600 p-1">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </div>

                    <div class="flex items-center justify-between gap-2 py-2 shrink-0">
                        <span class="text-xs font-bold text-slate-600">套用指定日期：</span>
                        <input type="date" id="batchTargetDateInput" value="${targetDate}" class="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-mono font-bold text-center focus:outline-none focus:border-amber-500">
                    </div>

                    <div class="text-[11px] font-bold text-slate-500 mb-1 shrink-0">
                        請在下方直接貼上工號、上下班時段與休息時數：
                    </div>

                    <textarea id="batchScheduleTextarea" placeholder="EH0041&#10;06:30-22:00&#10;4H&#10;&#10;EH0047&#10;06:30-15:30&#10;1H..." class="w-full h-48 bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-mono font-bold text-slate-800 leading-relaxed focus:outline-none focus:border-amber-500 resize-none scrollbar-hide"></textarea>

                    <div id="batchParsePreviewBox" class="mt-2 p-2 bg-amber-50/70 border border-amber-200 rounded-xl text-[10.5px] max-h-24 overflow-y-auto scrollbar-hide hidden"></div>

                    <div class="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 shrink-0">
                        <button type="button" onclick="window.previewBatchScheduleAction()" class="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold active:scale-95 transition-all">
                            預覽解析
                        </button>
                        <div class="flex items-center gap-1.5">
                            <button type="button" onclick="document.getElementById('batchFutureScheduleModal').classList.add('hidden')" class="px-3 py-1.5 bg-slate-100 text-slate-600 rounded-xl text-xs font-bold">
                                取消
                            </button>
                            <button type="button" onclick="window.applyBatchScheduleAction()" class="px-4 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-black shadow-xs active:scale-95 transition-all flex items-center gap-1">
                                <i data-lucide="check" class="w-3.5 h-3.5"></i>
                                <span>確認代入排程</span>
                            </button>
                        </div>
                    </div>
                </div>
            `;

            modal.classList.remove('hidden');
            modal.classList.add('flex');
            if (window.lucide) lucide.createIcons({ root: modal });
        };

        window.previewBatchScheduleAction = () => {
            const text = document.getElementById('batchScheduleTextarea')?.value || '';
            const parsed = window.parseBatchScheduleText(text);
            const box = document.getElementById('batchParsePreviewBox');
            if (!box) return;

            if (!parsed.length) {
                box.classList.remove('hidden');
                box.innerHTML = `<span class="text-rose-600 font-bold">⚠️ 無法辨識出有效排程，請確認格式（工號、時間如 06:30-15:30、時數如 1H）。</span>`;
                return;
            }

            box.classList.remove('hidden');
            box.innerHTML = `
                <div class="font-black text-amber-900 mb-1">已成功解析 ${parsed.length} 位人員排程：</div>
                <div class="space-y-0.5">
                    ${parsed.map(p => `
                        <div class="flex justify-between border-b border-amber-200/50 pb-0.5">
                            <span class="font-mono font-bold text-slate-800">${window.esc(p.rawId)}</span>
                            <span class="font-mono text-slate-600">${window.esc(p.shiftTime)}</span>
                            <span class="font-mono font-black text-emerald-700">休 ${window.esc(p.restHours)}</span>
                        </div>
                    `).join('')}
                </div>
            `;
        };

        window.applyBatchScheduleAction = () => {
            if (!window.canCurrentUserEditMembers?.('clean')) {
                window.showToast('🔒 目前為唯讀檢視模式，無法寫入批次排程', true);
                return;
            }
            const text = document.getElementById('batchScheduleTextarea')?.value || '';
            const targetDate = document.getElementById('batchTargetDateInput')?.value || '';
            if (!targetDate) return window.showToast('⚠️ 請選擇指定日期！', true);

            const parsed = window.parseBatchScheduleText(text);
            if (!parsed.length) return window.showToast('⚠️ 未輸入任何可解析的排程內容！', true);

            let updatedCount = 0;

            parsed.forEach(item => {
                const canonical = window.resolveMemberIdentity ? window.resolveMemberIdentity(item.rawId) : item.rawId;
                const prof = window.getMemberProfile(canonical);
                const schedules = Array.isArray(prof.futureSchedules) ? [...prof.futureSchedules] : [];

                const filtered = schedules.filter(sc => sc.date !== targetDate);
                filtered.push({
                    date: targetDate,
                    shiftTime: item.shiftTime,
                    restDurationNum: item.restDurationNum,
                    restHours: item.restHours
                });

                filtered.sort((a, b) => (a.date || '').localeCompare(b.date || ''));

                const profileUpdates = { futureSchedules: filtered };
                if (window.isStaffIdFormat(item.rawId) && (!prof.id || prof.id.trim() === '')) {
                    profileUpdates.id = item.rawId.toUpperCase();
                }

                window.saveMemberProfile(canonical, profileUpdates, true, true);

                if (!cleanMembersStore.includes(canonical)) {
                    cleanMembersStore.push(canonical);
                }

                if (!window.activeDutyMembersFilter || typeof window.activeDutyMembersFilter !== 'object') {
                    window.activeDutyMembersFilter = { cs: [...csMembersStore], clean: [...cleanMembersStore] };
                }
                if (!Array.isArray(window.activeDutyMembersFilter.clean)) {
                    window.activeDutyMembersFilter.clean = [...cleanMembersStore];
                }
                if (!window.activeDutyMembersFilter.clean.includes(canonical)) {
                    window.activeDutyMembersFilter.clean.push(canonical);
                }

                updatedCount++;
            });

            safeSetLocal('work_cache_member_profiles', memberProfilesStore);
            safeSetLocal('work_cache_duty_filter', window.activeDutyMembersFilter);
            safeSetLocal('work_cache_clean_members', cleanMembersStore);
            const cloudSlimBatchProfiles = window.shrinkDataForLocalStorage('work_cache_member_profiles', memberProfilesStore);
            syncConfig('member_profiles', { profiles: cloudSlimBatchProfiles });
            syncConfig('clean_team_members', { members: cleanMembersStore });
            syncConfig('duty_filter', { filter: window.activeDutyMembersFilter });
            if (window.currentMapRole === 'clean') {
                teamMembers = [...cleanMembersStore];
            }

            document.getElementById('batchFutureScheduleModal')?.classList.add('hidden');

            if ($('memberRosterModal') && !$('memberRosterModal').classList.contains('hidden')) {
                window.renderMemberRosterListsOnly();
                window.updateRosterHeaderButtonsUI();
            }
            if ($('scheduleManageModal')?.classList.contains('flex')) {
                window.renderScheduleManager();
            }

            window.showToast(`✅ 已成功為 ${updatedCount} 位清潔同仁代入【${targetDate}】特定排程！`);
        };


        window.openMemberRosterModal = () => {
            const eff = window.getEffectiveTabVisibilityForCurrentUser ? window.getEffectiveTabVisibilityForCurrentUser() : null;
            if (!window.isAdminUnlocked?.() && (!eff || eff.map !== true)) {
                window.showToast('🔒 此功能未開放權限', true);
                return;
            }
            if (!window.canCurrentUserViewCsMap?.() && window.currentMapRole !== 'clean') {
                window.toggleMapRoleMode?.('clean', true);
            }
            const scrollArea = document.getElementById('scheduleGridScrollArea');
            if (scrollArea) {
                window._lastSchedScrollTop = scrollArea.scrollTop;
            }

            let modal = $('memberRosterModal');
            if (!modal) {
                modal = document.createElement('div');
                modal.id = 'memberRosterModal';
                modal.className = 'fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[280] hidden flex-col items-center justify-center p-1 sm:p-4';
                document.body.appendChild(modal);
            }
            modal.onclick = null;
            window.renderMemberRosterModal();
            modal.classList.remove('hidden');
            modal.classList.add('flex');
        };

        window.closeMemberRosterModal = () => {
            const modal = $('memberRosterModal');
            if (modal) {
                modal.classList.add('hidden');
                modal.classList.remove('flex');
            }

            if ($('scheduleManageModal')?.classList.contains('flex')) {
                const scrollArea = document.getElementById('scheduleGridScrollArea');
                const savedScrollTop = (scrollArea && scrollArea.scrollTop > 0) 
                    ? scrollArea.scrollTop 
                    : window._lastSchedScrollTop;

                if (scrollArea) {
                    scrollArea.style.scrollBehavior = 'auto'; // 關閉平滑滾動，避免回滾動畫
                }

                window.renderScheduleManager();

                const newScrollArea = document.getElementById('scheduleGridScrollArea');
                if (newScrollArea && savedScrollTop !== undefined) {
                    newScrollArea.scrollTop = savedScrollTop; // 同步立即賦值，肉眼完全看不到跳頂
                }
            }
        };

        window._rosterSearchQuery = '';
        window._rosterSearchDebounceTimer = null;

        window.filterMemberRosterSearch = (val) => {
            window._rosterSearchQuery = (val || '').trim().toLowerCase();
            clearTimeout(window._rosterSearchDebounceTimer);
            window._rosterSearchDebounceTimer = setTimeout(() => {
                window._rosterSearchDebounceTimer = null;
                window.renderMemberRosterListsOnly();
            }, 150);
        };

        window.getCleanAttendanceStats = () => {
            const todayStr = (typeof getNowInputStrs === 'function') ? getNowInputStrs().date : new Date().toISOString().slice(0, 10);
            const allDates = new Set();
            const memberDates = new Map();
            const addDateFor = (rawName, dStr) => {
                if (!rawName || !dStr) return;
                const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(rawName) : String(rawName).trim();
                if (!canon || canon === '休') return;
                if (!memberDates.has(canon)) memberDates.set(canon, new Set());
                memberDates.get(canon).add(dStr);
            };

            const multiStore = cleanMultiDaySchedules || {};
            Object.keys(multiStore).forEach(dStr => {
                if (!/^\d{4}-\d{2}-\d{2}$/.test(dStr)) return;
                const list = Array.isArray(multiStore[dStr]) ? multiStore[dStr] : [];
                const dayNames = new Set();
                list.forEach(item => {
                    if (!item || !item.name || !item.locationId || !item.start || !item.end) return;
                    if (item.locationId === 'pt_7') return;
                    const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(item.name) : String(item.name).trim();
                    if (canon && canon !== '休') dayNames.add(canon);
                });
                if (dayNames.size > 0) {
                    allDates.add(dStr);
                    dayNames.forEach(canon => addDateFor(canon, dStr));
                }
            });

            const cutoff90 = window.isUsingRealClockForPrune?.() ? window.getCloudRetentionCutoffDateStr(CLOUD_HISTORY_KEEP_DAYS) : '';
            const cleanSet = new Set(Array.isArray(cleanMembersStore) ? cleanMembersStore : []);
            Object.entries(memberProfilesStore || {}).forEach(([rawKey, prof]) => {
                if (!prof || !Array.isArray(prof.futureSchedules) || !prof.futureSchedules.length) return;
                const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(rawKey) : rawKey;
                if (cleanSet.size > 0 && !cleanSet.has(canon)) return;
                prof.futureSchedules.forEach(sc => {
                    const dStr = sc?.date;
                    const st = String(sc?.shiftTime || '').trim();
                    if (!dStr || !/^\d{4}-\d{2}-\d{2}$/.test(dStr)) return;
                    if (cutoff90 && dStr < cutoff90) return;
                    if (dStr > todayStr && !allDates.has(dStr)) return;
                    if (!st || /^(休|OFF|放假|例假)$/i.test(st)) return;
                    allDates.add(dStr);
                    addDateFor(canon, dStr);
                });
            });

            const totalDays = allDates.size;
            const byMember = {};
            memberDates.forEach((dSet, canon) => {
                const days = dSet.size;
                byMember[canon] = {
                    days,
                    totalDays,
                    rate: totalDays > 0 ? Math.round((days / totalDays) * 100) : 0
                };
            });
            return { totalDays, byMember };
        };

        window.renderMemberRosterListsOnly = () => {
            const isClean = window.currentMapRole === 'clean';
            const roleKey = isClean ? 'clean' : 'cs';
            const isOnlyChecked = window.rosterOnlyCheckedMode?.[roleKey] !== false;
            const activeFilterList = window.getCheckedDutyList();
            const q = window._rosterSearchQuery || '';
            const cleanAttStats = isClean ? window.getCleanAttendanceStats() : { totalDays: 0, byMember: {} };
            const origOrderMap = new Map();
            teamMembers.forEach((m, idx) => origOrderMap.set(m, idx));
            const getCleanAtt = (name) => {
                const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(name) : name;
                return cleanAttStats.byMember[canon] || { days: 0, totalDays: cleanAttStats.totalDays, rate: 0 };
            };

            const maleMembers = [];
            const femaleMembers = [];
            teamMembers.forEach(m => {
                if (isOnlyChecked && !activeFilterList.includes(m)) return;
                const prof = window.getMemberProfile(m);
                const staffIdStr = (prof.id || '').trim().toLowerCase();
                if (q && !m.toLowerCase().includes(q) && !staffIdStr.includes(q)) return;

                if (prof.gender === '男') maleMembers.push(m);
                else femaleMembers.push(m);
            });

            const sortRosterMembers = (arr) => arr.sort((a, b) => {
                const resDiff = (window.getMemberProfile(b).isResident ? 1 : 0) - (window.getMemberProfile(a).isResident ? 1 : 0);
                if (resDiff !== 0) return resDiff;
                if (isClean) {
                    const attDiff = getCleanAtt(b).days - getCleanAtt(a).days;
                    if (attDiff !== 0) return attDiff;
                }
                return (origOrderMap.get(a) ?? 0) - (origOrderMap.get(b) ?? 0);
            });
            sortRosterMembers(maleMembers);
            sortRosterMembers(femaleMembers);

            const renderMemberCard = (name) => {
                const prof = window.getMemberProfile(name);
                const col = window.getMemberColorClass(name);
                const safeName = window.jsAttr(name);
                const isChecked = activeFilterList.includes(name);
                const staffIdStr = (prof.id || '').trim();
                const displayTitle = staffIdStr && staffIdStr.toUpperCase() !== name.toUpperCase()
                    ? `${window.esc(name)}-<span class="font-mono text-[10.5px] text-slate-600">${window.esc(staffIdStr)}</span>`
                    : `${window.esc(name)}`;

                const isCleanRole = window.currentMapRole === 'clean';
                const avatarHtml = isCleanRole
                    ? window.buildCleanAvatarBadgeHtml(prof, { sizeCls: 'w-7 h-7', haloInset: '-inset-[2px]' })
                    : (prof.avatar
                        ? `<img src="${window.escAttr(window.sanitizeSafeImgSrc ? window.sanitizeSafeImgSrc(prof.avatar) : prof.avatar)}" class="w-7 h-7 rounded-full object-cover border border-slate-300 shrink-0 shadow-2xs bg-[#fdfbf7]">`
                        : `<div class="w-7 h-7 rounded-full ${col.bg} ${col.border} border flex items-center justify-center shrink-0 shadow-2xs"><i data-lucide="user" class="w-3.5 h-3.5 text-slate-700"></i></div>`);

                const cardOpacityCls = isChecked
                    ? 'bg-white border-slate-200 shadow-2xs'
                    : 'bg-slate-100/70 border-slate-200 opacity-50';

                const resType = prof.residency || '本地';
                const isResident = !!prof.isResident;
                const attInfo = isCleanRole ? getCleanAtt(name) : null;
                const attBadgeCls = !attInfo ? ''
                    : attInfo.rate >= 80 ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : attInfo.rate >= 50 ? 'bg-sky-50 text-sky-700 border-sky-200'
                    : attInfo.rate > 0 ? 'bg-slate-100 text-slate-600 border-slate-200'
                    : 'bg-slate-50 text-slate-400 border-slate-200';
                const attBadgeHtml = (isCleanRole && cleanAttStats.totalDays > 0)
                    ? `<span class="px-1 py-0.5 rounded-md text-[9.5px] font-mono font-black border shrink-0 ${attBadgeCls}" title="歷史出勤：${attInfo.days}/${attInfo.totalDays} 天（${attInfo.rate}%）">${attInfo.rate}%</span>`
                    : '';
                const canEditRoster = !!window.canCurrentUserEditMembers?.();
                const isAdminUser = !!window.isAdminUnlocked?.();
                const residentBtnHtml = canEditRoster
                    ? `<button type="button" onclick="window.setMemberResident('${safeName}', null, event)" class="w-5 h-5 rounded-md flex items-center justify-center text-sm leading-none transition-all active:scale-90 shrink-0 ${isResident ? 'text-amber-500 hover:bg-amber-50' : 'text-slate-300 hover:text-amber-400 hover:bg-slate-100'}" title="${isCleanRole ? '點擊切換常駐（常駐置頂並依出勤率由高至低排序）' : '點擊切換常駐（常駐人員自動置頂）'}">${isResident ? '★' : '☆'}</button>`
                    : (isResident ? '<span class="w-5 h-5 flex items-center justify-center text-sm text-amber-500 shrink-0" title="常駐">★</span>' : '');
                const residencyBtnHtml = isCleanRole
                    ? (canEditRoster
                        ? `<button type="button" onclick="window.setMemberResidency('${safeName}', null, event)" class="px-1 py-0.5 rounded-md text-[9.5px] font-black border transition-all active:scale-95 shrink-0 ${resType === '外地' ? 'bg-amber-500 text-white border-amber-600 shadow-2xs' : 'bg-teal-50 text-teal-700 border-teal-300 hover:bg-teal-100'}" title="點擊切換：本地人 / 外地人">${resType}人</button>`
                        : `<span class="px-1 py-0.5 rounded-md text-[9.5px] font-black border shrink-0 ${resType === '外地' ? 'bg-amber-500 text-white border-amber-600' : 'bg-teal-50 text-teal-700 border-teal-300'}">${resType}人</span>`)
                    : '';

                return `
                <div class="px-1.5 py-1.5 rounded-xl border transition-all ${cardOpacityCls} flex items-center justify-between gap-1">
                    <div class="flex items-center gap-1.5 min-w-0 flex-1 ${canEditRoster ? 'cursor-pointer' : 'cursor-default'} select-none" ${canEditRoster ? `onclick="window.toggleDutyMemberActive('${safeName}', this.parentElement)" title="點擊勾選/取消當日出勤"` : ''}>
                        <input type="checkbox" ${isChecked ? 'checked' : ''} ${canEditRoster ? '' : 'disabled'} class="w-3.5 h-3.5 rounded text-emerald-600 pointer-events-none shrink-0">
                        ${avatarHtml}
                        <span class="font-black text-[11.5px] text-slate-900 ${col.bg} px-1.5 py-0.5 rounded-md border ${col.border} truncate">${displayTitle}</span>
                    </div>
                    <div class="flex items-center gap-0.5 shrink-0">
                        ${attBadgeHtml}
                        ${residentBtnHtml}
                        ${residencyBtnHtml}
                        <button type="button" onclick="window.openMemberProfilePopup('${safeName}', '人員名單設定')" class="p-1 rounded-lg bg-slate-50 hover:bg-blue-50 text-blue-600 border border-slate-200/80 active:scale-95 transition-all" title="${canEditRoster ? '修改名稱、編號、性別、頭像與優先級' : '檢視成員資料'}"><i data-lucide="${canEditRoster ? 'edit-3' : 'eye'}" class="w-3.5 h-3.5"></i></button>
                        ${isAdminUser ? `<button type="button" onclick="window.deleteMemberByName('${safeName}')" class="p-1 rounded-lg bg-slate-50 hover:bg-red-50 text-slate-400 hover:text-red-500 border border-slate-200/80 active:scale-95 transition-all" title="刪除成員（需管理員）"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>` : ''}
                    </div>
                </div>`;
            };

            const maleListEl = $('rosterMaleList');
            const femaleListEl = $('rosterFemaleList');
            if ($('rosterMaleCount'))$('rosterMaleCount').textContent = maleMembers.length;
            if ($('rosterFemaleCount'))$('rosterFemaleCount').textContent = femaleMembers.length;

            if (maleListEl) {
                const nextMaleHtml = maleMembers.length ? maleMembers.map(m => renderMemberCard(m)).join('') : '<div class="text-center py-8 text-xs font-bold text-slate-400">無相符男性成員</div>';
                if (maleListEl._renderSig !== nextMaleHtml) {
                    const prevMaleScroll = maleListEl.scrollTop;
                    maleListEl._renderSig = nextMaleHtml;
                    maleListEl.innerHTML = nextMaleHtml;
                    if (prevMaleScroll > 0) maleListEl.scrollTop = prevMaleScroll;
                    if (window.lucide) lucide.createIcons({ root: maleListEl });
                }
            }
            if (femaleListEl) {
                const nextFemaleHtml = femaleMembers.length ? femaleMembers.map(m => renderMemberCard(m)).join('') : '<div class="text-center py-8 text-xs font-bold text-slate-400">無相符女性成員</div>';
                if (femaleListEl._renderSig !== nextFemaleHtml) {
                    const prevFemaleScroll = femaleListEl.scrollTop;
                    femaleListEl._renderSig = nextFemaleHtml;
                    femaleListEl.innerHTML = nextFemaleHtml;
                    if (prevFemaleScroll > 0) femaleListEl.scrollTop = prevFemaleScroll;
                    if (window.lucide) lucide.createIcons({ root: femaleListEl });
                }
            }
        };

        window.renderMemberRosterModal = () => {
            const modal = $('memberRosterModal');
            if (!modal) return;
            const canViewCs = !!window.canCurrentUserViewCsMap?.();
            const canEditRoster = !!window.canCurrentUserEditMembers?.();
            if (!canViewCs && window.currentMapRole !== 'clean') {
                window.toggleMapRoleMode?.('clean', true);
            }
            const isClean = window.currentMapRole === 'clean';
            const isFirstOpen = !modal.firstElementChild || modal.classList.contains('hidden');

            modal.innerHTML = `
                <div class="bg-[#fdfbf7] rounded-2xl w-full max-w-[760px] h-[94dvh] sm:h-[82dvh] max-h-[96dvh] sm:max-h-[85dvh] shadow-2xl border-2 border-slate-200 flex flex-col overflow-hidden ${isFirstOpen ? 'animate-pop-in' : ''}" onclick="event.stopPropagation()">
                    <header class="px-3 sm:px-3.5 py-2 sm:py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                        <div class="flex items-center gap-1.5 min-w-0">
                            <div class="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                                <i data-lucide="users" class="w-4 h-4"></i>
                            </div>
                            <h3 class="font-black text-sm text-slate-800 flex items-center gap-1.5 flex-wrap">
                                人員名單
                                ${canViewCs ? `
                                <div class="inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                                    <button type="button" onclick="if(window.currentMapRole!=='cs'){window.toggleMapRoleMode('cs');window.renderMemberRosterModal();}" class="px-2 py-0.5 rounded-md text-[11px] font-black transition-all ${!isClean ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-500 hover:text-slate-700'}">客服</button>
                                    <button type="button" onclick="if(window.currentMapRole!=='clean'){window.toggleMapRoleMode('clean');window.renderMemberRosterModal();}" class="px-2 py-0.5 rounded-md text-[11px] font-black transition-all ${isClean ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-500 hover:text-slate-700'}">清潔</button>
                                </div>` : `<span class="text-[11px] font-black px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">清潔</span>`}
                                <span id="rosterDutySummary" class="text-[11px] font-bold px-2 py-0.2 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200"></span>
                            </h3>
                        </div>

                        <div class="flex items-center gap-1.5 flex-wrap">
                            ${canEditRoster ? `<button type="button" id="btnToggleCheckAll" onclick="window.toggleAllDutyMembers()" class="px-2.5 py-1 rounded-lg text-xs font-black active:scale-95 transition-all"></button>` : ''}
                            <button type="button" id="btnToggleFilterMode" onclick="window.toggleDutyDisplayFilterMode()" class="px-2.5 py-1 rounded-lg text-xs font-black active:scale-95 transition-all"></button>

${(isClean && canEditRoster) ? `
                            <button type="button" onclick="window.openBatchFutureScheduleModal()" class="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg text-xs font-black active:scale-95 transition-all flex items-center gap-1 shadow-2xs" title="批次貼上清潔工號、上下班時間與休息時數">
                                <i data-lucide="clipboard-paste" class="w-3.5 h-3.5 text-amber-600"></i>
                                <span>批次排程</span>
                            </button>` : ''}

                            <button type="button" onclick="window.closeMemberRosterModal()" class="p-1 text-slate-400 hover:text-slate-600 rounded-lg"><i data-lucide="x" class="w-5 h-5"></i></button>
                        </div>
                    </header>

                    <div class="px-3.5 py-2 bg-white border-b border-slate-200 shrink-0">
                        <div class="relative flex items-center w-48">
                            <i data-lucide="search" class="absolute left-3 w-4 h-4 text-slate-400"></i>
<input type="text" id="rosterSearchInput" value="${window.escAttr(window._rosterSearchQuery || '')}" oninput="window.filterMemberRosterSearch(this.value)" placeholder="搜尋姓名或編號..." class="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-8 py-1.5 text-xs font-bold text-slate-800 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none">
                            <button type="button" onclick="document.getElementById('rosterSearchInput').value=''; window.filterMemberRosterSearch('');" class="absolute right-2 text-slate-400 hover:text-slate-600 p-1">
                                <i data-lucide="x" class="w-3.5 h-3.5"></i>
                            </button>
                        </div>
                    </div>

                    <div class="flex-1 overflow-y-auto p-2.5 sm:p-3 min-h-0">
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch min-h-full">
                            <div class="bg-blue-50/40 border-2 border-blue-200/80 rounded-2xl p-2.5 flex flex-col h-full">
                                <div class="flex items-center justify-between pb-2 mb-2 border-b border-blue-200/60 shrink-0">
                                    <div class="flex items-center gap-1.5">
                                        <span class="bg-blue-600 text-white text-xs font-black px-2 py-0.5 rounded-md shadow-2xs">男</span>
                                        <span class="text-xs font-black text-blue-950">男性成員 (<span id="rosterMaleCount">0</span>人)</span>
                                    </div>
                                    ${canEditRoster ? `<button type="button" onclick="window.addTeamMemberWithGender('男')" class="px-2 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold flex items-center shadow-2xs active:scale-95"><i data-lucide="plus" class="w-3 h-3 mr-0.5"></i>新增男員</button>` : ''}
                                </div>
                                <div id="rosterMaleList" class="space-y-2 flex-1"></div>
                            </div>

                            <div class="bg-rose-50/40 border-2 border-rose-200/80 rounded-2xl p-2.5 flex flex-col h-full">
                                <div class="flex items-center justify-between pb-2 mb-2 border-b border-rose-200/60 shrink-0">
                                    <div class="flex items-center gap-1.5">
                                        <span class="bg-rose-500 text-white text-xs font-black px-2 py-0.5 rounded-md shadow-2xs">女</span>
                                        <span class="text-xs font-black text-rose-950">女性成員 (<span id="rosterFemaleCount">0</span>人)</span>
                                    </div>
                                    ${canEditRoster ? `<button type="button" onclick="window.addTeamMemberWithGender('女')" class="px-2 py-1 bg-rose-500 hover:bg-rose-600 text-white rounded-lg text-[11px] font-bold flex items-center shadow-2xs active:scale-95"><i data-lucide="plus" class="w-3 h-3 mr-0.5"></i>新增女員</button>` : ''}
                                </div>
                                <div id="rosterFemaleList" class="space-y-2 flex-1"></div>
                            </div>
                        </div>
                    </div>

                    <footer class="px-3 sm:px-4 py-2 sm:py-2.5 bg-white border-t border-slate-200 flex flex-wrap justify-between items-center gap-2 shrink-0">
                        <span class="text-[11px] font-bold text-slate-500">${canEditRoster ? '💡 點擊鉛筆圖示可設定性別、員工編號與排班優先級' : '🔒 目前為唯讀檢視模式'}</span>
                        <button type="button" onclick="window.closeMemberRosterModal()" class="px-4 sm:px-5 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-black shadow-sm active:scale-95 ml-auto">
                            完成並返回排班
                        </button>
                    </footer>
                </div>
            `;
            window.renderMemberRosterListsOnly();
            window.updateRosterHeaderButtonsUI();
            if (window.lucide) lucide.createIcons({ root: modal });
        };
