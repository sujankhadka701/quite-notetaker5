const textarea = document.getElementById('editor-textarea');
const titleInput = document.getElementById('note-title-input');
const categoryInput = document.getElementById('note-category-input');
const saveStatus = document.getElementById('save-status');
const wordCountEl = document.getElementById('word-count');
const searchBar = document.getElementById('search-bar');
const noteListContainer = document.getElementById('note-list');

const newNoteBtn = document.getElementById('new-note-btn');
const saveBtn = document.getElementById('save-btn');
const saveAsBtn = document.getElementById('save-as-btn');
const openFileBtn = document.getElementById('open-file-btn');
const pinBtn = document.getElementById('pin-btn');
const fontIncBtn = document.getElementById('font-inc-btn');
const fontDecBtn = document.getElementById('font-dec-btn');
const darkModeToggle = document.getElementById('dark-mode-toggle');

// New UI Elements
const previewToggleBtn = document.getElementById('preview-toggle-btn');
const previewContainer = document.getElementById('preview-container');
const speakBtn = document.getElementById('speak-btn');
const focusModeBtn = document.getElementById('focus-mode-btn');
const exitFocusBtn = document.getElementById('exit-focus-btn');
const exportPdfBtn = document.getElementById('export-pdf-btn');
const exportHtmlBtn = document.getElementById('export-html-btn');

const tabActiveBtn = document.getElementById('tab-active');
const tabTrashBtn = document.getElementById('tab-trash');
const trashCountEl = document.getElementById('trash-count');
const trashBanner = document.getElementById('trash-banner');
const restoreNoteBtn = document.getElementById('restore-note-btn');
const purgeNoteBtn = document.getElementById('purge-note-btn');

// Encryption elements
const lockBtn = document.getElementById('lock-btn');
const passwordModal = document.getElementById('password-modal');
const modalPasswordInput = document.getElementById('modal-password-input');
const modalCancelBtn = document.getElementById('modal-cancel-btn');
const modalSubmitBtn = document.getElementById('modal-submit-btn');

const lockScreen = document.getElementById('lock-screen');
const decryptPasswordInput = document.getElementById('decrypt-password-input');
const decryptSubmitBtn = document.getElementById('decrypt-submit-btn');
const decryptError = document.getElementById('decrypt-error');

let notes = [];
let activeNoteId = null;
let appSettings = { fontSize: 16, darkMode: false };
let debounceTimer = null;

let lastSavedText = '';
let lastSavedTitle = '';
let lastSavedCategory = '';

let currentTab = 'active'; // 'active' or 'trash'
let isPreviewMode = false;
let isFocusMode = false;
let isSpeaking = false;
let currentUtterance = null;

// Encryption cache
let decryptedContents = {}; // noteId -> rawText
let sessionPasswords = {};  // noteId -> password

