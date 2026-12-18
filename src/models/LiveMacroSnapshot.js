import mongoose from "mongoose";

const liveMacroSnapshotSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true },
    sourceName: { type: String, required: true, trim: true },
    sourceUrl: { type: String, required: true, trim: true },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
    fetchedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const LiveMacroSnapshot =
  mongoose.models.LiveMacroSnapshot ||
  mongoose.model("LiveMacroSnapshot", liveMacroSnapshotSchema);

export default LiveMacroSnapshot;
