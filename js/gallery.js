// Fail-Closed 圖庫權限守衛
const _canAccessGallery = () => {
    if (window.isAdminUnlocked?.()) return true;
    const vis = typeof window.getEffectiveTabVisibilityForCurrentUser === 'function'
        ? window.getEffectiveTabVisibilityForCurrentUser()
        : null;
    return !!(vis && vis.gallery === true);
};

const _requireGalleryAccess = (silent = false) => {
    if (_canAccessGallery()) return true;
    if (!silent) window.showToast?.('🔒 此功能未開放權限', true);
    return false;
};

const _requireGalleryAdmin = (title, onSuccess) => {
    if (window.isAdminUnlocked?.()) return true;
    if (typeof window.openAdminAuthModal === 'function' && typeof onSuccess === 'function') {
        window.openAdminAuthModal({ title, forcePrompt: true, onSuccess });
    } else {
        window.showToast?.('🔒 此操作僅限管理員執行', true);
    }
    return false;
};

const _isGalleryItemHistorical = (item) => {
    if (!item || !item.createdAt) return false;
    const toHKDate = (ms) => {
        const hk = new Date(ms + 8 * 3600000);
        return `${hk.getUTCFullYear()}-${String(hk.getUTCMonth() + 1).padStart(2, '0')}-${String(hk.getUTCDate()).padStart(2, '0')}`;
    };
    return toHKDate(Number(item.createdAt)) !== toHKDate(Date.now());
};

const _GALLERY_LOCKED_SYSTEM_CATS = new Set(['全部', '提早收工', '清潔', '營業相', '測溫相', '返豬相', '未導出']);

const _isSafeImageDataUrl = (s) => typeof s === 'string' && s.length >= 32 && /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(s.slice(0, 32));
const _utf8Slice = (str, maxBytes) => {
    const s = String(str ?? '');
    if (typeof TextEncoder === 'undefined') return s.slice(0, Math.floor(maxBytes / 3));
    const enc = new TextEncoder();
    if (enc.encode(s).length <= maxBytes) return s;
    let lo = 0, hi = s.length;
    while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (enc.encode(s.slice(0, mid)).length <= maxBytes) lo = mid;
        else hi = mid - 1;
    }
    return s.slice(0, lo);
};
const _isItemInUploadQueue = (id) => {
    const idStr = String(id || '');
    return !!idStr && (window._uploadQueue || []).some(q => q && String(q.tempId || q.id || '') === idStr);
};

window.autoCleanupGalleryToTrash = async () => {
            if (!window.isAdminUnlocked?.()) return;
            const curOffset = (typeof timeOffset !== 'undefined' ? Number(timeOffset) : 0) || (Number(window.timeOffset) || 0);
            if (curOffset !== 0 || (typeof isFastForwarding !== 'undefined' && isFastForwarding)) return;

            if (window._isAutoArchiving) {
                window._needReRunAutoArchive = true;
                return;
            }

            const realNowMs = window.getServerAlignedNowMs ? window.getServerAlignedNowMs() : Date.now();
            if (window._lastAutoArchiveRunTs && (realNowMs - window._lastAutoArchiveRunTs) < 3000) {
                return;
            }

            const toPaddedHKDate = (ms) => {
                const hk = new Date(ms + 8 * 3600000);
                const y = hk.getUTCFullYear();
                const m = String(hk.getUTCMonth() + 1).padStart(2, '0');
                const d = String(hk.getUTCDate()).padStart(2, '0');
                return `${y}-${m}-${d}`;
            };

            const todayStr = toPaddedHKDate(realNowMs);
            window._isAutoArchiving = true;
            window._needReRunAutoArchive = false;
            window._lastAutoArchiveRunTs = realNowMs;

            try {
                const pendingIds = new Set([
                    ...(window._uploadQueue || []).map(q => String(q.tempId || q.id)),
                    ...getLocal('work_pending_offline_uploads', []).map(q => String(q.tempId || q.id))
                ]);

                const expiredItems = galleryItems.filter(i => window.isRestoreItemExpired(i));
                if (expiredItems.length > 0) {
                    const expiredIds = new Set(expiredItems.map(x => String(x.id)));
                    if (currentUser && db && navigator.onLine) {
                        try {
                            // 每次最多刪除 5 張（<=10 次規則 parent 查詢），避免觸及 Firestore 單批 20 次規則查詢上限
                            for (let i = 0; i < expiredItems.length; i += 5) {
                                const batch = writeBatch(db);
                                expiredItems.slice(i, i + 5).forEach(it => {
                                    const idStr = String(it.id);
                                    batch.delete(doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', idStr));
                                    for (let p = 0; p < Math.max(4, Number(it.chunkCount) || 4); p++) {
                                        batch.delete(doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', idStr, 'chunks', `part_${p}`));
                                    }
                                });
                                await batch.commit();
                            }
                        } catch (e) {
                            console.error('逾 5 日還原清理雲端同步失敗，保留本地記錄稍後重試', e);
                            return;
                        }
                    }
                    galleryItems = galleryItems.filter(x => !expiredIds.has(String(x.id)));
                    expiredItems.forEach(item => {
                        const idStr = String(item.id);
                        const imgVer = window.getGalleryImgVer ? window.getGalleryImgVer(item) : (item.imgVersion || item.createdAt || 0);
                        idbDel(idStr).catch(() => {});
                        idbDel(`${idStr}_v_${imgVer}`).catch(() => {});
                        idbDel(`${idStr}_v_${item.createdAt || 0}`).catch(() => {});
                        idbDel(`${idStr}_v_${item.updatedAt || 0}`).catch(() => {});
                        idbDel(`thumb_${idStr}_v_${imgVer}`).catch(() => {});
                        idbDel(`thumb_${idStr}_v_${item.updatedAt || item.createdAt || 0}`).catch(() => {});
                    });
                    window._lastTrashRenderFingerprint = '';
                    await saveGalleryItemsSafe(galleryItems);
                }

                const getItemCreatedMs = (it) => {
                    if (!it) return 0;
                    if (typeof it.createdAt === 'number' && it.createdAt > 0) return it.createdAt;
                    if (typeof it.createdAt === 'string' && it.createdAt.trim()) {
                        const parsed = Number(it.createdAt) || Date.parse(it.createdAt);
                        if (!isNaN(parsed) && parsed > 0) return parsed;
                    }
                    const idMatch = String(it.id || '').match(/img_(\d{13})/);
                    return idMatch ? Number(idMatch[1]) : 0;
                };

                const yesterdayItems = galleryItems.filter(i => {
                    if (!i || i.isDeleted || i.restored) return false;
                    if (pendingIds.has(String(i.id))) return false;
                    const cMs = getItemCreatedMs(i);
                    if (!cMs) return false;
                    return toPaddedHKDate(cMs) < todayStr;
                });

                const localOnlyArchived = galleryItems.filter(i => i && i.isDeleted === true && i.isManualDeleted === false && !i.restored && i._pendingCloudArchive);

                if (!yesterdayItems.length && !localOnlyArchived.length) {
                    return;
                }

                const cleanupTime = Date.now();
                const toSyncList = [...yesterdayItems, ...localOnlyArchived];

                if (currentUser && db && navigator.onLine) {
                    try {
                        for (let i = 0; i < toSyncList.length; i += 400) {
                            const batch = writeBatch(db);
                            toSyncList.slice(i, i + 400).forEach(it => {
                                const ref = doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', String(it.id));
                                batch.set(ref, {
                                    isDeleted: true,
                                    isManualDeleted: false,
                                    deletedAt: it.deletedAt || cleanupTime,
                                    updatedAt: cleanupTime
                                }, { merge: true });
                            });
                            await batch.commit();
                        }
                        toSyncList.forEach(it => { delete it._pendingCloudArchive; });
                    } catch(e) {
                        console.error("每日自動歸檔雲端同步失敗，稍後重試:", e);
                        return;
                    }
                } else {
                    yesterdayItems.forEach(it => { it._pendingCloudArchive = true; });
                }

                if (yesterdayItems.length > 0) {
                    yesterdayItems.forEach(i => {
                        i.isDeleted = true;
                        i.isManualDeleted = false;
                        i.deletedAt = cleanupTime;
                        i.updatedAt = cleanupTime;
                    });

                    await saveGalleryItemsSafe(galleryItems);

                    window.writeGalleryLog('每日歸檔', `${yesterdayItems.length} 張昨日相片`, '跨日自動刪除', '系統自動', '#64748b');
                    window._lastRenderFingerprint = '';
                    if (!$('galleryPage')?.classList.contains('hidden')) {
                        window.renderGallery();
                    }
                    if ($('galleryTrashModal') && !$('galleryTrashModal').classList.contains('hidden')) {
                        window.renderTrashList();
                    }
                }
            } finally {
                window._isAutoArchiving = false;
                if (window._needReRunAutoArchive) {
                    window._needReRunAutoArchive = false;
                    window._lastAutoArchiveRunTs = 0;
                    setTimeout(() => window.autoCleanupGalleryToTrash(), 200);
                }
            }
        };


const splitImageTo4ChunksAsync = async (file, maxDim = CONFIG.maxDim, quality = CONFIG.quality) => {
            let blobUrl = null;
            let bitmap = null;
            let canvas = null;
            try {
                let imageSource = null;
                if (typeof createImageBitmap === 'function') {
                    try {
                        bitmap = await window._withTimeout(
                            createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file)),
                            20000,
                            '圖片解碼逾時'
                        );
                        imageSource = bitmap;
                    } catch (bmErr) {
                        bitmap = null;
                    }
                }
                if (!imageSource) {
                    imageSource = await window._withTimeout(new Promise((resolve, reject) => {
                        try { blobUrl = URL.createObjectURL(file); } catch (e) { blobUrl = null; }
                        const img = new Image();
                        img.onload = async () => {
                            if (img.decode) { try { await img.decode(); } catch (e) {} }
                            resolve(img);
                        };
                        img.onerror = () => {
                            if (blobUrl) { try { URL.revokeObjectURL(blobUrl); } catch (e) {} blobUrl = null; }
                            const reader = new FileReader();
                            reader.onload = () => {
                                const fallbackImg = new Image();
                                fallbackImg.onload = () => resolve(fallbackImg);
                                fallbackImg.onerror = () => reject(new Error("圖片解碼失敗（可能為不支援格式或記憶體不足）"));
                                fallbackImg.src = reader.result;
                            };
                            reader.onerror = () => reject(new Error("檔案讀取失敗"));
                            reader.readAsDataURL(file);
                        };
                        if (blobUrl) img.src = blobUrl;
                        else {
                            const reader = new FileReader();
                            reader.onload = () => { img.src = reader.result; };
                            reader.onerror = () => reject(new Error("檔案讀取失敗"));
                            reader.readAsDataURL(file);
                        }
                    }), 20000, '圖片讀取逾時（請重拍或改由相簿選取）');
                }

                let w = Number(imageSource.naturalWidth || imageSource.width || 0);
                let h = Number(imageSource.naturalHeight || imageSource.height || 0);
                if (w <= 0 || h <= 0) {
                    throw new Error("圖片尺寸無效（0×0），請重新拍攝或選取");
                }

                if (w > maxDim || h > maxDim) {
                    const scale = maxDim / Math.max(w, h);
                    w = Math.max(1, Math.round(w * scale));
                    h = Math.max(1, Math.round(h * scale));
                }

                canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                if (!ctx) throw new Error("無法建立繪圖畫布（手機記憶體不足）");
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, w, h);
                ctx.drawImage(imageSource, 0, 0, w, h);

                const MAX_CHUNK_BYTES = 850000;
                const encodeChunksWithCap = (qVal) => {
                    const sUrl = canvas.toDataURL('image/jpeg', qVal);
                    if (!_isSafeImageDataUrl(sUrl)) {
                        throw new Error("畫布編碼異常（手機記憶體不足）");
                    }
                    if (sUrl.length <= 680000) {
                        return { chunks: [sUrl], previewUrl: sUrl };
                    }
                    const outChunks = [];
                    const chunkHeight = Math.max(1, Math.floor(h / 4));
                    for (let i = 0; i < 4; i++) {
                        const sub = document.createElement('canvas');
                        const curH = (i === 3) ? Math.max(1, h - chunkHeight * 3) : chunkHeight;
                        sub.width = w;
                        sub.height = curH;
                        const subCtx = sub.getContext('2d');
                        if (!subCtx) throw new Error("建立圖片切片失敗（手機記憶體不足）");
                        subCtx.fillStyle = '#ffffff';
                        subCtx.fillRect(0, 0, w, curH);
                        subCtx.drawImage(canvas, 0, i * chunkHeight, w, curH, 0, 0, w, curH);
                        const partUrl = sub.toDataURL('image/jpeg', qVal);
                        sub.width = 0;
                        sub.height = 0;
                        if (!_isSafeImageDataUrl(partUrl)) {
                            throw new Error("圖片切片編碼失敗（手機記憶體不足）");
                        }
                        outChunks.push(partUrl);
                    }
                    return { chunks: outChunks, previewUrl: sUrl };
                };

                let encoded = null;
                for (const qTry of [quality, 0.5, 0.4, 0.32]) {
                    const qUse = Math.min(quality, qTry);
                    encoded = encodeChunksWithCap(qUse);
                    if (encoded.chunks.every(c => c.length <= MAX_CHUNK_BYTES)) break;
                }
                if (!encoded || !encoded.chunks.length || encoded.chunks.some(c => !_isSafeImageDataUrl(c) || c.length > MAX_CHUNK_BYTES)) {
                    throw new Error("相片壓縮後仍超過雲端單塊上限，請降低解析度後重試");
                }
                const chunks = encoded.chunks;
                const previewUrl = encoded.previewUrl;

                let thumbSrc = '';
                try {
                    const thumbMax = 320;
                    const tScale = Math.min(1, thumbMax / Math.max(w || 1, h || 1));
                    const tCvs = document.createElement('canvas');
                    tCvs.width = Math.max(1, Math.round(w * tScale));
                    tCvs.height = Math.max(1, Math.round(h * tScale));
                    const tCtx = tCvs.getContext('2d');
                    if (tCtx) {
                        tCtx.fillStyle = '#ffffff';
                        tCtx.fillRect(0, 0, tCvs.width, tCvs.height);
                        tCtx.imageSmoothingEnabled = true;
                        tCtx.imageSmoothingQuality = 'high';
                        tCtx.drawImage(canvas, 0, 0, tCvs.width, tCvs.height);
                        for (const tq of [0.68, 0.5, 0.35]) {
                            const cand = tCvs.toDataURL('image/jpeg', tq);
                            if (_isSafeImageDataUrl(cand) && cand.length < 54000) {
                                thumbSrc = cand;
                                break;
                            }
                        }
                    }
                    tCvs.width = 0;
                    tCvs.height = 0;
                } catch (thumbErr) {
                    thumbSrc = '';
                }
                return { chunks, previewSrc: previewUrl, thumbSrc, width: w, height: h };
            } finally {
                if (bitmap && typeof bitmap.close === 'function') { try { bitmap.close(); } catch (e) {} }
                if (canvas) { canvas.width = 0; canvas.height = 0; }
                if (blobUrl) { try { URL.revokeObjectURL(blobUrl); } catch (e) {} }
            }
        };

window._withTimeout = (promise, ms = 10000, label = 'timeout') => {
            let timer;
            return Promise.race([
                promise,
                new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(label)), ms); })
            ]).finally(() => clearTimeout(timer));
        };

        window._safeIdbGet = async (key, ms = 3500) => {
            try { return await window._withTimeout(idbGet(key), ms, 'idb-get-timeout'); }
            catch (e) { return null; }
        };

        window._safeIdbSet = async (key, val, ms = 3500) => {
            try { await window._withTimeout(idbSet(key, val), ms, 'idb-set-timeout'); return true; }
            catch (e) { return false; }
        };

        const merge4ChunksAsync = async (chunks) => {
            if (!chunks?.length) return '';
            if (chunks.length === 1) return chunks[0];
            const imgs = await Promise.all(chunks.map(src => window._withTimeout(new Promise((res, rej) => {
                if (!src) return rej(new Error("空白切片"));
                const im = new Image();
                im.onload = () => res(im);
                im.onerror = () => rej(new Error("切片載入失敗"));
                im.src = src;
            }), 8000, 'chunk-decode-timeout')));

            const totalW = imgs[0].naturalWidth;
            const totalH = imgs.reduce((sum, im) => sum + im.naturalHeight, 0);
            const canvas = document.createElement('canvas');
            try {
                canvas.width = totalW; canvas.height = totalH;
                const ctx = canvas.getContext('2d');
                if (!ctx) return '';
                ctx.imageSmoothingQuality = 'high';

                let curY = 0;
                imgs.forEach(im => {
                    ctx.drawImage(im, 0, curY);
                    curY += im.naturalHeight;
                });
                return canvas.toDataURL('image/jpeg', 0.82);
            } finally {
                canvas.width = 0;
                canvas.height = 0;
            }
        };

        const GALLERY_RING_CIRC = 100.53; // 2 * π * 16
        window._galleryLoadProgressMap = window._galleryLoadProgressMap || new Map();

        window.buildGalleryProgressRingHtml = (itemId) => {
            const pct = window._galleryLoadProgressMap.get(String(itemId)) || 0;
            const offset = (GALLERY_RING_CIRC * (1 - pct / 100)).toFixed(2);
            return `
                <div id="gallery-ring-${itemId}" class="absolute inset-0 z-[5] bg-slate-100/90 flex items-center justify-center pointer-events-none transition-opacity duration-200">
                    <div class="relative w-11 h-11 flex items-center justify-center">
                        <svg class="w-11 h-11 -rotate-90" viewBox="0 0 40 40">
                            <circle cx="20" cy="20" r="16" fill="none" stroke="#cbd5e1" stroke-width="3.5"></circle>
                            <circle data-ring-bar cx="20" cy="20" r="16" fill="none" stroke="#2563eb" stroke-width="3.5" stroke-linecap="round"
                                stroke-dasharray="${GALLERY_RING_CIRC}" stroke-dashoffset="${offset}"
                                style="transition: stroke-dashoffset 0.25s ease-out;"></circle>
                        </svg>
                        <span data-ring-text class="absolute text-[9.5px] font-mono font-black text-blue-700 leading-none">${pct}%</span>
                    </div>
                </div>`;
        };

