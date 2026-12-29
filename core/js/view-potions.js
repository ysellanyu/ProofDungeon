/**
 * Core View (Potions) — Grimoire Cards, Cauldron & Potion Rewards
 */
Object.assign(View, {
    renderMiniPattern(pat, isConclusion = false, nested = false) {
        if (!pat) return '';
        if (typeof pat === 'object') {
            const customMini = this.astRenderers[pat.kind]?.miniPattern;
            if (customMini) return customMini(pat, isConclusion, nested);
        }

        const bg = isConclusion
            ? 'background: rgba(0, 98, 102, 0.5); border: 1px dashed #55efc4; color: #55efc4;'
            : 'background: transparent; border: 1px dashed #a29bfe; color: #a29bfe;';

        if (typeof pat === 'string') {
            const truthCls = this.getTruthConstClass(pat);
            return Model.isPatternConst(pat) ? `<span class="${truthCls.trim()}">${pat}</span>` : `<span>?${pat}</span>`;
        }
        if (pat.kind === 'const') {
            const truthCls = this.getTruthConstClass(pat.val);
            return nested
                ? `<span class="${truthCls.trim()}">${pat.val}</span>`
                : `<div class="mini-box${truthCls}">${pat.val}</div>`;
        }
        if (pat.kind === 'atom') {
            const label = Model.isPatternConst(pat.v) ? pat.v : `?${pat.v}`;
            const truthCls = Model.isPatternConst(pat.v) ? this.getTruthConstClass(pat.v) : '';
            return nested
                ? `<span class="${truthCls.trim()}">${label}</span>`
                : `<div class="mini-box mini-schema${truthCls}" style="${bg}">${label}</div>`;
        }
        if (pat.kind === 'negation') {
            const inner = this.renderMiniPattern(pat.operand, isConclusion, true);
            const isCompound = typeof pat.operand === 'object' &&
                (pat.operand.kind === 'implication' || pat.operand.kind === 'conjunction' || pat.operand.kind === 'disjunction' || pat.operand.kind === 'biimplication');
            const rendered = isCompound ? `¬(${inner})` : `¬${inner}`;
            return nested
                ? `<span>${rendered}</span>`
                : `<div class="mini-box mini-schema" style="${bg}">${rendered}</div>`;
        }

        const op = pat.kind === 'biimplication' ? '⇔'
            : pat.kind === 'implication' ? '→'
            : pat.kind === 'disjunction' ? '∨'
            : '∧';
        const opColor = pat.kind === 'biimplication' ? '#74b9ff'
            : pat.kind === 'implication' ? '#8c7ae6'
            : pat.kind === 'disjunction' ? '#fdcb6e'
            : '#00b894';
        const leftHTML = this.renderMiniPattern(pat.l, isConclusion, true);
        const rightHTML = this.renderMiniPattern(pat.r, isConclusion, true);

        if (nested) {
            return `<span class="mini-subpill">${leftHTML}<span style="color:${opColor}">${op}</span>${rightHTML}</span>`;
        }

        const style = isConclusion ? `style="${bg}"` : '';
        return `<div class="mini-container mini-schema" ${style}>${leftHTML}<span style="color:${opColor}">${op}</span>${rightHTML}</div>`;
    },

    formatSchemaPattern(pat) {
        if (!pat) return '';
        if (typeof pat === 'object') {
            const customFmt = this.astRenderers[pat.kind]?.formatPattern;
            if (customFmt) return customFmt(pat);
        }
        if (typeof pat === 'string') return Model.isPatternConst(pat) ? pat : `?${pat}`;
        if (pat.kind === 'const') return pat.val;
        if (pat.kind === 'atom') return Model.isPatternConst(pat.v) ? pat.v : `?${pat.v}`;
        if (pat.kind === 'negation') {
            return `¬${Model.formatCompoundSide(this.formatSchemaPattern(pat.operand))}`;
        }
        const op = pat.kind === 'biimplication' ? '⇔' : pat.kind === 'implication' ? '→' : pat.kind === 'disjunction' ? '∨' : '∧';
        return `${Model.formatCompoundSide(this.formatSchemaPattern(pat.l))} ${op} ${Model.formatCompoundSide(this.formatSchemaPattern(pat.r))}`;
    },

    isLongConclusion(pat) {
        if (!pat || typeof pat !== 'object') return false;
        const isNestedBinary = side =>
            side && typeof side === 'object' &&
            side.kind !== 'atom' && side.kind !== 'const' && side.kind !== 'negation';
        const isNestedCompound = isNestedBinary(pat.l) || isNestedBinary(pat.r);
        return isNestedCompound || this.formatSchemaPattern(pat).length > 12;
    },

    renderPotionCardInner(def) {
        const hasPremises = def.premises.length > 0;
        const isWideCard = this.isLongConclusion(def.conclusion) ||
        def.premises.some(p => this.isLongConclusion(p));
        const layoutCls = !hasPremises && isWideCard
            ? 'mini-layout axiom-layout'
            : hasPremises && isWideCard
            ? 'mini-layout stacked-rule-layout'
            : 'mini-layout';
        const codenameHTML = def.codename
            ? `<div class="potion-codename">${def.codename}</div>`
            : '';
        const premisesHTML = hasPremises
            ? `<div class="mini-col">${def.premises.map(p => this.renderMiniPattern(p, false)).join('')}</div>`
            : '';

        return `
            ${codenameHTML}
            <div class="${layoutCls}">
                ${premisesHTML}
                <span class="mini-turnstile">⊢</span>
                ${this.renderMiniPattern(def.conclusion, true)}
            </div>
        `;
    },

    renderBrewPattern(pat, isConclusion = false, nested = false) {
        if (!pat) return '';
        if (typeof pat === 'object') {
            const customBrew = this.astRenderers[pat.kind]?.brewPattern;
            if (customBrew) return customBrew(pat, isConclusion, nested);
        }

        const formatTruthBadge = (val, extraClass = '', extraAttrs = '') => {
            const truthCls = typeof View.getTruthConstClass === 'function'
                ? View.getTruthConstClass(val)
                : (val === 'True' ? ' truth-const truth-true' : val === 'False' ? ' truth-const truth-false' : '');
            const classes = ['truth-token', extraClass, truthCls.trim()].filter(Boolean).join(' ');
            return truthCls
                ? `<span class="${classes}"${extraAttrs}>${val}</span>`
                : (extraClass || extraAttrs ? `<span${extraClass ? ` class="${extraClass}"` : ''}${extraAttrs}>${val}</span>` : val);
        };

        if (typeof pat === 'string') {
            if (Model.isPatternConst(pat)) {
                return formatTruthBadge(
                    pat,
                    'goal-token',
                    ` draggable="true" ondragstart="Controller.dragSymbol(event, '${pat}')"`
                );
            }
            const dropAttrs = isConclusion
                ? `class="schema-var conclusion-var-slot"
                   ondragover="Controller.allowDrop(event)"
                   ondragleave="Controller.leaveContainer(event)"
                   ondrop="Controller.dropOnConclusionVar(event, '${pat}')"`
                : `class="schema-var"`;
            return `<span ${dropAttrs} data-var="${pat}">?${pat}</span>`;
        }
        if (pat.kind === 'const') return formatTruthBadge(pat.val);
        if (pat.kind === 'atom') return this.renderBrewPattern(pat.v, isConclusion, false);
        if (pat.kind === 'negation') {
            const inner = this.renderBrewPattern(pat.operand, isConclusion, true);
            const content = `¬${inner}`;
            return nested ? `<span class="formula-subpill">${content}</span>` : content;
        }

        const op = pat.kind === 'biimplication'
            ? `<span style="color:#74b9ff">⇔</span>`
            : pat.kind === 'implication'
            ? `<span style="color:#8c7ae6">→</span>`
            : pat.kind === 'disjunction'
            ? `<span style="color:#fdcb6e">∨</span>`
            : `<span style="color:#00b894">∧</span>`;
        const leftHTML = this.renderBrewPattern(pat.l, isConclusion, true);
        const rightHTML = this.renderBrewPattern(pat.r, isConclusion, true);
        const innerHTML = `${leftHTML}${op}${rightHTML}`;
        return nested ? `<span class="formula-subpill">${innerHTML}</span>` : innerHTML;
    },

    renderPotionBindings() {
        const deployed = document.getElementById('deployedPotion');
        if (!deployed) return;

        deployed.querySelectorAll('[data-var]').forEach(el => {
            const varName = el.dataset.var;
            if (Model.state.potionBindings[varName]) {
                const bound = Model.state.potionBindings[varName];
                el.innerText = Model.formatExpr(bound);
                el.classList.add('bound-var');
                el.classList.remove('conclusion-var-slot', 'drag-over');
                el.removeAttribute('ondragover');
                el.removeAttribute('ondragleave');
                el.removeAttribute('ondrop');
            }
        });
        if (typeof this.updateSpellAvailability === 'function') {
            this.updateSpellAvailability();
        }
    },

    renderGrimoireFolders() {
        const slots = document.getElementById('potionSlots');
        if (!slots) return;

        const currentDungeon = Model.state.currentDungeon || 1;
        const rawActive = Model.state.activePotionFolder ?? currentDungeon;

        const grouped = {};
        for (const potionId of Model.state.unlockedPotions) {
            const def = DATA.POTIONS[potionId];
            if (!def) continue;
            const dId = def.dungeon || 1;
            (grouped[dId] = grouped[dId] || []).push(potionId);
        }

        const folderIds = Object.keys(grouped).map(Number).sort((a, b) => b - a);
        const allTabs = Array.from(new Set([currentDungeon, ...folderIds])).sort((a, b) => b - a);
        const hasMultipleFolders = allTabs.length > 1 || currentDungeon > 1;
        slots.innerHTML = '';

        if (hasMultipleFolders && rawActive === 'root') {
            slots.innerHTML = this.renderFolderDirectoryHTML({
                kind: 'potion',
                currentDungeon,
                allTabs,
                isUnread: () => false,
                onSelectFn: 'View.openPotionFolder'
            });
            return;
        }

        const activeFolder = Number(rawActive === 'root' ? currentDungeon : rawActive);

        if (hasMultipleFolders) {
            slots.insertAdjacentHTML('beforeend', this.renderFolderBreadcrumbHTML({
                kind: 'potion',
                activeFolder,
                allTabs,
                isUnread: () => false,
                onBackFn: "View.openPotionFolder('root')"
            }));
        }

        const inertList = Model.getLevel()?.inertPotions || [];
        const folderPotions = grouped[activeFolder] || [];
        const axioms = folderPotions.filter(id => DATA.POTIONS[id]?.isAxiom);
        const theorems = folderPotions.filter(id => !DATA.POTIONS[id]?.isAxiom);

        const renderSection = (ids, headerText) => {
            if (!ids.length) return;
            const hdr = document.createElement('div');
            hdr.className = 'potion-section-header';
            hdr.textContent = headerText;
            slots.appendChild(hdr);
            [...ids].reverse().forEach(potionId => {
                const isActive = Model.state.activePotions.has(potionId) && !inertList.includes(potionId);
                this.appendSinglePotionCard(slots, potionId, isActive, { append: true });
            });
        };

        if (axioms.length > 0) {
            renderSection(axioms, 'Axioms');
            renderSection(theorems, 'Theorems');
        } else {
            folderPotions.forEach(potionId => {
                const isActive = Model.state.activePotions.has(potionId) && !inertList.includes(potionId);
                this.appendSinglePotionCard(slots, potionId, isActive);
            });
        }
    },

    openPotionFolder(dungeonId = 'root') {
        Model.state.activePotionFolder = dungeonId;
        this.renderGrimoireFolders();
    },

    appendSinglePotionCard(slots, potionId, active, opts={}) {
        const def = DATA.POTIONS[potionId];
        if (!def) return;
        const potionEl = document.createElement('div');
        potionEl.className = active ? 'potion-card' : 'potion-card inert';
        potionEl.dataset.potion = potionId;
        potionEl.onclick = () => Controller.deployPotion(potionId);

        const premiseLabels = def.premises.map(p => this.formatSchemaPattern(p)).join(', ');
        const conclusionLabel = this.formatSchemaPattern(def.conclusion);
        potionEl.title = premiseLabels ? `${premiseLabels} ⊢ ${conclusionLabel}` : `⊢ ${conclusionLabel}`;
        potionEl.innerHTML = this.renderPotionCardInner(def);

        if (def.info) {
            const infoBtn = document.createElement('button');
            infoBtn.type = 'button';
            infoBtn.className = 'potion-info-btn';
            infoBtn.textContent = 'ⓘ';
            infoBtn.title = def.title ? `About: ${def.title}` : 'About this potion';
            infoBtn.onclick = (ev) => {
                ev.stopPropagation();
                this.showPotionInfoModal(potionId);
            };
            potionEl.appendChild(infoBtn);
        }

        const folderBar = slots.querySelector('.potion-folder-tabs');
        if (folderBar) {
            folderBar.insertAdjacentElement('afterend', potionEl);
        } else {
            slots.prepend(potionEl);
        }

        if (opts.append) {
            slots.appendChild(potionEl);
        } else {
            const folderBar = slots.querySelector('.potion-folder-tabs');
            if (folderBar) {
                folderBar.insertAdjacentElement('afterend', potionEl);
            } else {
                slots.prepend(potionEl);
            }
        }
        this.applyAdaptivePotionWrapping(potionEl);
    },

    addPotionCard(potionId, active) {
        const def = DATA.POTIONS[potionId];
        if (!def) return;
        Model.state.activePotionFolder = def.dungeon || Model.state.currentDungeon || 1;
        this.renderGrimoireFolders();

        const card = document.querySelector(`#potionSlots .potion-card[data-potion="${potionId}"]`);
        if (card) card.classList.add('pop-anim');
    },

    applyAdaptivePotionWrapping(rootEl) {
        if (!rootEl) return;
        const slots = document.getElementById('potionSlots');
        const maxInnerW = Math.max(116, (slots?.clientWidth || 164) - 24);

        rootEl.querySelectorAll('.mini-container').forEach(box => {
            box.classList.remove('stacked-vertical');
            const prevMaxW = box.style.maxWidth;
            box.style.maxWidth = 'none';
            const naturalW = box.scrollWidth || box.offsetWidth;
            box.style.maxWidth = prevMaxW;

            if (naturalW > maxInnerW) {
                box.classList.add('stacked-vertical');
            }
        });
    },

    promotePotionToTop(potionId) {
        const slots = document.getElementById('potionSlots');
        const card = slots?.querySelector(`.potion-card[data-potion="${potionId}"]`);
        if (!slots || !card) return;

        const folderBar = slots.querySelector('.potion-folder-tabs');
        if (folderBar) {
            folderBar.insertAdjacentElement('afterend', card);
        } else if (slots.firstElementChild !== card) {
            slots.prepend(card);
        }
        card.classList.remove('pop-anim');
        void card.offsetWidth;
        card.classList.add('pop-anim');
    },

    updatePotionAvailability(inertList = []) {
        const levelInertSet = new Set(inertList);
        document.querySelectorAll('.potion-card').forEach(card => {
            const potionId = card.dataset.potion;
            const isInert = levelInertSet.has(potionId) || !Model.state.activePotions.has(potionId);
            card.classList.toggle('inert', isInert);
        });
        this.updateCauldronAvailability();
    },

    updateCauldronAvailability() {
        const bar = document.querySelector('.brewing-bar');
        const label = bar?.querySelector('.brewing-bar-label');
        if (!bar || !label) return;

        const maxUses = Model.getCauldronMaxUses();
        const remaining = Model.getRemainingCauldronUses();
        const isDisabled = maxUses !== null && maxUses === 0;
        const isExhausted = maxUses !== null && remaining <= 0;

        bar.classList.toggle('cauldron-disabled', isDisabled);
        bar.classList.toggle('cauldron-exhausted', isExhausted);

        if (maxUses === null) {
            label.textContent = '⚗️ CAULDRON';
        } else if (maxUses === 0) {
            label.textContent = '⚗️ CAULDRON (OUT OF ORDER — NEEDS TIME TO REPAIR)';
        } else {
            label.textContent = `⚗️ CAULDRON (×${remaining})`;
        }
    },

    renderDeployedPotion(potionId) {
        const def = Model.getActivePotionDef() || DATA.POTIONS[potionId];
        const overlay = document.getElementById('potionOverlay');
        if (!def || !overlay) return;

        const isReformulateArmed = Model.state.armedSpell === 'reformulate' && !Model.isSpellDisabled('reformulate');
        const isCauldronSelected = isReformulateArmed && Model.state.reformulateTarget === 'cauldron';
        const isCauldronSelectable = isReformulateArmed && !isCauldronSelected;
        this._lastReformulateRenderSig = `${isReformulateArmed}:${isReformulateArmed ? (Model.state.reformulateTarget || '') : ''}`;
        const hasAnySatisfiedSlot = Object.keys(Model.state.potionBindings || {}).length > 0;
        const canUncurry = isCauldronSelected && !hasAnySatisfiedSlot && def.conclusion?.kind === 'implication';

        const renderConclusionInner = () => {
            if (canUncurry) {
                const antHTML = this.renderBrewPattern(def.conclusion.l, true, false);
                const consHTML = this.renderBrewPattern(def.conclusion.r, true, true);
                return `
                    <span class="reformulate-antecedent"
                          draggable="true"
                          title="Click or drag across ⊢ to move to premises"
                          onclick="Controller.handleReformulateAntecedentClick(event)"
                          ondragstart="Controller.dragReformulateAntecedent(event)">${antHTML}</span><span style="color:#8c7ae6">→</span>${consHTML}
                `;
            }
            return this.renderBrewPattern(def.conclusion, true);
        };

        const conclusionDropAttrs = isCauldronSelected
            ? `ondragover="Controller.allowReformulateDrop(event, 'curry')"
               ondragleave="Controller.leaveContainer(event)"
               ondrop="Controller.dropReformulateToConclusion(event)"`
            : '';

        const cauldronSelectAttrs = isCauldronSelectable
            ? `onclick="Controller.handleCauldronPotionCardClick(event)" title="Click to select this potion card for Reformulate"`
            : '';

        if (def.premises.length === 0) {
            const needsBinding = Model.hasUnboundConclusionVars(def.conclusion);
            const canReformulateEmpty = isCauldronSelected && def.conclusion?.kind === 'implication';
            const closeBtn = (needsBinding || canReformulateEmpty)
                ? `<button class="close-potion-btn" onclick="Controller.resetDeployedPotion()" title="Dismiss">×</button>`
                : '';
            const brewedCls = (needsBinding || canReformulateEmpty) ? '' : 'brewed';
            const emptyPremiseZoneHTML = canUncurry
                ? `<div class="potion-premises-zone empty-uncurry-zone"
                        id="potionPremisesZone"
                        ondragover="Controller.allowReformulateDrop(event, 'uncurry')"
                        ondragleave="Controller.leaveContainer(event)"
                        ondrop="Controller.dropReformulateToPremises(event)"></div>`
                : '';
            overlay.innerHTML = `
                <div class="deployed-potion brew-anim${isCauldronSelected ? ' reformulate-active' : ''}${isCauldronSelectable ? ' reformulate-selectable' : ''}" id="deployedPotion" ${cauldronSelectAttrs}>
                    ${closeBtn}
                    <div class="brew-equation">
                        ${emptyPremiseZoneHTML}
                        <span class="turnstile-symbol">⊢</span>
                        <div class="potion-conclusion-box ${brewedCls}" id="potionConclusion" ${conclusionDropAttrs}>
                            ${renderConclusionInner()}
                        </div>
                    </div>
                </div>
            `;
            if (typeof this.updateSpellAvailability === 'function') {
                this.updateSpellAvailability();
            }
            return;
        }

        const slotsHTML = def.premises.map((pat, idx) => {
            const slotClass = pat.kind === 'atom' ? 'potion-slot' : 'potion-slot nested-slot';
            const reformulateAttrs = isCauldronSelected
                ? `draggable="true"
                   title="Click or drag across ⊢ to curry into conclusion"
                   onclick="Controller.handleReformulatePremiseClick(event, ${idx})"
                   ondragstart="Controller.dragReformulatePremise(event, ${idx})"`
                : '';
            return `
                <div class="${slotClass}${isCauldronSelected ? ' reformulate-target' : ''}" id="potionSlot-${idx}"
                     ${reformulateAttrs}
                     ondragover="Controller.allowDrop(event)"
                     ondragleave="Controller.leaveContainer(event)"
                     ondrop="Controller.dropOnPotionSlot(event, ${idx})">
                     ${this.renderBrewPattern(pat)}
                </div>
            `;
        }).join('');

        const premisesZoneAttrs = canUncurry
            ? `ondragover="Controller.allowReformulateDrop(event, 'uncurry')"
               ondragleave="Controller.leaveContainer(event)"
               ondrop="Controller.dropReformulateToPremises(event)"`
            : '';

        overlay.innerHTML = `
            <div class="deployed-potion brew-anim${isCauldronSelected ? ' reformulate-active' : ''}${isCauldronSelectable ? ' reformulate-selectable' : ''}" id="deployedPotion" ${cauldronSelectAttrs}>
                <button class="close-potion-btn" onclick="Controller.resetDeployedPotion()" title="Dismiss">×</button>
                <div class="brew-equation">
                    <div class="potion-slots-row potion-premises-zone" id="potionPremisesZone" ${premisesZoneAttrs}>${slotsHTML}</div>
                    <span class="turnstile-symbol">⊢</span>
                    <div class="potion-conclusion-box" id="potionConclusion" ${conclusionDropAttrs}>
                        ${renderConclusionInner()}
                    </div>
                </div>
            </div>
        `;

        const deployed = document.getElementById('deployedPotion');
        if (deployed) this.spawnBrewBubbles(deployed);
        if (typeof this.updateSpellAvailability === 'function') {
            this.updateSpellAvailability();
        }
    },

    transportConclusionToDesktop(label, spawnCallbacks) {
        const conclusionEl = document.getElementById('potionConclusion');
        const deployed = document.getElementById('deployedPotion');

        if (conclusionEl) conclusionEl.classList.add('brewed');
        if (deployed) this.spawnBrewBubbles(deployed);

        const startRect = conclusionEl ? conclusionEl.getBoundingClientRect() : null;
        const callbacks = Array.isArray(spawnCallbacks) ? spawnCallbacks : [spawnCallbacks];

        setTimeout(() => {
            Controller.resetDeployedPotion();
            callbacks.forEach(cb => {
                const createdEl = cb();
                if (!createdEl) return;

                if (startRect) {
                    const endRect = createdEl.getBoundingClientRect();
                    createdEl.style.opacity = '0';

                    const flyer = document.createElement('div');
                    flyer.className = 'flying-conclusion';
                    flyer.innerText = label;
                    flyer.style.left = `${startRect.left}px`;
                    flyer.style.top = `${startRect.top}px`;
                    document.body.appendChild(flyer);

                    flyer.getBoundingClientRect();
                    flyer.style.left = `${endRect.left}px`;
                    flyer.style.top = `${endRect.top}px`;
                    flyer.style.transform = 'scale(1.06)';

                    setTimeout(() => {
                        flyer.remove();
                        createdEl.style.opacity = '1';
                        createdEl.classList.remove('pop-anim');
                        void createdEl.offsetWidth;
                        createdEl.classList.add('pop-anim');
                        this.spawnBrewBubbles(createdEl);
                    }, 440);
                } else {
                    this.spawnBrewBubbles(createdEl);
                }
            });
        }, 450);
    },

    presentPotionReward(potionId, onComplete, { onCodexComplete = null } = {}) {
        const def = DATA.POTIONS[potionId];
        const container = document.getElementById('gameContainer');
        if (!def || !container || Model.state.unlockedPotions.has(potionId)) {
            if (onComplete) onComplete();
            return;
        }

        const cardInnerHTML = this.renderPotionCardInner(def);
        const titleHTML = def.title
            ? `<div class="potion-reward-subtitle">${def.title}</div>`
            : '';
        const infoHTML = def.info
            ? `<div class="potion-reward-info">${def.info}</div>`
            : '';

        const modal = document.createElement('div');
        modal.className = 'potion-reward-modal';
        modal.innerHTML = `
            <div class="potion-reward-title">✨ New potion acquired! ✨</div>
            ${titleHTML}
            <div class="potion-reward-preview">
                ${cardInnerHTML}
            </div>
            ${infoHTML}
            <button type="button" class="potion-reward-claim-btn">Add to Potion Book</button>
        `;

        container.appendChild(modal);
        this.spawnBrewBubbles(modal);

        const claimBtn = modal.querySelector('.potion-reward-claim-btn');
        claimBtn.onclick = () => {
            claimBtn.disabled = true;
            const previewEl = modal.querySelector('.potion-reward-preview');
            const startRect = previewEl.getBoundingClientRect();
            modal.remove();

            Controller.addPotionToBook(potionId, { active: true, onCodexComplete });
            const sidebarCard = document.querySelector(`#potionSlots .potion-card[data-potion="${potionId}"]`);

            if (sidebarCard) {
                const endRect = sidebarCard.getBoundingClientRect();
                sidebarCard.style.opacity = '0';

                const flyer = document.createElement('div');
                flyer.className = 'flying-conclusion potion-reward-preview';
                flyer.style.padding = '8px 12px';
                flyer.innerHTML = cardInnerHTML;
                flyer.style.left = `${startRect.left}px`;
                flyer.style.top = `${startRect.top}px`;
                document.body.appendChild(flyer);

                flyer.getBoundingClientRect();
                flyer.style.left = `${endRect.left}px`;
                flyer.style.top = `${endRect.top}px`;

                setTimeout(() => {
                    flyer.remove();
                    sidebarCard.style.opacity = '1';
                    sidebarCard.classList.remove('pop-anim');
                    void sidebarCard.offsetWidth;
                    sidebarCard.classList.add('pop-anim');
                    this.spawnBrewBubbles(sidebarCard);
                    if (onComplete) onComplete();
                }, 440);
            } else if (onComplete) {
                onComplete();
            }
        };
    },

    showPotionInfoModal(potionId) {
        const def = DATA.POTIONS[potionId];
        const container = document.getElementById('gameContainer');
        if (!def || !def.info || !container) return;

        container.querySelector('.potion-info-modal')?.remove();

        const cardInnerHTML = this.renderPotionCardInner(def);
        const modal = document.createElement('div');
        modal.className = 'potion-reward-modal potion-info-modal';
        modal.innerHTML = `
            <button type="button" class="potion-info-close-btn" aria-label="Close">×</button>
            <div class="potion-reward-title">${def.title || 'Potion Reference'}</div>
            <div class="potion-reward-preview">
                ${cardInnerHTML}
            </div>
            <div class="potion-reward-info">${def.info}</div>
        `;

        const closeModal = () => modal.remove();
        modal.querySelector('.potion-info-close-btn').onclick = closeModal;
        modal.addEventListener('click', (ev) => {
            if (ev.target === modal) closeModal();
        });

        container.appendChild(modal);
    },

    presentPotionRewardsSequentially(potionIds, opts = {}) {
        if (!potionIds.length) return;
        const [first, ...rest] = potionIds;
        this.presentPotionReward(first, () => {
            if (rest.length) {
                setTimeout(() => this.presentPotionRewardsSequentially(rest, opts), 200);
            }
        }, opts);
    }
});
