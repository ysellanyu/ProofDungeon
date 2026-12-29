/**
 * Core Controller (Potions) — Brewing, Recording, Reformulation & Bootstrap
 */
Object.assign(Controller, {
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

    formatPotionLogName(def, potionId = null) {
        return def?.title || def?.name || potionId || 'Potion';
    },

    formatPotionDefLogExpr(def) {
        if (!def) return '';
        const conc = Model.formatPatternLabel(def.conclusion, {});
        const prems = (def.premises || []).map(p => Model.formatPatternLabel(p, {}));
        return prems.length > 0 ? `${prems.join(', ')} ⊢ ${conc}` : conc;
    },

    mintRecordedPotion(premiseExprs, goalExpr) {
        const recordedDef = Model.createRecordedPotion(premiseExprs, goalExpr);
        recordedDef.dungeon = Model.state.currentDungeon;
        const recordedId = `recorded_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
        DATA.POTIONS[recordedId] = recordedDef;
        View.presentPotionRewardsSequentially([recordedId]);
        return recordedDef;
    },

    tryMintFrameRecordedPotion(frame) {
        if (!frame || !frame.recordLemma || frame.recordedMinted) return;
        frame.recordedMinted = true;
        frame.recordLemma = false;
        frame.bezelLocked = false;
        const recordedDef = this.mintRecordedPotion(frame.recordedPremises || [], frame.recordedGoal || frame.goal);
        const lemmaName = this.formatPotionLogName(recordedDef, 'Recorded Lemma');
        if (frame.logNode) {
            this.closeProofLogNode(frame.logNode, [
                { text: 'This proves the lemma, recorded as ' },
                { strong: lemmaName },
                { text: '.' }
            ]);
        } else {
            this.appendProofLogStep([
                { text: 'This proves the lemma, recorded as ' },
                { strong: lemmaName },
                { text: '.' }
            ]);
        }
        const container = document.getElementById('gameContainer');
        if (container && Model.state.proofStack[Model.state.proofStack.length - 1] === frame) {
            View.renderBezelAssumptions(container, frame.outerItems || [], Model.state.proofStack.length, frame.goal);
        }
    },

    arePotionPremisesSatisfied(def = Model.getActivePotionDef()) {
        if (!def) return false;
        return def.premises.every((_, idx) =>
            document.getElementById(`potionSlot-${idx}`)?.classList.contains('satisfied')
        );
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
        const inertPotions = Model.getLevel().inertPotions || [];
        if (inertPotions.includes(potionId)) {
            return;
        }
        if (!Model.state.activePotions.has(potionId)) return;
        if (
            Model.state.armedSpell === 'substitute' &&
            !Model.isSpellDisabled('substitute') &&
            Model.isGrimoireSubstituteEnabled?.()
        ) {
            this.selectSubstitutePotion(potionId);
            return;
        }
        if (!Model.canUseCauldron()) {
            return;
        }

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
            const potionName = this.formatPotionLogName(activeDef, potionId);
            this.appendProofLogStep([
                { text: 'By applying ' },
                { strong: potionName },
                { text: ', it follows that ' },
                { expr: label },
                { text: '.' }
            ]);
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

        // Must fill premise wildcards first; conclusion wildcards accept lexicon items or FO terms
        if (!this.arePotionPremisesSatisfied(def)) return;
        if (!this.arePotionPremisesSatisfied(def)) return;
        const dragType = ev.dataTransfer?.getData('type');
        const isFoTerm = dragType === 'fo-term' || Boolean(typeof Controller1_5 !== 'undefined' && Controller1_5.draggedTerm);

        const draggedVal = isFoTerm
            ? (ev.dataTransfer?.getData('text/plain') || Controller1_5.draggedTerm)
            : (Model.formatDraggedProposition(ev.dataTransfer) || ev.dataTransfer?.getData('text/plain'));
        if (typeof Controller1_5 !== 'undefined') Controller1_5.draggedTerm = null;
        if (!draggedVal) return;

        const boundVal = isFoTerm && typeof Model1_5 !== 'undefined'
            ? Model1_5.parseTerm(draggedVal)
            : draggedVal;

        if (!Model.unifyVariables({ [varName]: boundVal })) {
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
            const potionName = this.formatPotionLogName(def, Model.state.activeDeployedPotion);
            const usedPremises = (def.premises || []).map(p => Model.formatPatternLabel(p, snapshot));
            const brewSegments = usedPremises.length > 0
                ? [
                    { text: 'By applying ' },
                    { strong: potionName },
                    { text: ', and using ' },
                    ...this.buildExprListSegments(usedPremises),
                    { text: ', it follows that ' },
                    { expr: label },
                    { text: '.' }
                ]
                : [
                    { text: 'By applying ' },
                    { strong: potionName },
                    { text: ', it follows that ' },
                    { expr: label },
                    { text: '.' }
                ];
            this.appendProofLogStep(brewSegments, { branchIdx: lockedBranch });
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
            this.appendProofLogStep([
                { text: 'By definition, the target is equivalent to ' },
                { expr: Model.state.currentGoal },
                { text: '.' }
            ]);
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
        const targetDefSnapshot = Model.getLevelTargetPotionDef();
        const targetTitle = Model.getLevel()?.title || 'This theorem';
        const targetFormula = this.formatPotionDefLogExpr(targetDefSnapshot);
        if (!Model.applyReformulatedLevelTarget()) return;
        this.appendProofLogStep([
            { strong: targetTitle },
            { text: ' amounts to the claim that ' },
            { expr: targetFormula },
            { text: '.' }
        ]);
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

        const updatedDef = Model.getActivePotionDef();
        const reformulatedName = this.formatPotionLogName(updatedDef, Model.state.activeDeployedPotion);
        const reformulatedFormula = this.formatPotionDefLogExpr(updatedDef);
        this.appendProofLogStep([
            { strong: reformulatedName },
            { text: ' amounts to the claim that ' },
            { expr: reformulatedFormula },
            { text: '.' }
        ]);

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
    }
});

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => Controller.init());
} else {
    Controller.init();
}
