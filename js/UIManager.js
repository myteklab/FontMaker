/**
 * UIManager.js
 * The panels round the grid.
 */

const CHARSETS = {
    uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    lowercase: 'abcdefghijklmnopqrstuvwxyz',
    numbers: '0123456789',
    symbols: '!@#$%^&*()_+-=[]{}|;:\'",.<>?/\\`~'
};

const STYLE_SHAPES = ['squares', 'rounded', 'smooth', 'dots'];

class UIManager {
    constructor(app) {
        this.app = app;
        this.charset = 'uppercase';
        this.toastTimer = null;
        this.listen();
        this.buildCharacters();
        this.showSettings();
    }

    $(id) {
        return document.getElementById(id);
    }

    click(id, run) {
        this.$(id).addEventListener('click', run);
    }

    listen() {
        const app = this.app;
        this.click('btn-start', () => app.startDialog.open());
        this.click('btn-export-ttf', () => this.openExport());
        this.click('btn-poster', () => app.poster.open());

        this.$('input-font-name').addEventListener('input', e => app.setFontName(e.target.value));
        this.$('select-grid-size').addEventListener('change', e => app.setGridSize(parseInt(e.target.value, 10)));
        this.$('input-baseline').addEventListener('change', e => app.setBaseline(parseInt(e.target.value, 10)));

        document.querySelectorAll('.tool-btn').forEach(b => b.addEventListener('click', () => this.selectTool(b.dataset.tool)));
        document.querySelectorAll('.shape-btn').forEach(b => b.addEventListener('click', () => app.setStyle({ shape: b.dataset.shape })));
        ['bold', 'slant', 'hollow'].forEach(key => this.click('btn-' + key, () => app.setStyle({ [key]: !app.settings.style[key] })));

        this.click('btn-undo', () => app.undo());
        this.click('btn-redo', () => app.redo());
        this.click('btn-clear-char', () => app.clearCharacter());
        this.click('btn-copy-char', () => app.copyCharacter());
        this.click('btn-paste-char', () => app.pasteCharacter());
        this.click('btn-flip-h', () => app.flipHorizontal());
        this.click('btn-flip-v', () => app.flipVertical());
        ['up', 'down', 'left', 'right'].forEach(d => this.click('btn-shift-' + d, () => app.shift(d)));
        this.click('btn-center-h', () => app.centerHorizontal());
        this.click('btn-center-v', () => app.centerVertical());
        this.click('btn-center-both', () => app.centerBoth());

        const editor = () => app.gridEditor;
        const toggle = (id, set) => this.$(id).addEventListener('change', e => { set(e.target.checked); editor().render(); });
        toggle('checkbox-show-grid', on => { editor().showGrid = on; });
        toggle('checkbox-show-baseline', on => { editor().showBaseline = on; });
        toggle('checkbox-neighbors', on => { editor().showNeighbors = on; });
        toggle('checkbox-mirror-mode', on => editor().setMirrorMode(on));
        this.click('btn-zoom-in', () => editor().zoom(0.2));
        this.click('btn-zoom-out', () => editor().zoom(-0.2));

        document.querySelectorAll('.char-tab').forEach(tab => tab.addEventListener('click', () => {
            this.charset = tab.dataset.charset;
            this.buildCharacters();
        }));

        this.$('input-preview-text').addEventListener('input', e => {
            app.previewPanel.setText(e.target.value);
            app.gridEditor.render();
        });
        this.$('range-preview-size').addEventListener('input', e => {
            this.$('preview-size-label').textContent = e.target.value + 'px';
            app.previewPanel.setFontSize(parseInt(e.target.value, 10));
        });

        this.listenSpacing();

        document.querySelectorAll('.modal').forEach(modal => {
            modal.addEventListener('click', e => {
                if (e.target === modal || e.target.closest('.modal-close')) this.closeModal(modal);
            });
        });
        this.$('export-form').addEventListener('submit', e => {
            e.preventDefault();
            this.runExport();
        });
        document.addEventListener('keydown', e => this.onKey(e));
    }

