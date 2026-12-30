        // === 採購紀錄模組 (儀表板分區總覽 + 明細表格 + Excel 匯入匯出) ===
        const PROCUREMENT_CATEGORIES = ['清潔用品', '辦公室用品'];
        const PROCUREMENT_UNIT_PRESETS = ['箱', '瓶', '支', '包', '卷', '袋', '桶', '盒', '套', '對', '本', '張'];

        window.procurementRecords = (() => {
            const raw = getLocal('work_cache_procurement_records', []);
            return Array.isArray(raw) ? raw : [];
        })();

        const _prGetTodayStr = () => {
            if (typeof getTodayDateStr === 'function') return getTodayDateStr();
            if (typeof window.formatDateStrHK === 'function') return window.formatDateStrHK();
            return new Date().toISOString().slice(0, 10);
        };

        const _prInitToday = _prGetTodayStr();

        window._prState = {
            pageTab: 'dashboard',             // 'dashboard' (儀表板分區) | 'table' (明細表格)
            statusFilter: 'all',              // 'all' | 'alert' | 'pending' | 'active' | 'done'
            searchQuery: '',
            tablePeriodMode: 'all',           // 'all' (全部) | 'month' (每月) | 'year' (每年)
            tableYear: _prInitToday.slice(0, 4),
            tableMonth: _prInitToday.slice(5, 7),
            tableCategory: '全部',            // '全部' | '清潔用品' | '辦公室用品'
            tableSearch: '',
            tableEditMode: false,             // 操作開關（預設關閉，開啟後才顯示 改/刪）
            selectMode: false,                // 批量選取模式
            selectedIds: []                   // 已選取的紀錄 ID
        };

        window.ensureProcurementPageMounted = () => {
            if ($('procurementPage')) return;
            const refPage = $('patrolPage') || $('galleryPage') || $('dashboardPage');
            if (!refPage || !refPage.parentElement) return;
            const page = document.createElement('main');
            page.id = 'procurementPage';
            page.className = 'hidden flex-1 flex-col min-h-0 overflow-hidden h-full w-full bg-[#f0ebe1] relative z-10';
            refPage.parentElement.appendChild(page);
        };

        // Fail-Closed 採購權限守衛
        const _canAccessProcurement = () => {
            if (window.isAdminUnlocked?.()) return true;
            const eff = typeof window.getEffectiveTabVisibilityForCurrentUser === 'function'
                ? window.getEffectiveTabVisibilityForCurrentUser()
                : null;
            return !!(eff && eff.procurement === true);
        };

        const _requireProcurementAccess = (silent = false) => {
            if (_canAccessProcurement()) return true;
            if (!silent) window.showToast?.('🔒 此功能未開放權限', true);
            return false;
        };

        window.saveProcurementRecords = () => {
            if (!_canAccessProcurement()) return false;
            if (!Array.isArray(window.procurementRecords)) window.procurementRecords = [];
            const nowTs = Date.now();
            window._prLastSavedUpdatedAt = nowTs;
            safeSetLocal('work_cache_procurement_records', window.procurementRecords);
            syncConfig('procurement_records', {
                records: window.procurementRecords,
                updatedAt: nowTs
            });
            return true;
        };

        const _prNormalizeCategory = (rawCat, itemName = '') => {
            const c = String(rawCat || '').trim();
            if (c === '清潔用品' || c === '辦公室用品') return c;
            if (/清潔|衛生|洗|消毒|垃圾|掃|拖|耗材/.test(c)) return '清潔用品';
            if (/辦公|文具|客服|紙|筆|印|事務|日常/.test(c)) return '辦公室用品';
            const nm = String(itemName || '').trim();
            if (/醫用手套/.test(nm)) return '辦公室用品';
            if (/漂白水|哥士的|洗衣粉|大卷紙|洗手液|潔廁精|綠水|清潔劑|CIF|空氣清新|垃圾袋|洗石水|除臭|手套|毛巾|廁所刷|地刮|刮水|地掃|毛頭|毛球套|垃圾鏟|百潔布|除霉|除草|臭丸|老鼠板|烏蠅貼|老鼠刺|紙巾機芯|噴壺|噴頭/i.test(nm)) {
                return '清潔用品';
            }
            if (/影印|墨盒|A4|A3|筆|釘書|文件|檔案|夾|膠紙|膠帶|便條|碳粉|墨水|信封|計算機|筆記本|標籤紙|熱敏紙|收據紙|書架|展示架|橡根|員工|風褸|襯衫|制服|西褲|Logo|貼紙|底座|USB|VGA|轉換頭|轉插|三插|拖板|擴音器|電池|磁石貼|口罩|紗布|呼吸膜|醫護|繃帶|膠布|生理鹽水|碘伏|鎖頭|彈簧扣|雙面膠|繩|扎帶|貨架|燈|火牛|鎮流器|喉箍|喉嘴|水槍|水龍頭|T頭|水管|玻璃膠|防水膠|釘膠|雪油|WD-40|閘頂|門簾|水泥|堵漏王|礦泉水/i.test(nm)) {
                return '辦公室用品';
            }
            return '清潔用品';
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
            const qNum = Number(rec.qty) || 0;
            const unit = String(rec.unit || '個').trim();
            if (qNum <= 0) return '待到貨';
            const qStr = _prFmtNum(qNum, 2);
            const subCnt = Number(rec.subCount) || 0;
            const subUnit = String(rec.subUnit || '').trim();
            if (subCnt > 0 && subUnit) {
                const totSub = _prFmtNum(qNum * subCnt, 2);
                return `${qStr} ${unit}（共 ${totSub} ${subUnit}）`;
            }
            return `${qStr} ${unit}`;
        };

        const _prFormatShortDate = (dateStr) => {
            const s = String(dateStr || '').trim();
            if (!s) return '—';
            return s;
        };

        const _prFormatDailyRateText = (rate, unit) => {
            if (!rate || rate <= 0 || !isFinite(rate)) return { main: '待累積', sub: '' };
            const u = String(unit || '').trim();
            if (rate >= 1) {
                return { main: `${_prFmtNum(rate, 2)} ${u}/天`, sub: '' };
            }
            const daysPerOne = 1 / rate;
            return {
                main: `${_prFmtNum(rate, 2)} ${u}/天`,
                sub: `約每 ${_prFmtNum(daysPerOne, 1)} 天用 1 ${u}`
            };
        };

        const _prNormalizeRecord = (r) => {
            if (!r || typeof r !== 'object') return null;
            const name = String(r.name || '').trim();
            if (!r.id || !name) return null;

            const legacyBuy = String(r.buyDate || '').trim();
            const createdFallback = r.createdAt && typeof window.formatDateStrHK === 'function'
                ? window.formatDateStrHK(r.createdAt)
                : '';

            const fillDate = String(r.fillDate || legacyBuy || createdFallback || '').trim();
            const requestDate = String(r.requestDate || legacyBuy || fillDate || '').trim();
            const hasExplicitArrival = Object.prototype.hasOwnProperty.call(r, 'arrivalDate');
            const arrivalDate = hasExplicitArrival ? String(r.arrivalDate || '').trim() : legacyBuy;
            const effectiveDate = arrivalDate || requestDate || fillDate;
            if (!effectiveDate) return null;

            const qtyNum = Number(r.qty);
            const qty = !isNaN(qtyNum) && qtyNum >= 0 ? qtyNum : 0;
            if (qty <= 0 && arrivalDate) return null;

            const hasExplicitRemain = r.remainQty !== null && r.remainQty !== undefined && r.remainQty !== '' && !isNaN(Number(r.remainQty));
            const remainQty = hasExplicitRemain ? Math.max(0, Number(r.remainQty)) : null;

            return {
                ...r,
                name,
                category: _prNormalizeCategory(r.category, name),
                fillDate: fillDate || effectiveDate,
                requestDate: requestDate || effectiveDate,
                arrivalDate,
                buyDate: effectiveDate,
                qty,
                remainQty,
                unit: String(r.unit || '個').trim() || '個',
                usedUpDate: String(r.usedUpDate || '').trim(),
                note: String(r.note || '').trim(),
                link: String(r.link || '').trim(),
                image: String(r.image || '').trim(),
                isPendingArrival: !arrivalDate
            };
        };

        const _prSafeUrl = (raw) => {
            const s = String(raw || '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
            if (!s) return '';
            if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(s) && !/^https?:\/\//i.test(s)) return '';
            const candidate = /^https?:\/\//i.test(s) ? s : ('https://' + s);
            try {
                const parsed = new URL(candidate);
                if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
                return parsed.href;
            } catch (_) {
                return '';
            }
        };

        window.openProcurementImagePreview = (src, title = '') => {
            const safeSrc = window.sanitizeSafeImgSrc ? window.sanitizeSafeImgSrc(src) : '';
            if (!safeSrc) return;
            document.getElementById('prImagePreviewModal')?.remove();
            const modalHtml = `
            <div id="prImagePreviewModal" class="fixed inset-0 bg-black/85 backdrop-blur-xs z-[10160] flex flex-col items-center justify-center p-4" onclick="this.remove()">
                <div class="w-full max-w-[520px] flex items-center justify-between text-white mb-2 px-1" onclick="event.stopPropagation()">
                    <span class="text-xs font-bold truncate">${window.esc(title || '採購圖片')}</span>
                    <button type="button" onclick="document.getElementById('prImagePreviewModal')?.remove()" class="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer">✕</button>
                </div>
                <img src="${window.escAttr(safeSrc)}" class="max-w-full max-h-[80dvh] rounded-xl shadow-2xl object-contain bg-white/5" onclick="event.stopPropagation()">
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
        };

        window._prEditorImageData = '';

        window._prRenderEditorImagePreview = () => {
            const box = document.getElementById('prEditImagePreviewWrap');
            if (!box) return;
            const imgData = window._prEditorImageData || '';
            if (!imgData) {
                box.innerHTML = `<span class="text-[11px] font-bold text-slate-400">未選擇圖片</span>`;
                return;
            }
            box.innerHTML = `
                <div class="flex items-center gap-2">
                    <img src="${window.escAttr(imgData)}" onclick="window.openProcurementImagePreview(window._prEditorImageData, document.getElementById('prEditName')?.value || '採購圖片')" class="w-10 h-10 rounded-lg object-cover border border-slate-200 cursor-zoom-in shrink-0">
                    <button type="button" onclick="window._prClearEditorImage()" class="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-[10.5px] font-bold cursor-pointer">移除圖片</button>
                </div>`;
        };

        window._prClearEditorImage = () => {
            window._prEditorImageData = '';
            const inp = document.getElementById('prEditImageInput');
            if (inp) inp.value = '';
            window._prRenderEditorImagePreview();
        };

        window._prHandleEditorImageFile = (input) => {
            const file = input?.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (e) => {
                const img = new Image();
                img.onload = () => {
                    const maxDim = 720;
                    let w = img.width;
                    let h = img.height;
                    if (w > maxDim || h > maxDim) {
                        const scale = Math.min(maxDim / w, maxDim / h);
                        w = Math.max(1, Math.round(w * scale));
                        h = Math.max(1, Math.round(h * scale));
                    }
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, w, h);
                    ctx.drawImage(img, 0, 0, w, h);
                    window._prEditorImageData = canvas.toDataURL('image/jpeg', 0.72);
                    window._prRenderEditorImagePreview();
                };
                img.onerror = () => window.showToast('圖片讀取失敗', true);
                img.src = e.target.result;
            };
            reader.readAsDataURL(file);
        };

        const _renderDaysSinceBadge = (days) => {
            if (days === null || days === undefined) return '—';
            if (days === 0) return '今天';
            if (days < 0) return `${Math.abs(days)} 天後`;
            return `${days} 天`;
        };

        const PR_SVGS = {
            sparkleClean: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="#2f8296" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3.5 L11.6 8.4 L16.5 10 L11.6 11.6 L10 16.5 L8.4 11.6 L3.5 10 L8.4 8.4 Z" fill="#d4f0f5"/><path d="M18.5 13.5 L19.3 16 L21.8 16.8 L19.3 17.6 L18.5 20.1 L17.7 17.6 L15.2 16.8 L17.7 16 Z" fill="#cbead5"/></svg>`,
            officeClip: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="#5f598f" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="16" rx="3" fill="#ebe8f9"/><path d="M8.5 9 H15.5 M8.5 13 H15.5 M8.5 17 H12.5"/></svg>`,
            wmClean: `<svg class="w-12 h-12 doodle-wm" viewBox="0 0 48 48" fill="none" stroke="#3d9fb3" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 8 L23 17 L32 20 L23 23 L20 32 L17 23 L8 20 L17 17 Z" fill="#d4f0f5"/><circle cx="35" cy="34" r="5" fill="#ccecd7"/></svg>`,
            wmOffice: `<svg class="w-12 h-12 doodle-wm" viewBox="0 0 48 48" fill="none" stroke="#7c73b5" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="11" y="9" width="26" height="30" rx="5" fill="#e9e6f7"/><path d="M17 18 H31 M17 24 H31 M17 30 H25"/></svg>`,
            wmAlert: `<svg class="w-12 h-12 doodle-wm" viewBox="0 0 48 48" fill="none" stroke="#d6894b" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="24" r="15" fill="#fdecd6"/><path d="M24 16 V26 M24 31.5 V32"/></svg>`
        };

        let _prAnalyticsCacheKey = '';
        let _prAnalyticsCacheVal = null;

        window.computeProcurementAnalytics = (recordsInput = null, todayOverride = '') => {
            const todayStr = todayOverride || _prGetTodayStr();
            const curMonthPrefix = todayStr.slice(0, 7);
            const rawList = Array.isArray(recordsInput) ? recordsInput : (Array.isArray(window.procurementRecords) ? window.procurementRecords : []);

            // 當使用全域 procurementRecords 時，以輕量簽章快取分析結果，避免切換分頁/搜尋/開關操作按鈕重複全量重算
            let cacheKey = '';
            if (!Array.isArray(recordsInput)) {
                let sig = `${todayStr}|${rawList.length}`;
                for (let i = 0; i < rawList.length; i++) {
                    const r = rawList[i];
                    if (r) sig += `|${r.id}:${r.updatedAt || r.createdAt || 0}:${r.remainQty ?? r.remainingQty ?? ''}:${r.qty ?? ''}:${r.usedUpDate || ''}:${r.arrivedAt || ''}`;
                }
                cacheKey = sig;
                if (_prAnalyticsCacheKey === cacheKey && _prAnalyticsCacheVal) {
                    return _prAnalyticsCacheVal;
                }
            }

            const validList = rawList.map(_prNormalizeRecord).filter(Boolean);

            // 依「分類 + 物品名」分組，避免同名物品跨分類混淆
            const groupMap = new Map();
            validList.forEach(r => {
                const key = `${r.category}::${_prNormKey(r.name)}`;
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

                const arrivedAsc = sortedAsc.filter(b => !b.isPendingArrival && b.qty > 0);
                const latestArrivedRaw = arrivedAsc.length ? arrivedAsc[arrivedAsc.length - 1] : sortedAsc[sortedAsc.length - 1];
                const primaryUnit = String(latestArrivedRaw.unit || '個').trim();
                const primarySubUnit = String(latestArrivedRaw.subUnit || '').trim();

                const arrivedIndexMap = new Map();
                arrivedAsc.forEach((rec, i) => arrivedIndexMap.set(rec.id, i));

                const batches = sortedAsc.map((rec) => {
                    const arrIdx = arrivedIndexMap.has(rec.id) ? arrivedIndexMap.get(rec.id) : -1;
                    const prevArr = arrIdx > 0 ? arrivedAsc[arrIdx - 1] : null;
                    const nextArr = (arrIdx >= 0 && arrIdx < arrivedAsc.length - 1) ? arrivedAsc[arrIdx + 1] : null;

                    const qty = Number(rec.qty) || 0;
                    const unit = String(rec.unit || '個').trim();
                    const subCount = Number(rec.subCount) > 0 ? Number(rec.subCount) : null;
                    const subUnit = subCount ? String(rec.subUnit || '').trim() : '';
                    const totalSubQty = (subCount && subUnit) ? qty * subCount : null;

                    const daysSinceBuy = _prDiffDays(rec.buyDate, todayStr);
                    const daysSincePrevBuy = prevArr ? _prDiffDays(prevArr.buyDate, rec.buyDate) : null;
                    const deliveryDays = (rec.requestDate && rec.arrivalDate) ? _prDiffDays(rec.requestDate, rec.arrivalDate) : null;

                    let usedUpDays = null;
                    let usedUpMode = rec.isPendingArrival ? 'pending' : 'active'; // 'pending' | 'actual' | 'inferred' | 'active'
                    if (!rec.isPendingArrival) {
                        if (rec.usedUpDate) {
                            const d = _prDiffDays(rec.buyDate, rec.usedUpDate);
                            usedUpDays = d !== null ? Math.max(1, d) : null;
                            usedUpMode = 'actual';
                        } else if (nextArr) {
                            const gapToNext = _prDiffDays(rec.buyDate, nextArr.buyDate);
                            if (gapToNext !== null && gapToNext > 0) {
                                usedUpDays = gapToNext;
                                usedUpMode = 'inferred';
                            }
                        }
                    }

                    const dailyRate = (usedUpDays && usedUpDays > 0 && qty > 0) ? (qty / usedUpDays) : null;
                    const subDailyRate = (usedUpDays && usedUpDays > 0 && totalSubQty) ? (totalSubQty / usedUpDays) : null;
                    const totalPrice = (rec.totalPrice !== null && rec.totalPrice !== undefined && rec.totalPrice !== '' && !isNaN(Number(rec.totalPrice)))
                        ? Number(rec.totalPrice)
                        : null;
                    const unitMismatch = unit !== primaryUnit;

                    return {
                        ...rec,
                        itemKey,
                        qty,
                        unit,
                        subCount,
                        subUnit,
                        totalSubQty,
                        totalPrice,
                        daysSinceBuy,
                        daysSincePrevBuy,
                        deliveryDays,
                        usedUpDays,
                        usedUpMode,
                        dailyRate,
                        subDailyRate,
                        unitMismatch
                    };
                });

                batches.forEach(b => enrichedAll.push(b));

                const latest = batches[batches.length - 1];
                const arrivedBatches = batches.filter(b => !b.isPendingArrival && b.qty > 0);
                const latestArrived = arrivedBatches.length ? arrivedBatches[arrivedBatches.length - 1] : latest;
                const pendingCount = batches.filter(b => b.isPendingArrival).length;

                const intervals = arrivedBatches
                    .map(b => b.daysSincePrevBuy)
                    .filter(v => v !== null && v > 0);
                const lastIntervalDays = arrivedBatches.length >= 2 ? arrivedBatches[arrivedBatches.length - 1].daysSincePrevBuy : null;
                const avgIntervalDays = intervals.length
                    ? intervals.reduce((s, v) => s + v, 0) / intervals.length
                    : null;

                const actualUsedBatches = arrivedBatches.filter(b => b.usedUpMode === 'actual' && b.usedUpDays > 0);
                const inferredUsedBatches = arrivedBatches.filter(b => b.usedUpMode === 'inferred' && b.usedUpDays > 0);
                const rateSourceBatches = actualUsedBatches.length ? actualUsedBatches : inferredUsedBatches;
                const usedUpSource = actualUsedBatches.length ? 'actual' : (inferredUsedBatches.length ? 'inferred' : 'none');

                const avgUsedUpDays = rateSourceBatches.length
                    ? rateSourceBatches.reduce((s, b) => s + b.usedUpDays, 0) / rateSourceBatches.length
                    : null;

                const sameUnitRateBatches = rateSourceBatches.filter(b => b.unit === primaryUnit);
                let avgDailyRate = null;
                if (sameUnitRateBatches.length) {
                    const totQ = sameUnitRateBatches.reduce((s, b) => s + b.qty, 0);
                    const totD = sameUnitRateBatches.reduce((s, b) => s + b.usedUpDays, 0);
                    if (totD > 0) avgDailyRate = totQ / totD;
                }

                let avgSubDailyRate = null;
                if (primarySubUnit) {
                    const sameSubBatches = rateSourceBatches.filter(b => b.subUnit === primarySubUnit && b.totalSubQty > 0);
                    if (sameSubBatches.length) {
                        const totSQ = sameSubBatches.reduce((s, b) => s + b.totalSubQty, 0);
                        const totSD = sameSubBatches.reduce((s, b) => s + b.usedUpDays, 0);
                        if (totSD > 0) avgSubDailyRate = totSQ / totSD;
                    }
                }

                let estDaysTotal = null;
                let estRemainDays = null;
                let progressPct = null;
                let alertLevel = 'active'; // 'pending' | 'done' | 'urgent' | 'soon' | 'active'

                if (latest.isPendingArrival) {
                    alertLevel = 'pending';
                } else if (latestArrived.usedUpMode === 'actual') {
                    alertLevel = 'done';
                    progressPct = 100;
                } else {
                    if (avgDailyRate && avgDailyRate > 0) {
                        estDaysTotal = latestArrived.qty / avgDailyRate;
                    } else if (avgSubDailyRate && avgSubDailyRate > 0 && latestArrived.totalSubQty) {
                        estDaysTotal = latestArrived.totalSubQty / avgSubDailyRate;
                    } else if (avgUsedUpDays && avgUsedUpDays > 0) {
                        estDaysTotal = avgUsedUpDays;
                    } else if (avgIntervalDays && avgIntervalDays > 0) {
                        estDaysTotal = avgIntervalDays;
                    }

                    if (estDaysTotal && estDaysTotal > 0 && latestArrived.daysSinceBuy !== null) {
                        const elapsed = Math.max(0, latestArrived.daysSinceBuy);
                        estRemainDays = Math.round(estDaysTotal - elapsed);
                        progressPct = Math.min(100, Math.max(0, Math.round((elapsed / estDaysTotal) * 100)));
                        if (estRemainDays <= 0) alertLevel = 'urgent';
                        else if (estRemainDays <= 3 || progressPct >= 85) alertLevel = 'soon';
                    }
                }

                const monthBatches = batches.filter(b => String(b.buyDate || '').startsWith(curMonthPrefix));
                const totalArrivedQty = arrivedBatches
                    .filter(b => b.unit === primaryUnit)
                    .reduce((s, b) => s + b.qty, 0);

                // 計算物品目前剩餘數量（優先採用手動設定的剩餘量；歷史無手動設定時以最新一批到貨量計，避免歷史累計膨脹）
                let remainingQty = 0;
                arrivedBatches.forEach((b, idx) => {
                    let bRemain = 0;
                    if (b.remainQty !== null && b.remainQty !== undefined) {
                        bRemain = b.remainQty;
                    } else if (b.usedUpMode === 'actual') {
                        bRemain = 0;
                    } else if (idx === arrivedBatches.length - 1) {
                        bRemain = b.qty;
                    }
                    b.effectiveRemainQty = bRemain;
                    remainingQty += bRemain;
                });
                remainingQty = Number(remainingQty.toFixed(2));

                const batchesDesc = [...batches].reverse();
                const latestLink = batchesDesc.find(b => b.link)?.link || '';
                const latestImage = batchesDesc.find(b => b.image)?.image || '';

                itemSummaries.push({
                    itemKey,
                    name: latest.name,
                    category: latest.category,
                    primaryUnit,
                    primarySubUnit,
                    remainingQty,
                    latest,
                    latestArrived,
                    latestLink,
                    latestImage,
                    batchesDesc,
                    totalBatches: batches.length,
                    pendingCount,
                    totalArrivedQty,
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
                    alertLevel
                });
            });

            enrichedAll.sort((a, b) => {
                const cmp = String(b.buyDate).localeCompare(String(a.buyDate));
                if (cmp !== 0) return cmp;
                const cmpReq = String(b.requestDate || '').localeCompare(String(a.requestDate || ''));
                if (cmpReq !== 0) return cmpReq;
                return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0);
            });

            const monthRecords = enrichedAll.filter(r => String(r.buyDate || '').startsWith(curMonthPrefix));
            const cleanItems = itemSummaries.filter(it => it.category === '清潔用品');
            const officeItems = itemSummaries.filter(it => it.category === '辦公室用品');
            const cleanMonthCount = monthRecords.filter(r => r.category === '清潔用品').length;
            const officeMonthCount = monthRecords.filter(r => r.category === '辦公室用品').length;
            const alertItems = itemSummaries.filter(it => it.alertLevel === 'urgent' || it.alertLevel === 'soon');
            const pendingRecords = enrichedAll.filter(r => r.isPendingArrival);

            const analyticsResult = {
                todayStr,
                enrichedAll,
                itemSummaries,
                summary: {
                    totalRecords: enrichedAll.length,
                    totalItems: itemSummaries.length,
                    cleanItemCount: cleanItems.length,
                    officeItemCount: officeItems.length,
                    cleanMonthCount,
                    officeMonthCount,
                    alertCount: alertItems.length,
                    pendingCount: pendingRecords.length,
                    monthCount: monthRecords.length
                }
            };
            if (cacheKey) {
                _prAnalyticsCacheKey = cacheKey;
                _prAnalyticsCacheVal = analyticsResult;
            }
            return analyticsResult;
        };

        // === 狀態切換與篩選控制 ===
        window.setProcurementPageTab = (tab) => {
            const nextTab = tab === 'table' ? 'table' : 'dashboard';
            if (window._prState.pageTab === nextTab && document.getElementById('prBodyContainer')) return;
            window._prState.pageTab = nextTab;
            const tabDash = document.getElementById('prTabBtnDashboard');
            const tabTable = document.getElementById('prTabBtnTable');
            const searchInp = document.getElementById('prSearchInput');
            if (tabDash && tabTable && document.getElementById('prBodyContainer')) {
                tabDash.className = `px-3 py-1 rounded-lg text-[11.5px] font-black transition-colors cursor-pointer flex items-center gap-1 ${nextTab === 'dashboard' ? 'bg-white text-teal-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'}`;
                tabTable.className = `px-3 py-1 rounded-lg text-[11.5px] font-black transition-colors cursor-pointer flex items-center gap-1 ${nextTab === 'table' ? 'bg-white text-teal-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'}`;
                if (searchInp) {
                    searchInp.value = nextTab === 'table' ? (window._prState.tableSearch || '') : (window._prState.searchQuery || '');
                    searchInp.setAttribute('oninput', nextTab === 'table' ? 'window.setProcurementTableSearch(this.value)' : 'window.setProcurementSearch(this.value)');
                }
                window._renderProcurementBodyOnly();
                return;
            }
            window.renderProcurementPage();
        };

        window.setProcurementStatusFilter = (st) => {
            window._prState.statusFilter = st || 'all';
            window._renderProcurementBodyOnly();
        };

        window._prSearchTimer = null;
        window.setProcurementSearch = (val) => {
            window._prState.searchQuery = String(val || '');
            clearTimeout(window._prSearchTimer);
            window._prSearchTimer = setTimeout(() => {
                window._renderProcurementBodyOnly();
            }, 150);
        };

        window.scrollToProcurementSection = (cat) => {
            const targetId = cat === '辦公室用品' ? 'prSectionOffice' : 'prSectionClean';
            const el = document.getElementById(targetId);
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        };

        window.setProcurementTablePeriodMode = (mode) => {
            window._prState.tablePeriodMode = (mode === 'year' || mode === 'all') ? mode : 'month';
            window._renderProcurementBodyOnly();
        };

        window.setProcurementTableYear = (year) => {
            window._prState.tableYear = String(year || _prGetTodayStr().slice(0, 4));
            window._renderProcurementBodyOnly();
        };

        window.setProcurementTableMonth = (month) => {
            window._prState.tableMonth = String(month || '01').padStart(2, '0');
            window._renderProcurementBodyOnly();
        };

        window.stepProcurementTablePeriod = (delta) => {
            const st = window._prState;
            let y = parseInt(st.tableYear, 10) || parseInt(_prGetTodayStr().slice(0, 4), 10);
            let m = parseInt(st.tableMonth, 10) || parseInt(_prGetTodayStr().slice(5, 7), 10);
            if (st.tablePeriodMode === 'year') {
                y += delta;
            } else {
                m += delta;
                while (m < 1) { m += 12; y -= 1; }
                while (m > 12) { m -= 12; y += 1; }
            }
            st.tableYear = String(y);
            st.tableMonth = String(m).padStart(2, '0');
            window._renderProcurementBodyOnly();
        };

        window.setProcurementTableCategory = (cat) => {
            window._prState.tableCategory = (cat === '清潔用品' || cat === '辦公室用品') ? cat : '全部';
            window._renderProcurementBodyOnly();
        };

        window._prTableSearchTimer = null;
        window.setProcurementTableSearch = (val) => {
            window._prState.tableSearch = String(val || '');
            clearTimeout(window._prTableSearchTimer);
            window._prTableSearchTimer = setTimeout(() => {
                window._renderProcurementBodyOnly();
            }, 150);
        };

        const _prGetFilteredTableRows = (enrichedAll) => {
            const st = window._prState;
            const q = String(st.tableSearch || '').trim().toLowerCase();
            const ymPrefix = `${st.tableYear}-${st.tableMonth}`;
            const yPrefix = `${st.tableYear}-`;

            return (enrichedAll || []).filter(r => {
                if (st.tableCategory !== '全部' && r.category !== st.tableCategory) return false;
                const dateKey = String(r.arrivalDate || r.requestDate || r.fillDate || r.buyDate || '');
                if (st.tablePeriodMode === 'month' && !dateKey.startsWith(ymPrefix)) return false;
                if (st.tablePeriodMode === 'year' && !dateKey.startsWith(yPrefix)) return false;
                if (q) {
                    const hit = r.name.toLowerCase().includes(q)
                        || r.unit.toLowerCase().includes(q)
                        || r.note.toLowerCase().includes(q)
                        || r.category.toLowerCase().includes(q);
                    if (!hit) return false;
                }
                return true;
            });
        };

        // === 標記到貨 / 標記用完 / 刪除 ===
        window.openProcurementArrivalPicker = (recId) => {
            const rec = (window.procurementRecords || []).find(r => r.id === recId);
            if (!rec) return;
            const norm = _prNormalizeRecord(rec);
            document.getElementById('prArrivalModal')?.remove();
            const todayStr = _prGetTodayStr();
            const modalHtml = `
            <div id="prArrivalModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[10130] flex items-center justify-center p-4" onclick="if(event.target===this)this.remove()">
                <div class="bg-white rounded-2xl p-4 w-full max-w-[330px] shadow-2xl border border-slate-200 space-y-3 animate-pop-in" onclick="event.stopPropagation()">
                    <div class="flex items-center justify-between border-b border-slate-100 pb-2">
                        <h3 class="text-sm font-black text-slate-800">確認到貨資料</h3>
                        <button type="button" onclick="document.getElementById('prArrivalModal')?.remove()" class="text-slate-400 hover:text-slate-600 p-1">✕</button>
                    </div>
                    <div class="text-xs font-bold text-slate-600 bg-slate-50 rounded-xl p-2.5 border border-slate-200/80">
                        <div class="font-black text-slate-800">${window.esc(norm.name)}</div>
                        <div class="text-[11px] text-slate-500 mt-0.5">申請日期：${window.esc(norm.requestDate || '—')}</div>
                    </div>
                    <div class="grid grid-cols-2 gap-2">
                        <div>
                            <label class="text-[11px] font-bold text-slate-500 block mb-1">到貨數量</label>
                            <input type="number" id="prArrivalQtyInput" step="any" min="0.01" inputmode="decimal" value="${window.escAttr(norm.qty > 0 ? norm.qty : 1)}" class="w-full border border-slate-300 rounded-xl p-2 text-sm font-mono font-black text-center focus:border-teal-500 focus:outline-none">
                        </div>
                        <div>
                            <label class="text-[11px] font-bold text-slate-500 block mb-1">單位</label>
                            <input type="text" id="prArrivalUnitInput" value="${window.escAttr(norm.unit)}" class="w-full border border-slate-300 rounded-xl p-2 text-sm font-bold text-center focus:border-teal-500 focus:outline-none">
                        </div>
                    </div>
                    <div>
                        <label class="text-[11px] font-bold text-slate-500 block mb-1">到貨日期</label>
                        <input type="date" id="prArrivalDateInput" value="${window.escAttr(norm.arrivalDate || todayStr)}" class="w-full border border-slate-300 rounded-xl p-2 text-sm font-mono font-bold text-center focus:border-teal-500 focus:outline-none">
                    </div>
                    <div class="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100">
                        <button type="button" onclick="document.getElementById('prArrivalModal')?.remove()" class="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold">取消</button>
                        <button type="button" onclick="window.confirmProcurementArrival('${window.jsAttr(rec.id)}')" class="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black">確認到貨</button>
                    </div>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
        };

        window.confirmProcurementArrival = (recId) => {
            if (!_requireProcurementAccess()) return;
            const rec = (window.procurementRecords || []).find(r => r.id === recId);
            if (!rec) return;
            const qty = parseFloat($('prArrivalQtyInput')?.value);
            const unit = ($('prArrivalUnitInput')?.value || '').trim() || rec.unit || '個';
            const arrivalDate = ($('prArrivalDateInput')?.value || '').trim();
            if (isNaN(qty) || qty <= 0) return window.showToast('請輸入大於 0 的到貨數量', true);
            if (!arrivalDate) return window.showToast('請選擇到貨日期', true);

            rec.qty = qty;
            rec.remainQty = qty;
            rec.unit = unit;
            rec.arrivalDate = arrivalDate;
            rec.buyDate = arrivalDate;
            rec.updatedAt = Date.now();
            window.saveProcurementRecords();
            document.getElementById('prArrivalModal')?.remove();
            window.renderProcurementPage();
            if (window._prOpenedDetailKey) window.openProcurementItemDetailModal(window._prOpenedDetailKey);
            window.showToast(`✅ 已確認「${rec.name}」到貨（${_prFmtNum(qty, 2)} ${unit}）`);
        };

        window.setProcurementItemRemainQty = (itemKey, nextQty) => {
            if (!_requireProcurementAccess()) return;
            const safeQty = Math.max(0, Number((parseFloat(nextQty) || 0).toFixed(2)));
            const matched = [];
            (window.procurementRecords || []).forEach(rec => {
                const norm = _prNormalizeRecord(rec);
                if (!norm) return;
                if (`${norm.category}::${_prNormKey(norm.name)}` === itemKey && !norm.isPendingArrival) {
                    matched.push({ raw: rec, norm });
                }
            });
            if (!matched.length) {
                window.showToast('此物品尚無已到貨紀錄，請先確認到貨', true);
                return;
            }
            matched.sort((a, b) => {
                const cmp = String(a.norm.buyDate).localeCompare(String(b.norm.buyDate));
                if (cmp !== 0) return cmp;
                return (Number(a.raw.createdAt) || 0) - (Number(b.raw.createdAt) || 0);
            });
            const nowTs = Date.now();
            matched.forEach((m, idx) => {
                if (idx === matched.length - 1) {
                    m.raw.remainQty = safeQty;
                    if (safeQty > 0 && m.raw.usedUpDate) m.raw.usedUpDate = '';
                } else {
                    m.raw.remainQty = 0;
                }
                m.raw.updatedAt = nowTs;
            });
            window.saveProcurementRecords();
            if (window._prOpenedDetailKey === itemKey) {
                const remainInp = document.getElementById('prDetailRemainInput');
                if (remainInp && remainInp.value !== _prFmtNum(safeQty, 2)) remainInp.value = _prFmtNum(safeQty, 2);
                window._renderProcurementBodyOnly();
                return;
            }
            window.renderProcurementPage();
        };

        window.adjustProcurementItemRemainQty = (itemKey, delta) => {
            if (!_requireProcurementAccess()) return;
            const it = window.computeProcurementAnalytics().itemSummaries.find(x => x.itemKey === itemKey);
            if (!it) return;
            window.setProcurementItemRemainQty(itemKey, Math.max(0, (Number(it.remainingQty) || 0) + Number(delta || 0)));
        };

        window.markProcurementUsedUp = (recId, dateStr = '') => {
            if (!_requireProcurementAccess()) return;
            const rec = (window.procurementRecords || []).find(r => r.id === recId);
            if (!rec) return;
            const norm = _prNormalizeRecord(rec);
            const targetDate = dateStr || _prGetTodayStr();
            const baseDate = norm.arrivalDate || norm.buyDate;
            if (baseDate && targetDate < baseDate) {
                window.showToast(`⚠️ 用完日期不可早於到貨日期（${baseDate}）`, true);
                return;
            }
            rec.usedUpDate = targetDate;
            rec.remainQty = 0;
            rec.updatedAt = Date.now();
            window.saveProcurementRecords();
            const days = Math.max(1, _prDiffDays(baseDate, targetDate) || 1);
            window.renderProcurementPage();
            if (window._prOpenedDetailKey) window.openProcurementItemDetailModal(window._prOpenedDetailKey);
            window.showToast(`✅ 已標記「${rec.name}」用完（共用了 ${days} 天）`);
        };

        window.clearProcurementUsedUp = (recId) => {
            if (!_requireProcurementAccess()) return;
            const rec = (window.procurementRecords || []).find(r => r.id === recId);
            if (!rec) return;
            rec.usedUpDate = '';
            rec.remainQty = Number(rec.qty) || 0;
            rec.updatedAt = Date.now();
            window.saveProcurementRecords();
            window.renderProcurementPage();
            if (window._prOpenedDetailKey) window.openProcurementItemDetailModal(window._prOpenedDetailKey);
            window.showToast(`↩️ 已將「${rec.name}」恢復為使用中`);
        };

        window.openProcurementUsedUpPicker = (recId) => {
            if (!_requireProcurementAccess()) return;
            const rec = (window.procurementRecords || []).find(r => r.id === recId);
            if (!rec) return;
            const norm = _prNormalizeRecord(rec);
            document.getElementById('prUsedUpModal')?.remove();
            const todayStr = _prGetTodayStr();
            const defaultVal = norm.usedUpDate || todayStr;
            const baseDate = norm.arrivalDate || norm.buyDate;
            const modalHtml = `
            <div id="prUsedUpModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[10130] flex items-center justify-center p-4" onclick="if(event.target===this)this.remove()">
                <div class="bg-white rounded-2xl p-4 w-full max-w-[320px] shadow-2xl border border-slate-200 space-y-3 animate-pop-in" onclick="event.stopPropagation()">
                    <div class="flex items-center justify-between border-b border-slate-100 pb-2">
                        <h3 class="text-sm font-black text-slate-800">設定用完日期</h3>
                        <button type="button" onclick="document.getElementById('prUsedUpModal')?.remove()" class="text-slate-400 hover:text-slate-600 p-1">✕</button>
                    </div>
                    <div class="text-xs font-bold text-slate-600 bg-slate-50 rounded-xl p-2.5 border border-slate-200/80">
                        <div class="font-black text-slate-800">${window.esc(norm.name)}（${window.esc(_prFormatQtyWithSub(norm))}）</div>
                        <div class="text-[11px] text-slate-500 mt-0.5">到貨日期：${window.esc(baseDate || '—')}</div>
                    </div>
                    <div>
                        <label class="text-[11px] font-bold text-slate-500 block mb-1">實際用完日期</label>
                        <input type="date" id="prUsedUpDateInput" value="${window.escAttr(defaultVal)}" min="${window.escAttr(baseDate)}" class="w-full border border-slate-300 rounded-xl p-2 text-sm font-mono font-bold text-center focus:border-emerald-500 focus:outline-none">
                    </div>
                    <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                        ${norm.usedUpDate ? `<button type="button" onclick="document.getElementById('prUsedUpModal')?.remove(); window.clearProcurementUsedUp('${window.jsAttr(rec.id)}');" class="px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-xs font-black">改回使用中</button>` : '<div></div>'}
                        <div class="flex items-center gap-1.5">
                            <button type="button" onclick="document.getElementById('prUsedUpModal')?.remove()" class="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold">取消</button>
                            <button type="button" onclick="const v=document.getElementById('prUsedUpDateInput')?.value; if(v){ document.getElementById('prUsedUpModal')?.remove(); window.markProcurementUsedUp('${window.jsAttr(rec.id)}', v); }" class="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black">儲存</button>
                        </div>
                    </div>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
        };

        window.toggleProcurementRecordCategory = (recId) => {
            if (!_requireProcurementAccess()) return;
            const rec = (window.procurementRecords || []).find(r => r.id === recId);
            if (!rec) return;
            const norm = _prNormalizeRecord(rec);
            const curCat = norm ? norm.category : _prNormalizeCategory(rec.category, rec.name);
            const nextCat = curCat === '清潔用品' ? '辦公室用品' : '清潔用品';
            rec.category = nextCat;
            rec.updatedAt = Date.now();
            window.saveProcurementRecords();
            window.renderProcurementPage();
            if (window._prOpenedDetailKey) {
                const refreshed = window.computeProcurementAnalytics().itemSummaries.find(i => i.itemKey === window._prOpenedDetailKey);
                if (refreshed) window.openProcurementItemDetailModal(window._prOpenedDetailKey);
                else window.closeProcurementItemDetailModal();
            }
            window.showToast(`🔄 已將「${rec.name}」切換為${nextCat}`);
        };

        window.toggleProcurementItemCategory = (itemKey) => {
            if (!_requireProcurementAccess()) return;
            const parts = String(itemKey || '').split('::');
            if (parts.length < 2) return;
            const curCat = parts[0];
            const nextCat = curCat === '清潔用品' ? '辦公室用品' : '清潔用品';
            let itemName = '';
            let changed = 0;
            const nowTs = Date.now();
            (window.procurementRecords || []).forEach(rec => {
                const norm = _prNormalizeRecord(rec);
                if (!norm) return;
                if (`${norm.category}::${_prNormKey(norm.name)}` === itemKey) {
                    rec.category = nextCat;
                    rec.updatedAt = nowTs;
                    itemName = norm.name;
                    changed += 1;
                }
            });
            if (!changed) return;
            window.saveProcurementRecords();
            const nextKey = `${nextCat}::${parts.slice(1).join('::')}`;
            window.renderProcurementPage();
            if (window._prOpenedDetailKey === itemKey) {
                window.openProcurementItemDetailModal(nextKey);
            }
            window.showToast(`🔄 已將「${itemName}」（共 ${changed} 筆）切換為${nextCat}`);
        };

        window.deleteProcurementRecord = (recId) => {
            if (!_requireProcurementAccess()) return;
            const rec = (window.procurementRecords || []).find(r => r.id === recId);
            if (!rec) return;
            const norm = _prNormalizeRecord(rec) || rec;
            window.showConfirm(
                '刪除採購紀錄',
                `確定要刪除「${norm.name}」（${norm.arrivalDate || norm.requestDate || norm.fillDate} · ${_prFormatQtyWithSub(norm)}）嗎？`,
                () => {
                    window.procurementRecords = (window.procurementRecords || []).filter(r => r.id !== recId);
                    window.saveProcurementRecords();
                    window.writeGalleryLog?.('刪除採購紀錄', norm.name);
                    document.getElementById('procurementEditModal')?.remove();
                    window.renderProcurementPage();
                    if (window._prOpenedDetailKey) {
                        const refreshed = window.computeProcurementAnalytics().itemSummaries.find(i => i.itemKey === window._prOpenedDetailKey);
                        if (refreshed) window.openProcurementItemDetailModal(window._prOpenedDetailKey);
                        else window.closeProcurementItemDetailModal();
                    }
                    window.showToast('🗑️ 已刪除該筆採購紀錄');
                }
            );
        };

        window.clearAllProcurementRecords = () => {
            if (!_requireProcurementAccess()) return;
            const total = Array.isArray(window.procurementRecords) ? window.procurementRecords.length : 0;
            if (!total) {
                window.showToast('目前沒有任何採購紀錄');
                return;
            }
            if (typeof window.openAdminAuthModal !== 'function') {
                return window.showToast?.('🔒 無法驗證管理員身分，已中止清空', true);
            }
            window.openAdminAuthModal({
                title: '管理員驗證（清空全部採購紀錄）',
                forcePrompt: true,
                onSuccess: () => {
                    window.showConfirm(
                        '清空全部採購紀錄',
                        `確定要清空全部 ${total} 筆採購紀錄嗎？清空後會同步更新至雲端且無法復原，建議先匯出備份。`,
                        () => {
                            window.procurementRecords = [];
                            window.saveProcurementRecords();
                            window.writeGalleryLog?.('清空全部採購紀錄', `共 ${total} 筆`);
                            window._prOpenedDetailKey = '';
                            ['procurementEditModal', 'prItemDetailModal', 'prUsedUpModal', 'prArrivalModal'].forEach(id => {
                                document.getElementById(id)?.remove();
                            });
                            window.renderProcurementPage();
                            window.showToast(`🧹 已清空全部 ${total} 筆採購紀錄`);
                        }
                    );
                }
            });
        };

        // === 單一物品明細彈窗（從儀表板卡片點入） ===
        window._prOpenedDetailKey = '';

        window.closeProcurementItemDetailModal = () => {
            window._prOpenedDetailKey = '';
            document.getElementById('prItemDetailModal')?.remove();
        };

        window.openProcurementItemDetailModal = (itemKey) => {
            const existingModal = document.getElementById('prItemDetailModal');
            const isFirstOpen = !existingModal;
            const prevTableScroll = existingModal ? (existingModal.querySelector('[data-pr-detail-scroll]')?.scrollTop || 0) : 0;
            const data = window.computeProcurementAnalytics();
            const it = data.itemSummaries.find(x => x.itemKey === itemKey);
            if (!it) {
                existingModal?.remove();
                window._prOpenedDetailKey = '';
                return;
            }
            window._prOpenedDetailKey = itemKey;
            const isClean = it.category === '清潔用品';
            const safeKeyJs = window.jsAttr(it.itemKey);
            const safeNameJs = window.jsAttr(it.name);
            const safeCatJs = window.jsAttr(it.category);

            const latestHref = _prSafeUrl(it.latestLink);
            const mediaBarHtml = (it.latestImage || latestHref)
                ? `<div class="px-4 py-2 bg-[#faf8f4] border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
                    <div class="flex items-center gap-2 min-w-0">
                        ${it.latestImage ? `<img src="${window.escAttr(it.latestImage)}" onclick="window.openProcurementImagePreview(this.src, '${safeNameJs}')" class="w-10 h-10 rounded-lg object-cover border border-slate-200 cursor-zoom-in shrink-0" title="點擊放大檢視">` : ''}
                        ${latestHref ? `<a href="${window.escAttr(latestHref)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-bold truncate"><i data-lucide="external-link" class="w-3 h-3 shrink-0"></i><span class="truncate">開啟購買連結</span></a>` : ''}
                    </div>
                   </div>`
                : '';

            const batchesRowsHtml = it.batchesDesc.map((b, idx) => {
                const bIdJs = window.jsAttr(b.id);
                const qtyText = b.qty > 0 ? _prFmtNum(b.qty, 2) : '—';
                const unitText = b.unit || '—';
                const bHref = _prSafeUrl(b.link);
                const arrCellHtml = b.isPendingArrival
                    ? `<button type="button" onclick="window.openProcurementArrivalPicker('${bIdJs}')" class="px-1.5 py-[1px] rounded-full bg-purple-100 hover:bg-purple-200 text-purple-700 text-[10px] font-black leading-tight cursor-pointer">待到貨</button>`
                    : `<span class="font-mono text-[11px] font-bold text-slate-600 leading-none">${window.esc(b.arrivalDate)}</span>`;

                return `
                <tr class="border-t border-[#e5dfd3] odd:bg-white even:bg-[#faf8f3] hover:bg-teal-50/40 transition-colors">
                    <td class="px-1.5 py-1 text-center font-mono text-[11px] font-bold text-slate-400 whitespace-nowrap align-middle leading-tight border-r border-[#e5dfd3]">${idx + 1}</td>
                    <td class="px-2 py-1 font-mono text-[12px] font-bold text-slate-800 whitespace-nowrap text-center align-middle leading-tight border-r border-[#e5dfd3]">${window.esc(qtyText)}</td>
                    <td class="px-1.5 py-1 text-[11.5px] font-bold text-slate-600 whitespace-nowrap text-center align-middle leading-tight border-r border-[#e5dfd3]">${window.esc(unitText)}</td>
                    <td class="px-2 py-1 text-center whitespace-nowrap align-middle leading-tight border-r border-[#e5dfd3]">${arrCellHtml}</td>
                    <td class="px-1.5 py-1 whitespace-nowrap text-center align-middle leading-tight">
                        <div class="inline-flex items-center gap-1">
                            ${b.image ? `<button type="button" onclick="const rec=(window.procurementRecords||[]).find(x=>x.id==='${bIdJs}'); if(rec&&rec.image) window.openProcurementImagePreview(rec.image, '${safeNameJs}');" class="p-0.5 rounded bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-200 cursor-pointer" title="查看圖片"><i data-lucide="image" class="w-3 h-3"></i></button>` : ''}
                            ${bHref ? `<a href="${window.escAttr(bHref)}" target="_blank" rel="noopener noreferrer" class="p-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200" title="開啟連結"><i data-lucide="link" class="w-3 h-3"></i></a>` : ''}
                            <button type="button" onclick="window.openProcurementEditor('${bIdJs}')" class="px-1.5 py-[1px] rounded-md bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-600 border border-slate-300 text-[10px] font-bold leading-tight cursor-pointer">改</button>
                            <button type="button" onclick="window.deleteProcurementRecord('${bIdJs}')" class="px-1.5 py-[1px] rounded-md bg-white hover:bg-rose-50 text-rose-500 hover:text-rose-600 border border-rose-200 text-[10px] font-bold leading-tight cursor-pointer">刪</button>
                        </div>
                    </td>
                </tr>`;
            }).join('');

            const cardHtml = `
                <div class="bg-[#fdfbf7] rounded-2xl w-full max-w-[420px] max-h-[90dvh] flex flex-col shadow-2xl border-2 border-[#e5dfd3] overflow-hidden ${isFirstOpen ? 'animate-pop-in' : ''}" onclick="event.stopPropagation()">
                    <header class="px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
                        <div class="flex items-center gap-1.5 min-w-0">
                            <button type="button" onclick="window.toggleProcurementItemCategory('${safeKeyJs}')" title="點擊切換為${isClean ? '辦公室用品' : '清潔用品'}" class="px-2 py-0.5 rounded-full text-[10px] font-black border shrink-0 cursor-pointer active:scale-95 transition-colors ${isClean ? 'bg-[#ecf9fb] hover:bg-[#dff4f8] text-[#257282] border-[#7ccbd8]' : 'bg-[#f4f2fb] hover:bg-[#eae6f8] text-[#5f598f] border-[#b5aed8]'}">${window.esc(it.category)} ⇄</button>
                            <h3 class="font-black text-sm text-slate-800 truncate">${window.esc(it.name)}</h3>
                            <span class="text-[9.5px] font-bold px-1.5 py-[1px] rounded-full bg-amber-50 text-amber-700 border border-amber-200 leading-none shrink-0">${it.totalBatches}次</span>
                        </div>
                        <button type="button" onclick="window.closeProcurementItemDetailModal()" class="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">✕</button>
                    </header>

                    <div class="px-4 py-2.5 bg-white border-b border-slate-100 shrink-0">
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-xs font-black text-slate-600">目前剩餘數量</span>
                            <div class="flex items-center gap-1.5">
                                <button type="button" onclick="window.adjustProcurementItemRemainQty('${safeKeyJs}', -1)" class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-600 border border-slate-200 text-base font-black flex items-center justify-center active:scale-95 cursor-pointer">−</button>
                                <input type="number" id="prDetailRemainInput" step="any" min="0" inputmode="decimal" value="${window.escAttr(_prFmtNum(it.remainingQty, 2))}"
                                    onchange="window.setProcurementItemRemainQty('${safeKeyJs}', this.value)"
                                    class="w-20 bg-[#faf8f4] border border-slate-300 rounded-xl py-1.5 px-2 text-center font-mono text-sm font-black text-slate-800 focus:border-teal-500 focus:outline-none">
                                <span class="text-xs font-black text-slate-600">${window.esc(it.primaryUnit)}</span>
                                <button type="button" onclick="window.adjustProcurementItemRemainQty('${safeKeyJs}', 1)" class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-700 border border-slate-200 text-base font-black flex items-center justify-center active:scale-95 cursor-pointer">＋</button>
                            </div>
                        </div>
                    </div>

                    ${mediaBarHtml}

                    <div data-pr-detail-scroll class="flex-1 min-h-0 overflow-y-auto p-3 scrollbar-hide">
                        <div class="bg-white rounded-xl border border-[#dcd5c7] overflow-hidden shadow-2xs">
                            <table class="w-full text-left border-collapse">
                                <thead class="bg-[#f3eee3] text-slate-600 text-[11px] font-black border-b border-[#dfd8ca]">
                                    <tr>
                                        <th class="px-1.5 py-1 whitespace-nowrap text-center w-[36px] border-r border-[#dfd8ca]">序號</th>
                                        <th class="px-2 py-1 whitespace-nowrap text-center border-r border-[#dfd8ca]">數量</th>
                                        <th class="px-1.5 py-1 whitespace-nowrap text-center w-[44px] border-r border-[#dfd8ca]">單位</th>
                                        <th class="px-2 py-1 whitespace-nowrap text-center w-[92px] border-r border-[#dfd8ca]">到貨日期</th>
                                        <th class="px-1.5 py-1 whitespace-nowrap text-center w-[68px]">操作</th>
                                    </tr>
                                </thead>
                                <tbody>${batchesRowsHtml}</tbody>
                            </table>
                        </div>
                    </div>

                    <footer class="px-4 py-2.5 bg-white border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
                        <button type="button" onclick="window.closeProcurementItemDetailModal()" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold cursor-pointer">關閉</button>
                        <button type="button" onclick="window.openProcurementEditor(null, '${safeNameJs}', '${safeCatJs}')" class="flex-1 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black flex items-center justify-center gap-1 shadow-xs active:scale-95 cursor-pointer">
                            <i data-lucide="plus" class="w-3.5 h-3.5"></i><span>新增到貨「${window.esc(it.name)}」</span>
                        </button>
                    </footer>
                </div>`;
            if (existingModal) {
                existingModal.innerHTML = cardHtml;
                const sc = existingModal.querySelector('[data-pr-detail-scroll]');
                if (sc && prevTableScroll > 0) sc.scrollTop = prevTableScroll;
                if (window.lucide) lucide.createIcons({ root: existingModal });
            } else {
                const wrap = document.createElement('div');
                wrap.id = 'prItemDetailModal';
                wrap.className = 'fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[10110] flex items-center justify-center p-2.5 sm:p-4';
                wrap.onclick = (e) => { if (e.target === wrap) window.closeProcurementItemDetailModal(); };
                wrap.innerHTML = cardHtml;
                document.body.appendChild(wrap);
                if (window.lucide) lucide.createIcons({ root: wrap });
            }
        };

        // === 新增 / 編輯採購紀錄 ===
        window._prSelectEditorCategory = (cat) => {
            const safeCat = cat === '辦公室用品' ? '辦公室用品' : '清潔用品';
            const hiddenInp = $('prEditCategory');
            if (hiddenInp) hiddenInp.value = safeCat;
            PROCUREMENT_CATEGORIES.forEach(c => {
                const btn = document.getElementById(c === '清潔用品' ? 'prEditCatBtn_clean' : 'prEditCatBtn_office');
                if (!btn) return;
                const active = c === safeCat;
                if (c === '清潔用品') {
                    btn.className = active
                        ? 'flex-1 py-2 rounded-xl text-xs font-black bg-[#ecf9fb] text-[#257282] border-2 border-[#3d9fb3] shadow-2xs transition-all cursor-pointer'
                        : 'flex-1 py-2 rounded-xl text-xs font-bold bg-white text-slate-500 border border-slate-200 hover:border-slate-300 transition-all cursor-pointer';
                } else {
                    btn.className = active
                        ? 'flex-1 py-2 rounded-xl text-xs font-black bg-[#f4f2fb] text-[#534d82] border-2 border-[#7c73b5] shadow-2xs transition-all cursor-pointer'
                        : 'flex-1 py-2 rounded-xl text-xs font-bold bg-white text-slate-500 border border-slate-200 hover:border-slate-300 transition-all cursor-pointer';
                }
            });
        };

        window._prQuickFillFromItem = (itemName, itemCat = '') => {
            const inpName = $('prEditName');
            if (inpName) inpName.value = itemName;
            const norm = _prNormKey(itemName);
            const matched = [...(window.procurementRecords || [])]
                .map(_prNormalizeRecord)
                .filter(r => r && _prNormKey(r.name) === norm)
                .sort((a, b) => String(b.buyDate || '').localeCompare(String(a.buyDate || '')))[0];
            if (matched) {
                if ($('prEditUnit')) $('prEditUnit').value = matched.unit || '箱';
                if ($('prEditQty') && !$('prEditQty').value && matched.qty > 0) $('prEditQty').value = String(matched.qty);
                window._prSelectEditorCategory(itemCat || matched.category);
                window._prCheckUnitConsistencyHint();
            } else if (itemCat) {
                window._prSelectEditorCategory(itemCat);
            }
        };

        window._prUnitHintTimer = null;
        window._prDebouncedCheckUnitHint = () => {
            clearTimeout(window._prUnitHintTimer);
            window._prUnitHintTimer = setTimeout(() => {
                window._prUnitHintTimer = null;
                window._prCheckUnitConsistencyHint();
            }, 150);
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
            const editId = window._prEditingId || '';
            const rawList = window.procurementRecords || [];
            let prev = null;
            for (let i = 0; i < rawList.length; i++) {
                const raw = rawList[i];
                if (!raw || raw.id === editId) continue;
                if (_prNormKey(raw.name) !== norm) continue;
                const r = _prNormalizeRecord(raw);
                if (!r) continue;
                if (!prev || String(r.buyDate || '').localeCompare(String(prev.buyDate || '')) > 0) {
                    prev = r;
                }
            }
            if (prev && prev.unit && prev.unit !== unitVal) {
                hintEl.textContent = `💡 提醒：「${prev.name}」上次使用的單位是「${prev.unit}」，不同單位不會合併計算平均用量`;
                hintEl.classList.remove('hidden');
            } else {
                hintEl.classList.add('hidden');
            }
        };

        window.openProcurementEditor = (editId = null, prefillItemName = '', prefillCategory = '') => {
            document.getElementById('procurementEditModal')?.remove();
            const rawExisting = editId ? (window.procurementRecords || []).find(r => r.id === editId) : null;
            const existing = rawExisting ? _prNormalizeRecord(rawExisting) : null;
            window._prEditingId = existing ? existing.id : '';
            const todayStr = _prGetTodayStr();

            let template = null;
            if (!existing && prefillItemName) {
                const norm = _prNormKey(prefillItemName);
                template = [...(window.procurementRecords || [])]
                    .map(_prNormalizeRecord)
                    .filter(r => r && _prNormKey(r.name) === norm)
                    .sort((a, b) => String(b.buyDate || '').localeCompare(String(a.buyDate || '')))[0] || null;
            }

            const initCat = existing
                ? existing.category
                : (prefillCategory
                    ? _prNormalizeCategory(prefillCategory, prefillItemName)
                    : (template ? template.category : '清潔用品'));
            const initName = existing ? existing.name : (template ? template.name : (prefillItemName || ''));
            const initQty = existing ? (existing.qty > 0 ? existing.qty : '') : (template && template.qty > 0 ? template.qty : '');
            const initRemainQty = existing && existing.remainQty !== null && existing.remainQty !== undefined ? existing.remainQty : '';
            const initUnit = existing ? existing.unit : (template ? template.unit : (initCat === '辦公室用品' ? '包' : '箱'));
            const initRequestDate = existing ? (existing.requestDate || existing.fillDate || todayStr) : todayStr;
            const initArrivalDate = existing ? existing.arrivalDate : todayStr;
            const initLink = existing ? (existing.link || '') : (template ? (template.link || '') : '');
            const initImage = existing ? (existing.image || '') : (template ? (template.image || '') : '');
            window._prEditorImageData = initImage;

            // 歷史物品名稱清單（同分類排前面）
            const seenNames = new Map();
            [...(window.procurementRecords || [])]
                .map(_prNormalizeRecord)
                .filter(Boolean)
                .sort((a, b) => {
                    const catA = a.category === initCat ? 0 : 1;
                    const catB = b.category === initCat ? 0 : 1;
                    if (catA !== catB) return catA - catB;
                    return String(b.buyDate || '').localeCompare(String(a.buyDate || ''));
                })
                .forEach(r => {
                    const k = _prNormKey(r.name);
                    if (!seenNames.has(k)) seenNames.set(k, { name: r.name, category: r.category });
                });
            const recentItems = Array.from(seenNames.values());

            const datalistHtml = recentItems.map(item => `<option value="${window.escAttr(item.name)}"></option>`).join('');

            const unitPresetsHtml = PROCUREMENT_UNIT_PRESETS.map(u => `
                <button type="button" onclick="const el=document.getElementById('prEditUnit'); if(el){ el.value='${u}'; window._prCheckUnitConsistencyHint(); }"
                    class="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-teal-50 text-slate-600 hover:text-teal-700 text-[11px] font-bold shrink-0 active:scale-95 transition-colors cursor-pointer">${u}</button>
            `).join('');

            const modalHtml = `
            <div id="procurementEditModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[10120] flex items-center justify-center p-3" onclick="if(event.target===this)this.remove()">
                <div class="bg-white rounded-2xl w-full max-w-[360px] max-h-[90dvh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-pop-in" onclick="event.stopPropagation()">
                    <header class="px-4 py-3 border-b border-slate-100 flex items-center justify-between shrink-0">
                        <h3 class="font-black text-[15px] text-slate-800">${existing ? '修改採購紀錄' : (template ? '再記一批' : '新增採購')}</h3>
                        <button type="button" onclick="document.getElementById('procurementEditModal')?.remove()" class="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer">✕</button>
                    </header>

                    <div class="flex-1 overflow-y-auto px-4 py-3.5 space-y-3.5 text-xs scrollbar-hide">
                        <input type="hidden" id="prEditCategory" value="${window.escAttr(initCat)}">
                        <div class="flex gap-2">
                            <button id="prEditCatBtn_clean" type="button" onclick="window._prSelectEditorCategory('清潔用品')">清潔用品</button>
                            <button id="prEditCatBtn_office" type="button" onclick="window._prSelectEditorCategory('辦公室用品')">辦公室用品</button>
                        </div>

                        <div>
                            <label class="text-[11px] font-bold text-slate-500 block mb-1">物品名稱</label>
                            <input type="text" id="prEditName" list="prItemNameDatalist" value="${window.escAttr(initName)}"
                                oninput="window._prDebouncedCheckUnitHint()"
                                placeholder="輸入或選擇物品名稱"
                                class="w-full bg-slate-50 focus:bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-800 focus:border-teal-500 focus:outline-none transition-colors">
                            <datalist id="prItemNameDatalist">${datalistHtml}</datalist>
                        </div>

                        <div class="space-y-1.5">
                            <div class="grid grid-cols-2 gap-2.5">
                                <div>
                                    <label class="text-[11px] font-bold text-slate-500 block mb-1">數量</label>
                                    <input type="number" id="prEditQty" step="any" min="0" inputmode="decimal" value="${window.escAttr(initQty)}"
                                        placeholder="0"
                                        class="w-full bg-slate-50 focus:bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm font-mono font-black text-center text-slate-800 focus:border-teal-500 focus:outline-none transition-colors">
                                </div>
                                <div>
                                    <label class="text-[11px] font-bold text-slate-500 block mb-1">單位</label>
                                    <input type="text" id="prEditUnit" value="${window.escAttr(initUnit)}"
                                        oninput="window._prDebouncedCheckUnitHint()"
                                        placeholder="箱 / 包 / 支"
                                        class="w-full bg-slate-50 focus:bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-center text-slate-800 focus:border-teal-500 focus:outline-none transition-colors">
                                </div>
                            </div>
                            <div class="flex items-center gap-1 overflow-x-auto scrollbar-hide pt-0.5">${unitPresetsHtml}</div>
                            <div id="prUnitMismatchHint" class="hidden text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1.5"></div>
                        </div>

                        <div class="grid grid-cols-2 gap-2.5">
                            <div>
                                <div class="flex items-center justify-between mb-1">
                                    <label class="text-[11px] font-bold text-slate-500">申請日期</label>
                                    <button type="button" onclick="const el=document.getElementById('prEditRequestDate'); if(el) el.value='${window.escAttr(todayStr)}';" class="text-[10px] font-bold text-teal-600 hover:underline cursor-pointer">今日</button>
                                </div>
                                <input type="date" id="prEditRequestDate" value="${window.escAttr(initRequestDate)}"
                                    class="w-full bg-slate-50 focus:bg-white border border-slate-200 rounded-xl px-2 py-2 text-xs font-mono font-bold text-center text-slate-800 focus:border-teal-500 focus:outline-none transition-colors">
                            </div>
                            <div>
                                <div class="flex items-center justify-between mb-1">
                                    <label class="text-[11px] font-bold text-slate-500">到貨日期</label>
                                    <div class="flex items-center gap-1.5">
                                        <button type="button" onclick="const el=document.getElementById('prEditArrivalDate'); if(el) el.value='${window.escAttr(todayStr)}';" class="text-[10px] font-bold text-teal-600 hover:underline cursor-pointer">今日</button>
                                        <button type="button" onclick="const el=document.getElementById('prEditArrivalDate'); if(el) el.value='';" class="text-[10px] font-bold text-slate-400 hover:text-purple-600 cursor-pointer">待到貨</button>
                                    </div>
                                </div>
                                <input type="date" id="prEditArrivalDate" value="${window.escAttr(initArrivalDate)}"
                                    class="w-full bg-slate-50 focus:bg-white border border-slate-200 rounded-xl px-2 py-2 text-xs font-mono font-bold text-center text-slate-800 focus:border-teal-500 focus:outline-none transition-colors">
                            </div>
                        </div>

                        <div>
                            <label class="text-[11px] font-bold text-slate-500 block mb-1">剩餘數量</label>
                            <input type="number" id="prEditRemainQty" step="any" min="0" inputmode="decimal" value="${window.escAttr(initRemainQty)}"
                                placeholder="預設同數量"
                                class="w-full bg-slate-50 focus:bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono font-black text-center text-slate-800 focus:border-teal-500 focus:outline-none transition-colors">
                        </div>

                        <div>
                            <label class="text-[11px] font-bold text-slate-500 block mb-1">連結</label>
                            <input type="url" id="prEditLink" value="${window.escAttr(initLink)}"
                                placeholder="貼上購買連結（選填）"
                                class="w-full bg-slate-50 focus:bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:border-teal-500 focus:outline-none transition-colors">
                        </div>

                        <div>
                            <label class="text-[11px] font-bold text-slate-500 block mb-1">圖片</label>
                            <div class="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2">
                                <div id="prEditImagePreviewWrap" class="min-w-0"></div>
                                <label class="px-2.5 py-1 rounded-lg bg-white hover:bg-teal-50 text-teal-700 border border-teal-200 text-[11px] font-black shrink-0 cursor-pointer active:scale-95 transition-colors">
                                    <span>選擇圖片</span>
                                    <input type="file" id="prEditImageInput" accept="image/*" class="hidden" onchange="window._prHandleEditorImageFile(this)">
                                </label>
                            </div>
                        </div>
                    </div>

                    <footer class="px-4 py-2.5 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between gap-2 shrink-0">
                        ${existing ? `<button type="button" onclick="window.deleteProcurementRecord('${window.jsAttr(existing.id)}')" class="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-black cursor-pointer">刪除</button>` : '<div></div>'}
                        <div class="flex items-center gap-1.5">
                            <button type="button" onclick="document.getElementById('procurementEditModal')?.remove()" class="px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-xs font-bold cursor-pointer">取消</button>
                            <button type="button" onclick="window.saveProcurementEditor('${existing ? window.jsAttr(existing.id) : ''}')" class="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black shadow-2xs active:scale-95 cursor-pointer">儲存</button>
                        </div>
                    </footer>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
            if (window.lucide) lucide.createIcons({ root: document.getElementById('procurementEditModal') || undefined });
            window._prSelectEditorCategory(initCat);
            window._prCheckUnitConsistencyHint();
            window._prRenderEditorImagePreview();
            if (!existing && !initName) {
                setTimeout(() => $('prEditName')?.focus(), 60);
            }
        };

        window.saveProcurementEditor = (editId = '') => {
            if (!_requireProcurementAccess()) return;
            const name = ($('prEditName')?.value || '').trim();
            const qtyRaw = ($('prEditQty')?.value || '').trim();
            const qty = qtyRaw === '' ? 0 : parseFloat(qtyRaw);
            const remainRaw = ($('prEditRemainQty')?.value || '').trim();
            const remainQtyVal = remainRaw === '' ? null : parseFloat(remainRaw);
            const unit = ($('prEditUnit')?.value || '').trim() || '個';
            const todayStr = _prGetTodayStr();
            const requestDate = ($('prEditRequestDate')?.value || '').trim() || todayStr;
            const arrivalDate = ($('prEditArrivalDate')?.value || '').trim();
            const category = _prNormalizeCategory($('prEditCategory')?.value || '清潔用品', name);
            const link = ($('prEditLink')?.value || '').trim();
            const image = window._prEditorImageData || '';

            if (!name) return window.showToast('請輸入物品名', true);
            if (arrivalDate && (isNaN(qty) || qty <= 0)) return window.showToast('已填到貨日期時，到貨數量需大於 0', true);
            if (isNaN(qty) || qty < 0) return window.showToast('請輸入有效的數量', true);
            if (remainQtyVal !== null && (isNaN(remainQtyVal) || remainQtyVal < 0)) return window.showToast('請輸入有效的剩餘數量', true);

            const buyDate = arrivalDate || requestDate || todayStr;
            const nowTs = Date.now();
            if (editId) {
                const idx = (window.procurementRecords || []).findIndex(r => r.id === editId);
                if (idx >= 0) {
                    const prev = window.procurementRecords[idx];
                    window.procurementRecords[idx] = {
                        ...prev,
                        name, qty, unit, category,
                        requestDate, arrivalDate, buyDate,
                        remainQty: arrivalDate ? (remainQtyVal !== null ? remainQtyVal : (prev.remainQty ?? qty)) : null,
                        note: prev.note || '',
                        link,
                        image,
                        updatedAt: nowTs
                    };
                }
            } else {
                // 若該物品已有手動維護的剩餘量，新到貨自動累加剩餘；否則新批獨立記錄剩餘量
                const itemKey = `${category}::${_prNormKey(name)}`;
                const hasTrackedRemain = (window.procurementRecords || []).some(r => {
                    const n = _prNormalizeRecord(r);
                    return n && `${n.category}::${_prNormKey(n.name)}` === itemKey && n.remainQty !== null;
                });
                const initialRemain = arrivalDate
                    ? (remainQtyVal !== null ? remainQtyVal : (hasTrackedRemain ? qty : null))
                    : null;

                window.procurementRecords.push({
                    id: 'pr_' + nowTs + '_' + Math.random().toString(36).slice(2, 6),
                    name, qty, unit,
                    remainQty: initialRemain,
                    subCount: null, subUnit: '',
                    category,
                    fillDate: todayStr,
                    requestDate,
                    arrivalDate, buyDate,
                    usedUpDate: '',
                    totalPrice: null,
                    note: '',
                    link,
                    image,
                    createdAt: nowTs,
                    updatedAt: nowTs
                });
            }

            window.saveProcurementRecords();
            document.getElementById('procurementEditModal')?.remove();
            window.renderProcurementPage();
            if (window._prOpenedDetailKey) {
                const targetKey = `${category}::${_prNormKey(name)}`;
                if (targetKey === window._prOpenedDetailKey) {
                    window.openProcurementItemDetailModal(window._prOpenedDetailKey);
                } else {
                    window.closeProcurementItemDetailModal();
                }
            }
            window.showToast(editId ? `✅ 已更新「${name}」採購紀錄` : `✅ 已記錄採購「${name}」`);
        };

        // === 匯出功能（統計文字 + Excel + CSV） ===
        window.openProcurementExportModal = () => {
            if (!_requireProcurementAccess()) return;
            document.getElementById('procurementExportModal')?.remove();
            const data = window.computeProcurementAnalytics();
            const { todayStr, itemSummaries, enrichedAll } = data;

            const buildSectionText = (catName) => {
                const list = itemSummaries.filter(it => it.category === catName);
                if (!list.length) return `\n【${catName}】尚無紀錄`;
                const lines = list.map(it => {
                    const lastDate = it.latest.arrivalDate ? `最近到貨 ${it.latest.arrivalDate}` : '待到貨';
                    return `• ${it.name}｜剩餘 ${_prFmtNum(it.remainingQty, 2)} ${it.primaryUnit}（${lastDate}｜共 ${it.totalBatches} 筆）`;
                });
                return `\n【${catName}（${list.length} 種）】\n${lines.join('\n')}`;
            };

            const zeroLines = itemSummaries
                .filter(it => (Number(it.remainingQty) || 0) <= 0)
                .map(it => `• [${it.category}] ${it.name}（剩餘 0 ${it.primaryUnit}）`);

            const summaryText = [
                `📦 採購庫存與紀錄總覽（${todayStr}｜共 ${enrichedAll.length} 筆）`,
                zeroLines.length ? `\n⚠️ 剩餘為 0 待補貨（${zeroLines.length} 項）：\n${zeroLines.join('\n')}` : '',
                buildSectionText('清潔用品'),
                buildSectionText('辦公室用品')
            ].filter(Boolean).join('\n');

            const modalHtml = `
            <div id="procurementExportModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[10120] flex items-center justify-center p-3" onclick="if(event.target===this)this.remove()">
                <div class="bg-[#fdfbf7] rounded-2xl w-full max-w-[430px] max-h-[88dvh] flex flex-col shadow-2xl border-2 border-[#e5dfd3] overflow-hidden animate-pop-in" onclick="event.stopPropagation()">
                    <header class="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
                        <h3 class="font-black text-sm text-slate-800">📤 匯出採購紀錄與用量統計</h3>
                        <button type="button" onclick="document.getElementById('procurementExportModal')?.remove()" class="text-slate-400 hover:text-slate-600 p-1">✕</button>
                    </header>
                    <div class="p-3.5 flex-1 min-h-0 flex flex-col">
                        <textarea id="prExportTextarea" readonly class="w-full flex-1 min-h-[250px] bg-white border border-slate-300 rounded-xl p-3 text-xs font-mono font-bold text-slate-700 leading-relaxed focus:outline-none resize-none scrollbar-hide">${window.esc(summaryText)}</textarea>
                    </div>
                    <footer class="px-4 py-2.5 bg-white border-t border-slate-200 flex items-center gap-1.5 shrink-0">
                        <button type="button" onclick="window.downloadProcurementExcel(false)" class="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-black flex items-center gap-1 active:scale-95">
                            <i data-lucide="file-spreadsheet" class="w-3.5 h-3.5"></i><span>匯出 Excel</span>
                        </button>
                        <button type="button" onclick="window.copyProcurementExportText()" class="flex-1 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-xs active:scale-95">
                            <i data-lucide="copy" class="w-3.5 h-3.5"></i><span>複製統計文字</span>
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

        window.downloadProcurementExcel = async (useTableFilter = false) => {
            if (!_requireProcurementAccess()) return;
            const { todayStr, enrichedAll } = window.computeProcurementAnalytics();
            const targetRows = useTableFilter ? _prGetFilteredTableRows(enrichedAll) : enrichedAll;
            if (!targetRows.length) return window.showToast('目前沒有可匯出的採購紀錄', true);

            try { await window.ensureXlsxLoaded(); } catch (e) { return window.downloadProcurementCSV(useTableFilter); }

            const header = ['申請日期', '到貨日期', '物品類型', '物品名', '到貨數量', '單位', '剩餘數量', '備註'];
            const sheetRows = [
                header,
                ...targetRows.map(r => [
                    r.requestDate || '',
                    r.arrivalDate || '待到貨',
                    r.category || '清潔用品',
                    r.name || '',
                    r.qty > 0 ? r.qty : '',
                    r.unit || '',
                    r.effectiveRemainQty !== undefined ? r.effectiveRemainQty : (r.remainQty ?? ''),
                    r.note || ''
                ])
            ];

            const wb = XLSX.utils.book_new();
            const ws = XLSX.utils.aoa_to_sheet(sheetRows);
            ws['!cols'] = [
                { wch: 13 }, { wch: 13 }, { wch: 12 }, { wch: 18 },
                { wch: 10 }, { wch: 8 }, { wch: 10 }, { wch: 24 }
            ];
            const st = window._prState;
            let suffix = todayStr;
            if (useTableFilter) {
                const pTag = st.tablePeriodMode === 'month' ? `${st.tableYear}-${st.tableMonth}` : (st.tablePeriodMode === 'year' ? `${st.tableYear}年` : '全部');
                const cTag = st.tableCategory === '全部' ? '' : `_${st.tableCategory}`;
                suffix = `${pTag}${cTag}`;
            }
            XLSX.utils.book_append_sheet(wb, ws, '採購紀錄');
            XLSX.writeFile(wb, `採購紀錄_${suffix}.xlsx`);
            window.showToast(`📥 已匯出 Excel（共 ${targetRows.length} 筆）`);
        };

        window.downloadProcurementCSV = (useTableFilter = false) => {
            if (!_requireProcurementAccess()) return;
            const { todayStr, enrichedAll } = window.computeProcurementAnalytics();
            const targetRows = useTableFilter ? _prGetFilteredTableRows(enrichedAll) : enrichedAll;
            if (!targetRows.length) return window.showToast('目前沒有可匯出的採購紀錄', true);
            const csvCell = (val) => {
                const s = String(val ?? '');
                return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
            };
            const header = ['申請日期', '到貨日期', '物品類型', '物品名', '到貨數量', '單位', '剩餘數量', '備註'];
            const rows = targetRows.map(r => [
                r.requestDate || '',
                r.arrivalDate || '待到貨',
                r.category || '清潔用品',
                r.name || '',
                r.qty > 0 ? r.qty : '',
                r.unit || '',
                r.effectiveRemainQty !== undefined ? r.effectiveRemainQty : (r.remainQty ?? ''),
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

        // === 採購紀錄 Excel / CSV 匯入功能 ===
        window._prImportState = {
            workbook: null,
            sheetNames: [],
            activeSheet: '',
            fileName: '',
            parsedRows: [],
            skippedRows: [],
            skipDuplicates: true
        };

        const _prNormalizeImportDate = (rawVal) => {
            if (rawVal === null || rawVal === undefined || rawVal === '') return '';
            if (rawVal instanceof Date && !isNaN(rawVal.getTime())) {
                const y = rawVal.getFullYear();
                const m = String(rawVal.getMonth() + 1).padStart(2, '0');
                const d = String(rawVal.getDate()).padStart(2, '0');
                return `${y}-${m}-${d}`;
            }
            if (typeof rawVal === 'number' && isFinite(rawVal) && rawVal > 20000 && rawVal < 80000) {
                if (typeof XLSX !== 'undefined' && XLSX.SSF && XLSX.SSF.parse_date_code) {
                    const parsed = XLSX.SSF.parse_date_code(rawVal);
                    if (parsed && parsed.y && parsed.m && parsed.d) {
                        return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
                    }
                }
            }
            const s = String(rawVal).trim();
            if (!s || /^(使用中|待到貨|未到貨|-|—|無)$/.test(s)) return '';
            let m = s.match(/^(\d{4})\s*[-/\.年]\s*(\d{1,2})\s*[-/\.月]\s*(\d{1,2})/);
            if (m) {
                return `${m[1]}-${String(parseInt(m[2], 10)).padStart(2, '0')}-${String(parseInt(m[3], 10)).padStart(2, '0')}`;
            }
            m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
            if (m) {
                return `${m[3]}-${String(parseInt(m[1], 10)).padStart(2, '0')}-${String(parseInt(m[2], 10)).padStart(2, '0')}`;
            }
            m = s.match(/^(\d{1,2})\s*[/月]\s*(\d{1,2})\s*日?$/);
            if (m) {
                const y = _prGetTodayStr().slice(0, 4);
                return `${y}-${String(parseInt(m[1], 10)).padStart(2, '0')}-${String(parseInt(m[2], 10)).padStart(2, '0')}`;
            }
            return '';
        };

        const _prParseImportQtyUnit = (rawQty, rawUnit) => {
            const unitFromCol = String(rawUnit ?? '').trim();
            if (typeof rawQty === 'number' && isFinite(rawQty)) {
                return { qty: rawQty, unit: unitFromCol || '個' };
            }
            const s = String(rawQty ?? '').trim().replace(/,/g, '');
            if (!s) return { qty: 0, unit: unitFromCol || '個' };
            const m = s.match(/^(\d+(?:\.\d+)?)\s*([^\d\s].*)?$/);
            if (m) {
                return {
                    qty: parseFloat(m[1]),
                    unit: unitFromCol || String(m[2] || '').trim() || '個'
                };
            }
            return { qty: NaN, unit: unitFromCol || '個' };
        };

        const _prBuildImportDupKey = (requestDate, arrivalDate, name, qty, unit) =>
            `${String(requestDate || '').trim()}|${String(arrivalDate || '').trim()}|${_prNormKey(name)}|${Number(qty) || 0}|${String(unit || '').trim()}`;

        const _prDetectImportColumns = (headerRow) => {
            const cols = {
                fillDate: -1, requestDate: -1, arrivalDate: -1, buyDate: -1,
                name: -1, category: -1, qty: -1, requestQty: -1, remainQty: -1,
                unit: -1, requestUnit: -1, usedUpDate: -1, note: -1
            };
            (headerRow || []).forEach((cell, idx) => {
                const h = String(cell || '').trim().toLowerCase().replace(/\s+/g, '');
                if (!h) return;
                if (cols.arrivalDate < 0 && /^(到貨日期|收貨日期|入庫日期|arrivaldate)$/.test(h)) cols.arrivalDate = idx;
                else if (cols.fillDate < 0 && /^(填寫日期|登記日期|記錄日期|filldate)$/.test(h)) cols.fillDate = idx;
                else if (cols.requestDate < 0 && /^(申請日期|申購日期|下單日期|requestdate)$/.test(h)) cols.requestDate = idx;
                else if (cols.buyDate < 0 && /^(採購日期|購買日期|進貨日期|入貨日期|日期|buydate|date)$/.test(h)) cols.buyDate = idx;
                else if (cols.name < 0 && /^(標準物品名稱|物品名|物品名稱|品名|物品|名稱|貨品|耗材名稱|商品|name|item|itemname)$/.test(h)) cols.name = idx;
                else if (cols.category < 0 && /^(物品類型|類型|分類|類別|種類|category|type)$/.test(h)) cols.category = idx;
                else if (cols.remainQty < 0 && /^(剩餘數量|剩餘|餘量|庫存|remainqty|remaining)$/.test(h)) cols.remainQty = idx;
                else if (cols.requestQty < 0 && /^(申請數量|申購數量|requestqty)$/.test(h)) cols.requestQty = idx;
                else if (cols.qty < 0 && /^(到貨數量|實收數量|數量|採購數量|購買數量|qty|quantity|count)$/.test(h)) cols.qty = idx;
                else if (cols.requestUnit < 0 && /^(申請單位|申購單位|requestunit)$/.test(h)) cols.requestUnit = idx;
                else if (cols.unit < 0 && /^(到貨單位|單位|unit)$/.test(h)) cols.unit = idx;
                else if (cols.usedUpDate < 0 && /^(用完日期|用盡日期|耗盡日期|完畢日期|usedupdate)$/.test(h)) cols.usedUpDate = idx;
                else if (cols.note < 0 && /^(備註|說明|note|notes|remark|remarks)$/.test(h)) cols.note = idx;
            });
            return cols;
        };

        window.downloadProcurementImportTemplate = async () => {
            try { await window.ensureXlsxLoaded(); } catch (e) { return window.showToast(e.message, true); }
            const todayStr = _prGetTodayStr();
            const rows = [
                ['填寫日期', '標準物品名稱', '申請日期', '申請數量', '申請單位', '到貨日期', '到貨數量', '到貨單位'],
                [todayStr, '漂白水', todayStr, 10, '桶', todayStr, 10, '桶'],
                [todayStr, 'A4紙', todayStr, 2, '箱', todayStr, 2, '箱']
            ];
            const wb = XLSX.utils.book_new();
            const ws = XLSX.utils.aoa_to_sheet(rows);
            ws['!cols'] = [
                { wch: 13 }, { wch: 20 }, { wch: 13 }, { wch: 10 },
                { wch: 10 }, { wch: 13 }, { wch: 10 }, { wch: 10 }
            ];
            XLSX.utils.book_append_sheet(wb, ws, '採購紀錄匯入範本');
            XLSX.writeFile(wb, `採購紀錄匯入範本.xlsx`);
            window.showToast('📥 已下載 Excel 匯入範本');
        };

        window._prParseImportSheet = (sheetName) => {
            const st = window._prImportState;
            if (!st.workbook || !sheetName) return;
            const ws = st.workbook.Sheets[sheetName];
            if (!ws) return;

            const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
            let headerIdx = -1;
            let cols = null;
            for (let i = 0; i < Math.min(10, matrix.length); i++) {
                const detected = _prDetectImportColumns(matrix[i]);
                if (detected.name >= 0 && (detected.fillDate >= 0 || detected.requestDate >= 0 || detected.arrivalDate >= 0 || detected.buyDate >= 0 || detected.qty >= 0)) {
                    headerIdx = i;
                    cols = detected;
                    break;
                }
            }

            if (headerIdx < 0 || !cols) {
                st.parsedRows = [];
                st.skippedRows = ['找不到有效的標題列，請確認包含「填寫日期」、「物品名」、「申請日期」、「到貨數量」、「到貨日期」等欄位'];
                window._renderProcurementImportPreview();
                return;
            }

            const existingDupKeys = new Set(
                (window.procurementRecords || [])
                    .map(_prNormalizeRecord)
                    .filter(Boolean)
                    .map(r => _prBuildImportDupKey(r.requestDate, r.arrivalDate, r.name, r.qty, r.unit))
            );
            const seenInFile = new Set();

            const parsedRows = [];
            const skippedRows = [];
            const todayStr = _prGetTodayStr();

            for (let r = headerIdx + 1; r < matrix.length; r++) {
                const row = matrix[r] || [];
                if (!row.some(cell => String(cell ?? '').trim() !== '')) continue;

                const name = cols.name >= 0 ? String(row[cols.name] ?? '').trim() : '';
                if (!name) {
                    skippedRows.push(`第 ${r + 1} 列：缺少物品名`);
                    continue;
                }

                const legacyBuyDate = cols.buyDate >= 0 ? _prNormalizeImportDate(row[cols.buyDate]) : '';
                const rawFill = cols.fillDate >= 0 ? _prNormalizeImportDate(row[cols.fillDate]) : '';
                const rawReq = cols.requestDate >= 0 ? _prNormalizeImportDate(row[cols.requestDate]) : '';
                const rawArr = cols.arrivalDate >= 0 ? _prNormalizeImportDate(row[cols.arrivalDate]) : '';

                const arrivalDate = cols.arrivalDate >= 0 ? rawArr : legacyBuyDate;
                const requestDate = rawReq || legacyBuyDate || arrivalDate || rawFill || todayStr;
                const fillDate = rawFill || requestDate || arrivalDate || todayStr;
                const buyDate = arrivalDate || requestDate || fillDate;

                const rawQtyCell = cols.qty >= 0 ? row[cols.qty] : '';
                const rawReqQtyCell = cols.requestQty >= 0 ? row[cols.requestQty] : '';
                const rawUnitCell = cols.unit >= 0 ? row[cols.unit] : '';
                const rawReqUnitCell = cols.requestUnit >= 0 ? row[cols.requestUnit] : '';

                const effectiveQtyRaw = String(rawQtyCell ?? '').trim() !== '' ? rawQtyCell : rawReqQtyCell;
                const effectiveUnitRaw = String(rawUnitCell ?? '').trim() !== '' ? rawUnitCell : rawReqUnitCell;

                const { qty, unit } = _prParseImportQtyUnit(effectiveQtyRaw, effectiveUnitRaw);
                if (isNaN(qty) || qty < 0 || (arrivalDate && qty <= 0)) {
                    skippedRows.push(`第 ${r + 1} 列（${name}）：到貨數量無效`);
                    continue;
                }

                const catRaw = cols.category >= 0 ? String(row[cols.category] ?? '').trim() : '';
                const category = _prNormalizeCategory(catRaw, name);

                let usedUpDate = cols.usedUpDate >= 0 ? _prNormalizeImportDate(row[cols.usedUpDate]) : '';
                if (usedUpDate && arrivalDate && usedUpDate < arrivalDate) usedUpDate = '';

                let remainQty = null;
                if (cols.remainQty >= 0 && row[cols.remainQty] !== '' && row[cols.remainQty] !== null && row[cols.remainQty] !== undefined) {
                    const parsedRem = parseFloat(String(row[cols.remainQty]).replace(/,/g, ''));
                    if (!isNaN(parsedRem) && parsedRem >= 0) remainQty = parsedRem;
                }

                const note = cols.note >= 0 ? String(row[cols.note] ?? '').trim() : '';
                const dupKey = _prBuildImportDupKey(requestDate, arrivalDate, name, qty, unit);
                const isDuplicate = existingDupKeys.has(dupKey) || seenInFile.has(dupKey);
                seenInFile.add(dupKey);

                parsedRows.push({
                    fillDate, requestDate, arrivalDate, buyDate,
                    name, category, qty, remainQty, unit, usedUpDate, note, isDuplicate
                });
            }

            st.activeSheet = sheetName;
            st.parsedRows = parsedRows;
            st.skippedRows = skippedRows;
            window._renderProcurementImportPreview();
        };

        window.handleProcurementImportFile = async (input) => {
            const file = input?.files?.[0];
            if (!file) return;
            try {
                await window.ensureXlsxLoaded();
                const buf = await file.arrayBuffer();
                const wb = XLSX.read(buf, { type: 'array', cellDates: false });
                if (!wb.SheetNames || !wb.SheetNames.length) {
                    return window.showToast('檔案中沒有可讀取的工作表', true);
                }
                window._prImportState.workbook = wb;
                window._prImportState.sheetNames = wb.SheetNames;
                window._prImportState.fileName = file.name;
                window._prParseImportSheet(wb.SheetNames[0]);
            } catch (err) {
                console.error('[Procurement Import]', err);
                window.showToast('⚠️ 讀取檔案失敗，請確認是否為有效的 Excel 或 CSV 檔', true);
            } finally {
                input.value = '';
            }
        };

        window._renderProcurementImportPreview = () => {
            const box = document.getElementById('prImportPreviewBox');
            const btnConfirm = document.getElementById('prImportConfirmBtn');
            if (!box || !btnConfirm) return;
            const st = window._prImportState;

            if (!st.fileName) {
                box.innerHTML = `<div class="text-center text-slate-400 text-xs py-8 bg-white border border-dashed border-slate-300 rounded-xl">請先選擇 <b>.xlsx</b> / <b>.xls</b> / <b>.csv</b> 檔案<br><span class="text-[11px]">支援「到貨日期、物品類型、物品名、到貨數量、剩餘數量」等欄位</span></div>`;
                btnConfirm.disabled = true;
                btnConfirm.textContent = '確認匯入';
                btnConfirm.className = 'px-4 py-2 rounded-xl bg-slate-300 text-white text-xs font-black cursor-not-allowed';
                return;
            }

            const dupCount = st.parsedRows.filter(r => r.isDuplicate).length;
            const toImport = st.skipDuplicates ? st.parsedRows.filter(r => !r.isDuplicate) : st.parsedRows;

            const sheetSelectorHtml = st.sheetNames.length > 1
                ? `<div class="flex items-center gap-2 text-[11px]">
                    <span class="font-bold text-slate-500 shrink-0">工作表：</span>
                    <select onchange="window._prParseImportSheet(this.value)" class="flex-1 bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 focus:outline-none">
                        ${st.sheetNames.map(n => `<option value="${window.escAttr(n)}" ${n === st.activeSheet ? 'selected' : ''}>${window.esc(n)}</option>`).join('')}
                    </select>
                   </div>`
                : '';

            const tableRowsHtml = toImport.slice(0, 20).map(r => `
                <tr class="border-t border-slate-100">
                    <td class="px-2 py-1 font-mono text-[10.5px] whitespace-nowrap">${window.esc(r.arrivalDate || '待到貨')}</td>
                    <td class="px-2 py-1 font-bold text-slate-800">${window.esc(r.name)}<span class="ml-1 text-[9.5px] font-black ${r.category === '清潔用品' ? 'text-[#257282]' : 'text-[#5f598f]'}">${r.category === '清潔用品' ? '清潔' : '辦公'}</span></td>
                    <td class="px-2 py-1 font-mono text-teal-700 font-black whitespace-nowrap text-right">${r.qty > 0 ? `${window.esc(_prFmtNum(r.qty, 2))}${window.esc(r.unit)}` : '—'}</td>
                </tr>
            `).join('');

            const skippedHtml = st.skippedRows.length
                ? `<div class="bg-amber-50 border border-amber-200 rounded-xl p-2 text-[10.5px] font-bold text-amber-800 max-h-20 overflow-y-auto space-y-0.5">
                    <div>略過 ${st.skippedRows.length} 列無效資料：</div>
                    ${st.skippedRows.slice(0, 8).map(s => `<div>• ${window.esc(s)}</div>`).join('')}
                    ${st.skippedRows.length > 8 ? `<div>… 另有 ${st.skippedRows.length - 8} 列</div>` : ''}
                   </div>`
                : '';

            box.innerHTML = `
                <div class="space-y-2">
                    <div class="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-[11px]">
                        <span class="font-black text-slate-700 truncate">📄 ${window.esc(st.fileName)}</span>
                        <span class="font-bold text-teal-700 shrink-0">將匯入 ${toImport.length} 筆</span>
                    </div>
                    ${sheetSelectorHtml}
                    <div class="flex items-center justify-between gap-2 flex-wrap text-[11px] font-bold px-0.5">
                        <span class="text-slate-600">有效 ${st.parsedRows.length} 筆${dupCount ? ` · 重複 ${dupCount} 筆` : ''}</span>
                        ${dupCount ? `
                        <label class="flex items-center gap-1.5 text-slate-700 cursor-pointer select-none">
                            <input type="checkbox" ${st.skipDuplicates ? 'checked' : ''} onchange="window._prImportState.skipDuplicates=this.checked; window._renderProcurementImportPreview();" class="rounded border-slate-300 text-teal-600">
                            <span>略過重複紀錄</span>
                        </label>` : ''}
                    </div>
                    ${toImport.length ? `
                    <div class="bg-white border border-slate-200 rounded-xl overflow-x-auto max-h-52 overflow-y-auto">
                        <table class="w-full text-left text-[10.5px]">
                            <thead class="bg-slate-50 text-slate-500 font-black sticky top-0">
                                <tr>
                                    <th class="px-2 py-1 whitespace-nowrap">到貨日期</th>
                                    <th class="px-2 py-1 whitespace-nowrap">物品名</th>
                                    <th class="px-2 py-1 whitespace-nowrap text-right">到貨數量</th>
                                </tr>
                            </thead>
                            <tbody>${tableRowsHtml}</tbody>
                        </table>
                        ${toImport.length > 20 ? `<div class="text-center text-[10.5px] font-bold text-slate-400 py-1.5 bg-slate-50 border-t border-slate-100">僅預覽前 20 筆，實際將匯入全部 ${toImport.length} 筆</div>` : ''}
                    </div>` : `<div class="text-center text-xs font-bold text-slate-400 py-4 bg-white border border-slate-200 rounded-xl">沒有可新增的紀錄</div>`}
                    ${skippedHtml}
                </div>`;

            btnConfirm.disabled = toImport.length === 0;
            btnConfirm.textContent = toImport.length ? `確認匯入 ${toImport.length} 筆` : '確認匯入';
            btnConfirm.className = toImport.length
                ? 'px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black shadow-xs active:scale-95 cursor-pointer'
                : 'px-4 py-2 rounded-xl bg-slate-300 text-white text-xs font-black cursor-not-allowed';
        };

        window.confirmProcurementImport = () => {
            if (!_requireProcurementAccess()) return;
            const st = window._prImportState;
            const toImport = st.skipDuplicates ? st.parsedRows.filter(r => !r.isDuplicate) : st.parsedRows;
            if (!toImport.length) return window.showToast('沒有可匯入的紀錄', true);

            const nowTs = Date.now();
            toImport.forEach((r, idx) => {
                window.procurementRecords.push({
                    id: 'pr_' + (nowTs + idx) + '_' + Math.random().toString(36).slice(2, 6),
                    name: r.name,
                    qty: r.qty,
                    remainQty: r.remainQty !== undefined ? r.remainQty : null,
                    unit: r.unit,
                    subCount: null,
                    subUnit: '',
                    category: r.category,
                    fillDate: r.fillDate,
                    requestDate: r.requestDate,
                    arrivalDate: r.arrivalDate,
                    buyDate: r.buyDate,
                    usedUpDate: r.usedUpDate || '',
                    totalPrice: null,
                    note: r.note || '',
                    createdAt: nowTs + idx,
                    updatedAt: nowTs + idx
                });
            });

            window.saveProcurementRecords();
            window.writeGalleryLog?.('匯入採購紀錄', `共 ${toImport.length} 筆`);
            document.getElementById('procurementImportModal')?.remove();
            window.renderProcurementPage();
            window.showToast(`✅ 已成功匯入 ${toImport.length} 筆採購紀錄！`);
        };

        window.openProcurementImportModal = () => {
            if (!_requireProcurementAccess()) return;
            document.getElementById('procurementImportModal')?.remove();
            window._prImportState = {
                workbook: null,
                sheetNames: [],
                activeSheet: '',
                fileName: '',
                parsedRows: [],
                skippedRows: [],
                skipDuplicates: true
            };
            const modalHtml = `
            <div id="procurementImportModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[10120] flex items-center justify-center p-3" onclick="if(event.target===this)this.remove()">
                <div class="bg-[#fdfbf7] rounded-2xl w-full max-w-[460px] max-h-[90dvh] flex flex-col shadow-2xl border-2 border-[#e5dfd3] overflow-hidden animate-pop-in" onclick="event.stopPropagation()">
                    <header class="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
                        <h3 class="font-black text-sm text-slate-800 flex items-center gap-1.5">
                            <i data-lucide="file-spreadsheet" class="w-4 h-4 text-teal-600"></i>
                            <span>匯入採購紀錄（Excel / CSV）</span>
                        </h3>
                        <button type="button" onclick="document.getElementById('procurementImportModal')?.remove()" class="text-slate-400 hover:text-slate-600 p-1">✕</button>
                    </header>
                    <div class="p-3.5 flex-1 min-h-0 overflow-y-auto space-y-3">
                        <div class="flex items-center gap-2">
                            <label class="flex-1 py-2.5 px-3 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-colors">
                                <i data-lucide="upload" class="w-3.5 h-3.5"></i>
                                <span>選擇 Excel / CSV 檔案</span>
                                <input type="file" accept=".xlsx,.xls,.csv" class="hidden" onchange="window.handleProcurementImportFile(this)">
                            </label>
                            <button type="button" onclick="window.downloadProcurementImportTemplate()" class="py-2.5 px-3 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-black flex items-center gap-1 shrink-0 active:scale-95 transition-colors">
                                <i data-lucide="download" class="w-3.5 h-3.5"></i>
                                <span>範本</span>
                            </button>
                        </div>
                        <div id="prImportPreviewBox"></div>
                    </div>
                    <footer class="px-4 py-2.5 bg-white border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
                        <button type="button" onclick="document.getElementById('procurementImportModal')?.remove()" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold">取消</button>
                        <button type="button" id="prImportConfirmBtn" disabled onclick="window.confirmProcurementImport()" class="px-4 py-2 rounded-xl bg-slate-300 text-white text-xs font-black cursor-not-allowed">確認匯入</button>
                    </footer>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
            if (window.lucide) lucide.createIcons({ root: document.getElementById('procurementImportModal') || undefined });
            window._renderProcurementImportPreview();
        };

        // === 儀表板分區視圖（清潔用品 / 辦公室用品 各一分區，只顯示物品名稱與剩餘數量） ===
        const _buildProcurementDashboardHtml = (data) => {
            const st = window._prState;
            const { summary, itemSummaries } = data;
            const q = String(st.searchQuery || '').trim().toLowerCase();

            const matchFilter = (it) => {
                if (q) {
                    return it.name.toLowerCase().includes(q)
                        || it.primaryUnit.toLowerCase().includes(q)
                        || it.category.toLowerCase().includes(q);
                }
                return true;
            };

            const sortItems = (arr) => [...arr].sort((a, b) => {
                const diff = (Number(b.remainingQty) || 0) - (Number(a.remainingQty) || 0);
                if (diff !== 0) return diff;
                return a.name.localeCompare(b.name, 'zh-Hant');
            });

            const cleanList = sortItems(itemSummaries.filter(it => it.category === '清潔用品' && matchFilter(it)));
            const officeList = sortItems(itemSummaries.filter(it => it.category === '辦公室用品' && matchFilter(it)));

            const renderItemTile = (it, defaultTileCls) => {
                const safeKeyJs = window.jsAttr(it.itemKey);
                const isZero = (Number(it.remainingQty) || 0) <= 0;
                const qtyColorCls = isZero
                    ? 'text-rose-600'
                    : (it.category === '清潔用品' ? 'text-teal-700' : 'text-indigo-700');

                const orderCount = Number(it.totalBatches) || 0;
                const nameLen = String(it.name || '').length;
                const nameSizeCls = nameLen <= 4
                    ? 'text-[10.5px] sm:text-[11.5px]'
                    : (nameLen <= 6
                        ? 'text-[9px] sm:text-[10px]'
                        : (nameLen <= 9 ? 'text-[8px] sm:text-[9px]' : 'text-[7.5px] sm:text-[8.5px]'));
                return `
                <div onclick="window.openProcurementItemDetailModal('${safeKeyJs}')" style="font-family: 'Noto Sans TC', 'Inter', system-ui, sans-serif;" class="doodle-tile ${defaultTileCls} relative min-w-0 px-1 sm:px-1.5 pt-3 sm:pt-3.5 pb-1.5 sm:pb-2 flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer">
                    <span class="absolute top-0.5 right-1 text-[7.5px] sm:text-[8.5px] font-bold px-1 py-0 rounded-full bg-amber-50 text-amber-700 border border-amber-200 leading-tight pointer-events-none" title="已訂購 ${orderCount} 次">${orderCount}次</span>
                    <div class="font-bold ${nameSizeCls} text-slate-900 leading-[1.15] break-all w-full" title="${window.escAttr(it.name)}">${window.esc(it.name)}</div>
                    <div class="font-bold text-[10.5px] sm:text-[12px] ${qtyColorCls} leading-tight w-full text-center">
                        <span>${window.esc(_prFmtNum(it.remainingQty, 2))}</span><span class="text-[9px] sm:text-[10px] font-bold ${qtyColorCls} ml-0.5">${window.esc(it.primaryUnit)}</span>
                    </div>
                </div>`;
            };

            const renderCategorySection = (opts) => {
                const { id, num, numCls, headingCls, iconSvg, title, items, totalAllInCat, tileCls, emptyText } = opts;
                const safeCatJs = window.jsAttr(title);
                const gridHtml = items.length
                    ? `<div class="grid grid-cols-5 gap-1 sm:gap-1.5">${items.map(it => renderItemTile(it, tileCls)).join('')}</div>`
                    : `<div class="rounded-xl bg-white/80 border border-dashed border-slate-300 py-5 px-3 text-center text-[11px] font-bold text-slate-400">
                        ${totalAllInCat > 0 ? '找不到符合的物品' : emptyText}
                       </div>`;

                return `
                <section id="${id}" class="space-y-2 scroll-mt-2">
                    <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-1.5 min-w-0">
                            <span class="doodle-num ${numCls}">${num}</span>
                            <h3 class="text-[13.5px] font-black ${headingCls} leading-tight truncate">${window.esc(title)}</h3>
                            ${iconSvg}
                            <span class="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-white border border-slate-200 text-slate-500 leading-none">${items.length} 種</span>
                        </div>
                        <button type="button" onclick="window.openProcurementEditor(null, '', '${safeCatJs}')" class="doodle-pill-btn px-2.5 py-0.5 text-[10.5px] text-slate-700 shrink-0 flex items-center gap-0.5">
                            <i data-lucide="plus" class="w-3 h-3"></i><span>新增</span>
                        </button>
                    </div>
                    ${gridHtml}
                </section>`;
            };

            return `
            <div class="w-full max-w-[680px] mx-auto pb-16">
                <div class="doodle-card-frame p-2.5 sm:p-3.5 space-y-3">
                    ${renderCategorySection({
                        id: 'prSectionClean',
                        num: 1,
                        numCls: 'doodle-num-3',
                        headingCls: 'doodle-heading-3',
                        iconSvg: PR_SVGS.sparkleClean,
                        title: '清潔用品',
                        items: cleanList,
                        totalAllInCat: summary.cleanItemCount,
                        tileCls: 'doodle-tile-cyan',
                        emptyText: '尚無清潔用品紀錄，點擊右上「新增」建立第一項物品'
                    })}

                    <hr class="doodle-dot-divider">

                    ${renderCategorySection({
                        id: 'prSectionOffice',
                        num: 2,
                        numCls: 'doodle-num-1',
                        headingCls: 'doodle-heading-1',
                        iconSvg: PR_SVGS.officeClip,
                        title: '辦公室用品',
                        items: officeList,
                        totalAllInCat: summary.officeItemCount,
                        tileCls: 'doodle-tile-lavender',
                        emptyText: '尚無辦公室用品紀錄，點擊右上「新增」建立第一項物品'
                    })}
                </div>
            </div>`;
        };

        window.toggleProcurementTableEditMode = () => {
            window._prState.tableEditMode = !window._prState.tableEditMode;
            window._renderProcurementBodyOnly();
        };

        // === 批量選取與批量處理 ===
        window.toggleProcurementSelectMode = (forceState = null) => {
            const st = window._prState;
            const next = typeof forceState === 'boolean' ? forceState : !st.selectMode;
            st.selectMode = next;
            if (!next) st.selectedIds = [];
            window._renderProcurementBodyOnly();
        };

        window.toggleProcurementRowSelect = (recId, checked = null) => {
            const st = window._prState;
            const id = String(recId || '');
            if (!id) return;
            const set = new Set(Array.isArray(st.selectedIds) ? st.selectedIds : []);
            const nextChecked = typeof checked === 'boolean' ? checked : !set.has(id);
            if (nextChecked) set.add(id);
            else set.delete(id);
            st.selectedIds = Array.from(set);
            window._renderProcurementBodyOnly();
        };

        window.toggleProcurementSelectAllFiltered = () => {
            const st = window._prState;
            const data = window.computeProcurementAnalytics();
            const filtered = _prGetFilteredTableRows(data.enrichedAll);
            if (!filtered.length) return;
            const set = new Set(Array.isArray(st.selectedIds) ? st.selectedIds : []);
            const allSelected = filtered.every(r => set.has(r.id));
            if (allSelected) {
                filtered.forEach(r => set.delete(r.id));
            } else {
                filtered.forEach(r => set.add(r.id));
            }
            st.selectedIds = Array.from(set);
            window._renderProcurementBodyOnly();
        };

        window.batchChangeProcurementCategory = (nextCat) => {
            if (!_requireProcurementAccess()) return;
            const st = window._prState;
            const ids = new Set(st.selectedIds || []);
            if (!ids.size) return window.showToast('請先選取至少一筆紀錄', true);
            const targetCat = nextCat === '辦公室用品' ? '辦公室用品' : '清潔用品';
            const nowTs = Date.now();
            let count = 0;
            (window.procurementRecords || []).forEach(r => {
                if (ids.has(r.id)) {
                    r.category = targetCat;
                    r.updatedAt = nowTs;
                    count++;
                }
            });
            if (!count) return;
            window.saveProcurementRecords();
            st.selectedIds = [];
            st.selectMode = false;
            window.renderProcurementPage();
            window.showToast(`✅ 已批量將 ${count} 筆切換為「${targetCat}」`);
        };

        window.openProcurementBatchDateModal = (mode = 'arrival') => {
            if (!_requireProcurementAccess()) return;
            const ids = window._prState.selectedIds || [];
            if (!ids.length) return window.showToast('請先選取至少一筆紀錄', true);
            document.getElementById('prBatchDateModal')?.remove();
            const isReq = mode === 'request';
            const title = isReq ? '批量修改申請日期' : '批量設定到貨日期';
            const todayStr = _prGetTodayStr();
            const html = `
            <div id="prBatchDateModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[10130] flex items-center justify-center p-4" onclick="if(event.target===this)this.remove()">
                <div class="bg-white rounded-2xl p-4 w-full max-w-[320px] shadow-2xl border border-slate-200 space-y-3 animate-pop-in" onclick="event.stopPropagation()">
                    <div class="flex items-center justify-between border-b border-slate-100 pb-2">
                        <h3 class="text-sm font-black text-slate-800">${title}</h3>
                        <button type="button" onclick="document.getElementById('prBatchDateModal')?.remove()" class="text-slate-400 hover:text-slate-600 p-1">✕</button>
                    </div>
                    <div class="text-xs font-bold text-slate-600 bg-slate-50 rounded-xl p-2.5 border border-slate-200/80">
                        已選取 <span class="text-teal-700 font-black">${ids.length}</span> 筆紀錄
                    </div>
                    <div>
                        <div class="flex items-center justify-between mb-1">
                            <label class="text-[11px] font-bold text-slate-500">${isReq ? '新的申請日期' : '到貨日期'}</label>
                            ${!isReq ? `<button type="button" onclick="document.getElementById('prBatchDateInput').value='';" class="text-[10px] font-bold text-purple-600 hover:underline cursor-pointer">設為待到貨</button>` : ''}
                        </div>
                        <input type="date" id="prBatchDateInput" value="${window.escAttr(todayStr)}" class="w-full border border-slate-300 rounded-xl p-2 text-sm font-mono font-bold text-center focus:border-teal-500 focus:outline-none">
                    </div>
                    <div class="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100">
                        <button type="button" onclick="document.getElementById('prBatchDateModal')?.remove()" class="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold cursor-pointer">取消</button>
                        <button type="button" onclick="window.confirmProcurementBatchDate('${isReq ? 'request' : 'arrival'}')" class="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black cursor-pointer">套用至 ${ids.length} 筆</button>
                    </div>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', html);
        };

        window.confirmProcurementBatchDate = (mode = 'arrival') => {
            if (!_requireProcurementAccess()) return;
            const st = window._prState;
            const ids = new Set(st.selectedIds || []);
            if (!ids.size) return;
            const dateVal = (document.getElementById('prBatchDateInput')?.value || '').trim();
            const isReq = mode === 'request';
            if (isReq && !dateVal) return window.showToast('請選擇申請日期', true);
            const nowTs = Date.now();
            let count = 0;
            (window.procurementRecords || []).forEach(r => {
                if (!ids.has(r.id)) return;
                if (isReq) {
                    r.requestDate = dateVal;
                    if (!r.arrivalDate) r.buyDate = dateVal;
                } else {
                    r.arrivalDate = dateVal;
                    r.buyDate = dateVal || r.requestDate || r.fillDate || _prGetTodayStr();
                    if (dateVal && (Number(r.qty) || 0) <= 0) r.qty = 1;
                    if (dateVal && (r.remainQty === null || r.remainQty === undefined)) r.remainQty = Number(r.qty) || 0;
                    if (!dateVal) r.remainQty = null;
                }
                r.updatedAt = nowTs;
                count++;
            });
            document.getElementById('prBatchDateModal')?.remove();
            if (!count) return;
            window.saveProcurementRecords();
            st.selectedIds = [];
            st.selectMode = false;
            window.renderProcurementPage();
            window.showToast(isReq ? `✅ 已批量更新 ${count} 筆申請日期` : (dateVal ? `✅ 已批量設定 ${count} 筆到貨日期（${dateVal}）` : `✅ 已批量設為「待到貨」（${count} 筆）`));
        };

        window.batchDeleteProcurementRecords = () => {
            if (!_requireProcurementAccess()) return;
            const st = window._prState;
            const ids = new Set(st.selectedIds || []);
            if (!ids.size) return window.showToast('請先選取至少一筆紀錄', true);
            const runBatchDelete = () => {
                window.showConfirm(
                    '批量刪除採購紀錄',
                    `確定要刪除已選取的 ${ids.size} 筆採購紀錄嗎？刪除後將同步雲端且無法復原。`,
                    () => {
                        window.procurementRecords = (window.procurementRecords || []).filter(r => !ids.has(r.id));
                        window.saveProcurementRecords();
                        window.writeGalleryLog?.('批量刪除採購紀錄', `共 ${ids.size} 筆`);
                        st.selectedIds = [];
                        st.selectMode = false;
                        window.renderProcurementPage();
                        window.showToast(`🗑️ 已批量刪除 ${ids.size} 筆採購紀錄`);
                    }
                );
            };
            if (!window.isAdminUnlocked?.()) {
                if (typeof window.openAdminAuthModal !== 'function') {
                    return window.showToast?.('🔒 批量刪除採購紀錄僅限管理員操作', true);
                }
                window.openAdminAuthModal({
                    title: `管理員驗證（批量刪除 ${ids.size} 筆採購紀錄）`,
                    forcePrompt: true,
                    onSuccess: runBatchDelete
                });
                return;
            }
            runBatchDelete();
        };

        // === 明細表格視圖（序號 / 物品名稱 / 數量 / 單位 / 申請日期 / 到貨日期；支援批量選取與操作開關） ===
        const _buildProcurementTableHtml = (data) => {
            const st = window._prState;
            const editMode = !!st.tableEditMode;
            const selectMode = !!st.selectMode;
            const selectedSet = new Set(Array.isArray(st.selectedIds) ? st.selectedIds : []);
            const showCatTag = st.tableCategory === '全部';
            const filtered = _prGetFilteredTableRows(data.enrichedAll);
            const allFilteredSelected = filtered.length > 0 && filtered.every(r => selectedSet.has(r.id));
            const selectedCount = filtered.filter(r => selectedSet.has(r.id)).length;
            const totalSelectedCount = selectedSet.size;
            const colSpanTotal = 6 + (editMode ? 1 : 0) + (selectMode ? 1 : 0);

            const curYear = parseInt(_prGetTodayStr().slice(0, 4), 10);
            const yearSet = new Set([curYear - 1, curYear, curYear + 1, parseInt(st.tableYear, 10) || curYear]);
            (data.enrichedAll || []).forEach(r => {
                const y = parseInt(String(r.arrivalDate || r.requestDate || r.buyDate || '').slice(0, 4), 10);
                if (y >= 2020 && y <= 2100) yearSet.add(y);
            });
            const yearOptions = Array.from(yearSet).sort((a, b) => b - a);

            const periodLabel = st.tablePeriodMode === 'month'
                ? `${st.tableYear}年${parseInt(st.tableMonth, 10)}月`
                : (st.tablePeriodMode === 'year' ? `${st.tableYear}年` : '全部期間');

            const orderCountMap = new Map();
            (data.itemSummaries || []).forEach(it => {
                orderCountMap.set(it.itemKey, Number(it.totalBatches) || 0);
            });

            const rowsHtml = filtered.length
                ? filtered.map((r, idx) => {
                    const safeId = window.jsAttr(r.id);
                    const isClean = r.category === '清潔用品';
                    const isSelected = selectedSet.has(r.id);
                    const qtyText = r.qty > 0 ? _prFmtNum(r.qty, 2) : '—';
                    const unitText = r.unit || '—';
                    const orderCount = orderCountMap.get(r.itemKey) || 1;
                    const displayReqDate = r.requestDate
                        ? String(r.requestDate).slice(5)
                        : '—';
                    const reqCellHtml = `<span class="font-mono text-[10px] font-bold text-slate-500 leading-none" title="${window.escAttr(r.requestDate || '')}">${window.esc(displayReqDate)}</span>`;
                    const displayDate = r.arrivalDate
                        ? String(r.arrivalDate).slice(5)
                        : '';
                    const arrCellHtml = r.arrivalDate
                        ? `<span class="font-mono text-[10px] font-bold text-slate-600 leading-none" title="${window.escAttr(r.arrivalDate)}">${window.esc(displayDate)}</span>`
                        : `<button type="button" onclick="event.stopPropagation(); window.openProcurementArrivalPicker('${safeId}');" class="px-1 py-[1px] rounded-full bg-purple-100 hover:bg-purple-200 text-purple-700 text-[9px] font-black leading-tight cursor-pointer">待到貨</button>`;

                    const orderCountTagHtml = `<button type="button" onclick="event.stopPropagation(); window.openProcurementItemDetailModal('${window.jsAttr(r.itemKey)}');" class="text-[8.5px] font-bold px-1 py-0 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 leading-tight shrink-0 cursor-pointer active:scale-95 transition-colors" title="點擊查看「${window.escAttr(r.name)}」全部 ${orderCount} 次訂購明細">${orderCount}次</button>`;
                    const rHref = _prSafeUrl(r.link);
                    const rowImgBtnHtml = r.image
                        ? `<button type="button" onclick="event.stopPropagation(); const rec=(window.procurementRecords||[]).find(x=>x.id==='${safeId}'); if(rec&&rec.image) window.openProcurementImagePreview(rec.image, '${window.jsAttr(r.name)}');" class="p-[1px] rounded bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-200 leading-none shrink-0 cursor-pointer" title="查看圖片"><i data-lucide="image" class="w-2.5 h-2.5"></i></button>`
                        : '';
                    const rowLinkBtnHtml = rHref
                        ? `<a href="${window.escAttr(rHref)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation();" class="p-[1px] rounded bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 leading-none shrink-0" title="開啟連結"><i data-lucide="link" class="w-2.5 h-2.5"></i></a>`
                        : '';
                    const catTagHtml = (showCatTag && !editMode && !selectMode)
                        ? `<span class="text-[8.5px] font-black px-1 py-0 rounded-full border leading-tight shrink-0 ${isClean ? 'bg-[#ecf9fb] text-[#257282] border-[#8bd0dc]' : 'bg-[#f4f2fb] text-[#534d82] border-[#b5aed8]'}">${isClean ? '清潔' : '辦公'}</span>`
                        : '';
                    const noteHtml = r.note
                        ? `<div class="text-[9px] font-bold text-slate-400 truncate max-w-[140px] leading-tight" title="${window.escAttr(r.note)}">${window.esc(r.note)}</div>`
                        : '';
                    const rowBgCls = isSelected ? 'bg-teal-50/70' : (idx % 2 === 0 ? 'bg-white' : 'bg-[#faf8f3]');

                    return `
                    <tr ${selectMode ? `onclick="window.toggleProcurementRowSelect('${safeId}')"` : ''} class="border-t border-[#e5dfd3] ${rowBgCls} hover:bg-teal-50/50 transition-colors ${selectMode ? 'cursor-pointer select-none' : ''}">
                        ${selectMode ? `<td class="px-0.5 py-[2px] text-center align-middle border-r border-[#e5dfd3]" onclick="event.stopPropagation();">
                            <input type="checkbox" ${isSelected ? 'checked' : ''} onchange="window.toggleProcurementRowSelect('${safeId}', this.checked)" class="w-3.5 h-3.5 rounded border-slate-300 text-teal-600 cursor-pointer accent-teal-600">
                        </td>` : ''}
                        <td class="px-1 py-[2px] text-center font-mono text-[10px] font-bold text-slate-400 whitespace-nowrap align-middle leading-tight border-r border-[#e5dfd3]">${idx + 1}</td>
                        <td class="px-1 py-[2px] align-middle border-r border-[#e5dfd3]">
                            <div class="flex items-center justify-between gap-1 min-w-0">
                                <div class="flex items-center gap-0.5 min-w-0">
                                    <span class="font-bold text-[11px] text-slate-900 leading-tight truncate">${window.esc(r.name)}</span>
                                    ${orderCountTagHtml}${rowImgBtnHtml}${rowLinkBtnHtml}
                                </div>
                                ${catTagHtml}
                            </div>
                            ${noteHtml}
                        </td>
                        <td class="px-1 py-[2px] font-mono text-[10px] font-bold text-slate-800 whitespace-nowrap text-center align-middle leading-tight border-r border-[#e5dfd3]">${window.esc(qtyText)}</td>
                        <td class="px-1 py-[2px] text-[10px] font-bold text-slate-600 whitespace-nowrap text-center align-middle leading-tight border-r border-[#e5dfd3]">${window.esc(unitText)}</td>
                        <td class="px-1 py-[2px] text-center whitespace-nowrap align-middle leading-tight border-r border-[#e5dfd3]">${reqCellHtml}</td>
                        <td class="px-1 py-[2px] text-center whitespace-nowrap align-middle leading-tight ${editMode ? 'border-r border-[#e5dfd3]' : ''}">${arrCellHtml}</td>
                        ${editMode ? `<td class="px-1 py-[2px] whitespace-nowrap text-center align-middle leading-tight sticky right-0 z-10 ${rowBgCls} shadow-[-3px_0_5px_-3px_rgba(0,0,0,0.12)]" onclick="event.stopPropagation();">
                            <div class="inline-flex items-center gap-0.5">
                                <button type="button" onclick="window.toggleProcurementRecordCategory('${safeId}')" title="切換為${isClean ? '辦公室用品' : '清潔用品'}" class="px-1 py-[1px] rounded-md border text-[10px] font-bold leading-tight cursor-pointer active:scale-95 transition-colors ${isClean ? 'bg-[#f4f2fb] hover:bg-[#eae6f8] text-[#534d82] border-[#b5aed8]' : 'bg-[#ecf9fb] hover:bg-[#dff4f8] text-[#257282] border-[#8bd0dc]'}">${isClean ? '→辦公' : '→清潔'}</button>
                                <button type="button" onclick="window.openProcurementEditor('${safeId}')" class="px-1 py-[1px] rounded-md bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-600 border border-slate-300 text-[10px] font-bold leading-tight cursor-pointer">改</button>
                                <button type="button" onclick="window.deleteProcurementRecord('${safeId}')" class="px-1 py-[1px] rounded-md bg-white hover:bg-rose-50 text-rose-500 hover:text-rose-600 border border-rose-200 text-[10px] font-bold leading-tight cursor-pointer">刪</button>
                            </div>
                        </td>` : ''}
                    </tr>`;
                }).join('')
                : `<tr><td colspan="${colSpanTotal}" class="py-12 text-center text-xs font-bold text-slate-400">
                    ${periodLabel}（${window.esc(st.tableCategory === '全部' ? '全部類型' : st.tableCategory)}）查無採購紀錄
                   </td></tr>`;

            const batchBarHtml = selectMode ? `
                <div class="bg-teal-50/95 border border-teal-200 rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 flex-wrap shadow-2xs">
                    <div class="flex items-center gap-2 text-xs font-black text-teal-900">
                        <span>已選取 <span class="font-mono text-teal-700">${totalSelectedCount}</span> 筆${selectedCount !== totalSelectedCount ? `（當前顯示 ${selectedCount} 筆）` : ''}</span>
                        <button type="button" onclick="window.toggleProcurementSelectAllFiltered()" class="px-2 py-0.5 rounded-lg bg-white hover:bg-teal-100 text-teal-700 border border-teal-300 text-[11px] font-bold cursor-pointer">${allFilteredSelected ? '取消全選' : '全選'}</button>
                    </div>
                    <div class="flex items-center gap-1 flex-wrap">
                        <button type="button" onclick="window.openProcurementBatchDateModal('request')" ${totalSelectedCount ? '' : 'disabled'} class="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-700 border border-slate-300 text-[11px] font-black cursor-pointer">改申請日</button>
                        <button type="button" onclick="window.openProcurementBatchDateModal('arrival')" ${totalSelectedCount ? '' : 'disabled'} class="px-2 py-1 rounded-lg bg-white hover:bg-teal-100 disabled:opacity-40 text-teal-700 border border-teal-300 text-[11px] font-black cursor-pointer">改到貨日</button>
                        <button type="button" onclick="window.batchChangeProcurementCategory('清潔用品')" ${totalSelectedCount ? '' : 'disabled'} class="px-2 py-1 rounded-lg bg-[#ecf9fb] hover:bg-[#dff4f8] disabled:opacity-40 text-[#257282] border border-[#8bd0dc] text-[11px] font-black cursor-pointer">→清潔</button>
                        <button type="button" onclick="window.batchChangeProcurementCategory('辦公室用品')" ${totalSelectedCount ? '' : 'disabled'} class="px-2 py-1 rounded-lg bg-[#f4f2fb] hover:bg-[#eae6f8] disabled:opacity-40 text-[#534d82] border border-[#b5aed8] text-[11px] font-black cursor-pointer">→辦公</button>
                        <button type="button" onclick="window.batchDeleteProcurementRecords()" ${totalSelectedCount ? '' : 'disabled'} class="px-2 py-1 rounded-lg bg-rose-500 hover:bg-rose-600 disabled:opacity-40 text-white text-[11px] font-black cursor-pointer">刪除</button>
                        <button type="button" onclick="window.toggleProcurementSelectMode(false)" class="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-500 border border-slate-200 text-[11px] font-bold cursor-pointer">取消</button>
                    </div>
                </div>` : '';

            return `
            <div class="w-full max-w-[680px] mx-auto pb-16 space-y-2.5">
                <div class="bg-[#faf8f4] rounded-2xl border border-[#dcd5c7] p-2.5 space-y-2 shadow-2xs">
                    <div class="flex items-center justify-between gap-2 flex-wrap">
                        <div class="inline-flex bg-[#ece6da] p-0.5 rounded-xl border border-[#dfd8ca]">
                            <button type="button" onclick="window.setProcurementTablePeriodMode('all')" class="px-2.5 py-1 rounded-lg text-[11px] font-black transition-all cursor-pointer ${st.tablePeriodMode === 'all' ? 'bg-white text-teal-700 shadow-2xs' : 'text-slate-600'}">全部</button>
                            <button type="button" onclick="window.setProcurementTablePeriodMode('month')" class="px-2.5 py-1 rounded-lg text-[11px] font-black transition-all cursor-pointer ${st.tablePeriodMode === 'month' ? 'bg-white text-teal-700 shadow-2xs' : 'text-slate-600'}">每月</button>
                            <button type="button" onclick="window.setProcurementTablePeriodMode('year')" class="px-2.5 py-1 rounded-lg text-[11px] font-black transition-all cursor-pointer ${st.tablePeriodMode === 'year' ? 'bg-white text-teal-700 shadow-2xs' : 'text-slate-600'}">每年</button>
                        </div>

                        ${st.tablePeriodMode !== 'all' ? `
                        <div class="flex items-center gap-1">
                            <button type="button" onclick="window.stepProcurementTablePeriod(-1)" class="w-7 h-7 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-600 font-black flex items-center justify-center active:scale-95 cursor-pointer">‹</button>
                            <select onchange="window.setProcurementTableYear(this.value)" class="bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-mono font-black text-slate-800 focus:outline-none">
                                ${yearOptions.map(y => `<option value="${y}" ${String(y) === st.tableYear ? 'selected' : ''}>${y}年</option>`).join('')}
                            </select>
                            ${st.tablePeriodMode === 'month' ? `
                            <select onchange="window.setProcurementTableMonth(this.value)" class="bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-mono font-black text-teal-700 focus:outline-none">
                                ${Array.from({ length: 12 }, (_, idx) => {
                                    const mStr = String(idx + 1).padStart(2, '0');
                                    return `<option value="${mStr}" ${mStr === st.tableMonth ? 'selected' : ''}>${idx + 1}月</option>`;
                                }).join('')}
                            </select>` : ''}
                            <button type="button" onclick="window.stepProcurementTablePeriod(1)" class="w-7 h-7 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-600 font-black flex items-center justify-center active:scale-95 cursor-pointer">›</button>
                        </div>` : `<span class="text-[11px] font-bold text-slate-500 font-mono">共 ${filtered.length} 筆</span>`}
                    </div>

                    <div class="flex items-center justify-between gap-1.5 flex-nowrap overflow-x-auto scrollbar-hide pt-1.5 border-t border-dashed border-[#e2dccf]">
                        <div class="flex items-center gap-1 shrink-0">
                            <button type="button" onclick="window.setProcurementTableCategory('全部')" class="px-2 py-1 rounded-full text-[11px] font-black border transition-colors cursor-pointer whitespace-nowrap ${st.tableCategory === '全部' ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'}">全部</button>
                            <button type="button" onclick="window.setProcurementTableCategory('清潔用品')" class="px-2 py-1 rounded-full text-[11px] font-black border transition-colors cursor-pointer whitespace-nowrap ${st.tableCategory === '清潔用品' ? 'bg-[#2f8296] text-white border-[#2f8296]' : 'bg-[#ecf9fb] text-[#257282] border-[#8bd0dc] hover:bg-[#dff4f8]'}">清潔用品</button>
                            <button type="button" onclick="window.setProcurementTableCategory('辦公室用品')" class="px-2 py-1 rounded-full text-[11px] font-black border transition-colors cursor-pointer whitespace-nowrap ${st.tableCategory === '辦公室用品' ? 'bg-[#5f598f] text-white border-[#5f598f]' : 'bg-[#f4f2fb] text-[#534d82] border-[#b5aed8] hover:bg-[#eae6f8]'}">辦公室用品</button>
                        </div>

                        <div class="flex items-center gap-1 shrink-0">
                            ${st.tablePeriodMode !== 'all' ? `<span class="text-[10.5px] font-bold text-slate-400 font-mono hidden sm:inline whitespace-nowrap">共 ${filtered.length} 筆</span>` : ''}
                            <button type="button" onclick="window.toggleProcurementSelectMode()" title="多選並批量處理採購紀錄" class="inline-flex items-center gap-1 px-2 py-1 rounded-full border text-[11px] font-black transition-all cursor-pointer whitespace-nowrap ${selectMode ? 'bg-teal-600 text-white border-teal-600 shadow-2xs' : 'bg-white text-slate-600 border-slate-300 hover:bg-teal-50 hover:text-teal-700 hover:border-teal-300'}">
                                <i data-lucide="check-square" class="w-3 h-3"></i>
                                <span>選取</span>
                            </button>
                            <button type="button" onclick="window.toggleProcurementTableEditMode()" title="開啟或關閉表格內的修改與刪除按鈕" class="inline-flex items-center gap-1 px-2 py-1 rounded-full border text-[11px] font-black transition-all cursor-pointer whitespace-nowrap ${editMode ? 'bg-amber-500 text-white border-amber-500 shadow-2xs' : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'}">
                                <i data-lucide="settings" class="w-3 h-3"></i>
                                <span>操作</span>
                                <span class="w-5 h-3 rounded-full relative inline-flex items-center transition-colors ${editMode ? 'bg-white/30 justify-end' : 'bg-slate-200 justify-start'} p-0.5">
                                    <span class="w-2 h-2 rounded-full bg-white shadow-2xs"></span>
                                </span>
                            </button>
                            <button type="button" onclick="window.downloadProcurementExcel(true)" title="匯出目前篩選表格" class="w-7 h-7 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center justify-center active:scale-95 cursor-pointer shrink-0">
                                <i data-lucide="download" class="w-3.5 h-3.5"></i>
                            </button>
                        </div>
                    </div>
                </div>

                ${batchBarHtml}

                <div class="bg-white rounded-2xl border border-[#dcd5c7] overflow-hidden shadow-2xs">
                    <div class="overflow-x-auto" style="-webkit-overflow-scrolling: touch;">
                        <table class="w-full text-left border-collapse">
                            <thead class="bg-[#f3eee3] text-slate-600 text-[10px] font-black border-b border-[#dfd8ca]">
                                <tr>
                                    ${selectMode ? `<th class="px-0.5 py-1 whitespace-nowrap text-center w-[24px] border-r border-[#dfd8ca]">
                                        <input type="checkbox" ${allFilteredSelected ? 'checked' : ''} onchange="window.toggleProcurementSelectAllFiltered()" class="w-3.5 h-3.5 rounded border-slate-300 text-teal-600 cursor-pointer accent-teal-600" title="全選 / 取消全選">
                                    </th>` : ''}
                                    <th class="px-1 w-[26px] py-1 whitespace-nowrap text-center border-r border-[#dfd8ca]">序號</th>
                                    <th class="px-1 py-1 whitespace-nowrap border-r border-[#dfd8ca]">物品名稱</th>
                                    <th class="px-1 w-[32px] py-1 whitespace-nowrap text-center border-r border-[#dfd8ca]">數量</th>
                                    <th class="px-1 w-[28px] py-1 whitespace-nowrap text-center border-r border-[#dfd8ca]">單位</th>
                                    <th class="px-1 w-[46px] py-1 whitespace-nowrap text-center border-r border-[#dfd8ca]">申請日</th>
                                    <th class="px-1 w-[48px] py-1 whitespace-nowrap text-center ${editMode ? 'border-r border-[#dfd8ca]' : ''}">到貨日</th>
                                    ${editMode ? '<th class="px-1 py-1 whitespace-nowrap text-center w-[90px] sticky right-0 z-10 bg-[#f3eee3] shadow-[-3px_0_5px_-3px_rgba(0,0,0,0.12)]">操作</th>' : ''}
                                </tr>
                            </thead>
                            <tbody>${rowsHtml}</tbody>
                        </table>
                    </div>
                </div>
            </div>`;
        };

        window._renderProcurementBodyOnly = () => {
            const bodyEl = document.getElementById('prBodyContainer');
            if (!bodyEl) return window.renderProcurementPage();
            const wrap = document.getElementById('prScrollWrap');
            const prevScroll = wrap ? wrap.scrollTop : 0;
            const data = window.computeProcurementAnalytics();
            bodyEl.innerHTML = window._prState.pageTab === 'table'
                ? _buildProcurementTableHtml(data)
                : _buildProcurementDashboardHtml(data);
            if (wrap) wrap.scrollTop = prevScroll;
            if (window.lucide) lucide.createIcons({ root: bodyEl });
        };

        window.renderProcurementPage = () => {
            window.ensureProcurementPageMounted();
            const page = $('procurementPage');
            if (!page) return;
            if (!_canAccessProcurement()) {
                page.innerHTML = '';
                return;
            }
            const st = window._prState;
            const data = window.computeProcurementAnalytics();
            const { summary } = data;

            const prevListScroll = document.getElementById('prScrollWrap')?.scrollTop || 0;
            const totalCount = Array.isArray(window.procurementRecords) ? window.procurementRecords.length : 0;
            const searchVal = st.pageTab === 'table' ? (st.tableSearch || '') : (st.searchQuery || '');
            const searchHandler = st.pageTab === 'table'
                ? 'window.setProcurementTableSearch(this.value)'
                : 'window.setProcurementSearch(this.value)';

            page.innerHTML = `
                <div class="px-3 pt-2.5 pb-2 bg-[#fdfbf7] border-b border-[#e5dfd3] shrink-0 space-y-2">
                    <div class="max-w-[680px] mx-auto w-full space-y-2">
                        <div class="flex items-center justify-between gap-2">
                            <div class="flex flex-col sm:flex-row sm:items-center sm:gap-2 min-w-0">
                                <h2 class="text-[15px] font-black text-slate-800 tracking-wide leading-tight shrink-0">採購紀錄</h2>
                                <span class="text-[10px] sm:text-[10.5px] font-bold text-slate-400 leading-tight truncate">${summary.totalItems} 種 · 本月 ${summary.monthCount} 筆</span>
                            </div>
                            <div class="flex items-center gap-1 sm:gap-1.5 shrink-0">
                                <button type="button" onclick="window.clearAllProcurementRecords()" title="清空全部採購紀錄" class="px-2 h-8 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-[11px] font-black flex items-center gap-1 active:scale-95 transition-colors cursor-pointer ${totalCount ? '' : 'opacity-50'}">
                                    <i data-lucide="trash-2" class="w-3.5 h-3.5"></i><span>清空</span>
                                </button>
                                <button type="button" onclick="window.openProcurementImportModal()" title="匯入 Excel / CSV" class="w-8 h-8 rounded-xl bg-white hover:bg-teal-50 text-slate-600 hover:text-teal-700 border border-[#e5dfd3] flex items-center justify-center active:scale-95 transition-colors cursor-pointer">
                                    <i data-lucide="upload" class="w-3.5 h-3.5"></i>
                                </button>
                                <button type="button" onclick="window.openProcurementExportModal()" title="匯出統計與 Excel" class="w-8 h-8 rounded-xl bg-white hover:bg-slate-100 text-slate-600 border border-[#e5dfd3] flex items-center justify-center active:scale-95 transition-colors cursor-pointer">
                                    <i data-lucide="download" class="w-3.5 h-3.5"></i>
                                </button>
                                <button type="button" onclick="window.openProcurementEditor()" class="px-2.5 sm:px-3 h-8 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black flex items-center gap-1 shadow-2xs active:scale-95 transition-colors cursor-pointer">
                                    <i data-lucide="plus" class="w-3.5 h-3.5"></i><span>記一筆</span>
                                </button>
                            </div>
                        </div>

                        <div class="flex items-center gap-1.5">
                            <div class="inline-flex bg-[#f0ebe1] p-0.5 rounded-xl border border-[#e2dacb] shrink-0">
                                <button type="button" id="prTabBtnDashboard" onclick="window.setProcurementPageTab('dashboard')" class="px-3 py-1 rounded-lg text-[11.5px] font-black transition-colors cursor-pointer flex items-center gap-1 ${st.pageTab === 'dashboard' ? 'bg-white text-teal-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'}">
                                    <i data-lucide="layout-grid" class="w-3.5 h-3.5"></i><span>分區總覽</span>
                                </button>
                                <button type="button" id="prTabBtnTable" onclick="window.setProcurementPageTab('table')" class="px-3 py-1 rounded-lg text-[11.5px] font-black transition-colors cursor-pointer flex items-center gap-1 ${st.pageTab === 'table' ? 'bg-white text-teal-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'}">
                                    <i data-lucide="table-2" class="w-3.5 h-3.5"></i><span>明細表格</span>
                                </button>
                            </div>
                            <div class="relative flex-1 min-w-0">
                                <i data-lucide="search" class="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"></i>
                                <input type="text" id="prSearchInput" value="${window.escAttr(searchVal)}"
                                    oninput="${searchHandler}"
                                    placeholder="搜尋物品名..."
                                    class="w-full bg-white border border-[#e5dfd3] rounded-xl pl-8 pr-2.5 py-1.5 text-xs font-bold text-slate-800 placeholder-slate-400 focus:border-teal-500 focus:outline-none">
                            </div>
                        </div>
                    </div>
                </div>

                <div id="prScrollWrap" class="flex-1 min-h-0 overflow-y-auto px-2 sm:px-3 pt-2.5 pb-4 scrollbar-hide" style="-webkit-overflow-scrolling: touch;">
                    <div id="prBodyContainer">${st.pageTab === 'table' ? _buildProcurementTableHtml(data) : _buildProcurementDashboardHtml(data)}</div>
                </div>`;

            const wrap = document.getElementById('prScrollWrap');
            if (wrap && prevListScroll) wrap.scrollTop = prevListScroll;
            if (window.lucide) lucide.createIcons({ root: page });
        };
