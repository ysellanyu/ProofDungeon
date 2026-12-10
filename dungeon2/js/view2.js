/**
 * Dungeon 2: Dependent Types — View Extensions
 * Renders typed terms (chamfered cards with top type bar + full-type hover tooltip)
 * across the workspace floor, the Lexicon bar, and a dedicated Types row,
 * as well as octagonal type-inhabitation goal slots (? : τ).
 */
const View2 = {
    init() {
        this.installWorkspaceHooks();
    },

    escapeAttr(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    },

    formatTypeBarHTML(normType) {
        const arrowIdx = normType.indexOf('→');
        if (arrowIdx === -1 || normType.length <= 14) {
            return this.escapeAttr(normType);
        }
        const prefix = this.escapeAttr(normType.slice(0, arrowIdx + 1).trim());
        const rest = this.escapeAttr(normType.slice(arrowIdx + 1).trim());
        if (!rest) return prefix;
        return `${prefix} <span class="term-type-ellipsis">…</span><span class="term-type-rest">${rest}</span>`;
    },

    renderTermExprHTML(expr, { inGoal = false } = {}) {
        const raw = String(expr ?? '').trim();
        const safeExpr = this.escapeAttr(raw);
        if (raw === 'True') {
            return `<span class="prop-box truth-const truth-true">True</span>`;
        }
        if (raw === 'False') {
            return `<span class="prop-box truth-const truth-false">False</span>`;
        }
        if (inGoal) {
            return `<span class="prop-box">${safeExpr}</span>`;
        }
        return safeExpr;
    },

    splitFunctionType(typeStr) {
        const raw = String(typeStr ?? '').trim();
        let s = raw;
        while (s.startsWith('(') && s.endsWith(')')) {
            let depth = 0, wraps = true;
            for (let i = 0; i < s.length; i++) {
                if (s[i] === '(') depth++;
                else if (s[i] === ')') depth--;
                if (depth === 0 && i < s.length - 1) { wraps = false; break; }
            }
            if (wraps) s = s.slice(1, -1).trim();
            else break;
        }
        let depth = 0;
        for (let i = 0; i < s.length; i++) {
            if (s[i] === '(') depth++;
            else if (s[i] === ')') depth--;
            else if (depth === 0) {
                if (s[i] === '→') {
                    return {
                        domain: s.slice(0, i).trim(),
                        codomain: s.slice(i + 1).trim()
                    };
                }
                if (s.slice(i, i + 2) === '->') {
                    return {
                        domain: s.slice(0, i).trim(),
                        codomain: s.slice(i + 2).trim()
                    };
                }
            }
        }
        return null;
    },

    renderLambdaMappingHTML(lambdaMeta) {
        if (!lambdaMeta) return '';
        const safeParam = this.escapeAttr(lambdaMeta.paramName);
        const safeDom = this.escapeAttr(lambdaMeta.domainType);
        const safeBodyType = this.escapeAttr(lambdaMeta.bodyType);
        const bodyContentHTML = lambdaMeta.bodyLambda
            ? this.renderLambdaMappingHTML(lambdaMeta.bodyLambda)
            : this.renderTermExprHTML(lambdaMeta.bodyExpr);
        const bodyTruthCls = !lambdaMeta.bodyLambda && (lambdaMeta.bodyExpr === 'True' || lambdaMeta.bodyExpr === 'False')
            ? ' has-truth-pill'
            : '';

        return `
            <span class="lambda-map-flow">
                <span class="lambda-node-box" title="${safeParam} : ${safeDom}">
                    <span class="lambda-node-inner">
                        <span class="lambda-node-type">${safeDom}</span>
                        <span class="lambda-node-val">${safeParam}</span>
                    </span>
                </span>
                <span class="lambda-map-arrow" aria-hidden="true">↦</span>
                <span class="lambda-node-box lambda-output-box" title="${this.escapeAttr(lambdaMeta.bodyExpr)} : ${safeBodyType}">
                    <span class="lambda-node-inner">
                        <span class="lambda-node-type">${safeBodyType}</span>
                        <span class="lambda-node-val${bodyTruthCls}">${bodyContentHTML}</span>
                    </span>
                </span>
            </span>
        `;
    },

    createTermCardHTML(term, { onFloor = true } = {}) {
        const safeExpr = this.escapeAttr(term.expr);
        const safeType = this.escapeAttr(term.type);
        const slots = onFloor && Array.isArray(term.slots) ? term.slots : [];
        const hasOpenSlots = slots.length > 0;
        const hasLambda = Boolean(term.lambda);
        const fnParts = onFloor ? this.splitFunctionType(term.type) : null;
        const isReformulating = Boolean(onFloor && term.id && Model.state.armedSpell === 'reformulate');
        const canPeel = Boolean(isReformulating && fnParts);
        const canFold = Boolean(isReformulating && hasOpenSlots);
        const lastSlotIdx = slots.length - 1;
        const isTypeTerm = !hasOpenSlots && Model2.typesEqual(term.type, 'Type');
        const typeCls = isTypeTerm ? ' is-type-term' : '';
        const expandedCls = hasOpenSlots ? ' is-expanded-fn' : (hasLambda ? ' is-lambda-fn' : '');
        const placementCls = onFloor ? 'desktop-term pop-anim' : 'lexicon-term-card';
        const hasCoords = typeof term.x === 'number' && typeof term.y === 'number';
        const styleAttr = onFloor
            ? (hasCoords ? `style="left: ${term.x}px; top: ${term.y}px;"` : `style="visibility: hidden;"`)
            : '';
        const idAttr = onFloor && term.id ? `id="${term.id}" data-term-id="${term.id}"` : '';
        const dragHandler = onFloor
            ? 'Controller2.dragTerm(event)'
            : 'Controller2.dragLexiconTerm(event)';

        const typeBarPeelCls = canPeel ? ' reformulate-peel-target' : '';
        const typeBarClickAttr = canPeel
            ? `onclick="Controller2.handlePeelTypeBarClick(event, '${term.id}')"`
            : '';
        const typeBarTitle = canPeel
            ? `${safeType} — Click to peel argument (${this.escapeAttr(fnParts.domain)})`
            : safeType;

        if (hasOpenSlots) {
            const slotsHTML = slots.map((slot, idx) => {
                const safeSlotType = this.escapeAttr(slot.type);
                const isLastSlot = idx === lastSlotIdx;
                const slotFoldCls = canFold && isLastSlot ? ' reformulate-fold-target' : '';
                const slotClickAttr = canFold && isLastSlot
                    ? `onclick="Controller2.handleFoldSlotClick(event, '${term.id}', ${idx})"`
                    : '';
                const slotTitle = canFold
                    ? (isLastSlot
                        ? `Click to fold (? : ${safeSlotType}) back into the type signature`
                        : `Fold back (? : ${this.escapeAttr(slots[lastSlotIdx].type)}) first`)
                    : `Drop a term of type ${safeSlotType}`;
                return `
                    <div class="fn-arg-slot${slotFoldCls}"
                         data-slot-index="${idx}"
                         data-expected-type="${safeSlotType}"
                         title="${slotTitle}"
                         ${slotClickAttr}
                         ondragover="Controller2.allowFnArgDrop(event)"
                         ondragleave="Controller2.leaveFnArgDrop(event)"
                         ondrop="Controller2.dropOnFnArg(event, '${term.id}', ${idx})">
                        <div class="fn-arg-slot-inner">
                            <div class="fn-arg-slot-bar" title="${safeSlotType}">${safeSlotType}</div>
                            <div class="fn-arg-slot-well">?</div>
                        </div>
                    </div>
                `;
            }).join('');

            const singleSlotBodyCls = canFold && slots.length === 1 ? ' reformulate-body-fold-target' : '';
            const singleSlotBodyClick = canFold && slots.length === 1
                ? `onclick="Controller2.handleFoldSlotClick(event, '${term.id}', 0)"`
                : '';

            const slotSig = slots.map(s => `(? : ${s.type})`).join(' ');
            const fullTitle = `${term.expr} ${slotSig} : ${term.type}`;

            return `
                <div class="term-octagon-wrap ${placementCls}${typeCls}${expandedCls}"
                     ${idAttr}
                     data-sort="term"
                     data-expr="${safeExpr}"
                     data-type="${safeType}"
                     data-has-open-slots="1"
                     title="${this.escapeAttr(fullTitle)}"
                     ${styleAttr}
                     draggable="true"
                     ondragstart="${dragHandler}">
                    <div class="term-octagon-inner">
                        <div class="term-type-bar${typeBarPeelCls}"
                             title="${typeBarTitle}"
                             ${typeBarClickAttr}>${this.formatTypeBarHTML(term.type)}</div>
                        <div class="term-value-body${singleSlotBodyCls}" ${singleSlotBodyClick}>
                            <span class="fn-head-expr">${safeExpr}</span>
                            ${slotsHTML}
                        </div>
                    </div>
                </div>
            `;
        }

        const valueBodyHTML = hasLambda
            ? this.renderLambdaMappingHTML(term.lambda)
            : this.renderTermExprHTML(term.expr);
        const valueBodyCls = hasLambda
            ? ' has-lambda-flow'
            : ((term.expr === 'True' || term.expr === 'False') ? ' has-truth-pill' : '');

        return `
            <div class="term-octagon-wrap ${placementCls}${typeCls}${expandedCls}"
                 ${idAttr}
                 data-sort="term"
                 data-expr="${safeExpr}"
                 data-type="${safeType}"
                 title="${safeExpr} : ${safeType}"
                 ${styleAttr}
                 draggable="true"
                 ondragstart="${dragHandler}">
                <div class="term-octagon-inner">
                    <div class="term-type-bar${typeBarPeelCls}"
                         title="${typeBarTitle}"
                         ${typeBarClickAttr}>${this.formatTypeBarHTML(term.type)}</div>
                    <div class="term-value-body${valueBodyCls}">${valueBodyHTML}</div>
                </div>
            </div>
        `;
    },

    renderTypeGoalHTML(goalType) {
        const safeType = this.escapeAttr(goalType);
        const solved = Model2.state.satisfiedTerm;
        const solvedCls = solved ? ' solved' : '';
        const isCraftArmed = Model.state.armedSpell === 'incept' && !Model.isSpellDisabled('incept');
        const canCraftGoal = Boolean(isCraftArmed && !solved && this.splitFunctionType(goalType));
        const craftCls = canCraftGoal ? ' craft-target' : '';
        const hasLambda = Boolean(solved && solved.lambda);
        const hasTruthPill = solved && !hasLambda && (solved.expr === 'True' || solved.expr === 'False');
        const bodyHTML = solved
            ? (hasLambda
                ? this.renderLambdaMappingHTML(solved.lambda)
                : this.renderTermExprHTML(solved.expr, { inGoal: true }))
            : '';
        return `
            <span class="goal-display-header">GOAL</span>
            <div class="type-goal-slot${solvedCls}${craftCls}"
                 id="typeGoalSlot"
                 data-goal-type="${safeType}"
                 title="Goal: produce a term of type ${safeType}"
                 onclick="Controller2.handleTypeGoalClick(event)"
                 ondragover="Controller2.allowGoalDrop(event)"
                 ondragleave="Controller2.leaveGoalDrop(event)"
                 ondrop="Controller2.dropOnTypeGoal(event)">
                <div class="type-goal-inner">
                    <div class="term-type-bar type-goal-type-bar" title="${safeType}">${safeType}</div>
                    <div class="type-goal-prompt${hasTruthPill ? ' has-truth-pill' : ''}${hasLambda ? ' has-lambda-flow' : ''}">${bodyHTML}</div>
                </div>
            </div>
        `;
    },

    renderTermListHTML(terms) {
        return (terms || [])
            .map(t => this.createTermCardHTML(t, { onFloor: false }))
            .join('');
    },

    getAvailableBottomBound(desktopEl, fallbackH) {
        let maxBottom = Math.max(80, fallbackH - 26);
        const legendEl = document.getElementById('floorLegendStack');
        if (legendEl && desktopEl) {
            const deskRect = desktopEl.getBoundingClientRect();
            const lr = legendEl.getBoundingClientRect();
            if (deskRect.height > 0 && lr.height > 0 && lr.top > deskRect.top + 80) {
                maxBottom = Math.min(maxBottom, Math.floor(lr.top - deskRect.top - 8));
            }
        }
        return maxBottom;
    },

    measureTermSize(el) {
        const prevWidth = el.style.width;
        el.style.width = 'max-content';
        const w = el.offsetWidth || 88;
        const h = el.offsetHeight || 46;
        el.style.width = prevWidth;
        return { w, h };
    },

    findNearestTilePosition(desktopEl, w, h, { desiredX = null, desiredY = null, occupied = [], gap = 8 } = {}) {
        const deskW = desktopEl.clientWidth || 440;
        const deskH = desktopEl.clientHeight || 340;
        const padEdge = 6;
        const maxBottom = this.getAvailableBottomBound(desktopEl, deskH);
        const centers = typeof View?.getDesktopTileCenters === 'function'
            ? View.getDesktopTileCenters(desktopEl)
            : [];

        const collides = (x, y, g = gap) => occupied.some(p =>
            x < p.x + p.w + g &&
            x + w + g > p.x &&
            y < p.y + p.h + g &&
            y + h + g > p.y
        );
        const inBounds = (x, y) =>
            x >= padEdge && y >= padEdge && x + w <= deskW - padEdge && y + h <= maxBottom;

        let best = null;
        let bestDistSq = Infinity;
        const hasTarget = typeof desiredX === 'number' && typeof desiredY === 'number';
        const targetCx = hasTarget ? desiredX + w / 2 : null;
        const targetCy = hasTarget ? desiredY + h / 2 : null;

        for (const { cx, cy } of centers) {
            const x = Math.round(cx - w / 2);
            const y = Math.round(cy - h / 2);
            if (!inBounds(x, y) || collides(x, y, gap)) continue;
            if (!hasTarget) return { x, y };
            const dSq = (cx - targetCx) ** 2 + (cy - targetCy) ** 2;
            if (dSq < bestDistSq) {
                bestDistSq = dSq;
                best = { x, y };
            }
        }
        if (best) return best;

        // Fallback fine scan when tile grid is full
        const maxX = Math.max(padEdge, deskW - padEdge - w);
        const maxY = Math.max(padEdge, maxBottom - h);
        for (let y = padEdge; y <= maxY; y += 6) {
            for (let x = padEdge; x <= maxX; x += 6) {
                if (!collides(x, y, Math.min(gap, 4))) {
                    if (!hasTarget) return { x, y };
                    const dSq = (x - desiredX) ** 2 + (y - desiredY) ** 2;
                    if (dSq < bestDistSq) {
                        bestDistSq = dSq;
                        best = { x, y };
                    }
                }
            }
        }
        return best || {
            x: Math.max(padEdge, Math.min(maxX, Math.round(desiredX ?? padEdge))),
            y: Math.max(padEdge, Math.min(maxY, Math.round(desiredY ?? padEdge)))
        };
    },

    layoutWorkspaceTerms(desktopEl, priorityTermId = null, gap = 8) {
        if (!desktopEl) return;
        const terms = Model2.state.workspaceTerms || [];
        if (terms.length === 0) return;

        const deskW = desktopEl.clientWidth || 440;
        const deskH = desktopEl.clientHeight || 340;
        const padEdge = 6;
        const maxBottom = this.getAvailableBottomBound(desktopEl, deskH);

        const entries = terms.map((term, idx) => {
            const el = term.id ? document.getElementById(term.id) : null;
            const { w, h } = el
                ? this.measureTermSize(el)
                : { w: (term.slots?.length || 0) > 0 ? 195 : 96, h: 48 };
            return {
                term,
                el,
                idx,
                w,
                h,
                isPriority: term.id === priorityTermId,
                hasCoords: typeof term.x === 'number' && typeof term.y === 'number'
            };
        });

        // Anchor existing positioned terms first (with priorityTermId first so expanded cards claim their tile),
        // then assign unpositioned/new terms to the next available tile center in reading order.
        const ordered = [...entries].sort((a, b) => {
            if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
            if (a.hasCoords !== b.hasCoords) return a.hasCoords ? -1 : 1;
            return a.idx - b.idx;
        });

        const placed = [];
        const collides = (x, y, w, h, g = gap) => placed.some(p =>
            x < p.x + p.w + g &&
            x + w + g > p.x &&
            y < p.y + p.h + g &&
            y + h + g > p.y
        );
        const inBounds = (x, y, w, h) =>
            x >= padEdge && y >= padEdge && x + w <= deskW - padEdge && y + h <= maxBottom;

        for (const item of ordered) {
            let chosen = null;
            if (item.hasCoords) {
                const clampedX = Math.max(padEdge, Math.min(Math.max(padEdge, deskW - padEdge - item.w), Math.round(item.term.x)));
                const clampedY = Math.max(padEdge, Math.min(Math.max(padEdge, maxBottom - item.h), Math.round(item.term.y)));
                if (inBounds(clampedX, clampedY, item.w, item.h) && !collides(clampedX, clampedY, item.w, item.h, gap)) {
                    chosen = { x: clampedX, y: clampedY };
                } else {
                    chosen = this.findNearestTilePosition(desktopEl, item.w, item.h, {
                        desiredX: clampedX,
                        desiredY: clampedY,
                        occupied: placed,
                        gap
                    });
                }
            } else {
                chosen = this.findNearestTilePosition(desktopEl, item.w, item.h, {
                    occupied: placed,
                    gap
                });
            }

            item.term.x = chosen.x;
            item.term.y = chosen.y;
            placed.push({ x: chosen.x, y: chosen.y, w: item.w, h: item.h });
            if (item.el) {
                item.el.style.left = `${chosen.x}px`;
                item.el.style.top = `${chosen.y}px`;
                item.el.style.visibility = '';
            }
        }
    },

    renderDungeon2Layer(priorityTermId = null) {
        document.getElementById('gameContainer')?.classList.add('dungeon-2');
        const desktop = document.querySelector('#gameContainer .desktop-space')
            || document.getElementById('gameContainer');
        if (desktop) {
            desktop.querySelectorAll('.desktop-term').forEach(el => el.remove());
            desktop.querySelectorAll('.desktop-item').forEach(el => el.remove());
            const termsHTML = (Model2.state.workspaceTerms || [])
                .map(t => this.createTermCardHTML(t, { onFloor: true }))
                .join('');
            desktop.insertAdjacentHTML('beforeend', termsHTML);
            this.layoutWorkspaceTerms(desktop, priorityTermId);
        }

        if (Model2.state.goalType) {
            const goalDisplay = document.querySelector('#gameContainer .goal-display, #gameContainer .goal-box');
            if (goalDisplay) {
                goalDisplay.innerHTML = this.renderTypeGoalHTML(Model2.state.goalType);
                goalDisplay.classList.toggle('unlocked', Boolean(Model2.state.satisfiedTerm));
                const isCraftArmed = Model.state.armedSpell === 'incept' && !Model.isSpellDisabled('incept');
                goalDisplay.classList.toggle(
                    'craft-target',
                    Boolean(isCraftArmed && !Model2.state.satisfiedTerm && this.splitFunctionType(Model2.state.goalType))
                );
            }
        }

        // Remove any separate Definitions bar so everything lives cleanly under Lexicon + Types
        document.querySelectorAll('#floorDefinitionsLegend, .floor-defs-legend').forEach(el => el.remove());
        desktop?.querySelectorAll('#floorGrimoire, #floorGuide, #floorWand, .floor-grimoire, .floor-guide, .floor-wand')
            .forEach(el => el.remove());


        const legendStack = document.getElementById('floorLegendStack');
        if (legendStack) {
            let namesLegend = document.getElementById('floorNamesLegend');
            const lexiconTerms = Model2.state.lexiconTerms || [];
            if (lexiconTerms.length > 0) {
                if (!namesLegend) {
                    namesLegend = document.createElement('div');
                    namesLegend.id = 'floorNamesLegend';
                    namesLegend.className = 'floor-names-legend';
                    namesLegend.setAttribute('aria-label', 'Level lexicon');
                    legendStack.appendChild(namesLegend);
                }
                namesLegend.innerHTML = `
                    <span class="floor-names-label">LEXICON</span>
                    <div class="floor-names-list">${this.renderTermListHTML(lexiconTerms)}</div>
                `;
            }

            // Render dedicated Types row right below Lexicon
            let typesLegend = document.getElementById('floorTypesLegend');
            const typeTerms = Model2.state.typeTerms || [];
            if (typeTerms.length > 0) {
                if (!typesLegend) {
                    typesLegend = document.createElement('div');
                    typesLegend.id = 'floorTypesLegend';
                    typesLegend.className = 'floor-names-legend floor-types-legend';
                    typesLegend.setAttribute('aria-label', 'Available Types');
                    (namesLegend || legendStack).insertAdjacentElement(
                        namesLegend ? 'afterend' : 'beforeend',
                        typesLegend
                    );
                }
                typesLegend.innerHTML = `
                    <span class="floor-names-label">TYPES</span>
                    <div class="floor-names-list">${this.renderTermListHTML(typeTerms)}</div>
                `;
            } else {
                typesLegend?.remove();
            }
        }
    },

    renderDungeon2Bezel(container, outerTerms, goalLabel) {
        if (!container) return;
        container.querySelectorAll('.bezel-top-bar').forEach(el => el.remove());

        const topBar = document.createElement('div');
        topBar.className = 'bezel-top-bar d2-bezel-top-bar';

        const tray = document.createElement('div');
        tray.className = 'bezel-tray';
        tray.innerHTML = (outerTerms || []).map((term, idx) => {
            const safeExpr = this.escapeAttr(term.expr);
            const safeType = this.escapeAttr(term.type);
            const isTypeTerm = Model2.typesEqual(term.type, 'Type');
            return `
                <div class="term-octagon-wrap bezel-term-card${isTypeTerm ? ' is-type-term' : ''}"
                     draggable="true"
                     data-bezel-term-idx="${idx}"
                     data-sort="term"
                     data-expr="${safeExpr}"
                     data-type="${safeType}"
                     ondragstart="Controller2.dragBezelTerm(event, ${idx})"
                     onclick="Controller2.importBezelTerm(${idx})"
                     title="Drag or click to bring ${safeExpr} : ${safeType} into the hypothetical world">
                    <div class="term-octagon-inner">
                        <div class="term-type-bar">${this.formatTypeBarHTML(term.type)}</div>
                        <div class="term-value-body">${this.renderTermExprHTML(term.expr)}</div>
                    </div>
                </div>
            `;
        }).join('');

        const badge = document.createElement('div');
        badge.className = 'layer-breadcrumb pop-anim';
        badge.innerHTML = `🔮 HYPOTHETICAL WORLD: ? : ${this.escapeAttr(goalLabel)}`;

        const exitBtn = document.createElement('button');
        exitBtn.type = 'button';
        exitBtn.className = 'bezel-exit-btn';
        exitBtn.textContent = '← Back';
        exitBtn.title = 'Return to the previous layer';
        exitBtn.onclick = () => Controller2.exitFunctionInceptLayer(true);

        const rightControls = document.createElement('div');
        rightControls.className = 'bezel-right-controls';
        rightControls.appendChild(badge);
        rightControls.appendChild(exitBtn);

        topBar.appendChild(tray);
        topBar.appendChild(rightControls);
        container.appendChild(topBar);
    },

    renderDungeon2PotionAtomHTML(rawText, isConclusion = false) {
        const trimmed = String(rawText ?? '').trim();
        const colonIdx = trimmed.indexOf(':');
        const exprPart = colonIdx !== -1 ? trimmed.slice(0, colonIdx).trim() : trimmed;
        const typePart = colonIdx !== -1 ? trimmed.slice(colonIdx + 1).trim() : '';

        let termHTML;
        if (exprPart === 'True') {
            termHTML = `<span class="mini-box truth-const truth-true">True</span>`;
        } else if (exprPart === 'False') {
            termHTML = `<span class="mini-box truth-const truth-false">False</span>`;
        } else {
            const cls = isConclusion ? 'mini-box d2-potion-box is-conclusion' : 'mini-box d2-potion-box';
            termHTML = `<span class="${cls}">${this.escapeAttr(exprPart)}</span>`;
        }

        if (!typePart) return termHTML;
        return `<span class="d2-potion-term">${termHTML}<span class="d2-potion-colon">:</span><span class="d2-potion-type">${this.escapeAttr(typePart)}</span></span>`;
    },

    installWorkspaceHooks() {
        if (View._dungeon2WorkspaceInstalled) return;
        View._dungeon2WorkspaceInstalled = true;

        const origRenderMiniPattern = View.renderMiniPattern?.bind(View);
        if (origRenderMiniPattern) {
            View.renderMiniPattern = (pat, isConclusion = false, nested = false) => {
                if (Model2.isActive()) {
                    if (typeof pat === 'string') {
                        return this.renderDungeon2PotionAtomHTML(pat, isConclusion);
                    }
                    if (pat && (pat.kind === 'atom' || pat.kind === 'const')) {
                        return this.renderDungeon2PotionAtomHTML(pat.v ?? pat.val, isConclusion);
                    }
                }
                return origRenderMiniPattern(pat, isConclusion, nested);
            };
        }

        const origRenderWorkspace = View.renderWorkspace?.bind(View);
        if (origRenderWorkspace) {
            View.renderWorkspace = (levelId) => {
                origRenderWorkspace(levelId);
                const active = Model2.isActive();
                document.getElementById('gameContainer')?.classList.toggle('dungeon-2', active);
                if (active) {
                    this.renderDungeon2Layer();
                }
            };
        }

        const origRefreshLevelNamesLegend = View.refreshLevelNamesLegend?.bind(View);
        if (origRefreshLevelNamesLegend) {
            View.refreshLevelNamesLegend = () => {
                origRefreshLevelNamesLegend();
                if (Model2.isActive()) {
                    this.renderDungeon2Layer();
                }
            };
        }
    }
};