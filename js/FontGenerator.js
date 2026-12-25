/**
 * FontGenerator.js
 * Turns the squares into outlines, and the outlines into a TrueType file.
 *
 * The preview, the editor, the poster and the share page draw with the same outlines the
 * file is written from, so what is on the screen is what exports.
 *
 * Other pages load this file by path and may hold older copies of its neighbors, so it
 * needs nothing but the grids.
 *
 * Outlines are in squares, y down, with ink on the right of the direction of travel. That
 * is clockwise on the screen for an outside edge and is what TrueType asks for.
 */

class FontGenerator {
    static defaults(gridSize) {
        return {
            fontName: 'MyPixelFont',
            gridSize: gridSize,
            baseline: Math.floor(gridSize * 0.75),
            style: { shape: 'squares', bold: false, slant: false, hollow: false },
            letterGap: null,
            mono: false,
            pairs: {}
        };
    }

    /** Fill in whatever an older project or another page left out. */
    static settle(settings) {
        const size = (settings && settings.gridSize) || 16;
        const base = this.defaults(size);
        const out = Object.assign(base, settings);
        out.style = Object.assign(this.defaults(size).style, settings && settings.style);
        out.pairs = out.pairs || {};
        if (!(out.baseline > 0 && out.baseline <= size)) out.baseline = Math.floor(size * 0.75);
        return out;
    }

    static autoGap(gridSize) {
        return Math.max(1, Math.round(gridSize / 8));
    }

    static inkBounds(character) {
        let minX = Infinity, minY = Infinity, maxX = -1, maxY = -1;
        character.grid.forEach((row, y) => row.forEach((on, x) => {
            if (!on) return;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
        }));
        return maxX < 0 ? null : { minX, minY, maxX, maxY };
    }

    // ---- outlines ----

    /**
     * Walk the edge of the ink. Where two squares touch only at a corner there are two ways
     * on: turning left joins them into one shape, turning right keeps them apart.
     */
    static trace(grid, join) {
        const on = (x, y) => !!(grid[y] && grid[y][x]);
        const edges = new Map();
        const add = (x, y, dx, dy) => {
            const key = x + ',' + y;
            if (!edges.has(key)) edges.set(key, []);
            edges.get(key).push({ x, y, dx, dy });
        };
        grid.forEach((row, y) => row.forEach((ink, x) => {
            if (!ink) return;
            if (!on(x, y - 1)) add(x, y, 1, 0);
            if (!on(x + 1, y)) add(x + 1, y, 0, 1);
            if (!on(x, y + 1)) add(x + 1, y + 1, -1, 0);
            if (!on(x - 1, y)) add(x, y + 1, 0, -1);
        }));

        const loops = [];
        edges.forEach(list => {
            while (list.length) {
                const first = list.pop();
                const corners = [];
                let edge = first;
                for (;;) {
                    const x = edge.x + edge.dx, y = edge.y + edge.dy;
                    if (x === first.x && y === first.y && !(edges.get(x + ',' + y).length)) {
                        if (edge.dx !== first.dx || edge.dy !== first.dy) corners.push({ x, y });
                        break;
                    }
                    const out = edges.get(x + ',' + y);
                    let pick = 0;
                    if (out.length > 1) {
                        const turnsLeft = e => edge.dx * e.dy - edge.dy * e.dx < 0;
                        pick = out.findIndex(e => turnsLeft(e) === join);
                    } else if (x === first.x && y === first.y) {
                        // Back at the start of a loop that touches itself here: close only if
                        // the way this loop began is the turn we would have taken.
                        const beganLeft = edge.dx * first.dy - edge.dy * first.dx < 0;
                        if (beganLeft === join) {
                            corners.push({ x, y });
                            break;
                        }
                    }
                    const next = out.splice(pick, 1)[0];
                    if (next.dx !== edge.dx || next.dy !== edge.dy) corners.push({ x, y });
                    edge = next;
                }
                loops.push(corners);
            }
        });
        return loops;
    }

