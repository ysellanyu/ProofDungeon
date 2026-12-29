/**
 * Core View (Worlds) — Goals, Doors, Bezel Layers & Dual Worlds
 */
Object.assign(View, {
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
        } else if (this.astRenderers?.[ast.kind]?.formula) {
            const rendered = this.astRenderers[ast.kind].formula(ast, {
                nested: nested && !wrapOwnClarifiedBox,
                pathPrefix
            });
            innerHTML = wrapOwnClarifiedBox
                ? `<span class="formula-subpill${boxCls}">${rendered}${boxBtn}</span>`
                : rendered;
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

        const pickedHTML = this.wrapSubstitutePickTarget(this.wrapEtchPickTarget(innerHTML, ast), ast, pathPrefix);
        if (isDirectMatch && pathPrefix) {
            return `<span class="clarify-subtarget craft-target" data-clarify-path="${pathPrefix}">${pickedHTML}</span>`;
        }
        return pickedHTML;
    },

    renderGoalHTML(goalStr, solvedSet = null) {
        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        const goalAst = Model.buildDisplayedAst(
            Model.parseExpr(topFrame?.goalAst || Model.state.currentGoalAst || goalStr)
        );
        const customGoal = goalAst && this.astRenderers[goalAst.kind]?.goal;
        if (customGoal) return customGoal(goalAst, goalStr, solvedSet);
        const conjParts = Model.splitConjunctionGoal(goalStr);
        if (conjParts && solvedSet) {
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
            const prevSuppressSub = this._suppressSubstituteHighlight;
            try {
                this._suppressSubstituteHighlight = leftSolved;
                const leftInner = this.renderGoalTokensHTML(leftDisplay, '', false, leftToggleFn, leftHasRoot);
                this._suppressSubstituteHighlight = rightSolved;
                const rightInner = this.renderGoalTokensHTML(rightDisplay, '', false, rightToggleFn, rightHasRoot);
                return this.wrapEtchPickTarget(`
                    <div class="goal-conjunction">
                        <div class="${leftCls}" data-subgoal-idx="0" onclick="Controller.handleSubgoalChipClick(event, 0)">${leftInner}${leftToggle}</div>
                        <div class="${rightCls}" data-subgoal-idx="1" onclick="Controller.handleSubgoalChipClick(event, 1)">${rightInner}${rightToggle}</div>
                    </div>
                `, fullGoalAst);
            } finally {
                this._suppressSubstituteHighlight = prevSuppressSub;
            }
        }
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
            document.getElementById('splitCenterGoalDisplay')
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
            if (goalDisplay.id === 'splitCenterGoalDisplay') {
                this.fitSplitCenterGoal();
            }
        });
        requestAnimationFrame(() => {
            const container = document.getElementById('gameContainer');
            if (container) this.applyAdaptivePropWrapping(container);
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
        const allBezelLocked = Boolean(topFrame && topFrame.kind === 'disjunction-elim');
        if (allBezelLocked) topBar.classList.add('bezel-locked');

        const tray = document.createElement('div');
        tray.className = 'bezel-tray';

        items.forEach((item, idx) => {
            if (item.imported) return;
            const wrapper = document.createElement('div');
            const ast = Model.parseExpr(item.expr);
            const itemLocked = allBezelLocked || Boolean(item.bezelLocked);
            const lockedCls = itemLocked ? ' bezel-item-locked' : '';
            const derivedCls = item.derived ? ' derived' : '';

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
                    <div class="nested-container bezel-assumption${derivedCls}${lockedCls}"
                         draggable="${itemLocked ? 'false' : 'true'}"
                         data-bezel-idx="${idx}"
                         ondragstart="Controller.dragFromBezel(event, ${idx})"
                         ondragend="Controller.endBezelDrag()"
                         title="${itemLocked ? 'Outer bezel sealed while recording' : 'Drag from the outer bezel into the inner workspace'}">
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
                    <div class="prop-box bezel-assumption ${genericCls}${truthCls}${derivedCls}${lockedCls}"
                         draggable="${itemLocked ? 'false' : 'true'}"
                         data-bezel-idx="${idx}"
                         ondragstart="Controller.dragFromBezel(event, ${idx})"
                         ondragend="Controller.endBezelDrag()"
                         title="${itemLocked ? 'Outer bezel sealed while recording' : 'Drag from the outer bezel into the inner workspace'}">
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
        const isSplitLayer = Boolean(
            topFrame && (topFrame.kind === 'disjunction-elim' || topFrame.kind === 'disjunction-branch')
        );
        const isInnerSanctum = Boolean(
            !isSplitLayer &&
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
        } else if (topFrame && topFrame.kind === 'disjunction-branch') {
            badge.innerHTML = `🔍 CASE ${topFrame.branchIdx + 1}: ${topFrame.caseExpr}`;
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
            const prevSuppressSub = this._suppressSubstituteHighlight;
            this._suppressSubstituteHighlight = isUnlocked;
            try {
            const leftSideMeta = this.getSubBoxClarifyMeta(displayG.left, 'left', subToggleFn);
            const rightSideMeta = this.getSubBoxClarifyMeta(displayG.right, 'right', subToggleFn);
            let doorGoalHTML = '';
            if (Model.splitImplicationGoal(displayG)) {
                doorGoalHTML = this.wrapEtchPickTarget(`
                    <div class="goal-implication">
                        <span class="goal-side${leftSideMeta.cls}">${this.renderGoalTokensHTML(displayG.left, 'left', true, subToggleFn, true)}${leftSideMeta.btn}</span><span class="goal-op" style="color:#8c7ae6">→</span><span class="goal-side${rightSideMeta.cls}">${this.renderGoalTokensHTML(displayG.right, 'right', true, subToggleFn, true)}${rightSideMeta.btn}</span>
                    </div>
                `, displayG);
            } else if (Model.splitDisjunctionGoal(displayG)) {
                doorGoalHTML = this.wrapEtchPickTarget(`
                    <div class="goal-disjunction">
                        <span class="goal-side${leftSideMeta.cls}">${this.renderGoalTokensHTML(displayG.left, 'left', true, subToggleFn, true)}${leftSideMeta.btn}</span><span class="goal-op" style="color:#fdcb6e">∨</span><span class="goal-side${rightSideMeta.cls}">${this.renderGoalTokensHTML(displayG.right, 'right', true, subToggleFn, true)}${rightSideMeta.btn}</span>
                    </div>
                `, displayG);
            } else if (displayG && (displayG.kind === 'conjunction' || displayG.kind === 'biimplication')) {
                const op = displayG.kind === 'biimplication' ? '⇔' : '∧';
                const opColor = displayG.kind === 'biimplication' ? '#74b9ff' : '#00b894';
                doorGoalHTML = this.wrapEtchPickTarget(`
                    <div class="goal-binary">
                        <span class="goal-side${leftSideMeta.cls}">${this.renderGoalTokensHTML(displayG.left, 'left', true, subToggleFn, true)}${leftSideMeta.btn}</span><span class="goal-op" style="color:${opColor}">${op}</span><span class="goal-side${rightSideMeta.cls}">${this.renderGoalTokensHTML(displayG.right, 'right', true, subToggleFn, true)}${rightSideMeta.btn}</span>
                    </div>
                `, displayG);
            } else {
                doorGoalHTML = `<div class="goal-label">${this.renderGoalTokensHTML(displayG, '', false, subToggleFn, hasRoot)}</div>`;
            }
            } finally {
                this._suppressSubstituteHighlight = prevSuppressSub;
            }
            return `
                <div class="door-column" id="disjDoorCol-${idx}">
                    <div class="goal-display mini-door-lintel${unlockedCls}${clarifyCls}" id="disjGoalDisplay-${idx}" onclick="Controller.handleDisjunctionGoalClick(event, ${idx})">
                        <span class="goal-display-header">GOAL${toggleBtn}</span>
                        ${doorGoalHTML}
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
        requestAnimationFrame(() => this.applyAdaptivePropWrapping(doorsContainer));
    },

    renderDualInsetWorlds(container, frame) {
        container.innerHTML = `
            <div class="dual-inset-stack" id="dualInsetStack">
                ${frame.cases.map((hyp, idx) => `
                    <div class="inner-world dual-branch-world" id="innerWorld-${idx}" data-branch="${idx}">
                        <div class="desktop-space split-preview-desktop" id="assumptionsColumn-${idx}"
                             data-branch="${idx}"
                             onclick="if (event.target.closest('.desktop-item')) Controller.handleSplitBranchAssumptionClick(event, ${idx})">
                        </div>
                        <div class="column right compact-branch-col" id="rightGoalColumn-${idx}">
                            <div class="phantom-goal-post" aria-hidden="true">
                                <span class="phantom-goal-arrow">${idx === 0 ? '↙' : '↖'}</span>
                                <span class="phantom-goal-text">GOAL</span>
                            </div>
                            <div class="door-frame compact-door" id="exitDoor-${idx}">
                                <div class="door-panel">
                                    <div class="door-lock" id="branchDoorLock-${idx}">
                                        <div class="lock-shackle"></div>
                                        <div class="lock-body"></div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                `).join('')}
                <div class="split-center-overlay" id="splitCenterOverlay">
                    <div class="split-portal-light" id="splitPortalLight" aria-hidden="true"></div>
                    <div class="split-center-card" id="splitCenterCard">
                        <div class="split-overlay-main">
                            <div class="goal-display split-center-goal" id="splitCenterGoalDisplay">
                                <span class="goal-display-header">GOAL</span>
                                ${this.renderGoalHTML(frame.goal)}
                            </div>
                            <div class="split-focus-prompt" id="splitFocusPrompt">
                                Equip <strong>Focus</strong> and click an assumption to enter a room
                            </div>
                        </div>
                        <div class="split-overlay-locks" aria-label="Case locks">
                            <div class="door-lock overlay-lock" id="overlayDoorLock-0" title="Case 1">
                                <div class="lock-shackle"></div>
                                <div class="lock-body"></div>
                            </div>
                            <div class="door-lock overlay-lock" id="overlayDoorLock-1" title="Case 2">
                                <div class="lock-shackle"></div>
                                <div class="lock-body"></div>
                            </div>
                        </div>
                    </div>
                </div>
                ${this.renderLevelNamesHTML()}
            </div>
        `;
        this.fitSplitCenterGoal();
        requestAnimationFrame(() => {
            this.fitSplitCenterGoal();
            this.applyAdaptivePropWrapping(container);
        });
    },

    fitSplitCenterGoal() {
        const goalDisplay = document.getElementById('splitCenterGoalDisplay');
        if (!goalDisplay) return;
        this.applyAdaptivePropWrapping?.(goalDisplay);
        const mainEl = goalDisplay.closest('.split-overlay-main');
        const goalEl = goalDisplay.querySelector('.goal-implication, .goal-disjunction, .goal-binary');
        if (!goalEl) return;
        goalEl.classList.remove('stacked-vertical');
        const maxW = mainEl ? mainEl.clientWidth : goalDisplay.clientWidth;
        if (maxW > 0 && (goalEl.scrollWidth > goalEl.clientWidth + 1 || goalDisplay.scrollWidth > maxW + 1)) {
            goalEl.classList.add('stacked-vertical');
        }
    },

    updateDualInsetDoors(solvedBranches) {
        const bothSolved = solvedBranches.size >= 2;
        for (let doorIdx = 0; doorIdx < 2; doorIdx++) {
            const isSolved = solvedBranches.has(doorIdx);
            const door = document.getElementById(`exitDoor-${doorIdx}`);
            const world = document.getElementById(`innerWorld-${doorIdx}`);
            world?.classList.toggle('branch-solved', isSolved);

            const lockEl = document.getElementById(`branchDoorLock-${doorIdx}`);
            if (lockEl) {
                lockEl.classList.toggle('lock-open', isSolved);
            }

            const overlayLockEl = document.getElementById(`overlayDoorLock-${doorIdx}`);
            if (overlayLockEl) {
                overlayLockEl.classList.toggle('lock-open', isSolved);
            }

            if (door) {
                door.classList.toggle('unlocked', isSolved);
                door.onclick = null;
            }
        }

        const overlay = document.getElementById('splitCenterOverlay');
        if (overlay) {
            overlay.classList.toggle('split-unlocked', bothSolved);
            overlay.onclick = bothSolved ? () => Controller.exitInceptLayer() : null;
        }
    }
});
