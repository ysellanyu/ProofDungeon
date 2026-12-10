/**
 * Dungeon 2: Dependent Types — Data Definitions
 * Introduces typed terms (styled with chamfered boxes + top type bar),
 * a separate Types row for terms of type Type, and type-inhabitation goals (? : τ).
 */
(function () {
    window.DUNGEON2_DATA = {
        SPELLS: {},

        LEVELS: [
            {
                id: 'type_inhab_prop',
                section: 'Foundations — Terms & Types',
                title: 'Terms of Type Prop',
                codename: 'inhabit_prop',
                goalKind: 'type',
                goalType: 'Prop',
                goal: '? : Prop',
                potionInfo: 'In type theory, propositions like True and False are terms of type Prop, while connectives like ∧ and → are functions producing Props. Drag any term of type Prop from the Lexicon into the goal slot.',
                hint: 'Drag a term with top label Prop (such as True or False) from the Lexicon into the goal slot.',
                assumptions: [],
                terms: [],
                types: [
                    { expr: 'Prop', type: 'Type' }
                ],
                lexiconTerms: [
                    { expr: 'True', type: 'Prop' },
                    { expr: 'False', type: 'Prop' }
/*                     { expr: '∧', type: 'Prop → Prop → Prop' },
                    { expr: '∨', type: 'Prop → Prop → Prop' },
                    { expr: '→', type: 'Prop → Prop → Prop' },
                    { expr: '¬', type: 'Prop → Prop' } */
                ]
            },
            {
                id: 'type_inhab_universe',
                section: 'Foundations — Terms & Types',
                title: 'The Universe Type',
                codename: 'inhabit_type',
                goalKind: 'type',
                goalType: 'Type',
                goal: '? : Type',
                potionInfo: 'Types themselves are terms! Prop has type Type, so you can drag Prop directly from the Types row into a goal asking for Type.',
                hint: 'Drag Prop (whose type bar reads Type) from the Types row into the goal slot.',
                assumptions: [],
                terms: [],
                types: [
                    { expr: 'Prop', type: 'Type' }
                ],
                lexiconTerms: [
                    { expr: 'True', type: 'Prop' },
                    { expr: 'False', type: 'Prop' }
                ]
            },
            {
                id: 'type_inhab_bool',
                section: 'Inductive Types — Bool',
                title: 'Booleans',
                codename: 'inhabit_bool',
                goalKind: 'type',
                goalType: 'Bool',
                goal: '? : Bool',
                potionInfo: 'Bool is a new type (Bool : Type) with two canonical terms: true : Bool and false : Bool.',
                hint: 'Drag either true or false (terms of type Bool) into the goal slot.',
                assumptions: [],
                terms: [],
                types: [
                    { expr: 'Bool', type: 'Type' },
                    { expr: 'Prop', type: 'Type' }
                ],
                lexiconTerms: [
                    { expr: 'true', type: 'Bool' },
                    { expr: 'false', type: 'Bool' }
                ]
            },
            {
                id: 'd2_function_app',
                title: 'Function Application',
                goal: '? : B',          // (or goalType: 'B' depending on your data2.js field name)
                goalKind: 'type',
                goalType: 'B',
                hint: 'Cast Reformulate on f : A → B to open its input slot, then feed it x : A.',
                // If your levels start items on the workspace floor (or in the Lexicon):
                terms: [
                    { expr: 'f', type: 'A → B'},
                    { expr: 'x', type: 'A'}
                ],
                types: [
                    { expr: 'A', type: 'Type' },
                    { expr: 'B', type: 'Type' }
                ]
            },
            {
                id: 'function_app_two',
                title: 'Multivariable',
                goal: '? : C',          // (or goalType: 'B' depending on your data2.js field name)
                goalKind: 'type',
                goalType: 'C',
                hint: 'Cast Reformulate on f : A → B to open its input slot, then feed it x : A.',
                // If your levels start items on the workspace floor (or in the Lexicon):
                terms: [
                    { expr: 'f', type: 'A → (B → C)'},
                    { expr: 'x', type: 'A'},
                    { expr: 'y', type: 'B'}
                ],
                types: [
                    { expr: 'A', type: 'Type' },
                    { expr: 'B', type: 'Type' }
                ]
            },
            {
                id: 'id',
                title: 'Crafting Functions',
                goal: '? : A → A',          
                goalKind: 'type',
                goalType: 'A → A',
                terms: [],
                lexiconTerms: [],
                types: [
                    { expr: 'A', type: 'Type' }
                ]
            },
            {
                id: 'comp',
                title: 'Composition',
                goal: '? : A → C',          
                goalKind: 'type',
                goalType: 'A → C',
                terms: [
                    { expr: 'f', type: 'A → B'},
                    { expr: 'g', type: 'B → C'}
                ],
                types: [
                    { expr: 'A', type: 'Type' },
                    { expr: 'B', type: 'Type' },
                    { expr: 'C', type: 'Type' }
                ]
            }
        ]
    };

    if (typeof DATA !== 'undefined') {
        DATA.DUNGEON2_LEVELS = window.DUNGEON2_DATA.LEVELS;
        if (typeof DATA.registerDungeon === 'function') {
            DATA.registerDungeon({
                id: 2,
                title: 'Dungeon 2: Dependent Types',
                shortTitle: 'Ch. 2: Types',
                cssClass: 'dungeon-2',
                levels: window.DUNGEON2_DATA.LEVELS,
                spells: window.DUNGEON2_DATA.SPELLS
            });
        } else {
            Object.assign(DATA.SPELLS, window.DUNGEON2_DATA.SPELLS);
        }
    }
})();