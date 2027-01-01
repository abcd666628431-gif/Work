// 智慧排班工作台介面模組（左側人員抽屜、拖放互動、缺口雷達、手機介面）
        window.SmartSchedUI = {
            activeDateStr: '',
            subView: 'matrix', // 固定為原版崗位表
            showDetailMode: getLocal('work_cache_smart_detail_mode', false), // 圖3模式開關：開啟展開班次／休息時間／完排狀態／⚡排整行
            activeBrush: 'POPOVER',
            activePaintMember: null,
            dragScope: 'full', // 預設全天整班
            rosterFilter: 'all', // 'all' | 'todo' | 'male' | 'female'
            showRestBar: getLocal('work_cache_smart_restbar', true),
            classicSingleDayMode: getLocal('work_cache_classic_single_day', true),
            showCoverageRadar: getLocal('work_cache_smart_radar', true),
            autoRestOnGapAssign: getLocal('work_cache_smart_gap_autorest', true),
            searchQuery: '',
            onlyIssueMembers: false,
            showHealthDrawer: false,
            _studioDrag: null,
            _popoverState: null,

            setDragScope(scope) {
                const valid = ['full', 'morning', 'afternoon', 'evening', 'single'];
                this.dragScope = valid.includes(scope) ? scope : 'full';
                safeSetLocal('work_cache_smart_drag_scope', this.dragScope);
                this.refreshActiveView();
                if (['morning', 'afternoon', 'evening'].includes(this.dragScope)) {
                    requestAnimationFrame(() => {
                        const dStr = this.getActiveDateStr();
                        const sc = document.getElementById(`single-scroll-${dStr}`) || document.querySelector('#scheduleGridScrollArea .overflow-x-auto');
                        const firstActiveTh = sc?.querySelector('th[data-scope-active="1"]');
                        if (sc && firstActiveTh) {
                            sc.scrollTo({ left: Math.max(0, firstActiveTh.offsetLeft - 76), behavior: 'smooth' });
                        }
                    });
                }
            },

            _drawerCollapsedCls: '-translate-x-[calc(100%-34px)]',
            _drawerHoldUntil: 0,

            hasOpenDrawerOverlay() {
                if (document.getElementById('smartQuickPopover')) return true;
                if (document.getElementById('learningInsightsModal')) return true;
                const mp = document.getElementById('memberProfileModal');
                if (mp && !mp.classList.contains('hidden')) return true;
                return Array.from(document.body.children).some(el => {
                    if (!el || el.id === 'scheduleManageModal' || el.classList.contains('hidden')) return false;
                    return el.classList.contains('fixed') && el.classList.contains('inset-0');
                });
            },

            setLeftDrawerOpen(shouldOpen, { force = false } = {}) {
                const drawer = document.getElementById('schedLeftDrawer');
                if (!drawer) return;
                const collapsedCls = this._drawerCollapsedCls;
                if (shouldOpen) {
                    drawer.classList.remove(collapsedCls, '-translate-x-[calc(100%-22px)]');
                    drawer.classList.add('translate-x-0');
                } else {
                    if (!force && (drawer.dataset.pinned || this._studioDrag || this.hasOpenDrawerOverlay() || Date.now() < (this._drawerHoldUntil || 0))) {
                        return;
                    }
                    delete drawer.dataset.holdOpenAfterOverlay;
                    drawer.classList.add(collapsedCls);
                    drawer.classList.remove('translate-x-0');
                }
            },

            handleDrawerMouseEnter(drawer) {
                if (!drawer) return;
                delete drawer.dataset.holdOpenAfterOverlay;
                this.setLeftDrawerOpen(true);
            },

            handleDrawerMouseLeave(drawer) {
                if (!drawer) return;
                if (this._studioDrag) return;
                if (this.hasOpenDrawerOverlay() || Date.now() < (this._drawerHoldUntil || 0)) {
                    drawer.dataset.holdOpenAfterOverlay = '1';
                    return;
                }
                this.setLeftDrawerOpen(false);
            },

            toggleDetailMode(forceVal = null) {
                this.showDetailMode = (typeof forceVal === 'boolean') ? forceVal : !this.showDetailMode;
                safeSetLocal('work_cache_smart_detail_mode', this.showDetailMode);
                this._drawerHoldUntil = Date.now() + 400;
                this.refreshDrawerAndBanner();
                if (this.showDetailMode) {
                    this.setLeftDrawerOpen(true);
                }
            },

            toggleCardsView(forceVal = null) {
                const nextCards = (typeof forceVal === 'boolean') ? forceVal : (this.subView !== 'cards');
                this.setSubView(nextCards ? 'cards' : 'matrix');
            },


            setRosterFilter(f) {
                this.rosterFilter = f || 'all';
                this._drawerHoldUntil = Date.now() + 350;
                this.refreshDrawerAndBanner();
            },



            setAutoRestOnGapAssign(val) {
                this.autoRestOnGapAssign = !!val;
                safeSetLocal('work_cache_smart_gap_autorest', this.autoRestOnGapAssign);
            },

            openRadarGapPopover(e, dStr, locId, slotIdx) {
                if (this.activePaintMember) return;
                if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
                const isClean = window.currentMapRole === 'clean';
                const matrix = window.SmartSched.buildDayStateMatrix(dStr, isClean);
                const slots = matrix.slots;
                const reqFor = (i) => {
                    const sM = smartToMins(slots[i].start), eM = smartToMins(slots[i].end);
                    return window.SmartSched.getStationSlotQuota(locId, sM, eM, isClean).min;
                };
                const isShort = (i) => {
                    const req = reqFor(i);
                    return req > 0 && (matrix.stationCounts[locId]?.[i] || []).length < req;
                };
                let sIdx = slotIdx, eIdx = slotIdx;
                if (isShort(slotIdx)) {
                    while (sIdx > 0 && isShort(sIdx - 1)) sIdx--;
                    while (eIdx < slots.length - 1 && isShort(eIdx + 1)) eIdx++;
                }
                this.openGapCandidatePopover(e, dStr, locId, sIdx, eIdx);
            },

            getActiveDateStr() {
                const fiveDays = window.get5DayScheduleDates();
                const valid = fiveDays.map(d => d.dateStr);
                if (!this.activeDateStr || !valid.includes(this.activeDateStr)) {
                    this.activeDateStr = getNowInputStrs().date;
                    if (!valid.includes(this.activeDateStr)) this.activeDateStr = valid[2] || valid[0];
                }
                return this.activeDateStr;
            },

            setActiveDate(dStr) {
                this.closePopover();
                this.activeDateStr = dStr;
                if ($('memberRosterModal') && !$('memberRosterModal').classList.contains('hidden')) {
                    window.renderMemberRosterListsOnly?.();
                    window.updateRosterHeaderButtonsUI?.();
                }
                const isStationCards = window.scheduleViewLayout === 'station' && this.subView === 'cards';
                if (isStationCards || this.classicSingleDayMode) {
                    window.renderScheduleManager(false);
                } else {
                    window.renderScheduleManager(false);
                    const card = document.getElementById(`sched-day-card-${dStr}`);
                    const scroller = document.getElementById('scheduleGridScrollArea');
                    if (card && scroller) {
                        const sRect = scroller.getBoundingClientRect();
                        const cRect = card.getBoundingClientRect();
                        scroller.scrollTo({
                            top: Math.max(0, scroller.scrollTop + (cRect.top - sRect.top) - 6),
                            behavior: 'smooth'
                        });
                    }
                }
            },

            toggleClassicSingleDayMode(forceSingle = null) {
                this.classicSingleDayMode = (typeof forceSingle === 'boolean') ? forceSingle : !this.classicSingleDayMode;
                safeSetLocal('work_cache_classic_single_day', this.classicSingleDayMode);
                window.renderScheduleManager(false);
            },



            setSubView(mode) {
                this.closePopover();
                this.subView = mode === 'cards' ? 'cards' : 'matrix';
                safeSetLocal('work_cache_smart_studio_view', this.subView);
                this.refreshActiveView();
            },

            toggleHealthDrawer() {
                this.showHealthDrawer = !this.showHealthDrawer;
                this.refreshSharedBannerOnly();
            },



            closePopover() {
                document.getElementById('smartQuickPopover')?.remove();
                this._popoverState = null;
                document.querySelectorAll('.smart-slot-cell.is-drag-selected').forEach(el => el.classList.remove('is-drag-selected'));
            },

            _bannerRefreshRaf: null,
            scheduleBannerRefresh() {
                if (this._bannerRefreshRaf) return;
                this._bannerRefreshRaf = requestAnimationFrame(() => {
                    this._bannerRefreshRaf = null;
                    this.refreshDrawerAndBanner(false);
                });
            },

            refreshDrawerAndBanner(preserveSearchFocus = false) {
                this.refreshSharedBannerOnly(preserveSearchFocus);
                this.refreshLeftDrawerOnly();
            },

            refreshLeftDrawerOnly() {
                window.refreshMobileBottomBar?.();
                const drawerInner = document.getElementById('schedLeftDrawerInner');
                if (!drawerInner) return;
                const isClean = window.currentMapRole === 'clean';
                const dStr = this.getActiveDateStr();
                const isDetail = !!this.showDetailMode;
                const widthCls = isDetail ? 'w-[244px]' : 'w-[214px]';
                const nextDrawerCls = `${widthCls} bg-[#f4f1ea]/95 backdrop-blur-xs border-r border-slate-300 shadow-2xl flex flex-col h-full overflow-hidden transition-[width] duration-150`;
                if (drawerInner.className !== nextDrawerCls) drawerInner.className = nextDrawerCls;

                // 若左側抽屜已在畫面且結構相同（同一組別、日期、詳情模式、篩選與成員順序），改原地修補狀態徽章與完排數字，避免重建所有人員頭像！
                const visibleMembers = window.SmartSched.getDutyMembers(isClean);
                const baseStructSig = `${isClean ? 'clean' : 'cs'}|${dStr}|${isDetail ? 1 : 0}|${this.rosterFilter}|${activeGridMember || ''}|${visibleMembers.join(',')}`;
                if (!isDetail && drawerInner.dataset.drawerStructSig === baseStructSig && drawerInner.firstElementChild) {
                    return;
                }
                if (isDetail && drawerInner.dataset.drawerStructSig === baseStructSig && this.rosterFilter !== 'todo' && drawerInner.firstElementChild) {
                    const matrix = window.SmartSched.buildDayStateMatrix(dStr, isClean);
                    const health = window.SmartSched.analyzeDayHealth(dStr, isClean);
                    const { slots, memberSlots } = matrix;
                    let onDutyCnt = 0, doneCnt = 0;
                    let canPatchAll = true;
                    const patches = [];
                    for (const name of visibleMembers) {
                        const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(name) : name;
                        const sw = window.getMemberShiftWindowOnDate(canon, dStr, isClean);
                        const sum = health.memberSummaries?.get(canon) || { isOff: sw.isOff, workMins: 0, restMins: 0, targetRestMins: 0, missingCount: 0, status: sw.isOff ? 'off' : 'missing' };
                        if (!sw.isOff) {
                            onDutyCnt++;
                            if (sum.status === 'ok') doneCnt++;
                        }
                        const safeAttr = canon.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
                        const cardEl = drawerInner.querySelector(`[data-studio-avatar-card="1"][data-member="${safeAttr}"]`);
                        if (!cardEl) {
                            const prof = window.getMemberProfile(canon);
                            const g = prof.gender || '女';
                            if ((this.rosterFilter === 'male' && g !== '男') || (this.rosterFilter === 'female' && g === '男')) continue;
                            canPatchAll = false;
                            break;
                        }
                        const rowSlots = memberSlots.get(canon) || [];
                        const restRanges = [];
                        let curR = null;
                        slots.forEach((sl, i) => {
                            if ((rowSlots[i] || []).includes('pt_7')) {
                                if (curR && curR.eIdx === i - 1) { curR.eIdx = i; curR.end = sl.end; }
                                else { if (curR) restRanges.push(curR); curR = { start: sl.start, end: sl.end, eIdx: i }; }
                            } else if (curR) { restRanges.push(curR); curR = null; }
                        });
                        if (curR) restRanges.push(curR);
                        patches.push({ cardEl, canon, sw, sum, restRanges });
                    }
                    if (canPatchAll) {
                        const compEl = drawerInner.querySelector('[data-drawer-complete-badge]');
                        if (compEl) {
                            const nextCompTxt = `完排 ${doneCnt}/${onDutyCnt}`;
                            if (compEl.textContent !== nextCompTxt) compEl.textContent = nextCompTxt;
                            const nextCompCls = `text-[9.5px] font-mono font-black px-1.5 py-[1px] rounded-full ${doneCnt === onDutyCnt && onDutyCnt > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-indigo-50 text-indigo-700'}`;
                            if (compEl.className !== nextCompCls) compEl.className = nextCompCls;
                        }
                        const todoBtn = drawerInner.querySelector('[data-drawer-todo-btn]');
                        if (todoBtn) {
                            const nextTodoTxt = `待${onDutyCnt - doneCnt}`;
                            if (todoBtn.textContent !== nextTodoTxt) todoBtn.textContent = nextTodoTxt;
                        }
                        const restSvgIcon = '<svg class="w-2.5 h-2.5 shrink-0 opacity-80" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/></svg>';
                        patches.forEach(({ cardEl, canon, sw, sum, restRanges }) => {
                            const safeNameAttr = window.jsAttr(canon);
                            const workH = parseFloat(((sum.workMins || 0) / 60).toFixed(1));
                            const restH = parseFloat(((sum.restMins || 0) / 60).toFixed(1));
                            const tgtH = parseFloat(((sum.targetRestMins || 0) / 60).toFixed(1));
                            let dotCls = 'bg-rose-500', statusHtml = '';
                            if (sum.isOff) {
                                dotCls = '';
                                statusHtml = '<span class="px-1 py-0 rounded bg-slate-200/90 text-slate-600 text-[8px] font-black leading-[13px]">例休</span>';
                            } else if (sum.status === 'ok') {
                                dotCls = 'bg-emerald-600/80';
                                statusHtml = `<span class="px-1 py-0 rounded bg-emerald-100/85 text-emerald-900 text-[8px] font-mono font-black leading-[13px]">上${workH}h·休${restH}h✓</span>`;
                            } else if (sum.status === 'conflict') {
                                statusHtml = `<span class="px-1 py-0 rounded bg-rose-100 text-rose-700 text-[8px] font-black leading-[13px]">⚠️衝突</span>`;
                            } else if (sum.status === 'lack_rest') {
                                const lackH = parseFloat(Math.max(0, tgtH - restH).toFixed(1));
                                statusHtml = `<span class="px-1 py-0 rounded bg-rose-100 text-rose-700 text-[8px] font-mono font-black leading-[13px]">少休${lackH}h</span><button type="button" onclick="event.stopPropagation(); window.SmartSched.autoFillMemberRest('${dStr}', '${safeNameAttr}')" class="px-1 py-0 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[8px] font-black leading-[13px] active:scale-95">補休</button>`;
                            } else if (sum.status === 'over_rest') {
                                const overH = parseFloat(Math.max(0, restH - tgtH).toFixed(1));
                                dotCls = 'bg-amber-400';
                                statusHtml = `<span class="px-1 py-0 rounded bg-amber-100 text-amber-800 text-[8px] font-mono font-black leading-[13px]">多休${overH}h</span>`;
                            } else {
                                const restTxt = tgtH > 0 ? `休${restH}/${tgtH}h` : `休${restH}h`;
                                statusHtml = `<span class="px-1 py-0 rounded bg-rose-100/85 text-rose-700 text-[8px] font-mono font-black leading-[13px]">漏${sum.missingCount}·${restTxt}</span>` + (sum.isRestLack ? `<button type="button" onclick="event.stopPropagation(); window.SmartSched.autoFillMemberRest('${dStr}', '${safeNameAttr}')" class="px-1 py-0 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[8px] font-black leading-[13px] active:scale-95">補休</button>` : '');
                            }
                            const dotEl = cardEl.querySelector('[data-smart-person-dot="1"]');
                            if (dotEl) {
                                const zCls = isClean ? 'z-20' : 'z-10';
                                const nextDotCls = dotCls
                                    ? `absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full ${dotCls} border border-white ${zCls} pointer-events-none`
                                    : `hidden`;
                                if (dotEl.className !== nextDotCls) dotEl.className = nextDotCls;
                            }
                            const shiftEl = cardEl.querySelector('[data-smart-person-shift="1"]');
                            if (shiftEl && sw) {
                                const nextLabel = String(sw.label || '');
                                if (shiftEl.textContent !== nextLabel) shiftEl.textContent = nextLabel;
                                if (shiftEl.title !== nextLabel) shiftEl.title = nextLabel;
                            }
                            const stHost = cardEl.querySelector('[data-smart-person-status]');
                            if (stHost && stHost.dataset.stSig !== statusHtml) {
                                stHost.dataset.stSig = statusHtml;
                                stHost.innerHTML = statusHtml;
                            }
                            const restHost = cardEl.querySelector('[data-smart-person-rest]');
                            if (restHost) {
                                const restChipHtml = restRanges.length
                                    ? `<button type="button" onclick="event.stopPropagation(); window.SmartSchedUI.openRestPickerPopover(event, '${dStr}', '${safeNameAttr}')" class="inline-flex items-center gap-0.5 px-1 py-0 rounded bg-emerald-100/75 hover:bg-emerald-200/80 text-emerald-900 text-[8px] font-mono font-black leading-[13px] transition-colors shrink-0" title="點擊調整休息時段">${restSvgIcon}<span>${restRanges.map(r => r.start.slice(0, 5)).join(',')}</span></button>`
                                    : '';
                                if (restHost.dataset.rSig !== restChipHtml) {
                                    restHost.dataset.rSig = restChipHtml;
                                    restHost.innerHTML = restChipHtml;
                                }
                            }
                            cardEl.dataset.statusOk = sum.status === 'ok' ? '1' : '0';
                        });
                        return;
                    }
                }

                const nextHtml = this.buildLeftDrawerHtml();
                if (drawerInner.dataset.renderSig !== nextHtml) {
                    const prevListEl = drawerInner.querySelector('[data-drawer-scroll-list="1"]');
                    const prevTop = prevListEl ? prevListEl.scrollTop : drawerInner.scrollTop;
                    drawerInner.dataset.drawerStructSig = baseStructSig;
                    drawerInner.dataset.renderSig = nextHtml;
                    drawerInner.innerHTML = nextHtml;
                    const nextListEl = drawerInner.querySelector('[data-drawer-scroll-list="1"]');
                    if (nextListEl) nextListEl.scrollTop = prevTop;
                    if (window.lucide) lucide.createIcons({ root: drawerInner });
                }
            },

            refreshSharedBannerOnly(preserveSearchFocus = false) {
                const host = document.getElementById('schedSharedBannerHost');
                if (!host) return;
                const layoutMode = window.scheduleViewLayout || 'station';
                const normLayout = layoutMode === 'smart' ? 'station' : layoutMode;
                const isStation = normLayout === 'station';
                const isStationCards = isStation && this.subView === 'cards';
                const isClean = window.currentMapRole === 'clean';
                const roleKey = isClean ? 'clean' : 'cs';
                const fiveDays = window.get5DayScheduleDates();
                const dStr = this.getActiveDateStr();
                const autoRestOn = this.autoRestOnGapAssign !== false;
                const bannerStructSig = `${normLayout}|${isStationCards ? 1 : 0}|${roleKey}|${dStr}|${this.classicSingleDayMode ? 1 : 0}|${autoRestOn ? 1 : 0}|${fiveDays.map(d => d.dateStr).join(',')}|${this.showHealthDrawer ? 1 : 0}`;

                // 結構相同時原地修補計數、復原/重做狀態與補缺口按鈕顯隱，完全不拆掉發光按鈕與輸入框！
                if (host.dataset.bannerStructSig === bannerStructSig && host.querySelector('[data-banner-root="1"]')) {
                    const health = window.SmartSched.analyzeDayHealth(dStr, isClean);
                    const learnSettings = window.schedLearningModel.settings || {};
                    const weightPct = Math.round((learnSettings.weight ?? 0.65) * 100);
                    const totalGapCount = health.issues.filter(i => i.type === 'gap').length;
                    const undoCount = window.SmartSched.undoStack.length;
                    const redoCount = window.SmartSched.redoStack.length;

                    const aiW = host.querySelector('[data-banner-ai-weight]');
                    const nextAiW = learnSettings.enabled !== false ? `${weightPct}%` : '關';
                    if (aiW && aiW.textContent !== nextAiW) aiW.textContent = nextAiW;

                    const undoBtn = host.querySelector('[data-banner-undo]');
                    if (undoBtn) {
                        undoBtn.disabled = !undoCount;
                        const nextUndoCls = `px-2 py-0.5 rounded-full text-[11px] font-black flex items-center gap-1 whitespace-nowrap ${undoCount ? 'text-slate-700 hover:bg-slate-900/5 active:scale-95' : 'text-slate-300 cursor-not-allowed'}`;
                        if (undoBtn.className !== nextUndoCls) undoBtn.className = nextUndoCls;
                    }
                    const redoBtn = host.querySelector('[data-banner-redo]');
                    if (redoBtn) {
                        redoBtn.disabled = !redoCount;
                        const nextRedoCls = `px-2 py-0.5 rounded-full text-[11px] font-black flex items-center gap-1 whitespace-nowrap ${redoCount ? 'text-slate-700 hover:bg-slate-900/5 active:scale-95' : 'text-slate-300 cursor-not-allowed'}`;
                        if (redoBtn.className !== nextRedoCls) redoBtn.className = nextRedoCls;
                    }
                    const gapBtn = host.querySelector('[data-banner-gap-btn]');
                    const gapCnt = host.querySelector('[data-banner-gap-count]');
                    const fullBadge = host.querySelector('[data-banner-full-badge]');
                    if (gapBtn && fullBadge) {
                        gapBtn.classList.toggle('hidden', totalGapCount <= 0);
                        fullBadge.classList.toggle('hidden', totalGapCount > 0);
                        if (gapCnt && gapCnt.textContent !== String(totalGapCount)) gapCnt.textContent = String(totalGapCount);
                    }
                    return;
                }

                const searchEl = document.getElementById('smartMemberSearchInput');
                const selStart = preserveSearchFocus && searchEl ? searchEl.selectionStart : null;
                const prevHealthScroll = document.querySelector('#smartHealthPanel .overflow-y-auto')?.scrollTop || 0;
                const nextBannerHtml = this.buildSharedBannerHtml(layoutMode);
                if (host.dataset.renderSig !== nextBannerHtml) {
                    host.dataset.bannerStructSig = bannerStructSig;
                    host.dataset.renderSig = nextBannerHtml;
                    host.innerHTML = nextBannerHtml;
                    const nextHealthScroll = document.querySelector('#smartHealthPanel .overflow-y-auto');
                    if (nextHealthScroll && prevHealthScroll > 0) nextHealthScroll.scrollTop = prevHealthScroll;
                    if (window.lucide) lucide.createIcons({ root: host });
                }
                if (preserveSearchFocus) {
                    const newSearch = document.getElementById('smartMemberSearchInput');
                    if (newSearch) {
                        newSearch.focus();
                        if (selStart !== null) {
                            try { newSearch.setSelectionRange(selStart, selStart); } catch (e) {}
                        }
                    }
                }
            },

            refreshActiveView(preserveSearchFocus = false) {
                const searchEl = preserveSearchFocus ? document.getElementById('smartMemberSearchInput') : null;
                const selStart = searchEl ? searchEl.selectionStart : null;
                window.renderScheduleManager(true);
                if (preserveSearchFocus) {
                    const newSearch = document.getElementById('smartMemberSearchInput');
                    if (newSearch) {
                        newSearch.focus();
                        if (selStart !== null) {
                            try { newSearch.setSelectionRange(selStart, selStart); } catch (e) {}
                        }
                    }
                }
            },

            buildSharedBannerHtml(layoutMode = window.scheduleViewLayout || 'station') {
                const normLayout = layoutMode === 'smart' ? 'station' : layoutMode;
                const isStation = normLayout === 'station';
                const isStationCards = isStation && this.subView === 'cards';
                const isClean = window.currentMapRole === 'clean';
                const roleKey = isClean ? 'clean' : 'cs';
                const fiveDays = window.get5DayScheduleDates();
                const dStr = this.getActiveDateStr();

                const matrix = window.SmartSched.buildDayStateMatrix(dStr, isClean);
                const health = window.SmartSched.analyzeDayHealth(dStr, isClean);
                const learnSummary = window.SchedLearning.getRoleSummary(roleKey);
                const learnSettings = window.schedLearningModel.settings || {};
                const weightPct = Math.round((learnSettings.weight ?? 0.65) * 100);
                const totalIssues = health.errCount + health.warnCount;
                const totalGapCount = health.issues.filter(i => i.type === 'gap').length;
                const curScope = this.dragScope || 'full';
                const autoRestOn = this.autoRestOnGapAssign !== false;

                const dayPillsHtml = fiveDays.map(d => {
                    const isAct = d.dateStr === dStr;
                    const dotCls = d.isToday
                        ? (isAct ? 'bg-emerald-400 ring-2 ring-emerald-200/80' : 'bg-emerald-500')
                        : (isAct ? 'bg-orange-400 ring-2 ring-orange-200/70' : 'bg-slate-400');
                    return `
                    <button type="button" onclick="window.SmartSchedUI.setActiveDate('${d.dateStr}')"
                        class="smart-day-pill px-2.5 py-1 rounded-full border text-left flex items-center gap-1.5 shrink-0 active:scale-95 ${isAct ? 'is-active' : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'}">
                        <span data-day-pill-dot="1" class="w-2 h-2 rounded-full ${dotCls} shrink-0"></span>
                        <span class="text-[11px] font-black leading-none">${d.relLabel.replace(' (當日)', '')}</span>
                        <span class="text-[10px] font-mono font-bold ${isAct ? 'text-indigo-100' : 'text-slate-400'}">${d.shortDate} ${d.weekDay.replace('週', '')}</span>
                    </button>`;
                }).join('');

                const isHealthFirstOpen = this.showHealthDrawer && !document.getElementById('smartHealthPanel');
                const healthDrawerHtml = this.showHealthDrawer ? `
                <div id="smartHealthPanel" class="mx-2 sm:mx-3 my-1.5 rounded-2xl bg-white border-2 ${health.errCount > 0 ? 'border-rose-200' : (health.warnCount > 0 ? 'border-amber-200' : 'border-emerald-200')} shadow-sm overflow-hidden shrink-0 ${isHealthFirstOpen ? 'animate-pop-in' : ''}">
                    <div class="px-3 py-2 ${health.errCount > 0 ? 'bg-rose-50/70' : (health.warnCount > 0 ? 'bg-amber-50/70' : 'bg-emerald-50/70')} border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2 text-xs font-black text-slate-800">
                            <i data-lucide="stethoscope" class="w-4 h-4 ${health.errCount > 0 ? 'text-rose-600' : 'text-emerald-600'}"></i>
                            <span>排班健康診斷（${dStr}）</span>
                            <span class="text-[10.5px] font-mono px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700">
                                嚴重 ${health.errCount} · 提醒 ${health.warnCount}
                            </span>
                        </div>
                        <div class="flex items-center gap-1.5">
                            ${totalIssues > 0 ? `
                            <button type="button" onclick="window.SmartSched.autoFixAll('${dStr}')"
                                class="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-black flex items-center gap-1 shadow-2xs active:scale-95">
                                <i data-lucide="wand-2" class="w-3.5 h-3.5"></i>一鍵全部修復
                            </button>` : ''}
                            <button type="button" onclick="window.SmartSchedUI.toggleHealthDrawer()" class="p-1 text-slate-400 hover:text-slate-700 rounded-lg">
                                <i data-lucide="x" class="w-4 h-4"></i>
                            </button>
                        </div>
                    </div>
                    <div class="p-2.5 max-h-[210px] overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        ${health.issues.length === 0
                            ? '<div class="col-span-full py-4 text-center text-xs font-black text-emerald-700 flex items-center justify-center gap-1.5"><i data-lucide="check-circle-2" class="w-4 h-4"></i>太棒了！此日所有核心崗位、性別規範與休息皆完美無缺！</div>'
                            : health.issues.map((iss, idx) => {
                                const isErr = iss.severity === 'err';
                                const topCand = iss.candidates && iss.candidates[0];
                                const btnLabel = iss.type === 'gap'
                                    ? (topCand ? `補入 ${topCand.canon}` : '無空閒人選')
                                    : (iss.type === 'missing_rest' ? '依習慣排休' : (iss.type === 'unassigned' ? '依習慣補齊' : '一鍵修復'));
                                const disabled = iss.type === 'gap' && !topCand;
                                return `
                                <div class="p-2 rounded-xl border ${isErr ? 'bg-rose-50/50 border-rose-200' : 'bg-amber-50/50 border-amber-200'} flex items-center justify-between gap-2">
                                    <div class="min-w-0">
                                        <div class="text-[11.5px] font-black ${isErr ? 'text-rose-800' : 'text-amber-900'} truncate">${window.esc(iss.title)}</div>
                                        <div class="text-[10px] font-bold text-slate-600 truncate">${window.esc(iss.detail)}${topCand ? ` · AI推薦：${window.esc(topCand.canon)}` : ''}</div>
                                    </div>
                                    <button type="button" ${disabled ? 'disabled' : `onclick="window.SmartSched.autoFixIssue('${dStr}', ${idx})"`}
                                        class="px-2 py-1 rounded-lg text-[10.5px] font-black shrink-0 transition-all active:scale-95 ${disabled ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'bg-white hover:bg-indigo-600 hover:text-white text-indigo-700 border border-indigo-200 shadow-2xs'}">
                                        ${window.esc(btnLabel)}
                                    </button>
                                </div>`;
                            }).join('')}
                    </div>
                </div>` : '';

                const undoCount = window.SmartSched.undoStack.length;
                const redoCount = window.SmartSched.redoStack.length;
                const maleDutyCnt = matrix.members.filter(m => {
                    const sw = window.getMemberShiftWindowOnDate(m, dStr, isClean);
                    return !sw.isOff && (window.getMemberProfile(m)?.gender || '女') === '男';
                }).length;
                const femaleDutyCnt = Math.max(0, health.onDutyCount - maleDutyCnt);

                return `
                <div data-banner-root="1" class="w-full bg-[#faf8f4] border-b border-[#dfd8ca]">
                    <div class="px-2 sm:px-3 py-1.5 border-b border-[#ebe5d9] flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
                        <div class="flex items-center gap-1.5 overflow-x-auto scrollbar-hide py-0.5 max-w-full">
                            ${dayPillsHtml}
                            ${!isStationCards ? `
                            <div class="h-4 w-[1px] bg-slate-300/70 mx-0.5 shrink-0"></div>
                            <div class="inline-flex bg-slate-200/75 p-0.5 rounded-full border border-slate-300/60 shrink-0">
                                <button type="button" onclick="window.SmartSchedUI.toggleClassicSingleDayMode(true)"
                                    class="px-2 py-0.5 rounded-full text-[10.5px] font-black transition-all ${this.classicSingleDayMode ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}">單日</button>
                                <button type="button" onclick="window.SmartSchedUI.toggleClassicSingleDayMode(false)"
                                    class="px-2 py-0.5 rounded-full text-[10.5px] font-black transition-all ${!this.classicSingleDayMode ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}">全部5日</button>
                            </div>` : ''}
                        </div>

                        <div class="flex items-center gap-1.5 sm:gap-2 flex-wrap ml-auto">
                            <button type="button" onclick="window.SmartSched.runLearnedAutoAssign('${dStr}')"
                                class="apple-ai-neon-btn px-3.5 py-1 rounded-full text-[11.5px] font-black flex items-center gap-1.5"
                                title="逐個崗位選擇今日主力、頂更與後備人選，完成後直接排入班表">
                                <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                                    <defs>
                                        <linearGradient id="aiNeonStarGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                                            <stop offset="0%" stop-color="#14b8a6"/>
                                            <stop offset="50%" stop-color="#6366f1"/>
                                            <stop offset="100%" stop-color="#d946ef"/>
                                        </linearGradient>
                                    </defs>
                                    <path d="M12 2.5C12.5 8.2 15.8 11.5 21.5 12C15.8 12.5 12.5 15.8 12 21.5C11.5 15.8 8.2 12.5 2.5 12C8.2 11.5 11.5 8.2 12 2.5Z" fill="url(#aiNeonStarGrad)"/>
                                </svg>
                                <span class="apple-ai-text tracking-tight">智慧排班</span>
                                <span data-banner-ai-weight class="text-[9.5px] bg-indigo-50 text-indigo-700 border border-indigo-200/80 px-1.5 py-[0.5px] rounded-full font-mono">${learnSettings.enabled !== false ? `${weightPct}%` : '關'}</span>
                            </button>

                            <button type="button" onclick="window.toggleDayCardActionMenu('${dStr}', event)"
                                class="apple-glass-pill px-2.5 py-1 rounded-full text-slate-700 text-[11px] font-bold flex items-center gap-1"
                                title="導出 Excel、導出崗位／休息文字、複製昨日、智慧排班、匯入 CSV">
                                <i data-lucide="sliders-horizontal" class="w-3.5 h-3.5 text-slate-500"></i>
                                <span class="hidden md:inline">排班工具</span>
                                <i data-lucide="chevron-down" class="w-3 h-3 text-slate-400"></i>
                            </button>
                        </div>
                    </div>

                    <div class="px-2 sm:px-3 py-1.5 bg-[#f7f4ed] flex items-center justify-between gap-1.5 sm:gap-2 overflow-x-auto scrollbar-hide">
                        <div class="flex items-center gap-1.5 shrink-0">
                            <div class="apple-glass-pill inline-flex items-center rounded-full px-1 py-0.5">
                                <button type="button" data-banner-undo onclick="window.SmartSched.undo()" ${undoCount ? '' : 'disabled'}
                                    class="px-2 py-0.5 rounded-full text-[11px] font-black flex items-center gap-1 whitespace-nowrap ${undoCount ? 'text-slate-700 hover:bg-slate-900/5 active:scale-95' : 'text-slate-300 cursor-not-allowed'}" title="復原 (Ctrl+Z)">
                                    <i data-lucide="undo-2" class="w-3.5 h-3.5"></i><span>復原</span>
                                </button>
                                <div class="w-[1px] h-3.5 bg-slate-200 mx-0.5"></div>
                                <button type="button" data-banner-redo onclick="window.SmartSched.redo()" ${redoCount ? '' : 'disabled'}
                                    class="px-2 py-0.5 rounded-full text-[11px] font-black flex items-center gap-1 whitespace-nowrap ${redoCount ? 'text-slate-700 hover:bg-slate-900/5 active:scale-95' : 'text-slate-300 cursor-not-allowed'}" title="重做 (Ctrl+Y)">
                                    <i data-lucide="redo-2" class="w-3.5 h-3.5"></i><span>重做</span>
                                </button>
                            </div>
                        </div>

                        <div class="flex items-center gap-1.5 shrink-0">
                            ${isStation ? `
                            <label class="apple-glass-pill inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-black text-slate-700 cursor-pointer select-none" title="拖放排整行時自動為該員預留合法休息時間">
                                <input type="checkbox" class="sr-only" ${autoRestOn ? 'checked' : ''} onchange="window.SmartSchedUI.setAutoRestOnGapAssign(this.checked); window.SmartSchedUI.refreshSharedBannerOnly();">
                                <span>自動排休</span>
                                <span class="apple-ios-switch ${autoRestOn ? 'is-on' : ''}" aria-hidden="true"></span>
                            </label>

                            <button type="button" data-banner-gap-btn onclick="window.SmartSched.fillRemainingGapsOnly('${dStr}')"
                                class="gap-earth-bezel-btn text-[11px] font-black ${totalGapCount > 0 ? '' : 'hidden'}"
                                title="保留你已排好的崗位，只把剩餘缺口自動補滿">
                                <span class="gap-earth-bezel-inner">
                                    <svg class="w-3.5 h-3.5 shrink-0 text-slate-400" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                        <path d="M10.2 3.2C10.7 7.8 13.2 10.3 17.8 10.8C13.2 11.3 10.7 13.8 10.2 18.4C9.7 13.8 7.2 11.3 2.6 10.8C7.2 10.3 9.7 7.8 10.2 3.2Z"/>
                                        <path d="M18.2 13.6C18.5 15.8 19.6 16.9 21.8 17.2C19.6 17.5 18.5 18.6 18.2 20.8C17.9 18.6 16.8 17.5 14.6 17.2C16.8 16.9 17.9 15.8 18.2 13.6Z" opacity="0.85"/>
                                        <path d="M11.6 18.4C11.8 19.6 12.4 20.2 13.6 20.4C12.4 20.6 11.8 21.2 11.6 22.4C11.4 21.2 10.8 20.6 9.6 20.4C10.8 20.2 11.4 19.6 11.6 18.4Z" opacity="0.72"/>
                                    </svg>
                                    <span class="text-slate-900 tracking-tight">補齊缺口</span>
                                    <span data-banner-gap-count class="text-[9.5px] bg-stone-100 text-stone-700 border border-stone-200 px-1.5 py-[0.5px] rounded-full font-mono">${totalGapCount}</span>
                                </span>
                            </button>
                            <span data-banner-full-badge class="apple-glass-pill px-2.5 py-1 rounded-full text-emerald-700 text-[10.5px] font-black inline-flex items-center gap-1 ${totalGapCount > 0 ? 'hidden' : ''}"><span class="w-2 h-2 rounded-full bg-emerald-500"></span><span>全場夠人</span></span>
                            ` : ''}

                            <button type="button" onclick="window.clearSingleDaySchedule('${dStr}')"
                                class="apple-glass-pill px-2.5 py-1 rounded-full text-rose-600 text-[10.5px] font-bold flex items-center gap-1"
                                title="清空此日排班">
                                <i data-lucide="trash-2" class="w-3 h-3 text-rose-500"></i><span>清空此日</span>
                            </button>
                        </div>
                    </div>
                </div>`;
            },

            buildLeftDrawerHtml() {
                const isClean = window.currentMapRole === 'clean';
                const roleKey = isClean ? 'clean' : 'cs';
                const dStr = this.getActiveDateStr();
                const isDetail = !!this.showDetailMode;
                const matrix = window.SmartSched.buildDayStateMatrix(dStr, isClean);
                const health = window.SmartSched.analyzeDayHealth(dStr, isClean);
                const { slots, memberSlots } = matrix;

                const visibleMembers = window.SmartSched.getDutyMembers(isClean);

                const memberMetaList = visibleMembers.map(name => {
                    const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(name) : name;
                    const prof = window.getMemberProfile(canon);
                    const sw = window.getMemberShiftWindowOnDate(canon, dStr, isClean);
                    const stats = window.SchedLearning.getMemberStats(roleKey, canon);
                    const sum = health.memberSummaries?.get(canon) || { isOff: sw.isOff, workMins: 0, restMins: 0, targetRestMins: 0, missingCount: 0, status: sw.isOff ? 'off' : 'missing' };
                    const rowSlots = memberSlots.get(canon) || [];
                    const restRanges = [];
                    let curR = null;
                    slots.forEach((sl, i) => {
                        if ((rowSlots[i] || []).includes('pt_7')) {
                            if (curR && curR.eIdx === i - 1) { curR.eIdx = i; curR.end = sl.end; }
                            else { if (curR) restRanges.push(curR); curR = { start: sl.start, end: sl.end, eIdx: i }; }
                        } else if (curR) { restRanges.push(curR); curR = null; }
                    });
                    if (curR) restRanges.push(curR);
                    return { name, canon, prof, sw, stats, sum, restRanges };
                });

                const onDutyAll = memberMetaList.filter(m => !m.sw.isOff);
                const completedCount = onDutyAll.filter(m => m.sum.status === 'ok').length;
                const todoCount = onDutyAll.length - completedCount;

                const filtered = memberMetaList.filter(item => {
                    if (!isDetail) return true;
                    if (this.rosterFilter === 'todo' && (item.sw.isOff || item.sum.status === 'ok')) return false;
                    if (this.rosterFilter === 'male' && (item.prof.gender || '女') !== '男') return false;
                    if (this.rosterFilter === 'female' && (item.prof.gender || '女') === '男') return false;
                    return true;
                });

                const maleList = filtered.filter(m => (isDetail ? !m.sw.isOff : true) && (m.prof.gender || '女') === '男');
                const femaleList = filtered.filter(m => (isDetail ? !m.sw.isOff : true) && (m.prof.gender || '女') !== '男');
                const offList = isDetail ? filtered.filter(m => m.sw.isOff) : [];

                const renderDrawerMember = ({ name, canon, prof, sw, stats, sum, restRanges }) => {
                    const col = window.getMemberColorClass(canon);
                    const sel = activeGridMember === canon || activeGridMember === name;
                    const safeNameAttr = window.jsAttr(canon);
                    const dispName = window.getScheduleDisplayLabel ? window.getScheduleDisplayLabel(canon) : canon;
                    const topLearned = stats.topStations[0];
                    const hasUniqueId = prof.id && prof.id.trim() !== '' && prof.id.trim().toUpperCase() !== canon.trim().toUpperCase();
                    const gender = prof.gender || '女';

                    const affinityPillHtml = topLearned
                        ? `<button type="button" draggable="false" data-ai-affinity="1" onmousedown="event.stopPropagation()" onclick="event.stopPropagation(); window.SchedLearning.openModal('${safeNameAttr}')" class="text-[8px] font-black px-1 py-0 rounded cursor-pointer transition-colors ${sel && !isDetail ? 'bg-white/25 hover:bg-white/35 text-white' : 'bg-indigo-100/80 hover:bg-indigo-200/80 text-indigo-700'} shrink-0 leading-[13px]" title="點擊查看 ${window.escAttr(canon)} 的 AI 數據學習習慣詳情（最常排：${window.escAttr(getSmartStationLabel(topLearned.locId, isClean))} ${topLearned.pct}%）">🧠${window.esc(getSmartCellShortLabel(topLearned.locId, isClean))}${topLearned.pct}%</button>`
                        : '';

                    if (!isDetail) {
                        return `
                        <div draggable="${sum.isOff ? 'false' : 'true'}"
                            data-studio-avatar-card="1"
                            data-drag-type="member"
                            data-member="${window.escAttr(canon)}"
                            data-name="${window.escAttr(canon)}"
                            data-gender="${gender}"
                            data-off="${sum.isOff ? '1' : '0'}"
                            data-detail-mode="0"
                            data-top-loc="${topLearned ? topLearned.locId : ''}"
                            data-date="${dStr}"
                            class="w-full cursor-pointer member-btn-container relative"
                            onclick="window.selectGridMember('${safeNameAttr}')"
                            title="點擊選取單格點選／拖選排班；按住拖曳到右側崗位表整行排入（放手前即時預覽）">
                            <div data-drawer-card-box="1" class="relative w-full pl-2 pr-1.5 py-[2.5px] text-[11px] font-bold transition-colors flex items-center justify-between gap-1 ${sel ? `${col.activeBg} text-white` : `${col.bg} ${col.text} hover:brightness-95`}">
                                <div class="flex items-center gap-1.5 min-w-0" ondblclick="event.stopPropagation(); window.openMemberProfilePopup('${safeNameAttr}', '成員資料')">
                                    ${isClean
                                        ? window.buildCleanAvatarBadgeHtml(prof, {
                                            sizeCls: 'w-[20px] h-[20px]',
                                            haloInset: '-inset-[1.5px]',
                                            borderCls: 'border border-white',
                                            wrapExtra: 'sched-avatar-trigger cursor-pointer',
                                            attrs: `draggable="false" onmousedown="event.stopPropagation()" onclick="event.stopPropagation(); window.openMemberProfilePopup('${safeNameAttr}', '成員資料')" title="點擊進入個人資料"`
                                        })
                                        : (prof.avatar
                                            ? `<img src="${window.escAttr(prof.avatar)}" draggable="false" onmousedown="event.stopPropagation()" onclick="event.stopPropagation(); window.openMemberProfilePopup('${safeNameAttr}', '成員資料')" title="點擊進入個人資料" class="sched-avatar-trigger w-[20px] h-[20px] rounded-full object-cover shrink-0 border border-white/70 cursor-pointer">`
                                            : `<span draggable="false" onmousedown="event.stopPropagation()" onclick="event.stopPropagation(); window.openMemberProfilePopup('${safeNameAttr}', '成員資料')" title="點擊進入個人資料" class="sched-avatar-trigger w-[20px] h-[20px] rounded-full bg-white/75 text-slate-800 border border-white/80 flex items-center justify-center text-[9.5px] font-black shrink-0 cursor-pointer">${window.esc(canon.slice(0, 1))}</span>`)}
                                    <span class="truncate">${window.esc(hasUniqueId ? canon : dispName)}</span>
                                    ${hasUniqueId && !topLearned ? `<span class="text-[8px] font-mono opacity-75 shrink-0">${window.esc(prof.id.trim())}</span>` : ''}
                                </div>
                                ${affinityPillHtml}
                                <div data-drop-hint="1" class="hidden pointer-events-none absolute inset-0 bg-indigo-600/92 text-white font-black text-[10px] items-center justify-center gap-1"></div>
                            </div>
                        </div>`;
                    }

                    const workH = parseFloat(((sum.workMins || 0) / 60).toFixed(1));
                    const restH = parseFloat(((sum.restMins || 0) / 60).toFixed(1));
                    const tgtH = parseFloat(((sum.targetRestMins || 0) / 60).toFixed(1));
                    let ringCls = 'border-slate-300', dotCls = 'bg-rose-500', statusHtml = '';
                    if (sum.isOff) {
                        dotCls = '';
                        statusHtml = '<span class="px-1 py-0 rounded bg-slate-200/90 text-slate-600 text-[8px] font-black leading-[13px]">例休</span>';
                    } else if (sum.status === 'ok') {
                        ringCls = 'border-emerald-600/45';
                        dotCls = 'bg-emerald-600/80';
                        statusHtml = `<span class="px-1 py-0 rounded bg-emerald-100/85 text-emerald-900 text-[8px] font-mono font-black leading-[13px]">上${workH}h·休${restH}h✓</span>`;
                    } else {
                        const tags = [];
                        const hasErr = sum.status === 'conflict' || sum.missingCount > 0 || sum.isRestLack;
                        ringCls = hasErr ? 'border-rose-400' : 'border-amber-400';
                        dotCls = hasErr ? 'bg-rose-500' : 'bg-amber-400';
                        if (sum.overlapCount > 0 || sum.genderErrCount > 0) {
                            tags.push('<span class="px-1 py-0 rounded bg-rose-100 text-rose-700 text-[8px] font-black leading-[13px]">⚠️衝突</span>');
                        }
                        if (sum.missingCount > 0) {
                            tags.push(`<span class="px-1 py-0 rounded bg-rose-100/90 text-rose-700 text-[8px] font-mono font-black leading-[13px]">漏${sum.missingCount}格</span>`);
                        }
                        if ((sum.extraSlotCount || 0) > 0) {
                            tags.push(`<span class="px-1 py-0 rounded bg-orange-100 text-orange-800 text-[8px] font-mono font-black leading-[13px]">多排${sum.extraSlotCount}格</span>`);
                        }
                        if (sum.isRestLack) {
                            const lackH = parseFloat(Math.max(0, tgtH - restH).toFixed(1));
                            tags.push(`<span class="px-1 py-0 rounded bg-rose-100 text-rose-700 text-[8px] font-mono font-black leading-[13px]">少休${lackH}h</span><button type="button" onclick="event.stopPropagation(); window.SmartSched.autoFillMemberRest('${dStr}', '${safeNameAttr}')" class="px-1 py-0 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[8px] font-black leading-[13px] active:scale-95">補休</button>`);
                        } else if (sum.isRestOver) {
                            const overH = parseFloat(Math.max(0, restH - tgtH).toFixed(1));
                            tags.push(`<span class="px-1 py-0 rounded bg-amber-100 text-amber-800 text-[8px] font-mono font-black leading-[13px]">多休${overH}h</span>`);
                        }
                        if (!tags.length) {
                            const restTxt = tgtH > 0 ? `休${restH}/${tgtH}h` : `休${restH}h`;
                            tags.push(`<span class="px-1 py-0 rounded bg-rose-100/85 text-rose-700 text-[8px] font-mono font-black leading-[13px]">未排·${restTxt}</span>`);
                        }
                        statusHtml = tags.join('');
                    }

                    const restSvgIcon = '<svg class="w-2.5 h-2.5 shrink-0 opacity-80" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/></svg>';
                    const restChipHtml = restRanges.length
                        ? `<button type="button" onclick="event.stopPropagation(); window.SmartSchedUI.openRestPickerPopover(event, '${dStr}', '${safeNameAttr}')"
                            class="inline-flex items-center gap-0.5 px-1 py-0 rounded bg-emerald-100/75 hover:bg-emerald-200/80 text-emerald-900 text-[8px] font-mono font-black leading-[13px] transition-colors shrink-0"
                            title="點擊調整休息時段">${restSvgIcon}<span>${restRanges.map(r => r.start.slice(0, 5)).join(',')}</span></button>`
                        : '';

                    const isMaleCard = gender === '男';
                    const detailGenderBg = isMaleCard ? 'bg-sky-50/95 hover:bg-sky-100/90' : 'bg-rose-50/95 hover:bg-rose-100/90';
                    const detailBoxCls = sum.isOff
                        ? 'bg-slate-50/90 opacity-55'
                        : (sel
                            ? 'bg-indigo-100/95 ring-2 ring-inset ring-indigo-500'
                            : detailGenderBg);

                    return `
                    <div draggable="${sum.isOff ? 'false' : 'true'}"
                        data-studio-avatar-card="1"
                        data-drag-type="member"
                        data-member="${window.escAttr(canon)}"
                        data-name="${window.escAttr(canon)}"
                        data-gender="${gender}"
                        data-off="${sum.isOff ? '1' : '0'}"
                        data-detail-mode="1"
                        data-status-ok="${sum.status === 'ok' ? '1' : '0'}"
                        data-paint-selected="${sel ? '1' : '0'}"
                        data-top-loc="${topLearned ? topLearned.locId : ''}"
                        data-date="${dStr}"
                        class="w-full cursor-pointer member-btn-container relative"
                        onclick="${sum.isOff ? '' : `window.selectGridMember('${safeNameAttr}')`}"
                        title="${sum.isOff ? '今日例休' : '點擊選取單格點選／拖選排班；拖曳到右側崗位表整行排入'}">
                        <div data-drawer-card-box="1" class="relative w-full pl-2 pr-1.5 py-[2px] transition-colors flex items-center gap-1.5 ${detailBoxCls}">
                            ${isClean
                                ? window.buildCleanAvatarBadgeHtml(prof, {
                                    sizeCls: 'w-6 h-6',
                                    haloInset: '-inset-[2px]',
                                    borderCls: `border-[1.5px] ${sel ? 'border-indigo-600' : 'border-white'}`,
                                    wrapExtra: 'sched-avatar-trigger cursor-pointer',
                                    attrs: `draggable="false" onmousedown="event.stopPropagation()" onclick="event.stopPropagation(); window.openMemberProfilePopup('${safeNameAttr}', '成員資料')" title="點擊進入個人資料"`,
                                    overlayHtml: `<div class="sched-avatar-hover-mask"><svg class="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg></div>`,
                                    badgeHtml: `<span data-smart-person-dot="1" class="${dotCls ? `absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full ${dotCls} border border-white z-20 pointer-events-none` : 'hidden'}"></span>`
                                })
                                : `<div draggable="false" onmousedown="event.stopPropagation()" onclick="event.stopPropagation(); window.openMemberProfilePopup('${safeNameAttr}', '成員資料')" class="sched-avatar-trigger shrink-0 cursor-pointer" title="點擊進入個人資料">
                                    <div class="relative w-6 h-6 rounded-full overflow-hidden border-[1.5px] ${sel ? 'border-indigo-600' : ringCls}">
                                        ${prof.avatar
                                            ? `<img src="${window.escAttr(prof.avatar)}" class="w-full h-full object-cover">`
                                            : `<div class="w-full h-full ${col.bg} flex items-center justify-center text-[9.5px] font-black ${col.text}">${window.esc(canon.slice(0, 1))}</div>`}
                                        <div class="sched-avatar-hover-mask">
                                            <svg class="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>
                                        </div>
                                    </div>
                                    <span data-smart-person-dot="1" class="${dotCls ? `absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full ${dotCls} border border-white z-10 pointer-events-none` : 'hidden'}"></span>
                                </div>`}
                            <div class="min-w-0 flex-1 leading-none">
                                <div class="flex items-center justify-between gap-1 leading-[13px]">
                                    <div class="flex items-center gap-1 min-w-0">
                                        <span class="font-black text-[10.5px] ${sel ? 'text-indigo-900' : 'text-slate-900'} truncate">${window.esc(hasUniqueId ? canon : dispName)}</span>
                                        ${hasUniqueId ? `<span class="text-[8px] font-mono font-bold text-slate-500 shrink-0">${window.esc(prof.id.trim())}</span>` : ''}
                                    </div>
                                    ${affinityPillHtml}
                                </div>
                                <div data-drawer-detail-block="1" class="flex items-center justify-between gap-1 mt-[1.5px] leading-[13px] whitespace-nowrap">
                                    <div class="flex items-center gap-1 min-w-0 overflow-hidden">
                                        <span data-smart-person-shift="1" class="text-[8px] font-mono font-bold text-slate-600 truncate" title="${window.escAttr(sw.label)}">${window.esc(sw.label)}</span>
                                        <span data-smart-person-rest class="inline-flex items-center shrink-0">${restChipHtml}</span>
                                    </div>
                                    <span data-smart-person-status="${window.escAttr(canon)}" class="inline-flex items-center gap-0.5 shrink-0">${statusHtml}</span>
                                </div>
                            </div>
                            <div data-drop-hint="1" class="hidden pointer-events-none absolute inset-0 bg-indigo-600/92 text-white font-black text-[11px] items-center justify-center gap-1"></div>
                        </div>
                    </div>`;
                };

                const filterRowHtml = isDetail ? `
                    <div class="flex items-center justify-between gap-1 pt-0.5">
                        <span data-drawer-complete-badge class="text-[9.5px] font-mono font-black px-1.5 py-[1px] rounded-full ${completedCount === onDutyAll.length && onDutyAll.length > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-indigo-50 text-indigo-700'}">完排 ${completedCount}/${onDutyAll.length}</span>
                        <div class="inline-flex bg-slate-200/75 p-0.5 rounded-lg text-[9.5px] font-black">
                            ${[['all', '全'], ['todo', `待${todoCount}`], ['male', '男'], ['female', '女']].map(([k, lbl]) => `
                                <button type="button" ${k === 'todo' ? 'data-drawer-todo-btn' : ''} onclick="window.SmartSchedUI.setRosterFilter('${k}')"
                                    class="px-1.5 py-0.5 rounded-md transition-colors ${this.rosterFilter === k ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}">${lbl}</button>
                            `).join('')}
                        </div>
                    </div>` : '';

                return `
                <div class="space-y-1 shrink-0 px-1.5 pt-1.5 pb-1.5 border-b border-slate-300/80">
                    <div class="text-[10px] font-black text-slate-500 px-0.5 tracking-wider">排班工具</div>
                    <div class="flex gap-1">
                        ${!isClean ? `
                        <div class="flex-1 cursor-pointer member-btn-container" data-name="SPLITTER" onclick="window.selectGridMember('SPLITTER')">
                            <div data-drawer-card-box="1" class="w-full px-2 py-1 text-[10.5px] font-bold rounded-lg border transition-all flex items-center justify-center ${activeGridMember === 'SPLITTER' ? 'bg-indigo-600 text-white border-indigo-700 shadow-md' : 'bg-[#faf8f3] text-indigo-600 border-indigo-200 hover:border-indigo-400 shadow-2xs'}">
                                ✂️ 拆半格
                            </div>
                        </div>` : ''}
                        <div class="flex-1 cursor-pointer member-btn-container" data-name="ERASER" onclick="window.selectGridMember('ERASER')">
                            <div data-drawer-card-box="1" class="w-full px-2 py-1 text-[10.5px] font-bold rounded-lg border transition-all flex items-center justify-center gap-1 ${activeGridMember === 'ERASER' ? 'bg-pink-500 text-white border-pink-600 shadow-md' : 'bg-[#faf8f3] text-pink-600 border-pink-200 hover:border-pink-400 shadow-2xs'}">
                                <i data-lucide="eraser" class="w-3 h-3"></i><span>橡皮擦</span>
                            </div>
                        </div>
                    </div>
                    <button type="button" data-detail-mode-toggle="1" onclick="window.SmartSchedUI.toggleDetailMode()"
                        class="w-full px-2 py-1 text-[10.5px] font-black rounded-lg border transition-all flex items-center justify-center gap-1 active:scale-95 ${isDetail ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm' : 'bg-[#faf8f3] hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border-slate-300 shadow-2xs'}"
                        title="開關左側人員的班次、休息時間與排班／排休詳情模式">
                        <i data-lucide="clipboard-check" class="w-3 h-3"></i><span>班次詳情</span>
                    </button>
                    ${filterRowHtml}
                </div>
                <div data-drawer-scroll-list="1" class="flex-1 overflow-y-auto scrollbar-hide">
                    <div data-roster-gender-section="male">
                        <div class="flex items-center justify-between px-2 text-[9.5px] font-black text-blue-700 bg-blue-100/80 py-[1.5px] border-b border-sky-200/90">
                            <span>👨 男性成員</span>
                            <span class="font-mono text-[8.5px] text-blue-700">${maleList.length}人</span>
                        </div>
                        <div class="divide-y divide-sky-200/80">
                            ${maleList.length > 0 ? maleList.map(renderDrawerMember).join('') : '<div class="text-[9.5px] text-slate-400 text-center py-1 font-bold">無符合男員</div>'}
                        </div>
                    </div>
                    <div data-roster-gender-section="female" class="border-t border-rose-200/90">
                        <div class="flex items-center justify-between px-2 text-[9.5px] font-black text-rose-700 bg-rose-100/80 py-[1.5px] border-b border-rose-200/90">
                            <span>👩 女性成員</span>
                            <span class="font-mono text-[8.5px] text-rose-700">${femaleList.length}人</span>
                        </div>
                        <div class="divide-y divide-rose-200/80">
                            ${femaleList.length > 0 ? femaleList.map(renderDrawerMember).join('') : '<div class="text-[9.5px] text-slate-400 text-center py-1 font-bold">無符合女員</div>'}
                        </div>
                    </div>
                    ${offList.length > 0 ? `
                    <div data-roster-gender-section="off" class="border-t border-slate-300/80">
                        <div class="flex items-center justify-between px-2 text-[9.5px] font-black text-slate-600 bg-slate-200/75 py-[1.5px] border-b border-slate-300/70">
                            <span>🌙 今日例休</span>
                            <span class="font-mono text-[8.5px]">${offList.length}人</span>
                        </div>
                        <div class="divide-y divide-slate-200">
                            ${offList.map(renderDrawerMember).join('')}
                        </div>
                    </div>` : ''}
                </div>`;
            },

            buildMobileMemberPanelHtml() {
                const isClean = window.currentMapRole === 'clean';
                const roleKey = isClean ? 'clean' : 'cs';
                const dStr = this.getActiveDateStr();
                const isEdit = window.mobileSchedMode === 'edit';
                const isCollapsed = !!window.mobileSchedPanelCollapsed;
                const layoutMode = window.scheduleViewLayout || 'station';
                const showExcelRest = isEdit && layoutMode === 'excel';
                const filter = window.mobileSchedRosterFilter || 'all';
                const hlName = !isEdit ? (window.mobileSchedHighlightMember || '') : '';

                const matrix = window.SmartSched.buildDayStateMatrix(dStr, isClean);
                const health = window.SmartSched.analyzeDayHealth(dStr, isClean);
                const { slots, memberSlots } = matrix;
                const visibleMembers = window.SmartSched.getDutyMembers(isClean);

                const memberMetaList = visibleMembers.map(name => {
                    const canon = window.resolveMemberIdentity ? window.resolveMemberIdentity(name) : name;
                    const prof = window.getMemberProfile(canon);
                    const sw = window.getMemberShiftWindowOnDate(canon, dStr, isClean);
                    const stats = window.SchedLearning.getMemberStats(roleKey, canon);
                    const sum = health.memberSummaries?.get(canon) || { isOff: sw.isOff, workMins: 0, restMins: 0, targetRestMins: 0, missingCount: 0, status: sw.isOff ? 'off' : 'missing' };
                    const rowSlots = memberSlots.get(canon) || [];
                    const restRanges = [];
                    let curR = null;
                    slots.forEach((sl, i) => {
                        if ((rowSlots[i] || []).includes('pt_7')) {
                            if (curR && curR.eIdx === i - 1) { curR.eIdx = i; curR.end = sl.end; }
                            else { if (curR) restRanges.push(curR); curR = { start: sl.start, end: sl.end, eIdx: i }; }
                        } else if (curR) { restRanges.push(curR); curR = null; }
                    });
                    if (curR) restRanges.push(curR);
                    return { name, canon, prof, sw, stats, sum, restRanges };
                });

                const onDutyAll = memberMetaList.filter(m => !m.sw.isOff);
                const completedCount = onDutyAll.filter(m => m.sum.status === 'ok').length;
                const todoCount = onDutyAll.length - completedCount;

                const filtered = memberMetaList.filter(item => {
                    if (filter === 'todo' && (item.sw.isOff || item.sum.status === 'ok')) return false;
                    if (filter === 'male' && (item.prof.gender || '女') !== '男') return false;
                    if (filter === 'female' && (item.prof.gender || '女') === '男') return false;
                    return true;
                });

                const maleList = filtered.filter(m => !m.sw.isOff && (m.prof.gender || '女') === '男');
                const femaleList = filtered.filter(m => !m.sw.isOff && (m.prof.gender || '女') !== '男');
                const offList = filtered.filter(m => m.sw.isOff);

                const coffeeSvg = '<svg class="w-3 h-3 shrink-0 opacity-85" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/></svg>';

                const renderMobileRow = ({ name, canon, prof, sw, stats, sum, restRanges }) => {
                    const col = window.getMemberColorClass(canon);
                    const isSelected = isEdit
                        ? (activeGridMember === canon || activeGridMember === name)
                        : (hlName === canon);
                    const safeNameAttr = window.jsAttr(canon);
                    const empId = (prof.id || '').trim();
                    const hasUniqueId = !!empId && empId.toUpperCase() !== canon.trim().toUpperCase();
                    const topLearned = stats.topStations[0];
                    const gender = prof.gender || '女';

                    const workH = parseFloat(((sum.workMins || 0) / 60).toFixed(1));
                    const restH = parseFloat(((sum.restMins || 0) / 60).toFixed(1));
                    const tgtH = parseFloat(((sum.targetRestMins || 0) / 60).toFixed(1));
                    let ringCls = 'border-slate-300', dotCls = 'bg-rose-500', statusHtml = '';
                    if (sum.isOff) {
                        dotCls = '';
                        statusHtml = '<span class="px-1.5 py-0.5 rounded bg-slate-200/90 text-slate-600 text-[9.5px] font-black leading-none">例休</span>';
                    } else if (sum.status === 'ok') {
                        ringCls = 'border-emerald-600/45';
                        dotCls = 'bg-emerald-600/85';
                        statusHtml = `<span class="px-1.5 py-0.5 rounded bg-emerald-100/90 text-emerald-900 text-[9.5px] font-mono font-black leading-none">上${workH}h·休${restH}h✓</span>`;
                    } else {
                        const tags = [];
                        const hasErr = sum.status === 'conflict' || sum.missingCount > 0 || sum.isRestLack;
                        ringCls = hasErr ? 'border-rose-400' : 'border-amber-400';
                        dotCls = hasErr ? 'bg-rose-500' : 'bg-amber-400';
                        if (sum.overlapCount > 0 || sum.genderErrCount > 0) {
                            tags.push('<span class="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9.5px] font-black leading-none">衝突</span>');
                        }
                        if (sum.missingCount > 0) {
                            tags.push(`<span class="px-1.5 py-0.5 rounded bg-rose-100/90 text-rose-700 text-[9.5px] font-mono font-black leading-none">漏${sum.missingCount}格</span>`);
                        }
                        if ((sum.extraSlotCount || 0) > 0) {
                            tags.push(`<span class="px-1.5 py-0.5 rounded bg-orange-100 text-orange-800 text-[9.5px] font-mono font-black leading-none">多排${sum.extraSlotCount}格</span>`);
                        }
                        if (sum.isRestLack) {
                            const lackH = parseFloat(Math.max(0, tgtH - restH).toFixed(1));
                            tags.push(`<span class="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9.5px] font-mono font-black leading-none">少休${lackH}h</span>` + (isEdit ? `<button type="button" onclick="event.stopPropagation(); window.SmartSched.autoFillMemberRest('${dStr}', '${safeNameAttr}')" class="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9.5px] font-black leading-none active:scale-95">補休</button>` : ''));
                        } else if (sum.isRestOver) {
                            const overH = parseFloat(Math.max(0, restH - tgtH).toFixed(1));
                            tags.push(`<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9.5px] font-mono font-black leading-none">多休${overH}h</span>`);
                        }
                        if (!tags.length) {
                            const restTxt = tgtH > 0 ? `休${restH}/${tgtH}h` : `休${restH}h`;
                            tags.push(`<span class="px-1.5 py-0.5 rounded bg-rose-100/90 text-rose-700 text-[9.5px] font-mono font-black leading-none">未排·${restTxt}</span>`);
                        }
                        statusHtml = tags.join('');
                    }

                    const affinityHtml = topLearned
                        ? `<button type="button" onclick="event.stopPropagation(); window.SchedLearning.openModal('${safeNameAttr}')" class="px-1.5 py-0.5 rounded bg-indigo-100/85 text-indigo-700 text-[9.5px] font-black leading-none shrink-0 active:scale-95">🧠${window.esc(getSmartCellShortLabel(topLearned.locId, isClean))}${topLearned.pct}%</button>`
                        : '';

                    const restChipHtml = restRanges.length
                        ? (isEdit
                            ? `<button type="button" onclick="event.stopPropagation(); window.SmartSchedUI.openRestPickerPopover(event, '${dStr}', '${safeNameAttr}')" class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-100/85 text-emerald-900 text-[9.5px] font-mono font-black leading-none shrink-0 active:scale-95">${coffeeSvg}<span>${restRanges.map(r => r.start.slice(0, 5)).join(',')}</span></button>`
                            : `<span class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-100/85 text-emerald-900 text-[9.5px] font-mono font-black leading-none shrink-0">${coffeeSvg}<span>${restRanges.map(r => r.start.slice(0, 5)).join(',')}</span></span>`)
                        : '';

                    const isMaleCard = gender === '男';
                    const rowBg = sum.isOff
                        ? 'bg-slate-50/90 opacity-60'
                        : (isSelected
                            ? 'bg-indigo-100/95 ring-2 ring-inset ring-indigo-500'
                            : (isMaleCard ? 'bg-sky-50/90' : 'bg-rose-50/90'));

                    const rowClick = isEdit
                        ? (sum.isOff ? '' : `window.selectGridMember('${safeNameAttr}'); window.refreshMobileBottomBar();`)
                        : `window.toggleMobileSchedHighlight('${safeNameAttr}');`;

                    const avatarHtml = isClean
                        ? window.buildCleanAvatarBadgeHtml(prof, {
                            sizeCls: 'w-7 h-7',
                            haloInset: '-inset-[2px]',
                            borderCls: `border-[1.5px] ${isSelected ? 'border-indigo-600' : 'border-white'}`,
                            wrapExtra: 'shrink-0 cursor-pointer',
                            attrs: `onclick="event.stopPropagation(); window.openMemberProfilePopup('${safeNameAttr}', '成員資料')"`,
                            badgeHtml: dotCls ? `<span class="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ${dotCls} border border-white z-20 pointer-events-none"></span>` : ''
                        })
                        : `<div onclick="event.stopPropagation(); window.openMemberProfilePopup('${safeNameAttr}', '成員資料')" class="relative shrink-0 cursor-pointer">
                            <div class="w-7 h-7 rounded-full overflow-hidden border-[1.5px] ${isSelected ? 'border-indigo-600' : ringCls}">
                                ${prof.avatar
                                    ? `<img src="${window.escAttr(prof.avatar)}" class="w-full h-full object-cover">`
                                    : `<div class="w-full h-full ${col.bg} flex items-center justify-center text-[10px] font-black ${col.text}">${window.esc(canon.slice(0, 1))}</div>`}
                            </div>
                            ${dotCls ? `<span class="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ${dotCls} border border-white z-10 pointer-events-none"></span>` : ''}
                        </div>`;

                    return `
                    <div data-mobile-member-row="${window.escAttr(canon)}" onclick="${rowClick}" class="w-full px-2.5 py-1.5 flex items-center gap-2 transition-colors active:brightness-95 ${rowBg}">
                        ${avatarHtml}
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center justify-between gap-1.5">
                                <div class="flex items-center gap-1.5 min-w-0">
                                    <span class="font-black text-[12px] ${isSelected ? 'text-indigo-900' : 'text-slate-900'} truncate">${window.esc(canon)}</span>
                                    ${hasUniqueId ? `<span class="text-[10px] font-mono font-bold text-slate-500 shrink-0">${window.esc(empId)}</span>` : ''}
                                </div>
                                ${affinityHtml}
                            </div>
                            <div class="flex items-center justify-between gap-1.5 mt-1">
                                <div class="flex items-center gap-1.5 min-w-0 overflow-hidden">
                                    <span class="text-[10px] font-mono font-bold text-slate-600 truncate">${window.esc(sw.label || '')}</span>
                                    ${restChipHtml}
                                </div>
                                <div class="inline-flex items-center gap-1 shrink-0">${statusHtml}</div>
                            </div>
                        </div>
                    </div>`;
                };

                const headerBarHtml = `
                <div class="shrink-0 px-2 py-1.5 bg-[#f7f5f0] border-b border-[#dfd8ca] flex items-center justify-between gap-1.5 overflow-x-auto scrollbar-hide">
                    <div class="flex items-center gap-1.5 shrink-0">
                        <span class="text-[10px] font-mono font-black px-1.5 py-0.5 rounded-full ${completedCount === onDutyAll.length && onDutyAll.length > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-indigo-50 text-indigo-700'}">完排 ${completedCount}/${onDutyAll.length}</span>
                        <div class="inline-flex bg-slate-200/80 p-0.5 rounded-lg text-[10px] font-black">
                            ${[['all', '全'], ['todo', `待${todoCount}`], ['male', '男'], ['female', '女']].map(([k, lbl]) => `
                                <button type="button" onclick="window.setMobileSchedRosterFilter('${k}')" class="px-1.5 py-0.5 rounded-md ${filter === k ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600'}">${lbl}</button>
                            `).join('')}
                        </div>
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                        ${isEdit ? `
                            <button type="button" onclick="window.selectGridMember('ERASER'); window.refreshMobileBottomBar();" class="px-2 py-1 rounded-lg border text-[10px] font-black active:scale-95 ${activeGridMember === 'ERASER' ? 'bg-pink-500 text-white border-pink-600' : 'bg-white text-pink-600 border-pink-200'}">橡皮擦</button>
                            ${!isClean ? `<button type="button" onclick="window.selectGridMember('SPLITTER'); window.refreshMobileBottomBar();" class="px-2 py-1 rounded-lg border text-[10px] font-black active:scale-95 ${activeGridMember === 'SPLITTER' ? 'bg-indigo-600 text-white border-indigo-700' : 'bg-white text-indigo-700 border-indigo-200'}">拆半格</button>` : ''}
                            ${showExcelRest ? `<button type="button" onclick="window.toggleExcelRestBrush(); window.refreshMobileBottomBar();" class="px-2 py-1 rounded-lg border text-[10px] font-black inline-flex items-center gap-0.5 active:scale-95 ${window.excelRestBrushActive ? 'bg-emerald-600 text-white border-emerald-700' : 'bg-[#cbead6] text-[#14532d] border-[#82c59a]'}">${coffeeSvg}<span>抹休息</span></button>` : ''}
                            <button type="button" onclick="window.saveGridSchedule()" class="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-black shadow-xs active:scale-95">儲存</button>
                        ` : (hlName ? `<button type="button" onclick="window.toggleMobileSchedHighlight('')" class="px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-black active:scale-95">清除高亮</button>` : '')}
                        <button type="button" onclick="window.toggleMobileSchedPanelCollapse()" class="px-1.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-600 text-[10px] font-black active:scale-95" title="${isCollapsed ? '展開人員詳情' : '收合人員詳情'}">
                            ${isCollapsed ? '展開' : '收合'}
                        </button>
                    </div>
                </div>`;

                if (isCollapsed) {
                    return headerBarHtml;
                }

                return `
                ${headerBarHtml}
                <div data-mobile-panel-scroll="1" class="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[#faf8f4]">
                    ${maleList.length > 0 ? `
                    <div>
                        <div class="sticky top-0 z-10 flex items-center justify-between px-2.5 py-0.5 text-[10px] font-black text-blue-700 bg-blue-100/95 border-b border-sky-200">
                            <span>男性成員</span>
                            <span class="font-mono text-[9.5px]">${maleList.length}人</span>
                        </div>
                        <div class="divide-y divide-sky-200/80">${maleList.map(renderMobileRow).join('')}</div>
                    </div>` : ''}
                    ${femaleList.length > 0 ? `
                    <div class="border-t border-rose-200/90">
                        <div class="sticky top-0 z-10 flex items-center justify-between px-2.5 py-0.5 text-[10px] font-black text-rose-700 bg-rose-100/95 border-b border-rose-200">
                            <span>女性成員</span>
                            <span class="font-mono text-[9.5px]">${femaleList.length}人</span>
                        </div>
                        <div class="divide-y divide-rose-200/80">${femaleList.map(renderMobileRow).join('')}</div>
                    </div>` : ''}
                    ${offList.length > 0 ? `
                    <div class="border-t border-slate-300/80">
                        <div class="sticky top-0 z-10 flex items-center justify-between px-2.5 py-0.5 text-[10px] font-black text-slate-600 bg-slate-200/90 border-b border-slate-300">
                            <span>今日例休</span>
                            <span class="font-mono text-[9.5px]">${offList.length}人</span>
                        </div>
                        <div class="divide-y divide-slate-200">${offList.map(renderMobileRow).join('')}</div>
                    </div>` : ''}
                    ${(maleList.length + femaleList.length + offList.length) === 0 ? '<div class="py-6 text-center text-xs font-bold text-slate-400">無符合條件的人員</div>' : ''}
                </div>`;
            },

            buildCardsWorkbenchHtml() {
                const isClean = window.currentMapRole === 'clean';
                const dStr = this.getActiveDateStr();
                const matrix = window.SmartSched.buildDayStateMatrix(dStr, isClean);
                const health = window.SmartSched.analyzeDayHealth(dStr, isClean);
                const { slots, memberSlots, stationCounts } = matrix;
                const workLocs = getSmartStationOrder(isClean).filter(l => l !== 'pt_7');
                const curScope = this.dragScope || 'full';
                const eveCutCard = isClean ? 1140 : 1170;
                const isSubScopeCard = ['morning', 'afternoon', 'evening'].includes(curScope);

                const gapsByLoc = {};
                health.issues.forEach(iss => {
                    if (iss.type === 'gap') {
                        if (!gapsByLoc[iss.locId]) gapsByLoc[iss.locId] = [];
                        gapsByLoc[iss.locId].push(iss);
                    }
                });

                const getReqMin = (locId, sl) => window.SmartSched.getStationSlotQuota(locId, smartToMins(sl.start), smartToMins(sl.end), isClean).min;

                const timeTicks = isClean
                    ? ['06:00', '10:00', '13:00', '15:00', '19:00', '22:00']
                    : ['06:00', '10:00', '13:00', '15:00', '19:30', '22:00'];

                const stationCardsHtml = workLocs.map(locId => {
                    const meta = SMART_STATION_META[locId] || {};
                    const stLabel = getSmartStationLabel(locId, isClean);
                    const locGaps = gapsByLoc[locId] || [];
                    const isStandby = (isClean && locId === 'pt_6') || (!isClean && locId === 'pt_1');
                    const reqLabel = isStandby
                        ? '備援待命'
                        : (isClean
                            ? (locId === 'pt_4' ? '早3 / 平時2-3人' : (locId === 'pt_3' ? '06:00-19:00 固定1人' : (locId === 'pt_8' ? '06:00-20:00 固定1人' : '固定 1 人')))
                            : ((locId === 'pt_2' || locId === 'pt_6') ? '19:30起 固定1人' : '07-19:30 固定1人'));

                    const byPerson = new Map();
                    slots.forEach((sl, idx) => {
                        (stationCounts[locId]?.[idx] || []).forEach(canon => {
                            if (!byPerson.has(canon)) byPerson.set(canon, []);
                            const arr = byPerson.get(canon);
                            const last = arr[arr.length - 1];
                            if (last && last.eIdx === idx - 1) { last.eIdx = idx; last.end = sl.end; }
                            else arr.push({ sIdx: idx, eIdx: idx, start: sl.start, end: sl.end });
                        });
                    });

                    let reqSlotCnt = 0, metSlotCnt = 0;
                    const barSegsHtml = slots.map((sl, idx) => {
                        const sM = smartToMins(sl.start), eM = smartToMins(sl.end);
                        const inScCard = curScope === 'morning' ? eM <= 780 : (curScope === 'afternoon' ? (sM >= 780 && eM <= eveCutCard) : (curScope === 'evening' ? sM >= eveCutCard : true));
                        const cardMaskCls = (isSubScopeCard && !inScCard) ? 'smart-col-masked' : '';
                        const req = getReqMin(locId, sl);
                        const names = stationCounts[locId]?.[idx] || [];
                        const cnt = names.length;
                        const isMajorEdge = sl.start === '13:00' || sl.start === '15:00' || sl.start === (isClean ? '19:00' : '19:30');
                        const edgeCls = isMajorEdge ? 'border-l-2 border-l-sky-600' : '';
                        if (isStandby) {
                            return `<div class="flex-1 ${cnt > 0 ? 'bg-amber-300/90' : 'bg-slate-200/70'} border-r border-white/50 ${edgeCls} ${cardMaskCls}" title="${sl.start}–${sl.end} 備援 ${cnt} 人"></div>`;
                        }
                        if (req === 0) {
                            return `<div class="flex-1 bg-slate-200/70 border-r border-white/50 ${edgeCls} ${cardMaskCls}" title="${sl.start}–${sl.end} 非必守時段"></div>`;
                        }
                        reqSlotCnt++;
                        if (cnt < req) {
                            return `<button type="button" data-radar-gap="1" data-loc="${locId}" data-slot-idx="${idx}"
                                onclick="event.stopPropagation(); window.SmartSchedUI.openRadarGapPopover(event, '${dStr}', '${locId}', ${idx})"
                                class="flex-1 bg-rose-400 hover:bg-rose-600 border-r border-white/50 ${edgeCls} ${cardMaskCls} cursor-pointer transition-colors"
                                title="⚠️ ${window.escAttr(stLabel)} ${sl.start}–${sl.end} 缺 ${req - cnt} 人｜點擊立即補位"></button>`;
                        }
                        metSlotCnt++;
                        return `<div class="flex-1 ${cnt > req ? 'bg-sky-400' : 'bg-emerald-500'} border-r border-white/50 ${edgeCls} ${cardMaskCls}" title="✓ ${window.escAttr(stLabel)} ${sl.start}–${sl.end}（${cnt}人）：${window.escAttr(names.join('、'))}"></div>`;
                    }).join('');
                    const covPct = reqSlotCnt > 0 ? Math.round((metSlotCnt / reqSlotCnt) * 100) : 100;

                    const staffRowsHtml = [];
                    byPerson.forEach((ranges, canon) => {
                        const prof = window.getMemberProfile(canon);
                        const col = window.getMemberColorClass(canon);
                        const safeName = window.jsAttr(canon);
                        const dispName = window.getScheduleDisplayLabel ? window.getScheduleDisplayLabel(canon) : canon;
                        const sum = health.memberSummaries?.get(canon);
                        const rowSlots = memberSlots.get(canon) || [];
                        const restRanges = [];
                        let curR = null;
                        slots.forEach((sl, i) => {
                            if ((rowSlots[i] || []).includes('pt_7')) {
                                if (curR && curR.eIdx === i - 1) { curR.eIdx = i; curR.end = sl.end; }
                                else { if (curR) restRanges.push(curR); curR = { start: sl.start, end: sl.end, eIdx: i }; }
                            } else if (curR) { restRanges.push(curR); curR = null; }
                        });
                        if (curR) restRanges.push(curR);

                        const spanText = ranges.map(r => `${r.start}–${r.end}`).join(' / ');
                        const firstRg = ranges[0];
                        const restSvgIcon = '<svg class="w-2.5 h-2.5 shrink-0 opacity-80" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/></svg>';
                        const restPillHtml = restRanges.length
                            ? `<button type="button" onclick="event.stopPropagation(); window.SmartSchedUI.openRestPickerPopover(event, '${dStr}', '${safeName}')"
                                class="inline-flex items-center gap-0.5 px-1 py-[0.5px] rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-700/20 text-[9px] font-mono font-black transition-colors shrink-0"
                                title="點擊調整休息時段">${restSvgIcon}<span>${restRanges.map(r => `${r.start}-${r.end}`).join('、')}</span></button>`
                            : (sum && sum.isRestLack
                                ? `<button type="button" onclick="event.stopPropagation(); window.SmartSchedUI.openRestPickerPopover(event, '${dStr}', '${safeName}')"
                                    class="px-1 py-[0.5px] rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 text-[9px] font-black transition-colors shrink-0">缺休${parseFloat(((sum.targetRestMins - sum.restMins) / 60).toFixed(1))}h</button>`
                                : '');

                        staffRowsHtml.push(`
                        <div draggable="true" data-drag-type="member" data-member="${window.escAttr(canon)}" data-gender="${prof.gender || '女'}" data-from-loc="${locId}"
                            class="studio-drag-token flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg bg-slate-50/90 hover:bg-indigo-50/60 border border-slate-200/90">
                            <div class="flex items-center gap-1.5 min-w-0 flex-1">
                                ${isClean
                                    ? window.buildCleanAvatarBadgeHtml(prof, {
                                        sizeCls: 'w-5 h-5',
                                        haloInset: '-inset-[1.5px]',
                                        borderCls: 'border border-white',
                                        wrapExtra: 'sched-avatar-trigger cursor-pointer',
                                        attrs: `draggable="false" onmousedown="event.stopPropagation()" onclick="event.stopPropagation(); window.openMemberProfilePopup('${safeName}', '成員資料')" title="點擊進入個人資料"`
                                    })
                                    : (prof.avatar
                                        ? `<img src="${window.escAttr(prof.avatar)}" draggable="false" onmousedown="event.stopPropagation()" onclick="event.stopPropagation(); window.openMemberProfilePopup('${safeName}', '成員資料')" title="點擊進入個人資料" class="sched-avatar-trigger w-5 h-5 rounded-full object-cover border border-slate-300 shrink-0 cursor-pointer">`
                                        : `<div draggable="false" onmousedown="event.stopPropagation()" onclick="event.stopPropagation(); window.openMemberProfilePopup('${safeName}', '成員資料')" title="點擊進入個人資料" class="sched-avatar-trigger w-5 h-5 rounded-full ${col.bg} ${col.border} border flex items-center justify-center text-[9.5px] font-black ${col.text} shrink-0 cursor-pointer">${window.esc(canon.slice(0, 1))}</div>`)}
                                <div class="min-w-0 flex-1 flex items-center gap-1 flex-wrap">
                                    <span class="font-black text-[11px] text-slate-900 truncate">${window.esc(dispName)}</span>
                                    <button type="button" onclick="event.stopPropagation(); window.SmartSchedUI.openQuickPopover(event, '${dStr}', '${safeName}', ${firstRg.sIdx}, ${firstRg.eIdx})"
                                        class="text-[9px] font-mono font-bold px-1 py-[0.5px] rounded bg-white hover:bg-indigo-100 text-slate-700 border border-slate-200 transition-colors"
                                        title="點擊微調時段或與同事互換">${spanText}</button>
                                    ${restPillHtml}
                                </div>
                            </div>
                            <button type="button" onclick="event.stopPropagation(); window.SmartSched.removeMemberFromStation('${dStr}', '${safeName}', '${locId}')"
                                class="p-0.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0" title="從此崗位移出">
                                <i data-lucide="x" class="w-3 h-3"></i>
                            </button>
                        </div>`);
                    });

                    const gapQuickChips = locGaps.slice(0, 3).map(g => `
                        <button type="button" onclick="event.stopPropagation(); window.SmartSchedUI.openGapCandidatePopover(event, '${dStr}', '${locId}', ${g.sIdx}, ${g.eIdx})"
                            class="smart-gap-chip px-1.5 py-0.5 rounded-lg border border-dashed text-rose-700 text-[9.5px] font-black inline-flex items-center gap-0.5 hover:bg-rose-100 active:scale-95">
                            <i data-lucide="plus-circle" class="w-2.5 h-2.5"></i><span>缺${g.deficit}人 ${g.detail}</span>
                        </button>`).join('');

                    const genderLimitTag = isClean
                        ? (locId === 'pt_8' ? '<span class="text-[9px] font-black px-1 py-[0.5px] rounded bg-blue-50 text-blue-700 border border-blue-200">限男</span>'
                            : ((locId === 'pt_9' || locId === 'pt_1') ? '<span class="text-[9px] font-black px-1 py-[0.5px] rounded bg-pink-50 text-pink-700 border border-pink-200">限女</span>' : ''))
                        : '';

                    return `
                    <div data-studio-station-card="1" data-drop-station="${locId}" data-date="${dStr}"
                        class="studio-station-card bg-white rounded-xl border ${locGaps.length > 0 ? 'border-rose-300' : 'border-slate-200/95'} shadow-2xs p-2 flex flex-col sm:flex-row sm:items-stretch gap-2">
                        <div class="w-full sm:w-[265px] md:w-[290px] shrink-0 flex flex-col justify-between gap-1.5">
                            <div class="flex items-center justify-between gap-1.5 flex-wrap">
                                <div class="flex items-center gap-1 min-w-0">
                                    <span class="w-2.5 h-2.5 rounded-sm shrink-0 shadow-2xs" style="background:${meta.dot || '#64748b'};"></span>
                                    <h4 class="font-black text-[12.5px] text-slate-900 truncate">${window.esc(stLabel)}</h4>
                                    <span class="text-[9px] font-bold text-slate-500 bg-slate-100 px-1 py-[0.5px] rounded shrink-0">${reqLabel}</span>
                                    ${genderLimitTag}
                                </div>
                                <div class="flex items-center gap-1 shrink-0">
                                    ${isStandby
                                        ? `<span class="text-[9.5px] font-mono font-black px-1.5 py-[1px] rounded-full bg-amber-50 text-amber-800 border border-amber-200">${byPerson.size}人</span>`
                                        : (locGaps.length > 0
                                            ? `<span class="text-[9.5px] font-black px-1.5 py-[1px] rounded-full bg-rose-100 text-rose-700 border border-rose-300">缺${locGaps.length}段 (${covPct}%)</span>`
                                            : '<span class="text-[9.5px] font-black px-1.5 py-[1px] rounded-full bg-emerald-50 text-emerald-800 border border-emerald-700/20">✓ 夠人</span>')}
                                </div>
                            </div>
                            <div>
                                <div class="flex h-2 w-full rounded-md overflow-hidden border border-slate-200 bg-slate-100">${barSegsHtml}</div>
                                <div class="flex justify-between text-[8.5px] font-mono font-bold text-slate-400 mt-0.5 px-0.5">
                                    ${timeTicks.map(t => `<span>${t}</span>`).join('')}
                                </div>
                            </div>
                            ${gapQuickChips ? `<div class="flex flex-wrap gap-1">${gapQuickChips}</div>` : ''}
                            <div class="pt-1 border-t border-slate-100 flex items-center justify-between gap-1 text-[9.5px] font-black">
                                <span class="text-slate-400 shrink-0">拖入：</span>
                                <div class="flex items-center gap-1 flex-wrap justify-end">
                                    ${[['full', '整班'], ['morning', '早段'], ['afternoon', '午段'], ['evening', '晚段']].map(([sc, lbl]) => `
                                        <div data-drop-station="${locId}" data-drop-scope="${sc}" data-date="${dStr}"
                                            class="studio-subdrop-pill px-1.5 py-[1px] rounded-md border border-slate-200 bg-slate-50 text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
                                            title="把人員拖放到「${lbl}」，只排入該時段！">${lbl}</div>
                                    `).join('')}
                                </div>
                            </div>
                        </div>
                        <div class="flex-1 min-w-0 sm:border-l sm:border-slate-100 sm:pl-2.5 flex flex-col justify-center">
                            ${staffRowsHtml.length
                                ? `<div class="grid grid-cols-1 lg:grid-cols-2 gap-1">${staffRowsHtml.join('')}</div>`
                                : `<div class="h-full min-h-[42px] rounded-lg border border-dashed border-slate-200 bg-slate-50/60 flex items-center justify-center text-[10px] font-bold text-slate-400 px-2 text-center">
                                    拖入左側人員立即排入
                                  </div>`}
                        </div>
                    </div>`;
                }).join('');

                return `
                <div class="flex-1 min-h-0 overflow-y-auto p-2 grid grid-cols-1 2xl:grid-cols-2 gap-1.5 content-start pb-10">
                    ${stationCardsHtml}
                </div>`;
            },




            _restPickerDurMins: 60,

            setRestPickerDuration(durMins, dStr, canon) {
                this._restPickerDurMins = durMins === 30 ? 30 : 60;
                const oldPop = document.getElementById('smartQuickPopover');
                const rect = oldPop ? oldPop.getBoundingClientRect() : null;
                const fakeEv = rect ? { clientX: rect.left + rect.width / 2, clientY: rect.top } : null;
                this.openRestPickerPopover(fakeEv, dStr, canon);
            },

            openRestPickerPopover(e, dStr, canon) {
                if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
                this.closePopover();
                const isClean = window.currentMapRole === 'clean';
                if (!_smartCanEdit(isClean ? 'clean' : 'cs')) {
                    return window.showToast?.('🔒 此功能未開放權限', true);
                }
                if (_smartIsFixedBlocked(canon, isClean)) {
                    return window.showToast?.(`🔒 固定保護人員「${canon}」休息時段僅限管理員修改`, true);
                }
                this._popoverState = { openedAt: Date.now() };
                const durMins = this._restPickerDurMins === 30 ? 30 : 60;
                const matrix = window.SmartSched.buildDayStateMatrix(dStr, isClean);
                const sw = window.getMemberShiftWindowOnDate(canon, dStr, isClean);
                const targetRest = window.SmartSched.getMemberTargetRestMins(canon, dStr, sw.intervals, isClean);
                const row = matrix.memberSlots.get(canon) || [];
                const slots = matrix.slots;
                let curRestMins = 0;
                slots.forEach((sl, i) => { if ((row[i] || []).includes('pt_7')) curRestMins += (smartToMins(sl.end) - smartToMins(sl.start)); });

                const safeName = window.jsAttr(canon);
                const baseHours = isClean
                    ? ['08:00', '09:00', '10:00', '11:00', '12:00', '15:00', '16:00', '17:00', '18:00']
                    : ['07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '15:00', '16:00', '17:00', '18:00'];
                const legalTimes = durMins === 30
                    ? baseHours.flatMap(h => [h, `${h.slice(0, 2)}:30`])
                    : baseHours;
                const hourBtnsHtml = legalTimes.map(hStr => {
                    const hM = smartToMins(hStr);
                    const inShift = !sw.isOff && sw.intervals.some(([a, b]) => hM >= a && (hM + durMins) <= b);
                    let cntHere = 0;
                    let matchedSlots = 0;
                    let selfRestSlots = 0;
                    slots.forEach((sl, i) => {
                        const sm = smartToMins(sl.start);
                        if (sm >= hM && sm < hM + durMins) {
                            matchedSlots++;
                            const names = matrix.stationCounts['pt_7']?.[i] || [];
                            cntHere = Math.max(cntHere, names.length);
                            if (names.includes(canon)) selfRestSlots++;
                        }
                    });
                    const isSelfRest = matchedSlots > 0 && selfRestSlots === matchedSlots;
                    return `
                    <button type="button" ${inShift ? `onclick="window.SmartSched.moveMemberRestToHour('${dStr}', '${safeName}', '${hStr}', ${durMins})"` : 'disabled'}
                        class="px-2 py-1.5 rounded-xl border text-left flex flex-col items-center justify-center transition-all ${!inShift ? 'opacity-30 cursor-not-allowed bg-slate-100 border-slate-200 text-slate-400' : (isSelfRest ? 'bg-emerald-500 text-white border-emerald-600 shadow-sm font-black' : 'bg-slate-50 hover:bg-emerald-50 border-slate-200 hover:border-emerald-300 text-slate-800 active:scale-95')}">
                        <span class="font-mono text-xs font-black">${hStr}</span>
                        <span class="text-[9.5px] font-bold ${isSelfRest ? 'text-emerald-100' : 'text-slate-500'}">${isSelfRest ? '已排休(點取消)' : `已有${cntHere}人`}</span>
                    </button>`;
                }).join('');

                const pop = document.createElement('div');
                pop.id = 'smartQuickPopover';
                pop.className = 'fixed z-[10070] w-[320px] max-w-[94vw] bg-white rounded-2xl p-3 border border-emerald-200 smart-popover-shadow animate-pop-in select-none';
                pop.onclick = (ev) => ev.stopPropagation();
                pop.innerHTML = `
                    <div class="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                        <div>
                            <div class="text-xs font-black text-slate-900">☕ 調整休息：${window.esc(canon)}</div>
                            <div class="text-[10.5px] font-mono font-bold text-slate-500">已休 ${parseFloat((curRestMins / 60).toFixed(1))}h ／ 應休 ${parseFloat((targetRest / 60).toFixed(1))}h</div>
                        </div>
                        <button type="button" onclick="window.SmartSchedUI.closePopover()" class="p-1 text-slate-400 hover:text-slate-700 rounded-lg">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </div>
                    <div class="flex items-center gap-1.5 mb-2">
                        <button type="button" onclick="window.SmartSched.autoFillMemberRest('${dStr}', '${safeName}'); window.SmartSchedUI.closePopover();"
                            class="flex-1 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black active:scale-[0.98] transition-all">
                            ✨ AI 自動錯峰排足休息
                        </button>
                        <div class="inline-flex bg-slate-100 p-0.5 rounded-xl border border-slate-200 shrink-0 text-[10.5px] font-black">
                            <button type="button" onclick="window.SmartSchedUI.setRestPickerDuration(60, '${dStr}', '${safeName}')" class="px-2 py-1 rounded-lg transition-all ${durMins === 60 ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'}">60分</button>
                            <button type="button" onclick="window.SmartSchedUI.setRestPickerDuration(30, '${dStr}', '${safeName}')" class="px-2 py-1 rounded-lg transition-all ${durMins === 30 ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'}">30分</button>
                        </div>
                    </div>
                    <div class="grid ${durMins === 30 ? 'grid-cols-4 max-h-[240px] overflow-y-auto pr-0.5' : 'grid-cols-3'} gap-1.5">${hourBtnsHtml}</div>`;
                document.body.appendChild(pop);
                if (window.lucide) lucide.createIcons({ root: pop });

                const cx = (e && e.clientX) ? e.clientX : window.innerWidth / 2;
                const cy = (e && e.clientY) ? e.clientY : window.innerHeight / 2;
                const pRect = pop.getBoundingClientRect();
                pop.style.left = `${Math.round(Math.max(8, Math.min(window.innerWidth - pRect.width - 8, cx - pRect.width / 2)))}px`;
                pop.style.top = `${Math.round((cy + pRect.height + 16 < window.innerHeight) ? cy + 12 : Math.max(8, cy - pRect.height - 12))}px`;
            },


            _lastPreviewKey: '',

            clearLiveDragPreview(container) {
                this._lastPreviewKey = '';
                const root = container || document.getElementById('schedMainWorkspace') || document.getElementById('smartSchedRootContainer');
                if (!root) return;
                const hud = root.querySelector('#smartLivePreviewHud') || document.getElementById('smartLivePreviewHud');
                if (hud) {
                    hud.classList.add('hidden');
                    hud.textContent = '';
                }
                root.querySelectorAll('.smart-preview-cell-work, .smart-preview-cell-filled, .smart-preview-cell-rest').forEach(el => {
                    el.classList.remove('smart-preview-cell-work', 'smart-preview-cell-filled', 'smart-preview-cell-rest');
                });
                root.querySelectorAll('.smart-preview-moving-out').forEach(el => {
                    el.classList.remove('smart-preview-moving-out');
                });
                root.querySelectorAll('[data-preview-temp="1"]').forEach(el => el.remove());
                root.querySelectorAll('[data-smart-subline="1"][data-preview-injected="1"]').forEach(el => {
                    if (el.dataset.origClass !== undefined) {
                        el.className = el.dataset.origClass;
                        delete el.dataset.origClass;
                    }
                    el.textContent = '';
                    delete el.dataset.previewInjected;
                });
            },

            renderLiveDragPreview(container, preview, key, targetDateStr = '') {
                const root = container || document.getElementById('schedMainWorkspace') || document.getElementById('smartSchedRootContainer');
                if (!root) return;
                if (key && this._lastPreviewKey === key) return;
                this.clearLiveDragPreview(root);
                this._lastPreviewKey = key || '';
                if (!preview) return;

                const hud = root.querySelector('#smartLivePreviewHud') || document.getElementById('smartLivePreviewHud');
                if (hud) {
                    hud.classList.remove('hidden', 'bg-indigo-700', 'border-indigo-300', 'bg-emerald-700', 'border-emerald-300', 'bg-rose-600', 'border-rose-300', 'bg-amber-600', 'border-amber-300', 'text-white');
                    if (!preview.allowed) {
                        hud.classList.add('bg-rose-600', 'border-rose-300', 'text-white');
                        hud.textContent = preview.reason || '⛔ 無法排入此崗位';
                    } else if (preview.isSwap) {
                        hud.classList.add('bg-amber-600', 'border-amber-300', 'text-white');
                        hud.textContent = preview.summaryText || '⇄ 放手互換排班';
                    } else if (preview.targetLocId === 'pt_7' || preview.targetLocId === 'AUTO_REST') {
                        hud.classList.add('bg-emerald-700', 'border-emerald-300', 'text-white');
                        hud.textContent = preview.summaryText || '☕ 放手預覽：排入休息';
                    } else {
                        hud.classList.add('bg-indigo-700', 'border-indigo-300', 'text-white');
                        hud.textContent = preview.summaryText || '✨ 放手預覽';
                    }
                }

                if (!preview.allowed || preview.isSwap) return;

                const disp = window.getScheduleDisplayLabel ? window.getScheduleDisplayLabel(preview.member) : preview.member;
                const escId = (id) => (window.CSS && typeof window.CSS.escape === 'function') ? window.CSS.escape(id) : String(id).replace(/["\\]/g, '\\$&');
                const dateSel = targetDateStr ? `[data-date="${escId(targetDateStr)}"]` : '';
                const rowCellsCache = new Map();
                const findCellsCovering = (locId, slotIdx) => {
                    let cachedCells = rowCellsCache.get(locId);
                    if (cachedCells === undefined) {
                        const rowEl = root.querySelector(`tr[data-matrix-row="1"]${dateSel}[data-drop-station="${escId(locId)}"]`)
                            || root.querySelector(`tr[data-matrix-row="1"][data-drop-station="${escId(locId)}"]`);
                        cachedCells = rowEl
                            ? Array.from(rowEl.querySelectorAll('[data-matrix-cell="1"]')).map(cell => {
                                const s = Number(cell.dataset.slotIdx);
                                const e = Number(cell.dataset.slotEndIdx ?? s);
                                return { cell, s, e };
                            })
                            : [];
                        rowCellsCache.set(locId, cachedCells);
                    }
                    const matched = [];
                    for (let i = 0; i < cachedCells.length; i++) {
                        const it = cachedCells[i];
                        if (!Number.isNaN(it.s) && slotIdx >= it.s && slotIdx <= it.e) matched.push(it.cell);
                    }
                    return matched;
                };

                const injectGhostIntoCell = (cell, kind, labelText) => {
                    if (cell.querySelector('[data-preview-injected="1"], [data-preview-temp="1"]')) return;
                    const alreadyInCell = Array.from(cell.querySelectorAll('[data-smart-subline="1"][data-empty="0"]'))
                        .some(el => el.dataset.member === preview.member && !el.classList.contains('smart-preview-moving-out'));
                    if (alreadyInCell) return;

                    const ghostBg = kind === 'rest'
                        ? 'bg-emerald-200/95 text-emerald-950 ring-1 ring-inset ring-emerald-600'
                        : (kind === 'filled'
                            ? 'bg-emerald-100/95 text-emerald-900 ring-1 ring-inset ring-emerald-500'
                            : 'bg-indigo-100/95 text-indigo-900 ring-1 ring-inset ring-indigo-500');
                    const sTxt = String(labelText || '').trim();
                    let ghostSize = 'text-[10.5px] font-black';
                    if (/^[A-Za-z0-9\-_]+$/.test(sTxt)) ghostSize = sTxt.length >= 7 ? 'text-[9px] font-mono font-black tracking-tighter' : 'text-[10px] font-mono font-black tracking-tighter';
                    else if (sTxt.length >= 4) ghostSize = 'text-[9px] font-black tracking-tighter';

                    const emptyLine = cell.querySelector('[data-smart-subline="1"][data-empty="1"]:not([data-preview-injected="1"])');
                    if (emptyLine) {
                        emptyLine.dataset.origClass = emptyLine.className;
                        emptyLine.dataset.previewInjected = '1';
                        const keepBorder = emptyLine.classList.contains('border-b') ? 'border-b border-dashed border-indigo-300' : '';
                        emptyLine.className = `smart-drag-preview-line block w-full h-[22px] min-h-[22px] leading-[22px] text-center ${keepBorder} ${ghostBg} ${ghostSize} truncate px-0.5 select-none`;
                        emptyLine.textContent = labelText;
                    } else {
                        const wrap = cell.querySelector('.grid-input-display') || cell.querySelector('div') || cell;
                        const temp = document.createElement('div');
                        temp.dataset.previewTemp = '1';
                        temp.className = `smart-drag-preview-line block w-full h-[22px] min-h-[22px] leading-[22px] text-center border-t border-dashed border-indigo-300 ${ghostBg} ${ghostSize} truncate px-0.5 select-none`;
                        temp.textContent = labelText;
                        wrap.appendChild(temp);
                    }
                };

                const seenClear = new Set();
                (preview.clearSlots || []).forEach(item => {
                    findCellsCovering(item.locId, item.idx).forEach(cell => {
                        if (seenClear.has(cell)) return;
                        seenClear.add(cell);
                        cell.querySelectorAll('[data-smart-subline="1"][data-empty="0"]').forEach(line => {
                            if (line.dataset.member === preview.member) {
                                line.classList.add('smart-preview-moving-out');
                            }
                        });
                    });
                });

                const workCellMap = new Map();
                (preview.workSlots || []).forEach(item => {
                    findCellsCovering(item.locId, item.idx).forEach(cell => {
                        const prevFill = workCellMap.get(cell) || false;
                        workCellMap.set(cell, prevFill || !!item.willFulfillGap);
                    });
                });
                workCellMap.forEach((willFulfillGap, cell) => {
                    cell.classList.add(willFulfillGap ? 'smart-preview-cell-filled' : 'smart-preview-cell-work');
                    injectGhostIntoCell(cell, willFulfillGap ? 'filled' : 'work', `${disp}`);
                });

                const seenRest = new Set();
                (preview.restSlots || []).forEach(item => {
                    findCellsCovering('pt_7', item.idx).forEach(cell => {
                        if (seenRest.has(cell)) return;
                        seenRest.add(cell);
                        cell.classList.add('smart-preview-cell-rest');
                        injectGhostIntoCell(cell, 'rest', `${disp}`);
                    });
                });
            },

            bindTimelineInteractions(container) {
                if (!container || container._studioBound) return;
                container._studioBound = true;

                const setDrawerOpenDuringDrag = (shouldOpen) => {
                    const drawer = document.getElementById('schedLeftDrawer');
                    if (!drawer || drawer.dataset.pinned) return;
                    window.SmartSchedUI.setLeftDrawerOpen(shouldOpen, { force: !shouldOpen });
                };

                const gridAreaEl = document.getElementById('scheduleGridScrollArea');
                if (gridAreaEl && !gridAreaEl._drawerDismissBound) {
                    gridAreaEl._drawerDismissBound = true;
                    gridAreaEl.addEventListener('mousedown', () => {
                        const drawer = document.getElementById('schedLeftDrawer');
                        if (drawer && drawer.classList.contains('translate-x-0') && !drawer.dataset.pinned && !window.SmartSchedUI.hasOpenDrawerOverlay() && !window.SmartSchedUI._studioDrag) {
                            window.SmartSchedUI._drawerHoldUntil = 0;
                            window.SmartSchedUI.setLeftDrawerOpen(false);
                        }
                    });
                    gridAreaEl.addEventListener('wheel', (e) => {
                        if (e.ctrlKey || e.metaKey || !e.shiftKey) return;
                        const hScroller = e.target.closest?.('.overflow-x-auto');
                        if (!hScroller || hScroller.scrollWidth <= hScroller.clientWidth + 2) return;
                        const rawDelta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
                        if (rawDelta !== 0) {
                            e.preventDefault();
                            hScroller.scrollLeft += rawDelta * 1.45;
                        }
                    }, { passive: false });
                }

                const clearVisualDragStates = () => {
                    container.querySelectorAll('.is-dragging').forEach(el => el.classList.remove('is-dragging'));
                    container.querySelectorAll('.studio-drop-hover').forEach(el => el.classList.remove('studio-drop-hover'));
                    container.querySelectorAll('.studio-drop-swap').forEach(el => el.classList.remove('studio-drop-swap'));
                    container.querySelectorAll('.studio-drop-rest-hover').forEach(el => el.classList.remove('studio-drop-rest-hover'));
                    container.querySelectorAll('.studio-drop-denied').forEach(el => el.classList.remove('studio-drop-denied'));
                    container.querySelectorAll('.studio-recommended').forEach(el => el.classList.remove('studio-recommended'));
                    container.querySelectorAll('[data-drop-hint="1"]').forEach(el => {
                        el.classList.add('hidden');
                        el.classList.remove('flex');
                        el.textContent = '';
                    });
                    window.SmartSchedUI.clearLiveDragPreview(container);
                };

                const clearHoverOnly = (exceptEl = null) => {
                    container.querySelectorAll('.studio-drop-hover,.studio-drop-swap,.studio-drop-rest-hover').forEach(el => {
                        if (el !== exceptEl) el.classList.remove('studio-drop-hover', 'studio-drop-swap', 'studio-drop-rest-hover');
                    });
                    container.querySelectorAll('[data-drop-hint="1"]').forEach(h => {
                        if (!exceptEl || !exceptEl.contains(h)) {
                            h.classList.add('hidden');
                            h.classList.remove('flex');
                        }
                    });
                };

                const updateDragHoverAndPreview = (info, targetEl, dragEvent = null) => {
                    if (!info || !targetEl) return;
                    const isClean = window.currentMapRole === 'clean';
                    const scope = window.SmartSchedUI.dragScope || 'full';
                    const autoRest = window.SmartSchedUI.autoRestOnGapAssign !== false;

                    const inDrawer = !!(targetEl.closest && targetEl.closest('#schedLeftDrawer'));
                    if (inDrawer) {
                        setDrawerOpenDuringDrag(true);
                    } else if (info.type === 'member' && targetEl.closest && targetEl.closest('#scheduleGridScrollArea')) {
                        setDrawerOpenDuringDrag(false);
                    }

                    const avatarCard = targetEl.closest ? targetEl.closest('[data-studio-avatar-card="1"]') : null;
                    if (avatarCard) {
                        const targetMember = avatarCard.dataset.member;
                        const dStr = info.date || avatarCard.dataset.date || window.SmartSchedUI.getActiveDateStr();
                        if (info.type === 'station' && targetMember) {
                            if (dragEvent) dragEvent.preventDefault();
                            const rowScope = scope === 'single' ? 'full' : scope;
                            const key = `st2mem|${dStr}|${info.locId}|${targetMember}|${rowScope}|${autoRest ? 1 : 0}`;
                            const preview = window.SmartSchedUI._lastPreviewKey === key
                                ? null
                                : window.SmartSched.simulateDragPreview(dStr, targetMember, info.locId, rowScope, autoRest);
                            const allowed = info.locId === 'AUTO_REST' || info.locId === 'CLEAR' || smartIsGenderAllowed(targetMember, info.locId, isClean);
                            clearHoverOnly(avatarCard);
                            if (allowed) {
                                avatarCard.classList.add('studio-drop-hover');
                                const hint = avatarCard.querySelector('[data-drop-hint="1"]');
                                if (hint) {
                                    hint.textContent = info.locId === 'AUTO_REST' ? '☕ 放開自動排休' : (info.locId === 'CLEAR' ? '🧹 放開清空此人' : `✨ 放開排入【${info.label}】`);
                                    hint.classList.remove('hidden');
                                    hint.classList.add('flex');
                                }
                            }
                            if (preview) window.SmartSchedUI.renderLiveDragPreview(container, preview, key, dStr);
                            return;
                        }
                        if (info.type === 'member' && targetMember && targetMember !== info.member) {
                            if (dragEvent) dragEvent.preventDefault();
                            clearHoverOnly(avatarCard);
                            avatarCard.classList.add('studio-drop-swap');
                            const hint = avatarCard.querySelector('[data-drop-hint="1"]');
                            if (hint) {
                                hint.textContent = `⇄ 放開互換 ${info.member} ⇄ ${targetMember}`;
                                hint.classList.remove('hidden');
                                hint.classList.add('flex');
                            }
                            const key = `swap|${dStr}|${info.member}|${targetMember}`;
                            window.SmartSchedUI.renderLiveDragPreview(container, {
                                allowed: true,
                                isSwap: true,
                                summaryText: `⇄ 放手預覽：互換 ${info.member} ⇄ ${targetMember} 的排班`
                            }, key, dStr);
                            return;
                        }
                    }

                    if (inDrawer && info.type === 'station') {
                        if (dragEvent) dragEvent.preventDefault();
                        return;
                    }

                    const matrixCell = targetEl.closest ? targetEl.closest('[data-matrix-cell="1"]') : null;
                    if (matrixCell && info.type === 'member') {
                        const locId = matrixCell.dataset.dropStation;
                        const dStr = matrixCell.dataset.date || window.SmartSchedUI.getActiveDateStr();
                        const sIdx = Number(matrixCell.dataset.slotIdx);
                        const eIdx = Number(matrixCell.dataset.slotEndIdx ?? sIdx);
                        const startStr = matrixCell.dataset.slotStart || '';
                        if (locId === 'pt_7') {
                            if (dragEvent) dragEvent.preventDefault();
                            clearHoverOnly(matrixCell);
                            matrixCell.classList.add('studio-drop-rest-hover');
                            const hStr = startStr ? `${startStr.slice(0, 2)}:00` : '';
                            const key = `cellRest|${dStr}|${info.member}|${hStr || 'auto'}`;
                            if (window.SmartSchedUI._lastPreviewKey !== key) {
                                const preview = hStr
                                    ? window.SmartSched.simulateRestMovePreview(dStr, info.member, hStr, 60)
                                    : window.SmartSched.simulateDragPreview(dStr, info.member, 'AUTO_REST', 'full', true);
                                window.SmartSchedUI.renderLiveDragPreview(container, preview, key, dStr);
                            }
                            return;
                        }
                        const allowed = smartIsGenderAllowed(info.member, locId, isClean);
                        if (allowed && dragEvent) dragEvent.preventDefault();
                        const hiTarget = scope === 'single'
                            ? matrixCell
                            : (matrixCell.closest('tr[data-matrix-row="1"]') || matrixCell);
                        clearHoverOnly(allowed ? hiTarget : null);
                        if (allowed) hiTarget.classList.add('studio-drop-hover');
                        const key = `cellWork|${dStr}|${info.member}|${locId}|${scope}|${scope === 'single' ? `${sIdx}-${eIdx}` : 'row'}|${autoRest ? 1 : 0}`;
                        if (window.SmartSchedUI._lastPreviewKey !== key) {
                            const preview = window.SmartSched.simulateDragPreview(dStr, info.member, locId, scope, autoRest, [sIdx, eIdx]);
                            window.SmartSchedUI.renderLiveDragPreview(container, preview, key, dStr);
                        }
                        return;
                    }

                    const subDrop = targetEl.closest ? targetEl.closest('[data-drop-station][data-drop-scope]') : null;
                    const stationCard = targetEl.closest ? targetEl.closest('[data-drop-station]') : null;
                    const dropTarget = subDrop || stationCard;
                    if (dropTarget && info.type === 'member') {
                        const locId = dropTarget.dataset.dropStation;
                        const dStr = dropTarget.dataset.date || window.SmartSchedUI.getActiveDateStr();
                        const dropScope = subDrop ? subDrop.dataset.dropScope : (scope === 'single' ? 'full' : scope);
                        const allowed = locId === 'pt_7' || smartIsGenderAllowed(info.member, locId, isClean);
                        if (allowed && dragEvent) dragEvent.preventDefault();
                        const hiTarget = dropTarget.closest('tr[data-matrix-row="1"]') || dropTarget;
                        clearHoverOnly(allowed ? hiTarget : null);
                        if (allowed) hiTarget.classList.add(locId === 'pt_7' ? 'studio-drop-rest-hover' : 'studio-drop-hover');
                        const key = `rowDrop|${dStr}|${info.member}|${locId}|${dropScope}|${autoRest ? 1 : 0}`;
                        if (window.SmartSchedUI._lastPreviewKey !== key) {
                            const preview = window.SmartSched.simulateDragPreview(dStr, info.member, locId === 'pt_7' ? 'AUTO_REST' : locId, dropScope, autoRest);
                            window.SmartSchedUI.renderLiveDragPreview(container, preview, key, dStr);
                        }
                        return;
                    }

                    clearHoverOnly(null);
                    window.SmartSchedUI.clearLiveDragPreview(container);
                };

                const applyDragGuidance = (dragInfo) => {
                    if (!dragInfo) return;
                    const isClean = window.currentMapRole === 'clean';
                    if (dragInfo.type === 'station' && dragInfo.locId !== 'AUTO_REST' && dragInfo.locId !== 'CLEAR') {
                        container.querySelectorAll('[data-studio-avatar-card="1"]').forEach(card => {
                            const mem = card.dataset.member;
                            if (mem && !smartIsGenderAllowed(mem, dragInfo.locId, isClean)) {
                                card.classList.add('studio-drop-denied');
                            }
                        });
                    } else if (dragInfo.type === 'member') {
                        const topLoc = dragInfo.topLoc || '';
                        container.querySelectorAll('[data-studio-station-card="1"], tr[data-matrix-row="1"]').forEach(el => {
                            const locId = el.dataset.dropStation;
                            if (!locId || locId === 'pt_7') return;
                            if (!smartIsGenderAllowed(dragInfo.member, locId, isClean)) {
                                el.classList.add('studio-drop-denied');
                            } else if (topLoc && locId === topLoc) {
                                el.classList.add('studio-recommended');
                            }
                        });
                    }
                };

                const executeDrop = (dragInfo, targetEl) => {
                    if (!dragInfo || !targetEl) return false;
                    if (window.isMobileSchedViewMode && window.isMobileSchedViewMode()) return false;
                    const isClean = window.currentMapRole === 'clean';
                    if (!_smartCanEdit(isClean ? 'clean' : 'cs')) return false;
                    if (dragInfo.type !== 'member' && dragInfo.type !== 'station') return false;
                    if (dragInfo.type === 'member' && _smartIsFixedBlocked(dragInfo.member, isClean)) {
                        window.showToast?.(`🔒 固定保護人員「${dragInfo.member}」班次僅限管理員修改`, true);
                        return false;
                    }
                    const scope = window.SmartSchedUI.dragScope || 'full';
                    const autoRest = window.SmartSchedUI.autoRestOnGapAssign !== false;

                    const avatarCard = targetEl.closest ? targetEl.closest('[data-studio-avatar-card="1"]') : null;
                    if (avatarCard) {
                        const targetMember = avatarCard.dataset.member;
                        const dStr = dragInfo.date || avatarCard.dataset.date || window.SmartSchedUI.getActiveDateStr();
                        if (dragInfo.type === 'station' && targetMember) {
                            const rowScope = scope === 'single' ? 'full' : scope;
                            window.SmartSched.assignWholeRowToStation(dStr, targetMember, dragInfo.locId, rowScope, autoRest);
                            return true;
                        }
                        if (dragInfo.type === 'member' && targetMember && targetMember !== dragInfo.member) {
                            window.SmartSched.swapWholeDayMembers(dStr, dragInfo.member, targetMember, scope === 'single' ? 'full' : scope);
                            return true;
                        }
                    }

                    const matrixCell = targetEl.closest ? targetEl.closest('[data-matrix-cell="1"]') : null;
                    if (matrixCell && dragInfo.type === 'member') {
                        const locId = matrixCell.dataset.dropStation;
                        const dStr = matrixCell.dataset.date || window.SmartSchedUI.getActiveDateStr();
                        const sIdx = Number(matrixCell.dataset.slotIdx);
                        const eIdx = Number(matrixCell.dataset.slotEndIdx ?? sIdx);
                        const startStr = matrixCell.dataset.slotStart || '';
                        if (locId === 'pt_7') {
                            if (startStr) {
                                const hStr = `${startStr.slice(0, 2)}:00`;
                                window.SmartSched.moveMemberRestToHour(dStr, dragInfo.member, hStr, 60);
                            } else {
                                window.SmartSched.autoFillMemberRest(dStr, dragInfo.member);
                            }
                            return true;
                        }
                        if (scope === 'single') {
                            window.SmartSched.applyRangeAction(dStr, dragInfo.member, sIdx, eIdx, locId);
                        } else {
                            window.SmartSched.assignWholeRowToStation(dStr, dragInfo.member, locId, scope, autoRest);
                        }
                        return true;
                    }

                    const subDrop = targetEl.closest ? targetEl.closest('[data-drop-station][data-drop-scope]') : null;
                    if (subDrop && dragInfo.type === 'member') {
                        const dStr = subDrop.dataset.date || window.SmartSchedUI.getActiveDateStr();
                        window.SmartSched.assignWholeRowToStation(dStr, dragInfo.member, subDrop.dataset.dropStation, subDrop.dataset.dropScope, autoRest);
                        return true;
                    }
                    const stationTarget = targetEl.closest ? targetEl.closest('[data-drop-station]') : null;
                    if (stationTarget && dragInfo.type === 'member') {
                        const locId = stationTarget.dataset.dropStation;
                        const dStr = stationTarget.dataset.date || window.SmartSchedUI.getActiveDateStr();
                        if (locId === 'pt_7') {
                            window.SmartSched.autoFillMemberRest(dStr, dragInfo.member);
                        } else {
                            window.SmartSched.assignWholeRowToStation(dStr, dragInfo.member, locId, scope === 'single' ? 'full' : scope, autoRest);
                        }
                        return true;
                    }
                    return false;
                };

                container.addEventListener('dragstart', (e) => {
                    if ((window.isMobileSchedViewMode && window.isMobileSchedViewMode()) || !_smartCanEdit()) {
                        e.preventDefault();
                        return;
                    }
                    const src = e.target?.closest ? e.target.closest('[data-drag-type]') : null;
                    if (!src) return;
                    const type = src.dataset.dragType;
                    const info = type === 'station'
                        ? { type: 'station', locId: src.dataset.locId, label: src.dataset.label || '', date: src.dataset.date || '' }
                        : { type: 'member', member: src.dataset.member, topLoc: src.dataset.topLoc || '', fromLoc: src.dataset.fromLoc || '', date: src.dataset.date || '' };
                    window.SmartSchedUI._studioDrag = info;
                    src.classList.add('is-dragging');
                    if (e.dataTransfer) {
                        e.dataTransfer.effectAllowed = 'move';
                        try { e.dataTransfer.setData('text/plain', JSON.stringify(info)); } catch (err) {}
                    }
                    applyDragGuidance(info);
                });

                let _studioDragOverRaf = 0;
                let _studioLastHoverTarget = null;
                container.addEventListener('dragover', (e) => {
                    const info = window.SmartSchedUI._studioDrag;
                    if (!info) return;
                    if (e.target?.closest && e.target.closest('[data-matrix-cell="1"], [data-drop-station], [data-drop-member], [data-drop-remove]')) {
                        e.preventDefault();
                        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
                    }
                    if (e.target === _studioLastHoverTarget) return;
                    _studioLastHoverTarget = e.target;
                    if (_studioDragOverRaf) return;
                    _studioDragOverRaf = requestAnimationFrame(() => {
                        _studioDragOverRaf = 0;
                        const curInfo = window.SmartSchedUI._studioDrag;
                        if (!curInfo || !_studioLastHoverTarget) return;
                        updateDragHoverAndPreview(curInfo, _studioLastHoverTarget, null);
                    });
                });

                container.addEventListener('dragleave', (e) => {
                    if (!window.SmartSchedUI._studioDrag) return;
                    if (e.relatedTarget && container.contains(e.relatedTarget)) return;
                    _studioLastHoverTarget = null;
                    if (_studioDragOverRaf) { cancelAnimationFrame(_studioDragOverRaf); _studioDragOverRaf = 0; }
                    clearHoverOnly(null);
                    window.SmartSchedUI.clearLiveDragPreview(container);
                });

                container.addEventListener('drop', (e) => {
                    // 安全防護：僅信任內部 dragstart 建立的 _studioDrag 狀態，拒絕解析外部任意剪貼簿/拖放字串
                    const info = window.SmartSchedUI._studioDrag;
                    if (!info) return;
                    if ((window.isMobileSchedViewMode && window.isMobileSchedViewMode()) || !_smartCanEdit()) {
                        window.SmartSchedUI._studioDrag = null;
                        clearVisualDragStates();
                        return;
                    }
                    e.preventDefault();
                    e.stopPropagation();
                    _studioLastHoverTarget = null;
                    if (_studioDragOverRaf) { cancelAnimationFrame(_studioDragOverRaf); _studioDragOverRaf = 0; }
                    window.SmartSchedUI._studioDrag = null;
                    clearVisualDragStates();
                    setDrawerOpenDuringDrag(false);
                    executeDrop(info, e.target);
                });

                container.addEventListener('dragend', () => {
                    _studioLastHoverTarget = null;
                    if (_studioDragOverRaf) { cancelAnimationFrame(_studioDragOverRaf); _studioDragOverRaf = 0; }
                    window.SmartSchedUI._studioDrag = null;
                    clearVisualDragStates();
                    setDrawerOpenDuringDrag(false);
                });

                if (!window._smartEscClearBrushBound) {
                    window._smartEscClearBrushBound = true;
                    window.addEventListener('keydown', (e) => {
                        if (e.key === 'Escape' && typeof activeGridMember !== 'undefined' && activeGridMember) {
                            window.selectGridMember(activeGridMember);
                        }
                    });
                }

                let touchDrag = null;
                container.addEventListener('touchstart', (e) => {
                    if (window.isMobileSchedViewport && window.isMobileSchedViewport()) return;
                    const t = e.touches?.[0];
                    if (!t) return;
                    if (typeof activeGridMember !== 'undefined' && activeGridMember && e.target?.closest && e.target.closest('[data-matrix-cell="1"]')) {
                        return; // 畫筆模式交給原版觸控塗抹處理
                    }
                    const src = e.target?.closest ? e.target.closest('[data-drag-type]') : null;
                    if (!src) return;
                    const type = src.dataset.dragType;
                    touchDrag = {
                        info: type === 'station'
                            ? { type: 'station', locId: src.dataset.locId, label: src.dataset.label || '', date: src.dataset.date || '' }
                            : { type: 'member', member: src.dataset.member, topLoc: src.dataset.topLoc || '', date: src.dataset.date || '' },
                        startX: t.clientX,
                        startY: t.clientY,
                        active: false,
                        ghost: null
                    };
                }, { passive: true });

                let _touchDragRaf = 0;
                let _touchDragX = 0;
                let _touchDragY = 0;
                container.addEventListener('touchmove', (e) => {
                    if (window.isMobileSchedViewport && window.isMobileSchedViewport()) return;
                    if (!touchDrag) return;
                    const t = e.touches?.[0];
                    if (!t) return;
                    const dist = Math.hypot(t.clientX - touchDrag.startX, t.clientY - touchDrag.startY);
                    if (!touchDrag.active && dist > 14) {
                        touchDrag.active = true;
                        const g = document.createElement('div');
                        g.className = 'studio-touch-ghost px-3 py-1.5 rounded-full bg-indigo-600 text-white text-xs font-black';
                        g.style.left = '0px';
                        g.style.top = '0px';
                        g.style.willChange = 'transform';
                        g.textContent = touchDrag.info.type === 'station' ? `🎯 ${touchDrag.info.label}` : `👤 ${touchDrag.info.member}`;
                        document.body.appendChild(g);
                        touchDrag.ghost = g;
                        applyDragGuidance(touchDrag.info);
                    }
                    if (touchDrag.active && touchDrag.ghost) {
                        if (e.cancelable) e.preventDefault();
                        _touchDragX = t.clientX;
                        _touchDragY = t.clientY;
                        if (_touchDragRaf) return;
                        _touchDragRaf = requestAnimationFrame(() => {
                            _touchDragRaf = 0;
                            if (!touchDrag || !touchDrag.active || !touchDrag.ghost) return;
                            touchDrag.ghost.style.transform = `translate3d(${_touchDragX}px, ${_touchDragY}px, 0) translate(-50%, -115%)`;
                            const overEl = document.elementFromPoint(_touchDragX, _touchDragY);
                            if (overEl && container.contains(overEl)) {
                                updateDragHoverAndPreview(touchDrag.info, overEl, null);
                            } else {
                                clearHoverOnly(null);
                                window.SmartSchedUI.clearLiveDragPreview(container);
                            }
                        });
                    }
                }, { passive: false });

                const cancelTouchDrag = () => {
                    if (_touchDragRaf) { cancelAnimationFrame(_touchDragRaf); _touchDragRaf = 0; }
                    if (!touchDrag) return;
                    const st = touchDrag;
                    touchDrag = null;
                    if (st.ghost) st.ghost.remove();
                    clearVisualDragStates();
                    setDrawerOpenDuringDrag(false);
                };

                container.addEventListener('touchend', (e) => {
                    if (!touchDrag) return;
                    const st = touchDrag;
                    touchDrag = null;
                    if (st.ghost) st.ghost.remove();
                    clearVisualDragStates();
                    setDrawerOpenDuringDrag(false);
                    if (st.active) {
                        const t = e.changedTouches?.[0];
                        if (t) {
                            const dropEl = document.elementFromPoint(t.clientX, t.clientY);
                            if (dropEl) executeDrop(st.info, dropEl);
                        }
                    }
                });
                container.addEventListener('touchcancel', cancelTouchDrag);
                if (window._smartTouchDragBlurHandler) {
                    window.removeEventListener('blur', window._smartTouchDragBlurHandler);
                }
                window._smartTouchDragBlurHandler = cancelTouchDrag;
                window.addEventListener('blur', window._smartTouchDragBlurHandler);
            },

            openQuickPopover(e, dStr, memberName, startIdx, endIdx) {
                if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
                document.getElementById('smartQuickPopover')?.remove();

                const isClean = window.currentMapRole === 'clean';
                const roleKey = isClean ? 'clean' : 'cs';
                if (!_smartCanEdit(roleKey)) {
                    return window.showToast?.('🔒 目前為唯讀檢視模式', true);
                }
                if (_smartIsFixedBlocked(memberName, isClean)) {
                    return window.showToast?.(`🔒 固定保護人員「${memberName}」班次僅限管理員修改`, true);
                }
                const slots = window.SmartSched.getRoleSlots(isClean);
                const sIdx = Math.max(0, Math.min(startIdx, endIdx));
                const eIdx = Math.min(slots.length - 1, Math.max(startIdx, endIdx));
                const matrix = window.SmartSched.buildDayStateMatrix(dStr, isClean);
                const row = matrix.memberSlots.get(memberName) || [];
                const curLoc = (row[sIdx] || [])[0] || '';
                const sw = window.getMemberShiftWindowOnDate(memberName, dStr, isClean);

                let segS = sIdx, segE = eIdx;
                while (segS > 0 && ((row[segS - 1] || [])[0] || '') === curLoc) segS--;
                while (segE < slots.length - 1 && ((row[segE + 1] || [])[0] || '') === curLoc) segE++;

                const findShiftRange = (minM, maxM) => {
                    let lo = -1, hi = -1;
                    slots.forEach((sl, i) => {
                        const sm = smartToMins(sl.start), em = smartToMins(sl.end);
                        const inShift = !sw.isOff && sw.intervals.some(([a, b]) => sm >= a && em <= b);
                        if (inShift && sm >= minM && em <= maxM) {
                            if (lo === -1) lo = i;
                            hi = i;
                        }
                    });
                    return lo !== -1 ? [lo, hi] : null;
                };

                const scopes = [
                    { key: 'sel', label: sIdx === eIdx ? '此時段' : '圈選範圍', range: [sIdx, eIdx] }
                ];
                if (segS !== sIdx || segE !== eIdx) {
                    scopes.push({ key: 'seg', label: '整段連續', range: [segS, segE] });
                }
                const rMorn = findShiftRange(0, 780);
                const rAft = findShiftRange(780, isClean ? 1140 : 1170);
                const rEve = findShiftRange(isClean ? 1140 : 1170, 1440);
                const rFull = findShiftRange(0, 1440);
                if (rMorn) scopes.push({ key: 'morn', label: '上午', range: rMorn });
                if (rAft) scopes.push({ key: 'aft', label: '下午', range: rAft });
                if (rEve) scopes.push({ key: 'eve', label: '晚間', range: rEve });
                if (rFull) scopes.push({ key: 'full', label: '全天班次', range: rFull });

                this._popoverState = {
                    openedAt: Date.now(),
                    dStr,
                    memberName,
                    startIdx: sIdx,
                    endIdx: eIdx,
                    activeScope: 'sel',
                    scopes
                };

                const renderInner = () => {
                    const st = this._popoverState;
                    if (!st) return '';
                    const aStart = slots[st.startIdx].start;
                    const aEnd = slots[st.endIdx].end;
                    const durMins = smartToMins(aEnd) - smartToMins(aStart);
                    const durText = durMins >= 60 ? `${parseFloat((durMins / 60).toFixed(1))}h` : `${durMins}m`;
                    const pKey = getSmartPeriodKey(smartToMins(aStart));
                    const safeName = window.jsAttr(memberName);

                    const allLocs = getSmartStationOrder(isClean);
                    const workLocs = allLocs.filter(l => l !== 'pt_7').map(locId => {
                        const allowed = smartIsGenderAllowed(memberName, locId, isClean);
                        const aff = window.SchedLearning.getAffinityScore(roleKey, memberName, locId, pKey);
                        return { locId, allowed, aff };
                    });
                    workLocs.sort((a, b) => {
                        if (a.allowed !== b.allowed) return a.allowed ? -1 : 1;
                        return b.aff.total - a.aff.total;
                    });

                    const scopeBtnsHtml = st.scopes.map(sc => `
                        <button type="button" onclick="window.SmartSchedUI.selectPopoverScope('${sc.key}')"
                            class="px-2 py-0.5 rounded-lg text-[10.5px] font-black border transition-all ${st.activeScope === sc.key ? 'bg-indigo-600 text-white border-indigo-700 shadow-2xs' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}">
                            ${sc.label}
                        </button>`).join('');

                    const stationBtnsHtml = workLocs.map(({ locId, allowed, aff }, idx) => {
                        const meta = SMART_STATION_META[locId] || {};
                        const isCur = curLoc === locId;
                        const showAiBadge = allowed && idx === 0 && aff.learnedStationScore >= 20;
                        return `
                        <button type="button" ${allowed ? `onclick="window.SmartSched.applyRangeAction('${dStr}', '${safeName}', ${st.startIdx}, ${st.endIdx}, '${locId}')"` : 'disabled'}
                            class="px-2.5 py-1.5 rounded-xl border text-left transition-all flex items-center justify-between gap-1.5 ${!allowed ? 'opacity-35 cursor-not-allowed bg-slate-100 border-slate-200 text-slate-400' : 'hover:brightness-95 active:scale-95 cursor-pointer'} ${isCur ? 'ring-2 ring-indigo-500' : ''}"
                            style="${allowed ? meta.pillCss : ''}">
                            <span class="text-[11.5px] font-black truncate">${window.esc(getSmartStationLabel(locId, isClean))}</span>
                            ${showAiBadge
                                ? `<span class="text-[9.5px] font-mono font-black bg-white/75 text-indigo-700 px-1 rounded shrink-0">🧠${aff.learnedStationScore}%</span>`
                                : (allowed && aff.learnedStationScore >= 15 ? `<span class="text-[9px] font-mono opacity-75 shrink-0">${aff.learnedStationScore}%</span>` : '')}
                        </button>`;
                    }).join('');

                    const swapPeers = matrix.members.filter(other => {
                        if (other === memberName || (!isClean && window.SmartSched.isProtectedFixedCsMember(other))) return false;
                        const osw = window.getMemberShiftWindowOnDate(other, dStr, isClean);
                        if (osw.isOff) return false;
                        const sM = smartToMins(aStart), eM = smartToMins(aEnd);
                        return osw.intervals.some(([a, b]) => sM >= a && eM <= b);
                    }).slice(0, 8);

                    const swapHtml = swapPeers.length ? `
                        <div class="pt-2 mt-2 border-t border-slate-100">
                            <div class="text-[10px] font-black text-slate-500 mb-1 flex items-center gap-1">
                                <i data-lucide="arrow-left-right" class="w-3 h-3 text-indigo-500"></i>與同事一鍵互換此時段崗位：
                            </div>
                            <div class="flex flex-wrap gap-1 max-h-[68px] overflow-y-auto">
                                ${swapPeers.map(other => {
                                    const oLoc = (matrix.memberSlots.get(other)?.[st.startIdx] || [])[0] || '';
                                    const safeOther = window.jsAttr(other);
                                    return `
                                    <button type="button" onclick="window.SmartSched.swapMembersRange('${dStr}', '${safeName}', '${safeOther}', ${st.startIdx}, ${st.endIdx})"
                                        class="px-2 py-0.5 rounded-lg bg-slate-50 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 hover:border-indigo-300 text-[10.5px] font-bold transition-colors">
                                        ${window.esc(other)} <span class="text-[9.5px] opacity-70">(${oLoc ? window.esc(getSmartStationLabel(oLoc, isClean)) : '空'})</span>
                                    </button>`;
                                }).join('')}
                            </div>
                        </div>` : '';

                    return `
                    <div class="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                        <div class="min-w-0">
                            <div class="text-xs font-black text-slate-900 flex items-center gap-1.5">
                                <span>${window.esc(memberName)}</span>
                                <span class="font-mono text-[10.5px] px-1.5 py-[1px] rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">${aStart}–${aEnd} (${durText})</span>
                            </div>
                        </div>
                        <button type="button" onclick="window.SmartSchedUI.closePopover()" class="p-1 text-slate-400 hover:text-slate-700 rounded-lg">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </div>

                    <div class="flex flex-wrap items-center gap-1 mb-2.5">
                        <span class="text-[10px] font-bold text-slate-400 mr-0.5">套用範圍：</span>
                        ${scopeBtnsHtml}
                    </div>

                    <div class="grid grid-cols-2 gap-1.5 mb-2">
                        ${stationBtnsHtml}
                    </div>

                    <div class="grid grid-cols-2 gap-1.5">
                        <button type="button" onclick="window.SmartSched.applyRangeAction('${dStr}', '${safeName}', ${st.startIdx}, ${st.endIdx}, 'pt_7')"
                            class="px-2.5 py-1.5 rounded-xl border text-xs font-black flex items-center justify-center gap-1 hover:brightness-95 active:scale-95 transition-all"
                            style="${SMART_STATION_META.pt_7.pillCss}">
                            <span>☕ 設為休息</span>
                        </button>
                        <button type="button" onclick="window.SmartSched.applyRangeAction('${dStr}', '${safeName}', ${st.startIdx}, ${st.endIdx}, 'CLEAR')"
                            class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-600 border border-slate-200 hover:border-rose-200 text-xs font-black flex items-center justify-center gap-1 active:scale-95 transition-all">
                            <i data-lucide="eraser" class="w-3.5 h-3.5"></i><span>清除時段</span>
                        </button>
                    </div>

                    ${swapHtml}`;
                };

                const pop = document.createElement('div');
                pop.id = 'smartQuickPopover';
                pop.className = 'fixed z-[10070] w-[320px] max-w-[94vw] bg-white rounded-2xl p-3 border border-slate-200 smart-popover-shadow animate-pop-in select-none';
                pop.onclick = (ev) => ev.stopPropagation();
                pop.innerHTML = renderInner();
                pop._renderInner = renderInner;
                document.body.appendChild(pop);
                if (window.lucide) lucide.createIcons({ root: pop });

                const cx = (e && e.clientX) ? e.clientX : window.innerWidth / 2;
                const cy = (e && e.clientY) ? e.clientY : window.innerHeight / 2;
                const pRect = pop.getBoundingClientRect();
                const left = Math.max(8, Math.min(window.innerWidth - pRect.width - 8, cx - pRect.width / 2));
                const top = (cy + pRect.height + 16 < window.innerHeight)
                    ? cy + 12
                    : Math.max(8, cy - pRect.height - 12);
                pop.style.left = `${Math.round(left)}px`;
                pop.style.top = `${Math.round(top)}px`;
            },

            selectPopoverScope(scopeKey) {
                const st = this._popoverState;
                const pop = document.getElementById('smartQuickPopover');
                if (!st || !pop) return;
                const found = st.scopes.find(s => s.key === scopeKey);
                if (!found) return;
                st.activeScope = scopeKey;
                st.startIdx = found.range[0];
                st.endIdx = found.range[1];
                st.openedAt = Date.now();
                if (typeof pop._renderInner === 'function') {
                    pop.innerHTML = pop._renderInner();
                    if (window.lucide) lucide.createIcons({ root: pop });
                }
            },

            openGapCandidatePopover(e, dStr, locId, sIdx, eIdx) {
                if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
                this.closePopover();
                this._popoverState = { openedAt: Date.now() };
                const isClean = window.currentMapRole === 'clean';
                const roleKey = isClean ? 'clean' : 'cs';
                const slots = window.SmartSched.getRoleSlots(isClean);
                const matrix = window.SmartSched.buildDayStateMatrix(dStr, isClean);
                const health = window.SmartSched.analyzeDayHealth(dStr, isClean);
                const pKey = getSmartPeriodKey(smartToMins(slots[sIdx].start));
                const totalGapSlots = eIdx - sIdx + 1;

                const cands = [];
                matrix.members.forEach(canon => {
                    if (!isClean && window.SmartSched.isProtectedFixedCsMember(canon)) return;
                    if (!smartIsGenderAllowed(canon, locId, isClean)) return;
                    const sw = window.getMemberShiftWindowOnDate(canon, dStr, isClean);
                    if (sw.isOff || !sw.intervals?.length) return;
                    const row = matrix.memberSlots.get(canon) || [];

                    const coverIdxs = [];
                    for (let k = sIdx; k <= eIdx; k++) {
                        const sm = smartToMins(slots[k].start), em = smartToMins(slots[k].end);
                        if (!sw.intervals.some(([a, b]) => sm >= a && em <= b)) continue;
                        if ((row[k] || []).includes(locId)) continue;
                        coverIdxs.push(k);
                    }
                    if (!coverIdxs.length) return;

                    const ovS = coverIdxs[0];
                    const ovE = coverIdxs[coverIdxs.length - 1];
                    const isFullCover = coverIdxs.length === totalGapSlots;
                    const firstLoc = (row[ovS] || [])[0] || '';
                    const isRestAtStart = firstLoc === 'pt_7';
                    const idleSlots = coverIdxs.filter(k => (row[k] || []).length === 0).length;
                    const standbySlots = coverIdxs.filter(k => (row[k] || []).includes(isClean ? 'pt_6' : 'pt_1')).length;

                    const sc = window.SchedLearning.getAffinityScore(roleKey, canon, locId, pKey);
                    const sum = health.memberSummaries?.get(canon);
                    const lackRestH = (sum && sum.isRestLack) ? parseFloat(((sum.targetRestMins - sum.restMins) / 60).toFixed(1)) : 0;

                    const coverRatio = coverIdxs.length / Math.max(1, totalGapSlots);
                    const idleRatio = idleSlots / coverIdxs.length;
                    const standbyRatio = standbySlots / coverIdxs.length;
                    const score = sc.total
                        + (isFullCover ? 16 : Math.round(coverRatio * 12))
                        + Math.round(idleRatio * 34)
                        + Math.round(standbyRatio * 18)
                        + (isRestAtStart ? -55 : 0);

                    cands.push({
                        canon,
                        ovS,
                        ovE,
                        spanText: `${slots[ovS].start}–${slots[ovE].end}`,
                        isFullCover,
                        curLabel: idleRatio >= 0.8 ? '空閒' : (firstLoc ? getSmartStationLabel(firstLoc, isClean) : '部分空閒'),
                        isRestAtStart,
                        lackRestH,
                        score,
                        aff: sc
                    });
                });
                cands.sort((a, b) => b.score - a.score);

                const autoRestChecked = this.autoRestOnGapAssign !== false;
                const pop = document.createElement('div');
                pop.id = 'smartQuickPopover';
                pop.className = 'fixed z-[10070] w-[340px] max-w-[95vw] bg-white rounded-2xl p-3 border border-rose-200 smart-popover-shadow animate-pop-in select-none';
                pop.onclick = (ev) => ev.stopPropagation();
                pop.innerHTML = `
                    <div class="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                        <div>
                            <div class="text-xs font-black text-rose-700">AI 推薦補位：${window.esc(getSmartStationLabel(locId, isClean))}</div>
                            <div class="text-[10.5px] font-mono font-bold text-slate-500">缺口 ${slots[sIdx].start}–${slots[eIdx].end}（依數據學習親和度排序）</div>
                        </div>
                        <button type="button" onclick="window.SmartSchedUI.closePopover()" class="p-1 text-slate-400 hover:text-slate-700 rounded-lg">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </div>
                    ${locId !== 'pt_7' ? `
                    <label class="flex items-center gap-2 px-2.5 py-1.5 mb-2 rounded-xl bg-emerald-50/80 border border-emerald-200/90 cursor-pointer text-[11px] font-black text-emerald-900">
                        <input id="smartGapAutoRestChk" type="checkbox" ${autoRestChecked ? 'checked' : ''}
                            onchange="window.SmartSchedUI.setAutoRestOnGapAssign(this.checked)"
                            class="w-3.5 h-3.5 accent-emerald-600 rounded cursor-pointer shrink-0">
                        <span>☕ 指派長時段時，自動預留該員應休時間（避開大清）</span>
                    </label>` : ''}
                    <div class="space-y-1.5 max-h-[270px] overflow-y-auto">
                        ${cands.length ? cands.map((c, idx) => {
                            const safeName = window.jsAttr(c.canon);
                            return `
                            <button type="button" onclick="window.SmartSched.assignGapCandidate('${dStr}', '${safeName}', ${c.ovS}, ${c.ovE}, '${locId}', !!document.getElementById('smartGapAutoRestChk')?.checked)"
                                class="w-full p-2 rounded-xl border ${idx === 0 ? 'bg-indigo-50/70 border-indigo-300' : 'bg-slate-50/70 border-slate-200'} hover:bg-indigo-100/70 text-left flex items-center justify-between gap-2 transition-colors active:scale-[0.98]">
                                <div class="min-w-0">
                                    <div class="text-xs font-black text-slate-900 flex items-center gap-1 flex-wrap">
                                        <span>${idx === 0 ? '🏆 ' : ''}${window.esc(c.canon)}</span>
                                        <span class="text-[9.5px] font-mono font-bold px-1.5 rounded bg-indigo-100/80 text-indigo-800">${c.spanText}${c.isFullCover ? '' : ' (部分)'}</span>
                                        <span class="text-[9.5px] font-bold px-1.5 rounded ${c.isRestAtStart ? 'bg-emerald-100 text-emerald-700' : 'bg-white border border-slate-200 text-slate-600'}">${window.esc(c.curLabel)}</span>
                                        ${c.lackRestH > 0 ? `<span class="text-[9px] font-mono font-bold px-1 rounded bg-amber-100 text-amber-800">缺休${c.lackRestH}h</span>` : ''}
                                    </div>
                                    <div class="text-[10px] font-bold text-indigo-700 mt-0.5 truncate">${window.esc(c.aff.reason)}</div>
                                </div>
                                <span class="px-2 py-1 rounded-lg bg-indigo-600 text-white text-[10.5px] font-black shrink-0">指派</span>
                            </button>`;
                        }).join('') : '<div class="py-6 text-center text-xs font-bold text-slate-400">此時段尚無符合資格的在班人選</div>'}
                    </div>`;
                document.body.appendChild(pop);
                if (window.lucide) lucide.createIcons({ root: pop });

                const cx = (e && e.clientX) ? e.clientX : window.innerWidth / 2;
                const cy = (e && e.clientY) ? e.clientY : window.innerHeight / 2;
                const pRect = pop.getBoundingClientRect();
                pop.style.left = `${Math.round(Math.max(8, Math.min(window.innerWidth - pRect.width - 8, cx - pRect.width / 2)))}px`;
                pop.style.top = `${Math.round((cy + pRect.height + 16 < window.innerHeight) ? cy + 12 : Math.max(8, cy - pRect.height - 12))}px`;
            }
        };

        if (!window._smartGlobalKeydownBound) {
            window._smartGlobalKeydownBound = true;
            window.addEventListener('keydown', (e) => {
                const _sm = document.getElementById('scheduleManageModal');
                if (!_sm || !_sm.classList.contains('flex')) return;
                if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
                    e.preventDefault();
                    window.SmartSched?.undo?.();
                } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
                    e.preventDefault();
                    window.SmartSched?.redo?.();
                } else if (e.key === 'Escape') {
                    window.SmartSchedUI?.closePopover?.();
                }
            });
        }


