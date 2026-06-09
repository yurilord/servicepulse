const API_BASE = '/api/quadro';

const DEFAULT_TEXT_COLOR = '#f6f1d3';
const DEFAULT_FONT_SIZE = 24;

const els = {
    notesList: document.getElementById('notesList'),
    notesCounter: document.getElementById('notesCounter'),
    search: document.getElementById('searchNotes'),
    btnNew: document.getElementById('btnNewNote'),
    btnDelete: document.getElementById('btnDeleteNote'),
    btnFullscreen: document.getElementById('btnFullscreen'),
    editor: document.querySelector('.quadro-blackboard-editor'),
    month: document.getElementById('noteMonth'),
    title: document.getElementById('noteTitle'),
    fontSize: document.getElementById('noteFontSize'),
    color: document.getElementById('noteColor'),
    content: document.getElementById('noteContent'),
    saveStatus: document.getElementById('saveStatus'),
};

const state = {
    notes: [],
    activeId: null,
    dirty: false,
    saving: false,
    filter: '',
    saveTimer: null,
};

function currentMonthValue() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    return `${now.getFullYear()}-${month}`;
}

function formatDate(value) {
    if (!value) return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '-';
    return date.toLocaleString('pt-BR');
}

function formatMonth(value) {
    if (!/^\d{4}-\d{2}$/.test(String(value || ''))) return 'Sem mes';
    const [year, month] = value.split('-');
    const date = new Date(Number(year), Number(month) - 1, 1);
    return date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
}

