/**
 * 🚀 สมองกลน้องนำทาง - Ultimate Hybrid Version (v6.1 Sandbox Smart Intelligence)
 * + [KIOSK-PC] คงโครงสร้างและฟีเจอร์ฝั่งตู้คีออสก์ Windows เดิมครบ 100% (Face-API, WAV/MP3, WakeWord, คัดกรองใบขับขี่, คิว, ฟอร์ม, แปลการ์ด TH/EN)
 * + [MOBILE/TABLET & LIFF] ใช้เสียง ResponsiveVoice โทนเดียวทั้งทักทายและตอบคำถาม (แก้ปัญหาแท็บเล็ตไม่อ่านเสียง),
 *                          แยกความเร็วทักทายกับตอบคำถาม, อ่านต่อเนื่องเป็นก้อนเดียว และตัดคำว่า "ข้อ" ออกแล้ว
 * + [SMART v4.9] จำบริบท 3 นาที + ถามต่อข้ามเรื่อง (เช่น เปลี่ยนประเภทรถ/เปลี่ยนเป็นโอน) + ดักเงื่อนไข/คำปฏิเสธ + ปุ่มลัดบริการต่อยอด + Crowd-Learning
 */

function isLiffMode() {
    if (typeof window.IS_LIFF_MODE === 'boolean') return window.IS_LIFF_MODE;
    const params = new URLSearchParams(window.location.search);
    return (params.get('mode') === 'liff') || /Line\//i.test(navigator.userAgent);
}

// 🟢 ตรวจจับมือถือ/แท็บเล็ต (รวมแท็บเล็ต Android/iPad ที่เปิดโหมดเดสก์ท็อป) โดยแยกตู้คีออสก์ Windows ออกชัดเจน
function isMobileOrTabletDevice() {
    const ua = navigator.userAgent || '';
    if (/Windows/i.test(ua)) return false;
    return /Android|iPhone|iPad|iPod|HarmonyOS/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh|Linux/i.test(ua));
}

// =========================================================================
// 🎛️ แผงตั้งค่าโทนเสียงและความเร็ว (ปรับจุดเดียวด้านบนนี้ได้เลย)
// - 'responsive_only' = ใช้เสียง ResponsiveVoice โทนเดียวกันทั้งทักทายและตอบคำถาม (แนะนำสำหรับมือถือ/แท็บเล็ต)
// - 'native_first'    = ลองเสียงในเครื่องก่อน แล้วสำรองด้วย ResponsiveVoice อัตโนมัติ
// =========================================================================
const LIFF_TTS_MODE              = 'responsive_only';
const MOBILE_BROWSER_USE_RV      = true; // 🟢 true = แท็บเล็ต/มือถือที่เปิดใน Chrome ก็ใช้เสียง ResponsiveVoice ด้วย

// ✏️ 1) ความเร็ว & โทนเสียง "ตอนทักทาย"
const LIFF_GREETING_RV_RATE      = 0.95; // 0.95 - 1.05 กำลังดี ไม่รัว
const LIFF_GREETING_RV_PITCH     = 1.00;
const LIFF_GREETING_NATIVE_RATE  = 0.96;
const LIFF_GREETING_NATIVE_PITCH = 0.95;

// ✏️ 2) ความเร็ว & โทนเสียง "ตอนอ่านคำตอบ"
const LIFF_ANSWER_RV_RATE        = 1.12; // กระชับ ฟังชัด ไม่รัว
const LIFF_ANSWER_RV_PITCH       = 1.00;
const LIFF_ANSWER_NATIVE_RATE    = 1.08;
const LIFF_ANSWER_NATIVE_PITCH   = 0.98;

function shouldUseMobileTTS() {
    return isLiffMode() || (MOBILE_BROWSER_USE_RV && isMobileOrTabletDevice());
}

window.speechGenerationId = 0;
window._micBlockUntil = 0;
window.micNeedsReinit = false;
window.hasSubmittedCurrentMic = false;
window.liffMicMaxTimer = null;
window.liffNativeStartTimer = null;
window.liffNativeSpeakDelayTimer = null;
window.liffNativeTtsStatus = 'unknown'; // 'unknown' | 'ok' | 'failed'
window._lastSpeechCancelTime = 0;
window._lockedLiffVoice = { th: null, en: null };
window._currentUtterance = null;
window.hasLiffGreeted = false;
window._smartFullAnswer = "";
window._smartSuggestions = [];
window._smartContext = null; // 🧠 ความจำระยะสั้นของหัวข้อที่กำลังคุยอยู่
window._lastMatchMeta = null; // 🧠 เก็บข้อมูลหัวข้อล่าสุดที่ตอบไป เพื่อส่งพร้อมโหวตให้ระบบเรียนรู้
const SMART_CONTEXT_TTL_MS = 3 * 60 * 1000; // จำหัวข้อต่อเนื่องไว้ 3 นาที

function markSpeechEndedCooldown(ms = 1200) {
    window._micBlockUntil = Math.max(window._micBlockUntil || 0, Date.now() + ms);
}

function isSystemSpeakingNow() {
    const nativeSpeaking = (
        typeof window.speechSynthesis !== 'undefined' &&
        window.speechSynthesis &&
        (window.speechSynthesis.speaking || window.speechSynthesis.pending)
    );
    const rvSpeaking = (
        typeof responsiveVoice !== 'undefined' &&
        typeof responsiveVoice.isPlaying === 'function' &&
        responsiveVoice.isPlaying()
    );
    const audioElPlaying = !!(window.currentAudio && !window.currentAudio.paused);
    const inCooldown = Date.now() < (window._micBlockUntil || 0);
    return !!(
        window.isBusy ||
        window.isAudioPlaying ||
        window.isManualAborted ||
        nativeSpeaking ||
        rvSpeaking ||
        audioElPlaying ||
        inCooldown
    );
}

function clearLiffMicMaxTimer() {
    if (window.liffMicMaxTimer) {
        clearTimeout(window.liffMicMaxTimer);
        window.liffMicMaxTimer = null;
    }
}

function clearLiffNativeStartTimer() {
    if (window.liffNativeStartTimer) {
        clearTimeout(window.liffNativeStartTimer);
        window.liffNativeStartTimer = null;
    }
    if (window.liffNativeSpeakDelayTimer) {
        clearTimeout(window.liffNativeSpeakDelayTimer);
        window.liffNativeSpeakDelayTimer = null;
    }
}

function safeCancelSpeechInternal() {
    try {
        if (typeof window.speechSynthesis !== 'undefined' && window.speechSynthesis && typeof window.speechSynthesis.cancel === 'function') {
            if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
                window.speechSynthesis.cancel();
                window._lastSpeechCancelTime = Date.now();
            }
        }
    } catch (e) {}
}

// 🟢 ปลดล็อกสิทธิ์คลิกสำหรับมือถือ/แท็บเล็ต (ไม่เรียก responsiveVoice.speak("") เพื่อไม่ให้เด้งป๊อปอัป ALLOW)
function unlockMobileAudio() {
    if (!shouldUseMobileTTS()) return;
    try {
        if (typeof responsiveVoice !== 'undefined' && typeof responsiveVoice.clickEvent === 'function') {
            responsiveVoice.clickEvent();
        }
    } catch (e) {}
}

const DB_CACHE_KEY = 'nongnamtang_db_cache_v5';

