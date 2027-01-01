// 圖庫批次上傳與佇列模組（按需延遲載入：上傳視窗、壓縮佇列、QR 自動辨識、離線補傳）
        window.isBatchMergedView = false;
        window.mergedBatchForm = { prefix: "", code: "", markStatus: "", category: "", time: "" };
        window._batchCategoryLocked = false;


        window.openUploadBatchModal = () => { 
            window.isBatchMergedView = window.pendingUploadImages.length > 1;
            const { time } = getNowInputStrs();
            window._batchCategoryLocked = false;
            window._batchManualUnlockCat = false;
            window.keypadStore = {};
            window.mergedBatchForm = {
                prefix: "", code: "", markStatus: "",
                category: "",
                time: time
            };
            window.pendingUploadImages.forEach(it => { it._categoryLocked = false; it._manualUnlockCat = false; });
            const modal = $('uploadBatchModal');
            if (modal) {
                modal.classList.remove('hidden');
                modal.classList.add('flex');
            }
            window.renderUploadBatchList();
            window.safeCreateIcons({ root: modal || undefined });

            setTimeout(() => {
                if (window.isBatchMergedView) {
                    window.setKeypadTarget('merged');
                } else if (window.pendingUploadImages.length > 0) {
                    window.setKeypadTarget(window.pendingUploadImages[0].tempId);
                }
            }, 60);
        };

