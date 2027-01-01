// 崗位優先度看板模組（按需延遲載入：1~3 志願與排位看板）
        window.capturePriorityBoardDomState = () => {
            const board = $('positionPriorityBoard');
            if (!board) return false;
            const dropzones = board.querySelectorAll('.priority-col-dropzone[data-col-id]');
            if (!dropzones.length) return false;

            const isClean = window.currentMapRole === 'clean';
            const roleKey = isClean ? 'clean' : 'cs';
            if (!window.locPriorityMatrix[roleKey]) {
                window.locPriorityMatrix[roleKey] = { rank0: {}, rank1: {}, rank2: {}, allOrder: {} };
            }
            const roleMatrix = window.locPriorityMatrix[roleKey];
            if (!roleMatrix.rank0) roleMatrix.rank0 = {};
            if (!roleMatrix.rank1) roleMatrix.rank1 = {};
            if (!roleMatrix.rank2) roleMatrix.rank2 = {};
            if (!roleMatrix.allOrder) roleMatrix.allOrder = {};

            let totalAssigned = 0;
            let prefsChanged = false;

            dropzones.forEach(zone => {
                const colId = zone.dataset.colId;
                const cards = Array.from(zone.querySelectorAll('.priority-person-card'));

                const colWrapper = zone.parentElement;
                const countBadge = colWrapper ? colWrapper.querySelector('[data-col-count]') : null;
                if (countBadge) countBadge.textContent = cards.length;
                if (colId !== 'unassigned') totalAssigned += cards.length;

                cards.forEach((card, idx) => {
                    const numBadge = card.querySelector('[data-idx-badge]');
                    if (numBadge) numBadge.textContent = idx + 1;
                });

                if (window.currentPriorityRankIndex === 'ALL') {
                    const allOrderKeys = [];
                    const uniqueNamesInCol = [];

                    cards.forEach(card => {
                        const mName = card.dataset.member;
                        let rNum = parseInt(card.dataset.rank, 10) || 1;
                        const prevCol = card.dataset.col;

                        if (prevCol && prevCol !== colId) {
                            const prof = window.getMemberProfile(mName);
                            const prefs = Array.isArray(prof.prefs) ? [...prof.prefs] : ['', '', ''];
                            while (prefs.length < 3) prefs.push('');
                            const targetIdx = (rNum >= 1 && rNum <= 3) ? (rNum - 1) : 0;
                            const nextLocVal = colId === 'unassigned' ? '' : colId;
                            if (prefs[targetIdx] !== nextLocVal) {
                                prefs[targetIdx] = nextLocVal;
                                memberProfilesStore[mName] = Object.assign({ id: '', avatar: '', gender: '女', prefs: [] }, memberProfilesStore[mName] || {}, { prefs });
                                prefsChanged = true;
                            }
                            if (colId !== 'unassigned' && ! card.dataset.rank) {
                                rNum = 1;
                                card.dataset.rank = '1';
                            }
                            card.dataset.col = colId;
                        }

                        allOrderKeys.push(`${mName}::${rNum}`);
                        if (!uniqueNamesInCol.includes(mName)) {
                            uniqueNamesInCol.push(mName);
                        }
                    });

                    roleMatrix.allOrder[colId] = allOrderKeys;
                    roleMatrix[colId] = uniqueNamesInCol;

                    [0, 1, 2].forEach(rIdx => {
                        const rNum = rIdx + 1;
                        const namesForRank = cards
                            .filter(c => (parseInt(c.dataset.rank, 10) || 1) === rNum)
                            .map(c => c.dataset.member);
                        if (namesForRank.length > 0 || !roleMatrix[`rank${rIdx}`][colId]) {
                            roleMatrix[`rank${rIdx}`][colId] = namesForRank;
                        }
                    });
                } else {
                    const rIdx = Number(window.currentPriorityRankIndex) || 0;
                    const rankKey = `rank${rIdx}`;
                    const namesInCol = [];

                    cards.forEach(card => {
                        const mName = card.dataset.member;
                        if (!namesInCol.includes(mName)) namesInCol.push(mName);

                        const prof = window.getMemberProfile(mName);
                        const prefs = Array.isArray(prof.prefs) ? [...prof.prefs] : ['', '', ''];
                        while (prefs.length < 3) prefs.push('');
                        const nextLocVal = colId === 'unassigned' ? '' : colId;
                        if (prefs[rIdx] !== nextLocVal) {
                            prefs[rIdx] = nextLocVal;
                            memberProfilesStore[mName] = Object.assign({ id: '', avatar: '', gender: '女', prefs: [] }, memberProfilesStore[mName] || {}, { prefs });
                            prefsChanged = true;
                        }
                        card.dataset.col = colId;
                    });

                    roleMatrix[rankKey][colId] = namesInCol;
                    if (rIdx === 0) {
                        roleMatrix[colId] = [...namesInCol];
                    }
                }
            });

            const totalBadge = $('priorityTotalAssignedCount');
            if (totalBadge) {
                const modeStr = window.currentPriorityRankIndex === 'ALL' ? '1~3志願三合一' : `第${window.currentPriorityRankIndex + 1}優先`;
                totalBadge.textContent = `已配置: ${totalAssigned} 人 (${modeStr})`;
            }

            return prefsChanged;
        };

        window.setPriorityPrefRank = (rankVal) => {
            window.capturePriorityBoardDomState();
            window.currentPriorityRankIndex = rankVal; // 'ALL' 或是 0, 1, 2
            window.renderPositionPriorityBoard();
        };

        window.openPositionPriorityModal = () => {
            const isClean = window.currentMapRole === 'clean';
            if (!window.requireScheduleRoleAccess(isClean ? 'clean' : 'cs', 'edit')) return;
            if (!window.isAdminUnlocked?.() && !window.canCurrentUserEditMembers?.()) {
                return window.showToast?.('🔒 優先度看板僅限授權排班主管或管理員使用', true);
            }
            window.currentPriorityRankIndex = 'ALL'; // 每次打開預設顯示全部三合一
            const modal = $('positionPriorityModal');
            if (!modal) return;

            const roleText = $('priorityModalRoleText');
            if (roleText) roleText.textContent = isClean ? '清潔' : '客服';

            if (!window.locPriorityMatrix[isClean ? 'clean' : 'cs'] || !window.locPriorityMatrix[isClean ? 'clean' : 'cs'].rank0) {
                window.autoSyncPriorityMatrixFromPrefs(false);
            }

            window.renderPositionPriorityBoard();
            modal.classList.replace('hidden', 'flex');
            if (window.lucide) lucide.createIcons({ root: modal });
        };

        window.closePositionPriorityModal = () => {
            $('positionPriorityModal')?.classList.replace('flex', 'hidden');
        };

        window.autoSyncPriorityMatrixFromPrefs = (shouldToast = true) => {
            const isClean = window.currentMapRole === 'clean';
            if (!window.canCurrentUserEditScheduleRole(isClean ? 'clean' : 'cs')) return;
            if (!window.isAdminUnlocked?.() && !window.canCurrentUserEditMembers?.()) {
                if (shouldToast) window.showToast?.('🔒 優先度設定僅限授權主管或管理員修改', true);
                return;
            }
            const roleKey = isClean ? 'clean' : 'cs';
            const memberList = isClean ? cleanMembersStore : csMembersStore;
            
            if (!window.locPriorityMatrix[roleKey]) {
                window.locPriorityMatrix[roleKey] = { rank0: {}, rank1: {}, rank2: {}, allOrder: {} };
            }

            const order = isClean
                ? ['pt_8', 'pt_9', 'pt_3', 'pt_4', 'pt_1', 'pt_6', 'unassigned']
                : ['pt_3', 'pt_4', 'pt_5', 'pt_1', 'pt_2', 'pt_6', 'unassigned'];

            [0, 1, 2].forEach(rIdx => {
                const rankKey = `rank${rIdx}`;
                const subMatrix = {};
                order.forEach(k => subMatrix[k] = []);

                memberList.forEach(m => {
                    const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(m) : m;
                    const prof = window.getMemberProfile ? window.getMemberProfile(canon) : null;
                    const prefVal = prof?.prefs?.[rIdx];
                    const targetCol = (prefVal && subMatrix[prefVal]) ? prefVal : 'unassigned';
                    if (!subMatrix[targetCol].includes(canon)) {
                        subMatrix[targetCol].push(canon);
                    }
                });
                window.locPriorityMatrix[roleKey][rankKey] = subMatrix;
                if (rIdx === 0) {
                    order.forEach(k => {
                        window.locPriorityMatrix[roleKey][k] = [...subMatrix[k]];
                    });
                }
            });

            window.locPriorityMatrix[roleKey].allOrder = {};
            safeSetLocal('work_cache_loc_priority', window.locPriorityMatrix);
            syncConfig('loc_priority', { matrix: window.locPriorityMatrix });
            window.renderPositionPriorityBoard();
            if (shouldToast) window.showToast('🔄 已依成員各志願重整優先度矩陣');
        };

        window.renderPositionPriorityBoard = () => {
            const board = $('positionPriorityBoard');
            if (!board) return;

            const isClean = window.currentMapRole === 'clean';
            const roleKey = isClean ? 'clean' : 'cs';
            const memberList = isClean ? cleanMembersStore : csMembersStore;

            if (!window.locPriorityMatrix[roleKey] || !window.locPriorityMatrix[roleKey].rank0) {
                window.autoSyncPriorityMatrixFromPrefs(false);
            }

            const roleMatrix = window.locPriorityMatrix[roleKey] || {};
            const order = isClean
                ? ['pt_8', 'pt_9', 'pt_3', 'pt_4', 'pt_1', 'pt_6', 'unassigned']
                : ['pt_3', 'pt_4', 'pt_5', 'pt_1', 'pt_2', 'pt_6', 'unassigned'];

            const matrix = {};
            order.forEach(k => matrix[k] = []);

            if (window.currentPriorityRankIndex === 'ALL') {
                memberList.forEach(m => {
                    const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(m) : m;
                    const prof = window.getMemberProfile ? window.getMemberProfile(canon) : null;
                    const prefs = (prof && Array.isArray(prof.prefs)) ? prof.prefs : [];

                    prefs.forEach((prefLoc, pIdx) => {
                        if (!prefLoc) return;
                        const targetCol = matrix[prefLoc] ? prefLoc : 'unassigned';
                        const exists = matrix[targetCol].some(item => item.name === canon && item.rank === (pIdx + 1));
                        if (!exists) {
                            matrix[targetCol].push({ name: canon, rank: pIdx + 1, id: prof.id || '', gender: prof.gender || '女' });
                        }
                    });

                    if (!prefs.some(Boolean)) {
                        if (!matrix['unassigned'].some(item => item.name === canon)) {
                            matrix['unassigned'].push({ name: canon, rank: 0, id: prof.id || '', gender: prof.gender || '女' });
                        }
                    }
                });

                order.forEach(colId => {
                    const savedAllOrder = roleMatrix.allOrder?.[colId] || [];
                    const savedTopOrder = roleMatrix[colId] || roleMatrix.rank0?.[colId] || [];
                    matrix[colId].sort((a, b) => {
                        const keyA = `${a.name}::${a.rank}`;
                        const keyB = `${b.name}::${b.rank}`;
                        const idxA = savedAllOrder.indexOf(keyA);
                        const idxB = savedAllOrder.indexOf(keyB);
                        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
                        if (idxA !== -1) return -1;
                        if (idxB !== -1) return 1;

                        if (a.rank !== b.rank) return (a.rank || 9) - (b.rank || 9);
                        const rankList = roleMatrix[`rank${(a.rank || 1) - 1}`]?.[colId] || savedTopOrder;
                        const rA = rankList.indexOf(a.name);
                        const rB = rankList.indexOf(b.name);
                        if (rA !== -1 && rB !== -1) return rA - rB;
                        if (rA !== -1) return -1;
                        if (rB !== -1) return 1;
                        return 0;
                    });
                });
            } else {
                const rIdx = window.currentPriorityRankIndex;
                const rankKey = `rank${rIdx}`;
                memberList.forEach(m => {
                    const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(m) : m;
                    const prof = window.getMemberProfile ? window.getMemberProfile(canon) : null;
                    const prefVal = prof?.prefs?.[rIdx];
                    const targetCol = (prefVal && matrix[prefVal]) ? prefVal : 'unassigned';
                    
                    const exists = matrix[targetCol].some(item => item.name === canon);
                    if (!exists) {
                        matrix[targetCol].push({ name: canon, rank: rIdx + 1, id: prof?.id || '', gender: prof?.gender || '女' });
                    }
                });

                order.forEach(colId => {
                    const savedRankOrder = roleMatrix[rankKey]?.[colId] || [];
                    matrix[colId].sort((a, b) => {
                        const idxA = savedRankOrder.indexOf(a.name);
                        const idxB = savedRankOrder.indexOf(b.name);
                        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
                        if (idxA !== -1) return -1;
                        if (idxB !== -1) return 1;
                        return 0;
                    });
                });
            }

            const allBtn = $('btnPrefRankAll');
            if (allBtn) {
                const isAllSel = window.currentPriorityRankIndex === 'ALL';
                allBtn.className = isAllSel 
                    ? 'px-2.5 py-0.5 rounded-lg text-xs font-black bg-blue-600 text-white shadow-sm transition-all'
                    : 'px-2.5 py-0.5 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-200/60 transition-all';
            }

            [0, 1, 2].forEach(r => {
                const btn = $(`btnPrefRank${r}`);
                if (btn) {
                    const isSel = window.currentPriorityRankIndex === r;
                    btn.className = isSel
                        ? 'px-2.5 py-0.5 rounded-lg text-xs font-black bg-blue-600 text-white shadow-sm transition-all'
                        : 'px-2.5 py-0.5 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-200/60 transition-all';
                }
            });

            const rawChecked = window.getCheckedDutyList ? window.getCheckedDutyList() : (window.activeDutyMembersFilter?.[roleKey] || teamMembers);
            const checkedList = Array.isArray(rawChecked) ? rawChecked : [...teamMembers];
            const isFilterOn = window.dutyFilterModeEnabled?.[roleKey] !== false;

            const columnsConfig = isClean ? [
                { id: 'pt_8', name: '花園仔(男廁)', border: 'border-sky-300', bg: 'bg-sky-50/50', tagBg: 'bg-sky-600' },
                { id: 'pt_9', name: '女廁+傷健', border: 'border-rose-300', bg: 'bg-rose-50/50', tagBg: 'bg-rose-600' },
                { id: 'pt_3', name: '花園仔', border: 'border-green-300', bg: 'bg-green-50/50', tagBg: 'bg-green-600' },
                { id: 'pt_4', name: '魚檔', border: 'border-cyan-300', bg: 'bg-cyan-50/50', tagBg: 'bg-cyan-600' },
                { id: 'pt_1', name: '一樓+廁所', border: 'border-blue-300', bg: 'bg-blue-50/50', tagBg: 'bg-blue-600' },
                { id: 'pt_6', name: '機動', border: 'border-amber-300', bg: 'bg-amber-50/50', tagBg: 'bg-amber-600' },
                { id: 'unassigned', name: '待選/候補池', border: 'border-slate-300', bg: 'bg-slate-100/50', tagBg: 'bg-slate-600' }
            ] : [
                { id: 'pt_3', name: '花園仔', border: 'border-green-300', bg: 'bg-green-50/50', tagBg: 'bg-green-600' },
                { id: 'pt_4', name: '魚檔', border: 'border-cyan-300', bg: 'bg-cyan-50/50', tagBg: 'bg-cyan-600' },
                { id: 'pt_5', name: '整體巡邏', border: 'border-purple-300', bg: 'bg-purple-50/50', tagBg: 'bg-purple-600' },
                { id: 'pt_1', name: '客服室/機動', border: 'border-blue-300', bg: 'bg-blue-50/50', tagBg: 'bg-blue-600' },
                { id: 'unassigned', name: '待選/候補池', border: 'border-slate-300', bg: 'bg-slate-100/50', tagBg: 'bg-slate-600' }
            ];

            let totalAssigned = 0;

            board.innerHTML = columnsConfig.map(col => {
                const rawMembers = matrix[col.id] || [];
                const members = isFilterOn ? rawMembers.filter(it => checkedList.includes(it.name)) : rawMembers;
                totalAssigned += (col.id !== 'unassigned' ? members.length : 0);

                const personCardsHtml = members.map((it, pIdx) => {
                    const name = it.name;
                    const rankNum = it.rank || (pIdx + 1);
                    const prof = window.getMemberProfile(name) || {};
                    const isMale = (prof.gender === '男');
                    const isOnDuty = checkedList.includes(name);

                    const colStyle = window.getMemberColorClass(name);

                    const rankBadgeStyle = rankNum === 1 
                        ? 'bg-amber-100 text-amber-900 border-amber-300 text-[8px]' 
                        : (rankNum === 2 ? 'bg-emerald-100 text-emerald-900 border-emerald-300 text-[8px]' : 'bg-sky-100 text-sky-900 border-sky-300 text-[8px]');
                    const rankIcon = rankNum === 1 ? '🥇' : (rankNum === 2 ? '🥈' : '🥉');
                    const safeMemberAttr = window.escAttr(name);

                    return `
                    <div id="p-card-${col.id}-${safeMemberAttr}-${rankNum}" draggable="true" data-member="${safeMemberAttr}" data-col="${col.id}" data-rank="${rankNum}"
                         class="priority-person-card rounded-xl px-2 py-[7px] border ${colStyle.bg} ${colStyle.border} shadow-2xs hover:shadow-xs flex items-center justify-between gap-1 cursor-grab active:cursor-grabbing mb-1.5 ${isOnDuty ? '' : 'opacity-50'}">
                        <div class="flex items-center space-x-1.5 min-w-0 flex-1">
                            <span data-idx-badge="1" class="w-4.5 h-4.5 rounded-full bg-slate-800 text-white font-mono text-[9px] font-black flex items-center justify-center shrink-0 leading-none shadow-2xs">${pIdx + 1}</span>
                            <div class="min-w-0 flex-1">
                                <div class="text-[11.5px] font-black text-slate-900 truncate leading-tight">${window.esc(name)}</div>
                                <div class="flex items-center gap-0.5 mt-0.5">
                                    <span class="px-1 py-0.1 rounded border ${rankBadgeStyle} font-black leading-none">${rankIcon}${rankNum}</span>
                                    <span class="text-[7.5px] font-mono text-slate-400 truncate leading-none">${window.esc(prof.id || '')}</span>
                                </div>
                            </div>
                        </div>
                        <span class="text-[8px] px-1 py-0.1 rounded font-black ${isMale ? 'bg-blue-100 text-blue-700' : 'bg-rose-100 text-rose-700'} shrink-0 leading-none">${window.esc(prof.gender || '女')}</span>
                    </div>`;
                }).join('');

                return `
                <div class="w-[145px] min-w-[145px] flex flex-col rounded-xl border ${col.border} ${col.bg} overflow-hidden shadow-2xs shrink-0">
                    <div class="px-2 py-1.5 border-b border-black/5 flex items-center justify-between shrink-0 bg-white/90">
                        <div class="flex items-center space-x-1 min-w-0">
                            <span class="w-1.5 h-1.5 rounded-full ${col.tagBg} shrink-0"></span>
                            <span class="font-black text-[11px] text-slate-800 truncate">${col.name}</span>
                        </div>
                        <span data-col-count="1" class="text-[9.5px] font-mono font-black text-slate-600 bg-slate-200/80 px-1 rounded-full shrink-0">${members.length}</span>
                    </div>
                    <div data-col-id="${col.id}" class="priority-col-dropzone flex-1 p-1.5 overflow-y-auto scrollbar-hide">
                        ${personCardsHtml}
                    </div>
                </div>`;
            }).join('');

            const totalBadge = $('priorityTotalAssignedCount');
            if (totalBadge) {
                const modeStr = window.currentPriorityRankIndex === 'ALL' ? '1~3志願三合一' : `第${window.currentPriorityRankIndex + 1}優先`;
                totalBadge.textContent = `已配置: ${totalAssigned} 人 (${modeStr})`;
            }

            window.setupPriorityBoardDragEvents();
        };

        window.setupPriorityBoardDragEvents = () => {
            const dropzones = document.querySelectorAll('.priority-col-dropzone');
            let draggedCard = null;

            document.querySelectorAll('.priority-person-card').forEach(card => {
                card.addEventListener('dragstart', (e) => {
                    draggedCard = card;
                    card.classList.add('dragging');
                    e.dataTransfer.setData('text/plain', card.dataset.member);
                    e.dataTransfer.effectAllowed = 'move';
                });
                card.addEventListener('dragend', () => {
                    if (draggedCard) draggedCard.classList.remove('dragging');
                    draggedCard = null;
                    dropzones.forEach(dz => dz.classList.remove('drag-over'));
                    window.capturePriorityBoardDomState();
                });

                card.addEventListener('touchstart', () => {
                    draggedCard = card;
                    card.classList.add('dragging');
                }, { passive: true });

                let priorityTouchRaf = 0;
                let lastTouchX = 0;
                let lastTouchY = 0;
                card.addEventListener('touchmove', (e) => {
                    if (!draggedCard) return;
                    const touch = e.touches[0];
                    if (!touch) return;
                    if (e.cancelable) e.preventDefault();
                    lastTouchX = touch.clientX;
                    lastTouchY = touch.clientY;
                    if (priorityTouchRaf) return;
                    priorityTouchRaf = requestAnimationFrame(() => {
                        priorityTouchRaf = 0;
                        if (!draggedCard) return;
                        const elUnder = document.elementFromPoint(lastTouchX, lastTouchY);
                        const zone = elUnder ? elUnder.closest('.priority-col-dropzone') : null;
                        dropzones.forEach(dz => dz.classList.toggle('drag-over', dz === zone));
                        if (zone) {
                            const afterElement = getDragAfterElement(zone, lastTouchY);
                            if (afterElement == null) {
                                if (zone.lastElementChild !== draggedCard) zone.appendChild(draggedCard);
                            } else if (draggedCard.nextElementSibling !== afterElement) {
                                zone.insertBefore(draggedCard, afterElement);
                            }
                        }
                    });
                }, { passive: false });

                const finishTouchDrag = () => {
                    if (priorityTouchRaf) { cancelAnimationFrame(priorityTouchRaf); priorityTouchRaf = 0; }
                    if (!draggedCard) return;
                    draggedCard.classList.remove('dragging');
                    draggedCard = null;
                    dropzones.forEach(dz => dz.classList.remove('drag-over'));
                    window.capturePriorityBoardDomState();
                };
                card.addEventListener('touchend', finishTouchDrag);
                card.addEventListener('touchcancel', finishTouchDrag);
            });

            if (window._priorityDragBlurHandler) {
                window.removeEventListener('blur', window._priorityDragBlurHandler);
            }
            window._priorityDragBlurHandler = () => {
                if (draggedCard) {
                    draggedCard.classList.remove('dragging');
                    draggedCard = null;
                    dropzones.forEach(dz => dz.classList.remove('drag-over'));
                }
            };
            window.addEventListener('blur', window._priorityDragBlurHandler);

            dropzones.forEach(zone => {
                let dragOverRaf = 0;
                let lastDragY = 0;
                zone.addEventListener('dragover', (e) => {
                    e.preventDefault();
                    zone.classList.add('drag-over');
                    lastDragY = e.clientY;
                    if (dragOverRaf) return;
                    dragOverRaf = requestAnimationFrame(() => {
                        dragOverRaf = 0;
                        if (!draggedCard) return;
                        const afterElement = getDragAfterElement(zone, lastDragY);
                        if (afterElement == null) {
                            if (zone.lastElementChild !== draggedCard) zone.appendChild(draggedCard);
                        } else if (draggedCard.nextElementSibling !== afterElement) {
                            zone.insertBefore(draggedCard, afterElement);
                        }
                    });
                });
                zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
                zone.addEventListener('drop', (e) => {
                    e.preventDefault();
                    zone.classList.remove('drag-over');
                    window.capturePriorityBoardDomState();
                });
            });

            function getDragAfterElement(container, y) {
                const draggableElements = [...container.querySelectorAll('.priority-person-card:not(.dragging)')];
                return draggableElements.reduce((closest, child) => {
                    const box = child.getBoundingClientRect();
                    const offset = y - box.top - box.height / 2;
                    if (offset < 0 && offset > closest.offset) return { offset: offset, element: child };
                    else return closest;
                }, { offset: Number.NEGATIVE_INFINITY }).element;
            }
        };

        window.savePositionPriorityMatrix = async () => {
            const isClean = window.currentMapRole === 'clean';
            if (!window.requireScheduleRoleAccess(isClean ? 'clean' : 'cs', 'edit')) return;
            if (!window.isAdminUnlocked?.() && !window.canCurrentUserEditMembers?.()) {
                return window.showToast?.('🔒 儲存優先度設定僅限授權主管或管理員', true);
            }
            window.capturePriorityBoardDomState();

            safeSetLocal('work_cache_loc_priority', window.locPriorityMatrix);
            safeSetLocal('work_cache_member_profiles', memberProfilesStore);

if (currentUser && db) {
                syncConfig('loc_priority', { matrix: window.locPriorityMatrix });
                const slimProfiles = window.shrinkDataForLocalStorage('work_cache_member_profiles', memberProfilesStore);
                syncConfig('member_profiles', { profiles: slimProfiles });
            }

            if ($('memberRosterModal') && !$('memberRosterModal').classList.contains('hidden')) {
                window.renderMemberRosterListsOnly?.();
            }
            if ($('scheduleManageModal')?.classList.contains('flex')) {
                window.renderScheduleManager(true);
            }

            window.showToast('✅ 看板排位與志願設定已儲存並同步！');
            window.closePositionPriorityModal();
        };