    // ---- dialogs ----

    openModal(id) {
        this.$(id).classList.add('active');
    }

    closeModal(modal) {
        modal.classList.remove('active');
        modal.dispatchEvent(new CustomEvent('closed'));
    }

    openExport() {
        const { app } = this;
        if (!app.hasLetters()) {
            this.showToast('Draw at least one letter first', 'error');
            return;
        }
        const stats = FontGenerator.getCharacterCoverage(app.characterMap);
        this.$('export-font-name').value = app.settings.fontName;
        this.$('export-count').textContent = stats.designed === stats.total
            ? 'Every key on the keyboard has a letter.'
            : stats.designed + ' of ' + stats.total + ' letters are drawn. A program shows its own letter for the rest.';
        this.$('export-status').textContent = '';
        this.$('export-uses').textContent = '';
        this.$('btn-confirm-export').disabled = false;
        this.openModal('modal-export');
        this.$('export-font-name').select();
    }

    async runExport() {
        const name = this.$('export-font-name').value.trim() || 'My Font';
        const status = this.$('export-status'), button = this.$('btn-confirm-export');
        button.disabled = true;
        status.className = '';
        status.textContent = 'Making the font...';
        try {
            const { filename, where } = await this.app.exportFont(name);
            status.className = 'good';
            status.textContent = (where === 'files' ? 'Saved to your files: ' : 'Downloaded: ') + filename;
            this.showUses();
        } catch (error) {
            console.error('Export error:', error);
            status.className = 'bad';
            status.textContent = 'The font could not be saved. Try again.';
        }
        button.disabled = false;
    }

    /** Other places that can use this font, if the page around the app knows any. */
    showUses() {
        const uses = (window.fontMakerHost && window.fontMakerHost.usedIn) || [];
        const box = this.$('export-uses');
        box.textContent = uses.length ? 'Save this project and your font also shows up in: ' : '';
        uses.forEach((use, i) => {
            const a = document.createElement('a');
            a.href = use.url;
            a.target = '_blank';
            a.rel = 'noopener';
            a.textContent = use.name;
            box.append(i ? ', ' : '', a);
        });
    }

    // ---- keys ----

    onKey(e) {
        const open = document.querySelector('.modal.active');
        if (e.key === 'Escape' && open) this.closeModal(open);
        if (open || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;

        const key = e.key.toLowerCase();
        if (e.ctrlKey || e.metaKey) {
            const run = {
                z: () => e.shiftKey ? this.app.redo() : this.app.undo(),
                y: () => this.app.redo(),
                c: () => this.app.copyCharacter(),
                v: () => this.app.pasteCharacter()
            }[key];
            if (run) {
                e.preventDefault();
                run();
            }
            return;
        }
        const tool = { p: 'pencil', e: 'eraser', f: 'fill', l: 'line', m: 'move', s: 'spacing' }[key];
        if (tool) this.selectTool(tool);
        if (key === '+' || key === '=') this.app.gridEditor.zoom(0.2);
        if (key === '-' || key === '_') this.app.gridEditor.zoom(-0.2);
        if (key === 'arrowleft' || key === 'arrowright') {
            e.preventDefault();
            this.stepCharacter(key === 'arrowleft' ? -1 : 1);
        }
    }

    selectTool(tool) {
        this.app.gridEditor.setTool(tool);
        document.querySelectorAll('.tool-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.tool === tool);
            b.setAttribute('aria-pressed', b.dataset.tool === tool);
        });
        if (tool === 'spacing') this.$('panel-spacing').open = true;
    }

    // ---- letters ----

    myWord() {
        return Array.from(new Set((this.app.settings.word || '').replace(/[^\x21-\x7e]/g, ''))).join('');
    }

