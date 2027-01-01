        const DEFAULT_CR_STALL_IDS = ['R-067', 'R-013', 'R-014', 'R-073', 'R-006'];
        const getDefaultCrStalls = () => DEFAULT_CR_STALL_IDS.map(id => ({ id, name: window.getStallOwnerName(id) || '' }));
        const DEFAULT_CR_STALLS = getDefaultCrStalls();
        var crStallList = (Array.isArray(window.crStallList) && window.crStallList.length) ? window.crStallList : getLocal('coldRoomStalls', DEFAULT_CR_STALLS);
        if (!Array.isArray(crStallList) || !crStallList.length) crStallList = getDefaultCrStalls();
        window.getCrStallList = () => {
            const base = (Array.isArray(crStallList) && crStallList.length) ? crStallList : getDefaultCrStalls();
            return base.map(s => ({ id: s.id, name: window.getStallOwnerName(s.id) || s.name || '' }));
        };
        var crRecords = (Array.isArray(window.crRecords) && window.crRecords.length) ? window.crRecords : getLocal('coldRoomRecords', []);
        var crItemTypes = (Array.isArray(window.crItemTypes) && window.crItemTypes.length) ? window.crItemTypes : ['海鮮', '肉類', '蔬果', '包裝冰', '其他'];
        var crCurrentSelectedType = '';
        var crCurrentTab = window.crCurrentTab || 'active';
        const CR_TIME_LIMIT_MS = 24 * 60 * 60 * 1000;
        window.isCrItemUnlimited = (typeStr) => {
            const t = String(typeStr || '');
            return t.includes('冰') && !t.includes('魚');
        };

        // Fail-Closed 雪房權限守衛
        const _canAccessColdRoom = () => {
            if (window.isAdminUnlocked?.()) return true;
            const eff = typeof window.getEffectiveTabVisibilityForCurrentUser === 'function'
                ? window.getEffectiveTabVisibilityForCurrentUser()
                : null;
            return !!(eff && eff.coldRoom === true);
        };

        const _requireColdRoomAccess = (silent = false) => {
            if (_canAccessColdRoom()) return true;
            if (!silent) window.showToast?.('🔒 此功能未開放權限', true);
            return false;
        };

window.crSaveData = () => {
            if (!_canAccessColdRoom()) return false;
            safeSetLocal('coldRoomRecords', crRecords);
            safeSetLocal('coldRoomTypes', crItemTypes);
            safeSetLocal('coldRoomStalls', crStallList);
            syncConfig('coldRoom', { records: crRecords, types: crItemTypes, stalls: crStallList }, true);
            window.scheduleDashboardUpdate?.();
            return true;
        };

        window.crRenderTenantSelect = (selectedVal = '') => {
            const sel = $('crInputTenant');
            if (!sel) return;
            const cur = selectedVal || sel.value || 'R-067';
            const list = window.getCrStallList();
            sel.innerHTML = list.map(s =>
                `<option value="${window.escAttr(s.id)}">${window.esc(s.id)}${s.name ? ' ' + window.esc(s.name) : ''}</option>`
            ).join('');
            if (list.some(s => s.id === cur)) sel.value = cur;
        };

        window.crAddNewTenant = () => {
            if (!_requireColdRoomAccess()) return;
            if (!window.isAdminUnlocked?.() && !window.canCurrentUserEditMembers?.()) {
                return window.showToast?.('🔒 新增雪房租戶僅限主管或管理員操作', true);
            }
            const inp = $('crInputNewTenant');
            const raw = (inp?.value || '').trim().toUpperCase();
            if (!raw) return window.showToast('請輸入要新增的檔號（例：R-020）', true);

            const matchedStall = window.getPatrolStalls().find(s =>
                s.id.toUpperCase() === raw || s.id.toUpperCase().replace(/^R-0*/, '') === raw.replace(/^0*/, '')
            );
            const finalId = matchedStall ? matchedStall.id : raw;
            const finalName = matchedStall ? (matchedStall.name || '') : '';

            if (!crStallList.some(s => s.id.toUpperCase() === finalId.toUpperCase())) {
                crStallList.push({ id: finalId, name: finalName });
                window.crSaveData();
            }
            if (inp) inp.value = '';
            window.crRenderTenantSelect(finalId);
            if (!$('coldRoomPage')?.classList.contains('hidden')) window.crRenderList();
            window.showToast(`✅ 已新增檔號「${finalId}${finalName ? ' ' + finalName : ''}」`);
        };

window.crSwitchTab = (tab) => {
            crCurrentTab = tab;
            const actCls = "flex-1 py-1.5 px-0.5 text-xs rounded bg-white text-blue-600 shadow-sm border border-[#d6d0c4] font-bold transition-all tracking-widest text-center";
            const inactCls = "flex-1 py-1.5 px-0.5 text-xs text-slate-500 hover:text-slate-700 transition-all tracking-widest text-center font-medium";
            $('crTabActive').className = tab === 'active' ? actCls : inactCls;
            $('crTabHistory').className = tab === 'history' ? actCls : inactCls;
            $('crActiveControls').classList.toggle('hidden', tab !== 'active');
            window.crRenderList();
        };

        window.crRenderTypesInModal = () => {
            const c = $('crTypeContainer'); if (!c) return;
            
            if (!Array.isArray(crItemTypes) || crItemTypes.length === 0) {
                crItemTypes = ['魚', '散冰', '魚+冰', '包裝冰'];
                try { safeSetLocal('coldRoomTypes', crItemTypes); } catch (e) {}
            }

            c.innerHTML = crItemTypes.map((t, i) => `
                <div data-cr-type="${window.escAttr(t)}" class="relative inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${crCurrentSelectedType === t ? 'bg-blue-100 border-blue-400 text-blue-700 shadow-sm' : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'}" onclick="window.crSelectType('${window.jsAttr(t)}')">
                    ${window.esc(t)}
                    <button onclick="event.stopPropagation(); window.crDeleteType(${i})" class="ml-1 -mr-0.5 text-slate-400 hover:text-red-500 p-0.5 rounded-full hover:bg-red-50 transition-colors">
                        <i data-lucide="x" class="w-2.5 h-2.5 pointer-events-none"></i>
                    </button>
                </div>
            `).join('');
            
            lucide.createIcons({ root: c });
        };

