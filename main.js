const keyboardFrequencyMap = {
    '90': [261.625565300598634, "C"],  //Z - C
    '83': [277.182630976872096, "C#"], //S - C#
    '88': [293.664767917407560, "D"],  //X - D
    '68': [311.126983722080910, "D#"], //D - D#
    '67': [329.627556912869929, "E"],  //C - E
    '86': [349.228231433003884, "F"],  //V - F
    '71': [369.994422711634398, "F#"], //G - F#
    '66': [391.995435981749294, "G"],  //B - G
    '72': [415.304697579945138, "G#"], //H - G#
    '78': [440.000000000000000, "A"],  //N - A
    '74': [466.163761518089916, "A#"], //J - A#
    '77': [493.883301256124111, "B"],  //M - B
    '81': [523.251130601197269, "C"],  //Q - C
    '50': [554.365261953744192, "C#"], //2 - C#
    '87': [587.329535834815120, "D"],  //W - D
    '51': [622.253967444161821, "D#"], //3 - D#
    '69': [659.255113825739859, "E"],  //E - E
    '82': [698.456462866007768, "F"],  //R - F
    '53': [739.988845423268797, "F#"], //5 - F#
    '84': [783.990871963498588, "G"],  //T - G
    '54': [830.609395159890277, "G#"], //6 - G#
    '89': [880.000000000000000, "A"],  //Y - A
    '55': [932.327523036179832, "A#"], //7 - A#
    '85': [987.766602512248223, "B"],  //U - B
}


let audioCtx;
let globalGain;
document.addEventListener("DOMContentLoaded", function(event) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    globalGain = audioCtx.createGain();
    globalGain.gain.setValueAtTime(0.6, audioCtx.currentTime);
    globalGain.connect(audioCtx.destination);
    updateTuning();
})

let waveform = 'sine';
document.getElementById('waveform').addEventListener('change', (ev) => {
    waveform = ev.target.value;
});

let synth_method = 'AS';
document.getElementById('synth').addEventListener('change', (ev) => {
    synth_method = ev.target.value;
    updateTuningUI();
});

let attack, decay, sustain, release;
let num_parts, mod_freq, lfo_freq;
function updateTuning() {
    attack = document.getElementById("attack").value / 20;   // 1-10 (0.05-0.5) [0.1]
    decay = document.getElementById("decay").value / 20;     // 1-20 (0.05-1) [0.4]
    sustain = document.getElementById("sustain").value / 10; // 1-8 (0.1-0.8) [0.3]
    release = document.getElementById("release").value / 10; // 1-20 (0.1-2) [0.6]

    num_parts = document.getElementById("num_parts").value;    // 1-10 [3]
    mod_freq = document.getElementById("mod_freq").value * 10; // 1-30 (10-300) [100]
    lfo_freq = document.getElementById("lfo_freq").value;      // 1-10 [6]
}


activeOscillators = {}
window.addEventListener('keydown', keyDown, false);
window.addEventListener('keyup', keyUp, false);

function keyDown(event) {
    const key = (event.detail || event.which).toString();
    if (keyboardFrequencyMap[key] && !activeOscillators[key]) {
        updateTuning();
        playNote(key);
        updateGainPoly();
        updateNotesPlaying();
        updateHeaderColor(key);
    }
}

function playNote(key) {
    if (synth_method === 'AS') playNoteAdd(key);
    else if (synth_method === 'AM') playNoteAM(key);
    else if (synth_method === 'FM') playNoteFM(key);
    else playNoteNone(key);

    const gainNode = activeOscillators[key][1]
    const time = audioCtx.currentTime;
    gainNode.connect(globalGain);
    gainNode.gain.setValueAtTime(0.001, time);
    gainNode.gain.exponentialRampToValueAtTime(0.9, time + attack); // Attack
    gainNode.gain.exponentialRampToValueAtTime(sustain, time + attack + decay); // Decay + Sustain
    activeOscillators[key][0].forEach(osc => osc.start());
}

function keyUp(event) {
    const key = (event.detail || event.which).toString();
    if (keyboardFrequencyMap[key] && activeOscillators[key]) {
        const oscs = activeOscillators[key][0]
        const gainNode = activeOscillators[key][1]
        const time = audioCtx.currentTime;

        gainNode.gain.cancelAndHoldAtTime(time);
        gainNode.gain.setTargetAtTime(0, time, release/6); // Release

        oscs.forEach(osc => osc.stop(time + release));
        delete activeOscillators[key];
        updateGainPoly();
        updateNotesPlaying();
    }
}


