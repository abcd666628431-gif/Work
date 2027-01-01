// 操作日誌與設備綁定名單模組（按需延遲載入：點開「操作日誌」或「名單」才載入）
        window.openDeviceIdentityListModal = () => {
            window.openAdminAuthModal({
                title: '管理員驗證（設備用戶名單）',
                forcePrompt: true,
                onSuccess: () => {
                    window.pruneExpiredDeviceIdentities(null, true);
                    document.getElementById('deviceIdentityListModal')?.remove();

                    const wrapper = document.createElement('div');
                    wrapper.id = 'deviceIdentityListModal';
                    wrapper.className = 'fixed inset-0 bg-slate-900/70 backdrop-blur-xs z-[10080] flex items-center justify-center p-3 sm:p-4';
                    wrapper.onclick = (e) => { if (e.target === wrapper) wrapper.remove(); };
                    document.body.appendChild(wrapper);

                    window.renderDeviceIdentityListModal();
                }
            });
        };

        window.renderDeviceIdentityListModal = () => {
            const wrapper = document.getElementById('deviceIdentityListModal');
            if (!wrapper) return;
            if (!window.isAdminUnlocked?.()) {
                wrapper.remove();
                return;
            }

            const nowMs = Date.now();
            const rawMap = { ...(window._latestCloudDevicesMap || {}) };
            if (window.deviceHwKey) {
                rawMap[window.deviceHwKey] = {
                    ...(rawMap[window.deviceHwKey] || {}),
                    name: sysUserName,
                    color: sysUserColor,
                    hwKey: window.deviceHwKey,
                    lastSeenAt: nowMs,
                    updatedAt: rawMap[window.deviceHwKey]?.updatedAt || nowMs
                };
            }

const grouped = new Map();
            Object.entries(rawMap).forEach(([key, info]) => {
                if (!info || typeof info !== 'object' || !info.name) return;
                const groupKey = info.deviceId || key;
                const existing = grouped.get(groupKey);
                const infoLastSeen = Math.max(Number(info.lastSeenAt) || 0, Number(info.updatedAt) || 0);
                const existLastSeen = existing ? existing.lastSeenAt : 0;

                if (!existing || infoLastSeen >= existLastSeen) {
                    grouped.set(groupKey, {
                        groupKey,
                        keys: existing ? [...new Set([...existing.keys, key])] : [key],
                        name: info.name,
                        color: info.color || '#38bdf8',
                        hwKey: info.hwKey || key,
                        lastSeenAt: Math.max(infoLastSeen, existLastSeen)
                    });
                } else {
                    existing.keys.push(key);
                }
            });

            const list = Array.from(grouped.values()).sort((a, b) => {
                const aIsMe = (a.hwKey === window.deviceHwKey || a.keys.includes(window.clientDeviceId)) ? 1 : 0;
                const bIsMe = (b.hwKey === window.deviceHwKey || b.keys.includes(window.clientDeviceId)) ? 1 : 0;
                if (aIsMe !== bIsMe) return bIsMe - aIsMe;
                return (b.lastSeenAt || 0) - (a.lastSeenAt || 0);
            });

            const fmtLastOnline = (ts, isMe) => {
                if (isMe) return '<span class="text-emerald-600 font-black">● 剛剛在線</span>';
                if (!ts) return '<span class="text-slate-400">尚無紀錄</span>';
                const diffMins = Math.floor((nowMs - ts) / 60000);
                if (diffMins < 3) return '<span class="text-emerald-600 font-black">● 剛剛在線</span>';
                const d = new Date(ts);
                const dateStr = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                return `<span class="text-slate-500">最後上線: ${dateStr}</span>`;
            };

            const accessCfg = window.getUserAccessConfig ? window.getUserAccessConfig() : { users: {}, allowedDevices: {} };
            const allowedDevMap = accessCfg.allowedDevices || {};
            const rowsHtml = list.length ? list.map((item, idx) => {
                const isMe = (item.hwKey === window.deviceHwKey || item.keys.includes(window.clientDeviceId));
                const shortHw = String(item.hwKey).replace(/^hw_/, '').slice(0, 6);
                const safeGroupKey = window.jsAttr ? window.jsAttr(item.groupKey) : item.groupKey.replace(/'/g, "\\'");
                const allItemKeys = Array.from(new Set([item.groupKey, item.hwKey, ...(item.keys || [])].filter(Boolean)));
                const devAllowed = allItemKeys.some(k => !!allowedDevMap[k]?.allowed);
                const nameAllowed = !!accessCfg.users?.[item.name]?.canViewCsMap;
                const safeKeysJs = window.jsAttr ? window.jsAttr(allItemKeys.join(',')) : allItemKeys.join(',');
                const safeLabelJs = window.jsAttr ? window.jsAttr(item.name || '') : (item.name || '');

                const safeItemColor = /^#[0-9a-fA-F]{3,8}$/.test(String(item.color || '').trim()) ? String(item.color).trim() : '#38bdf8';

                return `
                <div class="p-2.5 rounded-xl border ${isMe ? 'bg-sky-50/90 border-sky-300' : 'bg-[#fdfbf7] border-slate-200'} flex items-center justify-between gap-2 shadow-2xs">
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-1.5 mb-1">
                            <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${safeItemColor}"></span>
                            <input id="dev-name-input-${idx}" type="text" value="${window.escAttr(item.name)}"
                                onkeydown="if(event.key==='Enter') window.saveDeviceIdentityName('${safeGroupKey}', ${idx})"
                                class="w-full max-w-[135px] px-2 py-1 text-xs font-black text-slate-800 bg-white border border-slate-300 rounded-lg focus:border-blue-500 focus:outline-none">
                            ${isMe ? '<span class="px-1.5 py-0.5 rounded bg-sky-100 text-sky-700 border border-sky-300 text-[9.5px] font-black shrink-0">本機</span>' : ''}
                        </div>
                        <div class="text-[10px] font-mono flex items-center gap-1.5 pl-4 flex-wrap">
                            ${fmtLastOnline(item.lastSeenAt, isMe)}
                            <span class="text-slate-300">|</span>
                            <span class="text-slate-400">ID:${window.esc(shortHw)}</span>
                            ${(!devAllowed && nameAllowed) ? '<span class="text-[9.5px] font-sans font-bold text-indigo-600">(已由姓名授權)</span>' : ''}
                        </div>
                    </div>

                    <div class="flex items-center gap-1 shrink-0">
                        <button type="button" onclick="window.toggleDeviceCsMapAccess('${safeKeysJs}', '${safeLabelJs}')"
                            class="px-2 py-1.5 rounded-lg text-[10.5px] font-black border active:scale-95 transition-all cursor-pointer ${devAllowed ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs' : 'bg-white text-slate-500 border-slate-300 hover:border-indigo-400 hover:text-indigo-600'}"
                            title="直接以手機／電腦硬體特徵碼授權或取消此設備的客服地圖與排班權限">
                            ${devAllowed ? '✓ 客服地圖' : '客服地圖'}
                        </button>
                        <button type="button" onclick="window.saveDeviceIdentityName('${safeGroupKey}', ${idx})"
                            class="px-2 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-300 rounded-lg text-[11px] font-black active:scale-95 transition-all">
                            儲存
                        </button>
                        ${!isMe ? `
                        <button type="button" onclick="window.deleteDeviceIdentityEntry('${safeGroupKey}')"
                            class="p-1.5 bg-white hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-slate-200 rounded-lg transition-colors" title="刪除此設備紀錄">
                            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                        </button>` : ''}
                    </div>
                </div>`;
            }).join('') : `<div class="text-center text-xs text-slate-400 py-8 font-bold">目前尚無雲端設備名單紀錄</div>`;

            wrapper.innerHTML = `
                <div class="bg-white rounded-2xl p-3.5 sm:p-4 w-full max-w-[400px] max-h-[88dvh] shadow-2xl border border-slate-200 flex flex-col animate-pop-in" onclick="event.stopPropagation()">
                    <div class="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-100 shrink-0">
                        <div class="flex items-center gap-1.5">
                            <i data-lucide="users" class="w-4 h-4 text-amber-600"></i>
                            <h3 class="font-black text-sm text-slate-800">設備用戶名單 (${list.length} 部設備)</h3>
                        </div>
                        <button type="button" onclick="document.getElementById('deviceIdentityListModal')?.remove()" class="text-slate-400 hover:text-slate-600 p-1">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </div>

                    <div class="text-[11px] text-slate-500 font-bold mb-2 shrink-0">
                        可直接修改任何手機／電腦的顯示名稱，對方重整或連線即自動套用：
                    </div>

                    <div class="flex-1 overflow-y-auto space-y-2 pr-0.5">
                        ${rowsHtml}
                    </div>

                    <div class="mt-3 pt-2.5 border-t border-slate-100 flex justify-end shrink-0">
                        <button type="button" onclick="document.getElementById('deviceIdentityListModal')?.remove()"
                            class="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-black active:scale-95">
                            關閉
                        </button>
                    </div>
                </div>`;

            if (window.lucide) lucide.createIcons({ root: wrapper });
        };

        window.resolveLogUserDisplay = (log) => {
            if (!log) return { user: '未知', color: '#38bdf8' };
            const rawUser = String(log.user || '未知').trim();
            const rawColor = log.color || '#38bdf8';
            if (rawUser === '系統自動' || log.deviceId === 'system') {
                return { user: rawUser, color: rawColor };
            }

            const devMap = window._latestCloudDevicesMap || {};
            const devId = log.deviceId || '';

            if (devId && devMap[devId] && devMap[devId].name) {
                return { user: devMap[devId].name, color: devMap[devId].color || rawColor };
            }

            let bestMatch = null;
            let bestTs = -1;
Object.entries(devMap).forEach(([k, v]) => {
                if (!v || typeof v !== 'object' || !v.name) return;
                const isSameDev = Boolean(devId) && (k === devId || v.hwKey === devId || v.deviceId === devId || v.uid === devId);
                const isOldNameMatch = !devId && Array.isArray(v.oldNames) && v.oldNames.includes(rawUser);
                if (isSameDev || isOldNameMatch) {
                    const ts = Math.max(Number(v.updatedAt) || 0, Number(v.lastSeenAt) || 0);
                    if (ts >= bestTs) {
                        bestTs = ts;
                        bestMatch = v;
                    }
                }
            });

            if (bestMatch && bestMatch.name) {
                return { user: bestMatch.name, color: bestMatch.color || rawColor };
            }
            return { user: rawUser, color: rawColor };
        };

        window.saveDeviceIdentityName = async (groupKey, idx) => {
            if (!window.isAdminUnlocked?.()) {
                window.showToast('🔒 需先通過管理員驗證才能修改設備名稱', true);
                window.openAdminAuthModal?.({ title: '管理員驗證（修改設備名稱）' });
                return;
            }
            const inputEl = document.getElementById(`dev-name-input-${idx}`);
            const newName = (inputEl?.value || '').trim().replace(/[<>]/g, '');
            if (!newName) return window.showToast('⚠️ 名稱不能為空', true);

            const nowTs = Date.now();
            const curMap = { ...(window._latestCloudDevicesMap || {}) };
            const devPatch = {};
            const relatedKeys = new Set([groupKey]);
            const oldNames = new Set();
            let matchedColor = '#38bdf8';

            const isMe = (groupKey === window.deviceHwKey || groupKey === window.clientDeviceId);
            if (isMe) {
                if (sysUserName && sysUserName !== newName && sysUserName !== '系統自動') {
                    oldNames.add(sysUserName);
                }
                if (window.deviceHwKey) relatedKeys.add(window.deviceHwKey);
                if (window.clientDeviceId) relatedKeys.add(window.clientDeviceId);
                if (window.deviceStorageQuotaTag) relatedKeys.add(window.deviceStorageQuotaTag);
                if (currentUser?.uid) relatedKeys.add(currentUser.uid);
                matchedColor = sysUserColor || matchedColor;
            }

            Object.entries(curMap).forEach(([k, v]) => {
                if (v && (v.hwKey === groupKey || k === groupKey || (isMe && relatedKeys.has(k)))) {
                    relatedKeys.add(k);
                    if (v.hwKey) relatedKeys.add(v.hwKey);
                    if (v.deviceId) relatedKeys.add(v.deviceId);
                    if (v.uid) relatedKeys.add(v.uid);
                    if (v.name && v.name !== newName && v.name !== '系統自動') {
                        oldNames.add(v.name);
                    }
                    if (Array.isArray(v.oldNames)) {
                        v.oldNames.forEach(on => { if (on && on !== newName) oldNames.add(on); });
                    }
                    matchedColor = v.color || matchedColor;
                }
            });

            const oldNamesArr = Array.from(oldNames);

            Object.entries(curMap).forEach(([k, v]) => {
                if (v && (relatedKeys.has(k) || relatedKeys.has(v.hwKey))) {
                    const mergedOld = Array.from(new Set([...(v.oldNames || []), ...oldNamesArr])).filter(n => n && n !== newName);
                    devPatch[k] = {
                        ...v,
                        name: newName,
                        color: v.color || matchedColor,
                        oldNames: mergedOld,
                        updatedAt: nowTs,
                        renamedByListAt: nowTs
                    };
                }
            });

            if (!Object.keys(devPatch).length) {
                devPatch[groupKey] = {
                    name: newName,
                    color: matchedColor,
                    hwKey: groupKey,
                    oldNames: oldNamesArr,
                    updatedAt: nowTs,
                    renamedByListAt: nowTs
                };
            }

            window._latestCloudDevicesMap = { ...curMap, ...devPatch };

            if (isMe) {
                window._lastLocalIdentitySaveTs = nowTs;
                window.persistMyIdentityEverywhere(newName, sysUserColor);
            }

            // 嚴格依裝置鍵比對日誌，不依同名舊名跨裝置誤改他人紀錄
            const logsToUpdate = (galleryLogsStore || []).filter(l => {
                if (!l || l.deviceId === 'system' || l.user === '系統自動') return false;
                return !!(l.deviceId && relatedKeys.has(l.deviceId));
            });

            logsToUpdate.forEach(l => {
                l.user = newName;
                l.color = matchedColor;
            });

            window.renderDeviceIdentityListModal();
            if (typeof window.renderGalleryLogs === 'function') window.renderGalleryLogs();
            if (typeof window.scheduleDashboardUpdate === 'function') window.scheduleDashboardUpdate();

if (db && currentUser) {
                try {
                    await setDoc(cfgDoc('device_identities'), { devices: devPatch }, { merge: true });
                } catch (e) {
                    console.error('雲端設備名稱同步失敗:', e);
                    window.showToast('⚠️ 雲端設備名單同步失敗，請檢查網路', true);
                }

                if (logsToUpdate.length > 0) {
                    try {
                        for (let i = 0; i < logsToUpdate.length; i += 450) {
                            const chunk = logsToUpdate.slice(i, i + 450);
                            const batch = writeBatch(db);
                            chunk.forEach(l => {
                                if (l.id) {
                                    const ref = doc(db, 'artifacts', appId, 'public', 'data', 'gallery_logs', l.id);
                                    batch.update(ref, { user: newName, color: matchedColor });
                                }
                            });
                            await batch.commit();
                        }
} catch (e) {
                        console.error('批次同步歷史日誌名稱失敗:', e);
                        window.showToast(`⚠️ 部分歷史日誌名稱同步失敗（共 ${logsToUpdate.length} 筆）`, true);
                    }
                }
            }

            window.showToast(isMe ? `✅ 本機與操作日誌已同步更新為「${newName}」` : `✅ 已將該設備與操作日誌同步改為「${newName}」`);
        };

        window.deleteDeviceIdentityEntry = async (groupKey) => {
            if (!window.isAdminUnlocked?.()) {
                window.showToast('🔒 需先通過管理員驗證才能移除設備紀錄', true);
                window.openAdminAuthModal?.({ title: '管理員驗證（移除設備紀錄）' });
                return;
            }
            window.showConfirm('移除設備紀錄', '確定要從名單中移除這筆設備紀錄並同步撤銷其設備授權嗎？', async () => {
                // 防止確認視窗開啟期間管理員驗證逾時（TOCTOU）
                if (!window.isAdminUnlocked?.()) {
                    window.showToast('🔒 管理員驗證已過期，請重新解鎖後再操作', true);
                    return;
                }
                const curMap = { ...(window._latestCloudDevicesMap || {}) };
                const cleanedMap = {};
                const removedKeys = new Set([groupKey]);
                const removedDocKeys = [];
                Object.entries(curMap).forEach(([k, v]) => {
                    if (!v || v.hwKey === groupKey || v.deviceId === groupKey || k === groupKey) {
                        removedKeys.add(k);
                        removedDocKeys.push(k);
                        if (v?.hwKey) removedKeys.add(v.hwKey);
                        if (v?.deviceId) removedKeys.add(v.deviceId);
                        if (v?.uid) removedKeys.add(v.uid);
                        return;
                    }
                    cleanedMap[k] = v;
                });

                const detachedId = 'removed_' + Date.now();
                (galleryLogsStore || []).forEach(l => {
                    if (l.deviceId && removedKeys.has(l.deviceId)) l.deviceId = detachedId;
                });

                window._latestCloudDevicesMap = cleanedMap;
                if (db && currentUser) {
                    try {
                        if (removedDocKeys.length > 0 && typeof deleteField === 'function') {
                            const delDevices = {};
                            removedDocKeys.forEach(dk => { delDevices[dk] = deleteField(); });
                            await setDoc(cfgDoc('device_identities'), { devices: delDevices }, { merge: true });
                        } else {
                            await setDoc(cfgDoc('device_identities'), { devices: cleanedMap });
                        }
                    } catch (e) {
                        console.error('移除雲端設備紀錄失敗:', e);
                        window.showToast('⚠️ 移除雲端設備紀錄失敗', true);
                    }
                }
                // 同步撤銷 user_access_passwords.allowedDevices 內對應的所有裝置鍵，防止舊設備保留白名單權限
                try {
                    const curSaved = getLocal('work_cache_user_access_passwords', null);
                    if (curSaved && curSaved.allowedDevices && typeof curSaved.allowedDevices === 'object') {
                        const nextAllowed = { ...curSaved.allowedDevices };
                        let revokedAny = false;
                        removedKeys.forEach(rk => {
                            if (Object.prototype.hasOwnProperty.call(nextAllowed, rk)) {
                                delete nextAllowed[rk];
                                revokedAny = true;
                            }
                        });
                        if (revokedAny) {
                            const nextAccessPayload = {
                                ...curSaved,
                                allowedDevices: nextAllowed,
                                updatedAt: Date.now()
                            };
                            safeSetLocal('work_cache_user_access_passwords', nextAccessPayload);
                            await syncConfig('user_access_passwords', nextAccessPayload, false);
                        }
                    }
                } catch (e) {
                    console.warn('撤銷設備白名單同步失敗:', e);
                }
                window.showToast('🗑️ 已移除該設備紀錄並撤銷設備授權');
                window.renderDeviceIdentityListModal();
                if (typeof window.renderGalleryLogs === 'function') window.renderGalleryLogs();
            });
        };

        window.openLogsModal = () => {
            if (!window.isAdminUnlocked?.() && !window.canCurrentUserUseSettingsMenu?.('logs')) {
                window.showToast?.('🔒 此功能未開放權限', true);
                return;
            }
            window.ensureGalleryLogsSubscribed?.();
            // 僅管理員才觸發雲端過期日誌刪除，一般用戶僅整理本機顯示
            window.saveAndPruneLogs5Days(galleryLogsStore, !!window.isAdminUnlocked?.());
            const userSpan = $('currentLogUserDisplay');
            const userBtn = userSpan?.closest('button');
            const existingListBtn = document.getElementById('btnOpenDeviceIdentityList');
            if (window.isAdminUnlocked?.()) {
                if (userBtn && userBtn.parentElement && !existingListBtn) {
                    const listBtn = document.createElement('button');
                    listBtn.id = 'btnOpenDeviceIdentityList';
                    listBtn.type = 'button';
                    listBtn.onclick = () => window.openDeviceIdentityListModal();
                    listBtn.className = 'px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg text-[11px] font-black flex items-center gap-1 shadow-2xs active:scale-95 transition-all';
                    listBtn.title = '查看與修改所有設備綁定的用戶名單';
                    listBtn.innerHTML = '<i data-lucide="users" class="w-3.5 h-3.5 text-amber-600"></i><span>名單</span>';
                    userBtn.insertAdjacentElement('afterend', listBtn);
                }
            } else if (existingListBtn) {
                existingListBtn.remove();
            }

            window.renderGalleryLogs();
            $('galleryLogsModal')?.classList.replace('hidden', 'flex');
            if (window.lucide) lucide.createIcons({ root: $('galleryLogsModal') });
        };
        window.closeLogsModal = () => $('galleryLogsModal')?.classList.replace('flex', 'hidden');

        const _hkLogTimeFmt = (typeof Intl !== 'undefined' && Intl.DateTimeFormat)
            ? new Intl.DateTimeFormat('en-GB', {
                timeZone: 'Asia/Hong_Kong', month: '2-digit', day: '2-digit',
                hour: '2-digit', minute: '2-digit', hour12: false
            })
            : null;

        window.formatLogTime = (ts) => {
            try {
                if (!_hkLogTimeFmt) throw new Error('no Intl');
                const parts = _hkLogTimeFmt.formatToParts(new Date(ts));
                const get = (t) => (parts.find(p => p.type === t) || {}).value || '';
                return `${get('month')}/${get('day')} ${get('hour')}:${get('minute')}`;
            } catch (e) {
                const d = new Date(ts);
                return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
            }
        };

        window.expandedLogDates = window.expandedLogDates || new Set();
        window.toggleLogDateSection = (dateKey, event) => {
            if (event) {
                event.preventDefault();
                event.stopPropagation();
            }
            if (window.expandedLogDates.has(dateKey)) {
                window.expandedLogDates.delete(dateKey);
            } else {
                window.expandedLogDates.add(dateKey);
            }
            window.renderGalleryLogs();
        };

window.getClearLogAction = (action) => {
            const map = {
                '取消剔檔': '取消剔檔',
                '剔檔標記': '標記剔檔',
                '清空剔檔': '清空當日巡查紀錄',
                '導出巡查報表': '匯出巡查與溫度表',

                '記錄溫度': '記錄溫度',
                '取消溫度': '取消溫度',

                '發布圖片': '發布照片',
                '修改圖片': '修改照片/改名',
                '旋轉圖片': '旋轉照片',
                '移至垃圾桶': '移除照片',
                '批次移至垃圾桶': '批次移除照片',
                '還原圖片': '還原照片',
                '還原整日': '還原整日',
                '全部還原': '還原全部照片',
                '永久清空': '永久清空垃圾桶照片',
'每日歸檔': '系統跨日歸檔',

                '導出圖片': '導出圖片',
                '導出報表': '匯出提早收工',
                '導出系統備份': '導出系統備份',

                '雪房存入': '雪房存入',
                '雪房取出': '雪房取出',
                '導出雪房表': '匯出雪房記錄'
            };
            return map[action] || action || '其他操作';
        };

window.getLogBadgeStyle = (action) => {
            const act = String(action || '').trim();
            const dangerActions = new Set(['清空剔檔', '移至垃圾桶', '批次移至垃圾桶', '永久清空', '取消剔檔', '取消溫度']);
            if (dangerActions.has(act)) {
                return 'bg-red-100 text-red-700 border-red-300 font-black';
            }
            if (act.includes('導出') || act.includes('匯出')) {
                return 'bg-amber-100 text-amber-800 border-amber-300 font-black';
            }
            if (act.includes('上傳') || act.includes('發布') || act.includes('存入')) {
                return 'bg-emerald-100 text-emerald-700 border-emerald-300 font-black';
            }
            if (act.includes('還原')) {
                return 'bg-blue-100 text-blue-700 border-blue-300 font-bold';
            }
            if (act.includes('修改') || act.includes('旋轉') || act.includes('改名')) {
                return 'bg-purple-100 text-purple-700 border-purple-300 font-bold';
            }
            if (act.includes('取出')) {
                return 'bg-orange-100 text-orange-800 border-orange-300 font-bold';
            }
            if (act.includes('溫度')) {
                return 'bg-cyan-100 text-cyan-800 border-cyan-300 font-bold';
            }
            if (act.includes('剔檔')) {
                return 'bg-teal-100 text-teal-800 border-teal-300 font-bold';
            }
            return 'bg-slate-100 text-slate-700 border-slate-300 font-bold';
        };

window.mergePatrolAndTempLogs = (items, windowMs = 30 * 60 * 1000) => {
            const patrolGroups = new Map();
            const tempGroups = new Map();
            const others = [];
            const sorted = [...(items || [])].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

            sorted.forEach(log => {
                const ts = Number(log.timestamp) || Date.now();
                const dateKey = window.formatDateStrHK ? window.formatDateStrHK(ts) : '';

                if (log.action === '剔檔標記' || log.action === '取消剔檔') {
                    const slotMatch = String(log.detail || '').match(/時段:\s*([^\s·]+)/);
                    const slotLabel = slotMatch ? slotMatch[1] : '未指定時段';
                    const key = `${dateKey}__${log.user}__patrol__${slotLabel}`;
                    if (!patrolGroups.has(key)) patrolGroups.set(key, []);
                    const list = patrolGroups.get(key);
                    const matched = list.find(agg => {
                        const newSpan = Math.max(agg.latestTs, ts) - Math.min(agg.oldestTs, ts);
                        return newSpan <= windowMs;
                    });
                    if (matched) {
                        matched.count += 1;
                        if (ts > matched.latestTs) matched.latestTs = ts;
                        if (ts < matched.oldestTs) matched.oldestTs = ts;
                        matched.timestamp = matched.latestTs;
                    } else {
                        list.push({
                            ...log,
                            action: '剔檔標記',
                            targetName: slotLabel,
                            count: 1,
                            latestTs: ts,
                            oldestTs: ts,
                            timestamp: ts
                        });
                    }
                } else if (log.action === '記錄溫度' || log.action === '取消溫度') {
                    const slotMatch = String(log.detail || '').match(/時段:\s*([^\s·]+)/);
                    const slotLabel = slotMatch ? slotMatch[1] : '未指定時段';
                    const key = `${dateKey}__${log.user}__temp__${slotLabel}`;
                    if (!tempGroups.has(key)) tempGroups.set(key, []);
                    const list = tempGroups.get(key);
                    const matched = list.find(agg => {
                        const newSpan = Math.max(agg.latestTs, ts) - Math.min(agg.oldestTs, ts);
                        return newSpan <= windowMs;
                    });
                    if (matched) {
                        matched.count += 1;
                        if (ts > matched.latestTs) matched.latestTs = ts;
                        if (ts < matched.oldestTs) matched.oldestTs = ts;
                        matched.timestamp = matched.latestTs;
                    } else {
                        list.push({
                            ...log,
                            action: '記錄溫度',
                            targetName: slotLabel,
                            count: 1,
                            latestTs: ts,
                            oldestTs: ts,
                            timestamp: ts
                        });
                    }
                } else {
                    others.push(log);
                }
            });

            const mergedPatrol = [];
            patrolGroups.forEach(list => {
                list.forEach(agg => mergedPatrol.push({ ...agg, detail: `共剔了 ${agg.count} 次` }));
            });

            const mergedTemp = [];
            tempGroups.forEach(list => {
                list.forEach(agg => mergedTemp.push({ ...agg, detail: `共記錄 ${agg.count} 次` }));
            });

            return [...mergedPatrol, ...mergedTemp, ...others].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        };

        window.renderGalleryLogs = () => {
            const container = $('galleryLogsList');
            const userTag = $('currentLogUserDisplay');
            if (userTag) {
                userTag.innerText = sysUserName;
                userTag.style.color = sysUserColor;
            }
            if (!container) return;
            if (!window.isAdminUnlocked?.() && !window.canCurrentUserUseSettingsMenu?.('logs')) {
                container.innerHTML = '';
                return;
            }
            // 同步更新名單按鈕顯示狀態（僅已解鎖管理員顯示）
            const listBtn = document.getElementById('btnOpenDeviceIdentityList');
            if (!window.isAdminUnlocked?.() && listBtn) {
                listBtn.remove();
            } else if (window.isAdminUnlocked?.() && !listBtn) {
                const userBtn = userTag?.closest('button');
                if (userBtn && userBtn.parentElement) {
                    const btn = document.createElement('button');
                    btn.id = 'btnOpenDeviceIdentityList';
                    btn.type = 'button';
                    btn.onclick = () => window.openDeviceIdentityListModal();
                    btn.className = 'px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg text-[11px] font-black flex items-center gap-1 shadow-2xs active:scale-95 transition-all';
                    btn.title = '查看與修改所有設備綁定的用戶名單';
                    btn.innerHTML = '<i data-lucide="users" class="w-3.5 h-3.5 text-amber-600"></i><span>名單</span>';
                    userBtn.insertAdjacentElement('afterend', btn);
                    if (window.lucide) lucide.createIcons({ root: btn });
                }
            }

            if (!galleryLogsStore.length) {
                container.innerHTML = `
                    <div class="flex flex-col items-center justify-center py-16 text-slate-400">
                        <i data-lucide="scroll-text" class="w-10 h-10 mb-2 opacity-30"></i>
                        <span class="text-xs font-bold tracking-widest text-center">尚無任何操作記錄</span>
                    </div>`;
                if (window.lucide) lucide.createIcons({ root: container });
                return;
            }

const sortedLogs = [...galleryLogsStore].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
            const weekNames = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
            const isAdminUser = window.isAdminUnlocked ? window.isAdminUnlocked() : false;

            const logsSig = JSON.stringify({
                isAdminUser,
                expDates: Array.from(window.expandedLogDates || []).sort(),
                expGrps: Array.from(window.expandedLogGroups || []).sort(),
                devSig: window._lastDevicesIdentSig || '',
                items: sortedLogs.map(l => `${l.id || ''}_${l.timestamp || 0}_${l.user || ''}_${l.action || ''}`)
            });
            if (window._lastLogsRenderSig === logsSig && container.children.length > 0) return;
            window._lastLogsRenderSig = logsSig;

            const dayBuckets = new Map();
sortedLogs.forEach(log => {
                const ts = log.timestamp || Date.now();
                const dateKey = window.formatDateStrHK(ts);
                const [yP, mP, dP] = dateKey.split('-').map(Number);
                const hkNoon = new Date(Date.UTC(yP, (mP || 1) - 1, dP || 1, 4, 0, 0));
                const weekDay = weekNames[hkNoon.getUTCDay()];
                if (!dayBuckets.has(dateKey)) {
                    dayBuckets.set(dateKey, { dateKey, weekDay, rawLogs: [], groups: [] });
                }
                dayBuckets.get(dateKey).rawLogs.push(log);
            });

            const TWENTY_MINS = 20 * 60 * 1000;
            const THIRTY_MINS = 30 * 60 * 1000;
            dayBuckets.forEach(bucket => {
                const resolvedLogs = bucket.rawLogs.map(log => {
                    const resolved = window.resolveLogUserDisplay ? window.resolveLogUserDisplay(log) : { user: log.user || '未知', color: log.color || '#38bdf8' };
                    return { ...log, user: resolved.user || '未知', color: resolved.color || '#38bdf8' };
                });

                const preMergedLogs = window.mergePatrolAndTempLogs(resolvedLogs, THIRTY_MINS);
                const userBuckets = new Map();

                preMergedLogs.forEach(displayLog => {
                    const uName = displayLog.user;
                    const itemLatest = displayLog.latestTs || displayLog.timestamp;
                    const itemOldest = displayLog.oldestTs || displayLog.timestamp;

                    if (!userBuckets.has(uName)) {
                        userBuckets.set(uName, []);
                    }
                    const groupsForUser = userBuckets.get(uName);
                    let matchedGrp = groupsForUser.find(g => {
                        const nearLatest = Math.abs(g.latestTs - itemLatest) <= TWENTY_MINS;
                        const nearOldest = Math.abs(g.oldestTs - itemOldest) <= TWENTY_MINS;
                        const newSpan = Math.max(g.latestTs, itemLatest) - Math.min(g.oldestTs, itemOldest);
                        return (nearLatest || nearOldest) && newSpan <= THIRTY_MINS;
                    });

                    if (matchedGrp) {
                        matchedGrp.items.push(displayLog);
                        if (itemLatest > matchedGrp.latestTs) matchedGrp.latestTs = itemLatest;
                        if (itemOldest < matchedGrp.oldestTs) matchedGrp.oldestTs = itemOldest;
                    } else {
                        groupsForUser.push({
                            user: uName,
                            color: displayLog.color || '#38bdf8',
                            latestTs: itemLatest,
                            oldestTs: itemOldest,
                            items: [displayLog]
                        });
                    }
                });

                const allGroups = [];
                let grpSeq = 0;
                userBuckets.forEach(groups => {
                    groups.forEach(g => {
                        g.id = `grp_${bucket.dateKey.replace(/[^0-9]/g, '')}_${grpSeq++}_${g.latestTs}_${g.oldestTs}`;
                        allGroups.push(g);
                    });
                });
                allGroups.sort((a, b) => b.latestTs - a.latestTs);
                bucket.groups = allGroups;
            });

const logGridCols = 'grid grid-cols-[26px_30px_54px_54px_minmax(0,1fr)] items-stretch divide-x divide-slate-200/80';

            const prevScrollTop = container.scrollTop;
            container.innerHTML = Array.from(dayBuckets.values()).map(bucket => {
                const isDayCollapsed = !window.expandedLogDates.has(bucket.dateKey);

                const groupsHtml = bucket.groups.map(group => {
                    if (group.items.length === 1) {
                        const log = group.items[0];
                        const actionBadge = window.getLogBadgeStyle(log.action);
                        const clearAction = window.getClearLogAction(log.action);
                        const [logDate, logTime] = (window.formatLogTime(log.timestamp) || '').split(' ');
                        const safeU = window.jsAttr(log.user || '未知');
                        const safeC = /^#[0-9a-fA-F]{3,8}$/.test(String(log.color || '').trim()) ? String(log.color).trim() : '#38bdf8';
                        const safeGrpId = window.jsAttr(group.id);
                        const userClickAttr = isAdminUser ? `onclick="event.stopPropagation(); window.openEditOtherUserModal('${safeU}', '${safeC}', '${safeGrpId}')" title="點擊修改或清除此用戶名稱"` : '';
                        const userCursorCls = isAdminUser ? 'cursor-pointer underline decoration-dotted hover:opacity-80' : '';

                        return `
                        <div class="${logGridCols} bg-white hover:bg-slate-50/80 transition-colors">
                            <span class="py-1 flex items-center justify-center font-mono text-[8px] font-bold text-slate-400 tracking-tighter">${logDate || ''}</span>
                            <span class="py-1 flex items-center justify-center font-mono text-[8px] font-bold text-slate-600 tracking-tighter">${logTime || ''}</span>
                            <div class="py-1 px-0.5 flex items-center justify-center min-w-0">
                                <span ${userClickAttr} class="font-black text-[9.5px] text-center truncate ${userCursorCls}" style="color: ${safeC}" title="${window.esc(log.user || '未知')}">${window.esc(log.user || '未知')}</span>
                            </div>
                            <div class="py-1 px-[2px] flex items-center justify-center min-w-0">
                                <span class="w-full font-black text-[8px] px-[1px] py-0.5 rounded border text-center truncate leading-tight ${actionBadge}" title="${window.esc(clearAction)}">${window.esc(clearAction)}</span>
                            </div>
<div class="py-1 px-1.5 min-w-0 flex items-center text-left text-[9.5px] [overflow-wrap:anywhere]" style="line-height:1.15">
                                <div class="min-w-0">
                                    <span class="font-black text-[10px] text-slate-800">${window.esc(log.targetName || '無標題')}</span>
                                    ${log.detail ? `<span class="text-slate-500 font-medium text-[9px] ml-1">${window.esc(log.detail)}</span>` : ''}
                                </div>
                            </div>
                        </div>`;
                    }

                    const isExpanded = window.expandedLogGroups.has(group.id);
                    const startFull = window.formatLogTime(group.oldestTs);
                    const endFull = window.formatLogTime(group.latestTs);
                    const startTime = startFull.split(' ')[1] || '';
                    const endTime = endFull.split(' ')[1] || '';
                    const datePrefix = endFull.split(' ')[0] || '';
                    const timeCellHtml = (startTime === endTime)
                        ? `<span>${endTime}</span>`
                        : `<span class="block leading-tight">${startTime}</span><span class="block leading-none text-[7px] text-slate-400">~${endTime}</span>`;

                    const safeGrpU = window.jsAttr(group.user || '未知');
                    const safeGrpC = /^#[0-9a-fA-F]{3,8}$/.test(String(group.color || '').trim()) ? String(group.color).trim() : '#38bdf8';
                    const safeGrpId = window.jsAttr(group.id);
                    const grpUserClickAttr = isAdminUser ? `onclick="event.stopPropagation(); window.openEditOtherUserModal('${safeGrpU}', '${safeGrpC}', '${safeGrpId}')" title="點擊修改或清除此用戶名稱"` : '';
                    const grpUserCursorCls = isAdminUser ? 'cursor-pointer underline decoration-dotted hover:opacity-80' : '';
                    const previewActions = Array.from(new Set(group.items.map(it => window.getClearLogAction(it.action)))).slice(0, 2).join('、');

const detailsHtml = group.items.map((log, idx) => {
                        const actionBadge = window.getLogBadgeStyle(log.action);
                        const clearAction = window.getClearLogAction(log.action);
                        const [, tPart] = (window.formatLogTime(log.timestamp) || '').split(' ');
                        const branchChar = idx === group.items.length - 1 ? '└' : '├';
                        return `
                        <div class="${logGridCols} bg-slate-100/90 hover:bg-blue-50/70 transition-colors">
                            <span class="py-0.5 flex items-center justify-center font-mono text-[9.5px] font-black text-blue-400 leading-none select-none">${branchChar}</span>
                            <span class="py-0.5 flex items-center justify-center font-mono text-[8.5px] font-bold text-slate-600 tracking-tighter">${tPart || ''}</span>
                            <div class="py-0.5 px-0.5 flex items-center justify-center min-w-0">
                                <span class="font-bold text-[9.5px] text-center truncate opacity-60" style="color: ${safeGrpC}">${window.esc(group.user || '未知')}</span>
                            </div>
                            <div class="py-0.5 px-[2px] flex items-center justify-center min-w-0">
                                <span class="w-full font-bold text-[8px] px-[1px] py-[1px] rounded border text-center truncate leading-none ${actionBadge}" title="${window.esc(clearAction)}">${window.esc(clearAction)}</span>
                            </div>
<div class="py-0.5 px-1.5 min-w-0 flex items-center text-left text-[9.5px] leading-[1.15]">
                                <span class="font-black text-slate-800">${window.esc(log.targetName || '無標題')}</span>
                                ${log.detail ? `<span class="text-slate-500 font-medium text-[9px] ml-1">${window.esc(log.detail)}</span>` : ''}
                            </div>
                        </div>`;
                    }).join('');

                    return `
                    <div class="${isExpanded ? 'bg-blue-50/40 border-l-[2px] border-l-blue-500' : 'bg-white'}">
                        <div onclick="window.toggleLogGroup('${safeGrpId}', event)" class="${logGridCols} cursor-pointer transition-colors select-none ${isExpanded ? 'bg-blue-100/80 hover:bg-blue-100' : 'hover:bg-slate-50 active:bg-slate-100'}">
                            <span class="py-1 flex items-center justify-center font-mono text-[8px] font-bold ${isExpanded ? 'text-blue-700' : 'text-slate-400'} tracking-tighter">${datePrefix}</span>
                            <span class="py-1 flex flex-col items-center justify-center font-mono text-[8px] font-bold ${isExpanded ? 'text-blue-900' : 'text-slate-600'} tracking-tighter">${timeCellHtml}</span>
                            <div class="py-1 px-0.5 flex items-center justify-center min-w-0">
                                <span ${grpUserClickAttr} class="font-black text-[9.5px] text-center truncate ${grpUserCursorCls}" style="color: ${safeGrpC}" title="${window.esc(group.user || '未知')}">${window.esc(group.user || '未知')}</span>
                            </div>
                            <div class="py-1 px-[2px] flex items-center justify-center min-w-0">
                                <span class="w-full text-[8px] font-black px-[1px] py-0.5 rounded border text-center truncate leading-tight ${isExpanded ? 'bg-blue-600 text-white border-blue-600 shadow-2xs' : 'bg-blue-50 text-blue-700 border-blue-200'}">合併${group.items.length}筆</span>
                            </div>
                            <div class="py-1 px-1.5 min-w-0 flex items-center justify-between gap-1">
                                <span class="text-[9.5px] font-bold ${isExpanded ? 'text-blue-900' : 'text-slate-500'} truncate min-w-0 flex-1">${window.esc(previewActions || '點擊查看明細')}</span>
                                <span class="inline-flex items-center text-[9px] font-black shrink-0 whitespace-nowrap ${isExpanded ? 'bg-blue-600 text-white px-1 py-0.5 rounded-md shadow-2xs' : 'text-blue-600'}">
                                    <span>${isExpanded ? '收合' : '展開'}</span>
                                    <i data-lucide="${isExpanded ? 'chevron-up' : 'chevron-down'}" class="w-3 h-3"></i>
                                </span>
                            </div>
                        </div>
                        ${isExpanded ? `<div class="border-t border-blue-200 divide-y divide-slate-200/90">${detailsHtml}</div>` : ''}
                    </div>`;
                }).join('');

                return `
                <div class="mb-1.5 bg-slate-100/70 p-1 rounded-xl border border-slate-200/80">
                    <button type="button" onclick="window.toggleLogDateSection('${bucket.dateKey}', event)" class="w-full flex items-center justify-between px-1 py-0.5 text-left select-none hover:bg-slate-200/50 rounded-lg transition-colors">
                        <div class="text-[11px] font-black text-blue-700 flex items-center space-x-1">
                            <i data-lucide="calendar" class="w-3.5 h-3.5 text-blue-600"></i>
                            <span>${bucket.dateKey} (${bucket.weekDay})</span>
                            <span class="text-[9.5px] font-bold text-slate-500 bg-white px-1.5 py-0.2 rounded-full border border-slate-200/80">${bucket.rawLogs.length} 筆</span>
                        </div>
                        <div class="flex items-center space-x-0.5 text-[10px] font-bold text-slate-500">
                            <span>${isDayCollapsed ? '展開' : '收合'}</span>
                            <i data-lucide="${isDayCollapsed ? 'chevron-down' : 'chevron-up'}" class="w-3.5 h-3.5"></i>
                        </div>
                    </button>
                    ${!isDayCollapsed ? `
                    <div class="mt-1 rounded-lg border border-slate-200/90 bg-white overflow-hidden shadow-2xs w-full">
                        <div class="${logGridCols} text-[8.5px] font-black text-slate-500 bg-slate-100 border-b border-slate-200 select-none">
                            <span class="py-1 flex items-center justify-center">日期</span>
                            <span class="py-1 flex items-center justify-center">時間</span>
                            <span class="py-1 flex items-center justify-center">人名</span>
                            <span class="py-1 flex items-center justify-center">操作</span>
                            <span class="py-1 px-1.5 flex items-center text-left">操作內容</span>
                        </div>
                        <div class="divide-y divide-slate-200/70">${groupsHtml}</div>
                    </div>` : ''}
                </div>`;
            }).join('');

            if (window.lucide) lucide.createIcons({ root: container });
            if (prevScrollTop > 0) container.scrollTop = prevScrollTop;
        };
