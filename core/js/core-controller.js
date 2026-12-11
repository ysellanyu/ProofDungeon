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
    },

    addPotionToBook(potionId, { active = true, onCodexComplete = null } = {}) {
        const def = DATA.POTIONS[potionId];
        if (!def || Model.state.unlockedPotions.has(potionId)) {
            if (onCodexComplete) onCodexComplete();
            return;
        }
        const inertPotions = Model.getLevel()?.inertPotions || [];
        const isActive = active && !inertPotions.includes(potionId);
        const isFirstPotionEver = Model.state.unlockedPotions.size === 0;
        Model.state.unlockedPotions.add(potionId);
        if (isActive) Model.state.activePotions.add(potionId);

        if (isFirstPotionEver) {
            View.switchSidebarTab('grimoire');
            this.unlockCodexEntries([
                { id: 'potions' }, { id: 'brew_potions' }
            ], onCodexComplete);
        } else if (onCodexComplete) {
            onCodexComplete();
        }
        View.addPotionCard(potionId, isActive);
    },

    spawnFromPattern(pat, bindings, targetDesktop = null) {
        if (!pat) return null;
        const label = Model.formatPatternLabel(pat, bindings);
        const unfoldedRes = Model.autoUnfoldCustomDefinitionsAst(label);
        const spawnExpr = unfoldedRes.changed ? unfoldedRes.ast : label;
        const contextCol = targetDesktop || this.getActiveDesktop();
        if (!contextCol) return null;
        const branchIdx = contextCol?.dataset?.branch !== undefined ? Number(contextCol.dataset.branch) : null;
        const existing = Model.getActiveItems(branchIdx).find(it => Model.exprEquals(it.expr, spawnExpr));
        if (existing) {
            const existingEl = document.getElementById(existing.id);
            const prevPos = existingEl
                ? { x: existingEl.offsetLeft, y: existingEl.offsetTop }
                : { x: existing.x, y: existing.y };
            const prevOpts = {
                desktop: contextCol,
                branchIdx,
                inert: existing.inert,
                generic: existing.generic,
                derived: existing.derived,
                x: prevPos.x,
                y: prevPos.y
            };
            Model.removeWorkspaceItem(existing.id, branchIdx);
            if (existingEl) existingEl.remove();
            return this.spawnExpression(spawnExpr, prevOpts);
        }
        return this.spawnExpression(spawnExpr, { desktop: contextCol, branchIdx });
    },

    getPotionTargetDesktops(def, lockedBranchIdx = null) {
        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        if (topFrame && topFrame.kind === 'disjunction-elim') {
            if (def.premises.length === 0) {
                return this.getAllDesktops();
            }
            if (lockedBranchIdx !== null && lockedBranchIdx !== undefined) {
                const branchDesk = document.getElementById(`assumptionsColumn-${lockedBranchIdx}`);
                return branchDesk ? [branchDesk] : [];
            }
        }
        const active = this.getActiveDesktop();
        return active ? [active] : [];
    },

    // --- Potions & Cauldron ---,

    deployPotion(potionId) {
        if (!Model.canUseCauldron()) {
            return;
        }
        const inertPotions = Model.getLevel().inertPotions || [];
        if (inertPotions.includes(potionId)) {
            return;
        }
        if (!Model.state.activePotions.has(potionId)) return;

        if (Model.state.activeDeployedPotion) this.resetDeployedPotion();

        View.promotePotionToTop(potionId);
        if (Model.state.currentLevelId === 'const_implication') {
            View.clearHint();
        }

        const def = DATA.POTIONS[potionId];
        if (!def) return;

        Model.state.potionBindings = {};
        Model.state.activeDeployedPotion = potionId;
        Model.state.potionBranchIdx = null;
        View.renderDeployedPotion(potionId);

        if (potionId === 'modus_ponens' && !Model.state.hasExplainedWildcard) {
            Model.state.hasExplainedWildcard = true;
            View.setHintById('wildcard_modus_ponens');
        }

        const activeDef = Model.getActivePotionDef();
        if (activeDef.premises.length === 0 && !Model.hasUnboundConclusionVars(activeDef.conclusion)) {
            Model.recordCauldronUse();
            View.updatePotionAvailability(Model.getLevel()?.inertPotions || []);
            const label = Model.formatPatternLabel(activeDef.conclusion);
            const snapshot = { ...Model.state.potionBindings };
            const targets = this.getPotionTargetDesktops(activeDef, null);
            View.transportConclusionToDesktop(
                label,
                targets.map(desk => () => this.spawnFromPattern(activeDef.conclusion, snapshot, desk))
            );
        }
        this.syncPotionNamesLegendState();
    },

    syncPotionNamesLegendState() {
        const def = Model.getActivePotionDef();
        const needsConclusionNames = Boolean(
            def &&
            this.arePotionPremisesSatisfied(def) &&
            Model.hasUnboundConclusionVars(def.conclusion)
        );
        View.setFloorNamesInteractive(needsConclusionNames);
        if (needsConclusionNames) {
            View.setHintById('wildcard_unbound');
        }
    },

    dropOnConclusionVar(ev, varName) {
        ev.preventDefault();
        ev.stopPropagation();
        this.draggedDesktopEl = null;

        const target = ev.currentTarget;
        target.classList.remove('drag-over');

        const def = Model.getActivePotionDef();
        if (!def) return;

        // Must fill premise wildcards first, and conclusion wildcards only accept items from the NAMES legend
        if (!this.arePotionPremisesSatisfied(def)) return;
        if (ev.dataTransfer?.getData('type') !== 'level-name') return;

        const draggedVal = Model.formatDraggedProposition(ev.dataTransfer);
        if (!draggedVal) return;

        if (!Model.unifyVariables({ [varName]: draggedVal })) {
            this.triggerPotionError();
            return;
        }

        View.clearHint();
        View.renderPotionBindings();
        this.syncPotionNamesLegendState();
        this.tryCompleteDeployedPotion(def);
    },

    tryCompleteDeployedPotion(def) {
        const premisesReady = this.arePotionPremisesSatisfied(def);
        const conclusionReady = !Model.hasUnboundConclusionVars(def.conclusion);

        if (premisesReady && conclusionReady) {
            Model.recordCauldronUse();
            View.updatePotionAvailability(Model.getLevel()?.inertPotions || []);
            View.setFloorNamesInteractive(false);
            const label = Model.formatPatternLabel(def.conclusion);
            const snapshot = { ...Model.state.potionBindings };
            const lockedBranch = Model.state.potionBranchIdx;
            const targets = this.getPotionTargetDesktops(def, lockedBranch);
            View.transportConclusionToDesktop(
                label,
                targets.map(desk => () => this.spawnFromPattern(def.conclusion, snapshot, desk))
            );
        }
    },

    dropOnPotionSlot(ev, slotIndex) {
        ev.preventDefault();
        ev.stopPropagation();
        this.draggedDesktopEl = null;

        const slot = ev.currentTarget;
        slot.classList.remove('drag-over');

        const def = Model.getActivePotionDef();
        if (!def) return;

        const rawBranch = ev.dataTransfer?.getData('branch');
        if (rawBranch !== '' && rawBranch !== undefined) {
            const branchIdx = Number(rawBranch);
            if (Model.state.potionBranchIdx !== null && Model.state.potionBranchIdx !== branchIdx) {
                this.triggerPotionError();
                return;
            }
            Model.state.potionBranchIdx = branchIdx;
            this.activeBranchIdx = branchIdx;
        }

        const expected = def.premises[slotIndex];
        const draggedExpr = Model.formatDraggedProposition(ev.dataTransfer);
        if (!draggedExpr) return;

        const proposed = Model.matchPatternToExpr(expected, draggedExpr, {});
        if (!proposed) {
            this.triggerPotionError();
            return;
        }

        if (!Model.unifyVariables(proposed)) {
            this.triggerPotionError();
            return;
        }

        View.clearHint();
        View.renderPotionBindings();
        slot.classList.add('satisfied');
        this.syncPotionNamesLegendState();
        this.tryCompleteDeployedPotion(def);
    },

    triggerPotionError() {
        const deployed = document.getElementById('deployedPotion');
        if (deployed) {
            deployed.classList.add('shake-error');
            setTimeout(() => this.resetDeployedPotion(), 400);
        }
    },

    resetDeployedPotion() {
        const overlay = document.getElementById('potionOverlay');
        if (overlay) overlay.innerHTML = '';
        Model.state.activeDeployedPotion = null;
        Model.state.potionBindings = {};
        Model.state.potionBranchIdx = null;
        if (Model.state.reformulateTarget === 'cauldron') {
            Model.state.reformulateTarget = null;
        }
        View.setFloorNamesInteractive(false);
        View.updateSpellAvailability();
    },

    // --- Reformulate Spell (Currying / Uncurrying across ⊢ in Cauldron or Level Target) ---,

    isReformulateArmed() {
        return Model.state.armedSpell === 'reformulate' && !Model.isSpellDisabled('reformulate');
    },

    isCauldronReformulateActive() {
        return this.isReformulateArmed() && Model.state.reformulateTarget === 'cauldron';
    },

    isLevelTargetReformulateActive() {
        return this.isReformulateArmed() && Model.state.reformulateTarget === 'level-target';
    },

    selectReformulateTarget(target) {
        if (!this.isReformulateArmed()) return;
        if (target === 'cauldron' && !Model.state.activeDeployedPotion) return;
        if (target === 'level-target' && !Model.getLevelTargetPotionDef()) return;
        if (target === 'level-target' && !Model.state.levelTargetPotionDef) {
            Model.state.levelTargetPotionDef = Model.createLevelPotion(Model.state.currentLevelId);
        }
        Model.state.reformulateTarget = target;
        View.clearHint();
        View.updateSpellAvailability();
        if (Model.state.activeDeployedPotion) {
            View.renderDeployedPotion(Model.state.activeDeployedPotion);
            View.renderPotionBindings();
        }
        View.renderLevelHeader(Model.state.currentLevelId);
    },

    handleCauldronPotionCardClick(ev) {
        if (!this.isReformulateArmed() || Model.state.reformulateTarget === 'cauldron') return;
        ev.preventDefault();
        ev.stopPropagation();
        this.selectReformulateTarget('cauldron');
    },

    handleLevelTargetCardClick(ev) {
        if (Model.state.armedSpell === 'clarify' && !Model.isSpellDisabled('clarify')) {
            const defId = Model.state.selectedClarifyDef;
            if (!defId || !Model.canClarifyLevelTarget(defId)) return;
            ev.preventDefault();
            ev.stopPropagation();
            if (!Model.clarifyLevelTarget(defId)) return;
            Model.applyClarifiedLevelTarget();
            Model.recordSpellUse('clarify');
            View.clearHint();
            const container = document.getElementById('gameContainer');
            if (container) {
                container.classList.remove('opaque-room-locked');
            }
            View.renderWorkspace(Model.state.currentLevelId);
            View.updatePotionAvailability(Model.getLevel()?.inertPotions || []);
            View.updateSpellAvailability();
            const card = document.getElementById('levelTargetPotionCard');
            if (card) View.spawnBrewBubbles(card);
            this.checkGoalSatisfied();
            return;
        }
        if (!this.isReformulateArmed()) return;
        if (!Model.isLevelTargetActionable()) return;
        ev.preventDefault();
        ev.stopPropagation();
        if (Model.state.reformulateTarget !== 'level-target') {
            this.selectReformulateTarget('level-target');
        }
    },

    cancelLevelTargetReformulate(ev) {
        if (ev) {
            ev.preventDefault();
            ev.stopPropagation();
        }
        if (Model.state.isLevelTargetReformulated) {
            const baseDef = Model.createLevelPotion(Model.state.currentLevelId);
            Model.state.levelTargetPotionDef = {
                ...baseDef,
                premises: Model.state.workspaceItems.map(it => Model.exprToPattern(it.expr)),
                conclusion: Model.exprToPattern(Model.state.currentGoal)
            };
        } else {
            Model.state.levelTargetPotionDef = Model.createLevelPotion(Model.state.currentLevelId);
        }
        Model.state.reformulateTarget = null;
        View.renderLevelHeader(Model.state.currentLevelId);
        View.updateSpellAvailability();
    },

    confirmLevelTargetReformulate(ev) {
        if (ev) {
            ev.preventDefault();
            ev.stopPropagation();
        }
        if (!Model.applyReformulatedLevelTarget()) return;
        this.pendingDisjunctionSplit = null;
        if (Model.state.activeDeployedPotion) {
            this.resetDeployedPotion();
        }
        Model.state.reformulateTarget = null;
        Model.recordSpellUse('reformulate');

        const container = document.getElementById('gameContainer');
        if (container) {
            container.classList.remove(
                'subgoal-layer',
                'inner-sanctum',
                'membrane-crossing',
                'incept-diving',
                'incept-emerging-start',
                'incept-emerging-settle'
            );
            container.querySelectorAll('.bezel-top-bar').forEach(el => el.remove());
        }
        View.renderWorkspace(Model.state.currentLevelId);
        View.updatePotionAvailability(Model.getLevel()?.inertPotions || []);
        View.updateSpellAvailability();
        this.checkGoalSatisfied();
    },

    applyLevelTargetReformulate(transformFn) {
        if (!this.isLevelTargetReformulateActive()) return;
        if (!transformFn()) return;
        View.clearHint();
        View.renderLevelHeader(Model.state.currentLevelId);
        const card = document.getElementById('levelTargetPotionCard');
        if (card) View.spawnBrewBubbles(card);
    },

    handleLevelTargetPremiseClick(ev, slotIndex) {
        if (!this.isLevelTargetReformulateActive()) return;
        ev.preventDefault();
        ev.stopPropagation();
        this.applyLevelTargetReformulate(() => Model.curryLevelTargetPremise(slotIndex));
    },

    dragLevelTargetPremise(ev, slotIndex) {
        if (!this.isLevelTargetReformulateActive()) {
            ev.preventDefault();
            return;
        }
        ev.stopPropagation();
        ev.dataTransfer.setData('type', 'level-target-reformulate-curry');
        ev.dataTransfer.setData('slotIndex', String(slotIndex));
    },

    handleLevelTargetAntecedentClick(ev) {
        if (!this.isLevelTargetReformulateActive()) return;
        ev.preventDefault();
        ev.stopPropagation();
        this.applyLevelTargetReformulate(() => Model.uncurryLevelTargetConclusion());
    },

    dragLevelTargetAntecedent(ev) {
        if (!this.isLevelTargetReformulateActive()) {
            ev.preventDefault();
            return;
        }
        ev.stopPropagation();
        ev.dataTransfer.setData('type', 'level-target-reformulate-uncurry');
    },

    allowLevelTargetReformulateDrop(ev) {
        if (!this.isLevelTargetReformulateActive()) return;
        ev.preventDefault();
        ev.stopPropagation();
        ev.currentTarget.classList.add('drag-over');
    },

    dropLevelTargetReformulateToConclusion(ev) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.currentTarget.classList.remove('drag-over');
        if (ev.dataTransfer?.getData('type') !== 'level-target-reformulate-curry') return;
        const slotIndex = Number(ev.dataTransfer.getData('slotIndex'));
        if (Number.isNaN(slotIndex)) return;
        this.applyLevelTargetReformulate(() => Model.curryLevelTargetPremise(slotIndex));
    },

    dropLevelTargetReformulateToPremises(ev) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.currentTarget.classList.remove('drag-over');
        if (ev.dataTransfer?.getData('type') !== 'level-target-reformulate-uncurry') return;
        this.applyLevelTargetReformulate(() => Model.uncurryLevelTargetConclusion());
    },

    applyReformulate(transformFn) {
        if (!this.isCauldronReformulateActive() || !Model.state.activeDeployedPotion) return;
        const def = Model.getActivePotionDef();
        if (!def) return;

        const satisfiedIndices = def.premises
            .map((_, idx) => (document.getElementById(`potionSlot-${idx}`)?.classList.contains('satisfied') ? idx : -1))
            .filter(idx => idx >= 0);

        if (!transformFn()) return;

        View.clearHint();
        View.renderDeployedPotion(Model.state.activeDeployedPotion);
        satisfiedIndices.forEach(idx => {
            document.getElementById(`potionSlot-${idx}`)?.classList.add('satisfied');
        });
        View.renderPotionBindings();
        this.syncPotionNamesLegendState();
        const deployed = document.getElementById('deployedPotion');
        if (deployed) View.spawnBrewBubbles(deployed);
        this.tryCompleteDeployedPotion(Model.getActivePotionDef());
    },

    handleReformulatePremiseClick(ev, slotIndex) {
        if (!this.isCauldronReformulateActive()) return;
        ev.preventDefault();
        ev.stopPropagation();
        if (document.getElementById(`potionSlot-${slotIndex}`)?.classList.contains('satisfied')) return;
        this.applyReformulate(() => Model.curryDeployedPremise(slotIndex));
    },

    dragReformulatePremise(ev, slotIndex) {
        if (!this.isCauldronReformulateActive()) {
            ev.preventDefault();
            return;
        }
        if (document.getElementById(`potionSlot-${slotIndex}`)?.classList.contains('satisfied')) {
            ev.preventDefault();
            return;
        }
        ev.stopPropagation();
        ev.dataTransfer.setData('type', 'reformulate-curry');
        ev.dataTransfer.setData('slotIndex', String(slotIndex));
    },

    handleReformulateAntecedentClick(ev) {
        if (!this.isCauldronReformulateActive()) return;
        ev.preventDefault();
        ev.stopPropagation();
        this.applyReformulate(() => Model.uncurryDeployedConclusion());
    },

    dragReformulateAntecedent(ev) {
        if (!this.isCauldronReformulateActive()) {
            ev.preventDefault();
            return;
        }
        ev.stopPropagation();
        ev.dataTransfer.setData('type', 'reformulate-uncurry');
    },

    allowReformulateDrop(ev, expectedMode) {
        if (!this.isCauldronReformulateActive()) return;
        ev.preventDefault();
        ev.stopPropagation();
        ev.currentTarget.classList.add('drag-over');
    },

    dropReformulateToConclusion(ev) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.currentTarget.classList.remove('drag-over');
        if (ev.dataTransfer?.getData('type') !== 'reformulate-curry') return;
        const slotIndex = Number(ev.dataTransfer.getData('slotIndex'));
        if (Number.isNaN(slotIndex)) return;
        this.applyReformulate(() => Model.curryDeployedPremise(slotIndex));
    },

    dropReformulateToPremises(ev) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.currentTarget.classList.remove('drag-over');
        if (ev.dataTransfer?.getData('type') !== 'reformulate-uncurry') return;
        this.applyReformulate(() => Model.uncurryDeployedConclusion());
    },

    // --- Spells & Nested Crafting ---,

    selectClarifyDefinition(ev, defId) {
        if (Model.state.armedSpell !== 'clarify' || Model.isSpellDisabled('clarify')) return;
        const exists = Model.getLevelDefinitions().some(d => d.id === defId);
        if (!exists) return;
        if (ev) ev.stopPropagation();
        Model.state.selectedClarifyDef = Model.state.selectedClarifyDef === defId ? null : defId;
        View.updateSpellAvailability();
    },

    openEtchModal() {
        if (Model.isSpellDisabled('etch')) return;
        this.etchTokens = [];
        this.etchPicking = false;
        View.showEtchModal();
        View.refreshEtchPickTargets();
    },

    closeEtchModal() {
        this.etchTokens = [];
        this.etchPicking = false;
        View.dismissEtchModal();
        View.refreshEtchPickTargets();
    },

    startEtchPicker() {
        const modal = document.getElementById('etchModal');
        if (!modal) return;
        this.etchPicking = true;
        modal.classList.add('etch-modal-suspended');
        View.refreshEtchPickTargets();
    },

    cancelEtchPicker() {
        if (!this.etchPicking) return;
        this.etchPicking = false;
        const modal = document.getElementById('etchModal');
        if (modal) modal.classList.remove('etch-modal-suspended');
        View.refreshEtchPickTargets();
    },

    tokenizeEtchAst(ast) {
        if (!ast) return [];
        if (typeof Model.tokenizeFormula === 'function') {
            return Model.tokenizeFormula(Model.formatExpr(ast));
        }
        if (ast.kind === 'const') return [ast.val];
        if (ast.kind === 'atom') return [ast.name];
        if (ast.kind === 'negation') {
            const inner = this.tokenizeEtchAst(ast.operand);
            const needsParens = ast.operand && ast.operand.kind !== 'atom' && ast.operand.kind !== 'const' && ast.operand.kind !== 'negation';
            return needsParens ? ['¬', '(', ...inner, ')'] : ['¬', ...inner];
        }
        const opMap = {
            conjunction: '∧',
            disjunction: '∨',
            implication: '→',
            biimplication: '⇔'
        };
        const op = opMap[ast.kind];
        if (!op) return [];
        const wrapSide = (side) => {
            const toks = this.tokenizeEtchAst(side);
            const compound = side && side.kind !== 'atom' && side.kind !== 'const' && side.kind !== 'negation';
            return compound ? ['(', ...toks, ')'] : toks;
        };
        return [...wrapSide(ast.left), op, ...wrapSide(ast.right)];
    },

    pickEtchExpression(exprStr, sourceEl = null) {
        if (!this.etchPicking) return;
        const ast = Model.parseExpr(exprStr);
        if (!ast) return;
        this.etchPicking = false;

        const exprTokens = this.tokenizeEtchAst(ast);
        if (!exprTokens.length) return;

        const isCompound = ast.kind !== 'atom' && ast.kind !== 'const';
        const prevTok = this.etchTokens.length > 0 ? this.etchTokens[this.etchTokens.length - 1] : null;
        const isOp = (t) => ['¬', '∧', '∨', '→', '⇔'].includes(t);
        const isValueEnd = (t) => t && !isOp(t) && t !== '(';

        // If user already entered a formula without a trailing connective, replace it cleanly
        if (isValueEnd(prevTok)) {
            this.etchTokens = [];
        }

        const needsParens = isCompound && this.etchTokens.length > 0 && isOp(this.etchTokens[this.etchTokens.length - 1]);
        if (needsParens) {
            this.etchTokens.push('(', ...exprTokens, ')');
        } else {
            this.etchTokens.push(...exprTokens);
        }

        if (sourceEl) {
            sourceEl.classList.remove('etch-picked-flash');
            void sourceEl.offsetWidth;
            sourceEl.classList.add('etch-picked-flash');
            View.spawnBrewBubbles(sourceEl);
        }

        const modal = document.getElementById('etchModal');
        if (modal) modal.classList.remove('etch-modal-suspended');
        View.refreshEtchPickTargets();
        View.updateEtchPreview();
    },

    appendEtchToken(tok) {
        this.etchTokens.push(tok);
        View.updateEtchPreview();
    },

    backspaceEtchToken() {
        this.etchTokens.pop();
        View.updateEtchPreview();
    },

    clearEtchTokens() {
        this.etchTokens = [];
        View.updateEtchPreview();
    },

    confirmEtchDefinition() {
        const useNameToggle = document.getElementById('etchUseNameToggle');
        const shouldName = Boolean(useNameToggle && useNameToggle.checked);
        const nameInput = document.getElementById('etchNameInput');
        const res = shouldName
            ? Model.addDefinition(nameInput ? nameInput.value : '', this.etchTokens)
            : Model.addLexiconProposition(this.etchTokens);
        if (!res.ok) {
            View.updateEtchPreview();
            return;
        }
        Model.recordSpellUse('etch');
        this.closeEtchModal();
        View.refreshLevelNamesLegend();
        const legend = document.getElementById('floorNamesLegend');
        if (legend) {
            View.spawnBrewBubbles(legend);
        }
        this.syncPotionNamesLegendState();
    },

    recordTargetGoal(targetGoalExpr, subgoalIdx = null) {
        if (Model.isSpellDisabled('record')) return;
        const stack = Model.state.proofStack;
        const topFrame = stack[stack.length - 1];
        if (!topFrame || topFrame.kind === 'disjunction-elim' || topFrame.recordLemma) return;
        if (!targetGoalExpr) return;

        const floorItems = Model.snapshotActiveItems(null);
        topFrame.recordLemma = true;
        topFrame.recordedMinted = false;
        topFrame.bezelLocked = true;
        topFrame.recordedPremises = floorItems.map(it => it.expr);
        topFrame.recordedGoal = targetGoalExpr;
        topFrame.recordedGoalIdx = subgoalIdx;

        Model.recordSpellUse('record');

        const container = document.getElementById('gameContainer');
        View.renderBezelAssumptions(container, topFrame.outerItems || [], stack.length, topFrame.goal);
        View.spawnBrewBubbles(container);
        View.updateSpellAvailability();
    },

    handleDisjunctionClick(ev, leftExpr, rightExpr, parentId) {
        if (Model.state.armedSpell === 'clarify') {
            this.handlePropClick(ev);
            return;
        }
        if (Model.state.armedSpell !== 'split' || Model.isSpellDisabled('split')) return;
        const disjEl = ev.currentTarget;
        const desktop = disjEl?.closest('.desktop-space');
        if (!desktop) return;

        const stack = Model.state.proofStack;
        const topFrame = stack[stack.length - 1];
        if (topFrame && topFrame.kind === 'disjunction-elim') return;

        ev.stopPropagation();

        // In a disjunction goal layer (two doors), player must commit to one door before splitting
        if (topFrame && topFrame.kind === 'disjunction') {
            this.pendingDisjunctionSplit = { leftExpr, rightExpr, desktop, mode: 'split' };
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

        this.executeDisjunctionSplit(leftExpr, rightExpr, desktop, Model.state.currentGoal, 'split');
    },

    completePendingDisjunctionSplit(chosenGoal) {
        const pending = this.pendingDisjunctionSplit;
        if (!pending) return;
        this.pendingDisjunctionSplit = null;
        this.etchTokens = [];
        this.etchPicking = false;
        View.dismissEtchModal();

        document.querySelectorAll('#exitDoorsContainer .door-column').forEach(col => {
            col.onclick = null;
            col.classList.remove('split-door-choice');
        });

        this.executeDisjunctionSplit(pending.leftExpr, pending.rightExpr, pending.desktop, chosenGoal, pending.mode || 'split');
    },

    executeDisjunctionSplit(leftExpr, rightExpr, desktop, targetGoal, mode = 'split') {
        View.clearHint();
        const stack = Model.state.proofStack;
        const topFrame = stack[stack.length - 1];
        const container = document.getElementById('gameContainer');

        const isCleave = mode === 'cleave';
        const disjAst = isCleave ? null : { kind: 'disjunction', left: Model.parseExpr(leftExpr), right: Model.parseExpr(rightExpr) };
        const sourceBranchIdx = desktop?.dataset?.branch !== undefined ? Number(desktop.dataset.branch) : null;
        const savedItems = Model.snapshotActiveItems(sourceBranchIdx);
        if (topFrame && topFrame.kind === 'disjunction-elim') {
            topFrame.savedBranchItems = {
                0: Model.snapshotActiveItems(0),
                1: Model.snapshotActiveItems(1)
            };
        }
        const localItems = isCleave
            ? Model.cloneItems(savedItems)
            : Model.cloneItems(savedItems).filter(it => !Model.exprEquals(it.expr, disjAst));
        const inheritedOuter = topFrame ? Model.cloneItems(topFrame.outerItems || []) : [];
        const combinedOuterItems = [...inheritedOuter];
        localItems.forEach(item => {
            if (!combinedOuterItems.some(existing => Model.exprEquals(existing.expr, item.expr))) {
                combinedOuterItems.push(item);
            }
        });

        Model.state.currentGoal = Model.canonicalize(targetGoal);

        const frame = {
            kind: 'disjunction-elim',
            entrySpell: isCleave ? 'cleave' : 'split',
            savedSpellUses: { ...(Model.state.spellUses || {}) },
            savedCauldronUses: Model.state.cauldronUses || 0,
            goal: Model.state.currentGoal,
            parentGoal: topFrame ? topFrame.goal : Model.state.currentGoal,
            cases: [leftExpr, rightExpr],
            solvedBranches: new Set(),
            importedBranches: [new Set(), new Set()],
            savedItems,
            bezelLocked: Boolean(topFrame?.bezelLocked || stack.some(f => f.bezelLocked || (f.recordLemma && !f.recordedMinted))),
            outerItems: combinedOuterItems
        };

        stack.push(frame);
        Model.state.branchItems = { 0: [], 1: [] };
        Model.recordSpellUse(isCleave ? 'cleave' : 'split');
        container.classList.add('incept-diving');

        setTimeout(() => {
            container.classList.remove('incept-diving');
            container.classList.add('subgoal-layer');

            this.activeBranchIdx = 0;
            View.renderDualInsetWorlds(container, frame);
            View.renderBezelAssumptions(container, combinedOuterItems, stack.length, frame.goal);

            frame.cases.forEach((hyp, idx) => {
                const branchDesktop = document.getElementById(`assumptionsColumn-${idx}`);
                if (branchDesktop) this.spawnExpression(hyp, { desktop: branchDesktop, branchIdx: idx });
            });

            View.updateDualInsetDoors(frame.solvedBranches);
            View.updateSpellAvailability();
            this.checkGoalSatisfied();
            if (!Model.state.unlockedCodex.has('subgoal_layers')) {
                this.unlockCodexEntries([{ id: 'subgoal_layers' }]);
            }
        }, 340);
    },

    handleConjunctionSideClick(ev, sideExpr, parentId) {
        if (Model.state.armedSpell !== 'focus' || Model.isSpellDisabled('focus')) return;
        const subBox = ev.currentTarget;
        const targetDesktop = subBox?.closest('.desktop-space');
        if (!targetDesktop) return;

        ev.stopPropagation();
        View.clearHint();

        subBox.classList.add('unlocked-result', 'pop-anim');
        setTimeout(() => subBox.classList.remove('unlocked-result', 'pop-anim'), 600);

        Model.recordSpellUse('focus');
        const spawned = this.spawnExpression(sideExpr, targetDesktop);
        if (spawned) View.spawnBrewBubbles(spawned);
        View.updateSpellAvailability();
    },

    clarifyGoal(path = '') {
        const defId = Model.state.selectedClarifyDef;
        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        const baseGoal = topFrame
            ? (topFrame.goalAst || (topFrame.kind === 'implication' ? topFrame.consequent : topFrame.goal))
            : (Model.state.currentGoalAst || Model.state.currentGoal);

        const clarifiedAst = Model.clarifyAstAtPath(baseGoal, defId, path);
        if (!clarifiedAst) return;
        const clarifiedStr = Model.formatExpr(clarifiedAst);

        View.clearHint();
        Model.recordSpellUse('clarify');
        Model.state.currentGoal = clarifiedStr;
        Model.state.currentGoalAst = clarifiedAst;

        if (topFrame) {
            topFrame.goalAst = clarifiedAst;
            if (topFrame.kind === 'implication') {
                topFrame.consequent = clarifiedStr;
                topFrame.goals = [clarifiedStr];
            } else if (topFrame.kind === 'claim') {
                topFrame.goal = clarifiedStr;
                topFrame.goals = [clarifiedStr];
            } else if (topFrame.kind === 'disjunction-elim') {
                topFrame.goal = clarifiedStr;
            }
        }

        View.updateGoalDisplay(clarifiedAst);
        View.refreshLevelNamesLegend();
        View.updateSpellAvailability();
        this.checkGoalSatisfied();
    },

    toggleGoalSubClarify(ev, path = '') {
        if (ev) ev.stopPropagation();
        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        const activeAst = topFrame
            ? (topFrame.goalAst || Model.parseExpr(topFrame.kind === 'implication' ? topFrame.consequent : topFrame.goal))
            : (Model.state.currentGoalAst || Model.parseExpr(Model.state.currentGoal));
        const nextAst = Model.toggleNodeClarifyView(activeAst, path);
        if (topFrame) {
            topFrame.goalAst = nextAst;
        } else {
            Model.state.currentGoalAst = nextAst;
        }
        View.updateGoalDisplay(nextAst);
        View.updateSpellAvailability();
        this.checkGoalSatisfied();
    },

    toggleSubgoalSubClarify(ev, idx, path = '') {
        if (ev) ev.stopPropagation();
        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        const baseAst = topFrame?.goalAsts?.[idx] || topFrame?.goals?.[idx];
        if (!baseAst) return;

        topFrame.goalAsts = topFrame.goalAsts || [];
        topFrame.goalAsts[idx] = Model.toggleNodeClarifyView(baseAst, path);
        if (topFrame.kind === 'conjunction') {
            View.updateGoalDisplay(topFrame.goal, topFrame.solvedGoals);
        } else if (topFrame.kind === 'disjunction') {
            View.renderDisjunctionDoors(topFrame.goals, topFrame.solvedGoals);
        }
        View.updateSpellAvailability();
        this.checkGoalSatisfied();
    },

    toggleItemSubClarify(ev, itemId, path = '') {
        if (ev) ev.stopPropagation();
        const item = Model.findItemById(itemId);
        if (!item) return;

        item.expr = Model.toggleNodeClarifyView(item.expr, path);
        item.kind = Model.exprDisplayKind(item.expr);
        const el = document.getElementById(item.id);
        if (!el) return;

        const desktop = el.closest('.desktop-space');
        item.x = el.offsetLeft;
        item.y = el.offsetTop;
        el.outerHTML = View.createDesktopItemHTML(item);
        const updatedEl = document.getElementById(item.id);
        if (updatedEl && desktop) {
            View.placeItemWithoutOverlap(desktop, updatedEl, item, 4);
        }
        View.updateSpellAvailability();
        this.checkGoalSatisfied();
    },

    castContradiction(falseEl = null) {
        if (!Model.hasAtom('False')) return;

        View.clearHint();
        Model.recordSpellUse('contradiction');
        if (falseEl) View.spawnBrewBubbles(falseEl);
        this.shatterDoor();
    },

    mintRecordedPotion(premiseExprs, goalExpr) {
        const recordedDef = Model.createRecordedPotion(premiseExprs, goalExpr);
        recordedDef.dungeon = Model.state.currentDungeon;
        const recordedId = `recorded_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
        DATA.POTIONS[recordedId] = recordedDef;
        View.presentPotionRewardsSequentially([recordedId]);
    },

    tryMintFrameRecordedPotion(frame) {
        if (!frame || !frame.recordLemma || frame.recordedMinted) return;
        frame.recordedMinted = true;
        frame.recordLemma = false;
        frame.bezelLocked = false;
        this.mintRecordedPotion(frame.recordedPremises || [], frame.recordedGoal || frame.goal);
        const container = document.getElementById('gameContainer');
        if (container && Model.state.proofStack[Model.state.proofStack.length - 1] === frame) {
            View.renderBezelAssumptions(container, frame.outerItems || [], Model.state.proofStack.length, frame.goal);
        }
    }
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => Controller.init());
} else {
    Controller.init();
}