/**
 * Dungeon 2: Dependent Types — Controller Extensions
 * Handles:
 *  - Dragging & spawning typed terms (chamfered cards) from the unified 4-row Lexicon or floor
 *  - Dropping typed terms directly into type-inhabitation goal slots (? : τ)
 *  - Dungeon 2 level loading & HUD dot generation
 */
const Controller2 = {
    _activeTermDrag: null,

    init() {
        if (this._initialized) return;
        this._initialized = true;
        Model2.init();
        View2.init();
        this.installControllerHooks();

        // Hook Controller.loadLevel so loading any Dungeon 2 level prepares Model2/View2 automatically
        if (typeof Controller !== 'undefined' && typeof Controller.loadLevel === 'function') {
            const origLoadLevel = Controller.loadLevel.bind(Controller);
            Controller.loadLevel = (lvlId, ...rest) => {
                if (Model2.isActive() && !this._loadingDungeon2Level) {
                    const d2Levels = DATA.DUNGEON2_LEVELS || [];
                    const matched = d2Levels.find(l => l.id === lvlId) || d2Levels[0];
                    if (matched) return this.loadDungeon2Level(matched.id, origLoadLevel);
                }
                return origLoadLevel(lvlId, ...rest);
            };
        }
    },

    loadDungeon2Level(levelId, origLoadLevelFn = null) {
        const levels = DATA.DUNGEON2_LEVELS || [];
        const lvl = levels.find(l => l.id === levelId);
        if (!lvl) return;

        const levelIdx = levels.indexOf(lvl);
        if (levelIdx > Model.state.maxUnlockedIndex) return;

        // Suppress Dungeon 1's Awakening intro popup and unlock Grimoire, Field Guide & Spells
        Model.state.hasShownLevel1Intro = true;
        Model.state.grimoireCollected = true;
        Model.state.guideCollected = true;
        Model.state.spellsCollected = true;
        document.getElementById('grimoireSidebar')?.classList.remove('locked');
        document.getElementById('grimoireBox')?.classList.remove('locked');
        document.getElementById('grimoireEmpty')?.classList.add('hidden');

        // Ensure all cumulative spells from Dungeon 1 + 2 are available in the spell bar
        const spellsBar = document.getElementById('spellsBar');
        if (spellsBar) {
            spellsBar.classList.remove('locked');
        }
        if (typeof DATA !== 'undefined' && DATA.SPELLS && typeof Controller?.addSpellToBar === 'function') {
            Object.keys(DATA.SPELLS).forEach(spellId => {
                Controller.addSpellToBar(spellId);
            });
        }

        Model2.resetForLevel(lvl);
        Model2.state.currentLevelId = lvl.id;
        this._loadingDungeon2Level = true;
        try {
            if (typeof origLoadLevelFn === 'function') {
                origLoadLevelFn(lvl.id);
            } else {
                Controller.loadLevel(lvl.id);
            }
        } finally {
            this._loadingDungeon2Level = false;
        }

        // Clear any leftover solved ('Cleared!') banners from the previous room
        document.querySelectorAll('#levelHintsStack .level-hint.solved').forEach(el => el.remove());

        if (typeof View.restoreIntactDoor === 'function') {
            View.restoreIntactDoor();
        }
        const exitDoor = document.getElementById('exitDoor');
        if (exitDoor) {
            exitDoor.classList.remove('unlocked', 'shattered');
            exitDoor.style.cursor = '';
            exitDoor.onclick = null;
        }

        document.getElementById('storyIntroModal')?.remove();
        document.querySelectorAll('.story-intro-modal').forEach(el => el.remove());

        View2.renderDungeon2Layer();
        View.refreshLevelNamesLegend?.();
        View.updateSpellAvailability?.();
    },

    dragTerm(ev) {
        const el = ev.currentTarget;
        if (!el || !ev.dataTransfer) return;
        ev.stopPropagation();
        const rect = el.getBoundingClientRect();
        const payload = {
            sort: 'term',
            fromFloor: '1',
            termId: el.dataset.termId || '',
            expr: el.dataset.expr || '',
            type: el.dataset.type || '',
            hasOpenSlots: el.dataset.hasOpenSlots || '',
            offsetX: ev.clientX - rect.left,
            offsetY: ev.clientY - rect.top
        };
        this._activeTermDrag = payload;
        ev.dataTransfer.effectAllowed = 'copyMove';
        ev.dataTransfer.setData('sort', 'term');
        ev.dataTransfer.setData('fromFloor', '1');
        ev.dataTransfer.setData('termId', payload.termId);
        ev.dataTransfer.setData('expr', payload.expr);
        ev.dataTransfer.setData('type', payload.type);
        ev.dataTransfer.setData('hasOpenSlots', payload.hasOpenSlots);
        ev.dataTransfer.setData('text/plain', payload.expr);
    },

    dragLexiconTerm(ev) {
        const el = ev.currentTarget;
        if (!el || !ev.dataTransfer) return;
        ev.stopPropagation();
        const payload = {
            sort: 'term',
            fromLexicon: '1',
            expr: el.dataset.expr || '',
            type: el.dataset.type || '',
            hasOpenSlots: el.dataset.hasOpenSlots || ''
        };
        this._activeTermDrag = payload;
        ev.dataTransfer.effectAllowed = 'copy';
        ev.dataTransfer.setData('sort', 'term');
        ev.dataTransfer.setData('fromLexicon', '1');
        ev.dataTransfer.setData('expr', payload.expr);
        ev.dataTransfer.setData('type', payload.type);
        ev.dataTransfer.setData('hasOpenSlots', payload.hasOpenSlots);
        ev.dataTransfer.setData('text/plain', payload.expr);
    },

    allowGoalDrop(ev) {
        ev.preventDefault();
        if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy';
        ev.currentTarget?.classList.add('drag-over');
    },

    leaveGoalDrop(ev) {
        ev.currentTarget?.classList.remove('drag-over');
    },

    dropOnTypeGoal(ev) {
        ev.preventDefault();
        ev.stopPropagation();
        const slotEl = ev.currentTarget;
        slotEl?.classList.remove('drag-over');

        const fallback = this._activeTermDrag;
        this._activeTermDrag = null;
        const sort = ev.dataTransfer?.getData('sort') || fallback?.sort;
        const termId = ev.dataTransfer?.getData('termId') || fallback?.termId;
        const termExpr = ev.dataTransfer?.getData('expr') || fallback?.expr;
        const termType = ev.dataTransfer?.getData('type') || fallback?.type;
        const hasOpenSlots = (ev.dataTransfer?.getData('hasOpenSlots') || fallback?.hasOpenSlots) === '1';
        const draggedTerm = termId ? Model2.findTermById(termId) : null;
        const lambdaMeta = draggedTerm?.lambda || null;

        if (sort !== 'term' || hasOpenSlots || !Model2.trySubmitTermToGoal(termExpr, termType, lambdaMeta)) {
            if (slotEl) {
                slotEl.classList.remove('type-mismatch-shake');
                void slotEl.offsetWidth;
                slotEl.classList.add('type-mismatch-shake');
            }
            return;
        }

        if (Model2.state.proofStack.length > 0) {
            View2.renderDungeon2Layer();
            this.exitFunctionInceptLayer(false);
            return;
        }

        View2.renderDungeon2Layer();
        this.unlockDungeon2Door();
    },

    handleTypeGoalClick(ev) {
        if (!Model2.isActive()) return;
        if (Model.state.armedSpell !== 'incept' || Model.isSpellDisabled('incept')) return;
        if (!Model2.state.goalType || Model2.state.satisfiedTerm) return;

        const fnParts = View2.splitFunctionType(Model2.state.goalType);
        if (!fnParts) return;

        ev?.preventDefault?.();
        ev?.stopPropagation?.();
        this.inceptFunctionGoal();
    },

    inceptFunctionGoal() {
        const goalType = Model2.state.goalType;
        const fnParts = View2.splitFunctionType(goalType);
        if (!fnParts) return;

        const container = document.getElementById('gameContainer');
        const stack = Model2.state.proofStack;
        const parentFrame = stack[stack.length - 1] || null;

        const domainType = Model2.normalizeType(fnParts.domain);
        const codomainType = Model2.normalizeType(fnParts.codomain);
        const paramName = Model2.getFreshParamName(domainType);
        const hypExpr = paramName;

        const savedTerms = Model2.snapshotTerms(Model2.state.workspaceTerms);
        const inheritedOuter = parentFrame ? Model2.snapshotTerms(parentFrame.outerTerms) : [];
        const outerTerms = [...inheritedOuter];
        savedTerms.forEach(t => {
            if ((!t.slots || t.slots.length === 0) && !outerTerms.some(o => o.expr === t.expr && o.type === t.type)) {
                outerTerms.push({ ...t, slots: [] });
            }
        });

        stack.push({
            kind: 'function',
            goalType: Model2.normalizeType(goalType),
            domainType,
            codomainType,
            paramName,
            savedTerms,
            outerTerms,
            savedSatisfiedTerm: Model2.state.satisfiedTerm ? { ...Model2.state.satisfiedTerm } : null
        });

        Model.recordSpellUse?.('incept');
        if (typeof Controller?.disarmSpell === 'function') {
            Controller.disarmSpell();
        } else {
            Model.state.armedSpell = null;
        }

        container?.classList.add('incept-diving');

        setTimeout(() => {
            container?.classList.remove('incept-diving');
            container?.classList.add('subgoal-layer');

            Model2.state.satisfiedTerm = null;
            Model2.state.goalType = codomainType;
            Model2.state.workspaceTerms = [
                {
                    id: `term_hyp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                    sort: 'term',
                    expr: hypExpr,
                    type: domainType,
                    generic: true,
                    slots: [],
                    lambda: null,
                    x: 42,
                    y: 44
                }
            ];

            View2.renderDungeon2Bezel(container, outerTerms, codomainType);
            View2.renderDungeon2Layer();
            View.refreshLevelNamesLegend?.();
            if (typeof View?.setHintText === 'function') {
                View.setHintText(`Hypothetical world: assumed ${hypExpr} : ${domainType}. Produce a term of type ${codomainType}.`);
            }
            View.updateSpellAvailability?.();
        }, 320);
    },

    formatLambdaExpr(paramName, domainType, bodyExpr) {
        const cleanParam = String(paramName || 'x').trim();
        const cleanBody = String(bodyExpr || '').trim();
        return `${cleanParam} : ${domainType} ↦ ${cleanBody}`;
    },

    exitFunctionInceptLayer(cancelled = false) {
        const frame = Model2.state.proofStack.pop();
        if (!frame) return;

        const bodyTerm = Model2.state.satisfiedTerm ? { ...Model2.state.satisfiedTerm } : null;
        const container = document.getElementById('gameContainer');
        const innerWorld = document.getElementById('innerWorld');

        if (!cancelled && innerWorld) {
            innerWorld.style.borderColor = 'var(--accent-success)';
            innerWorld.style.boxShadow = '0 0 32px rgba(var(--accent-success-rgb), 0.55), inset 0 0 24px rgba(var(--accent-success-rgb), 0.25)';
        }
        if (!cancelled && container && typeof View?.spawnBrewBubbles === 'function') {
            View.spawnBrewBubbles(container);
        }

        setTimeout(() => {
            container?.querySelectorAll('.bezel-top-bar').forEach(el => el.remove());
            if (innerWorld) {
                innerWorld.style.borderColor = '';
                innerWorld.style.boxShadow = '';
            }

            const parentFrame = Model2.state.proofStack[Model2.state.proofStack.length - 1] || null;
            if (!parentFrame) {
                container?.classList.remove('subgoal-layer');
            }
            container?.classList.add('incept-emerging-start');

            Model2.state.workspaceTerms = Model2.snapshotTerms(frame.savedTerms);
            Model2.state.goalType = frame.goalType;
            Model2.state.satisfiedTerm = cancelled ? frame.savedSatisfiedTerm : null;

            if (parentFrame) {
                View2.renderDungeon2Bezel(container, parentFrame.outerTerms, parentFrame.codomainType);
            }
            View2.renderDungeon2Layer();
            View.refreshLevelNamesLegend?.();
            View.clearHint?.();

            if (container) {
                void container.offsetWidth;
                container.classList.remove('incept-emerging-start');
                container.classList.add('incept-emerging-settle');
            }

            setTimeout(() => {
                container?.classList.remove('incept-emerging-settle');

                if (!cancelled && bodyTerm) {
                    const lambdaExpr = this.formatLambdaExpr(frame.paramName, frame.domainType, bodyTerm.expr);
                    const lambdaMeta = {
                        paramName: frame.paramName,
                        domainType: frame.domainType,
                        bodyExpr: bodyTerm.expr,
                        bodyType: frame.codomainType,
                        bodyLambda: bodyTerm.lambda || null
                    };
                    const spawned = Model2.spawnTerm(lambdaExpr, frame.goalType, { lambda: lambdaMeta });
                    View2.renderDungeon2Layer();
                    View.refreshLevelNamesLegend?.();

                    const spawnedEl = spawned?.id ? document.getElementById(spawned.id) : null;
                    if (spawnedEl && typeof View?.spawnBrewBubbles === 'function') {
                        View.spawnBrewBubbles(spawnedEl);
                    }

                    if (Model2.trySubmitTermToGoal(lambdaExpr, frame.goalType, lambdaMeta)) {
                        View2.renderDungeon2Layer();
                        if (Model2.state.proofStack.length > 0) {
                            this.exitFunctionInceptLayer(false);
                            return;
                        }
                        this.unlockDungeon2Door();
                    }
                }

                View.updateSpellAvailability?.();
            }, 680);
        }, cancelled ? 60 : 380);
    },

    dragBezelTerm(ev, idx) {
        const topFrame = Model2.state.proofStack[Model2.state.proofStack.length - 1];
        const term = topFrame?.outerTerms?.[idx];
        if (!term || !ev.dataTransfer) return;
        ev.stopPropagation();
        const payload = {
            sort: 'term',
            fromBezel: '1',
            bezelIdx: String(idx),
            expr: term.expr,
            type: term.type,
            hasOpenSlots: ''
        };
        this._activeTermDrag = payload;
        ev.dataTransfer.effectAllowed = 'copy';
        ev.dataTransfer.setData('sort', 'term');
        ev.dataTransfer.setData('fromBezel', '1');
        ev.dataTransfer.setData('bezelIdx', payload.bezelIdx);
        ev.dataTransfer.setData('expr', payload.expr);
        ev.dataTransfer.setData('type', payload.type);
        ev.dataTransfer.setData('text/plain', payload.expr);
    },

    importBezelTerm(idx) {
        const topFrame = Model2.state.proofStack[Model2.state.proofStack.length - 1];
        const term = topFrame?.outerTerms?.[idx];
        if (!term) return;
        const spawned = Model2.spawnTerm(term.expr, term.type);
        View2.renderDungeon2Layer();
        const el = spawned?.id ? document.getElementById(spawned.id) : null;
        if (el && typeof View?.spawnBrewBubbles === 'function') {
            View.spawnBrewBubbles(el);
        }
    },

    disarmReformulateSpell() {
        if (typeof Controller?.disarmSpell === 'function') {
            Controller.disarmSpell();
        } else {
            Model.state.armedSpell = null;
            View.updateSpellAvailability?.();
        }
    },

    peelFunctionTypeBar(termId) {
        const term = (Model2.state.workspaceTerms || []).find(t => t.id === termId);
        if (!term) return false;
        const fnParts = View2.splitFunctionType(term.type);
        if (!fnParts) return false;

        const prevEl = term.id ? document.getElementById(term.id) : null;
        const prevCenterX = (typeof term.x === 'number' && prevEl) ? term.x + prevEl.offsetWidth / 2 : null;
        const prevCenterY = (typeof term.y === 'number' && prevEl) ? term.y + prevEl.offsetHeight / 2 : null;

        if (!Array.isArray(term.slots)) term.slots = [];
        term.slots.push({
            type: Model2.normalizeType(fnParts.domain)
        });
        term.type = Model2.normalizeType(fnParts.codomain);

        if (prevCenterX !== null && prevCenterY !== null) {
            const estExpandedW = 195 + Math.max(0, term.slots.length - 1) * 76;
            const estExpandedH = prevEl?.offsetHeight || 52;
            term.x = Math.round(prevCenterX - estExpandedW / 2);
            term.y = Math.round(prevCenterY - estExpandedH / 2);
        }

        View2.renderDungeon2Layer(termId);
        return true;
    },

    foldLastSlotIntoTypeBar(termId, slotIdx) {
        const term = (Model2.state.workspaceTerms || []).find(t => t.id === termId);
        if (!term || !Array.isArray(term.slots) || term.slots.length === 0) {
            return false;
        }
        // Strict LIFO order: only the rightmost open slot can be folded back
        const lastIdx = term.slots.length - 1;
        if (typeof slotIdx === 'number' && slotIdx !== lastIdx) {
            return false;
        }
        const prevEl = term.id ? document.getElementById(term.id) : null;
        const prevCenterX = (typeof term.x === 'number' && prevEl) ? term.x + prevEl.offsetWidth / 2 : null;
        const prevCenterY = (typeof term.y === 'number' && prevEl) ? term.y + prevEl.offsetHeight / 2 : null;

        const removedSlot = term.slots.pop();
        term.type = Model2.prependArrowType(removedSlot.type, term.type);

        if (prevCenterX !== null && prevCenterY !== null) {
            const estFoldedW = term.slots.length > 0 ? 195 + (term.slots.length - 1) * 76 : 96;
            const estFoldedH = prevEl?.offsetHeight || 48;
            term.x = Math.round(prevCenterX - estFoldedW / 2);
            term.y = Math.round(prevCenterY - estFoldedH / 2);
        }

        View2.renderDungeon2Layer(termId);
        return true;
    },

    handlePeelTypeBarClick(ev, termId) {
        if (Model.state.armedSpell !== 'reformulate') return;
        ev.preventDefault();
        ev.stopPropagation();
        if (this.peelFunctionTypeBar(termId)) {
            this.disarmReformulateSpell();
        }
    },

    handleFoldSlotClick(ev, termId, slotIdx) {
        if (Model.state.armedSpell !== 'reformulate') return;
        ev.preventDefault();
        ev.stopPropagation();
        if (this.foldLastSlotIntoTypeBar(termId, slotIdx)) {
            this.disarmReformulateSpell();
        }
    },

    allowFnArgDrop(ev) {
        ev.preventDefault();
        ev.stopPropagation();
        if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy';
        ev.currentTarget?.classList.add('drag-over');
    },

    leaveFnArgDrop(ev) {
        ev.currentTarget?.classList.remove('drag-over');
    },

    dropOnFnArg(ev, funcTermId, slotIdx = 0) {
        ev.preventDefault();
        ev.stopPropagation();
        const slotEl = ev.currentTarget;
        slotEl?.classList.remove('drag-over');

        const fallback = this._activeTermDrag;
        this._activeTermDrag = null;
        const sort = ev.dataTransfer?.getData('sort') || fallback?.sort;
        const argExpr = (ev.dataTransfer?.getData('expr') || fallback?.expr || '').trim();
        const argType = (ev.dataTransfer?.getData('type') || fallback?.type || '').trim();
        const argHasOpenSlots = (ev.dataTransfer?.getData('hasOpenSlots') || fallback?.hasOpenSlots) === '1';

        const fnTerm = (Model2.state.workspaceTerms || []).find(t => t.id === funcTermId);
        const slots = fnTerm && Array.isArray(fnTerm.slots) ? fnTerm.slots : [];
        const targetSlot = slots[slotIdx];

        // Strict curried order: arguments must be supplied left-to-right starting at slot 0
        if (
            sort !== 'term' ||
            argHasOpenSlots ||
            !fnTerm ||
            slotIdx !== 0 ||
            !targetSlot ||
            !argExpr ||
            !Model2.typesEqual(argType, targetSlot.type)
        ) {
            if (slotEl) {
                slotEl.classList.remove('type-mismatch-shake');
                void slotEl.offsetWidth;
                slotEl.classList.add('type-mismatch-shake');
            }
            return;
        }

        const formattedArg = /\s/.test(argExpr) ? `(${argExpr})` : argExpr;
        const appliedExpr = `${fnTerm.expr} ${formattedArg}`;
        const remainingSlots = slots.slice(1).map(s => ({ ...s }));

        Model2.spawnTerm(appliedExpr, fnTerm.type, {
            slots: remainingSlots
        });
        View2.renderDungeon2Layer();
    },

    unlockDungeon2Door() {
        const levels = DATA.DUNGEON2_LEVELS || [];
        const activeId = Model2.state.currentLevelId || Model.state.currentLevelId || Model.state.currentLevel;
        const curIdx = levels.findIndex(l => l.id === activeId);
        const currentLvl = curIdx >= 0 ? levels[curIdx] : null;
        const nextLevel = curIdx >= 0 && curIdx + 1 < levels.length ? levels[curIdx + 1] : null;

        const exitDoor = document.getElementById('exitDoor');
        const goalDisplay = document.getElementById('goalDisplay');
        if (goalDisplay) {
            goalDisplay.classList.add('unlocked');
        }
        if (exitDoor) {
            exitDoor.classList.add('unlocked');
            exitDoor.style.cursor = nextLevel ? 'pointer' : '';
            exitDoor.title = nextLevel ? `Proceed to ${nextLevel.title}` : 'Dungeon 2 Complete!';
            exitDoor.onclick = nextLevel
                ? () => this.loadDungeon2Level(nextLevel.id)
                : null;
        }
        if (typeof View.setHintText === 'function') {
            View.setHintText(
                curIdx === 0 ? 'Cleared! Now walk through the door.' : 'Cleared!',
                true
            );
        }
        if (activeId) {
            Model.markLevelCompleted?.(activeId, 2);
            document.getElementById(`dot-${activeId}`)?.classList.add('completed');
        }
        View.updateLevelDots?.();

        // Generate and award a typed level potion via Model.createLevelPotion
        if (currentLvl && typeof DATA !== 'undefined' && DATA.POTIONS) {
            const autoPotionId = `level_${currentLvl.id}`;
            if (!Model.state.unlockedPotions?.has(autoPotionId)) {
                const potionDef = typeof Model.createLevelPotion === 'function'
                    ? Model.createLevelPotion(currentLvl.id)
                    : null;
                if (potionDef) {
                    DATA.POTIONS[autoPotionId] = { ...potionDef, dungeon: 2 };
                    if (typeof View.presentPotionRewardsSequentially === 'function') {
                        View.presentPotionRewardsSequentially([autoPotionId]);
                    }
                }
            }
        }
    },

    installControllerHooks() {
        if (Controller._dungeon2HooksInstalled) return;
        Controller._dungeon2HooksInstalled = true;

        if (typeof DATA !== 'undefined' && DATA.SPELLS?.incept && !DATA.SPELLS.incept._d2Hooked) {
            DATA.SPELLS.incept._d2Hooked = true;
            const origInceptCanCast = DATA.SPELLS.incept.canCast?.bind(DATA.SPELLS.incept);
            DATA.SPELLS.incept.canCast = (...args) => {
                if (Model2.isActive()) {
                    return Boolean(
                        Model2.state.goalType &&
                        !Model2.state.satisfiedTerm &&
                        View2.splitFunctionType(Model2.state.goalType)
                    );
                }
                return origInceptCanCast ? origInceptCanCast(...args) : false;
            };
            const origInceptCast = DATA.SPELLS.incept.cast?.bind(DATA.SPELLS.incept);
            if (origInceptCast) {
                DATA.SPELLS.incept.cast = (...args) => {
                    if (Model2.isActive()) return false;
                    return origInceptCast(...args);
                };
            }
        }

        if (typeof DATA !== 'undefined' && DATA.SPELLS?.reformulate && !DATA.SPELLS.reformulate._d2Hooked) {
            DATA.SPELLS.reformulate._d2Hooked = true;
            const origCanCast = DATA.SPELLS.reformulate.canCast?.bind(DATA.SPELLS.reformulate);
            DATA.SPELLS.reformulate.canCast = (...args) => {
                if (Model2.isActive()) {
                    return (Model2.state.workspaceTerms || []).some(
                        t => Boolean(View2.splitFunctionType(t.type)) || (Array.isArray(t.slots) && t.slots.length > 0)
                    );
                }
                return origCanCast ? origCanCast(...args) : false;
            };
        }

        // Ensure Model.createLevelPotion formats Dungeon 2 premises & goals with ': Type' notation
        if (typeof Model?.createLevelPotion === 'function' && !Model._dungeon2PotionHookInstalled) {
            Model._dungeon2PotionHookInstalled = true;
            const origCreateLevelPotion = Model.createLevelPotion.bind(Model);
            Model.createLevelPotion = (levelId, ...rest) => {
                const def = origCreateLevelPotion(levelId, ...rest);
                if (!Model2.isActive()) return def;
                const d2Lvl = (DATA.DUNGEON2_LEVELS || []).find(l => l.id === levelId);
                if (def && d2Lvl) {
                    const typedPremises = (d2Lvl.terms || d2Lvl.assumptions || [])
                        .map(t => typeof t === 'string' ? t : (t.type ? `${t.expr} : ${t.type}` : t.expr));
                    if (typedPremises.length) def.premises = typedPremises;
                    const termExpr = (Model2.state.currentLevelId === levelId && Model2.state.satisfiedTerm?.expr)
                        || d2Lvl.goal;
                    const goalType = (Model2.state.currentLevelId === levelId && Model2.state.goalType)
                        || d2Lvl.goalType
                        || d2Lvl.type;
                    if (goalType) def.conclusion = `${termExpr} : ${goalType}`;
                }
                return def;
            };
        }

        if (typeof View?.updateSpellAvailability === 'function' && !View._d2ReformulateSyncHooked) {
            View._d2ReformulateSyncHooked = true;
            const origUpdateSpellAvail = View.updateSpellAvailability.bind(View);
            View.updateSpellAvailability = (...args) => {
                origUpdateSpellAvail(...args);
                if (Model2.isActive() && this._lastArmedSpell !== Model.state.armedSpell) {
                    this._lastArmedSpell = Model.state.armedSpell;
                    View2.renderDungeon2Layer();
                }
            };
        }

        const containerEl = document.getElementById('gameContainer');
        if (containerEl && !containerEl._d2InceptCaptureHooked) {
            containerEl._d2InceptCaptureHooked = true;
            containerEl.addEventListener('click', (ev) => {
                if (!Model2.isActive()) return;
                if (Model.state.armedSpell === 'incept' && ev.target?.closest?.('#goalDisplay, .goal-display, .goal-box')) {
                    ev.preventDefault();
                    ev.stopImmediatePropagation();
                    ev.stopPropagation();
                    if (ev.target?.closest?.('#typeGoalSlot')) {
                        this.handleTypeGoalClick(ev);
                    }
                }
            }, true);
        }

        const desktop = document.getElementById('gameContainer');
        if (desktop) {
            desktop.addEventListener('dragover', (ev) => {
                if (!Model2.isActive()) return;
                if (ev.target?.closest?.('.column.right, .goal-display, #exitDoor')) return;
                if (this._activeTermDrag || ev.dataTransfer?.types?.includes('sort')) {
                    ev.preventDefault();
                    if (ev.dataTransfer) {
                        ev.dataTransfer.dropEffect = this._activeTermDrag?.fromFloor === '1' ? 'move' : 'copy';
                    }
                }
            }, true);
            desktop.addEventListener('drop', (ev) => {
                if (!Model2.isActive()) return;
                if (ev.target?.closest?.('#typeGoalSlot, .fn-arg-slot')) return;
                if (ev.target?.closest?.('.column.right, .goal-display, #exitDoor')) {
                    this._activeTermDrag = null;
                    return;
                }
                const fallback = this._activeTermDrag;
                const sort = ev.dataTransfer?.getData('sort') || fallback?.sort;
                if (sort === 'term') {
                    ev.preventDefault();
                    ev.stopImmediatePropagation();
                    ev.stopPropagation();
                    this._activeTermDrag = null;
                    const targetDesktop = document.querySelector('#gameContainer .desktop-space') || desktop;
                    const rect = targetDesktop.getBoundingClientRect();
                    const fromFloor = (ev.dataTransfer?.getData('fromFloor') || fallback?.fromFloor) === '1';
                    const termId = ev.dataTransfer?.getData('termId') || fallback?.termId;

                    if (fromFloor && termId) {
                        const movedTerm = Model2.findTermById(termId);
                        if (movedTerm) {
                            const offX = typeof fallback?.offsetX === 'number' ? fallback.offsetX : 48;
                            const offY = typeof fallback?.offsetY === 'number' ? fallback.offsetY : 24;
                            movedTerm.x = ev.clientX - rect.left - offX;
                            movedTerm.y = ev.clientY - rect.top - offY;
                            View2.renderDungeon2Layer(movedTerm.id);
                        }
                        return;
                    }

                    const expr = ev.dataTransfer?.getData('expr') || fallback?.expr;
                    const type = ev.dataTransfer?.getData('type') || fallback?.type;
                    const fromBezel = (ev.dataTransfer?.getData('fromBezel') || fallback?.fromBezel) === '1';
                    const bezelIdxRaw = ev.dataTransfer?.getData('bezelIdx') || fallback?.bezelIdx;
                    const topFrame = Model2.state.proofStack[Model2.state.proofStack.length - 1];
                    const bezelTerm = (fromBezel && bezelIdxRaw !== '' && bezelIdxRaw != null)
                        ? topFrame?.outerTerms?.[Number(bezelIdxRaw)]
                        : null;
                    const spawned = Model2.spawnTerm(expr, type, {
                        x: ev.clientX - rect.left - 48,
                        y: ev.clientY - rect.top - 24,
                        lambda: bezelTerm?.lambda || null
                    });
                    View2.renderDungeon2Layer(spawned?.id || null);
                    if (fromBezel && spawned?.id) {
                        const el = document.getElementById(spawned.id);
                        if (el && typeof View?.spawnBrewBubbles === 'function') {
                            View.spawnBrewBubbles(el);
                        }
                    }
                }
            }, true);
        }
    }
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => Controller2.init());
} else {
    Controller2.init();
}