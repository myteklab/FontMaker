/**
 * FontMaker.js
 * Holds the font being made and passes changes between the panels.
 *
 * Every edit ends in changed(), which goes through gridEditor.onChange: that is the one place
 * a wrapper listens to know there is something to save.
 */

class FontMaker {
    constructor() {
        this.characterMap = new Map();
        this.currentChar = 'A';
        this.clipboard = null;
        this.settings = Object.assign(FontGenerator.defaults(16), { word: '' });
        this.fillBlanks();

        this.fontProject = new FontProject();
        this.history = new FontHistory(this);
        this.gridEditor = new GridEditor(document.getElementById('grid-canvas'), this);
        this.gridEditor.onChange = () => this.refresh();
        this.previewPanel = new PreviewPanel(document.getElementById('preview-canvas'), this);
        this.uiManager = new UIManager(this);
        this.startDialog = new StartDialog(this);
        this.poster = new Poster(this);
        this.handwriting = new Handwriting(this);

        this.selectCharacter('A');
        this.refresh();

        window.serializeProjectData = () => JSON.stringify(this.fontProject.serializeProject(this.characterMap, this.settings));
        window.loadProjectData = data => {
            try {
                this.useFont(this.fontProject.deserializeProject(typeof data === 'string' ? JSON.parse(data) : data));
                this.history.clear();
                this.startDialog.close();
            } catch (error) {
                console.error('Error loading project data:', error);
                this.uiManager.showToast('This font could not be opened', 'error');
            }
        };
    }

    /** An empty letter for every key, on the current grid. */
    fillBlanks() {
        const size = this.settings.gridSize;
        for (let code = 33; code <= 126; code++) {
            const have = this.characterMap.get(code);
            if (!have || (!have.isDesigned() && have.gridSize !== size)) {
                this.characterMap.set(code, new Character(String.fromCharCode(code), size));
            }
        }
    }

    /** Replace the whole font: a saved project, a starter, or a scanned sheet. */
    useFont(font) {
        this.characterMap = font.characterMap;
        this.settings = Object.assign({ word: '' }, font.settings);
        // Two early projects hold letters on more than one grid. The letter follows the font.
        this.characterMap.forEach((character, code) => {
            if (character.gridSize !== this.settings.gridSize) {
                this.characterMap.set(code, character.resized(this.settings.gridSize,
                    Math.floor(character.gridSize * 0.75), this.settings.baseline, this.settings.gridSize / character.gridSize));
            }
        });
        this.fillBlanks();
        if (this.settings.word) this.previewPanel.setText(this.settings.word);
        // The letter first: rebuilding the buttons goes to whichever tab holds it.
        this.uiManager.charset = this.settings.word ? 'word' : 'uppercase';
        this.selectCharacter(this.uiManager.myWord()[0] || 'A');
        this.uiManager.showSettings();
        this.refresh();
    }

    get character() {
        return this.characterMap.get(this.currentChar.charCodeAt(0));
    }

    selectCharacter(char) {
        const code = char.charCodeAt(0);
        if (!this.characterMap.has(code)) this.characterMap.set(code, new Character(char, this.settings.gridSize));
        this.currentChar = char;
        this.gridEditor.setCharacter(this.characterMap.get(code));
        this.uiManager.showCurrent();
    }

    changed() {
        this.gridEditor.onChange();
    }

    refresh() {
        this.gridEditor.render();
        this.previewPanel.render();
        this.uiManager.refresh();
    }

    // ---- one letter ----

    /** Run an edit on the current letter with an undo step, unless it changed nothing. */
    editLetter(edit) {
        this.history.begin();
        edit(this.character);
        if (this.history.commit()) this.changed();
    }

    clearCharacter() {
        this.editLetter(c => {
            c.clear();
            c.leftBearing = c.rightBearing = 0;
        });
    }

    copyCharacter() {
        this.clipboard = { character: this.character.clone(), baseline: this.settings.baseline };
        this.uiManager.showToast('Copied ' + this.currentChar, 'success');
    }

    pasteCharacter() {
        if (!this.clipboard) {
            this.uiManager.showToast('Copy a letter first', 'error');
            return;
        }
        const size = this.settings.gridSize;
        const from = this.clipboard.character;
        const source = from.gridSize === size ? from
            : from.resized(size, this.clipboard.baseline, this.settings.baseline, size / from.gridSize);
        this.editLetter(c => {
            c.grid = source.grid.map(row => row.slice());
            c.leftBearing = source.leftBearing;
            c.rightBearing = source.rightBearing;
        });
    }

    flipHorizontal() { this.editLetter(c => c.flipHorizontal()); }
    flipVertical() { this.editLetter(c => c.flipVertical()); }
    shift(direction) { this.editLetter(c => c.shift(direction)); }
    centerHorizontal() { this.editLetter(c => c.centerHorizontal()); }
    centerVertical() { this.editLetter(c => c.centerVertical()); }
    centerBoth() { this.editLetter(c => c.centerBoth()); }
    undo() { this.history.step(this.history.past, this.history.future); }
    redo() { this.history.step(this.history.future, this.history.past); }

    // ---- the whole font ----

    /** Run an edit on the settings or on many letters, as one undo step. */
    editFont(edit) {
        this.history.beginFont();
        edit();
        this.uiManager.showSettings();
        this.changed();
    }

    setFontName(name) {
        this.settings.fontName = name;
        this.changed();
    }

    setStyle(change) {
        this.editFont(() => { this.settings.style = Object.assign({}, this.settings.style, change); });
    }

