# CodeQuest Pro — Full-stack edition

A full-stack version of the supplied CodeQuest Pro project. The existing HTML/CSS/JavaScript learning UI and question bank are retained; authentication and learner progress are handled by an Express API and MongoDB.

## Requirements
- Node.js 18+
- MongoDB Atlas account (or a local MongoDB server)

## Setup
1. Extract this folder and open it in VS Code.
2. Open a terminal in the project folder.
3. Install dependencies:
   ```bash
   npm install
   ```
4. Copy `.env.example` to `.env`.
   - Windows PowerShell: `Copy-Item .env.example .env`
   - Windows CMD: `copy .env.example .env`
5. In `.env`, set `MONGO_URI` to your own MongoDB connection string and set `JWT_SECRET` to a long random secret (at least 32 characters).
6. Start the app:
   ```bash
   npm start
   ```
7. Open `http://localhost:3000`.

## MongoDB Atlas
Create a free cluster, create a database user, allow your current IP in Network Access, and paste the connection string into `MONGO_URI`. Replace the password placeholder and URL-encode special characters in the password.

## Features
- Signup and login with bcrypt password hashing
- JWT-protected learner APIs
- MongoDB-backed XP, correct/wrong answer counts, and streak
- Global top-10 leaderboard
- Rule-based CS mentor endpoint (not a connected generative AI model)
- Health endpoint at `/health`

## Important
- The original archive contained a MongoDB connection string with credentials embedded in `server.js`. It has been removed. Use your own `.env` file and never share it or commit it.
- Existing users created by the old version stored plaintext passwords. This version uses bcrypt hashes; old accounts will need to be recreated, or migrated securely by an administrator.
- The AI Mentor remains rule-based. To use a real AI model, add a server-side provider integration and keep its API key only in `.env`.
- The app currently serves the frontend and API from the same Express server, so no separate frontend dev server is required.


## AI Mentor setup

The AI Mentor now uses the Google Gemini API for open-ended questions and follow-up chat. It can answer general questions as well as programming and study doubts.

1. Create a Gemini API key in Google AI Studio: https://aistudio.google.com/app/apikey
2. Add `GEMINI_API_KEY=your_key` to your `.env` file (never put the key in frontend code or share it publicly).
3. Keep `GEMINI_MODEL=gemini-2.5-flash` unless you choose another model available to your API key.
4. Restart the server with `npm start`.

The API key is required; availability, quotas, and any charges depend on Google's current account and API terms. The chat keeps a short recent conversation context while the page is open.