const FIRST_FLOOR_EARLY_CLOSE_ALLOWED = new Set(['1-002', '1-020', '1-023']);

        window.canSelectEarlyCloseForStall = (titleOrPrefix, codeOpt = undefined) => {
            let raw = codeOpt !== undefined
                ? `${String(titleOrPrefix || '').trim()}${formatStallCode(codeOpt || '')}`
                : String(titleOrPrefix || '').trim();
            raw = raw.replace(/^#/, '').trim().toUpperCase();
            const isFirstFloor = /^1-/.test(raw) || raw.startsWith('一樓');
            if (!isFirstFloor) return true;
            const numMatch = raw.replace(/^(?:1-|一樓)/, '').match(/\d+/);
            if (!numMatch) return false;
            const normId = `1-${String(parseInt(numMatch[0], 10)).padStart(3, '0')}`;
            return FIRST_FLOOR_EARLY_CLOSE_ALLOWED.has(normId);
        };

        window.updateBatchEarlyCloseBtnState = () => {
            const batchCats = ['提早收工', '清潔', '營業相', '測溫相', '返豬相'];
            const applyRowCatBtns = (prefixId, timeStr, prefixVal, codeVal, curCat, setCatFn, manualUnlocked = false) => {
                const isPorkTime = !manualUnlocked && window.isPorkReturnTimeWindow(timeStr);
                const earlyAllowed = manualUnlocked || window.canSelectEarlyCloseForStall(prefixVal, codeVal);
                if (isPorkTime) {
                    if (curCat !== '返豬相') setCatFn('返豬相');
                    batchCats.forEach(cat => {
                        const btn = $(`${prefixId}${cat}`);
                        if (!btn) return;
                        if (cat === '返豬相') {
                            btn.className = 'flex-1 py-[5px] rounded-lg text-[12px] font-bold border transition-all active:scale-95 bg-rose-500 text-white border-rose-500 shadow-xs';
                            btn.textContent = '返豬相';
                            btn.title = '';
                        } else {
                            btn.className = 'flex-1 py-[5px] rounded-lg text-[11px] font-bold border transition-all bg-slate-100 text-slate-400 border-slate-200 cursor-pointer opacity-75 hover:bg-slate-200/70';
                            btn.textContent = `🔒${cat}`;
                            btn.title = '06:00–07:50 預設鎖定為「返豬相」（點擊可手動解除鎖定）';
                        }
                    });
                    return;
                }
                if (!earlyAllowed && (curCat === '提早收工' || curCat === '收工')) {
                    setCatFn('');
                    curCat = '';
                }
                batchCats.forEach(cat => {
                    const btn = $(`${prefixId}${cat}`);
                    if (!btn) return;
                    if (cat === '提早收工' && !earlyAllowed) {
                        btn.className = 'flex-1 py-[5px] rounded-lg text-[11px] font-bold border transition-all bg-slate-100 text-slate-400 border-slate-200 cursor-pointer opacity-75 hover:bg-slate-200/70';
                        btn.textContent = '🔒提早收工';
                        btn.title = '一樓預設僅限 1-002、1-020、1-023（點擊可手動解除鎖定）';
                    } else {
                        const isSelected = curCat === cat;
                        btn.className = `flex-1 py-[5px] rounded-lg text-[12px] font-bold border transition-all active:scale-95 ${isSelected ? 'bg-amber-500 text-white border-amber-500 shadow-xs' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'}`;
                        btn.textContent = cat;
                        btn.title = '';
                    }
                });
            };

            if (window.isBatchMergedView) {
                applyRowCatBtns(
                    'merged-cat-btn-',
                    window.mergedBatchForm.time || '12:00',
                    window.mergedBatchForm.prefix,
                    window.mergedBatchForm.code,
                    window.mergedBatchForm.category,
                    (v) => { window.mergedBatchForm.category = v; window._batchCategoryLocked = (v === '返豬相'); },
                    !!window._batchManualUnlockCat
                );
            } else {
                (window.pendingUploadImages || []).forEach(it => {
                    applyRowCatBtns(
                        `btn-cat-${it.tempId}-`,
                        it.time || '12:00',
                        it.prefix,
                        it.code,
                        it.category,
                        (v) => { it.category = v; it._categoryLocked = (v === '返豬相'); },
                        !!it._manualUnlockCat
                    );
                });
            }
        };

        window.checkGalleryStallExists = (prefix, codeRaw, category = '') => {
            const cat = String(category || '').trim();
            if (cat === '測溫相' || cat === '返豬相') {
                return { ok: true, skipped: true, empty: false, fullCode: '' };
            }
            const pClean = String(prefix || '').trim().toUpperCase();
            const formattedCode = formatStallCode(codeRaw || '');
            if (!pClean || !formattedCode) {
                return { ok: false, skipped: false, empty: true, fullCode: `${pClean}${formattedCode}`.trim() };
            }
            const fullCode = `${pClean}${formattedCode}`;
            const found = typeof window.getStallById === 'function'
                ? window.getStallById(fullCode)
                : (window.stallList || []).find(s => String(s.id || '').toUpperCase() === fullCode);
            return { ok: Boolean(found), skipped: false, empty: false, fullCode, stall: found || null };
        };

        window.updateBatchUploadBtnState = () => {
            const btn = document.querySelector('#uploadBatchModal button[onclick*="confirmBatchUpload"]');
            if (!btn) return;

            let invalidStallCode = '';
            if (window.isBatchMergedView) {
                const res = window.checkGalleryStallExists(
                    window.mergedBatchForm.prefix,
                    window.mergedBatchForm.code,
                    window.mergedBatchForm.category
                );
                if (!res.ok && !res.skipped && !res.empty) {
                    invalidStallCode = res.fullCode;
                }
            } else {
                const list = window.pendingUploadImages || [];
                for (let i = 0; i < list.length; i++) {
                    const it = list[i];
                    const res = window.checkGalleryStallExists(it.prefix, it.code, it.category);
                    if (!res.ok && !res.skipped && !res.empty) {
                        invalidStallCode = res.fullCode;
                        break;
                    }
                }
            }

            const isBlocked = Boolean(invalidStallCode);
            if (btn.dataset.stallBlocked === (isBlocked ? '1' : '0') && btn.dataset.invalidCode === invalidStallCode) {
                return;
            }
            btn.dataset.stallBlocked = isBlocked ? '1' : '0';
            btn.dataset.invalidCode = invalidStallCode;

            if (isBlocked) {
                btn.className = 'px-4 py-1.5 bg-slate-300 text-slate-500 rounded-xl text-xs font-bold shadow-none cursor-not-allowed flex items-center transition-all';
                btn.title = `檔主查核查無「${invalidStallCode}」，請修改檔號名稱後再上傳`;
                btn.innerHTML = '<i data-lucide="ban" class="w-3.5 h-3.5 mr-1"></i>檔號不存在';
            } else {
                btn.className = 'px-4 py-1.5 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-xs font-bold shadow-xs active:scale-95 flex items-center transition-all';
                btn.title = '';
                btn.innerHTML = '<i data-lucide="check" class="w-3.5 h-3.5 mr-1"></i>確認發布';
            }
            window.safeCreateIcons({ root: btn });
        };

        window._isConfirmingBatchUpload = false;
        window.confirmBatchUpload = async () => {
            if (!_requireGalleryAccess()) return;
            if (window._isConfirmingBatchUpload) return;
            const items = [...window.pendingUploadImages];
            if (!items.length) return;
            window._isConfirmingBatchUpload = true;

            try {
                const flashMissingBtns = (ids) => {
                    ids.forEach(btnId => {
                        const el = $(btnId);
                        if (el) {
                            el.classList.add('ring-2', 'ring-rose-500', 'border-rose-500');
                            setTimeout(() => el.classList.remove('ring-2', 'ring-rose-500', 'border-rose-500'), 1800);
                        }
                    });
                };

                if (window.isBatchMergedView) {
                    const curCategory = (window.mergedBatchForm.category || '').trim();
                    if (!curCategory || curCategory === '未分類') {
                        flashMissingBtns(['merged-cat-btn-提早收工', 'merged-cat-btn-清潔', 'merged-cat-btn-營業相', 'merged-cat-btn-測溫相', 'merged-cat-btn-返豬相']);
                        return window.showToast("⚠️ 請先選擇相片分類", true);
                    }
                    const noStallNeeded = (curCategory === '測溫相' || curCategory === '返豬相');
                    if (!window.mergedBatchForm.prefix && !noStallNeeded) {
                        flashMissingBtns(['merged-prefix-1-', 'merged-prefix-R-', 'merged-prefix-J-']);
                        return window.showToast("⚠️ 請先選擇樓層前綴（一樓、魚檔或雞檔）", true);
                    }

                    const inputEl = $('mergedCodeInput');
                    let codeRaw = inputEl ? inputEl.value.trim() : (window.mergedBatchForm.code || '');
                    let codeFormatted = formatStallCode(codeRaw);
                    const prefixClean = window.mergedBatchForm.prefix || '';
                    const curTime = window.mergedBatchForm.time || '12:00';

                    if (!noStallNeeded) {
                        const stallCheck = window.checkGalleryStallExists(prefixClean, codeRaw, curCategory);
                        if (!stallCheck.ok) {
                            flashMissingBtns(['keypadDisplay-merged']);
                            const msg = stallCheck.empty
                                ? '⚠️ 請輸入有效的檔號（檔主查核查無此檔）'
                                : `⚠️ 檔主查核查無「${stallCheck.fullCode}」，不能上傳，請修改名稱！`;
                            return window.showToast(msg, true);
                        }
                    }

                    if (!window._batchManualUnlockCat && (curCategory === '提早收工' || curCategory === '收工') && !window.canSelectEarlyCloseForStall(prefixClean, codeRaw)) {
                        flashMissingBtns(['merged-cat-btn-提早收工', 'keypadDisplay-merged']);
                        return window.showToast('🔒 一樓預設僅限 1-002、1-020、1-023（點擊鎖定按鈕可手動解除）', true);
                    }

                    if (curCategory === '測溫相') {
                        const [h] = curTime.split(':').map(Number);
                        const suffix = h < 12 ? '上午測溫相' : '下午測溫相';
                        codeFormatted = codeFormatted ? `${codeFormatted} ${suffix}` : suffix;
                    }

                    const cleanTitle = `${prefixClean}${codeFormatted}`.trim() || (curCategory === '返豬相' ? '返豬相' : '');

                    items.forEach(it => {
                        it.prefix = prefixClean;
                        it.code = codeFormatted;
                        it.markStatus = window.mergedBatchForm.markStatus || "";
                        it.title = cleanTitle || '無標題';
                        it.category = curCategory;
                        it.time = curTime;
                    });
                } else {
                    for (let it of items) {
                        const curCategory = (it.category || '').trim();
                        if (!curCategory || curCategory === '未分類') {
                            flashMissingBtns([
                                `btn-cat-${it.tempId}-提早收工`,
                                `btn-cat-${it.tempId}-清潔`,
                                `btn-cat-${it.tempId}-營業相`,
                                `btn-cat-${it.tempId}-測溫相`,
                                `btn-cat-${it.tempId}-返豬相`
                            ]);
                            return window.showToast("⚠️ 請先為所有圖片選擇分類", true);
                        }
                        const noStallNeeded = (curCategory === '測溫相' || curCategory === '返豬相');
                        if (!it.prefix && !noStallNeeded) {
                            flashMissingBtns([
                                `btn-prefix-${it.tempId}-1-`,
                                `btn-prefix-${it.tempId}-R-`,
                                `btn-prefix-${it.tempId}-J-`
                            ]);
                            return window.showToast("⚠️ 請先選擇樓層前綴（一樓、魚檔或雞檔）", true);
                        }
                        if (!noStallNeeded) {
                            const inputEl = $(`input-code-${it.tempId}`);
                            const codeRaw = inputEl ? inputEl.value.trim() : (it.code || '');
                            const stallCheck = window.checkGalleryStallExists(it.prefix, codeRaw, curCategory);
                            if (!stallCheck.ok) {
                                const dispId = `keypadDisplay-${it.tempId}`;
                                flashMissingBtns([dispId]);
                                $(dispId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                const msg = stallCheck.empty
                                    ? '⚠️ 請為所有相片輸入有效的檔號（檔主查核查無此檔）'
                                    : `⚠️ 檔主查核查無「${stallCheck.fullCode}」，不能上傳，請修改名稱！`;
                                return window.showToast(msg, true);
                            }
                            if (!it._manualUnlockCat && (curCategory === '提早收工' || curCategory === '收工') && !window.canSelectEarlyCloseForStall(it.prefix, codeRaw)) {
                                flashMissingBtns([`btn-cat-${it.tempId}-提早收工`, `keypadDisplay-${it.tempId}`]);
                                return window.showToast('🔒 一樓預設僅限 1-002、1-020、1-023（點擊鎖定按鈕可手動解除）', true);
                            }
                        }
                    }

                    items.forEach(it => {
                        const inputEl = $(`input-code-${it.tempId}`);
                        let codeRaw = inputEl ? inputEl.value.trim() : (it.code || '');
                        let codeFormatted = formatStallCode(codeRaw);
                        const prefixClean = it.prefix || '';
                        it.time = typeof window.formatManualTimeInput === 'function'
                            ? window.formatManualTimeInput(it.time || '12:00', '12:00')
                            : (it.time || '12:00');

                        if (it.category === '測溫相') {
                            const [h] = (it.time || '12:00').split(':').map(Number);
                            const suffix = h < 12 ? '上午測溫相' : '下午測溫相';
                            codeFormatted = codeFormatted ? `${codeFormatted} ${suffix}` : suffix;
                        }

                        it.code = codeFormatted;
                        it.title = _utf8Slice(`${prefixClean}${codeFormatted}`.trim() || (it.category === '返豬相' ? '返豬相' : '無標題'), 200);
                        it.category = _utf8Slice(it.category || '提早收工', 60);
                    });
                }

                await window._withTimeout(window.waitForPendingOrientationFixes(), 6000, 'orientation-wait-timeout').catch(() => {});

                const nowTs = window.getServerAlignedNowMs ? window.getServerAlignedNowMs() : Date.now();
                const submittedTempIds = new Set();
                items.forEach((it, idx) => {
                    submittedTempIds.add(String(it.tempId));
                    // 發布時間一律以伺服器校準後的「當下發布時間」為準，避免跨午夜或手機時鐘慢造成一上雲即被歸檔
                    it.createdAt = nowTs + idx;
                    it.updatedAt = nowTs + idx;
                    it.deviceId = window.clientDeviceId || '';
                    it._uploadFailed = false;
                    it._uploadError = '';
                    it.time = typeof window.formatManualTimeInput === 'function'
                        ? window.formatManualTimeInput(it.time || '12:00', '12:00')
                        : (it.time || '12:00');
                    it.title = _utf8Slice(it.title || '無標題', 200);
                    it.category = _utf8Slice(it.category || '提早收工', 60);
                    const imgVer = window.getGalleryImgVer(it);
                    const verKey = `${it.tempId}_v_${imgVer}`;
                    const thumbVerKey = `thumb_${it.tempId}_v_${imgVer}`;
                    memoryImageCache.set(verKey, it.src);
                    if (_isSafeImageDataUrl(it.thumb)) thumbImageCache.set(thumbVerKey, it.thumb);
                });

                // 逐張寫入 IndexedDB（每張僅存 1 份 verKey 原圖＋1 份縮圖），避免單一巨型交易爆手機配額全滅
                let idbFailedCount = 0;
                const newLocalItems = [];
                for (const it of items) {
                    const imgVer = window.getGalleryImgVer(it);
                    const verKey = `${it.tempId}_v_${imgVer}`;
                    const thumbVerKey = `thumb_${it.tempId}_v_${imgVer}`;
                    try {
                        if (it.src) await window._withTimeout(idbSet(verKey, it.src), 6000, 'idb-src-timeout');
                        if (_isSafeImageDataUrl(it.thumb)) await window._withTimeout(idbSet(thumbVerKey, it.thumb), 4000, 'idb-thumb-timeout');
                    } catch (idbErr) {
                        idbFailedCount++;
                        console.error('本機 IndexedDB 單張寫入失敗（仍繼續雲端上傳）:', it.tempId, idbErr);
                    }

                    const localItem = {
                        id: it.tempId,
                        chunkCount: it.chunks.length,
                        title: it.title || '無標題',
                        markStatus: _utf8Slice(it.markStatus || '', 40),
                        category: it.category || '提早收工',
                        time: _utf8Slice(it.time || '12:00', 20),
                        createdAt: it.createdAt,
                        updatedAt: it.updatedAt,
                        sessionId: clientSessionId,
                        deviceId: window.clientDeviceId || '',
                        isDeleted: false
                    };
                    if (_isSafeImageDataUrl(it.thumb) && it.thumb.length < 55000) localItem.thumb = it.thumb;
                    newLocalItems.push(localItem);
                }

                // 先合併進 galleryItems（新項優先）並存檔，再排入上傳佇列，避免與進行中的工人競態
                const map = new Map();
                [...galleryItems, ...newLocalItems].forEach(x => { if (x?.id) map.set(x.id, x); });
                galleryItems = Array.from(map.values()).sort((a, b) => (b.id || '').localeCompare(a.id || ''));
                await window._withTimeout(saveGalleryItemsSafe(galleryItems), 6000, 'save-meta-timeout').catch(() => {});
                window.enqueueGalleryUploads(items);

                window._lastRenderFingerprint = '';
                window.renderGallery();
                window.renderDashboard?.();
                window.autoSyncClosedStallsToPatrol(true);

                const itemTitles = items.map(it => it.title || '未命名').join('、');
                const uploadTarget = items.length === 1 ? `[${items[0].title || '未命名'}]` : `共 ${items.length} 張: [${itemTitles}]`;
                const uploadDetail = `分類: ${items[0].category || '提早收工'} · 時間: ${items[0].time || '12:00'}`;
                window.writeGalleryLog('發布圖片', uploadTarget, uploadDetail);

                // 僅移除本次已發布的 tempId，保留確認期間使用者追加拍攝的新相片
                window.pendingUploadImages = (window.pendingUploadImages || []).filter(p => p && !submittedTempIds.has(String(p.tempId)));
                if (window.pendingUploadImages.length === 0) {
                    window.closeUploadBatchModal(true);
                } else {
                    window.renderUploadBatchList();
                }

                if (!navigator.onLine) {
                    window.showToast(
                        idbFailedCount > 0
                            ? "⚠️ 離線且瀏覽器限制本機儲存，請勿關閉分頁直到恢復網路"
                            : "💾 目前離線，已暫存本機（恢復網路後將自動同步給其他人）",
                        true
                    );
                    window.updateGalleryUploadStatusBanner?.();
                } else {
                    window.showToast(
                        idbFailedCount > 0
                            ? `⚠️ 本機快取受限，正在直接上傳雲端（${items.length} 張）...`
                            : `⏳ 正在上傳至雲端（${items.length} 張），完成前請勿立即關閉頁面`,
                        idbFailedCount > 0
                    );
                    window.updateGalleryUploadStatusBanner?.();
                    window.resumeBatchUploadQueue();
                }
            } finally {
                window._isConfirmingBatchUpload = false;
            }
        };

        window.closeUploadBatchModal = (force = false) => {
            window._qrScanAbort = true;
            if (!force && window.pendingUploadImages && window.pendingUploadImages.length > 0) {
                window.showConfirm(
                    "取消上傳", 
                    `目前有 ${window.pendingUploadImages.length} 張圖片尚未發布，確定要取消並放棄上傳嗎？`, 
                    () => {
                        window.pendingUploadImages = []; 
                        window.isBatchMergedView = false;
                        const modal = $('uploadBatchModal');
                        if (modal) {
                            modal.classList.add('hidden');
                            modal.classList.remove('flex');
                        }
                    }
                );
                return;
            }

            window.pendingUploadImages = []; 
            window.isBatchMergedView = false;
            const modal = $('uploadBatchModal');
            if (modal) {
                modal.classList.add('hidden');
                modal.classList.remove('flex');
            }
        };

window.rotateDataUrlByAngle = (dataUrl, angleDeg) => new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
                const cvs = document.createElement('canvas');
                const normDeg = ((angleDeg % 360) + 360) % 360;
                const isSwap = normDeg === 90 || normDeg === 270;
                const iw = img.naturalWidth || img.width;
                const ih = img.naturalHeight || img.height;
                cvs.width = isSwap ? ih : iw;
                cvs.height = isSwap ? iw : ih;

                const ctx = cvs.getContext('2d');
                ctx.translate(cvs.width / 2, cvs.height / 2);
                ctx.rotate((normDeg * Math.PI) / 180);
                ctx.drawImage(img, -iw / 2, -ih / 2);
                const out = cvs.toDataURL('image/jpeg', 0.92);
                cvs.width = 0;
                cvs.height = 0;
                resolve(out);
            };
            img.onerror = reject;
            img.src = dataUrl;
        });

        window._activeOrientationFixes = window._activeOrientationFixes || new Set();

        window._jsQrLoadPromise = null;
        window.ensureJsQrLoaded = () => {
            if (typeof window.jsQR === 'function') return Promise.resolve(true);
            if (!navigator.onLine) return Promise.resolve(false);
            if (window._jsQrLoadPromise) return window._jsQrLoadPromise;

            const urls = [
                'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js',
                'https://unpkg.com/jsqr@1.4.0/dist/jsQR.js',
                'https://cdnjs.cloudflare.com/ajax/libs/jsqr/1.4.0/jsQR.min.js'
            ];
            const loadScript = (src) => new Promise((resolve, reject) => {
                const s = document.createElement('script');
                s.src = src;
                s.async = true;
                const timer = setTimeout(() => { s.remove(); reject(new Error('jsQR-timeout')); }, 6000);
                s.onload = () => { clearTimeout(timer); typeof window.jsQR === 'function' ? resolve(true) : reject(new Error('jsQR-missing')); };
                s.onerror = () => { clearTimeout(timer); s.remove(); reject(new Error('jsQR-error')); };
                document.head.appendChild(s);
            });

            window._jsQrLoadPromise = (async () => {
                for (const url of urls) {
                    try {
                        await loadScript(url);
                        return true;
                    } catch (e) {}
                }
                window._jsQrLoadPromise = null;
                if (!window._jsQrWarned) {
                    window._jsQrWarned = true;
                    window.showToast('⚠️ QR 掃描套件載入失敗，請檢查網路', true);
                }
                return false;
            })();
            return window._jsQrLoadPromise;
        };

        window._qrScanAbort = false;

        window.detectPhotoRotateAngleByQr = async (dataUrl, allowTileFallback = true) => {
            const emptyRes = { found: false, angle: 0, qrText: '' };
            const loaded = await window.ensureJsQrLoaded();
            if (!loaded || typeof window.jsQR !== 'function' || window._qrScanAbort) return emptyRes;

            let img = null;
            try {
                img = await new Promise((resolve, reject) => {
                    const im = new Image();
                    im.onload = () => resolve(im);
                    im.onerror = reject;
                    im.src = dataUrl;
                });
            } catch (e) {
                return emptyRes;
            }

            const iw = img.naturalWidth || img.width;
            const ih = img.naturalHeight || img.height;
            if (!iw || !ih) return emptyRes;

            const decodeRegion = (sx, sy, sw, sh, maxOutDim, boostContrast) => {
                const scale = Math.min(1, maxOutDim / Math.max(sw, sh));
                const w = Math.max(1, Math.round(sw * scale));
                const h = Math.max(1, Math.round(sh * scale));
                const cvs = document.createElement('canvas');
                cvs.width = w;
                cvs.height = h;
                const ctx = cvs.getContext('2d', { willReadFrequently: true });
                if (!ctx) return null;

                ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
                const imgData = ctx.getImageData(0, 0, w, h);

                if (boostContrast) {
                    const d = imgData.data;
                    for (let i = 0; i < d.length; i += 4) {
                        const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
                        const v = Math.max(0, Math.min(255, (gray - 128) * 1.45 + 128));
                        d[i] = d[i + 1] = d[i + 2] = v;
                    }
                }

                const code = window.jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
                cvs.width = 0;
                cvs.height = 0;
                return code;
            };

            let code = null;

            if (typeof window.BarcodeDetector === 'function') {
                try {
                    const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
                    const detected = await detector.detect(img);
                    if (detected && detected.length > 0 && detected[0].boundingBox) {
                        const b = detected[0].boundingBox;
                        const pad = Math.max(b.width, b.height) * 0.45;
                        const sx = Math.max(0, Math.floor(b.x - pad));
                        const sy = Math.max(0, Math.floor(b.y - pad));
                        const sw = Math.min(iw - sx, Math.ceil(b.width + pad * 2));
                        const sh = Math.min(ih - sy, Math.ceil(b.height + pad * 2));
                        if (sw > 16 && sh > 16) {
                            code = decodeRegion(sx, sy, sw, sh, 600, false) || decodeRegion(sx, sy, sw, sh, 600, true);
                        }
                    }
                } catch (e) {}
            }

            if (!code && !window._qrScanAbort) {
                code = decodeRegion(0, 0, iw, ih, 1600, false);
            }

            if (!code && allowTileFallback && !window._qrScanAbort) {
                const tw = Math.round(iw * 0.6);
                const th = Math.round(ih * 0.6);
                const tiles = [
                    [0, 0],
                    [iw - tw, 0],
                    [0, ih - th],
                    [iw - tw, ih - th]
                ];
                for (const [tx, ty] of tiles) {
                    if (window._qrScanAbort) break;
                    await new Promise(r => setTimeout(r, 12));
                    code = decodeRegion(tx, ty, tw, th, 1000, false) || decodeRegion(tx, ty, tw, th, 1000, true);
                    if (code) break;
                }
            }

            if (!code || !code.location) return emptyRes;

            const qrText = String(code.data || '').trim();
            if (/^(000201|wxp:\/\/|https?:\/\/qr\.alipay\.com|https?:\/\/.*(mpay|macaupass|alipay|wechat|unionpay|bocpay|simplepay))/i.test(qrText)) {
                return emptyRes;
            }

            const loc = code.location;
            const tl = loc.topLeftFinderPattern || loc.topLeftCorner;
            const tr = loc.topRightFinderPattern || loc.topRightCorner;
            const bl = loc.bottomLeftFinderPattern || loc.bottomLeftCorner;
            if (!tl || !tr || !bl) return emptyRes;

            const v1x = tr.x - tl.x, v1y = tr.y - tl.y;
            const v2x = bl.x - tl.x, v2y = bl.y - tl.y;
            const len1 = Math.hypot(v1x, v1y);
            const len2 = Math.hypot(v2x, v2y);
            if (len1 < 10 || len2 < 10) return emptyRes;
            if (Math.min(len1, len2) / Math.max(len1, len2) < 0.55) return emptyRes;

            const curDeg = Math.atan2(v1y, v1x) * (180 / Math.PI);
            const snapped = Math.round(curDeg / 90) * 90;
            const rotateCwDeg = ((360 - snapped) % 360 + 360) % 360;
            const angle = [0, 90, 180, 270].includes(rotateCwDeg) ? rotateCwDeg : 0;
            return { found: true, angle, qrText };
        };

        window.autoFixChickenUploadItems = (targetItems) => {
            const AUTO_QR_CATEGORY = '營業相'; // 若之後要改自動選「開工-雞相」，只改這四字即可
            const isChickenItem = (it) => it?.prefix === 'J-' || it?.category === '開工-雞相'
                || window.mergedBatchForm?.prefix === 'J-' || window.mergedBatchForm?.category === '開工-雞相';

            const list = (targetItems || []).filter(it => {
                if (!it || !it.src || it._orientationFixing || it._orientationChecked) return false;
                return isChickenItem(it) ? !it._qrDeepChecked : !it._qrFastChecked;
            });
            if (!list.length) return;

            window._qrScanAbort = false;
            const task = (async () => {
                list.forEach(it => { it._orientationFixing = true; });
                let qrMatchedCount = 0;
                let rotatedCount = 0;

                for (const it of list) {
                    if (window._qrScanAbort) {
                        it._orientationFixing = false;
                        continue;
                    }
                    const allowTile = list.length <= 4 || isChickenItem(it);
                    try {
                        await new Promise(r => setTimeout(r, 16));
                        if (window._qrScanAbort) continue;

                        const qrRes = await window.detectPhotoRotateAngleByQr(it.src, allowTile);
                        if (qrRes?.found) {
                            if (window._qrScanAbort) break;
                            // 若使用者已手動選好非營業相分類（如清潔／提早收工），不強行覆寫分類避免拍到海報二維碼誤搬家
                            const userLockedOtherCat = !!(it.category && it.category !== '未分類' && it.category !== '營業相' && it.category !== '開工-雞相');
                            if (userLockedOtherCat) {
                                it._qrDeepChecked = true;
                                continue;
                            }
                            qrMatchedCount++;
                            it._qrDeepChecked = true;

                            const cleanCode = String(it.code || '').replace(/^[A-Za-z]+-/, '');
                            it.prefix = 'J-';
                            it.code = cleanCode;
                            it.title = `J-${cleanCode}`.trim();
                            it.category = AUTO_QR_CATEGORY;

                            if (qrRes.angle === 90 || qrRes.angle === 180 || qrRes.angle === 270) {
                                const rotatedUrl = await window.rotateDataUrlByAngle(it.src, qrRes.angle);
                                if (window._qrScanAbort) break;
                                const blob = dataURLToBlob(rotatedUrl);
                                const { chunks, thumbSrc } = await splitImageTo4ChunksAsync(blob);
                                if (window._qrScanAbort) break;
                                it.src = rotatedUrl;
                                it.chunks = chunks;
                                if (thumbSrc) it.thumb = thumbSrc;
                                rotatedCount++;
                            }
                            it._orientationChecked = true;
                        }
                    } catch (err) {
                        console.warn('雞相 QR 自動識別失敗:', err);
                    } finally {
                        it._orientationFixing = false;
                        it._qrFastChecked = true;
                        if (allowTile) it._qrDeepChecked = true;
                    }
                }

                if (!window._qrScanAbort && (qrMatchedCount > 0 || rotatedCount > 0)) {
                    if (qrMatchedCount > 0 && window.mergedBatchForm) {
                        window.mergedBatchForm.prefix = 'J-';
                        window.mergedBatchForm.category = AUTO_QR_CATEGORY;
                        try { window.setMergedPrefix?.('J-'); } catch (e) {}
                        try { window.setMergedCategory?.(AUTO_QR_CATEGORY); } catch (e) {}
                    }

                    const modal = $('uploadBatchModal');
                    if (modal && !modal.classList.contains('hidden')) {
                        window.renderUploadBatchList();
                    }
                    const rotNote = rotatedCount > 0 ? `並轉正 ${rotatedCount} 張` : '方向已正立';
                    window.showToast(`🐔 識別到包裝 QR：已自動選「雞檔・${AUTO_QR_CATEGORY}」（${rotNote}）`);
                }
            })().finally(() => {
                window._activeOrientationFixes.delete(task);
            });

            window._activeOrientationFixes.add(task);
        };

        window.initAutoQrUploadObserver = () => {
            if (window._autoQrUploadInitDone) return;
            window._autoQrUploadInitDone = true;

            let scanTimer = null;
            const scheduleScan = () => {
                const modal = $('uploadBatchModal');
                if (modal && modal.classList.contains('hidden')) {
                    window._qrScanAbort = true;
                    return;
                }
                clearTimeout(scanTimer);
                scanTimer = setTimeout(() => {
                    const unchecked = (window.pendingUploadImages || []).filter(
                        it => it && it.src && !it._qrFastChecked && !it._orientationChecked && !it._orientationFixing
                    );
                    if (unchecked.length) window.autoFixChickenUploadItems(unchecked);
                }, 80);
            };

            if (typeof window.renderUploadBatchList === 'function' && !window.renderUploadBatchList._qrHooked) {
                const origRender = window.renderUploadBatchList;
                const wrapped = function (...args) {
                    const ret = origRender.apply(this, args);
                    scheduleScan();
                    return ret;
                };
                wrapped._qrHooked = true;
                window.renderUploadBatchList = wrapped;
            }

            const modal = $('uploadBatchModal');
            if (modal) {
                if (window._autoQrUploadObserver) window._autoQrUploadObserver.disconnect();
                window._autoQrUploadObserver = new MutationObserver(() => {
                    if (!modal.classList.contains('hidden')) scheduleScan();
                });
                window._autoQrUploadObserver.observe(modal, {
                    attributes: true,
                    attributeFilter: ['class']
                });
            }
        };
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', window.initAutoQrUploadObserver);
        } else {
            setTimeout(window.initAutoQrUploadObserver, 0);
        }

        window.waitForPendingOrientationFixes = async () => {
            if (!window._activeOrientationFixes || window._activeOrientationFixes.size === 0) return;
            const hasChicken = window.mergedBatchForm?.prefix === 'J-'
                || window.mergedBatchForm?.category === '開工-雞相'
                || (window.pendingUploadImages || []).some(it => it.prefix === 'J-' || it.category === '開工-雞相');
            if (!hasChicken) {
                window._qrScanAbort = true;
                await window._withTimeout(Promise.allSettled(Array.from(window._activeOrientationFixes)), 1500, 'qr-abort-wait').catch(() => {});
                return;
            }
            window.showToast('⏳ 等待雞相方向校正完成...');
            await window._withTimeout(Promise.allSettled(Array.from(window._activeOrientationFixes)), 5000, 'qr-fix-wait').catch(() => {});
        };

        window._isRotatingPending = false;
        window.rotatePendingUploadItem = async (tempId, angleDeg, e) => {
            if (e) e.stopPropagation();
            if (window._isRotatingPending) return;
            const item = window.pendingUploadImages.find(x => x.tempId === tempId);
            if (!item || !item.src) return;
            window._isRotatingPending = true;

            try {
                const rotatedDataUrl = await window.rotateDataUrlByAngle(item.src, angleDeg);
                const blob = dataURLToBlob(rotatedDataUrl);
                const { chunks, thumbSrc } = await splitImageTo4ChunksAsync(blob);
                item.chunks = chunks;
                item.src = rotatedDataUrl;
                if (thumbSrc) item.thumb = thumbSrc;
                item._orientationChecked = true; // 手動轉過後不再自動覆寫

                window.renderUploadBatchList();
            } catch (err) {
                console.error("待上傳圖片旋轉失敗:", err);
                window.showToast("旋轉圖片失敗", true);
            } finally {
                window._isRotatingPending = false;
            }
        };

        window.removePendingUploadItem = (tempId) => { 
            window.pendingUploadImages = window.pendingUploadImages.filter(x => x.tempId !== tempId); 
            window.renderUploadBatchList(); 
        };