function loadDatabaseFromCache() {
    try {
        localStorage.removeItem('nongnamtang_db_cache_v1');
        localStorage.removeItem('nongnamtang_db_cache_v2');
        localStorage.removeItem('nongnamtang_db_cache_v3');
        localStorage.removeItem('nongnamtang_db_cache_v4');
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

// ตัวแปรส่วนใบหน้า (ใช้เฉพาะฝั่งตู้คีออสก์)
window.detectedGender = 'male';
window.detectedGenderProbability = 0;
window.detectedAge = null;

window.seenFaceDescriptors = [];
const FACE_MATCH_THRESHOLD = 0.45;

let isAtHome = true;
const GAS_URL = "https://script.google.com/macros/s/AKfycbycksNLQnAvB6k0VKGoffG2imIfeYATcZRqztcKzYC274UpOVQtBmYnMI-SBAXiI_0deQ/exec";

const GECC_LOG_URL = "https://script.google.com/macros/s/AKfycbyALfhcNgQmeUwZBphWGV_G0ug6iGkRA5zeVeULqIXeJ8a36ywe60wAvEGHpCmFbl779w/exec";
const OFFICE_CODE = 'PHAYAK'; // 🟢 พยัคฆภูมิพิสัยใช้ 'PHAYAK' | ถ้านำไปใช้ฝั่งด่านซ้ายเปลี่ยนบรรทัดนี้เป็น 'DANSAI'
window._lastInputMethod = 'TEXT';
window._geccLogCooldown = {};

function sendGeccLog(system, channel, serviceType, subDetail = '', inputMethod = 'AUTO', status = 'SUCCESS', officeOverride = '') {
    if (!GECC_LOG_URL) return;
    try {
        const cleanDetail = String(subDetail || '').slice(0, 120);
        const targetOffice = officeOverride || OFFICE_CODE || 'PHAYAK';
        const dedupKey = `${targetOffice}|${system}|${channel}|${serviceType}|${cleanDetail}`;
        const now = Date.now();

        // 🛑 กันกดปุ่มเดิมซ้ำถี่ ๆ ภายใน 10 วินาที (ไม่บล็อกกรณี ERROR)
        if (status !== 'ERROR' && window._geccLogCooldown[dedupKey] && (now - window._geccLogCooldown[dedupKey]) < 10000) {
            return;
        }
        window._geccLogCooldown[dedupKey] = now;

        const params = new URLSearchParams({
            action: 'log',
            office: targetOffice,
            system: system,
            channel: channel,
            serviceType: serviceType,
            subDetail: cleanDetail,
            lang: (window.currentLang || 'th').toUpperCase(),
            inputMethod: inputMethod,
            status: status
        });
        fetch(`${GECC_LOG_URL}?${params.toString()}`, { mode: 'no-cors', keepalive: true }).catch(() => {});
    } catch (e) {}
}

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

// =========================================================================
// 🧠 SMART LOCAL QA ENGINE (ทำงานฝั่ง Client 100% ฟรีตลอดไป)
// =========================================================================

const SMART_SYNONYM_RULES = [
    [/ตัวประกอบการ|ตอบประกอบการ/gi, 'ต่อประกอบการ'],
    [/จดใบประกอบการ|จดประกอบการ|ทำใบประกอบการใหม่|ทำประกอบการ|ทำใบประกอบการ|ใบประกอบการใหม่|ขอใบประกอบการใหม่|ขอประกอบการใหม่/gi, 'ขอประกอบการใหม่'],
    [/ประการขนส่ง/gi, 'ประกอบการขนส่ง'],
    [/ใส่หลังคา|ติดหลังคา|ต่อหลังคา/gi, 'เสริมหลังคา'],
    [/ใส่คอก|ติดคอก/gi, 'เสริมคอก'],
    [/ใบขับขี่รถบรรทุกสาธารณะ|รถบรรทุกสาธารณะ|ใบขับขี่สาธารณะ|ใบขับขี่รถสาธารณะ|ขับรถสาธารณะ|รถสาธารณะ/gi, 'ใบอนุญาตขับรถทุกประเภท'],
    [/(ใบขับขี่|รถบรรทุก|ทุกประเภท|ส่วนบุคคล|สาธารณะ|ขับรถ|ขนส่ง)\s*ท\.?\s*([1-4])(?!\d)/gi, '$1 ท$2'],
    [/(ใบขับขี่|รถบรรทุก|ทุกประเภท|ส่วนบุคคล|สาธารณะ|ขับรถ|ขนส่ง)\s*บ\.?\s*([1-4])(?!\d)/gi, '$1 บ.$2'],
    [/(^|\s)ท\.?\s*([1-4])(?!\d)/gi, '$1ท$2'],
    [/(^|\s)บ\.?\s*([1-4])(?!\d)/gi, '$1บ.$2'],
    [/ม\.?\s*(79|89)/gi, 'ม.$1'],
    [/เฮ็ดใบขับขี่/gi, 'ทำใบขับขี่'],
    [/รถเครื่อง|มอไซค์|มอไซ|มอเตอร์ไซค์|มอเตอร์ไซ|จยย\.?/gi, 'รถจักรยานยนต์'],
    [/ป้ายเฮี่ย|ป้ายหล่น|ป้ายทะเบียนหาย/gi, 'แผ่นป้ายทะเบียนสูญหาย'],
    [/พรบ\.?|พ\.ร\.บ\.?/gi, 'พ.ร.บ.'],
    [/เล่มรถ|เล่มทะเบียน|เล่มเขียว|เล่มฟ้า|สมุดทะเบียน/gi, 'สมุดคู่มือ'],
    [/แผ่นป้ายทะเบียน|ป้ายทะเบียน/gi, 'แผ่นป้ายทะเบียน'],
    [/ต่อป้ายวงกลม|ต่อป้ายสี่เหลี่ยม|ต่อทะเบียน|ต่อภาษีรถประจำปี/gi, 'ต่อภาษี'],
    [/แจ้งจอด|จอดไว้ไม่ได้ใช้|ไม่ใช้รถ/gi, 'แจ้งเลิกใช้รถ'],
    [/โอนมรดก|เจ้าของรถเสียชีวิต|เจ้าของเสียชีวิต|เจ้าของตาย/gi, 'โอนรถ มรดก'],
    [/ขาดต่อภาษี|ขาดต่อ/gi, 'ขาดอายุ'],
    [/ตรวจ\s*ตรอ\.?|เข้า\s*ตรอ\.?/gi, 'ตรวจสภาพรถ ตรอ.'],
    [/(ไม่)?(?:ชำระภาษี|เสียภาษี|จ่ายภาษี)/gi, (match, neg) => neg ? match : 'ต่อภาษี'],
    [/ทำหาย|หล่นหาย|หาย/gi, 'สูญหาย'],
    [/ขาด|พัง|หัก|ลอก|ลบเลือน/gi, 'ชำรุด'],
    [/2\s*ปี/gi, '2 ปี'],
    [/5\s*ปี/gi, '5 ปี'],
    [/รถสิบล้อ|รถหกล้อ|รถพ่วง|รถเทรลเลอร์/gi, 'รถบรรทุก'],
    [/\bgsm\b|\bcsm\b|\btssm\b|จีเอสเอ็ม|ซีเอสเอ็ม|ทีเอสเอ็ม/gi, 'tsm'],
    [/([่้๊๋])\1+/g, '$1']
];

const SMART_FILLERS = [
    'สวัสดีตอนเช้าครับ', 'สวัสดีตอนเที่ยงครับ', 'สวัสดีตอนบ่ายครับ', 'สวัสดีตอนเย็นครับ',
    'สวัสดีครับ', 'สวัสดีค่ะ', 'นะครับ', 'นะคะ', 'ครับ', 'ค่ะ', 'คะ',
    'หน่อย', 'ช่วยบอก', 'สอบถาม', 'ขอสอบถาม', 'ฉันมา', 'ผมมา', 'หนูมา', 'เรามา',
    'ฉันหมายถึง', 'ผมหมายถึง', 'อยากทราบว่า', 'อยากรู้ว่า', 'อยากจะ', 'ต้องการ', 'เรื่อง', 'เกี่ยวกับ'
];

const SMART_DOMAIN_CONCEPTS = [
    'ใบขับขี่', 'ใบอนุญาตขับรถ', 'ชั่วคราว', 'ตลอดชีพ', '2 ปี', '5 ปี', 'ชำรุด', 'สูญหาย',
    'รถบรรทุก', 'ขนส่ง', 'ส่วนบุคคล', 'ทุกประเภท', 'สาธารณะ', 'ท1', 'ท2', 'ท3', 'ท4', 'บ.1', 'บ.2', 'บ.3', 'บ.4',
    'ต่อภาษี', 'ภาษี', 'ออนไลน์', 'พ.ร.บ.', 'ตรอ.', 'ตรวจสภาพรถ', 'โอนรถ', 'โอนกรรมสิทธิ์', 'โอน', 'มรดก',
    'เสริมหลังคา', 'เสริมกระบะข้าง', 'เสริมคอก', 'แก้ไขลักษณะ', 'หลังคา', 'กระบะ',
    'แผ่นป้ายทะเบียน', 'สมุดคู่มือ', 'เปลี่ยนสี', 'เสริมแหนบ', 'เปลี่ยนเพลา', 'โหลดเตี้ย', 'ยกสูง',
    'เปลี่ยนเครื่อง', 'เชื้อเพลิง', 'แก๊ส', 'ม.79', 'ม.89', 'เลิกใช้รถ', 'ไม่เสียภาษี', 'ย้ายรถ', 'บอกเลิกสัญญา', 'ยกเลิกการจดทะเบียน',
    'ประกอบการ', 'บรรจุรถ', 'เพิ่มรถ', 'ถอนรถ', 'tsm', 'อบรม', 'จองคิว',
    'ใหม่', 'ต่อ', 'ขอ', 'ทำ', 'แจ้ง', 'เปลี่ยน', 'รถยนต์', 'รถจักรยานยนต์',
    'license', 'renew', 'renewal', 'lost', 'damaged', 'new', 'paper', 'document', 'apply',
    'transfer', 'ownership', 'tax', 'online', 'vehicle', 'car', 'truck', 'motorcycle', 'commercial',
    'plate', 'registration', 'book', 'color', 'engine', 'fuel', 'gas', 'modification',
    'canopy', 'roof', 'permit', 'business', 'training', 'schedule', 'queue', 'cancel', 'relocate',
    'สถานที่', 'ติดต่อ', 'เบอร์โทร', 'เวลาทำการ', 'เปิดกี่โมง', 'ปิดกี่โมง', 'ประเภท 1', 'ประเภท 2', 'tsmthai',
    'location', 'contact', 'phone', 'hours'
];

window._smartAltQuery = null;

function escapeHtmlSafe(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function normalizeSmartQuery(raw) {
    let s = String(raw || '').toLowerCase().trim();
    s = s.replace(/[?？!！,，"'`]/g, ' ');
    for (const filler of SMART_FILLERS) {
        s = s.split(filler).join(' ');
    }
    if (window.localDatabase && Array.isArray(window.localDatabase["Synonyms"])) {
        // เรียงคำยาวก่อนคำสั้น เพื่อกันคำสั้นไปทับส่วนหนึ่งของวลียาว
        const synRows = window.localDatabase["Synonyms"]
            .slice(1)
            .map(row => ({
                from: (row[0] || '').toString().trim().toLowerCase(),
                to: (row[1] || '').toString().trim().toLowerCase()
            }))
            .filter(r => r.from && r.to)
            .sort((a, b) => b.from.length - a.from.length);

        synRows.forEach(r => {
            if (s.includes(r.from)) {
                s = s.split(r.from).join(r.to);
            }
        });
    }
    for (const [pattern, replacement] of SMART_SYNONYM_RULES) {
        s = s.replace(pattern, replacement);
    }
    return s.replace(/\s+/g, ' ').trim();
}

function stripSmartQuestionSuffix(normQ) {
    return normQ
        .replace(/เปิดวันไหนบ้าง|เปิดวันไหน|วันไหนบ้าง|วันไหน|กี่โมง|เวลาเปิด|ใช้เวลากี่วัน|ใช้เวลากี่ชั่วโมง|ใช้เวลากี่ชม\.?|ทำกี่วัน|สอบกี่วัน|กี่วันได้|กี่วันเสร็จ|กี่วัน|กี่ชั่วโมง|กี่ชม\.?|นานไหม|อบรมได้ที่ไหน|อบรมที่ไหน|สมัครอบรมที่ไหน|ยื่นสมัครอบรมได้ที่ไหน|สมัครที่ไหน|ยื่นที่ไหน|ที่ไหนได้บ้าง|ดำเนินการที่ไหน|ที่ไหน|คืออะไร|หมายถึงอะไร|มีหน้าที่อะไรบ้าง|หน้าที่อะไรบ้าง|หน้าที่ทำอะไรบ้าง|ทำอะไรบ้าง|ต้องจองคิวไหม|จองคิวไหม|ต้องอบรมไหม|อบรมกี่ชั่วโมง|อบรมกี่ชม\.?|ใช้หลักฐานอะไรบ้าง|ใช้หลักฐานอะไร|หลักฐานอะไรบ้าง|หลักฐานอะไร|ใช้เอกสารอะไรบ้าง|ใช้เอกสารอะไร|เอกสารอะไรบ้าง|เอกสารอะไร|ต้องเตรียมอะไรบ้าง|เตรียมอะไรบ้าง|ใช้อะไรบ้าง|ใช้อะไร|กี่บาท|เท่าไหร่|ค่าธรรมเนียมเท่าไหร่|ขั้นตอนยังไง|ขั้นตอนทำยังไง|ขั้นตอนมีอะไรบ้าง|ทำยังไงบ้าง|ทำยังไง|ทำไง|เฮ็ดจั่งใด๋|เฮ็ดจั่งได๋|อย่างไร|คุณสมบัติมีอะไรบ้าง|อายุเท่าไหร่|กี่ปีขึ้นไป|ได้หรือไม่|ได้ไหม|บ้าง/g, ' ')
        .replace(/\b(what is|what|where|when|how|much|many|do|does|need|documents?|papers?|requirements?|fees?|cost|price|steps?|procedure|schedule|open|days?|time|queue|book|booking|qualifications?|age|training|expired|duties|responsibilities|role)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

// 🟢 ตรวจจับคำปฏิเสธ/ข้อยกเว้น/เงื่อนไขแทรก เช่น "ไม่ต้อง...", "ไม่ต่อ...", "มอบอำนาจ", "ไม่มีเล่ม", "ขาดเกิน 3 ปี"
function detectNegationAndCondition(rawQ) {
    const q = String(rawQ || '').toLowerCase();
    const negatedConcepts = new Set();

    const negMatches = q.match(/(?:ไม่ต้อง|ไม่ต่อ|ไม่ทำ|ไม่ขอ|ไม่ใช้|ไม่เอา|ยังไม่)\s*([ก-๙a-zA-Z0-9._-]{2,20})/g) || [];
    negMatches.forEach(m => {
        const cleanPart = normalizeSmartQuery(m.replace(/^(?:ไม่ต้อง|ไม่ต่อ|ไม่ทำ|ไม่ขอ|ไม่ใช้|ไม่เอา|ยังไม่)\s*/, ''));
        getSmartConcepts(cleanPart).forEach(c => negatedConcepts.add(c));
    });

    let conditionType = null;
    if (/เสียชีวิต|มรดก|ผู้จัดการมรดก|เจ้าของตาย/i.test(q)) conditionType = 'deceased';
    else if (/มอบอำนาจ|ผู้รับมอบอำนาจ|แทนเจ้าของ/i.test(q)) conditionType = 'proxy';
    else if (/ไม่มีเล่ม|สมุดหาย|เล่มหาย|ยังไม่ได้เล่ม/i.test(q)) conditionType = 'no_book';
    else if (/(?:ขาด|หมดอายุ)?เกิน\s*3\s*ปี|over\s*3\s*years/i.test(q) && !/ไม่เกิน\s*3\s*ปี/i.test(q)) conditionType = 'exp_over_3';
    else if (/(?:ขาด|หมดอายุ)?เกิน\s*1\s*ปี|1-3\s*years/i.test(q) && !/ไม่เกิน\s*1\s*ปี/i.test(q)) conditionType = 'exp_over_1';

    return { negatedConcepts, conditionType };
}

// 🟢 รองรับการจับหลายเจตนาย่อยพร้อมกันในคำถามเดียว (เช่น "เปิดวันไหนบ้าง ใช้เอกสารอะไร")
function detectSmartSubIntents(rawQ) {
    const q = String(rawQ || '').toLowerCase();
    if (/รายละเอียดทั้งหมด|ดูทั้งหมด|อธิบายทั้งหมด|ทั้งหมดเลย|full detail|all detail/i.test(q)) return ['full'];

    const found = [];
    if (/คืออะไร|หมายถึงอะไร|ย่อมาจาก|what is\b/i.test(q)) found.push('meaning');
    if (/หน้าที่|ทำอะไรบ้าง|บทบาท|รับผิดชอบ|duties|responsibilities/i.test(q)) found.push('duties');
    if (/ใช้อะไร|หลักฐาน|เอกสาร|เตรียมอะไร|เอาอะไรไป|มอบอำนาจ|ไม่มีเล่ม|paper|document|requirement/i.test(q)) found.push('docs');
    if (/หมดอายุ|ขาดเกิน|ขาดอายุ|เกิน\s*[1-3]\s*ปี|expired/i.test(q)) found.push('expired');
    if (/อบรมกี่|ต้องอบรม|อบรมออนไลน์|e-learning|อีเลิร์นนิ่ง|training/i.test(q)) found.push('training');
    if (/วันไหน|กี่โมง|เวลาเปิด|เปิดรับ|เปิดวัน|กี่คน|กี่วัน|กี่ชั่วโมง|กี่ชม\.?|ใช้เวลา|นานไหม|ระยะเวลา|ล่วงหน้า|when|schedule|open|how long/i.test(q)) found.push('schedule');
    if (/ที่ไหน|สาขาไหน|จังหวัดไหน|ทั่วประเทศ|where|location/i.test(q)) found.push('location');
    if (/จองคิว|walk.?in|วอล์คอิน|queue|book|appointment/i.test(q)) found.push('queue');
    if (/เงื่อนไข|รถแบบไหน|รถอะไรบ้าง|ได้หรือไม่|eligible|condition/i.test(q)) found.push('conditions');
    if (/กี่บาท|ค่าธรรมเนียม|ราคา|เท่าไหร่|ค่าปรับ|อากร|เสียเงิน|fee|cost|price|how much/i.test(q)) found.push('fee');
    if (/อายุเท่าไหร่|กี่ปีขึ้นไป|คุณสมบัติ|age|qualification|eligible/i.test(q)) found.push('qual');
    if (/ขั้นตอน|ทำยังไง|ทำไง|เฮ็ดจั่งใด๋|เฮ็ดจั่งได๋|อย่างไร|procedure|step|how to/i.test(q)) found.push('steps');

    return found;
}

function detectSmartSubIntent(rawQ) {
    const intents = detectSmartSubIntents(rawQ);
    return intents.length > 0 ? intents[0] : null;
}

function extractSingleSubIntent(lines, subIntent) {
    const matched = [];

    if (subIntent === 'meaning') {
        for (const l of lines) {
            if (/^(หน้าที่หลัก|บทบาทหน้าที่|การอบรม|หลักฐาน|เอกสาร|เงื่อนไข|ขั้นตอน|คุณสมบัติ|5 core duties|required|procedure|eligible)/i.test(l)) break;
            matched.push(l);
        }
    } else if (subIntent === 'duties') {
        let capture = false;
        for (const l of lines) {
            if (/หน้าที่หลัก|บทบาทหน้าที่|core duties|responsibilities/i.test(l)) {
                capture = true;
                matched.push(l);
                continue;
            }
            if (capture) {
                if (/^(การอบรม|หลักฐาน|เอกสาร|ขั้นตอน|transport safety manager|required|procedure)/i.test(l)) break;
                matched.push(l);
            }
        }
    } else if (subIntent === 'schedule') {
        for (let i = 0; i < lines.length; i++) {
            const l = lines[i];
            if (/เปิดรับ|เปิดอบรม|ทุกวัน|วันจันทร์|วันอังคาร|วันพุธ|วันพฤหัส|วันศุกร์|เวลา\s*\d|น\.|จำกัด|คนต่อวัน|ระยะเวลาดำเนินการ|ระยะเวลาอบรม|เดือนละครั้ง|ล่วงหน้าได้|วันทำการ|\d+\s*ชั่วโมง|24\s*ชั่วโมง|processing time|daily|monday|08:|09:|10:|business days|90 days|60 days|180 days|24\/7/i.test(l)) {
                if (!matched.includes(l)) matched.push(l);
                if (/^ระยะเวลาดำเนินการ\s*:?$/i.test(l) && lines[i + 1] && !matched.includes(lines[i + 1])) {
                    matched.push(lines[i + 1]);
                }
            }
        }
    } else if (subIntent === 'location') {
        for (const l of lines) {
            if (/สถานที่|ณ\s*สำนักงาน|ณ\s*ที่ทำการ|สาขาอำเภอพยัคฆภูมิพิสัย|เขตพื้นที่|ทั่วประเทศ|ที่รถนั้นจดทะเบียน|จะต้องรับที่สำนักงาน|ภูมิลำเนา|สำนักงานใหญ่|หน่วยงานฝึกอบรม|สถาบันที่กรมการขนส่ง|tsmthai|eservice\.dlt|licrenew\.dlt|emedcert\.dlt|vehicle tax plus|ตู้\s*kiosk|ไปรษณีย์|043-706-829|location|apply at|register and attend|jurisdiction|domicile|accredited|nationwide|any dlt|registered area|postal/i.test(l)) {
                matched.push(l);
            }
        }
    } else if (subIntent === 'conditions') {
        let capture = false;
        for (const l of lines) {
            if (/เงื่อนไข|eligible|conditions/i.test(l)) {
                capture = true;
                matched.push(l);
                continue;
            }
            if (capture) {
                if (/^(ขั้นตอน|หลักฐาน|เอกสาร|หมายเหตุ|procedure|required)/i.test(l)) break;
                matched.push(l);
            }
        }
    } else if (subIntent === 'queue') {
        for (const l of lines) {
            if (/จองคิว|smart queue|walk-in|เปิดรับ|จำกัด|queue|book/i.test(l)) {
                matched.push(l);
            }
        }
    } else if (subIntent === 'training') {
        for (const l of lines) {
            if (/อบรม|e-learning|training|ชั่วโมง|ชม\.|ข้อเขียน/i.test(l)) {
                matched.push(l);
            }
        }
    } else if (subIntent === 'expired') {
        let capture = false;
        for (const l of lines) {
            if (/หมายเหตุ|หมดอายุ|ขาดเกิน|expired/i.test(l)) {
                capture = true;
                matched.push(l);
                continue;
            }
            if (capture) {
                if (/^(ขั้นตอน|หลักฐาน|เอกสาร|procedure|required)/i.test(l)) break;
                matched.push(l);
            }
        }
    } else if (subIntent === 'docs') {
        let capture = false;
        for (const l of lines) {
            if (/หลักฐาน|เอกสาร|ใช้หลักฐาน|required documents|required registration/i.test(l)) {
                capture = true;
                matched.push(l);
                continue;
            }
            if (capture) {
                if (/^(ขั้นตอน|คุณสมบัติ|\*\*เปิดรับ|ระยะเวลา|หมายเหตุ|เงื่อนไข|procedure|applicant qualifications|total processing|important note)/i.test(l)) break;
                matched.push(l);
            }
        }
    } else if (subIntent === 'fee') {
        for (const l of lines) {
            if (/บาท|ค่าธรรมเนียม|ค่าคำขอ|อากร|ค่าปรับ|thb|fee|duty|fine/i.test(l)) matched.push(l);
        }
    } else if (subIntent === 'qual') {
        let capture = false;
        for (const l of lines) {
            if (/คุณสมบัติ|อายุไม่ต่ำกว่า|ผู้ขอต้องมีอายุ|applicant qualifications|age requirements/i.test(l)) {
                capture = true;
                matched.push(l);
                continue;
            }
            if (capture) {
                if (/^(ขั้นตอน|หลักฐาน|ระยะเวลา|procedure|total processing)/i.test(l)) break;
                matched.push(l);
            }
        }
    } else if (subIntent === 'steps') {
        let capture = false;
        for (const l of lines) {
            if (/ขั้นตอน|procedure/i.test(l)) {
                capture = true;
                matched.push(l);
                continue;
            }
            if (capture) {
                if (/^(หมายเหตุ|\*\*หมายเหตุ|important notes|total processing)/i.test(l)) break;
                matched.push(l);
            }
        }
    }

    return matched;
}

function extractFocusedAnswer(fullAnswer, subIntentOrList, conditionType = null) {
    if (!fullAnswer) return null;
    const lines = fullAnswer.split('\n').map(l => l.trim()).filter(l => l !== '');

    if (conditionType === 'deceased') {
        const decLines = lines.filter(l => /มรดก|เสียชีวิต|มรณบัตร|ผู้จัดการมรดก|ทายาท/i.test(l));
        if (decLines.length > 0) return decLines.slice(0, 8).join('\n');
    }
    if (conditionType === 'proxy') {
        const proxyLines = lines.filter(l => /มอบอำนาจ|หนังสือมอบอำนาจ|ผู้รับมอบอำนาจ|สำเนาบัตร/i.test(l));
        if (proxyLines.length > 0) return proxyLines.slice(0, 8).join('\n');
    }
    if (conditionType === 'no_book') {
        const bookLines = lines.filter(l => /สมุดคู่มือ|เล่ม|สูญหาย|ชำรุด/i.test(l));
        if (bookLines.length > 0) return bookLines.slice(0, 8).join('\n');
    }
    if (conditionType === 'exp_over_3') {
        const exp3Lines = lines.filter(l => /เกิน\s*3\s*ปี|ม\.79|over\s*3\s*years/i.test(l) && !/ไม่เกิน\s*3\s*ปี/i.test(l));
        if (exp3Lines.length > 0) return exp3Lines.slice(0, 6).join('\n');
    }
    if (conditionType === 'exp_over_1') {
        const exp1Lines = lines.filter(l => /เกิน\s*1\s*ปี|1-3\s*years/i.test(l) && !/ไม่เกิน\s*1\s*ปี/i.test(l));
        if (exp1Lines.length > 0) return exp1Lines.slice(0, 6).join('\n');
    }

    const intentList = Array.isArray(subIntentOrList)
        ? subIntentOrList
        : (subIntentOrList ? [subIntentOrList] : []);

    if (intentList.length === 0 || intentList.includes('full')) return null;

    const combined = [];
    for (const intent of intentList.slice(0, 2)) {
        const part = extractSingleSubIntent(lines, intent);
        for (const l of part) {
            if (!combined.includes(l)) combined.push(l);
        }
    }

    if (combined.length > 0 && combined.length < lines.length) {
        return combined.slice(0, 14).join('\n');
    }
    return null;
}

const SHOW_ANSWER_ACTION_CHIPS = false;

// 🟢 สร้างปุ่มลัดถามต่อ + ปุ่มเครื่องมือคัดกรอง/เช็กภาษี + ปุ่มบริการหน้าตู้
function buildQuickFollowUpChipsHtml(fullAnswer, currentSubIntent) {
    if (!SHOW_ANSWER_ACTION_CHIPS || !fullAnswer) return '';
    const isTh = window.currentLang === 'th';
    const currentSet = new Set(Array.isArray(currentSubIntent) ? currentSubIntent : (currentSubIntent ? [currentSubIntent] : []));

    const options = [
        { intent: 'fee',        label: isTh ? '💰 ค่าธรรมเนียม' : '💰 Fees',          q: isTh ? 'ค่าธรรมเนียมกี่บาท' : 'How much are the fees?' },
        { intent: 'duties',     label: isTh ? '📌 หน้าที่หลัก' : '📌 Core Duties',    q: isTh ? 'มีหน้าที่อะไรบ้าง' : 'What are the duties?' },
        { intent: 'docs',       label: isTh ? '📋 เอกสาร' : '📋 Documents',          q: isTh ? 'ใช้หลักฐานอะไรบ้าง' : 'What documents are required?' },
        { intent: 'steps',      label: isTh ? '🧭 ขั้นตอน' : '🧭 Steps',              q: isTh ? 'ขั้นตอนทำยังไง' : 'What is the procedure?' },
        { intent: 'schedule',   label: isTh ? '📅 วัน/เวลา' : '📅 Schedule',          q: isTh ? 'เปิดวันไหนบ้าง' : 'What is the schedule?' },
        { intent: 'location',   label: isTh ? '📍 สถานที่' : '📍 Where',              q: isTh ? 'ดำเนินการที่ไหน' : 'Where can I apply?' },
        { intent: 'conditions', label: isTh ? '✅ เงื่อนไข' : '✅ Conditions',         q: isTh ? 'เงื่อนไขมีอะไรบ้าง' : 'What are the conditions?' },
        { intent: 'expired',    label: isTh ? '⏳ กรณีขาดอายุ' : '⏳ Expired',        q: isTh ? 'กรณีหมดอายุ' : 'What if expired?' }
    ];

    const chips = [];
    for (const opt of options) {
        if (currentSet.has(opt.intent)) continue;
        if (extractFocusedAnswer(fullAnswer, opt.intent)) {
            chips.push(`<button type="button" onclick="askQuickFollowUp('${opt.q}')" style="padding:5px 11px; border-radius:16px; border:1px solid #a29bfe; background:#f8f7ff; color:#4834d4; font-family:'Sarabun',sans-serif; font-size:12px; font-weight:700; cursor:pointer;">${opt.label}</button>`);
        }
        if (chips.length >= 4) break;
    }

    // 🧮 ปุ่มลัดเปิดเครื่องมือเช็กภาษี / ตรอ. / ม.79 (ใช้ได้ทั้งตู้และ LIFF)
    if (/ต่อภาษี|ภาษีรถ|ม\.79|ตรอ\.|annual tax|vehicle tax/i.test(fullAnswer) && typeof startTaxChecker === 'function') {
        chips.push(`<button type="button" onclick="startTaxChecker()" style="padding:5px 11px; border-radius:16px; border:1px solid #0984e3; background:#eef7ff; color:#0984e3; font-family:'Sarabun',sans-serif; font-size:12px; font-weight:700; cursor:pointer;">${isTh ? '🧮 เช็กภาษี / ตรอ. / ม.79' : '🧮 Tax / Inspection Checker'}</button>`);
    }

    // 🟢 ปุ่มลัดแนะนำบริการหน้างาน (เฉพาะโหมดตู้คีออสก์)
    if (!isLiffMode()) {
        if (/ตรวจสภาพรถ|ฝ่ายตรวจสภาพ|งานตรวจสภาพ/i.test(fullAnswer) && typeof openQueueModal === 'function') {
            chips.push(`<button type="button" onclick="openQueueModal()" style="padding:5px 11px; border-radius:16px; border:1px solid #00b894; background:#e6fcf5; color:#087f5b; font-family:'Sarabun',sans-serif; font-size:12px; font-weight:700; cursor:pointer;">🎟️ รับบัตรคิวตรวจสภาพ</button>`);
        }
        if (/โอนรถ|โอนกรรมสิทธิ์|เปลี่ยนสีรถ|เสริมหลังคา|เสริมกระบะ|เสริมคอก|ดัดแปลงรถ|เปลี่ยนเครื่อง|แผ่นป้ายทะเบียน|สมุดคู่มือ|แจ้งเลิกใช้รถ|แจ้งย้ายรถ/i.test(fullAnswer) && typeof openFormServiceModal === 'function') {
            chips.push(`<button type="button" onclick="openFormServiceModal()" style="padding:5px 11px; border-radius:16px; border:1px solid #6c5ce7; background:#f3f0ff; color:#5f3dc4; font-family:'Sarabun',sans-serif; font-size:12px; font-weight:700; cursor:pointer;">✍️ กรอกแบบฟอร์มคำขอ</button>`);
        }
    }

    return chips.join('');
}

window._smartRelatedQuery = null;

function buildAltSuggestionHtml(altSuggestion) {
    window._smartAltQuery = altSuggestion || null;
    if (!altSuggestion) return '';
    const isTh = window.currentLang === 'th';
    const prefix = isTh ? 'หรือท่านหมายถึง:' : 'Did you mean:';
    return `<div style="margin-top:8px; padding-top:8px; border-top:1px dashed #e0e0f5; display:flex; align-items:center; flex-wrap:wrap; gap:6px; font-size:12px; color:#636e72;">
        <span>${prefix}</span>
        <button type="button" onclick="pickSmartAltSuggestion()" style="padding:4px 10px; border-radius:14px; border:1px solid #fdcb6e; background:#fff9e6; color:#b7791f; font-family:'Sarabun',sans-serif; font-size:12px; font-weight:700; cursor:pointer;">💡 ${escapeHtmlSafe(altSuggestion)}</button>
    </div>`;
}

function buildRelatedTopicHtml(relatedTopic) {
    window._smartRelatedQuery = relatedTopic || null;
    if (!relatedTopic) return '';
    const isTh = window.currentLang === 'th';
    const prefix = isTh ? '📌 ดูข้อมูลอีกเรื่องที่ถามควบด้วย:' : '📌 Also related to your question:';
    return `<div style="margin-top:8px; padding-top:8px; border-top:1px dashed #d6e4ff; display:flex; align-items:center; flex-wrap:wrap; gap:6px; font-size:12px; color:#2d3436;">
        <span>${prefix}</span>
        <button type="button" onclick="pickSmartRelatedTopic()" style="padding:4px 10px; border-radius:14px; border:1px solid #74b9ff; background:#eef7ff; color:#0984e3; font-family:'Sarabun',sans-serif; font-size:12px; font-weight:700; cursor:pointer;">➡️ ${escapeHtmlSafe(relatedTopic)}</button>
    </div>`;
}

function pickSmartAltSuggestion() {
    if (!window._smartAltQuery) return;
    const q = window._smartAltQuery;
    window._smartAltQuery = null;
    unlockMobileAudio();
    stopAllSpeech();
    window.isBusy = false;
    window._lastInputMethod = 'BUTTON';
    getResponse(q);
}

function pickSmartRelatedTopic() {
    if (!window._smartRelatedQuery) return;
    const q = window._smartRelatedQuery;
    window._smartRelatedQuery = null;
    unlockMobileAudio();
    stopAllSpeech();
    window.isBusy = false;
    window._lastInputMethod = 'BUTTON';
    getResponse(q);
}

function askQuickFollowUp(q) {
    unlockMobileAudio();
    stopAllSpeech();
    window.isBusy = false;
    window._lastInputMethod = 'BUTTON';
    getResponse(q);
}

function getSmartConcepts(text) {
    const t = String(text || '').toLowerCase();
    const found = new Set();
    for (const c of SMART_DOMAIN_CONCEPTS) {
        if (t.includes(c)) found.add(c);
    }
    return found;
}

function getBigrams(str) {
    const clean = String(str || '').replace(/\s+/g, '');
    const set = new Set();
    if (clean.length < 2) {
        if (clean) set.add(clean);
        return set;
    }
    for (let i = 0; i < clean.length - 1; i++) {
        set.add(clean.slice(i, i + 2));
    }
    return set;
}

function diceSimilarity(a, b) {
    const ba = getBigrams(a);
    const bb = getBigrams(b);
    if (ba.size === 0 || bb.size === 0) return 0;
    let overlap = 0;
    ba.forEach(g => { if (bb.has(g)) overlap++; });
    return (2 * overlap) / (ba.size + bb.size);
}

function showFullSmartAnswer() {
    if (!window._smartFullAnswer) return;
    stopAllSpeech();
    const label = (window._smartContext && window._smartContext.label) ? window._smartContext.label : '';
    renderFullResponseCard(window._smartFullAnswer, label, null);
    const scrollZone = document.querySelector('.scroll-zone');
    if (scrollZone && isLiffMode()) scrollZone.scrollTo({ top: 0, behavior: 'smooth' });
}

function pickSmartSuggestion(index) {
    const query = window._smartSuggestions && window._smartSuggestions[index];
    if (!query) return;
    unlockMobileAudio();
    stopAllSpeech();
    window.isBusy = false;
    window._lastInputMethod = 'BUTTON'; // ⬅️ เพิ่มบรรทัดนี้
    getResponse(query);
}

function renderInlineSuggestionCard(message, suggestions) {
    window._smartSuggestions = suggestions || [];
    const btnsHtml = window._smartSuggestions.map((label, idx) =>
        `<button type="button" onclick="pickSmartSuggestion(${idx})" style="padding:8px 14px; border-radius:20px; border:1.5px solid #6c5ce7; background:#f4f2ff; color:#4834d4; font-family:'Sarabun',sans-serif; font-size:14px; font-weight:700; cursor:pointer;">${escapeHtmlSafe(label)}</button>`
    ).join('');

    const html = `
        <div>${escapeHtmlSafe(message).replace(/\n/g, '<br>')}</div>
        ${btnsHtml ? `<div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:10px;">${btnsHtml}</div>` : ''}
    `;
    const responseEl = document.getElementById('response-text');
    if (responseEl) responseEl.innerHTML = html;
}

function renderNoMatchCard() {
    const isTh = window.currentLang === 'th';
    const isLiff = isLiffMode();
    let msg = '';
    let actionHtml = '';

    if (isLiff) {
        msg = isTh
            ? "ขออภัยครับ น้องนำทางยังไม่มีข้อมูลเรื่องนี้ในระบบ ท่านสามารถโทรศัพท์ติดต่อสอบถามเจ้าหน้าที่สำนักงานขนส่งสาขาอำเภอพยัคฆภูมิพิสัยได้โดยตรงที่เบอร์ 043-706-829 (วันจันทร์-ศุกร์ เวลา 08.30-16.30 น.) ครับ"
            : "Sorry, I don't have information on that topic yet. You can call Phayakkhaphum Phisai Land Transport Office directly at 043-706-829 (Mon-Fri, 08:30-16:30).";
        actionHtml = `
            <div style="margin-top:10px; display:flex; flex-wrap:wrap; gap:8px;">
                <a href="tel:043706829" style="display:inline-flex; align-items:center; gap:6px; padding:8px 14px; border-radius:20px; background:#00b894; color:#ffffff; font-family:'Sarabun',sans-serif; font-size:14px; font-weight:700; text-decoration:none;">
                    📞 ${isTh ? 'โทรสอบถามเจ้าหน้าที่ 043-706-829' : 'Call Office: 043-706-829'}
                </a>
            </div>`;
    } else {
        msg = isTh
            ? "ขออภัยครับ น้องนำทางยังไม่มีข้อมูลเรื่องนี้ในระบบ กรุณาติดต่อสอบถามเจ้าหน้าที่ประจำจุดประชาสัมพันธ์หรือช่องบริการโดยตรงได้เลยนะครับ"
            : "Sorry, I don't have information on that topic yet. Please contact our officers at the service counter for direct assistance.";
    }

    const responseEl = document.getElementById('response-text');
    if (responseEl) {
        responseEl.innerHTML = `<div>${escapeHtmlSafe(msg).replace(/\n/g, '<br>')}</div>${actionHtml}`;
    }
    return msg;
}

function renderFullResponseCard(fullAnswer, topicLabel = '', altSuggestion = null, relatedTopic = null) {
    window._smartFullAnswer = fullAnswer;
    const quickChips = buildQuickFollowUpChipsHtml(fullAnswer, null);
    const altHtml = buildAltSuggestionHtml(altSuggestion);
    const relatedHtml = buildRelatedTopicHtml(relatedTopic);

    const html = `
        <div>${escapeHtmlSafe(fullAnswer).replace(/\n/g, '<br>')}</div>
        ${quickChips ? `<div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:10px; align-items:center;">${quickChips}</div>` : ''}
        ${relatedHtml}
        ${altHtml}
    `;
    const responseEl = document.getElementById('response-text');
    if (responseEl) responseEl.innerHTML = html;
}

function renderFocusedResponseCard(focusedText, fullAnswer, subIntent, topicLabel = '', altSuggestion = null, relatedTopic = null) {
    window._smartFullAnswer = fullAnswer;
    const isTh = window.currentLang === 'th';
    const primaryIntent = Array.isArray(subIntent) ? subIntent[0] : subIntent;
    const badgeMap = isTh ? {
        meaning: '💡 ความหมายโดยย่อ',
        duties: '📌 หน้าที่หลัก',
        schedule: '📅 สรุปวัน / เวลาทำการ',
        location: '📍 สถานที่ยื่นคำขอ',
        conditions: '✅ เงื่อนไขการรับบริการ',
        queue: '🗓️ สรุปการจองคิว',
        docs: '📋 สรุปเอกสารที่ต้องใช้',
        fee: '💰 สรุปค่าธรรมเนียม',
        qual: '👤 สรุปคุณสมบัติผู้ขอ',
        steps: '🧭 สรุปขั้นตอนดำเนินการ',
        training: '🎓 สรุปการอบรม',
        expired: '⏳ กรณีใบอนุญาตหมดอายุ'
    } : {
        meaning: '💡 Overview',
        duties: '📌 Core Duties',
        schedule: '📅 Service Schedule',
        location: '📍 Where to Apply',
        conditions: '✅ Conditions',
        queue: '🗓️ Queue Booking',
        docs: '📋 Required Documents',
        fee: '💰 Fees',
        qual: '👤 Qualifications',
        steps: '🧭 Procedure',
        training: '🎓 Training',
        expired: '⏳ Expired License Notes'
    };
    const isMulti = Array.isArray(subIntent) && subIntent.length > 1;
    const baseBadge = isMulti
        ? (isTh ? '💡 สรุปคำตอบตรงประเด็น' : '💡 Focused Answer')
        : (badgeMap[primaryIntent] || (isTh ? '💡 คำตอบตรงประเด็น' : '💡 Quick Answer'));
    const badgeTitle = topicLabel ? `${baseBadge} • ${topicLabel}` : baseBadge;
    const fullBtnText = isTh ? '📄 ดูรายละเอียดทั้งหมด' : '📄 View Full Details';
    const quickChips = buildQuickFollowUpChipsHtml(fullAnswer, subIntent);
    const altHtml = buildAltSuggestionHtml(altSuggestion);
    const relatedHtml = buildRelatedTopicHtml(relatedTopic);

    const html = `
        <div style="display:inline-block; background:#f0edff; color:#4834d4; font-size:13px; font-weight:800; padding:3px 10px; border-radius:12px; margin-bottom:6px;">${escapeHtmlSafe(badgeTitle)}</div>
        <div>${escapeHtmlSafe(focusedText).replace(/\n/g, '<br>')}</div>
        <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:10px; align-items:center;">
            <button type="button" onclick="showFullSmartAnswer()" style="padding:6px 12px; border-radius:16px; border:1.5px solid #6c5ce7; background:#ffffff; color:#6c5ce7; font-family:'Sarabun',sans-serif; font-size:12px; font-weight:700; cursor:pointer;">${fullBtnText}</button>
            ${quickChips}
        </div>
        ${relatedHtml}
        ${altHtml}
    `;
    const responseEl = document.getElementById('response-text');
    if (responseEl) responseEl.innerHTML = html;
}

// 🟢 ค้นหากฎผลโหวตสะสมจากแท็บ Feedback (ซิงก์เกณฑ์อัตโนมัติตาม LEARNING_VOTE_THRESHOLD ใน Apps Script)
function getVoteAdjustmentForPair(rawQ, normQ, sheetName, label) {
    const rules = (window.localDatabase && Array.isArray(window.localDatabase["_VoteRules"]))
        ? window.localDatabase["_VoteRules"]
        : [];
    if (rules.length === 0) return { blocked: false, bonus: 0 };

    const qRawNorm = String(rawQ || '').toLowerCase().replace(/[?？!！,，"'`]/g, ' ').replace(/\s+/g, ' ').trim();
    for (const r of rules) {
        if (r.sheet === sheetName && r.label === label && (r.q === qRawNorm || r.q === normQ)) {
            if (r.net < 0) return { blocked: true, bonus: -999 };
            if (r.net > 0) return { blocked: false, bonus: 35 };
        }
    }
    return { blocked: false, bonus: 0 };
}

// 🟢 ตัวช่วยค้นหาหัวข้อหลักจากทุกแท็บ (รองรับแยกทำใหม่/ต่ออายุ, ออนไลน์/หน้างาน, คำปฏิเสธ และกฎโหวตสะสม)
function scoreSmartCandidates(normQ, coreQ, isTh, excludeSheets = [], rawQ = '', negatedConcepts = new Set()) {
    const qConcepts = getSmartConcepts(coreQ || normQ);
    const genericVerbs = new Set(['ขอ', 'ทำ', 'ต่อ', 'แจ้ง', 'เปลี่ยน', 'ใหม่']);
    const specificQConcepts = new Set([...qConcepts].filter(c => !genericVerbs.has(c)));

    const candidates = [];
    for (const sheetName of Object.keys(window.localDatabase || {})) {
        if (["Lottie_State", "Config", "FAQ", "Feedback", "Festival", "Synonyms", "_VoteRules"].includes(sheetName)) continue;
        if (excludeSheets.includes(sheetName)) continue;

        for (const item of window.localDatabase[sheetName]) {
            const rawKeys = item[0] ? item[0].toString() : "";
            if (!rawKeys.trim()) continue;

            const rawKeyParts = rawKeys.split(/[,|\n]/).map(k => k.trim()).filter(k => k !== "");
            const firstEnKey = rawKeyParts.find(k => /[a-zA-Z]/.test(k) && !/[\u0E00-\u0E7F]/.test(k));
            const primaryLabel = (!isTh && firstEnKey) ? firstEnKey : (rawKeyParts[0] || "");

            // 🛑 เช็กกฎโหวตสะสม: ถ้าคู่ (คำถามนี้ + หัวข้อนี้) โดนรายงานว่าไม่ถูกต้องครบเกณฑ์ ให้ข้ามไม่หยิบมาตอบซ้ำ
            const voteAdj = getVoteAdjustmentForPair(rawQ || normQ, normQ, sheetName, primaryLabel);
            if (voteAdj.blocked) continue;

            const normKeyList = rawKeyParts.map(k => normalizeSmartQuery(k)).filter(k => k !== "");
            const ans = isTh ? (item[1] || "") : (item[2] || item[1] || "");
            if (!ans) continue;

            let bestKeyScore = 0;
            for (const k of normKeyList) {
                if (normQ === k || (coreQ && coreQ === k)) {
                    bestKeyScore = 100;
                    break;
                }
                if (k.length > 2 && normQ.includes(k)) {
                    const sc = 60 + (k.length / Math.max(normQ.length, 1)) * 30;
                    if (sc > bestKeyScore) bestKeyScore = sc;
                }
                if (coreQ && coreQ.length >= 4 && k.includes(coreQ)) {
                    const sc = 50 + (coreQ.length / Math.max(k.length, 1)) * 30;
                    if (sc > bestKeyScore) bestKeyScore = sc;
                }
                const diceSc = diceSimilarity(coreQ || normQ, k) * 65;
                if (diceSc > bestKeyScore) bestKeyScore = diceSc;
                // 🟢 เสริมความยืดหยุ่นกรณีพิมพ์ผิดเล็กน้อย (Levenshtein Similarity)
                if (coreQ && coreQ.length >= 4 && k.length >= 4 && typeof calculateSimilarity === 'function') {
                    const levSc = calculateSimilarity(coreQ, k) * 60;
                    if (levSc > bestKeyScore) bestKeyScore = levSc;
                }
            }

            const keyConcepts = getSmartConcepts(normKeyList.join(' '));
            const ansConcepts = getSmartConcepts(ans.slice(0, 450));

            let sharedKeyCount = 0;
            qConcepts.forEach(c => { if (keyConcepts.has(c)) sharedKeyCount++; });

            let sharedSpecKeyCount = 0;
            let sharedAnsCount = 0;
            specificQConcepts.forEach(c => {
                if (keyConcepts.has(c)) sharedSpecKeyCount++;
                if (ansConcepts.has(c)) sharedAnsCount++;
            });

            const conceptScore = (sharedKeyCount * 12) + (sharedSpecKeyCount * 14) + (sharedAnsCount * 6);

            let bonus = voteAdj.bonus;
            const joinedKeys = normKeyList.join(' ');

            // 🚫 หักคะแนนหากหัวข้อตรงกับคำที่ผู้ถามปฏิเสธชัดเจน
            if (negatedConcepts && negatedConcepts.size > 0) {
                negatedConcepts.forEach(neg => {
                    if (keyConcepts.has(neg)) bonus -= 35;
                });
            }

            if (qConcepts.has('ใบขับขี่') || qConcepts.has('ใบอนุญาตขับรถ') || qConcepts.has('license')) {
                const isCommPub = ['ท1', 'ท2', 'ท3', 'ท4', 'ทุกประเภท', 'สาธารณะ', 'public'].some(x => qConcepts.has(x));
                const isCommPriv = ['บ.1', 'บ.2', 'บ.3', 'บ.4', 'รถบรรทุก', 'truck', 'commercial'].some(x => qConcepts.has(x));
                const keyIsRenew = keyConcepts.has('ต่อ') || keyConcepts.has('renew') || keyConcepts.has('renewal');
                const keyIsComm = ['ท1', 'ท2', 'ท3', 'บ.1', 'บ.2', 'บ.3', 'รถบรรทุก', 'ทุกประเภท', 'truck', 'public', 'commercial'].some(x => keyConcepts.has(x));

                if (isCommPub || isCommPriv) {
                    if (qConcepts.has('ต่อ') || qConcepts.has('renew') || qConcepts.has('renewal')) {
                        bonus += (keyIsRenew && keyIsComm) ? 45 : -25;
                    } else if (keyIsRenew) {
                        bonus -= 30;
                    } else if (isCommPub) {
                        bonus += ['ท1', 'ท2', 'ท3', 'ทุกประเภท', 'public'].some(x => keyConcepts.has(x)) ? 40 : -25;
                    } else if (isCommPriv) {
                        bonus += ['บ.1', 'บ.2', 'บ.3', 'รถบรรทุก', 'truck'].some(x => keyConcepts.has(x)) ? 40 : -25;
                    }
                } else if (qConcepts.has('ทำ') && !qConcepts.has('ต่อ') && !qConcepts.has('ชำรุด') && !qConcepts.has('สูญหาย')) {
                    if (joinedKeys.includes('ทำใบขับขี่ใหม่')) bonus += 25;
                } else if (qConcepts.has('ต่อ') && qConcepts.has('2 ปี')) {
                    if (keyConcepts.has('2 ปี') || keyConcepts.has('ชั่วคราว')) bonus += 35;
                } else if (qConcepts.has('ต่อ') && qConcepts.has('5 ปี') && !qConcepts.has('2 ปี')) {
                    if (keyConcepts.has('5 ปี') && !keyConcepts.has('ชั่วคราว')) bonus += 35;
                }
            }

            if (qConcepts.has('ประกอบการ')) {
                if (sheetName === 'งานใบอนุญาตประกอบการ') bonus += 20;
                if (qConcepts.has('ต่อ') && keyConcepts.has('ต่อ')) bonus += 25;
                if ((qConcepts.has('ใหม่') || qConcepts.has('ขอ') || qConcepts.has('ทำ')) && !qConcepts.has('ต่อ') && !qConcepts.has('บรรจุรถ') && !qConcepts.has('ถอนรถ')) {
                    if (joinedKeys.includes('ขอประกอบการใหม่')) bonus += 30;
                    else if (keyConcepts.has('ต่อ')) bonus -= 25;
                }
            }

            if (qConcepts.has('ภาษี') || qConcepts.has('ต่อภาษี') || qConcepts.has('tax')) {
                const isOnline = qConcepts.has('ออนไลน์') || qConcepts.has('online');
                const keyIsOnline = keyConcepts.has('ออนไลน์') || keyConcepts.has('online');
                const isTruck = qConcepts.has('รถบรรทุก') || qConcepts.has('ขนส่ง') || qConcepts.has('truck');
                const keyIsTruck = keyConcepts.has('รถบรรทุก') || keyConcepts.has('ขนส่ง') || keyConcepts.has('truck');

                if (isOnline) {
                    bonus += keyIsOnline ? 45 : -20;
                } else if (keyIsOnline) {
                    bonus -= 20;
                } else if (isTruck && keyIsTruck) {
                    bonus += 30;
                } else if (!isTruck && !keyIsTruck && (keyConcepts.has('ต่อภาษี') || keyConcepts.has('tax'))) {
                    bonus += 30;
                } else if (!isTruck && keyIsTruck) {
                    bonus -= 20;
                }
            }

            if (qConcepts.has('โอน') || qConcepts.has('โอนรถ') || qConcepts.has('transfer')) {
                const isTruck = qConcepts.has('รถบรรทุก') || qConcepts.has('ขนส่ง') || qConcepts.has('truck');
                const keyIsTruck = keyConcepts.has('รถบรรทุก') || keyConcepts.has('ขนส่ง') || keyConcepts.has('truck');
                if (isTruck && keyIsTruck) bonus += 30;
                else if (!isTruck && !keyIsTruck && (keyConcepts.has('โอนรถ') || keyConcepts.has('transfer'))) bonus += 30;
                else if (!isTruck && keyIsTruck) bonus -= 20;
            }

            const totalScore = bestKeyScore + conceptScore + bonus;
            candidates.push({
                sheetName: sheetName,
                label: primaryLabel,
                answer: ans,
                rawKeys: rawKeys,
                score: totalScore
            });
        }
    }

    candidates.sort((a, b) => b.score - a.score);
    return candidates;
}

// 🟢 ตรวจว่าคำถามนี้เป็น "คำถามต่อเนื่อง" (รวมถึงการเปลี่ยนเงื่อนไขหรือต่อยอดข้ามเรื่อง เช่น "แล้วถ้าเป็นรถบรรทุกล่ะ" / "แล้วถ้าโอนด้วยล่ะ")
function tryResolveFollowUp(rawQ, normQ, coreQ, subIntents, conditionType, isTh) {
    const ctx = window._smartContext;
    if (!ctx || ctx.lang !== (isTh ? 'th' : 'en') || (Date.now() - ctx.timestamp) > SMART_CONTEXT_TTL_MS) return null;

    const primarySubIntent = Array.isArray(subIntents) && subIntents.length > 0 ? subIntents[0] : null;
    const nonEntityConcepts = new Set([
        'ขอ', 'ทำ', 'ต่อ', 'แจ้ง', 'เปลี่ยน', 'ใหม่', 'จองคิว', 'อบรม',
        'paper', 'document', 'apply', 'new', 'renew', 'renewal', 'schedule', 'queue', 'training'
    ]);
    const qConcepts = getSmartConcepts(coreQ || normQ);
    const hasNewTopicEntity = [...qConcepts].some(c => !nonEntityConcepts.has(c));

    // 🔀 กรณีถามต่อแบบ "ต่อยอด/เปลี่ยนบริบทข้ามเรื่อง" เช่น คุยเรื่องต่อภาษี แล้วถามต่อว่า "แล้วถ้าเป็นรถบรรทุกล่ะ" หรือ "แล้วถ้าโอนด้วยล่ะ"
    const isCrossTopicPivot = (/^(แล้วถ้า|ถ้าเป็น|แล้วถ้าเป็น|แล้วโอน|ถ้าโอน|แล้ว|what if|how about)/i.test(rawQ.trim()) || /ล่ะ$|ละ$/i.test(rawQ.trim())) && hasNewTopicEntity;
    if (isCrossTopicPivot) {
        const directCands = scoreSmartCandidates(normQ, coreQ, isTh, [], rawQ);
        const baseCore = ctx.topicCore || normalizeSmartQuery(ctx.label);
        const combinedNorm = `${baseCore} ${normQ}`.trim();
        const combinedCore = stripSmartQuestionSuffix(combinedNorm);
        const pivotCands = scoreSmartCandidates(combinedNorm, combinedCore, isTh, [], rawQ);
        const bestPivot = (directCands[0] && (!pivotCands[0] || directCands[0].score >= pivotCands[0].score))
            ? directCands[0]
            : pivotCands[0];
        if (bestPivot && bestPivot.score >= 45) {
            window._smartContext = {
                ...ctx,
                sheetName: bestPivot.sheetName,
                label: bestPivot.label,
                answer: bestPivot.answer,
                topicCore: coreQ || normalizeSmartQuery(bestPivot.label),
                timestamp: Date.now()
            };
            const focused = extractFocusedAnswer(bestPivot.answer, subIntents, conditionType);
            return {
                type: 'MATCH',
                sheetName: bestPivot.sheetName,
                answer: bestPivot.answer,
                focused: focused,
                subIntent: subIntents.length > 1 ? subIntents : primarySubIntent,
                label: bestPivot.label,
                isFollowUp: true,
                hasTopicEntity: true,
                score: bestPivot.score
            };
        }
    }

    // ถ้าผู้ใช้เอ่ยชื่อเรื่องใหม่ชัดเจนโดยไม่ได้ต่อยอดจากบริบทเดิม ให้ค้นหาเรื่องใหม่ตามปกติ
    if (hasNewTopicEntity) return null;

    const hasFollowUpCue = /^(แล้ว|อันนี้|เรื่องนี้|ส่วน|กรณี|ถ้า|ต้อง|ใช้|กี่|ที่ไหน|มีหน้าที่|what about|and |how |can i|where)/i.test(rawQ.trim());
    if (!primarySubIntent && !conditionType && !hasFollowUpCue) return null;

    // กรณีขอดูรายละเอียดทั้งหมดของหัวข้อที่กำลังคุยอยู่
    if (primarySubIntent === 'full') {
        let targetCtx = ctx;
        if (ctx.sheetName === 'อื่นๆ' && ctx.topicCore) {
            const parentCands = scoreSmartCandidates(ctx.topicCore, ctx.topicCore, isTh, ['อื่นๆ'], rawQ);
            if (parentCands[0] && parentCands[0].score >= 40) {
                targetCtx = { ...ctx, sheetName: parentCands[0].sheetName, label: parentCands[0].label, answer: parentCands[0].answer };
                window._smartContext = { ...targetCtx, timestamp: Date.now() };
            }
        } else {
            ctx.timestamp = Date.now();
        }
        return {
            type: 'MATCH',
            sheetName: targetCtx.sheetName,
            answer: targetCtx.answer,
            focused: null,
            subIntent: null,
            label: targetCtx.label,
            isFollowUp: true,
            hasTopicEntity: false,
            score: 100
        };
    }

    // 1) ลองดึงคำตอบเฉพาะส่วนจากหัวข้อล่าสุดในความจำก่อน
    let targetSheet = ctx.sheetName;
    let targetLabel = ctx.label;
    let targetAnswer = ctx.answer;
    let focused = extractFocusedAnswer(targetAnswer, subIntents, conditionType);

    // 2) ถ้าไม่เจอในข้อความเดิม -> วิ่งไปหาหัวข้อเต็มในแท็บหลักให้อัตโนมัติ
    if (!focused && ctx.topicCore) {
        const excludeList = targetSheet === 'อื่นๆ' ? ['อื่นๆ'] : [];
        const parentCands = scoreSmartCandidates(ctx.topicCore, ctx.topicCore, isTh, excludeList, rawQ);
        for (const cand of parentCands.slice(0, 3)) {
            if (cand.score < 35) break;
            const altFocused = extractFocusedAnswer(cand.answer, subIntents, conditionType);
            if (altFocused) {
                targetSheet = cand.sheetName;
                targetLabel = cand.label;
                targetAnswer = cand.answer;
                focused = altFocused;
                break;
            }
        }
    }

    // อัปเดตความจำให้เป็นหัวข้อเต็มล่าสุดเพื่อรับคำถามต่อเนื่องรอบถัดไป
    window._smartContext = {
        ...ctx,
        sheetName: targetSheet,
        label: targetLabel,
        answer: targetAnswer,
        timestamp: Date.now()
    };

    if (focused) {
        return {
            type: 'MATCH',
            sheetName: targetSheet,
            answer: targetAnswer,
            focused: focused,
            subIntent: subIntents.length > 1 ? subIntents : primarySubIntent,
            label: targetLabel,
            isFollowUp: true,
            hasTopicEntity: false,
            score: 99
        };
    }

    // 3) ถ้าเป็นคำถามต่อเนื่องจริง แต่ข้อมูลในชีตของเรื่องนั้นไม่ได้ระบุส่วนนี้ไว้
    if (primarySubIntent || conditionType) {
        const contactHintTh = isLiffMode()
            ? 'หรือโทรสอบถามเจ้าหน้าที่โดยตรงได้ที่ 043-706-829 (ในวันและเวลาราชการ) ครับ'
            : 'หรือสอบถามเจ้าหน้าที่ประจำช่องบริการได้โดยตรงครับ';
        const contactHintEn = isLiffMode()
            ? 'or call our office directly at 043-706-829 (during business hours).'
            : 'or ask our officers at the service counter directly.';
        const fallbackMsg = isTh
            ? `ในข้อมูลเรื่อง "${targetLabel}" ไม่ได้ระบุรายละเอียดส่วนนี้ไว้โดยตรงครับ ท่านสามารถกดดูรายละเอียดทั้งหมดด้านล่าง ${contactHintTh}`
            : `Specific details for that part are not listed under "${targetLabel}". Tap below to view full details ${contactHintEn}`;
        return {
            type: 'MATCH',
            sheetName: targetSheet,
            answer: targetAnswer,
            focused: fallbackMsg,
            subIntent: primarySubIntent,
            label: targetLabel,
            isFollowUp: true,
            hasTopicEntity: false,
            score: 95
        };
    }

    return null;
}

function runSmartLocalSearch(userQuery) {
    const isTh = window.currentLang === 'th';
    const rawQ = String(userQuery || '').trim();
    const compactRaw = rawQ.toLowerCase().replace(/[\s?？!！]/g, '');

    if (/^(สวัสดี(ตอนเช้า|ตอนเที่ยง|ตอนบ่าย|ตอนเย็น)?(ครับ|ค่ะ|คะ|จ้า)?|หวัดดี(ครับ|ค่ะ)?|ดีครับ|ดีค่ะ|น้องนำทาง|น้องลำปาง|สวัสดีน้องนำทาง|hello|hi)$/.test(compactRaw)) {
        return {
            type: 'DIRECT',
            speakText: isTh
                ? "น้องนำทางสวัสดีครับ มีข้อสงสัยตรงไหน สอบถามน้องนำทางได้เลยนะครับ"
                : "Hello! I am Nong Namtang. How can I help you today?"
        };
    }
    if (/^(ขอบคุณ|ขอบคุณครับ|ขอบคุณค่ะ|ขอบใจ|thankyou|thanks)$/.test(compactRaw)) {
        return {
            type: 'DIRECT',
            speakText: isTh
                ? "ยินดีให้บริการครับ หากมีข้อสงสัยเพิ่มเติมสอบถามน้องนำทางได้ตลอดเลยนะครับ"
                : "You're welcome! Feel free to ask anytime."
        };
    }

    const normQ = normalizeSmartQuery(rawQ);
    const coreQ = stripSmartQuestionSuffix(normQ);
    const subIntents = detectSmartSubIntents(rawQ);
    const primarySubIntent = subIntents.length > 0 ? subIntents[0] : null;
    const { negatedConcepts, conditionType } = detectNegationAndCondition(rawQ);

    // 🧠 ขั้นตอนที่ 1: เช็กคำถามต่อเนื่อง / ต่อยอดข้ามเรื่อง
    const followUpResult = tryResolveFollowUp(rawQ, normQ, coreQ, subIntents, conditionType, isTh);
    if (followUpResult) return followUpResult;

    if (isTh && ['ต่อใบขับขี่', 'มาต่อใบขับขี่', 'ต่อใบขับขี่ใหม่', 'ใบขับขี่', 'ใบขับขี่ส่วนบุคคล', '5 ปี', '2 ปี'].includes(coreQ)) {
        return {
            type: 'CLARIFY',
            message: "ท่านต้องการสอบถามเรื่องใบขับขี่หัวข้อไหนครับ? แตะเลือกด้านล่างได้เลย:",
            suggestions: ["ทำใบขับขี่ใหม่", "ต่อใบขับขี่ 2 ปี เป็น 5 ปี", "ต่อใบขับขี่ 5 ปี เป็น 5 ปี", "ต่อใบขับขี่รถบรรทุก", "ใบขับขี่ ชำรุด สูญหาย"]
        };
    }
    if (isTh && ['จองคิวใบขับขี่', 'จองคิว'].includes(coreQ)) {
        return {
            type: 'CLARIFY',
            message: "การจองคิวใบขับขี่สามารถจองผ่านแอป DLT Smart Queue หรือเว็บไซต์กรมการขนส่งทางบกครับ ท่านต้องการดูรายละเอียดหัวข้อไหนครับ?",
            suggestions: ["ทำใบขับขี่ใหม่", "ต่อใบขับขี่ 2 ปี เป็น 5 ปี", "ต่อใบขับขี่ 5 ปี เป็น 5 ปี", "ใบขับขี่ ชำรุด สูญหาย"]
        };
    }
    if (isTh && (/^ต่อ?\s*พ\.ร\.บ\./.test(coreQ) || coreQ === 'พ.ร.บ.')) {
        return {
            type: 'CLARIFY',
            message: "พ.ร.บ. (ประกันภัยภาคบังคับ) สามารถซื้อได้ที่บริษัทประกันภัย ตัวแทน หรือ ตรอ. ก่อนนำมาใช้ประกอบการต่อภาษีครับ ท่านต้องการดูข้อมูลเรื่องต่อภาษีรถหรือไม่?",
            suggestions: ["ต่อภาษี", "ต่อภาษีรถออนไลน์", "ต่อภาษีรถบรรทุก"]
        };
    }
    if (isTh && ['ประกอบการ', 'ใบประกอบการ', 'ประกอบการขนส่ง'].includes(coreQ)) {
        return {
            type: 'CLARIFY',
            message: "ท่านต้องการสอบถามงานใบอนุญาตประกอบการเรื่องไหนครับ?",
            suggestions: ["ขอประกอบการใหม่", "ต่อประกอบการ", "ขอบรรจุรถในประกอบการขนส่ง", "ถอนรถออกจากประกอบการ", "TSM คืออะไร"]
        };
    }

    // 🧠 ขั้นตอนที่ 2: ค้นหาหัวข้อใหม่จากฐานข้อมูล
    const candidates = scoreSmartCandidates(normQ, coreQ, isTh, [], rawQ, negatedConcepts);
    const top = candidates[0];
    const second = candidates[1];

    if (top && top.score >= 45) {
        const nonEntityConcepts = new Set(['ขอ', 'ทำ', 'ต่อ', 'แจ้ง', 'เปลี่ยน', 'ใหม่', 'จองคิว', 'อบรม']);
        const qSpecConcepts = [...getSmartConcepts(coreQ || normQ)].filter(c => !nonEntityConcepts.has(c));
        const hasTopicEntity = qSpecConcepts.length > 0;

        // หากอันดับ 2 คะแนนใกล้เคียงอันดับ 1 มาก แนบปุ่ม "หรือท่านหมายถึง..."
        const altSuggestion = (second && second.score >= 45 && (top.score - second.score) <= 12 && top.score < 95 && second.label !== top.label)
            ? second.label
            : null;

        // 🟢 ตรวจจับคำถามควบ 2 เรื่องในประโยคเดียว (เช่น "ต่อภาษีกับเปลี่ยนสีรถ" หรือ "โอนรถแต่เล่มหาย")
        let relatedTopic = null;
        if (!altSuggestion && qSpecConcepts.length >= 2) {
            const topKeyConcepts = getSmartConcepts(normalizeSmartQuery(top.rawKeys || top.label));
            const extraCand = candidates.slice(1, 6).find(c => {
                if (c.score < 42 || c.label === top.label) return false;
                const cConcepts = getSmartConcepts(normalizeSmartQuery(c.rawKeys || c.label));
                return qSpecConcepts.some(x => cConcepts.has(x) && !topKeyConcepts.has(x));
            });
            if (extraCand) relatedTopic = extraCand.label;
        }

        window._smartContext = {
            lang: isTh ? 'th' : 'en',
            sheetName: top.sheetName,
            label: top.label,
            answer: top.answer,
            topicCore: coreQ || normalizeSmartQuery(top.label),
            timestamp: Date.now()
        };

        const focused = extractFocusedAnswer(top.answer, subIntents, conditionType);
        return {
            type: 'MATCH',
            sheetName: top.sheetName,
            answer: top.answer,
            focused: focused,
            subIntent: subIntents.length > 1 ? subIntents : primarySubIntent,
            label: top.label,
            altSuggestion: altSuggestion,
            relatedTopic: relatedTopic,
            isFollowUp: false,
            hasTopicEntity: hasTopicEntity,
            score: top.score
        };
    }

    const nearTopics = candidates.filter(c => c.score >= 25).slice(0, 3).map(c => c.label);
    if (nearTopics.length > 0) {
        return {
            type: 'SUGGEST',
            message: isTh
                ? "น้องไม่แน่ใจว่าท่านหมายถึงหัวข้อไหน ลองแตะเลือกเรื่องที่ใกล้เคียงด้านล่างได้เลยครับ:"
                : "Did you mean one of these topics?",
            suggestions: nearTopics
        };
    }

    return { type: 'NO_MATCH' };
}

// 🟢 หูทิพย์กันเสียงคนคุยกันรอบตู้คีออสก์ (ไม่ดักถ้าเป็นโหมด LIFF หรือเป็นคำถามที่มีคีย์เวิร์ดงานขนส่ง)
function isAmbientKioskNoise(text) {
    if (isLiffMode()) return false;
    const clean = String(text || '').trim();
    if (clean.length < 2) return true;
    if (clean.length > 85) {
        const hasDomain = getSmartConcepts(normalizeSmartQuery(clean)).size > 0;
        const isGreeting = /สวัสดี|ขอบคุณ|น้องนำทาง/i.test(clean);
        if (!hasDomain && !isGreeting) return true;
    }
    return false;
}

// --- ระบบไมโครโฟน STT (ขยายเวลารอในโหมด LIFF + หูทิพย์กรองเสียงรอบตู้คีออสก์) ---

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
    window.recognition.continuous = true;
    window.recognition.interimResults = true;
    window.micNeedsReinit = false;

    window.recognition.onstart = () => {
        window.isListening = true;
        window.hasSubmittedCurrentMic = false;
        updateMicUI(true);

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
        if (window.hasSubmittedCurrentMic || isSystemSpeakingNow()) return;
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
            const query = finalTranscript.trim();
            if (inputField) inputField.value = '';
            if (isAmbientKioskNoise(query)) return;
            window.hasSubmittedCurrentMic = true;
            updateMicUI(false);
            try { window.recognition.stop(); } catch (err) {}
            window._lastInputMethod = 'VOICE';
            processQuery(query);
            return;
        }

        if (interimTranscript.trim() !== "") {
            const pauseWaitMs = isLiffMode() ? 1800 : 1200;
            window.micTimer = setTimeout(() => {
                if (window.hasSubmittedCurrentMic) return;
                const query = interimTranscript.trim();
                if (!query) return;
                if (inputField) inputField.value = '';
                if (isAmbientKioskNoise(query)) return;
                window.hasSubmittedCurrentMic = true;
                updateMicUI(false);
                try { window.recognition.stop(); } catch (err) {}
                window._lastInputMethod = 'VOICE';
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
            return;
        }
        if (typeof startWakeWord === "function" && !isAtHome) {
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
            console.error("Mic Error:", e.error);
            return;
        }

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

        const nativeSpeaking = (typeof window.speechSynthesis !== 'undefined' && window.speechSynthesis && window.speechSynthesis.speaking);
        const rvSpeaking = (typeof responsiveVoice !== 'undefined' && typeof responsiveVoice.isPlaying === 'function' && responsiveVoice.isPlaying());
        const wasSpeaking = !!(window.isBusy || window.isAudioPlaying || window.currentAudio || nativeSpeaking || rvSpeaking);
        if (wasSpeaking) {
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

        const startLiffMic = () => {
            try {
                window.recognition.start();
            } catch (e) {
                initSpeechRecognition(true);
                try {
                    window.recognition.start();
                } catch (err) {
                    window.isListening = false;
                    updateMicUI(false);
                    updateLottie('idle');
                }
            }
        };

        if (wasSpeaking) {
            setTimeout(startLiffMic, 350);
        } else {
            startLiffMic();
        }
        return;
    }

    // โหมดตู้คีออสก์: ทำงานเหมือนเดิม 100%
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
    } else {
        updateLottie('thinking');
        window.recognition.lang = window.currentLang === 'th' ? 'th-TH' : 'en-US';
        setTimeout(() => {
            try {
                window.isManualAborted = false;
                window.hasSubmittedCurrentMic = false;
                window.recognition.start();
            } catch (e) {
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

// --- การทักทายในโหมด LIFF (รอแตะหน้าจอครั้งแรก กันป๊อปอัป ALLOW) & Splash Screen ---

function renderLiffWelcomeCard(mainMsg, hintMsg) {
    const responseEl = document.getElementById('response-text');
    if (!responseEl) return;
    responseEl.innerHTML = `
        <div style="font-weight:700; color:#2d3436;">${escapeHtmlSafe(mainMsg)}</div>
        <div style="margin-top:6px; font-size:0.82em; color:#636e72; font-weight:400;">💡 ${escapeHtmlSafe(hintMsg)}</div>
    `;
}

function setupLiffTapToGreet(speechMsg) {
    if (!isLiffMode() || window.hasLiffGreeted) return;

    const onFirstTap = (e) => {
        document.removeEventListener('click', onFirstTap, true);
        if (window.hasLiffGreeted || !isAtHome || window.isMuted || window.isBusy || window.isListening) return;

        // หากการแตะครั้งแรกคือการกดปุ่มคำถาม ปุ่มไมค์ ปุ่มส่ง ช่องพิมพ์ หรือปุ่มเมนู ให้ข้ามคำทักทายไปทำงานนั้นทันที
        if (e.target && e.target.closest('button, input, textarea, a')) {
            window.hasLiffGreeted = true;
            return;
        }

        unlockMobileAudio();
        window.hasLiffGreeted = true;
        speak(speechMsg, () => {
            window.isBusy = false;
        }, true);
    };

    document.addEventListener('click', onFirstTap, true);
}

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

        const isTh = window.currentLang === 'th';
        const liffGreetingDisplay = isTh
            ? "น้องนำทาง สวัสดีครับ มีข้อสงสัยตรงไหนสามารถสอบถามน้องนำทางได้เลย"
            : "Hello! I am Nong Namtang. Feel free to ask me anything about transport services.";
        const liffGreetingSpeech = isTh
            ? "น้องนำทาง สวัสดีครับ มีข้อสงสัยตรงไหนสามารถสอบถามน้องนำทางได้เลย"
            : liffGreetingDisplay;
        renderLiffWelcomeCard(
            isTh ? "น้องนำทาง สวัสดีครับ มีข้อสงสัยตรงไหนสามารถสอบถามน้องนำทางได้เลย" : "Hello! I am Nong Namtang. Feel free to ask me anything about transport services.",
            isTh ? "พิมพ์คำถาม หรือกดปุ่มไมค์เพื่อพูดสอบถามได้เลยครับ" : "Type your question or press the mic button to speak."
        );

        if (isAtHome) {
            renderLiffWelcomeCard(liffGreetingDisplay, liffHintText);
        }
        renderFAQButtons();
        if (typeof applyFestivalThemeFromSheet === 'function') applyFestivalThemeFromSheet();
        initSpeechRecognition();

        try {
            if (typeof window.speechSynthesis !== 'undefined' && window.speechSynthesis) {
                window.speechSynthesis.getVoices();
            }
        } catch (e) {}

        setupLiffTapToGreet(liffGreetingSpeech);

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

    // ฝั่งตู้คีออสก์ทำงานเหมือนเดิม 100%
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
                const homeMsg = (window.currentLang === 'th'
                    ? "เลือกบริการที่ต้องการ หรือกดปุ่มไมค์สอบถามได้เลยครับ"
                    : "Please select a service or tap the microphone.");
                displayResponse(homeMsg);
                renderFAQButtons();
                if (typeof applyFestivalThemeFromSheet === 'function') applyFestivalThemeFromSheet();
                initCamera();
                initSpeechRecognition();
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
}

function playAudioLink(url, callback = null) {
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
        markSpeechEndedCooldown(1200);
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
        }, 1300);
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
        window.isBusy = false;
        window.isAudioPlaying = false;
        window.isManualAborted = false;
        window.currentAudio = null;
        updateLottie('idle');
        if (callback) callback();
    });
}

function playAudioSequence(urls, callback = null) {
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
            markSpeechEndedCooldown(1200);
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
            }, 1300);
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
            currentIndex++;
            playNext();
        };
        audio.play().catch(e => {
            if (window.currentAudio !== audio || myGenId !== window.speechGenerationId) return;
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
        if (!window.allowWakeWord || window.isListening || !window.hasGreeted || window.isQueueOpen || isSystemSpeakingNow()) return;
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
                    setTimeout(() => {
                        if (!window.isListening && !window.isBusy && !window.isAudioPlaying && !window.isQueueOpen) {
                            toggleListening();
                        }
                    }, 1000);
                });
            }, 300);
        }
    };

    wakeWordRecognition.onend = () => {
        if (window.isManualAborted || window.isBusy || window.isAudioPlaying || window.isQueueOpen) {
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
    if (wakeWordRecognition) try { wakeWordRecognition.abort(); } catch(e) {}
    if (window.recognition) try { window.recognition.abort(); } catch(e) {}
    window.isListening = false;
    updateMicUI(false);
    window.isManualAborted = false;

    setTimeout(() => {
        if (!window.isBusy && !window.isListening && window.allowWakeWord && !window.isManualAborted && !window.isQueueOpen) {
            isWakeWordActive = true;
            try { wakeWordRecognition.start(); } catch(e) {}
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
    if (window.isBusy || window.isAudioPlaying || window.isQueueOpen || personInFrameTime !== null || (now - lastSeenTime < IDLE_TIME_LIMIT)) {
        if (!isAtHome) restartIdleTimer();
        return;
    }
    if (isAtHome) return;

    const queueModal = document.getElementById('queueModal');
    if (queueModal) queueModal.style.display = 'none';
    window.isQueueOpen = false;

    resetPrintGuideLock();
    stopAllSpeech();
    forceStopAllMic();
    forceUnmute();
    window.hasGreeted = false;
    window.allowWakeWord = false;
    window.isBusy = false;
    window._smartContext = null;
    window._lastMatchMeta = null;
    personInFrameTime = null;
    isAtHome = true;

    const fbContainer = document.getElementById('feedback-container');
    if (fbContainer) fbContainer.innerHTML = '';
    displayResponse(window.currentLang === 'th'
        ? "เลือกบริการที่ต้องการ หรือกดปุ่มไมค์สอบถามได้เลยครับ"
        : "Please select a service or tap the microphone.");
    renderFAQButtons();
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
}

function backToHomeKeepPerson() {
    resetPrintGuideLock();
    stopAllSpeech();
    forceStopAllMic();
    window.isBusy = false;
    window._smartContext = null;
    window._lastMatchMeta = null;
    isAtHome = true;

    if (!isLiffMode()) {
        if (personInFrameTime === null) personInFrameTime = Date.now();
        lastSeenTime = Date.now();
    }

    const idCardPrintDiv = document.getElementById('id-card-copy-print');
    if (idCardPrintDiv) idCardPrintDiv.style.display = 'none';
    document.body.classList.remove('print-mode-idcard');
    const fbContainer = document.getElementById('feedback-container');
    if (fbContainer) fbContainer.innerHTML = '';

    if (isLiffMode()) {
        const isTh = window.currentLang === 'th';
        renderLiffWelcomeCard(
            isTh ? "น้องนำทาง สวัสดีครับ มีข้อสงสัยตรงไหนสามารถสอบถามน้องนำทางได้เลย" : "Hello! I am Nong Namtang. Feel free to ask me anything about transport services.",
            isTh ? "แตะบริการคัดกรองด้านล่าง คำถามที่พบบ่อย พิมพ์คำถาม หรือกดปุ่มไมค์เพื่อสอบถามได้เลยครับ" : "Tap a checker or FAQ below, type your question, or press the mic button to speak."
        );
    } else {
        displayResponse(window.currentLang === 'th'
            ? "เลือกบริการที่ต้องการ หรือกดปุ่มไมค์สอบถามได้เลยครับ"
            : "Please select a service or tap the microphone.");
    }

    renderFAQButtons();
    updateLottie('idle');

    const scrollZone = document.querySelector('.scroll-zone');
    if (scrollZone) scrollZone.scrollTo({ top: 0, behavior: 'smooth' });

    if (!isLiffMode()) {
        window.allowWakeWord = true;
        startWakeWord();
    }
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
            if (walkAwayTimer) { clearTimeout(walkAwayTimer); walkAwayTimer = null; }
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
                if (alreadySeen) greetWelcomeBack();
                else { rememberFace(descriptor); greetUser(); }
            }
            lastSeenTime = now;
        } else {
            if (window.isBusy || window.isAudioPlaying) {
                if (personInFrameTime !== null && walkAwayTimer === null && !isAtHome) {
                    walkAwayTimer = setTimeout(() => {
                        if (window.isBusy || window.isAudioPlaying) {
                            const queueModal = document.getElementById('queueModal');
                            if (queueModal) queueModal.style.display = 'none';
                            window.isQueueOpen = false;
                            resetPrintGuideLock();
                            stopAllSpeech();
                            forceStopAllMic();
                            personInFrameTime = null;
                            window.hasGreeted = false;
                            window.allowWakeWord = false;
                            walkAwayTimer = null;
                            window._smartContext = null;
                            window._lastMatchMeta = null;
                            isAtHome = true;
                            const fbContainer = document.getElementById('feedback-container');
                            if (fbContainer) fbContainer.innerHTML = '';
                            displayResponse(window.currentLang === 'th'
                                ? "เลือกบริการที่ต้องการ หรือกดปุ่มไมค์สอบถามได้เลยครับ"
                                : "Please select a service or tap the microphone.");
                            renderFAQButtons();
                            updateLottie('idle');
                            if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
                        }
                    }, WALK_AWAY_DELAY);
                }
            } else {
                const awayThreshold = window.isQueueOpen ? 30000 : 8000;
                if (personInFrameTime !== null && (now - lastSeenTime > awayThreshold)) {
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

    const hour = new Date().getHours();
    let timeText = "สวัสดีตอนเช้าครับ";
    let timeSoundUrl = GREETING_TIME_SOUNDS.morning;
    if (hour === 12) { timeText = "สวัสดีตอนเที่ยงครับ"; timeSoundUrl = GREETING_TIME_SOUNDS.noon; }
    else if (hour >= 13 && hour < 17) { timeText = "สวัสดีตอนบ่ายครับ"; timeSoundUrl = GREETING_TIME_SOUNDS.afternoon; }
    else if (hour >= 17) { timeText = "สวัสดีตอนเย็นครับ"; timeSoundUrl = GREETING_TIME_SOUNDS.evening; }

    const randomEnding = GREETING_ENDING_SOUNDS[Math.floor(Math.random() * GREETING_ENDING_SOUNDS.length)];
    displayResponse(`${timeText} ${randomEnding.text}`);
    playAudioSequence([timeSoundUrl, randomEnding.url], () => {
        window.isBusy = false;
        window.allowWakeWord = true;
        if (typeof startWakeWord === 'function') startWakeWord();
    });
}

function greetWelcomeBack() {
    if (isLiffMode() || window.hasGreeted || window.isBusy || window.isQueueOpen) return;
    forceUnmute();
    isAtHome = false;
    window.hasGreeted = true;
    window.isBusy = true;

    const gender = window.detectedGender || 'male';
    const isConfident = (window.detectedGenderProbability || 0) >= 0.95;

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
        if (gender === 'male') { prefixText = "คุณผู้ชาย..."; prefixUrl = WELCOME_BACK_PREFIXES.male; }
        else { prefixText = "คุณผู้หญิง..."; prefixUrl = WELCOME_BACK_PREFIXES.female; }
    }

    const randomPhrase = WELCOME_BACK_PHRASES[Math.floor(Math.random() * WELCOME_BACK_PHRASES.length)];
    displayResponse(`${prefixText} ${randomPhrase.text}`);
    playAudioSequence([prefixUrl, randomPhrase.url], () => {
        window.isBusy = false;
        window.allowWakeWord = true;
        if (typeof startWakeWord === 'function') startWakeWord();
    });
}

// --- ระบบคัดกรองใบขับขี่ (ทำงานเฉพาะโหมดตู้คีออสก์) ---

function formatLicenseTypeByLang(type, isThai) {
    if (isThai) return type;
    return String(type || '')
        .replace(/รถจักรยานยนต์|มอเตอร์ไซค์/g, 'Motorcycle')
        .replace(/รถยนต์/g, 'Car')
        .replace(/รถบรรทุก/g, 'Truck')
        .replace(/สาธารณะ/g, 'Public Vehicle')
        .replace(/แบบชั่วคราว\s*\(2 ปี\)/g, 'Temporary (2-Year)')
        .replace(/แบบ 5 ปี/g, '5-Year')
        .replace(/\(ชั่วคราว\)/g, '(Temporary)')
        .replace(/\(5 ปี\)/g, '(5-Year)');
}

function copyChecklistText(encodedText, btnEl) {
    const text = decodeURIComponent(encodedText || '');
    const isTh = window.currentLang === 'th';
    const done = () => {
        if (!btnEl) return;
        const orig = btnEl.dataset.origText || btnEl.innerText;
        btnEl.dataset.origText = orig;
        btnEl.innerText = isTh ? '✅ คัดลอกรายการแล้ว' : '✅ Copied!';
        setTimeout(() => { btnEl.innerText = orig; }, 2200);
    };

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopyText(text, done));
    } else {
        fallbackCopyText(text, done);
    }
}

function fallbackCopyText(text, onDone) {
    try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        if (onDone) onDone();
    } catch (e) {}
}

function startLicenseCheck(type) {
    unlockMobileAudio();
    resetPrintGuideLock();
    forceStopAllMic();
    isAtHome = false;
    window.hasGreeted = true;
    window.hasLiffGreeted = true;
    if (!isLiffMode() && personInFrameTime === null) personInFrameTime = Date.now();
    updateInteractionTime();
    const fbContainer = document.getElementById('feedback-container');
    if (fbContainer) fbContainer.innerHTML = '';

    const isThai = window.currentLang === 'th';
    if (type.includes("รถบรรทุก") || type.includes("สาธารณะ")) {
        selectLicenseExpiry(type, '3to3', '');
        return;
    }
    const displayType = formatLicenseTypeByLang(type, isThai);
    const msg = isThai
        ? `ใบขับขี่ ${displayType} เดิมของท่าน เป็นแบบไหนครับ?`
        : `What type is your current ${displayType} license?`;
    displayResponse(msg);

    const scrollZone = document.querySelector('.scroll-zone');
    if (scrollZone) scrollZone.scrollTo({ top: 0, behavior: 'smooth' });

    if (!isLiffMode() && isThai) {
        playAudioLink("https://dlt-transport.github.io/sound/ใบขับขี่เดิมของท่าน_เป็นแบบไหนครับ.wav", () => { window.isBusy = false; });
    } else {
        speak(msg, () => { window.isBusy = false; });
    }

    renderOptionButtons([
        { th: "แบบชั่วคราว (2 ปี)", en: "Temporary (2 years)", action: () => { forceStopAllMic(); selectLicenseExpiry(type + " (ชั่วคราว)", '2to5', type); }, borderColor: "#a29bfe" },
        { th: "แบบบุคคล (5 ปี)", en: "Personal (5 years)", action: () => { forceStopAllMic(); selectLicenseExpiry(type + " (5 ปี)", '5to5', type); }, borderColor: "#6c5ce7" }
    ], { showHome: true });
}

function selectLicenseExpiry(type, period, baseType = '') {
    unlockMobileAudio();
    resetPrintGuideLock();
    if (!isLiffMode() && personInFrameTime === null) personInFrameTime = Date.now();
    updateInteractionTime();
    const fbContainer = document.getElementById('feedback-container');
    if (fbContainer) fbContainer.innerHTML = '';

    const isThai = window.currentLang === 'th';
    const displayType = formatLicenseTypeByLang(type, isThai);
    const msg = isThai
        ? `ใบขับขี่ ${displayType} ของท่าน หมดอายุหรือยังครับ?`
        : `Has your ${displayType} license expired?`;
    displayResponse(msg);

    const scrollZone = document.querySelector('.scroll-zone');
    if (scrollZone) scrollZone.scrollTo({ top: 0, behavior: 'smooth' });

    if (!isLiffMode() && isThai) {
        playAudioLink("https://dlt-transport.github.io/sound/ใบขับขี่ของท่าน_หมดอายุหรือยังครับ.wav", () => { window.isBusy = false; });
    } else {
        speak(msg, () => { window.isBusy = false; });
    }

    renderOptionButtons([
        { th: "✅ ยังไม่หมดอายุ / ไม่เกิน 1 ปี", en: "✅ Not expired / Under 1 year", action: () => { forceStopAllMic(); showLicenseChecklist(type, period, 'normal', baseType); }, borderColor: "#28a745" },
        { th: "⚠️ หมดอายุเกิน 1 ปี (ไม่เกิน 3 ปี)", en: "⚠️ Expired 1-3 years", action: () => { forceStopAllMic(); showLicenseChecklist(type, period, 'over1', baseType); }, borderColor: "#ffc107" },
        { th: "❌ หมดอายุเกิน 3 ปี", en: "❌ Expired over 3 years", action: () => { forceStopAllMic(); showLicenseChecklist(type, period, 'over3', baseType); }, borderColor: "#dc3545" }
    ], {
        showHome: true,
        backAction: baseType ? () => { forceStopAllMic(); startLicenseCheck(baseType); } : null
    });
}

let _printGuideLockUntil = 0;
let _printGuideInFlight = false;
let _lastPrintGuideSignature = '';
let _printGuideAutoHomeTimer = null;

function resetPrintGuideLock() {
    _printGuideInFlight = false;
    _printGuideLockUntil = 0;
    _lastPrintGuideSignature = '';
    if (_printGuideAutoHomeTimer) {
        clearTimeout(_printGuideAutoHomeTimer);
        _printGuideAutoHomeTimer = null;
    }
}

function handlePrintGuideClick(btnEl, displayType, note, docsText, signature) {
    const now = Date.now();
    const isTh = window.currentLang === 'th';

    if (_printGuideInFlight || (now < _printGuideLockUntil && signature === _lastPrintGuideSignature)) {
        if (btnEl) {
            btnEl.disabled = true;
            btnEl.innerText = isTh ? "⏳ กำลังพิมพ์ กรุณารอสักครู่..." : "⏳ Printing, please wait...";
        }
        return;
    }

    _printGuideInFlight = true;
    _lastPrintGuideSignature = signature;
    _printGuideLockUntil = now + 20000;

    if (btnEl) {
        btnEl.disabled = true;
        btnEl.dataset.origLabel = btnEl.innerText;
        btnEl.innerText = isTh ? "⏳ กำลังส่งคำสั่งพิมพ์..." : "⏳ Sending print job...";
    }

    const startAutoHome = () => {
        if (btnEl) {
            btnEl.innerText = isTh ? "✅ ส่งพิมพ์เรียบร้อย กำลังกลับหน้าหลัก..." : "✅ Printed! Returning to home...";
        }
        if (_printGuideAutoHomeTimer) clearTimeout(_printGuideAutoHomeTimer);
        _printGuideAutoHomeTimer = setTimeout(() => {
            _printGuideAutoHomeTimer = null;
            _printGuideInFlight = false;
            if (typeof backToHomeKeepPerson === 'function') {
                resetPrintGuideLock();
                backToHomeKeepPerson();
            }
        }, 6000);
    };

    try {
        const printJob = (typeof printLicenseNote === 'function')
            ? printLicenseNote(displayType, note, docsText)
            : window.print();

        Promise.resolve(printJob)
            .then(() => startAutoHome())
            .catch((err) => {
                console.error("Print guide error:", err);
                resetPrintGuideLock();
                if (btnEl) {
                    btnEl.disabled = false;
                    btnEl.innerText = btnEl.dataset.origLabel || (isTh ? "🖨️ ปริ้นใบนำทาง" : "🖨️ Print Guide");
                }
            });
    } catch (err) {
        console.error("Print guide error:", err);
        resetPrintGuideLock();
        if (btnEl) {
            btnEl.disabled = false;
            btnEl.innerText = btnEl.dataset.origLabel || (isTh ? "🖨️ ปริ้นใบนำทาง" : "🖨️ Print Guide");
        }
    }
}

function showLicenseChecklist(type, period, expiry, baseType = '') {
    unlockMobileAudio();
    resetPrintGuideLock();
    if (!isLiffMode() && personInFrameTime === null) personInFrameTime = Date.now();
    updateInteractionTime();
    const fbContainer = document.getElementById('feedback-container');
    if (fbContainer) fbContainer.innerHTML = '';

    const isLiff = isLiffMode();
    sendGeccLog('NONG_NAMTANG', isLiff ? 'LINE_LIFF' : 'KIOSK', 'LICENSE_CHECK', `${type} (${expiry})`, 'BUTTON', 'SUCCESS');
    const isThai = window.currentLang === 'th';
    const displayType = formatLicenseTypeByLang(type, isThai);

    const faqContainer = document.getElementById('faq-container');
    if (faqContainer) faqContainer.innerHTML = '';

    let docs = isThai
        ? ["บัตรประชาชน (ตัวจริง)", "ใบขับขี่เดิม", "ใบรับรองแพทย์ (ไม่เกิน 1 เดือน)"]
        : ["Original ID Card", "Current Driver License", "Medical Certificate (issued within 1 month)"];
    let note = "";

    if (period === '3to3') {
        if (expiry === 'normal' || expiry === 'over1') {
            note = isThai
                ? "อบรมออนไลน์ 2 ชม. และทดสอบสมรรถภาพร่างกาย + เช็คประวัติอาชญากรรม"
                : "2-hour online training + physical fitness test + criminal background check";
            docs.push(isThai ? "ผลผ่านการอบรมออนไลน์" : "Online training completion proof");
        } else if (expiry === 'over3') {
            note = isThai
                ? "อบรมออนไลน์ 2 ชม. + ทดสอบสมรรถภาพ + สอบขับรถใหม่ + เช็คประวัติอาชญากรรม"
                : "2-hour online training + physical test + practical driving test + criminal background check";
            docs.push(isThai ? "ผลผ่านการอบรมออนไลน์" : "Online training completion proof");
        }
    } else if (period === '2to5') {
        if (expiry === 'normal') {
            note = isThai ? "เปลี่ยนเป็น 5 ปี: ไม่ต้องอบรม ต่อได้ทันที" : "Upgrade to 5-year: No training required, can renew immediately";
        } else if (expiry === 'over1') {
            note = isThai ? "ขาดเกิน 1 ปี: อบรมสำนักงาน 5 ชม. และสอบข้อเขียนใหม่" : "Expired 1-3 years: 5-hour in-office training + retake written exam";
        } else if (expiry === 'over3') {
            note = isThai ? "ขาดเกิน 3 ปี: อบรมสำนักงาน 5 ชม. สอบข้อเขียนและสอบขับรถใหม่" : "Expired over 3 years: 5-hour in-office training + written and practical driving exams";
        }
    } else if (period === '5to5') {
        if (expiry === 'normal') {
            docs.push(isThai ? "ผลผ่านการอบรมออนไลน์ (1 ชม.)" : "Online training completion proof (1 hr)");
            note = isThai ? "ต่ออายุ 5 ปี: อบรมออนไลน์ DLT e-Learning 1 ชม." : "5-year renewal: Complete 1-hour DLT e-Learning online training";
        } else if (expiry === 'over1') {
            docs.push(isThai ? "ผลผ่านการอบรมออนไลน์ (2 ชม.)" : "Online training completion proof (2 hrs)");
            note = isThai ? "ขาดเกิน 1 ปี: อบรมออนไลน์ 2 ชม. และต้องสอบข้อเขียนใหม่" : "Expired 1-3 years: 2-hour online training + retake written exam";
        } else if (expiry === 'over3') {
            docs.push(isThai ? "ผลผ่านการอบรมออนไลน์ (2 ชม.)" : "Online training completion proof (2 hrs)");
            note = isThai
                ? "ขาดเกิน 3 ปี: อบรม 2 ชม. (DLT e-Learning หรือที่ขนส่ง) + สอบข้อเขียน + สอบขับรถใหม่"
                : "Expired over 3 years: 2-hour training (DLT e-Learning or DLT office) + written and practical driving exams";
        }
    }

    const printBtnLabel = isThai ? "🖨️ ปริ้นใบนำทาง" : "🖨️ Print Guide";
    const backBtnLabel  = isThai ? "⬅️ ย้อนกลับ" : "⬅️ Back";
    const homeBtnLabel  = isThai ? "🏠 กลับหน้าหลัก" : "🏠 Back to Home";
    const docsText = docs.join('\n');
    const signature = `${type}|${period}|${expiry}`;
    const needsOnlineTraining = /e-Learning|อบรมออนไลน์|online training/i.test(note + ' ' + docsText);

    let checklistHTML = "";
    docs.forEach((d, idx) => {
        checklistHTML += `<div class="check-item" onclick="document.getElementById('chk-${idx}').click()"><input type="checkbox" class="doc-check" id="chk-${idx}" onchange="checkChecklist()" onclick="event.stopPropagation()"><label>${d}</label></div>`;
    });

    const safeType = escapeHtmlSafe(displayType);
    const safeNote = escapeHtmlSafe(note);
    const encodedType = encodeURIComponent(displayType);
    const encodedNote = encodeURIComponent(note);
    const encodedDocs = encodeURIComponent(docsText);
    const encodedRawType = encodeURIComponent(type || '');
    const encodedPeriod = encodeURIComponent(period || '');
    const encodedBaseType = encodeURIComponent(baseType || '');
    const copyPayload = encodeURIComponent(`📋 เอกสารต่อใบขับขี่: ${displayType}\n💡 ${note}\n\nสิ่งที่ต้องเตรียม:\n- ${docs.join('\n- ')}`);

    const primaryActionHtml = isLiff
        ? `
            ${needsOnlineTraining ? `<a href="https://www.dlt-elearning.com/" target="_blank" rel="noopener noreferrer" style="width:100%; box-sizing:border-box; text-align:center; padding:11px 14px; border-radius:10px; background:#00b894; color:#ffffff; font-family:'Sarabun',sans-serif; font-size:15px; font-weight:700; text-decoration:none;">🎓 ${isThai ? 'ไปหน้าอบรมออนไลน์ (DLT e-Learning)' : 'Open DLT e-Learning'}</a>` : ''}
            <button type="button" onclick="copyChecklistText('${copyPayload}', this)" style="width:100%; padding:11px 14px; border-radius:10px; border:1.5px solid #0984e3; background:#eef7ff; color:#0984e3; font-family:'Sarabun',sans-serif; font-size:15px; font-weight:700; cursor:pointer;">📋 ${isThai ? 'คัดลอกรายการเอกสารเก็บไว้' : 'Copy Document Checklist'}</button>
          `
        : `<button type="button" id="btnPrintGuide" style="display:none;" onclick="handlePrintGuideClick(this, decodeURIComponent('${encodedType}'), decodeURIComponent('${encodedNote}'), decodeURIComponent('${encodedDocs}'), '${escapeHtmlSafe(signature)}')">${printBtnLabel}</button>`;

    const resultHTML = `
        <div class="checklist-card">
            <strong style="font-size:20px;">${safeType}</strong><br>
            <div style="background:#e8f0fe; color:#1a73e8; padding:12px; border-radius:8px; margin-top:10px; font-weight:bold;">💡 ${safeNote}</div>
            <hr style="margin:14px 0; border:0; border-top:1px solid #eee;">
            ${checklistHTML}
            <div style="display:flex; flex-wrap:wrap; gap:10px; margin-top:14px; align-items:center;">
                ${primaryActionHtml}
                <button type="button" id="btnBackStepChecklist" onclick="resetPrintGuideLock(); selectLicenseExpiry(decodeURIComponent('${encodedRawType}'), decodeURIComponent('${encodedPeriod}'), decodeURIComponent('${encodedBaseType}'));" style="flex:1; padding:10px 14px; border-radius:10px; border:1.5px solid #b2bec3; background:#f8f9fa; color:#2d3436; font-family:'Sarabun',sans-serif; font-size:15px; font-weight:700; cursor:pointer;">${backBtnLabel}</button>
                <button type="button" id="btnBackHomeChecklist" onclick="backToHomeKeepPerson();" style="flex:1; padding:10px 14px; border-radius:10px; border:1.5px solid #6c5ce7; background:#ffffff; color:#4834d4; font-family:'Sarabun',sans-serif; font-size:15px; font-weight:700; cursor:pointer;">${homeBtnLabel}</button>
            </div>
        </div>`;
    displayResponse(resultHTML);

    const scrollZone = document.querySelector('.scroll-zone');
    if (scrollZone) scrollZone.scrollTo({ top: 0, behavior: 'smooth' });

    if (!isLiff && isThai) {
        playAudioLink("https://dlt-transport.github.io/sound/กรุณาตรวจสอบเอกสารให้ครบถ้วน_เพื่อพิมพ์ใบนำทางครับ.wav");
    } else if (isLiff) {
        const liffSpoken = isThai
            ? `${displayType} ${note} กรุณาเตรียมเอกสารตามรายการด้านล่างได้เลยครับ`
            : `${displayType}. ${note}. Please prepare the documents listed below.`;
        speak(liffSpoken, () => { window.isBusy = false; });
    } else {
        speak("Please check all items to print your guide.");
    }
}

function checkChecklist() {
    updateInteractionTime();
    if (_printGuideInFlight) return;
    const checks = document.querySelectorAll('.doc-check');
    const printBtn = document.getElementById('btnPrintGuide');
    if (!printBtn) return;
    const allChecked = checks.length > 0 && Array.from(checks).every(c => c.checked);
    if (allChecked) { printBtn.classList.add('show-btn'); printBtn.style.setProperty('display', 'block', 'important'); }
    else { printBtn.classList.remove('show-btn'); printBtn.style.setProperty('display', 'none', 'important'); }
}

// =========================================================================
// 🧮 เครื่องมือช่วยเช็กภาษีรถ / ตรอ. / ม.79 แบบโต้ตอบ (ใช้ได้ทั้ง Kiosk & LIFF)
// =========================================================================

function startTaxChecker() {
    unlockMobileAudio();
    resetPrintGuideLock();
    forceStopAllMic();
    isAtHome = false;
    window.hasGreeted = true;
    window.hasLiffGreeted = true;
    if (!isLiffMode() && personInFrameTime === null) personInFrameTime = Date.now();
    updateInteractionTime();
    const fbContainer = document.getElementById('feedback-container');
    if (fbContainer) fbContainer.innerHTML = '';

    const isTh = window.currentLang === 'th';
    const msg = isTh
        ? "🧮 เช็กเงื่อนไขต่อภาษี / ตรอ. / ม.79 — กรุณาเลือกประเภทรถของท่านครับ:"
        : "🧮 Vehicle Tax & Inspection Checker — Please select your vehicle type:";
    displayResponse(msg);

    const scrollZone = document.querySelector('.scroll-zone');
    if (scrollZone) scrollZone.scrollTo({ top: 0, behavior: 'smooth' });

    speak(isTh ? "กรุณาเลือกประเภทรถที่ต้องการเช็กภาษีได้เลยครับ" : "Please select your vehicle type.", () => { window.isBusy = false; });

    renderOptionButtons([
        { th: "🚗 รถยนต์ส่วนบุคคล (เก๋ง / กระบะ / ตู้)", en: "🚗 Personal Car / Pickup / Van", action: () => selectTaxStatus('car'), borderColor: "#6c5ce7" },
        { th: "🏍️ รถจักรยานยนต์", en: "🏍️ Motorcycle", action: () => selectTaxStatus('moto'), borderColor: "#00b894" },
        { th: "🚛 รถบรรทุก / รถขนส่ง", en: "🚛 Truck / Commercial Vehicle", action: () => selectTaxStatus('truck'), borderColor: "#e17055" }
    ], { showHome: true });
}

function selectTaxStatus(vehicleType) {
    unlockMobileAudio();
    resetPrintGuideLock();
    if (!isLiffMode() && personInFrameTime === null) personInFrameTime = Date.now();
    updateInteractionTime();

    const isTh = window.currentLang === 'th';
    const vLabel = vehicleType === 'car'
        ? (isTh ? 'รถยนต์ส่วนบุคคล' : 'Personal Car')
        : (vehicleType === 'moto' ? (isTh ? 'รถจักรยานยนต์' : 'Motorcycle') : (isTh ? 'รถบรรทุก/ขนส่ง' : 'Truck/Commercial'));

    const msg = isTh
        ? `${vLabel}ของท่าน มีอายุรถหรือสถานะภาษีแบบไหนครับ?`
        : `What is the age or tax status of your ${vLabel}?`;
    displayResponse(msg);

    const scrollZone = document.querySelector('.scroll-zone');
    if (scrollZone) scrollZone.scrollTo({ top: 0, behavior: 'smooth' });

    speak(msg, () => { window.isBusy = false; });

    let options = [];
    if (vehicleType === 'car') {
        options = [
            { th: "✅ อายุไม่เกิน 7 ปี (ไม่ขาด / ขาดไม่เกิน 1 ปี)", en: "✅ Under 7 years old (Valid / <1 yr overdue)", action: () => showTaxResult('car', 'new_ok'), borderColor: "#28a745" },
            { th: "🔍 อายุเกิน 7 ปี (ไม่ขาด / ขาดไม่เกิน 1 ปี)", en: "🔍 Over 7 years old (Valid / <1 yr overdue)", action: () => showTaxResult('car', 'old_ok'), borderColor: "#0984e3" },
            { th: "⚠️ ภาษีขาดเกิน 1 ปี (ไม่เกิน 3 ปี)", en: "⚠️ Tax overdue 1-3 years", action: () => showTaxResult('car', 'over1'), borderColor: "#ffc107" },
            { th: "🚨 ภาษีขาดเกิน 3 ปี (ทะเบียนระงับ ม.79)", en: "🚨 Tax overdue over 3 years (Suspended)", action: () => showTaxResult('car', 'over3'), borderColor: "#dc3545" }
        ];
    } else if (vehicleType === 'moto') {
        options = [
            { th: "✅ อายุไม่เกิน 5 ปี (ไม่ขาด / ขาดไม่เกิน 1 ปี)", en: "✅ Under 5 years old (Valid / <1 yr overdue)", action: () => showTaxResult('moto', 'new_ok'), borderColor: "#28a745" },
            { th: "🔍 อายุเกิน 5 ปี (ไม่ขาด / ขาดไม่เกิน 1 ปี)", en: "🔍 Over 5 years old (Valid / <1 yr overdue)", action: () => showTaxResult('moto', 'old_ok'), borderColor: "#0984e3" },
            { th: "⚠️ ภาษีขาดเกิน 1 ปี (ไม่เกิน 3 ปี)", en: "⚠️ Tax overdue 1-3 years", action: () => showTaxResult('moto', 'over1'), borderColor: "#ffc107" },
            { th: "🚨 ภาษีขาดเกิน 3 ปี (ทะเบียนระงับ ม.79)", en: "🚨 Tax overdue over 3 years (Suspended)", action: () => showTaxResult('moto', 'over3'), borderColor: "#dc3545" }
        ];
    } else {
        options = [
            { th: "✅ ภาษีไม่ขาด / ขาดไม่เกิน 1 ปี", en: "✅ Valid / Under 1 year overdue", action: () => showTaxResult('truck', 'normal'), borderColor: "#28a745" },
            { th: "⚠️ ภาษีขาดเกิน 1 ปี (ไม่เกิน 3 ปี)", en: "⚠️ Tax overdue 1-3 years", action: () => showTaxResult('truck', 'over1'), borderColor: "#ffc107" },
            { th: "🚨 ภาษีขาดเกิน 3 ปี (ทะเบียนระงับ)", en: "🚨 Tax overdue over 3 years (Suspended)", action: () => showTaxResult('truck', 'over3'), borderColor: "#dc3545" }
        ];
    }

    renderOptionButtons(options, {
        showHome: true,
        backAction: () => startTaxChecker()
    });
}

function showTaxResult(vehicleType, status) {
    unlockMobileAudio();
    resetPrintGuideLock();
    if (!isLiffMode() && personInFrameTime === null) personInFrameTime = Date.now();
    updateInteractionTime();
    const fbContainer = document.getElementById('feedback-container');
    if (fbContainer) fbContainer.innerHTML = '';
    const faqContainer = document.getElementById('faq-container');
    if (faqContainer) faqContainer.innerHTML = '';

    const isTh = window.currentLang === 'th';
    const isLiff = isLiffMode();
    sendGeccLog('NONG_NAMTANG', isLiff ? 'LINE_LIFF' : 'KIOSK', 'TAX_CHECK', `${vehicleType}:${status}`, 'BUTTON', 'SUCCESS');

    let title = '', inspectText = '', channelText = '', note = '', docs = [], canOnline = false, needsDltInspect = false;

    if (vehicleType === 'car' || vehicleType === 'moto') {
        const isCar = vehicleType === 'car';
        const vName = isCar ? (isTh ? 'รถยนต์ส่วนบุคคล' : 'Personal Car') : (isTh ? 'รถจักรยานยนต์' : 'Motorcycle');
        const ageLimit = isCar ? 7 : 5;

        if (status === 'new_ok') {
            title = isTh ? `${vName} (อายุไม่เกิน ${ageLimit} ปี)` : `${vName} (Under ${ageLimit} yrs)`;
            inspectText = isTh ? 'ไม่ต้องตรวจสภาพ ตรอ. (ยกเว้นรถติดแก๊สต้องมีใบรับรองตรวจถัง)' : 'No inspection required (except LPG/CNG vehicles)';
            channelText = isTh ? 'ต่อออนไลน์ได้ทันที หรือที่สำนักงานขนส่งทั่วประเทศ' : 'Eligible for online renewal or any DLT office';
            note = isTh ? 'ต่อล่วงหน้าได้ 90 วัน • หากขาดต่อมีเงินเพิ่มร้อยละ 1 ต่อเดือน' : 'Can renew up to 90 days in advance • 1%/month late surcharge';
            docs = isTh
                ? ['สมุดคู่มือจดทะเบียนรถ (ตัวจริงหรือสำเนา)', 'พ.ร.บ. ที่ยังไม่หมดอายุ']
                : ['Vehicle Registration Book (original or copy)', 'Valid Compulsory Insurance (Por Ror Bor)'];
            canOnline = true;
        } else if (status === 'old_ok') {
            title = isTh ? `${vName} (อายุเกิน ${ageLimit} ปี)` : `${vName} (Over ${ageLimit} yrs)`;
            inspectText = isTh ? 'ต้องนำรถตรวจสภาพที่ ตรอ. ก่อนต่อภาษี (ผลตรวจใช้ได้ 3 เดือน)' : 'Must pass inspection at a private inspection center (Tor Ror Or)';
            channelText = isTh ? 'เมื่อตรวจ ตรอ. และมี พ.ร.บ. แล้ว ต่อออนไลน์หรือที่สำนักงานขนส่งได้' : 'After inspection, renew online or at any DLT office';
            note = isTh ? 'หากรถติดแก๊ส LPG/CNG ต้องมีใบรับรองการตรวจและทดสอบถังแก๊สด้วย' : 'LPG/CNG vehicles also require a valid gas tank inspection certificate';
            docs = isTh
                ? ['สมุดคู่มือจดทะเบียนรถ (ตัวจริงหรือสำเนา)', 'ใบรับรองการตรวจสภาพรถ (ตรอ.)', 'พ.ร.บ. ที่ยังไม่หมดอายุ']
                : ['Vehicle Registration Book (original or copy)', 'Inspection Certificate (Tor Ror Or)', 'Valid Compulsory Insurance'];
            canOnline = true;
        } else if (status === 'over1') {
            title = isTh ? `${vName} (ภาษีขาดเกิน 1–3 ปี)` : `${vName} (Overdue 1–3 yrs)`;
            inspectText = isTh ? 'ต้องตรวจสภาพรถ (ตรอ. หรือสำนักงานขนส่ง) ไม่ว่ารถจะอายุกี่ปี' : 'Vehicle inspection required regardless of vehicle age';
            channelText = isTh ? 'ยื่นต่อภาษีได้ที่สำนักงานขนส่ง (ชำระภาษีย้อนหลัง + เงินเพิ่มร้อยละ 1/เดือน)' : 'Renew at DLT office (back tax + 1%/month surcharge)';
            note = isTh ? 'รีบต่อก่อนครบ 3 ปี เพื่อไม่ให้ทะเบียนถูกระงับตาม ม.79 ครับ' : 'Renew before 3 years overdue to avoid registration suspension';
            docs = isTh
                ? ['สมุดคู่มือจดทะเบียนรถ (ตัวจริงหรือสำเนา)', 'ใบรับรองการตรวจสภาพรถ (ตรอ.)', 'พ.ร.บ. ที่ยังไม่หมดอายุ']
                : ['Vehicle Registration Book', 'Inspection Certificate', 'Valid Compulsory Insurance'];
            needsDltInspect = true;
        } else {
            title = isTh ? `${vName} (ขาดเกิน 3 ปี • ระงับทะเบียน ม.79)` : `${vName} (Over 3 yrs • Suspended)`;
            inspectText = isTh ? 'ต้องนำรถมาตรวจสภาพที่สำนักงานขนส่ง เพื่อขอจดทะเบียนใหม่' : 'Must bring vehicle to DLT office for inspection and re-registration';
            channelText = isTh ? 'ต้องมาดำเนินการที่สำนักงานขนส่งเท่านั้น (ไม่สามารถต่อออนไลน์ได้)' : 'Must apply in person at DLT office (cannot renew online)';
            note = isTh ? 'ขั้นตอน: 1) แจ้งเลิกใช้รถและชำระภาษีย้อนหลัง+เงินเพิ่ม 2) นำรถตรวจสภาพจดทะเบียนใหม่ (ได้ป้ายใหม่)' : 'Steps: 1) Settle back tax & cancel suspended plate 2) Inspect vehicle and re-register';
            docs = isTh
                ? ['สมุดคู่มือจดทะเบียนรถ (ตัวจริง)', 'บัตรประชาชนเจ้าของรถ (ตัวจริง)', 'แผ่นป้ายทะเบียนเดิม (ถ้าหายแจ้งบันทึกถ้อยคำที่ขนส่ง)', 'พ.ร.บ. ฉบับใหม่ (สำหรับการจดทะเบียนใหม่)', 'หนังสือมอบอำนาจติดอากร 10 บาท + สำเนาบัตร (กรณีมอบอำนาจ)']
                : ['Original Registration Book', 'Owner ID Card', 'Original License Plate', 'New Compulsory Insurance', 'Power of Attorney (if applying by proxy)'];
            needsDltInspect = true;
        }
    } else {
        const vName = isTh ? 'รถบรรทุก / รถขนส่ง' : 'Truck / Commercial Vehicle';
        if (status === 'over3') {
            title = isTh ? `${vName} (ภาษีขาดเกิน 3 ปี)` : `${vName} (Overdue >3 yrs)`;
            inspectText = isTh ? 'ต้องนำรถมาตรวจสภาพที่สำนักงานขนส่ง และติดต่อกลุ่มงานทะเบียน/ประกอบการ' : 'Must inspect at DLT office and contact registration/permit counter';
            channelText = isTh ? 'ดำเนินการที่สำนักงานขนส่งในเขตพื้นที่จดทะเบียน' : 'Apply at registered DLT office';
            note = isTh ? 'ต้องชำระภาษีย้อนหลังพร้อมเงินเพิ่ม และดำเนินการด้านใบอนุญาตประกอบการให้เรียบร้อย' : 'Back tax, surcharge, and transport permit verification required';
            docs = isTh
                ? ['สมุดคู่มือจดทะเบียนรถ (ตัวจริง)', 'พ.ร.บ. ที่ยังไม่หมดอายุ', 'หลักฐานการตรวจสภาพรถ', 'สำเนาใบอนุญาตประกอบการขนส่ง', 'บัตรประชาชนเจ้าของรถ / หนังสือรับรองนิติบุคคล']
                : ['Original Registration Book', 'Valid Insurance', 'Inspection Proof', 'Transport Business Permit Copy', 'Owner ID / Company Certificate'];
            needsDltInspect = true;
        } else {
            title = status === 'over1'
                ? (isTh ? `${vName} (ภาษีขาดเกิน 1–3 ปี)` : `${vName} (Overdue 1–3 yrs)`)
                : (isTh ? `${vName} (ต่อภาษีประจำปี)` : `${vName} (Annual Tax)`);
            inspectText = isTh ? 'ต้องตรวจสภาพรถตามรอบที่สำนักงานขนส่ง หรือสถานตรวจสภาพรถที่ได้รับอนุญาต' : 'Inspection required at DLT office or accredited station';
            channelText = isTh ? 'ยื่นชำระภาษีได้ที่สำนักงานขนส่ง (หากขาดต่อมีเงินเพิ่มร้อยละ 1 ต่อเดือน)' : 'Pay tax at DLT office (1%/month surcharge if overdue)';
            note = isTh ? 'กรุณาตรวจสอบวันสิ้นอายุใบอนุญาตประกอบการขนส่งและ พ.ร.บ. ให้พร้อมก่อนยื่นครับ' : 'Ensure transport permit and insurance are valid before applying';
            docs = isTh
                ? ['สมุดคู่มือจดทะเบียนรถ', 'พ.ร.บ. ที่ยังไม่หมดอายุ', 'หลักฐานการตรวจสภาพรถ (กรณีครบกำหนดตรวจ)', 'สำเนาใบอนุญาตประกอบการขนส่ง (ถ้ามี)']
                : ['Registration Book', 'Valid Insurance', 'Inspection Certificate (if due)', 'Transport Permit Copy (if applicable)'];
            needsDltInspect = true;
        }
    }

    const docsHtml = docs.map((d, idx) =>
        `<div class="check-item" onclick="document.getElementById('tax-chk-${idx}').click()"><input type="checkbox" id="tax-chk-${idx}" onclick="event.stopPropagation()"><label>${escapeHtmlSafe(d)}</label></div>`
    ).join('');

    const copyPayload = encodeURIComponent(`🧮 ผลเช็กภาษีรถ: ${title}\n🔍 การตรวจสภาพ: ${inspectText}\n📍 ช่องทาง: ${channelText}\n💡 หมายเหตุ: ${note}\n\nเอกสารที่ต้องเตรียม:\n- ${docs.join('\n- ')}`);

    const actionButtonsHtml = isLiff
        ? `
            ${canOnline ? `<a href="https://eservice.dlt.go.th/" target="_blank" rel="noopener noreferrer" style="width:100%; box-sizing:border-box; text-align:center; padding:11px 14px; border-radius:10px; background:#00b894; color:#ffffff; font-family:'Sarabun',sans-serif; font-size:15px; font-weight:700; text-decoration:none;">🌐 ${isTh ? 'ต่อภาษีออนไลน์ (eservice.dlt.go.th)' : 'Renew Online (DLT e-Service)'}</a>` : ''}
            <button type="button" onclick="copyChecklistText('${copyPayload}', this)" style="width:100%; padding:11px 14px; border-radius:10px; border:1.5px solid #0984e3; background:#eef7ff; color:#0984e3; font-family:'Sarabun',sans-serif; font-size:15px; font-weight:700; cursor:pointer;">📋 ${isTh ? 'คัดลอกรายการเอกสารเก็บไว้' : 'Copy Document Checklist'}</button>
          `
        : (needsDltInspect && typeof openQueueModal === 'function'
            ? `<button type="button" onclick="openQueueModal()" style="width:100%; padding:12px 14px; border-radius:10px; border:none; background:#00b894; color:#ffffff; font-family:'Sarabun',sans-serif; font-size:16px; font-weight:700; cursor:pointer;">🎟️ ${isTh ? 'รับบัตรคิวงานตรวจสภาพรถ' : 'Get Vehicle Inspection Queue'}</button>`
            : '');

    const resultHTML = `
        <div class="checklist-card">
            <strong style="font-size:20px; color:#0984e3;">🧮 ${escapeHtmlSafe(title)}</strong>
            <div style="background:#eef7ff; color:#0c5460; padding:10px 12px; border-radius:8px; margin-top:10px; font-size:15px; line-height:1.5;">
                <div><b>🔍 ${isTh ? 'การตรวจสภาพ:' : 'Inspection:'}</b> ${escapeHtmlSafe(inspectText)}</div>
                <div><b>📍 ${isTh ? 'ช่องทาง:' : 'Channel:'}</b> ${escapeHtmlSafe(channelText)}</div>
                <div style="margin-top:4px; color:#4834d4;"><b>💡 ${isTh ? 'หมายเหตุ:' : 'Note:'}</b> ${escapeHtmlSafe(note)}</div>
            </div>
            <hr style="margin:12px 0; border:0; border-top:1px solid #eee;">
            ${docsHtml}
            <div style="display:flex; flex-wrap:wrap; gap:10px; margin-top:14px; align-items:center;">
                ${actionButtonsHtml}
                <button type="button" onclick="selectTaxStatus('${vehicleType}')" style="flex:1; padding:10px 14px; border-radius:10px; border:1.5px solid #b2bec3; background:#f8f9fa; color:#2d3436; font-family:'Sarabun',sans-serif; font-size:15px; font-weight:700; cursor:pointer;">${isTh ? '⬅️ ย้อนกลับ' : '⬅️ Back'}</button>
                <button type="button" onclick="backToHomeKeepPerson()" style="flex:1; padding:10px 14px; border-radius:10px; border:1.5px solid #6c5ce7; background:#ffffff; color:#4834d4; font-family:'Sarabun',sans-serif; font-size:15px; font-weight:700; cursor:pointer;">${isTh ? '🏠 กลับหน้าหลัก' : '🏠 Back to Home'}</button>
            </div>
        </div>`;

    displayResponse(resultHTML);
    const scrollZone = document.querySelector('.scroll-zone');
    if (scrollZone) scrollZone.scrollTo({ top: 0, behavior: 'smooth' });

    const spokenSummary = isTh
        ? `${title} ${inspectText} ${channelText}`
        : `${title}. ${inspectText}. ${channelText}`;
    speak(spokenSummary, () => { window.isBusy = false; });
}

function updateInteractionTime() {
    lastSeenTime = Date.now();
    if (typeof walkAwayTimer !== 'undefined' && walkAwayTimer !== null) {
        clearTimeout(walkAwayTimer);
        walkAwayTimer = null;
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

// --- ระบบประมวลผลคำตอบ (Smart Local Engine) ---

function getResponse(userQuery) {
    if (!userQuery) return;
    if (!window.localDatabase) {
        displayResponse(window.currentLang === 'th'
            ? "กำลังโหลดฐานข้อมูลสักครู่ กรุณาลองอีกครั้งครับ..."
            : "Loading database, please try again in a moment...");
        return;
    }

    lastAskedQuestion = userQuery;
    const currentInputMethod = window._lastInputMethod || 'TEXT';
    window._lastInputMethod = 'TEXT';
    const currentChannel = isLiffMode() ? 'LINE_LIFF' : 'KIOSK';
    window._lastMatchMeta = null;
    const fbContainer = document.getElementById('feedback-container');
    if (fbContainer) fbContainer.innerHTML = "";

    logQuestionToSheet(userQuery);
    stopAllSpeech();

    isAtHome = false;
    window.hasGreeted = true;
    window.hasLiffGreeted = true;
    if (!isLiffMode() && personInFrameTime === null) personInFrameTime = Date.now();
    updateInteractionTime();
    window.isBusy = true;
    updateLottie('thinking');

    const query = userQuery.toLowerCase().trim().replace(/[?？!！]/g, "");
    const isLicense = query.includes("ใบขับขี่") || query.includes("license");
    const isRenew = query.includes("ต่อ") || query.includes("renew");

    const hasSpecificRenewDetail = /(ชั่วคราว|2\s*ปี|5\s*ปี|ทุกประเภท|ขนส่ง|รถบรรทุก|สาธารณะ|ท\.?\s*[1-4]|บ\.?\s*[1-4]|วันไหน|กี่โมง|เปิดรับ|จองคิว|กี่บาท|ค่าธรรมเนียม|อบรม|หมดอายุ|ขาดเกิน|temporary|2\s*year|5\s*year|truck|public)/i.test(query);
    if (!isLiffMode() && isLicense && isRenew && !hasSpecificRenewDetail) {
        forceStopAllMic();
        const askMsg = (window.currentLang === 'th') ? "ใบขับขี่ของท่านเป็นแบบชั่วคราว หรือแบบ 5 ปีครับ?" : "Is it Temporary or 5-year?";
        displayResponse(askMsg);

        const scrollZone = document.querySelector('.scroll-zone');
        if (scrollZone) scrollZone.scrollTo({ top: 0, behavior: 'smooth' });

        if (window.currentLang === 'th') {
            playAudioLink("https://dlt-transport.github.io/sound/ใบขับขี่ของท่านเป็นแบบชั่วคราวหรือแบบ5ปีครับ.wav", () => {
                window.isBusy = false;
            });
        } else {
            speak(askMsg, () => { window.isBusy = false; });
        }

        renderOptionButtons([
            { th: "แบบชั่วคราว (2 ปี)", en: "Temporary (2 years)", s_th: "ต่อใบขับขี่ชั่วคราว", s_en: "renew temporary license", action: () => { forceStopAllMic(); selectLicenseExpiry("ใบขับขี่ (ชั่วคราว)", '2to5'); }, borderColor: "#a29bfe" },
            { th: "แบบ 5 ปี", en: "5-year type", s_th: "ต่อใบขับขี่ 5 ปี เป็น 5 ปี", s_en: "renew 5 year license", action: () => { forceStopAllMic(); selectLicenseExpiry("ใบขับขี่ (5 ปี)", '5to5'); }, borderColor: "#6c5ce7" }
        ], { showHome: true });
        return;
    }

    try {
        const result = runSmartLocalSearch(userQuery);
        const scrollZone = document.querySelector('.scroll-zone');
        if (scrollZone) scrollZone.scrollTo({ top: 0, behavior: 'smooth' });

        if (result.type === 'DIRECT') {
            displayResponse(result.speakText);
            speak(result.speakText, () => { window.isBusy = false; });
            return;
        }

        if (result.type === 'CLARIFY' || result.type === 'SUGGEST') {
            renderInlineSuggestionCard(result.message, result.suggestions);
            speak(result.message, () => { window.isBusy = false; });
            return;
        }

        if (result.type === 'MATCH') {
            window._lastMatchMeta = {
                sheetName: result.sheetName || '',
                label: result.label || '',
                isFollowUp: !!result.isFollowUp,
                hasTopicEntity: !!result.hasTopicEntity
            };
            sendGeccLog('NONG_NAMTANG', currentChannel, 'QA_AI', result.label || 'MATCH', currentInputMethod, 'SUCCESS');

            if (result.focused) {
                renderFocusedResponseCard(result.focused, result.answer, result.subIntent, result.label, result.altSuggestion, result.relatedTopic);
            } else {
                renderFullResponseCard(result.answer, result.label, result.altSuggestion, result.relatedTopic);
            }

            if (isLiffMode()) renderFeedbackButtons();

            const speechContent = result.focused || result.answer;
            speak(speechContent, () => {
                window.isBusy = false;
                if (!isLiffMode()) renderFeedbackButtons();
            });
            return;
        }

        sendGeccLog('NONG_NAMTANG', currentChannel, 'QA_AI', userQuery, currentInputMethod, 'NO_MATCH');
        const noDataMsg = renderNoMatchCard();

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
    } catch (err) {
        console.error("Error in getResponse:", err);
        sendGeccLog('NONG_NAMTANG', currentChannel, 'QA_AI', err.message || 'JS_ERROR', currentInputMethod, 'ERROR');
        window.isBusy = false;
        updateLottie('idle');
    }
}

function processQuery(query) {
    unlockMobileAudio();
    stopAllSpeech();

    const inputField = document.getElementById('userInput');
    if (inputField) inputField.value = '';

    const respBox = document.getElementById('response-text');
    if (respBox) respBox.innerText = (window.currentLang === 'th') ? "กำลังค้นหา..." : "Searching...";

    getResponse(query);
}

// --- ระบบทำความสะอาดและหั่นประโยคสำหรับอ่านออกเสียง (สมูท ไม่มีคำว่า "ข้อ" ไม่เว้นวรรคนาน) ---

function cleanLineForSpeech(line) {
    let s = String(line || '')
        .replace(/<[^>]*>/gm, '')
        .replace(/[*#_]/g, '')
        .replace(/\-\-+/g, '');

    if (window.currentLang === 'th') {
        s = s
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
            // 🟢 แปลง URL และชื่อเฉพาะก่อนคำว่า DLT เพื่อไม่ให้คำว่า DLT ไปแปลงกลางลิงก์
            .replace(/https?:\/\/eservice\.dlt\.go\.th|eservice\.dlt\.go\.th/gi, 'เว็บไซต์ อีเซอร์วิส ของกรมการขนส่งทางบก')
            .replace(/https?:\/\/licrenew\.dlt\.go\.th|licrenew\.dlt\.go\.th/gi, 'เว็บไซต์ต่อใบขับขี่ออนไลน์ของกรมการขนส่งทางบก')
            .replace(/https?:\/\/emedcert\.dlt\.go\.th|emedcert\.dlt\.go\.th/gi, 'ระบบใบรับรองแพทย์อิเล็กทรอนิกส์ของกรมการขนส่งทางบก')
            .replace(/https?:\/\/www\.dlt-elearning\.com|dlt-elearning\.com/gi, 'เว็บไซต์อบรมออนไลน์ ดีแอลที อีเลิร์นนิ่ง')
            .replace(/DLT\s*Vehicle\s*Tax\s*Plus/gi, 'ดีแอลที วีฮิเคิล แท็กซ์ พลัส')
            .replace(/Transport\s*Safety\s*Manager/gi, 'ทรานสปอร์ต เซฟตี้ เมเนเจอร์')
            .replace(/\bTSMThai\b/gi, 'ที เอส เอ็ม ไทย')
            .replace(/\bTSM\b/gi, 'ที เอส เอ็ม')
            .replace(/\bThaiD\b/gi, 'ไทยดี')
            .replace(/\bEMS\b/gi, 'อี เอ็ม เอส')
            .replace(/Walk-in/gi, 'วอล์กอิน')
            .replace(/ขส\.บ\.11/g, 'ขอ สอ บอ สิบเอ็ด')
            .replace(/ขส\.บ\.\d+/g, 'เอกสารขนส่ง')
            .replace(/ภ\.?พ\.?\s*(\d+)/g, 'พอ พอ $1')
            .replace(/ภ\.?ง\.?ด\.?\s*(\d+)/g, 'พอ งอ ดอ $1')
            .replace(/DLT/gi, 'ดีแอลที')
            .replace(/Smart Queue/gi, 'สมาร์ทคิว')
            .replace(/e-Learning/gi, 'อีเลิร์นนิ่ง')
            .replace(/(\d+)\s*ชม\./g, '$1 ชั่วโมง')
            .replace(/(\d+)\s*ชม\b/g, '$1 ชั่วโมง')
            .replace(/(\d+)\s*วันทำการ/g, '$1 วันทำการ')
            .replace(/(\d+)\s*ปี\b/g, '$1 ปี')
            .replace(/(\d+)\s*เดือน\b/g, '$1 เดือน')
            .replace(/รย\.(\d+)/g, 'รย $1')
            .replace(/บ\.(\d+)-(\d+)/g, 'บ $1 ถึง $2')
            .replace(/ท\.(\d+)-(\d+)/g, 'ท $1 ถึง $2')
            .replace(/บ\.(\d+)/g, 'บ $1')
            .replace(/ท\.(\d+)/g, 'ท $1')
            .replace(/วัน\s*เดือน\s*ปีเกิด/g, 'วันเดือนปีเกิด')
            .replace(/ชื่อ\s*ชื่อสกุล/g, 'ชื่อและนามสกุล')
            .replace(/043-706-829/g, 'ศูนย์ สี่ สาม เจ็ด ศูนย์ หก แปด สอง เก้า');
    }

    return s
        .replace(/LPG|CNG|NGV/g, match => match.split('').join(' '))
        .replace(/^\s*(\d+(?:\.\d+)?)\s*[.)](?!\d)\s*/g, '$1 ')
        .replace(/^\s*[-•]\s*/g, '')
        .replace(/\s*[:/]\s*/g, ' ')
        .replace(/[()[\]]/g, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim();
}

function cleanTextForSpeech(text) {
    return String(text || '')
        .split(/\n+/)
        .map(cleanLineForSpeech)
        .filter(Boolean)
        .join(' ');
}

function splitTextForSmoothSpeech(text) {
    const full = cleanTextForSpeech(text);
    return full ? [full] : [];
}

// 🟢 เสียง ResponsiveVoice (หั่นประโยคสมูท + แยกความเร็วทักทายกับตอบคำถาม + สำรองด้วยเสียงเครื่องหาก RV โหลดไม่ขึ้น)
function speakWithLiffResponsiveVoice(rawText, finishSpeak, myGenId, isGreeting = false, allowNativeFallback = true) {
    if (myGenId !== window.speechGenerationId || window.isMuted) {
        finishSpeak();
        return;
    }
    if (typeof responsiveVoice === 'undefined' || typeof responsiveVoice.speak !== 'function') {
        if (allowNativeFallback) {
            speakWithLiffNativeTTS(rawText, finishSpeak, myGenId, isGreeting, true);
        } else {
            finishSpeak();
        }
        return;
    }

    const chunks = splitTextForSmoothSpeech(rawText, 85);
    const rvVoice = window.currentLang === 'th' ? 'Thai Female' : 'UK English Male';
    const rate  = isGreeting ? LIFF_GREETING_RV_RATE  : LIFF_ANSWER_RV_RATE;
    const pitch = isGreeting ? LIFF_GREETING_RV_PITCH : LIFF_ANSWER_RV_PITCH;

    let idx = 0;
    const speakNextChunk = () => {
        if (myGenId !== window.speechGenerationId || window.isMuted) return;
        if (idx >= chunks.length) {
            finishSpeak();
            return;
        }
        try {
            if (!isGreeting && idx === 0) updateLottie('talking');
            responsiveVoice.speak(chunks[idx], rvVoice, {
                rate: rate,
                pitch: pitch,
                volume: 1.0,
                onstart: () => {
                    if (myGenId === window.speechGenerationId) {
                        window.isBusy = true;
                        updateLottie('talking');
                    }
                },
                onend: () => {
                    if (myGenId !== window.speechGenerationId || window.isMuted) return;
                    idx++;
                    speakNextChunk();
                },
                onerror: finishSpeak
            });
        } catch (e) {
            finishSpeak();
        }
    };
    speakNextChunk();
}

// 🟢 เสียง TTS จากเครื่องมือถือ/แท็บเล็ต (ทำงานเมื่อตั้ง LIFF_TTS_MODE = 'native_first' หรือเมื่อ RV โหลดไม่ขึ้น)
function speakWithLiffNativeTTS(rawText, finishSpeak, myGenId, isGreeting = false, forceNativeOnly = false) {
    if (!forceNativeOnly && LIFF_TTS_MODE === 'responsive_only') {
        speakWithLiffResponsiveVoice(rawText, finishSpeak, myGenId, isGreeting, true);
        return;
    }

    const hasNativeTTS = (
        typeof window.speechSynthesis !== 'undefined' &&
        window.speechSynthesis &&
        typeof SpeechSynthesisUtterance !== 'undefined'
    );

    if (!hasNativeTTS || (!forceNativeOnly && window.liffNativeTtsStatus === 'failed')) {
        if (!forceNativeOnly) speakWithLiffResponsiveVoice(rawText, finishSpeak, myGenId, isGreeting, false);
        else finishSpeak();
        return;
    }

    let voices = [];
    try { voices = window.speechSynthesis.getVoices() || []; } catch (e) { voices = []; }

    const isTh = (window.currentLang === 'th');
    const langKey = isTh ? 'th' : 'en';
    const targetLang = isTh ? 'th-TH' : 'en-US';
    const langPrefix = isTh ? 'th' : 'en';

    const matchLang = (v) => v && v.lang && v.lang.toLowerCase().replace('_', '-').startsWith(langPrefix);

    let selectedVoice = window._lockedLiffVoice[langKey];
    if (!selectedVoice || !voices.includes(selectedVoice)) {
        selectedVoice =
            voices.find(v => matchLang(v) && /Niwat|Premwadee/i.test(v.name))         ||
            voices.find(v => matchLang(v) && /Google/i.test(v.name))                  ||
            voices.find(v => matchLang(v) && /Neural|Natural|Enhanced/i.test(v.name)) ||
            voices.find(v => matchLang(v)) || null;
        if (selectedVoice) window._lockedLiffVoice[langKey] = selectedVoice;
    }

    const chunks = splitTextForSmoothSpeech(rawText, 85);
    const rate  = isGreeting ? LIFF_GREETING_NATIVE_RATE  : LIFF_ANSWER_NATIVE_RATE;
    const pitch = isGreeting ? LIFF_GREETING_NATIVE_PITCH : LIFF_ANSWER_NATIVE_PITCH;

    let idx = 0;
    let hasStartedAny = false;
    let hasFallenBack = false;

    const triggerFallback = () => {
        if (hasFallenBack || hasStartedAny || myGenId !== window.speechGenerationId || window.isMuted) return;
        hasFallenBack = true;
        clearLiffNativeStartTimer();
        if (window.liffNativeTtsStatus !== 'ok') window.liffNativeTtsStatus = 'failed';
        safeCancelSpeechInternal();
        window._currentUtterance = null;
        if (!forceNativeOnly) {
            speakWithLiffResponsiveVoice(rawText, finishSpeak, myGenId, isGreeting, false);
        } else {
            finishSpeak();
        }
    };

    const speakChunk = () => {
        if (myGenId !== window.speechGenerationId || window.isMuted) return;
        if (idx >= chunks.length) {
            window._currentUtterance = null;
            finishSpeak();
            return;
        }

        const msg = new SpeechSynthesisUtterance(chunks[idx]);
        msg.lang = targetLang;
        if (selectedVoice) msg.voice = selectedVoice;
        msg.rate   = rate;
        msg.pitch  = pitch;
        msg.volume = 1.0;
        window._currentUtterance = msg;

        msg.onstart = () => {
            if (myGenId !== window.speechGenerationId) return;
            hasStartedAny = true;
            window.liffNativeTtsStatus = 'ok';
            clearLiffNativeStartTimer();
            window.isBusy = true;
            updateLottie('talking');
        };

        msg.onend = () => {
            clearLiffNativeStartTimer();
            if (hasFallenBack || myGenId !== window.speechGenerationId || window.isMuted) return;
            idx++;
            speakChunk();
        };

        msg.onerror = (e) => {
            clearLiffNativeStartTimer();
            if (myGenId !== window.speechGenerationId) return;
            if (e && (e.error === 'canceled' || e.error === 'interrupted')) return;
            if (!hasStartedAny) triggerFallback();
            else finishSpeak();
        };

        try {
            window.speechSynthesis.speak(msg);
            if (idx === 0) {
                const waitMs = (window.liffNativeTtsStatus === 'ok') ? 2200 : 1600;
                clearLiffNativeStartTimer();
                window.liffNativeStartTimer = setTimeout(() => {
                    if (!hasStartedAny && myGenId === window.speechGenerationId) {
                        const isSpeakingNow = (typeof window.speechSynthesis !== 'undefined' && window.speechSynthesis && window.speechSynthesis.speaking);
                        if (!isSpeakingNow) {
                            triggerFallback();
                        } else {
                            hasStartedAny = true;
                            window.liffNativeTtsStatus = 'ok';
                            updateLottie('talking');
                        }
                    }
                }, waitMs);
            }
        } catch (err) {
            triggerFallback();
        }
    };

    const sinceCancel = Date.now() - (window._lastSpeechCancelTime || 0);
    if (sinceCancel < 80) {
        clearLiffNativeStartTimer();
        window.liffNativeSpeakDelayTimer = setTimeout(speakChunk, 80 - sinceCancel);
    } else {
        speakChunk();
    }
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

    // 🟢 โหมด LINE LIFF และมือถือ/แท็บเล็ต (รวม Chrome บนแท็บเล็ต): ใช้ระบบเสียง ResponsiveVoice ที่เสถียรและโทนเดียวกัน
    if (shouldUseMobileTTS()) {
        speakWithLiffNativeTTS(text, finishSpeak, myGenId, isGreeting);
        return;
    }

    // 🟢 โหมดตู้คีออสก์ (Windows PC): ใช้ speechSynthesis เดิมทั้งหมด ไม่แตะ ResponsiveVoice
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
        setTimeout(() => {
            if (myGenId === window.speechGenerationId) {
                speak(text, callback, isGreeting, retryCount + 1);
            }
        }, 100);
        return;
    }

    const msg = new SpeechSynthesisUtterance(cleanText);
    const isTh = (window.currentLang === 'th');
    const targetLang = isTh ? 'th-TH' : 'en-US';
    const langPrefix = isTh ? 'th' : 'en';
    const matchLang = (v) => v && v.lang && v.lang.toLowerCase().replace('_', '-').startsWith(langPrefix);
    msg.lang = targetLang;

    let selectedVoice =
        voices.find(v => matchLang(v) && v.name.includes('Pattara'))                                         ||
        voices.find(v => matchLang(v) && v.name.includes('Premwadee'))                                       ||
        voices.find(v => matchLang(v) && v.name.includes('Niwat'))                                           ||
        voices.find(v => matchLang(v) && (v.name.includes('Neural') || v.name.includes('Natural')))          ||
        voices.find(v => matchLang(v));

    if (selectedVoice) msg.voice = selectedVoice;

    msg.rate   = 1.1;
    msg.pitch  = 1.0;
    msg.volume = 1.0;

    window._currentUtterance = msg;

    msg.onstart = () => {
        if (myGenId === window.speechGenerationId) updateLottie('talking');
    };

    msg.onend = () => {
        markSpeechEndedCooldown(1200);
        window._currentUtterance = null;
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
        }, 1400);
    };

    msg.onerror = () => {
        window._currentUtterance = null;
        finishSpeak();
    };

    try {
        window.speechSynthesis.speak(msg);
    } catch (e) {
        window._currentUtterance = null;
        finishSpeak();
    }
}

function stopAllSpeech() {
    window.speechGenerationId = (window.speechGenerationId || 0) + 1;
    markSpeechEndedCooldown(450);
    clearLiffNativeStartTimer();
    window._currentUtterance = null;

    if (window.audioEndTimer) {
        clearTimeout(window.audioEndTimer);
        window.audioEndTimer = null;
    }
    if (speechSafetyTimeout) {
        clearTimeout(speechSafetyTimeout);
        speechSafetyTimeout = null;
    }

    safeCancelSpeechInternal();

    if (typeof responsiveVoice !== 'undefined') {
        try {
            if (typeof responsiveVoice.isPlaying !== 'function' || responsiveVoice.isPlaying()) {
                responsiveVoice.cancel();
            }
        } catch (e) {}
    }

    if (window.currentAudio) {
        try {
            window.currentAudio.onplay = null;
            window.currentAudio.onended = null;
            window.currentAudio.onerror = null;
            window.currentAudio.pause();
            window.currentAudio.currentTime = 0;
            window.currentAudio.src = "";
        } catch (e) {}
        window.currentAudio = null;
    }

    document.querySelectorAll('audio').forEach(a => {
        try { a.pause(); a.currentTime = 0; } catch (e) {}
    });

    window.isBusy = false;
    window.isAudioPlaying = false;
    window.isManualAborted = false;
    updateLottie('idle');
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
                window._lastInputMethod = 'BUTTON'; // ⬅️ เพิ่มบรรทัดนี้
                getResponse(qText);
            };
            container.appendChild(btn);
        }
    });
}

