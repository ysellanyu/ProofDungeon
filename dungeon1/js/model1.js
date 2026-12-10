/**
 * Dungeon 1: Propositional Logic — Unification, Potions, Reformulation & Clarification
 */
Object.assign(Model, {
    patternToExpr(pat, bindings = null) {
        if (!pat) return { kind: 'const', val: 'True' };
        if (typeof pat === 'string') {
            if (bindings && Object.prototype.hasOwnProperty.call(bindings, pat)) {
                return this.cloneAst(bindings[pat]);
            }
            return this.isPatternConst(pat)
                ? { kind: 'const', val: pat }
                : { kind: 'atom', name: pat };
        }
        if (pat.kind === 'const') return { kind: 'const', val: pat.val };
        if (pat.kind === 'atom') {
            if (!pat.literal && bindings && Object.prototype.hasOwnProperty.call(bindings, pat.v)) {
                return this.cloneAst(bindings[pat.v]);
            }
            return { kind: 'atom', name: pat.v };
        }
        if (pat.kind === 'negation') {
            return { kind: 'negation', operand: this.patternToExpr(pat.operand, bindings) };
        }
        return {
            kind: pat.kind,
            left: this.patternToExpr(pat.l, bindings),
            right: this.patternToExpr(pat.r, bindings)
        };
    },

    applyReformulatedLevelTarget() {
        const s = this.state;
        const targetDef = s.levelTargetPotionDef;
        const level = this.getLevel();
        if (!targetDef || !level) return false;

        const origSpecs = Array.isArray(level.assumptions) ? level.assumptions : [];
        const newAssumptionSpecs = targetDef.premises.map(pat => {
            const exprAst = this.patternToExpr(pat);
            const exprStr = this.formatExpr(exprAst);
            const matchedOrig = origSpecs.find(spec =>
                this.exprEquals(this.assumptionSpecToAst(spec), exprAst)
            );
            if (matchedOrig && typeof matchedOrig === 'object') {
                return {
                    expr: exprStr,
                    inert: Boolean(matchedOrig.inert),
                    generic: Boolean(matchedOrig.generic)
                };
            }
            return exprStr;
        });

        s.proofStack = [];
        s.workspaceItems = [];
        s.branchItems = { 0: [], 1: [] };
        s.currentGoal = this.canonicalize(this.patternToExpr(targetDef.conclusion));
        s.currentGoalAst = this.parseExpr(s.currentGoal);
        s.isLevelTargetReformulated = true;

        newAssumptionSpecs.forEach((spec, idx) => {
            this.pushInitialAssumption(spec, idx);
        });
        return true;
    },

    isOpaqueRoom(levelId = this.state.currentLevelId) {
        const level = this.getLevel(levelId);
        return Boolean(level && level.opaqueRoom);
    },

    isLevelTargetActionable() {
        if (!this.isOpaqueRoom()) return true;
        return Boolean(this.state.isLevelTargetClarified);
    },

    clarifyLevelTarget(defId = this.state.selectedClarifyDef) {
        const s = this.state;
        if (!defId) return false;
        const targetDef = this.getLevelTargetPotionDef();
        if (!targetDef) return false;

        let changedAny = false;
        const nextPremises = (targetDef.premises || []).map(pat => {
            const exprAst = this.patternToExpr(pat);
            const clarifiedAst = this.clarifyAstAtPath(exprAst, defId, '');
            if (clarifiedAst) {
                changedAny = true;
                return this.exprToPattern(clarifiedAst);
            }
            return this.clonePattern(pat);
        });

        const goalAst = this.patternToExpr(targetDef.conclusion);
        const clarifiedGoalAst = this.clarifyAstAtPath(goalAst, defId, '');
        let nextConclusion = this.clonePattern(targetDef.conclusion);
        if (clarifiedGoalAst) {
            changedAny = true;
            nextConclusion = this.exprToPattern(clarifiedGoalAst);
        }

        if (!changedAny) return false;

        s.levelTargetPotionDef = {
            ...targetDef,
            premises: nextPremises,
            conclusion: nextConclusion
        };
        s.isLevelTargetClarified = true;
        return true;
    },

    applyClarifiedLevelTarget() {
        const s = this.state;
        const targetDef = s.levelTargetPotionDef;
        const level = this.getLevel();
        if (!targetDef || !level) return false;

        const origSpecs = Array.isArray(level.assumptions) ? level.assumptions : [];
        const newAssumptionSpecs = targetDef.premises.map(pat => {
            const exprAst = this.patternToExpr(pat);
            const exprStr = this.formatExpr(exprAst);
            const matchedOrig = origSpecs.find(spec =>
                this.exprEquals(this.assumptionSpecToAst(spec), exprAst)
            );
            if (matchedOrig && typeof matchedOrig === 'object') {
                return {
                    expr: exprStr,
                    inert: Boolean(matchedOrig.inert),
                    generic: Boolean(matchedOrig.generic)
                };
            }
            return exprStr;
        });

        s.proofStack = [];
        s.workspaceItems = [];
        s.branchItems = { 0: [], 1: [] };
        s.currentGoal = this.canonicalize(this.patternToExpr(targetDef.conclusion));
        s.currentGoalAst = this.parseExpr(s.currentGoal);

        newAssumptionSpecs.forEach((spec, idx) => {
            this.pushInitialAssumption(spec, idx);
        });
        return true;
    },

    patternMatchesClarifyDef(pat, def) {
        if (!pat || !def) return false;
        const ast = this.patternToExpr(pat);
        return Boolean(this.matchPatternToExpr(def.lhsPattern, ast, {}));
    },

    canClarifyLevelTarget(defId = this.state.selectedClarifyDef) {
        if (!defId) return false;
        const def = this.getLevelDefinitions().find(d => d.id === defId);
        const targetDef = this.getLevelTargetPotionDef();
        if (!def || !targetDef) return false;
        if (this.patternMatchesClarifyDef(targetDef.conclusion, def)) return true;
        return (targetDef.premises || []).some(p => this.patternMatchesClarifyDef(p, def));
    },

    getLevelTargetPotionDef(levelId = this.state.currentLevelId) {
        if (levelId === this.state.currentLevelId && this.state.levelTargetPotionDef) {
            return this.state.levelTargetPotionDef;
        }
        const existingDef = DATA.POTIONS?.[`level_${levelId}`];
        return existingDef || this.createLevelPotion(levelId);
    },

    curryPotionDefPremise(def, premiseIdx) {
        if (!def || premiseIdx < 0 || premiseIdx >= def.premises.length) return false;
        const moved = this.clonePattern(def.premises[premiseIdx]);
        const remaining = def.premises
            .filter((_, idx) => idx !== premiseIdx)
            .map(p => this.clonePattern(p));
        def.premises = remaining;
        def.conclusion = {
            kind: 'implication',
            l: moved,
            r: this.clonePattern(def.conclusion)
        };
        return true;
    },

    uncurryPotionDefConclusion(def) {
        if (!def || def.conclusion?.kind !== 'implication') return false;
        const antecedent = this.clonePattern(def.conclusion.l);
        const consequent = this.clonePattern(def.conclusion.r);
        def.premises = [...def.premises.map(p => this.clonePattern(p)), antecedent];
        def.conclusion = consequent;
        return true;
    },

    curryLevelTargetPremise(premiseIdx) {
        return this.curryPotionDefPremise(this.state.levelTargetPotionDef, premiseIdx);
    },

    uncurryLevelTargetConclusion() {
        return this.uncurryPotionDefConclusion(this.state.levelTargetPotionDef);
    },

    getCauldronMaxUses() {
        const level = this.getLevel();
        if (!level) return null;
        if (Object.prototype.hasOwnProperty.call(level, 'cauldronLimit') && level.cauldronLimit !== null && level.cauldronLimit !== undefined) {
            return level.cauldronLimit;
        }
        return null;
    },

    getRemainingCauldronUses() {
        const maxUses = this.getCauldronMaxUses();
        if (maxUses === null) return Infinity;
        const used = this.state.cauldronUses || 0;
        return Math.max(0, maxUses - used);
    },

    canUseCauldron() {
        return this.getRemainingCauldronUses() > 0;
    },

    recordCauldronUse() {
        this.state.cauldronUses = (this.state.cauldronUses || 0) + 1;
    },

    refundCauldronUse() {
        this.state.cauldronUses = Math.max(0, (this.state.cauldronUses || 0) - 1);
    },

    unifyVariables(proposedBindings) {
        for (const [varName, val] of Object.entries(proposedBindings)) {
            if (this.state.potionBindings[varName] && !this.exprEquals(this.state.potionBindings[varName], val)) {
                return false;
            }
        }
        Object.assign(this.state.potionBindings, proposedBindings);
        return true;
    },

    matchPatternToExpr(pat, exprInput, bindings = {}) {
        const ast = this.parseExpr(exprInput);
        if (!pat) return null;

        if (typeof pat === 'string') {
            if (this.isPatternConst(pat)) {
                return this.exprEquals(ast, pat) ? bindings : null;
            }
            if (bindings[pat] && !this.exprEquals(bindings[pat], ast)) {
                return null;
            }
            bindings[pat] = this.cloneAst(ast);
            return bindings;
        }

        if (pat.kind === 'const') {
            return this.exprEquals(ast, pat.val) ? bindings : null;
        }

        if (pat.kind === 'atom') {
            if (pat.literal) {
                return (ast.kind === 'atom' && ast.name === pat.v) ? bindings : null;
            }
            return this.matchPatternToExpr(pat.v, ast, bindings);
        }

        if (pat.kind === 'negation') {
            if (ast.kind !== 'negation') return null;
            return this.matchPatternToExpr(pat.operand, ast.operand, bindings);
        }

        if (ast.kind !== pat.kind) return null;
        if (!this.matchPatternToExpr(pat.l, ast.left, bindings)) return null;
        if (!this.matchPatternToExpr(pat.r, ast.right, bindings)) return null;
        return bindings;
    },

    exprToPattern(exprInput) {
        const ast = this.parseExpr(exprInput);
        if (ast.kind === 'const') {
            return { kind: 'const', val: ast.val };
        }
        if (ast.kind === 'atom') {
            return this.isPatternConst(ast.name)
                ? { kind: 'const', val: ast.name }
                : { kind: 'atom', v: ast.name };
        }
        if (ast.kind === 'negation') {
            return {
                kind: 'negation',
                operand: this.exprToPattern(ast.operand)
            };
        }
        return {
            kind: ast.kind,
            l: this.exprToPattern(ast.left),
            r: this.exprToPattern(ast.right)
        };
    },

    createLevelPotion(levelId) {
        const level = this.getLevel(levelId);
        if (!level) return null;

        const premises = (level.assumptions || []).map(item =>
            this.exprToPattern(this.assumptionSpecToAst(item))
        );

        return {
            levelId,
            title: level.title || '',
            codename: level.codename || level.id,
            info: level.potionInfo || '',
            premises,
            conclusion: this.exprToPattern(level.goal)
        };
    },

    createRecordedPotion(premiseExprs, goalExpr) {
        const deduped = [];
        (premiseExprs || []).forEach(expr => {
            if (!deduped.some(existing => this.exprEquals(existing, expr))) {
                deduped.push(expr);
            }
        });
        const recNum = Object.keys(DATA.POTIONS).filter(k => DATA.POTIONS[k]?.recorded).length + 1;
        return {
            recorded: true,
            title: 'Recorded Lemma',
            codename: `lemma_${recNum}`,
            info: 'A custom lemma recorded from a completed subproof for reuse elsewhere in your proof.',
            premises: deduped.map(expr => this.exprToPattern(expr)),
            conclusion: this.exprToPattern(goalExpr)
        };
    },

    getActivePotionDef() {
        if (!this.state.activeDeployedPotion) return null;
        return DATA.POTIONS[this.state.activeDeployedPotion] || null;
    },

    clonePattern(pat) {
        if (!pat || typeof pat !== 'object') return pat;
        if (pat.kind === 'const' || pat.kind === 'atom') return { ...pat };
        if (pat.kind === 'negation') {
            return { kind: 'negation', operand: this.clonePattern(pat.operand) };
        }
        return {
            kind: pat.kind,
            l: this.clonePattern(pat.l),
            r: this.clonePattern(pat.r)
        };
    },

    curryDeployedPremise(premiseIdx) {
        return this.curryPotionDefPremise(this.getActivePotionDef(), premiseIdx);
    },

    uncurryDeployedConclusion() {
        return this.uncurryPotionDefConclusion(this.getActivePotionDef());
    },

    getPatternVars(pat) {
        if (!pat) return [];
        if (typeof pat === 'string') return this.isPatternConst(pat) ? [] : [pat];
        if (pat.kind === 'const') return [];
        if (pat.kind === 'atom') return this.isPatternConst(pat.v) ? [] : [pat.v];
        if (pat.kind === 'negation') return this.getPatternVars(pat.operand);
        return [...new Set([...this.getPatternVars(pat.l), ...this.getPatternVars(pat.r)])];
    },

    hasUnboundConclusionVars(pat) {
        return this.getPatternVars(pat).some(v => !this.state.potionBindings[v]);
    },

    patternToExpr(pat, bindings = this.state.potionBindings) {
        if (!pat) return { kind: 'const', val: 'True' };
        if (typeof pat === 'string') {
            if (this.isPatternConst(pat)) return this.parseExpr(pat);
            return bindings[pat] ? this.cloneAst(bindings[pat]) : { kind: 'atom', name: pat };
        }
        if (pat.kind === 'const') return { kind: 'const', val: pat.val };
        if (pat.kind === 'atom') {
            if (pat.literal) return { kind: 'atom', name: pat.v };
            return this.patternToExpr(pat.v, bindings);
        }
        if (pat.kind === 'negation') {
            return { kind: 'negation', operand: this.patternToExpr(pat.operand, bindings) };
        }
        return {
            kind: pat.kind,
            left: this.patternToExpr(pat.l, bindings),
            right: this.patternToExpr(pat.r, bindings)
        };
    },

    formatCompoundSide(expr) {
        return this.formatExpr(expr, this.EXPR_PRECEDENCE.negation);
    },

    isPatternConst(sym) {
        if (sym === 'True' || sym === 'False') return true;
        const neg = this.parseNegation(sym);
        return Boolean(neg && this.isPatternConst(neg.operand));
    },

    unfoldAstWithDefinition(input, def) {
        const ast = this.cloneAst(this.parseExpr(input));
        const bindings = this.matchPatternToExpr(def.lhsPattern, ast, {});
        if (bindings) {
            const instantiated = def.rhsExpr
                ? this.cloneAst(this.parseExpr(def.rhsExpr))
                : this.patternToExpr(def.rhsPattern, bindings);
            instantiated.clarifiedFrom = this.cloneAst(ast);
            instantiated.clarifiedView = 'clarified';
            return { ast: instantiated, changed: true };
        }
        if (ast.kind === 'const' || ast.kind === 'atom') {
            return { ast, changed: false };
        }
        if (ast.kind === 'negation') {
            const sub = this.unfoldAstWithDefinition(ast.operand, def);
            return { ast: { ...ast, operand: sub.ast }, changed: sub.changed };
        }
        const lSub = this.unfoldAstWithDefinition(ast.left, def);
        const rSub = this.unfoldAstWithDefinition(ast.right, def);
        return {
            ast: { ...ast, left: lSub.ast, right: rSub.ast },
            changed: lSub.changed || rSub.changed
        };
    },

    getAstAtPath(exprInput, path = '') {
        let ast = (exprInput && typeof exprInput === 'object' && exprInput.kind) ? exprInput : this.parseExpr(exprInput);
        if (!path) return ast;
        for (const seg of path.split('.')) {
            while (ast && ast.clarifiedFrom && ast.clarifiedView === 'original') {
                ast = ast.clarifiedFrom;
            }
            if (!ast) return null;
            if (seg === 'operand' && ast.kind === 'negation') ast = ast.operand;
            else if (seg === 'left' && (ast.kind === 'implication' || ast.kind === 'conjunction' || ast.kind === 'disjunction' || ast.kind === 'biimplication')) ast = ast.left;
            else if (seg === 'right' && (ast.kind === 'implication' || ast.kind === 'conjunction' || ast.kind === 'disjunction' || ast.kind === 'biimplication')) ast = ast.right;
            else return null;
        }
        return ast;
    },

    buildDisplayedAst(exprInput) {
        const ast = this.parseExpr(exprInput);
        if (!ast || typeof ast !== 'object') return ast;
        if (ast.clarifiedFrom && ast.clarifiedView === 'original') {
            return this.buildDisplayedAst(ast.clarifiedFrom);
        }
        const meta = ast.clarifiedFrom
            ? { clarifiedFrom: this.cloneAst(ast.clarifiedFrom), clarifiedView: ast.clarifiedView || 'clarified' }
            : {};
        if (ast.kind === 'negation') {
            return {
                kind: 'negation',
                operand: this.buildDisplayedAst(ast.operand),
                ...meta
            };
        }
        if (ast.kind === 'implication' || ast.kind === 'conjunction' || ast.kind === 'disjunction' || ast.kind === 'biimplication') {
            return {
                kind: ast.kind,
                left: this.buildDisplayedAst(ast.left),
                right: this.buildDisplayedAst(ast.right),
                ...meta
            };
        }
        return { ...ast, ...meta };
    },

    toggleNodeClarifyView(exprInput, path = '') {
        const root = this.cloneAst(this.parseExpr(exprInput));
        let curr = root;
        if (path) {
            for (const seg of path.split('.')) {
                while (curr && curr.clarifiedFrom && curr.clarifiedView === 'original') {
                    curr = curr.clarifiedFrom;
                }
                if (!curr) return root;
                if (seg === 'operand' && curr.kind === 'negation') curr = curr.operand;
                else if (seg === 'left' && (curr.kind === 'implication' || curr.kind === 'conjunction' || curr.kind === 'disjunction' || curr.kind === 'biimplication')) curr = curr.left;
                else if (seg === 'right' && (curr.kind === 'implication' || curr.kind === 'conjunction' || curr.kind === 'disjunction' || curr.kind === 'biimplication')) curr = curr.right;
                else return root;
            }
        }
        if (!curr || !curr.clarifiedFrom) return root;
        curr.clarifiedView = curr.clarifiedView === 'original' ? 'clarified' : 'original';
        return root;
    },

    hasAnyClarification(exprInput) {
        const ast = this.parseExpr(exprInput);
        if (!ast || typeof ast !== 'object') return false;
        if (ast.clarifiedFrom) return true;
        if (ast.kind === 'negation') return this.hasAnyClarification(ast.operand);
        if (ast.kind === 'implication' || ast.kind === 'conjunction' || ast.kind === 'disjunction' || ast.kind === 'biimplication') {
            return this.hasAnyClarification(ast.left) || this.hasAnyClarification(ast.right);
        }
        return false;
    },

    syncSubClarificationToOriginal(origAst, targetBefore, clarifiedSub) {
        if (!origAst || typeof origAst !== 'object') return origAst;
        if (!origAst.clarifiedFrom && this.exprEquals(origAst, targetBefore)) {
            return this.cloneAst(clarifiedSub);
        }
        const next = { ...origAst };
        if (next.clarifiedFrom) {
            next.clarifiedFrom = this.syncSubClarificationToOriginal(next.clarifiedFrom, targetBefore, clarifiedSub);
        }
        if (next.kind === 'negation') {
            next.operand = this.syncSubClarificationToOriginal(next.operand, targetBefore, clarifiedSub);
        } else if (next.kind === 'implication' || next.kind === 'conjunction' || next.kind === 'disjunction' || next.kind === 'biimplication') {
            next.left = this.syncSubClarificationToOriginal(next.left, targetBefore, clarifiedSub);
            next.right = this.syncSubClarificationToOriginal(next.right, targetBefore, clarifiedSub);
        }
        return next;
    },

    unfoldAstAtPath(input, def, path = '') {
        const ast = this.cloneAst(this.parseExpr(input));
        if (!path) {
            if (ast.clarifiedFrom && ast.clarifiedView === 'original') {
                const sub = this.unfoldAstAtPath(ast.clarifiedFrom, def, '');
                return { ast: { ...ast, clarifiedFrom: sub.ast }, changed: sub.changed };
            }
            const bindings = this.matchPatternToExpr(def.lhsPattern, ast, {});
            if (!bindings) return { ast, changed: false };
            const instantiated = def.rhsExpr
                ? this.cloneAst(this.parseExpr(def.rhsExpr))
                : this.patternToExpr(def.rhsPattern, bindings);
            instantiated.clarifiedFrom = this.cloneAst(ast);
            instantiated.clarifiedView = 'clarified';
            return { ast: instantiated, changed: true };
        }
        if (ast.clarifiedFrom && ast.clarifiedView === 'original') {
            const sub = this.unfoldAstAtPath(ast.clarifiedFrom, def, path);
            return { ast: { ...ast, clarifiedFrom: sub.ast }, changed: sub.changed };
        }
        const dotIdx = path.indexOf('.');
        const head = dotIdx === -1 ? path : path.slice(0, dotIdx);
        const rest = dotIdx === -1 ? '' : path.slice(dotIdx + 1);
        if (head === 'operand' && ast.kind === 'negation') {
            const sub = this.unfoldAstAtPath(ast.operand, def, rest);
            if (!sub.changed) return { ast, changed: false };
            const next = { ...ast, operand: sub.ast };
            if (next.clarifiedFrom && sub.ast.clarifiedFrom) {
                next.clarifiedFrom = this.syncSubClarificationToOriginal(next.clarifiedFrom, sub.ast.clarifiedFrom, sub.ast);
            }
            return { ast: next, changed: true };
        }
        if (head === 'left' && (ast.kind === 'implication' || ast.kind === 'conjunction' || ast.kind === 'disjunction' || ast.kind === 'biimplication')) {
            const sub = this.unfoldAstAtPath(ast.left, def, rest);
            if (!sub.changed) return { ast, changed: false };
            const next = { ...ast, left: sub.ast, right: ast.right };
            if (next.clarifiedFrom && sub.ast.clarifiedFrom) {
                next.clarifiedFrom = this.syncSubClarificationToOriginal(next.clarifiedFrom, sub.ast.clarifiedFrom, sub.ast);
            }
            return { ast: next, changed: true };
        }
        if (head === 'right' && (ast.kind === 'implication' || ast.kind === 'conjunction' || ast.kind === 'disjunction' || ast.kind === 'biimplication')) {
            const sub = this.unfoldAstAtPath(ast.right, def, rest);
            if (!sub.changed) return { ast, changed: false };
            const next = { ...ast, left: ast.left, right: sub.ast };
            if (next.clarifiedFrom && sub.ast.clarifiedFrom) {
                next.clarifiedFrom = this.syncSubClarificationToOriginal(next.clarifiedFrom, sub.ast.clarifiedFrom, sub.ast);
            }
            return { ast: next, changed: true };
        }
        return { ast, changed: false };
    },

    clarifyAstAtPath(expr, defId = this.state.selectedClarifyDef, path = '') {
        if (!expr || !defId) return null;
        const def = this.getLevelDefinitions().find(d => d.id === defId);
        if (!def) return null;
        const res = this.unfoldAstAtPath(expr, def, path);
        return res.changed ? res.ast : null;
    },

    clarifyExprAtPath(expr, defId = this.state.selectedClarifyDef, path = '') {
        const ast = this.clarifyAstAtPath(expr, defId, path);
        return ast ? this.formatExpr(ast) : null;
    },

    clarifyExprWithDef(expr, defId = this.state.selectedClarifyDef) {
        if (!expr || !defId) return null;
        const def = this.getLevelDefinitions().find(d => d.id === defId);
        if (!def) return null;
        const res = this.unfoldAstWithDefinition(expr, def);
        return res.changed ? this.formatExpr(res.ast) : null;
    },

    clarifyExpr(expr, defId = null) {
        if (!expr) return null;
        if (defId) return this.clarifyExprWithDef(expr, defId);
        for (const def of this.getLevelDefinitions()) {
            const res = this.unfoldAstWithDefinition(expr, def);
            if (res.changed) return this.formatExpr(res.ast);
        }
        return null;
    },

    resolvePatternSide(sym, bindings = this.state.potionBindings) {
        if (this.isPatternConst(sym)) return sym;
        const val = bindings ? bindings[sym] : undefined;
        return val !== undefined && val !== null ? this.formatExpr(val) : val;
    },

    formatDraggedProposition(dataTransfer) {
        const type = dataTransfer.getData('type');
        if (type === 'atom' || type === 'level-name') {
            const raw = dataTransfer.getData('text/plain');
            return this.canonicalize(raw);
        }
        if (type === 'implication') return this.formatExpr({ kind: 'implication', left: this.parseExpr(dataTransfer.getData('left')), right: this.parseExpr(dataTransfer.getData('right')) });
        if (type === 'conjunction') return this.formatExpr({ kind: 'conjunction', left: this.parseExpr(dataTransfer.getData('left')), right: this.parseExpr(dataTransfer.getData('right')) });
        if (type === 'disjunction') return this.formatExpr({ kind: 'disjunction', left: this.parseExpr(dataTransfer.getData('left')), right: this.parseExpr(dataTransfer.getData('right')) });
        return '';
    },

    formatPatternLabel(pat, bindings = this.state.potionBindings) {
        if (typeof pat === 'string') return this.canonicalize(this.resolvePatternSide(pat, bindings));
        if (pat.kind === 'const') return pat.val;
        if (pat.kind === 'atom') return this.canonicalize(this.resolvePatternSide(pat.v, bindings));
        if (pat.kind === 'negation') {
            return this.formatExpr({ kind: 'negation', operand: this.parseExpr(this.formatPatternLabel(pat.operand, bindings)) });
        }
        return this.formatExpr({
            kind: pat.kind,
            left: this.parseExpr(this.formatPatternLabel(pat.l, bindings)),
            right: this.parseExpr(this.formatPatternLabel(pat.r, bindings))
        });
    }
});