function escapeHtml(text) {
    return String(text ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function clampFontSize(value) {
    const parsed = Number.parseInt(String(value ?? ''), 10);
    if (!Number.isFinite(parsed)) return DEFAULT_FONT_SIZE;
    return Math.min(56, Math.max(14, parsed));
}

function normalizeColor(value) {
    const raw = String(value ?? '').trim();
    return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : DEFAULT_TEXT_COLOR;
}

function normalizeMonth(value) {
    const raw = String(value ?? '').trim();
    return /^\d{4}-\d{2}$/.test(raw) ? raw : currentMonthValue();
}

function legacyTitle(note) {
    const parts = [
        note?.cliente_nome,
        note?.numero_proposta ? `#${note.numero_proposta}` : '',
        note?.tema,
    ]
        .map((item) => String(item ?? '').trim())
        .filter(Boolean);
    return parts.join(' - ');
}

function normalizeNote(note) {
    const normalized = { ...(note || {}) };
    const legacyContent = normalized.observacoes ?? normalized.content ?? '';

    normalized.id = String(normalized.id ?? '');
    normalized.month = normalizeMonth(normalized.month ?? normalized.mes);
    normalized.title = String(normalized.title || legacyTitle(normalized) || 'Anotacao do mes').trim();
    normalized.content = String(normalized.content ?? legacyContent ?? '');
    normalized.observacoes = String(normalized.observacoes ?? normalized.content ?? '');
    normalized.font_size = clampFontSize(normalized.font_size ?? normalized.fontSize);
    normalized.text_color = normalizeColor(normalized.text_color ?? normalized.textColor);

    return normalized;
}

function setEditorEnabled(enabled) {
    els.month.disabled = !enabled;
    els.title.disabled = !enabled;
    els.fontSize.disabled = !enabled;
    els.color.disabled = !enabled;
    els.content.disabled = !enabled;
    els.btnDelete.disabled = !enabled;
}

function setSaveStatus(text) {
    els.saveStatus.textContent = text;
}

function isFullscreenActive() {
    return document.fullscreenElement === els.editor || document.body.classList.contains('quadro-editor-expanded');
}

function updateFullscreenButton() {
    if (!els.btnFullscreen) return;
    els.btnFullscreen.textContent = isFullscreenActive() ? 'Sair da tela cheia' : 'Tela cheia';
}

function getActiveNote() {
    return state.notes.find((note) => note.id === state.activeId) || null;
}

function applyTextStyle() {
    const size = clampFontSize(els.fontSize.value);
    const color = normalizeColor(els.color.value);
    els.content.style.fontSize = `${size}px`;
    els.content.style.color = color;
    els.content.style.setProperty('--blackboard-caret-color', color);
}

function renderList() {
    const filter = state.filter.trim().toLowerCase();
    const filtered = filter
        ? state.notes.filter((note) => {
              const hay = [
                  note.title || '',
                  formatMonth(note.month),
                  note.month || '',
                  note.content || '',
                  note.observacoes || '',
              ]
                  .join('\n')
                  .toLowerCase();
              return hay.includes(filter);
          })
        : state.notes;

    if (els.notesCounter) {
        els.notesCounter.textContent = filtered.length;
    }

    if (!filtered.length) {
        els.notesList.innerHTML = `
            <div class="note-item empty">
                <div class="note-item-title">Nenhuma anotacao</div>
                <div class="note-item-meta"><span>Crie uma anotacao do mes</span></div>
            </div>
        `;
        return;
    }

    els.notesList.innerHTML = filtered
        .map((note) => {
            const active = note.id === state.activeId ? 'active' : '';
            const preview = (note.content || note.observacoes || '').trim() || 'Sem texto ainda';
            return `
                <div class="note-item ${active}" data-id="${escapeHtml(note.id)}">
                    <div class="note-item-title">${escapeHtml(note.title)}</div>
                    <div class="note-item-meta">
                        <span>${escapeHtml(formatMonth(note.month))}</span>
                        <span>${formatDate(note.updated_at || note.created_at)}</span>
                    </div>
                    <div class="note-item-preview">${escapeHtml(preview)}</div>
                </div>
            `;
        })
        .join('');
}

async function requestJSON(url, options = {}) {
    const response = await fetch(url, {
        headers: { 'Content-Type': 'application/json' },
        ...options,
    });

    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.success) {
        const message = data?.message || `HTTP ${response.status}`;
        throw new Error(message);
    }
    return data;
}

async function loadNotes() {
    const result = await requestJSON(API_BASE);
    state.notes = (result.data || [])
        .map((note) => normalizeNote(note))
        .slice()
        .sort((a, b) => (b.updated_at || b.created_at || '').localeCompare(a.updated_at || a.created_at || ''));
    renderList();
}

function clearEditor() {
    els.month.value = currentMonthValue();
    els.title.value = '';
    els.fontSize.value = DEFAULT_FONT_SIZE;
    els.color.value = DEFAULT_TEXT_COLOR;
    els.content.value = '';
    applyTextStyle();
}

function setActive(id) {
    const note = state.notes.find((item) => item.id === id) || null;
    state.activeId = note?.id || null;

    if (!note) {
        setEditorEnabled(false);
        clearEditor();
        state.dirty = false;
        setSaveStatus('Nenhuma anotacao selecionada');
        renderList();
        return;
    }

    setEditorEnabled(true);
    els.month.value = normalizeMonth(note.month);
    els.title.value = note.title || '';
    els.fontSize.value = clampFontSize(note.font_size);
    els.color.value = normalizeColor(note.text_color);
    els.content.value = note.content || note.observacoes || '';
    applyTextStyle();
    state.dirty = false;
    setSaveStatus(`Atualizado em ${formatDate(note.updated_at || note.created_at)}`);
    renderList();
}

function scheduleSave() {
    if (!state.activeId) return;
    state.dirty = true;
    setSaveStatus('Salvando...');
    applyTextStyle();

    if (state.saveTimer) {
        clearTimeout(state.saveTimer);
    }

    state.saveTimer = setTimeout(() => {
        saveActive().catch((error) => {
            console.error(error);
            state.saving = false;
            setSaveStatus('Falha ao salvar');
        });
    }, 500);
}

async function saveActive() {
    const note = getActiveNote();
    if (!note || !state.dirty || state.saving) return;

    state.saving = true;
    const payload = {
        id: note.id,
        month: normalizeMonth(els.month.value),
        title: els.title.value.trim() || 'Anotacao do mes',
        content: els.content.value,
        observacoes: els.content.value,
        font_size: clampFontSize(els.fontSize.value),
        text_color: normalizeColor(els.color.value),
    };

    const result = await requestJSON(API_BASE, {
        method: 'POST',
        body: JSON.stringify(payload),
    });

    const saved = normalizeNote(result.data);
    state.notes = state.notes.map((item) => (item.id === saved.id ? saved : item));
    state.dirty = false;
    state.saving = false;
    setSaveStatus(`Salvo em ${formatDate(saved.updated_at || saved.created_at)}`);
    renderList();
}

async function createNote() {
    const result = await requestJSON(API_BASE, {
        method: 'POST',
        body: JSON.stringify({
            month: currentMonthValue(),
            title: 'Anotacao do mes',
            content: '',
            observacoes: '',
            font_size: DEFAULT_FONT_SIZE,
            text_color: DEFAULT_TEXT_COLOR,
        }),
    });

    const note = normalizeNote(result.data);
    state.notes.unshift(note);
    setActive(note.id);
    els.title.focus();
    els.title.select();
}

async function deleteActive() {
    const note = getActiveNote();
    if (!note) return;

    const ok = window.confirm('Excluir esta anotacao?');
    if (!ok) return;

    await requestJSON(`${API_BASE}/${note.id}`, { method: 'DELETE' });
    state.notes = state.notes.filter((item) => item.id !== note.id);
    setActive(state.notes[0]?.id || null);
}

function setupListeners() {
    els.notesList.addEventListener('click', (event) => {
        const target = event.target.closest('.note-item');
        if (!target || !target.dataset.id) return;
        setActive(target.dataset.id);
    });

    els.search.addEventListener('input', (event) => {
        state.filter = event.target.value || '';
        renderList();
    });

    els.btnNew.addEventListener('click', () => {
        createNote().catch((error) => {
            console.error(error);
            alert('Nao foi possivel criar a anotacao.');
        });
    });

    els.btnDelete.addEventListener('click', () => {
        deleteActive().catch((error) => {
            console.error(error);
            alert('Nao foi possivel excluir a anotacao.');
        });
    });

    els.btnFullscreen.addEventListener('click', async () => {
        try {
            if (document.fullscreenElement) {
                await document.exitFullscreen();
            } else if (els.editor?.requestFullscreen) {
                await els.editor.requestFullscreen();
            } else {
                document.body.classList.toggle('quadro-editor-expanded');
            }
        } catch (error) {
            console.error(error);
            document.body.classList.toggle('quadro-editor-expanded');
        } finally {
            updateFullscreenButton();
            els.content.focus();
        }
    });

    document.addEventListener('fullscreenchange', updateFullscreenButton);

    ['input', 'change'].forEach((eventName) => {
        els.month.addEventListener(eventName, scheduleSave);
        els.title.addEventListener(eventName, scheduleSave);
        els.fontSize.addEventListener(eventName, scheduleSave);
        els.color.addEventListener(eventName, scheduleSave);
        els.content.addEventListener(eventName, scheduleSave);
    });

    window.addEventListener('beforeunload', (event) => {
        if (!state.dirty) return;
        event.preventDefault();
        event.returnValue = '';
    });
}

async function init() {
    setEditorEnabled(false);
    clearEditor();
    setupListeners();
    await loadNotes();
    setActive(state.notes[0]?.id || null);
}

init().catch((error) => {
    console.error(error);
    setSaveStatus('Falha ao carregar o quadro.');
});
