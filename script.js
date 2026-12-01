/**
 * 🚀 สมองกลน้องนำทาง - Ultimate Hybrid Version (Fixed & Secured + Advanced Vision)
 * + [NEW] Hybrid Voice System (WAV + TTS) เต็มรูปแบบ (ทักทายคนใหม่ + ทักทายคนเดิม)
 * + [FIX] แก้ไขปัญหาเสียงทับซ้อนตอนเปิดหน้าคิว และป้องกันการทักทายซ้ำหลังปิดหน้าคิว
 * + [v2.12] รวมฉบับสมบูรณ์: โหมด LIFF เสียงโทนเดียวไม่ใช้ .wav/.mp3, เว้นวรรคและเรท 1.08,
 *           อ่านต่อเนื่องไม่ตัดท่อน, และขยายเวลารอของไมโครโฟน (ไม่กระทบระบบตู้คีออสก์เดิม 100%)
 */

function isLiffMode() {
    if (typeof window.IS_LIFF_MODE === 'boolean') return window.IS_LIFF_MODE;
    const params = new URLSearchParams(window.location.search);
    return (params.get('mode') === 'liff') || /Line\//i.test(navigator.userAgent);
}

window.speechGenerationId = 0;
window.micNeedsReinit = false;
window.hasSubmittedCurrentMic = false;
window.liffMicMaxTimer = null;

function clearLiffMicMaxTimer() {
    if (window.liffMicMaxTimer) {
        clearTimeout(window.liffMicMaxTimer);
        window.liffMicMaxTimer = null;
    }
}

function safeCancelSpeechInternal() {
    try {
        if (typeof window.speechSynthesis !== 'undefined' && window.speechSynthesis && typeof window.speechSynthesis.cancel === 'function') {
            window.speechSynthesis.cancel();
        }
    } catch (e) {}
}

// 🟢 ปลดล็อกสิทธิ์คลิกเฉพาะโหมด LIFF (ไม่เรียก responsiveVoice.speak("") เพื่อไม่ให้เด้งป๊อปอัป ALLOW)
function unlockMobileAudio() {
    if (!isLiffMode()) return;
    try {
        if (typeof responsiveVoice !== 'undefined' && typeof responsiveVoice.clickEvent === 'function') {
            responsiveVoice.clickEvent();
        }
    } catch (e) {}
}

const DB_CACHE_KEY = 'nongnamtang_db_cache_v1';

function loadDatabaseFromCache() {
    try {
        const raw = localStorage.getItem(DB_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return (parsed && typeof parsed === 'object') ? parsed : null;
    } catch (e) {
        return null;
    }
}

function saveDatabaseToCache(db) {
    try {
        if (db) localStorage.setItem(DB_CACHE_KEY, JSON.stringify(db));
    } catch (e) {}
}

// 🎵 1. รวมไฟล์เสียงทักทายคนใหม่ (ใช้เฉพาะฝั่งตู้คีออสก์)
const GREETING_TIME_SOUNDS = {
    morning: "https://dlt-transport.github.io/sound/สวัสดีตอนเช้าครับ.wav",
    noon: "https://dlt-transport.github.io/sound/สวัสดีตอนเที่ยงครับ.wav",
    afternoon: "https://dlt-transport.github.io/sound/สวัสดีตอนบ่ายครับ.wav",
    evening: "https://dlt-transport.github.io/sound/สวัสดีตอนเย็นครับ.wav"
};

const GREETING_ENDING_SOUNDS = [
    { text: "น้องนำทางยินดีให้บริการครับ", url: "https://dlt-transport.github.io/sound/น้องนำทางยินดีให้บริการครับ.wav" },
    { text: "มีอะไรให้ช่วยไหมครับ?", url: "https://dlt-transport.github.io/sound/มีอะไรให้ช่วยไหมครับ.wav" },
    { text: "วันนี้มาติดต่อเรื่องอะไรครับ?", url: "https://dlt-transport.github.io/sound/วันนี้มาติดต่อเรื่องอะไรครับ.wav" }
];

// 🎵 2. รวมไฟล์เสียงทักทายคนเดิม (Welcome Back - ใช้เฉพาะฝั่งตู้คีออสก์)
const WELCOME_BACK_PREFIXES = {
    male: "https://dlt-transport.github.io/sound/คุณผู้ชาย.wav",
    female: "https://dlt-transport.github.io/sound/คุณผู้หญิง.wav",
    neutral: "https://dlt-transport.github.io/sound/คุณครับ.wav"
};

const WELCOME_BACK_PHRASES = [
    { text: "การติดต่อธุระราบรื่นดีไหมครับ มีอะไรให้ผมช่วยเพิ่มเติมสอบถามได้เลยนะครับ", url: "https://dlt-transport.github.io/sound/การติดต่อธุระราบรื่นดีไหมครับ_มีอะไรให้ผมช่วยเพิ่มเติมสอบถามได้เลยนะครับ.wav" },
    { text: "ยังติดต่อธุระไม่เสร็จใช่ไหมครับ มีอะไรให้น้องนำทางช่วยเพิ่มเติมไหมครับ", url: "https://dlt-transport.github.io/sound/ยังติดต่อธุระไม่เสร็จใช่ไหมครับ_มีอะไรให้น้องนำทางช่วยเพิ่มเติมไหมครับ.wav" },
    { text: "ขาดเหลือข้อมูลส่วนไหนหรือเปล่าครับ ให้ผมช่วยเหลือเพิ่มเติมได้นะครับ", url: "https://dlt-transport.github.io/sound/ขาดเหลือข้อมูลส่วนไหนหรือเปล่าครับ_ให้ผมช่วยเหลือเพิ่มเติมได้นะครับ.wav" },
    { text: "เจอกันอีกแล้วนะครับ ติดขัดขั้นตอนไหน สอบถามน้องนำทางได้เลยครับ", url: "https://dlt-transport.github.io/sound/เจอกันอีกแล้วนะครับ_ติดขัดขั้นตอนไหน_สอบถามน้องนำทางได้เลยครับ.wav" }
];

window.localDatabase = null;
window.currentLang = 'th';
window.isMuted = false;
window.isBusy = false;
window.hasGreeted = false;
window.allowWakeWord = false;
window.isListening = false;
window.recognition = null;
window.isManualAborted = false;
window.currentAudio = null;
window.audioEndTimer = null;
window.queueAudioDelayTimer = null;

// ตัวแปรส่วนใบหน้า
window.detectedGender = 'male';
window.detectedGenderProbability = 0;
window.detectedAge = null;

window.seenFaceDescriptors = [];
const FACE_MATCH_THRESHOLD = 0.45;

let isAtHome = true;
const GAS_URL = "https://script.google.com/macros/s/AKfycbycksNLQnAvB6k0VKGoffG2imIfeYATcZRqztcKzYC274UpOVQtBmYnMI-SBAXiI_0deQ/exec";

let idleTimer = null;
let speechSafetyTimeout = null;
const IDLE_TIME_LIMIT = 5000;
let video;
let isDetecting = true;
let personInFrameTime = null;
let lastSeenTime = Date.now();

let walkAwayTimer = null;
const WALK_AWAY_DELAY = 20000;

const DETECTION_INTERVAL = 500;

let wakeWordRecognition;
let isWakeWordActive = false;
let lastAskedQuestion = "";

const DB_MAX_RETRIES = 5;
let dbRetryCount = 0;

function euclideanDistance(desc1, desc2) {
    let sum = 0;
    for (let i = 0; i < desc1.length; i++) {
        sum += Math.pow(desc1[i] - desc2[i], 2);
    }
    return Math.sqrt(sum);
}

function isAlreadySeen(descriptor) {
    if (!descriptor || window.seenFaceDescriptors.length === 0) return false;
    return window.seenFaceDescriptors.some(seen => {
        const dist = euclideanDistance(descriptor, seen);
        return dist < FACE_MATCH_THRESHOLD;
    });
}

function rememberFace(descriptor) {
    if (!descriptor) return;
    if (!isAlreadySeen(descriptor)) {
        if (window.seenFaceDescriptors.length >= 50) {
            window.seenFaceDescriptors.shift();
        }
        window.seenFaceDescriptors.push(Array.from(descriptor));
        console.log(`🧠 [Face-Memory] จำใบหน้าใหม่ รวมทั้งหมด: ${window.seenFaceDescriptors.length}/50 คน`);
    }
}

// --- ระบบไมโครโฟน STT (ขยายเวลารอในโหมด LIFF + คงระบบตู้คีออสก์เดิม) ---

function initSpeechRecognition(forceNew = false) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        if (isLiffMode()) {
            const micBtn = document.getElementById('micBtn');
            const statusText = document.getElementById('statusText');
            if (micBtn) micBtn.style.display = 'none';
            if (statusText) {
                statusText.style.display = 'block';
                statusText.innerText = window.currentLang === 'th'
                    ? "พิมพ์คำถามหรือแตะคำถามที่พบบ่อยด้านบนได้เลยครับ"
                    : "Type your question or choose from FAQs above.";
            }
        }
        return;
    }

    if (window.recognition && !forceNew) return;

    window.recognition = new SpeechRecognition();
    window.recognition.lang = window.currentLang === 'th' ? 'th-TH' : 'en-US';
    // 🟢 ใช้ continuous = true ทั้งคู่ เพื่อไม่ให้ไมค์ตัดจบเร็วเกินไปตอนผู้ใช้กำลังคิดคำถาม
    window.recognition.continuous = true;
    window.recognition.interimResults = true;
    window.micNeedsReinit = false;

    window.recognition.onstart = () => {
        window.isListening = true;
        window.hasSubmittedCurrentMic = false;
        updateMicUI(true);

        // 🟢 โหมด LIFF: ตั้งเวลารอสูงสุด 15 วินาที (กันไมค์เปิดค้างตลอดไปหากผู้ใช้ลืมพูด)
        if (isLiffMode()) {
            clearLiffMicMaxTimer();
            window.liffMicMaxTimer = setTimeout(() => {
                if (window.isListening && !window.hasSubmittedCurrentMic) {
                    const statusText = document.getElementById('statusText');
                    if (statusText) {
                        statusText.style.display = 'block';
                        statusText.dataset.hasError = '1';
                        statusText.innerText = window.currentLang === 'th'
                            ? "หมดเวลารอเสียงพูด แตะไมค์เพื่อเริ่มใหม่ได้เลยครับ"
                            : "Listening timed out. Tap mic to try again.";
                    }
                    try { window.recognition.stop(); } catch (err) {}
                }
            }, 15000);
        }
    };

    window.recognition.onresult = (e) => {
        if (window.hasSubmittedCurrentMic) return;
        if (window.micTimer) clearTimeout(window.micTimer);
        clearLiffMicMaxTimer();

        let interimTranscript = "";
        let finalTranscript = "";

        for (let i = e.resultIndex; i < e.results.length; ++i) {
            const text = e.results[i][0].transcript;
            if (e.results[i].isFinal) {
                finalTranscript += text;
            } else {
                interimTranscript += text;
            }
        }

        const inputField = document.getElementById('userInput');
        if (inputField) inputField.value = finalTranscript || interimTranscript;

        if (finalTranscript.trim() !== "") {
            window.hasSubmittedCurrentMic = true;
            if (inputField) inputField.value = '';
            updateMicUI(false);
            try { window.recognition.stop(); } catch (err) {}
            processQuery(finalTranscript.trim());
            return;
        }

        if (interimTranscript.trim() !== "") {
            // 🟢 ขยายเวลารอจังหวะหยุดคิดกลางประโยคในโหมด LIFF เป็น 1.8 วินาที (ตู้คีออสก์ 1.2 วินาทีเหมือนเดิม)
            const pauseWaitMs = isLiffMode() ? 1800 : 1200;
            window.micTimer = setTimeout(() => {
                if (window.hasSubmittedCurrentMic) return;
                const query = interimTranscript.trim();
                if (!query) return;
                window.hasSubmittedCurrentMic = true;
                if (inputField) inputField.value = '';
                updateMicUI(false);
                try { window.recognition.stop(); } catch (err) {}
                processQuery(query);
            }, pauseWaitMs);
        }
    };

    window.recognition.onend = () => {
        window.isListening = false;
        clearLiffMicMaxTimer();
        if (window.micTimer) clearTimeout(window.micTimer);
        updateMicUI(false);

        if (isLiffMode()) {
            if (!window.isBusy && !window.isAudioPlaying) updateLottie('idle');
            return;
        }
        if (window.isManualAborted || window.isBusy || window.isAudioPlaying || window.isQueueOpen) {
            console.log("🔇 [STT Mic] Stopped. WakeWord won't start — system busy.");
            return;
        }
        if (typeof startWakeWord === "function" && !isAtHome) {
            console.log("👂 [STT Mic] Ended. Switching back to WakeWord standby.");
            startWakeWord();
        }
    };

    window.recognition.onerror = (e) => {
        window.isListening = false;
        clearLiffMicMaxTimer();
        if (window.micTimer) clearTimeout(window.micTimer);

        if (!isLiffMode()) {
            updateMicUI(false);
            updateLottie('idle');
            if (e.error === 'no-speech' || e.error === 'aborted') return;
            if (e.error === 'audio-capture') console.warn("ไม่พบไมโครโฟน หรือถูกปฏิเสธสิทธิ์");
            console.error("Mic Error:", e.error);
            return;
        }

        // โหมด LIFF: แจ้งสาเหตุชัดๆ ใต้ปุ่มไมค์หากระบบตัดการทำงาน
        window.micNeedsReinit = true;
        const statusText = document.getElementById('statusText');
        if (statusText && e.error !== 'aborted') {
            statusText.style.display = 'block';
            statusText.dataset.hasError = '1';
            if (e.error === 'no-speech') {
                statusText.innerText = window.currentLang === 'th'
                    ? "ยังไม่ได้ยินเสียงพูด แตะไมค์แล้วพูดคำถามได้เลยครับ"
                    : "No speech detected. Tap mic and speak your question.";
            } else if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') {
                statusText.innerText = window.currentLang === 'th'
                    ? "ไม่สามารถเข้าถึงไมค์ได้ กรุณาพิมพ์หรือใช้ปุ่มไมค์บนแป้นพิมพ์แทนครับ"
                    : "Microphone unavailable. Please type or use keyboard mic.";
            } else {
                statusText.innerText = `ไมค์ขัดข้อง (${e.error}) กรุณาพิมพ์คำถามแทนครับ`;
            }
        }
        updateMicUI(false);
        updateLottie('idle');
    };
}

