// ================= تهيئة التخزين النظيف بدون بيانات تجريبية =================
const emptyData = {
    subjects: [],
    grades: [],
    studentPassports: {} // يربط الاسم الرباعي الموحد بالرمز العشوائي الثابت وحالة استلامه
};

const LOCKED_STUDENT_DEVICE_KEY = 'lockedStudentDeviceSessionV1';

const DEFAULT_HEADER_LABELS = {
    studentName: '👤 الاسم الرباعي',
    studentCode: '🔑 رمز الدخول',
    score: '💯 الدرجة النهائية',
    evaluation: '🏅 التقدير',
    note: '💬 ملاحظات',
    actions: '⚙️ الإجراءات'
};

const PLATFORM_FIELD_EMOJIS = [
    '🧩', '💯', '📊', '📈', '📝', '📚', '📖', '🎓',
    '🧑‍🏫', '👨‍🏫', '🪪', '🔑', '🛡️', '🔐', '🏆', '🏅',
    '🌟', '🎯', '✅', '❌', '⚠️', '📌', '📋', '📜',
    '💬', '🔍', '📥', '📤', '🚀', '✨', '🔬', '💻',
    '🧮', '📐', '🧪', '⏱️', '📅', '👥', '🎨', '⚡'
];

localStorage.removeItem('gradesSystemData');
localStorage.removeItem('gradesSystemDataV2');

let appData = JSON.parse(localStorage.getItem('gradesSystemDataClean')) || JSON.parse(JSON.stringify(emptyData));
if (!appData.studentPassports) appData.studentPassports = {};

let currentSubjectId = null;
let pendingStudentResult = null;
let activeStudentSession = null;
let selectedStudentSubjectFilter = 'ALL';
let selectedGradeIndices = new Set();

// ================= تهيئة التطبيق عند التحميل =================
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    restoreTeacherPortalVisibility();
    populateSubjectDropdown();
    setupEventListeners();
    bindColorPickers(document);
    initPlatformEmojiPicker();
    restoreLockedStudentDeviceSession();
});

function saveData() {
    localStorage.setItem('gradesSystemDataClean', JSON.stringify(appData));
}

function ensureSubjectHeaderConfig(subject) {
    if (!subject.headerLabels || typeof subject.headerLabels !== 'object') {
        subject.headerLabels = { ...DEFAULT_HEADER_LABELS };
    } else {
        Object.keys(DEFAULT_HEADER_LABELS).forEach(key => {
            if (!subject.headerLabels[key]) {
                subject.headerLabels[key] = DEFAULT_HEADER_LABELS[key];
            }
        });
    }

    if (!Array.isArray(subject.hiddenDefaultColumns)) {
        subject.hiddenDefaultColumns = [];
    }
}

// ================= اختيار الإيموجي المرتبط بفكرة المنصة للحقول =================
function initPlatformEmojiPicker() {
    const pickerBtn = document.getElementById('fieldEmojiPickerBtn');
    const pickerBox = document.getElementById('platformEmojiPickerBox');
    const hiddenInput = document.getElementById('selectedFieldEmojiInput');
    if (!pickerBtn || !pickerBox || !hiddenInput) return;

    pickerBox.innerHTML = PLATFORM_FIELD_EMOJIS.map(emoji => `
        <button type="button" class="emoji-choice-btn ${hiddenInput.value === emoji ? 'active' : ''}" data-emoji="${emoji}" title="${emoji}">${emoji}</button>
    `).join('');

    pickerBtn.onclick = () => {
        pickerBox.classList.toggle('show');
    };

    pickerBox.querySelectorAll('.emoji-choice-btn').forEach(btn => {
        btn.onclick = () => {
            const chosen = btn.getAttribute('data-emoji') || '🧩';
            hiddenInput.value = chosen;
            pickerBtn.textContent = chosen;
            pickerBox.querySelectorAll('.emoji-choice-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            pickerBox.classList.remove('show');
        };
    });
}

function resetFieldEmojiSelection(emoji = '🧩') {
    const hiddenInput = document.getElementById('selectedFieldEmojiInput');
    const pickerBtn = document.getElementById('fieldEmojiPickerBtn');
    const pickerBox = document.getElementById('platformEmojiPickerBox');
    if (hiddenInput) hiddenInput.value = emoji;
    if (pickerBtn) pickerBtn.textContent = emoji;
    if (pickerBox) {
        pickerBox.classList.remove('show');
        pickerBox.querySelectorAll('.emoji-choice-btn').forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-emoji') === emoji);
        });
    }
}

// ================= توحيد الاسم الرباعي وتوليد رمز عشوائي ثابت بصيغة مثل ak@#cd =================
function normalizeFullName(name) {
    return String(name || '')
        .replace(/[\u064B-\u065F\u0670]/g, '')
        .replace(/[إأآا]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/ة/g, 'ه')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}

function generateMixedSymbolPassword() {
    const letters = 'abcdefghijklmnopqrstuvwxyz';
    const symbols = ['@#', '#@', '!$', '@!', '%#', '&@'];
    const usedCodes = new Set(
        Object.values(appData.studentPassports || {}).map(p => String(p.code || '').trim())
    );

    let candidate = '';
    do {
        const p1 = letters.charAt(Math.floor(Math.random() * letters.length)) +
                   letters.charAt(Math.floor(Math.random() * letters.length));
        const sym = symbols[Math.floor(Math.random() * symbols.length)];
        const p2 = letters.charAt(Math.floor(Math.random() * letters.length)) +
                   letters.charAt(Math.floor(Math.random() * letters.length));
        candidate = `${p1}${sym}${p2}`;
    } while (usedCodes.has(candidate));

    return candidate;
}

function ensureStudentPassport(studentName, markIssued = false, customCode = null) {
    const norm = normalizeFullName(studentName);
    if (!norm) return { code: generateMixedSymbolPassword(), issued: false };

    const cleanedCustom = customCode !== null && customCode !== undefined ? String(customCode).trim() : '';

    if (!appData.studentPassports[norm]) {
        appData.studentPassports[norm] = {
            name: String(studentName).replace(/\s+/g, ' ').trim(),
            code: cleanedCustom || generateMixedSymbolPassword(),
            issued: Boolean(markIssued)
        };
    } else {
        if (cleanedCustom) {
            appData.studentPassports[norm].code = cleanedCustom;
        }
        if (markIssued) {
            appData.studentPassports[norm].issued = true;
        }
    }

    const fixedCode = appData.studentPassports[norm].code;
    appData.grades.forEach(g => {
        if (normalizeFullName(g.studentName) === norm) {
            g.studentCode = fixedCode;
        }
    });

    if (activeStudentSession && activeStudentSession.normalizedName === norm && activeStudentSession.code !== fixedCode) {
        activeStudentSession.code = fixedCode;
        localStorage.setItem(LOCKED_STUDENT_DEVICE_KEY, JSON.stringify(activeStudentSession));
    }

    return {
        code: fixedCode,
        issued: Boolean(appData.studentPassports[norm].issued)
    };
}

function isStudentFirstTimeEntry(studentName) {
    const norm = normalizeFullName(studentName);
    if (!norm) return false;

    const passport = appData.studentPassports[norm];
    if (passport && passport.issued) {
        return false;
    }

    return true;
}

function copyTextToClipboard(text) {
    const value = String(text || '').trim();
    if (!value || value === '-') return;

    if (navigator.clipboard && window.isSecureContext && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(value).then(() => {
            showToast(`📋 تم النسخ: ${value}`);
        }).catch(() => {
            fallbackCopyText(value);
        });
    } else {
        fallbackCopyText(value);
    }
}

function fallbackCopyText(value) {
    try {
        const tempInput = document.createElement('textarea');
        tempInput.value = value;
        tempInput.setAttribute('readonly', '');
        tempInput.style.position = 'fixed';
        tempInput.style.opacity = '0';
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand('copy');
        document.body.removeChild(tempInput);
        showToast(`📋 تم النسخ: ${value}`);
    } catch (err) {
        showToast(`🔑 القيمة: ${value}`);
    }
}

// ================= الوضع الليلي والنهاري الثابت =================
function initTheme() {
    const savedTheme = localStorage.getItem('theme') || 'light';
    document.documentElement.setAttribute('data-theme', savedTheme);
    updateThemeEmoji(savedTheme);
}

document.getElementById('themeToggle').addEventListener('click', () => {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
    updateThemeEmoji(newTheme);
    showToast(newTheme === 'dark' ? '🌙 تم تفعيل الوضع الليلي' : '☀️ تم تفعيل الوضع النهاري');
});

function updateThemeEmoji(theme) {
    const emojiEl = document.getElementById('themeEmoji');
    if (emojiEl) {
        emojiEl.textContent = theme === 'dark' ? '☀️' : '🌙';
    }
}

// ================= تثبيت الطالب على جهازه ومنع خروجه =================
function lockStudentToCurrentDevice(studentName, code) {
    const norm = normalizeFullName(studentName);
    const payload = {
        studentName: String(studentName).replace(/\s+/g, ' ').trim(),
        normalizedName: norm,
        code: String(code).trim()
    };
    localStorage.setItem(LOCKED_STUDENT_DEVICE_KEY, JSON.stringify(payload));
    activeStudentSession = payload;
}

function restoreLockedStudentDeviceSession() {
    try {
        const raw = localStorage.getItem(LOCKED_STUDENT_DEVICE_KEY);
        if (!raw) return;
        const saved = JSON.parse(raw);
        if (!saved || !saved.normalizedName) return;

        const passport = ensureStudentPassport(saved.studentName, true);
        const code = passport.code || saved.code;
        activeStudentSession = {
            studentName: saved.studentName,
            normalizedName: saved.normalizedName,
            code
        };
        saveData();

        selectedStudentSubjectFilter = 'ALL';
        renderStudentResult(activeStudentSession.studentName, activeStudentSession.code);
        switchView('studentResultView', { bypassDeviceLock: true });
    } catch (e) {
        // تجاهل خطأ القراءة
    }
}

