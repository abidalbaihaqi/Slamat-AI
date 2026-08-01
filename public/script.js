const form = document.getElementById('chat-form');
const input = document.getElementById('user-input');
const chatBox = document.getElementById('chat-box');

// Keep track of the full conversation history
let conversationHistory = [];

// Keywords related to suicide and life-threatening situations
const selfHarmKeywords = [
  'bunuh diri',
  'akhiri hidup',
  'self harm',
  'menyakiti diri',
  'ingin mati',
  'suicide',
  'mati saja'
];

function containsSelfHarm(text) {
  const normalized = text.toLowerCase();
  return selfHarmKeywords.some(keyword => normalized.includes(keyword));
}

form.addEventListener('submit', async function (e) {
  e.preventDefault();

  const userMessage = input.value.trim();
  if (!userMessage) return;

  // Add the user's message to the chat UI and history
  appendMessage('user', userMessage);
  conversationHistory.push({ role: 'user', text: userMessage });
  input.value = '';

  // Check for emergency / self-harm triggers
  if (containsSelfHarm(userMessage)) {
    appendSOSMessage();
    return;
  }

  // Show a temporary "Thinking..." bot message in the chat box
  const thinkingMessageElement = appendMessage('bot', 'Thinking...');
  
  try {
    const apiTarget = window.location.origin.includes(':3000') ? '/api/chat' : 'http://localhost:3000/api/chat';
    const response = await fetch(apiTarget, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ conversation: conversationHistory })
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();
    
    if (data && data.result) {
      // Replace the "Thinking..." text with the AI's response
      updateMessage(thinkingMessageElement, data.result);
      // Save the response to the conversation history
      conversationHistory.push({ role: 'model', text: data.result });
    } else {
      updateMessage(thinkingMessageElement, 'Sorry, no response received.');
    }
  } catch (error) {
    console.error('Error communicating with chatbot API:', error);
    updateMessage(thinkingMessageElement, 'Failed to get response from server.');
  }
});

function appendMessage(sender, text) {
  const msg = document.createElement('div');
  msg.classList.add('message', sender);
  msg.textContent = text;
  chatBox.appendChild(msg);
  chatBox.scrollTop = chatBox.scrollHeight;
  return msg;
}

function appendSOSMessage() {
  const msg = document.createElement('div');
  msg.classList.add('message', 'bot', 'sos-message');
  
  const text = document.createElement('p');
  text.textContent = 'Anda butuh bantuan profesional, SOS Telp nomer 119';
  msg.appendChild(text);

  const callBtn = document.createElement('a');
  callBtn.href = 'tel:119';
  callBtn.classList.add('sos-button');
  callBtn.textContent = '📞 Hubungi 119';
  msg.appendChild(callBtn);

  chatBox.appendChild(msg);
  chatBox.scrollTop = chatBox.scrollHeight;

  // Add the response to conversation history so the model has the context if conversation continues
  conversationHistory.push({ role: 'model', text: 'Anda butuh bantuan profesional, SOS Telp nomer 119.' });
}

function updateMessage(element, text) {
  if (element) {
    element.textContent = text;
    chatBox.scrollTop = chatBox.scrollHeight;
  }
}