window.toggleBatchMergeView = () => {
            const goingToMerged = !window.isBatchMergedView;
            if (goingToMerged) {
                const first = window.pendingUploadImages[0];
                if (first) {
                    window.mergedBatchForm.prefix = first.prefix || window.mergedBatchForm.prefix || '';
                    window.mergedBatchForm.code = first.code || window.mergedBatchForm.code || '';
                    window.mergedBatchForm.category = first.category || window.mergedBatchForm.category || '';
                    window.mergedBatchForm.time = first.time || window.mergedBatchForm.time;
                    window._batchCategoryLocked = !!first._categoryLocked;
                    if (window.keypadStore[first.tempId] !== undefined) {
                        window.keypadStore['merged'] = window.keypadStore[first.tempId];
                    }
                }
                window.activeKeypadTarget = 'merged';
            } else {
                window.pendingUploadImages.forEach(it => {
                    if (!it.prefix && window.mergedBatchForm.prefix) it.prefix = window.mergedBatchForm.prefix;
                    if (!it.code && window.mergedBatchForm.code) it.code = window.mergedBatchForm.code;
                    if (!it.category && window.mergedBatchForm.category) {
                        it.category = window.mergedBatchForm.category;
                        it._categoryLocked = !!window._batchCategoryLocked;
                    }
                    if (window.mergedBatchForm.time) it.time = window.mergedBatchForm.time;
                    it.title = `${it.prefix || ''}${it.code || ''}`.trim();
                    if (window.keypadStore[it.tempId] === undefined && window.keypadStore['merged'] !== undefined) {
                        window.keypadStore[it.tempId] = window.keypadStore['merged'];
                    }
                });
                if (window.pendingUploadImages.length > 0) {
                    window.activeKeypadTarget = window.pendingUploadImages[0].tempId;
                }
            }

            window.isBatchMergedView = goingToMerged;
            window.renderUploadBatchList();
            
            if (window.activeKeypadTarget) {
                setTimeout(() => window.setKeypadTarget(window.activeKeypadTarget), 50);
            }
        };