document.addEventListener('DOMContentLoaded', async () => {
  notes = await window.electronAPI.getNotes();
  appSettings = await window.electronAPI.getSettings();

  applySettingsUI();
  updateTrashCount();
  
  // Select first note based on active notes
  const activeNotes = notes.filter(n => !n.deleted);
  if (activeNotes.length > 0) {
    sortNotes();
    loadNote(activeNotes[0].id);
  } else {
    initBlankNote();
  }

  function updateWordCount() {
    const text = textarea.value.trim();
    const chars = text.length;
    const words = text === '' ? 0 : text.split(/\s+/).length;
    wordCountEl.textContent = `Words: ${words} | Characters: ${chars}`;
  }

  function hasUnsavedChanges() {
    const note = notes.find(n => n.id === activeNoteId);
    const anchorText = note && note.encrypted ? decryptedContents[activeNoteId] : lastSavedText;
    return textarea.value !== anchorText || 
           titleInput.value !== lastSavedTitle ||
           categoryInput.value !== lastSavedCategory;
  }

  function updateSaveAnchors() {
    const note = notes.find(n => n.id === activeNoteId);
    lastSavedText = note && note.encrypted ? decryptedContents[activeNoteId] : textarea.value;
    lastSavedTitle = titleInput.value;
    lastSavedCategory = categoryInput.value;
  }

  function updateTrashCount() {
    const trashCount = notes.filter(n => !!n.deleted).length;
    trashCountEl.textContent = trashCount;
  }

  function renderNoteList(filter = '') {
    noteListContainer.innerHTML = '';
    const query = filter.toLowerCase().trim();

    notes.forEach(note => {
      // Filter by tab
      const isDeleted = !!note.deleted;
      if (currentTab === 'active' && isDeleted) return;
      if (currentTab === 'trash' && !isDeleted) return;

      const matchTitle = (note.title || '').toLowerCase().includes(query);
      const matchContent = (note.content || '').toLowerCase().includes(query);
      
      if (filter && !matchTitle && !matchContent) return;

      const li = document.createElement('li');
      li.className = `note-item ${note.id === activeNoteId ? 'active' : ''}`;
      
      const catTag = note.category ? `<span class="category-badge">${note.category}</span>` : '';
      const pinIndicator = note.pinned ? `<span class="pin-badge">📌</span>` : '';
      const lockIndicator = note.encrypted ? `🔒 ` : '';

      li.innerHTML = `
        <div class="note-title-text">${lockIndicator}${note.title || 'Untitled Note'}</div>
        <div class="note-meta">${pinIndicator}${catTag} Mod: ${new Date(note.updatedAt).toLocaleTimeString()}</div>
        <button class="delete-btn" data-id="${note.id}">${currentTab === 'trash' ? 'Purge' : 'Delete'}</button>
      `;

      li.addEventListener('click', (e) => {
        if (e.target.classList.contains('delete-btn')) return;
        switchNoteHandle(note.id);
      });

      const deleteBtn = li.querySelector('.delete-btn');
      deleteBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await deleteNoteRecord(note.id);
      });

      noteListContainer.appendChild(li);
    });
    updateTrashCount();
  }

  function sortNotes() {
    notes.sort((a, b) => {
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;
      return new Date(b.updatedAt) - new Date(a.updatedAt);
    });
  }

  function loadNote(id) {
    const note = notes.find(n => n.id === id);
    if (!note) return;

    activeNoteId = id;
    
    // Check if encrypted
    if (note.encrypted) {
      if (decryptedContents[id] !== undefined) {
        // Unlocked and in session
        lockScreen.style.display = 'none';
        trashBanner.style.display = note.deleted ? 'flex' : 'none';
        
        titleInput.value = note.title || '';
        categoryInput.value = note.category || '';
        textarea.value = decryptedContents[id];
        
        titleInput.disabled = note.deleted;
        categoryInput.disabled = note.deleted;
        textarea.disabled = note.deleted;

        lockBtn.style.display = 'inline-block';
        lockBtn.textContent = '🔓 Remove Encryption';
      } else {
        // Locked
        lockScreen.style.display = 'flex';
        trashBanner.style.display = 'none';
        
        titleInput.value = note.title || '';
        categoryInput.value = note.category || '';
        textarea.value = '';
        
        titleInput.disabled = true;
        categoryInput.disabled = true;
        textarea.disabled = true;

        lockBtn.style.display = 'none';
      }
    } else {
      // Plain text note
      lockScreen.style.display = 'none';
      trashBanner.style.display = note.deleted ? 'flex' : 'none';
      
      titleInput.value = note.title || '';
      categoryInput.value = note.category || '';
      textarea.value = note.content || '';
      
      titleInput.disabled = note.deleted;
      categoryInput.disabled = note.deleted;
      textarea.disabled = note.deleted;

      lockBtn.style.display = 'inline-block';
      lockBtn.textContent = '🔒 Lock Note';
    }

    updateSaveAnchors();
    updateWordCount();
    saveStatus.textContent = "No changes - already saved";

    if (isPreviewMode) {
      renderPreview();
    }

    renderNoteList(searchBar.value);
  }

  function initBlankNote() {
    activeNoteId = 'note_' + Date.now();
    titleInput.value = '';
    categoryInput.value = '';
    textarea.value = '';
    
    trashBanner.style.display = 'none';
    lockScreen.style.display = 'none';
    
    titleInput.disabled = false;
    categoryInput.disabled = false;
    textarea.disabled = false;
    
    lockBtn.style.display = 'inline-block';
    lockBtn.textContent = '🔒 Lock Note';

    updateSaveAnchors();
    updateWordCount();
    saveStatus.textContent = "New blank note created";
    renderNoteList(searchBar.value);
  }

  async function switchNoteHandle(targetId) {
    if (hasUnsavedChanges()) {
      const discardAllowed = await window.electronAPI.confirmNewNote();
      if (!discardAllowed) return;
    }
    loadNote(targetId);
  }

  async function saveCurrentNoteState() {
    if (activeNoteId === null) return;
    const note = notes.find(n => n.id === activeNoteId);
    if (note && note.deleted) return;

    const currentText = textarea.value;
    const currentTitle = titleInput.value.trim() || 'Untitled Note';
    const currentCategory = categoryInput.value.trim();

    const isEncrypted = note && note.encrypted;
    const anchorText = isEncrypted ? decryptedContents[activeNoteId] : lastSavedText;

    if (currentText === anchorText && 
        currentTitle === lastSavedTitle &&
        currentCategory === lastSavedCategory) {
      saveStatus.textContent = "No changes - already saved";
      return;
    }

    const index = notes.findIndex(n => n.id === activeNoteId);
    const timeStamp = new Date().toISOString();
    
    let notePayload = {
      id: activeNoteId,
      title: currentTitle,
      category: currentCategory,
      pinned: index !== -1 ? notes[index].pinned : false,
      deleted: index !== -1 ? !!notes[index].deleted : false,
      updatedAt: timeStamp
    };

    if (isEncrypted) {
      const password = sessionPasswords[activeNoteId];
      if (password) {
        const encryptedObj = await window.electronAPI.encryptNote({ text: currentText, password });
        if (encryptedObj) {
          notePayload.encrypted = true;
          notePayload.encryptedObj = encryptedObj;
          notePayload.content = '';
          decryptedContents[activeNoteId] = currentText;
        } else {
          console.error("Failed to re-encrypt note during save.");
          return;
        }
      } else {
        console.error("Password not found in session. Cannot save encrypted note.");
        return;
      }
    } else {
      notePayload.encrypted = false;
      notePayload.content = currentText;
    }

    if (index !== -1) {
      notes[index] = notePayload;
    } else {
      notes.push(notePayload);
    }

    sortNotes();
    await window.electronAPI.saveNotes(notes);
    
    lastSavedText = currentText;
    lastSavedTitle = currentTitle;
    lastSavedCategory = currentCategory;
    
    const displayTime = new Date().toLocaleTimeString();
    saveStatus.textContent = `Auto-saved at ${displayTime}`;
    renderNoteList(searchBar.value);
  }

  async function deleteNoteRecord(id) {
    const index = notes.findIndex(n => n.id === id);
    if (index === -1) return;

    if (currentTab === 'active') {
      notes[index].deleted = true;
      notes[index].pinned = false; // unpin on delete
      notes[index].updatedAt = new Date().toISOString();
      await window.electronAPI.saveNotes(notes);
      
      if (activeNoteId === id) {
        const remainingActive = notes.filter(n => !n.deleted);
        if (remainingActive.length > 0) {
          loadNote(remainingActive[0].id);
        } else {
          initBlankNote();
        }
      } else {
        renderNoteList(searchBar.value);
      }
    } else {
      // Permanent purge
      notes = notes.filter(n => n.id !== id);
      delete decryptedContents[id];
      delete sessionPasswords[id];
      await window.electronAPI.saveNotes(notes);
      
      if (activeNoteId === id) {
        const remainingTrash = notes.filter(n => !!n.deleted);
        if (remainingTrash.length > 0) {
          loadNote(remainingTrash[0].id);
        } else {
          activeNoteId = null;
          titleInput.value = '';
          categoryInput.value = '';
          textarea.value = '';
          updateSaveAnchors();
          updateWordCount();
          saveStatus.textContent = 'Trash is empty';
          renderNoteList(searchBar.value);
        }
      } else {
        renderNoteList(searchBar.value);
      }
    }
  }

  function triggerChangeDebounce() {
    saveStatus.textContent = "Typing...";
    updateWordCount();
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(saveCurrentNoteState, 5000);
  }

  // Markdown parsing logic
  function parseMarkdown(md) {
    if (!md) return '';
    let html = md
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
    html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
    html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');

    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/__(.*?)__/g, '<strong>$1</strong>');

    html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
    html = html.replace(/_(.*?)_/g, '<em>$1</em>');

    html = html.replace(/```(?:[a-z]*)\n([\s\S]*?)\n```/g, '<pre><code>$1</code></pre>');
    html = html.replace(/`(.*?)`/g, '<code>$1</code>');

    // Wiki Links (e.g. [[My Note]] or [[My Note|Custom Label]])
    html = html.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (match, title, label) => {
      const displayLabel = label ? label.trim() : title.trim();
      return `<a href="#" class="wiki-link" data-title="${title.trim()}">${displayLabel}</a>`;
    });

    const lines = html.split('\n');
    const processed = lines.map((line, index) => {
      const checkedMatch = line.match(/^-\s*\[x\]\s*(.*)/i);
      const uncheckedMatch = line.match(/^-\s*\[\s*\]\s*(.*)/i);
      if (checkedMatch) {
        return `<div class="checklist-item"><input type="checkbox" checked data-line="${index}"> <span>${checkedMatch[1]}</span></div>`;
      } else if (uncheckedMatch) {
        return `<div class="checklist-item"><input type="checkbox" data-line="${index}"> <span>${uncheckedMatch[1]}</span></div>`;
      }
      
      let parsed = line.replace(/!\[(.*?)\]\((.*?)\)/g, '<img src="$2" alt="$1">');
      parsed = parsed.replace(/\[(.*?)\]\((.*?)\)/g, '<a href="$2" target="_blank">$1</a>');

      if (parsed.startsWith('- ')) {
        return `<li>${parsed.substring(2)}</li>`;
      }
      return parsed ? `<p>${parsed}</p>` : '<br>';
    });

    return processed.join('\n');
  }

  function renderPreview() {
    previewContainer.innerHTML = parseMarkdown(textarea.value);
    
    // Checkboxes change triggers
    const checkboxes = previewContainer.querySelectorAll('input[type="checkbox"]');
    checkboxes.forEach(cb => {
      const activeNote = notes.find(n => n.id === activeNoteId);
      if (activeNote && activeNote.deleted) {
        cb.disabled = true;
        return;
      }
      
      cb.addEventListener('change', (e) => {
        const lineIndex = parseInt(e.target.getAttribute('data-line'), 10);
        const lines = textarea.value.split('\n');
        if (lines[lineIndex]) {
          if (e.target.checked) {
            lines[lineIndex] = lines[lineIndex].replace(/^-\s*\[\s*\]/i, '- [x]');
          } else {
            lines[lineIndex] = lines[lineIndex].replace(/^-\s*\[x\]/i, '- [ ]');
          }
          textarea.value = lines.join('\n');
          triggerChangeDebounce();
          renderPreview();
        }
      });
    });

    // Wiki-links click triggers
    const wikiLinks = previewContainer.querySelectorAll('.wiki-link');
    wikiLinks.forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const targetTitle = e.target.getAttribute('data-title');
        handleWikiLinkClick(targetTitle);
      });
    });
  }

  async function handleWikiLinkClick(title) {
    const targetNote = notes.find(n => (n.title || '').toLowerCase() === title.toLowerCase() && !n.deleted);
    if (targetNote) {
      switchNoteHandle(targetNote.id);
    } else {
      if (confirm(`Note "${title}" does not exist. Would you like to create it?`)) {
        if (hasUnsavedChanges()) {
          const discard = await window.electronAPI.confirmNewNote();
          if (!discard) return;
        }

        if (currentTab !== 'active') {
          currentTab = 'active';
          tabActiveBtn.classList.add('active');
          tabTrashBtn.classList.remove('active');
        }

        initBlankNote();
        titleInput.value = title;
        categoryInput.value = 'Wiki';
        textarea.value = `# ${title}\n\nStart typing here...`;
        triggerChangeDebounce();
        await saveCurrentNoteState();
      }
    }
  }

  function togglePreviewMode() {
    isPreviewMode = !isPreviewMode;
    if (isPreviewMode) {
      textarea.style.display = 'none';
      previewContainer.style.display = 'block';
      previewToggleBtn.textContent = '✍️ Edit';
      previewToggleBtn.style.backgroundColor = 'var(--active-item)';
      renderPreview();
    } else {
      textarea.style.display = 'block';
      previewContainer.style.display = 'none';
      previewToggleBtn.textContent = '👁️ Preview';
      previewToggleBtn.style.backgroundColor = '';
    }
  }

  // Handle image files pasted/dropped
  async function handleImageFile(file) {
    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64Data = event.target.result.split(',')[1];
      const savedPath = await window.electronAPI.saveImage({ base64Data, fileName: file.name });
      if (savedPath) {
        const insertText = `\n![${file.name || 'Image'}](${savedPath})\n`;
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        textarea.value = textarea.value.substring(0, start) + insertText + textarea.value.substring(end);
        triggerChangeDebounce();
        if (isPreviewMode) renderPreview();
      }
    };
    reader.readAsDataURL(file);
  }

  document.addEventListener('paste', async (e) => {
    const activeNote = notes.find(n => n.id === activeNoteId);
    if (activeNote && activeNote.deleted) return;
    if (activeNote && activeNote.encrypted && decryptedContents[activeNoteId] === undefined) return;

    const items = e.clipboardData.items;
    for (let item of items) {
      if (item.type.indexOf('image') === 0) {
        e.preventDefault();
        const file = item.getAsFile();
        await handleImageFile(file);
      }
    }
  });

  const handleDragOver = (e) => e.preventDefault();
  const handleDrop = async (e) => {
    e.preventDefault();
    const activeNote = notes.find(n => n.id === activeNoteId);
    if (activeNote && activeNote.deleted) return;
    if (activeNote && activeNote.encrypted && decryptedContents[activeNoteId] === undefined) return;

    const files = e.dataTransfer.files;
    if (files.length > 0 && files[0].type.indexOf('image') === 0) {
      await handleImageFile(files[0]);
    }
  };

  textarea.addEventListener('dragover', handleDragOver);
  textarea.addEventListener('drop', handleDrop);
  previewContainer.addEventListener('dragover', handleDragOver);
  previewContainer.addEventListener('drop', handleDrop);

  // Focus Mode
  function toggleFocusMode() {
    isFocusMode = !isFocusMode;
    if (isFocusMode) {
      document.body.classList.add('focus-mode-active');
    } else {
      document.body.classList.remove('focus-mode-active');
    }
  }

  focusModeBtn.addEventListener('click', toggleFocusMode);
  exitFocusBtn.addEventListener('click', toggleFocusMode);

  // Exporters
  function buildFullStyledHtml() {
    const title = titleInput.value.trim() || 'Untitled Note';
    const cat = categoryInput.value.trim() || 'Uncategorized';
    const contentHtml = parseMarkdown(textarea.value);
    
    const isDark = appSettings.darkMode;
    const bodyBg = isDark ? '#121214' : '#ffffff';
    const textColor = isDark ? '#e2e8f0' : '#2d3748';
    const border = isDark ? '#2d3748' : '#e2e8f0';
    const activeItem = isDark ? '#2d3748' : '#edf2f7';

    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${title}</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      line-height: 1.6;
      background-color: ${bodyBg};
      color: ${textColor};
      max-width: 800px;
      margin: 40px auto;
      padding: 0 20px;
    }
    h1 { font-size: 2em; margin-bottom: 0.2em; color: ${textColor}; }
    h2 { font-size: 1.5em; margin-bottom: 0.5em; border-bottom: 1px solid ${border}; padding-bottom: 0.3em; }
    h3 { font-size: 1.2em; }
    .meta { font-size: 0.9em; opacity: 0.8; margin-bottom: 20px; border-bottom: 1px solid ${border}; padding-bottom: 10px; }
    code { font-family: monospace; background: ${activeItem}; padding: 2px 4px; border-radius: 4px; }
    pre { background: ${activeItem}; padding: 15px; border-radius: 6px; overflow-x: auto; }
    img { max-width: 100%; border-radius: 6px; }
    .checklist-item { display: flex; align-items: center; gap: 8px; margin: 6px 0; }
    .category-badge { display: inline-block; padding: 2px 6px; font-size: 11px; border-radius: 3px; background: ${activeItem}; margin-right: 8px; }
  </style>