function toggleListening() {
    // 🟢 โหมด LINE LIFF: ห้ามสั่ง abort() หรือ unlockMobileAudio() ชนตอนเปิดไมค์ เพื่อไม่ให้ Android WebView ตัดเสียงเอง
    if (isLiffMode()) {
        if (window.micTimer) clearTimeout(window.micTimer);
        clearLiffMicMaxTimer();

        if (window.isListening) {
            window.isManualAborted = true;
            try { if (window.recognition) window.recognition.stop(); } catch (e) {}
            window.isListening = false;
            const statusText = document.getElementById('statusText');
            if (statusText) statusText.dataset.hasError = '0';
            updateMicUI(false);
            updateLottie('idle');
            return;
        }

        // หยุดเฉพาะเสียงที่กำลังพูดอยู่ (ไม่ไปสั่ง abort() ตัวไมค์)
        if (window.isBusy || window.isAudioPlaying || window.currentAudio || (typeof responsiveVoice !== 'undefined' && typeof responsiveVoice.isPlaying === 'function' && responsiveVoice.isPlaying())) {
            stopAllSpeech();
        }

        if (!window.recognition || window.micNeedsReinit) {
            initSpeechRecognition(true);
        }
        if (!window.recognition) return;

        const statusText = document.getElementById('statusText');
        if (statusText) statusText.dataset.hasError = '0';

        window.isBusy = false;
        window.isAudioPlaying = false;
        window.isManualAborted = false;
        window.hasSubmittedCurrentMic = false;
        window.recognition.lang = window.currentLang === 'th' ? 'th-TH' : 'en-US';
        window.recognition.continuous = true;
        updateLottie('thinking');

        try {
            window.recognition.start();
            console.log("🎤 [LIFF] User Triggered Mic (เปิดไมค์ทันที)");
        } catch (e) {
            // กรณี instance เดิมติดสถานะค้าง ให้สร้างใหม่แล้วลองเริ่ม 1 ครั้ง
            initSpeechRecognition(true);
            try {
                window.recognition.start();
            } catch (err) {
                window.isListening = false;
                updateMicUI(false);
                updateLottie('idle');
            }
        }
        return;
    }

    // 🟢 โหมดตู้คีออสก์: ทำงานเหมือนเดิม 100%
    if (!window.recognition) initSpeechRecognition();
    if (!window.recognition) return;

    const wasListening = window.isListening;
    stopAllSpeech();
    if (typeof forceStopAllMic === "function") forceStopAllMic();

    if (window.micTimer) clearTimeout(window.micTimer);
    window.isBusy = false;
    window.isAudioPlaying = false;

    if (wasListening) {
        updateLottie('idle');
        window.isManualAborted = true;
        console.log("🛑 [Manual] User Stopped Mic (ปิดไมค์สำเร็จ)");
    } else {
        updateLottie('thinking');
        window.recognition.lang = window.currentLang === 'th' ? 'th-TH' : 'en-US';
        setTimeout(() => {
            try {
                window.isManualAborted = false;
                window.hasSubmittedCurrentMic = false;
                window.recognition.start();
                console.log("🎤 [Manual] User Triggered Mic (เปิดไมค์สำเร็จ)");
            } catch (e) {
                console.warn("Prevented Mic Overlap:", e.message);
                window.isListening = false;
                updateLottie('idle');
            }
        }, 400);
    }
}

function updateMicUI(isActive) {
    const micBtn = document.getElementById('micBtn');
    const statusText = document.getElementById('statusText');
    if (micBtn) micBtn.classList.toggle('recording', isActive);
    if (statusText) {
        if (isActive) {
            statusText.dataset.hasError = '0';
            statusText.style.display = 'block';
            statusText.innerText = window.currentLang === 'th'
                ? (isLiffMode() ? "กำลังฟัง... พูดคำถามได้เลยครับ" : "กำลังฟัง...")
                : "Listening...";
        } else {
            if (isLiffMode()) {
                statusText.style.display = 'block';
                // คงข้อความแจ้งเตือนไว้หากเพิ่งเกิด Error หรือหมดเวลารอ
                if (statusText.dataset.hasError !== '1') {
                    statusText.innerText = window.currentLang === 'th' ? "แตะไมค์เพื่อเริ่มพูด" : "Tap mic to speak";
                }
            } else {
                statusText.style.display = 'none';
            }
        }
    }
}

function stopListening() {
    window.isListening = false;
    clearLiffMicMaxTimer();
    const micBtn = document.getElementById('micBtn');
    const statusText = document.getElementById('statusText');
    if (micBtn) micBtn.classList.remove('recording');
    if (statusText) {
        statusText.dataset.hasError = '0';
        statusText.innerText = (window.currentLang === 'th') ? "แตะไมค์เพื่อเริ่มพูด" : "Tap mic to speak";
    }
}

// --- Splash Screen ---

