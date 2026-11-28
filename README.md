# KrishiLive (কৃষি লাইভ) 🌱

**KrishiLive** is an ultra-fast, mobile-first, hands-free field assistant designed for farmers. Powered by Google Gemini Live (`gemini-3.8-live` bi-directional multimodal WebSocket), it enables real-time agricultural consultation right from the field.

---

## ✨ Features

- 🎙️ **Hands-Free Field Experience**: Continuous voice streaming with smart Voice Activity Detection (VAD) and Web Speech API bridge in Bengali (বাংলা) and English. Farmers don't need to tap buttons while holding soil, tools, or plants.
- 📷 **Real-Time Camera Inspection**: Streams camera frames (1 FPS) directly to Gemini Live for real-time crop disease diagnosis, leaf pest identification, and soil condition checks.
- ☀️ **Outdoor Sunlight-Optimized UI**: High-contrast outdoor mode with large text, prominent status indicators, and clear audio feedback.
- 🔒 **Screen Wake Lock**: Prevents phone display from sleeping while working in the field.
- 📍 **GPS Location-Aware**: Passes precise coordinates to Gemini so agricultural advice accounts for local weather, seasonal patterns, and regional crop cycles.
- 🔊 **Direct 24kHz Voice Output**: Instant verbal responses streamed back using Web Audio API PCM player.

---

## 🚀 Quick Start

### 1. Prerequisites
- Node.js (v18+)
- A Gemini API Key from [Google AI Studio](https://aistudio.google.com/)

### 2. Installation
```bash
# Clone the repository
git clone https://github.com/acidki/krishilive.git
cd krishilive

# Install dependencies
npm install
```

### 3. Environment Setup
Create a `.env` file in the root directory (based on `.env.example`):
```env
VITE_GEMINI_API_KEY=your_gemini_api_key_here
```
> **Note**: Your `.env` file is ignored by Git to keep your API keys secure.

### 4. Run Development Server
```bash
npm run dev -- --host
```
Open the provided URL on your mobile phone or browser (ensure HTTPS or localhost for camera and microphone permissions).

---

## 🛠️ Tech Stack
- **Frontend**: React 19, Vite
- **Styling**: Tailwind CSS v4
- **AI Engine**: Google Gemini Live API (`models/gemini-3.8-live` via WebSocket)
- **Audio & Media**: Web Audio API (downsampling to 16kHz PCM, 24kHz PCM playback), Web Speech API, MediaDevices Camera API, Screen Wake Lock API

---

## 📄 License
MIT License
