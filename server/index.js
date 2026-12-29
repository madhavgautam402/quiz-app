import express from "express";
import cors from "cors";
import multer from "multer";
import { extractText, getDocumentProxy } from "unpdf";
import { generateQuiz } from "./quiz.js";

const app = express();
app.use(cors()); // lets the React app (a different port) call this server

// Keep the upload in memory (nothing saved to disk), max 10 MB
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

app.post("/api/upload", upload.single("pdf"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Choose a PDF first." });

  // Part 1: read the PDF
  let text;
  try {
    const pdf = await getDocumentProxy(new Uint8Array(req.file.buffer));
    ({ text } = await extractText(pdf, { mergePages: true }));
  } catch (err) {
    console.error(err);
    return res.status(400).json({ error: "Could not read this file as a PDF." });
  }

  if (text.trim().length < 100) {
    return res.status(422).json({ error: "Almost no text found. This may be a scanned PDF." });
  }

  // Part 2: ask the AI for questions
  try {
    res.json({ questions: await generateQuiz(text) });
  } catch (err) {
    console.error(err.message);
    const busy = err.status === 429;
    res.status(busy ? 429 : 502).json({
      error: busy ? "Free AI limit reached. Try again shortly." : "Could not create the quiz.",
    });
  }
});

// Errors from multer, such as a file that is too big
app.use((err, req, res, next) => {
  res.status(400).json({ error: err.message });
});

app.listen(5000, () => console.log("Server running on http://localhost:5000"));
