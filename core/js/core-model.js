/**
 * Core Shared Model — State, AST Parser/Formatter, Stack & Workspace Items
 */
const Model = {
    state: {
        debugUnlockAll: true, // Set to false for normal progression
        currentDungeon: 1,
        dungeonProgress: {}, // { [dungeonId]: { currentLevelId, maxUnlockedIndex, completedLevels: Set } }
        activePotionFolder: 1,
        currentLevelId: null,
        maxUnlockedIndex: 0,
        currentGoal: '',
        unlockedPotions: new Set(),
        activePotions: new Set(),
        unlockedSpells: new Set(),
        unlockedCodex: new Map(),
        hasExplainedWildcard: false,
        hasShownLevel1Intro: false,
        seenHypotheticalHint: false,
        seenInnerSanctumHint: false,
        seenSplitDoorHint: false,
        grimoireCollected: false,
        guideCollected: false,
        spellsCollected: false,
        activeDeployedPotion: null,
        armedSpell: null,
        currentGoalAst: null,
        reformulateTarget: null, // null | 'cauldron' | 'level-target'
        levelTargetPotionDef: null,
        isLevelTargetReformulated: false,
        isLevelTargetClarified: false,
        selectedClarifyDef: null,
        proofStack: [],
        craftUses: 0,
        spellUses: {},
        cauldronUses: 0,
        potionBindings: {},
        workspaceItems: [],
        branchItems: { 0: [], 1: [] },
        definitions: {},
        nextItemSeq: 1
    },

    /**
     * Backward-compatibility bridge: if Dungeon 1 populated DATA.LEVELS directly
     * without calling DATA.registerDungeon, wrap it into DATA.DUNGEONS[1].
     */
    ensureDefaultDungeon() {
        if (!DATA.DUNGEONS[1] && Array.isArray(DATA.LEVELS) && DATA.LEVELS.length > 0) {
            DATA.DUNGEONS[1] = {
                id: 1,
                title: 'Dungeon 1: Propositional Logic',
                shortTitle: 'Ch. 1: Propositional',
                cssClass: 'dungeon-1',
                levels: DATA.LEVELS
            };
            Object.values(DATA.POTIONS).forEach(p => {
                if (p && p.dungeon === undefined) p.dungeon = 1;
            });
        }
    },

    getDungeon(dungeonId = this.state.currentDungeon) {
        this.ensureDefaultDungeon();
        return DATA.DUNGEONS[dungeonId] || null;
    },

    getDungeonProgress(dungeonId = this.state.currentDungeon) {
        const s = this.state;
        if (!s.dungeonProgress[dungeonId]) {
            const d = this.getDungeon(dungeonId);
            s.dungeonProgress[dungeonId] = {
                currentLevelId: d?.levels?.[0]?.id || null,
                maxUnlockedIndex: 0,
                completedLevels: new Set()
            };
        }
        return s.dungeonProgress[dungeonId];
    },

    markLevelCompleted(levelId = this.state.currentLevelId, dungeonId = this.state.currentDungeon) {
        const prog = this.getDungeonProgress(dungeonId);
        if (levelId) prog.completedLevels.add(levelId);
        const idx = this.getLevelIndex(levelId);
        if (idx >= 0) {
            prog.maxUnlockedIndex = Math.max(prog.maxUnlockedIndex, idx + 1);
            this.state.maxUnlockedIndex = Math.max(this.state.maxUnlockedIndex, idx + 1);
        }
    },

    activateDungeon(dungeonId) {
        this.ensureDefaultDungeon();
        const target = DATA.DUNGEONS[dungeonId];
        if (!target) return null;

        const s = this.state;
        // Persist outgoing dungeon state
        if (s.currentDungeon && DATA.DUNGEONS[s.currentDungeon]) {
            const prevProg = this.getDungeonProgress(s.currentDungeon);
            prevProg.currentLevelId = s.currentLevelId;
            prevProg.maxUnlockedIndex = s.maxUnlockedIndex;
        }

        s.currentDungeon = dungeonId;
        s.activePotionFolder = dungeonId;
        DATA.LEVELS = target.levels;

        const nextProg = this.getDungeonProgress(dungeonId);
        s.maxUnlockedIndex = s.debugUnlockAll
            ? Math.max(0, target.levels.length - 1)
            : nextProg.maxUnlockedIndex;

        return {
            dungeon: target,
            levelId: nextProg.currentLevelId || target.levels[0]?.id || null,
            completedLevels: nextProg.completedLevels
        };
    },

    getLevelIndex(levelId) {
        return DATA.LEVELS.findIndex(l => l.id === levelId);
    },

    getLevel(levelId = this.state.currentLevelId) {
        return DATA.LEVELS.find(l => l.id === levelId) || null;
    },

    getNextLevel(levelId = this.state.currentLevelId) {
        const idx = this.getLevelIndex(levelId);
        return idx >= 0 && idx + 1 < DATA.LEVELS.length ? DATA.LEVELS[idx + 1] : null;
    },

    resetLevelState(levelId) {
        this.ensureDefaultDungeon();
        const s = this.state;
        s.currentLevelId = levelId;
        const prog = this.getDungeonProgress(s.currentDungeon);
        prog.currentLevelId = levelId;

        s.activeDeployedPotion = null;
        s.armedSpell = null;
        s.reformulateTarget = null;
        s.levelTargetPotionDef = null;
        s.isLevelTargetReformulated = false;
        s.isLevelTargetClarified = false;
        s.selectedClarifyDef = null;
        s.potionBindings = {};
        s.proofStack = [];
        s.craftUses = 0;
        s.spellUses = {};
        s.cauldronUses = 0;
        s.workspaceItems = [];
        s.branchItems = { 0: [], 1: [] };
        s.definitions = {};
        s.lexiconItems = [];
        s.nextItemSeq = 1;

        // Ensure all previously acquired potions are active by default on new levels
        s.unlockedPotions.forEach(id => s.activePotions.add(id));
        const level = this.getLevel(levelId);
        s.currentGoal = this.canonicalize(level.goal);
        s.currentGoalAst = this.parseExpr(s.currentGoal);
        s.levelTargetPotionDef = this.createLevelPotion(levelId);
        if (level && level.opaqueRoom) {
            this.applyOpaqueRoomState(level);
        }

        (level.assumptions || []).forEach((item, idx) => {
            this.pushInitialAssumption(item, idx);
        });
    },

    pushInitialAssumption(item, idx) {
        const s = this.state;
        const x = 14 + (idx % 3) * 110;
        const y = 14 + Math.floor(idx / 3) * 56;
        const expr = this.assumptionSpecToAst(item);
        s.workspaceItems.push({
            id: (item && typeof item === 'object' && item.id) ? item.id : `init-${s.nextItemSeq++}`,
            expr,
            kind: this.exprDisplayKind(expr),
            inert: Boolean(item && typeof item === 'object' && item.inert),
            generic: Boolean(item && typeof item === 'object' && item.generic),
            x,
            y
        });
    },

    applyOpaqueRoomState(level = this.getLevel()) {
        const s = this.state;
        if (!level || !level.opaqueRoom) return false;
        s.currentGoal = 'False';
        s.currentGoalAst = { kind: 'const', val: 'False' };
        return true;
    },

    assumptionSpecToAst(spec) {
        if (typeof spec === 'string') return this.parseExpr(spec);
        if (spec && typeof spec === 'object') {
            return this.parseExpr(spec.expr ?? spec);
        }
        return this.parseExpr(String(spec));
    },

    // --- Canonical Expression AST ---

    EXPR_PRECEDENCE: {
        biimplication: 1,
        implication: 2,
        disjunction: 3,
        conjunction: 4,
        negation: 5,
        atom: 6,
        const: 6
    },

    parseExpr(input) {
        if (!input) return { kind: 'const', val: 'True' };
        if (typeof input === 'object' && input.kind) {
            const meta = input.clarifiedFrom
                ? {
                    clarifiedFrom: this.parseExpr(input.clarifiedFrom),
                    clarifiedView: input.clarifiedView === 'original' ? 'original' : 'clarified'
                }
                : {};
            if (input.kind === 'const') return { kind: 'const', val: input.val, ...meta };
            if (input.kind === 'atom') return { kind: 'atom', name: input.name || input.v, ...meta };
            if (input.kind === 'negation') {
                return { kind: 'negation', operand: this.parseExpr(input.operand), ...meta };
            }
            const l = input.left || input.l;
            const r = input.right || input.r;
            return { kind: input.kind, left: this.parseExpr(l), right: this.parseExpr(r), ...meta };
        }

        const s = this.stripOuterParens(String(input));
        if (s === 'True' || s === 'False') {
            return { kind: 'const', val: s };
        }

        const biIdx = this.findTopLevelOp(s, ['⇔', '<->', '<=>'], false);
        if (biIdx) {
            return {
                kind: 'biimplication',
                left: this.parseExpr(s.slice(0, biIdx.index)),
                right: this.parseExpr(s.slice(biIdx.index + biIdx.len))
            };
        }

        const impIdx = this.findTopLevelOp(s, ['→', '->'], false);
        if (impIdx) {
            return {
                kind: 'implication',
                left: this.parseExpr(s.slice(0, impIdx.index)),
                right: this.parseExpr(s.slice(impIdx.index + impIdx.len))
            };
        }

        const disjIdx = this.findTopLevelOp(s, ['∨', '\\/'], true);
        if (disjIdx) {
            return {
                kind: 'disjunction',
                left: this.parseExpr(s.slice(0, disjIdx.index)),
                right: this.parseExpr(s.slice(disjIdx.index + disjIdx.len))
            };
        }

        const conjIdx = this.findTopLevelOp(s, ['∧', '/\\'], true);
        if (conjIdx) {
            return {
                kind: 'conjunction',
                left: this.parseExpr(s.slice(0, conjIdx.index)),
                right: this.parseExpr(s.slice(conjIdx.index + conjIdx.len))
            };
        }

        const negMatch = s.match(/^(?:¬\s*|not\s+)(.+)$/i);
        if (negMatch) {
            return {
                kind: 'negation',
                operand: this.parseExpr(negMatch[1])
            };
        }

        return { kind: 'atom', name: s };
    },

    findTopLevelOp(str, tokens, last = false) {
        let depth = 0;
        let found = null;
        for (let i = 0; i < str.length; i++) {
            const ch = str[i];
            if (ch === '(') depth++;
            else if (ch === ')') depth--;
            else if (depth === 0) {
                for (const tok of tokens) {
                    if (str.slice(i, i + tok.length) === tok) {
                        const hit = { index: i, len: tok.length, tok };
                        if (!last) return hit;
                        found = hit;
                        i += tok.length - 1;
                        break;
                    }
                }
            }
        }
        return found;
    },

    formatExpr(input, parentPrec = 0) {
        const ast = this.parseExpr(input);
        const prec = this.EXPR_PRECEDENCE[ast.kind] || 6;
        let text = '';

        if (ast.kind === 'const') {
            text = ast.val;
        } else if (ast.kind === 'atom') {
            text = ast.name;
        } else if (ast.kind === 'negation') {
            const inner = this.formatExpr(ast.operand, prec);
            text = `¬${inner}`;
        } else {
            const opSymbol = ast.kind === 'biimplication'
                ? '⇔'
                : ast.kind === 'implication'
                ? '→'
                : ast.kind === 'disjunction'
                ? '∨'
                : '∧';
            const leftNeedsStrictHigherPrec = ast.kind === 'implication' || ast.kind === 'biimplication';
            const leftStr = this.formatExpr(ast.left, leftNeedsStrictHigherPrec ? prec + 1 : prec);
            const rightStr = this.formatExpr(ast.right, ast.kind === 'implication' ? prec : prec + 1);
            text = `${leftStr} ${opSymbol} ${rightStr}`;
        }

        if (prec < parentPrec) {
            return `(${text})`;
        }
        return text;
    },

    canonicalize(input) {
        return this.formatExpr(this.parseExpr(input));
    },

    collectExprAtoms(input, outSet = new Set()) {
        if (!input) return outSet;
        const ast = this.parseExpr(input);
        if (!ast) return outSet;
        if (ast.kind === 'atom' && ast.name && ast.name !== 'True' && ast.name !== 'False') {
            outSet.add(ast.name);
        } else if (ast.kind === 'negation') {
            this.collectExprAtoms(ast.operand, outSet);
        } else if (ast.kind === 'implication' || ast.kind === 'conjunction' || ast.kind === 'disjunction' || ast.kind === 'biimplication') {
            this.collectExprAtoms(ast.left, outSet);
            this.collectExprAtoms(ast.right, outSet);
        }
        return outSet;
    },

    getLevelNames(levelId = this.state.currentLevelId) {
        const level = this.getLevel(levelId);
        const atomSet = new Set();
        if (level) {
            (level.assumptions || []).forEach(a => this.collectExprAtoms(this.assumptionSpecToAst(a), atomSet));
            if (level.goal) this.collectExprAtoms(level.goal, atomSet);
        }
        if (levelId === this.state.currentLevelId) {
            if (this.state.currentGoal) {
                this.collectExprAtoms(this.parseExpr(this.state.currentGoal), atomSet);
            }
            if (this.state.currentGoalAst) {
                this.collectExprAtoms(this.state.currentGoalAst, atomSet);
            }
            (this.state.workspaceItems || []).forEach(item => {
                this.collectExprAtoms(this.parseExpr(item.expr), atomSet);
            });
            Object.values(this.state.branchItems || {}).forEach(list => {
                (list || []).forEach(item => {
                    this.collectExprAtoms(this.parseExpr(item.expr), atomSet);
                });
            });
            (this.state.proofStack || []).forEach(frame => {
                if (frame.goal) this.collectExprAtoms(this.parseExpr(frame.goal), atomSet);
                if (frame.goalAst) this.collectExprAtoms(this.parseExpr(frame.goalAst), atomSet);
                (frame.goalAsts || []).forEach(gAst => {
                    if (gAst) this.collectExprAtoms(this.parseExpr(gAst), atomSet);
                });
                (frame.outerItems || []).forEach(item => {
                    this.collectExprAtoms(this.parseExpr(item.expr), atomSet);
                });
            });
        }
        const defs = (levelId === this.state.currentLevelId && this.state.definitions) ? this.state.definitions : {};
        Object.keys(defs).forEach(name => atomSet.add(name));
        const sortedAtoms = Array.from(atomSet).sort((a, b) => a.localeCompare(b));
        const customLex = (levelId === this.state.currentLevelId && Array.isArray(this.state.lexiconItems))
            ? this.state.lexiconItems
            : [];
        return [...sortedAtoms, ...customLex, 'True', 'False'];
    },

    getLexiconData(levelId = this.state.currentLevelId) {
        if (typeof Model2 !== 'undefined' && typeof Model2.isActive === 'function' && Model2.isActive()) {
            if (typeof Model2.getLexiconData === 'function') {
                return Model2.getLexiconData();
            }
        }

        const defs = (levelId === this.state.currentLevelId && this.state.definitions) ? this.state.definitions : {};
        const customLex = (levelId === this.state.currentLevelId && Array.isArray(this.state.lexiconItems))
            ? this.state.lexiconItems
            : [];
        const excluded = new Set(['True', 'False', ...Object.keys(defs), ...customLex]);

        const locals = this.getLevelNames(levelId)
            .filter(name => !excluded.has(name))
            .map(expr => ({ expr }));

        return {
            definitions: this.getLevelDefinitions(levelId),
            locals,
            primitives: ['True', 'False'].map(expr => ({ expr })),
            etched: customLex.map(expr => ({ expr }))
        };
    },

    removeLexiconProposition(expr) {
        if (!Array.isArray(this.state.lexiconItems)) return false;
        const idx = this.state.lexiconItems.findIndex(item => this.exprEquals(item, expr));
        if (idx === -1) return false;
        this.state.lexiconItems.splice(idx, 1);
        return true;
    },

    getLevelDefinitions(levelId = this.state.currentLevelId) {
        const d1Levels = DATA.DUNGEONS[1]?.levels || DATA.LEVELS;
        const isLaterDungeon = this.state.currentDungeon > 1;
        const idx = this.getLevelIndex(levelId);
        const notFalseIdx = d1Levels.findIndex(l => l.id === 'not_false');
        const iffIdx = d1Levels.findIndex(l => l.id === 'disj_comm_iff');
        const list = [];

        if (this.state.debugUnlockAll || isLaterDungeon || (notFalseIdx >= 0 && idx >= notFalseIdx)) {
            list.push({
                id: 'builtin:not',
                lhsLabel: '¬?P',
                label: '¬?P := ?P → False',
                lhsPattern: { kind: 'negation', operand: '?P' },
                rhsPattern: { kind: 'implication', l: '?P', r: { kind: 'const', val: 'False' } },
                isBuiltin: true
            });
        }
        if (this.state.debugUnlockAll || isLaterDungeon || (iffIdx >= 0 && idx >= iffIdx)) {
            list.push({
                id: 'builtin:iff',
                lhsLabel: '?A ⇔ ?B',
                label: '?A ⇔ ?B := (?A → ?B) ∧ (?B → ?A)',
                lhsPattern: { kind: 'biimplication', l: '?A', r: '?B' },
                rhsPattern: {
                    kind: 'conjunction',
                    l: { kind: 'implication', l: '?A', r: '?B' },
                    r: { kind: 'implication', l: '?B', r: '?A' }
                },
                isBuiltin: true
            });
        }

        const defs = (levelId === this.state.currentLevelId && this.state.definitions) ? this.state.definitions : {};
        Object.entries(defs).forEach(([name, rhsStr]) => {
            list.push({
                id: `custom:${name}`,
                name,
                lhsLabel: name,
                label: `${name} := ${rhsStr}`,
                lhsPattern: { kind: 'atom', v: name, literal: true },
                rhsPattern: this.exprToPattern(rhsStr),
                rhsExpr: rhsStr,
                isBuiltin: false
            });
        });
        return list;
    },

    getNextAvailableDefinitionName() {
        const used = new Set(this.getLevelNames());
        const preferred = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', 'I', 'J', 'K', 'L', 'M', 'N', 'O'];
        for (const ch of preferred) {
            if (!used.has(ch)) return ch;
        }
        let idx = 1;
        while (used.has(`D${idx}`)) idx++;
        return `D${idx}`;
    },

    validateDefinitionName(rawName) {
        const name = String(rawName || '').trim();
        if (!name) return { ok: false, error: 'Enter a name for the definition.' };
        if (!/^[A-Z][A-Za-z0-9_]*$/.test(name)) {
            return { ok: false, error: 'Name must start with an uppercase letter (A–Z).' };
        }
        if (name === 'True' || name === 'False') {
            return { ok: false, error: `'${name}' is a reserved logical constant.` };
        }
        if (this.getLevelNames().includes(name)) {
            return { ok: false, error: `'${name}' is already defined in this room.` };
        }
        return { ok: true, name };
    },

    validateFormulaTokens(tokens) {
        if (!Array.isArray(tokens) || tokens.length === 0) {
            return { ok: false, error: 'Build a proposition on the right-hand side.' };
        }
        const binaryOps = new Set(['∧', '∨', '→', '⇔']);
        let expectOperand = true;
        let parenDepth = 0;

        for (let i = 0; i < tokens.length; i++) {
            const tok = tokens[i];
            if (expectOperand) {
                if (tok === '(') {
                    parenDepth++;
                } else if (tok === '¬') {
                    // still expecting operand
                } else if (!binaryOps.has(tok) && tok !== ')') {
                    expectOperand = false;
                } else {
                    return { ok: false, error: `Unexpected '${tok}' where a proposition was expected.` };
                }
            } else {
                if (tok === ')') {
                    parenDepth--;
                    if (parenDepth < 0) return { ok: false, error: 'Unmatched closing parenthesis.' };
                } else if (binaryOps.has(tok)) {
                    expectOperand = true;
                } else {
                    return { ok: false, error: `Expected a logical connective (∧, ∨, →, ⇔) before '${tok}'.` };
                }
            }
        }
        if (expectOperand) return { ok: false, error: 'Formula ends with an incomplete operator.' };
        if (parenDepth !== 0) return { ok: false, error: 'Unclosed parenthesis in formula.' };

        const rawStr = tokens.join(' ');
        const ast = this.parseExpr(rawStr);
        return { ok: true, ast, formatted: this.formatExpr(ast) };
    },

    addDefinition(rawName, rhsInput) {
        const nameCheck = this.validateDefinitionName(rawName);
        if (!nameCheck.ok) return nameCheck;
        const ast = Array.isArray(rhsInput)
            ? (() => {
                const v = this.validateFormulaTokens(rhsInput);
                return v.ok ? v.ast : null;
            })()
            : this.parseExpr(rhsInput);
        if (!ast) return { ok: false, error: 'Invalid formula.' };
        const rhsStr = this.formatExpr(ast);
        this.state.definitions[nameCheck.name] = rhsStr;
        return { ok: true, name: nameCheck.name, rhs: rhsStr };
    },

    addLexiconProposition(rhsInput) {
        const ast = Array.isArray(rhsInput)
            ? (() => {
                const v = this.validateFormulaTokens(rhsInput);
                return v.ok ? v.ast : null;
            })()
            : this.parseExpr(rhsInput);
        if (!ast) return { ok: false, error: 'Invalid formula.' };
        const formatted = this.formatExpr(ast);
        if (this.getLevelNames().some(existing => this.exprEquals(existing, formatted))) {
            return { ok: false, error: `'${formatted}' is already in the Lexicon.` };
        }
        this.state.lexiconItems = this.state.lexiconItems || [];
        this.state.lexiconItems.push(formatted);
        return { ok: true, expr: formatted };
    },

    autoUnfoldCustomDefinitionsAst(input) {
        const ast = this.cloneAst(this.parseExpr(input));
        const defs = this.state.definitions || {};
        if (ast.kind === 'const') return { ast, changed: false };
        if (ast.kind === 'atom') {
            if (Object.prototype.hasOwnProperty.call(defs, ast.name)) {
                const expanded = this.cloneAst(this.parseExpr(defs[ast.name]));
                expanded.clarifiedFrom = this.cloneAst(ast);
                expanded.clarifiedView = 'clarified';
                return { ast: expanded, changed: true };
            }
            return { ast, changed: false };
        }
        if (ast.kind === 'negation') {
            const sub = this.autoUnfoldCustomDefinitionsAst(ast.operand);
            return { ast: { ...ast, operand: sub.ast }, changed: sub.changed };
        }
        const lSub = this.autoUnfoldCustomDefinitionsAst(ast.left);
        const rSub = this.autoUnfoldCustomDefinitionsAst(ast.right);
        return { ast: { ...ast, left: lSub.ast, right: rSub.ast }, changed: lSub.changed || rSub.changed };
    },

    unfoldDefinedAtomsAst(input) {
        const ast = this.parseExpr(input);
        const defs = this.state.definitions || {};
        if (ast.kind === 'const') return { ast, changed: false };
        if (ast.kind === 'atom') {
            if (Object.prototype.hasOwnProperty.call(defs, ast.name)) {
                return { ast: this.parseExpr(defs[ast.name]), changed: true };
            }
            return { ast, changed: false };
        }
        if (ast.kind === 'negation') {
            const sub = this.unfoldDefinedAtomsAst(ast.operand);
            return { ast: { kind: 'negation', operand: sub.ast }, changed: sub.changed };
        }
        const lSub = this.unfoldDefinedAtomsAst(ast.left);
        const rSub = this.unfoldDefinedAtomsAst(ast.right);
        return {
            ast: { kind: ast.kind, left: lSub.ast, right: rSub.ast },
            changed: lSub.changed || rSub.changed
        };
    },

    exprEquals(a, b) {
        if (!a || !b) return false;
        const astA = this.parseExpr(a);
        const astB = this.parseExpr(b);
        if (astA.kind !== astB.kind) return false;
        if (astA.kind === 'const') return astA.val === astB.val;
        if (astA.kind === 'atom') return astA.name === astB.name;
        if (astA.kind === 'negation') return this.exprEquals(astA.operand, astB.operand);
        return this.exprEquals(astA.left, astB.left) && this.exprEquals(astA.right, astB.right);
    },

    exprDisplayKind(input) {
        const ast = this.parseExpr(input);
        if (ast.kind === 'implication' || ast.kind === 'conjunction' || ast.kind === 'disjunction') {
            return ast.kind;
        }
        return 'atom';
    },

    cloneAst(ast) {
        if (!ast || typeof ast !== 'object') return this.parseExpr(ast);
        const meta = ast.clarifiedFrom
            ? {
                clarifiedFrom: this.cloneAst(ast.clarifiedFrom),
                clarifiedView: ast.clarifiedView === 'original' ? 'original' : 'clarified'
            }
            : {};
        if (ast.kind === 'const') return { kind: 'const', val: ast.val, ...meta };
        if (ast.kind === 'atom') return { kind: 'atom', name: ast.name, ...meta };
        if (ast.kind === 'negation') {
            return { kind: 'negation', operand: this.cloneAst(ast.operand), ...meta };
        }
        if (ast.kind === 'implication' || ast.kind === 'conjunction' || ast.kind === 'disjunction' || ast.kind === 'biimplication') {
            return {
                kind: ast.kind,
                left: this.cloneAst(ast.left),
                right: this.cloneAst(ast.right),
                ...meta
            };
        }
        return { ...ast, ...meta };
    },

    cloneItems(items) {
        return (items || []).map(it => ({
            ...it,
            expr: this.cloneAst(it.expr)
        }));
    },

    snapshotActiveItems(branchIdx = null) {
        return this.cloneItems(this.getActiveItems(branchIdx));
    },

    restoreActiveItems(snapshot, branchIdx = null) {
        const cloned = this.cloneItems(snapshot);
        const topFrame = this.state.proofStack[this.state.proofStack.length - 1];
        if (topFrame && topFrame.kind === 'disjunction-elim') {
            const idx = branchIdx !== null && branchIdx !== undefined ? branchIdx : (Controller?.activeBranchIdx ?? 0);
            this.state.branchItems[idx] = cloned;
        } else {
            this.state.workspaceItems = cloned;
        }
        return cloned;
    },

    // --- State-Backed Workspace Queries & Mutations ---

    getActiveItems(branchIdx = null) {
        const topFrame = this.state.proofStack[this.state.proofStack.length - 1];
        if (topFrame && topFrame.kind === 'disjunction-elim') {
            const idx = branchIdx !== null && branchIdx !== undefined ? branchIdx : (Controller?.activeBranchIdx ?? 0);
            return this.state.branchItems[idx] || [];
        }
        return this.state.workspaceItems;
    },

    hasAnyItem() {
        return this.getActiveItems().length > 0;
    },

    getAllActiveItemLists() {
        const topFrame = this.state.proofStack[this.state.proofStack.length - 1];
        if (topFrame && topFrame.kind === 'disjunction-elim') {
            return [this.state.branchItems[0] || [], this.state.branchItems[1] || []];
        }
        return [this.state.workspaceItems];
    },

    findItemById(id, branchIdx = null) {
        if (branchIdx !== null && branchIdx !== undefined) {
            return (this.state.branchItems[branchIdx] || []).find(it => it.id === id) || null;
        }
        for (const list of this.getAllActiveItemLists()) {
            const hit = list.find(it => it.id === id);
            if (hit) return hit;
        }
        return null;
    },

    addWorkspaceItem(exprInput, opts = {}) {
        const list = this.getActiveItems(opts.branchIdx);
        const expr = this.cloneAst(this.parseExpr(exprInput));
        if (!opts.allowDuplicate && list.some(it => this.exprEquals(it.expr, expr))) return null;

        const item = {
            id: opts.id || `item-${this.state.nextItemSeq++}`,
            expr,
            kind: this.exprDisplayKind(expr),
            inert: Boolean(opts.inert),
            generic: Boolean(opts.generic),
            x: opts.x ?? 14,
            y: opts.y ?? 14
        };
        list.push(item);
        return item;
    },

    removeWorkspaceItem(id, branchIdx = null) {
        const lists = branchIdx !== null && branchIdx !== undefined
            ? [this.state.branchItems[branchIdx] || []]
            : this.getAllActiveItemLists();
        for (const list of lists) {
            const idx = list.findIndex(it => it.id === id);
            if (idx !== -1) {
                return list.splice(idx, 1)[0];
            }
        }
        return null;
    },

    hasExpression(targetExpr, branchIdx = null) {
        const targetAst = this.parseExpr(targetExpr);
        return this.getActiveItems(branchIdx).some(it => this.exprEquals(it.expr, targetAst));
    },

    hasAtom(val) {
        const targetAst = this.parseExpr(val);
        return this.getAllActiveItemLists().some(list =>
            list.some(it => this.exprEquals(it.expr, targetAst))
        );
    },

    hasConjunction() {
        return this.getAllActiveItemLists().some(list =>
            list.some(it => it.expr.kind === 'conjunction')
        );
    },

    hasDisjunction() {
        const topFrame = this.state.proofStack[this.state.proofStack.length - 1];
        if (topFrame && topFrame.kind === 'disjunction-elim') return false;
        return this.getAllActiveItemLists().some(list =>
            list.some(it => it.expr.kind === 'disjunction')
        );
    },

    hasClarifiableItem() {
        return this.getAllActiveItemLists().some(list =>
            list.some(it => Boolean(this.clarifyExpr(it.expr)))
        );
    },

    getSpellMaxUses(spellId) {
        const level = this.getLevel();
        if (!level) return null;
        if (level.spellLimits && Object.prototype.hasOwnProperty.call(level.spellLimits, spellId)) {
            return level.spellLimits[spellId];
        }
        if (Array.isArray(level.disabledSpells) && level.disabledSpells.includes(spellId)) {
            return 0;
        }
        if (spellId === 'incept' && level.maxCrafts !== undefined) {
            return level.maxCrafts;
        }
        return null;
    },

    getRemainingSpellUses(spellId) {
        const maxUses = this.getSpellMaxUses(spellId);
        if (maxUses === null) return Infinity;
        const used = (this.state.spellUses && this.state.spellUses[spellId]) || 0;
        return Math.max(0, maxUses - used);
    },

    recordSpellUse(spellId) {
        if (!this.state.spellUses) this.state.spellUses = {};
        this.state.spellUses[spellId] = (this.state.spellUses[spellId] || 0) + 1;
        if (spellId === 'incept') {
            this.state.craftUses = this.state.spellUses.incept;
        }
    },

    refundSpellUse(spellId) {
        if (!spellId || !this.state.spellUses) return;
        const current = this.state.spellUses[spellId] || 0;
        this.state.spellUses[spellId] = Math.max(0, current - 1);
        if (spellId === 'incept') {
            this.state.craftUses = this.state.spellUses.incept;
        }
    },

    canCraftMore() {
        return this.getRemainingSpellUses('incept') > 0;
    },

    canCraftExpr(expr) {
        if (!this.canCraftMore()) return false;
        return Boolean(
            this.stripOuterParens(expr) === 'True' ||
            this.splitImplicationGoal(expr) ||
            this.splitConjunctionGoal(expr) ||
            this.splitDisjunctionGoal(expr)
        );
    },

    stripOuterParens(expr) {
        let s = String(expr).trim();
        while (s.startsWith('(') && s.endsWith(')')) {
            let depth = 0;
            let wrapsWhole = true;
            for (let i = 0; i < s.length; i++) {
                if (s[i] === '(') depth++;
                else if (s[i] === ')') depth--;
                if (depth === 0 && i < s.length - 1) {
                    wrapsWhole = false;
                    break;
                }
            }
            if (wrapsWhole) s = s.slice(1, -1).trim();
            else break;
        }
        return s;
    },

    splitConjunctionGoal(goalStr) {
        const ast = this.parseExpr(goalStr);
        if (ast.kind !== 'conjunction') return null;
        return {
            left: this.formatExpr(ast.left),
            right: this.formatExpr(ast.right),
            leftAst: ast.left,
            rightAst: ast.right
        };
    },

    splitBiImplicationGoal(goalStr) {
        const ast = this.parseExpr(goalStr);
        if (ast.kind !== 'biimplication') return null;
        return {
            left: this.formatExpr(ast.left),
            right: this.formatExpr(ast.right),
            leftAst: ast.left,
            rightAst: ast.right
        };
    },

    splitImplicationGoal(goalStr) {
        const ast = this.parseExpr(goalStr);
        if (ast.kind !== 'implication') return null;
        return {
            antecedent: this.formatExpr(ast.left),
            consequent: this.formatExpr(ast.right),
            leftAst: ast.left,
            rightAst: ast.right
        };
    },

    splitDisjunctionGoal(goalStr) {
        const ast = this.parseExpr(goalStr);
        if (ast.kind !== 'disjunction') return null;
        return {
            left: this.formatExpr(ast.left),
            right: this.formatExpr(ast.right),
            leftAst: ast.left,
            rightAst: ast.right
        };
    },

    isSpellDisabled(spellId) {
        const maxUses = this.getSpellMaxUses(spellId);
        if (maxUses === 0) return true;
        return this.getRemainingSpellUses(spellId) <= 0;
    },

    parseNegation(expr) {
        const ast = this.parseExpr(expr);
        if (ast.kind !== 'negation') return null;
        return { operand: this.formatExpr(ast.operand), operandAst: ast.operand };
    }
};