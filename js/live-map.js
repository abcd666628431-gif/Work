window.renderMap = () => {
            window._lastMapSimRenderKey = '';
            const c = $('mapPointsContainer');
            if (c) c.innerHTML = '';
            window.updateMapSimulation();
        };

window.buildGenderDefaultAvatarSvg = (isMale) => {
            if (isMale) {
                return `<svg class="w-full h-full block" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                    <path fill="#64748b" d="M32 7C24.2 7 18.8 11.4 18.2 18.2C17.8 20.6 18.4 23.4 19.2 25.8C17.6 26.2 17.2 28.4 17.9 31.4C18.5 34 19.6 35.6 20.8 35.8C21.6 38.8 23.3 41.2 25.5 42.6L25.4 47.4C25.2 49.4 23.4 50.4 19.2 51.6C11.8 53.7 6.8 56.8 5.2 64H58.8C57.2 56.8 52.2 53.7 44.8 51.6C40.6 50.4 38.8 49.4 38.6 47.4L38.5 42.6C40.7 41.2 42.4 38.8 43.2 35.8C44.4 35.6 45.5 34 46.1 31.4C46.8 28.4 46.4 26.2 44.8 25.8C45.8 22.8 46.5 19.6 45.6 16.4C44.9 13.8 43.2 12.2 41.2 11.2C41.8 9.2 39.2 7.8 36 7.3C34.6 7.1 33.3 7 32 7Z"/>
                </svg>`;
            }
            return `<svg class="w-full h-full block" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                <path fill="#64748b" d="M32 9.2C30.4 8.2 27.6 8.4 25.2 10.2C20.6 13.5 17.8 20.5 16.8 29.2C16.1 35.4 15.8 40.4 13.8 45.6C13.2 47.2 13.6 49.5 14.8 51.2C14.2 49 14.8 46.5 15.8 44.5C16.2 46.8 16.4 49.2 15.5 51.6C10.5 53.8 7.8 57.2 6.5 64H57.5C56.2 57.2 53.5 53.8 48.5 51.6C47.6 49.2 47.8 46.8 48.2 44.5C49.2 46.5 49.8 49 49.2 51.2C50.4 49.5 50.8 47.2 50.2 45.6C48.2 40.4 47.9 35.4 47.2 29.2C46.2 20.5 43.4 13.5 38.8 10.2C36.4 8.4 33.6 8.2 32 9.2Z"/>
            </svg>`;
        };

        window.buildCleanAvatarBadgeHtml = (prof, opts = {}) => {
            const p = prof || {};
            const isMale = (p.gender || '女') === '男';
            const sizeCls = opts.sizeCls || 'w-7 h-7';
            const haloInset = opts.haloInset || '-inset-[2px]';
            const borderCls = opts.borderCls || 'border-[1.5px] border-white shadow-2xs';
            const wrapExtra = opts.wrapExtra || '';
            const haloCls = isMale ? 'map-halo-male' : 'map-halo-female';
            const bgCls = p.avatar ? 'bg-[#fdfbf7]' : (isMale ? 'bg-sky-50' : 'bg-pink-50');
            const content = p.avatar
                ? `<img ${opts.imgId ? `id="${opts.imgId}"` : ''} src="${p.avatar}" class="w-full h-full object-cover">`
                : `<div ${opts.imgId ? `id="${opts.imgId}"` : ''} class="w-full h-full">${window.buildGenderDefaultAvatarSvg(isMale)}</div>`;
            return `
                <div ${opts.attrs || ''} class="relative ${sizeCls} shrink-0 ${wrapExtra}">
                    <div class="absolute ${haloInset} rounded-full ${haloCls} pointer-events-none z-0"></div>
                    <div class="relative w-full h-full rounded-full overflow-hidden ${borderCls} ${bgCls} z-10">${content}${opts.overlayHtml || ''}</div>
                    ${opts.badgeHtml || ''}
                </div>`;
        };

        window.buildMapAvatarHtml = (name, sizeMode = 'lg') => {
            const prof = window.getMemberProfile ? window.getMemberProfile(name) : {};
            const isMale = (prof.gender || '女') === '男';
            const innerHtml = prof.avatar
                ? `<img src="${prof.avatar}" class="w-full h-full object-cover rounded-full bg-[#fdfbf7]">`
                : window.buildGenderDefaultAvatarSvg(isMale);
            const bgCls = prof.avatar ? 'bg-[#fdfbf7]' : (isMale ? 'bg-sky-50' : 'bg-pink-50');
            const haloCls = isMale ? 'map-halo-male' : 'map-halo-female';

            if (sizeMode === 'sm') {
                return `
                    <div class="relative w-5 h-5 flex items-center justify-center shrink-0">
                        <div class="absolute -inset-[1.5px] rounded-full ${haloCls} pointer-events-none"></div>
                        <div class="relative w-5 h-5 rounded-full overflow-hidden border border-white ${bgCls} flex items-center justify-center z-10">${innerHtml}</div>
                    </div>`;
            }
            if (sizeMode === 'ext') {
                return `
                    <div class="relative flex items-center justify-center my-0.5 shrink-0">
                        <div class="absolute w-[35px] h-[35px] sm:w-[39px] sm:h-[39px] rounded-full ${haloCls} pointer-events-none z-0"></div>
                        <div class="relative w-[31px] h-[31px] sm:w-[35px] sm:h-[35px] ${bgCls} rounded-full border-2 border-white shadow-md z-10 flex items-center justify-center overflow-hidden">
                            ${innerHtml}
                        </div>
                    </div>`;
            }
            const szCls = sizeMode === 'lg' ? 'w-10 h-10' : 'w-9 h-9';
            const haloSz = sizeMode === 'lg' ? 'w-11 h-11' : 'w-10 h-10';
            return `
                <div class="relative flex items-center justify-center group-hover:scale-110 transition-transform">
                    <div class="relative ${szCls} ${bgCls} rounded-full border-2 border-white shadow-md z-10 flex items-center justify-center overflow-hidden">
                        ${innerHtml}
                    </div>
                    <div class="absolute ${haloSz} ${haloCls} rounded-full radar-slow pointer-events-none z-0"></div>
                </div>`;
        };