function completeLoading() {
    const splash = document.getElementById('splash-screen');
    const progBar = document.getElementById('splash-progress-bar');
    const statusTxt = document.getElementById('splash-status-text');

    if (isLiffMode()) {
        if (progBar) progBar.style.width = '100%';
        if (statusTxt) statusTxt.innerText = 'พร้อมให้บริการแล้วครับ';
        window.isBusy = false;
        window.hasGreeted = false;
        window.allowWakeWord = false;

        if (isAtHome) {
            const homeMsg = (window.currentLang === 'th'
                ? "สวัสดีครับ น้องนำทางพร้อมตอบคำถามแล้ว เลือกคำถามด้านล่าง พิมพ์ หรือแตะไมค์สอบถามได้เลยครับ"
                : "Hello! Select a FAQ below, type, or tap the mic to ask.");
            displayResponse(homeMsg);
        }
        renderFAQButtons();
        if (typeof applyFestivalThemeFromSheet === 'function') applyFestivalThemeFromSheet();
        initSpeechRecognition();

        if (splash && splash.style.display !== 'none') {
            setTimeout(() => {
                splash.style.opacity = '0';
                splash.style.transform = 'scale(1.04)';
                splash.style.pointerEvents = 'none';
                setTimeout(() => { splash.style.display = 'none'; }, 550);
            }, 450);
        }
        return;
    }

    if (progBar) progBar.style.width = '100%';
    if (statusTxt) statusTxt.innerText = 'ระบบพร้อมใช้งานแล้ว';
    setTimeout(() => {
        if (splash) {
            splash.style.transition = 'opacity 0.8s cubic-bezier(0.4, 0, 0.2, 1), transform 0.8s cubic-bezier(0.4, 0, 0.2, 1)';
            splash.style.opacity = '0';
            splash.style.transform = 'scale(1.1)';
            splash.style.pointerEvents = 'none';
            setTimeout(() => {
                splash.style.display = 'none';
                isAtHome = true;
                window.isBusy = false;
                window.hasGreeted = false;
                window.allowWakeWord = false;
                const homeMsg = (window.currentLang === 'th' ? "กดปุ่มไมค์เพื่อสอบถามข้อมูลได้เลยครับ" : "Please tap the microphone.");
                displayResponse(homeMsg);
                renderFAQButtons();
                if (typeof applyFestivalThemeFromSheet === 'function') applyFestivalThemeFromSheet();
                initCamera();
                initSpeechRecognition();
                console.log("🏠 [System] Home screen ready.");
            }, 800);
        }
    }, 600);
}

// --- ฟังก์ชันควบคุมเสียงกลาง ---

function forceStopAllMic() {
    window.isManualAborted = true;
    isWakeWordActive = false;
    window.isListening = false;
    clearLiffMicMaxTimer();
    if (window.micTimer) clearTimeout(window.micTimer);
    if (wakeWordRecognition) {
        try { wakeWordRecognition.abort(); } catch(e) {}
    }
    if (window.recognition) {
        try { window.recognition.abort(); } catch(e) {}
    }
    updateMicUI(false);
    console.log("🛑 [System] All Microphones Released.");
}

function playAudioLink(url, callback = null) {
    // 🟢 โหมด LIFF ไม่ใช้ไฟล์ .wav / .mp3 เพื่อให้โทนเสียงพูดเป็นโทนเดียวกันทั้งหมด
    if (isLiffMode() || !url || window.isMuted) {
        if (callback) callback();
        return;
    }
    stopAllSpeech();
    forceStopAllMic();
    if (window.micTimer) clearTimeout(window.micTimer);

    const myGenId = window.speechGenerationId;
    window.isBusy = true;
    window.isAudioPlaying = true;
    window.isManualAborted = true;
    updateLottie('talking');

    const audio = new Audio(url);
    window.currentAudio = audio;

    audio.onplay = () => {
        if (window.currentAudio !== audio || myGenId !== window.speechGenerationId) return;
        window.isBusy = true;
        window.isAudioPlaying = true;
        window.isManualAborted = true;
        if (wakeWordRecognition) try { wakeWordRecognition.abort(); } catch(e) {}
    };
    audio.onended = () => {
        if (window.currentAudio !== audio || myGenId !== window.speechGenerationId) return;
        window.isAudioPlaying = false;
        window.currentAudio = null;
        if (window.audioEndTimer) clearTimeout(window.audioEndTimer);
        window.audioEndTimer = setTimeout(() => {
            if (myGenId !== window.speechGenerationId) return;
            window.isBusy = false;
            window.isManualAborted = false;
            updateLottie('idle');
            updateInteractionTime();
            if (callback) {
                callback();
            } else if (!isLiffMode() && window.allowWakeWord && window.hasGreeted && !window.isQueueOpen) {
                startWakeWord();
            }
        }, 800);
    };
    audio.onerror = () => {
        if (window.currentAudio !== audio || myGenId !== window.speechGenerationId) return;
        window.isAudioPlaying = false;
        window.isBusy = false;
        window.isManualAborted = false;
        window.currentAudio = null;
        updateLottie('idle');
        if (callback) callback();
    };
    audio.play().catch(e => {
        if (window.currentAudio !== audio || myGenId !== window.speechGenerationId) return;
        console.error("Audio Play Error:", e);
        window.isBusy = false;
        window.isAudioPlaying = false;
        window.isManualAborted = false;
        window.currentAudio = null;
        updateLottie('idle');
        if (callback) callback();
    });
}

function playAudioSequence(urls, callback = null) {
    // 🟢 โหมด LIFF ไม่ใช้ไฟล์ .wav / .mp3 เพื่อให้โทนเสียงพูดเป็นโทนเดียวกันทั้งหมด
    if (isLiffMode() || !urls || urls.length === 0 || window.isMuted) {
        if (callback) callback();
        return;
    }

    stopAllSpeech();
    forceStopAllMic();
    if (window.micTimer) clearTimeout(window.micTimer);

    const myGenId = window.speechGenerationId;
    window.isBusy = true;
    window.isAudioPlaying = true;
    window.isManualAborted = true;
    updateLottie('talking');

    let currentIndex = 0;

    function playNext() {
        if (myGenId !== window.speechGenerationId) return;
        if (window.isQueueOpen) {
            window.isAudioPlaying = false;
            window.currentAudio = null;
            return;
        }

        if (currentIndex >= urls.length) {
            window.isAudioPlaying = false;
            window.currentAudio = null;
            if (window.audioEndTimer) clearTimeout(window.audioEndTimer);
            window.audioEndTimer = setTimeout(() => {
                if (myGenId !== window.speechGenerationId) return;
                window.isBusy = false;
                window.isManualAborted = false;
                updateLottie('idle');
                updateInteractionTime();
                if (callback) {
                    callback();
                } else if (!isLiffMode() && window.allowWakeWord && window.hasGreeted && !window.isQueueOpen) {
                    startWakeWord();
                }
            }, 800);
            return;
        }

        const audio = new Audio(urls[currentIndex]);
        window.currentAudio = audio;

        audio.onplay = () => {
            if (window.currentAudio !== audio || myGenId !== window.speechGenerationId) return;
            window.isBusy = true;
            window.isAudioPlaying = true;
            window.isManualAborted = true;
            if (wakeWordRecognition) try { wakeWordRecognition.abort(); } catch(e) {}
        };

        audio.onended = () => {
            if (window.currentAudio !== audio || myGenId !== window.speechGenerationId) return;
            currentIndex++;
            playNext();
        };

        audio.onerror = () => {
            if (window.currentAudio !== audio || myGenId !== window.speechGenerationId) return;
            console.warn("⚠️ Audio Sequence Error on:", urls[currentIndex]);
            currentIndex++;
            playNext();
        };

        audio.play().catch(e => {
            if (window.currentAudio !== audio || myGenId !== window.speechGenerationId) return;
            console.error("Audio Sequence Autoplay Blocked:", e);
            currentIndex++;
            playNext();
        });
    }

    playNext();
}

// --- Wake Word (เฉพาะโหมดตู้คีออสก์) ---

function setupWakeWord() {
    if (isLiffMode()) return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    if (wakeWordRecognition) {
        try { wakeWordRecognition.abort(); } catch(e) {}
    }
    wakeWordRecognition = new SpeechRecognition();
    wakeWordRecognition.continuous = true;
    wakeWordRecognition.interimResults = true;
    wakeWordRecognition.lang = 'th-TH';

    wakeWordRecognition.onresult = (event) => {
        if (!window.allowWakeWord || window.isBusy || window.isListening || !window.hasGreeted || window.isQueueOpen) return;
        let transcript = "";
        for (let i = event.resultIndex; i < event.results.length; ++i) {
            transcript += event.results[i][0].transcript;
        }
        if (transcript.includes("น้องนำทาง") || transcript.includes("นำทาง")) {
            isWakeWordActive = false;
            forceStopAllMic();
            window.isBusy = true;
            let msg = "";
            if (window.currentLang === 'th') {
                const affirmations = ["ครับผม", "สวัสดีครับ", "น้องนำทางมาแล้วครับ"];
                const questions = ["มีอะไรให้ช่วยไหมครับ?", "สอบถามข้อมูลได้เลยนะครับ"];
                msg = `${affirmations[Math.floor(Math.random() * affirmations.length)]} ${questions[Math.floor(Math.random() * questions.length)]}`;
            } else {
                msg = "Yes! How can I help you?";
            }
            displayResponse(msg);
            setTimeout(() => {
                speak(msg, () => {
                    window.isBusy = false;
                    toggleListening();
                });
            }, 300);
        }
    };

    wakeWordRecognition.onend = () => {
        if (window.isManualAborted || window.isBusy || window.isAudioPlaying || window.isQueueOpen) {
            console.log("🔇 [WakeWord] Stay quiet. System is busy or manually aborted.");
            isWakeWordActive = false;
            return;
        }
        if (window.hasGreeted && personInFrameTime !== null && !window.isBusy && !window.isListening && isWakeWordActive && !window.isQueueOpen) {
            setTimeout(() => {
                try {
                    if (!window.isBusy && !window.isListening && isWakeWordActive && !window.isManualAborted && !window.isQueueOpen) {
                        wakeWordRecognition.start();
                    }
                } catch(e) {}
            }, 1500);
        } else {
            isWakeWordActive = false;
        }
    };

    wakeWordRecognition.onerror = (event) => {
        if (event.error === 'not-allowed') {
            window.allowWakeWord = false;
            isWakeWordActive = false;
        }
    };
}