window.updateGalleryThumbProgress = (itemId, percent, forceReset = false) => {
            const idStr = String(itemId);
            const ring = document.getElementById(`gallery-ring-${idStr}`);
            if (percent < 0) {
                window._galleryLoadProgressMap.delete(idStr);
                if (ring) ring.remove();
                return;
            }
            const pct = Math.max(0, Math.min(100, Math.round(percent)));
            const prev = forceReset ? 0 : (window._galleryLoadProgressMap.get(idStr) || 0);
            const safePct = Math.max(prev, pct);
            window._galleryLoadProgressMap.set(idStr, safePct);

            if (!ring || (ring.dataset.done === '1' && !forceReset)) {
                if (safePct >= 100) window._galleryLoadProgressMap.delete(idStr);
                return;
            }
            if (forceReset) {
                ring.dataset.done = '0';
                ring.dataset.failed = '0';
                ring.className = 'absolute inset-0 z-[5] bg-slate-100/90 flex items-center justify-center pointer-events-none transition-opacity duration-200';
                ring.onclick = null;
                ring.innerHTML = `
                    <div class="relative w-11 h-11 flex items-center justify-center">
                        <svg class="w-11 h-11 -rotate-90" viewBox="0 0 40 40">
                            <circle cx="20" cy="20" r="16" fill="none" stroke="#cbd5e1" stroke-width="3.5"></circle>
                            <circle data-ring-bar cx="20" cy="20" r="16" fill="none" stroke="#2563eb" stroke-width="3.5" stroke-linecap="round"
                                stroke-dasharray="${GALLERY_RING_CIRC}" stroke-dashoffset="${(GALLERY_RING_CIRC * (1 - safePct / 100)).toFixed(2)}"
                                style="transition: stroke-dashoffset 0.25s ease-out;"></circle>
                        </svg>
                        <span data-ring-text class="absolute text-[9.5px] font-mono font-black text-blue-700 leading-none">${safePct}%</span>
                    </div>`;
                return;
            }

            const bar = ring.querySelector('[data-ring-bar]');
            const txt = ring.querySelector('[data-ring-text]');
            if (bar) bar.style.strokeDashoffset = (GALLERY_RING_CIRC * (1 - safePct / 100)).toFixed(2);
            if (txt) txt.textContent = `${safePct}%`;

            if (safePct >= 100) {
                ring.dataset.done = '1';
                window._galleryLoadProgressMap.delete(idStr);
                setTimeout(() => {
                    ring.classList.add('opacity-0');
                    setTimeout(() => ring.remove(), 200);
                }, 100);
            }
        };

        window.markGalleryThumbFailed = (itemId) => {
            const idStr = String(itemId);
            window._galleryLoadProgressMap.delete(idStr);
            const ring = document.getElementById(`gallery-ring-${idStr}`);
            if (!ring || ring.dataset.done === '1') return;
            ring.dataset.failed = '1';
            ring.className = 'absolute inset-0 z-[8] bg-slate-100/95 flex flex-col items-center justify-center gap-1 pointer-events-auto cursor-pointer';
            ring.onclick = (e) => window.retrySingleGalleryThumb(idStr, e);
            ring.innerHTML = `<span class="text-[10px] font-black text-slate-500">載入逾時</span><span class="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-black shadow-2xs">↻ 點擊重試</span>`;
        };

        window.getGalleryImgVer = (item) => Number(item?.imgVersion || item?.createdAt || 0);

        window.retrySingleGalleryThumb = async (itemId, e) => {
            if (e) e.stopPropagation();
            const item = galleryItems.find(x => String(x.id) === String(itemId));
            if (!item) return;
            const verKey = `thumb_${item.id}_v_${window.getGalleryImgVer(item)}`;
            window._inflightThumbMap?.delete(verKey);
            window.updateGalleryThumbProgress(item.id, 5, true);
            try {
                const src = await getLowResThumbUrlAsync(item);
                if (!src) {
                    window.markGalleryThumbFailed(item.id);
                    return;
                }
                const img = document.getElementById(`gallery-img-${item.id}`);
                if (img) {
                    img.src = src;
                    img.dataset.thumbLoaded = '1';
                }
                window.updateGalleryThumbProgress(item.id, 100);
            } catch (err) {
                window.markGalleryThumbFailed(item.id);
            }
        };


window._inflightFullMap = window._inflightFullMap || new Map();
const getFullImageUrlAsync = async (item, onProgress = null) => {
            const id = item.id;
            const verKey = `${id}_v_${window.getGalleryImgVer(item)}`;

            if (memoryImageCache.has(verKey)) {
                onProgress?.(94);
                return memoryImageCache.get(verKey);
            }
            if (window._inflightFullMap.has(verKey)) {
                return window._inflightFullMap.get(verKey);
            }

            const task = (async () => {
                const idbCached = await window._safeIdbGet(verKey);
                if (idbCached) {
                    memoryImageCache.set(verKey, idbCached);
                    onProgress?.(94);
                    return idbCached;
                }
                if (!item.imgVersion) {
                    const baseMem = memoryImageCache.get(String(id));
                    if (baseMem) {
                        memoryImageCache.set(verKey, baseMem);
                        onProgress?.(94);
                        return baseMem;
                    }
                    const baseIdb = await window._safeIdbGet(String(id));
                    if (baseIdb) {
                        memoryImageCache.set(verKey, baseIdb);
                        onProgress?.(94);
                        return baseIdb;
                    }
                }

                if (!currentUser && navigator.onLine) {
                    onProgress?.(4);
                    await window.waitForAuthReady(8000);
                }

                const isQuotaOrPermErr = (e) => {
                    const code = String(e?.code || '');
                    const msg = String(e?.message || e || '');
                    return code === 'resource-exhausted'
                        || code === 'permission-denied'
                        || /resource[-_]?exhausted|quota|429|permission[-_]?denied/i.test(msg);
                };

                if (currentUser && db && (!window._galleryQuotaBlockedUntil || Date.now() >= window._galleryQuotaBlockedUntil)) {
                    const totalChunks = Math.max(1, Number(item.chunkCount) || 4);
                    for (let attempt = 0; attempt < 2; attempt++) {
                        try {
                            let loadedCount = 0;
                            onProgress?.(8);

                            const chunkResults = await Promise.all(
                                Array.from({ length: totalChunks }, (_, idx) =>
                                    window._withTimeout(
                                        getDoc(doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', String(id), 'chunks', `part_${idx}`)),
                                        10000,
                                        `chunk-${idx}-timeout`
                                    ).then(dSnap => {
                                        loadedCount++;
                                        onProgress?.(8 + Math.round((loadedCount / totalChunks) * 76));
                                        return dSnap.exists() ? dSnap.data() : null;
                                    })
                                )
                            );

                            let chunkList = chunkResults.filter(c => c && _isSafeImageDataUrl(c.data));
                            if (chunkList.length < totalChunks) {
                                const snap = await window._withTimeout(
                                    getDocs(collection(db, 'artifacts', appId, 'public', 'data', 'gallery_items', String(id), 'chunks')),
                                    10000,
                                    'chunks-col-timeout'
                                );
                                const colChunks = [];
                                snap.forEach(d => {
                                    const cd = d.data();
                                    if (cd && _isSafeImageDataUrl(cd.data) && Number(cd.index) < totalChunks) colChunks.push(cd);
                                });
                                if (colChunks.length > chunkList.length) chunkList = colChunks;
                                onProgress?.(84);
                            }
                            chunkList.sort((a, b) => a.index - b.index);

                            // 嚴格確認已收齊全部預期切片才合併與快取，避免拼出半截圖永久寫死在 IDB
                            if (chunkList.length >= totalChunks) {
                                const mergedUrl = await merge4ChunksAsync(chunkList.slice(0, totalChunks).map(c => c.data));
                                if (mergedUrl) {
                                    onProgress?.(94);
                                    memoryImageCache.set(verKey, mergedUrl);
                                    window._safeIdbSet(verKey, mergedUrl);
                                    return mergedUrl;
                                }
                            }
                        } catch (e) {
                            console.warn(`讀取雲端切片第 ${attempt + 1} 次失敗 (${id}):`, e?.message || e);
                            if (isQuotaOrPermErr(e)) {
                                if (/resource[-_]?exhausted|quota|429/i.test(String(e?.code || '') + ' ' + String(e?.message || e || ''))) {
                                    window._galleryQuotaBlockedUntil = Date.now() + 60000;
                                }
                                break;
                            }
                            if (attempt === 0 && navigator.onLine) {
                                await new Promise(r => setTimeout(r, 600));
                            }
                        }
                    }
                }

                // 若相片已有旋轉/新版 imgVersion，不退回舊版無版本號快取，避免毒害新版縮圖
                if (!item.imgVersion) {
                    const fallbackIdb = memoryImageCache.get(String(id)) || await window._safeIdbGet(String(id));
                    if (fallbackIdb) {
                        onProgress?.(94);
                        return fallbackIdb;
                    }
                }
                return item.src || '';
            })().finally(() => {
                window._inflightFullMap.delete(verKey);
            });

            window._inflightFullMap.set(verKey, task);
            return task;
        };

        let thumbImageCache = new Map();
        const _origThumbSet = thumbImageCache.set.bind(thumbImageCache);
        thumbImageCache.set = (key, val) => {
            if (thumbImageCache.size >= 160 && !thumbImageCache.has(key)) {
                thumbImageCache.delete(thumbImageCache.keys().next().value);
            }
            return _origThumbSet(key, val);
        };

        const _origCacheSet = memoryImageCache.set.bind(memoryImageCache);
        memoryImageCache.set = (key, val) => {
            if (memoryImageCache.size >= 80 && !memoryImageCache.has(key)) {
                const oldestKey = memoryImageCache.keys().next().value;
                memoryImageCache.delete(oldestKey);
            }
            return _origCacheSet(key, val);
        };

        window._inflightThumbMap = window._inflightThumbMap || new Map();
const getLowResThumbUrlAsync = window.getLowResThumbUrlAsync = async (item) => {
            const id = item.id;
            const verKey = `thumb_${id}_v_${window.getGalleryImgVer(item)}`;

            if (thumbImageCache.has(verKey)) return thumbImageCache.get(verKey);
            if (item.thumb && typeof item.thumb === 'string' && item.thumb.startsWith('data:image/')) {
                thumbImageCache.set(verKey, item.thumb);
                window.updateGalleryThumbProgress(id, 100);
                return item.thumb;
            }
            if (window._inflightThumbMap.has(verKey)) return window._inflightThumbMap.get(verKey);

            const task = (async () => {
                const idbThumb = await window._safeIdbGet(verKey);
                if (idbThumb) {
                    thumbImageCache.set(verKey, idbThumb);
                    window.updateGalleryThumbProgress(id, 100);
                    return idbThumb;
                }

                const fullSrc = await getFullImageUrlAsync(item, (pct) => {
                    window.updateGalleryThumbProgress(id, pct);
                });
                if (!fullSrc) {
                    window.markGalleryThumbFailed(id);
                    return '';
                }

                return new Promise((resolve) => {
                    let settled = false;
                    const finish = (url) => {
                        if (settled) return;
                        settled = true;
                        clearTimeout(decodeTimer);
                        window.updateGalleryThumbProgress(id, 100);
                        resolve(url);
                    };
                    const decodeTimer = setTimeout(() => finish(fullSrc), 8000);

                    const img = new Image();
                    img.onload = () => {
                        try {
                            const maxDim = 360;
                            let { width: w, height: h } = img;
                            const scale = maxDim / Math.max(w || 1, h || 1);
                            w = Math.max(1, Math.round(w * scale));
                            h = Math.max(1, Math.round(h * scale));

                            const cvs = document.createElement('canvas');
                            try {
                                cvs.width = w;
                                cvs.height = h;
                                const ctx = cvs.getContext('2d');
                                if (!ctx) return finish(fullSrc);
                                ctx.imageSmoothingEnabled = true;
                                ctx.imageSmoothingQuality = 'high';
                                ctx.drawImage(img, 0, 0, w, h);

                                const lowResUrl = cvs.toDataURL('image/jpeg', 0.75);
                                thumbImageCache.set(verKey, lowResUrl);
                                window._safeIdbSet(verKey, lowResUrl);
                                finish(lowResUrl);
                            } finally {
                                cvs.width = 0;
                                cvs.height = 0;
                            }
                        } catch (e) {
                            finish(fullSrc);
                        }
                    };
                    img.onerror = () => finish(fullSrc);
                    img.src = fullSrc;
                });
            })().finally(() => {
                window._inflightThumbMap.delete(verKey);
            });

            window._inflightThumbMap.set(verKey, task);
            return task;
        };

        window._currentViewerImageId = null;
        window._viewerLoadingHdForId = null;
        window.openPendingFullscreen = (tempId) => {
            const it = (window.pendingUploadImages || []).find(x => x.tempId === tempId);
            if (it && it.src) window.openFullscreenImg(it.src, null, false);
        };
        window.openFullscreenImg = (src, itemId = null, isPreview = false) => { 
            window._currentViewerImageId = itemId;
            window._viewerLoadingHdForId = (isPreview && itemId) ? String(itemId) : null;
            const imgEl = $('imageViewerImg');
            if (imgEl) imgEl.src = src; 
            $('imageViewer')?.classList.replace('hidden', 'flex'); 
            const item = itemId ? (galleryItems || []).find(x => String(x.id) === String(itemId)) : null;
            const metaEl = $('imageViewerMeta');
            if (metaEl) {
                if (item) {
                    const normCat = item.category === '收工' ? '提早收工' : (item.category || '未分類');
                    metaEl.textContent = `[${normCat}] ${item.title || '無標題'} · ${item.time || '12:00'}`;
                    metaEl.classList.remove('hidden');
                } else {
                    metaEl.classList.add('hidden');
                }
            }
            const showActions = !!(itemId && item);
            document.querySelectorAll('#imageViewer button[onclick*="rotateFullscreenImg"], #imageViewer [data-viewer-gallery-action="1"]').forEach(b => { b.style.display = showActions ? '' : 'none'; });
            try { lucide.createIcons({ root: $('imageViewer') }); } catch (err) {}
        };

        window.editCurrentFullscreenImg = (e) => {
            if (e) e.stopPropagation();
            if (!_requireGalleryAccess()) return;
            const id = window._currentViewerImageId;
            if (!id) return;
            window.closeFullscreenImg();
            window.openEditGalleryModal(id);
        };

        window.deleteCurrentFullscreenImg = (e) => {
            if (e) e.stopPropagation();
            if (!_requireGalleryAccess()) return;
            const id = window._currentViewerImageId;
            if (!id) return;
            const item = (galleryItems || []).find(x => String(x.id) === String(id));
            if (item && _isGalleryItemHistorical(item) && !window.isAdminUnlocked?.()) {
                return window.showToast?.('🔒 過往日期已歸檔照片僅限管理員刪除', true);
            }
            const label = item ? `「${item.title || '無標題'}」（${item.time || '12:00'}）` : '這張相片';
            window.showConfirm('刪除這張相片', `確定要將 ${label} 移至還原清單嗎？`, async () => {
                window.closeFullscreenImg();
                await window.deleteGalleryItem(id);
            });
        };

        window.closeFullscreenImg = () => {
            window._currentViewerImageId = null;
            window._viewerLoadingHdForId = null;
            $('imageViewer')?.classList.replace('flex', 'hidden');
            const imgEl = $('imageViewerImg');
            if (imgEl) imgEl.removeAttribute('src');
        };

        window.handleImageDragStart = (e, title, src) => {
            if (e.dataTransfer) {
                e.dataTransfer.setData('text/plain', title || '');
            }
        };

        window.ensurePersistentCameraInput = () => {
            let inp = document.getElementById('persistentGalleryCameraInput');
            if (!inp) {
                inp = document.createElement('input');
                inp.id = 'persistentGalleryCameraInput';
                inp.type = 'file';
                inp.accept = 'image/*';
                inp.setAttribute('capture', 'environment');
                inp.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;';
                inp.addEventListener('change', function () {
                    window.handleGalleryUpload(this);
                });
                document.body.appendChild(inp);
            }
            return inp;
        };
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => window.ensurePersistentCameraInput(), { once: true });
        } else {
            window.ensurePersistentCameraInput();
        }

        window.preparePersistentCameraInput = () => {
            const inp = window.ensurePersistentCameraInput();
            try { inp.value = ''; } catch (e) {}
        };

        window.handleGalleryUpload = async (input) => {
            if (!_requireGalleryAccess()) {
                try { if (input) input.value = ''; } catch (e) {}
                return;
            }
            const files = Array.from(input?.files || []);
            if (!files.length) return;
            try {
                await window.processImageFilesUpload(files);
            } finally {
                try { input.value = ''; } catch (e) {}
            }
        };

window._isProcessingFiles = false;
        window.processImageFilesUpload = async (files) => {
            if (!_requireGalleryAccess()) return;
            if (window._isProcessingFiles) {
                return window.showToast("⏳ 正在處理上一張相片，請稍候...", true);
            }
            window._isProcessingFiles = true;
            try {
                const rawFiles = Array.from(files || []);
                const validFiles = rawFiles.filter(f => {
                    if (!f) return false;
                    if (f.type && f.type.startsWith('image/')) return true;
                    return !f.type || f.type === 'application/octet-stream' || /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(f.name || '');
                });

                if (!validFiles.length) return window.showToast("請選擇或拍攝有效圖片檔案", true);

                window.pendingUploadImages = window.pendingUploadImages || [];
                const { time } = getNowInputStrs();
                const defaultCat = '';
                const initialCount = window.pendingUploadImages.length;

                window.setUploadProgress(10, `正在讀取相片 (0/${validFiles.length})...`);

                let addedCount = 0;
                let doneCount = 0;
                const failReasons = [];
                const processedSlots = new Array(validFiles.length);
                const baseNow = window.getServerAlignedNowMs ? window.getServerAlignedNowMs() : Date.now();
                let nextIdx = 0;
                const PREP_CONCURRENCY = Math.min(2, validFiles.length);

                const prepWorker = async () => {
                    while (nextIdx < validFiles.length) {
                        const i = nextIdx++;
                        try {
                            const { chunks, previewSrc, thumbSrc } = await splitImageTo4ChunksAsync(validFiles[i]);
                            const randSuffix = (Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).slice(0, 8);
                            const tempId = `img_${baseNow + i}_${initialCount + i}_${randSuffix}`;
                            processedSlots[i] = {
                                tempId, chunks, src: previewSrc, thumb: thumbSrc || '',
                                prefix: "", code: "", markStatus: "", title: "", time, category: defaultCat,
                                createdAt: baseNow + i
                            };
                            addedCount++;
                        } catch (e) {
                            console.error("圖片讀取處理失敗:", e);
                            failReasons.push(e?.message || '解碼失敗');
                        }
                        doneCount++;
                        const percent = Math.round((doneCount / validFiles.length) * 100);
                        window.setUploadProgress(percent, `處理相片中：${doneCount} / ${validFiles.length} (${percent}%)`);
                    }
                };
                await Promise.all(Array.from({ length: PREP_CONCURRENCY }, () => prepWorker()));
                processedSlots.forEach(slot => { if (slot) window.pendingUploadImages.push(slot); });

                window.setUploadProgress(-1, "");

                if (window.pendingUploadImages.length > 0) {
                    const modal = $('uploadBatchModal');
                    const isAlreadyOpen = modal && !modal.classList.contains('hidden');

                    if (isAlreadyOpen) {
                        if (window.pendingUploadImages.length > 1 && !window.isBatchMergedView) {
                            const first = window.pendingUploadImages[0];
                            if (first && !window.mergedBatchForm.prefix && !window.mergedBatchForm.code && !window.mergedBatchForm.category) {
                                window.mergedBatchForm.prefix = first.prefix || '';
                                window.mergedBatchForm.code = first.code || '';
                                window.mergedBatchForm.category = first.category || '';
                                window.mergedBatchForm.time = first.time || window.mergedBatchForm.time;
                                window._batchCategoryLocked = !!first._categoryLocked;
                                if (window.keypadStore[first.tempId] !== undefined) {
                                    window.keypadStore['merged'] = window.keypadStore[first.tempId];
                                }
                            }
                            window.isBatchMergedView = true;
                        }
                        window.renderUploadBatchList();
                        window.showToast(
                            failReasons.length
                                ? `⚠️ 成功讀取 ${addedCount} 張，${failReasons.length} 張失敗（${failReasons[0]}）`
                                : `➕ 已追加 ${addedCount} 張圖片！目前共 ${window.pendingUploadImages.length} 張`,
                            failReasons.length > 0
                        );
                    } else {
                        window.openUploadBatchModal();
                        if (failReasons.length) {
                            window.showToast(`⚠️ 有 ${failReasons.length} 張圖片讀取失敗：${failReasons[0]}`, true);
                        }
                    }
                } else {
                    window.showToast(`⚠️ 無法讀取圖片：${failReasons[0] || '請改用相簿選擇或重拍'}`, true);
                }
            } finally {
                window._isProcessingFiles = false;
            }
        };

        window.setupGalleryDragAndDrop = () => {
            if (window._globalDragInitialized) return;
            window._globalDragInitialized = true;

            let dragCounter = 0;

            const isDropAllowed = () => {
                const page = $('galleryPage');
                const modal = $('uploadBatchModal');
                const isGalleryActive = page && !page.classList.contains('hidden');
                const isModalOpen = modal && !modal.classList.contains('hidden');
                return isGalleryActive || isModalOpen;
            };

            window.addEventListener('dragover', (e) => e.preventDefault(), false);
            window.addEventListener('drop', (e) => e.preventDefault(), false);

            window.addEventListener('dragenter', (e) => {
                e.preventDefault();
                if (!isDropAllowed()) return;

                dragCounter++;
                const overlay = $('galleryDragOverlay');
                if (overlay && e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
                    overlay.classList.remove('hidden');
                    overlay.classList.add('flex');
                    try { lucide.createIcons({ root: overlay }); } catch (err) {}
                }
            });

            window.addEventListener('dragover', (e) => {
                e.preventDefault();
                if (!isDropAllowed()) return;
                if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
            });

            window.addEventListener('dragleave', (e) => {
                e.preventDefault();
                if (!isDropAllowed()) return;

                dragCounter--;
                if (dragCounter <= 0) {
                    dragCounter = 0;
                    const overlay = $('galleryDragOverlay');
                    if (overlay) {
                        overlay.classList.add('hidden');
                        overlay.classList.remove('flex');
                    }
                }
            });

            window.addEventListener('drop', async (e) => {
                e.preventDefault();
                if (!isDropAllowed()) return;

                dragCounter = 0;
                const overlay = $('galleryDragOverlay');
                if (overlay) {
                    overlay.classList.add('hidden');
                    overlay.classList.remove('flex');
                }

                const files = e.dataTransfer?.files;
                if (files && files.length > 0) {
                    await window.processImageFilesUpload(files);
                }
            });
        };
        window.setupGalleryDragAndDrop();

