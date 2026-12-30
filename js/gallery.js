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

window._cachedExportDirHandle = null;
        getDirHandleFromIDB().then(h => { if (h) window._cachedExportDirHandle = h; }).catch(() => {});

        window.exportAllGalleryImages = async () => {
            if (!_requireGalleryAccess()) return;
            let targetItems = [];
            if (window.isGallerySelectMode && window.selectedGalleryIds.size > 0) {
                targetItems = galleryItems.filter(i => !i.isDeleted && window.selectedGalleryIds.has(i.id));
            } else {
                targetItems = galleryItems.filter(i => {
                    if (i.isDeleted) return false;
                    const normCat = i.category === '收工' ? '提早收工' : (i.category === '開工-雞相' ? '營業相' : i.category);
                    if (currentGalleryCategory === '全部') return true;
                    if (currentGalleryCategory === '未導出') return !i.isExported;
                    if (normCat !== currentGalleryCategory) return false;
                    return true;
                });
            }

            if (!targetItems?.length) return window.showToast(`目前「${currentGalleryCategory}」分類下沒有可導出的圖片`, true);
            if (!window.showDirectoryPicker) return window.showToast('瀏覽器不支援自選資料夾功能', true);

            try {
                const pickerOptions = { mode: 'readwrite' };
                if (window._cachedExportDirHandle) {
                    pickerOptions.startIn = window._cachedExportDirHandle;
                }

                window.showToast('請確認或選擇目標資料夾...');
                let dirHandle;
                try {
                    dirHandle = await window.showDirectoryPicker(pickerOptions);
                } catch (pickErr) {
                    if (pickErr.name === 'AbortError') throw pickErr;
                    console.warn('記憶資料夾失效，改以預設位置重新開啟:', pickErr);
                    window._cachedExportDirHandle = null;
                    idbDel('_cached_export_dir_handle_').catch(() => {});
                    dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
                }
                if (!dirHandle) return;
                window._cachedExportDirHandle = dirHandle;
                await saveDirHandleToIDB(dirHandle);

                window.showToast(`準備導出共 ${targetItems.length} 張輕量壓縮圖片...`);
                window.setUploadProgress(5, `準備導出圖片 (0 / ${targetItems.length})...`);
                let successCount = 0, failCount = 0;

                const toLightJpgBlob = async (srcUrl) => {
                    if (typeof srcUrl === 'string' && srcUrl.startsWith('data:image/jpeg;base64,')) {
                        try { return dataURLToBlob(srcUrl); } catch (e) {}
                    }
                    return new Promise((res) => {
                        const img = new Image();
                        img.onload = () => {
                            const cvs = document.createElement('canvas');
                            cvs.width = img.naturalWidth || img.width;
                            cvs.height = img.naturalHeight || img.height;
                            const ctx = cvs.getContext('2d');
                            if (!ctx) return res(null);
                            ctx.fillStyle = '#ffffff';
                            ctx.fillRect(0, 0, cvs.width, cvs.height);
                            ctx.drawImage(img, 0, 0);
                            cvs.toBlob(b => { cvs.width = 0; cvs.height = 0; res(b); }, 'image/jpeg', 0.85);
                        };
                        img.onerror = () => res(null);
                        img.src = srcUrl;
                    });
                };

                const PREFETCH_AHEAD = 4;
                const prefetchPromises = new Map();
                const startPrefetch = (idx) => {
                    if (idx < 0 || idx >= targetItems.length || prefetchPromises.has(idx)) return;
                    prefetchPromises.set(idx, getFullImageUrlAsync(targetItems[idx]).catch(() => ''));
                };
                for (let p = 0; p < Math.min(PREFETCH_AHEAD, targetItems.length); p++) startPrefetch(p);

                const exportedItemsForCloud = [];
                for (let i = 0; i < targetItems.length; i++) {
                    startPrefetch(i + PREFETCH_AHEAD);
                    const item = targetItems[i];
                    try {
                        const fullSrc = await (prefetchPromises.get(i) || getFullImageUrlAsync(item));
                        prefetchPromises.delete(i);
                        if (!fullSrc) { failCount++; continue; }

                        const jpgBlob = await toLightJpgBlob(fullSrc);
                        if (!jpgBlob) { failCount++; continue; }

                        let safeName = (item.title?.trim() || `圖片_${i + 1}`).replace(/[\\/:*?"<>|]/g, '_');
                        let fileName = `${safeName}.jpg`, uniqueIdx = 2;
                        while (true) {
                            try {
                                await dirHandle.getFileHandle(fileName);
                                fileName = `${safeName}(${uniqueIdx++}).jpg`;
                            } catch (err) {
                                if (err.name === 'NotFoundError') break;
                                throw err;
                            }
                        }

                        const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
                        const writable = await fileHandle.createWritable();
                        await writable.write(jpgBlob);
                        await writable.close();

                        const expTs = Date.now();
                        item.isExported = true;
                        item.exportedAt = expTs;
                        item.updatedAt = Math.max(Number(item.updatedAt) || 0, expTs);
                        window.patchItemInUploadQueue?.(item.id, { isExported: true, exportedAt: expTs, updatedAt: item.updatedAt });
                        exportedItemsForCloud.push(item);
                        successCount++;
                        const pct = Math.round(((i + 1) / targetItems.length) * 100);
                        window.setUploadProgress(pct, `導出圖片中：${i + 1} / ${targetItems.length} (${pct}%)`);
                    } catch (singleErr) {
                        failCount++;
                        console.error('匯出圖片失敗：', item.title || item.id, singleErr);
                    }
                }
                window.setUploadProgress(-1, '');

                if (exportedItemsForCloud.length) {
                    if (navigator.onLine && currentUser && db) {
                        try {
                            for (let bIdx = 0; bIdx < exportedItemsForCloud.length; bIdx += 400) {
                                const batch = writeBatch(db);
                                exportedItemsForCloud.slice(bIdx, bIdx + 400).forEach(it => {
                                    batch.set(doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', String(it.id)), {
                                        isExported: true,
                                        exportedAt: it.exportedAt,
                                        updatedAt: it.updatedAt || it.exportedAt
                                    }, { merge: true });
                                });
                                await batch.commit();
                            }
                        } catch (syncErr) {
                            console.warn('批次標記已導出狀態失敗，已排入離線補傳:', syncErr);
                            exportedItemsForCloud.forEach(it => {
                                window.queueGalleryMetadataPatch(it.id, {
                                    isExported: true,
                                    exportedAt: it.exportedAt,
                                    updatedAt: it.updatedAt || it.exportedAt
                                });
                            });
                        }
                    } else {
                        exportedItemsForCloud.forEach(it => {
                            window.queueGalleryMetadataPatch(it.id, {
                                isExported: true,
                                exportedAt: it.exportedAt,
                                updatedAt: it.updatedAt || it.exportedAt
                            });
                        });
                    }
                }

                await saveGalleryItemsSafe(galleryItems);

                window.writeGalleryLog('導出圖片', `分類: ${currentGalleryCategory}`, `成功導出 ${successCount} / ${targetItems.length} 張輕量圖片，失敗 ${failCount} 張`);

                window.showToast(failCount > 0 ? `⚠️ 成功 ${successCount} 張，失敗 ${failCount} 張（詳見 Console）` : `✅ 成功導出 ${successCount} / ${targetItems.length} 張輕量圖片！`, failCount > 0);
                
                window.isGallerySelectMode = false;
                window.selectedGalleryIds.clear();
                window._lastRenderFingerprint = '';
                window.renderGallery();

} catch (err) {
                window.setUploadProgress(-1, '');
                console.error('導出圖片中止或失敗:', err);
                if (err.name === 'AbortError') {
                    if (/active|already/i.test(err.message || '')) {
                        window.showToast('⚠️ 已有資料夾視窗卡在背景，請先關閉或重新整理頁面', true);
                    }
                } else {
                    window.showToast(`❌ 無法開啟資料夾 (${err.name || 'Error'})`, true);
                }
            }
        };

        window._stallAuditWarnings = window._stallAuditWarnings || {};
        window._stallAuditLastResults = window._stallAuditLastResults || [];

        // 安全防護：清除任何舊版殘留於瀏覽器儲存體的明文 AI 金鑰，改為僅存模組私有記憶體且限管理員設定
        let _aiAuditApiKeyMem = '';
        try {
            localStorage.removeItem('work_chatanywhere_api_key');
            sessionStorage.removeItem('work_chatanywhere_api_key');
        } catch (_) {}

        const _getAiAuditApiKey = () => {
            if (!window.isAdminUnlocked?.()) return '';
            return _aiAuditApiKeyMem;
        };

        window.promptSetAiApiKey = (onSaved) => {
            if (!_requireGalleryAccess()) return;
            if (!_requireGalleryAdmin('管理員驗證（設定 AI 核對金鑰）', () => window.promptSetAiApiKey(onSaved))) return;
            $('aiApiKeyModal')?.remove();
            const hasKey = !!_aiAuditApiKeyMem;
            const modalHtml = `
            <div id="aiApiKeyModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[10060] flex items-center justify-center p-4" onclick="if(event.target===this)this.remove()">
                <div class="bg-white rounded-2xl p-4 w-full max-w-[330px] shadow-2xl space-y-3 animate-pop-in" onclick="event.stopPropagation()">
                    <div class="flex items-center justify-between border-b border-slate-100 pb-2">
                        <h3 class="font-black text-sm text-slate-800 flex items-center"><i data-lucide="key-round" class="w-4 h-4 mr-1.5 text-indigo-600"></i>設定 AI 核對金鑰</h3>
                        <button type="button" onclick="document.getElementById('aiApiKeyModal')?.remove()" class="text-slate-400 hover:text-slate-600 p-1"><i data-lucide="x" class="w-4 h-4"></i></button>
                    </div>
                    <p class="text-[11px] text-slate-500 leading-relaxed">金鑰僅暫存於記憶體（不寫入本機暫存），重新整理或關閉分頁後立即清除。</p>
                    <input type="password" id="chatAnywhereKeyInput" value="" placeholder="${hasKey ? '已設定（輸入新金鑰即可覆蓋）' : '輸入 API Key (sk-...)'}" autocomplete="off" spellcheck="false" class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-800 focus:border-indigo-500 focus:outline-none">
                    <div class="flex justify-between items-center gap-2 pt-1">
                        <button type="button" id="clearChatAnywhereKeyBtn" class="px-2.5 py-1.5 bg-slate-100 text-slate-600 rounded-xl text-xs font-bold">清除</button>
                        <div class="flex gap-1.5">
                            <button type="button" onclick="document.getElementById('aiApiKeyModal')?.remove()" class="px-3 py-1.5 bg-slate-100 text-slate-600 rounded-xl text-xs font-bold">取消</button>
                            <button type="button" id="saveChatAnywhereKeyBtn" class="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black shadow-xs">儲存並繼續</button>
                        </div>
                    </div>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
            if (window.lucide) lucide.createIcons({ root: $('aiApiKeyModal') });
            $('clearChatAnywhereKeyBtn').onclick = () => {
                _aiAuditApiKeyMem = '';
                try {
                    sessionStorage.removeItem('work_chatanywhere_api_key');
                    localStorage.removeItem('work_chatanywhere_api_key');
                } catch (_) {}
                const inp = $('chatAnywhereKeyInput');
                if (inp) { inp.value = ''; inp.placeholder = '輸入 API Key (sk-...)'; }
                window.showToast('已清除暫存金鑰');
            };
            $('saveChatAnywhereKeyBtn').onclick = () => {
                const val = ($('chatAnywhereKeyInput')?.value || '').replace(/\s+/g, '');
                if (!val) return window.showToast('⚠️ 請輸入有效的 API Key', true);
                _aiAuditApiKeyMem = val;
                try {
                    sessionStorage.removeItem('work_chatanywhere_api_key');
                    localStorage.removeItem('work_chatanywhere_api_key');
                } catch (_) {}
                $('aiApiKeyModal')?.remove();
                window.showToast('✅ API Key 已暫存於記憶體');
                if (typeof onSaved === 'function') onSaved();
            };
        };

window.confirmCheckGalleryStalls = () => {
            if (!_requireGalleryAccess()) return;
            if (!_requireGalleryAdmin('管理員驗證（執行 AI 圖片核對）', () => window.confirmCheckGalleryStalls())) return;
            const targets = (galleryItems || []).filter(item => {
                if (item.isDeleted) return false;
                const normCat = item.category === '收工' ? '提早收工' : item.category;
                if (normCat !== '提早收工' && normCat !== '清潔') return false;
                const rawTitle = String(item.title || '').trim();
                if (normCat === '清潔' && /^#?J[-_\s]*\d/i.test(rawTitle)) return false;
                return true;
            });

            if (!targets.length) {
                return window.showToast('目前圖庫中沒有可核對的「提早收工」或「清潔」相片', true);
            }

window.showConfirm(
                '🔍 確認 AI 核對檔號 (gpt-4o)',
                `本次核對「提早收工 / 清潔」相片，共 ${targets.length} 張`,
                () => {
                    window.executeBatchStallCheck(targets);
                },
                () => {
                    window.promptSetAiApiKey(() => window.confirmCheckGalleryStalls());
                }
            );
        };

        window.resizeImageForStallCheck = (dataUrl, maxSide = 1200) => new Promise((resolve) => {
            if (!dataUrl || !dataUrl.startsWith('data:image')) return resolve('');
            const img = new Image();
            img.onload = () => {
                let { width: w, height: h } = img;
                if (w > maxSide || h > maxSide) {
                    const ratio = maxSide / Math.max(w, h);
                    w = Math.round(w * ratio);
                    h = Math.round(h * ratio);
                }
                const cvs = document.createElement('canvas');
                cvs.width = w;
                cvs.height = h;
                const ctx = cvs.getContext('2d');
                ctx.drawImage(img, 0, 0, w, h);
                const out = cvs.toDataURL('image/jpeg', 0.88);
                cvs.width = 0;
                cvs.height = 0;
                resolve(out);
            };
            img.onerror = () => resolve(dataUrl);
            img.src = dataUrl;
        });

        window.normalizeStallCodeForCompare = (raw) => {
            let s = String(raw || '').trim().toUpperCase().replace(/^#/, '');
            s = s.replace(/^RC[-_\s]*/i, 'R-'); // 實體魚檔牌常印 RC-087，強制轉為 R-087
            const m = s.match(/^([1RJ])[-_\s]*0*(\d+)$/);
            if (m) return `${m[1]}-${m[2].padStart(3, '0')}`;
            return s;
        };

        window.isCompleteStallCode = (normStr) => /^(1|R|J)-\d{3}$/.test(String(normStr || '').trim());

        window.checkSingleStallImageWithAi = async (apiKey, item, resizedDataUrl) => {
            const rawTitle = String(item.title || '').trim();
            const promptText = `辨識圖中檔號牌或招牌，格式限1-XXX/R-XXX/J-XXX(RC-改R-)。現標:"${rawTitle || '無'}"(${item.category || ''},${item.time || ''})。只回JSON:{"detected":"","reason":""}`;

            const resp = await fetch('https://api.chatanywhere.org/v1/chat/completions', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKey}`
                },
                body: JSON.stringify({
                    model: 'gpt-4o',
                    temperature: 0.1,
                    response_format: { type: 'json_object' },
                    messages: [
                        {
                            role: 'user',
                            content: [
                                { type: 'text', text: promptText },
                                { type: 'image_url', image_url: { url: resizedDataUrl, detail: 'high' } }
                            ]
                        }
                    ]
                })
            });

            if (!resp.ok) {
                const errText = await resp.text();
                throw new Error(`API 請求失敗 (${resp.status}): ${errText.slice(0, 120)}`);
            }

            const resJson = await resp.json();
            const rawText = resJson?.choices?.[0]?.message?.content || '{}';
            const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
            const parsed = JSON.parse(cleaned);
            const usage = resJson?.usage || {};

