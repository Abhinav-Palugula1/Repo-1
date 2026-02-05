const mongoose = require("mongoose");

const chapterSchema = new mongoose.Schema(
  {
    subject: { type: String, required: true },
    chapter: { type: String, required: true },
    status: { type: String, required: true },
    confidence: { type: Number, required: true, min: 1, max: 5 },
    targetDate: { type: String },
    notes: { type: String },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Chapter", chapterSchema);
