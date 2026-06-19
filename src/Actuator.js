export class Actuator {
    constructor() {
        this.tileContainer = document.querySelector(".tile-container");
        this.scoreContainer = document.querySelector(".score-container");
        this.bestContainer = document.querySelector(".best-container");
        this.messageContainer = document.querySelector(".game-message");

        // Modal elements
        this.levelCompleteModal = document.getElementById("level-complete-modal");
        this.levelCompleteTitle = document.getElementById("level-complete-title");
        this.levelCompleteMessage = document.getElementById("level-complete-message");
        this.nextLevelButton = document.getElementById("next-level-button");

        // HUD Elements
        this.hudLevel = document.querySelector(".level-text");
        this.hudMoves = document.querySelector(".moves-text");
        this.hudTarget = document.querySelector(".target-text");
        // scoreContainer is already defined above

        this.score = 0;
    }

    // ... (rest of class)

    updateLevel(level, score, target, movesUsed, moveLimit) {
        // Update new HUD elements via cached references
        const lcTargetValue = document.getElementById("lc-target-value");
        if (lcTargetValue) lcTargetValue.textContent = target; // Ensure modal has correct target

        if (this.hudLevel) this.hudLevel.textContent = level;

        if (this.hudMoves) {
            const limitStr = moveLimit === Infinity ? "∞" : moveLimit;
            this.hudMoves.textContent = movesUsed + " / " + limitStr;

            // Visual warning if close to limit
            if (moveLimit !== Infinity && movesUsed >= moveLimit - 5) {
                this.hudMoves.style.color = "var(--neon-pink)";
            } else {
                this.hudMoves.style.color = "#f9f6f2";
            }
        }

        if (this.hudTarget) this.hudTarget.textContent = target;
    }

    actuate(grid, metadata) {
        window.requestAnimationFrame(() => {
            this.clearContainer(this.tileContainer);

            grid.cells.forEach(column => {
                column.forEach(cell => {
                    if (cell) {
                        this.addTile(cell);
                    }
                });
            });

            this.updateScore(metadata.score);
            this.updateBestScore(metadata.bestScore);
            // Pass full metadata to updateLevel for HUD
            this.updateLevel(
                metadata.level,
                metadata.score,
                metadata.levelConfig ? metadata.levelConfig.targetTile : 2048,
                metadata.movesUsed,
                metadata.levelConfig ? metadata.levelConfig.moveLimit : Infinity
            );

            if (metadata.terminated) {
                if (metadata.over) {
                    this.showGameOver({
                        score: metadata.score,
                        level: metadata.level,
                        bestTile: metadata.highestTileReached || 0,
                        moves: metadata.movesUsed
                    });
                } else if (metadata.won) {
                    this.message(true); // You win
                }
            }
        });
    }

    // ... addTile and other methods unchanged ...

    message(won) {
        const type = won ? "game-won" : "game-over";
        const message = won ? "You Win!" : "Game Over";

        this.messageContainer.classList.add(type);
        this.messageContainer.getElementsByTagName("p")[0].textContent = message;
    }

    showLevelComplete(level) {
        if (this.levelCompleteModal) {
            this.levelCompleteTitle.textContent = "LEVEL " + level + " COMPLETE";
            this.levelCompleteMessage.textContent = "Target Reached! Ready for Level " + (level + 1) + "?";
            this.levelCompleteModal.style.display = "block";
            // Ensure next level button is what triggers next steps
            if (this.nextLevelButton) this.nextLevelButton.style.display = "inline-block";
        }
    }

    showGameOver(stats) {
        const modal = document.getElementById("game-over-modal");
        if (modal) {
            modal.style.display = "block";

            // Populate stats
            if (document.getElementById("go-level-value")) document.getElementById("go-level-value").textContent = stats.level;
            if (document.getElementById("go-moves-value")) document.getElementById("go-moves-value").textContent = stats.moves;
            if (document.getElementById("go-tile-value")) document.getElementById("go-tile-value").textContent = stats.bestTile;
            if (document.getElementById("go-score-value")) document.getElementById("go-score-value").textContent = stats.score;
        }
    }

    continueGame() {
        this.messageContainer.classList.remove("game-won");
        this.messageContainer.classList.remove("game-over");

        if (this.levelCompleteModal) {
            this.levelCompleteModal.style.display = "none";
        }

        const gameOverModal = document.getElementById("game-over-modal");
        if (gameOverModal) {
            gameOverModal.style.display = "none";
        }
    }

    addTile(tile) {
        if (!tile || typeof tile.x !== 'number' || typeof tile.y !== 'number' || typeof tile.value !== 'number') {
            return;
        }
        const wrapper = document.createElement("div");
        const inner = document.createElement("div");
        const position = tile.previousPosition || { x: tile.x, y: tile.y };
        const positionClass = this.positionClass(position);

        // We can't use classList because it somehow glitches when replacing classes
        const classes = ["tile", "tile-" + tile.value, positionClass];

        if (tile.value > 2048) classes.push("tile-super");

        this.applyClasses(wrapper, classes);

        inner.classList.add("tile-inner");
        inner.textContent = tile.value;

        if (tile.previousPosition) {
            // Make sure that the tile gets rendered in the previous position first
            window.requestAnimationFrame(() => {
                classes.splice(2, 1, this.positionClass({ x: tile.x, y: tile.y }));
                this.applyClasses(wrapper, classes); // Update the position
            });
        } else if (tile.mergedFrom) {
            classes.push("tile-merged");
            this.applyClasses(wrapper, classes);
            // Render the tiles that merged
            tile.mergedFrom.forEach(merged => {
                this.addTile(merged);
            });
        } else {
            classes.push("tile-new");
            this.applyClasses(wrapper, classes);
        }

        wrapper.appendChild(inner);

        // Put the tile on the board
        this.tileContainer.appendChild(wrapper);
    }

    applyClasses(element, classes) {
        element.setAttribute("class", classes.join(" "));
    }

    normalizePosition(position) {
        return { x: position.x + 1, y: position.y + 1 };
    }

    positionClass(position) {
        position = this.normalizePosition(position);
        return "tile-position-" + position.x + "-" + position.y;
    }

    updateScore(score) {
        // Simple text update for the new HUD
        if (this.scoreContainer) {
            this.scoreContainer.textContent = score;
        }
        this.score = score;

        // We removed the +score floating animation logic as it conflicts with the new inline HUD design
    }

    updateBestScore(bestScore) {
        if (this.bestContainer) {
            this.bestContainer.textContent = bestScore;
        }
    }

    message(won) {
        const type = won ? "game-won" : "game-over";
        const message = won ? "You Win!" : "Game Over";

        this.messageContainer.classList.add(type);
        this.messageContainer.getElementsByTagName("p")[0].textContent = message;
    }

    showLevelComplete(level) {
        // Updated for new modal structure
        if (this.levelCompleteModal) {
            const levelValue = document.getElementById("lc-level-value");
            const targetValue = document.getElementById("lc-target-value");

            if (levelValue) levelValue.textContent = level;
            // Current target is not passed to this function directly but usually accessible.
            // We can pass it or read it. For now let's just show modal.
            // Best is to update it in actuate loop or pass it here.

            this.levelCompleteModal.style.display = "block";
        }
    }

    continueGame() {
        this.messageContainer.classList.remove("game-won");
        this.messageContainer.classList.remove("game-over");

        if (this.levelCompleteModal) {
            this.levelCompleteModal.style.display = "none";
        }

        const gameOverModal = document.getElementById("game-over-modal");
        if (gameOverModal) {
            gameOverModal.style.display = "none";
        }
    }

    clearContainer(container) {
        while (container.firstChild) {
            container.removeChild(container.firstChild);
        }
    }
}