function startWakeWord() {
    if (isLiffMode()) return;
    if (!window.allowWakeWord || window.isListening || window.isMuted || window.isBusy || !window.hasGreeted || window.isQueueOpen) {
        isWakeWordActive = false;
        return;
    }

    if (wakeWordRecognition) {
        try { wakeWordRecognition.abort(); } catch(e) {}
    }
    if (window.recognition) {
        try { window.recognition.abort(); } catch(e) {}
    }
    window.isListening = false;
    updateMicUI(false);

    window.isManualAborted = false;

    setTimeout(() => {
        if (!window.isBusy && !window.isListening && window.allowWakeWord && !window.isManualAborted && !window.isQueueOpen) {
            isWakeWordActive = true;
            try {
                wakeWordRecognition.start();
                console.log("👂 [WakeWord] Started Listening...");
            } catch(e) {
                console.error("WakeWord Start Error:", e);
            }
        }
    }, 200);
}

function stopWakeWord() {
    isWakeWordActive = false;
    if (wakeWordRecognition) {
        try { wakeWordRecognition.abort(); } catch (e) {}
    }
}

function forceUnmute() {
    window.isMuted = false;
    const muteBtn = document.getElementById('muteBtn');
    if (muteBtn) muteBtn.classList.remove('muted');
}

function resetToHome() {
    if (isLiffMode()) return;
    const now = Date.now();
    // 🛑 ห้ามรีเซ็ตกลับหน้าโฮมเด็ดขาดถ้ากำลังเปิดหน้าคิว หรือกำลังเล่นเสียงอยู่
    if (window.isBusy || window.isAudioPlaying || window.isQueueOpen || personInFrameTime !== null || (now - lastSeenTime < IDLE_TIME_LIMIT)) {
        if (!isAtHome) restartIdleTimer();
        return;
    }
    if (isAtHome) return;

    const queueModal = document.getElementById('queueModal');
    if (queueModal) queueModal.style.display = 'none';

    window.isQueueOpen = false;

    stopAllSpeech();
    forceStopAllMic();
    forceUnmute();
    window.hasGreeted = false;
    window.allowWakeWord = false;
    window.isBusy = false;
    personInFrameTime = null;
    isAtHome = true;

    const fbContainer = document.getElementById('feedback-container');
    if (fbContainer) fbContainer.innerHTML = '';
    displayResponse(window.currentLang === 'th' ? "กดปุ่มไมค์เพื่อสอบถามข้อมูลได้เลยครับ" : "Please tap the microphone.");
    renderFAQButtons();
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
}

function backToHomeKeepPerson() {
    forceStopAllMic();
    window.isBusy = false;
    isAtHome = true;
    const idCardPrintDiv = document.getElementById('id-card-copy-print');
    if (idCardPrintDiv) idCardPrintDiv.style.display = 'none';
    document.body.classList.remove('print-mode-idcard');
    const fbContainer = document.getElementById('feedback-container');
    if (fbContainer) fbContainer.innerHTML = '';
    displayResponse(window.currentLang === 'th' ? "กดปุ่มไมค์เพื่อสอบถามข้อมูลได้เลยครับ" : "Please tap the microphone.");
    renderFAQButtons();
    updateLottie('idle');
    if (!isLiffMode()) {
        window.allowWakeWord = true;
        startWakeWord();
    }
    console.log("🏠 [System] Back to Home (Keeping Person Context)");
}

function restartIdleTimer() {
    if (isLiffMode()) return;
    if (idleTimer) clearTimeout(idleTimer);
    if (!isAtHome) idleTimer = setTimeout(resetToHome, IDLE_TIME_LIMIT);
}

// --- ระบบดวงตา AI (Face-API เฉพาะโหมดตู้คีออสก์) ---

async function loadFaceModels() {
    if (isLiffMode()) return;
    const MODEL_URL = 'https://dlt-transport.github.io/model/';
    try {
        await faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL);
        await faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL);
        await faceapi.nets.ageGenderNet.loadFromUri(MODEL_URL);
        await faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL);
        setupWakeWord();
        setInterval(detectPerson, DETECTION_INTERVAL);
        console.log("✅ [FaceAPI] SsdMobilenetv1 + Landmarks + Age/Gender + Recognition loaded.");
    } catch (err) {
        console.error("❌ AI Model Load Failed", err);
    }
}

async function detectPerson() {
    if (isLiffMode()) return;
    if (!isDetecting || typeof faceapi === 'undefined' || !video) return;
    const now = Date.now();
    try {
        const options = new faceapi.SsdMobilenetv1Options({ minConfidence: 0.55 });
        const predictions = await faceapi.detectAllFaces(video, options)
                                         .withFaceLandmarks()
                                         .withFaceDescriptors()
                                         .withAgeAndGender();

        const validFaces = predictions.filter(f => {
            const box = f.detection.box;
            return f.detection.score > 0.65 && box.width > 60;
        });

        if (validFaces.length > 0) {
            if (walkAwayTimer) {
                clearTimeout(walkAwayTimer);
                walkAwayTimer = null;
            }

            const face = validFaces.reduce((prev, current) =>
                (prev.detection.box.width > current.detection.box.width) ? prev : current
            );

            if (personInFrameTime === null) personInFrameTime = now;

            window.detectedGender = face.gender;
            window.detectedGenderProbability = face.genderProbability;
            window.detectedAge = Math.round(face.age);

            const descriptor = face.descriptor;
            const alreadySeen = isAlreadySeen(descriptor);

            if (window.isQueueOpen) {
                rememberFace(descriptor);
                window.hasGreeted = true;
                isAtHome = false;
                lastSeenTime = now;
                return;
            }

            if ((now - personInFrameTime) >= 1000 && isAtHome && !window.isBusy && !window.isAudioPlaying && !window.hasGreeted && !window.isQueueOpen) {
                if (alreadySeen) {
                    console.log("🔁 [Face-Memory] คนเดิมกลับมา ทักทายแบบคุ้นเคย");
                    greetWelcomeBack();
                } else {
                    console.log(`👤 [Detected] เพศ: ${window.detectedGender} (มั่นใจ: ${(window.detectedGenderProbability * 100).toFixed(1)}%), อายุ: ${window.detectedAge} ปี`);
                    rememberFace(descriptor);
                    greetUser();
                }
            }
            lastSeenTime = now;
        } else {
            if (window.isBusy || window.isAudioPlaying) {
                if (personInFrameTime !== null && walkAwayTimer === null && !isAtHome) {
                    console.log("⚠️ หน้าหายไปขณะกำลังพูด! เริ่มนับเวลาผ่อนผัน 20 วินาที เผื่อประชาชนก้มอ่าน...");
                    walkAwayTimer = setTimeout(() => {
                        if (window.isBusy || window.isAudioPlaying) {
                            console.log("🚶 [Walk-Away] ไม่มีคนฟังเกิน 20 วินาทีจริง สั่งตัดจบและกลับหน้าโฮม");
                            const queueModal = document.getElementById('queueModal');
                            if (queueModal) queueModal.style.display = 'none';

                            window.isQueueOpen = false;

                            stopAllSpeech();
                            forceStopAllMic();
                            personInFrameTime = null;
                            window.hasGreeted = false;
                            window.allowWakeWord = false;
                            walkAwayTimer = null;
                            isAtHome = true;

                            const fbContainer = document.getElementById('feedback-container');
                            if (fbContainer) fbContainer.innerHTML = '';
                            displayResponse(window.currentLang === 'th' ? "กดปุ่มไมค์เพื่อสอบถามข้อมูลได้เลยครับ" : "Please tap the microphone.");
                            renderFAQButtons();
                            updateLottie('idle');
                            if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
                        }
                    }, WALK_AWAY_DELAY);
                }
            } else {
                const awayThreshold = window.isQueueOpen ? 30000 : 8000;
                if (personInFrameTime !== null && (now - lastSeenTime > awayThreshold)) {
                    console.log(`⏱️ ไม่มีคนอยู่หน้าตู้เกิน ${awayThreshold / 1000} วินาที -> รีเซ็ตกลับหน้าหลัก`);
                    const queueModal = document.getElementById('queueModal');
                    if (queueModal) queueModal.style.display = 'none';

                    window.isQueueOpen = false;

                    personInFrameTime = null;
                    window.hasGreeted = false;
                    window.allowWakeWord = false;
                    forceStopAllMic();
                    if (walkAwayTimer) { clearTimeout(walkAwayTimer); walkAwayTimer = null; }
                    if (!isAtHome) restartIdleTimer();
                }
            }
        }
    } catch (e) {}
}

