/**
 * Dungeon 1: Propositional Logic — Levels, Spells, Codex & Hints
 */
Object.assign(DATA, {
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
            { id: 'spell_record', title: '⏺️ Record', body: 'Equip Record inside an inner world and click a goal. This will record the present state of the room as a <i>claim</i>, or a potion draft. The propositions currently present on the floor are the premises, and the selected goal is the conclusion. Once you press record, you can no longer drag in propositions from the outer layer, as your premises are locked in. Once you successfully unlock the selected goal, the claim is proved and the draft potion is added to your book!' }
        ]
    },

    LEVEL_CODEX_UNLOCKS: {
        const_implication: [
            { id: 'variables'},
            { id: 'implication_meaning' },
            { id: 'implication_prove' }
        ],
        modus_ponens: [
            { id: 'dragging_items' },
            { id: 'implication_use' }
        ],
        re_modus_ponens: [
            { id: 'spell_reformulate' }
        ],
        wrong_chain: [{ id: 'spell_claim' }],
        conj_intro: [
            { id: 'conjunction_meaning' },
            { id: 'conjunction_prove' }
        ],
        curry_conj: [
            {id: 'spell_limits'}
        ],
        conj_elim_left: [
            { id: 'spell_focus' },
            { id: 'conjunction_use' }
        ],
        ex_falso: [
            { id: 'spell_contradiction' },
            { id: 'false_meaning' },
            { id: 'false_prove' },
            { id: 'false_use' }
        ],
        not_false: [
            { id: 'spell_clarify' },
            { id: 'negation_meaning' },
            { id: 'negation_prove' },
            { id: 'negation_use' }
        ],
        disj_intro_left: [
            { id: 'disjunction_meaning' },
            { id: 'disjunction_prove' }
        ],
        disj_elim: [
            { id: 'spell_split' },
            { id: 'disjunction_use' }
        ],
        disj_comm_iff: [
            { id: 'biimplication_meaning' },
            { id: 'biimplication_prove' },
            { id: 'biimplication_use' }
        ],
        conj_comm_iff: [{ id: 'spell_record' }],
        excluded_middle: [{ id: 'spell_cleave' }]
    },

    HINTS: {
        // Awakening story & tutorial hints
        awakening_dusty_books: 'Hmm... what are those dusty books on the ground?',
        awakening_grimoire_empty_other_book: "It's a potion book! But it looks empty... What about this other book?",
        awakening_book_empty: 'The book is empty!',
        awakening_guide_messages: 'The book is empty... wait. Some messages are flying in!',
        awakening_other_book: 'What about this other book?',
        awakening_wand_appeared: 'Wait—what is that wand that just appeared?',
        awakening_try_cast_spell: 'Try to cast a spell!',
        awakening_cleared_walk_door: 'Cleared! Now walk through the door.',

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
        }
    },

    LEVELS: [
        {
            id: 'awakening',
            section: 'True',
            title: 'Awakening',
            codename: 'True.intro',
            goal: 'True',
            potionInfo: 'Truth (⊤) is unconditionally valid—an axiom requiring no assumptions to establish.',
            hint: null,
            assumptions: []
        },
        {
            id: 'weakening',
            section: 'True',
            title: 'Useless Premise',
            codename: 'true_always',
            goal: 'True',
            potionInfo: 'An unconditional truth is still true in the context of extra premises.',
            hint: null,
            assumptions: ['A'],
            spellLimits: { incept: 0 }
        },
        {
            id: 'imp_if_true',
            section: 'Implies',
            title: 'Hypothetical Worlds',
            codename: 'imp_if_true',
            goal: 'A → B',
            potionInfo: 'If a statement is known to be true, assuming any extra hypothesis still yields it.',
            hint: null,
            assumptions: ['B']
        },
        {
            id: 'imp_by_true',
            section: 'Implies',
            title: 'Implied by Truth',
            codename: 'imp_by_true',
            goal: 'True → A',
            potionInfo: 'Any true statement is implied by Truth.',
            assumptions: ['A'],
            spellLimits: { incept: 0 }
        },
        {
            id: 'impId',
            section: 'Implies',
            title: 'Self Implication',
            codename: 'imp_by_self',
            goal: 'A → A',
            potionInfo: 'Any statement implies itself.',
            assumptions: []
        },
/*         {
            id: 'weakeaning2',
            title: 'Etching',
            codename: 'extra_assumption',
            goal: 'A->(B->C)',
            potionInfo: 'Any true statement is implied by Truth.',
            assumptions: ['A'],
            spellLimits: { incept: 0 }
        }, */
        {
            id: 'modus_ponens',
            section: 'Implies',
            title: 'Modus Ponens',
            codename: 'modus_ponens',
            goal: 'Q',
            potionInfo: 'Modus Ponens: given a premise P and an implication P → Q, you can detach the consequent Q.',
            assumptions: ['P', 'P → Q']
        },
/*         {
            id: 'chain_implication',
            title: 'Chain Reaction',
            codename: 'imp_chain',
            goal: 'R',
            potionInfo: 'Two-Step Modus Ponens: chaining two implications forward allows you to leap from the initial assumption to the final conclusion.',
            hint: null,
            assumptions: ['P', 'P → Q', 'Q → R'],
            cauldronLimit: 0
        }, */
        {
            id: 'imp_distr',
            section: 'Implies',
            title: 'Distributing Implication',
            codename: 'imp_distr',
            goal: '(A → B) → (A → C)',
            potionInfo: 'Distributing Implication across itself: if two assumptions taken together imply a conclusion C,  then if the first assumption implies the second, it follows that the first assumption directly implies C. ',
            assumptions: ['A → (B → C)']
        }, 
        {
            id: 'true_discharge',
            section: 'Implies',
            title: 'Self-Evident',
            codename: 'true_imp_iff',
            goal: 'C',
            potionInfo: 'Discharging True: an implication conditioned on True holds unconditionally, since True always holds.',
            assumptions: [
                { expr: 'True → C', inert: true }
            ]
        },
        {
            id: 'hypothetical_chain',
            section: 'Implies',
            title: 'Hypothetical Chain',
            codename: 'imp_trans',
            goal: 'P → R',
            potionInfo: 'Hypothetical Syllogism: implications compose transitively; P → Q and Q → R combine directly into P → R.',
            assumptions: [
                { expr: 'P → Q', inert: true },
                { expr: 'Q → R', inert: true }
            ]
        },
        {
            id: 'long_chain',
            section: 'Implies',
            title: 'Long Chain',
            codename: 'imp_trans_five',
            goal: 'A → E',
            potionInfo: 'Implications can be chained in arbitrarily long sequences.',
            assumptions: ['A → B', 'B → C', 'C → D', 'D → E'
            ],
            spellLimits: { incept: 0 }
        },
        {
            id: 'imp_cut',
            section: 'Implies',
            title: 'Cut the Middleman',
            codename: 'imp_cut',
            goal: 'Q → R',
            potionInfo: 'If, whenever Q is a consequence of P so is R, then assuming P, Q implies R.',
            hint: null,
            assumptions: ['P', '(P → Q) → (P → R)'],
            cauldronLimit: 1
        },

        {
            id: 're_modus_ponens',
            section: 'Implies',
            title: 'Modus Ponens Remix',
            codename: 're_modus_ponens',
            goal: '(P → Q) → Q',
            potionInfo: 'Modus Ponens reformulated: if P is given, then the implication P → Q implies Q.',
            hintId: 'new_spell_unlocked',
            unlockSpells: ['reformulate'],
            assumptions: ['P'],
            spellLimits: { incept: 0 }
        },
        {
            id: 'eval',
            section: 'Implies',
            title: 'Reconstruction',
            codename: 'eval',
            goal: 'P → ((P → Q) → Q)',
            potionInfo: 'Yet another form of modus ponens: P , taken together with P → Q, imply Q.',
            assumptions: [],
            spellLimits: { incept: 0 },
            cauldronLimit : 0
        },
        {
            id: 'partial_eval',
            section: 'Implies',
            title: 'Etching',
            codename: 'partial_eval',
            goal: '(P → (Q → R)) → (Q → R)',
            potionInfo: 'Partial evaluation: if P is true, then a statement conditioned on P and Q is in fact conditioned on Q alone.',
            hintId: 'new_spell_unlocked',
            unlockSpells: ['etch'],
            assumptions: ['P'],
            spellLimits: { incept: 0, reformulate: 0 }
        },
        {
            id: 'apply_two',
            section: 'Implies',
            title: 'Using Two Assumptions',
            codename: 'apply_two',
            goal: 'R',
            potionInfo: 'Double application: if P and Q are true, then a statement conditioned on one after the other is true.',
            assumptions: ['P','Q',{expr: 'P → (Q → R)', inert: true}],
            spellLimits: { incept: 0},
            cauldronLimit: 0
        }, 
        {
            id: 'ex_falso',
            section: 'False',
            title: 'Out of Nothing',
            codename: 'False.elim',
            goal: 'False → B',
            potionInfo: 'Ex Falso Quodlibet (Principle of Explosion): from a falsehood, any conclusion whatsoever follows.',
            hintId: 'new_spell_unlocked',
            unlockSpells: ['contradiction'],
            spellLimits: { reformulate : 0},
            assumptions: []
        },
        {
            id: 'not_false',
            section: 'False',
            title: 'Not False',
            codename: 'not_false',
            goal: '¬False',
            potionInfo: 'Refuting Falsehood: False is not true.',
            hintId: 'new_spell_unlocked',
            unlockSpells: ['clarify'],
            assumptions: [],
            spellLimits: { incept: 0, reformulate : 0 }
        },
        {
            id: 'double_neg',
            section: 'False',
            title: 'Double Negative',
            codename: 'imp_double_neg',
            goal: 'A → ¬¬A',
            potionInfo: 'If A holds, then its negation does not.',
            assumptions: []
        },
        {
            id: 'contrapositive',
            section: 'False',
            title: 'Contrapositive',
            codename: 'contrapositive',
            goal: '¬B → ¬A',
            potionInfo: 'The contrapositive: if A implies B, then B\'s falsehood would imply A\'s falsehood.',
            assumptions: ['A → B'],
            spellLimits: { incept: 1, reformulate : 0}
            
        },
        {
            id: 'not_imp',
            section: 'False',
            title: 'Wrong Conclusion',
            codename: 'non_implied_false',
            goal: '¬B',
            potionInfo: 'If A does not imply B, then B must be false.',
            assumptions: ['¬(A → B)'],
            spellLimits: { incept: 0, reformulate : 1, clarify: 0}
            
        },
        {
            id: 'wrong_chain',
            section: 'False',
            title: 'Wrong Chain',
            codename: 'wrong_chain',
            goal: '¬A',
            potionInfo: 'If the final conclusion of a chain is wrong, the initial assumption must be wrong as well.',
            assumptions: ['A → B','B → C', '¬C'],
            hintId: 'new_spell_unlocked',
            unlockSpells: ['claim'],
            spellLimits: {reformulate : 0, clarify: 0},
            cauldronLimit : 1
            
        },
        {
            id: 'conj_intro',
            section: 'And',
            title: 'And',
            codename: 'And.intro',
            goal: 'P ∧ Q',
            potionInfo: 'Conjunction Introduction: proving both P and Q separately lets you pair them into P ∧ Q.',
            hintId: 'craft_conjunction',
            assumptions: ['P', 'Q']
        },
        {
            id: 'curry_conj',
            section: 'And',
            title: 'Currying',
            codename: 'and_curry',
            goal: 'P → (Q → (P ∧ Q))',
            potionInfo: 'Curried Pairing: nested hypotheses collect P and Q one at a time before bundling them into P ∧ Q.',
            hint: null,
            assumptions: [],
            spellLimits: { incept: 2 }
        },
        {
            id: 'conj_elim_left',
            section: 'And',
            title: 'Focus',
            codename: 'And.left',
            goal: 'P',
            potionInfo: 'Left Projection (∧-Elimination): from a conjunction P ∧ Q, you can always extract the left component P.',
            hintId: 'new_spell_unlocked',
            unlockSpells: ['focus'],
            assumptions: ['P ∧ Q']
        },
        {
            id: 'conj_comm',
            section: 'And',
            title: 'Swap Sides',
            codename: 'And.comm',
            goal: 'Q ∧ P',
            potionInfo: 'Commutativity of Conjunction: the order of conjuncts does not matter— P ∧ Q entails Q ∧ P.',
            hint: null,
            assumptions: ['P ∧ Q']
        },
        {
            id: 'conj_elim_right',
            section: 'And',
            title: 'Potion Recall',
            codename: 'And.right',
            goal: 'Q',
            potionInfo: 'Right Projection (∧-Elimination): from a conjunction P ∧ Q, you can always extract the right component P.',
            hintId: 'focus_recharging',
            assumptions: ['P ∧ Q'],
            spellLimits: { focus: 0 }
        },
        {
            id: 'and_false',
            section: 'And',
            title: 'Wrong conjunction',
            codename: 'not_and_false',
            goal: '¬(A ∧ False)',
            potionInfo: 'Conjunction of a proposition with false is false.',
            assumptions: [],
            spellLimits: { incept: 0 }
        },
        {
            id: 'non_contradiction',
            section: 'And',
            title: 'Non-Contradiction',
            codename: 'and_not_self',
            goal: '¬(B ∧ ¬B)',
            potionInfo: 'Law of Non-Contradiction: a proposition B and its negation ¬B can never both hold simultaneously.',
            hint: null,
            assumptions: []
        },
        {
            id: 'and_assoc',
            section: 'And',
            title: 'And Associates',
            codename: 'and_assoc',
            goal: '(A ∧ B) ∧ C',
            potionInfo: 'Associativity of conjunction: it does not matter how you group propositions, their joint conjunction is the same either way.',
            hint: null,
            assumptions: ['A ∧ (B ∧ C)']
        },
        {
            id: 'non_contr_extra',
            section: 'And',
            title: 'Non-contradiction?',
            codename: 'non_contr_extra',
            goal: '¬((A ∧ B) ∧ (¬A))',
            potionInfo: 'Associativity of conjunction: it does not matter how you group propositions, their joint conjunction is the same either way.',
            hint: null,
            assumptions: [],
            spellLimits: { clarify: 0 }
        },
        {
            id: 'and_true',
            section: 'If And Only If',
            title: 'Useless Appendage',
            codename: 'and_true_iff',
            goal: '(A ∧ True) ⇔ A',
            potionInfo: 'Conjunction of a proposition with true is equivalent to the original proposition.',
            hintId: 'clarify_biimplication',
            assumptions: [],
            spellLimits: { incept: 1 }
        },
        {
            id: 'imp_distr_and',
            section: 'If And Only If',
            title: 'Implying And',
            codename: 'imp_distr_and',
            goal: '(A → (B ∧ C)) ⇔ ((A → B) ∧ (A → C))',
            potionInfo: 'Implication distributes across conjunction.',
            hint: null,
            assumptions: [],
            spellLimits: {reformulate : 0},
            cauldronLimit : 0
        },
        {
            id: 'conj_implies',
            section: 'If And Only If',
            title: 'Double Conditional',
            codename: 'iff_conj_imp',
            goal: '(A → (B → C)) ⇔ ((A ∧ B) → C)',
            potionInfo: 'Conditioning on two assumptions in a row is equivalent to conditioning on their conjunction.',
            hintId: 'new_spell_unlocked',
            unlockSpells: ['record'],
            assumptions: []
        },
        {
            id: 'conj_comm_iff',
            section: 'If And Only If',
            title: 'Scribe’s Shortcut',
            codename: 'and_comm_iff',
            goal: '(P ∧ Q) ⇔ (Q ∧ P)',
            potionInfo: 'Conjunction is commutative: P ∧ Q and Q ∧ P are logically equivalent; each implies the other.',
            hintId: 'new_spell_unlocked',
            unlockSpells: ['record'],
            assumptions: [],
            spellLimits: { incept: 2 }
        },
        {
            id: 'iff_comm',
            section: 'If And Only If',
            title: 'Equivalence Commutes',
            codename: 'iff_comm',
            goal: '(A ⇔ B) ⇔ (B ⇔ A)',
            potionInfo: 'Equivalence is commutative: A ⇔ B if and only if B ⇔ A.',
            assumptions: [],
            spellLimits: { incept: 0, reformulate: 0, record: 0},
            cauldronLimit: 1
        },
        {
            id: 'disj_intro_left',
            section: 'Or',
            title: 'Either Or',
            codename: 'Or.inl',
            goal: 'P ∨ Q',
            potionInfo: 'Left Disjunction Introduction: knowing P is enough to guarantee the weaker claim P ∨ Q.',
            hint: null,
            assumptions: ['P']
        },
        {
            id: 'disj_elim',
            section: 'Or',
            title: 'Split Paths',
            codename: 'Or.elim',
            goal: '(P ∨ Q) → B',
            potionInfo: 'Proof by Cases (∨-Elimination): if both branches P and Q independently lead to B, then P ∨ Q implies B.',
            hintId: 'new_spell_unlocked',
            unlockSpells: ['split'],
            assumptions: ['P → B', 'Q → B']
        },
        {
            id: 'disj_comm',
            section: 'Or',
            title: 'Mirror Branches',
            codename: 'Or.comm',
            goal: 'Q ∨ P',
            potionInfo: 'Commutativity of Disjunction: P ∨ Q entails Q ∨ P.',
            hint: null,
            spellLimits: { incept : 1 },
            assumptions: ['P ∨ Q']
        },
        {
            id: 'disj_intro_right',
            section: 'Or',
            title: 'Right Choice',
            codename: 'Or.inr',
            goal: 'P ∨ Q',
            potionInfo: 'Right Disjunction Introduction: knowing Q is enough to guarantee the weaker claim P ∨ Q.',
            hintId: 'craft_recharging',
            assumptions: ['Q'],
            spellLimits: { incept: 0 }
        },
        {
            id: 'disj_comm_iff',
            section: 'Or',
            title: 'Two-Way Street',
            codename: 'or_comm_iff',
            goal: '(P ∨ Q) ⇔ (Q ∨ P)',
            potionInfo: 'Logical Equivalence of Swapped Disjunctions: P ∨ Q and Q ∨ P are logically equivalent; each implies the other.',
            assumptions: [],
            spellLimits: { incept: 2 }
        },
        {
            id: 'disj_three',
            section: 'Or',
            title: 'One Of Three',
            codename: 'disj_three',
            goal: '(P ∨ Q) ∨ R ',
            potionInfo: 'Knowing P is enough to guarantee the weaker claim (P ∨ Q) ∨ R.',
            assumptions: ['P'],
            spellLimits: { incept: 0 }
        },
        {
            id: 'disj_three_again',
            section: 'Or',
            title: 'One Of Three, Take Two',
            codename: 'disj_three_again',
            goal: 'P ∨ (Q ∨ R) ',
            potionInfo: 'Knowing P is enough to guarantee the weaker claim P ∨ (Q ∨ R).',
            assumptions: ['P'],
            spellLimits: { incept: 0}
        },
        {
            id: 'excluded_middle',
            section: 'Non-constructive',
            title: 'Excluded Middle',
            codename: 'excluded_middle',
            goal: 'P ∨ ¬P',
            potionInfo: 'Law of Excluded Middle: for any proposition P, either P holds or its negation ¬P holds.',
            hintId: 'new_spell_unlocked',
            unlockSpells: ['cleave'],
            assumptions: [],
            spellLimits: { incept: 0 }
        },
        {
            id: 'neg_cancel',
            section: 'Non-constructive',
            title: 'Negation Cancellation',
            codename: 'neg_cancel',
            goal: 'P',
            potionInfo: 'Law of Excluded Middle: for any proposition P, either P holds or its negation ¬P holds.',
            hintId: 'new_spell_unlocked',
            assumptions: ['¬(¬P)'],
            spellLimits: {clarify : 1},
            cauldronLimit: 0
        }
    ]
});