function renderOptionButtons(options, navConfig = { showHome: true, backAction: null }) {
    const container = document.getElementById('faq-container');
    if (!container) return;
    container.innerHTML = "";
    const isTh = window.currentLang === 'th';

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
        btn.innerText = (isTh ? opt.th : opt.en);
        btn.onclick = () => {
            unlockMobileAudio();
            stopAllSpeech();
            window.isBusy = false;
            if (opt.action) opt.action();
            else if (opt.s_th) {
                window._lastInputMethod = 'BUTTON';
                getResponse(isTh ? opt.s_th : opt.s_en);
            }
        };
        container.appendChild(btn);
    });

    // 🟢 แสดงปุ่มย้อนกลับ / กลับหน้าหลักตั้งแต่ขั้นแรกของการคัดกรอง
    const showHome = !navConfig || navConfig.showHome !== false;
    const backAction = navConfig && typeof navConfig.backAction === 'function' ? navConfig.backAction : null;

    if (backAction || showHome) {
        const navWrap = document.createElement('div');
        navWrap.style.cssText = 'grid-column: 1 / -1; display:flex; flex-wrap:wrap; gap:10px; width:100%; margin-top:8px;';

        if (backAction) {
            const backBtn = document.createElement('button');
            backBtn.type = 'button';
            backBtn.className = 'faq-btn';
            backBtn.style.cssText = 'flex:1; min-width:130px; border:2px solid #b2bec3; background:#f8f9fa; color:#2d3436; font-weight:700; text-align:center;';
            backBtn.innerText = isTh ? '⬅️ ย้อนกลับ' : '⬅️ Back';
            backBtn.onclick = () => {
                unlockMobileAudio();
                stopAllSpeech();
                window.isBusy = false;
                backAction();
            };
            navWrap.appendChild(backBtn);
        }

        if (showHome) {
            const homeBtn = document.createElement('button');
            homeBtn.type = 'button';
            homeBtn.className = 'faq-btn';
            homeBtn.style.cssText = 'flex:1; min-width:150px; border:2px solid #6c5ce7; background:#f4f2ff; color:#4834d4; font-weight:700; text-align:center;';
            homeBtn.innerText = isTh ? '🏠 กลับหน้าหลัก' : '🏠 Back to Home';
            homeBtn.onclick = () => {
                unlockMobileAudio();
                backToHomeKeepPerson();
            };
            navWrap.appendChild(homeBtn);
        }

        container.appendChild(navWrap);
    }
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
    if (!responseEl) return;
    const str = String(text || '');
    responseEl.innerHTML = /<[a-z][\s\S]*>/i.test(str) ? str : str.replace(/\n/g, '<br>');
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
            const res = await fetch(`${GAS_URL}?t=${Date.now()}`, { cache: 'no-store' });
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
        const res = await fetch(`${GAS_URL}?t=${Date.now()}`, { cache: 'no-store' });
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

