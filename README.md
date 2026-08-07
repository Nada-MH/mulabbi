# 🕋 Mulabbi (مُلبِّي) — Unified AI-Driven Platform for Hajj & Umrah Management

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-v18%2B-green.svg)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-v18-blue.svg)](https://reactjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-v5-blue.svg)](https://www.typescriptlang.org/)
[![Python](https://img.shields.io/badge/Python-3.11%2B-yellow.svg)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.100%2B-009688.svg)](https://fastapi.tiangolo.com/)

**Mulabbi (مُلبِّي)** is an end-to-end intelligent ecosystem engineered to safeguard pilgrims, empower on-ground volunteers, and provide the **Ministry of Hajj and Umrah (MoHU)** and emergency administrators with real-time operational oversight during Holy Pilgrimages (Hajj & Umrah) in Makkah and Madinah.

---

## 🌟 Key Architecture & Platform Components

Mulabbi is structured into **four specialized, interconnected sub-systems**:

```mermaid
graph TD
    subgraph Mobile Ecosystem
        A[Pilgrim & Volunteer Mobile App<br/><i>app/pilgrim-volunteer-app</i>]
        B[App Backend & API Gateway<br/><i>app/backend</i>]
        C[Python AI Microservice<br/><i>app/backend/ai-service</i>]
    end

    subgraph MoHU & Admin Command Center
        D[MoHU & Admin Web Portal<br/><i>website-frontend</i>]
        E[Web Portal Backend<br/><i>website-backend</i>]
    end

    A <-->|REST / WebSockets| B
    B <-->|FastAPI HTTP| C
    D <-->|REST API| E
    B <-->|Data Sync Engine| E
```

---

### 1. 📱 Pilgrim & Volunteer Mobile App (`app/pilgrim-volunteer-app`)
A responsive, dual-mode web and mobile progressive app designed for two key user roles:

* **Pilgrim Mode**:
  * **🤖 Multimodal AI Vision Assistant ("Mulabbi Vision")**: Uses **Llama-4 Scout 17B** to recognize gates, Arabic signage, Ihram compliance, and landmarks directly through the pilgrim's camera.
  * **🎙️ Voice AI Guide**: Powered by **Llama-3.3 70B** to provide instant, spiritually uplifting, multilingual answers (Arabic, English, Urdu, French, Indonesian, Malay, etc.).
  * **📊 Real-Time Crowd Risk Forecasting**: Spatiotemporal crowd density prediction across Mataf ground/1st/roof levels, Safa/Marwa, and Masaa corridors.
  * **🗺️ Smart Ritual Planner**: Step-by-step guidance for Tawaf, Sa'i, and Ihram with estimated completion times based on current crowd throughput.
  * **🚨 Emergency SOS & Health Monitoring**: One-tap emergency dispatch and heat-stress / vital risk alerts.

* **Volunteer Mode**:
  * **📋 Live Incident Dispatch**: Real-time incident feed with distance-based smart assignment algorithms.
  * **💬 Team Chat & Channel Communication**: Dedicated chat channels for field patrol teams.
  * **🔍 Missing Persons Finder**: Facial recognition and biometric query tools to reunite lost pilgrims.

---

### 2. ⚙️ App Backend & AI Service (`app/backend`)
* **Node.js API Server (`app/backend`)**: Express server managing JWT authentication, incident lifecycles, real-time Socket.IO broadcasts, IoT device simulators, and volunteer task dispatches.
* **Python AI Microservice (`app/backend/ai-service`)**:
  * **FastAPI Server**: Runs ML inference engines for health risk prediction (**Scikit-Learn Joblib models**), crowd forecasting algorithms, and AI routing.
  * **LLM Proxy Engine**: Connects to **Groq** and **Google Gemini** for high-speed, low-latency AI responses.

---

### 3. 🖥️ MoHU & Admin Operations Web Portal (`website-frontend`)
A high-performance operations portal tailored for **Ministry of Hajj & Umrah (MoHU)** leadership, security chiefs, and system administrators:

* **🗺️ Interactive GIS Map & Live Heatmaps**: Real-time crowd density visualization, active emergency pins, patrol unit positions, and gate flow metrics across Al-Haram.
* **🚨 Emergency Command Center**: Monitor incident response velocities, dispatch backup units, and broadcast regional push alerts.
* **📈 Operations Analytics & Reporting**: Historical and real-time reports on crowd throughput, medical assistance, and missing person resolution rates.
* **🛡️ Security & System Administration**: Configurable password policies, session lifetimes, role-based permissions, and audit logs.

---

### 4. 🗄️ Web Portal Backend (`website-backend`)
* **Node.js Administrative Backend**: Manages administrative user authentication, system configuration persistence, and background operational data synchronization with the primary App backend.

---

## 🛠️ Technology Stack

| Component | Technologies |
| :--- | :--- |
| **Mobile App Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Lucide React, Leaflet Maps, Web Speech API |
| **Mobile App Backend** | Node.js, Express, Socket.IO, SQLite3, JSON Web Tokens (JWT), CORS |
| **AI Microservice** | Python 3.11+, FastAPI, Uvicorn, Scikit-Learn, Joblib, Pydantic, Requests, Groq API, Gemini API |
| **Web Portal Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Recharts, Lucide Icons, Leaflet GIS |
| **Web Portal Backend** | Node.js, Express, SQLite3, Crypto Utilities |

---

## 🚀 Quick Start Guide

### Prerequisites
Make sure you have the following installed on your machine:
* **Node.js** (v18.0.0 or higher) & **npm**
* **Python** (v3.10 or higher) & **pip**

---

### 1. Clone the Repository
```bash
git clone https://github.com/your-org/mulabbi.git
cd mulabbi
```

---

### 2. Setup & Launch Services

Mulabbi contains 4 runnable sub-services. You can launch them independently:

#### A. Pilgrim & Volunteer Mobile App
```bash
cd app/pilgrim-volunteer-app
npm install
cp .env.example .env.local
npm run dev
```

#### B. App Backend (Node.js API)
```bash
cd app/backend
npm install
cp .env.example .env
npm start
```

#### C. Python AI Microservice
```bash
cd app/backend/ai-service
pip install -r requirements.txt
python -m uvicorn main:app --reload --port 8000
```

#### D. MoHU & Admin Web Portal (Frontend)
```bash
cd website-frontend
npm install
cp .env.example .env.local
npm run dev
```

#### E. Web Portal Backend
```bash
cd website-backend
npm install
cp .env.example .env
npm start
```

---

## 🔑 Environment Variables Reference

Each service contains an `.env.example` file. Key environment variables include:

### `app/backend/.env`
| Variable | Description | Default |
| :--- | :--- | :--- |
| `PORT` | Node.js backend port | `3001` |
| `JWT_SECRET` | Secret key for JWT signing | *Set in production* |
| `AI_SERVICE_URL` | URL of the Python FastAPI service | `http://127.0.0.1:8000` |
| `GROQ_API_KEY` | API Key for Groq Llama 3.3 / Llama 4 Scout Vision | *Required for AI features* |
| `GEMINI_API_KEY` | API Key for Google Gemini API | *Optional fallback* |

### `website-backend/.env`
| Variable | Description | Default |
| :--- | :--- | :--- |
| `PORT` | Web portal backend port | `3100` |
| `MULABBI_APP_DB_PATH` | Relative path to main SQLite database | `../app/backend/db/mulabbi.db` |
| `MULABBI_APP_BACKEND_URL` | Base URL of app backend | `http://127.0.0.1:3001` |

---

## 📂 Directory Structure

```
mulabbi/
├── app/
│   ├── pilgrim-volunteer-app/   # React + Vite Mobile App (Pilgrims & Volunteers)
│   └── backend/                 # Node.js Express API & Socket.IO Gateway
│       ├── ai-service/          # Python FastAPI AI & Scikit-Learn Microservice
│       ├── db/                  # SQLite Database Schema & Migrations
│       ├── routes/              # API Endpoints (Auth, Incidents, Crowd, AI, IoT)
│       └── services/            # Smart Dispatch Engine & Site Intelligence
├── website-frontend/            # React + Vite MoHU & Admin Operations Web Portal
├── website-backend/             # Node.js Administrative Backend
├── mulabbi.code-workspace       # Unified VS Code Workspace Configuration
└── README.md                    # Project Documentation
```

---

## 📄 License

Distributed under the **MIT License**. See `LICENSE` for more information.

---

<p center>
  Made with ❤️ for Pilgrims of the Holy Mosques.
</p>