function handleLogoClick() {
    if (activeStudentSession) {
        renderStudentResult(activeStudentSession.studentName, activeStudentSession.code);
        switchView('studentResultView', { bypassDeviceLock: true });
        showToast('🔒 حسابك مثبت على هذا الجهاز؛ لا يمكن الخروج.');
        return;
    }
    goHome();
}

// ================= التنقل بين الواجهات ومنع طباعة الطالب =================
function switchView(viewId, options = {}) {
    if (activeStudentSession && viewId !== 'studentResultView' && !options.bypassDeviceLock) {
        showToast('🔒 أنت مثبت على هذا الجهاز ولا يمكنك الخروج من صفحة الطالب.');
        viewId = 'studentResultView';
    }

    document.querySelectorAll('.view').forEach(view => view.classList.remove('active'));
    document.getElementById(viewId).classList.add('active');

    if (viewId === 'studentResultView') {
        document.body.classList.add('student-printing-blocked');
    } else {
        document.body.classList.remove('student-printing-blocked');
    }

    if (viewId === 'studentLoginView') {
        updateStudentSecretCodeFieldVisibility(document.getElementById('studentNameInput').value);
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function goHome() {
    if (activeStudentSession) {
        renderStudentResult(activeStudentSession.studentName, activeStudentSession.code);
        switchView('studentResultView', { bypassDeviceLock: true });
        return;
    }
    currentSubjectId = null;
    switchView('homeView');
}

function updateStudentSecretCodeFieldVisibility(nameText) {
    const codeGroup = document.getElementById('studentSecretCodeGroup');
    const codeInput = document.getElementById('studentSecretCodeInput');
    const hintEl = document.getElementById('studentNameHint');
    if (!codeGroup || !codeInput) return;

    const norm = normalizeFullName(nameText);
    if (!norm) {
        codeGroup.style.display = 'none';
        codeInput.required = false;
        codeInput.value = '';
        if (hintEl) hintEl.textContent = '✨ لأول مرة: سيتم توليد رمز خاص لك واحفظه جيداً للدخول لاحقاً.';
        return;
    }

    const firstTime = isStudentFirstTimeEntry(nameText);
    if (!firstTime) {
        codeGroup.style.display = 'block';
        codeInput.required = true;
        if (hintEl) hintEl.textContent = '🔑 لديك رمز سابق؛ أدخل الرمز الخاص بك للدخول.';
    } else {
        codeGroup.style.display = 'none';
        codeInput.required = false;
        codeInput.value = '';
        if (hintEl) hintEl.textContent = '🎲 أول دخول لك: سيتم توليد رمز عشوائي ثابت لك الآن لتنسخه وتحفظه.';
    }
}

document.addEventListener('keydown', (e) => {
    const isStudentResultActive = document.getElementById('studentResultView').classList.contains('active');
    if (isStudentResultActive && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        showToast('🚫 الطباعة غير متاحة للطالب؛ المشاهدة فقط.');
    }
});

// ================= تفعيل أزرار اختيار الألوان =================
function bindColorPickers(container) {
    container.querySelectorAll('.color-picker').forEach(picker => {
        const targetInputId = picker.getAttribute('data-target');
        const targetInput = document.getElementById(targetInputId);

        picker.querySelectorAll('.color-dot').forEach(dot => {
            dot.onclick = () => {
                picker.querySelectorAll('.color-dot').forEach(d => d.classList.remove('active'));
                dot.classList.add('active');

                const selectedColor = dot.getAttribute('data-val');
                picker.setAttribute('data-color', selectedColor);

                if (targetInput) {
                    targetInput.classList.remove('text-color-default', 'text-color-red', 'text-color-yellow', 'text-color-green');
                    targetInput.classList.add(`text-color-${selectedColor}`);
                }
            };
        });
    });
}

function setPickerColor(targetInputId, color = 'default') {
    const picker = document.querySelector(`.color-picker[data-target="${targetInputId}"]`);
    const input = document.getElementById(targetInputId);
    if (!picker || !input) return;

    picker.setAttribute('data-color', color);
    picker.querySelectorAll('.color-dot').forEach(dot => {
        dot.classList.toggle('active', dot.getAttribute('data-val') === color);
    });

    input.classList.remove('text-color-default', 'text-color-red', 'text-color-yellow', 'text-color-green');
    input.classList.add(`text-color-${color}`);
}

// ================= الأحداث الرئيسية =================
function setupEventListeners() {
    document.getElementById('studentNameInput').addEventListener('input', (e) => {
        updateStudentSecretCodeFieldVisibility(e.target.value);
    });

    document.getElementById('studentLoginForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const cleanName = document.getElementById('studentNameInput').value.replace(/\s+/g, ' ').trim();
        const norm = normalizeFullName(cleanName);
        const enteredCode = document.getElementById('studentSecretCodeInput').value.trim();

        if (!norm) return;

        const firstTime = isStudentFirstTimeEntry(cleanName);

        if (!firstTime) {
            const passport = ensureStudentPassport(cleanName, true);
            updateStudentSecretCodeFieldVisibility(cleanName);

            if (!enteredCode) {
                showToast('🔑 أدخل رمز الدخول الخاص بك للدخول.');
                document.getElementById('studentSecretCodeInput').focus();
                return;
            }

            if (enteredCode !== passport.code) {
                showToast('🚫 رمز الدخول غير صحيح لهذا الاسم الرباعي!');
                document.getElementById('studentSecretCodeInput').select();
                return;
            }

            saveData();
            lockStudentToCurrentDevice(passport.name || cleanName, passport.code);
            selectedStudentSubjectFilter = 'ALL';
            renderStudentResult(activeStudentSession.studentName, activeStudentSession.code);
            switchView('studentResultView', { bypassDeviceLock: true });
            showToast('🎉 تم الدخول وتثبيت جلستك على هذا الجهاز');
            return;
        }

        const passport = ensureStudentPassport(cleanName, true);

        const hasAnyGrade = appData.grades.some(g => normalizeFullName(g.studentName) === norm);
        if (!hasAnyGrade) {
            appData.grades.push({
                subjectId: appData.subjects[0] ? appData.subjects[0].id : 'general',
                studentName: cleanName,
                studentCode: passport.code,
                score: 0,
                note: 'بانتظار رصد الدرجة من التدريسي',
                noteColor: 'default',
                customValues: {}
            });
        }

        saveData();
        lockStudentToCurrentDevice(cleanName, passport.code);

        pendingStudentResult = {
            name: cleanName,
            code: passport.code
        };

        document.getElementById('generatedStudentCodeDisplay').textContent = passport.code;
        document.getElementById('studentSecretCodeInput').value = '';
        updateStudentSecretCodeFieldVisibility(cleanName);
        document.getElementById('studentCodeNoticeModal').classList.add('show');
    });

    // دخول التدريسي
    document.getElementById('teacherLoginForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const subId = document.getElementById('subjectSelect').value;
        if (!subId) {
            showToast('📚 يرجى إنشاء مادة جديدة أولاً.');
            return;
        }
        const code = document.getElementById('subjectCodeInput').value.trim();

        const subject = appData.subjects.find(s => s.id === subId);
        if (!subject || subject.code !== code) {
            showToast('🚫 الرمز السري للمادة غير صحيح!');
            return;
        }

        currentSubjectId = subId;
        selectedGradeIndices.clear();
        document.getElementById('subjectCodeInput').value = '';
        loadTeacherDashboard();
        switchView('teacherDashboardView');
        showToast(`👋 مرحباً بك في لوحة إدارة ${subject.name}`);
    });

    // حفظ الدرجة (إغلاق أو متابعة للطالب التالي)
    document.getElementById('gradeForm').addEventListener('submit', (e) => {
        e.preventDefault();
        saveGrade(false);
    });

    // إضافة حقل مخصص جديد للمادة مع الإيموجي المختار
    document.getElementById('addCustomFieldForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fieldName = document.getElementById('newFieldNameInput').value.trim();
        const chosenEmoji = (document.getElementById('selectedFieldEmojiInput')?.value || '🧩').trim();
        if (!fieldName) return;

        const subject = appData.subjects.find(s => s.id === currentSubjectId);
        if (!subject.customFields) subject.customFields = [];

        const newFieldId = 'field_' + Date.now();
        subject.customFields.push({ id: newFieldId, name: fieldName, emoji: chosenEmoji });
        
        saveData();
        document.getElementById('newFieldNameInput').value = '';
        resetFieldEmojiSelection('🧩');
        renderCustomFieldsList();
        loadTeacherDashboard();
        showToast(`${chosenEmoji} تمت إضافة حقل "${fieldName}" بنجاح`);
    });

    // إضافة مادة جديدة
    document.getElementById('newSubjectForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = document.getElementById('newSubName').value.trim();
        const teacher = document.getElementById('newSubTeacher').value.trim();
        const code = document.getElementById('newSubCode').value.trim();

        const newId = 'sub_' + Date.now();
        appData.subjects.push({
            id: newId,
            name,
            teacher,
            code,
            customFields: [],
            headerLabels: { ...DEFAULT_HEADER_LABELS },
            hiddenDefaultColumns: []
        });
        saveData();
        populateSubjectDropdown();
        
        closeModal('newSubjectModal');
        document.getElementById('newSubjectForm').reset();
        
        currentSubjectId = newId;
        selectedGradeIndices.clear();
        loadTeacherDashboard();
        switchView('teacherDashboardView');
        showToast('🎉 تم إنشاء المادة والدخول بنجاح!');
    });

    // البحث في جدول التدريسي
    document.getElementById('teacherSearchInput').addEventListener('input', (e) => {
        loadTeacherDashboard(e.target.value.trim().toLowerCase());
    });
}

