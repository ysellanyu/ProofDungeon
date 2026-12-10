/**
 * Dungeon 1: Propositional Logic — Grimoire Potions, Cauldron, Codex & Etch Modals
 */
Object.assign(View, {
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

    showLevel1IntroModal() {
        const container = document.getElementById('gameContainer');
        if (!container || Model.state.hasShownLevel1Intro) return;
        Model.state.hasShownLevel1Intro = true;

        const modal = document.createElement('div');
        modal.className = 'story-intro-modal';
        modal.id = 'storyIntroModal';
        modal.innerHTML = `
            <div class="story-intro-title">✦ Awakening ✦</div>
            <p class="story-intro-body">
                After a frightful dream, you wake up on the stony floor of a mysterious dungeon.
                To find your way to the outside world, you must hold steady to the truth!
            </p>
            <button class="story-intro-btn" onclick="View.dismissStoryIntroModal()">Look Around</button>
        `;

        container.appendChild(modal);
    },

    dismissStoryIntroModal() {
        const modal = document.getElementById('storyIntroModal');
        if (modal) modal.remove();

        if (Model.state.currentLevelId === 'awakening' && (!Model.state.grimoireCollected || !Model.state.guideCollected)) {
            this.setHintById('awakening_dusty_books');
        }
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
});