if (typeof speechSynthesis !== 'undefined' && typeof speechSynthesis.addEventListener === 'function') {
    speechSynthesis.addEventListener('voiceschanged', () => {
        const voices = speechSynthesis.getVoices();
        console.log(`%c[System] 🎤 TTS Voices Loaded: ${voices.length} voices available.`, "color: #fdcb6e; font-weight: bold;");
    });
}

// --- Feedback (ส่งพร้อมข้อมูลหัวข้อที่ตอบไปให้ระบบเรียนรู้จากคะแนนโหวต 3 ครั้ง) ---

function renderFeedbackButtons() {
    const container = document.getElementById('feedback-container');
    if (!container) return;
    const isTh = window.currentLang === 'th';
    container.innerHTML = `
        <button class="feedback-btn btn-correct" onclick="submitFeedback('CORRECT')">${isTh ? '✅ ถูกต้อง' : '✅ Helpful'}</button>
        <button class="feedback-btn btn-incorrect" onclick="submitFeedback('INCORRECT')">${isTh ? '❌ ไม่ถูกต้อง' : '❌ Not Helpful'}</button>
    `;
}

async function submitFeedback(result) {
    const isTh = window.currentLang === 'th';
    const meta = window._lastMatchMeta || {};
    const params = new URLSearchParams({
        action: 'feedback',
        query: lastAskedQuestion || '',
        result: result,
        sheet: meta.sheetName || '',
        label: meta.label || '',
        specific: meta.hasTopicEntity ? '1' : '0',
        followup: meta.isFollowUp ? '1' : '0'
    });
    const urlToCheck = `${GAS_URL}?${params.toString()}`;
    const container = document.getElementById('feedback-container');
    if (container) container.innerHTML = isTh ? "กำลังบันทึกผล..." : "Sending...";

    if (result === 'INCORRECT') {
        window._smartContext = null;
    }

    try {
        await fetch(urlToCheck, { mode: 'no-cors' });
        if (!container) return;

        if (result === 'INCORRECT') {
            if (isLiffMode()) {
                container.innerHTML = isTh
                    ? `<div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px; font-size:13px; color:#636e72;">
                        <span>ขอบคุณครับ ระบบบันทึกเพื่อปรับปรุงคำตอบแล้ว</span>
                        <a href="tel:043706829" style="display:inline-flex; align-items:center; gap:4px; padding:5px 11px; border-radius:14px; background:#00b894; color:#ffffff; font-weight:700; text-decoration:none;">📞 โทร 043-706-829</a>
                        <a href="https://line.me/R/ti/p/@189yafju" target="_blank" rel="noopener noreferrer" style="display:inline-flex; align-items:center; gap:4px; padding:5px 11px; border-radius:14px; background:#06C755; color:#ffffff; font-weight:700; text-decoration:none;">💬 สอบถามเจ้าหน้าที่</a>
                       </div>`
                    : `<div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px; font-size:13px; color:#636e72;">
                        <span>Thank you! Recorded for improvement.</span>
                        <a href="tel:043706829" style="display:inline-flex; align-items:center; gap:4px; padding:5px 11px; border-radius:14px; background:#00b894; color:#ffffff; font-weight:700; text-decoration:none;">📞 Call 043-706-829</a>
                        <a href="https://line.me/R/ti/p/@189yafju" target="_blank" rel="noopener noreferrer" style="display:inline-flex; align-items:center; gap:4px; padding:5px 11px; border-radius:14px; background:#06C755; color:#ffffff; font-weight:700; text-decoration:none;">💬 LINE Support</a>
                       </div>`;
            } else {
                container.innerHTML = isTh
                    ? `<span style="font-size:13px; color:#636e72;">ขอบคุณครับ ระบบบันทึกเพื่อปรับปรุงคำตอบแล้ว • <a href="https://line.me/R/ti/p/@189yafju" target="_blank" rel="noopener noreferrer" style="color:#06C755; font-weight:800; text-decoration:none;">💬 สอบถามเจ้าหน้าที่</a></span>`
                    : `<span style="font-size:13px; color:#636e72;">Thank you! Recorded for improvement.</span>`;
            }
        } else {
            container.innerHTML = isTh ? "ขอบคุณที่ให้คำแนะนำครับ!" : "Thank you for your feedback!";
        }
    } catch (e) {
        console.error("ส่งพลาด:", e);
    }
}

