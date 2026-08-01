import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
dotenv.config();

const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
const ai = new GoogleGenAI({ apiKey });

const delay = ms => new Promise(res => setTimeout(res, ms));

async function testModels() {
  const models = ['gemini-3.5-flash', 'gemini-3.5-pro', 'gemini-3.5-flash-lite', 'gemini-3.6-flash'];
  for (const model of models) {
    try {
      console.log(`Testing with ${model}...`);
      const response = await ai.models.generateContent({
        model: model,
        contents: 'Hello'
      });
      console.log(`${model} response:`, response.text);
    } catch (e) {
      console.error(`${model} failed:`, e.message);
    }
    await delay(3000);
  }
}

testModels();
