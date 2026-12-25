/**
 * HelpSystem.js
 * What the ? buttons say.
 */

const HELP = {
    intro: ['What is a font?', `
        <p>A font is a drawing for every key. When you type an A, the computer looks up drawing number 65 and puts it on the screen.</p>
        <p>Here you make those drawings. Draw one letter, then type it in Preview Text to see it used.</p>
        <p>Letters in a good font look like a family: the same thickness, the same height, the same kind of corners.</p>`],
    tools: ['The tools', `
        <ul>
            <li><strong>Pencil (P)</strong> turns squares on. Right-click turns them off.</li>
            <li><strong>Eraser (E)</strong> turns squares off.</li>
            <li><strong>Fill (F)</strong> fills a closed shape, or empties a filled one.</li>
            <li><strong>Line (L)</strong> draws a straight line. Press, drag, let go.</li>
            <li><strong>Move (M)</strong> drags the whole letter.</li>
            <li><strong>Spacing (S)</strong> drags the letter's left or right edge, so its neighbors sit closer or further away.</li>
        </ul>
        <p>Mirror Mode draws both halves at once. Try it on A, H, M, O, T and V.</p>
        <p>The left and right arrow keys go to the letter before or after.</p>`],
    style: ['Font style', `
        <p>You draw squares once. The style decides what they turn into, for every letter at the same time.</p>
        <ul>
            <li><strong>Squares</strong> keeps them as they are.</li>
            <li><strong>Rounded</strong> softens each corner.</li>
            <li><strong>Smooth</strong> turns stairs into slopes. It works best on grids of 16 or more.</li>
            <li><strong>Dots</strong> turns each square into a dot, like an electric sign.</li>
        </ul>
        <p>Bold, Slanted and Hollow can be added to any of them. Your squares never change, so you can always go back.</p>`],
    spacing: ['Spacing', `
        <p>Type designers spend as long on the gaps as on the letters.</p>
        <p>Some pairs look too far apart even when the gap is right. A and V lean the same way, so there is a hole between them. Type AV and press minus to pull them together. This is called <strong>kerning</strong>.</p>
        <p>"Same width for every letter" makes a font like a typewriter's. Programmers use these because the letters line up in columns.</p>`],
    settings: ['The grid and the baseline', `
        <p>A small grid makes a blocky font that is quick to draw. A big grid has room for curves and takes longer.</p>
        <p>If you change the grid later, your letters come with you. Going smaller can lose detail, and Undo brings it back.</p>
        <p>The blue dashed line is the <strong>baseline</strong>. Letters stand on it. The tails of g, j, p, q and y hang below it.</p>`],
    export: ['What is a TTF file?', `
        <p>TTF is short for TrueType Font, the kind most computers use. Your squares become outlines: lists of points joined by lines and curves. Outlines can be drawn at any size and stay sharp.</p>
        <p>To use the file, open it and choose Install, then look for its name in the font list of a writing or drawing program. On a school computer you may need to ask first.</p>`]
};

class HelpSystem {
    constructor() {
        document.addEventListener('click', e => {
            const icon = e.target.closest('.help-icon');
            if (!icon || !HELP[icon.dataset.help]) return;
            e.preventDefault();
            const [title, body] = HELP[icon.dataset.help];
            document.getElementById('help-modal-title').textContent = title;
            document.getElementById('help-modal-body').innerHTML = body;
            document.getElementById('modal-help').classList.add('active');
        });
    }
}
