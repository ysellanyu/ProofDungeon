/**
 * Core View (Workspace) — Desktop Items, Layout Engine & Formula Rendering
 */
const View = {
    astRenderers: {},

    registerAstRenderer(kind, renderer) {
        this.astRenderers[kind] = { ...(this.astRenderers[kind] || {}), ...renderer };
    },

    renderWorkspace(levelId) {
        this.renderLevelHeader(levelId);
        const level = Model.getLevel(levelId);
        const container = document.getElementById('gameContainer');
        container.classList.remove(
            'subgoal-layer',
            'inner-sanctum',
            'membrane-crossing',
            'incept-diving',
            'incept-emerging-start',
            'incept-emerging-settle'
        );
        const isOpaqueLocked = Boolean(level?.opaqueRoom && !Model.state.isLevelTargetClarified);
        const isConstructedWorld = Boolean(Model.state.isLevelTargetReformulated);
        container.classList.toggle('opaque-room-locked', isOpaqueLocked);
        container.classList.toggle('constructed-world', isConstructedWorld);
        container.style.borderColor = '';
        container.style.boxShadow = '';

        const isAwakening = levelId === 'awakening';
        const floorBookHTML = (isAwakening && !Model.state.grimoireCollected)
        ? `<div class="floor-grimoire pop-anim" id="floorGrimoire" onclick="Controller.collectGrimoire({ animate: true })" title="Pick up the Grimoire">
                <span class="floor-grimoire-icon">📖</span>
            </div>`
        : '';

    const floorGuideHTML = (isAwakening && !Model.state.guideCollected)
        ? `<div class="floor-guide pop-anim" id="floorGuide" onclick="Controller.collectGuide({ animate: true })" title="Pick up the Field Guide">
                <span class="floor-grimoire-icon">📜</span>
            </div>`
        : '';

    const floorWandHTML = (isAwakening && Model.state.grimoireCollected && Model.state.guideCollected && !Model.state.spellsCollected)
        ? `<div class="floor-wand pop-anim" id="floorWand" onclick="Controller.collectWand()" title="Pick up the Wand">
                <span class="floor-grimoire-icon">🪄</span>
            </div>`
        : '';

        const assumptionsHTML = Model.state.workspaceItems
            .map(item => this.createDesktopItemHTML(item))
            .join('');

        const hasInitialCodexModal = Boolean(DATA.LEVEL_CODEX_UNLOCKS?.[levelId]?.length);
        const initialHints = hasInitialCodexModal
            ? []
            : Array.isArray(level.hints)
            ? level.hints
            : level.hintId
            ? [{ id: level.hintId }]
            : level.hint
            ? [level.hint]
            : [];
        const hintHTML = this.renderHintStackHTML(initialHints);
        const opaqueBannerHTML = isOpaqueLocked
            ? `<div class="opaque-room-banner">Opaque Room — Clarify the target potion to reveal the room</div>`
            : '';
        const constructedBannerHTML = isConstructedWorld
            ? `<div class="constructed-world-banner">Constructed world</div>`
            : '';

        container.innerHTML = `
            ${opaqueBannerHTML}
            ${constructedBannerHTML}
            <div class="inner-world" id="innerWorld">
                ${this.renderLevelNamesHTML(levelId, hintHTML)}
                <div class="desktop-space" id="assumptionsColumn"
                     ondragover="Controller.allowDesktopMove(event)"
                     ondragleave="Controller.leaveDesktopMembrane(event)"
                     ondrop="Controller.dropOnDesktop(event)">
                    ${floorBookHTML}
                    ${floorGuideHTML}
                    ${floorWandHTML}
                    ${assumptionsHTML}
                </div>
                <div class="column right" id="rightGoalColumn">
                    <div class="goal-display" id="goalDisplay" onclick="Controller.handleGoalClick()">
                        <span class="goal-display-header">GOAL</span>
                        ${this.renderGoalHTML(Model.state.currentGoal)}
                    </div>
                    <div class="doors-container" id="exitDoorsContainer">
                        <div class="door-frame" id="exitDoor">
                            <div class="door-panel">
                                <div class="door-lock">
                                    <div class="lock-shackle"></div>
                                    <div class="lock-body"></div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
        this.renderCodexSidebar();
        requestAnimationFrame(() => {
            this.applyAdaptivePropWrapping(container);
            this.packDesktopItems(document.getElementById('assumptionsColumn'), { gap: 0 });
            if (this.isEtchPickerActive()) {
                this.refreshEtchPickTargets();
            }
        });
    },

    createDesktopItemHTML(item) {
        const rawAst = Model.parseExpr(item.expr);
        const hasAnyClarification = Model.hasAnyClarification(rawAst);
        const isRootClarified = Boolean(rawAst.clarifiedFrom);
        const showRootOriginal = Boolean(isRootClarified && rawAst.clarifiedView === 'original');
        const ast = Model.buildDisplayedAst(rawAst);

        const subState = Model.state.armedSpell === 'substitute' ? Model.state.substituteState : null;
        const prevSuppressSub = this._suppressSubstituteHighlight;
        this._suppressSubstituteHighlight = Boolean(subState && subState.sourceItemId === item.id);
        try {
        const customCard = this.astRenderers[ast.kind]?.desktopCard;
        if (customCard) return customCard(item, ast);

        const x = item.x ?? 20;
        const y = item.y ?? 20;
        const clarifyCls = isRootClarified
            ? ` clarified${showRootOriginal ? ' showing-original' : ''}`
            : '';
        const animCls = hasAnyClarification ? '' : ' pop-anim';
        const rootToggleHTML = isRootClarified
            ? `<button type="button" class="clarify-toggle-btn" onclick="Controller.toggleItemSubClarify(event, '${item.id}', '')" title="${showRootOriginal ? 'Show clarified form' : 'Show original form'}">⇄</button>`
            : '';
        const toggleFn = (path) => `Controller.toggleItemSubClarify(event, '${item.id}', '${path}')`;

        if (ast.kind === 'implication') {
            return this.createImplicationHTML(
                item.id,
                ast.left,
                ast.right,
                Boolean(item.inert),
                x,
                y,
                Boolean(item.derived),
                clarifyCls,
                rootToggleHTML,
                animCls,
                toggleFn
            );
        }
        if (ast.kind === 'conjunction') {
            return this.createConjunctionHTML(
                item.id,
                ast.left,
                ast.right,
                x,
                y,
                Boolean(item.derived),
                clarifyCls,
                rootToggleHTML,
                animCls,
                toggleFn
            );
        }
        if (ast.kind === 'disjunction') {
            return this.createDisjunctionHTML(
                item.id,
                ast.left,
                ast.right,
                x,
                y,
                Boolean(item.derived),
                clarifyCls,
                rootToggleHTML,
                animCls,
                toggleFn
            );
        }
        const label = Model.formatExpr(ast);
        const derivedCls = item.derived ? ' derived' : '';
        const genericCls = item.generic ? ' generic-hyp' : '';
        const truthCls = this.getTruthConstClass(label);
        const isSelectedSubSource = Boolean(subState && subState.sourceItemId === item.id && Model.getSubstituteRule(ast));
        const subDir = this.getActiveSubstituteDir();
        const displayLabel = isSelectedSubSource
            ? this.renderSubstituteSourceFormula(ast, subState, toggleFn, hasAnyClarification)
            : (this.getActiveClarifyDef() || hasAnyClarification || this.isEtchPickerActive() || (subDir && Model.collectRewriteOccurrences(ast, subDir).length > 0))
            ? this.renderSubExprWithClarify(ast, '', 0, toggleFn)
            : (truthCls ? label : this.renderFormulaHTML(ast));
        return `
            <div class="prop-box desktop-item${derivedCls}${genericCls}${truthCls}${clarifyCls}${animCls}"
                 style="left: ${x}px; top: ${y}px;"
                 draggable="true"
                 ondragstart="Controller.drag(event)"
                 onclick="Controller.handlePropClick(event)"
                 id="${item.id}"
                 data-item-id="${item.id}"
                 data-value="${label}"
                 data-kind="atom">
                ${displayLabel}
                ${rootToggleHTML}
            </div>
        `;
        } finally {
            this._suppressSubstituteHighlight = prevSuppressSub;
        }
    },

    renderWorkspaceItems(desktopEl, items, { preservePositions = false } = {}) {
        if (!desktopEl) return;
        desktopEl.querySelectorAll('.desktop-item').forEach(el => el.remove());
        const html = (items || []).map(item => this.createDesktopItemHTML(item)).join('');
        desktopEl.insertAdjacentHTML('beforeend', html);
        if (preservePositions) {
            desktopEl.querySelectorAll('.desktop-item.pop-anim').forEach(el => el.classList.remove('pop-anim'));
            return;
        }
        this.applyAdaptivePropWrapping(desktopEl);

        // If blocks currently overlap (e.g. after expansion/clarification), relax centering & compact if needed
        const els = [...desktopEl.querySelectorAll('.desktop-item')];
        const boxes = els.map(el => ({
            x: parseFloat(el.style.left) || el.offsetLeft || 0,
            y: parseFloat(el.style.top) || el.offsetTop || 0,
            w: el.offsetWidth || 84,
            h: el.offsetHeight || 42
        }));
        const hasOverlap = boxes.some((a, i) =>
            boxes.some((b, j) => i < j &&
                a.x < b.x + b.w + 2 &&
                a.x + a.w + 2 > b.x &&
                a.y < b.y + b.h + 2 &&
                a.y + a.h + 2 > b.y
            )
        );
        if (hasOverlap) {
            this.packDesktopItems(desktopEl, { gap: 6 });
        }
    },

    getTruthConstClass(val) {
        const s = typeof val === 'string' ? val.trim() : Model.formatExpr(val);
        if (s === 'True') return ' truth-const truth-true';
        if (s === 'False') return ' truth-const truth-false';
        return '';
    },

    highlightTruthTokens(html) {
        return String(html).replace(/\b(True|False)\b/g, (match) => {
            const cls = match === 'True' ? 'truth-const truth-true' : 'truth-const truth-false';
            return `<span class="truth-token ${cls}">${match}</span>`;
        });
    },

    renderFormulaHTML(exprOrAst, { nested = false, highlightTruth = true } = {}) {
        const ast = typeof exprOrAst === 'string' ? Model.parseExpr(exprOrAst) : exprOrAst;
        if (!ast) return '';

        const customFormula = this.astRenderers[ast.kind]?.formula;
        if (customFormula) return customFormula(ast, { nested, highlightTruth });

        if (ast.kind === 'const') {
            if (!highlightTruth) return ast.val;
            const cls = ast.val === 'True' ? 'truth-const truth-true' : 'truth-const truth-false';
            return `<span class="truth-token ${cls}">${ast.val}</span>`;
        }
        if (ast.kind === 'atom') {
            return ast.name;
        }
        if (ast.kind === 'negation') {
            const inner = this.renderFormulaHTML(ast.operand, { nested: true, highlightTruth });
            const content = `¬${inner}`;
            return nested ? `<span class="formula-subpill">${content}</span>` : content;
        }

        const opMap = {
            implication: { sym: '→', color: '#8c7ae6' },
            conjunction: { sym: '∧', color: '#00b894' },
            disjunction: { sym: '∨', color: '#fdcb6e' },
            biimplication: { sym: '⇔', color: '#74b9ff' }
        };
        const { sym, color } = opMap[ast.kind] || { sym: '?', color: '#dfe6e9' };
        const leftHTML = this.renderFormulaHTML(ast.left, { nested: true, highlightTruth });
        const rightHTML = this.renderFormulaHTML(ast.right, { nested: true, highlightTruth });
        const innerHTML = `${leftHTML}<span style="color:${color}">${sym}</span>${rightHTML}`;

        return nested
            ? `<span class="formula-subpill">${innerHTML}</span>`
            : innerHTML;
    },

    createImplicationHTML(id, left, right, isInert = false, leftPx = 20, topPx = 20, isDerived = false, extraCls = '', extraTailHTML = '', animCls = ' pop-anim', toggleFn = null) {
        const leftStr = typeof left === 'string' ? left : Model.formatExpr(left);
        const rightStr = typeof right === 'string' ? right : Model.formatExpr(right);
        const leftTruthCls = this.getTruthConstClass(leftStr);
        const rightTruthCls = this.getTruthConstClass(rightStr);
        const hasClarify = Boolean(this.getActiveClarifyDef() || Model.hasAnyClarification(left) || Model.hasAnyClarification(right) || this.isEtchPickerActive() || this.getActiveSubstituteDir());
        const leftMeta = this.getSubBoxClarifyMeta(left, 'left', toggleFn);
        const rightMeta = this.getSubBoxClarifyMeta(right, 'right', toggleFn);
        const leftDisplay = hasClarify
            ? this.renderSubExprWithClarify(left, 'left', 1, toggleFn, true)
            : (leftTruthCls ? leftStr : this.renderFormulaHTML(left, { nested: true }));
        const rightDisplay = hasClarify
            ? this.renderSubExprWithClarify(right, 'right', 1, toggleFn, true)
            : (rightTruthCls ? rightStr : this.renderFormulaHTML(right, { nested: true }));
        const leftSlotHTML = isInert
            ? `<div class="sub-box sub-box-plain inert${leftTruthCls}${leftMeta.cls}"
                    ondragover="Controller.allowInertHover(event)"
                    ondrop="Controller.rejectInertDrop(event, '${id}')">${leftDisplay}${leftMeta.btn}</div>`
            : `<div class="sub-box${leftTruthCls}${leftMeta.cls}" 
                    data-expects="${leftStr}" 
                    data-yields="${rightStr}"
                    data-parent="${id}"
                    ondragover="Controller.allowDrop(event)" 
                    ondragleave="Controller.leaveContainer(event)" 
                    ondrop="Controller.dropOnSlot(event)">${leftDisplay}${leftMeta.btn}</div>`;

        const rightSlotHTML = isInert
            ? `<div class="sub-box sub-box-plain inert${rightTruthCls}${rightMeta.cls}" id="${id}-out">${rightDisplay}${rightMeta.btn}</div>`
            : `<div class="sub-box sub-box-plain${rightTruthCls}${rightMeta.cls}" id="${id}-out">${rightDisplay}${rightMeta.btn}</div>`;

        const derivedCls = isDerived && !isInert ? ' derived' : '';
        const containerClass = isInert
            ? `nested-container inert-container desktop-item${extraCls}${animCls}`
            : `nested-container desktop-item${derivedCls}${extraCls}${animCls}`;

        const inertEvents = isInert
            ? `ondragover="Controller.allowInertHover(event)" ondrop="Controller.rejectInertDrop(event, '${id}')"`
            : '';

        return `
            <div class="${containerClass}"
                 style="left: ${leftPx}px; top: ${topPx}px;"
                 draggable="true"
                 ondragstart="Controller.dragCompound(event)"
                 onclick="Controller.handlePropClick(event)"
                 ${inertEvents}
                 id="${id}"
                 data-item-id="${id}"
                 data-kind="implication"
                 data-left="${leftStr}"
                 data-right="${rightStr}">
                ${leftSlotHTML}
                <span class="arrow-symbol">→</span>
                ${rightSlotHTML}
                ${extraTailHTML}
            </div>
        `;
    },

    createConjunctionHTML(id, left, right, leftPx = 20, topPx = 20, isDerived = false, extraCls = '', extraTailHTML = '', animCls = ' pop-anim', toggleFn = null) {
        const leftStr = typeof left === 'string' ? left : Model.formatExpr(left);
        const rightStr = typeof right === 'string' ? right : Model.formatExpr(right);
        const derivedCls = isDerived ? ' derived' : '';
        const leftTruthCls = this.getTruthConstClass(leftStr);
        const rightTruthCls = this.getTruthConstClass(rightStr);
        const hasClarify = Boolean(this.getActiveClarifyDef() || Model.hasAnyClarification(left) || Model.hasAnyClarification(right) || this.isEtchPickerActive() || this.getActiveSubstituteDir());
        const leftMeta = this.getSubBoxClarifyMeta(left, 'left', toggleFn);
        const rightMeta = this.getSubBoxClarifyMeta(right, 'right', toggleFn);
        const leftDisplay = hasClarify
            ? this.renderSubExprWithClarify(left, 'left', 1, toggleFn, true)
            : (leftTruthCls ? leftStr : this.renderFormulaHTML(left, { nested: true }));
        const rightDisplay = hasClarify
            ? this.renderSubExprWithClarify(right, 'right', 1, toggleFn, true)
            : (rightTruthCls ? rightStr : this.renderFormulaHTML(right, { nested: true }));
        return `
            <div class="nested-container desktop-item${derivedCls}${extraCls}${animCls}"
                 style="left: ${leftPx}px; top: ${topPx}px;"
                 draggable="true"
                 ondragstart="Controller.dragCompound(event)"
                 onclick="Controller.handlePropClick(event)"
                 id="${id}"
                 data-item-id="${id}"
                 data-kind="conjunction"
                 data-left="${leftStr}"
                 data-right="${rightStr}">
                <div class="sub-box sub-box-plain inert${leftTruthCls}${leftMeta.cls}" onclick="Controller.handleConjunctionSideClick(event, '${leftStr}', '${id}')">${leftDisplay}${leftMeta.btn}</div>
                <span class="arrow-symbol" style="color: #00b894;">∧</span>
                <div class="sub-box sub-box-plain inert${rightTruthCls}${rightMeta.cls}" onclick="Controller.handleConjunctionSideClick(event, '${rightStr}', '${id}')">${rightDisplay}${rightMeta.btn}</div>
                ${extraTailHTML}
            </div>
        `;
    },

    createDisjunctionHTML(id, left, right, leftPx = 20, topPx = 20, isDerived = false, extraCls = '', extraTailHTML = '', animCls = ' pop-anim', toggleFn = null) {
        const leftStr = typeof left === 'string' ? left : Model.formatExpr(left);
        const rightStr = typeof right === 'string' ? right : Model.formatExpr(right);
        const derivedCls = isDerived ? ' derived' : '';
        const leftTruthCls = this.getTruthConstClass(leftStr);
        const rightTruthCls = this.getTruthConstClass(rightStr);
        const hasClarify = Boolean(this.getActiveClarifyDef() || Model.hasAnyClarification(left) || Model.hasAnyClarification(right) || this.isEtchPickerActive() || this.getActiveSubstituteDir());
        const leftMeta = this.getSubBoxClarifyMeta(left, 'left', toggleFn);
        const rightMeta = this.getSubBoxClarifyMeta(right, 'right', toggleFn);
        const leftDisplay = hasClarify
            ? this.renderSubExprWithClarify(left, 'left', 1, toggleFn, true)
            : (leftTruthCls ? leftStr : this.renderFormulaHTML(left, { nested: true }));
        const rightDisplay = hasClarify
            ? this.renderSubExprWithClarify(right, 'right', 1, toggleFn, true)
            : (rightTruthCls ? rightStr : this.renderFormulaHTML(right, { nested: true }));
        return `
            <div class="nested-container desktop-item${derivedCls}${extraCls}${animCls}"
                 style="left: ${leftPx}px; top: ${topPx}px;"
                 draggable="true"
                 ondragstart="Controller.dragCompound(event)"
                 onclick="Controller.handleDisjunctionClick(event, '${leftStr}', '${rightStr}', '${id}')"
                 id="${id}"
                 data-item-id="${id}"
                 data-kind="disjunction"
                 data-left="${leftStr}"
                 data-right="${rightStr}">
                <div class="sub-box sub-box-plain inert${leftTruthCls}${leftMeta.cls}">${leftDisplay}${leftMeta.btn}</div>
                <span class="arrow-symbol" style="color: #fdcb6e;">∨</span>
                <div class="sub-box sub-box-plain inert${rightTruthCls}${rightMeta.cls}">${rightDisplay}${rightMeta.btn}</div>
                ${extraTailHTML}
            </div>
        `;
    },

    /**
     * Returns the background square tile metrics (tileSize and origin offset)
     * in desktopEl's local coordinate space so blocks can align to tile centers.
     */

    getDesktopTileGrid(desktopEl) {
        const innerWorld = desktopEl?.closest('.inner-world');
        let tileSize = 48;
        let originX = 0;
        let originY = 0;

        if (innerWorld) {
            const bgSize = getComputedStyle(innerWorld).backgroundSize || '';
            const firstLayer = bgSize.split(',')[0].trim();
            const parsed = parseFloat(firstLayer);
            if (!Number.isNaN(parsed) && parsed > 0) {
                tileSize = parsed;
            }

            // Measure unscaled layout offsets from innerWorld padding-box to desktopEl
            // (avoids CSS transform scale distortion during incept dive/emerge animations)
            let offX = 0;
            let offY = 0;
            let curr = desktopEl;
            while (curr && curr !== innerWorld) {
                offX += curr.offsetLeft;
                offY += curr.offsetTop;
                const parent = curr.offsetParent;
                if (!parent) break;
                if (parent !== innerWorld) {
                    offX += parent.clientLeft || 0;
                    offY += parent.clientTop || 0;
                }
                curr = parent;
            }
            originX = -offX;
            originY = -offY;
        }

        return { tileSize, originX, originY };
    },

    /**
     * Enumerates candidate square-tile centers inside desktopEl in reading order (top-to-bottom, left-to-right).
     */

    getDesktopTileCenters(desktopEl) {
        const { tileSize, originX, originY } = this.getDesktopTileGrid(desktopEl);
        const deskW = desktopEl.clientWidth || 440;
        const deskH = desktopEl.clientHeight || 340;
        const centers = [];

        const firstCol = Math.ceil((0 - originX - tileSize / 2) / tileSize);
        const lastCol = Math.floor((deskW - originX - tileSize / 2) / tileSize);
        const firstRow = Math.ceil((0 - originY - tileSize / 2) / tileSize);
        const lastRow = Math.floor((deskH - originY - tileSize / 2) / tileSize);

        for (let r = firstRow; r <= lastRow; r++) {
            const cy = originY + (r + 0.5) * tileSize;
            for (let c = firstCol; c <= lastCol; c++) {
                const cx = originX + (c + 0.5) * tileSize;
                centers.push({ cx, cy, col: c, row: r });
            }
        }
        return centers;
    },

    /**
     * Measures the natural width and height of a desktop block at the current crowd tier.
     */

    measureDesktopItemSize(el) {
        const prevWidth = el.style.width;
        if (!el.classList.contains('stacked-vertical')) {
            el.style.width = 'max-content';
        }
        const w = el.offsetWidth || 84;
        const h = el.offsetHeight || 42;
        el.style.width = prevWidth;
        return { w, h };
    },

    /**
     * Attempts to place all elements cleanly without overlap:
     * - When `centered` is true, aligns blocks to background tile centers.
     * - When `centered` is false (relaxed centering), packs blocks densely across the
     *   full desktop area using shelf + fine-grid search to maximize space efficiency.
     * Returns `{ positions, allFit }` where `allFit` is true iff every block fits
     * within bounds with zero overlaps.
     */

    tryLayoutDesktopItems(desktopEl, els, { centered = true, gap = 6 } = {}) {
        const deskW = desktopEl.clientWidth || 440;
        const deskH = desktopEl.clientHeight || 340;
        const padEdge = centered ? 6 : 4;
        const maxBottom = Math.max(80, deskH - (centered ? 26 : 18));
        const centers = centered ? this.getDesktopTileCenters(desktopEl) : [];

        const placed = [];
        const positions = new Map();
        let allFit = true;

        const collides = (x, y, w, h, g = gap) => placed.some(p =>
            x < p.x + p.w + g &&
            x + w + g > p.x &&
            y < p.y + p.h + g &&
            y + h + g > p.y
        );

        const inBounds = (x, y, w, h) =>
            x >= padEdge && y >= padEdge && x + w <= deskW - padEdge && y + h <= maxBottom;

        // In relaxed mode, order items by height descending (then width descending) so shelf packing is tight
        const orderedEls = centered
            ? els
            : [...els].sort((a, b) => {
                const sa = this.measureDesktopItemSize(a);
                const sb = this.measureDesktopItemSize(b);
                return (sb.h - sa.h) || (sb.w - sa.w);
            });

        for (const el of orderedEls) {
            const { w, h } = this.measureDesktopItemSize(el);
            let chosen = null;

            if (centered) {
                for (const { cx, cy } of centers) {
                    const x = Math.round(cx - w / 2);
                    const y = Math.round(cy - h / 2);
                    if (inBounds(x, y, w, h) && !collides(x, y, w, h, gap)) {
                        chosen = { x, y };
                        break;
                    }
                }
                if (!chosen) {
                    allFit = false;
                    break;
                }
            } else {
                // Relaxed centering: fine grid scan (top-to-bottom, left-to-right) with tight gap
                const step = 6;
                const maxX = deskW - padEdge - w;
                const maxY = maxBottom - h;
                outer: for (let y = padEdge; y <= maxY; y += step) {
                    for (let x = padEdge; x <= maxX; x += step) {
                        if (!collides(x, y, w, h, gap)) {
                            chosen = { x, y };
                            break outer;
                        }
                    }
                }
                // Try exact flush edges (gap = 2) if standard gap didn't fit
                if (!chosen) {
                    outerFlush: for (let y = padEdge; y <= maxY; y += 4) {
                        for (let x = padEdge; x <= maxX; x += 4) {
                            if (!collides(x, y, w, h, 2)) {
                                chosen = { x, y };
                                break outerFlush;
                            }
                        }
                    }
                }
                if (!chosen) {
                    allFit = false;
                    // Fallback clamped coordinate if even this tier overflows
                    chosen = {
                        x: Math.max(padEdge, Math.min(Math.max(padEdge, maxX), padEdge)),
                        y: Math.max(padEdge, Math.min(Math.max(padEdge, maxY), padEdge))
                    };
                }
            }

            positions.set(el.id, chosen);
            placed.push({ x: chosen.x, y: chosen.y, w, h });
        }

        return { positions, allFit };
    },

    /**
     * Places each .desktop-item block cleanly without overlap:
     * 1. First tries tile-centered placement at full size.
     * 2. If crowded and blocks would overlap, relaxes the centering requirement so blocks
     *    pack efficiently across the room.
     * 3. If still overcrowded, progressively compacts/scales down blocks (tiers 1..4) until
     *    all blocks fit without overlapping.
     */

    packDesktopItems(desktopEl, { gap = 8 } = {}) {
        if (!desktopEl) return;
        const els = [...desktopEl.querySelectorAll('.desktop-item')];
        if (els.length === 0) {
            delete desktopEl.dataset.crowdTier;
            return;
        }

        const branchIdx = desktopEl.dataset?.branch !== undefined ? Number(desktopEl.dataset.branch) : null;
        const stateList = Model.getActiveItems(branchIdx);

        // Start at normal scale (tier 0)
        delete desktopEl.dataset.crowdTier;
        this.applyAdaptivePropWrapping(desktopEl);

        // Step 1: Try tile-centered layout at normal scale
        let layout = this.tryLayoutDesktopItems(desktopEl, els, { centered: true, gap });

        // Step 2: Relax centering requirement to fill space efficiently at normal scale
        if (!layout.allFit) {
            layout = this.tryLayoutDesktopItems(desktopEl, els, { centered: false, gap: 5 });
        }

        // Step 3: Progressively scale down / compact blocks until there is zero overlap
        if (!layout.allFit) {
            for (let tier = 1; tier <= 4; tier++) {
                desktopEl.dataset.crowdTier = String(tier);
                this.applyAdaptivePropWrapping(desktopEl);
                layout = this.tryLayoutDesktopItems(desktopEl, els, { centered: false, gap: Math.max(3, 6 - tier) });
                if (layout.allFit) break;
            }
        }

        els.forEach(el => {
            const chosen = layout.positions.get(el.id);
            if (!chosen) return;
            el.style.left = `${chosen.x}px`;
            el.style.top = `${chosen.y}px`;
            const itemObj = stateList.find(it => it.id === el.id);
            if (itemObj) {
                itemObj.x = chosen.x;
                itemObj.y = chosen.y;
            }
        });
    },

    /**
     * Finds the nearest non-overlapping (x, y) position on desktopEl for a block
     * of size (width, height), excluding excludeId so blocks never stack on top of each other.
     */

    findNonOverlappingPosition(desktopEl, desiredX, desiredY, width, height, excludeId = null, gap = 15) {
        if (!desktopEl) return { x: Math.max(12, desiredX), y: Math.max(12, desiredY) };

        const minX = 12;
        const minY = 12;
        const maxX = Math.max(minX, (desktopEl.clientWidth || 440) - width - 12);
        const maxY = Math.max(minY, (desktopEl.clientHeight || 340) - height - 34);

        const clampX = (v) => Math.round(Math.max(minX, Math.min(maxX, v)));
        const clampY = (v) => Math.round(Math.max(minY, Math.min(maxY, v)));

        const obstacles = [...desktopEl.querySelectorAll('.desktop-item')]
            .filter(el => !excludeId || el.id !== excludeId)
            .map(el => ({
                x: parseFloat(el.style.left) || el.offsetLeft || 0,
                y: parseFloat(el.style.top) || el.offsetTop || 0,
                w: el.offsetWidth || 84,
                h: el.offsetHeight || 42
            }));

        const collides = (cx, cy) => obstacles.some(o =>
            cx < o.x + o.w + gap &&
            cx + width + gap > o.x &&
            cy < o.y + o.h + gap &&
            cy + height + gap > o.y
        );

        const startX = clampX(desiredX);
        const startY = clampY(desiredY);
        if (!collides(startX, startY)) return { x: startX, y: startY };

        let best = null;
        let bestDistSq = Infinity;
        const step = 12;
        const maxRadius = Math.max(desktopEl.clientWidth || 460, desktopEl.clientHeight || 360);

        for (let r = step; r <= maxRadius; r += step) {
            for (let dx = -r; dx <= r; dx += step) {
                const candidates = [
                    [startX + dx, startY - r],
                    [startX + dx, startY + r]
                ];
                for (const [rx, ry] of candidates) {
                    const cx = clampX(rx);
                    const cy = clampY(ry);
                    if (!collides(cx, cy)) {
                        const dSq = (cx - startX) ** 2 + (cy - startY) ** 2;
                        if (dSq < bestDistSq) {
                            bestDistSq = dSq;
                            best = { x: cx, y: cy };
                        }
                    }
                }
            }
            for (let dy = -r + step; dy <= r - step; dy += step) {
                const candidates = [
                    [startX - r, startY + dy],
                    [startX + r, startY + dy]
                ];
                for (const [rx, ry] of candidates) {
                    const cx = clampX(rx);
                    const cy = clampY(ry);
                    if (!collides(cx, cy)) {
                        const dSq = (cx - startX) ** 2 + (cy - startY) ** 2;
                        if (dSq < bestDistSq) {
                            bestDistSq = dSq;
                            best = { x: cx, y: cy };
                        }
                    }
                }
            }
            if (best) return best;
        }
        return { x: startX, y: startY };
    },

    /**
     * Places a newly spawned .desktop-item element without overlapping any existing block:
     * 1. Tries background square-tile centers first (if not already in relaxed/compacted crowd mode).
     * 2. If crowded, relaxes centering and scans the full desktop area with tight spacing.
     * 3. If still unable to fit without overlap, progressively compacts/scales down all blocks
     *    and repacks the room so nothing overlaps.
     */

    placeItemWithoutOverlap(desktopEl, el, itemObj = null, gap = 8) {
        if (!desktopEl || !el) return;
        this.applyAdaptivePropWrapping(desktopEl);
        const deskW = desktopEl.clientWidth || 440;
        const deskH = desktopEl.clientHeight || 340;
        const currentTier = Number(desktopEl.dataset.crowdTier || 0);
        const { w, h } = this.measureDesktopItemSize(el);

        const getObstacles = () => [...desktopEl.querySelectorAll('.desktop-item')]
            .filter(other => other !== el && other.id !== el.id)
            .map(other => ({
                x: parseFloat(other.style.left) || other.offsetLeft || 0,
                y: parseFloat(other.style.top) || other.offsetTop || 0,
                w: other.offsetWidth || 84,
                h: other.offsetHeight || 42
            }));

        const obstacles = getObstacles();
        const collides = (cx, cy, g = gap) => obstacles.some(o =>
            cx < o.x + o.w + g &&
            cx + w + g > o.x &&
            cy < o.y + o.h + g &&
            cy + h + g > o.y
        );

        let chosen = null;

        // 1. Try tile-centered slots first when room isn't already compacted
        if (currentTier === 0) {
            const padEdge = 6;
            const maxBottom = Math.max(80, deskH - 26);
            const centers = this.getDesktopTileCenters(desktopEl);
            for (const { cx, cy } of centers) {
                const x = Math.round(cx - w / 2);
                const y = Math.round(cy - h / 2);
                if (x < padEdge || y < padEdge || x + w > deskW - padEdge || y + h > maxBottom) {
                    continue;
                }
                if (!collides(x, y, gap)) {
                    chosen = { x, y };
                    break;
                }
            }
        }

        // 2. Relax centering requirement: scan full desktop space with tight gap
        if (!chosen) {
            const padEdge = 4;
            const maxX = deskW - padEdge - w;
            const maxY = Math.max(80, deskH - 18) - h;
            const tightGap = currentTier > 0 ? Math.max(3, 6 - currentTier) : 4;
            outer: for (let y = padEdge; y <= maxY; y += 6) {
                for (let x = padEdge; x <= maxX; x += 6) {
                    if (!collides(x, y, tightGap)) {
                        chosen = { x, y };
                        break outer;
                    }
                }
            }
        }

        // 3. Still too crowded to place without overlap: repack & scale down room progressively
        if (!chosen) {
            this.packDesktopItems(desktopEl, { gap: 5 });
            return;
        }

        el.style.left = `${chosen.x}px`;
        el.style.top = `${chosen.y}px`;
        if (itemObj) {
            itemObj.x = chosen.x;
            itemObj.y = chosen.y;
        }
    },

    applyAdaptivePropWrapping(rootEl = document) {
        const scope = rootEl && rootEl.querySelectorAll ? rootEl : document;

        // 1. Desktop compound propositions (.nested-container)
        const propContainers = scope.matches?.('.nested-container')
            ? [scope]
            : [...scope.querySelectorAll('.nested-container')];
        propContainers.forEach(el => {
            if (el.classList.contains('bezel-assumption')) return;
            el.classList.remove('stacked-vertical');
            const host = el.closest('.desktop-space') || el.parentElement;
            const hostW = host && host.clientWidth > 0 ? host.clientWidth : 440;
            const maxW = host?.classList?.contains('split-preview-desktop')
                ? Math.min(240, Math.max(140, Math.floor(hostW * 0.48)))
                : Math.min(360, Math.max(160, hostW - 24));
            if (el.offsetWidth > maxW + 1 || el.scrollWidth > maxW + 1) {
                el.classList.add('stacked-vertical');
            }
            if (host?.classList?.contains('desktop-space') && el.classList.contains('desktop-item')) {
                const curLeft = parseFloat(el.style.left) || el.offsetLeft || 0;
                const maxRight = Math.max(160, hostW - 8);
                if (curLeft + el.offsetWidth > maxRight) {
                    const clampedX = Math.max(6, Math.round(maxRight - el.offsetWidth));
                    el.style.left = `${clampedX}px`;
                    const itemObj = Model.findItemById?.(el.id);
                    if (itemObj) itemObj.x = clampedX;
                }
            }
        });

        // 2. Goal & door compound formulas (.goal-implication, .goal-disjunction, .goal-binary)
        const goalNodes = scope.matches?.('.goal-implication, .goal-disjunction, .goal-binary')
            ? [scope]
            : [...scope.querySelectorAll('.goal-implication, .goal-disjunction, .goal-binary')];
        goalNodes.forEach(el => {
            el.classList.remove('stacked-vertical');
            const host = el.closest('.goal-display, .subgoal-chip') || el.parentElement;
            if (!host) return;
            const style = getComputedStyle(host);
            const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
            const availW = host.clientWidth - padX;
            const isMainLintel = host.classList.contains('goal-display')
                && !host.classList.contains('mini-door-lintel')
                && !host.classList.contains('split-center-goal');
            const limitW = isMainLintel ? Math.min(availW, 152) : availW;
            const boxW = Math.max(el.offsetWidth, el.scrollWidth);
            if (limitW > 0 && boxW > limitW - 1) {
                el.classList.add('stacked-vertical');
            }
        });
    },

    wrapPotionCompoundPills(rootEl = document) {
        const scope = rootEl && rootEl.querySelectorAll ? rootEl : document;
        const cards = scope.matches?.('.potion-card, .potion-reward-preview, .deployed-potion')
            ? [scope]
            : [...scope.querySelectorAll('.potion-card, .potion-reward-preview, .deployed-potion')];

        cards.forEach(card => {
            // Skip cards inside display:none containers (e.g. inactive sidebar tab);
            // the attribute observer re-runs wrapping as soon as the container becomes visible.
            if (!card.offsetParent && getComputedStyle(card).position !== 'fixed') return;

            const containers = [...card.querySelectorAll('.mini-container, .mini-subpill')];
            if (!containers.length) return;

            containers.forEach(el => el.classList.remove('stacked-vertical'));

            // Sort outermost-first so splitting a parent updates layout before measuring children
            const depthOf = (el) => {
                let d = 0, p = el.parentElement;
                while (p && p !== card) {
                    if (p.classList?.contains('mini-container') || p.classList?.contains('mini-subpill')) d++;
                    p = p.parentElement;
                }
                return d;
            };
            containers.sort((a, b) => depthOf(a) - depthOf(b));

            const style = getComputedStyle(card);
            const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
            const host = card.parentElement;
            const hostStyle = host ? getComputedStyle(host) : null;
            const hostPadX = hostStyle
                ? (parseFloat(hostStyle.paddingLeft) || 0) + (parseFloat(hostStyle.paddingRight) || 0)
                : 0;
            const hostInnerW = host && host.clientWidth > 0 ? host.clientWidth - hostPadX : Infinity;
            const effectiveOuterW = card.clientWidth > 0
                ? Math.min(card.clientWidth, hostInnerW)
                : (Number.isFinite(hostInnerW) ? hostInnerW : 150);
            const rawInnerW = effectiveOuterW - padX;
            const cardInnerW = card.classList.contains('potion-reward-preview')
                ? Math.min(rawInnerW > 0 ? rawInnerW : 160, 160)
                : Math.max(72, rawInnerW);

            for (const el of containers) {
                if (el.children.length < 3) continue; // only binary compound containers/pills
                const parentBox = el.parentElement?.closest('.mini-container, .mini-subpill, .mini-layout, .potion-card, .potion-reward-preview, .deployed-potion');
                const parentStyle = parentBox ? getComputedStyle(parentBox) : null;
                const parentPadX = parentStyle
                    ? (parseFloat(parentStyle.paddingLeft) || 0) + (parseFloat(parentStyle.paddingRight) || 0)
                    : 0;
                const parentInnerW = parentBox && parentBox.clientWidth > 0
                    ? parentBox.clientWidth - parentPadX
                    : cardInnerW;
                const limitW = Math.min(cardInnerW, Math.max(40, parentInnerW));

                const prevW = el.style.width;
                el.style.width = 'max-content';
                const naturalW = Math.max(el.scrollWidth, el.offsetWidth);
                el.style.width = prevW;

                if (naturalW > limitW + 1) {
                    el.classList.add('stacked-vertical');
                }
            }
        });
    },

    applyAdaptivePotionWrapping(rootEl = document) {
        return this.wrapPotionCompoundPills(rootEl);
    },

    // --- Potions, Grimoire, Codex, Dual Worlds & Etch ---
    getSubBoxClarifyMeta(subAst, path, toggleFn) {
        const parsed = Model.parseExpr(subAst);
        if (!parsed?.clarifiedFrom || !toggleFn) return { cls: '', btn: '' };
        const showOrig = parsed.clarifiedView === 'original';
        return {
            cls: ` clarified${showOrig ? ' showing-original' : ''}`,
            btn: `<button type="button" class="clarify-toggle-btn sub-clarify-toggle" onclick="${toggleFn(path)}" title="${showOrig ? 'Show clarified form' : 'Show original form'}">⇄</button>`
        };
    },

    getActiveClarifyDef() {
        if (Model.state.armedSpell !== 'clarify' || Model.isSpellDisabled('clarify')) return null;
        const defId = Model.state.selectedClarifyDef;
        if (!defId) return null;
        return Model.getLevelDefinitions().find(d => d.id === defId) || null;
    },

    isDirectClarifyMatch(exprInput, def = this.getActiveClarifyDef()) {
        if (!def || !exprInput) return false;
        const ast = Model.parseExpr(exprInput);
        return Boolean(Model.matchPatternToExpr(def.lhsPattern, ast, {}));
    },

    wrapEtchPickTarget(html, ast) {
        if (!this.isEtchPickerActive() || !ast) return html;
        if (ast.kind === 'atom' || ast.kind === 'const') return html;
        const exprStr = Model.formatExpr(ast);
        if (!exprStr) return html;
        const escExpr = exprStr
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
        const trimmed = String(html).trim();
        if (trimmed.startsWith('<span class="etch-pickable"') && trimmed.includes(`data-etch-expr="${escExpr}"`) && trimmed.endsWith('</span>')) {
            return html;
        }
        return `<span class="etch-pickable" data-etch-expr="${escExpr}" title="Click to etch ${escExpr}">${html}</span>`;
    },

    getActiveSubstituteDir() {
        if (this._suppressSubstituteHighlight) return null;
        if (Model.state.armedSpell !== 'substitute' || Model.isSpellDisabled('substitute')) return null;
        const subState = Model.state.substituteState;
        return subState ? Model.getActiveSubstituteDirection(subState) : null;
    },

    renderSubstituteSourceFormula(ast, subState, toggleFn = null, hasAnyClarification = false) {
        if (!ast || (ast.kind !== 'biimplication' && ast.kind !== 'equality')) {
            return this.renderFormulaHTML(ast);
        }
        const leftHtml = hasAnyClarification
            ? this.renderSubExprWithClarify(ast.left, 'left', 1, toggleFn, false)
            : this.renderFormulaHTML(ast.left, { nested: true });
        const rightHtml = hasAnyClarification
            ? this.renderSubExprWithClarify(ast.right, 'right', 1, toggleFn, false)
            : this.renderFormulaHTML(ast.right, { nested: true });
        const opSym = ast.kind === 'equality' ? '=' : '⇔';
        const opColor = ast.kind === 'equality' ? '#00cec9' : '#74b9ff';
        const dirGlyph = subState?.reversed ? '⇐' : '⇒';
        return `${leftHtml}<span class="sub-op-anchor"><span class="sub-op-sym" style="color:${opColor}">${opSym}</span><button type="button" class="sub-dir-pill" onclick="Controller.handleSubstituteDirClick(event)" title="Click to flip substitution direction">${dirGlyph}</button></span>${rightHtml}`;
    },

    wrapSubstitutePickTarget(html, ast, path = '') {
        const subDir = this.getActiveSubstituteDir();
        if (!subDir || !ast) return html;
        const trimmed = String(html).trim();
        if (trimmed.startsWith('<div ')) return html;
        const isDirectMatch = Model.matchesRewriteTarget(ast, subDir);
        const hasMatches = isDirectMatch || Model.collectRewriteOccurrences(ast, subDir).length > 0;
        if (!hasMatches) return html;
        const fromStr = subDir.isPattern
            ? Model.formatPatternLabel(subDir.from, {})
            : Model.formatExpr(subDir.from);
        const toStr = subDir.isPattern
            ? Model.formatPatternLabel(subDir.to, {})
            : Model.formatExpr(subDir.to);
        if (!fromStr) return html;
        const esc = (s) => String(s)
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
        const escFrom = esc(fromStr);
        const escTo = esc(toStr);
        const escPath = esc(path || '');
        if (isDirectMatch) {
            if (trimmed.startsWith('<span class="sub-pickable"') && trimmed.includes(`data-sub-path="${escPath}"`) && trimmed.endsWith('</span>')) {
                return html;
            }
            return `<span class="sub-pickable" data-sub-path="${escPath}" data-sub-expr="${escFrom}" title="Click to replace ${escFrom} with ${escTo}">${html}</span>`;
        }
        if (trimmed.startsWith('<span class="sub-scope"') && trimmed.includes(`data-sub-path="${escPath}"`) && trimmed.endsWith('</span>')) {
            return html;
        }
        return `<span class="sub-scope" data-sub-path="${escPath}" title="Click to replace matching ${escFrom} inside this expression with ${escTo}">${html}</span>`;
    },

    renderSubExprWithClarify(input, pathPrefix = '', parentPrec = 0, toggleFn = null, outerBoxHandled = false) {
        const ast = Model.parseExpr(input);
        const activeDef = this.getActiveClarifyDef();
        const isClarifiedNode = Boolean(pathPrefix && ast.clarifiedFrom);
        const showOrig = Boolean(isClarifiedNode && ast.clarifiedView === 'original');
        const isDirectMatch = Boolean(!showOrig && activeDef && Model.matchPatternToExpr(activeDef.lhsPattern, ast, {}));
        const wrapOwnClarifiedBox = Boolean(isClarifiedNode && !outerBoxHandled && toggleFn);
        const boxCls = wrapOwnClarifiedBox ? ` clarified${showOrig ? ' showing-original' : ''}` : '';
        const boxBtn = wrapOwnClarifiedBox
            ? `<button type="button" class="clarify-toggle-btn sub-clarify-toggle" onclick="${toggleFn(pathPrefix)}" title="${showOrig ? 'Show clarified form' : 'Show original form'}">⇄</button>`
            : '';

        if (ast.kind === 'const') {
            const truthCls = this.getTruthConstClass(ast.val);
            const inner = `<span class="truth-token${truthCls}">${ast.val}</span>`;
            const matched = isDirectMatch
                ? `<span class="clarify-subtarget craft-target" data-clarify-path="${pathPrefix}">${inner}</span>`
                : inner;
            const res = this.wrapSubstitutePickTarget(this.wrapEtchPickTarget(matched, ast), ast, pathPrefix);
            return wrapOwnClarifiedBox ? `<span class="formula-subpill${boxCls}">${res}${boxBtn}</span>` : res;
        }
        if (ast.kind === 'atom') {
            const matched = isDirectMatch
                ? `<span class="clarify-subtarget craft-target" data-clarify-path="${pathPrefix}">${ast.name}</span>`
                : ast.name;
            const res = this.wrapSubstitutePickTarget(this.wrapEtchPickTarget(matched, ast), ast, pathPrefix);
            return wrapOwnClarifiedBox ? `<span class="formula-subpill${boxCls}">${res}${boxBtn}</span>` : res;
        }
        if (this.astRenderers?.[ast.kind]?.formula) {
            const isNested = parentPrec > 0;
            const rendered = this.astRenderers[ast.kind].formula(ast, {
                nested: isNested && !wrapOwnClarifiedBox,
                pathPrefix
            });
            const wrapped = wrapOwnClarifiedBox
                ? `<span class="formula-subpill${boxCls}">${rendered}${boxBtn}</span>`
                : rendered;
            const matched = isDirectMatch
                ? `<span class="clarify-subtarget craft-target" data-clarify-path="${pathPrefix}">${wrapped}</span>`
                : wrapped;
            return this.wrapSubstitutePickTarget(this.wrapEtchPickTarget(matched, ast), ast, pathPrefix);
        }

        const isNested = parentPrec > 0;
        let html = '';
        if (ast.kind === 'negation') {
            const inner = this.renderSubExprWithClarify(ast.operand, pathPrefix ? `${pathPrefix}.operand` : 'operand', 1, toggleFn, false);
            html = `¬${inner}`;
        } else {
            const opMap = {
                implication: { sym: '→', color: '#8c7ae6' },
                conjunction: { sym: '∧', color: '#00b894' },
                disjunction: { sym: '∨', color: '#fdcb6e' },
                biimplication: { sym: '⇔', color: '#74b9ff' }
            };
            const { sym, color } = opMap[ast.kind] || { sym: '?', color: '#dfe6e9' };
            const leftHtml = this.renderSubExprWithClarify(
                ast.left,
                pathPrefix ? `${pathPrefix}.left` : 'left',
                1,
                toggleFn,
                false
            );
            const rightHtml = this.renderSubExprWithClarify(
                ast.right,
                pathPrefix ? `${pathPrefix}.right` : 'right',
                1,
                toggleFn,
                false
            );
            html = `${leftHtml}<span style="color:${color}">${sym}</span>${rightHtml}`;
        }
        if (isNested || wrapOwnClarifiedBox) {
            html = `<span class="formula-subpill${boxCls}">${html}${boxBtn}</span>`;
        }
        const matched = isDirectMatch
            ? `<span class="clarify-subtarget craft-target" data-clarify-path="${pathPrefix}">${html}</span>`
            : html;
        return this.wrapSubstitutePickTarget(this.wrapEtchPickTarget(matched, ast), ast, pathPrefix);
    },

    spawnBrewBubbles(targetEl) {
        const offsets = [-35, -12, 10, 32];
        offsets.forEach((offsetX, idx) => {
            const bubble = document.createElement('div');
            bubble.className = 'brew-bubble';
            bubble.style.left = `calc(50% + ${offsetX}px)`;
            bubble.style.top = `${8 + (idx % 2) * 10}px`;
            bubble.style.animationDelay = `${idx * 0.06}s`;
            if (idx % 2 === 1) bubble.style.background = '#a29bfe';
            targetEl.appendChild(bubble);
            setTimeout(() => bubble.remove(), 750);
        });
    }
};

if (typeof MutationObserver !== 'undefined') {
    let potionWrapRaf = null;
    const schedulePotionWrap = () => {
        // Re-bind in case a later-loaded view module defined an older applyAdaptivePotionWrapping
        if (typeof View !== 'undefined' && View.wrapPotionCompoundPills) {
            View.applyAdaptivePotionWrapping = function(rootEl = document) {
                return View.wrapPotionCompoundPills(rootEl);
            };
        }
        if (potionWrapRaf) return;
        potionWrapRaf = requestAnimationFrame(() => {
            potionWrapRaf = null;
            View.wrapPotionCompoundPills(document);
        });
    };

    const potionWrapObserver = new MutationObserver((mutations) => {
        for (const m of mutations) {
            if (m.type === 'childList') {
                for (const node of m.addedNodes) {
                    if (node.nodeType === 1 && (
                        node.matches?.('.potion-card, .potion-reward-preview, .deployed-potion') ||
                        node.querySelector?.('.potion-card, .potion-reward-preview, .deployed-potion')
                    )) {
                        schedulePotionWrap();
                        return;
                    }
                }
            } else if (m.type === 'attributes' && m.target?.nodeType === 1) {
                if (
                    m.target.matches?.('.potion-card, .potion-reward-preview, .deployed-potion') ||
                    m.target.querySelector?.('.potion-card, .potion-reward-preview, .deployed-potion')
                ) {
                    schedulePotionWrap();
                    return;
                }
            }
        }
    });

    const startPotionWrapObserver = () => {
        potionWrapObserver.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['class', 'style']
        });
        schedulePotionWrap();
    };

    if (document.body) {
        startPotionWrapObserver();
    } else {
        window.addEventListener('DOMContentLoaded', startPotionWrapObserver);
    }
    window.addEventListener('load', schedulePotionWrap);
    document.fonts?.ready?.then(schedulePotionWrap);
    window.addEventListener('resize', schedulePotionWrap);
}
