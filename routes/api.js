const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const auth = require('../middleware/auth');
const router = express.Router();

function publicProgress(user) {
  return { score: user.score, correctCount: user.correctCount, wrongCount: user.wrongCount, streak: user.streak };
}
function issueToken(user) {
  return jwt.sign({ sub: user._id.toString() }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

// Create account
router.post('/signup', async (req, res) => {
  try {
    let { username, password } = req.body || {};
    username = typeof username === 'string' ? username.trim() : '';
    if (!/^[a-zA-Z0-9_]{3,24}$/.test(username))
      return res.status(400).json({ error: 'Username must be 3–24 characters (letters, numbers, underscore).' });
    if (typeof password !== 'string' || password.length < 8 || password.length > 72)
      return res.status(400).json({ error: 'Password must be 8–72 characters.' });
    if (await User.exists({ username: new RegExp('^' + username + '$', 'i') }))
      return res.status(409).json({ error: 'Username already exists. Please log in.' });
    const hash = await bcrypt.hash(password, 12);
    const user = await User.create({ username, password: hash });
    return res.status(201).json({ success: true, user: user.username, token: issueToken(user), progress: publicProgress(user) });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: 'Username already exists.' });
    console.error('Signup error:', err.message);
    res.status(500).json({ error: 'Could not create account. Please try again.' });
  }
});

// Login
router.post('/login', async (req, res) => {
  try {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const user = await User.findOne({ username: new RegExp('^' + username.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i') }).select('+password');
    if (!user || !(await bcrypt.compare(password, user.password)))
      return res.status(401).json({ error: 'Invalid username or password.' });
    res.json({ success: true, user: user.username, token: issueToken(user), progress: publicProgress(user) });
  } catch (err) {
    console.error('Login error:', err.message);
    res.status(500).json({ error: 'Could not log in. Please try again.' });
  }
});

// Current session profile
router.get('/me', auth, (req, res) => res.json({ user: req.user.username, progress: publicProgress(req.user) }));

// Record one answer; username is derived from the verified token, never from client input.
router.post('/submit-score', auth, async (req, res) => {
  try {
    const { correct, difficulty } = req.body || {};
    if (typeof correct !== 'boolean' || !['Easy', 'Medium', 'Hard'].includes(difficulty))
      return res.status(400).json({ error: 'Invalid answer submission.' });
    let pointsEarned = 0;
    if (correct) {
      pointsEarned = difficulty === 'Easy' ? 1 : difficulty === 'Medium' ? 2 : 3;
      req.user.score += pointsEarned;
      req.user.correctCount += 1;
      req.user.streak += 1;
    } else {
      req.user.wrongCount += 1;
      req.user.streak = 0;
    }
    await req.user.save();
    const topUsers = await User.find().sort({ score: -1, username: 1 }).limit(10).select('username score');
    res.json({ success: true, progress: publicProgress(req.user), pointsEarned,
      leaderboard: topUsers.map(u => ({ username: u.username, score: u.score })) });
  } catch (err) {
    console.error('Score error:', err.message);
    res.status(500).json({ error: 'Could not save your score.' });
  }
});

router.get('/leaderboard', async (_req, res) => {
  try {
    const users = await User.find().sort({ score: -1, username: 1 }).limit(10).select('username score');
    res.json({ success: true, leaderboard: users.map(u => ({ username: u.username, score: u.score })) });
  } catch (err) { res.status(500).json({ error: 'Could not load leaderboard.' }); }
});

// AI Mentor: general-purpose Gemini-powered Q&A (API key stays on the server).
router.post('/ai-mentor', auth, async (req, res) => {
  try {
    const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 4000) : '';
    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-12) : [];
    if (!question) return res.status(400).json({ error: 'Please enter a question.' });
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({ error: 'AI Mentor is not configured yet. Add GEMINI_API_KEY to your .env file and restart the server.' });
    }

    const contents = [];
    for (const item of history) {
      if (!item || !['user', 'model'].includes(item.role) || typeof item.text !== 'string') continue;
      const text = item.text.trim().slice(0, 4000);
      if (text) contents.push({ role: item.role, parts: [{ text }] });
    }
    contents.push({ role: 'user', parts: [{ text: question }] });

    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: 'You are CodeQuest AI Mentor, a helpful, accurate, friendly tutor. Answer questions across general knowledge, computer science, programming, academics, and everyday topics. Explain clearly at the learner’s level, use examples when useful, and admit uncertainty rather than inventing facts. For coding questions, provide runnable code and explain it. Keep answers safe and age-appropriate.' }] },
        contents,
        generationConfig: { temperature: 0.5, maxOutputTokens: 1200 }
      })
    });
    const payload = await response.json();
    if (!response.ok) {
      console.error('Gemini API error:', payload?.error?.message || response.status);
      const status = response.status === 429 ? 429 : 502;
      return res.status(status).json({ error: response.status === 429 ? 'AI Mentor is busy right now. Please wait a little and try again.' : 'AI Mentor could not answer right now. Check your API key/model settings and try again.' });
    }
    const reply = payload?.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('\n').trim();
    if (!reply) return res.status(502).json({ error: 'AI Mentor returned an empty answer. Please try asking another way.' });
    res.json({ reply });
  } catch (err) {
    console.error('AI Mentor request failed:', err.message);
    res.status(502).json({ error: 'Could not reach AI Mentor. Please check your internet connection and try again.' });
  }
});

module.exports = router;
