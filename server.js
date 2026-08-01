require('dotenv').config(); // ← Baca file .env (untuk local development)

const express = require('express');
const { GoogleGenerativeAI } = require('@google/generative-ai');

const app = express();
app.use(express.json());

// ✅ AMBIL DARI ENVIRONMENT VARIABLES
const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.6-flash';

// Cek API key
if (!GEMINI_API_KEY) {
  console.error('❌ GEMINI_API_KEY tidak ditemukan!');
  process.exit(1);
}

// Inisialisasi Gemini
const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: GEMINI_MODEL });

// Route
app.post('/api/chat', async (req, res) => {
  try {
    const { message } = req.body;
    const result = await model.generateContent(message);
    const response = await result.response;
    
    res.json({ reply: response.text() });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal memproses' });
  }
});

app.get('/', (req, res) => {
  res.send('Server aktif! 🚀');
});

app.listen(PORT, () => {
  console.log(`✅ Server jalan di port ${PORT}`);
});