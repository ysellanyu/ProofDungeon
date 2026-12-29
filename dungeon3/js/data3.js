/**
 * Dungeon 3: Euclidean Geometry — Data, Axioms & Levels
 */
Object.assign(DATA.SPELLS, {
    geo_raytrace: {
        name: 'ray-trace',
        icon: '⚡',
        hint: 'Fire a ray from one point to another on the geometry canvas to detect betweenness and coincidences',
        canCast: () => typeof Model3 !== 'undefined' && Model3.isActive(),
        cast: () => {}
    },
    geo_mirror: {
        name: 'mirror',
        icon: '🪞',
        hint: 'Pick two points A, B to reflect the canvas across their perpendicular bisector (swapping A and B onto traces A₀, B₀)',
        canCast: () => typeof Model3 !== 'undefined' && Model3.isActive(),
        cast: () => {}
    },
    geo_superpose: {
        name: 'superpose',
        icon: '🧲',
        hint: 'Click a congruence proposition in the tray to rigidly superpose its endpoints into equalities',
        canCast: () => typeof Model3 !== 'undefined' && Model3.isActive(),
        cast: () => {}
    },
    geo_transport: {
        name: 'transport',
        icon: '🌀',
        hint: 'Rigidly transport a figure onto target anchors (or move the Source Box into the Target Box inside Craft)',
        canCast: () => typeof Model3 !== 'undefined' && Model3.isActive(),
        cast: () => {}
    },
    geo_retrace: {
        name: 'retrace',
        icon: '⏪',
        hint: 'Inside a rigid-motion layer, click a moved point to replay the motion in reverse and spawn its trace',
        canCast: () => typeof Model3 !== 'undefined' && Model3.isActive()
            && typeof Controller3 !== 'undefined'
            && Boolean(Controller3.diveState?.transportLayer && Controller3.diveState.transportLayer.kind !== 'craft'),
        cast: () => {}
    }
});

