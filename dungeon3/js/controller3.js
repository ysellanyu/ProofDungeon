/**
 * Dungeon 3: Euclidean Geometry — Controller Extensions
 */
const Controller3 = {
    draggedPoint: null,
    INHERITED_SPELLS: ['incept', 'geo_raytrace', 'geo_mirror', 'geo_superpose', 'geo_transport', 'geo_retrace', 'focus', 'contradiction', 'clarify', 'split', 'record'],
    GEO_SPELL_TO_TOOL: {
        geo_raytrace: 'raytrace',
        geo_mirror: 'mirror',
        geo_superpose: 'superpose',
        geo_transport: 'transport',
        geo_retrace: 'retrace',
        incept: 'craft'
    },
    TOOL_TO_GEO_SPELL: {
        raytrace: 'geo_raytrace',
        mirror: 'geo_mirror',
        superpose: 'geo_superpose',
        transport: 'geo_transport',
        retrace: 'geo_retrace',
        craft: 'incept'
    },
    AXIOM_IDS: [],

    init() {
        if (this._initialized) return;
        this._initialized = true;
        // Guarantee Dungeon 1.5 hooks install first so Model3 chains cleanly onto them
        if (typeof Model1_5 !== 'undefined') Model1_5.init();
        Model3.init();
        View3.init();
        this.installControllerHooks();
    },

    unlockDungeon3Axioms() {
        const levels = DATA.DUNGEONS?.[3]?.levels || DATA.LEVELS || [];
        const curIdx = levels.findIndex(l => l.id === Model.state.currentLevelId);
        const earned = new Set(this.AXIOM_IDS);
        levels.forEach((lvl, idx) => {
            if (lvl.unlockAxiom && (idx < curIdx || Model.state.debugUnlockAll)) {
                earned.add(lvl.unlockAxiom);
            }
        });
        earned.forEach(potionId => {
            if (DATA.POTIONS?.[potionId]) {
                Model.state.unlockedPotions.add(potionId);
                Model.state.activePotions.add(potionId);
            }
        });
        Model.state.activePotionFolder = 3;
        document.getElementById('grimoireEmpty')?.classList.add('hidden');
        View.renderGrimoireFolders();
    },

    prepareDungeon3Level() {
        Model.state.hasShownLevel1Intro = true;
        Model.state.grimoireCollected = true;
        Model.state.guideCollected = true;
        Model.state.spellsCollected = true;

        document.getElementById('grimoireSidebar')?.classList.remove('locked');
        document.getElementById('grimoireBox')?.classList.remove('locked');
        document.getElementById('grimoireEmpty')?.classList.add('hidden');
        document.getElementById('spellsBar')?.classList.remove('locked');

        const spells = DATA.DUNGEONS?.[3]?.spells || this.INHERITED_SPELLS;
        spells.forEach(id => {
            if (DATA.SPELLS?.[id]) Controller.addSpellToBar(id);
        });

        // Unlock Dungeon 3 core axioms in the Grimoire
        const axioms = DATA.DUNGEONS?.[3]?.axioms || [];
        axioms.forEach(potionId => {
            if (DATA.POTIONS?.[potionId]) {
                Model.state.unlockedPotions.add(potionId);
                Model.state.activePotions.add(potionId);
            }
        });
        Model.state.activePotionFolder = 3;
        View.renderGrimoireFolders();
    },

    dragPointChip(ev, ptName) {
        ev.stopPropagation();
        this.draggedPoint = ptName;
        Controller.draggedDesktopEl = null;
        if (ev.dataTransfer) {
            ev.dataTransfer.effectAllowed = 'copy';
            ev.dataTransfer.setData('type', 'geo-point');
            ev.dataTransfer.setData('text/plain', ptName);
        }
    },

    endPointDrag() {
        this.draggedPoint = null;
        document.querySelectorAll('.geo-point-drop-hover').forEach(el => el.classList.remove('geo-point-drop-hover'));
    },

    allowPointDrop(ev) {
        if (!this.draggedPoint && !ev.dataTransfer?.types?.includes?.('type')) return;
        ev.preventDefault();
        ev.stopPropagation();
        ev.currentTarget.classList.add('geo-point-drop-hover');
    },

    dropPointOnConclusionVar(ev, varName) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.currentTarget.classList.remove('geo-point-drop-hover');

        const ptName = ev.dataTransfer?.getData('text/plain') || this.draggedPoint;
        this.draggedPoint = null;
        if (!ptName || !Model3.isPointName(ptName)) return;

        const def = DATA.POTIONS[Model.state.activeDeployedPotion];
        if (!def) return;

        if (!Model.unifyVariables({ [varName]: ptName })) {
            Controller.triggerPotionError?.();
            return;
        }

        View.clearHint?.();
        View.renderPotionBindings();
        if (typeof Controller.tryCompleteDeployedPotion === 'function') {
            Controller.tryCompleteDeployedPotion(def);
        }
    },

    dropPointOnGoal(ev) {
        const dragType = ev.dataTransfer?.getData('type');
        const ptName = (dragType === 'geo-point' ? ev.dataTransfer?.getData('text/plain') : null) || this.draggedPoint;
        if (!ptName) return;

        ev.preventDefault();
        ev.stopPropagation();
        this.draggedPoint = null;

        const goalAst = Model.parseExpr(Model.state.currentGoalAst || Model.state.currentGoal);
        if (goalAst?.kind === 'geo_point_eq' && goalAst.left === goalAst.right && goalAst.left === ptName) {
            const created = Controller.spawnExpression(goalAst, { derived: true });
            if (created) View.spawnBrewBubbles(created);
            View.updateSpellAvailability();
            Controller.checkGoalSatisfied();
        }
    },

    craftReflexivePointEq(branchIdx = null, overrideGoal = null) {
        const targetGoal = overrideGoal || Model.state.currentGoal;
        const ast = Model.parseExpr(targetGoal);
        if (!ast || !Model3.isReflexivePointEq(ast)) return false;

        Model.recordSpellUse('incept');
        const targetDesk = branchIdx !== null ? document.getElementById(`assumptionsColumn-${branchIdx}`) : null;
        const created = Controller.spawnExpression(ast, targetDesk ? { desktop: targetDesk, derived: true } : { derived: true });
        if (created) View.spawnBrewBubbles(created);
        View.updateSpellAvailability();
        Controller.checkGoalSatisfied();
        return true;
    },

    draggedFloorCardId: null,
    draggedBasketCardId: null,

    allowFloorCardDrop(ev, targetId) {
        if (!Model3.isActive()) return;
        const srcId = Controller.draggedDesktopEl?.id || this.draggedFloorCardId;
        if (!srcId || srcId === targetId) return;
        const srcItem = Model.findItemById(srcId);
        const dstItem = Model.findItemById(targetId);
        if (!srcItem || !dstItem) return;
        const rewrites = Model3.rewriteFloorCardWithEquality(
            Model.parseExpr(srcItem.expr),
            Model.parseExpr(dstItem.expr)
        );
        if (!rewrites.length) return;
        ev.preventDefault();
        ev.stopPropagation();
        ev.currentTarget.classList.add('geo-point-drop-hover');
    },

    clearFloorCardDrop(ev) {
        ev.currentTarget.classList.remove('geo-point-drop-hover');
    },

    dropOnFloorCard(ev, targetId) {
        ev.currentTarget.classList.remove('geo-point-drop-hover');
        const srcId = Controller.draggedDesktopEl?.id || ev.dataTransfer?.getData('text/plain') || this.draggedFloorCardId;
        if (!srcId || srcId === targetId) return;
        const srcItem = Model.findItemById(srcId);
        const dstItem = Model.findItemById(targetId);
        if (!srcItem || !dstItem) return;

        const rewrites = Model3.rewriteFloorCardWithEquality(
            Model.parseExpr(srcItem.expr),
            Model.parseExpr(dstItem.expr)
        );
        if (!rewrites.length) return;

        ev.preventDefault();
        ev.stopPropagation();
        Controller.draggedDesktopEl = null;
        this.draggedFloorCardId = null;

        const goalStr = Model.formatExpr(Model.parseExpr(Model.state.currentGoalAst || Model.state.currentGoal));
        const chosen = rewrites.find(r => Model.formatExpr(r) === goalStr) || rewrites[0];
        const spawned = Controller.spawnExpression(chosen, { derived: true });
        if (spawned) View.spawnBrewBubbles?.(spawned);
        View3.mountOrUpdateBlueprint();
        Controller.checkGoalSatisfied?.();
    },

    diveState: null,

    isCurrentGoalOnFloor() {
        const goalAst = Model.parseExpr(Model.state.currentGoalAst || Model.state.currentGoal);
        if (!goalAst) return false;
        const goalStr = Model.formatExpr(goalAst);
        return (Model.getActiveItems() || []).some(it => Model.formatExpr(Model.parseExpr(it.expr)) === goalStr);
    },

    handleGeoCardClick(ev, itemId) {
        if (Model.state.armedSpell !== 'clarify') return;
        const item = Model.findItemById(itemId);
        if (!item) return;
        const clarified = Model.clarifyExpr(item.expr);
        if (!clarified) return;

        ev.stopPropagation();
        Controller.disarmSpell?.();
        View.clearHint?.();

        const spawned = Controller.spawnExpression(clarified);
        if (spawned) View.spawnBrewBubbles?.(spawned);
        View.updateSpellAvailability?.();
        Controller.checkGoalSatisfied?.();
        View3.mountOrUpdateBlueprint();
    },

    handleDiveClick() {
        this.openDiveMode();
    },

    freshCanvasPointName(ds) {
        const subs = ['\u2081', '\u2082', '\u2083', '\u2084', '\u2085', '\u2086', '\u2087', '\u2088', '\u2089'];
        const existing = new Set([
            ...Model3.getAvailablePoints(),
            ...(ds?.canvasItems || []).flatMap(it => {
                const a = Model.parseExpr(it.expr || it);
                if (!a) return [];
                if (a.kind === 'geo_between' || a.kind === 'geo_on_segment') return [a.a, a.b, a.c];
                if (a.kind === 'geo_same_ray') return [a.o, a.a, a.b];
                if (a.kind === 'geo_cong') return [a.a, a.b, a.c, a.d];
                if (a.kind === 'geo_point_eq') return [a.left, a.right];
                if (a.kind === 'geo_len_eq') {
                    const s = new Set();
                    Model3.getLenTermPatternVars(a.left, s);
                    Model3.getLenTermPatternVars(a.right, s);
                    return [...s];
                }
                return [];
            }),
            ...(ds?.explicitPoints || [])
        ]);
        for (let i = 0; i < 40; i++) {
            const suffix = i < subs.length ? subs[i] : `_${i + 1}`;
            const candidate = `P${suffix}`;
            if (!existing.has(candidate)) return candidate;
        }
        return `P_${Date.now() % 1000}`;
    },

    rebuildDiveGraph(preserveCoords = true) {
        const ds = this.diveState;
        if (!ds) return;
        const oldCoords = preserveCoords ? new Map(ds.coords) : new Map();

        const graph = Model3.buildOrderGraph(ds.canvasItems, {
            includeLocals: false,
            includeFreePoints: false,
            extraPoints: ds.explicitPoints
        });

        const bp = View3.computeBlueprintLayout(graph);
        const coords = new Map();
        const sSetMerge = ds.transportLayer?.movedPoints || new Set();
        bp.pos.forEach((p, rep) => {
            const members = graph.groups.get(rep) || [rep];
            const prevKey = members.find(m => !sSetMerge.has(m) && oldCoords.has(m))
                || members.find(m => oldCoords.has(m));
            if (prevKey) {
                coords.set(rep, { ...oldCoords.get(prevKey), free: p.free });
            } else {
                // If this new point sits between two already-placed chain neighbors, seed it at their midpoint
                let seeded = null;
                for (const chain of bp.chains) {
                    const idx = chain.indexOf(rep);
                    if (idx > 0 && idx < chain.length - 1) {
                        const pL = oldCoords.get(chain[idx - 1]);
                        const pR = oldCoords.get(chain[idx + 1]);
                        if (pL && pR) {
                            seeded = { x: (pL.x + pR.x) / 2, y: (pL.y + pR.y) / 2, free: p.free };
                            break;
                        }
                    }
                }
                if (seeded) {
                    coords.set(rep, seeded);
                } else {
                    const x = 110 + ((p.x - 28) / Math.max(1, bp.W - 56)) * (ds.W - 220);
                    const y = 85 + ((p.y - 24) / Math.max(1, bp.H - 48)) * (ds.H - 170);
                    coords.set(rep, { x, y, free: p.free });
                }
            }
        });

        ds.graph = graph;
        ds.chains = bp.chains;
        ds.coords = coords;
        if (!ds.transportLayer) {
            this.realizeGenericCanvas(ds, preserveCoords ? oldCoords : new Map());
        }
        this.applySameRayConstraints(ds, preserveCoords);
    },

    hashStr(str) {
        let h = 2166136261 >>> 0;
        for (let i = 0; i < str.length; i++) {
            h ^= str.charCodeAt(i);
            h = Math.imul(h, 16777619) >>> 0;
        }
        return h >>> 0;
    },

    realizeGenericCanvas(ds, oldCoords = new Map()) {
        if (!ds || !ds.graph || !ds.coords) return;
        const seed = ds.genericSeed || 0;
        const cong = Model3.buildCanvasCongruence(ds.canvasItems);
        const padX = 64, padY = 54;

        // 1. Assign distinct, well-separated pixel lengths to every length equivalence class
        const palette = [74, 138, 102, 168, 86, 152, 120, 62, 182, 110, 144, 92];
        const classLenMap = new Map();
        const usedLengths = [];

        const getClassLength = (clsKey) => {
            if (clsKey === cong.findLen('0')) return 0;
            if (classLenMap.has(clsKey)) return classLenMap.get(clsKey);
            const h = this.hashStr(`${seed}|len|${clsKey}`);
            // Try palette entries first, ensuring >= 20px separation from all other active classes
            let chosen = null;
            for (let k = 0; k < palette.length; k++) {
                const cand = palette[(h + k) % palette.length];
                if (usedLengths.every(l => Math.abs(l - cand) >= 20)) {
                    chosen = cand;
                    break;
                }
            }
            if (chosen === null) {
                chosen = 66 + ((h % 11) * 11);
            }
            classLenMap.set(clsKey, chosen);
            usedLengths.push(chosen);
            return chosen;
        };

        // Precompute raw edge lengths for every Between chain
        const chainSpecs = ds.chains.map((chain, ci) => {
            const edgeLens = [];
            const edgeClasses = [];
            for (let i = 0; i < chain.length - 1; i++) {
                const u = (ds.graph.groups.get(chain[i]) || [chain[i]])[0];
                const v = (ds.graph.groups.get(chain[i + 1]) || [chain[i + 1]])[0];
                const cls = cong.findLen(cong.canonLenKey({ kind: 'geo_seg', a: u, b: v }));
                edgeClasses.push(cls);
                edgeLens.push(getClassLength(cls));
            }
            const total = edgeLens.reduce((a, b) => a + b, 0);
            return { chain, ci, edgeLens, edgeClasses, total };
        });

        // Uniform global scale if any chain would overflow the canvas width (preserves all length equalities)
        const maxTotal = Math.max(1, ...chainSpecs.map(s => s.total));
        const maxAllowedSpan = ds.W - padX * 2 - 40;
        const globalScale = maxTotal > maxAllowedSpan ? (maxAllowedSpan / maxTotal) : 1;

        // Resolve existing coordinates across merged point equivalence classes
        const getOldPos = (rep) => {
            if (oldCoords.has(rep)) return oldCoords.get(rep);
            const members = ds.graph.groups.get(rep) || [];
            for (const m of members) {
                if (oldCoords.has(m)) return oldCoords.get(m);
            }
            return null;
        };

        const clampPtsToCanvas = (pts) => {
            if (!pts.length) return pts;
            let scaled = pts.map(p => ({ x: p.x, y: p.y }));
            let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
            scaled.forEach(p => {
                if (p.x < minX) minX = p.x;
                if (p.x > maxX) maxX = p.x;
                if (p.y < minY) minY = p.y;
                if (p.y > maxY) maxY = p.y;
            });
            const availW = Math.max(40, ds.W - padX * 2);
            const availH = Math.max(40, ds.H - padY * 2);
            const spanX = maxX - minX;
            const spanY = maxY - minY;
            let fitScale = 1;
            if (spanX > availW && spanX > 0) fitScale = Math.min(fitScale, availW / spanX);
            if (spanY > availH && spanY > 0) fitScale = Math.min(fitScale, availH / spanY);
            if (fitScale < 1) {
                const cx = (minX + maxX) * 0.5;
                const cy = (minY + maxY) * 0.5;
                scaled = scaled.map(p => ({
                    x: cx + (p.x - cx) * fitScale,
                    y: cy + (p.y - cy) * fitScale
                }));
                minX = Infinity; maxX = -Infinity; minY = Infinity; maxY = -Infinity;
                scaled.forEach(p => {
                    if (p.x < minX) minX = p.x;
                    if (p.x > maxX) maxX = p.x;
                    if (p.y < minY) minY = p.y;
                    if (p.y > maxY) maxY = p.y;
                });
            }
            let dx = 0, dy = 0;
            if (minX < padX) dx = padX - minX;
            else if (maxX > ds.W - padX) dx = (ds.W - padX) - maxX;
            if (minY < padY) dy = padY - minY;
            else if (maxY > ds.H - padY) dy = (ds.H - padY) - maxY;
            return (dx !== 0 || dy !== 0)
                ? scaled.map(p => ({ x: p.x + dx, y: p.y + dy }))
                : scaled;
        };

        const maxRayDistInBox = (origin, ux, uy) => {
            let sMax = Infinity;
            if (ux > 1e-6) sMax = Math.min(sMax, (ds.W - padX - origin.x) / ux);
            else if (ux < -1e-6) sMax = Math.min(sMax, (padX - origin.x) / ux);
            if (uy > 1e-6) sMax = Math.min(sMax, (ds.H - padY - origin.y) / uy);
            else if (uy < -1e-6) sMax = Math.min(sMax, (padY - origin.y) / uy);
            return Number.isFinite(sMax) ? sMax : 0;
        };

        // 2. Lay out each chain while preserving any already-placed points/segments
        const baseAngles = [-0.19, 0.23, -0.34, 0.35, -0.09, 0.14];
        const usedAngles = [];

        const pickFreshAngle = (chain, idx) => {
            let angle = null;
            const h = this.hashStr(`${seed}|ang|${chain.join(',')}`);
            for (let k = 0; k < baseAngles.length; k++) {
                const jitter = (((h >>> 4) % 9) - 4) * 0.015;
                const cand = baseAngles[(idx + seed + k) % baseAngles.length] + jitter;
                const tooParallel = usedAngles.some(a => {
                    const d = Math.abs(Math.atan2(Math.sin(cand - a), Math.cos(cand - a)));
                    return Math.min(d, Math.abs(Math.PI - d)) < 0.21;
                });
                if (!tooParallel) {
                    angle = cand;
                    break;
                }
            }
            return angle === null ? baseAngles[idx % baseAngles.length] : angle;
        };

        chainSpecs.forEach((spec, idx) => {
            const { chain, edgeLens, edgeClasses } = spec;
            if (!chain.length) return;

            const scaledLens = edgeLens.map(l => l * globalScale);
            const allKnown = [];
            chain.forEach((rep, i) => {
                const op = getOldPos(rep);
                if (op) allKnown.push({ i, rep, pos: op });
            });
            // Prefer already-constrained points (!free) over unconstrained free points so
            // pre-dropped free points snap onto an existing ray rather than rotating it.
            const anchoredKnown = allKnown.filter(k => !k.pos.free);
            const known = anchoredKnown.length >= 2 ? anchoredKnown : allKnown;

            // Reuse existing pixel lengths for congruent edges already drawn in this chain
            const anchoredClassLen = new Map();
            for (let m = 0; m < known.length - 1; m++) {
                if (known[m + 1].i === known[m].i + 1) {
                    const d = Math.hypot(
                        known[m + 1].pos.x - known[m].pos.x,
                        known[m + 1].pos.y - known[m].pos.y
                    );
                    if (d > 8) anchoredClassLen.set(edgeClasses[known[m].i], d);
                }
            }
            const effectiveLens = scaledLens.map((l, ei) =>
                anchoredClassLen.has(edgeClasses[ei]) ? anchoredClassLen.get(edgeClasses[ei]) : l
            );

            // Case A: 2+ points of this chain already exist — preserve their exact geometry
            if (known.length >= 2) {
                const first = known[0];
                const last = known[known.length - 1];
                const fdx = last.pos.x - first.pos.x;
                const fdy = last.pos.y - first.pos.y;
                const fdist = Math.hypot(fdx, fdy);

                if (fdist > 8) {
                    const ux = fdx / fdist;
                    const uy = fdy / fdist;
                    usedAngles.push(Math.atan2(uy, ux));

                    const proj = known.map(k => ({
                        ...k,
                        s: (k.pos.x - first.pos.x) * ux + (k.pos.y - first.pos.y) * uy,
                        perp: Math.abs((k.pos.x - first.pos.x) * uy - (k.pos.y - first.pos.y) * ux)
                    }));

                    const alreadyCollinearOrdered =
                        proj.every(p => p.perp < 4) &&
                        proj.every((p, m) => m === 0 || (p.s - proj[m - 1].s) >= 14);

                    if (alreadyCollinearOrdered) {
                        const sArr = new Array(chain.length).fill(null);
                        proj.forEach(p => { sArr[p.i] = p.s; });

                        // Interpolate newly inserted interior points between consecutive known anchors
                        for (let m = 0; m < proj.length - 1; m++) {
                            const iL = proj[m].i;
                            const iR = proj[m + 1].i;
                            if (iR - iL > 1) {
                                const spanS = sArr[iR] - sArr[iL];
                                let wSum = 0;
                                for (let e = iL; e < iR; e++) wSum += Math.max(1, effectiveLens[e]);
                                let acc = 0;
                                for (let e = iL; e < iR - 1; e++) {
                                    acc += Math.max(1, effectiveLens[e]);
                                    sArr[e + 1] = sArr[iL] + spanS * (acc / wSum);
                                }
                            }
                        }

                        // Extrapolate extensions past the last known anchor, fitting inside the
                        // remaining ray room so existing anchors (e.g. A, B, C) do not drift
                        let forwardFits = true;
                        if (last.i < chain.length - 1) {
                            let wantForward = 0;
                            for (let i = last.i; i < chain.length - 1; i++) wantForward += effectiveLens[i];
                            const sMax = maxRayDistInBox(first.pos, ux, uy);
                            const roomForward = sMax - sArr[last.i];
                            if (roomForward >= 24) {
                                const fScale = wantForward > roomForward ? (roomForward / wantForward) : 1;
                                for (let i = last.i + 1; i < chain.length; i++) {
                                    sArr[i] = sArr[i - 1] + effectiveLens[i - 1] * fScale;
                                }
                            } else {
                                forwardFits = false;
                                for (let i = last.i + 1; i < chain.length; i++) {
                                    sArr[i] = sArr[i - 1] + effectiveLens[i - 1];
                                }
                            }
                        }

                        // Extrapolate extensions before the first known anchor
                        let backwardFits = true;
                        if (first.i > 0) {
                            let wantBackward = 0;
                            for (let i = 0; i < first.i; i++) wantBackward += effectiveLens[i];
                            const sMin = -maxRayDistInBox(first.pos, -ux, -uy);
                            const roomBackward = sArr[first.i] - sMin;
                            if (roomBackward >= 24) {
                                const bScale = wantBackward > roomBackward ? (roomBackward / wantBackward) : 1;
                                for (let i = first.i - 1; i >= 0; i--) {
                                    sArr[i] = sArr[i + 1] - effectiveLens[i] * bScale;
                                }
                            } else {
                                backwardFits = false;
                                for (let i = first.i - 1; i >= 0; i--) {
                                    sArr[i] = sArr[i + 1] - effectiveLens[i];
                                }
                            }
                        }

                        const rawPts = sArr.map(sVal => ({
                            x: first.pos.x + ux * sVal,
                            y: first.pos.y + uy * sVal
                        }));
                        const needsClamp = !forwardFits || !backwardFits || rawPts.some(
                            p => p.x < padX - 0.5 || p.x > ds.W - padX + 0.5 || p.y < padY - 0.5 || p.y > ds.H - padY + 0.5
                        );
                        const finalPts = needsClamp ? clampPtsToCanvas(rawPts) : rawPts;
                        chain.forEach((rep, i) => {
                            ds.coords.set(rep, { x: finalPts[i].x, y: finalPts[i].y, free: false });
                        });
                        return;
                    }

                    // Known points were not yet collinear: anchor at first.pos along (first -> last)
                    const off = [0];
                    for (let i = 0; i < effectiveLens.length; i++) off.push(off[i] + effectiveLens[i]);
                    const rawPts = chain.map((_, i) => ({
                        x: first.pos.x + ux * (off[i] - off[first.i]),
                        y: first.pos.y + uy * (off[i] - off[first.i])
                    }));
                    const finalPts = clampPtsToCanvas(rawPts);
                    chain.forEach((rep, i) => {
                        ds.coords.set(rep, { x: finalPts[i].x, y: finalPts[i].y, free: false });
                    });
                    return;
                }
            }

            // Case B: Exactly 1 point of this chain already exists — anchor directly on it
            if (known.length === 1) {
                const anchor = known[0];
                const angle = pickFreshAngle(chain, idx);
                usedAngles.push(angle);
                const ux = Math.cos(angle), uy = Math.sin(angle);
                const off = [0];
                for (let i = 0; i < effectiveLens.length; i++) off.push(off[i] + effectiveLens[i]);
                const rawPts = chain.map((_, i) => ({
                    x: anchor.pos.x + ux * (off[i] - off[anchor.i]),
                    y: anchor.pos.y + uy * (off[i] - off[anchor.i])
                }));
                const finalPts = clampPtsToCanvas(rawPts);
                chain.forEach((rep, i) => {
                    ds.coords.set(rep, { x: finalPts[i].x, y: finalPts[i].y, free: false });
                });
                return;
            }

            // Case C: Brand-new chain — place at a fresh non-parallel angle
            const angle = pickFreshAngle(chain, idx);
            usedAngles.push(angle);

            const span = effectiveLens.reduce((a, b) => a + b, 0);
            const ux = Math.cos(angle), uy = Math.sin(angle);

            let cx = ds.W * 0.5 + (((this.hashStr(`${seed}|cx|${chain[0]}`) % 5) - 2) * 14);
            let cy = chainSpecs.length === 1
                ? ds.H * 0.5
                : (92 + (idx / Math.max(1, chainSpecs.length - 1)) * (ds.H - 184));

            const halfDx = Math.abs(ux * span * 0.5);
            const halfDy = Math.abs(uy * span * 0.5);
            cx = Math.max(padX + halfDx, Math.min(ds.W - padX - halfDx, cx));
            cy = Math.max(padY + halfDy, Math.min(ds.H - padY - halfDy, cy));

            let x = cx - ux * span * 0.5;
            let y = cy - uy * span * 0.5;
            chain.forEach((rep, i) => {
                ds.coords.set(rep, { x, y, free: false });
                if (i < effectiveLens.length) {
                    x += ux * effectiveLens[i];
                    y += uy * effectiveLens[i];
                }
            });
        });

        // 3. Place free points in general position (never collinear with any pair of existing points,
        //    never equidistant/midpoint by accident)
        const placedReps = [];
        ds.coords.forEach((pos, rep) => {
            if (!pos.free) placedReps.push(rep);
        });

        const freeReps = [...ds.coords.entries()]
            .filter(([, pos]) => pos.free)
            .map(([rep]) => rep);

        const isWellPlaced = (pt, others) => {
            if (others.some(o => Math.hypot(pt.x - o.x, pt.y - o.y) < 48)) return false;
            for (let i = 0; i < others.length; i++) {
                for (let j = i + 1; j < others.length; j++) {
                    const a = others[i], b = others[j];
                    const len = Math.hypot(b.x - a.x, b.y - a.y);
                    if (len < 1) continue;
                    const perp = Math.abs((b.x - a.x) * (a.y - pt.y) - (a.x - pt.x) * (b.y - a.y)) / len;
                    if (perp < 28) return false;
                }
            }
            return true;
        };

        freeReps.forEach((rep) => {
            const existingPts = placedReps.map(r => ds.coords.get(r)).filter(Boolean);
            const prevFree = getOldPos(rep);
            if (prevFree) {
                const overlaps = existingPts.some(o => Math.hypot(prevFree.x - o.x, prevFree.y - o.y) < 16);
                if (!overlaps) {
                    ds.coords.set(rep, { x: prevFree.x, y: prevFree.y, free: true });
                    placedReps.push(rep);
                    return;
                }
            }

            // Sample deterministic candidates and pick the most general-position location
            let bestPt = { x: ds.W * 0.5, y: ds.H * 0.5 };
            let bestScore = -Infinity;
            const h0 = this.hashStr(`${seed}|free|${rep}`);

            for (let k = 0; k < 84; k++) {
                const gx = (k % 12) + 0.5;
                const gy = Math.floor(k / 12) + 0.5;
                const jx = (((h0 + k * 37) % 19) - 9) * 2.1;
                const jy = (((h0 + k * 53) % 19) - 9) * 1.6;
                const cx = Math.max(padX + 10, Math.min(ds.W - padX - 10, padX + (gx / 12) * (ds.W - padX * 2) + jx));
                const cy = Math.max(padY + 6, Math.min(ds.H - padY - 6, padY + (gy / 7) * (ds.H - padY * 2) + jy));

                let minPtDist = 999;
                let minLineDist = 999;
                let minEqDiff = 999;

                for (let i = 0; i < existingPts.length; i++) {
                    const d1 = Math.hypot(cx - existingPts[i].x, cy - existingPts[i].y);
                    if (d1 < minPtDist) minPtDist = d1;
                    for (let j = i + 1; j < existingPts.length; j++) {
                        const a = existingPts[i], b = existingPts[j];
                        const len = Math.hypot(b.x - a.x, b.y - a.y);
                        if (len > 1) {
                            const perp = Math.abs((b.x - a.x) * (a.y - cy) - (a.x - cx) * (b.y - a.y)) / len;
                            if (perp < minLineDist) minLineDist = perp;
                        }
                        const d2 = Math.hypot(cx - b.x, cy - b.y);
                        const diff = Math.abs(d1 - d2);
                        if (diff < minEqDiff) minEqDiff = diff;
                    }
                }

                const ptPenalty = minPtDist < 54 ? (minPtDist - 54) * 6 : Math.min(minPtDist, 140) * 0.35;
                const linePenalty = minLineDist < 34 ? (minLineDist - 34) * 8 : Math.min(minLineDist, 110) * 0.9;
                const isoBonus = existingPts.length >= 2 ? Math.min(minEqDiff, 40) * 0.25 : 0;
                const centerBias = -Math.hypot(cx - ds.W * 0.5, cy - ds.H * 0.5) * 0.04;
                const score = ptPenalty + linePenalty + isoBonus + centerBias;

                if (score > bestScore) {
                    bestScore = score;
                    bestPt = { x: cx, y: cy };
                }
            }

            ds.coords.set(rep, { x: bestPt.x, y: bestPt.y, free: true });
            placedReps.push(rep);
        });

        // 4. Enforce non-chain segment length equalities & congruences (|PQ| = |AB| and AB ≅ CD)
        const segPairs = [];
        (ds.graph.lenEqs || []).forEach(eq => {
            if (eq.left?.kind === 'geo_seg' && eq.right?.kind === 'geo_seg') {
                segPairs.push([eq.left.a, eq.left.b, eq.right.a, eq.right.b]);
            }
        });
        (ds.graph.congs || []).forEach(cg => {
            segPairs.push([cg.a, cg.b, cg.c, cg.d]);
        });

        const adjustEndpoint = (pFixed, pMove, targetDist) => {
            const dx = pMove.x - pFixed.x, dy = pMove.y - pFixed.y;
            const cur = Math.hypot(dx, dy) || 1;
            let ux = dx / cur, uy = dy / cur;
            let nx = pFixed.x + ux * targetDist;
            let ny = pFixed.y + uy * targetDist;
            // If extending along (ux, uy) would clip the canvas wall, flip direction instead of shortening
            if (nx < padX || nx > ds.W - padX || ny < padY || ny > ds.H - padY) {
                const fx = pFixed.x - ux * targetDist;
                const fy = pFixed.y - uy * targetDist;
                if (fx >= padX && fx <= ds.W - padX && fy >= padY && fy <= ds.H - padY) {
                    nx = fx; ny = fy;
                }
            }
            pMove.x = Math.max(padX, Math.min(ds.W - padX, nx));
            pMove.y = Math.max(padY, Math.min(ds.H - padY, ny));
        };

        // First set every free congruent segment to its canonical class length
        const uniqueSegs = [];
        const seenSeg = new Set();
        segPairs.forEach(([a, b, c, d]) => {
            [[a, b], [c, d]].forEach(([u, v]) => {
                const ru = ds.graph.find(u), rv = ds.graph.find(v);
                if (ru === rv) return;
                const key = ru < rv ? `${ru}|${rv}` : `${rv}|${ru}`;
                if (!seenSeg.has(key)) {
                    seenSeg.add(key);
                    uniqueSegs.push([u, v, ru, rv]);
                }
            });
        });

        for (let iter = 0; iter < 10; iter++) {
            for (const [u, v, ru, rv] of uniqueSegs) {
                const pu = ds.coords.get(ru), pv = ds.coords.get(rv);
                if (!pu || !pv) continue;
                const cls = cong.findLen(cong.canonLenKey({ kind: 'geo_seg', a: u, b: v }));
                const targetLen = getClassLength(cls) * globalScale;
                if (targetLen <= 0) continue;
                const curLen = Math.hypot(pv.x - pu.x, pv.y - pu.y);
                if (Math.abs(curLen - targetLen) < 0.5) continue;
                if (pv.free) adjustEndpoint(pu, pv, targetLen);
                else if (pu.free) adjustEndpoint(pv, pu, targetLen);
            }
            for (const [a, b, c, d] of segPairs) {
                const ra1 = ds.graph.find(a), rb1 = ds.graph.find(b);
                const ra2 = ds.graph.find(c), rb2 = ds.graph.find(d);
                const pa1 = ds.coords.get(ra1), pb1 = ds.coords.get(rb1);
                const pa2 = ds.coords.get(ra2), pb2 = ds.coords.get(rb2);
                if (!pa1 || !pb1 || !pa2 || !pb2) continue;
                const d1 = Math.hypot(pb1.x - pa1.x, pb1.y - pa1.y);
                const d2 = Math.hypot(pb2.x - pa2.x, pb2.y - pa2.y);
                if (Math.abs(d1 - d2) < 0.5) continue;
                if (pb2.free) adjustEndpoint(pa2, pb2, d1);
                else if (pa2.free) adjustEndpoint(pb2, pa2, d1);
                else if (pb1.free) adjustEndpoint(pa1, pb1, d2);
                else if (pa1.free) adjustEndpoint(pb1, pa1, d2);
            }
        }
    },

    applySameRayConstraints(ds, preserveRadius = true) {
        if (!ds || !ds.graph || !ds.coords) return;
        const cong = Model3.buildCanvasCongruence(ds.canvasItems);
        const sSet = ds.transportLayer?.movedPoints || new Set();
        const isTransportedOnly = (rep) => {
            const members = ds.graph.groups.get(rep) || [rep];
            return members.some(m => sSet.has(m)) && !members.some(m => !sSet.has(m));
        };
        const hasStationaryMember = (rep) => (ds.graph.groups.get(rep) || [rep]).some(m => !sSet.has(m));

        ds.coords.forEach(c => { delete c.coincidentWith; });

        // First: any two distinct graph nodes that are already forced equal in the geometric closure
        // (e.g. B = E and C = F inside Transport) sit directly on top of one another
        const reps = [...ds.graph.groups.keys()];
        for (let i = 0; i < reps.length; i++) {
            for (let j = i + 1; j < reps.length; j++) {
                const r1 = reps[i], r2 = reps[j];
                const n1 = (ds.graph.groups.get(r1) || [r1])[0];
                const n2 = (ds.graph.groups.get(r2) || [r2])[0];
                if (cong.findPt(n1) !== cong.findPt(n2)) continue;
                const p1 = ds.coords.get(r1), p2 = ds.coords.get(r2);
                if (!p1 || !p2) continue;
                // Snap the transported node onto the stationary node
                if (isTransportedOnly(r1) && !isTransportedOnly(r2)) {
                    p1.x = p2.x;
                    p1.y = p2.y;
                } else {
                    p2.x = p1.x;
                    p2.y = p1.y;
                }
                p1.coincidentWith = r2;
                p2.coincidentWith = r1;
            }
        }

        // Second: any remaining unforced SameRay points stay collinear along the exact same ray
        // at a distinct radius (so missing length assumptions visibly slide along the ray)
        const peersByOrigin = new Map();
        for (const entry of ds.graph.closedSameRays) {
            const [ro, ra, rb] = entry.split('|');
            if (ro === ra || ro === rb || ra === rb) continue;
            if (!peersByOrigin.has(ro)) peersByOrigin.set(ro, new Map());
            const m = peersByOrigin.get(ro);
            if (!m.has(ra)) m.set(ra, new Set());
            m.get(ra).add(rb);
        }

        const chainReps = new Set();
        (ds.chains || []).forEach(ch => ch.forEach(r => chainReps.add(r)));

        peersByOrigin.forEach((peerMap, ro) => {
            const po = ds.coords.get(ro);
            if (!po) return;
            peerMap.forEach((peers, ra) => {
                const pa = ds.coords.get(ra);
                if (!pa || pa.coincidentWith) return;
                if (!ds.transportLayer && chainReps.has(ra)) return;
                if (ds.transportLayer && !isTransportedOnly(ra)) return;

                const statPeers = [...peers].filter(rb => ds.coords.has(rb) && (!ds.transportLayer || hasStationaryMember(rb)));
                if (!statPeers.length) return;

                let tipRep = statPeers[0];
                let maxDist = -1;
                statPeers.forEach(rb => {
                    const pb = ds.coords.get(rb);
                    const d = Math.hypot(pb.x - po.x, pb.y - po.y);
                    if (d > maxDist) { maxDist = d; tipRep = rb; }
                });
                const pTip = ds.coords.get(tipRep);
                if (maxDist < 24) { pTip.x = po.x + 180; pTip.y = po.y; maxDist = 180; }
                const ux = (pTip.x - po.x) / maxDist;
                const uy = (pTip.y - po.y) / maxDist;

                const statDists = statPeers.map(rb => {
                    const pb = ds.coords.get(rb);
                    return Math.hypot(pb.x - po.x, pb.y - po.y);
                });
                const curDistA = Math.hypot(pa.x - po.x, pa.y - po.y);
                const tooClose = statDists.some(d => Math.abs(curDistA - d) < 24);
                const targetR = (preserveRadius && curDistA > 28 && !tooClose) ? curDistA : maxDist * 0.78;
                pa.x = po.x + ux * targetR;
                pa.y = po.y + uy * targetR;
            });
        });
        if (ds.tool === 'drag' && !ds.dragActive) {
            this.refreshDragPreview(ds);
        }
    },

    /* ---------------- Constrained Rigid-Motion Drag & 0D/1D/2D Locus Solver ---------------- */

    getActiveDragSet(ds = this.diveState, fallbackRep = null) {
        if (!ds || !ds.graph) return new Set();
        const sel = ds.dragSelection instanceof Set ? ds.dragSelection : new Set();
        const validSel = new Set([...sel].filter(r => ds.coords.has(r)));
        if (fallbackRep && ds.coords.has(fallbackRep)) {
            if (validSel.has(fallbackRep)) return validSel;
            return new Set([fallbackRep]);
        }
        return validSel;
    },

    toggleDragSelectRep(rep, additive = true) {
        const ds = this.diveState;
        if (!ds || !ds.graph || !ds.coords.has(rep)) return;
        if (!(ds.dragSelection instanceof Set)) ds.dragSelection = new Set();
        if (!additive) {
            const wasOnly = ds.dragSelection.size === 1 && ds.dragSelection.has(rep);
            ds.dragSelection.clear();
            if (!wasOnly) ds.dragSelection.add(rep);
        } else {
            if (ds.dragSelection.has(rep)) ds.dragSelection.delete(rep);
            else ds.dragSelection.add(rep);
        }
        ds.dragAnchorRep = ds.dragSelection.has(rep)
            ? rep
            : ([...ds.dragSelection].pop() || null);
        this.refreshDragPreview(ds);
        View3.renderDiveOverlay(ds);
    },

    setDragSelectionReps(reps, additive = false) {
        const ds = this.diveState;
        if (!ds || !ds.graph) return;
        if (!(ds.dragSelection instanceof Set)) ds.dragSelection = new Set();
        if (!additive) ds.dragSelection.clear();
        reps.forEach(r => {
            if (ds.coords.has(r)) ds.dragSelection.add(r);
        });
        ds.dragAnchorRep = [...ds.dragSelection].pop() || null;
        this.refreshDragPreview(ds);
        View3.renderDiveOverlay(ds);
    },

    clearDragSelection() {
        const ds = this.diveState;
        if (!ds) return;
        if (ds.dragSelection instanceof Set) ds.dragSelection.clear();
        ds.dragAnchorRep = null;
        ds.dragPreview = null;
        ds.dragActive = null;
        View3.renderDiveOverlay(ds);
    },

    refreshDragPreview(ds = this.diveState) {
        if (!ds || ds.tool !== 'drag') {
            if (ds) ds.dragPreview = null;
            return;
        }
        if (ds.dragSelection instanceof Set) {
            [...ds.dragSelection].forEach(r => {
                if (!ds.coords.has(r)) ds.dragSelection.delete(r);
            });
        }
        const moving = this.getActiveDragSet(ds, null);
        if (!moving.size) {
            ds.dragPreview = null;
            return;
        }
        const anchorRep = (ds.dragAnchorRep && moving.has(ds.dragAnchorRep))
            ? ds.dragAnchorRep
            : [...moving][moving.size - 1];
        ds.dragPreview = this.computeRigidDragLocus(ds, moving, anchorRep);
    },

    selectDragTargetOption(targetIdx) {
        const ds = this.diveState;
        if (!ds) return;
        const state = ds.dragActive || ds.dragPreview;
        const target = state?.targets?.[targetIdx];
        if (!target || !target.coordsMap) return;
        target.coordsMap.forEach((pos, rep) => {
            const cur = ds.coords.get(rep);
            if (cur) ds.coords.set(rep, { ...cur, x: pos.x, y: pos.y });
        });
        ds.dragActive = null;
        ds.lastBeam = null;
        this.refreshDragPreview(ds);
        View3.renderDiveOverlay(ds);
    },

    beginRigidDrag(movingReps, anchorRep) {
        const ds = this.diveState;
        if (!ds || !movingReps || !movingReps.size || !ds.coords.has(anchorRep)) return;
        const locusInfo = this.computeRigidDragLocus(ds, movingReps, anchorRep);
        ds.dragActive = {
            ...locusInfo,
            blockedPull: null
        };
    },

    updateRigidDrag(mx, my) {
        const ds = this.diveState;
        const da = ds?.dragActive;
        if (!ds || !da) return;

        if (da.dim === 0) {
            let bestTarget = null;
            let bestDist = 34;
            (da.targets || []).forEach(t => {
                const d = Math.hypot(t.anchorPos.x - mx, t.anchorPos.y - my);
                if (d < bestDist) {
                    bestDist = d;
                    bestTarget = t;
                }
            });
            if (bestTarget) {
                da.blockedPull = null;
                bestTarget.coordsMap.forEach((pos, rep) => {
                    const cur = ds.coords.get(rep);
                    if (cur) ds.coords.set(rep, { ...cur, x: pos.x, y: pos.y });
                });
            } else {
                da.baseCoords.forEach((pos, rep) => {
                    const cur = ds.coords.get(rep);
                    if (cur) ds.coords.set(rep, { ...cur, x: pos.x, y: pos.y });
                });
                const anc = da.baseCoords.get(da.anchorRep);
                if (anc) {
                    const dx = mx - anc.x;
                    const dy = my - anc.y;
                    const dist = Math.hypot(dx, dy);
                    if (dist > 3) {
                        const pull = Math.min(14, dist * 0.22);
                        da.blockedPull = {
                            fromX: anc.x,
                            fromY: anc.y,
                            toX: anc.x + (dx / dist) * pull,
                            toY: anc.y + (dy / dist) * pull
                        };
                    } else {
                        da.blockedPull = null;
                    }
                }
            }
            View3.updateDiveDragDOM(ds);
            return;
        }

        const snapped = da.projectCursor(mx, my);
        const poseMap = da.applyAt(snapped.x, snapped.y);
        if (poseMap) {
            poseMap.forEach((pos, rep) => {
                const cur = ds.coords.get(rep);
                if (cur) ds.coords.set(rep, { ...cur, x: pos.x, y: pos.y });
            });
        }
        da.currentAnchorPos = snapped;
        View3.updateDiveDragDOM(ds);
    },

    endRigidDrag() {
        const ds = this.diveState;
        if (!ds) return;
        ds.dragActive = null;
        ds.lastBeam = null;
        this.refreshDragPreview(ds);
        View3.updateDiveDragDOM(ds);
    },

    computeRigidDragLocus(ds, movingRepsInput, anchorRep) {
        const movingReps = new Set([...movingRepsInput].filter(r => ds.coords.has(r)));
        const allReps = [...ds.coords.keys()];
        const fixedReps = allReps.filter(r => !movingReps.has(r));
        const baseCoords = new Map();
        movingReps.forEach(r => {
            const p = ds.coords.get(r);
            baseCoords.set(r, { x: p.x, y: p.y });
        });
        const anc0 = baseCoords.get(anchorRep);
        const padX = 28, padY = 28;
        const clampCanvas = (x, y) => ({
            x: Math.max(padX, Math.min(ds.W - padX, x)),
            y: Math.max(padY, Math.min(ds.H - padY, y))
        });

        const buildTranslateMap = (ax, ay) => {
            let dx = ax - anc0.x;
            let dy = ay - anc0.y;
            let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
            baseCoords.forEach(p => {
                const nx = p.x + dx, ny = p.y + dy;
                if (nx < minX) minX = nx;
                if (nx > maxX) maxX = nx;
                if (ny < minY) minY = ny;
                if (ny > maxY) maxY = ny;
            });
            if (minX < padX) dx += (padX - minX);
            else if (maxX > ds.W - padX) dx -= (maxX - (ds.W - padX));
            if (minY < padY) dy += (padY - minY);
            else if (maxY > ds.H - padY) dy -= (maxY - (ds.H - padY));

            const out = new Map();
            baseCoords.forEach((p, r) => out.set(r, { x: p.x + dx, y: p.y + dy }));
            return out;
        };

        const highlights = { segs: [], rays: [] };
        const addSegHighlight = (r1, r2) => {
            if (!r1 || !r2 || r1 === r2) return;
            const k = r1 < r2 ? `${r1}|${r2}` : `${r2}|${r1}`;
            if (!highlights.segs.some(s => s.key === k)) {
                highlights.segs.push({ key: k, r1, r2 });
            }
        };
        const addRayHighlight = (ro, rTip) => {
            if (!ro || !rTip || ro === rTip) return;
            const k = `${ro}|${rTip}`;
            if (!highlights.rays.some(r => r.key === k)) {
                highlights.rays.push({ key: k, ro, rTip });
            }
        };

        const lockedResult = (extraTargets = []) => ({
            dim: 0,
            locked: extraTargets.length === 0,
            anchorRep,
            movingReps,
            baseCoords,
            locus: null,
            targets: extraTargets,
            highlights,
            projectCursor: () => ({ x: anc0.x, y: anc0.y }),
            applyAt: () => new Map(baseCoords)
        });

        if (fixedReps.length === 0) {
            return {
                dim: 2,
                locked: false,
                anchorRep,
                movingReps,
                baseCoords,
                locus: null,
                targets: [],
                highlights,
                projectCursor: (mx, my) => clampCanvas(mx, my),
                applyAt: (ax, ay) => buildTranslateMap(ax, ay)
            };
        }

        // Inside a Transport/Mirror/Superpose layer, stationary points stay fixed
        const sSet = ds.transportLayer?.movedPoints || new Set();
        if (ds.transportLayer) {
            for (const r of movingReps) {
                const members = ds.graph.groups.get(r) || [r];
                const isMovedOnly = members.some(m => sSet.has(m)) && !members.some(m => !sSet.has(m));
                if (!isMovedOnly) return lockedResult([]);
            }
        }

        // 1. Coincident point pin (u in S coincidentWith f in F)
        for (const r of movingReps) {
            const p = ds.coords.get(r);
            if (p?.coincidentWith && !movingReps.has(p.coincidentWith)) {
                addSegHighlight(r, p.coincidentWith);
                return lockedResult([]);
            }
        }

        const cong = Model3.buildCanvasCongruence(ds.canvasItems);
        const repName = (r) => (ds.graph.groups.get(r) || [r])[0];

        // 2. Fixed segment length classes witnessed in F x F
        const fixedClassInfo = new Map();
        for (let i = 0; i < fixedReps.length; i++) {
            for (let j = i + 1; j < fixedReps.length; j++) {
                const r1 = fixedReps[i], r2 = fixedReps[j];
                const p1 = ds.coords.get(r1), p2 = ds.coords.get(r2);
                const d = Math.hypot(p2.x - p1.x, p2.y - p1.y);
                if (d < 1) continue;
                const cls = cong.findLen(cong.canonLenKey({ kind: 'geo_seg', a: repName(r1), b: repName(r2) }));
                if (!fixedClassInfo.has(cls)) {
                    fixedClassInfo.set(cls, { len: d, r1, r2 });
                }
            }
        }

        const circleConstraints = [];
        for (const u of movingReps) {
            for (const f of fixedReps) {
                const cls = cong.findLen(cong.canonLenKey({ kind: 'geo_seg', a: repName(u), b: repName(f) }));
                if (fixedClassInfo.has(cls)) {
                    const info = fixedClassInfo.get(cls);
                    const pf = ds.coords.get(f);
                    circleConstraints.push({
                        u,
                        f,
                        center: { x: pf.x, y: pf.y },
                        radius: info.len,
                        witness: [info.r1, info.r2]
                    });
                }
            }
        }

        // 3. Bridge collinearity / ray / betweenness constraints
        const lineConstraintsByU = new Map();
        const addLineInterval = (u, f1, f2, sMin, sMax, openMin, openMax, sourceKind) => {
            const p1 = ds.coords.get(f1), p2 = ds.coords.get(f2);
            const dist12 = Math.hypot(p2.x - p1.x, p2.y - p1.y);
            if (dist12 < 1) return;
            const ux = (p2.x - p1.x) / dist12;
            const uy = (p2.y - p1.y) / dist12;
            if (!lineConstraintsByU.has(u)) {
                lineConstraintsByU.set(u, {
                    u,
                    origin: { x: p1.x, y: p1.y },
                    ux,
                    uy,
                    sMin: -Infinity,
                    sMax: Infinity,
                    openMin: false,
                    openMax: false,
                    excludedS: [],
                    sources: []
                });
            }
            const lc = lineConstraintsByU.get(u);
            const dot = ux * lc.ux + uy * lc.uy;
            const cross = Math.abs(ux * lc.uy - uy * lc.ux);
            if (cross > 0.03) {
                lc.nonParallelLine = { origin: { x: p1.x, y: p1.y }, ux, uy };
                lc.sources.push({ f1, f2, sourceKind });
                return;
            }
            const shift = (p1.x - lc.origin.x) * lc.ux + (p1.y - lc.origin.y) * lc.uy;
            const aMin = dot >= 0 ? (shift + sMin) : (shift - sMax);
            const aMax = dot >= 0 ? (shift + sMax) : (shift - sMin);
            const aOpenMin = dot >= 0 ? openMin : openMax;
            const aOpenMax = dot >= 0 ? openMax : openMin;
            if (aMin > lc.sMin || (Math.abs(aMin - lc.sMin) < 1e-4 && aOpenMin)) {
                lc.sMin = aMin;
                lc.openMin = aOpenMin;
            }
            if (aMax < lc.sMax || (Math.abs(aMax - lc.sMax) < 1e-4 && aOpenMax)) {
                lc.sMax = aMax;
                lc.openMax = aOpenMax;
            }
            fixedReps.forEach(fr => {
                const pf = ds.coords.get(fr);
                const perp = Math.abs((pf.x - lc.origin.x) * lc.uy - (pf.y - lc.origin.y) * lc.ux);
                if (perp < 4) {
                    const sf = (pf.x - lc.origin.x) * lc.ux + (pf.y - lc.origin.y) * lc.uy;
                    if (!lc.excludedS.some(v => Math.abs(v - sf) < 2)) lc.excludedS.push(sf);
                }
            });
            lc.sources.push({ f1, f2, sourceKind });
        };

        for (const entry of ds.graph.closedBetweens) {
            const [ra, rb, rc] = entry.split('|');
            const mA = movingReps.has(ra), mB = movingReps.has(rb), mC = movingReps.has(rc);
            const movCount = (mA ? 1 : 0) + (mB ? 1 : 0) + (mC ? 1 : 0);
            if (movCount !== 1) continue;
            if (mB && !mA && !mC) {
                const pA = ds.coords.get(ra), pC = ds.coords.get(rc);
                addLineInterval(rb, ra, rc, 0, Math.hypot(pC.x - pA.x, pC.y - pA.y), true, true, 'between_mid');
            } else if (mC && !mA && !mB) {
                const pA = ds.coords.get(ra), pB = ds.coords.get(rb);
                addLineInterval(rc, ra, rb, Math.hypot(pB.x - pA.x, pB.y - pA.y), Infinity, true, false, 'between_end');
            } else if (mA && !mB && !mC) {
                const pC = ds.coords.get(rc), pB = ds.coords.get(rb);
                addLineInterval(ra, rc, rb, Math.hypot(pB.x - pC.x, pB.y - pC.y), Infinity, true, false, 'between_end');
            }
        }

        for (const entry of ds.graph.closedSameRays) {
            const [ro, ra, rb] = entry.split('|');
            if (ro === ra || ro === rb || ra === rb) continue;
            const mO = movingReps.has(ro), mA = movingReps.has(ra), mB = movingReps.has(rb);
            const movCount = (mO ? 1 : 0) + (mA ? 1 : 0) + (mB ? 1 : 0);
            if (movCount !== 1) continue;
            if (!mO && !mB && mA) {
                addLineInterval(ra, ro, rb, 0, Infinity, true, false, 'sameray');
            } else if (!mO && !mA && mB) {
                addLineInterval(rb, ro, ra, 0, Infinity, true, false, 'sameray');
            }
        }

        for (const [a, b, c] of (ds.graph.collinearTriples || [])) {
            const ra = ds.graph.find(a), rb = ds.graph.find(b), rc = ds.graph.find(c);
            const arr = [ra, rb, rc];
            const mov = arr.filter(r => movingReps.has(r));
            const fix = arr.filter(r => !movingReps.has(r));
            if (mov.length === 1 && fix.length === 2) {
                addLineInterval(mov[0], fix[0], fix[1], -Infinity, Infinity, false, false, 'collinear');
            }
        }

        // Fixed-pivot-line constraints: 1 fixed point f in F + 2 moving points u, v in S collinear with f
        // Covers Between(f, u, v), Between(u, f, v) (e.g. A & C selected while B is fixed), SameRay, and Collinear
        const linePivots = [];
        const addLinePivot = (f, u, v, kind) => {
            if (!f || !u || !v || f === u || f === v || u === v) return;
            const pu0 = baseCoords.get(u), pv0 = baseCoords.get(v), pf = ds.coords.get(f);
            if (!pu0 || !pv0 || !pf) return;
            const L = Math.hypot(pv0.x - pu0.x, pv0.y - pu0.y);
            if (L < 1) return;
            const ex = (pv0.x - pu0.x) / L, ey = (pv0.y - pu0.y) / L;
            const sU0 = (pu0.x - pf.x) * ex + (pu0.y - pf.y) * ey;
            let sMin = -Infinity, sMax = Infinity, openMin = false, openMax = false;
            if (kind === 'between_end_fixed') {
                // f -> u -> v along (u -> v): s_u > 0
                sMin = 0; openMin = true;
            } else if (kind === 'between_mid_fixed') {
                // u -> f -> v along (u -> v): -L < s_u < 0
                sMin = -L; openMin = true;
                sMax = 0; openMax = true;
            } else if (kind === 'sameray') {
                if (sU0 >= 0) { sMin = 0; openMin = true; }
                else { sMax = -L; openMax = true; }
            }
            linePivots.push({ f, u, v, L, ex, ey, sU0, sMin, sMax, openMin, openMax, kind });
        };

        for (const entry of ds.graph.closedBetweens) {
            const [ra, rb, rc] = entry.split('|');
            const mA = movingReps.has(ra), mB = movingReps.has(rb), mC = movingReps.has(rc);
            if (!mA && mB && mC) addLinePivot(ra, rb, rc, 'between_end_fixed');
            else if (!mC && mB && mA) addLinePivot(rc, rb, ra, 'between_end_fixed');
            else if (mA && !mB && mC) addLinePivot(rb, ra, rc, 'between_mid_fixed');
        }
        for (const entry of ds.graph.closedSameRays) {
            const [ro, ra, rb] = entry.split('|');
            if (!movingReps.has(ro) && movingReps.has(ra) && movingReps.has(rb)) {
                addLinePivot(ro, ra, rb, 'sameray');
            }
        }
        for (const [a, b, c] of (ds.graph.collinearTriples || [])) {
            const arr = [ds.graph.find(a), ds.graph.find(b), ds.graph.find(c)];
            const mov = arr.filter(r => movingReps.has(r));
            const fix = arr.filter(r => !movingReps.has(r));
            if (mov.length === 2 && fix.length === 1) {
                addLinePivot(fix[0], mov[0], mov[1], 'collinear');
            }
        }

        const intersectCircleCircle = (c1, r1, c2, r2) => {
            const dx = c2.x - c1.x, dy = c2.y - c1.y;
            const d = Math.hypot(dx, dy);
            if (d < 1e-4 || d > r1 + r2 + 1e-3 || d < Math.abs(r1 - r2) - 1e-3) return [];
            const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
            const h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
            const xm = c1.x + (a * dx) / d;
            const ym = c1.y + (a * dy) / d;
            if (h < 0.5) return [{ x: xm, y: ym }];
            const rx = (-dy * h) / d;
            const ry = (dx * h) / d;
            return [{ x: xm + rx, y: ym + ry }, { x: xm - rx, y: ym - ry }];
        };

        const intersectLineCircle = (orig, ux, uy, center, r) => {
            const vx = orig.x - center.x, vy = orig.y - center.y;
            const b = vx * ux + vy * uy;
            const c = vx * vx + vy * vy - r * r;
            const disc = b * b - c;
            if (disc < -1e-3) return [];
            if (disc < 1e-3) {
                const t = -b;
                return [{ x: orig.x + t * ux, y: orig.y + t * uy }];
            }
            const s = Math.sqrt(disc);
            return [
                { x: orig.x + (-b - s) * ux, y: orig.y + (-b - s) * uy },
                { x: orig.x + (-b + s) * ux, y: orig.y + (-b + s) * uy }
            ];
        };

        const intersectLineLine = (o1, u1x, u1y, o2, u2x, u2y) => {
            const cross = u1x * u2y - u1y * u2x;
            if (Math.abs(cross) < 1e-4) return [];
            const dx = o2.x - o1.x, dy = o2.y - o1.y;
            const t = (dx * u2y - dy * u2x) / cross;
            return [{ x: o1.x + t * u1x, y: o1.y + t * u1y }];
        };

        const isPointOnLineConstraint = (pt, lc) => {
            const perp = Math.abs((pt.x - lc.origin.x) * lc.uy - (pt.y - lc.origin.y) * lc.ux);
            if (perp > 2.5) return false;
            const s = (pt.x - lc.origin.x) * lc.ux + (pt.y - lc.origin.y) * lc.uy;
            if (lc.openMin ? s <= lc.sMin + 6 : s < lc.sMin - 1) return false;
            if (lc.openMax ? s >= lc.sMax - 6 : s > lc.sMax + 1) return false;
            if (lc.excludedS.some(es => Math.abs(s - es) < 8)) return false;
            return true;
        };

        const verifyPoseValid = (poseMap) => {
            for (const p of poseMap.values()) {
                if (p.x < 14 || p.x > ds.W - 14 || p.y < 14 || p.y > ds.H - 14) return false;
            }
            for (const cc of circleConstraints) {
                const pu = poseMap.get(cc.u);
                if (!pu) continue;
                if (Math.abs(Math.hypot(pu.x - cc.center.x, pu.y - cc.center.y) - cc.radius) > 2.5) return false;
            }
            for (const [u, lc] of lineConstraintsByU.entries()) {
                const pu = poseMap.get(u);
                if (pu && !isPointOnLineConstraint(pu, lc)) return false;
            }
            return true;
        };

        circleConstraints.forEach(cc => {
            addSegHighlight(cc.u, cc.f);
            if (cc.witness) addSegHighlight(cc.witness[0], cc.witness[1]);
        });
        lineConstraintsByU.forEach(lc => {
            lc.sources.forEach(src => addRayHighlight(src.f1, src.f2));
        });
        linePivots.forEach(pv => {
            addRayHighlight(pv.u, pv.v);
            addRayHighlight(pv.f, pv.u);
            addRayHighlight(pv.f, pv.v);
        });

        // 4. Pivot-line rigid body (1 or more fixed points f in F collinear with 2 moving points u, v in S)
        if (linePivots.length > 0 && lineConstraintsByU.size === 0) {
            const pv0 = linePivots[0];
            const pf = ds.coords.get(pv0.f);
            const pu0 = baseCoords.get(pv0.u);
            const { ex, ey } = pv0;

            const localFrame = new Map();
            baseCoords.forEach((p, r) => {
                const dx = p.x - pu0.x, dy = p.y - pu0.y;
                localFrame.set(r, {
                    d: dx * ex + dy * ey,
                    n: -dx * ey + dy * ex
                });
            });

            let sMin = pv0.sMin, sMax = pv0.sMax;
            let openMin = pv0.openMin, openMax = pv0.openMax;
            const distinctFixedPivots = [pv0.f];
            let compatible = true;

            for (let idx = 1; idx < linePivots.length; idx++) {
                const pv = linePivots[idx];
                const lu = localFrame.get(pv.u), lv = localFrame.get(pv.v);
                if (!lu || !lv || Math.abs(lu.n) > 2.5 || Math.abs(lv.n) > 2.5) {
                    compatible = false;
                    break;
                }
                const dirSign = lv.d >= lu.d ? 1 : -1;
                if (pv.f === pv0.f) {
                    const aMin = dirSign > 0 ? (pv.sMin - lu.d) : (-pv.sMax - lu.d);
                    const aMax = dirSign > 0 ? (pv.sMax - lu.d) : (-pv.sMin - lu.d);
                    const aOpenMin = dirSign > 0 ? pv.openMin : pv.openMax;
                    const aOpenMax = dirSign > 0 ? pv.openMax : pv.openMin;
                    if (aMin > sMin || (Math.abs(aMin - sMin) < 1e-4 && aOpenMin)) {
                        sMin = aMin; openMin = aOpenMin;
                    }
                    if (aMax < sMax || (Math.abs(aMax - sMax) < 1e-4 && aOpenMax)) {
                        sMax = aMax; openMax = aOpenMax;
                    }
                } else if (!distinctFixedPivots.includes(pv.f)) {
                    distinctFixedPivots.push(pv.f);
                }
            }

            if (!compatible) return lockedResult([]);

            const margin = Math.min(18, pv0.L * 0.25);
            const effSMin = Number.isFinite(sMin) ? (sMin + (openMin ? margin : 0)) : -Infinity;
            const effSMax = Number.isFinite(sMax) ? (sMax - (openMax ? margin : 0)) : Infinity;
            if (effSMin >= effSMax - 2) return lockedResult([]);

            const clampSUForDirAndBox = (wx, wy, desiredSU) => {
                let lo = effSMin, hi = effSMax;
                const nx = -wy, ny = wx;
                localFrame.forEach(({ d, n }) => {
                    const bx = pf.x + nx * n + wx * d;
                    const by = pf.y + ny * n + wy * d;
                    if (Math.abs(wx) > 1e-6) {
                        const t1 = (padX - bx) / wx;
                        const t2 = (ds.W - padX - bx) / wx;
                        lo = Math.max(lo, Math.min(t1, t2));
                        hi = Math.min(hi, Math.max(t1, t2));
                    } else if (bx < padX || bx > ds.W - padX) {
                        lo = 1; hi = -1;
                    }
                    if (Math.abs(wy) > 1e-6) {
                        const t1 = (padY - by) / wy;
                        const t2 = (ds.H - padY - by) / wy;
                        lo = Math.max(lo, Math.min(t1, t2));
                        hi = Math.min(hi, Math.max(t1, t2));
                    } else if (by < padY || by > ds.H - padY) {
                        lo = 1; hi = -1;
                    }
                });
                if (lo > hi) return null;
                return Math.max(lo, Math.min(hi, desiredSU));
            };

            const buildPoseForDirAndSU = (wx, wy, sU) => {
                const nx = -wy, ny = wx;
                const out = new Map();
                localFrame.forEach(({ d, n }, r) => {
                    out.set(r, {
                        x: pf.x + (sU + d) * wx + n * nx,
                        y: pf.y + (sU + d) * wy + n * ny
                    });
                });
                return out;
            };

            const ancFrame = localFrame.get(anchorRep) || { d: 0, n: 0 };
            const sAnc0 = pv0.sU0 + ancFrame.d;

            // Case 4A: 2+ distinct fixed points on line uv -> direction w locked (1D slide along line)
            if (distinctFixedPivots.length >= 2) {
                const pf2 = ds.coords.get(distinctFixedPivots[1]);
                const fdx = pf2.x - pf.x, fdy = pf2.y - pf.y;
                const fdist = Math.hypot(fdx, fdy);
                if (fdist < 1) return lockedResult([]);
                let wx = fdx / fdist, wy = fdy / fdist;
                if (wx * ex + wy * ey < 0) { wx = -wx; wy = -wy; }
                const sStartU = clampSUForDirAndBox(wx, wy, -1e6);
                const sEndU = clampSUForDirAndBox(wx, wy, 1e6);
                if (sStartU === null || sEndU === null || sStartU >= sEndU - 4) return lockedResult([]);
                const startPose = buildPoseForDirAndSU(wx, wy, sStartU);
                const endPose = buildPoseForDirAndSU(wx, wy, sEndU);
                const pStart = startPose.get(anchorRep);
                const pEnd = endPose.get(anchorRep);
                const segDx = pEnd.x - pStart.x, segDy = pEnd.y - pStart.y;
                const segLen = Math.hypot(segDx, segDy);
                if (segLen < 4) return lockedResult([]);

                return {
                    dim: 1,
                    locked: false,
                    anchorRep,
                    movingReps,
                    baseCoords,
                    locus: {
                        kind: 'segment',
                        x1: pStart.x,
                        y1: pStart.y,
                        x2: pEnd.x,
                        y2: pEnd.y,
                        openStart: openMin,
                        openEnd: openMax
                    },
                    targets: [],
                    highlights,
                    projectCursor: (mx, my) => {
                        const t = Math.max(0, Math.min(1, ((mx - pStart.x) * segDx + (my - pStart.y) * segDy) / (segLen * segLen)));
                        return { x: pStart.x + t * segDx, y: pStart.y + t * segDy };
                    },
                    applyAt: (ax, ay) => {
                        const t = Math.max(0, Math.min(1, ((ax - pStart.x) * segDx + (ay - pStart.y) * segDy) / (segLen * segLen)));
                        const sU = sStartU + t * (sEndU - sStartU);
                        return buildPoseForDirAndSU(wx, wy, sU);
                    }
                };
            }

            // Case 4B: Single fixed pivot f + 1 radial circle constraint centered at f -> 1D circular orbit
            if (circleConstraints.length === 1 && circleConstraints[0].f === pv0.f) {
                const cc = circleConstraints[0];
                const lcc = localFrame.get(cc.u);
                if (lcc && Math.abs(lcc.n) < 2.5) {
                    const sULocked = pv0.sU0;
                    const rOrbit = Math.hypot(sAnc0, ancFrame.n);
                    if (rOrbit < 4) return lockedResult([]);
                    const ancSign = sAnc0 >= 0 ? 1 : -1;
                    return {
                        dim: 1,
                        locked: false,
                        anchorRep,
                        movingReps,
                        baseCoords,
                        locus: { kind: 'circle', cx: pf.x, cy: pf.y, r: rOrbit },
                        targets: [],
                        highlights,
                        projectCursor: (mx, my) => {
                            const dx = mx - pf.x, dy = my - pf.y;
                            const d = Math.hypot(dx, dy) || 1;
                            return { x: pf.x + (dx / d) * rOrbit, y: pf.y + (dy / d) * rOrbit };
                        },
                        applyAt: (ax, ay) => {
                            const dx = ax - pf.x, dy = ay - pf.y;
                            const d = Math.hypot(dx, dy) || 1;
                            const wx = ancSign * (dx / d);
                            const wy = ancSign * (dy / d);
                            return buildPoseForDirAndSU(wx, wy, sULocked);
                        }
                    };
                }
            }

            // Case 4C: Single fixed pivot f with no distance lock -> 2D polar pivot & slide keeping u, f, v collinear
            if (circleConstraints.length === 0 && Math.abs(ancFrame.n) < 2.5) {
                const ancSign = sAnc0 >= 0 ? 1 : -1;
                const solveFromCursor = (mx, my) => {
                    let vx = mx - pf.x, vy = my - pf.y;
                    let dist = Math.hypot(vx, vy);
                    if (dist < 1) {
                        vx = ancSign * ex;
                        vy = ancSign * ey;
                        dist = 1;
                    }
                    const wx = ancSign * (vx / dist);
                    const wy = ancSign * (vy / dist);
                    const desiredSU = ancSign * dist - ancFrame.d;
                    let sU = clampSUForDirAndBox(wx, wy, desiredSU);
                    if (sU === null) {
                        sU = clampSUForDirAndBox(ex, ey, pv0.sU0) ?? pv0.sU0;
                        return buildPoseForDirAndSU(ex, ey, sU);
                    }
                    return buildPoseForDirAndSU(wx, wy, sU);
                };

                return {
                    dim: 2,
                    locked: false,
                    anchorRep,
                    movingReps,
                    baseCoords,
                    locus: null,
                    targets: [],
                    highlights,
                    projectCursor: (mx, my) => {
                        const pose = solveFromCursor(mx, my);
                        return pose.get(anchorRep) || clampCanvas(mx, my);
                    },
                    applyAt: (ax, ay) => solveFromCursor(ax, ay)
                };
            }

            return lockedResult([]);
        }

        // 5. Multi-point rigid bar sliding along a shared line in F (e.g. S = {B, C} in A-B-C-D)
        const constrainedReps = new Set([
            ...circleConstraints.map(c => c.u),
            ...lineConstraintsByU.keys()
        ]);

        if (lineConstraintsByU.size >= 2 && circleConstraints.length === 0) {
            const lcs = [...lineConstraintsByU.values()];
            const lc0 = lcs[0];
            const allSameLine = lcs.every(lc => {
                const cross = Math.abs(lc.ux * lc0.ux + lc.uy * lc0.uy);
                const perp = Math.abs((lc.origin.x - lc0.origin.x) * lc0.uy - (lc.origin.y - lc0.origin.y) * lc0.ux);
                return Math.abs(cross - 1) < 0.03 && perp < 4;
            });
            if (allSameLine) {
                let tMin = -Infinity, tMax = Infinity;
                lcs.forEach(lc => {
                    const pu0 = baseCoords.get(lc.u);
                    const s0 = (pu0.x - lc0.origin.x) * lc0.ux + (pu0.y - lc0.origin.y) * lc0.uy;
                    const dot = lc.ux * lc0.ux + lc.uy * lc0.uy;
                    const shift = (lc.origin.x - lc0.origin.x) * lc0.ux + (lc.origin.y - lc0.origin.y) * lc0.uy;
                    const uMin = dot >= 0 ? (shift + lc.sMin) : (shift - lc.sMax);
                    const uMax = dot >= 0 ? (shift + lc.sMax) : (shift - lc.sMin);
                    tMin = Math.max(tMin, uMin - s0 + 10);
                    tMax = Math.min(tMax, uMax - s0 - 10);
                });
                if (tMin >= tMax) return lockedResult([]);
                const sAnc0 = (anc0.x - lc0.origin.x) * lc0.ux + (anc0.y - lc0.origin.y) * lc0.uy;
                let boxMin = -Infinity, boxMax = Infinity;
                if (Math.abs(lc0.ux) > 1e-6) {
                    const b1 = (padX - lc0.origin.x) / lc0.ux;
                    const b2 = (ds.W - padX - lc0.origin.x) / lc0.ux;
                    boxMin = Math.max(boxMin, Math.min(b1, b2));
                    boxMax = Math.min(boxMax, Math.max(b1, b2));
                }
                if (Math.abs(lc0.uy) > 1e-6) {
                    const b1 = (padY - lc0.origin.y) / lc0.uy;
                    const b2 = (ds.H - padY - lc0.origin.y) / lc0.uy;
                    boxMin = Math.max(boxMin, Math.min(b1, b2));
                    boxMax = Math.min(boxMax, Math.max(b1, b2));
                }
                const sStart = Math.max(sAnc0 + tMin, boxMin);
                const sEnd = Math.min(sAnc0 + tMax, boxMax);
                if (sStart >= sEnd - 4) return lockedResult([]);
                const pStart = { x: lc0.origin.x + lc0.ux * sStart, y: lc0.origin.y + lc0.uy * sStart };
                const pEnd = { x: lc0.origin.x + lc0.ux * sEnd, y: lc0.origin.y + lc0.uy * sEnd };
                const segDx = pEnd.x - pStart.x, segDy = pEnd.y - pStart.y;
                const segLen = Math.hypot(segDx, segDy);
                if (segLen < 6) return lockedResult([]);

                return {
                    dim: 1,
                    locked: false,
                    anchorRep,
                    movingReps,
                    baseCoords,
                    locus: {
                        kind: 'segment',
                        x1: pStart.x,
                        y1: pStart.y,
                        x2: pEnd.x,
                        y2: pEnd.y,
                        openStart: true,
                        openEnd: true
                    },
                    targets: [],
                    highlights,
                    projectCursor: (mx, my) => {
                        const t = Math.max(0, Math.min(1, ((mx - pStart.x) * segDx + (my - pStart.y) * segDy) / (segLen * segLen)));
                        return { x: pStart.x + t * segDx, y: pStart.y + t * segDy };
                    },
                    applyAt: (ax, ay) => buildTranslateMap(ax, ay)
                };
            }
        }

        // 6. Unconstrained rigid body -> 2D free motion (no highlight)
        if (constrainedReps.size === 0) {
            return {
                dim: 2,
                locked: false,
                anchorRep,
                movingReps,
                baseCoords,
                locus: null,
                targets: [],
                highlights,
                projectCursor: (mx, my) => clampCanvas(mx, my),
                applyAt: (ax, ay) => buildTranslateMap(ax, ay)
            };
        }

        // 7. Single constrained attachment point u0 in S -> 0D (discrete/locked) or 1D (circle/line)
        if (constrainedReps.size === 1) {
            const u0 = [...constrainedReps][0];
            const pu0 = baseCoords.get(u0);
            const offX = anc0.x - pu0.x;
            const offY = anc0.y - pu0.y;
            const uCircles = circleConstraints.filter(c => c.u === u0);
            const uLine = lineConstraintsByU.get(u0) || null;
            const hasTwoLines = Boolean(uLine?.nonParallelLine);
            const totalScalarConstraints = uCircles.length + (uLine ? (hasTwoLines ? 2 : 1) : 0);

            if (totalScalarConstraints >= 2) {
                let rawCandidates = [];
                if (hasTwoLines) {
                    rawCandidates = intersectLineLine(
                        uLine.origin, uLine.ux, uLine.uy,
                        uLine.nonParallelLine.origin, uLine.nonParallelLine.ux, uLine.nonParallelLine.uy
                    );
                } else if (uCircles.length >= 2) {
                    rawCandidates = intersectCircleCircle(
                        uCircles[0].center, uCircles[0].radius,
                        uCircles[1].center, uCircles[1].radius
                    );
                } else if (uCircles.length === 1 && uLine) {
                    rawCandidates = intersectLineCircle(
                        uLine.origin, uLine.ux, uLine.uy,
                        uCircles[0].center, uCircles[0].radius
                    );
                }

                const validTargets = [];
                rawCandidates.forEach(candU => {
                    const poseMap = buildTranslateMap(candU.x + offX, candU.y + offY);
                    if (!verifyPoseValid(poseMap)) return;
                    const candAnc = poseMap.get(anchorRep);
                    if (Math.hypot(candAnc.x - anc0.x, candAnc.y - anc0.y) < 8) return;
                    if (validTargets.some(t => Math.hypot(t.anchorPos.x - candAnc.x, t.anchorPos.y - candAnc.y) < 8)) return;
                    validTargets.push({
                        anchorPos: candAnc,
                        coordsMap: poseMap
                    });
                });

                return lockedResult(validTargets);
            }

            if (uCircles.length === 1) {
                const cc = uCircles[0];
                const cx = cc.center.x + offX;
                const cy = cc.center.y + offY;
                const r = cc.radius;
                if (r < 2) return lockedResult([]);

                return {
                    dim: 1,
                    locked: false,
                    anchorRep,
                    movingReps,
                    baseCoords,
                    locus: { kind: 'circle', cx, cy, r },
                    targets: [],
                    highlights,
                    projectCursor: (mx, my) => {
                        const dx = mx - cx, dy = my - cy;
                        const d = Math.hypot(dx, dy);
                        if (d < 1e-4) return { x: anc0.x, y: anc0.y };
                        return { x: cx + (dx / d) * r, y: cy + (dy / d) * r };
                    },
                    applyAt: (ax, ay) => buildTranslateMap(ax, ay)
                };
            }

            if (uLine) {
                const ox = uLine.origin.x + offX;
                const oy = uLine.origin.y + offY;
                const { ux, uy } = uLine;

                let boxMin = -Infinity, boxMax = Infinity;
                if (Math.abs(ux) > 1e-6) {
                    const t1 = (padX - ox) / ux;
                    const t2 = (ds.W - padX - ox) / ux;
                    boxMin = Math.max(boxMin, Math.min(t1, t2));
                    boxMax = Math.min(boxMax, Math.max(t1, t2));
                } else if (ox < padX || ox > ds.W - padX) {
                    return lockedResult([]);
                }
                if (Math.abs(uy) > 1e-6) {
                    const t1 = (padY - oy) / uy;
                    const t2 = (ds.H - padY - oy) / uy;
                    boxMin = Math.max(boxMin, Math.min(t1, t2));
                    boxMax = Math.min(boxMax, Math.max(t1, t2));
                } else if (oy < padY || oy > ds.H - padY) {
                    return lockedResult([]);
                }

                const effMin = Math.max(boxMin, uLine.sMin + (uLine.openMin ? 14 : 0));
                const effMax = Math.min(boxMax, uLine.sMax - (uLine.openMax ? 14 : 0));
                if (effMin >= effMax - 4) return lockedResult([]);

                const x1 = ox + ux * effMin, y1 = oy + uy * effMin;
                const x2 = ox + ux * effMax, y2 = oy + uy * effMax;
                const segDx = x2 - x1, segDy = y2 - y1;
                const segLen = Math.hypot(segDx, segDy);

                return {
                    dim: 1,
                    locked: false,
                    anchorRep,
                    movingReps,
                    baseCoords,
                    locus: {
                        kind: 'line',
                        x1,
                        y1,
                        x2,
                        y2,
                        openStart: Number.isFinite(uLine.sMin) && uLine.openMin,
                        openEnd: Number.isFinite(uLine.sMax) && uLine.openMax
                    },
                    targets: [],
                    highlights,
                    projectCursor: (mx, my) => {
                        const t = Math.max(0, Math.min(1, ((mx - x1) * segDx + (my - y1) * segDy) / (segLen * segLen)));
                        let sVal = effMin + t * (effMax - effMin);
                        for (const es of uLine.excludedS) {
                            if (Math.abs(sVal - es) < 16) {
                                sVal = sVal >= es ? Math.min(effMax, es + 16) : Math.max(effMin, es - 16);
                            }
                        }
                        return { x: ox + ux * sVal, y: oy + uy * sVal };
                    },
                    applyAt: (ax, ay) => buildTranslateMap(ax, ay)
                };
            }
        }

        // 8. Multiple distinct moving points in S pinned to separate constraints in F -> locked
        return lockedResult([]);
    },

    collectExprPointNames(exprStr) {
        const ast = typeof exprStr === 'string' ? Model.parseExpr(exprStr) : exprStr;
        const pts = new Set();
        const walk = (n) => {
            if (!n || typeof n !== 'object') return;
            if (n.kind === 'geo_cong' || n.kind === 'geo_len_eq') {
                [n.a, n.b, n.c, n.d].forEach(p => { if (p) pts.add(p); });
            } else if (n.kind === 'geo_between' || n.kind === 'geo_sameray') {
                [n.a, n.b, n.c].forEach(p => { if (p) pts.add(p); });
            } else if (n.kind === 'geo_eq') {
                [n.a, n.b].forEach(p => { if (p) pts.add(p); });
            }
            ['left', 'right', 'body', 'expr', 'inner', 'sub'].forEach(k => {
                if (n[k]) walk(n[k]);
            });
        };
        walk(ast);
        return pts;
    },

    getActiveGoalAst(ds) {
        if (ds?.transportLayer?.kind === 'craft' && ds.transportLayer.craftClaim?.expr) {
            return Model.parseExpr(ds.transportLayer.craftClaim.expr);
        }
        const raw = Model.state.currentGoalAst || Model.state.currentGoal;
        return typeof raw === 'string' ? Model.parseExpr(raw) : raw;
    },

    checkGoalInvariantUnderMove(ds, movedSet) {
        const goalAst = this.getActiveGoalAst(ds);
        if (!goalAst) return { ok: true };
        const goalStr = Model.formatExpr(goalAst);

        // Close movedSet under current point equalities
        const closedMoved = new Set();
        movedSet.forEach(p => {
            const rep = ds.graph?.find ? ds.graph.find(p) : p;
            (ds.graph?.groups?.get(rep) || [p]).forEach(m => closedMoved.add(m));
        });
        const isMoved = (p) => closedMoved.has(p);

        const checkNode = (n) => {
            if (!n || typeof n !== 'object') return { ok: true };
            if (n.kind === 'geo_cong' || n.kind === 'geo_len_eq') {
                if (isMoved(n.a) !== isMoved(n.b)) {
                    return { ok: false, reason: `splits segment ${n.a}${n.b} in goal ${goalStr}` };
                }
                if (isMoved(n.c) !== isMoved(n.d)) {
                    return { ok: false, reason: `splits segment ${n.c}${n.d} in goal ${goalStr}` };
                }
                return { ok: true };
            }
            if (n.kind === 'geo_between' || n.kind === 'geo_sameray') {
                const mA = isMoved(n.a), mB = isMoved(n.b), mC = isMoved(n.c);
                if (mA !== mB || mB !== mC) {
                    return { ok: false, reason: `splits ${Model.formatExpr(n)} in goal ${goalStr}` };
                }
                return { ok: true };
            }
            if (n.kind === 'geo_eq') {
                if (isMoved(n.a) !== isMoved(n.b)) {
                    return { ok: false, reason: `splits ${n.a} = ${n.b} in goal ${goalStr}` };
                }
                return { ok: true };
            }
            for (const k of ['left', 'right', 'body', 'expr', 'inner', 'sub']) {
                if (n[k]) {
                    const res = checkNode(n[k]);
                    if (!res.ok) return res;
                }
            }
            return { ok: true };
        };

        return checkNode(goalAst);
    },

    isExprInvariantUnderMove(exprStr, movedSet) {
        const ast = typeof exprStr === 'string' ? Model.parseExpr(exprStr) : exprStr;
        if (!ast) return false;
        const inM = (p) => movedSet.has(p);
        const check = (n) => {
            if (!n || typeof n !== 'object') return true;
            if (n.kind === 'geo_cong' || n.kind === 'geo_len_eq') {
                return (inM(n.a) === inM(n.b)) && (inM(n.c) === inM(n.d));
            }
            if (n.kind === 'geo_between' || n.kind === 'geo_sameray') {
                const mA = inM(n.a), mB = inM(n.b), mC = inM(n.c);
                return mA === mB && mB === mC;
            }
            if (n.kind === 'geo_eq') {
                return inM(n.a) === inM(n.b);
            }
            for (const k of ['left', 'right', 'body', 'expr', 'inner', 'sub']) {
                if (n[k] && !check(n[k])) return false;
            }
            return true;
        };
        return check(ast);
    },

    getInstantiableItems(ds) {
        if (!ds) return [];
        const items = [];
        const alreadyCanvasExprs = new Set(ds.canvasItems.map(it => Model.formatExpr(Model.parseExpr(it.expr))));
        const currentPts = new Set(ds.graph?.points || []);
        const tl = ds.transportLayer;
        const floorItems = Model.getActiveItems() || [];
        const topFrame = Model.state.proofStack?.[Model.state.proofStack.length - 1];
        const outerBezelItems = (topFrame?.outerItems || [])
            .map((it, bezelIdx) => ({ ...it, _fromOuterBezel: true, _bezelIdx: bezelIdx }))
            .filter(it => !it.bezelLocked && !it.imported);
        const sourceItems = tl?.bezelItems
            ? tl.bezelItems
            : tl
            ? (tl.allowedFloorItems || [])
            : [
                ...floorItems.map(it => ({ ...it, _fromOuterBezel: false, _bezelIdx: null })),
                ...outerBezelItems
            ];

        // 1. Collect candidate propositions transitively from floor + outer bezels
        const seenExprs = new Set();
        const candidateProps = [];
        const sourcePoints = new Set();
        sourceItems.forEach(it => {
            const ast = Model.parseExpr(it.expr);
            if (!ast || !Model3.GEO_KINDS.has(ast.kind)) return;
            const label = Model.formatExpr(ast);
            const pts = this.collectExprPointNames(ast);
            pts.forEach(p => sourcePoints.add(p));
            if (seenExprs.has(label)) return;
            seenExprs.add(label);
            candidateProps.push({
                label,
                pts,
                fromOuterBezel: Boolean(it._fromOuterBezel),
                bezelIdx: it._bezelIdx ?? null,
                inert: Boolean(it.inert),
                generic: Boolean(it.generic)
            });
        });

        // 2. Reveal propositions directly (instantiating a proposition instantiates its points).
        // Exception: inside rigid-motion layers, any proposition referencing trace points stays
        // locked until those trace points have been instantiated via Retrace.
        const allTraces = tl
            ? (this.getAllTracePoints ? this.getAllTracePoints(ds) : (tl.tracePoints || new Set()))
            : new Set();

        candidateProps.forEach(({ label, pts, fromOuterBezel, bezelIdx, inert, generic }) => {
            if (alreadyCanvasExprs.has(label)) return;
            const allRequiredTracesPlaced = [...pts].every(p => !allTraces.has(p) || currentPts.has(p));
            if (!allRequiredTracesPlaced) return;
            items.push({
                kind: 'prop',
                label,
                expr: label,
                fromOuterBezel,
                bezelIdx,
                inert,
                generic,
                imported: false,
                hint: fromOuterBezel
                    ? `Drag ${label} from the outer bezel into the room to import both proposition and diagram`
                    : `Drag ${label} into the room to import both proposition and diagram`
            });
        });

        return items;
    },

    instantiateDiveItem(idx, dropPos = null) {
        const ds = this.diveState;
        if (!ds) return;
        const list = this.getInstantiableItems(ds);
        const item = list[idx];
        if (!item || item.imported) return;

        if (item.kind === 'prop') {
            const prevPts = new Set(ds.graph?.points || []);
            if (item.fromOuterBezel && item.bezelIdx !== null && item.bezelIdx !== undefined) {
                if (!ds.importedOuterBezelIndices) ds.importedOuterBezelIndices = new Set();
                ds.importedOuterBezelIndices.add(item.bezelIdx);
            }
            ds.canvasItems.push({ expr: item.expr });
            this.rebuildDiveGraph(true);

            const traceCoords = ds.transportLayer?.traceCoordByName;
            if (traceCoords) {
                ds.graph.groups.forEach((members, rep) => {
                    if (members.some(m => prevPts.has(m))) return;
                    const trMember = members.find(m => traceCoords.has(m));
                    if (trMember) {
                        const pos = traceCoords.get(trMember);
                        ds.coords.set(rep, { ...(ds.coords.get(rep) || {}), x: pos.x, y: pos.y });
                    }
                });
            }

            ds.statusMsg = '';
            ds.statusKind = 'info';
            View3.renderDiveOverlay(ds);
            return;
        }

        if (item.kind === 'point') {
            const beforeProps = new Set(
                list.filter(it => it.kind === 'prop').map(it => it.label)
            );
            if (!ds.explicitPoints.includes(item.pointName)) {
                ds.explicitPoints.push(item.pointName);
            }
            if (ds.transportLayer) {
                if (!ds.transportLayer.importedBezelPoints) {
                    ds.transportLayer.importedBezelPoints = new Set();
                }
                ds.transportLayer.importedBezelPoints.add(item.pointName);
            }
            this.rebuildDiveGraph(true);
            if (dropPos) {
                const rep = ds.graph.find(item.pointName);
                if (rep && ds.coords.has(rep)) {
                    ds.coords.set(rep, { ...(ds.coords.get(rep) || {}), x: dropPos.x, y: dropPos.y });
                }
            }
            const afterList = this.getInstantiableItems(ds);
            const newlyUnlocked = afterList
                .filter(it => it.kind === 'prop' && !it.imported && !beforeProps.has(it.label))
                .map(it => it.label);

            ds.statusMsg = '';
            ds.statusKind = newlyUnlocked.length ? 'success' : 'info';
            View3.renderDiveOverlay(ds);
            return;
        }
    },

    openDiveMode() {
        const W = 760, H = 360;
        const st = Model3.getInstantiatedState();
        const savedItems = (st.canvasItems || []).map(it => ({ ...it }));
        const savedPoints = [...(st.points || [])];
        const savedCoords = new Map();
        if (st.coords instanceof Map) {
            st.coords.forEach((v, k) => savedCoords.set(k, { ...v }));
        }
        const hasSaved = savedCoords.size > 0;

        this.diveState = {
            W,
            H,
            canvasItems: savedItems,
            explicitPoints: savedPoints,
            graph: Model3.buildOrderGraph(savedItems, {
                includeLocals: false,
                includeFreePoints: false,
                extraPoints: savedPoints
            }),
            chains: [],
            coords: savedCoords,
            tool: 'drag',
            rayStart: null,
            rayPause: null,
            lastBeam: null,
            transport: null,
            transportLayer: null,
            transportStack: [],
            outerSnapshot: null,
            mirror: null,
            craft: null,
            superposeAnim: null,
            retraceAnim: null,
            certs: [],
            dragSelection: new Set(),
            dragAnchorRep: null,
            dragPreview: null,
            dragActive: null,
            statusMsg: '',
            statusKind: 'info'
        };
        this.rebuildDiveGraph(hasSaved);
        this.syncSpellBarWithDiveTool();
        View3.renderDiveOverlay(this.diveState);
    },

    syncSpellBarWithDiveTool() {
        const ds = this.diveState;
        if (ds && ds.tool === 'retrace' && (!ds.transportLayer || ds.transportLayer.kind === 'craft')) {
            ds.tool = 'drag';
        }
        const mappedSpell = ds ? (this.TOOL_TO_GEO_SPELL[ds.tool] || null) : null;
        if (ds && mappedSpell && Model.isSpellDisabled(mappedSpell)) {
            ds.tool = 'drag';
        }
        const nextSpell = ds ? (this.TOOL_TO_GEO_SPELL[ds.tool] || null) : null;
        if (Model.state.armedSpell !== nextSpell) {
            Model.state.armedSpell = nextSpell;
        }
        View.updateSpellAvailability?.();
    },

    collectOuterBezelIndicesToImport(ds) {
        if (!ds) return [];
        const topFrame = Model.state.proofStack?.[Model.state.proofStack.length - 1];
        const outerItems = topFrame?.outerItems || [];
        if (!outerItems.length) return [];

        const indices = new Set(ds.importedOuterBezelIndices || []);
        const canvasKeys = new Set((ds.canvasItems || []).map(it => Model3.canonicalFactKey(it.expr)));

        outerItems.forEach((it, idx) => {
            if (it.bezelLocked || it.imported) return;
            if (canvasKeys.has(Model3.canonicalFactKey(it.expr))) {
                indices.add(idx);
            }
        });
        return [...indices].sort((a, b) => a - b);
    },

    closeDiveMode() {
        if (this.diveState?._animFrame) {
            cancelAnimationFrame(this.diveState._animFrame);
        }
        const bezelIndicesToImport = this.collectOuterBezelIndicesToImport(this.diveState);
        if (this.diveState) {
            Model3.saveCanvasSnapshot(this.diveState);
        }
        this.diveState = null;
        if (this.GEO_SPELL_TO_TOOL[Model.state.armedSpell]) {
            Model.state.armedSpell = null;
            View.updateSpellAvailability?.();
        }
        View3.removeDiveOverlay();
        bezelIndicesToImport.forEach(bezelIdx => {
            Controller.importOuterBezelItem?.(bezelIdx);
        });
        View3.mountOrUpdateBlueprint();
        Controller.checkGoalSatisfied?.();
    },

    setDiveTool(tool) {
        const ds = this.diveState;
        if (!ds) return;
        const mappedSpell = this.TOOL_TO_GEO_SPELL[tool];
        if (mappedSpell && Model.isSpellDisabled(mappedSpell)) {
            ds.tool = 'drag';
            this.syncSpellBarWithDiveTool();
            ds.statusMsg = `${DATA.SPELLS[mappedSpell]?.name || tool} has no uses remaining.`;
            ds.statusKind = 'warn';
            View3.renderDiveOverlay(ds);
            return;
        }
        ds.tool = tool;
        ds.rayStart = null;
        ds.raySummary = null;
        ds.mirror = null;
        ds.craft = null;
        ds.dragActive = null;
        if (tool === 'drag') {
            this.refreshDragPreview(ds);
        } else {
            ds.dragPreview = null;
        }
        this.syncSpellBarWithDiveTool();
        if (tool === 'retrace') {
            ds.transport = null;
            if (!ds.transportLayer || ds.transportLayer.kind === 'craft') {
                ds.tool = 'drag';
                this.syncSpellBarWithDiveTool();
                ds.statusMsg = 'Retrace is only available inside a Transport, Superpose, or Mirror layer.';
                ds.statusKind = 'warn';
                View3.renderDiveOverlay(ds);
                return;
            }
            ds.statusMsg = '';
            ds.statusKind = 'info';
            View3.renderDiveOverlay(ds);
            return;
        }
        if (tool === 'mirror') {
            ds.transport = null;
            ds.mirror = { a: null, b: null, anim: null };
            ds.statusMsg = '';
            ds.statusKind = 'info';
            View3.renderDiveOverlay(ds);
            return;
        }
        if (tool === 'superpose') {
            ds.transport = null;
            ds.statusMsg = '';
            ds.statusKind = 'info';
            View3.renderDiveOverlay(ds);
            return;
        }
        if (tool === 'craft') {
            ds.transport = null;
            ds.craft = { pts: [] };
            ds.statusMsg = '';
            ds.statusKind = 'info';
            View3.renderDiveOverlay(ds);
            return;
        }
        if (tool === 'transport') {
            if (ds.transportLayer?.kind === 'craft' && ds.transportLayer.stage === 'two_box') {
                this.castCraftTransport();
                return;
            }
            ds.transport = {
                stage: 'select_set',
                selectedReps: new Set(),
                selectedPts: [],
                sourceRep: null,
                sourcePt: null,
                anchorRep: null,
                anchorPt: null,
                dirRep: null,
                dirPt: null,
                reflected: false,
                ghostPoints: []
            };
            ds.statusMsg = '';
        } else {
            ds.transport = null;
            if (tool === 'raytrace') {
                ds.statusMsg = '';
            } else {
                ds.statusMsg = '';
            }
        }
        ds.statusKind = 'info';
        View3.renderDiveOverlay(ds);
    },

    enforceDiveConstraints(movedRep) {
        const ds = this.diveState;
        if (!ds) return;
        ds.chains.forEach(chain => {
            if (chain.length < 3 || !chain.includes(movedRep)) return;
            const p0 = ds.coords.get(chain[0]);
            const pN = ds.coords.get(chain[chain.length - 1]);
            if (!p0 || !pN) return;
            for (let i = 1; i < chain.length - 1; i++) {
                const t = i / (chain.length - 1);
                const cur = ds.coords.get(chain[i]);
                if (cur) {
                    cur.x = p0.x + (pN.x - p0.x) * t;
                    cur.y = p0.y + (pN.y - p0.y) * t;
                }
            }
        });
    },

    wiggleDiveCanvas() {
        const ds = this.diveState;
        if (!ds) return;
        ds.lastBeam = null;
        ds.dragActive = null;
        if (ds.transport && ds.transport.stage !== 'select_set') ds.transport = null;

        if (!ds.transportLayer) {
            ds.genericSeed = (ds.genericSeed || 0) + 1;
            this.rebuildDiveGraph(false);
            ds.statusMsg = '';
            ds.statusKind = 'info';
            View3.renderDiveOverlay(ds);
            return;
        }

        ds.coords.forEach((p) => {
            if (!p.free) return;
            p.x = 90 + Math.random() * (ds.W - 180);
            p.y = 65 + Math.random() * (ds.H - 130);
        });

        // Randomize unfixed radii along SameRay while keeping same direction
        const cong = Model3.buildCanvasCongruence(ds.canvasItems);
        for (const entry of ds.graph.closedSameRays) {
            const [ro, ra, rb] = entry.split('|');
            const po = ds.coords.get(ro), pa = ds.coords.get(ra), pb = ds.coords.get(rb);
            if (!po || !pa || !pb) continue;
            const nameO = (ds.graph.groups.get(ro) || [ro])[0];
            const nameA = (ds.graph.groups.get(ra) || [ra])[0];
            const nameB = (ds.graph.groups.get(rb) || [rb])[0];
            if (!cong.isLenEqual({ kind: 'geo_seg', a: nameO, b: nameA }, { kind: 'geo_seg', a: nameO, b: nameB })) {
                const distB = Math.max(40, Math.hypot(pb.x - po.x, pb.y - po.y));
                const ux = (pb.x - po.x) / distB, uy = (pb.y - po.y) / distB;
                const r = distB * (0.45 + Math.random() * 0.42);
                pa.x = po.x + ux * r;
                pa.y = po.y + uy * r;
            }
        }
        this.applySameRayConstraints(ds, true);

        ds.statusMsg = '';
        ds.statusKind = 'info';
        View3.renderDiveOverlay(ds);
    },

    /* ---------------- Rigid-Motion Transport Tool & Inner Sub-Layer Membrane ---------------- */

    getSelectedTransportPointSet(ds = this.diveState) {
        const tr = ds?.transport;
        const pts = new Set();
        if (!tr || !ds?.graph) return pts;
        tr.selectedReps.forEach(rep => {
            (ds.graph.groups.get(rep) || [rep]).forEach(m => pts.add(m));
        });
        return pts;
    },

    expandTransportSelectionConnected() {
        const ds = this.diveState;
        const tr = ds?.transport;
        if (!ds || !tr || tr.stage !== 'select_set' || !tr.selectedReps.size) return;
        const queue = [...tr.selectedReps];
        while (queue.length) {
            const cur = queue.shift();
            (ds.graph.edges.get(cur) || []).forEach(nb => {
                if (!tr.selectedReps.has(nb)) {
                    tr.selectedReps.add(nb);
                    queue.push(nb);
                }
            });
        }
        tr.selectedPts = [...this.getSelectedTransportPointSet(ds)];
        ds.statusMsg = '';
        ds.statusKind = 'info';
        View3.renderDiveOverlay(ds);
    },

    getTransportStack(ds = this.diveState) {
        if (!ds) return [];
        if (!Array.isArray(ds.transportStack)) ds.transportStack = [];
        return ds.transportStack;
    },

    getAllTracePoints(ds = this.diveState) {
        const traces = new Set();
        this.getTransportStack(ds).forEach(frame => {
            frame.tracePoints?.forEach(p => traces.add(p));
        });
        return traces;
    },

    toSubscriptDigits(n) {
        const subs = ["₀", "₁", "₂", "₃", "₄", "₅", "₆", "₇", "₈", "₉"];
        return String(n).split("").map(ch => subs[Number(ch)] ?? ch).join("");
    },

    makeTracePointName(baseName, existingSet) {
        const _stackTraces = this.getAllTracePoints?.(this.diveState);
        if (_stackTraces && typeof existingSet?.add === 'function') {
            _stackTraces.forEach(t => existingSet.add(t));
        }
        // Strip any trailing subscript digits so nested traces become A₀, A₁, A₂...
        const root = String(baseName).replace(/[₀-₉]+$/, "");
        let idx = 0;
        let cand = `${root}${this.toSubscriptDigits(idx)}`;
        while (existingSet.has(cand)) {
            idx++;
            cand = `${root}${this.toSubscriptDigits(idx)}`;
        }
        existingSet.add(cand);
        return cand;
    },

    advanceTransportToTransform() {
        const ds = this.diveState;
        const tr = ds?.transport;
        if (!ds || !tr || !tr.selectedReps.size) return;
        const movedSet = this.getSelectedTransportPointSet(ds);
        const inv = this.checkGoalInvariantUnderMove(ds, movedSet);
        if (!inv.ok) {
            ds.statusMsg = `Cannot transport {${[...movedSet].join(", ")}}: ${inv.reason}.`;
            ds.statusKind = "warn";
            View3.renderDiveOverlay(ds);
            return;
        }
        tr.selectedPts = [...movedSet];
        tr.stage = "pick_source";
        ds.statusMsg = '';
        ds.statusKind = "info";
        View3.renderDiveOverlay(ds);
    },

    computeTransportGhostPoints(ds, tr, freeAnchorPos = null) {
        if (!ds || !tr || !tr.orderedReps?.length) return [];
        const anchorPos = freeAnchorPos || (tr.anchorRep ? ds.coords.get(tr.anchorRep) : null);
        const srcPos0 = ds.coords.get(tr.sourceRep);
        if (!anchorPos || !srcPos0) return [];

        if (!tr.dirRep || freeAnchorPos) {
            return tr.orderedReps.map((r, i) => {
                const orig = ds.coords.get(r) || srcPos0;
                return {
                    rep: r,
                    origPt: tr.orderedPts[i],
                    label: tr.orderedPts[i],
                    x: anchorPos.x + (orig.x - srcPos0.x),
                    y: anchorPos.y + (orig.y - srcPos0.y)
                };
            });
        }

        const dirPos = ds.coords.get(tr.dirRep);
        if (!dirPos) return [];
        const rayIdx = Math.max(1, tr.orderedPts.indexOf(tr.rayAlignPt));
        const srcRayPos = ds.coords.get(tr.orderedReps[rayIdx]) || srcPos0;
        const srcAng = Math.atan2(srcRayPos.y - srcPos0.y, srcRayPos.x - srcPos0.x);

        let maxOffLine = 0;
        const srcUx = Math.cos(srcAng), srcUy = Math.sin(srcAng);
        tr.orderedReps.forEach(r => {
            const p = ds.coords.get(r) || srcPos0;
            const perp = Math.abs(-(p.x - srcPos0.x) * srcUy + (p.y - srcPos0.y) * srcUx);
            if (perp > maxOffLine) maxOffLine = perp;
        });
        const is1D = maxOffLine < 10;

        const effAnchor = (tr.reflected && is1D) ? dirPos : anchorPos;
        const effDir = (tr.reflected && is1D) ? anchorPos : dirPos;
        const targetAng = Math.atan2(effDir.y - effAnchor.y, effDir.x - effAnchor.x);
        const ux = Math.cos(targetAng), uy = Math.sin(targetAng);
        const nx = -uy, ny = ux;
        const flipSign = (tr.reflected && !is1D) ? -1 : 1;

        return tr.orderedReps.map((r, i) => {
            const orig = ds.coords.get(r) || srcPos0;
            const dx = orig.x - srcPos0.x;
            const dy = orig.y - srcPos0.y;
            const along = dx * srcUx + dy * srcUy;
            const perp = (-dx * srcUy + dy * srcUx) * flipSign;
            return {
                rep: r,
                origPt: tr.orderedPts[i],
                label: tr.orderedPts[i],
                x: effAnchor.x + ux * along + nx * perp,
                y: effAnchor.y + uy * along + ny * perp
            };
        });
    },

    renderTransportGhostDirect(ds, tr, snapPos = null) {
        const ghostLayer = document.getElementById("geoDiveGhostLayer");
        if (!ghostLayer) {
            View3.renderDiveOverlay(ds);
            return;
        }
        const gPts = tr.ghostPoints || [];
        let html = "";
        if (snapPos) {
            html += `<circle class="geo-tr-snap-ring" cx="${snapPos.x}" cy="${snapPos.y}" r="18" />`;
        }
        const srcPos = ds.coords.get(tr.sourceRep);
        if (srcPos && gPts.length) {
            const ancPos = gPts[0];
            const dist = Math.hypot(ancPos.x - srcPos.x, ancPos.y - srcPos.y);
            if (dist > 6) {
                const mx = (srcPos.x + ancPos.x) / 2;
                const my = (srcPos.y + ancPos.y) / 2 - Math.min(55, dist * 0.22);
                html += `<path class="geo-superimposed-arc" d="M ${srcPos.x} ${srcPos.y} Q ${mx} ${my} ${ancPos.x} ${ancPos.y}" />`;
            }
        }
        for (let i = 0; i < gPts.length - 1; i++) {
            html += `<line class="geo-ghost-pinned-line" x1="${gPts[i].x}" y1="${gPts[i].y}" x2="${gPts[i + 1].x}" y2="${gPts[i + 1].y}" />`;
        }
        gPts.forEach(gp => {
            html += `<g class="geo-ghost-pinned-node"><circle cx="${gp.x}" cy="${gp.y}" r="11" /><text x="${gp.x}" y="${gp.y + 24}" text-anchor="middle">${View3.esc(gp.label)}</text></g>`;
        });
        ghostLayer.innerHTML = html;
    },

    startTransportAnchorDrag(pointName) {
        const ds = this.diveState;
        const tr = ds?.transport;
        if (!ds || !tr) return false;
        const rep = ds.graph.find(pointName);
        if (!tr.selectedReps?.has(rep)) return false;

        tr.selectedPts = [...this.getSelectedTransportPointSet(ds)];
        tr.sourceRep = rep;
        tr.sourcePt = pointName;
        tr.anchorRep = null;
        tr.anchorPt = null;
        tr.dirRep = null;
        tr.dirPt = null;
        tr.reflected = false;
        tr.orderedReps = [
            tr.sourceRep,
            ...[...tr.selectedReps].filter(r => r !== tr.sourceRep)
        ];
        tr.orderedPts = tr.orderedReps.map(r => (ds.graph.groups.get(r) || [r])[0]);
        tr.draggingAnchor = true;
        tr.snapRep = null;
        tr.snapPt = null;
        tr.stage = "pick_anchor";
        return true;
    },

    updateTransportAnchorDrag(mx, my) {
        const ds = this.diveState;
        const tr = ds?.transport;
        if (!ds || !tr || !tr.draggingAnchor) return;

        let bestRep = null;
        let bestPt = null;
        let bestDist = 28;
        ds.graph.groups.forEach((members, rep) => {
            const p = ds.coords.get(rep);
            if (!p) return;
            const d = Math.hypot(p.x - mx, p.y - my);
            if (d < bestDist) {
                bestDist = d;
                bestRep = rep;
                bestPt = members[0];
            }
        });

        tr.snapRep = bestRep;
        tr.snapPt = bestPt;
        const snapPos = bestRep ? ds.coords.get(bestRep) : null;
        const dragPos = snapPos || { x: mx, y: my };
        tr.ghostPoints = this.computeTransportGhostPoints(ds, tr, dragPos);
        this.renderTransportGhostDirect(ds, tr, snapPos);
    },

    finishTransportAnchorDrag() {
        const ds = this.diveState;
        const tr = ds?.transport;
        if (!ds || !tr || !tr.draggingAnchor) return;
        tr.draggingAnchor = false;

        if (!tr.snapRep) {
            tr.ghostPoints = [];
            tr.stage = "pick_source";
            ds.statusMsg = '';
            ds.statusKind = "warn";
            View3.renderDiveOverlay(ds);
            return;
        }

        const targetPt = tr.snapPt;
        tr.snapRep = null;
        tr.snapPt = null;
        tr.stage = "pick_anchor";
        this.handleTransportPointClick(targetPt);
    },

    toggleTransportReflect() {
        const ds = this.diveState;
        const tr = ds?.transport;
        if (!ds || !tr || !tr.dirRep) return;
        tr.reflected = !tr.reflected;
        tr.ghostPoints = this.computeTransportGhostPoints(ds, tr);
        const mapDesc = tr.reflected
            ? `${tr.sourcePt} -> ${tr.dirPt}, ray ${tr.sourcePt}${tr.rayAlignPt} -> ${tr.dirPt}${tr.anchorPt} (Reflected)`
            : `${tr.sourcePt} -> ${tr.anchorPt}, ray ${tr.sourcePt}${tr.rayAlignPt} -> ${tr.anchorPt}${tr.dirPt}`;
        ds.statusMsg = '';
        ds.statusKind = "info";
        View3.renderDiveOverlay(ds);
    },

    handleTransportPointClick(pointName) {
        const ds = this.diveState;
        const tr = ds?.transport;
        if (!ds || !tr) return;
        const rep = ds.graph.find(pointName);

        if (tr.stage === "select_set") {
            if (tr.selectedReps.has(rep)) {
                tr.selectedReps.delete(rep);
            } else {
                tr.selectedReps.add(rep);
            }
            tr.selectedPts = [...this.getSelectedTransportPointSet(ds)];
            ds.statusMsg = tr.selectedPts.length
                ? `Subset S = {${tr.selectedPts.join(", ")}}. Drag a gold point onto its target, or click Next: Set Transform.`
                : "Transport Step 1: Click points on the canvas to build subset S to transport.";
            ds.statusKind = "info";
            View3.renderDiveOverlay(ds);
            return;
        }

        if (tr.stage === "pick_source") {
            if (!tr.selectedReps.has(rep)) {
                ds.statusMsg = `${pointName} is not in S = {${tr.selectedPts.join(", ")}}. Drag or click a gold-selected point of S.`;
                ds.statusKind = "warn";
                View3.renderDiveOverlay(ds);
                return;
            }
            tr.sourceRep = rep;
            tr.sourcePt = pointName;
            tr.stage = "pick_anchor";
            ds.statusMsg = '';
            ds.statusKind = "info";
            View3.renderDiveOverlay(ds);
            return;
        }

        if (tr.stage === "pick_anchor") {
            tr.anchorRep = rep;
            tr.anchorPt = pointName;
            tr.reflected = false;

            const orderedReps = [
                tr.sourceRep,
                ...[...tr.selectedReps].filter(r => r !== tr.sourceRep)
            ];
            tr.orderedReps = orderedReps;
            tr.orderedPts = orderedReps.map(r => (ds.graph.groups.get(r) || [r])[0]);
            tr.ghostPoints = this.computeTransportGhostPoints(ds, tr);

            if (orderedReps.length === 1) {
                tr.stage = "ready";
                ds.statusMsg = '';
            } else {
                tr.stage = "pinned";
                ds.statusMsg = '';
            }
            ds.statusKind = "info";
            View3.renderDiveOverlay(ds);
            return;
        }

        if (tr.stage === "pinned") {
            if (rep === tr.anchorRep) {
                ds.statusMsg = '';
                ds.statusKind = "warn";
                View3.renderDiveOverlay(ds);
                return;
            }
            tr.dirRep = rep;
            tr.dirPt = pointName;

            const anchorPos = ds.coords.get(tr.anchorRep);
            const dirPos = ds.coords.get(rep);
            const ang = Math.atan2(dirPos.y - anchorPos.y, dirPos.x - anchorPos.x);

            let bestIdx = 1;
            let bestDelta = Infinity;
            for (let i = 1; i < tr.orderedReps.length; i++) {
                const curAng = Math.atan2(tr.ghostPoints[i].y - anchorPos.y, tr.ghostPoints[i].x - anchorPos.x);
                const d = Math.abs(Math.atan2(Math.sin(curAng - ang), Math.cos(curAng - ang)));
                if (d < bestDelta) {
                    bestDelta = d;
                    bestIdx = i;
                }
            }
            tr.rayAlignPt = tr.orderedPts[bestIdx];
            tr.ghostPoints = this.computeTransportGhostPoints(ds, tr);

            tr.stage = "ready";
            ds.statusMsg = '';
            ds.statusKind = "success";
            View3.renderDiveOverlay(ds);
        }
    },

    updateTransportGhostPivot(mx, my) {
        const ds = this.diveState;
        const tr = ds?.transport;
        if (!tr || tr.stage !== "pinned") return;
        const anchorPos = ds.coords.get(tr.anchorRep);
        if (!anchorPos) return;

        const ang = Math.atan2(my - anchorPos.y, mx - anchorPos.x);
        const src0 = ds.coords.get(tr.sourceRep);
        tr.ghostPoints = tr.orderedReps.map((r, i) => {
            const orig = ds.coords.get(r) || src0;
            const dist = Math.hypot(orig.x - src0.x, orig.y - src0.y) || (i * 110);
            return {
                rep: r,
                origPt: tr.orderedPts[i],
                label: tr.orderedPts[i],
                x: anchorPos.x + Math.cos(ang) * dist,
                y: anchorPos.y + Math.sin(ang) * dist
            };
        });
        this.renderTransportGhostDirect(ds, tr, null);
    },

    cloneExprWithPointMap(exprInput, ptMap) {
        const ast = Model.parseExpr(exprInput);
        if (!ast) return null;
        const mapPt = (p) => ptMap.get(p) || p;
        const mapTerm = (t) => {
            if (!t) return t;
            if (t.kind === "geo_zero") return { kind: "geo_zero" };
            if (t.kind === "geo_seg") return { kind: "geo_seg", a: mapPt(t.a), b: mapPt(t.b) };
            if (t.kind === "geo_add") return { kind: "geo_add", left: mapTerm(t.left), right: mapTerm(t.right) };
            return t;
        };
        if (ast.kind === "geo_between" || ast.kind === "geo_collinear" || ast.kind === "geo_on_segment") {
            return Model.formatExpr({ ...ast, a: mapPt(ast.a), b: mapPt(ast.b), c: mapPt(ast.c) });
        }
        if (ast.kind === "geo_same_ray") {
            return Model.formatExpr({ kind: "geo_same_ray", o: mapPt(ast.o), a: mapPt(ast.a), b: mapPt(ast.b) });
        }
        if (ast.kind === "geo_cong") {
            return Model.formatExpr({ kind: "geo_cong", a: mapPt(ast.a), b: mapPt(ast.b), c: mapPt(ast.c), d: mapPt(ast.d) });
        }
        if (ast.kind === "geo_point_eq" || ast.kind === "geo_neq") {
            return Model.formatExpr({ ...ast, left: mapPt(ast.left), right: mapPt(ast.right) });
        }
        if (ast.kind === "geo_len_eq") {
            return Model.formatExpr({ kind: "geo_len_eq", left: mapTerm(ast.left), right: mapTerm(ast.right) });
        }
        return null;
    },

    isExprPureInSet(exprInput, ptSet) {
        const ast = Model.parseExpr(exprInput);
        if (!ast || !Model3.GEO_KINDS.has(ast.kind)) return false;
        const allIn = (pts) => pts.every(p => ptSet.has(p));
        if (ast.kind === "geo_between" || ast.kind === "geo_collinear" || ast.kind === "geo_on_segment") return allIn([ast.a, ast.b, ast.c]);
        if (ast.kind === "geo_same_ray") return allIn([ast.o, ast.a, ast.b]);
        if (ast.kind === "geo_cong") return allIn([ast.a, ast.b, ast.c, ast.d]);
        if (ast.kind === "geo_point_eq" || ast.kind === "geo_neq") return allIn([ast.left, ast.right]);
        if (ast.kind === "geo_len_eq") {
            const checkTerm = (t) => {
                if (!t || t.kind === "geo_zero") return true;
                if (t.kind === "geo_seg") return ptSet.has(t.a) && ptSet.has(t.b);
                if (t.kind === "geo_add") return checkTerm(t.left) && checkTerm(t.right);
                return false;
            };
            return checkTerm(ast.left) && checkTerm(ast.right);
        }
        return false;
    },

    enterTransportLayer() {
        const ds = this.diveState;
        const tr = ds?.transport;
        if (!ds || !tr || tr.stage !== "ready") return;

        if (ds.transportLayer?.kind === 'craft' && ds.transportLayer.stage === 'two_box') {
            this.executeCraftTransport();
            return;
        }

        const stack = this.getTransportStack(ds);
        const movedSet = this.getSelectedTransportPointSet(ds);
        const inv = this.checkGoalInvariantUnderMove(ds, movedSet);
        if (!inv.ok) {
            ds.statusMsg = `Cannot transport {${[...movedSet].join(", ")}}: ${inv.reason}.`;
            ds.statusKind = "warn";
            View3.renderDiveOverlay(ds);
            return;
        }

        const existingNames = new Set([...(ds.graph?.points || []), ...ds.explicitPoints]);

        // Moved points KEEP their real names (A, B); trace names (A₀, B₀) live in the bezel unless needed for disambiguation
        const origToTrace = new Map();
        const traceToOrig = new Map();
        movedSet.forEach(p => {
            const trName = this.makeTracePointName(p, existingNames);
            origToTrace.set(p, trName);
            traceToOrig.set(trName, p);
        });
        const tracePoints = new Set(origToTrace.values());

        const traceCoordByName = new Map();
        movedSet.forEach(p => {
            const r = ds.graph.find(p);
            const pos = ds.coords.get(r);
            const trName = origToTrace.get(p);
            if (pos && trName) traceCoordByName.set(trName, { ...pos });
        });

        const ghostCoordByMoved = new Map();
        (tr.ghostPoints || []).forEach(gp => {
            (ds.graph.groups.get(gp.rep) || [gp.origPt]).forEach(m => {
                if (movedSet.has(m)) ghostCoordByMoved.set(m, { x: gp.x, y: gp.y });
            });
        });

        const parentSnapshot = {
            canvasItems: ds.canvasItems.map(it => ({ ...it })),
            explicitPoints: [...ds.explicitPoints],
            coords: new Map([...ds.coords.entries()].map(([k, v]) => [k, { ...v }])),
            certs: [...ds.certs]
        };

        // Determine effective anchor & ray alignment (accounting for 1D reflection + self-transport disambiguation)
        const srcPos0 = ds.coords.get(tr.sourceRep);
        let is1D = true;
        if (tr.dirRep && tr.orderedReps?.length > 2 && srcPos0) {
            const rayIdx = Math.max(1, tr.orderedPts.indexOf(tr.rayAlignPt));
            const srcRayPos = ds.coords.get(tr.orderedReps[rayIdx]) || srcPos0;
            const ang0 = Math.atan2(srcRayPos.y - srcPos0.y, srcRayPos.x - srcPos0.x);
            const ux0 = Math.cos(ang0), uy0 = Math.sin(ang0);
            is1D = tr.orderedReps.every(r => {
                const p = ds.coords.get(r) || srcPos0;
                return Math.abs(-(p.x - srcPos0.x) * uy0 + (p.y - srcPos0.y) * ux0) < 10;
            });
        }

        const rawAnchorPt = (tr.reflected && is1D && tr.dirPt) ? tr.dirPt : tr.anchorPt;
        const rawDirPt = (tr.reflected && is1D && tr.dirPt) ? tr.anchorPt : tr.dirPt;
        const effAnchorPt = origToTrace.get(rawAnchorPt) || rawAnchorPt;
        const effDirPt = rawDirPt ? (origToTrace.get(rawDirPt) || rawDirPt) : null;

        // Only traces explicitly used in defining the transport stay in the room for disambiguation
        const requiredTraces = new Set();
        if (tracePoints.has(effAnchorPt)) requiredTraces.add(effAnchorPt);
        if (effDirPt && tracePoints.has(effDirPt)) requiredTraces.add(effDirPt);

        // Inner room gets: pure moved facts + pure stationary facts + spawned landing facts
        // Outer bezel gets: trace-rewritten facts + rigid-motion invariants (AB ≅ A₀B₀) + uninstantiated outer facts
        const innerCanvas = [];
        const bezelItems = [];
        const seenBezel = new Set();
        const pushBezel = (expr) => {
            if (!expr) return;
            const norm = Model.formatExpr(Model.parseExpr(expr) || expr);
            if (!seenBezel.has(norm)) {
                seenBezel.add(norm);
                bezelItems.push({ expr: norm });
            }
        };

        ds.canvasItems.forEach(it => {
            const pts = this.collectExprPointNames(it.expr);
            const touchesMoved = [...pts].some(p => movedSet.has(p));
            if (this.isExprInvariantUnderMove(it.expr, movedSet)) {
                innerCanvas.push({ expr: it.expr });
            }
            if (touchesMoved) {
                const traced = this.cloneExprWithPointMap(it.expr, origToTrace);
                if (traced) pushBezel(traced);
            }
        });

        const sArr = [...movedSet];
        for (let i = 0; i < sArr.length; i++) {
            for (let j = i + 1; j < sArr.length; j++) {
                const p = sArr[i], q = sArr[j];
                const tp = origToTrace.get(p), tq = origToTrace.get(q);
                pushBezel(`${p}${q} ≅ ${tp}${tq}`);
            }
        }

        const parentBezel = ds.transportLayer?.bezelItems || (Model.getActiveItems() || []);
        parentBezel.forEach(it => {
            const ast = Model.parseExpr(it.expr);
            if (!ast || !Model3.GEO_KINDS.has(ast.kind)) return;
            const expr = this.isExprInvariantUnderMove(ast, movedSet)
                ? Model.formatExpr(ast)
                : this.cloneExprWithPointMap(it.expr, origToTrace);
            if (expr) pushBezel(expr);
        });

        const spawnedFacts = [];
        const anchorEq = `${tr.sourcePt} = ${effAnchorPt}`;
        innerCanvas.push({ expr: anchorEq });
        spawnedFacts.push(anchorEq);

        if (effDirPt && tr.rayAlignPt) {
            const rayFact = `SameRay(${effAnchorPt}, ${tr.rayAlignPt}, ${effDirPt})`;
            innerCanvas.push({ expr: rayFact });
            spawnedFacts.push(rayFact);
        }

        const frame = {
            depth: stack.length + 1,
            origPoints: movedSet,
            movedPoints: movedSet,
            tracePoints,
            requiredTraces,
            traceCoordByName,
            bezelItems,
            origToTrace,
            traceToOrig,
            reflected: Boolean(tr.reflected),
            sourcePt: tr.sourcePt,
            anchorPt: effAnchorPt,
            dirPt: effDirPt || null,
            rayAlignPt: tr.rayAlignPt || null,
            spawnedFacts,
            nestedExports: [],
            parentSnapshot,
            allowedFloorItems: Model.getActiveItems() || [],
            blockedItems: []
        };
        stack.push(frame);
        ds.transportLayer = frame;

        ds.canvasItems = innerCanvas;
        const nextExplicit = [];
        ds.explicitPoints.forEach(p => {
            if (!movedSet.has(p) && !nextExplicit.includes(p)) nextExplicit.push(p);
        });
        requiredTraces.forEach(tp => { if (!nextExplicit.includes(tp)) nextExplicit.push(tp); });
        movedSet.forEach(p => { if (!nextExplicit.includes(p)) nextExplicit.push(p); });
        ds.explicitPoints = nextExplicit;

        const nextCoords = new Map();
        ds.coords.forEach((pos, rep) => {
            const members = ds.graph.groups.get(rep) || [rep];
            if (!members.every(m => movedSet.has(m))) {
                nextCoords.set(rep, { ...pos });
            }
        });
        requiredTraces.forEach(trName => {
            const pos = traceCoordByName.get(trName);
            if (pos) nextCoords.set(trName, { ...pos });
        });
        ghostCoordByMoved.forEach((pos, m) => nextCoords.set(m, { ...pos }));
        ds.coords = nextCoords;

        ds.transport = null;
        ds.tool = "drag";
        this.syncSpellBarWithDiveTool();
        ds.rayStart = null;
        ds.rayPause = null;
        ds.lastBeam = null;

        this.rebuildDiveGraph(true);
        ds.graph.groups.forEach((members, rep) => {
            const hasStat = members.some(m => !movedSet.has(m));
            if (hasStat) return;
            const movedMember = members.find(m => ghostCoordByMoved.has(m));
            if (movedMember && ds.coords.has(rep)) {
                const gp = ghostCoordByMoved.get(movedMember);
                const prev = ds.coords.get(rep);
                ds.coords.set(rep, { ...prev, x: gp.x, y: gp.y });
            }
        });
        this.applySameRayConstraints(ds, true);

        ds.statusMsg = '';
        ds.statusKind = "info";
        View3.renderDiveOverlay(ds);
    },

    computeExportableTransportInvariants(ds = this.diveState) {
        const tl = ds?.transportLayer;
        if (!ds || !tl) return [];
        if (tl.kind === 'craft' && tl.craftClaim) {
            const { src, dst, expr } = tl.craftClaim;
            const allMatched = src.every((sp, i) => ds.graph.find(sp) === ds.graph.find(dst[i]));
            return allMatched ? [expr] : [];
        }
        const stack = this.getTransportStack(ds);
        const isTopLevelReturn = stack.length <= 1;
        const movedSet = tl.movedPoints;
        const untrace = (p) => tl.traceToOrig.get(p) || p;
        const cong = Model3.buildCanvasCongruence(ds.canvasItems, { closeSameRay: false });
        const parentExprs = new Set((tl.parentSnapshot?.canvasItems || []).map(it => Model.formatExpr(Model.parseExpr(it.expr))));
        const allStationaryPts = [...new Set([...(ds.graph?.points || []), ...Model3.getAvailablePoints()])]
            .filter(p => !movedSet.has(p));

        // Map each moved point p in S to all stationary/trace points x it is explicitly certified equal to (un-traced)
        const matchedStationary = (movedPt) => {
            if (!movedSet.has(movedPt)) return [];
            const rM = cong.findPt(movedPt);
            const out = new Set();
            allStationaryPts.forEach(st => {
                if (cong.findPt(st) === rM) out.add(untrace(st));
            });
            return [...out];
        };

        const isPairCertified = (a, b, c, d) => {
            const abToCd = movedSet.has(a) && movedSet.has(b)
                && matchedStationary(a).includes(c) && matchedStationary(b).includes(d);
            const cdToAb = movedSet.has(c) && movedSet.has(d)
                && matchedStationary(c).includes(a) && matchedStationary(d).includes(b);
            return abToCd || cdToAb;
        };

        const goalAst = Model.parseExpr(Model.state.currentGoalAst || Model.state.currentGoal);
        let levelUsesCong = false;
        const goalCandidates = [];
        const walkGoal = (g) => {
            if (!g || typeof g !== "object") return;
            if (g.kind === "geo_cong") {
                levelUsesCong = true;
                goalCandidates.push(g);
            } else if (g.kind === "geo_len_eq") {
                goalCandidates.push(g);
            }
            if (g.left) walkGoal(g.left);
            if (g.right) walkGoal(g.right);
        };
        walkGoal(goalAst);

        const exported = [];
        const seen = new Set();
        const pushExpr = (exprStr) => {
            if (!exprStr || seen.has(exprStr) || parentExprs.has(exprStr)) return;
            if (isTopLevelReturn && Model.hasExpression?.(exprStr)) return;
            seen.add(exprStr);
            exported.push(exprStr);
        };

        // 0. Carry back pure invariants returned from nested child transports (un-tracing S₀ -> S)
        const isPureSeg = (u, v) => (movedSet.has(u) && movedSet.has(v)) || (!movedSet.has(u) && !movedSet.has(v));
        (tl.nestedExports || []).forEach(rawExpr => {
            const ast = Model.parseExpr(rawExpr);
            if (!ast) return;
            if (ast.kind === "geo_cong" && isPureSeg(ast.a, ast.b) && isPureSeg(ast.c, ast.d)) {
                pushExpr(Model.formatExpr({ kind: "geo_cong", a: untrace(ast.a), b: untrace(ast.b), c: untrace(ast.c), d: untrace(ast.d) }));
            } else if (ast.kind === "geo_len_eq" && ast.left?.kind === "geo_seg" && ast.right?.kind === "geo_seg") {
                if (isPureSeg(ast.left.a, ast.left.b) && isPureSeg(ast.right.a, ast.right.b)) {
                    pushExpr(Model.formatExpr({
                        kind: "geo_len_eq",
                        left: { kind: "geo_seg", a: untrace(ast.left.a), b: untrace(ast.left.b) },
                        right: { kind: "geo_seg", a: untrace(ast.right.a), b: untrace(ast.right.b) }
                    }));
                }
            }
        });

        // Superpose layers eliminate an existing congruence rather than proving a new one directly:
        // only invariants explicitly certified inside (e.g. Identity Craft, Ruler Flip, nested Transport) cross back out.
        if (tl.kind === "superpose" || tl.kind === "mirror") return exported;

        // 1. Prioritize exact goal formulas certified by coincidences
        goalCandidates.forEach(g => {
            if (g.kind === "geo_cong" && isPairCertified(g.a, g.b, g.c, g.d)) {
                pushExpr(Model.formatExpr(g));
            } else if (g.kind === "geo_len_eq" && g.left?.kind === "geo_seg" && g.right?.kind === "geo_seg") {
                if (isPairCertified(g.left.a, g.left.b, g.right.a, g.right.b)) {
                    pushExpr(Model.formatExpr(g));
                }
            }
        });

        if (exported.length) return exported;

        // 2. Otherwise export newly certified segment congruences from matched endpoints
        const sArr = [...movedSet];
        for (let i = 0; i < sArr.length; i++) {
            for (let j = i; j < sArr.length; j++) {
                if (i === j && sArr.length > 1) continue;
                const p = sArr[i], q = sArr[j];
                const mx = matchedStationary(p);
                const my = matchedStationary(q);
                mx.forEach(x => {
                    my.forEach(y => {
                        const fmt = levelUsesCong ? `${p}${q} ≅ ${x}${y}` : `|${p}${q}| = |${x}${y}|`;
                        pushExpr(fmt);
                    });
                });
            }
        }
        return exported;
    },

    emergeTransportLayer() {
        const ds = this.diveState;
        const stack = this.getTransportStack(ds);
        if (!ds || !stack.length) return;

        const exported = this.computeExportableTransportInvariants(ds);
        const popped = stack.pop();
        const snap = popped.parentSnapshot;

        ds.canvasItems = snap.canvasItems;
        ds.explicitPoints = snap.explicitPoints;
        ds.coords = snap.coords;
        ds.certs = snap.certs;
        ds.transportLayer = stack.length ? stack[stack.length - 1] : null;
        ds.transport = null;
        ds.rayStart = null;
        ds.rayPause = null;
        ds.lastBeam = null;

        exported.forEach(exprStr => {
            ds.canvasItems.push({ expr: exprStr });
            if (!ds.certs.includes(exprStr)) ds.certs.push(exprStr);
            if (ds.transportLayer) {
                ds.transportLayer.nestedExports.push(exprStr);
            } else {
                Controller.spawnExpression(exprStr, { derived: true });
            }
        });

        this.rebuildDiveGraph(true);
        const destLabel = ds.transportLayer ? `Depth ${ds.transportLayer.depth}` : "Outer Canvas";
        if (exported.length) {
            ds.statusMsg = '';
            ds.statusKind = "success";
        } else {
            ds.statusMsg = '';
            ds.statusKind = "warn";
        }
        View3.renderDiveOverlay(ds);
    },

    cancelTransport() {
        const ds = this.diveState;
        if (!ds) return;
        // If currently configuring a new transport (not discarding the active layer), just clear the setup
        if (ds.transport) {
            ds.transport = null;
            ds.tool = "drag";
            this.syncSpellBarWithDiveTool();
            ds.statusMsg = '';
            ds.statusKind = "info";
            View3.renderDiveOverlay(ds);
            return;
        }
        const stack = this.getTransportStack(ds);
        if (stack.length) {
            const popped = stack.pop();
            const snap = popped.parentSnapshot;
            ds.canvasItems = snap.canvasItems;
            ds.explicitPoints = snap.explicitPoints;
            ds.coords = snap.coords;
            ds.certs = snap.certs;
            ds.transportLayer = stack.length ? stack[stack.length - 1] : null;
            this.rebuildDiveGraph(true);
            ds.tool = "drag";
            this.syncSpellBarWithDiveTool();
            ds.statusMsg = ds.transportLayer
                ? `Discarded Depth ${popped.depth}; returned to Depth ${ds.transportLayer.depth}.`
                : "Transport layer discarded.";
            ds.statusKind = "info";
            View3.renderDiveOverlay(ds);
        }
    },

    /* ---------------- Pass 1: Ruler Flip, Chained Superpose, Identity Craft ---------------- */

    handleMirrorPointClick(pointName) {
        const ds = this.diveState;
        if (!ds || ds.mirror?.anim) return;
        if (!ds.mirror) ds.mirror = { a: null, b: null, anim: null };

        if (!ds.mirror.a) {
            ds.mirror.a = pointName;
            ds.statusMsg = '';
            ds.statusKind = 'info';
            View3.renderDiveOverlay(ds);
            return;
        }

        const a = ds.mirror.a;
        const b = pointName;
        if (ds.graph.find(a) === ds.graph.find(b)) {
            ds.statusMsg = '';
            ds.statusKind = 'warn';
            View3.renderDiveOverlay(ds);
            return;
        }

        ds.mirror.b = b;
        this.animateMirrorReflection(a, b);
    },

    animateMirrorReflection(a, b) {
        const ds = this.diveState;
        if (!ds) return;
        const rA = ds.graph.find(a);
        const rB = ds.graph.find(b);
        const p1 = ds.coords.get(rA);
        const p2 = ds.coords.get(rB);
        if (!p1 || !p2) return;

        const mx = (p1.x + p2.x) * 0.5;
        const my = (p1.y + p2.y) * 0.5;
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const ux = dx / dist;
        const uy = dy / dist;
        const nx = -uy;
        const ny = ux;

        const clampX = x => Math.max(28, Math.min(ds.W - 28, x));
        const clampY = y => Math.max(32, Math.min(ds.H - 28, y));
        const reflectedCoords = new Map();
        const animNodes = [];
        ds.graph.groups.forEach((members, rep) => {
            const p = ds.coords.get(rep);
            if (!p) return;
            const proj = (p.x - mx) * ux + (p.y - my) * uy;
            const rx = clampX(p.x - 2 * proj * ux);
            const ry = clampY(p.y - 2 * proj * uy);
            reflectedCoords.set(rep, { x: rx, y: ry });
            animNodes.push({
                rep,
                label: members.join('='),
                sx: p.x, sy: p.y,
                ex: rx, ey: ry,
                x: p.x, y: p.y
            });
        });

        const start = performance.now();
        const duration = 560;
        const step = (now) => {
            if (!this.diveState || this.diveState !== ds) return;
            const rawT = Math.min(1, (now - start) / duration);
            const ease = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
            animNodes.forEach(n => {
                n.x = n.sx + (n.ex - n.sx) * ease;
                n.y = n.sy + (n.ey - n.sy) * ease;
            });
            ds.mirror = {
                a, b,
                anim: {
                    a, b, mx, my, nx, ny,
                    pA: { x: p1.x, y: p1.y },
                    pB: { x: p2.x, y: p2.y },
                    nodes: animNodes,
                    progress: ease
                }
            };
            View3.renderDiveOverlay(ds);
            if (rawT < 1) {
                ds._animFrame = requestAnimationFrame(step);
            } else {
                ds.mirror = null;
                this.enterMirrorLayer(a, b, reflectedCoords);
            }
        };
        ds._animFrame = requestAnimationFrame(step);
    },

    enterMirrorLayer(a, b, reflectedCoordsByRep) {
        const ds = this.diveState;
        if (!ds) return;
        const stack = this.getTransportStack(ds);
        const allPts = [...(ds.graph?.points || [])];
        const movedSet = new Set(allPts);
        const existingNames = new Set([...allPts, ...ds.explicitPoints]);

        // Create trace names for ALL reflected points; only A₀, B₀ stay in the room for disambiguation
        const origToTrace = new Map();
        const traceToOrig = new Map();
        allPts.forEach(p => {
            const trName = this.makeTracePointName(p, existingNames);
            existingNames.add(trName);
            origToTrace.set(p, trName);
            traceToOrig.set(trName, p);
        });
        const tracePoints = new Set(origToTrace.values());
        const trA = origToTrace.get(a);
        const trB = origToTrace.get(b);
        const requiredTraces = new Set([trA, trB].filter(Boolean));

        const traceCoordByName = new Map();
        allPts.forEach(p => {
            const rep = ds.graph.find(p);
            const pos = ds.coords.get(rep);
            const trName = origToTrace.get(p);
            if (pos && trName) traceCoordByName.set(trName, { x: pos.x, y: pos.y });
        });

        const movedCoordByName = new Map();
        allPts.forEach(p => {
            const rep = ds.graph.find(p);
            const pos = reflectedCoordsByRep.get(rep) || ds.coords.get(rep);
            if (pos) movedCoordByName.set(p, { x: pos.x, y: pos.y });
        });

        const parentSnapshot = {
            canvasItems: ds.canvasItems.map(it => ({ ...it })),
            explicitPoints: [...ds.explicitPoints],
            coords: new Map([...ds.coords.entries()].map(([k, v]) => [k, { ...v }])),
            certs: [...ds.certs]
        };

        const innerCanvas = ds.canvasItems.map(it => ({ ...it }));
        const eq1 = `${trA} = ${b}`;
        const eq2 = `${trB} = ${a}`;
        const congInv = `${trA}${trB} ≅ ${a}${b}`;
        innerCanvas.push({ expr: eq1 });
        innerCanvas.push({ expr: eq2 });
        innerCanvas.push({ expr: congInv });

        // Populate outer bezel with trace-rewritten facts + rigid-motion distance invariants
        const bezelItems = [];
        const seenBezel = new Set();
        const pushBezel = (expr) => {
            if (!expr) return;
            const norm = Model.formatExpr(Model.parseExpr(expr) || expr);
            if (!seenBezel.has(norm)) {
                seenBezel.add(norm);
                bezelItems.push({ expr: norm });
            }
        };

        ds.canvasItems.forEach(it => {
            const traced = this.cloneExprWithPointMap(it.expr, origToTrace);
            if (traced) pushBezel(traced);
        });

        for (let i = 0; i < allPts.length; i++) {
            for (let j = i + 1; j < allPts.length; j++) {
                const p = allPts[i], q = allPts[j];
                const tp = origToTrace.get(p), tq = origToTrace.get(q);
                pushBezel(`${p}${q} ≅ ${tp}${tq}`);
            }
        }

        const parentBezel = ds.transportLayer?.bezelItems || (Model.getActiveItems() || []);
        parentBezel.forEach(it => {
            const astItem = Model.parseExpr(it.expr);
            if (!astItem || !Model3.GEO_KINDS.has(astItem.kind)) return;
            const expr = this.isExprInvariantUnderMove(astItem, movedSet)
                ? Model.formatExpr(astItem)
                : this.cloneExprWithPointMap(it.expr, origToTrace);
            if (expr) pushBezel(expr);
        });

        const frame = {
            kind: 'mirror',
            mirrorPair: [a, b],
            depth: stack.length + 1,
            origPoints: movedSet,
            movedPoints: movedSet,
            tracePoints,
            requiredTraces,
            traceCoordByName,
            bezelItems,
            origToTrace,
            traceToOrig,
            spawnedFacts: [eq1, eq2, congInv],
            nestedExports: [],
            parentSnapshot,
            allowedFloorItems: Model.getActiveItems() || [],
            blockedItems: []
        };
        stack.push(frame);
        ds.transportLayer = frame;

        ds.canvasItems = innerCanvas;
        const nextExplicit = [...ds.explicitPoints];
        [trA, trB, ...allPts].forEach(p => {
            if (p && !nextExplicit.includes(p)) nextExplicit.push(p);
        });
        ds.explicitPoints = nextExplicit;

        ds.transport = null;
        ds.mirror = null;
        ds.rayStart = null;
        ds.rayPause = null;
        ds.lastBeam = null;
        ds.tool = 'drag';
        this.syncSpellBarWithDiveTool();

        this.rebuildDiveGraph(true);

        ds.graph.groups.forEach((members, rep) => {
            const mvMember = members.find(m => movedCoordByName.has(m));
            if (mvMember) {
                const pos = movedCoordByName.get(mvMember);
                ds.coords.set(rep, { ...(ds.coords.get(rep) || {}), x: pos.x, y: pos.y });
            }
        });
        this.applySameRayConstraints(ds, true);

        ds.statusMsg = '';
        ds.statusKind = 'success';
        View3.renderDiveOverlay(ds);
    },

    getSuperposableCongruences(ds = this.diveState) {
        if (!ds) return [];
        const list = [];
        const seen = new Set();
        const add = (rawExpr, onCanvas) => {
            const ast = Model.parseExpr(rawExpr);
            if (!ast || ast.kind !== 'geo_cong') return;
            const label = Model.formatExpr(ast);
            if (seen.has(label)) return;
            seen.add(label);
            list.push({ expr: label, ast, onCanvas });
        };
        (ds.canvasItems || []).forEach(it => add(it.expr, true));
        if (!ds.transportLayer) {
            (Model.getActiveItems() || []).forEach(it => add(it.expr, false));
        }
        return list;
    },

    superposeCongruence(exprStr) {
        const ds = this.diveState;
        if (!ds || ds.superposeAnim) return;
        const ast = Model.parseExpr(exprStr);
        if (!ast || ast.kind !== 'geo_cong') return;
        const normExpr = Model.formatExpr(ast);

        // Auto-instantiate from floor if invoked at Depth 0
        if (!ds.transportLayer) {
            const onCanvas = ds.canvasItems.some(it => Model.formatExpr(Model.parseExpr(it.expr)) === normExpr);
            if (!onCanvas) {
                ds.canvasItems.push({ expr: normExpr });
                this.rebuildDiveGraph(true);
            }
        }

        const rA = ds.graph.find(ast.a);
        const rB = ds.graph.find(ast.b);
        const rC = ds.graph.find(ast.c);
        const rD = ds.graph.find(ast.d);
        const pA = ds.coords.get(rA), pB = ds.coords.get(rB);
        const pC = ds.coords.get(rC), pD = ds.coords.get(rD);
        if (!pA || !pB || !pC || !pD) {
            ds.statusMsg = `Instantiate ${normExpr} onto the canvas first.`;
            ds.statusKind = 'warn';
            View3.renderDiveOverlay(ds);
            return;
        }

        if (rA === rC && rB === rD) {
            ds.statusMsg = `${ast.a}${ast.b} and ${ast.c}${ast.d} are already superposed in this layer.`;
            ds.statusKind = 'warn';
            View3.renderDiveOverlay(ds);
            return;
        }

        // Chained Superpose: carry the full equivalence classes of A and B rigidly onto C and D
        const movedSet = new Set();
        [rA, rB].forEach(rep => {
            (ds.graph.groups.get(rep) || [rep]).forEach(m => movedSet.add(m));
        });

        const inv = this.checkGoalInvariantUnderMove(ds, movedSet);
        if (!inv.ok) {
            ds.statusMsg = `Cannot superpose ${normExpr}: ${inv.reason}.`;
            ds.statusKind = 'warn';
            View3.renderDiveOverlay(ds);
            return;
        }

        const angSrc = Math.atan2(pB.y - pA.y, pB.x - pA.x);
        const angDst = Math.atan2(pD.y - pC.y, pD.x - pC.x);
        const dAng = Math.atan2(Math.sin(angDst - angSrc), Math.cos(angDst - angSrc));

        const start = performance.now();
        const duration = 380;
        const step = (now) => {
            if (!this.diveState || this.diveState !== ds) return;
            const rawT = Math.min(1, (now - start) / duration);
            const ease = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
            const tx = pA.x + (pC.x - pA.x) * ease;
            const ty = pA.y + (pC.y - pA.y) * ease;
            const curAng = dAng * ease;
            const cos = Math.cos(curAng), sin = Math.sin(curAng);
            const dx = pB.x - pA.x, dy = pB.y - pA.y;
            const bx = tx + dx * cos - dy * sin;
            const by = ty + dx * sin + dy * cos;
            ds.superposeAnim = {
                aLabel: (ds.graph.groups.get(rA) || [ast.a]).join('='),
                bLabel: (ds.graph.groups.get(rB) || [ast.b]).join('='),
                ax: tx, ay: ty, bx, by
            };
            View3.renderDiveOverlay(ds);
            if (rawT < 1) {
                ds._animFrame = requestAnimationFrame(step);
            } else {
                ds.superposeAnim = null;
                this.enterSuperposeLayer(ast, normExpr, movedSet, {
                    [rA]: { x: pC.x, y: pC.y },
                    [rB]: { x: pD.x, y: pD.y }
                });
            }
        };
        ds._animFrame = requestAnimationFrame(step);
    },

    enterSuperposeLayer(ast, exprStr, movedSet, targetCoordsByRep) {
        const ds = this.diveState;
        if (!ds) return;
        const stack = this.getTransportStack(ds);
        const existingNames = new Set([...(ds.graph?.points || []), ...ds.explicitPoints]);

        const origToTrace = new Map();
        const traceToOrig = new Map();
        movedSet.forEach(p => {
            const trName = this.makeTracePointName(p, existingNames);
            origToTrace.set(p, trName);
            traceToOrig.set(trName, p);
        });
        const tracePoints = new Set(origToTrace.values());

        const traceCoordByName = new Map();
        movedSet.forEach(p => {
            const r = ds.graph.find(p);
            const pos = ds.coords.get(r);
            const trName = origToTrace.get(p);
            if (pos && trName) traceCoordByName.set(trName, { ...pos });
        });

        const movedCoordByName = new Map();
        movedSet.forEach(p => {
            const r = ds.graph.find(p);
            const tPos = targetCoordsByRep[r] || ds.coords.get(r);
            if (tPos) movedCoordByName.set(p, { x: tPos.x, y: tPos.y });
        });

        const parentSnapshot = {
            canvasItems: ds.canvasItems.map(it => ({ ...it })),
            explicitPoints: [...ds.explicitPoints],
            coords: new Map([...ds.coords.entries()].map(([k, v]) => [k, { ...v }])),
            certs: [...ds.certs]
        };

        const effC = origToTrace.get(ast.c) || ast.c;
        const effD = origToTrace.get(ast.d) || ast.d;
        const requiredTraces = new Set();
        if (tracePoints.has(effC)) requiredTraces.add(effC);
        if (tracePoints.has(effD)) requiredTraces.add(effD);

        const innerCanvas = [];
        const bezelItems = [];
        const seenBezel = new Set();
        const pushBezel = (expr) => {
            if (!expr) return;
            const norm = Model.formatExpr(Model.parseExpr(expr) || expr);
            if (!seenBezel.has(norm)) {
                seenBezel.add(norm);
                bezelItems.push({ expr: norm });
            }
        };

        ds.canvasItems.forEach(it => {
            const pts = this.collectExprPointNames(it.expr);
            const touchesMoved = [...pts].some(p => movedSet.has(p));
            if (this.isExprInvariantUnderMove(it.expr, movedSet)) {
                innerCanvas.push({ expr: it.expr });
            }
            if (touchesMoved) {
                const traced = this.cloneExprWithPointMap(it.expr, origToTrace);
                if (traced) pushBezel(traced);
            }
        });

        const sArr = [...movedSet];
        for (let i = 0; i < sArr.length; i++) {
            for (let j = i + 1; j < sArr.length; j++) {
                const p = sArr[i], q = sArr[j];
                const tp = origToTrace.get(p), tq = origToTrace.get(q);
                pushBezel(`${p}${q} ≅ ${tp}${tq}`);
            }
        }

        const parentBezel = ds.transportLayer?.bezelItems || (Model.getActiveItems() || []);
        parentBezel.forEach(it => {
            const astItem = Model.parseExpr(it.expr);
            if (!astItem || !Model3.GEO_KINDS.has(astItem.kind)) return;
            const expr = this.isExprInvariantUnderMove(astItem, movedSet)
                ? Model.formatExpr(astItem)
                : this.cloneExprWithPointMap(it.expr, origToTrace);
            if (expr) pushBezel(expr);
        });

        const eq1 = `${ast.a} = ${effC}`;
        const eq2 = `${ast.b} = ${effD}`;
        innerCanvas.push({ expr: eq1 });
        innerCanvas.push({ expr: eq2 });

        const frame = {
            kind: 'superpose',
            superposeExpr: exprStr,
            depth: stack.length + 1,
            origPoints: movedSet,
            movedPoints: movedSet,
            tracePoints,
            requiredTraces,
            traceCoordByName,
            bezelItems,
            origToTrace,
            traceToOrig,
            spawnedFacts: [eq1, eq2],
            nestedExports: [],
            parentSnapshot,
            allowedFloorItems: Model.getActiveItems() || [],
            blockedItems: []
        };
        stack.push(frame);
        ds.transportLayer = frame;

        ds.canvasItems = innerCanvas;
        const nextExplicit = [];
        ds.explicitPoints.forEach(p => {
            if (!movedSet.has(p) && !nextExplicit.includes(p)) nextExplicit.push(p);
        });
        requiredTraces.forEach(tp => { if (!nextExplicit.includes(tp)) nextExplicit.push(tp); });
        movedSet.forEach(p => { if (!nextExplicit.includes(p)) nextExplicit.push(p); });
        ds.explicitPoints = nextExplicit;

        ds.transport = null;
        ds.rayStart = null;
        ds.rayPause = null;
        ds.lastBeam = null;
        this.syncSpellBarWithDiveTool();

        this.rebuildDiveGraph(true);

        // Anchor traces at their old positions and moved points at their superposed targets
        ds.graph.groups.forEach((members, rep) => {
            const trMember = members.find(m => traceCoordByName.has(m));
            if (trMember && members.every(m => tracePoints.has(m))) {
                const pos = traceCoordByName.get(trMember);
                ds.coords.set(rep, { ...(ds.coords.get(rep) || {}), x: pos.x, y: pos.y });
                return;
            }
            const mvMember = members.find(m => movedCoordByName.has(m));
            if (mvMember && !members.some(m => !movedSet.has(m))) {
                const pos = movedCoordByName.get(mvMember);
                ds.coords.set(rep, { ...(ds.coords.get(rep) || {}), x: pos.x, y: pos.y });
            }
        });
        this.applySameRayConstraints(ds, true);

        ds.statusMsg = '';
        ds.statusKind = 'success';
        View3.renderDiveOverlay(ds);
    },

    handleCraftPointClick(pointName) {
        const ds = this.diveState;
        if (!ds) return;
        if (!ds.craft) ds.craft = { pts: [] };
        if (ds.craft.pts.length >= 4) ds.craft.pts = [];
        ds.craft.pts.push(pointName);
        const pts = ds.craft.pts;
        if (pts.length < 4) {
            const slots = [pts[0] || '?', pts[1] || '?', pts[2] || '?', pts[3] || '?'];
            ds.statusMsg = '';
            ds.statusKind = 'info';
        } else {
            ds.statusMsg = '';
            ds.statusKind = 'info';
        }
        View3.renderDiveOverlay(ds);
    },

    clearCraftClaim() {
        const ds = this.diveState;
        if (!ds) return;
        ds.craft = { pts: [] };
        ds.statusMsg = '';
        ds.statusKind = 'info';
        View3.renderDiveOverlay(ds);
    },

    craftGoalCongruence() {
        const goalAst = Model.parseExpr(Model.state.currentGoalAst || Model.state.currentGoal);
        if (!goalAst || goalAst.kind !== 'geo_cong') return;
        this.tryIdentityCraft(goalAst.a, goalAst.b, goalAst.c, goalAst.d);
    },

    submitCraftClaim() {
        const pts = this.diveState?.craft?.pts || [];
        if (pts.length !== 4) return;
        this.tryIdentityCraft(pts[0], pts[1], pts[2], pts[3]);
    },

    tryIdentityCraft(a, b, c, d) {
        const ds = this.diveState;
        if (!ds) return;
        const onCanvas = new Set(ds.graph?.points || []);
        const missing = [a, b, c, d].filter(p => !onCanvas.has(p));
        if (missing.length) {
            ds.statusMsg = `Instantiate point(s) ${[...new Set(missing)].join(', ')} onto the canvas first.`;
            ds.statusKind = 'warn';
            View3.renderDiveOverlay(ds);
            return;
        }

        const eqAC = ds.graph.find(a) === ds.graph.find(c);
        const eqBD = ds.graph.find(b) === ds.graph.find(d);
        let certifiedExpr = `${a}${b} ≅ ${c}${d}`;
        let identityOk = eqAC && eqBD;
        let reason = `${a} = ${c} and ${b} = ${d}`;

        const tl = ds.transportLayer;
        if (!identityOk && tl?.origToTrace) {
            const trC = tl.origToTrace.get(c);
            const trD = tl.origToTrace.get(d);
            const trA = tl.origToTrace.get(a);
            const trB = tl.origToTrace.get(b);
            if (trC && trD && ds.graph.find(a) === ds.graph.find(trC) && ds.graph.find(b) === ds.graph.find(trD)) {
                identityOk = true;
                certifiedExpr = `${a}${b} ≅ ${trC}${trD}`;
                reason = `${a} = ${trC} and ${b} = ${trD}`;
            } else if (trA && trB && ds.graph.find(trA) === ds.graph.find(c) && ds.graph.find(trB) === ds.graph.find(d)) {
                identityOk = true;
                certifiedExpr = `${trA}${trB} ≅ ${c}${d}`;
                reason = `${trA} = ${c} and ${trB} = ${d}`;
            }
        }

        if (identityOk) {
            const expr = certifiedExpr;
            const already = ds.canvasItems.some(it => Model.formatExpr(Model.parseExpr(it.expr)) === expr);
            if (!already) ds.canvasItems.push({ expr });
            if (!ds.certs.includes(expr)) ds.certs.push(expr);
            if (ds.transportLayer) {
                if (!ds.transportLayer.nestedExports.includes(expr)) {
                    ds.transportLayer.nestedExports.push(expr);
                }
            } else {
                Controller.spawnExpression(expr, { derived: true });
                Controller.checkGoalSatisfied?.();
            }
            if (ds.craft) ds.craft.pts = [];
            this.rebuildDiveGraph(true);
            ds.statusMsg = '';
            ds.statusKind = 'success';
            View3.renderDiveOverlay(ds);
            return;
        }

        // Endpoints are not yet equal: enter the isolated Two-Box Craft inner world
        this.enterCraftLayer(a, b, c, d);
    },

    enterCraftLayer(a, b, c, d) {
        const ds = this.diveState;
        if (!ds) return;
        const stack = this.getTransportStack(ds);
        const expr = `${a}${b} ≅ ${c}${d}`;

        const srcPts = [...new Set([a, b])];
        const srcSet = new Set(srcPts);
        const usedNames = new Set(srcPts);
        const origToDst = new Map();
        const dstToOrig = new Map();
        const rawDst = [c, d];
        const dstOrdered = rawDst.map(p => {
            if (origToDst.has(p)) return origToDst.get(p);
            const name = usedNames.has(p) ? this.makeTracePointName(p, usedNames) : p;
            usedNames.add(name);
            origToDst.set(p, name);
            dstToOrig.set(name, p);
            return name;
        });
        const dstSet = new Set(dstOrdered);

        const parentSnapshot = {
            canvasItems: ds.canvasItems.map(it => ({ ...it })),
            explicitPoints: [...ds.explicitPoints],
            coords: new Map([...ds.coords.entries()].map(([k, v]) => [k, { ...v }])),
            certs: [...ds.certs]
        };

        // Collect outer-scope facts that can be instantiated from the bezel into the Craft world
        const rawOuter = [...ds.canvasItems];
        if (!ds.transportLayer) {
            (Model.getActiveItems() || []).forEach(it => rawOuter.push({ expr: it.expr }));
        }
        const bezelItems = [];
        const seenBezel = new Set();
        const pushBezel = (exprStr) => {
            const parsed = Model.parseExpr(exprStr);
            if (!parsed) return;
            const norm = Model.formatExpr(parsed);
            if (seenBezel.has(norm)) return;
            seenBezel.add(norm);
            bezelItems.push({ expr: norm });
        };

        rawOuter.forEach(it => {
            const ast = Model.parseExpr(it.expr);
            if (!ast || !Model3.GEO_KINDS.has(ast.kind)) return;
            if (ast.kind === 'geo_cong') {
                const lSrc = srcSet.has(ast.a) && srcSet.has(ast.b);
                const rSrc = srcSet.has(ast.c) && srcSet.has(ast.d);
                const lDst = origToDst.has(ast.a) && origToDst.has(ast.b);
                const rDst = origToDst.has(ast.c) && origToDst.has(ast.d);
                if (lSrc && rDst) {
                    pushBezel(`${ast.a}${ast.b} ≅ ${origToDst.get(ast.c)}${origToDst.get(ast.d)}`);
                } else if (lDst && rSrc) {
                    pushBezel(`${origToDst.get(ast.a)}${origToDst.get(ast.b)} ≅ ${ast.c}${ast.d}`);
                } else if (lSrc && rSrc) {
                    pushBezel(Model.formatExpr(ast));
                } else if (lDst && rDst) {
                    pushBezel(`${origToDst.get(ast.a)}${origToDst.get(ast.b)} ≅ ${origToDst.get(ast.c)}${origToDst.get(ast.d)}`);
                }
            } else if (this.isExprPureInSet(it.expr, srcSet)) {
                pushBezel(Model.formatExpr(ast));
            } else if (this.isExprPureInSet(it.expr, new Set(rawDst))) {
                const mapped = this.cloneExprWithPointMap(it.expr, origToDst);
                if (mapped) pushBezel(mapped);
            }
        });

        const frame = {
            kind: 'craft',
            stage: 'two_box',
            depth: stack.length + 1,
            craftClaim: {
                expr,
                src: [a, b],
                dst: dstOrdered,
                rawDst
            },
            origPoints: srcSet,
            movedPoints: srcSet,
            targetPoints: dstSet,
            tracePoints: dstSet,
            origToTrace: origToDst,
            traceToOrig: dstToOrig,
            bezelItems,
            spawnedFacts: [],
            nestedExports: [],
            parentSnapshot,
            allowedFloorItems: bezelItems,
            blockedItems: []
        };
        stack.push(frame);
        ds.transportLayer = frame;

        ds.canvasItems = [];
        ds.explicitPoints = [...srcPts, ...dstOrdered];
        ds.craft = null;
        ds.transport = null;
        ds.rayStart = null;
        ds.rayPause = null;
        ds.lastBeam = null;
        ds.tool = 'drag';
        this.syncSpellBarWithDiveTool();

        this.rebuildDiveGraph(false);

        // Place Source points neatly in the Left Box (x: 80..300) and Target points in the Right Box (x: 460..680)
        const placeInBox = (pts, boxX1, boxX2, boxY1, boxY2) => {
            const cx = (boxX1 + boxX2) * 0.5;
            const cy = (boxY1 + boxY2) * 0.5;
            const span = Math.min(130, (boxX2 - boxX1) * 0.55);
            pts.forEach((p, idx) => {
                const rep = ds.graph.find(p);
                const x = pts.length === 1 ? cx : cx + (idx === 0 ? -span * 0.5 : span * 0.5);
                const y = cy + (idx === 0 ? 18 : -18);
                ds.coords.set(rep, { x, y, free: true });
            });
        };
        placeInBox(srcPts, 28, 354, 42, 326);
        placeInBox([...dstSet], 406, 732, 42, 326);

        ds.statusMsg = '';
        ds.statusKind = 'info';
        View3.renderDiveOverlay(ds);
    },

    castCraftTransport() {
        const ds = this.diveState;
        const tl = ds?.transportLayer;
        if (!ds || !tl || tl.kind !== 'craft' || tl.stage !== 'two_box') return;

        const srcPts = [...tl.movedPoints];
        const selectedReps = new Set(srcPts.map(p => ds.graph.find(p)));
        const orderedReps = [...selectedReps];
        const orderedPts = orderedReps.map(r => (ds.graph.groups.get(r) || [r]).find(m => tl.movedPoints.has(m)) || r);

        ds.tool = 'transport';
        this.syncSpellBarWithDiveTool();
        ds.rayStart = null;
        ds.transport = {
            stage: 'pick_source',
            selectedReps,
            selectedPts: srcPts,
            orderedReps,
            orderedPts,
            sourceRep: null,
            sourcePt: null,
            anchorRep: null,
            anchorPt: null,
            dirRep: null,
            dirPt: null,
            rayAlignPt: orderedPts[1] || null,
            reflected: false,
            ghostPoints: []
        };
        ds.statusMsg = '';
        ds.statusKind = 'info';
        View3.renderDiveOverlay(ds);
    },

    executeCraftTransport() {
        const ds = this.diveState;
        const tl = ds?.transportLayer;
        const tr = ds?.transport;
        if (!ds || !tl || tl.kind !== 'craft' || !tr || tr.stage !== 'ready') return;

        const movedSet = tl.movedPoints;
        const ghostCoordByMoved = new Map();
        (tr.ghostPoints || []).forEach(gp => {
            (ds.graph.groups.get(gp.rep) || [gp.origPt]).forEach(m => {
                if (movedSet.has(m)) ghostCoordByMoved.set(m, { x: gp.x, y: gp.y });
            });
        });

        const rawAnchorPt = (tr.reflected && tr.dirPt) ? tr.dirPt : tr.anchorPt;
        const rawDirPt = (tr.reflected && tr.dirPt) ? tr.anchorPt : tr.dirPt;

        const spawned = [];
        const anchorEq = `${tr.sourcePt} = ${rawAnchorPt}`;
        ds.canvasItems.push({ expr: anchorEq });
        spawned.push(anchorEq);

        if (rawDirPt && tr.rayAlignPt) {
            const rayFact = `SameRay(${rawAnchorPt}, ${tr.rayAlignPt}, ${rawDirPt})`;
            ds.canvasItems.push({ expr: rayFact });
            spawned.push(rayFact);
        }

        tl.stage = 'merged';
        tl.spawnedFacts = spawned;
        ds.transport = null;
        ds.tool = 'raytrace';
        this.syncSpellBarWithDiveTool();
        ds.rayStart = null;
        ds.rayPause = null;
        ds.lastBeam = null;

        this.rebuildDiveGraph(true);

        ds.graph.groups.forEach((members, rep) => {
            const hasStat = members.some(m => !movedSet.has(m));
            if (hasStat) return;
            const movedMember = members.find(m => ghostCoordByMoved.has(m));
            if (movedMember && ds.coords.has(rep)) {
                const gp = ghostCoordByMoved.get(movedMember);
                ds.coords.set(rep, { ...ds.coords.get(rep), x: gp.x, y: gp.y });
            }
        });
        this.applySameRayConstraints(ds, true);

        const ready = this.computeExportableTransportInvariants(ds);
        ds.statusMsg = ready.length
            ? `Transport complete (${spawned.join(', ')})! Claim ${tl.craftClaim.expr} is ready to Emerge.`
            : `Transport landed (${spawned.join(', ')}). Now use Ray-Trace to verify remaining endpoint equalities!`;
        ds.statusKind = ready.length ? 'success' : 'info';
        View3.renderDiveOverlay(ds);
    },

    findMinimalFactSubset(rawItems, entailsFn, targetFormula = null) {
        // Deduplicate canvas items in order (preserving earlier givens over later derived facts)
        const seen = new Set();
        const items = [];
        for (const it of (rawItems || [])) {
            const key = Model3.canonicalFactKey(it.expr);
            if (!key || seen.has(key)) continue;
            seen.add(key);
            items.push({ expr: key });
        }

        // If the target itself is on the canvas, try proving it without citing itself first
        const targetKey = targetFormula ? Model3.canonicalFactKey(targetFormula) : null;
        let pool = items;
        if (targetKey) {
            const withoutSelf = items.filter(it => it.expr !== targetKey);
            if (withoutSelf.length < items.length && entailsFn(withoutSelf)) {
                pool = withoutSelf;
            }
        }

        if (!pool.length || !entailsFn(pool)) return [];

        const n = pool.length;
        // 1. Minimum-cardinality search for size 1, 2, and (when small) 3
        for (let i = 0; i < n; i++) {
            if (entailsFn([pool[i]])) return [pool[i].expr];
        }
        for (let i = 0; i < n; i++) {
            for (let j = i + 1; j < n; j++) {
                if (entailsFn([pool[i], pool[j]])) return [pool[i].expr, pool[j].expr];
            }
        }
        if (n <= 16) {
            for (let i = 0; i < n; i++) {
                for (let j = i + 1; j < n; j++) {
                    for (let k = j + 1; k < n; k++) {
                        if (entailsFn([pool[i], pool[j], pool[k]])) {
                            return [pool[i].expr, pool[j].expr, pool[k].expr];
                        }
                    }
                }
            }
        }

        // 2. Reverse greedy deletion (drops later/redundant facts first) for inclusion-minimality
        const minimal = pool.slice();
        for (let i = minimal.length - 1; i >= 0; i--) {
            const trial = minimal.slice(0, i).concat(minimal.slice(i + 1));
            if (entailsFn(trial)) {
                minimal.splice(i, 1);
            }
        }
        return minimal.map(it => it.expr);
    },

    explainRayCoincidence(ds, fromPt, movedPt, statPt) {
        const relevantKinds = new Set([
            'geo_between', 'geo_same_ray', 'geo_point_eq',
            'geo_cong', 'geo_len_eq', 'geo_neq'
        ]);
        const candidates = (ds.canvasItems || []).filter(it => {
            const ast = Model.parseExpr(it.expr);
            return ast && relevantKinds.has(ast.kind);
        });
        return this.findMinimalFactSubset(
            candidates,
            (subset) => {
                const cong = Model3.buildCanvasCongruence(subset);
                return cong.findPt(movedPt) === cong.findPt(statPt);
            },
            `${movedPt} = ${statPt}`
        );
    },

    explainRayBetween(ds, fromPt, midPt, toPt) {
        const relevantKinds = new Set(['geo_between', 'geo_same_ray', 'geo_point_eq']);
        const candidates = (ds.canvasItems || []).filter(it => {
            const ast = Model.parseExpr(it.expr);
            return ast && relevantKinds.has(ast.kind);
        });
        return this.findMinimalFactSubset(
            candidates,
            (subset) => {
                const g = Model3.buildOrderGraph(subset, {
                    includeLocals: false,
                    includeFreePoints: false
                });
                return g.hasBetween(fromPt, midPt, toPt);
            },
            `Between(${fromPt}, ${midPt}, ${toPt})`
        );
    },

    /* ---------------- Animated Ray-Trace with Red Detection Pause ---------------- */

    handleRetracePointClick(pointName) {
        const ds = this.diveState;
        const tl = ds?.transportLayer;
        if (!ds || !tl || tl.kind === 'craft' || ds.retraceAnim) return;

        const stack = this.getTransportStack(ds);
        const currentPts = new Set(ds.graph?.points || []);
        const clickedRep = ds.graph.find(pointName);
        const members = ds.graph.groups.get(clickedRep) || [pointName];

        const pendingSteps = [];
        const alreadySpawned = [];
        members.forEach(m => {
            const step = this.findRetraceStepForPoint(ds, m, currentPts);
            if (!step) return;
            if (step.alreadySpawned) {
                if (!alreadySpawned.includes(step.alreadySpawned)) {
                    alreadySpawned.push(step.alreadySpawned);
                }
            } else {
                pendingSteps.push(step);
            }
        });

        if (!pendingSteps.length) {
            if (alreadySpawned.length) {
                ds.statusMsg = `Trace ${alreadySpawned.join(', ')} is already on the canvas. Click the trace itself to retrace further back.`;
            } else {
                ds.statusMsg = `${pointName} did not move in any active layer — click a moved point or trace to retrace.`;
            }
            ds.statusKind = 'warn';
            View3.renderDiveOverlay(ds);
            return;
        }

        // Rewind the most recent (innermost) frame among the pending steps
        const targetFrameIdx = Math.max(...pendingSteps.map(s => s.frameIdx));
        const targets = pendingSteps.filter(s => s.frameIdx === targetFrameIdx);
        const frame = stack[targetFrameIdx];
        const nextFrame = stack[targetFrameIdx + 1] || null;
        const isInnermost = targetFrameIdx === stack.length - 1;

        const targetByFrameOrig = new Map();
        targets.forEach(t => targetByFrameOrig.set(t.frameOrig, t));

        // Resolve where each point sat immediately AFTER `frame` ran
        const resolveFromPos = (p) => {
            const tgt = targetByFrameOrig.get(p);
            if (tgt) {
                const dispRep = ds.graph.find(tgt.displayOrig);
                const dispPos = dispRep ? ds.coords.get(dispRep) : null;
                if (dispPos) return dispPos;
            }
            if (isInnermost) {
                const rep = ds.graph.find(p);
                return rep ? ds.coords.get(rep) : null;
            }
            if (nextFrame?.origToTrace?.has(p)) {
                const nextTr = nextFrame.origToTrace.get(p);
                const preNext = nextFrame.traceCoordByName?.get(nextTr);
                if (preNext) return preNext;
            }
            const curRep = ds.graph.find(p);
            if (curRep && ds.coords.has(curRep)) return ds.coords.get(curRep);
            return nextFrame?.parentSnapshot?.coords?.get(p) || null;
        };

        // Build reverse-motion trajectories for ALL moved points in `frame`
        const ghostPoints = [];
        const ghostByOrig = new Map();
        const seenFromKeys = new Set();
        (frame.movedPoints || new Set()).forEach(p => {
            const trName = frame.origToTrace?.get(p);
            const fromPos = resolveFromPos(p);
            const toPos = frame.traceCoordByName?.get(trName);
            if (!fromPos || !toPos) return;
            const isTarget = targetByFrameOrig.has(p);
            const posKey = `${Math.round(fromPos.x)}|${Math.round(fromPos.y)}|${Math.round(toPos.x)}|${Math.round(toPos.y)}`;
            if (seenFromKeys.has(posKey) && !isTarget) return;
            seenFromKeys.add(posKey);
            const entry = {
                orig: isTarget ? targetByFrameOrig.get(p).displayOrig : p,
                trace: trName,
                fromX: fromPos.x,
                fromY: fromPos.y,
                toX: toPos.x,
                toY: toPos.y,
                x: fromPos.x,
                y: fromPos.y,
                isTarget
            };
            ghostPoints.push(entry);
            ghostByOrig.set(p, entry);
        });

        // Collect visual segments among moved points so the whole figure rewinds as a rigid body
        const segPairs = [];
        const seenSeg = new Set();
        const addSeg = (u, v) => {
            const gu = ghostByOrig.get(u), gv = ghostByOrig.get(v);
            if (!gu || !gv || gu === gv) return;
            const key = u < v ? `${u}|${v}` : `${v}|${u}`;
            if (seenSeg.has(key)) return;
            seenSeg.add(key);
            segPairs.push([gu, gv]);
        };
        if (isInnermost) {
            (ds.graph?.betweens || []).forEach(({ a, b, c }) => {
                addSeg(a, b);
                addSeg(b, c);
            });
        } else {
            (nextFrame?.parentSnapshot?.canvasItems || []).forEach(it => {
                const ast = Model.parseExpr(it.expr);
                if (ast?.kind === 'geo_between') {
                    addSeg(ast.a, ast.b);
                    addSeg(ast.b, ast.c);
                }
            });
        }
        if (!segPairs.length && ghostPoints.length === 2) {
            segPairs.push([ghostPoints[0], ghostPoints[1]]);
        }

        const beforeProps = new Set(
            this.getInstantiableItems(ds).filter(it => it.kind === 'prop').map(it => it.label)
        );

        const start = performance.now();
        const duration = 460;
        const step = (now) => {
            if (!this.diveState || this.diveState !== ds) return;
            const rawT = Math.min(1, (now - start) / duration);
            const ease = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;

            ghostPoints.forEach(gp => {
                gp.x = gp.fromX + (gp.toX - gp.fromX) * ease;
                gp.y = gp.fromY + (gp.toY - gp.fromY) * ease;
            });

            ds.retraceAnim = {
                progress: rawT,
                points: ghostPoints,
                segments: segPairs
            };
            View3.renderDiveOverlay(ds);

            if (rawT < 1) {
                ds._animFrame = requestAnimationFrame(step);
            } else {
                ds.retraceAnim = null;
                targets.forEach(({ trace }) => {
                    if (!ds.explicitPoints.includes(trace)) {
                        ds.explicitPoints.push(trace);
                    }
                });
                this.rebuildDiveGraph(true);

                targets.forEach(({ trace }) => {
                    const pos = frame.traceCoordByName?.get(trace);
                    const rep = ds.graph.find(trace);
                    if (pos && rep && ds.coords.has(rep)) {
                        ds.coords.set(rep, { ...(ds.coords.get(rep) || {}), x: pos.x, y: pos.y });
                    }
                });

                const newlyUnlocked = this.getInstantiableItems(ds)
                    .filter(it => it.kind === 'prop' && !beforeProps.has(it.label))
                    .map(it => it.label);

                const spawnedNames = targets.map(t => `${t.displayOrig} → ${t.trace}`).join(', ');
                const layerTag = isInnermost ? '' : ` (Layer ${frame.depth})`;
                ds.statusMsg = newlyUnlocked.length
                    ? `Retraced ${spawnedNames}${layerTag} — unlocked ${newlyUnlocked.join(', ')} in the outer bezel!`
                    : `Retraced ${spawnedNames}${layerTag} onto the canvas.`;
                ds.statusKind = newlyUnlocked.length ? 'success' : 'info';
                View3.renderDiveOverlay(ds);
            }
        };
        ds._animFrame = requestAnimationFrame(step);
    },

    handleDivePointClick(pointName) {
        const ds = this.diveState;
        if (!ds) return;
        if (ds.tool === 'mirror') {
            this.handleMirrorPointClick(pointName);
            return;
        }
        if (ds.tool === 'craft') {
            this.handleCraftPointClick(pointName);
            return;
        }
        if (ds.tool === 'transport') {
            this.handleTransportPointClick(pointName);
            return;
        }
        if (ds.tool === 'retrace') {
            this.handleRetracePointClick(pointName);
            return;
        }
        if (ds.tool !== 'raytrace') return;

        if (!ds.rayStart) {
            ds.rayStart = pointName;
            ds.statusMsg = '';
            ds.statusKind = 'info';
            View3.renderDiveOverlay(ds);
            return;
        }

        const fromPt = ds.rayStart;
        ds.rayStart = null;
        if (fromPt === pointName) {
            ds.statusMsg = '';
            ds.statusKind = 'warn';
            View3.renderDiveOverlay(ds);
            return;
        }

        this.fireRayTrace(fromPt, pointName);
    },

    fireRayTrace(fromPt, toPt) {
        const ds = this.diveState;
        if (!ds) return;
        if (Model.isSpellDisabled('geo_raytrace')) {
            ds.tool = 'drag';
            this.syncSpellBarWithDiveTool();
            ds.statusMsg = 'Ray-trace has no uses remaining.';
            ds.statusKind = 'warn';
            View3.renderDiveOverlay(ds);
            return;
        }

        Model.recordSpellUse('geo_raytrace');
        if (Model.isSpellDisabled('geo_raytrace')) {
            ds.tool = 'drag';
        }
        this.syncSpellBarWithDiveTool();

        const rFrom = ds.graph.find(fromPt);
        const rTo = ds.graph.find(toPt);
        const hits = ds.graph.getRayHits(fromPt, toPt);
        const cong = Model3.buildCanvasCongruence(ds.canvasItems);

        // Detect every forced coincidence along ray fromPt -> toPt (both intermediate and endpoint)
        const coincidences = [];
        const seenCoinPairs = new Set();
        const rayReps = [...ds.graph.groups.keys()].filter(rep => {
            if (rep === rFrom) return false;
            if (rep === rTo) return true;
            const cand = (ds.graph.groups.get(rep) || [rep])[0];
            return ds.graph.hasSameRay(fromPt, cand, toPt) || Boolean(ds.coords.get(rep)?.coincidentWith);
        });

        for (let i = 0; i < rayReps.length; i++) {
            for (let j = i + 1; j < rayReps.length; j++) {
                const r1 = rayReps[i], r2 = rayReps[j];
                const p1Name = (ds.graph.groups.get(r1) || [r1])[0];
                const p2Name = (ds.graph.groups.get(r2) || [r2])[0];
                if (cong.findPt(p1Name) !== cong.findPt(p2Name)) continue;
                const pairKey = r1 < r2 ? `${r1}|${r2}` : `${r2}|${r1}`;
                if (seenCoinPairs.has(pairKey)) continue;
                seenCoinPairs.add(pairKey);

                const sSet = ds.transportLayer?.movedPoints;
                const movedPt = (sSet && sSet.has(p2Name) && !sSet.has(p1Name)) ? p2Name : p1Name;
                const statPt = movedPt === p1Name ? p2Name : p1Name;
                coincidences.push({
                    mid: movedPt,
                    target: statPt,
                    formula: `${movedPt} = ${statPt}`,
                    citations: this.explainRayCoincidence(ds, fromPt, movedPt, statPt)
                });
            }
        }

        const p1 = ds.coords.get(rFrom);
        const p2 = ds.coords.get(rTo);
        const decoys = [];

        if (p1 && p2) {
            const targetDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
            for (let k = coincidences.length - 1; k >= 0; k--) {
                const pc = ds.coords.get(ds.graph.find(coincidences[k].target)) || ds.coords.get(ds.graph.find(coincidences[k].mid));
                if (pc && Math.hypot(pc.x - p1.x, pc.y - p1.y) > targetDist + 6) {
                    coincidences.splice(k, 1);
                }
            }
        }
        coincidences.sort((a, b) => {
            const pa = ds.coords.get(ds.graph.find(a.target)) || p1;
            const pb = ds.coords.get(ds.graph.find(b.target)) || p1;
            return Math.hypot(pa.x - p1.x, pa.y - p1.y) - Math.hypot(pb.x - p1.x, pb.y - p1.y);
        });

        const protectedReps = new Set([rFrom, rTo]);
        hits.forEach(h => protectedReps.add(ds.graph.find(h)));
        coincidences.forEach(c => {
            protectedReps.add(ds.graph.find(c.mid));
            protectedReps.add(ds.graph.find(c.target));
        });

        if (p1 && p2) {
            const vx = p2.x - p1.x, vy = p2.y - p1.y;
            const lenSq = vx * vx + vy * vy || 1;
            const len = Math.sqrt(lenSq);
            const nx = -vy / len, ny = vx / len;

            ds.graph.groups.forEach((members, rep) => {
                if (protectedReps.has(rep)) return;
                if (cong.findPt(members[0]) === cong.findPt(toPt)) return;
                const p = ds.coords.get(rep);
                if (!p) return;
                // If on SameRay(fromPt, cand, toPt) without equal length, slide along the ray to show distance is unfixed
                // — UNLESS cand is already forced strictly beyond toPt (Between(fromPt, toPt, cand))
                if (ds.graph.hasSameRay(fromPt, members[0], toPt)) {
                    const beyondTo = ds.graph.getRayHits(fromPt, members[0])
                        .some(h => ds.graph.find(h) === rTo);
                    if (beyondTo) return;
                    const oldX = p.x, oldY = p.y;
                    const r = len * (0.58 + Math.random() * 0.22);
                    p.x = p1.x + (vx / len) * r;
                    p.y = p1.y + (vy / len) * r;
                    decoys.push({ name: members[0], oldX, oldY, newX: p.x, newY: p.y });
                    return;
                }
                const t = ((p.x - p1.x) * vx + (p.y - p1.y) * vy) / lenSq;
                if (t > 0.05 && t < 0.95) {
                    const projX = p1.x + t * vx, projY = p1.y + t * vy;
                    const dist = Math.hypot(p.x - projX, p.y - projY);
                    if (dist < 34) {
                        const oldX = p.x, oldY = p.y;
                        const rFromP = Math.hypot(p.x - p1.x, p.y - p1.y);
                        const baseAng = Math.atan2(p.y - p1.y, p.x - p1.x);
                        const deltaAng = (Math.random() < 0.5 ? -1 : 1) * (0.42 + Math.random() * 0.22);
                        const rotX = p1.x + Math.cos(baseAng + deltaAng) * rFromP;
                        const rotY = p1.y + Math.sin(baseAng + deltaAng) * rFromP;
                        if (rFromP > 24 && rotX >= 48 && rotX <= ds.W - 48 && rotY >= 48 && rotY <= ds.H - 48) {
                            p.x = rotX;
                            p.y = rotY;
                        } else {
                            const push = (Math.random() < 0.5 ? -1 : 1) * (58 + Math.random() * 26);
                            p.x = Math.max(48, Math.min(ds.W - 48, p.x + nx * push));
                            p.y = Math.max(48, Math.min(ds.H - 48, p.y + ny * push));
                        }
                        decoys.push({ name: members[0], oldX, oldY, newX: p.x, newY: p.y });
                    }
                }
            });
        }

        const orderedHits = [...hits].sort((a, b) => {
            const pa = ds.coords.get(ds.graph.find(a)) || p1;
            const pb = ds.coords.get(ds.graph.find(b)) || p1;
            return Math.hypot(pa.x - p1.x, pa.y - p1.y) - Math.hypot(pb.x - p1.x, pb.y - p1.y);
        });

        ds.lastBeam = {
            from: fromPt,
            to: toPt,
            hits: [...orderedHits, ...coincidences.map(c => c.mid)],
            decoys,
            pendingHits: [...orderedHits],
            pendingCoincidences: [...coincidences],
            collectedProposals: [],
            progress: 0,
            curX: p1 ? p1.x : 0,
            curY: p1 ? p1.y : 0
        };
        ds.rayPause = null;
        ds.raySummary = null;
        this.animateRayBeam();
    },

    animateRayBeam() {
        const ds = this.diveState;
        const beam = ds?.lastBeam;
        if (!ds || !beam) return;

        const p1 = ds.coords.get(ds.graph.find(beam.from));
        const p2 = ds.coords.get(ds.graph.find(beam.to));
        if (!p1 || !p2) return;

        const totalDist = Math.max(1, Math.hypot(p2.x - p1.x, p2.y - p1.y));
        const step = () => {
            if (!this.diveState || this.diveState.lastBeam !== beam || this.diveState.rayPause) return;
            beam.progress = Math.min(1, beam.progress + 0.022);
            beam.curX = p1.x + (p2.x - p1.x) * beam.progress;
            beam.curY = p1.y + (p2.y - p1.y) * beam.progress;

            if (beam.pendingHits.length) {
                const nextMid = beam.pendingHits[0];
                const pm = ds.coords.get(ds.graph.find(nextMid));
                const hitT = pm ? Math.hypot(pm.x - p1.x, pm.y - p1.y) / totalDist : 0.5;
                if (beam.progress >= hitT) {
                    beam.progress = hitT;
                    beam.curX = pm ? pm.x : beam.curX;
                    beam.curY = pm ? pm.y : beam.curY;
                    beam.pendingHits.shift();
                    const existingExprs = new Set((ds.canvasItems || []).map(it => Model3.canonicalFactKey(it.expr)));
                    const candidateNeqs = Model3.isInequalityGenUnlocked()
                        ? [
                            `${beam.from} ≠ ${nextMid}`,
                            `${nextMid} ≠ ${beam.to}`,
                            `${beam.from} ≠ ${beam.to}`
                        ].filter(f => !existingExprs.has(Model3.canonicalFactKey(f)))
                        : [];
                    ds.rayPause = {
                        kind: 'between',
                        mid: nextMid,
                        formula: `Between(${beam.from}, ${nextMid}, ${beam.to})`,
                        extraOutputs: candidateNeqs,
                        citations: this.explainRayBetween(ds, beam.from, nextMid, beam.to)
                    };
                    ds.statusMsg = '';
                    ds.statusKind = 'warn';
                    View3.renderDiveOverlay(ds);
                    return;
                }
            }

            if (beam.pendingCoincidences?.length) {
                const coin = beam.pendingCoincidences[0];
                const pc = ds.coords.get(ds.graph.find(coin.target)) || ds.coords.get(ds.graph.find(coin.mid));
                const coinT = pc ? Math.min(1, Math.hypot(pc.x - p1.x, pc.y - p1.y) / totalDist) : 1;
                if (beam.progress >= coinT) {
                    beam.progress = coinT;
                    beam.curX = pc ? pc.x : beam.curX;
                    beam.curY = pc ? pc.y : beam.curY;
                    beam.pendingCoincidences.shift();
                    ds.rayPause = {
                        kind: 'coincidence',
                        mid: coin.mid,
                        formula: coin.formula,
                        citations: coin.citations || []
                    };
                    ds.statusMsg = '';
                    ds.statusKind = 'success';
                    View3.renderDiveOverlay(ds);
                    return;
                }
            }

            if (beam.progress < 1) {
                View3.renderDiveOverlay(ds);
                ds._animFrame = requestAnimationFrame(step);
            } else {
                const decoyNote = beam.decoys.length
                    ? ` (${beam.decoys.map(d => d.name).join(', ')} shifted - not forced equal!)`
                    : '';
                const invariants = ds.transportLayer ? this.computeExportableTransportInvariants(ds) : [];
                const invNote = invariants.length
                    ? ` | Invariant ready to Emerge: ${invariants.join(', ')}`
                    : '';
                ds.statusMsg = beam.hits.length
                    ? `Ray complete! Certified along ${beam.from} -> ${beam.to}${decoyNote}${invNote}`
                    : beam.decoys.length
                    ? `${beam.decoys.map(d => d.name).join(', ')} shifted - not forced equal between ${beam.from} and ${beam.to}!`
                    : `No points or coincidences are symbolically forced along ${beam.from} -> ${beam.to}.`;
                ds.statusKind = (beam.hits.length || invariants.length) ? 'success' : 'warn';
                View3.renderDiveOverlay(ds);
            }
        };

        ds._animFrame = requestAnimationFrame(step);
    },

    continueRayPause() {
        const ds = this.diveState;
        if (!ds || !ds.rayPause) return;
        const { formula, extraOutputs } = ds.rayPause;
        ds.rayPause = null;
        const existingCanvas = new Set((ds.canvasItems || []).map(it => Model3.canonicalFactKey(it.expr)));
        const allOutputs = [formula, ...(extraOutputs || [])].filter(Boolean);
        allOutputs.forEach(f => {
            if (!ds.certs.includes(f)) ds.certs.push(f);
            const key = Model3.canonicalFactKey(f);
            if (!existingCanvas.has(key)) {
                ds.canvasItems.push({ expr: f });
                existingCanvas.add(key);
            }
            if (!ds.transportLayer) {
                Controller.spawnExpression(f, { derived: true });
            }
        });
        this.rebuildDiveGraph(true);
        View3.renderDiveOverlay(ds);
        this.animateRayBeam();
    },

    claimRayPause() {
        return this.continueRayPause();
    },

    stopRayAnimation() {
        if (this.diveState?._animFrame) {
            cancelAnimationFrame(this.diveState._animFrame);
            this.diveState._animFrame = null;
        }
        if (this.diveState?._superposeAnimFrame) {
            cancelAnimationFrame(this.diveState._superposeAnimFrame);
            this.diveState._superposeAnimFrame = null;
        }
    },

    installControllerHooks() {
        if (Controller._dungeon3HooksInstalled) return;
        Controller._dungeon3HooksInstalled = true;

        const origCastSpell = Controller.castSpell.bind(Controller);
        Controller.castSpell = (spellId) => {
            if (Model.isSpellDisabled(spellId)) return;
            const isGeoSpell = spellId.startsWith('geo_');
            const isCraftInDive = spellId === 'incept' && Boolean(this.diveState);
            if (Model3.isActive() && (isGeoSpell || isCraftInDive)) {
                if (!this.diveState) this.openDiveMode();
                const targetTool = this.GEO_SPELL_TO_TOOL[spellId];
                if (this.diveState.tool === targetTool) {
                    this.setDiveTool('drag');
                } else {
                    this.setDiveTool(targetTool);
                }
                Controller.setSpellDrawerOpen?.(false);
                return;
            }
            return origCastSpell(spellId);
        };

        const origDisarmSpell = Controller.disarmSpell.bind(Controller);
        Controller.disarmSpell = () => {
            origDisarmSpell();
            if (this.diveState && this.diveState.tool !== 'drag') {
                this.setDiveTool('drag');
            }
        };

        document.addEventListener('keydown', (ev) => {
            if (ev.key === 'Escape' && this.diveState) {
                this.closeDiveMode();
            }
        });

        Controller.registerLevelLoadHook({
            beforeLoad: () => {
                if (Model3.isActive()) this.prepareDungeon3Level();
            },
            afterLoad: () => {
                this.stopRayAnimation();
                this._pendingGoalCheck = false;
                this.diveState = null;
                Model3.resetInstantiatedState();
                View3.removeDiveOverlay();
                if (Model3.isActive()) {
                    const lvl = Model.getLevel?.();
                    (lvl?.unlockSpells || []).forEach(sp => Controller.addSpellToBar?.(sp));
                    this.unlockDungeon3Axioms?.();
                    View3.mountOrUpdateBlueprint();
                    View.refreshLevelNamesLegend?.();
                    View.updateSpellAvailability?.();
                }
            }
        });

        if (typeof Controller.checkGoalSatisfied === 'function' && !Controller._geoGoalCheckWrapped) {
            Controller._geoGoalCheckWrapped = true;
            const origCheckGoal = Controller.checkGoalSatisfied.bind(Controller);
            Controller.checkGoalSatisfied = (...args) => {
                if (Model3.isActive() && this.diveState) {
                    this._pendingGoalCheck = true;
                    return false;
                }
                return origCheckGoal(...args);
            };
        }

        if (typeof Controller.spawnExpression === 'function' && !Controller._geoSpawnWrapped) {
            Controller._geoSpawnWrapped = true;
            const origSpawn = Controller.spawnExpression.bind(Controller);
            Controller.spawnExpression = (...args) => {
                const el = origSpawn(...args);
                if (Model3.isActive()) View3.mountOrUpdateBlueprint();
                return el;
            };
        }

        if (typeof Controller.checkGoalSatisfied === 'function' && !Controller._geoGoalDeferWrapped) {
            Controller._geoGoalDeferWrapped = true;
            const origCheckGoal = Controller.checkGoalSatisfied.bind(Controller);
            Controller.checkGoalSatisfied = (...args) => {
                if (this.diveState) return false;
                return origCheckGoal(...args);
            };
        }

        if (typeof Controller.unlockDoor === 'function' && !Controller._geoAxiomRewardWrapped) {
            Controller._geoAxiomRewardWrapped = true;
            const origUnlockDoor = Controller.unlockDoor.bind(Controller);
            Controller.unlockDoor = (...args) => {
                const wasInner = Model.state.proofStack.length > 0;
                const res = origUnlockDoor(...args);
                if (!wasInner && Model3.isActive()) {
                    const lvl = Model.getLevel?.();
                    const axId = lvl?.unlockAxiom;
                    if (axId && DATA.POTIONS?.[axId] && !Model.state.unlockedPotions.has(axId)) {
                        Model.state.unlockedPotions.add(axId);
                        Model.state.activePotions.add(axId);
                        if (typeof View.presentPotionRewardsSequentially === 'function') {
                            View.presentPotionRewardsSequentially([axId]);
                        } else {
                            this.unlockDungeon3Axioms();
                        }
                    }
                }
                return res;
            };
        }

        Controller.registerCraftHandler('geo_point_eq', {
            incept: (branchIdx, overrideGoal) =>
                Model3.isActive() && this.craftReflexivePointEq(branchIdx, overrideGoal)
        });
    }
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => Controller3.init());
} else {
    Controller3.init();
}