</head>
<body>
  <h1>${title}</h1>
  <div class="meta">
    <span class="category-badge">${cat}</span>
    <span>Exported: ${new Date().toLocaleString()}</span>
  </div>
  <div>${contentHtml}</div>
</body>
</html>
    `;
  }

  exportPdfBtn.addEventListener('click', async () => {
    const html = buildFullStyledHtml();
    const title = titleInput.value.trim() || 'Untitled';
    const savedPath = await window.electronAPI.exportPDF({ title, content: html });
    if (savedPath) {
      saveStatus.textContent = `Exported PDF to: ${savedPath}`;
    }
  });

  exportHtmlBtn.addEventListener('click', async () => {
    const html = buildFullStyledHtml();
    const title = titleInput.value.trim() || 'Untitled';
    const savedPath = await window.electronAPI.exportHTML({ title, content: html });
    if (savedPath) {
      saveStatus.textContent = `Exported HTML to: ${savedPath}`;
    }
  });

  // Text to Speech
  speakBtn.addEventListener('click', () => {
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      isSpeaking = false;
      speakBtn.textContent = '🔊 Speak';
    } else {
      const title = titleInput.value.trim();
      const content = textarea.value.trim();
      const textToSpeak = `${title ? title + '.' : ''} ${content}`;
      if (!textToSpeak.trim()) return;

      currentUtterance = new SpeechSynthesisUtterance(textToSpeak);
      currentUtterance.onend = () => {
        isSpeaking = false;
        speakBtn.textContent = '🔊 Speak';
      };
      currentUtterance.onerror = () => {
        isSpeaking = false;
        speakBtn.textContent = '🔊 Speak';
      };

      window.speechSynthesis.speak(currentUtterance);
      isSpeaking = true;
      speakBtn.textContent = '⏹️ Stop';
    }
  });

  // Trash actions
  restoreNoteBtn.addEventListener('click', async () => {
    if (activeNoteId === null) return;
    const index = notes.findIndex(n => n.id === activeNoteId);
    if (index !== -1) {
      notes[index].deleted = false;
      notes[index].updatedAt = new Date().toISOString();
      await window.electronAPI.saveNotes(notes);
      loadNote(activeNoteId);
      renderNoteList(searchBar.value);
    }
  });

  purgeNoteBtn.addEventListener('click', async () => {
    if (activeNoteId === null) return;
    if (confirm('Are you sure you want to permanently delete this note?')) {
      await deleteNoteRecord(activeNoteId);
    }
  });

  // Decryption Actions
  decryptSubmitBtn.addEventListener('click', async () => {
    const password = decryptPasswordInput.value;
    if (!password) return;
    
    const note = notes.find(n => n.id === activeNoteId);
    if (!note || !note.encrypted) return;

    decryptError.style.display = 'none';
    const decrypted = await window.electronAPI.decryptNote({
      encryptedObj: note.encryptedObj,
      password
    });

    if (decrypted !== null) {
      // Success
      decryptedContents[activeNoteId] = decrypted;
      sessionPasswords[activeNoteId] = password;
      decryptPasswordInput.value = '';
      loadNote(activeNoteId);
    } else {
      // Failed
      decryptError.style.display = 'block';
    }
  });

  decryptPasswordInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') decryptSubmitBtn.click();
  });

  // Encryption modal hooks
  lockBtn.addEventListener('click', async () => {
    const note = notes.find(n => n.id === activeNoteId);
    if (!note) return;

    if (note.encrypted) {
      // Already decrypted in session. Ask to remove or re-lock.
      const remove = confirm("This note is currently decrypted.\n\nClick OK to permanently remove password protection,\nor click Cancel to immediately re-lock it.");
      if (remove) {
        note.encrypted = false;
        note.content = textarea.value;
        delete note.encryptedObj;
        delete decryptedContents[activeNoteId];
        delete sessionPasswords[activeNoteId];
        await window.electronAPI.saveNotes(notes);
        loadNote(activeNoteId);
      } else {
        // Re-lock
        delete decryptedContents[activeNoteId];
        delete sessionPasswords[activeNoteId];
        loadNote(activeNoteId);
      }
    } else {
      // Open Encryption Modal
      passwordModal.style.display = 'flex';
      modalPasswordInput.focus();
    }
  });

  modalCancelBtn.addEventListener('click', () => {
    passwordModal.style.display = 'none';
    modalPasswordInput.value = '';
  });

  modalSubmitBtn.addEventListener('click', async () => {
    const password = modalPasswordInput.value;
    if (!password) return;

    const note = notes.find(n => n.id === activeNoteId);
    if (!note) return;

    const content = textarea.value;
    const encryptedObj = await window.electronAPI.encryptNote({ text: content, password });
    
    if (encryptedObj) {
      note.encrypted = true;
      note.encryptedObj = encryptedObj;
      note.content = ''; // Clear plaintext from array file
      
      decryptedContents[activeNoteId] = content;
      sessionPasswords[activeNoteId] = password;
      
      passwordModal.style.display = 'none';
      modalPasswordInput.value = '';
      
      await window.electronAPI.saveNotes(notes);
      loadNote(activeNoteId);
    } else {
      alert("Encryption failed.");
    }
  });

  modalPasswordInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') modalSubmitBtn.click();
  });

  // Tabs management
  tabActiveBtn.addEventListener('click', () => {
    currentTab = 'active';
    tabActiveBtn.classList.add('active');
    tabTrashBtn.classList.remove('active');
    
    const activeNotes = notes.filter(n => !n.deleted);
    if (activeNotes.length > 0) {
      loadNote(activeNotes[0].id);
    } else {
      initBlankNote();
    }
  });

  tabTrashBtn.addEventListener('click', () => {
    currentTab = 'trash';
    tabActiveBtn.classList.remove('active');
    tabTrashBtn.classList.add('active');
    
    const trashNotes = notes.filter(n => !!n.deleted);
    if (trashNotes.length > 0) {
      loadNote(trashNotes[0].id);
    } else {
      activeNoteId = null;
      titleInput.value = '';
      categoryInput.value = '';
      textarea.value = '';
      updateSaveAnchors();
      updateWordCount();
      saveStatus.textContent = 'Trash is empty';
      renderNoteList(searchBar.value);
    }
  });

  // Core Events
  textarea.addEventListener('input', triggerChangeDebounce);
  titleInput.addEventListener('input', triggerChangeDebounce);
  categoryInput.addEventListener('input', triggerChangeDebounce);

  saveBtn.addEventListener('click', async () => {
    await saveCurrentNoteState();
    new Notification('Note Saved Successfully', {
      body: `"${titleInput.value || 'Untitled'}" written securely to storage array.`
    });
  });

  saveAsBtn.addEventListener('click', async () => {
    const rawContent = `Title: ${titleInput.value}\nCategory: ${categoryInput.value}\n\n${textarea.value}`;
    const targetExportPath = await window.electronAPI.saveAs(rawContent);
    if (targetExportPath) {
      saveStatus.textContent = `Successfully exported directly to external node path: ${targetExportPath}`;
    }
  });

  openFileBtn.addEventListener('click', async () => {
    const fileData = await window.electronAPI.openFile();
    if (fileData) {
      if (hasUnsavedChanges()) {
        const discardAllowed = await window.electronAPI.confirmNewNote();
        if (!discardAllowed) return;
      }
      activeNoteId = 'note_' + Date.now();
      titleInput.value = "Imported: " + fileData.filePath.split(/[\\/]/).pop();
      categoryInput.value = "External Drive File";
      textarea.value = fileData.content;
      updateSaveAnchors();
      updateWordCount();
      saveStatus.textContent = `Loaded file: ${fileData.filePath}`;
      await saveCurrentNoteState();
    }
  });

  newNoteBtn.addEventListener('click', async () => {
    if (hasUnsavedChanges()) {
      const discardAllowed = await window.electronAPI.confirmNewNote();
      if (!discardAllowed) return;
    }
    if (currentTab !== 'active') {
      currentTab = 'active';
      tabActiveBtn.classList.add('active');
      tabTrashBtn.classList.remove('active');
    }
    initBlankNote();
  });

  pinBtn.addEventListener('click', async () => {
    const index = notes.findIndex(n => n.id === activeNoteId);
    if (index !== -1) {
      notes[index].pinned = !notes[index].pinned;
      sortNotes();
      await window.electronAPI.saveNotes(notes);
      renderNoteList(searchBar.value);
    }
  });

  previewToggleBtn.addEventListener('click', togglePreviewMode);

  searchBar.addEventListener('input', () => {
    renderNoteList(searchBar.value);
  });

  fontIncBtn.addEventListener('click', () => adjustFontSize(2));
  fontDecBtn.addEventListener('click', () => adjustFontSize(-2));

  async function adjustFontSize(delta) {
    let targetSize = appSettings.fontSize + delta;
    appSettings.fontSize = Math.min(102, Math.max(10, targetSize));
    
    textarea.style.fontSize = `${appSettings.fontSize}px`;
    previewContainer.style.fontSize = `${appSettings.fontSize}px`;
    await window.electronAPI.saveSettings(appSettings);
  }

  darkModeToggle.addEventListener('click', async () => {
    appSettings.darkMode = !appSettings.darkMode;
    applySettingsUI();
    await window.electronAPI.saveSettings(appSettings);
  });

  function applySettingsUI() {
    textarea.style.fontSize = `${appSettings.fontSize}px`;
    previewContainer.style.fontSize = `${appSettings.fontSize}px`;
    if (appSettings.darkMode) {
      document.body.classList.add('dark-mode');
    } else {
      document.body.classList.remove('dark-mode');
    }
  }

  window.electronAPI.onMenuNewNote(() => { initBlankNote(); });
  window.electronAPI.onMenuOpenFile(async () => { openFileBtn.click(); });
  window.electronAPI.onMenuSave(async () => { saveBtn.click(); });
  window.electronAPI.onMenuSaveAs(async () => { saveAsBtn.click(); });
});
