import { Grid } from './Grid.js';
import { Tile } from './Tile.js';
import { InputManager } from './InputManager.js';
import { Actuator } from './Actuator.js';
import { secureRandom } from './cryptoUtils.js';
import { LEVELS } from './levelConfig.js';
import { walletManager } from './WalletManager.js';

export class Game {
    constructor(size, InputManager, Actuator) {
        this.size = size; // Size of the grid
        this.inputManager = new InputManager();
        this.actuator = new Actuator();

        this.startTiles = 2;

        this.inputManager.on("move", this.move.bind(this));
        this.inputManager.on("restart", this.restart.bind(this));
        this.inputManager.on("keepPlaying", this.keepPlaying.bind(this));

        // this.setup(); // Game setup is now called manually after login
    }

    restart() {
        const now = Date.now();
        if (this.lastRestartTime && now - this.lastRestartTime < 500) {
            console.log("Ignoring restart (debounce)");
            return;
        }
        this.lastRestartTime = now;

        console.log("Restart trigger. Level Completed check:", this.levelCompleted);
        if (this.levelCompleted) {
            console.log("Calling nextLevel()");
            this.nextLevel();
        } else {
            console.log("Calling normal setup()");
            this.actuator.continueGame(); // Clear the game won/lost message
            this.setup();
        }
    }

    keepPlaying() {
        this.keepPlaying = true;
        this.actuator.continueGame(); // Clear the game won/lost message
    }

    // Return true if the game is lost, or has won and hasn't kept playing
    isGameTerminated() {
        return this.over || (this.won && !this.keepPlaying);
    }

    setup(savedBestScore) {
        this.score = 0;
        this.over = false;
        this.won = false;
        this.keepPlaying = false;

        // Level System State
        this.currentLevel = 1;
        this.updateLevelConfig();
        this.resetLevelState();

        // Initialize bestScore if provided
        if (savedBestScore !== undefined) {
            this.bestScore = savedBestScore;
        }
        // Ensure bestScore is at least 0
        if (this.bestScore === undefined) {
            this.bestScore = 0;
        }

        this.setupLevel();
    }

    setupLevel() {
        this.grid = new Grid(this.size);
        this.over = false;
        this.won = false;
        this.keepPlaying = false;
        // Don't reset score here, only grid

        // Add the initial tiles
        this.addStartTiles();

        // Update the actuator
        this.actuate();
    }

    updateLevelConfig() {
        const predefined = LEVELS.find(l => l.level === this.currentLevel);
        if (predefined) {
            this.currentLevelConfig = predefined;
        } else {
            // Algorithmic progression for levels > 10
            // Cycle targets: 256 -> 512 -> 1024 -> 2048 -> 4096
            const baseTargets = [256, 512, 1024, 2048, 4096];
            const cycleIndex = (this.currentLevel - 11) % 5;

            // Move limits get tighter: start at 90, decrease by 5 every cycle, floor at 30
            const cycleCount = Math.floor((this.currentLevel - 11) / 5);
            const moveBase = 90 - (cycleCount * 5);

            this.currentLevelConfig = {
                level: this.currentLevel,
                targetTile: baseTargets[cycleIndex],
                moveLimit: Math.max(30, moveBase),
                scoreMultiplier: 6 + (this.currentLevel - 10) * 0.5
            };
        }
    }

    addStartTiles() {
        for (let i = 0; i < this.startTiles; i++) {
            this.addRandomTile();
        }
    }

    addRandomTile() {
        if (this.grid.cellsAvailable()) {
            const value = secureRandom() < 0.9 ? 2 : 4;
            const tile = new Tile(this.grid.randomEmptyCell(), value);

            this.grid.insertTile(tile);
        }
    }

    actuate(levelJustCompleted = false) {
        // Update best score dynamically
        if (this.score > this.bestScore) {
            this.bestScore = this.score;
        }

        // Level completion is now checked in move()

        if (this.levelCompleted && !levelJustCompleted) {
            // Waiting for user to proceed
            return;
        }

        this.actuator.actuate(this.grid, {
            score: this.score,
            over: this.over,
            won: this.won,
            bestScore: this.bestScore,
            terminated: this.isGameTerminated(),
            level: this.currentLevel,
            levelConfig: this.currentLevelConfig,
            movesUsed: this.movesUsed,
            highestTileReached: this.highestTileReached
        });

        // Update HUD
        this.actuator.updateLevel(
            this.currentLevel,
            this.score,
            this.currentLevelConfig.targetTile,
            this.movesUsed,
            this.currentLevelConfig.moveLimit
        );

        if (levelJustCompleted) {
            setTimeout(() => {
                this.actuator.showLevelComplete(this.currentLevel);
            }, 300); // 300ms delay for merge animation
        }

        if (this.over) {
            this.saveProgress();
            console.log("Game Over");
        }
    }

    saveProgress() {
        // Use wallet address as player ID if available
        const account = walletManager.getAccount();
        if (!account) return;

        const key = `leaderboard_${account}`;
        let storedData = { bestScore: 0, highestLevelReached: 1 };

        try {
            const raw = localStorage.getItem(key);
            if (raw) storedData = JSON.parse(raw);
        } catch (e) {
            console.error("Error reading progress", e);
        }

        let updated = false;
        if (this.score > storedData.bestScore) {
            storedData.bestScore = this.score;
            updated = true;
        }
        if (this.currentLevel > storedData.highestLevelReached) {
            storedData.highestLevelReached = this.currentLevel;
            updated = true;
        }

        if (updated) {
            localStorage.setItem(key, JSON.stringify(storedData));
            console.log("Progress saved for leaderboard:", storedData);
        }
    }

