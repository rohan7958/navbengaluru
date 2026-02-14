# NavBengaluru 🛣️

AI-powered smart routing that optimizes for **road quality**, not just **speed**.

[![Demo Video](https://img.shields.io/badge/Demo-YouTube-red)](YOUR_YOUTUBE_LINK)
[![Live App](https://img.shields.io/badge/Live-App-green)](YOUR_DEPLOYED_URL)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

---

## 🎯 Problem

Bangalore's roads are infamous for potholes, narrow lanes, and waterlogging during monsoon. Navigation apps like Google Maps optimize for speed, not comfort. Commuters:

- Spend **₹15,000+/year** on vehicle repairs (suspension, tires, alignment)
- Risk accidents on poorly-lit narrow roads
- Get stuck in waterlogged underpasses during rains
- Face stress from unpredictable road conditions

**NavBengaluru solves this** by adding a road quality intelligence layer on top of standard routing.

---

## 💡 Solution

NavBengaluru uses AI to analyze actual road conditions and suggest routes that are:
- ✅ **Smoother** (better surface quality)
- ✅ **Safer** (adequate width, less congestion)
- ✅ **Monsoon-ready** (low waterlogging risk)
- ✅ **Cost-effective** (saves money on vehicle maintenance)

---

## 🚀 Features

### 1. AI-Powered Road Quality Analysis
- **Gemini 2.0 Flash Vision API** analyzes Google Street View images
- Scores roads on:
  - Surface Quality (1-10): Potholes, cracks, smoothness
  - Road Width (1-10): Adequate space for vehicles
  - Traffic Congestion (1-10): Visual density
- Aggregates scores into overall route quality

### 2. Predictive Waterlogging Alerts
- Combines **Google Elevation API** + **OpenWeather API**
- Flags low-lying areas (< 850m elevation) during rain/high humidity
- Shows risk level: ⚠️ HIGH | 🌧️ MEDIUM | ✅ LOW

### 3. Smart Route Filters
- 🚗 **Avoid narrow lanes** – Filters routes with < 5m width
- 🌧️ **Monsoon-safe** – Removes high waterlogging risk routes
- 🏍️ **Two-wheeler friendly** – Excludes highways/expressways

### 4. Cost Savings Calculator
- Estimates **fuel + maintenance savings** vs worst route
- Shows:
  - Per-trip savings: ₹50-200
  - Annual savings: ₹12,000-50,000
- Accounts for time trade-offs

### 5. Color-Coded Visualization
- **Green segments** (8-10): Smooth roads
- **Yellow segments** (5-7): Moderate quality
- **Red segments** (1-4): Poor roads (potholes, cracks)

---

## 🛠️ Tech Stack

| Component | Technology |
|-----------|------------|
| **AI Model** | Gemini 2.0 Flash (Vision API) |
| **Maps** | Google Maps JavaScript API |
| **Routing** | Google Directions API |
| **Imagery** | Google Street View Static API |
| **Weather** | OpenWeather API |
| **Elevation** | Google Elevation API |
| **Frontend** | Vanilla JavaScript (SPA) |
| **Hosting** | Antigravity / Vercel / Netlify |

---

## 🎥 Demo

**Watch the 1-minute demo:** [YouTube Link](YOUR_YOUTUBE_LINK)

**Try the live app:** [Live App](YOUR_DEPLOYED_URL)

---

## 🏗️ How It Works

1. User enters origin + destination in Bangalore
2. App fetches 3 alternative routes from Google Directions API
3. Samples 3 key points along each route
4. Downloads Street View images for those points
5. Sends images to Gemini Vision API for analysis:
   - Width, Surface Quality, Congestion scores (1-10)
6. Aggregates scores into route quality (weighted: 50% surface, 30% width, 20% congestion)
7. Fetches elevation data for waterlogging prediction
8. Fetches live Bangalore weather (rainfall, humidity)
9. Combines elevation + weather to flag waterlogging risk
10. Displays routes with quality scores, cost savings, and smart filters

---

## 🧪 Local Development

### Prerequisites
- Node.js 16+ (or just use plain HTML/JS)
- API Keys:
  - Google Maps API Key (with Maps, Directions, Street View, Elevation enabled)
  - Gemini API Key ([Get free credits](https://trygcp.dev/claim/gdm-hackathon-blr))
  - OpenWeather API Key ([Free tier](https://openweathermap.org/api))

### Setup

```bash
# Clone repository
git clone https://github.com/your-username/navbengaluru.git
cd navbengaluru

# Create .env file
cat > .env << EOF
VITE_MAPS_API_KEY=your_google_maps_key
VITE_GEMINI_API_KEY=your_gemini_key
VITE_WEATHER_API_KEY=your_openweather_key
EOF

# If using Antigravity, set env vars in dashboard
# If using plain HTML, replace placeholders in index.html

# Open in browser
open index.html
# Or use local server:
python -m http.server 8000
