/**
 * PreviewPanel.js
 * The student's own words in the font, drawn from the outlines the file is made of.
 */

class PreviewPanel {
    constructor(canvas, app) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.app = app;
        this.fontSize = 32;
        this.text = document.getElementById('input-preview-text').value;
        window.addEventListener('resize', () => this.render());
    }

    setText(text) {
        this.text = text;
        document.getElementById('input-preview-text').value = text;
        this.render();
    }

    setFontSize(size) {
        this.fontSize = size;
        this.render();
    }

    /** Break text into lines no wider than width. A word too long for a line gets its own. */
    static wrap(text, characterMap, settings, size, width) {
        const measure = t => FontGenerator.layout(t, characterMap, settings).width * size / settings.gridSize;
        const lines = [];
        text.split('\n').forEach(part => {
            let line = '';
            part.split(' ').forEach(word => {
                const longer = line ? line + ' ' + word : word;
                if (line && measure(longer) > width) {
                    lines.push(line);
                    line = word;
                } else {
                    line = longer;
                }
            });
            lines.push(line);
        });
        return lines;
    }

    render() {
        const { characterMap, settings } = this.app;
        const ctx = this.ctx, size = this.fontSize, pad = 6;
        const width = Math.max(80, this.canvas.parentElement.clientWidth - 24);
        const lines = PreviewPanel.wrap(this.text, characterMap, settings, size, width - pad * 2);
        const step = size * 1.2;
        const height = Math.max(70, Math.ceil(lines.length * step + pad * 2));
        const dpr = window.devicePixelRatio || 1;

        this.canvas.width = Math.round(width * dpr);
        this.canvas.height = Math.round(height * dpr);
        this.canvas.style.width = width + 'px';
        this.canvas.style.height = height + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#0c0c12';
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = '#e8eaf0';
        lines.forEach((line, i) => {
            const y = pad + i * step + size * settings.baseline / settings.gridSize;
            FontGenerator.drawText(ctx, line, characterMap, settings, pad, y, size, '#4b5563');
        });
    }

    /** The drawn letters on each side of char in the preview text, or a plain pair if it is not there. */
    neighbors(char) {
        const drawn = c => {
            const character = c && this.app.characterMap.get(c.charCodeAt(0));
            return character && character.isDesigned() ? c : '';
        };
        for (let i = this.text.indexOf(char); i >= 0; i = this.text.indexOf(char, i + 1)) {
            const pair = [drawn(this.text[i - 1]), drawn(this.text[i + 1])];
            if (pair[0] || pair[1]) return pair;
        }
        const plain = (/[a-z]/.test(char) ? 'no' : 'HO').split('').find(c => c !== char && drawn(c)) || '';
        return [plain, plain];
    }
}