// 🟢 ทักทายคนใหม่ (WAV 2 ไฟล์ต่อเนื่อง - เฉพาะฝั่งตู้คีออสก์)
function greetUser() {
    if (isLiffMode() || window.hasGreeted || window.isBusy || window.isQueueOpen) return;
    forceUnmute();
    isAtHome = false;
    window.hasGreeted = true;
    window.isBusy = true;

    if (window.currentLang !== 'th') {
        const enMsg = "Hello, how can I help you today?";
        displayResponse(enMsg);
        speak(enMsg, () => {
            window.isBusy = false;
            window.allowWakeWord = true;
            if (typeof startWakeWord === 'function') startWakeWord();
        }, true);
        return;
    }

    const now = new Date();
    const hour = now.getHours();

    let timeText = "สวัสดีตอนเช้าครับ";
    let timeSoundUrl = GREETING_TIME_SOUNDS.morning;

    if (hour === 12) {
        timeText = "สวัสดีตอนเที่ยงครับ";
        timeSoundUrl = GREETING_TIME_SOUNDS.noon;
    } else if (hour >= 13 && hour < 17) {
        timeText = "สวัสดีตอนบ่ายครับ";
        timeSoundUrl = GREETING_TIME_SOUNDS.afternoon;
    } else if (hour >= 17) {
        timeText = "สวัสดีตอนเย็นครับ";
        timeSoundUrl = GREETING_TIME_SOUNDS.evening;
    }

    const randomEnding = GREETING_ENDING_SOUNDS[Math.floor(Math.random() * GREETING_ENDING_SOUNDS.length)];
    const fullText = `${timeText} ${randomEnding.text}`;

    displayResponse(fullText);

    playAudioSequence([timeSoundUrl, randomEnding.url], () => {
        window.isBusy = false;
        window.allowWakeWord = true;
        if (typeof startWakeWord === 'function') startWakeWord();
    });
}

// 🟢 ทักทายคนเดิมที่เดินกลับมา (WAV 2 ไฟล์ต่อเนื่อง - เฉพาะฝั่งตู้คีออสก์)
function greetWelcomeBack() {
    if (isLiffMode() || window.hasGreeted || window.isBusy || window.isQueueOpen) return;
    forceUnmute();
    isAtHome = false;
    window.hasGreeted = true;
    window.isBusy = true;

    const gender = window.detectedGender || 'male';
    const confidence = window.detectedGenderProbability || 0;
    const isConfident = confidence >= 0.95;

    if (window.currentLang !== 'th') {
        const enMsg = `Welcome back! Do you need any further assistance?`;
        displayResponse(enMsg);
        speak(enMsg, () => {
            window.isBusy = false;
            window.allowWakeWord = true;
            if (typeof startWakeWord === 'function') startWakeWord();
        }, true);
        return;
    }

    let prefixText = "คุณครับ...";
    let prefixUrl = WELCOME_BACK_PREFIXES.neutral;

    if (isConfident) {
        if (gender === 'male') {
            prefixText = "คุณผู้ชาย...";
            prefixUrl = WELCOME_BACK_PREFIXES.male;
        } else {
            prefixText = "คุณผู้หญิง...";
            prefixUrl = WELCOME_BACK_PREFIXES.female;
        }
    }

    const randomPhrase = WELCOME_BACK_PHRASES[Math.floor(Math.random() * WELCOME_BACK_PHRASES.length)];
    const fullText = `${prefixText} ${randomPhrase.text}`;
    displayResponse(fullText);

    playAudioSequence([prefixUrl, randomPhrase.url], () => {
        window.isBusy = false;
        window.allowWakeWord = true;
        if (typeof startWakeWord === 'function') startWakeWord();
    });
}

// --- ระบบคัดกรองใบขับขี่ (ทำงานเฉพาะโหมดตู้คีออสก์) ---

function startLicenseCheck(type) {
    forceStopAllMic();
    isAtHome = false;
    window.hasGreeted = true;
    const isThai = window.currentLang === 'th';
    if (type.includes("รถบรรทุก") || type.includes("สาธารณะ")) {
        selectLicenseExpiry(type, '3to3');
        return;
    }
    const msg = isThai ? `ใบขับขี่ ${type} เดิมของท่าน เป็นแบบไหนครับ?` : `What type is your current ${type} license?`;
    displayResponse(msg);

    if (isThai) {
        playAudioLink("https://dlt-transport.github.io/sound/ใบขับขี่เดิมของท่าน_เป็นแบบไหนครับ.wav", () => {
            window.isBusy = false;
        });
    } else {
        speak(msg, () => { window.isBusy = false; });
    }

    renderOptionButtons([
        { th: "แบบชั่วคราว (2 ปี)", en: "Temporary (2 years)", action: () => { forceStopAllMic(); selectLicenseExpiry(type + " (ชั่วคราว)", '2to5'); }, borderColor: "#a29bfe" },
        { th: "แบบบุคคล (5 ปี)", en: "Personal (5 years)", action: () => { forceStopAllMic(); selectLicenseExpiry(type + " (5 ปี)", '5to5'); }, borderColor: "#6c5ce7" }
    ]);
}

function selectLicenseExpiry(type, period) {
    const isThai = window.currentLang === 'th';
    const msg = isThai
        ? `ใบขับขี่ ${type} ของท่าน หมดอายุหรือยังครับ?`
        : `Has your ${type} license expired?`;
    displayResponse(msg);

    if (isThai) {
        playAudioLink("https://dlt-transport.github.io/sound/ใบขับขี่ของท่าน_หมดอายุหรือยังครับ.wav", () => {
            window.isBusy = false;
        });
    } else {
        speak(msg, () => { window.isBusy = false; });
    }

    renderOptionButtons([
        { th: "✅ ยังไม่หมดอายุ / ไม่เกิน 1 ปี", en: "Not expired / Under 1 year", action: () => { forceStopAllMic(); showLicenseChecklist(type, period, 'normal'); }, borderColor: "#28a745" },
        { th: "⚠️ หมดอายุเกิน 1 ปี (ไม่เกิน 3 ปี)", en: "Expired 1-3 years", action: () => { forceStopAllMic(); showLicenseChecklist(type, period, 'over1'); }, borderColor: "#ffc107" },
        { th: "❌ หมดอายุเกิน 3 ปี", en: "Expired over 3 years", action: () => { forceStopAllMic(); showLicenseChecklist(type, period, 'over3'); }, borderColor: "#dc3545" }
    ]);
}

function showLicenseChecklist(type, period, expiry) {
    const isThai = window.currentLang === 'th';
    let docs = ["บัตรประชาชน (ตัวจริง)", "ใบขับขี่เดิม", "ใบรับรองแพทย์ (ไม่เกิน 1 เดือน)"];
    let note = "";
    if (period === '3to3') {
        if (expiry === 'normal' || expiry === 'over1') {
            note = "อบรมออนไลน์ 2 ชม. และทดสอบสมรรถภาพร่างกาย + เช็คประวัติอาชญากรรม";
            docs.push("ผลผ่านการอบรมออนไลน์");
        } else if (expiry === 'over3') {
            note = "อบรมออนไลน์ 2 ชม. + ทดสอบสมรรถภาพ + สอบขับรถใหม่ + เช็คประวัติอาชญากรรม";
            docs.push("ผลผ่านการอบรมออนไลน์");
        }
    } else if (period === '2to5') {
        if (expiry === 'normal') note = "เปลี่ยนเป็น 5 ปี: ไม่ต้องอบรม ต่อได้ทันที";
        else if (expiry === 'over1') note = "ขาดเกิน 1 ปี: อบรมสำนักงาน 5 ชม. และสอบข้อเขียนใหม่";
        else if (expiry === 'over3') note = "ขาดเกิน 3 ปี: อบรมสำนักงาน 5 ชม. สอบข้อเขียนและสอบขับรถใหม่";
    } else if (period === '5to5') {
        if (expiry === 'normal') {
            docs.push("ผลผ่านการอบรมออนไลน์ (1 ชม.)");
            note = "ต่ออายุ 5 ปี: อบรมออนไลน์ DLT e-Learning 1 ชม.";
        } else if (expiry === 'over1') {
            docs.push("ผลผ่านการอบรมออนไลน์ (2 ชม.)");
            note = "ขาดเกิน 1 ปี: อบรมออนไลน์ 2 ชม. และต้องสอบข้อเขียนใหม่";
        } else if (expiry === 'over3') {
            note = "ขาดเกิน 3 ปี: ต้องอบรม 5 ชม. ที่ขนส่งเท่านั้น + สอบข้อเขียน + สอบขับรถ";
        }
    }
    let checklistHTML = "";
    docs.forEach((d, idx) => {
        checklistHTML += `<div class="check-item" onclick="document.getElementById('chk-${idx}').click()"><input type="checkbox" class="doc-check" id="chk-${idx}" onchange="checkChecklist()" onclick="event.stopPropagation()"><label>${d}</label></div>`;
    });
    const resultHTML = `
        <div class="checklist-card">
            <strong style="font-size:22px;">${type}</strong><br>
            <div style="background:#e8f0fe; color:#1a73e8; padding:12px; border-radius:8px; margin-top:10px; font-weight:bold;">💡 ${note}</div>
            <hr style="margin:15px 0; border:0; border-top:1px solid #eee;">
            ${checklistHTML}
            <button id="btnPrintGuide" style="display:none;" onclick="printLicenseNote('${type}', '${note}', '${docs.join('\\n')}'); setTimeout(() => { backToHomeKeepPerson(); }, 6000);">🖨️ ปริ้นใบนำทาง</button>
        </div>`;
    displayResponse(resultHTML);

    if (isThai) {
        playAudioLink("https://dlt-transport.github.io/sound/กรุณาตรวจสอบเอกสารให้ครบถ้วน_เพื่อพิมพ์ใบนำทางครับ.wav");
    } else {
        speak("Please check all items to print your guide.");
    }
}

function checkChecklist() {
    updateInteractionTime();
    const checks = document.querySelectorAll('.doc-check');
    const printBtn = document.getElementById('btnPrintGuide');
    if (!printBtn) return;
    const allChecked = checks.length > 0 && Array.from(checks).every(c => c.checked);
    if (allChecked) { printBtn.classList.add('show-btn'); printBtn.style.setProperty('display', 'block', 'important'); }
    else { printBtn.classList.remove('show-btn'); printBtn.style.setProperty('display', 'none', 'important'); }
}