window.resetBatchCategoryAutoDetect = (isMerged = true, tempId = '') => {
            if (isMerged) {
                window._batchCategoryLocked = false;
                window.mergedBatchForm.category = '';
                const inputEl = $('mergedCodeInput');
                const code = inputEl ? inputEl.value.trim() : (window.mergedBatchForm.code || '');
                const fullCode = `${window.mergedBatchForm.prefix || ''}${code}`.trim();
                window.updateBatchAutoHintUI(fullCode, window.mergedBatchForm.time, 'batchMergedAutoHint', true);
            } else {
                const it = (window.pendingUploadImages || []).find(x => x.tempId === tempId);
                if (!it) return;
                it._categoryLocked = false;
                it.category = '';
                window.updateBatchAutoHintUI(it.title, it.time, `hint-pending-${tempId}`, false, tempId);
            }
        };

        window.updateBatchAutoHintUI = (codeRaw, timeStr, hintBoxId, isMerged = true, tempId = null) => {
            window.updateBatchEarlyCloseBtnState?.();

            const hintBox = $(hintBoxId);
            if (!hintBox) {
                window.updateBatchUploadBtnState?.();
                return;
            }

            const targetPending = isMerged ? null : window.pendingUploadImages.find(x => x.tempId === tempId);
            const isManualUnlocked = isMerged ? !!window._batchManualUnlockCat : !!targetPending?._manualUnlockCat;

            if (!isManualUnlocked && window.isPorkReturnTimeWindow(timeStr)) {
                hintBox.className = 'opacity-100 h-[36px] px-2.5 py-1 rounded-xl text-[11px] font-bold border border-rose-200 bg-rose-50 text-rose-700 flex items-center gap-1 transition-all';
                hintBox.innerHTML = '🔒 06:00–07:50 拍攝自動鎖定為「返豬相」';
                window.updateBatchUploadBtnState?.();
                return;
            }

            const currentPrefix = isMerged ? window.mergedBatchForm.prefix : targetPending?.prefix;
            const currentCode = isMerged ? window.mergedBatchForm.code : targetPending?.code;
            const currentCategory = isMerged ? window.mergedBatchForm.category : targetPending?.category;
            const isCategoryLocked = isMerged ? window._batchCategoryLocked : targetPending?._categoryLocked;

            const stallCheck = window.checkGalleryStallExists(currentPrefix, currentCode, currentCategory);
            if (!stallCheck.skipped && !stallCheck.ok && !stallCheck.empty) {
                const errSig = `missing:${stallCheck.fullCode}`;
                const wasMissing = String(hintBox.dataset.hintSig || '').startsWith('missing:');
                if (hintBox.dataset.hintSig !== errSig) {
                    hintBox.dataset.hintSig = errSig;
                    hintBox.className = `opacity-100 min-h-[42px] p-2 rounded-xl text-[11px] font-bold border-2 border-rose-400 bg-rose-50 text-rose-700 flex flex-col justify-center gap-0.5 ${wasMissing ? '' : 'animate-pop-in'}`;
                    hintBox.innerHTML = `
                        <div class="flex items-center"><i data-lucide="ban" class="w-3.5 h-3.5 mr-1 text-rose-600 shrink-0"></i> 檔主查核查無此檔：<span class="font-mono font-black text-rose-700 ml-0.5">${window.esc(stallCheck.fullCode)}</span></div>
                        <div class="text-[10px] text-rose-600 font-bold pl-4.5">此檔號不存在，無法上傳，請修改名稱</div>`;
                    window.safeCreateIcons({ root: hintBox });
                }
                window.updateBatchUploadBtnState?.();
                return;
            }
            hintBox.dataset.hintSig = '';

            const isManualNonClosingCategory = ['營業相', '開工-雞相', '測溫相'].includes(currentCategory) || isCategoryLocked;

            if (isManualNonClosingCategory) {
                hintBox.className = 'opacity-100 h-[40px] px-2.5 py-1.5 rounded-xl text-[11px] font-bold border border-amber-200 bg-amber-50 text-amber-800 flex items-center justify-between transition-all';
                hintBox.innerHTML = `<span>✋ 已選取「${currentCategory}」，不進行收工判定</span><button type="button" onclick="window.resetBatchCategoryAutoDetect(${isMerged ? 'true' : 'false'}, '${window.jsAttr(tempId || '')}')" class="text-[10px] text-blue-600 underline ml-2">切回自動判定</button>`;
                window.safeCreateIcons({ root: hintBox });
                window.updateBatchUploadBtnState?.();
                return;
            }

            if (!currentPrefix) {
                hintBox.className = 'opacity-0 pointer-events-none h-0 p-0 text-[12px] font-bold border border-transparent transition-all flex items-center bg-transparent';
                hintBox.innerHTML = '';
                window.updateBatchUploadBtnState?.();
                return;
            }

            const [preH, preM] = (timeStr || '12:00').split(':').map(Number);
            const preMins = preH * 60 + preM;
            if ((currentPrefix === '1-' && preMins < 600) || (currentPrefix === 'J-' && preMins < 720)) {
                if (isMerged) window.setMergedCategory('營業相', false);
                else if (tempId) window.setPendingItemCategory(tempId, '營業相', false);
            }

            if (!codeRaw || !window.stallList || !window.stallList.length) {
                hintBox.className = 'opacity-0 pointer-events-none h-[42px] p-2 rounded-lg text-[10.5px] font-bold border border-transparent transition-all flex items-center bg-transparent';
                hintBox.innerHTML = '';
                window.updateBatchUploadBtnState?.();
                return;
            }

            let prefix = '', pureCode = codeRaw.trim();
            if (/^1-/i.test(pureCode)) { prefix = '一樓'; pureCode = pureCode.replace(/^1-/i, ''); }
            else if (/^R-/i.test(pureCode)) { prefix = '地下'; pureCode = pureCode.replace(/^R-/i, ''); }
            else if (/^J-/i.test(pureCode)) { prefix = '花園仔'; pureCode = pureCode.replace(/^J-/i, ''); }

            const cleanCode = pureCode.replace(/\D/g, '').replace(/^0+/, '') || pureCode.replace(/\D/g, '');
            if (!cleanCode) {
                hintBox.className = 'opacity-0 pointer-events-none h-[42px] p-2 rounded-lg text-[10.5px] font-bold border border-transparent transition-all flex items-center bg-transparent';
                hintBox.innerHTML = '';
                window.updateBatchUploadBtnState?.();
                return;
            }

            const isChickenStall = prefix === '花園仔' || /^J-/i.test(codeRaw.trim());

            const matched = window.stallList.find(s => {
                const sClean = String(s.code || '').replace(/^0+/, '');
                if (sClean !== cleanCode) return false;
                if (prefix) return s.floor.includes(prefix);
                return true;
            });

            if (!matched || !matched.hours) {
                hintBox.className = 'opacity-0 pointer-events-none h-[42px] p-2 rounded-lg text-[10.5px] font-bold border border-transparent transition-all flex items-center bg-transparent';
                hintBox.innerHTML = '';
                window.updateBatchUploadBtnState?.();
                return;
            }

            const closingTime = getClosingTime(matched.hours);
            const [ch, cm] = closingTime.split(':').map(Number);
            const [th, tm] = (timeStr || '12:00').split(':').map(Number);
            const closeMins = ch * 60 + cm;
            const targetMins = th * 60 + tm;
            const diff = closeMins - targetMins;

            const isFirstFloor = prefix === '一樓' || /^1-/i.test(codeRaw.trim()) || (matched && matched.floor.includes('一樓'));
            const allowEarlyClose = window.canSelectEarlyCloseForStall(currentPrefix, currentCode);

            if (isFirstFloor && targetMins < 600) {
                hintBox.className = 'opacity-100 h-[42px] p-2 rounded-xl text-[11px] font-bold border border-emerald-200 bg-emerald-50 text-emerald-700 flex flex-col justify-center gap-0.5 animate-pop-in';
                hintBox.innerHTML = `
                    <div class="flex items-center"><i data-lucide="store" class="w-3.5 h-3.5 mr-1 text-emerald-600 shrink-0"></i> 判定：<span class="font-black text-emerald-700 ml-0.5">營業相</span></div>
                    <div class="text-[10px] text-emerald-600 font-medium pl-4.5">[${matched.floor} ${matched.code}] 10:00 前一樓相片自動判定為營業相</div>`;
                if (isMerged) window.setMergedCategory('營業相', false);
                else if (tempId) window.setPendingItemCategory(tempId, '營業相', false);
            } else if (isChickenStall) {
                if (targetMins < 720) {
                    hintBox.className = 'opacity-100 h-[42px] p-2 rounded-xl text-[11px] font-bold border border-purple-200 bg-purple-50 text-purple-800 flex flex-col justify-center gap-0.5 animate-pop-in';
                    hintBox.innerHTML = `
                        <div class="flex items-center"><i data-lucide="store" class="w-3.5 h-3.5 mr-1 text-purple-600 shrink-0"></i> 判定：<span class="font-black text-purple-800 ml-0.5">開工-雞相 (歸入營業相)</span></div>
                        <div class="text-[10px] text-purple-600 font-medium pl-4.5">[${matched.floor} ${matched.code}] 雞檔 12:00 前自動判定為開工-雞相</div>`;
                    if (isMerged) window.setMergedCategory('營業相', false);
                    else if (tempId) window.setPendingItemCategory(tempId, '營業相', false);
                } else {
                    hintBox.className = 'opacity-100 h-[42px] p-2 rounded-xl text-[11px] font-bold border border-emerald-200 bg-emerald-50 text-emerald-700 flex flex-col justify-center gap-0.5 animate-pop-in';
                    hintBox.innerHTML = `
                        <div class="flex items-center"><i data-lucide="check-circle-2" class="w-3.5 h-3.5 mr-1 text-emerald-600 shrink-0"></i> 判定：<span class="font-black text-emerald-700 ml-0.5">清潔</span></div>
                        <div class="text-[10px] text-emerald-600 font-medium pl-4.5">[${matched.floor} ${matched.code}] 雞檔 12:00 後判定為清潔</div>`;
                    if (isMerged) window.setMergedCategory('清潔', false);
                    else if (tempId) window.setPendingItemCategory(tempId, '清潔', false);
                }
            } else if (diff > 30 && allowEarlyClose) {
                hintBox.className = 'opacity-100 h-[42px] p-2 rounded-xl text-[11px] font-bold border border-red-200 bg-red-50 text-red-700 flex flex-col justify-center gap-0.5 animate-pop-in';
                hintBox.innerHTML = `
                    <div class="flex items-center"><i data-lucide="alert-triangle" class="w-3.5 h-3.5 mr-1 text-red-500 shrink-0"></i> 判定：<span class="font-black text-red-600 ml-0.5">提早收工</span></div>
                    <div class="text-[10px] text-red-500 font-medium pl-4.5">[${matched.floor} ${matched.code}] 表定 ${closingTime}，提早 ${diff} 分鐘</div>`;
                if (isMerged) window.setMergedCategory('提早收工', false);
                else if (tempId) window.setPendingItemCategory(tempId, '提早收工', false);
            } else {
                hintBox.className = 'opacity-100 h-[42px] p-2 rounded-xl text-[11px] font-bold border border-emerald-200 bg-emerald-50 text-emerald-700 flex flex-col justify-center gap-0.5 animate-pop-in';
                const statusDetail = (diff > 30 && !allowEarlyClose)
                    ? `[${matched.floor} ${matched.code}] 一樓僅 1-002、1-020、1-023 可選提早收工，已鎖定為清潔`
                    : (diff > 0
                        ? `[${matched.floor} ${matched.code}] 表定 ${closingTime}，提早 ${diff} 分鐘 (寬限期內)`
                        : `[${matched.floor} ${matched.code}] 表定 ${closingTime}，已過打烊時間`);
                hintBox.innerHTML = `
                    <div class="flex items-center"><i data-lucide="check-circle-2" class="w-3.5 h-3.5 mr-1 text-emerald-600 shrink-0"></i> 判定：<span class="font-black text-emerald-700 ml-0.5">清潔</span></div>
                    <div class="text-[10px] text-emerald-600 font-medium pl-4.5">${statusDetail}</div>`;
                if (isMerged) window.setMergedCategory('清潔', false);
                else if (tempId) window.setPendingItemCategory(tempId, '清潔', false);
            }
            window.safeCreateIcons({ root: hintBox });
            window.updateBatchUploadBtnState?.();
        };

       
        window.setMergedPrefix = (val) => {
            window.mergedBatchForm.prefix = (window.mergedBatchForm.prefix === val) ? "" : val;
            
             ['1-', 'R-', 'J-'].forEach(pKey => {
                const btn = $(`merged-prefix-${pKey}`);
                if (btn) {
                    btn.className = (window.mergedBatchForm.prefix === pKey)
                        ? "upload-prefix-btn w-full h-[24px] rounded-lg text-[12.5px] font-black border flex items-center justify-center p-0 leading-none transition-all bg-emerald-600 text-white border-emerald-600 shadow-xs"
                        : "upload-prefix-btn w-full h-[24px] rounded-lg text-[12.5px] font-black border flex items-center justify-center p-0 leading-none transition-all bg-white text-slate-700 border-slate-200 hover:bg-slate-100";
                }
            });


            const fullCode = `${window.mergedBatchForm.prefix || ''}${window.mergedBatchForm.code || ''}`.trim();
            window.updateBatchAutoHintUI(fullCode, window.mergedBatchForm.time, 'batchMergedAutoHint', true);
            if (window.mergedBatchForm.prefix === 'J-') {
                window.autoFixChickenUploadItems(window.pendingUploadImages);
            }
        };

        window.setMergedCategory = (cat, isUserClick = false) => {
            const manualUnlocked = !!window._batchManualUnlockCat;
            if (!manualUnlocked && window.isPorkReturnTimeWindow(window.mergedBatchForm.time) && cat !== '返豬相') {
                if (isUserClick) {
                    window.showConfirm('解除分類鎖定', `06:00–07:50 預設鎖定為「返豬相」，確定要手動解除鎖定並改選「${cat}」嗎？`, () => {
                        window._batchManualUnlockCat = true;
                        window.setMergedCategory(cat, true);
                        window.showToast(`🔓 已手動解除鎖定並選取「${cat}」`);
                    });
                }
                window.updateBatchEarlyCloseBtnState?.();
                return;
            }
            if (!manualUnlocked && (cat === '提早收工' || cat === '收工') && !window.canSelectEarlyCloseForStall(window.mergedBatchForm.prefix, window.mergedBatchForm.code)) {
                if (isUserClick) {
                    window.showConfirm('解除提早收工鎖定', '一樓預設僅限 1-002、1-020、1-023 選擇「提早收工」，確定要手動解除鎖定嗎？', () => {
                        window._batchManualUnlockCat = true;
                        window.setMergedCategory(cat, true);
                        window.showToast('🔓 已手動解除鎖定並選取「提早收工」');
                    });
                }
                window.updateBatchEarlyCloseBtnState?.();
                return;
            }

            window.mergedBatchForm.category = cat;

            if (isUserClick) {
                window._batchCategoryLocked = manualUnlocked ? true : !(cat === '提早收工' || cat === '收工');
                const inputEl = $('mergedCodeInput');
                const code = inputEl ? inputEl.value.trim() : (window.mergedBatchForm.code || '');
                const fullCode = `${window.mergedBatchForm.prefix || ''}${code}`.trim();
                window.updateBatchAutoHintUI(fullCode, window.mergedBatchForm.time, 'batchMergedAutoHint', true);
            }

            ['提早收工', '清潔', '營業相', '開工-雞相', '測溫相', '返豬相'].forEach(c => {
                const btn = $(`merged-cat-btn-${c}`);
                if (btn) {
                    const isSelected = (c === cat);
                    btn.className = `flex-1 py-[5px] rounded-lg text-[13px] font-bold border transition-all active:scale-95 ${isSelected ? 'bg-amber-500 text-white border-amber-500 shadow-xs' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'}`;
                }
            });
            window.updateBatchEarlyCloseBtnState?.();
            if (cat === '開工-雞相') {
                window.autoFixChickenUploadItems(window.pendingUploadImages);
            }
        };

        window.setPendingItemCategory = (tempId, cat, isUserClick = false) => {
            const item = window.pendingUploadImages.find(x => x.tempId === tempId);
            if (!item) return;

            const manualUnlocked = !!item._manualUnlockCat;
            if (!manualUnlocked && window.isPorkReturnTimeWindow(item.time) && cat !== '返豬相') {
                if (isUserClick) {
                    window.showConfirm('解除分類鎖定', `06:00–07:50 預設鎖定為「返豬相」，確定要手動解除鎖定並改選「${cat}」嗎？`, () => {
                        item._manualUnlockCat = true;
                        window.setPendingItemCategory(tempId, cat, true);
                        window.showToast(`🔓 已手動解除鎖定並選取「${cat}」`);
                    });
                }
                window.updateBatchEarlyCloseBtnState?.();
                return;
            }
            if (!manualUnlocked && (cat === '提早收工' || cat === '收工') && !window.canSelectEarlyCloseForStall(item.prefix, item.code)) {
                if (isUserClick) {
                    window.showConfirm('解除提早收工鎖定', '一樓預設僅限 1-002、1-020、1-023 選擇「提早收工」，確定要手動解除鎖定嗎？', () => {
                        item._manualUnlockCat = true;
                        window.setPendingItemCategory(tempId, cat, true);
                        window.showToast('🔓 已手動解除鎖定並選取「提早收工」');
                    });
                }
                window.updateBatchEarlyCloseBtnState?.();
                return;
            }

            item.category = cat;

            if (isUserClick) {
                item._categoryLocked = manualUnlocked ? true : !(cat === '提早收工' || cat === '收工');
                window.updateBatchAutoHintUI(item.title, item.time, `hint-pending-${tempId}`, false, tempId);
            }

            ['提早收工', '清潔', '營業相', '開工-雞相', '測溫相', '返豬相'].forEach(c => {
                const btn = $(`btn-cat-${tempId}-${c}`);
                if (btn) {
                    const isSelected = (c === cat);
                    btn.className = `flex-1 py-[5px] rounded-lg text-[13px] font-bold border transition-all active:scale-95 ${isSelected ? 'bg-amber-500 text-white border-amber-500 shadow-xs' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'}`;
                }
            });
            window.updateBatchEarlyCloseBtnState?.();
            if (cat === '開工-雞相') {
                window.autoFixChickenUploadItems([item]);
            }
        };



        window.formatManualTimeInput = (rawVal, fallback = '12:00') => {
            let v = String(rawVal || '').trim().replace(/[^\d:]/g, '');
            if (!v) return fallback;
            if (!v.includes(':') && v.length === 4) {
                v = v.slice(0, 2) + ':' + v.slice(2, 4);
            } else if (!v.includes(':') && v.length === 3) {
                v = '0' + v.slice(0, 1) + ':' + v.slice(1, 3);
            }
            const parts = v.split(':');
            let h = parseInt(parts[0], 10);
            let m = parseInt(parts[1] || '0', 10);
            if (isNaN(h)) h = 12;
            if (isNaN(m)) m = 0;
            h = Math.max(0, Math.min(23, h));
            m = Math.max(0, Math.min(59, m));
            return `${pad(h)}:${pad(m)}`;
        };

        window.updateMergedTimeDirect = (el, isBlur = false) => {
            let val = el.value;
            if (isBlur) {
                val = window.formatManualTimeInput(val, window.mergedBatchForm.time || '12:00');
                el.value = val;
            }
            window.mergedBatchForm.time = val;
            const fullCode = `${window.mergedBatchForm.prefix || ''}${window.mergedBatchForm.code || ''}`;
            window.updateBatchAutoHintUI(fullCode, window.mergedBatchForm.time, 'batchMergedAutoHint', true);
        };

        window.updateTimeDirect = (tempId, el, isBlur = false) => {
            const item = window.pendingUploadImages.find(x => x.tempId === tempId);
            if (!item) return;
            let val = el.value;
            if (isBlur) {
                val = window.formatManualTimeInput(val, item.time || '12:00');
                el.value = val;
            }
            item.time = val;
            window.updateBatchAutoHintUI(item.title, item.time, `hint-pending-${tempId}`, false, tempId);
        };

        window.activeKeypadTarget = 'merged';
        window.keypadStore = {};

