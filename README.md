# 📄 PaperPDF — 100% In-Browser Editorial PDF Studio & Workstation

> **A blazing-fast, privacy-first, zero-upload PDF editor and productivity workstation. Features direct in-place text editing with permanent text replacement, Sejda-style export preview & rename, Smart Table → Excel extraction, AI voice reading (TTS), Visual PDF diffing, Batch processing, and Office conversions — all running 100% locally in your browser.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Zero Server Uploads](https://img.shields.io/badge/Privacy-100%25%20Client--Side-emerald.svg)]()
[![React 19](https://img.shields.io/badge/React-19-blue.svg)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-blue.svg)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8.3-purple.svg)](https://vite.dev/)

---

## 🌟 Why PaperPDF?

Traditional online PDF tools (Sejda, SmallPDF, iLovePDF, Adobe Acrobat Web) require you to upload your confidential contracts, medical records, financial statements, and personal tax documents to remote servers.

**PaperPDF is fundamentally different:**
- 🔒 **100% Private & Air-Gapped Ready**: Every single PDF byte, image, and text layer is processed in-memory using WebAssembly, `pdf-lib`, and PDF.js. Your documents never touch an external server or API.
- ⚡ **Zero Queueing & No Upload Delays**: Instantaneous processing with no file size limits imposed by cloud servers.
- 🎨 **Editorial Atelier Workspace**: Warm Paper (Light default) & Charcoal Studio (Dark) themes, left vertical `ToolRail` with single-key shortcuts, collapsible `Sidebar` with multi-select page delete, contextual `InspectorPanel`, floating `ViewportBar`, `Ctrl+K` Command Palette, and Phosphor duotone icons.
- 🚫 **Zero Watermarks & No Paywalls**: Export pristine, unaltered PDF documents with full formatting fidelity.

---

## ✨ Features Breakdown

### 1. 🖋️ Direct In-Place Text Editing & Smart Typography
- **Direct Canvas Editing**: Click and edit existing PDF text directly (`Ctrl+A`, `Ctrl+B/I/U`, `Ctrl+Enter` to commit, `Esc` to discard) with permanent text stream replacement on export so old text cannot be copied underneath.
- **Intelligent Font & Style Matching**: Automatically inherits surrounding font families, sizing, weights, and densely sampled foreground/background colors.
- **Clamped Floating Formatting HUD**: Non-obtrusive formatting bar that automatically clamps within page bounds so it never clips at page edges.
- **Smart Alignment & Snapping**: Real-time dual-axis (horizontal and vertical) snapping guides to align with page centers and neighboring elements.

### 2. 📤 Export Preview, Rename & Edited Image Export
- **Export Preview & Rename Modal (`Ctrl+S`)**: Inspect a live page-by-page preview of your final edited PDF, check final file size, and rename the output `.pdf` before downloading.
- **Edited PDF to Images**: Exporting to PNG, JPG, or WebP renders from your edited, page-deleted document state rather than the raw original file.

### 3. 📊 Smart PDF Table to Excel & CSV Extractor
- **Spatial Clustering Engine**: Automatically analyzes text coordinates and bounding boxes to reconstruct row and column grid lines from tables.
- **Interactive Spreadsheet Grid**: Inspect, add, edit, or delete rows and columns before downloading.
- **Multi-Format Export**: Export detected tables to `.xlsx` (Microsoft Excel), `.csv`, `.json`, and Markdown tables.

### 4. 🔊 Natural Voice Document Reader (TTS)
- **High-Fidelity Text-to-Speech**: Listen to document pages or entire books with synchronized sentence highlights and real-time karaoke tracking.
- **Custom Voice Controls**: Fine-tune speech synthesis voices, playback speed (`0.5x – 2.0x`), and pitch.

### 5. ⚖️ Visual PDF Diff & Legal Redline Studio
- **Dual-Document Comparison**: Compare two versions of contracts, blueprints, or documents page-by-page.
- **4 Interactive Comparison Modes**: Side-by-Side, Split-Swipe Slider, Difference Heatmap Overlay, and Legal Text Redline Stream.

### 6. 📦 Multi-File Batch Processing Studio
- **Bulk Document Surgery**: Process dozens of PDF files simultaneously in-browser with custom text/logo watermarks, bulk page numbering, rotation, metadata stripping, encryption, and ZIP export.

### 7. 🔄 Office & Format Converters
- **PDF ↔ Microsoft Word (`.docx`)**: Two-way conversion preserving paragraph structure, headings, bold/italic runs, and page breaks.
- **PDF to PowerPoint (`.pptx`)**: Generates 16:9 presentation slides with high-DPI visuals and extracted speaker notes.
- **PDF to Images & Images to PDF**: High-resolution rendering to PNG, JPG, and WebP (150, 300, 600 DPI) and bulk `.zip` download.

### 8. 🔍 In-Browser Tesseract OCR & Vector Barcodes
- **Client-Side OCR**: Recognize text from scanned documents and images using WebAssembly Tesseract and embed searchable text layers.
- **Vector QR & Barcodes**: Create QR Codes, Code 128, EAN-13, and Aztec barcodes and stamp them directly onto document pages.

### 9. 🛡️ Page Organization, Multi-Select Delete, Forms & Annotations
- **Visual Page Grid & Sidebar**: Multi-select pages for bulk deletion, rotate, preview, and organize document pages.
- **Document Splitting**: Extract specific pages or range expressions (`1-3, 5, 8-10`).
- **Interactive Form Builder**: Place text fields, checkboxes, dropdowns, and export form responses to JSON/CSV.
- **Permanent Redaction & Digital Signatures**: Erase sensitive data securely and draw, type, or upload signatures.

---

## 🚀 Quick Start

### Prerequisites
- [Node.js](https://nodejs.org/) (v18 or newer recommended)
- `npm` or `pnpm`

### Installation & Local Run

```bash
# Clone the repository
git clone https://github.com/abhijeetbafna/paperpdf.git
cd paperpdf

# Install dependencies
npm install

# Start local development server
npm run dev
```

Visit `http://localhost:5173/` in your browser.

### Production Build

```bash
npm run build
```

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| **Frontend Framework** | [React 19](https://react.dev/) + [TypeScript 6](https://www.typescriptlang.org/) |
| **Build Tooling** | [Vite 8](https://vite.dev/) + [Tailwind CSS 4](https://tailwindcss.com/) |
| **PDF Manipulation & Export** | [pdf-lib](https://pdf-lib.js.org/) |
| **PDF Rendering Engine** | [PDF.js](https://mozilla.github.io/pdf.js/) |
| **Spreadsheet Engine** | [xlsx (SheetJS)](https://sheetjs.com/) |
| **Document Conversion** | [docx](https://docx.js.org/), [mammoth](https://github.com/mwilliamson/mammoth.js), [pptxgenjs](https://gitbrent.github.io/PptxGenJS/) |
| **OCR Engine** | [Tesseract.js](https://tesseract.projectnaptha.com/) (WebAssembly) |
| **Barcodes & QR** | [jsbarcode](https://github.com/lindell/JsBarcode), [qrcode](https://github.com/soldair/node-qrcode) |
| **State Management** | [Zustand](https://zustand-demo.pmnd.rs/) |
| **Icons** | [Phosphor Icons](https://phosphoricons.com/) (`@phosphor-icons/react`) |

---

## 🌐 1-Click Deployment (Vercel / Netlify / Cloudflare Pages)

PaperPDF is fully static and client-side:

1. Push or fork this repository to your GitHub account.
2. Connect your repo in [Vercel](https://vercel.com/) or [Netlify](https://netlify.com/).
3. Build command: `npm run build` | Output directory: `dist`.
4. Deploy!

---

## 🛡️ Security & Compliance

- **Zero External Uploads or Telemetry**: All PDF parsing, editing, OCR, TTS, and format conversions execute strictly in-memory in your browser — no document bytes or analytics are ever transmitted to external servers. See [PRIVACY.md](PRIVACY.md) and [SECURITY.md](SECURITY.md).
- **Hardened Static Headers** (`vercel.json`): Configured with `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and restrictive `Permissions-Policy`.
- **Open-Source Licensing**: Licensed under the [MIT License](LICENSE).

---

## 📄 License

MIT License — free for personal, commercial, and enterprise use.
