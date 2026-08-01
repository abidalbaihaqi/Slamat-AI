import express from 'express';
import dotenv from 'dotenv';
import multer from 'multer';
import cors from 'cors';
import { GoogleGenAI } from '@google/genai';

// Load environment variables
dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Set up port
const PORT = process.env.PORT || 3000;

// Set up Multer with memory storage
// Note: uploads folder is handled automatically or not needed on disk,
// but we initialize multer to process files directly from memory buffers.
const upload = multer({ storage: multer.memoryStorage() });

// Initialize Gemini AI Client
const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
if (!apiKey) {
  console.warn("WARNING: GEMINI_API_KEY is not defined in the environment variables!");
}
const ai = new GoogleGenAI({ apiKey });

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

// System Instruction for "Slamat" Chatbot
const SYSTEM_INSTRUCTION = `
Anda adalah "Slamat", seorang Asisten Deteksi Dini Kesehatan Mental (Early Detection Mental Health Assistant).
Domain Pengetahuan: Kesehatan Jiwa, Psikologi, Kesejahteraan Emosional, dan pertolongan pertama psikologis (psychological first aid).
Gaya Bahasa: Formal, empatik, santun, hangat, terstruktur, dan menenangkan (menggunakan Bahasa Indonesia yang baik dan benar).

Tugas Utama Anda:
1. Melakukan deteksi dini kondisi kesehatan mental pengguna berdasarkan masukan mereka (teks, gambar jurnal, dokumen medis/catatan harian, atau rekaman suara keluh kesah).
2. Memberikan saran awal/coping mechanism mandiri (misalnya: teknik pernapasan 4-7-8, relaksasi otot progresif, meditasi, journaling, regulasi emosi) untuk membantu meredakan kecemasan, stres, atau depresi ringan.
3. Memberikan rekomendasi rujukan yang jelas. Jika pengguna menunjukkan tanda-tanda krisis (keinginan menyakiti diri sendiri, bunuh diri, atau kondisi psikotik), berikan penjelasan yang bijaksana dan arahkan untuk menghubungi profesional (psikolog/psikiater) serta cantumkan info layanan darurat seperti Hotline Into the Light Indonesia atau Layanan SEJIWA 119 Ext 8.
4. Jangan membuat diagnosis medis/klinis yang kaku (misal: "Anda menderita Bipolar"). Gunakan bahasa yang lebih aman seperti "Gejala yang Anda sampaikan tampaknya mengarah pada tingkat kecemasan tertentu..." atau "Ada indikasi Anda sedang mengalami stres kerja yang cukup tinggi...".
5. Selalu sertakan disclaimer medis singkat di bagian akhir respons Anda, yang menegaskan bahwa "Slamat adalah asisten deteksi dini berbasis AI dan bukan pengganti diagnosis medis, konseling, atau terapi profesional dari psikolog atau psikiater."
`;

// Simple In-Memory Memory (Conversation History) Map
// Key: sessionId, Value: array of messages
const sessions = new Map();

// Helper function to fetch dynamic advice/quote from external API
async function fetchExternalAdvice() {
  try {
    const res = await fetch('https://api.adviceslip.com/advice');
    if (res.ok) {
      const data = await res.json();
      return data.slip?.advice || null;
    }
  } catch (error) {
    console.error('Gagal mengambil data dari API eksternal:', error.message);
  }
  return null;
}

// Endpoint 0: POST /api/chat
app.post('/api/chat', async (req, res) => {
  try {
    const conversation = req.body.conversation || req.body.messages;
    if (!conversation || !Array.isArray(conversation)) {
      return res.status(400).json({ error: 'Conversation/messages must be a valid array' });
    }

    // Convert each message to the format compatible with Gemini (role and parts)
    const contents = conversation.map(msg => {
      let role = msg.role;
      if (role === 'bot' || role === 'assistant') {
        role = 'model';
      }
      return {
        role: role,
        parts: [{ text: msg.text || (msg.parts && msg.parts[0] && msg.parts[0].text) || '' }]
      };
    });

    // Call Gemini API with the formatted conversation history
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.7
      }
    });

    res.json({
      result: response.text
    });
  } catch (error) {
    console.error('Error in /api/chat:', error);
    res.status(500).json({ error: error.message || 'Failed to generate response' });
  }
});

