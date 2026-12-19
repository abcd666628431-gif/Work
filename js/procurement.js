        // === 採購紀錄模組 (Procurement & Consumption Analytics) ===
        const PROCUREMENT_CATEGORIES = ['清潔耗材', '客服用品', '維修五金', '日常辦公', '其他'];
        const PROCUREMENT_UNIT_PRESETS = ['箱', '瓶', '支', '包', '卷', '袋', '桶', '盒', '套', '對'];

        window.procurementRecords = (() => {
            const raw = getLocal('work_cache_procurement_records', []);
            return Array.isArray(raw) ? raw : [];
        })();

        window._prState = {
            viewMode: 'items',      // 'items' (物品統計) | 'logs' (全部流水)
            statusFilter: 'all',    // 'all' | 'alert' | 'active' | 'done'
            categoryFilter: '全部',
            searchQuery: '',
            sortMode: 'smart',      // 'smart' | 'oldest' | 'newest' | 'name'
            expandedItems: {}
        };

        window.ensureProcurementPageMounted = () => {
            if ($('procurementPage')) return;
            const refPage = $('patrolPage') || $('galleryPage') || $('dashboardPage');
            if (!refPage || !refPage.parentElement) return;
            const page = document.createElement('main');
            page.id = 'procurementPage';
            page.className = 'hidden flex-1 flex-col min-h-0 overflow-hidden h-full w-full bg-[#fdfbf7] relative z-10';
            refPage.parentElement.appendChild(page);
        };

        window.saveProcurementRecords = () => {
            if (!Array.isArray(window.procurementRecords)) window.procurementRecords = [];
            safeSetLocal('work_cache_procurement_records', window.procurementRecords);
            syncConfig('procurement_records', {
                records: window.procurementRecords,
                updatedAt: Date.now()
            });
        };

        const _prParseUTC = (dateStr) => {
            const parts = String(dateStr || '').split('-').map(Number);
            if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return NaN;
            return Date.UTC(parts[0], parts[1] - 1, parts[2]);
        };

        const _prDiffDays = (fromStr, toStr) => {
            const a = _prParseUTC(fromStr);
            const b = _prParseUTC(toStr);
            if (isNaN(a) || isNaN(b)) return null;
            return Math.round((b - a) / 86400000);
        };

        const _prFmtNum = (num, maxDec = 2) => {
            if (num === null || num === undefined || isNaN(num)) return '—';
            const rounded = Number(num.toFixed(maxDec));
            return String(rounded);
        };

        const _prNormKey = (name) => String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');

        const _prFormatQtyWithSub = (rec) => {
            const qStr = _prFmtNum(Number(rec.qty) || 0, 2);
            const unit = String(rec.unit || '個').trim();
            const subCnt = Number(rec.subCount) || 0;
            const subUnit = String(rec.subUnit || '').trim();
            if (subCnt > 0 && subUnit) {
                const totSub = _prFmtNum((Number(rec.qty) || 0) * subCnt, 2);
                return `${qStr} ${unit}（共 ${totSub} ${subUnit}）`;
            }
            return `${qStr} ${unit}`;
        };

        const _prFormatDailyRateText = (rate, unit) => {
            if (!rate || rate <= 0 || !isFinite(rate)) return { main: '待累積', sub: '' };
            const u = String(unit || '').trim();
            if (rate >= 1) {
                return {
                    main: `${_prFmtNum(rate, 2)} ${u}/天`,
                    sub: ''
                };
            }
            const daysPerOne = 1 / rate;
            return {
                main: `${_prFmtNum(rate, 2)} ${u}/天`,
                sub: `約每 ${_prFmtNum(daysPerOne, 1)} 天用 1 ${u}`
            };
        };

        const _prCatBadgeCls = (cat) => ({
            '清潔耗材': 'bg-teal-50 text-teal-700 border-teal-200',
            '客服用品': 'bg-blue-50 text-blue-700 border-blue-200',
            '維修五金': 'bg-amber-50 text-amber-800 border-amber-200',
            '日常辦公': 'bg-indigo-50 text-indigo-700 border-indigo-200',
            '其他': 'bg-slate-100 text-slate-600 border-slate-200'
        }[cat] || 'bg-slate-100 text-slate-600 border-slate-200');

        window.computeProcurementAnalytics = (recordsInput = null, todayOverride = '') => {
            const todayStr = todayOverride || (typeof getTodayDateStr === 'function' ? getTodayDateStr() : new Date().toISOString().slice(0, 10));
            const curMonthPrefix = todayStr.slice(0, 7);
            const rawList = Array.isArray(recordsInput) ? recordsInput : (Array.isArray(window.procurementRecords) ? window.procurementRecords : []);

            const validList = rawList.filter(r => r && r.id && String(r.name || '').trim() && Number(r.qty) > 0 && r.buyDate);

            // 依物品名稱分組，並依採購日期由舊到新排序
            const groupMap = new Map();
            validList.forEach(r => {
                const key = _prNormKey(r.name);
                if (!groupMap.has(key)) groupMap.set(key, []);
                groupMap.get(key).push(r);
            });

            const enrichedAll = [];
            const itemSummaries = [];

            groupMap.forEach((list, itemKey) => {
                const sortedAsc = [...list].sort((a, b) => {
                    const cmp = String(a.buyDate).localeCompare(String(b.buyDate));
                    if (cmp !== 0) return cmp;
                    return (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
                });

                const latestRaw = sortedAsc[sortedAsc.length - 1];
                const primaryUnit = String(latestRaw.unit || '個').trim();
                const primarySubUnit = String(latestRaw.subUnit || '').trim();

                const batches = sortedAsc.map((rec, idx) => {
                    const prev = idx > 0 ? sortedAsc[idx - 1] : null;
                    const next = idx < sortedAsc.length - 1 ? sortedAsc[idx + 1] : null;
                    const qty = Number(rec.qty) || 0;
                    const unit = String(rec.unit || '個').trim();
                    const subCount = Number(rec.subCount) > 0 ? Number(rec.subCount) : null;
                    const subUnit = subCount ? String(rec.subUnit || '').trim() : '';
                    const totalSubQty = (subCount && subUnit) ? qty * subCount : null;

                    const daysSinceBuy = _prDiffDays(rec.buyDate, todayStr);
                    const daysSincePrevBuy = prev ? _prDiffDays(prev.buyDate, rec.buyDate) : null;

                    let usedUpDays = null;
                    let usedUpMode = 'active'; // 'actual' | 'inferred' | 'active'
                    if (rec.usedUpDate) {
                        const d = _prDiffDays(rec.buyDate, rec.usedUpDate);
                        usedUpDays = d !== null ? Math.max(1, d) : null;
                        usedUpMode = 'actual';
                    } else if (next) {
                        const gapToNext = _prDiffDays(rec.buyDate, next.buyDate);
                        if (gapToNext !== null && gapToNext > 0) {
                            usedUpDays = gapToNext;
                            usedUpMode = 'inferred';
                        }
                    }

                    const dailyRate = (usedUpDays && usedUpDays > 0) ? (qty / usedUpDays) : null;
                    const subDailyRate = (usedUpDays && usedUpDays > 0 && totalSubQty) ? (totalSubQty / usedUpDays) : null;
                    const totalPrice = (rec.totalPrice !== null && rec.totalPrice !== undefined && rec.totalPrice !== '' && !isNaN(Number(rec.totalPrice)))
                        ? Number(rec.totalPrice)
                        : null;
                    const unitMismatch = unit !== primaryUnit;

                    return {
                        ...rec,
                        qty,
                        unit,
                        subCount,
                        subUnit,
                        totalSubQty,
                        totalPrice,
                        daysSinceBuy,
                        daysSincePrevBuy,
                        usedUpDays,
                        usedUpMode,
                        dailyRate,
                        subDailyRate,
                        unitMismatch
                    };
                });

                batches.forEach(b => enrichedAll.push(b));

                const latest = batches[batches.length - 1];
                const intervals = batches
                    .map(b => b.daysSincePrevBuy)
                    .filter(v => v !== null && v > 0);
                const lastIntervalDays = batches.length >= 2 ? batches[batches.length - 1].daysSincePrevBuy : null;
                const avgIntervalDays = intervals.length
                    ? intervals.reduce((s, v) => s + v, 0) / intervals.length
                    : null;

                // 優先使用有「實測用完」的批次，若無則用「補貨間隔推估」的批次
                const actualUsedBatches = batches.filter(b => b.usedUpMode === 'actual' && b.usedUpDays > 0);
                const inferredUsedBatches = batches.filter(b => b.usedUpMode === 'inferred' && b.usedUpDays > 0);
                const rateSourceBatches = actualUsedBatches.length ? actualUsedBatches : inferredUsedBatches;
                const usedUpSource = actualUsedBatches.length ? 'actual' : (inferredUsedBatches.length ? 'inferred' : 'none');

                const avgUsedUpDays = rateSourceBatches.length
                    ? rateSourceBatches.reduce((s, b) => s + b.usedUpDays, 0) / rateSourceBatches.length
                    : null;

                // 同單位計算綜合日均用量（避免不同單位混算）
                const sameUnitRateBatches = rateSourceBatches.filter(b => b.unit === primaryUnit);
                let avgDailyRate = null;
                if (sameUnitRateBatches.length) {
                    const totQ = sameUnitRateBatches.reduce((s, b) => s + b.qty, 0);
                    const totD = sameUnitRateBatches.reduce((s, b) => s + b.usedUpDays, 0);
                    if (totD > 0) avgDailyRate = totQ / totD;
                }

                // 若小單位一致，也計算小單位綜合日均用量
                let avgSubDailyRate = null;
                if (primarySubUnit) {
                    const sameSubBatches = rateSourceBatches.filter(b => b.subUnit === primarySubUnit && b.totalSubQty > 0);
                    if (sameSubBatches.length) {
                        const totSQ = sameSubBatches.reduce((s, b) => s + b.totalSubQty, 0);
                        const totSD = sameSubBatches.reduce((s, b) => s + b.usedUpDays, 0);
                        if (totSD > 0) avgSubDailyRate = totSQ / totSD;
                    }
                }

                // 推估目前最新批次還可用幾天
                let estDaysTotal = null;
                let estRemainDays = null;
                let progressPct = null;
                let alertLevel = 'active'; // 'done' | 'urgent' | 'soon' | 'active'

                if (latest.usedUpMode === 'actual') {
                    alertLevel = 'done';
                    progressPct = 100;
                } else {
                    if (avgDailyRate && avgDailyRate > 0) {
                        estDaysTotal = latest.qty / avgDailyRate;
                    } else if (avgSubDailyRate && avgSubDailyRate > 0 && latest.totalSubQty) {
                        estDaysTotal = latest.totalSubQty / avgSubDailyRate;
                    } else if (avgUsedUpDays && avgUsedUpDays > 0) {
                        estDaysTotal = avgUsedUpDays;
                    } else if (avgIntervalDays && avgIntervalDays > 0) {
                        estDaysTotal = avgIntervalDays;
                    }

                    if (estDaysTotal && estDaysTotal > 0 && latest.daysSinceBuy !== null) {
                        const elapsed = Math.max(0, latest.daysSinceBuy);
                        estRemainDays = Math.round(estDaysTotal - elapsed);
                        progressPct = Math.min(100, Math.max(0, Math.round((elapsed / estDaysTotal) * 100)));
                        if (estRemainDays <= 0) alertLevel = 'urgent';
                        else if (estRemainDays <= 3 || progressPct >= 85) alertLevel = 'soon';
                    }
                }

                const hasMixedUnits = batches.some(b => b.unitMismatch);
                const monthBatches = batches.filter(b => String(b.buyDate || '').startsWith(curMonthPrefix));
                const totalSpendAll = batches.reduce((s, b) => s + (b.totalPrice || 0), 0);
                const totalSpendMonth = monthBatches.reduce((s, b) => s + (b.totalPrice || 0), 0);
                const hasPriceData = batches.some(b => b.totalPrice !== null && b.totalPrice > 0);
                let avgDailyCost = null;
                const pricedCompleted = rateSourceBatches.filter(b => b.totalPrice !== null && b.totalPrice > 0);
                if (pricedCompleted.length) {
                    const pSum = pricedCompleted.reduce((s, b) => s + b.totalPrice, 0);
                    const dSum = pricedCompleted.reduce((s, b) => s + b.usedUpDays, 0);
                    if (dSum > 0) avgDailyCost = pSum / dSum;
                }

                itemSummaries.push({
                    itemKey,
                    name: String(latest.name || '').trim(),
                    category: latest.category || '其他',
                    primaryUnit,
                    primarySubUnit,
                    hasMixedUnits,
                    latest,
                    batchesDesc: [...batches].reverse(),
                    totalBatches: batches.length,
                    monthBatchCount: monthBatches.length,
                    lastIntervalDays,
                    avgIntervalDays,
                    usedUpSource,
                    avgUsedUpDays,
                    avgDailyRate,
                    avgSubDailyRate,
                    estDaysTotal,
                    estRemainDays,
                    progressPct,
                    alertLevel,
                    hasPriceData,
                    totalSpendAll,
                    totalSpendMonth,
                    avgDailyCost
                });
            });

            enrichedAll.sort((a, b) => {
                const cmp = String(b.buyDate).localeCompare(String(a.buyDate));
                if (cmp !== 0) return cmp;
                return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0);
            });

            const monthRecords = enrichedAll.filter(r => String(r.buyDate || '').startsWith(curMonthPrefix));
            const alertItems = itemSummaries.filter(it => it.alertLevel === 'urgent' || it.alertLevel === 'soon');
            const activeItems = itemSummaries.filter(it => it.alertLevel !== 'done');
            const monthSpendTotal = monthRecords.reduce((s, r) => s + (r.totalPrice || 0), 0);

            return {
                todayStr,
                enrichedAll,
                itemSummaries,
                summary: {
                    totalRecords: enrichedAll.length,
                    totalItems: itemSummaries.length,
                    activeItemCount: activeItems.length,
                    alertCount: alertItems.length,
                    monthCount: monthRecords.length,
                    monthSpendTotal
                }
            };
        };

        window.setProcurementView = (mode) => {
            window._prState.viewMode = mode === 'logs' ? 'logs' : 'items';
            window.renderProcurementPage();
        };

        window.setProcurementStatusFilter = (st) => {
            window._prState.statusFilter = st || 'all';
            window.renderProcurementPage();
        };

        window.setProcurementCategoryFilter = (cat) => {
            window._prState.categoryFilter = cat || '全部';
            window.renderProcurementPage();
        };

        window.setProcurementSortMode = (mode) => {
            window._prState.sortMode = mode || 'smart';
            window.renderProcurementPage();
        };

        window.setProcurementSearch = (val) => {
            window._prState.searchQuery = String(val || '');
            window._renderProcurementListOnly();
        };

        window.toggleProcurementItemExpand = (itemKey) => {
            if (!itemKey) return;
            window._prState.expandedItems[itemKey] = !window._prState.expandedItems[itemKey];
            window._renderProcurementListOnly();
        };

        window.markProcurementUsedUp = (recId, dateStr = '') => {
            const rec = (window.procurementRecords || []).find(r => r.id === recId);
            if (!rec) return;
            const targetDate = dateStr || getTodayDateStr();
            if (targetDate < rec.buyDate) {
                window.showToast(`⚠️ 用完日期不可早於採購日期（${rec.buyDate}）`, true);
                return;
            }
            rec.usedUpDate = targetDate;
            rec.updatedAt = Date.now();
            window.saveProcurementRecords();
            const days = Math.max(1, _prDiffDays(rec.buyDate, targetDate) || 1);
            window.renderProcurementPage();
            window.showToast(`✅ 已標記「${rec.name}」用完（共用了 ${days} 天）`);
        };

        window.clearProcurementUsedUp = (recId) => {
            const rec = (window.procurementRecords || []).find(r => r.id === recId);
            if (!rec) return;
            rec.usedUpDate = '';
            rec.updatedAt = Date.now();
            window.saveProcurementRecords();
            window.renderProcurementPage();
            window.showToast(`↩️ 已將「${rec.name}」恢復為使用中`);
        };

        window.openProcurementUsedUpPicker = (recId) => {
            const rec = (window.procurementRecords || []).find(r => r.id === recId);
            if (!rec) return;
            document.getElementById('prUsedUpModal')?.remove();
            const todayStr = getTodayDateStr();
            const defaultVal = rec.usedUpDate || todayStr;
            const modalHtml = `
            <div id="prUsedUpModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[10120] flex items-center justify-center p-4" onclick="if(event.target===this)this.remove()">
                <div class="bg-white rounded-2xl p-4 w-full max-w-[320px] shadow-2xl border border-slate-200 space-y-3 animate-pop-in" onclick="event.stopPropagation()">
                    <div class="flex items-center justify-between border-b border-slate-100 pb-2">
                        <h3 class="text-sm font-black text-slate-800">設定用完日期</h3>
                        <button type="button" onclick="document.getElementById('prUsedUpModal')?.remove()" class="text-slate-400 hover:text-slate-600 p-1">✕</button>
                    </div>
                    <div class="text-xs font-bold text-slate-600 bg-slate-50 rounded-xl p-2.5 border border-slate-200/80">
                        <div class="font-black text-slate-800">${window.esc(rec.name)}（${window.esc(_prFormatQtyWithSub(rec))}）</div>
                        <div class="text-[11px] text-slate-500 mt-0.5">採購日期：${window.esc(rec.buyDate)}</div>
                    </div>
                    <div>
                        <label class="text-[11px] font-bold text-slate-500 block mb-1">實際用完日期</label>
                        <input type="date" id="prUsedUpDateInput" value="${window.escAttr(defaultVal)}" min="${window.escAttr(rec.buyDate)}" class="w-full border border-slate-300 rounded-xl p-2 text-sm font-mono font-bold text-center focus:border-emerald-500 focus:outline-none">
                    </div>
                    <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                        ${rec.usedUpDate ? `<button type="button" onclick="document.getElementById('prUsedUpModal')?.remove(); window.clearProcurementUsedUp('${window.jsAttr(rec.id)}');" class="px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-xs font-black">改回使用中</button>` : '<div></div>'}
                        <div class="flex items-center gap-1.5">
                            <button type="button" onclick="document.getElementById('prUsedUpModal')?.remove()" class="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold">取消</button>
                            <button type="button" onclick="const v=document.getElementById('prUsedUpDateInput')?.value; if(v){ document.getElementById('prUsedUpModal')?.remove(); window.markProcurementUsedUp('${window.jsAttr(rec.id)}', v); }" class="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black">儲存</button>
                        </div>
                    </div>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
        };

        window.deleteProcurementRecord = (recId) => {
            const rec = (window.procurementRecords || []).find(r => r.id === recId);
            if (!rec) return;
            window.showConfirm(
                '刪除採購紀錄',
                `確定要刪除「${rec.name}」（${rec.buyDate} · ${_prFormatQtyWithSub(rec)}）嗎？`,
                () => {
                    window.procurementRecords = (window.procurementRecords || []).filter(r => r.id !== recId);
                    window.saveProcurementRecords();
                    document.getElementById('procurementEditModal')?.remove();
                    window.renderProcurementPage();
                    window.showToast('🗑️ 已刪除該筆採購紀錄');
                }
            );
        };

        window._prQuickFillFromItem = (itemName) => {
            const inpName = $('prEditName');
            if (inpName) inpName.value = itemName;
            const norm = _prNormKey(itemName);
            const matched = [...(window.procurementRecords || [])]
                .filter(r => r && _prNormKey(r.name) === norm)
                .sort((a, b) => String(b.buyDate || '').localeCompare(String(a.buyDate || '')))[0];
            if (matched) {
                if ($('prEditUnit')) $('prEditUnit').value = matched.unit || '';
                if ($('prEditQty') && !$('prEditQty').value) $('prEditQty').value = String(matched.qty || '');
                if ($('prEditCategory')) $('prEditCategory').value = matched.category || '清潔耗材';
                window._prCheckUnitConsistencyHint();
            }
        };

        window._prCheckUnitConsistencyHint = () => {
            const hintEl = $('prUnitMismatchHint');
            if (!hintEl) return;
            const nameVal = ($('prEditName')?.value || '').trim();
            const unitVal = ($('prEditUnit')?.value || '').trim();
            if (!nameVal || !unitVal) {
                hintEl.classList.add('hidden');
                return;
            }
            const norm = _prNormKey(nameVal);
            const prev = [...(window.procurementRecords || [])]
                .filter(r => r && _prNormKey(r.name) === norm && r.id !== (window._prEditingId || ''))
                .sort((a, b) => String(b.buyDate || '').localeCompare(String(a.buyDate || '')))[0];
            if (prev && prev.unit && prev.unit !== unitVal) {
                hintEl.textContent = `💡 提醒：「${prev.name}」上次使用的單位是「${prev.unit}」，不同單位不會合併計算平均用量`;
                hintEl.classList.remove('hidden');
            } else {
                hintEl.classList.add('hidden');
            }
        };

        window.openProcurementEditor = (editId = null, prefillItemName = '') => {
            document.getElementById('procurementEditModal')?.remove();
            const existing = editId ? (window.procurementRecords || []).find(r => r.id === editId) : null;
            window._prEditingId = existing ? existing.id : '';
            const todayStr = getTodayDateStr();

            // 若點「再買一批」，自動帶入該物品最新一筆設定
            let template = null;
            if (!existing && prefillItemName) {
                const norm = _prNormKey(prefillItemName);
                template = [...(window.procurementRecords || [])]
                    .filter(r => r && _prNormKey(r.name) === norm)
                    .sort((a, b) => String(b.buyDate || '').localeCompare(String(a.buyDate || '')))[0] || null;
            }

            const initName = existing ? existing.name : (template ? template.name : (prefillItemName || ''));
            const initQty = existing ? existing.qty : (template ? template.qty : '');
            const initUnit = existing ? existing.unit : (template ? template.unit : '箱');
            const initCat = existing ? (existing.category || '清潔耗材') : (template ? (template.category || '清潔耗材') : '清潔耗材');
            const initBuyDate = existing ? existing.buyDate : todayStr;
            const initUsedUpDate = existing ? (existing.usedUpDate || '') : '';

            // 取得不重複的歷史物品名稱供自動完成與快速點選
            const seenNames = new Map();
            [...(window.procurementRecords || [])]
                .sort((a, b) => String(b.buyDate || '').localeCompare(String(a.buyDate || '')))
                .forEach(r => {
                    const nm = String(r?.name || '').trim();
                    const k = _prNormKey(nm);
                    if (nm && !seenNames.has(k)) seenNames.set(k, nm);
                });
            const recentNames = Array.from(seenNames.values());

            const datalistHtml = recentNames.map(nm => `<option value="${window.escAttr(nm)}"></option>`).join('');
            const quickNameChips = (!existing && recentNames.length > 0)
                ? `<div class="flex items-center gap-1 overflow-x-auto scrollbar-hide pb-0.5 pt-1">
                    <span class="text-[10px] font-bold text-slate-400 shrink-0">常用：</span>
                    ${recentNames.slice(0, 10).map(nm => `
                        <button type="button" onclick="window._prQuickFillFromItem('${window.jsAttr(nm)}')" class="px-2 py-0.5 rounded-full bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 text-[10.5px] font-bold shrink-0 active:scale-95 transition-colors">${window.esc(nm)}</button>
                    `).join('')}
                   </div>`
                : '';

            const unitPresetsHtml = PROCUREMENT_UNIT_PRESETS.map(u => `
                <button type="button" onclick="const el=document.getElementById('prEditUnit'); if(el){ el.value='${u}'; window._prCheckUnitConsistencyHint(); }"
                    class="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-700 border border-slate-200 text-[11px] font-bold active:scale-95 transition-colors">${u}</button>
            `).join('');

            const catOptionsHtml = PROCUREMENT_CATEGORIES.map(c =>
                `<option value="${window.escAttr(c)}" ${initCat === c ? 'selected' : ''}>${window.esc(c)}</option>`
            ).join('');

            const modalHtml = `
            <div id="procurementEditModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[10100] flex items-center justify-center p-2.5 sm:p-4" onclick="if(event.target===this)this.remove()">
                <div class="bg-[#fdfbf7] rounded-2xl w-full max-w-[390px] max-h-[92dvh] flex flex-col shadow-2xl border-2 border-[#e5dfd3] overflow-hidden animate-pop-in" onclick="event.stopPropagation()">
                    <header class="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
                        <div class="flex items-center gap-2">
                            <span class="w-7 h-7 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
                                <i data-lucide="${existing ? 'edit-3' : 'shopping-cart'}" class="w-4 h-4"></i>
                            </span>
                            <h3 class="font-black text-sm text-slate-800">${existing ? '修改採購紀錄' : (template ? '再買一批' : '新增採購紀錄')}</h3>
                        </div>
                        <button type="button" onclick="document.getElementById('procurementEditModal')?.remove()" class="p-1 text-slate-400 hover:text-slate-600 rounded-lg">✕</button>
                    </header>

                    <div class="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs scrollbar-hide">
                        <div>
                            <label class="text-[11px] font-black text-slate-600 block mb-1">物品名稱 <span class="text-rose-500">*</span></label>
                            <input type="text" id="prEditName" list="prItemNameDatalist" value="${window.escAttr(initName)}"
                                oninput="window._prCheckUnitConsistencyHint()"
                                placeholder="例：漂白水、黑色大垃圾袋、抹手紙"
                                class="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold text-slate-800 focus:border-teal-500 focus:outline-none">
                            <datalist id="prItemNameDatalist">${datalistHtml}</datalist>
                            ${quickNameChips}
                        </div>

                        <div class="grid grid-cols-2 gap-2">
                            <div>
                                <label class="text-[11px] font-black text-slate-600 block mb-1">數量 <span class="text-rose-500">*</span></label>
                                <input type="number" id="prEditQty" step="any" min="0.01" inputmode="decimal" value="${window.escAttr(initQty)}"
                                    placeholder="例：2"
                                    class="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono font-black text-center text-slate-800 focus:border-teal-500 focus:outline-none">
                            </div>
                            <div>
                                <label class="text-[11px] font-black text-slate-600 block mb-1">單位（可自填）<span class="text-rose-500">*</span></label>
                                <input type="text" id="prEditUnit" value="${window.escAttr(initUnit)}"
                                    oninput="window._prCheckUnitConsistencyHint()"
                                    placeholder="箱 / 瓶 / 卷..."
                                    class="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold text-center text-slate-800 focus:border-teal-500 focus:outline-none">
                            </div>
                        </div>

                        <div class="flex flex-wrap gap-1">${unitPresetsHtml}</div>
                        <div id="prUnitMismatchHint" class="hidden text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1.5"></div>

                        <div class="grid grid-cols-2 gap-2">
                            <div>
                                <label class="text-[11px] font-black text-slate-600 block mb-1">採購日期 <span class="text-rose-500">*</span></label>
                                <input type="date" id="prEditBuyDate" value="${window.escAttr(initBuyDate)}"
                                    class="w-full bg-white border border-slate-300 rounded-xl px-2 py-2 text-xs font-mono font-bold text-center text-slate-800 focus:border-teal-500 focus:outline-none">
                            </div>
                            <div>
                                <label class="text-[11px] font-black text-slate-600 block mb-1">分類</label>
                                <select id="prEditCategory" class="w-full bg-white border border-slate-300 rounded-xl px-2 py-2 text-xs font-bold text-slate-800 focus:border-teal-500 focus:outline-none">
                                    ${catOptionsHtml}
                                </select>
                            </div>
                        </div>

                        <div>
                            <div class="flex items-center justify-between mb-1">
                                <label class="text-[11px] font-black text-slate-600">用完日期（選填，留空＝使用中）</label>
                                <div class="flex items-center gap-1.5">
                                    <button type="button" onclick="const el=document.getElementById('prEditUsedUpDate'); if(el) el.value=(window.formatDateStrHK ? window.formatDateStrHK() : '${window.escAttr(todayStr)}');" class="text-[10.5px] font-black text-emerald-600 hover:underline">填今日</button>
                                    <button type="button" onclick="const el=document.getElementById('prEditUsedUpDate'); if(el) el.value='';" class="text-[10.5px] font-bold text-slate-400 hover:text-rose-500">清空</button>
                                </div>
                            </div>
                            <input type="date" id="prEditUsedUpDate" value="${window.escAttr(initUsedUpDate)}"
                                class="w-full bg-white border border-slate-300 rounded-xl px-2 py-1.5 text-xs font-mono font-bold text-center text-slate-800 focus:border-teal-500 focus:outline-none">
                        </div>
                    </div>

                    <footer class="px-4 py-2.5 bg-white border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
                        ${existing ? `<button type="button" onclick="window.deleteProcurementRecord('${window.jsAttr(existing.id)}')" class="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-black">刪除</button>` : '<div></div>'}
                        <div class="flex items-center gap-1.5">
                            <button type="button" onclick="document.getElementById('procurementEditModal')?.remove()" class="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold">取消</button>
                            <button type="button" onclick="window.saveProcurementEditor('${existing ? window.jsAttr(existing.id) : ''}')" class="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black shadow-xs active:scale-95">儲存</button>
                        </div>
                    </footer>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
            if (window.lucide) lucide.createIcons({ root: document.getElementById('procurementEditModal') || undefined });
            window._prCheckUnitConsistencyHint();
            if (!existing && !initName) {
                setTimeout(() => $('prEditName')?.focus(), 60);
            }
        };

        window.saveProcurementEditor = (editId = '') => {
            const name = ($('prEditName')?.value || '').trim();
            const qty = parseFloat($('prEditQty')?.value);
            const unit = ($('prEditUnit')?.value || '').trim() || '個';
            const buyDate = ($('prEditBuyDate')?.value || '').trim();
            const usedUpDate = ($('prEditUsedUpDate')?.value || '').trim();
            const category = $('prEditCategory')?.value || '清潔耗材';
            const subCount = null;
            const subUnit = '';
            const totalPrice = null;
            const note = '';

            if (!name) return window.showToast('請輸入物品名稱', true);
            if (isNaN(qty) || qty <= 0) return window.showToast('請輸入大於 0 的數量', true);
            if (!buyDate) return window.showToast('請選擇採購日期', true);
            if (usedUpDate && usedUpDate < buyDate) return window.showToast('用完日期不可早於採購日期', true);

            const nowTs = Date.now();
            if (editId) {
                const idx = (window.procurementRecords || []).findIndex(r => r.id === editId);
                if (idx >= 0) {
                    window.procurementRecords[idx] = {
                        ...window.procurementRecords[idx],
                        name, qty, unit, subCount, subUnit, category, buyDate, usedUpDate, totalPrice, note,
                        updatedAt: nowTs
                    };
                }
            } else {
                window.procurementRecords.push({
                    id: 'pr_' + nowTs + '_' + Math.random().toString(36).slice(2, 6),
                    name, qty, unit, subCount, subUnit, category, buyDate, usedUpDate, totalPrice, note,
                    createdAt: nowTs,
                    updatedAt: nowTs
                });
            }

            window.saveProcurementRecords();
            document.getElementById('procurementEditModal')?.remove();
            window.renderProcurementPage();
            window.showToast(editId ? `✅ 已更新「${name}」採購紀錄` : `✅ 已記錄採購「${name}」`);
        };

        window.openProcurementExportModal = () => {
            document.getElementById('procurementExportModal')?.remove();
            const data = window.computeProcurementAnalytics();
            const { todayStr, itemSummaries, enrichedAll } = data;

            const urgentLines = itemSummaries
                .filter(it => it.alertLevel === 'urgent' || it.alertLevel === 'soon')
                .map(it => {
                    const remTxt = it.estRemainDays <= 0 ? `已達平均週期（超 ${Math.abs(it.estRemainDays)} 天）` : `預計 ${it.estRemainDays} 天後見底`;
                    return `• ${it.name}：上次 ${it.latest.buyDate} 買 ${_prFormatQtyWithSub(it.latest)}（距今 ${it.latest.daysSinceBuy} 天，${remTxt}）`;
                });

            const allItemLines = itemSummaries.map(it => {
                const intTxt = it.avgIntervalDays !== null ? `平均每 ${_prFmtNum(it.avgIntervalDays, 1)} 天入貨` : '僅 1 筆紀錄';
                const usedTxt = it.avgUsedUpDays !== null ? `均 ${_prFmtNum(it.avgUsedUpDays, 1)} 天用完` : '尚無用完紀錄';
                const rateInfo = _prFormatDailyRateText(it.avgDailyRate, it.primaryUnit);
                const rateTxt = rateInfo.sub ? `${rateInfo.main}（${rateInfo.sub}）` : rateInfo.main;
                return `• ${it.name}｜最近：${it.latest.buyDate} ${_prFormatQtyWithSub(it.latest)}（距今 ${it.latest.daysSinceBuy} 天）｜${intTxt}｜${usedTxt}｜日均：${rateTxt}`;
            });

            const summaryText = [
                `📦 採購與耗材用量統計（${todayStr}）`,
                urgentLines.length ? `\n⚠️ 建議補貨清單（${urgentLines.length} 項）：\n${urgentLines.join('\n')}` : '\n✅ 目前無即將見底品項',
                allItemLines.length ? `\n📋 各物品統計（共 ${allItemLines.length} 種，${enrichedAll.length} 筆紀錄）：\n${allItemLines.join('\n')}` : '\n尚無採購紀錄'
            ].join('\n');

            const modalHtml = `
            <div id="procurementExportModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[10120] flex items-center justify-center p-3" onclick="if(event.target===this)this.remove()">
                <div class="bg-[#fdfbf7] rounded-2xl w-full max-w-[420px] max-h-[88dvh] flex flex-col shadow-2xl border-2 border-[#e5dfd3] overflow-hidden animate-pop-in" onclick="event.stopPropagation()">
                    <header class="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
                        <h3 class="font-black text-sm text-slate-800">📤 匯出採購紀錄與用量統計</h3>
                        <button type="button" onclick="document.getElementById('procurementExportModal')?.remove()" class="text-slate-400 hover:text-slate-600 p-1">✕</button>
                    </header>
                    <div class="p-3.5 flex-1 min-h-0 flex flex-col">
                        <textarea id="prExportTextarea" readonly class="w-full flex-1 min-h-[260px] bg-white border border-slate-300 rounded-xl p-3 text-xs font-mono font-bold text-slate-700 leading-relaxed focus:outline-none resize-none scrollbar-hide">${window.esc(summaryText)}</textarea>
                    </div>
                    <footer class="px-4 py-2.5 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0">
                        <button type="button" onclick="window.downloadProcurementCSV()" class="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black flex items-center gap-1 active:scale-95">
                            <i data-lucide="download" class="w-3.5 h-3.5"></i><span>下載表格</span>
                        </button>
                        <button type="button" onclick="window.copyProcurementExportText()" class="flex-1 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-xs active:scale-95">
                            <i data-lucide="copy" class="w-3.5 h-3.5"></i><span>一鍵複製統計文字</span>
                        </button>
                    </footer>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
            if (window.lucide) lucide.createIcons({ root: document.getElementById('procurementExportModal') || undefined });
        };

        window.copyProcurementExportText = async () => {
            const ta = document.getElementById('prExportTextarea');
            if (!ta) return;
            const text = ta.value || '';
            let ok = false;
            if (navigator.clipboard?.writeText) {
                try { await navigator.clipboard.writeText(text); ok = true; } catch (_) {}
            }
            if (!ok) {
                try { ta.focus(); ta.select(); ok = document.execCommand('copy'); } catch (_) { ok = false; }
            }
            window.showToast(ok ? '✅ 已複製採購統計文字！' : '⚠️ 自動複製失敗，請手動全選複製', !ok);
        };

        window.downloadProcurementCSV = () => {
            const { todayStr, enrichedAll } = window.computeProcurementAnalytics();
            if (!enrichedAll.length) return window.showToast('目前沒有可匯出的採購紀錄', true);
            const csvCell = (val) => {
                const s = String(val ?? '');
                return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
            };
            const header = ['採購日期', '物品名稱', '分類', '數量', '單位', '小單位總量', '距今天數', '距上次入貨(天)', '用完日期', '用完耗時(天)', '耗時來源', '平均日用量', '總金額', '備註'];
            const rows = enrichedAll.map(r => [
                r.buyDate,
                r.name,
                r.category || '',
                r.qty,
                r.unit,
                r.totalSubQty ? `${_prFmtNum(r.totalSubQty, 2)}${r.subUnit}` : '',
                r.daysSinceBuy !== null ? r.daysSinceBuy : '',
                r.daysSincePrevBuy !== null ? r.daysSincePrevBuy : '首次',
                r.usedUpDate || '使用中',
                r.usedUpDays !== null ? r.usedUpDays : '',
                r.usedUpMode === 'actual' ? '實測' : (r.usedUpMode === 'inferred' ? '依補貨推估' : '使用中'),
                r.dailyRate ? `${_prFmtNum(r.dailyRate, 2)}${r.unit}/天` : '',
                r.totalPrice !== null ? r.totalPrice : '',
                r.note || ''
            ].map(csvCell).join(','));
            const csv = '\uFEFF' + [header.map(csvCell).join(','), ...rows].join('\n');
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `採購紀錄_${todayStr}.csv`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            window.showToast('📥 已下載採購紀錄表格檔');
        };

        const _renderDaysSinceBadge = (days) => {
            if (days === null || days === undefined) return '—';
            if (days === 0) return '今天';
            if (days < 0) return `${Math.abs(days)} 天後`;
            return `${days} 天`;
        };

        window._buildProcurementListHtml = () => {
            const st = window._prState;
            const data = window.computeProcurementAnalytics();
            const q = String(st.searchQuery || '').trim().toLowerCase();

            const matchSearch = (rec) => {
                if (!q) return true;
                return String(rec.name || '').toLowerCase().includes(q)
                    || String(rec.unit || '').toLowerCase().includes(q)
                    || String(rec.note || '').toLowerCase().includes(q)
                    || String(rec.category || '').toLowerCase().includes(q);
            };

            if (st.viewMode === 'logs') {
                let logs = data.enrichedAll.filter(r => {
                    if (st.categoryFilter !== '全部' && (r.category || '其他') !== st.categoryFilter) return false;
                    if (st.statusFilter === 'done' && r.usedUpMode !== 'actual') return false;
                    if (st.statusFilter === 'active' && r.usedUpMode === 'actual') return false;
                    return matchSearch(r);
                });

                if (st.sortMode === 'oldest') logs = [...logs].reverse();
                else if (st.sortMode === 'name') logs = [...logs].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));

                if (!logs.length) {
                    return `<div class="py-16 text-center text-slate-400 space-y-2">
                        <i data-lucide="shopping-cart" class="w-10 h-10 mx-auto opacity-30"></i>
                        <div class="text-xs font-bold">${data.enrichedAll.length ? '找不到符合條件的採購紀錄' : '尚無採購紀錄，點擊右上角「＋ 記一筆」開始記錄'}</div>
                    </div>`;
                }

                return logs.map(r => {
                    const safeId = window.jsAttr(r.id);
                    const rateInfo = _prFormatDailyRateText(r.dailyRate, r.unit);
                    const isActualDone = r.usedUpMode === 'actual';
                    const isInferred = r.usedUpMode === 'inferred';
                    const usedLabel = isActualDone
                        ? `<span class="text-emerald-700 font-black">實測 ${r.usedUpDays} 天用完</span>`
                        : (isInferred
                            ? `<span class="text-slate-500">推估 ${r.usedUpDays} 天</span>`
                            : `<span class="text-blue-600 font-bold">使用中</span>`);
                    const intervalTxt = r.daysSincePrevBuy !== null
                        ? (r.daysSincePrevBuy === 0 ? '同日' : `隔 ${r.daysSincePrevBuy} 天`)
                        : '首次';

                    return `
                    <div class="bg-[#faf8f3] rounded-xl px-2.5 py-2 border border-[#e5dfd3] text-[11px] space-y-1">
                        <div class="flex items-center justify-between gap-1.5">
                            <div class="flex items-center gap-1.5 flex-wrap min-w-0">
                                <span class="font-black text-xs text-slate-800 truncate">${window.esc(r.name)}</span>
                                <span class="font-mono font-black text-teal-700">${window.esc(_prFormatQtyWithSub(r))}</span>
                                <span class="font-mono text-[10.5px] font-bold text-slate-500">${window.esc(r.buyDate)}</span>
                                <span class="text-[10px] font-bold text-slate-400">距今 ${_renderDaysSinceBadge(r.daysSinceBuy)}</span>
                            </div>
                            <div class="flex items-center gap-1 shrink-0">
                                ${!isActualDone ? `<button type="button" onclick="window.openProcurementUsedUpPicker('${safeId}')" class="px-1.5 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-black active:scale-95">標用完</button>` : ''}
                                <button type="button" onclick="window.openProcurementEditor('${safeId}')" class="px-1.5 py-0.5 rounded-lg bg-white hover:bg-blue-50 text-slate-600 hover:text-blue-600 border border-slate-200 text-[10px] font-bold active:scale-95">改</button>
                                <button type="button" onclick="window.deleteProcurementRecord('${safeId}')" class="px-1.5 py-0.5 rounded-lg bg-white hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-slate-200 text-[10px] font-bold active:scale-95">刪</button>
                            </div>
                        </div>
                        <div class="flex items-center flex-wrap gap-x-2.5 gap-y-0.5 text-[10.5px] font-bold text-slate-500">
                            <span>入貨間隔：${intervalTxt}</span>
                            <span>${usedLabel}</span>
                            ${r.dailyRate ? `<span class="text-teal-700 font-black">日均 ${window.esc(rateInfo.main)}${rateInfo.sub ? `（${window.esc(rateInfo.sub)}）` : ''}</span>` : ''}
                        </div>
                    </div>`;
                }).join('');
            }

            // === 主視角：物品統計總覽（清爽兩行樣式） ===
            let items = data.itemSummaries.filter(it => {
                if (st.categoryFilter !== '全部' && it.category !== st.categoryFilter) return false;
                if (st.statusFilter === 'alert' && it.alertLevel !== 'urgent' && it.alertLevel !== 'soon') return false;
                if (st.statusFilter === 'active' && it.alertLevel === 'done') return false;
                if (st.statusFilter === 'done' && it.alertLevel !== 'done') return false;
                if (!q) return true;
                return it.name.toLowerCase().includes(q)
                    || it.primaryUnit.toLowerCase().includes(q)
                    || it.category.toLowerCase().includes(q);
            });

            const alertRank = { urgent: 0, soon: 1, active: 2, done: 3 };
            if (st.sortMode === 'smart') {
                items = [...items].sort((a, b) => {
                    if (alertRank[a.alertLevel] !== alertRank[b.alertLevel]) return alertRank[a.alertLevel] - alertRank[b.alertLevel];
                    return String(b.latest.buyDate).localeCompare(String(a.latest.buyDate));
                });
            } else if (st.sortMode === 'oldest') {
                items = [...items].sort((a, b) => (b.latest.daysSinceBuy ?? -9999) - (a.latest.daysSinceBuy ?? -9999));
            } else if (st.sortMode === 'newest') {
                items = [...items].sort((a, b) => String(b.latest.buyDate).localeCompare(String(a.latest.buyDate)));
            } else if (st.sortMode === 'name') {
                items = [...items].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));
            }

            if (!items.length) {
                return `<div class="py-16 text-center text-slate-400 space-y-2">
                    <i data-lucide="package-open" class="w-10 h-10 mx-auto opacity-30"></i>
                    <div class="text-xs font-bold">${data.itemSummaries.length ? '目前篩選條件下沒有符合的物品' : '尚無採購紀錄，點擊右上角「＋ 記一筆」開始建立物品台帳'}</div>
                </div>`;
            }

            return items.map(it => {
                const safeKeyJs = window.jsAttr(it.itemKey);
                const safeNameJs = window.jsAttr(it.name);
                const safeLatestIdJs = window.jsAttr(it.latest.id);
                const isExpanded = !!st.expandedItems[it.itemKey];
                const rateInfo = _prFormatDailyRateText(it.avgDailyRate, it.primaryUnit);

                let cardBorder = 'border-[#e5dfd3]';
                let alertBadgeHtml = '';
                if (it.alertLevel === 'urgent') {
                    cardBorder = 'border-rose-300';
                    alertBadgeHtml = `<span class="px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-700 border border-rose-200 text-[9.5px] font-black">建議補貨</span>`;
                } else if (it.alertLevel === 'soon') {
                    cardBorder = 'border-amber-300';
                    alertBadgeHtml = `<span class="px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[9.5px] font-black">剩約 ${it.estRemainDays} 天</span>`;
                }

                const intervalTxt = it.lastIntervalDays !== null
                    ? (it.lastIntervalDays === 0 ? '同日' : `${it.lastIntervalDays} 天`) + (it.avgIntervalDays !== null && it.totalBatches >= 3 ? ` (均 ${_prFmtNum(it.avgIntervalDays, 1)}天)` : '')
                    : '首次';

                const statusOrUsedHtml = it.alertLevel === 'done'
                    ? `<span class="text-emerald-700 font-black">✔ ${it.avgUsedUpDays !== null ? `均 ${_prFmtNum(it.avgUsedUpDays, 1)} 天用完` : '已用完'}</span>`
                    : (it.avgUsedUpDays !== null
                        ? `<span class="${it.usedUpSource === 'actual' ? 'text-emerald-700 font-black' : 'text-slate-600'}">${it.usedUpSource === 'actual' ? '實測' : '推估'} ${_prFmtNum(it.avgUsedUpDays, 1)} 天用完</span>`
                        : `<span class="text-blue-600 font-bold">使用中</span>`);

                const remainHtml = (it.alertLevel !== 'done' && it.estRemainDays !== null)
                    ? `<span class="${it.alertLevel === 'urgent' ? 'text-rose-600 font-black' : (it.alertLevel === 'soon' ? 'text-amber-700 font-black' : 'text-emerald-700')}">${it.estRemainDays <= 0 ? `超週期 ${Math.abs(it.estRemainDays)} 天` : `預計剩 ${it.estRemainDays} 天`}</span>`
                    : '';

                const historyTimelineHtml = isExpanded
                    ? `<div class="pt-1.5 mt-1.5 border-t border-dashed border-[#e5dfd3] space-y-1.5">
                        ${it.batchesDesc.map(b => {
                            const bIdJs = window.jsAttr(b.id);
                            const bRate = _prFormatDailyRateText(b.dailyRate, b.unit);
                            const bUsedLabel = b.usedUpMode === 'actual'
                                ? `<span class="text-emerald-700 font-black">實測 ${b.usedUpDays} 天用完（${window.esc(b.usedUpDate)}）</span>`
                                : (b.usedUpMode === 'inferred'
                                    ? `<span class="text-slate-500">推估 ${b.usedUpDays} 天</span>`
                                    : `<span class="text-blue-600 font-bold">使用中</span>`);
                            return `
                            <div class="bg-[#faf8f3] rounded-xl px-2.5 py-1.5 border border-[#eae3d6] text-[11px] space-y-0.5">
                                <div class="flex items-center justify-between gap-1.5">
                                    <div class="flex items-center gap-1.5 flex-wrap min-w-0">
                                        <span class="font-mono font-black text-slate-700">${window.esc(b.buyDate)}</span>
                                        <span class="font-mono font-black text-teal-700">${window.esc(_prFormatQtyWithSub(b))}</span>
                                        <span class="text-[10px] text-slate-400 font-bold">距今 ${_renderDaysSinceBadge(b.daysSinceBuy)}</span>
                                    </div>
                                    <div class="flex items-center gap-1 shrink-0">
                                        ${b.usedUpMode !== 'actual' ? `<button type="button" onclick="window.openProcurementUsedUpPicker('${bIdJs}')" class="px-1.5 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-black">標用完</button>` : ''}
                                        <button type="button" onclick="window.openProcurementEditor('${bIdJs}')" class="px-1.5 py-0.5 rounded bg-white hover:bg-blue-50 text-slate-600 hover:text-blue-600 border border-slate-200 text-[10px] font-bold">改</button>
                                        <button type="button" onclick="window.deleteProcurementRecord('${bIdJs}')" class="px-1.5 py-0.5 rounded bg-white hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-slate-200 text-[10px] font-bold">刪</button>
                                    </div>
                                </div>
                                <div class="flex items-center flex-wrap gap-x-2.5 gap-y-0.5 text-[10px] font-bold text-slate-500">
                                    <span>入貨間隔：${b.daysSincePrevBuy !== null ? (b.daysSincePrevBuy === 0 ? '同日' : `${b.daysSincePrevBuy} 天`) : '首次'}</span>
                                    <span>${bUsedLabel}</span>
                                    ${b.dailyRate ? `<span class="text-teal-700">日均 ${window.esc(bRate.main)}</span>` : ''}
                                </div>
                            </div>`;
                        }).join('')}
                       </div>`
                    : '';

                return `
                <div onclick="window.toggleProcurementItemExpand('${safeKeyJs}')" class="bg-white rounded-xl border ${cardBorder} px-3 py-2.5 space-y-1 text-[11px] cursor-pointer hover:border-teal-300/80 transition-colors">
                    <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-1.5 flex-wrap min-w-0">
                            <span class="font-black text-[13.5px] text-slate-800 truncate">${window.esc(it.name)}</span>
                            <span class="font-mono font-black text-xs text-teal-700">${window.esc(_prFormatQtyWithSub(it.latest))}</span>
                            <span class="text-[10.5px] font-bold text-slate-400">距今 ${_renderDaysSinceBadge(it.latest.daysSinceBuy)}</span>
                            ${alertBadgeHtml}
                        </div>
                        <div class="flex items-center gap-1 shrink-0" onclick="event.stopPropagation()">
                            ${it.alertLevel !== 'done' ? `<button type="button" onclick="window.openProcurementUsedUpPicker('${safeLatestIdJs}')" class="px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/90 text-[10.5px] font-black active:scale-95">標用完</button>` : ''}
                            <button type="button" onclick="window.openProcurementEditor(null, '${safeNameJs}')" class="px-2 py-0.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[10.5px] font-black active:scale-95">＋買</button>
                        </div>
                    </div>
                    <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center flex-wrap gap-x-2.5 gap-y-0.5 text-[10.5px] font-bold text-slate-500 min-w-0">
                            <span>間隔：${intervalTxt}</span>
                            <span>${statusOrUsedHtml}</span>
                            ${it.avgDailyRate ? `<span class="text-teal-700 font-black">日均 ${window.esc(rateInfo.main)}${rateInfo.sub ? `（${window.esc(rateInfo.sub)}）` : ''}</span>` : ''}
                            ${remainHtml}
                        </div>
                        <span class="text-[10px] font-bold text-slate-400 shrink-0">${it.totalBatches}筆 ${isExpanded ? '▴' : '▾'}</span>
                    </div>
                    <div onclick="event.stopPropagation()">${historyTimelineHtml}</div>
                </div>`;
            }).join('');
        };

        window._renderProcurementListOnly = () => {
            const listEl = document.getElementById('prContentList');
            if (!listEl) return window.renderProcurementPage();
            listEl.innerHTML = window._buildProcurementListHtml();
            if (window.lucide) lucide.createIcons({ root: listEl });
        };

        window.renderProcurementPage = () => {
            window.ensureProcurementPageMounted();
            const page = $('procurementPage');
            if (!page) return;
            const st = window._prState;
            const { summary } = window.computeProcurementAnalytics();

            const prevListScroll = document.getElementById('prScrollWrap')?.scrollTop || 0;

            const statusChips = [
                { id: 'all', label: '全部' },
                ...(summary.alertCount > 0 ? [{ id: 'alert', label: `將見底 ${summary.alertCount}` }] : []),
                { id: 'active', label: '使用中' },
                { id: 'done', label: '已用完' }
            ];

            page.innerHTML = `
                <div class="px-3 pt-2.5 pb-2 bg-[#fdfbf7] border-b border-[#e8e2d6] shrink-0 space-y-2">
                    <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2 min-w-0">
                            <h2 class="text-[15px] font-black text-slate-800 tracking-wide truncate">採購紀錄</h2>
                            <span class="text-[10.5px] font-bold text-slate-400">${summary.totalItems} 項 · 本月 ${summary.monthCount} 筆</span>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                            <button type="button" onclick="window.openProcurementExportModal()" title="匯出統計與表格" class="w-8 h-8 rounded-xl bg-white hover:bg-slate-100 text-slate-600 border border-[#e5dfd3] flex items-center justify-center active:scale-95 transition-colors">
                                <i data-lucide="share" class="w-3.5 h-3.5"></i>
                            </button>
                            <button type="button" onclick="window.openProcurementEditor()" class="px-3 h-8 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black flex items-center gap-1 shadow-2xs active:scale-95 transition-colors">
                                <i data-lucide="plus" class="w-3.5 h-3.5"></i><span>記一筆</span>
                            </button>
                        </div>
                    </div>

                    <div class="flex items-center gap-1.5">
                        <div class="relative flex-1 min-w-0">
                            <i data-lucide="search" class="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"></i>
                            <input type="text" id="prSearchInput" value="${window.escAttr(st.searchQuery || '')}"
                                oninput="window.setProcurementSearch(this.value)"
                                placeholder="搜尋物品名稱或單位..."
                                class="w-full bg-white border border-[#e5dfd3] rounded-xl pl-8 pr-3 py-1.5 text-xs font-bold text-slate-800 placeholder-slate-400 focus:border-teal-500 focus:outline-none">
                        </div>
                        <div class="inline-flex bg-[#f0ebe1] p-0.5 rounded-xl border border-[#e2dacb] shrink-0">
                            <button type="button" onclick="window.setProcurementView('items')" class="px-2.5 py-1 rounded-lg text-[11px] font-black transition-all ${st.viewMode === 'items' ? 'bg-white text-teal-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'}">物品</button>
                            <button type="button" onclick="window.setProcurementView('logs')" class="px-2.5 py-1 rounded-lg text-[11px] font-black transition-all ${st.viewMode === 'logs' ? 'bg-white text-teal-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'}">流水</button>
                        </div>
                    </div>

                    <div class="flex items-center justify-between gap-1.5">
                        <div class="flex items-center gap-1 overflow-x-auto scrollbar-hide">
                            ${statusChips.map(c => `
                                <button type="button" onclick="window.setProcurementStatusFilter('${c.id}')"
                                    class="px-2.5 py-0.5 rounded-full text-[10.5px] font-black border shrink-0 transition-colors ${st.statusFilter === c.id ? (c.id === 'alert' ? 'bg-rose-600 text-white border-rose-600' : 'bg-slate-800 text-white border-slate-800') : (c.id === 'alert' ? 'bg-rose-50 text-rose-600 border-rose-200' : 'bg-white text-slate-600 border-[#e5dfd3] hover:bg-slate-50')}">${c.label}</button>
                            `).join('')}
                        </div>
                        <select onchange="window.setProcurementCategoryFilter(this.value)" class="bg-white border border-[#e5dfd3] rounded-lg px-2 py-0.5 text-[10.5px] font-bold text-slate-600 focus:outline-none shrink-0">
                            <option value="全部" ${st.categoryFilter === '全部' ? 'selected' : ''}>全部分類</option>
                            ${PROCUREMENT_CATEGORIES.map(c => `<option value="${window.escAttr(c)}" ${st.categoryFilter === c ? 'selected' : ''}>${window.esc(c)}</option>`).join('')}
                        </select>
                    </div>
                </div>

                <div id="prScrollWrap" class="flex-1 min-h-0 overflow-y-auto px-2.5 py-2.5 pb-16 space-y-2 scrollbar-hide" style="-webkit-overflow-scrolling: touch;">
                    <div id="prContentList" class="space-y-1.5">${window._buildProcurementListHtml()}</div>
                </div>`;

            const wrap = document.getElementById('prScrollWrap');
            if (wrap && prevListScroll) wrap.scrollTop = prevListScroll;
            if (window.lucide) lucide.createIcons({ root: page });
        };
