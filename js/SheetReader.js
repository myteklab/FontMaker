/**
 * SheetReader.js
 * The handwriting sheet and how to read it back from a picture.
 *
 * Four black squares mark the corners; the top left one has a hole, which says which way up
 * the paper is. Positions are inches on an 11 by 8.5 page, but only their proportions matter:
 * a sheet printed smaller, or on A4, reads the same.
 */

const SHEET = {
    letters: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,!?\'-&:',
    width: 11, height: 8.5, columns: 10,
    left: 0.7, top: 1.02, stepX: 0.98, stepY: 1, box: 0.78,
    marker: 0.3, corners: [[0.45, 0.55], [10.55, 0.55], [10.55, 8.05], [0.45, 8.05]],
    grid: 32, baseline: 24, small: 12
};

class SheetReader {
    static boxAt(i) {
        return { x: SHEET.left + (i % SHEET.columns) * SHEET.stepX, y: SHEET.top + Math.floor(i / SHEET.columns) * SHEET.stepY };
    }

    /** The page to print. Everything but the corners is too pale to read as ink. */
    static svg() {
        const esc = c => ({ '&': '&amp;', '<': '&lt;' }[c] || c);
        const parts = SHEET.corners.map(([x, y], i) => {
            const m = SHEET.marker, h = m * 0.4;
            return `<rect x="${x - m / 2}" y="${y - m / 2}" width="${m}" height="${m}" fill="#000"/>`
                + (i ? '' : `<rect x="${x - h / 2}" y="${y - h / 2}" width="${h}" height="${h}" fill="#fff"/>`);
        });
        parts.push('<text x="0.85" y="0.62" font-size="0.2" font-weight="bold" fill="#999">Write one letter in each box with a dark marker. Sit it on the blue line.</text>');
        SHEET.letters.split('').forEach((char, i) => {
            const { x, y } = this.boxAt(i), b = SHEET.box;
            const line = (row, dash) => `<line x1="${x}" x2="${x + b}" y1="${y + b * row / SHEET.grid}" y2="${y + b * row / SHEET.grid}" stroke="#b9dcff" stroke-width="0.012" ${dash}/>`;
            parts.push(`<text x="${x}" y="${y - 0.04}" font-size="0.14" fill="#999">${esc(char)}</text>`,
                `<rect x="${x}" y="${y}" width="${b}" height="${b}" fill="none" stroke="#d5d5d5" stroke-width="0.01"/>`,
                line(SHEET.baseline, ''), line(SHEET.small, 'stroke-dasharray="0.04 0.04"'));
        });
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SHEET.width} ${SHEET.height}" font-family="Arial, sans-serif">${parts.join('')}</svg>`;
    }

    static gray(image) {
        const { data, width, height } = image;
        const out = new Uint8Array(width * height);
        for (let i = 0, p = 0; i < out.length; i++, p += 4) out[i] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
        return out;
    }

    /** Darker than its surroundings, so a shadow across the page does not read as ink. */
    static dark(gray, w, h) {
        const sums = new Float64Array((w + 1) * (h + 1));
        for (let y = 0; y < h; y++) {
            let row = 0;
            for (let x = 0; x < w; x++) {
                row += gray[y * w + x];
                sums[(y + 1) * (w + 1) + x + 1] = sums[y * (w + 1) + x + 1] + row;
            }
        }
        const r = Math.round(w / 20), out = new Uint8Array(w * h);
        for (let y = 0; y < h; y++) {
            const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
            for (let x = 0; x < w; x++) {
                const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
                const sum = sums[y1 * (w + 1) + x1] - sums[y0 * (w + 1) + x1] - sums[y1 * (w + 1) + x0] + sums[y0 * (w + 1) + x0];
                if (gray[y * w + x] * (x1 - x0) * (y1 - y0) < sum * 0.72) out[y * w + x] = 1;
            }
        }
        return out;
    }

    /** Solid squarish spots of about the right size: the corners, and some letters. */
    static spots(dark, w, h) {
        const seen = new Uint8Array(w * h), stack = [], found = [];
        const least = w * 0.008, most = w * 0.07;
        for (let start = 0; start < dark.length; start++) {
            if (!dark[start] || seen[start]) continue;
            let area = 0, sx = 0, sy = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
            seen[start] = 1;
            stack.push(start);
            while (stack.length) {
                const i = stack.pop(), x = i % w, y = (i - x) / w;
                area++; sx += x; sy += y;
                if (x < x0) x0 = x;
                if (x > x1) x1 = x;
                if (y < y0) y0 = y;
                if (y > y1) y1 = y;
                if (x > 0 && dark[i - 1] && !seen[i - 1]) { seen[i - 1] = 1; stack.push(i - 1); }
                if (x < w - 1 && dark[i + 1] && !seen[i + 1]) { seen[i + 1] = 1; stack.push(i + 1); }
                if (y > 0 && dark[i - w] && !seen[i - w]) { seen[i - w] = 1; stack.push(i - w); }
                if (y < h - 1 && dark[i + w] && !seen[i + w]) { seen[i + w] = 1; stack.push(i + w); }
            }
            const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
            if (bw < least || bh < least || bw > most || bh > most || bw / bh > 1.7 || bh / bw > 1.7) continue;
            const fill = area / (bw * bh);
            if (fill < 0.5) continue;
            const cx = sx / area, cy = sy / area;
            const hole = !dark[Math.round(cy) * w + Math.round(cx)];
            found.push({ x: cx, y: cy, size: Math.sqrt(bw * bh), fill, hole });
        }
        return found.sort((a, b) => b.fill - a.fill);
    }

    /** The four corners, clockwise from the one with the hole, or null. */
    static corners(spots, dark, w, h) {
        const holed = spots.filter(s => s.hole).slice(0, 8), solid = spots.filter(s => !s.hole).slice(0, 22);
        const found = [];
        holed.forEach(a => {
            const near = solid.filter(s => s.size / a.size < 1.7 && a.size / s.size < 1.7);
            for (let i = 0; i < near.length; i++) for (let j = 0; j < near.length; j++) for (let k = 0; k < near.length; k++) {
                if (i === j || j === k || i === k) continue;
                const q = [a, near[i], near[j], near[k]];
                let area = 0, bends = true;
                for (let n = 0; n < 4; n++) {
                    const p = q[n], r = q[(n + 1) % 4], t = q[(n + 2) % 4];
                    area += p.x * r.y - r.x * p.y;
                    if ((r.x - p.x) * (t.y - r.y) - (r.y - p.y) * (t.x - r.x) <= 0) bends = false;
                }
                if (!bends) continue;
                const side = (m, n) => Math.hypot(q[m].x - q[n].x, q[m].y - q[n].y);
                const wide = side(0, 1) + side(3, 2), high = side(1, 2) + side(0, 3), ratio = wide / high;
                // Squares and page must agree in size, or three letters can pose as corners.
                const perInch = wide / 2 / 10.1;
                if (ratio < 0.8 || ratio > 2.2 || a.size / perInch < 0.18 || a.size / perInch > 0.5) continue;
                found.push({ q, area });
            }
        });
        let best = null, bestFit = 57;
        found.sort((a, b) => b.area - a.area).slice(0, 3000).forEach(f => {
            const fit = this.pageFit(f.q, dark, w, h);
            if (fit > bestFit) { best = f.q; bestFit = fit; }
        });
        return best;
    }

    /**
     * Something square on the table can stand further out than the real corners. On the page
     * each corner is dark to its edges with white paper all round it. 64 is a perfect fit.
     */
    static pageFit(corners, dark, w, h) {
        const place = this.projection(corners);
        const ink = (x, y) => {
            const p = place(x, y), u = Math.round(p.x), v = Math.round(p.y);
            return u >= 0 && v >= 0 && u < w && v < h ? dark[v * w + u] : -1;
        };
        let good = 0;
        SHEET.corners.forEach(([x, y]) => {
            for (let i = 0; i < 8; i++) {
                const a = i * Math.PI / 4;
                if (ink(x + 0.105 * Math.cos(a), y + 0.105 * Math.sin(a)) === 1) good++;
                if (ink(x + 0.27 * Math.cos(a), y + 0.27 * Math.sin(a)) === 0) good++;
            }
        });
        return good;
    }

    /** From a place on the page to a place in the picture. */
    static projection(corners) {
        const rows = [];
        corners.forEach((c, i) => {
            const [x, y] = SHEET.corners[i];
            rows.push([x, y, 1, 0, 0, 0, -c.x * x, -c.x * y, c.x], [0, 0, 0, x, y, 1, -c.y * x, -c.y * y, c.y]);
        });
        for (let i = 0; i < 8; i++) {
            let p = i;
            for (let r = i + 1; r < 8; r++) if (Math.abs(rows[r][i]) > Math.abs(rows[p][i])) p = r;
            [rows[i], rows[p]] = [rows[p], rows[i]];
            for (let r = 0; r < 8; r++) {
                if (r === i) continue;
                const k = rows[r][i] / rows[i][i];
                for (let c = i; c < 9; c++) rows[r][c] -= k * rows[i][c];
            }
        }
        const m = rows.map((r, i) => r[8] / r[i]);
        return (x, y) => {
            const d = m[6] * x + m[7] * y + 1;
            return { x: (m[0] * x + m[1] * y + m[2]) / d, y: (m[3] * x + m[4] * y + m[5]) / d };
        };
    }

    static find(image) {
        const gray = this.gray(image);
        const w = image.width, h = image.height, dark = this.dark(gray, w, h);
        const corners = this.corners(this.spots(dark, w, h), dark, w, h);
        return corners && { corners, gray };
    }

    /** Every box that has writing in it, as a grid of squares. */
    static letters(image, found) {
        const { gray, corners } = found, w = image.width, h = image.height;
        const place = this.projection(corners), n = SHEET.grid, fine = 3, count = n * fine;
        const letters = {};
        SHEET.letters.split('').forEach((char, i) => {
            const box = this.boxAt(i), values = new Float32Array(count * count);
            for (let y = 0; y < count; y++) {
                for (let x = 0; x < count; x++) {
                    const p = place(box.x + (x + 0.5) / count * SHEET.box, box.y + (y + 0.5) / count * SHEET.box);
                    const u = Math.max(0, Math.min(w - 2, Math.floor(p.x - 0.5))), v = Math.max(0, Math.min(h - 2, Math.floor(p.y - 0.5)));
                    const a = Math.max(0, Math.min(1, p.x - 0.5 - u)), b = Math.max(0, Math.min(1, p.y - 0.5 - v)), q = v * w + u;
                    values[y * count + x] = (gray[q] * (1 - a) + gray[q + 1] * a) * (1 - b) + (gray[q + w] * (1 - a) + gray[q + w + 1] * a) * b;
                }
            }
            // Most of a box is paper, so its brighter part says how bright paper is here.
            const sorted = Float32Array.from(values).sort();
            const paper = sorted[Math.floor(sorted.length * 0.8)], ink = sorted[Math.floor(sorted.length * 0.004)];
            if (ink > paper * 0.6) return;
            const cut = Math.max((paper + ink) / 2, paper * 0.55);
            const grid = Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => {
                // The box's own border sits in the outermost squares.
                if (x < 1 || y < 1 || x > n - 2 || y > n - 2) return false;
                let on = 0;
                for (let v = 0; v < fine; v++) for (let u = 0; u < fine; u++) if (values[(y * fine + v) * count + x * fine + u] < cut) on++;
                return on >= 4;
            }));
            this.dropSpecks(grid);
            if (grid.some(row => row.some(Boolean))) letters[char] = grid;
        });
        return letters;
    }

    /** Lone marks much smaller than the letter are dust. A dot over an i is not. */
    static dropSpecks(grid) {
        const n = grid.length, seen = new Set(), parts = [];
        grid.forEach((row, y) => row.forEach((on, x) => {
            if (!on || seen.has(y * n + x)) return;
            const part = [], stack = [[x, y]];
            seen.add(y * n + x);
            while (stack.length) {
                const [a, b] = stack.pop();
                part.push([a, b]);
                for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) {
                    const p = a + u, q = b + v;
                    if (grid[q] && grid[q][p] && !seen.has(q * n + p)) { seen.add(q * n + p); stack.push([p, q]); }
                }
            }
            parts.push(part);
        }));
        const total = parts.reduce((t, p) => t + p.length, 0);
        parts.forEach(p => { if (p.length < 3 || p.length < total * 0.02) p.forEach(([x, y]) => { grid[y][x] = false; }); });
    }

    /** A font from the letters read. */
    static font(letters) {
        const characterMap = new Map();
        Object.keys(letters).forEach(char => {
            const character = new Character(char, SHEET.grid);
            character.grid = letters[char];
            characterMap.set(character.charCode, character);
        });
        const settings = FontGenerator.settle({
            fontName: 'My Handwriting', gridSize: SHEET.grid, baseline: SHEET.baseline, letterGap: 3, style: { shape: 'smooth' }
        });
        characterMap.settings = settings;
        return { characterMap, settings };
    }
}