function updateInteractionTime() {
    lastSeenTime = Date.now();

    if (typeof walkAwayTimer !== 'undefined' && walkAwayTimer !== null) {
        clearTimeout(walkAwayTimer);
        walkAwayTimer = null;
        console.log("👆 [Touch] มีการสัมผัสหน้าจอ ยกเลิกการตัดจบ 20 วินาที");
    }

    if (!isLiffMode() && !isAtHome) restartIdleTimer();
}

document.addEventListener('mousedown', updateInteractionTime);
document.addEventListener('touchstart', updateInteractionTime, { passive: true });
document.addEventListener('scroll', updateInteractionTime, true);

async function logQuestionToSheet(userQuery) {
    if (!userQuery || !GAS_URL) return;
    try {
        const finalUrl = `${GAS_URL}?action=logOnly&query=${encodeURIComponent(userQuery)}`;
        await fetch(finalUrl, { mode: 'no-cors' });
    } catch (e) {}
}

// --- ระบบประมวลผลคำตอบ ---
function getResponse(userQuery) {
    if (!userQuery) return;
    if (!window.localDatabase) {
        displayResponse(window.currentLang === 'th'
            ? "กำลังโหลดฐานข้อมูลสักครู่ กรุณาลองอีกครั้งครับ..."
            : "Loading database, please try again in a moment...");
        return;
    }

    lastAskedQuestion = userQuery;
    const fbContainer = document.getElementById('feedback-container');
    if (fbContainer) fbContainer.innerHTML = "";

    logQuestionToSheet(userQuery);
    stopAllSpeech();

    isAtHome = false;
    window.hasGreeted = true;
    updateInteractionTime();
    window.isBusy = true;
    updateLottie('thinking');

    const query = userQuery.toLowerCase().trim().replace(/[?？!！]/g, "");

    const isLicense = query.includes("ใบขับขี่") || query.includes("license");
    const isRenew = query.includes("ต่อ") || query.includes("renew");

    if (!isLiffMode() && isLicense && isRenew && !query.includes("ชั่วคราว") && !query.includes("5 ปี")) {
        forceStopAllMic();
        const askMsg = (window.currentLang === 'th') ? "ใบขับขี่ของท่านเป็นแบบชั่วคราว หรือแบบ 5 ปีครับ?" : "Is it Temporary or 5-year?";
        displayResponse(askMsg);

        if (window.currentLang === 'th') {
            playAudioLink("https://dlt-transport.github.io/sound/ใบขับขี่ของท่านเป็นแบบชั่วคราวหรือแบบ5ปีครับ.wav", () => {
                window.isBusy = false;
            });
        } else {
            speak(askMsg, () => { window.isBusy = false; });
        }

        renderOptionButtons([
            { th: "แบบชั่วคราว (2 ปี)", en: "Temporary (2 years)", s_th: "ต่อใบขับขี่ชั่วคราว", s_en: "renew temporary license", action: () => { forceStopAllMic(); startLicenseCheck("แบบชั่วคราว (2 ปี)"); } },
            { th: "แบบ 5 ปี", en: "5-year type", s_th: "ต่อใบขับขี่ 5 ปี เป็น 5 ปี", s_en: "renew 5 year license", action: () => { forceStopAllMic(); startLicenseCheck("แบบ 5 ปี"); } }
        ]);
        return;
    }

    try {
        let bestMatch = { answer: "", score: 0, type: "" };
        let exactMatchFound = false;

        for (const sheetName of Object.keys(window.localDatabase)) {
            if (["Lottie_State", "Config", "FAQ", "Feedback", "Festival"].includes(sheetName)) continue;
            for (const item of window.localDatabase[sheetName]) {
                const rawKeys = item[0] ? item[0].toString().toLowerCase() : "";
                if (!rawKeys) continue;
                const keyList = rawKeys.split(/[,|\n]/).map(k => k.trim()).filter(k => k !== "");
                let ans = window.currentLang === 'th' ? (item[1] || "") : (item[2] || item[1]);

                for (const key of keyList) {
                    const lowerKey = key.toLowerCase();
                    if (query === lowerKey) {
                        bestMatch = { answer: ans, score: 100, type: "exact" };
                        exactMatchFound = true;
                        break;
                    }
                    if (!exactMatchFound && query.includes(lowerKey) && lowerKey.length > 2) {
                        let score = (lowerKey.length / query.length) * 10;
                        if (score > bestMatch.score) bestMatch = { answer: ans, score, type: "substring" };
                    }
                    if (!exactMatchFound) {
                        let simScore = calculateSimilarity(query, lowerKey) * 5;
                        if (simScore > bestMatch.score) bestMatch = { answer: ans, score: simScore, type: "similarity" };
                    }
                }
                if (exactMatchFound) break;
            }
            if (exactMatchFound) break;
        }

        const SUBSTRING_THRESHOLD = 2.0;
        const SIMILARITY_THRESHOLD = 3.5;
        const isGoodMatch = exactMatchFound ||
            (bestMatch.type === "substring" && bestMatch.score >= SUBSTRING_THRESHOLD) ||
            (bestMatch.type === "similarity" && bestMatch.score >= SIMILARITY_THRESHOLD);

        if (isGoodMatch && bestMatch.answer !== "") {
            displayResponse(bestMatch.answer);
            const scrollZone = document.querySelector('.scroll-zone');
            if (scrollZone && isLiffMode()) scrollZone.scrollTo({ top: 0, behavior: 'smooth' });

            if (isLiffMode()) renderFeedbackButtons();

            speak(bestMatch.answer, () => {
                window.isBusy = false;
                if (!isLiffMode()) renderFeedbackButtons();
            });
        } else {
            const noDataMsg = window.currentLang === 'th'
                ? "ขออภัยครับ น้องหาข้อมูลไม่พบ กรุณาติดต่อเจ้าหน้าที่นะครับ"
                : "No info found.";
            displayResponse(noDataMsg);

            // 🟢 ตู้คีออสก์ใช้ไฟล์ .wav เดิม / โหมด LIFF ให้อ่านจากข้อความผ่าน speak() เป็นโทนเสียงเดียวกันทั้งหมด
            if (!isLiffMode() && window.currentLang === 'th') {
                playAudioLink("https://dlt-transport.github.io/sound/ขออภัยครับ_น้องหาข้อมูลไม่พบ_กรุณาติดต่อเจ้าหน้าที่นะครับ.wav", () => {
                    window.isBusy = false;
                    setTimeout(renderFAQButtons, 1000);
                });
            } else {
                speak(noDataMsg, () => {
                    window.isBusy = false;
                    if (!isLiffMode()) setTimeout(renderFAQButtons, 1000);
                });
            }
        }
    } catch (err) {
        console.error("Error in getResponse:", err);
        window.isBusy = false;
        updateLottie('idle');
    }
}

function processQuery(query) {
    stopAllSpeech();

    const inputField = document.getElementById('userInput');
    if (inputField) inputField.value = '';

    const respBox = document.getElementById('response-text');
    if (respBox) respBox.innerText = (window.currentLang === 'th') ? "กำลังค้นหา..." : "Searching...";

    getResponse(query);
}

// --- ระบบเสียง TTS (เว้นวรรคธรรมชาติ + เรท 1.08 ใน LIFF + อ่านต่อเนื่องไม่ตัดท่อน) ---

