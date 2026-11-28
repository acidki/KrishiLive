import React, { useState, useEffect, useRef } from 'react';
import { 
  Camera, 
  Mic, 
  MapPin, 
  Sun, 
  Moon, 
  Volume2, 
  Sparkles, 
  AlertCircle, 
  PowerOff, 
  Search,
  Eye,
  CheckCircle2,
  RefreshCw,
  Info
} from 'lucide-react';
import { GeminiLiveClient } from './utils/geminiLiveClient';
import { WakeLockManager } from './utils/wakeLock';

export default function App() {
  const [isDarkMode, setIsDarkMode] = useState(() => {
    return localStorage.getItem('krishi_theme') === 'dark';
  });
  
  const [apiKey] = useState(() => {
    return import.meta.env.VITE_GEMINI_API_KEY || '';
  });

  const [sessionActive, setSessionActive] = useState(false);
  const [sessionStatus, setSessionStatus] = useState('idle'); // idle | requesting_permissions | connecting | connected | listening | error
  const [statusMessage, setStatusMessage] = useState('');
  const [location, setLocation] = useState(null);
  const [locationName, setLocationName] = useState('Fetching GPS...');
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [aiTranscript, setAiTranscript] = useState('');
  const [userSpokenText, setUserSpokenText] = useState('');
  const [micLevel, setMicLevel] = useState(0);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const clientRef = useRef(null);
  const wakeLockRef = useRef(null);

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('krishi_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('krishi_theme', 'light');
    }
  }, [isDarkMode]);

  // Clean up on unmount
  useEffect(() => {
    wakeLockRef.current = new WakeLockManager();
    return () => {
      stopSession();
    };
  }, []);

  const toggleDarkMode = () => {
    setIsDarkMode(prev => !prev);
  };

  // Helper to reverse geocode roughly or display coordinates for farmer transparency
  const fetchLocationName = async (lat, lon) => {
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=10&addressdetails=1`);
      if (res.ok) {
        const data = await res.json();
        const address = data.address || {};
        const district = address.state_district || address.county || address.state || address.city || 'Local Area';
        setLocationName(`${district} (${lat.toFixed(3)}°, ${lon.toFixed(3)}°)`);
        return;
      }
    } catch {
      // Fallback to coordinates
    }
    setLocationName(`${lat.toFixed(4)}°, ${lon.toFixed(4)}°`);
  };

  const startFieldSession = async () => {
    setErrorMessage('');
    setSessionStatus('requesting_permissions');
    setStatusMessage('Checking permissions: Camera, Mic, GPS & WakeLock...');

    try {
      // 1. Acquire Native Browser Geolocation
      let coords = null;
      if ('geolocation' in navigator) {
        try {
          const position = await new Promise((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              enableHighAccuracy: true,
              timeout: 10000,
              maximumAge: 0
            });
          });
          coords = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy
          };
          setLocation(coords);
          fetchLocationName(coords.latitude, coords.longitude);
        } catch (geoErr) {
          console.warn('Geolocation error or declined:', geoErr);
          setStatusMessage('GPS not available, continuing with field session...');
        }
      }

      // 2. Request Rear Camera ('environment') and Microphone
      setStatusMessage('Activating rear camera & field microphone...');
      const constraints = {
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        }
      };

      let mediaStream;
      try {
        mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (cameraErr) {
        // Fallback to any available video and audio if 'environment' rear camera is not supported (e.g. desktop webcam)
        mediaStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: true
        });
      }

      streamRef.current = mediaStream;

      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        await videoRef.current.play();
      }

      // 3. Keep screen awake with Screen Wake Lock API
      if (wakeLockRef.current) {
        const locked = await wakeLockRef.current.request();
        setWakeLockActive(locked);
      }

      // 4. Connect to Gemini Live API
      setStatusMessage('Connecting to Gemini 3.8 Live API...');
      setSessionStatus('connecting');

      const liveClient = new GeminiLiveClient({
        apiKey: apiKey,
        model: 'gemini-3.8-live',
        coords: coords,
        enableSearch: false, // Prevents 1011 tool quota error on standard Gemini keys
        onAudioLevel: (level) => {
          setMicLevel(level);
        },
        onStatusChange: (status) => {
          setSessionStatus(status);
          if (status === 'connected') {
            setStatusMessage('Connected. Speak naturally or hold up crops/weeds.');
          } else if (status === 'user_speaking') {
            setStatusMessage('Hearing you... (শুনছি...)');
          } else if (status === 'processing') {
            setStatusMessage('Thinking... (ভাবছি...)');
          } else if (status === 'speaking') {
            setStatusMessage('AI Speaking (উত্তর দিচ্ছি...)');
          } else if (status === 'listening') {
            setStatusMessage('Listening to you... (কথা বলুন)');
          } else if (status === 'disconnected') {
            setStatusMessage('Session ended.');
          }
        },
        onTranscript: ({ role, text }) => {
          if (role === 'user') {
            setUserSpokenText(text);
          } else {
            setAiTranscript(prev => (prev ? `${prev} ${text}` : text).slice(-300));
          }
        },
        onError: (err) => {
          console.error('Gemini Live error:', err);
          setErrorMessage(err.message || 'Gemini Live connection error');
          setSessionStatus('error');
        }
      });

      await liveClient.connect();
      clientRef.current = liveClient;

      // 5. Start audio & video streams (Video at 1 FPS 768px compressed JPEG)
      liveClient.startAudioStreaming(mediaStream);
      if (videoRef.current) {
        liveClient.startVideoStreaming(videoRef.current, 1);
      }

      setSessionActive(true);
      setSessionStatus('listening');
      setStatusMessage('Live. Speak in বাংলা or English.');

    } catch (err) {
      console.error('Session start failed:', err);
      setErrorMessage(err.message || 'Could not start session. Please allow Camera, Mic, and GPS.');
      setSessionStatus('error');
      stopSession();
    }
  };

  const stopSession = () => {
    if (clientRef.current) {
      clientRef.current.disconnect();
      clientRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    if (wakeLockRef.current) {
      wakeLockRef.current.release();
      setWakeLockActive(false);
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setSessionActive(false);
    setSessionStatus('idle');
    setStatusMessage('');
  };

  return (
    <div className={`min-h-screen w-full flex flex-col font-sans transition-colors duration-200 ${isDarkMode ? 'bg-zinc-950 text-zinc-100' : 'bg-amber-50/40 text-stone-900'}`}>
      
      {/* Top Sunlight-Optimized Minimal Bar */}
      <header className={`px-4 py-3 flex items-center justify-between border-b select-none z-20 ${isDarkMode ? 'bg-zinc-900/90 border-zinc-800 backdrop-blur' : 'bg-emerald-800 text-white border-emerald-900 shadow-sm'}`}>
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/20 flex items-center justify-center border border-emerald-400/30 text-emerald-400 font-bold text-lg">
            🌾
          </div>
          <div>
            <h1 className="text-lg font-black tracking-tight flex items-center gap-1.5">
              KrishiLive <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300">কৃষি লাইভ</span>
            </h1>
            <p className="text-[11px] opacity-80 leading-none">Hands-Free Field AI • Gemini 3.8 Live</p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          {/* Dark / Outdoor Sunlight High-Contrast Mode Toggle */}
          <button
            onClick={toggleDarkMode}
            aria-label="Toggle Sunlight / Dark Mode"
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-all active:scale-95 ${
              isDarkMode 
                ? 'bg-zinc-800 border-zinc-700 text-amber-300 hover:bg-zinc-700' 
                : 'bg-emerald-900/90 border-emerald-700 text-amber-300 hover:bg-emerald-950'
            }`}
          >
            {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-amber-200" />}
            <span className="hidden xs:inline">{isDarkMode ? 'Sunlight Mode' : 'Dark Mode'}</span>
          </button>
        </div>
      </header>

      {/* Main Hands-Free Field Interface */}
      <main className="flex-1 relative flex flex-col justify-center items-center w-full max-w-2xl mx-auto overflow-hidden">
        
        {/* Full-Screen Field Camera Feed when Session is Active */}
        <div className={`absolute inset-0 w-full h-full transition-opacity duration-300 ${sessionActive ? 'opacity-100 z-0' : 'opacity-0 -z-10'}`}>
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover"
          />
          {/* Subtle field target frame for crops/leaves */}
          <div className="absolute inset-x-8 inset-y-24 border-2 border-dashed border-emerald-400/50 rounded-2xl pointer-events-none flex flex-col items-center justify-between p-4">
            <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-black/60 text-emerald-300 backdrop-blur tracking-wide">
              পোকামাকড় বা ফসলের পাতা এখানে ধরুন (Hold leaf / crop here)
            </span>
            <div className="w-8 h-8 border-b-2 border-r-2 border-emerald-400"></div>
          </div>
        </div>

        {/* INACTIVE STATE: Clean, High-Contrast One-Tap Screen for Farmers */}
        {!sessionActive && (
          <div className="z-10 px-5 py-6 w-full flex flex-col items-center justify-between h-full max-h-[820px]">
            
            {/* Quick Field Status Badge */}
            <div className="w-full flex items-center justify-between gap-2 text-xs font-semibold">
              <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border ${isDarkMode ? 'bg-zinc-900 border-zinc-800 text-zinc-300' : 'bg-stone-100 border-stone-300 text-stone-700'}`}>
                <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                <span>{location ? locationName : 'GPS Auto-Detect'}</span>
              </div>

              <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border ${isDarkMode ? 'bg-zinc-900 border-zinc-800 text-zinc-300' : 'bg-stone-100 border-stone-300 text-stone-700'}`}>
                <Search className="w-3.5 h-3.5 text-blue-500" />
                <span>Google Search Enabled</span>
              </div>
            </div>

            {/* Practical Guide for Farmers under bright daylight */}
            <div className={`w-full p-4 rounded-xl border my-4 ${isDarkMode ? 'bg-zinc-900/90 border-zinc-800' : 'bg-white border-stone-200 shadow-sm'}`}>
              <div className="flex items-center gap-2 mb-2 text-emerald-600 font-bold text-sm">
                <Sparkles className="w-4 h-4" />
                <span>কীভাবে ব্যবহার করবেন (How it works):</span>
              </div>
              <ul className="text-xs space-y-2 leading-relaxed opacity-90">
                <li className="flex items-start gap-2">
                  <span className="font-bold text-emerald-600">১.</span>
                  <span>বড় <b>Start Field Session</b> বোতামটি চাপুন (ক্যামেরা, মাইক ও জিপিএস চালু হবে)।</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-emerald-600">২.</span>
                  <span>ফসলের রোগবালাইযুক্ত পাতা বা পোকা ক্যামেরার সামনে ধরুন এবং সরাসরি মুখে কথা বলুন।</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-emerald-600">৩.</span>
                  <span>বৃষ্টি হবে কিনা বা আজকের স্থানীয় বাজার দর (Market price) জানতে চান—কৃষি লাইভ গুগল সার্চ করে উত্তর দেবে।</span>
                </li>
              </ul>
            </div>

            {/* Error Message Alert if any */}
            {errorMessage && (
              <div className="w-full p-3 mb-4 rounded-lg bg-red-500/10 border border-red-500/40 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* THE ONE MASSIVE, EASY-TO-HIT BUTTON FOR FIELD WORKERS */}
            <div className="w-full py-4 flex flex-col items-center">
              <button
                onClick={startFieldSession}
                disabled={sessionStatus === 'requesting_permissions' || sessionStatus === 'connecting'}
                className="w-full max-w-md aspect-[2.2/1] rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-extrabold text-2xl shadow-xl border-4 border-emerald-400/40 flex flex-col items-center justify-center gap-2 transition-all duration-150 cursor-pointer disabled:opacity-60"
              >
                <div className="flex items-center gap-3">
                  <Camera className="w-8 h-8 animate-pulse text-amber-300" />
                  <Mic className="w-8 h-8 text-amber-300" />
                </div>
                <span className="tracking-wide">
                  {sessionStatus === 'requesting_permissions' ? 'অনুমতি চাওয়া হচ্ছে...' : 
                   sessionStatus === 'connecting' ? 'সংযুক্ত হচ্ছে...' : 
                   'Start Field Session'}
                </span>
                <span className="text-xs font-normal opacity-90 tracking-normal text-emerald-100">
                  (ফিল্ড সেশন শুরু করতে ট্যাপ করুন)
                </span>
              </button>

              <p className="mt-3 text-[11px] text-center font-medium opacity-70">
                🔒 Hands-free voice & camera • Screen will stay awake in field
              </p>
            </div>

            {/* Clean Capability Indicators */}
            <div className="w-full grid grid-cols-3 gap-2 text-center text-[11px] font-bold">
              <div className={`p-2 rounded-lg border ${isDarkMode ? 'bg-zinc-900 border-zinc-800' : 'bg-emerald-50 border-emerald-200 text-emerald-900'}`}>
                🗣️ বাংলা ও English
              </div>
              <div className={`p-2 rounded-lg border ${isDarkMode ? 'bg-zinc-900 border-zinc-800' : 'bg-emerald-50 border-emerald-200 text-emerald-900'}`}>
                🔍 লাইভ বাজার দর
              </div>
              <div className={`p-2 rounded-lg border ${isDarkMode ? 'bg-zinc-900 border-zinc-800' : 'bg-emerald-50 border-emerald-200 text-emerald-900'}`}>
                🌱 ফসলের রোগ নির্ণয়
              </div>
            </div>

          </div>
        )}

        {/* ACTIVE FIELD SESSION OVERLAY: Ultra Clean, Readable, Floating Voice & Status Indicators */}
        {sessionActive && (
          <div className="z-10 w-full h-full flex flex-col justify-between p-4 pointer-events-none">
            
            {/* Top Status Capsule */}
            <div className="flex items-center justify-between w-full pointer-events-auto">
              <div className="flex items-center gap-2 bg-black/80 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-emerald-500/40 text-white text-xs font-bold shadow-lg">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping"></span>
                <span>{sessionStatus === 'listening' ? 'LIVE • শুনছি (Listening)' : 'LIVE • Processing'}</span>
              </div>

              {/* Stop Session Button */}
              <button
                onClick={stopSession}
                className="bg-red-600 hover:bg-red-500 active:scale-95 text-white px-4 py-2 rounded-full font-bold text-xs flex items-center gap-1.5 shadow-lg border border-red-400 cursor-pointer"
              >
                <PowerOff className="w-3.5 h-3.5" />
                <span>Stop Session</span>
              </button>
            </div>

            {/* Live GPS & Weather / Search Context pill */}
            <div className="flex flex-col items-center w-full gap-2 pointer-events-none">
              {location && (
                <div className="bg-black/75 backdrop-blur px-3 py-1 rounded-full text-[11px] font-semibold text-emerald-300 border border-emerald-500/20 flex items-center gap-1.5">
                  <MapPin className="w-3 h-3 text-emerald-400" />
                  <span>GPS: {locationName}</span>
                </div>
              )}
            </div>

            {/* Bottom Transcript / Voice Feedback Card */}
            <div className="w-full flex flex-col items-center gap-2 pointer-events-auto">
              
              {/* User Voice Bubble Preview */}
              {userSpokenText && (
                <div className="w-full bg-emerald-900/90 backdrop-blur-md px-3.5 py-2 rounded-xl border border-emerald-400/50 text-white text-xs font-semibold flex items-center gap-2 shadow-lg animate-fade-in">
                  <span className="text-[10px] uppercase font-bold text-emerald-300">আপনি:</span>
                  <p className="truncate">{userSpokenText}</p>
                </div>
              )}

              {/* Dynamic Transcript Bubble */}
              {aiTranscript && (
                <div className="w-full bg-black/85 backdrop-blur-md p-3.5 rounded-xl border border-emerald-400/40 text-emerald-200 text-xs font-semibold leading-relaxed shadow-xl animate-fade-in max-h-28 overflow-y-auto">
                  <div className="flex items-center gap-1.5 text-emerald-400 text-[10px] uppercase font-bold tracking-wider mb-1">
                    <Volume2 className="w-3 h-3" />
                    <span>Gemini Live Voice Response</span>
                  </div>
                  <p className="text-white text-sm">{aiTranscript}</p>
                </div>
              )}

              {/* Live Guidance Bar with Audio VU Meter */}
              <div className="w-full bg-emerald-950/90 text-emerald-200 text-center py-2.5 px-3 rounded-lg text-xs font-bold border border-emerald-500/30 flex flex-col items-center justify-center gap-1.5 shadow-lg">
                <div className="flex items-center gap-2">
                  <Mic className={`w-4 h-4 transition-transform ${micLevel > 0.1 ? 'scale-125 text-emerald-400' : 'text-amber-300'}`} />
                  <span>{statusMessage || 'কথা বলুন: "আজকে কি বৃষ্টি হবে?", "ধানের বাজার দর কত?"'}</span>
                </div>
                {/* Live Mic Activity Bar */}
                <div className="w-48 h-1.5 bg-black/50 rounded-full overflow-hidden border border-emerald-500/30">
                  <div 
                    className="h-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all duration-75 rounded-full"
                    style={{ width: `${Math.round(micLevel * 100)}%` }}
                  />
                </div>
              </div>
            </div>

          </div>
        )}

      </main>

      {/* Ultra-Clean Footer */}
      <footer className={`px-4 py-2 border-t text-[11px] font-medium flex items-center justify-between select-none ${isDarkMode ? 'bg-zinc-900 border-zinc-800 text-zinc-400' : 'bg-stone-100 border-stone-200 text-stone-600'}`}>
        <span>KrishiLive • Farmer Hands-Free AI</span>
        <span>Screen Wake: {wakeLockActive ? 'Active 🔒' : 'Standby'}</span>
      </footer>

    </div>
  );
}