function continueToStudentResult() {
    closeModal('studentCodeNoticeModal');
    const target = pendingStudentResult || activeStudentSession;
    if (target) {
        selectedStudentSubjectFilter = 'ALL';
        renderStudentResult(target.studentName || target.name, target.code);
        pendingStudentResult = null;
        switchView('studentResultView', { bypassDeviceLock: true });
    }
}

// ================= حفظ الدرجة مع دعم تعديل الرمز السري للطالب =================
function saveGrade(keepOpenForNext = false) {
    const form = document.getElementById('gradeForm');
    if (!form.reportValidity()) return;

    const subject = appData.subjects.find(s => s.id === currentSubjectId);
    const editIdx = parseInt(document.getElementById('editGradeIndex').value);
    const studentName = document.getElementById('modalStudentName').value.replace(/\s+/g, ' ').trim();
    const enteredCode = document.getElementById('modalStudentCode').value.trim();
    const score = parseFloat(document.getElementById('modalStudentScore').value);
    const note = document.getElementById('modalStudentNote').value.trim();
    const noteColor = document.querySelector('.color-picker[data-target="modalStudentNote"]').getAttribute('data-color') || 'default';

    const existingForStudent = appData.grades.find(
        g => normalizeFullName(g.studentName) === normalizeFullName(studentName)
    );
    const fallbackCode = enteredCode || (editIdx !== -1 && appData.grades[editIdx] ? appData.grades[editIdx].studentCode : '') || (existingForStudent ? existingForStudent.studentCode : '');
    const passport = ensureStudentPassport(studentName, false, fallbackCode);
    const studentCode = passport.code;

    const customValues = {};
    (subject.customFields || []).forEach(field => {
        const inputEl = document.getElementById(`custom_input_${field.id}`);
        const pickerEl = document.querySelector(`.color-picker[data-target="custom_input_${field.id}"]`);
        if (inputEl) {
            customValues[field.id] = {
                value: inputEl.value.trim(),
                color: pickerEl ? pickerEl.getAttribute('data-color') : 'default'
            };
        }
    });

    const gradeObj = {
        subjectId: currentSubjectId,
        studentName,
        studentCode,
        score,
        note,
        noteColor,
        customValues
    };

    if (editIdx === -1) {
        const existingIdx = appData.grades.findIndex(
            g => g.subjectId === currentSubjectId && normalizeFullName(g.studentName) === normalizeFullName(studentName)
        );
        if (existingIdx !== -1) {
            appData.grades[existingIdx] = gradeObj;
            showToast(`🔄 تم تحديث درجة (${studentName}) | الرمز: ${studentCode}`);
        } else {
            appData.grades.push(gradeObj);
            showToast(`✅ تمت إضافة (${studentName}) | الرمز: ${studentCode}`);
        }
    } else {
        appData.grades[editIdx] = gradeObj;
        showToast('✏️ تم تعديل الدرجة والرمز بنجاح');
    }

    ensureStudentPassport(studentName, false, studentCode);
    saveData();
    loadTeacherDashboard();

    if (keepOpenForNext) {
        document.getElementById('editGradeIndex').value = '-1';
        document.getElementById('modalStudentCode').value = '';
        document.getElementById('modalStudentName').value = '';
        document.getElementById('modalStudentScore').value = '';
        document.getElementById('modalStudentNote').value = '';
        setPickerColor('modalStudentNote', 'default');
        buildDynamicFieldsInputs({});
        setTimeout(() => document.getElementById('modalStudentName').focus(), 50);
    } else {
        closeModal('gradeModal');
    }
}

// ================= عرض كشف درجات الطالب مع جميع المواد واختيار المادة =================
function renderStudentResult(name, code) {
    const norm = normalizeFullName(name);
    const passportCode = ensureStudentPassport(name, false).code || code;
    const studentRecords = appData.grades.filter(g => normalizeFullName(g.studentName) === norm);

    document.getElementById('resStudentName').textContent = name;
    document.getElementById('resStudentCode').textContent = passportCode;

    const allSubjectsEntries = [];

    appData.subjects.forEach(sub => {
        const rec = studentRecords.find(g => g.subjectId === sub.id);
        allSubjectsEntries.push({
            subjectId: sub.id,
            subjectName: sub.name,
            teacherName: sub.teacher,
            customFields: sub.customFields || [],
            score: rec ? rec.score : 0,
            hasRecord: Boolean(rec),
            note: rec ? rec.note : 'لم تُرصد درجة بعد',
            noteColor: rec ? (rec.noteColor || 'default') : 'default',
            customValues: rec ? (rec.customValues || {}) : {}
        });
    });

    studentRecords.forEach(rec => {
        const alreadyIncluded = allSubjectsEntries.some(e => e.subjectId === rec.subjectId);
        if (!alreadyIncluded) {
            allSubjectsEntries.push({
                subjectId: rec.subjectId,
                subjectName: 'مادة دراسية',
                teacherName: '-',
                customFields: [],
                score: rec.score,
                hasRecord: true,
                note: rec.note || '-',
                noteColor: rec.noteColor || 'default',
                customValues: rec.customValues || {}
            });
        }
    });

    if (allSubjectsEntries.length > 0) {
        const totalScore = allSubjectsEntries.reduce((sum, item) => sum + Number(item.score || 0), 0);
        const avg = (totalScore / allSubjectsEntries.length).toFixed(1);
        const hasFail = allSubjectsEntries.some(item => Number(item.score || 0) < 50);
        document.getElementById('resStudentAvg').textContent = avg + '%';
        document.getElementById('resStudentStatus').textContent = hasFail ? '⚠️ مكمل / راسب في مادة' : '🌟 ناجح بتفوق';
    } else {
        document.getElementById('resStudentAvg').textContent = '0%';
        document.getElementById('resStudentStatus').textContent = '—';
    }

    const chipsContainer = document.getElementById('studentSubjectsChips');
    chipsContainer.innerHTML = '';

    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = `subject-chip ${selectedStudentSubjectFilter === 'ALL' ? 'active' : ''}`;
    allBtn.textContent = `📚 جميع المواد (${allSubjectsEntries.length})`;
    allBtn.onclick = () => {
        selectedStudentSubjectFilter = 'ALL';
        renderStudentResult(name, passportCode);
    };
    chipsContainer.appendChild(allBtn);

    allSubjectsEntries.forEach(entry => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `subject-chip ${selectedStudentSubjectFilter === entry.subjectId ? 'active' : ''}`;
        btn.textContent = `📖 ${entry.subjectName} (${entry.score})`;
        btn.onclick = () => {
            selectedStudentSubjectFilter = entry.subjectId;
            renderStudentResult(name, passportCode);
        };
        chipsContainer.appendChild(btn);
    });

    const visibleEntries = selectedStudentSubjectFilter === 'ALL'
        ? allSubjectsEntries
        : allSubjectsEntries.filter(item => item.subjectId === selectedStudentSubjectFilter);

    const tbody = document.getElementById('studentGradesTableBody');
    tbody.innerHTML = '';

    if (visibleEntries.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:28px; color:var(--text-muted);">📭 لا توجد مواد متاحة حالياً.</td></tr>`;
        return;
    }

    visibleEntries.forEach((item, index) => {
        let customTagsHtml = '';
        if (item.customFields && item.customFields.length > 0 && item.customValues) {
            const tags = item.customFields.map(f => {
                const entry = item.customValues[f.id];
                if (!entry || !entry.value) return '';
                const fEmoji = f.emoji || '🧩';
                return `<span class="custom-tag">${fEmoji} ${f.name}: <span class="text-color-${entry.color || 'default'}">${entry.value}</span></span>`;
            }).filter(Boolean).join('');
            if (tags) customTagsHtml = `<div class="student-custom-tags">${tags}</div>`;
        }

        const gradeInfo = getGradeEvaluation(item.score);
        const noteColorClass = `text-color-${item.noteColor || 'default'}`;

        tbody.innerHTML += `
            <tr>
                <td>${index + 1}</td>
                <td><strong>${item.subjectName}</strong></td>
                <td>${item.teacherName}</td>
                <td><strong>${item.score}</strong> / 100</td>
                <td><span class="grade-pill ${item.score >= 50 ? 'grade-pass' : 'grade-fail'}">${gradeInfo}</span></td>
                <td>${customTagsHtml || '-'}</td>
                <td class="${noteColorClass}">${item.note || '-'}</td>
            </tr>
        `;
    });
}

// ================= لوحة تحكم التدريسي وتعديل/حذف/إضافة حقول رأس الجدول =================
function populateSubjectDropdown() {
    const select = document.getElementById('subjectSelect');
    select.innerHTML = '';

    if (appData.subjects.length === 0) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = '-- لا توجد مواد مسجلة، أنشئ مادة جديدة من الأسفل --';
        select.appendChild(opt);
        return;
    }

    appData.subjects.forEach(sub => {
        const opt = document.createElement('option');
        opt.value = sub.id;
        opt.textContent = `${sub.name} (${sub.teacher})`;
        select.appendChild(opt);
    });
}

function renderEditableHeaderCell(labelText, onEditFnName, onDeleteFnName) {
    return `
        <span class="th-editable-wrap">
            <span>${labelText}</span>
            <span class="th-actions">
                <button type="button" class="th-action-btn" onclick="${onEditFnName}" title="تعديل عنوان الحقل"><i class="fa-solid fa-pen"></i></button>
                <button type="button" class="th-action-btn delete-col" onclick="${onDeleteFnName}" title="حذف الحقل"><i class="fa-solid fa-xmark"></i></button>
            </span>
        </span>
    `;
}

function editDefaultHeaderLabel(colKey) {
    const subject = appData.subjects.find(s => s.id === currentSubjectId);
    if (!subject) return;
    ensureSubjectHeaderConfig(subject);

    const currentLabel = subject.headerLabels[colKey] || DEFAULT_HEADER_LABELS[colKey];
    const updated = prompt('أدخل الاسم الجديد للحقل:', currentLabel);
    if (updated === null) return;

    const clean = updated.trim();
    if (!clean) {
        showToast('⚠️ لا يمكن أن يكون اسم الحقل فارغاً.');
        return;
    }

    subject.headerLabels[colKey] = clean;
    saveData();
    const query = (document.getElementById('teacherSearchInput')?.value || '').trim().toLowerCase();
    loadTeacherDashboard(query);
    showToast(`✏️ تم تعديل اسم الحقل إلى "${clean}"`);
}