// ==========================================
// 🌐 แปลข้อความการ์ดบริการและการ์ดคัดกรองฝั่งตู้คีออสก์อัตโนมัติตามโหมด TH / EN
// ==========================================
const KIOSK_UI_TH_TO_EN = {
    'ระบบบริการสะดวก': 'Quick Service',
    'พิมพ์สำเนาบัตรประชาชน': 'Print ID Card Copy',
    'รับบัตรคิวงานตรวจสภาพรถ': 'Vehicle Inspection Queue',
    'กรอกแบบฟอร์มคำขออัตโนมัติ': 'Auto-Fill Application Form',
    'ระบบคัดกรองเอกสารและเช็กภาษี:': 'License & Tax Checker:',
    'ระบบคัดกรองเอกสารต่อใบขับขี่:': 'License Renewal Document Checker:',
    'ระบบคัดกรองเอกสารต่อใบขับขี่': 'License Renewal Document Checker',
    'ใบขับขี่': "Driver's License",
    'รถยนต์': 'Car',
    'มอเตอร์ไซค์': 'Motorcycle',
    'รถจักรยานยนต์': 'Motorcycle',
    'รถบรรทุก': 'Truck',
    'เช็กภาษี / ตรอ.': 'Tax & Inspection',
    'ต่อภาษี / ม.79': 'Tax / Sec. 79',
    'วันคริสมาสต์': 'Christmas',
    'วันคริสต์มาส': 'Christmas',
    'วันลอยกระทง': 'Loy Krathong',
    'สุขสันต์วันปีใหม่': 'Happy New Year',
    'วันปีใหม่': 'New Year',
    'วันสงกรานต์': 'Songkran Festival'
};