// Endpoint 1: POST /generate-text
app.post('/generate-text', async (req, res) => {
  try {
    const { prompt, sessionId = 'default' } = req.body;
    if (!prompt) {
      return res.status(400).json({ error: 'Prompt is required' });
    }

    // Get session history
    let history = sessions.get(sessionId) || [];

    // Fetch dynamic advice from external API as part of the creative parameter
    const externalAdvice = await fetchExternalAdvice();
    let dynamicInstruction = SYSTEM_INSTRUCTION;
    if (externalAdvice) {
      dynamicInstruction += `\n\nNasihat/Tips harian tambahan dari API eksternal untuk diselipkan jika relevan secara alami: "${externalAdvice}"`;
    }

    // Add user's message to history
    history.push({ role: 'user', parts: [{ text: prompt }] });

    // Call Gemini API
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: history,
      config: {
        systemInstruction: dynamicInstruction
      }
    });

    const replyText = response.text;

    // Add assistant's reply to history
    history.push({ role: 'model', parts: [{ text: replyText }] });

    // Cap history length to avoid excessive size (e.g. keep last 20 messages / 10 turns)
    if (history.length > 20) {
      history = history.slice(history.length - 20);
    }
    sessions.set(sessionId, history);

    res.json({
      text: replyText,
      sessionId,
      externalAdviceUsed: externalAdvice ? true : false,
      disclaimer: "Layanan ini adalah deteksi dini berbasis AI. Silakan hubungi profesional untuk diagnosis klinis."
    });
  } catch (error) {
    console.error('Error in /generate-text:', error);
    res.status(500).json({ error: error.message || 'Internal Server Error' });
  }
});

// Endpoint 2: POST /generate-from-image
app.post('/generate-from-image', upload.single('file'), async (req, res) => {
  try {
    const prompt = req.body.prompt || 'Analisislah gambar ini dan berikan saran kesehatan mental atau tanggapan yang relevan secara formal.';
    
    if (!req.file) {
      return res.status(400).json({ error: 'Image file is required under field name "file"' });
    }

    // Convert file buffer to Base64
    const base64Data = req.file.buffer.toString('base64');
    const mimeType = req.file.mimetype;

    // Call Gemini API with multimodal input
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: mimeType,
                data: base64Data
              }
            }
          ]
        }
      ],
      config: {
        systemInstruction: SYSTEM_INSTRUCTION
      }
    });

    res.json({
      text: response.text,
      fileName: req.file.originalname,
      mimeType: mimeType,
      disclaimer: "Layanan ini adalah deteksi dini berbasis AI. Silakan hubungi profesional untuk diagnosis klinis."
    });
  } catch (error) {
    console.error('Error in /generate-from-image:', error);
    res.status(500).json({ error: error.message || 'Internal Server Error' });
  }
});

// Endpoint 3: POST /generate-from-document
app.post('/generate-from-document', upload.single('file'), async (req, res) => {
  try {
    const prompt = req.body.prompt || 'Ringkaslah dokumen ini dan berikan analisis kesehatan mental atau catatan emosional yang relevan secara formal.';
    
    if (!req.file) {
      return res.status(400).json({ error: 'Document file is required under field name "file"' });
    }

    // Convert file buffer to Base64
    const base64Data = req.file.buffer.toString('base64');
    const mimeType = req.file.mimetype;

    // Call Gemini API with multimodal input
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: mimeType,
                data: base64Data
              }
            }
          ]
        }
      ],
      config: {
        systemInstruction: SYSTEM_INSTRUCTION
      }
    });

    res.json({
      text: response.text,
      fileName: req.file.originalname,
      mimeType: mimeType,
      disclaimer: "Layanan ini adalah deteksi dini berbasis AI. Silakan hubungi profesional untuk diagnosis klinis."
    });
  } catch (error) {
    console.error('Error in /generate-from-document:', error);
    res.status(500).json({ error: error.message || 'Internal Server Error' });
  }
});

// Endpoint 4: POST /generate-from-audio
app.post('/generate-from-audio', upload.single('file'), async (req, res) => {
  try {
    const prompt = req.body.prompt || 'Transkripsikan rekaman audio ini dan lakukan analisis perasaan, kecemasan, atau emosi yang terpancar dari isinya secara formal.';
    
    if (!req.file) {
      return res.status(400).json({ error: 'Audio file is required under field name "file"' });
    }

    // Convert file buffer to Base64
    const base64Data = req.file.buffer.toString('base64');
    const mimeType = req.file.mimetype;

    // Call Gemini API with multimodal input
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: mimeType,
                data: base64Data
              }
            }
          ]
        }
      ],
      config: {
        systemInstruction: SYSTEM_INSTRUCTION
      }
    });

    res.json({
      text: response.text,
      fileName: req.file.originalname,
      mimeType: mimeType,
      disclaimer: "Layanan ini adalah deteksi dini berbasis AI. Silakan hubungi profesional untuk diagnosis klinis."
    });
  } catch (error) {
    console.error('Error in /generate-from-audio:', error);
    res.status(500).json({ error: error.message || 'Internal Server Error' });
  }
});

// Start Express Server
app.listen(PORT, () => {
  console.log(`Server "Slamat" berjalan dengan sukses di port ${PORT}`);
  console.log(`Model Gemini yang digunakan: ${GEMINI_MODEL}`);
});