function deleteDefaultHeaderColumn(colKey) {
    const subject = appData.subjects.find(s => s.id === currentSubjectId);
    if (!subject) return;
    ensureSubjectHeaderConfig(subject);

    const label = subject.headerLabels[colKey] || DEFAULT_HEADER_LABELS[colKey];
    if (confirm(`هل تريد حذف حقل "${label}" من الجدول؟`)) {
        if (!subject.hiddenDefaultColumns.includes(colKey)) {
            subject.hiddenDefaultColumns.push(colKey);
        }
        saveData();
        const query = (document.getElementById('teacherSearchInput')?.value || '').trim().toLowerCase();
        loadTeacherDashboard(query);
        showToast(`🗑️ تم حذف حقل "${label}"`);
    }
}

function editCustomHeaderField(fieldId) {
    const subject = appData.subjects.find(s => s.id === currentSubjectId);
    if (!subject || !Array.isArray(subject.customFields)) return;
    const field = subject.customFields.find(f => f.id === fieldId);
    if (!field) return;

    const updated = prompt('أدخل الاسم الجديد للحقل:', field.name);
    if (updated === null) return;
    const clean = updated.trim();
    if (!clean) {
        showToast('⚠️ لا يمكن أن يكون اسم الحقل فارغاً.');
        return;
    }

    field.name = clean;
    saveData();
    const query = (document.getElementById('teacherSearchInput')?.value || '').trim().toLowerCase();
    loadTeacherDashboard(query);
    showToast(`✏️ تم تعديل الحقل إلى "${clean}"`);
}

function deleteCustomHeaderFieldById(fieldId) {
    const subject = appData.subjects.find(s => s.id === currentSubjectId);
    if (!subject || !Array.isArray(subject.customFields)) return;
    const idx = subject.customFields.findIndex(f => f.id === fieldId);
    if (idx === -1) return;

    const fieldName = subject.customFields[idx].name;
    if (confirm(`هل تريد حذف حقل "${fieldName}"؟`)) {
        subject.customFields.splice(idx, 1);
        saveData();
        const query = (document.getElementById('teacherSearchInput')?.value || '').trim().toLowerCase();
        loadTeacherDashboard(query);
        showToast(`🗑️ تم حذف حقل "${fieldName}"`);
    }
}

function quickAddHeaderColumn() {
    const subject = appData.subjects.find(s => s.id === currentSubjectId);
    if (!subject) return;
    ensureSubjectHeaderConfig(subject);

    const fieldName = prompt('أدخل اسم الحقل الجديد الذي تريد إضافته:');
    if (fieldName === null) return;
    const clean = fieldName.trim();
    if (!clean) {
        showToast('⚠️ يرجى إدخال اسم للحقل.');
        return;
    }

    if (!Array.isArray(subject.customFields)) {
        subject.customFields = [];
    }

    const newFieldId = 'field_' + Date.now();
    subject.customFields.push({ id: newFieldId, name: clean, emoji: '🧩' });
    saveData();
    const query = (document.getElementById('teacherSearchInput')?.value || '').trim().toLowerCase();
    loadTeacherDashboard(query);
    showToast(`➕ تمت إضافة حقل "${clean}" بنجاح`);
}

function loadTeacherDashboard(searchQuery = '') {
    const subject = appData.subjects.find(s => s.id === currentSubjectId);
    if (!subject) return;

    ensureSubjectHeaderConfig(subject);

    document.getElementById('dashSubjectName').textContent = `📚 إدارة مادة: ${subject.name}`;
    document.getElementById('dashTeacherName').textContent = `👨‍🏫 التدريسي: ${subject.teacher}`;

    const customFields = subject.customFields || [];
    const hiddenCols = new Set(subject.hiddenDefaultColumns || []);
    const labels = subject.headerLabels;

    const showName = !hiddenCols.has('studentName');
    const showCode = !hiddenCols.has('studentCode');
    const showScore = !hiddenCols.has('score');
    const showEval = !hiddenCols.has('evaluation');
    const showNote = !hiddenCols.has('note');
    const showActions = !hiddenCols.has('actions');

    const thead = document.getElementById('teacherGradesTableHead');
    let headersHtml = `
        <tr>
            <th style="width: 44px;"><input type="checkbox" id="selectAllGradesCheckbox" onchange="toggleSelectAllGrades(this.checked)" title="تحديد الكل"></th>
    `;

    if (showName) {
        headersHtml += `<th>${renderEditableHeaderCell(labels.studentName, "editDefaultHeaderLabel('studentName')", "deleteDefaultHeaderColumn('studentName')")}</th>`;
    }
    if (showCode) {
        headersHtml += `<th>${renderEditableHeaderCell(labels.studentCode, "editDefaultHeaderLabel('studentCode')", "deleteDefaultHeaderColumn('studentCode')")}</th>`;
    }
    if (showScore) {
        headersHtml += `<th>${renderEditableHeaderCell(labels.score, "editDefaultHeaderLabel('score')", "deleteDefaultHeaderColumn('score')")}</th>`;
    }
    if (showEval) {
        headersHtml += `<th>${renderEditableHeaderCell(labels.evaluation, "editDefaultHeaderLabel('evaluation')", "deleteDefaultHeaderColumn('evaluation')")}</th>`;
    }

    customFields.forEach(f => {
        const title = `${f.emoji || '🧩'} ${f.name}`;
        headersHtml += `<th>${renderEditableHeaderCell(title, `editCustomHeaderField('${f.id}')`, `deleteCustomHeaderFieldById('${f.id}')`)}</th>`;
    });

    if (showNote) {
        headersHtml += `<th>${renderEditableHeaderCell(labels.note, "editDefaultHeaderLabel('note')", "deleteDefaultHeaderColumn('note')")}</th>`;
    }
    if (showActions) {
        headersHtml += `
            <th>
                <span class="th-editable-wrap">
                    <span>${labels.actions}</span>
                    <span class="th-actions">
                        <button type="button" class="th-action-btn" onclick="quickAddHeaderColumn()" title="إضافة حقل جديد"><i class="fa-solid fa-plus"></i></button>
                        <button type="button" class="th-action-btn" onclick="editDefaultHeaderLabel('actions')" title="تعديل عنوان الحقل"><i class="fa-solid fa-pen"></i></button>
                        <button type="button" class="th-action-btn delete-col" onclick="deleteDefaultHeaderColumn('actions')" title="حذف الحقل"><i class="fa-solid fa-xmark"></i></button>
                    </span>
                </span>
            </th>
        `;
    }

    headersHtml += `</tr>`;
    thead.innerHTML = headersHtml;

    let subjectGrades = appData.grades
        .map((g, originalIndex) => ({ ...g, originalIndex }))
        .filter(g => g.subjectId === currentSubjectId);

    updateStats(subjectGrades);

    if (searchQuery) {
        subjectGrades = subjectGrades.filter(g => 
            g.studentName.toLowerCase().includes(searchQuery) || 
            String(g.studentCode || '').toLowerCase().includes(searchQuery)
        );
    }

    const tbody = document.getElementById('teacherGradesTableBody');
    tbody.innerHTML = '';

    const visibleColsCount = 1
        + (showName ? 1 : 0)
        + (showCode ? 1 : 0)
        + (showScore ? 1 : 0)
        + (showEval ? 1 : 0)
        + customFields.length
        + (showNote ? 1 : 0)
        + (showActions ? 1 : 0);

    if (subjectGrades.length === 0) {
        tbody.innerHTML = `<tr><td colspan="${visibleColsCount}" style="text-align:center; padding: 32px; color: var(--text-muted);">📭 لا توجد درجات مسجلة حالياً. اضغط على "➕ إضافة طالب" أو "📥 استيراد جماعي" للبدء.</td></tr>`;
        updateSelectionToolbar(subjectGrades);
        return;
    }

    subjectGrades.forEach(g => {
        const evalText = getGradeEvaluation(g.score);
        const noteColorClass = `text-color-${g.noteColor || 'default'}`;
        const passport = ensureStudentPassport(g.studentName, false);
        const studentSecretCode = g.studentCode || passport.code;
        const isChecked = selectedGradeIndices.has(g.originalIndex);

        let rowHtml = `
            <tr>
                <td>
                    <input type="checkbox" class="row-select-checkbox" ${isChecked ? 'checked' : ''} onchange="toggleGradeSelection(${g.originalIndex}, this.checked)">
                </td>
        `;

        if (showName) {
            rowHtml += `<td><strong>${g.studentName}</strong></td>`;
        }
        if (showCode) {
            rowHtml += `
                <td>
                    <code dir="ltr" style="cursor:pointer;" onclick="copyTextToClipboard('${studentSecretCode}')" title="انقر لنسخ رمز الطالب">${studentSecretCode}</code>
                </td>
            `;
        }
        if (showScore) {
            rowHtml += `<td><strong>${g.score}</strong></td>`;
        }
        if (showEval) {
            rowHtml += `<td><span class="grade-pill ${g.score >= 50 ? 'grade-pass' : 'grade-fail'}">${evalText}</span></td>`;
        }

        customFields.forEach(f => {
            const entry = (g.customValues && g.customValues[f.id]) ? g.customValues[f.id] : { value: '-', color: 'default' };
            rowHtml += `<td class="text-color-${entry.color || 'default'}">${entry.value || '-'}</td>`;
        });

        if (showNote) {
            rowHtml += `<td class="${noteColorClass}">${g.note || '-'}</td>`;
        }
        if (showActions) {
            rowHtml += `
                <td>
                    <div class="action-btns">
                        <button class="btn-edit" onclick="openEditGradeModal(${g.originalIndex})" title="تعديل"><i class="fa-solid fa-pen"></i></button>
                        <button class="btn-delete" onclick="deleteGrade(${g.originalIndex})" title="حذف"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </td>
            `;
        }

        rowHtml += `</tr>`;
        tbody.innerHTML += rowHtml;
    });

    updateSelectionToolbar(subjectGrades);
}