    buildCharacters() {
        const word = this.myWord();
        if (this.charset === 'word' && !word) this.charset = 'uppercase';
        document.querySelectorAll('.char-tab').forEach(tab => {
            tab.classList.toggle('active', tab.dataset.charset === this.charset);
            if (tab.dataset.charset === 'word') tab.hidden = !word;
        });
        const grid = this.$('character-grid');
        grid.textContent = '';
        (this.charset === 'word' ? word : CHARSETS[this.charset]).split('').forEach(char => {
            const button = document.createElement('button');
            button.className = 'char-btn';
            button.dataset.char = char;
            button.title = 'Draw ' + char;
            const canvas = document.createElement('canvas');
            canvas.className = 'char-preview-canvas';
            canvas.width = canvas.height = 56;
            const text = document.createElement('span');
            text.className = 'char-btn-text';
            text.textContent = char;
            button.append(canvas, text);
            button.addEventListener('click', () => this.app.selectCharacter(char));
            grid.append(button);
        });
        this.markCurrent();
        this.drawCharacters();
    }

    stepCharacter(by) {
        const chars = this.charset === 'word' ? this.myWord() : CHARSETS[this.charset];
        const next = chars[chars.indexOf(this.app.currentChar) + by];
        if (next) this.app.selectCharacter(next);
    }

    /** A letter was picked: open the tab that holds it, if it is not on this one. */
    showCurrent() {
        const char = this.app.currentChar;
        this.$('current-char-display').textContent = char;
        const showing = this.charset === 'word' ? this.myWord() : CHARSETS[this.charset];
        if (!showing.includes(char)) {
            const home = Object.keys(CHARSETS).find(k => CHARSETS[k].includes(char));
            if (home) {
                this.charset = home;
                this.buildCharacters();
                return;
            }
        }
        this.markCurrent();
    }

    /** Leaves the tab alone, so looking through a-z does not need a small letter open. */
    markCurrent() {
        document.querySelectorAll('.char-btn').forEach(b => b.classList.toggle('active', b.dataset.char === this.app.currentChar));
        this.showSpacing();
        this.showHelper();
    }

    drawCharacters() {
        const { characterMap, settings } = this.app;
        document.querySelectorAll('.char-btn').forEach(button => {
            const character = characterMap.get(button.dataset.char.charCodeAt(0));
            const drawn = !!character && character.isDesigned();
            button.classList.toggle('designed', drawn);
            if (drawn) UIManager.drawSample(button.firstChild, button.dataset.char, characterMap, settings, '#93c5fd');
        });
    }

    /** Text centered on a small canvas, as large as fits. */
    static drawSample(canvas, text, characterMap, settings, color) {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const units = FontGenerator.layout(text, characterMap, settings).width || 1;
        const size = Math.min(canvas.height * 0.98, canvas.width * 0.96 * settings.gridSize / units);
        ctx.fillStyle = color;
        FontGenerator.drawText(ctx, text, characterMap, settings, (canvas.width - units * size / settings.gridSize) / 2,
            (canvas.height - size) / 2 + size * settings.baseline / settings.gridSize, size);
    }

    showHelper() {
        const { app } = this, box = this.$('helper-bar');
        const character = app.character;
        const ideas = character && !character.isDesigned() ? LetterHelper.ideas(app.currentChar, app.characterMap) : [];
        box.textContent = '';
        box.hidden = !ideas.length;
        if (!ideas.length) return;
        box.append('Start ' + app.currentChar + ' from: ');
        ideas.forEach(idea => {
            const button = document.createElement('button');
            button.className = 'helper-btn';
            button.textContent = idea.from + (idea.words ? ', ' + idea.words : '');
            button.addEventListener('click', () => {
                app.editLetter(c => { c.grid = LetterHelper.draft(idea, app.characterMap, app.settings); });
            });
            box.append(button);
        });
    }

    // ---- style, spacing, settings ----