window.crSelectType = (t) => {
            crCurrentSelectedType = (crCurrentSelectedType === t) ? '' : t;
            const c = $('crTypeContainer');
            const chips = c ? c.querySelectorAll('[data-cr-type]') : null;
            if (chips && chips.length) {
                chips.forEach(el => {
                    const isSel = el.getAttribute('data-cr-type') === crCurrentSelectedType;
                    el.className = `relative inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${isSel ? 'bg-blue-100 border-blue-400 text-blue-700 shadow-sm' : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'}`;
                });
            } else {
                window.crRenderTypesInModal();
            }
        };
        window.crAddNewType = () => {
            if (!_requireColdRoomAccess()) return;
            if (!window.isAdminUnlocked?.() && !window.canCurrentUserEditMembers?.()) {
                return window.showToast?.('🔒 新增貨物類型僅限主管或管理員操作', true);
            }
            const inp = $('crInputNewType'), val = inp.value.trim();
            if (!val || crItemTypes.includes(val)) return window.showToast('類型已存在或為空', true);
            crItemTypes.push(val);
            let delList = getLocal('coldRoomDeletedTypes', []);
            delList = delList.filter(x => x !== val);
            safeSetLocal('coldRoomDeletedTypes', delList);
            window.crSaveData(); inp.value = ''; crCurrentSelectedType = val; window.crRenderTypesInModal();
            window.showToast(`✅ 已新增貨物類型「${val}」`);
        };
        window.crDeleteType = (i) => {
            if (!_requireColdRoomAccess()) return;
            if (!window.isAdminUnlocked?.() && !window.canCurrentUserEditMembers?.()) {
                return window.showToast?.('🔒 刪除貨物類型僅限主管或管理員操作', true);
            }
            const targetType = crItemTypes[i];
            if (!targetType) return;
            window.showConfirm('刪除貨物類型 (1/2)', `確定要刪除「${targetType}」這個貨物類型選項嗎？`, () => {
                setTimeout(() => {
                    window.showConfirm('最終確認刪除 (2/2)', `再次確認：刪除「${targetType}」後將從選單移除，確定執行嗎？`, () => {
                        if (crCurrentSelectedType === targetType) crCurrentSelectedType = '';
                        crItemTypes.splice(i, 1);
                        let delList = getLocal('coldRoomDeletedTypes', []);
                        if (!delList.includes(targetType)) delList.push(targetType);
                        safeSetLocal('coldRoomDeletedTypes', delList);
                        window.crSaveData();
                        window.crRenderTypesInModal();
                        window.showToast(`🗑️ 已刪除貨物類型「${targetType}」`);
                    });
                }, 120);
            });
        };

        window.openCrKeypadModal = () => {
            const curVal = $('crInputQuantity')?.value || '';
            window.openSharedKeypadModal({
                mode: 'coldRoom',
                title: '輸入存放數量',
                unit: '箱',
                value: curVal,
                altKey: '00',
                altLabel: '00',
                altCls: 'h-[42px] rounded-xl font-mono border border-slate-200 bg-slate-50 text-slate-800 text-base font-black active:bg-blue-100 active:scale-95 cursor-pointer'
            });
        };

        window.closeCrKeypadModal = () => {
            const modal = $('tempKeypadModal');
            if (modal) {
                modal.classList.add('hidden');
                modal.classList.remove('flex');
            }
        };

        window.onCrKeypadPress = (key) => {
            let val = $('crInputQuantity').value || '';
            if (key === 'CLEAR') val = '';
            else if (key === 'BACK') val = val.slice(0, -1);
            else if (val.length < 6) val += String(key);

            $('crInputQuantity').value = val;
            const display = $('tempKeypadCurrentDisplay');
            if (display) display.innerText = val || '---';
            const cardDisplay = $('crInputQuantityDisplay');
            if (cardDisplay) cardDisplay.innerText = val || '---';
        };

window.crOpenAddModal = (presetTenant = 'R-067') => {
            const initTenant = (typeof presetTenant === 'string' && presetTenant) ? presetTenant : 'R-067';
            window.crRenderTenantSelect(initTenant);
            if ($('crInputNewTenant')) $('crInputNewTenant').value = '';
            if ($('crInputNewType')) $('crInputNewType').value = '';
            if ($('crInputQuantity')) $('crInputQuantity').value = '';
            if ($('crInputQuantityDisplay')) $('crInputQuantityDisplay').innerText = '---';

            crCurrentSelectedType = '';
            window.crRenderTypesInModal();
            const { date, time } = getNowInputStrs();
            if ($('crInputDate')) $('crInputDate').value = date;
            if ($('crInputTime')) $('crInputTime').value = time;

            const staff = $('crInputStaff');
            if (staff) {
                const csList = window.getCsStaffList(false);
                staff.innerHTML = '<option value="">請選擇經手客服人員...</option>' + csList.map(m => `<option value="${window.escAttr(m)}">${window.esc(m)}</option>`).join('');
                staff.value = '';
                staff.classList.remove('hidden');
            }
            const addModal = $('crAddModal');
            if (addModal) {
                addModal.classList.replace('hidden', 'flex');
            }
        };
        window.crCloseAddModal = () => {
            $('crAddModal')?.classList.replace('flex', 'hidden');
        };

        window.crSubmitAddRecord = () => {
            if (!_requireColdRoomAccess()) return;
            const tenant = $('crInputTenant').value.trim();
            const qty = Number($('crInputQuantity').value);
            const staff = ($('crInputStaff')?.value || '').trim();
            const dStr = $('crInputDate').value, tStr = $('crInputTime').value;
            if (!tenant || !Number.isInteger(qty) || qty <= 0) return window.showToast('請填寫完整資訊與有效數量（必須是整數）', true);
            if (!staff) return window.showToast('⚠️ 請選擇存入貨物的經手客服人員！', true);
            const itemType = crCurrentSelectedType || '未指定';
            crRecords.unshift({
                id: 'cr_' + window.getNowMs(), tenant, type: itemType, staff: staff,
                depositQuantity: qty, remainingQuantity: qty,
                depositTime: (dStr && tStr) ? window.hkDateTimeToMs(dStr, tStr) : window.getNowMs(),
                withdrawHistory: [], status: 'active'
            });
            window.crSaveData(); window.crCloseAddModal(); window.crRenderList(); window.showToast(`✅ 已存入 ${qty} 箱 (經手: ${staff})`);
            window.writeGalleryLog('雪房存入', tenant, `類型: ${itemType} · 數量: ${qty}箱 · 經手: ${staff}`);
            window.checkColdRoomOverdueAlerts();
        };