window._isRotatingFullscreen = false;
        window.rotateFullscreenImg = async (angleDeg, e) => {
            if (e) e.stopPropagation();
            if (!_requireGalleryAccess()) return;
            const targetItem = window._currentViewerImageId
                ? (galleryItems || []).find(x => String(x.id) === String(window._currentViewerImageId))
                : null;
            if (targetItem && _isGalleryItemHistorical(targetItem) && !window.isAdminUnlocked?.()) {
                return window.showToast?.('🔒 過往日期已歸檔照片僅限管理員修改', true);
            }
            if (window._isRotatingFullscreen) return;
            const imgEl = $('imageViewerImg');
            if (!imgEl || !imgEl.src) return;
            window._isRotatingFullscreen = true;

            try {
                let sourceToRotate = imgEl.src;
                if (window._currentViewerImageId && window._viewerLoadingHdForId === String(window._currentViewerImageId)) {
                    const hdTarget = galleryItems.find(x => String(x.id) === String(window._currentViewerImageId));
                    if (hdTarget) {
                        const hdUrl = await getFullImageUrlAsync(hdTarget);
                        if (hdUrl) {
                            sourceToRotate = hdUrl;
                            window._viewerLoadingHdForId = null;
                        } else {
                            window.showToast('⚠️ 高清原圖尚未載入完成，請稍候再旋轉以免覆蓋畫質', true);
                            return;
                        }
                    }
                }
                const rotatedDataUrl = await new Promise((resolve, reject) => {
                    const img = new Image();
                    img.onload = () => {
                        const cvs = document.createElement('canvas');
                        const isSwap = Math.abs(angleDeg) === 90 || Math.abs(angleDeg) === 270;
                        cvs.width = isSwap ? (img.naturalHeight || img.height) : (img.naturalWidth || img.width);
                        cvs.height = isSwap ? (img.naturalWidth || img.width) : (img.naturalHeight || img.height);

                        const ctx = cvs.getContext('2d');
                        ctx.imageSmoothingEnabled = true;
                        ctx.imageSmoothingQuality = 'high';
                        ctx.translate(cvs.width / 2, cvs.height / 2);
                        ctx.rotate((angleDeg * Math.PI) / 180);
                        ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
                        const out = cvs.toDataURL('image/jpeg', 0.92);
                        cvs.width = 0;
                        cvs.height = 0;
                        resolve(out);
                    };
                    img.onerror = reject;
                    img.src = sourceToRotate;
                });

                imgEl.src = rotatedDataUrl;

                const itemId = window._currentViewerImageId;
                if (!itemId) {
                    window.showToast("⚠️ 找不到圖片編號，無法儲存旋轉方向", true);
                    return;
                }

const newTimestamp = Date.now();
                const targetItem = galleryItems.find(x => String(x.id) === String(itemId));
                if (targetItem) {
                    targetItem.imgVersion = newTimestamp;
                    targetItem.updatedAt = newTimestamp;
                }

                const verKey = `${itemId}_v_${newTimestamp}`;
                const thumbVerKey = `thumb_${itemId}_v_${newTimestamp}`;

                memoryImageCache.set(verKey, rotatedDataUrl);
                await idbSet(verKey, rotatedDataUrl);

                const newThumb = await getLowResThumbUrlAsync({ id: itemId, imgVersion: newTimestamp, updatedAt: newTimestamp });
                thumbImageCache.set(thumbVerKey, newThumb);
                await idbSet(thumbVerKey, newThumb);
                if (targetItem && newThumb && newThumb.length < 55000) {
                    targetItem.thumb = newThumb;
                }

                await saveGalleryItemsSafe(galleryItems);

                const cardImg = document.getElementById(`gallery-img-${itemId}`);
                if (cardImg && newThumb) {
                    cardImg.src = newThumb;
                    cardImg.dataset.thumbLoaded = '1';
                    window._lastRenderFingerprint = window._computeGalleryFingerprint ? window._computeGalleryFingerprint() : '';
                } else {
                    window._lastRenderFingerprint = '';
                    window.renderGallery();
                }

                if (navigator.onLine && currentUser && db && !_isItemInUploadQueue(itemId)) {
                    try {
                        const prevChunkCount = Math.max(1, Number(targetItem?.chunkCount) || 1);
                        const blob = dataURLToBlob(rotatedDataUrl);
                        const { chunks, thumbSrc } = await splitImageTo4ChunksAsync(blob);
                        const finalThumb = (_isSafeImageDataUrl(thumbSrc) && thumbSrc.length < 55000)
                            ? thumbSrc
                            : ((_isSafeImageDataUrl(newThumb) && newThumb.length < 55000) ? newThumb : '');
                        if (targetItem && finalThumb) targetItem.thumb = finalThumb;
                        const batch = writeBatch(db);

                        chunks.forEach((chunkStr, idx) => {
                            const chunkRef = doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', String(itemId), 'chunks', `part_${idx}`);
                            batch.set(chunkRef, { index: idx, data: chunkStr });
                        });
                        // 若切塊從 4 塊縮小為 1 塊，一併清除孤兒 part_1..part_N 避免拼接異常
                        for (let p = chunks.length; p < prevChunkCount; p++) {
                            batch.delete(doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', String(itemId), 'chunks', `part_${p}`));
                        }

                        const mainRef = doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', String(itemId));
                        const mainPatch = { id: String(itemId), imgVersion: newTimestamp, updatedAt: newTimestamp, chunkCount: chunks.length };
                        if (finalThumb) mainPatch.thumb = finalThumb;
                        if (targetItem) targetItem.chunkCount = chunks.length;
                        batch.set(mainRef, mainPatch, { merge: true });

                        let rotTimer;
                        try {
                            await Promise.race([
                                batch.commit(),
                                new Promise((_, rej) => { rotTimer = setTimeout(() => rej(new Error('rotate-timeout-15s')), 15000); })
                            ]);
                        } finally {
                            clearTimeout(rotTimer);
                        }

                        const photoName = targetItem?.title ? `[${targetItem.title}]` : `[未命名照片_${itemId}]`;
                        window.writeGalleryLog('旋轉圖片', photoName, `旋轉 ${angleDeg > 0 ? '+90°' : '-90°'}`);
                        window.showToast("✅ 圖片旋轉已成功保存並同步至所有設備！");
                    } catch (cloudErr) {
                        console.error("雲端切片旋轉同步失敗，排入圖庫離線佇列:", cloudErr);
                        await idbSet(`${itemId}_v_${newTimestamp}`, rotatedDataUrl);
                        if (targetItem) {
                            window.enqueueGalleryUploads([{
                                ...targetItem,
                                tempId: itemId,
                                src: rotatedDataUrl,
                                chunks: null,
                                thumb: (_isSafeImageDataUrl(newThumb) && newThumb.length < 55000) ? newThumb : '',
                                imgVersion: newTimestamp,
                                updatedAt: newTimestamp,
                                _isRotationUpdate: true
                            }]);
                            window.resumeBatchUploadQueue();
                        }
                        window.showToast("⚠️ 本機已旋轉，正在背景自動同步至雲端...", true);
                    }
                } else {
                    await idbSet(`${itemId}_v_${newTimestamp}`, rotatedDataUrl);
                    if (targetItem) {
                        window.enqueueGalleryUploads([{
                            ...targetItem,
                            tempId: itemId,
                            src: rotatedDataUrl,
                            chunks: null,
                            thumb: (_isSafeImageDataUrl(newThumb) && newThumb.length < 55000) ? newThumb : '',
                            imgVersion: newTimestamp,
                            updatedAt: newTimestamp,
                            _isRotationUpdate: true
                        }]);
                        if (navigator.onLine && currentUser && db) window.resumeBatchUploadQueue();
                    }
                    window.showToast(navigator.onLine ? "⏳ 圖片已旋轉，正隨佇列同步至雲端..." : "✅ 圖片已在本機旋轉儲存（離線待同步）！");
                }

} catch (err) {
                console.error("旋轉錯誤:", err);
                window.showToast("旋轉圖片失敗", true);
            } finally {
                window._isRotatingFullscreen = false;
            }
        };


window.viewHdImage = async (id, e) => {
            if (e) e.stopPropagation();
            const item = galleryItems.find(x => x.id === id);
            if (!item) return;

            const verKey = `${item.id}_v_${window.getGalleryImgVer(item)}`;
            const cachedFull = memoryImageCache.get(verKey) || (!item.imgVersion ? memoryImageCache.get(String(item.id)) : null);
            if (cachedFull) {
                window.openFullscreenImg(cachedFull, item.id);
                return;
            }

            const thumbVerKey = `thumb_${item.id}_v_${window.getGalleryImgVer(item)}`;
            const quickPreview = thumbImageCache.get(thumbVerKey)
                || (item.thumb && item.thumb.startsWith('data:image/') ? item.thumb : '')
                || (document.getElementById(`gallery-img-${item.id}`)?.dataset?.thumbLoaded === '1' ? document.getElementById(`gallery-img-${item.id}`).src : '');

            if (quickPreview) {
                window.openFullscreenImg(quickPreview, item.id, true);
            }

            const fullSrc = await getFullImageUrlAsync(item);
            if (fullSrc) {
                if (quickPreview) {
                    const viewerModal = $('imageViewer');
                    const viewerImg = $('imageViewerImg');
                    if (viewerModal && !viewerModal.classList.contains('hidden') && String(window._currentViewerImageId) === String(item.id) && window._viewerLoadingHdForId === String(item.id) && !window._isRotatingFullscreen && viewerImg) {
                        viewerImg.src = fullSrc;
                        window._viewerLoadingHdForId = null;
                    }
                } else {
                    window.openFullscreenImg(fullSrc, item.id, false);
                }
                const cardImg = document.getElementById(`gallery-img-${item.id}`);
                if (cardImg && cardImg.dataset.thumbLoaded !== '1') {
                    getLowResThumbUrlAsync(item).then(thumb => {
                        if (thumb && cardImg) {
                            cardImg.src = thumb;
                            cardImg.dataset.thumbLoaded = '1';
                            window.updateGalleryThumbProgress(item.id, 100);
                        }
                    }).catch(() => {});
                }
            } else if (!quickPreview) {
                window.showToast("無法載入原圖", true);
            }
        };

        window.queueGalleryMetadataPatch = (id, patch) => {
            const queue = getLocal('work_pending_gallery_patches', {});
            const serializable = { ...(queue[String(id)] || {}), ...patch, queuedAt: Date.now() };
            queue[String(id)] = serializable;
            safeSetLocal('work_pending_gallery_patches', queue);
        };
        window.flushGalleryMetadataPatches = async () => {
            if (!navigator.onLine || !currentUser || !db || window._flushingGalleryPatches) return;
            window._flushingGalleryPatches = true;
            try {
                const snapshotIds = Object.keys(getLocal('work_pending_gallery_patches', {}) || {});
                for (const id of snapshotIds) {
                    if (!navigator.onLine) break;
                    // 若該張相片尚未完成首次上傳，等上傳佇列送完後再刷補丁，避免造出無 id／無分塊的幽靈殼文件
                    if (_isItemInUploadQueue(id)) continue;
                    const liveQueue = getLocal('work_pending_gallery_patches', {}) || {};
                    const queuedPatch = liveQueue[id];
                    if (!queuedPatch) continue;
                    // 若遠端已有更新版本的狀態（例如同事已還原），不再用過期離線補丁倒蓋回去
                    const remoteMeta = window._galleryRemoteMetaMap?.get(String(id));
                    if (remoteMeta && (Number(remoteMeta.updatedAt) || 0) > (Number(queuedPatch.updatedAt) || 0)) {
                        const latestQ = getLocal('work_pending_gallery_patches', {}) || {};
                        delete latestQ[id];
                        safeSetLocal('work_pending_gallery_patches', latestQ);
                        continue;
                    }
                    try {
                        const payload = { ...queuedPatch, id: String(id) };
                        delete payload.queuedAt;
                        if (payload.title !== undefined) payload.title = _utf8Slice(payload.title, 200);
                        if (payload.category !== undefined) payload.category = _utf8Slice(payload.category, 60);
                        if (payload.time !== undefined) payload.time = _utf8Slice(payload.time, 20);
                        const deleteFields = Array.isArray(payload.__deleteFields) ? payload.__deleteFields : [];
                        delete payload.__deleteFields;
                        deleteFields.forEach(key => { payload[key] = deleteField(); });
                        await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', id), payload, { merge: true });
                        const latestQ = getLocal('work_pending_gallery_patches', {}) || {};
                        if (latestQ[id] && latestQ[id].queuedAt === queuedPatch.queuedAt) {
                            delete latestQ[id];
                            safeSetLocal('work_pending_gallery_patches', latestQ);
                        }
                    } catch (e) {
                        console.error('圖庫 metadata 補傳失敗（略過此筆繼續補傳其餘項目）：', id, e);
                        if (e?.code === 'permission-denied' || e?.code === 'invalid-argument') {
                            const latestQ = getLocal('work_pending_gallery_patches', {}) || {};
                            delete latestQ[id];
                            safeSetLocal('work_pending_gallery_patches', latestQ);
                        } else if (e?.code === 'resource-exhausted' || e?.code === 'unauthenticated') {
                            break;
                        }
                    }
                }
            } finally {
                window._flushingGalleryPatches = false;
            }
        };

        window.deleteGalleryItem = async (id, e) => {
            if (e) e.stopPropagation();
            if (!_requireGalleryAccess()) return;
            $('galleryItemEditModal')?.remove();

            const item = galleryItems.find(i => i.id === id);
            if (!item) return;
            if (_isGalleryItemHistorical(item) && !window.isAdminUnlocked?.()) {
                return window.showToast?.('🔒 過往日期已歸檔照片僅限管理員刪除', true);
            }

            const wasNeverUploaded = _isItemInUploadQueue(id) && !window._galleryConfirmedRemoteIds?.has(String(id));
            window.removeIdsFromUploadQueue([id]);
            item.isDeleted = true;
            item.isManualDeleted = true;
            item.deletedAt = window.getServerAlignedNowMs ? window.getServerAlignedNowMs() : Date.now();
            item.updatedAt = item.deletedAt;
            const deletePatch = {
                id: String(id),
                isDeleted: true,
                isManualDeleted: true,
                deletedAt: item.deletedAt,
                updatedAt: item.updatedAt
            };
            await saveGalleryItemsSafe(galleryItems);

            // 若相片從未傳上雲端，直接取消佇列即可，切勿在雲端建立無分塊的幽靈殼文件
            if (!wasNeverUploaded && navigator.onLine && currentUser && db) {
                let delTimer;
                try {
                    await Promise.race([
                        setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', id), deletePatch, { merge: true }),
                        new Promise((_, rej) => { delTimer = setTimeout(() => rej(new Error('delete-timeout-8s')), 8000); })
                    ]);
                } catch (err) {
                    window.queueGalleryMetadataPatch(id, deletePatch);
                    window.reportCloudError('垃圾桶雲端同步失敗，已排隊補傳', err);
                } finally {
                    clearTimeout(delTimer);
                }
            } else if (!wasNeverUploaded) {
                window.queueGalleryMetadataPatch(id, deletePatch);
            }

const photoName = item.title ? `[${item.title}]` : `[未命名照片_${item.id}]`;
window.writeGalleryLog('移至垃圾桶', photoName, `分類: ${item.category || '未分類'} · 時間: ${item.time || '12:00'}`);

            const gridEl = $('galleryGrid');
            const safeIdSel = (window.CSS && CSS.escape) ? CSS.escape(String(id)) : String(id).replace(/"/g, '\\"');
            const standaloneCard = (currentGalleryCategory !== '清潔')
                ? gridEl?.querySelector(`.gallery-item-card:not(.gallery-stack-card)[data-ids="${safeIdSel}"]`)
                : null;
            if (standaloneCard) {
                standaloneCard.remove();
                window.selectedGalleryIds.delete(id);
                window._lastRenderFingerprint = window._computeGalleryFingerprint ? window._computeGalleryFingerprint() : '';
                window.updateGallerySelectionUI?.();
            } else {
                window._lastRenderFingerprint = '';
                await window.renderGallery();
            }
            window.renderDashboard?.();
            window.refreshGalleryStackManageModalIfOpen?.();
            if (window.isAdminUnlocked?.() || window.getEffectiveTabVisibilityForCurrentUser?.()?.patrol === true) {
                await window.autoSyncClosedStallsToPatrol(true); // 🌟 照片被取消/刪除，立即撤銷剔檔中的 0
            }
            window.showToast("🗑️ 圖片已移至垃圾桶");
        };

window.deleteSelectedGalleryItems = () => {
    if (!_requireGalleryAccess()) return;
    const count = window.selectedGalleryIds.size;
    if (!count) return window.showToast("尚未選取任何圖片", true);
    const selectedItems = (galleryItems || []).filter(i => window.selectedGalleryIds.has(i.id));
    if (selectedItems.some(i => _isGalleryItemHistorical(i)) && !window.isAdminUnlocked?.()) {
        return window.showToast?.('🔒 所選項目包含過往日期已歸檔照片，僅限管理員刪除', true);
    }

    window.showConfirm("移至還原清單", `確定要將已選取的 ${count} 張圖片移入還原清單嗎？`, async () => {
        const now = window.getServerAlignedNowMs ? window.getServerAlignedNowMs() : Date.now();
        const idsToDelete = Array.from(window.selectedGalleryIds).map(String);
        const cloudIdsToDelete = idsToDelete.filter(id => !(_isItemInUploadQueue(id) && !window._galleryConfirmedRemoteIds?.has(id)));

        window.removeIdsFromUploadQueue(idsToDelete);
        galleryItems.forEach(i => {
            if (idsToDelete.includes(String(i.id))) {
                i.isDeleted = true;
                i.isManualDeleted = true;
                i.deletedAt = now;
                i.updatedAt = now;
            }
        });
        await saveGalleryItemsSafe(galleryItems);

const batchDeletePatch = {
            isDeleted: true,
            isManualDeleted: true,
            deletedAt: now,
            updatedAt: now
        };
        if (cloudIdsToDelete.length > 0 && navigator.onLine && currentUser && db) {
            try {
                for (let i = 0; i < cloudIdsToDelete.length; i += 400) {
                    const chunk = cloudIdsToDelete.slice(i, i + 400);
                    const batch = writeBatch(db);
                    chunk.forEach(id => {
                        const ref = doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', id);
                        batch.set(ref, { id, ...batchDeletePatch }, { merge: true });
                    });
                    await window._withTimeout(batch.commit(), 12000, 'batch-delete-timeout');
                }
            } catch (err) {
                cloudIdsToDelete.forEach(id => window.queueGalleryMetadataPatch(id, { id, ...batchDeletePatch }));
                window.reportCloudError('批次刪除同步失敗，未確認項目已排隊補傳', err);
            }
        } else if (cloudIdsToDelete.length > 0) {
            cloudIdsToDelete.forEach(id => window.queueGalleryMetadataPatch(id, { id, ...batchDeletePatch }));
        }

const removedNames = galleryItems
    .filter(i => idsToDelete.includes(String(i.id)))
    .map(i => i.title || '未命名')
    .slice(0, 5)
    .join('、');
const displayTarget = count === 1 ? `[${removedNames}]` : `共 ${count} 張: [${removedNames}${count > 5 ? '...等' : ''}]`;
window.writeGalleryLog('批次移至垃圾桶', displayTarget, `批次刪除`);

        window.isGallerySelectMode = false;
        window.selectedGalleryIds.clear();
        window._lastRenderFingerprint = '';
        await window.renderGallery();
        window.renderDashboard?.();

        if (window.isAdminUnlocked?.() || window.getEffectiveTabVisibilityForCurrentUser?.()?.patrol === true) {
            await window.autoSyncClosedStallsToPatrol(true); // 🌟 批次刪除照片，立即撤銷剔檔中的 0
        }


        if ($('galleryTrashModal') && !$('galleryTrashModal').classList.contains('hidden')) {
            window.renderTrashList();
        }

        window.showToast(`🗑️ 已將 ${count} 張圖片移入還原清單！`);
    });
};

        window.restoreGalleryItem = async (id) => {
            if (!_requireGalleryAccess()) return;
            const item = galleryItems.find(i => String(i.id) === String(id));
            if (!item) return;

            const now = Date.now();
            item.isDeleted = false;
            item.isManualDeleted = false;
            delete item.deletedAt;
            item.restored = true; // 🌟 打上永久免死金牌，跨日自動清理不再碰它
            item.updatedAt = now;
            await saveGalleryItemsSafe(galleryItems);

const restorePatch = {
                isDeleted: false,
                isManualDeleted: false,
                restored: true,
                updatedAt: now,
                __deleteFields: ['deletedAt']
            };
            if (navigator.onLine && currentUser && db) {
                try {
                    await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', String(id)), {
                        isDeleted: false,
                        isManualDeleted: false,
                        deletedAt: deleteField(),
                        restored: true,
                        updatedAt: now
                    }, { merge: true });
                } catch (err) {
                    window.queueGalleryMetadataPatch(id, restorePatch);
                    window.reportCloudError('單張還原雲端同步失敗，已排隊補傳', err);
                }
            } else {
                window.queueGalleryMetadataPatch(id, restorePatch);
            }

const photoName = item.title ? `[${item.title}]` : `[未命名照片_${item.id}]`;
window.writeGalleryLog('還原圖片', photoName, `自還原清單救回 · 分類: ${item.category || '未分類'}`);

window._lastRenderFingerprint = '';
            window.renderTrashList();
            await window.renderGallery();
            window.renderDashboard?.();
            window.showToast("✅ 已成功還原圖片！");
        };

        window.restoreDateGroupItems = async (dateStr) => {
            if (!_requireGalleryAccess()) return;
            const trashed = galleryItems.filter(i => {
                if (!i.isDeleted) return false;
                return window.formatDateStrHK(i.createdAt || Date.now()) === dateStr;
            });

            if (!trashed.length) return;

            const now = Date.now();
            trashed.forEach(item => {
                item.isDeleted = false;
                item.isManualDeleted = false;
                delete item.deletedAt;
                item.restored = true; // 🌟 賦予免死金牌，跨日清理不抓
                item.updatedAt = now;
            });

            await saveGalleryItemsSafe(galleryItems);

const dateRestorePatch = {
                isDeleted: false,
                isManualDeleted: false,
                restored: true,
                updatedAt: now,
                __deleteFields: ['deletedAt']
            };
            if (navigator.onLine && currentUser && db) {
                try {
                    for (let i = 0; i < trashed.length; i += 400) {
                        const batch = writeBatch(db);
                        trashed.slice(i, i + 400).forEach(item => {
                            const ref = doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', String(item.id));
                            batch.set(ref, {
                                isDeleted: false, isManualDeleted: false, deletedAt: deleteField(),
                                restored: true, updatedAt: now
                            }, { merge: true });
                        });
                        await batch.commit();
                    }
                } catch (err) {
                    trashed.forEach(item => window.queueGalleryMetadataPatch(item.id, dateRestorePatch));
                    window.reportCloudError(`還原 ${dateStr} 相片同步失敗，未確認項目已排隊補傳`, err);
                }
            } else {
                trashed.forEach(item => window.queueGalleryMetadataPatch(item.id, dateRestorePatch));
            }

const restoredNames = trashed.map(i => i.title || '未命名').slice(0, 6).join('、');
const detailSummary = `${dateStr} 共 ${trashed.length} 張: [${restoredNames}${trashed.length > 6 ? '...等' : ''}]`;
window.writeGalleryLog('還原整日', detailSummary, '依日期批次還原');

window._lastRenderFingerprint = '';
            window.renderTrashList();
            await window.renderGallery();
            window.renderDashboard?.();
            window.showToast(`✅ 已還原 ${dateStr} 共 ${trashed.length} 張相片！`);
        };

        window.restoreAllTrashItems = async () => {
            if (!_requireGalleryAccess()) return;
            const trashed = galleryItems.filter(i => i.isDeleted);
            if (!trashed.length) return;

            const now = Date.now();
            trashed.forEach(item => {
                item.isDeleted = false;
                item.isManualDeleted = false;
                delete item.deletedAt;
                item.restored = true; // 🌟 打上永久免死金牌
                item.updatedAt = now;
            });

            await saveGalleryItemsSafe(galleryItems);

const allRestorePatch = {
                isDeleted: false,
                isManualDeleted: false,
                restored: true,
                updatedAt: now,
                __deleteFields: ['deletedAt']
            };
            if (navigator.onLine && currentUser && db) {
                try {
                    for (let i = 0; i < trashed.length; i += 400) {
                        const batch = writeBatch(db);
                        trashed.slice(i, i + 400).forEach(item => {
                            const ref = doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', String(item.id));
                            batch.set(ref, {
                                isDeleted: false, isManualDeleted: false, deletedAt: deleteField(),
                                restored: true, updatedAt: now
                            }, { merge: true });
                        });
                        await batch.commit();
                    }
                } catch (err) {
                    trashed.forEach(item => window.queueGalleryMetadataPatch(item.id, allRestorePatch));
                    window.reportCloudError('全部還原同步失敗，未確認項目已排隊補傳', err);
                }
            } else {
                trashed.forEach(item => window.queueGalleryMetadataPatch(item.id, allRestorePatch));
            }

const allNames = trashed.map(i => i.title || '未命名').slice(0, 6).join('、');
const allSummary = `共 ${trashed.length} 張: [${allNames}${trashed.length > 6 ? '...等' : ''}]`;
window.writeGalleryLog('全部還原', allSummary, '全部清單還原');

window._lastRenderFingerprint = '';
            window.closeTrashModal();
            await window.renderGallery();
            window.renderDashboard?.();
            window.showToast(`✅ 已還原全部 ${trashed.length} 張圖片！`);
        };

