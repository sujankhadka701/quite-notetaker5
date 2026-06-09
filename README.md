# 📝 QuickNotes — Premium Desktop Knowledge & Note Manager

[![Electron](https://img.shields.io/badge/Electron-41.0.3-blue.svg)](https://www.electronjs.org/)
[![Node.js](https://img.shields.io/badge/Node.js-Built--in-green.svg)](https://nodejs.org/)
[![License](https://img.shields.io/badge/License-ISC-purple.svg)](https://opensource.org/licenses/ISC)

QuickNotes is a lightweight, high-performance, and feature-rich desktop note-taking and knowledge-base management application built on top of **Electron** and **Vanilla Javascript**. It blends modern visual aesthetics with premium user experience controls, advanced markdown rendering, Zettelkasten-style wiki linking, and robust cryptography options.

---

## 🎨 Design System & Aesthetics
QuickNotes utilizes a sleek design system built from the ground up, utilizing modern CSS variables for dynamic Light and Dark mode transitions.
* **Typography**: Paired **Plus Jakarta Sans** (optimized for editorial text layout) with **Outfit** (clean geometric sans-serif for headers).
* **Glassmorphism**: Soft semi-translucent backdrops (`backdrop-filter: blur(6px)`) on modals and floating overlays.
* **Micro-interactions**: Transition states on custom buttons, note tabs, and sidebar listings.

---

## 🚀 Core Features Matrix

### 🔐 Security & Privacy
* **Local AES-256-CBC Encryption**: Secure sensitive files natively. Encrypted notes use a custom derived key via PBKDF2/scrypt, ensuring plaintext data is never written to the disk buffer.
* **Decrypted Memory Cache**: Decrypted text is kept in a transient memory state. Switching back and forth between active sessions does not force re-authentication, but reloading the note or locking it clears it immediately.

### 🌐 Personal Wiki & Zettelkasten Knowledge Base
* **Markdown Wiki Links (`[[Link]]`)**: Create links pointing to other notes using standard syntax.
* **Dynamic Node Generation**: Clicking a link to a note that doesn't exist triggers an auto-generation prompt to instantiate the note prefilled with appropriate title structures.

### 👁️ Content & Render Engine
* **Interactive Markdown Preview**: Switch instantly between Write and Preview mode. 
* **Live Checklist Toggles**: Parses `- [ ]` and `- [x]` markdown lists into visual checkboxes. Checking them in the preview updates the raw editor textarea and triggers auto-saves.
* **Image Attachments**: Drag-and-drop or paste images directly. Files are written locally to the app data registry, returning a secure `file:///` path inside standard markdown image tags.

### 📁 Document Lifecycle & Exporters
* **Soft Delete Recycle Bin**: Moving notes to the Trash allows review and restoration. Trashed files disable editing inputs and show safety banner overrides.
* **Themed PDF & HTML Exporters**: Generate formatted PDF and HTML print assets using native Electron offscreen window print buffers.
* **Text-To-Speech (TTS)**: Dictate note titles and content out loud using integrated Web Speech synthesis controls.

---

## 🛠️ Tech Stack & Architecture

```mermaid
graph TD
    A[Electron Main Process: main.js] <-->|IPC Bridge: preload.js| B[Renderer Process: renderer.js]
    B --> C[UI Interface: index.html]
    A -->|Data IO| D[(Local Storage: notes.json)]
    A -->|Asset Write| E[(Media Directory)]
    A -->|Crypto| F[Node Native Crypto Module]
```

* **Core Framework**: Electron v41.0.3 (Disabled Hardware Acceleration for maximum efficiency).
* **Data Storage**: Local JSON-based files stored in `app.getPath('userData')`.
* **APIs Used**: HTML5 Drag & Drop API, Web Speech API (SpeechSynthesis), Web Clipboard API, and Electron BrowserWindow printToPDF modules.

---

## 🏁 Getting Started

### 📋 Prerequisites
Ensure you have [Node.js](https://nodejs.org/) installed on your machine.

### ⚙️ Installation
1. Clone or download this repository.
2. Navigate to the project root directory.
3. Install the dependencies:
   ```bash
   npm install
   ```

### 🚀 Running the Application
To launch the desktop application, run:
   ```bash
   npm start
   ```

### 📁 Build & Distribution
To package the app for production, utilize Electron Packager or electron-builder matching your target platform config:
   ```bash
   npx electron-builder
   ```

---

## 🔒 Encryption Details (For Developers)
The encryption pipeline maps custom keys from user passwords to lock files securely:
1. **Key Derivation**: Derive keys using `crypto.scryptSync(password, salt, 32)` and initialization vectors using `crypto.scryptSync(password, salt, 16)`.
2. **Enciphering**: Encrypt using `crypto.createCipheriv('aes-256-cbc', key, iv)` to write a custom encrypted data block.
3. **Storage Format**:
   ```json
   {
     "id": "note_1700000000000",
     "title": "Confidential Note",
     "category": "Private",
     "pinned": false,
     "deleted": false,
     "encrypted": true,
     "encryptedObj": {
       "salt": "hex_salt_value",
       "iv": "hex_iv_value",
       "encryptedData": "hex_ciphertext_value"
     },
     "content": "",
     "updatedAt": "2026-06-03T22:12:00Z"
   }
   ```