    /**
     * Stairs become slopes. A short step (a turn one way, then the other) is replaced by its
     * midpoint. The end of a stroke turns the same way twice, so it keeps its corners.
     */
    static smoothLoop(corners, longestStep) {
        const n = corners.length;
        const edges = corners.map((a, i) => {
            const b = corners[(i + 1) % n];
            const len = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
            return { a, b, len, dx: (b.x - a.x) / len, dy: (b.y - a.y) / len };
        });
        const turn = i => {
            const p = edges[(i + n - 1) % n], q = edges[i];
            return p.dx * q.dy - p.dy * q.dx;
        };
        const isStep = edges.map((e, i) => e.len <= longestStep && turn(i) * turn((i + 1) % n) < 0);
        const out = [];
        edges.forEach((e, i) => {
            if (isStep[i]) {
                out.push({ x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 });
                return;
            }
            const trim = Math.min(0.5, e.len / 4);
            const before = isStep[(i + n - 1) % n] ? trim : 0;
            out.push({ x: e.a.x + e.dx * before, y: e.a.y + e.dy * before });
            if (isStep[(i + 1) % n]) out.push({ x: e.b.x - e.dx * trim, y: e.b.y - e.dy * trim });
        });
        return out.length > 2 ? out : corners;
    }

    /** Move every edge out by d (in, when d is negative). */
    static offsetLoop(points, d) {
        const n = points.length;
        const normal = (a, b) => {
            const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
            return { x: dy / len, y: -dx / len };
        };
        return points.map((p, i) => {
            const m = normal(points[(i + n - 1) % n], p), q = normal(p, points[(i + 1) % n]);
            const k = d / Math.max(0.4, 1 + m.x * q.x + m.y * q.y);
            return { x: p.x + (m.x + q.x) * k, y: p.y + (m.y + q.y) * k };
        });
    }