// ================= التحديد والحذف المحدد وحذف الكل =================
function toggleGradeSelection(originalIndex, checked) {
    if (checked) {
        selectedGradeIndices.add(originalIndex);
    } else {
        selectedGradeIndices.delete(originalIndex);
    }
    const query = (document.getElementById('teacherSearchInput')?.value || '').trim().toLowerCase();
    let visibleGrades = appData.grades
        .map((g, originalIndex) => ({ ...g, originalIndex }))
        .filter(g => g.subjectId === currentSubjectId);
    if (query) {
        visibleGrades = visibleGrades.filter(g =>
            g.studentName.toLowerCase().includes(query) ||
            String(g.studentCode || '').toLowerCase().includes(query)
        );
    }
    updateSelectionToolbar(visibleGrades);
}

function toggleSelectAllGrades(checked) {
    const query = (document.getElementById('teacherSearchInput')?.value || '').trim().toLowerCase();
    let visibleGrades = appData.grades
        .map((g, originalIndex) => ({ ...g, originalIndex }))
        .filter(g => g.subjectId === currentSubjectId);
    if (query) {
        visibleGrades = visibleGrades.filter(g =>
            g.studentName.toLowerCase().includes(query) ||
            String(g.studentCode || '').toLowerCase().includes(query)
        );
    }

    visibleGrades.forEach(g => {
        if (checked) {
            selectedGradeIndices.add(g.originalIndex);
        } else {
            selectedGradeIndices.delete(g.originalIndex);
        }
    });

    loadTeacherDashboard(query);
}

function updateSelectionToolbar(visibleGrades = []) {
    const deleteSelectedBtn = document.getElementById('deleteSelectedBtn');
    const selectedCountEl = document.getElementById('selectedGradesCount');
    const deleteAllBtn = document.getElementById('deleteAllBtn');
    const selectAllCheckbox = document.getElementById('selectAllGradesCheckbox');

    const validSelectedCount = Array.from(selectedGradeIndices).filter(
        idx => idx >= 0 && idx < appData.grades.length && appData.grades[idx]?.subjectId === currentSubjectId
    ).length;

    if (selectedCountEl) selectedCountEl.textContent = validSelectedCount;
    if (deleteSelectedBtn) {
        deleteSelectedBtn.style.display = validSelectedCount > 0 ? 'inline-flex' : 'none';
    }

    const subjectTotalCount = appData.grades.filter(g => g.subjectId === currentSubjectId).length;
    if (deleteAllBtn) {
        deleteAllBtn.style.display = subjectTotalCount > 0 ? 'inline-flex' : 'none';
    }

    if (selectAllCheckbox) {
        selectAllCheckbox.checked = visibleGrades.length > 0 && visibleGrades.every(g => selectedGradeIndices.has(g.originalIndex));
    }
}

function deleteSelectedGrades() {
    const indicesToDelete = Array.from(selectedGradeIndices).filter(
        idx => idx >= 0 && idx < appData.grades.length && appData.grades[idx]?.subjectId === currentSubjectId
    );
    if (indicesToDelete.length === 0) return;

    if (confirm(`هل أنت متأكد من حذف (${indicesToDelete.length}) من الطلبة المحددين نهائياً؟`)) {
        const indexSet = new Set(indicesToDelete);
        appData.grades = appData.grades.filter((_, idx) => !indexSet.has(idx));
        selectedGradeIndices.clear();
        saveData();
        const query = (document.getElementById('teacherSearchInput')?.value || '').trim().toLowerCase();
        loadTeacherDashboard(query);
        showToast(`🗑️ تم حذف (${indicesToDelete.length}) طالب محدد بنجاح`);
    }
}

function deleteAllGrades() {
    const subjectGradesCount = appData.grades.filter(g => g.subjectId === currentSubjectId).length;
    if (subjectGradesCount === 0) {
        showToast('📭 لا توجد درجات لحذفها في هذه المادة.');
        return;
    }

    if (confirm(`هل أنت متأكد من حذف جميع درجات الطلبة في هذه المادة (${subjectGradesCount} طالب) نهائياً؟`)) {
        appData.grades = appData.grades.filter(g => g.subjectId !== currentSubjectId);
        selectedGradeIndices.clear();
        saveData();
        const query = (document.getElementById('teacherSearchInput')?.value || '').trim().toLowerCase();
        loadTeacherDashboard(query);
        showToast('🧹 تم حذف جميع درجات المادة بنجاح');
    }
}

function updateStats(grades) {
    const total = grades.length;
    document.getElementById('statTotalStudents').textContent = total;

    if (total === 0) {
        document.getElementById('statPassRate').textContent = '0%';
        document.getElementById('statAvgGrade').textContent = '0';
        document.getElementById('statMaxGrade').textContent = '0';
        return;
    }

    const passed = grades.filter(g => g.score >= 50).length;
    const sum = grades.reduce((acc, g) => acc + g.score, 0);
    const max = Math.max(...grades.map(g => g.score));

    document.getElementById('statPassRate').textContent = Math.round((passed / total) * 100) + '%';
    document.getElementById('statAvgGrade').textContent = (sum / total).toFixed(1);
    document.getElementById('statMaxGrade').textContent = max;
}

// ================= بناء الحقول الديناميكية داخل نافذة الإضافة/التعديل =================
function buildDynamicFieldsInputs(existingValues = {}) {
    const subject = appData.subjects.find(s => s.id === currentSubjectId);
    const container = document.getElementById('dynamicFieldsContainer');
    container.innerHTML = '';

    if (!subject || !subject.customFields || subject.customFields.length === 0) return;

    subject.customFields.forEach(field => {
        const saved = existingValues[field.id] || { value: '', color: 'default' };
        const inputId = `custom_input_${field.id}`;
        const fEmoji = field.emoji || '🧩';

        const fieldHtml = `
            <div class="form-group">
                <div class="label-with-colors">
                    <label>${fEmoji} ${field.name}</label>
                    <div class="color-picker" data-target="${inputId}" data-color="${saved.color}">
                        <button type="button" class="color-dot dot-default ${saved.color === 'default' ? 'active' : ''}" data-val="default" title="افتراضي">⚪</button>
                        <button type="button" class="color-dot dot-green ${saved.color === 'green' ? 'active' : ''}" data-val="green" title="أخضر">🟢</button>
                        <button type="button" class="color-dot dot-yellow ${saved.color === 'yellow' ? 'active' : ''}" data-val="yellow" title="أصفر">🟡</button>
                        <button type="button" class="color-dot dot-red ${saved.color === 'red' ? 'active' : ''}" data-val="red" title="أحمر">🔴</button>
                    </div>
                </div>
                <input type="text" id="${inputId}" class="text-color-${saved.color}" value="${saved.value}" placeholder="أدخل محتوى ${field.name}...">
            </div>
        `;
        container.innerHTML += fieldHtml;
    });

    bindColorPickers(container);
}

// ================= إدارة حقول المادة المخصصة =================
function openManageFieldsModal() {
    resetFieldEmojiSelection('🧩');
    renderCustomFieldsList();
    document.getElementById('manageFieldsModal').classList.add('show');
}

function renderCustomFieldsList() {
    const subject = appData.subjects.find(s => s.id === currentSubjectId);
    const list = document.getElementById('customFieldsList');
    const fields = subject.customFields || [];

    if (fields.length === 0) {
        list.innerHTML = `<p style="text-align:center; color: var(--text-muted); padding: 15px;">📭 لا توجد حقول إضافية حالياً. أضف حقلاً من الأعلى.</p>`;
        return;
    }

    list.innerHTML = fields.map((f, idx) => `
        <div class="custom-field-item">
            <strong>${f.emoji || '🧩'} ${f.name}</strong>
            <div style="display:flex; gap:6px;">
                <button type="button" class="btn-edit" onclick="editCustomHeaderField('${f.id}'); renderCustomFieldsList();" title="تعديل الحقل">
                    <i class="fa-solid fa-pen"></i>
                </button>
                <button type="button" class="btn-delete" onclick="deleteCustomField(${idx})" title="حذف الحقل">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </div>
        </div>
    `).join('');
}

function deleteCustomField(index) {
    if (confirm('هل تريد حذف هذا الحقل من المادة؟')) {
        const subject = appData.subjects.find(s => s.id === currentSubjectId);
        subject.customFields.splice(index, 1);
        saveData();
        renderCustomFieldsList();
        loadTeacherDashboard();
        showToast('🗑️ تم حذف الحقل بنجاح');
    }
}

// ================= التعرف التلقائي على الحقول المخصصة واستيراد البيانات =================
function normalizeFieldTitle(rawTitle) {
    return String(rawTitle || '')
        .replace(/^🧩\s*/, '')
        .replace(/[:：=]+$/, '')
        .trim();
}

function ensureSubjectCustomField(subject, rawFieldName) {
    const cleanName = normalizeFieldTitle(rawFieldName);
    if (!cleanName) return null;

    if (!Array.isArray(subject.customFields)) {
        subject.customFields = [];
    }

    const existing = subject.customFields.find(
        f => normalizeFieldTitle(f.name).toLowerCase() === cleanName.toLowerCase()
    );
    if (existing) return existing;

    const newField = {
        id: 'field_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        name: cleanName,
        emoji: '🧩'
    };
    subject.customFields.push(newField);
    return newField;
}

