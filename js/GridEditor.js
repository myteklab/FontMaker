/**
 * GridEditor.js
 * The big grid: drawing, moving, and dragging a letter's edges to space it.
 *
 * The canvas is wider than the grid. The letters on each side of this one in the preview text
 * show there at their true distance.
 */

class GridEditor {
    constructor(canvas, app) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.app = app;

        this.character = null;
        this.currentTool = 'pencil';
        this.showGrid = true;
        this.showBaseline = true;
        this.showNeighbors = true;
        this.mirrorMode = false;
        this.zoomLevel = 1;
        this.stroke = null;

        canvas.addEventListener('pointerdown', e => this.onDown(e));
        canvas.addEventListener('pointermove', e => this.onMove(e));
        canvas.addEventListener('pointerup', e => this.onUp(e));
        canvas.addEventListener('pointercancel', () => this.cancel());
        canvas.addEventListener('contextmenu', e => e.preventDefault());
        window.addEventListener('resize', () => this.render());
    }

    /** Replaced by the app, and wrapped by whatever saves the project. */
    onChange() {}

    get gridSize() {
        return this.app.settings.gridSize;
    }

    /** Empty columns on each side, where the neighbors show. */
    get margin() {
        return Math.ceil(this.gridSize * 0.45);
    }

    setCharacter(character) {
        this.cancel();
        this.character = character;
        this.render();
    }

    setTool(tool) {
        this.cancel();
        this.currentTool = tool;
        this.canvas.style.cursor = { fill: 'cell', move: 'move', spacing: 'ew-resize' }[tool] || 'crosshair';
        this.render();
    }

    setMirrorMode(on) {
        this.mirrorMode = on;
        this.render();
    }

    zoom(by) {
        this.zoomLevel = Math.max(0.6, Math.min(3, Math.round((this.zoomLevel + by) * 10) / 10));
        this.render();
    }

    // ---- pointer ----

    /** The square under the pointer. Not clamped: a line may start outside the grid. */
    cell(e) {
        const box = this.canvas.getBoundingClientRect();
        const x = (e.clientX - box.left) / this.square - this.margin;
        return { x: Math.floor(x), y: Math.floor((e.clientY - box.top) / this.square), exact: x };
    }

    onDown(e) {
        if (this.stroke || (e.button !== 0 && e.button !== 2)) return;
        // Focus leaves the text boxes, so the tool keys work after drawing. preventDefault
        // here would do that too, but it also stops the mouse events a guide listens for.
        if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
        if (this.canvas.setPointerCapture && e.pointerId !== undefined) {
            try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* the pointer is already gone */ }
        }
        const at = this.cell(e);
        const erase = e.button === 2 || this.currentTool === 'eraser';
        const tool = e.button === 2 ? 'eraser' : this.currentTool;
        this.app.history.begin();
        this.stroke = { tool, erase, from: at, last: at };

        if (tool === 'fill') {
            this.character.floodFill(at.x, at.y);
            this.finish();
        } else if (tool === 'spacing') {
            const edges = this.edges();
            this.stroke.side = edges && (at.exact < (edges.left + edges.right) / 2 ? 'leftBearing' : 'rightBearing');
            this.stroke.start = edges && this.character[this.stroke.side];
            if (!edges) this.cancel();
        } else if (tool === 'pencil' || tool === 'eraser') {
            this.draw(at, at);
        }
    }

    onMove(e) {
        const s = this.stroke;
        if (!s) return;
        const at = this.cell(e);
        if (s.tool === 'pencil' || s.tool === 'eraser') {
            if (at.x === s.last.x && at.y === s.last.y) return;
            this.draw(s.last, at);
        } else if (s.tool === 'spacing') {
            const moved = Math.round(at.exact - s.from.exact);
            const ink = FontGenerator.inkBounds(this.character);
            const reach = ink.maxX - ink.minX + 1;
            const value = s.start + (s.side === 'leftBearing' ? -moved : moved);
            this.character[s.side] = Math.max(-reach, Math.min(this.gridSize, value));
            this.app.uiManager.showSpacing();
        }
        s.last = at;
        this.render();
        this.app.previewPanel.render();
    }

    onUp(e) {
        const s = this.stroke;
        if (!s) return;
        const at = this.cell(e);
        if (s.tool === 'line') this.draw(s.from, at);
        if (s.tool === 'move') {
            this.character.grid = this.moved(at.x - s.from.x, at.y - s.from.y);
        }
        this.finish();
    }

    finish() {
        this.stroke = null;
        if (this.app.history.commit()) this.onChange();
        else this.render();
    }

    /** Drop a half made stroke and put the letter back. */
    cancel() {
        if (!this.stroke) return;
        this.stroke = null;
        const before = this.app.history.open;
        this.app.history.open = null;
        if (before && this.character) {
            this.character.grid = before.grid;
            this.character.leftBearing = before.left;
            this.character.rightBearing = before.right;
        }
        this.render();
    }

    /** Joined up with a line, or a fast drag leaves gaps. */
    draw(a, b) {
        const on = !this.stroke.erase;
        this.character.drawLine(a.x, a.y, b.x, b.y, on);
        if (this.mirrorMode) {
            const flip = x => this.gridSize - 1 - x;
            this.character.drawLine(flip(a.x), a.y, flip(b.x), b.y, on);
        }
        this.render();
    }

    moved(dx, dy) {
        return this.character.grid.map((row, y) => row.map((_, x) => this.character.getPixel(x - dx, y - dy)));
    }

    // ---- drawing ----

    /** Where this letter starts and ends on the grid, spacing included. */
    edges() {
        const settings = this.app.settings;
        const space = FontGenerator.spacing(this.character, settings, settings.mono ? FontGenerator.widest(this.app.characterMap) : 0);
        return space && { left: -space.shift, right: space.advance - space.shift };
    }

    fit() {
        const box = this.canvas.parentElement;
        const cells = this.gridSize + this.margin * 2;
        const room = Math.min((box.clientWidth - 8) / cells, (box.clientHeight - 8) / this.gridSize);
        this.square = Math.max(4, Math.floor(room > 0 ? room : 20)) * this.zoomLevel;
        const w = Math.round(cells * this.square), h = Math.round(this.gridSize * this.square);
        const dpr = window.devicePixelRatio || 1;
        if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
            this.canvas.width = Math.round(w * dpr);
            this.canvas.height = Math.round(h * dpr);
            this.canvas.style.width = w + 'px';
            this.canvas.style.height = h + 'px';
        }
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        return { w, h };
    }

    render() {
        if (!this.character) return;
        const { w, h } = this.fit();
        const ctx = this.ctx, s = this.square, n = this.gridSize, left = this.margin * s;
        const { style, baseline } = this.app.settings;
        const line = (x1, y1, x2, y2) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };

        ctx.fillStyle = '#16161e';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#0c0c12';
        ctx.fillRect(left, 0, n * s, h);

        // While a letter is being moved it is drawn where it will land.
        const st = this.stroke;
        const shown = this.character.clone();
        if (st && st.tool === 'move') shown.grid = this.moved(st.last.x - st.from.x, st.last.y - st.from.y);
        if (st && st.tool === 'line') {
            shown.drawLine(st.from.x, st.from.y, st.last.x, st.last.y, true);
            if (this.mirrorMode) shown.drawLine(n - 1 - st.from.x, st.from.y, n - 1 - st.last.x, st.last.y, true);
        }

        // Plain squares are the finished letter. Any other shape is drawn over dimmed squares.
        const plain = style.shape === 'squares' && !style.bold && !style.slant && !style.hollow;
        ctx.fillStyle = plain ? '#e8eaf0' : '#34405a';
        shown.grid.forEach((row, y) => row.forEach((on, x) => {
            if (on) ctx.fillRect(left + x * s, y * s, s, s);
        }));

        if (this.showGrid) {
            ctx.strokeStyle = plain ? '#2d2d44' : '#262638';
            ctx.lineWidth = 1;
            for (let i = 0; i <= n; i++) {
                line(left + i * s, 0, left + i * s, h);
                line(left, i * s, left + n * s, i * s);
            }
        }

        if (!plain) {
            ctx.fillStyle = 'rgba(147, 197, 253, 0.92)';
            ctx.beginPath();
            FontGenerator.addPath(ctx, FontGenerator.outline(shown, this.app.settings), left, 0, s);
            ctx.fill();
        }

        if (this.showNeighbors) this.renderNeighbors(left, h, w);

        if (this.showBaseline) {
            ctx.strokeStyle = '#3b82f6';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 5]);
            // On a grid with no room below it, half the line would fall off the canvas.
            const y = Math.min(baseline * s, h - 1);
            line(0, y, w, y);
            ctx.setLineDash([]);
        }
        if (this.mirrorMode) {
            ctx.strokeStyle = '#10b981';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 5]);
            line(left + n * s / 2, 0, left + n * s / 2, h);
            ctx.setLineDash([]);
        }
        if (this.currentTool === 'spacing') this.renderEdges(left, h);
    }

    renderNeighbors(left, h, w) {
        const { characterMap, settings } = this.app;
        const edges = this.edges();
        if (!edges) return;
        const ctx = this.ctx, s = this.square;
        const widest = settings.mono ? FontGenerator.widest(characterMap) : 0;
        const [before, after] = this.app.previewPanel.neighbors(this.app.currentChar);
        const draw = (char, x) => {
            const c = characterMap.get(char.charCodeAt(0));
            ctx.beginPath();
            FontGenerator.addPath(ctx, FontGenerator.outline(c, settings), left + x * s, 0, s);
            ctx.fill();
        };
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, left, h);
        ctx.rect(left + this.gridSize * s, 0, w, h);
        ctx.clip();
        ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
        if (before) {
            const space = FontGenerator.spacing(characterMap.get(before.charCodeAt(0)), settings, widest);
            draw(before, edges.left - FontGenerator.pairGap(settings, before, this.app.currentChar) - space.advance + space.shift);
        }
        if (after) {
            const space = FontGenerator.spacing(characterMap.get(after.charCodeAt(0)), settings, widest);
            draw(after, edges.right + FontGenerator.pairGap(settings, this.app.currentChar, after) + space.shift);
        }
        ctx.restore();
    }

    renderEdges(left, h) {
        const edges = this.edges();
        if (!edges) return;
        const ctx = this.ctx, s = this.square;
        [edges.left, edges.right].forEach(x => {
            const at = left + x * s;
            ctx.strokeStyle = ctx.fillStyle = '#f59e0b';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(at, 0);
            ctx.lineTo(at, h);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(at, h - 14, 8, 0, Math.PI * 2);
            ctx.fill();
        });
    }
}
