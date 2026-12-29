/**
 * Core Shared Data Registry & Universal Logical Rules
 */
const DATA = {
    DUNGEONS: {},
    POTIONS: {},

    CODEX_CATEGORIES: [
        { id: 'general', label: 'General Gameplay Rules' },
        { id: 'symbols', label: 'Logic' },
        { id: 'potions', label: 'Potion Usage' },
        { id: 'spells', label: 'Spells' }
    ],

    CODEX_SHARED_RULES: {
        contradiction_false: 'Cast Contradiction on False in your workspace to shatter the exit door immediately (Ex Falso Quodlibet).',
        focus_conjunction: 'Cast Focus and click either half of a conjunction (A ∧ B) on the dungeon floor to extract it.',
        split_disjunction: 'Cast Split on a disjunction (A ∨ B) to branch the proof into two hypothetical worlds sharing a common goal.',
        cleave_lem: 'Cast Cleave and click any proposition P in the LEXICON bar to branch the proof into two hypothetical worlds: one assuming P and the other assuming ¬P (Law of Excluded Middle).',
        etch_def: 'Cast Etch to inscribe a compound proposition into the LEXICON bar (or optionally assign it a definition name such as A := B ∨ C). While Etch is open, click any highlighted sub-formula in the room to pick it directly, or assemble one from the palette.',
        clarify_negation: 'Cast Clarify, choose ¬?P := ?P → False from DEFINITIONS, and click ¬P (as a goal or workspace item) to unfold it into P → False.',
        clarify_biimplication: 'Cast Clarify, choose ?A ⇔ ?B := (?A → ?B) ∧ (?B → ?A) from DEFINITIONS, and click A ⇔ B to unfold it.',
        substitute_equiv: 'Cast Substitute by clicking a logical equivalence (A ⇔ B) on the dungeon floor to choose a rewrite direction, then click a matching sub-formula in another proposition or the goal to replace it.'
    },

    CODEX: {
        general: [
            {
                id: 'exit_door',
                title: 'Unlocking the Exit Door',
                body: 'Each room\'s exit door will show a GOAL that must be proven in order to unlock it. To prove a goal, you must somehow conjure it onto the dungeon floor.'
            },
            {
                id: 'potions',
                title: 'Potion',
                body: 'Each time you successfully unlock a goal, you are rewarded with a potion matching that level\'s setup. A potion encodes a <i>theorem</i>. It has a (potentially empty) set of assumptions, representing items present in the dungeon floor at the beginning of the level, and a conclusion, representing the unlocked goal.'
            },
            {
                id : 'spells',
                title: 'Spells',
                body: 'Spells allow you to conjure or transform objects in the dungeon, and even to dive into inner worlds. In order to cast a spell, first click on it to equip it. Then click on the object you want to cast it on.',
                subcases : [
                    {
                        id: 'spell_limits',
                        title: 'Spell Limits',
                        body: 'Sometimes a spell can reach its limit and you will need to rest (go to a different room) before it recharges. If a spell has limited use, a number will appear next to it indicating the amount. Be strategic with your spellcasting!'
                    }
                ]
            },
            {
                id: 'subgoal_layers',
                title: 'Inner Worlds',
                body: 'Certain spells allow you to dive into an inner world where either the assumptions or the desired goal have been changed. Completing an inner world will conjure a proposition encapsulating it into its outer layer.',
                subcases: [
                    {
                        id: 'hypothetical_worlds',
                        title: 'Hypothetical Worlds',
                        body: 'In a hypothetical world, you assume givens which may not necessarily be true, and draw conclusions based on these hypotheticals'
                    }
                ]
            }
        ],
        symbols: [
            {
                id: 'variables',
                title: 'Variables',
                body: 'A <i>variable</i> (examples include but are not limited to: A, B, C,  P, Q, R) represents a named proposition. If it is on the dungeon floor, then we can assume it is true, otherwise it may not be. A variable is only defined in the context of a room-- the same letter might mean something else in a different room.'
            },
            {
                id: 'turnstile',
                title: 'Turnstile (⊢)',
                body: 'The turnstile symbol ⊢ demarcates between the givens on the left and the conclusion on the right. For example, A, B ⊢ C means: if we are given A and B, then C follows.'
            },
            {
                id: 'true',
                title: 'True',
                subcases: [
                    { id: 'true_meaning', title: 'Meaning', body: 'True is always valid and can be proved without any assumptions.' },
                    { id: 'true_prove', title: 'Proving', body: 'Cast Craft directly on a True goal to conjure True onto the dungeon floor.' }
                ]
            },
            {
                id: 'false',
                title: 'False',
                subcases: [
                    { id: 'false_meaning', title: 'Meaning', body: 'False represents a logical contradiction—an impossible state. If False is present on the dungeon floor, the room must be a mirage!' },
                    { id: 'false_use', title: 'Using', sharedRef: 'contradiction_false' }
                ]
            },
            {
                id: 'implication',
                title: 'Implication (A → B)',
                subcases: [
                    { id: 'implication_meaning', title: 'Meaning', body: 'The implication (A → B) asserts that if A holds, then B holds.' },
                    { id: 'implication_prove', title: 'Proving', body: 'Cast Craft on an implication goal (A → B) to dive into a hypothetical world, where A is assumed and you wish to prove B.' },
                    { id: 'implication_use', title: 'Using', body: 'If you have an implication on the dungeon floor, drag a matching proposition into the assumption slot to conjure the conclusion.' }
                ]
            },
            {
                id: 'conjunction',
                title: 'Conjunction (A ∧ B)',
                subcases: [
                    { id: 'conjunction_meaning', title: 'Meaning', body: 'A conjunction (A ∧ B) asserts that both A and B hold simultaneously.' },
                    { id: 'conjunction_prove', title: 'Proving', body: 'Cast Craft on a conjunction goal (A ∧ B) to dive into an inner sanctum where you must prove both parts.' },
                    { id: 'conjunction_use', title: 'Using', sharedRef: 'focus_conjunction' }
                ]
            },
            {
                id: 'disjunction',
                title: 'Disjunction (A ∨ B)',
                subcases: [
                    { id: 'disjunction_meaning', title: 'Meaning', body: 'A disjunction (A ∨ B) asserts that at least one of A or B holds.' },
                    { id: 'disjunction_prove', title: 'Proving', body: 'Cast Craft on a disjunction goal (A ∨ B) to dive into an inner sanctum where you must prove one of the parts' },
                    { id: 'disjunction_use', title: 'Using', sharedRef: 'split_disjunction' }
                ]
            },
            {
                id: 'negation',
                title: 'Negation (¬P)',
                subcases: [
                    { id: 'negation_meaning', title: 'Meaning', body: 'Negation (¬P) asserts that P does not hold; logically, it is defined as P → False. Cast Clarify and select ¬?P := ?P → False in DEFINITIONS to unfold a negation.' }
                ]
            },
            {
                id: 'biimplication',
                title: 'Bi-implication (A ⇔ B)',
                subcases: [
                    { id: 'biimplication_meaning', title: 'Meaning', body: 'Bi-implication (A ⇔ B) asserts that A and B are logically equivalent: (A → B) ∧ (B → A).' }
                ]
            }
        ],
        potions: [
            {
                id: 'brew_potions',
                title: 'Brewing Potions',
                body: 'You can use a potion by clicking on it. If the potion has assumptions, you must first show how they are met before brewing the conclusion in the cauldron.'
            },
            {
                id: 'wildcards',
                title: 'Wildcards (?P, ?Q)',
                body: 'A question mark prefix denotes a wildcard variable that can bind to any proposition (atomic or compound).'
            }
        ],
        spells: [
            {
                id: 'spell_craft',
                title: '🔨 Craft',
                body: 'Cast Craft by clicking on a goal that you wish to prove. The spell just might take you a step closer to the goal.'
            },
            { id: 'spell_contradiction', title: '💥 Contradiction', sharedRef: 'contradiction_false' },
            { id: 'spell_clarify', title: '🔍 Clarify', body: 'Equip Clarify, pick a definition from DEFINITIONS (or a defined name in LEXICON), and click a highlighted proposition or goal to unfold it.' },
            { id: 'spell_focus', title: '🎯 Focus', sharedRef: 'focus_conjunction' },
            { id: 'spell_split', title: '🔱 Split', sharedRef: 'split_disjunction' },
            { id: 'spell_cleave', title: '⚔️ Cleave', sharedRef: 'cleave_lem' },
            {
                id: 'spell_claim',
                title: '❗ Claim',
                body: 'Equip Claim and click any proposition C in the LEXICON bar to dive into an inner world with C as the goal. Once you prove C, you return to the room with C added to the floor.'
            },
            { id: 'spell_reformulate', title: '🔄 Reformulate', body: 'Equip Reformulate, then click either the potion in the cauldron or the level\'s target potion card. Once selected, click or drag a premise across ⊢ to move it into the conclusion as an implication antecedent (or vice versa), then click ✓ to apply changes to the level target.' },
            { id: 'spell_etch', title: '✍️ Etch', sharedRef: 'etch_def' },
            { id: 'spell_substitute', title: '🔁 Substitute', sharedRef: 'substitute_equiv' },
            { id: 'spell_record', title: '⏺️ Record', body: 'Equip Record inside an inner world and click a goal. This will record the present state of the room as a <i>claim</i>, or a potion draft. The propositions currently present on the floor are the premises, and the selected goal is the conclusion. Once you press record, you can no longer drag in propositions from the outer layer, as your premises are locked in. Once you successfully unlock the selected goal, the claim is proved and the draft potion is added to your book!' }
        ]
    },

    LEVEL_CODEX_UNLOCKS: {},

    HINTS: {
        // Potion & wildcard hints
        wildcard_modus_ponens: '?P and ?Q are wildcards—plug in any matching propositions from your workspace.',
        wildcard_unbound: 'A question mark denotes a wildcard. Drag any proposition onto it to instantiate it.',

        // Spell & subgoal layer hints
        split_choose_door: ({ goals }) => `Choose which door (${goals}) to commit to across both branches.`,
        layer_exhausted: "You're exhausted and cannot craft anymore!",
        layer_drag_outer: 'Drag outer assumptions that you wish to use into the crafting stage.',
        layer_hypothetical: ({ antecedent, consequent }) => `Hypothetical world: assume ${antecedent} and prove ${consequent}.`,
        layer_inner_sanctum: ({ goal }) => `Inner sanctum: prove ${goal}.`,

        // Door & completion hints
        contradiction_dual_doors: 'Contradiction! The room was a mirage! Both doors unlocked—walk through either door to return.',
        contradiction_shattered_return: 'Contradiction! The room was a mirage! The door shattered—click it to return.',
        contradiction_shattered_exit: 'Contradiction! The room was a mirage! The door shattered—click it to exit.',
        cleared_walk_door: 'Cleared! Walk through the unlocked door.',
        cleared: 'Cleared!',

        // Level-specific initial hints
        use_new_potion: 'Try to use your new potion.',
        craft_conjunction: 'Try crafting this conjunction.',
        new_spell_unlocked: 'Whoa, a new spell has been unlocked!',
        focus_recharging: 'Focus is disabled here— it needs to recharge!',
        craft_recharging: 'Craft is disabled here— it needs to recharge!',
        clarify_biimplication: 'Cast Clarify to unfold a bi-implication (⇔) into a conjunction of two implications!'
    },

    SPELLS: {
        incept: {
            name: 'craft',
            icon: '🔨',
            hint: 'Craft True directly, or dive into an implication (?A → ?B), conjunction (?A ∧ ?B), or disjunction (?A ∨ ?B)',
            canCast: (goal) => {
                if (!Model.canCraftMore()) return false;
                const topFrame = Model.state.proofStack[Model.state.proofStack.length - 1];
                if (topFrame && topFrame.kind === 'conjunction') {
                    return topFrame.goals.some(g => !topFrame.solvedGoals.has(g) && Model.canCraftExpr(g));
                }
                if (topFrame && topFrame.kind === 'disjunction' && topFrame.goal === goal) return false;
                return Model.canCraftExpr(goal);
            },
            cast: () => Controller.inceptGoal()
        },
        record: {
            name: 'record',
            icon: '⏺️',
            hint: 'Click a goal (or subgoal) inside an inner world to snapshot the floor, seal the bezel, and mint a potion once that goal unlocks',
            canCast: () => {
                const stack = Model.state.proofStack;
                const topFrame = stack[stack.length - 1];
                return Boolean(topFrame && topFrame.kind !== 'disjunction-elim' && !topFrame.recordLemma);
            },
            cast: () => {}
        },
        contradiction: {
            name: 'contradiction',
            icon: '💥',
            hint: 'Cast this spell on False to reveal the room as a mirage and shatter the door',
            canCast: () => Model.hasAtom('False'),
            cast: () => Controller.castContradiction()
        },
        clarify: {
            name: 'clarify',
            icon: '🔍',
            hint: 'Select a definition from DEFINITIONS (or a defined name in LEXICON), then click a highlighted proposition or goal to unfold it',
            canCast: (goal) => Model.getLevelDefinitions().length > 0 && (Boolean(Model.clarifyExpr(goal)) || Model.hasClarifiableItem()),
            cast: () => Controller.clarifyGoal()
        },
        focus: {
            name: 'focus',
            icon: '🎯',
            hint: 'Select one side of a conjunction (?A ∧ ?B) to extract it',
            canCast: () => Model.hasConjunction(),
            cast: () => {}
        },
        split: {
            name: 'split',
            icon: '🔱',
            hint: 'Split a disjunction (?A ∨ ?B) into two case worlds',
            canCast: () => Model.hasDisjunction(),
            cast: () => {}
        },
        cleave: {
            name: 'cleave',
            icon: '⚔️',
            hint: 'Cleave on a Lexicon proposition P to branch into two case worlds: assuming P and assuming ¬P',
            canCast: () => Model.getLevelNames().length > 0,
            cast: () => {}
        },
        claim: {
            name: 'claim',
            icon: '❗',
            hint: 'Click a Lexicon proposition C to open a sub-room proving C, then return with C on the floor',
            canCast: () => Model.getLevelNames().length > 0,
            cast: () => {}
        },
        etch: {
            name: 'etch',
            icon: '✍️',
            hint: 'Click any sub-formula in the room or build from the palette to inscribe into the LEXICON bar',
            canCast: () => true,
            cast: () => Controller.openEtchModal()
        },
        reformulate: {
            name: 'reformulate',
            icon: '🔄',
            hint: 'Click the cauldron potion or the level target potion card, then click/drag propositions across ⊢ to curry or uncurry',
            canCast: () => Boolean(Model.getActivePotionDef() || Model.getLevelTargetPotionDef()),
            cast: () => {}
        },
        substitute: {
            name: 'substitute',
            icon: '🔁',
            hint: 'Click a logical equivalence (A ⇔ B) on the floor to select it, then click a proposition or the goal to substitute',
            canCast: () =>
                Model.getAllActiveItemLists().some(list => list.some(it => Boolean(Model.getSubstituteRule(it.expr)))) ||
                Model.getMatchingIdentityPotions().length > 0,
            cast: () => {}
        }
    },
    LEVELS: [],

    /**
     * Registers a cumulative dungeon layer (Dungeon 1, 2, 3, ...)
     * while preserving all potions, spells, and codex entries from earlier dungeons.
     */
    registerDungeon({
        id,
        title,
        shortTitle,
        cssClass = `dungeon-${id}`,
        levels = [],
        potions = {},
        spells = {},
        codex = {},
        codexUnlocks = {},
        hints = {}
    }) {
        this.DUNGEONS[id] = {
            id,
            title: title || `Dungeon ${id}`,
            shortTitle: shortTitle || `Ch. ${id}`,
            cssClass,
            levels
        };

        Object.entries(potions).forEach(([pid, def]) => {
            this.POTIONS[pid] = { dungeon: id, ...def };
        });

        Object.assign(this.SPELLS, spells);
        Object.assign(this.LEVEL_CODEX_UNLOCKS, codexUnlocks);
        Object.assign(this.HINTS, hints);

        Object.entries(codex).forEach(([catId, entries]) => {
            const existing = this.CODEX[catId] || [];
            const tagged = entries.map(e => ({ dungeon: id, ...e }));
            this.CODEX[catId] = [...existing, ...tagged];
        });

        // If this is the first dungeon registered (or matches active dungeon), point LEVELS to it
        if (!this.LEVELS.length || (typeof Model !== 'undefined' && Model.state?.currentDungeon === id)) {
            this.LEVELS = levels;
        }
    }
};