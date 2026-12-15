/**
 * Dungeon 1.5: First-Order Logic — Controller Extensions
 * Handles:
 *  - Crafting reflexive equalities (t = t) via Craft or dragging a Term chip onto t = t
 *  - Crafting universal goals (∀ x, φ(x)) by diving into a subgoal layer with x : Term in LOCAL
 *  - Specializing ∀ x, φ(x) blocks on the workspace by dropping an octagonal Term chip onto them
 *  - Guarding bezel imports against term variable capture via α-renaming prompts
 */
const Controller1_5 = {
    draggedTerm: null,

    init() {
        if (this._initialized) return;
        this._initialized = true;
        Model1_5.init();
        View1_5.init();
        this.installControllerHooks();
    },

    DUNGEON_1_SPELLS: ['incept', 'focus', 'contradiction', 'clarify', 'split', 'record'],

    prepareDungeon1_5Level(levelId) {
        Model.state.hasShownLevel1Intro = true;
        Model.state.grimoireCollected = true;
        Model.state.guideCollected = true;
        Model.state.spellsCollected = true;

        document.getElementById('grimoireSidebar')?.classList.remove('locked');
        document.getElementById('grimoireBox')?.classList.remove('locked');
        document.getElementById('grimoireEmpty')?.classList.add('hidden');
        document.getElementById('spellsBar')?.classList.remove('locked');

        // Carry over all Dungeon 1 spells (addSpellToBar is idempotent)
        const inheritedSpells = DATA.DUNGEONS?.[1.5]?.spells || this.DUNGEON_1_SPELLS;
        inheritedSpells.forEach(spellId => {
            if (DATA.SPELLS?.[spellId]) {
                Controller.addSpellToBar(spellId);
            }
        });
    },

    dragTermChip(ev, termName) {
        ev.stopPropagation();
        this.draggedTerm = termName;
        Controller.draggedDesktopEl = null;
        if (ev.dataTransfer) {
            ev.dataTransfer.effectAllowed = 'copy';
            ev.dataTransfer.setData('type', 'fo-term');
            ev.dataTransfer.setData('text/plain', termName);
        }
    },

    endTermDrag() {
        this.draggedTerm = null;
        document.querySelectorAll('.fo-term-drop-hover').forEach(el => el.classList.remove('fo-term-drop-hover'));
    },

    allowTermDrop(ev) {
        const dtType = ev.dataTransfer?.types?.includes?.('type') ? true : Boolean(this.draggedTerm);
        if (!dtType) return;
        ev.preventDefault();
        ev.stopPropagation();
        ev.currentTarget.classList.add('fo-term-drop-hover');
    },

    leaveTermDrop(ev) {
        ev.currentTarget.classList.remove('fo-term-drop-hover');
    },

    dropTermOnForall(ev, itemId) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.currentTarget.classList.remove('fo-term-drop-hover');

        const termName = ev.dataTransfer?.getData('text/plain') || this.draggedTerm;
        this.draggedTerm = null;
        if (!termName) return;

        const item = Model.findItemById(itemId);
        if (!item) return;
        const ast = Model.parseExpr(item.expr);
        if (!ast || ast.kind !== 'forall') return;

        const specializedAst = Model1_5.substituteTerm(ast.body, ast.param, { kind: 'term_var', name: termName });
        const targetDesktop = document.getElementById(itemId)?.closest('.desktop-space') || Controller.getActiveDesktop();
        const created = Controller.spawnExpression(specializedAst, {
            desktop: targetDesktop,
            derived: true
        });
        if (created) {
            View.spawnBrewBubbles(created);
            View.clearHint();
        }
        View.updateSpellAvailability();
        Controller.checkGoalSatisfied();
    },

    dropTermOnGoal(ev) {
        const dragType = ev.dataTransfer?.getData('type');
        const termName = (dragType === 'fo-term' ? ev.dataTransfer?.getData('text/plain') : null) || this.draggedTerm;
        if (!termName) return;

        ev.preventDefault();
        ev.stopPropagation();
        this.draggedTerm = null;

        const goalAst = Model.parseExpr(Model.state.currentGoalAst || Model.state.currentGoal);
        if (goalAst && goalAst.kind === 'equality' &&
            Model1_5.termEquals(goalAst.left, goalAst.right) &&
            Model1_5.termEquals(goalAst.left, termName)) {
            const created = Controller.spawnExpression(goalAst, { derived: true });
            if (created) {
                View.spawnBrewBubbles(created);
                View.setHintById('d1_5_eq_refl_spawned', { solved: true, params: { term: termName } });
            }
            View.updateSpellAvailability();
            Controller.checkGoalSatisfied();
        }
    },

    craftReflexiveEquality(branchIdx = null, overrideGoal = null, opts = {}) {
        const recordLemma = Boolean(opts && opts.recordLemma);
        const targetGoal = overrideGoal || Model.state.currentGoal;
        const ast = Model.parseExpr(targetGoal);
        if (!ast || ast.kind !== 'equality' || !Model1_5.isReflexiveEquality(ast)) {
            return false;
        }

        const stack = Model.state.proofStack;
        const parentFrame = stack[stack.length - 1];
        const fromSplitBranch = parentFrame && parentFrame.kind === 'disjunction-elim';
        const activeBranch = fromSplitBranch ? (branchIdx ?? Controller.activeBranchIdx ?? 0) : null;
        const stagePremises = Model.snapshotActiveItems(activeBranch).map(it => it.expr);

        Model.recordSpellUse(recordLemma ? 'record' : 'incept');
        const targetDesk = branchIdx !== null
            ? document.getElementById(`assumptionsColumn-${branchIdx}`)
            : null;
        const created = Controller.spawnExpression(ast, targetDesk ? { desktop: targetDesk, derived: true } : { derived: true });
        if (created) {
            View.spawnBrewBubbles(created);
            View.setHintById('d1_5_eq_refl_spawned', {
                solved: true,
                params: { term: Model1_5.formatTerm(ast.left) }
            });
        }
        if (recordLemma && typeof Controller.mintRecordedPotion === 'function') {
            Controller.mintRecordedPotion(stagePremises, Model.formatExpr(ast));
        }
        View.updateSpellAvailability();
        Controller.checkGoalSatisfied();
        return true;
    },

    inceptForallGoal(branchIdx = null, overrideGoal = null, subgoalIdx = null, opts = {}) {
        const recordLemma = Boolean(opts && opts.recordLemma);
        const container = document.getElementById('gameContainer');
        const stack = Model.state.proofStack;
        const parentFrame = stack[stack.length - 1];
        const targetGoal = overrideGoal || Model.state.currentGoal;

        const rawSourceAst = overrideGoal
            ? (subgoalIdx !== null && parentFrame?.goalAsts?.[subgoalIdx]
                ? parentFrame.goalAsts[subgoalIdx]
                : Model.parseExpr(overrideGoal))
            : (parentFrame?.goalAst || Model.state.currentGoalAst || Model.parseExpr(targetGoal));
        const sourceAst = Model.buildDisplayedAst(rawSourceAst);
        if (!sourceAst || sourceAst.kind !== 'forall') return false;

        const targetGoalStr = Model.formatExpr(sourceAst);
        // Ensure fresh variable name if param collides with an existing local/bound term
        const inScope = new Set(Model1_5.getAvailableTermNames());
        const paramName = inScope.has(sourceAst.param)
            ? Model1_5.getFreshTermName(sourceAst.param, inScope)
            : sourceAst.param;
        const bodyAst = paramName === sourceAst.param
            ? Model.cloneAst(sourceAst.body)
            : Model1_5.substituteTerm(sourceAst.body, sourceAst.param, { kind: 'term_var', name: paramName });
        const bodyStr = Model.formatExpr(bodyAst);

        const fromSplitBranch = parentFrame && parentFrame.kind === 'disjunction-elim';
        const activeBranch = fromSplitBranch ? (branchIdx ?? Controller.activeBranchIdx ?? 0) : null;
        const desktop = fromSplitBranch
            ? document.getElementById(`assumptionsColumn-${activeBranch}`)
            : document.getElementById('assumptionsColumn');
        if (!desktop) return false;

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

        const frame = {
            kind: 'forall',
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
            recordedGoal: targetGoalStr,
            goal: targetGoalStr,
            parentGoal: parentFrame
                ? (parentFrame.kind === 'implication' ? parentFrame.consequent : parentFrame.goal)
                : Model.state.currentGoal,
            parentGoalAst: Model.cloneAst(rawSourceAst),
            param: paramName,
            paramType: 'Term',
            bodyAst,
            goalAst: Model.cloneAst(bodyAst),
            goals: [bodyStr],
            solvedGoals: new Set()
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
            singleDesktop.innerHTML = '';

            const layerHints = [
                { id: 'd1_5_forall_inner', params: { param: paramName } }
            ];
            if (combinedOuterItems.length > 0) {
                layerHints.push({ id: 'layer_drag_outer' });
            }
            View.setHints(layerHints);

            View.renderBezelAssumptions(container, combinedOuterItems, stack.length, frame.goal);

            Model.state.currentGoal = bodyStr;
            Model.state.currentGoalAst = Model.cloneAst(bodyAst);
            View.updateGoalDisplay(bodyAst);
            View.updateDoorLocks();
            View.refreshLevelNamesLegend();
            View.updateSpellAvailability();
            Controller.checkGoalSatisfied();
        }, 340);

        return true;
    },

    exitForallLayer(cancelled = false) {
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
        const desktop = document.getElementById('assumptionsColumn');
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

            if (parentFrame?.kind === 'disjunction') {
                View.renderDisjunctionDoors(parentFrame.goals, parentFrame.solvedGoals);
            } else if (parentFrame?.kind === 'conjunction') {
                View.updateDoorLocks(parentFrame.goals, parentFrame.solvedGoals);
                View.updateGoalDisplay(parentFrame.goal, parentFrame.solvedGoals);
            } else if (parentFrame?.kind !== 'disjunction-elim') {
                View.updateGoalDisplay(Model.state.currentGoalAst || Model.state.currentGoal);
                View.updateDoorLocks();
            }

            View.refreshLevelNamesLegend();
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
                    const crystallized = Controller.spawnExpression(frame.parentGoalAst || frame.goal, targetDesktop);
                    if (crystallized) {
                        View.spawnBrewBubbles(crystallized);
                    }
                    if (frame.recordLemma && !frame.recordedMinted && typeof Controller.tryMintFrameRecordedPotion === 'function') {
                        Controller.tryMintFrameRecordedPotion(frame);
                    }
                }
                View.updateSpellAvailability();
                Controller.checkGoalSatisfied();
            }, 820);
        }, 420);
    },

    installControllerHooks() {
        if (Controller._dungeon1_5HooksInstalled) return;
        Controller._dungeon1_5HooksInstalled = true;

        Controller.registerLevelLoadHook({
            beforeLoad: (levelId) => {
                if (Model1_5.isActive()) {
                    this.prepareDungeon1_5Level(levelId);
                }
            },
            afterLoad: () => {
                if (Model1_5.isActive()) {
                    View1_5.dismissBezelRenameModal();
                    View.refreshLevelNamesLegend?.();
                    View.updateSpellAvailability?.();
                }
            }
        });

        Controller.registerCraftHandler('equality', {
            incept: (branchIdx, overrideGoal, _subgoalIdx, opts) =>
                Model1_5.isActive() && this.craftReflexiveEquality(branchIdx, overrideGoal, opts)
        });

        Controller.registerCraftHandler('forall', {
            incept: (branchIdx, overrideGoal, subgoalIdx, opts) =>
                Model1_5.isActive() && this.inceptForallGoal(branchIdx, overrideGoal, subgoalIdx, opts),
            exit: (cancelled) => this.exitForallLayer(cancelled),
            isSatisfied: (topFrame) => {
                const targetAst = topFrame.goalAst || Model.state.currentGoalAst || Model.state.currentGoal;
                const satisfied =
                    Controller.hasDisplayedExpression(Model.state.currentGoal) ||
                    Model.hasExpression(targetAst) ||
                    Model.hasExpression(Model.state.currentGoal);
                if (satisfied) {
                    topFrame.solvedGoals?.add(Model.formatExpr(targetAst));
                    setTimeout(() => Controller.unlockDoor(), 500);
                    return true;
                }
                return false;
            }
        });

        // Guard outer bezel imports against first-order term variable capture
        Controller.registerBezelImportGuard(({ item, idx, currentFrame, desktop, rawBezelX, rawBezelY, container }) => {
            if (!Model1_5.isActive()) return false;
            const conflictParam = Model1_5.findBezelCaptureConflict(item.expr);
            if (!conflictParam) return false;

            const affectedExprs = (currentFrame.outerItems || [])
                .filter(it => Model1_5.collectFreeTermVars(it.expr).has(conflictParam))
                .map(it => Model.formatExpr(it.expr));

            const forbidden = new Set([
                ...Model1_5.getAvailableTermNames(),
                ...(currentFrame.outerItems || []).flatMap(it => [...Model1_5.collectFreeTermVars(it.expr)])
            ]);
            const suggestedName = Model1_5.getFreshTermName(conflictParam, forbidden);

            View1_5.showBezelRenameModal({
                param: conflictParam,
                suggestedName,
                affectedExprs,
                onConfirm: (chosenName) => {
                    if (!Model1_5.isTermName(chosenName)) {
                        return { ok: false, error: 'Enter a valid lowercase term variable (e.g., x₀, y, a).' };
                    }
                    if (Model1_5.getActiveForallParams().includes(chosenName)) {
                        return { ok: false, error: `'${chosenName}' is already bound by an active ∀ layer.` };
                    }
                    if (forbidden.has(chosenName)) {
                        return { ok: false, error: `'${chosenName}' is already in scope.` };
                    }

                    Model1_5.renameOuterBezelVar(conflictParam, chosenName);
                    if (container) {
                        View.renderBezelAssumptions(
                            container,
                            currentFrame.outerItems,
                            Model.state.proofStack.length,
                            currentFrame.goal
                        );
                    }
                    View.refreshLevelNamesLegend();

                    const updatedItem = currentFrame.outerItems[idx];
                    if (updatedItem && desktop) {
                        const { x: dropX, y: dropY } = View.findNonOverlappingPosition(
                            desktop, rawBezelX, rawBezelY, 130, 56
                        );
                        const branchIdx = desktop?.dataset?.branch !== undefined ? Number(desktop.dataset.branch) : null;
                        const importedEl = Controller.spawnExpression(updatedItem.expr, {
                            desktop,
                            branchIdx,
                            inert: Boolean(updatedItem.inert),
                            generic: Boolean(updatedItem.generic),
                            derived: false,
                            x: dropX,
                            y: dropY,
                            allowDuplicate: true
                        });
                        if (importedEl) {
                            View.spawnBrewBubbles(importedEl);
                            View.clearHint();
                            const bezelEl = container?.querySelector(`.bezel-assumption[data-bezel-idx="${idx}"]`);
                            if (bezelEl) bezelEl.classList.add('imported');
                            View.updateSpellAvailability();
                        }
                    }
                    return { ok: true };
                }
            });
            return true;
        });
    }
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => Controller1_5.init());
} else {
    Controller1_5.init();
}