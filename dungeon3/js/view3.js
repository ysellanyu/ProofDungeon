/**
 * Dungeon 3: Euclidean Geometry — View Extensions
 */
const View3 = {
    init() {
        if (this._initialized) return;
        this._initialized = true;
        this.installViewHooks();
    },

    esc(s) {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    },

    escWithCong(s) {
        return this.esc(s).replace(/≅/g, '<span class="geo-cong-op">≅</span>');
    },

    renderPointChip(name) {
        return `<span class="geo-pt-inline">${this.esc(name)}</span>`;
    },

    renderPointVar(v, isConclusion = false, isBrew = false) {
        if (!isBrew) return `<span class="geo-mini-var">?${this.esc(v)}</span>`;
        const dropAttrs = isConclusion
            ? `class="schema-var conclusion-var-slot geo-var-slot"
               ondragover="Controller3.allowPointDrop(event)"
               ondragleave="Controller.leaveContainer(event)"
               ondrop="Controller3.dropPointOnConclusionVar(event, '${this.esc(v)}')"`
            : `class="schema-var geo-var-slot"`;
        return `<span ${dropAttrs} data-var="${this.esc(v)}">?${this.esc(v)}</span>`;
    },

    renderLenTermHTML(t, { isPattern = false, isConclusion = false, isBrew = false } = {}) {
        if (!t) return '';
        if (t.kind === 'geo_zero') return `<span class="geo-zero">0</span>`;
        if (t.kind === 'geo_seg') {
            const a = isPattern ? this.renderPointVar(t.a, isConclusion, isBrew) : this.renderPointChip(t.a);
            const b = isPattern ? this.renderPointVar(t.b, isConclusion, isBrew) : this.renderPointChip(t.b);
            return `<span class="geo-seg">|${a}${b}|</span>`;
        }
        if (t.kind === 'geo_add') {
            return `${this.renderLenTermHTML(t.left, { isPattern, isConclusion, isBrew })}<span class="geo-op">+</span>${this.renderLenTermHTML(t.right, { isPattern, isConclusion, isBrew })}`;
        }
        return this.esc(t);
    },

    formatLenTermPattern(t) {
        if (!t) return '';
        if (t.kind === 'geo_zero') return '0';
        if (t.kind === 'geo_seg') return `|?${t.a}?${t.b}|`;
        if (t.kind === 'geo_add') return `${this.formatLenTermPattern(t.left)} + ${this.formatLenTermPattern(t.right)}`;
        return String(t);
    },

    createGeoCardHTML(item, innerHTML, extraCls = '') {
        const ast = Model.buildDisplayedAst(Model.parseExpr(item.expr));
        const x = item.x ?? 20;
        const y = item.y ?? 20;
        const derivedCls = item.derived ? ' derived' : '';
        const label = Model.formatExpr(ast);

        return `
            <div class="prop-box geo-card ${extraCls} desktop-item${derivedCls} pop-anim"
                 style="left: ${x}px; top: ${y}px;"
                 draggable="true"
                 ondragstart="Controller.drag(event)"
                 onclick="Controller3.handleGeoCardClick(event, '${item.id}')"
                 id="${item.id}"
                 data-item-id="${item.id}"
                 data-value="${this.esc(label)}"
                 data-kind="${ast.kind}">
                ${innerHTML}
            </div>
        `;
    },

    renderGeoGoalHTML(ast) {
        return `
            <div class="goal-label geo-goal-label"
                 id="goalText"
                 ondragover="Controller3.allowPointDrop(event)"
                 ondrop="Controller3.dropPointOnGoal(event)">
                ${View.renderFormulaHTML(ast, { nested: false })}
            </div>
        `;
    },

    /* ---------------- Live SVG Blueprint Preview ---------------- */

    computeBlueprintLayout(graph) {
        const W = 240, H = 132, PAD_X = 28;
        const reps = [...graph.groups.keys()];
        const pos = new Map();
        if (!reps.length) return { W, H, pos, chains: [] };

        // Walk connected components of the Betweenness graph into ordered chains
        const visited = new Set();
        const chains = [];
        const freeNodes = [];

        reps.forEach(r => {
            const deg = graph.edges.get(r)?.size || 0;
            if (deg === 0) {
                freeNodes.push(r);
                visited.add(r);
            }
        });

        // Start chains from degree-1 endpoints first, then any remaining cycle/branch nodes
        const orderedStarts = [
            ...reps.filter(r => !visited.has(r) && (graph.edges.get(r)?.size || 0) === 1),
            ...reps.filter(r => !visited.has(r))
        ];

        orderedStarts.forEach(start => {
            if (visited.has(start)) return;
            const chain = [];
            let curr = start;
            let prev = null;
            while (curr && !visited.has(curr)) {
                visited.add(curr);
                chain.push(curr);
                const neighbors = [...(graph.edges.get(curr) || [])].filter(n => n !== prev && !visited.has(n));
                prev = curr;
                curr = neighbors[0] || null;
            }
            if (chain.length) chains.push(chain);
        });

        // Place each chain on its own horizontal track
        const trackCount = chains.length + (freeNodes.length ? 1 : 0);
        const trackY = (idx) => {
            if (trackCount === 1) return H * 0.52;
            const top = 34, bot = H - 28;
            return top + (idx / (trackCount - 1)) * (bot - top);
        };

        chains.forEach((chain, ci) => {
            const y = trackY(ci);
            const span = W - PAD_X * 2;
            chain.forEach((rep, i) => {
                const x = chain.length === 1 ? W / 2 : PAD_X + (i / (chain.length - 1)) * span;
                pos.set(rep, { x, y, free: false });
            });
        });

        if (freeNodes.length) {
            const y = chains.length ? trackY(chains.length) : H * 0.52;
            const span = W - PAD_X * 2;
            freeNodes.forEach((rep, i) => {
                const x = freeNodes.length === 1
                    ? W / 2
                    : PAD_X + (i / (freeNodes.length - 1)) * span;
                // Slight stagger so free points don't look artificially collinear
                const stagger = freeNodes.length >= 3 && i % 2 === 1 ? -10 : 0;
                pos.set(rep, { x, y: y + stagger, free: true });
            });
        }

        return { W, H, pos, chains };
    },

    renderBlueprintSVG(graph) {
        const { W, H, pos } = this.computeBlueprintLayout(graph);
        if (!graph.points.length) {
            return `<svg class="geo-bp-svg" viewBox="0 0 ${W} ${H}">
                <text x="${W / 2}" y="${H / 2 + 4}" text-anchor="middle" class="geo-bp-empty">Empty — click ⤢ Dive to instantiate</text>
            </svg>`;
        }

        // Map saved Dive Canvas coordinates into the Blueprint (uniform aspect-preserving scale)
        const st = Model3.getInstantiatedState();
        if (st.coords instanceof Map && st.coords.size > 0) {
            const cW = st.canvasW || 760;
            const cH = st.canvasH || 360;
            const padX = 12, padTop = 18, padBot = 12;
            const availW = Math.max(1, W - padX * 2);
            const availH = Math.max(1, H - padTop - padBot);
            const scale = Math.min(availW / cW, availH / cH);
            const offX = padX + (availW - cW * scale) / 2;
            const offY = padTop + (availH - cH * scale) / 2;

            graph.groups.forEach((members, rep) => {
                const saved = st.coords.get(rep) || members.map(m => st.coords.get(m)).find(Boolean);
                if (!saved) return;
                const prev = pos.get(rep);
                pos.set(rep, {
                    x: Math.max(10, Math.min(W - 10, offX + saved.x * scale)),
                    y: Math.max(16, Math.min(H - 10, offY + saved.y * scale)),
                    free: prev ? prev.free : Boolean(saved.free)
                });
            });
        }

        const segLines = [];
        const drawnEdges = new Set();
        const addSeg = (u, v) => {
            const ru = graph.find(u), rv = graph.find(v);
            if (!ru || !rv || ru === rv) return;
            const key = ru < rv ? `${ru}|${rv}` : `${rv}|${ru}`;
            if (drawnEdges.has(key)) return;
            drawnEdges.add(key);
            const p1 = pos.get(ru), p2 = pos.get(rv);
            if (!p1 || !p2) return;
            segLines.push(
                `<line class="geo-bp-seg" data-pts="${this.esc(ru)},${this.esc(rv)}" x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" />`
            );
        };

        // Certified Betweenness, Congruence, and SameRay segments
        graph.betweens.forEach(({ a, b, c }) => {
            addSeg(a, b);
            addSeg(b, c);
        });
        (graph.congs || []).forEach(({ a, b, c, d }) => {
            addSeg(a, b);
            addSeg(c, d);
        });
        (graph.sameRays || []).forEach(({ o, a, b }) => {
            addSeg(o, a);
            addSeg(o, b);
        });

        // Collinear (dashed) overlays
        graph.collinearTriples.forEach(([a, b, c]) => {
            const pts = [a, b, c].map(p => pos.get(graph.find(p))).filter(Boolean);
            if (pts.length === 3) {
                segLines.push(
                    `<polyline class="geo-bp-collinear" points="${pts.map(p => `${p.x},${p.y}`).join(' ')}" />`
                );
            }
        });

        // Point nodes
        const nodesHTML = [...graph.groups.entries()].map(([rep, members]) => {
            const p = pos.get(rep);
            if (!p) return '';
            const label = members.join('=');
            const cls = p.free ? 'geo-bp-node free' : 'geo-bp-node';
            return `
                <g class="${cls}" data-rep="${this.esc(rep)}" data-members="${this.esc(members.join(','))}">
                    <circle cx="${p.x}" cy="${p.y}" r="5.5" />
                    <text x="${p.x}" y="${p.y - 10}" text-anchor="middle">${this.esc(label)}</text>
                </g>
            `;
        }).join('');

        // Compact length-fact pill if any |AB| = ... exist
        const lenBadge = graph.lenEqs.length
            ? `<text x="8" y="${H - 8}" class="geo-bp-len-badge">📏 ${graph.lenEqs.length} length fact${graph.lenEqs.length > 1 ? 's' : ''}</text>`
            : '';

        return `
            <svg class="geo-bp-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
                <defs>
                    <pattern id="geoBpGrid" width="16" height="16" patternUnits="userSpaceOnUse">
                        <path d="M 16 0 L 0 0 0 16" fill="none" stroke="rgba(116,185,255,0.09)" stroke-width="0.7" />
                    </pattern>
                </defs>
                <rect width="${W}" height="${H}" fill="url(#geoBpGrid)" />
                <g class="geo-bp-edges">${segLines.join('')}</g>
                <g class="geo-bp-nodes">${nodesHTML}</g>
                ${lenBadge}
            </svg>
        `;
    },

    mountOrUpdateBlueprint(branchIdx = null) {
        if (!Model3.isActive()) {
            document.getElementById('geoBlueprintPanel')?.remove();
            return;
        }
        const rightCol = document.getElementById('rightGoalColumn');
        if (!rightCol) return;

        let panel = document.getElementById('geoBlueprintPanel');
        if (!panel) {
            panel = document.createElement('div');
            panel.id = 'geoBlueprintPanel';
            panel.className = 'geo-blueprint-panel';
            panel.innerHTML = `
                <div class="geo-bp-header">
                    <span class="geo-bp-title">📐 BLUEPRINT</span>
                    <button type="button" class="geo-bp-dive-btn" id="geoDiveBtn"
                            title="Dive into Construction Canvas (Phase 3)"
                            onclick="Controller3.handleDiveClick()">⤢ Dive</button>
                </div>
                <div class="geo-bp-canvas" id="geoBlueprintCanvas"></div>
            `;
            rightCol.prepend(panel);
        }

        const canvas = document.getElementById('geoBlueprintCanvas');
        if (!canvas) return;
        const graph = Model3.buildCanvasOrderGraph();
        canvas.innerHTML = this.renderBlueprintSVG(graph);
        this.bindHoverLinking();
        this.fitRightGoalDoor();
    },

    fitRightGoalDoor() {
        const measure = () => {
            const rightCol = document.getElementById('rightGoalColumn');
            const panel = document.getElementById('geoBlueprintPanel');
            if (!rightCol || !panel) return;
            const parent = rightCol.parentElement;
            const pStyle = parent ? getComputedStyle(parent) : null;
            const padV = pStyle ? (parseFloat(pStyle.paddingTop) + parseFloat(pStyle.paddingBottom)) : 0;
            const availH = Math.max(0, (parent ? parent.clientHeight - padV : rightCol.clientHeight) - 6);
            const bpH = panel.offsetHeight + 8;
            const goalEl = rightCol.querySelector('.goal-display:not(.hidden)');
            const goalH = goalEl ? goalEl.offsetHeight : 0;
            const remH = availH - bpH - goalH;
            const inSub = Boolean(document.getElementById('gameContainer')?.classList.contains('subgoal-layer'));
            const maxScale = inSub ? 0.78 : 0.86;
            const scale = Math.max(0.46, Math.min(maxScale, remH / 192));
            rightCol.style.setProperty('--d3-door-scale', scale.toFixed(3));
        };
        measure();
        requestAnimationFrame(measure);
    },

    highlightBlueprintPoints(pointNames = []) {
        const panel = document.getElementById('geoBlueprintPanel');
        if (!panel) return;
        const set = new Set(pointNames);
        panel.querySelectorAll('.geo-bp-node').forEach(node => {
            const members = (node.dataset.members || '').split(',');
            node.classList.toggle('highlighted', members.some(m => set.has(m)));
        });
        panel.querySelectorAll('.geo-bp-seg').forEach(seg => {
            const pts = (seg.dataset.pts || '').split(',');
            const active = pts.length === 2 && pts.every(p => set.has(p));
            seg.classList.toggle('highlighted', active);
        });
    },

    extractCardPoints(ast) {
        if (!ast) return [];
        if (ast.kind === 'geo_between' || ast.kind === 'geo_collinear' || ast.kind === 'geo_on_segment') return [ast.a, ast.b, ast.c];
        if (ast.kind === 'geo_same_ray') return [ast.o, ast.a, ast.b];
        if (ast.kind === 'geo_cong') return [ast.a, ast.b, ast.c, ast.d];
        if (ast.kind === 'geo_neq' || ast.kind === 'geo_point_eq') return [ast.left, ast.right];
        if (ast.kind === 'geo_len_eq') {
            const s = new Set();
            Model3.getLenTermPatternVars(ast.left, s);
            Model3.getLenTermPatternVars(ast.right, s);
            return [...s];
        }
        return [];
    },

    bindHoverLinking() {
        document.querySelectorAll('.geo-card').forEach(card => {
            if (card.dataset.geoHoverBound) return;
            card.dataset.geoHoverBound = '1';
            card.addEventListener('mouseenter', () => {
                const item = Model.findItemById(card.dataset.itemId);
                if (!item) return;
                this.highlightBlueprintPoints(this.extractCardPoints(Model.parseExpr(item.expr)));
            });
            card.addEventListener('mouseleave', () => this.highlightBlueprintPoints([]));
        });
    },


    /* ---------------- Phase 3: Full-Bleed Dive Mode Canvas ---------------- */

    renderDiveOverlay(diveState) {
        const container = document.getElementById('gameContainer');
        if (!container) return;

        let overlay = document.getElementById('geoDiveOverlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'geoDiveOverlay';
            overlay.className = 'geo-dive-overlay';
            container.appendChild(overlay);
        }

        const inTransport = Boolean(diveState.transportLayer);
        overlay.classList.toggle('in-transport-layer', inTransport);

        const goalHTML = View.renderGoalHTML ? View.renderGoalHTML(Model.state.currentGoal) : this.esc(Model.state.currentGoal);
        const toolBtn = (id, label, title) => `
            <button type="button"
                    class="geo-dive-tool ${diveState.tool === id ? 'active' : ''}"
                    title="${title}"
                    onclick="Controller3.setDiveTool('${id}')">${label}</button>
        `;

        const instItems = Controller3.getInstantiableItems(diveState);
        const instChipsHTML = instItems.length
            ? instItems.map((it, idx) => `
                <div class="geo-inst-chip geo-inst-${it.kind} ${it.imported ? 'geo-inst-imported' : ''}"
                     draggable="${it.imported ? 'false' : 'true'}"
                     data-inst-idx="${idx}"
                     title="${this.esc(it.hint)}">
                    ${this.escWithCong(it.label)}
                </div>
            `).join('')
            : `<span class="geo-dive-cert-empty">No outer bezel items.</span>`;

        const activeCards = inTransport
            ? diveState.canvasItems.map((it, i) => ({ id: `tr-item-${i}`, expr: it.expr }))
            : (Model.getActiveItems() || []).filter(it => {
                const a = Model.parseExpr(it.expr);
                return a && Model3.GEO_KINDS.has(a.kind);
            });

        const seenBezel = new Set();
        const uniqueCards = activeCards.filter(it => {
            const txt = Model.formatExpr(it.expr);
            if (seenBezel.has(txt)) return false;
            seenBezel.add(txt);
            return true;
        });

        const citedKeys = new Set(
            (diveState.rayPause?.citations || []).map(c => Model3.canonicalFactKey(c))
        );

        const bezelHTML = uniqueCards.length
            ? uniqueCards.map(it => {
                const ast = Model.parseExpr(it.expr);
                const txt = Model.formatExpr(it.expr);
                const key = Model3.canonicalFactKey(txt);
                const isEq = ast?.kind === 'geo_len_eq';
                const isCited = citedKeys.has(key);
                const canSuperpose = diveState.tool === 'superpose' && ast?.kind === 'geo_cong';
                return `
                    <div class="geo-dive-bezel-card ${isEq ? 'eq-card' : ''} ${isCited ? 'cited-pulse' : ''} ${canSuperpose ? 'superpose-pick' : ''}"
                         data-expr-key="${this.esc(key)}"
                         title="${this.esc(canSuperpose ? `Click to Superpose ${txt}` : txt)}"
                         ${canSuperpose ? `onclick="Controller3.superposeCongruence('${this.esc(txt)}')"` : ''}>
                        ${this.escWithCong(txt)}
                    </div>
                `;
            }).join('')
            : `<span class="geo-dive-cert-empty">No propositions in scope yet.</span>`;

        const transportBarHTML = this.renderTransportBarHTML(diveState);

        const rayAlertTitle = diveState.rayPause?.kind === 'coincidence'
            ? 'POINT COINCIDENCE DETECTED!'
            : 'BETWEENNESS DETECTED!';

        const citeHTML = diveState.rayPause?.citations?.length
            ? `<div class="geo-ray-alert-cites">Citing: ${diveState.rayPause.citations.map(c => `<span class="geo-cite-chip" data-cite-key="${this.esc(Model3.canonicalFactKey(c))}">${this.escWithCong(c)}</span>`).join(' ')}</div>`
            : '';

        const rayAlertHTML = diveState.rayPause
            ? `
                <div class="geo-ray-alert ${diveState.rayPause.kind === 'coincidence' ? 'coincidence' : ''}">
                    <div class="geo-ray-alert-title">${rayAlertTitle}</div>
                    <div class="geo-ray-alert-formula">${this.esc(diveState.rayPause.formula)}</div>
                    ${citeHTML}
                    <button type="button" class="geo-ray-alert-btn"
                            onclick="Controller3.continueRayPause()">Continue</button>
                </div>
            `
            : '';

        const statusText = diveState.statusMsg
            ? `<div class="geo-dive-status ${diveState.statusKind || ''}">${this.escWithCong(diveState.statusMsg)}</div>`
            : '';

        const goalMet = Controller3.isCurrentGoalOnFloor();
        const emergeLabel = goalMet ? 'Emerge (Goal Ready!)' : 'Emerge';
        const emergeCls = goalMet ? 'geo-dive-emerge-btn goal-ready' : 'geo-dive-emerge-btn';

        const trDepth = (diveState.transportStack || []).length;
        const isCraftLayer = diveState.transportLayer?.kind === 'craft';
        const isSuperposeLayer = diveState.transportLayer?.kind === 'superpose';
        const isMirrorLayer = diveState.transportLayer?.kind === 'mirror';
        const craftReady = isCraftLayer && Controller3.computeExportableTransportInvariants(diveState).length > 0;
        const emergeTrLabel = isCraftLayer
            ? (craftReady ? `&larr; Emerge with ${this.escWithCong(diveState.transportLayer.craftClaim.expr)}` : `&larr; Emerge from Craft`)
            : trDepth > 1
            ? `&larr; Emerge (Depth ${trDepth} &rarr; ${trDepth - 1})`
            : `&larr; Emerge from ${isMirrorLayer ? 'Mirror' : isSuperposeLayer ? 'Superpose' : 'Transport'}`;
        const topActionBtn = inTransport
            ? `<div class="geo-dive-top-actions">
                    <button type="button" class="geo-dive-discard-btn" title="Discard current layer" onclick="Controller3.cancelTransport()">Discard</button>
                    <button type="button" class="geo-dive-emerge-btn ${craftReady ? 'goal-ready' : 'transport-emerge'}" onclick="Controller3.emergeTransportLayer()">${emergeTrLabel}</button>
               </div>`
            : `<button type="button" class="${emergeCls}" onclick="Controller3.closeDiveMode()">${emergeLabel}</button>`;

        const badgeHTML = inTransport
            ? `<span class="geo-dive-badge transport-badge">${isCraftLayer ? `CRAFT LAYER &middot; ${this.escWithCong(diveState.transportLayer.craftClaim.expr)}` : isMirrorLayer ? 'MIRROR LAYER' : isSuperposeLayer ? 'SUPERPOSE LAYER' : 'TRANSPORT LAYER'} &middot; DEPTH ${trDepth}</span>`
            : `<span class="geo-dive-badge">CONSTRUCTION CANVAS</span>`;

        overlay.innerHTML = `
            <div class="geo-dive-topbar">
                <div class="geo-dive-title-group">
                    ${badgeHTML}
                    ${diveState.tool === 'craft' && Model.parseExpr(Model.state.currentGoalAst || Model.state.currentGoal)?.kind === 'geo_cong'
                        ? `<button type="button" class="geo-dive-goal craft-goal-pick" title="Click to Craft Goal" onclick="Controller3.craftGoalCongruence()">Goal: ${goalHTML}</button>`
                        : `<span class="geo-dive-goal">Goal: ${goalHTML}</span>`}
                </div>
                <div class="geo-dive-tools">
                    ${toolBtn('drag', 'Drag', 'Drag points freely')}
                    <button type="button" class="geo-dive-tool" title="Perturb unconstrained points and radii"
                            onclick="Controller3.wiggleDiveCanvas()">Wiggle</button>
                </div>
                ${topActionBtn}
            </div>
            ${transportBarHTML}
            ${instItems.length ? `
                <div class="geo-dive-inst-bar">
                    <span class="geo-dive-tray-label">${isCraftLayer ? 'BEZEL &rarr; CRAFT' : 'INSTANTIATE'}</span>
                    <div class="geo-dive-tray-list">${instChipsHTML}</div>
                </div>
            ` : ''}
            <div class="geo-dive-stage" id="geoDiveStage">
                ${this.renderDiveSVG(diveState)}
                ${rayAlertHTML}
                ${statusText}
            </div>
            <div class="geo-dive-tray">
                <span class="geo-dive-tray-label">${inTransport ? 'INNER LAYER SCOPE' : 'PROPOSITION BEZEL'}</span>
                <div class="geo-dive-tray-list">${bezelHTML}</div>
            </div>
        `;

        this.bindDivePointerEvents(diveState);
        if (diveState.rayPause && !diveState.rayPause._brewAnimated) {
            diveState.rayPause._brewAnimated = true;
            this.animateRayCitationBrew(diveState);
        }
    },

    renderTransportBarHTML(diveState) {
        const tr = diveState.transport;
        const pts = diveState.tool === 'craft' ? (diveState.craft?.pts || []) : [];

        if (pts.length) {
            const slots = [pts[0] || '?', pts[1] || '?', pts[2] || '?', pts[3] || '?'];
            return `
                <div class="geo-transport-bar minimal">
                    <code>${this.esc(slots[0] + slots[1])} &cong; ${this.esc(slots[2] + slots[3])}</code>
                    ${pts.length === 4 ? `<button type="button" class="geo-tr-btn enter" onclick="Controller3.submitCraftClaim()">Craft</button>` : ''}
                    <button type="button" class="geo-tr-btn cancel" onclick="Controller3.clearCraftClaim()">Clear</button>
                </div>
            `;
        }

        if (!tr) return '';

        let btns = '';
        if (tr.stage === 'select_set' && tr.selectedPts?.length) {
            btns = `
                <button type="button" class="geo-tr-btn" onclick="Controller3.expandTransportSelectionConnected()">+ Connected</button>
                <button type="button" class="geo-tr-btn primary" onclick="Controller3.advanceTransportToTransform()">Next &rarr;</button>
            `;
        } else if (tr.stage === 'ready') {
            const reflectBtn = tr.dirRep
                ? `<button type="button" class="geo-tr-btn reflect ${tr.reflected ? 'active' : ''}" onclick="Controller3.toggleTransportReflect()">&#8644; Reflect${tr.reflected ? ' (ON)' : ''}</button>`
                : '';
            btns = `
                ${reflectBtn}
                <button type="button" class="geo-tr-btn enter" onclick="Controller3.enterTransportLayer()">Apply Transport &rarr;</button>
            `;
        }

        return `
            <div class="geo-transport-bar minimal">
                ${btns}
                <button type="button" class="geo-tr-btn cancel" onclick="Controller3.cancelTransport()">Cancel</button>
            </div>
        `;
    },

    buildDiveSVGLayers(diveState) {
        const { graph, coords, rayStart, lastBeam, transport, transportLayer } = diveState;
        const sSet = transportLayer?.movedPoints || new Set();
        const traceSet = Controller3.getAllTracePoints ? Controller3.getAllTracePoints(diveState) : new Set();

        const segLines = [];
        const drawn = new Set();
        graph.betweens.forEach(({ a, b, c }) => {
            [[a, b], [b, c]].forEach(([u, v]) => {
                const ru = graph.find(u), rv = graph.find(v);
                if (ru === rv) return;
                const key = ru < rv ? `${ru}|${rv}` : `${rv}|${ru}`;
                if (drawn.has(key)) return;
                drawn.add(key);
                const p1 = coords.get(ru), p2 = coords.get(rv);
                if (!p1 || !p2) return;
                const membersU = graph.groups.get(ru) || [ru];
                const membersV = graph.groups.get(rv) || [rv];
                const isMovedSeg = sSet.size && membersU.some(m => sSet.has(m)) && membersV.some(m => sSet.has(m));
                const isTraceSeg = !isMovedSeg && traceSet.size && (membersU.every(m => traceSet.has(m)) || membersV.every(m => traceSet.has(m)));
                segLines.push(`<line class="geo-dive-seg ${isMovedSeg ? 'transported-seg' : isTraceSeg ? 'tr-trace-seg' : ''}" x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" />`);
            });
        });

        // Draw congruence segment guides (AB ≅ CD) when not already covered by Between edges
        (graph.congs || []).forEach(({ a, b, c, d }) => {
            [[a, b], [c, d]].forEach(([u, v]) => {
                const ru = graph.find(u), rv = graph.find(v);
                if (ru === rv) return;
                const key = ru < rv ? `${ru}|${rv}` : `${rv}|${ru}`;
                if (drawn.has(key)) return;
                drawn.add(key);
                const p1 = coords.get(ru), p2 = coords.get(rv);
                if (!p1 || !p2) return;
                const membersU = graph.groups.get(ru) || [ru];
                const membersV = graph.groups.get(rv) || [rv];
                const isMovedSeg = sSet.size && membersU.some(m => sSet.has(m)) && membersV.some(m => sSet.has(m));
                const isTraceSeg = !isMovedSeg && traceSet.size && (membersU.every(m => traceSet.has(m)) || membersV.every(m => traceSet.has(m)));
                segLines.push(`<line class="geo-dive-cong-seg ${isMovedSeg ? 'transported-seg' : isTraceSeg ? 'tr-trace-seg' : ''}" x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" />`);
            });
        });

        // Draw subtle dashed ray guides for SameRay(o, a, b)
        const rayLines = [];
        const drawnRays = new Set();
        (graph.sameRays || []).forEach(({ o, a, b }) => {
            const ro = graph.find(o), ra = graph.find(a), rb = graph.find(b);
            const po = coords.get(ro), pa = coords.get(ra), pb = coords.get(rb);
            if (!po || !pa || !pb) return;
            const far = Math.hypot(pa.x - po.x, pa.y - po.y) >= Math.hypot(pb.x - po.x, pb.y - po.y) ? pa : pb;
            const key = `${ro}|${Math.round(far.x)}|${Math.round(far.y)}`;
            if (drawnRays.has(key)) return;
            drawnRays.add(key);
            rayLines.push(`<line class="geo-dive-ray-guide" x1="${po.x}" y1="${po.y}" x2="${far.x}" y2="${far.y}" />`);
        });

        let ghostHTML = '';
        if (transport && transport.ghostPoints?.length) {
            const gPts = transport.ghostPoints;
            const ghostCls = transport.stage === 'ready' ? 'geo-ghost-aligned' : 'geo-ghost-pinned';
            const srcPos = coords.get(transport.sourceRep);
            const ancPos = coords.get(transport.anchorRep);
            if (srcPos && ancPos) {
                const dist = Math.hypot(ancPos.x - srcPos.x, ancPos.y - srcPos.y);
                if (dist > 6) {
                    const mx = (srcPos.x + ancPos.x) / 2;
                    const my = (srcPos.y + ancPos.y) / 2 - Math.min(55, dist * 0.22);
                    ghostHTML += `<path class="geo-superimposed-arc" d="M ${srcPos.x} ${srcPos.y} Q ${mx} ${my} ${ancPos.x} ${ancPos.y}" />`;
                }
            }
            for (let i = 0; i < gPts.length - 1; i++) {
                ghostHTML += `<line class="${ghostCls}-line" x1="${gPts[i].x}" y1="${gPts[i].y}" x2="${gPts[i + 1].x}" y2="${gPts[i + 1].y}" />`;
            }
            gPts.forEach(gp => {
                ghostHTML += `
                    <g class="${ghostCls}-node">
                        <circle cx="${gp.x}" cy="${gp.y}" r="11" />
                        <text x="${gp.x}" y="${gp.y + 24}" text-anchor="middle">${this.esc(gp.label)}</text>
                    </g>
                `;
            });
        }

        let beamHTML = '';
        if (lastBeam) {
            const p1 = coords.get(graph.find(lastBeam.from));
            const p2 = coords.get(graph.find(lastBeam.to));
            if (p1 && p2) {
                const bx = lastBeam.curX ?? p2.x;
                const by = lastBeam.curY ?? p2.y;
                beamHTML += `<line class="geo-dive-beam" x1="${p1.x}" y1="${p1.y}" x2="${bx}" y2="${by}" />`;
                (lastBeam.hits || []).forEach(h => {
                    const ph = coords.get(graph.find(h));
                    if (ph) {
                        const isPaused = diveState.rayPause && graph.find(diveState.rayPause.mid) === graph.find(h);
                        beamHTML += `<circle class="${isPaused ? 'geo-dive-ping-red' : 'geo-dive-ping'}" cx="${ph.x}" cy="${ph.y}" r="18" />`;
                    }
                });
                (lastBeam.decoys || []).forEach(d => {
                    beamHTML += `<line class="geo-dive-wiggle-trail" x1="${d.oldX}" y1="${d.oldY}" x2="${d.newX}" y2="${d.newY}" />`;
                });
            }
        }

        const dragState = diveState.tool === 'drag' ? (diveState.dragActive || diveState.dragPreview) : null;
        const dragSelSet = diveState.tool === 'drag' && diveState.dragSelection instanceof Set
            ? diveState.dragSelection
            : new Set();

        let locusHTML = '';
        if (dragState) {
            const isBlockedPull = Boolean(diveState.dragActive?.blockedPull);
            const cSegCls = isBlockedPull ? 'geo-locus-constraint-seg blocked' : 'geo-locus-constraint-seg';
            (dragState.highlights?.segs || []).forEach(({ r1, r2 }) => {
                const p1 = coords.get(r1), p2 = coords.get(r2);
                if (p1 && p2) {
                    locusHTML += `<line class="${cSegCls}" x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" />`;
                }
            });
            (dragState.highlights?.rays || []).forEach(({ ro, rTip }) => {
                const po = coords.get(ro), pt = coords.get(rTip);
                if (po && pt) {
                    locusHTML += `<line class="geo-locus-constraint-ray" x1="${po.x}" y1="${po.y}" x2="${pt.x}" y2="${pt.y}" />`;
                }
            });

            if (dragState.dim === 1 && dragState.locus) {
                const loc = dragState.locus;
                if (loc.kind === 'circle') {
                    locusHTML += `<circle class="geo-locus-curve" cx="${loc.cx}" cy="${loc.cy}" r="${loc.r}" />`;
                } else if (loc.kind === 'segment' || loc.kind === 'line') {
                    locusHTML += `<line class="geo-locus-curve" x1="${loc.x1}" y1="${loc.y1}" x2="${loc.x2}" y2="${loc.y2}" />`;
                    if (loc.openStart) {
                        locusHTML += `<circle class="geo-locus-open-cap" cx="${loc.x1}" cy="${loc.y1}" r="4.5" />`;
                    }
                    if (loc.openEnd) {
                        locusHTML += `<circle class="geo-locus-open-cap" cx="${loc.x2}" cy="${loc.y2}" r="4.5" />`;
                    }
                }
            }

            if (dragState.dim === 0 && dragState.targets?.length) {
                const ancCur = coords.get(dragState.anchorRep);
                dragState.targets.forEach((t, idx) => {
                    if (ancCur) {
                        locusHTML += `<line class="geo-locus-target-chord" x1="${ancCur.x}" y1="${ancCur.y}" x2="${t.anchorPos.x}" y2="${t.anchorPos.y}" />`;
                    }
                    const mList = [...t.coordsMap.keys()];
                    for (let i = 0; i < mList.length; i++) {
                        for (let j = i + 1; j < mList.length; j++) {
                            const gp1 = t.coordsMap.get(mList[i]);
                            const gp2 = t.coordsMap.get(mList[j]);
                            locusHTML += `<line class="geo-locus-target-seg" x1="${gp1.x}" y1="${gp1.y}" x2="${gp2.x}" y2="${gp2.y}" />`;
                        }
                    }
                    t.coordsMap.forEach((gp, r) => {
                        const isAnc = r === dragState.anchorRep;
                        const lbl = (graph.groups.get(r) || [r]).join('=');
                        locusHTML += `
                            <g class="geo-locus-target ${isAnc ? 'primary' : ''}" data-target-idx="${idx}">
                                <circle class="geo-locus-target-halo" cx="${gp.x}" cy="${gp.y}" r="14" />
                                <circle class="geo-locus-target-dot" cx="${gp.x}" cy="${gp.y}" r="7.5" />
                                <text class="geo-locus-target-label" x="${gp.x}" y="${gp.y + 22}" text-anchor="middle">${this.esc(lbl)}&prime;</text>
                            </g>
                        `;
                    });
                });
            }

            if (diveState.dragActive?.blockedPull) {
                const bp = diveState.dragActive.blockedPull;
                locusHTML += `
                    <line class="geo-locus-blocked-tether" x1="${bp.fromX}" y1="${bp.fromY}" x2="${bp.toX}" y2="${bp.toY}" />
                    <circle class="geo-locus-blocked-knob" cx="${bp.toX}" cy="${bp.toY}" r="5" />
                `;
            }
        }

        const nodesHTML = [...graph.groups.entries()].map(([rep, members]) => {
            const p = coords.get(rep);
            if (!p) return '';
            const hasMoved = sSet.size && members.some(m => sSet.has(m));
            const hasStat = sSet.size && members.some(m => !sSet.has(m));
            const isTraceOnly = !hasMoved && traceSet.size && members.every(m => traceSet.has(m));
            const isFusedCross = hasMoved && hasStat;
            const isMovedOnly = hasMoved && !hasStat;
            const isStatOnly = !hasMoved && hasStat && !isTraceOnly;

            const label = members.join('=');
            const isRaySel = (rayStart && graph.find(rayStart) === rep)
                || (diveState.mirror?.a && graph.find(diveState.mirror.a) === rep)
                || (diveState.craft?.pts?.some(p => graph.find(p) === rep));
            const isTrSelected = transport?.selectedReps?.has(rep);
            const isDragSelected = dragSelSet.has(rep) || Boolean(diveState.dragActive?.movingReps?.has(rep));
            const isTrSrc = transport?.sourceRep === rep;
            const isTrAnchor = transport?.anchorRep === rep;
            const isHit = lastBeam?.hits?.some(h => graph.find(h) === rep);
            const isRedPaused = diveState.rayPause && graph.find(diveState.rayPause.mid) === rep;
            const isCoincident = Boolean(p.coincidentWith);

            const cls = [
                'geo-dive-node',
                p.free ? 'free' : '',
                isFusedCross ? 'tr-fused' : isMovedOnly ? 'tr-moved' : isTraceOnly ? 'tr-trace' : isStatOnly ? 'tr-stationary' : '',
                (isRaySel || isTrSelected || isTrSrc || isTrAnchor) ? 'selected' : '',
                isDragSelected ? 'drag-selected' : '',
                isHit ? 'hit' : '',
                isRedPaused ? 'red-paused' : '',
                isCoincident ? 'coincident' : ''
            ].filter(Boolean).join(' ');

            const labelY = isMovedOnly && isCoincident ? p.y + 22 : p.y - 14;
            const extraRing = isCoincident
                ? `<circle class="geo-coincident-halo" cx="${p.x}" cy="${p.y}" r="14" />`
                : isDragSelected
                ? `<circle class="geo-drag-sel-ring" cx="${p.x}" cy="${p.y}" r="13.5" />`
                : isTrSelected
                ? `<circle class="geo-tr-sel-ring" cx="${p.x}" cy="${p.y}" r="13" />`
                : '';

            return `
                <g class="${cls}" data-rep="${this.esc(rep)}" data-pt="${this.esc(members[0])}">
                    ${extraRing}
                    <circle class="geo-dive-hitarea" cx="${p.x}" cy="${p.y}" r="18" />
                    <circle class="geo-dive-dot" cx="${p.x}" cy="${p.y}" r="8" />
                    <text class="geo-dive-label" x="${p.x}" y="${labelY}" text-anchor="middle">${this.esc(label)}</text>
                </g>
            `;
        }).join('');

        return {
            rayHTML: rayLines.join(''),
            segHTML: segLines.join(''),
            locusHTML,
            beamHTML,
            nodesHTML,
            ghostHTML: `${ghostHTML}${this.renderRulerAndSuperposeSVG(diveState)}`
        };
    },

    updateDiveDragDOM(diveState) {
        const svg = document.getElementById('geoDiveSvg');
        if (!svg) {
            this.renderDiveOverlay(diveState);
            return;
        }
        const layers = this.buildDiveSVGLayers(diveState);
        const rayEl = document.getElementById('geoDiveRayLayer');
        const segEl = document.getElementById('geoDiveSegLayer');
        const locusEl = document.getElementById('geoDiveLocusLayer');
        const beamEl = document.getElementById('geoDiveBeamLayer');
        const nodesEl = document.getElementById('geoDiveNodesLayer');
        const ghostEl = document.getElementById('geoDiveGhostLayer');
        if (!rayEl || !segEl || !locusEl || !nodesEl) {
            this.renderDiveOverlay(diveState);
            return;
        }
        rayEl.innerHTML = layers.rayHTML;
        segEl.innerHTML = layers.segHTML;
        locusEl.innerHTML = layers.locusHTML;
        if (beamEl) beamEl.innerHTML = layers.beamHTML;
        nodesEl.innerHTML = layers.nodesHTML;
        if (ghostEl) ghostEl.innerHTML = layers.ghostHTML;
    },

    renderDiveSVG(diveState) {
        const { W, H, transportLayer } = diveState;
        const layers = this.buildDiveSVGLayers(diveState);

        return `
            <svg id="geoDiveSvg" class="geo-dive-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
                <defs>
                    <pattern id="geoDiveGrid" width="28" height="28" patternUnits="userSpaceOnUse">
                        <path d="M 28 0 L 0 0 0 28" fill="none" stroke="rgba(116,185,255,0.11)" stroke-width="1" />
                    </pattern>
                </defs>
                <rect width="${W}" height="${H}" fill="url(#geoDiveGrid)" />
                ${transportLayer?.kind === 'craft' && transportLayer.stage === 'two_box' ? `
                    <g class="geo-craft-boxes" pointer-events="none">
                        <rect x="20" y="18" width="340" height="${H - 36}" rx="12"
                              fill="rgba(246, 196, 83, 0.06)" stroke="rgba(246, 196, 83, 0.55)" stroke-width="2" stroke-dasharray="7 5" />
                        <text x="36" y="38" fill="#f6c453" font-size="11" font-weight="700" letter-spacing="1.2">SOURCE BOX (${this.esc(transportLayer.craftClaim.src.join(', '))})</text>
                        <line x1="${W / 2}" y1="16" x2="${W / 2}" y2="${H - 16}" stroke="rgba(255,255,255,0.2)" stroke-width="1.5" stroke-dasharray="4 6" />
                        <rect x="400" y="18" width="340" height="${H - 36}" rx="12"
                              fill="rgba(78, 205, 196, 0.06)" stroke="rgba(78, 205, 196, 0.55)" stroke-width="2" stroke-dasharray="7 5" />
                        <text x="416" y="38" fill="#4ecdc4" font-size="11" font-weight="700" letter-spacing="1.2">TARGET BOX (${this.esc(transportLayer.craftClaim.dst.join(', '))})</text>
                    </g>
                ` : ''}
                <g id="geoDiveRayLayer">${layers.rayHTML}</g>
                <g id="geoDiveSegLayer">${layers.segHTML}</g>
                <g id="geoDiveLocusLayer">${layers.locusHTML}</g>
                <g id="geoDiveBeamLayer">${layers.beamHTML}</g>
                <g id="geoDiveNodesLayer">${layers.nodesHTML}</g>
                <g id="geoDiveGhostLayer" pointer-events="none">${layers.ghostHTML}</g>
            </svg>
        `;
    },

    renderRulerAndSuperposeSVG(diveState) {
        let html = '';
        const ma = diveState.mirror?.anim;
        if (ma) {
            const { mx, my, nx, ny, pA, pB, nodes, progress } = ma;
            const span = Math.max(diveState.W, diveState.H) * 1.2;
            const x1 = mx - nx * span, y1 = my - ny * span;
            const x2 = mx + nx * span, y2 = my + ny * span;
            const mirrorAlpha = Math.sin(Math.min(1, progress) * Math.PI) * 0.9 + 0.15;
            html += `
                <g opacity="${mirrorAlpha.toFixed(2)}">
                    <line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"
                          stroke="rgba(129, 236, 236, 0.35)" stroke-width="10" stroke-linecap="round" />
                    <line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"
                          stroke="#dff9fb" stroke-width="2.4" stroke-dasharray="8 5" />
                    <circle cx="${pA.x.toFixed(1)}" cy="${pA.y.toFixed(1)}" r="10" fill="none" stroke="rgba(160, 174, 192, 0.75)" stroke-width="1.6" stroke-dasharray="3 3" />
                    <circle cx="${pB.x.toFixed(1)}" cy="${pB.y.toFixed(1)}" r="10" fill="none" stroke="rgba(160, 174, 192, 0.75)" stroke-width="1.6" stroke-dasharray="3 3" />
                </g>
            `;
            nodes.forEach(n => {
                html += `
                    <g>
                        <line x1="${n.sx.toFixed(1)}" y1="${n.sy.toFixed(1)}" x2="${n.x.toFixed(1)}" y2="${n.y.toFixed(1)}"
                              stroke="rgba(129, 236, 236, 0.35)" stroke-width="1.5" stroke-dasharray="3 4" />
                        <circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="8" fill="#81ecec" stroke="#0c2461" stroke-width="2" />
                        <text x="${n.x.toFixed(1)}" y="${(n.y - 13).toFixed(1)}" text-anchor="middle" fill="#dff9fb" font-size="12" font-weight="700">${this.esc(n.label)}</text>
                    </g>
                `;
            });
        }
        const ra = diveState.retraceAnim;
        if (ra) {
            const fade = Math.min(1, ra.progress * 2.2) * (1 - Math.max(0, ra.progress - 0.85) * 2);
            const segSVG = (ra.segments || []).map(([u, v]) => `
                <line x1="${u.x.toFixed(1)}" y1="${u.y.toFixed(1)}" x2="${v.x.toFixed(1)}" y2="${v.y.toFixed(1)}"
                      stroke="#a29bfe" stroke-width="2.5" stroke-dasharray="5 4" opacity="${(0.55 * fade).toFixed(2)}" />
            `).join('');
            const ptSVG = (ra.points || []).map(gp => {
                const trailColor = gp.isTarget ? '#55efc4' : '#a29bfe';
                const trailOp = gp.isTarget ? 0.75 : 0.28;
                const dotFill = gp.isTarget ? '#55efc4' : '#a29bfe';
                const dotOp = gp.isTarget ? 0.95 : 0.45;
                const r = gp.isTarget ? 8.5 : 6;
                const lbl = ra.progress > 0.55 ? gp.trace : gp.orig;
                return `
                    <line x1="${gp.fromX.toFixed(1)}" y1="${gp.fromY.toFixed(1)}" x2="${gp.x.toFixed(1)}" y2="${gp.y.toFixed(1)}"
                          stroke="${trailColor}" stroke-width="${gp.isTarget ? 2.5 : 1.5}" stroke-dasharray="4 4" opacity="${trailOp}" />
                    <circle cx="${gp.x.toFixed(1)}" cy="${gp.y.toFixed(1)}" r="${r}"
                            fill="${dotFill}" stroke="#1b2234" stroke-width="1.5" opacity="${dotOp}" />
                    <text x="${gp.x.toFixed(1)}" y="${(gp.y - 12).toFixed(1)}" text-anchor="middle"
                          fill="${dotFill}" font-size="${gp.isTarget ? 13 : 11}" font-weight="700" opacity="${dotOp}">
                        ${this.esc(lbl)}
                    </text>
                `;
            }).join('');
            html += `<g pointer-events="none">${segSVG}${ptSVG}</g>`;
        }

        const sa = diveState.superposeAnim;
        if (sa) {
            html += `
                <g>
                    <line x1="${sa.ax.toFixed(1)}" y1="${sa.ay.toFixed(1)}" x2="${sa.bx.toFixed(1)}" y2="${sa.by.toFixed(1)}"
                          stroke="#f6c453" stroke-width="4" stroke-dasharray="6 4" opacity="0.92" />
                    <circle cx="${sa.ax.toFixed(1)}" cy="${sa.ay.toFixed(1)}" r="9" fill="#f6c453" stroke="#1b2234" stroke-width="2" />
                    <circle cx="${sa.bx.toFixed(1)}" cy="${sa.by.toFixed(1)}" r="9" fill="#f6c453" stroke="#1b2234" stroke-width="2" />
                    <text x="${sa.ax.toFixed(1)}" y="${(sa.ay - 14).toFixed(1)}" text-anchor="middle" fill="#ffe699" font-size="13" font-weight="700">${this.esc(sa.aLabel)}</text>
                    <text x="${sa.bx.toFixed(1)}" y="${(sa.by - 14).toFixed(1)}" text-anchor="middle" fill="#ffe699" font-size="13" font-weight="700">${this.esc(sa.bLabel)}</text>
                </g>
            `;
        }
        return html;
    },

    bindDivePointerEvents(diveState) {
        const svg = document.getElementById('geoDiveSvg');
        if (!svg) return;

        const toSvgCoords = (ev) => {
            const rect = svg.getBoundingClientRect();
            return {
                x: Math.max(28, Math.min(diveState.W - 28, ((ev.clientX - rect.left) / rect.width) * diveState.W)),
                y: Math.max(32, Math.min(diveState.H - 28, ((ev.clientY - rect.top) / rect.height) * diveState.H))
            };
        };

        // Drag-from-bezel -> drop onto construction canvas
        const overlay = document.getElementById('geoDiveOverlay');
        overlay?.querySelectorAll('.geo-inst-chip[draggable="true"]').forEach(chip => {
            chip.addEventListener('dragstart', (ev) => {
                const idx = chip.dataset.instIdx;
                Controller3._draggingInstIdx = Number(idx);
                ev.dataTransfer?.setData('text/plain', idx);
                if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'copy';
                chip.classList.add('dragging');
            });
            chip.addEventListener('dragend', () => {
                chip.classList.remove('dragging');
                Controller3._draggingInstIdx = null;
                svg.parentElement?.classList.remove('geo-drop-active');
            });
        });

        const dropZone = svg.parentElement || svg;
        dropZone.ondragover = (ev) => {
            if (Controller3._draggingInstIdx === null || Controller3._draggingInstIdx === undefined) return;
            ev.preventDefault();
            if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy';
            dropZone.classList.add('geo-drop-active');
        };
        dropZone.ondragleave = (ev) => {
            if (!dropZone.contains(ev.relatedTarget)) {
                dropZone.classList.remove('geo-drop-active');
            }
        };
        dropZone.ondrop = (ev) => {
            const raw = ev.dataTransfer?.getData('text/plain');
            const idx = raw !== undefined && raw !== '' ? Number(raw) : Controller3._draggingInstIdx;
            dropZone.classList.remove('geo-drop-active');
            Controller3._draggingInstIdx = null;
            if (Number.isNaN(idx) || idx === null || idx === undefined) return;
            ev.preventDefault();
            Controller3.instantiateDiveItem(idx, toSvgCoords(ev));
        };

        let dragPending = null; // { rep, pt, startX, startY, shiftKey, active }
        let marqueeDrag = null; // { startX, startY, curX, curY, shiftKey, moved }
        let trPendingDrag = null; // { pt, rep, startX, startY, active }

        svg.addEventListener('pointerdown', (ev) => {
            const targetEl = ev.target.closest?.('.geo-locus-target');
            if (targetEl) {
                ev.stopPropagation();
                Controller3.selectDragTargetOption(Number(targetEl.dataset.targetIdx));
                return;
            }

            const node = ev.target.closest?.('.geo-dive-node');
            if (node) {
                ev.stopPropagation();
                if (diveState.tool === 'raytrace' || diveState.tool === 'mirror' || diveState.tool === 'craft' || diveState.tool === 'retrace') {
                    Controller3.handleDivePointClick(node.dataset.pt);
                    return;
                }
                if (diveState.tool === 'transport') {
                    const tr = diveState.transport;
                    const rep = node.dataset.rep;
                    const canStartDrag = tr
                        && (tr.stage === 'select_set' || tr.stage === 'pick_source')
                        && tr.selectedReps?.has(rep);
                    if (canStartDrag) {
                        const pt = toSvgCoords(ev);
                        trPendingDrag = { pt: node.dataset.pt, rep, startX: pt.x, startY: pt.y, active: false };
                        svg.setPointerCapture?.(ev.pointerId);
                        return;
                    }
                    Controller3.handleDivePointClick(node.dataset.pt);
                    return;
                }
                const pt = toSvgCoords(ev);
                dragPending = {
                    rep: node.dataset.rep,
                    pt: node.dataset.pt,
                    startX: pt.x,
                    startY: pt.y,
                    shiftKey: ev.shiftKey,
                    active: false
                };
                svg.setPointerCapture?.(ev.pointerId);
                return;
            }

            if (diveState.tool !== 'drag') return;
            const pt = toSvgCoords(ev);
            marqueeDrag = {
                startX: pt.x,
                startY: pt.y,
                curX: pt.x,
                curY: pt.y,
                shiftKey: ev.shiftKey,
                moved: false
            };
            svg.setPointerCapture?.(ev.pointerId);
        });

        svg.addEventListener('pointermove', (ev) => {
            if (trPendingDrag) {
                const pt = toSvgCoords(ev);
                if (!trPendingDrag.active) {
                    if (Math.hypot(pt.x - trPendingDrag.startX, pt.y - trPendingDrag.startY) > 6) {
                        trPendingDrag.active = Controller3.startTransportAnchorDrag(trPendingDrag.pt);
                    }
                }
                if (trPendingDrag.active) {
                    Controller3.updateTransportAnchorDrag(pt.x, pt.y);
                }
                return;
            }
            if (diveState.tool === 'transport' && diveState.transport?.stage === 'pinned') {
                const pt = toSvgCoords(ev);
                Controller3.updateTransportGhostPivot(pt.x, pt.y);
                return;
            }
            if (dragPending) {
                const pt = toSvgCoords(ev);
                if (!dragPending.active) {
                    if (Math.hypot(pt.x - dragPending.startX, pt.y - dragPending.startY) > 5) {
                        dragPending.active = true;
                        const moving = Controller3.getActiveDragSet(diveState, dragPending.rep);
                        Controller3.beginRigidDrag(moving, dragPending.rep);
                    } else {
                        return;
                    }
                }
                Controller3.updateRigidDrag(pt.x, pt.y);
                return;
            }
            if (marqueeDrag) {
                const pt = toSvgCoords(ev);
                marqueeDrag.curX = pt.x;
                marqueeDrag.curY = pt.y;
                if (Math.hypot(pt.x - marqueeDrag.startX, pt.y - marqueeDrag.startY) > 5) {
                    marqueeDrag.moved = true;
                }
                const ghostLayer = document.getElementById('geoDiveGhostLayer');
                if (ghostLayer && marqueeDrag.moved) {
                    const x = Math.min(marqueeDrag.startX, marqueeDrag.curX);
                    const y = Math.min(marqueeDrag.startY, marqueeDrag.curY);
                    const w = Math.abs(marqueeDrag.curX - marqueeDrag.startX);
                    const h = Math.abs(marqueeDrag.curY - marqueeDrag.startY);
                    ghostLayer.innerHTML = `<rect class="geo-drag-marquee" x="${x}" y="${y}" width="${w}" height="${h}" rx="4" />`;
                }
            }
        });

        const endDrag = () => {
            if (trPendingDrag) {
                const info = trPendingDrag;
                trPendingDrag = null;
                if (info.active) {
                    Controller3.finishTransportAnchorDrag();
                } else {
                    Controller3.handleDivePointClick(info.pt);
                }
                return;
            }
            if (dragPending) {
                const info = dragPending;
                dragPending = null;
                if (info.active) {
                    Controller3.endRigidDrag();
                } else {
                    Controller3.toggleDragSelectRep(info.rep, true);
                }
                return;
            }
            if (marqueeDrag) {
                const mq = marqueeDrag;
                marqueeDrag = null;
                if (!mq.moved) {
                    Controller3.clearDragSelection();
                } else {
                    const minX = Math.min(mq.startX, mq.curX);
                    const maxX = Math.max(mq.startX, mq.curX);
                    const minY = Math.min(mq.startY, mq.curY);
                    const maxY = Math.max(mq.startY, mq.curY);
                    const hits = [];
                    diveState.coords.forEach((p, rep) => {
                        if (p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY) {
                            hits.push(rep);
                        }
                    });
                    Controller3.setDragSelectionReps(hits, mq.shiftKey);
                }
            }
        };
        svg.addEventListener('pointerup', endDrag);
        svg.addEventListener('pointercancel', endDrag);
    },

    animateRayCitationBrew(diveState) {
        const overlay = document.getElementById('geoDiveOverlay');
        if (!overlay) return;
        const alertBox = overlay.querySelector('.geo-ray-alert');
        if (!alertBox) return;

        const citeChips = [...alertBox.querySelectorAll('.geo-cite-chip')];
        if (!citeChips.length) return;

        const bezelCards = [...overlay.querySelectorAll('.geo-dive-bezel-card')];
        const cardByKey = new Map();
        bezelCards.forEach(card => {
            const k = card.dataset.exprKey;
            if (k && !cardByKey.has(k)) cardByKey.set(k, card);
        });

        const formulaEl = alertBox.querySelector('.geo-ray-alert-formula');
        let lastFinish = 0;

        citeChips.forEach((chip, idx) => {
            const key = chip.dataset.citeKey;
            const srcCard = key ? cardByKey.get(key) : null;
            if (!srcCard) return;

            const srcRect = srcCard.getBoundingClientRect();
            const dstRect = chip.getBoundingClientRect();
            if (!srcRect.width || !dstRect.width) return;

            chip.style.opacity = '0';
            chip.style.transform = 'scale(0.75)';

            const delay = idx * 160;
            const flightMs = 700;
            lastFinish = Math.max(lastFinish, delay + flightMs);

            setTimeout(() => {
                if (!document.body.contains(chip)) return;
                const flyer = document.createElement('div');
                flyer.className = 'geo-cite-flyer';
                flyer.innerHTML = chip.innerHTML;
                flyer.style.left = `${srcRect.left}px`;
                flyer.style.top = `${srcRect.top}px`;
                flyer.style.minWidth = `${Math.min(srcRect.width, 180)}px`;
                document.body.appendChild(flyer);

                // Force layout before transitioning to destination
                flyer.getBoundingClientRect();
                flyer.style.left = `${dstRect.left}px`;
                flyer.style.top = `${dstRect.top}px`;
                flyer.style.transform = 'scale(0.95)';

                setTimeout(() => {
                    flyer.remove();
                    if (!document.body.contains(chip)) return;
                    chip.style.opacity = '1';
                    chip.style.transform = 'scale(1)';
                    chip.classList.add('geo-cite-landed');
                }, flightMs);
            }, delay);
        });

        if (lastFinish > 0) {
            setTimeout(() => {
                if (!document.body.contains(alertBox)) return;
                if (formulaEl) {
                    formulaEl.classList.remove('geo-brew-pop');
                    void formulaEl.offsetWidth;
                    formulaEl.classList.add('geo-brew-pop');
                }
                if (typeof View !== 'undefined' && typeof View.spawnBrewBubbles === 'function') {
                    View.spawnBrewBubbles(alertBox);
                }
            }, lastFinish + 20);
        }
    },

    removeDiveOverlay() {
        document.querySelectorAll('.geo-cite-flyer').forEach(el => el.remove());
        document.getElementById('geoDiveOverlay')?.remove();
    },

    installViewHooks() {
        if (View._dungeon3HooksInstalled) return;
        View._dungeon3HooksInstalled = true;

        const registerTripleRel = (kind, fnLabel, cls) => {
            const formula = (ast, opts = {}) => {
                const content = `<span class="geo-rel-name">${fnLabel}</span>(${this.renderPointChip(ast.a)}, ${this.renderPointChip(ast.b)}, ${this.renderPointChip(ast.c)})`;
                return opts.nested ? `<span class="formula-subpill">${content}</span>` : content;
            };
            View.registerAstRenderer(kind, {
                desktopCard: (item) => this.createGeoCardHTML(item, formula(Model.parseExpr(item.expr)), cls),
                formula,
                goal: (ast) => this.renderGeoGoalHTML(ast),
                miniPattern: (pat) =>
                    `<span class="mini-pill geo-mini-pill">${fnLabel}(${this.renderPointVar(pat.a)}, ${this.renderPointVar(pat.b)}, ${this.renderPointVar(pat.c)})</span>`,
                brewPattern: (pat, isConc) =>
                    `<span class="geo-rel-name">${fnLabel}</span>(${this.renderPointVar(pat.a, isConc, true)}, ${this.renderPointVar(pat.b, isConc, true)}, ${this.renderPointVar(pat.c, isConc, true)})`,
                formatPattern: (pat) => `${fnLabel}(?${pat.a}, ?${pat.b}, ?${pat.c})`
            });
        };

        const relLabelHTML = (full, short) => (short && short !== full)
            ? `<span class="geo-rel-name" title="${full}"><span class="geo-rel-full">${full}</span><span class="geo-rel-short">${short}</span></span>`
            : `<span class="geo-rel-name">${full}</span>`;

        const betweenFormula = (ast, opts = {}) => {
            const tip = `Between(${this.esc(ast.a)}, ${this.esc(ast.b)}, ${this.esc(ast.c)})`;
            const content = `<span class="geo-between-sym" title="${tip}">${this.renderPointChip(ast.a)}<span class="geo-btw-dash">–</span>${this.renderPointChip(ast.b)}<span class="geo-btw-dash">–</span>${this.renderPointChip(ast.c)}</span>`;
            return opts.nested ? `<span class="formula-subpill">${content}</span>` : content;
        };
        View.registerAstRenderer('geo_between', {
            desktopCard: (item) => this.createGeoCardHTML(item, betweenFormula(Model.parseExpr(item.expr)), 'geo-between-box'),
            formula: betweenFormula,
            goal: (ast) => this.renderGeoGoalHTML(ast),
            miniPattern: (pat) =>
                `<span class="mini-pill geo-mini-pill" title="Between(?${this.esc(pat.a)}, ?${this.esc(pat.b)}, ?${this.esc(pat.c)})">${this.renderPointVar(pat.a)}–${this.renderPointVar(pat.b)}–${this.renderPointVar(pat.c)}</span>`,
            brewPattern: (pat, isConc) =>
                `<span class="geo-between-sym">${this.renderPointVar(pat.a, isConc, true)}<span class="geo-btw-dash">–</span>${this.renderPointVar(pat.b, isConc, true)}<span class="geo-btw-dash">–</span>${this.renderPointVar(pat.c, isConc, true)}</span>`,
            formatPattern: (pat) => `?${pat.a}–?${pat.b}–?${pat.c}`
        });

        const colFormula = (ast, opts = {}) => {
            const content = `${relLabelHTML('Collinear', 'Col')}(${this.renderPointChip(ast.a)}, ${this.renderPointChip(ast.b)}, ${this.renderPointChip(ast.c)})`;
            return opts.nested ? `<span class="formula-subpill">${content}</span>` : content;
        };
        View.registerAstRenderer('geo_collinear', {
            desktopCard: (item) => this.createGeoCardHTML(item, colFormula(Model.parseExpr(item.expr)), 'geo-collinear-box'),
            formula: colFormula,
            goal: (ast) => this.renderGeoGoalHTML(ast),
            miniPattern: (pat) =>
                `<span class="mini-pill geo-mini-pill" title="Collinear">Col(${this.renderPointVar(pat.a)}, ${this.renderPointVar(pat.b)}, ${this.renderPointVar(pat.c)})</span>`,
            brewPattern: (pat, isConc) =>
                `${relLabelHTML('Collinear', 'Col')}(${this.renderPointVar(pat.a, isConc, true)}, ${this.renderPointVar(pat.b, isConc, true)}, ${this.renderPointVar(pat.c, isConc, true)})`,
            formatPattern: (pat) => `Collinear(?${pat.a}, ?${pat.b}, ?${pat.c})`
        });

        const registerVariadicRel = (kind, fnLabel, shortLabel, cls) => {
            const formula = (ast, opts = {}) => {
                const args = (ast.points || []).map(pt => this.renderPointChip(pt)).join(', ');
                const content = `${relLabelHTML(fnLabel, shortLabel)}(${args})`;
                return opts.nested ? `<span class="formula-subpill">${content}</span>` : content;
            };
            View.registerAstRenderer(kind, {
                desktopCard: (item) => this.createGeoCardHTML(item, formula(Model.parseExpr(item.expr)), cls),
                formula,
                goal: (ast) => this.renderGeoGoalHTML(ast),
                miniPattern: (pat) => {
                    const args = (pat.points || []).map(pt => this.renderPointVar(pt)).join(', ');
                    return `<span class="mini-pill geo-mini-pill" title="${fnLabel}">${shortLabel}(${args})</span>`;
                },
                brewPattern: (pat, isConc) => {
                    const args = (pat.points || []).map(pt => this.renderPointVar(pt, isConc, true)).join(', ');
                    return `${relLabelHTML(fnLabel, shortLabel)}(${args})`;
                },
                formatPattern: (pat) => `${fnLabel}(${(pat.points || []).map(pt => `?${pt}`).join(', ')})`
            });
        };

        registerVariadicRel('geo_coincident', 'Coincident', 'Coin', 'geo-coincident-box');
        registerVariadicRel('geo_distinct', 'Distinct', 'Dis', 'geo-distinct-box');

        const sameRayFormula = (ast, opts = {}) => {
            const content = `${relLabelHTML('SameRay', 'SR')}(${this.renderPointChip(ast.o)}, ${this.renderPointChip(ast.a)}, ${this.renderPointChip(ast.b)})`;
            return opts.nested ? `<span class="formula-subpill">${content}</span>` : content;
        };
        View.registerAstRenderer('geo_same_ray', {
            desktopCard: (item) => this.createGeoCardHTML(item, sameRayFormula(Model.parseExpr(item.expr)), 'geo-sameray-box'),
            formula: sameRayFormula,
            goal: (ast) => this.renderGeoGoalHTML(ast),
            miniPattern: (pat) =>
                `<span class="mini-pill geo-mini-pill">SameRay(${this.renderPointVar(pat.o)}, ${this.renderPointVar(pat.a)}, ${this.renderPointVar(pat.b)})</span>`,
            brewPattern: (pat, isConc) =>
                `<span class="geo-rel-name">SameRay</span>(${this.renderPointVar(pat.o, isConc, true)}, ${this.renderPointVar(pat.a, isConc, true)}, ${this.renderPointVar(pat.b, isConc, true)})`,
            formatPattern: (pat) => `SameRay(?${pat.o}, ?${pat.a}, ?${pat.b})`
        });

        const onSegFormula = (ast, opts = {}) => {
            const content = `${relLabelHTML('OnSegment', 'OnSeg')}(${this.renderPointChip(ast.b)}, ${this.renderPointChip(ast.a)}, ${this.renderPointChip(ast.c)})`;
            return opts.nested ? `<span class="formula-subpill">${content}</span>` : content;
        };
        View.registerAstRenderer('geo_on_segment', {
            desktopCard: (item) => this.createGeoCardHTML(item, onSegFormula(Model.parseExpr(item.expr)), 'geo-onseg-card'),
            formula: onSegFormula,
            goal: (ast) => this.renderGeoGoalHTML(ast),
            miniPattern: (pat) =>
                `<span class="mini-pill geo-mini-pill">OnSegment(${this.renderPointVar(pat.b)}, ${this.renderPointVar(pat.a)}, ${this.renderPointVar(pat.c)})</span>`,
            brewPattern: (pat, isConc) =>
                `<span class="geo-rel-name">OnSegment</span>(${this.renderPointVar(pat.b, isConc, true)}, ${this.renderPointVar(pat.a, isConc, true)}, ${this.renderPointVar(pat.c, isConc, true)})`,
            formatPattern: (pat) => `OnSegment(?${pat.b}, ?${pat.a}, ?${pat.c})`
        });

        const registerBinaryPt = (kind, op, cls) => {
            const formula = (ast, opts = {}) => {
                const content = `${this.renderPointChip(ast.left)}<span class="geo-op">${op}</span>${this.renderPointChip(ast.right)}`;
                return opts.nested ? `<span class="formula-subpill">${content}</span>` : content;
            };
            View.registerAstRenderer(kind, {
                desktopCard: (item) => this.createGeoCardHTML(item, formula(Model.parseExpr(item.expr)), cls),
                formula,
                goal: (ast) => this.renderGeoGoalHTML(ast),
                miniPattern: (pat) =>
                    `<span class="mini-pill geo-mini-pill">${this.renderPointVar(pat.left)} ${op} ${this.renderPointVar(pat.right)}</span>`,
                brewPattern: (pat, isConc) =>
                    `${this.renderPointVar(pat.left, isConc, true)}<span class="geo-op">${op}</span>${this.renderPointVar(pat.right, isConc, true)}`,
                formatPattern: (pat) => `?${pat.left} ${op} ?${pat.right}`
            });
        };

        registerBinaryPt('geo_point_eq', '=', 'geo-eq-box');
        registerBinaryPt('geo_neq', '≠', 'geo-neq-box');

        const congFormula = (ast, opts = {}) => {
            const content = `<span class="geo-seg">${this.renderPointChip(ast.a)}${this.renderPointChip(ast.b)}</span><span class="geo-op geo-cong-op">≅</span><span class="geo-seg">${this.renderPointChip(ast.c)}${this.renderPointChip(ast.d)}</span>`;
            return opts.nested ? `<span class="formula-subpill">${content}</span>` : content;
        };
        View.registerAstRenderer('geo_cong', {
            desktopCard: (item) => this.createGeoCardHTML(item, congFormula(Model.parseExpr(item.expr)), 'geo-cong-box'),
            formula: congFormula,
            goal: (ast) => this.renderGeoGoalHTML(ast),
            miniPattern: (pat) =>
                `<span class="mini-pill geo-mini-pill">${this.renderPointVar(pat.a)}${this.renderPointVar(pat.b)} ≅ ${this.renderPointVar(pat.c)}${this.renderPointVar(pat.d)}</span>`,
            brewPattern: (pat, isConc) =>
                `${this.renderPointVar(pat.a, isConc, true)}${this.renderPointVar(pat.b, isConc, true)}<span class="geo-op geo-cong-op">≅</span>${this.renderPointVar(pat.c, isConc, true)}${this.renderPointVar(pat.d, isConc, true)}`,
            formatPattern: (pat) => `?${pat.a}?${pat.b} ≅ ?${pat.c}?${pat.d}`
        });

        const lenEqFormula = (ast, opts = {}) => {
            const content = `${this.renderLenTermHTML(ast.left)}<span class="geo-op">=</span>${this.renderLenTermHTML(ast.right)}`;
            return opts.nested ? `<span class="formula-subpill">${content}</span>` : content;
        };
        View.registerAstRenderer('geo_len_eq', {
            desktopCard: (item) => this.createGeoCardHTML(item, lenEqFormula(Model.parseExpr(item.expr)), 'geo-len-box'),
            formula: lenEqFormula,
            goal: (ast) => this.renderGeoGoalHTML(ast),
            miniPattern: (pat) =>
                `<span class="mini-pill geo-mini-pill geo-mini-len">${this.renderLenTermHTML(pat.left, { isPattern: true })} = ${this.renderLenTermHTML(pat.right, { isPattern: true })}</span>`,
            brewPattern: (pat, isConc) =>
                `${this.renderLenTermHTML(pat.left, { isPattern: true, isConclusion: isConc, isBrew: true })}<span class="geo-op">=</span>${this.renderLenTermHTML(pat.right, { isPattern: true, isConclusion: isConc, isBrew: true })}`,
            formatPattern: (pat) =>
                `${this.formatLenTermPattern(pat.left)} = ${this.formatLenTermPattern(pat.right)}`
        });

        // Make Point chips in LOCAL draggable
        const origRenderLevelNamesHTML = View.renderLevelNamesHTML.bind(View);
        View.renderLevelNamesHTML = (levelId = Model.state.currentLevelId, hintHTML = null) => {
            const html = origRenderLevelNamesHTML(levelId, hintHTML);
            if (!Model3.isActive()) return html;
            const tpl = document.createElement('template');
            tpl.innerHTML = html.trim();
            const root = tpl.content.firstElementChild;
            root?.querySelectorAll('#floorLocalsLegend .floor-name-tag[data-type="Point"]').forEach(tag => {
                const ptName = tag.dataset.name;
                tag.querySelector('.floor-name-type')?.remove();
                tag.classList.add('geo-point-chip');
                tag.setAttribute('draggable', 'true');
                tag.setAttribute('ondragstart', `Controller3.dragPointChip(event, '${ptName.replace(/'/g, "\\'")}')`);
                tag.setAttribute('ondragend', 'Controller3.endPointDrag()');
                tag.setAttribute('title', `Point ${ptName} (drag onto ?A slots or A = A goals)`);
            });
            return root ? root.outerHTML : html;
        };

        ['renderWorkspace', 'renderWorkspaceItems', 'updateGoalDisplay'].forEach(fnName => {
            if (typeof View[fnName] !== 'function') return;
            const orig = View[fnName].bind(View);
            View[fnName] = (...args) => {
                const res = orig(...args);
                if (Model3.isActive()) this.mountOrUpdateBlueprint();
                return res;
            };
        });
    }
};