window.setKeypadTarget = (targetId) => {
            if (!targetId) {
                targetId = window.isBatchMergedView ? 'merged' : (window.pendingUploadImages[0]?.tempId || 'merged');
            }
            window.activeKeypadTarget = targetId;

if (window.keypadStore[targetId] === undefined) {
                const currentVal = (targetId === 'merged')
                    ? (window.mergedBatchForm.code || '')
                    : (window.pendingUploadImages.find(x => x.tempId === targetId)?.code || '');
                window.keypadStore[targetId] = currentVal ? String(currentVal).replace(/\D/g, '').replace(/^0+(?=\d)/, '') : '';
            }

            document.querySelectorAll('[id^="keypadDisplay-"]').forEach(el => {
                el.classList.remove('ring-2', 'ring-blue-500', 'bg-blue-100/50');
            });
            const activeEl = document.getElementById(`keypadDisplay-${targetId}`);
            if (activeEl) {
                activeEl.classList.add('ring-2', 'ring-blue-500', 'bg-blue-100/50');
            }
            window.updateKeypadDisplayUI();
        };

        window.onKeypadPress = (key, forcedOwnerId = null) => {
            const targetId = forcedOwnerId || window.activeKeypadTarget || 'merged';
            window.activeKeypadTarget = targetId;

            if (window.keypadStore[targetId] === undefined) {
                window.keypadStore[targetId] = '';
            }

            let raw = window.keypadStore[targetId];

            if (key === 'CLEAR') {
                raw = '';
            } else if (key === 'BACK') {
                raw = raw.slice(0, -1);
            } else {
                if (raw.length < 3) {
                    raw += String(key);
                }
            }
            window.keypadStore[targetId] = raw;

            const formatted = raw ? raw.padStart(3, '0') : '';

            if (targetId === 'merged') {
                window.mergedBatchForm.code = formatted;
                const fullCode = `${window.mergedBatchForm.prefix || ''}${formatted}`.trim();
                window.updateBatchAutoHintUI(fullCode, window.mergedBatchForm.time, 'batchMergedAutoHint', true);
            } else {
                const item = window.pendingUploadImages.find(x => x.tempId === targetId);
                if (item) {
                    item.code = formatted;
                    item.title = `${item.prefix || ''}${formatted}`.trim();
                    window.updateBatchAutoHintUI(item.title, item.time, `hint-pending-${item.tempId}`, false, item.tempId);
                }
            }

            const displayEl = document.getElementById(`keypadDisplay-${targetId}`);
            if (displayEl) {
                displayEl.textContent = raw || '---';
            }
        };

        window.updateKeypadDisplayUI = () => {
            const targetId = window.activeKeypadTarget || 'merged';
            const raw = window.keypadStore[targetId] || '';
            const displayEl = document.getElementById(`keypadDisplay-${targetId}`);
            if (displayEl) {
                displayEl.textContent = raw || '---';
            }
        };

        window.addEventListener('keydown', (e) => {
            const modal = document.getElementById('uploadBatchModal');
            if (!modal || modal.classList.contains('hidden')) return;
            if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')) return;

            if (e.key >= '0' && e.key <= '9') {
                e.preventDefault();
                window.onKeypadPress(e.key);
            } else if (e.key === 'Backspace') {
                e.preventDefault();
                window.onKeypadPress('BACK');
            } else if (e.key === 'Escape' || e.key === 'Delete' || e.key.toLowerCase() === 'c') {
                e.preventDefault();
                window.onKeypadPress('CLEAR');
            }
        });

        window.renderKeypadGridHtml = (ownerId = 'merged') => {
            const keys = [
                ['1', '2', '3'],
                ['4', '5', '6'],
                ['7', '8', '9'],
                ['CLEAR', '0', 'BACK']
            ];

            return `
            <div class="grid grid-cols-3 gap-[2px] w-full select-none mt-0.5">
                ${keys.flat().map(k => {
                    let label = k;
                    let style = "bg-white text-slate-800 border-[1px] border-slate-200 shadow-2xs text-[20px] font-black hover:bg-slate-50";
                    if (k === 'CLEAR') {
                        label = '<span class="text-[12.5px] font-black text-rose-600 leading-none">清空</span>';
                        style = "bg-rose-50/80 border-[1px] border-rose-200 text-rose-600 hover:bg-rose-100";
                    } else if (k === 'BACK') {
                        label = '<span class="text-xl font-black select-none pointer-events-none">⌫</span>';
                        style = "bg-slate-100/80 border-[1px] border-slate-200 text-slate-700 hover:bg-slate-200";
                    }
                    return `
                    <button type="button" onclick="window.onKeypadPress('${k}', '${ownerId}')" 
                        class="upload-keypad-btn h-[32px] sm:h-[34px] rounded-lg font-mono border flex items-center justify-center p-0 leading-none active:scale-90 active:bg-blue-100 active:shadow-inner transition-all ${style}">
                        ${label}
                    </button>`;
                }).join('')}
            </div>`;
        };

        window.renderUploadBatchList = () => {
            const list = $('uploadBatchList');
            const total = window.pendingUploadImages.length;
            if ($('uploadBatchCount'))$('uploadBatchCount').textContent = total;
            if (!total) return window.closeUploadBatchModal();

            const toggleBtn = $('toggleMergeViewBtn');
            if (toggleBtn) {
                toggleBtn.innerHTML = window.isBatchMergedView
                    ? `<i data-lucide="layout-grid" class="w-3.5 h-3.5 mr-1"></i>展開分開`
                    : `<i data-lucide="layers" class="w-3.5 h-3.5 mr-1"></i>合併疊加`;
            }

            const catList = ['提早收工', '清潔', '營業相', '測溫相', '返豬相'];

            if (window.isBatchMergedView) {
                window.setKeypadTarget('merged');
                const curTimeStr = window.mergedBatchForm.time || '12:00';
                list.innerHTML = `
                <div class="flex flex-col items-center pb-0.5">
                    <div class="photo-deck-container cursor-pointer !h-[75px] !mb-1" onclick="window.openPendingFullscreen('${window.pendingUploadImages[0]?.tempId}')" title="點擊放大預覽">
${window.pendingUploadImages.slice(0, 5).map((img) => `
                            <div class="deck-card !w-[130px] !h-[70px]">
                                <img data-temp-id="${img.tempId}" class="w-full h-full object-contain p-0.5">
                            </div>
                        `).join('')}
                        <div class="absolute -bottom-1 bg-slate-900/85 backdrop-blur-md text-white text-[11.5px] font-black px-2 py-0.2 rounded-full shadow-lg border border-white/40 flex items-center z-20">
                            共疊加 ${total} 張相片
                        </div>
                    </div>

                    <div class="w-full bg-slate-50 border border-slate-200 rounded-2xl p-2 shadow-xs space-y-1 mt-0.5">
                        <div id="batchMergedAutoHint" class="opacity-0 pointer-events-none h-0 p-0 text-[12px] font-bold border border-transparent transition-all flex items-center bg-transparent"></div>

                        <div class="flex items-center gap-1 w-full">
                            ${catList.map(cat => `
                                <button type="button" id="merged-cat-btn-${cat}" onclick="window.setMergedCategory('${cat}', true)" 
                                    class="flex-1 py-[5px] rounded-lg text-[13px] font-bold border transition-all active:scale-95 ${window.mergedBatchForm.category === cat ? 'bg-amber-500 text-white border-amber-500 shadow-xs' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'}">
                                    ${cat}
                                </button>
                            `).join('')}
                        </div>

                        <div class="flex items-center gap-1.5">
                            <div class="upload-time-box flex items-center justify-center bg-white border border-slate-300 rounded-xl px-2 h-[42px] shadow-inner shrink-0 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-400">
                                <input type="text" value="${curTimeStr}" maxlength="5" placeholder="HH:MM"
                                    oninput="window.updateMergedTimeDirect(this, false)"
                                    onblur="window.updateMergedTimeDirect(this, true)"
                                    class="w-[54px] bg-transparent font-mono font-black text-[16px] text-slate-800 text-center focus:outline-none">
                            </div>

                            <div class="upload-prefix-col w-14 flex flex-col space-y-1 shrink-0">
                                <button type="button" id="merged-prefix-1-" onclick="window.setMergedPrefix('1-')" class="upload-prefix-btn w-full h-[24px] rounded-lg text-[12.5px] font-black border flex items-center justify-center p-0 leading-none transition-all ${window.mergedBatchForm.prefix === '1-' ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'}">一樓</button>
                                <button type="button" id="merged-prefix-R-" onclick="window.setMergedPrefix('R-')" class="upload-prefix-btn w-full h-[24px] rounded-lg text-[12.5px] font-black border flex items-center justify-center p-0 leading-none transition-all ${window.mergedBatchForm.prefix === 'R-' ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'}">魚檔</button>
                                <button type="button" id="merged-prefix-J-" onclick="window.setMergedPrefix('J-')" class="upload-prefix-btn w-full h-[24px] rounded-lg text-[12.5px] font-black border flex items-center justify-center p-0 leading-none transition-all ${window.mergedBatchForm.prefix === 'J-' ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'}">雞檔</button>
                            </div>

                            <div class="upload-code-box flex-1 h-[42px] bg-blue-50/80 border-2 border-blue-400 rounded-xl px-2 flex items-center justify-center font-mono font-black text-[23px] text-blue-700 tracking-widest shadow-inner cursor-default select-none" id="keypadDisplay-merged">
                                ${window.keypadStore['merged'] || '---'}
                            </div>
                        </div>

                        ${window.renderKeypadGridHtml('merged')}
                    </div>
                </div>`;
                window.updateBatchAutoHintUI(`${window.mergedBatchForm.prefix || ''}${window.mergedBatchForm.code || ''}`, window.mergedBatchForm.time, 'batchMergedAutoHint', true);
            } else {
                list.innerHTML = window.pendingUploadImages.map(item => {
                    const curTimeStr = item.time || '12:00';
                    const curDigits = window.keypadStore[item.tempId] || '';
                    return `
                    <div class="upload-batch-card bg-slate-50 border border-slate-200 rounded-xl p-1 sm:p-1.5 flex flex-col gap-1 shadow-xs">
                        <div class="upload-preview-box relative w-full rounded-lg overflow-hidden cursor-zoom-in group border border-slate-300 shadow-xs bg-slate-100 flex items-center justify-center shrink-0" data-temp-id="${item.tempId}" onclick="window.openPendingFullscreen(this.dataset.tempId)">
                            <img data-temp-id="${item.tempId}" class="w-full h-full object-contain block">
                            
                            <button type="button" onclick="window.rotatePendingUploadItem('${item.tempId}', -90, event)" class="upload-rotate-btn absolute left-12 bottom-2 text-slate-700 hover:text-blue-600 p-1.5 rounded-full bg-white/95 shadow-md active:scale-90 transition-all z-20" title="向左轉 90°">
                                <i data-lucide="rotate-ccw" class="w-4 h-4 pointer-events-none"></i>
                            </button>

                            <button type="button" onclick="window.rotatePendingUploadItem('${item.tempId}', 90, event)" class="upload-rotate-btn absolute right-12 bottom-2 text-slate-700 hover:text-blue-600 p-1.5 rounded-full bg-white/95 shadow-md active:scale-90 transition-all z-20" title="向右轉 90°">
                                <i data-lucide="rotate-cw" class="w-4 h-4 pointer-events-none"></i>
                            </button>

                            <button type="button" onclick="event.stopPropagation(); window.removePendingUploadItem('${item.tempId}')" class="absolute top-1 right-1 text-slate-500 hover:text-red-500 p-1 rounded-full bg-white/95 shadow-md active:scale-90 transition-all z-20" title="刪除">
                                <i data-lucide="trash-2" class="w-3.5 h-3.5 pointer-events-none"></i>
                            </button>
                        </div>

                        <div id="hint-pending-${item.tempId}" class="opacity-0 pointer-events-none h-0 p-0 text-[12px] font-bold border border-transparent transition-all flex items-center bg-transparent shrink-0"></div>

                        <div class="flex items-center gap-1 w-full shrink-0">
                            ${catList.map(cat => `
                                <button type="button" id="btn-cat-${item.tempId}-${cat}" onclick="window.setPendingItemCategory('${item.tempId}', '${cat}', true)" 
                                    class="upload-cat-btn flex-1 py-[5px] rounded-lg text-[13px] font-bold border transition-all active:scale-95 ${item.category === cat ? 'bg-amber-500 text-white border-amber-500 shadow-xs' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'}">
                                    ${cat}
                                </button>
                            `).join('')}
                        </div>

                        <div class="flex items-center space-x-1.5 shrink-0">
                            <div class="upload-time-box flex items-center justify-center bg-white border border-slate-300 rounded-lg px-2 shadow-inner shrink-0 h-[38px] focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-400">
                                <input type="text" value="${curTimeStr}" maxlength="5" placeholder="HH:MM"
                                    oninput="window.updateTimeDirect('${item.tempId}', this, false)"
                                    onblur="window.updateTimeDirect('${item.tempId}', this, true)"
                                    class="w-[54px] bg-transparent font-mono font-black text-[15px] text-slate-800 text-center focus:outline-none">
                            </div>

                            <div class="upload-prefix-col w-14 flex flex-col space-y-1 shrink-0">
                                <button type="button" id="btn-prefix-${item.tempId}-1-" onclick="window.selectPrefixOption('${item.tempId}', '1-')" class="upload-prefix-btn w-full h-[24px] rounded-lg text-[12.5px] font-black border flex items-center justify-center p-0 leading-none transition-all ${item.prefix === '1-' ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'}">一樓</button>
                                <button type="button" id="btn-prefix-${item.tempId}-R-" onclick="window.selectPrefixOption('${item.tempId}', 'R-')" class="upload-prefix-btn w-full h-[24px] rounded-lg text-[12.5px] font-black border flex items-center justify-center p-0 leading-none transition-all ${item.prefix === 'R-' ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'}">魚檔</button>
                                <button type="button" id="btn-prefix-${item.tempId}-J-" onclick="window.selectPrefixOption('${item.tempId}', 'J-')" class="upload-prefix-btn w-full h-[24px] rounded-lg text-[12.5px] font-black border flex items-center justify-center p-0 leading-none transition-all ${item.prefix === 'J-' ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'}">雞檔</button>
                            </div>

                            <div onclick="window.setKeypadTarget('${item.tempId}')" class="upload-code-box flex-1 h-[38px] bg-white border-2 border-blue-300 rounded-xl px-2 flex items-center justify-center font-mono font-black text-[23px] text-blue-600 tracking-widest shadow-inner cursor-pointer select-none" id="keypadDisplay-${item.tempId}">
                                ${curDigits || '---'}
                            </div>
                        </div>

                        <div class="w-full shrink-0">
                            ${window.renderKeypadGridHtml(item.tempId)}
                        </div>
                    </div>`;
                }).join('');

                window.pendingUploadImages.forEach(it => {
                    window.updateBatchAutoHintUI(it.title, it.time, `hint-pending-${it.tempId}`, false, it.tempId);
                });

                if (window.pendingUploadImages.length > 0) {
                    const curId = (window.activeKeypadTarget && window.activeKeypadTarget !== 'merged') 
                        ? window.activeKeypadTarget 
                        : window.pendingUploadImages[0].tempId;
                    setTimeout(() => window.setKeypadTarget(curId), 50);
                }
            }
            const pendingByTempId = new Map((window.pendingUploadImages || []).map(x => [String(x.tempId), x]));
            list.querySelectorAll('img[data-temp-id]').forEach(img => {
                const it = pendingByTempId.get(String(img.dataset.tempId));
                if (!it) return;
                img.decoding = 'async';
                const isSmallDeck = !!img.closest('.deck-card');
                const targetSrc = isSmallDeck ? (it.thumb || it.src) : (it.src || it.thumb);
                if (targetSrc) img.src = targetSrc;
            });
            window.safeCreateIcons({ root: list });
            window.updateBatchEarlyCloseBtnState?.();
            window.updateBatchUploadBtnState?.();
        };