window.clearTrashPermanently = () => {
            if (!_requireGalleryAccess()) return;
            if (!_requireGalleryAdmin('管理員驗證（永久清空回收桶）', () => window.clearTrashPermanently())) return;
            const trashed = galleryItems.filter(i => i.isDeleted);
            if (!trashed.length) return window.showToast("垃圾桶已經是空的", true);

            window.showConfirm("永久清空", `確定要徹底清空垃圾桶內的 ${trashed.length} 張圖片嗎？（此動作無法復原）`, async () => {
                if (!navigator.onLine && currentUser && db) {
                    return window.showToast('📡 請先連上網路再執行永久清空，以免重連後雲端相片重新出現', true);
                }
                window.closeTrashModal();
                const succeededIds = new Set();
                let failedCloudCount = 0;

                if (currentUser && db && navigator.onLine) {
                    // 每次最多刪除 5 張（<=10 次規則 parent 查詢），且單批失敗不阻斷其餘批次
                    for (let i = 0; i < trashed.length; i += 5) {
                        const slice = trashed.slice(i, i + 5);
                        try {
                            const batch = writeBatch(db);
                            slice.forEach(item => {
                                const idStr = String(item.id);
                                batch.delete(doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', idStr));
                                const maxChunks = Math.max(4, Number(item.chunkCount) || 4);
                                for (let p = 0; p < maxChunks; p++) {
                                    batch.delete(doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', idStr, 'chunks', `part_${p}`));
                                }
                            });
                            await window._withTimeout(batch.commit(), 15000, 'clear-trash-timeout');
                            slice.forEach(item => succeededIds.add(String(item.id)));
                        } catch (err) {
                            failedCloudCount += slice.length;
                            console.error('永久清空單批失敗：', err);
                        }
                    }
                    if (failedCloudCount > 0) {
                        window.showToast(`⚠️ 有 ${failedCloudCount} 張雲端清空失敗（已保留在垃圾桶供稍後重試）`, true);
                    }
                } else {
                    trashed.forEach(i => succeededIds.add(String(i.id)));
                }

                if (!succeededIds.size) return;

                window.removeIdsFromUploadQueue(Array.from(succeededIds));
                galleryItems = galleryItems.filter(i => !succeededIds.has(String(i.id)));
                await saveGalleryItemsSafe(galleryItems);
                window._lastRenderFingerprint = '';
                await window.renderGallery();

                trashed.filter(it => succeededIds.has(String(it.id))).forEach((item) => {
                    const idStr = String(item.id);
                    const imgVer = window.getGalleryImgVer ? window.getGalleryImgVer(item) : (item.imgVersion || item.createdAt || 0);
                    memoryImageCache.delete(idStr);
                    memoryImageCache.delete(`${idStr}_v_${imgVer}`);
                    memoryImageCache.delete(`${idStr}_v_${item.createdAt || 0}`);
                    memoryImageCache.delete(`${idStr}_v_${item.updatedAt || 0}`);
                    thumbImageCache.delete(`thumb_${idStr}_v_${imgVer}`);
                    thumbImageCache.delete(`thumb_${idStr}_v_${item.updatedAt || item.createdAt || 0}`);

                    Promise.allSettled([
                        idbDel(idStr),
                        idbDel(`${idStr}_v_${imgVer}`),
                        idbDel(`${idStr}_v_${item.createdAt || 0}`),
                        idbDel(`${idStr}_v_${item.updatedAt || 0}`),
                        idbDel(`thumb_${idStr}_v_${imgVer}`),
                        idbDel(`thumb_${idStr}_v_${item.updatedAt || item.createdAt || 0}`),
                        idbDel(`thumb_${idStr}_v_${item.updatedAt || 0}`)
                    ]).catch(() => {});
                });

const clearedNames = trashed.map(i => i.title || '未命名').slice(0, 6).join('、');
const clearedSummary = `共 ${trashed.length} 張: [${clearedNames}${trashed.length > 6 ? '...等' : ''}]`;
window.writeGalleryLog('永久清空', clearedSummary, '永久刪除且無法復原');
                window.showToast("🔥 已永久清空垃圾桶！");
            });
        };

        window._lastTrashRenderFingerprint = '';
        window.collapsedTrashDates = new Set(getLocal('work_trash_expanded_dates', []));

        window.openTrashModal = async () => {
            if (!_requireGalleryAccess()) return;
            $('galleryTrashModal')?.classList.replace('hidden', 'flex');
            await window.pruneExpiredRestoreItems(true);
            window.renderTrashList();
            window.safeCreateIcons({ root: $('galleryTrashModal') });
        };

        window.closeTrashModal = () => {
            $('galleryTrashModal')?.classList.replace('flex', 'hidden');
        };

        window.toggleTrashDateSection = (dateKey, event) => {
            if (event) { event.preventDefault(); event.stopPropagation(); }
            if (window.collapsedTrashDates.has(dateKey)) window.collapsedTrashDates.delete(dateKey);
            else window.collapsedTrashDates.add(dateKey);
            safeSetLocal('work_trash_expanded_dates', Array.from(window.collapsedTrashDates));
            window.renderTrashList();
        };

        window.renderTrashList = () => {
            const container = $('trashListContainer');
            const countEl = $('trashTotalCount');
            if (!container) return;

const trashed = (galleryItems || [])
                .filter(i => i?.isDeleted && !window.isRestoreItemExpired(i))
                .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

            if (countEl) countEl.textContent = trashed.length;

            const trashFingerprint = JSON.stringify({
                expanded: Array.from(window.collapsedTrashDates).sort(),
                items: trashed.map(i => `${i.id}_${i.title || ''}_${i.time || ''}_${i.updatedAt || 0}_${i.deletedAt || 0}`)
            });

            if (window._lastTrashRenderFingerprint === trashFingerprint && container.children.length > 0) {
                return;
            }
            window._lastTrashRenderFingerprint = trashFingerprint;

            if (!trashed.length) {
                container.innerHTML = `
                    <div class="flex flex-col items-center justify-center py-16 text-slate-400">
                        <i data-lucide="rotate-ccw" class="w-10 h-10 mb-2 opacity-30"></i>
                        <span class="text-xs font-bold tracking-widest text-center">目前沒有近 5 天內可還原的圖片</span>
                    </div>`;
                window.safeCreateIcons({ root: container });
                return;
            }

            const groups = {};
            for (const item of trashed) {
                const dateKey = window.formatDateStrHK(item.createdAt || Date.now());
                if (!groups[dateKey]) groups[dateKey] = [];
                groups[dateKey].push(item);
            }

            const groupKeys = Object.keys(groups).sort((a, b) => b.localeCompare(a));
            const placeholderSvg = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64' fill='%23e2e8f0'><rect width='64' height='64'/></svg>";
            const expandedItemsToHydrate = [];

            const groupedHtml = groupKeys.map(dateStr => {
                const groupItems = groups[dateStr];
                const isCollapsed = !window.collapsedTrashDates.has(dateStr);

let cardsHtml = '';
                if (!isCollapsed) {
                    cardsHtml = groupItems.map(item => {
                        const cacheKey = `thumb_${item.id}_v_${window.getGalleryImgVer(item)}`;
                        const cachedThumb = thumbImageCache.get(cacheKey) || (item.thumb && item.thumb.startsWith('data:image/') ? (thumbImageCache.set(cacheKey, item.thumb), item.thumb) : '');
                        if (!cachedThumb) expandedItemsToHydrate.push(item);
                        return `
                            <div class="flex items-center justify-between p-2 bg-white border border-slate-200/80 rounded-xl shadow-2xs">
                                <div class="flex items-center space-x-2.5 min-w-0 flex-1">
                                    <div class="w-12 h-12 rounded-lg bg-slate-200 overflow-hidden shrink-0 border border-slate-300">
                                        <img id="trash-thumb-${window.escAttr(item.id)}" src="${window.escAttr(cachedThumb || placeholderSvg)}" loading="lazy" decoding="async" class="w-full h-full object-cover">
                                    </div>
                                    <div class="min-w-0 flex-1">
                                        <div class="text-[10px] font-mono font-bold text-slate-400">${window.esc(item.time || '12:00')}</div>
                                        <div class="text-xs font-black text-slate-800 truncate">${window.esc(item.title || '無標題')}</div>
                                    </div>
                                </div>
                                <button type="button" onclick="window.restoreGalleryItem('${window.jsAttr(item.id)}')" class="bg-blue-50 hover:bg-blue-100 text-blue-600 border border-blue-200 px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center active:scale-95 transition-all ml-2 shrink-0">
                                    <i data-lucide="rotate-ccw" class="w-3.5 h-3.5 mr-1"></i>還原
                                </button>
                            </div>`;
                    }).join('');
                }

                return `
                    <div class="mb-2.5 bg-slate-100/70 p-1.5 rounded-2xl border border-slate-200/80">
                        <div class="flex items-center justify-between px-1.5 py-1 bg-white rounded-xl border border-slate-200/80 select-none cursor-pointer" onclick="window.toggleTrashDateSection('${dateStr}', event)">
                            <div class="text-[11.5px] font-black text-blue-700 flex items-center space-x-1.5">
                                <i data-lucide="calendar" class="w-3.5 h-3.5 text-blue-600"></i>
                                <span>${dateStr}</span>
                                <span class="text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded-full border border-slate-200/80">${groupItems.length} 張</span>
                            </div>
                            <div class="flex items-center space-x-2">
                                <button type="button" onclick="event.stopPropagation(); window.restoreDateGroupItems('${dateStr}')" 
                                        class="bg-blue-600 hover:bg-blue-700 text-white px-2 py-0.5 rounded-lg text-[10px] font-black flex items-center shadow-2xs active:scale-95 transition-all">
                                    <i data-lucide="rotate-ccw" class="w-2.5 h-2.5 mr-1"></i>還原此日
                                </button>
                                <span class="text-[10px] font-bold text-slate-500 flex items-center">
                                    <span>${isCollapsed ? '展開' : '收合'}</span>
                                    <i data-lucide="${isCollapsed ? 'chevron-down' : 'chevron-up'}" class="w-3.5 h-3.5 ml-0.5"></i>
                                </span>
                            </div>
                        </div>
                        ${!isCollapsed ? `<div class="space-y-1.5 pt-1.5 mt-1 border-t border-slate-200/60">${cardsHtml}</div>` : ''}
                    </div>`;
            });

            const prevTrashScroll = container.scrollTop;
            container.innerHTML = groupedHtml.join('');
            if (prevTrashScroll > 0) container.scrollTop = prevTrashScroll;
            window.safeCreateIcons({ root: container });

            if (expandedItemsToHydrate.length > 0) {
                let trashCursor = 0;
                const runTrashThumbWorker = async () => {
                    while (trashCursor < expandedItemsToHydrate.length) {
                        const item = expandedItemsToHydrate[trashCursor++];
                        try {
                            const src = await getLowResThumbUrlAsync(item);
                            if (!src) continue;
                            const imgEl = document.getElementById(`trash-thumb-${item.id}`);
                            if (imgEl) imgEl.src = src;
                        } catch (err) {
                            console.error('還原清單縮圖載入失敗:', item.id, err);
                        }
                    }
                };
                const workers = Math.min(4, expandedItemsToHydrate.length);
                for (let w = 0; w < workers; w++) runTrashThumbWorker();
            }
        };

        window.isPorkReturnTimeWindow = (timeStr) => {
            const m = String(timeStr || '').trim().match(/^(\d{1,2}):(\d{1,2})$/);
            if (!m) return false;
            const mins = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
            return mins >= 360 && mins <= 470; // 06:00 ~ 07:50
        };

        window.openEditGalleryModal = (id, e) => {
            if (e) e.stopPropagation();
            if (!_requireGalleryAccess()) return;
            const item = galleryItems.find(x => x.id === id);
            if (!item) return;
            if (_isGalleryItemHistorical(item) && !window.isAdminUnlocked?.()) {
                return window.showToast?.('🔒 過往日期已歸檔照片僅限管理員修改', true);
            }

            const catList = ['提早收工', '清潔', '營業相', '開工-雞相', '測溫相', '返豬相'];
            const rawCat = item.category === '收工' ? '提早收工' : item.category;
            window._editModalManualUnlockCat = false;
            const curTime = item.time || '12:00';
            const curCat = window.isPorkReturnTimeWindow(curTime)
                ? '返豬相'
                : ((rawCat && rawCat !== '未分類') ? rawCat : '');

            window._modalUserOverridden = false;

            const modalHtml = `
            <div id="galleryItemEditModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9999] flex flex-col items-center justify-center p-3 sm:p-4" onclick="if(event.target === this) this.remove();">
                <div class="bg-white rounded-2xl p-4 w-full max-w-[340px] max-h-[90dvh] overflow-y-auto scrollbar-hide shadow-2xl relative animate-pop-in" onclick="event.stopPropagation()">
                    <header class="flex justify-between items-center pb-2.5 mb-2.5 border-b border-slate-100">
                        <h3 class="font-bold text-sm text-slate-800 flex items-center">
                            <i data-lucide="edit-3" class="w-4 h-4 mr-1.5 text-blue-500"></i> 修改圖片內容
                        </h3>
                        <button type="button" onclick="document.getElementById('galleryItemEditModal')?.remove()" class="text-slate-400 hover:text-slate-600 p-1">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </header>

                    <div id="editModalAutoHint" class="hidden mb-2.5 p-2 rounded-xl text-[11px] font-bold border transition-all flex items-center"></div>

                    <div class="space-y-3">
                        <div>
                            <label class="text-[11px] font-bold text-slate-500 block mb-1">分類</label>
                            <div class="flex flex-wrap gap-1.5" id="editModalCatGroup">
                                ${catList.map(cat => `
                                    <button type="button" onclick="window.setModalEditCat('${cat}', true)" data-cat="${cat}" 
                                        class="modal-cat-btn flex-1 min-w-[30%] py-1.5 rounded-lg text-xs font-bold border transition-all ${curCat === cat ? 'bg-amber-500 text-white border-amber-500 shadow-xs' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'}">
                                        ${cat}
                                    </button>
                                `).join('')}
                            </div>
                            <input type="hidden" id="editModalCatInput" value="${curCat}">
                        </div>

                        <div>
                            <label class="text-[11px] font-bold text-slate-500 block mb-1">標題 / 檔號</label>
                            <input type="text" id="editModalTitleInput" autocomplete="off" inputmode="none" data-numpad="stall" data-numpad-title="修改標題 / 檔號" value="${window.escAttr ? window.escAttr(item.title || '') : window.esc(item.title || '')}" placeholder="例如: 1-002 或 R-061" 
                                oninput="window.runModalAutoDetect(false)"
                                class="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-blue-500 text-center shadow-inner">
                        </div>

                        <div>
                            <label class="text-[11px] font-bold text-slate-500 block mb-1">時間</label>
                            <input type="time" id="editModalTimeInput" inputmode="none" data-numpad="time" data-numpad-title="修改拍攝時間" value="${curTime}" 
                                onchange="window.runModalAutoDetect(false)"
                                class="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs font-mono font-bold text-slate-800 focus:outline-none focus:border-blue-500 text-center shadow-inner">
                        </div>
                    </div>

                    <div class="mt-4 pt-3 border-t border-slate-100 flex justify-between items-center">
                        <button type="button" onclick="window.closeGlobalNumPad?.(false); window.deleteGalleryItem('${id}', event)" 
                            class="text-red-500 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center active:scale-95 shadow-2xs">
                            <i data-lucide="trash-2" class="w-3.5 h-3.5 mr-1"></i>移至垃圾桶
                        </button>
                        <div class="space-x-1.5">
                            <button type="button" onclick="window.closeGlobalNumPad?.(false); document.getElementById('galleryItemEditModal')?.remove()" class="px-3 py-1.5 bg-slate-100 text-slate-600 rounded-xl text-xs font-bold">取消</button>
                            <button type="button" onclick="window.closeGlobalNumPad?.(true); window.saveGalleryItemEdit('${id}')" class="px-3.5 py-1.5 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-xs font-bold shadow-xs active:scale-95">儲存</button>
                        </div>
                    </div>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
            if (window.lucide) lucide.createIcons({ root: document.getElementById('galleryItemEditModal') || undefined });
            window.runModalAutoDetect(false);
        };

window.updateModalEarlyCloseBtnUI = () => {
            const titleVal = $('editModalTitleInput')?.value.trim() || '';
            const timeVal = $('editModalTimeInput')?.value || '12:00';
            const manualUnlocked = !!window._editModalManualUnlockCat;
            const isPorkTime = !manualUnlocked && window.isPorkReturnTimeWindow(timeVal);
            const allowed = manualUnlocked || window.canSelectEarlyCloseForStall(titleVal);
            const input = $('editModalCatInput');

            if (isPorkTime) {
                if (input) input.value = '返豬相';
                document.querySelectorAll('#editModalCatGroup .modal-cat-btn').forEach(btn => {
                    const cat = btn.dataset.cat;
                    if (cat === '返豬相') {
                        btn.className = 'modal-cat-btn flex-1 min-w-[30%] py-1.5 rounded-lg text-xs font-bold border transition-all bg-rose-500 text-white border-rose-500 shadow-xs';
                        btn.textContent = '返豬相';
                        btn.title = '';
                    } else {
                        btn.className = 'modal-cat-btn flex-1 min-w-[30%] py-1.5 rounded-lg text-xs font-bold border transition-all bg-slate-100 text-slate-400 border-slate-200 cursor-pointer opacity-75 hover:bg-slate-200/70';
                        btn.textContent = `🔒${cat}`;
                        btn.title = '06:00–07:50 預設鎖定為「返豬相」（點擊可手動解除鎖定）';
                    }
                });
                return;
            }

            if (!allowed && input && (input.value === '提早收工' || input.value === '收工')) {
                input.value = '清潔';
            }

            document.querySelectorAll('#editModalCatGroup .modal-cat-btn').forEach(btn => {
                const cat = btn.dataset.cat;
                if (cat === '提早收工' && !allowed) {
                    btn.className = 'modal-cat-btn flex-1 min-w-[30%] py-1.5 rounded-lg text-xs font-bold border transition-all bg-slate-100 text-slate-400 border-slate-200 cursor-pointer opacity-75 hover:bg-slate-200/70';
                    btn.textContent = '🔒提早收工';
                    btn.title = '一樓預設僅限 1-002、1-020、1-023（點擊可手動解除鎖定）';
                } else {
                    const isActive = input?.value === cat;
                    btn.className = `modal-cat-btn flex-1 min-w-[30%] py-1.5 rounded-lg text-xs font-bold border transition-all ${isActive ? 'bg-amber-500 text-white border-amber-500 shadow-xs' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'}`;
                    btn.textContent = cat;
                    btn.title = '';
                }
            });
        };

        window.runModalAutoDetect = (force = false) => {
            window.updateModalEarlyCloseBtnUI?.();
            const timeVal = $('editModalTimeInput')?.value || '12:00';
            const hintBox = $('editModalAutoHint');
            if (!window._editModalManualUnlockCat && window.isPorkReturnTimeWindow(timeVal)) {
                if (hintBox) {
                    hintBox.className = 'mb-2.5 p-2 rounded-xl text-[11px] font-bold border border-rose-200 bg-rose-50 text-rose-700 flex items-center gap-1';
                    hintBox.innerHTML = '🔒 06:00–07:50 拍攝自動鎖定為「返豬相」';
                }
                return;
            }
            if (window._modalUserOverridden && !force) return;

            const titleVal = $('editModalTitleInput')?.value.trim() || '';
            if (!hintBox) return;

            if (!titleVal || !window.stallList || !window.stallList.length) {
                hintBox.className = 'hidden';
                return;
            }

            let prefix = '', pureCode = titleVal;
            if (/^1-/i.test(pureCode)) { prefix = '一樓'; pureCode = pureCode.replace(/^1-/i, ''); }
            else if (/^R-?/i.test(pureCode)) { prefix = '地下'; pureCode = pureCode.replace(/^R-?/i, ''); }
            else if (/^J-?/i.test(pureCode)) { prefix = '花園仔'; pureCode = pureCode.replace(/^J-?/i, ''); }
            const cleanCode = pureCode.replace(/^0+/, '') || '0';

            const isChickenStall = prefix === '花園仔' || /^J-0?/i.test(titleVal);

            const matched = window.stallList.find(s => {
                const sClean = String(s.code || '').replace(/^0+/, '');
                if (sClean !== cleanCode) return false;
                if (prefix) return s.floor.includes(prefix);
                return true;
            });

            if (!matched || !matched.hours) {
                hintBox.className = 'hidden';
                return;
            }

            const closingTime = getClosingTime(matched.hours);
            const [ch, cm] = closingTime.split(':').map(Number);
            const [th, tm] = timeVal.split(':').map(Number);
            const closeMins = ch * 60 + cm;
            const targetMins = th * 60 + tm;
            const diff = closeMins - targetMins;

            hintBox.classList.remove('hidden');

            const isFirstFloor = prefix === '一樓' || /^1-/i.test(titleVal) || (matched && matched.floor.includes('一樓'));
            const allowEarlyClose = window.canSelectEarlyCloseForStall(titleVal);

            if (isFirstFloor && targetMins < 600) {
                hintBox.className = 'mb-2.5 p-2.5 rounded-xl text-[11px] font-bold border border-emerald-200 bg-emerald-50 text-emerald-700 flex flex-col gap-0.5';
                hintBox.innerHTML = `
                    <div class="flex items-center"><i data-lucide="store" class="w-3.5 h-3.5 mr-1 text-emerald-600 shrink-0"></i> 判定：<span class="font-black text-emerald-700 ml-0.5">營業相</span></div>
                    <div class="text-[10px] text-emerald-600 font-medium pl-4.5">[${matched.floor} ${matched.code}] 10:00 前一樓相片自動判定為營業相</div>`;
                window.setModalEditCat('營業相', false);
            } else if (isChickenStall) {
                if (targetMins < 720) {
                    hintBox.className = 'mb-2.5 p-2.5 rounded-xl text-[11px] font-bold border border-purple-200 bg-purple-50 text-purple-800 flex flex-col gap-0.5';
                    hintBox.innerHTML = `
                        <div class="flex items-center"><i data-lucide="store" class="w-3.5 h-3.5 mr-1 text-purple-600 shrink-0"></i> 判定：<span class="font-black text-purple-800 ml-0.5">開工-雞相 (歸入營業相)</span></div>
                        <div class="text-[10px] text-purple-600 font-medium pl-4.5">[${matched.floor} ${matched.code}] 雞檔 12:00 前自動判定為開工-雞相</div>`;
                    window.setModalEditCat('開工-雞相', false);
                } else {
                    hintBox.className = 'mb-2.5 p-2.5 rounded-xl text-[11px] font-bold border border-emerald-200 bg-emerald-50 text-emerald-700 flex flex-col gap-0.5';
                    hintBox.innerHTML = `
                        <div class="flex items-center"><i data-lucide="check-circle-2" class="w-3.5 h-3.5 mr-1 text-emerald-600 shrink-0"></i> 判定：<span class="font-black text-emerald-700 ml-0.5">清潔</span></div>
                        <div class="text-[10px] text-emerald-600 font-medium pl-4.5">[${matched.floor} ${matched.code}] 雞檔 12:00 後判定為清潔</div>`;
                    window.setModalEditCat('清潔', false);
                }
            } else if (diff > 30 && allowEarlyClose) {
                hintBox.className = 'mb-2.5 p-2.5 rounded-xl text-[11px] font-bold border border-red-200 bg-red-50 text-red-700 flex flex-col gap-0.5';
                hintBox.innerHTML = `
                    <div class="flex items-center"><i data-lucide="alert-triangle" class="w-3.5 h-3.5 mr-1 text-red-500 shrink-0"></i> 判定：<span class="font-black text-red-600 ml-0.5">提早收工</span></div>
                    <div class="text-[10px] text-red-500 font-medium pl-4.5">[${matched.floor} ${matched.code}] 表定 ${closingTime}，提早 ${diff} 分鐘 (超過 30 分寬限)</div>`;
                window.setModalEditCat('提早收工', false);
            } else {
                hintBox.className = 'mb-2.5 p-2.5 rounded-xl text-[11px] font-bold border border-emerald-200 bg-emerald-50 text-emerald-700 flex flex-col gap-0.5';
                const statusDetail = (diff > 30 && !allowEarlyClose)
                    ? `[${matched.floor} ${matched.code}] 一樓僅 1-002、1-020、1-023 可選提早收工，已鎖定為清潔`
                    : (diff > 0
                        ? `[${matched.floor} ${matched.code}] 表定 ${closingTime}，提早 ${diff} 分鐘 (在 30 分鐘寬限期內)`
                        : `[${matched.floor} ${matched.code}] 表定 ${closingTime}，已過打烊時間`);
                hintBox.innerHTML = `
                    <div class="flex items-center"><i data-lucide="check-circle-2" class="w-3.5 h-3.5 mr-1 text-emerald-600 shrink-0"></i> 判定：<span class="font-black text-emerald-700 ml-0.5">清潔</span></div>
                    <div class="text-[10px] text-emerald-600 font-medium pl-4.5">${statusDetail}</div>`;
                window.setModalEditCat('清潔', false);
            }
            lucide.createIcons({ root: hintBox });
        };

        window.setModalEditCat = (cat, isUserClick = false) => {
            const titleVal = $('editModalTitleInput')?.value.trim() || '';
            const timeVal = $('editModalTimeInput')?.value || '12:00';
            const manualUnlocked = !!window._editModalManualUnlockCat;
            if (!manualUnlocked && window.isPorkReturnTimeWindow(timeVal) && cat !== '返豬相') {
                if (isUserClick) {
                    window.showConfirm('解除分類鎖定', `06:00–07:50 預設鎖定為「返豬相」，確定要手動解除鎖定並改選「${cat}」嗎？`, () => {
                        window._editModalManualUnlockCat = true;
                        window.setModalEditCat(cat, true);
                        window.showToast(`🔓 已手動解除鎖定並選取「${cat}」`);
                    });
                }
                window.updateModalEarlyCloseBtnUI?.();
                return;
            }
            if (!manualUnlocked && (cat === '提早收工' || cat === '收工') && !window.canSelectEarlyCloseForStall(titleVal)) {
                if (isUserClick) {
                    window.showConfirm('解除提早收工鎖定', '一樓預設僅限 1-002、1-020、1-023 選擇「提早收工」，確定要手動解除鎖定嗎？', () => {
                        window._editModalManualUnlockCat = true;
                        window.setModalEditCat(cat, true);
                        window.showToast('🔓 已手動解除鎖定並選取「提早收工」');
                    });
                }
                window.updateModalEarlyCloseBtnUI?.();
                return;
            }

            const input = $('editModalCatInput');
            if (input) input.value = cat;

            if (isUserClick) {
                window._modalUserOverridden = true;
                const hintBox = $('editModalAutoHint');
                if (hintBox) {
                    hintBox.classList.remove('hidden');
                    hintBox.className = 'mb-2.5 p-1.5 px-2.5 rounded-xl text-[11px] font-bold border border-amber-200 bg-amber-50 text-amber-800 flex items-center justify-between';
                    hintBox.innerHTML = `<span>✋ 已手動鎖定為「${window.esc(cat)}」</span><button type="button" onclick="window._modalUserOverridden=false; window.runModalAutoDetect(true);" class="text-[10px] text-blue-600 underline ml-2">重置自動判定</button>`;
                }
            }

            document.querySelectorAll('.modal-cat-btn').forEach(btn => {
                const isActive = btn.dataset.cat === cat;
                btn.className = `modal-cat-btn flex-1 min-w-[30%] py-1.5 rounded-lg text-xs font-bold border transition-all ${isActive ? 'bg-amber-500 text-white border-amber-500 shadow-xs' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'}`;
            });
            window.updateModalEarlyCloseBtnUI?.();
        };

        window.saveGalleryItemEdit = async (id) => {
            if (!_requireGalleryAccess()) return;
            const item = galleryItems.find(x => x.id === id);
            if (!item) return;
            if (_isGalleryItemHistorical(item) && !window.isAdminUnlocked?.()) {
                return window.showToast?.('🔒 過往日期已歸檔照片僅限管理員修改', true);
            }

            let newTitle = $('editModalTitleInput')?.value.trim() || '無標題';
            const newTime = $('editModalTimeInput')?.value || '12:00';
            const manualUnlocked = !!window._editModalManualUnlockCat;
            const newCat = (!manualUnlocked && window.isPorkReturnTimeWindow(newTime)) ? '返豬相' : ($('editModalCatInput')?.value || '提早收工');

            if (!manualUnlocked && (newCat === '提早收工' || newCat === '收工') && !window.canSelectEarlyCloseForStall(newTitle)) {
                return window.showToast('🔒 一樓預設僅限 1-002、1-020、1-023 選擇「提早收工」（點擊鎖定按鈕可手動解除）', true);
            }

            if (newCat === '測溫相') {
                const [th] = String(newTime || '12:00').split(':').map(Number);
                const suffix = (!isNaN(th) && th < 12) ? '上午測溫相' : '下午測溫相';
                const baseTitle = newTitle.replace(/\s*(?:上午|下午)?測溫相\s*/g, ' ').trim();
                newTitle = (baseTitle && baseTitle !== '無標題') ? `${baseTitle} ${suffix}` : suffix;
            }

            const editTs = Date.now();
            const oldTitle = item.title || '無標題';
            const oldTime = item.time || '12:00';
            const isRenamed = oldTitle !== newTitle;
            
item.title = newTitle;
            item.category = newCat;
            newTitle = _utf8Slice(newTitle, 200);
            const safeCat = _utf8Slice(newCat, 60);
            const safeTime = _utf8Slice(newTime, 20);
            item.title = newTitle;
            item.category = safeCat;
            item.time = safeTime;
            item.updatedAt = editTs;
            const editPatch = { id: String(id), title: newTitle, category: safeCat, time: safeTime, updatedAt: editTs };
            window.patchItemInUploadQueue(id, editPatch);

      await saveGalleryItemsSafe(galleryItems);
      // 若該相片仍在待上傳佇列中，修改已同步至佇列物件，不搶先直接 setDoc 避免在雲端造出無圖塊空殼
      if (!_isItemInUploadQueue(id)) {
          if (navigator.onLine && currentUser && db) {
              let editTimer;
              try {
                  await Promise.race([
                      setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', id), editPatch, { merge: true }),
                      new Promise((_, rej) => { editTimer = setTimeout(() => rej(new Error('edit-timeout-8s')), 8000); })
                  ]);
              } catch (err) {
                  window.queueGalleryMetadataPatch(id, editPatch);
                  window.reportCloudError('圖片修改同步失敗，已排隊補傳', err);
              } finally {
                  clearTimeout(editTimer);
              }
          } else {
              window.queueGalleryMetadataPatch(id, editPatch);
          }
      }

      const logTarget = isRenamed ? `[${oldTitle}] → [${newTitle}]` : `[${newTitle}]`;
      const logDetail = isRenamed 
          ? `照片改名成功 · 分類: ${newCat} · 時間: ${newTime}` 
          : `修改資料 · 分類: ${newCat} · 時間: ${newTime}`;
      window.writeGalleryLog('修改圖片', logTarget, logDetail);

$('galleryItemEditModal')?.remove();
      const patchedInPlace = window._tryPatchStandaloneGalleryCard ? window._tryPatchStandaloneGalleryCard(item, oldTime) : false;
      if (!patchedInPlace) {
          window._lastRenderFingerprint = '';
          window.renderGallery();
      }
      window.renderDashboard?.();
      window.refreshGalleryStackManageModalIfOpen?.();
      await window.autoSyncClosedStallsToPatrol(true);
      window.showToast(`✅ 已儲存！分類確定為「${newCat}」`);
  };

  window.isGallerySelectMode = false;
  window.selectedGalleryIds = new Set();

  window.applyGallerySelectModeUI = () => {
      const isSelect = !!window.isGallerySelectMode;
      const grid = $('galleryGrid');
      const camSlot = $('galleryCameraSlot');
      if (camSlot) camSlot.classList.toggle('hidden', isSelect);

      if (grid) {
          grid.querySelectorAll('.gallery-item-card').forEach(card => {
              const chk = card.querySelector('.gallery-chk-box');
              if (chk) chk.classList.toggle('hidden', !isSelect);
              const pill = card.querySelector('[data-gallery-cat-pill]');
              if (pill) {
                  pill.classList.toggle('max-w-[95px]', isSelect);
                  pill.classList.toggle('ml-auto', isSelect);
                  pill.classList.toggle('w-full', !isSelect);
                  pill.classList.toggle('text-center', !isSelect);
              }
              const manageIco = card.querySelector('.gallery-stack-manage-ico');
              if (manageIco) manageIco.classList.toggle('hidden', isSelect);
              card.querySelectorAll('img[data-item-id]').forEach(img => {
                  img.draggable = !isSelect;
              });
          });
      }

      const selBtn = $('gallerySelectModeBtn');
      if (selBtn) {
          selBtn.className = isSelect
              ? "order-8 flex-1 min-w-0 h-[24px] bg-blue-600 text-white border border-blue-600 rounded-md flex items-center justify-center gap-1 active:scale-95 text-[11px] font-black transition-all shadow-xs"
              : "order-8 flex-1 min-w-0 h-[24px] bg-slate-50/90 text-slate-700 hover:bg-slate-100 border border-slate-200/90 rounded-md flex items-center justify-center gap-1 active:scale-95 text-[11px] font-bold transition-all shadow-2xs";
      }
      const bar = $('gallerySelectionBar');
      if (bar) bar.classList.toggle('hidden', !isSelect);
      const showCleanZoneBtns = isSelect && currentGalleryCategory === '清潔';
      $('gallerySelectFishBtn')?.classList.toggle('hidden', !showCleanZoneBtns);
      $('gallerySelectGardenBtn')?.classList.toggle('hidden', !showCleanZoneBtns);
      window.updateGallerySelectionUI();
  };

  window.selectGalleryCleanZone = (zone) => {
      if (!window.isGallerySelectMode) {
          window.isGallerySelectMode = true;
          window.selectedGalleryIds.clear();
          window.applyGallerySelectModeUI?.();
      }
      const { filtered } = window._getGalleryFilteredItems ? window._getGalleryFilteredItems() : { filtered: [] };
      const targets = filtered.filter(item => {
          const t = String(item.title || '').trim();
          if (zone === 'fish') return /^R[-_\s]?\d/i.test(t) || t.includes('魚檔');
          if (zone === 'garden') return /^J[-_\s]?\d/i.test(t) || t.includes('花園仔') || t.includes('雞檔');
          return false;
      });
      const label = zone === 'fish' ? '魚檔' : '花園仔';
      if (!targets.length) {
          window.showToast(`目前沒有「${label}」清潔相片`);
          return;
      }
      const isExactSame = window.selectedGalleryIds.size === targets.length && targets.every(i => window.selectedGalleryIds.has(i.id));
      window.selectedGalleryIds.clear();
      if (!isExactSame) {
          targets.forEach(i => window.selectedGalleryIds.add(i.id));
      }
      window.updateGallerySelectionUI();
  };

  window.toggleGallerySelectMode = () => {
      window.closeAllGalleryFans?.();
      window.isGallerySelectMode = !window.isGallerySelectMode;
      window.selectedGalleryIds.clear();
      const grid = $('galleryGrid');
      if (grid && grid.querySelector('#galleryCameraSlot')) {
          window.applyGallerySelectModeUI();
      } else {
          window.renderGallery();
      }
  };

