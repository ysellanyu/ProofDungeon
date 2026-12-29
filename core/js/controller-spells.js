/**
 * Core Controller (Spells) — Spell Casting, Incept Layers, Clarify & Etch
 */
Object.assign(Controller, {
    craftHandlers: {},

    registerCraftHandler(kind, handler) {
        this.craftHandlers[kind] = { ...(this.craftHandlers[kind] || {}), ...handler };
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
            if (Model.state.armedSpell === 'etch') {
                this.disarmSpell();
                this.setSpellDrawerOpen(false);
                return;
            }
            if (Model.state.armedSpell) this.disarmSpell();
            Model.state.armedSpell = 'etch';
            this.etchPicking = true;
            this.etchStageOpen = false;
            this.pendingEtchPick = null;
            View.dismissEtchPickModal?.();
            this.setSpellDrawerOpen(false);
            View.refreshEtchPickTargets();
            View.updateSpellAvailability();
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
        if (spellId === 'substitute') {
            View.refreshSubstituteTargets();
        } else {
            View.updateSpellAvailability();
        }
        this.setSpellDrawerOpen(false);
    },

    disarmSpell() {
        const wasEtch = this.etchPicking || this.etchStageOpen || Model.state.armedSpell === 'etch';
        Model.state.armedSpell = null;
        Model.state.reformulateTarget = null;
        Model.state.selectedClarifyDef = null;
        this.pendingDisjunctionSplit = null;
        document.querySelectorAll('#exitDoorsContainer .door-column').forEach(col => {
            col.onclick = null;
            col.classList.remove('split-door-choice');
        });
        Model.state.substituteState = null;
        View.dismissSubstituteUI?.();
        this.etchPicking = false;
        this.etchStageOpen = false;
        this.pendingEtchPick = null;
        View.dismissEtchStage?.();
        if (wasEtch) View.refreshEtchPickTargets();
        View.updateSpellAvailability();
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

    handlePropClick(ev) {
        const propEl = ev.currentTarget;
        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        if (topFrame && topFrame.kind === 'disjunction-elim') {
            const branchEl = propEl?.closest?.('[data-branch]');
            const branchIdx = branchEl?.dataset?.branch !== undefined ? Number(branchEl.dataset.branch) : null;
            if (branchIdx !== null) this.handleSplitBranchAssumptionClick(ev, branchIdx);
            return;
        }
        const item = Model.findItemById(propEl?.dataset?.itemId);
        const exprTarget = item ? item.expr : (propEl?.dataset?.value || '');

        if (Model.state.armedSpell === 'substitute') {
            ev.stopPropagation();
            this.handleSubstitutePropClick(item.id, ev);
            return;
        }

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
            const beforeClarifyExpr = Model.formatExpr(Model.parseExpr(exprTarget));
            ev.stopPropagation();
            View.clearHint();
            Model.recordSpellUse('clarify');
            const clarifyBranch = propEl?.closest?.('[data-branch]')?.dataset?.branch !== undefined
                ? Number(propEl.closest('[data-branch]').dataset.branch)
                : null;
            this.appendProofLogStep([
                { text: 'By definition, ' },
                { expr: beforeClarifyExpr },
                { text: ' is equivalent to ' },
                { expr: clarifiedAst },
                { text: '.' }
            ], { branchIdx: clarifyBranch });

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

    handleGoalClick(branchIdx = null) {

        const armed = Model.state.armedSpell;
        if (!armed || Model.isSpellDisabled(armed)) return;
        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        if (topFrame && (topFrame.kind === 'conjunction' || topFrame.kind === 'disjunction')) return;

        if (armed === 'substitute' && Model.state.substituteState) {
            const ev = typeof window !== 'undefined' ? window.event : null;
            const subEl = ev?.target?.closest?.('.sub-pickable, .sub-scope') || null;
            const path = subEl ? (subEl.dataset.subPath || '') : '';
            this.applySubstituteToTarget({ kind: 'goal', subgoalIdx: null, path });
            return;
        }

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

        if (armed === 'substitute' && Model.state.substituteState) {
            const subEl = ev?.target?.closest?.('.sub-pickable, .sub-scope') || null;
            const path = subEl ? (subEl.dataset.subPath || '') : '';
            this.applySubstituteToTarget({ kind: 'goal', subgoalIdx, path });
            return;
        }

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
            this.appendProofLogStep([
                { text: 'By definition, ' },
                { expr: baseSub },
                { text: ' is equivalent to ' },
                { expr: clarifiedAst },
                { text: '.' }
            ]);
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

        if (armed === 'substitute' && Model.state.substituteState) {
            const subEl = ev?.target?.closest?.('.sub-pickable, .sub-scope') || null;
            const path = subEl ? (subEl.dataset.subPath || '') : '';
            this.applySubstituteToTarget({ kind: 'goal', subgoalIdx: goalIdx, path });
            return;
        }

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
            this.appendProofLogStep([
                { text: 'By definition, ' },
                { expr: baseSub },
                { text: ' is equivalent to ' },
                { expr: clarifiedAst },
                { text: '.' }
            ]);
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

    handleDisjunctionClick(ev, leftExpr, rightExpr, parentId) {
        if (Model.state.armedSpell === 'clarify' || Model.state.armedSpell === 'substitute') {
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

    handleConjunctionSideClick(ev, sideExpr, parentId) {
        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        if (topFrame && topFrame.kind === 'disjunction-elim') {
            const branchEl = ev.currentTarget?.closest?.('[data-branch]');
            const branchIdx = branchEl?.dataset?.branch !== undefined ? Number(branchEl.dataset.branch) : null;
            if (branchIdx !== null) this.handleSplitBranchAssumptionClick(ev, branchIdx);
            return;
        }
        if (Model.state.armedSpell !== 'focus' || Model.isSpellDisabled('focus')) return;
        const subBox = ev.currentTarget;
        const targetDesktop = subBox?.closest('.desktop-space');
        if (!targetDesktop) return;

        ev.stopPropagation();
        View.clearHint();

        subBox.classList.add('unlocked-result', 'pop-anim');
        setTimeout(() => subBox.classList.remove('unlocked-result', 'pop-anim'), 600);

        Model.recordSpellUse('focus');
        const parentConjItem = parentId ? Model.findItemById(parentId) : null;
        const spawned = this.spawnExpression(sideExpr, targetDesktop);
        if (spawned) {
            View.spawnBrewBubbles(spawned);
            const focusBranch = targetDesktop?.dataset?.branch !== undefined ? Number(targetDesktop.dataset.branch) : null;
            this.appendProofLogStep(
                parentConjItem
                    ? [{ text: 'From ' }, { expr: parentConjItem.expr }, { text: ', ' }, { expr: sideExpr }, { text: this.holdsSuffix(sideExpr, '.') }]
                    : [{ text: 'From ' }, { expr: sideExpr }, { text: this.holdsSuffix(sideExpr, '.') }],
                { branchIdx: focusBranch }
            );
        }
        View.updateSpellAvailability();
    },

    handleSplitBranchAssumptionClick(ev, branchIdx) {
        const stack = Model.state.proofStack;
        const topFrame = stack[stack.length - 1];
        if (!topFrame || topFrame.kind !== 'disjunction-elim') return;
        if (topFrame.solvedBranches.has(branchIdx)) return;
        if (Model.state.armedSpell !== 'focus' || Model.isSpellDisabled('focus')) return;

        ev?.stopPropagation();
        this.disarmSpell();
        this.focusSplitBranch(branchIdx);
    },

    mergeOuterBezelItems(parentOuter = [], localItems = [], lockInherited = false, preserveImported = false) {
        const inherited = (parentOuter || []).map(item => ({
            ...Model.cloneItems([item])[0],
            imported: preserveImported ? Boolean(item.imported) : false,
            bezelLocked: Boolean(lockInherited || item.bezelLocked)
        }));
        const combined = [...inherited];
        Model.cloneItems(localItems || []).forEach(item => {
            const existing = combined.find(e => Model.exprEquals(e.expr, item.expr));
            if (existing) {
                existing.bezelLocked = false;
                existing.imported = false;
            } else {
                combined.push({ ...item, imported: false, bezelLocked: false });
            }
        });
        return combined;
    },

    focusSplitBranch(branchIdx) {
        const stack = Model.state.proofStack;
        const parentFrame = stack[stack.length - 1];
        if (!parentFrame || parentFrame.kind !== 'disjunction-elim') return;
        if (parentFrame.solvedBranches.has(branchIdx)) return;

        const container = document.getElementById('gameContainer');
        if (!container) return;

        parentFrame.savedBranchItems = {
            0: Model.snapshotActiveItems(0),
            1: Model.snapshotActiveItems(1)
        };

        const branchItems = Model.snapshotActiveItems(branchIdx);
        const outerItems = this.mergeOuterBezelItems(parentFrame.outerItems, [], false, true);
        const goalAst = parentFrame.goalAst
            ? Model.cloneAst(parentFrame.goalAst)
            : Model.parseExpr(parentFrame.goal);

        const caseLogNode = parentFrame.caseLogNodes?.[branchIdx] || null;
        const frame = {
            kind: 'disjunction-branch',
            entrySpell: 'focus',
            savedSpellUses: { ...(Model.state.spellUses || {}) },
            savedCauldronUses: Model.state.cauldronUses || 0,
            branchIdx,
            caseExpr: parentFrame.cases[branchIdx],
            goal: parentFrame.goal,
            goalAst,
            parentGoal: parentFrame.goal,
            parentGoalAst: Model.cloneAst(goalAst),
            goals: [parentFrame.goal],
            solvedGoals: new Set(),
            savedItems: branchItems,
            outerItems,
            logNode: caseLogNode,
            isSharedCaseLogNode: true,
            savedCaseLogStepCount: caseLogNode ? caseLogNode.steps.length : 0
        };

        stack.push(frame);
        Model.state.workspaceItems = [];
        Model.recordSpellUse('focus');
        container.classList.add('incept-diving');

        setTimeout(() => {
            container.classList.remove('incept-diving');
            container.classList.add('subgoal-layer');

            View.restoreSingleInnerWorld(container);
            const singleDesktop = document.getElementById('assumptionsColumn');
            const restored = Model.restoreActiveItems(branchItems);
            if (singleDesktop) {
                singleDesktop.innerHTML = '';
                View.renderWorkspaceItems(singleDesktop, restored);
            }

            View.clearHint();
            View.renderBezelAssumptions(container, outerItems, stack.length, frame.goal);

            Model.state.currentGoal = frame.goal;
            Model.state.currentGoalAst = Model.cloneAst(goalAst);
            View.updateGoalDisplay(frame.goalAst || frame.goal);
            View.updateDoorLocks();

            View.updateSpellAvailability();
            this.checkGoalSatisfied();
        }, 340);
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
        const combinedOuterItems = this.mergeOuterBezelItems(parentFrame?.outerItems, savedItems, false);

        const frame = {
            kind: 'claim',
            entrySpell: 'claim',
            savedSpellUses: { ...(Model.state.spellUses || {}) },
            savedCauldronUses: Model.state.cauldronUses || 0,
            branchIdx: activeBranch,
            savedItems,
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
            solvedGoals: new Set(),
            logNode: this.pushProofLogNode('claim', [
                { strong: 'Claim:' },
                { text: ' ' },
                { expr: targetGoalStr },
                { text: '.' }
            ], { branchIdx: activeBranch, statedGoal: targetGoalStr })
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
            if (created) {
                View.spawnBrewBubbles(created);
                this.appendProofLogStep([
                    { text: 'Trivially, ' },
                    { expr: 'True' },
                    { text: this.holdsSuffix('True', '.') }
                ], { branchIdx: activeBranch });
            }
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
        const customCraft = sourceAst && this.craftHandlers[sourceAst.kind]?.incept;
        if (customCraft && customCraft(branchIdx, overrideGoal, subgoalIdx, opts, sourceAst)) {
            return;
        }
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
        const combinedOuterItems = this.mergeOuterBezelItems(parentFrame?.outerItems, savedItems, recordLemma);
        const recordedPremises = savedItems.map(it => it.expr);

        const baseMeta = {
            entrySpell: recordLemma ? 'record' : 'incept',
            savedSpellUses: { ...(Model.state.spellUses || {}) },
            savedCauldronUses: Model.state.cauldronUses || 0,
            branchIdx: activeBranch,
            subgoalIdx,
            savedItems,
            outerItems: combinedOuterItems,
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

        const effectiveParentLogNode = this.getActiveProofLogNode(activeBranch);
        const refersToImmediateGoal = Boolean(
            effectiveParentLogNode &&
            (!effectiveParentLogNode.steps || effectiveParentLogNode.steps.length === 0) &&
            effectiveParentLogNode.statedGoal &&
            Model.exprEquals(effectiveParentLogNode.statedGoal, targetGoalStr)
        );
        const toShowPrefix = refersToImmediateGoal
            ? [{ text: 'To show this' }]
            : [{ text: 'To show ' }, { expr: targetGoalStr }];

        const openingSegments = impParts
            ? [
                ...(recordLemma ? [{ strong: 'Lemma:' }, { text: ' ' }] : []),
                ...toShowPrefix,
                { text: ', assume ' },
                { expr: impParts.antecedent },
                { text: this.holdsSuffix(impParts.antecedent, '. We wish to show ') },
                { expr: impParts.consequent },
                { text: '.' }
            ]
            : conjParts
            ? [
                ...(recordLemma ? [{ strong: 'Lemma:' }, { text: ' ' }] : []),
                ...toShowPrefix,
                { text: ', we establish ' },
                { expr: conjParts.left },
                { text: ' and ' },
                { expr: conjParts.right },
                { text: ' separately.' }
            ]
            : [
                ...(recordLemma ? [{ strong: 'Lemma:' }, { text: ' ' }] : []),
                ...toShowPrefix,
                { text: ', it suffices to establish either ' },
                { expr: disjParts.left },
                { text: ' or ' },
                { expr: disjParts.right },
                { text: '.' }
            ];
        frame.logNode = this.pushProofLogNode(recordLemma ? 'lemma' : frame.kind, openingSegments, {
            parentNode: null,
            branchIdx: activeBranch,
            statedGoal: impParts ? impParts.consequent : null
        });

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
        const peekFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        const customExit = peekFrame && this.craftHandlers[peekFrame.kind]?.exit;
        if (customExit) {
            customExit(cancelled);
            return;
        }

        let frame = Model.state.proofStack.pop();
        if (!frame) return;

        if (!cancelled && frame.kind === 'disjunction-branch') {
            const splitFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
            if (splitFrame && splitFrame.kind === 'disjunction-elim') {
                splitFrame.solvedBranches.add(frame.branchIdx);
            }
        }

        if (cancelled) {
            if (frame.isSharedCaseLogNode && frame.logNode) {
                frame.logNode.steps.length = frame.savedCaseLogStepCount || 0;
                frame.logNode.closing = null;
            } else if (frame.logNode) {
                this.removeProofLogNode(frame.logNode);
            }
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

            let completedConjSubgoal = null;
            if (!cancelled && parentFrame?.kind === 'conjunction' && frame.subgoalIdx !== null && frame.subgoalIdx !== undefined) {
                const completedSubgoal = parentFrame.goals[frame.subgoalIdx];
                if (completedSubgoal) {
                    parentFrame.solvedGoals.add(completedSubgoal);
                    completedConjSubgoal = completedSubgoal;
                }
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
            View.refreshLevelNamesLegend?.();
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
                        : frame.kind === 'disjunction-branch'
                        ? null
                        : frame.kind === 'implication'
                        ? this.spawnExpression(frame.parentGoalAst || frame.goal, targetDesktop)
                        : frame.kind === 'disjunction'
                        ? this.spawnDisjunction(frame.left, frame.right, targetDesktop)
                        : this.spawnConjunction(frame.left, frame.right, targetDesktop);
                    if (crystallized) {
                        View.spawnBrewBubbles(crystallized);
                    }
                    if (frame.logNode && frame.logNode.steps.length === 0 && frame.kind !== 'conjunction' && frame.kind !== 'disjunction-elim') {
                        this.appendProofLogStep([{ text: 'This holds by assumption.' }], { parentNode: frame.logNode });
                    }
                    let closedWithAsDesired = false;
                    if (frame.recordLemma && !frame.recordedMinted) {
                        this.tryMintFrameRecordedPotion(frame);
                    } else if (frame.logNode && !frame.logNode.closing) {
                        const closingTarget = frame.parentGoalAst || frame.goalAst || frame.goal;
                        const closingEnding = completedConjSubgoal ? ', as desired.' : '.';
                        if (frame.kind === 'claim') {
                            this.closeProofLogNode(frame.logNode, [
                                { text: 'As claimed.' }
                            ]);
                        } else if (frame.kind === 'disjunction-elim') {
                            this.closeProofLogNode(frame.logNode, [
                                { text: 'Since the desired conclusion ' },
                                { expr: closingTarget },
                                { text: this.holdsSuffix(closingTarget, ' in both cases and one of those cases must be true, ') },
                                { expr: closingTarget },
                                { text: this.holdsSuffix(closingTarget, closingEnding) }
                            ]);
                            closedWithAsDesired = Boolean(completedConjSubgoal);
                        } else if (frame.kind === 'disjunction-branch') {
                            const branchTarget = frame.goalAst || frame.goal;
                            this.closeProofLogNode(frame.logNode, [
                                { text: 'Thus ' },
                                { expr: branchTarget },
                                { text: this.holdsSuffix(branchTarget, ' in this case.') }
                            ]);
                        } else if (frame.kind === 'implication') {
                            this.closeProofLogNode(frame.logNode, [
                                { text: 'Therefore, ' },
                                { expr: closingTarget },
                                { text: this.holdsSuffix(closingTarget, closingEnding) }
                            ]);
                            closedWithAsDesired = Boolean(completedConjSubgoal);
                        } else if (frame.kind === 'conjunction') {
                            this.closeProofLogNode(frame.logNode, [
                                { text: 'Since both ' },
                                { expr: frame.left },
                                { text: ' and ' },
                                { expr: frame.right },
                                { text: ' hold, ' },
                                { expr: closingTarget },
                                { text: this.holdsSuffix(closingTarget, closingEnding) }
                            ]);
                            closedWithAsDesired = Boolean(completedConjSubgoal);
                        } else if (frame.kind === 'disjunction') {
                            this.closeProofLogNode(frame.logNode, [
                                { text: 'Therefore, ' },
                                { expr: closingTarget },
                                { text: this.holdsSuffix(closingTarget, closingEnding) }
                            ]);
                            closedWithAsDesired = Boolean(completedConjSubgoal);
                        }
                    }
                    if (completedConjSubgoal && !closedWithAsDesired && parentFrame?.logNode) {
                        this.appendProofLogStep([
                            { text: 'Thus ' },
                            { expr: completedConjSubgoal },
                            { text: this.holdsSuffix(completedConjSubgoal, ', as desired.') }
                        ], { parentNode: parentFrame.logNode });
                    }
                }
                View.updateSpellAvailability();
                this.checkGoalSatisfied();
            }, 820);
        }, 420);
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
        const combinedOuterItems = this.mergeOuterBezelItems(topFrame?.outerItems, localItems, false);

        Model.state.currentGoal = Model.canonicalize(targetGoal);

        const splitLogNode = this.pushProofLogNode(
            'split',
            isCleave
                ? [
                    { text: 'We consider two cases: either ' },
                    { expr: leftExpr },
                    { text: ' or ' },
                    { expr: rightExpr },
                    { text: this.holdsSuffix(rightExpr, '.') }
                ]
                : [
                    { text: 'We consider two cases from ' },
                    { expr: disjAst },
                    { text: '.' }
                ],
            { branchIdx: sourceBranchIdx }
        );
        const caseLogNodes = [
            this.pushProofLogNode('case', [{ strong: 'Case 1:' }, { text: ' Suppose ' }, { expr: leftExpr }, { text: '.' }], { parentNode: splitLogNode }),
            this.pushProofLogNode('case', [{ strong: 'Case 2:' }, { text: ' Suppose ' }, { expr: rightExpr }, { text: '.' }], { parentNode: splitLogNode })
        ];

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
            outerItems: combinedOuterItems,
            logNode: splitLogNode,
            caseLogNodes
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

    // --- Spells & Nested Crafting ---,

    selectClarifyDefinition(ev, defId) {
        if (Model.state.armedSpell !== 'clarify' || Model.isSpellDisabled('clarify')) return;
        const exists = Model.getLevelDefinitions().some(d => d.id === defId);
        if (!exists) return;
        if (ev) ev.stopPropagation();
        Model.state.selectedClarifyDef = Model.state.selectedClarifyDef === defId ? null : defId;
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
        this.appendProofLogStep([
            { text: 'By definition, ' },
            { expr: baseGoal },
            { text: ' is equivalent to ' },
            { expr: clarifiedAst },
            { text: '.' }
        ]);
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
        const displayedStr = Model.formatExpr(Model.buildDisplayedAst(nextAst));
        if (topFrame) {
            topFrame.goalAst = nextAst;
            if (topFrame.kind === 'implication') {
                topFrame.consequent = displayedStr;
                topFrame.goals = [displayedStr];
            } else if (topFrame.kind === 'claim' || topFrame.kind === 'disjunction-elim') {
                topFrame.goal = displayedStr;
            }
        } else {
            Model.state.currentGoalAst = nextAst;
        }
        Model.state.currentGoal = displayedStr;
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
        this.appendProofLogStep([
            { text: 'From the contradiction ' },
            { expr: 'False' },
            { text: ', ' },
            { expr: Model.state.currentGoalAst || Model.state.currentGoal },
            { text: ' follows vacuously.' }
        ]);
        if (falseEl) View.spawnBrewBubbles(falseEl);
        this.shatterDoor();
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
        topFrame.outerItems = (topFrame.outerItems || []).map(it => ({ ...it, bezelLocked: true }));
        topFrame.recordedPremises = floorItems.map(it => it.expr);
        topFrame.recordedGoal = targetGoalExpr;
        topFrame.recordedGoalIdx = subgoalIdx;

        Model.recordSpellUse('record');
        this.appendProofLogStep([
            { strong: 'Lemma:' },
            { text: ' We record a proof of ' },
            { expr: targetGoalExpr },
            { text: '.' }
        ]);

        const container = document.getElementById('gameContainer');
        View.renderBezelAssumptions(container, topFrame.outerItems || [], stack.length, topFrame.goal);
        View.spawnBrewBubbles(container);
        View.updateSpellAvailability();
    },

    openEtchModal() {
        this.openEtchStage();
    },

    closeEtchModal() {
        this.closeEtchStage();
    },

    startEtchPicker() {
        if (Model.isSpellDisabled('etch')) return;
        this.etchStageOpen = false;
        this.etchPicking = true;
        Model.state.armedSpell = 'etch';
        View.dismissEtchStage();
        View.refreshEtchPickTargets();
        View.updateSpellAvailability();
    },

    cancelEtchPicker() {
        if (this.etchStageOpen) {
            this.closeEtchStage();
        }
        if (Model.state.armedSpell === 'etch' || this.etchPicking) {
            this.disarmSpell();
        }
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
        this.openEtchPickModal(exprStr, sourceEl);
    },

    openEtchPickModal(exprStr, sourceEl = null) {
        const ast = Model.parseExpr(exprStr);
        if (!ast) return;
        const tokens = this.tokenizeEtchAst(ast);
        if (!tokens.length) return;
        const formatted = Model.formatExpr(ast);

        this.pendingEtchPick = {
            expr: formatted,
            ast,
            tokens,
            sourceEl,
            useName: false,
            customName: Model.getNextAvailableDefinitionName()
        };
        View.showEtchPickModal(this.pendingEtchPick);
    },

    closeEtchPickModal() {
        this.pendingEtchPick = null;
        View.dismissEtchPickModal();
    },

    toggleEtchPickName(checked) {
        if (!this.pendingEtchPick) return;
        this.pendingEtchPick.useName = Boolean(checked);
        if (this.pendingEtchPick.useName && !this.pendingEtchPick.customName) {
            this.pendingEtchPick.customName = Model.getNextAvailableDefinitionName();
        }
        View.showEtchPickModal(this.pendingEtchPick);
    },

    updateEtchPickNameInput(val) {
        if (!this.pendingEtchPick) return;
        this.pendingEtchPick.customName = val;
        View.showEtchPickModal(this.pendingEtchPick, true);
    },

    confirmEtchPickModal() {
        const pending = this.pendingEtchPick;
        if (!pending) return;

        const trimmed = pending.useName ? (pending.customName || '').trim() : '';
        let res;
        if (pending.useName) {
            const check = Model.validateDefinitionName(trimmed);
            if (!check.ok) {
                View.showEtchPickModal(pending, true);
                return;
            }
            res = Model.addDefinition(trimmed, pending.tokens);
        } else {
            if (Model.getLevelNames().some(ex => Model.exprEquals(ex, pending.expr))) {
                View.showEtchPickModal(pending, true);
                return;
            }
            res = Model.addLexiconProposition(pending.tokens);
        }
        if (!res?.ok) {
            View.showEtchPickModal(pending, true);
            return;
        }

        Model.recordSpellUse('etch');
        if (pending.useName && trimmed) {
            this.appendProofLogStep([
                { text: 'Let ' },
                { expr: trimmed },
                { text: ' denote ' },
                { expr: pending.expr },
                { text: '.' }
            ]);
        }
        if (pending.sourceEl) {
            pending.sourceEl.classList.remove('etch-picked-flash');
            void pending.sourceEl.offsetWidth;
            pending.sourceEl.classList.add('etch-picked-flash');
        }

        this.pendingEtchPick = null;
        View.dismissEtchPickModal();
        this.disarmSpell();
        View.refreshLevelNamesLegend();
        const legend = document.getElementById('floorEtchedLegend')
            || document.getElementById('floorDefinitionsLegend')
            || document.getElementById('floorLegendStack');
        if (legend) View.spawnBrewBubbles(legend);
        this.syncPotionNamesLegendState();
    },

    // --- Scribing Stage & Goal Basket ---

    openEtchStage() {
        if (Model.isSpellDisabled('etch')) return;
        Model.state.armedSpell = 'etch';
        this.etchPicking = false;
        this.etchStageOpen = true;
        this.pendingEtchPick = null;
        View.dismissEtchPickModal?.();
        this.scribeBlocks = this.scribeBlocks || [];
        this.scribeBasket = this.scribeBasket || [];
        this.scribeNextId = this.scribeNextId || 1;
        View.refreshEtchPickTargets();
        View.showEtchStage();
        View.updateSpellAvailability();
    },

    closeEtchStage() {
        this.etchStageOpen = false;
        this.pendingEtchPick = null;
        this.scribeBlocks = [];
        this.scribeBasket = [];
        View.dismissEtchStage();
        if (Model.state.armedSpell === 'etch') {
            Model.state.armedSpell = null;
            this.etchPicking = false;
        }
        View.refreshEtchPickTargets();
        View.updateSpellAvailability();
    },

    makeScribeOpAst(op) {
        if (op === '¬') {
            return { kind: 'negation', operand: { kind: 'wildcard', label: '?P' } };
        }
        const kindMap = {
            '∧': 'conjunction',
            '∨': 'disjunction',
            '→': 'implication',
            '⇔': 'biimplication'
        };
        const kind = kindMap[op];
        if (!kind) return null;
        return {
            kind,
            left: { kind: 'wildcard', label: '?P' },
            right: { kind: 'wildcard', label: '?Q' }
        };
    },

    scribeAstHasWildcards(ast) {
        if (!ast) return true;
        if (ast.kind === 'wildcard') return true;
        if (ast.kind === 'negation') return this.scribeAstHasWildcards(ast.operand);
        if (ast.left || ast.right) {
            return this.scribeAstHasWildcards(ast.left) || this.scribeAstHasWildcards(ast.right);
        }
        return false;
    },

    cloneScribeAst(ast) {
        return ast ? JSON.parse(JSON.stringify(ast)) : null;
    },

    replaceScribeAstAtPath(ast, path, replacement) {
        if (!path) return this.cloneScribeAst(replacement);
        const clone = this.cloneScribeAst(ast);
        const parts = path.split('.');
        let cur = clone;
        for (let i = 0; i < parts.length - 1; i++) {
            const k = parts[i];
            cur = k === 'l' ? cur.left : k === 'r' ? cur.right : cur.operand;
            if (!cur) return clone;
        }
        const last = parts[parts.length - 1];
        if (last === 'l') cur.left = this.cloneScribeAst(replacement);
        else if (last === 'r') cur.right = this.cloneScribeAst(replacement);
        else if (last === 'o') cur.operand = this.cloneScribeAst(replacement);
        return clone;
    },

    getNextScribeBasketName() {
        const usedInBasket = new Set(
            (this.scribeBasket || []).filter(b => b.useName && b.customName).map(b => b.customName.trim())
        );
        const candidates = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'X', 'Y', 'Z'];
        const first = Model.getNextAvailableDefinitionName();
        if (first && !usedInBasket.has(first)) return first;
        for (const c of candidates) {
            if (!usedInBasket.has(c) && Model.validateDefinitionName(c).ok) return c;
        }
        return first || 'A';
    },

    dragScribeOp(ev, op) {
        ev.stopPropagation();
        this.scribeDragPayload = { source: 'op', op };
        if (ev.dataTransfer) {
            ev.dataTransfer.effectAllowed = 'copy';
            ev.dataTransfer.setData('text/plain', op);
        }
    },

    dragScribeLexicon(ev, expr) {
        ev.stopPropagation();
        this.scribeDragPayload = { source: 'lexicon', expr };
        if (ev.dataTransfer) {
            ev.dataTransfer.effectAllowed = 'copy';
            ev.dataTransfer.setData('text/plain', expr);
        }
    },

    dragScribeBlock(ev, blockId) {
        ev.stopPropagation();
        const rect = ev.currentTarget.getBoundingClientRect();
        this.scribeDragPayload = {
            source: 'block',
            blockId,
            offsetX: ev.clientX - rect.left,
            offsetY: ev.clientY - rect.top
        };
        if (ev.dataTransfer) {
            ev.dataTransfer.effectAllowed = 'move';
            ev.dataTransfer.setData('text/plain', blockId);
        }
    },

    endScribeDrag() {
        this.scribeDragPayload = null;
        document.querySelectorAll('.scribe-drag-over').forEach(el => el.classList.remove('scribe-drag-over'));
    },

    spawnScribeOp(op) {
        const ast = this.makeScribeOpAst(op);
        if (!ast) return;
        const canvas = document.getElementById('scribeCanvas');
        const cw = canvas?.clientWidth || 420;
        const ch = canvas?.clientHeight || 240;
        const colW = 136;
        const rowH = 56;
        const cols = Math.max(1, Math.floor((cw - 24) / colW));
        const rows = Math.max(1, Math.floor((ch - 24) / rowH));
        const idx = (this.scribeBlocks || []).length;
        const slot = idx % (cols * rows);
        const jitter = Math.floor(idx / (cols * rows)) * 14;
        const x = 12 + (slot % cols) * colW + jitter;
        const y = 12 + Math.floor(slot / cols) * rowH + jitter;
        this.scribeBlocks.push({ id: `sb-${this.scribeNextId++}`, x, y, ast });
        View.renderScribeCanvas();
    },

    allowScribeDrop(ev) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.currentTarget.classList.add('scribe-drag-over');
    },

    leaveScribeDrop(ev) {
        ev.currentTarget.classList.remove('scribe-drag-over');
    },

    dropOnScribeCanvas(ev) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.currentTarget.classList.remove('scribe-drag-over');
        const payload = this.scribeDragPayload;
        this.endScribeDrag();
        if (!payload) return;

        const rect = ev.currentTarget.getBoundingClientRect();
        const x = Math.max(8, Math.round(ev.clientX - rect.left - (payload.offsetX || 48)));
        const y = Math.max(8, Math.round(ev.clientY - rect.top - (payload.offsetY || 22)));

        if (payload.source === 'block') {
            const blk = this.scribeBlocks.find(b => b.id === payload.blockId);
            if (blk) {
                blk.x = x;
                blk.y = y;
                View.renderScribeCanvas();
            }
            return;
        }
        if (payload.source === 'op') {
            const ast = this.makeScribeOpAst(payload.op);
            if (ast) {
                this.scribeBlocks.push({ id: `sb-${this.scribeNextId++}`, x, y, ast });
                View.renderScribeCanvas();
            }
            return;
        }
        if (payload.source === 'lexicon') {
            const ast = Model.parseExpr(payload.expr);
            if (ast) {
                this.scribeBlocks.push({ id: `sb-${this.scribeNextId++}`, x, y, ast });
                View.renderScribeCanvas();
            }
        }
    },

    dropOnScribeWildcard(ev, targetBlockId, path) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.currentTarget.classList.remove('scribe-drag-over');
        const payload = this.scribeDragPayload;
        this.endScribeDrag();
        if (!payload) return;

        const targetBlock = this.scribeBlocks.find(b => b.id === targetBlockId);
        if (!targetBlock) return;

        let replacementAst = null;
        if (payload.source === 'op') {
            replacementAst = this.makeScribeOpAst(payload.op);
        } else if (payload.source === 'lexicon') {
            replacementAst = Model.parseExpr(payload.expr);
        } else if (payload.source === 'block') {
            if (payload.blockId === targetBlockId) return;
            const srcIdx = this.scribeBlocks.findIndex(b => b.id === payload.blockId);
            if (srcIdx === -1) return;
            replacementAst = this.scribeBlocks[srcIdx].ast;
            this.scribeBlocks.splice(srcIdx, 1);
        }
        if (!replacementAst) return;

        targetBlock.ast = this.replaceScribeAstAtPath(targetBlock.ast, path, replacementAst);
        View.renderScribeCanvas();
    },

    clearScribeSlot(ev, blockId, path, label = '?P') {
        ev.stopPropagation();
        const blk = this.scribeBlocks.find(b => b.id === blockId);
        if (!blk) return;
        blk.ast = this.replaceScribeAstAtPath(blk.ast, path, { kind: 'wildcard', label });
        View.renderScribeCanvas();
    },

    deleteScribeBlock(ev, blockId) {
        ev.stopPropagation();
        this.scribeBlocks = this.scribeBlocks.filter(b => b.id !== blockId);
        View.renderScribeCanvas();
    },

    dropOnScribeBasket(ev) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.currentTarget.classList.remove('scribe-drag-over');
        const payload = this.scribeDragPayload;
        this.endScribeDrag();
        if (!payload) return;

        let ast = null;
        let consumeBlockId = null;

        if (payload.source === 'block') {
            const blk = this.scribeBlocks.find(b => b.id === payload.blockId);
            if (!blk) return;
            if (this.scribeAstHasWildcards(blk.ast)) {
                View.flashScribeBasketError('Fill ? slots first');
                return;
            }
            ast = blk.ast;
            consumeBlockId = blk.id;
        } else if (payload.source === 'lexicon') {
            ast = Model.parseExpr(payload.expr);
        } else {
            View.flashScribeBasketError('Incomplete block');
            return;
        }

        if (!ast) return;
        const formatted = Model.formatExpr(ast);
        if (consumeBlockId) {
            this.scribeBlocks = this.scribeBlocks.filter(b => b.id !== consumeBlockId);
        }
        this.scribeBasket.push({
            id: `bk-${this.scribeNextId++}`,
            ast: this.cloneScribeAst(ast),
            expr: formatted,
            useName: false,
            customName: this.getNextScribeBasketName()
        });
        View.renderScribeCanvas();
        View.renderScribeBasket();
    },

    toggleScribeBasketName(basketId, checked) {
        const entry = (this.scribeBasket || []).find(b => b.id === basketId);
        if (!entry) return;
        entry.useName = Boolean(checked);
        if (entry.useName && !entry.customName) {
            entry.customName = this.getNextScribeBasketName();
        }
        View.renderScribeBasket();
    },

    updateScribeBasketName(basketId, val) {
        const entry = (this.scribeBasket || []).find(b => b.id === basketId);
        if (!entry) return;
        entry.customName = val;
        View.updateScribeBasketValidation();
    },

    removeScribeBasketItem(basketId) {
        this.scribeBasket = (this.scribeBasket || []).filter(b => b.id !== basketId);
        View.renderScribeBasket();
    },

    conjureScribeBasket() {
        const items = this.scribeBasket || [];
        if (!items.length) return;
        if (!View.updateScribeBasketValidation()) return;

        let conjuredCount = 0;
        for (const item of items) {
            const tokens = this.tokenizeEtchAst(item.ast);
            const res = item.useName
                ? Model.addDefinition(item.customName.trim(), tokens)
                : Model.addLexiconProposition(tokens);
            if (res.ok) {
                conjuredCount += 1;
                if (item.useName && item.customName && item.customName.trim()) {
                    this.appendProofLogStep([
                        { text: 'Let ' },
                        { expr: item.customName.trim() },
                        { text: ' denote ' },
                        { expr: item.ast },
                        { text: '.' }
                    ]);
                }
            }
        }
        if (conjuredCount > 0) {
            Model.recordSpellUse('etch');
        }
        this.closeEtchStage();
        View.refreshLevelNamesLegend();
        const legend = document.getElementById('floorEtchedLegend')
            || document.getElementById('floorDefinitionsLegend')
            || document.getElementById('floorLegendStack');
        if (legend) View.spawnBrewBubbles(legend);
        this.syncPotionNamesLegendState();
    },

    handleSubstitutePropClick(itemId, ev = null) {
        const item = Model.findItemById(itemId);
        if (!item) return;

        const subState = Model.state.substituteState;
        if (!subState) {
            const rule = Model.getSubstituteRule(item.expr);
            if (!rule) {
                View.setHintText('First select an equivalence (A ⇔ B) on the floor or in your Grimoire.');
                return;
            }
            Model.state.substituteState = {
                sourceKind: 'floor',
                sourceItemId: item.id,
                potionId: null,
                lhs: rule.lhs,
                rhs: rule.rhs,
                domain: rule.domain,
                isPattern: false,
                canForward: true,
                canBackward: true,
                reversed: false
            };
            View.clearHint();
            View.refreshSubstituteTargets();
            return;
        }

        // Clicking the selected source card (outside the ⇒/⇐ pill) deselects it
        if (subState.sourceKind === 'floor' && subState.sourceItemId === item.id) {
            Model.state.substituteState = null;
            View.refreshSubstituteTargets();
            return;
        }

        const subEl = ev?.target?.closest?.('.sub-pickable, .sub-scope') || null;
        const path = subEl ? (subEl.dataset.subPath || '') : '';

        // Clicking another equivalence switches source unless the user explicitly clicked a match/scope inside it
        const otherRule = Model.getSubstituteRule(item.expr);
        if (otherRule && !subEl) {
            Model.state.substituteState = {
                sourceKind: 'floor',
                sourceItemId: item.id,
                potionId: null,
                lhs: otherRule.lhs,
                rhs: otherRule.rhs,
                domain: otherRule.domain,
                isPattern: false,
                canForward: true,
                canBackward: true,
                reversed: false
            };
            View.clearHint();
            View.refreshSubstituteTargets();
            return;
        }

        this.applySubstituteToTarget({ kind: 'item', itemId: item.id, path });
    },

    selectSubstitutePotion(potionId) {
        const subState = Model.state.substituteState;
        if (subState?.sourceKind === 'potion' && subState.potionId === potionId) {
            Model.state.substituteState = null;
            View.refreshSubstituteTargets();
            return;
        }
        const rule = Model.getIdentityPotionRule(potionId);
        if (!rule) {
            View.setHintText('Only premise-free equivalences (A ⇔ B) can be channeled with Substitute.');
            return;
        }
        const matchInfo = Model.getMatchingIdentityPotions().find(m => m.potionId === potionId);
        const reversed = matchInfo ? matchInfo.defaultReversed : (!rule.canForward && rule.canBackward);
        Model.state.substituteState = {
            sourceKind: 'potion',
            sourceItemId: null,
            potionId,
            lhs: rule.lhs,
            rhs: rule.rhs,
            domain: rule.domain,
            isPattern: true,
            canForward: rule.canForward,
            canBackward: rule.canBackward,
            reversed
        };
        View.clearHint();
        View.refreshSubstituteTargets();
    },

    handleSubstituteDirClick(ev) {
        if (ev) ev.stopPropagation();
        this.flipSubstituteDirection();
    },

    flipSubstituteDirection() {
        const subState = Model.state.substituteState;
        if (!subState) return;
        const nextReversed = !subState.reversed;
        if (nextReversed && subState.canBackward === false) return;
        if (!nextReversed && subState.canForward === false) return;
        subState.reversed = nextReversed;
        View.refreshSubstituteTargets();
    },

    applySubstituteToTarget(target) {
        const subState = Model.state.substituteState;
        const dir = Model.getActiveSubstituteDirection(subState);
        if (!subState || !dir) return;

        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        let targetAst = null;

        if (target.kind === 'item') {
            const item = Model.findItemById(target.itemId);
            if (!item) return;
            targetAst = Model.parseExpr(item.expr);
        } else if (target.kind === 'goal') {
            if ((topFrame?.kind === 'conjunction' || topFrame?.kind === 'disjunction') && target.subgoalIdx !== null) {
                targetAst = Model.parseExpr(topFrame.goals[target.subgoalIdx]);
            } else {
                targetAst = Model.parseExpr(topFrame?.goalAst || Model.state.currentGoalAst || Model.state.currentGoal);
            }
        }

        const path = target.path || '';
        const scopeNode = path ? Model.getAstNodeAtPath(targetAst, path) : targetAst;
        const occurrences = Model.collectRewriteOccurrences(scopeNode, dir);
        if (occurrences.length === 0) {
            const fromLabel = dir.isPattern
                ? Model.formatPatternLabel(dir.from, {})
                : Model.formatExpr(dir.from);
            View.setHintText(`No occurrences of ${fromLabel} found in that target.`);
            return;
        }

        const rewrittenAst = Model.rewriteAstAtPath(targetAst, path, dir);
        const rewrittenStr = Model.formatExpr(rewrittenAst);
        Model.recordSpellUse('substitute');
        if (subState.sourceKind === 'potion') {
            const def = DATA.POTIONS?.[subState.potionId];
            const potionName = this.formatPotionLogName?.(def, subState.potionId) || def?.title || subState.potionId;
            this.appendProofLogStep([
                { text: 'By ' },
                { strong: potionName },
                { text: ', ' },
                { expr: targetAst },
                { text: ' can be replaced with ' },
                { expr: rewrittenAst },
                { text: '.' }
            ]);
        } else {
            this.appendProofLogStep([
                { text: 'Since ' },
                { expr: dir.from },
                { text: ' is equivalent to ' },
                { expr: dir.to },
                { text: ', ' },
                { expr: targetAst },
                { text: ' can be replaced with ' },
                { expr: rewrittenAst },
                { text: '.' }
            ]);
        }

        if (target.kind === 'item') {
            const updated = Model.replaceWorkspaceItemExpr(target.itemId, rewrittenAst);
            const oldEl = document.getElementById(target.itemId);
            if (updated && oldEl) {
                oldEl.outerHTML = View.createDesktopItemHTML(updated);
                const newEl = document.getElementById(target.itemId);
                if (newEl) View.spawnBrewBubbles(newEl);
            }
        } else if (target.kind === 'goal') {
            if ((topFrame?.kind === 'conjunction' || topFrame?.kind === 'disjunction') && target.subgoalIdx !== null) {
                const oldSub = topFrame.goals[target.subgoalIdx];
                topFrame.goals[target.subgoalIdx] = rewrittenStr;
                if (topFrame.goalAsts) topFrame.goalAsts[target.subgoalIdx] = rewrittenAst;
                if (topFrame.solvedGoals?.has(oldSub)) {
                    topFrame.solvedGoals.delete(oldSub);
                    topFrame.solvedGoals.add(rewrittenStr);
                }
                const joinOp = topFrame.kind === 'disjunction' ? ' ∨ ' : ' ∧ ';
                topFrame.goal = topFrame.goals
                    .map(g => Model.formatCompoundSide(g))
                    .join(joinOp);
                Model.state.currentGoal = topFrame.goal;
                Model.state.currentGoalAst = Model.parseExpr(topFrame.goal);
                if (topFrame.kind === 'disjunction') {
                    View.renderDisjunctionDoors(topFrame.goals, topFrame.solvedGoals);
                } else {
                    View.updateGoalDisplay(topFrame.goal, topFrame.solvedGoals);
                }
            } else {
                Model.state.currentGoal = rewrittenStr;
                Model.state.currentGoalAst = rewrittenAst;
                if (topFrame) {
                    if (topFrame.kind === 'implication') topFrame.consequent = rewrittenStr;
                    else topFrame.goal = rewrittenStr;
                    topFrame.goalAst = Model.cloneAst(rewrittenAst);
                }
                View.updateGoalDisplay(rewrittenAst);
            }
            const goalEl = document.getElementById('goalDisplay');
            if (goalEl) View.spawnBrewBubbles(goalEl);
        }

        View.clearHint();
        View.refreshSubstituteTargets();
        this.checkGoalSatisfied();
    }
});

if (typeof document !== 'undefined' && !window.__subEscBound) {
    window.__subEscBound = true;
    document.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape' && Model.state.armedSpell === 'substitute') {
            Controller.disarmSpell();
        }
    });
    document.addEventListener('click', (ev) => {
        if (Model.state.armedSpell !== 'substitute') return;
        if (!ev.target.closest('.desktop-space')) return;
        if (ev.target.closest('.desktop-item, .sub-dir-pill, .sub-pickable, .sub-scope, .goal-display, .subgoal-chip, .potion-card, .spell-btn, button')) {
            return;
        }
        Controller.disarmSpell();
    });
}
