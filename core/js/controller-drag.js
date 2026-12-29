/**
 * Core Controller (Drag) — Drag-and-Drop Handlers & Desktop Membrane
 */
Object.assign(Controller, {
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
        const legendRow = ev.currentTarget?.closest?.('.floor-lexicon-row, #floorNamesLegend')
            || document.getElementById('floorNamesLegend');
        if (!legendRow?.classList.contains('names-active')) {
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
        const currentFrame = stack[stack.length - 1];
        const item = currentFrame?.outerItems?.[idx];
        if (!item || item.bezelLocked || currentFrame?.kind === 'disjunction-elim') {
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
            this.importOuterBezelItem(idx, { ev, desktop, deskRect, container });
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

    importOuterBezelItem(idx, opts = {}) {
        const stack = Model.state.proofStack;
        if (!Array.isArray(stack) || stack.length === 0) return null;
        const currentFrame = stack[stack.length - 1];
        if (currentFrame?.kind === 'disjunction-elim') return null;
        const item = currentFrame?.outerItems?.[idx];
        if (!item || item.bezelLocked || item.imported) return null;

        const container = opts.container || document.getElementById('gameContainer');
        const desktop = opts.desktop || this.getActiveDesktop();
        if (!desktop) return null;
        const deskRect = opts.deskRect || desktop.getBoundingClientRect();

            const matchesGoalExpr = (itemExpr, goalExpr, goalAst = null) => {
                const rawItemAst = Model.parseExpr(itemExpr);
                const dispItemAst = Model.buildDisplayedAst(rawItemAst);
                const candidates = [goalAst, goalExpr]
                    .filter(Boolean)
                    .flatMap(g => {
                        const parsed = typeof g === 'string' ? Model.parseExpr(g) : g;
                        return [parsed, Model.buildDisplayedAst(parsed)];
                    });
                return candidates.some(cand =>
                    Model.exprEquals(rawItemAst, cand) || Model.exprEquals(dispItemAst, cand)
                );
            };

            const origSpawnExpression = this.spawnExpression.bind(this);
            this.spawnExpression = (expr, desktopArg, optsArg) => {
                const prevSolvedGoals = new Set(currentFrame.solvedGoals || []);
                const prevSuppress = this._suppressConjunctionSubgoalLog;
                this._suppressConjunctionSubgoalLog = true;
                let spawned;
                try {
                    spawned = origSpawnExpression(expr, desktopArg, optsArg);
                } finally {
                    this._suppressConjunctionSubgoalLog = prevSuppress;
                }
                if (spawned) {
                    if (item.derived) {
                        spawned.classList.add('derived');
                        const spawnedModelItem = Model.findItemById?.(spawned.dataset?.itemId || spawned.id);
                        if (spawnedModelItem) spawnedModelItem.derived = true;
                    }
                    const targetDesk = (desktopArg && desktopArg.nodeType === 1)
                        ? desktopArg
                        : (desktopArg?.desktop || desktop);
                    const dropBranch = targetDesk?.dataset?.branch !== undefined
                        ? Number(targetDesk.dataset.branch)
                        : null;
                    const prefix = item.derived ? 'As previously shown, ' : 'By assumption, ';

                    if (currentFrame.kind === 'conjunction' && Array.isArray(currentFrame.goals)) {
                        currentFrame.goals.forEach((g, subgoalIdx) => {
                            if (prevSolvedGoals.has(g)) return;
                            if (!matchesGoalExpr(item.expr, g, currentFrame.goalAsts?.[subgoalIdx])) return;

                            this.appendProofLogStep([
                                { text: prefix },
                                { expr: g },
                                { text: this.holdsSuffix(g, ', as desired.') }
                            ], { branchIdx: dropBranch });
                        });
                    } else if (currentFrame.kind === 'disjunction' && Array.isArray(currentFrame.goals)) {
                        let matchedGoal = null;
                        if (currentFrame.goal && matchesGoalExpr(item.expr, currentFrame.goal, currentFrame.goalAst)) {
                            matchedGoal = currentFrame.goal;
                        } else {
                            const idxMatch = currentFrame.goals.findIndex(
                                (g, idx) => !prevSolvedGoals.has(g) && matchesGoalExpr(item.expr, g, currentFrame.goalAsts?.[idx])
                            );
                            if (idxMatch >= 0) matchedGoal = currentFrame.goals[idxMatch];
                        }
                        if (matchedGoal !== null) {
                            this.appendProofLogStep([
                                { text: prefix },
                                { expr: matchedGoal },
                                { text: this.holdsSuffix(matchedGoal, ', as desired.') }
                            ], { branchIdx: dropBranch });
                        }
                    } else {
                        let unlockedSingleSubgoal = null;
                        if (currentFrame.kind === 'implication' && currentFrame.consequent) {
                            if (matchesGoalExpr(item.expr, currentFrame.consequent, currentFrame.goalAst)) {
                                unlockedSingleSubgoal = currentFrame.consequent;
                            }
                        } else if (
                            (currentFrame.kind === 'claim' ||
                             currentFrame.kind === 'disjunction-branch' ||
                             currentFrame.kind === 'disjunction-elim') &&
                            currentFrame.goal
                        ) {
                            if (matchesGoalExpr(item.expr, currentFrame.goal, currentFrame.goalAst)) {
                                unlockedSingleSubgoal = currentFrame.goal;
                            }
                        }
                        if (unlockedSingleSubgoal !== null) {
                            this.appendProofLogStep([
                                { text: prefix },
                                { expr: unlockedSingleSubgoal },
                                { text: this.holdsSuffix(unlockedSingleSubgoal, ', as desired.') }
                            ], { branchIdx: dropBranch });
                        }
                    }
                }
                return spawned;
            };

            try {
                const openSpot = !opts.ev ? this.findOpenDesktopSpot(130, 56, desktop) : null;
                const rawBezelX = opts.ev ? (opts.ev.clientX - deskRect.left - 45) : openSpot.left;
                const rawBezelY = opts.ev ? (opts.ev.clientY - deskRect.top - 24) : openSpot.top;

                for (const guard of (this.bezelImportGuards || [])) {
                    if (guard({ ev: opts.ev || null, item, idx, currentFrame, desktop, deskRect, rawBezelX, rawBezelY, container })) {
                        return null;
                    }
                }

                const { x: dropX, y: dropY } = opts.ev
                    ? View.findNonOverlappingPosition(desktop, rawBezelX, rawBezelY, 130, 56)
                    : { x: rawBezelX, y: rawBezelY };

                const branchIdx = desktop?.dataset?.branch !== undefined ? Number(desktop.dataset.branch) : null;
                const importedEl = this.spawnExpression(item.expr, {
                    desktop,
                    branchIdx,
                    inert: Boolean(item.inert),
                    generic: Boolean(item.generic),
                    derived: Boolean(item.derived),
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
                            item.imported = true;
                            const bezelEl = container?.querySelector(`.bezel-assumption[data-bezel-idx="${idx}"]`);
                            if (bezelEl) bezelEl.remove();
                        }
                    } else {
                        item.imported = true;
                        const bezelEl = container?.querySelector(`.bezel-assumption[data-bezel-idx="${idx}"]`);
                        if (bezelEl) bezelEl.remove();
                    }
                    View.updateSpellAvailability();
                }
                return importedEl;
            } finally {
                this.spawnExpression = origSpawnExpression;
            }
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
            const spawnedMp = this.spawnProposition(yieldVal, { desktop: targetDesktop });
            if (spawnedMp) {
                const mpBranch = targetDesktop?.dataset?.branch !== undefined ? Number(targetDesktop.dataset.branch) : null;
                this.appendProofLogStep([
                    { text: 'Since ' },
                    { expr: expectedVal },
                    { text: this.holdsSuffix(expectedVal, ', and ') },
                    { expr: expectedVal },
                    { text: ' implies ' },
                    { expr: yieldVal },
                    { text: ', ' },
                    { expr: yieldVal },
                    { text: this.holdsSuffix(yieldVal, '.') }
                ], { branchIdx: mpBranch });
            }

            setTimeout(() => {
                slot.classList.remove('satisfied', 'pop-anim');
                if (outSlot) outSlot.classList.remove('unlocked-result', 'pop-anim');
            }, 600);
        }
    }
});