window.toggleSelectGalleryItem = (id, e) => {
            if (e) e.stopPropagation();
            if (window.selectedGalleryIds.has(id)) {
                window.selectedGalleryIds.delete(id);
            } else {
                window.selectedGalleryIds.add(id);
            }
            window.updateGallerySelectionUI();
        };

        window.toggleSelectGalleryGroup = (idsStr, e) => {
            if (e) e.stopPropagation();
            const ids = String(idsStr || '').split(',').filter(Boolean);
            if (!ids.length) return;
            const allSelected = ids.every(id => window.selectedGalleryIds.has(id));
            if (allSelected) {
                ids.forEach(id => window.selectedGalleryIds.delete(id));
            } else {
                ids.forEach(id => window.selectedGalleryIds.add(id));
            }
            window.updateGallerySelectionUI();
        };

        window._activeFanStackId = null;
        window._fanCollapseTimer = null;

        window.closeAllGalleryFans = (exceptStackId = null) => {
            if (window._fanCollapseTimer) {
                clearTimeout(window._fanCollapseTimer);
                window._fanCollapseTimer = null;
            }
            document.querySelectorAll('.gallery-stack-card.is-fanned').forEach(el => {
                if (!exceptStackId || el.id !== `stack-card-${exceptStackId}`) {
                    el.classList.remove('is-fanned');
                }
            });
            if (!exceptStackId) window._activeFanStackId = null;
        };

