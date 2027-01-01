// 圖庫核對攤檔與匯出報表模組（按需延遲載入：批次下載相片、AI 核對攤檔、匯出 CSV/Excel）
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