    setBaseline(row) {
        const baseline = Math.max(1, Math.min(this.settings.gridSize, row || 0));
        if (baseline !== this.settings.baseline) this.editFont(() => { this.settings.baseline = baseline; });
        else this.uiManager.showSettings();
    }

    setGridSize(size) {
        const old = this.settings.gridSize;
        if (size === old) return;
        const oldBaseline = this.settings.baseline;
        const drawn = Array.from(this.characterMap.values()).filter(c => c.isDesigned());

        const whole = size > old && size % old === 0;
        const baseline = whole ? oldBaseline * (size / old) : Math.max(1, Math.round(oldBaseline * size / old));

        // One scale for the whole font, from its ink and not its grid: letters moved from 16 to
        // 24 fill part of the grid, and shrinking by grid would shrink them twice.
        let above = 0, below = 0, wide = 0;
        drawn.forEach(c => {
            const ink = FontGenerator.inkBounds(c);
            above = Math.max(above, oldBaseline - ink.minY);
            below = Math.max(below, ink.maxY + 1 - oldBaseline);
            wide = Math.max(wide, ink.maxX - ink.minX + 1);
        });
        const room = Math.min(1, above ? baseline / above : 1, below ? (size - baseline) / below : 1, wide ? size / wide : 1);
        const scale = whole ? size / old : Math.max(room, Math.min(1, size / old));

        this.editFont(() => {
            this.characterMap = new Map(Array.from(this.characterMap, ([code, c]) => [code, c.resized(size, oldBaseline, baseline, scale)]));
            this.settings.gridSize = size;
            this.settings.baseline = baseline;
            if (this.settings.letterGap !== null) this.settings.letterGap = Math.round(this.settings.letterGap * scale);
            Object.keys(this.settings.pairs).forEach(p => {
                this.settings.pairs[p] = Math.round(this.settings.pairs[p] * scale);
                if (!this.settings.pairs[p]) delete this.settings.pairs[p];
            });
            this.gridEditor.setCharacter(this.character);
        });
        if (drawn.length) {
            const lost = scale < 1;
            this.uiManager.showToast(lost
                ? 'Letters redrawn on ' + size + ' by ' + size + ', with less detail. Undo brings them back.'
                : 'Letters moved to ' + size + ' by ' + size, lost ? 'warning' : 'success');
        }
    }

    // ---- files ----

    /** Save to the student's files when the page around the app offers that, else download. */
    async saveFile(bytes, filename, type) {
        const blob = new Blob([bytes], { type });
        const host = window.fontMakerHost;
        if (host && host.saveFile) {
            await host.saveFile(blob, filename, type);
            return 'files';
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        return 'download';
    }

    static fileName(name, extension) {
        return (name.replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '').toLowerCase() || 'my_font') + '.' + extension;
    }

    async exportFont(name) {
        const font = FontGenerator.generateFont(this.characterMap, Object.assign({}, this.settings, { fontName: name }));
        const filename = FontMaker.fileName(name, 'ttf');
        const where = await this.saveFile(font.toArrayBuffer(), filename, 'font/ttf');
        return { filename, where };
    }

    hasLetters() {
        return Array.from(this.characterMap.values()).some(c => c.isDesigned());
    }
}

/**
 * Undo for the whole font. A step is either one letter or everything, and going back to a
 * letter's step opens that letter, so nothing changes out of sight.
 */
class FontHistory {
    constructor(app) {
        this.app = app;
        this.clear();
    }

    clear() {
        this.past = [];
        this.future = [];
        this.open = null;
        this.buttons();
    }

    letter(char) {
        const c = this.app.characterMap.get(char.charCodeAt(0));
        return { char, grid: c.grid.map(row => row.slice()), left: c.leftBearing, right: c.rightBearing };
    }

    font() {
        return {
            map: new Map(Array.from(this.app.characterMap, ([code, c]) => [code, c.clone()])),
            settings: JSON.parse(JSON.stringify(this.app.settings)),
            char: this.app.currentChar
        };
    }

    push(step) {
        this.past.push(step);
        if (this.past.length > 200) this.past.shift();
        this.future = [];
        this.buttons();
    }

    begin() {
        this.open = this.letter(this.app.currentChar);
    }

    /** Keep the step only if the letter is different now. Returns whether it was. */
    commit() {
        const before = this.open;
        this.open = null;
        if (!before) return false;
        const now = this.letter(before.char);
        if (JSON.stringify(now) === JSON.stringify(before)) return false;
        this.push(before);
        return true;
    }

    beginFont() {
        this.push(this.font());
    }

    step(from, to) {
        // Ctrl+Z in the middle of a stroke would pull the letter out from under it.
        if (!from.length || this.open) return;
        const app = this.app;
        // It may be offering the very undo that was just pressed.
        app.uiManager.hideToast();
        const step = from.pop();
        if (step.map) {
            to.push(this.font());
            app.characterMap = step.map;
            app.settings = step.settings;
            app.selectCharacter(step.char);
            app.uiManager.showSettings();
        } else {
            to.push(this.letter(step.char));
            const c = app.characterMap.get(step.char.charCodeAt(0));
            c.grid = step.grid;
            c.leftBearing = step.left;
            c.rightBearing = step.right;
            app.selectCharacter(step.char);
        }
        this.buttons();
        app.changed();
    }

    buttons() {
        document.getElementById('btn-undo').disabled = !this.past.length;
        document.getElementById('btn-redo').disabled = !this.future.length;
    }
}