    /** Corners to a contour of on and off points. radius 0 leaves them sharp. */
    static roundLoop(points, radius) {
        if (!radius) return points.map(p => ({ x: p.x, y: p.y, on: true }));
        const n = points.length, out = [];
        const toward = (p, q) => {
            const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
            const k = Math.min(radius, len / 2) / len;
            return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, on: true };
        };
        points.forEach((p, i) => {
            out.push(toward(p, points[(i + n - 1) % n]), { x: p.x, y: p.y, on: false }, toward(p, points[(i + 1) % n]));
        });
        return out;
    }

    static circle(cx, cy, r) {
        const out = [], k = r / Math.cos(Math.PI / 8);
        for (let i = 0; i < 8; i++) {
            const a = i * Math.PI / 4, b = a + Math.PI / 8;
            out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), on: true });
            out.push({ x: cx + k * Math.cos(b), y: cy + k * Math.sin(b), on: false });
        }
        return out;
    }

    /** The finished shape of one letter, in grid squares. */
    static outline(character, settings) {
        const { style, baseline } = settings;
        const grid = character.grid;
        const grow = style.bold ? 0.25 : 0;
        const line = 0.32;
        let contours = [];

        if (style.shape === 'dots') {
            grid.forEach((row, y) => row.forEach((on, x) => {
                if (!on) return;
                const r = 0.44 + grow / 2;
                contours.push(this.circle(x + 0.5, y + 0.5, r));
                if (style.hollow) contours.push(this.circle(x + 0.5, y + 0.5, r - line * 0.8).reverse());
            }));
        } else {
            const smooth = style.shape === 'smooth';
            const radius = smooth ? 1 : style.shape === 'rounded' ? 0.5 : 0;
            this.trace(grid, style.shape !== 'squares').forEach(corners => {
                let loop = smooth ? this.smoothLoop(corners, grid.length >= 12 ? 2 : 1) : corners;
                if (grow) loop = this.offsetLoop(loop, grow);
                contours.push(this.roundLoop(loop, radius));
                if (style.hollow) contours.push(this.roundLoop(this.offsetLoop(loop, -line), radius * 0.6).reverse());
            });
        }

        if (style.slant) {
            contours = contours.map(c => c.map(p => ({ x: p.x + (baseline - p.y) * 0.2, y: p.y, on: p.on })));
        }
        return contours;
    }

    // ---- spacing ----

    /** Where a letter starts and how far it moves the pen, in squares. */
    static spacing(character, settings, widest) {
        const ink = this.inkBounds(character);
        if (!ink) return null;
        const gap = settings.letterGap === null || settings.letterGap === undefined
            ? this.autoGap(settings.gridSize) : settings.letterGap;
        const width = ink.maxX - ink.minX + 1;
        const bold = settings.style.bold ? 0.5 : 0;
        if (settings.mono && widest) {
            return { shift: (widest - width + gap + bold) / 2 - ink.minX, advance: widest + gap + bold, width };
        }
        const left = (gap + bold) / 2 + (character.leftBearing || 0);
        const right = (gap + bold) / 2 + (character.rightBearing || 0);
        // Never backward, or a letter pulled in too far lands on the one before it.
        return { shift: left - ink.minX, advance: Math.max(0.5, left + width + right), width };
    }

    static widest(characterMap) {
        let w = 0;
        characterMap.forEach(c => {
            const ink = this.inkBounds(c);
            if (ink) w = Math.max(w, ink.maxX - ink.minX + 1);
        });
        return w;
    }

    static spaceWidth(settings, widest) {
        if (settings.mono && widest) return widest + (settings.letterGap === null ? this.autoGap(settings.gridSize) : settings.letterGap) + (settings.style.bold ? 0.5 : 0);
        return Math.max(2, Math.round(settings.gridSize * 0.35));
    }

    static pairGap(settings, a, b) {
        return settings.mono ? 0 : (settings.pairs[a + b] || 0);
    }

    // ---- drawing on a canvas ----

    static addPath(ctx, contours, x, y, scale) {
        contours.forEach(c => {
            if (!c.length) return;
            ctx.moveTo(x + c[0].x * scale, y + c[0].y * scale);
            // A reversed contour can start on its off point's far side, so go by the flags.
            const start = c.findIndex(p => p.on);
            if (start > 0) ctx.moveTo(x + c[start].x * scale, y + c[start].y * scale);
            for (let i = 1; i <= c.length; i++) {
                const p = c[(start + i) % c.length];
                if (p.on) ctx.lineTo(x + p.x * scale, y + p.y * scale);
                else {
                    const q = c[(start + ++i) % c.length];
                    ctx.quadraticCurveTo(x + p.x * scale, y + p.y * scale, x + q.x * scale, y + q.y * scale);
                }
            }
            ctx.closePath();
        });
    }

    /**
     * Lay out one line. Returns its width and each letter's place, in squares. A letter that
     * is not drawn has no glyph and takes a middling width.
     */
    static layout(text, characterMap, settings) {
        const widest = settings.mono ? this.widest(characterMap) : 0;
        const placed = [];
        let x = 0, before = '';
        for (const char of text) {
            if (before) x += this.pairGap(settings, before, char);
            if (char === ' ') {
                x += this.spaceWidth(settings, widest);
            } else {
                const character = characterMap.get(char.charCodeAt(0));
                const space = character && this.spacing(character, settings, widest);
                placed.push({ char, x, character: space ? character : null, shift: space ? space.shift : 0 });
                x += space ? space.advance : settings.gridSize * 0.6;
            }
            before = char;
        }
        return { width: x, placed };
    }

    /** Draw a line of text with its baseline at y. size is the height of the whole grid. */
    static drawText(ctx, text, characterMap, settings, x, y, size, missingColor) {
        const scale = size / settings.gridSize;
        const line = this.layout(text, characterMap, settings);
        ctx.beginPath();
        line.placed.forEach(p => {
            if (p.character) {
                this.addPath(ctx, this.outline(p.character, settings),
                    x + (p.x + p.shift) * scale, y - settings.baseline * scale, scale);
            }
        });
        ctx.fill();
        if (missingColor) {
            ctx.save();
            ctx.fillStyle = missingColor;
            ctx.font = size * 0.7 + 'px sans-serif';
            ctx.textBaseline = 'alphabetic';
            line.placed.forEach(p => { if (!p.character) ctx.fillText(p.char, x + p.x * scale, y); });
            ctx.restore();
        }
        return line.width * scale;
    }

    // ---- the font file ----

    /**
     * Build a font. Pages outside this app pass only a name and a grid size; the style and
     * spacing ride on the map, where FontProject put them.
     */
    static generateFont(characterMap, options = {}) {
        const settings = this.settle(Object.assign({}, characterMap.settings, options));
        const unit = Math.max(20, Math.round(1920 / settings.gridSize));
        const widest = this.widest(characterMap);
        const px = n => Math.round(n * unit);

        const spaceAdvance = px(this.spaceWidth(settings, widest));
        const glyphs = [{ code: null, advance: px(settings.gridSize * 0.6), contours: this.missingBox(settings, px) },
            { code: 32, advance: spaceAdvance, contours: [] }];

        Array.from(characterMap.keys()).sort((a, b) => a - b).forEach(code => {
            const character = characterMap.get(code);
            const space = this.spacing(character, settings, widest);
            if (code === 32 || code === 160 || code > 0xFFFE || !space) return;
            const contours = this.outline(character, settings).map(c => {
                const start = c.findIndex(p => p.on);
                const points = c.map((_, i) => c[(start + i) % c.length])
                    .map(p => ({ x: px(p.x + space.shift), y: px(settings.baseline - p.y), on: p.on }));
                return points.filter((p, i) => {
                    const q = points[(i + 1) % points.length];
                    return !(p.on && q.on && p.x === q.x && p.y === q.y);
                });
            }).filter(c => c.length > 2);
            glyphs.push({ code, advance: px(space.advance), contours });
        });

        const pairs = [];
        const indexOf = new Map(glyphs.map((g, i) => [g.code, i]));
        Object.keys(settings.mono ? {} : settings.pairs).forEach(pair => {
            const left = indexOf.get(pair.charCodeAt(0)), right = indexOf.get(pair.charCodeAt(1));
            const value = px(settings.pairs[pair]);
            if (left && right && value) pairs.push({ left, right, value });
        });

        return {
            glyphs,
            toArrayBuffer: () => TrueTypeWriter.write({
                name: String(settings.fontName || 'MyPixelFont'),
                unitsPerEm: unit * settings.gridSize,
                ascender: px(settings.baseline),
                descender: -px(settings.gridSize - settings.baseline),
                mono: settings.mono,
                glyphs, pairs
            })
        };
    }

    static missingBox(settings, px) {
        const w = px(settings.gridSize * 0.5), h = px(settings.baseline * 0.8), t = px(settings.gridSize * 0.04), x = t;
        const box = (a, b, c, d) => [{ x: a, y: b, on: true }, { x: a, y: d, on: true }, { x: c, y: d, on: true }, { x: c, y: b, on: true }];
        return [box(x, 0, w, h), box(x + t, t, w - t, h - t).reverse()];
    }

    static getCharacterCoverage(characterMap, only) {
        const codes = only && only.length
            ? Array.from(new Set(only)).map(c => c.charCodeAt(0))
            : Array.from({ length: 94 }, (_, i) => 33 + i);
        const missing = codes.filter(code => {
            const character = characterMap && characterMap.get(code);
            return !(character && this.inkBounds(character));
        }).map(code => String.fromCharCode(code));
        const designed = codes.length - missing.length;
        return { total: codes.length, designed, missing, percentage: Math.round(designed / codes.length * 100) };
    }
}

