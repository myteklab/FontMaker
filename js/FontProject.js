/**
 * FontProject.js
 * The saved project: which squares are on, and how the font is shaped and spaced.
 */

class FontProject {
    serializeProject(characterMap, settings) {
        const characters = {};
        characterMap.forEach((character, charCode) => {
            if (character.isDesigned()) characters[charCode] = character.toJSON();
        });

        return {
            version: '1.1',
            fontName: settings.fontName,
            gridSize: settings.gridSize,
            // Nothing reads this any more. Kept so a 1.0 reader still finds it.
            charHeight: settings.gridSize,
            baseline: settings.baseline,
            style: Object.assign({}, settings.style),
            letterGap: settings.letterGap,
            mono: settings.mono,
            pairs: Object.assign({}, settings.pairs),
            word: settings.word || '',
            characters: characters,
            created: new Date().toISOString(),
            characterCount: Object.keys(characters).length
        };
    }

    /** Old projects never saved a baseline. It is the line most of their capitals stand on. */
    guessBaseline(characterMap, gridSize) {
        const ends = {};
        let capitals = 0;
        characterMap.forEach((character, code) => {
            if (code < 65 || code > 90 || !character.isDesigned()) return;
            const last = character.grid.reduce((at, row, y) => row.some(Boolean) ? y + 1 : at, 0);
            ends[last] = (ends[last] || 0) + 1;
            capitals++;
        });
        const line = Object.keys(ends).find(row => ends[row] > capitals / 2);
        return capitals > 1 && line ? Number(line) : Math.floor(gridSize * 0.75);
    }

    /** Projects saved before 1.1 have none of the style or spacing fields. */
    deserializeProject(projectData) {
        const characterMap = new Map();
        Object.keys(projectData.characters || {}).forEach(charCode => {
            characterMap.set(parseInt(charCode, 10), Character.fromJSON(projectData.characters[charCode]));
        });

        const gridSize = projectData.gridSize || 16;
        const gap = projectData.letterGap;
        const settings = {
            fontName: projectData.fontName || 'Untitled Font',
            gridSize: gridSize,
            charHeight: gridSize,
            baseline: projectData.baseline || this.guessBaseline(characterMap, gridSize),
            style: Object.assign({ shape: 'squares', bold: false, slant: false, hollow: false }, projectData.style),
            letterGap: typeof gap === 'number' ? gap : null,
            mono: !!projectData.mono,
            pairs: Object.assign({}, projectData.pairs),
            word: projectData.word || ''
        };
        // The portfolio and Language Maker hand only the map to FontGenerator.
        characterMap.settings = settings;
        return { characterMap, settings };
    }
}
