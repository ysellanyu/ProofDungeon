/**
 * Dungeon 3: Euclidean Geometry — Model Extensions & OrderGraph Engine
 * AST kinds:
 *  - geo_between:  Between(A, B, C)
 *  - geo_collinear: Collinear(A, B, C)
 *  - geo_neq:      A ≠ B
 *  - geo_point_eq: A = B
 *  - geo_len_eq:   |AB| + |BC| = |AC|, |AB| = |CD|, |AA| = 0
 */
const Model3 = {
    GEO_KINDS: new Set(['geo_between', 'geo_collinear', 'geo_on_segment', 'geo_same_ray', 'geo_coincident', 'geo_distinct', 'geo_cong', 'geo_neq', 'geo_point_eq', 'geo_len_eq']),

    isActive() {
        return typeof Model !== 'undefined' && Model.state?.currentDungeon === 3;
    },

    init() {
        if (this._initialized) return;
        this._initialized = true;
        this.installModelHooks();
    },

    isPointName(tok) {
        return /^[A-Z][A-Za-z0-9_₀-₉']*$/.test(String(tok || '').trim());
    },

    /* ---------------- Length Term Parser / Formatter ---------------- */

    parseLenTerm(input) {
        if (input && typeof input === 'object' && input.kind) {
            return Model.cloneAst(input);
        }
        const s = Model.stripOuterParens(String(input || '').trim());
        if (s === '0') return { kind: 'geo_zero' };

        // Top-level '+' (left-associative)
        let depth = 0;
        let inBars = false;
        for (let i = s.length - 1; i >= 0; i--) {
            const ch = s[i];
            if (ch === '|') inBars = !inBars;
            else if (!inBars) {
                if (ch === ')') depth++;
                else if (ch === '(') depth--;
                else if (ch === '+' && depth === 0) {
                    return {
                        kind: 'geo_add',
                        left: this.parseLenTerm(s.slice(0, i)),
                        right: this.parseLenTerm(s.slice(i + 1))
                    };
                }
            }
        }

        // Segment length |AB| or |A, B|
        const segMatch = s.match(/^\|\s*([A-Z][A-Za-z0-9_₀-₉']*)\s*,?\s*([A-Z][A-Za-z0-9_₀-₉']*)\s*\|$/);
        if (segMatch) {
            return { kind: 'geo_seg', a: segMatch[1], b: segMatch[2] };
        }
        return null;
    },

    formatLenTerm(term) {
        if (!term) return '';
        if (term.kind === 'geo_zero') return '0';
        if (term.kind === 'geo_seg') return `|${term.a}${term.b}|`;
        if (term.kind === 'geo_add') {
            return `${this.formatLenTerm(term.left)} + ${this.formatLenTerm(term.right)}`;
        }
        return String(term);
    },

    lenTermEquals(t1, t2) {
        if (!t1 || !t2 || t1.kind !== t2.kind) return false;
        if (t1.kind === 'geo_zero') return true;
        if (t1.kind === 'geo_seg') return t1.a === t2.a && t1.b === t2.b;
        if (t1.kind === 'geo_add') {
            return this.lenTermEquals(t1.left, t2.left) && this.lenTermEquals(t1.right, t2.right);
        }
        return false;
    },

    /* ---------------- Geometry Formula Parser ---------------- */

    stripParens(s) {
        let out = '';
        let depth = 0;
        for (let i = 0; i < s.length; i++) {
            const ch = s[i];
            if (ch === '(') { if (depth === 0) out += '('; depth++; }
            else if (ch === ')') { depth--; if (depth === 0) out += ')'; }
            else if (depth === 0) out += ch;
        }
        return out;
    },

    parseGeoString(raw) {
        const s = Model.stripOuterParens(String(raw || '').trim());
        if (!s || /[→∧∨⇔]/.test(this.stripParens(s))) return null;

        // Between(A, B, C)
        const btw = s.match(/^Between\s*\(\s*([A-Z][A-Za-z0-9_₀-₉']*)\s*,\s*([A-Z][A-Za-z0-9_₀-₉']*)\s*,\s*([A-Z][A-Za-z0-9_₀-₉']*)\s*\)$/);
        if (btw) return { kind: 'geo_between', a: btw[1], b: btw[2], c: btw[3] };
        const btwSym = s.match(/^([A-Z][A-Za-z0-9_₀-₉']*)\s*[-–—]\s*([A-Z][A-Za-z0-9_₀-₉']*)\s*[-–—]\s*([A-Z][A-Za-z0-9_₀-₉']*)$/);
        if (btwSym) return { kind: 'geo_between', a: btwSym[1], b: btwSym[2], c: btwSym[3] };

        // OnSegment(B, A, C)
        const onSeg = s.match(/^OnSegment\s*\(\s*([A-Z][A-Za-z0-9_₀-₉']*)\s*,\s*([A-Z][A-Za-z0-9_₀-₉']*)\s*,\s*([A-Z][A-Za-z0-9_₀-₉']*)\s*\)$/);
        if (onSeg) return { kind: 'geo_on_segment', b: onSeg[1], a: onSeg[2], c: onSeg[3] };

        // Collinear(A, B, C)
        const col = s.match(/^Collinear\s*\(\s*([A-Z][A-Za-z0-9_₀-₉']*)\s*,\s*([A-Z][A-Za-z0-9_₀-₉']*)\s*,\s*([A-Z][A-Za-z0-9_₀-₉']*)\s*\)$/);
        if (col) return { kind: 'geo_collinear', a: col[1], b: col[2], c: col[3] };

        // SameRay(O, A, B)
        const sray = s.match(/^SameRay\s*\(\s*([A-Z][A-Za-z0-9_₀-₉']*)\s*,\s*([A-Z][A-Za-z0-9_₀-₉']*)\s*,\s*([A-Z][A-Za-z0-9_₀-₉']*)\s*\)$/);
        if (sray) return { kind: 'geo_same_ray', o: sray[1], a: sray[2], b: sray[3] };

        // Coincident(P1, P2, ...) and Distinct(P1, P2, ...)
        const multiM = s.match(/^(Coincident|Distinct)\s*\(([^()]+)\)$/);
        if (multiM) {
            const pts = multiM[2].split(',').map(t => t.trim()).filter(Boolean);
            if (pts.length >= 2 && pts.every(pt => this.isPointName(pt))) {
                return { kind: multiM[1] === 'Coincident' ? 'geo_coincident' : 'geo_distinct', points: pts };
            }
        }

        // Segment congruence: AB ≅ CD or AB ~= CD
        const congM = s.match(/^([A-Z][a-z0-9_₀-₉']*)\s*,?\s*([A-Z][a-z0-9_₀-₉']*)\s*(?:≅|~=)\s*([A-Z][a-z0-9_₀-₉']*)\s*,?\s*([A-Z][a-z0-9_₀-₉']*)$/);
        if (congM) return { kind: 'geo_cong', a: congM[1], b: congM[2], c: congM[3], d: congM[4] };

        // A ≠ B or A != B
        const neq = s.match(/^([A-Z][A-Za-z0-9_₀-₉']*)\s*(?:≠|!=)\s*([A-Z][A-Za-z0-9_₀-₉']*)$/);
        if (neq) return { kind: 'geo_neq', left: neq[1], right: neq[2] };

        // Top-level '=': either length equality (contains '|' or '0') or point equality (A = B)
        const eqIdx = s.indexOf('=');
        if (eqIdx > 0 && s[eqIdx - 1] !== '!' && s[eqIdx + 1] !== '=') {
            const lhs = s.slice(0, eqIdx).trim();
            const rhs = s.slice(eqIdx + 1).trim();
            if (lhs.includes('|') || rhs.includes('|')) {
                const lTerm = this.parseLenTerm(lhs);
                const rTerm = this.parseLenTerm(rhs);
                if (lTerm && rTerm) return { kind: 'geo_len_eq', left: lTerm, right: rTerm };
            }
            if (this.isPointName(lhs) && this.isPointName(rhs)) {
                return { kind: 'geo_point_eq', left: lhs, right: rhs };
            }
        }
        return null;
    },

    /* ---------------- Pattern Helpers ---------------- */

    lenTermToPattern(t) {
        if (!t) return t;
        if (t.kind === 'geo_zero') return { kind: 'geo_zero' };
        if (t.kind === 'geo_seg') return { kind: 'geo_seg', a: t.a, b: t.b };
        if (t.kind === 'geo_add') {
            return { kind: 'geo_add', left: this.lenTermToPattern(t.left), right: this.lenTermToPattern(t.right) };
        }
        return t;
    },

    getLenTermPatternVars(t, out = new Set()) {
        if (!t) return out;
        if (t.kind === 'geo_seg') { out.add(t.a); out.add(t.b); }
        else if (t.kind === 'geo_add') {
            this.getLenTermPatternVars(t.left, out);
            this.getLenTermPatternVars(t.right, out);
        }
        return out;
    },

    instantiateLenTerm(pat, bindings = {}) {
        if (pat.kind === 'geo_zero') return { kind: 'geo_zero' };
        if (pat.kind === 'geo_seg') {
            return { kind: 'geo_seg', a: bindings[pat.a] || pat.a, b: bindings[pat.b] || pat.b };
        }
        if (pat.kind === 'geo_add') {
            return {
                kind: 'geo_add',
                left: this.instantiateLenTerm(pat.left, bindings),
                right: this.instantiateLenTerm(pat.right, bindings)
            };
        }
        return pat;
    },

    bindPointVar(varName, concretePoint, bindings) {
        if (bindings[varName] && bindings[varName] !== concretePoint) return false;
        bindings[varName] = concretePoint;
        return true;
    },

    matchLenTerm(pat, term, bindings) {
        if (!pat || !term || pat.kind !== term.kind) return false;
        if (pat.kind === 'geo_zero') return true;
        if (pat.kind === 'geo_seg') {
            return this.bindPointVar(pat.a, term.a, bindings) &&
                   this.bindPointVar(pat.b, term.b, bindings);
        }
        if (pat.kind === 'geo_add') {
            return this.matchLenTerm(pat.left, term.left, bindings) &&
                   this.matchLenTerm(pat.right, term.right, bindings);
        }
        return false;
    },

    getAvailablePoints(levelId = Model.state.currentLevelId) {
        const level = Model.getLevel(levelId);
        const pts = new Set();
        (level?.locals || []).forEach(entry => {
            if (typeof entry === 'string' && this.isPointName(entry)) pts.add(entry);
            else if (entry?.expr && (!entry.type || entry.type === 'Point')) pts.add(entry.expr);
        });
        return [...pts];
    },

    isReflexivePointEq(expr) {
        const ast = Model.parseExpr(expr);
        if (!ast || ast.kind !== 'geo_point_eq') return false;
        return ast.left === ast.right && this.getAvailablePoints().includes(ast.left);
    },

    /* ---------------- Instantiation State (Canvas starts empty) ---------------- */

    instantiatedByScope: new Map(),

    getScopeKey() {
        const lvl = Model.state?.currentLevelId ?? 'none';
        const depth = Model.state?.proofStack?.length ?? 0;
        const branch = (typeof Controller !== 'undefined' && Controller.activeBranchIdx !== null && Controller.activeBranchIdx !== undefined)
            ? Controller.activeBranchIdx
            : 'root';
        const goal = Model.state?.currentGoal ?? '';
        return `${lvl}|d:${depth}|b:${branch}|g:${goal}`;
    },

    getInstantiatedState(scopeKey = this.getScopeKey()) {
        if (!this.instantiatedByScope.has(scopeKey)) {
            this.instantiatedByScope.set(scopeKey, {
                items: new Set(),
                points: new Set(),
                canvasItems: [],
                coords: null,
                canvasW: 760,
                canvasH: 360
            });
        }
        return this.instantiatedByScope.get(scopeKey);
    },

    saveCanvasSnapshot(ds) {
        if (!ds) return;
        const st = this.getInstantiatedState();
        // If emerging from a nested Transport/Mirror layer, snapshot the outer Depth-0 canvas
        const base = (ds.transportStack && ds.transportStack.length && ds.transportStack[0]?.parentSnapshot)
            ? ds.transportStack[0].parentSnapshot
            : (ds.outerSnapshot || ds);

        const items = (base.canvasItems || []).map(it => ({ ...it }));
        const explicitPts = [...(base.explicitPoints || [])];
        const coords = new Map();
        if (base.coords instanceof Map) {
            base.coords.forEach((v, k) => coords.set(k, { ...v }));
        }

        st.items = new Set();
        st.points = new Set(explicitPts);
        items.forEach(it => this.markFactInstantiated(it.expr));
        st.canvasItems = items;
        st.coords = coords;
        st.canvasW = ds.W || 760;
        st.canvasH = ds.H || 360;
    },

    resetInstantiatedState() {
        this.instantiatedByScope.clear();
    },

    canonicalFactKey(expr) {
        const ast = Model.parseExpr(expr);
        return ast ? Model.formatExpr(ast) : String(expr || '').trim();
    },

    markFactInstantiated(expr) {
        const st = this.getInstantiatedState();
        const key = this.canonicalFactKey(expr);
        st.items.add(key);
        const ast = Model.parseExpr(expr);
        if (ast) {
            if (ast.kind === 'geo_between' || ast.kind === 'geo_collinear' || ast.kind === 'geo_on_segment') {
                [ast.a, ast.b, ast.c].forEach(p => st.points.add(p));
            } else if (ast.kind === 'geo_same_ray') {
                [ast.o, ast.a, ast.b].forEach(p => st.points.add(p));
            } else if (ast.kind === 'geo_coincident' || ast.kind === 'geo_distinct') {
                (ast.points || []).forEach(p => st.points.add(p));
            } else if (ast.kind === 'geo_cong') {
                [ast.a, ast.b, ast.c, ast.d].forEach(p => st.points.add(p));
            } else if (ast.kind === 'geo_point_eq' || ast.kind === 'geo_neq') {
                st.points.add(ast.left);
                st.points.add(ast.right);
            } else if (ast.kind === 'geo_len_eq') {
                this.getLenTermPatternVars(ast.left).forEach(p => st.points.add(p));
                this.getLenTermPatternVars(ast.right).forEach(p => st.points.add(p));
            }
        }
    },

    markPointInstantiated(ptName) {
        if (!this.isPointName(ptName)) return;
        this.getInstantiatedState().points.add(ptName);
    },

    // Inequalities (A ≠ B) from Ray-Trace stay locked until introduced later in the game
    isInequalityGenUnlocked() {
        return Boolean(Model.state?.unlockedGeoInequalities);
    },

    getInstantiablePool(items = Model.getActiveItems()) {
        const st = this.getInstantiatedState();
        const facts = [];
        const seenFacts = new Set();
        const allPoints = new Set(this.getAvailablePoints());
        const level = Model.getLevel?.();
        (level?.freePoints || []).forEach(p => allPoints.add(p));

        (items || []).forEach(it => {
            const ast = Model.parseExpr(it.expr);
            if (!ast || !this.GEO_KINDS.has(ast.kind)) return;
            const key = Model.formatExpr(ast);
            if (seenFacts.has(key)) return;
            seenFacts.add(key);

            if (ast.kind === 'geo_between' || ast.kind === 'geo_collinear' || ast.kind === 'geo_on_segment') {
                [ast.a, ast.b, ast.c].forEach(p => allPoints.add(p));
            } else if (ast.kind === 'geo_same_ray') {
                [ast.o, ast.a, ast.b].forEach(p => allPoints.add(p));
            } else if (ast.kind === 'geo_coincident' || ast.kind === 'geo_distinct') {
                (ast.points || []).forEach(p => allPoints.add(p));
            } else if (ast.kind === 'geo_cong') {
                [ast.a, ast.b, ast.c, ast.d].forEach(p => allPoints.add(p));
            } else if (ast.kind === 'geo_point_eq' || ast.kind === 'geo_neq') {
                allPoints.add(ast.left);
                allPoints.add(ast.right);
            } else if (ast.kind === 'geo_len_eq') {
                this.getLenTermPatternVars(ast.left).forEach(p => allPoints.add(p));
                this.getLenTermPatternVars(ast.right).forEach(p => allPoints.add(p));
            }

            // Disjunctive schemas (OnSegment, Coincident) stay deductive on the floor
            if (ast.kind === 'geo_on_segment' || ast.kind === 'geo_coincident') return;

            facts.push({
                key,
                kind: ast.kind,
                instantiated: st.items.has(key)
            });
        });

        const points = [...allPoints].map(pt => ({
            name: pt,
            instantiated: st.points.has(pt)
        }));

        return { facts, points };
    },

    buildCanvasOrderGraph(items = Model.getActiveItems()) {
        const st = this.getInstantiatedState();
        const sourceItems = (st.canvasItems && st.canvasItems.length)
            ? st.canvasItems
            : (items || []).filter(it => st.items.has(this.canonicalFactKey(it.expr)));
        return this.buildOrderGraph(sourceItems, {
            includeLocals: false,
            includeFreePoints: false,
            extraPoints: [...st.points]
        });
    },

    /* ---------------- OrderGraph (Scoped to Active Workspace / Branch) ---------------- */

    buildOrderGraph(items = Model.getActiveItems(), opts = {}) {
        const includeLocals = opts.includeLocals !== false;
        const includeFreePoints = opts.includeFreePoints !== false;
        const points = new Set(includeLocals ? this.getAvailablePoints() : []);
        (opts.extraPoints || []).forEach(p => points.add(p));
        const betweens = [];
        const sameRays = [];
        const congs = [];
        const collinearTriples = [];
        const equalities = [];
        const neqs = [];
        const lenEqs = [];

        const collectFromAst = (ast) => {
            if (!ast) return;
            if (ast.kind === 'geo_between') {
                points.add(ast.a); points.add(ast.b); points.add(ast.c);
                betweens.push({ a: ast.a, b: ast.b, c: ast.c });
            } else if (ast.kind === 'geo_same_ray') {
                points.add(ast.o); points.add(ast.a); points.add(ast.b);
                sameRays.push({ o: ast.o, a: ast.a, b: ast.b });
            } else if (ast.kind === 'geo_cong') {
                points.add(ast.a); points.add(ast.b); points.add(ast.c); points.add(ast.d);
                congs.push(ast);
                lenEqs.push({
                    kind: 'geo_len_eq',
                    left: { kind: 'geo_seg', a: ast.a, b: ast.b },
                    right: { kind: 'geo_seg', a: ast.c, b: ast.d }
                });
            } else if (ast.kind === 'geo_collinear') {
                points.add(ast.a); points.add(ast.b); points.add(ast.c);
                collinearTriples.push([ast.a, ast.b, ast.c]);
            } else if (ast.kind === 'geo_point_eq') {
                points.add(ast.left); points.add(ast.right);
                equalities.push([ast.left, ast.right]);
            } else if (ast.kind === 'geo_neq') {
                points.add(ast.left); points.add(ast.right);
                neqs.push([ast.left, ast.right]);
            } else if (ast.kind === 'geo_len_eq') {
                this.getLenTermPatternVars(ast.left).forEach(p => points.add(p));
                this.getLenTermPatternVars(ast.right).forEach(p => points.add(p));
                lenEqs.push(ast);
            }
        };

        (items || []).forEach(it => collectFromAst(Model.parseExpr(it.expr)));

        // Union-Find for point equalities (A = B)
        const parent = {};
        points.forEach(p => { parent[p] = p; });
        const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
        equalities.forEach(([u, v]) => {
            const ru = find(u), rv = find(v);
            if (ru !== rv) parent[rv] = ru;
        });

        // Build adjacency for betweenness chains (a -- b -- c)
        const edges = new Map(); // rep -> Set of neighbor reps
        const ensureNode = (r) => { if (!edges.has(r)) edges.set(r, new Set()); };
        points.forEach(p => ensureNode(find(p)));
        betweens.forEach(({ a, b, c }) => {
            const ra = find(a), rb = find(b), rc = find(c);
            edges.get(ra).add(rb); edges.get(rb).add(ra);
            edges.get(rb).add(rc); edges.get(rc).add(rb);
        });

        // Collect points from OnSegment(...) cards (without adding a strict Between edge)
        (items || []).forEach(it => {
            const ast = Model.parseExpr(it.expr);
            if (ast?.kind === 'geo_on_segment') {
                [ast.b, ast.a, ast.c].forEach(p => {
                    points.add(p);
                    if (!(p in parent)) parent[p] = p;
                    ensureNode(find(p));
                });
            }
        });

        // Include any level-declared free/decoy points (e.g. 'E' in Chained Ray) when requested
        const level = Model.getLevel?.();
        if (includeFreePoints) (level?.freePoints || []).forEach(p => {
            points.add(p);
            if (!(p in parent)) parent[p] = p;
            ensureNode(find(p));
        });

        // Group labels by canonical representative
        const groups = new Map();
        points.forEach(p => {
            const r = find(p);
            if (!groups.has(r)) groups.set(r, []);
            groups.get(r).push(p);
        });

        // Fixed-point closure for strict Between(A, B, C)
        const closedSet = new Set();
        const closedList = [];
        const addClosed = (a, b, c) => {
            const ra = find(a), rb = find(b), rc = find(c);
            if (ra === rb || rb === rc || ra === rc) return false;
            const key = `${ra}|${rb}|${rc}`;
            if (closedSet.has(key)) return false;
            closedSet.add(key);
            closedList.push([ra, rb, rc]);
            markDistinct(ra, rb);
            markDistinct(rb, rc);
            markDistinct(ra, rc);
            return true;
        };

        const knownDistinct = new Set();
        const distKey = (u, v) => (u < v ? `${u}|${v}` : `${v}|${u}`);
        const markDistinct = (u, v) => {
            const ru = find(u), rv = find(v);
            if (ru !== rv) knownDistinct.add(distKey(ru, rv));
        };
        const isKnownDistinct = (u, v) => {
            const ru = find(u), rv = find(v);
            return ru !== rv && knownDistinct.has(distKey(ru, rv));
        };
        (items || []).forEach(it => {
            const ast = Model.parseExpr(it.expr);
            if (!ast) return;
            if (ast.kind === 'geo_neq') {
                markDistinct(ast.left, ast.right);
            } else if (ast.kind === 'geo_distinct' && Array.isArray(ast.points)) {
                for (let i = 0; i < ast.points.length; i++) {
                    for (let j = i + 1; j < ast.points.length; j++) {
                        markDistinct(ast.points[i], ast.points[j]);
                    }
                }
            }
        });

        const sameRaySet = new Set();
        const sameRayList = [];
        const addSameRay = (o, a, b) => {
            const ro = find(o), ra = find(a), rb = find(b);
            if (ro === ra || ro === rb) return false;
            let added = false;
            for (const [u, v] of [[ra, rb], [rb, ra]]) {
                const key = `${ro}|${u}|${v}`;
                if (!sameRaySet.has(key)) {
                    sameRaySet.add(key);
                    sameRayList.push([ro, u, v]);
                    added = true;
                }
            }
            return added;
        };

        betweens.forEach(({ a, b, c }) => addClosed(a, b, c));
        sameRays.forEach(({ o, a, b }) => addSameRay(o, a, b));

        let changed = true;
        let guard = 0;
        while (changed && guard++ < 40) {
            changed = false;
            const snap = closedList.slice();
            for (const [a, b, c] of snap) {
                // 1. Symmetry: Between(A, B, C) => Between(C, B, A)
                if (addClosed(c, b, a)) changed = true;
                // Between implies SameRay from either endpoint
                if (addSameRay(a, b, c)) changed = true;
                if (addSameRay(c, b, a)) changed = true;
                for (const [x, y, z] of snap) {
                    // 2. Nested transitivity: Between(A,B,C) & Between(A,C,D) => Between(A,B,D) & Between(B,C,D)
                    if (x === a && y === c) {
                        if (addClosed(a, b, z)) changed = true;
                        if (addClosed(b, c, z)) changed = true;
                    }
                    // 3. Overlap transitivity (strict): Between(A,B,C) & Between(B,C,D) => Between(A,B,D) & Between(A,C,D)
                    if (x === b && y === c) {
                        if (addClosed(a, b, z)) changed = true;
                        if (addClosed(a, c, z)) changed = true;
                    }
                    // 4. Opposite ray extension: Between(A,B,C) & Between(A,B,F) => SameRay(B, C, F)
                    if (x === a && y === b && z !== c) {
                        if (addSameRay(b, c, z)) changed = true;
                    }
                }
            }
            const raySnap = sameRayList.slice();
            for (const [o, a, b] of raySnap) {
                // Under weak SameRay (allowing A = O or B = O), transitivity and
                // ray-opposite betweenness require explicit distinctness B ≠ O.
                if (isKnownDistinct(b, o)) {
                    for (const [o2, x, y] of raySnap) {
                        if (o2 === o && x === b) {
                            if (addSameRay(o, a, y)) changed = true;
                        }
                    }
                    for (const [x, y, z] of snap) {
                        if (y === o && z === a) {
                            if (addClosed(x, o, b)) changed = true;
                        }
                    }
                }
            }
        }

        // Transitively reduce betweenness edges to immediate (Hasse) neighbors:
        // remove any chord (u, v) whenever some point w is strictly between u and v.
        const allReps = [...groups.keys()];
        closedList.forEach(([ra, rb, rc]) => {
            ensureNode(ra); ensureNode(rb); ensureNode(rc);
            edges.get(ra).add(rb); edges.get(rb).add(ra);
            edges.get(rb).add(rc); edges.get(rc).add(rb);
        });
        for (const [u, nbrs] of edges.entries()) {
            for (const v of [...nbrs]) {
                if (allReps.some(w => w !== u && w !== v && closedSet.has(`${u}|${w}|${v}`))) {
                    nbrs.delete(v);
                    edges.get(v)?.delete(u);
                }
            }
        }

        const hasBetween = (a, b, c) => closedSet.has(`${find(a)}|${find(b)}|${find(c)}`);
        const hasSameRay = (o, a, b) => sameRaySet.has(`${find(o)}|${find(a)}|${find(b)}`);
        const getRayHits = (a, c) => {
            const ra = find(a), rc = find(c);
            if (ra === rc) return [];
            const hits = [];
            for (const p of points) {
                const rp = find(p);
                if (rp !== ra && rp !== rc && closedSet.has(`${ra}|${rp}|${rc}`)) {
                    hits.push(p);
                }
            }
            return hits;
        };

        return {
            points: [...points],
            groups,
            find,
            betweens,
            sameRays,
            congs,
            collinearTriples,
            neqs,
            lenEqs,
            edges,
            closedBetweens: closedSet,
            closedSameRays: sameRaySet,
            hasBetween,
            hasSameRay,
            getRayHits
        };
    },

    /* ---------------- Congruence Closure & Term Substitution ---------------- */

    extractInstantiableTerms() {
        const terms = [];
        const seen = new Set();
        const addTerm = (termAst) => {
            if (!termAst) return;
            const label = this.formatLenTerm(termAst);
            if (!label || seen.has(label)) return;
            seen.add(label);
            terms.push({ label, ast: termAst });
        };

        const walkLenTerm = (t) => {
            if (!t) return;
            if (t.kind === 'geo_zero') {
                addTerm(t);
            } else if (t.kind === 'geo_add') {
                walkLenTerm(t.left);
                walkLenTerm(t.right);
                addTerm(t);
            }
        };

        const walkExprAst = (ast) => {
            if (!ast || typeof ast !== 'object') return;
            if (ast.kind === 'geo_len_eq') {
                walkLenTerm(ast.left);
                walkLenTerm(ast.right);
            }
            if (ast.left && typeof ast.left === 'object') walkExprAst(ast.left);
            if (ast.right && typeof ast.right === 'object') walkExprAst(ast.right);
            if (ast.l && typeof ast.l === 'object') walkExprAst(ast.l);
            if (ast.r && typeof ast.r === 'object') walkExprAst(ast.r);
            if (ast.operand && typeof ast.operand === 'object') walkExprAst(ast.operand);
        };

        const goalAst = Model.parseExpr(Model.state.currentGoalAst || Model.state.currentGoal);
        walkExprAst(goalAst);
        (Model.getActiveItems() || []).forEach(it => walkExprAst(Model.parseExpr(it.expr)));
        return terms;
    },

    buildCanvasCongruence(canvasItems = [], opts = {}) {
        const closeSameRay = opts.closeSameRay !== false;
        const points = new Set(this.getAvailablePoints());
        const pointEqs = [];
        const lenEqs = [];
        const strictBetweens = [];
        const rawSameRays = [];
        const neqPairs = [];

        (canvasItems || []).forEach(entry => {
            const ast = Model.parseExpr(entry.expr || entry);
            if (!ast) return;
            if (ast.kind === 'geo_between') {
                [ast.a, ast.b, ast.c].forEach(p => points.add(p));
                strictBetweens.push(ast);
            } else if (ast.kind === 'geo_on_segment') {
                [ast.b, ast.a, ast.c].forEach(p => points.add(p));
            } else if (ast.kind === 'geo_same_ray') {
                [ast.o, ast.a, ast.b].forEach(p => points.add(p));
                rawSameRays.push(ast);
            } else if (ast.kind === 'geo_cong') {
                [ast.a, ast.b, ast.c, ast.d].forEach(p => points.add(p));
                lenEqs.push({
                    kind: 'geo_len_eq',
                    left: { kind: 'geo_seg', a: ast.a, b: ast.b },
                    right: { kind: 'geo_seg', a: ast.c, b: ast.d }
                });
            } else if (ast.kind === 'geo_point_eq') {
                points.add(ast.left); points.add(ast.right);
                pointEqs.push([ast.left, ast.right]);
            } else if (ast.kind === 'geo_distinct' && Array.isArray(ast.points)) {
                ast.points.forEach(pt => points.add(pt));
                for (let i = 0; i < ast.points.length; i++) {
                    for (let j = i + 1; j < ast.points.length; j++) {
                        neqPairs.push([ast.points[i], ast.points[j]]);
                    }
                }
            } else if (ast.kind === 'geo_len_eq') {
                this.getLenTermPatternVars(ast.left).forEach(p => points.add(p));
                this.getLenTermPatternVars(ast.right).forEach(p => points.add(p));
                lenEqs.push(ast);
            } else if (ast.kind === 'geo_neq') {
                points.add(ast.left); points.add(ast.right);
                neqPairs.push([ast.left, ast.right]);
            }
        });

        const pParent = {};
        points.forEach(p => { pParent[p] = p; });
        const findPt = (x) => {
            if (!(x in pParent)) pParent[x] = x;
            return pParent[x] === x ? x : (pParent[x] = findPt(pParent[x]));
        };
        const unionPt = (a, b) => {
            const ra = findPt(a), rb = findPt(b);
            if (ra !== rb) { pParent[rb] = ra; return true; }
            return false;
        };

        pointEqs.forEach(([a, b]) => unionPt(a, b));

        const lParent = { '0': '0' };
        const findLen = (k) => {
            if (!(k in lParent)) lParent[k] = k;
            return lParent[k] === k ? k : (lParent[k] = findLen(lParent[k]));
        };
        const unionLen = (k1, k2) => {
            const r1 = findLen(k1), r2 = findLen(k2);
            if (r1 !== r2) { lParent[r2] = r1; return true; }
            return false;
        };

        const canonLenKey = (term) => {
            if (!term) return '';
            if (term.kind === 'geo_zero') return '0';
            if (term.kind === 'geo_seg') {
                const ra = findPt(term.a), rb = findPt(term.b);
                if (ra === rb) return '0';
                const [u, v] = ra < rb ? [ra, rb] : [rb, ra];
                return `|${u},${v}|`;
            }
            if (term.kind === 'geo_add') {
                return `add(${findLen(canonLenKey(term.left))},${findLen(canonLenKey(term.right))})`;
            }
            return String(term);
        };

        let changed = true;
        let guard = 0;
        while (changed && guard++ < 25) {
            changed = false;
            for (const eq of lenEqs) {
                const kl = canonLenKey(eq.left);
                const kr = canonLenKey(eq.right);
                if (unionLen(kl, kr)) changed = true;

                if (findLen(kl) === findLen('0') && eq.left.kind === 'geo_seg') {
                    if (unionPt(eq.left.a, eq.left.b)) changed = true;
                }
                if (findLen(kr) === findLen('0') && eq.right.kind === 'geo_seg') {
                    if (unionPt(eq.right.a, eq.right.b)) changed = true;
                }
            }

            // Track explicit inequalities (plus strict-Between distinctness) for guarded SameRay transitivity
            const knownDistinct = new Set();
            const markDistinct = (x, y) => {
                const rx = findPt(x), ry = findPt(y);
                if (rx === ry) return;
                knownDistinct.add(rx < ry ? `${rx}|${ry}` : `${ry}|${rx}`);
            };
            neqPairs.forEach(([x, y]) => markDistinct(x, y));
            strictBetweens.forEach(b => {
                markDistinct(b.a, b.b);
                markDistinct(b.b, b.c);
                markDistinct(b.a, b.c);
            });
            const isDistinct = (x, y) => {
                const rx = findPt(x), ry = findPt(y);
                if (rx === ry) return false;
                return knownDistinct.has(rx < ry ? `${rx}|${ry}` : `${ry}|${rx}`);
            };

            // Build current SameRay equivalence classes per origin
            const raySet = new Set();
            const rayList = [];
            const addRay = (o, a, b) => {
                const ro = findPt(o), ra = findPt(a), rb = findPt(b);
                if (ro === ra || ro === rb) return;
                for (const [u, v] of [[ra, rb], [rb, ra]]) {
                    const k = `${ro}|${u}|${v}`;
                    if (!raySet.has(k)) {
                        raySet.add(k);
                        rayList.push([ro, u, v]);
                    }
                }
            };

            rawSameRays.forEach(sr => addRay(sr.o, sr.a, sr.b));
            strictBetweens.forEach(b => {
                addRay(b.a, b.b, b.c);
                addRay(b.c, b.b, b.a);
            });
            for (let i = 0; i < strictBetweens.length; i++) {
                const b1 = strictBetweens[i];
                const a1 = findPt(b1.a), m1 = findPt(b1.b), c1 = findPt(b1.c);
                if (a1 === m1 || m1 === c1) continue;
                for (let j = i + 1; j < strictBetweens.length; j++) {
                    const b2 = strictBetweens[j];
                    const a2 = findPt(b2.a), m2 = findPt(b2.b), c2 = findPt(b2.c);
                    if (a1 === a2 && m1 === m2 && c1 !== c2) addRay(m1, c1, c2);
                    if (c1 === c2 && m1 === m2 && a1 !== a2) addRay(m1, a1, a2);
                }
            }
            for (const [o, a, b] of rayList) {
                for (const [o2, x, y] of rayList) {
                    if (o2 === o && x === b && isDistinct(b, o)) addRay(o, a, y);
                }
            }

            // Geometric uniqueness along a ray: SameRay(O, X, Y) & |OX| = |OY| => X = Y
            if (closeSameRay) for (const [ro, rx, ry] of rayList) {
                if (rx === ry) continue;
                const kx = canonLenKey({ kind: 'geo_seg', a: ro, b: rx });
                const ky = canonLenKey({ kind: 'geo_seg', a: ro, b: ry });
                if (findLen(kx) === findLen(ky)) {
                    if (unionPt(rx, ry)) changed = true;
                }
            }
        }

        const isLenEqual = (t1, t2) => findLen(canonLenKey(t1)) === findLen(canonLenKey(t2));
        const isKnownNonZero = (term) => {
            if (!term) return false;
            if (term.kind === 'geo_zero') return false;
            if (term.kind === 'geo_seg') {
                const ra = findPt(term.a), rb = findPt(term.b);
                if (ra === rb) return false;
                if (findLen(canonLenKey(term)) === findLen('0')) return false;
                return strictBetweens.some(b => {
                    const pts = [findPt(b.a), findPt(b.b), findPt(b.c)];
                    return pts.includes(ra) && pts.includes(rb);
                });
            }
            if (term.kind === 'geo_add') {
                return isKnownNonZero(term.left) || isKnownNonZero(term.right);
            }
            return false;
        };

        return { findPt, findLen, canonLenKey, isLenEqual, isKnownNonZero };
    },

    substitutePointsInLenTerm(term, ptMap) {
        if (!term) return term;
        if (term.kind === 'geo_zero') return { kind: 'geo_zero' };
        if (term.kind === 'geo_seg') {
            return {
                kind: 'geo_seg',
                a: ptMap[term.a] || term.a,
                b: ptMap[term.b] || term.b
            };
        }
        if (term.kind === 'geo_add') {
            return {
                kind: 'geo_add',
                left: this.substitutePointsInLenTerm(term.left, ptMap),
                right: this.substitutePointsInLenTerm(term.right, ptMap)
            };
        }
        return term;
    },

    rewriteFloorCardWithEquality(eqAst, targetAst) {
        if (!eqAst || !targetAst) return [];
        const results = [];
        const pushUnique = (ast) => {
            const str = Model.formatExpr(ast);
            if (!results.some(r => Model.formatExpr(r) === str)) results.push(ast);
        };

        if (eqAst.kind === 'geo_point_eq') {
            const pairs = [
                { [eqAst.left]: eqAst.right },
                { [eqAst.right]: eqAst.left }
            ];
            pairs.forEach(map => {
                if (targetAst.kind === 'geo_len_eq') {
                    pushUnique({
                        kind: 'geo_len_eq',
                        left: this.substitutePointsInLenTerm(targetAst.left, map),
                        right: this.substitutePointsInLenTerm(targetAst.right, map)
                    });
                } else if (targetAst.kind === 'geo_between' || targetAst.kind === 'geo_on_segment') {
                    pushUnique({
                        ...targetAst,
                        a: map[targetAst.a] || targetAst.a,
                        b: map[targetAst.b] || targetAst.b,
                        c: map[targetAst.c] || targetAst.c
                    });
                }
            });
            return results;
        }

        if (eqAst.kind === 'geo_len_eq' && targetAst.kind === 'geo_len_eq') {
            const rules = [
                [eqAst.left, eqAst.right],
                [eqAst.right, eqAst.left]
            ];
            const rewriteTerm = (t, pat, rep) => {
                if (this.lenTermEquals(t, pat)) return Model.cloneAst(rep);
                if (t.kind === 'geo_add') {
                    return {
                        kind: 'geo_add',
                        left: rewriteTerm(t.left, pat, rep),
                        right: rewriteTerm(t.right, pat, rep)
                    };
                }
                return Model.cloneAst(t);
            };
            rules.forEach(([pat, rep]) => {
                const nl = rewriteTerm(targetAst.left, pat, rep);
                const nr = rewriteTerm(targetAst.right, pat, rep);
                if (!this.lenTermEquals(nl, targetAst.left) || !this.lenTermEquals(nr, targetAst.right)) {
                    pushUnique({ kind: 'geo_len_eq', left: nl, right: nr });
                }
            });
        }

        return results;
    },

    /* ---------------- Hook Installation (Non-Destructive Chaining) ---------------- */

    installModelHooks() {
        if (Model._dungeon3Installed) return;
        Model._dungeon3Installed = true;

    // Prevent Model1_5's unguarded Pred(...) / '=' parser from intercepting Dungeon 3 formulas
    if (typeof Model1_5 !== 'undefined' && typeof Model1_5.parseEqualityOrPredicate === 'function' && !Model1_5._geoParserGuarded) {
        Model1_5._geoParserGuarded = true;
        const origFoParse = Model1_5.parseEqualityOrPredicate.bind(Model1_5);
        Model1_5.parseEqualityOrPredicate = (str) => (this.isActive() ? null : origFoParse(str));
    }

    Model.registerStringParser((raw) => (this.isActive() ? this.parseGeoString(raw) : null));

        // Register AST handlers
        Model.registerAstHandler('geo_between', {
            precedence: 6,
            parseObject: (o) => ({ kind: 'geo_between', a: o.a, b: o.b, c: o.c }),
            format: (ast, prec = 0) => prec >= 5 ? `(${ast.a}–${ast.b}–${ast.c})` : `${ast.a}–${ast.b}–${ast.c}`,
            clone: (ast) => ({ ...ast }),
            equals: (x, y) => x.a === y.a && x.b === y.b && x.c === y.c,
            exprToPattern: (ast) => ({ kind: 'geo_between', a: ast.a, b: ast.b, c: ast.c })
        });

        Model.registerAstHandler('geo_collinear', {
            precedence: 6,
            parseObject: (o) => ({ kind: 'geo_collinear', a: o.a, b: o.b, c: o.c }),
            format: (ast) => `Collinear(${ast.a}, ${ast.b}, ${ast.c})`,
            clone: (ast) => ({ ...ast }),
            equals: (x, y) => x.a === y.a && x.b === y.b && x.c === y.c,
            exprToPattern: (ast) => ({ kind: 'geo_collinear', a: ast.a, b: ast.b, c: ast.c })
        });

        Model.registerAstHandler('geo_on_segment', {
            precedence: 6,
            parseObject: (o) => ({ kind: 'geo_on_segment', b: o.b, a: o.a, c: o.c }),
            format: (ast) => `OnSegment(${ast.b}, ${ast.a}, ${ast.c})`,
            clone: (ast) => ({ ...ast }),
            equals: (x, y) => x.b === y.b && x.a === y.a && x.c === y.c,
            exprToPattern: (ast) => ({ kind: 'geo_on_segment', b: ast.b, a: ast.a, c: ast.c })
        });

        Model.registerAstHandler('geo_same_ray', {
            precedence: 6,
            parseObject: (o) => ({ kind: 'geo_same_ray', o: o.o, a: o.a, b: o.b }),
            format: (ast) => `SameRay(${ast.o}, ${ast.a}, ${ast.b})`,
            clone: (ast) => ({ ...ast }),
            equals: (x, y) => x.o === y.o && x.a === y.a && x.b === y.b,
            exprToPattern: (ast) => ({ kind: 'geo_same_ray', o: ast.o, a: ast.a, b: ast.b })
        });

        Model.registerAstHandler('geo_coincident', {
            precedence: 6,
            parseObject: (o) => ({ kind: 'geo_coincident', points: [...(o.points || [])] }),
            format: (ast) => `Coincident(${(ast.points || []).join(', ')})`,
            clone: (ast) => ({ kind: 'geo_coincident', points: [...(ast.points || [])] }),
            equals: (x, y) => Array.isArray(x.points) && Array.isArray(y.points)
                && x.points.length === y.points.length
                && x.points.every((pt, i) => pt === y.points[i]),
            exprToPattern: (ast) => ({ kind: 'geo_coincident', points: [...(ast.points || [])] })
        });

        Model.registerAstHandler('geo_distinct', {
            precedence: 6,
            parseObject: (o) => ({ kind: 'geo_distinct', points: [...(o.points || [])] }),
            format: (ast) => `Distinct(${(ast.points || []).join(', ')})`,
            clone: (ast) => ({ kind: 'geo_distinct', points: [...(ast.points || [])] }),
            equals: (x, y) => Array.isArray(x.points) && Array.isArray(y.points)
                && x.points.length === y.points.length
                && x.points.every((pt, i) => pt === y.points[i]),
            exprToPattern: (ast) => ({ kind: 'geo_distinct', points: [...(ast.points || [])] })
        });

        Model.registerAstHandler('geo_cong', {
            precedence: 5,
            parseObject: (o) => ({ kind: 'geo_cong', a: o.a, b: o.b, c: o.c, d: o.d }),
            format: (ast, prec = 0) => prec > 5 ? `(${ast.a}${ast.b} ≅ ${ast.c}${ast.d})` : `${ast.a}${ast.b} ≅ ${ast.c}${ast.d}`,
            clone: (ast) => ({ ...ast }),
            equals: (x, y) => x.a === y.a && x.b === y.b && x.c === y.c && x.d === y.d,
            exprToPattern: (ast) => ({ kind: 'geo_cong', a: ast.a, b: ast.b, c: ast.c, d: ast.d })
        });

        Model.registerAstHandler('geo_neq', {
            precedence: 5,
            parseObject: (o) => ({ kind: 'geo_neq', left: o.left, right: o.right }),
            format: (ast, prec = 0) => prec > 5 ? `(${ast.left} ≠ ${ast.right})` : `${ast.left} ≠ ${ast.right}`,
            clone: (ast) => ({ ...ast }),
            equals: (x, y) => x.left === y.left && x.right === y.right,
            exprToPattern: (ast) => ({ kind: 'geo_neq', left: ast.left, right: ast.right })
        });

        Model.registerAstHandler('geo_point_eq', {
            precedence: 5,
            parseObject: (o) => ({ kind: 'geo_point_eq', left: o.left, right: o.right }),
            format: (ast, prec = 0) => prec > 5 ? `(${ast.left} = ${ast.right})` : `${ast.left} = ${ast.right}`,
            clone: (ast) => ({ ...ast }),
            equals: (x, y) => x.left === y.left && x.right === y.right,
            exprToPattern: (ast) => ({ kind: 'geo_point_eq', left: ast.left, right: ast.right })
        });

        Model.registerAstHandler('geo_len_eq', {
            precedence: 5,
            parseObject: (o) => ({
                kind: 'geo_len_eq',
                left: this.parseLenTerm(o.left),
                right: this.parseLenTerm(o.right)
            }),
            format: (ast, prec = 0) => {
                const txt = `${this.formatLenTerm(ast.left)} = ${this.formatLenTerm(ast.right)}`;
                return prec > 5 ? `(${txt})` : txt;
            },
            clone: (ast) => ({
                kind: 'geo_len_eq',
                left: this.lenTermToPattern(ast.left),
                right: this.lenTermToPattern(ast.right)
            }),
            equals: (x, y) => this.lenTermEquals(x.left, y.left) && this.lenTermEquals(x.right, y.right),
            exprToPattern: (ast) => ({
                kind: 'geo_len_eq',
                left: this.lenTermToPattern(ast.left),
                right: this.lenTermToPattern(ast.right)
            })
        });

        // Chain custom pattern hooks without clobbering Model1_5
        const prevIsCustom = Model.isCustomPatternKind?.bind(Model);
        Model.isCustomPatternKind = (kind) =>
            this.GEO_KINDS.has(kind) || Boolean(prevIsCustom && prevIsCustom(kind));

        const prevGetVars = Model.getCustomPatternVars?.bind(Model);
        Model.getCustomPatternVars = (pat) => {
            if (!pat || typeof pat !== 'object') return [];
            if (pat.kind === 'geo_between' || pat.kind === 'geo_collinear' || pat.kind === 'geo_on_segment') {
                return [...new Set([pat.a, pat.b, pat.c])];
            }
            if (pat.kind === 'geo_same_ray' || pat.kind === 'geo_sameray') {
                return [...new Set(pat.o !== undefined ? [pat.o, pat.a, pat.b] : [pat.a, pat.b, pat.c])];
            }
            if (pat.kind === 'geo_coincident' || pat.kind === 'geo_distinct') {
                return [...new Set(pat.points || [])];
            }
            if (pat.kind === 'geo_cong') {
                return [...new Set([pat.a, pat.b, pat.c, pat.d])];
            }
            if (pat.kind === 'geo_neq' || pat.kind === 'geo_point_eq') {
                return [...new Set([pat.left, pat.right])];
            }
            if (pat.kind === 'geo_len_eq') {
                const vars = new Set();
                this.getLenTermPatternVars(pat.left, vars);
                this.getLenTermPatternVars(pat.right, vars);
                return [...vars];
            }
            return prevGetVars ? prevGetVars(pat) : [];
        };

        const prevClone = Model.cloneCustomPattern?.bind(Model);
        Model.cloneCustomPattern = (pat) => {
            if (pat.kind === 'geo_len_eq') {
                return { kind: 'geo_len_eq', left: this.lenTermToPattern(pat.left), right: this.lenTermToPattern(pat.right) };
            }
            if (pat.kind === 'geo_coincident' || pat.kind === 'geo_distinct') {
                return { kind: pat.kind, points: [...(pat.points || [])] };
            }
            if (this.GEO_KINDS.has(pat.kind)) return { ...pat };
            return prevClone ? prevClone(pat) : { ...pat };
        };

        const prevToExpr = Model.customPatternToExpr?.bind(Model);
        Model.customPatternToExpr = (pat, bindings = Model.state.potionBindings) => {
            const b = bindings || {};
            if (pat.kind === 'geo_between' || pat.kind === 'geo_collinear' || pat.kind === 'geo_on_segment') {
                return { kind: pat.kind, a: b[pat.a] || pat.a, b: b[pat.b] || pat.b, c: b[pat.c] || pat.c };
            }
            if (pat.kind === 'geo_same_ray' || pat.kind === 'geo_sameray') {
                return pat.o !== undefined
                    ? { kind: pat.kind, o: b[pat.o] || pat.o, a: b[pat.a] || pat.a, b: b[pat.b] || pat.b }
                    : { kind: pat.kind, a: b[pat.a] || pat.a, b: b[pat.b] || pat.b, c: b[pat.c] || pat.c };
            }
            if (pat.kind === 'geo_coincident' || pat.kind === 'geo_distinct') {
                return { kind: pat.kind, points: (pat.points || []).map(pt => b[pt] || pt) };
            }
            if (pat.kind === 'geo_cong') {
                return { kind: pat.kind, a: b[pat.a] || pat.a, b: b[pat.b] || pat.b, c: b[pat.c] || pat.c, d: b[pat.d] || pat.d };
            }
            if (pat.kind === 'geo_neq' || pat.kind === 'geo_point_eq') {
                return { kind: pat.kind, left: b[pat.left] || pat.left, right: b[pat.right] || pat.right };
            }
            if (pat.kind === 'geo_len_eq') {
                return {
                    kind: 'geo_len_eq',
                    left: this.instantiateLenTerm(pat.left, b),
                    right: this.instantiateLenTerm(pat.right, b)
                };
            }
            if (this.GEO_KINDS.has(pat.kind)) return { ...pat };
            return prevToExpr ? prevToExpr(pat, bindings) : Model.patternToExpr(pat, bindings);
        };

        const prevMatch = Model.matchCustomPattern?.bind(Model);
        Model.matchCustomPattern = (pat, ast, bindings = {}) => {
            if (!pat || !ast) return null;
            if (this.GEO_KINDS.has(pat.kind)) {
                if (pat.kind !== ast.kind) return null;
                if (pat.kind === 'geo_between' || pat.kind === 'geo_collinear' || pat.kind === 'geo_on_segment') {
                    return (
                        this.bindPointVar(pat.a, ast.a, bindings) &&
                        this.bindPointVar(pat.b, ast.b, bindings) &&
                        this.bindPointVar(pat.c, ast.c, bindings)
                    ) ? bindings : null;
                }
                if (pat.kind === 'geo_same_ray' || pat.kind === 'geo_sameray') {
                    return (pat.o !== undefined
                        ? this.bindPointVar(pat.o, ast.o, bindings) &&
                          this.bindPointVar(pat.a, ast.a, bindings) &&
                          this.bindPointVar(pat.b, ast.b, bindings)
                        : this.bindPointVar(pat.a, ast.a, bindings) &&
                          this.bindPointVar(pat.b, ast.b, bindings) &&
                          this.bindPointVar(pat.c, ast.c, bindings)
                    ) ? bindings : null;
                }
                if (pat.kind === 'geo_coincident' || pat.kind === 'geo_distinct') {
                    if (!Array.isArray(pat.points) || !Array.isArray(ast.points) || pat.points.length !== ast.points.length) {
                        return null;
                    }
                    for (let i = 0; i < pat.points.length; i++) {
                        if (!this.bindPointVar(pat.points[i], ast.points[i], bindings)) return null;
                    }
                    return bindings;
                }
                if (pat.kind === 'geo_cong') {
                    return (
                        this.bindPointVar(pat.a, ast.a, bindings) &&
                        this.bindPointVar(pat.b, ast.b, bindings) &&
                        this.bindPointVar(pat.c, ast.c, bindings) &&
                        this.bindPointVar(pat.d, ast.d, bindings)
                    ) ? bindings : null;
                }
                if (pat.kind === 'geo_neq' || pat.kind === 'geo_point_eq') {
                    return (
                        this.bindPointVar(pat.left, ast.left, bindings) &&
                        this.bindPointVar(pat.right, ast.right, bindings)
                    ) ? bindings : null;
                }
                if (pat.kind === 'geo_len_eq') {
                    return (
                        this.matchLenTerm(pat.left, ast.left, bindings) &&
                        this.matchLenTerm(pat.right, ast.right, bindings)
                    ) ? bindings : null;
                }
            }
            return prevMatch ? prevMatch(pat, ast, bindings) : null;
        };

        // Chain hasUnboundConclusionVars so 0-premise axioms (e.g. |?A?A| = 0) wait for point binding
        if (typeof Model.hasUnboundConclusionVars === 'function' && !Model._geoUnboundWrapped) {
            Model._geoUnboundWrapped = true;
            const prevHasUnbound = Model.hasUnboundConclusionVars.bind(Model);
            const hasUnboundGeo = (pat, bindings) => {
                if (!pat || typeof pat !== 'object') return prevHasUnbound(pat);
                if (this.GEO_KINDS.has(pat.kind)) {
                    const vars = Model.getCustomPatternVars(pat);
                    return vars.some(v => !bindings[v]);
                }
                if (pat.kind === 'negation') return hasUnboundGeo(pat.operand, bindings);
                if (pat.l || pat.r) return hasUnboundGeo(pat.l, bindings) || hasUnboundGeo(pat.r, bindings);
                return prevHasUnbound(pat);
            };
            Model.hasUnboundConclusionVars = (pat) => hasUnboundGeo(pat, Model.state.potionBindings || {});
        }

        // Reflexive A = A craft checker
        Model.registerCraftChecker((expr) => this.isActive() && this.isReflexivePointEq(expr));

        // Unfold OnSegment(B, A, C) ≡ Between(A, B, C) ∨ (B = A ∨ B = C) via Clarify
        if (typeof Model.clarifyExpr === 'function' && !Model._geoClarifyWrapped) {
            Model._geoClarifyWrapped = true;
            const origClarify = Model.clarifyExpr.bind(Model);
            const foldRightOp = (terms, op) => {
                if (terms.length === 1) return terms[0];
                return terms.reduceRight((acc, t) => `${t} ${op} (${acc})`);
            };
            const pairTerms = (pts, rel) => {
                const out = [];
                for (let i = 0; i < pts.length; i++) {
                    for (let j = i + 1; j < pts.length; j++) {
                        out.push(`${pts[i]} ${rel} ${pts[j]}`);
                    }
                }
                return out;
            };
            Model.clarifyExpr = (expr) => {
                if (this.isActive()) {
                    const ast = Model.parseExpr(expr);
                    if (ast?.kind === 'geo_coincident' && ast.points?.length >= 2) {
                        return foldRightOp(pairTerms(ast.points, '='), '∨');
                    }
                    if (ast?.kind === 'geo_distinct' && ast.points?.length >= 2) {
                        return foldRightOp(pairTerms(ast.points, '≠'), '∧');
                    }
                    if (ast?.kind === 'geo_collinear') {
                        return `Coincident(${ast.a}, ${ast.b}, ${ast.c}) ∨ (Between(${ast.a}, ${ast.b}, ${ast.c}) ∨ (Between(${ast.b}, ${ast.a}, ${ast.c}) ∨ Between(${ast.a}, ${ast.c}, ${ast.b})))`;
                    }
                    if (ast?.kind === 'geo_same_ray') {
                        return `Coincident(${ast.o}, ${ast.a}, ${ast.b}) ∨ (Between(${ast.o}, ${ast.a}, ${ast.b}) ∨ Between(${ast.o}, ${ast.b}, ${ast.a}))`;
                    }
                    if (ast?.kind === 'geo_on_segment') {
                        return `Between(${ast.a}, ${ast.b}, ${ast.c}) ∨ (${ast.b} = ${ast.a} ∨ ${ast.b} = ${ast.c})`;
                    }
                }
                return origClarify(expr);
            };
        }

        // Lexicon provider for Point locals
        Model.registerLexiconProvider((lex, levelId) => {
            if (!this.isActive()) return lex;
            const level = Model.getLevel(levelId);
            const locals = [...(lex.locals || [])];
            (level?.locals || []).forEach(entry => {
                const obj = typeof entry === 'string' ? { expr: entry, type: 'Point' } : { type: 'Point', ...entry };
                if (!locals.some(e => (typeof e === 'string' ? e : e.expr) === obj.expr)) {
                    locals.push(obj);
                }
            });
            return { ...lex, locals };
        });
    }
};