window._uploadQueue = (() => {
            const saved = getLocal('work_pending_offline_uploads', []);
            return Array.isArray(saved) ? saved : [];
        })();
        window._uploadWakeLock = null;

        window.persistUploadQueueSafe = () => {
            const safeQueue = (window._uploadQueue || []).map(q => {
                const copy = { ...q };
                delete copy.src;
                delete copy.chunks;
                delete copy.thumb;
                return copy;
            });
            safeSetLocal('work_pending_offline_uploads', safeQueue);
        };

        window.enqueueGalleryUploads = (newItems) => {
            const list = Array.isArray(window._uploadQueue) ? [...window._uploadQueue] : [];
            const saved = getLocal('work_pending_offline_uploads', []);
            const map = new Map();
            [...(Array.isArray(saved) ? saved : []), ...list].forEach(it => {
                if (!it) return;
                const id = String(it.tempId || it.id || '');
                if (!id) return;
                const prev = map.get(id);
                map.set(id, prev ? { ...prev, ...it, src: it.src || prev.src, chunks: it.chunks || prev.chunks, thumb: it.thumb || prev.thumb } : it);
            });
            (newItems || []).forEach(it => {
                if (!it) return;
                const id = String(it.tempId || it.id || '');
                if (!id) return;
                const prev = map.get(id);
                const isNewerImgVer = !!(prev && it.imgVersion && Number(it.imgVersion) > (Number(prev.imgVersion) || 0));
                map.set(id, prev
                    ? {
                        ...prev,
                        ...it,
                        _uploadFailed: false,
                        _uploadError: '',
                        src: isNewerImgVer ? (it.src || null) : (it.src || prev.src),
                        chunks: isNewerImgVer ? (it.chunks || null) : (it.chunks || prev.chunks),
                        thumb: isNewerImgVer ? (it.thumb || '') : (it.thumb || prev.thumb)
                    }
                    : { ...it, _uploadFailed: !!it._uploadFailed, _uploadError: it._uploadError || '' });
            });
            window._uploadQueue = Array.from(map.values());
            window._uploadRetryCount = 0;
            window.persistUploadQueueSafe();
            window.updateGalleryUploadStatusBanner?.();
        };

        window.removeIdsFromUploadQueue = (ids) => {
            const idSet = new Set((ids || []).map(String));
            if (!idSet.size) return;
            window._uploadQueue = (window._uploadQueue || []).filter(q => !idSet.has(String(q.tempId || q.id)));
            window.persistUploadQueueSafe();
            window.updateGalleryUploadStatusBanner?.();
        };

        window.patchItemInUploadQueue = (id, patch) => {
            const idStr = String(id);
            let changed = false;
            window._uploadQueue = (window._uploadQueue || []).map(q => {
                if (String(q.tempId || q.id) === idStr) {
                    changed = true;
                    return { ...q, ...patch };
                }
                return q;
            });
            if (changed) window.persistUploadQueueSafe();
        };

        const requestWakeLock = async () => {
            try {
                if ('wakeLock' in navigator && !window._uploadWakeLock) {
                    const lock = await window._withTimeout(navigator.wakeLock.request('screen'), 2000, 'wakelock-timeout');
                    window._uploadWakeLock = lock;
                    lock?.addEventListener?.('release', () => {
                        if (window._uploadWakeLock === lock) window._uploadWakeLock = null;
                    });
                }
            } catch (e) {}
        };

        const releaseWakeLock = () => {
            if (window._uploadWakeLock) {
                window._uploadWakeLock.release().catch(() => {});
                window._uploadWakeLock = null;
            }
        };

