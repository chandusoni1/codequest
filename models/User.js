const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true, trim: true, minlength: 3, maxlength: 24 },
  password: { type: String, required: true, select: false },
  score: { type: Number, default: 0, min: 0 },
  correctCount: { type: Number, default: 0, min: 0 },
  wrongCount: { type: Number, default: 0, min: 0 },
  streak: { type: Number, default: 0, min: 0 }
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
