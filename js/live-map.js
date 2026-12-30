// Fail-Closed 實時地圖與客服檢視權限守衛
const _canAccessMapTab = () => {
    if (window.isAdminUnlocked?.()) return true;
    const eff = typeof window.getEffectiveTabVisibilityForCurrentUser === 'function'
        ? window.getEffectiveTabVisibilityForCurrentUser()
        : null;
    return !!(eff && eff.map === true);
};

const _canViewCsMapLive = () => {
    if (window.isAdminUnlocked?.()) return true;
    if (!_canAccessMapTab()) return false;
    return typeof window.canCurrentUserViewCsMap === 'function'
        && window.canCurrentUserViewCsMap() === true;
};

window.renderMap = () => {
            if (!_canAccessMapTab()) {
                window.hideMapMemberRoute?.(true);
                window._liveMapSimSnapshot = null;
                return;
            }
            window.applyCsMapAccessPolicy?.();
            window._lastMapSimRenderKey = '';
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
            const safeAv = window.sanitizeSafeImgSrc ? window.sanitizeSafeImgSrc(p.avatar) : (p.avatar || '');
            const content = safeAv
                ? `<img ${opts.imgId ? `id="${window.escAttr(opts.imgId)}"` : ''} src="${window.escAttr(safeAv)}" class="w-full h-full object-cover">`
                : `<div ${opts.imgId ? `id="${window.escAttr(opts.imgId)}"` : ''} class="w-full h-full">${window.buildGenderDefaultAvatarSvg(isMale)}</div>`;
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
            const safeAv = window.sanitizeSafeImgSrc ? window.sanitizeSafeImgSrc(prof.avatar) : (prof.avatar || '');
            const innerHtml = safeAv
                ? `<img src="${window.escAttr(safeAv)}" class="w-full h-full object-cover rounded-full bg-[#fdfbf7]">`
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
                    <div class="relative flex items-center justify-center my-0 shrink-0">
                        <div class="absolute w-[30px] h-[30px] sm:w-[33px] sm:h-[33px] rounded-full ${haloCls} pointer-events-none z-0"></div>
                        <div class="relative w-[26px] h-[26px] sm:w-[29px] sm:h-[29px] ${bgCls} rounded-full border-[1.5px] border-white shadow-sm z-10 flex items-center justify-center overflow-hidden">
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
            if (!_canAccessMapTab()) {
                window.hideMapMemberRoute?.(true);
                window._liveMapSimSnapshot = null;
                return;
            }
            if (window.currentMapRole !== 'clean' && !_canViewCsMapLive()) {
                window.hideMapMemberRoute?.(true);
                window._liveMapSimSnapshot = null;
                window.currentMapRole = 'clean';
                if (typeof window.toggleMapRoleMode === 'function') {
                    window.toggleMapRoleMode('clean');
                    return;
                }
            }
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
            window._liveMapSimSnapshot = {
                curMins,
                isCleanRole,
                mergedSchedules,
                activeMembers,
                locGroups
            };

            const usedIncomingByLoc = {};
            const getCountdownAndIncomingMeta = (personName, locId, personIdx) => {
                const curSched = mergedSchedules.find(s => s.name === personName && s.locationId === locId && curMins >= s.sM && curMins < s.eM);
                if (!curSched) return { html: '', structSig: 'none', timeStr: '' };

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
                let timeStr = '';
                const showRestCountdown = (locId !== 'pt_7' && nextRestStartMins !== null);
                const showInRestRemain = (locId === 'pt_7');
                if (showRestCountdown || showInRestRemain) {
                    const displayRemainMins = showRestCountdown
                        ? Math.max(0, nextRestStartMins - curMins)
                        : slotRemainMins;
                    const rH = Math.floor(displayRemainMins / 60);
                    const rM = displayRemainMins % 60;
                    timeStr = rH > 0 ? `${rH}h ${rM > 0 ? rM + 'm' : ''}`.trim() : `${rM}m`;
                    const coffeeIconHtml = `<svg class="w-2.5 h-2.5 text-slate-600 mr-0.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/></svg>`;
                    timeBoxHtml = `
                        <div class="inline-flex items-center justify-center px-1.5 py-[1.5px] rounded-[4px] bg-white/90 text-slate-800 font-mono text-[10px] font-black leading-none shadow-2xs border border-slate-300/80 whitespace-nowrap">
                            ${showRestCountdown ? coffeeIconHtml : ''}<span data-map-cd-text="${window.escAttr(personName)}">${timeStr}</span>
                        </div>`;
                }

                const structSig = `${waitingName}|${showRestCountdown ? 'R' : (showInRestRemain ? 'I' : 'N')}`;
                if (!waitingName && !timeBoxHtml) return { html: '', structSig, timeStr: '' };

                return {
                    structSig,
                    timeStr,
                    html: `
                    <div class="flex flex-col items-center justify-center leading-none -space-y-[1px] pointer-events-none select-none z-10">
                        ${waitingName ? `<div class="bg-white/95 border border-orange-400 text-orange-500 text-[10px] font-bold px-1.5 py-[1.5px] rounded-[4px] shadow-2xs whitespace-nowrap tracking-tight leading-none">頂-${window.esc(waitingName)}</div>` : ''}
                        ${timeBoxHtml}
                    </div>`
                };
            };

const actCard = $('station-pt_10');
if (actCard) {
    const showActStation = (window.currentMapRole !== 'clean') && mergedSchedules.some(s => s && s.locationId === 'pt_10');
    actCard.classList.toggle('hidden', !showActStation);
}

['pt_2', 'pt_6', 'pt_10', 'pt_7'].forEach(locId => {
                const names = locGroups[locId] || [], incoming = incomingMembers[locId] || [];
                const card = $(`station-${locId}`);
                const isCleanRole = window.currentMapRole === 'clean';
                if (card) {
                    let box = card.querySelector('.ext-members-box') || document.createElement('div');
                    if (!box.parentNode) { box.className = 'ext-members-box flex flex-wrap items-end justify-center gap-y-1.5 gap-x-1 mt-0.5 pt-0'; card.appendChild(box); }

                    const nameMetas = names.map((n, idx) => {
                        const prof = window.getMemberProfile ? window.getMemberProfile(n) : {};
                        const avSig = prof?.avatar ? `${prof.avatar.length}:${prof.avatar.slice(-8)}` : '';
                        const cd = getCountdownAndIncomingMeta(n, locId, idx);
                        return { n, idx, prof, avSig, cd };
                    });
                    const incSig = names.length === 0 ? incoming.map(n => {
                        const prof = window.getMemberProfile ? window.getMemberProfile(n) : {};
                        const avSig = prof?.avatar ? `${prof.avatar.length}:${prof.avatar.slice(-8)}` : '';
                        return `${n}:${prof?.id || ''}:${prof?.gender || ''}:${avSig}`;
                    }).join(',') : '';
                    const extStructSig = `${isCleanRole ? 'clean' : 'cs'}#${nameMetas.map(m => `${m.n}:${m.prof?.id || ''}:${m.prof?.gender || ''}:${m.avSig}:${m.cd.structSig}`).join(';')}#${incSig}`;

                    if (box.dataset.structSig === extStructSig) {
                        nameMetas.forEach(({ n, cd }) => {
                            if (!cd.timeStr) return;
                            const safeVal = n.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
                            const span = box.querySelector(`[data-map-cd-text="${safeVal}"]`);
                            if (span && span.textContent !== cd.timeStr) span.textContent = cd.timeStr;
                        });
                    } else {
                        let nextBoxHtml = '';
                        if (!isCleanRole) {
                            nameMetas.forEach(({ n, cd }) => {
                                const safeN = window.jsAttr(n);
                                const csUserSvgSm = '<svg class="w-2.5 h-2.5 mr-0.5 text-white shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
                                const csUserSvgDot = '<svg class="w-2.5 h-2.5 text-white pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
                                nextBoxHtml += `<div data-map-person="${window.escAttr(n)}" data-map-loc="${locId}" class="map-ext-person-chip flex flex-col items-center justify-center my-0 mx-0.5 pointer-events-none select-none"><div class="flex flex-col items-center -space-y-[1px] mb-0.5">${cd.html}<div class="bg-blue-600 text-white text-[10.5px] font-bold px-1.5 py-[1px] rounded-md shadow-sm whitespace-nowrap tracking-wider border border-white/80 flex items-center">${csUserSvgSm}${window.esc(n)}</div></div><div data-map-dot="1" onmouseenter="window.showMapMemberRoute('${safeN}', false, event)" onmousemove="window.updateMapRouteCursorPos(event)" onmouseleave="window.hideMapMemberRoute(false)" onclick="event.stopPropagation(); window.toggleMapMemberRoutePin('${safeN}', event)" class="p-[1px] rounded-full inline-flex items-center justify-center pointer-events-auto cursor-pointer"><div class="w-4 h-4 bg-blue-500 rounded-full border-[1.5px] border-white shadow-sm flex items-center justify-center pointer-events-none">${csUserSvgDot}</div></div></div>`;
                            });
                            if (names.length === 0) {
                                const csUserSvgInc = '<svg class="w-2.5 h-2.5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
                                incoming.forEach(n => { nextBoxHtml += `<div class="flex flex-col items-center justify-center my-0 mx-0.5"><div class="bg-white border-2 border-orange-500 text-orange-500 text-[10.5px] font-black px-1.5 py-[1px] rounded-md shadow-sm whitespace-nowrap mb-0.5 tracking-wider">頂-${window.esc(n)}</div><div class="w-4 h-4 bg-amber-500 rounded-full border-[1.5px] border-white shadow-sm flex items-center justify-center">${csUserSvgInc}</div></div>`; });
                            }
                        } else {
                            nameMetas.forEach(({ n, prof, cd }) => {
                                const hasUniqueId = prof.id && prof.id.trim() !== '' && prof.id.trim().toUpperCase() !== n.trim().toUpperCase();
                                const safeN = window.jsAttr(n);

                                nextBoxHtml += `
                                    <div data-map-person="${window.escAttr(n)}" data-map-loc="${locId}" class="map-ext-person-chip flex flex-col items-center justify-center my-0 mx-0.5 pointer-events-none group max-w-full">
                                        <div class="flex flex-col items-center -space-y-[1px] mb-0">
                                            ${cd.html}
                                            <div class="bg-slate-900/90 text-white px-1 py-[1px] rounded-md shadow-sm max-w-full tracking-wider border border-white/80 flex flex-col items-center justify-center text-center">
                                                <span class="text-[8.5px] font-black leading-tight truncate max-w-[64px]">${window.esc(n)}</span>
                                                ${hasUniqueId ? `<span class="text-amber-300 font-mono text-[7px] font-bold leading-none mt-[1px] truncate max-w-[64px]">${window.esc(prof.id.trim())}</span>` : ''}
                                            </div>
                                        </div>
                                        <div data-map-dot="1" onmouseenter="window.showMapMemberRoute('${safeN}', false, event)" onmousemove="window.updateMapRouteCursorPos(event)" onmouseleave="window.hideMapMemberRoute(false)" onclick="event.stopPropagation(); window.handleCleanMapMemberTap('${safeN}', '外圍站點', event)" class="p-[1px] inline-flex items-center justify-center rounded-full pointer-events-auto cursor-pointer active:scale-95 transition-transform">${window.buildMapAvatarHtml(n, 'ext')}</div>
                                    </div>`;
                            });

                            if (names.length === 0) {
                                incoming.forEach(n => {
                                    const profile = window.getMemberProfile(n);
                                    const hasUniqueId = profile.id && profile.id.trim() !== '' && profile.id.trim().toUpperCase() !== n.trim().toUpperCase();

                                    nextBoxHtml += `
                                        <div onclick="window.openMemberProfilePopup('${window.jsAttr(n)}', '外圍站點')" class="flex flex-col items-center justify-center my-0 mx-0.5 cursor-pointer active:scale-95 transition-transform group max-w-full">
                                            <div class="bg-white border-2 border-orange-500 text-orange-500 px-1.5 py-0.5 rounded-md shadow-md max-w-full mb-0 tracking-wider flex flex-col items-center justify-center text-center">
                                                <span class="text-[9.5px] font-black leading-tight truncate max-w-[68px]">頂-${window.esc(n)}</span>${hasUniqueId ? `<span class="text-orange-400 font-mono text-[7.5px] font-bold leading-none mt-0.5 truncate max-w-[68px]">${window.esc(profile.id.trim())}</span>` : ''}
                                            </div>
                                            ${window.buildMapAvatarHtml(n, 'ext')}
                                        </div>`;
                                });
                            }
                        }
                        box.dataset.structSig = extStructSig;
                        box._renderSig = nextBoxHtml;
                        box.innerHTML = nextBoxHtml;
                        window.safeCreateIcons({ root: box });
                    }
                }
            });

            window.dutyCountdownMode = window.dutyCountdownMode || 'shift'; // 'shift' | 'rest'

            if (!window.toggleDutyCountdownMode) window.toggleDutyCountdownMode = () => {
                if (!_canAccessMapTab()) return;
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

                if (typeof window._renderMapDutyStaffList === 'function') {
                    window._renderMapDutyStaffList();
                } else {
                    window._lastMapSimRenderKey = '';
                    window.updateMapSimulation();
                }
            };

            window._renderMapDutyStaffList = () => {
                if (!_canAccessMapTab()) return;
                const snap = window._liveMapSimSnapshot;
                if (!snap) return;
                if (!snap.isCleanRole && !_canViewCsMapLive()) {
                    window._liveMapSimSnapshot = null;
                    const staffStatusListEl = $('todayDutyStaffList');
                    if (staffStatusListEl) staffStatusListEl.innerHTML = '';
                    return;
                }
                const { curMins, isCleanRole, mergedSchedules } = snap;
                const staffStatusListEl = $('todayDutyStaffList');
                if (!staffStatusListEl) return;
                const uniqueScheduled = Array.from(new Set((mergedSchedules || []).filter(s => s.name && !s.name.includes('休')).map(s => s.name)));
                if (uniqueScheduled.length === 0) {
                    const emptyHtml = '<div class="text-[10px] text-slate-400 text-center py-3 font-bold">今日尚無排班資料</div>';
                    if (staffStatusListEl._renderSig !== emptyHtml) {
                        staffStatusListEl._renderSig = emptyHtml;
                        staffStatusListEl.innerHTML = emptyHtml;
                    }
                    return;
                }
                const memberDutyList = uniqueScheduled.map(name => {
                    const shifts = mergedSchedules.filter(s => s.name === name);
                    const col = window.getMemberColorClass(name);
                    let rank = 3, subSort = 9999, badgeKind = '', badgeText = '', statusBadge = '';

                    if (window.dutyCountdownMode === 'rest') {
                        const restShifts = mergedSchedules.filter(s => s.name === name && s.locationId === 'pt_7');
                        if (!restShifts.length) {
                            rank = 4; subSort = 9999; badgeKind = 'r_none'; badgeText = '無排定休息';
                            statusBadge = `<div class="bg-slate-100 border border-slate-200 text-slate-400 font-medium text-[10px] px-2 py-0.5 rounded-md flex items-center whitespace-nowrap"><i data-lucide="coffee" class="w-3 h-3 mr-1 text-slate-400"></i><span data-staff-cd-text>${badgeText}</span></div>`;
                        } else {
                            let currentRest = null, upcomingRest = null;
                            restShifts.forEach(rs => {
                                if (curMins >= rs.sM && curMins < rs.eM) currentRest = { rs, remain: rs.eM - curMins };
                                else if (curMins < rs.sM) {
                                    const diff = rs.sM - curMins;
                                    if (!upcomingRest || diff < upcomingRest.diff) upcomingRest = { rs, diff };
                                }
                            });
                            if (currentRest) {
                                rank = 1; subSort = currentRest.remain; badgeKind = 'r_now';
                                const h = Math.floor(currentRest.remain / 60), m = currentRest.remain % 60;
                                badgeText = `休息中 (剩 ${h>0?h+'小時':''}${m}分)`;
                                statusBadge = `<div class="bg-amber-100 border border-amber-300 text-amber-800 font-black text-[10px] px-2 py-0.5 rounded-md flex items-center shadow-xs whitespace-nowrap animate-pulse"><i data-lucide="coffee" class="w-3 h-3 mr-1 text-amber-600"></i><span data-staff-cd-text>${badgeText}</span></div>`;
                            } else if (upcomingRest) {
                                rank = 2; subSort = upcomingRest.diff; badgeKind = 'r_soon';
                                const h = Math.floor(upcomingRest.diff / 60), m = upcomingRest.diff % 60;
                                badgeText = `再過 ${h>0?h+'小時':''}${m}分 休息`;
                                statusBadge = `<div class="bg-sky-50 border border-sky-300 text-sky-700 font-bold text-[10px] px-2 py-0.5 rounded-md flex items-center shadow-xs whitespace-nowrap"><i data-lucide="clock" class="w-3 h-3 mr-1 text-sky-600"></i><span data-staff-cd-text>${badgeText}</span></div>`;
                            } else {
                                rank = 3; subSort = 9000; badgeKind = 'r_done'; badgeText = '休息已結束';
                                statusBadge = `<div class="bg-slate-100 border border-slate-200 text-slate-400 font-medium text-[10px] px-2 py-0.5 rounded-md flex items-center whitespace-nowrap"><i data-lucide="check" class="w-3 h-3 mr-1 text-slate-400"></i><span data-staff-cd-text>${badgeText}</span></div>`;
                            }
                        }
                    } else {
                        const eMins = shifts.length ? Math.min(...shifts.map(s => s.sM)) : 1439;
                        const lMins = shifts.length ? Math.max(...shifts.map(s => s.eM)) : 0;
                        if (eMins <= curMins && curMins < lMins) {
                            rank = 1; const diff = lMins - curMins; subSort = diff; badgeKind = 's_on';
                            const h = Math.floor(diff / 60), m = diff % 60;
                            badgeText = `剩 ${h>0?h+'小時':''}${m}分 下班`;
                            statusBadge = `<div class="bg-emerald-50 border border-emerald-300 text-emerald-700 font-bold text-[10px] px-2 py-0.5 rounded-md flex items-center shadow-xs whitespace-nowrap"><i data-lucide="timer" class="w-3 h-3 mr-1 text-emerald-600"></i><span data-staff-cd-text>${badgeText}</span></div>`;
                        } else if (curMins < eMins) {
                            rank = 2; const diff = eMins - curMins; subSort = diff; badgeKind = 's_soon';
                            const h = Math.floor(diff / 60), m = diff % 60;
                            badgeText = `再過 ${h>0?h+'小時':''}${m}分 上班`;
                            statusBadge = `<div class="bg-amber-50 border border-amber-300 text-amber-700 font-bold text-[10px] px-2 py-0.5 rounded-md flex items-center shadow-xs whitespace-nowrap"><i data-lucide="clock" class="w-3 h-3 mr-1 text-amber-600"></i><span data-staff-cd-text>${badgeText}</span></div>`;
                        } else {
                            rank = 3; subSort = -lMins; badgeKind = 's_done'; badgeText = '下班了';
                            statusBadge = `<div class="bg-slate-100 border border-slate-200 text-slate-400 font-medium text-[10px] px-2 py-0.5 rounded-md flex items-center whitespace-nowrap"><i data-lucide="check" class="w-3 h-3 mr-1 text-slate-400"></i><span data-staff-cd-text>${badgeText}</span></div>`;
                        }
                    }
                    const prof = window.getMemberProfile(name);
                    const avSig = prof?.avatar ? `${prof.avatar.length}:${prof.avatar.slice(-8)}` : '';
                    return { name, rank, subSort, col, badgeKind, badgeText, statusBadge, prof, avSig };
                });
                memberDutyList.sort((a, b) => a.rank - b.rank || a.subSort - b.subSort || a.name.localeCompare(b.name));
                const staffStructSig = `${isCleanRole ? 'clean' : 'cs'}#${window.dutyCountdownMode}#` + memberDutyList.map(it => `${it.name}|${it.badgeKind}|${it.prof?.id || ''}|${it.prof?.gender || ''}|${it.avSig}`).join(';');
                if (staffStatusListEl.dataset.structSig === staffStructSig) {
                    memberDutyList.forEach(item => {
                        const safeSel = item.name.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
                        const row = staffStatusListEl.querySelector(`[data-staff-row="${safeSel}"]`);
                        const span = row ? row.querySelector('[data-staff-cd-text]') : null;
                        if (span && span.textContent !== item.badgeText) span.textContent = item.badgeText;
                    });
                    return;
                }
                const nextStaffHtml = memberDutyList.map(item => {
                    const prof = item.prof;
                    const hasId = prof.id && prof.id.trim() !== '' && prof.id.trim().toUpperCase() !== item.name.trim().toUpperCase();
                    const safeNameAttr = window.jsAttr(item.name);
                    return `
                    <div data-staff-row="${window.escAttr(item.name)}" onmouseenter="window.showMapMemberRoute('${safeNameAttr}', false, event)" onmousemove="window.updateMapRouteCursorPos(event)" onmouseleave="window.hideMapMemberRoute(false)" onclick="window.openMemberProfilePopup('${safeNameAttr}', '今日排班人員')" class="bg-white border border-slate-200/80 rounded-lg p-1.5 px-2.5 flex items-center justify-between shadow-xs hover:border-blue-300 cursor-pointer active:scale-[0.99] transition-colors">
                        <div class="flex items-center min-w-0 pr-2 gap-1.5">
                            ${isCleanRole ? window.buildMapAvatarHtml(item.name, 'sm') : ((window.sanitizeSafeImgSrc ? window.sanitizeSafeImgSrc(prof.avatar) : prof.avatar) ? `<img src="${window.escAttr(window.sanitizeSafeImgSrc ? window.sanitizeSafeImgSrc(prof.avatar) : prof.avatar)}" class="w-4 h-4 rounded-full object-cover shrink-0 border border-slate-200">` : `<div class="w-2 h-2 rounded-full ${item.col.activeBg} shrink-0"></div>`)}
                            <span class="font-black text-[11px] text-slate-800 tracking-wide truncate">${window.esc(item.name)}</span>
                            ${hasId ? `<span class="text-[9px] font-mono font-bold text-slate-500 bg-slate-100 px-1 py-0.2 rounded shrink-0">${window.esc(prof.id.trim())}</span>` : ''}
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                            ${item.statusBadge}
                        </div>
                    </div>`;
                }).join('');
                staffStatusListEl.dataset.structSig = staffStructSig;
                staffStatusListEl._renderSig = nextStaffHtml;
                staffStatusListEl.innerHTML = nextStaffHtml;
                window.safeCreateIcons({ root: staffStatusListEl });
            };
            window._renderMapDutyStaffList();

            document.querySelectorAll('.member-dynamic-marker').forEach(el => el.dataset.active = "false");
            
            const allLocKeys = Array.from(new Set([...Object.keys(locGroups), ...Object.keys(incomingMembers)]));
            allLocKeys.forEach(locId => {
                if (['pt_2', 'pt_6', 'pt_10', 'pt_7'].includes(locId) || !mapData.points[locId]) return;
                const loc = mapData.points[locId], names = locGroups[locId] || [], incoming = incomingMembers[locId] || [];

                names.forEach((name, idx) => {
                    let marker = $(`dyn-marker-${name}-${locId}-current`) || document.createElement('div');
                    marker.id = `dyn-marker-${name}-${locId}-current`;
                    const isCleanRole = window.currentMapRole === 'clean';
                    const cdMeta = getCountdownAndIncomingMeta(name, locId, idx);
                    const topStackHtml = cdMeta.html;

if (!isCleanRole) {
                        let seed = 0; for (let i = 0; i < name.length; i++) seed += name.charCodeAt(i);
                        const floatCls = ['animate-float-a', 'animate-float-b', 'animate-float-c'][seed % 3];
                        const floatDelay = `${(seed % 5) * -3}s`;
                        const csStructSig = `cs|${name}|${locId}|${cdMeta.structSig}`;
                        if (marker.dataset.structSig === csStructSig) {
                            if (cdMeta.timeStr) {
                                const cdSpan = marker.querySelector('[data-map-cd-text]');
                                if (cdSpan && cdSpan.textContent !== cdMeta.timeStr) cdSpan.textContent = cdMeta.timeStr;
                            }
                        } else {
                            const csUserSvg = '<svg class="w-3 h-3 mr-1 text-white shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
                            const csDotUserSvg = '<svg class="w-3 h-3 text-white pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
                            const nextCsHtml = `<div class="flex flex-col items-center justify-end ${floatCls} pointer-events-none" style="animation-delay:${floatDelay};"><div class="flex flex-col items-center -space-y-[1px] mb-0.5 pointer-events-none">${topStackHtml}<div class="bg-blue-600 text-white text-xs font-bold px-2 py-0.5 rounded-md shadow-lg whitespace-nowrap tracking-wider border border-white/80 flex items-center">${csUserSvg}${window.esc(name)}</div></div><div class="relative flex items-center justify-center pointer-events-none"><div data-map-dot="1" class="p-[1px] rounded-full z-10 relative inline-flex items-center justify-center pointer-events-auto cursor-pointer"><div class="w-5 h-5 bg-blue-500 rounded-full border-[2px] border-white shadow-md flex items-center justify-center pointer-events-none">${csDotUserSvg}</div></div><div class="absolute w-8 h-8 bg-blue-400/40 rounded-full radar-slow z-0 pointer-events-none"></div></div></div>`;
                            marker.dataset.structSig = csStructSig;
                            marker._renderSig = nextCsHtml;
                            marker.innerHTML = nextCsHtml;
                            window.safeCreateIcons({ root: marker });
                            const csDot = marker.querySelector('[data-map-dot="1"]');
                            if (csDot) {
                                csDot.onmouseenter = (e) => window.showMapMemberRoute?.(name, false, e);
                                csDot.onmousemove = (e) => window.updateMapRouteCursorPos?.(e);
                                csDot.onmouseleave = () => window.hideMapMemberRoute?.(false);
                                csDot.onclick = (e) => {
                                    e.stopPropagation();
                                    window.toggleMapMemberRoutePin?.(name, e);
                                };
                            }
                        }
                        if (marker.parentNode !== container) container.appendChild(marker);
                        const off = names.length > 1 ? (idx - (names.length - 1) / 2) * 75 : 0;
                        const nextLeft = `calc(${loc.x}% + ${off}px - 20px)`;
                        const nextTop = locId === 'pt_1' ? `calc(${loc.y}% + 22px)` : `calc(${loc.y}% - 6px)`;
                        const nextCls = `member-dynamic-marker absolute flex flex-col items-center justify-end transform -translate-x-1/2 -translate-y-full pointer-events-none z-40 drop-shadow-xl select-none`;
                        if (marker.style.left !== nextLeft) marker.style.left = nextLeft;
                        if (marker.style.top !== nextTop) marker.style.top = nextTop;
                        if (marker.className !== nextCls) marker.className = nextCls;
                        marker.dataset.mapPerson = name;
                        marker.dataset.mapLoc = locId;
                    } else {
                        const profile = window.getMemberProfile(name);
                        const hasUniqueId = profile.id && profile.id.trim() !== '' && profile.id.trim().toUpperCase() !== name.trim().toUpperCase();
                        const avSig = profile?.avatar ? `${profile.avatar.length}:${profile.avatar.slice(-8)}` : '';
                        const cleanStructSig = `clean|${name}|${locId}|${profile?.id || ''}|${profile?.gender || ''}|${avSig}|${cdMeta.structSig}`;

                        if (marker.dataset.structSig === cleanStructSig) {
                            if (cdMeta.timeStr) {
                                const cdSpan = marker.querySelector('[data-map-cd-text]');
                                if (cdSpan && cdSpan.textContent !== cdMeta.timeStr) cdSpan.textContent = cdMeta.timeStr;
                            }
                        } else {
                            const nextCleanHtml = `
                                <div class="flex flex-col items-center -space-y-[1px] mb-0 pointer-events-none">
                                    ${topStackHtml}
                                    <div class="bg-slate-900/90 text-white px-2 py-0.5 rounded-md shadow-md whitespace-nowrap tracking-wider border border-white/80 flex flex-col items-center justify-center text-center">
                                        <span class="text-[11px] font-black leading-tight">${window.esc(name)}</span>
                                        ${hasUniqueId ? `<span class="text-amber-300 font-mono text-[8.5px] font-bold leading-none mt-0.5">${window.esc(profile.id.trim())}</span>` : ''}
                                    </div>
                                </div>
                                <div data-map-dot="1" class="p-[1px] inline-flex items-center justify-center rounded-full pointer-events-auto cursor-pointer active:scale-95 transition-transform">${window.buildMapAvatarHtml(name, 'lg')}</div>`;
                            marker.dataset.structSig = cleanStructSig;
                            marker._renderSig = nextCleanHtml;
                            marker.innerHTML = nextCleanHtml;
                            window.safeCreateIcons({ root: marker });
                            const cleanDot = marker.querySelector('[data-map-dot="1"]');
                            if (cleanDot) {
                                cleanDot.onmouseenter = (e) => window.showMapMemberRoute?.(name, false, e);
                                cleanDot.onmousemove = (e) => window.updateMapRouteCursorPos?.(e);
                                cleanDot.onmouseleave = () => window.hideMapMemberRoute?.(false);
                                cleanDot.onclick = (e) => {
                                    e.stopPropagation();
                                    window.handleCleanMapMemberTap?.(name, loc.name, e);
                                };
                            }
                        }

                        if (marker.parentNode !== container) container.appendChild(marker);
                        const step = (locId === 'pt_4') ? 80 : 65;
                        const centerShift = (locId === 'pt_4' && names.length > 1) ? -4 : 0;
                        const off = names.length > 1 ? (idx - (names.length - 1) / 2) * step + centerShift : 0;
                        const nextLeft = `calc(${loc.x}% + ${off}px)`;
                        const nextTop = locId === 'pt_1' ? `calc(${loc.y}% + 22px)` : `calc(${loc.y}% + 8px)`;
                        const nextCls = `member-dynamic-marker absolute flex flex-col items-center justify-end transform -translate-x-1/2 -translate-y-full pointer-events-none z-40 drop-shadow-md group`;
                        if (marker.style.left !== nextLeft) marker.style.left = nextLeft;
                        if (marker.style.top !== nextTop) marker.style.top = nextTop;
                        if (marker.className !== nextCls) marker.className = nextCls;
                        marker.dataset.mapPerson = name;
                        marker.dataset.mapLoc = locId;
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
                                <div class="w-5 h-5 bg-amber-500 rounded-full border-[2px] border-white shadow-md flex items-center justify-center"><svg class="w-3 h-3 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg></div>`;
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
                        if (marker._renderSig !== nextIncHtml) {
                            marker._renderSig = nextIncHtml;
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
            if (window._mapRouteActivePerson) {
                window.renderMapMemberRouteOverlay?.(window._mapRouteActivePerson);
            }
        };

        // === 地圖分頁：人員下一崗位＋接替人員可視化動線 ===
        window._mapRouteActivePerson = '';
        window._mapRoutePinned = false;
        window._mapRouteCursorClient = null;

        const _mapGetLocDisplayName = (locId, isCleanRole) => {
            if (!locId) return '';
            if (locId === 'pt_7') return '休息';
            if (isCleanRole) {
                const cleanMap = {
                    pt_1: '一樓+廁所',
                    pt_2: '一樓大清點',
                    pt_3: '花園仔',
                    pt_4: '魚檔',
                    pt_6: '機動',
                    pt_8: '花園仔(男廁)',
                    pt_9: '花園仔(女廁)'
                };
                if (cleanMap[locId]) return cleanMap[locId];
            }
            if (mapData?.points?.[locId]?.name) return mapData.points[locId].name;
            const fallback = {
                pt_1: '客服室',
                pt_2: '一樓大清點',
                pt_3: '花園仔',
                pt_4: '魚檔',
                pt_5: '整體巡邏',
                pt_6: '地面層大清點',
                pt_7: '休息',
                pt_8: '男廁',
                pt_9: '女廁',
                pt_10: '活動'
            };
            return fallback[locId] || locId;
        };

        const _mapFormatRemainShort = (mins) => {
            const m = Math.max(0, Math.round(mins || 0));
            if (m <= 0) return '即將';
            const h = Math.floor(m / 60);
            const r = m % 60;
            if (h > 0 && r > 0) return `${h}小時${r}分後`;
            if (h > 0) return `${h}小時後`;
            return `${r}分鐘後`;
        };

        window.computeMapMemberNextRoute = (name) => {
            if (!_canAccessMapTab()) return null;
            const snap = window._liveMapSimSnapshot;
            if (!snap || !name) return null;
            if (!snap.isCleanRole && !_canViewCsMapLive()) return null;
            const { curMins, isCleanRole, mergedSchedules, activeMembers } = snap;
            const myShifts = (mergedSchedules || []).filter(s => s.name === name).sort((a, b) => a.sM - b.sM);
            if (!myShifts.length) return null;

            const activeLocId = activeMembers[name] || '';
            let curSched = myShifts.find(s => curMins >= s.sM && curMins < s.eM && (!activeLocId || s.locationId === activeLocId))
                || myShifts.find(s => curMins >= s.sM && curMins < s.eM)
                || null;

            const refMins = curSched ? curSched.eM : curMins;
            const nextSched = myShifts.find(s => s.sM >= refMins && (!curSched || s !== curSched)) || null;

            // 查找誰會來接替此人目前所在的崗位
            const replacements = [];
            if (curSched && curSched.locationId !== 'pt_7' && (!nextSched || nextSched.locationId !== curSched.locationId)) {
                const seenRep = new Set();
                (mergedSchedules || []).forEach(ns => {
                    if (ns.locationId !== curSched.locationId) return;
                    if (ns.name === name || seenRep.has(ns.name)) return;
                    if (Math.abs(ns.sM - curSched.eM) > 1) return;
                    if (activeMembers[ns.name] === curSched.locationId) return;
                    seenRep.add(ns.name);
                    const repCurLoc = activeMembers[ns.name] || '';
                    replacements.push({
                        name: ns.name,
                        curLocId: repCurLoc,
                        curLocName: repCurLoc ? _mapGetLocDisplayName(repCurLoc, isCleanRole) : '',
                        start: ns.start,
                        end: ns.end
                    });
                });
            }

            return {
                name,
                isCleanRole,
                curMins,
                curSched,
                curLocId: curSched ? curSched.locationId : '',
                curLocName: curSched ? _mapGetLocDisplayName(curSched.locationId, isCleanRole) : '',
                nextSched,
                nextLocId: nextSched ? nextSched.locationId : '',
                nextLocName: nextSched ? _mapGetLocDisplayName(nextSched.locationId, isCleanRole) : '',
                isSameLoc: !!(curSched && nextSched && curSched.locationId === nextSched.locationId),
                replacements
            };
        };

        const _getMapWorkspaceOverlayHost = () => {
            const pts = $('mapPointsContainer');
            if (!pts) return null;
            const mapBox = pts.parentElement;
            const leftCol = mapBox?.parentElement;
            const rowHost = leftCol?.parentElement;
            if (!rowHost) return null;
            if (!rowHost.dataset.posReady) {
                if (getComputedStyle(rowHost).position === 'static') {
                    rowHost.style.position = 'relative';
                }
                rowHost.dataset.posReady = '1';
            }
            return { rowHost, mapBox };
        };

        const _getAnchorPointInHost = (hostRect, mapRect, personName, locId) => {
            // 優先精準對齊該人員的「圓形中心點」
            if (personName) {
                const safeSelVal = personName.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
                const el = document.querySelector(`#mapPage [data-map-person="${safeSelVal}"]`);
                if (el) {
                    const dotEl = el.querySelector('[data-map-dot="1"]') || el;
                    const r = dotEl.getBoundingClientRect();
                    if (r.width > 0 && r.height > 0) {
                        return {
                            x: (r.left + r.width / 2) - hostRect.left,
                            y: (r.top + r.height / 2) - hostRect.top,
                            isExternal: ['pt_2', 'pt_6', 'pt_10', 'pt_7'].includes(locId)
                        };
                    }
                }
            }
            if (!locId) return null;
            if (['pt_2', 'pt_6', 'pt_10', 'pt_7'].includes(locId)) {
                const card = $(`station-${locId}`);
                if (card) {
                    const r = card.getBoundingClientRect();
                    if (r.width > 0 && r.height > 0) {
                        return {
                            x: (r.left + r.width / 2) - hostRect.left,
                            y: (r.top + r.height / 2) - hostRect.top,
                            isExternal: true
                        };
                    }
                }
            }
            const pt = mapData?.points?.[locId];
            if (pt && mapRect.width > 0 && mapRect.height > 0) {
                return {
                    x: (mapRect.left - hostRect.left) + (Number(pt.x) / 100) * mapRect.width,
                    y: (mapRect.top - hostRect.top) + (Number(pt.y) / 100) * mapRect.height,
                    isExternal: false
                };
            }
            return null;
        };

        const _buildCurvedArrowPath = (p1, p2, curveSign = 1) => {
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const dist = Math.hypot(dx, dy) || 1;
            const bend = Math.min(48, Math.max(18, dist * 0.24)) * curveSign;
            const nx = -dy / dist;
            const ny = dx / dist;
            const cx = (p1.x + p2.x) / 2 + nx * bend;
            const cy = (p1.y + p2.y) / 2 + ny * bend;
            return {
                d: `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`,
                midX: 0.25 * p1.x + 0.5 * cx + 0.25 * p2.x,
                midY: 0.25 * p1.y + 0.5 * cy + 0.25 * p2.y
            };
        };

        window.clearMapRouteOverlayDom = () => {
            document.getElementById('mapRouteVizOverlay')?.remove();
            document.querySelectorAll('#mapPage .map-marker-dimmed, #mapPage .map-marker-focused, #mapPage .map-marker-rep-focused').forEach(el => {
                el.classList.remove('map-marker-dimmed', 'map-marker-focused', 'map-marker-rep-focused');
            });
            ['pt_2', 'pt_6', 'pt_10', 'pt_7'].forEach(id => {
                const card = $(`station-${id}`);
                if (card) card.classList.remove('map-route-station-glow', 'map-route-station-rep-glow');
            });
        };
        window.clearMapRouteOverlay = window.clearMapRouteOverlayDom;

        window.renderMapMemberRouteOverlay = (name) => {
            window.clearMapRouteOverlayDom();
            if (!_canAccessMapTab()) return;
            const info = window.computeMapMemberNextRoute(name);
            const hostWrap = _getMapWorkspaceOverlayHost();
            if (!info || !hostWrap) return;

            const { rowHost, mapBox } = hostWrap;
            const hostRect = rowHost.getBoundingClientRect();
            const mapRect = mapBox.getBoundingClientRect();
            if (hostRect.width <= 0 || hostRect.height <= 0) return;

            // 標記聚焦與淡化其他無關人員
            const repNames = new Set(info.replacements.map(r => r.name));
            document.querySelectorAll('#mapPage [data-map-person]').forEach(el => {
                const p = el.dataset.mapPerson;
                if (p === name) el.classList.add('map-marker-focused');
                else if (repNames.has(p)) el.classList.add('map-marker-rep-focused');
                else el.classList.add('map-marker-dimmed');
            });

            const overlay = document.createElement('div');
            overlay.id = 'mapRouteVizOverlay';
            overlay.className = 'absolute inset-0 pointer-events-none z-[60] overflow-visible';

            const svgParts = [];
            const extraHtml = [];

            const startPt = _getAnchorPointInHost(hostRect, mapRect, name, info.curLocId);
            const nextPt = (info.nextLocId && !info.isSameLoc)
                ? _getAnchorPointInHost(hostRect, mapRect, '', info.nextLocId)
                : null;

            // 1. 畫出「該人員 -> 下一個崗位」的藍色流光虛線箭頭
            if (startPt && nextPt && Math.hypot(nextPt.x - startPt.x, nextPt.y - startPt.y) > 14) {
                const curve = _buildCurvedArrowPath(startPt, nextPt, 1);
                svgParts.push(`<path d="${curve.d}" class="map-route-path-next" marker-end="url(#mapArrowBlue)" />`);
                if (['pt_2', 'pt_6', 'pt_10', 'pt_7'].includes(info.nextLocId)) {
                    $(`station-${info.nextLocId}`)?.classList.add('map-route-station-glow');
                } else {
                    extraHtml.push(`<div class="map-route-target-dot" style="left:${nextPt.x.toFixed(1)}px;top:${nextPt.y.toFixed(1)}px;"></div>`);
                }
            } else if (!startPt && nextPt) {
                if (['pt_2', 'pt_6', 'pt_10', 'pt_7'].includes(info.nextLocId)) {
                    $(`station-${info.nextLocId}`)?.classList.add('map-route-station-glow');
                } else {
                    extraHtml.push(`<div class="map-route-target-dot" style="left:${nextPt.x.toFixed(1)}px;top:${nextPt.y.toFixed(1)}px;"></div>`);
                }
            }

            // 2. 畫出「接替人員 -> 目前崗位」的橘色流光虛線箭頭
            if (startPt && info.replacements.length > 0) {
                info.replacements.forEach((rep, idx) => {
                    if (!rep.curLocId) return;
                    const repPt = _getAnchorPointInHost(hostRect, mapRect, rep.name, rep.curLocId);
                    if (!repPt || Math.hypot(startPt.x - repPt.x, startPt.y - repPt.y) <= 14) return;
                    const curve = _buildCurvedArrowPath(repPt, startPt, idx % 2 === 0 ? -1 : 1);
                    svgParts.push(`<path d="${curve.d}" class="map-route-path-rep" marker-end="url(#mapArrowOrange)" />`);
                    if (['pt_2', 'pt_6', 'pt_10', 'pt_7'].includes(rep.curLocId)) {
                        $(`station-${rep.curLocId}`)?.classList.add('map-route-station-rep-glow');
                    }
                });
            }

            // 3. 組合上方精簡懸浮資訊卡（嚴格遵守咖啡杯內嵌 SVG 規範，不用 Emoji）
            const coffeeSvg = `<svg class="w-3 h-3 text-amber-600 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/></svg>`;
            let nextLineHtml = '';
            if (info.nextSched) {
                const remainTxt = _mapFormatRemainShort(info.nextSched.sM - info.curMins);
                const isRest = info.nextLocId === 'pt_7';
                const locLabel = isRest
                    ? `<span class="inline-flex items-center gap-0.5 text-amber-700 font-black">${coffeeSvg}<span>休息</span></span>`
                    : `<span class="text-blue-700 font-black">${window.esc(info.nextLocName)}</span>`;
                const verb = info.curSched ? (info.isSameLoc ? '續留' : '下一站') : '下一班';
                nextLineHtml = `
                    <div class="flex items-center gap-1 flex-wrap text-[11px] leading-snug">
                        <span class="w-2 h-2 rounded-full bg-blue-600 shrink-0"></span>
                        <span class="text-slate-500 font-bold">${verb}：</span>
                        ${locLabel}
                        <span class="font-mono text-[10.5px] font-bold text-slate-700">${window.esc(info.nextSched.start)}–${window.esc(info.nextSched.end)}</span>
                        <span class="text-[9.5px] font-bold px-1.5 py-[1px] rounded-full bg-blue-50 text-blue-700 border border-blue-200">${window.esc(remainTxt)}</span>
                    </div>`;
            } else if (info.curSched) {
                const remainTxt = _mapFormatRemainShort(info.curSched.eM - info.curMins);
                nextLineHtml = `
                    <div class="flex items-center gap-1 flex-wrap text-[11px] leading-snug">
                        <span class="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
                        <span class="text-slate-500 font-bold">之後：</span>
                        <span class="text-emerald-700 font-black">${window.esc(info.curSched.end)} 下班</span>
                        <span class="text-[9.5px] font-bold px-1.5 py-[1px] rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">${window.esc(remainTxt)}</span>
                    </div>`;
            } else {
                nextLineHtml = `<div class="text-[11px] font-bold text-slate-500">今日已無後續班次</div>`;
            }

            let repLineHtml = '';
            if (info.replacements.length > 0) {
                const repText = info.replacements.map(r => {
                    const fromTxt = r.curLocName ? `（目前：${r.curLocName}）` : '（即將上班）';
                    return `<span class="text-orange-600 font-black">${window.esc(r.name)}</span><span class="text-[10px] text-slate-500 font-bold">${window.esc(fromTxt)}</span>`;
                }).join('、');
                repLineHtml = `
                    <div class="flex items-center gap-1 flex-wrap text-[11px] leading-snug pt-0.5 border-t border-slate-100">
                        <span class="w-2 h-2 rounded-full bg-orange-500 shrink-0"></span>
                        <span class="text-slate-500 font-bold">接替本崗：</span>
                        <span>${repText}</span>
                    </div>`;
            } else if (info.curSched && info.curLocId !== 'pt_7' && (!info.nextSched || !info.isSameLoc)) {
                repLineHtml = `
                    <div class="flex items-center gap-1 text-[10.5px] leading-snug pt-0.5 border-t border-slate-100 text-slate-400 font-bold">
                        <span class="w-2 h-2 rounded-full bg-slate-300 shrink-0"></span>
                        <span>本崗位交接後無指定接替人員</span>
                    </div>`;
            }

            const cardMaxW = Math.max(180, Math.min(265, hostRect.width - 12));
            const safePersonJs = window.jsAttr(name);
            const safeLocJs = window.jsAttr(info.curLocName || '地圖');

            const cardPointerCls = window._mapRoutePinned ? 'pointer-events-auto' : 'pointer-events-none';
            const cardHtml = `
                <div id="mapRouteFloatingCard" class="${cardPointerCls} absolute bg-white/95 border border-white/85 ring-1 ring-slate-900/5 rounded-xl shadow-[0_8px_24px_rgba(15,23,42,0.14),inset_0_1px_0_rgba(255,255,255,0.85)] px-2.5 py-1.5 space-y-1"
                     style="top:0px; left:0px; max-width:${cardMaxW.toFixed(0)}px; visibility:hidden; will-change:transform;"
                     onclick="event.stopPropagation()">
                    <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-1.5 min-w-0">
                            <span class="font-black text-xs text-slate-900 truncate">${window.esc(name)}</span>
                            ${info.curLocName ? `<span class="text-[9.5px] font-bold px-1.5 py-[1px] rounded-md bg-slate-100 text-slate-600 shrink-0">現：${window.esc(info.curLocName)}</span>` : ''}
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                            ${window._mapRoutePinned ? `<button type="button" onclick="window.hideMapMemberRoute(true); window.openMemberProfilePopup('${safePersonJs}', '${safeLocJs}');" class="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 text-[9.5px] font-bold cursor-pointer">資料</button>` : ''}
                            ${window._mapRoutePinned ? `<button type="button" onclick="window.hideMapMemberRoute(true)" class="w-4 h-4 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 text-[10px] font-black flex items-center justify-center cursor-pointer">✕</button>` : ''}
                        </div>
                    </div>
                    ${nextLineHtml}
                    ${repLineHtml}
                </div>`;

            overlay.innerHTML = `
                <svg class="absolute inset-0 w-full h-full overflow-visible pointer-events-none" viewBox="0 0 ${hostRect.width.toFixed(1)} ${hostRect.height.toFixed(1)}">
                    <defs>
                        <marker id="mapArrowBlue" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                            <path d="M 0 1.2 L 8.5 5 L 0 8.8 z" fill="#2563eb" />
                        </marker>
                        <marker id="mapArrowOrange" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                            <path d="M 0 1.2 L 8.5 5 L 0 8.8 z" fill="#f97316" />
                        </marker>
                    </defs>
                    ${svgParts.join('')}
                </svg>
                ${extraHtml.join('')}
                ${cardHtml}`;

            rowHost.appendChild(overlay);
            const cardEl = document.getElementById('mapRouteFloatingCard');
            window._mapRouteCachedMetrics = {
                hostRect,
                cardW: cardEl ? (cardEl.offsetWidth || 210) : 210,
                cardH: cardEl ? (cardEl.offsetHeight || 68) : 68
            };
            window._positionMapRouteFloatingCard?.(hostRect, startPt);
        };

        window._mapRoutePosRaf = 0;
        window._positionMapRouteFloatingCard = (hostRectOverride = null, fallbackPt = null) => {
            const card = document.getElementById('mapRouteFloatingCard');
            if (!card) return;
            let hostRect = hostRectOverride || window._mapRouteCachedMetrics?.hostRect || null;
            if (!hostRect) {
                const hostWrap = _getMapWorkspaceOverlayHost();
                if (!hostWrap) return;
                hostRect = hostWrap.rowHost.getBoundingClientRect();
            }
            const cardW = window._mapRouteCachedMetrics?.cardW || card.offsetWidth || 210;
            const cardH = window._mapRouteCachedMetrics?.cardH || card.offsetHeight || 68;

            let anchorX = hostRect.width / 2;
            let anchorY = 80;
            if (window._mapRouteCursorClient) {
                anchorX = window._mapRouteCursorClient.x - hostRect.left;
                anchorY = window._mapRouteCursorClient.y - hostRect.top;
            } else if (fallbackPt) {
                anchorX = fallbackPt.x;
                anchorY = fallbackPt.y - 16;
            }

            const gap = 14;
            let left = anchorX - cardW / 2;
            left = Math.max(6, Math.min(hostRect.width - cardW - 6, left));

            let top = anchorY - cardH - gap;
            if (top < 6) {
                top = Math.min(hostRect.height - cardH - 6, anchorY + gap + 8);
            }
            card.style.transform = `translate3d(${left.toFixed(1)}px, ${Math.max(4, top).toFixed(1)}px, 0)`;
            if (card.style.visibility !== 'visible') card.style.visibility = 'visible';
        };

        window.updateMapRouteCursorPos = (e) => {
            if (!e || window._mapRoutePinned || !window._mapRouteActivePerson) return;
            if (typeof e.clientX === 'number' && typeof e.clientY === 'number') {
                window._mapRouteCursorClient = { x: e.clientX, y: e.clientY };
                if (!window._mapRoutePosRaf) {
                    window._mapRoutePosRaf = requestAnimationFrame(() => {
                        window._mapRoutePosRaf = 0;
                        window._positionMapRouteFloatingCard?.();
                    });
                }
            }
        };

        window.showMapMemberRoute = (name, pinned = false, ev = null) => {
            if (!name || !_canAccessMapTab()) return;
            if (window.currentMapRole !== 'clean' && !_canViewCsMapLive()) return;
            if (!pinned && window._mapRoutePinned && window._mapRouteActivePerson && window._mapRouteActivePerson !== name) {
                return;
            }
            if (ev && typeof ev.clientX === 'number' && typeof ev.clientY === 'number') {
                window._mapRouteCursorClient = { x: ev.clientX, y: ev.clientY };
            }
            window._mapRouteActivePerson = name;
            if (pinned) window._mapRoutePinned = true;
            window.renderMapMemberRouteOverlay(name);
        };

        window.hideMapMemberRoute = (force = false) => {
            if (!force && window._mapRoutePinned) return;
            window._mapRouteActivePerson = '';
            window._mapRoutePinned = false;
            window._mapRouteCursorClient = null;
            if (force && window._liveMapSimSnapshot && !window._liveMapSimSnapshot.isCleanRole && !_canViewCsMapLive()) {
                window._liveMapSimSnapshot = null;
            }
            window.clearMapRouteOverlayDom();
        };

        window.toggleMapMemberRoutePin = (name, ev = null) => {
            if (!name || !_canAccessMapTab()) return;
            if (window.currentMapRole !== 'clean' && !_canViewCsMapLive()) return;
            if (window._mapRoutePinned && window._mapRouteActivePerson === name) {
                window.hideMapMemberRoute(true);
            } else {
                window.showMapMemberRoute(name, true, ev);
            }
        };

        window.handleCleanMapMemberTap = (name, locName, ev = null) => {
            if (!_canAccessMapTab()) return;
            const isCsOnlyMember = Array.isArray(csMembersStore) && csMembersStore.includes(name)
                && !(Array.isArray(cleanMembersStore) && cleanMembersStore.includes(name));
            if (isCsOnlyMember && !_canViewCsMapLive()) {
                window.showToast?.('🔒 未開放客服人員檔案檢視權限', true);
                return;
            }
            const isTouch = window.matchMedia && window.matchMedia('(hover: none)').matches;
            if (isTouch) {
                if (window._mapRoutePinned && window._mapRouteActivePerson === name) {
                    window.hideMapMemberRoute(true);
                    window.openMemberProfilePopup(name, locName);
                } else {
                    window.showMapMemberRoute(name, true, ev);
                }
            } else {
                window.openMemberProfilePopup(name, locName);
            }
        };

        if (!window._mapRouteBackdropBound) {
            window._mapRouteBackdropBound = true;
            document.addEventListener('click', (e) => {
                if (!window._mapRoutePinned) return;
                if (e.target && e.target.closest && (e.target.closest('#mapRouteVizOverlay') || e.target.closest('[data-map-person]') || e.target.closest('[data-staff-row]'))) {
                    return;
                }
                if (e.target && e.target.closest && (e.target.closest('#mapCsLayer') || e.target.closest('#mapCleanLayer'))) {
                    e.stopPropagation();
                }
                window.hideMapMemberRoute(true);
            }, true);
        }