window.crOpenEditModal = (id) => {
            if (!_requireColdRoomAccess()) return;
            const r = crRecords.find(x => x.id === id); if (!r) return;
            const { date, time } = getNowInputStrs(r.depositTime);
            const csList = csMembersStore.length ? csMembersStore : teamMembers;
            const cardFrameCls = 'bg-white rounded-2xl p-4 w-full max-w-[320px] max-h-[90dvh] overflow-y-auto shadow-2xl relative scrollbar-hide';
            const staffFieldHtml = `<select id="crEditStaff" class="w-full border border-slate-300 rounded-lg p-2 text-xs focus:border-blue-500 focus:outline-none font-bold text-slate-700 bg-slate-50 text-center"><option value="">未指定</option>${csList.map(m => `<option value="${window.esc(m)}" ${r.staff === m ? 'selected' : ''}>${window.esc(m)}</option>`).join('')}</select>`;
            const saveBtnCls = 'px-3 py-1.5 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-xs font-bold shadow-sm';
            const tenantList = Array.from(new Set([...(r.tenant ? [r.tenant] : []), ...crStallList.map(s => s.id)]));
            const typeOptions = Array.from(new Set([...(r.type ? [r.type] : []), ...crItemTypes]));
            const modalHtml = `
            <div id="crEditModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[260] flex flex-col items-center justify-center p-4" onclick="if(event.target === this) this.remove()">
                <div class="${cardFrameCls}" onclick="event.stopPropagation()">
                    <h3 class="font-bold text-base mb-3 text-slate-800 flex items-center border-b pb-2"><i data-lucide="edit-3" class="w-4 h-4 mr-2 text-blue-500"></i> 修改存放紀錄</h3>
                    <div class="space-y-3">
                        <div>
                            <label class="text-[10px] font-bold text-slate-500 block mb-1">檔主編號 / 名稱</label>
                            <select id="crEditTenant" class="w-full border border-slate-300 rounded-lg p-2 text-xs focus:border-blue-500 focus:outline-none font-bold text-slate-700 bg-slate-50 text-center">
                                ${tenantList.map(t => `<option value="${window.escAttr(t)}" ${r.tenant === t ? 'selected' : ''}>${window.esc(t)}</option>`).join('')}
                            </select>
                        </div>
                        <div class="flex gap-2">
                            <div class="flex-1"><label class="text-[10px] font-bold text-slate-500 block mb-1">存入日期</label><input type="date" id="crEditDate" value="${date}" class="w-full border border-slate-300 rounded-lg p-1.5 text-xs text-center"></div>
                            <div class="flex-1"><label class="text-[10px] font-bold text-slate-500 block mb-1">時間</label><input type="time" id="crEditTime" value="${time}" class="w-full border border-slate-300 rounded-lg p-1.5 text-xs text-center"></div>
                        </div>
                        <div>
                            <label class="text-[10px] font-bold text-slate-500 block mb-1">經手客服人員</label>
                            ${staffFieldHtml}
                        </div>
                        <div class="flex gap-2">
                            <div class="flex-1">
                                <label class="text-[10px] font-bold text-slate-500 block mb-1">貨物類型</label>
                                <select id="crEditType" class="w-full border border-slate-300 rounded-lg p-2 text-xs font-bold text-slate-700 bg-slate-50 text-center">
                                    ${typeOptions.map(t => `<option value="${window.escAttr(t)}" ${r.type === t ? 'selected' : ''}>${window.esc(t)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="w-24">
                                <label class="text-[10px] font-bold text-slate-500 block mb-1">剩餘箱數</label>
                                <input type="number" id="crEditRemain" min="0" value="${r.remainingQuantity}" class="w-full border border-slate-300 rounded-lg p-2 text-xs font-mono font-bold text-slate-700 text-center bg-white">
                            </div>
                        </div>
                    </div>
                    <div class="mt-4 pt-3 border-t border-slate-100 flex justify-between items-center">
                        <button type="button" onclick="window.crDeleteRecord('${window.jsAttr(r.id)}', event, () => document.getElementById('crEditModal')?.remove());" class="text-red-500 bg-red-50 hover:bg-red-100 px-2.5 py-1.5 rounded-lg text-xs font-bold">刪除</button>
                        <div class="flex space-x-2">
                            <button type="button" onclick="document.getElementById('crEditModal')?.remove()" class="px-3 py-1.5 bg-slate-100 text-slate-600 rounded-lg text-xs font-bold">取消</button>
                            <button type="button" onclick="window.crSaveEditRecord('${window.jsAttr(r.id)}')" class="${saveBtnCls}">儲存</button>
                        </div>
                    </div>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
            if (window.lucide) lucide.createIcons({ root: document.getElementById('crEditModal') || undefined });
        };

        window.crPopulateWithdrawStaffSelect = () => {
            const staffSel = $('crInputWithdrawStaff');
            if (!staffSel) return;
            const csList = window.getCsStaffList(false);
            staffSel.innerHTML = '<option value="">請選擇經手客服人員...</option>' + csList.map(m => `<option value="${window.escAttr(m)}">${window.esc(m)}</option>`).join('');
            staffSel.value = '';
            staffSel.classList.remove('hidden');
        };

        window.crOpenWithdrawModal = (id) => {
            const r = crRecords.find(x => x.id === id);
            if (!r) return;
            $('crCurrentActionId').value = id;
            $('crWithdrawTenantDisplay').textContent = r.tenant;
            $('crWithdrawRemainDisplay').textContent = r.remainingQuantity;
            $('crInputWithdrawQty').value = r.remainingQuantity;
            const { date, time } = getNowInputStrs();
            $('crInputWithdrawDate').value = date;
            $('crInputWithdrawTime').value = time;
            window.crPopulateWithdrawStaffSelect();
            $('crWithdrawModal')?.classList.replace('hidden', 'flex');
        };

        window.crCloseWithdrawModal = () => {
            $('crWithdrawModal')?.classList.replace('flex', 'hidden');
        };

        window.crExpandedStalls = window.crExpandedStalls || new Set(); 
        window.crExpandedIceStalls = window.crExpandedIceStalls || new Set();

        window.crToggleStallExpand = (stallId) => {
            const willOpen = !window.crExpandedStalls.has(stallId);
            if (willOpen) window.crExpandedStalls.add(stallId);
            else window.crExpandedStalls.delete(stallId);
            const cardEl = document.querySelector(`[data-cr-stall-card="${CSS.escape(String(stallId))}"]`);
            const bodyEl = cardEl ? cardEl.querySelector('[data-cr-stall-body]') : null;
            if (cardEl && bodyEl) {
                bodyEl.classList.toggle('hidden', !willOpen);
                const chev = cardEl.querySelector('[data-cr-stall-chev]');
                if (chev) {
                    chev.classList.toggle('rotate-180', willOpen);
                    chev.classList.toggle('text-blue-600', willOpen);
                }
                const grid = $('crRecordsContainer');
                if (grid) grid._renderSig = '';
                return;
            }
            window.crRenderList();
        };

        window.crToggleExpandAll = () => {
            const fixed = window.getCrStallList().map(s => s.id);
            const keys = new Set(fixed.flatMap(id => [id, 'HIST_' + id]));
            keys.add('OTHER');
            keys.add('HIST_OTHER');
            (crRecords || []).forEach(r => {
                const t = String(r.tenant || '').toUpperCase();
                const hit = fixed.find(id => t.includes(id.toUpperCase()));
                if (hit) { keys.add(hit); keys.add('HIST_' + hit); }
            });
            if (window.crExpandedStalls.size > 0) {
                window.crExpandedStalls.clear();
            } else {
                keys.forEach(k => window.crExpandedStalls.add(k));
            }
            window.crRenderList();
        };

        window.crToggleIceDetail = (stallId, e) => {
            if (e) e.stopPropagation();
            if (window.crExpandedIceStalls.has(stallId)) window.crExpandedIceStalls.delete(stallId);
            else window.crExpandedIceStalls.add(stallId);
            window.crRenderList();
        };

window.crOpenMergedIceWithdrawModal = (stallId, e) => {
            if (e) e.stopPropagation();
const iceBatches = crRecords.filter(r => r.status === 'active' && window.isCrItemUnlimited(r.type) && (r.tenant || '').toUpperCase().includes(stallId.toUpperCase()));
            if (!iceBatches.length) return;
            const totalRemain = iceBatches.reduce((sum, r) => sum + (r.remainingQuantity || 0), 0);

            $('crCurrentActionId').value = `MERGED_ICE_${stallId}`;
            $('crWithdrawTenantDisplay').textContent = `${stallId} (包裝冰合併)`;
            $('crWithdrawRemainDisplay').textContent = totalRemain;
            $('crInputWithdrawQty').value = totalRemain;
const { date, time } = getNowInputStrs();
            $('crInputWithdrawDate').value = date;
            $('crInputWithdrawTime').value = time;
            window.crPopulateWithdrawStaffSelect();
            $('crWithdrawModal')?.classList.replace('hidden', 'flex');
        };

        window.crSubmitWithdraw = () => {
            if (!_requireColdRoomAccess()) return;
            const id = $('crCurrentActionId').value;
            const qty = Number($('crInputWithdrawQty').value);
            const withdrawStaff = ($('crInputWithdrawStaff')?.value || '').trim();
            const dStr = $('crInputWithdrawDate')?.value, tStr = $('crInputWithdrawTime')?.value;
            const withdrawTime = (dStr && tStr) ? window.hkDateTimeToMs(dStr, tStr) : window.getNowMs();

            if (!withdrawStaff) return window.showToast('⚠️ 請選擇取出貨物的經手客服人員！', true);

            if (id && id.startsWith('MERGED_ICE_')) {
                const stallId = id.replace('MERGED_ICE_', '');
const iceBatches = crRecords
                    .filter(r => r.status === 'active' && window.isCrItemUnlimited(r.type) && (r.tenant || '').toUpperCase().includes(stallId.toUpperCase()))
                    .sort((a, b) => a.depositTime - b.depositTime);
                const totalRemain = iceBatches.reduce((sum, r) => sum + (r.remainingQuantity || 0), 0);

            if (!Number.isInteger(qty) || qty <= 0 || qty > totalRemain) return window.showToast('數量錯誤（必須是整數）', true);

                let remainToDeduct = qty;
                for (const batch of iceBatches) {
                    if (remainToDeduct <= 0) break;
                    const deduct = Math.min(batch.remainingQuantity, remainToDeduct);
                    batch.remainingQuantity -= deduct;
                    remainToDeduct -= deduct;
                    batch.withdrawHistory = batch.withdrawHistory || [];
                    batch.withdrawHistory.push({ time: withdrawTime, qty: deduct, staff: withdrawStaff });
                    batch.lastWithdrawStaff = withdrawStaff;
                    if (batch.remainingQuantity === 0) batch.status = 'history';
                }
                window.crSaveData();

                const finalRemain = totalRemain - qty;
                window.writeGalleryLog('雪房取出', stallId, `取出: ${qty}箱包裝冰 · 經手: ${withdrawStaff} · 剩餘: ${finalRemain}箱`);

                window.crCloseWithdrawModal();
                window.crRenderList();
                window.showToast(`✅ 已從 ${stallId} 取出 ${qty} 箱包裝冰 (經手: ${withdrawStaff})`);
                return;
            }

            const r = crRecords.find(x => x.id === id);
            if (!r || !Number.isInteger(qty) || qty <= 0 || qty > r.remainingQuantity) return window.showToast('數量錯誤（必須是整數）', true);
            r.remainingQuantity -= qty;
            r.withdrawHistory = r.withdrawHistory || [];
            r.withdrawHistory.push({ time: withdrawTime, qty, staff: withdrawStaff });
            r.lastWithdrawStaff = withdrawStaff;
            if (r.remainingQuantity === 0) r.status = 'history';
            window.crSaveData();

            window.writeGalleryLog('雪房取出', r.tenant, `取出: ${qty}箱 · 經手: ${withdrawStaff} · 剩餘: ${r.remainingQuantity}箱`);

            window.crCloseWithdrawModal();
            window.crRenderList();
            window.showToast(`✅ 已取出 ${qty} 箱 (經手: ${withdrawStaff})`);
        };

window.crDeleteRecord = (id, e, onConfirmed = null) => {
            if (e) e.stopPropagation();
            if (!_requireColdRoomAccess()) return;
            if (!window.isAdminUnlocked?.()) {
                if (typeof window.openAdminAuthModal === 'function') {
                    window.openAdminAuthModal({
                        title: '管理員驗證（刪除雪房紀錄）',
                        forcePrompt: true,
                        onSuccess: () => window.crDeleteRecord(id, null, onConfirmed)
                    });
                } else {
                    window.showToast?.('🔒 刪除雪房紀錄僅限管理員操作', true);
                }
                return;
            }
            const targetRec = crRecords.find(r => r.id === id);
            window.showConfirm('刪除紀錄', '確定要刪除這筆雪房紀錄嗎？', () => {
                crRecords = crRecords.filter(r => r.id !== id);
                window.crSaveData();
                window.writeGalleryLog?.('刪除雪房紀錄', targetRec ? `${targetRec.tenant} (${targetRec.type || ''})` : String(id));
                onConfirmed?.();
                window.crRenderList();
                window.showToast('已刪除');
            });
        };

        window.crSaveEditRecord = (id) => {
            if (!_requireColdRoomAccess()) return;
            const r = crRecords.find(x => x.id === id); if (!r) return;
            const tenant = $('crEditTenant').value.trim();
            const dStr = $('crEditDate').value, tStr =$('crEditTime').value;
            const staff = $('crEditStaff').value, type =$('crEditType').value;
            const remain = parseInt($('crEditRemain').value, 10);
            if (!tenant || isNaN(remain) || remain < 0) return window.showToast('填寫有誤', true);
            const prevDepositMs = Number(r.depositTime) || 0;
            const nextDepositMs = (dStr && tStr) ? window.hkDateTimeToMs(dStr, tStr) : prevDepositMs;
            if (Math.abs(nextDepositMs - prevDepositMs) >= 60000) {
                if (!window.isAdminUnlocked?.()) {
                    return window.showToast?.('🔒 修改入庫時間僅限管理員核准（防規避 24 小時逾時檢查）', true);
                }
                window.writeGalleryLog?.('修改雪房入庫時間', r.tenant, `${new Date(prevDepositMs).toLocaleString('zh-TW', { hour12: false })} → ${dStr} ${tStr}`);
            }
            r.tenant = tenant; r.depositTime = nextDepositMs;
            r.staff = staff || '未指定'; r.type = type; r.remainingQuantity = remain;
            if (remain > (Number(r.depositQuantity) || 0)) r.depositQuantity = remain;
            r.status = remain === 0 ? 'history' : 'active';
            window.crSaveData(); $('crEditModal')?.remove(); window.crRenderList(); window.showToast('已更新');
            window.checkColdRoomOverdueAlerts();
        };

        window.crExportToCSV = () => {
            if (!_requireColdRoomAccess()) return;
            if (crRecords.length === 0) return window.showToast('沒有資料', true);
            const rows = [['紀錄ID', '狀態', '檔主', '經手客服', '類型', '初始數量', '剩餘數量', '存入時間'], ...crRecords.map(r => [r.id, r.status === 'active' ? '存放中' : '歷史', r.tenant, r.staff || '未指定', r.type || '未指定', r.depositQuantity, r.remainingQuantity, new Date(r.depositTime).toLocaleString('zh-TW', { hour12: false })])];
            const csvText = "\uFEFF" + rows.map(r => r.map(f => `"${String(f ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
            const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
            const blobUrl = URL.createObjectURL(blob);
            const link = document.createElement("a"); link.href = blobUrl;
            link.download = `雪房存貨紀錄_${window.formatDateStrHK()}.csv`; link.click();
            setTimeout(() => { try { URL.revokeObjectURL(blobUrl); } catch (_) {} }, 5000);
            
            window.writeGalleryLog('導出雪房表', '雪房存貨紀錄', `共導出 ${crRecords.length} 筆資料`);
            
            window.showToast('已導出CSV');
        };

        window.crFormatTime = (ms) => window.formatLogTime(ms);

        window.crRenderList = () => {
            const container = $('crRecordsContainer'); 
            if (!container) return; 
            if (!_canAccessColdRoom()) {
                container.innerHTML = '';
                return;
            }
            window.crUpdateNotificationBtn();

            const filtered = crRecords.filter(r => (r.status === 'completed' ? 'history' : r.status) === crCurrentTab);
            if (crCurrentTab === 'active') $('crActiveCount')?.replaceChildren(document.createTextNode(filtered.length));

            const FIXED_STALLS = window.getCrStallList();

            let crNeedSave = false;
            if (!window._crMigrated) {
                crRecords.forEach(r => {
                    if (r.tenant && (/R-?0?12/i.test(r.tenant) || /琴記/i.test(r.tenant))) {
                        r.tenant = 'R-013';
                        crNeedSave = true;
                    }
                });
                window._crMigrated = true;
                if (crNeedSave) window.crSaveData();
            }

            const stallGroups = {};
            FIXED_STALLS.forEach(s => stallGroups[s.id] = []);
            const otherRecords = [];

            filtered.forEach(r => {
                const upperTenant = (r.tenant || '').toUpperCase();
                if (upperTenant.includes('R-012') || upperTenant.includes('R-013')) {
                    stallGroups['R-013'].push(r);
                    return;
                }
                const matched = FIXED_STALLS.find(s => upperTenant.includes(s.id.toUpperCase()));
                if (matched) stallGroups[matched.id].push(r);
                else otherRecords.push(r);
            });

            const now = window.getNowMs();
            const isAnyExpanded = window.crExpandedStalls.size > 0;

            let html = `
            <div class="flex justify-end mb-1.5 px-0.5">
                <button type="button" onclick="window.crToggleExpandAll()" class="text-[11px] font-bold text-slate-500 hover:text-blue-600 bg-white border border-slate-200 px-2.5 py-1 rounded-lg shadow-2xs flex items-center active:scale-95 transition-all">
                    <i data-lucide="${isAnyExpanded ? 'chevrons-down-up' : 'chevrons-up-down'}" class="w-3.5 h-3.5 mr-1 text-blue-500"></i>
                    ${isAnyExpanded ? '全部收合' : '全部展開'}
                </button>
            </div>`;

            if (crCurrentTab === 'history') {
                if (filtered.length === 0) {
                    const emptyHistHtml = `<div class="flex flex-col items-center justify-center py-16 text-slate-400"><i data-lucide="history" class="w-10 h-10 mb-2 opacity-30"></i><span class="text-sm font-bold tracking-widest text-center">尚無歷史紀錄</span></div>`;
                    if (container._renderSig !== emptyHistHtml) {
                        container._renderSig = emptyHistHtml;
                        container.innerHTML = emptyHistHtml;
                        if (window.lucide) lucide.createIcons({ root: container });
                    }
                    return;
                }

                Object.keys(stallGroups).forEach(k => {
                    stallGroups[k].sort((a, b) => b.depositTime - a.depositTime);
                });
                otherRecords.sort((a, b) => b.depositTime - a.depositTime);

                FIXED_STALLS.forEach(stall => {
                    const list = stallGroups[stall.id] || [];
                    const totalBatches = list.length;
                    const totalQty = list.reduce((sum, item) => sum + (item.depositQuantity || 0), 0);
                    const isOpen = window.crExpandedStalls.has(`HIST_${stall.id}`);

                    const safeStallIdJs = window.jsAttr(stall.id);
                    html += `
                    <div class="bg-white rounded-2xl border ${totalBatches > 0 ? 'border-slate-300' : 'border-slate-200/70 opacity-75'} transition-all shadow-2xs overflow-hidden mb-2">
                        <div onclick="${totalBatches > 0 ? `window.crToggleStallExpand('HIST_${safeStallIdJs}')` : ''}" 
                             class="px-3 py-2.5 bg-slate-50/80 flex items-center justify-between ${totalBatches > 0 ? 'cursor-pointer hover:bg-slate-100/80 active:bg-slate-100' : ''} select-none">
                            <div class="flex items-center space-x-2 min-w-0">
                                <span class="${totalBatches > 0 ? 'bg-slate-800' : 'bg-slate-400'} text-white font-mono font-black text-xs px-2 py-0.5 rounded-lg">${window.esc(stall.id)}</span>
                                <span class="text-xs font-black ${totalBatches > 0 ? 'text-slate-800' : 'text-slate-400'} truncate">${window.esc(stall.name)}</span>
                                ${totalBatches > 0 
                                    ? `<span class="bg-slate-200 text-slate-700 text-[10.5px] font-bold px-2 py-0.5 rounded-full">已清 ${totalBatches} 批 · 累計 ${totalQty} 箱</span>`
                                    : `<span class="text-[11px] font-bold text-slate-400">無紀錄</span>`
                                }
                            </div>
                            ${totalBatches > 0 ? `<i data-lucide="chevron-down" class="w-4 h-4 text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180 text-blue-600' : ''}"></i>` : ''}
                        </div>

                        ${isOpen && totalBatches > 0 ? `
                        <div class="p-2 space-y-1.5 border-t border-slate-200 bg-white">
                            ${list.map(r => {
                                const lastWObj = r.withdrawHistory?.length > 0 ? r.withdrawHistory[r.withdrawHistory.length - 1] : null;
                                const lastW = lastWObj ? lastWObj.time : r.depositTime;
                                const wStaff = lastWObj?.staff || r.lastWithdrawStaff || '未指定';
                                const durationHours = ((lastW - r.depositTime) / 3600000).toFixed(1);
                                return `
                                <div class="p-2 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between text-xs">
                                    <div class="min-w-0 flex-1 pr-2">
                                        <div class="flex items-center flex-wrap gap-1 mb-1">
                                            <span class="px-1.5 py-0.2 bg-white text-slate-700 border border-slate-300 rounded text-[10px] font-black">${window.esc(r.type || '未指定')}</span>
                                            <span class="font-bold text-slate-700">清空 <span class="text-emerald-600 font-black">${r.depositQuantity}</span> 箱</span>
                                            <span class="text-[10px] text-slate-400">· 耗時 ${durationHours}h · 存:${window.esc(r.staff || '無')} / 取:${window.esc(wStaff)}</span>
                                        </div>
                                        <div class="text-[10.5px] font-mono text-slate-400">存入 ${window.crFormatTime(r.depositTime)} → 清空 ${window.crFormatTime(lastW)}</div>
                                    </div>
                                    <button onclick="window.crDeleteRecord('${window.jsAttr(r.id)}', event)" class="text-slate-300 hover:text-red-500 p-1.5 rounded-lg hover:bg-red-50 active:scale-90 transition-all shrink-0" title="刪除">
                                        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                                    </button>
                                </div>`;
                            }).join('')}
                        </div>` : ''}
                    </div>`;
                });

                if (otherRecords.length > 0) {
                    const isOtherHistOpen = window.crExpandedStalls.has('HIST_OTHER');
                    const otherTotalQty = otherRecords.reduce((sum, item) => sum + (item.depositQuantity || 0), 0);
                    html += `
                    <div class="bg-white rounded-2xl border border-slate-300 transition-all shadow-2xs overflow-hidden mb-2">
                        <div onclick="window.crToggleStallExpand('HIST_OTHER')" class="px-3 py-2.5 bg-slate-50/80 flex items-center justify-between cursor-pointer hover:bg-slate-100/80 active:bg-slate-100 select-none">
                            <div class="flex items-center space-x-2 min-w-0">
                                <span class="bg-slate-700 text-white font-black text-xs px-2 py-0.5 rounded-lg">其他臨時攤位</span>
                                <span class="bg-slate-200 text-slate-700 text-[10.5px] font-bold px-2 py-0.5 rounded-full">已清 ${otherRecords.length} 批 · 累計 ${otherTotalQty} 箱</span>
                            </div>
                            <i data-lucide="chevron-down" class="w-4 h-4 text-slate-400 transition-transform duration-200 ${isOtherHistOpen ? 'rotate-180 text-blue-600' : ''}"></i>
                        </div>
                        ${isOtherHistOpen ? `
                        <div class="p-2 space-y-1.5 border-t border-slate-200 bg-white">
                            ${otherRecords.map(r => {
                                const lastWObj = r.withdrawHistory?.length > 0 ? r.withdrawHistory[r.withdrawHistory.length - 1] : null;
                                const lastW = lastWObj ? lastWObj.time : r.depositTime;
                                const wStaff = lastWObj?.staff || r.lastWithdrawStaff || '未指定';
                                const durationHours = ((lastW - r.depositTime) / 3600000).toFixed(1);
                                return `
                                <div class="p-2 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between text-xs">
                                    <div class="min-w-0 flex-1 pr-2">
                                        <div class="flex items-center flex-wrap gap-1 mb-1">
                                            <span class="font-black text-slate-800">${window.esc(r.tenant || '未知')}</span>
                                            <span class="px-1.5 py-0.2 bg-white text-slate-700 border border-slate-300 rounded text-[10px] font-black">${window.esc(r.type || '未指定')}</span>
                                            <span class="font-bold text-slate-700">清空 <span class="text-emerald-600 font-black">${r.depositQuantity}</span> 箱</span>
                                            <span class="text-[10px] text-slate-400">· 耗時 ${durationHours}h · 存:${window.esc(r.staff || '無')} / 取:${window.esc(wStaff)}</span>
                                        </div>
                                        <div class="text-[10.5px] font-mono text-slate-400">存入 ${window.crFormatTime(r.depositTime)} → 清空 ${window.crFormatTime(lastW)}</div>
                                    </div>
                                    <button onclick="window.crDeleteRecord('${window.jsAttr(r.id)}', event)" class="text-slate-300 hover:text-red-500 p-1.5 rounded-lg hover:bg-red-50 active:scale-90 transition-all shrink-0" title="刪除">
                                        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                                    </button>
                                </div>`;
                            }).join('')}
                        </div>` : ''}
                    </div>`;
                }

                if (container._renderSig !== html) {
                    container._renderSig = html;
                    container.innerHTML = html;
                    if (window.lucide) lucide.createIcons({ root: container });
                }
                return;
            }

            FIXED_STALLS.forEach(stall => {
                const batches = stallGroups[stall.id] || [];
                const batchCount = batches.length;
                const totalInit = batches.reduce((sum, b) => sum + (b.depositQuantity || 0), 0);
                const totalRemain = batches.reduce((sum, b) => sum + (b.remainingQuantity || 0), 0);
const crLimitMs = (typeof CR_TIME_LIMIT_MS !== 'undefined') ? CR_TIME_LIMIT_MS : 86400000;
                const overdueCount = batches.filter(b => !window.isCrItemUnlimited(b.type) && ((b.depositTime + crLimitMs) - now) <= 0).length;
                const hasOverdue = overdueCount > 0;
                
                const isOpen = window.crExpandedStalls.has(stall.id);

                const iceBatches = batches.filter(b => window.isCrItemUnlimited(b.type));
                const normalBatches = batches.filter(b => !window.isCrItemUnlimited(b.type));

                iceBatches.sort((a, b) => b.depositTime - a.depositTime);

                const displayItems = [];
                normalBatches.forEach(b => {
                    displayItems.push({
                        isMergedIce: false,
                        sortTime: b.depositTime,
                        record: b
                    });
                });

                if (iceBatches.length > 0) {
                    const oldestIceTime = Math.min(...iceBatches.map(b => b.depositTime));
                    displayItems.push({
                        isMergedIce: true,
                        sortTime: oldestIceTime,
                        iceList: iceBatches
                    });
                }

                displayItems.sort((a, b) => b.sortTime - a.sortTime);

                const borderCls = hasOverdue ? 'border-red-400 bg-red-50/10' : (batchCount > 0 ? 'border-blue-300 bg-white' : 'border-slate-200/80 bg-white/70');

                const expandedBatchesHtml = (batchCount > 0) ? `
                    <div data-cr-stall-body class="${isOpen ? '' : 'hidden'} p-2 space-y-1.5 border-t border-slate-200/80 bg-white">
                        ${displayItems.map(item => {
                            if (item.isMergedIce) {
                                const list = item.iceList;
                                if (list.length === 1) {
                                    const r = list[0];
                                    return `
                                    <div class="p-2 rounded-xl border bg-blue-50/30 border-blue-200 flex flex-col gap-1.5 transition-all">
                                        <div class="flex items-center justify-between text-[11px] border-b border-blue-200/50 pb-1">
                                            <span class="text-slate-500 font-mono font-bold">🕒 ${window.crFormatTime(r.depositTime)} <span class="text-slate-400 font-sans font-normal ml-1">(${window.esc(r.staff || '無')})</span></span>
                                            <span class="text-blue-600 font-bold text-[10.5px] flex items-center"><i data-lucide="infinity" class="w-3 h-3 mr-0.5"></i>不限時</span>
                                        </div>
                                        <div class="flex items-center justify-between pt-0.5">
                                            <div class="flex items-center space-x-2">
                                                <span class="px-2 py-0.5 bg-white text-blue-700 border border-blue-200 rounded-md text-[11px] font-black shadow-2xs">包裝冰</span>
                                                <span class="text-xs font-bold text-slate-700">剩餘 <span class="font-black text-sm text-blue-700">${r.remainingQuantity}</span> <span class="text-[10.5px] text-slate-400">/ ${r.depositQuantity}箱</span></span>
                                            </div>
                                            <div class="flex items-center space-x-1">
                                                <button type="button" onclick="window.crOpenEditModal('${window.jsAttr(r.id)}')" class="px-2 py-1 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-lg text-[10.5px] font-bold active:scale-95">修改</button>
                                                <button type="button" onclick="window.crOpenWithdrawModal('${window.jsAttr(r.id)}')" class="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-[10.5px] font-black shadow-2xs active:scale-95">取出</button>
                                            </div>
                                        </div>
                                    </div>`;
                                }

                                const iceInitTotal = list.reduce((s, x) => s + (x.depositQuantity || 0), 0);
                                const iceRemainTotal = list.reduce((s, x) => s + (x.remainingQuantity || 0), 0);
                                const isIceExpanded = window.crExpandedIceStalls.has(stall.id);

                                return `
                                <div class="p-2 rounded-xl border-2 bg-blue-50/40 border-blue-300 flex flex-col gap-1.5 transition-all shadow-2xs">
                                    <div onclick="window.crToggleIceDetail('${window.jsAttr(stall.id)}', event)" class="flex items-center justify-between text-[11px] border-b border-blue-200/60 pb-1 cursor-pointer select-none">
                                        <span class="text-slate-600 font-mono font-bold flex items-center">
                                            📦 包裝冰合併 (${list.length}批)
                                        </span>
                                        <span class="text-blue-600 font-bold text-[10.5px] flex items-center">
                                            <i data-lucide="infinity" class="w-3 h-3 mr-0.5"></i>不限時
                                            <i data-lucide="chevron-down" class="w-3.5 h-3.5 ml-1 transition-transform ${isIceExpanded ? 'rotate-180' : ''}"></i>
                                        </span>
                                    </div>
                                    <div class="flex items-center justify-between pt-0.5">
                                        <div class="flex items-center space-x-2">
                                            <span class="px-2 py-0.5 bg-blue-600 text-white rounded-md text-[11px] font-black shadow-2xs">包裝冰 ×${list.length}批</span>
                                            <span class="text-xs font-bold text-slate-700">總剩餘 <span class="font-black text-base text-blue-700">${iceRemainTotal}</span> <span class="text-[10.5px] text-slate-400">/ ${iceInitTotal}箱</span></span>
                                        </div>
                                        <div class="flex items-center space-x-1">
                                            <button type="button" onclick="window.crToggleIceDetail('${window.jsAttr(stall.id)}', event)" class="px-2 py-1 bg-white hover:bg-blue-50 text-blue-600 border border-blue-200 rounded-lg text-[10.5px] font-bold active:scale-95">
                                                ${isIceExpanded ? '收合' : `明細(${list.length})`}
                                            </button>
                                            <button type="button" onclick="window.crOpenMergedIceWithdrawModal('${window.jsAttr(stall.id)}', event)" class="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-[10.5px] font-black shadow-2xs active:scale-95">
                                                合併取出
                                            </button>
                                        </div>
                                    </div>

                                    ${isIceExpanded ? `
                                    <div class="mt-1 pt-1.5 border-t border-blue-200/70 space-y-1">
                                        ${list.map(r => `
                                        <div class="p-1.5 px-2 bg-white/90 border border-blue-200 rounded-lg flex items-center justify-between text-[11px]">
                                            <div class="flex items-center space-x-2">
                                                <span class="font-mono font-bold text-slate-600">🕒 ${window.crFormatTime(r.depositTime)}</span>
                                                <span class="text-[10px] text-slate-500">剩 <strong class="text-blue-700">${r.remainingQuantity}</strong>/${r.depositQuantity}箱 (${window.esc(r.staff || '無')})</span>
                                            </div>
                                            <div class="flex items-center space-x-1">
                                                <button type="button" onclick="window.crOpenEditModal('${window.jsAttr(r.id)}')" class="px-1.5 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded text-[10px] font-bold">修改</button>
                                                <button type="button" onclick="window.crOpenWithdrawModal('${window.jsAttr(r.id)}')" class="px-1.5 py-0.5 bg-amber-500 text-white rounded text-[10px] font-bold">取出</button>
                                            </div>
                                        </div>`).join('')}
                                    </div>` : ''}
                                </div>`;
                            }

                            const r = item.record;
                            const crLimitMs = (typeof CR_TIME_LIMIT_MS !== 'undefined') ? CR_TIME_LIMIT_MS : 86400000;
                            const deadlineMs = r.depositTime + crLimitMs;
                            const tLeft = deadlineMs - now;
                            let timeBadge = '';

                            if (tLeft > 0) {
                                const h = Math.floor(tLeft / 3600000), m = Math.floor((tLeft % 3600000) / 60000);
                                timeBadge = `<span class="${tLeft < 14400000 ? 'text-amber-600 font-black' : 'text-emerald-700 font-bold'} text-[10.5px] flex items-center">
                                    <i data-lucide="clock" class="w-3 h-3 mr-0.5"></i><span data-cr-deadline="${deadlineMs}" data-cr-overdue="0">剩 ${h}h ${m}m</span>
                                </span>`;
                            } else {
                                const od = Math.abs(tLeft);
                                const odH = Math.floor(od / 3600000), odM = Math.floor((od % 3600000) / 60000);
                                timeBadge = `<span class="text-red-600 font-black text-[11px] flex items-center">
                                    <i data-lucide="alert-triangle" class="w-3.5 h-3.5 mr-1 text-red-500"></i><span data-cr-deadline="${deadlineMs}" data-cr-overdue="1">已超時 ${odH > 0 ? odH + 'h ' : ''}${odM}m</span>
                                </span>`;
                            }

                            return `
                            <div class="p-2 rounded-xl border flex flex-col gap-1.5 transition-all ${tLeft <= 0 ? 'bg-red-50/60 border-red-300' : 'bg-slate-50/70 border-slate-200'}">
                                <div class="flex items-center justify-between text-[11px] border-b border-slate-200/60 pb-1">
                                    <span class="text-slate-500 font-mono font-bold">🕒 ${window.crFormatTime(r.depositTime)} <span class="text-slate-400 font-sans font-normal ml-1">(${window.esc(r.staff || '無')})</span></span>
                                    ${timeBadge}
                                </div>
                                <div class="flex items-center justify-between pt-0.5">
                                    <div class="flex items-center space-x-2">
                                        <span class="px-2 py-0.5 bg-white text-slate-800 border border-slate-300 rounded-md text-[11px] font-black shadow-2xs">${window.esc(r.type || '未指定')}</span>
                                        <span class="text-xs font-bold text-slate-700">剩餘 <span class="font-black text-sm text-blue-700">${r.remainingQuantity}</span> <span class="text-[10.5px] text-slate-400">/ ${r.depositQuantity}箱</span></span>
                                    </div>
                                    <div class="flex items-center space-x-1">
                                        <button type="button" onclick="window.crOpenEditModal('${r.id}')" class="px-2 py-1 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-lg text-[10.5px] font-bold active:scale-95">修改</button>
                                        <button type="button" onclick="window.crOpenWithdrawModal('${r.id}')" class="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-[10.5px] font-black shadow-2xs active:scale-95">取出</button>
                                    </div>
                                </div>
                            </div>`;
                        }).join('')}
                    </div>` : '';

                html += `
                <div data-cr-stall-card="${window.escAttr(stall.id)}" class="rounded-2xl border-2 transition-colors shadow-2xs overflow-hidden mb-2 ${borderCls}">
                    <div onclick="${batchCount > 0 ? `window.crToggleStallExpand('${stall.id}')` : ''}" 
                         class="px-3 py-2.5 flex items-center justify-between select-none ${batchCount > 0 ? 'cursor-pointer bg-slate-50/90 hover:bg-slate-100/70 active:bg-slate-100' : 'bg-slate-50/40'}">
                        
                        <div class="flex items-center space-x-1.5 min-w-0 flex-1 mr-2">
                            <span class="${batchCount > 0 ? 'bg-slate-800' : 'bg-slate-400'} text-white font-mono font-black text-xs px-2 py-0.5 rounded-lg shrink-0">${window.esc(stall.id)}</span>
                            <span class="text-xs font-black ${batchCount > 0 ? 'text-slate-800' : 'text-slate-400'} shrink-0">${window.esc(stall.name)}</span>

                            ${batchCount > 0 ? `
                                <span class="bg-blue-100/90 text-blue-800 border border-blue-200 text-[11px] font-black px-2 py-0.5 rounded-full shrink-0">
                                    ${batchCount}批 · 剩 ${totalRemain} 箱
                                </span>
                                ${hasOverdue ? `
                                    <span class="bg-red-500 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full flex items-center animate-pulse shrink-0">
                                        ⚠️ ${overdueCount}超時
                                    </span>
                                ` : ''}
                            ` : `
                                <span class="text-[11px] font-bold text-slate-400 pl-1">無存貨</span>
                            `}
                        </div>

                        <div class="flex items-center space-x-1.5 shrink-0">
                            <button type="button" onclick="event.stopPropagation(); window.crOpenQuickAdd('${stall.id}')" 
                                    class="px-2.5 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-[10.5px] font-bold flex items-center active:scale-95 transition-all shadow-2xs">
                                <i data-lucide="plus" class="w-3 h-3 mr-0.5"></i>存入
                            </button>
                            ${batchCount > 0 ? `
                                <div class="w-6 h-6 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-500">
                                    <i data-lucide="chevron-down" data-cr-stall-chev class="w-3.5 h-3.5 transition-transform duration-200 ${isOpen ? 'rotate-180 text-blue-600' : ''}"></i>
                                </div>
                            ` : `<div class="w-6"></div>`}
                        </div>
                    </div>
                    ${expandedBatchesHtml}
                </div>`;
            });

            if (otherRecords.length > 0) {
                otherRecords.sort((a, b) => b.depositTime - a.depositTime);
                const isOtherOpen = window.crExpandedStalls.has('OTHER');
                html += `
                <div data-cr-stall-card="OTHER" class="bg-white rounded-2xl border-2 border-slate-300 overflow-hidden mt-2">
                    <div onclick="window.crToggleStallExpand('OTHER')" class="px-3 py-2.5 bg-slate-50 flex items-center justify-between cursor-pointer select-none">
                        <div class="font-bold text-xs text-slate-700 flex items-center">
                            <i data-lucide="boxes" class="w-3.5 h-3.5 mr-1.5 text-blue-500"></i>其他臨時攤位 (${otherRecords.length} 批)
                        </div>
                        <i data-lucide="chevron-down" data-cr-stall-chev class="w-4 h-4 text-slate-400 transition-transform ${isOtherOpen ? 'rotate-180 text-blue-600' : ''}"></i>
                    </div>
                    <div data-cr-stall-body class="${isOtherOpen ? '' : 'hidden'} p-2 space-y-1.5 border-t border-slate-200">
                        ${otherRecords.map(r => `
                            <div class="p-2 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                                <div class="text-xs">
                                    <span class="font-black text-slate-800">${window.esc(r.tenant)}</span> · <span class="font-bold text-blue-700">剩 ${r.remainingQuantity} 箱</span> (${window.esc(r.type || '未指定')})
                                    <div class="text-[10.5px] text-slate-400 font-mono">${window.crFormatTime(r.depositTime)}</div>
                                </div>
                                <div class="flex items-center space-x-1">
                                    <button type="button" onclick="window.crOpenEditModal('${r.id}')" class="px-2 py-1 bg-white border border-slate-200 text-slate-600 rounded text-[10.5px] font-bold">修改</button>
                                    <button type="button" onclick="window.crOpenWithdrawModal('${r.id}')" class="px-2.5 py-1 bg-amber-500 text-white rounded text-[10.5px] font-bold">取出</button>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>`;
            }

            if (container._renderSig !== html) {
                container._renderSig = html;
                container.innerHTML = html;
                if (window.lucide) lucide.createIcons({ root: container });
            }
        };

        window.crUpdateCountdownsOnly = () => {
            const container = document.getElementById('crRecordsContainer');
            if (!container) return;
            const els = container.querySelectorAll('[data-cr-deadline]');
            if (!els.length) return;
            const now = Date.now();
            let needFullRender = false;
            els.forEach(el => {
                const deadlineMs = Number(el.getAttribute('data-cr-deadline')) || 0;
                if (!deadlineMs) return;
                const wasOverdue = el.getAttribute('data-cr-overdue') === '1';
                const tLeft = deadlineMs - now;
                const isOverdue = tLeft <= 0;
                if (wasOverdue !== isOverdue) {
                    needFullRender = true;
                    return;
                }
                let nextText = '';
                if (!isOverdue) {
                    const h = Math.floor(tLeft / 3600000);
                    const m = Math.floor((tLeft % 3600000) / 60000);
                    nextText = `剩 ${h}h ${m}m`;
                } else {
                    const od = Math.abs(tLeft);
                    const odH = Math.floor(od / 3600000);
                    const odM = Math.floor((od % 3600000) / 60000);
                    nextText = `已超時 ${odH > 0 ? odH + 'h ' : ''}${odM}m`;
                }
                if (el.textContent !== nextText) {
                    el.textContent = nextText;
                }
            });
            if (needFullRender && typeof window.crRenderList === 'function') {
                window.crRenderList();
            }
        };

window.crOpenQuickAdd = (stallId) => {
            window.crExpandedStalls.add(stallId);
            window.crOpenAddModal(stallId);
        };

