// 資料備份與還原模組（按需延遲載入：點開「資料備份與還原」才載入）
        window.openDataBackupModal = () => {
            if (!window.canCurrentUserUseSettingsMenu?.('dataBackup')) {
                window.showToast?.('🔒 此功能未開放權限', true);
                return;
            }
            document.getElementById('dataBackupModal')?.remove();
            const modalHtml = `
            <div id="dataBackupModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[10120] flex items-center justify-center p-4" onclick="if(event.target===this)this.remove()">
                <div class="bg-white rounded-2xl w-full max-w-[320px] shadow-2xl border border-slate-200 overflow-hidden animate-pop-in" onclick="event.stopPropagation()">
                    <header class="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                        <h3 class="font-black text-sm text-slate-800 flex items-center gap-1.5">
                            <i data-lucide="hard-drive" class="w-4 h-4 text-blue-600"></i>
                            <span>資料備份與還原</span>
                        </h3>
                        <button type="button" onclick="document.getElementById('dataBackupModal')?.remove()" class="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer">✕</button>
                    </header>
                    <div class="p-3.5 space-y-2.5">
                        <button type="button" onclick="document.getElementById('dataBackupModal')?.remove(); window.exportData();" class="w-full flex items-center gap-3 p-3 rounded-xl bg-blue-50 hover:bg-blue-100/80 border border-blue-200 text-left transition-colors active:scale-98 cursor-pointer">
                            <span class="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                                <i data-lucide="download" class="w-4 h-4"></i>
                            </span>
                            <div class="min-w-0">
                                <div class="text-xs font-black text-blue-900">導出資料備份</div>
                                <div class="text-[10.5px] font-bold text-blue-700/80 mt-0.5">下載完整 JSON 備份檔到本機</div>
                            </div>
                        </button>
                        <button type="button" onclick="document.getElementById('dataBackupModal')?.remove(); document.getElementById('importInput')?.click();" class="w-full flex items-center gap-3 p-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-left transition-colors active:scale-98 cursor-pointer">
                            <span class="w-9 h-9 rounded-xl bg-slate-700 text-white flex items-center justify-center shrink-0">
                                <i data-lucide="upload" class="w-4 h-4"></i>
                            </span>
                            <div class="min-w-0">
                                <div class="text-xs font-black text-slate-800">導入資料 (JSON)</div>
                                <div class="text-[10.5px] font-bold text-slate-500 mt-0.5">選擇備份檔還原系統資料</div>
                            </div>
                        </button>
                    </div>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
            if (window.safeCreateIcons) window.safeCreateIcons({ root: document.getElementById('dataBackupModal') || undefined });
            else if (window.lucide) lucide.createIcons({ root: document.getElementById('dataBackupModal') || undefined });
        };

        window.exportData = async () => {
            if (!window.isAdminUnlocked?.() && !window.canCurrentUserUseSettingsMenu?.('dataBackup')) {
                window.showToast?.('🔒 此功能未開放權限', true);
                return;
            }
            if (!window.isAdminUnlocked?.()) {
                window.showToast?.('🔒 導出完整系統備份需先通過管理員驗證', true);
                window.openAdminAuthModal?.({
                    title: '管理員驗證（導出系統備份）',
                    forcePrompt: true,
                    onSuccess: () => window.exportData()
                });
                return;
            }
            try {
                const slimProfiles = window.shrinkDataForLocalStorage('work_cache_member_profiles', memberProfilesStore);
                // 排除敏感密鑰欄位，僅備份必要營運資料
                const rawWc = getLocal('work_cache_wecom_notify_config', null);
                const safeWc = (rawWc && typeof rawWc === 'object') ? (() => {
                    const copy = { ...rawWc };
                    delete copy.workerSecret;
                    delete copy.apiSecret;
                    return copy;
                })() : null;
                const blob = new Blob([JSON.stringify({
                    version: "7.0",
                    exportDate: new Date().toISOString(),
                    dailyScheduleData,
                    taskCompletionState,
                    futureMemos,
                    galleryCategories,
                    galleryItems,
                    tabVisibilityState,
                    tabOrderList,
                    crRecords,
                    crItemTypes,
                    crStallList: typeof crStallList !== 'undefined' ? crStallList : [],
                    patrolHistoryStore,
                    patrolTempRecords,
                    hygieneRecordsStore: typeof hygieneRecordsStore !== 'undefined' ? hygieneRecordsStore : {},
                    stallList: window.stallList,
                    csMembersStore,
                    cleanMembersStore,
                    csMultiDaySchedules,
                    cleanMultiDaySchedules,
                    csWeeklyRosterStore: window.csWeeklyRosterStore || {},
                    csShiftPresets: window.csShiftPresets || [],
                    memberProfilesStore: slimProfiles,
                    activeDutyMembersFilter: window.activeDutyMembersFilter || {},
                    locPriorityMatrix: window.locPriorityMatrix || {},
                    cleanerFlowData: window.cleanerFlowData || { tasks: [], logs: {}, moves: {} },
                    procurementRecords: Array.isArray(window.procurementRecords) ? window.procurementRecords : [],
                    wecomNotifyConfig: safeWc,
                    schedLearningModel: window.schedLearningModel || null,
                    meetingReports: window.getAllLocalMeetingReports ? window.getAllLocalMeetingReports() : {}
                }, null, 2)], { type: 'application/json' });
                const blobUrl = URL.createObjectURL(blob);
                const a = document.createElement('a'); a.href = blobUrl; a.download = `工作記錄本_備份_${window.formatDateStrHK()}.json`; a.click();
                setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
                
                window.writeGalleryLog('導出系統備份', 'JSON 檔案', '完整系統數據備份匯出');
                window.showToast("導出成功！"); $('settingsDropdown')?.classList.add('hidden');
            } catch(e) { window.showToast("導出失敗", true); }
        };

        const _sanitizeJsonObject = (val, depth = 0) => {
            if (depth > 20 || val === null || typeof val !== 'object') return val;
            if (Array.isArray(val)) return val.map(v => _sanitizeJsonObject(v, depth + 1));
            const out = {};
            for (const k of Object.keys(val)) {
                if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
                out[k] = _sanitizeJsonObject(val[k], depth + 1);
            }
            return out;
        };

        window.importData = (event) => {
            const f = event.target.files[0]; if (!f) return;
            if (!window.isAdminUnlocked?.() && !window.canCurrentUserUseSettingsMenu?.('dataBackup')) {
                event.target.value = '';
                window.showToast('🔒 此功能未開放權限', true);
                return;
            }
            if (!window.isAdminUnlocked?.()) {
                event.target.value = '';
                window.showToast('🔒 導入系統備份需先通過管理員驗證', true);
                window.openAdminAuthModal?.({ title: '管理員驗證（導入系統備份）', forcePrompt: true });
                return;
            }
            if (f.size > 25 * 1024 * 1024) {
                event.target.value = '';
                window.showToast('⚠️ 備份檔案過大（上限 25MB）', true);
                return;
            }
            const reader = new FileReader();
            reader.onload = async (e) => {
                let imp = null;
                try {
                    imp = _sanitizeJsonObject(JSON.parse(e.target.result));
                    if (!imp || typeof imp !== 'object' || Array.isArray(imp) || (!imp.dailyScheduleData && !imp.galleryItems && !imp.patrolHistoryStore && !imp.crRecords && !imp.tabVisibilityState && !imp.csMultiDaySchedules && !imp.cleanMultiDaySchedules && !imp.futureMemos && !imp.procurementRecords)) {
                        throw new Error('備份檔格式不正確或不是本系統的備份');
                    }
                } catch (parseErr) {
                    window.showToast("導入失敗：檔案格式不正確", true);
                    event.target.value = '';
                    return;
                }
                event.target.value = '';
                const backupDateTxt = imp.exportDate ? String(imp.exportDate).slice(0, 10) : '未知日期';
                window.showConfirm(
                    '確認導入系統備份',
                    `即將導入【${backupDateTxt}】的備份檔案，這會覆蓋目前的本機與雲端資料，確定要繼續嗎？`,
                    async () => {
                        if (!window.isAdminUnlocked?.()) {
                            window.showToast('🔒 管理員驗證已過期，已取消導入', true);
                            return;
                        }
                        try {
                            if (Array.isArray(imp.dailyScheduleData)) dailyScheduleData = imp.dailyScheduleData;
                            if (imp.taskCompletionState && typeof imp.taskCompletionState === 'object' && !Array.isArray(imp.taskCompletionState)) taskCompletionState = imp.taskCompletionState;
                            if (Array.isArray(imp.futureMemos)) {
                                futureMemos = imp.futureMemos;
                                safeSetLocal('work_cache_future_memos', futureMemos);
                                syncConfig('future_memos', { memos: futureMemos });
                            }
                            if (Array.isArray(imp.galleryItems)) {
                                galleryItems = imp.galleryItems;
                                const withSrc = imp.galleryItems.filter(it => it && it.id && it.src);
                                if (withSrc.length > 0) window.enqueueGalleryUploads?.(withSrc);
                            }
                            if (imp.tabVisibilityState && typeof imp.tabVisibilityState === 'object' && !Array.isArray(imp.tabVisibilityState)) {
                                const cleanTabVis = { ...defaultTabVisibility };
                                Object.keys(defaultTabVisibility).forEach(k => {
                                    if (typeof imp.tabVisibilityState[k] === 'boolean') cleanTabVis[k] = imp.tabVisibilityState[k];
                                });
                                tabVisibilityState = cleanTabVis;
                            }
                            if (Array.isArray(imp.tabOrderList)) {
                                const validOrder = imp.tabOrderList.filter(k => typeof k === 'string' && !!tabMetadataMap[k]);
                                defaultTabOrder.forEach(k => { if (!validOrder.includes(k)) validOrder.push(k); });
                                tabOrderList = validOrder;
                                safeSetLocal('work_tab_order_ids', tabOrderList);
                            }
                            if (Array.isArray(imp.crRecords)) crRecords = imp.crRecords;
                            if (Array.isArray(imp.crItemTypes)) crItemTypes = imp.crItemTypes;
                            if (Array.isArray(imp.crStallList) && imp.crStallList.length) {
                                crStallList = imp.crStallList;
                                safeSetLocal('coldRoomStalls', crStallList);
                            }
                            if (imp.patrolHistoryStore && typeof imp.patrolHistoryStore === 'object') {
                                patrolHistoryStore = imp.patrolHistoryStore;
                                patrolState = patrolHistoryStore[currentPatrolDate] || {};
                                safeSetLocal('work_cache_patrol_history', patrolHistoryStore);
                                safeSetLocal('work_cache_patrol_records', patrolState);
                                Object.keys(patrolHistoryStore).forEach(dKey => {
                                    Object.keys(patrolHistoryStore[dKey] || {}).forEach(sKey => {
                                        const rec = patrolHistoryStore[dKey][sKey] || {};
                                        PATROL_TIME_SLOTS.forEach(slot => {
                                            if (rec[slot] || rec[`${slot}_locked`] || rec[`${slot}_reason`]) window.enqueuePatrolSync(dKey, sKey, slot);
                                        });
                                    });
                                });
                                window.resumePatrolUploadQueue(false);
                            }
                            if (imp.patrolTempRecords && typeof imp.patrolTempRecords === 'object') {
                                patrolTempRecords = imp.patrolTempRecords;
                                safeSetLocal('work_cache_patrol_temp_records', patrolTempRecords);
                                syncConfig('patrol_temp_records', { records: patrolTempRecords }, true);
                            }
                            if (imp.hygieneRecordsStore && typeof imp.hygieneRecordsStore === 'object' && typeof hygieneRecordsStore !== 'undefined') {
                                hygieneRecordsStore = imp.hygieneRecordsStore;
                                safeSetLocal('work_cache_hygiene_records', hygieneRecordsStore);
                                syncConfig('hygiene_records', { records: hygieneRecordsStore }, true);
                            }
                            if (Array.isArray(imp.stallList)) { window.stallList = window.normalizeStallList(imp.stallList); saveStallDatabase(true); }
                            if (Array.isArray(imp.csMembersStore)) {
                                csMembersStore = imp.csMembersStore;
                                safeSetLocal('work_cache_team_members', csMembersStore);
                                syncConfig('team_members', { members: csMembersStore });
                            }
                            if (Array.isArray(imp.cleanMembersStore)) {
                                cleanMembersStore = imp.cleanMembersStore;
                                safeSetLocal('work_cache_clean_members', cleanMembersStore);
                                syncConfig('clean_team_members', { members: cleanMembersStore });
                            }
                            teamMembers = window.currentMapRole === 'clean' ? [...cleanMembersStore] : [...csMembersStore];
                            const todayStr = getNowInputStrs().date;
                            if (imp.csMultiDaySchedules && typeof imp.csMultiDaySchedules === 'object') {
                                csMultiDaySchedules = imp.csMultiDaySchedules;
                                safeSetLocal('work_cache_cs_multiday_schedules', csMultiDaySchedules);
                                window.syncActiveTodaySchedule();
                                syncConfig('member_schedules', { schedules: csSchedulesStore, multiDay: csMultiDaySchedules, date: todayStr });
                            }
                            if (imp.cleanMultiDaySchedules && typeof imp.cleanMultiDaySchedules === 'object') {
                                cleanMultiDaySchedules = imp.cleanMultiDaySchedules;
                                safeSetLocal('work_cache_clean_multiday_schedules', cleanMultiDaySchedules);
                                window.syncActiveTodaySchedule();
                                syncConfig('clean_member_schedules', { schedules: cleanSchedulesStore, multiDay: cleanMultiDaySchedules, date: todayStr });
                            }
                            if (imp.csWeeklyRosterStore && typeof imp.csWeeklyRosterStore === 'object') {
                                window.csWeeklyRosterStore = imp.csWeeklyRosterStore;
                                if (Array.isArray(imp.csShiftPresets) && imp.csShiftPresets.length) {
                                    window.csShiftPresets = imp.csShiftPresets;
                                    safeSetLocal('work_cache_cs_shift_presets', window.csShiftPresets);
                                }
                                safeSetLocal('work_cache_cs_weekly_roster', window.csWeeklyRosterStore);
                                syncConfig('cs_weekly_roster', { roster: window.csWeeklyRosterStore, presets: window.csShiftPresets || [] });
                            }
                            if (imp.memberProfilesStore && typeof imp.memberProfilesStore === 'object') {
                                const mergedProfiles = { ...imp.memberProfilesStore };
                                Object.keys(mergedProfiles).forEach(k => {
                                    if (memberProfilesStore[k]?.avatar && !mergedProfiles[k].avatar) {
                                        mergedProfiles[k] = { ...mergedProfiles[k], avatar: memberProfilesStore[k].avatar };
                                    }
                                });
                                memberProfilesStore = mergedProfiles;
                                safeSetLocal('work_cache_member_profiles', memberProfilesStore);
                                syncConfig('member_profiles', { profiles: window.shrinkDataForLocalStorage('work_cache_member_profiles', memberProfilesStore) });
                            }
                            if (imp.activeDutyMembersFilter && typeof imp.activeDutyMembersFilter === 'object') {
                                window.activeDutyMembersFilter = imp.activeDutyMembersFilter;
                                safeSetLocal('work_cache_duty_filter', window.activeDutyMembersFilter);
                                syncConfig('duty_filter', { filter: window.activeDutyMembersFilter });
                            }
                            if (imp.locPriorityMatrix && typeof imp.locPriorityMatrix === 'object') {
                                window.locPriorityMatrix = imp.locPriorityMatrix;
                                safeSetLocal('work_cache_loc_priority', window.locPriorityMatrix);
                                syncConfig('loc_priority', { matrix: window.locPriorityMatrix });
                            }
                            if (imp.cleanerFlowData && typeof imp.cleanerFlowData === 'object' && Array.isArray(imp.cleanerFlowData.tasks)) {
                                window.cleanerFlowData = { tasks: imp.cleanerFlowData.tasks, logs: imp.cleanerFlowData.logs || {}, moves: imp.cleanerFlowData.moves || {} };
                                safeSetLocal('work_cache_cleaner_workflow', window.cleanerFlowData);
                                syncConfig('cleaner_workflow', window.cleanerFlowData);
                            }
                            if (Array.isArray(imp.procurementRecords)) {
                                window.procurementRecords = imp.procurementRecords;
                                safeSetLocal('work_cache_procurement_records', window.procurementRecords);
                                syncConfig('procurement_records', { records: window.procurementRecords, updatedAt: Date.now() });
                                if ($('procurementPage') && !$('procurementPage').classList.contains('hidden')) window.renderProcurementPage?.();
                            }
                            if (imp.wecomNotifyConfig && typeof imp.wecomNotifyConfig === 'object' && typeof window.saveWecomNotifyConfig === 'function') {
                                window.saveWecomNotifyConfig(imp.wecomNotifyConfig);
                            }
                            if (imp.schedLearningModel && typeof imp.schedLearningModel === 'object') {
                                window.schedLearningModel = imp.schedLearningModel;
                                safeSetLocal('work_cache_schedule_learning_model', window.schedLearningModel);
                                syncConfig('schedule_learning_model', { model: window.schedLearningModel });
                            }
                            if (imp.meetingReports && typeof imp.meetingReports === 'object' && !Array.isArray(imp.meetingReports)) {
                                const idx = getLocal('market_reports_index', []);
                                const cleanReports = {};
                                Object.keys(imp.meetingReports).forEach(dk => {
                                    if (/^\d{4}-\d{2}-\d{2}$/.test(dk) && imp.meetingReports[dk]?.data && typeof imp.meetingReports[dk].data === 'object') {
                                        cleanReports[dk] = imp.meetingReports[dk];
                                        safeSetLocal('market_report_' + dk, imp.meetingReports[dk]);
                                        if (!idx.includes(dk)) idx.push(dk);
                                    }
                                });
                                idx.sort((a, b) => b.localeCompare(a));
                                safeSetLocal('market_reports_index', idx);
                                if (Object.keys(cleanReports).length > 0) {
                                    syncConfig('meeting_report_data', { reports: cleanReports }, true);
                                }
                            }

                            galleryCategories = window.sanitizeGalleryCategories(Array.isArray(imp.galleryCategories) ? imp.galleryCategories : galleryCategories);
                            
                            safeSetLocal('work_cache_schedule', dailyScheduleData);
                            safeSetLocal('work_cache_task_states', taskCompletionState);
                            safeSetLocal('work_cache_gallery_categories', galleryCategories);
                            await saveGalleryItemsSafe(galleryItems);
                            safeSetLocal('work_cache_tab_visibility', tabVisibilityState);
                            safeSetLocal('coldRoomRecords', crRecords);
                            safeSetLocal('coldRoomTypes', crItemTypes);
                            syncConfig('schedule', { tasks: dailyScheduleData });
                            syncConfig('task_states', { states: taskCompletionState });
                            syncConfig('gallery_categories', { categories: galleryCategories });
                            syncConfig('tab_visibility', { visibility: tabVisibilityState, order: tabOrderList });
                            syncConfig('coldRoom', { records: crRecords, types: crItemTypes, stalls: typeof crStallList !== 'undefined' ? crStallList : [] });
                            window.applyTabVisibility();
                            window.showToast("導入成功！");
                            window.checkColdRoomOverdueAlerts();
                            window.checkMemoAlerts();
                            if (!$('closingPage')?.classList.contains('hidden')) window.searchStall();
                            if (!$('dashboardPage')?.classList.contains('hidden')) window.renderDashboard?.();
                            window.refreshMyDutyIfOpen?.();
                            $('settingsDropdown')?.classList.add('hidden');
                        } catch (err) {
                            console.error('導入系統備份失敗:', err);
                            window.showToast("導入失敗", true);
                        }
                    }
                );
            };
            reader.readAsText(f);
        };