window.resetGalleryFanTimer = (stackId) => {
            if (!stackId || window._activeFanStackId !== stackId) return;
            if (window._fanCollapseTimer) clearTimeout(window._fanCollapseTimer);
            window._fanCollapseTimer = setTimeout(() => {
                window.closeAllGalleryFans();
            }, 3000);
        };

        window.openGalleryStackFan = (stackId) => {
            if (window.isGallerySelectMode) return;
            window.closeAllGalleryFans(stackId);
            const card = document.getElementById(`stack-card-${stackId}`);
            if (!card) return;
            card.classList.add('is-fanned');
            window._activeFanStackId = stackId;
            window.resetGalleryFanTimer(stackId);
        };

        window._activeStackManageIds = [];
        window.openGalleryStackManageModal = async (idsCsv, e) => {
            if (e) e.stopPropagation();
            window.closeAllGalleryFans?.();
            const rawIds = Array.isArray(idsCsv) ? idsCsv : String(idsCsv || '').split(',').map(s => s.trim()).filter(Boolean);
            const items = rawIds
                .map(id => (galleryItems || []).find(x => String(x.id) === String(id) && !x.isDeleted))
                .filter(Boolean);
            if (!items.length) {
                $('galleryStackManageModal')?.remove();
                window._activeStackManageIds = [];
                return;
            }
            window._activeStackManageIds = items.map(x => String(x.id));
            const existing = $('galleryStackManageModal');
            const isFirstOpen = !existing;
            const headTitle = items[0].title || '無標題';
            const fallbackSvg = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='80' height='80' fill='%23e2e8f0'><rect width='80' height='80'/></svg>";

            const missingThumbItems = [];
            const rowsHtml = items.map((item, idx) => {
                const thumbKey = `thumb_${item.id}_v_${window.getGalleryImgVer(item)}`;
                const thumbSrc = thumbImageCache.get(thumbKey) || (item.thumb && item.thumb.startsWith('data:image/') ? item.thumb : '');
                if (!thumbSrc) missingThumbItems.push(item);
                const safeId = window.jsAttr(item.id);
                const normCat = item.category === '收工' ? '提早收工' : (item.category || '未分類');
                const catCls = window.getGalleryCategoryBadgeClass ? window.getGalleryCategoryBadgeClass(normCat) : 'bg-slate-100 text-slate-700 border-slate-200';
                return `
                <div class="p-2 bg-slate-50/90 hover:bg-white border border-slate-200 rounded-xl flex items-center justify-between gap-2 transition-colors">
                    <div class="flex items-center gap-2.5 min-w-0 flex-1">
                        <div class="relative shrink-0 cursor-zoom-in" onclick="window.viewHdImage('${safeId}', event)" title="點擊放大檢視">
                            <img data-stack-thumb-id="${window.escAttr(String(item.id))}" loading="lazy" decoding="async" src="${thumbSrc || fallbackSvg}" class="w-12 h-12 rounded-lg object-cover border border-slate-300 shadow-2xs bg-slate-100">
                            <span class="absolute -top-1 -left-1 bg-slate-800 text-white text-[9px] font-mono font-black px-1 py-[1px] rounded-md leading-none">#${idx + 1}</span>
                        </div>
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center gap-1 flex-wrap">
                                <span class="text-[10px] font-black px-1.5 py-0.5 rounded border leading-none ${catCls}">${window.esc(normCat)}</span>
                                <span class="text-xs font-black text-slate-800 truncate">${window.esc(item.title || '無標題')}</span>
                                ${item.isExported ? '<span class="text-emerald-600 text-[10px] font-black" title="已導出">✔</span>' : ''}
                            </div>
                            <div class="text-[11px] font-mono font-bold text-slate-500 mt-1">拍攝時間：${window.esc(item.time || '12:00')}</div>
                        </div>
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                        <button type="button" onclick="window.openEditGalleryModal('${safeId}', event)" class="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 hover:border-blue-600 rounded-lg text-[11px] font-black active:scale-95 transition-all flex items-center gap-0.5" title="修改這張相片的檔號、分類或時間">
                            <i data-lucide="edit-3" class="w-3 h-3"></i><span>修改</span>
                        </button>
                        <button type="button" onclick="window.confirmDeleteSingleStackPhoto('${safeId}', event)" class="px-2 py-1.5 bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 hover:border-rose-600 rounded-lg text-[11px] font-black active:scale-95 transition-all flex items-center gap-0.5" title="只刪除這張相片">
                            <i data-lucide="trash-2" class="w-3 h-3"></i><span>刪除</span>
                        </button>
                    </div>
                </div>`;
            }).join('');

            const innerHtml = `
                <div class="bg-white rounded-2xl p-3.5 sm:p-4 w-full max-w-[380px] max-h-[86dvh] shadow-2xl border border-slate-200 flex flex-col ${isFirstOpen ? 'animate-pop-in' : ''}" onclick="event.stopPropagation()">
                    <header class="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-100 shrink-0">
                        <div class="min-w-0 pr-2">
                            <h3 class="font-black text-sm text-slate-800 flex items-center gap-1.5 truncate">
                                <i data-lucide="layers" class="w-4 h-4 text-indigo-600 shrink-0"></i>
                                <span class="truncate">管理合併相片：${window.esc(headTitle)}</span>
                            </h3>
                            <div class="text-[10.5px] font-bold text-slate-500 mt-0.5">共 ${items.length} 張，可針對單張相片個別修改或刪除</div>
                        </div>
                        <button type="button" onclick="window.closeGalleryStackManageModal()" class="text-slate-400 hover:text-slate-600 p-1 rounded-lg shrink-0">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </header>
                    <div class="flex-1 overflow-y-auto space-y-2 pr-0.5 scrollbar-hide">${rowsHtml}</div>
                    <div class="mt-3 pt-2.5 border-t border-slate-100 flex justify-end shrink-0">
                        <button type="button" onclick="window.closeGalleryStackManageModal()" class="px-4 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-black active:scale-95">關閉</button>
                    </div>
                </div>`;

            if (existing) {
                existing.innerHTML = innerHtml;
            } else {
                const wrap = document.createElement('div');
                wrap.id = 'galleryStackManageModal';
                wrap.className = 'fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9990] flex items-center justify-center p-3 sm:p-4';
                wrap.onclick = (ev) => { if (ev.target === wrap) window.closeGalleryStackManageModal(); };
                wrap.innerHTML = innerHtml;
                document.body.appendChild(wrap);
            }
            if (window.lucide) lucide.createIcons({ root: $('galleryStackManageModal') });
            if (missingThumbItems.length > 0) {
                let cIdx = 0;
                const loadNext = async () => {
                    while (cIdx < missingThumbItems.length) {
                        const modalEl = $('galleryStackManageModal');
                        if (!modalEl) return;
                        const it = missingThumbItems[cIdx++];
                        try {
                            const src = await getLowResThumbUrlAsync(it);
                            if (src) {
                                const imgEl = modalEl.querySelector(`img[data-stack-thumb-id="${CSS.escape(String(it.id))}"]`);
                                if (imgEl) imgEl.src = src;
                            }
                        } catch (_) {}
                    }
                };
                for (let w = 0; w < Math.min(4, missingThumbItems.length); w++) loadNext();
            }
        };

        window.closeGalleryStackManageModal = () => {
            $('galleryStackManageModal')?.remove();
            window._activeStackManageIds = [];
        };

        window.refreshGalleryStackManageModalIfOpen = () => {
            if (!$('galleryStackManageModal') || !Array.isArray(window._activeStackManageIds) || !window._activeStackManageIds.length) return;
            window.openGalleryStackManageModal(window._activeStackManageIds);
        };

        window.confirmDeleteSingleStackPhoto = (id, e) => {
            if (e) e.stopPropagation();
            const item = (galleryItems || []).find(x => String(x.id) === String(id));
            const label = item ? `「${item.title || '無標題'}」（${item.time || '12:00'}）` : '這張相片';
            window.showConfirm('刪除單張相片', `確定只將 ${label} 移至還原清單嗎？（同疊其餘相片不受影響）`, async () => {
                await window.deleteGalleryItem(id);
            });
        };

        window.onStackPhotoClick = (stackId, itemId, e) => {
            if (window.isGallerySelectMode) return;
            if (e) e.stopPropagation();
            const card = document.getElementById(`stack-card-${stackId}`);
            if (!card) return;
            if (!card.classList.contains('is-fanned')) {
                window.openGalleryStackFan(stackId);
            } else {
                window.closeAllGalleryFans();
                window.viewHdImage(itemId, e);
            }
        };

        if (!window._galleryFanOutsideClickBound) {
            window._galleryFanOutsideClickBound = true;
            document.addEventListener('click', (e) => {
                if (window._activeFanStackId && !e.target.closest('.gallery-stack-card')) {
                    window.closeAllGalleryFans();
                }
            });

            let _fanMoveRaf = null;
            const handleFanPhotoMove = (e) => {
                if (!window._activeFanStackId || _fanMoveRaf) return;
                const cx = e.clientX;
                const cy = e.clientY;
                const target = e.target;
                _fanMoveRaf = requestAnimationFrame(() => {
                    _fanMoveRaf = null;
                    if (!window._activeFanStackId) return;
                    const activeCard = document.getElementById(`stack-card-${window._activeFanStackId}`);
                    if (!activeCard) return;
                    const targetEl = (e.pointerType === 'touch' && typeof cx === 'number')
                        ? document.elementFromPoint(cx, cy)
                        : target;
                    const fanItem = targetEl?.closest?.('.stack-fan-item');
                    if (fanItem && activeCard.contains(fanItem)) {
                        window.resetGalleryFanTimer(window._activeFanStackId);
                    }
                });
            };
            document.addEventListener('pointermove', handleFanPhotoMove, { passive: true });
        }

        window.toggleSelectAllGallery = () => {
            const query = ($('gallerySearchInput')?.value || '').trim().toLowerCase();
            const currentItems = galleryItems.filter(item => {
                if (item.isDeleted) return false;
                const normCat = item.category === '收工' ? '提早收工' : (item.category === '開工-雞相' ? '營業相' : item.category);
                if (currentGalleryCategory === '全部') {
                } else if (currentGalleryCategory === '未導出') {
                    if (item.isExported) return false;
                } else if (normCat !== currentGalleryCategory) {
                    return false;
                }
                if (query) {
                    const t = (item.title || '').toLowerCase();
                    const tm = (item.time || '').toLowerCase();
                    const cat = (normCat || '').toLowerCase();
                    const dispCat = (window._getGalleryDisplayCat ? window._getGalleryDisplayCat(item) : '').toLowerCase();
                    const cleanQ = query.replace(/^(?:1-|[rj]-?)/i, '').replace(/^0+/, '');
                    const cleanT = t.replace(/^(?:1-|[rj]-?)/i, '').replace(/^0+/, '');
                    const matchTitle = t.includes(query) || (cleanQ && cleanT.includes(cleanQ));
                    const matchTime = tm.includes(query);
                    const matchCat = cat.includes(query) || dispCat.includes(query);
                    if (!matchTitle && !matchTime && !matchCat) return false;
                }
                return true;
            });
            const allSelected = currentItems.length > 0 && currentItems.every(i => window.selectedGalleryIds.has(i.id));
            if (allSelected) {
                currentItems.forEach(i => window.selectedGalleryIds.delete(i.id));
            } else {
                currentItems.forEach(i => window.selectedGalleryIds.add(i.id));
            }
            window.updateGallerySelectionUI();
        };

        window.updateGallerySelectionUI = () => {
            const countEl = $('selectedCountText');
            if (countEl) countEl.textContent = window.selectedGalleryIds.size;
            document.querySelectorAll('.gallery-item-card').forEach(card => {
                const ids = (card.dataset.ids || card.dataset.id || '').split(',').filter(Boolean);
                const isChecked = ids.length > 0 && ids.every(id => window.selectedGalleryIds.has(id));
                const chkBox = card.querySelector('.gallery-chk-box');
                if (chkBox) chkBox.checked = isChecked;
                if (card.dataset.hasAuditWarn !== '1') {
                    card.classList.toggle('ring-2', isChecked);
                    card.classList.toggle('ring-blue-500', isChecked);
                }
            });
        };

