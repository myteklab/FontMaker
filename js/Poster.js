/**
 * Poster.js
 * Words in the student's font as a picture to print or put in a game.
 */

const POSTER_KINDS = {
    poster: { name: 'Poster', width: 1200, height: 1600 },
    tag: { name: 'Name tag', width: 1400, height: 800 },
    title: { name: 'Game title', width: 1600, height: 900 }
};

const POSTER_COLORS = [
    { name: 'Night', back: '#101426', front: '#ffd23f', soft: '#1d2444' },
    { name: 'Paper', back: '#fbf7ee', front: '#1b1b1f', soft: '#eee4cf' },
    { name: 'Ocean', back: '#06485e', front: '#d9fbff', soft: '#0b6580' },
    { name: 'Sunset', back: '#e4572e', front: '#fff3d6', soft: '#f0764f' },
    { name: 'Forest', back: '#16382a', front: '#b8f2a5', soft: '#22523d' },
    { name: 'Candy', back: '#ffd1e3', front: '#a3195b', soft: '#ffb3d1' }
];

class Poster {
    constructor(app) {
        this.app = app;
        this.kind = 'poster';
        this.color = 0;
        this.canvas = document.getElementById('poster-canvas');
        this.text = document.getElementById('input-poster-text');
        this.text.addEventListener('input', () => this.draw());

        document.querySelectorAll('[data-poster]').forEach(b => b.addEventListener('click', () => {
            this.kind = b.dataset.poster;
            this.draw();
        }));
        POSTER_COLORS.forEach((c, i) => {
            const b = document.createElement('button');
            b.className = 'swatch';
            b.title = c.name;
            b.setAttribute('aria-label', c.name + ' colors');
            b.style.background = `linear-gradient(135deg, ${c.back} 50%, ${c.front} 50%)`;
            b.addEventListener('click', () => {
                this.color = i;
                this.draw();
            });
            document.getElementById('poster-colors').append(b);
        });
        document.getElementById('btn-save-poster').addEventListener('click', () => this.save());
    }

    open() {
        if (!this.app.hasLetters()) {
            this.app.uiManager.showToast('Draw at least one letter first', 'error');
            return;
        }
        if (!this.text.value) this.text.value = this.app.settings.word || this.app.previewPanel.text.slice(0, 40);
        document.getElementById('poster-status').textContent = '';
        this.app.uiManager.openModal('modal-poster');
        this.draw();
    }

    /** The largest size at which the words fit the room, wrapped where that helps. */
    static fit(text, characterMap, settings, width, height) {
        let size = height, lines = [];
        for (let tries = 0; tries < 60; tries++) {
            lines = PreviewPanel.wrap(text, characterMap, settings, size, width);
            const widest = Math.max(...lines.map(l => FontGenerator.layout(l, characterMap, settings).width)) * size / settings.gridSize;
            if (widest <= width && lines.length * size * 1.05 <= height) break;
            size *= 0.93;
        }
        return { size, lines };
    }

    draw() {
        const { characterMap, settings } = this.app;
        const kind = POSTER_KINDS[this.kind], color = POSTER_COLORS[this.color];
        const { width, height } = kind, ctx = this.canvas.getContext('2d');
        this.canvas.width = width;
        this.canvas.height = height;
        document.querySelectorAll('[data-poster]').forEach(b => b.classList.toggle('active', b.dataset.poster === this.kind));
        document.querySelectorAll('.swatch').forEach((b, i) => b.classList.toggle('active', i === this.color));

        ctx.fillStyle = color.back;
        ctx.fillRect(0, 0, width, height);

        // One big letter behind the words, or stripes for a tag.
        const text = this.text.value.trim() || 'Aa';
        const first = Array.from(text).find(c => characterMap.get(c.charCodeAt(0)) && characterMap.get(c.charCodeAt(0)).isDesigned());
        ctx.fillStyle = color.soft;
        if (this.kind === 'tag') {
            ctx.fillRect(0, 0, width, height * 0.16);
            ctx.fillRect(0, height * 0.88, width, height * 0.12);
        } else if (first) {
            const big = height * 1.5;
            FontGenerator.drawText(ctx, first, characterMap, settings, width * 0.3, height * 0.95, big);
        }

        const padX = width * 0.08;
        const top = height * (this.kind === 'tag' ? 0.2 : 0.08), room = height * (this.kind === 'tag' ? 0.64 : 0.84);
        const { size, lines } = Poster.fit(text, characterMap, settings, width - padX * 2, room);
        const step = size * 1.05;
        ctx.fillStyle = color.front;
        lines.forEach((line, i) => {
            const w = FontGenerator.layout(line, characterMap, settings).width * size / settings.gridSize;
            const y = top + (room - lines.length * step) / 2 + i * step + size * settings.baseline / settings.gridSize;
            FontGenerator.drawText(ctx, line, characterMap, settings, (width - w) / 2, y, size, color.front);
        });
    }

    async save() {
        const status = document.getElementById('poster-status');
        status.textContent = 'Saving...';
        try {
            const blob = await new Promise(done => this.canvas.toBlob(done, 'image/png'));
            const name = FontMaker.fileName(this.app.settings.fontName + ' ' + POSTER_KINDS[this.kind].name, 'png');
            const where = await this.app.saveFile(blob, name, 'image/png');
            status.textContent = (where === 'files' ? 'Saved to your files: ' : 'Downloaded: ') + name;
        } catch (error) {
            console.error('Poster error:', error);
            status.textContent = 'The picture could not be saved. Try again.';
        }
    }
}
