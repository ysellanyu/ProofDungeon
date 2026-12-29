/**
 * Core Controller (Core) — State, Init, Navigation, Spawning & Goal Verification
 */
const Controller = {
    draggedDesktopEl: null,

    dragOffsetX: 0,

    dragOffsetY: 0,

    isDraggingBezelItem: false,

    draggedBezelIdx: null,

    activeBranchIdx: 0,

    pendingDisjunctionSplit: null,

    etchTokens: [],

    etchPicking: false,

    levelLoadHooks: [],

    bezelImportGuards: [],

    registerLevelLoadHook(hook) {
        this.levelLoadHooks.push(hook);
    },

    registerBezelImportGuard(guardFn) {
        this.bezelImportGuards.push(guardFn);
    },

    init() {
        document.addEventListener('keydown', (ev) => {
            if (ev.key === 'Escape') {
                if (document.getElementById('etchPickModal')) {
                    this.closeEtchPickModal();
                    return;
                }
                if (this.etchPicking) {
                    this.cancelEtchPicker();
                    return;
                }
                if (document.getElementById('etchModal')) {
                    this.closeEtchModal();
                    return;
                }
                if (document.getElementById('substituteSelectModal')) {
                    document.getElementById('substituteSelectModal').remove();
                    return;
                }
                if (Model.state.armedSpell) this.disarmSpell();
                this.setSpellDrawerOpen(false);
            } else if (ev.key === 'Enter' && document.getElementById('etchPickModal')) {
                const confirmBtn = document.getElementById('etchPickConfirmBtn');
                if (confirmBtn && !confirmBtn.disabled) {
                    ev.preventDefault();
                    this.confirmEtchPickModal();
                }
            }
        });

        document.addEventListener('click', (ev) => {
            if (this.etchPicking) {
                if (ev.target?.closest?.('#floorEtchParchmentRow, #etchPickModal, #spellsBar')) return;
                const pickEl = ev.target?.closest?.('.etch-pickable');
                if (pickEl) {
                    ev.preventDefault();
                    ev.stopPropagation();
                    const expr = pickEl.dataset.etchExpr;
                    if (expr) this.pickEtchExpression(expr, pickEl);
                    return;
                }
                const targetItem = ev.target?.closest?.('.desktop-item, .goal-display, .bezel-assumption');
                if (targetItem) {
                    let fallbackExpr = '';
                    if (targetItem.dataset?.itemId) {
                        const item = Model.findItemById(targetItem.dataset.itemId);
                        if (item) fallbackExpr = Model.formatExpr(Model.buildDisplayedAst(item.expr));
                    }
                    if (!fallbackExpr && targetItem.classList.contains('goal-display')) {
                        fallbackExpr = Model.state.currentGoal || '';
                    }
                    if (!fallbackExpr) {
                        fallbackExpr = targetItem.dataset?.value || targetItem.dataset?.expr || targetItem.innerText?.trim() || '';
                    }
                    if (fallbackExpr) {
                        ev.preventDefault();
                        ev.stopPropagation();
                        this.pickEtchExpression(fallbackExpr, targetItem);
                    }
                    return;
                }
                return;
            }

            const spellsBar = document.getElementById('spellsBar');
            if (spellsBar?.classList.contains('open') && !spellsBar.contains(ev.target)) {
                this.setSpellDrawerOpen(false);
            }
        }, true);

        const spellsBarEl = document.getElementById('spellsBar');
        if (spellsBarEl) {
            spellsBarEl.addEventListener('mouseenter', () => {
                if (!spellsBarEl.classList.contains('locked')) {
                    this.setSpellDrawerOpen(true);
                }
            });
            spellsBarEl.addEventListener('mouseleave', () => {
                this.setSpellDrawerOpen(false);
            });
        }

        Model.ensureDefaultDungeon();
        const initialDungeon = Model.state.currentDungeon || 1;
        const activated = Model.activateDungeon(initialDungeon);
        View.renderDungeonSwitcher();
        View.renderGrimoireFolders();
        this.loadLevel(activated?.levelId || DATA.LEVELS[0].id);
    },

    switchDungeon(dungeonId) {
        const targetId = Number(dungeonId);
        const activated = Model.activateDungeon(targetId);
        if (!activated) return;

        if (typeof this.resetDeployedPotion === 'function') this.resetDeployedPotion();
        if (Model.state.armedSpell) this.disarmSpell();

        Object.values(DATA.DUNGEONS).forEach(d => {
            if (d.cssClass) document.body.classList.remove(d.cssClass);
        });
        if (activated.dungeon.cssClass) {
            document.body.classList.add(activated.dungeon.cssClass);
        }
        document.title = `Proof Grimoire — ${activated.dungeon.title}`;

        const dotsContainer = document.querySelector('.level-dots');
        if (dotsContainer) dotsContainer.innerHTML = '';

        View.renderDungeonSwitcher();
        View.renderGrimoireFolders();
        const curDungeonNum = Number(Model.state.currentDungeon || 1);
        if (curDungeonNum > 1) {
            DATA.CODEX_CATEGORIES.forEach(cat => {
                (DATA.CODEX[cat.id] || []).forEach(base => {
                    const baseDungeon = Number(base.dungeon ?? 1);
                    const hasParentBody = Boolean(base.body || base.sharedRef);
                    if (baseDungeon < curDungeonNum && hasParentBody && !Model.state.unlockedCodex.has(base.id)) {
                        this.unlockCodexEntry(base.id, {}, { silent: true, deferSave: true });
                        const ent = Model.state.unlockedCodex.get(base.id);
                        if (ent) ent.unread = false;
                    }
                    if (Array.isArray(base.subcases)) {
                        base.subcases.forEach(sub => {
                            const subDungeon = Number(sub.dungeon ?? baseDungeon);
                            if (subDungeon < curDungeonNum && !Model.state.unlockedCodex.has(sub.id)) {
                                this.unlockCodexEntry(sub.id, {}, { silent: true, deferSave: true });
                                const ent = Model.state.unlockedCodex.get(sub.id);
                                if (ent) ent.unread = false;
                            }
                        });
                    }
                });
            });
        }
        Model.state.activeCodexFolder = curDungeonNum;
        View.renderCodexSidebar();

        if (activated.levelId) {
            this.loadLevel(activated.levelId);
        }
    },

    loadLevel(levelId) {
        const levelIdx = Model.getLevelIndex(levelId);
        const level = Model.getLevel(levelId);
        if (!level || levelIdx > Model.state.maxUnlockedIndex) return;

        this.levelLoadHooks.forEach(h => h.beforeLoad?.(levelId, level));

        Model.resetLevelState(levelId);
        this.draggedDesktopEl = null;
        this.isDraggingBezelItem = false;
        this.draggedBezelIdx = null;
        this.pendingDisjunctionSplit = null;
        this.etchTokens = [];
        this.etchPicking = false;
        View.dismissEtchModal();
        View.closeProofLogModal?.();

        const overlay = document.getElementById('potionOverlay');
        if (overlay) overlay.innerHTML = '';

        View.updateLevelDots();

        if (levelIdx >= 1 && !Model.state.grimoireCollected) {
            this.collectGrimoire?.({ animate: false });
        }
        if (levelIdx >= 1 && !Model.state.guideCollected) {
            this.collectGuide?.({ animate: false });
        }
        if (levelIdx >= 1 && !Model.state.spellsCollected) {
            this.unlockSpellsBar();
        }

        for (let i = 0; i < levelIdx; i++) {
            const prevLvl = DATA.LEVELS[i];
            (prevLvl.unlockSpells || []).forEach(spellId => this.addSpellToBar(spellId));
            (DATA.LEVEL_CODEX_UNLOCKS[prevLvl.id] || []).forEach(spec => {
                this.unlockCodexEntry(spec.id, spec, { silent: true });
            });
            if (prevLvl.id === 'const_implication') {
                this.unlockCodexEntry('subgoal_layers', {}, { silent: true });
                this.unlockCodexEntry('hypothetical_worlds', {}, { silent: true });
            }
            if (Model.state.debugUnlockAll) {
                const autoPotionId = `level_${prevLvl.id}`;
                if (!DATA.POTIONS[autoPotionId]) {
                    const generatedDef = Model.createLevelPotion(prevLvl.id);
                    if (generatedDef) {
                        generatedDef.dungeon = Model.state.currentDungeon;
                        DATA.POTIONS[autoPotionId] = generatedDef;
                    }
                }
                if (DATA.POTIONS[autoPotionId] && !Model.state.unlockedPotions.has(autoPotionId)) {
                    this.addPotionToBook(autoPotionId, { active: true });
                }
            }
        }

        (level.unlockSpells || []).forEach(spellId => this.addSpellToBar(spellId));
        View.renderWorkspace(levelId);
        this.initProofLog(levelId);

        View.updatePotionAvailability(level.inertPotions || []);
        View.updateSpellAvailability();

        if (levelId === 'awakening' && !Model.state.hasShownLevel1Intro) {
            View.showLevel1IntroModal?.();
        }

        const showInitialHints = () => {
            if (Model.state.currentLevelId !== levelId) return;
            if (Array.isArray(level.unlockSpells) && level.unlockSpells.length > 0) {
                View.addHint('new_spell_unlocked', { id: 'new_spell_unlocked' });
                return;
            }
            const initialHints = Array.isArray(level.hints)
                ? level.hints
                : level.hintId
                ? [{ id: level.hintId }]
                : level.hint
                ? [level.hint]
                : [];
            initialHints.forEach(h => {
                if (typeof h === 'string') View.addHint(h);
                else View.addHint(h.id ?? h.text, { id: h.id || null, solved: Boolean(h.solved), params: h.params || {} });
            });
        };

        if (DATA.LEVEL_CODEX_UNLOCKS[levelId]) {
            this.unlockCodexEntries(DATA.LEVEL_CODEX_UNLOCKS[levelId], showInitialHints);
        }

        this.levelLoadHooks.forEach(h => h.afterLoad?.(levelId, level));
    },

    // --- Natural Language Proof Log ---

    buildExprListSegments(exprs = []) {
        const segs = [];
        exprs.forEach((expr, idx) => {
            if (idx > 0) {
                segs.push({ text: idx === exprs.length - 1 ? (exprs.length > 2 ? ', and ' : ' and ') : ', ' });
            }
            segs.push({ expr: typeof expr === 'string' ? expr : Model.cloneAst(expr) });
        });
        return segs;
    },

    isAtomicProofExpr(expr) {
        try {
            const ast = typeof expr === 'string' ? Model.parseExpr(expr) : expr;
            const displayed = ast ? (Model.buildDisplayedAst ? Model.buildDisplayedAst(ast) : ast) : null;
            return Boolean(displayed && (displayed.kind === 'atom' || displayed.kind === 'const'));
        } catch (_) {
            return false;
        }
    },

    holdsSuffix(expr, tail = '.') {
        return this.isAtomicProofExpr(expr) ? ` holds${tail}` : tail;
    },

    initProofLog(levelId) {
        const level = Model.getLevel(levelId);
        const premises = (Model.state.workspaceItems || []).map(it => it.expr);
        const goal = Model.state.currentGoalAst || Model.state.currentGoal || level?.goal || '';
        const goalStr = typeof goal === 'string' ? goal : Model.formatExpr(goal);
        const opening = premises.length > 0
            ? [
                { text: 'Suppose ' },
                ...this.buildExprListSegments(premises),
                { text: '. We wish to show ' },
                { expr: typeof goal === 'string' ? goal : Model.cloneAst(goal) },
                { text: '.' }
            ]
            : [
                { text: 'We wish to show ' },
                { expr: typeof goal === 'string' ? goal : Model.cloneAst(goal) },
                { text: '.' }
            ];
        this._proofLogSeq = 1;
        Model.state.proofLog = {
            id: 'proof-node-0',
            kind: 'root',
            levelId,
            title: level?.title || '',
            opening,
            statedGoal: goalStr,
            steps: [],
            closing: null,
            solved: false,
            parent: null
        };
        const btn = document.getElementById('proofLogTriggerBtn');
        if (btn) btn.classList.remove('proof-log-ready');
    },

    getActiveProofLogNode(branchIdx = null) {
        if (!Model.state.proofLog) return null;
        const stack = Model.state.proofStack || [];
        const topFrame = stack[stack.length - 1];
        if (topFrame) {
            if (topFrame.kind === 'disjunction-elim') {
                if (branchIdx !== null && branchIdx !== undefined && topFrame.caseLogNodes?.[branchIdx]) {
                    return topFrame.caseLogNodes[branchIdx];
                }
                if (topFrame.logNode) return topFrame.logNode;
            } else if (topFrame.logNode) {
                return topFrame.logNode;
            }
        }
        return Model.state.proofLog;
    },

    appendProofLogStep(segments, opts = {}) {
        const target = opts.parentNode || this.getActiveProofLogNode(opts.branchIdx);
        if (!target || !Array.isArray(segments) || segments.length === 0) return null;
        const entry = {
            id: `proof-step-${this._proofLogSeq = (this._proofLogSeq || 0) + 1}`,
            kind: 'step',
            segments
        };
        target.steps.push(entry);
        return entry;
    },

    pushProofLogNode(kind, openingSegments, opts = {}) {
        const parent = opts.parentNode || this.getActiveProofLogNode(opts.branchIdx);
        if (!parent) return null;
        const node = {
            id: `proof-node-${this._proofLogSeq = (this._proofLogSeq || 0) + 1}`,
            kind,
            opening: openingSegments || [],
            statedGoal: opts.statedGoal || null,
            steps: [],
            closing: null,
            parent
        };
        parent.steps.push(node);
        return node;
    },

    removeProofLogNode(node) {
        if (!node || !node.parent || !Array.isArray(node.parent.steps)) return;
        const idx = node.parent.steps.indexOf(node);
        if (idx >= 0) node.parent.steps.splice(idx, 1);
    },

    closeProofLogNode(node, closingSegments) {
        if (!node) return;
        node.closing = closingSegments;
    },

    markProofLogSolved() {
        const root = Model.state.proofLog;
        if (!root) return;
        if (root.steps.length === 0) {
            this.appendProofLogStep([{ text: 'This holds by assumption.' }], { parentNode: root });
        }
        root.solved = true;
        if (!root.closing) {
            root.closing = [{ text: 'As we wanted to demonstrate. ∎' }];
        }
        const btn = document.getElementById('proofLogTriggerBtn');
        if (btn) btn.classList.add('proof-log-ready');
    },

    unlockSpellsBar() {
        if (Model.state.spellsCollected) return;
        Model.state.spellsCollected = true;

        const floorWand = document.getElementById('floorWand');
        if (floorWand) floorWand.remove();

        const spellsBar = document.getElementById('spellsBar');
        if (spellsBar) {
            spellsBar.classList.remove('locked', 'pop-anim');
            void spellsBar.offsetWidth;
            spellsBar.classList.add('pop-anim');
        }
        this.setSpellDrawerOpen(false);
        this.addSpellToBar('incept');
        View.updateSpellAvailability();
    },

    addSpellToBar(spellId) {
        const def = DATA.SPELLS[spellId];
        if (!def || Model.state.unlockedSpells.has(spellId)) return;
        Model.state.unlockedSpells.add(spellId);

        View.addSpellButton(spellId);
        View.updateSpellAvailability();
    },

    // --- Spawning & Workspace Placement ---,

    getActiveDesktop() {
        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        if (topFrame && topFrame.kind === 'disjunction-elim') {
            return document.getElementById(`assumptionsColumn-${this.activeBranchIdx}`) || document.getElementById('assumptionsColumn-0');
        }
        return document.getElementById('assumptionsColumn');
    },

    getAllDesktops() {
        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        if (topFrame && topFrame.kind === 'disjunction-elim') {
            return [
                document.getElementById('assumptionsColumn-0'),
                document.getElementById('assumptionsColumn-1')
            ].filter(Boolean);
        }
        const single = document.getElementById('assumptionsColumn');
        return single ? [single] : [];
    },

    findOpenDesktopSpot(estWidth = 140, estHeight = 62, desktop = null) {
        desktop = desktop || this.getActiveDesktop();
        const deskRect = desktop.getBoundingClientRect();
        const existingRects = [...desktop.querySelectorAll('.desktop-item')].map(el => ({
            left: el.offsetLeft,
            top: el.offsetTop,
            right: el.offsetLeft + el.offsetWidth,
            bottom: el.offsetTop + el.offsetHeight
        }));

        const pad = 16;
        const stepX = 30;
        const stepY = 30;
        const maxX = Math.max(12, deskRect.width - estWidth - 12);
        const maxY = Math.max(16, deskRect.height - estHeight - 12);

        for (let y = 16; y <= maxY; y += stepY) {
            for (let x = 12; x <= maxX; x += stepX) {
                const candidate = {
                    left: x - pad,
                    top: y - pad,
                    right: x + estWidth + pad,
                    bottom: y + estHeight + pad
                };

                const overlaps = existingRects.some(r =>
                    candidate.left < r.right &&
                    candidate.right > r.left &&
                    candidate.top < r.bottom &&
                    candidate.bottom > r.top
                );

                if (!overlaps) {
                    return { left: x, top: y };
                }
            }
        }

        const count = existingRects.length;
        return {
            left: 12 + ((count * 28) % Math.max(40, maxX)),
            top: 16 + ((count * 28) % Math.max(40, maxY))
        };
    },

    resolveDesktopOverlaps(anchorEl) {
        const desktop = anchorEl?.closest('.desktop-space') || this.getActiveDesktop();
        if (!desktop || !anchorEl) return;

        const pad = 12;
        const maxW = desktop.clientWidth;
        const maxH = desktop.clientHeight;

        const clampedAnchorX = Math.max(8, Math.min(Math.max(8, maxW - anchorEl.offsetWidth - 8), anchorEl.offsetLeft));
        const clampedAnchorY = Math.max(8, Math.min(Math.max(8, maxH - anchorEl.offsetHeight - 8), anchorEl.offsetTop));
        anchorEl.style.left = `${clampedAnchorX}px`;
        anchorEl.style.top = `${clampedAnchorY}px`;

        const items = [...desktop.querySelectorAll('.desktop-item')];
        for (let pass = 0; pass < 6; pass++) {
            let movedAny = false;
            for (const other of items) {
                if (other === anchorEl) continue;

                const a = {
                    left: anchorEl.offsetLeft,
                    top: anchorEl.offsetTop,
                    right: anchorEl.offsetLeft + anchorEl.offsetWidth,
                    bottom: anchorEl.offsetTop + anchorEl.offsetHeight
                };
                const b = {
                    left: other.offsetLeft,
                    top: other.offsetTop,
                    right: other.offsetLeft + other.offsetWidth,
                    bottom: other.offsetTop + other.offsetHeight
                };

                const overlaps =
                    a.left - pad < b.right &&
                    a.right + pad > b.left &&
                    a.top - pad < b.bottom &&
                    a.bottom + pad > b.top;

                if (!overlaps) continue;

                const candidates = [
                    { x: a.right + pad, y: b.top },
                    { x: b.left, y: a.bottom + pad },
                    { x: a.left - pad - other.offsetWidth, y: b.top },
                    { x: b.left, y: a.top - pad - other.offsetHeight }
                ].filter(c =>
                    c.x >= 8 &&
                    c.y >= 8 &&
                    c.x + other.offsetWidth <= maxW - 8 &&
                    c.y + other.offsetHeight <= maxH - 8
                );

                const chosen = candidates.sort((p, q) =>
                    (Math.abs(p.x - b.left) + Math.abs(p.y - b.top)) -
                    (Math.abs(q.x - b.left) + Math.abs(q.y - b.top))
                )[0];

                if (chosen) {
                    other.classList.add('nudged-item');
                    other.style.left = `${chosen.x}px`;
                    other.style.top = `${chosen.y}px`;
                    const nudgedItem = Model.findItemById(other.dataset.itemId);
                    if (nudgedItem) {
                        nudgedItem.x = chosen.x;
                        nudgedItem.y = chosen.y;
                    }
                    movedAny = true;
                }
            }
            if (!movedAny) break;
        }
    },

    spawnExpression(exprInput, opts = {}) {
        const normalizedOpts = opts && opts.nodeType === 1 ? { desktop: opts } : (opts || {});
        const contextCol = normalizedOpts.desktop || this.getActiveDesktop();
        if (!contextCol) return null;

        const branchIdx = normalizedOpts.branchIdx !== undefined
            ? normalizedOpts.branchIdx
            : (contextCol.dataset?.branch !== undefined ? Number(contextCol.dataset.branch) : null);

        const ast = Model.cloneAst(Model.parseExpr(exprInput));
        const label = Model.formatExpr(ast);
        const isNested = ast.kind === 'implication' || ast.kind === 'conjunction' || ast.kind === 'disjunction';
        const estWidth = isNested
            ? Math.max(150, label.length * 14 + 65)
            : Math.max(64, label.length * 14 + 36);
        const estHeight = isNested ? 68 : 52;
        const pos = (normalizedOpts.x !== undefined && normalizedOpts.y !== undefined)
            ? { left: normalizedOpts.x, top: normalizedOpts.y }
            : this.findOpenDesktopSpot(estWidth, estHeight, contextCol);

        const item = Model.addWorkspaceItem(ast, {
            branchIdx,
            inert: Boolean(normalizedOpts.inert),
            generic: Boolean(normalizedOpts.generic),
            x: pos.left,
            y: pos.top,
            allowDuplicate: Boolean(normalizedOpts.allowDuplicate)
        });
        if (!item) return null;
        item.derived = normalizedOpts.derived !== undefined ? Boolean(normalizedOpts.derived) : !item.inert;

        contextCol.insertAdjacentHTML('beforeend', View.createDesktopItemHTML(item));
        const newEl = document.getElementById(item.id);
        if (newEl) {
            View.placeItemWithoutOverlap(contextCol, newEl, item);
        }

        View.updateSpellAvailability();
        this.checkGoalSatisfied();
        return newEl;
    },

    spawnProposition(val, opts = {}) {
        return this.spawnExpression(val, opts);
    },

    spawnImplication(left, right, isInert = false, desktop = null) {
        return this.spawnExpression(
            { kind: 'implication', left: Model.parseExpr(left), right: Model.parseExpr(right) },
            { desktop, inert: isInert }
        );
    },

    spawnConjunction(left, right, desktop = null) {
        return this.spawnExpression(
            { kind: 'conjunction', left: Model.parseExpr(left), right: Model.parseExpr(right) },
            { desktop }
        );
    },

    spawnDisjunction(left, right, desktop = null) {
        return this.spawnExpression(
            { kind: 'disjunction', left: Model.parseExpr(left), right: Model.parseExpr(right) },
            { desktop }
        );
    },

    // --- Goal Verification & Door Unlocking ---,

    getDisplayedItemExpr(item) {
        if (!item) return '';
        return Model.buildDisplayedAst(item.expr);
    },

    getDisplayedGoalExpr(goalExpr, subgoalIdx = null) {
        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        if (subgoalIdx !== null && topFrame?.goalAsts?.[subgoalIdx]) {
            return Model.buildDisplayedAst(topFrame.goalAsts[subgoalIdx]);
        }
        const activeAst = topFrame?.goalAst || Model.state.currentGoalAst || goalExpr;
        return Model.buildDisplayedAst(activeAst);
    },

    hasDisplayedExpression(goalExpr, branchIdx = null, subgoalIdx = null) {
        const displayedGoal = this.getDisplayedGoalExpr(goalExpr, subgoalIdx);
        const items = Model.getActiveItems(branchIdx);
        return items.some(it =>
            Model.exprEquals(this.getDisplayedItemExpr(it), displayedGoal) ||
            Model.exprEquals(it.expr, displayedGoal) ||
            (goalExpr && Model.exprEquals(it.expr, goalExpr))
        );
    },

    checkGoalSatisfied() {
        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        const customSatisfied = topFrame && this.craftHandlers?.[topFrame.kind]?.isSatisfied;
        if (customSatisfied) return customSatisfied(topFrame);
        if (topFrame && topFrame.kind === 'disjunction-elim') {
            View.updateDualInsetDoors(topFrame.solvedBranches);
            return topFrame.solvedBranches.size >= 2;
        }

        const desktop = document.getElementById('assumptionsColumn');
        if (!desktop) return false;
        if (topFrame && topFrame.kind === 'disjunction') {
            topFrame.solvedGoals.clear();
            topFrame.goals.forEach((g, idx) => {
                if (this.hasDisplayedExpression(g, null, idx)) {
                    topFrame.solvedGoals.add(g);
                }
            });
            if (this.hasDisplayedExpression(topFrame.goal)) {
                topFrame.goals.forEach(g => topFrame.solvedGoals.add(g));
            }
            View.renderDisjunctionDoors(topFrame.goals, topFrame.solvedGoals);
            if (topFrame.recordLemma && !topFrame.recordedMinted && topFrame.recordedGoal && topFrame.solvedGoals.has(topFrame.recordedGoal)) {
                this.tryMintFrameRecordedPotion(topFrame);
            }
            if (topFrame.solvedGoals.size > 0) {
                View.setHintById('cleared_walk_door', { solved: true });
                return true;
            }
            return false;
        }
        if (topFrame && topFrame.kind === 'conjunction') {
            const prevSolvedGoals = new Set(topFrame.solvedGoals);
            const newlySolved = [];
            topFrame.solvedGoals.clear();
            topFrame.goals.forEach((g, idx) => {
                if (this.hasDisplayedExpression(g, null, idx)) {
                    topFrame.solvedGoals.add(g);
                    if (!prevSolvedGoals.has(g)) newlySolved.push(g);
                }
            });
            if (newlySolved.length > 0 && !this._suppressConjunctionSubgoalLog) {
                queueMicrotask(() => {
                    if (Model.state.proofStack[Model.state.proofStack.length - 1] !== topFrame) return;
                    const steps = topFrame.logNode?.steps;
                    const lastStep = Array.isArray(steps) && steps.length > 0 ? steps[steps.length - 1] : null;
                    if (newlySolved.length === 1 && lastStep?.kind === 'step' && Array.isArray(lastStep.segments) && lastStep.segments.length > 0) {
                        const lastSeg = lastStep.segments[lastStep.segments.length - 1];
                        if (typeof lastSeg.text === 'string' && lastSeg.text.endsWith('.') && !lastSeg.text.endsWith(', as desired.')) {
                            lastSeg.text = `${lastSeg.text.slice(0, -1)}, as desired.`;
                            return;
                        }
                    }
                    newlySolved.forEach(g => {
                        this.appendProofLogStep([
                            { text: 'Thus ' },
                            { expr: g },
                            { text: this.holdsSuffix(g, ', as desired.') }
                        ], { parentNode: topFrame.logNode });
                    });
                });
            }
            View.updateGoalDisplay(topFrame.goal, topFrame.solvedGoals);
            View.updateDoorLocks(topFrame.goals, topFrame.solvedGoals);
            if (topFrame.recordLemma && !topFrame.recordedMinted && topFrame.recordedGoal && topFrame.solvedGoals.has(topFrame.recordedGoal)) {
                this.tryMintFrameRecordedPotion(topFrame);
            }

            if (topFrame.goals.every(g => topFrame.solvedGoals.has(g))) {
                setTimeout(() => this.unlockDoor(), 500);
                return true;
            }
            return false;
        }

        if (this.hasDisplayedExpression(Model.state.currentGoal)) {
            setTimeout(() => this.unlockDoor(), 500);
            return true;
        }
        return false;
    },

    unlockDoor() {
        const exitDoor = document.getElementById('exitDoor');
        if (!exitDoor || exitDoor.classList.contains('unlocked')) return;

        exitDoor.classList.add('unlocked');
        document.getElementById('goalDisplay')?.classList.add('unlocked');

        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        if (Model.state.proofStack.length > 0) {
            if (topFrame?.logNode && topFrame.logNode.steps.length === 0 && topFrame.kind !== 'conjunction' && topFrame.kind !== 'disjunction-elim') {
                this.appendProofLogStep([{ text: 'This holds by assumption.' }], { parentNode: topFrame.logNode });
            }
            if (topFrame?.recordLemma && !topFrame.recordedMinted) {
                this.tryMintFrameRecordedPotion(topFrame);
            }
            View.setHintById('cleared', { solved: true });
            exitDoor.onclick = () => this.exitInceptLayer();
            return;
        }

        const { currentLevelId, maxUnlockedIndex, unlockedPotions } = Model.state;
        const currentIdx = Model.getLevelIndex(currentLevelId);
        document.getElementById(`dot-${currentLevelId}`)?.classList.add('completed');

        const showClearedHint = () => {
            if (Model.state.currentLevelId !== currentLevelId) return;
            if (currentLevelId === 'awakening') {
                View.setHintById('awakening_cleared_walk_door', { solved: true });
            } else {
                View.setHintById('cleared', { solved: true });
            }
        };

        if (currentLevelId !== 'awakening') {
            showClearedHint();
        }

        this.markProofLogSolved();
        Model.markLevelCompleted(currentLevelId);

        const nextLevel = Model.getNextLevel(currentLevelId);
        if (nextLevel) {
            Model.state.maxUnlockedIndex = Math.max(maxUnlockedIndex, currentIdx + 1);
            View.updateLevelDots();
            exitDoor.onclick = () => this.loadLevel(nextLevel.id);
        }

        const autoPotionId = `level_${currentLevelId}`;
        if (!unlockedPotions.has(autoPotionId)) {
            const generatedDef = Model.createLevelPotion(currentLevelId);
            if (generatedDef) {
                generatedDef.dungeon = Model.state.currentDungeon;
                DATA.POTIONS[autoPotionId] = generatedDef;
                View.presentPotionRewardsSequentially(
                    [autoPotionId],
                    currentLevelId === 'awakening' ? { onCodexComplete: showClearedHint } : {}
                );
            } else if (currentLevelId === 'awakening') {
                showClearedHint();
            }
        } else if (currentLevelId === 'awakening') {
            showClearedHint();
        }
    },

    shatterDoor() {
        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        if (topFrame && topFrame.kind === 'disjunction-elim') {
            return;
        }
        if (topFrame && topFrame.kind === 'disjunction') {
            topFrame.goals.forEach(g => topFrame.solvedGoals.add(g));
            View.renderDisjunctionDoors(topFrame.goals, topFrame.solvedGoals);
            View.setHintById('contradiction_dual_doors', { solved: true });
            return;
        }

        const exitDoor = document.getElementById('exitDoor');
        if (!exitDoor || exitDoor.classList.contains('unlocked') || exitDoor.classList.contains('shattered')) return;

        View.shatterDoor();

        if (Model.state.proofStack.length > 0) {
            View.setHintById('contradiction_shattered_return', { solved: true });
            exitDoor.onclick = () => this.exitInceptLayer();
            return;
        }

        const { currentLevelId, maxUnlockedIndex, unlockedPotions } = Model.state;
        const currentIdx = Model.getLevelIndex(currentLevelId);
        this.markProofLogSolved();
        Model.markLevelCompleted(currentLevelId);
        document.getElementById(`dot-${currentLevelId}`)?.classList.add('completed');
        View.setHintById('contradiction_shattered_exit', { solved: true });

        const nextLevel = Model.getNextLevel(currentLevelId);
        if (nextLevel) {
            Model.state.maxUnlockedIndex = Math.max(maxUnlockedIndex, currentIdx + 1);
            View.updateLevelDots();
            exitDoor.onclick = () => this.loadLevel(nextLevel.id);
        }

        const autoPotionId = `level_${currentLevelId}`;
        if (!unlockedPotions.has(autoPotionId)) {
            const generatedDef = Model.createLevelPotion(currentLevelId);
            if (generatedDef) {
                generatedDef.dungeon = Model.state.currentDungeon;
                DATA.POTIONS[autoPotionId] = generatedDef;
                View.presentPotionRewardsSequentially([autoPotionId]);
            }
        }
    },

    // --- Codex, Potions, Cauldron, Reformulation & Propositional Spells ---
    resolveCodexBody(entry) {
        if (!entry) return '';
        if (entry.body) return entry.body;
        if (entry.sharedRef && DATA.CODEX_SHARED_RULES?.[entry.sharedRef]) {
            return DATA.CODEX_SHARED_RULES[entry.sharedRef];
        }
        return '';
    },

    findBaseCodexEntry(id) {
        for (const cat of DATA.CODEX_CATEGORIES) {
            for (const entry of (DATA.CODEX[cat.id] || [])) {
                if (entry.id === id) {
                    const resolved = { catId: cat.id, ...entry, body: this.resolveCodexBody(entry) };
                    delete resolved.subcases;
                    return resolved;
                }
                if (Array.isArray(entry.subcases)) {
                    const sub = entry.subcases.find(s => s.id === id);
                    if (sub) {
                        return {
                            catId: cat.id,
                            parentId: entry.id,
                            parentTitle: entry.title,
                            ...sub,
                            body: this.resolveCodexBody(sub),
                            modalTitle: View.formatCodexSubcaseDisplayTitle(entry.title, sub.title)
                        };
                    }
                }
            }
        }
        return null;
    },

    getCodexEntriesBySharedRef(sharedRef) {
        if (!sharedRef) return [];
        const matches = [];
        for (const cat of DATA.CODEX_CATEGORIES) {
            for (const entry of (DATA.CODEX[cat.id] || [])) {
                if (entry.sharedRef === sharedRef) matches.push(entry.id);
                if (Array.isArray(entry.subcases)) {
                    for (const sub of entry.subcases) {
                        if (sub.sharedRef === sharedRef) matches.push(sub.id);
                    }
                }
            }
        }
        return matches;
    },

    unlockCodexEntry(id, overrides = {}, { silent = false, deferSave = false } = {}) {
        const base = this.findBaseCodexEntry(id);
        if (!base) return null;
        const title = overrides.title || base.title;
        const body = overrides.body || base.body;
        const sharedRef = overrides.sharedRef || base.sharedRef || null;
        const existing = Model.state.unlockedCodex.get(id);
        if (existing && existing.title === title && existing.body === body) return null;

        const isUpdate = Boolean(existing);
        const displayTitle = base.parentTitle
            ? View.formatCodexSubcaseDisplayTitle(base.parentTitle, title)
            : title;
        const entry = {
            id,
            catId: base.catId,
            parentId: base.parentId || null,
            parentTitle: base.parentTitle || null,
            modalTitle: overrides.modalTitle || displayTitle,
            sharedRef,
            title,
            body,
            unread: !silent
        };

        const commit = () => {
            Model.state.unlockedCodex.set(id, entry);
            // If this entry shares a rule with another unlocked guide entry, keep both populated in sync
            if (sharedRef) {
                for (const siblingId of this.getCodexEntriesBySharedRef(sharedRef)) {
                    if (siblingId === id) continue;
                    const siblingExisting = Model.state.unlockedCodex.get(siblingId);
                    if (siblingExisting && siblingExisting.body !== body) {
                        siblingExisting.body = body;
                    }
                }
            }
        };

        if (!deferSave) {
            commit();
            if (silent) View.renderCodexSidebar();
        }
        return { entry, isUpdate, commit };
    },

    unlockCodexEntries(specs = [], onComplete = null) {
        const silentCommits = [];
        const rawQueue = specs
            .map(s => {
                const isSilent = Boolean(s.silent);
                const res = this.unlockCodexEntry(s.id, s, { silent: isSilent, deferSave: true });
                if (!res) return null;
                if (isSilent) {
                    silentCommits.push(res.commit);
                    return null;
                }
                return res;
            })
            .filter(Boolean);

        // Deduplicate unlock modal cards when multiple unlocked entries point to the same sharedRef
        const modalQueue = [];
        const bySharedRef = new Map();
        for (const item of rawQueue) {
            const ref = item.entry.sharedRef;
            if (!ref) {
                modalQueue.push({
                    ...item,
                    commits: [item.commit]
                });
                continue;
            }
            if (!bySharedRef.has(ref)) {
                const cloned = {
                    ...item,
                    entry: { ...item.entry },
                    commits: [item.commit],
                    allIds: [item.entry.id],
                    allTitles: [item.entry.modalTitle || item.entry.title]
                };
                bySharedRef.set(ref, cloned);
                modalQueue.push(cloned);
            } else {
                const prev = bySharedRef.get(ref);
                prev.commits.push(item.commit);
                prev.allIds.push(item.entry.id);
                const nextTitle = item.entry.modalTitle || item.entry.title;
                if (!prev.allTitles.includes(nextTitle)) {
                    prev.allTitles.push(nextTitle);
                    prev.entry.modalTitle = prev.allTitles.join(' & ');
                }
            }
        }

        if (modalQueue.length) {
            // Attach any deferred silent commits (e.g. true_prove) so they populate when "Save to Guide" is clicked
            if (silentCommits.length) {
                modalQueue[0].commits.push(...silentCommits);
            }
            View.presentCodexUnlocksSequentially(modalQueue, onComplete);
        } else {
            if (silentCommits.length) {
                silentCommits.forEach(fn => fn());
                View.renderCodexSidebar();
            }
            if (onComplete) onComplete();
        }
    }
};
