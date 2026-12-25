/**
 * LetterHelper.js
 * Which letters can be started from which, and how. It gives a first draft: the student
 * finishes the h that an n with a tall stem begins.
 */

const LETTER_RECIPES = {
    a: ['o'], b: ['d flip', 'o up-left', 'n up-left'], c: ['o', 'e'], d: ['b flip', 'o up-right', 'q up-right'],
    e: ['c', 'o'], f: ['t'], g: ['q', 'o down-right'], h: ['n up-left', 'b'], i: ['l'], j: ['i'], k: ['h'],
    l: ['i', 'I'], m: ['n'], n: ['u turn', 'h', 'r'], o: ['c', 'e'], p: ['q flip', 'b band', 'o down-left'],
    q: ['p flip', 'd band', 'o down-right'], r: ['n'], s: ['S'], t: ['f', 'l'], u: ['n turn', 'v'],
    v: ['u', 'V'], w: ['v', 'm turn'], x: ['X', 'v'], y: ['v', 'u'], z: ['Z'],
    A: ['V upside', 'H'], B: ['P', 'E', '8'], C: ['O', 'G'], D: ['O', 'B'], E: ['F', 'L'], F: ['E', 'P'],
    G: ['C', 'O'], H: ['N', 'I'], I: ['T', 'l'], J: ['U', 'I'], K: ['H', 'R'], L: ['E', 'I'], M: ['W upside', 'N'],
    N: ['M', 'H'], O: ['Q', 'C', '0'], P: ['R', 'F', 'B'], Q: ['O'], R: ['P', 'K'], S: ['5', '2 flip'], T: ['I'],
    U: ['O', 'V'], V: ['A upside', 'U'], W: ['M upside', 'V'], X: ['K', 'Y'], Y: ['V', 'X'], Z: ['2', 'N'],
    0: ['O'], 1: ['I', 'l'], 2: ['Z', 'S flip'], 3: ['8', 'B'], 4: ['H'], 5: ['S', '6'], 6: ['9 turn', 'G', '8'],
    7: ['T', 'Z'], 8: ['B', '3', '0'], 9: ['6 turn', '8'],
    '(': [') flip'], ')': ['( flip'], '[': ['] flip'], ']': ['[ flip'], '{': ['} flip', '('], '}': ['{ flip', ')'],
    '<': ['> flip'], '>': ['< flip'], '/': ['\\ flip'], '\\': ['/ flip'], ',': ['.'], '.': [','], ':': ['.'], ';': [':', ','],
    '!': ['l', '|'], '|': ['l', '!'], '?': ['2'], "'": [','], '"': ["'"], '`': ["'"], '-': ['_'], '_': ['-'],
    '=': ['-'], '+': ['t'], '#': ['='], '$': ['S'], '%': ['/'], '&': ['8'], '@': ['a'], '*': ['x'], '^': ['v'], '~': ['-']
};

const RECIPE_WORDS = {
    flip: 'flipped', upside: 'upside down', turn: 'turned round', band: 'moved down', 'up-left': 'with a tall stem',
    'up-right': 'with a tall stem', 'down-left': 'with a tail', 'down-right': 'with a tail'
};

class LetterHelper {
    /** Up to three ways to start char from letters already drawn. */
    static ideas(char, characterMap) {
        return (LETTER_RECIPES[char] || []).map(r => {
            const [from, how] = r.split(' ');
            return { from, how: how || '', words: RECIPE_WORDS[how] || '' };
        }).filter(r => {
            const c = characterMap.get(r.from.charCodeAt(0));
            return c && c.isDesigned();
        }).slice(0, 3);
    }

    /** Where small letters start, how high tall ones go, how low tails go: measured if drawn. */
    static heights(characterMap, settings) {
        const edge = (letters, side) => {
            for (const l of letters) {
                const c = characterMap.get(l.charCodeAt(0));
                const ink = c && FontGenerator.inkBounds(c);
                if (ink) return ink[side];
            }
            return null;
        };
        const { gridSize, baseline } = settings;
        const pick = (value, fallback) => value === null ? fallback : value;
        const small = pick(edge('xnuoeacmrsvwz', 'minY'), Math.round(baseline * 0.42));
        const tall = pick(edge('lhbdkfHE', 'minY'), Math.max(0, small - Math.round(gridSize * 0.25)));
        const tail = pick(edge('gpqyj', 'maxY'), Math.min(gridSize - 1, baseline + Math.max(1, Math.round(gridSize * 0.18)) - 1));
        return { small, tall, tail };
    }

    static draft(idea, characterMap, settings) {
        const source = characterMap.get(idea.from.charCodeAt(0));
        const grid = source.grid;
        const size = settings.gridSize;
        const ink = FontGenerator.inkBounds(source);
        const out = Array.from({ length: size }, () => Array(size).fill(false));
        const { small, tall, tail } = this.heights(characterMap, settings);
        const across = idea.how === 'flip' || idea.how === 'turn';
        const over = idea.how === 'upside' || idea.how === 'turn';

        // Flipped inside its own ink, so the letter stays where it stood. A "band" flip is b to
        // p: over the middle of the small letters, which sends the tall stem below the line.
        grid.forEach((row, y) => row.forEach((on, x) => {
            if (!on) return;
            const nx = across ? ink.minX + ink.maxX - x : x;
            const ny = over ? ink.minY + ink.maxY - y : idea.how === 'band' ? small + settings.baseline - 1 - y : y;
            if (out[ny] && nx >= 0 && nx < size) out[ny][nx] = true;
        }));

        const stem = /^(up|down)-(left|right)$/.exec(idea.how);
        if (stem) {
            const right = stem[2] === 'right';
            const row = grid[Math.round((ink.minY + ink.maxY) / 2)];
            let wide = 0;
            while (wide < size && row[right ? ink.maxX - wide : ink.minX + wide]) wide++;
            wide = Math.max(1, Math.min(wide, Math.ceil((ink.maxX - ink.minX + 1) / 2)));
            const top = stem[1] === 'up' ? Math.min(tall, ink.minY) : ink.minY;
            const bottom = stem[1] === 'down' ? Math.max(tail, ink.maxY) : ink.maxY;
            for (let y = top; y <= bottom; y++) {
                for (let i = 0; i < wide; i++) out[y][right ? ink.maxX - i : ink.minX + i] = true;
            }
        }
        return out;
    }
}