function extractFieldPairsFromText(text) {
    const pairs = [];
    const str = String(text || '').trim();
    if (!str) return pairs;

    const pattern = /([A-Za-z\u0600-\u06FF_][\w\u0600-\u06FF\s()/%.-]{0,35}?\s*(?:\(\s*\d+(?:\.\d+)?\s*%?\s*\)|\d+(?:\.\d+)?\s*%))\s*[:：=\-–—]\s*([^,،\t\n]+)/g;
    let match;
    while ((match = pattern.exec(str)) !== null) {
        const fieldName = normalizeFieldTitle(match[1]);
        const fieldVal = String(match[2] || '').trim();
        if (fieldName && fieldVal) {
            pairs.push({ name: fieldName, value: fieldVal });
        }
    }

    if (pairs.length > 0) return pairs;

    const colonParts = str.split(/[،,;]+/).map(s => s.trim()).filter(Boolean);
    colonParts.forEach(chunk => {
        const kv = chunk.match(/^([A-Za-z\u0600-\u06FF_][\w\u0600-\u06FF\s()/%.-]{0,30}?)\s*[:：=]\s*(.+)$/);
        if (kv) {
            const kName = normalizeFieldTitle(kv[1]);
            const kVal = String(kv[2] || '').trim();
            if (kName && kVal && !/^(الاسم|الاسم الرباعي|اسم الطالب|الطالب|الرمز|الكود|الدرجة|الدرجة النهائية|ملاحظة|ملاحظات)$/i.test(kName)) {
                pairs.push({ name: kName, value: kVal });
            }
        }
    });

    return pairs;
}

function isHeaderRow(parts) {
    const joined = parts.join(' ').trim();
    const hasNumber = parts.some(p => {
        const cleaned = String(p).replace(/[^\d.-]/g, '');
        return cleaned !== '' && !Number.isNaN(Number(cleaned));
    });
    if (hasNumber) return false;
    return /^(الاسم|الاسم الرباعي|اسم الطالب|الطالب|الرمز|الكود|الدرجة|النتيجة|الملاحظات|ت|تسلسل)(\s|,|،|\t|$)/i.test(joined) && parts.length <= 8;
}

function extractLinesFromDocxXml(xmlString) {
    const lines = [];

    const trMatches = xmlString.match(/<w:tr[\s\S]*?<\/w:tr>/g);
    if (trMatches && trMatches.length > 0) {
        trMatches.forEach(tr => {
            const tcMatches = tr.match(/<w:tc[\s\S]*?<\/w:tc>/g) || [];
            const cells = tcMatches.map(tc => {
                const pList = tc.match(/<w:p[\s\S]*?<\/w:p>/g) || [tc];
                const cellText = pList.map(p => {
                    const runs = p.match(/<w:r[\s\S]*?<\/w:r>/g) || [];
                    return runs.map(r => {
                        if (/<w:tab\b[^>]*\/?>/.test(r)) return '\t';
                        const ts = (r.match(/<w:t[^>]*>[\s\S]*?<\/w:t>/g) || [])
                            .map(t => decodeXmlEntities(t.replace(/<[^>]+>/g, '')));
                        return ts.join('');
                    }).join('');
                }).join(' ');
                return cellText.replace(/\s+/g, ' ').trim();
            });

            if (cells.some(Boolean)) {
                lines.push(cells.join('\t'));
            }
        });
        if (lines.length > 0) return lines.join('\n');
    }

    const pMatches = xmlString.match(/<w:p[\s\S]*?<\/w:p>/g) || [];
    pMatches.forEach(p => {
        const runs = p.match(/<w:r[\s\S]*?<\/w:r>/g) || [];
        let rowStr = '';

        if (runs.length > 0) {
            runs.forEach(r => {
                if (/<w:tab\b[^>]*\/?>/.test(r)) {
                    rowStr += '\t';
                    return;
                }
                const ts = (r.match(/<w:t[^>]*>[\s\S]*?<\/w:t>/g) || [])
                    .map(t => decodeXmlEntities(t.replace(/<[^>]+>/g, '')));
                rowStr += ts.join('');
            });
        } else {
            const ts = (p.match(/<w:t[^>]*>[\s\S]*?<\/w:t>/g) || [])
                .map(t => decodeXmlEntities(t.replace(/<[^>]+>/g, '')));
            rowStr = ts.join('');
        }

        rowStr = rowStr.replace(/\u00A0/g, ' ').trim();
        if (!rowStr) return;

        if (!rowStr.includes('\t')) {
            const structuredMatch = rowStr.match(
                /^([\u0600-\u06FFa-zA-Z\s]+?)\s*(?:(\d{1,6})\s+)?(100|\d{1,2}(?:\.\d+)?)\s*(.*)$/
            );
            if (structuredMatch) {
                const namePart = structuredMatch[1].replace(/\s+/g, ' ').trim();
                const scorePart = structuredMatch[3].trim();
                const notePart = (structuredMatch[4] || '').replace(/\s+/g, ' ').trim();
                rowStr = [namePart, scorePart, notePart].filter(Boolean).join('\t');
            }
        }

        lines.push(rowStr);
    });

    return lines.join('\n');
}

function parseRowsText(rawText, options = {}) {
    const allowLooseData = Boolean(options.allowLooseData);
    const subject = appData.subjects.find(s => s.id === currentSubjectId);
    const lines = String(rawText || '')
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(Boolean);

    const parsed = [];
    let skipped = 0;

    let headerColumns = null;
    if (lines.length > 0) {
        const firstParts = lines[0].includes('\t')
            ? lines[0].split('\t').map(p => p.trim())
            : lines[0].split(/[,،|]/).map(p => p.trim());
        if (isHeaderRow(firstParts)) {
            headerColumns = firstParts;
        }
    }

    lines.forEach((line, idx) => {
        let parts = line.includes('\t')
            ? line.split('\t').map(p => p.trim())
            : line.split(/[,،|]/).map(p => p.trim());

        if (parts.length === 1) {
            const compactMatch = line.match(
                /^([\u0600-\u06FFa-zA-Z\s]+?)\s*(?:\b\d{1,6}\b\s*)?(100|\d{1,2}(?:\.\d+)?)\s*([\u0600-\u06FFa-zA-Z\s().٪%-]*)$/
            );
            if (compactMatch) {
                parts = [
                    compactMatch[1].replace(/\s+/g, ' ').trim(),
                    compactMatch[2].trim(),
                    compactMatch[3].replace(/\s+/g, ' ').trim()
                ].filter(p => p !== '');
            } else if (/\s+[-–—:]\s+/.test(line)) {
                parts = line.split(/\s+[-–—:]\s+/).map(p => p.trim());
            } else {
                const spaceTokens = line.split(/\s+/).filter(Boolean);
                if (spaceTokens.length >= 2) {
                    const numIdx = spaceTokens.findIndex(tok => {
                        const n = Number(tok.replace(/[٪%]/g, ''));
                        return tok.replace(/[٪%]/g, '') !== '' && !Number.isNaN(n) && n >= 0 && n <= 100;
                    });
                    if (numIdx > 0) {
                        const nameTokens = spaceTokens.slice(0, numIdx).filter(t => !/^\d+$/.test(t));
                        const scoreTok = spaceTokens[numIdx];
                        const restTok = spaceTokens.slice(numIdx + 1).join(' ');
                        parts = [nameTokens.join(' '), scoreTok, restTok].filter(p => p !== '');
                    }
                }
            }
        }

        if (parts.every(p => p === '')) {
            skipped++;
            return;
        }

        if (isHeaderRow(parts)) {
            return;
        }

        let scoreIndex = -1;
        let parsedScore = null;
        for (let i = 0; i < parts.length; i++) {
            const rawCell = String(parts[i]).trim();
            if (/^[A-Za-z\u0600-\u06FF]+\s*\d+(?:\.\d+)?\s*%$/.test(rawCell)) {
                continue;
            }
            const cleanedNum = rawCell.replace(/[٪%]/g, '').trim();
            const num = Number(cleanedNum);
            if (cleanedNum !== '' && !Number.isNaN(num) && num >= 0 && num <= 100) {
                scoreIndex = i;
                parsedScore = Math.round(num * 10) / 10;
                break;
            }
        }

        let studentName = '';
        let extraParts = [];

        if (scoreIndex !== -1) {
            if (scoreIndex >= 1) {
                studentName = parts[0];
                extraParts = [
                    ...parts.slice(1, scoreIndex),
                    ...parts.slice(scoreIndex + 1)
                ];
            } else {
                studentName = parts[1] || `طالب ${idx + 1}`;
                extraParts = parts.slice(2);
            }
        } else if (allowLooseData) {
            studentName = parts[0] || `طالب ${idx + 1}`;
            extraParts = parts.slice(1);
            parsedScore = 0;
        } else {
            skipped++;
            return;
        }

        const customValues = {};
        const noteParts = [];

        extraParts.forEach((cell, cellIdx) => {
            const trimmedCell = String(cell || '').trim();
            if (!trimmedCell) return;

            const detectedPairs = extractFieldPairsFromText(trimmedCell);
            if (detectedPairs.length > 0) {
                detectedPairs.forEach(pair => {
                    const fieldObj = subject ? ensureSubjectCustomField(subject, pair.name) : null;
                    if (fieldObj) {
                        customValues[fieldObj.id] = { value: pair.value, color: 'default' };
                    }
                });
                return;
            }

            const actualColIndex = cellIdx + 1;
            const colHeader = headerColumns && headerColumns[actualColIndex]
                ? normalizeFieldTitle(headerColumns[actualColIndex])
                : '';

            if (colHeader && !/^(ملاحظة|ملاحظات|notes?|note|الرمز|الكود|الباسورد)$/i.test(colHeader)) {
                const fieldObj = subject ? ensureSubjectCustomField(subject, colHeader) : null;
                if (fieldObj) {
                    customValues[fieldObj.id] = { value: trimmedCell, color: 'default' };
                    return;
                }
            }

            if (!/^\d{1,5}$/.test(trimmedCell)) {
                noteParts.push(trimmedCell);
            }
        });

        const fullLinePairs = extractFieldPairsFromText(line);
        fullLinePairs.forEach(pair => {
            const fieldObj = subject ? ensureSubjectCustomField(subject, pair.name) : null;
            if (fieldObj && !customValues[fieldObj.id]) {
                customValues[fieldObj.id] = { value: pair.value, color: 'default' };
            }
        });

        studentName = String(studentName || '').replace(/\s+/g, ' ').trim();
        if (!studentName) {
            studentName = `طالب ${idx + 1}`;
        }

        const passport = ensureStudentPassport(studentName, false);

        parsed.push({
            subjectId: currentSubjectId,
            studentName,
            studentCode: passport.code,
            score: parsedScore !== null ? parsedScore : 0,
            note: noteParts.join('، ').trim(),
            noteColor: 'default',
            customValues
        });
    });

    return { parsed, skipped };
}