/** The tables of a TrueType file. Outlines in, bytes out. */
class TrueTypeWriter {
    static write(font) {
        const glyphs = font.glyphs;
        const boxes = glyphs.map(g => this.box(g.contours));
        const drawn = boxes.filter(Boolean);
        const all = drawn.length ? {
            xMin: Math.min(...drawn.map(b => b.xMin)), yMin: Math.min(...drawn.map(b => b.yMin)),
            xMax: Math.max(...drawn.map(b => b.xMax)), yMax: Math.max(...drawn.map(b => b.yMax))
        } : { xMin: 0, yMin: 0, xMax: 0, yMax: 0 };

        const glyf = [], loca = [0];
        glyphs.forEach((g, i) => {
            if (boxes[i]) this.glyph(glyf, g.contours, boxes[i]);
            loca.push(glyf.length);
        });

        const tables = {
            'OS/2': this.os2(font, all),
            'cmap': this.cmap(glyphs),
            'glyf': glyf.length ? glyf : [0, 0, 0, 0],
            'head': this.head(font, all),
            'hhea': this.hhea(font, boxes, all),
            'hmtx': this.bytes(b => glyphs.forEach((g, i) => { b.u16(g.advance); b.i16(boxes[i] ? boxes[i].xMin : 0); })),
            'loca': this.bytes(b => loca.forEach(n => b.u32(n))),
            'maxp': this.bytes(b => {
                b.u32(0x00010000);
                b.u16(glyphs.length);
                b.u16(Math.max(...glyphs.map(g => g.contours.reduce((n, c) => n + c.length, 0))));
                b.u16(Math.max(...glyphs.map(g => g.contours.length)));
                [0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0].forEach(n => b.u16(n));
            }),
            'name': this.names(font.name),
            'post': this.bytes(b => { b.u32(0x00030000); b.u32(0); b.i16(-Math.round(font.unitsPerEm * 0.1)); b.i16(Math.round(font.unitsPerEm * 0.05)); b.u32(font.mono ? 1 : 0); [0, 0, 0, 0].forEach(n => b.u32(n)); })
        };
        if (font.pairs.length) tables.kern = this.kern(font.pairs);
        return this.assemble(tables);
    }

