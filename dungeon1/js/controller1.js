/**
 * Dungeon 1: Propositional Logic — Potions, Cauldron Brewing, Reformulation & Propositional Spells
 */
Object.assign(Controller, {
    maybeSpawnFloorWand() {
        if (Model.state.currentLevelId !== 'awakening') return;
        if (Model.state.grimoireCollected && Model.state.guideCollected && !Model.state.spellsCollected) {
            const desktop = document.getElementById('assumptionsColumn');
            if (desktop && !document.getElementById('floorWand')) {
                desktop.insertAdjacentHTML('beforeend', `
                    <div class="floor-wand pop-anim" id="floorWand" onclick="Controller.collectWand()" title="Pick up the Wand">
                        <span class="floor-grimoire-icon">🪄</span>
                    </div>
                `);
            }
            View.setHintById('awakening_wand_appeared');
        }
    },

    collectGrimoire() {
        if (Model.state.grimoireCollected) return;
        Model.state.grimoireCollected = true;

        const floorBook = document.getElementById('floorGrimoire');
        if (floorBook) floorBook.remove();

        const sidebar = document.getElementById('grimoireSidebar');
        if (sidebar) sidebar.classList.remove('locked');
        View.switchSidebarTab('grimoire');

        if (Model.state.currentLevelId === 'awakening') {
            if (!Model.state.guideCollected) {
                View.setHintById('awakening_grimoire_empty_other_book');
            } else if (!Model.state.spellsCollected) {
                this.maybeSpawnFloorWand();
            } else {
                View.setHintById('awakening_book_empty');
            }
        }
    },

    collectGuide({ animate = true } = {}) {
        if (Model.state.guideCollected) return;
        Model.state.guideCollected = true;

        const floorGuide = document.getElementById('floorGuide');
        if (floorGuide) floorGuide.remove();

        const sidebar = document.getElementById('grimoireSidebar');
        if (sidebar) sidebar.classList.remove('locked');

        const tabCodexBtn = document.getElementById('tabCodexBtn');
        if (tabCodexBtn) tabCodexBtn.classList.remove('hidden');
        View.switchSidebarTab('codex');

        if (Model.state.currentLevelId === 'awakening' && animate) {
            View.setHintById('awakening_guide_messages');
            setTimeout(() => {
                if (Model.state.currentLevelId !== 'awakening') return;
                this.unlockCodexEntries(
                    [
                        { id: 'exit_door' },
                        { id: 'true_meaning' }
                    ],
                    () => {
                        if (Model.state.currentLevelId !== 'awakening') return;
                        if (!Model.state.grimoireCollected) {
                            View.setHintById('awakening_other_book');
                        } else if (!Model.state.spellsCollected) {
                            this.maybeSpawnFloorWand();
                        } else {
                            View.setHintById('awakening_try_cast_spell');
                        }
                    }
                );
            }, 900);
        }
    },

    collectWand() {
        this.unlockSpellsBar();

        if (Model.state.currentLevelId === 'awakening') {
            const hasBooks = Model.state.grimoireCollected && Model.state.guideCollected;
            if (hasBooks) {
                View.clearHint();
                this.unlockCodexEntries(
                    [
                        { id: 'spells' },
                        { id: 'spell_craft' },
                        { id: 'true_prove', silent: true }
                    ],
                    () => {
                        if (Model.state.currentLevelId === 'awakening') {
                            View.setHintById('awakening_try_cast_spell');
                        }
                    }
                );
            } else {
                View.setHintById('awakening_dusty_books');
            }
        }
    },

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
});
