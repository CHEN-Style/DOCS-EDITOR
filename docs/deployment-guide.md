# Local Deployment Guide

Complete guide to deploying the ONLYOFFICE Docs Editor project on your local machine.

## Table of Contents

- [Overview](#overview)
- [Prerequisites](#prerequisites)
- [Step 1: Deploy ONLYOFFICE Docs Server](#step-1-deploy-onlyoffice-docs-server)
- [Step 2: Setup Backend](#step-2-setup-backend)
- [Step 3: Setup Frontend](#step-3-setup-frontend)
- [Step 4: Verify Installation](#step-4-verify-installation)
- [Troubleshooting](#troubleshooting)
- [Environment Variables Reference](#environment-variables-reference)

---

## Overview

This project consists of three main components:

1. **ONLYOFFICE Docs Server** - Document editing engine (deployed via Docker)
2. **Backend** - Node.js + Express API server with Python AI agent
3. **Frontend** - Next.js 14 web application

**Architecture:**
```
┌─────────────┐     ┌─────────────┐     ┌──────────────────┐
│   Browser   │────▶│   Next.js   │────▶│  Node.js + AI    │
│  (Frontend) │◀────│  Frontend   │◀────│     Backend      │
└─────────────┘     └─────────────┘     └──────────────────┘
                                                │
                                                ▼
                                         ┌──────────────┐
                                         │  ONLYOFFICE  │
                                         │ Docs Server  │
                                         └──────────────┘
```

---

## Prerequisites

Before you begin, ensure you have the following installed:

### Required Software

1. **Docker Desktop**
   - Version: 20.10 or higher
   - Download: https://www.docker.com/products/docker-desktop/

2. **Node.js**
   - Version: 18.x or higher (20.x recommended)
   - Download: https://nodejs.org/
   - Verify installation:
     ```bash
     node --version
     npm --version
     ```

3. **Python**
   - Version: 3.9 or higher (3.10+ recommended)
   - Download: https://www.python.org/downloads/
   - Verify installation:
     ```bash
     python --version
     # or on some systems:
     python3 --version
     ```

4. **Git**
   - For cloning the repository
   - Download: https://git-scm.com/downloads

### System Requirements

- **RAM**: 8GB minimum (16GB recommended)
- **Disk Space**: 10GB free space
- **OS**: Windows 10/11, macOS 10.15+, or Linux (Ubuntu 20.04+)

---

## Step 1: Deploy ONLYOFFICE Docs Server

ONLYOFFICE Docs Server is the document editing engine. We'll deploy it using Docker.

### 1.1 Start Docker Desktop

Ensure Docker Desktop is running on your machine.

### 1.2 Pull and Run ONLYOFFICE Container

Open a terminal and run:

```bash
docker run -i -t -d -p 8080:80 \
  --name onlyoffice-document-server \
  onlyoffice/documentserver
```

**Command Breakdown:**
- `-i -t -d`: Run in detached mode (background)
- `-p 8080:80`: Map port 8080 on host to port 80 in container
- `--name onlyoffice-document-server`: Name the container
- `onlyoffice/documentserver`: Official ONLYOFFICE Docker image

**For Windows PowerShell, use:**
```powershell
docker run -i -t -d -p 8080:80 --name onlyoffice-document-server onlyoffice/documentserver
```

### 1.3 Wait for Initialization

The first run may take 3-5 minutes to fully initialize. Monitor the logs:

```bash
docker logs -f onlyoffice-document-server
```

Wait until you see messages indicating the server is ready (look for "Document Server is ready").

Press `Ctrl+C` to exit the log view.

### 1.4 Verify ONLYOFFICE is Running

Open your browser and navigate to:

- **Health Check**: http://localhost:8080/healthcheck

You should see: `true` or `{"status": "ok"}`

- **Welcome Page**: http://localhost:8080/welcome

You should see the ONLYOFFICE welcome page.

### 1.5 Configure ONLYOFFICE (Important for Docker on Windows/Mac)

**If you're on Windows or macOS**, Docker containers run in a VM and need special network configuration:

#### Option A: Disable JWT (Recommended for local development)

Edit the ONLYOFFICE configuration:

```bash
# Enter the container
docker exec -it onlyoffice-document-server bash

# Edit the config file
apt-get update && apt-get install -y nano
nano /etc/onlyoffice/documentserver/local.json
```

Add or modify the following content:

```json
{
  "services": {
    "CoAuthoring": {
      "token": {
        "enable": {
          "browser": false,
          "request": {
            "inbox": false,
            "outbox": false
          }
        }
      }
    }
  }
}
```

Save and exit (`Ctrl+X`, then `Y`, then `Enter`).

Restart ONLYOFFICE services:

```bash
supervisorctl restart all
exit
```

#### Option B: Configure Docker Host Network (Alternative)

Add `--add-host=host.docker.internal:host-gateway` when running the container:

```bash
# Stop and remove existing container
docker stop onlyoffice-document-server
docker rm onlyoffice-document-server

# Run with host network configuration
docker run -i -t -d -p 8080:80 \
  --add-host=host.docker.internal:host-gateway \
  --name onlyoffice-document-server \
  onlyoffice/documentserver
```

### 1.6 Container Management Commands

Useful commands for managing the ONLYOFFICE container:

```bash
# Stop the container
docker stop onlyoffice-document-server

# Start the container
docker start onlyoffice-document-server

# Restart the container
docker restart onlyoffice-document-server

# View logs
docker logs onlyoffice-document-server

# Remove the container (if you want to start fresh)
docker stop onlyoffice-document-server
docker rm onlyoffice-document-server
```

---

## Step 2: Setup Backend

The backend is a Node.js Express server with Python AI agent integration.

### 2.1 Navigate to Backend Directory

```bash
cd backend
```

### 2.2 Install Node.js Dependencies

```bash
npm install
```

This will install:
- `express` - Web framework
- `cors` - Cross-origin resource sharing
- `dotenv` - Environment variable management
- `multer` - File upload handling
- `uuid` - Unique ID generation

### 2.3 Setup Python Virtual Environment

The AI agent requires Python dependencies. Create a virtual environment:

**On Windows:**
```bash
cd agent-sdk
python -m venv .venv
.venv\Scripts\activate
```

**On macOS/Linux:**
```bash
cd agent-sdk
python3 -m venv .venv
source .venv/bin/activate
```

### 2.4 Install Python Dependencies

With the virtual environment activated:

```bash
pip install -r requirements.txt
```

This installs:
- `google-adk` - Google AI SDK
- `python-docx` - DOCX file manipulation
- `litellm` - LLM abstraction layer

### 2.5 Configure Environment Variables

Create a `.env` file in the `backend` directory:

**On Windows:**
```bash
cd ..  # Back to backend directory
type nul > .env
```

**On macOS/Linux:**
```bash
cd ..  # Back to backend directory
touch .env
```

Edit `.env` with the following content:

```env
# Backend server port
PORT=3001

# ONLYOFFICE Docs Server URL
ONLYOFFICE_DOCS_URL=http://localhost:8080

# Backend host accessible from Docker (for Windows/Mac with Docker Desktop)
ONLYOFFICE_BACKEND_HOST=host.docker.internal:3001

# Python virtual environment path (update this path!)
# Windows example:
PYTHON_PATH=D:/proj/docs-editor/backend/agent-sdk/.venv/Scripts/python.exe
# macOS/Linux example:
# PYTHON_PATH=/path/to/docs-editor/backend/agent-sdk/.venv/bin/python
```

**Important:** Update `PYTHON_PATH` to match your actual project path!

To find your path:
- **Windows**: Run `cd` in your backend folder, then append `\agent-sdk\.venv\Scripts\python.exe`
- **macOS/Linux**: Run `pwd` in your backend folder, then append `/agent-sdk/.venv/bin/python`

### 2.6 Configure AI Agent API Keys

Create `local_config.py` in the `backend/agent-sdk` directory:

```bash
cd agent-sdk
# Create the file (or copy from template if exists)
```

Edit `backend/agent-sdk/local_config.py`:

```python
"""
Local, private configuration for the DOCX agent.

IMPORTANT:
- This file is meant for LOCAL DEVELOPMENT ONLY.
- Do NOT commit your real API keys to source control.
"""

# =============================================================================
# Model Selection
# =============================================================================
# Options: "gemini" or "openai"
USE_MODEL = "gemini"

# =============================================================================
# Google Gemini Configuration
# =============================================================================
# Get your API key from: https://aistudio.google.com/
GOOGLE_API_KEY = "your-google-api-key-here"

# =============================================================================
# OpenAI Configuration
# =============================================================================
# Get your API key from: https://platform.openai.com/api-keys
OPENAI_API_KEY = "your-openai-api-key-here"

# Optional: Custom API Base URL (for OpenAI-compatible services)
# Examples:
#   - Azure OpenAI: "https://your-resource.openai.azure.com"
#   - Local Ollama: "http://localhost:11434/v1"
#   - Other compatible services: "https://your-api-endpoint.com/v1"
# Leave empty for official OpenAI API
OPENAI_BASE_URL = ""
```

**Getting API Keys:**

1. **Google Gemini** (Recommended - Free tier available):
   - Visit: https://aistudio.google.com/
   - Sign in with Google account
   - Click "Get API Key"
   - Copy and paste into `GOOGLE_API_KEY`

2. **OpenAI** (Requires payment):
   - Visit: https://platform.openai.com/
   - Create an account / Sign in
   - Navigate to API Keys section
   - Create a new key
   - Copy and paste into `OPENAI_API_KEY`

### 2.7 Create Required Directories

The backend needs directories for file storage:

```bash
# Back to backend root
cd ..

# Create storage directories
mkdir -p storage
mkdir -p data/task
```

**On Windows PowerShell:**
```powershell
New-Item -ItemType Directory -Force -Path storage
New-Item -ItemType Directory -Force -Path data\task
```

### 2.8 Start the Backend Server

```bash
npm run dev
```

You should see:
```
✅ Backend server running on http://localhost:3001
✅ ONLYOFFICE Docs URL: http://localhost:8080
```

**Keep this terminal running.** Open a new terminal for the next step.

---

## Step 3: Setup Frontend

The frontend is a Next.js application.

### 3.1 Navigate to Frontend Directory

Open a **new terminal** window/tab:

```bash
cd frontend
```

### 3.2 Install Dependencies

```bash
npm install
```

This installs Next.js, React, and related dependencies.

### 3.3 Configure Environment Variables (Optional)

The frontend defaults to `http://localhost:3001` for the backend. If you changed the backend port, create `.env.local`:

```bash
# On Windows
type nul > .env.local

# On macOS/Linux
touch .env.local
```

Edit `.env.local`:

```env
NEXT_PUBLIC_BACKEND_URL=http://localhost:3001
```

### 3.4 Start the Frontend Development Server

```bash
npm run dev
```

You should see:
```
  ▲ Next.js 14.2.3
  - Local:        http://localhost:3000
  - Ready in X.Xs
```

---

## Step 4: Verify Installation

### 4.1 Open the Application

Open your browser and navigate to:

**http://localhost:3000**

You should see the homepage with:
- Title: "Collaborative Document Editing Platform"
- File upload form
- Language switcher (中文 / EN) in the top-right corner

### 4.2 Test Document Upload

1. **Prepare a test document**: Create or download a `.docx` file
2. **Click "Choose File"** and select your document
3. **Click "Upload & Open Editor"**
4. You should be redirected to `/editor/{id}` with:
   - ONLYOFFICE editor embedded in the left panel
   - AI assistant panel on the right
5. **Try editing the document**: Make changes and save (Ctrl+S or Cmd+S)

### 4.3 Test AI Features

1. **In the editor page**, select some text in the document
2. The selected text should appear in the "Captured Snippet" card
3. **Type a question** in the AI assistant input, like:
   - "Summarize this text"
   - "What is this about?"
4. **Click "Send"** and wait for the AI response

### 4.4 Test Language Switching

1. Click the **language switcher** in the top-right corner
2. The UI should switch between Chinese and English
3. Your preference is saved in browser localStorage

---

## Troubleshooting

### Issue: ONLYOFFICE Editor Not Loading

**Symptoms:** Blank editor area or error messages

**Solutions:**

1. **Check ONLYOFFICE is running:**
   ```bash
   docker ps | grep onlyoffice
   curl http://localhost:8080/healthcheck
   ```

2. **Check browser console** (F12):
   - Look for CORS errors
   - Look for connection refused errors

3. **Verify backend can reach ONLYOFFICE:**
   ```bash
   curl http://localhost:8080/healthcheck
   ```

4. **For Windows/Mac**: Ensure you configured `host.docker.internal` correctly in Step 1.5

### Issue: Backend Cannot Start

**Symptoms:** `EADDRINUSE` error or port conflicts

**Solutions:**

1. **Check if port 3001 is in use:**
   ```bash
   # Windows
   netstat -ano | findstr :3001
   
   # macOS/Linux
   lsof -i :3001
   ```

2. **Kill the process** or **change the port** in `.env`:
   ```env
   PORT=3002
   ```

3. **Check Python path** is correct in `.env`:
   ```bash
   # Test the path
   D:/proj/docs-editor/backend/agent-sdk/.venv/Scripts/python.exe --version
   ```

### Issue: AI Agent Not Working

**Symptoms:** Error when clicking "Send" in AI panel

**Solutions:**

1. **Check API keys** in `backend/agent-sdk/local_config.py`:
   - Ensure no extra spaces
   - Verify the key is valid
   - Test with Gemini first (free tier)

2. **Check Python environment**:
   ```bash
   cd backend/agent-sdk
   .venv/Scripts/activate  # or source .venv/bin/activate
   python -c "import google.adk"
   ```

3. **Check backend logs** for Python errors

4. **Verify model selection**:
   ```python
   # In local_config.py
   USE_MODEL = "gemini"  # or "openai"
   ```

### Issue: File Upload Fails

**Symptoms:** Error message after clicking upload

**Solutions:**

1. **Check storage directory exists:**
   ```bash
   ls backend/storage
   ```

2. **Check file permissions:**
   - Ensure backend has write permissions
   - On Linux/Mac: `chmod 755 backend/storage`

3. **Check file size:**
   - Large files may timeout
   - Try with a small test document first

4. **Check backend logs** for specific errors

### Issue: Frontend Build Errors

**Symptoms:** Error during `npm run dev`

**Solutions:**

1. **Clear cache and reinstall:**
   ```bash
   rm -rf node_modules package-lock.json
   npm install
   ```

2. **Update Node.js** to version 18 or higher

3. **Check for port conflicts:**
   - Default port 3000
   - Next.js will auto-increment if busy

### Issue: Docker Container Won't Start

**Symptoms:** Container exits immediately

**Solutions:**

1. **Check Docker Desktop** is running

2. **Check port 8080** is not in use:
   ```bash
   # Windows
   netstat -ano | findstr :8080
   
   # macOS/Linux
   lsof -i :8080
   ```

3. **Check Docker logs:**
   ```bash
   docker logs onlyoffice-document-server
   ```

4. **Increase Docker resources**:
   - Docker Desktop → Settings → Resources
   - RAM: 4GB minimum
   - CPU: 2 cores minimum

5. **Remove and recreate container:**
   ```bash
   docker stop onlyoffice-document-server
   docker rm onlyoffice-document-server
   # Then run the docker run command again
   ```

---

## Environment Variables Reference

### Backend (.env)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PORT` | No | 3001 | Backend server port |
| `ONLYOFFICE_DOCS_URL` | Yes | - | ONLYOFFICE server URL (e.g., `http://localhost:8080`) |
| `ONLYOFFICE_BACKEND_HOST` | Yes* | - | Backend host accessible from ONLYOFFICE Docker container. Use `host.docker.internal:3001` on Windows/Mac |
| `PYTHON_PATH` | Yes | - | Full path to Python executable in virtual environment |

**Required only on Windows/Mac with Docker Desktop*

### Frontend (.env.local)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `NEXT_PUBLIC_BACKEND_URL` | No | `http://localhost:3001` | Backend API URL |

### AI Agent (local_config.py)

| Variable | Required | Description |
|----------|----------|-------------|
| `USE_MODEL` | Yes | Which AI model to use: `"gemini"` or `"openai"` |
| `GOOGLE_API_KEY` | Yes* | Google Gemini API key from https://aistudio.google.com/ |
| `OPENAI_API_KEY` | Yes** | OpenAI API key from https://platform.openai.com/ |
| `OPENAI_BASE_URL` | No | Custom OpenAI-compatible API endpoint (leave empty for official OpenAI) |

**Required if `USE_MODEL = "gemini"`*  
***Required if `USE_MODEL = "openai"`**

---

## Summary

You should now have:

- ✅ ONLYOFFICE Docs Server running on http://localhost:8080
- ✅ Backend API server running on http://localhost:3001
- ✅ Frontend app running on http://localhost:3000
- ✅ AI agent configured with API keys
- ✅ Ability to upload, edit, and save documents
- ✅ Working AI assistant for document analysis

### Quick Start Commands

**Terminal 1 - ONLYOFFICE:**
```bash
docker start onlyoffice-document-server
```

**Terminal 2 - Backend:**
```bash
cd backend
npm run dev
```

**Terminal 3 - Frontend:**
```bash
cd frontend
npm run dev
```

**Access the app:** http://localhost:3000

---

## Next Steps

- Read the [AI Panel Optimization Guide](./ai-panel-optimization.md) to understand AI features
- Read the [Internationalization Guide](./i18n-internationalization.md) to understand the i18n system
- Explore the architecture in [ONLYOFFICE Plugin Architecture](../onlyoffice-plugin-architecture.md)

For production deployment, refer to the **Production Deployment Guide** (coming soon).