    static bytes(fill) {
        const out = [];
        fill({
            u8: n => out.push(n & 255),
            u16: n => out.push(n >> 8 & 255, n & 255),
            i16: n => out.push(n >> 8 & 255, n & 255),
            u32: n => out.push(n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255),
            text: s => { for (const c of s) out.push(c.charCodeAt(0) & 255); },
            raw: list => { for (const n of list) out.push(n); }
        });
        return out;
    }

    static box(contours) {
        if (!contours.length) return null;
        let xMin = Infinity, yMin = Infinity, xMax = -Infinity, yMax = -Infinity;
        contours.forEach(c => c.forEach(p => {
            xMin = Math.min(xMin, p.x); xMax = Math.max(xMax, p.x);
            yMin = Math.min(yMin, p.y); yMax = Math.max(yMax, p.y);
        }));
        return { xMin, yMin, xMax, yMax };
    }

    static glyph(out, contours, box) {
        const bytes = this.bytes(b => {
            b.i16(contours.length);
            b.i16(box.xMin); b.i16(box.yMin); b.i16(box.xMax); b.i16(box.yMax);
            let end = -1;
            contours.forEach(c => b.u16(end += c.length));
            b.u16(0);
            const points = [].concat(...contours);
            points.forEach(p => b.u8(p.on ? 1 : 0));
            let last = 0;
            points.forEach(p => { b.i16(p.x - last); last = p.x; });
            last = 0;
            points.forEach(p => { b.i16(p.y - last); last = p.y; });
        });
        while (bytes.length % 4) bytes.push(0);
        for (const n of bytes) out.push(n);
    }

    static cmap(glyphs) {
        const runs = [];
        const map = glyphs.map((g, i) => ({ code: g.code, id: i })).filter(g => g.code !== null);
        // The no-break space, so a pasted sentence does not show boxes.
        map.push({ code: 160, id: 1 });
        map.sort((a, b) => a.code - b.code).forEach(m => {
            const run = runs[runs.length - 1];
            if (run && m.code === run.end + 1 && m.id - m.code === run.delta) run.end = m.code;
            else runs.push({ start: m.code, end: m.code, delta: m.id - m.code });
        });
        runs.push({ start: 0xFFFF, end: 0xFFFF, delta: 1 });
        const n = runs.length, power = Math.floor(Math.log2(n));
        return this.bytes(b => {
            b.u16(0); b.u16(2);
            b.u16(0); b.u16(3); b.u32(20);
            b.u16(3); b.u16(1); b.u32(20);
            b.u16(4); b.u16(16 + n * 8); b.u16(0);
            b.u16(n * 2); b.u16(2 << power); b.u16(power); b.u16(n * 2 - (2 << power));
            runs.forEach(r => b.u16(r.end));
            b.u16(0);
            runs.forEach(r => b.u16(r.start));
            runs.forEach(r => b.i16(r.delta));
            runs.forEach(() => b.u16(0));
        });
    }

    static head(font, all) {
        const now = Math.floor(Date.now() / 1000) + 2082844800;
        return this.bytes(b => {
            b.u32(0x00010000); b.u32(0x00010000); b.u32(0); b.u32(0x5F0F3CF5);
            b.u16(0x000B); b.u16(font.unitsPerEm);
            b.u32(Math.floor(now / 4294967296)); b.u32(now % 4294967296);
            b.u32(Math.floor(now / 4294967296)); b.u32(now % 4294967296);
            b.i16(all.xMin); b.i16(all.yMin); b.i16(all.xMax); b.i16(all.yMax);
            b.u16(0); b.u16(8); b.i16(2); b.i16(1); b.i16(0);
        });
    }

    static hhea(font, boxes, all) {
        const right = font.glyphs.map((g, i) => boxes[i] ? g.advance - boxes[i].xMax : 0);
        return this.bytes(b => {
            b.u32(0x00010000);
            b.i16(font.ascender); b.i16(font.descender); b.i16(0);
            b.u16(Math.max(...font.glyphs.map(g => g.advance)));
            b.i16(all.xMin); b.i16(Math.min(...right)); b.i16(all.xMax);
            b.i16(1); b.i16(0); b.i16(0);
            [0, 0, 0, 0, 0].forEach(n => b.i16(n));
            b.u16(font.glyphs.length);
        });
    }