function playNoteAdd(key) {
    const note_gain = audioCtx.createGain();
    let partials = [];

    for(let i= 1; i <= num_parts; i++) {
        const partial = audioCtx.createOscillator();
        partial.frequency.value = keyboardFrequencyMap[key][0] * i + (i > 1 ? Math.random() * 10 : 0)
        partial.type = waveform;

        const partial_gain = audioCtx.createGain();
        partial_gain.gain.value = 1/num_parts;

        partial.connect(partial_gain);
        partial_gain.connect(note_gain);
        partials.push(partial);
    }

    activeOscillators[key] = [partials, note_gain];
}

function playNoteAM(key) {
    const noteGain = audioCtx.createGain();
    const carrier = audioCtx.createOscillator();
    const modulator = audioCtx.createOscillator();

    carrier.frequency.value = keyboardFrequencyMap[key][0];
    carrier.type = waveform;
    modulator.frequency.value = mod_freq;
    const modulated = audioCtx.createGain();
    const depth = audioCtx.createGain();
    depth.gain.value = 0.5
    modulated.gain.value = 1.0 - depth.gain.value;

    modulator.connect(depth).connect(modulated.gain);
    carrier.connect(modulated);
    modulated.connect(noteGain);
    activeOscillators[key] = [[carrier, modulator], noteGain];
}

function playNoteFM(key) {
    const noteGain = audioCtx.createGain();
    const carrier = audioCtx.createOscillator();
    const modulator = audioCtx.createOscillator();

    carrier.frequency.value = keyboardFrequencyMap[key][0];
    carrier.type = waveform;
    modulator.frequency.value = mod_freq;
    const modulation_index = audioCtx.createGain();
    modulation_index.gain.value = 100;

    if (document.getElementById("lfo").checked) {
        const lfo = audioCtx.createOscillator();
        const lfo_gain = audioCtx.createGain();
        lfo.frequency.value = document.getElementById("lfo_freq").value/4;
        lfo_gain.gain.value = 10;
        lfo.connect(lfo_gain).connect(carrier.frequency);
        lfo.start();
    }

    modulator.connect(modulation_index);
    modulation_index.connect(carrier.frequency)
    carrier.connect(noteGain)
    activeOscillators[key] = [[carrier, modulator], noteGain];
}


function playNoteNone(key) {
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    osc.frequency.value = keyboardFrequencyMap[key][0]
    osc.type = waveform;
    osc.connect(gainNode)
    activeOscillators[key] = [[osc], gainNode];
}



function updateGainPoly() {
    let numActive = Math.max(1, Object.keys(activeOscillators).length);
    globalGain.gain.setTargetAtTime(0.6 / Math.sqrt(numActive), audioCtx.currentTime, 0.01);
}

function updateNotesPlaying() {
    let noteList = Object.keys(activeOscillators).map(k => keyboardFrequencyMap[k][1]);
    document.getElementById("notes").innerText = noteList.join(" ");
}

function updateHeaderColor(key) {
    let hue = (keyboardFrequencyMap[key][0] - 261) / 4;
    document.getElementById("header").style.color = `hsl(${hue}, 100%, 40%)`
}

function updateTuningUI() {
    const add_opt = document.getElementById("num_parts");
    const mod_opt = document.getElementById("mod_freq");
    const lfo_opt = document.getElementById("lfo_freq");
    const lfo_on = document.getElementById("lfo");
    add_opt.disabled = true;
    mod_opt.disabled = true;
    lfo_opt.disabled = true;
    lfo_on.disabled = true;
    if (synth_method === 'AS') {
        add_opt.disabled = false;
    } else if (synth_method !== 'NO') {
        mod_opt.disabled = false;
        if (synth_method === "FM") {
            lfo_opt.disabled = false;
            lfo_on.disabled = false;
        }
    }
}

const sliders = document.querySelectorAll('input[type="range"]');
sliders.forEach(slider => {
    const display = slider.nextElementSibling;
    const scale = parseFloat(display.dataset.scale);
    function updateValue() {
        display.textContent = (slider.value * scale).toFixed(2) + " " + display.dataset.unit;
    }
    slider.addEventListener('input', updateValue);
    updateValue();
});
