/**
 * Dungeon 1: Propositional Logic — Awakening Story Modal
 */
Object.assign(View, {
    showLevel1IntroModal() {
        const container = document.getElementById('gameContainer');
        if (!container || Model.state.hasShownLevel1Intro) return;
        Model.state.hasShownLevel1Intro = true;

        const modal = document.createElement('div');
        modal.className = 'story-intro-modal';
        modal.id = 'storyIntroModal';
        modal.innerHTML = `
            <div class="story-intro-title">✦ Awakening ✦</div>
            <p class="story-intro-body">
                After a frightful dream, you wake up on the stony floor of a mysterious dungeon.
                To find your way to the outside world, you must hold steady to the truth!
            </p>
            <button class="story-intro-btn" onclick="View.dismissStoryIntroModal()">Look Around</button>
        `;

        container.appendChild(modal);
    },

    dismissStoryIntroModal() {
        const modal = document.getElementById('storyIntroModal');
        if (modal) modal.remove();

        if (Model.state.currentLevelId === 'awakening' && (!Model.state.grimoireCollected || !Model.state.guideCollected)) {
            this.setHintById('awakening_dusty_books');
        }
    }
});
