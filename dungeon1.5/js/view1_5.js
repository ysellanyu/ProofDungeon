/**
 * Dungeon 1.5: First-Order Logic — View Extensions
 * Renders:
 *  - Equality blocks (t1 = t2) and first-order universal blocks (∀ x, φ(x))
 *  - Octagonal draggable Term chips in LOCAL
 *  - α-renaming guard modal for bezel imports
 */
const View1_5 = {
    init() {
        if (this._initialized) return;
        this._initialized = true;
        this.installViewHooks();
    },

    renderTermChipHTML(term) {
        const label = Model1_5.formatTerm(term);
        return `<span class="fo-term-inline">${this.escapeHTML(label)}</span>`;
    },

    escapeHTML(s) {
        return String(s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    },

    createEqualityCardHTML(item) {
        const ast = Model.buildDisplayedAst(Model.parseExpr(item.expr));
        const x = item.x ?? 20;
        const y = item.y ?? 20;
        const derivedCls = item.derived ? ' derived' : '';
        const label = Model.formatExpr(ast);

        return `
            <div class="prop-box fo-equality-box desktop-item${derivedCls} pop-anim"
                 style="left: ${x}px; top: ${y}px;"
                 draggable="true"
                 ondragstart="Controller.drag(event)"
                 onclick="Controller.handlePropClick(event)"
                 id="${item.id}"
                 data-item-id="${item.id}"
                 data-value="${this.escapeHTML(label)}"
                 data-kind="equality">
                ${this.renderTermChipHTML(ast.left)}
                <span class="fo-eq-op">=</span>
                ${this.renderTermChipHTML(ast.right)}
            </div>
        `;
    },

    createForallCardHTML(item) {
        const ast = Model.buildDisplayedAst(Model.parseExpr(item.expr));
        const x = item.x ?? 20;
        const y = item.y ?? 20;
        const derivedCls = item.derived ? ' derived' : '';
        const label = Model.formatExpr(ast);
        const bodyHTML = View.renderFormulaHTML(ast.body, { nested: true });

        return `
            <div class="nested-container fo-forall-box desktop-item${derivedCls} pop-anim"
                 style="left: ${x}px; top: ${y}px;"
                 draggable="true"
                 ondragstart="Controller.drag(event)"
                 ondragover="Controller1_5.allowTermDrop(event)"
                 ondragleave="Controller1_5.leaveTermDrop(event)"
                 ondrop="Controller1_5.dropTermOnForall(event, '${item.id}')"
                 onclick="Controller.handlePropClick(event)"
                 title="Drag an octagonal Term chip from LOCAL onto this block to instantiate ${this.escapeHTML(ast.param)}"
                 id="${item.id}"
                 data-item-id="${item.id}"
                 data-value="${this.escapeHTML(label)}"
                 data-kind="forall">
                <span class="fo-quant-binder">∀ <span class="fo-term-inline">${this.escapeHTML(ast.param)}</span></span>
                <span class="fo-quant-comma">,</span>
                <span class="fo-quant-body">${bodyHTML}</span>
            </div>
        `;
    },

    showBezelRenameModal({ param, suggestedName, affectedExprs, onConfirm }) {
        this.dismissBezelRenameModal();
        const modal = document.createElement('div');
        modal.id = 'bezelRenameModal';
        modal.className = 'modal-backdrop fo-rename-backdrop';
        modal.innerHTML = `
            <div class="modal-card fo-rename-card pop-anim">
                <h3>Variable Capture Guard</h3>
                <p>
                    The bound term <strong>${this.escapeHTML(param)}</strong> is currently fixed inside this
                    <code>∀ ${this.escapeHTML(param)}</code> subgoal. Rename the outer <strong>${this.escapeHTML(param)}</strong>
                    before importing:
                </p>
                <ul class="fo-rename-affected">
                    ${affectedExprs.map(e => `<li><code>${this.escapeHTML(e)}</code></li>`).join('')}
                </ul>
                <div class="fo-rename-row">
                    <label for="bezelRenameInput">Rename outer <strong>${this.escapeHTML(param)}</strong> to:</label>
                    <input id="bezelRenameInput" type="text" value="${this.escapeHTML(suggestedName)}" autocomplete="off" />
                </div>
                <div id="bezelRenameError" class="fo-rename-error"></div>
                <div class="modal-actions">
                    <button type="button" class="btn-secondary" id="bezelRenameCancelBtn">Cancel</button>
                    <button type="button" class="btn-primary" id="bezelRenameConfirmBtn">Rename &amp; Import</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        const input = document.getElementById('bezelRenameInput');
        const errEl = document.getElementById('bezelRenameError');
        input?.focus();
        input?.select();

        const submit = () => {
            const res = onConfirm((input?.value || '').trim());
            if (!res?.ok) {
                if (errEl) errEl.textContent = res?.error || 'Invalid term name.';
                return;
            }
            this.dismissBezelRenameModal();
        };

        document.getElementById('bezelRenameCancelBtn')?.addEventListener('click', () => this.dismissBezelRenameModal());
        document.getElementById('bezelRenameConfirmBtn')?.addEventListener('click', submit);
        input?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                submit();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                this.dismissBezelRenameModal();
            }
        });
    },

    dismissBezelRenameModal() {
        document.getElementById('bezelRenameModal')?.remove();
    },

    renderTermPatternHTML(tp) {
        if (!tp || typeof tp !== 'object') return this.escapeHTML(String(tp || ''));
        if (tp.kind === 'term_var') return `<span class="fo-mini-term">?${this.escapeHTML(tp.v)}</span>`;
        if (tp.kind === 'bound_term') return `<span class="fo-mini-term">${this.escapeHTML(tp.name)}</span>`;
        if (tp.kind === 'term_app') {
            return `<span class="fo-mini-term">${this.escapeHTML(tp.fn)}(${(tp.args || []).map(a => this.renderTermPatternHTML(a)).join(',')})</span>`;
        }
        return this.escapeHTML(String(tp.v || tp.name || ''));
    },

    renderFirstOrderGoalHTML(ast) {
        return `
            <div class="goal-label fo-goal-label"
                 id="goalText"
                 ondragover="Controller1_5.allowTermDrop(event)"
                 ondrop="Controller1_5.dropTermOnGoal(event)">
                ${View.renderFormulaHTML(ast, { nested: false })}
            </div>
        `;
    },

    installViewHooks() {
        if (View._dungeon1_5HooksInstalled) return;
        View._dungeon1_5HooksInstalled = true;

        View.registerAstRenderer('equality', {
            desktopCard: (item) => this.createEqualityCardHTML(item),
            formula: (ast, opts = {}) => {
                const content = `${this.renderTermChipHTML(ast.left)}<span class="fo-eq-op">=</span>${this.renderTermChipHTML(ast.right)}`;
                return opts.nested ? `<span class="formula-subpill">${content}</span>` : content;
            },
            goal: (ast) => this.renderFirstOrderGoalHTML(ast),
            miniPattern: (pat) =>
                `<span class="mini-pill fo-mini-eq">${this.renderTermPatternHTML(pat.l)} = ${this.renderTermPatternHTML(pat.r)}</span>`
        });

        View.registerAstRenderer('pred_app', {
            formula: (ast) => {
                const argsHTML = (ast.args || []).map(a => this.renderTermChipHTML(a)).join(', ');
                return `${this.escapeHTML(ast.pred)}(${argsHTML})`;
            },
            goal: (ast) => this.renderFirstOrderGoalHTML(ast),
            miniPattern: (pat) =>
                `<span class="mini-pill">${this.escapeHTML(pat.pred)}(${(pat.args || []).map(a => this.renderTermPatternHTML(a)).join(', ')})</span>`
        });

        View.registerAstRenderer('forall', {
            desktopCard: (item) => this.createForallCardHTML(item),
            formula: (ast, opts = {}) => {
                const bodyHTML = View.renderFormulaHTML(ast.body, { ...opts, nested: true });
                const content = `<span class="fo-quant-binder">∀ ${this.renderTermChipHTML(ast.param)}</span>, ${bodyHTML}`;
                return opts.nested ? `<span class="formula-subpill">${content}</span>` : content;
            },
            goal: (ast) => this.renderFirstOrderGoalHTML(ast),
            miniPattern: (pat, isConclusion) =>
                `<span class="mini-pill fo-mini-forall">∀ ${this.escapeHTML(pat.param)}, ${View.renderMiniPattern(pat.body, isConclusion, true)}</span>`
        });

    // Ensure octagonal Term chips in LOCAL are always draggable and show only the variable name
    const origRenderLevelNamesHTML = View.renderLevelNamesHTML.bind(View);
    View.renderLevelNamesHTML = (levelId = Model.state.currentLevelId, hintHTML = null) => {
        const html = origRenderLevelNamesHTML(levelId, hintHTML);
        if (!Model1_5.isActive()) return html;
        const tpl = document.createElement('template');
        tpl.innerHTML = html.trim();
        const root = tpl.content.firstElementChild;
        root?.querySelectorAll('#floorLocalsLegend .floor-name-tag[data-type="Term"]').forEach(tag => {
            const termName = tag.dataset.name;
            tag.querySelector('.floor-name-type')?.remove();
            tag.classList.add('fo-octagon-term');
            tag.setAttribute('draggable', 'true');
            tag.setAttribute('ondragstart', `Controller1_5.dragTermChip(event, '${termName.replace(/'/g, "\\'")}')`);
            tag.setAttribute('ondragend', 'Controller1_5.endTermDrag()');
            tag.setAttribute('title', `${termName} (drag onto ∀ or = goals)`);
        });
        return root ? root.outerHTML : html;
    };

        const origRenderMiniPattern = View.renderMiniPattern?.bind(View);
        if (origRenderMiniPattern) {
            View.renderMiniPattern = (pat, isConclusion = false, nested = false) => {
                if (!pat || typeof pat !== 'object') return origRenderMiniPattern(pat, isConclusion);
                const renderTermPat = (tp) => {
                    if (!tp || typeof tp !== 'object') return this.escapeHTML(String(tp || ''));
                    if (tp.kind === 'term_var') return `<span class="fo-mini-term">?${this.escapeHTML(tp.v)}</span>`;
                    if (tp.kind === 'bound_term') return `<span class="fo-mini-term">${this.escapeHTML(tp.name)}</span>`;
                    if (tp.kind === 'term_app') {
                        return `<span class="fo-mini-term">${this.escapeHTML(tp.fn)}(${(tp.args || []).map(renderTermPat).join(',')})</span>`;
                    }
                    return this.escapeHTML(String(tp.v || tp.name || ''));
                };
                if (pat.kind === 'equality') {
                    return `<span class="mini-pill fo-mini-eq">${renderTermPat(pat.l)} = ${renderTermPat(pat.r)}</span>`;
                }
                if (pat.kind === 'pred_app') {
                    return `<span class="mini-pill">${this.escapeHTML(pat.pred)}(${(pat.args || []).map(renderTermPat).join(', ')})</span>`;
                }
                if (pat.kind === 'forall') {
                    return `<span class="mini-pill fo-mini-forall">∀ ${this.escapeHTML(pat.param)}, ${View.renderMiniPattern(pat.body, isConclusion, true)}</span>`;
                }
                return origRenderMiniPattern(pat, isConclusion, nested);
            };
        }
    }
};