document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible' && navigator.onLine) {
                const hasRunnable = (window._uploadQueue || []).some(q => q && !q._uploadFailed);
                if (hasRunnable && !window.isUploading) {
                    window._uploadRetryCount = 0;
                    window.showToast("🔄 螢幕解鎖，自動接續未完成的上傳...");
                    window.resumeBatchUploadQueue();
                } else {
                    window.updateGalleryUploadStatusBanner?.();
                }
                window.flushGalleryMetadataPatches?.();
            }
        });
window.addEventListener('pagehide', () => {
            if (window._uploadQueue && window._uploadQueue.length > 0) {
                window.persistUploadQueueSafe?.();
            }
        });
window.addEventListener('beforeunload', (e) => {
            if (window.isUploading && (window._uploadQueue || []).some(q => q && !q._uploadFailed)) {
                e.preventDefault();
                e.returnValue = '尚有相片正在同步至雲端，現在關閉將中斷上傳。';
                return e.returnValue;
            }
        });

window._uploadRetryCount = 0;
window._uploadRetryTimer = null;

window.retryFailedGalleryUploads = (targetId = null) => {
            if (!_requireGalleryAccess()) return;
            const idStr = targetId ? String(targetId) : '';
            let resetCount = 0;
            window._uploadQueue = (window._uploadQueue || []).map(q => {
                if (!q) return q;
                const qid = String(q.tempId || q.id || '');
                if (!idStr || qid === idStr) {
                    if (q._uploadFailed) resetCount++;
                    return { ...q, _uploadFailed: false, _uploadError: '' };
                }
                return q;
            });
            window._uploadRetryCount = 0;
            window.persistUploadQueueSafe();
            window.updateGalleryUploadStatusBanner?.();
            if (!$('galleryPage')?.classList.contains('hidden')) {
                window._lastRenderFingerprint = '';
                window.renderGallery();
            }
            if (!navigator.onLine) {
                return window.showToast('📡 目前沒有網路連線，連網後將自動重新上傳', true);
            }
            if (resetCount > 0 || (window._uploadQueue || []).length > 0) {
                window.showToast('🔄 正在重新上傳未同步相片至雲端...');
                window.resumeBatchUploadQueue();
            }
        };

