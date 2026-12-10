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
        clarify_biimplication: 'Cast Clarify, choose ?A ⇔ ?B := (?A → ?B) ∧ (?B → A) from DEFINITIONS, and click A ⇔ B to unfold it.'
    },

    CODEX: {},
    LEVEL_CODEX_UNLOCKS: {},
    HINTS: {},
    SPELLS: {},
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