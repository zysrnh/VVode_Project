# VVode_Project — VideoVode Lyric Video Studio (Remotion + Gemini Audio)

Auto-adapting `1080x1920` (30 fps) lyric video generator built with Remotion, React, TypeScript, and Whisper.cpp.

## Quick Start (Web Studio — Direkomendasikan)

1. Jalankan **VideoVode Studio**:
   ```bash
   npm run studio
   ```
2. Buka `http://localhost:3333` di browser.
3. Upload **audio** (`.mp3`/`.wav`/`.m4a`/`.ogg`), **cover album**, isi judul/artis, dan tempel **lirik** (atau kosongkan agar Whisper ML otomatis mentranskrip).
4. Klik **Simpan & Proses ML**, edit teks/timestamp lirik atau aktif/nonaktifkan 11 scene kalau perlu, klik **Preview 11 Scene**, lalu klik **Render MP4**.

## Quick Start (CLI)

1. **Drop your audio** — Put an `.mp3`, `.wav`, `.m4a`, or `.ogg` file into `public/audio/`.
2. **Optional lyrics** — Add `public/audio/lyrics.lrc` (synced `[mm:ss.xx]` timestamps) or `public/audio/lyrics.txt` (plain lines). If omitted, Whisper transcribes automatically using `overrides.language`.
3. **Set metadata & overrides** — Edit `src/overrides.json` (`title`, `artist`, `language`, `clipStartSec`, `coverPath`, `theme`, `fakeUi`, `sceneOrder`, `dropScenes`, `pinLyricToScene`).
4. **Prepare generated data** — Run `npm run prepare` (or `npm run prepare:lyrics-only` / `npm run prepare:plan-only`).
5. **Preview or render** — Run `npm run dev` to preview in Remotion Studio, `npm run check` to render mid-scene verification stills, or `npm run build` to render `out/video.mp4`.