window.resumeBatchUploadQueue = async () => {
            if (!_canAccessGallery()) {
                releaseWakeLock();
                return;
            }
            if (window.isUploading) return;
            const runnableInit = (window._uploadQueue || []).filter(q => q && !q._uploadFailed);
            if (!navigator.onLine || !runnableInit.length) {
                releaseWakeLock();
                window.updateGalleryUploadStatusBanner?.();
                return;
            }

            if (!currentUser || !db) {
                clearTimeout(window._uploadRetryTimer);
                window._uploadRetryTimer = setTimeout(() => window.resumeBatchUploadQueue(), 3000);
                window.updateGalleryUploadStatusBanner?.();
                return;
            }

            clearTimeout(window._uploadRetryTimer);
            window._uploadRetryTimer = null;
            window.isUploading = true;
            window.updateGalleryUploadStatusBanner?.();
            await requestWakeLock();

            let processedInThisRun = 0;
            let skippedCount = 0;
            let itemFailedCount = 0;
            let hadNetworkError = false;
            let firstTransientErr = null;
            let firstItemErrCode = '';

            const persistSafeUploadQueue = () => {
                const remainSafe = (window._uploadQueue || []).map(q => {
                    const copy = { ...q };
                    delete copy.src;
                    delete copy.chunks;
                    delete copy.thumb;
                    return copy;
                });
                safeSetLocal('work_pending_offline_uploads', remainSafe);
            };

            const isConfirmedOtherDeviceDoc = (docId, item = null) => {
                // 允許已開圖庫權限的同事執行旋轉重傳，不誤刪其離線旋轉任務
                if (item && item._isRotationUpdate) return false;
                if (!window._galleryConfirmedRemoteIds || !window._galleryConfirmedRemoteIds.has(docId)) {
                    return false;
                }
                const remoteDoc = window._galleryRemoteMetaMap?.get(docId);
                if (!remoteDoc) return false;
                if (remoteDoc.deviceId && window.clientDeviceId) {
                    return remoteDoc.deviceId !== window.clientDeviceId;
                }
                // 舊檔無 deviceId 時，只要本機明確記著同一裝置則放行
                if (item && item.deviceId && window.clientDeviceId && item.deviceId === window.clientDeviceId) {
                    return false;
                }
                return !!(remoteDoc.sessionId && window.clientSessionId && remoteDoc.sessionId !== window.clientSessionId);
            };

            try {
                const activeIds = new Set();
                const attemptedInRun = new Set();
                const UPLOAD_CONCURRENCY = 2;

                const uploadOneItem = async (item) => {
                    const docId = String(item.tempId || item.id || '');
                    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(docId)) {
                        skippedCount++;
                        window._uploadQueue = window._uploadQueue.filter(q => String(q.tempId || q.id) !== docId);
                        persistSafeUploadQueue();
                        return;
                    }
                    if (isConfirmedOtherDeviceDoc(docId, item) && !window.isAdminUnlocked?.()) {
                        skippedCount++;
                        window._uploadQueue = window._uploadQueue.filter(q => String(q.tempId || q.id) !== docId);
                        persistSafeUploadQueue();
                        return;
                    }
                    const imgVer = window.getGalleryImgVer(item);
                    const verKey = `${docId}_v_${imgVer}`;
                    const thumbVerKey = `thumb_${docId}_v_${imgVer}`;

                    let hadTransientLocalReadErr = false;
                    if (!item.src) {
                        item.src = memoryImageCache.get(verKey) || memoryImageCache.get(docId);
                        if (!item.src) {
                            try {
                                item.src = (await window._withTimeout(idbGet(verKey), 5000, 'idb-read-timeout'))
                                    || (await window._withTimeout(idbGet(docId), 5000, 'idb-read-timeout'));
                            } catch (e) {
                                // iOS 喚醒瞬間 IDB 暫時失敗絕不直接刪除佇列，交由重試流程稍後重讀
                                hadTransientLocalReadErr = true;
                                console.error('暫時無法讀取 IDB 圖片，稍後重試:', docId, e);
                            }
                        }
                    }
                    if (hadTransientLocalReadErr && !item.src && (!item.chunks || !item.chunks.length)) {
                        throw new Error('idb-temp-unavailable');
                    }
                    if ((!item.chunks || !item.thumb) && item.src) {
                        try {
                            const blob = dataURLToBlob(item.src);
                            const res = await window._withTimeout(splitImageTo4ChunksAsync(blob), 20000, 'rechunk-timeout');
                            if (!item.chunks) item.chunks = res.chunks;
                            if (!item.thumb && _isSafeImageDataUrl(res.thumbSrc)) item.thumb = res.thumbSrc;
                        } catch (decodeErr) {
                            // 行動端重切遇到短暫記憶體不足不永久丟棄，轉成重試錯誤保留相片
                            const msg = String(decodeErr?.message || decodeErr || '');
                            if (/記憶體|timeout|逾時|畫布/i.test(msg)) {
                                throw decodeErr;
                            }
                            console.error('佇列圖片本地編碼損壞，略過此張避免阻塞後續上傳：', docId, decodeErr);
                            if (!item.chunks) item.chunks = null;
                        }
                    }

                    if (!item.chunks || !item.chunks.length || item.chunks.some(c => !_isSafeImageDataUrl(c))) {
                        skippedCount++;
                        console.error('上傳佇列切片遺失或損壞，移出佇列避免阻塞後續上傳：', docId);
                        window._uploadQueue = window._uploadQueue.filter(q => String(q.tempId || q.id) !== docId);
                        persistSafeUploadQueue();
                        return;
                    }

                    if (item.src) {
                        memoryImageCache.set(verKey, item.src);
                        if (_isSafeImageDataUrl(item.thumb)) thumbImageCache.set(thumbVerKey, item.thumb);
                    }

                    const commitItemToCloud = async () => {
                        const latestLocal = (galleryItems || []).find(g => String(g?.id) === docId);
                        const mergedMeta = latestLocal ? { ...item, ...latestLocal } : item;
                        const prevChunkCount = Math.max(0, Number(mergedMeta.chunkCount) || 0);
                        const mainDocData = {
                            id: docId,
                            chunkCount: item.chunks.length,
                            title: _utf8Slice(mergedMeta.title || '無標題', 200),
                            markStatus: _utf8Slice(mergedMeta.markStatus || '', 40),
                            category: _utf8Slice(mergedMeta.category || '未分類', 60),
                            time: _utf8Slice(mergedMeta.time || '12:00', 20),
                            createdAt: Number(mergedMeta.createdAt) || (window.getServerAlignedNowMs ? window.getServerAlignedNowMs() : Date.now()),
                            updatedAt: Number(mergedMeta.updatedAt) || Number(mergedMeta.createdAt) || Date.now(),
                            isDeleted: !!mergedMeta.isDeleted,
                            sessionId: _utf8Slice(window.clientSessionId || 'default_sess', 120),
                            deviceId: _utf8Slice(window.clientDeviceId || '', 120)
                        };
                        if (mergedMeta.isDeleted) {
                            if (mergedMeta.deletedAt) mainDocData.deletedAt = mergedMeta.deletedAt;
                            if (mergedMeta.isManualDeleted !== undefined) mainDocData.isManualDeleted = !!mergedMeta.isManualDeleted;
                        }
                        if (mergedMeta.imgVersion) mainDocData.imgVersion = mergedMeta.imgVersion;
                        const bestThumb = (_isSafeImageDataUrl(item.thumb) && item.thumb.length < 55000)
                            ? item.thumb
                            : ((_isSafeImageDataUrl(mergedMeta.thumb) && mergedMeta.thumb.length < 55000) ? mergedMeta.thumb : '');
                        if (bestThumb) {
                            mainDocData.thumb = bestThumb;
                        }
                        if (mergedMeta.isExported !== undefined) mainDocData.isExported = !!mergedMeta.isExported;
                        if (mergedMeta.exportedAt !== undefined) mainDocData.exportedAt = mergedMeta.exportedAt;
                        if (mergedMeta.restored !== undefined) mainDocData.restored = !!mergedMeta.restored;

                        const singleBatch = writeBatch(db);
                        singleBatch.set(doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', docId), mainDocData, { merge: true });
                        item.chunks.forEach((chunkStr, idx) => {
                            const chunkRef = doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', docId, 'chunks', `part_${idx}`);
                            singleBatch.set(chunkRef, { index: idx, data: chunkStr });
                        });
                        for (let p = item.chunks.length; p < prevChunkCount; p++) {
                            singleBatch.delete(doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', docId, 'chunks', `part_${p}`));
                        }

                        let uploadTimer;
                        try {
                            await Promise.race([
                                singleBatch.commit(),
                                new Promise((_, rej) => { uploadTimer = setTimeout(() => rej(new Error('upload-timeout-45s')), 45000); })
                            ]);
                        } finally {
                            clearTimeout(uploadTimer);
                        }
                    };

                    try {
                        await commitItemToCloud();
                    } catch (commitErr) {
                        // 無論觸發 Firestore 1MB (invalid-argument) 或規則 900KB (permission-denied)，先降解析重壓一次再試
                        const canRetrySmaller = (commitErr?.code === 'invalid-argument' || commitErr?.code === 'permission-denied')
                            && !item._recompressedOnce
                            && item.src;
                        if (canRetrySmaller) {
                            item._recompressedOnce = true;
                            const blob = dataURLToBlob(item.src);
                            const smaller = await window._withTimeout(splitImageTo4ChunksAsync(blob, 960, 0.45), 20000, 'recompress-timeout');
                            item.chunks = smaller.chunks;
                            if (_isSafeImageDataUrl(smaller.thumbSrc)) item.thumb = smaller.thumbSrc;
                            await commitItemToCloud();
                        } else {
                            throw commitErr;
                        }
                    }

                    window._recentlyUploadedIds = window._recentlyUploadedIds || new Map();
                    window._recentlyUploadedIds.set(docId, Date.now());
                    window._galleryPendingWriteIds?.delete(docId);
                    window._galleryConfirmedRemoteIds?.add(docId);
                    window._uploadQueue = window._uploadQueue.filter(q => String(q.tempId || q.id) !== docId);
                    processedInThisRun++;
                    window._uploadRetryCount = 0;
                    persistSafeUploadQueue();

                    const remainRunnable = (window._uploadQueue || []).filter(q => q && !q._uploadFailed).length;
                    const totalInRun = processedInThisRun + remainRunnable;
                    const currentPercent = Math.min(100, Math.max(0, Math.round((processedInThisRun / Math.max(1, totalInRun)) * 100)));
                    window.setUploadProgress(currentPercent, `雲端同步中：${processedInThisRun} / ${totalInRun} (${currentPercent}%)`);
                    window.updateGalleryUploadStatusBanner?.();
                    if (!$('galleryPage')?.classList.contains('hidden')) {
                        window.renderGallery();
                    }
                };

                const runUploadWorker = async () => {
                    while (navigator.onLine && !firstTransientErr) {
                        const nextItem = (window._uploadQueue || []).find(q => {
                            if (!q || q._uploadFailed) return false;
                            const qid = String(q.tempId || q.id || '');
                            return qid && !activeIds.has(qid) && !attemptedInRun.has(qid);
                        });
                        if (!nextItem) break;
                        const qid = String(nextItem.tempId || nextItem.id);
                        activeIds.add(qid);
                        attemptedInRun.add(qid);
                        try {
                            await uploadOneItem(nextItem);
                        } catch (err) {
                            console.error('單張圖片上傳異常:', qid, err);
                            const isQuotaErr = err?.code === 'resource-exhausted' || /resource[-_]?exhausted|quota|429/i.test(String(err?.message || err || ''));
                            const isItemRejected = err?.code === 'permission-denied' || err?.code === 'invalid-argument';
                            if (isQuotaErr) {
                                firstTransientErr = err;
                                break;
                            } else if (isItemRejected) {
                                itemFailedCount++;
                                if (!firstItemErrCode) firstItemErrCode = err?.code || 'rejected';
                                window._uploadQueue = (window._uploadQueue || []).map(q => {
                                    if (String(q?.tempId || q?.id || '') === qid) {
                                        return { ...q, _uploadFailed: true, _uploadError: err?.code || 'rejected' };
                                    }
                                    return q;
                                });
                                persistSafeUploadQueue();
                            } else {
                                // 遇斷網逾時或憑證過期立即中斷本輪，避免對剩餘 N 張白等 N×45 秒
                                if (!firstTransientErr) firstTransientErr = err;
                                break;
                            }
                        } finally {
                            activeIds.delete(qid);
                        }
                    }
                };

                const workerCnt = Math.min(UPLOAD_CONCURRENCY, Math.max(1, runnableInit.length));
                await Promise.all(Array.from({ length: workerCnt }, () => runUploadWorker()));
                persistSafeUploadQueue();

                if (firstTransientErr) throw firstTransientErr;

                window.setUploadProgress(-1, "");
                const failedRemain = (window._uploadQueue || []).filter(q => q && q._uploadFailed).length;
                const pendingRemain = (window._uploadQueue || []).filter(q => q && !q._uploadFailed).length;
                if (failedRemain > 0) {
                    window.showToast(`⚠️ 有 ${failedRemain} 張相片上傳被拒 (${firstItemErrCode || '請重試'})，請點上方「重新上傳」`, true);
                } else if (pendingRemain > 0 && !navigator.onLine) {
                    window.showToast(`📡 網路中斷，尚餘 ${pendingRemain} 張相片存於本機（連網後自動續傳）`, true);
                } else if (window._uploadQueue.length === 0) {
                    if (skippedCount > 0) {
                        window.showToast(`⚠️ 已同步完成，另有 ${skippedCount} 張因本地資料遺失未能上傳`, true);
                    } else if (processedInThisRun > 0) {
                        window.showToast(`✅ 全部圖片（共 ${processedInThisRun} 張）已同步至雲端！`);
                    }
                }
            } catch (err) {
                hadNetworkError = true;
                console.error("佇列同步異常:", err);
                window.setUploadProgress(-1, "");
                const isQuotaErr = err?.code === 'resource-exhausted' || /resource[-_]?exhausted|quota|429/i.test(String(err?.message || err || ''));
                const pendingRunnableCount = (window._uploadQueue || []).filter(q => q && !q._uploadFailed).length;
                if (!navigator.onLine) {
                    window.showToast(`📡 目前處於離線狀態，尚有 ${pendingRunnableCount} 張存於本機，連網後將自動同步`, true);
                } else if (isQuotaErr) {
                    window._galleryQuotaBlockedUntil = Date.now() + 60000;
                    window.showToast(`⚠️ 雲端配額暫達上限，65 秒後將自動續傳（圖片保留於本機）`, true);
                    clearTimeout(window._uploadRetryTimer);
                    window._uploadRetryTimer = setTimeout(() => window.resumeBatchUploadQueue(), 65000);
                } else {
                    window._uploadRetryCount = (window._uploadRetryCount || 0) + 1;
                    const delaySec = Math.min(60, 3 * Math.pow(2, Math.min(5, window._uploadRetryCount - 1)));
                    const errMsg = String(err?.message || err || '');
                    const reasonText = /timeout|逾時/i.test(errMsg)
                        ? '連線逾時'
                        : (/idb-temp/i.test(errMsg) ? '本機讀取暫忙' : (err?.code === 'unauthenticated' ? '登入憑證逾時' : (err?.code ? `連線異常:${err.code}` : '網路不穩')));
                    if (window._uploadRetryCount <= 12) {
                        window.showToast(`⚠️ ${reasonText}，${delaySec} 秒後自動重試（尚餘 ${pendingRunnableCount} 張未同步）`, true);
                        window._uploadRetryTimer = setTimeout(() => window.resumeBatchUploadQueue(), delaySec * 1000);
                    } else {
                        // 僅標記本輪實際重試失敗的項目，不連坐污染剛新加入佇列的相片
                        window._uploadQueue = (window._uploadQueue || []).map(q => {
                            if (!q) return q;
                            const qid = String(q.tempId || q.id || '');
                            return attemptedInRun.has(qid) ? { ...q, _uploadFailed: true, _uploadError: reasonText } : q;
                        });
                        persistSafeUploadQueue();
                        window.showToast(`⚠️ 多次上傳逾時，請點擊圖庫上方「重新上傳」按鈕重試`, true);
                    }
                }
            } finally {
                window.isUploading = false;
                releaseWakeLock();
                window.updateGalleryUploadStatusBanner?.();
                if (!$('galleryPage')?.classList.contains('hidden')) {
                    window.renderGallery();
                }
                const hasMoreRunnable = (window._uploadQueue || []).some(q => q && !q._uploadFailed);
                if (!window._uploadQueue.length) {
                    if (((typeof timeOffset !== 'undefined' ? Number(timeOffset) : 0) || (Number(window.timeOffset) || 0)) === 0) {
                        window._lastAutoArchiveRunTs = 0;
                        window.autoCleanupGalleryToTrash();
                    }
                } else if (!hadNetworkError && hasMoreRunnable && navigator.onLine) {
                    setTimeout(() => window.resumeBatchUploadQueue(), 100);
                }
            }
        };