    nextLevel() {
        this.currentLevel++;
        this.updateLevelConfig();
        this.resetLevelState();
        this.actuator.continueGame(); // Clear messages
        this.actuator.clearContainer(this.actuator.tileContainer);
        this.setupLevel();
    }

    resetLevelState() {
        this.levelCompleted = false;
        this.movesUsed = 0;
        this.highestTileReached = 0;
    }

    // Save all tile positions and remove merger info
    prepareTiles() {
        this.grid.eachCell((x, y, tile) => {
            if (tile) {
                tile.mergedFrom = null;
                tile.savePosition();
            }
        });
    }

    moveTile(tile, cell) {
        this.grid.removeTile(tile);
        tile.updatePosition(cell);
        this.grid.insertTile(tile);
    }

    getHighestTile(grid) {
        let max = 0;
        for (let i = 0; i < grid.size; i++) {
            for (let j = 0; j < grid.size; j++) {
                const cell = grid.cellContent({ x: i, y: j });
                if (cell && cell.value > max) {
                    max = cell.value;
                }
            }
        }
        return max;
    }

    move(direction) {
        // 0: up, 1: right, 2: down, 3: left
        const self = this;

        if (this.isGameTerminated() || this.levelCompleted) return; // Don't do anything if the game's over or level is completed

        let cell, tile;

        const vector = this.getVector(direction);
        const traversals = this.buildTraversals(vector);
        let moved = false;

        // Save the current tile positions and remove merger information
        this.prepareTiles();

        // Traverse the grid in the right direction and move tiles
        traversals.x.forEach(function (x) {
            traversals.y.forEach(function (y) {
                cell = { x: x, y: y };
                tile = self.grid.cellContent(cell);

                if (tile) {
                    const positions = self.findFarthestPosition(cell, vector);
                    const next = self.grid.cellContent(positions.next);

                    // Only one merger per row traversal?
                    if (next && next.value === tile.value && !next.mergedFrom) {
                        const merged = new Tile(positions.next, tile.value * 2);
                        merged.mergedFrom = [tile, next];

                        self.grid.insertTile(merged);
                        self.grid.removeTile(tile);

                        // Converge the two tiles' positions
                        tile.updatePosition(positions.next);

                        // Update the score
                        self.score += merged.value * self.currentLevelConfig.scoreMultiplier;

                        // The mighty 2048 tile
                        if (merged.value === 2048) self.won = true;
                    } else {
                        self.moveTile(tile, positions.farthest);
                    }

                    if (!self.positionsEqual(cell, tile)) {
                        moved = true; // The tile moved from its original cell!
                    }
                }
            });
        });

        if (moved) {
            this.movesUsed++; // Increment moves used
            this.addRandomTile();

            // 1. UPDATE STATE: Compute highest tile checking the entire grid state
            this.highestTileReached = this.getHighestTile(this.grid);

            let justReached = false;
            // 2. CHECK LEVEL COMPLETION (Once per level, AFTER update, BEFORE Game Over)
            if (this.highestTileReached >= this.currentLevelConfig.targetTile && !this.levelCompleted) {
                this.levelCompleted = true;
                justReached = true;
            }

            // 3. CHECK GAME OVER (Moves) - Only if NOT completed
            if (!this.levelCompleted &&
                this.currentLevelConfig.moveLimit !== Infinity &&
                this.movesUsed >= this.currentLevelConfig.moveLimit) {
                // Double check target using the reliable source checking grid state
                const currentHighest = this.getHighestTile(this.grid);
                if (currentHighest < this.currentLevelConfig.targetTile) {
                    this.over = true;
                }
            }

            if (!this.movesAvailable() && !this.levelCompleted) {
                this.over = true; // Game over!
            }

            this.actuate(justReached);
        }
    }

    getVector(direction) {
        // Vectors representing tile movement
        const map = {
            0: { x: 0, y: -1 }, // Up
            1: { x: 1, y: 0 },  // Right
            2: { x: 0, y: 1 },  // Down
            3: { x: -1, y: 0 }  // Left
        };

        return map[direction];
    }

    buildTraversals(vector) {
        const traversals = { x: [], y: [] };

        for (let pos = 0; pos < this.size; pos++) {
            traversals.x.push(pos);
            traversals.y.push(pos);
        }

        // Always traverse from the farthest cell in the chosen direction
        if (vector.x === 1) traversals.x = traversals.x.reverse();
        if (vector.y === 1) traversals.y = traversals.y.reverse();

        return traversals;
    }

    findFarthestPosition(cell, vector) {
        let previous;

        // Progress towards the vector direction until an obstacle is found
        do {
            previous = cell;
            cell = { x: previous.x + vector.x, y: previous.y + vector.y };
        } while (this.grid.withinBounds(cell) &&
            this.grid.cellAvailable(cell));

        return {
            farthest: previous,
            next: cell // Used to check if a merge is required
        };
    }

    movesAvailable() {
        return this.grid.cellsAvailable() || this.tileMatchesAvailable();
    }

    tileMatchesAvailable() {
        const self = this;

        let tile;

        for (let x = 0; x < this.size; x++) {
            for (let y = 0; y < this.size; y++) {
                tile = this.grid.cellContent({ x: x, y: y });

                if (tile) {
                    for (let direction = 0; direction < 4; direction++) {
                        const vector = self.getVector(direction);
                        const cell = { x: x + vector.x, y: y + vector.y };

                        const other = self.grid.cellContent(cell);

                        if (other && other.value === tile.value) {
                            return true; // These two tiles can be merged
                        }
                    }
                }
            }
        }

        return false;
    }

    positionsEqual(first, second) {
        return first.x === second.x && first.y === second.y;
    }
}
