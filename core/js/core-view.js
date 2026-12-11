/**
 * Core Shared View — HUD, Stage, Workspace Layout, Doors & Hints
 */
const View = {
    updateLevelDots() {
        const { currentLevelId, maxUnlockedIndex } = Model.state;
        const dotsContainer = document.querySelector('.level-dots');
        const levels = DATA.LEVELS;
        const savedCompleted = Model.getDungeonProgress().completedLevels;
        if (dotsContainer && dotsContainer.querySelectorAll('.dot').length !== levels.length) {
            const completedSet = new Set([
                ...(savedCompleted || []),
                ...[...dotsContainer.querySelectorAll('.dot.completed')].map(d => d.dataset.levelId)
            ]);
            dotsContainer.innerHTML = levels.map((lvl, idx) => {
                const compCls = completedSet.has(lvl.id) ? ' completed' : '';
                const prevSection = idx > 0 ? (levels[idx - 1].section || '') : '';
                const curSection = lvl.section || '';
                const sepHTML = (idx > 0 && curSection && curSection !== prevSection)
                    ? `<span class="level-dot-sep" aria-hidden="true"></span>`
                    : '';
                const dotTitle = curSection
                    ? `${curSection} — Level ${idx + 1}: ${lvl.title || lvl.id}`
                    : `Level ${idx + 1}: ${lvl.title || lvl.id}`;
                return `${sepHTML}<div class="dot${compCls}" id="dot-${lvl.id}" data-level-id="${lvl.id}" title="${dotTitle.replace(/"/g, '&quot;')}" onclick="Controller.loadLevel('${lvl.id}')"></div>`;
            }).join('');
        }
        levels.forEach((lvl, idx) => {
            const dot = document.getElementById(`dot-${lvl.id}`);
            if (!dot) return;
            dot.classList.remove('active', 'locked');
            if (lvl.id === currentLevelId) {
                dot.classList.add('active');
            } else if (idx > maxUnlockedIndex) {
                dot.classList.add('locked');
            }
        });
        const activeDot = document.getElementById(`dot-${currentLevelId}`);
        activeDot?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });

        if (dotsContainer && dotsContainer.parentElement) {
            const activeLevel = levels.find(lvl => lvl.id === currentLevelId);
            const curSection = activeLevel?.section || '';
            let sectionEl = dotsContainer.parentElement.querySelector('.level-section-header');
            if (!sectionEl) {
                sectionEl = document.createElement('div');
                sectionEl.className = 'level-section-header';
                dotsContainer.parentElement.insertBefore(sectionEl, dotsContainer);
            }
            if (curSection) {
                sectionEl.innerHTML = `<span class="level-section-sigil" aria-hidden="true">§</span> ${curSection}`;
                sectionEl.style.display = '';
            } else {
                sectionEl.textContent = '';
                sectionEl.style.display = 'none';
            }
        }
    },

    renderLevelHeader(levelId) {
        const headerEl = document.getElementById('levelHeader');
        if (!headerEl) return;

        const levelIndex = DATA.LEVELS.findIndex(lvl => lvl.id === levelId);
        const level = levelIndex >= 0 ? DATA.LEVELS[levelIndex] : Model.getLevel(levelId);
        const levelNum = levelIndex >= 0 ? levelIndex + 1 : 1;
        const title = level?.title || '';

        const titleText = title ? `Level ${levelNum} : ${title}` : `Level ${levelNum}`;
        const originalDef = typeof Model.createLevelPotion === 'function'
            ? Model.createLevelPotion(levelId)
            : (DATA.POTIONS?.[`level_${levelId}`] || null);
        const targetDef = typeof Model.getLevelTargetPotionDef === 'function'
            ? Model.getLevelTargetPotionDef(levelId)
            : originalDef;

        if (!targetDef) {
            headerEl.textContent = titleText;
            return;
        }

        const isReformulateArmed = Model.state.armedSpell === 'reformulate' && !Model.isSpellDisabled('reformulate');
        const isSelected = isReformulateArmed && Model.state.reformulateTarget === 'level-target';
        const isSelectable = isReformulateArmed && !isSelected;
        const activeClarifyDef = this.getActiveClarifyDef();
        const isClarifyTarget = Boolean(
            activeClarifyDef &&
            typeof Model.canClarifyLevelTarget === 'function' &&
            Model.canClarifyLevelTarget(activeClarifyDef.id)
        );
        const isDefModified = Boolean(
            originalDef &&
            targetDef &&
            (
                originalDef.premises.length !== targetDef.premises.length ||
                !Model.exprEquals(Model.patternToExpr(originalDef.conclusion), Model.patternToExpr(targetDef.conclusion))
            )
        );
        const isConfirmedReformulated = Boolean(Model.state.isLevelTargetReformulated) || (!isSelected && isDefModified);
        const showSplitComparison = Boolean(originalDef && (isSelected || isConfirmedReformulated));
        const canUncurry = isSelected && targetDef.conclusion?.kind === 'implication';
        const hasPremises = Array.isArray(targetDef.premises) && targetDef.premises.length > 0;

        const renderStaticMiniCard = (def, extraClasses = '', titleAttr = '') => {
            const pHTML = Array.isArray(def.premises) && def.premises.length > 0
                ? `<div class="mini-col recording-mini-premises">${def.premises.map(p => this.renderMiniPattern(p, false)).join('')}</div>`
                : '';
            return `
                <div class="recording-mini-potion-card level-target-potion-card ${extraClasses}" ${titleAttr ? `title="${titleAttr}"` : ''}>
                    ${pHTML}
                    <span class="mini-turnstile">⊢</span>
                    ${this.renderMiniPattern(def.conclusion, true)}
                </div>
            `;
        };

        const renderPremiseChip = (pat, idx) => {
            const inner = this.renderMiniPattern(pat, false);
            if (!isSelected) return inner;
            return `
                <span class="level-target-reformulate-premise"
                      draggable="true"
                      title="Click or drag across ⊢ to curry into conclusion"
                      onclick="Controller.handleLevelTargetPremiseClick(event, ${idx})"
                      ondragstart="Controller.dragLevelTargetPremise(event, ${idx})">${inner}</span>
            `;
        };

        const premisesZoneAttrs = canUncurry
            ? `ondragover="Controller.allowLevelTargetReformulateDrop(event, 'uncurry')"
               ondragleave="Controller.leaveContainer(event)"
               ondrop="Controller.dropLevelTargetReformulateToPremises(event)"`
            : '';

        const premisesHTML = hasPremises
            ? `<div class="mini-col recording-mini-premises level-target-premises-zone" ${premisesZoneAttrs}>${targetDef.premises.map((p, idx) => renderPremiseChip(p, idx)).join('')}</div>`
            : (canUncurry
                ? `<div class="mini-col recording-mini-premises level-target-premises-zone empty-uncurry-zone" ${premisesZoneAttrs}></div>`
                : '');

        const renderConclusionInner = () => {
            if (canUncurry) {
                const antHTML = this.renderMiniPattern(targetDef.conclusion.l, false);
                const consHTML = this.renderMiniPattern(targetDef.conclusion.r, true);
                return `
                    <span class="reformulate-antecedent"
                          draggable="true"
                          title="Click or drag across ⊢ to move to premises"
                          onclick="Controller.handleLevelTargetAntecedentClick(event)"
                          ondragstart="Controller.dragLevelTargetAntecedent(event)">${antHTML}</span><span class="level-target-arrow">→</span>${consHTML}
                `;
            }
            return this.renderMiniPattern(targetDef.conclusion, true);
        };

        const conclusionDropAttrs = isSelected
            ? `ondragover="Controller.allowLevelTargetReformulateDrop(event, 'curry')"
               ondragleave="Controller.leaveContainer(event)"
               ondrop="Controller.dropLevelTargetReformulateToConclusion(event)"`
            : '';

        const cardClasses = [
            'recording-mini-potion-card',
            'level-target-potion-card',
            isClarifyTarget ? 'clarify-target-card craft-target' : '',
            isSelectable ? 'reformulate-selectable' : '',
            isSelected ? 'reformulate-expanded' : '',
            (!isSelected && isConfirmedReformulated) ? 'reformulate-applied-card' : ''
        ].filter(Boolean).join(' ');

        const actionsHTML = isSelected
            ? `<div class="level-target-reformulate-actions">
                   <button type="button" class="level-target-done-btn" onclick="Controller.confirmLevelTargetReformulate(event)" title="Apply reformulated target to level">✓</button>
                   <button type="button" class="level-target-cancel-btn" onclick="Controller.cancelLevelTargetReformulate(event)" title="Cancel">×</button>
               </div>`
            : '';

        const activeCardHTML = `
            <div class="${cardClasses}"
                 id="levelTargetPotionCard"
                 onclick="Controller.handleLevelTargetCardClick(event)"
                 title="${isSelectable ? 'Click to select and reformulate the level target potion' : 'Target theorem potion for this level'}">
                ${premisesHTML}
                <span class="mini-turnstile">⊢</span>
                <div class="level-target-conclusion-zone" ${conclusionDropAttrs}>
                    ${renderConclusionInner()}
                </div>
                ${actionsHTML}
            </div>
        `;

        if (showSplitComparison) {
            const originalSupersededClass = isConfirmedReformulated ? 'reformulate-superseded' : 'reformulate-original-preview';
            const originalHTML = renderStaticMiniCard(
                originalDef,
                originalSupersededClass,
                isConfirmedReformulated ? 'Original target theorem (reformulated into target below)' : 'Original target theorem'
            );
            const reformulatedIconHTML = (!isSelected && isConfirmedReformulated)
                ? `<span class="level-target-reformulate-icon" title="Reformulated into target below">↻</span>`
                : '';
            headerEl.innerHTML = `
                <span class="level-header-text">${titleText}</span>
                <div class="level-target-potion-anchor has-reformulated-stack${isSelected ? ' is-reformulating' : ''}">
                    ${activeCardHTML}
                    <div class="level-target-original-row">
                        ${originalHTML}
                        ${reformulatedIconHTML}
                    </div>
                </div>
            `;
        } else {
            headerEl.innerHTML = `
                <span class="level-header-text">${titleText}</span>
                <div class="level-target-potion-anchor">
                    ${activeCardHTML}
                </div>
            `;
        }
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
        const displayLabel = (this.getActiveClarifyDef() || hasAnyClarification || this.isEtchPickerActive())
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

    renderWorkspaceItems(desktopEl, items) {
        if (!desktopEl) return;
        desktopEl.querySelectorAll('.desktop-item').forEach(el => el.remove());
        const html = (items || []).map(item => this.createDesktopItemHTML(item)).join('');
        desktopEl.insertAdjacentHTML('beforeend', html);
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

    renderFormulaHTML(exprOrAst, { nested = false, highlightTruth = true } = {}) {
        const ast = typeof exprOrAst === 'string' ? Model.parseExpr(exprOrAst) : exprOrAst;
        if (!ast) return '';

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
        const hasClarify = Boolean(this.getActiveClarifyDef() || Model.hasAnyClarification(left) || Model.hasAnyClarification(right) || this.isEtchPickerActive());
        const leftMeta = this.getSubBoxClarifyMeta(left, 'left', toggleFn);
        const rightMeta = this.getSubBoxClarifyMeta(right, 'right', toggleFn);
        const leftDisplay = hasClarify
            ? this.renderSubExprWithClarify(left, 'left', 1, toggleFn, true)
            : (leftTruthCls ? leftStr : this.renderFormulaHTML(left, { nested: true }));
        const rightDisplay = hasClarify
            ? this.renderSubExprWithClarify(right, 'right', 1, toggleFn, true)
            : (rightTruthCls ? rightStr : this.renderFormulaHTML(right, { nested: true }));
        const leftSlotHTML = isInert
            ? `<div class="sub-box inert${leftTruthCls}${leftMeta.cls}"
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
            ? `<div class="sub-box inert${rightTruthCls}${rightMeta.cls}" id="${id}-out">${rightDisplay}${rightMeta.btn}</div>`
            : `<div class="sub-box${rightTruthCls}${rightMeta.cls}" id="${id}-out">${rightDisplay}${rightMeta.btn}</div>`;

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
        const hasClarify = Boolean(this.getActiveClarifyDef() || Model.hasAnyClarification(left) || Model.hasAnyClarification(right) || this.isEtchPickerActive());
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
                <div class="sub-box inert${leftTruthCls}${leftMeta.cls}" onclick="Controller.handleConjunctionSideClick(event, '${leftStr}', '${id}')">${leftDisplay}${leftMeta.btn}</div>
                <span class="arrow-symbol" style="color: #00b894;">∧</span>
                <div class="sub-box inert${rightTruthCls}${rightMeta.cls}" onclick="Controller.handleConjunctionSideClick(event, '${rightStr}', '${id}')">${rightDisplay}${rightMeta.btn}</div>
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
        const hasClarify = Boolean(this.getActiveClarifyDef() || Model.hasAnyClarification(left) || Model.hasAnyClarification(right) || this.isEtchPickerActive());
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
                <div class="sub-box inert${leftTruthCls}${leftMeta.cls}">${leftDisplay}${leftMeta.btn}</div>
                <span class="arrow-symbol" style="color: #fdcb6e;">∨</span>
                <div class="sub-box inert${rightTruthCls}${rightMeta.cls}">${rightDisplay}${rightMeta.btn}</div>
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

    isDirectClarifyMatch(exprInput, def = this.getActiveClarifyDef()) {
        if (!def || !exprInput) return false;
        const ast = Model.parseExpr(exprInput);
        return Boolean(Model.matchPatternToExpr(def.lhsPattern, ast, {}));
    },

    renderGoalTokensHTML(input, pathPrefix = '', nested = false, toggleFn = null, outerBoxHandled = false) {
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

        let innerHTML = '';
        if (ast.kind === 'const') {
            const truthCls = this.getTruthConstClass(ast.val);
            innerHTML = `<span class="goal-token${truthCls}">${ast.val}</span>`;
            if (wrapOwnClarifiedBox) innerHTML = `<span class="formula-subpill${boxCls}">${innerHTML}${boxBtn}</span>`;
        } else if (ast.kind === 'atom') {
            innerHTML = `<span class="goal-token">${ast.name}</span>`;
            if (wrapOwnClarifiedBox) innerHTML = `<span class="formula-subpill${boxCls}">${innerHTML}${boxBtn}</span>`;
        } else if (ast.kind === 'negation') {
            const inner = this.renderGoalTokensHTML(ast.operand, pathPrefix ? `${pathPrefix}.operand` : 'operand', true, toggleFn, false);
            const content = `<span class="goal-op goal-op-neg">¬</span>${inner}`;
            innerHTML = (nested || wrapOwnClarifiedBox) ? `<span class="formula-subpill${boxCls}">${content}${boxBtn}</span>` : content;
        } else {
            const op = ast.kind === 'biimplication'
                ? '⇔'
                : ast.kind === 'implication'
                ? '→'
                : ast.kind === 'disjunction'
                ? '∨'
                : '∧';
            const opColor = ast.kind === 'biimplication'
                ? '#74b9ff'
                : ast.kind === 'implication'
                ? '#8c7ae6'
                : ast.kind === 'disjunction'
                ? '#fdcb6e'
                : '#00b894';
            const leftHTML = this.renderGoalTokensHTML(ast.left, pathPrefix ? `${pathPrefix}.left` : 'left', true, toggleFn, false);
            const rightHTML = this.renderGoalTokensHTML(ast.right, pathPrefix ? `${pathPrefix}.right` : 'right', true, toggleFn, false);
            const content = `${leftHTML}<span class="goal-op" style="color:${opColor}">${op}</span>${rightHTML}`;
            innerHTML = (nested || wrapOwnClarifiedBox) ? `<span class="formula-subpill${boxCls}">${content}${boxBtn}</span>` : content;
        }

        const pickedHTML = this.wrapEtchPickTarget(innerHTML, ast);
        if (isDirectMatch && pathPrefix) {
            return `<span class="clarify-subtarget craft-target" data-clarify-path="${pathPrefix}">${pickedHTML}</span>`;
        }
        return pickedHTML;
    },

    renderGoalHTML(goalStr, solvedSet = null) {
        const conjParts = Model.splitConjunctionGoal(goalStr);
        if (conjParts && solvedSet) {
            const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
            const goalAsts = topFrame?.goalAsts || [];
            const leftSolved = solvedSet.has(conjParts.left);
            const rightSolved = solvedSet.has(conjParts.right);
            const leftRawAst = Model.parseExpr(goalAsts[0] || conjParts.left);
            const rightRawAst = Model.parseExpr(goalAsts[1] || conjParts.right);
            const leftHasRoot = Boolean(leftRawAst.clarifiedFrom);
            const rightHasRoot = Boolean(rightRawAst.clarifiedFrom);
            const leftShowOrig = Boolean(leftHasRoot && leftRawAst.clarifiedView === 'original');
            const rightShowOrig = Boolean(rightHasRoot && rightRawAst.clarifiedView === 'original');
            const leftDisplay = Model.buildDisplayedAst(leftRawAst);
            const rightDisplay = Model.buildDisplayedAst(rightRawAst);
            const leftCls = `subgoal-chip${leftSolved ? ' solved' : ''}${leftHasRoot ? ` clarified${leftShowOrig ? ' showing-original' : ''}` : ''}`;
            const rightCls = `subgoal-chip${rightSolved ? ' solved' : ''}${rightHasRoot ? ` clarified${rightShowOrig ? ' showing-original' : ''}` : ''}`;
            const leftToggle = leftHasRoot
                ? `<button type="button" class="clarify-toggle-btn goal-clarify-toggle" onclick="Controller.toggleSubgoalSubClarify(event, 0, '')" title="${leftShowOrig ? 'Show clarified form' : 'Show original form'}">⇄</button>`
                : '';
            const rightToggle = rightHasRoot
                ? `<button type="button" class="clarify-toggle-btn goal-clarify-toggle" onclick="Controller.toggleSubgoalSubClarify(event, 1, '')" title="${rightShowOrig ? 'Show clarified form' : 'Show original form'}">⇄</button>`
                : '';
            const leftToggleFn = (p) => `Controller.toggleSubgoalSubClarify(event, 0, '${p}')`;
            const rightToggleFn = (p) => `Controller.toggleSubgoalSubClarify(event, 1, '${p}')`;
            const fullGoalAst = Model.parseExpr(topFrame?.goalAst || Model.state.currentGoalAst || goalStr);
            return this.wrapEtchPickTarget(`
                <div class="goal-conjunction">
                    <div class="${leftCls}" data-subgoal-idx="0" onclick="Controller.handleSubgoalChipClick(event, 0)">${this.renderGoalTokensHTML(leftDisplay, '', false, leftToggleFn, leftHasRoot)}${leftToggle}</div>
                    <div class="${rightCls}" data-subgoal-idx="1" onclick="Controller.handleSubgoalChipClick(event, 1)">${this.renderGoalTokensHTML(rightDisplay, '', false, rightToggleFn, rightHasRoot)}${rightToggle}</div>
                </div>
            `, fullGoalAst);
        }
        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        const rawGoalAst = Model.parseExpr(topFrame?.goalAst || Model.state.currentGoalAst || goalStr);
        const activeDisplayGoal = Model.buildDisplayedAst(rawGoalAst);
        const toggleFn = (path) => `Controller.toggleGoalSubClarify(event, '${path}')`;
        const leftSideMeta = this.getSubBoxClarifyMeta(activeDisplayGoal.left, 'left', toggleFn);
        const rightSideMeta = this.getSubBoxClarifyMeta(activeDisplayGoal.right, 'right', toggleFn);

        const parts = Model.splitImplicationGoal(activeDisplayGoal);
        if (parts) {
            return this.wrapEtchPickTarget(`
                <div class="goal-implication">
                    <span class="goal-side${leftSideMeta.cls}">${this.renderGoalTokensHTML(activeDisplayGoal.left, 'left', true, toggleFn, true)}${leftSideMeta.btn}</span><span class="goal-op" style="color:#8c7ae6">→</span><span class="goal-side${rightSideMeta.cls}">${this.renderGoalTokensHTML(activeDisplayGoal.right, 'right', true, toggleFn, true)}${rightSideMeta.btn}</span>
                </div>
            `, activeDisplayGoal);
        }
        const disjParts = Model.splitDisjunctionGoal(activeDisplayGoal);
        if (disjParts) {
            return this.wrapEtchPickTarget(`
                <div class="goal-disjunction">
                    <span class="goal-side${leftSideMeta.cls}">${this.renderGoalTokensHTML(activeDisplayGoal.left, 'left', true, toggleFn, true)}${leftSideMeta.btn}</span><span class="goal-op" style="color:#fdcb6e">∨</span><span class="goal-side${rightSideMeta.cls}">${this.renderGoalTokensHTML(activeDisplayGoal.right, 'right', true, toggleFn, true)}${rightSideMeta.btn}</span>
                </div>
            `, activeDisplayGoal);
        }
        const goalAst = Model.parseExpr(activeDisplayGoal);
        if (goalAst && (goalAst.kind === 'conjunction' || goalAst.kind === 'biimplication')) {
            const op = goalAst.kind === 'biimplication' ? '⇔' : '∧';
            const opColor = goalAst.kind === 'biimplication' ? '#74b9ff' : '#00b894';
            return this.wrapEtchPickTarget(`
                <div class="goal-binary" id="goalText">
                    <span class="goal-side${leftSideMeta.cls}">${this.renderGoalTokensHTML(goalAst.left, 'left', true, toggleFn, true)}${leftSideMeta.btn}</span><span class="goal-op" style="color:${opColor}">${op}</span><span class="goal-side${rightSideMeta.cls}">${this.renderGoalTokensHTML(goalAst.right, 'right', true, toggleFn, true)}${rightSideMeta.btn}</span>
                </div>
            `, goalAst);
        }
        return `<div class="goal-label" id="goalText">${this.renderGoalTokensHTML(activeDisplayGoal, '', false, toggleFn, Boolean(rawGoalAst.clarifiedFrom))}</div>`;
    },

    updateGoalDisplay(goalStr, solvedSet = null) {
        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        const rawGoalAst = Model.parseExpr(topFrame?.goalAst || Model.state.currentGoalAst || goalStr);
        const isRootClarified = Boolean(rawGoalAst.clarifiedFrom);
        const isShowingOrig = Boolean(isRootClarified && rawGoalAst.clarifiedView === 'original');
        const targets = [
            document.getElementById('goalDisplay'),
            document.getElementById('goalDisplay-0'),
            document.getElementById('goalDisplay-1')
        ].filter(Boolean);
        targets.forEach(goalDisplay => {
            goalDisplay.classList.toggle('clarified', isRootClarified);
            goalDisplay.classList.toggle('showing-original', isShowingOrig);
            goalDisplay.querySelector('.goal-clarify-toggle')?.remove();
            if (isRootClarified) {
                const header = goalDisplay.querySelector('.goal-display-header');
                const btnHTML = `<button type="button" class="clarify-toggle-btn goal-clarify-toggle" onclick="Controller.toggleGoalSubClarify(event, '')" title="${isShowingOrig ? 'Show clarified form' : 'Show original form'}">⇄</button>`;
                if (header) header.insertAdjacentHTML('beforeend', btnHTML);
            }
            const oldGoalEl = goalDisplay.querySelector('.goal-implication, .goal-conjunction, .goal-disjunction, .goal-binary, .goal-label');
            if (oldGoalEl) {
                oldGoalEl.outerHTML = this.renderGoalHTML(goalStr, solvedSet);
            }
            this.applyAdaptivePropWrapping(goalDisplay);
        });
    },

    applyAdaptivePropWrapping(rootEl = document) {
        const scope = rootEl && rootEl.querySelectorAll ? rootEl : document;

        // 1. Stack wide compound workspace cards vertically (Prop1 / op / Prop2)
        const containers = scope.classList?.contains('nested-container')
            ? [scope]
            : [...scope.querySelectorAll('.desktop-space .nested-container.desktop-item')];
        containers.forEach(el => {
            const desktop = el.closest('.desktop-space');
            if (!desktop) return;
            const isDualBranch = Boolean(desktop.closest('.dual-branch-world'));
            const maxAllowed = Math.max(180, Math.min(isDualBranch ? 240 : 360, (desktop.clientWidth || 440) - 24));
            el.classList.remove('stacked-vertical');
            if (el.offsetWidth > maxAllowed) {
                el.classList.add('stacked-vertical');
            }
        });

        // 2. Stack wide goal expressions vertically at their main connective (Prop1 / op / Prop2)
        const goalDisplays = scope.classList?.contains('goal-display')
            ? [scope]
            : [...scope.querySelectorAll('.goal-display')];
        goalDisplays.forEach(gd => {
            const innerWorld = gd.closest('.inner-world');
            const isDualDoor = Boolean(gd.closest('.dual-doors'));
            const isDualBranch = Boolean(gd.closest('.dual-branch-world'));
            const maxGoalW = isDualDoor
                ? 76
                : isDualBranch
                ? 104
                : Math.max(180, Math.min(350, Math.floor((innerWorld?.clientWidth || 680) * 0.56) - 26));

            gd.querySelectorAll('.goal-implication, .goal-disjunction, .goal-binary').forEach(exprEl => {
                exprEl.classList.remove('stacked-vertical');
                if (exprEl.scrollWidth > maxGoalW) {
                    exprEl.classList.add('stacked-vertical');
                }
            });
        });
    },

    shatterDoor() {
        const exitDoor = document.getElementById('exitDoor');
        const panel = exitDoor?.querySelector('.door-panel');
        if (!exitDoor || !panel) return;

        exitDoor.classList.remove('unlocked');
        exitDoor.classList.add('shattered');
        document.getElementById('goalDisplay')?.classList.add('shattered');

        panel.innerHTML = `
            <div class="door-shards">
                <div class="door-shard s1"></div>
                <div class="door-shard s2"></div>
                <div class="door-shard s3"></div>
                <div class="door-shard s4"></div>
                <div class="door-shard s5"></div>
            </div>
        `;
        this.spawnBrewBubbles(exitDoor);
    },

    restoreIntactDoor() {
        const exitDoor = document.getElementById('exitDoor');
        const panel = exitDoor?.querySelector('.door-panel');
        if (!exitDoor || !panel) return;

        exitDoor.classList.remove('unlocked', 'shattered');
        document.getElementById('goalDisplay')?.classList.remove('unlocked', 'shattered');

        if (panel.querySelector('.door-shards')) {
            panel.innerHTML = `
                <div class="door-lock">
                    <div class="lock-shackle"></div>
                    <div class="lock-body"></div>
                </div>
            `;
        }
    },

    updateDoorLocks(goals = null, solvedSet = null) {
        const rightCol = document.getElementById('rightGoalColumn');
        const goalDisplay = document.getElementById('goalDisplay');
        if (goalDisplay) goalDisplay.classList.remove('hidden');
        if (rightCol) rightCol.classList.remove('dual-door-mode');

        const doorsContainer = document.getElementById('exitDoorsContainer');
        if (doorsContainer && doorsContainer.classList.contains('dual-doors')) {
            doorsContainer.classList.remove('dual-doors');
            doorsContainer.innerHTML = `
                <div class="door-frame" id="exitDoor">
                    <div class="door-panel">
                        <div class="door-lock">
                            <div class="lock-shackle"></div>
                            <div class="lock-body"></div>
                        </div>
                    </div>
                </div>
            `;
        }

        const exitDoor = document.getElementById('exitDoor');
        exitDoor?.classList.remove('shattered');
        document.getElementById('goalDisplay')?.classList.remove('shattered');

        const panel = document.querySelector('#exitDoor .door-panel');
        if (!panel) return;

        if (!goals || goals.length <= 1) {
            panel.innerHTML = `
                <div class="door-lock">
                    <div class="lock-shackle"></div>
                    <div class="lock-body"></div>
                </div>
            `;
            return;
        }

        panel.innerHTML = goals.map((g, idx) => {
            const sideCls = idx === 0 ? 'left-lock' : '';
            const openCls = solvedSet && solvedSet.has(g) ? 'lock-open' : '';
            return `
                <div class="door-lock ${sideCls} ${openCls}" id="doorLock-${idx}">
                    <div class="lock-shackle"></div>
                    <div class="lock-body"></div>
                </div>
            `;
        }).join('');
        this.applyAdaptivePropWrapping(doorsContainer);
    },

    renderLevelNamesHTML(levelId = Model.state.currentLevelId, hintHTML = null) {
        const resolvedHintHTML = hintHTML !== null
            ? hintHTML
            : (document.getElementById('levelHintsStack')?.outerHTML || this.renderHintStackHTML([]));

        const isD2 = typeof Model2 !== 'undefined' && typeof Model2.isActive === 'function' && Model2.isActive();
        const lex = typeof Model.getLexiconData === 'function'
            ? Model.getLexiconData(levelId)
            : {
                definitions: Model.getLevelDefinitions(levelId),
                locals: Model.getLevelNames(levelId).filter(n => n !== 'True' && n !== 'False').map(expr => ({ expr })),
                primitives: ['True', 'False'].map(expr => ({ expr })),
                etched: []
            };

        const defs = (levelId === Model.state.currentLevelId && Model.state.definitions) ? Model.state.definitions : {};
        const esc = (s) => String(s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
        const jsArg = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

        const definitions = lex.definitions || [];
        const defsBarHTML = definitions.length > 0
            ? `
                <div class="floor-names-legend floor-defs-legend" id="floorDefinitionsLegend" aria-label="Definitions">
                    <span class="floor-names-label">DEFINITIONS</span>
                    <div class="floor-names-list">${definitions.map(d => {
                        const cls = d.isBuiltin ? 'floor-name-tag is-def-rule is-builtin-def' : 'floor-name-tag is-def-rule is-defined';
                        const safeId = jsArg(d.id || d.lhs || d.name || '');
                        const lhs = d.lhsLabel || d.lhs || (d.label ? d.label.split(':=')[0].trim() : '');
                        const rhs = d.rhsExpr || d.rhs || (d.label && d.label.includes(':=') ? d.label.slice(d.label.indexOf(':=') + 2).trim() : '');
                        const fullLabel = d.label || (rhs ? `${lhs} := ${rhs}` : lhs);
                        const rhsSpan = rhs ? `<span class="def-rhs-expand"> := ${esc(rhs)}</span>` : '';
                        return `<span class="${cls}" data-def-id="${esc(d.id || lhs)}" title="${esc(fullLabel)}" onclick="Controller.selectClarifyDefinition(event, '${safeId}')">${esc(lhs)}${rhsSpan}</span>`;
                    }).join('')}</div>
                </div>
            `
            : '';

        const renderLexRow = (rowId, label, items, extraCls = '') => {
            if (!items || items.length === 0) return '';
            const chipsHTML = items.map(item => {
                const expr = typeof item === 'string' ? item : item.expr;
                const type = typeof item === 'object' && item.type ? item.type : null;
                const isConst = expr === 'True' || expr === 'False' || Boolean(type && extraCls.includes('is-primitive'));
                const defRhs = !isD2 && Object.prototype.hasOwnProperty.call(defs, expr) ? defs[expr] : null;
                const cls = [
                    'floor-name-tag',
                    extraCls,
                    isConst ? 'is-const' : '',
                    defRhs ? 'is-defined' : '',
                    type ? 'is-typed-lex' : ''
                ].filter(Boolean).join(' ');

                const titleText = type
                    ? `${expr} : ${type}`
                    : defRhs
                    ? `${expr} := ${defRhs}`
                    : '';
                const titleAttr = titleText ? ` title="${esc(titleText)}"` : '';
                const subHTML = type
                    ? `<span class="floor-name-type"> : ${esc(type)}</span>`
                    : defRhs
                    ? `<span class="floor-name-def">:= ${esc(defRhs)}</span>`
                    : '';
                const removeBtnHTML = (typeof item === 'object' && item.removable)
                    ? `<button type="button" class="lex-remove-btn" title="Remove from Etched" onclick="event.stopPropagation(); Controller2?.removeEtchedTerm?.('${jsArg(expr)}')">×</button>`
                    : '';

                const safeExpr = jsArg(expr);
                const dragHandler = (isD2 && type)
                    ? `Controller2.dragLexiconTerm ? Controller2.dragLexiconTerm(event, '${safeExpr}', '${jsArg(type)}') : Controller.dragLevelName(event, '${safeExpr}')`
                    : `Controller.dragLevelName(event, '${safeExpr}')`;
                const clickHandler = (isD2 && type)
                    ? `Controller2.handleLexiconTermClick ? Controller2.handleLexiconTermClick(event, '${safeExpr}', '${jsArg(type)}') : Controller.handleLevelNameClick(event, '${safeExpr}')`
                    : `Controller.handleLevelNameClick(event, '${safeExpr}')`;

                return `<span class="${cls}" data-name="${esc(expr)}"${type ? ` data-type="${esc(type)}"` : ''}${titleAttr} draggable="${isD2 ? 'true' : 'false'}" ondragstart="${dragHandler}" onclick="${clickHandler}">${esc(expr)}${subHTML}${removeBtnHTML}</span>`;
            }).join('');

            return `
                <div class="floor-names-legend floor-lexicon-row${isD2 ? ' names-active' : ''}" id="${rowId}" aria-label="${label}">
                    <span class="floor-names-label">${label}</span>
                    <div class="floor-names-list">${chipsHTML}</div>
                </div>
            `;
        };

        const localsBarHTML = renderLexRow('floorLocalsLegend', 'LOCAL', lex.locals, 'is-local');
        const primitivesBarHTML = renderLexRow('floorPrimitivesLegend', 'PRIMITIVES', lex.primitives, 'is-primitive');
        const etchedBarHTML = renderLexRow('floorEtchedLegend', 'ETCHED', lex.etched, 'is-etched');

        return `
            <div class="floor-legend-stack" id="floorLegendStack">
                ${resolvedHintHTML}
                ${defsBarHTML}
                ${localsBarHTML}
                ${primitivesBarHTML}
                ${etchedBarHTML}
            </div>
        `;
    },

    refreshLevelNamesLegend() {
        const stacks = document.querySelectorAll('#floorLegendStack');
        if (!stacks.length) return;
        const freshHTML = this.renderLevelNamesHTML();
        stacks.forEach(el => {
            el.outerHTML = freshHTML;
        });
        this.updateSpellAvailability();
    },

    setFloorNamesInteractive(active) {
        const isD2 = typeof Model2 !== 'undefined' && typeof Model2.isActive === 'function' && Model2.isActive();
        document.querySelectorAll('#floorLegendStack .floor-lexicon-row').forEach(row => {
            row.classList.toggle('names-active', Boolean(active || isD2));
            row.querySelectorAll('.floor-name-tag').forEach(tag => {
                tag.setAttribute('draggable', (active || isD2) ? 'true' : 'false');
            });
        });
    },

    restoreSingleInnerWorld(container) {
        container.innerHTML = `
            <div class="inner-world" id="innerWorld">
                ${this.renderLevelNamesHTML(Model.state.currentLevelId, this.renderHintStackHTML([]))}
                <div class="desktop-space" id="assumptionsColumn"
                     ondragenter="Controller.allowDesktopMove(event)"
                     ondragover="Controller.allowDesktopMove(event)"
                     ondragleave="Controller.leaveDesktopMembrane(event)"
                     ondrop="Controller.dropOnDesktop(event)">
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
    },

    renderBezelAssumptions(container, items, layerDepth, goalLabel) {
        container.querySelectorAll('.bezel-top-bar').forEach(el => el.remove());

        const topBar = document.createElement('div');
        topBar.className = 'bezel-top-bar';
        const stack = Model.state.proofStack;
        const topFrame = stack[stack.length - 1];
        const bezelLocked = stack.some(f => f.bezelLocked || (f.recordLemma && !f.recordedMinted));
        if (bezelLocked) topBar.classList.add('bezel-locked');

        const tray = document.createElement('div');
        tray.className = 'bezel-tray';

        items.forEach((item, idx) => {
            const wrapper = document.createElement('div');
            const ast = Model.parseExpr(item.expr);

            if (ast.kind === 'implication' || ast.kind === 'disjunction' || ast.kind === 'conjunction') {
                const op = ast.kind === 'implication' ? '→' : ast.kind === 'disjunction' ? '∨' : '∧';
                const opColor = ast.kind === 'implication' ? '#8c7ae6' : ast.kind === 'disjunction' ? '#fdcb6e' : '#00b894';
                const leftStr = Model.formatExpr(ast.left);
                const rightStr = Model.formatExpr(ast.right);
                const leftTruthCls = this.getTruthConstClass(leftStr);
                const rightTruthCls = this.getTruthConstClass(rightStr);
                const leftDisplay = this.isEtchPickerActive()
                    ? this.renderSubExprWithClarify(ast.left, 'left', 1, null, true)
                    : (leftTruthCls ? leftStr : this.renderFormulaHTML(ast.left, { nested: true }));
                const rightDisplay = this.isEtchPickerActive()
                    ? this.renderSubExprWithClarify(ast.right, 'right', 1, null, true)
                    : (rightTruthCls ? rightStr : this.renderFormulaHTML(ast.right, { nested: true }));
                wrapper.innerHTML = `
                    <div class="nested-container bezel-assumption"
                         draggable="${bezelLocked ? 'false' : 'true'}"
                         data-bezel-idx="${idx}"
                         ondragstart="Controller.dragFromBezel(event, ${idx})"
                         ondragend="Controller.endBezelDrag()"
                         title="${bezelLocked ? 'Outer bezel sealed while recording' : 'Drag from the outer bezel into the inner workspace'}">
                        <span class="sub-box${leftTruthCls}">${leftDisplay}</span>
                        <span class="arrow-symbol" style="color:${opColor};">${op}</span>
                        <span class="sub-box${rightTruthCls}">${rightDisplay}</span>
                    </div>
                `;
            } else {
                const genericCls = item.generic ? 'generic-hyp' : '';
                const label = Model.formatExpr(ast);
                const truthCls = this.getTruthConstClass(label);
                const displayLabel = this.isEtchPickerActive()
                    ? this.renderSubExprWithClarify(ast, '', 0, null)
                    : (truthCls ? label : this.renderFormulaHTML(ast));
                wrapper.innerHTML = `
                    <div class="prop-box bezel-assumption ${genericCls}${truthCls}"
                         draggable="${bezelLocked ? 'false' : 'true'}"
                         data-bezel-idx="${idx}"
                         ondragstart="Controller.dragFromBezel(event, ${idx})"
                         ondragend="Controller.endBezelDrag()"
                         title="${bezelLocked ? 'Outer bezel sealed while recording' : 'Drag from the outer bezel into the inner workspace'}">
                        ${displayLabel}
                    </div>
                `;
            }

            const node = wrapper.firstElementChild;
            if (node) tray.appendChild(node);
        });

        const badge = document.createElement('div');
        badge.className = 'layer-breadcrumb pop-anim';
        const topGoalKind = topFrame?.goal ? Model.parseExpr(topFrame.goal).kind : null;
        const labelGoalKind = goalLabel ? Model.parseExpr(goalLabel).kind : null;
        const isInnerSanctum = Boolean(
            topFrame &&
            (topFrame.kind === 'conjunction' ||
             topFrame.kind === 'disjunction' ||
             topGoalKind === 'conjunction' ||
             topGoalKind === 'disjunction' ||
             labelGoalKind === 'conjunction' ||
             labelGoalKind === 'disjunction')
        );
        container.classList.toggle('inner-sanctum', isInnerSanctum);

        if (topFrame && topFrame.kind === 'disjunction-elim') {
            const splitIcon = topFrame.entrySpell === 'cleave' ? '⚔️ CLEAVING' : '🔱 SPLITTING';
            badge.innerHTML = `${splitIcon} ${topFrame.cases.join(' ∨ ')}`;
        } else if (topFrame && topFrame.recordLemma && !topFrame.recordedMinted) {
            const previewDef = Model.createRecordedPotion(
                topFrame.recordedPremises || [],
                topFrame.recordedGoal || goalLabel
            );
            const hasPremises = previewDef.premises.length > 0;
            const premisesHTML = hasPremises
                ? `<div class="mini-col recording-mini-premises">${previewDef.premises.map(p => this.renderMiniPattern(p, false)).join('')}</div>`
                : '';
            badge.classList.add('recording-potion-badge');
            badge.innerHTML = `
                <span class="recording-badge-label">⏺️ RECORDING</span>
                <div class="recording-mini-potion-card">
                    ${premisesHTML}
                    <span class="mini-turnstile">⊢</span>
                    ${this.renderMiniPattern(previewDef.conclusion, true)}
                </div>
            `;
        } else if (isInnerSanctum) {
            badge.innerHTML = `🏛️ INNER SANCTUM: ${goalLabel}`;
        } else if (topFrame && topFrame.kind === 'claim') {
            badge.innerHTML = `❗ CLAIMING ${goalLabel}`;
        } else {
            badge.innerHTML = `🔨 CRAFTING ${goalLabel}`;
        }

        const exitBtn = document.createElement('button');
        exitBtn.className = 'bezel-exit-btn';
        exitBtn.textContent = '← Back';
        exitBtn.title = 'Return to the previous layer and refund the entry spell';
        exitBtn.onclick = () => Controller.cancelInceptLayer();

        const rightControls = document.createElement('div');
        rightControls.className = 'bezel-right-controls';
        rightControls.appendChild(badge);
        rightControls.appendChild(exitBtn);

        topBar.appendChild(tray);
        topBar.appendChild(rightControls);
        container.appendChild(topBar);
    },

    addSpellButton(spellId) {
        const def = DATA.SPELLS[spellId];
        const slots = document.getElementById('spellSlots');
        const btn = document.createElement('button');
        btn.className = 'spell-btn pop-anim';
        btn.dataset.spell = spellId;
        btn.title = def.hint;
        btn.innerHTML = `<span>${def.icon}</span><span>${def.name}</span>`;
        btn.onclick = () => Controller.castSpell(spellId);
        slots.appendChild(btn);
    },

    updateSpellAvailability() {
        const { currentGoal, armedSpell } = Model.state;
        document.querySelectorAll('.spell-btn').forEach(btn => {
            const spellId = btn.dataset.spell;
            const maxUses = Model.getSpellMaxUses(spellId);
            const remaining = Model.getRemainingSpellUses(spellId);
            const disabledByLevel = Model.isSpellDisabled(spellId);
            if (disabledByLevel && Model.state.armedSpell === spellId) {
                Model.state.armedSpell = null;
            }
            btn.classList.toggle('disabled', disabledByLevel);
            btn.classList.toggle('level-disabled', disabledByLevel);
            btn.classList.toggle('armed', Model.state.armedSpell === spellId);

            let badge = btn.querySelector('.spell-uses-badge');
            if (maxUses !== null && maxUses > 0) {
                if (!badge) {
                    badge = document.createElement('span');
                    badge.className = 'spell-uses-badge';
                    btn.appendChild(badge);
                }
                badge.textContent = `×${remaining}`;
                badge.classList.toggle('depleted', remaining <= 0);
            } else if (badge) {
                badge.remove();
            }
        });

        const indicator = document.getElementById('spellArmedIndicator');
        const spellsBar = document.getElementById('spellsBar');
        const armedDef = Model.state.armedSpell ? DATA.SPELLS[Model.state.armedSpell] : null;
        if (indicator && spellsBar) {
            if (armedDef) {
                indicator.textContent = `${armedDef.icon} ${armedDef.name}`;
                indicator.classList.remove('hidden');
                spellsBar.classList.add('has-armed');
            } else {
                indicator.textContent = '';
                indicator.classList.add('hidden');
                spellsBar.classList.remove('has-armed');
            }
        }

        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        const isInConjLayer = topFrame && topFrame.kind === 'conjunction';
        const isInDisjLayer = topFrame && topFrame.kind === 'disjunction';
        const isCraftArmed =
            (Model.state.armedSpell === 'incept' && !Model.isSpellDisabled('incept'));
        const isRecordArmed =
            (Model.state.armedSpell === 'record' && !Model.isSpellDisabled('record') && DATA.SPELLS.record.canCast());
        const isClarifyArmed = Model.state.armedSpell === 'clarify' && !Model.isSpellDisabled('clarify');
        const selectedClarifyDef = isClarifyArmed ? Model.state.selectedClarifyDef : null;
        const activeClarifyDef = this.getActiveClarifyDef();
        const clarifyRenderSig = activeClarifyDef ? activeClarifyDef.id : '';
        if (this._lastClarifyRenderSig !== clarifyRenderSig) {
            this._lastClarifyRenderSig = clarifyRenderSig;
            this.renderLevelHeader(Model.state.currentLevelId);
            if (isInDisjLayer) {
                this.renderDisjunctionDoors(topFrame.goals, topFrame.solvedGoals);
            } else if (isInConjLayer) {
                this.updateGoalDisplay(topFrame.goal, topFrame.solvedGoals);
            } else {
                this.updateGoalDisplay(currentGoal);
            }
            if (topFrame && topFrame.kind === 'disjunction-elim') {
                [0, 1].forEach(bIdx => {
                    const bDesktop = document.getElementById(`assumptionsColumn-${bIdx}`);
                    if (bDesktop) this.renderWorkspaceItems(bDesktop, Model.getActiveItems(bIdx));
                });
            } else {
                const desktop = document.getElementById('assumptionsColumn');
                if (desktop) this.renderWorkspaceItems(desktop, Model.getActiveItems());
            }
        }

        const isGoalTarget =
            !isInConjLayer && !isInDisjLayer && (
            (isCraftArmed && DATA.SPELLS.incept.canCast(currentGoal)) ||
            isRecordArmed ||
            this.isDirectClarifyMatch(currentGoal, activeClarifyDef));
        const goalDisplay = document.getElementById('goalDisplay');
        if (goalDisplay) {
            goalDisplay.classList.toggle('craft-target', isGoalTarget);
        }
        document.querySelectorAll('#goalDisplay .subgoal-chip').forEach(chip => {
            const idx = Number(chip.dataset.subgoalIdx);
            const subExpr = isInConjLayer ? topFrame.goals[idx] : null;
            const canTargetChip = Boolean(
                isInConjLayer &&
                subExpr &&
                !topFrame.solvedGoals.has(subExpr) &&
                ((isCraftArmed && Model.canCraftExpr(subExpr)) ||
                 isRecordArmed ||
                 this.isDirectClarifyMatch(subExpr, activeClarifyDef))
            );
            chip.classList.toggle('craft-target', canTargetChip);
        });
        [0, 1].forEach(idx => {
            const disjLintel = document.getElementById(`disjGoalDisplay-${idx}`);
            if (!disjLintel) return;
            const subExpr = isInDisjLayer ? topFrame.goals[idx] : null;
            const canTargetDisj = Boolean(
                isInDisjLayer &&
                subExpr &&
                !topFrame.solvedGoals.has(subExpr) &&
                ((isCraftArmed && Model.canCraftExpr(subExpr)) ||
                 isRecordArmed ||
                 this.isDirectClarifyMatch(subExpr, activeClarifyDef))
            );
            disjLintel.classList.toggle('craft-target', canTargetDisj);
        });
        [0, 1].forEach(idx => {
            const branchGoal = document.getElementById(`goalDisplay-${idx}`);
            if (branchGoal) branchGoal.classList.toggle('craft-target', isGoalTarget);
        });

        document.querySelectorAll('.desktop-space .desktop-item').forEach(box => {
            const item = Model.findItemById(box.dataset.itemId);
            if (!item) return;
            const isContradictionTarget = Model.state.armedSpell === 'contradiction' && Model.exprEquals(item.expr, 'False');
            const isClarifyTarget = this.isDirectClarifyMatch(item.expr, activeClarifyDef);
            box.classList.toggle('craft-target', isContradictionTarget || isClarifyTarget);
        });

        const isFocusArmed = Model.state.armedSpell === 'focus' && !Model.isSpellDisabled('focus');
        document.querySelectorAll('.desktop-space .nested-container.desktop-item[data-kind="conjunction"] .sub-box').forEach(sub => {
            sub.classList.toggle('focus-target', isFocusArmed);
        });

        const isSplitArmed = Model.state.armedSpell === 'split' && !Model.isSpellDisabled('split');
        const isCleaveArmed = Model.state.armedSpell === 'cleave' && !Model.isSpellDisabled('cleave');
        const isClaimArmed = Model.state.armedSpell === 'claim' && !Model.isSpellDisabled('claim');
        document.querySelectorAll('.desktop-space .nested-container.desktop-item[data-kind="disjunction"]').forEach(disj => {
            disj.classList.toggle('split-target', isSplitArmed);
        });

        const isReformulateArmed = Model.state.armedSpell === 'reformulate' && !Model.isSpellDisabled('reformulate');
        const reformulateTarget = isReformulateArmed ? Model.state.reformulateTarget : null;
        const reformulateSig = `${isReformulateArmed}:${reformulateTarget || ''}`;
        if (this._lastReformulateRenderSig !== reformulateSig) {
            this._lastReformulateRenderSig = reformulateSig;
            if (Model.state.activeDeployedPotion) {
                this.renderDeployedPotion(Model.state.activeDeployedPotion);
                this.renderPotionBindings();
            }
            if (Model.state.currentLevelId) {
                this.renderLevelHeader(Model.state.currentLevelId);
            }
        }
        const hasUnboundPotionVars = Boolean(
            DATA.POTIONS[Model.state.activeDeployedPotion] &&
            Controller.arePotionPremisesSatisfied() &&
            Model.hasUnboundConclusionVars(DATA.POTIONS[Model.state.activeDeployedPotion].conclusion)
        );
        this.setFloorNamesInteractive(hasUnboundPotionVars || isCleaveArmed || isClaimArmed);

        const defsLegend = document.getElementById('floorDefinitionsLegend');
        if (defsLegend) {
            defsLegend.classList.toggle('defs-active', isClarifyArmed);
            defsLegend.querySelectorAll('.floor-name-tag').forEach(tag => {
                const isSelected = Boolean(selectedClarifyDef && tag.dataset.defId === selectedClarifyDef);
                tag.classList.toggle('split-target', isClarifyArmed && !isSelected);
                tag.classList.toggle('is-selected', isSelected);
                tag.style.cursor = isClarifyArmed ? 'pointer' : '';
                tag.style.pointerEvents = isClarifyArmed ? 'auto' : '';
            });
        }

        document.querySelectorAll('#floorLegendStack .floor-lexicon-row .floor-name-tag').forEach(tag => {
            const name = tag.dataset.name;
            const isCustomDef = Boolean(name && Model.state.definitions && Object.prototype.hasOwnProperty.call(Model.state.definitions, name));
            const isClarifyNameSelectable = isClarifyArmed && isCustomDef;
            const isSelected = Boolean(isClarifyNameSelectable && selectedClarifyDef === `custom:${name}`);
            const clickable = isCleaveArmed || isClaimArmed || isClarifyNameSelectable;
            tag.classList.toggle('split-target', (isCleaveArmed || isClaimArmed || isClarifyNameSelectable) && !isSelected);
            tag.classList.toggle('is-selected', isSelected);
            tag.style.cursor = clickable ? 'pointer' : '';
            tag.style.pointerEvents = clickable ? 'auto' : '';
        });

        const pendingSplit = Boolean(Controller.pendingDisjunctionSplit);
        document.querySelectorAll('#exitDoorsContainer .door-column').forEach(col => {
            col.classList.toggle('split-door-choice', pendingSplit);
        });
    },

    formatInnerSanctumGoal(goalExpr) {
        if (!goalExpr) return '';
        const ast = Model.parseExpr(goalExpr);
        if (!ast) return `prove ${goalExpr}`;

        const formatOperand = (node) => {
            const text = Model.formatExpr(node);
            return ['conjunction', 'disjunction', 'implication', 'biimplication'].includes(node.kind)
                ? `(${text})`
                : text;
        };

        if (ast.kind === 'conjunction') {
            return `prove ${formatOperand(ast.left)} and ${formatOperand(ast.right)}`;
        }
        if (ast.kind === 'disjunction') {
            return `prove ${formatOperand(ast.left)} or ${formatOperand(ast.right)}`;
        }
        return `prove ${Model.formatExpr(ast)}`;
    },

    resolveHint(hintOrId, params = {}) {
        if (!hintOrId) return '';
        const entry = DATA.HINTS?.[hintOrId];
        if (typeof entry === 'function') {
            const resolved = entry(params);
            if (params?.goal && typeof resolved === 'string' && /^Inner sanctum:\s*prove\b/i.test(resolved)) {
                return `Inner sanctum: ${this.formatInnerSanctumGoal(params.goal)}.`;
            }
            return resolved;
        }
        if (typeof entry === 'string') return entry;
        const text = String(hintOrId);
        const match = text.match(/^Inner sanctum:\s*prove\s+(.+?)\.?$/i);
        if (match) {
            return `Inner sanctum: ${this.formatInnerSanctumGoal(match[1])}.`;
        }
        return text;
    },

    buildHintPagerHTML(total, activeIdx) {
        if (total <= 1) return '';
        return `
            <div class="level-hint-pager" onclick="event.stopPropagation()">
                <span class="level-hint-counter">${activeIdx + 1}/${total}</span>
                <button type="button" class="level-hint-next-btn" onclick="View.cycleHint(event)" title="Next hint" aria-label="Next hint">▸</button>
            </div>
        `;
    },

    syncHintPager(stack) {
        if (!stack) return;
        const items = Array.from(stack.querySelectorAll('.level-hint'));
        const existingPager = stack.querySelector('.level-hint-pager');
        if (existingPager) existingPager.remove();

        if (items.length === 0) {
            delete stack.dataset.hintIndex;
            return;
        }

        let idx = Number.parseInt(stack.dataset.hintIndex ?? '0', 10);
        if (!Number.isFinite(idx) || idx < 0 || idx >= items.length) {
            idx = 0;
        }
        stack.dataset.hintIndex = String(idx);

        items.forEach((el, i) => {
            el.classList.toggle('is-active-hint', i === idx);
        });

        if (items.length > 1) {
            stack.insertAdjacentHTML('beforeend', this.buildHintPagerHTML(items.length, idx));
        }
    },

    cycleHint(event) {
        if (event) event.stopPropagation();
        const stack = document.getElementById('levelHintsStack') || document.querySelector('.level-hints-stack');
        if (!stack) return;
        const items = Array.from(stack.querySelectorAll('.level-hint'));
        if (items.length <= 1) return;

        const cur = Number.parseInt(stack.dataset.hintIndex ?? '0', 10) || 0;
        const nextIdx = (cur + 1) % items.length;
        stack.dataset.hintIndex = String(nextIdx);
        this.syncHintPager(stack);

        const activeEl = items[nextIdx];
        if (activeEl) {
            activeEl.classList.remove('pop-anim');
            void activeEl.offsetWidth;
            activeEl.classList.add('pop-anim');
        }
    },

    renderHintStackHTML(hints = []) {
        const itemsHTML = hints
            .map((h, idx) => {
                const entry = typeof h === 'string'
                    ? (DATA.HINTS?.[h] ? { id: h, text: this.resolveHint(h), solved: false } : { text: h, solved: false })
                    : { ...h, text: h.text ?? this.resolveHint(h.id, h.params) };
                const solvedCls = entry.solved ? ' solved' : '';
                const activeCls = idx === 0 ? ' is-active-hint' : '';
                const idAttr = entry.id ? ` data-hint-id="${entry.id}"` : '';
                return `<div class="level-hint${solvedCls}${activeCls} pop-anim"${idAttr}>${entry.text}</div>`;
            })
            .join('');
        const pagerHTML = this.buildHintPagerHTML(hints.length, 0);
        return `<div class="level-hints-stack" id="levelHintsStack" data-hint-index="0">${itemsHTML}${pagerHTML}</div>`;
    },

    ensureHintStack() {
        const legendStack = document.getElementById('floorLegendStack');
        const host = legendStack || document.getElementById('innerWorld') || document.getElementById('assumptionsColumn');
        if (!host) return null;
        let stack = host.querySelector('.level-hints-stack');
        if (!stack) {
            stack = document.createElement('div');
            stack.className = 'level-hints-stack';
            stack.id = 'levelHintsStack';
            stack.dataset.hintIndex = '0';
            if (legendStack) legendStack.insertAdjacentElement('afterbegin', stack);
            else host.insertAdjacentElement('afterbegin', stack);
        }
        return stack;
    },

    clearHint(hintId = null) {
        const stack = document.getElementById('levelHintsStack') || document.querySelector('.level-hints-stack');
        if (!stack) return;
        if (hintId) {
            const target = stack.querySelector(`.level-hint[data-hint-id="${hintId}"]`);
            if (target && !target.classList.contains('solved')) target.remove();
            this.syncHintPager(stack);
            return;
        }
        stack.querySelectorAll('.level-hint:not(.solved)').forEach(el => el.remove());
        stack.dataset.hintIndex = '0';
        this.syncHintPager(stack);
    },

    addHint(textOrId, { id = null, solved = false, params = {} } = {}) {
        const stack = this.ensureHintStack();
        if (!stack) return;
        const resolvedId = id || (DATA.HINTS?.[textOrId] ? textOrId : null);
        const text = this.resolveHint(textOrId, params);
        if (!text) return;
        let hintEl = resolvedId ? stack.querySelector(`.level-hint[data-hint-id="${resolvedId}"]`) : null;
        if (!hintEl) {
            hintEl = document.createElement('div');
            hintEl.className = 'level-hint';
            if (resolvedId) hintEl.dataset.hintId = resolvedId;
            stack.appendChild(hintEl);
        }
        hintEl.innerText = text;
        hintEl.classList.toggle('solved', Boolean(solved));

        const items = Array.from(stack.querySelectorAll('.level-hint'));
        const targetIdx = items.indexOf(hintEl);
        if (targetIdx >= 0) {
            stack.dataset.hintIndex = String(targetIdx);
        }
        this.syncHintPager(stack);

        hintEl.classList.remove('pop-anim');
        void hintEl.offsetWidth;
        hintEl.classList.add('pop-anim');
    },

    setHintById(hintId, { solved = false, params = {} } = {}) {
        this.clearHint();
        this.addHint(hintId, { id: hintId, solved, params });
    },

    setHintText(text, solved = false) {
        this.clearHint();
        this.addHint(text, { solved });
    },

    setHints(hints = []) {
        const stack = this.ensureHintStack();
        if (!stack) return;
        stack.innerHTML = '';
        hints.forEach(h => {
            if (typeof h === 'string') this.addHint(h);
            else this.addHint(h.text ?? h.id, { id: h.id || null, solved: Boolean(h.solved), params: h.params || {} });
        });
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
    },

    transportConclusionToDesktop(label, spawnCallbacks) {
        const conclusionEl = document.getElementById('potionConclusion');
        const deployed = document.getElementById('deployedPotion');

        if (conclusionEl) conclusionEl.classList.add('brewed');
        if (deployed) this.spawnBrewBubbles(deployed);

        const startRect = conclusionEl ? conclusionEl.getBoundingClientRect() : null;
        const callbacks = Array.isArray(spawnCallbacks) ? spawnCallbacks : [spawnCallbacks];

        setTimeout(() => {
            Controller.resetDeployedPotion();
            callbacks.forEach(cb => {
                const createdEl = cb();
                if (!createdEl) return;

                if (startRect) {
                    const endRect = createdEl.getBoundingClientRect();
                    createdEl.style.opacity = '0';

                    const flyer = document.createElement('div');
                    flyer.className = 'flying-conclusion';
                    flyer.innerText = label;
                    flyer.style.left = `${startRect.left}px`;
                    flyer.style.top = `${startRect.top}px`;
                    document.body.appendChild(flyer);

                    flyer.getBoundingClientRect();
                    flyer.style.left = `${endRect.left}px`;
                    flyer.style.top = `${endRect.top}px`;
                    flyer.style.transform = 'scale(1.06)';

                    setTimeout(() => {
                        flyer.remove();
                        createdEl.style.opacity = '1';
                        createdEl.classList.remove('pop-anim');
                        void createdEl.offsetWidth;
                        createdEl.classList.add('pop-anim');
                        this.spawnBrewBubbles(createdEl);
                    }, 440);
                } else {
                    this.spawnBrewBubbles(createdEl);
                }
            });
        }, 450);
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

    isEtchPickerActive() {
        return Boolean(Controller.etchPicking);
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
        return `<span class="etch-pickable" data-etch-expr="${escExpr}" title="Click to pick ${escExpr}">${html}</span>`;
    },

    refreshEtchPickTargets() {
        const container = document.getElementById('gameContainer');
        if (container) {
            container.classList.toggle('etch-picking-active', this.isEtchPickerActive());
        }
        let banner = document.getElementById('etchPickerBanner');
        if (this.isEtchPickerActive()) {
            if (!banner && container) {
                banner = document.createElement('div');
                banner.id = 'etchPickerBanner';
                banner.className = 'etch-picker-banner';
                banner.innerHTML = `🎯 Click any formula in the room to pick it <button type="button" onclick="Controller.cancelEtchPicker()">Cancel (Esc)</button>`;
                container.appendChild(banner);
            }
        } else {
            banner?.remove();
        }
        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        if (topFrame && topFrame.kind === 'disjunction') {
            this.renderDisjunctionDoors(topFrame.goals, topFrame.solvedGoals);
        } else if (topFrame && topFrame.kind === 'conjunction') {
            this.updateGoalDisplay(topFrame.goal, topFrame.solvedGoals);
        } else if (Model.state.currentGoal) {
            this.updateGoalDisplay(Model.state.currentGoal);
        }
        if (topFrame && topFrame.kind === 'disjunction-elim') {
            [0, 1].forEach(bIdx => {
                const bDesktop = document.getElementById(`assumptionsColumn-${bIdx}`);
                if (bDesktop) this.renderWorkspaceItems(bDesktop, Model.getActiveItems(bIdx));
            });
        } else {
            const desktop = document.getElementById('assumptionsColumn');
            if (desktop) this.renderWorkspaceItems(desktop, Model.getActiveItems());
        }
        if (container && topFrame && Array.isArray(topFrame.outerItems)) {
            this.renderBezelAssumptions(container, topFrame.outerItems, Model.state.proofStack.length, topFrame.goal);
        }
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
            const res = this.wrapEtchPickTarget(matched, ast);
            return wrapOwnClarifiedBox ? `<span class="formula-subpill${boxCls}">${res}${boxBtn}</span>` : res;
        }
        if (ast.kind === 'atom') {
            const matched = isDirectMatch
                ? `<span class="clarify-subtarget craft-target" data-clarify-path="${pathPrefix}">${ast.name}</span>`
                : ast.name;
            const res = this.wrapEtchPickTarget(matched, ast);
            return wrapOwnClarifiedBox ? `<span class="formula-subpill${boxCls}">${res}${boxBtn}</span>` : res;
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
        return this.wrapEtchPickTarget(matched, ast);
    },

    renderDisjunctionDoors(goals, solvedSet) {
        const rightCol = document.getElementById('rightGoalColumn');
        const goalDisplay = document.getElementById('goalDisplay');
        const doorsContainer = document.getElementById('exitDoorsContainer');
        if (!doorsContainer) return;

        if (goalDisplay) goalDisplay.classList.add('hidden');
        if (rightCol) rightCol.classList.add('dual-door-mode');
        doorsContainer.classList.add('dual-doors');
        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        const goalAsts = topFrame?.goalAsts || [];
        doorsContainer.innerHTML = goals.map((g, idx) => {
            const isUnlocked = solvedSet && solvedSet.has(g);
            const unlockedCls = isUnlocked ? ' unlocked' : '';
            const rawSubAst = Model.parseExpr(goalAsts[idx] || g);
            const hasRoot = Boolean(rawSubAst.clarifiedFrom);
            const showOrig = Boolean(hasRoot && rawSubAst.clarifiedView === 'original');
            const displayG = Model.buildDisplayedAst(rawSubAst);
            const clarifyCls = hasRoot ? ` clarified${showOrig ? ' showing-original' : ''}` : '';
            const toggleBtn = hasRoot
                ? `<button type="button" class="clarify-toggle-btn goal-clarify-toggle" onclick="Controller.toggleSubgoalSubClarify(event, ${idx}, '')" title="${showOrig ? 'Show clarified form' : 'Show original form'}">⇄</button>`
                : '';
            const subToggleFn = (p) => `Controller.toggleSubgoalSubClarify(event, ${idx}, '${p}')`;
            const clickAttr = isUnlocked ? `onclick="Controller.exitInceptLayer()"` : '';
            return `
                <div class="door-column" id="disjDoorCol-${idx}">
                    <div class="goal-display mini-door-lintel${unlockedCls}${clarifyCls}" id="disjGoalDisplay-${idx}" onclick="Controller.handleDisjunctionGoalClick(event, ${idx})">
                        <span class="goal-display-header">GOAL${toggleBtn}</span>
                        <div class="goal-label">${this.renderGoalTokensHTML(displayG, '', false, subToggleFn, hasRoot)}</div>
                    </div>
                    <div class="door-frame mini-door${unlockedCls}" id="exitDoor-${idx}" ${clickAttr}>
                        <div class="door-panel">
                            <div class="door-lock">
                                <div class="lock-shackle"></div>
                                <div class="lock-body"></div>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
        this.applyAdaptivePropWrapping(doorsContainer);
    },

    renderDualInsetWorlds(container, frame) {
        container.innerHTML = `
            <div class="dual-inset-stack" id="dualInsetStack">
                ${frame.cases.map((hyp, idx) => `
                    <div class="inner-world dual-branch-world" id="innerWorld-${idx}" data-branch="${idx}"
                         ondragenter="Controller.allowDesktopMove(event)"
                         ondragover="Controller.allowDesktopMove(event)"
                         ondragleave="Controller.leaveDesktopMembrane(event)"
                         ondrop="Controller.dropOnDesktop(event)">
                        <div class="desktop-space" id="assumptionsColumn-${idx}"
                             data-branch="${idx}"
                             ondragenter="Controller.allowDesktopMove(event)"
                             ondragover="Controller.allowDesktopMove(event)"
                             ondragleave="Controller.leaveDesktopMembrane(event)"
                             ondrop="Controller.dropOnDesktop(event)">
                        </div>
                        <div class="column right compact-branch-col" id="rightGoalColumn-${idx}">
                            <div class="goal-display compact-lintel" id="goalDisplay-${idx}" onclick="Controller.handleGoalClick(${idx})">
                                <span class="goal-display-header">GOAL</span>
                                ${this.renderGoalHTML(frame.goal)}
                            </div>
                            <div class="door-frame compact-door" id="exitDoor-${idx}">
                                <div class="door-panel">
                                    <div class="door-lock left-lock" id="branchDoorLock-${idx}-0">
                                        <div class="lock-shackle"></div>
                                        <div class="lock-body"></div>
                                    </div>
                                    <div class="door-lock" id="branchDoorLock-${idx}-1">
                                        <div class="lock-shackle"></div>
                                        <div class="lock-body"></div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                `).join('')}
                <svg class="mirror-doors-overlay" id="mirrorDoorsOverlay" aria-hidden="true"></svg>
                ${this.renderLevelNamesHTML()}
            </div>
        `;
        this.renderMirrorDoorLink();
        requestAnimationFrame(() => this.renderMirrorDoorLink());

        if (this._mirrorResizeObserver) {
            this._mirrorResizeObserver.disconnect();
            this._mirrorResizeObserver = null;
        }
        const stack = document.getElementById('dualInsetStack');
        if (stack && typeof ResizeObserver !== 'undefined') {
            this._mirrorResizeObserver = new ResizeObserver(() => this.renderMirrorDoorLink());
            this._mirrorResizeObserver.observe(stack);
        }
    },

    renderMirrorDoorLink() {
        const stack = document.getElementById('dualInsetStack');
        const svg = document.getElementById('mirrorDoorsOverlay');
        const lock00 = document.getElementById('branchDoorLock-0-0');
        const lock01 = document.getElementById('branchDoorLock-0-1');
        const lock10 = document.getElementById('branchDoorLock-1-0');
        const lock11 = document.getElementById('branchDoorLock-1-1');
        if (!stack || !svg || !lock00 || !lock01 || !lock10 || !lock11) return;

        const layoutCenterInStack = (el) => {
            let x = el.offsetWidth * 0.5;
            let y = el.offsetHeight * 0.5;
            let curr = el;
            while (curr && curr !== stack) {
                x += curr.offsetLeft;
                y += curr.offsetTop;
                const parent = curr.offsetParent;
                if (!parent) break;
                if (parent !== stack) {
                    x += parent.clientLeft || 0;
                    y += parent.clientTop || 0;
                }
                curr = parent;
            }
            return { x, y };
        };

        const width = stack.offsetWidth;
        const height = stack.offsetHeight;
        if (!width || !height) return;

        const p00 = layoutCenterInStack(lock00);
        const p01 = layoutCenterInStack(lock01);
        const p10 = layoutCenterInStack(lock10);
        const p11 = layoutCenterInStack(lock11);

        svg.setAttribute('viewBox', `0 0 ${width} ${height}`);

        const strands = [
            { start: p00, end: p10, bow: -24, color: '#74b9ff', width: 2,   dash: '6 10', rev: false, dur: '2.2s' },
            { start: { x: (p00.x + p01.x) * 0.5, y: (p00.y + p01.y) * 0.5 },
              end:   { x: (p10.x + p11.x) * 0.5, y: (p10.y + p11.y) * 0.5 },
              bow: 0, color: '#55efc4', width: 2.2, dash: '8 8', rev: true, dur: '1.9s' },
            { start: p01, end: p11, bow: 24,  color: '#a29bfe', width: 2,   dash: '6 10', rev: false, dur: '2.5s' }
        ];

        const pathsHTML = strands.map((s, idx) => {
            const cx = (s.start.x + s.end.x) * 0.5 + s.bow;
            const cy = (s.start.y + s.end.y) * 0.5;
            const d = `M ${s.start.x.toFixed(1)} ${s.start.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${s.end.x.toFixed(1)} ${s.end.y.toFixed(1)}`;
            const pathId = `mirrorPath-${idx}`;
            const revCls = s.rev ? ' reverse' : '';
            const keyPoints = s.rev ? '1;0' : '0;1';
            return `
                <path d="${d}" class="mirror-beam-glow" stroke="${s.color}" stroke-width="6" />
                <path id="${pathId}" d="${d}" class="mirror-beam-strand${revCls}"
                      stroke="${s.color}" stroke-width="${s.width}" stroke-dasharray="${s.dash}" />
                <circle r="3" fill="#ffffff" opacity="0.9">
                    <animateMotion dur="${s.dur}" repeatCount="indefinite" keyPoints="${keyPoints}" keyTimes="0;1" calcMode="linear">
                        <mpath href="#${pathId}" />
                    </animateMotion>
                </circle>
            `;
        }).join('');

        const nodes = [p00, p01, p10, p11]
            .map(p => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="9" fill="url(#mirrorNodeGrad)" />`)
            .join('');

        svg.innerHTML = `
            <defs>
                <radialGradient id="mirrorNodeGrad">
                    <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95" />
                    <stop offset="45%" stop-color="#55efc4" stop-opacity="0.7" />
                    <stop offset="100%" stop-color="#74b9ff" stop-opacity="0" />
                </radialGradient>
            </defs>
            ${pathsHTML}
            ${nodes}
        `;
    },

    updateDualInsetDoors(solvedBranches) {
        const bothSolved = solvedBranches.size >= 2;
        document.getElementById('dualInsetStack')?.classList.toggle('mirrors-synced', bothSolved);
        for (let doorIdx = 0; doorIdx < 2; doorIdx++) {
            const door = document.getElementById(`exitDoor-${doorIdx}`);
            const lintel = document.getElementById(`goalDisplay-${doorIdx}`);
            if (!door) continue;

            for (let lockIdx = 0; lockIdx < 2; lockIdx++) {
                const lockEl = document.getElementById(`branchDoorLock-${doorIdx}-${lockIdx}`);
                if (lockEl) {
                    lockEl.classList.toggle('lock-open', solvedBranches.has(lockIdx));
                }
            }

            door.classList.toggle('unlocked', bothSolved);
            lintel?.classList.toggle('unlocked', bothSolved);
            door.onclick = bothSolved ? () => Controller.exitInceptLayer() : null;
        }
    },

    renderMiniPattern(pat, isConclusion = false, nested = false) {
        if (!pat) return '';
        const bg = isConclusion
            ? 'background: rgba(0, 98, 102, 0.5); border: 1px dashed #55efc4; color: #55efc4;'
            : 'background: transparent; border: 1px dashed #a29bfe; color: #a29bfe;';

        if (typeof pat === 'string') {
            const truthCls = this.getTruthConstClass(pat);
            return Model.isPatternConst(pat) ? `<span class="${truthCls.trim()}">${pat}</span>` : `<span>?${pat}</span>`;
        }
        if (pat.kind === 'const') {
            const truthCls = this.getTruthConstClass(pat.val);
            return nested
                ? `<span class="${truthCls.trim()}">${pat.val}</span>`
                : `<div class="mini-box${truthCls}">${pat.val}</div>`;
        }
        if (pat.kind === 'atom') {
            const label = Model.isPatternConst(pat.v) ? pat.v : `?${pat.v}`;
            const truthCls = Model.isPatternConst(pat.v) ? this.getTruthConstClass(pat.v) : '';
            return nested
                ? `<span class="${truthCls.trim()}">${label}</span>`
                : `<div class="mini-box mini-schema${truthCls}" style="${bg}">${label}</div>`;
        }
        if (pat.kind === 'negation') {
            const inner = this.renderMiniPattern(pat.operand, isConclusion, true);
            const isCompound = typeof pat.operand === 'object' &&
                (pat.operand.kind === 'implication' || pat.operand.kind === 'conjunction' || pat.operand.kind === 'disjunction' || pat.operand.kind === 'biimplication');
            const rendered = isCompound ? `¬(${inner})` : `¬${inner}`;
            return nested
                ? `<span>${rendered}</span>`
                : `<div class="mini-box mini-schema" style="${bg}">${rendered}</div>`;
        }

        const op = pat.kind === 'biimplication' ? '⇔'
            : pat.kind === 'implication' ? '→'
            : pat.kind === 'disjunction' ? '∨'
            : '∧';
        const opColor = pat.kind === 'biimplication' ? '#74b9ff'
            : pat.kind === 'implication' ? '#8c7ae6'
            : pat.kind === 'disjunction' ? '#fdcb6e'
            : '#00b894';
        const leftHTML = this.renderMiniPattern(pat.l, isConclusion, true);
        const rightHTML = this.renderMiniPattern(pat.r, isConclusion, true);

        if (nested) {
            return `<span class="mini-subpill">${leftHTML}<span style="color:${opColor}">${op}</span>${rightHTML}</span>`;
        }

        const style = isConclusion ? `style="${bg}"` : '';
        return `<div class="mini-container mini-schema" ${style}>${leftHTML}<span style="color:${opColor}">${op}</span>${rightHTML}</div>`;
    },

    formatSchemaPattern(pat) {
        if (!pat) return '';
        if (typeof pat === 'string') return Model.isPatternConst(pat) ? pat : `?${pat}`;
        if (pat.kind === 'const') return pat.val;
        if (pat.kind === 'atom') return Model.isPatternConst(pat.v) ? pat.v : `?${pat.v}`;
        if (pat.kind === 'negation') {
            return `¬${Model.formatCompoundSide(this.formatSchemaPattern(pat.operand))}`;
        }
        const op = pat.kind === 'biimplication' ? '⇔' : pat.kind === 'implication' ? '→' : pat.kind === 'disjunction' ? '∨' : '∧';
        return `${Model.formatCompoundSide(this.formatSchemaPattern(pat.l))} ${op} ${Model.formatCompoundSide(this.formatSchemaPattern(pat.r))}`;
    },

    isLongConclusion(pat) {
        if (!pat || typeof pat !== 'object') return false;
        const isNestedBinary = side =>
            side && typeof side === 'object' &&
            side.kind !== 'atom' && side.kind !== 'const' && side.kind !== 'negation';
        const isNestedCompound = isNestedBinary(pat.l) || isNestedBinary(pat.r);
        return isNestedCompound || this.formatSchemaPattern(pat).length > 12;
    },

    renderPotionCardInner(def) {
        const hasPremises = def.premises.length > 0;
        const isWideCard = this.isLongConclusion(def.conclusion) ||
        def.premises.some(p => this.isLongConclusion(p));
        const layoutCls = !hasPremises && isWideCard
            ? 'mini-layout axiom-layout'
            : hasPremises && isWideCard
            ? 'mini-layout stacked-rule-layout'
            : 'mini-layout';
        const codenameHTML = def.codename
            ? `<div class="potion-codename">${def.codename}</div>`
            : '';
        const premisesHTML = hasPremises
            ? `<div class="mini-col">${def.premises.map(p => this.renderMiniPattern(p, false)).join('')}</div>`
            : '';

        return `
            ${codenameHTML}
            <div class="${layoutCls}">
                ${premisesHTML}
                <span class="mini-turnstile">⊢</span>
                ${this.renderMiniPattern(def.conclusion, true)}
            </div>
        `;
    },

    renderBrewPattern(pat, isConclusion = false, nested = false) {
        if (!pat) return '';
        if (typeof pat === 'string') {
            if (Model.isPatternConst(pat)) {
                const truthCls = this.getTruthConstClass(pat);
                return `<span class="goal-token${truthCls}" draggable="true" ondragstart="Controller.dragSymbol(event, '${pat}')">${pat}</span>`;
            }
            const dropAttrs = isConclusion
                ? `class="schema-var conclusion-var-slot"
                   ondragover="Controller.allowDrop(event)"
                   ondragleave="Controller.leaveContainer(event)"
                   ondrop="Controller.dropOnConclusionVar(event, '${pat}')"`
                : `class="schema-var"`;
            return `<span ${dropAttrs} data-var="${pat}">?${pat}</span>`;
        }
        if (pat.kind === 'const') return pat.val;
        if (pat.kind === 'atom') return this.renderBrewPattern(pat.v, isConclusion, false);
        if (pat.kind === 'negation') {
            const inner = this.renderBrewPattern(pat.operand, isConclusion, true);
            const content = `¬${inner}`;
            return nested ? `<span class="formula-subpill">${content}</span>` : content;
        }

        const op = pat.kind === 'biimplication'
            ? `<span style="color:#74b9ff">⇔</span>`
            : pat.kind === 'implication'
            ? `<span style="color:#8c7ae6">→</span>`
            : pat.kind === 'disjunction'
            ? `<span style="color:#fdcb6e">∨</span>`
            : `<span style="color:#00b894">∧</span>`;
        const leftHTML = this.renderBrewPattern(pat.l, isConclusion, true);
        const rightHTML = this.renderBrewPattern(pat.r, isConclusion, true);
        const innerHTML = `${leftHTML}${op}${rightHTML}`;
        return nested ? `<span class="formula-subpill">${innerHTML}</span>` : innerHTML;
    },

    renderPotionBindings() {
        const deployed = document.getElementById('deployedPotion');
        if (!deployed) return;

        deployed.querySelectorAll('[data-var]').forEach(el => {
            const varName = el.dataset.var;
            if (Model.state.potionBindings[varName]) {
                const bound = Model.state.potionBindings[varName];
                el.innerText = Model.formatExpr(bound);
                el.classList.add('bound-var');
            }
        });
    },

    renderDungeonSwitcher() {
        const bar = document.getElementById('dungeonSwitcher');
        if (!bar) return;
        Model.ensureDefaultDungeon();
        const dungeons = Object.values(DATA.DUNGEONS).sort((a, b) => a.id - b.id);
        const currentId = Model.state.currentDungeon || 1;

        bar.innerHTML = dungeons.map(d => {
            const isActive = d.id === currentId;
            return isActive
                ? `<span class="dungeon-badge">${d.title}</span>`
                : `<button type="button" class="dungeon-link" onclick="Controller.switchDungeon(${d.id})">${d.title} →</button>`;
        }).join('');
    },

    renderGrimoireFolders() {
        const slots = document.getElementById('potionSlots');
        if (!slots) return;

        const currentDungeon = Model.state.currentDungeon || 1;
        const activeFolder = Model.state.activePotionFolder || currentDungeon;

        const grouped = {};
        for (const potionId of Model.state.unlockedPotions) {
            const def = DATA.POTIONS[potionId];
            if (!def) continue;
            const dId = def.dungeon || 1;
            (grouped[dId] = grouped[dId] || []).push(potionId);
        }

        const folderIds = Object.keys(grouped).map(Number).sort((a, b) => b - a);
        slots.innerHTML = '';

        if (folderIds.length > 1 || currentDungeon > 1) {
            const allTabs = Array.from(new Set([currentDungeon, ...folderIds])).sort((a, b) => b - a);
            const bar = document.createElement('div');
            bar.className = 'potion-folder-tabs';
            bar.innerHTML = allTabs.map(dId => {
                const label = DATA.DUNGEONS[dId]?.shortTitle || `Ch. ${dId}`;
                const isOpen = dId === activeFolder;
                const count = (grouped[dId] || []).length;
                return `
                    <button type="button"
                            class="potion-folder-tab${isOpen ? ' active' : ''}"
                            onclick="View.openPotionFolder(${dId})">
                        ${isOpen ? '📂' : '📁'} ${label} <span class="folder-count">(${count})</span>
                    </button>
                `;
            }).join('');
            slots.appendChild(bar);
        }

        const inertList = Model.getLevel()?.inertPotions || [];
        (grouped[activeFolder] || []).forEach(potionId => {
            const isActive = Model.state.activePotions.has(potionId) && !inertList.includes(potionId);
            this.appendSinglePotionCard(slots, potionId, isActive);
        });
    },

    openPotionFolder(dungeonId) {
        Model.state.activePotionFolder = dungeonId;
        this.renderGrimoireFolders();
    },

    appendSinglePotionCard(slots, potionId, active) {
        const def = DATA.POTIONS[potionId];
        if (!def) return;
        const potionEl = document.createElement('div');
        potionEl.className = active ? 'potion-card' : 'potion-card inert';
        potionEl.dataset.potion = potionId;
        potionEl.onclick = () => Controller.deployPotion(potionId);

        const premiseLabels = def.premises.map(p => this.formatSchemaPattern(p)).join(', ');
        const conclusionLabel = this.formatSchemaPattern(def.conclusion);
        potionEl.title = premiseLabels ? `${premiseLabels} ⊢ ${conclusionLabel}` : `⊢ ${conclusionLabel}`;
        potionEl.innerHTML = this.renderPotionCardInner(def);

        if (def.info) {
            const infoBtn = document.createElement('button');
            infoBtn.type = 'button';
            infoBtn.className = 'potion-info-btn';
            infoBtn.textContent = 'ⓘ';
            infoBtn.title = def.title ? `About: ${def.title}` : 'About this potion';
            infoBtn.onclick = (ev) => {
                ev.stopPropagation();
                this.showPotionInfoModal(potionId);
            };
            potionEl.appendChild(infoBtn);
        }

        const folderBar = slots.querySelector('.potion-folder-tabs');
        if (folderBar) {
            folderBar.insertAdjacentElement('afterend', potionEl);
        } else {
            slots.prepend(potionEl);
        }
        this.applyAdaptivePotionWrapping(potionEl);
    },

    addPotionCard(potionId, active) {
        const def = DATA.POTIONS[potionId];
        if (!def) return;
        Model.state.activePotionFolder = def.dungeon || Model.state.currentDungeon || 1;
        this.renderGrimoireFolders();

        const card = document.querySelector(`#potionSlots .potion-card[data-potion="${potionId}"]`);
        if (card) card.classList.add('pop-anim');
    },

    applyAdaptivePotionWrapping(rootEl) {
        if (!rootEl) return;
        const slots = document.getElementById('potionSlots');
        const maxInnerW = Math.max(116, (slots?.clientWidth || 164) - 24);

        rootEl.querySelectorAll('.mini-container').forEach(box => {
            box.classList.remove('stacked-vertical');
            const prevMaxW = box.style.maxWidth;
            box.style.maxWidth = 'none';
            const naturalW = box.scrollWidth || box.offsetWidth;
            box.style.maxWidth = prevMaxW;

            if (naturalW > maxInnerW) {
                box.classList.add('stacked-vertical');
            }
        });
    },

    promotePotionToTop(potionId) {
        const slots = document.getElementById('potionSlots');
        const card = slots?.querySelector(`.potion-card[data-potion="${potionId}"]`);
        if (!slots || !card) return;

        const folderBar = slots.querySelector('.potion-folder-tabs');
        if (folderBar) {
            folderBar.insertAdjacentElement('afterend', card);
        } else if (slots.firstElementChild !== card) {
            slots.prepend(card);
        }
        card.classList.remove('pop-anim');
        void card.offsetWidth;
        card.classList.add('pop-anim');
    },

    updatePotionAvailability(inertList = []) {
        const levelInertSet = new Set(inertList);
        document.querySelectorAll('.potion-card').forEach(card => {
            const potionId = card.dataset.potion;
            const isInert = levelInertSet.has(potionId) || !Model.state.activePotions.has(potionId);
            card.classList.toggle('inert', isInert);
        });
        this.updateCauldronAvailability();
    },

    updateCauldronAvailability() {
        const bar = document.querySelector('.brewing-bar');
        const label = bar?.querySelector('.brewing-bar-label');
        if (!bar || !label) return;

        const maxUses = Model.getCauldronMaxUses();
        const remaining = Model.getRemainingCauldronUses();
        const isDisabled = maxUses !== null && maxUses === 0;
        const isExhausted = maxUses !== null && remaining <= 0;

        bar.classList.toggle('cauldron-disabled', isDisabled);
        bar.classList.toggle('cauldron-exhausted', isExhausted);

        if (maxUses === null) {
            label.textContent = '⚗️ CAULDRON';
        } else if (maxUses === 0) {
            label.textContent = '⚗️ CAULDRON (OUT OF ORDER — NEEDS TIME TO REPAIR)';
        } else {
            label.textContent = `⚗️ CAULDRON (×${remaining})`;
        }
    },

    renderDeployedPotion(potionId) {
        const def = Model.getActivePotionDef() || DATA.POTIONS[potionId];
        const overlay = document.getElementById('potionOverlay');
        if (!def || !overlay) return;

        const isReformulateArmed = Model.state.armedSpell === 'reformulate' && !Model.isSpellDisabled('reformulate');
        const isCauldronSelected = isReformulateArmed && Model.state.reformulateTarget === 'cauldron';
        const isCauldronSelectable = isReformulateArmed && !isCauldronSelected;
        this._lastReformulateRenderSig = `${isReformulateArmed}:${isReformulateArmed ? (Model.state.reformulateTarget || '') : ''}`;
        const hasAnySatisfiedSlot = Object.keys(Model.state.potionBindings || {}).length > 0;
        const canUncurry = isCauldronSelected && !hasAnySatisfiedSlot && def.conclusion?.kind === 'implication';

        const renderConclusionInner = () => {
            if (canUncurry) {
                const antHTML = this.renderBrewPattern(def.conclusion.l, true, false);
                const consHTML = this.renderBrewPattern(def.conclusion.r, true, true);
                return `
                    <span class="reformulate-antecedent"
                          draggable="true"
                          title="Click or drag across ⊢ to move to premises"
                          onclick="Controller.handleReformulateAntecedentClick(event)"
                          ondragstart="Controller.dragReformulateAntecedent(event)">${antHTML}</span><span style="color:#8c7ae6">→</span>${consHTML}
                `;
            }
            return this.renderBrewPattern(def.conclusion, true);
        };

        const conclusionDropAttrs = isCauldronSelected
            ? `ondragover="Controller.allowReformulateDrop(event, 'curry')"
               ondragleave="Controller.leaveContainer(event)"
               ondrop="Controller.dropReformulateToConclusion(event)"`
            : '';

        const cauldronSelectAttrs = isCauldronSelectable
            ? `onclick="Controller.handleCauldronPotionCardClick(event)" title="Click to select this potion card for Reformulate"`
            : '';

        if (def.premises.length === 0) {
            const needsBinding = Model.hasUnboundConclusionVars(def.conclusion);
            const canReformulateEmpty = isCauldronSelected && def.conclusion?.kind === 'implication';
            const closeBtn = (needsBinding || canReformulateEmpty)
                ? `<button class="close-potion-btn" onclick="Controller.resetDeployedPotion()" title="Dismiss">×</button>`
                : '';
            const brewedCls = (needsBinding || canReformulateEmpty) ? '' : 'brewed';
            const emptyPremiseZoneHTML = canUncurry
                ? `<div class="potion-premises-zone empty-uncurry-zone"
                        id="potionPremisesZone"
                        ondragover="Controller.allowReformulateDrop(event, 'uncurry')"
                        ondragleave="Controller.leaveContainer(event)"
                        ondrop="Controller.dropReformulateToPremises(event)"></div>`
                : '';
            overlay.innerHTML = `
                <div class="deployed-potion brew-anim${isCauldronSelected ? ' reformulate-active' : ''}${isCauldronSelectable ? ' reformulate-selectable' : ''}" id="deployedPotion" ${cauldronSelectAttrs}>
                    ${closeBtn}
                    <div class="brew-equation">
                        ${emptyPremiseZoneHTML}
                        <span class="turnstile-symbol">⊢</span>
                        <div class="potion-conclusion-box ${brewedCls}" id="potionConclusion" ${conclusionDropAttrs}>
                            ${renderConclusionInner()}
                        </div>
                    </div>
                </div>
            `;
            return;
        }

        const slotsHTML = def.premises.map((pat, idx) => {
            const slotClass = pat.kind === 'atom' ? 'potion-slot' : 'potion-slot nested-slot';
            const reformulateAttrs = isCauldronSelected
                ? `draggable="true"
                   title="Click or drag across ⊢ to curry into conclusion"
                   onclick="Controller.handleReformulatePremiseClick(event, ${idx})"
                   ondragstart="Controller.dragReformulatePremise(event, ${idx})"`
                : '';
            return `
                <div class="${slotClass}${isCauldronSelected ? ' reformulate-target' : ''}" id="potionSlot-${idx}"
                     ${reformulateAttrs}
                     ondragover="Controller.allowDrop(event)"
                     ondragleave="Controller.leaveContainer(event)"
                     ondrop="Controller.dropOnPotionSlot(event, ${idx})">
                     ${this.renderBrewPattern(pat)}
                </div>
            `;
        }).join('');

        const premisesZoneAttrs = canUncurry
            ? `ondragover="Controller.allowReformulateDrop(event, 'uncurry')"
               ondragleave="Controller.leaveContainer(event)"
               ondrop="Controller.dropReformulateToPremises(event)"`
            : '';

        overlay.innerHTML = `
            <div class="deployed-potion brew-anim${isCauldronSelected ? ' reformulate-active' : ''}${isCauldronSelectable ? ' reformulate-selectable' : ''}" id="deployedPotion" ${cauldronSelectAttrs}>
                <button class="close-potion-btn" onclick="Controller.resetDeployedPotion()" title="Dismiss">×</button>
                <div class="brew-equation">
                    <div class="potion-slots-row potion-premises-zone" id="potionPremisesZone" ${premisesZoneAttrs}>${slotsHTML}</div>
                    <span class="turnstile-symbol">⊢</span>
                    <div class="potion-conclusion-box" id="potionConclusion" ${conclusionDropAttrs}>
                        ${renderConclusionInner()}
                    </div>
                </div>
            </div>
        `;

        const deployed = document.getElementById('deployedPotion');
        if (deployed) this.spawnBrewBubbles(deployed);
    },

    switchSidebarTab(tab = 'grimoire') {
        const hasGrimoire = Boolean(Model.state.grimoireCollected);
        const hasGuide = Boolean(Model.state.guideCollected);

        if (!hasGrimoire && hasGuide) tab = 'codex';
        this._sidebarTab = tab;
        const isCodex = tab === 'codex';

        const potionSlots = document.getElementById('potionSlots');
        const codexSlots = document.getElementById('codexSlots');
        const titleEl = document.getElementById('sidebarHeaderTitle');
        const tabGrimoireBtn = document.getElementById('tabGrimoireBtn');
        const tabCodexBtn = document.getElementById('tabCodexBtn');

        if (potionSlots) potionSlots.classList.toggle('hidden', !hasGrimoire || isCodex);
        if (codexSlots) codexSlots.classList.toggle('hidden', !hasGuide || !isCodex);
        if (titleEl) {
            titleEl.textContent = (!hasGrimoire && !hasGuide)
                ? ''
                : isCodex
                ? 'FIELD GUIDE'
                : 'POTIONS';
        }
        if (tabGrimoireBtn) {
            tabGrimoireBtn.classList.toggle('hidden', !hasGrimoire);
            tabGrimoireBtn.classList.toggle('active', hasGrimoire && !isCodex);
        }
        if (tabCodexBtn) {
            tabCodexBtn.classList.toggle('hidden', !hasGuide);
            tabCodexBtn.classList.toggle('active', hasGuide && isCodex);
        }

        if (!isCodex) {
            this._selectedCodexItem = null;
            document.querySelectorAll('.codex-item-btn').forEach(b => b.classList.remove('active'));
            const popover = document.getElementById('codexPopover');
            if (popover) popover.classList.add('hidden');
        }
    },

    renderCodexSidebar() {
        const sidebar = document.getElementById('grimoireSidebar');
        const codexSlots = document.getElementById('codexSlots');
        if (!sidebar || !codexSlots) return;

        let popover = document.getElementById('codexPopover');
        if (!popover) {
            popover = document.createElement('div');
            popover.className = 'codex-popover hidden';
            popover.id = 'codexPopover';
            sidebar.appendChild(popover);
        }

        const sectionsHTML = DATA.CODEX_CATEGORIES.map(cat => {
            const blocks = (DATA.CODEX[cat.id] || []).map(base => {
                if (Array.isArray(base.subcases)) {
                    const parentItem = Model.state.unlockedCodex.get(base.id);
                    const unlockedSubs = base.subcases
                        .map(s => Model.state.unlockedCodex.get(s.id))
                        .filter(Boolean);
                    if (parentItem) {
                        const isParentSelected =
                            this._selectedCodexItem?.catId === cat.id &&
                            this._selectedCodexItem?.id === parentItem.id;
                        const parentActiveCls = isParentSelected ? ' active' : '';
                        const parentUnreadCls = parentItem.unread ? ' unread' : '';
                        const subHTML = unlockedSubs.map(item => {
                            const isSelected =
                                this._selectedCodexItem?.catId === cat.id &&
                                this._selectedCodexItem?.id === item.id;
                            const activeCls = isSelected ? ' active' : '';
                            const unreadCls = item.unread ? ' unread' : '';
                            return `<button class="codex-item-btn codex-subcase-btn${activeCls}${unreadCls}" style="padding-left: 18px;" data-codex-id="${item.id}" onclick="View.selectCodexEntry('${cat.id}', '${item.id}', this)">↳ ${item.title}</button>`;
                        }).join('');
                        return `
                            <div class="codex-spell-group" style="display:flex; flex-direction:column; gap:4px; margin-top:2px;">
                                <button class="codex-item-btn${parentActiveCls}${parentUnreadCls}" data-codex-id="${parentItem.id}" onclick="View.selectCodexEntry('${cat.id}', '${parentItem.id}', this)">${parentItem.title}</button>
                                ${subHTML}
                            </div>
                        `;
                    }
                    if (!unlockedSubs.length) return '';
                    const subHTML = unlockedSubs.map(item => {
                        const isSelected =
                            this._selectedCodexItem?.catId === cat.id &&
                            this._selectedCodexItem?.id === item.id;
                        const activeCls = isSelected ? ' active' : '';
                        const unreadCls = item.unread ? ' unread' : '';
                        return `<button class="codex-item-btn codex-subcase-btn${activeCls}${unreadCls}" style="padding-left: 18px;" data-codex-id="${item.id}" onclick="View.selectCodexEntry('${cat.id}', '${item.id}', this)">↳ ${item.title}</button>`;
                    }).join('');
                    return `
                        <div class="codex-spell-group" style="display:flex; flex-direction:column; gap:4px; margin-top:2px;">
                            <div class="codex-spell-group-label" style="font-size:11px; font-weight:700; color:#a29bfe; padding:2px 6px 0; letter-spacing:0.3px;">${base.title}</div>
                            ${subHTML}
                        </div>
                    `;
                }
                const item = Model.state.unlockedCodex.get(base.id);
                if (!item) return '';
                const isSelected =
                    this._selectedCodexItem?.catId === cat.id &&
                    this._selectedCodexItem?.id === item.id;
                const activeCls = isSelected ? ' active' : '';
                const unreadCls = item.unread ? ' unread' : '';
                return `<button class="codex-item-btn${activeCls}${unreadCls}" data-codex-id="${item.id}" onclick="View.selectCodexEntry('${cat.id}', '${item.id}', this)">${item.title}</button>`;
            }).filter(Boolean);

            if (!blocks.length) return '';

            return `
                <div class="codex-section">
                    <div class="codex-section-label">${cat.label}</div>
                    <div class="codex-section-items">${blocks.join('')}</div>
                </div>
            `;
        }).join('');

        codexSlots.innerHTML = sectionsHTML || `<div class="codex-empty-msg">The Field Guide is empty.</div>`;
        this.updateCodexBadge();
        this.switchSidebarTab(this._sidebarTab || 'grimoire');
    },

    formatCodexSubcaseDisplayTitle(parentTitle, subTitle) {
        if (!parentTitle) return subTitle;
        const normalizedSub = (subTitle || '').trim();
        if (normalizedSub === 'Meaning') return parentTitle;
        if (normalizedSub === 'Proving' || normalizedSub === 'Using') {
            const baseWord = parentTitle.split(/\s|\(/)[0];
            if (baseWord === 'True' || baseWord === 'False') {
                return `${normalizedSub} ${parentTitle}`;
            }
            const article = /^[aeiou]/i.test(baseWord) ? 'an' : 'a';
            return `${normalizedSub} ${article} ${parentTitle}`;
        }
        return subTitle;
    },

    updateCodexBadge() {
        const tabCodexBtn = document.getElementById('tabCodexBtn');
        if (!tabCodexBtn) return;
        const hasUnread = [...Model.state.unlockedCodex.values()].some(e => e.unread);
        tabCodexBtn.classList.toggle('has-unread', hasUnread);
    },

    selectCodexEntry(catId, entryId, btnEl) {
        const popover = document.getElementById('codexPopover');
        const isSame =
            this._selectedCodexItem?.catId === catId &&
            this._selectedCodexItem?.id === entryId;

        document.querySelectorAll('.codex-item-btn').forEach(b => b.classList.remove('active'));

        if (isSame || !popover) {
            this._selectedCodexItem = null;
            if (popover) popover.classList.add('hidden');
            return;
        }

        const entry = Model.state.unlockedCodex.get(entryId);
        if (!entry) return;

        entry.unread = false;
        btnEl?.classList.remove('unread');
        if (entry.sharedRef) {
            for (const other of Model.state.unlockedCodex.values()) {
                if (other.sharedRef === entry.sharedRef && other.unread) {
                    other.unread = false;
                    document.querySelector(`#codexSlots .codex-item-btn[data-codex-id="${other.id}"]`)?.classList.remove('unread');
                }
            }
        }
        this.updateCodexBadge();

        this._selectedCodexItem = { catId, id: entryId };
        btnEl.classList.add('active');

        const popoverTitle = entry.parentTitle
            ? this.formatCodexSubcaseDisplayTitle(entry.parentTitle, entry.title)
            : entry.title;
        popover.innerHTML = `
            <div class="codex-popover-header">
                <span class="codex-popover-title">${popoverTitle}</span>
                <button class="codex-popover-close" onclick="View.selectCodexEntry('${catId}', '${entryId}', this)" title="Close">×</button>
            </div>
            <div class="codex-popover-body">${entry.body}</div>
        `;
        popover.classList.remove('hidden');
    },

    presentCodexUnlocks(items, onComplete) {
        const container = document.getElementById('gameContainer');
        if (!items || !items.length || !container) {
            if (onComplete) onComplete();
            return;
        }

        const modal = document.createElement('div');
        modal.className = 'codex-unlock-modal';
        const cardsHTML = items.map(({ entry, isUpdate }) => {
            const tag = isUpdate ? ' <span class="codex-unlock-updated-tag">(Updated)</span>' : '';
            const cardTitle = entry.modalTitle || entry.title;
            return `
                <div class="codex-unlock-card" data-codex-id="${entry.id}">
                    <div class="codex-unlock-title">${cardTitle}${tag}</div>
                    <div class="codex-unlock-body">${entry.body}</div>
                </div>
            `;
        }).join('');

        modal.innerHTML = `
            <div class="codex-unlock-list">${cardsHTML}</div>
            <button type="button" class="story-intro-btn" id="dismissCodexModalBtn">Save to Guide</button>
        `;

        container.appendChild(modal);
        this.applyAdaptivePotionWrapping(modal);
        this.spawnBrewBubbles(modal);

        const dismiss = () => {
            items.forEach(item => {
                if (Array.isArray(item.commits)) {
                    item.commits.forEach(fn => fn());
                } else if (typeof item.commit === 'function') {
                    item.commit();
                }
            });

            const cardEls = [...modal.querySelectorAll('.codex-unlock-card')];
            const snapshots = [];
            cardEls.forEach((cardEl, idx) => {
                const rect = cardEl.getBoundingClientRect();
                const ids = items[idx].allIds || [items[idx].entry.id];
                ids.forEach(targetId => {
                    const targetEntry = Model.state.unlockedCodex.get(targetId) || items[idx].entry;
                    snapshots.push({ entry: targetEntry, rect });
                });
            });
            modal.remove();

            this.renderCodexSidebar();
            const fallbackBtn = document.getElementById('tabCodexBtn');
            let animated = 0;

            snapshots.forEach(({ entry, rect }, idx) => {
                const targetBtn =
                    document.querySelector(`#codexSlots .codex-item-btn[data-codex-id="${entry.id}"]`) ||
                    fallbackBtn;
                if (!rect || !targetBtn || targetBtn.offsetParent === null) return;

                animated += 1;
                const endRect = targetBtn.getBoundingClientRect();
                const flyer = document.createElement('div');
                flyer.className = 'flying-conclusion';
                flyer.style.borderColor = '#74b9ff';
                flyer.style.color = '#74b9ff';
                flyer.style.background = '#161d26';
                flyer.innerText = `📜 ${entry.title}`;
                flyer.style.left = `${rect.left}px`;
                flyer.style.top = `${rect.top}px`;
                document.body.appendChild(flyer);

                setTimeout(() => {
                    flyer.getBoundingClientRect();
                    flyer.style.left = `${endRect.left}px`;
                    flyer.style.top = `${endRect.top}px`;

                    setTimeout(() => {
                        flyer.remove();
                        this.spawnBrewBubbles(targetBtn);
                    }, 440);
                }, idx * 70);
            });

            if (onComplete) {
                setTimeout(onComplete, animated > 0 ? 440 + (snapshots.length - 1) * 70 : 0);
            }
        };

        modal.querySelector('#dismissCodexModalBtn')?.addEventListener('click', dismiss);
    },

    presentCodexUnlocksSequentially(items, onComplete) {
        this.presentCodexUnlocks(items, onComplete);
    },

    presentPotionReward(potionId, onComplete, { onCodexComplete = null } = {}) {
        const def = DATA.POTIONS[potionId];
        const container = document.getElementById('gameContainer');
        if (!def || !container || Model.state.unlockedPotions.has(potionId)) {
            if (onComplete) onComplete();
            return;
        }

        const cardInnerHTML = this.renderPotionCardInner(def);
        const titleHTML = def.title
            ? `<div class="potion-reward-subtitle">${def.title}</div>`
            : '';
        const infoHTML = def.info
            ? `<div class="potion-reward-info">${def.info}</div>`
            : '';

        const modal = document.createElement('div');
        modal.className = 'potion-reward-modal';
        modal.innerHTML = `
            <div class="potion-reward-title">✨ New potion acquired! ✨</div>
            ${titleHTML}
            <div class="potion-reward-preview">
                ${cardInnerHTML}
            </div>
            ${infoHTML}
            <button type="button" class="potion-reward-claim-btn">Add to Potion Book</button>
        `;

        container.appendChild(modal);
        this.spawnBrewBubbles(modal);

        const claimBtn = modal.querySelector('.potion-reward-claim-btn');
        claimBtn.onclick = () => {
            claimBtn.disabled = true;
            const previewEl = modal.querySelector('.potion-reward-preview');
            const startRect = previewEl.getBoundingClientRect();
            modal.remove();

            Controller.addPotionToBook(potionId, { active: true, onCodexComplete });
            const sidebarCard = document.querySelector(`#potionSlots .potion-card[data-potion="${potionId}"]`);

            if (sidebarCard) {
                const endRect = sidebarCard.getBoundingClientRect();
                sidebarCard.style.opacity = '0';

                const flyer = document.createElement('div');
                flyer.className = 'flying-conclusion potion-reward-preview';
                flyer.style.padding = '8px 12px';
                flyer.innerHTML = cardInnerHTML;
                flyer.style.left = `${startRect.left}px`;
                flyer.style.top = `${startRect.top}px`;
                document.body.appendChild(flyer);

                flyer.getBoundingClientRect();
                flyer.style.left = `${endRect.left}px`;
                flyer.style.top = `${endRect.top}px`;

                setTimeout(() => {
                    flyer.remove();
                    sidebarCard.style.opacity = '1';
                    sidebarCard.classList.remove('pop-anim');
                    void sidebarCard.offsetWidth;
                    sidebarCard.classList.add('pop-anim');
                    this.spawnBrewBubbles(sidebarCard);
                    if (onComplete) onComplete();
                }, 440);
            } else if (onComplete) {
                onComplete();
            }
        };
    },

    showPotionInfoModal(potionId) {
        const def = DATA.POTIONS[potionId];
        const container = document.getElementById('gameContainer');
        if (!def || !def.info || !container) return;

        container.querySelector('.potion-info-modal')?.remove();

        const cardInnerHTML = this.renderPotionCardInner(def);
        const modal = document.createElement('div');
        modal.className = 'potion-reward-modal potion-info-modal';
        modal.innerHTML = `
            <button type="button" class="potion-info-close-btn" aria-label="Close">×</button>
            <div class="potion-reward-title">${def.title || 'Potion Reference'}</div>
            <div class="potion-reward-preview">
                ${cardInnerHTML}
            </div>
            <div class="potion-reward-info">${def.info}</div>
        `;

        const closeModal = () => modal.remove();
        modal.querySelector('.potion-info-close-btn').onclick = closeModal;
        modal.addEventListener('click', (ev) => {
            if (ev.target === modal) closeModal();
        });

        container.appendChild(modal);
    },

    presentPotionRewardsSequentially(potionIds, opts = {}) {
        if (!potionIds.length) return;
        const [first, ...rest] = potionIds;
        this.presentPotionReward(first, () => {
            if (rest.length) {
                setTimeout(() => this.presentPotionRewardsSequentially(rest, opts), 200);
            }
        }, opts);
    },

    showEtchModal() {
        const container = document.getElementById('gameContainer');
        if (!container) return;
        this.dismissEtchModal();

        const suggestedName = Model.getNextAvailableDefinitionName();
        const isD2 = typeof Model2 !== 'undefined' && Model2.isActive();
        const lexData = isD2
            ? Model2.getLexiconData()
            : {
                locals: Model.getLevelNames().filter(n => n !== 'True' && n !== 'False' && !(Model.state.etchedPropositions || []).includes(n)).map(expr => ({ expr })),
                primitives: ['True', 'False'].map(expr => ({ expr })),
                etched: (Model.state.etchedPropositions || []).map(expr => ({ expr }))
            };
        const esc = (s) => String(s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');

        const renderTokenBtns = (items, extraCls = '') => (items || []).map(item => {
            const n = typeof item === 'string' ? item : item.expr;
            const isConst = n === 'True' || n === 'False';
            const cls = `etch-token-btn${isConst ? ' is-const' : ''}${extraCls}`;
            const safeArg = String(n).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
            const title = item && item.type ? ` title="${esc(n)} : ${esc(item.type)}"` : '';
            return `<button type="button" class="${cls}"${title} onclick="Controller.appendEtchToken('${safeArg}')">${esc(n)}</button>`;
        }).join('');

        const localBtnsHTML = renderTokenBtns(lexData.locals);
        const primitiveBtnsHTML = renderTokenBtns(lexData.primitives, ' is-const');
        const etchedBtnsHTML = renderTokenBtns(lexData.etched);

        const ops = isD2
            ? ['→', ':', '↦', '(', ')']
            : ['¬', '∧', '∨', '→', '⇔', '(', ')'];
        const opBtnsHTML = ops.map(op =>
            `<button type="button" class="etch-token-btn is-op" onclick="Controller.appendEtchToken('${op}')">${op}</button>`
        ).join('');

        const modal = document.createElement('div');
        modal.className = 'etch-modal pop-anim';
        modal.id = 'etchModal';
        modal.innerHTML = `
            <div class="etch-modal-header">
                <span class="etch-modal-title">✍️ Etch Proposition</span>
                <button type="button" class="etch-close-btn" onclick="Controller.closeEtchModal()" title="Cancel">×</button>
            </div>
            <label class="etch-name-toggle-row" style="display:flex;align-items:center;gap:6px;font-size:12px;margin-bottom:8px;cursor:pointer;">
                <input type="checkbox" id="etchUseNameToggle" onchange="View.updateEtchPreview()" />
                <span>Assign a definition name (auto-clarifies when brewed)</span>
            </label>
            <div class="etch-preview-row">
                <span id="etchNameGroup" style="display:none;align-items:center;gap:6px;">
                    <input type="text"
                           id="etchNameInput"
                           class="etch-name-input"
                           maxlength="8"
                           value="${esc(suggestedName)}"
                           aria-label="Definition name"
                           oninput="View.updateEtchPreview()" />
                    <span class="etch-def-symbol">:=</span>
                </span>
                <div class="etch-formula-display" id="etchFormulaDisplay">
                    <span class="etch-placeholder">Select lexicon items, connectives, or pick from the room…</span>
                </div>
                <button type="button"
                        class="etch-pick-btn"
                        onclick="Controller.startEtchPicker()"
                        title="Pick a formula or sub-formula from the room"
                        aria-label="Pick formula from room">🎯</button>
            </div>
            <div class="etch-palette">
                ${localBtnsHTML ? `<div class="etch-palette-group">
                    <span class="etch-palette-label">LOCAL</span>
                    <div class="etch-palette-btns">${localBtnsHTML}</div>
                </div>` : ''}
                ${primitiveBtnsHTML ? `<div class="etch-palette-group">
                    <span class="etch-palette-label">PRIMITIVES</span>
                    <div class="etch-palette-btns">${primitiveBtnsHTML}</div>
                </div>` : ''}
                ${etchedBtnsHTML ? `<div class="etch-palette-group">
                    <span class="etch-palette-label">ETCHED</span>
                    <div class="etch-palette-btns">${etchedBtnsHTML}</div>
                </div>` : ''}
                <div class="etch-palette-group">
                    <span class="etch-palette-label">LOGIC</span>
                    <div class="etch-palette-btns">
                        ${opBtnsHTML}
                        <button type="button" class="etch-token-btn is-util" onclick="Controller.backspaceEtchToken()" title="Backspace">⌫</button>
                        <button type="button" class="etch-token-btn is-util" onclick="Controller.clearEtchTokens()" title="Clear formula">Clear</button>
                    </div>
                </div>
            </div>
            <div class="etch-error-msg" id="etchErrorMsg"></div>
            <div class="etch-actions">
                <button type="button" class="etch-cancel-btn" onclick="Controller.closeEtchModal()">Cancel</button>
                <button type="button" class="story-intro-btn etch-confirm-btn" id="etchConfirmBtn" onclick="Controller.confirmEtchDefinition()" disabled>Inscribe</button>
            </div>
        `;

        container.appendChild(modal);
        this.updateEtchPreview();
    },

    dismissEtchModal() {
        document.getElementById('etchModal')?.remove();
    },

    updateEtchPreview() {
        const displayEl = document.getElementById('etchFormulaDisplay');
        const errorEl = document.getElementById('etchErrorMsg');
        const confirmBtn = document.getElementById('etchConfirmBtn');
        const nameInput = document.getElementById('etchNameInput');
        const useNameToggle = document.getElementById('etchUseNameToggle');
        const nameGroup = document.getElementById('etchNameGroup');
        if (!displayEl || !errorEl || !confirmBtn || !nameInput) return;

        const shouldName = Boolean(useNameToggle && useNameToggle.checked);
        if (nameGroup) nameGroup.style.display = shouldName ? 'inline-flex' : 'none';

        const tokens = Controller.etchTokens || [];
        const esc = (s) => String(s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');

        if (tokens.length === 0) {
            displayEl.innerHTML = `<span class="etch-placeholder">Select lexicon items, connectives, or pick from the room…</span>`;
        } else {
            displayEl.textContent = tokens.join(' ');
        }

        if (shouldName) {
            const nameCheck = Model.validateDefinitionName(nameInput.value);
            if (!nameCheck.ok) {
                errorEl.textContent = nameCheck.error;
                confirmBtn.disabled = true;
                return;
            }
        }

        if (tokens.length === 0) {
            errorEl.textContent = '';
            confirmBtn.disabled = true;
            return;
        }

        const formulaCheck = Model.validateFormulaTokens(tokens);
        if (!formulaCheck.ok) {
            errorEl.textContent = formulaCheck.error;
            confirmBtn.disabled = true;
            return;
        }

        if (!shouldName && Model.getLevelNames().some(existing => Model.exprEquals(existing, formulaCheck.formatted))) {
            errorEl.textContent = `'${formulaCheck.formatted}' is already in the Lexicon.`;
            confirmBtn.disabled = true;
            return;
        }

        displayEl.innerHTML = esc(formulaCheck.formatted);
        errorEl.textContent = '';
        confirmBtn.disabled = false;
    }
};
