/**
 * Dungeon 1.5: First-Order Logic — Equality & Universal Quantification
 */
(function () {
    const DUNGEON_1_5_LEVELS = [
        {
            id: 'eq_refl_free',
            section: 'Equality & Reflexivity',
            title: 'Reflex',
            locals: [{ expr: 'x', type: 'Term' }],
            assumptions: [],
            goal: 'x = x',
            hints: [
                'x is a free Term in LOCAL (octagonal chip). Cast Craft on x = x—or drag x onto the goal—to prove reflexivity.'
            ],
            codename: 'eq_refl_free',
            potionInfo: 'Reflexivity of identity: anything is equal to itself.'
        },
        {
            id: 'forall_eq_refl',
            section: 'Equality & Reflexivity',
            title: 'Universal Reflexivity',
            locals: [],
            assumptions: [],
            goal: '∀ x, x = x',
            hints: [
                'Cast Craft on ∀ x, x = x to introduce an arbitrary term x : Term into LOCAL, then prove x = x.'
            ]
        },
        {
            id: 'forall_inst_basic',
            section: 'Universal Instantiation',
            title: 'Specializing the General',
            locals: [{ expr: 'a', type: 'Term' }],
            assumptions: [
                { type: 'forall', expr: '∀ x, P(x)' }
            ],
            goal: 'P(a)',
            hints: [
                'Drag the octagonal term chip a from LOCAL onto ∀ x, P(x) to instantiate P(a).'
            ]
        },
        {
            id: 'eq_symm',
            section: 'Equality & Reflexivity',
            title: 'Symmetry of Equality',
            locals: [],
            assumptions: [],
            goal: '∀ x, ∀ y, x = y → y = x',
            hints: [
                'Dive into ∀ x and ∀ y, assume x = y, and use reflexivity (y = y) or substitution to derive y = x.'
            ]
        },
        {
            id: 'forall_imp_dist',
            section: 'Quantifier Reasoning',
            title: 'Universal Modus Ponens',
            locals: [{ expr: 'a', type: 'Term' }],
            assumptions: [
                { type: 'forall', expr: '∀ x, P(x) → Q(x)' },
                { type: 'atom', expr: 'P(a)' }
            ],
            goal: 'Q(a)',
            hints: [
                'Instantiate ∀ x, P(x) → Q(x) at term a, then feed P(a) into the resulting implication.'
            ]
        },
        {
            id: 'forall_capture_guard',
            section: 'Variable Scoping',
            title: 'Shadowed Names',
            locals: [{ expr: 'x', type: 'Term' }],
            assumptions: [
                { type: 'atom', expr: 'P(x)' }
            ],
            goal: '∀ x, Q(x) → P(x) ∧ Q(x)',
            hints: [
                'Notice the outer x and the bound ∀ x share a name. Importing P(x) from the bezel will prompt α-renaming to prevent capture.'
            ]
        }
    ];

    const DUNGEON_1_5_CODEX = {
        symbols: [
            {
                id: 'equality',
                title: 'Equality (x = y)',
                body: 'Asserts that two terms x and y denote the exact same object. Any term is always equal to itself (reflexivity: x = x).'
            },
            {
                id: 'forall_fo',
                title: 'Universal Quantification (∀ x, φ(x))',
                body: 'Asserts that φ(x) holds for every term x. Cast Craft on a ∀ x goal to introduce an arbitrary term x : Term into LOCAL, or drag a term chip onto a ∀ x block to specialize it.'
            }
        ],
        general: [
            {
                id: 'term_lexicon',
                title: 'Octagonal Term Chips (LOCAL)',
                body: 'First-order terms (x, y, a, …) appear as octagonal chips in LOCAL. Unlike propositions, terms cannot stand alone as goals—they appear inside predicates like P(x) and equalities like x = x.'
            }
        ]
    };

    const DUNGEON_1_5_HINTS = {
        d1_5_forall_inner: ({ param }) =>
            `Arbitrary term ${param} : Term added to LOCAL. Prove the body for this ${param}.`,
        d1_5_eq_refl_spawned: ({ term }) =>
            `Reflexivity (${term} = ${term}) conjured onto the floor!`
    };

    const DUNGEON_1_5_CODEX_UNLOCKS = {
        eq_refl_free: [{ id: 'equality' }, { id: 'term_lexicon' }],
        forall_eq_refl: [{ id: 'forall_fo' }]
    };

    function registerDungeon1_5() {
        if (typeof DATA === 'undefined') return;

        DATA.DUNGEONS = DATA.DUNGEONS || {};
        DATA.DUNGEONS[1.5] = {
            id: 1.5,
            shortLabel: '1.5',
            title: 'First-Order Logic',
            subtitle: 'Equality & Universal Quantification',
            cssClass: 'dungeon-1-5',
            spells: ['incept', 'focus', 'contradiction', 'clarify', 'split', 'record'],
            levels: DUNGEON_1_5_LEVELS
        };

        if (DATA.CODEX) {
            Object.entries(DUNGEON_1_5_CODEX).forEach(([cat, entries]) => {
                DATA.CODEX[cat] = DATA.CODEX[cat] || [];
                entries.forEach(entry => {
                    if (!DATA.CODEX[cat].some(e => e.id === entry.id)) {
                        DATA.CODEX[cat].push({ dungeon: 1.5, ...entry });
                    }
                });
            });
        }

        DATA.HINTS = Object.assign(DATA.HINTS || {}, DUNGEON_1_5_HINTS);
        DATA.LEVEL_CODEX_UNLOCKS = Object.assign(DATA.LEVEL_CODEX_UNLOCKS || {}, DUNGEON_1_5_CODEX_UNLOCKS);
    }

    registerDungeon1_5();
})();