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
        nextItemSeq: 1,
        substituteState: null,
        grimoireSubstituteUnlocked: true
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

        s.substituteState = null;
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

    // --- AST Extension Registry ---
    astHandlers: {},
    customStringParsers: [],
    customCraftCheckers: [],
    lexiconProviders: [],

    registerLexiconProvider(providerFn) {
        this.lexiconProviders.push(providerFn);
    },

    registerAstHandler(kind, handler) {
        this.astHandlers[kind] = { ...(this.astHandlers[kind] || {}), ...handler };
        if (handler.precedence !== undefined) {
            this.EXPR_PRECEDENCE[kind] = handler.precedence;
        }
    },

    registerStringParser(parserFn) {
        this.customStringParsers.push(parserFn);
    },

    registerCraftChecker(checkerFn) {
        this.customCraftCheckers.push(checkerFn);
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
            const customObj = this.astHandlers[input.kind]?.parseObject;
            if (customObj) return { ...customObj(input), ...meta };

            if (input.kind === 'const') return { kind: 'const', val: input.val, ...meta };
            if (input.kind === 'atom') return { kind: 'atom', name: input.name || input.v, ...meta };
            if (input.kind === 'negation') {
                return { kind: 'negation', operand: this.parseExpr(input.operand), ...meta };
            }
            const l = input.left || input.l;
            const r = input.right || input.r;
            return { kind: input.kind, left: this.parseExpr(l), right: this.parseExpr(r), ...meta };
        }

        const rawStr = String(input);
        for (const parser of this.customStringParsers) {
            const parsed = parser(rawStr);
            if (parsed) return parsed;
        }

        const s = this.stripOuterParens(rawStr);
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
        if (!ast) return '';
        const customFormat = this.astHandlers[ast.kind]?.format;
        if (customFormat) return customFormat(ast, parentPrec);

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

        let result = {
            definitions: this.getLevelDefinitions(levelId),
            locals,
            primitives: ['True', 'False'].map(expr => ({ expr })),
            etched: customLex.map(expr => ({ expr }))
        };
        for (const provider of this.lexiconProviders) {
            result = provider(result, levelId) || result;
        }
        return result;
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

        const customEquals = this.astHandlers[astA.kind]?.equals;
        if (customEquals) return customEquals(astA, astB);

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
        const customClone = this.astHandlers[ast.kind]?.clone;
        if (customClone) return { ...customClone(ast), ...meta };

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
        if (this.customCraftCheckers.some(fn => fn(expr))) return true;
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
        const topFrame = this.state.proofStack[this.state.proofStack.length - 1];
        if (topFrame && topFrame.kind === 'disjunction-elim') {
            return spellId !== 'focus';
        }
        const maxUses = this.getSpellMaxUses(spellId);
        if (maxUses === 0) return true;
        return this.getRemainingSpellUses(spellId) <= 0;
    },

    parseNegation(expr) {
        const ast = this.parseExpr(expr);
        if (ast.kind !== 'negation') return null;
        return { operand: this.formatExpr(ast.operand), operandAst: ast.operand };
    },

    // --- Unification, Potions, Reformulation & Clarification ---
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
            const existing = this.state.potionBindings[varName];
            if (!existing) continue;
            const isTerm = (v) => v && typeof v === 'object' && (v.kind === 'term_var' || v.kind === 'term_app');
            const same = (isTerm(existing) || isTerm(val)) && typeof Model1_5 !== 'undefined'
                ? Model1_5.termEquals(existing, val)
                : this.exprEquals(existing, val);
            if (!same) {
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

        if (typeof this.matchCustomPattern === 'function' && this.isCustomPatternKind?.(pat.kind)) {
            return this.matchCustomPattern(pat, ast, bindings);
        }

        if (ast.kind !== pat.kind) return null;
        if (!this.matchPatternToExpr(pat.l, ast.left, bindings)) return null;
        if (!this.matchPatternToExpr(pat.r, ast.right, bindings)) return null;
        return bindings;
    },

    exprToPattern(exprInput, boundVars = new Set()) {
        const ast = this.parseExpr(exprInput);
        const customToPattern = this.astHandlers[ast.kind]?.exprToPattern;
        if (customToPattern) return customToPattern(ast, boundVars);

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
                operand: this.exprToPattern(ast.operand, boundVars)
            };
        }
        return {
            kind: ast.kind,
            l: this.exprToPattern(ast.left, boundVars),
            r: this.exprToPattern(ast.right, boundVars)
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
        if (typeof this.cloneCustomPattern === 'function' && this.isCustomPatternKind?.(pat.kind)) {
            return this.cloneCustomPattern(pat);
        }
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
        if (typeof this.getCustomPatternVars === 'function' && this.isCustomPatternKind?.(pat.kind)) {
            return this.getCustomPatternVars(pat);
        }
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
        if (typeof this.customPatternToExpr === 'function' && this.isCustomPatternKind?.(pat.kind)) {
            return this.customPatternToExpr(pat, bindings);
        }
        if (typeof pat === 'string') {
            if (this.isPatternConst(pat)) return this.parseExpr(pat);
            return (bindings && bindings[pat]) ? this.cloneAst(bindings[pat]) : { kind: 'atom', name: pat };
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
        if (val && typeof val === 'object' && (val.kind === 'term_var' || val.kind === 'term_app') && typeof Model1_5 !== 'undefined') {
            return Model1_5.formatTerm(val);
        }
        return val !== undefined && val !== null ? this.formatExpr(val) : val;
    },

    formatDraggedProposition(dataTransfer) {
        const type = dataTransfer.getData('type');
        if (type === 'fo-term') {
            const raw = dataTransfer.getData('text/plain');
            return typeof Model1_5 !== 'undefined' ? Model1_5.formatTerm(raw) : raw.trim();
        }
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
        if (pat && typeof pat === 'object' && typeof this.customPatternToExpr === 'function' && this.isCustomPatternKind?.(pat.kind)) {
            return this.formatExpr(this.customPatternToExpr(pat, bindings));
        }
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
    },

    getSubstituteRule(exprInput) {
        const ast = this.parseExpr(exprInput);
        if (!ast) return null;
        if (ast.kind === 'biimplication') {
            return { lhs: this.cloneAst(ast.left), rhs: this.cloneAst(ast.right), domain: 'prop' };
        }
        return null;
    },
    
    isGrimoireSubstituteEnabled() {
        return Boolean(this.state.grimoireSubstituteUnlocked);
    },

    collectPatternVars(pat, out = new Set()) {
        if (!pat) return out;
        if (typeof pat === 'string') {
            if (!this.isPatternConst(pat)) out.add(pat);
            return out;
        }
        if (pat.kind === 'const') return out;
        if (pat.kind === 'atom') {
            if (!pat.literal && pat.v && !this.isPatternConst(pat.v)) {
                out.add(pat.v);
            }
            return out;
        }
        if (pat.kind === 'negation') {
            return this.collectPatternVars(pat.operand, out);
        }
        if (typeof this.collectCustomPatternVars === 'function' && this.isCustomPatternKind?.(pat.kind)) {
            return this.collectCustomPatternVars(pat, out);
        }
        if (pat.l) this.collectPatternVars(pat.l, out);
        if (pat.r) this.collectPatternVars(pat.r, out);
        return out;
    },

    instantiatePatternToAst(pat, bindings = {}) {
        if (!pat) return null;
        if (typeof pat === 'string') {
            if (this.isPatternConst(pat)) return { kind: 'const', val: pat };
            return bindings[pat] ? this.cloneAst(bindings[pat]) : { kind: 'atom', name: pat };
        }
        if (pat.kind === 'const') {
            return { kind: 'const', val: pat.val };
        }
        if (pat.kind === 'atom') {
            if (pat.literal) return { kind: 'atom', name: pat.v };
            if (this.isPatternConst(pat.v)) return { kind: 'const', val: pat.v };
            return bindings[pat.v] ? this.cloneAst(bindings[pat.v]) : { kind: 'atom', name: pat.v };
        }
        if (pat.kind === 'negation') {
            return {
                kind: 'negation',
                operand: this.instantiatePatternToAst(pat.operand, bindings)
            };
        }
        if (typeof this.customPatternToExpr === 'function' && this.isCustomPatternKind?.(pat.kind)) {
            return this.cloneAst(this.customPatternToExpr(pat, bindings));
        }
        return {
            kind: pat.kind,
            left: this.instantiatePatternToAst(pat.l, bindings),
            right: this.instantiatePatternToAst(pat.r, bindings)
        };
    },

    getIdentityPotionRule(potionId) {
        const def = DATA.POTIONS?.[potionId];
        if (!def) return null;
        if ((def.premises || []).length > 0) return null;
        const conc = def.conclusion;
        if (!conc || conc.kind !== 'biimplication') return null;

        const lhsVars = this.collectPatternVars(conc.l);
        const rhsVars = this.collectPatternVars(conc.r);
        const canForward = [...rhsVars].every(v => lhsVars.has(v));
        const canBackward = [...lhsVars].every(v => rhsVars.has(v));
        if (!canForward && !canBackward) return null;

        return {
            potionId,
            lhs: conc.l,
            rhs: conc.r,
            domain: 'prop',
            isPattern: true,
            canForward,
            canBackward
        };
    },

    getCurrentSubstituteBoardExprs() {
        const exprs = [];
        const topFrame = this.state.proofStack?.[this.state.proofStack.length - 1];
        if (topFrame && topFrame.kind === 'disjunction-elim') {
            [0, 1].forEach(bIdx => {
                (this.getActiveItems(bIdx) || []).forEach(item => {
                    if (item?.expr) exprs.push(item.expr);
                });
            });
        } else {
            (this.getActiveItems() || []).forEach(item => {
                if (item?.expr) exprs.push(item.expr);
            });
        }

        if (topFrame && (topFrame.kind === 'conjunction' || topFrame.kind === 'disjunction') && Array.isArray(topFrame.goals)) {
            topFrame.goals.forEach(g => {
                if (g && !topFrame.solvedGoals?.has(g)) exprs.push(g);
            });
        } else if (topFrame?.goalAst) {
            exprs.push(topFrame.goalAst);
        } else if (this.state.currentGoalAst) {
            exprs.push(this.state.currentGoalAst);
        } else if (this.state.currentGoal) {
            exprs.push(this.state.currentGoal);
        }
        return exprs;
    },

    getMatchingIdentityPotions() {
        if (!this.isGrimoireSubstituteEnabled()) return [];
        const inertPotions = this.getLevel()?.inertPotions || [];
        const boardExprs = this.getCurrentSubstituteBoardExprs();
        const matches = [];

        this.state.activePotions.forEach(potionId => {
            if (inertPotions.includes(potionId)) return;
            const rule = this.getIdentityPotionRule(potionId);
            if (!rule) return;

            const fwdDir = { from: rule.lhs, to: rule.rhs, domain: 'prop', isPattern: true };
            const bwdDir = { from: rule.rhs, to: rule.lhs, domain: 'prop', isPattern: true };
            const hasForwardMatch = rule.canForward && boardExprs.some(e => this.collectRewriteOccurrences(e, fwdDir).length > 0);
            const hasBackwardMatch = rule.canBackward && boardExprs.some(e => this.collectRewriteOccurrences(e, bwdDir).length > 0);

            if (hasForwardMatch || hasBackwardMatch) {
                matches.push({
                    potionId,
                    rule,
                    hasForwardMatch,
                    hasBackwardMatch,
                    defaultReversed: !hasForwardMatch && hasBackwardMatch
                });
            }
        });
        return matches;
    },

    getActiveSubstituteDirection(subState = this.state.substituteState) {
        if (!subState) return null;
        return {
            from: subState.reversed ? subState.rhs : subState.lhs,
            to: subState.reversed ? subState.lhs : subState.rhs,
            domain: subState.domain,
            isPattern: Boolean(subState.isPattern)
        };
    },

    matchRewriteAtNode(node, dir) {
        if (!node || !dir || dir.domain !== 'prop') return null;
        if (dir.isPattern) {
            const bindings = this.matchPatternToExpr(dir.from, node, {});
            if (!bindings) return null;
            return this.instantiatePatternToAst(dir.to, bindings);
        }
        if (this.exprEquals(node, dir.from)) {
            return this.cloneAst(dir.to);
        }
        return null;
    },

    matchesRewriteTarget(node, dir) {
        return Boolean(this.matchRewriteAtNode(node, dir));
    },
    
    // Pre-order traversal collecting outermost matches as { index, node }
    collectRewriteOccurrences(exprInput, dir, counter = { next: 0 }, out = []) {
        const ast = this.parseExpr(exprInput);
        if (!ast || !dir) return out;
    
        if (dir.domain === 'prop' && this.matchesRewriteTarget(ast, dir)) {
            out.push({ index: counter.next++, node: this.cloneAst(ast) });
            return out;
        }
    
        if (ast.kind === 'negation') {
            this.collectRewriteOccurrences(ast.operand, dir, counter, out);
        } else if (
            ast.kind === 'implication' ||
            ast.kind === 'conjunction' ||
            ast.kind === 'disjunction' ||
            ast.kind === 'biimplication'
        ) {
            this.collectRewriteOccurrences(ast.left, dir, counter, out);
            this.collectRewriteOccurrences(ast.right, dir, counter, out);
        } else if (typeof this.collectCustomRewriteOccurrences === 'function') {
            this.collectCustomRewriteOccurrences(ast, dir, counter, out);
        }
        return out;
    },
    
    // Rewrites either all matches (selectedIndices === null) or a Set of match indices
    rewriteAstOccurrences(exprInput, dir, selectedIndices = null, counter = { next: 0 }) {
        const ast = this.cloneAst(this.parseExpr(exprInput));
        if (!ast || !dir) return ast;
    
        if (dir.domain === 'prop') {
            const replacement = this.matchRewriteAtNode(ast, dir);
            if (replacement) {
                const idx = counter.next++;
                if (!selectedIndices || selectedIndices.has(idx)) {
                    return replacement;
                }
                return ast;
            }
        }
    
        if (ast.kind === 'negation') {
            return {
                ...ast,
                operand: this.rewriteAstOccurrences(ast.operand, dir, selectedIndices, counter)
            };
        }
        if (
            ast.kind === 'implication' ||
            ast.kind === 'conjunction' ||
            ast.kind === 'disjunction' ||
            ast.kind === 'biimplication'
        ) {
            return {
                ...ast,
                left: this.rewriteAstOccurrences(ast.left, dir, selectedIndices, counter),
                right: this.rewriteAstOccurrences(ast.right, dir, selectedIndices, counter)
            };
        }
        if (typeof this.rewriteCustomAstNode === 'function') {
            return this.rewriteCustomAstNode(ast, dir, selectedIndices, counter);
        }
        return ast;
    },
    
    getAstNodeAtPath(exprInput, path = '') {
        const ast = this.parseExpr(exprInput);
        if (!ast || !path) return ast;
        let cur = ast;
        for (const seg of String(path).split('.').filter(Boolean)) {
            if (!cur || typeof cur !== 'object') return null;
            if (seg === 'left' || seg === 'right' || seg === 'operand') {
                cur = cur[seg];
            } else {
                return null;
            }
        }
        return cur || null;
    },

    rewriteAstAtPath(exprInput, path, dir) {
        const ast = this.cloneAst(this.parseExpr(exprInput));
        if (!ast || !dir) return ast;
        const segments = String(path || '').split('.').filter(Boolean);
        const rewriteTargetNode = (node) => {
            if (dir.isPattern) {
                const direct = this.matchRewriteAtNode(node, dir);
                if (direct) return direct;
            }
            return this.rewriteAstOccurrences(node, dir, null);
        };
        if (segments.length === 0) {
            return rewriteTargetNode(ast);
        }
        const walk = (node, idx) => {
            if (!node) return node;
            if (idx >= segments.length) {
                return rewriteTargetNode(node);
            }
            const seg = segments[idx];
            if (seg === 'operand' && node.kind === 'negation') {
                return { ...node, operand: walk(node.operand, idx + 1) };
            }
            if ((seg === 'left' || seg === 'right') && (
                node.kind === 'implication' ||
                node.kind === 'conjunction' ||
                node.kind === 'disjunction' ||
                node.kind === 'biimplication'
            )) {
                return { ...node, [seg]: walk(node[seg], idx + 1) };
            }
            if (typeof this.rewriteCustomAstAtPath === 'function') {
                return this.rewriteCustomAstAtPath(node, segments.slice(idx), dir);
            }
            return node;
        };
        return walk(ast, 0);
    },

    replaceWorkspaceItemExpr(itemId, newExprInput) {
        const item = this.findItemById(itemId);
        if (!item) return null;
        const nextAst = this.parseExpr(newExprInput);
        item.expr = nextAst;
        item.kind = this.exprDisplayKind(nextAst);
        if (!item.inert) item.derived = true;
        return item;
    }
};