// 按需延遲載入圖庫子模組（核對匯出、批次上傳均於點擊時才載入）
window._uploadQueue = window._uploadQueue || [];
const _makeGalleryLazy = (modPath, fnName) => {
    const stub = async (...args) => {
        if (typeof window.ensureLazyModule === 'function') {
            try { await window.ensureLazyModule(modPath); } catch (_) { return; }
        }
        if (typeof window[fnName] === 'function' && window[fnName] !== stub) {
            return window[fnName](...args);
        }
    };
    stub._isLazyStub = true;
    return stub;
};
window.exportAllGalleryImages = _makeGalleryLazy('js/gallery-audit-export.js', 'exportAllGalleryImages');
window.confirmCheckGalleryStalls = _makeGalleryLazy('js/gallery-audit-export.js', 'confirmCheckGalleryStalls');
window.openStallAuditResultModal = _makeGalleryLazy('js/gallery-audit-export.js', 'openStallAuditResultModal');
window.exportGalleryExcelCSV = _makeGalleryLazy('js/gallery-audit-export.js', 'exportGalleryExcelCSV');
window.openUploadBatchModal = _makeGalleryLazy('js/gallery-upload.js', 'openUploadBatchModal');
window.enqueueGalleryUploads = _makeGalleryLazy('js/gallery-upload.js', 'enqueueGalleryUploads');
window.resumeBatchUploadQueue = _makeGalleryLazy('js/gallery-upload.js', 'resumeBatchUploadQueue');
window.retryFailedGalleryUploads = _makeGalleryLazy('js/gallery-upload.js', 'retryFailedGalleryUploads');
window.removeIdsFromUploadQueue = _makeGalleryLazy('js/gallery-upload.js', 'removeIdsFromUploadQueue');
window.persistUploadQueueSafe = _makeGalleryLazy('js/gallery-upload.js', 'persistUploadQueueSafe');
        window._lastRenderFingerprint = '';
        window._lastRenderCategory = '';

        window.getGalleryCategoryBadgeClass = (cat) => {
            switch (cat) {
                case '提早收工':
                case '收工':
                    return 'bg-yellow-100 text-yellow-900 border-yellow-400';
                case '清潔':
                    return 'bg-sky-100 text-sky-800 border-sky-400';
                case '營業相':
                    return 'bg-emerald-100 text-emerald-800 border-emerald-400';
                case '開工-雞相':
                    return 'bg-purple-100 text-purple-800 border-purple-400';
                case '返豬相':
                    return 'bg-rose-100 text-rose-800 border-rose-400';
                default:
                    return 'bg-slate-100 text-slate-700 border-slate-300';
            }
        };

        window.toggleGallerySidebar = (forceState) => {
            const wrapper = $('gallerySidebarWrapper');
            const strip = $('gallerySidebarTriggerStrip');
            const collapseBtn = $('gallerySidebarCollapseBtn');
            if (!wrapper) return;

            const isClosed = wrapper.classList.contains('hidden');
            const shouldOpen = forceState !== undefined ? forceState : isClosed;

            if (shouldOpen) {
                if (strip) strip.classList.add('hidden');
                wrapper.classList.remove('hidden');
                if (collapseBtn) collapseBtn.classList.replace('hidden', 'flex');
            } else {
                if (collapseBtn) collapseBtn.classList.replace('flex', 'hidden');
                wrapper.classList.add('hidden');
                if (strip) strip.classList.remove('hidden');
            }
        };

        window.setGalleryCategory = (cat) => {
            if (!_requireGalleryAccess()) return;
            currentGalleryCategory = cat;
            window._lastRenderCategory = '';    // 重置分類快取讓按鈕變色
            window._lastRenderFingerprint = ''; // 重置指紋即時過濾照片
            window.renderGallery();
        };

        window.jumpToGalleryCategory = (cat, presetSearch = '') => {
            if (!_requireGalleryAccess()) return;
            const mapped = cat === '收工' ? '提早收工'
                : (cat === '上午測溫' || cat === '下午測溫') ? '測溫相'
                : (cat === '清潔相') ? '清潔'
                : (cat === '開工-雞相' && !galleryCategories.includes('開工-雞相')) ? '營業相'
                : cat;
            const targetCat = (mapped && galleryCategories.includes(mapped)) ? mapped : '全部';
            const searchInp = $('gallerySearchInput');
            if (searchInp) searchInp.value = presetSearch || '';
            $('gallerySearchClearBtn')?.classList.toggle('hidden', !presetSearch);
            currentGalleryCategory = targetCat;
            window._lastRenderCategory = '';
            window._lastRenderFingerprint = '';
            window.switchTab('gallery');
        };


        window._gallerySearchTimer = null;
        window.debouncedRenderGallery = () => {
            clearTimeout(window._gallerySearchTimer);
            window._gallerySearchTimer = setTimeout(() => window.renderGallery(), 150);
        };

        window._getGalleryDisplayCat = (item) => {
            const isMorningChicken = /^J-?/i.test((item.title || '').trim()) && ((item.time || '12:00') < '12:00') && (item.category === '營業相' || item.category === '開工-雞相');
            let cat = isMorningChicken ? '開工-雞相' : ((item.category === '收工' ? '提早收工' : (item.category === '未分類' || !item.category ? '全部' : item.category)));
            if (item.category === '測溫相' || (item.title && item.title.includes('測溫'))) {
                const h = parseInt((item.time || '12:00').split(':')[0], 10);
                cat = h < 12 ? '上午測溫' : '下午測溫';
            }
            return cat;
        };

        window._getGalleryFilteredItems = (queryOverride = null) => {
            const query = queryOverride !== null ? queryOverride : (($('gallerySearchInput')?.value || '').trim().toLowerCase());
            const filtered = galleryItems.filter(item => {
                if (item.isDeleted) return false;
                const normCat = item.category === '收工' ? '提早收工' : (item.category === '開工-雞相' ? '營業相' : item.category);
                if (currentGalleryCategory === '全部') {
                } else if (currentGalleryCategory === '未導出') {
                    if (item.isExported) return false;
                } else if (normCat !== currentGalleryCategory) {
                    return false;
                }
                if (query) {
                    const t = (item.title || '').toLowerCase();
                    const tm = (item.time || '').toLowerCase();
                    const cat = (normCat || '').toLowerCase();
                    const dispCat = (window._getGalleryDisplayCat ? window._getGalleryDisplayCat(item) : '').toLowerCase();
                    const cleanQ = query.replace(/^(?:1-|[rj]-?)/i, '').replace(/^0+/, '');
                    const cleanT = t.replace(/^(?:1-|[rj]-?)/i, '').replace(/^0+/, '');
                    const matchTitle = t.includes(query) || (cleanQ && cleanT.includes(cleanQ));
                    const matchTime = tm.includes(query);
                    const matchCat = cat.includes(query) || dispCat.includes(query);
                    if (!matchTitle && !matchTime && !matchCat) return false;
                }
                return true;
            });
            filtered.sort((a, b) => {
                const timeCompare = (b.time || '00:00').localeCompare(a.time || '00:00');
                if (timeCompare !== 0) return timeCompare;
                return (b.createdAt || 0) - (a.createdAt || 0) || (b.id || '').localeCompare(a.id || '');
            });
            return { filtered, query };
        };

        window._getGalleryItemUploadState = (itemId) => {
            const idStr = String(itemId || '');
            if (!idStr) return '';
            const qItem = (window._uploadQueue || []).find(q => q && String(q.tempId || q.id || '') === idStr);
            if (qItem) return qItem._uploadFailed ? 'failed' : 'pending';
            if (window._galleryPendingWriteIds && window._galleryPendingWriteIds.has(idStr)) return 'pending';
            return '';
        };

        window.updateGalleryUploadStatusBanner = () => {
            const banner = $('galleryUploadStatusBanner');
            if (!banner) return;
            const q = Array.isArray(window._uploadQueue) ? window._uploadQueue.filter(Boolean) : [];
            const failedItems = q.filter(x => x._uploadFailed);
            const queuedPending = q.filter(x => !x._uploadFailed);
            const queuedIdSet = new Set(q.map(x => String(x.tempId || x.id || '')));
            let firestorePendingCount = 0;
            if (window._galleryPendingWriteIds instanceof Set) {
                window._galleryPendingWriteIds.forEach(id => {
                    if (!queuedIdSet.has(String(id))) firestorePendingCount++;
                });
            }
            const totalPending = queuedPending.length + firestorePendingCount;
            if (failedItems.length === 0 && totalPending === 0) {
                banner.classList.add('hidden');
                banner.innerHTML = '';
                return;
            }
            banner.classList.remove('hidden');
            if (failedItems.length > 0) {
                banner.className = 'px-2.5 py-1.5 border-b border-rose-200 bg-rose-50 text-rose-800 flex items-center justify-between gap-2 text-[11px] font-black shrink-0 z-20';
                banner.innerHTML = `
                    <span class="truncate">⚠️ 有 ${failedItems.length} 張相片未上傳至雲端（目前僅自己可見）${totalPending > 0 ? ` · 另有 ${totalPending} 張同步中` : ''}</span>
                    <button type="button" onclick="window.retryFailedGalleryUploads()" class="shrink-0 px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-black active:scale-95 shadow-2xs">重新上傳</button>`;
            } else {
                banner.className = 'px-2.5 py-1.5 border-b border-amber-200 bg-amber-50 text-amber-800 flex items-center justify-between gap-2 text-[11px] font-black shrink-0 z-20';
                const statusLabel = !navigator.onLine
                    ? `📡 離線中：尚有 ${totalPending} 張相片待同步（其他人暫時看不到）`
                    : (window.isUploading
                        ? `⏳ 正在同步 ${totalPending} 張相片至雲端（完成前請勿立即關閉）...`
                        : `⏳ 尚有 ${totalPending} 張相片等待同步至雲端（其他人暫時看不到）`);
                banner.innerHTML = `
                    <span class="truncate">${statusLabel}</span>
                    ${!window.isUploading ? `<button type="button" onclick="window.retryFailedGalleryUploads()" class="shrink-0 px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-black active:scale-95 shadow-2xs">立即同步</button>` : ''}`;
            }
        };

        window._computeGalleryFingerprint = (filteredOverride = null, queryOverride = null) => {
            let filtered = filteredOverride;
            let query = queryOverride;
            if (!filtered) {
                const res = window._getGalleryFilteredItems();
                filtered = res.filtered;
                query = res.query;
            }
            return JSON.stringify({
                cat: currentGalleryCategory,
                query: query || '',
                items: filtered.map(i => `${i.id}_${i.title}_${i.time}_${i.category}_${i.updatedAt || 0}_${i.isExported || false}_${window._getGalleryItemUploadState(i.id)}`)
            });
        };

        window._tryPatchStandaloneGalleryCard = (item, oldTime) => {
            const grid = $('galleryGrid');
            if (!grid || !item || currentGalleryCategory === '清潔') return false;
            if ((oldTime || '12:00') !== (item.time || '12:00')) return false;
            const safeIdSel = (window.CSS && CSS.escape) ? CSS.escape(String(item.id)) : String(item.id).replace(/"/g, '\\"');
            const card = grid.querySelector(`.gallery-item-card:not(.gallery-stack-card)[data-ids="${safeIdSel}"]`);
            if (!card) return false;

            const { filtered, query } = window._getGalleryFilteredItems();
            if (!filtered.some(x => String(x.id) === String(item.id))) return false;

            const newDisplayCat = window._getGalleryDisplayCat(item);
            const cleanTitle = (item.title || '').trim();
            if (cleanTitle) {
                const newGKey = `${newDisplayCat}__${cleanTitle.toUpperCase()}`;
                const collides = filtered.some(x => String(x.id) !== String(item.id) && (x.title || '').trim() && `${window._getGalleryDisplayCat(x)}__${(x.title || '').trim().toUpperCase()}` === newGKey);
                if (collides) return false;
            }

            const titleEl = card.querySelector('[data-gallery-title-text]');
            if (titleEl) {
                titleEl.textContent = item.title || '無標題';
                const isTemp = (item.title && item.title.includes('測溫')) || item.category === '測溫相';
                titleEl.classList.toggle('text-[10px]', !!isTemp);
                titleEl.classList.toggle('text-[12px]', !isTemp);
            }
            const timeEl = card.querySelector('[data-gallery-time-text]');
            if (timeEl) timeEl.textContent = item.time || '12:00';
            const imgEl = card.querySelector(`#gallery-img-${safeIdSel}`);
            if (imgEl) imgEl.alt = item.title || '圖片';
            const pillEl = card.querySelector('[data-gallery-cat-pill]');
            const pillTextEl = card.querySelector('[data-gallery-cat-text]');
            if (pillEl) {
                const catColorClass = window.getGalleryCategoryBadgeClass(newDisplayCat);
                pillEl.className = `inline-flex items-center justify-center h-[22px] text-[12px] font-black px-1.5 rounded-md border leading-none ${window.isGallerySelectMode ? 'max-w-[95px] ml-auto' : 'w-full text-center'} ${catColorClass}`;
            }
            if (pillTextEl) pillTextEl.textContent = newDisplayCat;

            window._lastRenderFingerprint = window._computeGalleryFingerprint(filtered, query);
            return true;
        };

        window.renderGallery = async () => {
            const sidebar = $('gallerySidebar'), grid = $('galleryGrid');
            if (!sidebar || !grid) return;
            if (!_canAccessGallery()) {
                grid.innerHTML = '';
                return;
            }

            const catListSig = galleryCategories.join('|');
            if (window._lastRenderCategory !== currentGalleryCategory || sidebar.dataset.catListSig !== catListSig) {
                window._lastRenderCategory = currentGalleryCategory;
                if (sidebar.dataset.catListSig === catListSig && sidebar.querySelector('[data-gallery-cat]')) {
                    sidebar.querySelectorAll('[data-gallery-cat]').forEach(btn => {
                        const isAct = btn.getAttribute('data-gallery-cat') === currentGalleryCategory;
                        btn.className = `w-full text-center py-1.5 px-0.5 text-[13px] font-black rounded-md transition-colors truncate ${isAct ? 'bg-blue-500 text-white' : 'text-slate-700 hover:bg-slate-200'}`;
                    });
                } else {
                    sidebar.dataset.catListSig = catListSig;
                    const normalCats = galleryCategories.filter(c => c !== '未導出');
                    const hasUnexported = galleryCategories.includes('未導出');
                    const renderCatBtn = (cat) => `<button data-gallery-cat="${window.escAttr(cat)}" onclick="window.setGalleryCategory('${window.jsAttr(cat)}')" class="w-full text-center py-1.5 px-0.5 text-[13px] font-black rounded-md transition-colors truncate ${currentGalleryCategory === cat ? 'bg-blue-500 text-white' : 'text-slate-700 hover:bg-slate-200'}">${window.esc(cat)}</button>`;
                    sidebar.innerHTML = `
                        <div class="p-1.5 border-b border-slate-200 w-full flex justify-between items-center bg-slate-100">
                            <span class="text-[12px] font-black text-slate-600">分類</span>
                            <button onclick="window.openCategoryManager()" class="text-slate-400 hover:text-blue-500 p-0.5"><i data-lucide="settings" class="w-3.5 h-3.5"></i></button>
                        </div>
                        ${normalCats.map(renderCatBtn).join('')}
                        ${hasUnexported ? `<div class="w-full border-t border-slate-300/80 my-1"></div>${renderCatBtn('未導出')}` : ''}`;
                    window.safeCreateIcons({ root: sidebar });
                }
            }

            const { filtered, query } = window._getGalleryFilteredItems();
            window.updateGalleryUploadStatusBanner?.();
            const currentFingerprint = window._computeGalleryFingerprint(filtered, query);

            if (window._lastRenderFingerprint === currentFingerprint && grid.children.length > 0) {
                window.applyGallerySelectModeUI?.();
                window.retryMissingGalleryThumbs?.();
                return;
            }
            const myRenderSeq = (window._galleryRenderSeq = (window._galleryRenderSeq || 0) + 1);

            const missingThumbKeys = [];
            filtered.forEach(i => {
                const k = `thumb_${i.id}_v_${window.getGalleryImgVer(i)}`;
                if (!thumbImageCache.has(k)) {
                    if (i.thumb && typeof i.thumb === 'string' && i.thumb.startsWith('data:image/')) {
                        thumbImageCache.set(k, i.thumb);
                    } else {
                        missingThumbKeys.push(k);
                    }
                }
            });
            if (missingThumbKeys.length > 0) {
                try {
                    const dbInst = await openIDB();
                    await new Promise((resolve) => {
                        const tx = dbInst.transaction(IDB_STORE, 'readonly');
                        const store = tx.objectStore(IDB_STORE);
                        missingThumbKeys.forEach(k => {
                            const req = store.get(k);
                            req.onsuccess = () => { if (req.result) thumbImageCache.set(k, req.result); };
                        });
                        tx.oncomplete = () => resolve();
                        tx.onerror = () => resolve();
                        tx.onabort = () => resolve();
                    });
                } catch (e) {}
            }
            if (myRenderSeq !== window._galleryRenderSeq) return;
            window._lastRenderFingerprint = currentFingerprint;

            window.ensurePersistentCameraInput();
            const cameraSlotHtml = `
                <label id="galleryCameraSlot" for="persistentGalleryCameraInput" onclick="window.preparePersistentCameraInput()" class="${window.isGallerySelectMode ? 'hidden' : ''} relative group bg-white/80 hover:bg-blue-50/60 border-2 border-dashed border-blue-300 hover:border-blue-500 rounded-xl overflow-hidden shadow-xs flex flex-col items-center justify-center cursor-pointer min-h-[125px] h-full active:scale-95 transition-all p-1">
                    <div class="w-9 h-9 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center mb-1 group-hover:scale-110 transition-transform">
                        <i data-lucide="camera" class="w-5 h-5"></i>
                    </div>
                    <span class="text-[14px] font-black text-slate-800 tracking-wide">拍照記錄</span>
                </label>`;

const fallbackSvg = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100' fill='%23e2e8f0'><rect width='100' height='100'/></svg>";
            const getItemDisplayCat = window._getGalleryDisplayCat;

            const groupMap = new Map();
            filtered.forEach(item => {
                const normCat = getItemDisplayCat(item);
                const cleanTitle = (item.title || '').trim();
                const gKey = cleanTitle ? `${normCat}__${cleanTitle.toUpperCase()}` : `single__${item.id}`;
                if (!groupMap.has(gKey)) groupMap.set(gKey, []);
                groupMap.get(gKey).push(item);
            });
            const groupedList = Array.from(groupMap.values()).map(groupItems => {
                if (groupItems.length <= 1) return groupItems;
                // 改為最新相片排在最上層，避免同事剛傳的新圖（如返豬相／測溫相／同檔號）被壓在最底層看不到
                return [...groupItems].sort((a, b) => {
                    const timeCompare = (b.time || '00:00').localeCompare(a.time || '00:00');
                    if (timeCompare !== 0) return timeCompare;
                    return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0) || (b.id || '').localeCompare(a.id || '');
                });
            });

            const renderedCards = groupedList.map((groupItems, groupIdx) => {
                const topItem = groupItems[0];
                const displayCat = getItemDisplayCat(topItem);
                const catColorClass = window.getGalleryCategoryBadgeClass(displayCat);

                if (groupItems.length === 1) {
                    const i = topItem;
                    const tVerKey = `thumb_${i.id}_v_${window.getGalleryImgVer(i)}`;
                    const thumbSrc = thumbImageCache.get(tVerKey) || (i.thumb && i.thumb.startsWith('data:image/') ? (thumbImageCache.set(tVerKey, i.thumb), i.thumb) : '');
                    const safeTitleEscaped = window.jsAttr(i.title || '圖片');
                    const isSelected = window.selectedGalleryIds.has(i.id);
                    const exportedCheck = i.isExported 
                        ? `<span class="ml-1 inline-flex items-center text-emerald-600 font-black text-[12px] leading-none shrink-0 select-none" title="已成功導出">✔</span>` 
                        : '';
                    const auditWarn = window._stallAuditWarnings?.[i.id];
                    const uploadState = window._getGalleryItemUploadState(i.id);
                    const cardBorderCls = auditWarn
                        ? 'border-2 border-rose-500 ring-2 ring-rose-300/80 shadow-md'
                        : (uploadState === 'failed'
                            ? 'border-2 border-rose-400 ring-1 ring-rose-200'
                            : (uploadState === 'pending'
                                ? 'border-2 border-amber-400'
                                : `border border-slate-200 ${isSelected ? 'ring-2 ring-blue-500' : ''}`));
                    const warnBadgeHtml = auditWarn
                        ? `<div onclick="event.stopPropagation(); window.openStallAuditResultModal()" class="absolute top-1 left-1 right-1 z-20 bg-rose-600/95 text-white text-[10px] font-black px-1.5 py-0.5 rounded shadow-md truncate text-center cursor-pointer animate-pulse" title="點擊查看異常詳情">⚠️ 疑誤: ${window.esc(auditWarn.suggested || '未辨識')}</div>`
                        : '';
                    const uploadBadgeHtml = uploadState === 'failed'
                        ? `<button type="button" onclick="event.stopPropagation(); window.retryFailedGalleryUploads('${window.jsAttr(i.id)}')" class="absolute top-1 right-1 z-20 bg-rose-600/95 hover:bg-rose-700 text-white text-[10px] font-black px-1.5 py-0.5 rounded shadow-md cursor-pointer active:scale-95" title="此相片僅存於本機，點擊重新上傳">⚠️ 未上傳・重試</button>`
                        : (uploadState === 'pending'
                            ? `<span class="absolute top-1 right-1 z-20 bg-amber-500/95 text-white text-[10px] font-black px-1.5 py-0.5 rounded shadow-md pointer-events-none animate-pulse" title="正在同步到雲端，完成後其他人即可看見">⏳ 同步中</span>`
                            : '');

                    return `
                        <div data-id="${i.id}" data-ids="${i.id}" ${auditWarn ? 'data-has-audit-warn="1"' : ''}
                             onclick="if(window.isGallerySelectMode){window.toggleSelectGalleryItem('${i.id}', event);}"
                             class="gallery-item-card relative group bg-white ${cardBorderCls} rounded-xl overflow-hidden shadow-xs flex flex-col transition-all cursor-pointer">
                            ${warnBadgeHtml}
                            <div class="px-1 py-0.5 bg-slate-50 border-b border-slate-100 flex justify-between items-center select-none"
                                 onclick="if(window.isGallerySelectMode){window.toggleSelectGalleryItem('${i.id}', event);}">
                                <input type="checkbox" class="gallery-chk-box w-4 h-4 rounded text-blue-600 cursor-pointer pointer-events-none ${window.isGallerySelectMode ? '' : 'hidden'}" ${isSelected ? 'checked' : ''}>
                                <span data-gallery-cat-pill class="inline-flex items-center justify-center h-[22px] text-[12px] font-black px-1.5 rounded-md border leading-none ${window.isGallerySelectMode ? 'max-w-[95px] ml-auto' : 'w-full text-center'} ${catColorClass}">
                                    <span data-gallery-cat-text class="truncate">${window.esc(displayCat)}</span>${exportedCheck}
                                </span>
                            </div>
                            <div class="w-full h-20 sm:h-24 bg-slate-100 overflow-hidden relative cursor-pointer" 
                                 onclick="if(!window.isGallerySelectMode){window.viewHdImage('${i.id}', event);}">
                                <img id="gallery-img-${i.id}"
                                     data-item-id="${i.id}"
                                     data-thumb-loaded="${thumbSrc ? '1' : '0'}"
                                     src="${thumbSrc || fallbackSvg}"
                                     loading="lazy" 
                                     decoding="async" 
                                     draggable="${!window.isGallerySelectMode}" 
                                     ondragstart="window.handleImageDragStart(event, '${safeTitleEscaped}')"
                                     onerror="if(this.dataset.retried||(window._galleryQuotaBlockedUntil&&Date.now()<window._galleryQuotaBlockedUntil))return; this.dataset.retried='1'; setTimeout(async () => { const retrySrc = await window.getLowResThumbUrlAsync({ id: '${window.jsAttr(i.id)}', chunkCount: ${Number(i.chunkCount) || 4}, createdAt: ${Number(i.createdAt) || 0}, updatedAt: ${Number(i.updatedAt) || 0}, imgVersion: ${Number(i.imgVersion) || 0} }); if (retrySrc && retrySrc !== this.src) this.src = retrySrc; }, 1200);"
                                     class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                     alt="${window.esc(i.title || '圖片')}">
                                ${thumbSrc ? '' : window.buildGalleryProgressRingHtml(i.id)}
                                ${uploadBadgeHtml}
                                <span data-gallery-time-text class="absolute bottom-1 left-1 z-10 text-[11px] font-mono font-black text-slate-700 bg-white/95 border border-slate-200/80 px-1 py-0.5 rounded shadow-xs tracking-tighter leading-none pointer-events-none">${window.esc(i.time || '12:00')}</span>
                            </div>
                            <div class="px-1.5 h-[24px] flex items-center justify-center bg-white border-t border-slate-100 hover:bg-slate-50 transition-colors cursor-pointer" onclick="if(!window.isGallerySelectMode){window.openEditGalleryModal('${i.id}', event);}" title="點擊修改內容">
                                <span data-gallery-title-text class="${((i.title && i.title.includes('測溫')) || i.category === '測溫相') ? 'text-[10px]' : 'text-[12px]'} font-black text-slate-900 truncate w-full text-center hover:text-blue-600 leading-tight pointer-events-none">${window.esc(i.title || '無標題')}</span>
                            </div>
                        </div>`;
                }

                const groupIdsStr = groupItems.map(it => it.id).join(',');
                const isAllSelected = groupItems.every(it => window.selectedGalleryIds.has(it.id));
                const exportedCount = groupItems.filter(it => it.isExported).length;
                const exportedCheck = exportedCount === groupItems.length
                    ? `<span class="ml-1 inline-flex items-center text-emerald-600 font-black text-[12px] leading-none shrink-0 select-none" title="整疊皆已導出">✔</span>`
                    : (exportedCount > 0 ? `<span class="ml-1 inline-flex items-center text-emerald-600 font-black text-[10px] leading-none shrink-0 select-none" title="部分已導出">${exportedCount}/${groupItems.length}✔</span>` : '');

                const groupAuditWarn = groupItems.map(it => window._stallAuditWarnings?.[it.id]).find(Boolean);
                const groupUploadStates = groupItems.map(it => window._getGalleryItemUploadState(it.id));
                const groupHasFailed = groupUploadStates.includes('failed');
                const groupHasPending = groupUploadStates.includes('pending');
                const cardBorderCls = groupAuditWarn
                    ? 'border-2 border-rose-500 ring-2 ring-rose-300/80 shadow-md'
                    : (groupHasFailed
                        ? 'border-2 border-rose-400 ring-1 ring-rose-200'
                        : (groupHasPending
                            ? 'border-2 border-amber-400'
                            : `border border-slate-200 ${isAllSelected ? 'ring-2 ring-blue-500' : ''}`));
                const auditBadgePart = groupAuditWarn
                    ? `<div onclick="event.stopPropagation(); window.openStallAuditResultModal()" class="stack-count-badge absolute top-1 left-1 right-1 z-50 bg-rose-600/95 text-white text-[10px] font-black px-1.5 py-0.5 rounded shadow-md truncate text-center cursor-pointer animate-pulse transition-opacity duration-200" title="點擊查看異常詳情">⚠️ 疑誤: ${window.esc(groupAuditWarn.suggested || '未辨識')}</div>`
                    : '';
                const syncBadgePart = groupHasFailed
                    ? `<button type="button" onclick="event.stopPropagation(); window.retryFailedGalleryUploads()" class="stack-count-badge absolute ${groupAuditWarn ? 'top-6' : 'top-1'} left-1 z-50 bg-rose-600/95 hover:bg-rose-700 text-white text-[10px] font-black px-1.5 py-0.5 rounded shadow-md cursor-pointer active:scale-95" title="疊加中有相片未上傳雲端，點擊重試">⚠️ 未上傳・重試</button>`
                    : (groupHasPending
                        ? `<span class="stack-count-badge absolute ${groupAuditWarn ? 'top-6' : 'top-1'} left-1 z-50 bg-amber-500/95 text-white text-[10px] font-black px-1.5 py-0.5 rounded shadow-md pointer-events-none animate-pulse">⏳ 同步中</span>`
                        : '');
                const warnBadgeHtml = `${auditBadgePart}${syncBadgePart}`;

                const stackId = `stack_${groupIdx}`;
                const colPos = (1 + groupIdx) % 3;
                const n = groupItems.length;
                const totalSpan = Math.min((n - 1) * 46, 190);
                const stepX = n > 1 ? totalSpan / (n - 1) : 0;
                const startX = colPos === 0 ? 10 : (colPos === 2 ? -totalSpan - 10 : -totalSpan / 2);

                const fanItemsHtml = groupItems.map((item, idx) => {
                    const tVerKey = `thumb_${item.id}_v_${window.getGalleryImgVer(item)}`;
                    const thumbSrc = thumbImageCache.get(tVerKey) || (item.thumb && item.thumb.startsWith('data:image/') ? (thumbImageCache.set(tVerKey, item.thumb), item.thumb) : '');
                    const safeTitleEscaped = window.jsAttr(item.title || '圖片');
                    const fx = Math.round(startX + idx * stepX);
                    const normPos = n > 1 ? ((idx / (n - 1)) * 2 - 1) : 0;
                    const fr = (normPos * Math.min(18, n * 4.5)).toFixed(1);
                    const fy = Math.round((normPos * normPos) * 10 - 6);
                    const zIdx = Math.max(5, 40 - idx);

                    return `
                        <div class="stack-fan-item cursor-pointer"
                             data-stack-idx="${idx}"
                             style="--fx:${fx}px; --fy:${fy}px; --fr:${fr}deg; z-index:${zIdx};"
                             onclick="window.onStackPhotoClick('${stackId}', '${item.id}', event)">
                            <img id="gallery-img-${item.id}"
                                 data-item-id="${item.id}"
                                 data-thumb-loaded="${thumbSrc ? '1' : '0'}"
                                 src="${thumbSrc || fallbackSvg}"
                                 loading="lazy"
                                 decoding="async"
                                 draggable="${!window.isGallerySelectMode}"
                                 ondragstart="window.handleImageDragStart(event, '${safeTitleEscaped}')"
                                 onerror="if(this.dataset.retried||(window._galleryQuotaBlockedUntil&&Date.now()<window._galleryQuotaBlockedUntil))return; this.dataset.retried='1'; setTimeout(async () => { const retrySrc = await window.getLowResThumbUrlAsync({ id: '${window.jsAttr(item.id)}', chunkCount: ${Number(item.chunkCount) || 4}, createdAt: ${Number(item.createdAt) || 0}, updatedAt: ${Number(item.updatedAt) || 0}, imgVersion: ${Number(item.imgVersion) || 0} }); if (retrySrc && retrySrc !== this.src) this.src = retrySrc; }, 1200);"
                                 class="w-full h-full object-cover pointer-events-none"
                                 alt="${window.esc(item.title || '圖片')}">
                            ${thumbSrc ? '' : window.buildGalleryProgressRingHtml(item.id)}
                            <span class="absolute bottom-0.5 left-0.5 z-10 text-[10px] font-mono font-black text-slate-700 bg-white/95 border border-slate-200/80 px-1 py-0.2 rounded shadow-xs tracking-tighter leading-none pointer-events-none">${window.esc(item.time || '12:00')}</span>
                        </div>`;
                }).join('');

                return `
                    <div id="stack-card-${stackId}"
                         data-id="${topItem.id}"
                         data-ids="${groupIdsStr}" ${groupAuditWarn ? 'data-has-audit-warn="1"' : ''}
                         onclick="if(window.isGallerySelectMode){window.toggleSelectGalleryGroup('${groupIdsStr}', event);}"
                         class="gallery-item-card gallery-stack-card relative group bg-white ${cardBorderCls} rounded-xl overflow-visible shadow-xs flex flex-col transition-all cursor-pointer">
                        ${warnBadgeHtml}
                        <div class="px-1 py-0.5 bg-slate-50 border-b border-slate-100 rounded-t-xl flex justify-between items-center select-none"
                             onclick="if(window.isGallerySelectMode){window.toggleSelectGalleryGroup('${groupIdsStr}', event);}">
                            <input type="checkbox" class="gallery-chk-box w-4 h-4 rounded text-blue-600 cursor-pointer pointer-events-none ${window.isGallerySelectMode ? '' : 'hidden'}" ${isAllSelected ? 'checked' : ''}>
                            <span data-gallery-cat-pill class="inline-flex items-center justify-center h-[22px] text-[12px] font-black px-1.5 rounded-md border leading-none ${window.isGallerySelectMode ? 'max-w-[95px] ml-auto' : 'w-full text-center'} ${catColorClass}">
                                <span data-gallery-cat-text class="truncate">${window.esc(displayCat)}</span>${exportedCheck}
                            </span>
                        </div>
                        <div class="w-full h-20 sm:h-24 bg-slate-100/80 overflow-visible relative cursor-pointer"
                             onclick="if(!window.isGallerySelectMode){window.onStackPhotoClick('${stackId}', '${topItem.id}', event);}">
                            ${fanItemsHtml}
                            <span class="stack-count-badge absolute top-1 right-1 z-40 bg-slate-900/85 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full border border-white/60 shadow-sm leading-none transition-opacity duration-200 pointer-events-none">
                                ${n}張
                            </span>
                        </div>
                        <div class="px-1.5 h-[24px] flex items-center justify-center gap-0.5 bg-white border-t border-slate-100 rounded-b-xl hover:bg-indigo-50/70 transition-colors cursor-pointer" onclick="if(!window.isGallerySelectMode){window.openGalleryStackManageModal('${window.jsAttr(groupIdsStr)}', event);}" title="點擊管理這疊 ${n} 張相片（個別修改／刪除）">
                            <span class="${((topItem.title && topItem.title.includes('測溫')) || topItem.category === '測溫相') ? 'text-[10px]' : 'text-[12px]'} font-black text-slate-900 truncate flex-1 text-center hover:text-indigo-600 leading-tight pointer-events-none">${window.esc(topItem.title || '無標題')}</span>
                            <i data-lucide="sliders-horizontal" class="gallery-stack-manage-ico w-3 h-3 text-slate-400 shrink-0 pointer-events-none ${window.isGallerySelectMode ? 'hidden' : ''}"></i>
                        </div>
                    </div>`;
            });

            const overlayHtml = `
                <div id="galleryDragOverlay" class="hidden absolute inset-2 z-30 bg-blue-50/85 border-2 border-dashed border-blue-500 rounded-2xl flex-col items-center justify-center pointer-events-none transition-all duration-200">
                    <div class="w-10 h-10 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center mb-1.5 shadow-xs">
                        <i data-lucide="upload-cloud" class="w-5 h-5"></i>
                    </div>
                    <span class="text-xs font-black text-blue-700 tracking-wide">放開即可上傳圖片</span>
                </div>`;

            if (currentGalleryCategory === '清潔') {
                const fishCards = [];
                const gardenCards = [];
                const otherCards = [];
                groupedList.forEach((groupItems, idx) => {
                    const t = String(groupItems[0]?.title || '').trim();
                    const html = renderedCards[idx];
                    if (/^R[-_\s]?\d/i.test(t) || t.includes('魚檔')) {
                        fishCards.push(html);
                    } else if (/^J[-_\s]?\d/i.test(t) || t.includes('花園仔') || t.includes('雞檔')) {
                        gardenCards.push(html);
                    } else {
                        otherCards.push(html);
                    }
                });
                const cleanSections = [];
                cleanSections.push(`
                    <div class="space-y-1.5">
                        <button type="button" onclick="window.selectGalleryCleanZone('fish')" title="點擊只選取魚檔相片" class="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-lg hover:bg-cyan-50 active:scale-95 transition-all cursor-pointer select-none">
                            <span class="w-1.5 h-3.5 rounded-full bg-cyan-500 shrink-0"></span>
                            <span class="text-[11px] font-black text-cyan-800 tracking-wide">魚檔</span>
                            <span class="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-cyan-100 text-cyan-700">${fishCards.length}</span>
                        </button>
                        <div class="grid grid-cols-3 gap-1.5">${cameraSlotHtml}${fishCards.join('')}</div>
                    </div>`);
                cleanSections.push(`
                    <div class="space-y-1.5 pt-2 border-t border-slate-200/80">
                        <button type="button" onclick="window.selectGalleryCleanZone('garden')" title="點擊只選取花園仔相片" class="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-lg hover:bg-emerald-50 active:scale-95 transition-all cursor-pointer select-none">
                            <span class="w-1.5 h-3.5 rounded-full bg-emerald-500 shrink-0"></span>
                            <span class="text-[11px] font-black text-emerald-800 tracking-wide">花園仔</span>
                            <span class="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-700">${gardenCards.length}</span>
                        </button>
                        <div class="grid grid-cols-3 gap-1.5">${gardenCards.length ? gardenCards.join('') : '<div class="col-span-3 text-center text-[11px] font-bold text-slate-400 py-3">尚無花園仔清潔相片</div>'}</div>
                    </div>`);
                if (otherCards.length) {
                    cleanSections.push(`
                        <div class="space-y-1.5 pt-2 border-t border-slate-200/80">
                            <div class="flex items-center gap-1.5 px-1 pt-0.5">
                                <span class="w-1.5 h-3.5 rounded-full bg-slate-400 shrink-0"></span>
                                <span class="text-[11px] font-black text-slate-700 tracking-wide">其他區域</span>
                                <span class="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-slate-200/80 text-slate-600">${otherCards.length}</span>
                            </div>
                            <div class="grid grid-cols-3 gap-1.5">${otherCards.join('')}</div>
                        </div>`);
                }
                grid.innerHTML = `${overlayHtml}<div class="space-y-2 pb-8">${cleanSections.join('')}</div>`;
            } else {
                grid.innerHTML = `${overlayHtml}<div class="grid grid-cols-3 gap-1.5 pb-8">${cameraSlotHtml}${renderedCards.join('')}</div>`;
            }
            if (window._galleryThumbObserver) {
                window._galleryThumbObserver.disconnect();
                window._galleryThumbObserver = null;
            }
            const needThumbs = filtered.filter(i => !thumbImageCache.has(`thumb_${i.id}_v_${window.getGalleryImgVer(i)}`) && !(i.thumb && i.thumb.startsWith('data:image/')));
            if (needThumbs.length > 0) {
                const needById = new Map(needThumbs.map(i => [String(i.id), i]));
                const lazyQueue = [];
                const enqueuedIds = new Set();
                let activeWorkers = 0;
                const MAX_LAZY_WORKERS = 4;

                const pumpLazyQueue = () => {
                    if (myRenderSeq !== window._galleryRenderSeq) { lazyQueue.length = 0; return; }
                    while (activeWorkers < MAX_LAZY_WORKERS && lazyQueue.length > 0) {
                        if (myRenderSeq !== window._galleryRenderSeq) { lazyQueue.length = 0; break; }
                        const target = lazyQueue.shift();
                        if (!target) continue;
                        activeWorkers++;
                        (async () => {
                            try {
                                const src = await getLowResThumbUrlAsync(target);
                                if (myRenderSeq !== window._galleryRenderSeq) return;
                                if (!src) {
                                    window.markGalleryThumbFailed(target.id);
                                    return;
                                }
                                const img = document.getElementById(`gallery-img-${target.id}`);
                                if (img) {
                                    if (img.src !== src) img.src = src;
                                    img.dataset.thumbLoaded = '1';
                                }
                                window.updateGalleryThumbProgress(target.id, 100);
                            } catch (err) {
                                if (myRenderSeq === window._galleryRenderSeq) window.markGalleryThumbFailed(target.id);
                                console.error('縮圖載入失敗：', target.id, err);
                            } finally {
                                activeWorkers--;
                                pumpLazyQueue();
                            }
                        })();
                    }
                };

                if (typeof IntersectionObserver === 'function') {
                    const obs = new IntersectionObserver((entries) => {
                        for (let i = 0; i < entries.length; i++) {
                            const ent = entries[i];
                            if (!ent.isIntersecting) continue;
                            const id = ent.target.dataset.itemId || ent.target.id.replace(/^gallery-img-/, '');
                            obs.unobserve(ent.target);
                            if (enqueuedIds.has(id)) continue;
                            const item = needById.get(id);
                            if (item) {
                                enqueuedIds.add(id);
                                lazyQueue.push(item);
                            }
                        }
                        pumpLazyQueue();
                    }, { rootMargin: '260px 0px' });
                    window._galleryThumbObserver = obs;
                    needThumbs.forEach(item => {
                        const imgEl = document.getElementById(`gallery-img-${item.id}`);
                        if (imgEl) obs.observe(imgEl);
                    });
                } else {
                    needThumbs.forEach(item => lazyQueue.push(item));
                    pumpLazyQueue();
                }
            }
            window.safeCreateIcons({ root: grid });
            window.applyGallerySelectModeUI();
        };

        window.retryMissingGalleryThumbs = () => {
            if (!currentUser || !db || !navigator.onLine) return;
            const pendingImgs = Array.from(document.querySelectorAll('#galleryGrid img[data-thumb-loaded="0"]'));
            if (!pendingImgs.length) return;
            const targets = pendingImgs
                .map(img => galleryItems.find(x => String(x.id) === String(img.dataset.itemId)))
                .filter(Boolean);
            if (!targets.length) return;

            let cursor = 0;
            const runWorker = async () => {
                while (cursor < targets.length) {
                    const target = targets[cursor++];
                    try {
                        const src = await getLowResThumbUrlAsync(target);
                        if (!src) {
                            window.markGalleryThumbFailed(target.id);
                            continue;
                        }
                        const img = document.getElementById(`gallery-img-${target.id}`);
                        if (img) {
                            if (img.src !== src) img.src = src;
                            img.dataset.thumbLoaded = '1';
                        }
                        window.updateGalleryThumbProgress(target.id, 100);
                    } catch (err) {
                        window.markGalleryThumbFailed(target.id);
                    }
                }
            };
            const workers = Math.min(4, targets.length);
            for (let w = 0; w < workers; w++) runWorker();
        };

       window.selectPrefixOption = (tempId, prefixVal) => {
            const item = window.pendingUploadImages.find(x => x.tempId === tempId);
            if (!item) return;
            
            item.prefix = (item.prefix === prefixVal) ? "" : prefixVal;
            
            const basePrefix = item.prefix || '';
            const codePart = item.code || '';
            item.title = `${basePrefix}${codePart}`.trim();

            ['1-', 'R-', 'J-'].forEach(pKey => {
                const btn = $(`btn-prefix-${tempId}-${pKey}`);
                if (btn) {
                    btn.className = (item.prefix === pKey)
                        ? "upload-prefix-btn w-full h-[24px] rounded-lg text-[12.5px] font-black border flex items-center justify-center p-0 leading-none transition-all bg-emerald-600 text-white border-emerald-600 shadow-xs"
                        : "upload-prefix-btn w-full h-[24px] rounded-lg text-[12.5px] font-black border flex items-center justify-center p-0 leading-none transition-all bg-white hover:bg-slate-100 text-slate-700 border-slate-200";
                }
            });

window.updateBatchAutoHintUI(item.title, item.time, `hint-pending-${tempId}`, false, tempId);
            if (item.prefix === 'J-') {
                window.autoFixChickenUploadItems([item]);
            }
        };

        

        window.openCategoryManager = () => {
            if (!_requireGalleryAccess()) return;
            if (!_requireGalleryAdmin('管理員驗證（管理圖庫分類）', () => window.openCategoryManager())) return;
            $('categoryManageList').innerHTML = `
                <div class="flex gap-2 mb-2">
                    <input type="text" id="newCatInput" placeholder="新分類名稱..." class="flex-1 border border-slate-300 rounded-lg p-1 text-xs">
                    <button onclick="window.addCategoryAction()" class="bg-blue-500 text-white px-2.5 py-1 rounded-lg text-xs font-bold">新增</button>
                </div>
                <div class="space-y-1">${galleryCategories.map((c, idx) => `
                    <div class="flex justify-between items-center p-1.5 bg-white rounded-lg border border-slate-200 text-xs font-bold text-slate-700">
                        <span>${window.esc(c)}</span>${!_GALLERY_LOCKED_SYSTEM_CATS.has(c) ? `<button onclick="window.removeCategoryAction(${idx})" class="text-slate-400 hover:text-red-500"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>` : '<span class="text-[9px] text-slate-400">系統鎖定</span>'}
                    </div>`).join('')}</div>`;
            $('categoryManageModal')?.classList.replace('hidden', 'flex');
            window.safeCreateIcons({ root: $('categoryManageModal') });
        };

        window.closeCategoryManager = () => $('categoryManageModal')?.classList.replace('flex', 'hidden');
        window.addCategoryAction = () => {
            if (!_requireGalleryAccess()) return;
            if (!window.isAdminUnlocked?.()) return window.showToast?.('🔒 分類管理僅限管理員操作', true);
            const val = _utf8Slice($('newCatInput')?.value.trim() || '', 60);
            if (!val) return window.showToast('請輸入分類名稱', true);
            if (galleryCategories.includes(val)) return window.showToast('分類已存在', true);

            galleryCategories.push(val);
            safeSetLocal('work_cache_gallery_categories', galleryCategories);
            syncConfig('gallery_categories', { categories: galleryCategories });

            window._lastRenderCategory = '';
            window._lastRenderFingerprint = '';
            window.openCategoryManager();
            window.renderGallery();
            window.showToast(`✅ 已新增分類「${val}」！`);
        };

        window.removeCategoryAction = (idx) => {
            if (!_requireGalleryAccess()) return;
            if (!window.isAdminUnlocked?.()) return window.showToast?.('🔒 分類管理僅限管理員操作', true);
            const target = galleryCategories[idx];
            if (!target || _GALLERY_LOCKED_SYSTEM_CATS.has(target)) {
                return window.showToast?.('🔒 系統核心分類禁止刪除', true);
            }
            const removed = galleryCategories.splice(idx, 1)[0];
            safeSetLocal('work_cache_gallery_categories', galleryCategories);
            syncConfig('gallery_categories', { categories: galleryCategories });

            window._lastRenderCategory = '';
            window._lastRenderFingerprint = '';

            if (currentGalleryCategory === removed) {
                currentGalleryCategory = '全部';
            }

            window.openCategoryManager();
            window.renderGallery();
            window.showToast(`已刪除分類「${removed}」`);
        };

