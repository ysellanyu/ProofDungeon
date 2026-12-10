/**
 * Core Shared Controller — Drag/Drop, Desktop Membrane, Spell Drawer & Navigation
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

    init() {
        document.addEventListener('keydown', (ev) => {
            if (ev.key === 'Escape') {
                if (this.etchPicking) {
                    this.cancelEtchPicker();
                    return;
                }
                if (document.getElementById('etchModal')) {
                    this.closeEtchModal();
                    return;
                }
                if (Model.state.armedSpell) this.disarmSpell();
                this.setSpellDrawerOpen(false);
            } else if (ev.key === 'Enter' && document.getElementById('etchModal') && !this.etchPicking) {
                const confirmBtn = document.getElementById('etchConfirmBtn');
                if (confirmBtn && !confirmBtn.disabled) {
                    ev.preventDefault();
                    this.confirmEtchDefinition();
                }
            }
        });

        document.addEventListener('click', (ev) => {
            if (this.etchPicking) {
                if (ev.target?.closest?.('#etchPickerBanner')) return;
                const targetItem = ev.target?.closest?.('.desktop-item, .goal-display, .bezel-assumption');
                if (!ev.target?.closest?.('.etch-pickable') && targetItem) {
                    const fallbackExpr = targetItem.dataset?.value || targetItem.dataset?.expr || targetItem.innerText?.trim();
                    if (fallbackExpr) {
                        ev.preventDefault();
                        ev.stopPropagation();
                        this.pickEtchExpression(fallbackExpr, targetItem);
                        return;
                    }
                }
                const pickEl = ev.target?.closest?.('.etch-pickable');
                ev.preventDefault();
                ev.stopPropagation();
                if (pickEl) {
                    const expr = pickEl.dataset.etchExpr;
                    if (expr) {
                        this.pickEtchExpression(expr, pickEl);
                    }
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

        if (activated.levelId) {
            this.loadLevel(activated.levelId);
        }
    },

    loadLevel(levelId) {
        const levelIdx = Model.getLevelIndex(levelId);
        const level = Model.getLevel(levelId);
        if (!level || levelIdx > Model.state.maxUnlockedIndex) return;

        Model.resetLevelState(levelId);
        this.draggedDesktopEl = null;
        this.isDraggingBezelItem = false;
        this.draggedBezelIdx = null;
        this.pendingDisjunctionSplit = null;
        this.etchTokens = [];
        this.etchPicking = false;
        View.dismissEtchModal();

        const overlay = document.getElementById('potionOverlay');
        if (overlay) overlay.innerHTML = '';

        View.updateLevelDots();

        if (levelIdx >= 1 && !Model.state.grimoireCollected) {
            this.collectGrimoire({ animate: false });
        }
        if (levelIdx >= 1 && !Model.state.guideCollected) {
            this.collectGuide({ animate: false });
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

        View.updatePotionAvailability(level.inertPotions || []);
        View.updateSpellAvailability();

        if (levelId === 'awakening' && !Model.state.hasShownLevel1Intro) {
            View.showLevel1IntroModal();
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

    // --- Drag & Drop Handlers ---,

    recordDragStart(el, ev) {
        this.draggedDesktopEl = el;
        const rect = el.getBoundingClientRect();
        this.dragOffsetX = ev.clientX - rect.left;
        this.dragOffsetY = ev.clientY - rect.top;

        if (ev.dataTransfer && typeof ev.dataTransfer.setDragImage === 'function') {
            const scaleX = el.offsetWidth ? rect.width / el.offsetWidth : 1;
            const scaleY = el.offsetHeight ? rect.height / el.offsetHeight : 1;
            ev.dataTransfer.setDragImage(
                el,
                Math.round(this.dragOffsetX / scaleX),
                Math.round(this.dragOffsetY / scaleY)
            );
        }
    },

    allowDrop(ev) {
        ev.preventDefault();
        ev.currentTarget.classList.add('drag-over');
    },

    leaveContainer(ev) {
        ev.currentTarget.classList.remove('drag-over');
    },

    allowInertHover(ev) {
        ev.preventDefault();
    },

    rejectInertDrop(ev, parentId) {
        const container = document.getElementById(parentId);
        const draggedType = ev.dataTransfer.getData('type');

        if (!container || this.draggedDesktopEl === container || draggedType !== 'atom') {
            return;
        }

        ev.preventDefault();
        ev.stopPropagation();
        this.draggedDesktopEl = null;

        container.classList.remove('shake-error');
        void container.offsetWidth;
        container.classList.add('shake-error');

        const existingToast = container.querySelector('.inert-toast');
        if (existingToast) existingToast.remove();

        const toast = document.createElement('div');
        toast.className = 'inert-toast';
        toast.innerText = 'Sealed — combine via potion';
        container.appendChild(toast);

        setTimeout(() => {
            container.classList.remove('shake-error');
            toast.remove();
        }, 1100);
    },

    drag(ev) {
        this.recordDragStart(ev.currentTarget, ev);
        ev.dataTransfer.setData('text/plain', ev.currentTarget.dataset.value);
        ev.dataTransfer.setData('type', 'atom');
        const branch = ev.currentTarget.closest('.desktop-space')?.dataset?.branch;
        if (branch !== undefined) ev.dataTransfer.setData('branch', branch);
    },

    dragSymbol(ev, sym) {
        ev.stopPropagation();
        this.draggedDesktopEl = null;
        ev.dataTransfer.setData('text/plain', sym);
        ev.dataTransfer.setData('type', 'atom');
    },

    dragLevelName(ev, name) {
        if (!document.getElementById('floorNamesLegend')?.classList.contains('names-active')) {
            ev.preventDefault();
            return;
        }
        ev.stopPropagation();
        this.draggedDesktopEl = null;
        if (ev.dataTransfer) {
            ev.dataTransfer.effectAllowed = 'copy';
            ev.dataTransfer.setData('text/plain', name);
            ev.dataTransfer.setData('type', 'level-name');
        }
    },

    handleLevelNameClick(ev, name) {
        if (Model.state.armedSpell === 'clarify' && !Model.isSpellDisabled('clarify')) {
            if (Model.state.definitions && Object.prototype.hasOwnProperty.call(Model.state.definitions, name)) {
                this.selectClarifyDefinition(ev, `custom:${name}`);
            }
            return;
        }
        if (Model.state.armedSpell === 'claim' && !Model.isSpellDisabled('claim')) {
            ev.stopPropagation();
            const branchEl = ev.target?.closest?.('.inset-world');
            const branchIdx = branchEl?.dataset?.branch !== undefined ? Number(branchEl.dataset.branch) : null;
            this.claimProposition(name, branchIdx);
            return;
        }
        if (Model.state.armedSpell !== 'cleave' || Model.isSpellDisabled('cleave')) return;
        const stack = Model.state.proofStack;
        const topFrame = stack[stack.length - 1];
        if (topFrame && topFrame.kind === 'disjunction-elim') return;

        ev.stopPropagation();

        const propStr = Model.canonicalize(name);
        const leftExpr = propStr;
        const rightExpr = Model.canonicalize({ kind: 'negation', operand: Model.parseExpr(propStr) });
        const desktop = document.getElementById('assumptionsColumn');

        if (topFrame && topFrame.kind === 'disjunction') {
            this.pendingDisjunctionSplit = { leftExpr, rightExpr, desktop, mode: 'cleave' };
            if (!Model.state.seenSplitDoorHint) {
                Model.state.seenSplitDoorHint = true;
                View.setHintById('split_choose_door', { params: { goals: topFrame.goals.join(' or ') } });
            }
            View.updateSpellAvailability();
            topFrame.goals.forEach((g, idx) => {
                const col = document.getElementById(`disjDoorCol-${idx}`);
                if (col) {
                    col.onclick = (e) => {
                        e.stopPropagation();
                        this.completePendingDisjunctionSplit(g);
                    };
                }
            });
            return;
        }

        this.executeDisjunctionSplit(leftExpr, rightExpr, desktop, Model.state.currentGoal, 'cleave');
    },

    claimProposition(targetExpr, branchIdx = null) {
        const rawSourceAst = Model.parseExpr(targetExpr);
        const sourceAst = Model.buildDisplayedAst(rawSourceAst);
        const targetGoalStr = Model.formatExpr(sourceAst);

        const container = document.getElementById('gameContainer');
        const stack = Model.state.proofStack;
        const parentFrame = stack[stack.length - 1];
        const fromSplitBranch = parentFrame && parentFrame.kind === 'disjunction-elim';
        const activeBranch = fromSplitBranch ? (branchIdx ?? this.activeBranchIdx ?? 0) : null;

        const desktop = fromSplitBranch
            ? document.getElementById(`assumptionsColumn-${activeBranch}`)
            : document.getElementById('assumptionsColumn');
        if (!desktop) return;

        if (fromSplitBranch) {
            parentFrame.savedBranchItems = {
                0: Model.snapshotActiveItems(0),
                1: Model.snapshotActiveItems(1)
            };
        }

        const savedItems = Model.snapshotActiveItems(activeBranch);
        const inheritedOuter = parentFrame ? Model.cloneItems(parentFrame.outerItems || []) : [];
        const combinedOuterItems = [...inheritedOuter];
        Model.cloneItems(savedItems).forEach(item => {
            if (!combinedOuterItems.some(existing => Model.exprEquals(existing.expr, item.expr))) {
                combinedOuterItems.push(item);
            }
        });

        const frame = {
            kind: 'claim',
            entrySpell: 'claim',
            savedSpellUses: { ...(Model.state.spellUses || {}) },
            savedCauldronUses: Model.state.cauldronUses || 0,
            branchIdx: activeBranch,
            savedItems,
            bezelLocked: Boolean(parentFrame?.bezelLocked || stack.some(f => f.bezelLocked || (f.recordLemma && !f.recordedMinted))),
            outerItems: combinedOuterItems,
            goal: targetGoalStr,
            goalAst: Model.cloneAst(rawSourceAst),
            parentGoal: parentFrame
                ? (parentFrame.kind === 'implication' ? parentFrame.consequent : parentFrame.goal)
                : Model.state.currentGoal,
            parentGoalAst: parentFrame
                ? (parentFrame.goalAst ? Model.cloneAst(parentFrame.goalAst) : Model.parseExpr(parentFrame.kind === 'implication' ? parentFrame.consequent : parentFrame.goal))
                : (Model.state.currentGoalAst ? Model.cloneAst(Model.state.currentGoalAst) : Model.parseExpr(Model.state.currentGoal)),
            goals: [targetGoalStr],
            solvedGoals: new Set()
        };

        stack.push(frame);
        Model.state.workspaceItems = [];
        Model.recordSpellUse('claim');
        container.classList.add('incept-diving');

        setTimeout(() => {
            container.classList.remove('incept-diving');
            container.classList.add('subgoal-layer');

            if (fromSplitBranch) {
                View.restoreSingleInnerWorld(container);
            }
            const singleDesktop = document.getElementById('assumptionsColumn');

            const layerHints = [];
            if (!Model.state.seenInnerSanctumHint) {
                Model.state.seenInnerSanctumHint = true;
                layerHints.push({
                    id: 'layer_inner_sanctum',
                    params: { goal: frame.goal }
                });
            }
            if (combinedOuterItems.length > 0) {
                layerHints.push({ id: 'layer_drag_outer' });
            }

            singleDesktop.innerHTML = '';
            View.setHints(layerHints);
            View.renderBezelAssumptions(container, combinedOuterItems, stack.length, frame.goal);

            Model.state.currentGoal = targetGoalStr;
            Model.state.currentGoalAst = Model.cloneAst(rawSourceAst);
            View.updateGoalDisplay(frame.goalAst || targetGoalStr);
            View.updateDoorLocks();

            View.updateSpellAvailability();
            this.checkGoalSatisfied();
        }, 340);
    },

    dragCompound(ev) {
        const el = ev.currentTarget;
        const { kind, left, right } = el.dataset;
        const op = kind === 'implication' ? '→' : kind === 'conjunction' ? '∧' : '∨';
        this.recordDragStart(el, ev);
        ev.dataTransfer.setData('text/plain', `${left} ${op} ${right}`);
        ev.dataTransfer.setData('type', kind);
        ev.dataTransfer.setData('left', left);
        ev.dataTransfer.setData('right', right);
        const branch = el.closest('.desktop-space')?.dataset?.branch;
        if (branch !== undefined) ev.dataTransfer.setData('branch', branch);
    },

    dragFromBezel(ev, idx) {
        const stack = Model.state.proofStack;
        if (stack.some(f => f.bezelLocked || (f.recordLemma && !f.recordedMinted))) {
            ev.preventDefault();
            return;
        }
        this.draggedDesktopEl = null;
        this.isDraggingBezelItem = true;
        this.draggedBezelIdx = idx;
        if (ev.dataTransfer) {
            ev.dataTransfer.effectAllowed = 'copyMove';
            ev.dataTransfer.setData('type', 'bezel-import');
            ev.dataTransfer.setData('bezelIdx', String(idx));
            const el = ev.currentTarget;
            if (el && typeof ev.dataTransfer.setDragImage === 'function') {
                const rect = el.getBoundingClientRect();
                const scaleX = el.offsetWidth ? rect.width / el.offsetWidth : 1;
                const scaleY = el.offsetHeight ? rect.height / el.offsetHeight : 1;
                ev.dataTransfer.setDragImage(
                    el,
                    Math.round((ev.clientX - rect.left) / scaleX),
                    Math.round((ev.clientY - rect.top) / scaleY)
                );
            }
        }
    },

    endBezelDrag() {
        this.isDraggingBezelItem = false;
        this.draggedBezelIdx = null;
        const container = document.getElementById('gameContainer');
        container?.classList.remove('membrane-crossing');
        container?.querySelectorAll('.branch-membrane-crossing').forEach(el => el.classList.remove('branch-membrane-crossing'));
    },

    allowDesktopMove(ev) {
        ev.preventDefault();
        if (this.isDraggingBezelItem) {
            if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy';
            const branchWorld = ev.currentTarget?.closest?.('.dual-branch-world');
            if (branchWorld) {
                document.querySelectorAll('.dual-branch-world.branch-membrane-crossing').forEach(el => {
                    if (el !== branchWorld) el.classList.remove('branch-membrane-crossing');
                });
                branchWorld.classList.add('branch-membrane-crossing');
            } else {
                document.getElementById('gameContainer')?.classList.add('membrane-crossing');
            }
        }
    },

    leaveDesktopMembrane(ev) {
        const current = ev.currentTarget;
        const related = ev.relatedTarget;
        if (current && (!related || !current.contains(related))) {
            document.getElementById('gameContainer')?.classList.remove('membrane-crossing');
            current.closest?.('.dual-branch-world')?.classList.remove('branch-membrane-crossing');
        }
    },

    dropOnDesktop(ev) {
        ev.preventDefault();
        ev.stopPropagation();
        const container = document.getElementById('gameContainer');
        const targetEl = ev.currentTarget;
        const branchWorld = targetEl?.closest?.('.dual-branch-world');
        const desktop = targetEl?.classList?.contains('desktop-space')
            ? targetEl
            : branchWorld?.querySelector('.desktop-space') || this.getActiveDesktop();
        const deskRect = desktop.getBoundingClientRect();
        if (desktop?.dataset?.branch !== undefined) {
            this.activeBranchIdx = Number(desktop.dataset.branch);
        }

        const wasBezelDrag = this.isDraggingBezelItem;
        const fallbackBezelIdx = this.draggedBezelIdx;
        this.endBezelDrag();

        const dragType = ev.dataTransfer?.getData('type');
        const stack = Model.state.proofStack;
        if ((dragType === 'bezel-import' || (wasBezelDrag && fallbackBezelIdx !== null)) && stack.length > 0) {
            const rawIdx = ev.dataTransfer?.getData('bezelIdx');
            const idx = rawIdx !== '' && rawIdx !== undefined ? Number(rawIdx) : fallbackBezelIdx;
            const currentFrame = stack[stack.length - 1];
            if (stack.some(f => f.bezelLocked || (f.recordLemma && !f.recordedMinted))) return;
            const item = currentFrame?.outerItems?.[idx];
            if (!item) return;

            const rawBezelX = ev.clientX - deskRect.left - 45;
            const rawBezelY = ev.clientY - deskRect.top - 24;
            const { x: dropX, y: dropY } = View.findNonOverlappingPosition(
                desktop, rawBezelX, rawBezelY, 130, 56
            );

            const branchIdx = desktop?.dataset?.branch !== undefined ? Number(desktop.dataset.branch) : null;
            const importedEl = this.spawnExpression(item.expr, {
                desktop,
                branchIdx,
                inert: Boolean(item.inert),
                generic: Boolean(item.generic),
                derived: false,
                x: dropX,
                y: dropY,
                allowDuplicate: true
            });

            if (importedEl) {
                View.spawnBrewBubbles(importedEl);
                View.clearHint();

                if (currentFrame?.kind === 'disjunction-elim' && branchIdx !== null) {
                    currentFrame.importedBranches = currentFrame.importedBranches || [new Set(), new Set()];
                    currentFrame.importedBranches[branchIdx]?.add(idx);
                    if (currentFrame.importedBranches[0]?.has(idx) && currentFrame.importedBranches[1]?.has(idx)) {
                        const bezelEl = container?.querySelector(`.bezel-assumption[data-bezel-idx="${idx}"]`);
                        if (bezelEl) bezelEl.classList.add('imported');
                    }
                } else {
                    const bezelEl = container?.querySelector(`.bezel-assumption[data-bezel-idx="${idx}"]`);
                    if (bezelEl) bezelEl.classList.add('imported');
                }
                View.updateSpellAvailability();
            }
            return;
        }

        if (!this.draggedDesktopEl) return;

        const elRect = this.draggedDesktopEl.getBoundingClientRect();
        const rawX = ev.clientX - deskRect.left - this.dragOffsetX;
        const rawY = ev.clientY - deskRect.top - this.dragOffsetY;
        const elW = elRect.width || this.draggedDesktopEl.offsetWidth || 84;
        const elH = elRect.height || this.draggedDesktopEl.offsetHeight || 42;
        const { x: newX, y: newY } = View.findNonOverlappingPosition(
            desktop, rawX, rawY, elW, elH, this.draggedDesktopEl.id
        );

        this.draggedDesktopEl.style.left = `${newX}px`;
        this.draggedDesktopEl.style.top = `${newY}px`;
        const movedItem = Model.findItemById(this.draggedDesktopEl.dataset.itemId);
        if (movedItem) {
            movedItem.x = newX;
            movedItem.y = newY;
        }
        this.draggedDesktopEl = null;
    },

    dropOnSlot(ev) {
        ev.preventDefault();
        ev.stopPropagation();
        this.draggedDesktopEl = null;
        const slot = ev.currentTarget;
        slot.classList.remove('drag-over');

        const draggedExpr = Model.formatDraggedProposition(ev.dataTransfer);
        const expectedVal = slot.dataset.expects;
        const yieldVal = slot.dataset.yields;
        const parentId = slot.dataset.parent;
        const targetDesktop = slot.closest('.desktop-space') || this.getActiveDesktop();
        if (targetDesktop?.dataset?.branch !== undefined) {
            this.activeBranchIdx = Number(targetDesktop.dataset.branch);
        }

        if (draggedExpr && Model.exprEquals(draggedExpr, expectedVal)) {
            View.clearHint();
            slot.classList.add('satisfied', 'pop-anim');
            const outSlot = document.getElementById(`${parentId}-out`);
            if (outSlot) outSlot.classList.add('unlocked-result', 'pop-anim');
            this.spawnProposition(yieldVal, { desktop: targetDesktop });

            setTimeout(() => {
                slot.classList.remove('satisfied', 'pop-anim');
                if (outSlot) outSlot.classList.remove('unlocked-result', 'pop-anim');
            }, 600);
        }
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

    arePotionPremisesSatisfied(def = Model.getActivePotionDef()) {
        if (!def) return false;
        return def.premises.every((_, idx) =>
            document.getElementById(`potionSlot-${idx}`)?.classList.contains('satisfied')
        );
    },

    setSpellDrawerOpen(open) {
        const spellsBar = document.getElementById('spellsBar');
        const toggleBtn = document.getElementById('spellBarToggle');
        if (!spellsBar) return;
        spellsBar.classList.toggle('open', Boolean(open));
        if (toggleBtn) toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    },

    toggleSpellDrawer() {
        const spellsBar = document.getElementById('spellsBar');
        if (!spellsBar || spellsBar.classList.contains('locked')) return;
        this.setSpellDrawerOpen(!spellsBar.classList.contains('open'));
    },

    castSpell(spellId) {
        if (Model.isSpellDisabled(spellId)) return;
        const def = DATA.SPELLS[spellId];
        if (!def) return;

        if (spellId === 'etch') {
            if (Model.state.armedSpell) this.disarmSpell();
            this.setSpellDrawerOpen(false);
            this.openEtchModal();
            return;
        }

        if (Model.state.armedSpell === spellId) {
            this.disarmSpell();
            this.setSpellDrawerOpen(false);
            return;
        }

        if (Model.state.currentLevelId === 'awakening' || Model.state.currentLevelId === 'conj_intro') {
            View.clearHint();
        }

        Model.state.armedSpell = spellId;
        if (spellId === 'reformulate') {
            Model.state.reformulateTarget = null;
        }
        View.updateSpellAvailability();
        this.setSpellDrawerOpen(false);
    },

    disarmSpell() {
        Model.state.armedSpell = null;
        Model.state.reformulateTarget = null;
        Model.state.selectedClarifyDef = null;
        this.pendingDisjunctionSplit = null;
        document.querySelectorAll('#exitDoorsContainer .door-column').forEach(col => {
            col.onclick = null;
            col.classList.remove('split-door-choice');
        });
        View.updateSpellAvailability();
    },

    handlePropClick(ev) {
        const propEl = ev.currentTarget;
        const item = Model.findItemById(propEl?.dataset?.itemId);
        const exprTarget = item ? item.expr : (propEl?.dataset?.value || '');

        if (Model.state.armedSpell === 'contradiction') {
            if (!Model.exprEquals(exprTarget, 'False')) return;
            ev.stopPropagation();
            this.castContradiction(propEl);
            return;
        }

        if (Model.state.armedSpell === 'clarify') {
            const defId = Model.state.selectedClarifyDef;
            const subEl = ev.target && ev.target.closest ? ev.target.closest('.clarify-subtarget') : null;
            const path = subEl ? (subEl.dataset.clarifyPath || '') : '';

            const clarifiedAst = subEl
                ? Model.clarifyAstAtPath(exprTarget, defId, path)
                : (View.isDirectClarifyMatch(exprTarget) ? Model.clarifyAstAtPath(exprTarget, defId, '') : null);
            if (!clarifiedAst) return;
            ev.stopPropagation();
            View.clearHint();
            Model.recordSpellUse('clarify');

            const targetDesktop = propEl.closest('.desktop-space');
            const posLeft = propEl.offsetLeft;
            const posTop = propEl.offsetTop;

            if (item) {
                item.expr = clarifiedAst;
                item.kind = Model.exprDisplayKind(item.expr);
                item.x = posLeft;
                item.y = posTop;
                propEl.outerHTML = View.createDesktopItemHTML(item);
            }


            const updatedEl = item ? document.getElementById(item.id) : null;
            if (updatedEl && targetDesktop) {
                updatedEl.classList.remove('pop-anim');
                View.placeItemWithoutOverlap(targetDesktop, updatedEl, item, 4);
                this.resolveDesktopOverlaps(updatedEl);
            } else if (!item && targetDesktop) {
                propEl.remove();
                const branchIdx = targetDesktop?.dataset?.branch !== undefined ? Number(targetDesktop.dataset.branch) : null;
                this.spawnExpression(clarifiedAst, {
                    desktop: targetDesktop,
                    branchIdx,
                    x: posLeft,
                    y: posTop,
                    derived: true
                });
            }

            View.refreshLevelNamesLegend();
            View.updateSpellAvailability();
            this.checkGoalSatisfied();
        }
    },

    shatterDoor() {
        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        if (topFrame && topFrame.kind === 'disjunction-elim') {
            [0, 1].forEach(idx => {
                if (Model.hasExpression('False', idx)) {
                    topFrame.solvedBranches.add(idx);
                }
            });
            View.updateDualInsetDoors(topFrame.solvedBranches);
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

    handleGoalClick(branchIdx = null) {
        const armed = Model.state.armedSpell;
        if (!armed || Model.isSpellDisabled(armed)) return;
        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        if (topFrame && (topFrame.kind === 'conjunction' || topFrame.kind === 'disjunction')) return;

        if (armed === 'record') {
            if (!DATA.SPELLS.record.canCast()) return;
            this.recordTargetGoal(Model.state.currentGoal, null);
            return;
        }

        if (armed === 'incept') {
            const def = DATA.SPELLS[armed];
            if (!def || !def.canCast(Model.state.currentGoal)) return;
            this.inceptGoal(branchIdx);
            return;
        }

        if (armed === 'clarify') {
            const defId = Model.state.selectedClarifyDef;
            const ev = typeof window !== 'undefined' ? window.event : null;
            const subEl = ev && ev.target && ev.target.closest ? ev.target.closest('.clarify-subtarget') : null;
            const path = subEl ? (subEl.dataset.clarifyPath || '') : '';
            const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
            const activeGoal = topFrame?.goalAst || Model.state.currentGoalAst || Model.state.currentGoal;
            const canUnfold = subEl
                ? Boolean(Model.clarifyAstAtPath(activeGoal, defId, path))
                : Boolean(View.isDirectClarifyMatch(activeGoal) && Model.clarifyAstAtPath(activeGoal, defId, ''));
            if (!canUnfold) return;
            this.clarifyGoal(path);
        }
    },

    handleSubgoalChipClick(ev, subgoalIdx) {
        const armed = Model.state.armedSpell;
        if (!armed || Model.isSpellDisabled(armed)) return;
        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        if (!topFrame || topFrame.kind !== 'conjunction') return;

        const subExpr = topFrame.goals[subgoalIdx];
        if (!subExpr || topFrame.solvedGoals.has(subExpr)) return;

        ev.stopPropagation();

        if (armed === 'record') {
            if (!DATA.SPELLS.record.canCast()) return;
            this.recordTargetGoal(subExpr, subgoalIdx);
            return;
        }

        if (armed === 'incept') {
            if (!Model.canCraftExpr(subExpr)) return;
            this.inceptGoal(null, subExpr, subgoalIdx);
            return;
        }

        if (armed === 'clarify') {
            const defId = Model.state.selectedClarifyDef;
            const subEl = ev && ev.target && ev.target.closest ? ev.target.closest('.clarify-subtarget') : null;
            const path = subEl ? (subEl.dataset.clarifyPath || '') : '';
            const baseSub = topFrame.goalAsts?.[subgoalIdx] || subExpr;

            const clarifiedAst = subEl
                ? Model.clarifyAstAtPath(baseSub, defId, path)
                : (View.isDirectClarifyMatch(baseSub) ? Model.clarifyAstAtPath(baseSub, defId, '') : null);
            if (!clarifiedAst) return;
            const clarifiedStr = Model.formatExpr(clarifiedAst);
            Model.recordSpellUse('clarify');
            topFrame.goalAsts = topFrame.goalAsts || topFrame.goals.map(g => Model.parseExpr(g));
            topFrame.goalAsts[subgoalIdx] = clarifiedAst;
            topFrame.goals[subgoalIdx] = clarifiedStr;
            if (topFrame.recordLemma && topFrame.recordedGoalIdx === subgoalIdx) {
                topFrame.recordedGoal = clarifiedStr;
                const container = document.getElementById('gameContainer');
                if (container) View.renderBezelAssumptions(container, topFrame.outerItems || [], Model.state.proofStack.length, topFrame.goal);
            }
            topFrame.goal = `${Model.formatCompoundSide(topFrame.goals[0])} ∧ ${Model.formatCompoundSide(topFrame.goals[1])}`;
            Model.state.currentGoal = topFrame.goal;
            View.updateGoalDisplay(topFrame.goal, topFrame.solvedGoals);
            View.refreshLevelNamesLegend();
            View.updateSpellAvailability();
            this.checkGoalSatisfied();
        }
    },

    handleDisjunctionGoalClick(ev, goalIdx) {
        const armed = Model.state.armedSpell;
        if (!armed || Model.isSpellDisabled(armed)) return;
        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        if (!topFrame || topFrame.kind !== 'disjunction') return;

        const subExpr = topFrame.goals[goalIdx];
        if (!subExpr || topFrame.solvedGoals.has(subExpr)) return;

        ev.stopPropagation();

        if (armed === 'record') {
            if (!DATA.SPELLS.record.canCast()) return;
            this.recordTargetGoal(subExpr, goalIdx);
            return;
        }

        if (armed === 'incept') {
            if (!Model.canCraftExpr(subExpr)) return;
            this.inceptGoal(null, subExpr, goalIdx);
            return;
        }

        if (armed === 'clarify') {
            const defId = Model.state.selectedClarifyDef;
            const subEl = ev && ev.target && ev.target.closest ? ev.target.closest('.clarify-subtarget') : null;
            const path = subEl ? (subEl.dataset.clarifyPath || '') : '';
            const baseSub = topFrame.goalAsts?.[goalIdx] || subExpr;

            const clarifiedAst = subEl
                ? Model.clarifyAstAtPath(baseSub, defId, path)
                : (View.isDirectClarifyMatch(baseSub) ? Model.clarifyAstAtPath(baseSub, defId, '') : null);
            if (!clarifiedAst) return;
            const clarifiedStr = Model.formatExpr(clarifiedAst);
            Model.recordSpellUse('clarify');
            topFrame.goalAsts = topFrame.goalAsts || topFrame.goals.map(g => Model.parseExpr(g));
            topFrame.goalAsts[goalIdx] = clarifiedAst;
            topFrame.goals[goalIdx] = clarifiedStr;
            if (topFrame.recordLemma && topFrame.recordedGoalIdx === goalIdx) {
                topFrame.recordedGoal = clarifiedStr;
                const container = document.getElementById('gameContainer');
                if (container) View.renderBezelAssumptions(container, topFrame.outerItems || [], Model.state.proofStack.length, topFrame.goal);
            }
            topFrame.goal = `${Model.formatCompoundSide(topFrame.goals[0])} ∨ ${Model.formatCompoundSide(topFrame.goals[1])}`;
            Model.state.currentGoal = topFrame.goal;
            View.renderDisjunctionDoors(topFrame.goals, topFrame.solvedGoals);
            View.refreshLevelNamesLegend();
            View.updateSpellAvailability();
            this.checkGoalSatisfied();
        }
    },

    inceptGoal(branchIdx = null, overrideGoal = null, subgoalIdx = null, opts = {}) {
        const recordLemma = Boolean(opts && opts.recordLemma);
        const targetGoal = overrideGoal || Model.state.currentGoal;
        if (Model.stripOuterParens(targetGoal) === 'True') {
            const stack = Model.state.proofStack;
            const parentFrame = stack[stack.length - 1];
            const fromSplitBranch = parentFrame && parentFrame.kind === 'disjunction-elim';
            const activeBranch = fromSplitBranch ? (branchIdx ?? this.activeBranchIdx ?? 0) : null;
            const stagePremises = Model.snapshotActiveItems(activeBranch).map(it => it.expr);

            Model.recordSpellUse(recordLemma ? 'record' : 'incept');
            const targetDesk = branchIdx !== null
                ? document.getElementById(`assumptionsColumn-${branchIdx}`)
                : null;
            const created = this.spawnProposition('True', targetDesk ? { desktop: targetDesk } : {});
            if (created) View.spawnBrewBubbles(created);
            if (recordLemma) {
                this.mintRecordedPotion(stagePremises, 'True');
            }
            View.updateSpellAvailability();
            return;
        }
        const container = document.getElementById('gameContainer');
        const stack = Model.state.proofStack;
        const parentFrame = stack[stack.length - 1];
        const rawSourceAst = overrideGoal
            ? (subgoalIdx !== null && parentFrame?.goalAsts?.[subgoalIdx]
                ? parentFrame.goalAsts[subgoalIdx]
                : Model.parseExpr(overrideGoal))
            : (parentFrame?.goalAst || Model.state.currentGoalAst || Model.parseExpr(targetGoal));
        const sourceAst = Model.buildDisplayedAst(rawSourceAst);
        const targetGoalStr = Model.formatExpr(sourceAst);

        const impParts = sourceAst.kind === 'implication'
            ? {
                antecedent: Model.formatExpr(sourceAst.left),
                consequent: Model.formatExpr(sourceAst.right),
                leftAst: Model.cloneAst(sourceAst.left),
                rightAst: Model.cloneAst(sourceAst.right)
            }
            : Model.splitImplicationGoal(targetGoalStr);
        const conjParts = !impParts ? (
            sourceAst.kind === 'conjunction'
                ? {
                    left: Model.formatExpr(sourceAst.left),
                    right: Model.formatExpr(sourceAst.right),
                    leftAst: Model.cloneAst(sourceAst.left),
                    rightAst: Model.cloneAst(sourceAst.right)
                }
                : Model.splitConjunctionGoal(targetGoalStr)
        ) : null;
        const disjParts = !impParts && !conjParts ? (
            sourceAst.kind === 'disjunction'
                ? {
                    left: Model.formatExpr(sourceAst.left),
                    right: Model.formatExpr(sourceAst.right),
                    leftAst: Model.cloneAst(sourceAst.left),
                    rightAst: Model.cloneAst(sourceAst.right)
                }
                : Model.splitDisjunctionGoal(targetGoalStr)
        ) : null;
        if (!impParts && !conjParts && !disjParts) return;
        const fromSplitBranch = parentFrame && parentFrame.kind === 'disjunction-elim';
        const activeBranch = fromSplitBranch ? (branchIdx ?? this.activeBranchIdx ?? 0) : null;

        const desktop = fromSplitBranch
            ? document.getElementById(`assumptionsColumn-${activeBranch}`)
            : document.getElementById('assumptionsColumn');
        if (!desktop) return;

        if (fromSplitBranch) {
            parentFrame.savedBranchItems = {
                0: Model.snapshotActiveItems(0),
                1: Model.snapshotActiveItems(1)
            };
        }

        const savedItems = Model.snapshotActiveItems(activeBranch);
        const inheritedOuter = parentFrame ? Model.cloneItems(parentFrame.outerItems || []) : [];
        const combinedOuterItems = [...inheritedOuter];
        Model.cloneItems(savedItems).forEach(item => {
            if (!combinedOuterItems.some(existing => Model.exprEquals(existing.expr, item.expr))) {
                combinedOuterItems.push(item);
            }
        });
        const recordedPremises = savedItems.map(it => it.expr);

        const baseMeta = {
            entrySpell: recordLemma ? 'record' : 'incept',
            savedSpellUses: { ...(Model.state.spellUses || {}) },
            savedCauldronUses: Model.state.cauldronUses || 0,
            branchIdx: activeBranch,
            subgoalIdx,
            savedItems,
            outerItems: combinedOuterItems,
            bezelLocked: Boolean(recordLemma || parentFrame?.bezelLocked || stack.some(f => f.bezelLocked || (f.recordLemma && !f.recordedMinted))),
            recordLemma,
            recordedPremises,
            recordedGoal: targetGoal
        };

        const frame = impParts
            ? {
                kind: 'implication',
                goal: targetGoalStr,
                parentGoalAst: Model.cloneAst(rawSourceAst),
                antecedent: impParts.antecedent,
                antecedentAst: impParts.leftAst,
                consequent: impParts.consequent,
                goalAst: impParts.rightAst,
                goals: [impParts.consequent],
                solvedGoals: new Set(),
                ...baseMeta
            }
            : conjParts
            ? {
                kind: 'conjunction',
                goal: targetGoalStr,
                parentGoalAst: Model.cloneAst(rawSourceAst),
                left: conjParts.left,
                right: conjParts.right,
                goalAsts: [conjParts.leftAst, conjParts.rightAst],
                goals: [conjParts.left, conjParts.right],
                solvedGoals: new Set(),
                ...baseMeta
            }
            : {
                kind: 'disjunction',
                goal: targetGoalStr,
                parentGoalAst: Model.cloneAst(rawSourceAst),
                left: disjParts.left,
                right: disjParts.right,
                goalAsts: [disjParts.leftAst, disjParts.rightAst],
                goals: [disjParts.left, disjParts.right],
                solvedGoals: new Set(),
                ...baseMeta
            };

        stack.push(frame);
        Model.state.workspaceItems = [];
        Model.recordSpellUse(recordLemma ? 'record' : 'incept');
        container.classList.add('incept-diving');

        setTimeout(() => {
            container.classList.remove('incept-diving');
            container.classList.add('subgoal-layer');

            if (fromSplitBranch) {
                View.restoreSingleInnerWorld(container);
            }
            const singleDesktop = document.getElementById('assumptionsColumn');

            const isExhausted = !Model.canCraftMore();
            const hasOuterTrue = combinedOuterItems.some(it => Model.exprEquals(it.expr, 'True'));
            const layerHints = [];

            if (frame.kind === 'implication' && !Model.state.seenHypotheticalHint) {
                Model.state.seenHypotheticalHint = true;
                layerHints.push({
                    id: 'layer_hypothetical',
                    params: { antecedent: frame.antecedent, consequent: frame.consequent }
                });
            } else if (frame.kind !== 'implication' && !Model.state.seenInnerSanctumHint) {
                Model.state.seenInnerSanctumHint = true;
                layerHints.push({
                    id: 'layer_inner_sanctum',
                    params: { goal: frame.goal }
                });
            }

            if (combinedOuterItems.length > 0) {
                layerHints.push({ id: 'layer_drag_outer' });
            }

            if (Model.state.currentLevelId === 'const_implication' && !hasOuterTrue) {
                layerHints.push({ id: 'use_new_potion' });
            }

            if (isExhausted) {
                layerHints.push({ id: 'layer_exhausted' });
            }

            singleDesktop.innerHTML = '';
            View.setHints(layerHints);

            View.renderBezelAssumptions(container, combinedOuterItems, stack.length, frame.goal);

            if (frame.kind === 'implication') {
                this.spawnExpression(frame.antecedentAst || frame.antecedent);
                Model.state.currentGoal = frame.consequent;
                Model.state.currentGoalAst = Model.cloneAst(frame.goalAst);
                View.updateGoalDisplay(frame.goalAst || frame.consequent);
                View.updateDoorLocks();
            } else if (frame.kind === 'disjunction') {
                Model.state.currentGoal = frame.goal;
                Model.state.currentGoalAst = null;
                View.renderDisjunctionDoors(frame.goals, frame.solvedGoals);
            } else {
                Model.state.currentGoal = frame.goal;
                Model.state.currentGoalAst = null;
                View.updateGoalDisplay(frame.goal, frame.solvedGoals);
                View.updateDoorLocks(frame.goals, frame.solvedGoals);
            }

            View.updateSpellAvailability();
            this.checkGoalSatisfied();
            const layerUnlocks = [];
            if (!Model.state.unlockedCodex.has('subgoal_layers')) {
                layerUnlocks.push({ id: 'subgoal_layers' });
            }
            if (frame.kind === 'implication' && !Model.state.unlockedCodex.has('hypothetical_worlds')) {
                layerUnlocks.push({ id: 'hypothetical_worlds' });
            }
            if (layerUnlocks.length) {
                this.unlockCodexEntries(layerUnlocks);
            }
        }, 340);
    },

    cancelInceptLayer() {
        this.pendingDisjunctionSplit = null;
        this.exitInceptLayer(true);
    },

    exitInceptLayer(cancelled = false) {
        const frame = Model.state.proofStack.pop();
        if (!frame) return;

        if (cancelled) {
            if (frame.savedSpellUses) {
                Model.state.spellUses = { ...frame.savedSpellUses };
            } else if (frame.entrySpell) {
                Model.refundSpellUse(frame.entrySpell);
            }
            if (typeof frame.savedCauldronUses === 'number') {
                Model.state.cauldronUses = frame.savedCauldronUses;
            }
            View.updateSpellAvailability();
            View.updatePotionAvailability(Model.getLevel()?.inertPotions || []);
        }

        const container = document.getElementById('gameContainer');
        let desktop = document.getElementById('assumptionsColumn');
        const exitDoor = document.getElementById('exitDoor');

        const innerWorld = document.getElementById('innerWorld');
        if (innerWorld) {
            innerWorld.style.borderColor = '#00b894';
            innerWorld.style.boxShadow = '0 0 32px rgba(0, 184, 148, 0.55), inset 0 0 24px rgba(0, 184, 148, 0.25)';
        }
        View.spawnBrewBubbles(container);

        setTimeout(() => {
            container.querySelectorAll('.bezel-top-bar').forEach(el => el.remove());
            if (innerWorld) {
                innerWorld.style.borderColor = '';
                innerWorld.style.boxShadow = '';
            }

            if (Model.state.proofStack.length === 0) {
                container.classList.remove('subgoal-layer');
            }
            if (frame.kind === 'disjunction-elim') {
                View.restoreSingleInnerWorld(container);
                desktop = document.getElementById('assumptionsColumn');
            }
            container.classList.add('incept-emerging-start');

            View.clearHint();
            const parentFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
            Model.state.currentGoal = parentFrame
                ? (parentFrame.kind === 'implication' ? parentFrame.consequent : parentFrame.goal)
                : (frame.parentGoal || frame.goal);
            Model.state.currentGoalAst = parentFrame
                ? (parentFrame.goalAst ? Model.cloneAst(parentFrame.goalAst) : Model.parseExpr(Model.state.currentGoal))
                : (frame.parentGoalAst ? Model.cloneAst(frame.parentGoalAst) : Model.parseExpr(Model.state.currentGoal));
            if (parentFrame?.kind === 'disjunction-elim') {
                Model.restoreActiveItems(parentFrame.savedBranchItems?.[0], 0);
                Model.restoreActiveItems(parentFrame.savedBranchItems?.[1], 1);
                if (frame.branchIdx !== null && frame.branchIdx !== undefined) {
                    Model.restoreActiveItems(frame.savedItems, frame.branchIdx);
                }
                View.renderDualInsetWorlds(container, parentFrame);
                View.renderBezelAssumptions(container, parentFrame.outerItems, Model.state.proofStack.length, parentFrame.goal);
                [0, 1].forEach(idx => {
                    const bDesk = document.getElementById(`assumptionsColumn-${idx}`);
                    View.renderWorkspaceItems(bDesk, Model.getActiveItems(idx));
                });
                View.updateDualInsetDoors(parentFrame.solvedBranches);
            } else {
                if (parentFrame) {
                    View.renderBezelAssumptions(container, parentFrame.outerItems, Model.state.proofStack.length, parentFrame.goal);
                }
                const restored = Model.restoreActiveItems(frame.savedItems);
                desktop.innerHTML = '';
                View.renderWorkspaceItems(desktop, restored);
            }

            if (exitDoor) {
                exitDoor.onclick = null;
            }
            View.restoreIntactDoor();

            if (!cancelled && parentFrame?.kind === 'conjunction' && frame.subgoalIdx !== null && frame.subgoalIdx !== undefined) {
                const completedSubgoal = parentFrame.goals[frame.subgoalIdx];
                if (completedSubgoal) parentFrame.solvedGoals.add(completedSubgoal);
            }

            if (parentFrame?.kind === 'disjunction-elim') {
                // Dual inset doors already rendered above
            } else if (parentFrame?.kind === 'disjunction') {
                View.renderDisjunctionDoors(parentFrame.goals, parentFrame.solvedGoals);
            } else if (parentFrame?.kind === 'conjunction') {
                View.updateDoorLocks(parentFrame.goals, parentFrame.solvedGoals);
                View.updateGoalDisplay(parentFrame.goal, parentFrame.solvedGoals);
            } else {
                View.updateGoalDisplay(Model.state.currentGoalAst || Model.state.currentGoal);
                View.updateDoorLocks();
            }
            View.updateSpellAvailability();

            void container.offsetWidth;
            container.classList.remove('incept-emerging-start');
            container.classList.add('incept-emerging-settle');

            setTimeout(() => {
                container.classList.remove('incept-emerging-settle');
                if (!cancelled) {
                    const targetDesktop = frame.branchIdx !== null && frame.branchIdx !== undefined
                        ? document.getElementById(`assumptionsColumn-${frame.branchIdx}`)
                        : null;
                    const crystallized = frame.kind === 'claim'
                        ? this.spawnExpression(frame.goalAst || frame.goal, targetDesktop)
                        : frame.kind === 'disjunction-elim'
                        ? this.spawnExpression(frame.parentGoalAst || frame.goal, targetDesktop)
                        : frame.kind === 'implication'
                        ? this.spawnExpression(frame.parentGoalAst || frame.goal, targetDesktop)
                        : frame.kind === 'disjunction'
                        ? this.spawnDisjunction(frame.left, frame.right, targetDesktop)
                        : this.spawnConjunction(frame.left, frame.right, targetDesktop);
                    if (crystallized) {
                        View.spawnBrewBubbles(crystallized);
                    }
                    if (frame.recordLemma && !frame.recordedMinted) {
                        this.tryMintFrameRecordedPotion(frame);
                    }
                }
                View.updateSpellAvailability();
                this.checkGoalSatisfied();
            }, 820);
        }, 420);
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
        if (!Model.hasExpression(goalExpr, branchIdx)) return false;
        const displayedGoal = this.getDisplayedGoalExpr(goalExpr, subgoalIdx);
        const items = Model.getActiveItems(branchIdx);
        return items.some(it => Model.exprEquals(this.getDisplayedItemExpr(it), displayedGoal));
    },

    checkGoalSatisfied() {
        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        if (topFrame && topFrame.kind === 'disjunction-elim') {
            topFrame.solvedBranches.clear();
            topFrame.cases.forEach((_, idx) => {
                if (this.hasDisplayedExpression(topFrame.goal, idx)) {
                    topFrame.solvedBranches.add(idx);
                }
            });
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
            topFrame.solvedGoals.clear();
            topFrame.goals.forEach((g, idx) => {
                if (this.hasDisplayedExpression(g, null, idx)) {
                    topFrame.solvedGoals.add(g);
                }
            });
            View.updateGoalDisplay(topFrame.goal, topFrame.solvedGoals);
            View.updateDoorLocks(topFrame.goals, topFrame.solvedGoals);
            if (topFrame.recordLemma && !topFrame.recordedMinted && topFrame.recordedGoal && topFrame.solvedGoals.has(topFrame.recordedGoal)) {
                this.tryMintFrameRecordedPotion(topFrame);
            }

            if (topFrame.solvedGoals.size === topFrame.goals.length) {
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
    }
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => Controller.init());
} else {
    Controller.init();
}