    showSettings() {
        const { settings } = this.app;
        this.$('input-font-name').value = settings.fontName;
        const select = this.$('select-grid-size');
        if (!Array.from(select.options).some(o => o.value === String(settings.gridSize))) {
            select.add(new Option(settings.gridSize + ' by ' + settings.gridSize, settings.gridSize));
        }
        select.value = settings.gridSize;
        this.$('input-baseline').value = settings.baseline;
        this.$('input-baseline').max = settings.gridSize;
        ['bold', 'slant', 'hollow'].forEach(key => {
            this.$('btn-' + key).classList.toggle('active', settings.style[key]);
            this.$('btn-' + key).setAttribute('aria-pressed', settings.style[key]);
        });
        document.querySelectorAll('.shape-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.shape === settings.style.shape);
            b.setAttribute('aria-pressed', b.dataset.shape === settings.style.shape);
        });
        const range = this.$('range-letter-gap');
        range.max = Math.max(4, Math.round(settings.gridSize / 2));
        range.value = settings.letterGap === null ? FontGenerator.autoGap(settings.gridSize) : settings.letterGap;
        this.$('letter-gap-label').textContent = range.value;
        this.$('checkbox-mono').checked = settings.mono;
        this.buildCharacters();
        this.showPairs();
    }

    listenSpacing() {
        const { app } = this;
        const range = this.$('range-letter-gap');
        // One undo step for the whole drag, taken when it starts.
        let dragging = false;
        range.addEventListener('input', () => {
            if (!dragging) app.history.beginFont();
            dragging = true;
            app.settings.letterGap = parseInt(range.value, 10);
            this.$('letter-gap-label').textContent = range.value;
            app.changed();
        });
        range.addEventListener('change', () => { dragging = false; });
        this.$('checkbox-mono').addEventListener('change', e => app.editFont(() => { app.settings.mono = e.target.checked; }));
        [['left', 'leftBearing'], ['right', 'rightBearing']].forEach(([side, key]) => {
            [['less', -1], ['more', 1]].forEach(([word, by]) => this.click('btn-' + side + '-' + word, () => app.editLetter(c => {
                const ink = FontGenerator.inkBounds(c);
                if (ink) c[key] = Math.max(ink.minX - ink.maxX - 1, Math.min(app.settings.gridSize, c[key] + by));
            })));
        });

        const input = this.$('input-pair');
        input.addEventListener('input', () => this.showPairs());
        [['btn-pair-closer', -1], ['btn-pair-apart', 1]].forEach(([id, by]) => this.click(id, () => {
            const pair = input.value;
            if (!/^[\x21-\x7e]{2}$/.test(pair)) {
                this.showToast('Type two letters, like AV', 'error');
                return;
            }
            const limit = app.settings.gridSize;
            const value = Math.max(-limit, Math.min(limit, (app.settings.pairs[pair] || 0) + by));
            app.editFont(() => {
                if (value) app.settings.pairs[pair] = value;
                else delete app.settings.pairs[pair];
            });
        }));
    }

    showSpacing() {
        const c = this.app.character;
        if (!c) return;
        const words = n => n === 0 ? 'normal' : (n > 0 ? '+' : '') + n;
        this.$('spacing-letter').textContent = this.app.currentChar;
        this.$('left-value').textContent = words(c.leftBearing);
        this.$('right-value').textContent = words(c.rightBearing);
        this.$('spacing-one').classList.toggle('off', this.app.settings.mono);
        this.$('spacing-pairs').classList.toggle('off', this.app.settings.mono);
    }

    showPairs() {
        const { app } = this, { pairs } = app.settings, list = this.$('pair-list');
        this.$('pair-value').textContent = pairs[this.$('input-pair').value] || 0;
        list.textContent = '';
        Object.keys(pairs).forEach(pair => {
            const b = document.createElement('button');
            b.className = 'pair-chip';
            b.textContent = pair + ' ' + (pairs[pair] > 0 ? '+' : '') + pairs[pair];
            b.title = 'Change ' + pair;
            b.addEventListener('click', () => {
                this.$('input-pair').value = pair;
                this.showPairs();
            });
            list.append(b);
        });
    }

    refresh() {
        const { characterMap, settings } = this.app;
        this.drawCharacters();
        this.showSpacing();
        this.showHelper();

        // Each shape button shows the student's own letters in that shape.
        const word = this.myWord().split('');
        const sample = word.concat('A', 'a', this.app.currentChar)
            .filter((c, i, all) => all.indexOf(c) === i && characterMap.get(c.charCodeAt(0)) && characterMap.get(c.charCodeAt(0)).isDesigned())
            .slice(0, 2).join('');
        document.querySelectorAll('.shape-btn').forEach(b => {
            const canvas = b.querySelector('canvas');
            const look = Object.assign({}, settings, { style: Object.assign({}, settings.style, { shape: b.dataset.shape }) });
            let map = characterMap, text = sample;
            if (!text) {
                map = this.stand || (this.stand = StarterFonts.build('arcade').characterMap);
                look.gridSize = 9;
                look.baseline = 7;
                text = 'Aa';
            }
            UIManager.drawSample(canvas, text, map, look, '#e8eaf0');
        });

        const only = this.myWord();
        const stats = FontGenerator.getCharacterCoverage(characterMap, only);
        this.$('stat-chars-designed').textContent = stats.designed;
        this.$('stat-chars-total').textContent = stats.total;
        this.$('progress-fill').style.width = stats.percentage + '%';
    }

    showToast(message, type = 'info') {
        const toast = this.$('toast');
        toast.textContent = message;
        toast.className = 'toast show ' + type;
        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => this.hideToast(), 3500);
    }

    hideToast() {
        this.$('toast').classList.remove('show');
    }
}

