/**
 * Dungeon 2: Dependent Types — Model Extensions
 * Tracks typed terms on the workspace and unified 4-row Lexicon categories
 * (Definitions, Local Variables, Primitives, Etched),
 * and validates type-inhabitation goals (? : τ).
 */
const Model2 = {
    isActive() {
        return typeof Model !== 'undefined' && Model.state?.currentDungeon === 2;
    },

    state: {
        currentLevelId: null,
        workspaceTerms: [],   // [{ id, sort: 'term', expr, type, x, y }]
        customDefinitions: [],// [{ id, lhs, rhs, isCustom }]
        primitives: [],       // [{ expr, type }] (absorbs former TYPES row + built-in constructors)
        etchedTerms: [],      // [{ expr, type, removable }]
        goalType: null,       // e.g. 'Prop' | 'Type' | 'Bool' | 'A → B' | null
        satisfiedTerm: null,  // { expr, type } once dropped into goal slot
        proofStack: []        // [{ kind: 'function', domainType, codomainType, goalType, paramName, savedTerms, outerTerms, savedSatisfiedTerm }]
    },

    init() {
        this.installDefinitionHooks();
    },

    normalizeType(typeStr) {
        return String(typeStr || '')
            .trim()
            .replace(/->|⟶/g, '→')
            .replace(/\s*→\s*/g, ' → ')
            .replace(/\s+/g, ' ');
    },

    typesEqual(t1, t2) {
        return this.normalizeType(t1) === this.normalizeType(t2);
    },

    resetForLevel(lvl = null) {
        this.state.satisfiedTerm = null;
        this.state.proofStack = [];
        this.state.goalType = lvl && lvl.goalKind === 'type'
            ? this.normalizeType(lvl.goalType)
            : null;
        const rawPrimitives = [
            ...(lvl?.primitives || []),
            ...(lvl?.types || []).map(t => ({ expr: t.expr, type: t.type || 'Type' })),
            ...(lvl?.lexiconTerms || []).filter(t => t.primitive)
        ];
        this.state.primitives = rawPrimitives.map(t => ({
            expr: t.expr,
            type: this.normalizeType(t.type || 'Type')
        }));
        this.state.etchedTerms = (lvl?.lexiconTerms || [])
            .filter(t => !t.primitive)
            .map(t => ({
                expr: t.expr,
                type: this.normalizeType(t.type),
                removable: false
            }));
        this.state.customDefinitions = (lvl?.definitions || []).map((d, idx) => ({
            id: d.id || `d2_def_${idx}`,
            lhs: d.lhs,
            rhs: d.rhs,
            isCustom: false
        }));
        this.state.workspaceTerms = (lvl?.terms || []).map((t, idx) => ({
            id: `term_${lvl.id}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
            sort: 'term',
            expr: t.expr,
            type: this.normalizeType(t.type),
            slots: [],
            x: typeof t.x === 'number' ? t.x : null,
            y: typeof t.y === 'number' ? t.y : null
        }));
    },

    getLocalVariables() {
        // Only variables currently in the active room or inherited in outer bezel frames belong in LOCAL.
        // Variables bound inside un-entered function types (e.g. `x` in `(x : A) → B`) are excluded
        // until the player dives in to craft that function.
        const seen = new Map();
        const primitiveNames = new Set((this.state.primitives || []).map(p => p.expr));
        const defNames = new Set((this.state.customDefinitions || []).map(d => d.lhs));

        const addIfLocalVar = (term) => {
            if (!term || !term.expr) return;
            if (/\s|↦|\(|\)/.test(term.expr)) return;
            if (primitiveNames.has(term.expr) || defNames.has(term.expr)) return;
            const normType = this.normalizeType(term.type);
            const key = `${term.expr}::${normType}`;
            if (!seen.has(key)) {
                seen.set(key, { expr: term.expr, type: normType });
            }
        };

        (this.state.workspaceTerms || []).forEach(addIfLocalVar);
        (this.state.proofStack || []).forEach(frame => {
            (frame.outerTerms || []).forEach(addIfLocalVar);
        });
        return [...seen.values()];
    },

    getLexiconData() {
        return {
            definitions: this.state.customDefinitions || [],
            locals: this.getLocalVariables(),
            primitives: this.state.primitives || [],
            etched: this.state.etchedTerms || []
        };
    },

    snapshotTerms(terms = this.state.workspaceTerms) {
        return (terms || []).map(t => ({
            ...t,
            slots: Array.isArray(t.slots) ? t.slots.map(s => ({ ...s })) : [],
            lambda: t.lambda ? {
                paramName: t.lambda.paramName,
                domainType: t.lambda.domainType,
                bodyExpr: t.lambda.bodyExpr,
                bodyType: t.lambda.bodyType,
                bodyLambda: t.lambda.bodyLambda || null
            } : null
        }));
    },

    getFreshParamName(domainType = '') {
        const used = new Set([
            ...(this.state.workspaceTerms || []).map(t => t.expr),
            ...(this.state.primitives || []).map(t => t.expr),
            ...(this.state.etchedTerms || []).map(t => t.expr),
            ...(this.state.proofStack || []).flatMap(f => [
                f.paramName,
                ...(f.outerTerms || []).map(t => t.expr)
            ])
        ]);
        const normDom = this.normalizeType(domainType);
        const preferred = /^[A-Z]$/.test(normDom)
            ? ['x', 'y', 'z', 'u', 'v', 'w']
            : ['x', 'y', 'z', 'a', 'b', 'c'];
        for (const base of preferred) {
            if (!used.has(base)) return base;
        }
        let idx = 1;
        while (used.has(`x${idx}`)) idx++;
        return `x${idx}`;
    },

    findTermById(termId) {
        return this.state.workspaceTerms.find(t => t.id === termId) || null;
    },

    formatArrowDomain(typeStr) {
        const norm = this.normalizeType(typeStr);
        let depth = 0;
        for (let i = 0; i < norm.length; i++) {
            if (norm[i] === '(') depth++;
            else if (norm[i] === ')') depth--;
            else if (depth === 0 && norm[i] === '→') {
                return `(${norm})`;
            }
        }
        return norm;
    },

    prependArrowType(domainType, codomainType) {
        const dom = this.formatArrowDomain(domainType);
        const cod = this.normalizeType(codomainType);
        return this.normalizeType(`${dom} → ${cod}`);
    },

    spawnTerm(expr, type, coords = {}) {
        const normType = this.normalizeType(type);
        const initialSlots = Array.isArray(coords.slots)
            ? coords.slots.map(s => ({ ...s }))
            : [];
        const lambdaMeta = coords.lambda ? {
            paramName: coords.lambda.paramName,
            domainType: this.normalizeType(coords.lambda.domainType),
            bodyExpr: coords.lambda.bodyExpr,
            bodyType: this.normalizeType(coords.lambda.bodyType),
            bodyLambda: coords.lambda.bodyLambda || null
        } : null;
        const existing = initialSlots.length === 0 && !lambdaMeta
            ? this.state.workspaceTerms.find(
                t => t.expr === expr && t.type === normType && (!t.slots || t.slots.length === 0) && !t.lambda
            )
            : null;
        if (existing) {
            if (typeof coords.x === 'number') existing.x = coords.x;
            if (typeof coords.y === 'number') existing.y = coords.y;
            return existing;
        }

        const idx = this.state.workspaceTerms.length;
        const term = {
            id: `term_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
            sort: 'term',
            expr,
            type: normType,
            slots: initialSlots,
            lambda: lambdaMeta,
            x: typeof coords.x === 'number' ? coords.x : null,
            y: typeof coords.y === 'number' ? coords.y : null
        };
        this.state.workspaceTerms.push(term);
        return term;
    },

    trySubmitTermToGoal(termExpr, termType, lambdaMeta = null) {
        if (!this.state.goalType) return false;
        if (!this.typesEqual(termType, this.state.goalType)) return false;
        this.state.satisfiedTerm = {
            expr: termExpr,
            type: this.normalizeType(termType),
            lambda: lambdaMeta ? {
                paramName: lambdaMeta.paramName,
                domainType: this.normalizeType(lambdaMeta.domainType),
                bodyExpr: lambdaMeta.bodyExpr,
                bodyType: this.normalizeType(lambdaMeta.bodyType),
                bodyLambda: lambdaMeta.bodyLambda || null
            } : null
        };
        return true;
    },

    installDefinitionHooks() {
        if (Model._dungeon2DefsInstalled) return;
        Model._dungeon2DefsInstalled = true;

        const origGetLevelDefinitions = Model.getLevelDefinitions?.bind(Model);
        if (origGetLevelDefinitions) {
            Model.getLevelDefinitions = (levelId = Model.state.currentLevelId) => {
                // In Dungeon 2 levels, suppress Dungeon 1's built-in definition bar so items belong to Lexicon
                if (this.isActive()) {
                    return [];
                }
                return origGetLevelDefinitions(levelId);
            };
        }
    }
};