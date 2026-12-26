/**
 * Handwriting.js
 * Print a sheet, write on it, show it to the camera, look over the letters, use them.
 * Pictures are read here and dropped. None is kept or sent.
 */

const CAMERA_TROUBLE = {
    NotAllowedError: 'The camera is blocked. Allow it from the icon by the web address, or ask your teacher.',
    NotFoundError: 'No camera was found on this computer.',
    NotReadableError: 'Another program is using the camera. Close it and try again.'
};

class Handwriting {
    constructor(app) {
        this.app = app;
        this.modal = document.getElementById('modal-handwriting');
        this.video = document.getElementById('sheet-video');
        this.status = document.getElementById('sheet-status');
        this.stream = null;
        this.opening = false;
        this.last = null;
        this.letters = null;

        const on = (id, run) => document.getElementById(id).addEventListener('click', run);
        on('btn-print-sheet', () => this.print());
        on('btn-open-camera', () => this.stream ? this.stop('') : this.start());
        on('btn-pick-photo', () => this.pick());
        on('btn-use-letters', () => this.use());
        on('btn-scan-again', () => this.show(null));
        this.modal.addEventListener('closed', () => this.stop(''));
    }

    open() {
        document.getElementById('btn-pick-photo').hidden = !(window.fontMakerHost && window.fontMakerHost.pickPicture);
        this.show(null);
        this.say('');
        this.app.uiManager.openModal('modal-handwriting');
    }

    say(text) {
        this.status.textContent = text;
    }

    print() {
        document.getElementById('print-sheet').innerHTML = SheetReader.svg();
        window.print();
    }

    // ---- camera ----

    async start() {
        // A second press while the browser is asking would ask again.
        if (this.opening) return;
        const rules = document.permissionsPolicy || document.featurePolicy;
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return this.say('This browser cannot open a camera here.');
        if (window.self !== window.top && rules && rules.allowsFeature && !rules.allowsFeature('camera')) {
            return this.say('The page around this app does not let it use the camera. Open the app in its own tab.');
        }
        this.say('Opening the camera...');
        this.opening = true;
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 1920 }, height: { ideal: 1080 } } });
            // Closed while the browser was still asking.
            if (!this.modal.classList.contains('active')) return stream.getTracks().forEach(t => t.stop());
            this.stream = stream;
            stream.getVideoTracks()[0].addEventListener('ended', () => this.stop('The camera stopped.'));
            this.video.srcObject = stream;
            await this.video.play();
        } catch (error) {
            return this.stop(CAMERA_TROUBLE[error.name] || 'The camera did not open.');
        } finally {
            this.opening = false;
        }
        this.modal.classList.add('filming');
        document.getElementById('btn-open-camera').textContent = 'Close the camera';
        this.say('Hold the sheet flat so all four black squares show.');
        this.last = null;
        this.look();
    }

    stop(why) {
        if (this.stream) this.stream.getTracks().forEach(t => t.stop());
        this.stream = null;
        this.video.srcObject = null;
        this.modal.classList.remove('filming');
        document.getElementById('btn-open-camera').textContent = 'Open the camera';
        this.say(why);
    }

    /** Read once the corners have held still for two looks. A moving sheet reads as a blur. */
    look() {
        if (!this.stream) return;
        if (this.video.videoWidth) {
            const image = Handwriting.picture(this.video, this.video.videoWidth, this.video.videoHeight);
            const found = SheetReader.find(image);
            if (found) {
                const near = image.width * 0.006;
                const still = this.last && found.corners.every((c, i) => Math.hypot(c.x - this.last[i].x, c.y - this.last[i].y) < near);
                const [a, b] = found.corners, wide = Math.hypot(a.x - b.x, a.y - b.y);
                this.last = found.corners;
                if (wide < image.width * 0.38) this.say('Bring the sheet closer.');
                else if (still) {
                    const letters = SheetReader.letters(image, found);
                    this.stop('');
                    this.show(letters);
                    return;
                } else this.say('Found it. Hold still...');
            } else {
                this.last = null;
                this.say('Hold the sheet flat so all four black squares show.');
            }
        }
        setTimeout(() => this.look(), 250);
    }

    static picture(source, width, height) {
        const scale = Math.min(1, 1600 / Math.max(width, height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
        return ctx.getImageData(0, 0, canvas.width, canvas.height);
    }

    // ---- a photo ----

    async pick() {
        this.stop('');
        try {
            const url = await window.fontMakerHost.pickPicture();
            if (!url) return;
            this.say('Reading the picture...');
            const image = await new Promise((done, fail) => {
                const img = new Image();
                img.crossOrigin = 'anonymous';
                img.onload = () => done(img);
                img.onerror = () => fail(new Error('picture did not load'));
                img.src = url;
            });
            const picture = Handwriting.picture(image, image.naturalWidth, image.naturalHeight);
            const found = SheetReader.find(picture);
            if (!found) return this.say('The four black squares were not all found in that picture. Try one that shows the whole sheet.');
            this.say('');
            this.show(SheetReader.letters(picture, found));
        } catch (error) {
            console.error('Photo error:', error);
            this.say('That picture could not be read.');
        }
    }

    // ---- look it over ----

    show(letters) {
        const chars = letters ? Object.keys(letters) : [];
        if (letters && !chars.length) {
            this.say('The sheet was found, but the boxes look empty. A darker pen helps.');
            letters = null;
        }
        this.letters = letters;
        this.modal.classList.toggle('reviewing', !!letters);
        if (!letters) return;
        const font = SheetReader.font(letters), grid = document.getElementById('sheet-letters');
        grid.textContent = '';
        SHEET.letters.split('').forEach(char => {
            const cell = document.createElement('div');
            const label = document.createElement('small');
            label.textContent = char;
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 64;
            if (letters[char]) UIManager.drawSample(canvas, char, font.characterMap, font.settings, '#e8eaf0');
            else cell.className = 'missing';
            cell.append(label, canvas);
            grid.append(cell);
        });
        this.say(chars.length + ' of ' + SHEET.letters.length + ' letters found.'
            + (chars.length < SHEET.letters.length ? ' You can draw the others on the grid.' : ''));
    }

    use() {
        if (!this.letters) return;
        const { app } = this;
        app.history.beginFont();
        app.useFont(SheetReader.font(this.letters));
        app.changed();
        app.uiManager.closeModal(this.modal);
        app.uiManager.showToast('That is your handwriting. Fix any letter on the grid.', 'success');
    }
}