function applyImportedRecords(records, overwrite) {
    let added = 0;
    let updated = 0;

    records.forEach(rec => {
        const passport = ensureStudentPassport(rec.studentName, false);
        const existingIdx = appData.grades.findIndex(
            g => g.subjectId === rec.subjectId && normalizeFullName(g.studentName) === normalizeFullName(rec.studentName)
        );

        if (existingIdx !== -1) {
            if (overwrite) {
                const mergedCustom = {
                    ...(appData.grades[existingIdx].customValues || {}),
                    ...(rec.customValues || {})
                };
                appData.grades[existingIdx] = {
                    ...appData.grades[existingIdx],
                    studentName: rec.studentName,
                    studentCode: passport.code,
                    score: rec.score,
                    note: rec.note || appData.grades[existingIdx].note,
                    customValues: mergedCustom
                };
                updated++;
            }
        } else {
            appData.grades.push({
                ...rec,
                studentCode: passport.code
            });
            added++;
        }
    });

    saveData();
    loadTeacherDashboard();
    return { added, updated };
}

function openBulkImportModal() {
    switchImportTab('paste');
    document.getElementById('bulkImportModal').classList.add('show');
}

function switchImportTab(tab) {
    const isPaste = tab === 'paste';
    document.getElementById('tabPasteBtn').classList.toggle('active', isPaste);
    document.getElementById('tabFileBtn').classList.toggle('active', !isPaste);
    document.getElementById('importPastePanel').style.display = isPaste ? 'block' : 'none';
    document.getElementById('importFilePanel').style.display = isPaste ? 'none' : 'block';
}

function processBulkPaste() {
    const text = document.getElementById('bulkPasteTextarea').value;
    const overwrite = document.getElementById('overwriteExistingCheckbox').checked;
    const { parsed, skipped } = parseRowsText(text, { allowLooseData: true });

    if (parsed.length === 0) {
        showToast('❌ لم يتم العثور على بيانات في النص الملصوق.');
        return;
    }

    const { added, updated } = applyImportedRecords(parsed, overwrite);
    document.getElementById('bulkPasteTextarea').value = '';
    closeModal('bulkImportModal');
    showToast(`🎉 تم الاستيراد: ${added} جديد، ${updated} محدّث${skipped ? ` (تخطي ${skipped})` : ''}`);
}

function decodeXmlEntities(str) {
    return str
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'");
}

async function extractTextFromPdfFile(file) {
    if (!window.pdfjsLib) {
        await new Promise((resolve, reject) => {
            const existingScript = document.querySelector('script[data-pdfjs-loader="1"]');
            if (existingScript) {
                existingScript.addEventListener('load', resolve, { once: true });
                existingScript.addEventListener('error', () => reject(new Error('تعذر تحميل مكتبة قراءة PDF.')), { once: true });
                return;
            }
            const script = document.createElement('script');
            script.src = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js';
            script.dataset.pdfjsLoader = '1';
            script.onload = resolve;
            script.onerror = () => reject(new Error('تعذر تحميل مكتبة قراءة PDF.'));
            document.head.appendChild(script);
        });
    }

    const pdfjsLib = window.pdfjsLib;
    if (!pdfjsLib || typeof pdfjsLib.getDocument !== 'function') {
        throw new Error('مكتبة قراءة PDF غير متوفرة حالياً.');
    }

    if (pdfjsLib.GlobalWorkerOptions) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
    }

    const arrayBuffer = await file.arrayBuffer();
    const pdfDoc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const allLines = [];

    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
        const page = await pdfDoc.getPage(pageNum);
        const textContent = await page.getTextContent();
        const items = textContent.items || [];

        const rowsByY = [];
        items.forEach(item => {
            const str = String(item.str || '').trim();
            if (!str) return;
            const y = item.transform && Array.isArray(item.transform) ? Math.round(item.transform[5]) : 0;
            const x = item.transform && Array.isArray(item.transform) ? Math.round(item.transform[4]) : 0;

            let row = rowsByY.find(r => Math.abs(r.y - y) <= 4);
            if (!row) {
                row = { y, cells: [] };
                rowsByY.push(row);
            }
            row.cells.push({ x, str });
        });

        rowsByY.sort((a, b) => b.y - a.y);
        rowsByY.forEach(row => {
            row.cells.sort((a, b) => a.x - b.x);
            const lineText = row.cells.map(c => c.str).join(' ').replace(/\s+/g, ' ').trim();
            if (lineText) {
                allLines.push(lineText);
            }
        });
    }

    return allLines.join('\n');
}

async function extractTextFromUploadedFile(file) {
    const fileName = file.name.toLowerCase();

    if (fileName.endsWith('.pdf') || file.type === 'application/pdf') {
        return await extractTextFromPdfFile(file);
    }

    if (fileName.endsWith('.docx')) {
        if (typeof JSZip === 'undefined') {
            throw new Error('مكتبة قراءة ملفات DOCX غير متوفرة حالياً.');
        }
        const zip = await JSZip.loadAsync(await file.arrayBuffer());
        const xmlParts = [];

        const mainDoc = zip.file('word/document.xml');
        if (mainDoc) {
            xmlParts.push(await mainDoc.async('string'));
        }

        Object.keys(zip.files).forEach(path => {
            if (/^word\/(header|footer)\d*\.xml$/i.test(path)) {
                xmlParts.push(zip.file(path).async('string'));
            }
        });

        const resolvedXml = await Promise.all(xmlParts);
        if (resolvedXml.length === 0) {
            throw new Error('تعذر قراءة محتوى مستند Word.');
        }

        return resolvedXml.map(extractLinesFromDocxXml).filter(Boolean).join('\n');
    }

    if (fileName.endsWith('.doc')) {
        const raw = await file.text();
        if (raw.includes('<html') || raw.includes('<body') || raw.includes('<table')) {
            const div = document.createElement('div');
            div.innerHTML = raw;
            const rows = Array.from(div.querySelectorAll('tr'));
            if (rows.length > 0) {
                return rows
                    .map(r => Array.from(r.querySelectorAll('td, th')).map(c => c.textContent.trim()).join('\t'))
                    .filter(Boolean)
                    .join('\n');
            }
            return div.innerText || div.textContent || '';
        }
        return raw.replace(/[^\u0600-\u06FFa-zA-Z0-9\s,،.\-\t\r\n]/g, ' ');
    }

    return await file.text();
}

async function processBulkCsvFile() {
    const fileInput = document.getElementById('bulkCsvFileInput');
    const file = fileInput.files[0];
    if (!file) {
        showToast('📄 يرجى اختيار ملف PDF أو Word أو CSV أولاً.');
        return;
    }

    const overwrite = document.getElementById('overwriteFileExistingCheckbox').checked;

    try {
        const content = await extractTextFromUploadedFile(file);
        const { parsed, skipped } = parseRowsText(content, { allowLooseData: true });

        if (parsed.length === 0) {
            showToast('❌ الملف فارغ أو لا يحتوي على نص قابل للقراءة (تأكد أن ملف PDF نصي وليس صورة ممسوحة ضوئياً).');
            return;
        }

        const { added, updated } = applyImportedRecords(parsed, overwrite);
        fileInput.value = '';
        closeModal('bulkImportModal');
        showToast(`🎉 تم استيراد الملف: ${added} جديد، ${updated} محدّث${skipped ? ` (تخطي ${skipped})` : ''}`);
    } catch (err) {
        showToast(`❌ ${err.message || 'حدث خطأ أثناء قراءة الملف'}`);
    }
}