DATA.registerDungeon({
    id: 3,
    title: 'Dungeon 3: Euclidean Geometry',
    shortTitle: 'Ch. 3',
    spells: ['incept', 'geo_raytrace', 'geo_mirror', 'geo_superpose', 'geo_transport', 'geo_retrace', 'focus', 'contradiction', 'clarify', 'split', 'record'],
    axioms: [],
    codex: {
        general: [
            {
                id: 'geo_canvas_dive',
                title: 'Canvas',
                body: 'The canvas at the top right corner of the room is where we can represent geometric facts using diagrams. It starts out empty, but <i>dive</i> into it and drag in facts from the outer room to draw them in the diagram. In the canvas you will also have access to certain geometric tools and spells. As you emerge from the canvas, you will carry with you any propositions which you\'ve proved in the process.'
            },
            {
                id: 'geo_rigid_drag',
                title: 'Constrained Rigid Dragging',
                body: 'In <b>Drag</b> mode, click points (or drag a selection box) to choose a rigid subset, then drag it while holding the remaining points fixed. Free subsets move smoothly in 2D; 1D constraints highlight the valid circle, ray, or segment locus; finite 0D configurations show clickable reflection targets, and fully locked points resist movement.'
            }
        ],
        symbols: [
            {
                id: 'geo_between',
                title: 'Betweenness (Between(A, B, C))',
                body: '<b>Between(A, B, C)</b> states that point <i>B</i> lies strictly between <i>A</i> and <i>C</i> along a straight line (so <i>A</i>, <i>B</i>, and <i>C</i> are distinct and collinear).'
            },
            {
                id: 'geo_congruence',
                title: 'Congruence (AB ≅ CD)',
                body: '<b>AB ≅ CD</b> means segment <i>AB</i> can be carried onto segment <i>CD</i> by a rigid motion (translation, rotation, or reflection) without stretching or shrinking.'
            },
            {
                id: 'geo_length',
                title: 'Segment Length (|AB|)',
                body: '<b>|AB|</b> denotes the length of segment <i>AB</i>. Congruent segments have equal length, any single point has zero length (<b>|AA| = 0</b>), and <b>Between(A, B, C)</b> yields <b>|AB| + |BC| = |AC|</b>.'
            }
        ],
        spells: [
            {
                id: 'geo_raytrace_spell',
                title: '⚡ Ray-Trace',
                body: 'Fire a ray from one point toward another on the canvas. Any point encountered strictly along the path certifies <b>Between(start, hit, end)</b>, and equidistant points on the same ray fuse into a point equality.'
            },
            {
                id: 'geo_craft_cong',
                title: '🔨 Craft (Congruence)',
                body: 'Cast <b>Craft</b> on a congruence goal <b>AB ≅ CD</b> inside the canvas. If the endpoints already coincide, it certifies immediately; otherwise it opens a two-box rigid-motion check where you transport the source segment onto the target.'
            },
            {
                id: 'geo_mirror_spell',
                title: '🪞 Mirror',
                body: 'Pick two points <i>A</i> and <i>B</i> on the canvas to enter a reflected inner layer across their perpendicular bisector, swapping <i>A</i> and <i>B</i> onto trace points <i>A₀, B₀</i>.'
            },
            {
                id: 'geo_superpose_spell',
                title: '🧲 Superpose',
                body: 'Click a congruence proposition (<b>AB ≅ CD</b>) in the canvas tray to enter an inner layer where a rigid motion fuses its endpoints (<b>A = C</b> and <b>B = D</b>) while leaving trace points behind.'
            },
            {
                id: 'geo_retrace_spell',
                title: '⏪ Retrace',
                body: 'Inside a rigid-motion layer (<b>Mirror</b>, <b>Superpose</b>, or <b>Transport</b>), click a moved point to replay the motion in reverse and inspect its trace.'
            },
            {
                id: 'geo_transport_spell',
                title: '🌀 Transport',
                body: 'Select a rigid subset of points on the canvas, map an anchor onto a target point (with optional ray alignment or reflection), and enter the Transport layer to derive coincidences and emerge with invariant conclusions.'
            }
        ]
    },
    codexUnlocks: {
        btw_reverse: [
            { id: 'geo_canvas_dive' },
            { id: 'geo_between' },
            { id: 'geo_raytrace_spell' }
        ],
        btw_extend: [
            { id: 'geo_rigid_drag' }
        ],
        geo_cong_refl: [
            { id: 'geo_congruence' },
            { id: 'geo_craft_cong' }
        ],
        geo_cong_flip: [
            { id: 'geo_mirror_spell' }
        ],
        geo_cong_symm: [
            { id: 'geo_superpose_spell' },
            { id: 'geo_retrace_spell' }
        ],
        geo_zero_congruence: [
            { id: 'geo_transport_spell' },
            { id: 'geo_length' }
        ]
    },
    potions: {
        seg_add: {
            dungeon: 3,
            isAxiom: true,
            codename: 'Segment Addition',
            title: 'Axiom: Segment Addition',
            info: 'If B lies between A and C, the lengths |AB| and |BC| sum to |AC|.',
            premises: [
                { kind: 'geo_between', a: 'A', b: 'B', c: 'C' }
            ],
            conclusion: {
                kind: 'geo_len_eq',
                left: {
                    kind: 'geo_add',
                    left: { kind: 'geo_seg', a: 'A', b: 'B' },
                    right: { kind: 'geo_seg', a: 'B', b: 'C' }
                },
                right: { kind: 'geo_seg', a: 'A', b: 'C' }
            }
        },
        len_zero: {
            dungeon: 3,
            isAxiom: true,
            codename: 'Zero Length',
            title: 'Axiom: Zero Segment Length',
            info: 'The distance from any point to itself is 0. Drag a Point chip onto ?A.',
            premises: [],
            conclusion: {
                kind: 'geo_len_eq',
                left: { kind: 'geo_seg', a: 'A', b: 'A' },
                right: { kind: 'geo_zero' }
            }
        }
    },
    levels: [
        // Section 1: betweenness 

        {
            id: 'btw_reverse',
            title: 'Reverse Ray',
            locals: [
                { expr: 'A', type: 'Point' },
                { expr: 'B', type: 'Point' },
                { expr: 'C', type: 'Point' }
            ],
            assumptions: ['Between(A, B, C)'],
            goal: 'Between(C, B, A)',
            hint: 'Dive into the canvas in order to use your new geometric spell.'
        },
        {
            id: 'btw_extend',
            title: 'Extend',
            locals: [
                { expr: 'A', type: 'Point' },
                { expr: 'B', type: 'Point' },
                { expr: 'C', type: 'Point' },
                { expr: 'D', type: 'Point' }
            ],
            assumptions: ['Between(A, B, C)','Between(B,C,D)'],
            goal: 'Between(A, B , D) ∧ Between(A, C, D)',
            hint: 'Let\'s see what else our spell can do.'
        },
        {
            id: 'multichain',
            title: 'Long Chain',
            locals: [
                { expr: 'A', type: 'Point' },
                { expr: 'B', type: 'Point' },
                { expr: 'C', type: 'Point' },
                { expr: 'D', type: 'Point' },
                { expr: 'E', type: 'Point' }
            ],
            assumptions: ['Between(A, B, C)', 'Between(B, C, D)', 'Between(C, D, E)'],
            goal: 'Between(A, B, E)',
            hint: 'Uh oh, our spell is disabled.',
            spellLimits: {geo_raytrace : 0}
        },
        {
            id: 'btw_refine',
            title: 'Refine',
            locals: [
                { expr: 'A', type: 'Point' },
                { expr: 'B', type: 'Point' },
                { expr: 'C', type: 'Point' },
                { expr: 'D', type: 'Point' }
            ],
            assumptions: ['Between(A, C, E)'],
            goal: '(Between(A, B, C) → Between(A,B,E)) ∧ (Between (C, D, E) → Between (A, D, E))',
            hint: 'Uh oh, our spell is limited.',
            spellLimits: {geo_raytrace : 1}
        },
        {
            id: 'btw_cut',
            title: 'Cut',
            locals: [
                { expr: 'A', type: 'Point' },
                { expr: 'B', type: 'Point' },
                { expr: 'C', type: 'Point' },
                { expr: 'D', type: 'Point' },
                { expr: 'D', type: 'Point' }
            ],
            assumptions: ['Between(A, C, E)'],
            goal: '(Between(A, B, C) → Between(B,C,E)) ∧ (Between (C, D, E) → Between (A, C, D))',
            spellLimits: {geo_raytrace : 1}
        },
        {
            id: 'btw_cut_twice',
            title: 'Cut Take 2',
            locals: [
                { expr: 'A', type: 'Point' },
                { expr: 'B', type: 'Point' },
                { expr: 'C', type: 'Point' },
                { expr: 'D', type: 'Point' },
                { expr: 'E', type: 'Point'}
            ],
            assumptions: ['Between(A, C, E)', 'Between(A, B, C)', 'Between(C, D, E)'],
            goal: 'Between(B, C, D)',
            spellLimits: {geo_raytrace : 0}
        },
        /* {
            id: 'geo_segment_flip',
            title: 'Segment Flip',
            locals: [
                { expr: 'A', type: 'Point' },
                { expr: 'B', type: 'Point' },
                { expr: 'C', type: 'Point' }
            ],
            assumptions: ['OnSegment(B, A, C)'],
            goal: 'OnSegment(B, C, A)',
            unlockSpells: ['clarify', 'split'],
            hint: 'Cast Clarify on OnSegment(B, A, C) and on the Goal, then Split into cases.'
        }, */

        // Section 2: congruence (and distance)
        
        // Section 3: incidence

        // Section 4: circles

        // Section 5: angles (and their congruence)

        // Section 6: triangles (and polygons?)
        {
            id: 'geo_cong_refl',
            title: 'Congruence Reflexivity',
            locals: [
                { expr: 'A', type: 'Point' },
                { expr: 'B', type: 'Point' }
            ],
            assumptions: [],
            goal: 'AB ≅ AB',
            hint: 'Dive in, instantiate Point A and Point B, then use Craft ≅ (Identity Craft) to certify AB ≅ AB immediately.'
        },
        {
            id: 'geo_cong_flip',
            title: 'Segment Reversal',
            locals: [
                { expr: 'A', type: 'Point' },
                { expr: 'B', type: 'Point' }
            ],
            assumptions: [],
            goal: 'AB ≅ BA',
            hint: 'Dive in, instantiate Point A and Point B, cast Mirror on A and B to reflect across their perpendicular bisector, then cast Craft on AB ≅ BA and Emerge.'
        },
        {
            id: 'geo_cong_symm',
            title: 'Congruence Symmetry',
            locals: [
                { expr: 'A', type: 'Point' },
                { expr: 'B', type: 'Point' },
                { expr: 'C', type: 'Point' },
                { expr: 'D', type: 'Point' }
            ],
            assumptions: ['AB ≅ CD'],
            goal: 'CD ≅ AB',
            hint: 'Dive in, use Superpose on AB ≅ CD to fuse A = C and B = D, cast Craft ≅ on CD ≅ AB, then Emerge.'
        },
        {
            id: 'geo_cong_trans',
            title: 'Congruence Transitivity',
            locals: [
                { expr: 'A', type: 'Point' },
                { expr: 'B', type: 'Point' },
                { expr: 'C', type: 'Point' },
                { expr: 'D', type: 'Point' },
                { expr: 'E', type: 'Point' },
                { expr: 'F', type: 'Point' }
            ],
            assumptions: ['AB ≅ CD', 'CD ≅ EF'],
            goal: 'AB ≅ EF',
            hint: 'Dive in, Superpose AB ≅ CD, then chain a second Superpose on CD ≅ EF so A = C = E and B = D = F. Cast Craft ≅ on AB ≅ EF, then Emerge through both layers.'
        },
        
        {
            id: 'geo_zero_congruence',
            title: 'Zero Congruence',
            locals: [
                { expr: 'P', type: 'Point' },
                { expr: 'Q', type: 'Point' }
            ],
            assumptions: [],
            goal: '|PP| = |QQ|',
            unlockAxiom: 'len_zero',
            hint: 'Dive in, instantiate Point P and Point Q, use Transport to select {P} and map P -> Q, enter the Transport layer, then Emerge with |PP| = |QQ|.'
        },
        {
            id: 'geo_concat_congruence',
            title: 'Concatenation Congruence',
            locals: [
                { expr: 'A', type: 'Point' },
                { expr: 'B', type: 'Point' },
                { expr: 'C', type: 'Point' },
                { expr: 'D', type: 'Point' },
                { expr: 'E', type: 'Point' },
                { expr: 'F', type: 'Point' }
            ],
            assumptions: ['Between(A, B, C)', 'Between(D, E, F)', '|AB| = |DE|', '|BC| = |EF|'],
            goal: '|AC| = |DF|',
            unlockAxiom: 'seg_add',
            hint: 'Dive in, instantiate both chains and length equalities, Transport S = {A, B, C} onto D -> E, enter the Transport layer, use Ray-Trace to prove B = E and C = F, then Emerge with |AC| = |DF|.'
        }
    ]
});