function cleanTextForSpeech(text) {
    return text
        .replace(/<[^>]*>/gm, '')
        .replace(/[*#_]/g, '')
        .replace(/\-\-+/g, '')
        .replace(/(\d{1,2})\.(\d{2})\s*น\.?\s*[-–]\s*(\d{1,2})\.(\d{2})\s*น\.?/g, (match, h1, m1, h2, m2) => {
            const start = parseInt(m1) === 0 ? `เวลา ${parseInt(h1)} นาฬิกา` : `เวลา ${parseInt(h1)} นาฬิกา ${parseInt(m1)} นาที`;
            const end   = parseInt(m2) === 0 ? `${parseInt(h2)} นาฬิกา` : `${parseInt(h2)} นาฬิกา ${parseInt(m2)} นาที`;
            return `${start} ถึง ${end}`;
        })
        .replace(/(\d{1,2})\.00\s*น\.?/g, (match, h) => `เวลา ${parseInt(h)} นาฬิกา`)
        .replace(/(\d{1,2})\.(\d{2})\s*น\.?/g, (match, h, m) => `เวลา ${parseInt(h)} นาฬิกา ${parseInt(m)} นาที`)
        .replace(/เวลา\s*เวลา/g, 'เวลา')
        .replace(/(\d+)\s*-\s*(\d+)\s*(ปี|เดือน|วัน|ชั่วโมง|นาที)/g, '$1 ถึง $2 $3')
        .replace(/พ\.ร\.บ\./g, 'พระราชบัญญัติ')
        .replace(/ตรอ\./g, 'ตรอ')
        .replace(/ขส\.บ\.\d+/g, 'เอกสารขนส่ง')
        .replace(/DLT/gi, 'ดีแอลที')
        .replace(/Smart Queue/gi, 'สมาร์ทคิว')
        .replace(/e-Learning/gi, 'อีเลิร์นนิ่ง')
        .replace(/LPG|CNG|NGV/g, match => match.split('').join(' '))
        .replace(/(\d+)\s*ชม\./g, '$1 ชั่วโมง')
        .replace(/(\d+)\s*ชม\b/g, '$1 ชั่วโมง')
        .replace(/(\d+)\s*วันทำการ/g, '$1 วันทำการ')
        .replace(/(\d+)\s*ปี\b/g, '$1 ปี')
        .replace(/(\d+)\s*เดือน\b/g, '$1 เดือน')
        .replace(/รย\.(\d+)/g, 'รย $1')
        .replace(/บ\.(\d+)/g, 'บ $1')
        .replace(/ท\.(\d+)/g, 'ท $1')
        // 🟢 แปลงเลขข้อต้นบรรทัด (รองรับทั้ง "1.บัตร" และ "1. บัตร") เป็น "ข้อ 1 " แล้วลบจุดออก ไม่ให้หยุดหลังเลขข้อ
        .replace(/(^|\n)\s*(\d+)\.\s*/g, '$1ข้อ $2 ')
        // 🟢 ลบขีดหัวข้อย่อยต้นบรรทัด
        .replace(/(^|\n)\s*[-•]\s*/g, '$1')
        // 🟢 เปลี่ยนโคลอน เครื่องหมายทับ และการขึ้นบรรทัดใหม่ เป็นลูกน้ำ เพื่อให้หยุดเว้นจังหวะก่อนขึ้นหัวข้อใหม่
        .replace(/\s*:\s*/g, ', ')
        .replace(/\s*\/\s*/g, ', ')
        .replace(/[()[\]]/g, ' ')
        .replace(/\s*\n+\s*/g, ', ')
        .replace(/,\s*,+/g, ', ')
        .replace(/\s{2,}/g, ' ')
        .replace(/^[\s,]+|[\s,]+$/g, '');
}

function speak(text, callback = null, isGreeting = false, retryCount = 0) {
    if (!text || window.isMuted) {
        window.isBusy = false;
        updateLottie('idle');
        if (callback) callback();
        return;
    }

    const isQueueMessage = text.includes("กรุณากดคิว") || text.includes("Please select");
    if (window.isQueueOpen && !isQueueMessage) return;

    // ตัดเสียงเดิมและไมค์ทิ้งทันทีทุกครั้งที่มีคำตอบใหม่ เพื่อไม่ให้เสียงวิ่งซ้อนกัน
    stopAllSpeech();
    forceStopAllMic();
    window.isBusy = true;

    const myGenId = window.speechGenerationId;
    const cleanText = cleanTextForSpeech(text);

    const finishSpeak = () => {
        if (myGenId !== window.speechGenerationId) return;
        window.isBusy = false;
        updateLottie('idle');
        if (callback) callback();
    };

    // 🟢 โหมด LINE LIFF: อ่านข้อความต่อเนื่องรวดเดียว โทนเสียงเดียวกันทั้งหมด ความเร็ว 1.08
    if (isLiffMode()) {
        if (typeof responsiveVoice !== 'undefined' && typeof responsiveVoice.speak === 'function') {
            try {
                const rvVoice = window.currentLang === 'th' ? 'Thai Female' : 'UK English Male';
                updateLottie('talking');
                responsiveVoice.speak(cleanText, rvVoice, {
                    rate: 1.08,
                    pitch: 1.0,
                    volume: 1.0,
                    onstart: () => {
                        if (myGenId === window.speechGenerationId) updateLottie('talking');
                    },
                    onend: finishSpeak,
                    onerror: finishSpeak
                });
            } catch (e) {
                finishSpeak();
            }
        } else {
            finishSpeak();
        }
        return;
    }

    // 🟢 โหมดปกติ (ตู้คีออสก์ / เบราว์เซอร์ปกติ): ใช้ speechSynthesis เดิมทั้งหมด ไม่แตะ ResponsiveVoice
    const hasNativeTTS = (typeof window.speechSynthesis !== 'undefined' && window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined');
    if (!hasNativeTTS) {
        finishSpeak();
        return;
    }

    let voices = [];
    try {
        voices = window.speechSynthesis.getVoices() || [];
    } catch (e) {
        voices = [];
    }

    if (voices.length === 0 && retryCount < 5) {
        console.warn("[TTS] Voices not loaded yet. Retrying in 100ms...");
        setTimeout(() => {
            if (myGenId === window.speechGenerationId) {
                speak(text, callback, isGreeting, retryCount + 1);
            }
        }, 100);
        return;
    }

    const msg = new SpeechSynthesisUtterance(cleanText);
    const targetLang = window.currentLang === 'th' ? 'th-TH' : 'en-US';
    msg.lang = targetLang;

    let selectedVoice =
        voices.find(v => v.name.includes('Pattara'))                                                          ||
        voices.find(v => v.name.includes('Premwadee'))                                                        ||
        voices.find(v => v.name.includes('Niwat'))                                                            ||
        voices.find(v => (v.name.includes('Neural') || v.name.includes('Natural')) && v.lang === targetLang)  ||
        voices.find(v => v.lang === targetLang);

    if (selectedVoice) {
        msg.voice = selectedVoice;
        console.log(`%c[TTS] 🎙️ Voice: ${selectedVoice.name}`, "color: #00b894; font-weight: bold;");
    }

    msg.rate   = 0.85;
    msg.pitch  = 1.1;
    msg.volume = 1.0;

    msg.onstart = () => {
        if (myGenId === window.speechGenerationId) updateLottie('talking');
    };

    msg.onend = () => {
        finishSpeak();
        if (myGenId !== window.speechGenerationId) return;

        if (window.audioEndTimer) clearTimeout(window.audioEndTimer);
        window.audioEndTimer = setTimeout(() => {
            if (myGenId !== window.speechGenerationId) return;
            if (window.isBusy || window.isAudioPlaying || window.isQueueOpen) return;

            if (isGreeting) {
                window.allowWakeWord = true;
                startWakeWord();
            } else {
                if (!window.isListening && window.hasGreeted && !isAtHome) {
                    console.log("🎤 [Auto] Safe Opening Mic...");
                    toggleListening();
                    if (window.micTimer) clearTimeout(window.micTimer);
                    window.micTimer = setTimeout(() => {
                        if (window.isListening && !window.isBusy && !window.isAudioPlaying && !window.isQueueOpen) {
                            forceStopAllMic();
                            window.allowWakeWord = true;
                            startWakeWord();
                        }
                    }, 6000);
                }
            }
        }, 1000);
    };

    msg.onerror = (e) => {
        console.error("TTS Error occurred:", e);
        finishSpeak();
    };

    try {
        window.speechSynthesis.speak(msg);
    } catch (e) {
        finishSpeak();
    }
}

function stopAllSpeech() {
    window.speechGenerationId = (window.speechGenerationId || 0) + 1;

    if (window.audioEndTimer) {
        clearTimeout(window.audioEndTimer);
        window.audioEndTimer = null;
    }
    if (speechSafetyTimeout) {
        clearTimeout(speechSafetyTimeout);
        speechSafetyTimeout = null;
    }

    safeCancelSpeechInternal();

    if (isLiffMode() && typeof responsiveVoice !== 'undefined') {
        try { responsiveVoice.cancel(); } catch (e) {}
    }

    if (window.currentAudio) {
        try {
            window.currentAudio.onplay = null;
            window.currentAudio.onended = null;
            window.currentAudio.onerror = null;
            window.currentAudio.pause();
            window.currentAudio.currentTime = 0;
            window.currentAudio.src = "";
        } catch (e) { console.warn("Audio stop error:", e); }
        window.currentAudio = null;
    }

    document.querySelectorAll('audio').forEach(a => {
        try { a.pause(); a.currentTime = 0; } catch (e) {}
    });

    window.isBusy = false;
    window.isAudioPlaying = false;
    window.isManualAborted = false;
    updateLottie('idle');
    console.log("🤫 [System] All speech and audio stopped.");
}

// --- Render UI ---

function renderFAQButtons() {
    const container = document.getElementById('faq-container');
    if (!container || !window.localDatabase || !window.localDatabase["FAQ"]) return;
    container.innerHTML = "";
    window.localDatabase["FAQ"].slice(1).forEach((row) => {
        const qText = (window.currentLang === 'th') ? row[0] : row[1];
        if (qText) {
            const btn = document.createElement('button');
            btn.className = 'faq-btn';
            btn.innerText = qText;
            btn.onclick = () => {
                unlockMobileAudio();
                stopAllSpeech();
                window.isBusy = false;
                getResponse(qText);
            };
            container.appendChild(btn);
        }
    });
}

function renderOptionButtons(options) {
    const container = document.getElementById('faq-container');
    if (!container) return;
    container.innerHTML = "";
    options.forEach(opt => {
        const btn = document.createElement('button');
        btn.className = 'faq-btn';
        if (opt.borderColor) {
            btn.style.borderLeft = `10px solid ${opt.borderColor}`;
            btn.style.borderTop = "1px solid #ddd";
            btn.style.borderRight = "1px solid #ddd";
            btn.style.borderBottom = "1px solid #ddd";
            btn.style.textAlign = "left";
            btn.style.paddingLeft = "15px";
        } else {
            btn.style.border = "2px solid #6c5ce7";
        }
        btn.innerText = (window.currentLang === 'th' ? opt.th : opt.en);
        btn.onclick = () => {
            unlockMobileAudio();
            stopAllSpeech();
            window.isBusy = false;
            if (opt.action) opt.action();
            else if (opt.s_th) getResponse(window.currentLang === 'th' ? opt.s_th : opt.s_en);
        };
        container.appendChild(btn);
    });
}

function calculateSimilarity(s1, s2) {
    let longer = s1.length < s2.length ? s2 : s1;
    let shorter = s1.length < s2.length ? s1 : s2;
    if (longer.length === 0) return 1.0;
    return (longer.length - editDistance(longer, shorter)) / longer.length;
}

function editDistance(s1, s2) {
    let costs = [];
    for (let i = 0; i <= s1.length; i++) {
        let lastValue = i;
        for (let j = 0; j <= s2.length; j++) {
            if (i === 0) costs[j] = j;
            else if (j > 0) {
                let newVal = costs[j - 1];
                if (s1.charAt(i - 1) !== s2.charAt(j - 1)) newVal = Math.min(Math.min(newVal, lastValue), costs[j]) + 1;
                costs[j - 1] = lastValue;
                lastValue = newVal;
            }
        }
        if (i > 0) costs[s2.length] = lastValue;
    }
    return costs[s2.length];
}

function updateLottie(state) {
    const player = document.getElementById('lottie-canvas');
    if (!player || typeof player.load !== 'function') return;
    const assets = {
        'idle': 'https://lottie.host/568e8594-a319-4491-bf10-a0f5c012fc76/6S3urqybG5.json',
        'thinking': 'https://lottie.host/e742c203-f211-4521-a5aa-96cd5248d4b8/CKCd2cqmGj.json',
        'talking': 'https://lottie.host/79a24a65-7d74-4ff7-8ac5-bb3eeaa49073/4BES9eWBuE.json'
    };
    try { player.load(assets[state]); } catch (e) {}
}

function displayResponse(text) {
    const responseEl = document.getElementById('response-text');
    if (responseEl) responseEl.innerHTML = text.replace(/\n/g, '<br>');
}

// --- โหลด Database ---

async function initDatabase() {
    const progBar = document.getElementById('splash-progress-bar');
    const statusTxt = document.getElementById('splash-status-text');

    if (isLiffMode()) {
        initSpeechRecognition();
        const cachedDb = loadDatabaseFromCache();

        if (cachedDb) {
            window.localDatabase = cachedDb;
            completeLoading();
        } else {
            if (progBar) progBar.style.width = '55%';
            if (statusTxt) statusTxt.innerText = 'กำลังโหลดข้อมูลบริการ...';
        }

        try {
            const res = await fetch(GAS_URL);
            const json = await res.json();
            if (json.database) {
                window.localDatabase = json.database;
                saveDatabaseToCache(json.database);
                dbRetryCount = 0;
                if (!cachedDb) {
                    completeLoading();
                } else {
                    renderFAQButtons();
                    if (typeof applyFestivalThemeFromSheet === 'function') applyFestivalThemeFromSheet();
                }
            } else {
                throw new Error("No database in response");
            }
        } catch (e) {
            if (!cachedDb) {
                dbRetryCount++;
                console.error(`❌ [LIFF Database] Retry ${dbRetryCount}/${DB_MAX_RETRIES}...`);
                if (dbRetryCount < DB_MAX_RETRIES) {
                    setTimeout(initDatabase, 2000);
                } else {
                    completeLoading();
                    displayResponse(window.currentLang === 'th'
                        ? "⚠️ โหลดข้อมูลไม่สำเร็จ กรุณาปิดแล้วเปิดใหม่อีกครั้งครับ"
                        : "⚠️ Failed to load data. Please reopen.");
                }
            }
        }
        return;
    }

    let currentWidth = 0;

    if (dbRetryCount >= DB_MAX_RETRIES) {
        console.error(`❌ [Database] โหลดล้มเหลวหลังจากลอง ${DB_MAX_RETRIES} ครั้ง`);
        if (statusTxt) statusTxt.innerText = '⚠️ โหลดข้อมูลไม่สำเร็จ กรุณารีเฟรชหน้าเว็บ';
        if (progBar) { progBar.style.width = '100%'; progBar.style.background = '#e74c3c'; }
        return;
    }

    dbRetryCount++;

    const progressInterval = setInterval(() => {
        if (currentWidth < 90) {
            currentWidth += Math.random() * 3;
            if (progBar) progBar.style.width = currentWidth + '%';
        }
    }, 200);

    try {
        const res = await fetch(GAS_URL);
        const json = await res.json();
        if (json.database) {
            window.localDatabase = json.database;
            saveDatabaseToCache(json.database);
            dbRetryCount = 0;
            clearInterval(progressInterval);
            if (progBar) progBar.style.width = '100%';
            setTimeout(completeLoading, 600);
        } else {
            throw new Error("No database in response");
        }
    } catch (e) {
        clearInterval(progressInterval);
        console.error(`❌ [Database] Retry ${dbRetryCount}/${DB_MAX_RETRIES}...`);
        if (statusTxt) statusTxt.innerText = `⚠️ กำลังลองใหม่... (${dbRetryCount}/${DB_MAX_RETRIES})`;
        setTimeout(initDatabase, 3000);
    }
}

async function initCamera() {
    if (isLiffMode()) return;
    try {
        video = document.getElementById('video');
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: 640, height: 480 } });
        if (video) {
            video.srcObject = stream;
            video.onloadedmetadata = () => { video.play(); loadFaceModels(); };
        }
    } catch (err) { console.error("❌ Camera Error"); }
}

