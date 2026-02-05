const mongoose = require("mongoose");

const plannerSchema = new mongoose.Schema(
  {
    slots: {
      type: Map,
      of: new mongoose.Schema(
        {
          chapterId: { type: mongoose.Schema.Types.ObjectId, ref: "Chapter" },
          notes: { type: String, default: "" },
        },
        { _id: false }
      ),
      default: {},
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Planner", plannerSchema);