const _kioskOrigTextMap = new WeakMap();
let _lastSyncedUiLang = 'th';

function syncKioskCardsLanguage(force = false) {
    const lang = window.currentLang || 'th';
    if (!force && lang === _lastSyncedUiLang) return;
    _lastSyncedUiLang = lang;

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
        const parent = node.parentElement;
        if (!parent) continue;
        if (parent.closest('#response-text, #faq-container, #feedback-container, script, style, input, textarea')) continue;

        if (lang === 'en') {
            const raw = node.nodeValue || '';
            const trimmed = raw.trim();
            if (KIOSK_UI_TH_TO_EN[trimmed]) {
                if (!_kioskOrigTextMap.has(node)) _kioskOrigTextMap.set(node, raw);
                node.nodeValue = raw.replace(trimmed, KIOSK_UI_TH_TO_EN[trimmed]);
            }
        } else {
            if (_kioskOrigTextMap.has(node)) {
                node.nodeValue = _kioskOrigTextMap.get(node);
            }
        }
    }
}

document.addEventListener('click', () => {
    setTimeout(() => syncKioskCardsLanguage(false), 30);
}, true);

// ==========================================
// 🔆 บังคับไม่ให้หน้าจอดับ (Screen Wake Lock API)
// ==========================================
let screenWakeLock = null;

async function enableScreenWakeLock() {
    if (!('wakeLock' in navigator) || document.hidden || screenWakeLock !== null) return;

    try {
        screenWakeLock = await navigator.wakeLock.request('screen');
        console.log('🔆 [WakeLock] เปิดระบบกันหน้าจอดับแล้ว');

        screenWakeLock.addEventListener('release', () => {
            screenWakeLock = null;
            console.log('🌙 [WakeLock] คืนสิทธิ์หน้าจอแล้ว');
        });
    } catch (err) {
        console.warn('⚠️ [WakeLock] รอการแตะหน้าจอเพื่อเปิดใช้งาน:', err.name);
    }
}

document.addEventListener('DOMContentLoaded', enableScreenWakeLock);

['click', 'touchstart'].forEach(evt => {
    document.addEventListener(evt, () => {
        if (screenWakeLock === null) enableScreenWakeLock();
    }, { passive: true });
});

document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
        enableScreenWakeLock();
    }
});