/** Where a font begins: a starter, a blank grid, or handwriting. */
class StartDialog {
    constructor(app) {
        this.app = app;
        this.modal = document.getElementById('modal-start');
        this.list = document.getElementById('starter-list');
        document.getElementById('btn-start-blank').addEventListener('click', () => this.begin(null));
        // Off until a real sheet of paper has been read. The page around the app can turn it on.
        document.getElementById('btn-start-handwriting').hidden = !window.fontMakerHandwriting;
        document.getElementById('btn-start-handwriting').addEventListener('click', () => {
            this.close();
            app.handwriting.open();
        });
    }

    open() {
        if (!this.list.childElementCount) this.build();
        document.getElementById('input-just-word').value = this.app.settings.word || '';
        document.getElementById('start-replaces').hidden = !this.app.hasLetters();
        this.modal.classList.add('active');
    }

    close() {
        this.modal.classList.remove('active');
    }

    build() {
        StarterFonts.list().forEach(starter => {
            const { characterMap, settings } = StarterFonts.build(starter.id);
            const card = document.createElement('button');
            card.className = 'starter-card';
            card.dataset.starter = starter.id;
            const canvas = document.createElement('canvas');
            canvas.width = 320;
            canvas.height = 96;
            UIManager.drawSample(canvas, 'Rag 12', characterMap, settings, '#e8eaf0');
            const name = document.createElement('strong');
            name.textContent = starter.name;
            const note = document.createElement('small');
            note.textContent = starter.note;
            card.append(canvas, name, note);
            card.addEventListener('click', () => this.begin(starter.id));
            this.list.append(card);
        });
    }

    begin(id) {
        const { app } = this;
        const word = document.getElementById('input-just-word').value.trim();
        const had = app.hasLetters();
        app.history.beginFont();
        const font = id ? StarterFonts.build(id) : { characterMap: new Map(), settings: FontGenerator.defaults(app.settings.gridSize) };
        font.settings.word = word;
        app.useFont(font);
        app.changed();
        this.close();
        if (had) app.uiManager.showToast('New font started. Undo brings the old one back.', 'success');
    }
}
