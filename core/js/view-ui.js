/**
 * Core View (UI) — HUD, Lexicon, Spells, Hints, Codex & Etch Modal
 */
Object.assign(View, {
    updateLevelDots() {
        const { currentLevelId, maxUnlockedIndex } = Model.state;
        const dotsContainer = document.querySelector('.level-dots');
        const levels = DATA.LEVELS;
        const savedCompleted = Model.getDungeonProgress().completedLevels;
        if (dotsContainer && dotsContainer.querySelectorAll('.dot').length !== levels.length) {
            const completedSet = new Set([
                ...(savedCompleted || []),
                ...[...dotsContainer.querySelectorAll('.dot.completed')].map(d => d.dataset.levelId)
            ]);
            dotsContainer.innerHTML = levels.map((lvl, idx) => {
                const compCls = completedSet.has(lvl.id) ? ' completed' : '';
                const prevSection = idx > 0 ? (levels[idx - 1].section || '') : '';
                const curSection = lvl.section || '';
                const sepHTML = (idx > 0 && curSection && curSection !== prevSection)
                    ? `<span class="level-dot-sep" aria-hidden="true"></span>`
                    : '';
                const dotTitle = curSection
                    ? `${curSection} — Level ${idx + 1}: ${lvl.title || lvl.id}`
                    : `Level ${idx + 1}: ${lvl.title || lvl.id}`;
                return `${sepHTML}<div class="dot${compCls}" id="dot-${lvl.id}" data-level-id="${lvl.id}" title="${dotTitle.replace(/"/g, '&quot;')}" onclick="Controller.loadLevel('${lvl.id}')"></div>`;
            }).join('');
        }
        levels.forEach((lvl, idx) => {
            const dot = document.getElementById(`dot-${lvl.id}`);
            if (!dot) return;
            dot.classList.remove('active', 'locked');
            if (lvl.id === currentLevelId) {
                dot.classList.add('active');
            } else if (idx > maxUnlockedIndex) {
                dot.classList.add('locked');
            }
        });
        const activeDot = document.getElementById(`dot-${currentLevelId}`);
        activeDot?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });

        if (dotsContainer && dotsContainer.parentElement) {
            const activeLevel = levels.find(lvl => lvl.id === currentLevelId);
            const curSection = activeLevel?.section || '';
            let sectionEl = dotsContainer.parentElement.querySelector('.level-section-header');
            if (!sectionEl) {
                sectionEl = document.createElement('div');
                sectionEl.className = 'level-section-header';
                dotsContainer.parentElement.insertBefore(sectionEl, dotsContainer);
            }
            if (curSection) {
                sectionEl.innerHTML = `<span class="level-section-sigil" aria-hidden="true">§</span> ${curSection}`;
                sectionEl.style.display = '';
            } else {
                sectionEl.textContent = '';
                sectionEl.style.display = 'none';
            }
        }
    },

    renderLevelHeader(levelId) {
        const headerEl = document.getElementById('levelHeader');
        if (!headerEl) return;

        const levelIndex = DATA.LEVELS.findIndex(lvl => lvl.id === levelId);
        const level = levelIndex >= 0 ? DATA.LEVELS[levelIndex] : Model.getLevel(levelId);
        const levelNum = levelIndex >= 0 ? levelIndex + 1 : 1;
        const title = level?.title || '';

        const titleText = title ? `Level ${levelNum} : ${title}` : `Level ${levelNum}`;
        const originalDef = typeof Model.createLevelPotion === 'function'
            ? Model.createLevelPotion(levelId)
            : (DATA.POTIONS?.[`level_${levelId}`] || null);
        const targetDef = typeof Model.getLevelTargetPotionDef === 'function'
            ? Model.getLevelTargetPotionDef(levelId)
            : originalDef;

        this.ensureProofLogStyles();
        const proofSolvedCls = Model.state.proofLog?.solved ? ' proof-log-ready' : '';
        const proofBtnHTML = `<button type="button" id="proofLogTriggerBtn" class="proof-log-trigger-btn${proofSolvedCls}" onclick="event.stopPropagation(); View.openProofLogModal()" title="View natural language proof log">📜 Proof</button>`;

        if (!targetDef) {
            headerEl.innerHTML = `<span class="level-header-text">${titleText}</span>${proofBtnHTML}`;
            return;
        }

        const isReformulateArmed = Model.state.armedSpell === 'reformulate' && !Model.isSpellDisabled('reformulate');
        const isSelected = isReformulateArmed && Model.state.reformulateTarget === 'level-target';
        const isSelectable = isReformulateArmed && !isSelected;
        const activeClarifyDef = this.getActiveClarifyDef();
        const isClarifyTarget = Boolean(
            activeClarifyDef &&
            typeof Model.canClarifyLevelTarget === 'function' &&
            Model.canClarifyLevelTarget(activeClarifyDef.id)
        );
        const isDefModified = Boolean(
            originalDef &&
            targetDef &&
            (
                originalDef.premises.length !== targetDef.premises.length ||
                !Model.exprEquals(Model.patternToExpr(originalDef.conclusion), Model.patternToExpr(targetDef.conclusion))
            )
        );
        const isConfirmedReformulated = Boolean(Model.state.isLevelTargetReformulated) || (!isSelected && isDefModified);
        const showSplitComparison = Boolean(originalDef && (isSelected || isConfirmedReformulated));
        const canUncurry = isSelected && targetDef.conclusion?.kind === 'implication';
        const hasPremises = Array.isArray(targetDef.premises) && targetDef.premises.length > 0;

        const renderStaticMiniCard = (def, extraClasses = '', titleAttr = '') => {
            const pHTML = Array.isArray(def.premises) && def.premises.length > 0
                ? `<div class="mini-col recording-mini-premises">${def.premises.map(p => this.renderMiniPattern(p, false)).join('')}</div>`
                : '';
            return `
                <div class="recording-mini-potion-card level-target-potion-card ${extraClasses}" ${titleAttr ? `title="${titleAttr}"` : ''}>
                    ${pHTML}
                    <span class="mini-turnstile">⊢</span>
                    ${this.renderMiniPattern(def.conclusion, true)}
                </div>
            `;
        };

        const renderPremiseChip = (pat, idx) => {
            const inner = this.renderMiniPattern(pat, false);
            if (!isSelected) return inner;
            return `
                <span class="level-target-reformulate-premise"
                      draggable="true"
                      title="Click or drag across ⊢ to curry into conclusion"
                      onclick="Controller.handleLevelTargetPremiseClick(event, ${idx})"
                      ondragstart="Controller.dragLevelTargetPremise(event, ${idx})">${inner}</span>
            `;
        };

        const premisesZoneAttrs = canUncurry
            ? `ondragover="Controller.allowLevelTargetReformulateDrop(event, 'uncurry')"
               ondragleave="Controller.leaveContainer(event)"
               ondrop="Controller.dropLevelTargetReformulateToPremises(event)"`
            : '';

        const premisesHTML = hasPremises
            ? `<div class="mini-col recording-mini-premises level-target-premises-zone" ${premisesZoneAttrs}>${targetDef.premises.map((p, idx) => renderPremiseChip(p, idx)).join('')}</div>`
            : (canUncurry
                ? `<div class="mini-col recording-mini-premises level-target-premises-zone empty-uncurry-zone" ${premisesZoneAttrs}></div>`
                : '');

        const renderConclusionInner = () => {
            if (canUncurry) {
                const antHTML = this.renderMiniPattern(targetDef.conclusion.l, false);
                const consHTML = this.renderMiniPattern(targetDef.conclusion.r, true);
                return `
                    <span class="reformulate-antecedent"
                          draggable="true"
                          title="Click or drag across ⊢ to move to premises"
                          onclick="Controller.handleLevelTargetAntecedentClick(event)"
                          ondragstart="Controller.dragLevelTargetAntecedent(event)">${antHTML}</span><span class="level-target-arrow">→</span>${consHTML}
                `;
            }
            return this.renderMiniPattern(targetDef.conclusion, true);
        };

        const conclusionDropAttrs = isSelected
            ? `ondragover="Controller.allowLevelTargetReformulateDrop(event, 'curry')"
               ondragleave="Controller.leaveContainer(event)"
               ondrop="Controller.dropLevelTargetReformulateToConclusion(event)"`
            : '';

        const cardClasses = [
            'recording-mini-potion-card',
            'level-target-potion-card',
            isClarifyTarget ? 'clarify-target-card craft-target' : '',
            isSelectable ? 'reformulate-selectable' : '',
            isSelected ? 'reformulate-expanded' : '',
            (!isSelected && isConfirmedReformulated) ? 'reformulate-applied-card' : ''
        ].filter(Boolean).join(' ');

        const actionsHTML = isSelected
            ? `<div class="level-target-reformulate-actions">
                   <button type="button" class="level-target-done-btn" onclick="Controller.confirmLevelTargetReformulate(event)" title="Apply reformulated target to level">✓</button>
                   <button type="button" class="level-target-cancel-btn" onclick="Controller.cancelLevelTargetReformulate(event)" title="Cancel">×</button>
               </div>`
            : '';

        const activeCardHTML = `
            <div class="${cardClasses}"
                 id="levelTargetPotionCard"
                 onclick="Controller.handleLevelTargetCardClick(event)"
                 title="${isSelectable ? 'Click to select and reformulate the level target potion' : 'Target theorem potion for this level'}">
                ${premisesHTML}
                <span class="mini-turnstile">⊢</span>
                <div class="level-target-conclusion-zone" ${conclusionDropAttrs}>
                    ${renderConclusionInner()}
                </div>
                ${actionsHTML}
            </div>
        `;

        if (showSplitComparison) {
            const originalSupersededClass = isConfirmedReformulated ? 'reformulate-superseded' : 'reformulate-original-preview';
            const originalHTML = renderStaticMiniCard(
                originalDef,
                originalSupersededClass,
                isConfirmedReformulated ? 'Original target theorem (reformulated into target below)' : 'Original target theorem'
            );
            const reformulatedIconHTML = (!isSelected && isConfirmedReformulated)
                ? `<span class="level-target-reformulate-icon" title="Reformulated into target below">↻</span>`
                : '';
            headerEl.innerHTML = `
                <span class="level-header-text">${titleText}</span>
                <div class="level-target-potion-anchor has-reformulated-stack${isSelected ? ' is-reformulating' : ''}">
                    ${activeCardHTML}
                    <div class="level-target-original-row">
                        ${originalHTML}
                        ${reformulatedIconHTML}
                    </div>
                </div>
                ${proofBtnHTML}
            `;
        } else {
            headerEl.innerHTML = `
                <span class="level-header-text">${titleText}</span>
                <div class="level-target-potion-anchor">
                    ${activeCardHTML}
                </div>
                ${proofBtnHTML}
            `;
        }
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

    renderLevelNamesHTML(levelId = Model.state.currentLevelId, hintHTML = null) {
        const resolvedHintHTML = hintHTML !== null
            ? hintHTML
            : (document.getElementById('levelHintsStack')?.outerHTML || this.renderHintStackHTML([]));

        const isD2 = typeof Model2 !== 'undefined' && typeof Model2.isActive === 'function' && Model2.isActive();
        const isD1_5 = typeof Model1_5 !== 'undefined' && typeof Model1_5.isActive === 'function' && Model1_5.isActive();
        const lex = typeof Model.getLexiconData === 'function'
            ? Model.getLexiconData(levelId)
            : {
                definitions: Model.getLevelDefinitions(levelId),
                locals: Model.getLevelNames(levelId).filter(n => n !== 'True' && n !== 'False').map(expr => ({ expr })),
                primitives: ['True', 'False'].map(expr => ({ expr })),
                etched: []
            };

        const defs = (levelId === Model.state.currentLevelId && Model.state.definitions) ? Model.state.definitions : {};
        const esc = (s) => String(s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
        const jsArg = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

        const definitions = lex.definitions || [];
        const defsBarHTML = definitions.length > 0
            ? `
                <div class="floor-names-legend floor-defs-legend" id="floorDefinitionsLegend" aria-label="Definitions">
                    <span class="floor-names-label">DEFINITIONS</span>
                    <div class="floor-names-list">${definitions.map(d => {
                        const cls = d.isBuiltin ? 'floor-name-tag is-def-rule is-builtin-def' : 'floor-name-tag is-def-rule is-defined';
                        const safeId = jsArg(d.id || d.lhs || d.name || '');
                        const lhs = d.lhsLabel || d.lhs || (d.label ? d.label.split(':=')[0].trim() : '');
                        const rhs = d.rhsExpr || d.rhs || (d.label && d.label.includes(':=') ? d.label.slice(d.label.indexOf(':=') + 2).trim() : '');
                        const fullLabel = d.label || (rhs ? `${lhs} := ${rhs}` : lhs);
                        const rhsSpan = rhs ? `<span class="def-rhs-expand"> := ${esc(rhs)}</span>` : '';
                        return `<span class="${cls}" data-def-id="${esc(d.id || lhs)}" title="${esc(fullLabel)}" onclick="Controller.selectClarifyDefinition(event, '${safeId}')">${esc(lhs)}${rhsSpan}</span>`;
                    }).join('')}</div>
                </div>
            `
            : '';

        const renderLexRow = (rowId, label, items, extraCls = '') => {
            if (!items || items.length === 0) return '';
            const chipsHTML = items.map(item => {
                const expr = typeof item === 'string' ? item : item.expr;
                const type = typeof item === 'object' && item.type ? item.type : null;
                const isConst = expr === 'True' || expr === 'False' || Boolean(type && extraCls.includes('is-primitive'));
                const defRhs = !isD2 && Object.prototype.hasOwnProperty.call(defs, expr) ? defs[expr] : null;
                const cls = [
                    'floor-name-tag',
                    extraCls,
                    isConst ? 'is-const' : '',
                    defRhs ? 'is-defined' : '',
                    type ? 'is-typed-lex' : ''
                ].filter(Boolean).join(' ');

                const titleText = type
                    ? `${expr} : ${type}`
                    : defRhs
                    ? `${expr} := ${defRhs}`
                    : '';
                const titleAttr = titleText ? ` title="${esc(titleText)}"` : '';
                const subHTML = type
                    ? `<span class="floor-name-type"> : ${esc(type)}</span>`
                    : defRhs
                    ? `<span class="floor-name-def">:= ${esc(defRhs)}</span>`
                    : '';
                const removeBtnHTML = (typeof item === 'object' && item.removable)
                    ? `<button type="button" class="lex-remove-btn" title="Remove from Etched" onclick="event.stopPropagation(); Controller2?.removeEtchedTerm?.('${jsArg(expr)}')">×</button>`
                    : '';

                const safeExpr = jsArg(expr);
                const isFoTerm = isD1_5 && type === 'Term';
                const dragHandler = (isD2 && type)
                    ? `Controller2.dragLexiconTerm ? Controller2.dragLexiconTerm(event, '${safeExpr}', '${jsArg(type)}') : Controller.dragLevelName(event, '${safeExpr}')`
                    : isFoTerm
                    ? `Controller1_5.dragTermChip(event, '${safeExpr}')`
                    : `Controller.dragLevelName(event, '${safeExpr}')`;
                const dragEndAttr = isFoTerm ? ` ondragend="Controller1_5.endTermDrag()"` : '';
                const clickHandler = (isD2 && type)
                    ? `Controller2.handleLexiconTermClick ? Controller2.handleLexiconTermClick(event, '${safeExpr}', '${jsArg(type)}') : Controller.handleLevelNameClick(event, '${safeExpr}')`
                    : `Controller.handleLevelNameClick(event, '${safeExpr}')`;

                return `<span class="${cls}" data-name="${esc(expr)}"${type ? ` data-type="${esc(type)}"` : ''}${titleAttr} draggable="${(isD2 || isFoTerm) ? 'true' : 'false'}" ondragstart="${dragHandler}"${dragEndAttr} onclick="${clickHandler}">${esc(expr)}${subHTML}${removeBtnHTML}</span>`;
            }).join('');

            const rowHasDraggableFoTerm = isD1_5 && items.some(it => (typeof it === 'object' && it.type === 'Term'));
            const rowActiveCls = (isD2 || rowHasDraggableFoTerm) ? ' names-active' : '';
            return `
                <div class="floor-names-legend floor-lexicon-row${rowActiveCls}" id="${rowId}" aria-label="${label}">
                    <span class="floor-names-label">${label}</span>
                    <div class="floor-names-list">${chipsHTML}</div>
                </div>
            `;
        };

        const localsBarHTML = renderLexRow('floorLocalsLegend', 'LOCAL', lex.locals, 'is-local');
        const primitivesBarHTML = renderLexRow('floorPrimitivesLegend', 'PRIMITIVES', lex.primitives, 'is-primitive');
        const etchedBarHTML = renderLexRow('floorEtchedLegend', 'ETCHED', lex.etched, 'is-etched');

        const etchParchmentRowHTML = this.isEtchPickerActive()
            ? `
                <div class="floor-names-legend floor-etch-parchment-row pop-anim"
                     id="floorEtchParchmentRow"
                     role="button"
                     tabindex="0"
                     title="Enter Parchment to compose a proposition"
                     onclick="Controller.openEtchStage()"
                     onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();Controller.openEtchStage();}">
                    <span class="floor-etch-parchment-trigger">
                        <span class="floor-etch-parchment-icon" aria-hidden="true">📜</span>
                        <span class="floor-etch-parchment-text">Parchment</span>
                        <svg class="floor-etch-parchment-arrow" viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">
                            <path d="M2 11 H9 V3 M6 6 L9 3 L12 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
                        </svg>
                    </span>
                </div>
            `
            : '';

        return `
            <div class="floor-legend-stack" id="floorLegendStack">
                ${resolvedHintHTML}
                ${etchParchmentRowHTML}
                ${defsBarHTML}
                ${localsBarHTML}
                ${primitivesBarHTML}
                ${etchedBarHTML}
            </div>
        `;
    },

    refreshLevelNamesLegend() {
        const stacks = document.querySelectorAll('#floorLegendStack');
        if (!stacks.length) return;
        const freshHTML = this.renderLevelNamesHTML();
        stacks.forEach(el => {
            el.outerHTML = freshHTML;
        });
        this.updateSpellAvailability();
    },

    setFloorNamesInteractive(active) {
        const isD2 = typeof Model2 !== 'undefined' && typeof Model2.isActive === 'function' && Model2.isActive();
        const isD1_5 = typeof Model1_5 !== 'undefined' && typeof Model1_5.isActive === 'function' && Model1_5.isActive();
        document.querySelectorAll('#floorLegendStack .floor-lexicon-row').forEach(row => {
            const hasDraggableFoTerm = isD1_5 && Boolean(row.querySelector('.floor-name-tag[data-type="Term"]'));
            row.classList.toggle('names-active', Boolean(active || isD2 || hasDraggableFoTerm));
            row.querySelectorAll('.floor-name-tag').forEach(tag => {
                const isFoTerm = isD1_5 && tag.dataset.type === 'Term';
                tag.setAttribute('draggable', (active || isD2 || isFoTerm) ? 'true' : 'false');
            });
        });
    },

    addSpellButton(spellId) {
        const def = DATA.SPELLS[spellId];
        const slots = document.getElementById('spellSlots');
        const btn = document.createElement('button');
        btn.className = 'spell-btn pop-anim';
        btn.dataset.spell = spellId;
        btn.title = def.hint;
        btn.innerHTML = `<span>${def.icon}</span><span>${def.name}</span>`;
        btn.onclick = () => Controller.castSpell(spellId);
        slots.appendChild(btn);
    },

    updateSpellAvailability() {
        const { currentGoal, armedSpell } = Model.state;
        document.querySelectorAll('.spell-btn').forEach(btn => {
            const spellId = btn.dataset.spell;
            const maxUses = Model.getSpellMaxUses(spellId);
            const remaining = Model.getRemainingSpellUses(spellId);
            const disabledByLevel = Model.isSpellDisabled(spellId);
            if (disabledByLevel && Model.state.armedSpell === spellId) {
                Model.state.armedSpell = null;
            }
            btn.classList.toggle('disabled', disabledByLevel);
            btn.classList.toggle('level-disabled', disabledByLevel);
            btn.classList.toggle('armed', Model.state.armedSpell === spellId);

            let badge = btn.querySelector('.spell-uses-badge');
            if (maxUses !== null && maxUses > 0) {
                if (!badge) {
                    badge = document.createElement('span');
                    badge.className = 'spell-uses-badge';
                    btn.appendChild(badge);
                }
                badge.textContent = `×${remaining}`;
                badge.classList.toggle('depleted', remaining <= 0);
            } else if (badge) {
                badge.remove();
            }
        });

        const indicator = document.getElementById('spellArmedIndicator');
        const spellsBar = document.getElementById('spellsBar');
        const armedDef = Model.state.armedSpell ? DATA.SPELLS[Model.state.armedSpell] : null;
        if (indicator && spellsBar) {
            if (armedDef) {
                indicator.textContent = `${armedDef.icon} ${armedDef.name}`;
                indicator.classList.remove('hidden');
                spellsBar.classList.add('has-armed');
            } else {
                indicator.textContent = '';
                indicator.classList.add('hidden');
                spellsBar.classList.remove('has-armed');
            }
        }

        const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
        const isInConjLayer = topFrame && topFrame.kind === 'conjunction';
        const isInDisjLayer = topFrame && topFrame.kind === 'disjunction';
        const isCraftArmed =
            (Model.state.armedSpell === 'incept' && !Model.isSpellDisabled('incept'));
        const isRecordArmed =
            (Model.state.armedSpell === 'record' && !Model.isSpellDisabled('record') && DATA.SPELLS.record.canCast());
        const isClarifyArmed = Model.state.armedSpell === 'clarify' && !Model.isSpellDisabled('clarify');
        const selectedClarifyDef = isClarifyArmed ? Model.state.selectedClarifyDef : null;
        const activeClarifyDef = this.getActiveClarifyDef();
        const clarifyRenderSig = activeClarifyDef ? activeClarifyDef.id : '';
        if (this._lastClarifyRenderSig !== clarifyRenderSig) {
            this._lastClarifyRenderSig = clarifyRenderSig;
            this.renderLevelHeader(Model.state.currentLevelId);
            if (isInDisjLayer) {
                this.renderDisjunctionDoors(topFrame.goals, topFrame.solvedGoals);
            } else if (isInConjLayer) {
                this.updateGoalDisplay(topFrame.goal, topFrame.solvedGoals);
            } else {
                this.updateGoalDisplay(currentGoal);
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
        }

        const isGoalTarget =
            !isInConjLayer && !isInDisjLayer && (
            (isCraftArmed && DATA.SPELLS.incept.canCast(currentGoal)) ||
            isRecordArmed ||
            this.isDirectClarifyMatch(currentGoal, activeClarifyDef));
        const goalDisplay = document.getElementById('goalDisplay');
        if (goalDisplay) {
            goalDisplay.classList.toggle('craft-target', isGoalTarget);
        }
        document.querySelectorAll('#goalDisplay .subgoal-chip').forEach(chip => {
            const idx = Number(chip.dataset.subgoalIdx);
            const subExpr = isInConjLayer ? topFrame.goals[idx] : null;
            const canTargetChip = Boolean(
                isInConjLayer &&
                subExpr &&
                !topFrame.solvedGoals.has(subExpr) &&
                ((isCraftArmed && Model.canCraftExpr(subExpr)) ||
                 isRecordArmed ||
                 this.isDirectClarifyMatch(subExpr, activeClarifyDef))
            );
            chip.classList.toggle('craft-target', canTargetChip);
        });
        [0, 1].forEach(idx => {
            const disjLintel = document.getElementById(`disjGoalDisplay-${idx}`);
            if (!disjLintel) return;
            const subExpr = isInDisjLayer ? topFrame.goals[idx] : null;
            const canTargetDisj = Boolean(
                isInDisjLayer &&
                subExpr &&
                !topFrame.solvedGoals.has(subExpr) &&
                ((isCraftArmed && Model.canCraftExpr(subExpr)) ||
                 isRecordArmed ||
                 this.isDirectClarifyMatch(subExpr, activeClarifyDef))
            );
            disjLintel.classList.toggle('craft-target', canTargetDisj);
        });
        [0, 1].forEach(idx => {
            const branchGoal = document.getElementById(`goalDisplay-${idx}`);
            if (branchGoal) branchGoal.classList.toggle('craft-target', isGoalTarget);
        });

        document.querySelectorAll('.desktop-space .desktop-item').forEach(box => {
            const item = Model.findItemById(box.dataset.itemId);
            if (!item) return;
            const isContradictionTarget = Model.state.armedSpell === 'contradiction' && Model.exprEquals(item.expr, 'False');
            const isClarifyTarget = this.isDirectClarifyMatch(item.expr, activeClarifyDef);
            box.classList.toggle('craft-target', isContradictionTarget || isClarifyTarget);
        });

        const isFocusArmed = Model.state.armedSpell === 'focus' && !Model.isSpellDisabled('focus');
        const isInSplitOverview = Boolean(topFrame && topFrame.kind === 'disjunction-elim');
        document.querySelectorAll('.desktop-space .nested-container.desktop-item[data-kind="conjunction"] .sub-box').forEach(sub => {
            sub.classList.toggle('focus-target', isFocusArmed && !isInSplitOverview);
        });
        if (isInSplitOverview) {
            [0, 1].forEach(idx => {
                const branchDesktop = document.getElementById(`assumptionsColumn-${idx}`);
                if (!branchDesktop) return;
                const canFocusBranch = isFocusArmed && !topFrame.solvedBranches.has(idx);
                branchDesktop.querySelectorAll('.desktop-item').forEach(itemEl => {
                    itemEl.classList.toggle('focus-target', canFocusBranch);
                    itemEl.setAttribute('draggable', 'false');
                    itemEl.ondragstart = (ev) => ev.preventDefault();
                });
                document.getElementById(`exitDoor-${idx}`)?.classList.remove('focus-target');
            });
        }

        const isSplitArmed = Model.state.armedSpell === 'split' && !Model.isSpellDisabled('split');
        const isCleaveArmed = Model.state.armedSpell === 'cleave' && !Model.isSpellDisabled('cleave');
        const isClaimArmed = Model.state.armedSpell === 'claim' && !Model.isSpellDisabled('claim');
        document.querySelectorAll('.desktop-space .nested-container.desktop-item[data-kind="disjunction"]').forEach(disj => {
            disj.classList.toggle('split-target', isSplitArmed);
        });

        const isReformulateArmed = Model.state.armedSpell === 'reformulate' && !Model.isSpellDisabled('reformulate');
        const reformulateTarget = isReformulateArmed ? Model.state.reformulateTarget : null;
        const reformulateSig = `${isReformulateArmed}:${reformulateTarget || ''}`;
        if (this._lastReformulateRenderSig !== reformulateSig) {
            this._lastReformulateRenderSig = reformulateSig;
            if (Model.state.activeDeployedPotion) {
                this.renderDeployedPotion(Model.state.activeDeployedPotion);
                this.renderPotionBindings();
            }
            if (Model.state.currentLevelId) {
                this.renderLevelHeader(Model.state.currentLevelId);
            }
        }
        const activePotionDef = Model.getActivePotionDef();
        const hasUnboundPotionVars = Boolean(
            activePotionDef &&
            Controller.arePotionPremisesSatisfied(activePotionDef) &&
            Model.hasUnboundConclusionVars(activePotionDef.conclusion)
        );
        this.setFloorNamesInteractive(hasUnboundPotionVars || isCleaveArmed || isClaimArmed);

        const defsLegend = document.getElementById('floorDefinitionsLegend');
        if (defsLegend) {
            defsLegend.classList.toggle('defs-active', isClarifyArmed);
            defsLegend.querySelectorAll('.floor-name-tag').forEach(tag => {
                const isSelected = Boolean(selectedClarifyDef && tag.dataset.defId === selectedClarifyDef);
                tag.classList.toggle('split-target', isClarifyArmed && !isSelected);
                tag.classList.toggle('is-selected', isSelected);
                tag.style.cursor = isClarifyArmed ? 'pointer' : '';
                tag.style.pointerEvents = isClarifyArmed ? 'auto' : '';
            });
        }

        document.querySelectorAll('#floorLegendStack .floor-lexicon-row .floor-name-tag').forEach(tag => {
            const name = tag.dataset.name;
            const isCustomDef = Boolean(name && Model.state.definitions && Object.prototype.hasOwnProperty.call(Model.state.definitions, name));
            const isClarifyNameSelectable = isClarifyArmed && isCustomDef;
            const isSelected = Boolean(isClarifyNameSelectable && selectedClarifyDef === `custom:${name}`);
            const clickable = isCleaveArmed || isClaimArmed || isClarifyNameSelectable;
            tag.classList.toggle('split-target', (isCleaveArmed || isClaimArmed || isClarifyNameSelectable) && !isSelected);
            tag.classList.toggle('is-selected', isSelected);
            tag.style.cursor = clickable ? 'pointer' : '';
            tag.style.pointerEvents = clickable ? 'auto' : '';
        });

        const pendingSplit = Boolean(Controller.pendingDisjunctionSplit);
        document.querySelectorAll('#exitDoorsContainer .door-column').forEach(col => {
            col.classList.toggle('split-door-choice', pendingSplit);
        });

        //substitute spell updates
        const isSubArmed = Model.state.armedSpell === 'substitute' && !Model.isSpellDisabled('substitute');
        const subState = isSubArmed ? Model.state.substituteState : null;
        const subDir = subState ? Model.getActiveSubstituteDirection(subState) : null;
        if (subDir) this.ensureSubstituteStyles();

        document.querySelectorAll('.desktop-space .desktop-item').forEach(box => {
            const item = Model.findItemById(box.dataset.itemId);
            if (!item) return;
            const isSubSource = isSubArmed && (!subState || subState.sourceItemId !== item.id) && Boolean(Model.getSubstituteRule(item.expr));
            const isSubSelected = Boolean(subState && subState.sourceItemId === item.id);
            const isSubTarget = Boolean(
                subState &&
                subState.sourceItemId !== item.id &&
                Model.collectRewriteOccurrences(item.expr, subDir).length > 0
            );
            const isWholeItemMatch = Boolean(isSubTarget && item && Model.matchesRewriteTarget(Model.parseExpr(item.expr), subDir));
            box.classList.toggle('sub-source-eligible', isSubSource);
            box.classList.toggle('sub-source-selected', isSubSelected);
            box.classList.toggle('sub-target-eligible', isSubTarget);
            box.classList.toggle('sub-whole-match', isWholeItemMatch);
            this.highlightSubstituteSubformulas(box, isSubTarget ? subDir : null);
        });

        const goalSubMatch = Boolean(!isInConjLayer && !isInDisjLayer && subState && subDir && Model.collectRewriteOccurrences(currentGoal, subDir).length > 0);
        const isWholeGoalMatch = Boolean(goalSubMatch && Model.matchesRewriteTarget(Model.parseExpr(currentGoal), subDir));
        if (goalDisplay) {
            goalDisplay.classList.toggle('sub-target-eligible', goalSubMatch);
            goalDisplay.classList.toggle('sub-whole-match', isWholeGoalMatch);
            this.highlightSubstituteSubformulas(goalDisplay, goalSubMatch ? subDir : null);
        }
        [0, 1].forEach(idx => {
            const branchGoal = document.getElementById(`goalDisplay-${idx}`);
            if (!branchGoal) return;
            branchGoal.classList.toggle('sub-target-eligible', goalSubMatch);
            branchGoal.classList.toggle('sub-whole-match', isWholeGoalMatch);
            this.highlightSubstituteSubformulas(branchGoal, goalSubMatch ? subDir : null);
        });
        document.querySelectorAll('#goalDisplay .subgoal-chip').forEach(chip => {
            const idx = Number(chip.dataset.subgoalIdx);
            const subExpr = isInConjLayer ? topFrame.goals[idx] : null;
            const chipSubMatch = Boolean(isInConjLayer && subState && subDir && subExpr && !topFrame.solvedGoals.has(subExpr) && Model.collectRewriteOccurrences(subExpr, subDir).length > 0);
            const isWholeChipMatch = Boolean(chipSubMatch && Model.matchesRewriteTarget(Model.parseExpr(subExpr), subDir));
            chip.classList.toggle('sub-target-eligible', chipSubMatch);
            chip.classList.toggle('sub-whole-match', isWholeChipMatch);
            this.highlightSubstituteSubformulas(chip, chipSubMatch ? subDir : null);
        });
        [0, 1].forEach(idx => {
            const disjLintel = document.getElementById(`disjGoalDisplay-${idx}`);
            if (!disjLintel) return;
            const subExpr = isInDisjLayer ? topFrame.goals[idx] : null;
            const disjSubMatch = Boolean(isInDisjLayer && subState && subDir && subExpr && !topFrame.solvedGoals.has(subExpr) && Model.collectRewriteOccurrences(subExpr, subDir).length > 0);
            const isWholeDisjMatch = Boolean(disjSubMatch && Model.matchesRewriteTarget(Model.parseExpr(subExpr), subDir));
            disjLintel.classList.toggle('sub-target-eligible', disjSubMatch);
            disjLintel.classList.toggle('sub-whole-match', isWholeDisjMatch);
            this.highlightSubstituteSubformulas(disjLintel, disjSubMatch ? subDir : null);
        });
    },

    formatInnerSanctumGoal(goalExpr) {
        if (!goalExpr) return '';
        const ast = Model.parseExpr(goalExpr);
        if (!ast) return `prove ${goalExpr}`;

        const formatOperand = (node) => {
            const text = Model.formatExpr(node);
            return ['conjunction', 'disjunction', 'implication', 'biimplication'].includes(node.kind)
                ? `(${text})`
                : text;
        };

        if (ast.kind === 'conjunction') {
            return `prove ${formatOperand(ast.left)} and ${formatOperand(ast.right)}`;
        }
        if (ast.kind === 'disjunction') {
            return `prove ${formatOperand(ast.left)} or ${formatOperand(ast.right)}`;
        }
        return `prove ${Model.formatExpr(ast)}`;
    },

    resolveHint(hintOrId, params = {}) {
        if (!hintOrId) return '';
        const entry = DATA.HINTS?.[hintOrId];
        if (typeof entry === 'function') {
            const resolved = entry(params);
            if (params?.goal && typeof resolved === 'string' && /^Inner sanctum:\s*prove\b/i.test(resolved)) {
                return `Inner sanctum: ${this.formatInnerSanctumGoal(params.goal)}.`;
            }
            return resolved;
        }
        if (typeof entry === 'string') return entry;
        const text = String(hintOrId);
        const match = text.match(/^Inner sanctum:\s*prove\s+(.+?)\.?$/i);
        if (match) {
            return `Inner sanctum: ${this.formatInnerSanctumGoal(match[1])}.`;
        }
        return text;
    },

    buildHintPagerHTML(total, activeIdx) {
        if (total <= 1) return '';
        return `
            <div class="level-hint-pager" onclick="event.stopPropagation()">
                <span class="level-hint-counter">${activeIdx + 1}/${total}</span>
                <button type="button" class="level-hint-next-btn" onclick="View.cycleHint(event)" title="Next hint" aria-label="Next hint">▸</button>
            </div>
        `;
    },

    syncHintPager(stack) {
        if (!stack) return;
        const items = Array.from(stack.querySelectorAll('.level-hint'));
        const existingPager = stack.querySelector('.level-hint-pager');
        if (existingPager) existingPager.remove();

        if (items.length === 0) {
            delete stack.dataset.hintIndex;
            return;
        }

        let idx = Number.parseInt(stack.dataset.hintIndex ?? '0', 10);
        if (!Number.isFinite(idx) || idx < 0 || idx >= items.length) {
            idx = 0;
        }
        stack.dataset.hintIndex = String(idx);

        items.forEach((el, i) => {
            el.classList.toggle('is-active-hint', i === idx);
        });

        if (items.length > 1) {
            stack.insertAdjacentHTML('beforeend', this.buildHintPagerHTML(items.length, idx));
        }
    },

    cycleHint(event) {
        if (event) event.stopPropagation();
        const stack = document.getElementById('levelHintsStack') || document.querySelector('.level-hints-stack');
        if (!stack) return;
        const items = Array.from(stack.querySelectorAll('.level-hint'));
        if (items.length <= 1) return;

        const cur = Number.parseInt(stack.dataset.hintIndex ?? '0', 10) || 0;
        const nextIdx = (cur + 1) % items.length;
        stack.dataset.hintIndex = String(nextIdx);
        this.syncHintPager(stack);

        const activeEl = items[nextIdx];
        if (activeEl) {
            activeEl.classList.remove('pop-anim');
            void activeEl.offsetWidth;
            activeEl.classList.add('pop-anim');
        }
    },

    renderHintStackHTML(hints = []) {
        const itemsHTML = hints
            .map((h, idx) => {
                const entry = typeof h === 'string'
                    ? (DATA.HINTS?.[h] ? { id: h, text: this.resolveHint(h), solved: false } : { text: h, solved: false })
                    : { ...h, text: h.text ?? this.resolveHint(h.id, h.params) };
                const solvedCls = entry.solved ? ' solved' : '';
                const activeCls = idx === 0 ? ' is-active-hint' : '';
                const idAttr = entry.id ? ` data-hint-id="${entry.id}"` : '';
                return `<div class="level-hint${solvedCls}${activeCls} pop-anim"${idAttr}>${entry.text}</div>`;
            })
            .join('');
        const pagerHTML = this.buildHintPagerHTML(hints.length, 0);
        return `<div class="level-hints-stack" id="levelHintsStack" data-hint-index="0">${itemsHTML}${pagerHTML}</div>`;
    },

    ensureHintStack() {
        const legendStack = document.getElementById('floorLegendStack');
        const host = legendStack || document.getElementById('innerWorld') || document.getElementById('assumptionsColumn');
        if (!host) return null;
        let stack = host.querySelector('.level-hints-stack');
        if (!stack) {
            stack = document.createElement('div');
            stack.className = 'level-hints-stack';
            stack.id = 'levelHintsStack';
            stack.dataset.hintIndex = '0';
            if (legendStack) legendStack.insertAdjacentElement('afterbegin', stack);
            else host.insertAdjacentElement('afterbegin', stack);
        }
        return stack;
    },

    clearHint(hintId = null) {
        const stack = document.getElementById('levelHintsStack') || document.querySelector('.level-hints-stack');
        if (!stack) return;
        if (hintId) {
            const target = stack.querySelector(`.level-hint[data-hint-id="${hintId}"]`);
            if (target && !target.classList.contains('solved')) target.remove();
            this.syncHintPager(stack);
            return;
        }
        stack.querySelectorAll('.level-hint:not(.solved)').forEach(el => el.remove());
        stack.dataset.hintIndex = '0';
        this.syncHintPager(stack);
    },

    addHint(textOrId, { id = null, solved = false, params = {} } = {}) {
        const stack = this.ensureHintStack();
        if (!stack) return;
        const resolvedId = id || (DATA.HINTS?.[textOrId] ? textOrId : null);
        const text = this.resolveHint(textOrId, params);
        if (!text) return;
        let hintEl = resolvedId ? stack.querySelector(`.level-hint[data-hint-id="${resolvedId}"]`) : null;
        if (!hintEl) {
            hintEl = document.createElement('div');
            hintEl.className = 'level-hint';
            if (resolvedId) hintEl.dataset.hintId = resolvedId;
            stack.appendChild(hintEl);
        }
        hintEl.innerText = text;
        hintEl.classList.toggle('solved', Boolean(solved));

        const items = Array.from(stack.querySelectorAll('.level-hint'));
        const targetIdx = items.indexOf(hintEl);
        if (targetIdx >= 0) {
            stack.dataset.hintIndex = String(targetIdx);
        }
        this.syncHintPager(stack);

        hintEl.classList.remove('pop-anim');
        void hintEl.offsetWidth;
        hintEl.classList.add('pop-anim');
    },

    setHintById(hintId, { solved = false, params = {} } = {}) {
        this.clearHint();
        this.addHint(hintId, { id: hintId, solved, params });
    },

    setHintText(text, solved = false) {
        this.clearHint();
        this.addHint(text, { solved });
    },

    setHints(hints = []) {
        const stack = this.ensureHintStack();
        if (!stack) return;
        stack.innerHTML = '';
        hints.forEach(h => {
            if (typeof h === 'string') this.addHint(h);
            else this.addHint(h.text ?? h.id, { id: h.id || null, solved: Boolean(h.solved), params: h.params || {} });
        });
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

    renderFolderBreadcrumbHTML({ kind, activeFolder, allTabs, isUnread, onBackFn }) {
        const activeLabel = DATA.DUNGEONS[activeFolder]?.shortTitle || `Ch. ${activeFolder}`;
        const hasOtherUnread = allTabs.some(dId => dId !== activeFolder && isUnread?.(dId));
        return `
            <button type="button"
                    class="folder-nav-back ${kind}-folder-nav${hasOtherUnread ? ' has-unread' : ''}"
                    onclick="${onBackFn}"
                    title="Back to all chapters">
                <span class="folder-nav-chevron">‹</span>
                <span class="folder-nav-current-label">📂 ${activeLabel}</span>
            </button>
        `;
    },

    renderFolderDirectoryHTML({ kind, currentDungeon, allTabs, isUnread, onSelectFn }) {
        const rowsHTML = allTabs.map(dId => {
            const label = DATA.DUNGEONS[dId]?.shortTitle || `Ch. ${dId}`;
            const isCurrent = Number(dId) === Number(currentDungeon);
            const unreadCls = isUnread?.(dId) ? ' has-unread' : '';
            return `
                <button type="button"
                        class="folder-dir-item${isCurrent ? ' current' : ''}${unreadCls}"
                        onclick="${onSelectFn}(${dId})">
                    <span class="folder-dir-name">📁 ${label}</span>
                    <span class="folder-dir-arrow">›</span>
                </button>
            `;
        }).join('');

        return `
            <div class="folder-dir-list ${kind}-folder-dir">
                <div class="folder-dir-header">Chapters</div>
                ${rowsHTML}
            </div>
        `;
    },

    openCodexFolder(dungeonId = 'root') {
        Model.state.activeCodexFolder = dungeonId;
        this._selectedCodexItem = null;
        const popover = document.getElementById('codexPopover');
        if (popover) popover.classList.add('hidden');
        this.renderCodexSidebar();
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

        const currentDungeon = Model.state.currentDungeon || 1;
        const folderCounts = new Map();
        const folderUnread = new Set();

        const recordEntryFolder = (dId, unlockedItem) => {
            if (!unlockedItem) return;
            const key = Number(dId || 1);
            folderCounts.set(key, (folderCounts.get(key) || 0) + 1);
            if (unlockedItem.unread) folderUnread.add(key);
        };

        DATA.CODEX_CATEGORIES.forEach(cat => {
            (DATA.CODEX[cat.id] || []).forEach(base => {
                const baseDungeon = base.dungeon ?? 1;
                if (Array.isArray(base.subcases)) {
                    recordEntryFolder(baseDungeon, Model.state.unlockedCodex.get(base.id));
                    base.subcases.forEach(s => {
                        recordEntryFolder(s.dungeon ?? baseDungeon, Model.state.unlockedCodex.get(s.id));
                    });
                } else {
                    recordEntryFolder(baseDungeon, Model.state.unlockedCodex.get(base.id));
                }
            });
        });

        const folderIds = [...folderCounts.keys()].sort((a, b) => b - a);
        const registeredPrev = Object.keys(DATA.DUNGEONS || {})
            .map(Number)
            .filter(dId => Number.isFinite(dId) && dId <= Number(currentDungeon));
        const allTabs = Array.from(new Set([Number(currentDungeon), ...registeredPrev, ...folderIds])).sort((a, b) => b - a);
        const rawActive = Model.state.activeCodexFolder ?? currentDungeon;
        const hasMultipleFolders = allTabs.length > 1 || Number(currentDungeon) > 1;

        if (hasMultipleFolders && rawActive === 'root') {
            codexSlots.innerHTML = this.renderFolderDirectoryHTML({
                kind: 'codex',
                currentDungeon,
                allTabs,
                isUnread: (dId) => folderUnread.has(dId),
                onSelectFn: 'View.openCodexFolder'
            });
            this.updateCodexBadge();
            this.switchSidebarTab(this._sidebarTab || 'grimoire');
            return;
        }

        const activeFolder = Number(rawActive === 'root' ? currentDungeon : rawActive);

        let folderBarHTML = '';
        if (hasMultipleFolders) {
            folderBarHTML = this.renderFolderBreadcrumbHTML({
                kind: 'codex',
                activeFolder,
                allTabs,
                isUnread: (dId) => folderUnread.has(dId),
                onBackFn: "View.openCodexFolder('root')"
            });
        }

        const sectionsHTML = DATA.CODEX_CATEGORIES.map(cat => {
            const blocks = (DATA.CODEX[cat.id] || []).map(base => {
                const baseDungeon = Number(base.dungeon ?? 1);
                if (Array.isArray(base.subcases)) {
                    const parentItem = baseDungeon === activeFolder ? Model.state.unlockedCodex.get(base.id) : null;
                    const unlockedSubs = base.subcases
                        .filter(s => Number(s.dungeon ?? baseDungeon) === activeFolder)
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
                if (baseDungeon !== activeFolder) return '';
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

        const emptyMsg = folderBarHTML
            ? `<div class="codex-empty-msg">No Field Guide entries in this chapter yet.</div>`
            : `<div class="codex-empty-msg">The Field Guide is empty.</div>`;

        codexSlots.innerHTML = `${folderBarHTML}${sectionsHTML || emptyMsg}`;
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

            const firstDungeon = items[0]?.entry?.dungeon;
            if (firstDungeon != null) {
                Model.state.activeCodexFolder = firstDungeon;
            }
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

    isEtchPickerActive() {
        return Boolean(Controller.etchPicking && !Controller.etchStageOpen);
    },

    refreshEtchPickTargets() {
        const container = document.getElementById('gameContainer');
        if (container) {
            container.classList.toggle('etch-picking-active', this.isEtchPickerActive());
        }
        document.getElementById('etchPickerBanner')?.remove();
        this.refreshLevelNamesLegend();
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
                if (bDesktop) this.renderWorkspaceItems(bDesktop, Model.getActiveItems(bIdx), { preservePositions: true });
            });
        } else {
            const desktop = document.getElementById('assumptionsColumn');
            if (desktop) this.renderWorkspaceItems(desktop, Model.getActiveItems(), { preservePositions: true });
        }
        if (container && topFrame && Array.isArray(topFrame.outerItems)) {
            this.renderBezelAssumptions(container, topFrame.outerItems, Model.state.proofStack.length, topFrame.goal);
        }
        if (!this.isEtchPickerActive() && container) {
            Array.from(container.querySelectorAll('.etch-pickable')).reverse().forEach(el => {
                el.replaceWith(...el.childNodes);
            });
        }
    },

    showEtchPickModal(pending, preserveFocus = false) {
        if (!pending) {
            this.dismissEtchPickModal();
            return;
        }
        const esc = (s) => String(s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');

        const alreadyInLexicon = Model.getLevelNames().some(ex => Model.exprEquals(ex, pending.expr));
        let errorMsg = '';
        if (pending.useName) {
            const check = Model.validateDefinitionName((pending.customName || '').trim());
            if (!check.ok) errorMsg = check.error;
        } else if (alreadyInLexicon) {
            errorMsg = 'Already in Lexicon (check Name to alias).';
        }
        const canConfirm = !errorMsg;

        let modal = document.getElementById('etchPickModal');
        if (preserveFocus && modal && modal.querySelector('#etchPickNameInput')) {
            const errEl = modal.querySelector('.etch-pick-error');
            const btn = modal.querySelector('#etchPickConfirmBtn');
            if (errEl) errEl.textContent = errorMsg;
            if (btn) btn.disabled = !canConfirm;
            return;
        }

        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'etchPickModal';
            modal.className = 'modal-backdrop etch-pick-backdrop';
            modal.addEventListener('click', (ev) => {
                if (ev.target === modal) Controller.closeEtchPickModal();
            });
            document.body.appendChild(modal);
        }

        const formulaHTML = typeof this.renderFormulaHTML === 'function'
            ? this.renderFormulaHTML(pending.ast)
            : esc(pending.expr);

        modal.innerHTML = `
            <div class="modal-card etch-pick-card pop-anim" role="dialog" aria-modal="true" aria-label="Etch Proposition">
                <div class="etch-pick-header">
                    <h3>Etch Proposition</h3>
                    <button type="button" class="etch-pick-close" title="Cancel" onclick="Controller.closeEtchPickModal()">×</button>
                </div>
                <div class="etch-pick-preview">${formulaHTML}</div>
                <div class="etch-pick-name-row">
                    <label class="etch-pick-name-toggle">
                        <input type="checkbox" ${pending.useName ? 'checked' : ''} onchange="Controller.toggleEtchPickName(this.checked)" />
                        <span>Name</span>
                    </label>
                    ${pending.useName ? `
                        <input type="text" id="etchPickNameInput" class="etch-pick-name-input" maxlength="8"
                               value="${esc(pending.customName || '')}"
                               oninput="Controller.updateEtchPickNameInput(this.value)" />
                    ` : ''}
                </div>
                <div class="etch-pick-error">${esc(errorMsg)}</div>
                <div class="modal-actions">
                    <button type="button" class="btn-secondary" onclick="Controller.closeEtchPickModal()">Cancel</button>
                    <button type="button" class="btn-primary" id="etchPickConfirmBtn"
                            onclick="Controller.confirmEtchPickModal()" ${canConfirm ? '' : 'disabled'}>Etch</button>
                </div>
            </div>
        `;

        if (pending.useName) {
            const input = modal.querySelector('#etchPickNameInput');
            input?.focus();
            input?.select();
        }
    },

    dismissEtchPickModal() {
        document.getElementById('etchPickModal')?.remove();
    },

    showEtchStage() {
        this.dismissEtchStage();
        const host = document.getElementById('assumptionsColumn') || document.getElementById('gameContainer');
        if (!host) return;

        const isD2 = typeof Model2 !== 'undefined' && Model2.isActive();
        const lexData = isD2
            ? Model2.getLexiconData()
            : {
                locals: Model.getLevelNames().filter(n => n !== 'True' && n !== 'False' && !(Model.state.etchedPropositions || []).includes(n)).map(expr => ({ expr })),
                primitives: ['True', 'False'].map(expr => ({ expr })),
                etched: (Model.state.etchedPropositions || []).map(expr => ({ expr }))
            };
        const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        const jsArg = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

        const ops = ['¬', '∧', '∨', '→', '⇔'];
        const opsHTML = ops.map(sym =>
            `<div class="scribe-op-chip" draggable="true"
                  ondragstart="Controller.dragScribeOp(event, '${sym}')"
                  ondragend="Controller.endScribeDrag()"
                  onclick="Controller.spawnScribeOp('${sym}')">${sym}</div>`
        ).join('');

        const renderLexRow = (label, items, cls = '') => {
            if (!items || !items.length) return '';
            const chips = items.map(it => {
                const expr = typeof it === 'string' ? it : it.expr;
                return `<span class="scribe-lex-chip ${cls}" draggable="true"
                              ondragstart="Controller.dragScribeLexicon(event, '${jsArg(expr)}')"
                              ondragend="Controller.endScribeDrag()">${esc(expr)}</span>`;
            }).join('');
            return `<div class="scribe-lex-row"><span class="scribe-lex-label">${label}</span><div class="scribe-lex-chips">${chips}</div></div>`;
        };

        const stage = document.createElement('div');
        stage.id = 'etchScribingStage';
        stage.className = `etch-scribing-stage pop-anim${host.id === 'gameContainer' ? ' fallback-overlay' : ''}`;
        stage.innerHTML = `
            <div class="scribe-header">
                <span class="scribe-title">📜 Parchment</span>
                <div class="scribe-header-actions">
                    <button type="button" class="scribe-secondary-btn" onclick="Controller.startEtchPicker()">Back</button>
                </div>
            </div>
            <div class="scribe-body">
                <div class="scribe-workspace">
                    <div class="scribe-ops-bar">
                        <span class="scribe-bar-label">OPS</span>
                        <div class="scribe-ops-list">${opsHTML}</div>
                    </div>
                    <div class="scribe-canvas" id="scribeCanvas"
                         ondragover="Controller.allowScribeDrop(event)"
                         ondragleave="Controller.leaveScribeDrop(event)"
                         ondrop="Controller.dropOnScribeCanvas(event)"></div>
                    <div class="scribe-lexicon-bar">
                        ${renderLexRow('LOCAL', lexData.locals, 'is-local')}
                        ${renderLexRow('PRIMITIVES', lexData.primitives, 'is-const')}
                        ${renderLexRow('ETCHED', lexData.etched, 'is-etched')}
                    </div>
                </div>
                <div class="scribe-basket" id="scribeBasket"
                     ondragover="Controller.allowScribeDrop(event)"
                     ondragleave="Controller.leaveScribeDrop(event)"
                     ondrop="Controller.dropOnScribeBasket(event)">
                    <div class="scribe-basket-header">
                        <span>📝 Final drafts</span>
                        <span class="scribe-basket-count" id="scribeBasketCount">0</span>
                    </div>
                    <div class="scribe-basket-error" id="scribeBasketError"></div>
                    <div class="scribe-basket-list" id="scribeBasketList"></div>
                    <div class="scribe-basket-footer">
                        <button type="button" class="story-intro-btn scribe-conjure-btn" id="scribeConjureBtn"
                                onclick="Controller.conjureScribeBasket()" disabled>✨ Etch</button>
                    </div>
                </div>
            </div>
        `;

        host.appendChild(stage);
        this.renderScribeCanvas();
        this.renderScribeBasket();
    },

    dismissEtchStage() {
        document.getElementById('etchScribingStage')?.remove();
        document.getElementById('etchModal')?.remove();
        this.dismissEtchPickModal();
    },

    dismissEtchModal() {
        this.dismissEtchStage();
    },

    renderScribeAstHTML(ast, blockId, path = '', isNested = false) {
        const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        if (!ast || ast.kind === 'wildcard') {
            const label = ast?.label || '?';
            return `<span class="scribe-wildcard-slot"
                          ondragover="Controller.allowScribeDrop(event)"
                          ondragleave="Controller.leaveScribeDrop(event)"
                          ondrop="Controller.dropOnScribeWildcard(event, '${blockId}', '${path}')">${esc(label)}</span>`;
        }
        const resetBtn = path
            ? `<button type="button" class="scribe-slot-clear" title="Reset to ?" onclick="Controller.clearScribeSlot(event, '${blockId}', '${path}')">×</button>`
            : '';

        if (ast.kind === 'atom' || ast.kind === 'const') {
            const val = ast.kind === 'const' ? ast.val : ast.name;
            return `<span class="scribe-filled-atom${ast.kind === 'const' ? ' is-const' : ''}">${esc(val)}${resetBtn}</span>`;
        }
        if (ast.kind === 'negation') {
            const childPath = path ? `${path}.o` : 'o';
            return `<span class="scribe-node-group is-neg"><span class="scribe-op-sym">¬</span>${this.renderScribeAstHTML(ast.operand, blockId, childPath, true)}${resetBtn}</span>`;
        }
        const opMap = { conjunction: '∧', disjunction: '∨', implication: '→', biimplication: '⇔' };
        const sym = opMap[ast.kind] || '?';
        const lPath = path ? `${path}.l` : 'l';
        const rPath = path ? `${path}.r` : 'r';
        const inner = `${this.renderScribeAstHTML(ast.left, blockId, lPath, true)}<span class="scribe-op-sym">${sym}</span>${this.renderScribeAstHTML(ast.right, blockId, rPath, true)}`;
        return `<span class="scribe-node-group${isNested ? ' is-nested' : ''}">${inner}${resetBtn}</span>`;
    },

    renderScribeCanvas() {
        const canvas = document.getElementById('scribeCanvas');
        if (!canvas) return;
        const blocks = Controller.scribeBlocks || [];
        if (!blocks.length) {
            canvas.innerHTML = '';
            return;
        }
        canvas.innerHTML = blocks.map(blk => {
            const incomplete = Controller.scribeAstHasWildcards(blk.ast);
            const cls = `scribe-block ${incomplete ? 'has-wildcards' : 'is-complete'}`;
            return `
                <div class="${cls}" data-block-id="${blk.id}" style="left:${blk.x}px; top:${blk.y}px;"
                     draggable="true"
                     ondragstart="Controller.dragScribeBlock(event, '${blk.id}')"
                     ondragend="Controller.endScribeDrag()">
                    <div class="scribe-block-content">${this.renderScribeAstHTML(blk.ast, blk.id)}</div>
                    <button type="button" class="scribe-block-delete" title="Remove block" onclick="Controller.deleteScribeBlock(event, '${blk.id}')">×</button>
                </div>
            `;
        }).join('');
        this.clampScribeBlocksToCanvas(canvas);
    },

    clampScribeBlocksToCanvas(canvas) {
        if (!canvas) return;
        const blocks = Controller.scribeBlocks || [];
        const cw = canvas.clientWidth;
        const ch = canvas.clientHeight;
        if (!cw || !ch) return;
        const pad = 8;
        canvas.querySelectorAll('.scribe-block[data-block-id]').forEach(el => {
            const blk = blocks.find(b => b.id === el.dataset.blockId);
            if (!blk) return;
            const bw = el.offsetWidth;
            const bh = el.offsetHeight;
            const maxX = Math.max(pad, cw - bw - pad);
            const maxY = Math.max(pad, ch - bh - pad);
            const nx = Math.min(Math.max(pad, blk.x), maxX);
            const ny = Math.min(Math.max(pad, blk.y), maxY);
            if (nx !== blk.x || ny !== blk.y) {
                blk.x = nx;
                blk.y = ny;
                el.style.left = `${nx}px`;
                el.style.top = `${ny}px`;
            }
        });
    },

    renderScribeBasket() {
        const listEl = document.getElementById('scribeBasketList');
        const countEl = document.getElementById('scribeBasketCount');
        if (!listEl) return;
        const items = Controller.scribeBasket || [];
        if (countEl) countEl.textContent = String(items.length);

        const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        if (!items.length) {
            listEl.innerHTML = '';
            this.updateScribeBasketValidation();
            return;
        }

        listEl.innerHTML = items.map(item => `
            <div class="scribe-basket-card" data-basket-id="${item.id}">
                <div class="scribe-basket-card-top">
                    <span class="scribe-basket-expr">${esc(item.expr)}</span>
                    <button type="button" class="scribe-basket-remove" title="Remove" onclick="Controller.removeScribeBasketItem('${item.id}')">×</button>
                </div>
                <div class="scribe-basket-name-row">
                    <label class="scribe-basket-name-toggle">
                        <input type="checkbox" ${item.useName ? 'checked' : ''} onchange="Controller.toggleScribeBasketName('${item.id}', this.checked)" />
                        <span>Name</span>
                    </label>
                    ${item.useName ? `
                        <input type="text" class="scribe-basket-name-input" maxlength="8" value="${esc(item.customName)}"
                               oninput="Controller.updateScribeBasketName('${item.id}', this.value)" />
                    ` : ''}
                </div>
                <div class="scribe-basket-card-err" id="basketErr-${item.id}"></div>
            </div>
        `).join('');

        this.updateScribeBasketValidation();
    },

    updateScribeBasketValidation() {
        const items = Controller.scribeBasket || [];
        const btn = document.getElementById('scribeConjureBtn');
        const existingNames = Model.getLevelNames();
        const usedNames = new Set();
        const usedUnnamed = new Set();
        let allValid = items.length > 0;

        items.forEach(item => {
            const errEl = document.getElementById(`basketErr-${item.id}`);
            let err = '';
            if (item.useName) {
                const trimmed = (item.customName || '').trim();
                const check = Model.validateDefinitionName(trimmed);
                if (!check.ok) err = check.error;
                else if (usedNames.has(trimmed)) err = `Duplicate name '${trimmed}' in basket.`;
                else usedNames.add(trimmed);
            } else {
                if (existingNames.some(ex => Model.exprEquals(ex, item.expr))) {
                    err = 'Already in Lexicon (check Name to alias).';
                } else if (usedUnnamed.has(item.expr)) {
                    err = 'Duplicate in basket.';
                } else {
                    usedUnnamed.add(item.expr);
                }
            }
            if (errEl) errEl.textContent = err;
            if (err) allValid = false;
        });

        if (btn) {
            btn.disabled = !allValid;
            btn.textContent = items.length ? `✨ Etch (${items.length})` : '✨ Etch';
        }
        return allValid;
    },

    flashScribeBasketError(msg) {
        const basket = document.getElementById('scribeBasket');
        const errEl = document.getElementById('scribeBasketError');
        if (errEl) errEl.textContent = msg;
        if (basket) {
            basket.classList.remove('shake-error');
            void basket.offsetWidth;
            basket.classList.add('shake-error');
        }
        clearTimeout(this._scribeBasketErrTimer);
        this._scribeBasketErrTimer = setTimeout(() => {
            if (errEl) errEl.textContent = '';
            basket?.classList.remove('shake-error');
        }, 1600);
    },

    //substitute spell functions
    ensureSubstituteStyles() {},
    highlightSubstituteSubformulas() {},
    refreshSubstituteTargets() {
        const container = document.getElementById('gameContainer');
        const subDir = this.getActiveSubstituteDir();
        if (container) {
            container.classList.toggle('substitute-picking-active', Boolean(subDir));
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
                if (bDesktop) this.renderWorkspaceItems(bDesktop, Model.getActiveItems(bIdx), { preservePositions: true });
            });
        } else {
            const desktop = document.getElementById('assumptionsColumn');
            if (desktop) this.renderWorkspaceItems(desktop, Model.getActiveItems(), { preservePositions: true });
        }
        if (!subDir && container) {
            Array.from(container.querySelectorAll('.sub-pickable, .sub-scope')).reverse().forEach(el => {
                el.replaceWith(...el.childNodes);
            });
        }
        this.refreshSubstituteGrimoire();
        this.updateSpellAvailability();
    },

    refreshSubstituteGrimoire() {
        const slots = document.getElementById('potionSlots');
        if (!slots) return;

        const isSubArmed = Model.state.armedSpell === 'substitute' && !Model.isSpellDisabled('substitute');
        const enabled = isSubArmed && Model.isGrimoireSubstituteEnabled?.();

        // Clear previous divider and direction pills
        document.getElementById('subGrimoireDivider')?.remove();
        slots.querySelectorAll('.sub-grimoire-dir-pill').forEach(btn => btn.remove());

        const cards = Array.from(slots.querySelectorAll('.potion-card[data-potion]'));
        if (!enabled) {
            slots.classList.remove('sub-grimoire-active');
            cards.forEach(card => {
                card.classList.remove('sub-grimoire-match', 'sub-grimoire-selected', 'sub-grimoire-dimmed');
            });
            if (Array.isArray(this._subSavedPotionOrder) && this._subSavedPotionOrder.length > 0) {
                const byId = new Map(cards.map(c => [c.dataset.potion, c]));
                this._subSavedPotionOrder.forEach(id => {
                    const c = byId.get(id);
                    if (c) slots.appendChild(c);
                });
                this._subSavedPotionOrder = null;
            }
            return;
        }

        if (!this._subSavedPotionOrder) {
            this._subSavedPotionOrder = cards.map(c => c.dataset.potion);
        }
        slots.classList.add('sub-grimoire-active');

        const subState = Model.state.substituteState;
        const selectedPotionId = subState?.sourceKind === 'potion' ? subState.potionId : null;
        const matchingIds = new Set(Model.getMatchingIdentityPotions().map(m => m.potionId));

        const selectedCards = [];
        const matchingCards = [];
        const otherCards = [];

        cards.forEach(card => {
            const id = card.dataset.potion;
            const isSelected = id === selectedPotionId;
            const isMatch = matchingIds.has(id);
            card.classList.toggle('sub-grimoire-selected', isSelected);
            card.classList.toggle('sub-grimoire-match', !isSelected && isMatch);
            card.classList.toggle('sub-grimoire-dimmed', !isSelected && !isMatch);

            if (isSelected) selectedCards.push(card);
            else if (isMatch) matchingCards.push(card);
            else otherCards.push(card);
        });

        const floated = [...selectedCards, ...matchingCards];
        floated.forEach(c => slots.appendChild(c));
        if (floated.length > 0 && otherCards.length > 0) {
            const divider = document.createElement('div');
            divider.id = 'subGrimoireDivider';
            divider.className = 'sub-grimoire-divider';
            divider.innerHTML = '<span>Other Potions</span>';
            slots.appendChild(divider);
        }
        otherCards.forEach(c => slots.appendChild(c));

        if (selectedCards.length > 0 && subState) {
            const card = selectedCards[0];
            const canFlip = Boolean(subState.canForward && subState.canBackward);
            const dirGlyph = subState.reversed ? '⇐' : '⇒';
            const pill = document.createElement('button');
            pill.type = 'button';
            pill.className = `sub-dir-pill sub-grimoire-dir-pill${canFlip ? '' : ' sub-dir-locked'}`;
            pill.textContent = dirGlyph;
            pill.disabled = !canFlip;
            pill.title = canFlip
                ? 'Click to flip substitution direction'
                : 'Only this rewrite direction is valid (unbound wildcard in reverse)';
            pill.onclick = (ev) => Controller.handleSubstituteDirClick(ev);
            card.appendChild(pill);
        }
    },

    dismissSubstituteUI() {
        document.getElementById('substituteToolbar')?.remove();
        document.getElementById('substituteSelectModal')?.remove();
        this.refreshSubstituteTargets();
    },

    // --- Natural Language Proof Log Modal ---

    ensureProofLogStyles() {
        if (document.getElementById('proofLogStyles')) return;
        const style = document.createElement('style');
        style.id = 'proofLogStyles';
        style.textContent = `
            .proof-log-trigger-btn {
                pointer-events: auto;
                position: relative;
                z-index: 30;
                margin-left: 10px;
                padding: 4px 10px;
                border-radius: 999px;
                border: 1px solid rgba(196, 169, 120, 0.55);
                background: rgba(34, 28, 44, 0.78);
                color: #f3e6cc;
                font-size: 0.78rem;
                font-weight: 600;
                letter-spacing: 0.02em;
                cursor: pointer;
                transition: transform 0.14s ease, box-shadow 0.14s ease, background 0.14s ease;
                vertical-align: middle;
            }
            .proof-log-trigger-btn:hover {
                background: rgba(54, 43, 70, 0.94);
                transform: translateY(-1px);
            }
            .proof-log-trigger-btn.proof-log-ready {
                border-color: #00b894;
                box-shadow: 0 0 12px rgba(0, 184, 148, 0.45);
                color: #b8ffea;
            }
            .proof-log-backdrop {
                position: fixed;
                inset: 0;
                z-index: 2200;
                background: rgba(14, 11, 20, 0.68);
                backdrop-filter: blur(3px);
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 20px;
            }
            .proof-log-modal {
                width: min(680px, 92vw);
                max-height: 82vh;
                display: flex;
                flex-direction: column;
                background: linear-gradient(180deg, #fbf4e4 0%, #f3e6ca 100%);
                color: #2c2319;
                border: 2px solid #b89860;
                border-radius: 14px;
                box-shadow: 0 22px 54px rgba(0, 0, 0, 0.52);
                overflow: hidden;
                font-family: Georgia, 'Times New Roman', serif;
            }
            .proof-log-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                padding: 14px 18px;
                background: rgba(184, 152, 96, 0.18);
                border-bottom: 1px solid rgba(140, 108, 56, 0.3);
            }
            .proof-log-title {
                margin: 0;
                font-size: 1.05rem;
                font-weight: 700;
                color: #3a2a16;
            }
            .proof-log-actions {
                display: flex;
                align-items: center;
                gap: 8px;
            }
            .proof-log-action-btn {
                padding: 5px 11px;
                border-radius: 8px;
                border: 1px solid rgba(112, 84, 42, 0.42);
                background: #fff9ec;
                color: #3a2a16;
                font-family: system-ui, -apple-system, sans-serif;
                font-size: 0.78rem;
                font-weight: 600;
                cursor: pointer;
            }
            .proof-log-action-btn:hover {
                background: #f2e2be;
            }
            .proof-log-body {
                padding: 18px 22px;
                overflow-y: auto;
                line-height: 1.72;
                font-size: 0.98rem;
            }
            .proof-log-node {
                margin: 6px 0;
            }
            .proof-log-children {
                margin: 6px 0 8px 14px;
                padding-left: 14px;
                border-left: 2px solid rgba(140, 108, 56, 0.35);
            }
            .proof-log-line {
                margin: 5px 0;
            }
            .proof-log-line.proof-log-closing {
                margin-top: 8px;
                font-style: italic;
            }
            .proof-log-expr {
                display: inline-flex;
                align-items: center;
                gap: 3px;
                padding: 1px 7px;
                margin: 0 2px;
                border-radius: 6px;
                background: #231e30;
                color: #f5f1e8;
                border: 1px solid rgba(162, 155, 254, 0.35);
                font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
                font-size: 0.86em;
                font-style: normal;
                line-height: 1.35;
                vertical-align: baseline;
                white-space: nowrap;
            }
            .proof-log-expr .pl-op {
                font-weight: 700;
                margin: 0 2px;
            }
            .proof-log-expr .pl-paren {
                opacity: 0.65;
            }
            .proof-log-expr .pl-true {
                color: #55efc4;
                font-weight: 700;
            }
            .proof-log-expr .pl-false {
                color: #ff7675;
                font-weight: 700;
            }
            .proof-log-empty {
                color: #7c674a;
                font-style: italic;
                margin: 8px 0;
            }
        `;
        document.head.appendChild(style);
    },

    escapeProofLogHTML(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    },

    formatProofLogExprText(exprInput) {
        if (exprInput === null || exprInput === undefined) return '';
        if (typeof exprInput === 'string') {
            if (exprInput.includes('⊢')) return exprInput;
            try {
                return Model.formatExpr(Model.parseExpr(exprInput));
            } catch (_) {
                return exprInput;
            }
        }
        try {
            return Model.formatExpr(exprInput);
        } catch (_) {
            return String(exprInput);
        }
    },

    renderProofLogAstInnerHTML(ast, nested = false) {
        if (!ast) return '';
        if (ast.kind === 'const') {
            const cls = ast.val === 'True' ? 'pl-true' : ast.val === 'False' ? 'pl-false' : '';
            return cls ? `<span class="${cls}">${this.escapeProofLogHTML(ast.val)}</span>` : this.escapeProofLogHTML(ast.val);
        }
        if (ast.kind === 'atom') {
            return this.escapeProofLogHTML(ast.name);
        }
        if (ast.kind === 'negation') {
            return `<span class="pl-op" style="color:#ff7675;">¬</span>${this.renderProofLogAstInnerHTML(ast.operand, true)}`;
        }
        if (ast.kind === 'implication' || ast.kind === 'conjunction' || ast.kind === 'disjunction' || ast.kind === 'biimplication') {
            const opMap = {
                implication: ['→', '#a29bfe'],
                conjunction: ['∧', '#00b894'],
                disjunction: ['∨', '#fdcb6e'],
                biimplication: ['⇔', '#74b9ff']
            };
            const [sym, color] = opMap[ast.kind];
            const inner = `${this.renderProofLogAstInnerHTML(ast.left, true)}<span class="pl-op" style="color:${color};">${sym}</span>${this.renderProofLogAstInnerHTML(ast.right, true)}`;
            return nested ? `<span class="pl-paren">(</span>${inner}<span class="pl-paren">)</span>` : inner;
        }
        return this.escapeProofLogHTML(Model.formatExpr(ast));
    },

    renderProofLogExprHTML(exprInput) {
        if (typeof exprInput === 'string' && exprInput.includes('⊢')) {
            const [lhs, rhs] = exprInput.split('⊢');
            const lhsParts = lhs.split(',').map(s => s.trim()).filter(Boolean);
            const lhsHTML = lhsParts.map(p => {
                try { return this.renderProofLogAstInnerHTML(Model.parseExpr(p), false); }
                catch (_) { return this.escapeProofLogHTML(p); }
            }).join('<span class="pl-paren">, </span>');
            let rhsHTML = '';
            try { rhsHTML = this.renderProofLogAstInnerHTML(Model.parseExpr(rhs.trim()), false); }
            catch (_) { rhsHTML = this.escapeProofLogHTML(rhs.trim()); }
            return `<span class="proof-log-expr">${lhsHTML}<span class="pl-op" style="color:#ffeaa7;">⊢</span>${rhsHTML}</span>`;
        }
        try {
            const ast = typeof exprInput === 'string' ? Model.parseExpr(exprInput) : exprInput;
            const displayed = typeof Model.buildDisplayedAst === 'function' ? Model.buildDisplayedAst(ast) : ast;
            return `<span class="proof-log-expr">${this.renderProofLogAstInnerHTML(displayed, false)}</span>`;
        } catch (_) {
            return `<span class="proof-log-expr">${this.escapeProofLogHTML(exprInput)}</span>`;
        }
    },

    renderProofLogSegmentsHTML(segments = []) {
        return segments.map(seg => {
            if (seg.expr !== undefined) return this.renderProofLogExprHTML(seg.expr);
            if (seg.strong !== undefined) return `<strong>${this.escapeProofLogHTML(seg.strong)}</strong>`;
            return this.escapeProofLogHTML(seg.text ?? '');
        }).join('');
    },

    renderProofLogSegmentsText(segments = []) {
        return segments.map(seg => {
            if (seg.expr !== undefined) return this.formatProofLogExprText(seg.expr);
            if (seg.strong !== undefined) return seg.strong;
            return seg.text ?? '';
        }).join('');
    },

    renderProofLogNodeHTML(node, isRoot = true) {
        if (!node) return '';
        const parts = [];
        if (node.opening?.length) {
            parts.push(`<div class="proof-log-line">${this.renderProofLogSegmentsHTML(node.opening)}</div>`);
        }
        const childParts = [];
        (node.steps || []).forEach(child => {
            if (child.kind === 'step') {
                childParts.push(`<div class="proof-log-line">${this.renderProofLogSegmentsHTML(child.segments)}</div>`);
            } else {
                childParts.push(this.renderProofLogNodeHTML(child, false));
            }
        });
        if (childParts.length) {
            if (!isRoot) {
                parts.push(`<div class="proof-log-children">${childParts.join('')}</div>`);
            } else {
                parts.push(childParts.join(''));
            }
        }
        if (node.closing?.length) {
            parts.push(`<div class="proof-log-line proof-log-closing">${this.renderProofLogSegmentsHTML(node.closing)}</div>`);
        }
        return `<div class="proof-log-node">${parts.join('')}</div>`;
    },

    renderProofLogNodeText(node, indentLevel = 0, isRoot = true) {
        if (!node) return '';
        const indent = '  '.repeat(indentLevel);
        const bodyIndentLevel = isRoot ? indentLevel : indentLevel + 1;
        const bodyIndent = '  '.repeat(bodyIndentLevel);
        const lines = [];
        if (node.opening?.length) {
            lines.push(`${indent}${this.renderProofLogSegmentsText(node.opening)}`);
        }
        (node.steps || []).forEach(child => {
            if (child.kind === 'step') {
                lines.push(`${bodyIndent}${this.renderProofLogSegmentsText(child.segments)}`);
            } else {
                lines.push(this.renderProofLogNodeText(child, bodyIndentLevel, false));
            }
        });
        if (node.closing?.length) {
            lines.push(`${indent}${this.renderProofLogSegmentsText(node.closing)}`);
        }
        return lines.join('\n');
    },

    openProofLogModal() {
        this.ensureProofLogStyles();
        this.closeProofLogModal();

        const root = Model.state.proofLog;
        const level = Model.getLevel(Model.state.currentLevelId);
        const title = level?.title ? `Proof — ${level.title}` : 'Proof Log';

        const backdrop = document.createElement('div');
        backdrop.id = 'proofLogModal';
        backdrop.className = 'proof-log-backdrop';
        backdrop.onclick = (e) => {
            if (e.target === backdrop) this.closeProofLogModal();
        };

        const bodyHTML = root
            ? this.renderProofLogNodeHTML(root, 0)
            : '<div class="proof-log-empty">No proof steps recorded yet.</div>';

        backdrop.innerHTML = `
            <div class="proof-log-modal" role="dialog" aria-modal="true" aria-label="Proof Log">
                <div class="proof-log-header">
                    <h3 class="proof-log-title">📜 ${this.escapeProofLogHTML(title)}</h3>
                    <div class="proof-log-actions">
                        <button type="button" class="proof-log-action-btn" onclick="View.copyProofLog(this)">Copy Text</button>
                        <button type="button" class="proof-log-action-btn" onclick="View.closeProofLogModal()">Close</button>
                    </div>
                </div>
                <div class="proof-log-body">${bodyHTML}</div>
            </div>
        `;
        document.body.appendChild(backdrop);
    },

    closeProofLogModal() {
        document.getElementById('proofLogModal')?.remove();
    },

    copyProofLog(btnEl = null) {
        const root = Model.state.proofLog;
        if (!root) return;
        const text = this.renderProofLogNodeText(root, 0);
        if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(text).then(() => {
                if (btnEl) {
                    const prev = btnEl.textContent;
                    btnEl.textContent = 'Copied ✓';
                    setTimeout(() => { btnEl.textContent = prev; }, 1400);
                }
            }).catch(() => {});
        }
    }
});