window.updateMapSimulation = () => {
            if ($('mapPage')?.classList.contains('hidden')) return;
            const container = $('mapPointsContainer'); if (!container) return;
            const now = window.getNow(), curMins = now.getHours() * 60 + now.getMinutes();
            let activeMembers = {}, incomingMembers = {};

            const _resolvedSchedules = (Array.isArray(memberSchedules) ? memberSchedules : []).map(s => {
                if (!s || !s.name) return s;
                let nm = s.name;
                const matchedNewName = (teamMembers || []).find(m => {
                    const prof = window.getMemberProfile ? window.getMemberProfile(m) : null;
                    return m === nm || (prof && prof.id && prof.id === nm);
                });
                if (matchedNewName) nm = matchedNewName;
                else if (window.resolveMemberIdentity) nm = window.resolveMemberIdentity(nm);
                return nm === s.name ? s : { ...s, name: nm };
            });

            const isCleanRole = window.currentMapRole === 'clean';
            $('mapMyDutyBtn')?.classList.toggle('hidden', isCleanRole);
            const activeSchedules = _resolvedSchedules.filter(s => s && s.name && teamMembers.includes(s.name));

            const _schedSig = activeSchedules.map(s => `${s.name}|${s.locationId}|${s.start}|${s.end}`).join(';');
            const _profSig = Array.from(new Set(activeSchedules.map(s => s.name))).map(nm => {
                const p = window.getMemberProfile ? window.getMemberProfile(nm) : null;
                const av = p?.avatar ? `${p.avatar.length}:${p.avatar.slice(-10)}` : '';
                return `${nm}:${p?.id || ''}:${p?.gender || ''}:${av}`;
            }).join('|');
            const _simRenderKey = `${curMins}#${isCleanRole ? 'clean' : 'cs'}#${window.dutyCountdownMode || 'shift'}#${_schedSig}#${_profSig}`;
            if (window._lastMapSimRenderKey === _simRenderKey && (container.childElementCount > 0 || activeSchedules.length === 0)) {
                return;
            }
            window._lastMapSimRenderKey = _simRenderKey;

            const toDayMins = (tStr) => {
                const [h, m] = String(tStr || '00:00').split(':').map(Number);
                return (h || 0) * 60 + (m || 0);
            };

            const mergedSchedules = [];
            const _grpMap = new Map();
            activeSchedules.forEach(s => {
                const sM = toDayMins(s.start);
                let eM = toDayMins(s.end);
                if (eM <= sM) eM += 1440;
                const k = `${s.name}||${s.locationId}`;
                if (!_grpMap.has(k)) _grpMap.set(k, []);
                _grpMap.get(k).push({ ...s, sM, eM });
            });
            _grpMap.forEach(list => {
                list.sort((a, b) => a.sM - b.sM);
                let cur = null;
                list.forEach(item => {
                    if (!cur) cur = { ...item };
                    else if (item.sM <= cur.eM) {
                        if (item.eM > cur.eM) { cur.eM = item.eM; cur.end = item.end; }
                    } else {
                        mergedSchedules.push(cur);
                        cur = { ...item };
                    }
                });
                if (cur) mergedSchedules.push(cur);
            });

            mergedSchedules.forEach(sched => {
                if (curMins >= sched.sM && curMins < sched.eM) {
                    if (activeMembers[sched.name] !== 'pt_7') {
                        activeMembers[sched.name] = sched.locationId;
                    }
                    const remainMins = Math.max(0, sched.eM - curMins);

                    if (remainMins > 0 && remainMins <= 15) {
                        const nextSched = mergedSchedules.find(ns => ns.locationId === sched.locationId && ns.name !== sched.name && ns.sM === sched.eM);
                        if (nextSched && activeMembers[nextSched.name] !== sched.locationId) {
                            incomingMembers[sched.locationId] = incomingMembers[sched.locationId] || [];
                            if (!incomingMembers[sched.locationId].includes(nextSched.name)) incomingMembers[sched.locationId].push(nextSched.name);
                        }
                    }

                    if (!isCleanRole && sched.locationId !== 'pt_1') {
                        const nextDuty = mergedSchedules.find(ns => ns.name === sched.name && ns.sM === sched.eM && ns.locationId === 'pt_1');
                        if (nextDuty && remainMins > 0 && remainMins <= 15) {
                            incomingMembers['pt_1'] = incomingMembers['pt_1'] || [];
                            if (!incomingMembers['pt_1'].includes(sched.name)) incomingMembers['pt_1'].push(sched.name);
                        }
                    }
                }

                if (!isCleanRole && sched.locationId === 'pt_1') {
                    const diffToStart = sched.sM - curMins;
                    if (diffToStart > 0 && diffToStart <= 15 && activeMembers[sched.name] !== 'pt_1') {
                        incomingMembers['pt_1'] = incomingMembers['pt_1'] || [];
                        if (!incomingMembers['pt_1'].includes(sched.name)) incomingMembers['pt_1'].push(sched.name);
                    }
                }

                if (sched.locationId === 'pt_7') {
                    const diffToRest = sched.sM - curMins;
                    if (diffToRest > 0 && diffToRest <= 15 && activeMembers[sched.name] !== 'pt_7') {
                        incomingMembers['pt_7'] = incomingMembers['pt_7'] || [];
                        if (!incomingMembers['pt_7'].includes(sched.name)) incomingMembers['pt_7'].push(sched.name);
                    }
                }
            });

            let locGroups = {}; Object.entries(activeMembers).forEach(([n, loc]) => { (locGroups[loc] = locGroups[loc] || []).push(n); });

            const usedIncomingByLoc = {};
            const getCountdownAndIncomingHtml = (personName, locId, personIdx) => {
                const curSched = mergedSchedules.find(s => s.name === personName && s.locationId === locId && curMins >= s.sM && curMins < s.eM);
                if (!curSched) return '';

                const slotRemainMins = Math.max(0, curSched.eM - curMins);

                let nextRestStartMins = null;
                if (locId !== 'pt_7') {
                    mergedSchedules.forEach(rs => {
                        if (rs.name === personName && rs.locationId === 'pt_7' && rs.sM > curMins) {
                            if (nextRestStartMins === null || rs.sM < nextRestStartMins) {
                                nextRestStartMins = rs.sM;
                            }
                        }
                    });
                }

                if (!usedIncomingByLoc[locId]) usedIncomingByLoc[locId] = new Set();
                const curNamesSet = new Set(locGroups[locId] || []);
                let waitingName = '';

                if (slotRemainMins > 0 && slotRemainMins <= 15) {
                    const nextReplacement = mergedSchedules.find(ns =>
                        ns.locationId === locId &&
                        ns.name !== personName &&
                        !curNamesSet.has(ns.name) &&
                        !usedIncomingByLoc[locId].has(ns.name) &&
                        Math.abs(ns.sM - curSched.eM) <= 1
                    );

                    if (nextReplacement) {
                        waitingName = nextReplacement.name;
                        usedIncomingByLoc[locId].add(waitingName);
                    } else {
                        const incomingList = (incomingMembers[locId] || []).filter(n => !curNamesSet.has(n) && !usedIncomingByLoc[locId].has(n));
                        if (incomingList.length > 0) {
                            waitingName = incomingList[0];
                            usedIncomingByLoc[locId].add(waitingName);
                        }
                    }
                }

                let timeBoxHtml = '';
                const showRestCountdown = (locId !== 'pt_7' && nextRestStartMins !== null);
                const showInRestRemain = (locId === 'pt_7');
                if (showRestCountdown || showInRestRemain) {
                    const displayRemainMins = showRestCountdown
                        ? Math.max(0, nextRestStartMins - curMins)
                        : slotRemainMins;
                    const rH = Math.floor(displayRemainMins / 60);
                    const rM = displayRemainMins % 60;
                    const timeStr = rH > 0 ? `${rH}h ${rM > 0 ? rM + 'm' : ''}`.trim() : `${rM}m`;
                    const coffeeIconHtml = `<svg class="w-2.5 h-2.5 text-slate-600 mr-0.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/></svg>`;
                    timeBoxHtml = `
                        <div class="inline-flex items-center justify-center px-1.5 py-[1.5px] rounded-[4px] bg-white/75 backdrop-blur-xs text-slate-800 font-mono text-[10px] font-black leading-none shadow-2xs border border-slate-300/80 whitespace-nowrap">
                            ${showRestCountdown ? coffeeIconHtml : ''}<span>${timeStr}</span>
                        </div>`;
                }

                if (!waitingName && !timeBoxHtml) return '';

                return `
                    <div class="flex flex-col items-center justify-center leading-none -space-y-[1px] pointer-events-none select-none z-10">
                        ${waitingName ? `<div class="bg-white/95 border border-orange-400 text-orange-500 text-[10px] font-bold px-1.5 py-[1.5px] rounded-[4px] shadow-2xs whitespace-nowrap tracking-tight leading-none">頂-${window.esc(waitingName)}</div>` : ''}
                        ${timeBoxHtml}
                    </div>`;
            };

['pt_2', 'pt_6', 'pt_7'].forEach(locId => {
                const names = locGroups[locId] || [], incoming = incomingMembers[locId] || [];
                const card = $(`station-${locId}`);
                const isCleanRole = window.currentMapRole === 'clean';
                if (card) {
                    let box = card.querySelector('.ext-members-box') || document.createElement('div');
                    if (!box.parentNode) { box.className = 'ext-members-box flex flex-wrap items-end justify-center gap-1.5 -mt-1 pt-0'; card.appendChild(box); }
                    else { box.className = 'ext-members-box flex flex-wrap items-end justify-center gap-1.5 -mt-1 pt-0'; }

                    let nextBoxHtml = '';
                    if (!isCleanRole) {
                        names.forEach((n, idx) => { nextBoxHtml += `<div class="flex flex-col items-center justify-center m-0.5"><div class="flex flex-col items-center -space-y-[1px] mb-1">${getCountdownAndIncomingHtml(n, locId, idx)}<div class="bg-blue-600 text-white text-xs font-bold px-2 py-0.5 rounded-md shadow-sm whitespace-nowrap tracking-wider border border-white/80 flex items-center"><i data-lucide="user" class="w-3 h-3 mr-1 text-white"></i>${window.esc(n)}</div></div><div class="w-5 h-5 bg-blue-500 rounded-full border-[2px] border-white shadow-md flex items-center justify-center"><i data-lucide="user" class="w-3 h-3 text-white"></i></div></div>`; });
                        if (names.length === 0) {
                            incoming.forEach(n => { nextBoxHtml += `<div class="flex flex-col items-center justify-center m-0.5"><div class="bg-white border-2 border-orange-500 text-orange-500 text-xs font-black px-2 py-0.5 rounded-md shadow-sm whitespace-nowrap mb-1 tracking-wider">頂-${window.esc(n)}</div><div class="w-5 h-5 bg-amber-500 rounded-full border-[2px] border-white shadow-md flex items-center justify-center"><i data-lucide="user" class="w-3 h-3 text-white"></i></div></div>`; });
                        }
                    } else {
                        names.forEach((n, idx) => {
                            const profile = window.getMemberProfile(n);
                            const hasUniqueId = profile.id && profile.id.trim() !== '' && profile.id.trim().toUpperCase() !== n.trim().toUpperCase();

                            nextBoxHtml += `
                                <div onclick="window.openMemberProfilePopup('${window.jsAttr(n)}', '外圍站點')" class="flex flex-col items-center justify-center m-0.5 cursor-pointer active:scale-95 transition-transform group max-w-full">
                                    <div class="flex flex-col items-center -space-y-[1px] mb-0.5">
                                        ${getCountdownAndIncomingHtml(n, locId, idx)}
                                        <div class="bg-slate-900/90 text-white px-1.5 py-0.5 rounded-md shadow-md max-w-full tracking-wider border border-white/80 flex flex-col items-center justify-center text-center">
                                            <span class="text-[9.5px] font-black leading-tight truncate max-w-[68px]">${window.esc(n)}</span>
                                            ${hasUniqueId ? `<span class="text-amber-300 font-mono text-[7.5px] font-bold leading-none mt-0.5 truncate max-w-[68px]">${window.esc(profile.id.trim())}</span>` : ''}
                                        </div>
                                    </div>
                                    ${window.buildMapAvatarHtml(n, 'ext')}
                                </div>`;
                        });

                        if (names.length === 0) {
                            incoming.forEach(n => {
                                const profile = window.getMemberProfile(n);
                                const hasUniqueId = profile.id && profile.id.trim() !== '' && profile.id.trim().toUpperCase() !== n.trim().toUpperCase();

                                nextBoxHtml += `
                                    <div onclick="window.openMemberProfilePopup('${window.jsAttr(n)}', '外圍站點')" class="flex flex-col items-center justify-center m-0.5 cursor-pointer active:scale-95 transition-transform group max-w-full">
                                        <div class="bg-white border-2 border-orange-500 text-orange-500 px-1.5 py-0.5 rounded-md shadow-md max-w-full mb-0.5 tracking-wider flex flex-col items-center justify-center text-center">
                                            <span class="text-[9.5px] font-black leading-tight truncate max-w-[68px]">頂-${window.esc(n)}</span>${hasUniqueId ? `<span class="text-orange-400 font-mono text-[7.5px] font-bold leading-none mt-0.5 truncate max-w-[68px]">${window.esc(profile.id.trim())}</span>` : ''}
                                        </div>
                                        ${window.buildMapAvatarHtml(n, 'ext')}
                                    </div>`;
                            });
                        }
                    }
                    if (box.dataset.renderSig !== nextBoxHtml) {
                        box.dataset.renderSig = nextBoxHtml;
                        box.innerHTML = nextBoxHtml;
                        window.safeCreateIcons({ root: box });
                    }
                }
            });

            window.dutyCountdownMode = window.dutyCountdownMode || 'shift'; // 'shift' | 'rest'

            if (!window.toggleDutyCountdownMode) window.toggleDutyCountdownMode = () => {
                window.dutyCountdownMode = window.dutyCountdownMode === 'shift' ? 'rest' : 'shift';
                
                const thumb = $('dutySliderThumb');
                const tabShift = $('dutyTabShift');
                const tabRest = $('dutyTabRest');
                const titleEl = $('dutyStaffPanelTitle');

                if (window.dutyCountdownMode === 'rest') {
                    if (thumb) thumb.style.transform = 'translateX(50px)';
                    if (tabShift) { tabShift.className = 'relative z-10 flex-1 text-center text-[9.5px] font-bold text-slate-500 transition-colors duration-200 leading-none'; }
                    if (tabRest) { tabRest.className = 'relative z-10 flex-1 text-center text-[9.5px] font-black text-amber-700 transition-colors duration-200 leading-none'; }
                    if (titleEl) {
                        titleEl.innerHTML = `<i data-lucide="coffee" class="w-3.5 h-3.5 mr-1 text-amber-600"></i>今日人員休息動態`;
                        window.safeCreateIcons({ root: titleEl });
                    }
                } else {
                    if (thumb) thumb.style.transform = 'translateX(0px)';
                    if (tabShift) { tabShift.className = 'relative z-10 flex-1 text-center text-[9.5px] font-black text-blue-600 transition-colors duration-200 leading-none'; }
                    if (tabRest) { tabRest.className = 'relative z-10 flex-1 text-center text-[9.5px] font-bold text-slate-500 transition-colors duration-200 leading-none'; }
                    if (titleEl) {
                        titleEl.innerHTML = `<i data-lucide="users-2" class="w-3.5 h-3.5 mr-1 text-blue-600"></i>今日人員上下班動態`;
                        window.safeCreateIcons({ root: titleEl });
                    }
                }

                window._lastMapSimRenderKey = '';
                window.updateMapSimulation();
            };

            const staffStatusListEl = $('todayDutyStaffList');
            if (staffStatusListEl) {
                const uniqueScheduled = Array.from(new Set(activeSchedules.filter(s => s.name && !s.name.includes('休')).map(s => s.name)));
                if (uniqueScheduled.length === 0) {
                    const emptyHtml = '<div class="text-[10px] text-slate-400 text-center py-3 font-bold">今日尚無排班資料</div>';
                    if (staffStatusListEl.dataset.renderSig !== emptyHtml) {
                        staffStatusListEl.dataset.renderSig = emptyHtml;
                        staffStatusListEl.innerHTML = emptyHtml;
                    }
                } else {
                    const memberDutyList = uniqueScheduled.map(name => {
                        const shifts = mergedSchedules.filter(s => s.name === name);
                        const col = window.getMemberColorClass(name);
                        let rank = 3, subSort = 9999, statusBadge = '';

if (window.dutyCountdownMode === 'rest') {
                            const restShifts = mergedSchedules.filter(s => s.name === name && s.locationId === 'pt_7');

                            if (!restShifts.length) {
                                rank = 4; subSort = 9999;
                                statusBadge = `<div class="bg-slate-100 border border-slate-200 text-slate-400 font-medium text-[10px] px-2 py-0.5 rounded-md flex items-center whitespace-nowrap"><i data-lucide="coffee" class="w-3 h-3 mr-1 text-slate-400"></i>無排定休息</div>`;
                            } else {
                                let currentRest = null;
                                let upcomingRest = null;

                                restShifts.forEach(rs => {
                                    const rStartMins = rs.sM;
                                    const rEndMins = rs.eM;

                                    if (curMins >= rStartMins && curMins < rEndMins) {
                                        currentRest = { rs, remain: rEndMins - curMins };
                                    } else if (curMins < rStartMins) {
                                        const diff = rStartMins - curMins;
                                        if (!upcomingRest || diff < upcomingRest.diff) {
                                            upcomingRest = { rs, diff };
                                        }
                                    }
                                });

                                if (currentRest) {
                                    rank = 1; subSort = currentRest.remain;
                                    const h = Math.floor(currentRest.remain / 60), m = currentRest.remain % 60;
                                    statusBadge = `<div class="bg-amber-100 border border-amber-300 text-amber-800 font-black text-[10px] px-2 py-0.5 rounded-md flex items-center shadow-xs whitespace-nowrap animate-pulse"><i data-lucide="coffee" class="w-3 h-3 mr-1 text-amber-600"></i>休息中 (剩 ${h>0?h+'小時':''}${m}分)</div>`;
                                } else if (upcomingRest) {
                                    rank = 2; subSort = upcomingRest.diff;
                                    const h = Math.floor(upcomingRest.diff / 60), m = upcomingRest.diff % 60;
                                    statusBadge = `<div class="bg-sky-50 border border-sky-300 text-sky-700 font-bold text-[10px] px-2 py-0.5 rounded-md flex items-center shadow-xs whitespace-nowrap"><i data-lucide="clock" class="w-3 h-3 mr-1 text-sky-600"></i>再過 ${h>0?h+'小時':''}${m}分 休息</div>`;
                                } else {
                                    rank = 3; subSort = 9000;
                                    statusBadge = `<div class="bg-slate-100 border border-slate-200 text-slate-400 font-medium text-[10px] px-2 py-0.5 rounded-md flex items-center whitespace-nowrap"><i data-lucide="check" class="w-3 h-3 mr-1 text-slate-400"></i>休息已結束</div>`;
                                }
                            }
                        } else {
                            const eMins = shifts.length ? Math.min(...shifts.map(s => s.sM)) : 1439;
                            const lMins = shifts.length ? Math.max(...shifts.map(s => s.eM)) : 0;

                            if (eMins <= curMins && curMins < lMins) {
                                rank = 1; const diff = lMins - curMins; subSort = diff;
                                const h = Math.floor(diff / 60), m = diff % 60;
                                statusBadge = `<div class="bg-emerald-50 border border-emerald-300 text-emerald-700 font-bold text-[10px] px-2 py-0.5 rounded-md flex items-center shadow-xs whitespace-nowrap"><i data-lucide="timer" class="w-3 h-3 mr-1 text-emerald-600"></i>剩 ${h>0?h+'小時':''}${m}分 下班</div>`;
                            } else if (curMins < eMins) {
                                rank = 2; const diff = eMins - curMins; subSort = diff;
                                const h = Math.floor(diff / 60), m = diff % 60;
                                statusBadge = `<div class="bg-amber-50 border border-amber-300 text-amber-700 font-bold text-[10px] px-2 py-0.5 rounded-md flex items-center shadow-xs whitespace-nowrap"><i data-lucide="clock" class="w-3 h-3 mr-1 text-amber-600"></i>再過 ${h>0?h+'小時':''}${m}分 上班</div>`;
                            } else {
                                rank = 3; subSort = -lMins;
                                statusBadge = `<div class="bg-slate-100 border border-slate-200 text-slate-400 font-medium text-[10px] px-2 py-0.5 rounded-md flex items-center whitespace-nowrap"><i data-lucide="check" class="w-3 h-3 mr-1 text-slate-400"></i>下班了</div>`;
                            }
                        }

                        return { name, rank, subSort, col, statusBadge };
                    });

memberDutyList.sort((a, b) => a.rank - b.rank || a.subSort - b.subSort || a.name.localeCompare(b.name));
                    const nextStaffHtml = memberDutyList.map(item => {
                        const prof = window.getMemberProfile(item.name);
                        const hasId = prof.id && prof.id.trim() !== '' && prof.id.trim().toUpperCase() !== item.name.trim().toUpperCase();
                        const safeNameAttr = window.jsAttr(item.name);
                        return `
                        <div onclick="window.openMemberProfilePopup('${safeNameAttr}', '今日排班人員')" class="bg-white border border-slate-200/80 rounded-lg p-1.5 px-2.5 flex items-center justify-between shadow-xs hover:border-blue-300 cursor-pointer active:scale-[0.99] transition-all">
                            <div class="flex items-center min-w-0 pr-2 gap-1.5">
                                ${isCleanRole ? window.buildMapAvatarHtml(item.name, 'sm') : (prof.avatar ? `<img src="${prof.avatar}" class="w-4 h-4 rounded-full object-cover shrink-0 border border-slate-200">` : `<div class="w-2 h-2 rounded-full ${item.col.activeBg} shrink-0"></div>`)}
                                <span class="font-black text-[11px] text-slate-800 tracking-wide truncate">${window.esc(item.name)}</span>
                                ${hasId ? `<span class="text-[9px] font-mono font-bold text-slate-500 bg-slate-100 px-1 py-0.2 rounded shrink-0">${window.esc(prof.id.trim())}</span>` : ''}
                            </div>
                            <div class="shrink-0">${item.statusBadge}</div>
                        </div>`;
                    }).join('');
                    if (staffStatusListEl.dataset.renderSig !== nextStaffHtml) {
                        staffStatusListEl.dataset.renderSig = nextStaffHtml;
                        staffStatusListEl.innerHTML = nextStaffHtml;
                        window.safeCreateIcons({ root: staffStatusListEl });
                    }
                }
            }

            document.querySelectorAll('.member-dynamic-marker').forEach(el => el.dataset.active = "false");
            
            const allLocKeys = Array.from(new Set([...Object.keys(locGroups), ...Object.keys(incomingMembers)]));
            allLocKeys.forEach(locId => {
                if (['pt_2', 'pt_6', 'pt_7'].includes(locId) || !mapData.points[locId]) return;
                const loc = mapData.points[locId], names = locGroups[locId] || [], incoming = incomingMembers[locId] || [];

                names.forEach((name, idx) => {
                    let marker = $(`dyn-marker-${name}-${locId}-current`) || document.createElement('div');
                    marker.id = `dyn-marker-${name}-${locId}-current`;
                    const isCleanRole = window.currentMapRole === 'clean';
                    const topStackHtml = getCountdownAndIncomingHtml(name, locId, idx);

if (!isCleanRole) {
                        let seed = 0; for (let i = 0; i < name.length; i++) seed += name.charCodeAt(i);
                        const floatCls = ['animate-float-a', 'animate-float-b', 'animate-float-c'][seed % 3];
                        const floatDelay = `${(seed % 5) * -3}s`;
                        const nextCsHtml = `<div class="flex flex-col items-center justify-end ${floatCls}" style="animation-delay:${floatDelay};"><div class="flex flex-col items-center -space-y-[1px] mb-1">${topStackHtml}<div class="bg-blue-600 text-white text-xs font-bold px-2 py-0.5 rounded-md shadow-lg whitespace-nowrap tracking-wider border border-white/80 flex items-center"><i data-lucide="user" class="w-3 h-3 mr-1 text-white"></i>${window.esc(name)}</div></div><div class="relative flex items-center justify-center"><div class="w-5 h-5 bg-blue-500 rounded-full border-[2px] border-white shadow-md z-10 relative flex items-center justify-center"><i data-lucide="user" class="w-3 h-3 text-white"></i></div><div class="absolute w-8 h-8 bg-blue-400/40 rounded-full radar-slow z-0"></div></div></div>`;
                        if (marker.dataset.renderSig !== nextCsHtml) {
                            marker.dataset.renderSig = nextCsHtml;
                            marker.innerHTML = nextCsHtml;
                            window.safeCreateIcons({ root: marker });
                        }
                        if (marker.parentNode !== container) container.appendChild(marker);
                        const off = names.length > 1 ? (idx - (names.length - 1) / 2) * 75 : 0;
                        marker.style.left = `calc(${loc.x}% + ${off}px - 20px)`;
                        marker.style.top = locId === 'pt_1' ? `calc(${loc.y}% + 22px)` : `calc(${loc.y}% - 6px)`;
                        marker.className = `member-dynamic-marker absolute flex flex-col items-center justify-end transform -translate-x-1/2 -translate-y-full pointer-events-none z-40 drop-shadow-xl`;
                        marker.style.animationDelay = '0s';
                        marker.onclick = null;
                    } else {
                        const profile = window.getMemberProfile(name);
                        const hasUniqueId = profile.id && profile.id.trim() !== '' && profile.id.trim().toUpperCase() !== name.trim().toUpperCase();

                        const nextCleanHtml = `
                            <div class="flex flex-col items-center -space-y-[1px] mb-1">
                                ${topStackHtml}
                                <div class="bg-slate-900/90 text-white px-2 py-0.5 rounded-md shadow-md whitespace-nowrap tracking-wider border border-white/80 flex flex-col items-center justify-center text-center">
                                    <span class="text-[11px] font-black leading-tight">${window.esc(name)}</span>
                                    ${hasUniqueId ? `<span class="text-amber-300 font-mono text-[8.5px] font-bold leading-none mt-0.5">${window.esc(profile.id.trim())}</span>` : ''}
                                </div>
                            </div>
                            ${window.buildMapAvatarHtml(name, 'lg')}`;
                        if (marker.dataset.renderSig !== nextCleanHtml) {
                            marker.dataset.renderSig = nextCleanHtml;
                            marker.innerHTML = nextCleanHtml;
                            window.safeCreateIcons({ root: marker });
                        }

                        if (marker.parentNode !== container) container.appendChild(marker);
                        const step = (locId === 'pt_4') ? 80 : 65;
                        const centerShift = (locId === 'pt_4' && names.length > 1) ? -4 : 0;
                        const off = names.length > 1 ? (idx - (names.length - 1) / 2) * step + centerShift : 0;
                        marker.style.left = `calc(${loc.x}% + ${off}px)`; 
                        marker.style.top = locId === 'pt_1' ? `calc(${loc.y}% + 22px)` : `calc(${loc.y}% + 8px)`;
                        marker.className = `member-dynamic-marker absolute flex flex-col items-center justify-end transform -translate-x-1/2 -translate-y-full pointer-events-auto cursor-pointer z-40 drop-shadow-md transition-transform active:scale-95 group`;
                        marker.style.animationDelay = '0s';
                        marker.onclick = (e) => {
                            e.stopPropagation();
                            window.openMemberProfilePopup(name, loc.name);
                        };
                    }

                    marker.dataset.active = "true";
                });

                if (names.length === 0 && incoming.length > 0) {
                    const isCleanMap = window.currentMapRole === 'clean';
                    incoming.forEach((name, idx) => {
                        let marker = $(`dyn-marker-${name}-${locId}-incoming`) || document.createElement('div');
                        marker.id = `dyn-marker-${name}-${locId}-incoming`;

                        let nextIncHtml = '';
                        if (!isCleanMap) {
                            nextIncHtml = `
                                <div class="bg-white border-2 border-orange-500 text-orange-500 text-xs font-black px-2 py-0.5 rounded-md shadow-lg whitespace-nowrap mb-1 tracking-wider">頂-${window.esc(name)}</div>
                                <div class="w-5 h-5 bg-amber-500 rounded-full border-[2px] border-white shadow-md flex items-center justify-center"><i data-lucide="user" class="w-3 h-3 text-white"></i></div>`;
                        } else {
                            const profile = window.getMemberProfile(name);
                            const hasUniqueId = profile.id && profile.id.trim() !== '' && profile.id.trim().toUpperCase() !== name.trim().toUpperCase();

                            nextIncHtml = `
                                <div class="flex flex-col items-center -space-y-[1px] mb-1">
                                    <div class="bg-white border-2 border-orange-500 text-orange-500 px-2 py-0.5 rounded-md shadow-md whitespace-nowrap tracking-wider flex flex-col items-center justify-center text-center">
                                        <span class="text-[11px] font-black leading-tight">頂-${window.esc(name)}</span>
                                        ${hasUniqueId ? `<span class="text-orange-400 font-mono text-[8.5px] font-bold leading-none mt-0.5">${window.esc(profile.id.trim())}</span>` : ''}
                                    </div>
                                </div>
                                ${window.buildMapAvatarHtml(name, 'md')}`;
                        }
                        if (marker.dataset.renderSig !== nextIncHtml) {
                            marker.dataset.renderSig = nextIncHtml;
                            marker.innerHTML = nextIncHtml;
                            window.safeCreateIcons({ root: marker });
                        }

                        if (marker.parentNode !== container) container.appendChild(marker);
                        const off = incoming.length > 1 ? (idx - (incoming.length - 1) / 2) * 55 : 0;
                        marker.style.left = `calc(${loc.x}% + ${off}px)`;
                        marker.style.top = locId === 'pt_1' ? `calc(${loc.y}% + 22px)` : (isCleanMap ? `calc(${loc.y}% + 8px)` : `calc(${loc.y}% - 6px)`);
                        marker.className = `member-dynamic-marker absolute flex flex-col items-center justify-end transform -translate-x-1/2 -translate-y-full pointer-events-none z-20 drop-shadow-xl`;
                        marker.dataset.active = "true";
                    });
                }
            });
            document.querySelectorAll('.member-dynamic-marker[data-active="false"]').forEach(el => el.remove());
        };

