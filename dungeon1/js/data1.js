/**
 * Dungeon 1: Propositional Logic — Levels, Codex Unlocks & Awakening Hints
 */
DATA.registerDungeon({
    id: 1,
    title: 'Dungeon 1: Propositional Logic',
    shortTitle: 'Ch. 1: Propositional',
    cssClass: 'dungeon-1',

    codexUnlocks: {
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

    hints: {
        // Awakening story & tutorial hints
        awakening_dusty_books: 'Hmm... what are those dusty books on the ground?',
        awakening_grimoire_empty_other_book: "It's a potion book! But it looks empty... What about this other book?",
        awakening_book_empty: 'The book is empty!',
        awakening_guide_messages: 'The book is empty... wait. Some messages are flying in!',
        awakening_other_book: 'What about this other book?',
        awakening_wand_appeared: 'Wait—what is that wand that just appeared?',
        awakening_try_cast_spell: 'Try to cast a spell!',
        awakening_cleared_walk_door: 'Cleared! Now walk through the door.'
    },

    levels: [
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
            id: 'iff_refl',
            section: 'If And Only If',
            title: 'Same-self',
            codename: 'iff_refl',
            goal: 'A ⇔ A',
            potionInfo: 'Reflexivity of logical equivalence: anything is logically equivalent to itself',
            assumptions: [],
            spellLimits: { incept: 1 }
        },
        {
            id: 'iff_trans',
            section: 'If And Only If',
            title: 'Transitivity',
            codename: 'iff_trans',
            goal: 'A ⇔ C',
            potionInfo: 'Reflexivity of logical equivalence: anything is logically equivalent to itself',
            assumptions: ['A ⇔ B','B ⇔ C'],
            spellLimits: { incept: 0},
            unlockSpells: ['substitute']
        },
        {
            id: 'iff_comm',
            section: 'If And Only If',
            title: 'Commutativity',
            codename: 'iff_comm',
            goal: 'B ⇔ A',
            potionInfo: 'Reflexivity of logical equivalence: anything is logically equivalent to itself',
            assumptions: ['A ⇔ B'],
            spellLimits: { incept: 0}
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
            id: 'imp_distr_thrand',
            section: 'If And Only If',
            title: 'Implying And',
            codename: 'imp_distr_thrand',
            goal: '(A → (B ∧ (C ∧ D))) ⇔ ((A → B) ∧ ((A → C) ∧ (A → D)))',
            potionInfo: 'Implication distributes across multiple conjunctions.',
            hint: null,
            assumptions: [],
            spellLimits: {reformulate : 0, incept : 0}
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
            id: 'iff_comm_iff',
            section: 'If And Only If',
            title: 'Equivalence Commutes',
            codename: 'iff_comm_iff',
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
            spellLimits: { incept: 2, claim : 0 }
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
        },
        {
            id: 'double_cleave',
            section: 'Non-constructive',
            title: 'Venn Diagram',
            codename: 'double_cleave',
            goal: '(P ∧ Q) ∨ (P ∧ (¬ Q)) ∨ ( (¬ P) ∧ Q ) ∨ ((¬ P) ∧ (¬ Q)) ',
            potionInfo: 'For any two propositions (assuming excluded middle), one of the four combinations of their truth and falsehood must hold.',
            hintId: 'new_spell_unlocked',
            assumptions: [],
            spellLimits: {clarify : 0},
            cauldronLimit: 0
        },
        {
            id: 'and_assoc_iff',
            section: 'Identities',
            title: 'And Associates',
            codename: 'and_assoc_iff',
            goal: '(A ∧ (B ∧ C)) ⇔ ((A ∧ B) ∧ C) ',
            potionInfo: 'For any two propositions (assuming excluded middle), one of the four combinations of their truth and falsehood must hold.',
            assumptions: [],
            spellLimits: {focus: 0, incept: 1},
            cauldronLimit: 6
        },
        {
            id: 'or_assoc_iff',
            section: 'Identities',
            title: 'Or Associates',
            codename: 'or_assoc_iff',
            goal: '(A ∨ (B ∨ C)) ⇔ ((A ∨ B) ∨ C) ',
            potionInfo: 'For any two propositions (assuming excluded middle), one of the four combinations of their truth and falsehood must hold.',
            assumptions: [],
            spellLimits: {split: 2},
            cauldronLimit: 5
        },
    ]
});
