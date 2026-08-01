import fetch from 'node-fetch'; // if needed, but Node 18+ has global fetch
// We can use global fetch for Node 18+

async function runTests() {
  console.log("=== Memulai Tes Endpoint Chatbot Slamat ===");

  // 1. Tes /generate-text
  try {
    const textRes = await fetch('http://localhost:3000/generate-text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Saya merasa sangat cemas menghadapi ujian besok. Apa yang harus saya lakukan?',
        sessionId: 'test-session-123'
      })
    });
    const textData = await textRes.json();
    console.log('\n[TEST 1] POST /generate-text:');
    console.log('Status:', textRes.status);
    console.log('Response Text:', textData.text ? textData.text.substring(0, 300) + '...' : textData);
  } catch (err) {
    console.error('[TEST 1 ERROR]:', err.message);
  }

  console.log("\n=== Tes Selesai ===");
}

runTests();