return {
                ...parsed,
                _usage: {
                    promptTokens: Number(usage.prompt_tokens || 0),
                    completionTokens: Number(usage.completion_tokens || 0),
                    totalTokens: Number(usage.total_tokens || 0)
                }
            };
        };

        window.openStallAuditSummaryModal = ({ checkedCount, totalN, totalTokens, promptTokens, completionTokens, elapsedSec, anomalyCount }) => {
            $('stallAuditSummaryModal')?.remove();
            const isAllOk = anomalyCount === 0;
            const statusBannerStyle = isAllOk
                ? 'background:#dcfce7;border:1px solid #22c55e;color:#166534;'
                : 'background:#ffe4e6;border:1px solid #fb7185;color:#881337;';
            const statusText = isAllOk
                ? `核對完成，共 <span style="color:#15803d;font-weight:900;">${checkedCount} 張</span>相片無異常`
                : `偵測到 ${anomalyCount} 張相片待修正`;

            const modalHtml = `
            <div id="stallAuditSummaryModal" style="position:fixed;inset:0;background:rgba(15,23,42,0.45);z-index:10060;display:flex;align-items:center;justify-content:center;padding:16px;" onclick="if(event.target===this)this.remove()">
                <div style="position:relative;background:linear-gradient(180deg,#f0f9ff 0%,#ffffff 100%);color:#0f172a;border-radius:2px;padding:16px;width:100%;max-width:348px;box-shadow:0 14px 36px rgba(2,132,199,0.32);border:2px solid #0ea5e9;" class="space-y-3 animate-pop-in" onclick="event.stopPropagation()">
                    <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #7dd3fc;padding-bottom:8px;">
                        <div style="display:flex;align-items:center;gap:8px;">
                            <span style="display:inline-block;width:8px;height:8px;background:#0284c7;transform:rotate(45deg);"></span>
                            <h3 style="font-weight:900;font-size:14px;letter-spacing:0.06em;color:#0c4a6e;margin:0;">檔號核對完成統計</h3>
                        </div>
                        <button type="button" onclick="document.getElementById('stallAuditSummaryModal')?.remove()" style="color:#0284c7;padding:4px;background:transparent;border:none;cursor:pointer;"><i data-lucide="x" class="w-4 h-4"></i></button>
                    </div>

                    <div style="${statusBannerStyle}padding:8px 12px;font-size:12px;font-weight:700;letter-spacing:0.05em;text-align:center;">
                        ${statusText}
                    </div>

<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;text-align:center;font-variant-numeric:tabular-nums;">
                        <div style="background:#e0f2fe;border:1px solid #7dd3fc;padding:8px;">
                            <div style="font-size:10px;font-weight:700;letter-spacing:0.05em;color:#0369a1;">識別相片</div>
                            <div style="font-size:14px;font-weight:900;color:#15803d;margin-top:2px;">${checkedCount}/${totalN} 張</div>
                        </div>
                        <div style="background:#e0f2fe;border:1px solid #7dd3fc;padding:8px;">
                            <div style="font-size:10px;font-weight:700;letter-spacing:0.05em;color:#0369a1;">消耗 Token</div>
                            <div style="font-size:14px;font-weight:900;color:#0c4a6e;margin-top:2px;">${totalTokens.toLocaleString()} Token</div>
                        </div>
                        <div style="background:#e0f2fe;border:1px solid #7dd3fc;padding:8px;">
                            <div style="font-size:10px;font-weight:700;letter-spacing:0.05em;color:#0369a1;">總用時</div>
                            <div style="font-size:14px;font-weight:900;color:#0c4a6e;margin-top:2px;">${elapsedSec} 秒</div>
                        </div>
                    </div>

                    <div style="font-size:10.5px;font-weight:500;color:#0369a1;text-align:center;letter-spacing:0.05em;font-variant-numeric:tabular-nums;">
                        送出 ${promptTokens.toLocaleString()} ／ 回傳 ${completionTokens.toLocaleString()}
                    </div>

                    <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:4px;">
                        ${!isAllOk ? `<button type="button" onclick="document.getElementById('stallAuditSummaryModal')?.remove(); window.openStallAuditResultModal();" style="flex:1;padding:8px 12px;background:#e11d48;border:1px solid #be123c;color:#ffffff;font-size:12px;font-weight:900;letter-spacing:0.06em;cursor:pointer;">查看異常 (${anomalyCount})</button>` : ''}
                        <button type="button" onclick="document.getElementById('stallAuditSummaryModal')?.remove()" style="${isAllOk ? 'width:100%;' : 'padding:8px 20px;'}padding-top:8px;padding-bottom:8px;background:#facc15;border:2px solid #ca8a04;color:#422006;font-size:12px;font-weight:900;letter-spacing:0.12em;cursor:pointer;">確定</button>
                    </div>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
            if (window.lucide) lucide.createIcons({ root: $('stallAuditSummaryModal') });
        };

        window.executeBatchStallCheck = async (targets) => {
            if (!_requireGalleryAccess()) return;
            if (!window.isAdminUnlocked?.()) {
                return window.showToast?.('🔒 AI 圖片核對僅限管理員執行', true);
            }
            const apiKey = _getAiAuditApiKey();
            if (!apiKey) return window.promptSetAiApiKey(() => window.executeBatchStallCheck(targets));

            const startTimeMs = performance.now();
            const totalN = targets.length;
            window._stallAuditWarnings = {};
            const anomalies = [];
            let checkedCount = 0;
            let totalTokens = 0;
            let promptTokens = 0;
            let completionTokens = 0;

            window.setUploadProgress(2, `核對相片進度 0/${totalN}`);

            try {
                for (let idx = 0; idx < totalN; idx++) {
                    const item = targets[idx];
                    const stepNum = idx + 1;
                    const startPct = Math.round((idx / totalN) * 100);
                    window.setUploadProgress(Math.max(2, startPct), `核對相片進度 ${stepNum}/${totalN}`);

                    const rawTitle = String(item.title || '').trim();
                    const curNorm = window.normalizeStallCodeForCompare(rawTitle);
                    const isRawExactStandard = /^(1|R|J)-\d{3}$/.test(rawTitle);

                    const fullUrl = await getFullImageUrlAsync(item);
                    const resizedDataUrl = await window.resizeImageForStallCheck(fullUrl, 1200);

                    let detNorm = '';
                    let aiReason = '';

                    if (resizedDataUrl) {
                        const r = await window.checkSingleStallImageWithAi(apiKey, item, resizedDataUrl);
                        if (r?._usage) {
                            promptTokens += r._usage.promptTokens;
                            completionTokens += r._usage.completionTokens;
                            totalTokens += r._usage.totalTokens || (r._usage.promptTokens + r._usage.completionTokens);
                        }
                        const candidateNorm = window.normalizeStallCodeForCompare(r?.detected || '');
                        if (window.isCompleteStallCode(candidateNorm)) {
                            detNorm = candidateNorm;
                        }
                        aiReason = String(r?.reason || '').trim();
                    }

                    checkedCount++;
                    const endPct = Math.round((checkedCount / totalN) * 100);
                    window.setUploadProgress(endPct, `核對相片進度 ${checkedCount}/${totalN}`);

                    if (!isRawExactStandard) {
                        const fallbackFix = window.isCompleteStallCode(curNorm) ? curNorm : '';
                        const finalSuggested = detNorm || fallbackFix;
                        const warnObj = {
                            itemId: item.id,
                            currentTitle: rawTitle || '無標題',
                            suggested: finalSuggested,
                            reason: finalSuggested
                                ? (aiReason || `格式異常，建議修正為 ${finalSuggested}`)
                                : (aiReason || '檔號格式不完整'),
                            category: item.category,
                            time: item.time
                        };
                        window._stallAuditWarnings[item.id] = warnObj;
                        anomalies.push(warnObj);
                        continue;
                    }

                    if (detNorm && detNorm !== rawTitle) {
                        const warnObj = {
                            itemId: item.id,
                            currentTitle: rawTitle,
                            suggested: detNorm,
                            reason: aiReason || `圖面檔號為 ${detNorm}`,
                            category: item.category,
                            time: item.time
                        };
                        window._stallAuditWarnings[item.id] = warnObj;
                        anomalies.push(warnObj);
                    }
                }

                const elapsedSec = ((performance.now() - startTimeMs) / 1000).toFixed(1);
                window._stallAuditLastResults = anomalies;
                window.setUploadProgress(-1, '');
                window._lastRenderFingerprint = '';
                window.renderGallery();

                window.openStallAuditSummaryModal({
                    checkedCount,
                    totalN,
                    totalTokens,
                    promptTokens,
                    completionTokens,
                    elapsedSec,
                    anomalyCount: anomalies.length
                });
            } catch (err) {
                console.error('AI 逐張核對檔號失敗：', err);
                window.setUploadProgress(-1, '');
                window.showToast(`核對失敗（已完成 ${checkedCount}/${totalN}）：${err.message || '請檢查網路或 API Key'}`, true);
            }
        };

        window.applyAllStallAuditFixes = async () => {
            if (!_requireGalleryAccess()) return;
            const fixableList = (window._stallAuditLastResults || []).filter(w => w.suggested);
            if (!fixableList.length) return window.showToast('沒有可自動套用的建議檔號', true);

            const batchList = [];
            const changedLogs = [];
            const canSyncCloud = !!(navigator.onLine && currentUser && db);

            fixableList.forEach(warn => {
                const item = galleryItems.find(x => x.id === warn.itemId);
                if (!item) return;
                const safeTitle = _utf8Slice(warn.suggested, 200);
                const oldTitle = item.title || '無標題';
                const editTs = window.getServerAlignedNowMs ? window.getServerAlignedNowMs() : Date.now();
                item.title = safeTitle;
                item.updatedAt = editTs;
                window.patchItemInUploadQueue(warn.itemId, { title: safeTitle, updatedAt: editTs });
                changedLogs.push(`[${oldTitle}]→[${safeTitle}]`);

                delete window._stallAuditWarnings[warn.itemId];
                if (!_isItemInUploadQueue(warn.itemId)) {
                    if (canSyncCloud) {
                        batchList.push({ itemId: String(warn.itemId), title: safeTitle, updatedAt: editTs });
                    } else {
                        window.queueGalleryMetadataPatch(warn.itemId, { id: String(warn.itemId), title: safeTitle, updatedAt: editTs });
                    }
                }
            });

            window._stallAuditLastResults = (window._stallAuditLastResults || []).filter(w => !w.suggested);
            if (!window._stallAuditLastResults.length) {
                $('stallAuditResultModal')?.remove();
            } else {
                fixableList.forEach(w => document.getElementById(`audit-row-${w.itemId}`)?.remove());
                if ($('auditRemainCount')) $('auditRemainCount').textContent = window._stallAuditLastResults.length;
            }

            await saveGalleryItemsSafe(galleryItems);
            if (batchList.length > 0) {
                for (let b = 0; b < batchList.length; b += 400) {
                    const slice = batchList.slice(b, b + 400);
                    const batch = writeBatch(db);
                    slice.forEach(entry => {
                        batch.set(doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', entry.itemId), { id: entry.itemId, title: entry.title, updatedAt: entry.updatedAt }, { merge: true });
                    });
                    window._withTimeout(batch.commit(), 10000, 'audit-fix-timeout').catch(() => {
                        slice.forEach(entry => window.queueGalleryMetadataPatch(entry.itemId, { id: entry.itemId, title: entry.title, updatedAt: entry.updatedAt }));
                    });
                }
            }

            window._lastRenderFingerprint = '';
            window.renderGallery();
            window.autoSyncClosedStallsToPatrol(true);
            if (changedLogs.length) {
                window.writeGalleryLog('修改圖片', `批次修正 ${changedLogs.length} 張: ${changedLogs.slice(0, 5).join('、')}`, 'AI 核對全部修正檔號');
            }
            window.showToast(`✅ 已瞬間修正全部 ${changedLogs.length} 張檔號！`);
        };

        window.openStallAuditResultModal = async () => {
            if (!_requireGalleryAccess()) return;
            $('stallAuditResultModal')?.remove();
            const list = window._stallAuditLastResults || [];
            if (!list.length) return window.showToast('✅ 目前沒有待處理的異常檔號');

            const fixableCount = list.filter(w => w.suggested).length;
            const galleryById = new Map((galleryItems || []).map(x => [x.id, x]));
            const auditFallbackSvg = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='80' height='80' fill='%23fecdd3'><rect width='80' height='80'/></svg>";
            const missingAuditThumbs = [];

            const rowsHtml = list.map((warn) => {
                const item = galleryById.get(warn.itemId);
                if (!item) return '';
                const thumbKey = `thumb_${item.id}_v_${window.getGalleryImgVer(item)}`;
                const thumb = thumbImageCache.get(thumbKey) || (item.thumb && item.thumb.startsWith('data:image/') ? item.thumb : '');
                if (!thumb) missingAuditThumbs.push(item);
                const safeId = window.jsAttr(item.id);
                const safeSug = window.jsAttr(warn.suggested || '');

                return `
                <div id="audit-row-${item.id}" class="p-2.5 bg-rose-50/60 border border-rose-200 rounded-xl flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5 min-w-0 flex-1">
                        <img data-audit-thumb-id="${window.escAttr(String(item.id))}" loading="lazy" decoding="async" src="${thumb || auditFallbackSvg}" onclick="window.viewHdImage('${safeId}', event)" class="w-12 h-12 rounded-lg object-cover border border-rose-300 shrink-0 cursor-zoom-in" title="點擊放大檢查">
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center gap-1 text-xs font-black">
                                <span class="text-slate-500 line-through">${window.esc(warn.currentTitle)}</span>
                                ${warn.suggested ? `<span class="text-slate-400">➔</span><span class="text-rose-600 bg-white px-1.5 py-0.2 rounded border border-rose-300">${window.esc(warn.suggested)}</span>` : ''}
                            </div>
                            <div class="text-[10.5px] font-bold text-rose-700 mt-0.5 truncate">⚠️ ${window.esc(warn.reason)}</div>
                            <div class="text-[9.5px] font-mono text-slate-400 mt-0.5"><button type="button" onclick="document.getElementById('stallAuditResultModal')?.remove(); window.jumpToGalleryCategory('${window.jsAttr(warn.category || '')}')" class="text-indigo-600 hover:underline font-bold" title="點擊前往該圖庫分類">${window.esc(warn.category || '')} ▸</button> · ${window.esc(warn.time || '')}</div>
                        </div>
                    </div>
                    <div class="flex flex-col gap-1 shrink-0">
                        ${warn.suggested ? `<button type="button" onclick="window.applyStallAuditFix('${safeId}', '${safeSug}')" class="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-black shadow-2xs active:scale-95">修正</button>` : `<button type="button" onclick="$('stallAuditResultModal')?.remove(); window.openEditGalleryModal('${safeId}')" class="px-2.5 py-1 bg-blue-600 text-white rounded-lg text-[11px] font-black">手動改</button>`}
                        <button type="button" onclick="window.dismissStallAuditWarning('${safeId}')" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-500 border border-slate-200 rounded-lg text-[10.5px] font-bold active:scale-95">忽略</button>
                    </div>
                </div>`;
            }).join('');

            const modalHtml = `
            <div id="stallAuditResultModal" class="fixed inset-0 bg-slate-900/65 backdrop-blur-sm z-[10055] flex items-center justify-center p-2.5 sm:p-4" onclick="if(event.target===this)this.remove()">
                <div class="bg-white rounded-2xl p-3.5 sm:p-4 w-full max-w-[380px] max-h-[88dvh] shadow-2xl border-2 border-rose-200 flex flex-col animate-pop-in" onclick="event.stopPropagation()">
                    <div class="flex items-center justify-between pb-2.5 mb-2 border-b border-slate-100 shrink-0">
                        <div class="flex items-center gap-1.5">
                            <span class="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping"></span>
                            <h3 class="font-black text-sm text-slate-800">發現 <span id="auditRemainCount" class="text-rose-600">${list.length}</span> 張格式/檔號異常</h3>
                        </div>
                        <button type="button" onclick="document.getElementById('stallAuditResultModal')?.remove()" class="text-slate-400 hover:text-slate-600 p-1"><i data-lucide="x" class="w-4 h-4"></i></button>
                    </div>
                    <div class="text-[11px] font-bold text-slate-500 mb-2 shrink-0">僅允許 <strong>1-XXX</strong>、<strong>R-XXX</strong>、<strong>J-XXX</strong> 格式，其餘皆列為異常：</div>
                    <div id="stallAuditListContainer" class="flex-1 overflow-y-auto space-y-2 pr-0.5 scrollbar-hide">${rowsHtml}</div>
                    <div class="mt-3 pt-2.5 border-t border-slate-100 flex justify-between items-center gap-2 shrink-0">
                        <button type="button" onclick="window.promptSetAiApiKey()" class="text-[11px] font-bold text-slate-400 hover:text-indigo-600">⚙️ 重設 Key</button>
                        <div class="flex items-center gap-1.5">
                            ${fixableCount > 0 ? `<button type="button" onclick="window.applyAllStallAuditFixes()" class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow-xs active:scale-95">✨ 全部修正 (${fixableCount})</button>` : ''}
                            <button type="button" onclick="document.getElementById('stallAuditResultModal')?.remove()" class="px-3 py-1.5 bg-slate-800 text-white rounded-xl text-xs font-black active:scale-95">關閉</button>
                        </div>
                    </div>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
            if (window.lucide) lucide.createIcons({ root: $('stallAuditResultModal') });
            if (missingAuditThumbs.length > 0) {
                let aIdx = 0;
                const loadNextAudit = async () => {
                    while (aIdx < missingAuditThumbs.length) {
                        const modalEl = $('stallAuditResultModal');
                        if (!modalEl) return;
                        const it = missingAuditThumbs[aIdx++];
                        try {
                            const src = await getLowResThumbUrlAsync(it);
                            if (src) {
                                const imgEl = modalEl.querySelector(`img[data-audit-thumb-id="${CSS.escape(String(it.id))}"]`);
                                if (imgEl) imgEl.src = src;
                            }
                        } catch (_) {}
                    }
                };
                for (let w = 0; w < Math.min(4, missingAuditThumbs.length); w++) loadNextAudit();
            }
        };

        window.applyStallAuditFix = async (itemId, newTitle) => {
            if (!_requireGalleryAccess()) return;
            const item = galleryItems.find(x => x.id === itemId);
            if (!item || !newTitle) return;
            if (_isGalleryItemHistorical(item) && !window.isAdminUnlocked?.()) {
                return window.showToast?.('🔒 過往日期已歸檔照片僅限管理員修改', true);
            }

            const safeTitle = _utf8Slice(newTitle, 200);
            const oldTitle = item.title || '無標題';
            const editTs = window.getServerAlignedNowMs ? window.getServerAlignedNowMs() : Date.now();
            item.title = safeTitle;
            item.updatedAt = editTs;
            window.patchItemInUploadQueue(itemId, { title: safeTitle, updatedAt: editTs });

            delete window._stallAuditWarnings[itemId];
            window._stallAuditLastResults = (window._stallAuditLastResults || []).filter(x => x.itemId !== itemId);

            await saveGalleryItemsSafe(galleryItems);
            if (!_isItemInUploadQueue(itemId)) {
                if (navigator.onLine && currentUser && db) {
                    window._withTimeout(
                        setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'gallery_items', itemId), { id: String(itemId), title: safeTitle, updatedAt: editTs }, { merge: true }),
                        8000,
                        'audit-single-timeout'
                    ).catch(() => {
                        window.queueGalleryMetadataPatch(itemId, { id: String(itemId), title: safeTitle, updatedAt: editTs });
                    });
                } else {
                    window.queueGalleryMetadataPatch(itemId, { id: String(itemId), title: safeTitle, updatedAt: editTs });
                }
            }

            window.writeGalleryLog('修改圖片', `[${oldTitle}] → [${newTitle}]`, 'AI 核對一鍵修正檔號');
            document.getElementById(`audit-row-${itemId}`)?.remove();
            if ($('auditRemainCount')) $('auditRemainCount').textContent = window._stallAuditLastResults.length;
            if (window._stallAuditLastResults.length === 0) $('stallAuditResultModal')?.remove();

            window._lastRenderFingerprint = '';
            window.renderGallery();
            window.autoSyncClosedStallsToPatrol(true);
            window.showToast(`✅ 已修正為「${newTitle}」`);
        };

        window.dismissStallAuditWarning = (itemId) => {
            if (!_requireGalleryAccess()) return;
            delete window._stallAuditWarnings[itemId];
            window._stallAuditLastResults = (window._stallAuditLastResults || []).filter(x => x.itemId !== itemId);
            document.getElementById(`audit-row-${itemId}`)?.remove();
            if ($('auditRemainCount')) $('auditRemainCount').textContent = window._stallAuditLastResults.length;
            if (window._stallAuditLastResults.length === 0) $('stallAuditResultModal')?.remove();
            window._lastRenderFingerprint = '';
            window.renderGallery();
        };