    static os2(font, all) {
        const codes = font.glyphs.map(g => g.code).filter(c => c !== null);
        const em = font.unitsPerEm;
        const heightOf = char => {
            const g = font.glyphs.find(x => x.code === char.charCodeAt(0));
            const box = g && this.box(g.contours);
            return box ? Math.max(0, box.yMax) : 0;
        };
        return this.bytes(b => {
            b.u16(4);
            b.i16(Math.round(font.glyphs.reduce((n, g) => n + g.advance, 0) / font.glyphs.length));
            b.u16(400); b.u16(5); b.u16(0);
            [0.65, 0.6, 0, 0.075, 0.65, 0.6, 0, 0.35, 0.05, 0.25].forEach(k => b.i16(Math.round(em * k)));
            b.i16(0);
            [0, 0, 0, font.mono ? 9 : 0, 0, 0, 0, 0, 0, 0].forEach(n => b.u8(n));
            b.u32(1); b.u32(0); b.u32(0); b.u32(0);
            b.text('MYTK');
            b.u16(0x0040);
            b.u16(Math.min(...codes)); b.u16(Math.max(160, ...codes));
            b.i16(font.ascender); b.i16(font.descender); b.i16(0);
            // Windows clips at these two, so they cover the ink even when it leaves the grid.
            b.u16(Math.max(font.ascender, all.yMax)); b.u16(Math.max(-font.descender, -all.yMin));
            b.u32(1); b.u32(0);
            b.i16(heightOf('x')); b.i16(heightOf('H'));
            b.u16(0); b.u16(32); b.u16(1);
        });
    }

    static names(name) {
        const plain = name.replace(/[^\x20-\x7e]/g, '').trim() || 'MyPixelFont';
        const post = plain.replace(/[^A-Za-z0-9-]/g, '').slice(0, 55) || 'MyPixelFont';
        const full = name.trim() || plain;
        const records = [];
        [[1, full, plain], [2, 'Regular'], [3, plain + ' 1.0 ' + Date.now().toString(36)], [4, full, plain], [5, 'Version 1.0'], [6, post + '-Regular']].forEach(([id, wide, narrow]) => {
            records.push({ platform: 1, encoding: 0, language: 0, id, data: this.bytes(b => b.text(narrow || wide)) });
            records.push({ platform: 3, encoding: 1, language: 0x409, id, data: this.bytes(b => { for (let i = 0; i < wide.length; i++) b.u16(wide.charCodeAt(i)); }) });
        });
        records.sort((a, b) => a.platform - b.platform || a.id - b.id);
        return this.bytes(b => {
            b.u16(0); b.u16(records.length); b.u16(6 + records.length * 12);
            let at = 0;
            records.forEach(r => {
                b.u16(r.platform); b.u16(r.encoding); b.u16(r.language); b.u16(r.id); b.u16(r.data.length); b.u16(at);
                at += r.data.length;
            });
            records.forEach(r => b.raw(r.data));
        });
    }

    static kern(pairs) {
        const n = pairs.length, power = Math.floor(Math.log2(n));
        pairs.sort((a, b) => a.left - b.left || a.right - b.right);
        return this.bytes(b => {
            b.u16(0); b.u16(1);
            b.u16(0); b.u16(14 + n * 6); b.u16(1);
            b.u16(n); b.u16(6 << power); b.u16(power); b.u16(n * 6 - (6 << power));
            pairs.forEach(p => { b.u16(p.left); b.u16(p.right); b.i16(p.value); });
        });
    }

    static assemble(tables) {
        const tags = Object.keys(tables).sort();
        const power = Math.floor(Math.log2(tags.length));
        const sum = list => {
            let total = 0;
            for (let i = 0; i < list.length; i += 4) {
                total = (total + ((list[i] << 24 | (list[i + 1] || 0) << 16 | (list[i + 2] || 0) << 8 | (list[i + 3] || 0)) >>> 0)) >>> 0;
            }
            return total;
        };
        let at = 12 + tags.length * 16, headAt = 0;
        const body = [];
        const directory = this.bytes(b => {
            b.u32(0x00010000);
            b.u16(tags.length); b.u16(16 << power); b.u16(power); b.u16(tags.length * 16 - (16 << power));
            tags.forEach(tag => {
                const data = tables[tag];
                if (tag === 'head') headAt = at;
                b.text(tag); b.u32(sum(data)); b.u32(at); b.u32(data.length);
                for (const n of data) body.push(n);
                at += data.length;
                while (at % 4) { body.push(0); at++; }
            });
        });
        const file = directory.concat(body);
        const adjust = (0xB1B0AFBA - sum(file)) >>> 0;
        [24, 16, 8, 0].forEach((shift, i) => { file[headAt + 8 + i] = adjust >>> shift & 255; });
        return new Uint8Array(file).buffer;
    }
}