function exportSubjectCSV() {
    const subject = appData.subjects.find(s => s.id === currentSubjectId);
    if (!subject) return;

    const subjectGrades = appData.grades.filter(g => g.subjectId === currentSubjectId);
    if (subjectGrades.length === 0) {
        showToast('📭 لا توجد درجات لتصديرها في هذه المادة.');
        return;
    }

    const customFields = subject.customFields || [];
    const headers = ['الاسم الرباعي', 'رمز الدخول', 'الدرجة النهائية', 'التقدير', ...customFields.map(f => `${f.emoji || '🧩'} ${f.name}`), 'الملاحظات'];

    const csvLines = [headers.join(',')];
    subjectGrades.forEach(g => {
        const customCols = customFields.map(f => {
            const val = (g.customValues && g.customValues[f.id]) ? g.customValues[f.id].value : '';
            return `"${String(val).replace(/"/g, '""')}"`;
        });
        const row = [
            `"${String(g.studentName).replace(/"/g, '""')}"`,
            `"${String(g.studentCode || '').replace(/"/g, '""')}"`,
            g.score,
            `"${getGradeEvaluation(g.score)}"`,
            ...customCols,
            `"${String(g.note || '').replace(/"/g, '""')}"`
        ];
        csvLines.push(row.join(','));
    });

    const bom = '\uFEFF';
    const blob = new Blob([bom + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${subject.name}_grades.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('📤 تم تصدير ملف الدرجات بصيغة CSV');
}

function exportSubjectWord() {
    const subject = appData.subjects.find(s => s.id === currentSubjectId);
    if (!subject) return;

    const subjectGrades = appData.grades.filter(g => g.subjectId === currentSubjectId);
    if (subjectGrades.length === 0) {
        showToast('📭 لا توجد درجات لتصديرها في هذه المادة.');
        return;
    }

    const customFields = subject.customFields || [];
    const headerCells = [
        'الاسم الرباعي',
        'رمز الدخول',
        'الدرجة النهائية',
        'التقدير',
        ...customFields.map(f => `${f.emoji || '🧩'} ${f.name}`),
        'الملاحظات'
    ].map(h => `<th style="border:1px solid #999;padding:8px;background:#eef2ff;">${h}</th>`).join('');

    const bodyRows = subjectGrades.map(g => {
        const customCols = customFields.map(f => {
            const val = (g.customValues && g.customValues[f.id]) ? g.customValues[f.id].value : '-';
            return `<td style="border:1px solid #ccc;padding:8px;">${val || '-'}</td>`;
        }).join('');

        return `
            <tr>
                <td style="border:1px solid #ccc;padding:8px;"><strong>${g.studentName}</strong></td>
                <td style="border:1px solid #ccc;padding:8px;">${g.studentCode || '-'}</td>
                <td style="border:1px solid #ccc;padding:8px;">${g.score}</td>
                <td style="border:1px solid #ccc;padding:8px;">${getGradeEvaluation(g.score)}</td>
                ${customCols}
                <td style="border:1px solid #ccc;padding:8px;">${g.note || '-'}</td>
            </tr>
        `;
    }).join('');

    const htmlDoc = `
        <html xmlns:o="urn:schemas-microsoft-com:office:office"
              xmlns:w="urn:schemas-microsoft-com:office:word"
              xmlns="http://www.w3.org/TR/REC-html40">
        <head><meta charset="utf-8"><title>${subject.name}</title></head>
        <body dir="rtl" style="font-family:'Tajawal',Arial,sans-serif;">
            <h2 style="text-align:center;">كشف درجات مادة: ${subject.name}</h2>
            <p style="text-align:center;">التدريسي: ${subject.teacher}</p>
            <table style="width:100%;border-collapse:collapse;text-align:right;">
                <thead><tr>${headerCells}</tr></thead>
                <tbody>${bodyRows}</tbody>
            </table>
        </body>
        </html>
    `;

    const blob = new Blob(['\ufeff', htmlDoc], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${subject.name}_grades.doc`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('📝 تم تصدير ملف الدرجات بصيغة Word');
}

function exportSubjectPDF() {
    const subject = appData.subjects.find(s => s.id === currentSubjectId);
    if (!subject) return;

    const subjectGrades = appData.grades.filter(g => g.subjectId === currentSubjectId);
    if (subjectGrades.length === 0) {
        showToast('📭 لا توجد درجات لتصديرها في هذه المادة.');
        return;
    }

    const customFields = subject.customFields || [];
    const headerCells = [
        'الاسم الرباعي',
        'رمز الدخول',
        'الدرجة النهائية',
        'التقدير',
        ...customFields.map(f => `${f.emoji || '🧩'} ${f.name}`),
        'الملاحظات'
    ].map(h => `<th style="border:1px solid #cbd5e1;padding:8px;background:#e0e7ff;color:#0f172a;">${h}</th>`).join('');

    const bodyRows = subjectGrades.map(g => {
        const customCols = customFields.map(f => {
            const val = (g.customValues && g.customValues[f.id]) ? g.customValues[f.id].value : '-';
            return `<td style="border:1px solid #cbd5e1;padding:8px;">${val || '-'}</td>`;
        }).join('');

        return `
            <tr>
                <td style="border:1px solid #cbd5e1;padding:8px;"><strong>${g.studentName}</strong></td>
                <td style="border:1px solid #cbd5e1;padding:8px;" dir="ltr">${g.studentCode || '-'}</td>
                <td style="border:1px solid #cbd5e1;padding:8px;">${g.score}</td>
                <td style="border:1px solid #cbd5e1;padding:8px;">${getGradeEvaluation(g.score)}</td>
                ${customCols}
                <td style="border:1px solid #cbd5e1;padding:8px;">${g.note || '-'}</td>
            </tr>
        `;
    }).join('');

    const printWin = window.open('', '_blank', 'width=900,height=700');
    if (!printWin) {
        showToast('⚠️ يرجى السماح بفتح النوافذ المنبثقة لتصدير PDF.');
        return;
    }

    printWin.document.write(`
        <!DOCTYPE html>
        <html lang="ar" dir="rtl">
        <head>
            <meta charset="utf-8">
            <title>${subject.name} - PDF</title>
            <style>
                body { font-family: 'Tajawal', Arial, sans-serif; padding: 24px; color: #0f172a; }
                h2, p { text-align: center; margin: 0 0 8px; }
                table { width: 100%; border-collapse: collapse; margin-top: 18px; text-align: right; font-size: 14px; }
                @media print { body { padding: 0; } }
            </style>
        </head>
        <body>
            <h2>كشف درجات مادة: ${subject.name}</h2>
            <p>التدريسي: ${subject.teacher}</p>
            <table>
                <thead><tr>${headerCells}</tr></thead>
                <tbody>${bodyRows}</tbody>
            </table>
            <script>
                window.onload = function() {
                    setTimeout(function() { window.print(); }, 250);
                };
            <\/script>
        </body>
        </html>
    `);
    printWin.document.close();
    showToast('📄 تم تجهيز ملف PDF للطباعة أو الحفظ');
}

// ================= النوافذ المنبثقة والحذف =================
function openGradeModal() {
    document.getElementById('gradeModalTitle').textContent = '➕ إضافة طالب ودرجته';
    document.getElementById('editGradeIndex').value = '-1';
    document.getElementById('gradeForm').reset();
    document.getElementById('modalStudentCode').value = '';
    setPickerColor('modalStudentNote', 'default');
    buildDynamicFieldsInputs({});
    document.getElementById('gradeModal').classList.add('show');
}

function openEditGradeModal(index) {
    const g = appData.grades[index];
    const passport = ensureStudentPassport(g.studentName, false);
    const fixedCode = g.studentCode || passport.code;
    document.getElementById('gradeModalTitle').textContent = '✏️ تعديل درجة الطالب ورمزه';
    document.getElementById('editGradeIndex').value = index;
    document.getElementById('modalStudentName').value = g.studentName;
    document.getElementById('modalStudentCode').value = fixedCode;
    document.getElementById('modalStudentScore').value = g.score;
    document.getElementById('modalStudentNote').value = g.note || '';
    
    setPickerColor('modalStudentNote', g.noteColor || 'default');
    buildDynamicFieldsInputs(g.customValues || {});
    document.getElementById('gradeModal').classList.add('show');
}

function openNewSubjectModal() {
    document.getElementById('newSubjectModal').classList.add('show');
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.remove('show');
}

function deleteGrade(index) {
    if (confirm('هل أنت متأكد من حذف درجة هذا الطالب نهائياً؟')) {
        appData.grades.splice(index, 1);
        selectedGradeIndices.clear();
        saveData();
        const query = (document.getElementById('teacherSearchInput')?.value || '').trim().toLowerCase();
        loadTeacherDashboard(query);
        showToast('🗑️ تم حذف الدرجة بنجاح');
    }
}

// ================= إظهار بوابة التدريسي بعد Ctrl + Alt + 0 وإدخال الرمز urukcsd =================
const TEACHER_PORTAL_UNLOCK_CODE = 'urukcsd';
const TEACHER_PORTAL_SESSION_KEY = 'teacherPortalUnlockedSession';

function restoreTeacherPortalVisibility() {
    const card = document.getElementById('teacherPortalCard');
    if (card && sessionStorage.getItem(TEACHER_PORTAL_SESSION_KEY) === '1') {
        card.classList.remove('hidden-portal');
    }
}

document.addEventListener('keydown', (e) => {
    const isCtrlOrCmd = e.ctrlKey || e.metaKey;
    const isAlt = e.altKey;
    const isZeroKey = e.code === 'Digit0' || e.code === 'Numpad0' || e.key === '0' || e.key === '٠';

    if (isCtrlOrCmd && isAlt && isZeroKey) {
        e.preventDefault();
        openTeacherUnlockModal();
    }
});

function openTeacherUnlockModal() {
    const card = document.getElementById('teacherPortalCard');
    if (card && !card.classList.contains('hidden-portal')) {
        card.classList.add('hidden-portal');
        sessionStorage.removeItem(TEACHER_PORTAL_SESSION_KEY);
        showToast('🔒 تم إخفاء بوابة التدريسي');
        return;
    }

    const input = document.getElementById('teacherUnlockInput');
    if (input) input.value = '';
    document.getElementById('teacherUnlockModal').classList.add('show');
    setTimeout(() => input && input.focus(), 100);
}

document.getElementById('teacherUnlockForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('teacherUnlockInput');
    const enteredCode = input.value.trim();

    if (enteredCode !== TEACHER_PORTAL_UNLOCK_CODE) {
        showToast('❌ الرمز غير صحيح! حاول مرة أخرى.');
        input.select();
        return;
    }

    closeModal('teacherUnlockModal');
    input.value = '';
    sessionStorage.setItem(TEACHER_PORTAL_SESSION_KEY, '1');

    const card = document.getElementById('teacherPortalCard');
    if (card) {
        card.classList.remove('hidden-portal');
        card.classList.add('scale-in');
        if (document.getElementById('homeView').classList.contains('active')) {
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }

    showToast('🔓 تم التحقق وإظهار بوابة التدريسي');
});

// ================= دوال مساعدة =================
function getGradeEvaluation(score) {
    if (score >= 90) return '🏆 امتياز';
    if (score >= 80) return '🌟 جيد جداً';
    if (score >= 70) return '👍 جيد';
    if (score >= 60) return '📌 متوسط';
    if (score >= 50) return '⚠️ مقبول';
    return '❌ راسب';
}

function showToast(message) {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.classList.add('show');
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3200);
}