window.exportGalleryExcelCSV = async () => {
            if (!_requireGalleryAccess()) return;
            try { await window.ensureXlsxLoaded(); } catch (e) { console.warn(e); }

            const targetItems = galleryItems.filter(i => {
                if (!i || i.isDeleted) return false;
                const cat = String(i.category || '').trim();
                return cat === '提早收工' || cat === '收工';
            });

            if (!targetItems.length) {
                return window.showToast('目前沒有任何「提早收工」的圖片資料可導出', true);
            }

            targetItems.sort((a, b) => {
                const dA = window.formatDateStrHK ? window.formatDateStrHK(a.createdAt || Date.now()) : '';
                const dB = window.formatDateStrHK ? window.formatDateStrHK(b.createdAt || Date.now()) : '';
                if (dA !== dB) return dA.localeCompare(dB);
                return (a.time || '12:00').localeCompare(b.time || '12:00');
            });

            const cleanCellText = (val) => String(val ?? '').replace(/[\r\n\t]+/g, ' ').trim();

            const excelRows = [
                ['日期', '樓層', '檔號', '收工時間', '是否拍照存檔', '其他', '檔主 通知賣清 (Y/N)', '上午檔主 親身經營 (Y/N)', '下午檔主 親身經營 (Y/N)', '檔主']
            ];

            let lastDateStr = '';
            const seenStalls = new Set();
            const floorNameMap = { '1': '一樓', 'R': '地下', 'J': '花園仔' };

            targetItems.forEach((item, idx) => {
                const _hkDate = window.formatDateStrHK(item.createdAt || Date.now()).split('-');
                const currentDateStr = `${parseInt(_hkDate[1], 10)}/${parseInt(_hkDate[2], 10)}`;
                const patrolDateKey = window.formatDateStrHK ? window.formatDateStrHK(item.createdAt || Date.now()) : getTodayDateStr();

                const rawTitle = String(item.title || '')
                    .trim()
                    .replace(/^#/, '')
                    .replace(/^RC[-_\s]*/i, 'R-');

                let floor = '';
                let code = rawTitle;

                if (/^1-/i.test(rawTitle)) {
                    floor = '1';
                    code = rawTitle.replace(/^1-/i, '');
                } else if (/^R-?/i.test(rawTitle)) {
                    floor = 'R';
                    code = rawTitle.replace(/^R-?/i, '');
                } else if (/^J-?/i.test(rawTitle)) {
                    floor = 'J';
                    code = rawTitle.replace(/^J-?/i, '');
                } else {
                    floor = item.floor || '-';
                }

                code = code.replace(/(上午|下午)測溫相/g, '').trim();

                const numMatch = code.match(/\d+/);
                if (numMatch) {
                    code = String(parseInt(numMatch[0], 10)); // 去除前導0，如 002 變 2
                }

                const hasValidCode = Boolean(code && code !== '無標題');
                const stallKey = hasValidCode
                    ? `${currentDateStr}_${floor}_${code}`
                    : `${currentDateStr}_single_${item.id || idx}`;
                if (seenStalls.has(stallKey)) {
                    return;
                }
                seenStalls.add(stallKey);

                const displayDate = currentDateStr !== lastDateStr ? currentDateStr : '';
                lastDateStr = currentDateStr;

                const timeStr = cleanCellText(item.time || '12:00');
                const ownerName = window.getStallOwnerName ? window.getStallOwnerName(floor, code) : '';

                const fullFloor = floorNameMap[floor] || '';
                const paddedCode = String(code).padStart(3, '0');
                const patrolKey = `${fullFloor}-${floor}-${paddedCode}`;
                const stallPatrol = (patrolHistoryStore[patrolDateKey] || {})[patrolKey] || {};

                const s9 = stallPatrol['上午9點'] || '';
                const s11 = stallPatrol['上午11點'] || '';
                const hasAmPatrol = !!(s9 || s11);
                const amSelfRun = hasAmPatrol ? ((s9 === 'A' || s11 === 'A') ? 'Y' : 'N') : 'Y';

                const [ch, cm] = timeStr.split(':').map(Number);
                const closeMins = (isNaN(ch) ? 12 : ch) * 60 + (isNaN(cm) ? 0 : cm);
                let pmSelfRun = '--';
                if (closeMins >= 13 * 60) {
                    const s16 = stallPatrol['下午4點'] || '';
                    const s16Auto = !!stallPatrol['下午4點_reason'];
                    const s18 = stallPatrol['下午6點'] || '';
                    const s18Auto = !!stallPatrol['下午6點_reason'];

                    const realS16 = (s16 === '0' && s16Auto) ? '' : s16;
                    const realS18 = (s18 === '0' && s18Auto) ? '' : s18;

                    if (closeMins < 16 * 60 && !realS16 && !realS18) {
                        pmSelfRun = amSelfRun;
                    } else if (realS16 || realS18) {
                        pmSelfRun = (realS16 === 'A' || realS18 === 'A') ? 'Y' : 'N';
                    } else {
                        pmSelfRun = amSelfRun;
                    }
                }

                excelRows.push([
                    displayDate,
                    floor,
                    code,
                    timeStr,
                    '是',       // 是否拍照存檔
                    '售完',     // 其他
                    'Y',        // 檔主 通知賣清 (Y/N)
                    amSelfRun,  // 上午檔主 親身經營 (Y/N)
                    pmSelfRun,  // 下午檔主 親身經營 (Y/N)
                    ownerName   // 檔主（最後一欄）
                ].map(cleanCellText));
            });

            const exportedRowCount = Math.max(0, excelRows.length - 1);

            if (typeof XLSX !== 'undefined') {
                const wb = XLSX.utils.book_new();
                const ws = XLSX.utils.aoa_to_sheet(excelRows);

                // 套用與主表一致的文字樣式（Arial 18 號字、不加粗、黑色、水平及垂直置中、細黑框線、純文字格式）
                const thinBlackBorder = {
                    top: { style: 'thin', color: { rgb: '000000' } },
                    bottom: { style: 'thin', color: { rgb: '000000' } },
                    left: { style: 'thin', color: { rgb: '000000' } },
                    right: { style: 'thin', color: { rgb: '000000' } }
                };
                const buildCellStyle = (isHeader) => ({
                    font: { name: 'Arial', sz: 18, bold: false, color: { rgb: '000000' } },
                    alignment: { horizontal: 'center', vertical: 'center', wrapText: isHeader },
                    border: thinBlackBorder,
                    numFmt: '@'
                });

                const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
                for (let r = range.s.r; r <= range.e.r; r++) {
                    const cellStyle = buildCellStyle(r === 0);
                    for (let c = range.s.c; c <= range.e.c; c++) {
                        const addr = XLSX.utils.encode_cell({ r, c });
                        if (!ws[addr]) {
                            ws[addr] = { t: 's', v: '', z: '@', s: cellStyle };
                        } else {
                            ws[addr].t = 's';
                            ws[addr].v = String(ws[addr].v ?? '');
                            ws[addr].z = '@';
                            ws[addr].s = cellStyle;
                        }
                    }
                }

                ws['!rows'] = excelRows.map((_, rIdx) => ({ hpt: rIdx === 0 ? 68 : 24 }));

                ws['!cols'] = [
                    { wch: 15 }, // 日期（配合 18 號字加寬並鎖定純文字格式，避免顯示 ###）
                    { wch: 13 }, // 樓層
                    { wch: 14 }, // 檔號
                    { wch: 15 }, // 收工時間
                    { wch: 16 }, // 是否拍照存檔
                    { wch: 14 }, // 其他
                    { wch: 24 }, // 檔主 通知賣清 (Y/N)
                    { wch: 24 }, // 上午檔主 親身經營 (Y/N)
                    { wch: 24 }, // 下午檔主 親身經營 (Y/N)
                    { wch: 16 }  // 檔主（最後一欄）
                ];

                XLSX.utils.book_append_sheet(wb, ws, '提早收工紀錄');
                XLSX.writeFile(wb, `${window.formatDateStrHK()} 提早收工.xlsx`);

                window.writeGalleryLog('導出報表', '提早收工資料表', `共 ${exportedRowCount} 筆資料 (Excel格式)`);
                window.showToast(`✅ 已成功導出提早收工 Excel（共 ${exportedRowCount} 筆）！`);
            } else {
                const formatCsvCell = (val, colIdx, rowIdx) => {
                    const safe = cleanCellText(val).replace(/"/g, '""');
                    if (rowIdx > 0 && (colIdx === 0 || colIdx === 3) && safe) {
                        return `="${safe}"`;
                    }
                    return `"${safe}"`;
                };
                const csvContent = '\uFEFF' + excelRows
                    .map((row, rowIdx) => row.map((cell, colIdx) => formatCsvCell(cell, colIdx, rowIdx)).join(','))
                    .join('\n');
                const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
                const blobUrl = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = blobUrl;
                link.download = `${window.formatDateStrHK()} 提早收工.csv`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);

                window.writeGalleryLog('導出報表', '提早收工資料表', `共 ${exportedRowCount} 筆資料`);
                window.showToast(`✅ 已成功導出提早收工資料表（共 ${exportedRowCount} 筆）！`);
            }
        };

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

