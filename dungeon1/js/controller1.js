/**
 * Dungeon 1: Propositional Logic — Awakening Onboarding Pickups
 */
Object.assign(Controller, {
    maybeSpawnFloorWand() {
        if (Model.state.currentLevelId !== 'awakening') return;
        if (Model.state.grimoireCollected && Model.state.guideCollected && !Model.state.spellsCollected) {
            const desktop = document.getElementById('assumptionsColumn');
            if (desktop && !document.getElementById('floorWand')) {
                desktop.insertAdjacentHTML('beforeend', `
                    <div class="floor-wand pop-anim" id="floorWand" onclick="Controller.collectWand()" title="Pick up the Wand">
                        <span class="floor-grimoire-icon">🪄</span>
                    </div>
                `);
            }
            View.setHintById('awakening_wand_appeared');
        }
    },

    collectGrimoire() {
        if (Model.state.grimoireCollected) return;
        Model.state.grimoireCollected = true;

        const floorBook = document.getElementById('floorGrimoire');
        if (floorBook) floorBook.remove();

        const sidebar = document.getElementById('grimoireSidebar');
        if (sidebar) sidebar.classList.remove('locked');
        View.switchSidebarTab('grimoire');

        if (Model.state.currentLevelId === 'awakening') {
            if (!Model.state.guideCollected) {
                View.setHintById('awakening_grimoire_empty_other_book');
            } else if (!Model.state.spellsCollected) {
                this.maybeSpawnFloorWand();
            } else {
                View.setHintById('awakening_book_empty');
            }
        }
    },

    collectGuide({ animate = true } = {}) {
        if (Model.state.guideCollected) return;
        Model.state.guideCollected = true;

        const floorGuide = document.getElementById('floorGuide');
        if (floorGuide) floorGuide.remove();

        const sidebar = document.getElementById('grimoireSidebar');
        if (sidebar) sidebar.classList.remove('locked');

        const tabCodexBtn = document.getElementById('tabCodexBtn');
        if (tabCodexBtn) tabCodexBtn.classList.remove('hidden');
        View.switchSidebarTab('codex');

        if (Model.state.currentLevelId === 'awakening' && animate) {
            View.setHintById('awakening_guide_messages');
            setTimeout(() => {
                if (Model.state.currentLevelId !== 'awakening') return;
                this.unlockCodexEntries(
                    [
                        { id: 'exit_door' },
                        { id: 'true_meaning' }
                    ],
                    () => {
                        if (Model.state.currentLevelId !== 'awakening') return;
                        if (!Model.state.grimoireCollected) {
                            View.setHintById('awakening_other_book');
                        } else if (!Model.state.spellsCollected) {
                            this.maybeSpawnFloorWand();
                        } else {
                            View.setHintById('awakening_try_cast_spell');
                        }
                    }
                );
            }, 900);
        }
    },

    collectWand() {
        this.unlockSpellsBar();

        if (Model.state.currentLevelId === 'awakening') {
            const hasBooks = Model.state.grimoireCollected && Model.state.guideCollected;
            if (hasBooks) {
                View.clearHint();
                this.unlockCodexEntries(
                    [
                        { id: 'spells' },
                        { id: 'spell_craft' },
                        { id: 'true_prove', silent: true }
                    ],
                    () => {
                        if (Model.state.currentLevelId === 'awakening') {
                            View.setHintById('awakening_try_cast_spell');
                        }
                    }
                );
            } else {
                View.setHintById('awakening_dusty_books');
            }
        }
    }
});