document.addEventListener('visibilitychange', () => {
    if (document.hidden) { stopAllSpeech(); forceStopAllMic(); }
});

window.addEventListener('beforeunload', () => { stopAllSpeech(); forceStopAllMic(); });

document.addEventListener('DOMContentLoaded', initDatabase);

if (typeof speechSynthesis !== 'undefined' && speechSynthesis.onvoiceschanged !== undefined) {
    speechSynthesis.onvoiceschanged = () => {
        const voices = speechSynthesis.getVoices();
        console.log(`%c[System] 🎤 TTS Voices Loaded: ${voices.length} voices available.`, "color: #fdcb6e; font-weight: bold;");
        const thVoice = voices.find(v => v.lang === 'th-TH');
        if (thVoice) console.log(`%c[System] ✅ Thai Voice Ready: ${thVoice.name}`, "color: #00b894;");
    };
}

// --- Feedback ---

function renderFeedbackButtons() {
    const container = document.getElementById('feedback-container');
    if (!container) return;
    container.innerHTML = `
        <button class="feedback-btn btn-correct" onclick="submitFeedback('CORRECT')">✅ ถูกต้อง</button>
        <button class="feedback-btn btn-incorrect" onclick="submitFeedback('INCORRECT')">❌ ไม่ถูกต้อง</button>
    `;
}

async function submitFeedback(result) {
    const urlToCheck = `${GAS_URL}?action=feedback&query=${encodeURIComponent(lastAskedQuestion)}&result=${result}`;
    const container = document.getElementById('feedback-container');
    container.innerHTML = "กำลังส่ง...";
    try {
        await fetch(urlToCheck, { mode: 'no-cors' });
        container.innerHTML = "ขอบคุณที่ให้คำแนะนำครับ!";
    } catch (e) {
        console.error("ส่งพลาด:", e);
    }
}

// ==========================================
// 🎟️ ฟังก์ชันควบคุม Popup ระบบคิวงานตรวจสภาพรถ (ฉบับป้องกันเสียงตีกันและป้องกันทักซ้ำ)
// ==========================================
function openQueueModal() {
    const modal = document.getElementById('queueModal');
    if (modal) {
        isAtHome = false;
        window.hasGreeted = true;
        if (personInFrameTime === null) personInFrameTime = Date.now();
        window.isQueueOpen = true;

        if (window.queueAudioDelayTimer) clearTimeout(window.queueAudioDelayTimer);
        stopAllSpeech();
        if (typeof forceStopAllMic === 'function') forceStopAllMic();

        const vipAudio = document.getElementById('vipGreetingSound');
        if (vipAudio) {
            vipAudio.pause();
            vipAudio.currentTime = 0;
        }

        window.isBusy = true;

        modal.style.display = 'flex';
        updateInteractionTime();

        const msg = window.currentLang === 'th' ? "กรุณากดคิวเลือกประเภทงานบริการ หรือสแกนคิวอาร์โค้ดเพื่อรับแจ้งคิวออนไลน์ได้เลยครับ" : "Please select a service to get your queue ticket.";

        window.queueAudioDelayTimer = setTimeout(() => {
            if (!window.isQueueOpen) return;
            if (window.currentLang === 'th') {
                playAudioLink("https://dlt-transport.github.io/sound/กรุณากดคิวเลือกประเภทงานบริการ_หรือสแกนคิวอาร์โค้ดเพื่อรับแจ้งคิวออนไลน์ได้เลยครับ.wav", () => {
                    window.isBusy = false;
                });
            } else {
                if (typeof speak === 'function') {
                    speak(msg, () => {
                        window.isBusy = false;
                    });
                }
            }
        }, 120);
    }
}

function closeQueueModal() {
    const modal = document.getElementById('queueModal');
    if (modal) {
        modal.style.display = 'none';

        if (window.queueAudioDelayTimer) clearTimeout(window.queueAudioDelayTimer);
        stopAllSpeech();

        window.isQueueOpen = false;
        isAtHome = false;
        window.hasGreeted = true;
        if (personInFrameTime === null) personInFrameTime = Date.now();
        window.isBusy = true;

        updateInteractionTime();

        const msg = window.currentLang === 'th' ? "มีอะไรให้น้องนำทางช่วยเหลือเพิ่มเติมไหมครับ" : "Is there anything else I can help you with?";
        displayResponse(msg);

        window.queueAudioDelayTimer = setTimeout(() => {
            if (window.isQueueOpen) return;
            if (window.currentLang === 'th') {
                playAudioLink("https://dlt-transport.github.io/sound/มีอะไรให้ช่วยไหมครับ.wav", () => {
                    window.isBusy = false;
                    window.allowWakeWord = true;
                    if (typeof startWakeWord === 'function') startWakeWord();
                });
            } else {
                if (typeof speak === 'function') {
                    speak(msg, () => {
                        window.isBusy = false;
                        window.allowWakeWord = true;
                        if (typeof startWakeWord === 'function') startWakeWord();
                    });
                }
            }
        }, 120);
    }
}
