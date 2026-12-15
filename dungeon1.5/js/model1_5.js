/**
 * Dungeon 1.5: First-Order Logic — Model Extensions
 * Supports:
 *  - First-order terms (x, y, z, a, b, ...), predicates P(x), and equality (t1 = t2)
 *  - Universal quantification over terms (∀ x, φ(x))
 *  - α-equivalence, capture-avoiding term substitution, and bezel capture detection
 *  - Schematic theorem synthesis (createLevelPotion) turning free level terms into ?x wildcards
 */
const Model1_5 = {
    isActive() {
        return typeof Model !== 'undefined' && Model.state?.currentDungeon === 1.5;
    },

    init() {
        if (this._initialized) return;
        this._initialized = true;
        this.installModelHooks();
    },

    isTermName(tok) {
        return /^[a-z][a-z0-9_₀-₉]*$/.test(String(tok || '').trim());
    },

    parseTerm(input) {
        if (input && typeof input === 'object' && (input.kind === 'term_var' || input.kind === 'term_app')) {
            return Model.cloneAst(input);
        }
        const s = Model.stripOuterParens(String(input || '').trim());
        const appMatch = s.match(/^([a-z][a-z0-9_₀-₉]*)\s*\((.+)\)$/);
        if (appMatch) {
            const args = this.splitTopLevelArgs(appMatch[2]).map(a => this.parseTerm(a));
            return { kind: 'term_app', fn: appMatch[1], args };
        }
        return { kind: 'term_var', name: s };
    },

    formatTerm(term) {
        if (!term) return '';
        if (typeof term === 'string') return term.trim();
        if (term.kind === 'term_var') return term.name;
        if (term.kind === 'term_app') {
            return `${term.fn}(${(term.args || []).map(a => this.formatTerm(a)).join(', ')})`;
        }
        return String(term.name || term.val || '');
    },

    termEquals(t1, t2) {
        const a = this.parseTerm(t1);
        const b = this.parseTerm(t2);
        if (a.kind !== b.kind) return false;
        if (a.kind === 'term_var') return a.name === b.name;
        if (a.kind === 'term_app') {
            return a.fn === b.fn &&
                a.args.length === b.args.length &&
                a.args.every((arg, i) => this.termEquals(arg, b.args[i]));
        }
        return false;
    },

    collectTermVars(term, out = new Set()) {
        const t = this.parseTerm(term);
        if (t.kind === 'term_var' && this.isTermName(t.name)) {
            out.add(t.name);
        } else if (t.kind === 'term_app') {
            (t.args || []).forEach(a => this.collectTermVars(a, out));
        }
        return out;
    },

    substituteInTerm(term, varName, replacementTerm) {
        const t = this.parseTerm(term);
        const rep = this.parseTerm(replacementTerm);
        if (t.kind === 'term_var') {
            return t.name === varName ? Model.cloneAst(rep) : { ...t };
        }
        if (t.kind === 'term_app') {
            return {
                kind: 'term_app',
                fn: t.fn,
                args: t.args.map(a => this.substituteInTerm(a, varName, rep))
            };
        }
        return t;
    },

    splitTopLevelArgs(str) {
        const parts = [];
        let depth = 0;
        let start = 0;
        for (let i = 0; i < str.length; i++) {
            const ch = str[i];
            if (ch === '(') depth++;
            else if (ch === ')') depth--;
            else if (ch === ',' && depth === 0) {
                parts.push(str.slice(start, i).trim());
                start = i + 1;
            }
        }
        const tail = str.slice(start).trim();
        if (tail) parts.push(tail);
        return parts;
    },

    findTopLevelEquals(str) {
        let depth = 0;
        for (let i = 0; i < str.length; i++) {
            const ch = str[i];
            if (ch === '(') depth++;
            else if (ch === ')') depth--;
            else if (ch === '=' && depth === 0) {
                if (str[i - 1] === '<' || str[i - 1] === '>' || str[i - 1] === '!' || str[i + 1] === '>' || str[i + 1] === '=') {
                    continue;
                }
                return i;
            }
        }
        return -1;
    },

    parseForallPrefix(str) {
        const s = Model.stripOuterParens(String(str || ''));
        // Matches: ∀ x, body | ∀ x y, body | forall x, body | ∀ x : Term, body
        const m = s.match(/^(?:∀|forall)\s*([a-z][a-z0-9_₀-₉]*(?:\s+[a-z][a-z0-9_₀-₉]*)*)(?:\s*:\s*Term)?\s*[,.]\s*(.+)$/i);
        if (!m) return null;
        const params = m[1].trim().split(/\s+/);
        let bodyAst = Model.parseExpr(m[2]);
        for (let i = params.length - 1; i >= 0; i--) {
            bodyAst = {
                kind: 'forall',
                param: params[i],
                paramType: 'Term',
                body: bodyAst
            };
        }
        return bodyAst;
    },

    parseEqualityOrPredicate(str) {
        const s = Model.stripOuterParens(String(str || '').trim());
        // Check top-level equality (avoid splitting when top-level →, ∧, ∨, ⇔ exist)
        if (!/[→∧∨⇔]/.test(this.stripParenthesizedContent(s))) {
            const eqIdx = this.findTopLevelEquals(s);
            if (eqIdx > 0) {
                const lhs = s.slice(0, eqIdx).trim();
                const rhs = s.slice(eqIdx + 1).trim();
                if (lhs && rhs) {
                    return {
                        kind: 'equality',
                        left: this.parseTerm(lhs),
                        right: this.parseTerm(rhs)
                    };
                }
            }
        }
        // Predicate application: P(x) or R(x, y)
        const predMatch = s.match(/^([A-Z][A-Za-z0-9_₀-₉]*)\s*\((.+)\)$/);
        if (predMatch && this.stripParenthesizedContent(s) === `${predMatch[1]}()`) {
            return {
                kind: 'pred_app',
                pred: predMatch[1],
                args: this.splitTopLevelArgs(predMatch[2]).map(a => this.parseTerm(a))
            };
        }
        return null;
    },

    stripParenthesizedContent(s) {
        let out = '';
        let depth = 0;
        for (let i = 0; i < s.length; i++) {
            const ch = s[i];
            if (ch === '(') {
                if (depth === 0) out += '(';
                depth++;
            } else if (ch === ')') {
                depth--;
                if (depth === 0) out += ')';
            } else if (depth === 0) {
                out += ch;
            }
        }
        return out;
    },

    collectFreeTermVars(input, bound = new Set(), out = new Set()) {
        if (!input) return out;
        const ast = Model.parseExpr(input);
        if (!ast) return out;

        if (ast.kind === 'equality') {
            this.collectTermVars(ast.left).forEach(v => { if (!bound.has(v)) out.add(v); });
            this.collectTermVars(ast.right).forEach(v => { if (!bound.has(v)) out.add(v); });
        } else if (ast.kind === 'pred_app') {
            (ast.args || []).forEach(arg => {
                this.collectTermVars(arg).forEach(v => { if (!bound.has(v)) out.add(v); });
            });
        } else if (ast.kind === 'negation') {
            this.collectFreeTermVars(ast.operand, bound, out);
        } else if (ast.kind === 'forall') {
            const nextBound = new Set(bound);
            nextBound.add(ast.param);
            this.collectFreeTermVars(ast.body, nextBound, out);
        } else if (ast.kind === 'implication' || ast.kind === 'conjunction' || ast.kind === 'disjunction' || ast.kind === 'biimplication') {
            this.collectFreeTermVars(ast.left, bound, out);
            this.collectFreeTermVars(ast.right, bound, out);
        }
        return out;
    },

    getFreshTermName(baseName, forbiddenSet) {
        const cleanBase = String(baseName || 'x').replace(/[₀₁₂₃₄₅₆₇₈₉0-9]+$/, '') || 'x';
        const subscripts = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];
        for (let i = 0; i < subscripts.length; i++) {
            const cand = `${cleanBase}${subscripts[i]}`;
            if (!forbiddenSet.has(cand)) return cand;
        }
        let n = 10;
        while (forbiddenSet.has(`${cleanBase}${n}`)) n++;
        return `${cleanBase}${n}`;
    },

    substituteTerm(input, varName, replacementTermInput) {
        const ast = Model.cloneAst(Model.parseExpr(input));
        const repTerm = this.parseTerm(replacementTermInput);

        if (ast.kind === 'const' || ast.kind === 'atom') return ast;
        if (ast.kind === 'equality') {
            return {
                kind: 'equality',
                left: this.substituteInTerm(ast.left, varName, repTerm),
                right: this.substituteInTerm(ast.right, varName, repTerm)
            };
        }
        if (ast.kind === 'pred_app') {
            return {
                kind: 'pred_app',
                pred: ast.pred,
                args: (ast.args || []).map(a => this.substituteInTerm(a, varName, repTerm))
            };
        }
        if (ast.kind === 'negation') {
            return { ...ast, operand: this.substituteTerm(ast.operand, varName, repTerm) };
        }
        if (ast.kind === 'forall') {
            if (ast.param === varName) return ast;
            const repFree = this.collectTermVars(repTerm);
            if (repFree.has(ast.param)) {
                const avoid = new Set([
                    ...repFree,
                    ...this.collectFreeTermVars(ast.body),
                    varName
                ]);
                const freshParam = this.getFreshTermName(ast.param, avoid);
                const renamedBody = this.substituteTerm(ast.body, ast.param, { kind: 'term_var', name: freshParam });
                return {
                    ...ast,
                    param: freshParam,
                    body: this.substituteTerm(renamedBody, varName, repTerm)
                };
            }
            return {
                ...ast,
                body: this.substituteTerm(ast.body, varName, repTerm)
            };
        }
        if (ast.kind === 'implication' || ast.kind === 'conjunction' || ast.kind === 'disjunction' || ast.kind === 'biimplication') {
            return {
                ...ast,
                left: this.substituteTerm(ast.left, varName, repTerm),
                right: this.substituteTerm(ast.right, varName, repTerm)
            };
        }
        return ast;
    },

    splitForallGoal(goalInput) {
        const ast = Model.parseExpr(goalInput);
        if (!ast || ast.kind !== 'forall') return null;
        return {
            param: ast.param,
            paramType: ast.paramType || 'Term',
            body: Model.formatExpr(ast.body),
            bodyAst: Model.cloneAst(ast.body)
        };
    },

    isReflexiveEquality(goalInput) {
        const ast = Model.parseExpr(goalInput);
        if (!ast || ast.kind !== 'equality') return false;
        if (!this.termEquals(ast.left, ast.right)) return false;
        const availableTerms = new Set(this.getAvailableTermNames());
        const needed = this.collectTermVars(ast.left);
        for (const v of needed) {
            if (!availableTerms.has(v)) return false;
        }
        return true;
    },

    getActiveForallParams() {
        const stack = Model.state.proofStack || [];
        return stack
            .filter(frame => frame && frame.kind === 'forall' && frame.param)
            .map(frame => frame.param);
    },

    getAvailableTermNames(levelId = Model.state.currentLevelId) {
        const level = Model.getLevel(levelId);
        const names = new Set();
        (level?.locals || []).forEach(entry => {
            if (typeof entry === 'string') names.add(entry);
            else if (entry?.expr && (!entry.type || entry.type === 'Term')) names.add(entry.expr);
        });
        this.getActiveForallParams().forEach(p => names.add(p));
        return [...names];
    },

    findBezelCaptureConflict(itemExpr) {
        const free = this.collectFreeTermVars(itemExpr);
        const activeParams = this.getActiveForallParams();
        for (const param of activeParams) {
            if (free.has(param)) return param;
        }
        return null;
    },

    renameOuterBezelVar(oldName, newName) {
        const stack = Model.state.proofStack || [];
        const topFrame = stack[stack.length - 1];
        if (!topFrame) return;

        const repTerm = { kind: 'term_var', name: newName };
        const renameItemList = (items) => {
            (items || []).forEach(it => {
                if (this.collectFreeTermVars(it.expr).has(oldName)) {
                    it.expr = this.substituteTerm(it.expr, oldName, repTerm);
                    it.kind = Model.exprDisplayKind(it.expr);
                }
            });
        };

        renameItemList(topFrame.outerItems);
        stack.forEach(frame => {
            if (frame !== topFrame) renameItemList(frame.outerItems);
            renameItemList(frame.savedItems);
            if (frame.savedBranchItems) {
                renameItemList(frame.savedBranchItems[0]);
                renameItemList(frame.savedBranchItems[1]);
            }
        });
    },

    exprToFirstOrderPattern(exprInput, boundVars = new Set()) {
        const ast = Model.parseExpr(exprInput);
        if (!ast) return { kind: 'atom', v: String(exprInput) };

        const termToPat = (t) => {
            const parsed = this.parseTerm(t);
            if (parsed.kind === 'term_var') {
                return boundVars.has(parsed.name)
                    ? { kind: 'bound_term', name: parsed.name }
                    : { kind: 'term_var', v: parsed.name };
            }
            return { kind: 'term_app', fn: parsed.fn, args: parsed.args.map(termToPat) };
        };

        if (ast.kind === 'const') return { kind: 'const', val: ast.val };
        if (ast.kind === 'atom') return { kind: 'atom', v: ast.name };
        if (ast.kind === 'equality') {
            return {
                kind: 'equality',
                l: termToPat(ast.left),
                r: termToPat(ast.right)
            };
        }
        if (ast.kind === 'pred_app') {
            return {
                kind: 'pred_app',
                pred: ast.pred,
                args: (ast.args || []).map(termToPat)
            };
        }
        if (ast.kind === 'forall') {
            const nextBound = new Set(boundVars);
            nextBound.add(ast.param);
            return {
                kind: 'forall',
                param: ast.param,
                body: this.exprToFirstOrderPattern(ast.body, nextBound)
            };
        }
        if (ast.kind === 'negation') {
            return { kind: 'negation', operand: this.exprToFirstOrderPattern(ast.operand, boundVars) };
        }
        if (ast.kind === 'implication' || ast.kind === 'conjunction' || ast.kind === 'disjunction' || ast.kind === 'biimplication') {
            return {
                kind: ast.kind,
                l: this.exprToFirstOrderPattern(ast.left, boundVars),
                r: this.exprToFirstOrderPattern(ast.right, boundVars)
            };
        }
        return { kind: 'atom', v: Model.formatExpr(ast) };
    },

    termToPattern(t, boundVars = new Set()) {
        const parsed = this.parseTerm(t);
        if (parsed.kind === 'term_var') {
            return boundVars.has(parsed.name)
                ? { kind: 'bound_term', name: parsed.name }
                : { kind: 'term_var', v: parsed.name };
        }
        return {
            kind: 'term_app',
            fn: parsed.fn,
            args: parsed.args.map(arg => this.termToPattern(arg, boundVars))
        };
    },

    matchTermPattern(patTerm, termAst, bindings = {}) {
        const t = this.parseTerm(termAst);
        if (patTerm.kind === 'bound_term') {
            return t.kind === 'term_var' && t.name === patTerm.name;
        }
        if (patTerm.kind === 'term_var') {
            const existing = bindings[patTerm.v];
            if (existing && !this.termEquals(existing, t)) return false;
            bindings[patTerm.v] = Model.cloneAst(t);
            return true;
        }
        if (patTerm.kind === 'term_app') {
            return t.kind === 'term_app' &&
                t.fn === patTerm.fn &&
                t.args.length === patTerm.args.length &&
                patTerm.args.every((pArg, i) => this.matchTermPattern(pArg, t.args[i], bindings));
        }
        return false;
    },

    installModelHooks() {
        if (Model._dungeon1_5Installed) return;
        Model._dungeon1_5Installed = true;

        const foKinds = new Set(['bound_term', 'term_var', 'term_app', 'equality', 'pred_app', 'forall']);
        Model.isCustomPatternKind = (kind) => foKinds.has(kind);

        Model.getCustomPatternVars = (pat) => {
            if (!pat || typeof pat !== 'object') return [];
            if (pat.kind === 'bound_term') return [];
            if (pat.kind === 'term_var') return [pat.v];
            if (pat.kind === 'term_app' || pat.kind === 'pred_app') {
                return [...new Set((pat.args || []).flatMap(a => Model.getPatternVars(a)))];
            }
            if (pat.kind === 'equality') {
                return [...new Set([...Model.getPatternVars(pat.l), ...Model.getPatternVars(pat.r)])];
            }
            if (pat.kind === 'forall') {
                return Model.getPatternVars(pat.body).filter(v => v !== pat.param);
            }
            return [];
        };

        Model.cloneCustomPattern = (pat) => {
            if (pat.kind === 'bound_term' || pat.kind === 'term_var') return { ...pat };
            if (pat.kind === 'term_app') {
                return { kind: 'term_app', fn: pat.fn, args: (pat.args || []).map(a => Model.clonePattern(a)) };
            }
            if (pat.kind === 'pred_app') {
                return { kind: 'pred_app', pred: pat.pred, args: (pat.args || []).map(a => Model.clonePattern(a)) };
            }
            if (pat.kind === 'equality') {
                return { kind: 'equality', l: Model.clonePattern(pat.l), r: Model.clonePattern(pat.r) };
            }
            if (pat.kind === 'forall') {
                return { kind: 'forall', param: pat.param, body: Model.clonePattern(pat.body) };
            }
            return { ...pat };
        };

        Model.customPatternToExpr = (pat, bindings = Model.state.potionBindings) => {
            if (pat.kind === 'bound_term') return { kind: 'term_var', name: pat.name };
            if (pat.kind === 'term_var') {
                const bound = bindings ? bindings[pat.v] : undefined;
                return bound ? this.parseTerm(bound) : { kind: 'term_var', name: pat.v };
            }
            if (pat.kind === 'term_app') {
                return { kind: 'term_app', fn: pat.fn, args: (pat.args || []).map(a => Model.patternToExpr(a, bindings)) };
            }
            if (pat.kind === 'pred_app') {
                return { kind: 'pred_app', pred: pat.pred, args: (pat.args || []).map(a => Model.patternToExpr(a, bindings)) };
            }
            if (pat.kind === 'equality') {
                return { kind: 'equality', left: Model.patternToExpr(pat.l, bindings), right: Model.patternToExpr(pat.r, bindings) };
            }
            if (pat.kind === 'forall') {
                return { kind: 'forall', param: pat.param, paramType: 'Term', body: Model.patternToExpr(pat.body, bindings) };
            }
            return Model.patternToExpr(pat, bindings);
        };

        Model.matchCustomPattern = (pat, ast, bindings = {}) => {
            if (!pat || !ast) return null;
            if (pat.kind === 'equality') {
                if (ast.kind !== 'equality') return null;
                return this.matchTermPattern(pat.l, ast.left, bindings) &&
                       this.matchTermPattern(pat.r, ast.right, bindings) ? bindings : null;
            }
            if (pat.kind === 'pred_app') {
                if (ast.kind !== 'pred_app' || ast.pred !== pat.pred || ast.args.length !== pat.args.length) return null;
                return pat.args.every((pArg, i) => this.matchTermPattern(pArg, ast.args[i], bindings)) ? bindings : null;
            }
            if (pat.kind === 'forall') {
                if (ast.kind !== 'forall') return null;
                const bodyAst = ast.param === pat.param
                    ? ast.body
                    : this.substituteTerm(ast.body, ast.param, { kind: 'term_var', name: pat.param });
                return Model.matchPatternToExpr(pat.body, bodyAst, bindings);
            }
            return null;
        };

        Model.registerStringParser((raw) => this.parseForallPrefix(raw) || this.parseEqualityOrPredicate(raw));

        Model.registerAstHandler('forall', {
            precedence: 0,
            parseObject: (input) => ({
                kind: 'forall',
                param: input.param,
                paramType: input.paramType || 'Term',
                body: Model.parseExpr(input.body)
            }),
            format: (ast, parentPrec = 0) => {
                const text = `∀ ${ast.param}, ${Model.formatExpr(ast.body, 0)}`;
                return parentPrec > 0 ? `(${text})` : text;
            },
            clone: (ast) => ({
                kind: 'forall',
                param: ast.param,
                paramType: ast.paramType || 'Term',
                body: Model.cloneAst(ast.body)
            }),
            equals: (astA, astB) => {
                if (astA.param === astB.param) return Model.exprEquals(astA.body, astB.body);
                const renamedBBody = this.substituteTerm(astB.body, astB.param, { kind: 'term_var', name: astA.param });
                return Model.exprEquals(astA.body, renamedBBody);
            },
            exprToPattern: (ast, boundVars) => {
                const nextBound = new Set(boundVars);
                nextBound.add(ast.param);
                return {
                    kind: 'forall',
                    param: ast.param,
                    body: Model.exprToPattern(ast.body, nextBound)
                };
            }
        });

        Model.registerAstHandler('equality', {
            precedence: 5,
            parseObject: (input) => ({
                kind: 'equality',
                left: this.parseTerm(input.left),
                right: this.parseTerm(input.right)
            }),
            format: (ast, parentPrec = 0) => {
                const text = `${this.formatTerm(ast.left)} = ${this.formatTerm(ast.right)}`;
                return parentPrec > 5 ? `(${text})` : text;
            },
            clone: (ast) => ({
                kind: 'equality',
                left: this.parseTerm(ast.left),
                right: this.parseTerm(ast.right)
            }),
            equals: (astA, astB) =>
                this.termEquals(astA.left, astB.left) && this.termEquals(astA.right, astB.right),
            exprToPattern: (ast, boundVars) => ({
                kind: 'equality',
                l: this.termToPattern(ast.left, boundVars),
                r: this.termToPattern(ast.right, boundVars)
            })
        });

        Model.registerAstHandler('pred_app', {
            precedence: 6,
            parseObject: (input) => ({
                kind: 'pred_app',
                pred: input.pred,
                args: (input.args || []).map(a => this.parseTerm(a))
            }),
            format: (ast) =>
                `${ast.pred}(${(ast.args || []).map(a => this.formatTerm(a)).join(', ')})`,
            clone: (ast) => ({
                kind: 'pred_app',
                pred: ast.pred,
                args: (ast.args || []).map(a => this.parseTerm(a))
            }),
            equals: (astA, astB) =>
                astA.pred === astB.pred &&
                astA.args.length === astB.args.length &&
                astA.args.every((arg, i) => this.termEquals(arg, astB.args[i])),
            exprToPattern: (ast, boundVars) => ({
                kind: 'pred_app',
                pred: ast.pred,
                args: (ast.args || []).map(a => this.termToPattern(a, boundVars))
            })
        });

        Model.registerCraftChecker((expr) =>
            this.isActive() && Boolean(this.splitForallGoal(expr) || this.isReflexiveEquality(expr))
        );

        Model.registerLexiconProvider((lex, levelId) => {
            if (!this.isActive()) return lex;
            const level = Model.getLevel(levelId);
            const locals = [...(lex.locals || [])];
            (level?.locals || []).forEach(entry => {
                const obj = typeof entry === 'string' ? { expr: entry, type: 'Term' } : { type: 'Term', ...entry };
                if (!locals.some(e => (typeof e === 'string' ? e : e.expr) === obj.expr)) {
                    locals.push(obj);
                }
            });
            for (const param of this.getActiveForallParams()) {
                if (!locals.some(e => (typeof e === 'string' ? e : e.expr) === param)) {
                    locals.push({ expr: param, type: 'Term' });
                }
            }
            return { ...lex, locals };
        });

        if (typeof Model.hasUnboundConclusionVars === 'function' && !Model._foUnboundVarsWrapped) {
            Model._foUnboundVarsWrapped = true;
            const origHasUnbound = Model.hasUnboundConclusionVars.bind(Model);
            const hasUnboundTermPat = (tPat, bindings) => {
                if (!tPat) return false;
                if (typeof tPat === 'string') return !Model.isPatternConst(tPat) && !bindings[tPat];
                if (tPat.kind === 'term_var') return Boolean(tPat.v && !bindings[tPat.v]);
                if (tPat.kind === 'term_app') return (tPat.args || []).some(a => hasUnboundTermPat(a, bindings));
                return false;
            };
            const checkFoPattern = (pat, bindings) => {
                if (!pat || typeof pat !== 'object') return origHasUnbound(pat);
                if (pat.kind === 'equality') {
                    return hasUnboundTermPat(pat.l, bindings) || hasUnboundTermPat(pat.r, bindings);
                }
                if (pat.kind === 'pred_app') {
                    return (pat.args || []).some(a => hasUnboundTermPat(a, bindings));
                }
                if (pat.kind === 'forall') {
                    return checkFoPattern(pat.body, bindings);
                }
                if (pat.kind === 'negation') return checkFoPattern(pat.operand, bindings);
                if (pat.l || pat.r) return checkFoPattern(pat.l, bindings) || checkFoPattern(pat.r, bindings);
                return origHasUnbound(pat);
            };
            Model.hasUnboundConclusionVars = (pat) => checkFoPattern(pat, Model.state.potionBindings || {});
        }
    }
};